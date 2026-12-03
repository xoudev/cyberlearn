// Deterministic cover decoration: each catalog card gets a unique backdrop derived
// from a stable key (refCode or title) using a seeded PRNG so SSR and client match.

function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Curated, center-safe circuit-board geometry in a 320x180 (true 16:9) space.
const CIRCUIT_TRACES = [
  "M0 30 L40 30 L52 42 L88 42 L100 30 L150 30",
  "M0 52 L24 52 L36 64 L36 96",
  "M30 150 L70 150 L82 138 L82 96 L94 84 L120 84",
  "M320 44 L274 44 L262 56 L210 56",
  "M320 70 L296 70 L284 82 L284 120 L272 132 L230 132 L218 144 L150 144",
  "M320 104 L300 104 L288 116 L250 116",
  "M20 120 L60 120 L72 132 L108 132",
  "M168 36 L200 36 L212 24",
  "M150 156 L120 156 L108 168",
  "M0 88 L28 88 L40 76 L40 40 L52 28 L96 28",
  "M320 150 L286 150 L274 138 L274 100 L262 88 L226 88",
  "M44 168 L44 144 L56 132 L92 132",
  "M276 24 L276 50 L264 62 L232 62",
] as const;

const CIRCUIT_PADS = [
  { x: 148, y: 27 },
  { x: 206, y: 53 },
  { x: 93, y: 25 },
  { x: 147, y: 141 },
  { x: 223, y: 85 },
  { x: 105, y: 129 },
] as const;

const CIRCUIT_VIAS = [
  { x: 36, y: 96, r: 3 },
  { x: 284, y: 120, r: 3 },
  { x: 40, y: 40, r: 2.5 },
  { x: 274, y: 100, r: 2.5 },
  { x: 82, y: 96, r: 2.5 },
  { x: 250, y: 116, r: 2.5 },
  { x: 72, y: 132, r: 2.5 },
  { x: 212, y: 24, r: 2.5 },
  { x: 108, y: 168, r: 2.5 },
] as const;

const CIRCUIT_DOTS = [
  { x: 40, y: 76 },
  { x: 262, y: 56 },
  { x: 56, y: 132 },
  { x: 264, y: 62 },
  { x: 288, y: 116 },
  { x: 52, y: 42 },
] as const;

function shuffle<T>(input: readonly T[], rand: () => number): T[] {
  const a = [...input];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const ai = a[i];
    const aj = a[j];
    if (ai !== undefined && aj !== undefined) {
      a[i] = aj;
      a[j] = ai;
    }
  }
  return a;
}

export interface CoverDecor {
  glowX: number;
  glowY: number;
  gridSize: number;
  mirror: boolean;
  shiftY: number;
  accentOpacity: number;
  faintTraces: string[];
  accentTraces: string[];
  pads: { x: number; y: number }[];
  vias: { x: number; y: number; r: number }[];
  dots: { x: number; y: number }[];
}

export function seededCover(key: string): CoverDecor {
  const rand = mulberry32(hashSeed(key));
  const glowX = Math.round(26 + rand() * 48);
  const glowY = Math.round(28 + rand() * 44);
  const gridSize = 14 + Math.floor(rand() * 8);
  const mirror = rand() < 0.5;
  const shiftY = Math.round(rand() * 6 - 3);
  const accentOpacity = Math.round((0.28 + rand() * 0.1) * 100) / 100;

  const keepCount = 10 + Math.floor(rand() * 3);
  const kept = shuffle(CIRCUIT_TRACES, rand).slice(0, keepCount);
  const accentCount = 3 + Math.floor(rand() * 2);
  const accentTraces = shuffle(kept, rand).slice(0, accentCount);
  const accentSet = new Set(accentTraces);
  const faintTraces = kept.filter((d) => !accentSet.has(d));

  const pads = shuffle(CIRCUIT_PADS, rand).slice(0, 3 + Math.floor(rand() * 3));
  const vias = shuffle(CIRCUIT_VIAS, rand).slice(0, 5 + Math.floor(rand() * 3));
  const dots = shuffle(CIRCUIT_DOTS, rand).slice(0, 3 + Math.floor(rand() * 3));

  return {
    glowX,
    glowY,
    gridSize,
    mirror,
    shiftY,
    accentOpacity,
    faintTraces,
    accentTraces,
    pads: [...pads],
    vias: [...vias],
    dots: [...dots],
  };
}
