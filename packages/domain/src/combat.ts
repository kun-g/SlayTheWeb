import { generateAct4Map } from './map-gen.js';
import { nextFloat, nextInt, pickOne, shuffleArray } from './prng.js';
import {
  computeEnemyIntentDamage,
  computeOrbNumbers,
  computePlayerBlockGain,
  computeSingleAttackDamage,
  countStrikesInCombatOrDeck,
  getAscensionEnemyDamageBonus,
  getEffectiveCardCost,
} from './preview.js';
import type {
  CardInstance,
  CombatState,
  ContentCatalog,
  DomainEvent,
  EffectAtom,
  EnemyDef,
  EnemyInstance,
  EnemyMove,
  OrbInstance,
  OrbType,
  RunState,
  StatusId,
  StatusMap,
} from './types.js';

function cloneState(state: RunState): RunState {
  return structuredClone(state);
}

function addLog(state: RunState, msg: string): void {
  state.logs.push(msg);
  if (state.logs.length > 180) {
    state.logs.splice(0, state.logs.length - 180);
  }
}

export function hasRelic(state: RunState, relicId: string): boolean {
  return state.relics.some((r) => r.id === relicId);
}

function addStatus(statuses: StatusMap, id: StatusId, delta: number): boolean {
  if (delta === 0) return false;
  const isDebuff =
    id === 'vulnerable' ||
    id === 'weak' ||
    id === 'frail' ||
    id === 'poison' ||
    id === 'corpse_explosion' ||
    id === 'entangled' ||
    (delta < 0 && (id === 'strength' || id === 'dexterity' || id === 'focus'));
  if (isDebuff && (statuses.artifact ?? 0) > 0) {
    statuses.artifact = (statuses.artifact ?? 1) - 1;
    if (statuses.artifact <= 0) delete statuses.artifact;
    return false;
  }
  const next = (statuses[id] ?? 0) + delta;
  if (next === 0) delete statuses[id];
  else statuses[id] = next;
  return true;
}

function syncRedSkull(state: RunState): void {
  const combat = state.combat;
  if (!combat || !hasRelic(state, 'red_skull')) return;
  const relic = state.relics.find((r) => r.id === 'red_skull')!;
  const lowHp = state.hp <= Math.floor(state.maxHp * 0.5);
  if (lowHp && !relic.usedThisCombat) {
    relic.usedThisCombat = true;
    addStatus(combat.playerStatuses, 'strength', 3);
    addLog(state, '【红头骨】生命低于 50%，获得 3 点力量！');
  } else if (!lowHp && relic.usedThisCombat) {
    relic.usedThisCombat = false;
    addStatus(combat.playerStatuses, 'strength', -3);
  }
}

export function chooseEnemyMove(
  state: RunState,
  def: EnemyDef,
  enemy: Pick<EnemyInstance, 'hp' | 'maxHp' | 'statuses' | 'moveHistory' | 'turnCount' | 'phase2Triggered'>
): EnemyMove {
  const moveById = (id: string): EnemyMove => {
    const found = def.moves.find((m) => m.id === id);
    return found ?? def.moves[0]!;
  };

  if (def.splitAtHalfHpInto && enemy.hp <= Math.floor(enemy.maxHp / 2)) {
    const splitMove = def.moves.find((m) => m.intent === 'split');
    if (splitMove) return splitMove;
  }

  const ai = def.ai;
  if (ai.kind === 'corrupt_heart') {
    if (enemy.turnCount === 0) return moveById('debilitate');
    const cyclePos = (enemy.turnCount - 1) % 3;
    if (cyclePos === 2) return moveById('heart_buff');
    const lastWasBloodShots = enemy.moveHistory.slice(-1)[0] === 'blood_shots';
    if (cyclePos === 0) {
      return nextFloat(state.rng, 'ai') < 0.5 ? moveById('blood_shots') : moveById('echo_slam');
    }
    return lastWasBloodShots ? moveById('echo_slam') : moveById('blood_shots');
  }

  if (ai.kind === 'lagavulin') {
    if ((enemy.statuses.asleep ?? 0) > 0) return moveById('sleep');
    const awakeTurns = enemy.moveHistory.filter((m) => m !== 'sleep').length;
    const cycle = ['attack', 'attack', 'siphon'];
    return moveById(cycle[awakeTurns % 3]!);
  }

  if (ai.kind === 'gremlin_nob') {
    if (enemy.turnCount === 0) return moveById('bellow');
    const lastTwo = enemy.moveHistory.slice(-2);
    if (lastTwo.length === 2 && lastTwo[0] === 'rush' && lastTwo[1] === 'rush') {
      return moveById('skull_bash');
    }
    return nextFloat(state.rng, 'ai') < 0.33 ? moveById('skull_bash') : moveById('rush');
  }

  if (ai.kind === 'slime_boss') {
    const cycle = ['goop_spray', 'prepare', 'slam'];
    return moveById(cycle[enemy.turnCount % 3]!);
  }

  if (ai.kind === 'hexaghost') {
    if (enemy.turnCount === 0) return moveById('activate');
    if (enemy.turnCount === 1) return moveById('divider');
    const cycle = ['sear', 'tackle', 'sear', 'inflame', 'tackle', 'sear', 'inferno'];
    return moveById(cycle[(enemy.turnCount - 2) % cycle.length]!);
  }

  if (ai.kind === 'the_champ') {
    if (enemy.hp <= Math.floor(enemy.maxHp / 2)) {
      if (!enemy.moveHistory.includes('anger_cleansed')) {
        return moveById('anger_cleansed');
      }
      const p2 = ['execute', 'heavy_slash', 'defensive_stance'];
      const p2Idx = enemy.moveHistory.filter((m) => m === 'execute' || m === 'heavy_slash' || m === 'defensive_stance').length;
      return moveById(p2[p2Idx % p2.length]!);
    }
    const p1 = ['defensive_stance', 'heavy_slash', 'taunt', 'heavy_slash'];
    return moveById(p1[enemy.turnCount % p1.length]!);
  }

  if (ai.kind === 'awakened_one') {
    if (enemy.phase2Triggered) {
      const p2 = ['dark_echo', 'sludge', 'tackle_void'];
      return moveById(p2[enemy.turnCount % p2.length]!);
    }
    const p1 = ['slash', 'slash', 'soul_strike'];
    return moveById(p1[enemy.turnCount % p1.length]!);
  }

  if (ai.kind === 'fixed_cycle') {
    if (enemy.turnCount === 0 && ai.firstMoveId) {
      return moveById(ai.firstMoveId);
    }
    const offset = ai.firstMoveId ? enemy.turnCount - 1 : enemy.turnCount;
    const idx = ((ai.startIndex ?? 0) + Math.max(0, offset)) % ai.cycleMoveIds.length;
    return moveById(ai.cycleMoveIds[idx]!);
  }

  if (enemy.turnCount === 0 && ai.firstMoveId) {
    return moveById(ai.firstMoveId);
  }
  const eligible = ai.weights.filter((w) => {
    if (w.maxStreak <= 0) return true;
    if (enemy.moveHistory.length < w.maxStreak) return true;
    const tail = enemy.moveHistory.slice(-w.maxStreak);
    return !tail.every((id) => id === w.moveId);
  });
  const pool = eligible.length > 0 ? eligible : ai.weights;
  const total = pool.reduce((s, w) => s + w.weight, 0);
  let roll = nextFloat(state.rng, 'ai') * total;
  for (const w of pool) {
    if (roll < w.weight) return moveById(w.moveId);
    roll -= w.weight;
  }
  return moveById(pool[0]!.moveId);
}

export function spawnEnemyInstance(
  state: RunState,
  catalog: ContentCatalog,
  enemyDefId: string,
  overrideHp?: number
): EnemyInstance {
  const def = catalog.enemies[enemyDefId];
  if (!def) throw new Error(`Unknown enemy definition: ${enemyDefId}`);

  const asc = state.ascension ?? 0;
  let hpMult = 1;
  if (def.tier === 'normal' && asc >= 7) hpMult = 1.1;
  if (def.tier === 'elite' && asc >= 8) hpMult = 1.1;
  if (def.tier === 'boss' && asc >= 9) hpMult = 1.12;

  const baseHp = nextInt(state.rng, 'ai', def.minHp, def.maxHp);
  const rolledHp = overrideHp ?? Math.max(1, Math.round(baseHp * hpMult));
  const statuses: StatusMap = { ...(def.initialStatuses ?? {}) };

  if (def.id === 'corrupt_heart' && asc >= 19) {
    statuses.beat_of_death = 2;
    statuses.invincible = 180;
    statuses.invincible_cap = 180;
  }

  const uid = `e_${state.nextUid++}`;
  const initialMove = chooseEnemyMove(state, def, {
    hp: rolledHp,
    maxHp: rolledHp,
    statuses,
    moveHistory: [],
    turnCount: 0,
    phase2Triggered: false,
  });
  return {
    uid,
    defId: def.id,
    name: def.name,
    hp: rolledHp,
    maxHp: rolledHp,
    block: def.initialBlock ?? 0,
    statuses,
    currentMove: initialMove,
    moveHistory: [],
    turnCount: 0,
    phase2Triggered: false,
  };
}

export function livingEnemies(combat: CombatState): EnemyInstance[] {
  return combat.enemies.filter((e) => e.hp > 0 && !e.escaped);
}

