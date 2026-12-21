import { TEAM_CATALOG } from '../data/teamSquads.js';
import { fetchMatchWebIntel } from './webScanner.js';
import { resolveRealSquads } from './providers/providerManager.js';

export const DREAM11_RULES = {
  teamSize: 11,
  maxCredits: 100,
  roles: {
    WK: { min: 1, max: 4 },
    BAT: { min: 3, max: 6 },
    AR: { min: 1, max: 4 },
    BOWL: { min: 3, max: 6 },
  },
  minPerTeam: 4,
  maxPerTeam: 7,
};

const clamp = (val, min, max) => Math.max(min, Math.min(max, val));

const mean = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);

const stdDev = (arr) => {
  if (arr.length <= 1) return 0;
  const m = mean(arr);
  return Math.sqrt(arr.reduce((sum, x) => sum + (x - m) ** 2, 0) / arr.length);
};

export const analyzePlayer = (player, teamMeta, { pitchType, format, signal }) => {
  const ptsArr = player.last5.map((m) => m.pts);
  const sampleSize = ptsArr.filter((_, i) => player.last5[i]?.desc !== 'No recent').length;
  const n = Math.max(1, sampleSize);
  const avgPts = mean(ptsArr);
  const ceiling = Math.max(...ptsArr);

  // 1. Fair recency-weighted form (NORMALIZED weights so 1-match players aren't skewed by raw weight sum!)
  const baseWeights = [0.3, 0.24, 0.2, 0.14, 0.12];
  const sliceW = baseWeights.slice(0, ptsArr.length);
  const wSum = sliceW.reduce((a, b) => a + b, 0) || 1;
  const normalizedWeightedPts = ptsArr.reduce((sum, p, i) => sum + p * (sliceW[i] / wSum), 0);

  // Empirical Bayes shrinkage toward neutral baseline (42 pts) so 1-match flukes don't jump ahead of proven 5-match stars
  const priorPts = 42;
  const priorWeight = 1.6;
  const fairFormPts = (normalizedWeightedPts * n + priorPts * priorWeight) / (n + priorWeight);
  const formScore = clamp((fairFormPts / 82) * 100, 28, 99);

  // 2. Fair Consistency Score (FIXES the 1-match stdDev=0 -> 97% bug AND stops punishing centuries!)
  // Uses Downside Reliability (hit-rate of >= 30 pts + low bust rate < 15 pts) + sample confidence!
  const hits30 = ptsArr.filter((x) => x >= 30).length / ptsArr.length;
  const busts15 = ptsArr.filter((x) => x < 15).length / ptsArr.length;
  // Cap outlier highs (like 160!) before variance calc so scoring a century never HURTS consistency!
  const cappedArr = ptsArr.map((x) => Math.min(x, Math.max(75, avgPts * 1.15)));
  const fairSd = stdDev(cappedArr);
  const rawReliability = clamp(
    hits30 * 52 + (1 - busts15) * 28 + clamp(100 - (fairSd / Math.max(mean(cappedArr), 1)) * 75, 10, 95) * 0.2,
    25,
    96
  );

  // Blend heavily toward neutral when sample size is small (NO fake 97% for 1-match players!)
  let consistencyScore;
  if (sampleSize <= 1) {
    consistencyScore = clamp(Math.round(38 + Math.min(18, avgPts * 0.25)), 35, 56);
  } else if (sampleSize === 2) {
    consistencyScore = clamp(Math.round(rawReliability * 0.55 + 48 * 0.45), 35, 76);
  } else if (sampleSize <= 3) {
    consistencyScore = clamp(Math.round(rawReliability * 0.78 + 50 * 0.22), 32, 88);
  } else {
    consistencyScore = clamp(Math.round(rawReliability), 32, 95);
  }

  // Proven sample bonus (rewards players with real 3-5 match history over 1-match unknowns)
  const sampleBonus =
    sampleSize >= 5 ? 6 : sampleSize === 4 ? 4 : sampleSize === 3 ? 2 : sampleSize === 2 ? -1 : -5;

  // 3. Pitch / venue suitability
  const isSpinner = /LAO|LS|OS|LAC/.test(player.style);
  const isPacer = /RF|LF|RFM|LFM/.test(player.style);
  let venueFit = 70;
  if (pitchType === 'spin') {
    if (isSpinner) venueFit = 94;
    else if (player.role === 'AR') venueFit = 82;
    else if (isPacer) venueFit = 64;
    else venueFit = 71;
  } else if (pitchType === 'pace') {
    if (isPacer) venueFit = 93;
    else if (player.batPos <= 4) venueFit = 76;
    else if (isSpinner) venueFit = 62;
    else venueFit = 72;
  } else if (pitchType === 'batting') {
    if (player.batPos <= 4) venueFit = 95;
    else if (player.role === 'AR') venueFit = 80;
    else venueFit = 62;
  } else {
    venueFit = player.role === 'AR' ? 88 : 76;
  }

  // 4. Format bonus
  let formatFit = 72;
  if (format === 'T20I' || format === 'T20') {
    if (player.role === 'AR' && player.overs >= 3) formatFit = 94;
    else if (player.batPos <= 3) formatFit = 90;
    else if (player.role === 'BOWL' && player.overs >= 4) formatFit = 84;
  } else if (format === 'ODI') {
    if (player.batPos <= 4) formatFit = 92;
    else if (player.role === 'AR') formatFit = 90;
    else formatFit = 80;
  } else {
    if (player.role === 'AR') formatFit = 90;
    else if (player.role === 'BOWL') formatFit = 88;
    else if (player.batPos <= 5) formatFit = 85;
  }

  // 5. News signal adjustment from live web scan
  const newsDelta = signal?.delta || 0;

  // Composite Fair AI Fantasy Score (0-100)
  const rawScore =
    formScore * 0.44 +
    consistencyScore * 0.22 +
    venueFit * 0.17 +
    formatFit * 0.17 +
    sampleBonus +
    newsDelta;

  const aiScore = Number(clamp(rawScore, 28, 99).toFixed(1));

  // Data confidence label
  const sampleConfidence = sampleSize >= 4 ? 'high' : sampleSize >= 2 ? 'medium' : 'low';

  // Risk profile
  const riskTag =
    signal?.type === 'injury'
      ? 'Injury Risk'
      : sampleSize <= 1
        ? 'Low Data'
        : player.ownership >= 62
          ? 'Safe'
          : player.ownership >= 42
            ? 'Balanced'
            : 'Differential';

  // Fair Captaincy suitability (ceiling + proven form + multi-match confidence)
  const captainScore = Number(
    (
      aiScore * 0.5 +
      clamp((ceiling / 135) * 100, 25, 100) * 0.3 +
      (player.role === 'AR' ? 16 : player.batPos <= 3 ? 13 : player.role === 'BOWL' ? 10 : 7) +
      (sampleSize >= 4 ? 5 : sampleSize <= 1 ? -6 : 0)
    ).toFixed(1)
  );

  // Explainable EN/BN reasons
  const last2 = player.last5.slice(0, 2).map((x) => x.desc).join(', ');
  const enReasons = [
    sampleSize <= 1
      ? `Only ${sampleSize} recent match (${last2}) — lower confidence`
      : `Avg ${Math.round(avgPts)} pts across ${sampleSize} matches (Peak: ${ceiling})`,
  ];
  const bnReasons = [
    sampleSize <= 1
      ? `মাত্র ${sampleSize}টি ম্যাচের ডেটা (${last2}) — তাই কনফিডেন্স কম`
      : `${sampleSize} ম্যাচে গড় ${Math.round(avgPts)} পয়েন্ট (সর্বোচ্চ: ${ceiling})`,
  ];

  if (pitchType === 'spin' && isSpinner) {
    enReasons.push('Strong spin-pitch advantage');
    bnReasons.push('স্পিন পিচে বাড়তি সুবিধা');
  } else if (pitchType === 'pace' && isPacer) {
    enReasons.push('Seam/bounce pitch suits bowling style');
    bnReasons.push('পেস-বাউন্স পিচে দারুণ কার্যকর');
  } else if (pitchType === 'batting' && player.batPos <= 3) {
    enReasons.push('Top-order upside on batting deck');
    bnReasons.push('ব্যাটিং পিচে টপ-অর্ডার থেকে বড় রানের সুযোগ');
  } else if (player.role === 'AR' && player.overs >= 3) {
    enReasons.push('Dual points potential (bat + ball)');
    bnReasons.push('ব্যাটিং ও বোলিং দুদিক থেকেই পয়েন্ট');
  }

  if (signal?.type === 'hot') {
    enReasons.push('Hot form in latest web cricket news');
    bnReasons.push('সাম্প্রতিক খবরে দারুণ ফর্মের ইঙ্গিত');
  } else if (signal?.type === 'injury') {
    enReasons.push('Injury/fitness alert in latest web news');
    bnReasons.push('সাম্প্রতিক খবরে ইনজুরির শঙ্কা');
  }

  return {
    ...player,
    teamCode: teamMeta.code,
    teamName: teamMeta.name,
    teamColor: teamMeta.color,
    teamAccent: teamMeta.accent,
    sampleSize,
    sampleConfidence,
    avgPts: Math.round(avgPts),
    ceiling,
    formScore: Math.round(formScore),
    consistencyScore: Math.round(consistencyScore),
    venueFit: Math.round(venueFit),
    aiScore,
    captainScore,
    riskTag,
    signal: signal || null,
    reason: {
      en: enReasons.join(' • '),
      bn: bnReasons.join(' • '),
    },
  };
};

