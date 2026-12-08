import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { CharacterId, ContentCatalog, GameCommand, IntentKind, OrbType, RunState } from '@slaytheweb/domain';
import { GameEngine, projectViewModel, type DeckCardVM, type EnemyVM } from '@slaytheweb/application';
import {
  applyThemePack,
  createClassicCatalog,
  THEME_PACKS,
  type ThemePackId,
} from '@slaytheweb/content-classic';
import {
  BENCHMARK_SUITES,
  buildHotObservation,
  computeFrameDiff,
  decideNextHeuristicAction,
  DEFAULT_AGENT_SYSTEM_PROMPT,
  parseTrajectoryBundle,
  POLICY_TEMPLATES,
  runAllBenchmarks,
  runBenchmarkEpisode,
  serializeTrajectoryJsonl,
  stepWithOpenAiCompatibleLlm,
  stepWithSandboxedPolicy,
  summarizeTrajectory,
  type AgentSessionMemory,
  type BenchmarkId,
  type BenchmarkScorecard,
  type TrajectoryFrame,
} from '@slaytheweb/plugin-agent-autopilot';
import { ARTWORK, getCardIllustration, getHeroPortrait } from './artwork.js';
import { EnemyIllustration, PotionBottleSvg, RelicMedallionSvg } from './EnemyIllustration.js';
import { MapBoard } from './MapBoard.js';
import { sfx } from './sfx.js';

const SAVE_KEY = 'slaytheweb_save_v3';
const THEME_KEY = 'slaytheweb_theme_v1';
const SKIN_KEY = 'slaytheweb_skin_v1';

const ROOM_LABEL: Record<string, string> = {
  monster: '普通怪物',
  elite: '精英强敌',
  rest: '营火休整',
  shop: '神秘商人',
  event: '未知奇遇',
  treasure: '古老宝箱',
  boss: '守关首领',
};

const TYPE_LABEL: Record<string, string> = {
  attack: '攻击',
  skill: '技能',
  power: '能力',
  status: '状态',
  curse: '诅咒',
};

const TIER_LABEL: Record<EnemyVM['tier'], string> = {
  normal: '普通怪物',
  elite: '精英强敌',
  boss: '守关首领',
};

const ORB_ICON: Record<OrbType, string> = {
  lightning: '⚡',
  frost: '❄️',
  dark: '🟣',
  plasma: '☀️',
};

function intentCategoryClass(intent: IntentKind): string {
  switch (intent) {
    case 'attack':
    case 'attack_block':
    case 'attack_debuff':
    case 'attack_buff':
      return 'cat-attack';
    case 'debuff':
      return 'cat-debuff';
    case 'buff':
    case 'block_buff':
      return 'cat-buff';
    case 'block':
      return 'cat-block';
    default:
      return 'cat-special';
  }
}

function safeLoadSave(): RunState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RunState;
    return parsed?.schemaVersion === 1 && parsed?.act && parsed?.keys ? parsed : null;
  } catch {
    return null;
  }
}

function safeWriteSave(state: RunState): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota / sandbox restrictions
  }
}