function drawCards(
  state: RunState,
  catalog: ContentCatalog,
  count: number,
  events: DomainEvent[]
): void {
  const combat = state.combat;
  if (!combat || count <= 0) return;
  if ((combat.playerStatuses.no_draw ?? 0) > 0) {
    addLog(state, '受【禁抽】影响，本回合无法继续抽牌。');
    return;
  }

  for (let i = 0; i < count; i++) {
    if (combat.hand.length >= 10) {
      addLog(state, '手牌已达上限（10 张）。');
      break;
    }
    if (combat.drawPile.length === 0) {
      if (combat.discardPile.length === 0) break;
      combat.drawPile = shuffleArray(state.rng, 'shuffle', combat.discardPile);
      combat.discardPile = [];
      addLog(state, '弃牌堆已洗回抽牌堆。');
    }
    const drawn = combat.drawPile.pop();
    if (!drawn) break;
    combat.hand.push(drawn);

    const def = catalog.cards[drawn.defId];
    if (def && (def.type === 'status' || def.type === 'curse')) {
      const fireBreathing = combat.playerStatuses.fire_breathing ?? 0;
      if (fireBreathing > 0) {
        for (const en of livingEnemies(combat)) {
          applyNonAttackDamageToEnemy(state, catalog, en, fireBreathing, false, events);
        }
      }
      if (def.type === 'status' && (combat.playerStatuses.evolve ?? 0) > 0) {
        const extra = combat.playerStatuses.evolve ?? 0;
        drawCards(state, catalog, extra, events);
      }
    }
  }
}

function exhaustCardInstance(
  state: RunState,
  catalog: ContentCatalog,
  card: CardInstance,
  events: DomainEvent[]
): void {
  const combat = state.combat;
  if (!combat) return;
  combat.exhaustPile.push(card);
  const fnp = combat.playerStatuses.feel_no_pain ?? 0;
  if (fnp > 0) {
    combat.playerBlock += fnp;
    events.push({ type: 'BLOCK_GAINED', message: `【无惧疼痛】获得 ${fnp} 点格挡` });
  }
  const darkEmbrace = combat.playerStatuses.dark_embrace ?? 0;
  if (darkEmbrace > 0) {
    drawCards(state, catalog, darkEmbrace, events);
  }
}

export function triggerSingleOrbPassive(
  state: RunState,
  catalog: ContentCatalog,
  orb: OrbInstance,
  isTurnStart: boolean,
  events: DomainEvent[]
): void {
  const combat = state.combat;
  if (!combat) return;
  const focus = combat.playerStatuses.focus ?? 0;
  const nums = computeOrbNumbers(orb, focus);

  if (orb.type === 'plasma') {
    if (isTurnStart) {
      combat.energy += nums.passive;
      addLog(state, `☀️【等离子球】被动：能量 +${nums.passive}。`);
    }
    return;
  }

  if (orb.type === 'frost') {
    if (nums.passive > 0) {
      combat.playerBlock += nums.passive;
      events.push({ type: 'BLOCK_GAINED', message: `寒冰球获得 ${nums.passive} 点格挡` });
    }
  } else if (orb.type === 'dark') {
    orb.evokeAmount += nums.passive;
  } else if (orb.type === 'lightning') {
    if (nums.passive <= 0) return;
    const alive = livingEnemies(combat);
    if (alive.length === 0) return;
    if ((combat.playerStatuses.electrodynamics ?? 0) > 0) {
      for (const en of alive) {
        applyNonAttackDamageToEnemy(state, catalog, en, nums.passive, false, events);
      }
    } else {
      const target = pickOne(state.rng, 'ai', alive);
      applyNonAttackDamageToEnemy(state, catalog, target, nums.passive, false, events);
    }
  }
}

export function evokeFrontOrb(
  state: RunState,
  catalog: ContentCatalog,
  times: number,
  events: DomainEvent[]
): void {
  const combat = state.combat;
  if (!combat || combat.orbs.length === 0) return;
  const front = combat.orbs.shift()!;
  const focus = combat.playerStatuses.focus ?? 0;
  const nums = computeOrbNumbers(front, focus);

  for (let t = 0; t < times; t++) {
    if (front.type === 'frost') {
      if (nums.evoke > 0) combat.playerBlock += nums.evoke;
    } else if (front.type === 'plasma') {
      combat.energy += nums.evoke;
    } else if (front.type === 'lightning') {
      const alive = livingEnemies(combat);
      if (alive.length > 0 && nums.evoke > 0) {
        if ((combat.playerStatuses.electrodynamics ?? 0) > 0) {
          for (const en of alive) {
            applyNonAttackDamageToEnemy(state, catalog, en, nums.evoke, false, events);
          }
        } else {
          const target = pickOne(state.rng, 'ai', alive);
          applyNonAttackDamageToEnemy(state, catalog, target, nums.evoke, false, events);
        }
      }
    } else if (front.type === 'dark') {
      const alive = livingEnemies(combat);
      if (alive.length > 0 && nums.evoke > 0) {
        const lowest = [...alive].sort((a, b) => a.hp - b.hp)[0]!;
        applyNonAttackDamageToEnemy(state, catalog, lowest, nums.evoke, false, events);
      }
    }
    events.push({ type: 'ORB_EVOKED', message: `激发充能球 ${front.type}` });
  }
}

export function channelOrb(
  state: RunState,
  catalog: ContentCatalog,
  orbType: OrbType,
  events: DomainEvent[]
): void {
  const combat = state.combat;
  if (!combat || combat.orbSlots <= 0) return;
  if (combat.orbs.length >= combat.orbSlots) {
    evokeFrontOrb(state, catalog, 1, events);
  }
  combat.orbs.push({
    uid: `orb_${state.nextUid++}`,
    type: orbType,
    evokeAmount: orbType === 'dark' ? 6 : 0,
  });
  events.push({ type: 'ORB_CHANNELED', message: `生成充能球 ${orbType}` });
}

function clampByInvincibleShield(state: RunState, enemy: EnemyInstance, rawLoss: number): number {
  if (enemy.statuses.invincible === undefined) return rawLoss;
  const allowed = Math.max(0, Math.min(rawLoss, enemy.statuses.invincible));
  const blockedByCap = rawLoss - allowed;
  enemy.statuses.invincible = Math.max(0, enemy.statuses.invincible - allowed);
  if (blockedByCap > 0) {
    addLog(state, `【坚不可摧】吸收了溢出的 ${blockedByCap} 点伤害（本回合剩余上限 ${enemy.statuses.invincible}）。`);
  }
  return allowed;
}

function applyNonAttackDamageToEnemy(
  state: RunState,
  catalog: ContentCatalog,
  enemy: EnemyInstance,
  rawDamage: number,
  bypassBlock: boolean,
  events: DomainEvent[]
): number {
  if (enemy.hp <= 0 || rawDamage <= 0) return 0;
  let dmg = (enemy.statuses.intangible ?? 0) > 0 ? 1 : rawDamage;
  if (!bypassBlock && enemy.block > 0) {
    const absorbed = Math.min(enemy.block, dmg);
    enemy.block -= absorbed;
    dmg -= absorbed;
  }
  let actualHpLoss = Math.min(enemy.hp, dmg);
  actualHpLoss = clampByInvincibleShield(state, enemy, actualHpLoss);
  enemy.hp -= actualHpLoss;
  state.stats.damageDealt += actualHpLoss;

  if (actualHpLoss > 0 && (enemy.statuses.asleep ?? 0) > 0) {
    delete enemy.statuses.asleep;
    addLog(state, `${enemy.name} 被惊醒了！`);
  }

  checkEnemyDeathOrSplitIntent(state, catalog, enemy, events);
  return actualHpLoss;
}

function applyAttackHitToEnemy(
  state: RunState,
  catalog: ContentCatalog,
  enemy: EnemyInstance,
  hitDamage: number,
  events: DomainEvent[]
): number {
  if (enemy.hp <= 0) return 0;
  let dmg = hitDamage;
  if (enemy.block > 0) {
    const absorbed = Math.min(enemy.block, dmg);
    enemy.block -= absorbed;
    dmg -= absorbed;
  }
  let actualHpLoss = Math.min(enemy.hp, dmg);
  actualHpLoss = clampByInvincibleShield(state, enemy, actualHpLoss);
  enemy.hp -= actualHpLoss;
  state.stats.damageDealt += actualHpLoss;

  events.push({
    type: 'DAMAGE_DEALT',
    message: `对 ${enemy.name} 造成 ${actualHpLoss} 点生命伤害`,
  });

  if (actualHpLoss > 0) {
    if ((enemy.statuses.asleep ?? 0) > 0) {
      delete enemy.statuses.asleep;
      addLog(state, `${enemy.name} 从沉睡中惊醒！`);
    }
    if ((enemy.statuses.flight ?? 0) > 0 && enemy.hp > 0) {
      enemy.statuses.flight! -= 1;
      if (enemy.statuses.flight! <= 0) {
        delete enemy.statuses.flight;
        enemy.currentMove = { id: 'stunned', name: '坠落眩晕', intent: 'stun' };
        addLog(state, `${enemy.name} 被击落地面，陷入眩晕！`);
      }
    }
    if ((enemy.statuses.curl_up ?? 0) > 0 && enemy.hp > 0) {
      const curl = enemy.statuses.curl_up!;
      delete enemy.statuses.curl_up;
      enemy.block += curl;
      addLog(state, `${enemy.name} 触发【蜷身】，获得 ${curl} 点格挡！`);
    }
    if ((enemy.statuses.angry ?? 0) > 0 && enemy.hp > 0) {
      const ang = enemy.statuses.angry!;
      addStatus(enemy.statuses, 'strength', ang);
      addLog(state, `${enemy.name} 触发【愤怒】，力量 +${ang}！`);
    }
  }

  checkEnemyDeathOrSplitIntent(state, catalog, enemy, events);
  return actualHpLoss;
}

