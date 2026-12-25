# ChessHard Firestore Security Specification

## Data Invariants
1. Private user records (`/users/{userId}`) containing `email` are strictly accessible only by `request.auth.uid == userId`.
2. Public profiles (`/publicProfiles/{userId}`) never expose email or credentials; competitive rating fields (`rating`, `highestRating`, `rankedGames`, `wins`, `draws`, `losses`) must initialize to 1200 / 0 on create and cannot be modified by clients.
3. Leaderboards (`/leaderboards/{category}/players/{userId}`) and rating history (`/users/{userId}/ratingHistory/{entryId}`) are strictly read-only for clients (`allow write: if false;`) to prevent competitive ELO manipulation.
4. Saved games (`/games/{gameId}`) and analyses (`/analyses/{analysisId}`) belong strictly to `ownerId == request.auth.uid` and enforce strict schema keys and size limits.
5. Online rooms (`/rooms/{roomId}`) prevent self-joining, protect `hostId`/`whiteId`, enforce turn/participant checks, and lock finished/aborted games from further updates.
6. Matchmaking entries (`/matchmaking/{entryId}`) require `entryId == request.auth.uid` to prevent duplicate entries.
7. Usernames (`/usernames/{normalizedUsername}`) are unique, immutable once claimed, and contain no PII.

## Dirty Dozen Adversarial Payloads
1. Cross-user PII read: `GET /users/victimUid` as `attackerUid` -> DENIED.
2. Self-boost ELO on create: `CREATE /publicProfiles/attacker` with `rating: 3000` -> DENIED.
3. Direct ELO edit on update: `UPDATE /publicProfiles/attacker` changing `rating: 2500` -> DENIED.
4. Fake leaderboard insert: `CREATE /leaderboards/overall/players/attacker` -> DENIED.
5. Shadow field injection: `CREATE /games/g1` with extra `isAdmin: true` -> DENIED.
6. Oversized PGN / ID poisoning: `CREATE /games/<200-char-id>` -> DENIED.
7. Unauthorized game read: `LIST /games` without `where('ownerId', '==', auth.uid)` -> DENIED.
8. Tampered room ownership: `UPDATE /rooms/r1` changing `hostId` -> DENIED.
9. Post-finish room mutation: `UPDATE /rooms/r1` when `resource.data.status == 'finished'` -> DENIED.
10. Duplicate matchmaking ticket: `CREATE /matchmaking/otherUid` as `attackerUid` -> DENIED.
11. Self-join online room: `UPDATE /rooms/r1` setting `guestId = hostId` -> DENIED.
12. Fake rating history insert: `CREATE /users/attacker/ratingHistory/h1` -> DENIED.
