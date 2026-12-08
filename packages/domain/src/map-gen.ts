import { nextFloat, nextInt, pickOne, type RngStreams } from './prng.js';
import type { MapGraph, MapNode, RoomType } from './types.js';

const COLS = 7;
const FLOORS = 15;
const NUM_PATHS = 6;

function nodeId(floor: number, col: number): string {
  return `f${floor}_c${col}`;
}

export interface MapGenOptions {
  spawnBurningElite?: boolean;
  highEliteRate?: boolean;
}

function chooseRoomType(
  rng: RngStreams,
  floor: number,
  parentTypes: RoomType[],
  highEliteRate: boolean
): RoomType {
  if (floor === 1) return 'monster';
  if (floor === 8) return 'treasure';
  if (floor === 14) return 'rest';
  if (floor === 15) return 'boss';

  const forbidElite = floor < 6 || parentTypes.includes('elite');
  const forbidRest = floor < 6 || floor === 13 || parentTypes.includes('rest');
  const forbidShop = parentTypes.includes('shop');

  const candidates: { type: RoomType; weight: number }[] = [
    { type: 'monster', weight: 44 },
    { type: 'event', weight: 22 },
    { type: 'elite', weight: forbidElite ? 0 : highEliteRate ? 18 : 12 },
    { type: 'rest', weight: forbidRest ? 0 : 13 },
    { type: 'shop', weight: forbidShop ? 0 : 8 },
  ];

  const total = candidates.reduce((acc, c) => acc + c.weight, 0);
  let roll = nextFloat(rng, 'map') * total;
  for (const c of candidates) {
    if (c.weight <= 0) continue;
    if (roll < c.weight) return c.type;
    roll -= c.weight;
  }
  return 'monster';
}

export function generateActMap(
  rng: RngStreams,
  act: number,
  bossEncounterIds: string[],
  options: MapGenOptions = {}
): MapGraph {
  const bossEncounterId = pickOne(rng, 'map', bossEncounterIds);
  const nodes: Record<string, MapNode> = {};
  const bossId = nodeId(FLOORS, 3);

  nodes[bossId] = {
    id: bossId,
    floor: FLOORS,
    col: 3,
    type: 'boss',
    nextIds: [],
  };

  const floorEdges: Map<number, Set<string>> = new Map();
  for (let f = 1; f < FLOORS; f++) floorEdges.set(f, new Set());

  const startColsUsed = new Set<number>();

  for (let p = 0; p < NUM_PATHS; p++) {
    let col = nextInt(rng, 'map', 0, COLS - 1);
    if (p < 2 && startColsUsed.has(col)) {
      col = (col + 3) % COLS;
    }
    startColsUsed.add(col);

    let currId = nodeId(1, col);
    if (!nodes[currId]) {
      nodes[currId] = { id: currId, floor: 1, col, type: 'monster', nextIds: [] };
    }

    for (let floor = 1; floor < FLOORS - 1; floor++) {
      const existingEdges = floorEdges.get(floor)!;
      const possibleNextCols: number[] = [];
      for (const delta of [-1, 0, 1]) {
        const nc = col + delta;
        if (nc < 0 || nc >= COLS) continue;
        let crosses = false;
        for (const edgeStr of existingEdges) {
          const [scStr, ecStr] = edgeStr.split(':');
          const sc = Number(scStr);
          const ec = Number(ecStr);
          if ((sc < col && ec > nc) || (sc > col && ec < nc)) {
            crosses = true;
            break;
          }
        }
        if (!crosses) possibleNextCols.push(nc);
      }

      const nextCol =
        possibleNextCols.length > 0 ? pickOne(rng, 'map', possibleNextCols) : col;
      existingEdges.add(`${col}:${nextCol}`);

      const nextId = nodeId(floor + 1, nextCol);
      if (!nodes[nextId]) {
        nodes[nextId] = {
          id: nextId,
          floor: floor + 1,
          col: nextCol,
          type: 'monster',
          nextIds: [],
        };
      }
      if (!nodes[currId]!.nextIds.includes(nextId)) {
        nodes[currId]!.nextIds.push(nextId);
      }

      col = nextCol;
      currId = nextId;
    }

    if (!nodes[currId]!.nextIds.includes(bossId)) {
      nodes[currId]!.nextIds.push(bossId);
    }
  }

  const parentMap: Record<string, RoomType[]> = {};
  for (let floor = 1; floor <= FLOORS - 1; floor++) {
    const floorNodes = Object.values(nodes)
      .filter((n) => n.floor === floor)
      .sort((a, b) => a.col - b.col);
    for (const n of floorNodes) {
      const pTypes = parentMap[n.id] ?? [];
      n.type = chooseRoomType(rng, floor, pTypes, Boolean(options.highEliteRate));
      for (const childId of n.nextIds) {
        if (!parentMap[childId]) parentMap[childId] = [];
        parentMap[childId]!.push(n.type);
      }
    }
  }

  // Designate 1 Burning Elite if Emerald Key is still uncollected!
  if (options.spawnBurningElite) {
    let elites = Object.values(nodes).filter((n) => n.type === 'elite');
    if (elites.length === 0) {
      const fallbackCandidates = Object.values(nodes).filter(
        (n) => n.floor >= 6 && n.floor <= 13 && n.floor !== 8 && n.type === 'monster'
      );
      if (fallbackCandidates.length > 0) {
        const promoted = pickOne(rng, 'map', fallbackCandidates);
        promoted.type = 'elite';
        elites = [promoted];
      }
    }
    if (elites.length > 0) {
      const burning = pickOne(rng, 'map', elites);
      burning.isBurningElite = true;
    }
  }

  for (const n of Object.values(nodes)) {
    n.nextIds.sort((a, b) => (nodes[a]?.col ?? 0) - (nodes[b]?.col ?? 0));
  }

  const startNodeIds = Object.values(nodes)
    .filter((n) => n.floor === 1)
    .sort((a, b) => a.col - b.col)
    .map((n) => n.id);

  return {
    act,
    bossEncounterId,
    nodes,
    startNodeIds,
  };
}

export function generateAct4Map(bossEncounterId: string): MapGraph {
  const n1: MapNode = { id: 'f1_c3', floor: 1, col: 3, type: 'rest', nextIds: ['f2_c3'] };
  const n2: MapNode = { id: 'f2_c3', floor: 2, col: 3, type: 'shop', nextIds: ['f3_c3'] };
  const n3: MapNode = { id: 'f3_c3', floor: 3, col: 3, type: 'elite', nextIds: ['f4_c3'] };
  const n4: MapNode = { id: 'f4_c3', floor: 4, col: 3, type: 'boss', nextIds: [] };
  return {
    act: 4,
    bossEncounterId,
    nodes: {
      [n1.id]: n1,
      [n2.id]: n2,
      [n3.id]: n3,
      [n4.id]: n4,
    },
    startNodeIds: [n1.id],
  };
}
