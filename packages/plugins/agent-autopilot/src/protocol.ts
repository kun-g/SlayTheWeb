import type { GameCommand } from '@slaytheweb/domain';
import type { GameEngine, GameViewModel } from '@slaytheweb/application';

export interface AgentSessionMemory {
  notes: string;
}

export interface HotObservation {
  character: string;
  ascension: number;
  keys: { ruby: boolean; emerald: boolean; sapphire: boolean };
  act: number;
  phase: GameViewModel['phase'];
  floor: number;
  hp: string;
  gold: number;
  deckSize: number;
  potions: { slot: number; name: string | null; canUse: boolean; target: string | null }[];
  notes: string;
  combat?: {
    encounter: string;
    roomType: string;
    isBurningElite: boolean;
    turn: number;
    energy: string;
    block: number;
    incomingNetHpLoss: number;
    playerStatuses: string[];
    orbSlots: number;
    orbs: { type: string; passive: number; evoke: number; isFront: boolean }[];
    enemies: {
      uid: string;
      name: string;
      hp: string;
      block: number;
      intent: string;
      move: string;
      intentSummary: string;
      totalDamage: number;
      statuses: string[];
    }[];
    pendingChoice: {
      kind: string;
      prompt: string;
      count: number;
      candidates: { uid: string; name: string }[];
    } | null;
    hand: {
      uid: string;
      name: string;
      type: string;
      cost: number;
      playable: boolean;
      target: string;
      text: string;
      lethalOnSingleTarget: boolean;
    }[];
    pileCounts: { draw: number; discard: number; exhaust: number };
  };
  roomOptions?: Record<string, unknown>;
}

export function buildHotObservation(vm: GameViewModel, notes = ''): HotObservation {
  const base: HotObservation = {
    character: vm.characterName,
    ascension: vm.ascension,
    keys: vm.keys,
    act: vm.act,
    phase: vm.phase,
    floor: vm.floor,
    hp: `${vm.hp}/${vm.maxHp}`,
    gold: vm.gold,
    deckSize: vm.masterDeck.length,
    potions: vm.potions.map((p) => ({
      slot: p.slotIndex,
      name: p.name,
      canUse: p.canUse,
      target: p.target,
    })),
    notes,
  };

  if (vm.combat) {
    const c = vm.combat;
    const allLookup = new Map(
      [...c.hand, ...c.discardPile, ...c.drawPile].map((x) => [x.uid, x.name])
    );
    base.combat = {
      encounter: c.encounterName,
      roomType: c.roomType,
      isBurningElite: c.isBurningElite,
      turn: c.turn,
      energy: `${c.energy}/${c.maxEnergy}`,
      block: c.playerBlock,
      incomingNetHpLoss: c.incomingNetHpLoss,
      playerStatuses: c.playerStatuses.map((s) => `${s.label}:${s.amount}`),
      orbSlots: c.orbSlots,
      orbs: c.orbs.map((o) => ({
        type: o.type,
        passive: o.passive,
        evoke: o.evoke,
        isFront: o.isFront,
      })),
      enemies: c.enemies.map((e) => ({
        uid: e.uid,
        name: e.name,
        hp: `${e.hp}/${e.maxHp}`,
        block: e.block,
        intent: e.intentBadge,
        move: e.moveName,
        intentSummary: e.intentSummary,
        totalDamage: e.intentTotalDamage,
        statuses: e.statuses.map((s) => `${s.label}:${s.amount}`),
      })),
      pendingChoice: c.pendingChoice
        ? {
            kind: c.pendingChoice.kind,
            prompt: c.pendingChoice.prompt,
            count: c.pendingChoice.minSelect,
            candidates: c.pendingChoice.candidateUids.map((uid) => ({
              uid,
              name: allLookup.get(uid) ?? uid,
            })),
          }
        : null,
      hand: c.hand.map((h) => ({
        uid: h.uid,
        name: h.name,
        type: h.type,
        cost: h.preview.effectiveCost,
        playable: h.preview.playable,
        target: h.target,
        text: h.preview.renderedDescription,
        lethalOnSingleTarget: h.preview.wouldKillTarget,
      })),
      pileCounts: {
        draw: c.drawPile.length,
        discard: c.discardPile.length,
        exhaust: c.exhaustPile.length,
      },
    };
  } else if (vm.phase === 'neow') {
    base.roomOptions = { neowOptions: vm.neowOptions };
  } else if (vm.phase === 'boss_relic') {
    base.roomOptions = { bossRelicChoices: vm.bossRelicChoices };
  } else if (vm.phase === 'map') {
    const reachable = vm.mapNodes
      .filter((n) => n.reachable)
      .map((n) => ({
        nodeId: n.id,
        floor: n.globalFloor,
        col: n.col,
        type: n.type,
        isBurningElite: Boolean(n.isBurningElite),
        nextIds: n.nextIds,
      }));
    base.roomOptions = { actTitle: vm.actTitle, boss: vm.bossName, reachableNodes: reachable };
  } else if (vm.phase === 'reward') {
    base.roomOptions = {
      unclaimedRewards: vm.rewards
        .filter((r) => !r.claimed)
        .map((r) => ({
          rewardId: r.id,
          kind: r.kind,
          label: r.label,
          cards: r.cards?.map((c) => ({ cardId: c.defId, name: c.name, cost: c.cost, text: c.description })),
        })),
    };
  } else if (vm.phase === 'rest') {
    base.roomOptions = {
      healAmount: vm.restHealAmount,
      canRecallRubyKey: vm.canRecallRubyKey,
      upgradeableCards: vm.masterDeck
        .filter((c) => c.canUpgrade)
        .map((c) => ({ deckCardUid: c.uid, name: c.name, text: c.description })),
    };
  } else if (vm.phase === 'shop' && vm.shop) {
    base.roomOptions = {
      cards: vm.shop.cards.filter((c) => !c.sold).map((c) => ({ offerId: c.offerId, name: c.card.name, price: c.price, affordable: c.affordable })),
      relics: vm.shop.relics.filter((r) => !r.sold).map((r) => ({ offerId: r.offerId, name: r.name, price: r.price, affordable: r.affordable })),
      potions: vm.shop.potions.filter((p) => !p.sold).map((p) => ({ offerId: p.offerId, name: p.name, price: p.price, affordable: p.affordable })),
      purge: { price: vm.shop.purgePrice, canPurge: vm.shop.canPurge },
    };
  } else if (vm.phase === 'event' && vm.event) {
    base.roomOptions = {
      title: vm.event.title,
      resolved: vm.event.resolvedText !== null,
      pendingDeckAction: vm.event.pendingDeckAction,
      options: vm.event.options,
    };
  }

  return base;
}

