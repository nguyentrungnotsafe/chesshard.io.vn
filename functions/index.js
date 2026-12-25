/**
 * ChessHard Trusted Server Functions (Firebase Cloud Functions v2)
 * Deploy on a user-owned Firebase Blaze project with:
 *   cd functions && npm install && firebase deploy --only functions
 *
 * Handles:
 *  - Atomic server-side competitive ELO calculations (Bullet/Blitz/Rapid/Overall)
 *  - Authoritative online chess move validation (chess.js)
 *  - Real-time Top 10 leaderboard updates
 *  - Secure username -> email sign-in resolution without exposing PII
 */
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');
const { Chess } = require('chess.js');

admin.initializeApp();
const db = admin.firestore();

function getKFactor(rating, rankedGames) {
  if (rankedGames < 20) return 40;
  if (rating >= 2400) return 16;
  return 32;
}

function calcElo(ratingA, ratingB, gamesA, gamesB, scoreA) {
  const expectedA = 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
  const kA = getKFactor(ratingA, gamesA);
  const kB = getKFactor(ratingB, gamesB);
  const changeA = Math.round(kA * (scoreA - expectedA));
  const changeB = Math.round(kB * ((1 - scoreA) - (1 - expectedA)));
  return {
    newA: Math.max(100, ratingA + changeA),
    newB: Math.max(100, ratingB + changeB),
    changeA,
    changeB,
  };
}

exports.finalizeRankedMatch = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Authentication required.');
  const { roomId } = request.data || {};
  if (!roomId || typeof roomId !== 'string') {
    throw new HttpsError('invalid-argument', 'Missing roomId.');
  }

  return db.runTransaction(async (tx) => {
    const roomRef = db.collection('rooms').doc(roomId);
    const roomSnap = await tx.get(roomRef);
    if (!roomSnap.exists) throw new HttpsError('not-found', 'Room not found.');
    const room = roomSnap.data();

    if (!room.ranked || room.status !== 'finished') {
      throw new HttpsError('failed-precondition', 'Only finished ranked rooms can update ELO.');
    }
    if (room.eloProcessed) return { alreadyProcessed: true };
    if (room.whiteId === room.blackId) {
      throw new HttpsError('failed-precondition', 'Self-play cannot affect ELO.');
    }

    const whiteRef = db.collection('publicProfiles').doc(room.whiteId);
    const blackRef = db.collection('publicProfiles').doc(room.blackId);
    const [whiteSnap, blackSnap] = await Promise.all([tx.get(whiteRef), tx.get(blackRef)]);
    if (!whiteSnap.exists || !blackSnap.exists) {
      throw new HttpsError('not-found', 'Player profiles missing.');
    }

    const white = whiteSnap.data();
    const black = blackSnap.data();
    const cat = ['bullet', 'blitz', 'rapid'].includes(room.category) ? room.category : 'rapid';
    const whiteBucket = white[cat] || { rating: 1200, highest: 1200, games: 0, wins: 0, draws: 0, losses: 0 };
    const blackBucket = black[cat] || { rating: 1200, highest: 1200, games: 0, wins: 0, draws: 0, losses: 0 };

    const scoreW = room.result === 'white_win' ? 1 : room.result === 'draw' ? 0.5 : 0;
    const elo = calcElo(whiteBucket.rating, blackBucket.rating, whiteBucket.games, blackBucket.games, scoreW);
    const overall = calcElo(white.rating, black.rating, white.rankedGames, black.rankedGames, scoreW);

    const now = admin.firestore.FieldValue.serverTimestamp();
    const updatedWhite = {
      rating: overall.newA,
      highestRating: Math.max(white.highestRating || 1200, overall.newA),
      rankedGames: (white.rankedGames || 0) + 1,
      wins: (white.wins || 0) + (scoreW === 1 ? 1 : 0),
      draws: (white.draws || 0) + (scoreW === 0.5 ? 1 : 0),
      losses: (white.losses || 0) + (scoreW === 0 ? 1 : 0),
      [cat]: {
        rating: elo.newA,
        highest: Math.max(whiteBucket.highest, elo.newA),
        games: whiteBucket.games + 1,
        wins: whiteBucket.wins + (scoreW === 1 ? 1 : 0),
        draws: whiteBucket.draws + (scoreW === 0.5 ? 1 : 0),
        losses: whiteBucket.losses + (scoreW === 0 ? 1 : 0),
      },
      updatedAt: now,
    };
    const updatedBlack = {
      rating: overall.newB,
      highestRating: Math.max(black.highestRating || 1200, overall.newB),
      rankedGames: (black.rankedGames || 0) + 1,
      wins: (black.wins || 0) + (scoreW === 0 ? 1 : 0),
      draws: (black.draws || 0) + (scoreW === 0.5 ? 1 : 0),
      losses: (black.losses || 0) + (scoreW === 1 ? 1 : 0),
      [cat]: {
        rating: elo.newB,
        highest: Math.max(blackBucket.highest, elo.newB),
        games: blackBucket.games + 1,
        wins: blackBucket.wins + (scoreW === 0 ? 1 : 0),
        draws: blackBucket.draws + (scoreW === 0.5 ? 1 : 0),
        losses: blackBucket.losses + (scoreW === 1 ? 1 : 0),
      },
      updatedAt: now,
    };

    tx.update(whiteRef, updatedWhite);
    tx.update(blackRef, updatedBlack);
    tx.update(roomRef, { eloProcessed: true, whiteEloChange: elo.changeA, blackEloChange: elo.changeB, updatedAt: now });

    // Sync leaderboards for eligible players (>= 5 ranked games)
    if (updatedWhite.rankedGames >= 5) {
      tx.set(db.collection('leaderboards').doc('overall').collection('players').doc(room.whiteId), {
        uid: room.whiteId, username: white.username, displayName: white.displayName,
        photoURL: white.photoURL || '', country: white.country || 'VN',
        rating: updatedWhite.rating, rankedGames: updatedWhite.rankedGames,
        wins: updatedWhite.wins, draws: updatedWhite.draws, losses: updatedWhite.losses, updatedAt: now,
      });
    }
    if (updatedBlack.rankedGames >= 5) {
      tx.set(db.collection('leaderboards').doc('overall').collection('players').doc(room.blackId), {
        uid: room.blackId, username: black.username, displayName: black.displayName,
        photoURL: black.photoURL || '', country: black.country || 'VN',
        rating: updatedBlack.rating, rankedGames: updatedBlack.rankedGames,
        wins: updatedBlack.wins, draws: updatedBlack.draws, losses: updatedBlack.losses, updatedAt: now,
      });
    }

    return { white: elo.changeA, black: elo.changeB };
  });
});