function checkEnemyDeathOrSplitIntent(
  state: RunState,
  catalog: ContentCatalog,
  enemy: EnemyInstance,
  events: DomainEvent[]
): void {
  const def = catalog.enemies[enemy.defId];
  if (enemy.hp <= 0) {
    if ((enemy.statuses.unawakened ?? 0) > 0) {
      delete enemy.statuses.unawakened;
      delete enemy.statuses.curiosity;
      delete enemy.statuses.poison;
      delete enemy.statuses.vulnerable;
      delete enemy.statuses.weak;
      enemy.phase2Triggered = true;
      enemy.hp = enemy.maxHp;
      enemy.turnCount = 0;
      if (def) enemy.currentMove = chooseEnemyMove(state, def, enemy);
      addLog(state, `🔥 ${enemy.name} 觉醒重生进入第二形态（${enemy.hp} HP）！`);
      return;
    }

    enemy.hp = 0;
    state.stats.enemiesSlain += 1;
    addLog(state, `击杀了 ${enemy.name}！`);
    events.push({ type: 'ENEMY_SLAIN', message: `${enemy.name} 被击败` });

    const corpseStacks = enemy.statuses.corpse_explosion ?? 0;
    if (corpseStacks > 0 && state.combat) {
      const blast = enemy.maxHp * corpseStacks;
      addLog(state, `💥【尸爆术】对全体残余敌人造成 ${blast} 点爆炸伤害！`);
      for (const other of livingEnemies(state.combat)) {
        applyNonAttackDamageToEnemy(state, catalog, other, blast, false, events);
      }
    }
    return;
  }

  if (def?.splitAtHalfHpInto && enemy.hp <= Math.floor(enemy.maxHp / 2)) {
    const splitMove = def.moves.find((m) => m.intent === 'split');
    if (splitMove && enemy.currentMove.id !== splitMove.id) {
      enemy.currentMove = splitMove;
      enemy.block = 0;
      addLog(state, `${enemy.name} 生命降至半血以下，意图切换为【分裂】！`);
    }
  }
}

function applyPlayerSelfHpLoss(
  state: RunState,
  amount: number,
  sourceName: string,
  events: DomainEvent[]
): void {
  if (amount <= 0 || !state.combat) return;
  const eff = (state.combat.playerStatuses.intangible ?? 0) > 0 ? 1 : amount;
  const loss = Math.min(state.hp, eff);
  state.hp -= loss;
  state.stats.damageTaken += loss;
  state.combat.hpLostThisCombat += 1;
  addLog(state, `${sourceName}：失去 ${loss} 点生命。`);
  syncRedSkull(state);
  if (state.hp <= 0) {
    state.hp = 0;
    state.phase = 'defeat';
    events.push({ type: 'PLAYER_DEFEATED', message: '生命耗尽，攀登失败。' });
  }
}

export function startPlayerTurn(
  state: RunState,
  catalog: ContentCatalog,
  events: DomainEvent[]
): void {
  const combat = state.combat;
  if (!combat) return;

  combat.turn += 1;
  combat.playerBlock = 0;
  combat.attacksPlayedThisTurn = 0;
  combat.cardsPlayedThisTurn = 0;
  combat.echoedCardsThisTurn = 0;
  delete combat.playerStatuses.no_draw;
  delete combat.playerStatuses.double_tap;

  // Reset Corrupt Heart Invincible per-turn cap!
  for (const en of livingEnemies(combat)) {
    if (en.statuses.invincible_cap !== undefined) {
      en.statuses.invincible = en.statuses.invincible_cap;
    }
  }

  if ((combat.playerStatuses.intangible ?? 0) > 0) {
    combat.playerStatuses.intangible! -= 1;
    if (combat.playerStatuses.intangible! <= 0) delete combat.playerStatuses.intangible;
  }

  let energy = combat.maxEnergy;
  if (combat.turn === 1 && hasRelic(state, 'lantern')) {
    energy += 1;
  }
  combat.energy = energy;

  for (const orb of combat.orbs) {
    if (orb.type === 'plasma') {
      triggerSingleOrbPassive(state, catalog, orb, true, events);
    }
  }
  const loopCount = combat.playerStatuses.loop ?? 0;
  if (loopCount > 0 && combat.orbs.length > 0) {
    for (let i = 0; i < loopCount; i++) {
      if (combat.orbs[0]) {
        triggerSingleOrbPassive(state, catalog, combat.orbs[0], true, events);
      }
    }
  }

  if (combat.turn === 1 && hasRelic(state, 'anchor')) combat.playerBlock += 10;
  if (combat.turn === 2 && hasRelic(state, 'horn_cleat')) combat.playerBlock += 14;
  if (hasRelic(state, 'mercury_hourglass')) {
    for (const en of livingEnemies(combat)) {
      applyNonAttackDamageToEnemy(state, catalog, en, 3, false, events);
    }
  }
  if ((combat.playerStatuses.demon_form ?? 0) > 0) {
    addStatus(combat.playerStatuses, 'strength', combat.playerStatuses.demon_form!);
  }
  if ((combat.playerStatuses.noxious_fumes ?? 0) > 0) {
    const pAmt = combat.playerStatuses.noxious_fumes! + (hasRelic(state, 'snecko_skull') ? 1 : 0);
    for (const en of livingEnemies(combat)) {
      addStatus(en.statuses, 'poison', pAmt);
    }
  }
  if ((combat.playerStatuses.infinite_blades ?? 0) > 0) {
    const cnt = combat.playerStatuses.infinite_blades!;
    for (let i = 0; i < cnt && combat.hand.length < 10; i++) {
      combat.hand.push({ uid: `c_${state.nextUid++}`, defId: 'shiv' });
    }
  }

  let drawCount = 5;
  if (combat.turn === 1 && hasRelic(state, 'bag_of_preparation')) drawCount += 2;
  if (combat.turn === 1 && hasRelic(state, 'ring_of_the_snake')) drawCount += 2;

  events.push({ type: 'TURN_STARTED', message: `第 ${combat.turn} 回合开始` });
  drawCards(state, catalog, drawCount, events);
  checkCombatVictory(state, catalog, events);
}