export const AGENT_COMPACT_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'query_cold_state',
      description: 'Read-only cold inspection of draw/discard/exhaust piles, full master deck, full map graph, or relic/potion/enemy move pools.',
      parameters: {
        type: 'object',
        properties: {
          scope: {
            type: 'string',
            enum: ['piles', 'deck', 'map', 'relics_potions', 'enemy_moves'],
          },
        },
        required: ['scope'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'act_combat',
      description: 'Execute a combat action: play_card, submit_choice, use_potion, or end_turn.',
      parameters: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['play_card', 'submit_choice', 'use_potion', 'end_turn'] },
          cardUid: { type: 'string' },
          targetEnemyUid: { type: 'string' },
          selectedUids: { type: 'array', items: { type: 'string' } },
          slotIndex: { type: 'number' },
        },
        required: ['action'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'act_room',
      description: 'Execute a non-combat progression action across Neow, Boss Relic, Map, Rewards, Rest Site (including rest_recall for Ruby Key), Shop, or Event.',
      parameters: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: [
              'choose_neow',
              'choose_boss_relic',
              'travel_node',
              'claim_reward',
              'proceed_rewards',
              'rest_heal',
              'rest_recall',
              'rest_upgrade',
              'shop_buy_card',
              'shop_buy_relic',
              'shop_buy_potion',
              'shop_purge',
              'event_option',
              'event_deck_card',
              'leave_room',
            ],
          },
          id: { type: 'string' },
          chosenCardId: { type: 'string' },
        },
        required: ['action'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'update_notes',
      description: 'Persist strategic scratchpad notes across turns.',
      parameters: {
        type: 'object',
        properties: {
          notes: { type: 'string' },
        },
        required: ['notes'],
      },
    },
  },
] as const;

export interface AgentToolResult {
  ok: boolean;
  isReadOnly: boolean;
  command?: GameCommand;
  data?: unknown;
  error?: string;
}

