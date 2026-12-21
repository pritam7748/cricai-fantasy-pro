import {
  AnalysisResponse,
  AnalyzedPlayer,
  FantasyTeam,
  PlayerRole,
  ScanResponse,
  TeamBadge,
  UpcomingMatch,
} from '../types/fantasy';

// Import pure ESM squad data shared with the server (bundled cleanly by Vite)
import { TEAM_CATALOG } from '../../../server/data/teamSquads.js';

interface RawPlayer {
  id: string;
  name: { en: string; bn: string };
  surname: string;
  role: PlayerRole;
  credits: number;
  style: string;
  batPos: number;
  overs: number;
  ownership: number;
  last5: Array<{ desc: string; pts: number }>;
}

interface RawTeam {
  code: string;
  league: string;
  name: { en: string; bn: string };
  color: string;
  accent: string;
  players: RawPlayer[];
}

const CATALOG = TEAM_CATALOG as Record<string, RawTeam>;

const RULES = {
  teamSize: 11,
  maxCredits: 100,
  roles: {
    WK: { min: 1, max: 4 },
    BAT: { min: 3, max: 6 },
    AR: { min: 1, max: 4 },
    BOWL: { min: 3, max: 6 },
  } as Record<PlayerRole, { min: number; max: number }>,
  minPerTeam: 4,
  maxPerTeam: 7,
};

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const mean = (arr: number[]) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
const stdDev = (arr: number[]) => {
  if (arr.length <= 1) return 0;
  const m = mean(arr);
  return Math.sqrt(arr.reduce((s, x) => s + (x - m) ** 2, 0) / arr.length);
};

const futureIso = (hoursFromNow: number) =>
  new Date(Date.now() + hoursFromNow * 3600 * 1000).toISOString();

const FIXTURE_TEMPLATES: Array<{
  a: string;
  b: string;
  league: string;
  format: string;
  label: string;
  venue: { en: string; bn: string };
  pitchType: 'batting' | 'spin' | 'pace' | 'balanced';
  parScore: string;
  hoursAhead: number;
}> = [
  { a: 'IND', b: 'SL', league: 'INTL', format: 'T20I', label: '1st T20I', venue: { en: 'Rajkot, India', bn: 'রাজকোট, ভারত' }, pitchType: 'batting', parScore: '185 - 205', hoursAhead: 24 },
  { a: 'AUS', b: 'NZ', league: 'INTL', format: 'TEST', label: '2nd Test', venue: { en: 'MCG, Melbourne', bn: 'এমসিজি, মেলবোর্ন' }, pitchType: 'pace', parScore: '310 - 355', hoursAhead: 46 },
  { a: 'BAN', b: 'ENG', league: 'INTL', format: 'ODI', label: '2nd ODI', venue: { en: 'Mirpur, Dhaka', bn: 'মিরপুর, ঢাকা' }, pitchType: 'spin', parScore: '235 - 260', hoursAhead: 30 },
  { a: 'PAK', b: 'SA', league: 'INTL', format: 'ODI', label: '3rd ODI', venue: { en: 'Lahore, Pakistan', bn: 'লাহোর, পাকিস্তান' }, pitchType: 'batting', parScore: '285 - 315', hoursAhead: 54 },
  { a: 'WI', b: 'AFG', league: 'INTL', format: 'T20I', label: '2nd T20I', venue: { en: 'Barbados', bn: 'বার্বাডোস' }, pitchType: 'balanced', parScore: '165 - 185', hoursAhead: 68 },
  { a: 'MI', b: 'CSK', league: 'IPL', format: 'T20', label: 'IPL El Clásico', venue: { en: 'Wankhede, Mumbai', bn: 'ওয়াংখেড়ে, মুম্বাই' }, pitchType: 'batting', parScore: '188 - 212', hoursAhead: 38 },
  { a: 'KKR', b: 'RCB', league: 'IPL', format: 'T20', label: 'IPL Match', venue: { en: 'Eden Gardens, Kolkata', bn: 'ইডেন গার্ডেনস, কলকাতা' }, pitchType: 'batting', parScore: '185 - 208', hoursAhead: 62 },
  { a: 'SRH', b: 'MI', league: 'IPL', format: 'T20', label: 'IPL Match', venue: { en: 'Hyderabad, India', bn: 'হায়দরাবাদ, ভারত' }, pitchType: 'batting', parScore: '195 - 220', hoursAhead: 86 },
  { a: 'SYS', b: 'SYT', league: 'BBL', format: 'T20', label: 'Sydney Smash', venue: { en: 'SCG, Sydney', bn: 'এসসিজি, সিডনি' }, pitchType: 'balanced', parScore: '165 - 184', hoursAhead: 18 },
  { a: 'PRS', b: 'BRH', league: 'BBL', format: 'T20', label: 'BBL Clash', venue: { en: 'Optus Stadium, Perth', bn: 'অপটাস স্টেডিয়াম, পার্থ' }, pitchType: 'pace', parScore: '168 - 186', hoursAhead: 42 },
];

