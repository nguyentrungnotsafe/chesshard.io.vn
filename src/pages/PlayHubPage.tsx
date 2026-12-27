import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

export const PlayHubPage: React.FC = () => {
  const modes = [
    {
      index: '01',
      to: '/play/ai',
      title: 'Đấu với máy — Stockfish 19',
      meta: '16 cấp độ · WebAssembly',
      desc: 'Lựa chọn từ 200 đến 4000+ EXTREME với gợi ý nước đi, đi lại, đồng hồ tùy chỉnh và lưu tự động.',
      cta: 'Chọn cấp độ',
      accent: 'text-[#6BB0FF]',
    },
    {
      index: '02',
      to: '/coach-trung',
      title: 'Huấn luyện viên Trung',
      meta: 'Giọng nam tiếng Việt · Bài học & Phân tích',
      desc: 'Đấu cờ cùng Trung, học lộ trình 100 bài từ cơ bản đến tàn cuộc, nghe giải thích bằng giọng nam ấm áp và vẽ mũi tên trực quan.',
      cta: 'Vào học cùng Trung',
      accent: 'text-[#6BB0FF]',
    },
    {
      index: '03',
      to: '/play/ai?level=16',
      title: 'Thử thách 4000+ Extreme',
      meta: 'Không giới hạn sức mạnh',
      desc: 'Đối đầu trực diện Stockfish 19 mở khóa toàn sức ngay trên trình duyệt, chạy hoàn toàn bằng Web Worker.',
      cta: 'Vào thử thách',
      accent: 'text-[#CBB47E]',
    },
    {
      index: '04',
      to: '/play/online',
      title: 'Đấu trường trực tuyến',
      meta: 'Xếp hạng ELO · Phòng riêng',
      desc: 'Ghép cặp tự động với kỳ thủ thực, tạo mã phòng mời bạn bè, thi đấu giao hữu hoặc tính điểm ELO.',
      cta: 'Mở sảnh',
      accent: 'text-[#6BB0FF]',
    },
    {
      index: '05',
      to: '/play/local',
      title: 'Hai kỳ thủ cùng máy',
      meta: 'Đối kháng trực tiếp',
      desc: 'Thi đấu cùng bạn bè trên một thiết bị duy nhất với tùy chọn tự động xoay bàn cờ sau mỗi lượt đi.',
      cta: 'Bắt đầu ván',
      accent: 'text-[#6BB0FF]',
    },
    {
      index: '06',
      to: '/analysis',
      title: 'Phòng phân tích & Bàn cờ tự do',
      meta: 'FEN / PGN · AI Coach tiếng Việt',
      desc: 'Nhập biên bản PGN hoặc thế cờ FEN, xem đánh giá từng nước bằng Stockfish 19 và giải thích chuyên sâu.',
      cta: 'Mở phòng phân tích',
      accent: 'text-[#6BB0FF]',
    },
  ];

  return (
    <div className="max-w-5xl space-y-10">
      <header className="space-y-2 pb-7 border-b border-white/[0.08]">
        <p className="text-[11px] uppercase tracking-[0.24em] text-[#6E7786]">
          Chọn thể thức thi đấu
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#F2F0EC] leading-[1.08]">
          Phòng cờ <span className="text-[#DDE9FA]">ChessHard</span>
        </h1>
        <p className="text-[14px] text-[#8E97A6] max-w-xl pt-1">
          Mọi ván đấu tuân thủ đầy đủ luật quốc tế FIDE và được kiểm chứng nghiêm ngặt qua chess.js.
        </p>
      </header>

      <div className="divide-y divide-white/[0.08] border-b border-white/[0.08]">
        {modes.map((m) => (
          <Link
            key={m.index}
            to={m.to}
            className="group py-7 sm:py-8 grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-8 items-start md:items-center transition-colors hover:bg-white/[0.015] -mx-3 px-3 rounded-[6px]"
          >
            <div className="md:col-span-1">
              <span className={`font-display text-2xl font-medium tabular-nums ${m.index === '02' ? 'text-[#CBB47E]' : 'text-[#5C6574] group-hover:text-[#6BB0FF]'} transition-colors`}>
                {m.index}
              </span>
            </div>

            <div className="md:col-span-4 space-y-1">
              <h2 className="font-display text-2xl sm:text-[26px] font-semibold text-[#F2F0EC] group-hover:text-[#DDE9FA] leading-tight transition-colors">
                {m.title}
              </h2>
              <p className="text-[11px] uppercase tracking-[0.16em] text-[#6E7786]">{m.meta}</p>
            </div>

            <p className="md:col-span-5 text-[13.5px] text-[#8E97A6] leading-relaxed">
              {m.desc}
            </p>

            <div className="md:col-span-2 flex md:justify-end">
              <span
                className={`inline-flex items-center gap-1.5 text-[13px] font-medium whitespace-nowrap ${m.accent} group-hover:gap-2.5 transition-all`}
              >
                {m.cta}
                <ArrowRight className="w-4 h-4" />
              </span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
};
