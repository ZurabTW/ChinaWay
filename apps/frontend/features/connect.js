import { api, ApiError, jsonRequest } from '../lib/api';

const moneyFields = new Set(['amount', 'rate', 'cny', 'fromAmount', 'toAmount', 'applied', 'rubPerCny', 'cnyPerUsdt', 'cnyPerUsd', 'bonusPct', 'percent']);

export async function connect(app, signal) {
  const base = `/${app}`;
  const watchers = new Set();
  let queue = Promise.resolve();
  let pending = 0;

  function snapshot(id, data) {
    const value = app === 'uchet' && data ? Object.fromEntries(Object.entries(data).map(([key, item]) =>
      [key, moneyFields.has(key) && typeof item === 'string' ? Number(item) : item])) : data;
    return { id, exists: value !== null, data: () => value };
  }

  async function refresh() {
    const subscribers = [...watchers];
    if (signal.aborted || !subscribers.length) return;
    const query = new URLSearchParams();
    for (const { kind, path } of subscribers) query.append(kind, path);
    let result;
    try {
      result = await api(`${base}/snapshot?${query}`, { signal });
    } catch (error) {
      if (signal.aborted) return;
      if (error instanceof ApiError && error.status === 401) window.location.reload();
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
      if (signal.aborted || !watchers.has(watcher) || (!watcher.failed && watcher.previous === serialized)) continue;
      watcher.previous = serialized;
      watcher.failed = false;
      onData(kind === 'doc'
        ? snapshot(path.split('/').at(-1), value)
        : { docs: value.map(([id, data]) => snapshot(id, data)), metadata: { fromCache: false } });
    }
  }

  function scheduleRefresh() {
    pending++;
    queue = queue.then(refresh).catch(console.error).finally(() => pending--);
    return queue;
  }

  function subscribe(kind, path, onData, onError) {
    const watcher = { kind, path, onData, onError };
    watchers.add(watcher);
    if (!pending) scheduleRefresh();
    return () => watchers.delete(watcher);
  }

  async function commit(changes) {
    await api(`${base}/write`, { ...jsonRequest('POST', changes), signal });
    await scheduleRefresh();
  }

  function batch() {
    const changes = [];
    return {
      create: (ref, data) => changes.push({ action: 'create', path: ref.path, data }),
      set: (ref, data) => changes.push({ action: 'set', path: ref.path, data }),
      update: (ref, data, expect) => changes.push({ action: 'update', path: ref.path, data, expect }),
      delete: (ref) => changes.push({ action: 'delete', path: ref.path }),
      commit: () => commit(changes),
    };
  }

  function doc(path) {
    return {
      id: path.split('/').at(-1), path,
      create: (data) => commit([{ action: 'create', path, data }]),
      set: (data) => commit([{ action: 'set', path, data }]),
      update: (data, expect) => commit([{ action: 'update', path, data, expect }]),
      delete: () => commit([{ action: 'delete', path }]),
      onSnapshot: (onData, onError) => subscribe('doc', path, onData, onError),
    };
  }

  await api(`${base}/snapshot`, { signal });
  const timer = setInterval(() => { if (!pending) scheduleRefresh(); }, 2000);
  const dispose = () => { clearInterval(timer); watchers.clear(); };
  signal.addEventListener('abort', dispose, { once: true });
  const filePath = (id) => `${base}/files/${encodeURIComponent(id)}`;
  return {
    db: { doc, batch, collection: (path) => ({
      doc: (id = crypto.randomUUID()) => doc(`${path}/${id}`),
      onSnapshot: (onData, onError) => subscribe('collection', path, onData, onError),
    }) },
    assets: {
      async upload(file) {
        const body = new FormData();
        body.append('file', file);
        try { return await api(`${base}/files`, { method: 'POST', body, signal }); }
        catch (error) {
          if (error instanceof ApiError && error.status === 415) error.code = 'unsupported_type';
          throw error;
        }
      },
      delete: (id) => api(filePath(id), { method: 'DELETE', signal }),
      url: (id) => `/api/v1${filePath(id)}`,
    },
  };
}
