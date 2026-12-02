"""Serve the Trust Way apps and their local SQLite database."""

import argparse
from contextlib import closing
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import sqlite3
from urllib.parse import parse_qs, urlsplit
from uuid import uuid4


ROOT = Path(__file__).resolve().parent
APPS = {"uchet", "poisk"}
IMAGE_TYPES = {"image/png", "image/jpeg", "image/webp", "image/gif", "image/avif"}
MAX_FILE_SIZE = 20 * 1024 * 1024


class RequestError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def path_parts(path, *, document):
    parts = path.split("/")
    if not all(parts) or len(parts) % 2 != int(not document):
        raise RequestError(HTTPStatus.BAD_REQUEST, "Invalid document or collection path")
    return ("/".join(parts[:-1]), parts[-1]) if document else path


def read_document(db, app, path):
    key = path_parts(path, document=True)
    row = db.execute(
        "SELECT body FROM documents WHERE app = ? AND collection = ? AND id = ?",
        (app, *key),
    ).fetchone()
    return json.loads(row[0]) if row else None


def read_collection(db, app, path):
    collection = path_parts(path, document=False)
    rows = db.execute(
        "SELECT id, body FROM documents WHERE app = ? AND collection = ? ORDER BY id",
        (app, collection),
    )
    return [[identifier, json.loads(body)] for identifier, body in rows]


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT / "apps"), **kwargs)

    def do_GET(self):
        if self.path.startswith("/api/"):
            self.api()
        else:
            super().do_GET()

    def guess_type(self, path):
        content_type = super().guess_type(path)
        return "text/html; charset=utf-8" if content_type == "text/html" else content_type

    def log_request(self, code="-", size="-"):
        if code != HTTPStatus.OK or "/snapshot" not in self.path:
            super().log_request(code, size)

    def do_POST(self):
        self.api()

    do_DELETE = do_POST

    def send_body(self, status, content_type, body):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.end_headers()
        self.wfile.write(body)

    def send_json(self, result, status=HTTPStatus.OK):
        self.send_body(status, "application/json", json.dumps(result).encode())

    def read_body(self, limit):
        try:
            size = int(self.headers.get("Content-Length", ""))
        except ValueError:
            raise RequestError(HTTPStatus.BAD_REQUEST, "Invalid content length") from None
        if not 0 < size <= limit:
            raise RequestError(HTTPStatus.REQUEST_ENTITY_TOO_LARGE, "Invalid upload size")
        return self.rfile.read(size)

    def api(self):
        try:
            self.check_origin()
            url = urlsplit(self.path)
            _, _, app, *resource = url.path.split("/")
            if app not in APPS or not resource:
                raise RequestError(HTTPStatus.NOT_FOUND, "Unknown API route")
            query = parse_qs(url.query, keep_blank_values=True)
            with closing(sqlite3.connect(self.server.database)) as db:
                if resource == ["snapshot"] and self.command == "GET":
                    db.execute("BEGIN")
                    result = {
                        "doc": [read_document(db, app, path) for path in query.get("doc", [])],
                        "collection": [read_collection(db, app, path) for path in query.get("collection", [])],
                    }
                elif resource == ["write"] and self.command == "POST":
                    result = self.write_batch(db, app)
                elif resource[0] == "files":
                    result = self.files(db, app, resource[1:])
                    if result is None:
                        return
                else:
                    raise RequestError(HTTPStatus.NOT_FOUND, "Unknown API route")
            self.send_json(result)
        except RequestError as error:
            self.send_json({"error": str(error)}, error.status)
        except (ValueError, UnicodeError):
            self.send_json({"error": "Invalid request"}, HTTPStatus.BAD_REQUEST)
        except sqlite3.Error as error:
            self.log_error("SQLite: %s", error)
            self.send_json({"error": "Database unavailable"}, HTTPStatus.SERVICE_UNAVAILABLE)

    def check_origin(self):
        host = self.headers.get("Host")
        port = self.server.server_port
        origin = self.headers.get("Origin")
        if host not in {f"127.0.0.1:{port}", f"localhost:{port}"} or (
            origin and origin != f"http://{host}"
        ):
            raise RequestError(HTTPStatus.FORBIDDEN, "Use the local Trust Way address")
        if self.command != "GET" and self.headers.get("X-Trust-Way-Local") != "1":
            raise RequestError(HTTPStatus.FORBIDDEN, "Same-origin request required")

    def write_batch(self, db, app):
        changes = json.loads(self.read_body(4 * 1024 * 1024))
        if not isinstance(changes, list) or not changes:
            raise RequestError(HTTPStatus.BAD_REQUEST, "Expected document changes")
        with db:
            db.execute("BEGIN IMMEDIATE")
            for change in changes:
                self.write_document(db, app, change)
        return {}

    def write_document(self, db, app, change):
        if not isinstance(change, dict) or not isinstance(change.get("path"), str):
            raise RequestError(HTTPStatus.BAD_REQUEST, "Invalid document change")
        path = change["path"]
        collection, identifier = path_parts(path, document=True)
        key = (app, collection, identifier)
        action = change.get("action")
        if action == "delete":
            db.execute("DELETE FROM documents WHERE app = ? AND collection = ? AND id = ?", key)
            return

        data = change.get("data")
        if action not in ("create", "set", "update") or not isinstance(data, dict):
            raise RequestError(HTTPStatus.BAD_REQUEST, "Invalid document change")
        if action in ("create", "update"):
            current = read_document(db, app, path)
            if action == "create" and current is not None:
                raise RequestError(HTTPStatus.CONFLICT, "Document already exists")
            if action == "update":
                if current is None:
                    raise RequestError(HTTPStatus.NOT_FOUND, "Document not found")
                expect = change.get("expect", {})
                if not isinstance(expect, dict):
                    raise RequestError(HTTPStatus.BAD_REQUEST, "Expected document fields must be an object")
                if any(current.get(field) != value for field, value in expect.items()):
                    raise RequestError(HTTPStatus.CONFLICT, "Document changed since it was loaded")
                data = {**current, **data}
        db.execute(
            """INSERT INTO documents VALUES (?, ?, ?, ?)
               ON CONFLICT (app, collection, id) DO UPDATE SET body = excluded.body""",
            (*key, json.dumps(data, allow_nan=False)),
        )

    def files(self, db, app, parts):
        if self.command == "POST" and not parts:
            content_type = self.headers.get_content_type()
            if content_type not in IMAGE_TYPES and (app, content_type) != ("uchet", "application/pdf"):
                raise RequestError(HTTPStatus.UNSUPPORTED_MEDIA_TYPE, "Unsupported attachment type")
            data = self.read_body(MAX_FILE_SIZE)
            identifier = uuid4().hex
            with db:
                db.execute("INSERT INTO files VALUES (?, ?, ?, ?)", (app, identifier, content_type, data))
            return {"id": identifier, "contentType": content_type}

        if len(parts) == 1:
            key = (app, parts[0])
            if self.command == "DELETE":
                with db:
                    db.execute(
                        """DELETE FROM files WHERE app = ? AND id = ? AND NOT EXISTS (
                            SELECT 1 FROM documents AS d WHERE d.app = files.app AND (
                                json_extract(d.body, '$.receipt') = files.id OR
                                json_extract(d.body, '$.photo') = files.id OR
                                EXISTS (SELECT 1 FROM json_each(d.body, '$.photos') WHERE value = files.id)
                            )
                        )""",
                        key,
                    )
                return {}
            if self.command == "GET":
                row = db.execute("SELECT type, body FROM files WHERE app = ? AND id = ?", key).fetchone()
                if row:
                    self.send_body(HTTPStatus.OK, *row)
                    return None
        raise RequestError(HTTPStatus.NOT_FOUND, "Attachment not found")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--data-dir", type=Path, default=ROOT / ".trust-way")
    args = parser.parse_args()

    with ThreadingHTTPServer(("127.0.0.1", args.port), Handler) as server:
        args.data_dir.mkdir(parents=True, exist_ok=True, mode=0o700)
        server.database = args.data_dir / "trust-way.sqlite3"
        with closing(sqlite3.connect(server.database)) as db:
            db.executescript("""
                PRAGMA journal_mode = WAL;
                CREATE TABLE IF NOT EXISTS documents (
                    app TEXT NOT NULL, collection TEXT NOT NULL, id TEXT NOT NULL, body TEXT NOT NULL,
                    PRIMARY KEY (app, collection, id)
                );
                CREATE TABLE IF NOT EXISTS files (
                    app TEXT NOT NULL, id TEXT NOT NULL, type TEXT NOT NULL, body BLOB NOT NULL,
                    PRIMARY KEY (app, id)
                );
            """)
        print(f"Trust Way · http://127.0.0.1:{server.server_port}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
