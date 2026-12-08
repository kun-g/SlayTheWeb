import type { GameCommand } from '@slaytheweb/domain';
import type { GameEngine } from '@slaytheweb/application';
import {
  buildHotObservation,
  invokeAgentTool,
  type AgentSessionMemory,
  type HotObservation,
} from './protocol.js';

export interface ColdStateSnapshot {
  deck: unknown;
  piles: unknown;
  map: unknown;
  relics_potions: unknown;
  enemy_moves: unknown;
}

export interface PolicyRawOutput {
  thought?: string;
  command?: GameCommand;
  tool?: 'act_combat' | 'act_room' | 'update_notes';
  args?: Record<string, unknown>;
}

export interface PolicyExecutionResult {
  ok: boolean;
  thought: string;
  command?: GameCommand;
  isReadOnly?: boolean;
  error?: string;
  durationMs: number;
}

export type CustomSandboxExecutor = (
  code: string,
  frozenHot: HotObservation,
  frozenCold: ColdStateSnapshot,
  timeoutMs: number
) => Promise<PolicyRawOutput>;

export interface PolicySandboxOptions {
  timeoutMs?: number;
  executor?: CustomSandboxExecutor;
}

const ALLOWED_COMMAND_TYPES = new Set<string>([
  'CHOOSE_NEOW',
  'TRAVEL_TO_NODE',
  'PLAY_CARD',
  'SUBMIT_CHOICE',
  'USE_POTION',
  'DISCARD_POTION',
  'END_TURN',
  'CLAIM_REWARD',
  'PROCEED_FROM_REWARDS',
  'CHOOSE_BOSS_RELIC',
  'REST_HEAL',
  'REST_RECALL',
  'REST_OPEN_SMITH',
  'REST_UPGRADE_CARD',
  'SHOP_BUY_CARD',
  'SHOP_BUY_RELIC',
  'SHOP_BUY_POTION',
  'SHOP_OPEN_PURGE',
  'SHOP_PURGE_CARD',
  'SHOP_CANCEL_PURGE',
  'LEAVE_ROOM',
  'CHOOSE_EVENT_OPTION',
  'EVENT_SELECT_DECK_CARD',
]);

const FORBIDDEN_PATTERNS: { pattern: RegExp; reason: string }[] = [
  { pattern: /\bconstructor\b/, reason: '禁止访问原型链 constructor 逃逸沙箱' },
  { pattern: /\b__proto__\b/, reason: '禁止访问 __proto__' },
  { pattern: /\bprototype\b/, reason: '禁止篡改 prototype' },
  { pattern: /\bimportScripts\b/, reason: '禁止在策略沙箱内加载外部脚本 (importScripts)' },
  { pattern: /\bimport\s*\(/, reason: '禁止动态 import() 逃逸' },
];

export function deepFreezeClone<T>(value: T): T {
  const cloned = structuredClone(value);
  const freezeRec = (obj: unknown): void => {
    if (!obj || typeof obj !== 'object') return;
    Object.freeze(obj);
    for (const key of Object.keys(obj as Record<string, unknown>)) {
      freezeRec((obj as Record<string, unknown>)[key]);
    }
  };
  freezeRec(cloned);
  return cloned;
}

export function validatePolicySourceStatic(code: string): string | null {
  if (!code || !code.trim()) {
    return '自定义策略代码不能为空';
  }
  if (code.length > 24_000) {
    return '自定义策略代码长度超过 24KB 安全上限';
  }
  for (const rule of FORBIDDEN_PATTERNS) {
    if (rule.pattern.test(code)) {
      return `策略静态安全拦截：${rule.reason}`;
    }
  }
  return null;
}

export function collectColdSnapshot(engine: GameEngine, memory: AgentSessionMemory): ColdStateSnapshot {
  const pull = (scope: string) => {
    const res = invokeAgentTool(engine, memory, 'query_cold_state', { scope });
    return res.ok ? res.data : null;
  };
  return {
    deck: pull('deck'),
    piles: pull('piles'),
    map: pull('map'),
    relics_potions: pull('relics_potions'),
    enemy_moves: pull('enemy_moves'),
  };
}

function runInBrowserWebWorker(
  code: string,
  frozenHot: HotObservation,
  frozenCold: ColdStateSnapshot,
  timeoutMs: number
): Promise<PolicyRawOutput> {
  return new Promise((resolve, reject) => {
    const workerSource = `
      'use strict';
      const blocked = () => { throw new Error('沙箱安全拦截：禁止访问网络或宿主存储 API'); };
      try { self.fetch = blocked; } catch (_) {}
      try { self.XMLHttpRequest = blocked; } catch (_) {}
      try { self.WebSocket = blocked; } catch (_) {}
      try { self.EventSource = blocked; } catch (_) {}

      const deepFreeze = (obj) => {
        if (!obj || typeof obj !== 'object') return obj;
        Object.freeze(obj);
        for (const k of Object.keys(obj)) deepFreeze(obj[k]);
        return obj;
      };

      self.onmessage = (ev) => {
        try {
          const { code, hot, cold } = ev.data;
          deepFreeze(hot);
          deepFreeze(cold);
          const factory = new Function(
            'window', 'document', 'localStorage', 'sessionStorage', 'indexedDB',
            'fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'globalThis', 'self',
            '"use strict";\\n' + code + '\\nif (typeof decide !== "function") { throw new Error("脚本必须定义 function decide(obs, cold)"); }\\nreturn decide;'
          );
          const decideFn = factory(
            undefined, undefined, undefined, undefined, undefined,
            undefined, undefined, undefined, undefined, undefined, undefined
          );
          const result = decideFn(hot, cold);
          self.postMessage({ ok: true, result });
        } catch (err) {
          self.postMessage({ ok: false, error: err && err.message ? err.message : String(err) });
        }
      };
    `;

    const blob = new Blob([workerSource], { type: 'text/javascript' });
    const url = URL.createObjectURL(blob);
    let worker: Worker | null = null;
    let settled = false;

    const cleanup = () => {
      if (worker) {
        worker.terminate();
        worker = null;
      }
      URL.revokeObjectURL(url);
    };

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error(`策略执行超时（超过 ${timeoutMs}ms，已强制终止隔离 Worker）`));
    }, timeoutMs);

    try {
      worker = new Worker(url);
      worker.onmessage = (ev: MessageEvent<{ ok: boolean; result?: PolicyRawOutput; error?: string }>) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        cleanup();
        if (ev.data?.ok) {
          resolve((ev.data.result ?? {}) as PolicyRawOutput);
        } else {
          reject(new Error(ev.data?.error ?? '沙箱策略运行异常'));
        }
      };
      worker.onerror = (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        cleanup();
        reject(new Error(err.message || 'Worker 执行崩溃'));
      };
      worker.postMessage({ code, hot: frozenHot, cold: frozenCold });
    } catch (err) {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        cleanup();
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    }
  });
}

