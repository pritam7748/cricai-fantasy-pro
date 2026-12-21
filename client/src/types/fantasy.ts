export type Lang = 'en' | 'bn';

export type PlayerRole = 'WK' | 'BAT' | 'AR' | 'BOWL';

export interface LocalizedText {
  en: string;
  bn: string;
}

export interface TeamBadge {
  code: string;
  name: LocalizedText;
  color: string;
  accent: string;
}

export interface UpcomingMatch {
  id: string;
  externalId?: string;
  provider?: 'sportmonks' | 'cricketdata' | 'rapidapi' | string;
  seasonId?: number | null;
  localTeamId?: number | null;
  visitorTeamId?: number | null;
  league?: 'INTL' | 'IPL' | 'BBL' | 'ILT20' | 'PSL' | 'SA20' | 'LEAGUE' | string;
  teamACode: string;
  teamBCode: string;
  teamA: TeamBadge;
  teamB: TeamBadge;
  format: string;
  matchLabel: LocalizedText;
  venue: LocalizedText;
  pitchType: 'batting' | 'spin' | 'pace' | 'balanced';
  parScore: string;
  startTime?: string;
  lineupStatus?: 'confirmed' | 'probable';
  seriesSquadVerified?: boolean;
  seriesSquadLabel?: LocalizedText | null;
  tossInfo?: LocalizedText | null;
  sourceType: 'api-sportmonks' | 'api-cricketdata' | 'api-rapidapi' | 'live-web' | 'curated' | string;
  sourceName: string;
  headline: string;
  headlineUrl: string;
  pubDate: string;
  relatedNews: Array<{ title: string; url: string; source: string }>;
}

export interface ScanSource {
  name: string;
  ok: boolean;
  count: number;
  error?: string | null;
  note?: string;
}

export interface ProviderHealth {
  id: string;
  name: string;
  hits: number;
  ok: boolean | null;
  lastError: string | null;
  lastMs: number | null;
  lastInfo: string | null;
}

export interface ScanResponse {
  scannedAt: string;
  durationMs: number;
  fromCache?: boolean;
  sourcesChecked: ScanSource[];
  totalHeadlinesScanned: number;
  liveWebMatchesCount: number;
  liveApiMatchesCount?: number;
  matches: UpcomingMatch[];
  providers?: ProviderHealth[];
}

export interface PlayerSignal {
  type: 'hot' | 'injury';
  headline: string;
  source: string;
  delta: number;
}

export interface AnalyzedPlayer {
  id: string;
  name: LocalizedText;
  surname: string;
  role: PlayerRole;
  credits: number;
  style: string;
  batPos: number;
  overs: number;
  ownership: number;
  last5: Array<{ desc: string; pts: number }>;
  teamCode: string;
  teamName: LocalizedText;
  teamColor: string;
  teamAccent: string;
  avgPts: number;
  ceiling: number;
  formScore: number;
  consistencyScore: number;
  venueFit: number;
  aiScore: number;
  captainScore: number;
  riskTag: string;
  sampleSize?: number;
  sampleConfidence?: 'high' | 'medium' | 'low';
  signal: PlayerSignal | null;
  reason: LocalizedText;
  realMatchesCount?: number;
  inPlayingXI?: boolean;
  inLastMatchXI?: boolean;
  isCaptainXI?: boolean;
  isWicketkeeperXI?: boolean;
  hasRealStats?: boolean;
  _team?: TeamBadge;
}

export interface LastMatchMetaItem {
  fixtureId: number;
  matchLabel: string;
  format: string;
  date: string;
  xiCount: number;
}

export interface FantasyTeam {
  teamNo?: number;
  contest?: 'H2H' | 'SL' | 'GL';
  contestNo?: number;
  isBest?: boolean;
  signature?: string;
  strategyId?: string;
  strategyLabel?: LocalizedText;
  risk?: string;
  players: AnalyzedPlayer[];
  captain: AnalyzedPlayer;
  viceCaptain: AnalyzedPlayer;
  credits: number;
  expectedPts: number;
  roleCounts: Record<PlayerRole, number>;
  teamCounts: Record<string, number>;
  teamSplit?: string;
  captainReason?: LocalizedText;
  vcReason?: LocalizedText;
}

export interface AnalysisResponse {
  dataSource?: 'sportmonks-live' | 'curated-db' | string;
  realStatsPlayers?: number;
  lineupStatus?: 'confirmed' | 'probable';
  seriesSquadVerified?: boolean;
  seriesSquadLabel?: LocalizedText | null;
  tossInfo?: LocalizedText | null;
  startTime?: string | null;
  excludedNonPlayingCount?: number;
  excludedNonPlayingPlayers?: Array<{ id: string; name: string; teamCode: string; role: string }>;
  lastMatchMeta?: {
    teamA: LastMatchMetaItem | null;
    teamB: LastMatchMetaItem | null;
  } | null;
  matchMeta: {
    teamA: TeamBadge;
    teamB: TeamBadge;
    format: string;
    pitchType: string;
    pitchSource: string;
    pitchInfo: {
      label: LocalizedText;
      note: LocalizedText;
    };
  };
  webIntel: {
    headlines: Array<{ title: string; titleBn?: string; url: string; source: string; pubDate?: string }>;
    alertsCount: number;
    playerAlerts: Array<{
      playerId: string;
      playerName: LocalizedText;
      type: 'hot' | 'injury';
      headline: string;
      headlineBn?: string;
      source: string;
    }>;
  };
  players: AnalyzedPlayer[];
  fullSquad?: AnalyzedPlayer[];
  bestTeam: FantasyTeam;
  analyzedAt: string;
}