export function beginCombat(
  state: RunState,
  catalog: ContentCatalog,
  encounterId: string,
  roomType: 'monster' | 'elite' | 'boss',
  events: DomainEvent[],
  isBurningElite = false
): void {
  const encounter = catalog.encounters.find((e) => e.id === encounterId);
  if (!encounter) throw new Error(`Encounter not found: ${encounterId}`);

  const enemies = encounter.enemies.map((eId) => spawnEnemyInstance(state, catalog, eId));

  if (isBurningElite) {
    const buffRoll = nextInt(state.rng, 'ai', 0, 3);
    for (const en of enemies) {
      if (buffRoll === 0) {
        addStatus(en.statuses, 'strength', state.act >= 2 ? 3 : 2);
      } else if (buffRoll === 1) {
        en.block += state.act >= 2 ? 12 : 8;
        addStatus(en.statuses, 'artifact', 2);
      } else if (buffRoll === 2) {
        en.maxHp = Math.round(en.maxHp * 1.25);
        en.hp = en.maxHp;
      } else {
        addStatus(en.statuses, 'ritual', 2);
      }
    }
    const buffNames = ['狂怒之力', '秘银护盾', '巨兽体魄', '鲜血仪式'];
    addLog(state, `🔥 遭遇绿钥匙守护者【烈焰精英 · ${buffNames[buffRoll]}】！`);
  }

  if (roomType === 'elite' && hasRelic(state, 'preserved_insect')) {
    for (const en of enemies) {
      en.hp = Math.max(1, Math.floor(en.hp * 0.75));
    }
  }
  if (hasRelic(state, 'philosophers_stone')) {
    for (const en of enemies) {
      addStatus(en.statuses, 'strength', 1);
    }
  }

  const maxEnergy =
    3 +
    (hasRelic(state, 'cursed_key') ? 1 : 0) +
    (hasRelic(state, 'sozu') ? 1 : 0) +
    (hasRelic(state, 'velvet_choker') ? 1 : 0) +
    (hasRelic(state, 'philosophers_stone') ? 1 : 0) +
    (hasRelic(state, 'ectoplasm') ? 1 : 0);

  const deckCopy: CardInstance[] = state.masterDeck.map((c) => ({
    uid: `c_${state.nextUid++}`,
    defId: c.defId,
  }));
  const shuffled = shuffleArray(state.rng, 'shuffle', deckCopy);
  const innates = shuffled.filter((c) => catalog.cards[c.defId]?.innate);
  const others = shuffled.filter((c) => !catalog.cards[c.defId]?.innate);
  const drawPile = [...others, ...innates];

  for (const r of state.relics) {
    if (r.id === 'akabeko' || r.id === 'red_skull') {
      r.usedThisCombat = false;
    }
  }

  const playerStatuses: StatusMap = {};
  if (hasRelic(state, 'vajra')) addStatus(playerStatuses, 'strength', 1);
  if (hasRelic(state, 'oddly_smooth_stone')) addStatus(playerStatuses, 'dexterity', 1);
  if (hasRelic(state, 'bronze_scales')) addStatus(playerStatuses, 'thorns', 3);
  if (hasRelic(state, 'data_disk')) addStatus(playerStatuses, 'focus', 1);

  const charDef = catalog.characters[state.characterId];
  const baseOrbSlots =
    (charDef?.orbSlots ?? (state.characterId === 'defect' ? 3 : 0)) +
    (hasRelic(state, 'runic_capacitor') ? 3 : 0);

  state.phase = 'combat';
  state.combat = {
    encounterId,
    roomType,
    isBurningElite,
    turn: 0,
    energy: maxEnergy,
    maxEnergy,
    playerBlock: 0,
    playerStatuses,
    orbSlots: Math.min(10, baseOrbSlots),
    orbs: [],
    drawPile,
    hand: [],
    discardPile: [],
    exhaustPile: [],
    enemies,
    pendingChoice: null,
    hpLostThisCombat: 0,
    attacksPlayedThisTurn: 0,
    cardsPlayedThisTurn: 0,
    echoedCardsThisTurn: 0,
  };

  addLog(state, `遭遇战斗：【${encounter.name}】（第 ${state.act} 幕${state.ascension > 0 ? ` · 进阶 ${state.ascension}` : ''}）！`);

  if (hasRelic(state, 'blood_vial')) {
    state.hp = Math.min(state.maxHp, state.hp + 2);
  }
  if (roomType === 'boss' && hasRelic(state, 'pantograph')) {
    state.hp = Math.min(state.maxHp, state.hp + 25);
  }
  if (hasRelic(state, 'bag_of_marbles')) {
    for (const en of enemies) {
      addStatus(en.statuses, 'vulnerable', 1);
    }
  }
  if (hasRelic(state, 'cracked_core')) {
    if (state.combat.orbSlots === 0) state.combat.orbSlots = 3;
    channelOrb(state, catalog, 'lightning', events);
  }
  if (hasRelic(state, 'symbiotic_virus')) {
    if (state.combat.orbSlots === 0) state.combat.orbSlots = 3;
    channelOrb(state, catalog, 'dark', events);
  }
  syncRedSkull(state);

  startPlayerTurn(state, catalog, events);
}

