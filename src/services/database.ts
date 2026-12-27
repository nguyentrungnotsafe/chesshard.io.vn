import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  GameAnalysisSummary,
  LeaderboardEntry,
  MatchmakingEntry,
  OnlineRoom,
  PieceColor,
  PublicProfile,
  RatingHistoryPoint,
  RoomMessage,
  SavedGame,
  TimeCategory,
  UserSettings,
} from '../types/chess';
import { DEFAULT_SETTINGS, INITIAL_ELO, LEADERBOARD_MIN_RANKED_GAMES } from '../utils/constants';
import { sortLeaderboardEntries } from '../utils/elo';
import { isSafePhotoUrl, normalizeCountryCode } from '../utils/country';
import { db, handleFirestoreError, OperationType } from './firebase';

function makeEmptyBucket() {
  return { rating: INITIAL_ELO, highest: INITIAL_ELO, games: 0, wins: 0, draws: 0, losses: 0 };
}

function toMillis(val: unknown): number {
  if (typeof val === 'number') return val;
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

export function sanitizeUsername(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 24);
}

export function normalizeUsername(raw: string): string {
  return sanitizeUsername(raw).toLowerCase();
}

export async function isUsernameAvailable(username: string): Promise<boolean> {
  const norm = normalizeUsername(username);
  if (norm.length < 3) return false;
  const path = `usernames/${norm}`;
  try {
    const snap = await getDoc(doc(db, 'usernames', norm));
    return !snap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function ensureUserProfiles(params: {
  uid: string;
  email: string;
  preferredUsername: string;
  displayName: string;
  photoURL?: string;
  emailVerified: boolean;
}): Promise<PublicProfile> {
  const existingRef = doc(db, 'publicProfiles', params.uid);
  try {
    const existingSnap = await getDoc(existingRef);
    if (existingSnap.exists()) {
      const data = existingSnap.data();
      return {
        uid: data.uid,
        username: data.username,
        displayName: data.displayName,
        photoURL: data.photoURL ?? '',
        country: data.country ?? 'VN',
        createdAt: toMillis(data.createdAt),
        rating: data.rating ?? INITIAL_ELO,
        highestRating: data.highestRating ?? INITIAL_ELO,
        bullet: data.bullet ?? makeEmptyBucket(),
        blitz: data.blitz ?? makeEmptyBucket(),
        rapid: data.rapid ?? makeEmptyBucket(),
        totalGames: data.totalGames ?? 0,
        rankedGames: data.rankedGames ?? 0,
        wins: data.wins ?? 0,
        draws: data.draws ?? 0,
        losses: data.losses ?? 0,
        currentStreak: data.currentStreak ?? 0,
        bestStreak: data.bestStreak ?? 0,
        strongestAiDefeated: data.strongestAiDefeated ?? 0,
        isPublic: data.isPublic ?? true,
      };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `publicProfiles/${params.uid}`);
  }

  // Pick unique username atomically
  const baseRaw = sanitizeUsername(params.preferredUsername);
  let candidate = baseRaw.length >= 3 ? baseRaw : `player_${params.uid.slice(0, 6)}`;
  let norm = candidate.toLowerCase();

  const existingClaim = await getDoc(doc(db, 'usernames', norm)).catch(() => null);
  if (existingClaim?.exists() && existingClaim.data().uid !== params.uid) {
    const suffix = params.uid.slice(0, 4).replace(/[^a-zA-Z0-9]/g, 'x');
    candidate = `${candidate.slice(0, 19)}_${suffix}`;
    norm = candidate.toLowerCase();
  }

  const displayName = (params.displayName || candidate).slice(0, 60);
  const rawPhoto = (params.photoURL || '').trim();
  const photoURL = isSafePhotoUrl(rawPhoto) ? rawPhoto : '';

  try {
    await runTransaction(db, async (tx) => {
      const claimRef = doc(db, 'usernames', norm);
      const claimSnap = await tx.get(claimRef);
      if (claimSnap.exists() && claimSnap.data().uid !== params.uid) {
        throw new Error('USERNAME_TAKEN');
      }
      if (!claimSnap.exists()) {
        tx.set(claimRef, {
          uid: params.uid,
          username: candidate,
          createdAt: serverTimestamp(),
        });
      }
      tx.set(doc(db, 'users', params.uid), {
        uid: params.uid,
        email: (params.email || '').slice(0, 254),
        username: candidate,
        normalizedUsername: norm,
        displayName,
        photoURL,
        country: 'VN',
        emailVerified: params.emailVerified,
        isPublic: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      tx.set(doc(db, 'publicProfiles', params.uid), {
        uid: params.uid,
        username: candidate,
        displayName,
        photoURL,
        country: 'VN',
        rating: INITIAL_ELO,
        highestRating: INITIAL_ELO,
        bullet: makeEmptyBucket(),
        blitz: makeEmptyBucket(),
        rapid: makeEmptyBucket(),
        totalGames: 0,
        rankedGames: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        currentStreak: 0,
        bestStreak: 0,
        strongestAiDefeated: 0,
        isPublic: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'USERNAME_TAKEN') {
      throw new Error('Tên người dùng đã tồn tại.');
    }
    handleFirestoreError(err, OperationType.WRITE, `publicProfiles/${params.uid}`);
  }

  return {
    uid: params.uid,
    username: candidate,
    displayName,
    photoURL,
    country: 'VN',
    createdAt: Date.now(),
    rating: INITIAL_ELO,
    highestRating: INITIAL_ELO,
    bullet: makeEmptyBucket(),
    blitz: makeEmptyBucket(),
    rapid: makeEmptyBucket(),
    totalGames: 0,
    rankedGames: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    currentStreak: 0,
    bestStreak: 0,
    strongestAiDefeated: 0,
    isPublic: true,
  };
}

export async function changeUsername(
  uid: string,
  oldUsername: string,
  newUsername: string,
): Promise<string> {
  const cleanNew = newUsername.trim();
  if (!/^[a-zA-Z0-9_]{3,24}$/.test(cleanNew)) {
    throw new Error('Tên người dùng chỉ gồm chữ cái không dấu, số và dấu gạch dưới (3–24 ký tự).');
  }
  const oldNorm = normalizeUsername(oldUsername);
  const newNorm = cleanNew.toLowerCase();

  if (cleanNew === oldUsername) {
    return oldUsername;
  }

  try {
    await runTransaction(db, async (tx) => {
      const pubRef = doc(db, 'publicProfiles', uid);
      const privRef = doc(db, 'users', uid);
      const newClaimRef = doc(db, 'usernames', newNorm);
      const oldClaimRef = oldNorm ? doc(db, 'usernames', oldNorm) : null;

      let newClaimExists = false;
      let oldClaimOwned = false;
      if (newNorm !== oldNorm) {
        const claimSnap = await tx.get(newClaimRef);
        if (claimSnap.exists() && claimSnap.data().uid !== uid) {
          throw new Error('USERNAME_TAKEN');
        }
        newClaimExists = claimSnap.exists();
        if (oldClaimRef) {
          const oldClaimSnap = await tx.get(oldClaimRef);
          oldClaimOwned = oldClaimSnap.exists() && oldClaimSnap.data().uid === uid;
        }
      }

      if (newNorm !== oldNorm && !newClaimExists) {
        tx.set(newClaimRef, {
          uid,
          username: cleanNew,
          createdAt: serverTimestamp(),
        });
      }

      tx.update(privRef, {
        username: cleanNew,
        normalizedUsername: newNorm,
        updatedAt: serverTimestamp(),
      });
      tx.update(pubRef, {
        username: cleanNew,
        updatedAt: serverTimestamp(),
      });

      if (newNorm !== oldNorm && oldClaimRef && oldClaimOwned) {
        tx.delete(oldClaimRef);
      }
    });
    return cleanNew;
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === 'USERNAME_TAKEN') {
        throw new Error('Tên người dùng đã tồn tại. Vui lòng chọn tên khác.');
      }
      if (err.message.includes('chỉ gồm')) {
        throw err;
      }
    }
    handleFirestoreError(err, OperationType.UPDATE, `publicProfiles/${uid}`);
  }
}

export async function updateProfileInfo(
  uid: string,
  updates: Partial<Pick<PublicProfile, 'displayName' | 'photoURL' | 'country' | 'isPublic' | 'strongestAiDefeated'>>,
): Promise<void> {
  const pubRef = doc(db, 'publicProfiles', uid);
  try {
    const allowed: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.displayName !== undefined) {
      const cleanName = updates.displayName.trim().slice(0, 60);
      if (!cleanName) throw new Error('Tên hiển thị không được để trống.');
      allowed.displayName = cleanName;
    }
    if (updates.photoURL !== undefined) {
      const cleanPhoto = updates.photoURL.trim();
      if (!isSafePhotoUrl(cleanPhoto)) {
        throw new Error('URL ảnh đại diện không hợp lệ. Chỉ hỗ trợ đường dẫn http://, https:// hoặc ảnh mẫu có sẵn.');
      }
      allowed.photoURL = cleanPhoto;
    }
    if (updates.country !== undefined) {
      allowed.country = normalizeCountryCode(updates.country);
    }
    if (updates.isPublic !== undefined) allowed.isPublic = Boolean(updates.isPublic);
    if (updates.strongestAiDefeated !== undefined) {
      allowed.strongestAiDefeated = Math.max(0, Math.min(16, updates.strongestAiDefeated));
    }
    await updateDoc(pubRef, allowed);

    const privUpdates: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (allowed.displayName !== undefined) privUpdates.displayName = allowed.displayName;
    if (allowed.photoURL !== undefined) privUpdates.photoURL = allowed.photoURL;
    if (allowed.country !== undefined) privUpdates.country = allowed.country;
    if (allowed.isPublic !== undefined) privUpdates.isPublic = allowed.isPublic;
    if (Object.keys(privUpdates).length > 1) {
      await updateDoc(doc(db, 'users', uid), privUpdates);
    }
  } catch (err) {
    if (err instanceof Error && (err.message.includes('không được để trống') || err.message.includes('URL ảnh đại diện'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `publicProfiles/${uid}`);
  }
}

export async function syncEmailVerifiedFlag(uid: string, emailVerified: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      emailVerified: Boolean(emailVerified),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Email verification flag sync warning:', err instanceof Error ? err.message : String(err));
  }
}

export async function fetchPublicProfile(uid: string): Promise<PublicProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'publicProfiles', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      uid: d.uid,
      username: d.username,
      displayName: d.displayName,
      photoURL: d.photoURL ?? '',
      country: d.country ?? 'VN',
      createdAt: toMillis(d.createdAt),
      rating: d.rating ?? INITIAL_ELO,
      highestRating: d.highestRating ?? INITIAL_ELO,
      bullet: d.bullet ?? makeEmptyBucket(),
      blitz: d.blitz ?? makeEmptyBucket(),
      rapid: d.rapid ?? makeEmptyBucket(),
      totalGames: d.totalGames ?? 0,
      rankedGames: d.rankedGames ?? 0,
      wins: d.wins ?? 0,
      draws: d.draws ?? 0,
      losses: d.losses ?? 0,
      currentStreak: d.currentStreak ?? 0,
      bestStreak: d.bestStreak ?? 0,
      strongestAiDefeated: d.strongestAiDefeated ?? 0,
      isPublic: d.isPublic ?? true,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `publicProfiles/${uid}`);
  }
}

export async function saveGameToFirestore(game: SavedGame): Promise<void> {
  const path = `games/${game.id}`;
  try {
    await setDoc(doc(db, 'games', game.id), {
      ownerId: game.ownerId,
      mode: game.mode,
      ranked: game.ranked,
      category: game.category,
      timeControlLabel: game.timeControlLabel.slice(0, 32),
      initialSeconds: game.initialSeconds,
      incrementSeconds: game.incrementSeconds,
      whiteId: game.whiteId.slice(0, 128),
      whiteName: game.whiteName.slice(0, 64),
      blackId: game.blackId.slice(0, 128),
      blackName: game.blackName.slice(0, 64),
      userColor: game.userColor,
      ...(game.aiLevel !== undefined ? { aiLevel: game.aiLevel } : {}),
      ...(game.aiLabel ? { aiLabel: game.aiLabel.slice(0, 64) } : {}),
      result: game.result,
      terminationReason: game.terminationReason.slice(0, 40),
      initialFen: game.initialFen.slice(0, 120),
      finalFen: game.finalFen.slice(0, 120),
      pgn: game.pgn.slice(0, 30000),
      moveCount: Math.min(1000, game.moveCount),
      durationSeconds: Math.min(86400, Math.max(0, Math.round(game.durationSeconds))),
      ...(game.ratingBefore !== undefined ? { ratingBefore: game.ratingBefore } : {}),
      ...(game.ratingAfter !== undefined ? { ratingAfter: game.ratingAfter } : {}),
      ...(game.ratingChange !== undefined ? { ratingChange: game.ratingChange } : {}),
      ...(game.whiteAccuracy !== undefined ? { whiteAccuracy: game.whiteAccuracy } : {}),
      ...(game.blackAccuracy !== undefined ? { blackAccuracy: game.blackAccuracy } : {}),
      hasAnalysis: game.hasAnalysis,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function fetchUserGames(uid: string, maxCount = 50): Promise<SavedGame[]> {
  const path = 'games';
  try {
    const q = query(
      collection(db, 'games'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(maxCount),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: data.ownerId,
        mode: data.mode,
        ranked: data.ranked,
        category: data.category,
        timeControlLabel: data.timeControlLabel,
        initialSeconds: data.initialSeconds ?? 0,
        incrementSeconds: data.incrementSeconds ?? 0,
        whiteId: data.whiteId,
        whiteName: data.whiteName,
        blackId: data.blackId,
        blackName: data.blackName,
        userColor: data.userColor,
        aiLevel: data.aiLevel,
        aiLabel: data.aiLabel,
        result: data.result,
        terminationReason: data.terminationReason,
        initialFen: data.initialFen,
        finalFen: data.finalFen,
        pgn: data.pgn,
        moves: [],
        moveCount: data.moveCount ?? 0,
        durationSeconds: data.durationSeconds ?? 0,
        ratingBefore: data.ratingBefore,
        ratingAfter: data.ratingAfter,
        ratingChange: data.ratingChange,
        whiteAccuracy: data.whiteAccuracy,
        blackAccuracy: data.blackAccuracy,
        hasAnalysis: Boolean(data.hasAnalysis),
        createdAt: toMillis(data.createdAt),
        synced: true,
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveAnalysisToFirestore(uid: string, summary: GameAnalysisSummary): Promise<string> {
  const analysisId = summary.gameId ? `an_${summary.gameId}` : `an_${Date.now()}`;
  const path = `analyses/${analysisId}`;
  try {
    await setDoc(doc(db, 'analyses', analysisId), {
      ownerId: uid,
      ...(summary.gameId ? { gameId: summary.gameId.slice(0, 128) } : {}),
      pgn: summary.pgn.slice(0, 30000),
      whiteAccuracy: summary.whiteAccuracy,
      blackAccuracy: summary.blackAccuracy,
      whiteAcpl: summary.whiteAcpl,
      blackAcpl: summary.blackAcpl,
      engineName: summary.engineName.slice(0, 100),
      depthUsed: summary.depthUsed,
      moveCount: summary.moves.length,
      ...(summary.opening?.name ? { openingName: summary.opening.name.slice(0, 120) } : {}),
      ...(summary.opening?.eco ? { openingEco: summary.opening.eco.slice(0, 16) } : {}),
      analyzedAt: serverTimestamp(),
    });
    if (summary.gameId) {
      await updateDoc(doc(db, 'games', summary.gameId), {
        hasAnalysis: true,
        whiteAccuracy: summary.whiteAccuracy,
        blackAccuracy: summary.blackAccuracy,
      }).catch(() => {});
    }
    return analysisId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchLeaderboard(category: 'overall' | 'bullet' | 'blitz' | 'rapid'): Promise<LeaderboardEntry[]> {
  const path = `leaderboards/${category}/players`;
  try {
    const q = query(
      collection(db, 'leaderboards', category, 'players'),
      where('rankedGames', '>=', LEADERBOARD_MIN_RANKED_GAMES),
      limit(25),
    );
    const snap = await getDocs(q);
    const entries: LeaderboardEntry[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: data.uid ?? d.id,
        username: data.username,
        displayName: data.displayName ?? data.username,
        photoURL: data.photoURL ?? '',
        country: data.country ?? 'VN',
        rating: data.rating ?? INITIAL_ELO,
        rankedGames: data.rankedGames ?? 0,
        wins: data.wins ?? 0,
        draws: data.draws ?? 0,
        losses: data.losses ?? 0,
        updatedAt: toMillis(data.updatedAt),
      };
    });
    return sortLeaderboardEntries(entries).slice(0, 10);
  } catch (err) {
    // Gracefully return empty if rules deny unindexed empty collection during first boot
    console.warn('Leaderboard fetch fallback:', err instanceof Error ? err.message : String(err));
    return [];
  }
}

export async function fetchRatingHistory(uid: string): Promise<RatingHistoryPoint[]> {
  try {
    const q = query(collection(db, 'users', uid, 'ratingHistory'), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          gameId: data.gameId ?? d.id,
          category: (data.category as TimeCategory) ?? 'rapid',
          rating: data.rating ?? INITIAL_ELO,
          change: data.change ?? 0,
          createdAt: toMillis(data.createdAt),
        };
      })
      .sort((a, b) => a.createdAt - b.createdAt);
  } catch {
    return [];
  }
}

export async function saveUserSettings(uid: string, settings: UserSettings): Promise<void> {
  const path = `users/${uid}/settings/preferences`;
  try {
    await setDoc(doc(db, 'users', uid, 'settings', 'preferences'), {
      ...settings,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function loadUserSettings(uid: string): Promise<UserSettings> {
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'settings', 'preferences'));
    if (!snap.exists()) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...(snap.data() as Partial<UserSettings>) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function createOnlineRoom(params: {
  hostId: string;
  hostName: string;
  hostRating: number;
  ranked: boolean;
  category: TimeCategory;
  timeControlId: string;
  timeControlLabel: string;
  initialSeconds: number;
  incrementSeconds: number;
}): Promise<OnlineRoom> {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  const roomId = `room_${Date.now()}_${code.toLowerCase()}`;
  const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const initialMs = params.initialSeconds * 1000;

  try {
    await setDoc(doc(db, 'rooms', roomId), {
      code,
      hostId: params.hostId,
      hostName: params.hostName.slice(0, 64),
      hostRating: params.hostRating,
      guestId: null,
      guestName: null,
      guestRating: null,
      whiteId: params.hostId,
      blackId: null,
      ranked: params.ranked,
      category: params.category,
      timeControlId: params.timeControlId,
      timeControlLabel: params.timeControlLabel,
      initialSeconds: params.initialSeconds,
      incrementSeconds: params.incrementSeconds,
      status: 'waiting',
      fen: startFen,
      pgn: '',
      moves: [],
      sanMoves: [],
      turn: 'w',
      whiteTimeMs: initialMs,
      blackTimeMs: initialMs,
      lastMoveAt: Date.now(),
      result: 'ongoing',
      terminationReason: null,
      drawOfferBy: null,
      drawDeclinedAt: null,
      drawDeclinedBy: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `rooms/${roomId}`);
  }

  return {
    id: roomId,
    code,
    ...params,
    guestId: null,
    guestName: null,
    guestRating: null,
    whiteId: params.hostId,
    blackId: '',
    status: 'waiting',
    fen: startFen,
    pgn: '',
    moves: [],
    sanMoves: [],
    turn: 'w',
    whiteTimeMs: initialMs,
    blackTimeMs: initialMs,
    lastMoveAt: Date.now(),
    result: 'ongoing',
    terminationReason: null,
    drawOfferBy: null,
    drawDeclinedAt: null,
    drawDeclinedBy: null,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

export async function joinRoomByCode(
  code: string,
  guest: { uid: string; name: string; rating: number },
): Promise<OnlineRoom> {
  const cleanCode = code.trim().toUpperCase();
  try {
    const q = query(
      collection(db, 'rooms'),
      where('status', '==', 'waiting'),
      where('code', '==', cleanCode),
      limit(1),
    );
    const snap = await getDocs(q);
    if (snap.empty) {
      throw new Error('Không tìm thấy phòng chơi với mã này.');
    }
    const roomDoc = snap.docs[0];
    const roomRef = doc(db, 'rooms', roomDoc.id);
    const now = Date.now();
    const merged = await runTransaction(db, async (tx) => {
      const latestSnap = await tx.get(roomRef);
      if (!latestSnap.exists()) {
        throw new Error('Không tìm thấy phòng chơi với mã này.');
      }
      const latest = latestSnap.data();
      if (latest.hostId === guest.uid) {
        throw new Error('Bạn không thể tự tham gia phòng do chính mình tạo.');
      }
      if (latest.status !== 'waiting' || latest.guestId != null) {
        throw new Error('Phòng này đã có người tham gia.');
      }
      tx.update(roomRef, {
        guestId: guest.uid,
        guestName: guest.name.slice(0, 64),
        guestRating: guest.rating,
        blackId: guest.uid,
        status: 'active',
        lastMoveAt: now,
        updatedAt: serverTimestamp(),
      });
      return {
        ...(latest as OnlineRoom),
        id: latestSnap.id,
        moves: Array.isArray(latest.moves) ? latest.moves : [],
        sanMoves: Array.isArray(latest.sanMoves) ? latest.sanMoves : [],
        guestId: guest.uid,
        guestName: guest.name.slice(0, 64),
        guestRating: guest.rating,
        blackId: guest.uid,
        status: 'active' as const,
        lastMoveAt: now,
        createdAt: toMillis(latest.createdAt),
        updatedAt: now,
      };
    });
    return merged;
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('Không tìm thấy') ||
        err.message.includes('không thể tự') ||
        err.message.includes('đã có người'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `rooms/${cleanCode}`);
  }
}

export function subscribeToRoom(
  roomId: string,
  cb: (room: OnlineRoom | null) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  return onSnapshot(
    doc(db, 'rooms', roomId),
    (snap) => {
      if (!snap.exists()) {
        cb(null);
        return;
      }
      const d = snap.data();
      cb({
        ...(d as OnlineRoom),
        id: snap.id,
        moves: Array.isArray(d.moves) ? d.moves : [],
        sanMoves: Array.isArray(d.sanMoves) ? d.sanMoves : [],
        whiteTimeMs: Number.isFinite(Number(d.whiteTimeMs)) ? Number(d.whiteTimeMs) : 0,
        blackTimeMs: Number.isFinite(Number(d.blackTimeMs)) ? Number(d.blackTimeMs) : 0,
        lastMoveAt: toMillis(d.lastMoveAt),
        drawDeclinedAt: typeof d.drawDeclinedAt === 'number' && Number.isFinite(d.drawDeclinedAt) ? d.drawDeclinedAt : null,
        drawDeclinedBy: d.drawDeclinedBy === 'w' || d.drawDeclinedBy === 'b' ? d.drawDeclinedBy : null,
        createdAt: toMillis(d.createdAt),
        updatedAt: toMillis(d.updatedAt),
      });
    },
    (err) => {
      console.error('Room snapshot error:', err.message);
      onError?.(err);
    },
  );
}

export async function pushRoomUpdate(roomId: string, updates: Partial<OnlineRoom>): Promise<void> {
  const path = `rooms/${roomId}`;
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function subscribeToRoomMessages(
  roomId: string,
  cb: (messages: RoomMessage[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'rooms', roomId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(100),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: RoomMessage[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          senderId: String(data.senderId ?? ''),
          senderName: String(data.senderName ?? 'Kỳ thủ'),
          senderColor: data.senderColor === 'b' ? 'b' : 'w',
          text: String(data.text ?? ''),
          createdAt: toMillis(data.createdAt),
        };
      });
      cb(list);
    },
    (err) => {
      console.error('Room chat snapshot error:', err.message);
      onError?.(err);
    },
  );
}

export async function sendRoomMessage(params: {
  roomId: string;
  senderId: string;
  senderName: string;
  senderColor: PieceColor;
  text: string;
}): Promise<void> {
  const cleanText = params.text.trim().slice(0, 500);
  if (!cleanText) return;
  const path = `rooms/${params.roomId}/messages`;
  try {
    await addDoc(collection(db, 'rooms', params.roomId, 'messages'), {
      senderId: params.senderId,
      senderName: (params.senderName.trim() || 'Kỳ thủ').slice(0, 60),
      senderColor: params.senderColor,
      text: cleanText,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function enterMatchmaking(entry: Omit<MatchmakingEntry, 'roomId' | 'status' | 'createdAt'>): Promise<void> {
  const path = `matchmaking/${entry.uid}`;
  try {
    await setDoc(doc(db, 'matchmaking', entry.uid), {
      ...entry,
      roomId: null,
      status: 'searching',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function leaveMatchmaking(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'matchmaking', uid));
  } catch {
    // ignore if absent
  }
}

export async function findAndJoinOpenWaitingRoom(params: {
  uid: string;
  name: string;
  rating: number;
  category: TimeCategory;
  ranked: boolean;
}): Promise<OnlineRoom | null> {
  try {
    const q = query(collection(db, 'rooms'), where('status', '==', 'waiting'), limit(10));
    const snap = await getDocs(q);
    for (const roomDoc of snap.docs) {
      const data = roomDoc.data();
      if (data.hostId === params.uid) continue;
      if (data.category !== params.category) continue;
      if (Boolean(data.ranked) !== Boolean(params.ranked)) continue;
      if (data.guestId != null) continue;
      const roomRef = doc(db, 'rooms', roomDoc.id);
      const now = Date.now();
      try {
        const joined = await runTransaction(db, async (tx) => {
          const latestSnap = await tx.get(roomRef);
          if (!latestSnap.exists()) return null;
          const latest = latestSnap.data();
          if (latest.status !== 'waiting' || latest.guestId != null || latest.hostId === params.uid) {
            return null;
          }
          tx.update(roomRef, {
            guestId: params.uid,
            guestName: params.name.slice(0, 64),
            guestRating: params.rating,
            blackId: params.uid,
            status: 'active',
            lastMoveAt: now,
            updatedAt: serverTimestamp(),
          });
          return {
            ...(latest as OnlineRoom),
            id: latestSnap.id,
            moves: Array.isArray(latest.moves) ? latest.moves : [],
            sanMoves: Array.isArray(latest.sanMoves) ? latest.sanMoves : [],
            guestId: params.uid,
            guestName: params.name.slice(0, 64),
            guestRating: params.rating,
            blackId: params.uid,
            status: 'active' as const,
            lastMoveAt: now,
            createdAt: toMillis(latest.createdAt),
            updatedAt: now,
          };
        });
        if (joined) return joined;
      } catch {
        // Room was likely taken by another player concurrently; keep searching
        continue;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export async function deleteAccountData(uid: string, normalizedUsername?: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'settings', 'preferences')).catch(() => {});
    await deleteDoc(doc(db, 'publicProfiles', uid));
    await deleteDoc(doc(db, 'users', uid));
    if (normalizedUsername) {
      await deleteDoc(doc(db, 'usernames', normalizedUsername)).catch(() => {});
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
  }
}
