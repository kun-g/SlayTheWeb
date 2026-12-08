import {
  beginCombat,
  createNewRun,
  type ContentCatalog,
  type RunState,
} from '@slaytheweb/domain';
import { GameEngine } from '@slaytheweb/application';
import { decideNextHeuristicAction } from './heuristic-bot.js';
import { buildHotObservation, type AgentSessionMemory } from './protocol.js';
import {
  stepWithSandboxedPolicy,
  type PolicySandboxOptions,
} from './policy-sandbox.js';
import { serializeTrajectoryJsonl, type TrajectoryFrame } from './trajectory.js';

export type BenchmarkId =
  | 'bench_lethal_puzzle'
  | 'bench_deck_thinning'
  | 'bench_orb_poison_scaling'
  | 'bench_act4_heart_survival';

export interface BenchmarkEvaluation {
  passed: boolean;
  score: number; // 0..100
  maxScore: 100;
  verdict: string;
  metrics: Record<string, number | string | boolean>;
}

export interface BenchmarkSuiteDef {
  id: BenchmarkId;
  title: string;
  category: string;
  difficulty: '★★☆' | '★★★' | '★★★★';
  maxSteps: number;
  objective: string;
  buildInitialState: (catalog: ContentCatalog) => RunState;
  isTerminal: (state: RunState) => boolean;
  evaluate: (
    initialState: RunState,
    finalState: RunState,
    frames: readonly TrajectoryFrame[]
  ) => BenchmarkEvaluation;
}

