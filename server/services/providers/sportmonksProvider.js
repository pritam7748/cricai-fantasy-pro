import { recordProviderCall, getCache, setCache } from './cache.js';
import { SERIES_SQUAD_OVERRIDES, matchesSquadName } from '../../data/seriesSquadOverrides.js';

const BASE = 'https://cricket.sportmonks.com/api/v2.0';

const getToken = () => process.env.SPORTMONKS_API_TOKEN || '';

const COLOR_PALETTE = [
  ['#1d4ed8', '#f97316'],
  ['#006a4e', '#f42a41'],
  ['#ca8a04', '#15803d'],
  ['#4c1d95', '#facc15'],
  ['#b91c1c', '#fbbf24'],
  ['#0f172a', '#38bdf8'],
  ['#0891b2', '#ffffff'],
  ['#be185d', '#fef08a'],
];

const colorForCode = (code = 'CR') => {
  let hash = 0;
  for (let i = 0; i < code.length; i++) hash = (hash * 31 + code.charCodeAt(i)) % COLOR_PALETTE.length;
  return COLOR_PALETTE[Math.abs(hash)];
};

const normalizeLeague = (leagueName = '', type = '') => {
  const l = leagueName.toLowerCase();
  if (l.includes('indian premier') || l.includes('ipl')) return 'IPL';
  if (l.includes('big bash') || l.includes('bbl')) return 'BBL';
  if (l.includes('twenty20 international') || l.includes('one day international') || l.includes('test') || type === 'T20I' || type === 'ODI' || type === 'TEST') {
    return 'INTL';
  }
  if (l.includes('international league') || l.includes('ilt20')) return 'ILT20';
  if (l.includes('psl') || l.includes('pakistan super')) return 'PSL';
  if (l.includes('sa20')) return 'SA20';
  return 'LEAGUE';
};

const mapRole = (posName = '') => {
  const p = posName.toLowerCase();
  if (p.includes('wicket')) return 'WK';
  if (p.includes('all')) return 'AR';
  if (p.includes('bowl')) return 'BOWL';
  return 'BAT';
};

const shortStyle = (bat = '', bowl = '') => {
  const b = bat.includes('left') ? 'LHB' : 'RHB';
  if (!bowl) return b;
  const bw = bowl.toLowerCase();
  let tag = '';
  if (bw.includes('legbreak') || bw.includes('leg-break')) tag = 'LS';
  else if (bw.includes('offbreak') || bw.includes('off-break')) tag = 'OS';
  else if (bw.includes('orthodox') || bw.includes('chinaman')) tag = 'LAO';
  else if (bw.includes('left-arm') && bw.includes('fast')) tag = 'LF';
  else if (bw.includes('fast-medium')) tag = 'RFM';
  else if (bw.includes('fast')) tag = 'RF';
  return tag ? `${b} / ${tag}` : b;
};

/** Standard Dream11-style fantasy points calculation from a REAL scorecard row */
function calcBatPoints(row) {
  const r = Number(row.score) || 0;
  const f = Number(row.four_x) || 0;
  const s = Number(row.six_x) || 0;
  const b = Number(row.ball) || 0;
  let pts = r + f * 1 + s * 2;
  if (r >= 100) pts += 16;
  else if (r >= 50) pts += 8;
  else if (r >= 30) pts += 4;
  if (r === 0 && b > 0 && row.active === false) pts -= 2;
  return pts;
}

function calcBowlPoints(row) {
  const w = Number(row.wickets) || 0;
  const m = Number(row.medians) || Number(row.maidens) || 0;
  let pts = w * 25 + m * 12;
  if (w >= 5) pts += 16;
  else if (w >= 4) pts += 8;
  else if (w >= 3) pts += 4;
  return pts;
}

