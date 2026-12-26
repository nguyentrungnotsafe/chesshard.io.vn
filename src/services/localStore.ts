import type { GameAnalysisSummary, SavedGame, UserSettings } from '../types/chess';
import { DEFAULT_SETTINGS } from '../utils/constants';

const KEY_SETTINGS = 'chesshard_settings_v1';
const KEY_LOCAL_GAMES = 'chesshard_local_games_v1';
const KEY_ANALYSES = 'chesshard_analyses_v1';
const KEY_ACTIVE_AI_GAME = 'chesshard_active_ai_game_v1';

export function getLocalSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(KEY_SETTINGS);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<UserSettings>) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function setLocalSettings(settings: UserSettings): void {
  try {
    localStorage.setItem(KEY_SETTINGS, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

export function getLocalGames(): SavedGame[] {
  try {
    const raw = localStorage.getItem(KEY_LOCAL_GAMES);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedGame[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalGame(game: SavedGame): void {
  try {
    const current = getLocalGames().filter((g) => g.id !== game.id);
    localStorage.setItem(KEY_LOCAL_GAMES, JSON.stringify([game, ...current].slice(0, 100)));
  } catch {
    // ignore quota errors
  }
}

export function saveLocalAnalysis(summary: GameAnalysisSummary): void {
  try {
    const key = summary.gameId ?? `pgn_${summary.analyzedAt}`;
    const raw = localStorage.getItem(KEY_ANALYSES);
    const map: Record<string, GameAnalysisSummary> = raw ? JSON.parse(raw) : {};
    map[key] = summary;
    localStorage.setItem(KEY_ANALYSES, JSON.stringify(map));

    if (summary.gameId) {
      const games = getLocalGames().map((g) =>
        g.id === summary.gameId
          ? {
              ...g,
              hasAnalysis: true,
              whiteAccuracy: summary.whiteAccuracy,
              blackAccuracy: summary.blackAccuracy,
            }
          : g,
      );
      localStorage.setItem(KEY_LOCAL_GAMES, JSON.stringify(games));
    }
  } catch {
    // ignore quota errors
  }
}

export function getLocalAnalysis(gameId: string): GameAnalysisSummary | null {
  try {
    const raw = localStorage.getItem(KEY_ANALYSES);
    if (!raw) return null;
    const map: Record<string, GameAnalysisSummary> = JSON.parse(raw);
    return map[gameId] ?? null;
  } catch {
    return null;
  }
}

export interface ActiveDraftGame {
  fen: string;
  pgn: string;
  userColor: 'w' | 'b';
  aiLevel: number;
  characterId?: string | null;
  timeControlId: string;
  whiteTimeMs: number;
  blackTimeMs: number;
  hintsEnabled: boolean;
  undoEnabled: boolean;
  startedAt: number;
}

export function saveActiveAiDraft(draft: ActiveDraftGame | null): void {
  try {
    if (!draft) {
      localStorage.removeItem(KEY_ACTIVE_AI_GAME);
    } else {
      localStorage.setItem(KEY_ACTIVE_AI_GAME, JSON.stringify(draft));
    }
  } catch {
    // ignore
  }
}

export function loadActiveAiDraft(): ActiveDraftGame | null {
  try {
    const raw = localStorage.getItem(KEY_ACTIVE_AI_GAME);
    return raw ? (JSON.parse(raw) as ActiveDraftGame) : null;
  } catch {
    return null;
  }
}
