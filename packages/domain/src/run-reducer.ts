import {
  beginCombat,
  endTurnCommand,
  hasRelic,
  playCardCommand,
  rollCardRewardTrio,
  rollUnownedRelic,
  submitPendingChoiceCommand,
  usePotionCommand,
} from './combat.js';
import { generateActMap } from './map-gen.js';
import { createRngStreams, nextInt, pickOne, shuffleArray } from './prng.js';
import type {
  CharacterId,
  CommandResult,
  ContentCatalog,
  DomainEvent,
  GameCommand,
  NeowOption,
  RelicInstance,
  RunState,
  ShopState,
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

function gainRelicEffect(state: RunState, catalog: ContentCatalog, relicId: string): void {
  if (hasRelic(state, relicId)) return;
  const relic: RelicInstance = {
    id: relicId,
    counter: relicId === 'pen_nib' ? 0 : undefined,
  };
  state.relics.push(relic);
  const rDef = catalog.relics[relicId];
  addLog(state, `获得遗物：【${rDef?.name ?? relicId}】！`);
  if (relicId === 'lees_waffle') {
    state.maxHp += 7;
    state.hp = state.maxHp;
  }
  if (relicId === 'astrolabe') {
    const candidates = shuffleArray(
      state.rng,
      'rewards',
      state.masterDeck.filter((c) => Boolean(catalog.cards[c.defId]?.upgradesTo))
    ).slice(0, 3);
    for (const c of candidates) {
      c.defId = catalog.cards[c.defId]!.upgradesTo!;
    }
  }
}

function addCardToMasterDeck(state: RunState, catalog: ContentCatalog, cardId: string): void {
  state.masterDeck.push({
    uid: `d_${state.nextUid++}`,
    defId: cardId,
  });
  addLog(state, `牌组加入【${catalog.cards[cardId]?.name ?? cardId}】。`);
}

export function createNewRun(
  catalog: ContentCatalog,
  seed = 'SLAY-2026',
  characterId: CharacterId = 'ironclad',
  ascension = 0
): RunState {
  const cleanSeed = seed.trim() || 'SLAY-2026';
  const asc = Math.max(0, Math.min(20, Math.floor(ascension)));
  const rng = createRngStreams(cleanSeed);
  const charDef = catalog.characters[characterId] ?? catalog.characters.ironclad;

  const act1Bosses = catalog.encounters
    .filter((e) => e.act === 1 && e.pool === 'boss')
    .map((e) => e.id);
  const map = generateActMap(rng, 1, act1Bosses, {
    spawnBurningElite: true,
    highEliteRate: asc >= 1,
  });

  let nextUid = 1;
  const starterCardIds = [...charDef.starterDeck];
  if (asc >= 10 && catalog.cards.ascenders_bane) {
    starterCardIds.push('ascenders_bane');
  }
  const masterDeck = starterCardIds.map((defId) => ({
    uid: `d_${nextUid++}`,
    defId,
  }));

  const maxHp = Math.max(1, charDef.maxHp - (asc >= 14 ? 4 : 0));
  const startHp = asc >= 6 ? Math.floor(maxHp * 0.9) : maxHp;
  const maxPotionSlots = asc >= 11 ? 2 : 3;

  const neowOptions: NeowOption[] = [
    { id: 'relic_common', label: '涅奥的馈赠：普通遗物', description: '随机获得 1 件适配本职业的普通遗物' },
    { id: 'gold_100', label: '涅奥的财宝：+100 金币', description: '立即获得 100 金币，适合前期商店精简路线' },
    { id: 'max_hp_8', label: '涅奥的体魄：最大生命 +8', description: '永久提升 8 点最大生命上限并恢复等量生命' },
    { id: 'boss_swap_cursed_key', label: '高风险契约：被诅咒的钥匙', description: '额外获得首领遗物【被诅咒的钥匙】（每回合 +1 能量，开宝箱得诅咒）' },
  ];

  return {
    schemaVersion: 1,
    seed: cleanSeed,
    rng,
    ascension: asc,
    characterId: charDef.id,
    characterName: charDef.name,
    hp: startHp,
    maxHp,
    gold: 99,
    maxPotionSlots,
    potions: Array.from({ length: maxPotionSlots }, () => null),
    relics: [{ id: charDef.starterRelic }],
    keys: { ruby: false, emerald: false, sapphire: false },
    masterDeck,
    nextUid,
    act: 1,
    floor: 0,
    currentNodeId: null,
    visitedNodeIds: [],
    easyCombatsSeen: 0,
    cardPurgeCount: 0,
    phase: 'neow',
    map,
    neowOptions,
    bossRelicChoices: [],
    combat: null,
    rewards: [],
    shop: null,
    activeEvent: null,
    restPendingUpgrade: false,
    shopPendingPurge: false,
    logs: [
      `【${charDef.name}】高塔征途开启（种子：${cleanSeed}${asc > 0 ? ` · 进阶 ${asc}` : ''}）。集齐红/绿/蓝三枚圣钥可挑战第 4 幕腐化之心！`,
    ],
    stats: {
      floorsCleared: 0,
      enemiesSlain: 0,
      elitesSlain: 0,
      bossesSlain: 0,
      cardsPlayed: 0,
      damageDealt: 0,
      damageTaken: 0,
    },
  };
}

function generateShopInventory(state: RunState, catalog: ContentCatalog): ShopState {
  const priceMult = (state.ascension ?? 0) >= 16 ? 1.1 : 1;
  const cardIds = rollCardRewardTrio(state, catalog, false);
  const extraUncommon = Object.values(catalog.cards).filter(
    (c) =>
      !c.upgraded &&
      (c.character === state.characterId || c.character === 'colorless') &&
      (c.rarity === 'uncommon' || c.rarity === 'rare') &&
      !cardIds.includes(c.id)
  );
  const pickedExtra = shuffleArray(state.rng, 'rewards', extraUncommon)
    .slice(0, 2)
    .map((c) => c.id);
  const allCardIds = [...cardIds, ...pickedExtra];

  const saleIdx = nextInt(state.rng, 'rewards', 0, allCardIds.length - 1);
  const cards = allCardIds.map((cardId, idx) => {
    const def = catalog.cards[cardId]!;
    const rawPrice =
      def.rarity === 'rare'
        ? nextInt(state.rng, 'rewards', 135, 165)
        : def.rarity === 'uncommon'
          ? nextInt(state.rng, 'rewards', 68, 82)
          : nextInt(state.rng, 'rewards', 45, 55);
    const basePrice = Math.round(rawPrice * priceMult);
    const onSale = idx === saleIdx;
    return {
      id: `sc_${state.nextUid++}`,
      cardId,
      price: onSale ? Math.floor(basePrice * 0.5) : basePrice,
      sold: false,
      onSale,
    };
  });

  const ownedRelics = new Set(state.relics.map((r) => r.id));
  const relicPool = shuffleArray(
    state.rng,
    'rewards',
    Object.values(catalog.relics).filter(
      (r) =>
        !ownedRelics.has(r.id) &&
        (!r.character || r.character === state.characterId) &&
        (r.rarity === 'common' || r.rarity === 'uncommon' || r.rarity === 'shop')
    )
  ).slice(0, 3);

  const relics = relicPool.map((r) => ({
    id: `sr_${state.nextUid++}`,
    relicId: r.id,
    price: Math.round(r.price * priceMult),
    sold: false,
  }));

  const potionPool = shuffleArray(
    state.rng,
    'rewards',
    Object.values(catalog.potions).filter((p) => !p.character || p.character === state.characterId)
  ).slice(0, 3);
  const potions = potionPool.map((p) => ({
    id: `sp_${state.nextUid++}`,
    potionId: p.id,
    price: Math.round(p.price * priceMult),
    sold: false,
  }));

  return {
    cards,
    relics,
    potions,
    purgePrice: Math.round((75 + state.cardPurgeCount * 25) * priceMult),
    purgeUsed: false,
  };
}

export function executeCommand(
  currentState: RunState,
  catalog: ContentCatalog,
  command: GameCommand
): CommandResult {
  if (command.type === 'START_NEW_RUN') {
    const next = createNewRun(
      catalog,
      command.seed ?? currentState.seed,
      command.characterId ?? currentState.characterId,
      command.ascension ?? currentState.ascension
    );
    return {
      ok: true,
      state: next,
      events: [{ type: 'RUN_STARTED', message: `新征途开始（${next.characterName} · Seed: ${next.seed}）` }],
    };
  }

  if (command.type === 'PLAY_CARD') {
    return playCardCommand(currentState, catalog, command.cardUid, command.targetEnemyUid);
  }
  if (command.type === 'SUBMIT_CHOICE') {
    return submitPendingChoiceCommand(currentState, catalog, command.selectedUids);
  }
  if (command.type === 'USE_POTION') {
    return usePotionCommand(currentState, catalog, command.slotIndex, command.targetEnemyUid);
  }
  if (command.type === 'END_TURN') {
    return endTurnCommand(currentState, catalog);
  }

  const state = cloneState(currentState);
  const events: DomainEvent[] = [];

  switch (command.type) {
    case 'DISCARD_POTION': {
      if (!state.potions[command.slotIndex]) {
        return { ok: false, error: '该药水槽已为空', state: currentState, events: [] };
      }
      state.potions[command.slotIndex] = null;
      return { ok: true, state, events };
    }

    case 'CHOOSE_NEOW': {
      if (state.phase !== 'neow') {
        return { ok: false, error: '当前不在涅奥祝福阶段', state: currentState, events: [] };
      }
      const opt = state.neowOptions.find((o) => o.id === command.optionId);
      if (!opt) return { ok: false, error: '无效的涅奥祝福选项', state: currentState, events: [] };
      if (opt.id === 'relic_common') {
        const relId = rollUnownedRelic(state, catalog, ['common']);
        if (relId) gainRelicEffect(state, catalog, relId);
      } else if (opt.id === 'gold_100') {
        state.gold += 100;
      } else if (opt.id === 'max_hp_8') {
        state.maxHp += 8;
        state.hp += 8;
      } else if (opt.id === 'boss_swap_cursed_key') {
        gainRelicEffect(state, catalog, 'cursed_key');
      }
      state.phase = 'map';
      return { ok: true, state, events };
    }

    case 'CHOOSE_BOSS_RELIC': {
      if (state.phase !== 'boss_relic') {
        return { ok: false, error: '当前不在首领遗物选择阶段', state: currentState, events: [] };
      }
      if (command.relicId) {
        if (!state.bossRelicChoices.includes(command.relicId)) {
          return { ok: false, error: '无效的首领遗物选择', state: currentState, events: [] };
        }
        gainRelicEffect(state, catalog, command.relicId);
      }
      const nextAct = (state.act + 1) as 2 | 3;
      const nextBosses = catalog.encounters
        .filter((e) => e.act === nextAct && e.pool === 'boss')
        .map((e) => e.id);
      state.act = nextAct;
      state.map = generateActMap(state.rng, nextAct, nextBosses, {
        spawnBurningElite: !state.keys.emerald,
        highEliteRate: (state.ascension ?? 0) >= 1,
      });
      state.currentNodeId = null;
      state.visitedNodeIds = [];
      state.easyCombatsSeen = 0;
      state.bossRelicChoices = [];
      state.phase = 'map';
      const actTitle = nextAct === 2 ? '第 2 幕 · 异界之城' : '第 3 幕 · 深渊彼岸';
      addLog(state, `踏入【${actTitle}】！`);
      events.push({ type: 'ACT_ADVANCED', message: `进入 ${actTitle}` });
      return { ok: true, state, events };
    }

    case 'TRAVEL_TO_NODE': {
      if (state.phase !== 'map') {
        return { ok: false, error: '请先离开当前房间再前往下一层节点', state: currentState, events: [] };
      }
      const allowedIds = state.currentNodeId
        ? state.map.nodes[state.currentNodeId]?.nextIds ?? []
        : state.map.startNodeIds;
      if (!allowedIds.includes(command.nodeId)) {
        return { ok: false, error: '目标地图节点不可达', state: currentState, events: [] };
      }
      const node = state.map.nodes[command.nodeId];
      if (!node) return { ok: false, error: '地图节点不存在', state: currentState, events: [] };

      state.currentNodeId = node.id;
      state.visitedNodeIds.push(node.id);
      state.floor = state.act === 4 ? 45 + node.floor : (state.act - 1) * 15 + node.floor;
      state.stats.floorsCleared = state.floor;
      state.restPendingUpgrade = false;
      state.shopPendingPurge = false;
      events.push({ type: 'ROOM_ENTERED', message: `进入第 ${state.floor} 层（${node.type}）` });

      if (node.type === 'monster') {
        const poolName = state.easyCombatsSeen < (state.act === 1 ? 3 : 2) ? 'easy' : 'hard';
        state.easyCombatsSeen += 1;
        const pool = catalog.encounters.filter((e) => e.act === state.act && e.pool === poolName);
        const fallback = catalog.encounters.filter((e) => e.act === state.act && e.pool !== 'boss' && e.pool !== 'elite');
        const enc = pickOne(state.rng, 'map', pool.length > 0 ? pool : fallback);
        beginCombat(state, catalog, enc.id, 'monster', events, false);
      } else if (node.type === 'elite') {
        const pool = catalog.encounters.filter((e) => e.act === state.act && e.pool === 'elite');
        const enc = pickOne(state.rng, 'map', pool);
        beginCombat(state, catalog, enc.id, 'elite', events, Boolean(node.isBurningElite));
      } else if (node.type === 'boss') {
        beginCombat(state, catalog, state.map.bossEncounterId, 'boss', events, false);
      } else if (node.type === 'rest') {
        state.phase = 'rest';
        addLog(state, `抵达第 ${state.floor} 层营火。`);
      } else if (node.type === 'shop') {
        state.shop = generateShopInventory(state, catalog);
        state.phase = 'shop';
      } else if (node.type === 'treasure') {
        const relicId = rollUnownedRelic(state, catalog, ['common', 'uncommon', 'rare']);
        const rewards: RunState['rewards'] = [];
        if (!hasRelic(state, 'ectoplasm')) {
          rewards.push({
            id: `rw_${state.nextUid++}`,
            kind: 'gold',
            amount: nextInt(state.rng, 'rewards', 24, 34),
            claimed: false,
          });
        }
        const relRwId = `rw_${state.nextUid++}`;
        const sapRwId = `rw_${state.nextUid++}`;
        if (relicId) {
          rewards.push({
            id: relRwId,
            kind: 'relic',
            relicId,
            linkedSapphireId: !state.keys.sapphire ? sapRwId : undefined,
            claimed: false,
          });
        }
        if (!state.keys.sapphire) {
          rewards.push({
            id: sapRwId,
            kind: 'sapphire_key',
            linkedRelicId: relicId ? relRwId : undefined,
            claimed: false,
          });
        }
        if (hasRelic(state, 'cursed_key')) {
          const curses = Object.values(catalog.cards).filter((c) => c.type === 'curse' && !c.cannotPurge);
          if (curses.length > 0) {
            const curse = pickOne(state.rng, 'rewards', curses);
            addCardToMasterDeck(state, catalog, curse.id);
          }
        }
        state.rewards = rewards;
        state.phase = 'reward';
        addLog(state, `打开了第 ${state.floor} 层宝箱（可选择拿取遗物或改拿蓝宝石钥匙）！`);
      } else if (node.type === 'event') {
        const actEvents = catalog.events.filter(
          (ev) => !ev.act || ev.act === 'any' || ev.act === state.act
        );
        const ev = pickOne(state.rng, 'events', actEvents.length > 0 ? actEvents : catalog.events);
        state.activeEvent = { eventId: ev.id, resolvedText: null, pendingDeckAction: null };
        state.phase = 'event';
      }
      return { ok: true, state, events };
    }

    case 'CLAIM_REWARD': {
      if (state.phase !== 'reward') {
        return { ok: false, error: '当前不在战利品阶段', state: currentState, events: [] };
      }
      const rw = state.rewards.find((r) => r.id === command.rewardId && !r.claimed);
      if (!rw) return { ok: false, error: '该战利品不存在或已领取', state: currentState, events: [] };
      if (rw.kind === 'gold') {
        if (!hasRelic(state, 'ectoplasm')) state.gold += rw.amount;
        rw.claimed = true;
      } else if (rw.kind === 'relic') {
        gainRelicEffect(state, catalog, rw.relicId);
        rw.claimed = true;
        if (rw.linkedSapphireId) {
          const linked = state.rewards.find((x) => x.id === rw.linkedSapphireId);
          if (linked) linked.claimed = true;
        }
      } else if (rw.kind === 'sapphire_key') {
        state.keys.sapphire = true;
        rw.claimed = true;
        if (rw.linkedRelicId) {
          const linked = state.rewards.find((x) => x.id === rw.linkedRelicId);
          if (linked) linked.claimed = true;
        }
        addLog(state, '🔵 放弃了宝箱遗物，获得了【蓝宝石钥匙】！');
        events.push({ type: 'KEY_OBTAINED', message: '获得蓝宝石钥匙' });
      } else if (rw.kind === 'emerald_key') {
        state.keys.emerald = true;
        rw.claimed = true;
        addLog(state, '🟢 从烈焰精英灰烬中拾取了【绿宝石钥匙】！');
        events.push({ type: 'KEY_OBTAINED', message: '获得绿宝石钥匙' });
      } else if (rw.kind === 'potion') {
        const emptySlot = state.potions.findIndex((p) => p === null);
        if (emptySlot < 0) return { ok: false, error: '药水栏已满', state: currentState, events: [] };
        state.potions[emptySlot] = rw.potionId;
        rw.claimed = true;
      } else if (rw.kind === 'cards') {
        if (!command.chosenCardId || !rw.cardIds.includes(command.chosenCardId)) {
          return { ok: false, error: '请指定有效卡牌 ID', state: currentState, events: [] };
        }
        addCardToMasterDeck(state, catalog, command.chosenCardId);
        rw.claimed = true;
        events.push({ type: 'DECK_MODIFIED', message: `加入卡牌 ${command.chosenCardId}` });
      }
      return { ok: true, state, events };
    }

    case 'PROCEED_FROM_REWARDS': {
      if (state.phase !== 'reward') return { ok: false, error: '当前不在战利品界面', state: currentState, events: [] };
      state.rewards = [];
      state.phase = 'map';
      return { ok: true, state, events };
    }

    case 'REST_HEAL': {
      if (state.phase !== 'rest') return { ok: false, error: '当前不在营火阶段', state: currentState, events: [] };
      const healAmt = Math.max(1, Math.floor(state.maxHp * 0.3));
      state.hp = Math.min(state.maxHp, state.hp + healAmt);
      addLog(state, `在营火旁小憩，恢复了 ${healAmt} 点生命。`);
      state.phase = 'map';
      return { ok: true, state, events };
    }

    case 'REST_RECALL': {
      if (state.phase !== 'rest') return { ok: false, error: '当前不在营火阶段', state: currentState, events: [] };
      if (state.keys.ruby) return { ok: false, error: '你已经拥有红宝石钥匙', state: currentState, events: [] };
      state.keys.ruby = true;
      state.phase = 'map';
      addLog(state, '🔴 在营火中唤醒深层记忆，获得了【红宝石钥匙】！');
      events.push({ type: 'KEY_OBTAINED', message: '获得红宝石钥匙' });
      return { ok: true, state, events };
    }

    case 'REST_OPEN_SMITH': {
      if (state.phase !== 'rest') return { ok: false, error: '当前不在营火阶段', state: currentState, events: [] };
      state.restPendingUpgrade = true;
      return { ok: true, state, events };
    }

    case 'REST_UPGRADE_CARD': {
      if (state.phase !== 'rest') return { ok: false, error: '当前不在营火阶段', state: currentState, events: [] };
      const card = state.masterDeck.find((c) => c.uid === command.deckCardUid);
      const nextDefId = card ? catalog.cards[card.defId]?.upgradesTo : undefined;
      if (!card || !nextDefId) return { ok: false, error: '无法升级', state: currentState, events: [] };
      card.defId = nextDefId;
      state.restPendingUpgrade = false;
      state.phase = 'map';
      return { ok: true, state, events };
    }

    case 'SHOP_BUY_CARD': {
      if (state.phase !== 'shop' || !state.shop) return { ok: false, error: '不在商店', state: currentState, events: [] };
      const offer = state.shop.cards.find((c) => c.id === command.offerId && !c.sold);
      if (!offer || state.gold < offer.price) return { ok: false, error: '无法购买', state: currentState, events: [] };
      state.gold -= offer.price;
      offer.sold = true;
      addCardToMasterDeck(state, catalog, offer.cardId);
      return { ok: true, state, events };
    }

    case 'SHOP_BUY_RELIC': {
      if (state.phase !== 'shop' || !state.shop) return { ok: false, error: '不在商店', state: currentState, events: [] };
      const offer = state.shop.relics.find((r) => r.id === command.offerId && !r.sold);
      if (!offer || state.gold < offer.price) return { ok: false, error: '无法购买', state: currentState, events: [] };
      state.gold -= offer.price;
      offer.sold = true;
      gainRelicEffect(state, catalog, offer.relicId);
      return { ok: true, state, events };
    }

    case 'SHOP_BUY_POTION': {
      if (state.phase !== 'shop' || !state.shop) return { ok: false, error: '不在商店', state: currentState, events: [] };
      if (hasRelic(state, 'sozu')) return { ok: false, error: '添水禁止获取药水', state: currentState, events: [] };
      const offer = state.shop.potions.find((p) => p.id === command.offerId && !p.sold);
      const emptyIdx = state.potions.findIndex((p) => p === null);
      if (!offer || state.gold < offer.price || emptyIdx < 0) return { ok: false, error: '无法购买', state: currentState, events: [] };
      state.gold -= offer.price;
      offer.sold = true;
      state.potions[emptyIdx] = offer.potionId;
      return { ok: true, state, events };
    }

    case 'SHOP_OPEN_PURGE': {
      if (state.phase !== 'shop' || !state.shop || state.shop.purgeUsed || state.gold < state.shop.purgePrice) {
        return { ok: false, error: '删牌不可用', state: currentState, events: [] };
      }
      state.shopPendingPurge = true;
      return { ok: true, state, events };
    }

    case 'SHOP_CANCEL_PURGE': {
      state.shopPendingPurge = false;
      return { ok: true, state, events };
    }

    case 'SHOP_PURGE_CARD': {
      if (state.phase !== 'shop' || !state.shop || state.shop.purgeUsed || state.gold < state.shop.purgePrice) {
        return { ok: false, error: '删牌不可用', state: currentState, events: [] };
      }
      const idx = state.masterDeck.findIndex((c) => c.uid === command.deckCardUid);
      if (idx < 0) return { ok: false, error: '未找到卡牌', state: currentState, events: [] };
      if (catalog.cards[state.masterDeck[idx]!.defId]?.cannotPurge) {
        return { ok: false, error: '该诅咒牌无法被移除', state: currentState, events: [] };
      }
      state.masterDeck.splice(idx, 1);
      state.gold -= state.shop.purgePrice;
      state.shop.purgeUsed = true;
      state.cardPurgeCount += 1;
      state.shopPendingPurge = false;
      return { ok: true, state, events };
    }

    case 'CHOOSE_EVENT_OPTION': {
      if (state.phase !== 'event' || !state.activeEvent || state.activeEvent.resolvedText !== null) {
        return { ok: false, error: '无事件分支', state: currentState, events: [] };
      }
      const evDef = catalog.events.find((e) => e.id === state.activeEvent!.eventId);
      const opt = evDef?.options.find((o) => o.id === command.optionId);
      if (!evDef || !opt || (opt.requiresGold && state.gold < opt.requiresGold)) {
        return { ok: false, error: '无效选项', state: currentState, events: [] };
      }
      const hpPenaltyMult = (state.ascension ?? 0) >= 15 ? 1.2 : 1;

      for (const out of opt.outcomes) {
        switch (out.kind) {
          case 'heal_pct':
            state.hp = Math.min(state.maxHp, state.hp + Math.max(1, Math.floor(state.maxHp * out.pct)));
            break;
          case 'heal_flat':
            state.hp = Math.min(state.maxHp, state.hp + out.amount);
            break;
          case 'lose_hp': {
            const loss = Math.min(state.hp, Math.round(out.amount * hpPenaltyMult));
            state.hp -= loss;
            state.stats.damageTaken += loss;
            if (state.hp <= 0) {
              state.hp = 0;
              state.phase = 'defeat';
              return { ok: true, state, events: [{ type: 'PLAYER_DEFEATED', message: '死于奇遇事件' }] };
            }
            break;
          }
          case 'gain_max_hp':
            state.maxHp += out.amount;
            state.hp = Math.min(state.maxHp, state.hp + out.amount);
            break;
          case 'lose_max_hp_pct': {
            const loss = Math.max(1, Math.floor(state.maxHp * out.pct));
            state.maxHp = Math.max(1, state.maxHp - loss);
            state.hp = Math.min(state.hp, state.maxHp);
            break;
          }
          case 'gain_gold':
            if (!hasRelic(state, 'ectoplasm')) state.gold += out.amount;
            break;
          case 'lose_gold':
            state.gold = Math.max(0, state.gold - out.amount);
            break;
          case 'add_card':
            for (let i = 0; i < (out.count ?? 1); i++) addCardToMasterDeck(state, catalog, out.cardId);
            break;
          case 'gain_random_relic': {
            const relId = rollUnownedRelic(state, catalog, ['common', 'uncommon', 'rare']);
            if (relId) gainRelicEffect(state, catalog, relId);
            break;
          }
          case 'gain_specific_relic':
            gainRelicEffect(state, catalog, out.relicId);
            break;
          case 'upgrade_random_cards': {
            const candidates = shuffleArray(
              state.rng,
              'events',
              state.masterDeck.filter((c) => Boolean(catalog.cards[c.defId]?.upgradesTo))
            ).slice(0, out.count);
            for (const c of candidates) c.defId = catalog.cards[c.defId]!.upgradesTo!;
            break;
          }
          case 'upgrade_all_starters': {
            for (const c of state.masterDeck) {
              const def = catalog.cards[c.defId];
              if (def?.upgradesTo && (def.id.includes('strike') || def.id.includes('defend'))) {
                c.defId = def.upgradesTo;
              }
            }
            break;
          }
          case 'choose_remove_deck_card':
            if (state.masterDeck.some((c) => !catalog.cards[c.defId]?.cannotPurge)) {
              state.activeEvent.pendingDeckAction = 'remove_card';
            }
            break;
          case 'choose_upgrade_deck_card':
            if (state.masterDeck.some((c) => Boolean(catalog.cards[c.defId]?.upgradesTo))) {
              state.activeEvent.pendingDeckAction = 'upgrade_card';
            }
            break;
        }
      }

      state.activeEvent.resolvedText = opt.resultText;
      return { ok: true, state, events };
    }

    case 'EVENT_SELECT_DECK_CARD': {
      if (state.phase !== 'event' || !state.activeEvent || !state.activeEvent.pendingDeckAction) {
        return { ok: false, error: '无需选牌', state: currentState, events: [] };
      }
      if (state.activeEvent.pendingDeckAction === 'remove_card') {
        const idx = state.masterDeck.findIndex((c) => c.uid === command.deckCardUid);
        if (idx < 0 || catalog.cards[state.masterDeck[idx]!.defId]?.cannotPurge) {
          return { ok: false, error: '该卡牌无法被移除', state: currentState, events: [] };
        }
        state.masterDeck.splice(idx, 1);
      } else {
        const card = state.masterDeck.find((c) => c.uid === command.deckCardUid);
        const nextId = card ? catalog.cards[card.defId]?.upgradesTo : undefined;
        if (!card || !nextId) return { ok: false, error: '无法升级', state: currentState, events: [] };
        card.defId = nextId;
      }
      state.activeEvent.pendingDeckAction = null;
      return { ok: true, state, events };
    }

    case 'LEAVE_ROOM': {
      if (state.phase === 'event' && state.activeEvent?.pendingDeckAction) {
        return { ok: false, error: '请先完成事件选牌', state: currentState, events: [] };
      }
      if (state.phase !== 'shop' && state.phase !== 'event' && state.phase !== 'rest') {
        return { ok: false, error: '不可直接离开', state: currentState, events: [] };
      }
      state.shop = null;
      state.activeEvent = null;
      state.restPendingUpgrade = false;
      state.shopPendingPurge = false;
      state.phase = 'map';
      return { ok: true, state, events };
    }
  }
}
