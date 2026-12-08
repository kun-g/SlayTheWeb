import type { CharacterId, ContentCatalog, GameCommand } from '@slaytheweb/domain';
import { GameEngine } from '@slaytheweb/application';
import {
  applyThemePack,
  createClassicCatalog,
  THEME_PACKS,
  type ThemePackId,
} from '@slaytheweb/content-classic';
import {
  BENCHMARK_SUITES,
  buildHotObservation,
  decideNextHeuristicAction,
  invokeAgentTool,
  serializeTrajectoryJsonl,
  stepWithSandboxedPolicy,
  summarizeTrajectory,
  type AgentSessionMemory,
  type BenchmarkId,
  type HotObservation,
  type TrajectoryFrame,
  type TrajectorySummary,
} from '@slaytheweb/plugin-agent-autopilot';
import { createNodeVmExecutor } from './node-sandbox.js';

export interface CreateGymSessionOptions {
  seed?: string;
  characterId?: CharacterId;
  ascension?: number;
  themeId?: ThemePackId;
  benchmarkId?: BenchmarkId;
}

export interface GymSessionRecord {
  id: string;
  createdAt: string;
  benchmarkId?: BenchmarkId;
  engine: GameEngine;
  memory: AgentSessionMemory;
  frames: TrajectoryFrame[];
}

export interface GymStepResponse {
  ok: boolean;
  sessionId: string;
  step: number;
  isReadOnly?: boolean;
  thought: string;
  rewardDelta: number;
  done: boolean;
  outcome: 'victory' | 'defeat' | 'in_progress';
  hotObservation: HotObservation;
  data?: unknown;
  error?: string;
}

export class GymSessionManager {
  private readonly baseCatalog: ContentCatalog;
  private readonly sessions = new Map<string, GymSessionRecord>();
  private nextId = 1;
  private readonly vmExecutor = createNodeVmExecutor();

  constructor(baseCatalog?: ContentCatalog) {
    this.baseCatalog = baseCatalog ?? createClassicCatalog();
  }

  public getCatalog(themeId: ThemePackId = 'classic'): ContentCatalog {
    return applyThemePack(this.baseCatalog, themeId);
  }

  public createSession(opts: CreateGymSessionOptions = {}): {
    sessionId: string;
    benchmarkId?: BenchmarkId;
    hotObservation: HotObservation;
  } {
    const id = `gym_${this.nextId++}`;
    const themeId = opts.themeId ?? 'classic';
    const themedCatalog = this.getCatalog(themeId);

    let engine: GameEngine;
    if (opts.benchmarkId) {
      const suite = BENCHMARK_SUITES.find((s) => s.id === opts.benchmarkId);
      if (!suite) {
        throw new Error(`Unknown benchmarkId: ${opts.benchmarkId}`);
      }
      const initSt = suite.buildInitialState(themedCatalog);
      engine = new GameEngine(themedCatalog, initSt.seed, initSt.characterId, initSt.ascension);
      engine.setThemeCatalog(themedCatalog, THEME_PACKS[themeId].actTitles);
      engine.restoreSnapshot(initSt, `GYM_BENCH_INIT:${suite.id}`);
    } else {
      engine = new GameEngine(
        themedCatalog,
        opts.seed ?? `GYM-SEED-${this.nextId}`,
        opts.characterId ?? 'ironclad',
        opts.ascension ?? 0
      );
      engine.setThemeCatalog(themedCatalog, THEME_PACKS[themeId].actTitles);
    }

    const memory: AgentSessionMemory = { notes: '' };
    this.sessions.set(id, {
      id,
      createdAt: new Date().toISOString(),
      benchmarkId: opts.benchmarkId,
      engine,
      memory,
      frames: [],
    });

    return {
      sessionId: id,
      benchmarkId: opts.benchmarkId,
      hotObservation: buildHotObservation(engine.getViewModel(), memory.notes),
    };
  }

  public listSessions(): Array<{
    sessionId: string;
    createdAt: string;
    seed: string;
    characterId: CharacterId;
    ascension: number;
    phase: string;
    floor: number;
    steps: number;
    benchmarkId?: BenchmarkId;
  }> {
    return Array.from(this.sessions.values()).map((rec) => {
      const st = rec.engine.getState();
      return {
        sessionId: rec.id,
        createdAt: rec.createdAt,
        seed: st.seed,
        characterId: st.characterId,
        ascension: st.ascension,
        phase: st.phase,
        floor: st.floor,
        steps: rec.frames.length,
        benchmarkId: rec.benchmarkId,
      };
    });
  }

  public getSession(sessionId: string): GymSessionRecord {
    const rec = this.sessions.get(sessionId);
    if (!rec) throw new Error(`Session not found: ${sessionId}`);
    return rec;
  }