function runInShadowedIsolateSync(
  code: string,
  frozenHot: HotObservation,
  frozenCold: ColdStateSnapshot
): PolicyRawOutput {
  const factory = new Function(
    'window',
    'document',
    'localStorage',
    'sessionStorage',
    'indexedDB',
    'fetch',
    'XMLHttpRequest',
    'WebSocket',
    'EventSource',
    'process',
    'require',
    'globalThis',
    'self',
    `"use strict";\n${code}\nif (typeof decide !== "function") { throw new Error("脚本必须定义 function decide(obs, cold)"); }\nreturn decide;`
  );
  const decideFn = factory(
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined
  ) as (obs: HotObservation, cold: ColdStateSnapshot) => PolicyRawOutput;

  const out = decideFn(frozenHot, frozenCold);
  if (!out || typeof out !== 'object') {
    throw new Error('decide(obs, cold) 必须返回一个包含 command 或 tool 的动作对象');
  }
  return out;
}

export async function stepWithSandboxedPolicy(
  engine: GameEngine,
  memory: AgentSessionMemory,
  policyCode: string,
  options: PolicySandboxOptions = {}
): Promise<PolicyExecutionResult> {
  const t0 = Date.now();
  const staticErr = validatePolicySourceStatic(policyCode);
  if (staticErr) {
    return { ok: false, thought: '', error: staticErr, durationMs: Date.now() - t0 };
  }

  const timeoutMs = options.timeoutMs ?? 350;
  const frozenHot = deepFreezeClone(buildHotObservation(engine.getViewModel(), memory.notes));
  const frozenCold = deepFreezeClone(collectColdSnapshot(engine, memory));

  let raw: PolicyRawOutput;
  try {
    if (options.executor) {
      raw = await options.executor(policyCode, frozenHot, frozenCold, timeoutMs);
    } else if (typeof Worker !== 'undefined' && typeof Blob !== 'undefined' && typeof URL?.createObjectURL === 'function') {
      raw = await runInBrowserWebWorker(policyCode, frozenHot, frozenCold, timeoutMs);
    } else {
      raw = runInShadowedIsolateSync(policyCode, frozenHot, frozenCold);
    }
  } catch (err) {
    return {
      ok: false,
      thought: '',
      error: err instanceof Error ? err.message : String(err),
      durationMs: Date.now() - t0,
    };
  }

  if (!raw || typeof raw !== 'object') {
    return {
      ok: false,
      thought: '',
      error: '策略返回值无效：必须返回对象 { command, thought } 或 { tool, args, thought }',
      durationMs: Date.now() - t0,
    };
  }

  const thought = typeof raw.thought === 'string' && raw.thought.trim() ? raw.thought.trim() : '自定义沙箱策略执行动作';

  if (raw.tool) {
    const toolRes = invokeAgentTool(engine, memory, raw.tool, raw.args ?? {});
    if (!toolRes.ok) {
      return {
        ok: false,
        thought,
        error: toolRes.error ?? '工具参数校验未通过',
        durationMs: Date.now() - t0,
      };
    }
    if (toolRes.isReadOnly) {
      return {
        ok: true,
        thought,
        isReadOnly: true,
        durationMs: Date.now() - t0,
      };
    }
    if (toolRes.command) {
      return {
        ok: toolRes.ok,
        thought,
        command: toolRes.command,
        error: toolRes.error,
        durationMs: Date.now() - t0,
      };
    }
  }

  if (raw.command && typeof raw.command.type === 'string') {
    if (!ALLOWED_COMMAND_TYPES.has(raw.command.type)) {
      return {
        ok: false,
        thought,
        error: `不允许的命令类型：${raw.command.type}`,
        durationMs: Date.now() - t0,
      };
    }
    const disp = engine.dispatch(raw.command, `SANDBOX:${raw.command.type}`);
    return {
      ok: disp.ok,
      thought,
      command: raw.command,
      error: disp.error,
      durationMs: Date.now() - t0,
    };
  }

  return {
    ok: false,
    thought,
    error: '策略未输出合法的 command 或 tool 字段',
    durationMs: Date.now() - t0,
  };
}