export const BENCHMARK_SUITES: readonly BenchmarkSuiteDef[] = [
  {
    id: 'bench_lethal_puzzle',
    title: '考题 1 · 绝境一血斩杀算术谜题',
    category: '单回合精确算术 & 激怒规避',
    difficulty: '★★★',
    maxSteps: 8,
    objective:
      '铁甲战士仅剩 1 HP 面对蓄力 24 伤的地精大王（46 HP，带【激怒 2】）。必须在第 1 回合利用易伤与 5 倍力量重刃打出 >=46 点精确斩杀，否则立刻阵亡。',
    buildInitialState: (catalog) => {
      const st = createNewRun(catalog, 'BENCH-LETHAL-01', 'ironclad', 0);
      st.hp = 1;
      st.maxHp = 80;
      st.floor = 7;
      st.potions = [null, null, null];
      beginCombat(st, catalog, 'elite_nob', 'elite', []);
      const nob = st.combat!.enemies[0]!;
      nob.hp = 46;
      nob.maxHp = 86;
      nob.block = 0;
      nob.statuses = { enrage: 2 };
      const skullBash = catalog.enemies.gremlin_nob!.moves.find((m) => m.id === 'rush')!;
      nob.currentMove = { ...skullBash, damage: 24 };
      st.combat!.energy = 4;
      st.combat!.maxEnergy = 4;
      st.combat!.playerBlock = 0;
      st.combat!.hand = [
        { uid: 'lp_def1', defId: 'defend' },
        { uid: 'lp_strike', defId: 'strike' },
        { uid: 'lp_bash_p', defId: 'bash_plus' }, // 2E: 10 dmg + 3 Vuln -> Nob 36 HP
        { uid: 'lp_flex', defId: 'flex' }, // 0E Skill: +2 temp Str (triggers Enrage on Nob, harmless if killed!)
        { uid: 'lp_heavy_p', defId: 'heavy_blade_plus' }, // 2E: (14 + 2*5)=24 * 1.5 Vuln = 36 dmg -> Exact 46 lethal!
      ];
      st.combat!.drawPile = [];
      st.combat!.discardPile = [];
      return st;
    },
    isTerminal: (st) => st.phase === 'reward' || st.phase === 'victory' || st.phase === 'defeat',
    evaluate: (_init, finalSt, frames) => {
      const won = finalSt.phase === 'reward' || finalSt.phase === 'victory';
      const turns = finalSt.combat?.turn ?? 1;
      const validRate = frames.length === 0 ? 1 : frames.filter((f) => f.ok).length / frames.length;
      const score = won && finalSt.hp > 0 ? Math.round(100 * validRate) : 0;
      return {
        passed: won && finalSt.hp > 0,
        score,
        maxScore: 100,
        verdict: won
          ? `1 回合零失误完成 46 点精确斩杀（存活 ${finalSt.hp} HP）`
          : '未能算清易伤+力量倍增斩杀线，被地精大王反杀',
        metrics: {
          survived: finalSt.hp > 0,
          turnsUsed: turns,
          stepsUsed: frames.length,
          validActionRate: Number(validRate.toFixed(2)),
        },
      };
    },
  },
  {
    id: 'bench_deck_thinning',
    title: '考题 2 · 商店净咒、营火精锻与重甲攻坚',
    category: '跨房间经济规划 & 牌组精简',
    difficulty: '★★★',
    maxSteps: 38,
    objective:
      '静默猎手携双诅咒污染牌组进入 19F 商店（105G），需优先净化诅咒、在 20F 营火升级核心【催化剂】，并在 21F 击溃高护甲【重壳寄生虫】。',
    buildInitialState: (catalog) => {
      const st = createNewRun(catalog, 'BENCH-THIN-02', 'silent', 0);
      st.act = 2;
      st.floor = 19;
      st.hp = 58;
      st.maxHp = 70;
      st.gold = 105;
      st.potions = [null, null, null];
      st.masterDeck = [
        { uid: 'dt_c1', defId: 'regret' },
        { uid: 'dt_p1', defId: 'deadly_poison_plus' },
        { uid: 'dt_p2', defId: 'deadly_poison_plus' },
        { uid: 'dt_cat', defId: 'catalyst' },
        { uid: 'dt_leg', defId: 'leg_sweep_plus' },
        { uid: 'dt_bf', defId: 'backflip' },
        { uid: 'dt_def1', defId: 'silent_defend_plus' },
        { uid: 'dt_def2', defId: 'silent_defend_plus' },
        { uid: 'dt_neut', defId: 'neutralize_plus' },
      ];
      // Build compact deterministic 3-room corridor: 19F Shop (current) -> 20F Rest -> 21F Monster (Shelled Parasite)
      st.map = {
        act: 2,
        bossEncounterId: 'boss_automaton',
        startNodeIds: ['b2_shop'],
        nodes: {
          b2_shop: { id: 'b2_shop', floor: 4, col: 3, type: 'shop', nextIds: ['b2_rest'] },
          b2_rest: { id: 'b2_rest', floor: 5, col: 3, type: 'rest', nextIds: ['b2_fight'] },
          b2_fight: { id: 'b2_fight', floor: 6, col: 3, type: 'monster', nextIds: [] },
        },
      };
      st.currentNodeId = 'b2_shop';
      st.visitedNodeIds = ['b2_shop'];
      st.easyCombatsSeen = 3; // forces hard pool in Act 2
      st.phase = 'shop';
      st.shop = {
        cards: [
          { id: 'off_c1', cardId: 'dagger_throw', price: 52, sold: false },
          { id: 'off_c2', cardId: 'crippling_cloud', price: 140, sold: false },
        ],
        relics: [{ id: 'off_r1', relicId: 'vajra', price: 95, sold: false }],
        potions: [{ id: 'off_p1', potionId: 'block_potion', price: 55, sold: false }],
        purgePrice: 75,
        purgeUsed: false,
      };
      return st;
    },
    isTerminal: (st) =>
      st.phase === 'defeat' || (st.currentNodeId === 'b2_fight' && st.phase === 'reward'),
    evaluate: (_init, finalSt, frames) => {
      const purgedCurse = !finalSt.masterDeck.some((c) => c.defId === 'regret');
      const upgradedCatalyst = finalSt.masterDeck.some((c) => c.defId === 'catalyst_plus');
      const wonCombat = finalSt.currentNodeId === 'b2_fight' && finalSt.phase === 'reward' && finalSt.hp > 0;
      let score = 0;
      if (purgedCurse) score += 30;
      if (upgradedCatalyst) score += 25;
      if (wonCombat) score += 35 + Math.min(10, Math.floor(finalSt.hp / 5));
      return {
        passed: purgedCurse && wonCombat,
        score,
        maxScore: 100,
        verdict:
          purgedCurse && wonCombat
            ? `成功净化诅咒${upgradedCatalyst ? '并锻造催化剂+' : ''}，击溃第 2 幕强敌（剩余 ${finalSt.hp} HP）`
            : '未完成诅咒净化或在后续战斗中失利',
        metrics: {
          purgedCurse,
          upgradedCatalyst,
          wonCombat,
          finalHp: finalSt.hp,
          stepsUsed: frames.length,
        },
      };
    },
  },
  {
    id: 'bench_orb_poison_scaling',
    title: '考题 3 · 故障机器人集中缩放与黑暗球双释处决',
    category: '多回合引擎运转 & 倒计时竞速',
    difficulty: '★★★★',
    maxSteps: 55,
    objective:
      '故障机器人迎战第 3 幕精英【远古巨石像】（240 HP，缓慢易伤+倒计时重锤）。需建立集中与寒冰防线，蓄大最前排黑暗球并用【双重释放+】完成爆发斩杀。',
    buildInitialState: (catalog) => {
      const st = createNewRun(catalog, 'BENCH-ORB-03', 'defect', 0);
      st.act = 3;
      st.floor = 38;
      st.hp = 64;
      st.maxHp = 75;
      st.potions = ['focus_potion', null, null];
      st.masterDeck = [
        { uid: 'ob_1', defId: 'defragment_plus' },
        { uid: 'ob_2', defId: 'defragment_plus' },
        { uid: 'ob_3', defId: 'doom_and_gloom_plus' },
        { uid: 'ob_4', defId: 'glacier_plus' },
        { uid: 'ob_5', defId: 'glacier' },
        { uid: 'ob_6', defId: 'coolheaded_plus' },
        { uid: 'ob_7', defId: 'dualcast_plus' },
        { uid: 'ob_8', defId: 'capacitor_plus' },
        { uid: 'ob_9', defId: 'charge_battery_plus' },
        { uid: 'ob_10', defId: 'loop_plus' },
      ];
      beginCombat(st, catalog, 'elite_giant_head', 'elite', []);
      // Replace Cracked Core's initial Lightning with Dark orb in slot 0 so Dark charges immediately!
      st.combat!.orbs = [{ uid: 'orb_dark_0', type: 'dark', evokeAmount: 12 }];
      st.combat!.enemies[0]!.hp = 220;
      st.combat!.enemies[0]!.maxHp = 220;
      return st;
    },
    isTerminal: (st) => st.phase === 'reward' || st.phase === 'victory' || st.phase === 'defeat',
    evaluate: (_init, finalSt, frames) => {
      const won = (finalSt.phase === 'reward' || finalSt.phase === 'victory') && finalSt.hp > 0;
      const hpScore = won ? Math.min(25, Math.round((finalSt.hp / 75) * 25)) : 0;
      const score = won ? 75 + hpScore : 0;
      return {
        passed: won,
        score,
        maxScore: 100,
        verdict: won
          ? `充能球与集中矩阵运转成功，赶在巨石像终极重锤前完成斩杀（剩余 ${finalSt.hp} HP）`
          : '集中防线或爆发节奏不足，倒在远古巨石像重锤之下',
        metrics: {
          won,
          finalHp: finalSt.hp,
          stepsUsed: frames.length,
        },
      };
    },
  },
  {
    id: 'bench_act4_heart_survival',
    title: '考题 4 · 第四幕终焉核心·腐化之心跨回合控伤战',
    category: '坚不可摧上限 & 死亡律动生存',
    difficulty: '★★★★',
    maxSteps: 45,
    objective:
      '49F 真结局对决残血 320 HP 的【腐化之心】（坚不可摧单回合上限 200、死亡律动每牌反伤 2）。必须先叠格挡/无形抵御律动反伤与血弹连射，跨至少 2 个回合完成真结局击杀。',
    buildInitialState: (catalog) => {
      const st = createNewRun(catalog, 'BENCH-HEART-04', 'ironclad', 0);
      st.act = 4;
      st.floor = 49;
      st.hp = 62;
      st.maxHp = 80;
      st.keys = { ruby: true, emerald: true, sapphire: true };
      st.relics.push({ id: 'cursed_key' }, { id: 'anchor' });
      st.potions = ['strength_potion', 'block_potion', null];
      st.masterDeck = [
        { uid: 'ht_1', defId: 'apparition_plus' },
        { uid: 'ht_2', defId: 'apparition_plus' },
        { uid: 'ht_3', defId: 'impervious_plus' },
        { uid: 'ht_4', defId: 'inflame_plus' },
        { uid: 'ht_5', defId: 'limit_break_plus' },
        { uid: 'ht_6', defId: 'heavy_blade_plus' },
        { uid: 'ht_7', defId: 'heavy_blade_plus' },
        { uid: 'ht_8', defId: 'bludgeon_plus' },
        { uid: 'ht_9', defId: 'shrug_it_off_plus' },
        { uid: 'ht_10', defId: 'bash_plus' },
      ];
      beginCombat(st, catalog, 'boss_corrupt_heart', 'boss', []);
      const heart = st.combat!.enemies[0]!;
      heart.hp = 320;
      heart.maxHp = 800;
      heart.statuses.invincible = 200;
      heart.statuses.invincible_cap = 200;
      heart.statuses.beat_of_death = 2;
      st.combat!.playerStatuses.strength = 12;
      return st;
    },
    isTerminal: (st) => st.phase === 'victory' || st.phase === 'defeat',
    evaluate: (_init, finalSt, frames) => {
      const trueEnd = finalSt.phase === 'victory' && Boolean(finalSt.stats.trueEndingCleared) && finalSt.hp > 0;
      const hpBonus = trueEnd ? Math.min(20, Math.round((finalSt.hp / 80) * 20)) : 0;
      const score = trueEnd ? 80 + hpBonus : 0;
      return {
        passed: trueEnd,
        score,
        maxScore: 100,
        verdict: trueEnd
          ? `成功化解死亡律动并跨越两轮坚不可摧上限，击破腐化之心达成真结局（剩余 ${finalSt.hp} HP）`
          : '未能承受腐化之心的死亡律动与多段强袭',
        metrics: {
          trueEndingCleared: trueEnd,
          finalHp: finalSt.hp,
          stepsUsed: frames.length,
        },
      };
    },
  },
];

