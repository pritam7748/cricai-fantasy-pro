import { AnalysisResponse, AnalyzedPlayer, FantasyTeam, ScanResponse, UpcomingMatch } from '../types/fantasy';
import { analyzeMatchStatic, generate20GLStatic, scanMatchesStatic } from './localEngine';

const isGitHubPages = () =>
  typeof window !== 'undefined' && window.location.hostname.endsWith('github.io');

const getApiBase = () => {
  try {
    const saved = window.localStorage.getItem('cricai-api-base');
    if (saved) return saved.replace(/\/+$/, '');
  } catch {
    // ignore
  }
  return '';
};

export async function apiScanMatches(force = false): Promise<ScanResponse> {
  const base = getApiBase();
  // On GitHub Pages without a custom backend URL, skip dead /api/* fetch and use static mode immediately
  if (isGitHubPages() && !base) {
    return scanMatchesStatic();
  }
  try {
    const res = await fetch(`${base}/api/scan-matches`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ force }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch {
    return scanMatchesStatic();
  }
}

export async function apiAnalyzeMatch(
  match: UpcomingMatch,
  lockedIds: string[],
  excludedIds: string[]
): Promise<AnalysisResponse> {
  const base = getApiBase();
  if (isGitHubPages() && !base) {
    return analyzeMatchStatic(match, lockedIds, excludedIds);
  }
  const res = await fetch(`${base}/api/analyze-match`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      externalId: match.externalId || null,
      teamACode: match.teamACode,
      teamBCode: match.teamBCode,
      teamAName: match.teamA.name,
      teamBName: match.teamB.name,
      teamAColor: match.teamA.color,
      teamBColor: match.teamB.color,
      format: match.format,
      pitchType: match.pitchType,
      startTime: match.startTime || null,
      provider: match.provider || null,
      localTeamId: match.localTeamId || null,
      visitorTeamId: match.visitorTeamId || null,
      seasonId: match.seasonId || null,
      lockedIds,
      excludedIds,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
  return data;
}

export async function apiGenerateGL(
  players: AnalyzedPlayer[],
  teamACode: string,
  teamBCode: string,
  lockedIds: string[],
  excludedIds: string[]
): Promise<FantasyTeam[]> {
  const base = getApiBase();
  if (isGitHubPages() && !base) {
    return generate20GLStatic(players, teamACode, teamBCode, lockedIds, excludedIds);
  }
  const res = await fetch(`${base}/api/generate-gl`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ players, teamACode, teamBCode, lockedIds, excludedIds, count: 20 }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return data.teams || [];
}
