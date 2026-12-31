import type { AIDifficulty, PieceColor, PieceType } from '../types/chess';

export interface AICharacterLine {
  text: string;
  audioPublicPath?: string;
  /** Optional filter: only trigger when this exact piece moved (e.g., 'q', 'r', 'b', 'n', 'k', 'p'). */
  pieces?: PieceType[];
  /** Optional filter: only trigger on a double check. */
  requireDoubleCheck?: boolean;
  /** Optional filter: only trigger when ending by checkmate (never timeout/resignation). */
  requireCheckmate?: boolean;
  /** Optional filter: only trigger when the opponent (human player) plays this color. */
  opponentColor?: PieceColor;
  /** Optional filter: only trigger when the player plays an early Bongcloud King walk. */
  requireBongcloud?: boolean;
}

export interface AICharacter {
  id: string;
  name: string;
  elo: number;
  titleVi: string;
  descriptionVi: string;
  avatarPublicPath: string;
  initials: string;
  /** Optional ISO timestamp when the character was added. */
  createdAt?: string;
  /** Optional ISO timestamp when the character automatically expires and is removed. */
  expiresAt?: string;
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
  {
    id: 'nguyen_hoang_tuan',
    name: 'Nguyễn Hoàng Tuấn',
    elo: 2217,
    titleVi: 'Kiện tướng điềm tĩnh',
    descriptionVi: 'Đọc thế cờ sâu sắc, khai cuộc chắc chắn và tận dụng sai lầm rất sắc bén.',
    avatarPublicPath: 'assets/aistudio/images__1__66e51dd4.jpeg',
    initials: 'HT',
    difficulty: {
      level: 11,
      name: 'Nguyễn Hoàng Tuấn',
      labelVi: 'Nhân vật · 2217 ELO',
      labelEn: 'Character · 2217 ELO',
      estimatedLabel: '2217',
      skillLevel: 18,
      uciLimitStrength: true,
      uciElo: 2217,
      depth: 10,
      moveTimeMs: 1000,
      multiPv: 1,
      errorRate: 0,
      maxBlunderCp: 0,
    },
    reactions: {
      start: [
        {
          text: 'Hế hế hế hế! Mấy giờ mà còn nói đôi công?',
          audioPublicPath: 'audio/nht/start_doi_cong.mp3',
        },
        {
          text: 'Trăm năm thì gà vẫn cứ là gà! Hế hế hế hế!',
          audioPublicPath: 'audio/nht/start_ga.mp3',
        },
        {
          text: 'Hí hí hí hí hí! Rinh keng linh tinh sinh!',
          audioPublicPath: 'audio/nht/start_ring_keng.mp3',
        },
      ],
      move: [
        {
          text: 'Xuất chiêu Hoàng hậu rủ đi nhậu!',
          audioPublicPath: 'audio/nht/queen_ru_di_nhau.mp3',
          pieces: ['q'],
        },
        {
          text: 'Thi triển YouTuber lái container!',
          audioPublicPath: 'audio/nht/rook_container.mp3',
          pieces: ['r'],
        },
        {
          text: 'Xuất chiêu xe buýt hai tầng!',
          audioPublicPath: 'audio/nht/rook_xe_buyt.mp3',
          pieces: ['r'],
        },
        {
          text: 'Thi triển voi chiến chảy nước miếng!',
          audioPublicPath: 'audio/nht/bishop_voi_chien.mp3',
          pieces: ['b'],
        },
        {
          text: 'Âm thầm chuẩn bị một mưu đồ đen tối!',
          audioPublicPath: 'audio/nht/move_muu_do.mp3',
        },
        {
          text: 'Chưa dừng lại ở đó!',
          audioPublicPath: 'audio/nht/move_chua_dung_lai.mp3',
        },
        { text: 'Kiểm soát trung tâm trước đã.' },
        { text: 'Để tôi tính kỹ thêm một nhịp.' },
        { text: 'Nước này giữ cấu trúc tốt rất ổn.' },
      ],
      capture: [
        {
          text: 'Hế hế hế hế! Này thì thủ dẻo này! Tưởng thơm!',
          audioPublicPath: 'audio/nht/capture_thu_deo.mp3',
        },
        {
          text: 'Xuất chiêu tiên ông cưỡi công nông!',
          audioPublicPath: 'audio/nht/move_tien_ong.mp3',
        },
        {
          text: 'Xuất chiêu lớp chép đi mua dép!',
          audioPublicPath: 'audio/nht/move_lop_chep.mp3',
        },
      ],
      playerCaptures: [
        {
          text: 'Sử dụng khai cuộc Bongcloud mới học được trong sách để chọc tức đối thủ!',
          audioPublicPath: 'audio/nht/bongcloud.mp3',
          requireBongcloud: true,
        },
        {
          text: 'Không ngờ lại gặp phải thằng liều đứng chờ sẵn!',
          audioPublicPath: 'audio/nht/player_cap_thang_lieu.mp3',
        },
      ],
      givesCheck: [
        {
          text: 'Tung đòn chiếu đôi!',
          audioPublicPath: 'audio/nht/double_check.mp3',
          requireDoubleCheck: true,
        },
        {
          text: 'Hí hí hí hí! Đỡ bằng niềm tin à?',
          audioPublicPath: 'audio/nht/check_niem_tin.mp3',
        },
        {
          text: 'Lạnh lùng xuất chiêu Messi đi bắn bi!',
          audioPublicPath: 'audio/nht/check_messi.mp3',
        },
      ],
      getsChecked: [
        {
          text: 'Chiếu hết á? Mỡ đấy mà húp! Hế hế hế hế!',
          audioPublicPath: 'audio/nht/checked_mo_day.mp3',
        },
        {
          text: 'Cực chẳng đã!',
          audioPublicPath: 'audio/nht/checked_cuc_chang_da.mp3',
        },
        {
          text: 'Bí nước!',
          audioPublicPath: 'audio/nht/checked_bi_nuoc.mp3',
        },
      ],
      playerWins: [
        { text: 'Chúc mừng bạn! Một ván đấu rất đáng nể.' },
      ],
      characterWins: [
        {
          text: 'Chiếu hết trong sự đứng hình của đen!',
          audioPublicPath: 'audio/nht/mate_dung_hinh.mp3',
          requireCheckmate: true,
          opponentColor: 'b',
        },
        {
          text: 'Chiếu hết trong sự bất lực của đen!',
          audioPublicPath: 'audio/nht/mate_bat_luc.mp3',
          requireCheckmate: true,
          opponentColor: 'b',
        },
        {
          text: 'Chiếu hết trong sự ngỡ ngàng của đen!',
          audioPublicPath: 'audio/nht/mate_ngo_ngang.mp3',
          requireCheckmate: true,
          opponentColor: 'b',
        },
        {
          text: 'Chiếu hết trong sự sững sờ của trắng!',
          audioPublicPath: 'audio/nht/mate_sung_so.mp3',
          requireCheckmate: true,
          opponentColor: 'w',
        },
        { text: 'Cảm ơn bạn vì ván cờ hay. Hẹn tái đấu nhé.' },
      ],
      draw: [
        { text: 'Hòa là kết quả công bằng. Cả hai đều đánh chặt tay.' },
      ],
    },
  },
  {
    id: 'pham_hai_long',
    name: 'Phạm Hải Long',
    elo: 723,
    titleVi: 'Nhân vật sự kiện · 30 ngày',
    descriptionVi: 'Lối đánh tự nhiên, sôi nổi và hay tạo thế bất ngờ — rất vui để luyện cờ tầm trung cấp.',
    avatarPublicPath: 'assets/aistudio/received_1749781373155252_c70ffd79.jpeg',
    initials: 'HL',
    createdAt: '2026-12-31T12:26:21.000Z',
    expiresAt: '2027-01-30T12:26:21.000Z',
    difficulty: {
      level: 4,
      name: 'Phạm Hải Long',
      labelVi: 'Nhân vật · 723 ELO',
      labelEn: 'Character · 723 ELO',
      estimatedLabel: '723',
      skillLevel: 3,
      uciLimitStrength: true,
      uciElo: 1320,
      depth: 3,
      moveTimeMs: 290,
      multiPv: 4,
      errorRate: 0.46,
      maxBlunderCp: 340,
    },
    reactions: {
      start: [
        {
          text: 'Anh ơi em mới chơi… chơi cờ nhẹ nhàng thôi nha.',
          audioPublicPath: 'audio/phl/start_chao.mp3',
        },
      ],
      move: [
        {
          text: 'Có trình không? Chi chi chi, bô bô, đan đan!',
          audioPublicPath: 'audio/phl/taunt_co_trinh_khong.mp3',
        },
        { text: 'Đi nước này thử xem bạn đỡ kiểu gì nè!' },
        { text: 'Mình đang tính một chiêu hay lắm đây.' },
        { text: 'Cẩn thận nha, bàn cờ bắt đầu nóng lên rồi đấy.' },
        { text: 'Khoan, để mình ngó kỹ cánh kia chút đã.' },
      ],
      capture: [
        {
          text: 'Có trình không? Chi chi chi, bô bô, đan đan!',
          audioPublicPath: 'audio/phl/taunt_co_trinh_khong.mp3',
        },
        { text: 'Cảm ơn nha, mình xin nhẹ quân này nhé.' },
      ],
      playerCaptures: [
        {
          text: 'Thôi mất ăn, mất cờ rồi!',
          audioPublicPath: 'audio/phl/player_capture_mat_co.mp3',
        },
        {
          text: 'Ái chà, đẳng cấp nhỉ!',
          audioPublicPath: 'audio/phl/praise_dang_cap.mp3',
        },
      ],
      givesCheck: [
        {
          text: 'Để ý Vua đi cu! Mất cờ bây giờ!',
          audioPublicPath: 'audio/phl/check_de_y_vua.mp3',
        },
      ],
      getsChecked: [
        {
          text: 'Mày định chiếu tao à thằng chó?',
          audioPublicPath: 'audio/phl/checked_dinh_chieu.mp3',
        },
      ],
      playerWins: [
        {
          text: 'Thôi… thua rồi, mất ăn…',
          audioPublicPath: 'audio/phl/lose_thua_roi.mp3',
        },
      ],
      characterWins: [
        {
          text: 'Ô, thắng rồi à? Nhanh vậy à? Quá đơn giản!',
          audioPublicPath: 'audio/phl/win_qua_don_gian.mp3',
        },
      ],
      draw: [
        { text: 'Hòa luôn! Hai đứa ngang sức quá chừng.' },
      ],
    },
  },
];

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function isAiCharacterExpired(character: AICharacter, nowMs: number = Date.now()): boolean {
  if (!character.expiresAt) return false;
  const expiryMs = Date.parse(character.expiresAt);
  if (!Number.isFinite(expiryMs)) return false;
  return nowMs >= expiryMs;
}