function safeLoadTheme(): 'dark' | 'light' {
  try {
    return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

function safeLoadSkin(): ThemePackId {
  try {
    return localStorage.getItem(SKIN_KEY) === 'aetherfall' ? 'aetherfall' : 'classic';
  } catch {
    return 'classic';
  }
}

function renderSceneBanner(imgSrc: string, title: string, subtitle: string): React.ReactElement {
  return (
    <div className="scene-hero-banner">
      <img src={imgSrc} alt={title} />
      <div className="scene-banner-overlay">
        <h2 className="scene-banner-title">{title}</h2>
        <div className="scene-banner-sub">{subtitle}</div>
      </div>
    </div>
  );
}

export function App(): React.ReactElement {
  const baseCatalogRef = useRef<ContentCatalog | null>(null);
  if (!baseCatalogRef.current) {
    baseCatalogRef.current = createClassicCatalog();
  }

  const [skinId, setSkinId] = useState<ThemePackId>(safeLoadSkin);

  const engineRef = useRef<GameEngine | null>(null);
  if (!engineRef.current) {
    const themed = applyThemePack(baseCatalogRef.current, skinId);
    const eng = new GameEngine(themed, 'STS-2026', 'ironclad', 0);
    eng.setThemeCatalog(themed, THEME_PACKS[skinId].actTitles);
    const saved = safeLoadSave();
    if (saved) {
      eng.restoreSnapshot(saved, 'LOAD_SAVED_RUN');
    }
    engineRef.current = eng;
  }
  const engine = engineRef.current;

  const [, setVersion] = useState(0);
  const [theme, setTheme] = useState<'dark' | 'light'>(safeLoadTheme);
  const [selectedEnemyUid, setSelectedEnemyUid] = useState<string | undefined>(undefined);
  const [inspectedEnemyUid, setInspectedEnemyUid] = useState<string | null>(null);
  const [choiceSelection, setChoiceSelection] = useState<string[]>([]);
  const [sideTab, setSideTab] = useState<'status' | 'deck' | 'agent'>('status');
  const [agentSubTab, setAgentSubTab] = useState<'autopilot' | 'sandbox' | 'bench' | 'replay'>('autopilot');
  const [mobileTab, setMobileTab] = useState<'stage' | 'status' | 'deck' | 'agent'>('stage');
  const [pileModal, setPileModal] = useState<'draw' | 'discard' | 'exhaust' | null>(null);
  const [seedInput, setSeedInput] = useState(engine.getState().seed);
  const [chosenClass, setChosenClass] = useState<CharacterId>(engine.getState().characterId);
  const [ascensionInput, setAscensionInput] = useState<number>(engine.getState().ascension ?? 0);
  const [toast, setToast] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);

  // Agent Lab: Autopilot & LLM State
  const [autoRunning, setAutoRunning] = useState(false);
  const [autoSpeedMs, setAutoSpeedMs] = useState(240);
  const [lastAgentThought, setLastAgentThought] = useState('就绪：可点击「单步推演」、运行「策略沙箱」或评测「四大基准考题」。');
  const [trajectory, setTrajectory] = useState<TrajectoryFrame[]>([]);
  const agentMemoryRef = useRef<AgentSessionMemory>({ notes: '' });
  const [llmBaseUrl, setLlmBaseUrl] = useState('https://api.openai.com/v1');
  const [llmModel, setLlmModel] = useState('gpt-4o-mini');
  const [llmApiKey, setLlmApiKey] = useState('');
  const [llmBusy, setLlmBusy] = useState(false);
  const [exportedJsonl, setExportedJsonl] = useState<string | null>(null);

  // M9: Isolated Custom Policy Sandbox State
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(POLICY_TEMPLATES[0]!.id);
  const [policyCode, setPolicyCode] = useState<string>(POLICY_TEMPLATES[0]!.code);
  const [sandboxAutoRunning, setSandboxAutoRunning] = useState(false);
  const [sandboxBusy, setSandboxBusy] = useState(false);
  const [sandboxStatus, setSandboxStatus] = useState<string>('隔离 Web Worker 沙箱就绪（单步硬超时 350ms，已屏蔽 DOM / 网络 / 存储）。');

  // M10: 4 Deterministic Benchmark Suites State
  const [benchPolicyKind, setBenchPolicyKind] = useState<'heuristic' | 'sandbox'>('heuristic');
  const [benchBusy, setBenchBusy] = useState(false);
  const [benchScorecard, setBenchScorecard] = useState<BenchmarkScorecard | null>(null);

  // M11: Multi-Speed .jsonl Trajectory Replayer State
  const [replayFrames, setReplayFrames] = useState<TrajectoryFrame[] | null>(null);
  const [replayIndex, setReplayIndex] = useState(0);
  const [replayPlaying, setReplayPlaying] = useState(false);
  const [replaySpeedMs, setReplaySpeedMs] = useState(400);
  const [replayImportText, setReplayImportText] = useState('');
  const [showReplayPasteBox, setShowReplayPasteBox] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const handleToggleSkin = (nextSkin?: ThemePackId) => {
    const target: ThemePackId = nextSkin ?? (skinId === 'classic' ? 'aetherfall' : 'classic');
    setSkinId(target);
    try {
      localStorage.setItem(SKIN_KEY, target);
    } catch {
      // ignore
    }
    const themed = applyThemePack(baseCatalogRef.current!, target);
    engine.setThemeCatalog(themed, THEME_PACKS[target].actTitles);
  };

  useEffect(() => {
    return engine.subscribe((st, events) => {
      safeWriteSave(st);
      for (const ev of events) {
        if (ev.type === 'DAMAGE_DEALT') sfx.playAttack();
        else if (ev.type === 'BLOCK_GAINED' || ev.type === 'ORB_CHANNELED') sfx.playBlock();
        else if (ev.type === 'CARD_PLAYED') sfx.playCard();
        else if (ev.type === 'COMBAT_WON' || ev.type === 'BOSS_DEFEATED' || ev.type === 'KEY_OBTAINED') sfx.playVictory();
      }
      setVersion((v) => v + 1);
    });
  }, [engine]);

  const activeReplayFrame =
    replayFrames && replayFrames.length > 0
      ? replayFrames[Math.min(replayIndex, replayFrames.length - 1)] ?? null
      : null;

  const liveVm = engine.getViewModel(selectedEnemyUid);
  const vm = activeReplayFrame
    ? projectViewModel(
        activeReplayFrame.snapshotAfter,
        engine.getCatalog(),
        selectedEnemyUid,
        THEME_PACKS[skinId].actTitles
      )
    : liveVm;

  const isReplaying = Boolean(activeReplayFrame);

  useEffect(() => {
    if (!vm.combat || vm.combat.enemies.length === 0) {
      if (selectedEnemyUid !== undefined) setSelectedEnemyUid(undefined);
      if (inspectedEnemyUid !== null) setInspectedEnemyUid(null);
      return;
    }
    if (!selectedEnemyUid || !vm.combat.enemies.some((e) => e.uid === selectedEnemyUid)) {
      setSelectedEnemyUid(vm.combat.enemies[0]!.uid);
    }
    if (inspectedEnemyUid && !vm.combat.enemies.some((e) => e.uid === inspectedEnemyUid)) {
      setInspectedEnemyUid(null);
    }
  }, [vm.combat, selectedEnemyUid, inspectedEnemyUid]);

  useEffect(() => {
    setChoiceSelection([]);
  }, [vm.combat?.pendingChoice?.kind, vm.combat?.turn, vm.phase]);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 2600);
  };

  const runCommand = (cmd: GameCommand, label?: string) => {
    if (isReplaying) {
      notify('当前处于轨迹回放模式，请先点击「从此帧接管试玩」或「退出回放」');
      return { ok: false, state: engine.getState(), events: [] };
    }
    const res = engine.dispatch(cmd, label);
    if (!res.ok && res.error) {
      notify(res.error);
    }
    return res;
  };

  const runSingleHeuristicStep = () => {
    if (isReplaying) setReplayFrames(null);
    const beforeHot = buildHotObservation(engine.getViewModel(selectedEnemyUid), agentMemoryRef.current.notes);
    const decision = decideNextHeuristicAction(engine);
    if (!decision) {
      setAutoRunning(false);
      setLastAgentThought('当前对局已结束，无后续动作。');
      return;
    }
    const res = engine.dispatch(decision.command, `BOT:${decision.command.type}`);
    setLastAgentThought(decision.thought);
    setTrajectory((prev) => [
      ...prev,
      {
        step: prev.length + 1,
        timestamp: new Date().toISOString(),
        actor: 'heuristic',
        thought: decision.thought,
        command: decision.command,
        ok: res.ok,
        error: res.error,
        hotObservationBefore: beforeHot,
        snapshotAfter: engine.exportSnapshot(),
      },
    ]);
    if (!res.ok) {
      setAutoRunning(false);
      notify(res.error ?? 'Agent 动作执行失败');
    }
  };

  const runSingleSandboxStep = async () => {
    if (sandboxBusy) return;
    if (isReplaying) setReplayFrames(null);
    if (liveVm.phase === 'victory' || liveVm.phase === 'defeat') {
      setSandboxAutoRunning(false);
      setSandboxStatus('对局已结束，沙箱策略停止运行。');
      return;
    }
    setSandboxBusy(true);
    try {
      const beforeHot = buildHotObservation(engine.getViewModel(selectedEnemyUid), agentMemoryRef.current.notes);
      const res = await stepWithSandboxedPolicy(engine, agentMemoryRef.current, policyCode, {
        timeoutMs: 350,
      });
      setTrajectory((prev) => [
        ...prev,
        {
          step: prev.length + 1,
          timestamp: new Date().toISOString(),
          actor: 'sandbox',
          thought: res.thought,
          command: res.command,
          ok: res.ok,
          error: res.error,
          hotObservationBefore: beforeHot,
          snapshotAfter: engine.exportSnapshot(),
        },
      ]);
      if (res.ok) {
        setLastAgentThought(`[沙箱 ${res.durationMs}ms] ${res.thought}`);
        setSandboxStatus(`✓ 执行成功 (${res.durationMs}ms)：${res.thought}`);
      } else {
        setSandboxAutoRunning(false);
        const errText = res.error ?? '沙箱策略未返回有效动作';
        setSandboxStatus(`✕ 沙箱拦截 (${res.durationMs}ms)：${errText}`);
        notify(errText);
      }
    } finally {
      setSandboxBusy(false);
    }
  };

  useEffect(() => {
    if (!autoRunning) return;
    if (liveVm.phase === 'victory' || liveVm.phase === 'defeat') {
      setAutoRunning(false);
      return;
    }
    const timer = setTimeout(() => {
      runSingleHeuristicStep();
    }, autoSpeedMs);
    return () => clearTimeout(timer);
  });

  useEffect(() => {
    if (!sandboxAutoRunning || sandboxBusy) return;
    if (liveVm.phase === 'victory' || liveVm.phase === 'defeat') {
      setSandboxAutoRunning(false);
      return;
    }
    const timer = setTimeout(() => {
      void runSingleSandboxStep();
    }, autoSpeedMs);
    return () => clearTimeout(timer);
  });

  useEffect(() => {
    if (!replayPlaying || !replayFrames || replayFrames.length === 0) return;
    if (replayIndex >= replayFrames.length - 1) {
      setReplayPlaying(false);
      return;
    }
    const timer = setTimeout(() => {
      setReplayIndex((idx) => Math.min((replayFrames?.length ?? 1) - 1, idx + 1));
    }, replaySpeedMs);
    return () => clearTimeout(timer);
  }, [replayPlaying, replayFrames, replayIndex, replaySpeedMs]);

  const handleLlmStep = async () => {
    if (llmBusy) return;
    setLlmBusy(true);
    try {
      const beforeHot = buildHotObservation(engine.getViewModel(selectedEnemyUid), agentMemoryRef.current.notes);
      const res = await stepWithOpenAiCompatibleLlm(engine, agentMemoryRef.current, {
        baseUrl: llmBaseUrl,
        apiKey: llmApiKey,
        model: llmModel,
        systemPrompt: DEFAULT_AGENT_SYSTEM_PROMPT,
      });
      setLastAgentThought(res.thought || (res.error ?? 'LLM 执行完成'));
      setTrajectory((prev) => [
        ...prev,
        {
          step: prev.length + 1,
          timestamp: new Date().toISOString(),
          actor: 'llm',
          thought: res.thought,
          toolName: res.toolName,
          toolArgs: res.toolArgs,
          ok: res.ok,
          error: res.error,
          hotObservationBefore: beforeHot,
          snapshotAfter: engine.exportSnapshot(),
        },
      ]);
      if (!res.ok && res.error) notify(res.error);
    } catch (err) {
      notify(`LLM 请求失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setLlmBusy(false);
    }
  };

  const handleLoadBenchmarkToBoard = (benchId: BenchmarkId) => {
    const suite = BENCHMARK_SUITES.find((s) => s.id === benchId);
    if (!suite) return;
    setAutoRunning(false);
    setSandboxAutoRunning(false);
    setReplayPlaying(false);
    setReplayFrames(null);
    setTrajectory([]);
    const st = suite.buildInitialState(engine.getCatalog());
    setChosenClass(st.characterId);
    setAscensionInput(st.ascension);
    setSeedInput(st.seed);
    engine.restoreSnapshot(st, `LOAD_BENCH:${suite.id}`);
    setLastAgentThought(`已将【${suite.title}】载入主牌桌，可亲手挑战或开启智能体推演！`);
  };

  const handleRunSingleBenchAndReplay = async (benchId: BenchmarkId) => {
    const suite = BENCHMARK_SUITES.find((s) => s.id === benchId);
    if (!suite || benchBusy) return;
    setBenchBusy(true);
    setAutoRunning(false);
    setSandboxAutoRunning(false);
    try {
      const report = await runBenchmarkEpisode(
        engine.getCatalog(),
        suite,
        benchPolicyKind === 'sandbox'
          ? { kind: 'sandbox_script', code: policyCode, options: { timeoutMs: 350 } }
          : { kind: 'heuristic' }
      );
      if (report.frames.length > 0) {
        setReplayFrames(report.frames);
        setReplayIndex(0);
        setReplayPlaying(true);
        setSideTab('agent');
        setAgentSubTab('replay');
      }
      notify(`${report.passed ? '✓ 通过' : '✕ 未通过'} ${suite.title}（${report.score}/100 分）`);
    } finally {
      setBenchBusy(false);
    }
  };

  const handleRunAllBenchmarks = async () => {
    if (benchBusy) return;
    setBenchBusy(true);
    try {
      const card = await runAllBenchmarks(
        engine.getCatalog(),
        benchPolicyKind === 'sandbox'
          ? { kind: 'sandbox_script', code: policyCode, options: { timeoutMs: 350 } }
          : { kind: 'heuristic' }
      );
      setBenchScorecard(card);
    } finally {
      setBenchBusy(false);
    }
  };

  const handleImportJsonlText = (rawText: string) => {
    const parsed = parseTrajectoryBundle(rawText);
    if (!parsed.ok) {
      notify(parsed.error ?? 'JSONL 解析失败');
      return;
    }
    setAutoRunning(false);
    setSandboxAutoRunning(false);
    setReplayFrames(parsed.frames);
    setReplayIndex(0);
    setReplayPlaying(false);
    setShowReplayPasteBox(false);
    notify(`已载入 ${parsed.frames.length} 帧轨迹录像，可倍速播放或随时接管分叉！`);
  };

  const startNewSeedRun = (customSeed?: string, customClass?: CharacterId, customAscension?: number) => {
    setAutoRunning(false);
    setSandboxAutoRunning(false);
    setReplayPlaying(false);
    setReplayFrames(null);
    const nextSeed = (customSeed ?? seedInput).trim() || `STS-${Math.floor(Date.now() % 10000)}`;
    const nextChar = customClass ?? chosenClass;
    const nextAsc = customAscension ?? ascensionInput;
    setSeedInput(nextSeed);
    setChosenClass(nextChar);
    setAscensionInput(nextAsc);
    setTrajectory([]);
    setExportedJsonl(null);
    agentMemoryRef.current.notes = '';
    engine.dispatch({
      type: 'START_NEW_RUN',
      seed: nextSeed,
      characterId: nextChar,
      ascension: nextAsc,
    });
    setLastAgentThought(`已选择【${nextChar} · 进阶 A${nextAsc}】与种子 ${nextSeed} 开启新征途。`);
  };

  const hotObs = useMemo(
    () => buildHotObservation(vm, agentMemoryRef.current.notes),
    [vm]
  );

  const history = engine.getHistory();
  const currentStep = engine.getCurrentStep();
  const trajSummary = useMemo(
    () => summarizeTrajectory(trajectory, engine.getState()),
    [trajectory, liveVm.phase, liveVm.floor, liveVm.hp]
  );

  const activeReplayDiff = useMemo(() => {
    if (!replayFrames || !activeReplayFrame) return null;
    const prevSnap = replayIndex > 0 ? replayFrames[replayIndex - 1]?.snapshotAfter ?? null : null;
    return computeFrameDiff(prevSnap, activeReplayFrame);
  }, [replayFrames, activeReplayFrame, replayIndex]);

  const renderCardArtWindow = (defId: string, type: DeckCardVM['type'], name: string) => (
    <div className="card-art-window">
      <img src={getCardIllustration(defId, type)} alt={name} loading="lazy" />
      <div className="card-art-sheen" />
    </div>
  );

  const renderDeckGrid = (
    cards: DeckCardVM[],
    onPickCard?: (c: DeckCardVM) => void,
    emptyText = '暂无卡牌',
    respectPurgeLock = false
  ) => {
    if (cards.length === 0) {
      return <div style={{ color: 'var(--text-muted)', fontSize: 13, padding: '12px 0' }}>{emptyText}</div>;
    }
    return (
      <div className="hand-row">
        {cards.map((c) => {
          const locked = respectPurgeLock && c.cannotPurge;
          const clickable = Boolean(onPickCard) && !locked;
          return (
            <button
              key={c.uid}
              type="button"
              disabled={locked}
              className={`card-tile illustrated type-${c.type} ${clickable ? 'playable' : locked ? 'unplayable' : ''}`}
              style={{ minHeight: 205, cursor: clickable ? 'pointer' : locked ? 'not-allowed' : 'default' }}
              onClick={() => {
                if (locked) {
                  notify(`【${c.name}】受诅咒束缚，无法从牌组中移除`);
                  return;
                }
                onPickCard?.(c);
              }}
            >
              <div>
                <div className="card-top">
                  <span className={`card-name ${c.upgraded ? 'upgraded' : ''}`}>{c.name}</span>
                  {c.cost >= 0 && <span className="card-cost">{c.cost}</span>}
                </div>
                {renderCardArtWindow(c.defId, c.type, c.name)}
                <div className="card-desc">{c.description}</div>
              </div>
              <div className="card-foot">
                <span>
                  <span className={`card-rarity-dot ${c.rarity}`} />
                  {TYPE_LABEL[c.type] ?? c.type}
                </span>
                <span>{locked ? '🔒 不可移除' : c.rarity}</span>
              </div>
            </button>
          );
        })}
      </div>
    );
  };

  const renderCombatArena = () => {
    const c = vm.combat!;
    const pc = c.pendingChoice;

    const toggleChoiceUid = (uid: string) => {
      if (!pc) return;
      setChoiceSelection((prev) => {
        if (prev.includes(uid)) return prev.filter((x) => x !== uid);
        if (prev.length >= pc.maxSelect) {
          return [...prev.slice(1), uid];
        }
        return [...prev, uid];
      });
    };

    const externalPileCandidates =
      pc?.kind === 'discard_to_draw_top'
        ? c.discardPile.filter((d) => pc.candidateUids.includes(d.uid))
        : pc?.kind === 'seek_draw'
          ? [...c.drawPile]
              .filter((d) => pc.candidateUids.includes(d.uid))
              .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
          : [];

    return (
      <div>
        <div className="combat-header">
          <div>
            <span style={{ fontWeight: 800, fontSize: 16.5 }}>
              {c.isBurningElite ? '🔥 烈焰精英 · ' : ''}
              {c.encounterName}
            </span>
            <span style={{ marginLeft: 10, fontSize: 13, color: 'var(--text-muted)', fontWeight: 600 }}>
              第 {vm.act} 幕 · 第 {c.turn} 回合
              {vm.ascension > 0 ? ` · 进阶 A${vm.ascension}` : ''}
            </span>
          </div>
          <div className={`threat-banner ${c.incomingNetHpLoss === 0 ? 'threat-safe' : ''}`}>
            {c.incomingNetHpLoss > 0
              ? `⚠ 本回合预计穿透受击：${c.incomingNetHpLoss} HP（敌方总火力 ${c.incomingTotalDamage}）`
              : `🛡 已完全化解本回合敌方火力（敌方总火力 ${c.incomingTotalDamage}）`}
          </div>
        </div>

        {/* Defect Orb Slots Rack */}
        {c.orbSlots > 0 && (
          <div className="orb-rack">
            <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--text-muted)' }}>
              充能球阵列 ({c.orbs.length}/{c.orbSlots})：
            </span>
            {c.orbs.map((o) => (
              <div
                key={o.uid}
                className={`orb-chip ${o.isFront ? 'front' : ''}`}
                title={o.isFront ? '最前排充能球：满槽或打出双重释放时最先激发' : ''}
              >
                <span>{ORB_ICON[o.type]} {o.label}</span>
                <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--gold)' }}>
                  被动 {o.passive} / 激发 {o.evoke}
                </span>
                {o.isFront && <span style={{ fontSize: 10.5, color: 'var(--accent)' }}>★前排</span>}
              </div>
            ))}
            {Array.from({ length: Math.max(0, c.orbSlots - c.orbs.length) }, (_, idx) => (
              <span key={`empty_orb_${idx}`} className="orb-empty">
                ○ 空球槽
              </span>
            ))}
          </div>
        )}

        {/* Illustrated Gothic Spire Arena Stage */}
        <div
          className="battlefield-stage-frame"
          style={{ backgroundImage: `url(${ARTWORK.scene_combat})` }}
        >
          <div className="battlefield battlefield-stage-inner">
            {/* Player Fighter Box with Painted Hero Portrait */}
            <div className="fighter-box">
              <div>
                <div className="hero-fighter-top">
                  <img
                    src={getHeroPortrait(vm.characterId)}
                    alt={vm.characterName}
                    className="hero-fighter-portrait"
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 800, fontSize: 15.5, marginBottom: 4 }}>
                      {vm.characterName}
                    </div>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: 13.5, fontWeight: 800, color: 'var(--skl)', marginBottom: 6 }}>
                      🛡 护甲格挡 {c.playerBlock}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.2 }}>
                      <span>生命</span>
                      <strong style={{ fontFamily: 'var(--font-mono)' }}>{vm.hp} / {vm.maxHp}</strong>
                    </div>
                  </div>
                </div>
                <div className="hp-bar-track">
                  <div
                    className="hp-bar-fill player"
                    style={{ width: `${Math.max(0, Math.min(100, (vm.hp / vm.maxHp) * 100))}%` }}
                  />
                </div>
              </div>

              <div className="status-wrap">
                {c.playerStatuses.length === 0 ? (
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>无附加状态</span>
                ) : (
                  c.playerStatuses.map((s) => (
                    <span
                      key={s.id}
                      className={`status-pill ${s.isDebuff ? 'debuff' : ''}`}
                      title={s.description}
                    >
                      {s.label} {s.amount}
                    </span>
                  ))
                )}
              </div>
            </div>

            {/* Enemy Units with Custom SVG Creature Portraits + Semantic Intent Breakdown */}
            <div className="enemies-grid">
              {c.enemies.map((en) => {
                const isTargeted = en.uid === selectedEnemyUid || c.enemies.length === 1;
                const isAsleep = en.statuses.some((s) => s.id === 'asleep');
                return (
                  <div
                    key={en.uid}
                    className={`enemy-unit ${isTargeted ? 'targeted' : ''}`}
                    onClick={() => setSelectedEnemyUid(en.uid)}
                  >
                    <div>
                      <div className="intent-box">
                        <div className="intent-top-row">
                          <div className="intent-title-group">
                            <span className={`intent-cat-pill ${intentCategoryClass(en.intent)}`}>
                              {en.intentBadge}
                            </span>
                            <span className="intent-move-name">{en.moveName}</span>
                          </div>
                          <div className="intent-right-group">
                            {en.intentDamagePerHit !== null && (
                              <span className="intent-dmg-number">
                                {en.intentDamagePerHit}
                                {en.intentHits > 1 ? `×${en.intentHits}` : ''}
                              </span>
                            )}
                            <button
                              type="button"
                              className="intent-inspect-btn"
                              aria-label={`查看 ${en.name} 意图与完整招式详情`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setInspectedEnemyUid(en.uid);
                              }}
                            >
                              ⓘ 招式
                            </button>
                          </div>
                        </div>
                        <div className="intent-summary-line">
                          {en.intentSummary}
                        </div>
                      </div>

                      <div className="enemy-body-row">
                        <EnemyIllustration
                          defId={en.defId}
                          tier={en.tier}
                          isAsleep={isAsleep}
                          size={en.tier === 'boss' ? 74 : 64}
                        />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 800, fontSize: 14.5, marginBottom: 4 }}>
                            {en.name}
                          </div>
                          <div style={{ fontSize: 12.5, fontFamily: 'var(--font-mono)', fontWeight: 700, color: en.block > 0 ? 'var(--skl)' : 'var(--text-muted)', marginBottom: 6 }}>
                            {en.block > 0 ? `🛡${en.block} · ` : ''}❤ {en.hp}/{en.maxHp}
                          </div>
                          <div className="hp-bar-track">
                            <div
                              className="hp-bar-fill"
                              style={{ width: `${Math.max(0, Math.min(100, (en.hp / en.maxHp) * 100))}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="status-wrap">
                      {en.statuses.map((s) => (
                        <span
                          key={s.id}
                          className={`status-pill ${s.isDebuff ? 'debuff' : ''}`}
                          title={s.description}
                        >
                          {s.label} {s.amount}
                        </span>
                      ))}
                      {isTargeted && (
                        <span style={{ fontSize: 11, color: 'var(--accent)', marginLeft: 'auto', fontWeight: 800 }}>
                          锁定目标
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Non-blocking PendingChoice Bar */}
        {pc && (
          <div className="choice-banner">
            <div>
              <strong style={{ color: 'var(--gold)' }}>⚡ {pc.prompt}</strong>
              <span style={{ marginLeft: 10, fontSize: 12.5, color: 'var(--text-muted)' }}>
                已选 {choiceSelection.length} / {pc.minSelect}
              </span>
            </div>
            <button
              type="button"
              className="btn btn-primary"
              disabled={choiceSelection.length < pc.minSelect || choiceSelection.length > pc.maxSelect}
              onClick={() => runCommand({ type: 'SUBMIT_CHOICE', selectedUids: choiceSelection })}
            >
              确认选择
            </button>
          </div>
        )}

        {/* External Pile Choice Grid */}
        {(pc?.kind === 'discard_to_draw_top' || pc?.kind === 'seek_draw') && (
          <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8 }}>
              点击候选卡牌进行选择：
            </div>
            <div className="hand-row">
              {externalPileCandidates.map((dc) => {
                const chosen = choiceSelection.includes(dc.uid);
                return (
                  <button
                    key={dc.uid}
                    type="button"
                    className={`card-tile illustrated type-${dc.type} playable ${chosen ? 'selected-choice' : ''}`}
                    style={{ minHeight: 195 }}
                    onClick={() => toggleChoiceUid(dc.uid)}
                  >
                    <div>
                      <div className="card-top">
                        <span className={`card-name ${dc.upgraded ? 'upgraded' : ''}`}>{dc.name}</span>
                        {dc.cost >= 0 && <span className="card-cost">{dc.cost}</span>}
                      </div>
                      {renderCardArtWindow(dc.defId, dc.type, dc.name)}
                      <div className="card-desc">{dc.description}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Energy, Piles & End Turn */}
        <div className="controls-strip">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="energy-orb">⚡ {c.energy} / {c.maxEnergy}</span>
            <button type="button" className="btn" onClick={() => setPileModal('draw')}>
              抽牌堆 ({c.drawPile.length})
            </button>
            <button type="button" className="btn" onClick={() => setPileModal('discard')}>
              弃牌堆 ({c.discardPile.length})
            </button>
            <button type="button" className="btn" onClick={() => setPileModal('exhaust')}>
              消耗堆 ({c.exhaustPile.length})
            </button>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            disabled={Boolean(pc) || isReplaying}
            onClick={() => runCommand({ type: 'END_TURN' })}
          >
            结束回合 ⏭
          </button>
        </div>

        {/* Collectible Illustrated Hand Row */}
        <div className="hand-row">
          {c.hand.map((card) => {
            const isHandChoice = Boolean(
              pc &&
                pc.kind !== 'discard_to_draw_top' &&
                pc.kind !== 'seek_draw' &&
                pc.candidateUids.includes(card.uid)
            );
            const isChosen = choiceSelection.includes(card.uid);
            const canClick = !isReplaying && (pc ? isHandChoice : card.preview.playable);
            const shortEnergy = card.preview.effectiveCost > c.energy;

            return (
              <button
                key={card.uid}
                type="button"
                title={card.preview.unplayableReason ?? ''}
                className={`card-tile illustrated type-${card.type} ${canClick ? 'playable' : 'unplayable'} ${isChosen ? 'selected-choice' : ''}`}
                onClick={() => {
                  if (isReplaying) {
                    notify('当前处于回放模式，点击顶部「从此帧接管试玩」即可立刻出牌！');
                    return;
                  }
                  if (pc) {
                    if (isHandChoice) toggleChoiceUid(card.uid);
                    return;
                  }
                  if (!card.preview.playable) {
                    if (card.preview.unplayableReason) notify(card.preview.unplayableReason);
                    return;
                  }
                  runCommand({
                    type: 'PLAY_CARD',
                    cardUid: card.uid,
                    targetEnemyUid: card.target === 'enemy' ? selectedEnemyUid : undefined,
                  });
                }}
              >
                <div>
                  <div className="card-top">
                    <span className={`card-name ${card.upgraded ? 'upgraded' : ''}`}>{card.name}</span>
                    {card.preview.effectiveCost >= 0 && (
                      <span className={`card-cost ${shortEnergy ? 'short-energy' : ''}`}>
                        {card.preview.effectiveCost}
                      </span>
                    )}
                  </div>

                  {renderCardArtWindow(card.defId, card.type, card.name)}

                  <div className="card-desc">
                    {card.preview.renderedDescription}
                    {card.preview.damageModified !== 'none' && (
                      <div className={card.preview.damageModified === 'up' ? 'mod-up' : 'mod-down'} style={{ fontSize: 11.5, marginTop: 4 }}>
                        {card.preview.damageModified === 'up' ? '▲ 伤害已受增益加成' : '▼ 伤害已受减益削弱'}
                      </div>
                    )}
                    {card.preview.blockModified !== 'none' && (
                      <div className={card.preview.blockModified === 'up' ? 'mod-up' : 'mod-down'} style={{ fontSize: 11.5, marginTop: 4 }}>
                        {card.preview.blockModified === 'up' ? '▲ 格挡已受敏捷加成' : '▼ 格挡已受脆弱削弱'}
                      </div>
                    )}
                  </div>
                </div>

                <div className="card-foot">
                  <span>
                    <span className={`card-rarity-dot ${card.rarity}`} />
                    {TYPE_LABEL[card.type]}
                  </span>
                  {card.preview.wouldKillTarget ? (
                    <span className="lethal-badge">💀 可斩杀</span>
                  ) : !card.preview.playable && card.preview.unplayableReason ? (
                    <span style={{ color: 'var(--danger)' }}>{card.preview.unplayableReason}</span>
                  ) : card.exhaust ? (
                    <span>消耗</span>
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const renderMainStage = () => {
    if (vm.phase === 'neow') {
      return (
        <div style={{ maxWidth: 740, margin: '6px auto' }}>
          {renderSceneBanner(
            ARTWORK.scene_neow,
            `${THEME_PACKS[skinId].blessingNpcName}的复苏圣殿 · ${vm.characterName}${vm.ascension > 0 ? `（进阶 A${vm.ascension}）` : ''}`,
            '集齐【红宝石（营火回忆）· 绿宝石（烈焰精英）· 蓝宝石（宝箱舍弃遗物）】三把圣钥即可开启第 4 幕终焉核心（49F 真结局）'
          )}

          <div style={{ marginBottom: 16 }}>
            <div className="strip-label">选择攀塔英雄 · 进阶难度 (A0–A20) · 叙事世界观</div>
            <div className="hero-select-grid">
              {vm.availableCharacters.map((ch) => {
                const active = ch.id === vm.characterId;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    className={`btn hero-select-card ${active ? 'btn-primary' : ''}`}
                    onClick={() => startNewSeedRun(seedInput, ch.id, ascensionInput)}
                  >
                    <img
                      src={getHeroPortrait(ch.id)}
                      alt={ch.name}
                      className="hero-select-portrait"
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                        <strong style={{ fontSize: 14 }}>{ch.name}</strong>
                        <span style={{ fontSize: 11.5, fontFamily: 'var(--font-mono)', opacity: 0.92 }}>
                          ❤ {ch.maxHp}
                        </span>
                      </div>
                      <div style={{ fontSize: 11.5, opacity: 0.94, lineHeight: 1.4 }}>{ch.summary}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', padding: '10px 12px', borderRadius: 10, background: 'var(--surface)', border: '1px solid var(--border)' }}>
              <label style={{ fontSize: 12.5, fontWeight: 700 }}>
                进阶等级：
                <select
                  className="btn"
                  style={{ marginLeft: 8 }}
                  value={vm.ascension}
                  onChange={(e) => startNewSeedRun(seedInput, vm.characterId, Number(e.target.value))}
                >
                  {Array.from({ length: 21 }, (_, lv) => (
                    <option key={lv} value={lv}>
                      进阶 A{lv} {lv === 0 ? '（标准难度）' : lv >= 19 ? '（首领终极强化）' : lv >= 10 ? '（含进阶之灾）' : ''}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                className="btn"
                onClick={() => handleToggleSkin()}
              >
                🎭 当前世界观：{THEME_PACKS[skinId].name}（点击无缝热切换）
              </button>
            </div>
          </div>

          <div className="strip-label">挑选一份开局赐福踏入尖塔</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {vm.neowOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className="btn"
                style={{ textAlign: 'left', padding: '13px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}
                onClick={() => runCommand({ type: 'CHOOSE_NEOW', optionId: opt.id })}
              >
                <strong>✦ {opt.label}</strong>
                <span style={{ color: 'var(--text-muted)', fontSize: 12.5 }}>{opt.description}</span>
              </button>
            ))}
          </div>
        </div>
      );
    }

    if (vm.phase === 'boss_relic') {
      return (
        <div style={{ maxWidth: 700, margin: '10px auto' }}>
          {renderSceneBanner(
            ARTWORK.scene_altar,
            `首领圣物祭坛 · 迈向第 ${vm.act + 1} 幕`,
            `你击败了第 ${vm.act} 幕守关首领并恢复了大部分伤势！挑选 1 件首领圣物继续向上攀登`
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 11, marginBottom: 14 }}>
            {vm.bossRelicChoices.map((rel) => (
              <button
                key={rel.id}
                type="button"
                className="btn"
                style={{ textAlign: 'left', padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 12 }}
                onClick={() => runCommand({ type: 'CHOOSE_BOSS_RELIC', relicId: rel.id })}
              >
                <RelicMedallionSvg highlight />
                <div>
                  <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--gold)', marginBottom: 4 }}>
                    {rel.name}
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--card-text)' }}>{rel.description}</div>
                </div>
              </button>
            ))}
          </div>
          <button
            type="button"
            className="btn"
            onClick={() => runCommand({ type: 'CHOOSE_BOSS_RELIC' })}
          >
            跳过首领遗物，直接进入第 {vm.act + 1} 幕 →
          </button>
        </div>
      );
    }

    if (vm.phase === 'map') {
      return (
        <MapBoard
          actTitle={vm.actTitle}
          bossName={vm.bossName}
          nodes={vm.mapNodes}
          theme={theme}
          onSelectNode={(nodeId) => runCommand({ type: 'TRAVEL_TO_NODE', nodeId })}
        />
      );
    }

    if (vm.phase === 'combat' && vm.combat) return renderCombatArena();

    if (vm.phase === 'reward') {
      return (
        <div style={{ maxWidth: 720, margin: '10px auto' }}>
          {renderSceneBanner(
            ARTWORK.scene_altar,
            `战利品圣坛 · 第 ${vm.floor} 层捷报`,
            '搜刮金币、炼金药水、圣物与高协同新卡牌，精炼你的爬塔牌组'
          )}
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => runCommand({ type: 'PROCEED_FROM_REWARDS' })}
            >
              继续前进 →
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {vm.rewards.map((rw) => {
              if (rw.claimed) return null;
              if (rw.kind !== 'cards') {
                return (
                  <button
                    key={rw.id}
                    type="button"
                    className="btn"
                    style={{ textAlign: 'left', padding: '12px 15px', fontSize: 13.5 }}
                    onClick={() => runCommand({ type: 'CLAIM_REWARD', rewardId: rw.id })}
                  >
                    ✦ 点击拾取：{rw.label}
                  </button>
                );
              }
              return (
                <div key={rw.id} style={{ paddingTop: 6 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 700, marginBottom: 10 }}>{rw.label}</div>
                  {renderDeckGrid(rw.cards ?? [], (picked) =>
                    runCommand({ type: 'CLAIM_REWARD', rewardId: rw.id, chosenCardId: picked.defId })
                  )}
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    if (vm.phase === 'rest') {
      const upgradeable = vm.masterDeck.filter((c) => c.canUpgrade);
      return (
        <div style={{ maxWidth: 720, margin: '10px auto' }}>
          {renderSceneBanner(
            ARTWORK.scene_campfire,
            `营火与铁砧圣所 · 第 ${vm.floor} 层`,
            '在温暖篝火旁休整伤势、在古老铁砧上永久锻造卡牌，或凝聚开启第 4 幕的红宝石圣钥'
          )}
          {!vm.restPendingUpgrade ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(205px, 1fr))', gap: 14 }}>
              <button
                type="button"
                className="btn"
                style={{ padding: 18, textAlign: 'left' }}
                onClick={() => runCommand({ type: 'REST_HEAL' })}
              >
                <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 6 }}>💤 休息回血</div>
                <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                  恢复 30% 最大生命（+{vm.restHealAmount} HP）
                </div>
              </button>
              <button
                type="button"
                className="btn"
                style={{ padding: 18, textAlign: 'left' }}
                disabled={upgradeable.length === 0}
                onClick={() => runCommand({ type: 'REST_OPEN_SMITH' })}
              >
                <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 6 }}>⚒ 铁砧锻造</div>
                <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                  升级牌组中的 1 张卡牌（共 {upgradeable.length} 张可升级）
                </div>
              </button>
              {vm.canRecallRubyKey && (
                <button
                  type="button"
                  className="btn"
                  style={{ padding: 18, textAlign: 'left', borderColor: '#f87171' }}
                  onClick={() => runCommand({ type: 'REST_RECALL' })}
                >
                  <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 6, color: 'var(--danger)' }}>
                    🔴 回忆（红宝石钥匙）
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                    放弃本次休整与锻造，凝聚第 4 幕终焉核心所需的红宝石钥匙
                  </div>
                </button>
              )}
            </div>
          ) : (
            <div>
              <div style={{ marginBottom: 12, fontSize: 13.5, color: 'var(--gold)', fontWeight: 700 }}>
                请选择 1 张卡牌进行永久锻造升级：
              </div>
              {renderDeckGrid(upgradeable, (c) =>
                runCommand({ type: 'REST_UPGRADE_CARD', deckCardUid: c.uid })
              )}
            </div>
          )}
        </div>
      );
    }

    if (vm.phase === 'shop' && vm.shop) {
      const s = vm.shop;
      return (
        <div>
          {renderSceneBanner(
            ARTWORK.scene_shop,
            `神秘面具商人地摊 · 持有 ${vm.gold} 金币`,
            '选购精选卡牌、稀有遗物、炼金药水，或花费金币永久销毁冗余牌与诅咒'
          )}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn"
              disabled={!s.canPurge}
              onClick={() =>
                runCommand({ type: s.pendingPurge ? 'SHOP_CANCEL_PURGE' : 'SHOP_OPEN_PURGE' })
              }
            >
              {s.purgeUsed
                ? '删牌服务已用完'
                : s.pendingPurge
                  ? '取消删牌'
                  : `🔥 移除 1 张牌 (${s.purgePrice}G)`}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => runCommand({ type: 'LEAVE_ROOM' })}
            >
              离开商店 →
            </button>
          </div>

          {s.pendingPurge ? (
            <div>
              <div style={{ marginBottom: 10, color: 'var(--gold)', fontWeight: 700 }}>
                点击要从主牌组永久销毁的卡牌（消耗 {s.purgePrice} 金币）：
              </div>
              {renderDeckGrid(
                vm.masterDeck,
                (c) => runCommand({ type: 'SHOP_PURGE_CARD', deckCardUid: c.uid }),
                '暂无可移除卡牌',
                true
              )}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div>
                <div className="strip-label">精选卡牌</div>
                <div className="hand-row">
                  {s.cards.map((item) => (
                    <button
                      key={item.offerId}
                      type="button"
                      disabled={item.sold || !item.affordable}
                      className={`card-tile illustrated type-${item.card.type} ${!item.sold && item.affordable ? 'playable' : 'unplayable'}`}
                      style={{ minHeight: 205 }}
                      onClick={() => runCommand({ type: 'SHOP_BUY_CARD', offerId: item.offerId })}
                    >
                      <div>
                        <div className="card-top">
                          <span className="card-name">{item.card.name}</span>
                          <span className="card-cost">{item.card.cost}</span>
                        </div>
                        {renderCardArtWindow(item.card.defId, item.card.type, item.card.name)}
                        <div className="card-desc">{item.card.description}</div>
                      </div>
                      <div className="card-foot">
                        <span style={{ color: 'var(--gold)', fontWeight: 800 }}>
                          {item.sold ? '已售出' : `${item.price}G ${item.onSale ? '（半价!）' : ''}`}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 14 }}>
                <div>
                  <div className="strip-label">遗物柜台</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {s.relics.map((r) => (
                      <button
                        key={r.offerId}
                        type="button"
                        className="btn"
                        disabled={r.sold || !r.affordable}
                        style={{ textAlign: 'left', padding: 10, display: 'flex', alignItems: 'center', gap: 10 }}
                        onClick={() => runCommand({ type: 'SHOP_BUY_RELIC', offerId: r.offerId })}
                      >
                        <RelicMedallionSvg highlight={!r.sold && r.affordable} />
                        <div style={{ flex: 1 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <strong>{r.name}</strong>
                            <span style={{ color: 'var(--gold)', fontWeight: 700 }}>{r.sold ? '已售' : `${r.price}G`}</span>
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>{r.description}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="strip-label">炼金药水</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {s.potions.map((p) => (
                      <button
                        key={p.offerId}
                        type="button"
                        className="btn"
                        disabled={p.sold || !p.affordable}
                        style={{ textAlign: 'left', padding: 10, display: 'flex', alignItems: 'center', gap: 10 }}
                        onClick={() => runCommand({ type: 'SHOP_BUY_POTION', offerId: p.offerId })}
                      >
                        <PotionBottleSvg active={!p.sold} />
                        <div style={{ flex: 1 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <strong>{p.name}</strong>
                            <span style={{ color: 'var(--gold)', fontWeight: 700 }}>{p.sold ? '已售' : `${p.price}G`}</span>
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>{p.description}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      );
    }

    if (vm.phase === 'event' && vm.event) {
      const ev = vm.event;
      return (
        <div style={{ maxWidth: 680, margin: '10px auto' }}>
          {renderSceneBanner(
            ARTWORK.scene_altar,
            `未知奇遇 · ${ev.title}`,
            `第 ${vm.act} 幕 · 第 ${vm.floor} 层秘境抉择`
          )}
          <p style={{ fontSize: 14, lineHeight: 1.65, color: 'var(--card-text)', marginBottom: 18 }}>
            {ev.resolvedText ?? ev.narrative}
          </p>

          {ev.pendingDeckAction ? (
            <div>
              <div style={{ marginBottom: 10, color: 'var(--gold)', fontWeight: 700 }}>
                {ev.pendingDeckAction === 'remove_card'
                  ? '请选择要从牌组移除的 1 张卡牌：'
                  : '请选择要升级的 1 张卡牌：'}
              </div>
              {renderDeckGrid(
                ev.pendingDeckAction === 'upgrade_card'
                  ? vm.masterDeck.filter((c) => c.canUpgrade)
                  : vm.masterDeck,
                (c) => runCommand({ type: 'EVENT_SELECT_DECK_CARD', deckCardUid: c.uid }),
                '暂无可选卡牌',
                ev.pendingDeckAction === 'remove_card'
              )}
            </div>
          ) : ev.resolvedText !== null ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => runCommand({ type: 'LEAVE_ROOM' })}
            >
              继续攀登 →
            </button>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {ev.options.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  className="btn"
                  disabled={!o.enabled}
                  style={{ textAlign: 'left', padding: '12px 15px', display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}
                  onClick={() => runCommand({ type: 'CHOOSE_EVENT_OPTION', optionId: o.id })}
                >
                  <strong>{o.label}</strong>
                  <span style={{ fontSize: 12.5, color: 'var(--gold)', fontWeight: 700 }}>{o.hint}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      );
    }

    if (vm.phase === 'victory' || vm.phase === 'defeat') {
      const won = vm.phase === 'victory';
      const trueEnd = Boolean(vm.stats.trueEndingCleared);
      return (
        <div style={{ maxWidth: 640, margin: '20px auto' }}>
          {renderSceneBanner(
            won ? ARTWORK.scene_altar : ARTWORK.scene_combat,
            won
              ? trueEnd
                ? `【${vm.characterName}】终焉核心击破 · 第四幕真结局达成！`
                : `【${vm.characterName}】三幕高塔征服成功！`
              : `【${vm.characterName}】高塔攀登终结`,
            `种子 ${vm.seed}${vm.ascension > 0 ? ` · 进阶 A${vm.ascension}` : ''} · 第 ${vm.act} 幕（第 ${vm.floor}/${vm.maxFloorDisplay} 层）`
          )}
          <div style={{ textAlign: 'center', padding: 20, background: 'var(--surface)', borderRadius: 14, border: '1.5px solid var(--border)' }}>
            <img
              src={getHeroPortrait(vm.characterId)}
              alt={vm.characterName}
              style={{ width: 84, height: 84, borderRadius: 14, border: '2px solid var(--gold)', marginBottom: 10 }}
            />
            <p style={{ color: 'var(--text-muted)', fontSize: 13.5, margin: '4px 0 18px' }}>
              击杀 {vm.stats.enemiesSlain} 名敌人（精英 {vm.stats.elitesSlain} / 首领 {vm.stats.bossesSlain}） · 累计打出 {vm.stats.cardsPlayed} 张牌 · 造成伤害 {vm.stats.damageDealt}
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => startNewSeedRun(vm.seed, vm.characterId, vm.ascension)}
              >
                同种子再战一局
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => startNewSeedRun(`STS-${Math.floor(1000 + Math.random() * 9000)}`, chosenClass, ascensionInput)}
              >
                随机新种子开局
              </button>
            </div>
          </div>
        </div>
      );
    }

    return null;
  };

  const renderStatusAndRelics = () => (
    <div>
      <div className="strip-section">
        <div className="strip-label">药水腰带（共 {vm.potions.length} 槽，点击在战斗中使用）</div>
        <div className="potion-row">
          {vm.potions.map((p) => (
            <div key={p.slotIndex} className="potion-chip">
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <PotionBottleSvg active={Boolean(p.id)} />
                <strong style={{ color: p.id ? 'var(--text)' : 'var(--text-muted)' }}>
                  {p.name ?? '空槽位'}
                </strong>
              </div>
              {p.description && (
                <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{p.description}</span>
              )}
              {p.id && (
                <div style={{ display: 'flex', gap: 4, marginTop: 4 }}>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '2px 7px', fontSize: 11.5 }}
                    disabled={!p.canUse || isReplaying}
                    onClick={() =>
                      runCommand({
                        type: 'USE_POTION',
                        slotIndex: p.slotIndex,
                        targetEnemyUid: p.target === 'enemy' ? selectedEnemyUid : undefined,
                      })
                    }
                  >
                    使用
                  </button>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '2px 7px', fontSize: 11.5 }}
                    disabled={isReplaying}
                    onClick={() => runCommand({ type: 'DISCARD_POTION', slotIndex: p.slotIndex })}
                  >
                    丢弃
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="strip-section">
        <div className="strip-label">持有遗物 ({vm.relics.length})</div>
        <div className="relic-list">
          {vm.relics.map((r) => (
            <div key={r.id} className={`relic-row ${r.activeHighlight ? 'highlight' : ''}`} style={{ alignItems: 'center', justifyContent: 'flex-start', gap: 10 }}>
              <RelicMedallionSvg highlight={r.activeHighlight} />
              <div>
                <strong className="relic-name">
                  {r.name}
                  {r.counter !== undefined ? ` (${r.counter}/10)` : ''}
                </strong>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                  {r.description}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div>
        <div className="strip-label">实时战报流</div>
        <div className="log-feed">
          {[...vm.logs].reverse().slice(0, 28).map((line, i) => (
            <div key={`log_${i}`}>{line}</div>
          ))}
        </div>
      </div>
    </div>
  );

  const renderAgentConsole = () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="agent-subnav">
        <button
          type="button"
          className={`agent-subpill ${agentSubTab === 'autopilot' ? 'active' : ''}`}
          onClick={() => setAgentSubTab('autopilot')}
        >
          ⚡ 托管
        </button>
        <button
          type="button"
          className={`agent-subpill ${agentSubTab === 'sandbox' ? 'active' : ''}`}
          onClick={() => setAgentSubTab('sandbox')}
        >
          🛡 策略沙箱
        </button>
        <button
          type="button"
          className={`agent-subpill ${agentSubTab === 'bench' ? 'active' : ''}`}
          onClick={() => setAgentSubTab('bench')}
        >
          🏆 基准考题
        </button>
        <button
          type="button"
          className={`agent-subpill ${agentSubTab === 'replay' ? 'active' : ''}`}
          onClick={() => setAgentSubTab('replay')}
        >
          🎬 轨迹回放
        </button>
      </div>

      {agentSubTab === 'autopilot' && (
        <>
          <div>
            <div className="strip-label">内置启发式 Autopilot & 时间旅行</div>
            <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginBottom: 8 }}>
              <button
                type="button"
                className="btn btn-primary"
                disabled={liveVm.phase === 'victory' || liveVm.phase === 'defeat'}
                onClick={runSingleHeuristicStep}
              >
                单步推演
              </button>
              <button
                type="button"
                className={`btn ${autoRunning ? 'btn-agent-active' : ''}`}
                onClick={() => {
                  setSandboxAutoRunning(false);
                  setAutoRunning((v) => !v);
                }}
              >
                {autoRunning ? '⏸ 暂停自动爬塔' : '▶ 自动爬塔'}
              </button>
              <select
                className="btn"
                value={autoSpeedMs}
                onChange={(e) => setAutoSpeedMs(Number(e.target.value))}
              >
                <option value={520}>慢速 1x</option>
                <option value={240}>快速 2x</option>
                <option value={80}>极速 4x</option>
              </select>
            </div>

            <div style={{ fontSize: 12.5, padding: '8px 10px', borderRadius: 8, background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text)' }}>
              🤖 决策思考：{lastAgentThought}
            </div>
          </div>

          <div className="strip-section">
            <div className="strip-label">
              确定性快照时间旅行（当前步 {currentStep} / {Math.max(0, history.length - 1)}）
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                className="btn"
                disabled={currentStep <= 0}
                onClick={() => {
                  setAutoRunning(false);
                  setSandboxAutoRunning(false);
                  setReplayFrames(null);
                  engine.forkToStep(currentStep - 1);
                  notify(`已时间回滚至第 ${currentStep - 1} 步快照`);
                }}
              >
                ⏪ 回退一步分叉
              </button>
              <input
                type="range"
                min={0}
                max={Math.max(0, history.length - 1)}
                value={currentStep}
                style={{ flex: 1 }}
                onChange={(e) => {
                  setAutoRunning(false);
                  setSandboxAutoRunning(false);
                  setReplayFrames(null);
                  engine.forkToStep(Number(e.target.value));
                }}
              />
            </div>
          </div>

          <div className="strip-section">
            <div className="strip-label">轨迹摘要 & JSONL 导出</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
              步数：{trajSummary.totalSteps} · 有效率：{(trajSummary.validActionRate * 100).toFixed(0)}% · 精英击杀：{trajSummary.elitesSlain}
              {trajSummary.failureTags.length > 0 && ` · 归因：${trajSummary.failureTags.join(', ')}`}
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn"
                onClick={() =>
                  setExportedJsonl(serializeTrajectoryJsonl(trajectory, engine.getState()))
                }
              >
                导出 .jsonl ({trajectory.length} 帧)
              </button>
              <button
                type="button"
                className="btn"
                disabled={trajectory.length === 0}
                onClick={() => {
                  setAutoRunning(false);
                  setSandboxAutoRunning(false);
                  setReplayFrames([...trajectory]);
                  setReplayIndex(0);
                  setReplayPlaying(false);
                  setAgentSubTab('replay');
                }}
              >
                🎬 送入回放器
              </button>
            </div>
            {exportedJsonl !== null && (
              <textarea
                readOnly
                value={exportedJsonl}
                rows={4}
                style={{ width: '100%', marginTop: 8, background: 'var(--code-bg)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: 6, fontSize: 11, fontFamily: 'var(--font-mono)', padding: 6 }}
              />
            )}
          </div>

          <div className="strip-section">
            <div className="strip-label">浏览器直连 OpenAI 兼容模型（可选）</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <input
                className="btn"
                style={{ textAlign: 'left' }}
                value={llmBaseUrl}
                onChange={(e) => setLlmBaseUrl(e.target.value)}
                placeholder="Base URL (如 https://api.openai.com/v1)"
              />
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  className="btn"
                  style={{ flex: 1, textAlign: 'left' }}
                  value={llmModel}
                  onChange={(e) => setLlmModel(e.target.value)}
                  placeholder="Model"
                />
                <input
                  className="btn"
                  type="password"
                  style={{ flex: 1, textAlign: 'left' }}
                  value={llmApiKey}
                  onChange={(e) => setLlmApiKey(e.target.value)}
                  placeholder="API Key"
                />
              </div>
              <button type="button" className="btn" disabled={llmBusy} onClick={() => void handleLlmStep()}>
                {llmBusy ? '请求模型中…' : '⚡ 调用外部 LLM 执行一步'}
              </button>
            </div>
          </div>

          <div>
            <div className="strip-label">当前热观测（buildHotObservation）</div>
            <pre style={{ margin: 0, padding: 10, borderRadius: 8, background: 'var(--code-bg)', border: '1px solid var(--border)', fontSize: 11, fontFamily: 'var(--font-mono)', overflowX: 'auto', color: 'var(--text)', maxHeight: 220 }}>
              {JSON.stringify(hotObs, null, 2)}
            </pre>
          </div>
        </>
      )}

      {agentSubTab === 'sandbox' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="strip-label">M9 · Web Worker 隔离自定义策略沙箱</div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            <select
              className="btn"
              style={{ flex: 1 }}
              value={selectedTemplateId}
              aria-label="选择策略模板"
              onChange={(e) => {
                const tid = e.target.value;
                setSelectedTemplateId(tid);
                const tpl = POLICY_TEMPLATES.find((p) => p.id === tid);
                if (tpl) setPolicyCode(tpl.code);
              }}
            >
              {POLICY_TEMPLATES.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  模板：{tpl.name}
                </option>
              ))}
            </select>
          </div>

          <textarea
            className="sandbox-editor"
            rows={13}
            value={policyCode}
            onChange={(e) => setPolicyCode(e.target.value)}
            aria-label="自定义策略 JS 代码编辑器"
            spellCheck={false}
          />

          <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary"
              disabled={sandboxBusy}
              onClick={() => void runSingleSandboxStep()}
            >
              {sandboxBusy ? '沙箱执行中…' : '▶ 沙箱单步执行'}
            </button>
            <button
              type="button"
              className={`btn ${sandboxAutoRunning ? 'btn-agent-active' : ''}`}
              onClick={() => {
                setAutoRunning(false);
                setSandboxAutoRunning((v) => !v);
              }}
            >
              {sandboxAutoRunning ? '⏸ 停止沙箱托管' : '🔁 沙箱自动爬塔'}
            </button>
          </div>

          <div style={{ fontSize: 12, padding: '8px 10px', borderRadius: 8, background: 'var(--surface)', border: '1px solid var(--border)', lineHeight: 1.45 }}>
            {sandboxStatus}
          </div>
        </div>
      )}

      {agentSubTab === 'bench' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="strip-label">M10 · 四大确定性基准考题包 (400 分制)</div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            <select
              className="btn"
              value={benchPolicyKind}
              aria-label="被测智能体类型"
              onChange={(e) => setBenchPolicyKind(e.target.value as 'heuristic' | 'sandbox')}
            >
              <option value="heuristic">评测对象：内置启发式战术智能体</option>
              <option value="sandbox">评测对象：当前沙箱自定义脚本</option>
            </select>
            <button
              type="button"
              className="btn btn-primary"
              disabled={benchBusy}
              onClick={() => void handleRunAllBenchmarks()}
            >
              {benchBusy ? '评测运行中…' : '🚀 一键评测全部 4 题'}
            </button>
          </div>

          {benchScorecard && (
            <div style={{ padding: '10px 12px', borderRadius: 10, background: 'var(--code-bg)', border: '1.5px solid var(--gold)', fontSize: 12.5 }}>
              <div style={{ fontWeight: 800, color: 'var(--gold)', marginBottom: 3 }}>
                总成绩：{benchScorecard.totalScore} / {benchScorecard.maxTotalScore} 分（通过 {benchScorecard.passedCount}/{benchScorecard.suiteCount} 题）
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                策略：{benchScorecard.policyLabel}
              </div>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            {BENCHMARK_SUITES.map((suite) => {
              const ep = benchScorecard?.episodes.find((x) => x.suiteId === suite.id);
              return (
                <div
                  key={suite.id}
                  className={`bench-card ${ep ? (ep.passed ? 'passed' : 'failed') : ''}`}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                    <strong style={{ fontSize: 13 }}>{suite.title}</strong>
                    <span style={{ fontSize: 11.5, fontFamily: 'var(--font-mono)', color: ep ? (ep.passed ? 'var(--ok)' : 'var(--danger)') : 'var(--gold)', fontWeight: 800 }}>
                      {ep ? `${ep.passed ? 'PASS' : 'FAIL'} ${ep.score}/100` : suite.difficulty}
                    </span>
                  </div>
                  <div style={{ fontSize: 11.8, color: 'var(--text-muted)', lineHeight: 1.42 }}>
                    {suite.objective}
                  </div>
                  {ep && (
                    <div style={{ fontSize: 11.5, fontWeight: 700, color: ep.passed ? 'var(--ok)' : 'var(--danger)' }}>
                      评测结论：{ep.verdict}（{ep.stepsUsed} 步）
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
                    <button
                      type="button"
                      className="btn"
                      style={{ fontSize: 11.5, padding: '4px 9px' }}
                      onClick={() => handleLoadBenchmarkToBoard(suite.id)}
                    >
                      ⚔ 载入牌桌挑战
                    </button>
                    <button
                      type="button"
                      className="btn"
                      style={{ fontSize: 11.5, padding: '4px 9px' }}
                      disabled={benchBusy}
                      onClick={() => void handleRunSingleBenchAndReplay(suite.id)}
                    >
                      🎬 跑分并看录像
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {agentSubTab === 'replay' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="strip-label">M11 · .jsonl 轨迹倍速回放与帧间差分调试</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn"
              disabled={trajectory.length === 0}
              onClick={() => {
                setAutoRunning(false);
                setSandboxAutoRunning(false);
                setReplayFrames([...trajectory]);
                setReplayIndex(0);
                setReplayPlaying(false);
              }}
            >
              载入当前对局 ({trajectory.length}帧)
            </button>
            <label className="btn" style={{ cursor: 'pointer' }}>
              📂 上传 .jsonl
              <input
                type="file"
                accept=".jsonl,.txt,application/json"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => handleImportJsonlText(String(reader.result ?? ''));
                  reader.readAsText(file);
                  e.target.value = '';
                }}
              />
            </label>
            <button
              type="button"
              className="btn"
              onClick={() => setShowReplayPasteBox((v) => !v)}
            >
              📋 粘贴导入
            </button>
          </div>

          {showReplayPasteBox && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <textarea
                className="sandbox-editor"
                rows={4}
                placeholder="在此粘贴 .jsonl 轨迹内容…"
                value={replayImportText}
                onChange={(e) => setReplayImportText(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => handleImportJsonlText(replayImportText)}
              >
                解析并载入录像
              </button>
            </div>
          )}

          {!replayFrames || replayFrames.length === 0 ? (
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: '12px 0', lineHeight: 1.5 }}>
              尚未载入轨迹帧。你可以先用智能体推进几步后点击「载入当前对局」，或在「🏆 基准考题」中点击任意考题的「🎬 跑分并看录像」。
            </div>
          ) : (
            <>
              <div style={{ display: 'flex', gap: 5, alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setReplayPlaying(false);
                    setReplayIndex(0);
                  }}
                >
                  ⏮
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={replayIndex <= 0}
                  onClick={() => {
                    setReplayPlaying(false);
                    setReplayIndex((i) => Math.max(0, i - 1));
                  }}
                >
                  ◀
                </button>
                <button
                  type="button"
                  className={`btn ${replayPlaying ? 'btn-agent-active' : 'btn-primary'}`}
                  onClick={() => {
                    if (replayIndex >= replayFrames.length - 1) setReplayIndex(0);
                    setReplayPlaying((p) => !p);
                  }}
                >
                  {replayPlaying ? '⏸ 暂停' : '▶ 倍速播放'}
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={replayIndex >= replayFrames.length - 1}
                  onClick={() => {
                    setReplayPlaying(false);
                    setReplayIndex((i) => Math.min(replayFrames.length - 1, i + 1));
                  }}
                >
                  ▶
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setReplayPlaying(false);
                    setReplayIndex(replayFrames.length - 1);
                  }}
                >
                  ⏭
                </button>
                <select
                  className="btn"
                  value={replaySpeedMs}
                  aria-label="回放倍速"
                  onChange={(e) => setReplaySpeedMs(Number(e.target.value))}
                >
                  <option value={900}>0.5x</option>
                  <option value={500}>1x</option>
                  <option value={260}>2x</option>
                  <option value={120}>4x</option>
                  <option value={55}>8x</option>
                </select>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 11.5, fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                  帧 {replayIndex + 1}/{replayFrames.length}
                </span>
                <input
                  type="range"
                  min={0}
                  max={replayFrames.length - 1}
                  value={replayIndex}
                  style={{ flex: 1 }}
                  onChange={(e) => {
                    setReplayPlaying(false);
                    setReplayIndex(Number(e.target.value));
                  }}
                />
              </div>

              {activeReplayFrame && activeReplayDiff && (
                <div style={{ padding: 11, borderRadius: 10, background: 'var(--surface)', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 7 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5 }}>
                    <strong style={{ color: 'var(--accent)' }}>
                      步骤 #{activeReplayFrame.step} · 演员：{activeReplayFrame.actor}
                    </strong>
                    <span style={{ color: activeReplayFrame.ok ? 'var(--ok)' : 'var(--danger)', fontWeight: 800 }}>
                      {activeReplayFrame.ok ? '✓ 合法动作' : `✕ ${activeReplayFrame.error}`}
                    </span>
                  </div>
                  <div style={{ fontSize: 12.2, lineHeight: 1.45 }}>
                    💭 {activeReplayFrame.thought || '（无思考备注）'}
                  </div>
                  <div className="diff-chip-row">
                    {activeReplayDiff.badges.map((b, idx) => (
                      <span key={`diff_${idx}`} className="diff-chip">
                        Δ {b}
                      </span>
                    ))}
                  </div>
                  {activeReplayFrame.command && (
                    <pre style={{ margin: 0, padding: 7, borderRadius: 6, background: 'var(--code-bg)', fontSize: 10.8, fontFamily: 'var(--font-mono)', overflowX: 'auto' }}>
                      {JSON.stringify(activeReplayFrame.command)}
                    </pre>
                  )}
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => {
                        const snap = activeReplayFrame.snapshotAfter;
                        setReplayPlaying(false);
                        setReplayFrames(null);
                        engine.restoreSnapshot(snap, `FORK_REPLAY_STEP_${activeReplayFrame.step}`);
                        notify(`已从回放第 ${activeReplayFrame.step} 帧分叉接管实时牌桌！`);
                      }}
                    >
                      ⚡ 从此帧接管试玩
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        setReplayPlaying(false);
                        setReplayFrames(null);
                      }}
                    >
                      退出回放
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );

  const modalCards =
    pileModal === 'draw' && vm.combat
      ? [...vm.combat.drawPile].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
      : pileModal === 'discard' && vm.combat
        ? vm.combat.discardPile
        : pileModal === 'exhaust' && vm.combat
          ? vm.combat.exhaustPile
          : null;

  const inspectedEnemy =
    inspectedEnemyUid && vm.combat
      ? vm.combat.enemies.find((e) => e.uid === inspectedEnemyUid) ?? null
      : null;

  return (
    <div>
      {/* Sticky Top HUD */}
      <header className="hud-bar">
        <div className="hud-left">
          <div className="brand-title">
            <img
              src={getHeroPortrait(vm.characterId)}
              alt={vm.characterName}
              className="hud-hero-avatar"
            />
            <span>SlayTheWeb · {vm.characterName}</span>
          </div>
          <div className="hud-vitals">
            <span className="vital-pill vital-hp">❤ {vm.hp}/{vm.maxHp}</span>
            <span className="vital-pill vital-gold">🪙 {vm.gold}G</span>
            <span className="vital-pill vital-floor">
              第{vm.act}幕 · {vm.floor}/{vm.maxFloorDisplay}F {vm.currentNodeId ? `· ${ROOM_LABEL[vm.mapNodes.find((n) => n.isCurrent)?.type ?? 'monster']}` : ''}
            </span>
            {vm.ascension > 0 && (
              <span className="vital-pill vital-asc" title={`进阶难度等级 ${vm.ascension}`}>
                🔥 A{vm.ascension}
              </span>
            )}
            <span
              className="keys-pill"
              title="第四幕终焉核心三把钥匙：红宝石（营火回忆）、绿宝石（烈焰精英）、蓝宝石（宝箱舍弃遗物）"
            >
              <span className={`key-gem ruby ${vm.keys.ruby ? 'owned' : ''}`}>红钥</span>
              <span className={`key-gem emerald ${vm.keys.emerald ? 'owned' : ''}`}>绿钥</span>
              <span className={`key-gem sapphire ${vm.keys.sapphire ? 'owned' : ''}`}>蓝钥</span>
            </span>
          </div>
        </div>

        <div className="hud-actions">
          <select
            className="btn"
            value={chosenClass}
            aria-label="选择职业"
            onChange={(e) => {
              const cid = e.target.value as CharacterId;
              setChosenClass(cid);
              startNewSeedRun(seedInput, cid, ascensionInput);
            }}
          >
            {vm.availableCharacters.map((ch) => (
              <option key={ch.id} value={ch.id}>
                {ch.id === 'ironclad' ? '⚔ ' : ch.id === 'silent' ? '🗡 ' : '⚡ '}
                {ch.name}
              </option>
            ))}
          </select>
          <select
            className="btn"
            value={ascensionInput}
            aria-label="进阶难度"
            title="选择进阶难度 (A0-A20)"
            onChange={(e) => {
              const nextAsc = Number(e.target.value);
              setAscensionInput(nextAsc);
              startNewSeedRun(seedInput, chosenClass, nextAsc);
            }}
          >
            {Array.from({ length: 21 }, (_, lv) => (
              <option key={lv} value={lv}>
                A{lv}
              </option>
            ))}
          </select>
          <input
            className="btn"
            style={{ width: 92 }}
            value={seedInput}
            onChange={(e) => setSeedInput(e.target.value)}
            aria-label="随机种子"
            placeholder="输入种子"
          />
          <button type="button" className="btn" onClick={() => startNewSeedRun()}>
            新开一局
          </button>
          <button
            type="button"
            className="btn"
            title="在经典尖塔与原创奇幻世界观【以太裂塔】之间零状态重置热切换"
            onClick={() => handleToggleSkin()}
          >
            🎭 {skinId === 'classic' ? '经典' : '以太裂塔'}
          </button>
          <button
            type="button"
            className={`btn ${autoRunning || sandboxAutoRunning ? 'btn-agent-active' : ''}`}
            onClick={() => {
              setSideTab('agent');
              setSandboxAutoRunning(false);
              setAutoRunning((v) => !v);
            }}
          >
            🤖 {autoRunning || sandboxAutoRunning ? '托管中' : 'Agent 托管'}
          </button>
          <button
            type="button"
            className="btn"
            title="切换高对比度明暗主题"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          >
            {theme === 'dark' ? '☀ 明亮' : '🌙 暗曜'}
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              sfx.muted = !muted;
              setMuted(!muted);
            }}
          >
            {muted ? '♪ 静音' : '♪ 音效'}
          </button>
        </div>
      </header>

      {toast && (
        <div style={{ position: 'fixed', top: 62, right: 18, zIndex: 80, background: 'var(--surface)', border: '1.5px solid var(--danger)', color: 'var(--danger)', padding: '8px 14px', borderRadius: 8, fontSize: 12.5, fontWeight: 700 }}>
          {toast}
        </div>
      )}

      <main className="workbench">
        <section className={`stage-pane ${mobileTab !== 'stage' ? 'mobile-hidden' : ''}`}>
          {isReplaying && activeReplayFrame && (
            <div className="replay-stage-banner">
              <div>
                <strong>🎬 轨迹回放预览中（第 {replayIndex + 1} / {replayFrames?.length} 帧）</strong>
                <span style={{ marginLeft: 10, fontSize: 12.5, color: 'var(--text-muted)' }}>
                  {activeReplayFrame.thought}
                </span>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    const snap = activeReplayFrame.snapshotAfter;
                    setReplayPlaying(false);
                    setReplayFrames(null);
                    engine.restoreSnapshot(snap, `FORK_REPLAY_STEP_${activeReplayFrame.step}`);
                    notify(`已从回放第 ${activeReplayFrame.step} 帧接管实时对局！`);
                  }}
                >
                  ⚡ 从此帧接管试玩
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setReplayPlaying(false);
                    setReplayFrames(null);
                  }}
                >
                  退出回放 ✕
                </button>
              </div>
            </div>
          )}
          {renderMainStage()}
        </section>

        <aside className={`side-pane ${mobileTab === 'stage' ? 'mobile-hidden' : ''}`}>
          <div className="side-tabs mobile-hidden">
            <button
              type="button"
              className={`side-tab ${sideTab === 'status' ? 'active' : ''}`}
              onClick={() => setSideTab('status')}
            >
              战况·遗物 ({vm.relics.length})
            </button>
            <button
              type="button"
              className={`side-tab ${sideTab === 'deck' ? 'active' : ''}`}
              onClick={() => setSideTab('deck')}
            >
              主牌组 ({vm.masterDeck.length})
            </button>
            <button
              type="button"
              className={`side-tab ${sideTab === 'agent' ? 'active' : ''}`}
              onClick={() => setSideTab('agent')}
            >
              🤖 Agent Lab
            </button>
          </div>

          <div className="side-body">
            {(mobileTab === 'status' || (mobileTab === 'stage' && sideTab === 'status')) && renderStatusAndRelics()}
            {(mobileTab === 'deck' || (mobileTab === 'stage' && sideTab === 'deck')) && (
              <div>
                <div className="strip-label">当前完整牌组（共 {vm.masterDeck.length} 张）</div>
                {renderDeckGrid(vm.masterDeck)}
              </div>
            )}
            {(mobileTab === 'agent' || (mobileTab === 'stage' && sideTab === 'agent')) && renderAgentConsole()}
          </div>
        </aside>
      </main>

      <nav className="mobile-bottom-nav">
        <button
          type="button"
          className={`mob-tab ${mobileTab === 'stage' ? 'active' : ''}`}
          onClick={() => setMobileTab('stage')}
        >
          ⚔ 牌桌/地图
        </button>
        <button
          type="button"
          className={`mob-tab ${mobileTab === 'status' ? 'active' : ''}`}
          onClick={() => setMobileTab('status')}
        >
          🏺 遗物/战报
        </button>
        <button
          type="button"
          className={`mob-tab ${mobileTab === 'deck' ? 'active' : ''}`}
          onClick={() => setMobileTab('deck')}
        >
          🃏 牌组 ({vm.masterDeck.length})
        </button>
        <button
          type="button"
          className={`mob-tab ${mobileTab === 'agent' ? 'active' : ''}`}
          onClick={() => setMobileTab('agent')}
        >
          🤖 Agent
        </button>
      </nav>

      {/* Enemy Intent & Move-Pool Inspector Modal */}
      {inspectedEnemy && (
        <div
          style={{ position: 'fixed', inset: 0, zIndex: 75, background: 'rgba(0,0,0,0.74)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
          onClick={() => setInspectedEnemyUid(null)}
        >
          <div
            style={{ background: 'var(--stage-bg)', border: '1.5px solid var(--border)', borderRadius: 12, maxWidth: 560, width: '100%', maxHeight: '84vh', overflowY: 'auto', padding: 18 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <EnemyIllustration
                  defId={inspectedEnemy.defId}
                  tier={inspectedEnemy.tier}
                  isAsleep={inspectedEnemy.statuses.some((s) => s.id === 'asleep')}
                  size={74}
                />
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <strong style={{ fontSize: 17 }}>{inspectedEnemy.name}</strong>
                    <span style={{ fontSize: 11.5, padding: '2px 8px', borderRadius: 999, background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--gold)', fontWeight: 700 }}>
                      {TIER_LABEL[inspectedEnemy.tier]}
                    </span>
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 3, fontFamily: 'var(--font-mono)' }}>
                    生命 {inspectedEnemy.hp}/{inspectedEnemy.maxHp} · 当前格挡 {inspectedEnemy.block}
                  </div>
                </div>
              </div>
              <button type="button" className="btn" onClick={() => setInspectedEnemyUid(null)}>
                关闭 ✕
              </button>
            </div>

            <div style={{ padding: 12, borderRadius: 10, background: 'var(--code-bg)', border: '1.5px solid var(--accent)', marginBottom: 14 }}>
              <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--accent)', marginBottom: 6 }}>
                本回合锁定意图详解
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
                <span className={`intent-cat-pill ${intentCategoryClass(inspectedEnemy.intent)}`}>
                  {inspectedEnemy.intentBadge}
                </span>
                <strong style={{ fontSize: 15 }}>{inspectedEnemy.moveName}</strong>
                {inspectedEnemy.intentDamagePerHit !== null && (
                  <span className="intent-dmg-number">
                    预计伤害 {inspectedEnemy.intentDamagePerHit}
                    {inspectedEnemy.intentHits > 1 ? `×${inspectedEnemy.intentHits}（共 ${inspectedEnemy.intentTotalDamage}）` : ''}
                  </span>
                )}
              </div>
              <div style={{ fontSize: 13.2, fontWeight: 700, color: 'var(--text)', lineHeight: 1.5 }}>
                {inspectedEnemy.intentSummary}
              </div>
              {inspectedEnemy.intentMathDetail && (
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6, fontFamily: 'var(--font-mono)' }}>
                  伤害结算公式：{inspectedEnemy.intentMathDetail}
                </div>
              )}
            </div>

            <div style={{ marginBottom: 14 }}>
              <div className="strip-label">当前挂载状态 ({inspectedEnemy.statuses.length})</div>
              {inspectedEnemy.statuses.length === 0 ? (
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>当前无任何增益或减益状态</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {inspectedEnemy.statuses.map((st) => (
                    <div
                      key={st.id}
                      style={{ padding: '8px 10px', borderRadius: 8, background: 'var(--surface)', border: '1px solid var(--border-subtle)', fontSize: 12.5 }}
                    >
                      <strong style={{ color: st.isDebuff ? 'var(--danger)' : 'var(--ok)' }}>
                        {st.label} ({st.amount})：
                      </strong>
                      <span style={{ color: 'var(--card-text)' }}>{st.description}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <div className="strip-label">该敌人完整招式图鉴 ({inspectedEnemy.movePool.length} 招)</div>
              <div className="move-pool-list">
                {inspectedEnemy.movePool.map((mv) => (
                  <div key={mv.id} className={`move-pool-item ${mv.isCurrent ? 'current' : ''}`}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span className={`intent-cat-pill ${intentCategoryClass(mv.intent)}`}>
                          {mv.intentBadge}
                        </span>
                        <strong style={{ fontSize: 13.5 }}>{mv.name}</strong>
                      </div>
                      {mv.isCurrent && (
                        <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--gold)' }}>
                          ★ 本回合意图
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 12.2, color: 'var(--card-text)', lineHeight: 1.45 }}>
                      {mv.summary}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Draw / Discard / Exhaust Pile Modal */}
      {pileModal && modalCards && (
        <div
          style={{ position: 'fixed', inset: 0, zIndex: 70, background: 'rgba(0,0,0,0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 18 }}
          onClick={() => setPileModal(null)}
        >
          <div
            style={{ background: 'var(--stage-bg)', border: '1.5px solid var(--border)', borderRadius: 12, maxWidth: 820, width: '100%', maxHeight: '82vh', overflowY: 'auto', padding: 18 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <strong>
                {pileModal === 'draw'
                  ? `抽牌堆余牌（共 ${modalCards.length} 张，按名称排序不剧透牌序）`
                  : pileModal === 'discard'
                    ? `弃牌堆（共 ${modalCards.length} 张）`
                    : `消耗堆（共 ${modalCards.length} 张）`}
              </strong>
              <button type="button" className="btn" onClick={() => setPileModal(null)}>
                关闭 ✕
              </button>
            </div>
            {renderDeckGrid(modalCards)}
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
