const cache = new Map();

/**
 * Translates English text to natural Bengali (bn) using the free public endpoint
 * with in-memory caching & safe fallback so builds never fail if rate-limited.
 */
export async function translateEnToBn(text = '') {
  const clean = String(text || '').trim();
  if (!clean) return '';
  if (cache.has(clean)) return cache.get(clean);

  // Skip strings that already contain Bengali script
  if (/[\u0980-\u09FF]/.test(clean)) return clean;

  try {
    const url =
      'https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=bn&dt=t&q=' +
      encodeURIComponent(clean.slice(0, 450));
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) return clean;
    const json = await res.json();
    const translated = Array.isArray(json?.[0])
      ? json[0].map((part) => part?.[0] || '').join('').trim()
      : clean;
    const finalText = translated || clean;
    cache.set(clean, finalText);
    return finalText;
  } catch {
    return clean;
  }
}

export async function translateBatchEnToBn(items = []) {
  const results = await Promise.all(items.map((t) => translateEnToBn(t)));
  return results;
}
