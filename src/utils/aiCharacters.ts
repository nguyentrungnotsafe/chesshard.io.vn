import type { AIDifficulty } from '../types/chess';

export interface AICharacterLine {
  text: string;
  audioPublicPath?: string;
}

export interface AICharacter {
  id: string;
  name: string;
  elo: number;
  titleVi: string;
  descriptionVi: string;
  avatarPublicPath: string;
  initials: string;
  /** Mapped Stockfish difficulty configuration calibrated to match the character's ELO. */
  difficulty: AIDifficulty;
  /** Short Vietnamese reactions (with optional real recorded voice clips). */
  reactions: {
    start: AICharacterLine[];
    move: AICharacterLine[];
    capture: AICharacterLine[];
    playerCaptures: AICharacterLine[];
    givesCheck: AICharacterLine[];
    getsChecked: AICharacterLine[];
    playerWins: AICharacterLine[];
    characterWins: AICharacterLine[];
    draw: AICharacterLine[];
  };
}

export function buildPublicAssetUrl(relativePath: string, baseUrl = '/'): string {
  const cleanBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const cleanRel = relativePath.replace(/^\/+/, '');
  return `${cleanBase}${cleanRel}`;
}

export const AI_CHARACTERS: AICharacter[] = [
  {
    id: 'nguyen_trung',
    name: 'Nguyễn Trung',
    elo: 563,
    titleVi: 'Nhập môn thân thiện',
    descriptionVi: 'Đánh thoải mái, hay cà khịa vui và có lồng tiếng riêng — rất hợp để luyện cờ.',
    avatarPublicPath: 'assets/aistudio/Locket_1798288012602_88_99a1e1c9.webp',
    initials: 'NT',
    difficulty: {
      level: 3,
      name: 'Nguyễn Trung',
      labelVi: 'Nhân vật · 563 ELO',
      labelEn: 'Character · 563 ELO',
      estimatedLabel: '563',
      skillLevel: 0,
      uciLimitStrength: true,
      uciElo: 1320,
      depth: 1,
      moveTimeMs: 160,
      multiPv: 5,
      errorRate: 0.6,
      maxBlunderCp: 480,
    },
    reactions: {
      start: [
        {
          text: 'Người mới à, tra nhau không? Thôi, thua thì đừng có khóc nhé.',
          audioPublicPath: 'assets/aistudio/Tho_i_008_929902e7.m4a',
        },
      ],
      move: [
        {
          text: 'Hừm, đi cũng tốt đấy, nhưng không bằng tao.',
          audioPublicPath: 'assets/aistudio/Tho_i_013_5e8895ee.m4a',
        },
        {
          text: 'Làm sao ăn được tao? Mơ à.',
          audioPublicPath: 'assets/aistudio/Tho_i_018_9fef4b0d.m4a',
        },
        { text: 'Đi nước này cho chắc ăn… chắc vậy.' },
        { text: 'Khoan đã, để mình nhìn lại ô bên cạnh cái.' },
        { text: 'Cứ từ từ thôi, ván cờ còn dài mà.' },
      ],
      capture: [
        {
          text: 'Ăn luôn này, mày mất luôn.',
          audioPublicPath: 'assets/aistudio/Tho_i_017_79f521b7.m4a',
        },
        {
          text: 'Cẩn thận vua mày vào, không là mất đấy!',
          audioPublicPath: 'assets/aistudio/Tho_i_015_ff92edc5.m4a',
        },
      ],
      playerCaptures: [
        {
          text: 'Ô thôi, mất rồi. Thôi kệ, tao chấp mày.',
          audioPublicPath: 'assets/aistudio/Tho_i_016_3bb14a36.m4a',
        },
        {
          text: 'Úi giời ơi…',
          audioPublicPath: 'assets/aistudio/Tho_i_019_400ecf1c.m4a',
        },
      ],
      givesCheck: [
        {
          text: 'Chiếu tướng này! Chạy vua đi!',
          audioPublicPath: 'assets/aistudio/Tho_i_014_073a30e8.m4a',
        },
      ],
      getsChecked: [
        {
          text: 'Chiếu tướng à? Mới đấy mà húp.',
          audioPublicPath: 'assets/aistudio/Tho_i_009_cbc2969b.m4a',
        },
      ],
      playerWins: [
        {
          text: 'Ơ, chiếu hết á? Mình thua à? Cay vãi ò. Thôi ăn gian, chơi lại đi.',
          audioPublicPath: 'assets/aistudio/Tho_i_011_11b47e69.m4a',
        },
      ],
      characterWins: [
        {
          text: 'Chiếu tướng, hết cờ.',
          audioPublicPath: 'assets/aistudio/Tho_i_010_f3325a53.m4a',
        },
      ],
      draw: [
        { text: 'Hòa rồi, hai bên ngang tài ngang sức quá!' },
        { text: 'Ván này căng phết, làm tiếp ván mới không?' },
      ],
    },
  },
  {
    id: 'tuat',
    name: 'Tuất',
    elo: 1,
    titleVi: 'Nhập môn cực chill',
    descriptionVi: 'Không biết đọc thế cờ, đi quân hoàn toàn theo bản năng — ai đánh cũng thắng dễ.',
    avatarPublicPath: 'assets/aistudio/176889891825598867889_d776e161.jpeg',
    initials: 'T',
    difficulty: {
      level: 1,
      name: 'Tuất',
      labelVi: 'Nhân vật · 1 ELO',
      labelEn: 'Character · 1 ELO',
      estimatedLabel: '1',
      skillLevel: 0,
      uciLimitStrength: true,
      uciElo: 1320,
      depth: 1,
      moveTimeMs: 100,
      multiPv: 5,
      errorRate: 0.98,
      maxBlunderCp: 1500,
    },
    reactions: {
      start: [
        { text: 'Gâu gâu! Đánh đi, tao chỉ biết cắn tốt thôi!' },
      ],
      move: [
        { text: 'Tao đi đại con này nha.' },
        { text: 'Hửm, ô này nhìn ngon mắt đấy.' },
        { text: 'Đừng hỏi tại sao tao đi thế, tao cũng không biết.' },
        { text: 'Chờ xíu, đang ngửi thử xem có bẫy không.' },
      ],
      capture: [
        { text: 'Ngoạm được một miếng rồi! Gâu gâu!' },
        { text: 'Ố, tự nhiên ăn được quân này.' },
      ],
      playerCaptures: [
        { text: 'Á á mất quân rồi, ẳng ẳng…' },
        { text: 'Sao mày ăn ác thế!' },
      ],
      givesCheck: [
        { text: 'Gâu! Chiếu tướng nè, chạy đi!' },
      ],
      getsChecked: [
        { text: 'Ủa chiếu tướng là gì thế?' },
      ],
      playerWins: [
        { text: 'Thua rồi… thôi ném cho tao cục xương làm lại nha.' },
      ],
      characterWins: [
        { text: 'Gâu gâu!! Thắng thật rồi hả trời?!' },
      ],
      draw: [
        { text: 'Hòa à? Thôi thế cũng oai lắm rồi.' },
      ],
    },
  },
];