export function executeEffects(
  state: RunState,
  catalog: ContentCatalog,
  effects: EffectAtom[],
  targetEnemyUid: string | undefined,
  sourceCardUid: string | undefined,
  isAttackCard: boolean,
  events: DomainEvent[]
): void {
  const combat = state.combat;
  if (!combat) return;

  const relicIds = new Set(state.relics.map((r) => r.id));
  const penNib = state.relics.find((r) => r.id === 'pen_nib');
  const penNibReady = Boolean(isAttackCard && penNib && penNib.counter === 9);
  const akabeko = state.relics.find((r) => r.id === 'akabeko');
  const isFirstAttack = Boolean(isAttackCard && akabeko && !akabeko.usedThisCombat);

  let attackConsumedModifiers = false;

  const resolveSingleTarget = (): EnemyInstance | undefined => {
    const alive = livingEnemies(combat);
    return alive.find((e) => e.uid === targetEnemyUid) ?? alive[0];
  };

  for (const eff of effects) {
    if (state.phase !== 'combat' || !state.combat) break;

    switch (eff.kind) {
      case 'damage': {
        let rawBase = eff.amount;
        if (eff.useCurrentBlock) rawBase = combat.playerBlock;
        if (eff.bonusPerStrikeInDeck) {
          rawBase += eff.bonusPerStrikeInDeck * countStrikesInCombatOrDeck(state, catalog);
        }
        const singleTarget = resolveSingleTarget();
        let hits = eff.hits ?? 1;
        if (eff.doubleHitsIfPoisoned && singleTarget && (singleTarget.statuses.poison ?? 0) > 0) {
          hits *= 2;
        }
        const targets = eff.allEnemies
          ? livingEnemies(combat)
          : ([singleTarget].filter(Boolean) as EnemyInstance[]);
        for (let h = 0; h < hits; h++) {
          for (const en of targets) {
            if (en.hp <= 0) continue;
            const hitDmg = computeSingleAttackDamage({
              base: rawBase,
              playerStatuses: combat.playerStatuses,
              enemyStatuses: en.statuses,
              relicIds,
              penNibReady,
              isFirstAttackOfCombat: isFirstAttack,
              strengthMultiplier: eff.strengthMultiplier,
              isShiv: eff.isShiv,
            });
            const hpLoss = applyAttackHitToEnemy(state, catalog, en, hitDmg, events);
            if (eff.lifesteal && hpLoss > 0) {
              state.hp = Math.min(state.maxHp, state.hp + hpLoss);
              syncRedSkull(state);
            }
            if (eff.feedMaxHp && en.hp <= 0) {
              state.maxHp += eff.feedMaxHp;
              state.hp = Math.min(state.maxHp, state.hp + eff.feedMaxHp);
            }
          }
        }
        attackConsumedModifiers = true;
        break;
      }

      case 'finisher_damage': {
        const target = resolveSingleTarget();
        const hits = combat.attacksPlayedThisTurn;
        if (target && hits > 0) {
          for (let h = 0; h < hits; h++) {
            if (target.hp <= 0) break;
            const hitDmg = computeSingleAttackDamage({
              base: eff.amount,
              playerStatuses: combat.playerStatuses,
              enemyStatuses: target.statuses,
              relicIds,
              penNibReady,
              isFirstAttackOfCombat: isFirstAttack,
            });
            applyAttackHitToEnemy(state, catalog, target, hitDmg, events);
          }
        }
        attackConsumedModifiers = true;
        break;
      }

      case 'fiend_fire': {
        const target = resolveSingleTarget();
        const others = combat.hand.filter((c) => c.uid !== sourceCardUid);
        combat.hand = combat.hand.filter((c) => c.uid === sourceCardUid);
        for (const c of others) {
          exhaustCardInstance(state, catalog, c, events);
        }
        if (target && others.length > 0) {
          for (let h = 0; h < others.length; h++) {
            if (target.hp <= 0) break;
            const hitDmg = computeSingleAttackDamage({
              base: eff.baseDamagePerCard,
              playerStatuses: combat.playerStatuses,
              enemyStatuses: target.statuses,
              relicIds,
              penNibReady,
              isFirstAttackOfCombat: isFirstAttack,
            });
            applyAttackHitToEnemy(state, catalog, target, hitDmg, events);
          }
        }
        attackConsumedModifiers = true;
        break;
      }

      case 'second_wind': {
        const nonAttacks = combat.hand.filter(
          (c) => c.uid !== sourceCardUid && catalog.cards[c.defId]?.type !== 'attack'
        );
        combat.hand = combat.hand.filter(
          (c) => c.uid === sourceCardUid || catalog.cards[c.defId]?.type === 'attack'
        );
        const perCardBlock = computePlayerBlockGain(eff.blockPerNonAttack, combat.playerStatuses);
        for (const c of nonAttacks) {
          exhaustCardInstance(state, catalog, c, events);
          combat.playerBlock += perCardBlock;
        }
        break;
      }

      case 'calculated_gamble': {
        const others = combat.hand.filter((c) => c.uid !== sourceCardUid);
        if (others.length > 0) {
          combat.hand = combat.hand.filter((c) => c.uid === sourceCardUid);
          combat.discardPile.push(...others);
          drawCards(state, catalog, others.length, events);
        }
        break;
      }

      case 'dropkick_combo': {
        const target = resolveSingleTarget();
        if (target && (target.statuses.vulnerable ?? 0) > 0) {
          combat.energy += 1;
          drawCards(state, catalog, 1, events);
        }
        break;
      }

      case 'block': {
        const blk = computePlayerBlockGain(eff.amount, combat.playerStatuses);
        combat.playerBlock += blk;
        events.push({ type: 'BLOCK_GAINED', message: `获得 ${blk} 点格挡` });
        break;
      }

      case 'apply_status': {
        const bonus =
          eff.status === 'poison' && eff.target !== 'self' && hasRelic(state, 'snecko_skull')
            ? 1
            : 0;
        const amt = eff.amount + bonus;
        if (eff.target === 'self') {
          addStatus(combat.playerStatuses, eff.status, amt);
        } else if (eff.target === 'all_enemies') {
          for (const en of livingEnemies(combat)) {
            addStatus(en.statuses, eff.status, amt);
          }
        } else {
          const target = resolveSingleTarget();
          if (target) addStatus(target.statuses, eff.status, amt);
        }
        events.push({ type: 'STATUS_APPLIED', message: `施加状态 ${eff.status} (${amt})` });
        break;
      }

      case 'multiply_status': {
        if (eff.target === 'self') {
          const cur = combat.playerStatuses[eff.status] ?? 0;
          if (cur !== 0) combat.playerStatuses[eff.status] = cur * eff.factor;
        } else {
          const target = resolveSingleTarget();
          if (target) {
            const cur = target.statuses[eff.status] ?? 0;
            if (cur !== 0) {
              const extra = cur * (eff.factor - 1) + (eff.status === 'poison' && hasRelic(state, 'snecko_skull') ? 1 : 0);
              addStatus(target.statuses, eff.status, extra);
            }
          }
        }
        break;
      }

      case 'draw':
        drawCards(state, catalog, eff.count, events);
        break;

      case 'compile_driver_draw': {
        const uniqueTypes = new Set(combat.orbs.map((o) => o.type)).size;
        if (uniqueTypes > 0) drawCards(state, catalog, uniqueTypes, events);
        break;
      }

      case 'gain_energy':
        combat.energy += eff.amount;
        break;

      case 'lose_hp':
        applyPlayerSelfHpLoss(state, eff.amount, '卡牌代价', events);
        break;

      case 'heal':
        state.hp = Math.min(state.maxHp, state.hp + eff.amount);
        syncRedSkull(state);
        break;

      case 'add_card': {
        for (let i = 0; i < eff.count; i++) {
          const inst: CardInstance = { uid: `c_${state.nextUid++}`, defId: eff.cardId };
          if (eff.destination === 'hand' && combat.hand.length < 10) {
            combat.hand.push(inst);
          } else if (eff.destination === 'draw_random') {
            const pos = nextInt(state.rng, 'shuffle', 0, combat.drawPile.length);
            combat.drawPile.splice(pos, 0, inst);
          } else {
            combat.discardPile.push(inst);
          }
        }
        break;
      }

      case 'channel_orb': {
        if (combat.orbSlots === 0) combat.orbSlots = 1;
        for (let i = 0; i < eff.count; i++) {
          channelOrb(state, catalog, eff.orbType, events);
        }
        break;
      }

      case 'evoke_orb': {
        if (eff.allOrbs) {
          while (combat.orbs.length > 0) {
            evokeFrontOrb(state, catalog, eff.times, events);
          }
        } else {
          evokeFrontOrb(state, catalog, eff.times, events);
        }
        break;
      }

      case 'increase_orb_slots':
        combat.orbSlots = Math.min(10, combat.orbSlots + eff.amount);
        break;

      case 'consume_orb_slot_for_focus':
        addStatus(combat.playerStatuses, 'focus', eff.focusGain);
        if (combat.orbSlots > 0) {
          combat.orbSlots -= 1;
          while (combat.orbs.length > combat.orbSlots) {
            combat.orbs.pop();
          }
        }
        break;

      case 'choice_discard_hand': {
        const candidates = combat.hand.filter((c) => c.uid !== sourceCardUid);
        if (candidates.length === 0) break;
        if (eff.random || candidates.length <= eff.count) {
          const toDiscard = eff.random
            ? shuffleArray(state.rng, 'shuffle', candidates).slice(0, eff.count)
            : candidates;
          const uidSet = new Set(toDiscard.map((c) => c.uid));
          combat.hand = combat.hand.filter((c) => !uidSet.has(c.uid));
          combat.discardPile.push(...toDiscard);
        } else {
          combat.pendingChoice = {
            kind: 'discard_hand',
            prompt: `请选择 ${eff.count} 张手牌弃置`,
            minSelect: eff.count,
            maxSelect: eff.count,
            candidateUids: candidates.map((c) => c.uid),
          };
          events.push({ type: 'CHOICE_REQUESTED', message: combat.pendingChoice.prompt });
        }
        break;
      }

      case 'choice_exhaust_hand': {
        const candidates = combat.hand.filter((c) => c.uid !== sourceCardUid);
        if (candidates.length === 0) break;
        if (eff.random || candidates.length <= eff.count) {
          const toExhaust = eff.random
            ? shuffleArray(state.rng, 'shuffle', candidates).slice(0, eff.count)
            : candidates;
          const uidSet = new Set(toExhaust.map((c) => c.uid));
          combat.hand = combat.hand.filter((c) => !uidSet.has(c.uid));
          for (const c of toExhaust) {
            exhaustCardInstance(state, catalog, c, events);
            if (eff.blockPerCard) {
              combat.playerBlock += computePlayerBlockGain(eff.blockPerCard, combat.playerStatuses);
            }
            if (eff.drawPerCard) {
              drawCards(state, catalog, eff.drawPerCard, events);
            }
          }
        } else {
          combat.pendingChoice = {
            kind: 'exhaust_hand',
            prompt: `请选择 ${eff.count} 张手牌消耗`,
            minSelect: eff.count,
            maxSelect: eff.count,
            candidateUids: candidates.map((c) => c.uid),
            blockPerCard: eff.blockPerCard ?? 0,
            drawPerCard: eff.drawPerCard ?? 0,
          };
          events.push({ type: 'CHOICE_REQUESTED', message: combat.pendingChoice.prompt });
        }
        break;
      }

      case 'choice_upgrade_hand': {
        const upgradeable = combat.hand.filter(
          (c) => c.uid !== sourceCardUid && Boolean(catalog.cards[c.defId]?.upgradesTo)
        );
        if (upgradeable.length === 0) break;
        if (eff.allHand || upgradeable.length <= eff.count) {
          for (const c of upgradeable) {
            const nextDef = catalog.cards[c.defId]?.upgradesTo;
            if (nextDef) c.defId = nextDef;
          }
        } else {
          combat.pendingChoice = {
            kind: 'upgrade_hand',
            prompt: `请选择 ${eff.count} 张手牌在本场战斗中升级`,
            minSelect: eff.count,
            maxSelect: eff.count,
            candidateUids: upgradeable.map((c) => c.uid),
          };
          events.push({ type: 'CHOICE_REQUESTED', message: combat.pendingChoice.prompt });
        }
        break;
      }

      case 'choice_discard_to_draw_top': {
        if (combat.discardPile.length === 0) break;
        if (combat.discardPile.length <= eff.count) {
          const moved = combat.discardPile.splice(0, combat.discardPile.length);
          combat.drawPile.push(...moved);
        } else {
          combat.pendingChoice = {
            kind: 'discard_to_draw_top',
            prompt: `请从弃牌堆选择 ${eff.count} 张牌放到抽牌堆顶`,
            minSelect: eff.count,
            maxSelect: eff.count,
            candidateUids: combat.discardPile.map((c) => c.uid),
          };
          events.push({ type: 'CHOICE_REQUESTED', message: combat.pendingChoice.prompt });
        }
        break;
      }

      case 'choice_seek_draw_pile': {
        if (combat.drawPile.length === 0) break;
        if (combat.drawPile.length <= eff.count) {
          while (combat.drawPile.length > 0 && combat.hand.length < 10) {
            combat.hand.push(combat.drawPile.pop()!);
          }
        } else {
          combat.pendingChoice = {
            kind: 'seek_draw',
            prompt: `请从抽牌堆检索 ${eff.count} 张牌置入手牌`,
            minSelect: Math.min(eff.count, combat.drawPile.length),
            maxSelect: Math.min(eff.count, combat.drawPile.length),
            candidateUids: combat.drawPile.map((c) => c.uid),
          };
          events.push({ type: 'CHOICE_REQUESTED', message: combat.pendingChoice.prompt });
        }
        break;
      }
    }
  }

  if (attackConsumedModifiers) {
    delete combat.playerStatuses.vigor;
    if (akabeko && !akabeko.usedThisCombat) akabeko.usedThisCombat = true;
    if (penNib) penNib.counter = ((penNib.counter ?? 0) + 1) % 10;
  }
}

