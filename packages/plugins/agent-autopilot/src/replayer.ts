import type { RunState } from '@slaytheweb/domain';
import type { TrajectoryFrame, TrajectorySummary } from './trajectory.js';

export interface ParsedTrajectoryBundle {
  ok: boolean;
  frames: TrajectoryFrame[];
  summary: TrajectorySummary | null;
  error?: string;
}

export interface EnemyFrameDelta {
  uid: string;
  name: string;
  hpBefore: number;
  hpAfter: number;
  hpDelta: number;
  blockDelta: number;
  slain: boolean;
}

export interface FrameDiffReport {
  step: number;
  hpDelta: number;
  goldDelta: number;
  floorDelta: number;
  blockDelta: number;
  phaseChange: string | null;
  deckAdded: string[];
  deckRemoved: string[];
  enemyDeltas: EnemyFrameDelta[];
  badges: string[];
}

export function parseTrajectoryBundle(jsonlText: string): ParsedTrajectoryBundle {
  if (!jsonlText || !jsonlText.trim()) {
    return { ok: false, frames: [], summary: null, error: 'JSONL 内容为空' };
  }
  const frames: TrajectoryFrame[] = [];
  let summary: TrajectorySummary | null = null;

  const lines = jsonlText.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!.trim();
    if (!line) continue;
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(line) as Record<string, unknown>;
    } catch (err) {
      return {
        ok: false,
        frames: [],
        summary: null,
        error: `第 ${i + 1} 行 JSON 解析失败：${err instanceof Error ? err.message : String(err)}`,
      };
    }

    if (parsed.recordType === 'summary' && parsed.summary && typeof parsed.summary === 'object') {
      summary = parsed.summary as TrajectorySummary;
      continue;
    }

    const snap = parsed.snapshotAfter as RunState | undefined;
    if (!snap || typeof snap !== 'object' || !snap.phase) {
      return {
        ok: false,
        frames: [],
        summary: null,
        error: `第 ${i + 1} 行缺少有效的 snapshotAfter 状态快照`,
      };
    }

    frames.push({
      step: typeof parsed.step === 'number' ? parsed.step : frames.length + 1,
      timestamp: typeof parsed.timestamp === 'string' ? parsed.timestamp : '',
      actor: (parsed.actor as TrajectoryFrame['actor']) ?? 'heuristic',
      thought: typeof parsed.thought === 'string' ? parsed.thought : '',
      command: parsed.command as TrajectoryFrame['command'],
      toolName: typeof parsed.toolName === 'string' ? parsed.toolName : undefined,
      toolArgs: parsed.toolArgs as Record<string, unknown> | undefined,
      ok: parsed.ok !== false,
      error: typeof parsed.error === 'string' ? parsed.error : undefined,
      hotObservationBefore: (parsed.hotObservationBefore ?? {}) as TrajectoryFrame['hotObservationBefore'],
      snapshotAfter: snap,
    });
  }

  if (frames.length === 0) {
    return { ok: false, frames: [], summary: null, error: '未在 JSONL 中找到任何有效的 step 轨迹帧' };
  }

  return { ok: true, frames, summary };
}

