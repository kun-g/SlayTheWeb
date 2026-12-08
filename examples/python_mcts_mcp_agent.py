#!/usr/bin/env python3
"""
SlayTheWeb · External Python & MCP MCTS Tree-Search Client (Zero Third-Party Dependencies)
==========================================================================================

Connects to `@slaytheweb/agent-gym` (`npm run gym:serve`, default http://127.0.0.1:8787)
via BOTH its native Streamable HTTP MCP endpoint (`POST /mcp`, JSON-RPC 2.0) and REST API.

Modes:
  1. `--mode mcts` (default):
     Runs Monte Carlo Tree Search (UCT) using server-side counterfactual forking
     (`gym_fork_session` / `POST /sessions/:id/fork`) to discover optimal multi-card
     tactical lines without mutating the primary live session, automatically cleaning up
     temporary rollout branches (`gym_delete_session`) after every search step.

  2. `--mode mcp-demo`:
     Walks through a full MCP JSON-RPC 2.0 handshake (`initialize` -> `tools/list` ->
     `tools/call`) and prints ready-to-use Claude Code / Codex MCP config.

  3. `--mode mcp-stdio-proxy`:
     Bridges `stdin`/`stdout` newline-delimited JSON-RPC 2.0 directly to `POST /mcp`
     for stdio-only MCP hosts.
"""

from __future__ import annotations

import argparse
from dataclasses import dataclass, field
import json
import math
import random
import sys
import urllib.error
import urllib.request
from typing import Any

USER_AGENT = (
    "Mozilla/5.0 (compatible; Google-Agent; "
    "+https://developers.google.com/crawling/docs/crawlers-fetchers/google-agent)"
)


class AgentGymMcpClient:
    """Zero-dependency client speaking both Streamable HTTP MCP (`/mcp`) and REST."""

    def __init__(self, base_url: str = "http://127.0.0.1:8787", timeout_sec: float = 15.0) -> None:
        self.base_url = base_url.rstrip("/")
        self.mcp_url = f"{self.base_url}/mcp"
        self.timeout_sec = timeout_sec
        self._rpc_id = 0

    def _request_json(self, method: str, url: str, payload: dict[str, Any] | None = None) -> Any:
        data = json.dumps(payload).encode("utf-8") if payload is not None else None
        headers = {
            "User-Agent": USER_AGENT,
            "Accept": "application/json",
        }
        if data is not None:
            headers["Content-Type"] = "application/json"
        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        with urllib.request.urlopen(req, timeout=self.timeout_sec) as resp:
            raw = resp.read().decode("utf-8").strip()
            return json.loads(raw) if raw else None

    def rpc(self, method: str, params: dict[str, Any] | None = None) -> dict[str, Any]:
        self._rpc_id += 1
        envelope = {
            "jsonrpc": "2.0",
            "id": self._rpc_id,
            "method": method,
            "params": params or {},
        }
        resp = self._request_json("POST", self.mcp_url, envelope)
        if "error" in resp and resp["error"]:
            raise RuntimeError(f"MCP RPC error on {method}: {resp['error']}")
        return resp.get("result", {})

    def call_tool(self, name: str, arguments: dict[str, Any] | None = None) -> Any:
        res = self.rpc("tools/call", {"name": name, "arguments": arguments or {}})
        if "structuredContent" in res:
            return res["structuredContent"]
        text_blocks = res.get("content", [])
        if text_blocks and isinstance(text_blocks[0], dict):
            return json.loads(text_blocks[0].get("text", "{}"))
        return res

    def initialize_mcp(self) -> dict[str, Any]:
        return self.rpc(
            "initialize",
            {
                "protocolVersion": "2024-11-05",
                "capabilities": {},
                "clientInfo": {"name": "slaytheweb-python-mcts", "version": "1.0.0"},
            },
        )

    def download_trajectory_jsonl(self, session_id: str) -> str:
        url = f"{self.base_url}/sessions/{session_id}/trajectory.jsonl"
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT}, method="GET")
        with urllib.request.urlopen(req, timeout=self.timeout_sec) as resp:
            return resp.read().decode("utf-8")


@dataclass(frozen=True)
class CandidateAction:
    key: str
    label: str
    tool_name: str
    tool_args: dict[str, Any]


