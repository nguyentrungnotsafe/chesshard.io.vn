import type { PieceColor, PieceType } from '../types/chess';
import {
  BEGINNER_EXTRA_LESSONS,
  OPENING_EXTRA_LESSONS,
} from './trungLessonsBeginnerOpening';
import {
  ENDGAME_EXTRA_LESSONS,
  TACTICS_EXTRA_LESSONS,
} from './trungLessonsTacticsEndgame';

export type LessonStageId = 'beginner' | 'opening' | 'tactics' | 'endgame';

export interface LessonArrow {
  from: string;
  to: string;
  role: 'best' | 'threat' | 'plan' | 'blunder';
}

export interface LessonStep {
  id: string;
  prompt: string;
  hint: string;
  expectedMoves: Array<{ from: string; to: string; promotion?: PieceType; sanLabel: string }>;
  replyAfterMove?: { from: string; to: string; promotion?: PieceType };
  successText: string;
  arrows?: LessonArrow[];
}

export interface TrungLesson {
  id: string;
  stage: LessonStageId;
  stageTitle: string;
  order: number;
  title: string;
  durationLabel: string;
  goal: string;
  orientation: PieceColor;
  initialFen: string;
  introText: string;
  introArrows?: LessonArrow[];
  steps: LessonStep[];
}

export const LESSON_STAGES: Array<{ id: LessonStageId; title: string; subtitle: string }> = [
  {
    id: 'beginner',
    title: 'Giai đoạn 1 · Nhập môn',
    subtitle: 'Nguyên tắc vàng cho mọi ván cờ vững chắc',
  },
  {
    id: 'opening',
    title: 'Giai đoạn 2 · Khai cuộc',
    subtitle: 'Chiếm ưu thế sớm và hóa giải bẫy cơ bản',
  },
  {
    id: 'tactics',
    title: 'Giai đoạn 3 · Chiến thuật trung cuộc',
    subtitle: 'Nhận diện các đòn phối hợp quyết định',
  },
  {
    id: 'endgame',
    title: 'Giai đoạn 4 · Tàn cuộc thực chiến',
    subtitle: 'Chuyển hóa ưu thế thành chiến thắng trọn vẹn',
  },
];