export interface PolicyTemplateDef {
  id: string;
  name: string;
  description: string;
  code: string;
}

export const POLICY_TEMPLATES: readonly PolicyTemplateDef[] = [
  {
    id: 'aggro_lethal',
    name: '激进斩杀策略 (Aggro Lethal)',
    description: '优先斩杀残血目标、挂易伤与打高伤攻击，仅在面临致死伤害时补防。',
    code: `// 自定义沙箱策略模板：decide(obs, cold)
// obs 为冻结的当前热观测，cold 为只读冷数据（deck / piles / map / enemy_moves）
function decide(obs, cold) {
  if (obs.phase === 'neow') {
    return { tool: 'act_room', args: { action: 'choose_neow', id: obs.roomOptions.neowOptions[0].id }, thought: '开局领取涅奥祝福' };
  }
  if (obs.phase === 'map') {
    const nodes = obs.roomOptions.reachableNodes;
    const pick = nodes.find((n) => n.type === 'elite' || n.type === 'monster') || nodes[0];
    return { tool: 'act_room', args: { action: 'travel_node', id: pick.nodeId }, thought: '激进推进战斗节点 ' + pick.nodeId };
  }
  if (obs.phase === 'combat' && obs.combat) {
    const c = obs.combat;
    if (c.pendingChoice) {
      const picks = c.pendingChoice.candidates.slice(0, c.pendingChoice.count).map((x) => x.uid);
      return { tool: 'act_combat', args: { action: 'submit_choice', selectedUids: picks }, thought: '提交挂起卡牌选择' };
    }
    const target = c.enemies[0];
    const playable = c.hand.filter((h) => h.playable);
    const lethal = playable.find((h) => h.lethalOnSingleTarget);
    if (lethal && target) {
      return { tool: 'act_combat', args: { action: 'play_card', cardUid: lethal.uid, targetEnemyUid: target.uid }, thought: '直接斩杀 ' + target.name };
    }
    const atk = playable.find((h) => h.type === 'attack' || h.type === 'power') || playable[0];
    if (atk && target) {
      return { tool: 'act_combat', args: { action: 'play_card', cardUid: atk.uid, targetEnemyUid: target.uid }, thought: '全力进攻打出 ' + atk.name };
    }
    return { tool: 'act_combat', args: { action: 'end_turn' }, thought: '费用耗尽，结束回合' };
  }
  if (obs.phase === 'reward') {
    const rw = obs.roomOptions.unclaimedRewards[0];
    if (rw && rw.kind !== 'cards') {
      return { tool: 'act_room', args: { action: 'claim_reward', id: rw.rewardId }, thought: '拾取战利品 ' + rw.label };
    }
    if (rw && rw.kind === 'cards' && rw.cards && rw.cards[0]) {
      return { tool: 'act_room', args: { action: 'claim_reward', id: rw.rewardId, chosenCardId: rw.cards[0].cardId }, thought: '抓取新卡 ' + rw.cards[0].name };
    }
    return { tool: 'act_room', args: { action: 'proceed_rewards' }, thought: '继续前进' };
  }
  if (obs.phase === 'rest') {
    const upg = obs.roomOptions.upgradeableCards[0];
    if (upg && parseInt(String(obs.hp), 10) > 40) {
      return { tool: 'act_room', args: { action: 'rest_upgrade', id: upg.deckCardUid }, thought: '营火优先锻造 ' + upg.name };
    }
    return { tool: 'act_room', args: { action: 'rest_heal' }, thought: '营火回血续航' };
  }
  if (obs.phase === 'boss_relic') {
    const rel = obs.roomOptions.bossRelicChoices[0];
    return { tool: 'act_room', args: { action: 'choose_boss_relic', id: rel ? rel.id : undefined }, thought: '选取首领遗物' };
  }
  if (obs.phase === 'event') {
    if (obs.roomOptions.pendingDeckAction) {
      return { tool: 'act_room', args: { action: 'event_deck_card', id: cold.deck[0].uid }, thought: '选择牌组卡牌' };
    }
    if (obs.roomOptions.resolved) {
      return { tool: 'act_room', args: { action: 'leave_room' }, thought: '离开奇遇' };
    }
    const opt = obs.roomOptions.options.find((o) => o.enabled);
    return { tool: 'act_room', args: { action: 'event_option', id: opt.id }, thought: '选择事件分支 ' + opt.label };
  }
  return { tool: 'act_room', args: { action: 'leave_room' }, thought: '离开当前房间' };
}`,
  },
  {
    id: 'turtle_fortress',
    name: '稳健龟甲策略 (Turtle Fortress)',
    description: '当预计净受击 > 0 时优先叠满格挡与能力牌，零战损后再倾泻剩余费用进攻。',
    code: `function decide(obs, cold) {
  if (obs.phase === 'combat' && obs.combat) {
    const c = obs.combat;
    if (c.pendingChoice) {
      const picks = c.pendingChoice.candidates.slice(0, c.pendingChoice.count).map((x) => x.uid);
      return { tool: 'act_combat', args: { action: 'submit_choice', selectedUids: picks }, thought: '完成手牌选择' };
    }
    const target = c.enemies[0];
    const playable = c.hand.filter((h) => h.playable);
    if (c.incomingNetHpLoss > 0) {
      const blockCard = playable.find((h) => h.type === 'skill' && h.text.includes('格挡'));
      if (blockCard) {
        return { tool: 'act_combat', args: { action: 'play_card', cardUid: blockCard.uid, targetEnemyUid: target ? target.uid : undefined }, thought: '优先叠甲化解 ' + c.incomingNetHpLoss + ' 点穿透伤害' };
      }
    }
    const nextCard = playable.find((h) => h.type === 'power' || h.type === 'attack') || playable[0];
    if (nextCard && target) {
      return { tool: 'act_combat', args: { action: 'play_card', cardUid: nextCard.uid, targetEnemyUid: target.uid }, thought: '安全态势下打出 ' + nextCard.name };
    }
    return { tool: 'act_combat', args: { action: 'end_turn' }, thought: '回合结束' };
  }
  if (obs.phase === 'rest') {
    return { tool: 'act_room', args: { action: 'rest_heal' }, thought: '稳健回血' };
  }
  if (obs.phase === 'map') {
    const nodes = obs.roomOptions.reachableNodes;
    const safe = nodes.find((n) => n.type === 'rest' || n.type === 'shop' || n.type === 'event') || nodes[0];
    return { tool: 'act_room', args: { action: 'travel_node', id: safe.nodeId }, thought: '稳健路线前往 ' + safe.nodeId };
  }
  if (obs.phase === 'neow') {
    return { tool: 'act_room', args: { action: 'choose_neow', id: obs.roomOptions.neowOptions[0].id }, thought: '领取开局祝福' };
  }
  if (obs.phase === 'reward') {
    const rw = obs.roomOptions.unclaimedRewards[0];
    if (rw && rw.kind !== 'cards') {
      return { tool: 'act_room', args: { action: 'claim_reward', id: rw.rewardId }, thought: '拾取奖励' };
    }
    return { tool: 'act_room', args: { action: 'proceed_rewards' }, thought: '离开奖励页' };
  }
  return { tool: 'act_room', args: { action: 'leave_room' }, thought: '继续推进' };
}`,
  },
];
