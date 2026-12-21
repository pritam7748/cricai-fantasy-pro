import { PlayerRole } from '../types/fantasy';

interface CricketAvatarProps {
  playerId: string;
  teamColor: string;
  teamAccent?: string;
  role: PlayerRole;
  size?: 'sm' | 'md' | 'lg';
  ringClass?: string;
}

const SKIN_TONES = ['#f2c9a0', '#e0ac69', '#c68642', '#a86b3a', '#f1c27d', '#8d5524'];
const HAIR_COLORS = ['#1e1b18', '#2c221e', '#3b2f2f', '#111827', '#4a3728'];

const hashId = (str: string) => {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
};

/**
 * Unique inline SVG cartoon cricket player avatar per player & team.
 * Replaces plain 2-letter initials with team-colored jersey + cap/helmet!
 */
export function CricketAvatar({
  playerId,
  teamColor,
  teamAccent = '#facc15',
  role,
  size = 'md',
  ringClass = 'ring-white/90',
}: CricketAvatarProps) {
  const h = hashId(playerId);
  const skin = SKIN_TONES[h % SKIN_TONES.length];
  const hair = HAIR_COLORS[(h >> 3) % HAIR_COLORS.length];
  const hasBeard = (h >> 5) % 3 === 0;
  const hasSunglasses = role === 'BAT' && (h >> 7) % 4 === 0;
  const hasHelmet = role === 'WK';
  const showCap = !hasHelmet;
  const capStyle = (h >> 4) % 2;

  const dims =
    size === 'sm' ? 'h-9 w-9' : size === 'lg' ? 'h-12 w-12 sm:h-13 sm:w-13' : 'h-10 w-10 sm:h-11 sm:w-11';

  return (
    <div
      className={`${dims} relative shrink-0 overflow-hidden rounded-full bg-gradient-to-b from-sky-100 to-emerald-50 shadow-md ring-2 ${ringClass}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" className="h-full w-full">
        {/* Soft team-tinted aura backdrop */}
        <circle cx="32" cy="32" r="32" fill={teamColor} fillOpacity="0.16" />

        {/* Jersey shoulders */}
        <path
          d="M10 64 C11 49, 20 44, 32 44 C44 44, 53 49, 54 64 Z"
          fill={teamColor}
        />
        {/* Jersey accent stripes (distinct per role!) */}
        <path
          d={role === 'AR' ? 'M21 46 L25 64 L29 64 L26 45 Z' : 'M26 44 L32 54 L38 44 Z'}
          fill={teamAccent}
          opacity="0.92"
        />
        {role === 'BOWL' && (
          <path d="M40 46 L46 64 L49 64 L44 48 Z" fill={teamAccent} opacity="0.8" />
        )}
        {/* Collar */}
        <path d="M25 44 L32 50 L39 44" fill="none" stroke="#ffffff" strokeWidth="1.8" strokeLinejoin="round" />

        {/* Neck */}
        <rect x="27.5" y="38" width="9" height="8" rx="3" fill={skin} />

        {/* Ears */}
        <circle cx="19.5" cy="30" r="3.4" fill={skin} />
        <circle cx="44.5" cy="30" r="3.4" fill={skin} />

        {/* Head */}
        <ellipse cx="32" cy="29" rx="12.5" ry="13.5" fill={skin} />

        {/* Hair sides */}
        <path
          d="M19.5 27 C19.5 18, 25 14, 32 14 C39 14, 44.5 18, 44.5 27 C42 23, 38 22, 32 22 C26 22, 22 23, 19.5 27 Z"
          fill={hair}
        />

        {/* Eyes or Sport Sunglasses */}
        {hasSunglasses ? (
          <g>
            <rect x="22" y="25.5" width="8.8" height="4.8" rx="2" fill="#0f172a" />
            <rect x="33.2" y="25.5" width="8.8" height="4.8" rx="2" fill="#0f172a" />
            <line x1="30.8" y1="27.5" x2="33.2" y2="27.5" stroke="#0f172a" strokeWidth="1.6" />
            <line x1="23.5" y1="27" x2="27" y2="27" stroke="#38bdf8" strokeWidth="0.9" opacity="0.8" />
          </g>
        ) : (
          <g>
            <circle cx="27" cy="28.5" r="1.8" fill="#1e293b" />
            <circle cx="37" cy="28.5" r="1.8" fill="#1e293b" />
            <circle cx="27.6" cy="27.9" r="0.6" fill="#ffffff" />
            <circle cx="37.6" cy="27.9" r="0.6" fill="#ffffff" />
            {/* Eyebrows */}
            <path d="M24 25 Q27 24 30 25" stroke={hair} strokeWidth="1.5" strokeLinecap="round" fill="none" />
            <path d="M34 25 Q37 24 40 25" stroke={hair} strokeWidth="1.5" strokeLinecap="round" fill="none" />
          </g>
        )}

        {/* Beard (varied per player) */}
        {hasBeard && (
          <path
            d="M22.5 34 C24 41, 40 41, 41.5 34 C38 36.5, 26 36.5, 22.5 34 Z"
            fill={hair}
            opacity="0.78"
          />
        )}

        {/* Friendly confident smile */}
        <path
          d="M27.5 35.2 Q32 38.6 36.5 35.2"
          fill="none"
          stroke={hasBeard ? '#ffffff' : '#7c2d12'}
          strokeWidth="1.6"
          strokeLinecap="round"
        />

        {/* Role Headgear */}
        {hasHelmet ? (
          <g>
            {/* Wicketkeeper Helmet */}
            <path
              d="M17.5 27 C17.5 14, 24 9.5, 32 9.5 C40 9.5, 46.5 14, 46.5 27 L42 23.5 C36 20.5, 28 20.5, 22 23.5 Z"
              fill={teamColor}
            />
            <path d="M20 21.5 Q32 16 44 21.5" fill="none" stroke={teamAccent} strokeWidth="2.4" />
            {/* Subtle face grille */}
            <path
              d="M22 33 L42 33 M24 37 L40 37 M28 31 L28 39 M36 31 L36 39"
              stroke="#cbd5e1"
              strokeWidth="1.1"
              opacity="0.85"
            />
          </g>
        ) : showCap ? (
          <g>
            {/* Cricket Cap */}
            <path
              d="M18.5 22.5 C19 13.5, 25 10.5, 32 10.5 C39 10.5, 45 13.5, 45.5 22.5 Z"
              fill={teamColor}
            />
            {/* Cap brim */}
            <path
              d={
                capStyle === 0
                  ? 'M18 22.5 Q32 19 46 22.5 Q32 25 18 22.5 Z'
                  : 'M20 22 Q33 17.5 47 21.5 Q33 24.5 20 22 Z'
              }
              fill={teamAccent}
            />
            {/* Small emblem dot */}
            <circle cx="32" cy="16.5" r="2.2" fill="#ffffff" opacity="0.9" />
          </g>
        ) : null}
      </svg>
    </div>
  );
}
