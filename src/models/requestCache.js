function createRequestCache({ ttlMs, maxEntries, canCache = () => true }) {
  const entries = new Map();

  function remove(key) {
    const entry = entries.get(key);
    if (entry?.expiration) clearTimeout(entry.expiration);
    entries.delete(key);
  }

  function get(key, load) {
    const now = Date.now();
    const cached = entries.get(key);
    if (cached && (cached.pending || cached.expiresAt > now)) {
      entries.delete(key);
      entries.set(key, cached);
      return cached.promise;
    }

    for (const [entryKey, entry] of entries) {
      if (!entry.pending && entry.expiresAt <= now) remove(entryKey);
    }
    if (entries.size >= maxEntries) {
      const disposable = Array.from(entries).find(([, entry]) => !entry.pending);
      if (!disposable) return Promise.resolve().then(load);
      remove(disposable[0]);
    }

    const entry = { pending: true, expiresAt: 0 };
    entry.promise = Promise.resolve().then(load).then(value => {
      if (entries.get(key) === entry) {
        if (canCache(value)) {
          entry.pending = false;
          entry.expiresAt = Date.now() + ttlMs;
          entry.expiration = setTimeout(() => {
            if (entries.get(key) === entry) remove(key);
          }, ttlMs);
          entry.expiration.unref();
        } else {
          remove(key);
        }
      }
      return value;
    }, error => {
      if (entries.get(key) === entry) remove(key);
      throw error;
    });
    entries.set(key, entry);
    return entry.promise;
  }

  return { get, invalidate: remove };
}

const sqlCaches = new WeakMap();

function cacheSqlRead(pool, key, load) {
  if (!sqlCaches.has(pool)) {
    sqlCaches.set(pool, createRequestCache({ ttlMs: 30000, maxEntries: 32 }));
  }
  return sqlCaches.get(pool).get(key, load);
}

module.exports = { createRequestCache, cacheSqlRead };
