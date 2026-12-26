import type { AIDifficulty } from '../types/chess';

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
  /** Short, natural Vietnamese lines shown subtly during a match. */
  reactions: {
    start: string[];
    move: string[];
    capture: string[];
    givesCheck: string[];
    getsChecked: string[];
    playerWins: string[];
    characterWins: string[];
    draw: string[];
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
    descriptionVi: 'Đánh thoải mái, đôi lúc sơ hở quân — rất hợp để luyện khai cuộc và rèn phản xạ.',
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
        'Suỵt, vào ván nhé. Đừng đánh nhanh quá kẻo mình hoa mắt!',
        'Sẵn sàng rồi đó, bạn đi trước hay để mình mở màn?',
      ],
      move: [
        'Đi nước này cho chắc ăn… chắc vậy.',
        'Khoan đã, để mình nhìn lại ô bên cạnh cái.',
        'Cứ từ từ thôi, ván cờ còn dài mà.',
        'Nước này trông cũng ổn áp phết nhỉ.',
      ],
      capture: [
        'Ôi, mình ăn được một quân rồi này!',
        'Cảm ơn bạn nhé, quân này mình xin.',
        'Bắt được rồi, suỵt giữ im lặng nào.',
      ],
      givesCheck: [
        'Chiếu nhé! Coi chừng vua của bạn đó.',
        'Ồ, vô tình lại thành chiếu vua luôn!',
      ],
      getsChecked: [
        'Ủa chiếu rồi à? Chạy vua trước đã!',
        'Bình tĩnh bình tĩnh, mình đỡ ngay đây.',
      ],
      playerWins: [
        'Bạn đánh hay quá! Cho mình xin ván phục thù nhé.',
        'Thua tâm phục khẩu phục, mình còn phải luyện thêm nhiều.',
      ],
      characterWins: [
        'Ơ kìa mình thắng thật luôn à? Ván này hên quá!',
        'Đừng buồn nhé, làm lại ván nữa cho vui.',
      ],
      draw: [
        'Hòa rồi, hai bên ngang tài ngang sức quá!',
        'Ván này căng phết, làm tiếp ván mới không?',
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

export function pickCharacterReaction(
  character: AICharacter,
  trigger: CharacterReactionTrigger,
  seedIndex?: number,
): string {
  const lines = character.reactions[trigger];
  if (!lines || lines.length === 0) return '';
  if (typeof seedIndex === 'number' && Number.isFinite(seedIndex)) {
    return lines[Math.abs(Math.floor(seedIndex)) % lines.length];
  }
  return lines[Math.floor(Math.random() * lines.length)];
}
