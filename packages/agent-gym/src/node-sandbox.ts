import vm from 'node:vm';
import type {
  ColdStateSnapshot,
  CustomSandboxExecutor,
  HotObservation,
  PolicyRawOutput,
} from '@slaytheweb/plugin-agent-autopilot';

/**
 * Node V8 VM Isolated Sandbox Executor with synchronous CPU-preemption timeout.
 * Blocks access to process, require, fetch, fs, timers, and host globals, and
 * forcibly aborts infinite loops (e.g., while(true){}) within timeoutMs.
 */
export function createNodeVmExecutor(): CustomSandboxExecutor {
  return async (
    code: string,
    frozenHot: HotObservation,
    frozenCold: ColdStateSnapshot,
    timeoutMs: number
  ): Promise<PolicyRawOutput> => {
    const sandboxGlobals: Record<string, unknown> = {
      __hot__: frozenHot,
      __cold__: frozenCold,
      Math,
      JSON,
      Number,
      String,
      Boolean,
      Array,
      Object,
      window: undefined,
      document: undefined,
      localStorage: undefined,
      fetch: undefined,
      XMLHttpRequest: undefined,
      WebSocket: undefined,
      process: undefined,
      require: undefined,
      Buffer: undefined,
      setTimeout: undefined,
      setInterval: undefined,
    };

    const context = vm.createContext(sandboxGlobals, {
      codeGeneration: { strings: false, wasm: false },
    });

    const scriptSource = `
      "use strict";
      ${code}
      if (typeof decide !== "function") {
        throw new Error("脚本必须定义 function decide(obs, cold)");
      }
      decide(__hot__, __cold__);
    `;

    const script = new vm.Script(scriptSource, { filename: 'custom-policy.sandbox.js' });
    const result = script.runInContext(context, { timeout: timeoutMs }) as PolicyRawOutput;
    if (!result || typeof result !== 'object') {
      throw new Error('decide(obs, cold) 必须返回一个有效的动作对象');
    }
    return JSON.parse(JSON.stringify(result)) as PolicyRawOutput;
  };
}
