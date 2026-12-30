import type { PieceColor } from '../types/chess';

export type KidsStageId = 'basics' | 'tactics' | 'checkmate';

export interface KidsPuzzleArrow {
  from: string;
  to: string;
  color?: string;
}

export interface KidsPuzzle {
  id: string;
  stage: KidsStageId;
  order: number;
  title: string;
  difficultyLabel: string;
  stars: 1 | 2 | 3;
  fen: string;
  playerColor: PieceColor;
  /** Accepted UCI moves (e.g. "e4f6", "a7a8q"). Multiple allowed if more than one mate/solution exists. */
  acceptedMoves: string[];
  /** Primary arrow drawn when child presses "Chỉ cách giải". */
  solutionArrow: KidsPuzzleArrow;
  /** Gentle highlight arrow drawn on first hint. */
  hintArrow: KidsPuzzleArrow;
  alexIntro: string;
  alexHint: string;
  alexExplain: string;
  alexRetry: string;
  alexGoalShort: string;
}

export const KIDS_STAGES: Array<{
  id: KidsStageId;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    id: 'basics',
    label: '01. Làm quen quân cờ',
    shortLabel: 'Làm quen',
    description: 'Nhận biết cách đi của Xe, Tượng, Mã và Hậu qua các bài tập bắt quân vui nhộn.',
  },
  {
    id: 'tactics',
    label: '02. Chiến thuật thông minh',
    shortLabel: 'Chiến thuật',
    description: 'Học cách bắt quân không có người giữ, bắt đôi bằng Mã và phong cấp Tốt.',
  },
  {
    id: 'checkmate',
    label: '03. Chiếu hết 1 nước',
    shortLabel: 'Chiếu hết',
    description: 'Tìm đòn chiếu hết đẹp mắt nhất chỉ bằng đúng 1 nước đi.',
  },
];

export const KIDS_PROGRESS_KEY = 'ch_chesskids_progress';

export interface KidsProgress {
  solvedIds: string[];
  starsById: Record<string, number>;
}

export function loadKidsProgress(): KidsProgress {
  try {
    const raw = window.localStorage.getItem(KIDS_PROGRESS_KEY);
    if (!raw) return { solvedIds: [], starsById: {} };
    const parsed = JSON.parse(raw) as Partial<KidsProgress>;
    return {
      solvedIds: Array.isArray(parsed.solvedIds) ? parsed.solvedIds.filter((s) => typeof s === 'string') : [],
      starsById:
        parsed.starsById && typeof parsed.starsById === 'object'
          ? (parsed.starsById as Record<string, number>)
          : {},
    };
  } catch {
    return { solvedIds: [], starsById: {} };
  }
}