export function playCardCommand(
  inputState: RunState,
  catalog: ContentCatalog,
  cardUid: string,
  targetEnemyUid?: string
): { ok: boolean; error?: string; state: RunState; events: DomainEvent[] } {
  const combat = inputState.combat;
  if (inputState.phase !== 'combat' || !combat) {
    return { ok: false, error: '当前不在战斗阶段', state: inputState, events: [] };
  }
  if (combat.pendingChoice) {
    return { ok: false, error: '存在待完成的卡牌选择', state: inputState, events: [] };
  }

  const handIndex = combat.hand.findIndex((c) => c.uid === cardUid);
  if (handIndex < 0) return { ok: false, error: '手牌中不存在该卡牌', state: inputState, events: [] };
  const card = combat.hand[handIndex]!;
  const def = catalog.cards[card.defId];
  if (!def || def.cost < 0) return { ok: false, error: '该卡牌不可打出', state: inputState, events: [] };
  if ((combat.playerStatuses.entangled ?? 0) > 0 && def.type === 'attack') {
    return { ok: false, error: '被缠绕时无法打出攻击牌', state: inputState, events: [] };
  }
  if (hasRelic(inputState, 'velvet_choker') && combat.cardsPlayedThisTurn >= 6) {
    return { ok: false, error: '天鹅绒颈圈限制每回合最多打出 6 张牌', state: inputState, events: [] };
  }

  const cost = getEffectiveCardCost(card, def, combat);
  if (cost > combat.energy) return { ok: false, error: '能量不足', state: inputState, events: [] };

  if (def.target === 'enemy') {
    const alive = livingEnemies(combat);
    if (alive.length > 1 && (!targetEnemyUid || !alive.some((e) => e.uid === targetEnemyUid))) {
      return { ok: false, error: '场上有多名敌人，请指定目标敌人', state: inputState, events: [] };
    }
  }

  const state = cloneState(inputState);
  const cState = state.combat!;
  const events: DomainEvent[] = [];

  const [playedCard] = cState.hand.splice(handIndex, 1);
  if (!playedCard) return { ok: false, error: '移除手牌失败', state: inputState, events: [] };

  cState.energy -= cost;
  cState.cardsPlayedThisTurn += 1;
  state.stats.cardsPlayed += 1;
  addLog(state, `打出【${def.name}】。`);
  events.push({ type: 'CARD_PLAYED', message: `打出 ${def.name}` });

  if ((cState.playerStatuses.after_image ?? 0) > 0) {
    cState.playerBlock += cState.playerStatuses.after_image!;
  }

  let forceTimeWarpEndTurn = false;
  let beatOfDeathTotal = 0;
  for (const en of livingEnemies(cState)) {
    if (def.type === 'skill' && (en.statuses.enrage ?? 0) > 0) {
      addStatus(en.statuses, 'strength', en.statuses.enrage!);
      addLog(state, `${en.name} 触发【激怒】，力量 +${en.statuses.enrage}！`);
    }
    if (def.type === 'power' && (en.statuses.curiosity ?? 0) > 0) {
      addStatus(en.statuses, 'strength', en.statuses.curiosity!);
    }
    if ((en.statuses.slow ?? 0) > 0) {
      en.statuses.slow_stacks = (en.statuses.slow_stacks ?? 0) + 1;
    }
    if ((en.statuses.beat_of_death ?? 0) > 0) {
      beatOfDeathTotal += en.statuses.beat_of_death!;
    }
    if (en.statuses.time_warp !== undefined) {
      const nextCount = (en.statuses.time_warp ?? 0) + 1;
      if (nextCount >= 12) {
        en.statuses.time_warp = 1;
        addStatus(en.statuses, 'strength', 2);
        forceTimeWarpEndTurn = true;
        addLog(state, `⏳【时间扭曲】累计打出 12 张牌！${en.name} 获得 2 点力量并终结你的回合！`);
      } else {
        en.statuses.time_warp = nextCount;
      }
    }
  }

  let repeatCount = 1;
  if (cState.echoedCardsThisTurn < (cState.playerStatuses.echo_form ?? 0)) {
    cState.echoedCardsThisTurn += 1;
    repeatCount += 1;
  }
  if (def.type === 'attack' && (cState.playerStatuses.double_tap ?? 0) > 0) {
    repeatCount += 1;
    const rem = (cState.playerStatuses.double_tap ?? 1) - 1;
    if (rem <= 0) delete cState.playerStatuses.double_tap;
    else cState.playerStatuses.double_tap = rem;
  }

  for (let r = 0; r < repeatCount; r++) {
    if (state.phase !== 'combat') break;
    executeEffects(
      state,
      catalog,
      def.effects,
      targetEnemyUid,
      playedCard.uid,
      def.type === 'attack',
      events
    );
  }

  if (def.type === 'attack' && state.phase === 'combat' && state.combat) {
    cState.attacksPlayedThisTurn += 1;
    if (cState.attacksPlayedThisTurn % 3 === 0) {
      if (hasRelic(state, 'shuriken')) addStatus(cState.playerStatuses, 'strength', 1);
      if (hasRelic(state, 'kunai')) addStatus(cState.playerStatuses, 'dexterity', 1);
      if (hasRelic(state, 'ornamental_fan')) cState.playerBlock += 4;
    }
  }

  // Corrupt Heart Beat of Death triggers after card resolves (so block gained on the card protects you!)
  if (beatOfDeathTotal > 0 && state.phase === 'combat' && state.combat && livingEnemies(cState).length > 0) {
    let pulse = (cState.playerStatuses.intangible ?? 0) > 0 ? 1 : beatOfDeathTotal;
    if (cState.playerBlock > 0) {
      const abs = Math.min(cState.playerBlock, pulse);
      cState.playerBlock -= abs;
      pulse -= abs;
    }
    if (pulse > 0) {
      applyPlayerSelfHpLoss(state, pulse, '💓【死亡律动】', events);
    }
  }

  if (state.phase === 'combat' && state.combat) {
    if (def.type === 'power') {
      // dissolves
    } else if (def.exhaust) {
      exhaustCardInstance(state, catalog, playedCard, events);
    } else {
      delete playedCard.costOverrideThisTurn;
      state.combat.discardPile.push(playedCard);
    }
    const won = checkCombatVictory(state, catalog, events);
    if (!won && forceTimeWarpEndTurn && !state.combat?.pendingChoice) {
      return endTurnCommand(state, catalog);
    }
  }

  return { ok: true, state, events };
}

export function submitPendingChoiceCommand(
  inputState: RunState,
  catalog: ContentCatalog,
  selectedUids: string[]
): { ok: boolean; error?: string; state: RunState; events: DomainEvent[] } {
  const combat = inputState.combat;
  if (inputState.phase !== 'combat' || !combat || !combat.pendingChoice) {
    return { ok: false, error: '当前没有挂起的手牌/牌堆选择', state: inputState, events: [] };
  }
  const choice = combat.pendingChoice;
  const unique = Array.from(new Set(selectedUids));
  if (unique.length < choice.minSelect || unique.length > choice.maxSelect) {
    return {
      ok: false,
      error: `需要选择 ${choice.minSelect} 张牌，实际收到 ${unique.length} 张`,
      state: inputState,
      events: [],
    };
  }
  const candidateSet = new Set(choice.candidateUids);
  if (!unique.every((id) => candidateSet.has(id))) {
    return { ok: false, error: '所选卡牌不在合法候选列表中', state: inputState, events: [] };
  }

  const state = cloneState(inputState);
  const cState = state.combat!;
  const events: DomainEvent[] = [];
  const chosenSet = new Set(unique);
  cState.pendingChoice = null;

  if (choice.kind === 'discard_hand') {
    const picked = cState.hand.filter((c) => chosenSet.has(c.uid));
    cState.hand = cState.hand.filter((c) => !chosenSet.has(c.uid));
    cState.discardPile.push(...picked);
  } else if (choice.kind === 'exhaust_hand') {
    const picked = cState.hand.filter((c) => chosenSet.has(c.uid));
    cState.hand = cState.hand.filter((c) => !chosenSet.has(c.uid));
    for (const c of picked) {
      exhaustCardInstance(state, catalog, c, events);
      if (choice.blockPerCard > 0) {
        cState.playerBlock += computePlayerBlockGain(choice.blockPerCard, cState.playerStatuses);
      }
      if (choice.drawPerCard > 0) {
        drawCards(state, catalog, choice.drawPerCard, events);
      }
    }
  } else if (choice.kind === 'upgrade_hand') {
    for (const c of cState.hand) {
      if (chosenSet.has(c.uid)) {
        const nextDef = catalog.cards[c.defId]?.upgradesTo;
        if (nextDef) c.defId = nextDef;
      }
    }
  } else if (choice.kind === 'discard_to_draw_top') {
    const picked = cState.discardPile.filter((c) => chosenSet.has(c.uid));
    cState.discardPile = cState.discardPile.filter((c) => !chosenSet.has(c.uid));
    cState.drawPile.push(...picked);
  } else if (choice.kind === 'seek_draw') {
    const picked = cState.drawPile.filter((c) => chosenSet.has(c.uid));
    cState.drawPile = shuffleArray(
      state.rng,
      'shuffle',
      cState.drawPile.filter((c) => !chosenSet.has(c.uid))
    );
    for (const p of picked) {
      if (cState.hand.length < 10) cState.hand.push(p);
      else cState.discardPile.push(p);
    }
  }

  checkCombatVictory(state, catalog, events);
  return { ok: true, state, events };
}

export function usePotionCommand(
  inputState: RunState,
  catalog: ContentCatalog,
  slotIndex: number,
  targetEnemyUid?: string
): { ok: boolean; error?: string; state: RunState; events: DomainEvent[] } {
  const potionId = inputState.potions[slotIndex];
  if (!potionId) return { ok: false, error: '该药水栏为空', state: inputState, events: [] };
  const pDef = catalog.potions[potionId];
  if (!pDef) return { ok: false, error: '未知药水', state: inputState, events: [] };
  if (pDef.combatOnly && (inputState.phase !== 'combat' || !inputState.combat)) {
    return { ok: false, error: '该药水仅可在战斗中使用', state: inputState, events: [] };
  }
  if (inputState.combat?.pendingChoice) {
    return { ok: false, error: '请先完成当前手牌选择', state: inputState, events: [] };
  }

  const state = cloneState(inputState);
  const events: DomainEvent[] = [];
  state.potions[slotIndex] = null;
  addLog(state, `使用了【${pDef.name}】！`);
  events.push({ type: 'POTION_USED', message: `使用 ${pDef.name}` });

  if (state.phase === 'combat' && state.combat) {
    const cState = state.combat;
    for (const eff of pDef.effects) {
      if (eff.kind === 'damage') {
        const targets = eff.allEnemies
          ? livingEnemies(cState)
          : ([livingEnemies(cState).find((e) => e.uid === targetEnemyUid) ?? livingEnemies(cState)[0]].filter(Boolean) as EnemyInstance[]);
        for (const en of targets) {
          applyNonAttackDamageToEnemy(state, catalog, en, eff.amount, false, events);
        }
      } else if (eff.kind === 'block') {
        cState.playerBlock += eff.amount;
      } else {
        executeEffects(state, catalog, [eff], targetEnemyUid, undefined, false, events);
      }
    }
    checkCombatVictory(state, catalog, events);
  }

  return { ok: true, state, events };
}

