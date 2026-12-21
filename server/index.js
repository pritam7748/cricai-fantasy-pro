import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import cors from 'cors';
import dotenv from 'dotenv';
import { scanWithWaterfall } from './services/providers/providerManager.js';
import { getProviderSnapshot } from './services/providers/cache.js';
import { runMatchAnalysis } from './services/fantasyEngine.js';
import { generate20GLTeams } from './services/glGenerator.js';

dotenv.config();

const PORT = Number(process.env.PORT) || 4000;
const app = express();

app.use(cors());
app.use(express.json({ limit: '5mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    app: 'CricAI Fantasy Pro',
    mode: 'multi-provider-waterfall',
    providers: getProviderSnapshot(),
    serverTime: Date.now(),
  });
});

app.get('/api/providers', (_req, res) => {
  res.json({ providers: getProviderSnapshot() });
});

// 1. Multi-Provider Waterfall scan: Sportmonks → CricketData.org → RapidAPI Cricbuzz → Live Web RSS
app.post('/api/scan-matches', async (req, res) => {
  try {
    const force = Boolean(req.body?.force);
    const result = await scanWithWaterfall({ force });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to scan upcoming matches' });
  }
});

app.get('/api/scan-matches', async (req, res) => {
  try {
    const force = req.query.force === '1';
    const result = await scanWithWaterfall({ force });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to scan upcoming matches' });
  }
});

// 2. Analyze selected match: Real Sportmonks squad & last-5 stats + Live Web RSS intel + Best 11
app.post('/api/analyze-match', async (req, res) => {
  try {
    const {
      externalId = null,
      teamACode,
      teamBCode,
      teamAName,
      teamBName,
      teamAColor,
      teamBColor,
      format = 'T20',
      pitchType = 'balanced',
      startTime = null,
      provider = null,
      localTeamId = null,
      visitorTeamId = null,
      seasonId = null,
      lockedIds = [],
      excludedIds = [],
    } = req.body || {};

    if (!teamACode || !teamBCode) {
      return res.status(400).json({ error: 'teamACode and teamBCode are required' });
    }

    const analysis = await runMatchAnalysis({
      externalId,
      teamACode,
      teamBCode,
      teamAName,
      teamBName,
      teamAColor,
      teamBColor,
      format,
      pitchType,
      startTime,
      provider,
      localTeamId,
      visitorTeamId,
      seasonId,
      lockedIds,
      excludedIds,
    });

    res.json(analysis);
  } catch (err) {
    res.status(500).json({ error: err.message || 'Match analysis failed' });
  }
});

// 3. Generate 20 unique Grand League (GL) combinations
app.post('/api/generate-gl', (req, res) => {
  try {
    const {
      players,
      teamACode,
      teamBCode,
      lockedIds = [],
      excludedIds = [],
      count = 24,
    } = req.body || {};

    if (!Array.isArray(players) || players.length < 11) {
      return res.status(400).json({ error: 'At least 11 analyzed players required' });
    }

    const teams = generate20GLTeams({
      players,
      teamACode,
      teamBCode,
      lockedIds,
      excludedIds,
      targetCount: Math.min(24, Math.max(1, Number(count) || 24)),
    });

    res.json({
      count: teams.length,
      generatedAt: new Date().toISOString(),
      teams,
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'GL generation failed' });
  }
});

const distDir = path.resolve(import.meta.dirname, '..', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`CricAI Fantasy Pro (Waterfall API) listening on http://localhost:${PORT}`);
});
