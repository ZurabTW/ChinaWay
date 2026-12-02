window.trustWayLocal = {
  owner: { id: "local-owner", name: "Локальный профиль" },

  async connect(app) {
    const base = `/api/${app}`;
    const watchers = new Set();
    let refreshQueue = Promise.resolve();
    let pending = 0;

    async function request(path, method = "GET", body, contentType) {
      const headers = method === "GET" ? {} : { "X-Trust-Way-Local": "1" };
      if (contentType) headers["Content-Type"] = contentType;
      const response = await fetch(base + path, { method, headers, body });
      if (!response.ok) {
        const error = new Error(`Trust Way: ${response.status}`);
        error.code = { 413: "quota_exceeded", 415: "unsupported_type" }[response.status];
        throw error;
      }
      return response.json();
    }

    function documentSnapshot(id, value) {
      return { id, exists: value !== null, data: () => value };
    }

    async function refresh() {
      const subscribers = [...watchers];
      if (!subscribers.length) return;
      const query = new URLSearchParams();
      for (const { kind, path } of subscribers) query.append(kind, path);

      let result;
      try {
        result = await request(`/snapshot?${query}`);
      } catch (error) {
        for (const watcher of subscribers) {
          if (!watchers.has(watcher) || watcher.failed) continue;
          watcher.failed = true;
          watcher.onError?.(error);
        }
        return;
      }

      const index = { doc: 0, collection: 0 };
      for (const watcher of subscribers) {
        const { kind, path, onData } = watcher;
        const value = result[kind][index[kind]++];
        const serialized = JSON.stringify(value);
        if (!watchers.has(watcher) || (!watcher.failed && watcher.previous === serialized)) continue;
        watcher.previous = serialized;
        watcher.failed = false;
        onData(kind === "doc"
          ? documentSnapshot(path.split("/").at(-1), value)
          : { docs: value.map(([id, data]) => documentSnapshot(id, data)), metadata: { fromCache: false } });
      }
    }

    function scheduleRefresh() {
      pending++;
      refreshQueue = refreshQueue.then(refresh).catch(console.error).finally(() => pending--);
      return refreshQueue;
    }

    function subscribe(kind, path, onData, onError) {
      const watcher = { kind, path, onData, onError };
      watchers.add(watcher);
      if (!pending) scheduleRefresh();
      return () => watchers.delete(watcher);
    }

    async function commit(changes) {
      await request("/write", "POST", JSON.stringify(changes), "application/json");
      await scheduleRefresh();
    }

    function batch() {
      const changes = [];
      return {
        create: (ref, data) => changes.push({ action: "create", path: ref.path, data }),
        update: (ref, data, expect) => changes.push({ action: "update", path: ref.path, data, expect }),
        delete: ref => changes.push({ action: "delete", path: ref.path }),
        commit: () => commit(changes),
      };
    }

    function doc(path) {
      return {
        id: path.split("/").at(-1),
        path,
        create: data => commit([{ action: "create", path, data }]),
        set: data => commit([{ action: "set", path, data }]),
        update: (data, expect) => commit([{ action: "update", path, data, expect }]),
        delete: () => commit([{ action: "delete", path }]),
        onSnapshot: (onData, onError) => subscribe("doc", path, onData, onError),
      };
    }

    await request("/snapshot");
    setInterval(() => {
      if (!pending) scheduleRefresh();
    }, 2000);

    const filePath = id => `/files/${encodeURIComponent(id)}`;
    return {
      db: {
        doc,
        batch,
        collection: path => ({
          doc: (id = crypto.randomUUID()) => doc(`${path}/${id}`),
          onSnapshot: (onData, onError) => subscribe("collection", path, onData, onError),
        }),
      },
      assets: {
        upload: file => request("/files", "POST", file, file.type),
        delete: id => request(filePath(id), "DELETE"),
        url: id => base + filePath(id),
      },
    };
  },
};
