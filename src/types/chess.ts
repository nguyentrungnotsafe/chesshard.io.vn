export type PieceColor = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type TimeCategory = 'bullet' | 'blitz' | 'rapid' | 'classical' | 'unlimited' | 'custom';
export type GameMode = 'ai' | 'online_ranked' | 'online_casual' | 'local' | 'analysis';
export type GameResult = 'white_win' | 'black_win' | 'draw' | 'aborted' | 'ongoing';

export type TerminationReason =
  | 'checkmate'
  | 'stalemate'
  | 'threefold_repetition'
  | 'fivefold_repetition'
  | 'fifty_move_rule'
  | 'seventy_five_move_rule'
  | 'insufficient_material'
  | 'timeout'
  | 'resignation'
  | 'draw_agreement'
  | 'abandoned';

export type MoveClassification =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder'
  | 'missed_win';

export interface AIDifficulty {
  level: number;
  name: string;
  labelVi: string;
  labelEn: string;
  estimatedLabel: string;
  isExtreme?: boolean;
  skillLevel: number;
  uciLimitStrength: boolean;
  uciElo?: number;
  depth: number;
  moveTimeMs: number;
  multiPv: number;
  errorRate: number;
  maxBlunderCp: number;
}

export interface TimeControl {
  id: string;
  label: string;
  category: TimeCategory;
  initialSeconds: number;
  incrementSeconds: number;
}

export interface EngineScore {
  type: 'cp' | 'mate';
  value: number; // Always normalized to White's perspective (+ favours White, - favours Black)
}

export interface EngineInfo {
  depth: number;
  seldepth?: number;
  nodes?: number;
  nps?: number;
  score: EngineScore;
  pv: string[];
  multiPv?: number;
  bestMove?: string;
}

export interface RecordedMove {
  ply: number;
  san: string;
  uci: string;
  from: string;
  to: string;
  color: PieceColor;
  piece: PieceType;
  captured?: PieceType;
  promotion?: PieceType;
  fenBefore: string;
  fenAfter: string;
  timestampMs: number;
}

export interface AnalyzedMove {
  ply: number;
  moveNumber: number;
  color: PieceColor;
  san: string;
  uci: string;
  from: string;
  to: string;
  fenBefore: string;
  fenAfter: string;
  evalBefore: EngineScore;
  evalAfter: EngineScore;
  bestMoveUci: string;
  bestMoveSan: string;
  pv: string[];
  cpLoss: number;
  winProbBefore: number;
  winProbAfter: number;
  winProbLoss: number;
  classification: MoveClassification;
  openingName?: string;
  openingEco?: string;
  materialDelta: number;
  explanationVi: string;
  coachSource?: 'gemini' | 'rule';
}

export interface GameAnalysisSummary {
  gameId?: string;
  pgn: string;
  whiteAccuracy: number;
  blackAccuracy: number;
  whiteAcpl: number;
  blackAcpl: number;
  whiteCounts: Record<MoveClassification, number>;
  blackCounts: Record<MoveClassification, number>;
  moves: AnalyzedMove[];
  opening?: { eco: string; name: string };
  engineName: string;
  depthUsed: number;
  analyzedAt: number;
  accuracyFormulaNote: string;
}

export interface RatingBucket {
  rating: number;
  highest: number;
  games: number;
  wins: number;
  draws: number;
  losses: number;
}

export interface PublicProfile {
  uid: string;
  username: string;
  displayName: string;
  photoURL: string;
  country: string;
  createdAt: number;
  rating: number;
  highestRating: number;
  bullet: RatingBucket;
  blitz: RatingBucket;
  rapid: RatingBucket;
  totalGames: number;
  rankedGames: number;
  wins: number;
  draws: number;
  losses: number;
  currentStreak: number;
  bestStreak: number;
  strongestAiDefeated: number;
  isPublic: boolean;
}

export interface PrivateUserDoc {
  uid: string;
  email: string;
  username: string;
  normalizedUsername: string;
  displayName: string;
  photoURL: string;
  country: string;
  createdAt: number;
  updatedAt: number;
  emailVerified: boolean;
  isPublic: boolean;
}

export interface SavedGame {
  id: string;
  ownerId: string;
  mode: GameMode;
  ranked: boolean;
  category: TimeCategory;
  timeControlLabel: string;
  initialSeconds: number;
  incrementSeconds: number;
  whiteId: string;
  whiteName: string;
  blackId: string;
  blackName: string;
  userColor: PieceColor;
  aiLevel?: number;
  aiLabel?: string;
  result: GameResult;
  terminationReason: TerminationReason;
  initialFen: string;
  finalFen: string;
  pgn: string;
  moves: RecordedMove[];
  moveCount: number;
  durationSeconds: number;
  ratingBefore?: number;
  ratingAfter?: number;
  ratingChange?: number;
  whiteAccuracy?: number;
  blackAccuracy?: number;
  hasAnalysis: boolean;
  createdAt: number;
  synced?: boolean;
}