export function scanMatchesStatic(): ScanResponse {
  const matches: UpcomingMatch[] = FIXTURE_TEMPLATES.filter((f) => CATALOG[f.a] && CATALOG[f.b]).map((f) => {
    const tA = CATALOG[f.a];
    const tB = CATALOG[f.b];
    const iso = futureIso(f.hoursAhead);
    return {
      id: `${f.a.toLowerCase()}-vs-${f.b.toLowerCase()}-${f.format.toLowerCase()}`,
      league: f.league,
      teamACode: f.a,
      teamBCode: f.b,
      teamA: { code: tA.code, name: tA.name, color: tA.color, accent: tA.accent },
      teamB: { code: tB.code, name: tB.name, color: tB.color, accent: tB.accent },
      format: f.format,
      matchLabel: { en: `${f.league} • ${f.label}`, bn: `${f.league} • ${f.label}` },
      venue: f.venue,
      pitchType: f.pitchType,
      parScore: f.parScore,
      startTime: iso,
      lineupStatus: 'probable',
      sourceType: 'curated',
      sourceName: 'GitHub Pages Static Mode',
      headline: `${tA.name.en} vs ${tB.name.en} — ${f.label} (${f.venue.en})`,
      headlineUrl: '',
      pubDate: iso,
      relatedNews: [],
    };
  });

  return {
    scannedAt: new Date().toISOString(),
    durationMs: 120,
    fromCache: true,
    sourcesChecked: [
      { name: 'Static Mode (INTL/IPL/BBL)', ok: true, count: matches.length },
      { name: 'Live API Backend', ok: false, count: 0, note: 'Optional Render backend for live Sportmonks/CricketData' },
    ],
    totalHeadlinesScanned: 0,
    liveWebMatchesCount: 0,
    liveApiMatchesCount: 0,
    matches,
  };
}

