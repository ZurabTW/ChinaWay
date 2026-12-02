import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { FIRST_OWNER_ID } from './auth';
import { appOf, asData, locate, normalizeMoney, writeOne } from './catalog';
import { Database } from './database';

async function main() {
  const filename = resolve(process.argv[2] ?? '../../.trust-way/trust-way.sqlite3');
  if (!existsSync(filename)) throw new Error('Источник SQLite не найден.');
  const source = new DatabaseSync(filename, { readOnly: true });
  const target = new Database();
  let documents = 0;
  let files = 0;
  try {
    source.exec('BEGIN');
    await target.transaction(async (db) => {
      await db.query('SELECT pg_advisory_xact_lock(841172603), pg_advisory_xact_lock(841172604)');
      for (const row of source.prepare('SELECT app, collection, id, body FROM documents').iterate()) {
        const app = appOf(String(row.app));
        const location = locate(app, `${row.collection}/${row.id}`, true);
        if (location.table === 'accounts') continue;
        const data = asData(JSON.parse(String(row.body)));
        await writeOne(db, location, app === 'uchet' ? normalizeMoney(data) : data, true);
        documents++;
      }
      for (const row of source.prepare('SELECT app, id, type, body FROM files').iterate()) {
        await db.query(`INSERT INTO attachments (id, app, uploader, mime, content) VALUES ($1, $2, $3, $4, $5)
          ON CONFLICT (id) DO NOTHING`, [row.id, appOf(String(row.app)), FIRST_OWNER_ID, row.type, Buffer.from(row.body as Uint8Array)]);
        files++;
      }
    });
    console.log(`Processed SQLite records: ${documents}; attachments: ${files}.`);
  } finally {
    source.close();
    await target.end();
  }
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