export function invokeAgentTool(
  engine: GameEngine,
  memory: AgentSessionMemory,
  toolName: string,
  args: Record<string, unknown>
): AgentToolResult {
  const vm = engine.getViewModel();

  if (toolName === 'update_notes') {
    memory.notes = String(args.notes ?? '').slice(0, 800);
    return { ok: true, isReadOnly: true, data: { notes: memory.notes } };
  }

  if (toolName === 'query_cold_state') {
    const scope = String(args.scope ?? 'deck');
    if (scope === 'enemy_moves') {
      if (!vm.combat) return { ok: false, isReadOnly: true, error: 'Not in combat' };
      return {
        ok: true,
        isReadOnly: true,
        data: vm.combat.enemies.map((e) => ({
          uid: e.uid,
          name: e.name,
          currentIntent: e.intentSummary,
          math: e.intentMathDetail,
          movePool: e.movePool,
        })),
      };
    }
    if (scope === 'piles') {
      if (!vm.combat) return { ok: false, isReadOnly: true, error: 'Not in combat' };
      const unorderedDraw = [...vm.combat.drawPile]
        .map((c) => c.name)
        .sort((a, b) => a.localeCompare(b, 'zh-CN'));
      return {
        ok: true,
        isReadOnly: true,
        data: {
          drawPileUnordered: unorderedDraw,
          discardPile: vm.combat.discardPile.map((c) => ({ uid: c.uid, name: c.name })),
          exhaustPile: vm.combat.exhaustPile.map((c) => c.name),
        },
      };
    }
    if (scope === 'deck') {
      return {
        ok: true,
        isReadOnly: true,
        data: vm.masterDeck.map((c) => ({
          uid: c.uid,
          id: c.defId,
          name: c.name,
          cost: c.cost,
          canUpgrade: c.canUpgrade,
          cannotPurge: c.cannotPurge,
        })),
      };
    }
    if (scope === 'map') {
      return {
        ok: true,
        isReadOnly: true,
        data: {
          act: vm.act,
          boss: vm.bossName,
          keys: vm.keys,
          nodes: vm.mapNodes.map((n) => ({
            id: n.id,
            floor: n.globalFloor,
            type: n.type,
            isBurningElite: Boolean(n.isBurningElite),
            reachable: n.reachable,
            forwardReachable: n.forwardReachable,
            visited: n.visited,
            nextIds: n.nextIds,
          })),
        },
      };
    }
    return {
      ok: true,
      isReadOnly: true,
      data: { relics: vm.relics, potions: vm.potions, keys: vm.keys },
    };
  }

  let cmd: GameCommand | null = null;

  if (toolName === 'act_combat') {
    const action = String(args.action ?? '');
    if (action === 'play_card') {
      cmd = {
        type: 'PLAY_CARD',
        cardUid: String(args.cardUid ?? ''),
        targetEnemyUid: args.targetEnemyUid ? String(args.targetEnemyUid) : undefined,
      };
    } else if (action === 'submit_choice') {
      const uids = Array.isArray(args.selectedUids) ? args.selectedUids.map(String) : [];
      cmd = { type: 'SUBMIT_CHOICE', selectedUids: uids };
    } else if (action === 'use_potion') {
      cmd = {
        type: 'USE_POTION',
        slotIndex: Number(args.slotIndex ?? 0),
        targetEnemyUid: args.targetEnemyUid ? String(args.targetEnemyUid) : undefined,
      };
    } else if (action === 'end_turn') {
      cmd = { type: 'END_TURN' };
    }
  } else if (toolName === 'act_room') {
    const action = String(args.action ?? '');
    const id = String(args.id ?? '');
    switch (action) {
      case 'choose_neow':
        cmd = { type: 'CHOOSE_NEOW', optionId: id };
        break;
      case 'choose_boss_relic':
        cmd = { type: 'CHOOSE_BOSS_RELIC', relicId: id || undefined };
        break;
      case 'travel_node':
        cmd = { type: 'TRAVEL_TO_NODE', nodeId: id };
        break;
      case 'claim_reward':
        cmd = {
          type: 'CLAIM_REWARD',
          rewardId: id,
          chosenCardId: args.chosenCardId ? String(args.chosenCardId) : undefined,
        };
        break;
      case 'proceed_rewards':
        cmd = { type: 'PROCEED_FROM_REWARDS' };
        break;
      case 'rest_heal':
        cmd = { type: 'REST_HEAL' };
        break;
      case 'rest_recall':
        cmd = { type: 'REST_RECALL' };
        break;
      case 'rest_upgrade':
        cmd = { type: 'REST_UPGRADE_CARD', deckCardUid: id };
        break;
      case 'shop_buy_card':
        cmd = { type: 'SHOP_BUY_CARD', offerId: id };
        break;
      case 'shop_buy_relic':
        cmd = { type: 'SHOP_BUY_RELIC', offerId: id };
        break;
      case 'shop_buy_potion':
        cmd = { type: 'SHOP_BUY_POTION', offerId: id };
        break;
      case 'shop_purge':
        cmd = { type: 'SHOP_PURGE_CARD', deckCardUid: id };
        break;
      case 'event_option':
        cmd = { type: 'CHOOSE_EVENT_OPTION', optionId: id };
        break;
      case 'event_deck_card':
        cmd = { type: 'EVENT_SELECT_DECK_CARD', deckCardUid: id };
        break;
      case 'leave_room':
        cmd = { type: 'LEAVE_ROOM' };
        break;
    }
  }

  if (!cmd) {
    return { ok: false, isReadOnly: false, error: `INVALID_TOOL_ACTION: ${toolName}` };
  }

  const res = engine.dispatch(cmd, `AGENT:${toolName}`);
  return {
    ok: res.ok,
    isReadOnly: false,
    command: cmd,
    error: res.error,
    data: { events: res.events.map((e) => e.message) },
  };
}