function scorePlayer(p: RawPlayer, team: RawTeam, pitchType: string, format: string): AnalyzedPlayer {
  const ptsArr = p.last5.map((m) => m.pts);
  const avgPts = mean(ptsArr);
  const sd = stdDev(ptsArr);
  const weights = [0.3, 0.24, 0.2, 0.14, 0.12];
  const weighted = ptsArr.reduce((s, x, i) => s + x * (weights[i] || 0.1), 0);
  const formScore = clamp((weighted / 115) * 100, 30, 99);
  const consistencyScore = clamp(100 - (sd / Math.max(avgPts, 1)) * 68, 35, 97);

  const isSpin = /LAO|LS|OS|LAC/.test(p.style);
  const isPace = /RF|LF|RFM|LFM/.test(p.style);
  let venueFit = 74;
  if (pitchType === 'spin') venueFit = isSpin ? 94 : p.role === 'AR' ? 82 : isPace ? 64 : 71;
  else if (pitchType === 'pace') venueFit = isPace ? 93 : p.batPos <= 4 ? 76 : isSpin ? 62 : 72;
  else if (pitchType === 'batting') venueFit = p.batPos <= 4 ? 95 : p.role === 'AR' ? 80 : 62;
  else venueFit = p.role === 'AR' ? 88 : 76;

  let formatFit = 74;
  if (format === 'T20' || format === 'T20I') {
    formatFit = p.role === 'AR' && p.overs >= 3 ? 94 : p.batPos <= 3 ? 90 : p.role === 'BOWL' ? 84 : 74;
  } else if (format === 'ODI') {
    formatFit = p.batPos <= 4 ? 92 : p.role === 'AR' ? 90 : 80;
  } else {
    formatFit = p.role === 'AR' ? 90 : p.role === 'BOWL' ? 88 : 85;
  }

  const aiScore = Number(
    clamp(formScore * 0.38 + consistencyScore * 0.2 + venueFit * 0.22 + formatFit * 0.2, 28, 99).toFixed(1)
  );
  const ceiling = Math.max(...ptsArr);
  const captainScore = Number(
    (aiScore * 0.55 + clamp((ceiling / 135) * 100, 30, 100) * 0.25 + (p.role === 'AR' ? 18 : p.batPos <= 3 ? 14 : 10)).toFixed(1)
  );

  const last2 = p.last5.slice(0, 2).map((x) => x.desc).join(', ');
  return {
    ...p,
    teamCode: team.code,
    teamName: team.name,
    teamColor: team.color,
    teamAccent: team.accent,
    avgPts: Math.round(avgPts),
    ceiling,
    formScore: Math.round(formScore),
    consistencyScore: Math.round(consistencyScore),
    venueFit: Math.round(venueFit),
    aiScore,
    captainScore,
    riskTag: p.ownership >= 62 ? 'Safe' : p.ownership >= 42 ? 'Balanced' : 'Differential',
    signal: null,
    reason: {
      en: `Avg ${Math.round(avgPts)} pts (Last 2: ${last2})`,
      bn: `গড় ${Math.round(avgPts)} পয়েন্ট (শেষ ২ ম্যাচ: ${last2})`,
    },
  };
}

function isValid(players: AnalyzedPlayer[]) {
  if (players.length !== 11) return false;
  if (players.reduce((s, p) => s + p.credits, 0) > 100.001) return false;
  const rc: Record<PlayerRole, number> = { WK: 0, BAT: 0, AR: 0, BOWL: 0 };
  const tc: Record<string, number> = {};
  for (const p of players) {
    rc[p.role] += 1;
    tc[p.teamCode] = (tc[p.teamCode] || 0) + 1;
  }
  for (const r of ['WK', 'BAT', 'AR', 'BOWL'] as PlayerRole[]) {
    if (rc[r] < RULES.roles[r].min || rc[r] > RULES.roles[r].max) return false;
  }
  const vals = Object.values(tc);
  return vals.length === 2 && vals.every((v) => v >= 4 && v <= 7);
}

