import { recordProviderCall } from './cache.js';

const BASE = 'https://api.cricapi.com/v1';

const getKey = () => process.env.CRICKETDATA_API_KEY || '';

const makeCode = (name = '') => {
  const words = name.trim().split(/\s+/);
  if (words.length >= 2) return words.map((w) => w[0]).join('').slice(0, 4).toUpperCase();
  return name.slice(0, 3).toUpperCase();
};

const COLOR_PAIRS = [
  ['#1d4ed8', '#f97316'],
  ['#006a4e', '#f42a41'],
  ['#ca8a04', '#15803d'],
  ['#4c1d95', '#facc15'],
  ['#b91c1c', '#fbbf24'],
];

const colorFor = (code) => COLOR_PAIRS[Math.abs(code.charCodeAt(0) + (code.charCodeAt(1) || 0)) % COLOR_PAIRS.length];

export async function fetchCricketDataUpcoming() {
  const key = getKey();
  if (!key) return { ok: false, matches: [], error: 'No key' };

  const t0 = Date.now();
  try {
    const res = await fetch(`${BASE}/matches?apikey=${key}&offset=0`, {
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (json.status !== 'success') {
      throw new Error(json.reason || 'API failure');
    }

    const hitsInfo = json.info ? `${json.info.hitsToday}/${json.info.hitsLimit} hits today` : null;

    const matches = (json.data || [])
      .filter((m) => {
        const teams = m.teams || [];
        return (
          teams.length >= 2 &&
          !teams[0].toLowerCase().includes('tbc') &&
          !teams[1].toLowerCase().includes('tbc') &&
          !m.matchEnded
        );
      })
      .slice(0, 15)
      .map((m) => {
        const t1 = m.teams[0];
        const t2 = m.teams[1];
        const c1 = makeCode(t1);
        const c2 = makeCode(t2);
        const [col1, acc1] = colorFor(c1);
        const [col2, acc2] = colorFor(c2);
        const format = (m.matchType || 'T20').toUpperCase();
        const isIntl = /odi|test|t20i/i.test(m.name || '');
        const league = /ipl|indian premier/i.test(m.name || '')
          ? 'IPL'
          : /bbl|big bash/i.test(m.name || '')
            ? 'BBL'
            : isIntl
              ? 'INTL'
              : 'LEAGUE';

        return {
          id: `cd-${m.id}`,
          externalId: String(m.id),
          provider: 'cricketdata',
          league,
          teamACode: c1,
          teamBCode: c2,
          teamA: { code: c1, name: { en: t1, bn: t1 }, color: col1, accent: acc1 },
          teamB: { code: c2, name: { en: t2, bn: t2 }, color: col2, accent: acc2 },
          format,
          matchLabel: { en: m.name || `${t1} vs ${t2}`, bn: m.name || `${t1} vs ${t2}` },
          venue: { en: m.venue || 'TBA', bn: m.venue || 'TBA' },
          pitchType: 'balanced',
          parScore: format === 'TEST' ? '300 - 350' : format === 'ODI' ? '265 - 300' : '165 - 190',
          startTime: m.dateTimeGMT || m.date,
          sourceType: 'api-cricketdata',
          sourceName: 'CricketData.org API',
          headline: `${m.name} — ${m.status}`,
          headlineUrl: '',
          pubDate: m.dateTimeGMT || new Date().toISOString(),
          relatedNews: [],
        };
      });

    recordProviderCall('cricketdata', {
      ok: true,
      ms: Date.now() - t0,
      info: `${matches.length} matches${hitsInfo ? ` • ${hitsInfo}` : ''}`,
    });
    return { ok: true, matches };
  } catch (err) {
    recordProviderCall('cricketdata', { ok: false, ms: Date.now() - t0, error: err.message });
    return { ok: false, matches: [], error: err.message };
  }
}
