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
 * Computes a strategy-adjusted weight for a player so each of the 20 GL teams
 * represents a real, smart Grand League scenario rather than random picks.
 */
function scoreForStrategy(player, strategy, teamACode, teamBCode) {
  const noise = (Math.random() - 0.35) * 14;
  let score = player.aiScore + noise;

  if (strategy === 'balanced') {
    score += player.consistencyScore * 0.14;
  } else if (strategy === 'teamA') {
    if (player.teamCode === teamACode) score += 16;
    else score -= 4;
    if (player.teamCode === teamACode && player.role === 'BOWL') score += 8;
  } else if (strategy === 'teamB') {
    if (player.teamCode === teamBCode) score += 16;
    else score -= 4;
    if (player.teamCode === teamBCode && player.role === 'BOWL') score += 8;
  } else if (strategy === 'bowlerHeavy') {
    if (player.role === 'BOWL') score += 20;
    else if (player.role === 'AR' && player.overs >= 3) score += 14;
    else if (player.batPos <= 2) score -= 8;
  } else if (strategy === 'differential') {
    // Reward low-ownership high-upside punts
    score += (100 - player.ownership) * 0.36;
  }

  return score;
}

const STRATEGIES = [
  { id: 'balanced', label: { en: 'Balanced Core', bn: 'ব্যালেন্সড কোর' }, risk: 'Low', count: 5 },
  { id: 'teamA', label: { en: 'Team A 7-4 Win', bn: 'টিম এ ৭-৪ ডমিন্যান্স' }, risk: 'Medium', count: 4 },
  { id: 'teamB', label: { en: 'Team B 4-7 Upset', bn: 'টিম বি ৪-৭ আপসেট' }, risk: 'Medium', count: 4 },
  { id: 'bowlerHeavy', label: { en: 'Bowler Heavy', bn: 'বোলার হেভি' }, risk: 'Medium', count: 4 },
  { id: 'differential', label: { en: 'GL Differential', bn: 'জিএল ডিফারেনশিয়াল' }, risk: 'High', count: 3 },
];

function buildOneCandidate({
  players,
  strategy,
  teamACode,
  teamBCode,
  lockedIds,
  excludedIds,
}) {
  const lockedSet = new Set(lockedIds);
  const excludedSet = new Set(excludedIds);

  const ranked = players
    .filter((p) => !excludedSet.has(p.id) || lockedSet.has(p.id))
    .map((p) => ({
      player: p,
      weight:
        (lockedSet.has(p.id) ? 1000 : 0) +
        scoreForStrategy(p, strategy.id, teamACode, teamBCode),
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

  // Fill required minimums first
  const roleOrder = shuffle(['WK', 'BAT', 'AR', 'BOWL']);
  for (const role of roleOrder) {
    const minReq = DREAM11_RULES.roles[role].min;
    const list = ranked.filter((p) => p.role === role);
    for (const p of list) {
      if (roleCounts[role] >= minReq) break;
      if (canAdd(p, true)) {
        selected.push(p);
        usedIds.add(p.id);
        roleCounts[p.role] += 1;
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
          roleCounts[p.role] += 1;
          teamCounts[p.teamCode] = (teamCounts[p.teamCode] || 0) + 1;
          creditsUsed += p.credits;
        }
      }
    }
  }

  // Fill remaining slots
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

  // Pick smart C & VC for this strategy
  let capPool = [...selected];
  if (strategy.id === 'bowlerHeavy') {
    capPool.sort((a, b) => {
      const bonusA = a.role === 'BOWL' ? 18 : a.role === 'AR' ? 12 : 0;
      const bonusB = b.role === 'BOWL' ? 18 : b.role === 'AR' ? 12 : 0;
      return b.captainScore + bonusB - (a.captainScore + bonusA);
    });
  } else if (strategy.id === 'differential') {
    capPool.sort(
      (a, b) =>
        b.captainScore + (100 - b.ownership) * 0.45 - (a.captainScore + (100 - a.ownership) * 0.45)
    );
  } else if (strategy.id === 'teamA') {
    capPool.sort(
      (a, b) =>
        b.captainScore + (b.teamCode === teamACode ? 15 : 0) -
        (a.captainScore + (a.teamCode === teamACode ? 15 : 0))
    );
  } else if (strategy.id === 'teamB') {
    capPool.sort(
      (a, b) =>
        b.captainScore + (b.teamCode === teamBCode ? 15 : 0) -
        (a.captainScore + (a.teamCode === teamBCode ? 15 : 0))
    );
  } else {
    capPool.sort((a, b) => b.captainScore - a.captainScore);
  }

  const topC = capPool.slice(0, 5);
  const captain = topC[Math.floor(Math.random() * Math.min(topC.length, 3))];
  const vcPool = capPool.filter((p) => p.id !== captain.id).slice(0, 5);
  const viceCaptain = vcPool[Math.floor(Math.random() * Math.min(vcPool.length, 4))];

  const signature = `${selected
    .map((p) => p.id)
    .sort()
    .join(',')}|C:${captain.id}|VC:${viceCaptain.id}`;

  const expectedPts = Number(
    selected
      .reduce((sum, p) => {
        const mult = p.id === captain.id ? 2 : p.id === viceCaptain.id ? 1.5 : 1;
        return sum + p.avgPts * mult;
      }, 0)
      .toFixed(1)
  );

  return {
    signature,
    strategyId: strategy.id,
    strategyLabel: strategy.label,
    risk: strategy.risk,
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
  targetCount = 20,
}) {
  const results = [];
  const seen = new Set();

  for (const strategy of STRATEGIES) {
    let addedForStrategy = 0;
    let attempts = 0;
    while (addedForStrategy < strategy.count && attempts < 180 && results.length < targetCount) {
      attempts += 1;
      const candidate = buildOneCandidate({
        players,
        strategy,
        teamACode,
        teamBCode,
        lockedIds,
        excludedIds,
      });
      if (!candidate || seen.has(candidate.signature)) continue;
      seen.add(candidate.signature);
      results.push({
        teamNo: results.length + 1,
        ...candidate,
      });
      addedForStrategy += 1;
    }
  }

  // Top up if any strict strategy ran short
  let fallbackAttempts = 0;
  while (results.length < targetCount && fallbackAttempts < 400) {
    fallbackAttempts += 1;
    const strat = STRATEGIES[fallbackAttempts % STRATEGIES.length];
    const candidate = buildOneCandidate({
      players,
      strategy: strat,
      teamACode,
      teamBCode,
      lockedIds,
      excludedIds,
    });
    if (!candidate || seen.has(candidate.signature)) continue;
    seen.add(candidate.signature);
    results.push({
      teamNo: results.length + 1,
      ...candidate,
    });
  }

  // Rename teamA / teamB labels with actual team codes
  return results.map((t) => {
    if (t.strategyId === 'teamA') {
      return {
        ...t,
        strategyLabel: {
          en: `${teamACode} Win (${t.teamSplit})`,
          bn: `${teamACode} জয় (${t.teamSplit})`,
        },
      };
    }
    if (t.strategyId === 'teamB') {
      return {
        ...t,
        strategyLabel: {
          en: `${teamBCode} Win (${t.teamSplit})`,
          bn: `${teamBCode} জয় (${t.teamSplit})`,
        },
      };
    }
    return t;
  });
}