export function isValidTeam(players, rules = DREAM11_RULES) {
  if (players.length !== rules.teamSize) return false;
  const credits = players.reduce((s, p) => s + p.credits, 0);
  if (credits > rules.maxCredits + 0.001) return false;

  const roleCounts = { WK: 0, BAT: 0, AR: 0, BOWL: 0 };
  const teamCounts = {};
  for (const p of players) {
    roleCounts[p.role] = (roleCounts[p.role] || 0) + 1;
    teamCounts[p.teamCode] = (teamCounts[p.teamCode] || 0) + 1;
  }

  for (const [role, lim] of Object.entries(rules.roles)) {
    if (roleCounts[role] < lim.min || roleCounts[role] > lim.max) return false;
  }

  const teamVals = Object.values(teamCounts);
  if (teamVals.length !== 2) return false;
  if (teamVals.some((c) => c < rules.minPerTeam || c > rules.maxPerTeam)) return false;

  return true;
}

export function buildBestTeam(analyzedPlayers, lockedIds = [], excludedIds = [], rules = DREAM11_RULES) {
  const lockedSet = new Set(lockedIds);
  const excludedSet = new Set(excludedIds);

  const pool = analyzedPlayers
    .filter((p) => !excludedSet.has(p.id) || lockedSet.has(p.id))
    .sort((a, b) => {
      const aLock = lockedSet.has(a.id) ? 1000 : 0;
      const bLock = lockedSet.has(b.id) ? 1000 : 0;
      return bLock + b.aiScore - (aLock + a.aiScore);
    });

  // Start with locked players (up to 11)
  const selected = pool.filter((p) => lockedSet.has(p.id)).slice(0, rules.teamSize);
  const usedIds = new Set(selected.map((p) => p.id));

  const roleCounts = { WK: 0, BAT: 0, AR: 0, BOWL: 0 };
  const teamCounts = {};
  let creditsUsed = 0;

  for (const p of selected) {
    roleCounts[p.role] += 1;
    teamCounts[p.teamCode] = (teamCounts[p.teamCode] || 0) + 1;
    creditsUsed += p.credits;
  }

  const remainingSlots = () => rules.teamSize - selected.length;
  const minNeededAfter = (role) => {
    let needed = 0;
    for (const [r, lim] of Object.entries(rules.roles)) {
      const cur = roleCounts[r] + (r === role ? 1 : 0);
      if (cur < lim.min) needed += lim.min - cur;
    }
    return needed;
  };

  // Pass 1: Fill minimum required roles first
  for (const role of ['WK', 'AR', 'BAT', 'BOWL']) {
    const minReq = rules.roles[role].min;
    const candidates = pool.filter((p) => !usedIds.has(p.id) && p.role === role);
    for (const p of candidates) {
      if (roleCounts[role] >= minReq || selected.length >= rules.teamSize) break;
      const tCount = teamCounts[p.teamCode] || 0;
      if (tCount >= rules.maxPerTeam) continue;
      if (creditsUsed + p.credits > rules.maxCredits) continue;
      selected.push(p);
      usedIds.add(p.id);
      roleCounts[role] += 1;
      teamCounts[p.teamCode] = tCount + 1;
      creditsUsed += p.credits;
    }
  }

  // Pass 2: Fill remaining slots with highest AI score respecting credit & role caps
  const leftover = pool.filter((p) => !usedIds.has(p.id));
  for (const p of leftover) {
    if (selected.length >= rules.teamSize) break;
    if (roleCounts[p.role] >= rules.roles[p.role].max) continue;
    const tCount = teamCounts[p.teamCode] || 0;
    if (tCount >= rules.maxPerTeam) continue;
    if (minNeededAfter(p.role) > remainingSlots() - 1) continue;
    if (creditsUsed + p.credits > rules.maxCredits) continue;

    selected.push(p);
    usedIds.add(p.id);
    roleCounts[p.role] += 1;
    teamCounts[p.teamCode] = tCount + 1;
    creditsUsed += p.credits;
  }

  // Emergency low-credit swap if we still lack 11 players
  if (selected.length < rules.teamSize) {
    const cheapest = [...leftover]
      .filter((p) => !usedIds.has(p.id))
      .sort((a, b) => a.credits - b.credits);
    for (const p of cheapest) {
      if (selected.length >= rules.teamSize) break;
      if (roleCounts[p.role] >= rules.roles[p.role].max) continue;
      if ((teamCounts[p.teamCode] || 0) >= rules.maxPerTeam) continue;
      if (creditsUsed + p.credits > rules.maxCredits) continue;
      selected.push(p);
      usedIds.add(p.id);
      roleCounts[p.role] += 1;
      teamCounts[p.teamCode] = (teamCounts[p.teamCode] || 0) + 1;
      creditsUsed += p.credits;
    }
  }

  // Pick optimal Captain (C) & Vice-Captain (VC)
  const capSorted = [...selected].sort((a, b) => b.captainScore - a.captainScore);
  const captain = capSorted[0];
  const viceCaptain = capSorted[1];

  const expectedPts = Number(
    selected
      .reduce((sum, p) => {
        const mult = p.id === captain?.id ? 2 : p.id === viceCaptain?.id ? 1.5 : 1;
        return sum + p.avgPts * mult;
      }, 0)
      .toFixed(1)
  );

  return {
    players: selected,
    captain,
    viceCaptain,
    credits: Number(selected.reduce((s, p) => s + p.credits, 0).toFixed(1)),
    expectedPts,
    roleCounts,
    teamCounts,
    valid: isValidTeam(selected, rules),
    captainReason: {
      en: captain
        ? `${captain.name.en} has the top captaincy index (${captain.captainScore}) — avg ${captain.avgPts} pts with ${captain.ceiling} ceiling.`
        : '',
      bn: captain
        ? `${captain.name.bn}-এর ক্যাপ্টেনসি রেটিং সর্বোচ্চ (${captain.captainScore}) — গড় ${captain.avgPts} পয়েন্ট এবং সর্বোচ্চ স্কোর ${captain.ceiling}।`
        : '',
    },
    vcReason: {
      en: viceCaptain
        ? `${viceCaptain.name.en} provides safe vice-captain upside (${viceCaptain.captainScore}) — ${viceCaptain.consistencyScore}% consistency.`
        : '',
      bn: viceCaptain
        ? `${viceCaptain.name.bn} নির্ভরযোগ্য ভাইস-ক্যাপ্টেন পছন্দ (${viceCaptain.captainScore}) — ${viceCaptain.consistencyScore}% কনসিস্টেন্সি।`
        : '',
    },
  };
}

