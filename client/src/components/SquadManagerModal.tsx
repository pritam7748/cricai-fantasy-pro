import { useMemo, useState } from 'react';
import { AlertTriangle, Check, Plus, Search, Trash2, Users, X } from 'lucide-react';
import { pickText } from '../i18n/translations';
import { AnalyzedPlayer, Lang } from '../types/fantasy';
import { CricketAvatar } from './CricketAvatar';

interface SquadManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  fullSquad: AnalyzedPlayer[];
  activeIds: string[];
  teamACode: string;
  teamBCode: string;
  lineupStatus?: 'confirmed' | 'probable';
  lang: Lang;
  onAddPlayer: (id: string) => void;
  onRemovePlayer: (id: string) => void;
  onResetDefault: () => void;
}

export function SquadManagerModal({
  isOpen,
  onClose,
  fullSquad,
  activeIds,
  teamACode,
  teamBCode,
  lineupStatus = 'probable',
  lang,
  onAddPlayer,
  onRemovePlayer,
  onResetDefault,
}: SquadManagerModalProps) {
  const [query, setQuery] = useState('');
  const [teamFilter, setTeamFilter] = useState<string>('ALL');
  const [poolFilter, setPoolFilter] = useState<'ALL' | 'ACTIVE' | 'BENCH'>('ALL');

  const activeSet = useMemo(() => new Set(activeIds), [activeIds]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return fullSquad
      .filter((p) => {
        if (teamFilter !== 'ALL' && p.teamCode !== teamFilter) return false;
        const isActive = activeSet.has(p.id);
        if (poolFilter === 'ACTIVE' && !isActive) return false;
        if (poolFilter === 'BENCH' && isActive) return false;
        if (!q) return true;
        return (
          p.name.en.toLowerCase().includes(q) ||
          p.name.bn.toLowerCase().includes(q) ||
          p.role.toLowerCase().includes(q) ||
          p.teamCode.toLowerCase().includes(q) ||
          p.style.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aAct = activeSet.has(a.id) ? 1 : 0;
        const bAct = activeSet.has(b.id) ? 1 : 0;
        if (bAct !== aAct) return bAct - aAct;
        return b.aiScore - a.aiScore;
      });
  }, [fullSquad, query, teamFilter, poolFilter, activeSet]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-[#006644] to-[#00875a] px-4 py-3 text-white">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            <div>
              <h3 className="text-sm font-black sm:text-base">
                {lang === 'bn'
                  ? `পুরো স্কোয়াড ম্যানেজার (${activeIds.length} সিলেক্টেড / ${fullSquad.length} মোট)`
                  : `Full Squad Manager (${activeIds.length} Active / ${fullSquad.length} Total)`}
              </h3>
              <p className="text-[10px] font-medium text-emerald-100">
                {lang === 'bn'
                  ? 'সার্চ করে যেকোনো প্লেয়ার যোগ (Add) বা বাদ (Remove) করুন'
                  : 'Search and add or remove any player from both teams'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/15 hover:bg-white/25"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search & Filters */}
        <div className="flex flex-col gap-2 border-b border-slate-200 bg-slate-50 p-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                lang === 'bn'
                  ? 'প্লেয়ারের নাম, রোল (WK/BAT/AR/BOWL) বা টিম লিখুন...'
                  : 'Search player name, role (WK/BAT/AR/BOWL), or team...'
              }
              className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3 pl-9 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#00875a] focus:outline-none focus:ring-2 focus:ring-emerald-200"
              autoFocus
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'ALL', label: lang === 'bn' ? 'সব' : 'All' },
                  { id: 'ACTIVE', label: lang === 'bn' ? 'টিম পুলে আছে' : 'Active' },
                  { id: 'BENCH', label: lang === 'bn' ? 'বেঞ্চ / বাদ' : 'Bench' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  onClick={() => setPoolFilter(f.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                    poolFilter === f.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {f.label}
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
                      : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {tm === 'ALL' ? (lang === 'bn' ? 'সব টিম' : 'Both') : tm}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Scrollable Player List */}
        <div className="flex-1 divide-y divide-slate-100 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="py-10 text-center text-sm font-medium text-slate-500">
              {lang === 'bn' ? 'কোনো প্লেয়ার পাওয়া যায়নি।' : 'No matching players found.'}
            </p>
          ) : (
            filtered.map((p) => {
              const isActive = activeSet.has(p.id);
              const isInjury = p.signal?.type === 'injury';
              return (
                <div
                  key={p.id}
                  className={`flex items-center justify-between gap-3 rounded-xl px-2.5 py-2.5 transition ${
                    isActive ? 'bg-emerald-50/50' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <CricketAvatar
                      playerId={p.id}
                      teamColor={p.teamColor}
                      teamAccent={p.teamAccent}
                      role={p.role}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-extrabold text-slate-900">
                          {pickText(p.name, lang)}
                        </span>
                        <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[9px] font-extrabold text-slate-700">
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
                        {isInjury && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-red-100 px-1.5 py-0.5 text-[9px] font-bold text-red-700">
                            <AlertTriangle className="h-2.5 w-2.5" />
                            {lang === 'bn' ? 'ইনজুরি' : 'INJURY'}
                          </span>
                        )}
                      </div>
                      <p className="truncate text-[11px] font-medium text-slate-500">
                        {p.teamCode} • {p.style} • {p.credits} Cr •{' '}
                        {lang === 'bn' ? `গড় ${p.avgPts} pts` : `Avg ${p.avgPts} pts`} • AI {p.aiScore}
                        {p.last5?.[0]?.desc && p.last5[0].desc !== 'No recent'
                          ? ` • ${p.last5[0].desc}`
                          : ''}
                      </p>
                    </div>
                  </div>

                  {isActive ? (
                    <button
                      onClick={() => onRemovePlayer(p.id)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-red-50 px-2.5 py-1.5 text-[11px] font-bold text-red-700 ring-1 ring-red-200 transition hover:bg-red-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">{lang === 'bn' ? 'বাদ দিন' : 'Remove'}</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => onAddPlayer(p.id)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#00875a] px-3 py-1.5 text-[11px] font-bold text-white shadow-xs transition hover:bg-[#006644]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>{lang === 'bn' ? 'যোগ করুন' : 'Add'}</span>
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-2.5">
          <button
            onClick={onResetDefault}
            className="text-xs font-bold text-slate-600 underline hover:text-slate-900"
          >
            {lang === 'bn' ? 'ডিফল্ট স্কোয়াডে ফিরুন' : 'Reset to Auto XI'}
          </button>
          <button
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-extrabold text-white hover:bg-slate-800"
          >
            <Check className="h-3.5 w-3.5" />
            {lang === 'bn' ? 'সম্পন্ন' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
}