@dataclass
class MctsNode:
    action_from_parent: CandidateAction | None = None
    parent: MctsNode | None = None
    visits: int = 0
    value_sum: float = 0.0
    max_value: float = -1.0
    untried_actions: list[CandidateAction] = field(default_factory=list)
    children: list[MctsNode] = field(default_factory=list)
    terminal: bool = False

    @property
    def q_value(self) -> float:
        return self.value_sum / self.visits if self.visits > 0 else 0.0

    @property
    def mixed_value(self) -> float:
        return 0.7 * self.max_value + 0.3 * self.q_value if self.visits > 0 else 0.0

    def uct_select_child(self, exploration_c: float = 1.25) -> MctsNode:
        log_parent = math.log(max(1, self.visits))
        return max(
            self.children,
            key=lambda ch: ch.mixed_value + exploration_c * math.sqrt(log_parent / max(1, ch.visits)),
        )


def parse_hp_pair(hp_str: Any) -> tuple[int, int]:
    parts = str(hp_str).split("/")
    cur = int(parts[0]) if parts and parts[0].lstrip("-").isdigit() else 0
    mx = int(parts[1]) if len(parts) > 1 and parts[1].isdigit() else max(1, cur)
    return cur, max(1, mx)


def enumerate_legal_actions(hot_obs: dict[str, Any]) -> list[CandidateAction]:
    """Extract deduplicated legal actions from a SlayTheWeb HotObservation."""
    phase = hot_obs.get("phase")
    actions: list[CandidateAction] = []

    if phase == "combat" and hot_obs.get("combat"):
        c = hot_obs["combat"]
        pc = c.get("pendingChoice")
        if pc:
            cands = pc.get("candidates", [])
            cnt = int(pc.get("count", 1))
            chosen = [x["uid"] for x in cands[:cnt]]
            actions.append(
                CandidateAction(
                    key=f"choice:{','.join(chosen)}",
                    label=f"提交选择({','.join(chosen)})",
                    tool_name="act_combat",
                    tool_args={"action": "submit_choice", "selectedUids": chosen},
                )
            )
            return actions

        enemies = c.get("enemies", [])
        seen_card_target_Signatures: set[str] = set()
        for card in c.get("hand", []):
            if not card.get("playable"):
                continue
            name = card.get("name", card["uid"])
            target_mode = card.get("target", "self")
            if target_mode == "enemy":
                for en in enemies:
                    sig = f"{name}->{en['uid']}"
                    if sig in seen_card_target_Signatures:
                        continue
                    seen_card_target_Signatures.add(sig)
                    actions.append(
                        CandidateAction(
                            key=sig,
                            label=f"出牌【{name}】→ {en['name']}",
                            tool_name="act_combat",
                            tool_args={
                                "action": "play_card",
                                "cardUid": card["uid"],
                                "targetEnemyUid": en["uid"],
                            },
                        )
                    )
            else:
                sig = f"{name}->self"
                if sig in seen_card_target_Signatures:
                    continue
                seen_card_target_Signatures.add(sig)
                actions.append(
                    CandidateAction(
                        key=sig,
                        label=f"出牌【{name}】",
                        tool_name="act_combat",
                        tool_args={"action": "play_card", "cardUid": card["uid"]},
                    )
                )

        def _prior_key(act: CandidateAction) -> int:
            if "防御" in act.label or "打击】" in act.label:
                return 1
            return 0

        actions.sort(key=_prior_key)
        actions.append(
            CandidateAction(
                key="end_turn",
                label="结束回合",
                tool_name="act_combat",
                tool_args={"action": "end_turn"},
            )
        )
        return actions

    room_opts = hot_obs.get("roomOptions") or {}
    if phase == "neow":
        for opt in room_opts.get("neowOptions", []):
            actions.append(
                CandidateAction(
                    key=f"neow:{opt['id']}",
                    label=f"祝福:{opt['label']}",
                    tool_name="act_room",
                    tool_args={"action": "choose_neow", "id": opt["id"]},
                )
            )
    elif phase == "map":
        for node in room_opts.get("reachableNodes", []):
            actions.append(
                CandidateAction(
                    key=f"travel:{node['nodeId']}",
                    label=f"前往 {node['floor']}F {node['type']}",
                    tool_name="act_room",
                    tool_args={"action": "travel_node", "id": node["nodeId"]},
                )
            )
    elif phase == "reward":
        for rw in room_opts.get("unclaimedRewards", []):
            if rw["kind"] != "cards":
                actions.append(
                    CandidateAction(
                        key=f"claim:{rw['rewardId']}",
                        label=f"拾取 {rw['label']}",
                        tool_name="act_room",
                        tool_args={"action": "claim_reward", "id": rw["rewardId"]},
                    )
                )
            else:
                for cd in rw.get("cards", []):
                    actions.append(
                        CandidateAction(
                            key=f"card:{cd['cardId']}",
                            label=f"抓牌【{cd['name']}】",
                            tool_name="act_room",
                            tool_args={
                                "action": "claim_reward",
                                "id": rw["rewardId"],
                                "chosenCardId": cd["cardId"],
                            },
                        )
                    )
        actions.append(
            CandidateAction(
                key="proceed_rewards",
                label="继续前进",
                tool_name="act_room",
                tool_args={"action": "proceed_rewards"},
            )
        )
    elif phase == "rest":
        actions.append(
            CandidateAction(
                key="rest_heal",
                label="营火回血",
                tool_name="act_room",
                tool_args={"action": "rest_heal"},
            )
        )
        for upg in room_opts.get("upgradeableCards", [])[:4]:
            actions.append(
                CandidateAction(
                    key=f"upg:{upg['deckCardUid']}",
                    label=f"锻造【{upg['name']}】",
                    tool_name="act_room",
                    tool_args={"action": "rest_upgrade", "id": upg["deckCardUid"]},
                )
            )

    return actions


