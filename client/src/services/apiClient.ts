import { AnalysisResponse, AnalyzedPlayer, FantasyTeam, ScanResponse, UpcomingMatch } from '../types/fantasy';
import { generate20GLFromRealPlayers, rebuildBestFromRealPlayers } from './localEngine';

const isGitHubPages = () =>
  typeof window !== 'undefined' && window.location.hostname.endsWith('github.io');

const getBasePath = () => {
  const b = import.meta.env.BASE_URL || '/';
  return b.endsWith('/') ? b : `${b}/`;
};

/**
 * STRICT LIVE-DATA CLIENT (ZERO dummy data!):
 * - On local Express server (`localhost:4000`): hits live `/api/*` Waterfall backend.
 * - On GitHub Pages (`*.github.io`): loads fresh REAL API JSON snapshots built by
 *   GitHub Actions (`live-data/matches.json` & `live-data/analyses/<id>.json`) using
 *   encrypted GitHub Repository Secrets — zero dummy data, zero leaked API keys!
 */
export async function apiScanMatches(force = false): Promise<ScanResponse> {
  if (isGitHubPages()) {
    const res = await fetch(`${getBasePath()}live-data/matches.json?t=${Date.now()}`);
    if (!res.ok) {
      throw new Error(
        'Live data snapshot not generated yet. Run the "Deploy to GitHub Pages" GitHub Action once.'
      );
    }
    return await res.json();
  }

  const res = await fetch('/api/scan-matches', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ force }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

export async function apiAnalyzeMatch(
  match: UpcomingMatch,
  lockedIds: string[],
  excludedIds: string[]
): Promise<AnalysisResponse> {
  if (isGitHubPages()) {
    const res = await fetch(`${getBasePath()}live-data/analyses/${match.id}.json?t=${Date.now()}`);
    if (!res.ok) {
      throw new Error(
        `No live squad/stats snapshot available for ${match.teamACode} vs ${match.teamBCode} yet. Choose a match marked with Sportmonks LIVE data.`
      );
    }
    const analysis: AnalysisResponse = await res.json();
    // If user applied custom Lock / Exclude players, recompute Best 11 strictly from the REAL players
    if (lockedIds.length > 0 || excludedIds.length > 0) {
      analysis.bestTeam = rebuildBestFromRealPlayers(
        analysis.players,
        match.teamACode,
        match.teamBCode,
        lockedIds,
        excludedIds
      );
    }
    return analysis;
  }

  const res = await fetch('/api/analyze-match', {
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
  if (isGitHubPages()) {
    return generate20GLFromRealPlayers(players, teamACode, teamBCode, lockedIds, excludedIds);
  }

  const res = await fetch('/api/generate-gl', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ players, teamACode, teamBCode, lockedIds, excludedIds, count: 24 }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return data.teams || [];
}
