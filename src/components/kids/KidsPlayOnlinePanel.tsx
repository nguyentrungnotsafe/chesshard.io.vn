import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Chess } from 'chess.js';
import {
  Check,
  Copy,
  Flag,
  Handshake,
  ListOrdered,
  LogIn,
  RotateCcw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { Chessboard } from '../Chessboard';
import { useApp } from '../../context/AppContext';
import {
  createOnlineRoom,
  findAndJoinOpenWaitingRoom,
  joinRoomByCode,
  pushRoomUpdate,
  subscribeToRoom,
} from '../../services/database';
import type { OnlineRoom, PieceColor, PieceType } from '../../types/chess';
import { TERMINATION_LABELS_VI, TIME_CONTROLS } from '../../utils/constants';
import { evaluateChessGameStatus, reconstructChessGame } from '../../utils/chessRules';
import {
  classifyMoveSoundKind,
  didDrawOfferGetDeclined,
  formatClock,
  playChessSound,
} from '../../utils/sound';

interface KidsPlayOnlinePanelProps {
  onSwitchToAlex: () => void;
}

const KIDS_TIME_OPTIONS = ['10+0', '15+10', 'unlimited'] as const;

function getLastMoveFromUciList(moves?: string[]): { from: string; to: string } | null {
  if (!moves || moves.length === 0) return null;
  const last = moves[moves.length - 1];
  if (!last || last.length < 4) return null;
  return { from: last.slice(0, 2), to: last.slice(2, 4) };
}

function getFenTurn(fen: string, fallback: PieceColor): PieceColor {
  const part = fen.split(' ')[1];
  return part === 'w' || part === 'b' ? part : fallback;
}

export const KidsPlayOnlinePanel: React.FC<KidsPlayOnlinePanelProps> = ({ onSwitchToAlex }) => {
  const { firebaseUser, profile, showToast } = useApp();

  const [timeControlId, setTimeControlId] = useState<(typeof KIDS_TIME_OPTIONS)[number]>('10+0');
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [searching, setSearching] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeRoom, setActiveRoom] = useState<OnlineRoom | null>(null);
  const [whiteClockMs, setWhiteClockMs] = useState(600000);
  const [blackClockMs, setBlackClockMs] = useState(600000);
  const [copied, setCopied] = useState(false);
  const [confirmResign, setConfirmResign] = useState(false);

  const movingRef = useRef(false);
  const lastSoundRef = useRef<{
    roomId: string;
    moveCount: number;
    finished: boolean;
    lastDrawDeclinedAt: number | null;
  } | null>(null);
  const showToastRef = useRef(showToast);

  useEffect(() => {
    showToastRef.current = showToast;
  }, [showToast]);

  const timeOptions = useMemo(
    () =>
      KIDS_TIME_OPTIONS.map((id) => TIME_CONTROLS.find((t) => t.id === id)).filter(
        (t): t is (typeof TIME_CONTROLS)[number] => Boolean(t),
      ),
    [],
  );

  const selectedTime = useMemo(
    () => timeOptions.find((t) => t.id === timeControlId) ?? timeOptions[0],
    [timeControlId, timeOptions],
  );

  const activeRoomId = activeRoom?.id ?? null;
  const currentUid = firebaseUser?.uid ?? null;

  useEffect(() => {
    if (!activeRoomId) return;
    const unsub = subscribeToRoom(
      activeRoomId,
      (room) => {
        if (!room) return;
        const moveCount = room.sanMoves?.length ?? 0;
        const isFinished = room.status === 'finished';
        const prev = lastSoundRef.current;
        const nextDeclinedAt = room.drawDeclinedAt ?? null;

        if (!prev || prev.roomId !== room.id) {
          lastSoundRef.current = {
            roomId: room.id,
            moveCount,
            finished: isFinished,
            lastDrawDeclinedAt: nextDeclinedAt,
          };
        } else {
          if (didDrawOfferGetDeclined(prev.lastDrawDeclinedAt, nextDeclinedAt)) {
            playChessSound('draw_declined', true);
            if (currentUid) {
              const myColor: PieceColor = room.whiteId === currentUid ? 'w' : 'b';
              if (room.drawDeclinedBy && room.drawDeclinedBy !== myColor) {
                showToastRef.current('Bạn cùng chơi muốn đánh tiếp chưa hòa nhé!', 'info');
              }
            }
          }
          if (isFinished && !prev.finished) {
            playChessSound('gameover', true);
          } else if (moveCount > prev.moveCount && currentUid) {
            const myColor: PieceColor = room.whiteId === currentUid ? 'w' : 'b';
            const roomTurn = getFenTurn(room.fen, room.turn);
            if (roomTurn === myColor) {
              const latestSan = room.sanMoves?.[moveCount - 1];
              let inCheck = false;
              try {
                inCheck = new Chess(room.fen).inCheck();
              } catch {
                inCheck = false;
              }
              playChessSound(classifyMoveSoundKind({ san: latestSan, inCheck }), true);
            }
          }
          lastSoundRef.current = {
            roomId: room.id,
            moveCount,
            finished: isFinished,
            lastDrawDeclinedAt: nextDeclinedAt,
          };
        }

        setActiveRoom(room);
        setWhiteClockMs(room.whiteTimeMs);
        setBlackClockMs(room.blackTimeMs);
        if (room.status === 'finished') {
          setConfirmResign(false);
        }
      },
      () => {
        showToastRef.current('Kết nối phòng chơi tạm gián đoạn. Đang đồng bộ lại…', 'error');
      },
    );
    return () => unsub();
  }, [activeRoomId, currentUid]);

  useEffect(() => {
    if (!activeRoom || activeRoom.status !== 'active' || activeRoom.initialSeconds <= 0) return;
    const id = window.setInterval(() => {
      const elapsed = Math.max(0, Date.now() - activeRoom.lastMoveAt);
      if (activeRoom.turn === 'w') {
        setWhiteClockMs(Math.max(0, activeRoom.whiteTimeMs - elapsed));
        setBlackClockMs(activeRoom.blackTimeMs);
      } else {
        setBlackClockMs(Math.max(0, activeRoom.blackTimeMs - elapsed));
        setWhiteClockMs(activeRoom.whiteTimeMs);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [activeRoom]);

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      showToast('Đã sao chép mã phòng!', 'success');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast(`Mã phòng của con là: ${code}`, 'info');
    }
  };

  if (!firebaseUser) {
    return (
      <div className="max-w-xl mx-auto py-8 sm:py-12">
        <div className="bg-white rounded-3xl border border-[#DBEAFE] p-7 sm:p-10 text-center space-y-5 shadow-sm">
          <div className="w-16 h-16 rounded-2xl bg-[#E0F2FE] text-[#0284C7] mx-auto flex items-center justify-center">
            <Users className="w-8 h-8" strokeWidth={1.8} />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A]">
              Đấu giao hữu cùng bạn bè
            </h1>
            <p className="text-[14.5px] leading-relaxed text-[#475569] max-w-md mx-auto">
              Nhờ bố mẹ hoặc tự đăng nhập tài khoản để tạo phòng mời bạn bè vào chơi trực tuyến thật vui nhé!
            </p>
          </div>
          <div className="inline-flex items-center gap-2 text-[13px] font-medium text-[#0369A1]">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Chế độ giao hữu an toàn, không tính điểm áp lực</span>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            <Link
              to="/login"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-[14px] font-semibold min-h-[46px] transition-colors"
            >
              <LogIn className="w-4 h-4" />
              Đăng nhập ngay
            </Link>
            <button
              type="button"
              onClick={onSwitchToAlex}
              className="inline-flex items-center justify-center px-6 py-3 rounded-xl border border-[#BFDBFE] bg-[#F0F9FF] hover:bg-[#E0F2FE] text-[#0369A1] text-[14px] font-semibold min-h-[46px] transition-colors cursor-pointer"
            >
              Đấu cùng HLV Alex trước
            </button>
          </div>
        </div>
      </div>
    );
  }

  const playerName = profile?.displayName || profile?.username || 'Bạn nhỏ';
  const playerRating = profile?.rating ?? 1200;

  const handleCreateRoom = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const room = await createOnlineRoom({
        hostId: firebaseUser.uid,
        hostName: playerName,
        hostRating: playerRating,
        ranked: false,
        category: selectedTime.category,
        timeControlId: selectedTime.id,
        timeControlLabel: selectedTime.label,
        initialSeconds: selectedTime.initialSeconds,
        incrementSeconds: selectedTime.incrementSeconds,
      });
      setActiveRoom(room);
      setWhiteClockMs(room.whiteTimeMs);
      setBlackClockMs(room.blackTimeMs);
      showToast(`Đã tạo phòng! Mã mời: ${room.code}`, 'success');
    } catch {
      setErrorMsg('Chưa tạo được phòng lúc này. Con thử lại sau ít giây nhé.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRoom = async () => {
    if (joinCode.trim().length < 4) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const room = await joinRoomByCode(joinCode, {
        uid: firebaseUser.uid,
        name: playerName,
        rating: playerRating,
      });
      setActiveRoom(room);
      setWhiteClockMs(room.whiteTimeMs);
      setBlackClockMs(room.blackTimeMs);
      showToast('Đã vào bàn cờ cùng bạn rồi!', 'success');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không tìm thấy phòng chơi với mã này.');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickMatch = async () => {
    setSearching(true);
    setErrorMsg(null);
    try {
      const joined = await findAndJoinOpenWaitingRoom({
        uid: firebaseUser.uid,
        name: playerName,
        rating: playerRating,
        category: selectedTime.category,
        ranked: false,
      });
      if (joined) {
        setActiveRoom(joined);
        setWhiteClockMs(joined.whiteTimeMs);
        setBlackClockMs(joined.blackTimeMs);
        showToast('Tìm thấy bạn cùng chơi rồi!', 'success');
        return;
      }
      const created = await createOnlineRoom({
        hostId: firebaseUser.uid,
        hostName: playerName,
        hostRating: playerRating,
        ranked: false,
        category: selectedTime.category,
        timeControlId: selectedTime.id,
        timeControlLabel: selectedTime.label,
        initialSeconds: selectedTime.initialSeconds,
        incrementSeconds: selectedTime.incrementSeconds,
      });
      setActiveRoom(created);
      setWhiteClockMs(created.whiteTimeMs);
      setBlackClockMs(created.blackTimeMs);
      showToast(`Đang mở phòng chờ bạn! Mã: ${created.code}`, 'info');
    } catch {
      setErrorMsg('Chưa ghép cặp được lúc này. Con thử tạo phòng gửi mã cho bạn nhé.');
    } finally {
      setSearching(false);
    }
  };

  const handleOnlineMove = async ({ from, to, promotion }: { from: string; to: string; promotion?: PieceType }) => {
    if (!activeRoom || activeRoom.status !== 'active' || movingRef.current) return false;
    const myColor: PieceColor = activeRoom.whiteId === firebaseUser.uid ? 'w' : 'b';
    const currentTurn = getFenTurn(activeRoom.fen, activeRoom.turn);
    if (currentTurn !== myColor) return false;

    const prevRoom = activeRoom;
    let chess: Chess;
    try {
      chess = reconstructChessGame(activeRoom.moves, activeRoom.fen);
    } catch {
      showToast('Đang đồng bộ lại bàn cờ…', 'error');
      return false;
    }

    let move;
    try {
      move = chess.move({ from, to, ...(promotion ? { promotion } : {}) });
    } catch {
      return false;
    }
    if (!move) return false;

    let st;
    try {
      st = evaluateChessGameStatus(chess);
    } catch {
      st = {
        ended: chess.isGameOver(),
        winner: chess.isCheckmate() ? (chess.turn() === 'w' ? 'b' : 'w') : chess.isGameOver() ? 'draw' : null,
        reason: chess.isCheckmate() ? 'checkmate' : chess.isStalemate() ? 'stalemate' : null,
      } as const;
    }

    const now = Date.now();
    const safeLastMoveAt = Number.isFinite(activeRoom.lastMoveAt) ? activeRoom.lastMoveAt : now;
    const elapsed = Math.max(0, now - safeLastMoveAt);
    const safeInitial = Number.isFinite(activeRoom.initialSeconds) ? activeRoom.initialSeconds : 0;
    const safeInc = Number.isFinite(activeRoom.incrementSeconds) ? activeRoom.incrementSeconds : 0;
    let nextW = Math.max(0, Math.round(Number.isFinite(activeRoom.whiteTimeMs) ? activeRoom.whiteTimeMs : 0));
    let nextB = Math.max(0, Math.round(Number.isFinite(activeRoom.blackTimeMs) ? activeRoom.blackTimeMs : 0));
    if (safeInitial > 0) {
      const incMs = safeInc * 1000;
      if (myColor === 'w') nextW = Math.max(0, nextW - elapsed) + incMs;
      else nextB = Math.max(0, nextB - elapsed) + incMs;
    }

    const nextUci = `${from}${to}${move.promotion ?? promotion ?? ''}`;
    const patch: Partial<OnlineRoom> = {
      fen: chess.fen(),
      pgn: chess.pgn(),
      moves: [...(activeRoom.moves ?? []), nextUci],
      sanMoves: [...(activeRoom.sanMoves ?? []), move.san],
      turn: chess.turn(),
      whiteTimeMs: nextW,
      blackTimeMs: nextB,
      lastMoveAt: now,
      status: st.ended ? 'finished' : 'active',
      result: st.ended
        ? st.winner === 'draw'
          ? 'draw'
          : st.winner === 'w'
          ? 'white_win'
          : 'black_win'
        : 'ongoing',
      terminationReason: st.ended ? st.reason : null,
      drawOfferBy: null,
    };

    movingRef.current = true;
    setActiveRoom({ ...activeRoom, ...patch });
    setWhiteClockMs(nextW);
    setBlackClockMs(nextB);

    playChessSound(
      classifyMoveSoundKind({
        inCheck: chess.inCheck(),
        flags: move.flags,
        captured: move.captured,
        san: move.san,
      }),
      true,
    );

    try {
      await pushRoomUpdate(activeRoom.id, patch);
      return true;
    } catch {
      setActiveRoom(prevRoom);
      setWhiteClockMs(prevRoom.whiteTimeMs);
      setBlackClockMs(prevRoom.blackTimeMs);
      showToast('Chưa gửi được nước đi. Con thử kéo lại nhé.', 'error');
      return false;
    } finally {
      movingRef.current = false;
    }
  };

  if (activeRoom) {
    const myColor: PieceColor = activeRoom.whiteId === firebaseUser.uid ? 'w' : 'b';
    const currentTurn = getFenTurn(activeRoom.fen, activeRoom.turn);
    const isWhiteTurn = currentTurn === 'w';
    const lastMove = getLastMoveFromUciList(activeRoom.moves);
    const opponentName =
      myColor === 'w' ? activeRoom.guestName ?? 'Đang chờ bạn vào…' : activeRoom.hostName;

    const myTurn = activeRoom.status === 'active' && currentTurn === myColor;
    const isFinished = activeRoom.status === 'finished';
    const outcomeText =
      activeRoom.result === 'draw'
        ? 'Hai bạn hòa nhau rồi!'
        : (activeRoom.result === 'white_win' && myColor === 'w') ||
          (activeRoom.result === 'black_win' && myColor === 'b')
        ? 'Chúc mừng con đã thắng ván này!'
        : 'Ván cờ hay lắm! Chơi lại nhé?';

    const sanList = activeRoom.sanMoves ?? [];
    const movePairs: Array<{ num: number; w: string; b?: string }> = [];
    for (let i = 0; i < sanList.length; i += 2) {
      movePairs.push({ num: i / 2 + 1, w: sanList[i], b: sanList[i + 1] });
    }

    return (
      <div className="space-y-5">
        {activeRoom.status === 'waiting' && (
          <div className="bg-white rounded-2xl border border-[#7DD3FC] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
            <div>
              <p className="text-[16px] font-bold text-[#0C4A6E]">Đang chờ bạn cùng chơi vào phòng…</p>
              <p className="text-[13.5px] text-[#475569] mt-0.5">
                Gửi mã mời bên cạnh cho bạn bè để bắt đầu ngay nhé!
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-4 py-2 rounded-xl bg-[#F0F9FF] border border-[#0284C7] font-mono-num text-xl font-extrabold tracking-[0.22em] text-[#0284C7]">
                {activeRoom.code}
              </span>
              <button
                type="button"
                onClick={() => void handleCopyCode(activeRoom.code)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-[13.5px] font-semibold min-h-[44px] cursor-pointer transition-colors"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Đã sao chép' : 'Sao chép mã'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  await pushRoomUpdate(activeRoom.id, {
                    status: 'aborted',
                    result: 'aborted',
                    terminationReason: 'abandoned',
                  }).catch(() => {});
                  setActiveRoom(null);
                }}
                className="px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#475569] text-[13.5px] font-medium min-h-[44px] cursor-pointer"
              >
                Hủy phòng
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          <section className="lg:col-span-7 flex flex-col gap-3">
            <div className="bg-white rounded-2xl border border-[#DBEAFE] p-3 sm:p-5 flex flex-col items-center gap-3 shadow-sm">
              {/* Opponent bar */}
              <div className="w-full max-w-[500px] flex items-center justify-between gap-3 px-1">
                <span className="text-[14.5px] font-bold text-[#0F172A] truncate">
                  {opponentName} ({myColor === 'w' ? 'Đen' : 'Trắng'})
                </span>
                <span
                  className={`font-mono-num text-[14px] font-bold px-3 py-1 rounded-lg border tabular-nums ${
                    (!isWhiteTurn && myColor === 'w') || (isWhiteTurn && myColor === 'b')
                      ? 'bg-[#E0F2FE] border-[#0284C7] text-[#0369A1]'
                      : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B]'
                  }`}
                >
                  {activeRoom.initialSeconds > 0
                    ? formatClock(myColor === 'w' ? blackClockMs : whiteClockMs)
                    : '∞'}
                </span>
              </div>

              <div className="w-full max-w-[500px] mx-auto">
                <Chessboard
                  fen={activeRoom.fen}
                  orientation={myColor}
                  interactive={myTurn}
                  allowedColors={[myColor]}
                  lastMove={lastMove}
                  boardTheme="arctic"
                  pieceStyle="neo"
                  showCoordinates
                  showLegalMoves
                  highlightLastMove
                  autoQueen={false}
                  animationSpeed="normal"
                  sizeClassName="w-full aspect-square"
                  onMove={(m) => {
                    void handleOnlineMove(m);
                  }}
                />
              </div>

              {/* Player bar */}
              <div className="w-full max-w-[500px] flex items-center justify-between gap-3 px-1">
                <span className="text-[14.5px] font-bold text-[#0C4A6E] truncate">
                  {playerName} ({myColor === 'w' ? 'Trắng' : 'Đen'})
                </span>
                <span
                  className={`font-mono-num text-[14px] font-bold px-3 py-1 rounded-lg border tabular-nums ${
                    (isWhiteTurn && myColor === 'w') || (!isWhiteTurn && myColor === 'b')
                      ? 'bg-[#0284C7] border-[#0284C7] text-white'
                      : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B]'
                  }`}
                >
                  {activeRoom.initialSeconds > 0
                    ? formatClock(myColor === 'w' ? whiteClockMs : blackClockMs)
                    : '∞'}
                </span>
              </div>
            </div>
          </section>

          <aside className="lg:col-span-5 flex flex-col gap-5">
            <div className="bg-white rounded-2xl border border-[#DBEAFE] p-5 space-y-4 shadow-sm">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#EFF6FF]">
                <div>
                  <p className="text-[13px] font-medium text-[#475569]">Phòng giao hữu</p>
                  <p className="text-[18px] font-bold text-[#0F172A] font-mono-num tracking-wider">
                    {activeRoom.code}
                  </p>
                </div>
                <div className="text-right text-[13px] text-[#0369A1] font-semibold">
                  {activeRoom.timeControlLabel}
                </div>
              </div>

              <div className="text-[13.5px] text-[#334155]">
                {activeRoom.status === 'waiting'
                  ? 'Hãy gửi mã phòng cho bạn của con để bắt đầu ván cờ.'
                  : isFinished
                  ? `${outcomeText} (${TERMINATION_LABELS_VI[activeRoom.terminationReason ?? ''] ?? 'Hoàn tất'})`
                  : myTurn
                  ? 'Đến lượt con đi rồi!'
                  : `Đang chờ ${opponentName} đi nước tiếp theo…`}
              </div>

              {activeRoom.drawOfferBy && activeRoom.drawOfferBy !== myColor && activeRoom.status === 'active' && (
                <div className="rounded-xl bg-[#FFFBEB] border border-[#FCD34D] p-3.5 space-y-2.5">
                  <p className="text-[13.5px] font-semibold text-[#92400E]">
                    Bạn cùng chơi muốn xin hòa ván này. Con có đồng ý không?
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void pushRoomUpdate(activeRoom.id, {
                          status: 'finished',
                          result: 'draw',
                          terminationReason: 'draw_agreement',
                          drawOfferBy: null,
                        })
                      }
                      className="py-2 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-[13px] font-semibold cursor-pointer min-h-[40px]"
                    >
                      Đồng ý hòa
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const now = Date.now();
                        playChessSound('draw_declined', true);
                        void pushRoomUpdate(activeRoom.id, {
                          drawOfferBy: null,
                          drawDeclinedAt: now,
                          drawDeclinedBy: myColor,
                        });
                      }}
                      className="py-2 rounded-lg bg-white border border-[#CBD5E1] text-[#334155] text-[13px] font-medium cursor-pointer min-h-[40px]"
                    >
                      Chơi tiếp
                    </button>
                  </div>
                </div>
              )}

              {activeRoom.status === 'active' && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    disabled={activeRoom.drawOfferBy === myColor}
                    onClick={() => void pushRoomUpdate(activeRoom.id, { drawOfferBy: myColor })}
                    className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#F0F9FF] border border-[#BFDBFE] text-[#0369A1] text-[13.5px] font-semibold min-h-[44px] disabled:opacity-50 cursor-pointer"
                  >
                    <Handshake className="w-4 h-4" />
                    {activeRoom.drawOfferBy === myColor ? 'Đã xin hòa' : 'Xin hòa'}
                  </button>

                  {!confirmResign ? (
                    <button
                      type="button"
                      onClick={() => setConfirmResign(true)}
                      className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-white border border-[#FECACA] text-[#B91C1C] hover:bg-[#FEF2F2] text-[13.5px] font-semibold min-h-[44px] cursor-pointer"
                    >
                      <Flag className="w-4 h-4" />
                      Nhường ván
                    </button>
                  ) : (
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmResign(false);
                          void pushRoomUpdate(activeRoom.id, {
                            status: 'finished',
                            result: myColor === 'w' ? 'black_win' : 'white_win',
                            terminationReason: 'resignation',
                          });
                        }}
                        className="flex-1 py-2 rounded-xl bg-[#DC2626] text-white text-[12.5px] font-bold min-h-[44px] cursor-pointer"
                      >
                        Chắc chắn
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmResign(false)}
                        className="px-2.5 py-2 rounded-xl border border-[#CBD5E1] text-[#475569] text-[12.5px] font-medium min-h-[44px] cursor-pointer"
                      >
                        Hủy
                      </button>
                    </div>
                  )}
                </div>
              )}

              {isFinished && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveRoom(null);
                    setConfirmResign(false);
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-[14px] font-semibold min-h-[46px] cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                  Tạo hoặc vào ván mới
                </button>
              )}

              <div className="inline-flex items-center gap-1.5 text-[12.5px] text-[#64748B] pt-1">
                <ShieldCheck className="w-4 h-4 text-[#0284C7] shrink-0" />
                <span>Không bật chat tự do để đảm bảo môi trường an toàn cho trẻ.</span>
              </div>
            </div>

            {/* Move list */}
            <div className="bg-white rounded-2xl border border-[#DBEAFE] p-5 space-y-3 shadow-sm">
              <div className="flex items-center gap-2 pb-2 border-b border-[#EFF6FF]">
                <ListOrdered className="w-4 h-4 text-[#0284C7]" />
                <h2 className="text-[15px] font-bold text-[#0F172A]">Biên bản ván cờ</h2>
              </div>
              <div className="max-h-48 overflow-y-auto pr-1 text-[13px] font-mono-num">
                {movePairs.length === 0 ? (
                  <p className="text-[#64748B] font-sans py-3">Chưa có nước đi nào.</p>
                ) : (
                  <div className="space-y-1">
                    {movePairs.map((p) => (
                      <div
                        key={p.num}
                        className="grid grid-cols-12 items-center px-2 py-1 rounded-lg odd:bg-[#F8FAFC]"
                      >
                        <span className="col-span-2 text-[#64748B] tabular-nums">{p.num}.</span>
                        <span className="col-span-5 text-[#0F172A] font-medium">{p.w}</span>
                        <span className="col-span-5 text-[#334155] font-medium">{p.b ?? ''}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </aside>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="space-y-1.5">
        <h1 className="font-display text-2xl sm:text-[30px] font-bold text-[#0F172A] leading-tight">
          Đấu cờ cùng bạn bè
        </h1>
        <p className="text-[14.5px] text-[#475569] max-w-2xl">
          Tạo phòng riêng gửi mã 6 ký tự cho bạn bè, hoặc ghép nhanh một ván cờ giao hữu thật vui và an toàn.
        </p>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-[13.5px] font-medium text-[#B91C1C]">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Create or Quick Match */}
        <div className="bg-white rounded-2xl border border-[#DBEAFE] p-6 space-y-5 shadow-sm">
          <div className="space-y-1">
            <h2 className="text-[18px] font-bold text-[#0F172A]">Tạo phòng &amp; Tìm bạn</h2>
            <p className="text-[13px] text-[#64748B]">Chọn thời gian thoải mái cho hai bạn chơi cùng nhau.</p>
          </div>

          <div className="space-y-2">
            <p className="text-[13px] font-semibold text-[#334155]">Thời gian ván cờ</p>
            <div className="grid grid-cols-3 gap-2">
              {timeOptions.map((tc) => {
                const active = tc.id === timeControlId;
                return (
                  <button
                    key={tc.id}
                    type="button"
                    onClick={() => setTimeControlId(tc.id as (typeof KIDS_TIME_OPTIONS)[number])}
                    className={`py-2.5 px-2 rounded-xl border text-[13px] font-semibold transition-colors cursor-pointer min-h-[44px] ${
                      active
                        ? 'bg-[#0284C7] border-[#0284C7] text-white'
                        : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#334155] hover:bg-[#EFF6FF]'
                    }`}
                  >
                    {tc.id === 'unlimited' ? 'Thoải mái' : tc.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              disabled={busy || searching}
              onClick={() => void handleCreateRoom()}
              className="w-full py-3 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-[14px] font-semibold min-h-[46px] disabled:opacity-50 cursor-pointer transition-colors"
            >
              {busy ? 'Đang tạo phòng…' : 'Tạo phòng mời bạn'}
            </button>
            <button
              type="button"
              disabled={busy || searching}
              onClick={() => void handleQuickMatch()}
              className="w-full py-3 rounded-xl border border-[#BFDBFE] bg-[#F0F9FF] hover:bg-[#E0F2FE] text-[#0369A1] text-[14px] font-semibold min-h-[46px] disabled:opacity-50 cursor-pointer transition-colors"
            >
              {searching ? 'Đang tìm bạn cùng chơi…' : 'Tìm bạn nhanh'}
            </button>
          </div>
        </div>

        {/* Join by code */}
        <div className="bg-white rounded-2xl border border-[#DBEAFE] p-6 flex flex-col justify-between gap-5 shadow-sm">
          <div className="space-y-4">
            <div className="space-y-1">
              <h2 className="text-[18px] font-bold text-[#0F172A]">Vào phòng bằng mã</h2>
              <p className="text-[13px] text-[#64748B]">
                Nhập mã 6 ký tự mà bạn của con đã gửi để vào ngay bàn cờ nhé.
              </p>
            </div>

            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              maxLength={8}
              placeholder="VD: AB12CD"
              aria-label="Mã phòng mời"
              className="w-full rounded-xl border-2 border-[#BFDBFE] focus:border-[#0284C7] bg-[#F8FAFC] px-4 py-3 text-center font-mono-num text-2xl font-bold tracking-[0.26em] text-[#0C4A6E] uppercase focus:outline-none min-h-[54px]"
            />
          </div>

          <button
            type="button"
            disabled={busy || joinCode.trim().length < 4}
            onClick={() => void handleJoinRoom()}
            className="w-full py-3 rounded-xl bg-[#0C4A6E] hover:bg-[#075985] text-white text-[14px] font-semibold min-h-[46px] disabled:opacity-40 cursor-pointer transition-colors"
          >
            Vào phòng ngay
          </button>
        </div>
      </div>

      <div className="inline-flex items-center gap-2 text-[13px] text-[#475569]">
        <ShieldCheck className="w-4 h-4 text-[#0284C7] shrink-0" />
        <span>Chế độ giao hữu miễn phí áp lực điểm số và không mở trò chuyện tự do để bảo vệ trẻ em.</span>
      </div>
    </div>
  );
};