def evaluate_leaf_state(obs_envelope: dict[str, Any], initial_enemy_hp: int) -> float:
    """Normalized leaf evaluation in [-1.0, +1.0] for MCTS backpropagation."""
    hot = obs_envelope.get("hotObservation", {})
    phase = hot.get("phase")
    outcome = obs_envelope.get("outcome")
    hp, max_hp = parse_hp_pair(hot.get("hp", "0/80"))

    if outcome == "defeat" or phase == "defeat" or hp <= 0:
        return -1.0
    if outcome == "victory" or phase in ("victory", "reward", "boss_relic"):
        return 0.85 + 0.15 * (hp / max_hp)

    combat = hot.get("combat")
    if combat:
        rem_enemy_hp = sum(parse_hp_pair(e.get("hp", "0/1"))[0] for e in combat.get("enemies", []))
        dmg_ratio = max(0.0, min(1.0, (initial_enemy_hp - rem_enemy_hp) / max(1, initial_enemy_hp)))
        incoming = float(combat.get("incomingNetHpLoss", 0))
        survival_penalty = -0.55 if incoming >= hp else -(incoming / max_hp) * 0.35
        return max(-0.95, min(0.8, 0.55 * dmg_ratio + 0.25 * (hp / max_hp) + survival_penalty))

    return 0.3 * (hp / max_hp)


