import {
  executeCommand,
  previewCardStats,
  type ContentCatalog,
  type GameCommand,
  type RunState,
} from '@slaytheweb/domain';
import type { GameEngine, MapNodeVM } from '@slaytheweb/application';

const CARD_TIER_SCORE: Record<string, number> = {
  offering: 98,
  immolate: 96,
  impervious: 93,
  fiend_fire: 90,
  feed: 89,
  reaper: 89,
  bludgeon: 85,
  demon_form: 86,
  battle_trance: 86,
  inflame: 88,
  uppercut: 85,
  shockwave: 86,
  flame_barrier: 84,
  carnage: 80,
  hemokinesis: 76,
  power_through: 83,
  feel_no_pain: 79,
  shrug_it_off: 81,
  pommel_strike: 76,
  metallicize: 82,
  disarm: 84,
  double_tap: 75,
  limit_break: 74,
  blood_for_blood: 72,
  second_wind: 77,
  dropkick: 69,
  dark_embrace: 68,
  combust: 66,
  clothesline: 74,
  twin_strike: 66,
  heavy_blade: 67,
  headbutt: 68,
  armaments: 67,
  iron_wave: 66,
  cleave: 71,
  body_slam: 65,
  true_grit: 67,

  corpse_explosion: 98,
  adrenaline: 97,
  after_image: 95,
  footwork: 92,
  noxious_fumes: 89,
  crippling_cloud: 88,
  leg_sweep: 86,
  die_die_die: 86,
  blade_dance: 84,
  accuracy: 83,
  catalyst: 82,
  backflip: 81,
  cloak_and_dagger: 78,
  poisoned_stab: 77,
  deadly_poison: 76,
  bane: 73,
  acrobatics: 75,
  calculated_gamble: 74,
  infinite_blades: 73,
  finisher: 72,
  dagger_spray: 70,
  dagger_throw: 69,

  electrodynamics: 98,
  defragment: 96,
  glacier: 95,
  echo_form: 93,
  seek: 95,
  boot_sequence: 87,
  capacitor: 85,
  loop: 84,
  doom_and_gloom: 84,
  ball_lightning: 82,
  coolheaded: 82,
  cold_snap: 79,
  consume: 78,
  charge_battery: 78,
  compile_driver: 76,
  fusion: 75,
  sweeping_beam: 73,
  leap: 72,
  apparition: 96,
};

export interface HeuristicDecision {
  command: GameCommand;
  thought: string;
}

function baseId(defId: string): string {
  return defId.replace(/_plus$/, '');
}

function isStarterStrike(defId: string): boolean {
  return defId === 'strike' || defId === 'silent_strike' || defId === 'defect_strike';
}

/**
 * Bounded 1-turn deterministic DFS lookahead to discover multi-card lethal combos
 * (e.g., Bash+ Vulnerable -> Flex Strength -> Heavy Blade+, or Poison -> Catalyst+, or Dark Dualcast).
 */
