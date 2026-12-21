import { DREAM11_RULES, isValidTeam } from './fantasyEngine.js';

const shuffle = (arr) => {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

/**
 * Generates 24 guaranteed-unique, Dream11-rules-compliant teams:
 *   - 2 H2H (Head-to-Head) teams  — #1 marked `isBest: true` (`BEST H2H`)
 *   - 2 SL  (Small League) teams  — #1 marked `isBest: true` (`BEST SL`)
 *   - 20 GL (Grand League) teams  — #1 marked `isBest: true` (`BEST GL`)
 */
const CONTEST_PLAN = [
  // H2H: maximum floor, highest consistency & safe ownership anchors
  { contest: 'H2H', id: 'h2h', label: { en: 'H2H Safe Lock', bn: 'H2H সেফ লক' }, risk: 'Low', count: 2 },
  // SL: safe core + smart 1-2 high-upside pivots
  { contest: 'SL', id: 'sl', label: { en: 'Small League Core', bn: 'স্মল লিগ কোর' }, risk: 'Low', count: 2 },
  // 20 GL combinations across 5 smart strategies
  { contest: 'GL', id: 'balanced', label: { en: 'Balanced Core', bn: 'ব্যালেন্সড কোর' }, risk: 'Low', count: 5 },
  { contest: 'GL', id: 'teamA', label: { en: 'Team A Win', bn: 'টিম এ জয়' }, risk: 'Medium', count: 4 },
  { contest: 'GL', id: 'teamB', label: { en: 'Team B Win', bn: 'টিম বি জয়' }, risk: 'Medium', count: 4 },
  { contest: 'GL', id: 'bowlerHeavy', label: { en: 'Bowler Heavy', bn: 'বোলার হেভি' }, risk: 'Medium', count: 4 },
  { contest: 'GL', id: 'differential', label: { en: 'GL Differential', bn: 'জিএল ডিফারেনশিয়াল' }, risk: 'High', count: 3 },
];

function scoreForStrategy(player, strategyId, teamACode, teamBCode, attemptIdx = 0) {
  let score = player.aiScore;

  if (strategyId === 'h2h') {
    // Ultra-safe: consistency + high ownership + minimal randomness
    score += player.consistencyScore * 0.28 + player.ownership * 0.16;
    score += attemptIdx === 0 ? 0 : (Math.random() - 0.5) * 6;
  } else if (strategyId === 'sl') {
    score += player.consistencyScore * 0.2 + player.ownership * 0.1;
    score += attemptIdx === 0 ? (Math.random() - 0.4) * 5 : (Math.random() - 0.4) * 10;
  } else {
    const noise = (Math.random() - 0.35) * 14;
    score += noise;
    if (strategyId === 'balanced') {
      score += player.consistencyScore * 0.14;
    } else if (strategyId === 'teamA') {
      score += player.teamCode === teamACode ? 16 : -4;
      if (player.teamCode === teamACode && player.role === 'BOWL') score += 8;
    } else if (strategyId === 'teamB') {
      score += player.teamCode === teamBCode ? 16 : -4;
      if (player.teamCode === teamBCode && player.role === 'BOWL') score += 8;
    } else if (strategyId === 'bowlerHeavy') {
      if (player.role === 'BOWL') score += 20;
      else if (player.role === 'AR' && player.overs >= 3) score += 14;
      else if (player.batPos <= 2) score -= 8;
    } else if (strategyId === 'differential') {
      score += (100 - player.ownership) * 0.36;
    }
  }

  return score;
}

function buildOneCandidate({
  players,
  strategy,
  teamACode,
  teamBCode,
  lockedIds,
  excludedIds,
  attemptIdx,
}) {
  const lockedSet = new Set(lockedIds);
  const excludedSet = new Set(excludedIds);

  const ranked = players
    .filter((p) => !excludedSet.has(p.id) || lockedSet.has(p.id))
    .map((p) => ({
      player: p,
      weight:
        (lockedSet.has(p.id) ? 1000 : 0) +
        scoreForStrategy(p, strategy.id, teamACode, teamBCode, attemptIdx),
    }))
    .sort((a, b) => b.weight - a.weight)
    .map((x) => x.player);

  const selected = ranked.filter((p) => lockedSet.has(p.id)).slice(0, DREAM11_RULES.teamSize);
  const usedIds = new Set(selected.map((p) => p.id));
  const roleCounts = { WK: 0, BAT: 0, AR: 0, BOWL: 0 };
  const teamCounts = { [teamACode]: 0, [teamBCode]: 0 };
  let creditsUsed = 0;

  for (const p of selected) {
    roleCounts[p.role] += 1;
    teamCounts[p.teamCode] = (teamCounts[p.teamCode] || 0) + 1;
    creditsUsed += p.credits;
  }

  const maxTeamA = strategy.id === 'teamA' ? 7 : strategy.id === 'teamB' ? 4 : 6;
  const maxTeamB = strategy.id === 'teamB' ? 7 : strategy.id === 'teamA' ? 4 : 6;
  const capForTeam = (code) => (code === teamACode ? maxTeamA : maxTeamB);

  const canAdd = (p, strictTeamCap = true) => {
    if (usedIds.has(p.id)) return false;
    if (selected.length >= DREAM11_RULES.teamSize) return false;
    if (roleCounts[p.role] >= DREAM11_RULES.roles[p.role].max) return false;
    const cap = strictTeamCap ? capForTeam(p.teamCode) : DREAM11_RULES.maxPerTeam;
    if ((teamCounts[p.teamCode] || 0) >= cap) return false;
    if (creditsUsed + p.credits > DREAM11_RULES.maxCredits) return false;
    return true;
  };

  const roleOrder = strategy.id === 'h2h' || strategy.id === 'sl' ? ['WK', 'AR', 'BAT', 'BOWL'] : shuffle(['WK', 'BAT', 'AR', 'BOWL']);
  for (const role of roleOrder) {
    const minReq = DREAM11_RULES.roles[role].min;
    const list = ranked.filter((p) => p.role === role);
    for (const p of list) {
      if (roleCounts[role] >= minReq) break;
      if (canAdd(p, true)) {
        selected.push(p);
        usedIds.add(p.id);
        roleCounts[role] += 1;
        teamCounts[p.teamCode] = (teamCounts[p.teamCode] || 0) + 1;
        creditsUsed += p.credits;
      }
    }
    if (roleCounts[role] < minReq) {
      for (const p of list) {
        if (roleCounts[role] >= minReq) break;
        if (canAdd(p, false)) {
          selected.push(p);
          usedIds.add(p.id);
          roleCounts[role] += 1;
          teamCounts[p.teamCode] = (teamCounts[p.teamCode] || 0) + 1;
          creditsUsed += p.credits;
        }
      }
    }
  }

  for (const p of ranked) {
    if (selected.length >= DREAM11_RULES.teamSize) break;
    if (canAdd(p, true)) {
      selected.push(p);
      usedIds.add(p.id);
      roleCounts[p.role] += 1;
      teamCounts[p.teamCode] = (teamCounts[p.teamCode] || 0) + 1;
      creditsUsed += p.credits;
    }
  }
  if (selected.length < DREAM11_RULES.teamSize) {
    for (const p of ranked) {
      if (selected.length >= DREAM11_RULES.teamSize) break;
      if (canAdd(p, false)) {
        selected.push(p);
        usedIds.add(p.id);
        roleCounts[p.role] += 1;
        teamCounts[p.teamCode] = (teamCounts[p.teamCode] || 0) + 1;
        creditsUsed += p.credits;
      }
    }
  }

  if (!isValidTeam(selected, DREAM11_RULES)) return null;

  const capPool = [...selected];
  if (strategy.id === 'bowlerHeavy') {
    capPool.sort((a, b) => (b.captainScore + (b.role === 'BOWL' ? 18 : b.role === 'AR' ? 12 : 0)) - (a.captainScore + (a.role === 'BOWL' ? 18 : a.role === 'AR' ? 12 : 0)));
  } else if (strategy.id === 'differential') {
    capPool.sort((a, b) => (b.captainScore + (100 - b.ownership) * 0.45) - (a.captainScore + (100 - a.ownership) * 0.45));
  } else if (strategy.id === 'teamA') {
    capPool.sort((a, b) => (b.captainScore + (b.teamCode === teamACode ? 15 : 0)) - (a.captainScore + (a.teamCode === teamACode ? 15 : 0)));
  } else if (strategy.id === 'teamB') {
    capPool.sort((a, b) => (b.captainScore + (b.teamCode === teamBCode ? 15 : 0)) - (a.captainScore + (a.teamCode === teamBCode ? 15 : 0)));
  } else {
    capPool.sort((a, b) => b.captainScore - a.captainScore);
  }

  const pickCapIdx = strategy.id === 'h2h' && attemptIdx === 0 ? 0 : Math.floor(Math.random() * Math.min(capPool.length, strategy.id === 'h2h' ? 2 : 3));
  const captain = capPool[pickCapIdx];
  const vcPool = capPool.filter((p) => p.id !== captain.id);
  const pickVcIdx = strategy.id === 'h2h' && attemptIdx === 0 ? 0 : Math.floor(Math.random() * Math.min(vcPool.length, strategy.id === 'h2h' ? 2 : 4));
  const viceCaptain = vcPool[pickVcIdx];

  const signature = `${selected.map((p) => p.id).sort().join(',')}|C:${captain.id}|VC:${viceCaptain.id}`;
  const expectedPts = Number(
    selected
      .reduce((sum, p) => sum + p.avgPts * (p.id === captain.id ? 2 : p.id === viceCaptain.id ? 1.5 : 1), 0)
      .toFixed(1)
  );

  return {
    signature,
    contest: strategy.contest,
    strategyId: strategy.id,
    strategyLabel: strategy.label,
    risk: strategy.risk,
    isBest: false,
    players: selected,
    captain,
    viceCaptain,
    credits: Number(selected.reduce((s, p) => s + p.credits, 0).toFixed(1)),
    expectedPts,
    roleCounts,
    teamSplit: `${teamCounts[teamACode] || 0} - ${teamCounts[teamBCode] || 0}`,
    teamCounts,
  };
}

export function generate20GLTeams({
  players,
  teamACode,
  teamBCode,
  lockedIds = [],
  excludedIds = [],
  targetCount = 24,
}) {
  const results = [];
  const seen = new Set();

  for (const strategy of CONTEST_PLAN) {
    let addedForStrategy = 0;
    let attempts = 0;
    while (addedForStrategy < strategy.count && attempts < 220 && results.length < targetCount) {
      attempts += 1;
      const candidate = buildOneCandidate({
        players,
        strategy,
        teamACode,
        teamBCode,
        lockedIds,
        excludedIds,
        attemptIdx: addedForStrategy,
      });
      if (!candidate || seen.has(candidate.signature)) continue;
      seen.add(candidate.signature);
      results.push({ ...candidate });
      addedForStrategy += 1;
    }
  }

  // Mark #1 BEST team in EACH contest category (H2H, SL, GL) by highest expectedPts!
  for (const contest of ['H2H', 'SL', 'GL']) {
    const group = results.filter((t) => t.contest === contest);
    if (group.length === 0) continue;
    group.sort((a, b) => b.expectedPts - a.expectedPts);
    group[0].isBest = true;
    // Number cleanly within each contest category (H2H #1, #2 | SL #1, #2 | GL #1..#20)
    group.forEach((t, idx) => {
      t.contestNo = idx + 1;
    });
  }

  return results.map((t, i) => {
    const base = { ...t, teamNo: i + 1 };
    if (t.strategyId === 'teamA') {
      base.strategyLabel = {
        en: `${teamACode} Win (${t.teamSplit})`,
        bn: `${teamACode} জয় (${t.teamSplit})`,
      };
    } else if (t.strategyId === 'teamB') {
      base.strategyLabel = {
        en: `${teamBCode} Win (${t.teamSplit})`,
        bn: `${teamBCode} জয় (${t.teamSplit})`,
      };
    }
    return base;
  });
}
