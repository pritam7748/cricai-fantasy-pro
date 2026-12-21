import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Brain,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  Flame,
  Globe2,
  Loader2,
  MapPin,
  Newspaper,
  RefreshCw,
  Search,
  Sparkles,
  Trophy,
  UserPlus,
} from 'lucide-react';
import { GLTeamsView } from './components/GLTeamsView';
import { PitchView } from './components/PitchView';
import { PlayerAnalysisPanel } from './components/PlayerAnalysisPanel';
import { SquadManagerModal } from './components/SquadManagerModal';
import { TeamCrest } from './components/TeamCrest';
import { pickText, ui } from './i18n/translations';
import { apiAnalyzeMatch, apiGenerateGL, apiScanMatches } from './services/apiClient';
import { rebuildBestFromRealPlayers } from './services/localEngine';
import { formatMatchDateTime } from './utils/dateTime';
import {
  AnalysisResponse,
  FantasyTeam,
  Lang,
  ScanResponse,
  UpcomingMatch,
} from './types/fantasy';

type AppTab = 'pitch' | 'players' | 'gl' | 'news';

export default function App() {
  const [lang, setLang] = useState<Lang>(() => {
    try {
      return window.localStorage.getItem('cricai-lang') === 'bn' ? 'bn' : 'en';
    } catch {
      return 'en';
    }
  });

  // Step 1: Web scanner state
  const [isScanning, setIsScanning] = useState(false);
  const [scanData, setScanData] = useState<ScanResponse | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [leagueFilter, setLeagueFilter] = useState<string>('ALL');

  // Step 2: Selected match & analysis state
  const [selectedMatch, setSelectedMatch] = useState<UpcomingMatch | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<AnalysisResponse | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [lockedIds, setLockedIds] = useState<string[]>([]);
  const [excludedIds, setExcludedIds] = useState<string[]>([]);
  const [squadModalOpen, setSquadModalOpen] = useState(false);

  // Step 3: 24 Contest Teams state (2 H2H + 2 SL + 20 GL)
  const [isGeneratingGl, setIsGeneratingGl] = useState(false);
  const [glTeams, setGlTeams] = useState<FantasyTeam[]>([]);
  const [activeTab, setActiveTab] = useState<AppTab>('pitch');

  const t = ui[lang];

  const handleToggleLang = (next: Lang) => {
    setLang(next);
    try {
      window.localStorage.setItem('cricai-lang', next);
    } catch {
      // ignore
    }
    document.documentElement.lang = next;
  };

  // Trigger multi-provider waterfall scan (live server or GitHub Pages static fallback)
  const handleStartScan = async (force = false) => {
    setIsScanning(true);
    setScanError(null);
    setSelectedMatch(null);
    setAnalysis(null);
    setAnalysisError(null);
    setGlTeams([]);
    try {
      const data = await apiScanMatches(force);
      setScanData(data);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Scan failed');
    } finally {
      setIsScanning(false);
    }
  };

  // Analyze selected match (real Sportmonks squad + last-5 stats or static fallback)
  const handleAnalyzeMatch = async (
    match: UpcomingMatch,
    locks = lockedIds,
    excludes = excludedIds,
    keepTab = false
  ) => {
    setSelectedMatch(match);
    setIsAnalyzing(true);
    setAnalysisError(null);
    if (!keepTab) {
      setGlTeams([]);
      setActiveTab('pitch');
    }
    try {
      const data = await apiAnalyzeMatch(match, locks, excludes);
      setAnalysis(data);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : 'Analysis failed');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleOpenMatchAnalysis = (match: UpcomingMatch) => {
    setLockedIds([]);
    setExcludedIds([]);
    handleAnalyzeMatch(match, [], [], false);
  };

  const handleToggleLock = (id: string) => {
    setExcludedIds((prev) => prev.filter((x) => x !== id));
    setLockedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 11 ? [...prev, id] : prev
    );
  };

  const handleToggleExclude = (id: string) => {
    setLockedIds((prev) => prev.filter((x) => x !== id));
    setExcludedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  // Full searchable pool (all season squad + last match XI + confirmed XI)
  const fullSquad = analysis?.fullSquad && analysis.fullSquad.length > 0 ? analysis.fullSquad : analysis?.players || [];

  const applyActivePlayers = (nextPlayers: typeof fullSquad) => {
    if (!analysis || !selectedMatch) return;
    const sorted = [...nextPlayers].sort((a, b) => b.aiScore - a.aiScore);
    const nextBest = rebuildBestFromRealPlayers(
      sorted,
      selectedMatch.teamACode,
      selectedMatch.teamBCode,
      lockedIds,
      excludedIds
    );
    setAnalysis({ ...analysis, players: sorted, bestTeam: nextBest });
    setGlTeams([]);
  };

  const handleAddPlayerToSquad = (id: string) => {
    if (!analysis) return;
    if (analysis.players.some((p) => p.id === id)) return;
    const found = fullSquad.find((p) => p.id === id);
    if (!found) return;
    applyActivePlayers([...analysis.players, found]);
  };

  const handleRemovePlayerFromSquad = (id: string) => {
    if (!analysis || analysis.players.length <= 11) return;
    setLockedIds((prev) => prev.filter((x) => x !== id));
    setExcludedIds((prev) => prev.filter((x) => x !== id));
    applyActivePlayers(analysis.players.filter((p) => p.id !== id));
  };

  const handleResetSquadToDefault = () => {
    if (!selectedMatch) return;
    setLockedIds([]);
    setExcludedIds([]);
    handleAnalyzeMatch(selectedMatch, [], [], true);
  };

  const handleGenerateGL = async () => {
    if (!analysis || !selectedMatch) return;
    setIsGeneratingGl(true);
    setActiveTab('gl');
    try {
      const teams = await apiGenerateGL(
        analysis.players,
        selectedMatch.teamACode,
        selectedMatch.teamBCode,
        lockedIds,
        excludedIds
      );
      setGlTeams(teams);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setIsGeneratingGl(false);
    }
  };

  return (
    <div className={`min-h-screen bg-[#eef2f6] pb-12 ${lang === 'bn' ? 'font-bn' : ''}`}>
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-40 bg-gradient-to-r from-[#006644] to-[#00875a] text-white shadow-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:px-5 sm:py-3">
          <button
            onClick={() => {
              setSelectedMatch(null);
              setAnalysis(null);
            }}
            className="flex items-center gap-2.5 text-left"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25">
              <Brain className="h-5 w-5 text-emerald-100" />
            </div>
            <div className="leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="text-lg font-black tracking-tight sm:text-xl">
                  Cric<span className="text-amber-300">AI</span>
                </span>
                <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-slate-950">
                  PRO
                </span>
              </div>
              <p className="hidden text-[11px] font-medium text-emerald-100 sm:block">
                {t.brandSub}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-2">
            {scanData && (
              <button
                onClick={() => handleStartScan(true)}
                disabled={isScanning}
                className="hidden items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-bold text-white ring-1 ring-white/20 transition hover:bg-white/25 sm:inline-flex"
              >
                <Globe2 className={`h-3.5 w-3.5 ${isScanning ? 'animate-spin' : ''}`} />
                {t.rescanBtn}
              </button>
            )}

            {/* BN / EN Toggle */}
            <div className="flex items-center rounded-full bg-[#004d33] p-0.5 ring-1 ring-white/25">
              <button
                onClick={() => handleToggleLang('en')}
                className={`rounded-full px-2.5 py-1 text-xs font-bold transition ${
                  lang === 'en' ? 'bg-white text-[#006644] shadow-sm' : 'text-emerald-100'
                }`}
              >
                EN
              </button>
              <button
                onClick={() => handleToggleLang('bn')}
                className={`font-bn rounded-full px-2.5 py-1 text-xs font-bold transition ${
                  lang === 'bn' ? 'bg-white text-[#006644] shadow-sm' : 'text-emerald-100'
                }`}
              >
                বাং
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-7xl flex-col gap-5 px-3 py-4 sm:px-5 sm:py-6">
        {/* ================= VIEW 1: HERO / START ================= */}
        {!scanData && !selectedMatch && (
          <section className="mx-auto mt-4 flex w-full max-w-3xl flex-col items-center rounded-3xl border border-emerald-200/70 bg-white p-6 text-center shadow-lg sm:mt-10 sm:p-12">
            <span className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3.5 py-1 text-xs font-bold text-[#006644] ring-1 ring-emerald-200">
              <Globe2 className="h-3.5 w-3.5" />
              {t.heroBadge}
            </span>

            <h1 className="text-2xl font-black tracking-tight text-slate-900 sm:text-4xl">
              {t.heroTitle}
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
              {t.heroDesc}
            </p>

            {/* Big START Button */}
            <button
              onClick={() => handleStartScan(false)}
              disabled={isScanning}
              className="animate-scan-pulse mt-7 inline-flex items-center gap-2.5 rounded-2xl bg-gradient-to-r from-[#006644] via-[#00875a] to-emerald-500 px-8 py-4 text-base font-black text-white shadow-xl transition hover:scale-[1.02] active:scale-[0.98] disabled:opacity-75 sm:text-lg"
            >
              {isScanning ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  <span>{t.scanning}</span>
                </>
              ) : (
                <>
                  <Search className="h-5 w-5" />
                  <span>{t.startBtn}</span>
                </>
              )}
            </button>

            {scanError && (
              <p className="mt-4 rounded-xl bg-red-50 px-4 py-2 text-xs font-bold text-red-700">
                {scanError}
              </p>
            )}

            {/* Feature Pills */}
            <div className="mt-8 grid w-full grid-cols-1 gap-3 sm:grid-cols-3">
              {[
                {
                  icon: '🌐',
                  title: lang === 'bn' ? 'লাইভ ওয়েব স্ক্যান' : 'Live Web Scan',
                  desc:
                    lang === 'bn'
                      ? 'Google News, ESPNcricinfo, BBC Sport'
                      : 'Google News, ESPNcricinfo, BBC Sport',
                },
                {
                  icon: '🧠',
                  title: lang === 'bn' ? 'প্লেয়ার ফর্ম ও C/VC' : 'Player Form & C/VC',
                  desc:
                    lang === 'bn'
                      ? 'শেষ ৫ ম্যাচ + ইনজুরি অ্যালার্ট'
                      : 'Last 5 form + live injury alerts',
                },
                {
                  icon: '🏆',
                  title: lang === 'bn' ? '২০টি GL কম্বিনেশন' : '20 GL Combinations',
                  desc:
                    lang === 'bn'
                      ? 'ইউনিক টিম, লক/বাদ সাপোর্টসহ'
                      : 'Unique rules-valid GL combos',
                },
              ].map((f, i) => (
                <div
                  key={i}
                  className="rounded-2xl border border-slate-100 bg-slate-50 p-3.5 text-center"
                >
                  <span className="text-2xl">{f.icon}</span>
                  <p className="mt-1 text-xs font-extrabold text-slate-900">{f.title}</p>
                  <p className="text-[11px] font-medium text-slate-500">{f.desc}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ================= VIEW 2: DISCOVERED UPCOMING MATCHES ================= */}
        {scanData && !selectedMatch && (
          <section className="animate-fade-up flex flex-col gap-4">
            {/* Scan Summary Banner */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-white p-4 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-[#006644]">
                  <Globe2 className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-black text-slate-900 sm:text-lg">
                    {t.upcomingMatches} ({scanData.matches.length})
                  </h2>
                  <p className="text-xs font-medium text-slate-500">
                    {scanData.totalHeadlinesScanned} {t.headlinesScanned} •{' '}
                    {scanData.liveWebMatchesCount} {t.liveWebFound} •{' '}
                    {(scanData.durationMs / 1000).toFixed(1)}s
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {scanData.sourcesChecked.map((src) => (
                  <span
                    key={src.name}
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      src.ok
                        ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {src.ok ? '✓' : '×'} {src.name} ({src.count})
                  </span>
                ))}
              </div>
            </div>

            {/* League Filter Pills (Dynamic across API leagues) */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {['ALL', ...Array.from(new Set(scanData.matches.map((m) => m.league || 'INTL')))].map((lg) => {
                  const active = leagueFilter === lg;
                  const count =
                    lg === 'ALL'
                      ? scanData.matches.length
                      : scanData.matches.filter((m) => (m.league || 'INTL') === lg).length;
                  return (
                    <button
                      key={lg}
                      onClick={() => setLeagueFilter(lg)}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${
                        active
                          ? 'bg-[#00875a] text-white shadow-sm'
                          : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span>{lg === 'ALL' ? (lang === 'bn' ? 'সব লিগ' : 'All Leagues') : lg}</span>
                      <span
                        className={`rounded-full px-1.5 text-[10px] tabular-nums ${
                          active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <span
                className={`rounded-lg px-2.5 py-1 text-[10px] font-bold ring-1 ${
                  (scanData.liveApiMatchesCount ?? 0) > 0
                    ? 'bg-emerald-50 text-emerald-900 ring-emerald-200'
                    : 'bg-amber-50 text-amber-900 ring-amber-200'
                }`}
              >
                {(scanData.liveApiMatchesCount ?? 0) > 0
                  ? `${scanData.fromCache ? '⚡ Cached' : '🟢 Live API'} • ${scanData.liveApiMatchesCount} API fixtures`
                  : lang === 'bn'
                    ? '📋 স্ট্যাটিক ডেমো মোড (API সার্ভার সংযুক্ত নয়)'
                    : '📋 Static Mode (INTL/IPL/BBL built-in)'}
              </span>
            </div>

            {/* Upcoming Match Cards */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {scanData.matches
                .filter((m) => leagueFilter === 'ALL' || (m.league || 'INTL') === leagueFilter)
                .map((m) => (
                <div
                  key={m.id}
                  className="flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs transition hover:border-[#00875a] hover:shadow-lg"
                >
                  {/* Top Strip */}
                  <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-4 py-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-black text-white ${
                          m.league === 'IPL'
                            ? 'bg-indigo-700'
                            : m.league === 'BBL'
                              ? 'bg-pink-600'
                              : m.league === 'ILT20'
                                ? 'bg-purple-700'
                                : 'bg-slate-900'
                        }`}
                      >
                        {m.league || 'INTL'}
                      </span>
                      <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-700">
                        {m.format}
                      </span>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        m.sourceType === 'api-sportmonks'
                          ? 'bg-emerald-100 text-emerald-800'
                          : m.sourceType === 'api-cricketdata'
                            ? 'bg-sky-100 text-sky-800'
                            : m.sourceType === 'api-rapidapi'
                              ? 'bg-violet-100 text-violet-800'
                              : m.sourceType === 'live-web'
                                ? 'bg-teal-100 text-teal-800'
                                : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {m.sourceType === 'api-sportmonks'
                        ? '🟢 Sportmonks'
                        : m.sourceType === 'api-cricketdata'
                          ? '🔵 CricketData'
                          : m.sourceType === 'api-rapidapi'
                            ? '🟣 RapidAPI'
                            : m.sourceType === 'live-web'
                              ? '🌐 ' + t.liveWebTag
                              : '📋 ' + t.curatedTag}
                    </span>
                  </div>

                  {/* Teams */}
                  <div className="flex flex-col gap-3 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <TeamCrest
                          code={m.teamA.code}
                          color={m.teamA.color}
                          accent={m.teamA.accent}
                          size="md"
                        />
                        <span className="truncate text-sm font-extrabold text-slate-900">
                          {pickText(m.teamA.name, lang)}
                        </span>
                      </div>
                      <span className="text-xs font-black text-slate-400">VS</span>
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="truncate text-sm font-extrabold text-slate-900">
                          {pickText(m.teamB.name, lang)}
                        </span>
                        <TeamCrest
                          code={m.teamB.code}
                          color={m.teamB.color}
                          accent={m.teamB.accent}
                          size="md"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {pickText(m.venue, lang)}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                        {m.pitchType} • {m.parScore}
                      </span>
                    </div>

                    {/* Exact Date, Time (IST) & Countdown */}
                    {(() => {
                      const dt = formatMatchDateTime(m.startTime || m.pubDate, lang);
                      if (!dt) return null;
                      return (
                        <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-slate-200/80 bg-slate-50/90 px-2.5 py-1.5 text-[11px]">
                          <span className="inline-flex items-center gap-1 font-bold text-slate-800">
                            <CalendarClock className="h-3.5 w-3.5 text-[#00875a]" />
                            {dt.dateLabel} • {dt.timeLabel}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[9.5px] font-extrabold ${
                              dt.isSoon
                                ? 'bg-red-100 text-red-700 animate-pulse'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {dt.countdown}
                          </span>
                        </div>
                      );
                    })()}

                    {/* Lineup Status Pill on Match Card */}
                    {m.lineupStatus === 'confirmed' && (
                      <div className="inline-flex w-fit items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-extrabold text-white shadow-xs">
                        <CheckCircle2 className="h-3 w-3" />
                        {lang === 'bn' ? 'লাইনআপ আউট • টস সম্পন্ন' : 'LINEUP OUT • TOSS DONE'}
                      </div>
                    )}

                    <p className="line-clamp-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600">
                      {m.headline}
                    </p>
                  </div>

                  {/* ANALYSIS Button */}
                  <div className="border-t border-slate-100 p-3">
                    <button
                      onClick={() => handleOpenMatchAnalysis(m)}
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#006644] to-[#00875a] px-4 py-2.5 text-sm font-black text-white shadow-sm transition hover:opacity-95"
                    >
                      <Brain className="h-4 w-4" />
                      <span>{t.analyzeBtn}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ================= VIEW 3: MATCH ANALYSIS + BEST 11 + 20 GL ================= */}
        {selectedMatch && (
          <section className="animate-fade-up flex flex-col gap-4">
            {/* Back + Match Action Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => {
                    setSelectedMatch(null);
                    setAnalysis(null);
                    setGlTeams([]);
                  }}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 transition hover:bg-slate-200"
                  aria-label={t.backToMatches}
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <div className="flex items-center gap-2">
                  <TeamCrest
                    code={selectedMatch.teamA.code}
                    color={selectedMatch.teamA.color}
                    accent={selectedMatch.teamA.accent}
                    size="sm"
                  />
                  <span className="text-sm font-black text-slate-900 sm:text-base">
                    {pickText(selectedMatch.teamA.name, lang)} vs{' '}
                    {pickText(selectedMatch.teamB.name, lang)}
                  </span>
                  <TeamCrest
                    code={selectedMatch.teamB.code}
                    color={selectedMatch.teamB.color}
                    accent={selectedMatch.teamB.accent}
                    size="sm"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {analysis && (
                  <button
                    onClick={() => setSquadModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2.5 text-xs font-black text-white shadow-sm transition hover:bg-slate-800 sm:text-sm"
                  >
                    <UserPlus className="h-4 w-4 text-emerald-300" />
                    {lang === 'bn'
                      ? `স্কোয়াড (${analysis.players.length}/${fullSquad.length})`
                      : `Squad (${analysis.players.length}/${fullSquad.length})`}
                  </button>
                )}
                <button
                  onClick={handleGenerateGL}
                  disabled={isGeneratingGl || isAnalyzing || !analysis}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-2.5 text-xs font-black text-slate-950 shadow-md transition hover:opacity-95 disabled:opacity-60 sm:text-sm"
                >
                  <Sparkles className={`h-4 w-4 ${isGeneratingGl ? 'animate-spin' : ''}`} />
                  {isGeneratingGl
                    ? t.generatingGl
                    : lang === 'bn'
                      ? '২৪টি টিম বানান (H2H/SL/GL)'
                      : 'Generate 24 Teams (H2H/SL/GL)'}
                </button>
              </div>
            </div>

            {analysisError ? (
              <div className="flex flex-col items-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-8 text-center">
                <AlertTriangle className="h-8 w-8 text-red-600" />
                <p className="text-sm font-bold text-red-900">{analysisError}</p>
                <button
                  onClick={() => {
                    setSelectedMatch(null);
                    setAnalysisError(null);
                  }}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white"
                >
                  {t.backToMatches}
                </button>
              </div>
            ) : isAnalyzing || !analysis ? (
              <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-emerald-200 bg-white py-16 shadow-xs">
                <Loader2 className="h-9 w-9 animate-spin text-[#00875a]" />
                <p className="text-sm font-bold text-slate-700">{t.analyzing}</p>
              </div>
            ) : (
              <>
                {/* ================= POST-LINEUP / MATCH TIME BANNER ================= */}
                <div
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 shadow-xs ${
                    analysis.lineupStatus === 'confirmed'
                      ? 'border-emerald-400 bg-gradient-to-r from-emerald-600 to-teal-600 text-white'
                      : 'border-amber-300 bg-amber-50 text-amber-950'
                  }`}
                >
                  <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {analysis.lineupStatus === 'confirmed' ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-0.5 text-xs font-black text-emerald-700 shadow-sm">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {lang === 'bn'
                            ? 'লাইনআপ আউট • প্লেয়িং XI নিশ্চিত (পোস্ট-লাইনআপ ডেটা)'
                            : 'LINEUP OUT • Playing XI Confirmed (Post-Lineup Data)'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-200 px-3 py-0.5 text-xs font-black text-amber-950">
                          ⏳{' '}
                          {lang === 'bn'
                            ? 'প্রি-টস • সম্ভাব্য স্কোয়াড (টসের পর আবার চেক করুন)'
                            : 'Pre-Toss • Probable Squad (Re-check after toss)'}
                        </span>
                      )}

                      {analysis.seriesSquadVerified && analysis.seriesSquadLabel && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-2.5 py-0.5 text-[10px] font-black text-white">
                          <CheckCircle2 className="h-3 w-3" />
                          {pickText(analysis.seriesSquadLabel, lang)}
                        </span>
                      )}

                      {analysis.excludedNonPlayingCount ? (
                        <span className="rounded-full bg-black/20 px-2.5 py-0.5 text-[11px] font-bold">
                          {lang === 'bn'
                            ? `${analysis.excludedNonPlayingCount} জন না খেলা প্লেয়ার অটো বাদ দেওয়া হয়েছে`
                            : `${analysis.excludedNonPlayingCount} non-playing squad players auto-removed`}
                        </span>
                      ) : null}
                    </div>

                    {analysis.tossInfo && (
                      <p className="text-xs font-semibold opacity-95">
                        🪙 {pickText(analysis.tossInfo, lang)}
                      </p>
                    )}

                    {/* Real Last-Match XI Source Verification */}
                    {analysis.lineupStatus !== 'confirmed' &&
                      (analysis.lastMatchMeta?.teamA || analysis.lastMatchMeta?.teamB) && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5 text-[10.5px] font-bold">
                          {analysis.lastMatchMeta.teamA && (
                            <span className="rounded-md bg-white/80 px-2 py-0.5 text-slate-800 ring-1 ring-amber-300/70">
                              ✓ {selectedMatch.teamACode}: {lang === 'bn' ? 'গত ম্যাচ' : 'Last XI'} ({analysis.lastMatchMeta.teamA.matchLabel}, {analysis.lastMatchMeta.teamA.date?.slice(0, 10)})
                            </span>
                          )}
                          {analysis.lastMatchMeta.teamB && (
                            <span className="rounded-md bg-white/80 px-2 py-0.5 text-slate-800 ring-1 ring-amber-300/70">
                              ✓ {selectedMatch.teamBCode}: {lang === 'bn' ? 'গত ম্যাচ' : 'Last XI'} ({analysis.lastMatchMeta.teamB.matchLabel}, {analysis.lastMatchMeta.teamB.date?.slice(0, 10)})
                            </span>
                          )}
                        </div>
                      )}

                    {(() => {
                      const dt = formatMatchDateTime(
                        analysis.startTime || selectedMatch.startTime || selectedMatch.pubDate,
                        lang
                      );
                      if (!dt) return null;
                      return (
                        <p className="inline-flex flex-wrap items-center gap-2 text-xs font-bold opacity-95">
                          <CalendarClock className="h-3.5 w-3.5" />
                          <span>
                            {dt.dateLabel} • {dt.timeLabel}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                              analysis.lineupStatus === 'confirmed'
                                ? 'bg-white/20 text-white'
                                : 'bg-white text-slate-800'
                            }`}
                          >
                            {dt.countdown}
                          </span>
                        </p>
                      );
                    })()}
                  </div>

                  <button
                    onClick={() => handleAnalyzeMatch(selectedMatch, lockedIds, excludedIds, true)}
                    disabled={isAnalyzing}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black shadow-sm transition ${
                      analysis.lineupStatus === 'confirmed'
                        ? 'bg-white text-emerald-700 hover:bg-emerald-50'
                        : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                    }`}
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${isAnalyzing ? 'animate-spin' : ''}`} />
                    {lang === 'bn' ? 'লাইনআপ চেক করুন' : 'Check Lineup'}
                  </button>
                </div>

                {/* Dropped Non-Playing Players Chip List (when lineup is out) */}
                {analysis.lineupStatus === 'confirmed' &&
                  analysis.excludedNonPlayingPlayers &&
                  analysis.excludedNonPlayingPlayers.length > 0 && (
                    <div className="rounded-xl border border-red-200 bg-red-50/70 px-3.5 py-2.5">
                      <p className="mb-1.5 text-[11px] font-extrabold text-red-900">
                        {lang === 'bn'
                          ? 'আজকের ম্যাচে খেলছে না (স্কোয়াড থেকে অটো বাদ দেওয়া হয়েছে):'
                          : 'Not in Today’s Playing XI (Auto-removed from Best 11 & 20 GL):'}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {analysis.excludedNonPlayingPlayers.slice(0, 14).map((np) => (
                          <span
                            key={np.id}
                            className="rounded-md bg-white px-2 py-0.5 text-[10px] font-semibold text-red-800 line-through ring-1 ring-red-200"
                          >
                            {np.name} ({np.teamCode})
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                {/* Pitch & News Summary Strip */}
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 md:col-span-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-[#00875a] px-2 py-0.5 text-[10px] font-black uppercase text-white">
                        {t.pitchLabel}
                      </span>
                      <span className="text-sm font-extrabold text-emerald-950">
                        {pickText(analysis.matchMeta.pitchInfo.label, lang)}
                      </span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700 ring-1 ring-emerald-200">
                        {t.parScore}: {selectedMatch.parScore}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          analysis.dataSource === 'sportmonks-live'
                            ? 'bg-emerald-700 text-white'
                            : 'bg-amber-200 text-amber-950'
                        }`}
                      >
                        {analysis.dataSource === 'sportmonks-live'
                          ? `🟢 LIVE Squad & Stats (${analysis.realStatsPlayers ?? 0}/${analysis.players.length} real)`
                          : '📋 Built-in Squad DB'}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs font-medium text-emerald-900/90">
                      {pickText(analysis.matchMeta.pitchInfo.note, lang)}
                    </p>
                  </div>

                  <div className="flex flex-col justify-center rounded-xl border border-slate-200 bg-white p-3.5">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                      {lang === 'bn' ? 'লাইভ নিউজ সিগন্যাল' : 'Live Web Signals'}
                    </p>
                    <p className="mt-1 text-lg font-black text-slate-900 tabular-nums">
                      {analysis.webIntel.headlines.length}{' '}
                      <span className="text-xs font-semibold text-slate-500">
                        {lang === 'bn' ? 'আর্টিকেল' : 'articles'} •{' '}
                        {analysis.webIntel.alertsCount}{' '}
                        {lang === 'bn' ? 'প্লেয়ার অ্যালার্ট' : 'player alerts'}
                      </span>
                    </p>
                  </div>
                </div>

                {/* Tabs */}
                <div className="flex gap-1.5 overflow-x-auto rounded-xl bg-white p-1.5 shadow-xs ring-1 ring-slate-200 no-scrollbar">
                  {(
                    [
                      { id: 'pitch', label: t.tabPitch },
                      { id: 'players', label: t.tabPlayers },
                      {
                        id: 'gl',
                        label:
                          lang === 'bn'
                            ? glTeams.length
                              ? `H2H / SL / GL (${glTeams.length})`
                              : 'H2H / SL / GL টিম'
                            : glTeams.length
                              ? `H2H / SL / GL (${glTeams.length})`
                              : 'H2H / SL / GL Teams',
                      },
                      { id: 'news', label: t.tabNews },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id)}
                      className={`shrink-0 rounded-lg px-4 py-2 text-xs font-extrabold transition sm:text-sm ${
                        activeTab === tab.id
                          ? 'bg-[#00875a] text-white shadow-sm'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Tab 1: Best 11 on Pitch + C/VC Card */}
                {activeTab === 'pitch' && (
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    <div className="lg:col-span-7">
                      <PitchView
                        team={analysis.bestTeam}
                        lang={lang}
                        teamACode={selectedMatch.teamACode}
                        teamBCode={selectedMatch.teamBCode}
                        lineupStatus={analysis.lineupStatus}
                      />
                    </div>

                    <div className="flex flex-col gap-3 lg:col-span-5">
                      {/* Captain Card */}
                      <div className="rounded-2xl border border-amber-300 bg-gradient-to-br from-amber-50 to-white p-4 shadow-xs">
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-2.5 py-0.5 text-[11px] font-black text-slate-950">
                            <Trophy className="h-3 w-3" />
                            {t.captain}
                          </span>
                          <span className="text-sm font-black text-amber-700 tabular-nums">
                            {analysis.bestTeam.captain.aiScore} AI
                          </span>
                        </div>
                        <p className="mt-2 text-lg font-black text-slate-900">
                          {pickText(analysis.bestTeam.captain.name, lang)}{' '}
                          <span className="text-xs font-bold text-slate-500">
                            ({analysis.bestTeam.captain.teamCode} • {analysis.bestTeam.captain.role})
                          </span>
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-700">
                          {pickText(analysis.bestTeam.captainReason, lang)}
                        </p>
                      </div>

                      {/* Vice-Captain Card */}
                      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                        <div className="flex items-center justify-between">
                          <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-black text-slate-800">
                            {t.viceCaptain}
                          </span>
                          <span className="text-sm font-black text-slate-700 tabular-nums">
                            {analysis.bestTeam.viceCaptain.aiScore} AI
                          </span>
                        </div>
                        <p className="mt-2 text-lg font-black text-slate-900">
                          {pickText(analysis.bestTeam.viceCaptain.name, lang)}{' '}
                          <span className="text-xs font-bold text-slate-500">
                            ({analysis.bestTeam.viceCaptain.teamCode} • {analysis.bestTeam.viceCaptain.role})
                          </span>
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                          {pickText(analysis.bestTeam.vcReason, lang)}
                        </p>
                      </div>

                      {/* Alerts Snapshot */}
                      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                        <h4 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                          {t.playerSignalsTitle}
                        </h4>
                        {analysis.webIntel.playerAlerts.length === 0 ? (
                          <p className="text-xs text-slate-500">{t.noSignals}</p>
                        ) : (
                          <div className="flex flex-col gap-2">
                            {analysis.webIntel.playerAlerts.map((al) => (
                              <div
                                key={al.playerId}
                                className={`flex items-start gap-2 rounded-lg p-2 text-xs ${
                                  al.type === 'injury'
                                    ? 'bg-red-50 text-red-900'
                                    : 'bg-orange-50 text-orange-950'
                                }`}
                              >
                                {al.type === 'injury' ? (
                                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                                ) : (
                                  <Flame className="mt-0.5 h-3.5 w-3.5 shrink-0 text-orange-500" />
                                )}
                                <div>
                                  <span className="font-bold">
                                    {pickText(al.playerName, lang)}:{' '}
                                  </span>
                                  <span>
                                    {lang === 'bn' && al.headlineBn ? al.headlineBn : al.headline}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Tab 2: Deep Active-Pool Player Analysis + Add/Delete Controls */}
                {activeTab === 'players' && (
                  <PlayerAnalysisPanel
                    players={analysis.players}
                    fullSquadCount={fullSquad.length}
                    lineupStatus={analysis.lineupStatus}
                    lang={lang}
                    teamACode={selectedMatch.teamACode}
                    teamBCode={selectedMatch.teamBCode}
                    lockedIds={lockedIds}
                    excludedIds={excludedIds}
                    onToggleLock={handleToggleLock}
                    onToggleExclude={handleToggleExclude}
                    onRemoveFromSquad={handleRemovePlayerFromSquad}
                    onOpenSquadManager={() => setSquadModalOpen(true)}
                    onResetLocks={() => {
                      setLockedIds([]);
                      setExcludedIds([]);
                    }}
                    onRebuildBest={() =>
                      applyActivePlayers(analysis.players)
                    }
                    isRebuilding={isAnalyzing}
                  />
                )}

                {/* Tab 3: 2 H2H + 2 SL + 20 GL Teams */}
                {activeTab === 'gl' && (
                  <GLTeamsView
                    teams={glTeams}
                    lang={lang}
                    teamACode={selectedMatch.teamACode}
                    teamBCode={selectedMatch.teamBCode}
                    lineupStatus={analysis.lineupStatus}
                    excludedNonPlayingCount={analysis.excludedNonPlayingCount || 0}
                    onGenerate={handleGenerateGL}
                    isGenerating={isGeneratingGl}
                  />
                )}

                {/* Tab 4: Live Web Headlines (Auto-translated EN ↔ বাংলা!) */}
                {activeTab === 'news' && (
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Newspaper className="h-4 w-4 text-[#00875a]" />
                        <h3 className="text-sm font-extrabold text-slate-900">
                          {t.webHeadlines}
                        </h3>
                      </div>
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-[#006644]">
                        {lang === 'bn' ? 'বাংলায় অনূদিত' : 'English'}
                      </span>
                    </div>
                    {analysis.webIntel.headlines.length === 0 ? (
                      <p className="text-sm text-slate-500">{t.noSignals}</p>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {analysis.webIntel.headlines.map((h, i) => (
                          <div key={i} className="flex items-start justify-between gap-3 py-3">
                            <div>
                              <p className="text-sm font-semibold text-slate-900">
                                {lang === 'bn' && h.titleBn ? h.titleBn : h.title}
                              </p>
                              <span className="mt-0.5 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                                {h.source}
                              </span>
                            </div>
                            {h.url && (
                              <a
                                href={h.url}
                                target="_blank"
                                rel="noreferrer"
                                className="shrink-0 rounded-lg bg-emerald-50 p-2 text-[#006644] hover:bg-emerald-100"
                              >
                                <ExternalLink className="h-4 w-4" />
                              </a>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </section>
        )}

        <footer className="mt-4 text-center text-[11px] text-slate-500">{t.disclaimer}</footer>
      </main>

      {/* Full Searchable Squad Manager Modal (Add / Remove Players) */}
      {selectedMatch && analysis && (
        <SquadManagerModal
          isOpen={squadModalOpen}
          onClose={() => setSquadModalOpen(false)}
          fullSquad={fullSquad}
          activeIds={analysis.players.map((p) => p.id)}
          teamACode={selectedMatch.teamACode}
          teamBCode={selectedMatch.teamBCode}
          lineupStatus={analysis.lineupStatus}
          lang={lang}
          onAddPlayer={handleAddPlayerToSquad}
          onRemovePlayer={handleRemovePlayerFromSquad}
          onResetDefault={handleResetSquadToDefault}
        />
      )}
    </div>
  );
}
