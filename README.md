# CricAI Fantasy Pro 🏏🧠

A mobile-first **Cricket Fantasy Analyzer & 20 GL Team Generator** that **explores the internet live** (Google News RSS, ESPNcricinfo RSS, BBC Sport Cricket RSS) when you press **START** — zero paid API key required!

## Features
1. **START — Explore Upcoming Matches:** Scans live cricket RSS feeds, extracts `Team A vs Team B` upcoming fixtures with source badges & real preview headlines.
2. **Deep Player Analysis (`ANALYSIS`):**
   - Pulls fresh match-specific web headlines to detect **🔥 Hot Form** mentions and **⚠️ Injury/Fitness Alerts**.
   - Analyzes all **22 players** (last 5 matches form + sparkline bars, consistency, venue/pitch fit, format weights, ownership %).
   - Picks the optimal **Dream11-valid Best 11** (`≤ 100 credits`, `WK 1–4`, `BAT 3–6`, `AR 1–4`, `BOWL 3–6`, `4–7` split) + **Captain (`C`) & Vice-Captain (`VC`)** with EN/বাংলা reasoning.
3. **20 Unique Grand League (`GL`) Team Generator:**
   - Generates **20 guaranteed-unique GL combinations** across smart strategies (`Balanced Core`, `Team A 7-4`, `Team B 4-7`, `Bowler Heavy`, `GL Differential`).
   - Supports **🔒 Lock** & **✖ Exclude** player customization + **Cricket Ground Pitch Preview** + **Copy / Export All 20**.
4. **Instant EN / বাংলা Toggle:** Switch the entire interface, analysis notes, and strategy tags between English and Bengali.

## Run Locally

```bash
cd D:\projects\cricgoal-live
npm install
npm run dev
```

- **Frontend:** http://localhost:5173
- **Backend:** http://localhost:4000

## Production Build

```bash
npm run build
npm start
```
