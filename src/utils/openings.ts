export interface OpeningEntry {
  eco: string;
  name: string;
}

/**
 * Real ECO opening book keyed by exact space-joined UCI prefix.
 * Used strictly for honest book move classification — never fabricated.
 */
const OPENING_BOOK: Record<string, OpeningEntry> = {
  // King's Pawn openings
  'e2e4': { eco: 'B00', name: "King's Pawn Opening" },
  'e2e4 e7e5': { eco: 'C20', name: 'Open Game' },
  'e2e4 e7e5 g1f3': { eco: 'C40', name: "King's Knight Opening" },
  'e2e4 e7e5 g1f3 b8c6': { eco: 'C44', name: "King's Knight, Nc6" },
  'e2e4 e7e5 g1f3 b8c6 f1b5': { eco: 'C60', name: 'Ruy Lopez (Spanish)' },
  'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6': { eco: 'C68', name: 'Ruy Lopez, Morphy Defense' },
  'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4': { eco: 'C70', name: 'Ruy Lopez, Columbus Variation' },
  'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6': { eco: 'C78', name: 'Ruy Lopez, Morphy Mainline' },
  'e2e4 e7e5 g1f3 b8c6 f1b5 g8f6': { eco: 'C65', name: 'Ruy Lopez, Berlin Defense' },
  'e2e4 e7e5 g1f3 b8c6 f1c4': { eco: 'C50', name: 'Italian Game' },
  'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5': { eco: 'C53', name: 'Giuoco Piano' },
  'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3': { eco: 'C54', name: 'Giuoco Piano, Main Line' },
  'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6': { eco: 'C55', name: 'Two Knights Defense' },
  'e2e4 e7e5 g1f3 b8c6 d2d4': { eco: 'C44', name: 'Scotch Game' },
  'e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4': { eco: 'C45', name: 'Scotch Game, Accepted' },
  'e2e4 e7e5 g1f3 b8c6 b1c3 g8f6': { eco: 'C47', name: 'Four Knights Game' },
  'e2e4 e7e5 g1f3 g8f6': { eco: 'C42', name: 'Petrov Defense' },
  'e2e4 e7e5 g1f3 d7d6': { eco: 'C41', name: 'Philidor Defense' },
  'e2e4 e7e5 f2f4': { eco: 'C30', name: "King's Gambit" },
  'e2e4 e7e5 b1c3': { eco: 'C25', name: 'Vienna Game' },

  // Sicilian Defense
  'e2e4 c7c5': { eco: 'B20', name: 'Sicilian Defense' },
  'e2e4 c7c5 g1f3': { eco: 'B27', name: 'Sicilian Defense, Open' },
  'e2e4 c7c5 g1f3 d7d6': { eco: 'B50', name: 'Sicilian Defense, d6' },
  'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3': { eco: 'B56', name: 'Sicilian, Classical Setup' },
  'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6': { eco: 'B90', name: 'Sicilian Najdorf' },
  'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 g7g6': { eco: 'B70', name: 'Sicilian Dragon' },
  'e2e4 c7c5 g1f3 b8c6': { eco: 'B30', name: 'Sicilian Defense, Nc6' },
  'e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4': { eco: 'B32', name: 'Sicilian Open, Nc6' },
  'e2e4 c7c5 g1f3 e7e6': { eco: 'B40', name: 'Sicilian Defense, French Variation' },
  'e2e4 c7c5 b1c3': { eco: 'B23', name: 'Closed Sicilian' },
  'e2e4 c7c5 c2c3': { eco: 'B22', name: 'Sicilian Alapin' },

  // French, Caro-Kann, Scandinavian, Pirc
  'e2e4 e7e6': { eco: 'C00', name: 'French Defense' },
  'e2e4 e7e6 d2d4 d7d5': { eco: 'C00', name: 'French Defense, Main' },
  'e2e4 e7e6 d2d4 d7d5 b1c3': { eco: 'C10', name: 'French, Paulsen Variation' },
  'e2e4 e7e6 d2d4 d7d5 e4e5': { eco: 'C02', name: 'French Advance' },
  'e2e4 e7e6 d2d4 d7d5 e4d5': { eco: 'C01', name: 'French Exchange' },
  'e2e4 c7c6': { eco: 'B10', name: 'Caro-Kann Defense' },
  'e2e4 c7c6 d2d4 d7d5': { eco: 'B12', name: 'Caro-Kann, Main' },
  'e2e4 c7c6 d2d4 d7d5 b1c3': { eco: 'B15', name: 'Caro-Kann, Classical' },
  'e2e4 c7c6 d2d4 d7d5 e4e5': { eco: 'B12', name: 'Caro-Kann Advance' },
  'e2e4 d7d5': { eco: 'B01', name: 'Scandinavian Defense' },
  'e2e4 d7d5 e4d5 d8d5': { eco: 'B01', name: 'Scandinavian, Mieses-Kotroc' },
  'e2e4 d7d6': { eco: 'B07', name: 'Pirc Defense' },
  'e2e4 d7d6 d2d4 g8f6 b1c3': { eco: 'B07', name: 'Pirc Defense, Main' },
  'e2e4 g7g6': { eco: 'B06', name: 'Modern Defense' },

  // Queen's Pawn openings
  'd2d4': { eco: 'A40', name: "Queen's Pawn Opening" },
  'd2d4 d7d5': { eco: 'D00', name: 'Closed Game' },
  'd2d4 d7d5 c2c4': { eco: 'D06', name: "Queen's Gambit" },
  'd2d4 d7d5 c2c4 e7e6': { eco: 'D30', name: "Queen's Gambit Declined" },
  'd2d4 d7d5 c2c4 d5c4': { eco: 'D20', name: "Queen's Gambit Accepted" },
  'd2d4 d7d5 c2c4 c7c6': { eco: 'D10', name: 'Slav Defense' },
  'd2d4 d7d5 g1f3 g8f6 c1f4': { eco: 'D02', name: 'London System' },
  'd2d4 d7d5 c1f4': { eco: 'D00', name: 'London System' },
  'd2d4 g8f6': { eco: 'A45', name: 'Indian Game' },
  'd2d4 g8f6 c2c4 g7g6': { eco: 'E60', name: "King's Indian Defense" },
  'd2d4 g8f6 c2c4 g7g6 b1c3 f8g7': { eco: 'E61', name: "King's Indian, Main" },
  'd2d4 g8f6 c2c4 g7g6 b1c3 d7d5': { eco: 'D80', name: 'Grünfeld Defense' },
  'd2d4 g8f6 c2c4 e7e6 b1c3 f8b4': { eco: 'E20', name: 'Nimzo-Indian Defense' },
  'd2d4 g8f6 c2c4 e7e6 g1f3 b7b6': { eco: 'E12', name: "Queen's Indian Defense" },
  'd2d4 f7f5': { eco: 'A80', name: 'Dutch Defense' },

  // Flank openings
  'c2c4': { eco: 'A10', name: 'English Opening' },
  'c2c4 e7e5': { eco: 'A20', name: 'English Opening, Reversed Sicilian' },
  'c2c4 c7c5': { eco: 'A30', name: 'English Opening, Symmetrical' },
  'g1f3': { eco: 'A04', name: 'Réti Opening' },
  'g1f3 d7d5 c2c4': { eco: 'A09', name: 'Réti Opening, Main' },
};

export function lookupOpening(uciMoves: string[]): OpeningEntry | null {
  if (uciMoves.length === 0) return null;
  const key = uciMoves.join(' ');
  return OPENING_BOOK[key] ?? null;
}

export function findDeepestOpening(uciMoves: string[]): OpeningEntry | null {
  let deepest: OpeningEntry | null = null;
  for (let i = 1; i <= Math.min(uciMoves.length, 12); i++) {
    const entry = lookupOpening(uciMoves.slice(0, i));
    if (entry) deepest = entry;
  }
  return deepest;
}
