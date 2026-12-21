import { useMemo, useState } from 'react';
import { Check, Copy, Download, Eye, Sparkles, X } from 'lucide-react';
import { pickText, ui } from '../i18n/translations';
import { FantasyTeam, Lang } from '../types/fantasy';
import { PitchView } from './PitchView';

interface GLTeamsViewProps {
  teams: FantasyTeam[];
  lang: Lang;
  teamACode: string;
  teamBCode: string;
  onGenerate: () => void;
  isGenerating: boolean;
}

const riskBadge = (risk?: string) => {
  if (risk === 'Low') return 'bg-emerald-100 text-emerald-800';
  if (risk === 'High') return 'bg-rose-100 text-rose-800';
  return 'bg-amber-100 text-amber-800';
};

export function GLTeamsView({
  teams,
  lang,
  teamACode,
  teamBCode,
  onGenerate,
  isGenerating,
}: GLTeamsViewProps) {
  const t = ui[lang];
  const [strategyFilter, setStrategyFilter] = useState<string>('ALL');
  const [previewTeam, setPreviewTeam] = useState<FantasyTeam | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const strategies = useMemo(() => {
    const map = new Map<string, string>();
    for (const tm of teams) {
      if (tm.strategyId && !map.has(tm.strategyId)) {
        map.set(tm.strategyId, pickText(tm.strategyLabel, lang));
      }
    }
    return Array.from(map.entries());
  }, [teams, lang]);

  const filtered = useMemo(() => {
    if (strategyFilter === 'ALL') return teams;
    return teams.filter((tm) => tm.strategyId === strategyFilter);
  }, [teams, strategyFilter]);

  const formatTeamText = (tm: FantasyTeam) => {
    const lines = [
      `GL Team #${tm.teamNo} — ${pickText(tm.strategyLabel, lang)} (${tm.teamSplit}) | ${tm.credits} Cr | Exp: ${tm.expectedPts} pts`,
      `C: ${pickText(tm.captain.name, lang)} (${tm.captain.teamCode}) | VC: ${pickText(tm.viceCaptain.name, lang)} (${tm.viceCaptain.teamCode})`,
      ...(['WK', 'BAT', 'AR', 'BOWL'] as const).map((r) => {
        const names = tm.players
          .filter((p) => p.role === r)
          .map((p) => {
            const tag = p.id === tm.captain.id ? ' (C)' : p.id === tm.viceCaptain.id ? ' (VC)' : '';
            return `${pickText(p.name, lang)}${tag}`;
          })
          .join(', ');
        return `${r}: ${names}`;
      }),
    ];
    return lines.join('\n');
  };

  const handleCopy = async (tm: FantasyTeam, key: string) => {
    try {
      await navigator.clipboard.writeText(formatTeamText(tm));
      setCopiedId(key);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleExportAll = async () => {
    const text = teams.map((tm) => formatTeamText(tm)).join('\n\n────────────────────────\n\n');
    try {
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${teamACode}_vs_${teamBCode}_20_GL_Teams.txt`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  };

  if (teams.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed border-emerald-300 bg-white p-10 text-center shadow-xs">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
          <Sparkles className="h-7 w-7" />
        </div>
        <p className="max-w-md text-sm font-medium text-slate-600">{t.noGlYet}</p>
        <button
          onClick={onGenerate}
          disabled={isGenerating}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#00875a] to-emerald-500 px-6 py-3 text-sm font-extrabold text-white shadow-md transition hover:opacity-95 disabled:opacity-60"
        >
          <Sparkles className={`h-4 w-4 ${isGenerating ? 'animate-spin' : ''}`} />
          {isGenerating ? t.generatingGl : t.generateGlBtn}
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setStrategyFilter('ALL')}
            className={`rounded-full px-3 py-1 text-xs font-bold transition ${
              strategyFilter === 'ALL'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {t.allStrategies}
          </button>
          {strategies.map(([id, label]) => (
            <button
              key={id}
              onClick={() => setStrategyFilter(id)}
              className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                strategyFilter === id
                  ? 'bg-[#00875a] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onGenerate}
            disabled={isGenerating}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-bold text-[#006644] ring-1 ring-emerald-200 transition hover:bg-emerald-100"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {lang === 'bn' ? 'নতুন ২০টি' : 'Re-Roll 20'}
          </button>
          <button
            onClick={handleExportAll}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            {t.exportAll}
          </button>
        </div>
      </div>

      {/* 20 GL Cards Grid */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((tm) => {
          const copyKey = `t-${tm.teamNo}`;
          return (
            <div
              key={tm.signature || tm.teamNo}
              className="flex flex-col justify-between gap-2.5 rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-xs transition hover:border-[#00875a] hover:shadow-md"
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-xs font-black text-white tabular-nums">
                    T{tm.teamNo}
                  </span>
                  <div className="leading-tight">
                    <p className="text-xs font-extrabold text-slate-900">
                      {pickText(tm.strategyLabel, lang)}
                    </p>
                    <p className="text-[10px] font-semibold text-slate-500 tabular-nums">
                      {teamACode} {tm.teamCounts[teamACode] || 0} - {tm.teamCounts[teamBCode] || 0} {teamBCode} • {tm.credits} Cr
                    </p>
                  </div>
                </div>
                <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${riskBadge(tm.risk)}`}>
                  {tm.risk}
                </span>
              </div>

              {/* C & VC Row */}
              <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-50 p-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-400 text-[9px] font-black text-slate-950">
                    C
                  </span>
                  <span className="truncate text-[11px] font-extrabold text-slate-900">
                    {pickText(tm.captain.name, lang)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-300 text-[9px] font-black text-slate-900">
                    VC
                  </span>
                  <span className="truncate text-[11px] font-bold text-slate-700">
                    {pickText(tm.viceCaptain.name, lang)}
                  </span>
                </div>
              </div>

              {/* Role Breakdown & Exp Pts */}
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 tabular-nums">
                <span>
                  {tm.roleCounts.WK} WK • {tm.roleCounts.BAT} BAT • {tm.roleCounts.AR} AR • {tm.roleCounts.BOWL} BOWL
                </span>
                <span className="text-[#00875a]">{tm.expectedPts} pts</span>
              </div>

              {/* Compact Player Chips */}
              <div className="flex flex-wrap gap-1">
                {tm.players.map((p) => (
                  <span
                    key={p.id}
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                      p.teamCode === teamACode
                        ? 'bg-blue-50 text-blue-900'
                        : 'bg-amber-50 text-amber-900'
                    }`}
                  >
                    {pickText(p.name, lang)}
                  </span>
                ))}
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2 border-t border-slate-100 pt-2">
                <button
                  onClick={() => setPreviewTeam(tm)}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#00875a] px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-[#006644]"
                >
                  <Eye className="h-3.5 w-3.5" />
                  {t.previewPitch}
                </button>
                <button
                  onClick={() => handleCopy(tm, copyKey)}
                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 transition hover:bg-slate-200"
                >
                  {copiedId === copyKey ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      {t.copied}
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      {t.copyTeam}
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Pitch Preview Modal */}
      {previewTeam && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-xs"
          onClick={() => setPreviewTeam(null)}
        >
          <div
            className="relative max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setPreviewTeam(null)}
              className="absolute top-2 right-2 z-20 inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-slate-900 shadow-md hover:bg-white"
              aria-label={t.closePreview}
            >
              <X className="h-4 w-4" />
            </button>
            <PitchView
              team={previewTeam}
              lang={lang}
              teamACode={teamACode}
              teamBCode={teamBCode}
              title={`GL #${previewTeam.teamNo} • ${pickText(previewTeam.strategyLabel, lang)}`}
            />
          </div>
        </div>
      )}
    </div>
  );
}
