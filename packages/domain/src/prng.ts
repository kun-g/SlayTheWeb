export type RngChannel = 'map' | 'shuffle' | 'ai' | 'rewards' | 'events';

export interface RngStreams {
  map: number;
  shuffle: number;
  ai: number;
  rewards: number;
  events: number;
}

export function hashSeed(seedText: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedText.length; i++) {
    h ^= seedText.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h === 0 ? 0x9e3779b9 : h >>> 0;
}

export function createRngStreams(seedText: string): RngStreams {
  const base = hashSeed(seedText);
  return {
    map: (base ^ 0x13579bdf) >>> 0,
    shuffle: (base ^ 0x2468ace1) >>> 0,
    ai: (base ^ 0x9e3779b9) >>> 0,
    rewards: (base ^ 0x85ebca6b) >>> 0,
    events: (base ^ 0xc2b2ae35) >>> 0,
  };
}

/**
 * Pure Mulberry32 step mutating only the requested channel cursor on a cloned/draft RngStreams.
 */
export function nextFloat(rng: RngStreams, channel: RngChannel): number {
  let t = (rng[channel] + 0x6d2b79f5) >>> 0;
  rng[channel] = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function nextInt(rng: RngStreams, channel: RngChannel, min: number, max: number): number {
  if (max <= min) return min;
  const f = nextFloat(rng, channel);
  return min + Math.floor(f * (max - min + 1));
}

export function pickOne<T>(rng: RngStreams, channel: RngChannel, list: readonly T[]): T {
  if (list.length === 0) {
    throw new Error(`pickOne called on empty list (channel=${channel})`);
  }
  const idx = nextInt(rng, channel, 0, list.length - 1);
  return list[idx]!;
}

export function shuffleArray<T>(rng: RngStreams, channel: RngChannel, input: readonly T[]): T[] {
  const arr = [...input];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = nextInt(rng, channel, 0, i);
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}