def select_action_with_mcts(
    client: AgentGymMcpClient,
    root_session_id: str,
    simulations: int = 18,
    rollout_depth: int = 5,
    rng_seed: int = 2026,
) -> tuple[CandidateAction, list[tuple[str, int, float]]]:
    """
    Runs UCT Monte Carlo Tree Search from `root_session_id` using `gym_fork_session`.
    Every simulation forks a disposable server session and deletes it in `finally`!
    """
    rng = random.Random(rng_seed)
    root_env = client.call_tool("gym_get_observation", {"sessionId": root_session_id})
    root_hot = root_env["hotObservation"]
    legal = enumerate_legal_actions(root_hot)
    if len(legal) <= 1:
        only = legal[0]
        return only, [(only.label, 1, 1.0)]

    combat = root_hot.get("combat") or {}
    init_enemy_hp = sum(parse_hp_pair(e.get("hp", "1/1"))[0] for e in combat.get("enemies", [])) or 50

    root = MctsNode(untried_actions=list(legal))

    for _ in range(simulations):
        fork_info = client.call_tool("gym_fork_session", {"sessionId": root_session_id})
        sim_sid = fork_info["forkedSessionId"]
        try:
            node = root
            last_env = root_env

            # 1. Selection: descend tree while node is fully expanded and non-terminal
            while not node.untried_actions and node.children and not node.terminal:
                node = node.uct_select_child()
                act = node.action_from_parent
                assert act is not None
                step_res = client.call_tool(
                    "gym_step",
                    {
                        "sessionId": sim_sid,
                        "toolName": act.tool_name,
                        "toolArgs": act.tool_args,
                        "thought": f"MCTS-Select:{act.label}",
                    },
                )
                last_env = step_res
                if step_res.get("done") or step_res.get("hotObservation", {}).get("phase") in (
                    "reward",
                    "victory",
                    "defeat",
                ):
                    node.terminal = True
                    break

            # 2. Expansion: expand one untried action if non-terminal
            if node.untried_actions and not node.terminal:
                act = node.untried_actions.pop(0)
                step_res = client.call_tool(
                    "gym_step",
                    {
                        "sessionId": sim_sid,
                        "toolName": act.tool_name,
                        "toolArgs": act.tool_args,
                        "thought": f"MCTS-Expand:{act.label}",
                    },
                )
                last_env = step_res
                is_term = bool(
                    step_res.get("done")
                    or step_res.get("hotObservation", {}).get("phase")
                    in ("reward", "victory", "defeat")
                )
                next_actions = (
                    [] if is_term else enumerate_legal_actions(step_res["hotObservation"])
                )
                child = MctsNode(
                    action_from_parent=act,
                    parent=node,
                    untried_actions=next_actions,
                    terminal=is_term,
                )
                node.children.append(child)
                node = child

            # 3. Rollout: simulate up to `rollout_depth` steps (attack/combo-biased playout)
            depth = 0
            while (
                not node.terminal
                and depth < rollout_depth
                and not last_env.get("done")
                and last_env.get("hotObservation", {}).get("phase")
                not in ("reward", "victory", "defeat")
            ):
                cands = enumerate_legal_actions(last_env["hotObservation"])
                if not cands:
                    break
                non_end = [c for c in cands if c.key != "end_turn"]
                if not non_end:
                    break
                pick = rng.choice(non_end)
                last_env = client.call_tool(
                    "gym_step",
                    {
                        "sessionId": sim_sid,
                        "toolName": pick.tool_name,
                        "toolArgs": pick.tool_args,
                        "thought": f"MCTS-Rollout:{pick.label}",
                    },
                )
                depth += 1

            # 4. Backpropagation
            leaf_val = evaluate_leaf_state(last_env, init_enemy_hp)
            cur: MctsNode | None = node
            while cur is not None:
                cur.visits += 1
                cur.value_sum += leaf_val
                if leaf_val > cur.max_value:
                    cur.max_value = leaf_val
                cur = cur.parent
        finally:
            # Always clean up temporary rollout session!
            client.call_tool("gym_delete_session", {"sessionId": sim_sid})

    ranked_children = sorted(
        root.children,
        key=lambda ch: (round(ch.max_value, 4), round(ch.q_value, 4), ch.visits),
        reverse=True,
    )
    best_child = ranked_children[0]
    assert best_child.action_from_parent is not None
    stats = [
        (ch.action_from_parent.label, ch.visits, round(ch.max_value, 3))
        for ch in ranked_children
        if ch.action_from_parent is not None
    ]
    return best_child.action_from_parent, stats


