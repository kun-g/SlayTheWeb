import type { CharacterId, GameCommand } from '@slaytheweb/domain';
import type { ThemePackId } from '@slaytheweb/content-classic';
import { BENCHMARK_SUITES, type BenchmarkId } from '@slaytheweb/plugin-agent-autopilot';
import type { GymSessionManager } from './session-manager.js';

export interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string };
}

export const GYM_MCP_TOOLS = [
  {
    name: 'gym_list_benchmarks',
    description: 'List the 4 deterministic SlayTheWeb tactical & strategic benchmark suites.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'gym_create_session',
    description: 'Create an isolated headless game session (standard seeded run or deterministic benchmark).',
    inputSchema: {
      type: 'object',
      properties: {
        seed: { type: 'string', description: 'Deterministic RNG seed string.' },
        characterId: { type: 'string', enum: ['ironclad', 'silent', 'defect'] },
        ascension: { type: 'number', description: 'Ascension difficulty level 0..20.' },
        themeId: { type: 'string', enum: ['classic', 'aetherfall'] },
        benchmarkId: {
          type: 'string',
          enum: [
            'bench_lethal_puzzle',
            'bench_deck_thinning',
            'bench_orb_poison_scaling',
            'bench_act4_heart_survival',
          ],
        },
      },
    },
  },
  {
    name: 'gym_get_observation',
    description: 'Fetch the current HotObservation, step counter, outcome, and trajectory summary for a session.',
    inputSchema: {
      type: 'object',
      properties: {
        sessionId: { type: 'string' },
      },
      required: ['sessionId'],
    },
  },
  {
    name: 'gym_query_cold_state',
    description: 'Read-only cold inspection of deck, piles, map graph, relics/potions, or enemy move pools.',
    inputSchema: {
      type: 'object',
      properties: {
        sessionId: { type: 'string' },
        scope: {
          type: 'string',
          enum: ['deck', 'piles', 'map', 'relics_potions', 'enemy_moves'],
        },
      },
      required: ['sessionId', 'scope'],
    },
  },
  {
    name: 'gym_step',
    description: 'Advance a session by executing a compact tool call (act_combat / act_room), raw GameCommand, or built-in heuristic.',
    inputSchema: {
      type: 'object',
      properties: {
        sessionId: { type: 'string' },
        toolName: { type: 'string', enum: ['act_combat', 'act_room', 'update_notes'] },
        toolArgs: { type: 'object' },
        command: { type: 'object' },
        policy: { type: 'string', enum: ['heuristic', 'sandbox_script'] },
        code: { type: 'string' },
        thought: { type: 'string' },
      },
      required: ['sessionId'],
    },
  },
  {
    name: 'gym_fork_session',
    description: 'Clone an existing session at its current state (or historical frameIndex) into an independent forkedSessionId for MCTS / tree-search rollouts.',
    inputSchema: {
      type: 'object',
      properties: {
        sessionId: { type: 'string' },
        frameIndex: { type: 'number', description: 'Optional 0-based historical frame index; omit to fork current head state.' },
      },
      required: ['sessionId'],
    },
  },
  {
    name: 'gym_delete_session',
    description: 'Delete a session (e.g. clean up temporary MCTS rollout fork branches).',
    inputSchema: {
      type: 'object',
      properties: {
        sessionId: { type: 'string' },
      },
      required: ['sessionId'],
    },
  },
] as const;

export async function handleGymMcpRequest(
  manager: GymSessionManager,
  rpc: JsonRpcRequest
): Promise<JsonRpcResponse | null> {
  const id = rpc.id ?? null;
  const method = rpc.method ?? '';
  const params = rpc.params ?? {};

  // JSON-RPC notifications (no id) such as notifications/initialized expect no response body or 202
  if (rpc.id === undefined && method.startsWith('notifications/')) {
    return null;
  }

  try {
    if (method === 'initialize') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: {
            name: 'slaytheweb-agent-gym',
            version: '1.0.0',
          },
        },
      };
    }

    if (method === 'ping') {
      return { jsonrpc: '2.0', id, result: {} };
    }

    if (method === 'tools/list') {
      return {
        jsonrpc: '2.0',
        id,
        result: { tools: GYM_MCP_TOOLS },
      };
    }

    if (method === 'tools/call') {
      const name = String(params.name ?? '');
      const args = (params.arguments as Record<string, unknown> | undefined) ?? {};
      let payload: unknown;
      let isError = false;

      switch (name) {
        case 'gym_list_benchmarks':
          payload = BENCHMARK_SUITES.map((s) => ({
            id: s.id,
            title: s.title,
            category: s.category,
            difficulty: s.difficulty,
            maxSteps: s.maxSteps,
            objective: s.objective,
          }));
          break;

        case 'gym_create_session':
          payload = manager.createSession({
            seed: typeof args.seed === 'string' ? args.seed : undefined,
            characterId: typeof args.characterId === 'string' ? (args.characterId as CharacterId) : undefined,
            ascension: typeof args.ascension === 'number' ? args.ascension : undefined,
            themeId: typeof args.themeId === 'string' ? (args.themeId as ThemePackId) : undefined,
            benchmarkId: typeof args.benchmarkId === 'string' ? (args.benchmarkId as BenchmarkId) : undefined,
          });
          break;

        case 'gym_get_observation':
          payload = manager.getObservation(String(args.sessionId ?? ''));
          break;

        case 'gym_query_cold_state': {
          const res = manager.queryCold(String(args.sessionId ?? ''), String(args.scope ?? 'deck'));
          payload = res;
          isError = !res.ok;
          break;
        }

        case 'gym_step': {
          const sid = String(args.sessionId ?? '');
          if (args.policy === 'heuristic') {
            const out = await manager.stepPolicy(sid, { kind: 'heuristic' });
            payload = out;
            isError = !out.ok;
          } else if (args.policy === 'sandbox_script') {
            const out = await manager.stepPolicy(sid, {
              kind: 'sandbox_script',
              code: String(args.code ?? ''),
            });
            payload = out;
            isError = !out.ok;
          } else if (typeof args.toolName === 'string') {
            const out = manager.stepTool(
              sid,
              args.toolName,
              (args.toolArgs as Record<string, unknown>) ?? {},
              typeof args.thought === 'string' ? args.thought : undefined
            );
            payload = out;
            isError = !out.ok;
          } else if (args.command && typeof args.command === 'object') {
            const out = manager.stepCommand(
              sid,
              args.command as GameCommand,
              typeof args.thought === 'string' ? args.thought : undefined
            );
            payload = out;
            isError = !out.ok;
          } else {
            throw new Error('gym_step requires toolName, command, or policy');
          }
          break;
        }

        case 'gym_fork_session':
          payload = manager.forkSession(
            String(args.sessionId ?? ''),
            typeof args.frameIndex === 'number' ? args.frameIndex : undefined
          );
          break;

        case 'gym_delete_session':
          payload = { deleted: manager.deleteSession(String(args.sessionId ?? '')) };
          break;

        default:
          return {
            jsonrpc: '2.0',
            id,
            error: { code: -32601, message: `Unknown MCP tool: ${name}` },
          };
      }

      return {
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(payload) }],
          structuredContent: payload,
          isError,
        },
      };
    }

    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    };
  } catch (err) {
    return {
      jsonrpc: '2.0',
      id,
      error: {
        code: -32000,
        message: err instanceof Error ? err.message : String(err),
      },
    };
  }
}
