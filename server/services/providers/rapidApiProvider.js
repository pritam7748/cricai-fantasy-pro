import { recordProviderCall } from './cache.js';

const COLOR_PAIRS = [
  ['#4c1d95', '#facc15'],
  ['#0891b2', '#111827'],
  ['#ea580c', '#111827'],
  ['#1d4ed8', '#f97316'],
  ['#006a4e', '#f42a41'],
];

const colorFor = (code = 'CB') =>
  COLOR_PAIRS[Math.abs(code.charCodeAt(0) + (code.charCodeAt(1) || 0)) % COLOR_PAIRS.length];

export async function fetchRapidApiUpcoming() {
  const key = process.env.RAPIDAPI_KEY || '';
  const host = process.env.RAPIDAPI_HOST || 'cricbuzz-cricket.p.rapidapi.com';
  if (!key) return { ok: false, matches: [], error: 'No key' };

  const t0 = Date.now();
  try {
    const res = await fetch(`https://${host}/matches/v1/upcoming`, {
      signal: AbortSignal.timeout(10000),
      headers: {
        'x-rapidapi-key': key,
        'x-rapidapi-host': host,
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const matches = [];

    for (const typeBlock of json.typeMatches || []) {
      const mType = typeBlock.matchType || 'League';
      if (/women/i.test(mType)) continue; // keep consistent men's pools unless needed

      for (const sWrap of typeBlock.seriesMatches || []) {
        const wrapper = sWrap.seriesAdWrapper;
        if (!wrapper) continue;
        const seriesName = wrapper.seriesName || mType;

        for (const m of wrapper.matches || []) {
          const info = m.matchInfo;
          if (!info?.team1 || !info?.team2) continue;
          const t1 = info.team1.teamName || info.team1.teamSName;
          const t2 = info.team2.teamName || info.team2.teamSName;
          const c1 = (info.team1.teamSName || t1.slice(0, 3)).toUpperCase();
          const c2 = (info.team2.teamSName || t2.slice(0, 3)).toUpperCase();
          const [col1, acc1] = colorFor(c1);
          const [col2, acc2] = colorFor(c2);
          const format = (info.matchFormat || 'T20').toUpperCase();
          const league = /ipl|indian premier/i.test(seriesName)
            ? 'IPL'
            : /bbl|big bash/i.test(seriesName)
              ? 'BBL'
              : /ilt20|international league/i.test(seriesName)
                ? 'ILT20'
                : /international/i.test(mType)
                  ? 'INTL'
                  : 'LEAGUE';
          const venueStr = [info.venueInfo?.ground, info.venueInfo?.city].filter(Boolean).join(', ') || 'TBA';
          const startIso = info.startDate ? new Date(Number(info.startDate)).toISOString() : new Date().toISOString();

          matches.push({
            id: `cb-${info.matchId}`,
            externalId: String(info.matchId),
            provider: 'rapidapi',
            league,
            teamACode: c1,
            teamBCode: c2,
            teamA: { code: c1, name: { en: t1, bn: t1 }, color: col1, accent: acc1 },
            teamB: { code: c2, name: { en: t2, bn: t2 }, color: col2, accent: acc2 },
            format,
            matchLabel: {
              en: `${seriesName} • ${info.matchDesc || format}`,
              bn: `${seriesName} • ${info.matchDesc || format}`,
            },
            venue: { en: venueStr, bn: venueStr },
            pitchType: 'balanced',
            parScore: format === 'TEST' ? '300 - 350' : format === 'ODI' ? '265 - 300' : '165 - 192',
            startTime: startIso,
            sourceType: 'api-rapidapi',
            sourceName: 'RapidAPI Cricbuzz',
            headline: `${t1} vs ${t2} • ${info.matchDesc || format} (${seriesName})`,
            headlineUrl: '',
            pubDate: startIso,
            relatedNews: [],
          });
        }
      }
    }

    const trimmed = matches.slice(0, 18);
    recordProviderCall('rapidapi', {
      ok: true,
      ms: Date.now() - t0,
      info: `${trimmed.length} Cricbuzz upcoming matches`,
    });
    return { ok: true, matches: trimmed };
  } catch (err) {
    recordProviderCall('rapidapi', { ok: false, ms: Date.now() - t0, error: err.message });
    return { ok: false, matches: [], error: err.message };
  }
}