export function getActiveAiCharacters(nowMs: number = Date.now()): AICharacter[] {
  return AI_CHARACTERS.filter((character) => !isAiCharacterExpired(character, nowMs));
}

export function getAiCharacterDaysRemaining(
  character: AICharacter,
  nowMs: number = Date.now(),
): number | null {
  if (!character.expiresAt) return null;
  const expiryMs = Date.parse(character.expiresAt);
  if (!Number.isFinite(expiryMs)) return null;
  const diff = expiryMs - nowMs;
  if (diff <= 0) return 0;
  return Math.max(1, Math.ceil(diff / MS_PER_DAY));
}

export function getAiCharacterById(
  characterId?: string | null,
  nowMs: number = Date.now(),
): AICharacter | null {
  if (!characterId) return null;
  const found = AI_CHARACTERS.find((c) => c.id === characterId) ?? null;
  if (!found || isAiCharacterExpired(found, nowMs)) return null;
  return found;
}

export function getAiCharacterByPlayerId(
  playerId?: string | null,
  nowMs: number = Date.now(),
): AICharacter | null {
  if (!playerId || !playerId.startsWith('bot_')) return null;
  const id = playerId.slice(4);
  return getAiCharacterById(id, nowMs);
}

export function resolveAiOpponent(
  characterId: string | null | undefined,
  level: number,
  levels: AIDifficulty[],
  nowMs: number = Date.now(),
): { character: AICharacter | null; difficulty: AIDifficulty; opponentId: string; opponentLabel: string } {
  const character = getAiCharacterById(characterId, nowMs);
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
  const generalPool = character.reactions.move.filter((l) => !l.pieces?.length);
  const pool = generalPool.length > 0 ? generalPool : character.reactions.move;
  const voiced = pool.filter((l) => Boolean(l.audioPublicPath));
  if (voiced.length > 0 && (moveCount === 2 || moveCount === 3 || moveCount % 4 === 0)) {
    return chooseFromPool(voiced, options ?? {});
  }
  const silent = pool.filter((l) => !l.audioPublicPath);
  if (silent.length > 0) {
    return silent[Math.abs(moveCount) % silent.length];
  }
  return chooseFromPool(pool, options ?? { seedIndex: moveCount });
}