function findSingleTurnLethalFirstMove(
  state: RunState,
  catalog: ContentCatalog,
  maxNodes = 96
): { command: GameCommand; sequenceNames: string[] } | null {
  const c = state.combat;
  if (!c || c.pendingChoice) return null;
  const alive = c.enemies.filter((e) => e.hp > 0 && !e.escaped);
  if (alive.length !== 1) return null;
  const target = alive[0]!;
  // If target has Invincible cap strictly less than current HP, 1-turn lethal is mathematically impossible
  if (target.statuses.invincible !== undefined && target.statuses.invincible < target.hp) {
    return null;
  }

  let nodesVisited = 0;

  function dfs(
    curState: RunState,
    depth: number
  ): { firstCmd: GameCommand; names: string[] } | null {
    if (nodesVisited >= maxNodes || depth > 5) return null;
    const comb = curState.combat;
    if (!comb || comb.pendingChoice) return null;
    const remEnemies = comb.enemies.filter((e) => e.hp > 0 && !e.escaped);
    if (remEnemies.length === 0 || curState.phase === 'reward' || curState.phase === 'victory') {
      return { firstCmd: { type: 'END_TURN' }, names: [] };
    }
    const enemy = remEnemies[0]!;

    // Check if ending turn right now kills via Poison / Orb passive without player dying!
    if ((enemy.statuses.poison ?? 0) >= enemy.hp) {
      nodesVisited += 1;
      const endRes = executeCommand(structuredClone(curState), catalog, { type: 'END_TURN' });
      if (endRes.ok && (endRes.state.phase === 'reward' || endRes.state.phase === 'victory') && endRes.state.hp > 0) {
        return { firstCmd: { type: 'END_TURN' }, names: ['结束回合触发毒杀'] };
      }
    }

    const seenDefIdsThisLayer = new Set<string>();
    const handCandidates = comb.hand
      .map((ci) => ({
        ci,
        def: catalog.cards[ci.defId]!,
        prev: previewCardStats(curState, catalog, ci, enemy.uid),
      }))
      .filter((x) => {
        if (!x.prev.playable) return false;
        // Skip pure block skills that neither draw nor buff nor deal damage/poison/evoke
        const id = baseId(x.def.id);
        const pureDefense =
          x.def.type === 'skill' &&
          (x.prev.finalBlock ?? 0) > 0 &&
          !x.def.effects.some(
            (ef) =>
              ef.kind === 'draw' ||
              ef.kind === 'apply_status' ||
              ef.kind === 'evoke_orb' ||
              ef.kind === 'gain_energy' ||
              ef.kind === 'multiply_status'
          ) &&
          id !== 'body_slam';
        return !pureDefense;
      });

    for (const cand of handCandidates) {
      // Deduplicate identical card defs at the same tree depth
      if (seenDefIdsThisLayer.has(cand.ci.defId)) continue;
      seenDefIdsThisLayer.add(cand.ci.defId);

      nodesVisited += 1;
      if (nodesVisited > maxNodes) break;

      const cmd: GameCommand = {
        type: 'PLAY_CARD',
        cardUid: cand.ci.uid,
        targetEnemyUid: cand.def.target === 'enemy' ? enemy.uid : undefined,
      };
      const res = executeCommand(structuredClone(curState), catalog, cmd);
      if (!res.ok || res.state.phase === 'defeat' || res.state.hp <= 0) continue;

      if (
        res.state.phase === 'reward' ||
        res.state.phase === 'victory' ||
        res.state.phase === 'boss_relic' ||
        (res.state.combat && res.state.combat.enemies.every((e) => e.hp <= 0 || e.escaped))
      ) {
        return { firstCmd: cmd, names: [cand.def.name] };
      }

      const sub = dfs(res.state, depth + 1);
      if (sub) {
        return { firstCmd: cmd, names: [cand.def.name, ...sub.names] };
      }
    }
    return null;
  }

  const found = dfs(state, 0);
  return found ? { command: found.firstCmd, sequenceNames: found.names } : null;
}