export function getAiCharacterById(characterId?: string | null): AICharacter | null {
  if (!characterId) return null;
  return AI_CHARACTERS.find((c) => c.id === characterId) ?? null;
}

export function getAiCharacterByPlayerId(playerId?: string | null): AICharacter | null {
  if (!playerId || !playerId.startsWith('bot_')) return null;
  const id = playerId.slice(4);
  return getAiCharacterById(id);
}

export function resolveAiOpponent(
  characterId: string | null | undefined,
  level: number,
  levels: AIDifficulty[],
): { character: AICharacter | null; difficulty: AIDifficulty; opponentId: string; opponentLabel: string } {
  const character = getAiCharacterById(characterId);
  if (character) {
    return {
      character,
      difficulty: character.difficulty,
      opponentId: `bot_${character.id}`,
      opponentLabel: `${character.name} (${character.elo})`,
    };
  }
  const difficulty = levels.find((l) => l.level === level) ?? levels[5] ?? levels[0];
  return {
    character: null,
    difficulty,
    opponentId: `stockfish_${difficulty.level}`,
    opponentLabel: `Stockfish Cấp ${difficulty.level} (${difficulty.estimatedLabel})`,
  };
}

export function formatAiOpponentLabel(character: AICharacter | null, difficulty: AIDifficulty): string {
  if (character) {
    return `${character.name} (${character.elo})`;
  }
  if (difficulty.isExtreme) {
    return `CHESSHARD EXTREME (${difficulty.estimatedLabel})`;
  }
  return `Stockfish Cấp ${difficulty.level} (${difficulty.estimatedLabel})`;
}

