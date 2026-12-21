import { getCache, setCache, getProviderSnapshot, recordProviderCall } from './cache.js';
import { fetchSportmonksUpcoming, fetchSportmonksMatchSquads } from './sportmonksProvider.js';
import { fetchCricketDataUpcoming } from './cricketDataProvider.js';
import { fetchRapidApiUpcoming } from './rapidApiProvider.js';
import { scanUpcomingMatches as scanRssFallback } from '../webScanner.js';

const getMatchesTtl = () => Number(process.env.CACHE_MATCHES_MINUTES) || 20;

/**
 * Deduplicates fixtures across multiple providers by normalized team pair + format.
 * Prioritizes Sportmonks (because it carries team IDs & seasonId for REAL squad/stats fetch!).
 */
function mergeAndDedupe(allMatches) {
  const seen = new Map();
  for (const m of allMatches) {
    const a = (m.teamACode || '').toUpperCase();
    const b = (m.teamBCode || '').toUpperCase();
    if (!a || !b || a === b) continue;
    const key = `${[a, b].sort().join('-')}:${(m.format || 'T20').toUpperCase()}`;
    if (!seen.has(key)) {
      seen.set(key, m);
    } else {
      const existing = seen.get(key);
      // Upgrade to Sportmonks if duplicate comes from a weaker source
      if (existing.provider !== 'sportmonks' && m.provider === 'sportmonks') {
        seen.set(key, m);
      }
    }
  }
  return Array.from(seen.values());
}

/**
 * Runs the Multi-Provider Waterfall scan:
 *   Sportmonks v2  →  CricketData.org  →  RapidAPI Cricbuzz  →  Live Web RSS
 * Uses smart server-side caching so repeat clicks consume 0 API quota.
 */
export async function scanWithWaterfall({ force = false } = {}) {
  const cacheKey = 'waterfall:upcoming';
  if (!force) {
    const cached = getCache(cacheKey);
    if (cached) {
      return { ...cached, fromCache: true, providers: getProviderSnapshot() };
    }
  }

  const startedAt = Date.now();
  const collected = [];
  const sourcesChecked = [];

  // 1. Sportmonks Cricket API v2.0 (best real fixtures + real season squads + real last-5 stats!)
  const smRes = await fetchSportmonksUpcoming();
  sourcesChecked.push({
    name: 'Sportmonks API v2',
    ok: smRes.ok,
    count: smRes.matches.length,
    error: smRes.error || null,
  });
  if (smRes.ok) collected.push(...smRes.matches);

  // 2. CricketData.org (Waterfall backup / extra fixtures)
  const cdRes = await fetchCricketDataUpcoming();
  sourcesChecked.push({
    name: 'CricketData.org',
    ok: cdRes.ok,
    count: cdRes.matches.length,
    error: cdRes.error || null,
  });
  if (cdRes.ok) collected.push(...cdRes.matches);

  // 3. RapidAPI Cricbuzz (Waterfall backup / ILT20, Domestic, Leagues)
  const cbRes = await fetchRapidApiUpcoming();
  sourcesChecked.push({
    name: 'RapidAPI Cricbuzz',
    ok: cbRes.ok,
    count: cbRes.matches.length,
    error: cbRes.error || null,
  });
  if (cbRes.ok) collected.push(...cbRes.matches);

  // 4. Live Web RSS (always runs as backup if APIs yield few matches or to enrich IPL/BBL)
  let rssCount = 0;
  let totalHeadlinesScanned = 0;
  if (collected.length < 10) {
    const t0 = Date.now();
    const rssRes = await scanRssFallback();
    totalHeadlinesScanned = rssRes.totalHeadlinesScanned || 0;
    const rssMatches = rssRes.matches || [];
    rssCount = rssMatches.length;
    collected.push(...rssMatches);
    recordProviderCall('rss', {
      ok: true,
      ms: Date.now() - t0,
      info: `${totalHeadlinesScanned} headlines scanned`,
    });
    sourcesChecked.push({ name: 'Live Web RSS', ok: true, count: rssCount });
  } else {
    sourcesChecked.push({ name: 'Live Web RSS', ok: true, count: 0, note: 'Ready as news/backup layer' });
  }

  const merged = mergeAndDedupe(collected);

  // Put popular INTL / IPL / BBL / ILT20 matches first!
  const leagueRank = { INTL: 0, IPL: 1, BBL: 2, ILT20: 3, PSL: 4, SA20: 5, LEAGUE: 6 };
  merged.sort((x, y) => {
    const rx = leagueRank[x.league] ?? 9;
    const ry = leagueRank[y.league] ?? 9;
    if (rx !== ry) return rx - ry;
    return (x.sourceType?.startsWith('api-') ? 0 : 1) - (y.sourceType?.startsWith('api-') ? 0 : 1);
  });

  const payload = {
    scannedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    fromCache: false,
    sourcesChecked,
    totalHeadlinesScanned,
    liveWebMatchesCount: merged.filter((m) => m.sourceType !== 'curated').length,
    liveApiMatchesCount: merged.filter((m) => m.sourceType?.startsWith('api-')).length,
    matches: merged.slice(0, 30),
    providers: getProviderSnapshot(),
  };

  setCache(cacheKey, payload, getMatchesTtl());
  return payload;
}

/**
 * Fetches REAL squads + REAL last-5-match stats when Sportmonks IDs are available.
 */
export async function resolveRealSquads(matchContext) {
  if (matchContext.provider === 'sportmonks' && matchContext.localTeamId && matchContext.visitorTeamId) {
    const real = await fetchSportmonksMatchSquads({
      externalId: matchContext.externalId,
      localTeamId: matchContext.localTeamId,
      visitorTeamId: matchContext.visitorTeamId,
      seasonId: matchContext.seasonId,
      format: matchContext.format,
      teamACode: matchContext.teamACode,
      teamBCode: matchContext.teamBCode,
      teamAName: matchContext.teamAName || { en: matchContext.teamACode, bn: matchContext.teamACode },
      teamBName: matchContext.teamBName || { en: matchContext.teamBCode, bn: matchContext.teamBCode },
    });
    if (real && real.players.length >= 16) return real;
  }
  return null;
}
