# SlayTheWeb v1.0.1 · 尖塔战术牌桌 & Agent Lab 研究演练场 (M1–M12 + MCP/MCTS SDK & CI)

> **在线游玩（GitHub Pages）**：https://kun-g.github.io/SlayTheWeb/

参考 [`Difio3333/slaythetext`](https://github.com/Difio3333/slaythetext) 白盒回合机制时序，采用与 `KuBiTionAdvanture` 一致的 **TypeScript Clean Architecture Monorepo** 净室重构而成的网页版卡牌构筑肉鸽与 Agent 评测演练场。

## 架构包拓扑与稳定依赖梯度（`npm run dep-check` 实测）

- `@slaytheweb/domain`（`Ca=5, Ce=0, I=0.00`）：零外部依赖、零 `Math.random()`、非阻塞 `PendingChoice` 有限状态机、声明式 `EffectAtom` DSL、四幕地图拓扑与 `A0–A20` 进阶规则内核。
- `@slaytheweb/application`（`Ca=3, Ce=1, I=0.25`）：确定性快照时间旅行引擎 `GameEngine`、语义意图与完整招式池投影 `GameViewModel`。
- `@slaytheweb/content-classic`（`Ca=2, Ce=1, I=0.33`）：**206 张卡牌变体、38 件遗物、13 种药水、39 种敌人、36 组遭遇、10 个奇遇事件**，以及 `经典尖塔 / 以太裂塔（Aetherfall）` 可插拔世界观皮肤包。
- `@slaytheweb/plugin-agent-autopilot`（`Ca=2, Ce=2, I=0.50`）：单回合多卡斩杀前瞻启发式智能体、Web Worker 隔离自定义策略沙箱、4 大确定性基准考题包（400 分制）、`.jsonl` 轨迹倍速回放与帧间状态差分器。
- `@slaytheweb/agent-gym`（`Ca=0, Ce=4, I=1.00`）：基于 Node `vm` 抢占式沙箱与 `node:http` 的无头多会话并发评测服务，内置 **原生 Streamable HTTP MCP 端点（`POST /mcp` JSON-RPC 2.0）** 与 REST API，支持 MCTS 会话分叉（`gym_fork_session` / `/sessions/:id/fork`）与分支自动回收。
- `@slaytheweb/web`（`Ca=0, Ce=4, I=1.00`）：双端自适应 WCAG 高对比度网页战术牌桌（桌面左牌桌+右粘性控制台 / `<=500px` 移动四栏切换，支持 `☀ 明亮 / 🌙 暗曜` 主题、敌人 `ⓘ 招式` 详情弹窗与内置四合一 `🤖 Agent Lab`）。

## 快速开始、MCP 直连与 Python MCTS 树搜索客户端

```bash
npm install
npm run check       # 依赖方向门禁 (I=0.00) + Zod 内容完整性 + strict tsc + 18/18 E2E 验收 + Vite 构建
npm run gym:bench   # 无头评测 4 大确定性基准考题包（内置智能体实测 391/400 分，4/4 全通关）
npm run gym:serve   # 启动无头多会话 HTTP + MCP 服务（http://127.0.0.1:8787 与 http://127.0.0.1:8787/mcp）

# 使用零第三方依赖 Python 客户端执行 MCP 握手或 UCT 蒙特卡洛分叉树搜索评测：
python3 examples/python_mcts_mcp_agent.py --url http://127.0.0.1:8787 --mode mcp-demo
python3 examples/python_mcts_mcp_agent.py --url http://127.0.0.1:8787 --mode mcts --benchmark bench_lethal_puzzle --simulations 24
```

Claude Code / Codex 零本地包装直连配置（`.mcp.json`）：

```json
{
  "mcpServers": {
    "slaytheweb-gym": {
      "type": "http",
      "url": "http://127.0.0.1:8787/mcp"
    }
  }
}
```
