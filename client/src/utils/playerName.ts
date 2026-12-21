function firstGrapheme(str: string): string {
  if (!str) return '';
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    const first = seg.segment(str)[Symbol.iterator]().next().value;
    return first ? first.segment : str[0];
  }
  return Array.from(str)[0] || '';
}

/**
 * Formats full player names cleanly like Dream11:
 *   "Pritam Sarkar"       -> "P Sarkar"
 *   "Washington Sundar"   -> "W Sundar"
 *   "Suryakumar Yadav"    -> "S Yadav"
 *   "KL Rahul"            -> "KL Rahul"
 *   "S. Yadav (c)"        -> "S Yadav"
 */
export function formatShortName(fullName: string): string {
  const clean = (fullName || '')
    .replace(/\s*\([^)]*\)\s*/g, '')
    .replace(/\./g, '')
    .trim();
  if (!clean) return '';

  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0];

  const first = parts[0];
  const last = parts[parts.length - 1];

  // Keep already-abbreviated prefixes like "KL" or "MS"
  if (first.length <= 2 && /^[A-Z]+$/.test(first)) {
    return `${first} ${last}`;
  }

  return `${firstGrapheme(first)} ${last}`;
}
