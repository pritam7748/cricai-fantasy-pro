import { AnalyzedPlayer, FantasyTeam, PlayerRole } from '../types/fantasy';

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

export function isValidTeam(players: AnalyzedPlayer[]) {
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

export function rebuildBestFromRealPlayers(
  players: AnalyzedPlayer[],
  teamACode: string,
  teamBCode: string,
  lockedIds: string[] = [],
  excludedIds: string[] = []
): FantasyTeam {
  const lockedSet = new Set(lockedIds);
  const excludedSet = new Set(excludedIds);
  const pool = [...players]
    .filter((p) => !excludedSet.has(p.id) || lockedSet.has(p.id))
    .sort(
      (a, b) =>
        (lockedSet.has(b.id) ? 1000 : 0) +
        b.aiScore -
        ((lockedSet.has(a.id) ? 1000 : 0) + a.aiScore)
    );

  const selected = pool.filter((p) => lockedSet.has(p.id)).slice(0, 11);
  const used = new Set(selected.map((p) => p.id));
  const rc: Record<PlayerRole, number> = { WK: 0, BAT: 0, AR: 0, BOWL: 0 };
  const tc: Record<string, number> = { [teamACode]: 0, [teamBCode]: 0 };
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
  const expectedPts = Number(
    selected
      .reduce((s, p) => s + p.avgPts * (p.id === captain?.id ? 2 : p.id === viceCaptain?.id ? 1.5 : 1), 0)
      .toFixed(1)
  );

  return {
    players: selected,
    captain,
    viceCaptain,
    credits: Number(credits.toFixed(1)),
    expectedPts,
    roleCounts: rc,
    teamCounts: tc,
    captainReason: {
      en: captain
        ? `${captain.name.en} leads captaincy rating (${captain.captainScore}) — avg ${captain.avgPts} pts.`
        : '',
      bn: captain
        ? `${captain.name.bn}-এর ক্যাপ্টেনসি রেটিং সর্বোচ্চ (${captain.captainScore}) — গড় ${captain.avgPts} পয়েন্ট।`
        : '',
    },
    vcReason: {
      en: viceCaptain
        ? `${viceCaptain.name.en} offers reliable VC upside (${viceCaptain.captainScore}) — ${viceCaptain.consistencyScore}% consistency.`
        : '',
      bn: viceCaptain
        ? `${viceCaptain.name.bn} নির্ভরযোগ্য ভাইস-ক্যাপ্টেন পছন্দ (${viceCaptain.captainScore}) — ${viceCaptain.consistencyScore}% কনসিস্টেন্সি।`
        : '',
    },
  };
}

/**
 * Generates 24 unique Dream11-valid contest teams strictly from REAL API-fetched players:
 *   - 2 H2H teams (best marked `isBest: true`)
 *   - 2 SL teams  (best marked `isBest: true`)
 *   - 20 GL teams (best marked `isBest: true`)
 */
export function generate20GLFromRealPlayers(
  players: AnalyzedPlayer[],
  teamACode: string,
  teamBCode: string,
  lockedIds: string[] = [],
  excludedIds: string[] = []
): FantasyTeam[] {
  const plan: Array<{
    contest: 'H2H' | 'SL' | 'GL';
    id: string;
    label: { en: string; bn: string };
    risk: string;
    count: number;
  }> = [
    { contest: 'H2H', id: 'h2h', label: { en: 'H2H Safe Lock', bn: 'H2H সেফ লক' }, risk: 'Low', count: 2 },
    { contest: 'SL', id: 'sl', label: { en: 'Small League Core', bn: 'স্মল লিগ কোর' }, risk: 'Low', count: 2 },
    { contest: 'GL', id: 'balanced', label: { en: 'Balanced Core', bn: 'ব্যালেন্সড কোর' }, risk: 'Low', count: 5 },
    { contest: 'GL', id: 'teamA', label: { en: `${teamACode} Win`, bn: `${teamACode} জয়` }, risk: 'Medium', count: 4 },
    { contest: 'GL', id: 'teamB', label: { en: `${teamBCode} Win`, bn: `${teamBCode} জয়` }, risk: 'Medium', count: 4 },
    { contest: 'GL', id: 'bowlerHeavy', label: { en: 'Bowler Heavy', bn: 'বোলার হেভি' }, risk: 'Medium', count: 4 },
    { contest: 'GL', id: 'differential', label: { en: 'GL Differential', bn: 'জিএল ডিফারেনশিয়াল' }, risk: 'High', count: 3 },
  ];

  const lockedSet = new Set(lockedIds);
  const excludedSet = new Set(excludedIds);
  const seen = new Set<string>();
  const results: FantasyTeam[] = [];

  const build = (strat: (typeof plan)[number], attemptIdx: number): FantasyTeam | null => {
    const ranked = players
      .filter((p) => !excludedSet.has(p.id) || lockedSet.has(p.id))
      .map((p) => {
        let w = (lockedSet.has(p.id) ? 1000 : 0) + p.aiScore;
        if (strat.id === 'h2h') {
          w += p.consistencyScore * 0.28 + p.ownership * 0.16 + (attemptIdx === 0 ? 0 : (Math.random() - 0.5) * 6);
        } else if (strat.id === 'sl') {
          w += p.consistencyScore * 0.2 + p.ownership * 0.1 + (Math.random() - 0.4) * (attemptIdx === 0 ? 5 : 10);
        } else {
          w += (Math.random() - 0.35) * 14;
          if (strat.id === 'teamA') w += p.teamCode === teamACode ? 16 : -4;
          if (strat.id === 'teamB') w += p.teamCode === teamBCode ? 16 : -4;
          if (strat.id === 'bowlerHeavy') w += p.role === 'BOWL' ? 20 : p.role === 'AR' ? 14 : -4;
          if (strat.id === 'differential') w += (100 - p.ownership) * 0.36;
        }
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

    for (const r of ['WK', 'AR', 'BAT', 'BOWL'] as PlayerRole[]) {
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

    if (!isValidTeam(sel)) return null;
    const capPool = [...sel].sort((a, b) => b.captainScore - a.captainScore);
    const cIdx = strat.id === 'h2h' && attemptIdx === 0 ? 0 : Math.floor(Math.random() * Math.min(capPool.length, strat.id === 'h2h' ? 2 : 3));
    const captain = capPool[cIdx];
    const vcPool = capPool.filter((x) => x.id !== captain.id);
    const vIdx = strat.id === 'h2h' && attemptIdx === 0 ? 0 : Math.floor(Math.random() * Math.min(vcPool.length, strat.id === 'h2h' ? 2 : 4));
    const viceCaptain = vcPool[vIdx];
    const signature = `${sel.map((p) => p.id).sort().join(',')}|C:${captain.id}|VC:${viceCaptain.id}`;
    const teamSplit = `${tc[teamACode] || 0} - ${tc[teamBCode] || 0}`;

    return {
      teamNo: results.length + 1,
      contest: strat.contest,
      isBest: false,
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

  for (const s of plan) {
    let added = 0;
    let tries = 0;
    while (added < s.count && tries < 220) {
      tries += 1;
      const cand = build(s, added);
      if (!cand || seen.has(cand.signature!)) continue;
      seen.add(cand.signature!);
      results.push({ ...cand, teamNo: results.length + 1 });
      added += 1;
    }
  }

  for (const contest of ['H2H', 'SL', 'GL'] as const) {
    const group = results.filter((t) => t.contest === contest);
    if (!group.length) continue;
    group.sort((a, b) => b.expectedPts - a.expectedPts);
    group[0].isBest = true;
    group.forEach((t, idx) => {
      t.contestNo = idx + 1;
    });
  }

  return results;
}
