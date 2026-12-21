import { pickText, ui } from '../i18n/translations';
import { AnalyzedPlayer, FantasyTeam, Lang, PlayerRole } from '../types/fantasy';

interface PitchViewProps {
  team: FantasyTeam;
  lang: Lang;
  teamACode: string;
  teamBCode: string;
  title?: string;
}

const ROLE_ORDER: Array<{ key: PlayerRole; label: { en: string; bn: string } }> = [
  { key: 'WK', label: { en: 'WICKET-KEEPERS', bn: 'উইকেট-কিপার' } },
  { key: 'BAT', label: { en: 'BATTERS', bn: 'ব্যাটার' } },
  { key: 'AR', label: { en: 'ALL-ROUNDERS', bn: 'অলরাউন্ডার' } },
  { key: 'BOWL', label: { en: 'BOWLERS', bn: 'বোলার' } },
];

const getInitials = (name: string) => {
  const parts = name.replace(/\./g, '').trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
};

function PlayerChip({
  player,
  isC,
  isVC,
  isTeamA,
  lang,
}: {
  player: AnalyzedPlayer;
  isC: boolean;
  isVC: boolean;
  isTeamA: boolean;
  lang: Lang;
}) {
  const displayName = pickText(player.name, lang);
  const shortName =
    displayName.length > 13 ? displayName.slice(0, 12) + '…' : displayName;

  return (
    <div className="relative flex w-[76px] flex-col items-center text-center sm:w-[96px]">
      {/* C / VC Badge */}
      {isC && (
        <span className="absolute -top-1.5 left-1/2 z-10 -translate-x-1/2 translate-x-3 rounded-full bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950 shadow-md ring-2 ring-white sm:text-[10px]">
          C
        </span>
      )}
      {isVC && (
        <span className="absolute -top-1.5 left-1/2 z-10 -translate-x-1/2 translate-x-3 rounded-full bg-slate-200 px-1.5 py-0.5 text-[9px] font-black text-slate-900 shadow-md ring-2 ring-white sm:text-[10px]">
          VC
        </span>
      )}

      {/* Avatar Circle */}
      <div
        className={`flex h-11 w-11 items-center justify-center rounded-full text-xs font-black text-white shadow-lg ring-2 transition hover:scale-105 sm:h-12 sm:w-12 sm:text-sm ${
          isC
            ? 'ring-amber-300'
            : isVC
              ? 'ring-slate-200'
              : 'ring-white/90'
        }`}
        style={{
          background: `linear-gradient(135deg, ${player.teamColor} 0%, ${player.teamColor}cc 100%)`,
        }}
      >
        {getInitials(player.name.en)}
      </div>

      {/* Name Pill */}
      <div
        className={`mt-1 w-full truncate rounded px-1 py-0.5 text-[10px] font-extrabold shadow-sm sm:text-[11px] ${
          isTeamA
            ? 'bg-white text-slate-900'
            : 'bg-slate-900 text-white'
        }`}
        title={displayName}
      >
        {shortName}
      </div>

      {/* Credits & Avg Pts */}
      <span className="mt-0.5 text-[9px] font-bold text-emerald-50/95 drop-shadow sm:text-[10px]">
        {player.credits} Cr • {player.teamCode}
      </span>
    </div>
  );
}

export function PitchView({ team, lang, teamACode, teamBCode, title }: PitchViewProps) {
  const t = ui[lang];

  return (
    <div className="overflow-hidden rounded-2xl border border-emerald-900/20 bg-white shadow-md">
      {/* Top Team Summary Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900 px-4 py-2.5 text-white">
        <div className="flex items-center gap-2">
          <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-xs font-bold text-emerald-300">
            {title || t.tabPitch}
          </span>
          <span className="text-xs font-semibold text-slate-300 tabular-nums">
            {teamACode} {team.teamCounts[teamACode] || 0} : {team.teamCounts[teamBCode] || 0} {teamBCode}
          </span>
        </div>

        <div className="flex items-center gap-3 text-xs font-bold tabular-nums">
          <span className="text-slate-300">
            {t.creditsUsed}: <span className="text-white">{team.credits}/100</span>
          </span>
          <span className="rounded-full bg-amber-400/20 px-2.5 py-0.5 text-amber-300">
            {t.expectedPts}: {team.expectedPts}
          </span>
        </div>
      </div>

      {/* Green Cricket Ground */}
      <div className="cricket-ground relative min-h-[460px] px-2 py-5 sm:min-h-[520px] sm:px-6 sm:py-6">
        {/* Inner 30-yard dashed circle */}
        <div
          className="pointer-events-none absolute top-1/2 left-1/2 h-[68%] w-[82%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border-2 border-dashed border-white/25"
          aria-hidden="true"
        />
        {/* Center pitch strip */}
        <div
          className="pointer-events-none absolute top-1/2 left-1/2 h-28 w-11 -translate-x-1/2 -translate-y-1/2 rounded-sm border border-amber-200/40 bg-[#d8c18b]/30"
          aria-hidden="true"
        />

        {/* Player Rows */}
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
                      isC={team.captain?.id === p.id}
                      isVC={team.viceCaptain?.id === p.id}
                      isTeamA={p.teamCode === teamACode}
                      lang={lang}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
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
