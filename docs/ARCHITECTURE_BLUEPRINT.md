# SlayTheWeb · 网页版卡牌构筑肉鸽与 Agent Lab 演练场整洁架构蓝图（v1）

目标：参考 [`Difio3333/slaythetext`](https://github.com/Difio3333/slaythetext) 的白盒回合机制时序与数值字典设计，采用与 `KuBiTionAdvanture` 同源的 **TypeScript 务实整洁架构（Pragmatic Clean Architecture）** + **双端响应式战术牌桌 UI** + **Agent-Native 研究演练场**，构建零阻塞、全确定性、支持时间旅行分叉（Time-Travel Fork）的网页版卡牌构筑肉鸽。

## 1. 参考项目审计与 Clean-Room 改造策略

对 `Difio3333/slaythetext`（约 17,660 行 Python）的静态 AST 审计结论：
1. **可借鉴的机制资产**：`entities.py` 中的半声明式卡牌/遗物/药水/怪物字典与 `climber.py` / `enemy.py` 中的回合生命周期钩子（`onCombatStart` → `onTurnStart` → `onAfterDraw` → `onCardPlayed` → `onAttackDealt` → `onTurnEnd` → `onCombatVictory`），以及敌人意图状态机（史莱姆半血分裂、地精大王技能激怒、乐加维林沉睡破盾唤醒、六火亡魂周期灼伤）。
2. **必须根除的三大结构缺陷**：
   - **根除同步阻塞 I/O**：原版散布 154 处 `input()`（甚至在出牌结算栈内阻塞等待玩家选弃牌/选升级）。本架构将一切中途交互建模为显式挂起状态 `PendingChoice`，每次命令推进均为纯函数 `(RunState, GameCommand) -> { state, events }`。
   - **根除硬编码分支与图文漂移**：以原子化 `EffectAtom[]` 声明式原语替代数千行 `if-elif`，卡牌文案统一使用 `{damage}` / `{block}` 动态插值并由 `scripts/check-content.ts` 强校验，实时同步力量、敏捷、易伤、虚弱与遗物倍率。
   - **Clean-room 与主题隔离**：不拷贝任何 GPL-3.0 Python 源码，引擎与内容包通过 `ContentCatalogPort` 解耦，后续可随时挂载原创世界观 Theme Pack。

## 2. Monorepo 分层与静态依赖门禁（SDP）

```
slaytheweb/
  pnpm-workspace.yaml
  scripts/
    dep-check.mjs             # 静态依赖门禁：强制 @slaytheweb/domain I = 0.00
    check-content.ts          # Zod Schema + 跨表引用 + 动态数值模板一致性校验
    build-single-html.mjs     # 单文件便携网页版打包器（供离线/预览直开）
  packages/
    domain/                   # Layer 1: 纯 TS 状态、多流 Mulberry32 PRNG、Effect DSL、Choice FSM（零外部依赖）
    application/              # Layer 2: GameEngine 命令总线、确定性快照栈、只读 GameViewModel 投影
    content-classic/          # Layer 3: 强类型声明式卡牌/遗物/药水/遭遇/事件数据包 + Zod 校验
    plugins/
      agent-autopilot/        # Layer 4: 冷热双层观测、战术启发式 Bot、浏览器 LLM Runner、JSONL 轨迹与分叉
  apps/
    web/                      # Composition Root: Vite + React 19 双端战术牌桌（PC 全景工作台 + 移动端 4-Tab）
  tests/
    e2e/                      # 黑盒端到端行为验收（确定性重放、分叉一致性、挂起选择、全幕自动爬塔）
```

| 模块 | 允许依赖 | 严格禁止 | 目标不稳定性 $I$ |
| :--- | :--- | :--- | :--- |
| `@slaytheweb/domain` | 无（仅纯 TypeScript 标准库） | 任何工作区其他包、第三方库、DOM、`Math.random` | `0.00` |
| `@slaytheweb/application` | `@slaytheweb/domain` | 内容包实现、插件实现、React/DOM | `<= 0.40` |
| `@slaytheweb/content-classic` | `@slaytheweb/domain`, `@slaytheweb/application`, `zod` | 插件层、`apps/*`、DOM | `<= 0.75` |
| `@slaytheweb/plugin-agent-autopilot` | `@slaytheweb/domain`, `@slaytheweb/application` | React/DOM、具体内容包内部私有结构 | `<= 0.80` |
| `apps/web` | 全部下层包、React 19、Web Audio | 绕过 `GameEngine` 直接篡改 `RunState` | `1.00` |

## 3. 十二阶段自主演进路线图（M1–M12）

### 第一阶段：内核、单幕闭环、双端战术牌桌与基础 Agent 演练场（M1–M4，首批交付）
- **M1 · 纯领域引擎与非阻塞 `PendingChoice` 状态机**：多流确定性 PRNG（地图/洗牌/AI/奖励/事件独立分流）、Effect DSL 执行器、回合钩子总线、`PendingChoice`（弃手牌、消耗手牌、升级手牌、弃牌堆取回）、零副作用实时伤害/格挡预演器 `previewCardStats`、15 层 DAG 爬塔地图生成器。
- **M2 · 第 1 幕完整生态与铁甲战士（Ironclad）核心构筑包**：34 张经典卡牌（含升级态共 68 个变体 + 5 张状态/诅咒牌，覆盖力量多段、叠甲撞击、消耗烧牌、自残狂暴四大流派）、24 件遗物、10 种战斗药水、16 种怪物（含普通池、强敌池、三精英、史莱姆老大分裂战与六火亡魂地狱火 Boss 战）、8 个奇遇事件、营火与商店删牌经济。
- **M3 · 双端响应式暗黑战术牌桌 Web UI**：PC 端采用「左主舞台 + 右常驻战术侧栏」去套娃布局，移动端（`<= 500px`）采用固定底部 4-Tab 导航；支持悬停动态绿/红修正值与斩杀徽章、牌堆检视、Web Audio 合成音效、Seed 开局与本地存档。
- **M4 · Agent-Native 协议底座与内置 `🤖 Agent` 控制台**：冷热双层观测（`buildHotObservation` + 5 个只读 Cold Tools）、内置高胜率战术启发式 Autopilot（一键单步/全自动爬塔）、浏览器 OpenAI 兼容 LLM 直连、单步快照栈与 Time-Travel 一键回滚/分叉、`.jsonl` 轨迹导出。

### 第二阶段：多职业机制扩展与四幕终局（M5–M8，后续按节奏推进）
- **M5 · 静默猎手（Silent）与第 2 幕城市生态**：中毒层数衰减、小刀衍生流、弃牌触发钩子 + 第 2 幕怪物/精英/Boss（青铜自动机、收藏家、第一勇士）。
- **M6 · 故障机器人（Defect）充能球系统与第 3 幕深处**：闪电/寒冰/黑暗/等离子球槽位被动与激发（Evoke）、集中（Focus）属性 + 第 3 幕怪物/精英/Boss（觉醒者、时间吞噬者、甜圈双子）。
- **M7 · 三色钥匙、第 4 幕腐化之心与进阶 1–20（Ascension 1–20）**：绿火精英、营火红碎片、宝箱蓝碎片、矛盾双卫、心脏伤害上限护盾与生命律动，以及 20 阶难度词条叠加器。
- **M8 · 可插拔 Theme Pack 原创世界观皮肤系统**：将全部专有名词、风味文本与 SVG 纹章抽象为热切换 Theme Pack，默认提供原创暗黑奇幻主题包以实现 100% 商业/开源合规。

### 第三阶段：高阶 Agent Lab 研究套件与无头多实例 Gym（M9–M12，对齐 `KuBiTionAdvanture` M53–M57）
- **M9 · 三档 `toolProfile`（`compact` / `granular` / `codeact`）与零共享内存脚本沙箱**：隔离 Web Worker / Node Worker 执行脚本 + Voyager 战术技能库。
- **M10 · 4 大确定性基准考题包与失败归因**：`s1_nob_lethal_puzzle`、`s2_act1_gauntlet`、`s3_deck_thinning_shop`、`s4_boss_hexaghost_race` + 自动失败标签（`skill_fed_nob`、`missed_lethal`、`died_with_potion`、`deck_bloat`）。
- **M11 · CLI `agent-bench` 批量评测与网页端 `.jsonl` 可视化倍速回放器**：支持 `--fork-from` / `--fork-step` 反事实实验对照与网页进度条回放接管。
- **M12 · 本地 MCP Bridge 与无头多会话 Gym HTTP 服务（`npm run agent-gym`）**：暴露 `/env/reset`、`/env/step`、`/env/snapshot`、`/env/restore`，直连外部 Python MCTS / RL 搜索树。
