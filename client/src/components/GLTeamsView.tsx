import { useMemo, useState } from 'react';
import { Check, CheckCircle2, Copy, Crown, Download, Eye, Sparkles, X } from 'lucide-react';
import { pickText, ui } from '../i18n/translations';
import { FantasyTeam, Lang } from '../types/fantasy';
import { formatShortName } from '../utils/playerName';
import { CricketAvatar } from './CricketAvatar';
import { PitchView } from './PitchView';

interface GLTeamsViewProps {
  teams: FantasyTeam[];
  lang: Lang;
  teamACode: string;
  teamBCode: string;
  lineupStatus?: 'confirmed' | 'probable';
  excludedNonPlayingCount?: number;
  onGenerate: () => void;
  isGenerating: boolean;
}

const riskLabel = (risk: string | undefined, lang: Lang) => {
  if (risk === 'Low') return lang === 'bn' ? 'কম রিস্ক' : 'Low Risk';
  if (risk === 'High') return lang === 'bn' ? 'বেশি রিস্ক' : 'High Risk';
  return lang === 'bn' ? 'মাঝারি' : 'Medium';
};

const riskBadge = (risk?: string) => {
  if (risk === 'Low') return 'bg-emerald-100 text-emerald-800';
  if (risk === 'High') return 'bg-rose-100 text-rose-800';
  return 'bg-amber-100 text-amber-800';
};

const contestBadge = (contest?: string) => {
  if (contest === 'H2H') return 'bg-blue-600 text-white';
  if (contest === 'SL') return 'bg-purple-600 text-white';
  return 'bg-slate-900 text-emerald-300';
};

