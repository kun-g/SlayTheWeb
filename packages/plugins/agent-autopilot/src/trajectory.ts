import type { GameCommand, RunState } from '@slaytheweb/domain';
import type { GameEngine } from '@slaytheweb/application';
import {
  AGENT_COMPACT_TOOLS,
  buildHotObservation,
  invokeAgentTool,
  type AgentSessionMemory,
  type HotObservation,
} from './protocol.js';

export type TrajectoryActor = 'heuristic' | 'sandbox' | 'llm' | 'human';

export interface TrajectoryFrame {
  step: number;
  timestamp: string;
  actor: TrajectoryActor;
  thought: string;
  command?: GameCommand;
  toolName?: string;
  toolArgs?: Record<string, unknown>;
  ok: boolean;
  error?: string;
  hotObservationBefore: HotObservation;
  snapshotAfter: RunState;
}

export interface TrajectorySummary {
  seed: string;
  totalSteps: number;
  validActionRate: number;
  outcome: 'victory' | 'defeat' | 'in_progress';
  trueEndingCleared: boolean;
  floorReached: number;
  finalHp: number;
  maxHp: number;
  deckSize: number;
  elitesSlain: number;
  failureTags: string[];
}

export function summarizeTrajectory(
  frames: readonly TrajectoryFrame[],
  finalState: RunState
): TrajectorySummary {
  const total = frames.length;
  const valid = frames.filter((f) => f.ok).length;
  const failureTags: string[] = [];

  if (finalState.phase === 'defeat') {
    if (finalState.potions.some((p) => p !== null)) {
      failureTags.push('died_with_unused_potion');
    }
    if (finalState.masterDeck.length >= 24) {
      failureTags.push('deck_bloat');
    }
    if (
      finalState.logs.some((l) => l.includes('地精大王 触发【激怒】')) &&
      finalState.combat?.encounterId === 'elite_nob'
    ) {
      failureTags.push('skill_fed_gremlin_nob');
    }
  }
  if (total > 0 && valid / total < 0.85) {
    failureTags.push('invalid_action_spam');
  }

  return {
    seed: finalState.seed,
    totalSteps: total,
    validActionRate: total === 0 ? 1 : Number((valid / total).toFixed(3)),
    outcome:
      finalState.phase === 'victory'
        ? 'victory'
        : finalState.phase === 'defeat'
          ? 'defeat'
          : 'in_progress',
    trueEndingCleared: Boolean(finalState.stats.trueEndingCleared),
    floorReached: finalState.floor,
    finalHp: finalState.hp,
    maxHp: finalState.maxHp,
    deckSize: finalState.masterDeck.length,
    elitesSlain: finalState.stats.elitesSlain,
    failureTags,
  };
}

export function serializeTrajectoryJsonl(
  frames: readonly TrajectoryFrame[],
  finalState: RunState
): string {
  const lines = frames.map((f) => JSON.stringify({ recordType: 'step', ...f }));
  lines.push(
    JSON.stringify({
      recordType: 'summary',
      summary: summarizeTrajectory(frames, finalState),
    })
  );
  return lines.join('\n');
}

export function parseTrajectoryJsonl(jsonlText: string): TrajectoryFrame[] {
  const out: TrajectoryFrame[] = [];
  for (const rawLine of jsonlText.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;
    const obj = JSON.parse(line) as Record<string, unknown>;
    if (obj.recordType === 'step') {
      out.push(obj as unknown as TrajectoryFrame);
    }
  }
  return out;
}

export interface LlmRunnerConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  temperature?: number;
  systemPrompt?: string;
}

export const DEFAULT_AGENT_SYSTEM_PROMPT =
  '你是卡牌构筑肉鸽战术智能体。每一步先阅读热状态（费用、手牌动态伤害/格挡、敌人意图与净受击伤害），优先击杀可斩杀敌人、控制战损、对战地精大王时避免滥用技能牌，并保持牌组精炼（15-20 张高协同卡）。每次调用 1 个工具推进游戏。';

export async function stepWithOpenAiCompatibleLlm(
  engine: GameEngine,
  memory: AgentSessionMemory,
  config: LlmRunnerConfig
): Promise<{
  ok: boolean;
  thought: string;
  toolName?: string;
  toolArgs?: Record<string, unknown>;
  error?: string;
}> {
  const hot = buildHotObservation(engine.getViewModel(), memory.notes);
  const endpoint = config.baseUrl.replace(/\/+$/, '') + '/chat/completions';

  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}),
    },
    body: JSON.stringify({
      model: config.model,
      temperature: config.temperature ?? 0.2,
      messages: [
        { role: 'system', content: config.systemPrompt || DEFAULT_AGENT_SYSTEM_PROMPT },
        {
          role: 'user',
          content: `当前热状态 JSON：\n${JSON.stringify(hot)}`,
        },
      ],
      tools: AGENT_COMPACT_TOOLS,
      tool_choice: 'required',
    }),
  });

  if (!resp.ok) {
    return { ok: false, thought: '', error: `LLM HTTP ${resp.status}` };
  }
  const json = (await resp.json()) as {
    choices?: {
      message?: {
        content?: string;
        tool_calls?: { function?: { name?: string; arguments?: string } }[];
      };
    }[];
  };
  const msg = json.choices?.[0]?.message;
  const tc = msg?.tool_calls?.[0]?.function;
  if (!tc?.name) {
    return { ok: false, thought: msg?.content ?? '', error: 'LLM 未返回任何工具调用' };
  }

  let parsedArgs: Record<string, unknown> = {};
  try {
    parsedArgs = tc.arguments ? (JSON.parse(tc.arguments) as Record<string, unknown>) : {};
  } catch {
    return { ok: false, thought: msg?.content ?? '', error: '工具参数 JSON 解析失败' };
  }

  const execRes = invokeAgentTool(engine, memory, tc.name, parsedArgs);
  return {
    ok: execRes.ok,
    thought: msg?.content || `调用 ${tc.name}(${JSON.stringify(parsedArgs)})`,
    toolName: tc.name,
    toolArgs: parsedArgs,
    error: execRes.error,
  };
}