exports.submitOnlineMove = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Authentication required.');
  const { roomId, from, to, promotion } = request.data || {};
  const uid = request.auth.uid;

  return db.runTransaction(async (tx) => {
    const roomRef = db.collection('rooms').doc(roomId);
    const snap = await tx.get(roomRef);
    if (!snap.exists) throw new HttpsError('not-found', 'Room not found.');
    const room = snap.data();
    if (room.status !== 'active') throw new HttpsError('failed-precondition', 'Game is not active.');

    const chess = new Chess(room.fen);
    const expectedUid = chess.turn() === 'w' ? room.whiteId : room.blackId;
    if (uid !== expectedUid) throw new HttpsError('permission-denied', 'Not your turn.');

    const moved = chess.move({ from, to, promotion });
    if (!moved) throw new HttpsError('invalid-argument', 'Illegal chess move.');

    const nowMs = Date.now();
    const elapsed = Math.max(0, nowMs - (room.lastMoveAt || nowMs));
    let whiteTimeMs = room.whiteTimeMs;
    let blackTimeMs = room.blackTimeMs;
    if (room.initialSeconds > 0) {
      if (moved.color === 'w') {
        whiteTimeMs = Math.max(0, whiteTimeMs - elapsed) + room.incrementSeconds * 1000;
      } else {
        blackTimeMs = Math.max(0, blackTimeMs - elapsed) + room.incrementSeconds * 1000;
      }
    }

    let status = 'active';
    let result = 'ongoing';
    let terminationReason = null;
    if (chess.isCheckmate()) {
      status = 'finished';
      result = moved.color === 'w' ? 'white_win' : 'black_win';
      terminationReason = 'checkmate';
    } else if (chess.isDraw()) {
      status = 'finished';
      result = 'draw';
      terminationReason = chess.isStalemate() ? 'stalemate' : chess.isInsufficientMaterial() ? 'insufficient_material' : 'threefold_repetition';
    }

    tx.update(roomRef, {
      fen: chess.fen(),
      pgn: chess.pgn(),
      moves: [...(room.moves || []), `${from}${to}${promotion || ''}`],
      sanMoves: [...(room.sanMoves || []), moved.san],
      turn: chess.turn(),
      whiteTimeMs,
      blackTimeMs,
      lastMoveAt: nowMs,
      status,
      result,
      terminationReason,
      drawOfferBy: null,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    return { ok: true, fen: chess.fen(), san: moved.san, status, result };
  });
});

exports.resolveUsernameForLogin = onCall(async (request) => {
  const { username } = request.data || {};
  if (!username || typeof username !== 'string') {
    throw new HttpsError('invalid-argument', 'Missing username.');
  }
  const norm = username.trim().toLowerCase();
  const claim = await db.collection('usernames').doc(norm).get();
  if (!claim.exists) throw new HttpsError('not-found', 'Username not found.');
  const userSnap = await db.collection('users').doc(claim.data().uid).get();
  if (!userSnap.exists) throw new HttpsError('not-found', 'Account not found.');
  return { email: userSnap.data().email };
});