export function endTurnCommand(
  inputState: RunState,
  catalog: ContentCatalog
): { ok: boolean; error?: string; state: RunState; events: DomainEvent[] } {
  if (inputState.phase !== 'combat' || !inputState.combat) {
    return { ok: false, error: '当前不在战斗阶段', state: inputState, events: [] };
  }
  if (inputState.combat.pendingChoice) {
    return { ok: false, error: '请先完成当前卡牌选择再结束回合', state: inputState, events: [] };
  }

  const state = cloneState(inputState);
  const combat = state.combat!;
  const events: DomainEvent[] = [{ type: 'TURN_ENDED', message: `第 ${combat.turn} 回合结束` }];

  if (combat.orbs.length > 0) {
    if (hasRelic(state, 'gold_plated_cables') && combat.orbs[0] && combat.orbs[0].type !== 'plasma') {
      triggerSingleOrbPassive(state, catalog, combat.orbs[0], false, events);
    }
    for (const orb of combat.orbs) {
      if (orb.type !== 'plasma') {
        triggerSingleOrbPassive(state, catalog, orb, false, events);
      }
    }
  }

  if ((combat.playerStatuses.metallicize ?? 0) > 0) combat.playerBlock += combat.playerStatuses.metallicize!;
  if ((combat.playerStatuses.plated_armor ?? 0) > 0) combat.playerBlock += combat.playerStatuses.plated_armor!;
  if (combat.playerBlock === 0 && hasRelic(state, 'orichalcum')) combat.playerBlock += 6;
  if ((combat.playerStatuses.combust ?? 0) > 0) {
    const comb = combat.playerStatuses.combust!;
    applyPlayerSelfHpLoss(state, 1, '【自燃】', events);
    if (state.phase !== 'combat') return { ok: true, state, events };
    for (const en of livingEnemies(combat)) {
      applyNonAttackDamageToEnemy(state, catalog, en, comb, false, events);
    }
  }
  if ((combat.playerStatuses.regen ?? 0) > 0) {
    const rg = combat.playerStatuses.regen!;
    state.hp = Math.min(state.maxHp, state.hp + rg);
    syncRedSkull(state);
    if (rg <= 1) delete combat.playerStatuses.regen;
    else combat.playerStatuses.regen = rg - 1;
  }
  if ((combat.playerStatuses.lose_strength_eot ?? 0) > 0) {
    const lose = combat.playerStatuses.lose_strength_eot!;
    delete combat.playerStatuses.lose_strength_eot;
    addStatus(combat.playerStatuses, 'strength', -lose);
  }

  const handSnapshot = [...combat.hand];
  combat.hand = [];
  for (const c of handSnapshot) {
    const def = catalog.cards[c.defId];
    if (def?.endOfTurnAutoEffect?.kind === 'burn_damage') {
      const dmg = def.endOfTurnAutoEffect.amount;
      const blocked = Math.min(combat.playerBlock, dmg);
      combat.playerBlock -= blocked;
      const rem = dmg - blocked;
      if (rem > 0) {
        applyPlayerSelfHpLoss(state, rem, `【${def.name}】灼烧`, events);
        if (state.phase !== 'combat') return { ok: true, state, events };
      }
    } else if (def?.endOfTurnAutoEffect?.kind === 'regret_lose_hp_per_hand') {
      applyPlayerSelfHpLoss(state, handSnapshot.length, '【悔恨】', events);
      if (state.phase !== 'combat') return { ok: true, state, events };
    }

    delete c.costOverrideThisTurn;
    if (def?.ethereal) {
      exhaustCardInstance(state, catalog, c, events);
    } else {
      combat.discardPile.push(c);
    }
  }

  if (checkCombatVictory(state, catalog, events)) {
    return { ok: true, state, events };
  }

  for (const st of ['weak', 'frail', 'entangled'] as StatusId[]) {
    if ((combat.playerStatuses[st] ?? 0) > 0) {
      combat.playerStatuses[st]! -= 1;
      if (combat.playerStatuses[st]! <= 0) delete combat.playerStatuses[st];
    }
  }

  const currentEnemies = [...combat.enemies];
  for (const enemy of currentEnemies) {
    if (enemy.hp <= 0 || enemy.escaped) continue;
    delete enemy.statuses.slow_stacks;

    if ((enemy.statuses.poison ?? 0) > 0) {
      const pDmg = enemy.statuses.poison!;
      enemy.statuses.poison! -= 1;
      if (enemy.statuses.poison! <= 0) delete enemy.statuses.poison;
      addLog(state, `☠ ${enemy.name} 受到 ${pDmg} 点中毒伤害！`);
      applyNonAttackDamageToEnemy(state, catalog, enemy, pDmg, true, events);
      if (enemy.hp <= 0) continue;
    }

    if ((enemy.statuses.intangible ?? 0) > 0) {
      enemy.statuses.intangible! -= 1;
      if (enemy.statuses.intangible! <= 0) delete enemy.statuses.intangible;
    }

    enemy.block = 0;
    const move = enemy.currentMove;
    const eDef = catalog.enemies[enemy.defId];

    if (move.intent === 'split' && eDef?.splitAtHalfHpInto) {
      const splitHp = enemy.hp;
      const [childA, childB] = eDef.splitAtHalfHpInto;
      const idx = combat.enemies.findIndex((x) => x.uid === enemy.uid);
      const instA = spawnEnemyInstance(state, catalog, childA, splitHp);
      const instB = spawnEnemyInstance(state, catalog, childB, splitHp);
      if (idx >= 0) combat.enemies.splice(idx, 1, instA, instB);
      addLog(state, `${enemy.name} 分裂成了 2 只子体（各 ${splitHp} HP）！`);
      events.push({ type: 'ENEMY_SPLIT', message: `${enemy.name} 分裂` });
      continue;
    }

    if (move.escape) {
      enemy.escaped = true;
      continue;
    }

    if (move.clearSelfDebuffs) {
      for (const db of ['weak', 'vulnerable', 'poison'] as StatusId[]) {
        delete enemy.statuses[db];
      }
      if ((enemy.statuses.strength ?? 0) < 0) delete enemy.statuses.strength;
    }

    const ascBonus = eDef ? getAscensionEnemyDamageBonus(state.ascension ?? 0, eDef.tier) : 0;
    const rawBaseDmg = move.useDividerFormula
      ? Math.floor(state.hp / 12) + 1
      : move.damage !== undefined
        ? move.damage + (move.damage > 0 ? ascBonus : 0)
        : undefined;

    if (rawBaseDmg !== undefined && rawBaseDmg > 0 && move.intent !== 'stun') {
      const priorUses = move.escalateHitsPerUse
        ? enemy.moveHistory.filter((m) => m === move.id).length
        : 0;
      const hits = (move.hits ?? 1) + priorUses;
      const perHit = computeEnemyIntentDamage(rawBaseDmg, enemy.statuses, combat.playerStatuses);
      addLog(
        state,
        `${enemy.name} 施放【${move.name}】（${perHit}${hits > 1 ? ` × ${hits}` : ''} 伤害）！`
      );
      for (let h = 0; h < hits; h++) {
        if (state.phase !== 'combat' || enemy.hp <= 0) break;
        let incoming = perHit;
        if (combat.playerBlock > 0) {
          const absorbed = Math.min(combat.playerBlock, incoming);
          combat.playerBlock -= absorbed;
          incoming -= absorbed;
        }
        if (incoming > 0) {
          const loss = Math.min(state.hp, incoming);
          state.hp -= loss;
          state.stats.damageTaken += loss;
          combat.hpLostThisCombat += 1;
          if ((combat.playerStatuses.plated_armor ?? 0) > 0) {
            combat.playerStatuses.plated_armor! -= 1;
            if (combat.playerStatuses.plated_armor! <= 0) delete combat.playerStatuses.plated_armor;
          }
          syncRedSkull(state);
          if (state.hp <= 0) {
            state.hp = 0;
            state.phase = 'defeat';
            addLog(state, `被 ${enemy.name} 击败，攀登终结。`);
            events.push({ type: 'PLAYER_DEFEATED', message: `败于 ${enemy.name}` });
            return { ok: true, state, events };
          }
        }
        const thorns = combat.playerStatuses.thorns ?? 0;
        if (thorns > 0 && enemy.hp > 0) {
          applyNonAttackDamageToEnemy(state, catalog, enemy, thorns, false, events);
        }
      }
    } else {
      addLog(state, `${enemy.name} 使用了【${move.name}】。`);
    }

    if (enemy.hp <= 0) continue;

    if (move.block) enemy.block += move.block;
    if (move.stealGold && !hasRelic(state, 'ectoplasm')) {
      const stolen = Math.min(state.gold, move.stealGold);
      state.gold -= stolen;
    }
    if (move.selfStatuses) {
      for (const [st, val] of Object.entries(move.selfStatuses)) {
        if (val) {
          const scaledVal =
            st === 'enrage' && (state.ascension ?? 0) >= 18 ? val + 1 : val;
          addStatus(enemy.statuses, st as StatusId, scaledVal);
        }
      }
    }
    if (move.playerStatuses) {
      for (const [st, val] of Object.entries(move.playerStatuses)) {
        if (val) addStatus(combat.playerStatuses, st as StatusId, val);
      }
    }
    if (move.addCardsToDiscard) {
      for (let i = 0; i < move.addCardsToDiscard.count; i++) {
        combat.discardPile.push({
          uid: `c_${state.nextUid++}`,
          defId: move.addCardsToDiscard.cardId,
        });
      }
    }
    if (move.addCardsToDraw) {
      for (const entry of move.addCardsToDraw) {
        for (let i = 0; i < entry.count; i++) {
          const pos = nextInt(state.rng, 'shuffle', 0, combat.drawPile.length);
          combat.drawPile.splice(pos, 0, {
            uid: `c_${state.nextUid++}`,
            defId: entry.cardId,
          });
        }
      }
    }

    if ((enemy.statuses.ritual ?? 0) > 0 && enemy.turnCount > 0) {
      addStatus(enemy.statuses, 'strength', enemy.statuses.ritual!);
    }
    if ((enemy.statuses.asleep ?? 0) > 0) {
      enemy.statuses.asleep! -= 1;
      if (enemy.statuses.asleep! <= 0) delete enemy.statuses.asleep;
    }
    for (const st of ['vulnerable', 'weak'] as StatusId[]) {
      if ((enemy.statuses[st] ?? 0) > 0) {
        enemy.statuses[st]! -= 1;
        if (enemy.statuses[st]! <= 0) delete enemy.statuses[st];
      }
    }

    enemy.moveHistory.push(move.id);
    enemy.turnCount += 1;
    if (eDef) {
      if (eDef.id === 'byrd' && !enemy.statuses.flight && move.intent === 'stun') {
        enemy.statuses.flight = 3;
      }
      enemy.currentMove = chooseEnemyMove(state, eDef, enemy);
    }
  }

  if ((combat.playerStatuses.vulnerable ?? 0) > 0) {
    combat.playerStatuses.vulnerable! -= 1;
    if (combat.playerStatuses.vulnerable! <= 0) delete combat.playerStatuses.vulnerable;
  }

  if (!checkCombatVictory(state, catalog, events)) {
    startPlayerTurn(state, catalog, events);
  }

  return { ok: true, state, events };
}

