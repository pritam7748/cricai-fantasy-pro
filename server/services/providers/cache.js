const store = new Map();

export const providerStats = {
  sportmonks: { name: 'Sportmonks v2', hits: 0, ok: null, lastError: null, lastMs: null, lastInfo: null },
  cricketdata: { name: 'CricketData.org', hits: 0, ok: null, lastError: null, lastMs: null, lastInfo: null },
  rapidapi: { name: 'RapidAPI Cricbuzz', hits: 0, ok: null, lastError: null, lastMs: null, lastInfo: null },
  rss: { name: 'Live Web RSS', hits: 0, ok: null, lastError: null, lastMs: null, lastInfo: null },
};

export function getCache(key) {
  const entry = store.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    store.delete(key);
    return null;
  }
  return entry.value;
}

export function setCache(key, value, ttlMinutes = 20) {
  store.set(key, {
    value,
    expiresAt: Date.now() + ttlMinutes * 60 * 1000,
    cachedAt: new Date().toISOString(),
  });
}

export function recordProviderCall(id, { ok, ms, error = null, info = null }) {
  const s = providerStats[id];
  if (!s) return;
  s.hits += 1;
  s.ok = ok;
  s.lastMs = ms;
  s.lastError = error;
  if (info) s.lastInfo = info;
}

export function getProviderSnapshot() {
  return Object.entries(providerStats).map(([id, s]) => ({ id, ...s }));
}