export async function runMatchAnalysis({
  externalId = null,
  teamACode,
  teamBCode,
  teamAName,
  teamBName,
  teamAColor,
  teamBColor,
  format = 'ODI',
  pitchType = 'balanced',
  startTime = null,
  provider = null,
  localTeamId = null,
  visitorTeamId = null,
  seasonId = null,
  lockedIds = [],
  excludedIds = [],
}) {
  // 1. Try REAL live squad + OFFICIAL Playing XI (after toss!) + REAL last-5 stats via Sportmonks
  let rawPlayers = [];
  let rawFullSquad = [];
  let dataSource = 'curated-db';
  let realStatsPlayers = 0;
  let lineupStatus = 'probable';
  let tossInfo = null;
  let resolvedStartTime = startTime;
  let excludedNonPlayingCount = 0;
  let excludedNonPlayingPlayers = [];
  let lastMatchMeta = null;
  let seriesSquadVerified = false;
  let seriesSquadLabel = null;

  const realResult = await resolveRealSquads({
    externalId,
    provider,
    localTeamId,
    visitorTeamId,
    seasonId,
    format,
    teamACode,
    teamBCode,
    teamAName,
    teamBName,
  });

  if (realResult && realResult.players.length >= 16) {
    rawPlayers = realResult.players;
    rawFullSquad = realResult.fullSquad || realResult.players;
    dataSource = realResult.source; // 'sportmonks-live'
    realStatsPlayers = realResult.realStatsPlayers;
    lineupStatus = realResult.lineupStatus || 'probable';
    tossInfo = realResult.tossInfo || null;
    if (realResult.startingAt) resolvedStartTime = realResult.startingAt;
    excludedNonPlayingCount = realResult.excludedNonPlayingCount || 0;
    excludedNonPlayingPlayers = realResult.excludedNonPlayingPlayers || [];
    lastMatchMeta = realResult.lastMatchMeta || null;
    seriesSquadVerified = Boolean(realResult.seriesSquadVerified);
    seriesSquadLabel = realResult.seriesSquadLabel || null;
  } else {
    // 2. Fallback to built-in curated squad database when API match lacks squad IDs
    const teamA = TEAM_CATALOG[teamACode];
    const teamB = TEAM_CATALOG[teamBCode];
    if (!teamA || !teamB) {
      throw new Error(
        `No squad data available yet for ${teamACode} vs ${teamBCode}. Select a Sportmonks-backed match or a major INTL/IPL/BBL fixture.`
      );
    }
    rawPlayers = [
      ...teamA.players.map((p) => ({ ...p, _team: teamA })),
      ...teamB.players.map((p) => ({ ...p, _team: teamB })),
    ];
    rawFullSquad = rawPlayers;
  }

  const metaA = rawPlayers.find((p) => p._team?.code === teamACode)?._team || {
    code: teamACode,
    name: teamAName || { en: teamACode, bn: teamACode },
    color: teamAColor || '#1d4ed8',
    accent: '#f97316',
  };
  const metaB = rawPlayers.find((p) => p._team?.code === teamBCode)?._team || {
    code: teamBCode,
    name: teamBName || { en: teamBCode, bn: teamBCode },
    color: teamBColor || '#006a4e',
    accent: '#eab308',
  };

  const webIntel = await fetchMatchWebIntel(teamACode, teamBCode, rawFullSquad);
  const effectivePitch = webIntel.pitchHint || pitchType;

  // Analyze FULL squad so any player searched & added later already has full AI stats!
  const analyzedFullSquad = rawFullSquad
    .map((p) =>
      analyzePlayer(p, p._team, {
        pitchType: effectivePitch,
        format,
        signal: webIntel.playerSignals[p.id],
      })
    )
    .sort((a, b) => b.aiScore - a.aiScore);

  const activeIds = new Set(rawPlayers.map((p) => p.id));
  const analyzedPlayers = analyzedFullSquad.filter((p) => activeIds.has(p.id));

  const bestTeam = buildBestTeam(analyzedPlayers, lockedIds, excludedIds);

  const pitchSummary = {
    batting: {
      label: { en: 'Batting Friendly', bn: 'ব্যাটিং সহায়ক' },
      note: {
        en: 'Flat surface favors top-order batters and power-hitters. Prioritizing top 3 batters & death bowlers for C/VC.',
        bn: 'ফ্ল্যাট পিচে টপ-অর্ডার ব্যাটার ও পাওয়ার-হিটাররা বড় স্কোর পাবে। C/VC-র জন্য টপ ৩ ব্যাটার ও ডেথ বোলার এগিয়ে।',
      },
    },
    spin: {
      label: { en: 'Spin Friendly', bn: 'স্পিন সহায়ক' },
      note: {
        en: 'Dry track with turn expected. Spin all-rounders & wrist spinners get boosted value.',
        bn: 'শুষ্ক পিচে বল ঘুরবে। স্পিন অলরাউন্ডার ও লেগ/অফ স্পিনাররা বড় পয়েন্ট এনে দিতে পারে।',
      },
    },
    pace: {
      label: { en: 'Pace & Bounce', bn: 'পেস ও বাউন্স' },
      note: {
        en: 'Seam movement & extra bounce expected early on. Strike pacers & gritty middle-order batters prioritized.',
        bn: 'শুরুতে সুইং ও বাউন্স থাকবে। স্ট্রাইক পেসার ও টেকনিক্যাল মিডল-অর্ডার ব্যাটাররা এগিয়ে থাকবে।',
      },
    },
    balanced: {
      label: { en: 'Balanced Deck', bn: 'ব্যালেন্সড পিচ' },
      note: {
        en: 'Even contest for bat and ball. All-rounders with dual-discipline points are top C/VC picks.',
        bn: 'ব্যাট ও বলের সমান লড়াই। ব্যাটিং-বোলিং দুই দিকেই পয়েন্ট পাওয়া অলরাউন্ডাররা সেরা C/VC পছন্দ।',
      },
    },
  };

  return {
    dataSource,
    realStatsPlayers,
    lineupStatus,
    seriesSquadVerified,
    seriesSquadLabel,
    tossInfo,
    startTime: resolvedStartTime,
    lastMatchMeta,
    excludedNonPlayingCount,
    excludedNonPlayingPlayers,
    matchMeta: {
      teamA: { code: metaA.code, name: metaA.name, color: metaA.color, accent: metaA.accent },
      teamB: { code: metaB.code, name: metaB.name, color: metaB.color, accent: metaB.accent },
      format,
      pitchType: effectivePitch,
      pitchSource: webIntel.pitchHint ? 'web-news' : 'venue-profile',
      pitchInfo: pitchSummary[effectivePitch] || pitchSummary.balanced,
    },
    webIntel: {
      headlines: webIntel.headlines,
      alertsCount: Object.keys(webIntel.playerSignals).length,
      playerAlerts: analyzedPlayers
        .filter((p) => p.signal)
        .map((p) => ({
          playerId: p.id,
          playerName: p.name,
          type: p.signal.type,
          headline: p.signal.headline,
          headlineBn: p.signal.headlineBn || p.signal.headline,
          source: p.signal.source,
        })),
    },
    players: analyzedPlayers,
    fullSquad: analyzedFullSquad,
    bestTeam,
    analyzedAt: new Date().toISOString(),
  };
}