export interface OnlineRoom {
  id: string;
  code: string;
  hostId: string;
  hostName: string;
  hostRating: number;
  guestId: string | null;
  guestName: string | null;
  guestRating: number | null;
  whiteId: string;
  blackId: string;
  ranked: boolean;
  category: TimeCategory;
  timeControlId: string;
  timeControlLabel: string;
  initialSeconds: number;
  incrementSeconds: number;
  status: 'waiting' | 'active' | 'finished' | 'aborted';
  fen: string;
  pgn: string;
  moves: string[]; // UCI moves
  sanMoves: string[];
  turn: PieceColor;
  whiteTimeMs: number;
  blackTimeMs: number;
  lastMoveAt: number;
  result: GameResult;
  terminationReason: TerminationReason | null;
  drawOfferBy: PieceColor | null;
  drawDeclinedAt?: number | null;
  drawDeclinedBy?: PieceColor | null;
  createdAt: number;
  updatedAt: number;
}

export interface RoomMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderColor: PieceColor;
  text: string;
  createdAt: number;
}

export interface LeaderboardEntry {
  uid: string;
  username: string;
  displayName: string;
  photoURL: string;
  country: string;
  rating: number;
  rankedGames: number;
  wins: number;
  draws: number;
  losses: number;
  updatedAt: number;
}

export interface MatchmakingEntry {
  uid: string;
  username: string;
  rating: number;
  ranked: boolean;
  category: TimeCategory;
  timeControlId: string;
  timeControlLabel: string;
  initialSeconds: number;
  incrementSeconds: number;
  roomId: string | null;
  status: 'searching' | 'matched';
  createdAt: number;
}

export interface AchievementDef {
  id: string;
  titleVi: string;
  titleEn: string;
  descVi: string;
  descEn: string;
  icon: 'trophy' | 'flame' | 'crown' | 'shield' | 'zap' | 'target' | 'award' | 'star';
  target: number;
  category: 'games' | 'streak' | 'elo' | 'ai' | 'rank';
}

export interface RatingHistoryPoint {
  id: string;
  gameId: string;
  category: TimeCategory;
  rating: number;
  change: number;
  createdAt: number;
}

export type BoardThemeId = 'chesshard' | 'midnight' | 'obsidian' | 'arctic' | 'slate';
export type PieceStyleId = 'neo' | 'classic';
export type LanguageCode = 'vi' | 'en';
export type AnimationSpeed = 'fast' | 'normal' | 'none';

export interface UserSettings {
  theme: 'dark' | 'amoled';
  boardTheme: BoardThemeId;
  pieceStyle: PieceStyleId;
  animationSpeed: AnimationSpeed;
  showCoordinates: boolean;
  showLegalMoves: boolean;
  highlightLastMove: boolean;
  soundEnabled: boolean;
  autoQueen: boolean;
  confirmResign: boolean;
  confirmDraw: boolean;
  premoveEnabled: boolean;
  defaultOrientation: PieceColor;
  language: LanguageCode;
  isPublicProfile: boolean;
}

export type CommunityPostMediaKind = 'image' | 'video_chunk' | 'video_url';

export interface CommunityPostMediaDoc {
  id: string;
  kind: CommunityPostMediaKind;
  order: number;
  mime?: string;
  dataUrl?: string;
  width?: number;
  height?: number;
  videoId?: string;
  chunkIndex?: number;
  totalChunks?: number;
  data?: string;
  url?: string;
  provider?: 'youtube' | 'direct';
}

export interface CommunityPost {
  id: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  authorPhotoURL: string;
  authorCountry: string;
  title: string;
  body: string;
  mediaCount: number;
  imageCount: number;
  videoCount: number;
  hasVideo: boolean;
  sharedPostId?: string;
  sharedPostTitle?: string;
  sharedPostAuthorName?: string;
  sharedPostAuthorUsername?: string;
  likeCount: number;
  commentCount: number;
  shareCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface CommunityComment {
  id: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  authorPhotoURL: string;
  authorCountry: string;
  text: string;
  createdAt: number;
}

export interface FriendRequestDoc {
  pairId: string;
  fromUid: string;
  toUid: string;
  fromUsername: string;
  fromDisplayName: string;
  fromPhotoURL: string;
  fromCountry: string;
  toUsername: string;
  toDisplayName: string;
  toPhotoURL: string;
  toCountry: string;
  status: 'pending' | 'accepted';
  createdAt: number;
  updatedAt: number;
}

export interface FriendshipDoc {
  pairId: string;
  userA: string;
  userB: string;
  users: string[];
  userAName: string;
  userAUsername: string;
  userAPhotoURL: string;
  userACountry: string;
  userBName: string;
  userBUsername: string;
  userBPhotoURL: string;
  userBCountry: string;
  createdAt: number;
}

export interface FriendSummary {
  pairId: string;
  uid: string;
  username: string;
  displayName: string;
  photoURL: string;
  country: string;
  since: number;
}

export interface DirectChatThread {
  pairId: string;
  userA: string;
  userB: string;
  users: string[];
  lastMessageText: string;
  lastMessageSenderId: string;
  lastMessageAt: number;
  lastReadA: number;
  lastReadB: number;
}

export interface DirectChatMessage {
  id: string;
  senderId: string;
  text: string;
  createdAt: number;
}

export type CommunityNotificationKind =
  | 'like'
  | 'comment'
  | 'share'
  | 'friend_request'
  | 'friend_accepted';

export interface CommunityNotification {
  id: string;
  kind: CommunityNotificationKind;
  actorId: string;
  actorUsername: string;
  actorDisplayName: string;
  actorPhotoURL: string;
  actorCountry: string;
  postId?: string;
  postTitle?: string;
  preview?: string;
  read: boolean;
  createdAt: number;
}