const CORE_LESSONS: TrungLesson[] = [
  // Stage 1: Beginner (1..3)
  {
    id: 'control-center',
    stage: 'beginner',
    stageTitle: 'Giai đoạn 1 · Nhập môn',
    order: 1,
    title: 'Kiểm soát trung tâm',
    durationLabel: '2 phút',
    goal: 'Đưa Tốt chiếm lĩnh ô trung tâm e4 để mở đường cho Tượng và Hậu.',
    orientation: 'w',
    initialFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    introText:
      'Chào bạn, mình là Trung. Nguyên tắc đầu tiên trong cờ vua là chiếm lĩnh bốn ô trung tâm. Bạn hãy đi nước tốt mở màn mạnh mẽ để giải phóng đường cho Tượng và Hậu nhé.',
    introArrows: [{ from: 'e2', to: 'e4', role: 'plan' }],
    steps: [
      {
        id: 'step-1',
        prompt: 'Đi một nước Tốt chiếm trung tâm (e4 hoặc d4).',
        hint: 'Bạn thử đẩy tốt trước mặt Vua từ e2 lên e4 nhé.',
        expectedMoves: [
          { from: 'e2', to: 'e4', sanLabel: 'e4' },
          { from: 'd2', to: 'd4', sanLabel: 'd4' },
        ],
        successText:
          'Tuyệt vời! Nước tốt trung tâm giúp bạn kiểm soát không gian và mở chéo cho Tượng phát triển ngay lượt sau.',
        arrows: [{ from: 'e4', to: 'd5', role: 'best' }],
      },
    ],
  },
  {
    id: 'develop-knight',
    stage: 'beginner',
    stageTitle: 'Giai đoạn 1 · Nhập môn',
    order: 2,
    title: 'Phát triển Mã tích cực',
    durationLabel: '2 phút',
    goal: 'Đưa Mã ra ô tự nhiên f3 để tấn công tốt e5 và chuẩn bị nhập thành.',
    orientation: 'w',
    initialFen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
    introText:
      'Sau khi hai bên mở tốt trung tâm, bây giờ là lúc đưa các quân nhẹ ra tham chiến. Bạn hãy phát triển Mã cánh vua để vừa gây áp lực lên tốt e5, vừa dọn đường nhập thành.',
    introArrows: [{ from: 'g1', to: 'f3', role: 'plan' }],
    steps: [
      {
        id: 'step-1',
        prompt: 'Phát triển Mã cánh vua tấn công tốt e5.',
        hint: 'Mã từ g1 nhảy lên f3 sẽ kiểm soát ngay e5 và d4.',
        expectedMoves: [{ from: 'g1', to: 'f3', sanLabel: 'Nf3' }],
        successText:
          'Chính xác lắm! Mã ở f3 vừa tấn công tốt đen e5, vừa bảo vệ trung tâm và giúp cánh vua sẵn sàng nhập thành.',
        arrows: [{ from: 'f3', to: 'e5', role: 'best' }],
      },
    ],
  },
  {
    id: 'castle-safety',
    stage: 'beginner',
    stageTitle: 'Giai đoạn 1 · Nhập môn',
    order: 3,
    title: 'Nhập thành an toàn',
    durationLabel: '2 phút',
    goal: 'Đưa Vua vào góc an toàn và kích hoạt Xe cánh vua.',
    orientation: 'w',
    initialFen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
    introText:
      'Cánh vua của bạn đã thoáng sạch giữa Vua và Xe. Đừng giữ Vua ở trung tâm quá lâu nhé, bạn hãy thực hiện nước nhập thành ngắn để Vua thật an toàn.',
    introArrows: [{ from: 'e1', to: 'g1', role: 'plan' }],
    steps: [
      {
        id: 'step-1',
        prompt: 'Thực hiện nhập thành ngắn (O-O).',
        hint: 'Kéo hoặc bấm Vua từ e1 sang g1, Xe h1 sẽ tự nhảy sang f1.',
        expectedMoves: [{ from: 'e1', to: 'g1', sanLabel: 'O-O' }],
        successText:
          'Làm tốt lắm! Chỉ trong một nước đi, Vua bạn đã ẩn sau bức tường tốt vững chắc còn Xe sẵn sàng tiến ra cột trung tâm.',
        arrows: [{ from: 'f1', to: 'e1', role: 'best' }],
      },
    ],
  },

  // Stage 2: Opening (26..28)
  {
    id: 'italian-game',
    stage: 'opening',
    stageTitle: 'Giai đoạn 2 · Khai cuộc',
    order: 26,
    title: 'Khai cuộc Ý (Italian Game)',
    durationLabel: '3 phút',
    goal: 'Đưa Tượng lên c4 ngắm trực tiếp vào điểm yếu f7 của Đen.',
    orientation: 'w',
    initialFen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
    introText:
      'Khai cuộc Ý là lựa chọn rất kinh điển và dễ học. Ô yếu nhất của Đen ở đầu ván là f7 vì chỉ có mỗi Vua bảo vệ. Bạn hãy phát triển Tượng lên ô c4 để nhắm thẳng vào đó.',
    introArrows: [{ from: 'f1', to: 'c4', role: 'plan' }],
    steps: [
      {
        id: 'step-1',
        prompt: 'Đi Tượng tạo hình thành khai cuộc Ý.',
        hint: 'Di chuyển Tượng trắng từ f1 lên ô c4.',
        expectedMoves: [{ from: 'f1', to: 'c4', sanLabel: 'Bc4' }],
        successText:
          'Chuẩn bài rồi! Tượng ở c4 gây sức ép dài hạn lên điểm f7 và mở đường để bạn nhập thành ngay ở nước tiếp theo.',
        arrows: [{ from: 'c4', to: 'f7', role: 'threat' }],
      },
    ],
  },
  {
    id: 'defend-scholars-mate',
    stage: 'opening',
    stageTitle: 'Giai đoạn 2 · Khai cuộc',
    order: 27,
    title: 'Phá bẫy chiếu hết sớm',
    durationLabel: '3 phút',
    goal: 'Bình tĩnh chặn đường tấn công của Hậu Trắng vào ô f7.',
    orientation: 'b',
    initialFen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3',
    introText:
      'Ở đây bạn cầm quân Đen. Trắng vừa đưa Hậu lên h5 và Tượng ở c4 đang cùng nhắm vào ô f7, dọa chiếu hết ngay nước sau! Hãy bình tĩnh tìm nước vừa chặn đường Hậu, vừa đuổi Hậu đối thủ.',
    introArrows: [
      { from: 'h5', to: 'f7', role: 'threat' },
      { from: 'c4', to: 'f7', role: 'threat' },
    ],
    steps: [
      {
        id: 'step-1',
        prompt: 'Chặn đứng mối đe dọa Qxf7# của Trắng.',
        hint: 'Đẩy tốt từ g7 lên g6 để chắn đường Hậu Trắng và tấn công lại Hậu.',
        expectedMoves: [{ from: 'g7', to: 'g6', sanLabel: 'g6' }],
        successText:
          'Rất tỉnh táo! Nước g6 hóa giải hoàn toàn nguy cơ chiếu hết và buộc Hậu Trắng phải lui về, giúp bạn giữ nhịp phát triển.',
        arrows: [{ from: 'g6', to: 'h5', role: 'best' }],
      },
    ],
  },
  {
    id: 'anti-sicilian-open',
    stage: 'opening',
    stageTitle: 'Giai đoạn 2 · Khai cuộc',
    order: 28,
    title: 'Mở trung tâm chống Sicilian',
    durationLabel: '3 phút',
    goal: 'Tranh chấp không gian ngay lập tức bằng đòn đột phá d4.',
    orientation: 'w',
    initialFen: 'rnbqkbnr/pp2pppp/3p4/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 3',
    introText:
      'Khi Đen đáp trả bằng phòng thủ Sicilian, bạn đã phát triển Mã f3 rất tốt rồi. Giờ hãy mở rộng mặt trận ở trung tâm bằng cách thách thức ngay con tốt c5 của Đen.',
    introArrows: [{ from: 'd2', to: 'd4', role: 'plan' }],
    steps: [
      {
        id: 'step-1',
        prompt: 'Mở trung tâm theo hướng Sicilian Mở.',
        hint: 'Đẩy tốt d2 lên d4 để đổi lấy thế trận thoáng và phát triển nhanh.',
        expectedMoves: [{ from: 'd2', to: 'd4', sanLabel: 'd4' }],
        successText:
          'Rất dứt khoát! Sau khi hai bên đổi tốt ở d4, các quân của bạn sẽ có rất nhiều đường thoáng để tấn công.',
        arrows: [{ from: 'd4', to: 'c5', role: 'best' }],
      },
    ],
  },

  // Stage 3: Tactics (51..53)
  {
    id: 'knight-fork',
    stage: 'tactics',
    stageTitle: 'Giai đoạn 3 · Chiến thuật trung cuộc',
    order: 51,
    title: 'Đòn chĩa đôi bằng Mã',
    durationLabel: '3 phút',
    goal: 'Dùng Mã chiếu Vua đồng thời tấn công Xe đối phương.',
    orientation: 'w',
    initialFen: 'r3k3/8/8/3N4/8/8/8/4K3 w q - 0 1',
    introText:
      'Mã là bậc thầy của những cú đánh đôi bất ngờ. Trong thế cờ này, Vua Đen và Xe Đen đang đứng rất đẹp để bạn thực hiện một cú chĩa đôi. Hãy tìm ô đứng vàng cho Mã trắng nhé.',
    introArrows: [{ from: 'd5', to: 'c7', role: 'plan' }],
    steps: [
      {
        id: 'step-1',
        prompt: 'Đi Mã chiếu Vua và bắt Xe Đen cùng lúc.',
        hint: 'Thử đưa Mã từ d5 nhảy lên c7 xem nào.',
        expectedMoves: [{ from: 'd5', to: 'c7', sanLabel: 'Nc7+' }],
        successText:
          'Xuất sắc! Vua Đen bắt buộc phải tránh đòn chiếu, còn chiếc Xe ở a8 sẽ thuộc về bạn ở nước tiếp theo.',
        arrows: [
          { from: 'c7', to: 'e8', role: 'best' },
          { from: 'c7', to: 'a8', role: 'best' },
        ],
      },
    ],
  },
  {
    id: 'bishop-pin',
    stage: 'tactics',
    stageTitle: 'Giai đoạn 3 · Chiến thuật trung cuộc',
    order: 52,
    title: 'Đòn ghim bằng Tượng',
    durationLabel: '3 phút',
    goal: 'Ghim Mã Đen vào thẳng Vua trên đường chéo lớn b5–e8 để khóa chặt quân phòng ngự.',
    orientation: 'w',
    initialFen: '4k3/8/2n5/8/8/8/8/4KB2 w - - 0 1',
    introText:
      'Khi một quân đứng chắn trước Vua trên cùng đường chéo, chúng ta có thể ghim cứng nó khiến nó không thể di chuyển hợp lệ. Bạn hãy đưa Tượng lên ô b5 để ghim chặt Mã Đen vào Vua nhé.',
    introArrows: [{ from: 'f1', to: 'b5', role: 'plan' }],
    steps: [
      {
        id: 'step-1',
        prompt: 'Đưa Tượng lên ghim Mã Đen c6 vào Vua e8.',
        hint: 'Di chuyển Tượng trắng từ f1 lên ô b5 để khóa đường chéo b5–e8.',
        expectedMoves: [{ from: 'f1', to: 'b5', sanLabel: 'Bb5' }],
        successText:
          'Rất chuẩn xác! Mã Đen ở c6 giờ bị ghim tuyệt đối vào Vua e8 và không được phép di chuyển rời khỏi đường chéo đó nữa.',
        arrows: [
          { from: 'b5', to: 'c6', role: 'best' },
          { from: 'c6', to: 'e8', role: 'threat' },
        ],
      },
    ],
  },
  {
    id: 'rook-skewer',
    stage: 'tactics',
    stageTitle: 'Giai đoạn 3 · Chiến thuật trung cuộc',
    order: 53,
    title: 'Đòn xiên bằng Xe',
    durationLabel: '3 phút',
    goal: 'Chiếu Vua Đen từ cột hoặc hàng ngang để giành Hậu đứng phía sau.',
    orientation: 'w',
    initialFen: '4k2q/8/8/8/8/8/8/R3K3 w - - 0 1',
    introText:
      'Đòn xiên ngược với đòn ghim: lần này Vua đứng trước và quân giá trị cao là Hậu đứng phía sau trên hàng tám. Bạn hãy đưa Xe lên chiếu Vua để buộc Vua nhường chỗ cho bạn bắt Hậu.',
    introArrows: [{ from: 'a1', to: 'a8', role: 'plan' }],
    steps: [
      {
        id: 'step-1',
        prompt: 'Thực hiện đòn xiên trên hàng 8.',
        hint: 'Đưa Xe từ a1 thẳng lên a8 để chiếu Vua Đen.',
        expectedMoves: [{ from: 'a1', to: 'a8', sanLabel: 'Ra8+' }],
        successText:
          'Đòn xiên đẹp mắt! Vua Đen phải chạy khỏi hàng tám và bạn dễ dàng thu về chiếc Hậu của đối thủ.',
        arrows: [
          { from: 'a8', to: 'e8', role: 'best' },
          { from: 'e8', to: 'h8', role: 'threat' },
        ],
      },
    ],
  },

  // Stage 4: Endgame (76..78; 79..100 come from ENDGAME_EXTRA_LESSONS)
  {
    id: 'king-opposition',
    stage: 'endgame',
    stageTitle: 'Giai đoạn 4 · Tàn cuộc thực chiến',
    order: 76,
    title: 'Đẩy tốt thông có Vua yểm trợ',
    durationLabel: '3 phút',
    goal: 'Tiến Vua lên chiếm ô then chốt mở đường phong cấp.',
    orientation: 'w',
    initialFen: '4k3/8/8/4P3/4K3/8/8/8 w - - 0 1',
    introText:
      'Trong tàn cuộc tốt, Vua trở thành quân tấn công mạnh nhất. Đừng vội đẩy tốt lên ngay mà hãy để Vua dẫn đường, chiếm vị trí tích cực để đẩy lùi Vua Đen.',
    introArrows: [{ from: 'e4', to: 'd5', role: 'plan' }],
    steps: [
      {
        id: 'step-1',
        prompt: 'Tiến Vua lên trước con tốt để giành không gian.',
        hint: 'Đi Vua lên d5 hoặc f5 để đi trước con tốt e5.',
        expectedMoves: [
          { from: 'e4', to: 'd5', sanLabel: 'Kd5' },
          { from: 'e4', to: 'f5', sanLabel: 'Kf5' },
        ],
        successText:
          'Kỹ thuật tàn cuộc chuẩn xác lắm! Khi Vua đứng trước Tốt, bạn nắm quyền kiểm soát đường phong cấp rất dễ dàng.',
      },
    ],
  },
  {
    id: 'back-rank-mate',
    stage: 'endgame',
    stageTitle: 'Giai đoạn 4 · Tàn cuộc thực chiến',
    order: 77,
    title: 'Chiếu hết hàng cuối',
    durationLabel: '2 phút',
    goal: 'Tận dụng bức tường tốt tự nhốt Vua của Đen để chiếu hết ngay.',
    orientation: 'w',
    initialFen: '6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1',
    introText:
      'Một đòn kết thúc kinh điển rất hay gặp trong thực chiến: Vua Đen bị kẹt sau chính ba con tốt của mình và không có ô thở nào. Bạn hãy tung đòn kết liễu nhé.',
    introArrows: [{ from: 'e1', to: 'e8', role: 'plan' }],
    steps: [
      {
        id: 'step-1',
        prompt: 'Chiếu hết Vua Đen trên hàng cuối.',
        hint: 'Đưa Xe từ e1 lao thẳng lên e8.',
        expectedMoves: [{ from: 'e1', to: 'e8', sanLabel: 'Re8#' }],
        successText:
          'Chiếu hết tuyệt đẹp! Hãy luôn nhớ mở một ô thoát cho Vua mình ở tàn cuộc để tránh dính đòn tương tự nhé.',
        arrows: [{ from: 'e8', to: 'g8', role: 'best' }],
      },
    ],
  },
  {
    id: 'end-two-rooks-mate',
    stage: 'endgame',
    stageTitle: 'Giai đoạn 4 · Tàn cuộc thực chiến',
    order: 78,
    title: 'Chiếu hết thang bằng hai Xe',
    durationLabel: '2 phút',
    goal: 'Phối hợp hai Xe cắt đứt đường rút của Vua Đen và chiếu hết gọn gàng.',
    orientation: 'w',
    initialFen: '4k3/R7/8/8/8/8/8/1R4K1 w - - 0 1',
    introText:
      'Xe ở a7 đã cắt hoàn toàn hàng bảy nên Vua Đen chỉ còn kẹt lại trên hàng tám. Bạn hãy đưa chiếc Xe còn lại lên hàng tám để khép màn chiếu hết kiểu bậc thang nhé.',
    introArrows: [{ from: 'b1', to: 'b8', role: 'plan' }],
    steps: [
      {
        id: 'step-1',
        prompt: 'Tung nước chiếu hết bậc thang trên hàng 8.',
        hint: 'Đưa Xe từ b1 thẳng lên b8 để khóa chặt Vua Đen.',
        expectedMoves: [{ from: 'b1', to: 'b8', sanLabel: 'Rb8#' }],
        successText:
          'Rất gọn gàng! Hai Xe phối hợp theo bậc thang khiến Vua đối phương không thể thoát xuống hàng bảy hay tránh chiếu trên hàng tám.',
        arrows: [
          { from: 'b8', to: 'e8', role: 'best' },
          { from: 'a7', to: 'e7', role: 'threat' },
        ],
      },
    ],
  },
];

export const TRUNG_LESSONS: TrungLesson[] = [
  ...CORE_LESSONS,
  ...BEGINNER_EXTRA_LESSONS,
  ...OPENING_EXTRA_LESSONS,
  ...TACTICS_EXTRA_LESSONS,
  ...ENDGAME_EXTRA_LESSONS,
].sort((a, b) => a.order - b.order);

export function loadCompletedLessons(uid: string | undefined): string[] {
  try {
    const key = `ch_trung_lessons_${uid || 'guest'}`;
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveCompletedLessons(uid: string | undefined, ids: string[]): void {
  try {
    const key = `ch_trung_lessons_${uid || 'guest'}`;
    window.localStorage.setItem(key, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // ignore quota errors
  }
}