export function checkCombatVictory(
  state: RunState,
  catalog: ContentCatalog,
  events: DomainEvent[]
): boolean {
  const combat = state.combat;
  if (!combat || state.phase !== 'combat') return false;
  if (livingEnemies(combat).length > 0) return false;

  const roomType = combat.roomType;
  const wasBurningElite = Boolean(combat.isBurningElite);
  if (roomType === 'elite') state.stats.elitesSlain += 1;
  if (roomType === 'boss') state.stats.bossesSlain += 1;

  if (state.hp > 0 && state.hp <= Math.floor(state.maxHp * 0.5) && hasRelic(state, 'meat_on_the_bone')) {
    state.hp = Math.min(state.maxHp, state.hp + 12);
  }
  if (state.hp > 0 && hasRelic(state, 'burning_blood')) {
    state.hp = Math.min(state.maxHp, state.hp + 6);
  }

  state.combat = null;

  if (roomType === 'boss') {
    events.push({ type: 'BOSS_DEFEATED', message: `第 ${state.act} 幕首领已被讨伐` });

    if (state.act === 4) {
      state.stats.trueEndingCleared = true;
      state.phase = 'victory';
      addLog(state, '👑 弑心壮举！你彻底击碎了【腐化之心】，达成了尖塔真结局！');
      return true;
    }

    if (state.act === 3) {
      if (state.keys.ruby && state.keys.emerald && state.keys.sapphire) {
        const healMissing = Math.floor((state.maxHp - state.hp) * 0.8);
        state.hp = Math.min(state.maxHp, state.hp + healMissing);
        const heartEnc =
          catalog.encounters.find((e) => e.act === 4 && e.pool === 'boss')?.id ?? 'boss_corrupt_heart';
        state.act = 4;
        state.map = generateAct4Map(heartEnc);
        state.currentNodeId = null;
        state.visitedNodeIds = [];
        state.phase = 'map';
        addLog(state, '🔑 红、绿、蓝三枚圣钥发生强烈共鸣！第 4 幕【终焉核心】之门已为你敞开！');
        events.push({ type: 'ACT_ADVANCED', message: '开启第 4 幕终焉核心' });
        return true;
      }
      state.phase = 'victory';
      addLog(state, '🏆 击败了第 3 幕终极首领！成功征服三幕高塔（集齐三色圣钥即可解锁第 4 幕真结局）！');
      return true;
    }

    const healPct = (state.ascension ?? 0) >= 5 ? 0.65 : 0.75;
    const healMissing = Math.floor((state.maxHp - state.hp) * healPct);
    state.hp = Math.min(state.maxHp, state.hp + healMissing);
    const owned = new Set(state.relics.map((r) => r.id));
    const bossPool = shuffleArray(
      state.rng,
      'rewards',
      Object.values(catalog.relics).filter(
        (r) =>
          r.rarity === 'boss' &&
          !owned.has(r.id) &&
          (!r.character || r.character === state.characterId)
      )
    ).slice(0, 3);
    state.bossRelicChoices = bossPool.map((r) => r.id);
    state.phase = 'boss_relic';
    addLog(state, `击败了第 ${state.act} 幕首领！请挑选一件首领遗物迈向下一幕。`);
    return true;
  }

  const rewards: RunState['rewards'] = [];
  if (!hasRelic(state, 'ectoplasm')) {
    const goldAmt =
      roomType === 'elite'
        ? nextInt(state.rng, 'rewards', 28, 36)
        : nextInt(state.rng, 'rewards', 13, 21);
    rewards.push({ id: `rw_${state.nextUid++}`, kind: 'gold', amount: goldAmt, claimed: false });
  }

  if (!hasRelic(state, 'sozu') && nextFloat(state.rng, 'rewards') < 0.45) {
    const potPool = Object.values(catalog.potions).filter(
      (p) => !p.character || p.character === state.characterId
    );
    if (potPool.length > 0) {
      rewards.push({
        id: `rw_${state.nextUid++}`,
        kind: 'potion',
        potionId: pickOne(state.rng, 'rewards', potPool).id,
        claimed: false,
      });
    }
  }

  if (roomType === 'elite') {
    const relicCount = hasRelic(state, 'black_star') ? 2 : 1;
    for (let i = 0; i < relicCount; i++) {
      const relId = rollUnownedRelic(state, catalog, ['common', 'uncommon', 'rare']);
      if (relId) {
        rewards.push({ id: `rw_${state.nextUid++}`, kind: 'relic', relicId: relId, claimed: false });
      }
    }
    if (wasBurningElite && !state.keys.emerald) {
      rewards.push({ id: `rw_${state.nextUid++}`, kind: 'emerald_key', claimed: false });
    }
  }

  const cardRewardIds = rollCardRewardTrio(state, catalog, roomType === 'elite');
  rewards.push({
    id: `rw_${state.nextUid++}`,
    kind: 'cards',
    cardIds: cardRewardIds,
    claimed: false,
  });

  state.rewards = rewards;
  state.phase = 'reward';
  events.push({ type: 'COMBAT_WON', message: '战斗胜利，获得战利品' });
  return true;
}

export function rollUnownedRelic(
  state: RunState,
  catalog: ContentCatalog,
  allowedRarities: string[]
): string | null {
  const owned = new Set(state.relics.map((r) => r.id));
  for (const rw of state.rewards) {
    if (rw.kind === 'relic') owned.add(rw.relicId);
  }
  const pool = Object.values(catalog.relics).filter(
    (r) =>
      allowedRarities.includes(r.rarity) &&
      !owned.has(r.id) &&
      (!r.character || r.character === state.characterId)
  );
  if (pool.length === 0) return null;
  return pickOne(state.rng, 'rewards', pool).id;
}

export function rollCardRewardTrio(
  state: RunState,
  catalog: ContentCatalog,
  isElite: boolean
): string[] {
  const classCards = Object.values(catalog.cards).filter(
    (c) =>
      !c.upgraded &&
      (c.character === state.characterId || (!c.character && state.characterId === 'ironclad')) &&
      (c.rarity === 'common' || c.rarity === 'uncommon' || c.rarity === 'rare')
  );
  const chosen: string[] = [];
  for (let i = 0; i < 3; i++) {
    const rRoll = nextFloat(state.rng, 'rewards');
    const targetRarity =
      rRoll < (isElite ? 0.14 : 0.05)
        ? 'rare'
        : rRoll < (isElite ? 0.54 : 0.4)
          ? 'uncommon'
          : 'common';
    const candidates = classCards.filter(
      (c) => c.rarity === targetRarity && !chosen.includes(c.id)
    );
    const fallback = classCards.filter((c) => !chosen.includes(c.id));
    const picked = pickOne(state.rng, 'rewards', candidates.length > 0 ? candidates : fallback);
    chosen.push(picked.id);
  }
  return chosen;
}
