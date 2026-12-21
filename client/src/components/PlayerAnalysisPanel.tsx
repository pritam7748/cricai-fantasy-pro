import { useMemo, useState } from 'react';
import { AlertTriangle, Ban, Flame, Lock, RefreshCw, Trash2, Unlock, UserPlus } from 'lucide-react';
import { pickText, ui } from '../i18n/translations';
import { AnalyzedPlayer, Lang, PlayerRole } from '../types/fantasy';
import { CricketAvatar } from './CricketAvatar';

interface PlayerAnalysisPanelProps {
  players: AnalyzedPlayer[];
  fullSquadCount?: number;
  lineupStatus?: 'confirmed' | 'probable';
  lang: Lang;
  teamACode: string;
  teamBCode: string;
  lockedIds: string[];
  excludedIds: string[];
  onToggleLock: (id: string) => void;
  onToggleExclude: (id: string) => void;
  onRemoveFromSquad?: (id: string) => void;
  onOpenSquadManager?: () => void;
  onResetLocks: () => void;
  onRebuildBest: () => void;
  isRebuilding: boolean;
}

const ROLE_COLORS: Record<PlayerRole, string> = {
  WK: 'bg-purple-100 text-purple-800',
  BAT: 'bg-blue-100 text-blue-800',
  AR: 'bg-emerald-100 text-emerald-800',
  BOWL: 'bg-amber-100 text-amber-800',
};