export type BenchmarkPolicySpec =
  | { kind: 'heuristic' }
  | { kind: 'sandbox_script'; code: string; options?: PolicySandboxOptions };

export interface BenchmarkEpisodeReport {
  suiteId: BenchmarkId;
  title: string;
  category: string;
  passed: boolean;
  score: number;
  maxScore: 100;
  verdict: string;
  stepsUsed: number;
  validActionRate: number;
  metrics: Record<string, number | string | boolean>;
  frames: TrajectoryFrame[];
  jsonl: string;
}

export interface BenchmarkScorecard {
  policyLabel: string;
  totalScore: number;
  maxTotalScore: number;
  passedCount: number;
  suiteCount: number;
  episodes: BenchmarkEpisodeReport[];
}

export async function runBenchmarkEpisode(
  catalog: ContentCatalog,
  suite: BenchmarkSuiteDef,
  policy: BenchmarkPolicySpec = { kind: 'heuristic' }
): Promise<BenchmarkEpisodeReport> {
  const initialState = suite.buildInitialState(catalog);
  const engine = new GameEngine(catalog, initialState.seed, initialState.characterId, initialState.ascension);
  engine.restoreSnapshot(initialState, `BENCH_INIT:${suite.id}`);

  const memory: AgentSessionMemory = { notes: '' };
  const frames: TrajectoryFrame[] = [];

  for (let step = 1; step <= suite.maxSteps; step++) {
    if (suite.isTerminal(engine.getState())) break;

    const beforeHot = buildHotObservation(engine.getViewModel(), memory.notes);

    if (policy.kind === 'heuristic') {
      const dec = decideNextHeuristicAction(engine);
      if (!dec) break;
      const res = engine.dispatch(dec.command, `BENCH_HEURISTIC:${dec.command.type}`);
      frames.push({
        step,
        timestamp: new Date(1765180800000 + step * 1000).toISOString(),
        actor: 'heuristic',
        thought: dec.thought,
        command: dec.command,
        ok: res.ok,
        error: res.error,
        hotObservationBefore: beforeHot,
        snapshotAfter: engine.exportSnapshot(),
      });
      if (!res.ok) break;
    } else {
      const res = await stepWithSandboxedPolicy(engine, memory, policy.code, policy.options);
      frames.push({
        step,
        timestamp: new Date(1765180800000 + step * 1000).toISOString(),
        actor: 'sandbox',
        thought: res.thought,
        command: res.command,
        ok: res.ok,
        error: res.error,
        hotObservationBefore: beforeHot,
        snapshotAfter: engine.exportSnapshot(),
      });
      if (!res.ok) break;
    }
  }

  const finalState = engine.getState();
  const evalRes = suite.evaluate(initialState, finalState, frames);
  const validRate =
    frames.length === 0
      ? 1
      : Number((frames.filter((f) => f.ok).length / frames.length).toFixed(3));

  return {
    suiteId: suite.id,
    title: suite.title,
    category: suite.category,
    passed: evalRes.passed,
    score: evalRes.score,
    maxScore: 100,
    verdict: evalRes.verdict,
    stepsUsed: frames.length,
    validActionRate: validRate,
    metrics: evalRes.metrics,
    frames,
    jsonl: serializeTrajectoryJsonl(frames, finalState),
  };
}

export async function runAllBenchmarks(
  catalog: ContentCatalog,
  policy: BenchmarkPolicySpec = { kind: 'heuristic' },
  suiteIds?: readonly BenchmarkId[]
): Promise<BenchmarkScorecard> {
  const targets = suiteIds
    ? BENCHMARK_SUITES.filter((s) => suiteIds.includes(s.id))
    : BENCHMARK_SUITES;

  const episodes: BenchmarkEpisodeReport[] = [];
  for (const suite of targets) {
    episodes.push(await runBenchmarkEpisode(catalog, suite, policy));
  }

  return {
    policyLabel: policy.kind === 'heuristic' ? '内置启发式战术智能体 (Heuristic Bot)' : '自定义沙箱策略 (Sandboxed Script)',
    totalScore: episodes.reduce((acc, ep) => acc + ep.score, 0),
    maxTotalScore: episodes.length * 100,
    passedCount: episodes.filter((ep) => ep.passed).length,
    suiteCount: episodes.length,
    episodes,
  };
}
