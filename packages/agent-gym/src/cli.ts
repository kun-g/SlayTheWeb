import fs from 'node:fs';
import path from 'node:path';
import { createClassicCatalog } from '@slaytheweb/content-classic';
import { runAllBenchmarks } from '@slaytheweb/plugin-agent-autopilot';
import { createNodeVmExecutor } from './node-sandbox.js';
import { createGymHttpServer } from './server.js';
import { GymSessionManager } from './session-manager.js';

export async function runGymCli(argv = process.argv.slice(2)): Promise<number> {
  const mode = argv[0] ?? 'bench';

  if (mode === 'serve') {
    const portIdx = argv.indexOf('--port');
    const port =
      portIdx >= 0 && argv[portIdx + 1]
        ? Number(argv[portIdx + 1])
        : Number(process.env.PORT || 8787);
    const manager = new GymSessionManager();
    const server = createGymHttpServer(manager);
    await new Promise<void>((resolve) => {
      server.listen(port, '127.0.0.1', () => {
        console.log(`@slaytheweb/agent-gym HTTP Server listening on http://127.0.0.1:${port}`);
        resolve();
      });
    });
    return 0;
  }

  // Default: 'bench' mode
  const policyFileIdx = argv.indexOf('--policy');
  const outDirIdx = argv.indexOf('--out');
  const catalog = createClassicCatalog();

  const scorecard =
    policyFileIdx >= 0 && argv[policyFileIdx + 1]
      ? await runAllBenchmarks(catalog, {
          kind: 'sandbox_script',
          code: fs.readFileSync(path.resolve(argv[policyFileIdx + 1]!), 'utf8'),
          options: { timeoutMs: 300, executor: createNodeVmExecutor() },
        })
      : await runAllBenchmarks(catalog, { kind: 'heuristic' });

  console.log(`\n=== SlayTheWeb Agent Gym · Deterministic Benchmark Scorecard ===`);
  console.log(`Policy: ${scorecard.policyLabel}`);
  console.log(
    `Aggregate Score: ${scorecard.totalScore} / ${scorecard.maxTotalScore} (${scorecard.passedCount}/${scorecard.suiteCount} Passed)\n`
  );

  for (const ep of scorecard.episodes) {
    const badge = ep.passed ? 'PASS' : 'FAIL';
    console.log(
      `  [${badge}] ${ep.title} -> ${ep.score}/${ep.maxScore} pts | ${ep.stepsUsed} steps | valid ${(ep.validActionRate * 100).toFixed(0)}%`
    );
    console.log(`         ${ep.verdict}`);
    if (outDirIdx >= 0 && argv[outDirIdx + 1]) {
      const dir = path.resolve(argv[outDirIdx + 1]!);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, `${ep.suiteId}.jsonl`), ep.jsonl, 'utf8');
    }
  }

  return scorecard.passedCount === scorecard.suiteCount ? 0 : 1;
}

const isDirectRun =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  process.argv[1].endsWith('cli.ts');

if (isDirectRun) {
  runGymCli().then((code) => {
    if ((process.argv[2] ?? 'bench') !== 'serve') {
      process.exit(code);
    }
  });
}