export function analyzeMatchStatic(
  match: UpcomingMatch,
  lockedIds: string[] = [],
  excludedIds: string[] = []
): AnalysisResponse {
  const tA = CATALOG[match.teamACode];
  const tB = CATALOG[match.teamBCode];
  if (!tA || !tB) {
    throw new Error(`Squad unavailable in static mode for ${match.teamACode} vs ${match.teamBCode}`);
  }

  const players = [
    ...tA.players.map((p) => scorePlayer(p, tA, match.pitchType, match.format)),
    ...tB.players.map((p) => scorePlayer(p, tB, match.pitchType, match.format)),
  ].sort((a, b) => b.aiScore - a.aiScore);

  const lockedSet = new Set(lockedIds);
  const excludedSet = new Set(excludedIds);
  const pool = players
    .filter((p) => !excludedSet.has(p.id) || lockedSet.has(p.id))
    .sort((a, b) => (lockedSet.has(b.id) ? 1000 : 0) + b.aiScore - ((lockedSet.has(a.id) ? 1000 : 0) + a.aiScore));

  const selected = pool.filter((p) => lockedSet.has(p.id)).slice(0, 11);
  const used = new Set(selected.map((p) => p.id));
  const rc: Record<PlayerRole, number> = { WK: 0, BAT: 0, AR: 0, BOWL: 0 };
  const tc: Record<string, number> = { [tA.code]: 0, [tB.code]: 0 };
  let credits = 0;
  for (const p of selected) {
    rc[p.role] += 1;
    tc[p.teamCode] = (tc[p.teamCode] || 0) + 1;
    credits += p.credits;
  }

  const addIfOk = (p: AnalyzedPlayer) => {
    if (used.has(p.id) || selected.length >= 11) return false;
    if (rc[p.role] >= RULES.roles[p.role].max) return false;
    if ((tc[p.teamCode] || 0) >= 7) return false;
    if (credits + p.credits > 100) return false;
    selected.push(p);
    used.add(p.id);
    rc[p.role] += 1;
    tc[p.teamCode] = (tc[p.teamCode] || 0) + 1;
    credits += p.credits;
    return true;
  };

  for (const r of ['WK', 'AR', 'BAT', 'BOWL'] as PlayerRole[]) {
    for (const p of pool.filter((x) => x.role === r)) {
      if (rc[r] >= RULES.roles[r].min) break;
      addIfOk(p);
    }
  }
  for (const p of pool) {
    if (selected.length >= 11) break;
    addIfOk(p);
  }

  const capSorted = [...selected].sort((a, b) => b.captainScore - a.captainScore);
  const captain = capSorted[0];
  const viceCaptain = capSorted[1];
  const expPts = Number(
    selected.reduce((s, p) => s + p.avgPts * (p.id === captain?.id ? 2 : p.id === viceCaptain?.id ? 1.5 : 1), 0).toFixed(1)
  );

  const pitchText: Record<string, { label: { en: string; bn: string }; note: { en: string; bn: string } }> = {
    batting: {
      label: { en: 'Batting Friendly', bn: 'ব্যাটিং সহায়ক' },
      note: { en: 'Flat deck favors top-order batters and power-hitters.', bn: 'ফ্ল্যাট পিচে টপ-অর্ডার ব্যাটার ও পাওয়ার-হিটাররা এগিয়ে থাকবে।' },
    },
    spin: {
      label: { en: 'Spin Friendly', bn: 'স্পিন সহায়ক' },
      note: { en: 'Turn expected — spin all-rounders & wrist spinners get boosted.', bn: 'স্পিন সহায়ক পিচে অলরাউন্ডার ও স্পিনাররা বাড়তি সুবিধা পাবে।' },
    },
    pace: {
      label: { en: 'Pace & Bounce', bn: 'পেস ও বাউন্স' },
      note: { en: 'Seam movement early on — strike pacers prioritized.', bn: 'শুরুতে পেস ও বাউন্স থাকবে — স্ট্রাইক পেসাররা এগিয়ে থাকবে।' },
    },
    balanced: {
      label: { en: 'Balanced Deck', bn: 'ব্যালেন্সড পিচ' },
      note: { en: 'Even contest — all-rounders make top C/VC picks.', bn: 'ব্যাট ও বলের সমান লড়াই — অলরাউন্ডাররা সেরা C/VC পছন্দ।' },
    },
  };

  const toBadge = (tm: RawTeam): TeamBadge => ({ code: tm.code, name: tm.name, color: tm.color, accent: tm.accent });

  return {
    dataSource: 'curated-db',
    realStatsPlayers: 0,
    lineupStatus: 'probable',
    tossInfo: null,
    startTime: match.startTime || null,
    excludedNonPlayingCount: 0,
    excludedNonPlayingPlayers: [],
    matchMeta: {
      teamA: toBadge(tA),
      teamB: toBadge(tB),
      format: match.format,
      pitchType: match.pitchType,
      pitchSource: 'venue-profile',
      pitchInfo: pitchText[match.pitchType] || pitchText.balanced,
    },
    webIntel: { headlines: [], alertsCount: 0, playerAlerts: [] },
    players,
    bestTeam: {
      players: selected,
      captain,
      viceCaptain,
      credits: Number(credits.toFixed(1)),
      expectedPts: expPts,
      roleCounts: rc,
      teamCounts: tc,
      captainReason: {
        en: `${captain.name.en} leads captaincy rating (${captain.captainScore}) — avg ${captain.avgPts} pts.`,
        bn: `${captain.name.bn}-এর ক্যাপ্টেনসি রেটিং সর্বোচ্চ (${captain.captainScore}) — গড় ${captain.avgPts} পয়েন্ট।`,
      },
      vcReason: {
        en: `${viceCaptain.name.en} offers strong VC balance (${viceCaptain.captainScore}) — ${viceCaptain.consistencyScore}% consistency.`,
        bn: `${viceCaptain.name.bn} নির্ভরযোগ্য ভাইস-ক্যাপ্টেন পছন্দ (${viceCaptain.captainScore}) — ${viceCaptain.consistencyScore}% কনসিস্টেন্সি।`,
      },
    },
    analyzedAt: new Date().toISOString(),
  };
}