export function computeFrameDiff(
  prevState: RunState | null,
  frame: TrajectoryFrame
): FrameDiffReport {
  const after = frame.snapshotAfter;
  const parseLeadInt = (v: unknown, fallback: number): number => {
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    if (typeof v === 'string') {
      const n = Number(v.split('/')[0]);
      if (Number.isFinite(n)) return n;
    }
    return fallback;
  };
  const beforeHp = prevState ? prevState.hp : parseLeadInt(frame.hotObservationBefore?.hp, after.hp);
  const beforeGold = prevState ? prevState.gold : parseLeadInt(frame.hotObservationBefore?.gold, after.gold);
  const beforeFloor = prevState ? prevState.floor : parseLeadInt(frame.hotObservationBefore?.floor, after.floor);
  const beforePhase = prevState ? prevState.phase : String(frame.hotObservationBefore?.phase ?? after.phase);
  const hotCombat = frame.hotObservationBefore?.combat as { block?: number } | undefined;
  const beforeBlock = prevState?.combat?.playerBlock ?? (typeof hotCombat?.block === 'number' ? hotCombat.block : 0);
  const afterBlock = after.combat?.playerBlock ?? 0;

  const hpDelta = after.hp - beforeHp;
  const goldDelta = after.gold - beforeGold;
  const floorDelta = after.floor - beforeFloor;
  const blockDelta = afterBlock - beforeBlock;
  const phaseChange = beforePhase !== after.phase ? `${beforePhase} → ${after.phase}` : null;

  const deckAdded: string[] = [];
  const deckRemoved: string[] = [];
  if (prevState) {
    const prevByUid = new Map(prevState.masterDeck.map((c) => [c.uid, c.defId]));
    const nextByUid = new Map(after.masterDeck.map((c) => [c.uid, c.defId]));
    for (const [uid, defId] of nextByUid.entries()) {
      const oldDef = prevByUid.get(uid);
      if (!oldDef) deckAdded.push(`+${defId}`);
      else if (oldDef !== defId) deckAdded.push(`⚒ ${oldDef}→${defId}`);
    }
    for (const [uid, defId] of prevByUid.entries()) {
      if (!nextByUid.has(uid)) deckRemoved.push(`-${defId}`);
    }
  }

  const enemyDeltas: EnemyFrameDelta[] = [];
  const prevEnemies = prevState?.combat?.enemies ?? [];
  const afterEnemies = after.combat?.enemies ?? [];
  for (const prevEn of prevEnemies) {
    const curEn = afterEnemies.find((e) => e.uid === prevEn.uid);
    const hpAfter = curEn ? curEn.hp : 0;
    const blkAfter = curEn ? curEn.block : 0;
    const dHp = hpAfter - prevEn.hp;
    const dBlk = blkAfter - prevEn.block;
    const slain = prevEn.hp > 0 && hpAfter <= 0;
    if (dHp !== 0 || dBlk !== 0 || slain) {
      enemyDeltas.push({
        uid: prevEn.uid,
        name: prevEn.name,
        hpBefore: prevEn.hp,
        hpAfter,
        hpDelta: dHp,
        blockDelta: dBlk,
        slain,
      });
    }
  }

  const badges: string[] = [];
  if (phaseChange) badges.push(`阶段 ${phaseChange}`);
  if (floorDelta !== 0) badges.push(`层数 ${floorDelta > 0 ? `+${floorDelta}` : floorDelta}F`);
  if (hpDelta !== 0) badges.push(`生命 ${hpDelta > 0 ? `+${hpDelta}` : hpDelta}`);
  if (blockDelta !== 0 && (prevState?.combat || after.combat)) {
    badges.push(`格挡 ${blockDelta > 0 ? `+${blockDelta}` : blockDelta}`);
  }
  if (goldDelta !== 0) badges.push(`金币 ${goldDelta > 0 ? `+${goldDelta}` : goldDelta}G`);
  for (const ed of enemyDeltas) {
    if (ed.slain) badges.push(`💀 击杀 ${ed.name}`);
    else if (ed.hpDelta !== 0) badges.push(`${ed.name} HP ${ed.hpDelta > 0 ? `+${ed.hpDelta}` : ed.hpDelta}`);
  }
  for (const da of deckAdded) badges.push(`牌组 ${da}`);
  for (const dr of deckRemoved) badges.push(`删牌 ${dr}`);
  if (badges.length === 0) badges.push('状态无数值突变');

  return {
    step: frame.step,
    hpDelta,
    goldDelta,
    floorDelta,
    blockDelta,
    phaseChange,
    deckAdded,
    deckRemoved,
    enemyDeltas,
    badges,
  };
}

export class TrajectoryReplayer {
  private readonly frames: TrajectoryFrame[];
  private cursor = 0;

  constructor(frames: readonly TrajectoryFrame[]) {
    if (frames.length === 0) {
      throw new Error('TrajectoryReplayer requires at least 1 frame');
    }
    this.frames = [...frames];
  }

  public get length(): number {
    return this.frames.length;
  }

  public get index(): number {
    return this.cursor;
  }

  public seek(idx: number): TrajectoryFrame {
    this.cursor = Math.max(0, Math.min(this.frames.length - 1, idx));
    return this.frames[this.cursor]!;
  }

  public next(): TrajectoryFrame {
    return this.seek(this.cursor + 1);
  }

  public prev(): TrajectoryFrame {
    return this.seek(this.cursor - 1);
  }

  public getCurrentFrame(): TrajectoryFrame {
    return this.frames[this.cursor]!;
  }

  public getCurrentDiff(): FrameDiffReport {
    const prev = this.cursor > 0 ? this.frames[this.cursor - 1]!.snapshotAfter : null;
    return computeFrameDiff(prev, this.frames[this.cursor]!);
  }
}
