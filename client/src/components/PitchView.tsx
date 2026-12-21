import { useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { pickText, ui } from '../i18n/translations';
import { AnalyzedPlayer, FantasyTeam, Lang, PlayerRole } from '../types/fantasy';
import { formatUniqueShortName } from '../utils/playerName';
import { CricketAvatar } from './CricketAvatar';

interface PitchViewProps {
  team: FantasyTeam;
  lang: Lang;
  teamACode: string;
  teamBCode: string;
  title?: string;
  lineupStatus?: 'confirmed' | 'probable';
  onClose?: () => void;
}

const ROLE_ORDER: Array<{ key: PlayerRole; label: { en: string; bn: string } }> = [
  { key: 'WK', label: { en: 'WICKET-KEEPERS', bn: 'উইকেট-কিপার' } },
  { key: 'BAT', label: { en: 'BATTERS', bn: 'ব্যাটার' } },
  { key: 'AR', label: { en: 'ALL-ROUNDERS', bn: 'অলরাউন্ডার' } },
  { key: 'BOWL', label: { en: 'BOWLERS', bn: 'বোলার' } },
];

function PlayerChip({
  player,
  allNames,
  isC,
  isVC,
  isTeamA,
  lang,
  onInspect,
}: {
  player: AnalyzedPlayer;
  allNames: string[];
  isC: boolean;
  isVC: boolean;
  isTeamA: boolean;
  lang: Lang;
  onInspect: (p: AnalyzedPlayer) => void;
}) {
  const fullName = pickText(player.name, lang);
  const shortName = formatUniqueShortName(fullName, allNames);

  return (
    <button
      type="button"
      onClick={() => onInspect(player)}
      title={fullName}
      className="relative flex w-[80px] flex-col items-center text-center transition hover:scale-105 focus:outline-none sm:w-[98px]"
    >
      {isC && (
        <span className="absolute -top-1 left-1/2 z-10 -translate-x-1/2 translate-x-4 rounded-full bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950 shadow-md ring-2 ring-white sm:text-[10px]">
          C
        </span>
      )}
      {isVC && (
        <span className="absolute -top-1 left-1/2 z-10 -translate-x-1/2 translate-x-4 rounded-full bg-slate-200 px-1.5 py-0.5 text-[9px] font-black text-slate-900 shadow-md ring-2 ring-white sm:text-[10px]">
          VC
        </span>
      )}

      {/* Cartoon Cricket Avatar (unique jersey & cap/helmet per team & role!) */}
      <CricketAvatar
        playerId={player.id}
        teamColor={player.teamColor}
        teamAccent={player.teamAccent}
        role={player.role}
        size="lg"
        ringClass={isC ? 'ring-amber-300' : isVC ? 'ring-slate-200' : 'ring-white/90'}
      />

      {/* Short Name Pill (e.g., "P Sarkar") */}
      <div
        className={`mt-1 w-full truncate rounded px-1 py-0.5 text-[10px] font-extrabold shadow-sm sm:text-[11px] ${
          isTeamA ? 'bg-white text-slate-900' : 'bg-slate-900 text-white'
        }`}
      >
        {shortName}
      </div>

      {/* Credits & Team */}
      <span className="mt-0.5 text-[9px] font-bold text-emerald-50/95 drop-shadow sm:text-[10px]">
        {player.credits} Cr • {player.teamCode}
      </span>
    </button>
  );
}

export function PitchView({
  team,
  lang,
  teamACode,
  teamBCode,
  title,
  lineupStatus = 'probable',
  onClose,
}: PitchViewProps) {
  const t = ui[lang];
  const [selectedPlayer, setSelectedPlayer] = useState<AnalyzedPlayer | null>(null);
  const allNames = team.players.map((p) => pickText(p.name, lang));

  return (
    <div className="overflow-hidden rounded-2xl border border-emerald-900/20 bg-white shadow-md">
      {/* Top Team Summary Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900 px-4 py-2.5 text-white">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-xs font-bold text-emerald-300">
            {title || t.tabPitch}
          </span>
          {lineupStatus === 'confirmed' ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-black text-white">
              <CheckCircle2 className="h-3 w-3" />
              {lang === 'bn' ? 'পোস্ট-লাইনআপ' : 'POST-LINEUP'}
            </span>
          ) : (
            <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
              {lang === 'bn' ? 'প্রি-টস' : 'PRE-TOSS'}
            </span>
          )}
          <span className="text-xs font-semibold text-slate-300 tabular-nums">
            {teamACode} {team.teamCounts[teamACode] || 0} : {team.teamCounts[teamBCode] || 0} {teamBCode}
          </span>
        </div>

        <div className="flex items-center gap-2.5 text-xs font-bold tabular-nums">
          <span className="text-slate-300">
            {t.creditsUsed}: <span className="text-white">{team.credits}/100</span>
          </span>
          <span className="rounded-full bg-amber-400/20 px-2.5 py-0.5 text-amber-300">
            {t.expectedPts}: {team.expectedPts}
          </span>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="ml-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/30"
              aria-label={t.closePreview}
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Green Cricket Ground */}
      <div className="cricket-ground relative min-h-[470px] px-2 py-5 sm:min-h-[530px] sm:px-6 sm:py-6">
        <div
          className="pointer-events-none absolute top-1/2 left-1/2 h-[68%] w-[82%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border-2 border-dashed border-white/25"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute top-1/2 left-1/2 h-28 w-11 -translate-x-1/2 -translate-y-1/2 rounded-sm border border-amber-200/40 bg-[#d8c18b]/30"
          aria-hidden="true"
        />

        <div className="relative z-10 flex h-full flex-col justify-between gap-5 sm:gap-7">
          {ROLE_ORDER.map(({ key, label }) => {
            const list = team.players.filter((p) => p.role === key);
            if (!list.length) return null;
            return (
              <div key={key} className="flex flex-col items-center gap-2">
                <span className="rounded-full bg-black/25 px-3 py-0.5 text-[9px] font-extrabold tracking-widest text-emerald-100 backdrop-blur-xs sm:text-[10px]">
                  {label[lang]} ({list.length})
                </span>
                <div className="flex flex-wrap items-start justify-center gap-2 sm:gap-4">
                  {list.map((p) => (
                    <PlayerChip
                      key={p.id}
                      player={p}
                      allNames={allNames}
                      isC={team.captain?.id === p.id}
                      isVC={team.viceCaptain?.id === p.id}
                      isTeamA={p.teamCode === teamACode}
                      lang={lang}
                      onInspect={setSelectedPlayer}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Tap Player Detail Popup (Shows FULL Name & Stats on click/tap!) */}
        {selectedPlayer && (
          <div
            className="absolute inset-x-3 bottom-3 z-30 flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-white/97 p-3 text-slate-900 shadow-xl backdrop-blur-sm sm:inset-x-6"
            role="dialog"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <CricketAvatar
                playerId={selectedPlayer.id}
                teamColor={selectedPlayer.teamColor}
                teamAccent={selectedPlayer.teamAccent}
                role={selectedPlayer.role}
                size="md"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-black text-slate-900">
                  {pickText(selectedPlayer.name, lang)}
                  {team.captain?.id === selectedPlayer.id && (
                    <span className="ml-1.5 rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950">
                      C (2x)
                    </span>
                  )}
                  {team.viceCaptain?.id === selectedPlayer.id && (
                    <span className="ml-1.5 rounded bg-slate-200 px-1.5 py-0.5 text-[9px] font-black text-slate-900">
                      VC (1.5x)
                    </span>
                  )}
                </p>
                <p className="truncate text-[11px] font-semibold text-slate-600">
                  {selectedPlayer.teamCode} • {selectedPlayer.role} • {selectedPlayer.style} • {selectedPlayer.credits} Cr • AI {selectedPlayer.aiScore}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedPlayer(null)}
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"
              aria-label={t.closePreview}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Role Counts Footer */}
      <div className="flex flex-wrap items-center justify-center gap-3 border-t border-slate-100 bg-slate-50 px-4 py-2 text-[11px] font-bold text-slate-700 tabular-nums sm:text-xs">
        <span>WK: {team.roleCounts.WK}</span>
        <span className="text-slate-300">•</span>
        <span>BAT: {team.roleCounts.BAT}</span>
        <span className="text-slate-300">•</span>
        <span>AR: {team.roleCounts.AR}</span>
        <span className="text-slate-300">•</span>
        <span>BOWL: {team.roleCounts.BOWL}</span>
      </div>
    </div>
  );
}