export interface CharacterMoveContext {
  piece: PieceType;
  captured?: boolean;
  inCheck?: boolean;
  isDoubleCheck?: boolean;
  moveCount: number;
  hadUserVoice?: boolean;
}

/**
 * Picks a move-accurate reaction line when an AI character makes a move.
 * Priority: double check > check > piece-specific special line > capture > paced normal move.
 */
export function pickCharacterMoveLine(
  character: AICharacter,
  ctx: CharacterMoveContext,
  options?: PickCharacterLineOptions,
): AICharacterLine | null {
  if (ctx.inCheck) {
    if (ctx.isDoubleCheck) {
      const doubleLines = character.reactions.givesCheck.filter((l) => l.requireDoubleCheck);
      if (doubleLines.length > 0) {
        return chooseFromPool(doubleLines, options ?? {});
      }
    }
    const checkPool = character.reactions.givesCheck.filter((l) => !l.requireDoubleCheck);
    if (checkPool.length > 0) {
      return chooseFromPool(checkPool, options ?? {});
    }
    return pickCharacterLine(character, 'givesCheck', options);
  }

  const pieceLines = character.reactions.move.filter((l) => l.pieces?.includes(ctx.piece));
  if (pieceLines.length > 0 && (ctx.captured || ctx.moveCount <= 12 || ctx.moveCount % 2 === 0)) {
    if (!ctx.hadUserVoice || ctx.captured) {
      return chooseFromPool(pieceLines, options ?? {});
    }
  }

  if (ctx.captured) {
    return pickCharacterLine(character, 'capture', options);
  }

  if (ctx.hadUserVoice) {
    return null;
  }

  return pickNormalMoveLine(character, ctx.moveCount, options);
}

