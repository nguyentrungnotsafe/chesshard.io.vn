import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Loader2, Send } from 'lucide-react';
import type { TrungArrow } from '../../services/trungService';
import type { TrungVoiceState } from '../../hooks/useTrungVoice';
import { CoachTrungAvatar, VoiceControlButton } from '../CoachTrungAvatar';

export interface TrungChatMessage {
  id: string;
  role: 'coach' | 'user';
  text: string;
  source?: 'gemini' | 'stockfish_local' | 'lesson';
  arrows?: TrungArrow[];
  timestamp: number;
}

interface TrungChatPanelProps {
  messages: TrungChatMessage[];
  isCoachThinking: boolean;
  chatError: string | null;
  quickPrompts: string[];
  voiceState: TrungVoiceState;
  onSendMessage: (text: string) => void;
  onShowArrows: (arrows: TrungArrow[]) => void;
  onDismissError?: () => void;
  placeholder?: string;
}

export const TrungChatPanel: React.FC<TrungChatPanelProps> = ({
  messages,
  isCoachThinking,
  chatError,
  quickPrompts,
  voiceState,
  onSendMessage,
  onShowArrows,
  onDismissError,
  placeholder = 'Hỏi anh Trung về nước đi hoặc kế hoạch...',
}) => {
  const [input, setInput] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, isCoachThinking]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = input.trim();
    if (!clean || isCoachThinking) return;
    setInput('');
    onSendMessage(clean);
  };

  return (
    <div className="flex flex-col flex-1 min-h-[280px] max-h-[500px] lg:max-h-[560px]">
      {/* Scrollable conversation */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto ch-scroll space-y-4 pr-1 py-2">
        {messages.map((msg) => {
          const isCoach = msg.role === 'coach';
          const isThisActive = voiceState.activeText === msg.text.trim();
          return (
            <div
              key={msg.id}
              className={`flex gap-2.5 ${isCoach ? 'items-start' : 'justify-end'}`}
            >
              {isCoach && (
                <CoachTrungAvatar
                  size={30}
                  speaking={isThisActive && voiceState.isSpeaking}
                />
              )}

              <div
                className={`min-w-0 max-w-[88%] rounded-[8px] px-3.5 py-2.5 text-[13.5px] leading-[1.6] ${
                  isCoach
                    ? 'bg-[#111724] border border-white/[0.08] text-[#E6E4DF]'
                    : 'bg-[#1D72F3]/18 border border-[#4092FF]/35 text-[#F2F0EC]'
                }`}
              >
                <p className="whitespace-pre-wrap break-words">{msg.text}</p>

                {isCoach && (
                  <div className="mt-2 pt-2 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-[#6E7786]">
                      {msg.source === 'gemini'
                        ? 'HLV Trung · Gemini'
                        : msg.source === 'lesson'
                        ? 'Bài học thực hành'
                        : 'Stockfish 19 cục bộ'}
                      {isThisActive && voiceState.voiceSource === 'browser' && ' · Giọng trình duyệt'}
                    </span>

                    <div className="flex items-center gap-2">
                      {msg.arrows && msg.arrows.length > 0 && (
                        <button
                          type="button"
                          onClick={() => onShowArrows(msg.arrows!)}
                          className="inline-flex items-center gap-1 text-[11.5px] text-[#6BB0FF] hover:text-[#98C8FF] whitespace-nowrap cursor-pointer"
                        >
                          Xem mũi tên
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                      )}
                      <VoiceControlButton
                        text={msg.text}
                        isThisActive={isThisActive}
                        isLoading={voiceState.isLoading}
                        isSpeaking={voiceState.isSpeaking}
                        onPlay={() => voiceState.speak(msg.text, { force: true })}
                        onStop={voiceState.stop}
                        compact
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {isCoachThinking && (
          <div className="flex items-start gap-2.5">
            <CoachTrungAvatar size={30} />
            <div className="rounded-[8px] px-3.5 py-2.5 bg-[#111724] border border-white/[0.08] text-[13px] text-[#8E97A6] inline-flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#4092FF]" />
              <span>Anh Trung đang xem thế cờ...</span>
            </div>
          </div>
        )}
      </div>

      {/* Honest error alert (chat or voice) */}
      {(chatError || voiceState.error) && (
        <div className="mt-2 rounded-[6px] border border-[#E0B354]/30 bg-[#1B160C]/70 px-3 py-2 text-[12px] text-[#E8C97F] flex items-start justify-between gap-2">
          <span>{chatError || voiceState.error}</span>
          <button
            type="button"
            onClick={() => {
              onDismissError?.();
              voiceState.clearError();
            }}
            className="text-[#E8C97F]/70 hover:text-[#F2F0EC] text-[11px] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Quick prompt suggestions */}
      {quickPrompts.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {quickPrompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={isCoachThinking}
              onClick={() => onSendMessage(prompt)}
              className="text-[12px] text-[#9EBCE8] hover:text-[#F2F0EC] border border-white/[0.09] hover:border-[#4092FF]/50 rounded-[6px] px-2.5 py-1.5 transition-colors whitespace-nowrap disabled:opacity-45 cursor-pointer"
            >
              {prompt}
            </button>
          ))}
        </div>
      )}

      {/* Message input */}
      <form onSubmit={handleSubmit} className="mt-3 pt-3 border-t border-white/[0.08] flex items-center gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={placeholder}
          disabled={isCoachThinking}
          className="flex-1 min-w-0 bg-[#0A0E16] border border-white/[0.1] focus:border-[#4092FF] rounded-[6px] px-3 py-2.5 text-[13.5px] text-[#F2F0EC] placeholder:text-[#5F6878] focus:outline-none transition-colors"
        />
        <button
          type="submit"
          disabled={!input.trim() || isCoachThinking}
          aria-label="Gửi câu hỏi cho HLV Trung"
          className="ch-btn-primary rounded-[6px] px-3.5 py-2.5 inline-flex items-center justify-center min-h-[42px] min-w-[42px] disabled:opacity-40 cursor-pointer shrink-0"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};