export function PlayerAnalysisPanel({
  players,
  fullSquadCount,
  lineupStatus = 'probable',
  lang,
  teamACode,
  teamBCode,
  lockedIds,
  excludedIds,
  onToggleLock,
  onToggleExclude,
  onRemoveFromSquad,
  onOpenSquadManager,
  onResetLocks,
  onRebuildBest,
  isRebuilding,
}: PlayerAnalysisPanelProps) {
  const t = ui[lang];
  const [roleFilter, setRoleFilter] = useState<'ALL' | PlayerRole>('ALL');
  const [teamFilter, setTeamFilter] = useState<string>('ALL');

  const filtered = useMemo(() => {
    return players.filter((p) => {
      if (roleFilter !== 'ALL' && p.role !== roleFilter) return false;
      if (teamFilter !== 'ALL' && p.teamCode !== teamFilter) return false;
      return true;
    });
  }, [players, roleFilter, teamFilter]);

  const maxPtsInPool = useMemo(
    () => Math.max(120, ...players.flatMap((p) => p.last5.map((m) => m.pts))),
    [players]
  );

  return (
    <div className="flex flex-col gap-3">
      {/* Custom Lock/Exclude Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5">
        <p className="text-xs font-semibold text-emerald-950">{t.customLocksHint}</p>
        <div className="flex flex-wrap items-center gap-2">
          {onOpenSquadManager && (
            <button
              onClick={onOpenSquadManager}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800"
            >
              <UserPlus className="h-3.5 w-3.5 text-emerald-300" />
              {lang === 'bn'
                ? `প্লেয়ার যোগ / স্কোয়াড (${fullSquadCount || players.length})`
                : `Add / Manage Squad (${fullSquadCount || players.length})`}
            </button>
          )}
          {(lockedIds.length > 0 || excludedIds.length > 0) && (
            <button
              onClick={onResetLocks}
              className="rounded-lg bg-white px-2.5 py-1.5 text-xs font-bold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
            >
              {t.clearFilters} ({lockedIds.length + excludedIds.length})
            </button>
          )}
          <button
            onClick={onRebuildBest}
            disabled={isRebuilding}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#00875a] px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#006644] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRebuilding ? 'animate-spin' : ''}`} />
            {t.reAnalyze}
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(['ALL', 'WK', 'BAT', 'AR', 'BOWL'] as const).map((r) => (
            <button
              key={r}
              onClick={() => setRoleFilter(r)}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold transition ${
                roleFilter === r
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
              }`}
            >
              {r === 'ALL' ? t.allRoles : r}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          {['ALL', teamACode, teamBCode].map((tm) => (
            <button
              key={tm}
              onClick={() => setTeamFilter(tm)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                teamFilter === tm
                  ? 'bg-[#00875a] text-white'
                  : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
              }`}
            >
              {tm === 'ALL' ? t.allTeams : tm}
            </button>
          ))}
        </div>
      </div>

      {/* Player Cards Grid */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {filtered.map((p) => {
          const isLocked = lockedIds.includes(p.id);
          const isExcluded = excludedIds.includes(p.id);

          return (
            <div
              key={p.id}
              className={`flex flex-col gap-2.5 rounded-xl border bg-white p-3.5 shadow-xs transition ${
                isLocked
                  ? 'border-[#00875a] ring-2 ring-[#00875a]/20 bg-emerald-50/20'
                  : isExcluded
                    ? 'border-red-200 bg-slate-50 opacity-60'
                    : 'border-slate-200/90 hover:border-emerald-300'
              }`}
            >
              {/* Top Row */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <CricketAvatar
                    playerId={p.id}
                    teamColor={p.teamColor}
                    teamAccent={p.teamAccent}
                    role={p.role}
                    size="md"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h4 className="truncate text-sm font-extrabold text-slate-900">
                        {pickText(p.name, lang)}
                      </h4>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${ROLE_COLORS[p.role]}`}
                      >
                        {p.role}
                      </span>
                      {lineupStatus === 'confirmed' && p.inPlayingXI && (
                        <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[9px] font-black text-white">
                          {lang === 'bn' ? 'অফিসিয়াল XI' : 'OFFICIAL XI'}
                        </span>
                      )}
                      {lineupStatus !== 'confirmed' && p.inLastMatchXI && (
                        <span className="rounded-full bg-blue-100 px-1.5 py-0.5 text-[9px] font-extrabold text-blue-800">
                          {lang === 'bn' ? 'গত ম্যাচ XI' : 'LAST XI'}
                        </span>
                      )}
                      {p.signal?.type === 'hot' && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-orange-100 px-1.5 py-0.5 text-[9px] font-bold text-orange-800">
                          <Flame className="h-2.5 w-2.5" />
                          {t.hotForm}
                        </span>
                      )}
                      {p.signal?.type === 'injury' && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-red-100 px-1.5 py-0.5 text-[9px] font-bold text-red-700">
                          <AlertTriangle className="h-2.5 w-2.5" />
                          {t.injuryAlert}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-medium text-slate-500">
                      {p.style} • {p.credits} Cr • {t.ownPct}: {p.ownership}%
                    </p>
                  </div>
                </div>

                {/* AI Score Badge */}
                <div className="flex shrink-0 flex-col items-end">
                  <span className="rounded-lg bg-slate-900 px-2 py-0.5 text-sm font-black text-emerald-300 tabular-nums">
                    {p.aiScore}
                  </span>
                  <span className="text-[9px] font-bold uppercase text-slate-400">
                    {t.aiScore}
                  </span>
                </div>
              </div>

              {/* Metrics Bar */}
              <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-center text-[11px] tabular-nums">
                <div>
                  <span className="block text-[9px] font-bold uppercase text-slate-400">
                    {t.form}
                  </span>
                  <span className="font-extrabold text-emerald-700">{p.formScore}</span>
                </div>
                <div>
                  <span className="block text-[9px] font-bold uppercase text-slate-400">
                    {t.consistency}
                  </span>
                  <span className="font-extrabold text-blue-700">{p.consistencyScore}%</span>
                </div>
                <div>
                  <span className="block text-[9px] font-bold uppercase text-slate-400">
                    {lang === 'bn' ? 'গড় পয়েন্ট' : 'Avg Pts'}
                  </span>
                  <span className="font-extrabold text-slate-800">{p.avgPts}</span>
                </div>
              </div>

              {/* Last 5 Matches Sparkline + Sample Confidence Badge */}
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {t.last5}
                  </p>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[9px] font-extrabold ${
                      (p.sampleSize ?? p.last5.length) >= 4
                        ? 'bg-emerald-100 text-emerald-800'
                        : (p.sampleSize ?? p.last5.length) >= 2
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {p.sampleSize ?? p.last5.length}/5 {lang === 'bn' ? 'ম্যাচ ডেটা' : 'matches'}
                    {(p.sampleSize ?? p.last5.length) <= 1
                      ? lang === 'bn'
                        ? ' • কম ডেটা'
                        : ' • Low Sample'
                      : ''}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {p.last5.map((m, idx) => {
                    const heightPct = Math.max(18, Math.round((m.pts / maxPtsInPool) * 100));
                    const barColor =
                      m.pts >= 85
                        ? 'bg-emerald-500'
                        : m.pts >= 50
                          ? 'bg-blue-500'
                          : 'bg-amber-400';
                    return (
                      <div key={idx} className="flex flex-col items-center gap-0.5">
                        <div className="flex h-10 w-full items-end overflow-hidden rounded bg-slate-100 p-0.5">
                          <div
                            className={`w-full rounded-sm transition-all ${barColor}`}
                            style={{ height: `${heightPct}%` }}
                          />
                        </div>
                        <span className="w-full truncate text-center text-[9px] font-bold text-slate-700 tabular-nums">
                          {m.pts}
                        </span>
                        <span className="w-full truncate text-center text-[8px] font-medium text-slate-400">
                          {m.desc}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Reason + Lock/Exclude Buttons */}
              <div className="flex items-end justify-between gap-2 border-t border-slate-100 pt-2">
                <p className="text-[11px] leading-snug text-slate-600">
                  {pickText(p.reason, lang)}
                </p>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    onClick={() => onToggleLock(p.id)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold transition ${
                      isLocked
                        ? 'bg-[#00875a] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-emerald-100 hover:text-emerald-800'
                    }`}
                    title={isLocked ? t.locked : t.lock}
                  >
                    {isLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                    <span>{isLocked ? t.locked : t.lock}</span>
                  </button>
                  <button
                    onClick={() => onToggleExclude(p.id)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold transition ${
                      isExcluded
                        ? 'bg-red-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-red-100 hover:text-red-700'
                    }`}
                    title={isExcluded ? t.excluded : t.exclude}
                  >
                    <Ban className="h-3 w-3" />
                  </button>
                  {onRemoveFromSquad && (
                    <button
                      onClick={() => onRemoveFromSquad(p.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-2 py-1 text-[10px] font-bold text-red-700 ring-1 ring-red-200 transition hover:bg-red-100"
                      title={lang === 'bn' ? 'স্কোয়াড থেকে বাদ দিন' : 'Remove from squad'}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