export function decideNextHeuristicAction(engine: GameEngine): HeuristicDecision | null {
  const state = engine.getState();
  const catalog = engine.getCatalog();
  const vm = engine.getViewModel();

  if (vm.phase === 'victory' || vm.phase === 'defeat') return null;

  if (vm.phase === 'neow') {
    return {
      command: { type: 'CHOOSE_NEOW', optionId: 'relic_common' },
      thought: `【${vm.characterName}】开局拿一件普通遗物建立稳定即战力。`,
    };
  }

  if (vm.phase === 'boss_relic') {
    const scoreBossRelic = (id: string): number => {
      if (id === 'cursed_key') return 95;
      if (id === 'sozu') return 90;
      if (id === 'philosophers_stone') return 86;
      if (id === 'astrolabe') return 85;
      if (id === 'black_star') return 80;
      if (id === 'velvet_choker') return vm.characterId === 'silent' ? 20 : 78;
      if (id === 'ectoplasm') return 70;
      return 60;
    };
    const best = [...vm.bossRelicChoices].sort((a, b) => scoreBossRelic(b.id) - scoreBossRelic(a.id))[0];
    return {
      command: { type: 'CHOOSE_BOSS_RELIC', relicId: best?.id },
      thought: best ? `首领圣物选取【${best.name}】迈向第 ${vm.act + 1} 幕！` : '进入下一幕！',
    };
  }

  if (vm.phase === 'map') {
    const reachable = vm.mapNodes.filter((n) => n.reachable);
    if (reachable.length === 0) return null;
    const hpRatio = vm.hp / vm.maxHp;

    const nodeById = new Map<string, MapNodeVM>(vm.mapNodes.map((n) => [n.id, n]));
    const leadsToBurningElite = (startId: string): boolean => {
      const q = [startId];
      const seen = new Set<string>();
      while (q.length > 0) {
        const cur = q.shift()!;
        if (seen.has(cur)) continue;
        seen.add(cur);
        const n = nodeById.get(cur);
        if (n?.isBurningElite) return true;
        for (const nxt of n?.nextIds ?? []) q.push(nxt);
      }
      return false;
    };

    const scoreNode = (n: MapNodeVM): number => {
      const type = n.type;
      if (type === 'boss' || type === 'treasure') return 100;
      let bonus = 0;
      if (!vm.keys.emerald && hpRatio >= 0.72 && leadsToBurningElite(n.id)) {
        bonus += vm.act === 3 ? 28 : 10;
      }
      if (hpRatio < 0.55) {
        if (type === 'rest') return 96;
        if (type === 'shop') return vm.gold >= 85 ? 84 : 60;
        if (type === 'event') return 76;
        if (type === 'monster') return 48;
        if (type === 'elite') return n.isBurningElite ? 0 : 5;
      }
      if (type === 'shop') return (vm.gold >= 145 ? 90 : 42) + bonus;
      if (type === 'elite') {
        const ready = hpRatio >= (n.isBurningElite ? 0.78 : 0.72) && vm.masterDeck.length >= 12;
        return (ready ? 84 : 28) + bonus;
      }
      if (type === 'rest') return (hpRatio < 0.78 ? 80 : 66) + bonus;
      if (type === 'monster') return 72 + bonus;
      if (type === 'event') return 68 + bonus;
      return 50 + bonus;
    };

    const best = [...reachable].sort((a, b) => scoreNode(b) - scoreNode(a))[0]!;
    return {
      command: { type: 'TRAVEL_TO_NODE', nodeId: best.id },
      thought: `前往第 ${best.globalFloor} 层【${best.isBurningElite ? '烈焰精英' : best.type}】节点。`,
    };
  }

  if (vm.phase === 'combat' && vm.combat && state.combat) {
    const c = vm.combat;

    if (c.pendingChoice) {
      const pc = c.pendingChoice;
      if (pc.kind === 'discard_hand' || pc.kind === 'exhaust_hand') {
        const ranked = [...pc.candidateUids].sort((ua, ub) => {
          const ca = c.hand.find((h) => h.uid === ua);
          const cb = c.hand.find((h) => h.uid === ub);
          const trashWeight = (t?: string, id?: string) => {
            if (t === 'curse' || t === 'status' || id === 'slimed') return 0;
            if (id?.includes('defend') && c.incomingNetHpLoss === 0) return 1;
            if (isStarterStrike(id ?? '')) return 2;
            if (id?.includes('defend')) return 3;
            return 10 + (CARD_TIER_SCORE[baseId(id ?? '')] ?? 50);
          };
          return trashWeight(ca?.type, ca?.defId) - trashWeight(cb?.type, cb?.defId);
        });
        return {
          command: { type: 'SUBMIT_CHOICE', selectedUids: ranked.slice(0, pc.minSelect) },
          thought: `完成挂起选择（${pc.kind}）。`,
        };
      }
      if (pc.kind === 'upgrade_hand' || pc.kind === 'discard_to_draw_top' || pc.kind === 'seek_draw') {
        const pool =
          pc.kind === 'upgrade_hand'
            ? c.hand
            : pc.kind === 'discard_to_draw_top'
              ? c.discardPile
              : c.drawPile;
        const ranked = [...pc.candidateUids].sort((ua, ub) => {
          const ca = pool.find((d) => d.uid === ua);
          const cb = pool.find((d) => d.uid === ub);
          return (
            (CARD_TIER_SCORE[baseId(cb?.defId ?? '')] ?? 40) -
            (CARD_TIER_SCORE[baseId(ca?.defId ?? '')] ?? 40)
          );
        });
        return {
          command: { type: 'SUBMIT_CHOICE', selectedUids: ranked.slice(0, pc.minSelect) },
          thought: `完成卡牌选择（${pc.kind}）。`,
        };
      }
    }

    // Check 1-turn exact multi-card lethal combo first!
    const comboLethal = findSingleTurnLethalFirstMove(state, catalog);
    if (comboLethal) {
      return {
        command: comboLethal.command,
        thought: `算清本回合斩杀线：${comboLethal.sequenceNames.join(' → ')}！`,
      };
    }

    const primaryTarget = [...c.enemies].sort((a, b) => {
      const aAtk = a.intentTotalDamage > 0 ? 1 : 0;
      const bAtk = b.intentTotalDamage > 0 ? 1 : 0;
      if (aAtk !== bAtk) return bAtk - aAtk;
      return a.hp + a.block - (b.hp + b.block);
    })[0];

    const isHighStakes = c.roomType === 'elite' || c.roomType === 'boss' || c.incomingNetHpLoss >= vm.hp;
    if (isHighStakes && primaryTarget) {
      for (const pot of vm.potions) {
        if (!pot.canUse || !pot.id) continue;
        const targetAsleep = primaryTarget.statuses.some((s) => s.id === 'asleep');
        if (
          pot.id === 'strength_potion' ||
          pot.id === 'dexterity_potion' ||
          pot.id === 'focus_potion' ||
          pot.id === 'capacity_potion' ||
          pot.id === 'regen_potion' ||
          (!targetAsleep &&
            (pot.id === 'poison_potion' ||
              pot.id === 'fear_potion' ||
              pot.id === 'fire_potion' ||
              pot.id === 'explosive_potion')) ||
          pot.id === 'energy_potion' ||
          pot.id === 'swift_potion' ||
          (c.incomingNetHpLoss >= 8 && (pot.id === 'block_potion' || pot.id === 'weak_potion'))
        ) {
          return {
            command: {
              type: 'USE_POTION',
              slotIndex: pot.slotIndex,
              targetEnemyUid: pot.target === 'enemy' ? primaryTarget.uid : undefined,
            },
            thought: `高压战局使用药水【${pot.name}】！`,
          };
        }
      }
    }

    const playableCards = state.combat.hand
      .map((ci) => ({
        ci,
        def: catalog.cards[ci.defId]!,
        preview: previewCardStats(state, catalog, ci, primaryTarget?.uid),
      }))
      .filter((x) => x.preview.playable);

    if (playableCards.length === 0 || !primaryTarget) {
      return { command: { type: 'END_TURN' }, thought: '当前无可打出手牌，结束回合。' };
    }

    for (const enemy of c.enemies) {
      for (const item of playableCards) {
        if (item.def.type !== 'attack') continue;
        const p = previewCardStats(state, catalog, item.ci, enemy.uid);
        if (p.wouldKillTarget) {
          return {
            command: {
              type: 'PLAY_CARD',
              cardUid: item.ci.uid,
              targetEnemyUid: item.def.target === 'enemy' ? enemy.uid : undefined,
            },
            thought: `【${item.def.name}】可直接斩杀 ${enemy.name}！`,
          };
        }
      }
    }

    const nobEnrageActive = c.enemies.some((e) => e.statuses.some((s) => s.id === 'enrage'));
    const beatOfDeath = c.enemies.reduce(
      (sum, e) => sum + (e.statuses.find((s) => s.id === 'beat_of_death')?.amount ?? 0),
      0
    );
    const targetInvincibleLeft = primaryTarget.statuses.find((s) => s.id === 'invincible')?.amount;
    const timeWarpCount =
      c.enemies
        .find((e) => e.statuses.some((s) => s.id === 'time_warp'))
        ?.statuses.find((s) => s.id === 'time_warp')?.amount ?? 0;
    const allAsleep = c.enemies.every((e) => e.statuses.some((s) => s.id === 'asleep'));
    const facingLethal = c.incomingNetHpLoss >= vm.hp;

    if (timeWarpCount === 11 && c.incomingNetHpLoss === 0 && playableCards.every((p) => p.preview.effectiveCost <= 1)) {
      return {
        command: { type: 'END_TURN' },
        thought: '时间吞噬者怀表已达 11/12 且零战损，保留最后 1 格给下回合！',
      };
    }

    const scored = playableCards
      .map((item) => {
        const id = baseId(item.def.id);
        let score = 0;

        if (
          (id === 'offering' && vm.hp <= c.incomingNetHpLoss + 10) ||
          (id === 'bloodletting' && vm.hp <= c.incomingNetHpLoss + 6) ||
          (id === 'hemokinesis' && vm.hp <= c.incomingNetHpLoss + 5)
        ) {
          return { item, score: -999 };
        }

        const blk = item.preview.finalBlock ?? 0;
        if (beatOfDeath > 0) {
          if (c.playerBlock === 0 && blk === 0 && vm.hp <= beatOfDeath) {
            return { item, score: -999 };
          }
          if (id === 'after_image' || id === 'feel_no_pain') score += 130;
          if (c.playerBlock < beatOfDeath && blk > 0) score += 55;
        }

        if (targetInvincibleLeft === 0 && item.def.type === 'attack' && blk === 0) {
          return { item, score: -60 };
        }

        if (allAsleep) {
          if (item.def.type === 'power' || id === 'zap' || id === 'coolheaded' || id === 'glacier' || id === 'fusion') {
            return { item, score: 160 };
          }
          if (c.energy < c.maxEnergy && item.def.type === 'attack') {
            return { item, score: -50 };
          }
        }

        if (facingLethal) {
          if (id === 'apparition') score += 350;
          if (blk > 0) score += 160 + blk * 5;
          if (id === 'glacier' || (id === 'dualcast' && c.orbs[0]?.type === 'frost')) score += 180;
          if (id === 'disarm' || id === 'leg_sweep' || id === 'crippling_cloud' || id === 'neutralize') score += 140;
        }

        if (nobEnrageActive && item.def.type === 'skill' && !facingLethal) {
          score -= 70;
        }

        if (id === 'adrenaline' || id === 'seek' || id === 'offering' || id === 'apparition') score += 110;
        if (id === 'bloodletting' || id === 'boot_sequence') score += 92;
        if (id === 'flex' || id === 'neutralize') score += 82;

        if (item.def.type === 'power' && !facingLethal) score += 92;

        const targetPoison = primaryTarget.statuses.find((s) => s.id === 'poison')?.amount ?? 0;
        if (id === 'corpse_explosion' && !primaryTarget.statuses.some((s) => s.id === 'corpse_explosion')) score += 98;
        if (id === 'catalyst') score += targetPoison >= 7 ? 108 : -25;
        if (id === 'deadly_poison' || id === 'poisoned_stab' || id === 'crippling_cloud') score += 78;
        if (id === 'blade_dance' || id === 'cloak_and_dagger') score += 80;
        if (id === 'shiv') score += 74;
        if (id === 'finisher') score += state.combat!.attacksPlayedThisTurn >= 2 ? 90 : -10;

        if (id === 'glacier' || id === 'ball_lightning' || id === 'cold_snap' || id === 'coolheaded' || id === 'doom_and_gloom' || id === 'zap' || id === 'fusion') {
          score += 80;
        }
        if (id === 'consume') score += c.orbSlots >= 3 ? 86 : -40;
        if (id === 'dualcast') {
          const front = c.orbs[0];
          if (!front) score -= 90;
          else if (front.type === 'dark' && front.evoke >= 18) score += 118;
          else if (front.type === 'plasma') score += 95;
          else if (front.type === 'frost' && c.incomingNetHpLoss >= 6) score += 92;
          else if (front.type === 'lightning' && (c.orbs.length >= c.orbSlots || front.evoke * 2 >= primaryTarget.hp)) score += 88;
          else score += 45;
        }

        if (id === 'disarm') score += 86;
        const targetVuln = primaryTarget.statuses.some((s) => s.id === 'vulnerable');
        if (!targetVuln && (id === 'bash' || id === 'uppercut' || id === 'thunderclap' || id === 'shockwave')) {
          score += 76;
        }
        if (targetVuln && id === 'dropkick') score += 94;

        if (!facingLethal && blk > 0 && c.incomingNetHpLoss > 0) {
          const usefulBlock = Math.min(blk, c.incomingNetHpLoss);
          const urgency = vm.hp < 38 || c.incomingNetHpLoss >= 14 ? 4.4 : 3.1;
          score += usefulBlock * urgency;
        } else if (blk > 0 && c.incomingNetHpLoss === 0 && item.def.type === 'skill' && id !== 'glacier' && id !== 'cloak_and_dagger') {
          const hasBodySlam = playableCards.some((x) => baseId(x.def.id) === 'body_slam');
          score += hasBodySlam ? 32 : -18;
        }

        if (id === 'slimed') score += c.incomingNetHpLoss <= 3 ? 28 : -15;

        const totalDmg = item.preview.totalDamage ?? 0;
        if (totalDmg > 0) {
          const cappedDmg =
            targetInvincibleLeft !== undefined ? Math.min(totalDmg, targetInvincibleLeft) : totalDmg;
          const costWeight = Math.max(0.7, item.preview.effectiveCost);
          const aoeMult = item.def.target === 'all_enemies' ? c.enemies.length : 1;
          score += ((cappedDmg * aoeMult) / costWeight) * 2.5;
        }

        if (id === 'pommel_strike' || id === 'shrug_it_off' || id === 'backflip' || id === 'acrobatics') score += 16;
        if (id === 'battle_trance') score += 55;

        return { item, score };
      })
      .filter((x) => x.score > -20)
      .sort((a, b) => b.score - a.score);

    if (scored.length === 0) {
      return { command: { type: 'END_TURN' }, thought: '剩余手牌无正向战术收益，结束回合。' };
    }

    const best = scored[0]!.item;
    return {
      command: {
        type: 'PLAY_CARD',
        cardUid: best.ci.uid,
        targetEnemyUid: best.def.target === 'enemy' ? primaryTarget.uid : undefined,
      },
      thought: `打出【${best.def.name}】（${primaryTarget.name} 意图：${primaryTarget.intentSummary}）。`,
    };
  }

  if (vm.phase === 'reward') {
    for (const rw of vm.rewards) {
      if (rw.claimed) continue;
      if (rw.kind === 'gold' || rw.kind === 'emerald_key') {
        return { command: { type: 'CLAIM_REWARD', rewardId: rw.id }, thought: `拾取 ${rw.label}。` };
      }
      if (rw.kind === 'sapphire_key' && vm.act === 3 && !vm.keys.sapphire) {
        return { command: { type: 'CLAIM_REWARD', rewardId: rw.id }, thought: '第 3 幕宝箱优先拾取【蓝宝石钥匙】备战第 4 幕！' };
      }
      if (rw.kind === 'relic') {
        return { command: { type: 'CLAIM_REWARD', rewardId: rw.id }, thought: `拾取 ${rw.label}。` };
      }
      if (rw.kind === 'potion' && vm.potions.some((p) => p.id === null)) {
        return { command: { type: 'CLAIM_REWARD', rewardId: rw.id }, thought: `拾取 ${rw.label}。` };
      }
      if (rw.kind === 'cards' && rw.cards && rw.cards.length > 0) {
        const ranked = [...rw.cards].sort(
          (a, b) =>
            (CARD_TIER_SCORE[baseId(b.defId)] ?? 50) - (CARD_TIER_SCORE[baseId(a.defId)] ?? 50)
        );
        const top = ranked[0]!;
        const topScore = CARD_TIER_SCORE[baseId(top.defId)] ?? 50;
        if (vm.masterDeck.length < 20 || topScore >= 74) {
          return {
            command: { type: 'CLAIM_REWARD', rewardId: rw.id, chosenCardId: top.defId },
            thought: `挑选高协同构筑卡【${top.name}】。`,
          };
        }
      }
    }
    return { command: { type: 'PROCEED_FROM_REWARDS' }, thought: '战利品处理完毕，继续攀登。' };
  }

  if (vm.phase === 'rest') {
    const hpRatio = vm.hp / vm.maxHp;
    const isAct3FinalRest = vm.floor === 44;
    if (vm.canRecallRubyKey && isAct3FinalRest && hpRatio >= 0.65 && vm.keys.emerald && vm.keys.sapphire) {
      return {
        command: { type: 'REST_RECALL' },
        thought: '已拥有绿/蓝钥匙且血量充足，在终幕前营火回忆拿取【红宝石钥匙】开启第 4 幕！',
      };
    }
    const isPreBoss = vm.floor % 15 === 14 || vm.act === 4;
    const upgradeCandidates = [...vm.masterDeck]
      .filter((c) => c.canUpgrade)
      .sort((a, b) => {
        const scoreUpg = (id: string) => {
          if (id === 'bash' || id === 'zap' || id === 'neutralize' || id === 'defragment' || id === 'catalyst') return 99;
          return CARD_TIER_SCORE[baseId(id)] ?? (id.includes('defend') ? 30 : 25);
        };
        return scoreUpg(b.defId) - scoreUpg(a.defId);
      });

    const needRest = hpRatio < 0.62 || (isPreBoss && hpRatio < 0.84) || upgradeCandidates.length === 0;
    if (needRest) {
      return {
        command: { type: 'REST_HEAL' },
        thought: `在营火休息恢复 ${vm.restHealAmount} 点生命。`,
      };
    }
    const target = upgradeCandidates[0]!;
    return {
      command: { type: 'REST_UPGRADE_CARD', deckCardUid: target.uid },
      thought: `在营火锻造升级【${target.name}】！`,
    };
  }

  if (vm.phase === 'shop' && vm.shop) {
    // Highest shop priority: purge removable Curses first before spending gold elsewhere!
    const removableCurse = vm.shop.canPurge
      ? vm.masterDeck.find((c) => c.type === 'curse' && !c.cannotPurge)
      : undefined;
    if (removableCurse) {
      return {
        command: { type: 'SHOP_PURGE_CARD', deckCardUid: removableCurse.uid },
        thought: `优先在商店净化诅咒牌【${removableCurse.name}】！`,
      };
    }

    const affordableRelic = vm.shop.relics.find((r) => !r.sold && r.affordable);
    if (affordableRelic) {
      return { command: { type: 'SHOP_BUY_RELIC', offerId: affordableRelic.offerId }, thought: `购买遗物【${affordableRelic.name}】。` };
    }
    if (vm.shop.canPurge) {
      const strike = vm.masterDeck.find((c) => isStarterStrike(c.defId));
      if (strike) {
        return { command: { type: 'SHOP_PURGE_CARD', deckCardUid: strike.uid }, thought: `删牌精简基础攻击【${strike.name}】。` };
      }
    }
    const greatCard = vm.shop.cards
      .filter((c) => !c.sold && c.affordable && (CARD_TIER_SCORE[baseId(c.card.defId)] ?? 50) >= 76)
      .sort(
        (a, b) =>
          (CARD_TIER_SCORE[baseId(b.card.defId)] ?? 50) -
          (CARD_TIER_SCORE[baseId(a.card.defId)] ?? 50)
      )[0];
    if (greatCard) {
      return { command: { type: 'SHOP_BUY_CARD', offerId: greatCard.offerId }, thought: `购入强力单卡【${greatCard.card.name}】。` };
    }
    const goodPotion = vm.potions.some((p) => p.id === null)
      ? vm.shop.potions.find((p) => !p.sold && p.affordable)
      : undefined;
    if (goodPotion) {
      return { command: { type: 'SHOP_BUY_POTION', offerId: goodPotion.offerId }, thought: `补充战斗药水【${goodPotion.name}】。` };
    }
    return { command: { type: 'LEAVE_ROOM' }, thought: '离开商店。' };
  }

  if (vm.phase === 'event' && vm.event) {
    if (vm.event.pendingDeckAction === 'remove_card') {
      const target =
        vm.masterDeck.find((c) => c.type === 'curse' && !c.cannotPurge) ??
        vm.masterDeck.find((c) => isStarterStrike(c.defId)) ??
        vm.masterDeck.find((c) => !c.cannotPurge);
      if (target) {
        return { command: { type: 'EVENT_SELECT_DECK_CARD', deckCardUid: target.uid }, thought: `移除【${target.name}】。` };
      }
    }
    if (vm.event.pendingDeckAction === 'upgrade_card') {
      const target = vm.masterDeck.find((c) => c.canUpgrade);
      if (target) {
        return { command: { type: 'EVENT_SELECT_DECK_CARD', deckCardUid: target.uid }, thought: `升级【${target.name}】。` };
      }
    }
    if (vm.event.resolvedText !== null) {
      return { command: { type: 'LEAVE_ROOM' }, thought: '离开事件房间。' };
    }
    const enabledOpts = vm.event.options.filter((o) => o.enabled);
    const safePreferred =
      (vm.hp < vm.maxHp * 0.65 ? enabledOpts.find((o) => o.id === 'banana' || o.id === 'heal' || o.id === 'recall_1') : undefined) ??
      enabledOpts.find(
        (o) =>
          o.id === 'simplicity' ||
          o.id === 'accept_ghosts' ||
          o.id === 'donut' ||
          o.id === 'forget' ||
          o.id === 'destroy' ||
          o.id === 'sacrifice_max'
      ) ??
      (vm.hp >= 55 ? enabledOpts[0] : enabledOpts[enabledOpts.length - 1])!;
    return {
      command: { type: 'CHOOSE_EVENT_OPTION', optionId: safePreferred.id },
      thought: `在事件【${vm.event.title}】中选择「${safePreferred.label}」。`,
    };
  }

  return null;
}
