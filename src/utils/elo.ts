import type { LeaderboardEntry, TimeCategory } from '../types/chess';

export interface EloCalculationInput {
  ratingA: number;
  ratingB: number;
  rankedGamesA: number;
  rankedGamesB: number;
  /** 1 = A wins, 0.5 = draw, 0 = B wins */
  scoreA: 1 | 0.5 | 0;
}

export interface EloCalculationResult {
  expectedA: number;
  expectedB: number;
  kFactorA: number;
  kFactorB: number;
  newRatingA: number;
  newRatingB: number;
  changeA: number;
  changeB: number;
}

export function getKFactor(rating: number, rankedGames: number): number {
  if (rankedGames < 20) return 40;
  if (rating >= 2400) return 16;
  return 32;
}

export function calculateExpectedScore(ratingA: number, ratingB: number): number {
  return 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
}

export function calculateEloUpdate(input: EloCalculationInput): EloCalculationResult {
  const expectedA = calculateExpectedScore(input.ratingA, input.ratingB);
  const expectedB = 1 - expectedA;
  const kFactorA = getKFactor(input.ratingA, input.rankedGamesA);
  const kFactorB = getKFactor(input.ratingB, input.rankedGamesB);

  const scoreB = 1 - input.scoreA;
  const rawChangeA = kFactorA * (input.scoreA - expectedA);
  const rawChangeB = kFactorB * (scoreB - expectedB);

  const changeA = Math.round(rawChangeA);
  const changeB = Math.round(rawChangeB);

  return {
    expectedA: Number(expectedA.toFixed(4)),
    expectedB: Number(expectedB.toFixed(4)),
    kFactorA,
    kFactorB,
    newRatingA: Math.max(100, input.ratingA + changeA),
    newRatingB: Math.max(100, input.ratingB + changeB),
    changeA,
    changeB,
  };
}

export function getCategoryFromTime(initialSeconds: number, incrementSeconds: number): TimeCategory {
  if (initialSeconds <= 0) return 'unlimited';
  const estimated = initialSeconds + incrementSeconds * 40;
  if (estimated < 180) return 'bullet';
  if (estimated < 600) return 'blitz';
  if (estimated < 1800) return 'rapid';
  return 'classical';
}

export function sortLeaderboardEntries(entries: LeaderboardEntry[]): LeaderboardEntry[] {
  return [...entries].sort((a, b) => {
    if (b.rating !== a.rating) return b.rating - a.rating;
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (a.rankedGames !== b.rankedGames) return a.rankedGames - b.rankedGames;
    return a.uid.localeCompare(b.uid);
  });
}

export function formatWinRate(wins: number, total: number): string {
  if (total <= 0) return '0%';
  return `${((wins / total) * 100).toFixed(1)}%`;
}