export function saveKidsProgress(progress: KidsProgress): void {
  try {
    window.localStorage.setItem(KIDS_PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // ignore storage errors
  }
}

export const KIDS_PUZZLES: KidsPuzzle[] = [
  // Stage 1: Basics
  {
    id: 'rook-star-line',
    stage: 'basics',
    order: 1,
    title: 'Chú Xe đi thẳng',
    difficultyLabel: 'Rất dễ',
    stars: 1,
    fen: '6k1/8/8/3r4/8/8/3R4/6K1 w - - 0 1',
    playerColor: 'w',
    acceptedMoves: ['d2d5'],
    solutionArrow: { from: 'd2', to: 'd5', color: '#059669' },
    hintArrow: { from: 'd2', to: 'd4', color: '#0284C7' },
    alexGoalShort: 'Bắt quân Xe Đen ở ô d5',
    alexIntro:
      'Chào con, chú là HLV Alex! Quân Xe luôn chạy thẳng hàng ngang hoặc cột dọc. Con hãy cho Xe Trắng ở d2 chạy thẳng lên bắt Xe Đen nhé!',
    alexHint:
      'Con nhìn dọc theo cột d đi nào: từ ô d2 chạy thẳng lên trên sẽ gặp đúng quân Xe Đen đấy!',
    alexExplain:
      'Tuyệt vời quá! Quân Xe giống như chiếc tàu chạy trên đường ray thẳng — con vừa bắt gọn Xe Đen chỉ trong 1 nước đi.',
    alexRetry:
      'Gần đúng rồi! Con nhớ quân Xe chỉ đi thẳng ngang hoặc dọc nhé, thử nhìn thẳng lên từ ô d2 xem sao.',
  },
  {
    id: 'bishop-diagonal-catch',
    stage: 'basics',
    order: 2,
    title: 'Tượng lướt đường chéo',
    difficultyLabel: 'Rất dễ',
    stars: 1,
    fen: '6k1/8/6n1/8/8/3B4/8/6K1 w - - 0 1',
    playerColor: 'w',
    acceptedMoves: ['d3g6'],
    solutionArrow: { from: 'd3', to: 'g6', color: '#059669' },
    hintArrow: { from: 'd3', to: 'e4', color: '#0284C7' },
    alexGoalShort: 'Bắt quân Mã Đen ở ô g6',
    alexIntro:
      'Bài này con làm quen với quân Tượng nhé! Tượng chỉ lướt theo đường chéo cùng màu ô. Con tìm xem Tượng Trắng ở d3 bắt được quân nào nào?',
    alexHint:
      'Con đi chéo từ d3 sang phải lên trên: qua e4, f5 là tới ngay ô g6 có chú Mã Đen đang đứng đấy!',
    alexExplain:
      'Xuất sắc luôn! Tượng Trắng chỉ đi trên ô sáng và lướt chéo rất nhanh, bắt gọn Mã Đen rồi.',
    alexRetry:
      'Chưa trúng rồi con ơi! Con hãy trượt chéo từ d3 lên phía bên phải để tìm chú Mã Đen nhé.',
  },
  {
    id: 'knight-jump-letter-l',
    stage: 'basics',
    order: 3,
    title: 'Mã nhảy chữ L',
    difficultyLabel: 'Dễ',
    stars: 1,
    fen: '6k1/8/8/4q3/8/3N4/8/6K1 w - - 0 1',
    playerColor: 'w',
    acceptedMoves: ['d3e5'],
    solutionArrow: { from: 'd3', to: 'e5', color: '#059669' },
    hintArrow: { from: 'd3', to: 'd5', color: '#0284C7' },
    alexGoalShort: 'Nhảy chữ L bắt Hậu Đen',
    alexIntro:
      'Quân Mã rất đặc biệt vì nhảy hình chữ L (2 ô một hướng rồi rẽ 1 ô). Con hãy giúp Mã Trắng ở d3 nhảy bắt Hậu Đen ở e5 nhé!',
    alexHint:
      'Từ d3 con đếm thẳng lên 2 ô tới d5, rồi rẽ sang phải 1 ô — đó chính là ô e5 của Hậu Đen!',
    alexExplain:
      'Giỏi lắm! Chỉ một cú nhảy chữ L gọn gàng, chú Mã nhỏ bé đã bắt được cả quân Hậu mạnh nhất bàn cờ.',
    alexRetry:
      'Ô đó chưa đúng rồi! Con đếm lại chữ L nhé: đi 2 ô lên rồi rẽ 1 ô sang ngang.',
  },
  {
    id: 'queen-super-move',
    stage: 'basics',
    order: 4,
    title: 'Hậu toàn năng',
    difficultyLabel: 'Dễ',
    stars: 1,
    fen: '6k1/8/8/6r1/8/6p1/3Q4/6K1 w - - 0 1',
    playerColor: 'w',
    acceptedMoves: ['d2g5'],
    solutionArrow: { from: 'd2', to: 'g5', color: '#059669' },
    hintArrow: { from: 'd2', to: 'e3', color: '#0284C7' },
    alexGoalShort: 'Bắt quân Xe Đen bằng đường chéo',
    alexIntro:
      'Hậu là quân mạnh nhất vì đi được cả đường thẳng như Xe lẫn đường chéo như Tượng! Con hãy dùng Hậu Trắng ở d2 bắt quân Xe Đen nhé.',
    alexHint:
      'Con nhìn đường chéo từ d2 đi lên bên phải: e3, f4 rồi tới ô g5 có quân Xe Đen đang đứng một mình.',
    alexExplain:
      'Chuẩn xác! Hậu vừa đi thẳng vừa đi chéo được, nên con luôn quan sát cả 2 hướng trước khi đi nhé.',
    alexRetry:
      'Chưa phải quân giá trị nhất đâu con! Con nhìn chéo từ d2 lên góc phải sẽ thấy quân Xe Đen đấy.',
  },

  // Stage 2: Tactics
  {
    id: 'free-rook-gift',
    stage: 'tactics',
    order: 5,
    title: 'Ăn quân không ai giữ',
    difficultyLabel: 'Dễ',
    stars: 2,
    fen: '6k1/5ppp/8/b7/8/8/5PPP/R5K1 w - - 0 1',
    playerColor: 'w',
    acceptedMoves: ['a1a5'],
    solutionArrow: { from: 'a1', to: 'a5', color: '#059669' },
    hintArrow: { from: 'a1', to: 'a4', color: '#0284C7' },
    alexGoalShort: 'Bắt quân Tượng Đen đứng một mình',
    alexIntro:
      'Chú Alex bật mí một bí kíp nhé: luôn tìm quân đối thủ đứng một mình không ai bảo vệ! Con nhìn dọc cột a xem Xe Trắng ăn được quân nào nào?',
    alexHint:
      'Quân Tượng Đen ở ô a5 chẳng có quân nào giữ cả — con kéo Xe Trắng từ a1 thẳng lên ăn luôn nhé!',
    alexExplain:
      'Hay lắm! Cứ mỗi lần đến lượt, con kiểm tra xem đối thủ có để quên quân nào miễn phí không nhé.',
    alexRetry:
      'Chưa trúng rồi con ơi! Con nhìn thẳng lên trên theo cột a từ ô a1 nhé.',
  },
  {
    id: 'free-knight-capture',
    stage: 'tactics',
    order: 6,
    title: 'Bắt đôi bằng Mã',
    difficultyLabel: 'Vừa',
    stars: 2,
    fen: '4r1k1/8/8/3N4/8/8/8/6K1 w - - 0 1',
    playerColor: 'w',
    acceptedMoves: ['d5f6'],
    solutionArrow: { from: 'd5', to: 'f6', color: '#059669' },
    hintArrow: { from: 'd5', to: 'e7', color: '#0284C7' },
    alexGoalShort: 'Nhảy Mã chiếu Vua và tấn công Xe cùng lúc',
    alexIntro:
      'Đòn "bắt đôi" là đòn cực vui vì chỉ 1 nước mà tấn công tận 2 quân lớn! Con tìm ô cho Mã Trắng ở d5 nhảy lên chiếu Vua và dọa Xe Đen nhé.',
    alexHint:
      'Mã nhảy tới f6 sẽ vừa chiếu Vua Đen ở g8 vừa dọa bắt Xe Đen ở e8 đấy!',
    alexExplain:
      'Quá đỉnh luôn! Nước Nf6 vừa chiếu Vua vừa tấn công Xe Đen — Vua phải chạy và nước sau con ăn gọn Xe Đen!',
    alexRetry:
      'Con thử tìm một ô chữ L từ d5 sao cho Mã nhìn tới cả Vua (g8) lẫn Xe (e8) nhé.',
  },
  {
    id: 'pawn-promotion',
    stage: 'tactics',
    order: 7,
    title: 'Chú Tốt hóa Hậu',
    difficultyLabel: 'Dễ',
    stars: 2,
    fen: '6k1/P7/8/8/8/8/8/6K1 w - - 0 1',
    playerColor: 'w',
    acceptedMoves: ['a7a8q'],
    solutionArrow: { from: 'a7', to: 'a8', color: '#059669' },
    hintArrow: { from: 'a7', to: 'a8', color: '#0284C7' },
    alexGoalShort: 'Đẩy Tốt lên hàng cuối và chọn Hậu',
    alexIntro:
      'Chú Tốt nhỏ ở a7 sắp về đích rồi! Khi Tốt chạm tới hàng số 8, con được phép biến nó thành quân Hậu cực mạnh. Con đẩy Tốt lên nào!',
    alexHint:
      'Bấm vào Tốt ở a7 rồi đẩy thẳng lên ô a8 nhé! Khi bảng chọn hiện ra, con chọn quân Hậu.',
    alexExplain:
      'Hoan hô! Chú Tốt nhỏ đã hóa thành Hậu oai phong rồi — kiên trì từng bước sẽ luôn thành công!',
    alexRetry:
      'Gần lắm rồi! Con nhớ đẩy Tốt lên a8 và chọn hóa thành quân Hậu mạnh nhất nhé.',
  },
  {
    id: 'capture-undefended-queen',
    stage: 'tactics',
    order: 8,
    title: 'Tượng rình bắt Hậu',
    difficultyLabel: 'Vừa',
    stars: 2,
    fen: '6k1/5ppp/8/8/3q4/8/1B3PPP/6K1 w - - 0 1',
    playerColor: 'w',
    acceptedMoves: ['b2d4'],
    solutionArrow: { from: 'b2', to: 'd4', color: '#059669' },
    hintArrow: { from: 'b2', to: 'c3', color: '#0284C7' },
    alexGoalShort: 'Dùng Tượng bắt Hậu Đen đang sơ hở',
    alexIntro:
      'Đôi khi đối thủ để Hậu ngay trên đường chéo của Tượng mình đấy! Con hãy nhìn thật kỹ đường chéo từ Tượng Trắng ở b2 nhé.',
    alexHint:
      'Con lướt chéo từ b2 qua c3 — thấy ai đang đứng ở d4 không nào?',
    alexExplain:
      'Tuyệt vời! Chỉ vì không chú ý đường chéo, Đen đã để mất Hậu vào tay chú Tượng tinh mắt của con.',
    alexRetry:
      'Chưa đúng rồi! Con giữ mắt trên đường chéo màu sáng từ ô b2 đi lên bên phải nhé.',
  },

  // Stage 3: Checkmate in 1
  {
    id: 'mate-back-rank',
    stage: 'checkmate',
    order: 9,
    title: 'Đòn chiếu hết hàng cuối',
    difficultyLabel: 'Dễ',
    stars: 3,
    fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1',
    playerColor: 'w',
    acceptedMoves: ['a1a8'],
    solutionArrow: { from: 'a1', to: 'a8', color: '#059669' },
    hintArrow: { from: 'a1', to: 'a6', color: '#0284C7' },
    alexGoalShort: 'Đưa Xe lên hàng 8 chiếu hết Vua Đen',
    alexIntro:
      'Vua Đen đang bị 3 quân Tốt của chính mình chắn đường chạy lên trên! Con hãy đưa Xe Trắng ở a1 lên hàng cuối cùng để chiếu hết nhé!',
    alexHint:
      'Con kéo Xe Trắng từ a1 chạy thẳng lên tận cùng ở ô a8 để khóa kín hàng ngang số 8.',
    alexExplain:
      'Chiếu hết! Đây gọi là đòn "Chiếu hết hàng cuối" — Vua Đen không có lối thoát vì Tốt chắn hết rồi!',
    alexRetry:
      'Thử lại nhé con! Hãy đưa Xe Trắng lên thật cao, tận hàng ngang có Vua Đen đang đứng.',
  },
  {
    id: 'mate-queen-kiss',
    stage: 'checkmate',
    order: 10,
    title: 'Nụ hôn của Hậu',
    difficultyLabel: 'Dễ',
    stars: 3,
    fen: '6k1/8/5K2/8/8/8/6Q1/8 w - - 0 1',
    playerColor: 'w',
    acceptedMoves: ['g2g7'],
    solutionArrow: { from: 'g2', to: 'g7', color: '#059669' },
    hintArrow: { from: 'g2', to: 'g6', color: '#0284C7' },
    alexGoalShort: 'Đặt Hậu sát Vua Đen được Vua Trắng bảo vệ',
    alexIntro:
      'Khi có Vua Trắng ở f6 đứng bên cạnh bảo vệ, Hậu chỉ cần tiến sát ngay trước mặt Vua Đen là chiếu hết ngay! Con tìm ô g7 nhé!',
    alexHint:
      'Con đưa Hậu từ g2 thẳng lên g7 — Hậu sẽ đứng ngay trước mặt Vua Đen g8 và được Vua Trắng f6 giữ chặt!',
    alexExplain:
      'Chiếu hết tuyệt đẹp! Đòn này gọi là "Nụ hôn của Hậu" — Vua Đen không ăn được Hậu vì có Vua Trắng bảo vệ.',
    alexRetry:
      'Con nhớ đặt Hậu thật sát Vua Đen ở ô g7 mà Vua Trắng f6 bảo vệ được nhé!',
  },
  {
    id: 'mate-two-rooks',
    stage: 'checkmate',
    order: 11,
    title: 'Hai Xe thang máy',
    difficultyLabel: 'Vừa',
    stars: 3,
    fen: '4k3/R7/8/8/8/8/1R6/6K1 w - - 0 1',
    playerColor: 'w',
    acceptedMoves: ['b2b8'],
    solutionArrow: { from: 'b2', to: 'b8', color: '#059669' },
    hintArrow: { from: 'b2', to: 'b7', color: '#0284C7' },
    alexGoalShort: 'Đưa Xe thứ hai lên hàng 8 chiếu hết',
    alexIntro:
      'Một Xe đã khóa kín hàng số 7 để Vua Đen không chạy xuống được rồi! Giờ con đưa chú Xe còn lại lên hàng số 8 để chiếu hết nhé!',
    alexHint:
      'Xe a7 giữ hàng 7 rồi, vậy Xe b2 chỉ việc chạy thẳng lên ô b8 thôi nào!',
    alexExplain:
      'Chiếu hết gọn gàng! Hai chú Xe phối hợp giống chiếc thang máy đẩy Vua Đen vào sát mép bàn cờ.',
    alexRetry:
      'Vua Đen vẫn còn ô chạy đấy! Con đưa chú Xe ở b2 lên tận hàng số 8 nhé.',
  },
  {
    id: 'mate-scholar-classic',
    stage: 'checkmate',
    order: 12,
    title: 'Tượng và Hậu phối hợp',
    difficultyLabel: 'Vừa',
    stars: 3,
    fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
    playerColor: 'w',
    acceptedMoves: ['h5f7'],
    solutionArrow: { from: 'h5', to: 'f7', color: '#059669' },
    hintArrow: { from: 'c4', to: 'f7', color: '#0284C7' },
    alexGoalShort: 'Cho Hậu ăn Tốt f7 có Tượng c4 bảo vệ',
    alexIntro:
      'Đây là đòn chiếu hết kinh điển nổi tiếng nhất cho người mới chơi! Cả Hậu h5 lẫn Tượng c4 đều đang nhìn chằm chằm vào ô f7 yếu ớt.',
    alexHint:
      'Con cho Hậu Trắng từ h5 nhảy chéo vào ăn quân Tốt f7 nhé — chú Tượng c4 sẽ bảo vệ Hậu ngay!',
    alexExplain:
      'Chiếu hết chỉ sau 4 nước! Con vừa giải xong cả 12 bài học của ChessKids rồi — chú Alex rất tự hào về con!',
    alexRetry:
      'Gần thắng rồi! Con nhớ quân Tốt f7 ngay cạnh Vua Đen chỉ có mỗi Vua giữ thôi, thử cho Hậu vào bắt xem!',
  },
];