  public getObservation(sessionId: string): {
    sessionId: string;
    step: number;
    done: boolean;
    outcome: 'victory' | 'defeat' | 'in_progress';
    hotObservation: HotObservation;
    summary: TrajectorySummary;
  } {
    const rec = this.getSession(sessionId);
    const st = rec.engine.getState();
    const done = this.isSessionDone(rec);
    const outcome =
      st.phase === 'victory' ? 'victory' : st.phase === 'defeat' ? 'defeat' : 'in_progress';
    return {
      sessionId: rec.id,
      step: rec.frames.length,
      done,
      outcome,
      hotObservation: buildHotObservation(rec.engine.getViewModel(), rec.memory.notes),
      summary: summarizeTrajectory(rec.frames, st),
    };
  }

  public queryCold(sessionId: string, scope: string): { ok: boolean; data?: unknown; error?: string } {
    const rec = this.getSession(sessionId);
    const res = invokeAgentTool(rec.engine, rec.memory, 'query_cold_state', { scope });
    return { ok: res.ok, data: res.data, error: res.error };
  }

  public stepCommand(
    sessionId: string,
    command: GameCommand,
    thought = 'External Gym Command'
  ): GymStepResponse {
    const rec = this.getSession(sessionId);
    const prevSt = rec.engine.exportSnapshot();
    const beforeHot = buildHotObservation(rec.engine.getViewModel(), rec.memory.notes);

    const res = rec.engine.dispatch(command, `GYM:${command.type}`);
    const afterSt = rec.engine.exportSnapshot();
    rec.frames.push({
      step: rec.frames.length + 1,
      timestamp: new Date().toISOString(),
      actor: 'human',
      thought,
      command,
      ok: res.ok,
      error: res.error,
      hotObservationBefore: beforeHot,
      snapshotAfter: afterSt,
    });

    const rewardDelta = this.computeRewardShaping(prevSt, afterSt, res.ok);
    const done = this.isSessionDone(rec);
    const outcome =
      afterSt.phase === 'victory' ? 'victory' : afterSt.phase === 'defeat' ? 'defeat' : 'in_progress';

    return {
      ok: res.ok,
      sessionId: rec.id,
      step: rec.frames.length,
      thought,
      rewardDelta,
      done,
      outcome,
      hotObservation: buildHotObservation(rec.engine.getViewModel(), rec.memory.notes),
      error: res.error,
    };
  }

  public stepTool(
    sessionId: string,
    toolName: string,
    toolArgs: Record<string, unknown>,
    thought = `Tool:${toolName}`
  ): GymStepResponse {
    const rec = this.getSession(sessionId);
    const prevSt = rec.engine.exportSnapshot();
    const beforeHot = buildHotObservation(rec.engine.getViewModel(), rec.memory.notes);
    const toolRes = invokeAgentTool(rec.engine, rec.memory, toolName, toolArgs);
    const afterSt = rec.engine.exportSnapshot();

    if (toolRes.isReadOnly) {
      return {
        ok: toolRes.ok,
        sessionId: rec.id,
        step: rec.frames.length,
        isReadOnly: true,
        thought,
        rewardDelta: toolRes.ok ? 0 : -0.2,
        done: this.isSessionDone(rec),
        outcome:
          afterSt.phase === 'victory' ? 'victory' : afterSt.phase === 'defeat' ? 'defeat' : 'in_progress',
        hotObservation: buildHotObservation(rec.engine.getViewModel(), rec.memory.notes),
        data: toolRes.data,
        error: toolRes.error,
      };
    }

    rec.frames.push({
      step: rec.frames.length + 1,
      timestamp: new Date().toISOString(),
      actor: 'human',
      thought,
      command: toolRes.command,
      toolName,
      toolArgs,
      ok: toolRes.ok,
      error: toolRes.error,
      hotObservationBefore: beforeHot,
      snapshotAfter: afterSt,
    });

    return {
      ok: toolRes.ok,
      sessionId: rec.id,
      step: rec.frames.length,
      thought,
      rewardDelta: this.computeRewardShaping(prevSt, afterSt, toolRes.ok),
      done: this.isSessionDone(rec),
      outcome:
        afterSt.phase === 'victory' ? 'victory' : afterSt.phase === 'defeat' ? 'defeat' : 'in_progress',
      hotObservation: buildHotObservation(rec.engine.getViewModel(), rec.memory.notes),
      error: toolRes.error,
    };
  }