export type CharacterReactionTrigger = keyof AICharacter['reactions'];

export interface PickCharacterLineOptions {
  seedIndex?: number;
  avoidAudioPath?: string | null;
  random?: () => number;
}

function chooseFromPool(
  pool: AICharacterLine[],
  opts: PickCharacterLineOptions,
): AICharacterLine {
  if (pool.length === 0) return { text: '' };
  const nonRepeat = opts.avoidAudioPath
    ? pool.filter((l) => !l.audioPublicPath || l.audioPublicPath !== opts.avoidAudioPath)
    : pool;
  const candidates = nonRepeat.length > 0 ? nonRepeat : pool;
  if (typeof opts.seedIndex === 'number' && Number.isFinite(opts.seedIndex)) {
    return candidates[Math.abs(Math.floor(opts.seedIndex)) % candidates.length];
  }
  const rng = opts.random ?? Math.random;
  const idx = Math.floor(rng() * candidates.length);
  return candidates[Math.max(0, Math.min(candidates.length - 1, idx))];
}

export function pickCharacterLine(
  character: AICharacter,
  trigger: CharacterReactionTrigger,
  seedOrOptions?: number | PickCharacterLineOptions,
): AICharacterLine {
  const lines = character.reactions[trigger];
  if (!lines || lines.length === 0) return { text: '' };
  const opts: PickCharacterLineOptions =
    typeof seedOrOptions === 'number' ? { seedIndex: seedOrOptions } : (seedOrOptions ?? {});
  return chooseFromPool(lines, opts);
}

export function pickCharacterReaction(
  character: AICharacter,
  trigger: CharacterReactionTrigger,
  seedIndex?: number,
): string {
  return pickCharacterLine(character, trigger, seedIndex).text;
}

/**
 * Picks a line for a normal (non-capture, non-check) move.
 * Rotates randomly across voiced lines without repeating the last clip back-to-back.
 */
export function pickNormalMoveLine(
  character: AICharacter,
  moveCount: number,
  options?: PickCharacterLineOptions,
): AICharacterLine {
  const voiced = character.reactions.move.filter((l) => Boolean(l.audioPublicPath));
  if (voiced.length > 0 && (moveCount === 2 || moveCount === 3 || moveCount % 4 === 0)) {
    return chooseFromPool(voiced, options ?? {});
  }
  const silent = character.reactions.move.filter((l) => !l.audioPublicPath);
  if (silent.length > 0) {
    return silent[Math.abs(moveCount) % silent.length];
  }
  return pickCharacterLine(character, 'move', options ?? { seedIndex: moveCount });
}

/**
 * Picks a legal move almost randomly for ultra-beginner characters (e.g. ELO 1)
 * so the opponent plays genuinely haphazard, easily beatable chess.
 */
export function pickChaoticMoveUci(
  legalMoves: Array<{ from: string; to: string; promotion?: string }>,
  random: () => number = Math.random,
): string | null {
  if (legalMoves.length === 0) return null;
  const idx = Math.floor(random() * legalMoves.length);
  const picked = legalMoves[Math.max(0, Math.min(legalMoves.length - 1, idx))];
  return `${picked.from}${picked.to}${picked.promotion ?? ''}`;
}