def run_mcts_benchmark(
    client: AgentGymMcpClient,
    benchmark_id: str,
    simulations: int,
    rollout_depth: int,
    max_steps: int,
) -> int:
    init_info = client.initialize_mcp()
    tools = client.rpc("tools/list").get("tools", [])
    print(
        f"[MCP Connected] server={init_info.get('serverInfo', {}).get('name')} "
        f"v{init_info.get('serverInfo', {}).get('version')} | tools={len(tools)}"
    )

    session = client.call_tool("gym_create_session", {"benchmarkId": benchmark_id})
    sid = session["sessionId"]
    print(f"[Session Created] sessionId={sid} | benchmark={benchmark_id} | startHp={session['hotObservation']['hp']}")

    for step_idx in range(1, max_steps + 1):
        obs_env = client.call_tool("gym_get_observation", {"sessionId": sid})
        phase = obs_env["hotObservation"].get("phase")
        if obs_env.get("done") or phase in ("reward", "victory", "defeat"):
            break

        chosen, stats = select_action_with_mcts(
            client,
            sid,
            simulations=simulations,
            rollout_depth=rollout_depth,
            rng_seed=2026 + step_idx,
        )
        top_preview = ", ".join(f"{lbl}(N={n}, Q={q:+.2f})" for lbl, n, q in stats[:3])
        print(f"  Step {step_idx}: MCTS picked {chosen.label} | top={top_preview}")

        client.call_tool(
            "gym_step",
            {
                "sessionId": sid,
                "toolName": chosen.tool_name,
                "toolArgs": chosen.tool_args,
                "thought": f"Python-MCTS({simulations} sims): {chosen.label}",
            },
        )

    final_env = client.call_tool("gym_get_observation", {"sessionId": sid})
    final_hot = final_env["hotObservation"]
    final_phase = final_hot.get("phase")
    hp, _ = parse_hp_pair(final_hot.get("hp", "0/80"))
    jsonl = client.download_trajectory_jsonl(sid)
    frame_count = sum(1 for ln in jsonl.splitlines() if '"recordType":"step"' in ln)
    solved = final_phase in ("reward", "victory") and hp > 0

    print(
        f"[MCTS Result] solved={solved} | finalPhase={final_phase} | "
        f"finalHp={final_hot.get('hp')} | trajectoryFrames={frame_count}"
    )
    client.call_tool("gym_delete_session", {"sessionId": sid})
    return 0 if solved else 1


def run_mcp_demo(client: AgentGymMcpClient) -> int:
    init_res = client.initialize_mcp()
    tools_res = client.rpc("tools/list")
    bench_list = client.call_tool("gym_list_benchmarks")
    print("=== SlayTheWeb Streamable HTTP MCP Handshake OK ===")
    print(json.dumps({"serverInfo": init_res.get("serverInfo"), "toolNames": [t["name"] for t in tools_res.get("tools", [])]}, ensure_ascii=False, indent=2))
    print(f"Loaded {len(bench_list)} deterministic benchmark suites via MCP `gym_list_benchmarks`.")
    print("\nClaude Code / Codex `.mcp.json` configuration snippet:")
    print(
        json.dumps(
            {
                "mcpServers": {
                    "slaytheweb-gym": {
                        "type": "http",
                        "url": client.mcp_url,
                    }
                }
            },
            indent=2,
        )
    )
    return 0


def run_mcp_stdio_proxy(client: AgentGymMcpClient) -> int:
    """Bridges newline-delimited stdio JSON-RPC messages to Streamable HTTP `POST /mcp`."""
    for raw_line in sys.stdin:
        line = raw_line.strip()
        if not line:
            continue
        payload = json.loads(line)
        resp = client._request_json("POST", client.mcp_url, payload)
        if resp is not None:
            sys.stdout.write(json.dumps(resp, ensure_ascii=False) + "\n")
            sys.stdout.flush()
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="SlayTheWeb Python MCTS & MCP Agent Client")
    parser.add_argument("--url", default="http://127.0.0.1:8787", help="Base URL of agent-gym server")
    parser.add_argument(
        "--mode",
        choices=["mcts", "mcp-demo", "mcp-stdio-proxy"],
        default="mcts",
        help="Execution mode",
    )
    parser.add_argument("--benchmark", default="bench_lethal_puzzle", help="Benchmark ID for MCTS mode")
    parser.add_argument("--simulations", type=int, default=24, help="MCTS UCT simulations per decision step")
    parser.add_argument("--rollout-depth", type=int, default=4, help="Max rollout depth per simulation")
    parser.add_argument("--max-steps", type=int, default=8, help="Max root actions in episode")
    args = parser.parse_args()

    client = AgentGymMcpClient(base_url=args.url)
    if args.mode == "mcp-demo":
        return run_mcp_demo(client)
    if args.mode == "mcp-stdio-proxy":
        return run_mcp_stdio_proxy(client)
    return run_mcts_benchmark(
        client,
        benchmark_id=args.benchmark,
        simulations=args.simulations,
        rollout_depth=args.rollout_depth,
        max_steps=args.max_steps,
    )


if __name__ == "__main__":
    sys.exit(main())