export function generate20GLStatic(
  players: AnalyzedPlayer[],
  teamACode: string,
  teamBCode: string,
  lockedIds: string[] = [],
  excludedIds: string[] = []
): FantasyTeam[] {
  const strategies = [
    { id: 'balanced', label: { en: 'Balanced Core', bn: 'ব্যালেন্সড কোর' }, risk: 'Low', count: 5 },
    { id: 'teamA', label: { en: `${teamACode} Win`, bn: `${teamACode} জয়` }, risk: 'Medium', count: 4 },
    { id: 'teamB', label: { en: `${teamBCode} Win`, bn: `${teamBCode} জয়` }, risk: 'Medium', count: 4 },
    { id: 'bowlerHeavy', label: { en: 'Bowler Heavy', bn: 'বোলার হেভি' }, risk: 'Medium', count: 4 },
    { id: 'differential', label: { en: 'GL Differential', bn: 'জিএল ডিফারেনশিয়াল' }, risk: 'High', count: 3 },
  ];

  const lockedSet = new Set(lockedIds);
  const excludedSet = new Set(excludedIds);
  const seen = new Set<string>();
  const results: FantasyTeam[] = [];

  const build = (strat: (typeof strategies)[number]): FantasyTeam | null => {
    const ranked = players
      .filter((p) => !excludedSet.has(p.id) || lockedSet.has(p.id))
      .map((p) => {
        let w = (lockedSet.has(p.id) ? 1000 : 0) + p.aiScore + (Math.random() - 0.35) * 14;
        if (strat.id === 'teamA') w += p.teamCode === teamACode ? 16 : -4;
        if (strat.id === 'teamB') w += p.teamCode === teamBCode ? 16 : -4;
        if (strat.id === 'bowlerHeavy') w += p.role === 'BOWL' ? 20 : p.role === 'AR' ? 14 : -4;
        if (strat.id === 'differential') w += (100 - p.ownership) * 0.36;
        return { p, w };
      })
      .sort((a, b) => b.w - a.w)
      .map((x) => x.p);

    const sel = ranked.filter((p) => lockedSet.has(p.id)).slice(0, 11);
    const used = new Set(sel.map((p) => p.id));
    const rc: Record<PlayerRole, number> = { WK: 0, BAT: 0, AR: 0, BOWL: 0 };
    const tc: Record<string, number> = { [teamACode]: 0, [teamBCode]: 0 };
    let cr = 0;
    for (const p of sel) {
      rc[p.role] += 1;
      tc[p.teamCode] = (tc[p.teamCode] || 0) + 1;
      cr += p.credits;
    }

    const can = (p: AnalyzedPlayer, maxCap: number) =>
      !used.has(p.id) &&
      sel.length < 11 &&
      rc[p.role] < RULES.roles[p.role].max &&
      (tc[p.teamCode] || 0) < maxCap &&
      cr + p.credits <= 100;

    for (const r of ['WK', 'BAT', 'AR', 'BOWL'] as PlayerRole[]) {
      for (const p of ranked.filter((x) => x.role === r)) {
        if (rc[r] >= RULES.roles[r].min) break;
        if (can(p, 7)) {
          sel.push(p);
          used.add(p.id);
          rc[r] += 1;
          tc[p.teamCode] = (tc[p.teamCode] || 0) + 1;
          cr += p.credits;
        }
      }
    }
    for (const p of ranked) {
      if (sel.length >= 11) break;
      const cap =
        strat.id === 'teamA' && p.teamCode === teamBCode
          ? 4
          : strat.id === 'teamB' && p.teamCode === teamACode
            ? 4
            : 7;
      if (can(p, cap)) {
        sel.push(p);
        used.add(p.id);
        rc[p.role] += 1;
        tc[p.teamCode] = (tc[p.teamCode] || 0) + 1;
        cr += p.credits;
      }
    }
    for (const p of ranked) {
      if (sel.length >= 11) break;
      if (can(p, 7)) {
        sel.push(p);
        used.add(p.id);
        rc[p.role] += 1;
        tc[p.teamCode] = (tc[p.teamCode] || 0) + 1;
        cr += p.credits;
      }
    }

    if (!isValid(sel)) return null;
    const capPool = [...sel].sort((a, b) => b.captainScore - a.captainScore);
    const cList = capPool.slice(0, 4);
    const captain = cList[Math.floor(Math.random() * cList.length)];
    const vcList = capPool.filter((x) => x.id !== captain.id).slice(0, 4);
    const viceCaptain = vcList[Math.floor(Math.random() * vcList.length)];
    const signature = `${sel.map((p) => p.id).sort().join(',')}|C:${captain.id}|VC:${viceCaptain.id}`;
    const teamSplit = `${tc[teamACode] || 0} - ${tc[teamBCode] || 0}`;
    return {
      teamNo: results.length + 1,
      signature,
      strategyId: strat.id,
      strategyLabel:
        strat.id === 'teamA'
          ? { en: `${teamACode} Win (${teamSplit})`, bn: `${teamACode} জয় (${teamSplit})` }
          : strat.id === 'teamB'
            ? { en: `${teamBCode} Win (${teamSplit})`, bn: `${teamBCode} জয় (${teamSplit})` }
            : strat.label,
      risk: strat.risk,
      players: sel,
      captain,
      viceCaptain,
      credits: Number(cr.toFixed(1)),
      expectedPts: Number(
        sel.reduce((s, p) => s + p.avgPts * (p.id === captain.id ? 2 : p.id === viceCaptain.id ? 1.5 : 1), 0).toFixed(1)
      ),
      roleCounts: rc,
      teamCounts: tc,
      teamSplit,
    };
  };

  for (const s of strategies) {
    let added = 0;
    let tries = 0;
    while (added < s.count && tries < 200 && results.length < 20) {
      tries += 1;
      const cand = build(s);
      if (!cand || seen.has(cand.signature!)) continue;
      seen.add(cand.signature!);
      results.push({ ...cand, teamNo: results.length + 1 });
      added += 1;
    }
  }
  let extra = 0;
  while (results.length < 20 && extra < 400) {
    extra += 1;
    const cand = build(strategies[extra % strategies.length]);
    if (!cand || seen.has(cand.signature!)) continue;
    seen.add(cand.signature!);
    results.push({ ...cand, teamNo: results.length + 1 });
  }
  return results;
}
