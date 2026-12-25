import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateEloUpdate,
  calculateExpectedScore,
  getCategoryFromTime,
  getKFactor,
  sortLeaderboardEntries,
} from './elo';

test('getKFactor respects provisional, established, and master thresholds', () => {
  assert.equal(getKFactor(1200, 0), 40);
  assert.equal(getKFactor(1500, 19), 40);
  assert.equal(getKFactor(1500, 20), 32);
  assert.equal(getKFactor(2399, 50), 32);
  assert.equal(getKFactor(2400, 50), 16);
  assert.equal(getKFactor(2700, 100), 16);
});

test('calculateExpectedScore returns 0.5 for equal ratings', () => {
  assert.equal(calculateExpectedScore(1200, 1200), 0.5);
  assert.ok(calculateExpectedScore(1600, 1200) > 0.9);
  assert.ok(calculateExpectedScore(1200, 1600) < 0.1);
});

test('calculateEloUpdate updates both players accurately', () => {
  const res = calculateEloUpdate({
    ratingA: 1200,
    ratingB: 1200,
    rankedGamesA: 5,
    rankedGamesB: 25,
    scoreA: 1,
  });
  assert.equal(res.kFactorA, 40);
  assert.equal(res.kFactorB, 32);
  assert.equal(res.changeA, 20);
  assert.equal(res.changeB, -16);
  assert.equal(res.newRatingA, 1220);
  assert.equal(res.newRatingB, 1184);
});

test('calculateEloUpdate handles draw between unequal players', () => {
  const res = calculateEloUpdate({
    ratingA: 1200,
    ratingB: 1400,
    rankedGamesA: 30,
    rankedGamesB: 30,
    scoreA: 0.5,
  });
  assert.ok(res.changeA > 0);
  assert.ok(res.changeB < 0);
  assert.equal(res.changeA, -res.changeB);
});

test('getCategoryFromTime classifies time controls properly', () => {
  assert.equal(getCategoryFromTime(60, 0), 'bullet');
  assert.equal(getCategoryFromTime(120, 1), 'bullet');
  assert.equal(getCategoryFromTime(180, 0), 'blitz');
  assert.equal(getCategoryFromTime(300, 3), 'blitz');
  assert.equal(getCategoryFromTime(600, 0), 'rapid');
  assert.equal(getCategoryFromTime(900, 10), 'rapid');
  assert.equal(getCategoryFromTime(1800, 20), 'classical');
  assert.equal(getCategoryFromTime(0, 0), 'unlimited');
});

test('sortLeaderboardEntries breaks ties deterministically', () => {
  const sorted = sortLeaderboardEntries([
    { uid: 'c', username: 'c', displayName: 'c', photoURL: '', country: 'VN', rating: 1500, rankedGames: 10, wins: 6, draws: 2, losses: 2, updatedAt: 1 },
    { uid: 'b', username: 'b', displayName: 'b', photoURL: '', country: 'VN', rating: 1600, rankedGames: 12, wins: 8, draws: 2, losses: 2, updatedAt: 1 },
    { uid: 'a', username: 'a', displayName: 'a', photoURL: '', country: 'VN', rating: 1500, rankedGames: 9, wins: 6, draws: 2, losses: 1, updatedAt: 1 },
  ]);
  assert.deepEqual(sorted.map((e) => e.uid), ['b', 'a', 'c']);
});
