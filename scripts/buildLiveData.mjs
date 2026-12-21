import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { scanWithWaterfall } from '../server/services/providers/providerManager.js';
import { runMatchAnalysis } from '../server/services/fantasyEngine.js';

const OUT_DIR = path.resolve(import.meta.dirname, '..', 'client', 'public', 'live-data');
const ANALYSES_DIR = path.join(OUT_DIR, 'analyses');

const redactSecrets = (text) => {
  let out = text;
  for (const key of ['SPORTMONKS_API_TOKEN', 'CRICKETDATA_API_KEY', 'RAPIDAPI_KEY']) {
    const val = process.env[key];
    if (val && val.length > 6 && out.includes(val)) {
      throw new Error(`SECURITY ABORT: Secret ${key} detected in generated JSON output!`);
    }
  }
  return out;
};

async function main() {
  console.log('Starting live multi-provider cricket data build...');
  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(ANALYSES_DIR, { recursive: true });

  const scan = await scanWithWaterfall({ force: true });

  // STRICT LIVE ONLY: keep ONLY fixtures returned by real APIs (Sportmonks / CricketData / RapidAPI)
  const liveApiMatches = (scan.matches || []).filter(
    (m) => m.sourceType && m.sourceType.startsWith('api-')
  );

  // Build real deep player analysis for Sportmonks-backed matches (real squads + Playing XI + real last-5 stats!)
  const candidates = liveApiMatches
    .filter((m) => m.provider === 'sportmonks' && m.localTeamId && m.visitorTeamId)
    .slice(0, 14);

  const analyzedIds = new Set();
  const updatedMatches = [];

  for (const m of candidates) {
    try {
      console.log(`Analyzing REAL match: ${m.teamACode} vs ${m.teamBCode} (${m.format}, id=${m.externalId})...`);
      const analysis = await runMatchAnalysis({
        externalId: m.externalId,
        teamACode: m.teamACode,
        teamBCode: m.teamBCode,
        teamAName: m.teamA.name,
        teamBName: m.teamB.name,
        teamAColor: m.teamA.color,
        teamBColor: m.teamB.color,
        format: m.format,
        pitchType: m.pitchType,
        startTime: m.startTime || null,
        provider: m.provider,
        localTeamId: m.localTeamId,
        visitorTeamId: m.visitorTeamId,
        seasonId: m.seasonId,
      });

      // Only include analyses backed by REAL live squad/stats (NO dummy DB fallback!)
      if (analysis.dataSource === 'sportmonks-live' && analysis.players?.length >= 11) {
        const jsonText = redactSecrets(JSON.stringify(analysis));
        fs.writeFileSync(path.join(ANALYSES_DIR, `${m.id}.json`), jsonText, 'utf8');
        analyzedIds.add(m.id);

        updatedMatches.push({
          ...m,
          lineupStatus: analysis.lineupStatus || m.lineupStatus || 'probable',
          tossInfo: analysis.tossInfo || m.tossInfo || null,
          startTime: analysis.startTime || m.startTime,
          realStatsPlayers: analysis.realStatsPlayers || 0,
          hasLiveAnalysis: true,
        });
        console.log(
          `  -> Saved ${m.id}.json (${analysis.players.length} players, ${analysis.realStatsPlayers} real stats, lineup=${analysis.lineupStatus})`
        );
      }
    } catch (err) {
      console.warn(`  -> Skipped ${m.id}: ${err.message}`);
    }
  }

  // Keep only matches that have REAL live pre-built analysis (ZERO dummy matches on GitHub Pages!)
  const otherApiMatches = liveApiMatches
    .filter((m) => !analyzedIds.has(m.id) && m.provider !== 'sportmonks')
    .slice(0, 6)
    .map((m) => ({ ...m, hasLiveAnalysis: false }));

  const matchesPayload = {
    scannedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    durationMs: scan.durationMs || 0,
    fromCache: false,
    mode: 'github-actions-live',
    sourcesChecked: (scan.sourcesChecked || []).map((s) => ({
      name: s.name,
      ok: Boolean(s.ok),
      count: s.count || 0,
    })),
    totalHeadlinesScanned: scan.totalHeadlinesScanned || 0,
    liveWebMatchesCount: updatedMatches.length + otherApiMatches.length,
    liveApiMatchesCount: updatedMatches.length + otherApiMatches.length,
    matches: [...updatedMatches, ...otherApiMatches],
  };

  const matchesJson = redactSecrets(JSON.stringify(matchesPayload, null, 2));
  fs.writeFileSync(path.join(OUT_DIR, 'matches.json'), matchesJson, 'utf8');

  console.log(
    `Done! Saved ${updatedMatches.length} full live-analyzed matches + ${otherApiMatches.length} API fixture alerts. ZERO secrets leaked.`
  );
}

main().catch((err) => {
  console.error('buildLiveData FAILED:', err);
  process.exit(1);
});