export async function fetchSportmonksUpcoming() {
  const token = getToken();
  if (!token) return { ok: false, matches: [], error: 'No token' };

  const t0 = Date.now();
  try {
    const url = `${BASE}/fixtures?api_token=${token}&include=localteam,visitorteam,league,venue,tosswon&filter[status]=NS&sort=starting_at`;
    const res = await fetch(url, { signal: AbortSignal.timeout(11000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const list = json.data || [];

    const matches = list
      .filter((f) => f.localteam && f.visitorteam && f.localteam.name !== 'TBC' && f.visitorteam.name !== 'TBC')
      .slice(0, 24)
      .map((f) => {
        const league = normalizeLeague(f.league?.name || '', f.type || '');
        const format = (f.type || 'T20').toUpperCase();
        const codeA = (f.localteam.code || f.localteam.name.slice(0, 3)).toUpperCase();
        const codeB = (f.visitorteam.code || f.visitorteam.name.slice(0, 3)).toUpperCase();
        const [cA, aA] = colorForCode(codeA);
        const [cB, aB] = colorForCode(codeB);
        const venueText = [f.venue?.name, f.venue?.city].filter(Boolean).join(', ') || 'TBA';
        const isSpinRegion = /india|sri lanka|bangladesh|pakistan|dubai|sharjah|abu dhabi|mirpur|chennai|colombo/i.test(venueText);
        const isPaceRegion = /australia|england|new zealand|south africa|perth|melbourne|brisbane|lord|christchurch/i.test(venueText);
        const pitchType = isSpinRegion ? 'spin' : isPaceRegion ? 'pace' : 'balanced';
        const tossDone = Boolean(f.toss_won_team_id && f.tosswon?.name);
        const elecEn = f.elected === 'bowling' ? 'bowl' : f.elected === 'batting' ? 'bat' : (f.elected || 'bat');
        const tossInfo = tossDone
          ? {
              en: `${f.tosswon.name} won the toss and elected to ${elecEn}`,
              bn: `${f.tosswon.name} টসে জিতে ${f.elected === 'bowling' ? 'বোলিং' : 'ব্যাটিং'} বেছে নিয়েছে`,
            }
          : null;

        return {
          id: `sm-${f.id}`,
          externalId: String(f.id),
          provider: 'sportmonks',
          seasonId: f.season_id || null,
          localTeamId: f.localteam_id,
          visitorTeamId: f.visitorteam_id,
          league,
          teamACode: codeA,
          teamBCode: codeB,
          teamA: {
            code: codeA,
            name: { en: f.localteam.name, bn: f.localteam.name },
            color: cA,
            accent: aA,
          },
          teamB: {
            code: codeB,
            name: { en: f.visitorteam.name, bn: f.visitorteam.name },
            color: cB,
            accent: aB,
          },
          format,
          matchLabel: {
            en: `${f.league?.name || league} • ${f.round || format}`,
            bn: `${f.league?.name || league} • ${f.round || format}`,
          },
          venue: { en: venueText, bn: venueText },
          pitchType,
          parScore: format.includes('TEST') ? '300 - 360' : format.includes('ODI') ? '265 - 305' : '165 - 195',
          startTime: f.starting_at,
          lineupStatus: tossDone ? 'confirmed' : 'probable',
          tossInfo,
          sourceType: 'api-sportmonks',
          sourceName: 'Sportmonks API v2',
          headline: `${f.localteam.name} vs ${f.visitorteam.name} • ${f.round || format} (${f.league?.name || league})`,
          headlineUrl: '',
          pubDate: f.starting_at,
          relatedNews: [],
        };
      });

    recordProviderCall('sportmonks', {
      ok: true,
      ms: Date.now() - t0,
      info: `${matches.length} live upcoming fixtures`,
    });
    return { ok: true, matches };
  } catch (err) {
    recordProviderCall('sportmonks', { ok: false, ms: Date.now() - t0, error: err.message });
    return { ok: false, matches: [], error: err.message };
  }
}

/**
 * Fetches & caches recent completed fixtures with batting & bowling scorecards
 * so we calculate REAL Dream11 fantasy points for players!
 */
async function fetchRecentPlayerFormMap() {
  const cached = getCache('sm:recent-form-map');
  if (cached) return cached;

  const token = getToken();
  if (!token) return {};

  const t0 = Date.now();
  try {
    const url = `${BASE}/fixtures?api_token=${token}&filter[status]=Finished&include=batting.batsman,bowling.bowler&sort=-starting_at`;
    const res = await fetch(url, { signal: AbortSignal.timeout(13000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const fixtures = (json.data || []).slice(0, 100);

    // Map playerId -> array of { fixtureId, desc, pts }
    const formMap = {};

    for (const fx of fixtures) {
      const perMatch = new Map();

      for (const b of fx.batting || []) {
        const pid = b.player_id || b.batsman?.id;
        if (!pid) continue;
        const prev = perMatch.get(pid) || { runs: 0, balls: 0, wkts: 0, bowlRuns: 0, pts: 0, didBat: false, didBowl: false };
        prev.didBat = true;
        prev.runs += Number(b.score) || 0;
        prev.balls += Number(b.ball) || 0;
        prev.pts += calcBatPoints(b);
        perMatch.set(pid, prev);
      }

      for (const bw of fx.bowling || []) {
        const pid = bw.player_id || bw.bowler?.id;
        if (!pid) continue;
        const prev = perMatch.get(pid) || { runs: 0, balls: 0, wkts: 0, bowlRuns: 0, pts: 0, didBat: false, didBowl: false };
        prev.didBowl = true;
        prev.wkts += Number(bw.wickets) || 0;
        prev.bowlRuns += Number(bw.runs) || 0;
        prev.pts += calcBowlPoints(bw);
        perMatch.set(pid, prev);
      }

      for (const [pid, st] of perMatch.entries()) {
        if (!formMap[pid]) formMap[pid] = [];
        if (formMap[pid].length >= 5) continue;
        const batPart = st.didBat ? `${st.runs}(${st.balls})` : '';
        const bowlPart = st.didBowl ? `${st.wkts}/${st.bowlRuns}` : '';
        const desc = [batPart, bowlPart].filter(Boolean).join(' & ') || 'DNB';
        formMap[pid].push({ desc, pts: Math.max(0, Math.round(st.pts)) });
      }
    }

    setCache('sm:recent-form-map', formMap, 30);
    recordProviderCall('sportmonks', {
      ok: true,
      ms: Date.now() - t0,
      info: `Indexed real stats for ${Object.keys(formMap).length} players`,
    });
    return formMap;
  } catch (err) {
    recordProviderCall('sportmonks', { ok: false, ms: Date.now() - t0, error: err.message });
    return {};
  }
}

async function fetchTeamSeasonSquad(teamId, seasonId) {
  const cacheKey = `sm:squad:${teamId}:${seasonId || 'all'}`;
  const cached = getCache(cacheKey);
  if (cached) return cached;

  const token = getToken();
  if (!token || !teamId) return [];

  try {
    let squad = [];
    if (seasonId) {
      const r = await fetch(`${BASE}/teams/${teamId}/squad/${seasonId}?api_token=${token}`, {
        signal: AbortSignal.timeout(10000),
      });
      if (r.ok) {
        const j = await r.json();
        squad = j.data?.squad || [];
      }
    }
    if (squad.length < 11) {
      const r = await fetch(`${BASE}/teams/${teamId}?api_token=${token}&include=squad`, {
        signal: AbortSignal.timeout(10000),
      });
      if (r.ok) {
        const j = await r.json();
        squad = (j.data?.squad || []).slice(-18);
      }
    }
    setCache(cacheKey, squad, 60);
    return squad;
  } catch {
    return [];
  }
}

/**
 * Fetches official fixture lineup (Playing XI after toss) + toss result.
 * Always hits live (short 2-min cache) right near match time so post-toss updates land fast!
 */
async function fetchFixtureLineupAndToss(fixtureId) {
  if (!fixtureId) return null;
  const cacheKey = `sm:lineup:${fixtureId}`;
  const cached = getCache(cacheKey);
  if (cached) return cached;

  const token = getToken();
  if (!token) return null;

  try {
    const url = `${BASE}/fixtures/${fixtureId}?api_token=${token}&include=lineup,tosswon,localteam,visitorteam,venue`;
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) return null;
    const json = await res.json();
    const d = json.data;
    if (!d) return null;

    const lineup = Array.isArray(d.lineup) ? d.lineup : [];
    const elecEn = d.elected === 'bowling' ? 'bowl' : d.elected === 'batting' ? 'bat' : (d.elected || 'bat');
    const tossInfo =
      d.toss_won_team_id && d.tosswon?.name
        ? {
            en: `${d.tosswon.name} won the toss and elected to ${elecEn}`,
            bn: `${d.tosswon.name} টসে জিতে ${d.elected === 'bowling' ? 'বোলিং' : 'ব্যাটিং'} বেছে নিয়েছে`,
          }
        : null;

    const result = {
      status: d.status || 'NS',
      startingAt: d.starting_at || null,
      tossInfo,
      lineup,
      isConfirmed: lineup.length >= 18,
    };
    setCache(cacheKey, result, result.isConfirmed ? 15 : 2);
    return result;
  } catch {
    return null;
  }
}

/**
 * Finds a team's OWN most recent completed match of the SAME format (T20I/T20/ODI/TEST)
 * and extracts the EXACT 11 players who actually played in that match!
 */
async function fetchTeamLastMatchXI(teamId, matchFormat = 'T20') {
  if (!teamId) return { ids: new Set(), players: [], meta: null };
  const fmtBucket = /test/i.test(matchFormat)
    ? 'test'
    : /odi/i.test(matchFormat)
      ? 'odi'
      : 't20';
  const cacheKey = `sm:lastxi:${teamId}:${fmtBucket}`;
  const cached = getCache(cacheKey);
  if (cached) return { ...cached, ids: new Set(cached.idList) };

  const token = getToken();
  if (!token) return { ids: new Set(), players: [], meta: null };

  try {
    const [homeRes, awayRes] = await Promise.all([
      fetch(
        `${BASE}/fixtures?api_token=${token}&filter[status]=Finished&filter[localteam_id]=${teamId}&include=localteam,visitorteam,lineup&sort=-starting_at`,
        { signal: AbortSignal.timeout(10000) }
      ).then((r) => (r.ok ? r.json() : { data: [] })),
      fetch(
        `${BASE}/fixtures?api_token=${token}&filter[status]=Finished&filter[visitorteam_id]=${teamId}&include=localteam,visitorteam,lineup&sort=-starting_at`,
        { signal: AbortSignal.timeout(10000) }
      ).then((r) => (r.ok ? r.json() : { data: [] })),
    ]);

    const combined = [...(homeRes.data || []), ...(awayRes.data || [])]
      .filter((f) => Array.isArray(f.lineup) && f.lineup.length >= 16)
      .sort((a, b) => new Date(b.starting_at) - new Date(a.starting_at));

    const matchSameFmt = combined.find((f) => {
      const t = (f.type || '').toLowerCase();
      if (fmtBucket === 'test') return t.includes('test');
      if (fmtBucket === 'odi') return t.includes('odi');
      return t.includes('t20');
    });

    const chosen = matchSameFmt || combined[0];
    if (!chosen) return { ids: new Set(), players: [], meta: null };

    const xiPlayers = chosen.lineup
      .filter((p) => Number(p.lineup?.team_id) === Number(teamId) && !p.lineup?.substitution)
      .slice(0, 11);

    const idList = xiPlayers.map((p) => p.id);
    const meta = {
      fixtureId: chosen.id,
      matchLabel: `${chosen.localteam?.name || ''} vs ${chosen.visitorteam?.name || ''}`.trim(),
      format: chosen.type || matchFormat,
      date: chosen.starting_at,
      xiCount: xiPlayers.length,
    };
    const payload = { idList, players: xiPlayers, meta };
    setCache(cacheKey, payload, 60);
    return { ...payload, ids: new Set(idList) };
  } catch {
    return { ids: new Set(), players: [], meta: null };
  }
}

/**
 * Pulls REAL squads & REAL recent match fantasy points from Sportmonks for a fixture!
 * - Post-Toss (`lineupStatus: 'confirmed'`): uses OFFICIAL fixture Playing XI & drops non-playing players!
 * - Pre-Toss (`lineupStatus: 'probable'`): uses each team's OWN LAST MATCH XI (same format!)
 * - Always returns `fullSquad` (all season squad players + last XI) so user can search, add & remove ANY player!
 */
export async function fetchSportmonksMatchSquads({
  externalId,
  localTeamId,
  visitorTeamId,
  seasonId,
  format = 'T20',
  teamACode,
  teamBCode,
  teamAName,
  teamBName,
}) {
  const token = getToken();
  if (!token || !localTeamId || !visitorTeamId) return null;

  const [lineupRes, sqA, sqB, formMap, lastA, lastB] = await Promise.all([
    fetchFixtureLineupAndToss(externalId),
    fetchTeamSeasonSquad(localTeamId, seasonId),
    fetchTeamSeasonSquad(visitorTeamId, seasonId),
    fetchRecentPlayerFormMap(),
    fetchTeamLastMatchXI(localTeamId, format),
    fetchTeamLastMatchXI(visitorTeamId, format),
  ]);

  const isConfirmed = Boolean(lineupRes?.isConfirmed);
  const playingRaw = isConfirmed ? lineupRes.lineup : [];

  const mapPlayer = (p, teamCode, teamName, { inPlayingXI = false, inLastMatchXI = false, isSub = false }) => {
    const [color, accent] = colorForCode(teamCode);
    const realLast5 = formMap[p.id] || [];
    const hasRealStats = realLast5.length > 0;
    const role = mapRole(p.position?.name || '');
    const baseAvg = hasRealStats
      ? Math.round(realLast5.reduce((s, m) => s + m.pts, 0) / realLast5.length)
      : role === 'AR'
        ? 52
        : role === 'BOWL'
          ? 46
          : 44;

    const last5 = hasRealStats ? realLast5 : [{ desc: 'No recent', pts: baseAvg }];
    const credits = Number(Math.min(9.5, Math.max(7.0, Math.round((6.5 + baseAvg / 26) * 2) / 2)).toFixed(1));
    const ownership = Math.min(86, Math.max(18, Math.round(25 + baseAvg * 0.65)));

    return {
      id: `sm-p-${p.id}`,
      rawPlayerId: p.id,
      name: { en: p.fullname || `${p.firstname || ''} ${p.lastname || ''}`.trim(), bn: p.fullname || '' },
      surname: (p.lastname || p.fullname || '').toLowerCase(),
      role,
      credits,
      style: shortStyle(p.battingstyle || '', p.bowlingstyle || ''),
      batPos: role === 'WK' ? 3 : role === 'BAT' ? 3 : role === 'AR' ? 6 : 9,
      overs: role === 'BOWL' ? 4 : role === 'AR' ? 3 : 0,
      ownership,
      last5,
      hasRealStats,
      realMatchesCount: realLast5.length,
      inPlayingXI,
      inLastMatchXI,
      isCaptainXI: Boolean(p.lineup?.captain),
      isWicketkeeperXI: Boolean(p.lineup?.wicketkeeper),
      isSubstitute: isSub,
      _team: { code: teamCode, name: teamName, color, accent },
    };
  };

  // Deduplicate union of season squad + last match XI + confirmed XI
  const buildFullPool = (seasonList, lastRes, confirmedList, teamCode, teamName) => {
    const byId = new Map();
    const lastIds = lastRes?.ids || new Set();
    const confIds = new Set(confirmedList.map((p) => p.id));

    for (const p of seasonList) {
      if (!byId.has(p.id)) {
        byId.set(
          p.id,
          mapPlayer(p, teamCode, teamName, {
            inPlayingXI: isConfirmed ? confIds.has(p.id) : lastIds.has(p.id),
            inLastMatchXI: lastIds.has(p.id),
          })
        );
      }
    }
    for (const p of lastRes?.players || []) {
      if (!byId.has(p.id)) {
        byId.set(
          p.id,
          mapPlayer(p, teamCode, teamName, {
            inPlayingXI: isConfirmed ? confIds.has(p.id) : true,
            inLastMatchXI: true,
          })
        );
      }
    }
    for (const p of confirmedList) {
      byId.set(
        p.id,
        mapPlayer(p, teamCode, teamName, {
          inPlayingXI: true,
          inLastMatchXI: lastIds.has(p.id),
        })
      );
    }
    return Array.from(byId.values());
  };

  // ================= CASE A: OFFICIAL LINEUP IS OUT (POST-TOSS!) =================
  if (isConfirmed) {
    const confA = playingRaw.filter((p) => Number(p.lineup?.team_id) === Number(localTeamId) && !p.lineup?.substitution);
    const confB = playingRaw.filter((p) => Number(p.lineup?.team_id) === Number(visitorTeamId) && !p.lineup?.substitution);

    const fullA = buildFullPool(sqA, lastA, confA, teamACode, teamAName);
    const fullB = buildFullPool(sqB, lastB, confB, teamBCode, teamBName);
    const fullSquad = [...fullA, ...fullB];
    const activePlayers = fullSquad.filter((p) => p.inPlayingXI);
    const excludedNonPlayingPlayers = fullSquad
      .filter((p) => !p.inPlayingXI)
      .map((p) => ({ id: p.id, name: p.name.en, teamCode: p._team.code, role: p.role }))
      .slice(0, 40);

    return {
      source: 'sportmonks-live',
      lineupStatus: 'confirmed',
      tossInfo: lineupRes.tossInfo,
      startingAt: lineupRes.startingAt,
      matchStatus: lineupRes.status,
      excludedNonPlayingCount: excludedNonPlayingPlayers.length,
      excludedNonPlayingPlayers,
      lastMatchMeta: { teamA: lastA.meta, teamB: lastB.meta },
      realStatsPlayers: activePlayers.filter((p) => p.hasRealStats).length,
      totalPlayers: activePlayers.length,
      players: activePlayers,
      fullSquad,
    };
  }

  // ================= CASE B: PRE-TOSS (VERIFIED SERIES SQUAD OR LAST MATCH XI!) =================
  const fullA = buildFullPool(sqA, lastA, [], teamACode, teamAName);
  const fullB = buildFullPool(sqB, lastB, [], teamACode === teamBCode ? teamBCode : teamBCode, teamBName);
  const fullSquad = [...fullA, ...fullB];

  // Check if we have a verified official 15-man series squad for this fixture
  const override = externalId ? SERIES_SQUAD_OVERRIDES[String(externalId)] : null;
  let activeA;
  let activeB;
  let seriesSquadVerified = false;
  let seriesSquadLabel = null;
  let excludedNonPlayingPlayers = [];

  if (override) {
    seriesSquadVerified = true;
    seriesSquadLabel = override.sourceLabel;
    // STRICTLY filter to ONLY players in the announced 15-man series squad (drops Nitish Kumar Reddy, Bumrah, etc.!)
    const inSquadA = fullA
      .filter((p) => matchesSquadName(p.name.en, override.teamA))
      .map((p) => ({ ...p, inSeriesSquad: true, inPlayingXI: true }));
    const inSquadB = fullB
      .filter((p) => matchesSquadName(p.name.en, override.teamB))
      .map((p) => ({ ...p, inSeriesSquad: true, inPlayingXI: true }));

    // Prioritize Last-Match XI players who ARE in the announced series squad, then fill up to 11-15
    activeA = inSquadA.sort((a, b) => (b.inLastMatchXI ? 1 : 0) - (a.inLastMatchXI ? 1 : 0) || (b.hasRealStats ? 1 : 0) - (a.hasRealStats ? 1 : 0));
    activeB = inSquadB.sort((a, b) => (b.inLastMatchXI ? 1 : 0) - (a.inLastMatchXI ? 1 : 0) || (b.hasRealStats ? 1 : 0) - (a.hasRealStats ? 1 : 0));

    const keptIds = new Set([...activeA, ...activeB].map((p) => p.id));
    excludedNonPlayingPlayers = fullSquad
      .filter((p) => !keptIds.has(p.id))
      .map((p) => ({ id: p.id, name: p.name.en, teamCode: p._team.code, role: p.role }))
      .slice(0, 40);
  } else {
    // Prefer each team's ACTUAL last match XI (11 + 11 = 22); pad safely from season squad only if <11
    activeA = fullA.filter((p) => p.inLastMatchXI);
    activeB = fullB.filter((p) => p.inLastMatchXI);

    const padIfShort = (active, full) => {
      if (active.length >= 11) return active;
      const used = new Set(active.map((x) => x.id));
      const extras = full
        .filter((x) => !used.has(x.id))
        .sort((a, b) => (b.hasRealStats ? 1 : 0) - (a.hasRealStats ? 1 : 0) || b.ownership - a.ownership);
      for (const p of extras) {
        if (active.length >= 11) break;
        active.push({ ...p, inPlayingXI: true });
        used.add(p.id);
      }
      return active;
    };

    activeA = padIfShort(activeA, fullA);
    activeB = padIfShort(activeB, fullB);
  }

  const players = [...activeA, ...activeB];
  if (players.length < 16) return null;

  return {
    source: 'sportmonks-live',
    lineupStatus: 'probable',
    seriesSquadVerified,
    seriesSquadLabel,
    tossInfo: lineupRes?.tossInfo || null,
    startingAt: lineupRes?.startingAt || null,
    matchStatus: lineupRes?.status || 'NS',
    excludedNonPlayingCount: excludedNonPlayingPlayers.length,
    excludedNonPlayingPlayers,
    lastMatchMeta: { teamA: lastA.meta, teamB: lastB.meta },
    realStatsPlayers: players.filter((p) => p.hasRealStats).length,
    totalPlayers: players.length,
    players,
    fullSquad,
  };
}