export function GLTeamsView({
  teams,
  lang,
  teamACode,
  teamBCode,
  lineupStatus = 'probable',
  excludedNonPlayingCount = 0,
  onGenerate,
  isGenerating,
}: GLTeamsViewProps) {
  const t = ui[lang];
  const [contestFilter, setContestFilter] = useState<'ALL' | 'H2H' | 'SL' | 'GL'>('ALL');
  const [previewTeam, setPreviewTeam] = useState<FantasyTeam | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const counts = useMemo(
    () => ({
      ALL: teams.length,
      H2H: teams.filter((x) => x.contest === 'H2H').length,
      SL: teams.filter((x) => x.contest === 'SL').length,
      GL: teams.filter((x) => (x.contest || 'GL') === 'GL').length,
    }),
    [teams]
  );

  const filtered = useMemo(() => {
    const list =
      contestFilter === 'ALL'
        ? teams
        : teams.filter((tm) => (tm.contest || 'GL') === contestFilter);
    // Float ★ BEST teams right to the top of every view!
    return [...list].sort((a, b) => (b.isBest ? 1 : 0) - (a.isBest ? 1 : 0));
  }, [teams, contestFilter]);

  const formatTeamText = (tm: FantasyTeam) => {
    const cLabel = tm.contest || 'GL';
    const bestTag = tm.isBest ? ` [★ BEST ${cLabel}]` : '';
    const lineupTag = lineupStatus === 'confirmed' ? 'POST-LINEUP' : 'PRE-TOSS';
    const lines = [
      `${cLabel} Team #${tm.contestNo || tm.teamNo}${bestTag} (${lineupTag}) — ${pickText(tm.strategyLabel, lang)} (${tm.teamSplit}) | ${tm.credits} Cr | Exp: ${tm.expectedPts} pts`,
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
      // ignore
    }
  };

  const handleExportAll = () => {
    const text = teams.map((tm) => formatTeamText(tm)).join('\n\n────────────────────────\n\n');
    try {
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${teamACode}_vs_${teamBCode}_2H2H_2SL_20GL.txt`;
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
        <div className="space-y-1">
          <p className="text-base font-black text-slate-900">
            {lang === 'bn'
              ? '২টি H2H + ২টি Small League + ২০টি Grand League টিম'
              : '2 H2H + 2 Small League + 20 Grand League Teams'}
          </p>
          <p className="max-w-md text-xs font-medium text-slate-500">
            {lang === 'bn'
              ? 'প্রতিটি ক্যাটাগরির সেরা টিম ★ BEST ব্যাজ দিয়ে মার্ক করা থাকবে। লাইনআপ আউট হলে না খেলা প্লেয়াররা অটো বাদ যাবে।'
              : 'The #1 best team in each category is highlighted with ★ BEST. Non-playing players are auto-excluded after lineup.'}
          </p>
        </div>
        <button
          onClick={onGenerate}
          disabled={isGenerating}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#00875a] to-emerald-500 px-6 py-3 text-sm font-extrabold text-white shadow-md transition hover:opacity-95 disabled:opacity-60"
        >
          <Sparkles className={`h-4 w-4 ${isGenerating ? 'animate-spin' : ''}`} />
          {isGenerating
            ? t.generatingGl
            : lang === 'bn'
              ? '২৪টি টিম বানান (২ H2H + ২ SL + ২০ GL)'
              : 'Generate 24 Teams (2 H2H + 2 SL + 20 GL)'}
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Clear Post-Lineup / Pre-Toss Status Banner right above teams */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs font-extrabold ${
          lineupStatus === 'confirmed'
            ? 'border-emerald-400 bg-emerald-600 text-white'
            : 'border-amber-300 bg-amber-50 text-amber-950'
        }`}
      >
        <span className="inline-flex items-center gap-1.5">
          {lineupStatus === 'confirmed' ? (
            <>
              <CheckCircle2 className="h-4 w-4" />
              {lang === 'bn'
                ? `এই টিমগুলো লাইনআপ আউটের পরের ডেটা থেকে তৈরি (${excludedNonPlayingCount} জন না খেলা প্লেয়ার বাদ দেওয়া হয়েছে)`
                : `Post-Lineup Teams — Playing XI Confirmed (${excludedNonPlayingCount} non-playing excluded)`}
            </>
          ) : (
            <>
              ⏳{' '}
              {lang === 'bn'
                ? 'প্রি-টস (আগের/সম্ভাব্য টিম) — লাইনআপ আউট হলে আবার Check Lineup করুন'
                : 'Pre-Toss (Probable XI Teams) — Re-check Lineup after toss'}
            </>
          )}
        </span>
      </div>

      {/* Contest Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'ALL', label: lang === 'bn' ? `সব (${counts.ALL})` : `All (${counts.ALL})` },
              { id: 'H2H', label: `H2H (${counts.H2H})` },
              { id: 'SL', label: lang === 'bn' ? `স্মল লিগ (${counts.SL})` : `Small League (${counts.SL})` },
              { id: 'GL', label: lang === 'bn' ? `গ্র্যান্ড লিগ (${counts.GL})` : `Grand League (${counts.GL})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setContestFilter(tab.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${
                contestFilter === tab.id
                  ? tab.id === 'H2H'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : tab.id === 'SL'
                      ? 'bg-purple-600 text-white shadow-sm'
                      : 'bg-[#00875a] text-white shadow-sm'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.label}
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
            {lang === 'bn' ? 'নতুন কম্বো' : 'Re-Roll'}
          </button>
          <button
            onClick={handleExportAll}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            {lang === 'bn' ? 'সব ২৪টি এক্সপোর্ট' : 'Export All 24'}
          </button>
        </div>
      </div>

      {/* Teams Grid */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((tm) => {
          const copyKey = `t-${tm.contest}-${tm.contestNo || tm.teamNo}`;
          const cLabel = tm.contest || 'GL';
          return (
            <div
              key={tm.signature || tm.teamNo}
              className={`relative flex flex-col justify-between gap-2.5 overflow-hidden rounded-xl border bg-white p-3.5 transition hover:shadow-md ${
                tm.isBest
                  ? 'border-amber-400 ring-2 ring-amber-300/70 shadow-md bg-gradient-to-b from-amber-50/50 to-white'
                  : 'border-slate-200/90 shadow-xs hover:border-[#00875a]'
              }`}
            >
              {/* ★ BEST Highlight Ribbon */}
              {tm.isBest && (
                <div className="flex items-center justify-between rounded-lg bg-gradient-to-r from-amber-400 to-yellow-300 px-2.5 py-1 text-[10px] font-black text-slate-950 shadow-xs">
                  <span className="inline-flex items-center gap-1">
                    <Crown className="h-3.5 w-3.5" />
                    {lang === 'bn' ? `সেরা ${cLabel} টিম` : `BEST ${cLabel} TEAM`}
                  </span>
                  <span className="rounded bg-slate-950/10 px-1.5 py-0.5 text-[9px]">
                    {lineupStatus === 'confirmed'
                      ? lang === 'bn' ? 'পোস্ট-লাইনআপ' : 'POST-LINEUP'
                      : lang === 'bn' ? 'প্রি-টস' : 'PRE-TOSS'}
                  </span>
                </div>
              )}

              {/* Header */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`flex h-7 min-w-11 items-center justify-center rounded-lg px-1.5 text-[10px] font-black tabular-nums ${contestBadge(
                      cLabel
                    )}`}
                  >
                    {cLabel} {tm.contestNo || tm.teamNo}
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
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold ${riskBadge(tm.risk)}`}>
                  {riskLabel(tm.risk, lang)}
                </span>
              </div>

              {/* C & VC Row with Cartoon Avatars */}
              <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-50 p-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <div className="relative">
                    <CricketAvatar
                      playerId={tm.captain.id}
                      teamColor={tm.captain.teamColor}
                      teamAccent={tm.captain.teamAccent}
                      role={tm.captain.role}
                      size="sm"
                      ringClass="ring-amber-400"
                    />
                    <span className="absolute -right-1 -bottom-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-[8px] font-black text-slate-950 ring-1 ring-white">
                      C
                    </span>
                  </div>
                  <span
                    className="truncate text-[11px] font-extrabold text-slate-900"
                    title={pickText(tm.captain.name, lang)}
                  >
                    {formatShortName(pickText(tm.captain.name, lang))}
                  </span>
                </div>
                <div className="flex min-w-0 items-center gap-1.5">
                  <div className="relative">
                    <CricketAvatar
                      playerId={tm.viceCaptain.id}
                      teamColor={tm.viceCaptain.teamColor}
                      teamAccent={tm.viceCaptain.teamAccent}
                      role={tm.viceCaptain.role}
                      size="sm"
                      ringClass="ring-slate-300"
                    />
                    <span className="absolute -right-1 -bottom-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-slate-200 text-[7px] font-black text-slate-900 ring-1 ring-white">
                      VC
                    </span>
                  </div>
                  <span
                    className="truncate text-[11px] font-bold text-slate-700"
                    title={pickText(tm.viceCaptain.name, lang)}
                  >
                    {formatShortName(pickText(tm.viceCaptain.name, lang))}
                  </span>
                </div>
              </div>

              {/* Role Breakdown & Exp Pts */}
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 tabular-nums">
                <span>
                  {tm.roleCounts.WK} WK • {tm.roleCounts.BAT} BAT • {tm.roleCounts.AR} AR • {tm.roleCounts.BOWL} BOWL
                </span>
                <span className="text-[#00875a]">
                  {tm.expectedPts} {lang === 'bn' ? 'পয়েন্ট' : 'pts'}
                </span>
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
              lineupStatus={lineupStatus}
              title={`${previewTeam.contest || 'GL'} #${previewTeam.contestNo || previewTeam.teamNo}${previewTeam.isBest ? ' ★ BEST' : ''}`}
            />
          </div>
        </div>
      )}
    </div>
  );
}
