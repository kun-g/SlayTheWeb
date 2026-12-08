import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const execFileAsync = promisify(execFile);
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import { GameEngine } from '@slaytheweb/application';
import { createClassicCatalog } from '@slaytheweb/content-classic';
import {
  parseTrajectoryBundle,
  POLICY_TEMPLATES,
  runAllBenchmarks,
  stepWithSandboxedPolicy,
  TrajectoryReplayer,
} from '@slaytheweb/plugin-agent-autopilot';
import {
  createGymHttpServer,
  createNodeVmExecutor,
  GymSessionManager,
} from '@slaytheweb/agent-gym';

describe('SlayTheWeb Phase 3 (M9-M12): Isolated Policy Sandbox, 4 Deterministic Benchmarks, JSONL Replayer, and Headless Agent-Gym Server', () => {
  const catalog = createClassicCatalog();
  const vmExecutor = createNodeVmExecutor();

  it('1. M9 Policy Sandbox: runs starter templates, freezes observations against mutation, blocks host globals/prototype escape, and preempts infinite loops', async () => {
    const eng = new GameEngine(catalog, 'SANDBOX-M9', 'ironclad', 0);
    const mem = { notes: '' };

    // 1a. Both starter policy templates execute valid room & combat transitions
    for (const tpl of POLICY_TEMPLATES) {
      const e = new GameEngine(catalog, `TPL-${tpl.id}`, 'ironclad', 0);
      const r1 = await stepWithSandboxedPolicy(e, { notes: '' }, tpl.code, {
        timeoutMs: 200,
        executor: vmExecutor,
      });
      expect(r1.ok).toBe(true);
      expect(e.getState().phase).toBe('map');

      const r2 = await stepWithSandboxedPolicy(e, { notes: '' }, tpl.code, {
        timeoutMs: 200,
        executor: vmExecutor,
      });
      expect(r2.ok).toBe(true);
      expect(e.getState().floor).toBe(1);
    }

    // 1b. Observation deep-freeze prevents in-place state tampering
    const beforeHp = eng.getState().hp;
    const tamperRes = await stepWithSandboxedPolicy(
      eng,
      mem,
      `function decide(obs) { obs.hp = 99999; return { tool: 'act_room', args: { action: 'choose_neow', id: 'relic_common' } }; }`,
      { timeoutMs: 200, executor: vmExecutor }
    );
    expect(tamperRes.ok).toBe(false);
    expect(eng.getState().hp).toBe(beforeHp);

    // 1c. Prototype / constructor sandbox-escape static guard
    const protoEscape = await stepWithSandboxedPolicy(
      eng,
      mem,
      `function decide(obs) { const fn = obs.constructor; return { thought: String(fn) }; }`,
      { timeoutMs: 200, executor: vmExecutor }
    );
    expect(protoEscape.ok).toBe(false);
    expect(protoEscape.error).toContain('安全拦截');

    // 1d. Host capabilities (fetch / process / localStorage / document) are undefined inside VM
    const probeGlobals = await stepWithSandboxedPolicy(
      eng,
      mem,
      `function decide(obs) {
        if (typeof fetch !== 'undefined' || typeof process !== 'undefined' || typeof document !== 'undefined' || typeof localStorage !== 'undefined') {
          throw new Error('HOST_LEAK');
        }
        return { tool: 'act_room', args: { action: 'choose_neow', id: obs.roomOptions.neowOptions[0].id }, thought: '零宿主泄漏验证通过' };
      }`,
      { timeoutMs: 200, executor: vmExecutor }
    );
    expect(probeGlobals.ok).toBe(true);

    // 1e. Preemptive CPU timeout kills infinite while(true){} loops cleanly within ~80ms
    const t0 = Date.now();
    const infLoop = await stepWithSandboxedPolicy(
      eng,
      mem,
      `function decide() { while (true) {} }`,
      { timeoutMs: 60, executor: vmExecutor }
    );
    const elapsed = Date.now() - t0;
    expect(infLoop.ok).toBe(false);
    expect(elapsed).toBeLessThan(1000);
  });

  it('2. M10 4 Deterministic Benchmark Suites: Built-in Tactical Heuristic Agent passes 4/4 suites with 100% valid actions', async () => {
    const scorecard = await runAllBenchmarks(catalog, { kind: 'heuristic' });
    expect(scorecard.suiteCount).toBe(4);
    for (const ep of scorecard.episodes) {
      expect(ep.passed, `${ep.suiteId} failed: ${ep.verdict}`).toBe(true);
      expect(ep.validActionRate).toBe(1);
      expect(ep.score).toBeGreaterThanOrEqual(80);
    }
    expect(scorecard.passedCount).toBe(4);
    expect(scorecard.totalScore).toBeGreaterThanOrEqual(360);
  });

  it('3. M11 JSONL Trajectory Replayer & Frame Diff Debugger: parses bundle, computes frame deltas, and forks counterfactual timelines', async () => {
    const scorecard = await runAllBenchmarks(catalog, { kind: 'heuristic' }, [
      'bench_lethal_puzzle',
      'bench_deck_thinning',
    ]);
    const lethalEp = scorecard.episodes[0]!;
    const thinEp = scorecard.episodes[1]!;

    // Parse JSONL bundle & inspect frame-by-frame diffs
    const parsedLethal = parseTrajectoryBundle(lethalEp.jsonl);
    expect(parsedLethal.ok).toBe(true);
    expect(parsedLethal.frames.length).toBeGreaterThanOrEqual(3);
    expect(parsedLethal.summary?.validActionRate).toBe(1);

    const replayer = new TrajectoryReplayer(parsedLethal.frames);
    expect(replayer.index).toBe(0);
    // Final frame kills Gremlin Nob and transitions phase combat -> reward
    replayer.seek(replayer.length - 1);
    const finalDiff = replayer.getCurrentDiff();
    expect(finalDiff.phaseChange).toBe('combat → reward');
    expect(finalDiff.badges.some((b) => b.includes('击杀'))).toBe(true);

    // Deck thinning first frame purges curse '-regret'
    const parsedThin = parseTrajectoryBundle(thinEp.jsonl);
    expect(parsedThin.ok).toBe(true);
    const thinReplayer = new TrajectoryReplayer(parsedThin.frames);
    thinReplayer.seek(1);
    // Frame 0 purged regret from initial state, or check deck no longer contains regret after frame 0
    expect(
      thinReplayer.seek(0).snapshotAfter.masterDeck.some((c) => c.defId === 'regret')
    ).toBe(false);

    // Fork from intermediate lethal frame 0 into live GameEngine and take a counterfactual End Turn (which dies to 24 dmg!)
    const frame0 = replayer.seek(0);
    const forkEngine = new GameEngine(catalog, 'FORK-TEST', 'ironclad', 0);
    forkEngine.restoreSnapshot(frame0.snapshotAfter, 'REPLAY_FORK');
    expect(forkEngine.getState().phase).toBe('combat');
    forkEngine.dispatch({ type: 'END_TURN' });
    expect(forkEngine.getState().phase).toBe('defeat');
  });

  it('4. M12 Headless Multi-Session Agent-Gym HTTP Server: concurrent sessions, cold queries, MCTS session forking, sandboxed benchmark endpoint, and JSONL export', async () => {
    const manager = new GymSessionManager(catalog);
    const server = createGymHttpServer(manager);

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as AddressInfo).port;
    const base = `http://127.0.0.1:${port}`;

    try {
      // Health & Benchmarks listing
      const health = (await (await fetch(`${base}/health`)).json()) as {
        ok: boolean;
        benchmarkSuites: number;
      };
      expect(health.ok).toBe(true);
      expect(health.benchmarkSuites).toBe(4);

      const benchList = (await (await fetch(`${base}/benchmarks`)).json()) as {
        ok: boolean;
        suites: Array<{ id: string }>;
      };
      expect(benchList.suites).toHaveLength(4);

      // Create a benchmark session for bench_lethal_puzzle
      const created = (await (
        await fetch(`${base}/sessions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ benchmarkId: 'bench_lethal_puzzle' }),
        })
      ).json()) as { ok: boolean; sessionId: string; hotObservation: { hp: string } };
      expect(created.ok).toBe(true);
      expect(created.hotObservation.hp).toBe('1/80');
      const sid = created.sessionId;

      // Query cold enemy_moves over HTTP
      const coldMoves = (await (
        await fetch(`${base}/sessions/${sid}/cold?scope=enemy_moves`)
      ).json()) as { ok: boolean; data: Array<{ name: string; movePool: unknown[] }> };
      expect(coldMoves.ok).toBe(true);
      expect(coldMoves.data[0]!.movePool.length).toBeGreaterThanOrEqual(2);

      // Step 1 with built-in heuristic policy
      const step1 = (await (
        await fetch(`${base}/sessions/${sid}/step`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ policy: 'heuristic' }),
        })
      ).json()) as { ok: boolean; step: number; done: boolean };
      expect(step1.ok).toBe(true);
      expect(step1.step).toBe(1);

      // Fork session at frameIndex 0 for MCTS branching!
      const forked = (await (
        await fetch(`${base}/sessions/${sid}/fork`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ frameIndex: 0 }),
        })
      ).json()) as { ok: boolean; forkedSessionId: string; forkedFromStep: number };
      expect(forked.ok).toBe(true);
      expect(forked.forkedFromStep).toBe(1);

      // Forked branch plays reckless END_TURN and dies, while parent session finishes lethal victory!
      const badBranch = (await (
        await fetch(`${base}/sessions/${forked.forkedSessionId}/step`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ command: { type: 'END_TURN' } }),
        })
      ).json()) as { outcome: string; done: boolean };
      expect(badBranch.outcome).toBe('defeat');
      expect(badBranch.done).toBe(true);

      // Parent session remains alive and wins via heuristic steps!
      let parentDone = false;
      for (let i = 0; i < 5 && !parentDone; i++) {
        const stp = (await (
          await fetch(`${base}/sessions/${sid}/step`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ policy: 'heuristic' }),
          })
        ).json()) as { ok: boolean; done: boolean };
        expect(stp.ok).toBe(true);
        parentDone = stp.done;
      }
      expect(parentDone).toBe(true);

      // Download NDJSON trajectory from /trajectory.jsonl
      const jsonlResp = await fetch(`${base}/sessions/${sid}/trajectory.jsonl`);
      expect(jsonlResp.status).toBe(200);
      const rawJsonl = await jsonlResp.text();
      const bundle = parseTrajectoryBundle(rawJsonl);
      expect(bundle.ok).toBe(true);
      expect(bundle.frames.length).toBe(3);

      // Run custom sandboxed policy over POST /benchmarks/run
      const runBenchResp = (await (
        await fetch(`${base}/benchmarks/run`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            policy: 'sandbox_script',
            code: POLICY_TEMPLATES[0]!.code,
            suiteIds: ['bench_lethal_puzzle'],
          }),
        })
      ).json()) as { ok: boolean; scorecard: { suiteCount: number } };
      expect(runBenchResp.ok).toBe(true);
      expect(runBenchResp.scorecard.suiteCount).toBe(1);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('5. External Python MCTS + Streamable HTTP MCP (/mcp) E2E: handshakes JSON-RPC 2.0, solves 1-HP Lethal Puzzle via UCT /fork rollouts, and leaves 0 leaked sessions', async () => {
    const manager = new GymSessionManager(catalog);
    const server = createGymHttpServer(manager);

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as AddressInfo).port;
    const base = `http://127.0.0.1:${port}`;

    try {
      const { stdout: demoOut } = await execFileAsync(
        'python3',
        ['examples/python_mcts_mcp_agent.py', '--url', base, '--mode', 'mcp-demo'],
        { encoding: 'utf8', timeout: 15_000 }
      );
      expect(demoOut).toContain('Streamable HTTP MCP Handshake OK');
      expect(demoOut).toContain('gym_fork_session');

      const { stdout: mctsOut } = await execFileAsync(
        'python3',
        [
          'examples/python_mcts_mcp_agent.py',
          '--url',
          base,
          '--mode',
          'mcts',
          '--benchmark',
          'bench_lethal_puzzle',
          '--simulations',
          '24',
        ],
        { encoding: 'utf8', timeout: 25_000 }
      );
      expect(mctsOut).toContain('solved=True');
      // All temporary rollout branches AND root session were cleanly deleted via gym_delete_session!
      expect(manager.listSessions()).toHaveLength(0);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
