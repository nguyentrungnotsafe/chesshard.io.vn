import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Chess } from 'chess.js';
import { Copy, Flag, Handshake, ShieldAlert, Swords } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  createOnlineRoom,
  enterMatchmaking,
  findAndJoinOpenWaitingRoom,
  joinRoomByCode,
  leaveMatchmaking,
  pushRoomUpdate,
  subscribeToRoom,
} from '../services/database';
import type { OnlineRoom, PieceColor, PieceType, SavedGame } from '../types/chess';
import { TERMINATION_LABELS_VI, TIME_CONTROLS } from '../utils/constants';
import { evaluateChessGameStatus } from '../utils/chessRules';
import { classifyMoveSoundKind, formatClock, playChessSound, preloadChessSounds } from '../utils/sound';
import { Chessboard } from '../components/Chessboard';
import { GameResultModal } from '../components/GameResultModal';

export const PlayOnlinePage: React.FC = () => {
  const { firebaseUser, profile, settings, recordCompletedGame, showToast } = useApp();
  const navigate = useNavigate();

  const [timeControlId, setTimeControlId] = useState('5+0');
  const [ranked, setRanked] = useState(true);
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [searching, setSearching] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeRoom, setActiveRoom] = useState<OnlineRoom | null>(null);
  const [completedGame, setCompletedGame] = useState<SavedGame | null>(null);
  const [whiteClockMs, setWhiteClockMs] = useState(300000);
  const [blackClockMs, setBlackClockMs] = useState(300000);
  const savedEndRef = useRef<string | null>(null);
  const lastRoomSoundRef = useRef<{ roomId: string; moveCount: number; finished: boolean } | null>(null);

  const selectedTime = useMemo(
    () => TIME_CONTROLS.find((t) => t.id === timeControlId) ?? TIME_CONTROLS[5],
    [timeControlId],
  );

  useEffect(() => {
    if (settings.soundEnabled) {
      void preloadChessSounds();
    }
  }, [settings.soundEnabled]);

  // Subscribe live to active room via Firestore onSnapshot
  useEffect(() => {
    if (!activeRoom?.id) return;
    const unsub = subscribeToRoom(activeRoom.id, (room) => {
      if (!room) return;
      const moveCount = room.sanMoves?.length ?? 0;
      const isFinished = room.status === 'finished';
      const prevSound = lastRoomSoundRef.current;

      if (!prevSound || prevSound.roomId !== room.id) {
        lastRoomSoundRef.current = { roomId: room.id, moveCount, finished: isFinished };
      } else {
        if (isFinished && !prevSound.finished) {
          playChessSound('gameover', settings.soundEnabled);
        } else if (moveCount > prevSound.moveCount && firebaseUser) {
          const myColor: PieceColor = room.whiteId === firebaseUser.uid ? 'w' : 'b';
          // After opponent moves, it becomes my turn again (my own move already played locally)
          if (room.turn === myColor) {
            const latestSan = room.sanMoves?.[moveCount - 1];
            let inCheck = false;
            try {
              inCheck = new Chess(room.fen).inCheck();
            } catch {
              inCheck = false;
            }
            playChessSound(
              classifyMoveSoundKind({ san: latestSan, inCheck }),
              settings.soundEnabled,
            );
          }
        }
        lastRoomSoundRef.current = { roomId: room.id, moveCount, finished: isFinished };
      }

      setActiveRoom(room);
      setWhiteClockMs(room.whiteTimeMs);
      setBlackClockMs(room.blackTimeMs);
      if (room.status === 'finished' && savedEndRef.current !== room.id && firebaseUser) {
        savedEndRef.current = room.id;
        const myColor: PieceColor = room.whiteId === firebaseUser.uid ? 'w' : 'b';
        const game: SavedGame = {
          id: `online_${room.id}`,
          ownerId: firebaseUser.uid,
          mode: room.ranked ? 'online_ranked' : 'online_casual',
          ranked: room.ranked,
          category: room.category,
          timeControlLabel: room.timeControlLabel,
          initialSeconds: room.initialSeconds,
          incrementSeconds: room.incrementSeconds,
          whiteId: room.whiteId,
          whiteName: room.hostName,
          blackId: room.blackId || 'opponent',
          blackName: room.guestName || 'Đối thủ',
          userColor: myColor,
          result: room.result,
          terminationReason: room.terminationReason ?? 'resignation',
          initialFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
          finalFen: room.fen,
          pgn: room.pgn,
          moves: [],
          moveCount: Math.ceil((room.sanMoves?.length ?? 0) / 2),
          durationSeconds: Math.max(1, Math.round((Date.now() - room.createdAt) / 1000)),
          hasAnalysis: false,
          createdAt: Date.now(),
        };
        setCompletedGame(game);
        recordCompletedGame(game).catch(() => {});
      }
    });
    return () => unsub();
  }, [activeRoom?.id, firebaseUser, recordCompletedGame, settings.soundEnabled]);

  // Synchronized clock ticks anchored to server/room lastMoveAt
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

  // Cleanup matchmaking ticket on unmount
  useEffect(() => {
    return () => {
      if (firebaseUser) leaveMatchmaking(firebaseUser.uid).catch(() => {});
    };
  }, [firebaseUser]);

  if (!firebaseUser) {
    return (
      <div className="max-w-lg mx-auto py-16 text-center space-y-5">
        <Swords className="w-8 h-8 text-[#6BB0FF] mx-auto" strokeWidth={1.5} />
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#F2F0EC]">
          Đăng nhập để đấu trực tuyến
        </h1>
        <p className="text-[14px] text-[#848E9E] leading-relaxed">
          Các ván đấu trực tuyến, ghép cặp tự động và bảng xếp hạng Top 10 yêu cầu tài khoản Firebase đã đăng nhập.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center pt-3">
          <Link
            to="/login"
            className="ch-btn-primary rounded-[6px] px-7 py-3 text-[13.5px] font-semibold min-h-[46px] flex items-center justify-center"
          >
            Đăng nhập ngay
          </Link>
          <Link
            to="/play/ai"
            className="ch-btn-ghost rounded-[6px] px-7 py-3 text-[13.5px] font-medium min-h-[46px] flex items-center justify-center"
          >
            Chơi với máy (Khách)
          </Link>
        </div>
      </div>
    );
  }

  const handleCreateRoom = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const room = await createOnlineRoom({
        hostId: firebaseUser.uid,
        hostName: profile?.displayName ?? 'Kỳ thủ',
        hostRating: profile?.rating ?? 1200,
        ranked,
        category: selectedTime.category,
        timeControlId: selectedTime.id,
        timeControlLabel: selectedTime.label,
        initialSeconds: selectedTime.initialSeconds,
        incrementSeconds: selectedTime.incrementSeconds,
      });
      setActiveRoom(room);
      showToast(`Đã tạo phòng. Mã mời: ${room.code}`, 'success');
    } catch {
      setErrorMsg('Không thể tạo phòng chơi. Vui lòng thử lại.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRoom = async () => {
    if (!joinCode.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const room = await joinRoomByCode(joinCode, {
        uid: firebaseUser.uid,
        name: profile?.displayName ?? 'Kỳ thủ',
        rating: profile?.rating ?? 1200,
      });
      setActiveRoom(room);
      showToast('Đã tham gia phòng đấu!', 'success');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể tham gia phòng.');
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
        name: profile?.displayName ?? 'Kỳ thủ',
        rating: profile?.rating ?? 1200,
        category: selectedTime.category,
        ranked,
      });
      if (joined) {
        setActiveRoom(joined);
        setSearching(false);
        return;
      }
      await enterMatchmaking({
        uid: firebaseUser.uid,
        username: profile?.username ?? `player_${firebaseUser.uid.slice(0, 6)}`,
        rating: profile?.rating ?? 1200,
        ranked,
        category: selectedTime.category === 'unlimited' || selectedTime.category === 'custom' ? 'rapid' : selectedTime.category,
        timeControlId: selectedTime.id,
        timeControlLabel: selectedTime.label,
        initialSeconds: selectedTime.initialSeconds,
        incrementSeconds: selectedTime.incrementSeconds,
      });
      const room = await createOnlineRoom({
        hostId: firebaseUser.uid,
        hostName: profile?.displayName ?? 'Kỳ thủ',
        hostRating: profile?.rating ?? 1200,
        ranked,
        category: selectedTime.category,
        timeControlId: selectedTime.id,
        timeControlLabel: selectedTime.label,
        initialSeconds: selectedTime.initialSeconds,
        incrementSeconds: selectedTime.incrementSeconds,
      });
      setActiveRoom(room);
    } catch {
      setErrorMsg('Không thể ghép cặp lúc này.');
    } finally {
      setSearching(false);
    }
  };

  const handleOnlineMove = async ({ from, to, promotion }: { from: string; to: string; promotion?: PieceType }) => {
    if (!activeRoom || activeRoom.status !== 'active') return false;
    const myColor: PieceColor = activeRoom.whiteId === firebaseUser.uid ? 'w' : 'b';
    if (activeRoom.turn !== myColor) return false;

    const chess = new Chess(activeRoom.fen);
    const move = chess.move({ from, to, promotion });
    if (!move) return false;

    const now = Date.now();
    const elapsed = Math.max(0, now - activeRoom.lastMoveAt);
    let nextW = activeRoom.whiteTimeMs;
    let nextB = activeRoom.blackTimeMs;
    if (activeRoom.initialSeconds > 0) {
      const incMs = activeRoom.incrementSeconds * 1000;
      if (myColor === 'w') nextW = Math.max(0, nextW - elapsed) + incMs;
      else nextB = Math.max(0, nextB - elapsed) + incMs;
    }

    const st = evaluateChessGameStatus(chess);
    playChessSound(
      classifyMoveSoundKind({
        inCheck: chess.inCheck(),
        flags: move.flags,
        captured: move.captured,
        san: move.san,
      }),
      settings.soundEnabled,
    );

    await pushRoomUpdate(activeRoom.id, {
      fen: chess.fen(),
      pgn: chess.pgn(),
      moves: [...(activeRoom.moves ?? []), `${from}${to}${promotion ?? ''}`],
      sanMoves: [...(activeRoom.sanMoves ?? []), move.san],
      turn: chess.turn(),
      whiteTimeMs: nextW,
      blackTimeMs: nextB,
      lastMoveAt: now,
      status: st.ended ? 'finished' : 'active',
      result: st.ended ? (st.winner === 'draw' ? 'draw' : st.winner === 'w' ? 'white_win' : 'black_win') : 'ongoing',
      terminationReason: st.ended ? st.reason : null,
      drawOfferBy: null,
    });
    return true;
  };

  if (activeRoom) {
    const myColor: PieceColor = activeRoom.whiteId === firebaseUser.uid ? 'w' : 'b';
    const isWhiteTurn = activeRoom.turn === 'w';

    return (
      <div className="space-y-4">
        {activeRoom.status === 'waiting' && (
          <div className="ch-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-[#168BFF]/50">
            <div>
              <p className="text-sm font-bold text-[#F8FAFC]">Đang chờ đối thủ tham gia…</p>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                Gửi mã mời cho bạn bè để bắt đầu ngay.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="px-4 py-2 rounded-xl bg-[#0B1120] border border-[#168BFF] font-mono-num text-lg font-bold tracking-widest text-[#168BFF]">
                {activeRoom.code}
              </span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(activeRoom.code);
                  showToast('Đã sao chép mã phòng.', 'success');
                }}
                aria-label="Sao chép mã phòng"
                className="p-2.5 rounded-xl bg-[#101827] border border-[#1E293B] text-[#F8FAFC] min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
                <Copy className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={async () => {
                  await pushRoomUpdate(activeRoom.id, { status: 'aborted', result: 'aborted', terminationReason: 'abandoned' }).catch(() => {});
                  setActiveRoom(null);
                }}
                className="px-3 py-2 rounded-xl text-xs font-semibold border border-[#1E293B] text-[#94A3B8] hover:text-white min-h-[44px]"
              >
                Hủy
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-8 flex flex-col items-center gap-3">
            <div className="w-full max-w-[600px] flex items-center justify-between px-1">
              <span className="text-sm font-semibold text-[#F8FAFC]">
                {myColor === 'w' ? activeRoom.guestName ?? 'Đang chờ...' : activeRoom.hostName}
              </span>
              <span className={`font-mono-num font-bold px-3 py-1.5 rounded-lg border text-sm ${(!isWhiteTurn && myColor === 'w') || (isWhiteTurn && myColor === 'b') ? 'border-[#168BFF] bg-[#0066FF]/20 text-white' : 'border-[#1E293B] bg-[#0B1120] text-[#94A3B8]'}`}>
                {activeRoom.initialSeconds > 0 ? formatClock(myColor === 'w' ? blackClockMs : whiteClockMs) : '∞'}
              </span>
            </div>

            <Chessboard
              fen={activeRoom.fen}
              orientation={myColor}
              interactive={activeRoom.status === 'active' && activeRoom.turn === myColor}
              allowedColors={[myColor]}
              boardTheme={settings.boardTheme}
              pieceStyle={settings.pieceStyle}
              showCoordinates={settings.showCoordinates}
              showLegalMoves={settings.showLegalMoves}
              highlightLastMove={settings.highlightLastMove}
              autoQueen={settings.autoQueen}
              animationSpeed={settings.animationSpeed}
              onMove={(m) => {
                void handleOnlineMove(m);
              }}
            />

            <div className="w-full max-w-[600px] flex items-center justify-between px-1">
              <span className="text-sm font-semibold text-[#F8FAFC]">
                {profile?.displayName ?? 'Bạn'} ({myColor === 'w' ? 'Trắng' : 'Đen'})
              </span>
              <span className={`font-mono-num font-bold px-3 py-1.5 rounded-lg border text-sm ${(isWhiteTurn && myColor === 'w') || (!isWhiteTurn && myColor === 'b') ? 'border-[#168BFF] bg-[#0066FF]/20 text-white' : 'border-[#1E293B] bg-[#0B1120] text-[#94A3B8]'}`}>
                {activeRoom.initialSeconds > 0 ? formatClock(myColor === 'w' ? whiteClockMs : blackClockMs) : '∞'}
              </span>
            </div>
          </div>

          <div className="lg:col-span-4 ch-card p-4 space-y-3">
            <div className="flex items-center justify-between text-xs text-[#94A3B8]">
              <span>Phòng {activeRoom.code} · {activeRoom.timeControlLabel}</span>
              <span>{activeRoom.ranked ? 'Xếp hạng' : 'Giao hữu'}</span>
            </div>

            {activeRoom.ranked && (
              <div className="rounded-xl bg-[#0066FF]/10 border border-[#168BFF]/30 p-3 text-xs text-[#CBD5E1] flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-[#168BFF] shrink-0 mt-0.5" />
                <span>Gợi ý Stockfish và phân tích trực tiếp bị vô hiệu hóa trong ván đấu xếp hạng.</span>
              </div>
            )}

            {activeRoom.drawOfferBy && activeRoom.drawOfferBy !== myColor && activeRoom.status === 'active' && (
              <div className="rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/40 p-3 space-y-2">
                <p className="text-xs font-semibold text-[#FCD34D]">Đối thủ xin hòa ván đấu.</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      pushRoomUpdate(activeRoom.id, {
                        status: 'finished',
                        result: 'draw',
                        terminationReason: 'draw_agreement',
                        drawOfferBy: null,
                      })
                    }
                    className="py-1.5 rounded-lg bg-[#22C55E] text-white text-xs font-semibold"
                  >
                    Đồng ý
                  </button>
                  <button
                    type="button"
                    onClick={() => pushRoomUpdate(activeRoom.id, { drawOfferBy: null })}
                    className="py-1.5 rounded-lg bg-[#101827] border border-[#1E293B] text-[#94A3B8] text-xs"
                  >
                    Từ chối
                  </button>
                </div>
              </div>
            )}

            <div className="h-44 overflow-y-auto ch-scroll rounded-xl bg-[#0B1120] border border-[#1E293B] p-3 font-mono-num text-xs">
              {(activeRoom.sanMoves?.length ?? 0) === 0 ? (
                <p className="text-[#94A3B8] text-center py-6">Chưa có nước đi</p>
              ) : (
                <div className="grid grid-cols-2 gap-1">
                  {activeRoom.sanMoves.map((m, i) => (
                    <div key={i} className="text-[#CBD5E1]">
                      <span className="text-[#64748B] mr-1">{i % 2 === 0 ? `${Math.floor(i / 2) + 1}.` : ''}</span>
                      {m}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {activeRoom.status === 'active' && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => pushRoomUpdate(activeRoom.id, { drawOfferBy: myColor })}
                  className="rounded-xl py-2.5 text-xs font-semibold bg-[#0B1120] border border-[#1E293B] text-[#F8FAFC] flex items-center justify-center gap-1.5 min-h-[44px]"
                >
                  <Handshake className="w-4 h-4" />
                  Xin hòa
                </button>
                <button
                  type="button"
                  onClick={() =>
                    pushRoomUpdate(activeRoom.id, {
                      status: 'finished',
                      result: myColor === 'w' ? 'black_win' : 'white_win',
                      terminationReason: 'resignation',
                    })
                  }
                  className="rounded-xl py-2.5 text-xs font-semibold bg-[#210D10] border border-[#EF4444]/40 text-[#FCA5A5] flex items-center justify-center gap-1.5 min-h-[44px]"
                >
                  <Flag className="w-4 h-4" />
                  Đầu hàng
                </button>
              </div>
            )}

            {activeRoom.status === 'finished' && (
              <p className="text-xs text-center text-[#94A3B8]">
                Kết thúc: {TERMINATION_LABELS_VI[activeRoom.terminationReason ?? ''] ?? 'Đã hoàn tất'}
              </p>
            )}
          </div>
        </div>

        {completedGame && (
          <GameResultModal
            game={completedGame}
            onAnalyze={() => navigate(`/analysis?gameId=${encodeURIComponent(completedGame.id)}`)}
            onRematch={() => {
              setCompletedGame(null);
              setActiveRoom(null);
            }}
            onDownloadPgn={() => {
              const blob = new Blob([completedGame.pgn], { type: 'text/plain;charset=utf-8' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `chesshard-${completedGame.id}.pgn`;
              a.click();
              URL.revokeObjectURL(url);
            }}
            onHome={() => navigate('/')}
          />
        )}
      </div>
    );
  }

  return (
    <div className="max-w-5xl space-y-10">
      <header className="space-y-2 pb-7 border-b border-white/[0.08]">
        <p className="text-[11px] uppercase tracking-[0.24em] text-[#6E7786]">
          Đồng bộ Cloud Firestore
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#F2F0EC] leading-[1.08]">
          Đấu trường <span className="text-[#DDE9FA]">trực tuyến</span>
        </h1>
        <p className="text-[13.5px] text-[#848E9E] max-w-2xl">
          Để bảo mật chống gian lận ELO, việc cộng/trừ điểm cạnh tranh chính thức được xác thực qua Cloud Function{' '}
          <span className="font-mono-num text-[#B0B7C3]">finalizeRankedMatch</span> khi triển khai máy chủ Firebase.
        </p>
      </header>

      {errorMsg && (
        <div className="rounded-[6px] bg-[#211013] border border-[#D67878]/35 px-4 py-3 text-[13px] text-[#EBA3A3]">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-10 lg:gap-14">
        <div className="space-y-6">
          <div className="pb-3 border-b border-white/[0.08]">
            <h2 className="font-display text-2xl font-semibold text-[#F2F0EC]">
              Ghép trận &amp; Tạo phòng
            </h2>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="online-tc"
              className="text-[11px] uppercase tracking-[0.16em] text-[#7D8696]"
            >
              Thời gian thi đấu
            </label>
            <select
              id="online-tc"
              value={timeControlId}
              onChange={(e) => setTimeControlId(e.target.value)}
              className="ch-input-minimal w-full py-2.5 text-[14px] min-h-[44px] bg-[#06080D]"
            >
              {TIME_CONTROLS.filter((t) =>
                ['bullet', 'blitz', 'rapid', 'classical'].includes(t.category),
              ).map((tc) => (
                <option key={tc.id} value={tc.id} className="bg-[#0A0E16]">
                  {tc.label} ({tc.category.toUpperCase()})
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-center justify-between py-3 border-t border-b border-white/[0.07] text-[13.5px] cursor-pointer">
            <span className="text-[#D8DCE3]">Đấu xếp hạng (Ranked ELO)</span>
            <input
              type="checkbox"
              checked={ranked}
              onChange={(e) => setRanked(e.target.checked)}
              className="w-4 h-4 accent-[#1D72F3]"
            />
          </label>

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              disabled={searching || busy}
              onClick={handleQuickMatch}
              className="ch-btn-primary w-full rounded-[6px] py-3.5 text-[13.5px] font-semibold min-h-[46px] disabled:opacity-50"
            >
              {searching ? 'Đang tìm đối thủ…' : 'Tìm trận tự động'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleCreateRoom}
              className="ch-btn-ghost w-full rounded-[6px] py-3 text-[13px] font-medium min-h-[44px]"
            >
              Tạo phòng riêng (Mã mời)
            </button>
          </div>
        </div>

        <div className="space-y-6 flex flex-col justify-between">
          <div className="space-y-5">
            <div className="pb-3 border-b border-white/[0.08]">
              <h2 className="font-display text-2xl font-semibold text-[#F2F0EC]">
                Vào phòng bằng mã
              </h2>
            </div>
            <p className="text-[13.5px] text-[#848E9E] leading-relaxed">
              Nhập mã mời 6 ký tự từ bạn bè để tham gia bàn cờ trực tuyến ngay lập tức.
            </p>
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              maxLength={8}
              placeholder="VD: AB12CD"
              className="ch-input-minimal w-full py-3 text-center font-mono-num text-2xl font-medium tracking-[0.28em] text-[#F2F0EC] uppercase min-h-[52px]"
            />
          </div>
          <button
            type="button"
            disabled={busy || joinCode.trim().length < 4}
            onClick={handleJoinRoom}
            className="ch-btn-ghost w-full rounded-[6px] py-3.5 text-[13.5px] font-medium border-[#4092FF]/50 text-[#6BB0FF] min-h-[46px] disabled:opacity-40"
          >
            Tham gia phòng
          </button>
        </div>
      </div>
    </div>
  );
};