  public async stepPolicy(
    sessionId: string,
    spec: { kind: 'heuristic' } | { kind: 'sandbox_script'; code: string; timeoutMs?: number }
  ): Promise<GymStepResponse> {
    const rec = this.getSession(sessionId);
    if (spec.kind === 'heuristic') {
      const dec = decideNextHeuristicAction(rec.engine);
      if (!dec) {
        const obs = this.getObservation(sessionId);
        return {
          ok: false,
          sessionId,
          step: obs.step,
          thought: '当前会话已处于终态',
          rewardDelta: 0,
          done: true,
          outcome: obs.outcome,
          hotObservation: obs.hotObservation,
          error: 'Session already terminated',
        };
      }
      return this.stepCommand(sessionId, dec.command, dec.thought);
    }

    const prevSt = rec.engine.exportSnapshot();
    const beforeHot = buildHotObservation(rec.engine.getViewModel(), rec.memory.notes);
    const res = await stepWithSandboxedPolicy(rec.engine, rec.memory, spec.code, {
      timeoutMs: spec.timeoutMs ?? 250,
      executor: this.vmExecutor,
    });
    const afterSt = rec.engine.exportSnapshot();
    rec.frames.push({
      step: rec.frames.length + 1,
      timestamp: new Date().toISOString(),
      actor: 'sandbox',
      thought: res.thought,
      command: res.command,
      ok: res.ok,
      error: res.error,
      hotObservationBefore: beforeHot,
      snapshotAfter: afterSt,
    });

    return {
      ok: res.ok,
      sessionId: rec.id,
      step: rec.frames.length,
      isReadOnly: res.isReadOnly,
      thought: res.thought,
      rewardDelta: this.computeRewardShaping(prevSt, afterSt, res.ok),
      done: this.isSessionDone(rec),
      outcome:
        afterSt.phase === 'victory' ? 'victory' : afterSt.phase === 'defeat' ? 'defeat' : 'in_progress',
      hotObservation: buildHotObservation(rec.engine.getViewModel(), rec.memory.notes),
      error: res.error,
    };
  }

  public forkSession(sessionId: string, frameIndex?: number): {
    forkedSessionId: string;
    forkedFromStep: number;
    hotObservation: HotObservation;
  } {
    const src = this.getSession(sessionId);
    const id = `gym_${this.nextId++}`;
    const cat = src.engine.getCatalog();

    let targetSnap = src.engine.exportSnapshot();
    let copiedFrames: TrajectoryFrame[] = [...src.frames];
    let forkedStep = src.frames.length;

    if (frameIndex !== undefined) {
      if (frameIndex < 0 || frameIndex >= src.frames.length) {
        throw new Error(`Invalid frameIndex ${frameIndex} (0..${src.frames.length - 1})`);
      }
      targetSnap = structuredClone(src.frames[frameIndex]!.snapshotAfter);
      copiedFrames = src.frames.slice(0, frameIndex + 1).map((f) => structuredClone(f));
      forkedStep = frameIndex + 1;
    }

    const clonedEngine = new GameEngine(cat, targetSnap.seed, targetSnap.characterId, targetSnap.ascension);
    clonedEngine.restoreSnapshot(targetSnap, `FORK_FROM_${sessionId}_STEP_${forkedStep}`);
    const clonedMemory: AgentSessionMemory = { notes: src.memory.notes };

    this.sessions.set(id, {
      id,
      createdAt: new Date().toISOString(),
      benchmarkId: src.benchmarkId,
      engine: clonedEngine,
      memory: clonedMemory,
      frames: copiedFrames,
    });

    return {
      forkedSessionId: id,
      forkedFromStep: forkedStep,
      hotObservation: buildHotObservation(clonedEngine.getViewModel(), clonedMemory.notes),
    };
  }

  public exportJsonl(sessionId: string): string {
    const rec = this.getSession(sessionId);
    return serializeTrajectoryJsonl(rec.frames, rec.engine.getState());
  }

  public deleteSession(sessionId: string): boolean {
    return this.sessions.delete(sessionId);
  }

  private isSessionDone(rec: GymSessionRecord): boolean {
    const st = rec.engine.getState();
    if (st.phase === 'victory' || st.phase === 'defeat') return true;
    if (rec.benchmarkId) {
      const suite = BENCHMARK_SUITES.find((s) => s.id === rec.benchmarkId);
      if (suite && suite.isTerminal(st)) return true;
    }
    return false;
  }

  private computeRewardShaping(prev: ReturnType<GameEngine['exportSnapshot']>, next: ReturnType<GameEngine['exportSnapshot']>, ok: boolean): number {
    if (!ok) return -0.25;
    let r = 0;
    r += (next.floor - prev.floor) * 1.0;
    r += ((next.hp - prev.hp) / Math.max(1, next.maxHp)) * 2.0;
    r += (next.stats.enemiesSlain - prev.stats.enemiesSlain) * 0.6;
    r += (next.stats.elitesSlain - prev.stats.elitesSlain) * 2.0;
    r += (next.stats.bossesSlain - prev.stats.bossesSlain) * 5.0;
    if (next.phase === 'victory' && prev.phase !== 'victory') {
      r += next.stats.trueEndingCleared ? 25 : 15;
    }
    if (next.phase === 'defeat' && prev.phase !== 'defeat') {
      r -= 10;
    }
    return Number(r.toFixed(3));
  }
}
