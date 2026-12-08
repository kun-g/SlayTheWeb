import http from 'node:http';
import type { CharacterId, GameCommand } from '@slaytheweb/domain';
import type { ThemePackId } from '@slaytheweb/content-classic';
import {
  BENCHMARK_SUITES,
  runAllBenchmarks,
  type BenchmarkId,
} from '@slaytheweb/plugin-agent-autopilot';
import { handleGymMcpRequest, type JsonRpcRequest } from './mcp-handler.js';
import { createNodeVmExecutor } from './node-sandbox.js';
import { GymSessionManager } from './session-manager.js';

async function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw) as Record<string, unknown>;
}

function sendJson(res: http.ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(body);
}

export function createGymHttpServer(manager = new GymSessionManager()): http.Server {
  const vmExecutor = createNodeVmExecutor();

  return http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      });
      res.end();
      return;
    }

    const urlObj = new URL(req.url ?? '/', 'http://127.0.0.1');
    const pathname = urlObj.pathname;

    try {
      // Streamable HTTP MCP Endpoint (JSON-RPC 2.0) — zero-local-dependency connection for Claude Code / Codex / Python MCP agents
      if (req.method === 'POST' && pathname === '/mcp') {
        const rpcBody = (await readJsonBody(req)) as JsonRpcRequest;
        const rpcResp = await handleGymMcpRequest(manager, rpcBody);
        if (rpcResp === null) {
          res.writeHead(202, { 'Access-Control-Allow-Origin': '*' });
          res.end();
        } else {
          sendJson(res, 200, rpcResp);
        }
        return;
      }

      if (req.method === 'GET' && pathname === '/health') {
        sendJson(res, 200, {
          ok: true,
          service: '@slaytheweb/agent-gym',
          mcpEndpoint: '/mcp',
          activeSessions: manager.listSessions().length,
          benchmarkSuites: BENCHMARK_SUITES.length,
        });
        return;
      }

      if (req.method === 'GET' && pathname === '/benchmarks') {
        sendJson(res, 200, {
          ok: true,
          suites: BENCHMARK_SUITES.map((s) => ({
            id: s.id,
            title: s.title,
            category: s.category,
            difficulty: s.difficulty,
            maxSteps: s.maxSteps,
            objective: s.objective,
          })),
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/benchmarks/run') {
        const body = await readJsonBody(req);
        const policyType = body.policy === 'sandbox_script' ? 'sandbox_script' : 'heuristic';
        const suiteIds = Array.isArray(body.suiteIds)
          ? (body.suiteIds as BenchmarkId[])
          : undefined;
        const scorecard = await runAllBenchmarks(
          manager.getCatalog(),
          policyType === 'sandbox_script'
            ? {
                kind: 'sandbox_script',
                code: String(body.code ?? ''),
                options: {
                  timeoutMs: typeof body.timeoutMs === 'number' ? body.timeoutMs : 250,
                  executor: vmExecutor,
                },
              }
            : { kind: 'heuristic' },
          suiteIds
        );
        sendJson(res, 200, {
          ok: true,
          scorecard: {
            ...scorecard,
            episodes: scorecard.episodes.map((ep) => ({
              suiteId: ep.suiteId,
              title: ep.title,
              category: ep.category,
              passed: ep.passed,
              score: ep.score,
              maxScore: ep.maxScore,
              verdict: ep.verdict,
              stepsUsed: ep.stepsUsed,
              validActionRate: ep.validActionRate,
              metrics: ep.metrics,
              jsonl: body.includeJsonl === true ? ep.jsonl : undefined,
            })),
          },
        });
        return;
      }

      if (req.method === 'GET' && pathname === '/sessions') {
        sendJson(res, 200, { ok: true, sessions: manager.listSessions() });
        return;
      }

      if (req.method === 'POST' && pathname === '/sessions') {
        const body = await readJsonBody(req);
        const created = manager.createSession({
          seed: typeof body.seed === 'string' ? body.seed : undefined,
          characterId: typeof body.characterId === 'string' ? (body.characterId as CharacterId) : undefined,
          ascension: typeof body.ascension === 'number' ? body.ascension : undefined,
          themeId: typeof body.themeId === 'string' ? (body.themeId as ThemePackId) : undefined,
          benchmarkId: typeof body.benchmarkId === 'string' ? (body.benchmarkId as BenchmarkId) : undefined,
        });
        sendJson(res, 201, { ok: true, ...created });
        return;
      }

      const sessionMatch = /^\/sessions\/([^/]+)(?:\/(.*))?$/.exec(pathname);
      if (sessionMatch) {
        const sessionId = decodeURIComponent(sessionMatch[1]!);
        const subRoute = sessionMatch[2] ?? '';

        if (req.method === 'GET' && subRoute === '') {
          sendJson(res, 200, { ok: true, ...manager.getObservation(sessionId) });
          return;
        }

        if (req.method === 'GET' && subRoute === 'cold') {
          const scope = urlObj.searchParams.get('scope') ?? 'deck';
          const cold = manager.queryCold(sessionId, scope);
          sendJson(res, cold.ok ? 200 : 400, cold);
          return;
        }

        if (req.method === 'POST' && subRoute === 'step') {
          const body = await readJsonBody(req);
          if (body.policy === 'heuristic') {
            const out = await manager.stepPolicy(sessionId, { kind: 'heuristic' });
            sendJson(res, 200, out);
            return;
          }
          if (body.policy === 'sandbox_script') {
            const out = await manager.stepPolicy(sessionId, {
              kind: 'sandbox_script',
              code: String(body.code ?? ''),
              timeoutMs: typeof body.timeoutMs === 'number' ? body.timeoutMs : 250,
            });
            sendJson(res, 200, out);
            return;
          }
          if (typeof body.toolName === 'string') {
            const out = manager.stepTool(
              sessionId,
              body.toolName,
              (body.toolArgs as Record<string, unknown>) ?? {},
              typeof body.thought === 'string' ? body.thought : undefined
            );
            sendJson(res, 200, out);
            return;
          }
          if (body.command && typeof body.command === 'object') {
            const out = manager.stepCommand(
              sessionId,
              body.command as GameCommand,
              typeof body.thought === 'string' ? body.thought : undefined
            );
            sendJson(res, 200, out);
            return;
          }
          sendJson(res, 400, { ok: false, error: 'Missing command, toolName, or policy in step payload' });
          return;
        }

        if (req.method === 'POST' && subRoute === 'fork') {
          const body = await readJsonBody(req);
          const forked = manager.forkSession(
            sessionId,
            typeof body.frameIndex === 'number' ? body.frameIndex : undefined
          );
          sendJson(res, 201, { ok: true, ...forked });
          return;
        }

        if (req.method === 'GET' && subRoute === 'trajectory.jsonl') {
          const jsonl = manager.exportJsonl(sessionId);
          res.writeHead(200, {
            'Content-Type': 'application/x-ndjson; charset=utf-8',
            'Access-Control-Allow-Origin': '*',
          });
          res.end(jsonl);
          return;
        }

        if (req.method === 'DELETE' && subRoute === '') {
          const deleted = manager.deleteSession(sessionId);
          sendJson(res, deleted ? 200 : 404, { ok: deleted });
          return;
        }
      }

      sendJson(res, 404, { ok: false, error: `Route not found: ${req.method} ${pathname}` });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const status = message.startsWith('Session not found') ? 404 : 400;
      sendJson(res, status, { ok: false, error: message });
    }
  });
}