export interface CharacterPlayerMoveContext {
  captured?: boolean;
  inCheck?: boolean;
  isBongcloud?: boolean;
}

/**
 * Picks an accurate reaction line immediately after the human player moves.
 */
export function pickCharacterPlayerMoveLine(
  character: AICharacter,
  ctx: CharacterPlayerMoveContext,
  options?: PickCharacterLineOptions,
): AICharacterLine | null {
  if (ctx.isBongcloud) {
    const bongLines = character.reactions.playerCaptures.filter((l) => l.requireBongcloud);
    if (bongLines.length > 0) {
      return chooseFromPool(bongLines, options ?? {});
    }
  }
  if (ctx.inCheck) {
    return pickCharacterLine(character, 'getsChecked', options);
  }
  if (ctx.captured) {
    const capPool = character.reactions.playerCaptures.filter((l) => !l.requireBongcloud);
    if (capPool.length > 0) {
      return chooseFromPool(capPool, options ?? {});
    }
  }
  return null;
}

export interface CharacterFinishContext {
  isCheckmate: boolean;
  opponentColor: PieceColor;
}

/**
 * Picks an end-of-game line matching checkmate vs non-checkmate and exact player color ("của đen"/"của trắng").
 */
export function pickCharacterFinishLine(
  character: AICharacter,
  trigger: 'playerWins' | 'characterWins' | 'draw',
  ctx: CharacterFinishContext,
  options?: PickCharacterLineOptions,
): AICharacterLine {
  const pool = character.reactions[trigger];
  if (trigger === 'characterWins' && ctx.isCheckmate) {
    const exactColorMate = pool.filter(
      (l) => l.requireCheckmate && (!l.opponentColor || l.opponentColor === ctx.opponentColor),
    );
    if (exactColorMate.length > 0) {
      return chooseFromPool(exactColorMate, options ?? {});
    }
  }
  const nonMate = pool.filter((l) => !l.requireCheckmate);
  if (nonMate.length > 0) {
    return chooseFromPool(nonMate, options ?? {});
  }
  return chooseFromPool(pool, options ?? {});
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

