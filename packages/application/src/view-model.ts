import {
  computeEnemyIntentDamage,
  computeOrbNumbers,
  getAscensionEnemyDamageBonus,
  previewCardStats,
  type CardPreview,
  type CardRarity,
  type CardTarget,
  type CardType,
  type CharacterDef,
  type CharacterId,
  type ContentCatalog,
  type EnemyMove,
  type IntentKind,
  type MapNode,
  type NeowOption,
  type OrbType,
  type PendingChoice,
  type RunKeys,
  type RunPhase,
  type RunState,
  type RunStats,
  type StatusId,
} from '@slaytheweb/domain';

export interface StatusBadgeVM {
  id: StatusId;
  label: string;
  amount: number;
  isDebuff: boolean;
  description: string;
}

export interface OrbVM {
  uid: string;
  type: OrbType;
  label: string;
  passive: number;
  evoke: number;
  isFront: boolean;
}

export interface HandCardVM {
  uid: string;
  defId: string;
  name: string;
  type: CardType;
  rarity: CardRarity;
  target: CardTarget;
  upgraded: boolean;
  exhaust: boolean;
  ethereal: boolean;
  preview: CardPreview;
}

export interface DeckCardVM {
  uid: string;
  defId: string;
  name: string;
  type: CardType;
  rarity: CardRarity;
  cost: number;
  upgraded: boolean;
  canUpgrade: boolean;
  cannotPurge: boolean;
  description: string;
}

export interface EnemyMoveInfoVM {
  id: string;
  name: string;
  intent: IntentKind;
  intentBadge: string;
  summary: string;
  isCurrent: boolean;
}

export interface EnemyVM {
  uid: string;
  defId: string;
  name: string;
  tier: 'normal' | 'elite' | 'boss';
  hp: number;
  maxHp: number;
  block: number;
  intent: IntentKind;
  intentBadge: string;
  moveName: string;
  intentSummary: string;
  intentMathDetail: string | null;
  intentDamagePerHit: number | null;
  intentHits: number;
  intentTotalDamage: number;
  statuses: StatusBadgeVM[];
  movePool: EnemyMoveInfoVM[];
}

export interface CombatVM {
  encounterName: string;
  roomType: 'monster' | 'elite' | 'boss';
  isBurningElite: boolean;
  turn: number;
  energy: number;
  maxEnergy: number;
  playerBlock: number;
  playerStatuses: StatusBadgeVM[];
  orbSlots: number;
  orbs: OrbVM[];
  enemies: EnemyVM[];
  incomingTotalDamage: number;
  incomingNetHpLoss: number;
  hand: HandCardVM[];
  drawPile: DeckCardVM[];
  discardPile: DeckCardVM[];
  exhaustPile: DeckCardVM[];
  pendingChoice: PendingChoice | null;
}

export interface RelicVM {
  id: string;
  name: string;
  rarity: string;
  description: string;
  counter?: number;
  activeHighlight?: boolean;
}

export interface PotionSlotVM {
  slotIndex: number;
  id: string | null;
  name: string | null;
  description: string | null;
  target: 'enemy' | 'self' | null;
  canUse: boolean;
}

export interface MapNodeVM extends MapNode {
  globalFloor: number;
  reachable: boolean;
  forwardReachable: boolean;
  visited: boolean;
  isCurrent: boolean;
}

export interface RewardVM {
  id: string;
  kind: 'gold' | 'potion' | 'relic' | 'emerald_key' | 'sapphire_key' | 'cards';
  label: string;
  claimed: boolean;
  cards?: DeckCardVM[];
}

export interface ShopVM {
  cards: {
    offerId: string;
    price: number;
    sold: boolean;
    onSale: boolean;
    affordable: boolean;
    card: DeckCardVM;
  }[];
  relics: {
    offerId: string;
    relicId: string;
    name: string;
    description: string;
    price: number;
    sold: boolean;
    affordable: boolean;
  }[];
  potions: {
    offerId: string;
    potionId: string;
    name: string;
    description: string;
    price: number;
    sold: boolean;
    affordable: boolean;
  }[];
  purgePrice: number;
  purgeUsed: boolean;
  canPurge: boolean;
  pendingPurge: boolean;
}

export interface EventVM {
  eventId: string;
  title: string;
  narrative: string;
  resolvedText: string | null;
  pendingDeckAction: 'remove_card' | 'upgrade_card' | null;
  options: {
    id: string;
    label: string;
    hint: string;
    enabled: boolean;
  }[];
}

export interface GameViewModel {
  seed: string;
  ascension: number;
  keys: RunKeys;
  characterId: CharacterId;
  characterName: string;
  availableCharacters: CharacterDef[];
  hp: number;
  maxHp: number;
  gold: number;
  act: 1 | 2 | 3 | 4;
  actTitle: string;
  floor: number;
  maxFloorDisplay: number;
  currentNodeId: string | null;
  phase: RunPhase;
  bossName: string;
  relics: RelicVM[];
  bossRelicChoices: RelicVM[];
  potions: PotionSlotVM[];
  masterDeck: DeckCardVM[];
  mapNodes: MapNodeVM[];
  reachableNodeIds: string[];
  neowOptions: NeowOption[];
  combat: CombatVM | null;
  rewards: RewardVM[];
  shop: ShopVM | null;
  restPendingUpgrade: boolean;
  restHealAmount: number;
  canRecallRubyKey: boolean;
  event: EventVM | null;
  stats: RunStats;
  logs: string[];
}

const DEFAULT_ACT_TITLES: Record<1 | 2 | 3 | 4, string> = {
  1: '第 1 幕 · 腐朽尖塔底部',
  2: '第 2 幕 · 异界之城',
  3: '第 3 幕 · 深渊彼岸',
  4: '第 4 幕 · 终焉核心',
};

const ORB_LABELS: Record<OrbType, string> = {
  lightning: '闪电球',
  frost: '寒冰球',
  dark: '黑暗球',
  plasma: '等离子',
};

const INTENT_BADGE_MAP: Record<IntentKind, string> = {
  attack: '攻击',
  attack_block: '攻+防',
  attack_debuff: '攻+负面',
  attack_buff: '攻+强化',
  block: '格挡',
  block_buff: '防+强化',
  buff: '强化',
  debuff: '负面',
  sleep: '沉睡',
  split: '分裂',
  stun: '眩晕',
  unknown: '特殊',
};

const STATUS_META: Record<StatusId, { label: string; isDebuff: boolean; desc: (n: number) => string }> = {
  strength: { label: '力量', isDebuff: false, desc: (n) => `攻击伤害 ${n >= 0 ? `+${n}` : n}` },
  dexterity: { label: '敏捷', isDebuff: false, desc: (n) => `从卡牌获得的格挡 ${n >= 0 ? `+${n}` : n}` },
  focus: { label: '集中', isDebuff: false, desc: (n) => `充能球效果 ${n >= 0 ? `+${n}` : n}` },
  vulnerable: { label: '易伤', isDebuff: true, desc: (n) => `受到的攻击伤害 +50%，持续 ${n} 回合` },
  weak: { label: '虚弱', isDebuff: true, desc: (n) => `攻击造成的伤害 -25%，持续 ${n} 回合` },
  frail: { label: '脆弱', isDebuff: true, desc: (n) => `从卡牌获得的格挡 -25%，持续 ${n} 回合` },
  poison: { label: '中毒', isDebuff: true, desc: (n) => `回合开始直接失去 ${n} 点生命（无视格挡）并递减 1 层` },
  corpse_explosion: { label: '尸爆', isDebuff: true, desc: (n) => `死亡时对全体敌人造成 ${n} 倍最大生命的爆炸伤害` },
  accuracy: { label: '精准', isDebuff: false, desc: (n) => `【小刀】伤害 +${n}` },
  after_image: { label: '余像', isDebuff: false, desc: (n) => `每打出一张牌获得 ${n} 点格挡` },
  infinite_blades: { label: '无限刀刃', isDebuff: false, desc: (n) => `每回合开始生成 ${n} 张【小刀】` },
  noxious_fumes: { label: '毒雾', isDebuff: false, desc: (n) => `每回合开始对全体敌人施加 ${n} 层中毒` },
  electrodynamics: { label: '电动力学', isDebuff: false, desc: () => '闪电球命中所有敌人' },
  loop: { label: '回路循环', isDebuff: false, desc: (n) => `回合开始额外触发最前排充能球被动 ${n} 次` },
  echo_form: { label: '回响形态', isDebuff: false, desc: (n) => `每回合前 ${n} 张打出的牌生效两次` },
  ritual: { label: '仪式', isDebuff: false, desc: (n) => `每回合结束获得 ${n} 点力量` },
  enrage: { label: '激怒', isDebuff: false, desc: (n) => `你每打出一张技能牌，该敌人获得 ${n} 点力量` },
  metallicize: { label: '金属化', isDebuff: false, desc: (n) => `每回合结束获得 ${n} 点格挡` },
  plated_armor: { label: '多层护甲', isDebuff: false, desc: (n) => `回合结束获得 ${n} 点格挡；受未格挡攻击减 1 层` },
  thorns: { label: '荆棘', isDebuff: false, desc: (n) => `受攻击时反弹 ${n} 点伤害` },
  vigor: { label: '活力', isDebuff: false, desc: (n) => `下一张攻击牌额外造成 ${n} 点伤害` },
  feel_no_pain: { label: '无惧疼痛', isDebuff: false, desc: (n) => `每消耗一张牌获得 ${n} 点格挡` },
  dark_embrace: { label: '黑暗之拥', isDebuff: false, desc: (n) => `每消耗一张牌抽 ${n} 张牌` },
  combust: { label: '自燃', isDebuff: false, desc: (n) => `回合结束失去 1 点生命并对全体敌人造成 ${n} 点伤害` },
  evolve: { label: '进化', isDebuff: false, desc: (n) => `每抽到状态牌抽 ${n} 张牌` },
  fire_breathing: { label: '火焰呼吸', isDebuff: false, desc: (n) => `每抽到状态或诅咒牌对全体敌人造成 ${n} 点伤害` },
  demon_form: { label: '恶魔形态', isDebuff: false, desc: (n) => `每回合开始获得 ${n} 点力量` },
  double_tap: { label: '双发', isDebuff: false, desc: (n) => `接下来 ${n} 张攻击牌打出两次` },
  no_draw: { label: '禁抽', isDebuff: true, desc: () => '本回合无法再抽牌' },
  lose_strength_eot: { label: '力量衰减', isDebuff: true, desc: (n) => `回合结束失去 ${n} 点力量` },
  regen: { label: '再生', isDebuff: false, desc: (n) => `回合结束恢复 ${n} 点生命并递减 1 层` },
  asleep: { label: '沉睡', isDebuff: false, desc: (n) => `沉睡 ${n} 回合，受到生命伤害立即惊醒` },
  curl_up: { label: '蜷身', isDebuff: false, desc: (n) => `首次受攻击生命伤害时获得 ${n} 点格挡` },
  angry: { label: '愤怒', isDebuff: false, desc: (n) => `受到攻击伤害时获得 ${n} 点力量` },
  artifact: { label: '人工制品', isDebuff: false, desc: (n) => `免疫接下来 ${n} 次负面状态` },
  entangled: { label: '缠绕', isDebuff: true, desc: () => '本回合无法打出攻击牌' },
  flight: { label: '飞行', isDebuff: false, desc: (n) => `受到的攻击伤害减半；再受 ${n} 次攻击后坠落眩晕` },
  slow: { label: '缓慢', isDebuff: true, desc: () => '本回合每打出一张牌，该敌人受到的攻击伤害 +10%' },
  slow_stacks: { label: '易损增幅', isDebuff: true, desc: (n) => `当前回合受到的攻击伤害 +${n * 10}%` },
  intangible: { label: '无形', isDebuff: false, desc: (n) => `受到的所有伤害降至 1，持续 ${n} 回合` },
  time_warp: { label: '时间怀表', isDebuff: false, desc: (n) => `计数 ${n}/12：满 12 张牌强制结束回合并令其 +2 力量` },
  curiosity: { label: '好奇', isDebuff: false, desc: (n) => `你每打出一张能力牌，该敌人获得 ${n} 点力量` },
  unawakened: { label: '未觉醒', isDebuff: false, desc: () => '首次生命归零时将满血觉醒重生进入第二形态' },
  invincible: { label: '坚不可摧', isDebuff: false, desc: (n) => `本回合最多还能受到 ${n} 点生命伤害（下回合恢复上限）` },
  invincible_cap: { label: '伤害上限', isDebuff: false, desc: (n) => `每回合最大可承受生命伤害为 ${n} 点` },
  beat_of_death: { label: '死亡律动', isDebuff: false, desc: (n) => `你每打出一张牌，立即对你造成 ${n} 点伤害（可被格挡）` },
};

function describeMoveEffects(
  move: EnemyMove,
  catalog: ContentCatalog,
  perHitDamage: number | null,
  hits: number,
  ascension: number
): string {
  if (move.intent === 'split') return '分裂为 2 只继承当前生命的史莱姆子体';
  if (move.intent === 'stun') return '被击落眩晕，本回合无法行动';
  if (move.escape) return '携款逃离战场';

  const parts: string[] = [];
  if (perHitDamage !== null && perHitDamage > 0) {
    parts.push(
      hits > 1
        ? `造成 ${perHitDamage}×${hits}（共 ${perHitDamage * hits}）点伤害`
        : `造成 ${perHitDamage} 点伤害`
    );
  }
  if (move.block && move.block > 0) {
    parts.push(move.intent === 'sleep' ? `沉睡蓄势，获得 ${move.block} 点格挡` : `获得 ${move.block} 点格挡`);
  }
  if (move.stealGold) {
    parts.push(`偷取 ${move.stealGold} 金币`);
  }
  if (move.clearSelfDebuffs) {
    parts.push('净除自身所有负面状态');
  }
  if (move.playerStatuses) {
    for (const [k, val] of Object.entries(move.playerStatuses)) {
      if (!val) continue;
      const st = k as StatusId;
      const label = STATUS_META[st]?.label ?? st;
      if (val < 0) {
        parts.push(`令你 ${label} ${val}`);
      } else {
        const shortHint =
          st === 'weak'
            ? '（攻击伤害 -25%）'
            : st === 'vulnerable'
              ? '（受伤 +50%）'
              : st === 'frail'
                ? '（卡牌格挡 -25%）'
                : st === 'entangled'
                  ? '（禁打攻击牌）'
                  : '';
        parts.push(`对你施加 ${val} 层${label}${shortHint}`);
      }
    }
  }
  if (move.selfStatuses) {
    for (const [k, val] of Object.entries(move.selfStatuses)) {
      if (!val) continue;
      const st = k as StatusId;
      const scaledVal = st === 'enrage' && ascension >= 18 ? val + 1 : val;
      const label = STATUS_META[st]?.label ?? st;
      const extra =
        st === 'enrage'
          ? `（你打技能牌它 +${scaledVal} 力量）`
          : st === 'ritual'
            ? `（每回合末 +${scaledVal} 力量）`
            : st === 'intangible'
              ? '（所有受伤降至 1）'
              : '';
      parts.push(`自身获得 ${scaledVal} ${st === 'strength' ? '点' : '层'}${label}${extra}`);
    }
  }
  if (move.addCardsToDiscard) {
    const cName = catalog.cards[move.addCardsToDiscard.cardId]?.name ?? move.addCardsToDiscard.cardId;
    parts.push(`向弃牌堆塞入 ${move.addCardsToDiscard.count} 张【${cName}】`);
  }
  if (move.addCardsToDraw && move.addCardsToDraw.length > 0) {
    const totalCount = move.addCardsToDraw.reduce((s, x) => s + x.count, 0);
    const names = move.addCardsToDraw
      .map((x) => catalog.cards[x.cardId]?.name ?? x.cardId)
      .join('/');
    parts.push(`向抽牌堆塞入 ${totalCount} 张状态牌（${names}）`);
  }

  if (parts.length === 0) {
    return '正在蓄力准备下一回合行动';
  }
  return parts.join(' · ');
}

function projectStatuses(map: Partial<Record<StatusId, number>>): StatusBadgeVM[] {
  const out: StatusBadgeVM[] = [];
  for (const [k, val] of Object.entries(map)) {
    if (val === undefined || k === 'invincible_cap') continue;
    if (val === 0 && k !== 'invincible') continue;
    const id = k as StatusId;
    const meta = STATUS_META[id];
    out.push({
      id,
      label: meta?.label ?? id,
      amount: val,
      isDebuff: meta
        ? id === 'strength' || id === 'dexterity' || id === 'focus'
          ? val < 0
          : meta.isDebuff
        : false,
      description: meta ? meta.desc(val) : `${id}: ${val}`,
    });
  }
  return out;
}

function projectDeckCard(uid: string, defId: string, catalog: ContentCatalog): DeckCardVM {
  const def = catalog.cards[defId]!;
  let baseDmg = 0;
  let baseBlk = 0;
  for (const e of def.effects) {
    if (e.kind === 'damage' || e.kind === 'finisher_damage') baseDmg = e.amount;
    if (e.kind === 'fiend_fire') baseDmg = e.baseDamagePerCard;
    if (e.kind === 'block') baseBlk = e.amount;
    if (e.kind === 'second_wind') baseBlk = e.blockPerNonAttack;
  }
  return {
    uid,
    defId,
    name: def.name,
    type: def.type,
    rarity: def.rarity,
    cost: def.cost,
    upgraded: Boolean(def.upgraded),
    canUpgrade: Boolean(def.upgradesTo),
    cannotPurge: Boolean(def.cannotPurge),
    description: def.descriptionTemplate
      .replace(/\{damage\}/g, String(baseDmg))
      .replace(/\{block\}/g, String(baseBlk)),
  };
}

function computeForwardReachableSet(state: RunState): Set<string> {
  const set = new Set<string>();
  const seeds = state.currentNodeId ? [state.currentNodeId] : state.map.startNodeIds;
  const queue = [...seeds];
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (set.has(id)) continue;
    set.add(id);
    const node = state.map.nodes[id];
    if (node) {
      for (const nxt of node.nextIds) {
        if (!set.has(nxt)) queue.push(nxt);
      }
    }
  }
  return set;
}

export function projectViewModel(
  state: RunState,
  catalog: ContentCatalog,
  selectedTargetEnemyUid?: string,
  customActTitles?: Record<1 | 2 | 3 | 4, string>
): GameViewModel {
  const asc = state.ascension ?? 0;
  const keys = state.keys ?? { ruby: false, emerald: false, sapphire: false };
  const charDef = catalog.characters[state.characterId];
  const displayCharName = charDef?.name ?? state.characterName;

  const immediateIds = state.currentNodeId
    ? state.map.nodes[state.currentNodeId]?.nextIds ?? []
    : state.map.startNodeIds;
  const reachableNodeIds = state.phase === 'map' ? immediateIds : [];
  const reachableSet = new Set(reachableNodeIds);
  const forwardSet = computeForwardReachableSet(state);
  const visitedSet = new Set(state.visitedNodeIds);

  const mapNodes: MapNodeVM[] = Object.values(state.map.nodes)
    .sort((a, b) => a.floor - b.floor || a.col - b.col)
    .map((n) => ({
      ...n,
      globalFloor: state.act === 4 ? 45 + n.floor : (state.act - 1) * 15 + n.floor,
      reachable: reachableSet.has(n.id),
      forwardReachable: forwardSet.has(n.id),
      visited: visitedSet.has(n.id),
      isCurrent: state.currentNodeId === n.id,
    }));

  const bossEnc = catalog.encounters.find((e) => e.id === state.map.bossEncounterId);
  const bossName = bossEnc?.name ?? `第 ${state.act} 幕首领`;

  const relics: RelicVM[] = state.relics.map((r) => {
    const def = catalog.relics[r.id];
    return {
      id: r.id,
      name: def?.name ?? r.id,
      rarity: def?.rarity ?? 'common',
      description: def?.description ?? '',
      counter: r.counter,
      activeHighlight:
        (r.id === 'pen_nib' && r.counter === 9) ||
        (r.id === 'red_skull' && Boolean(r.usedThisCombat)),
    };
  });

  const bossRelicChoices: RelicVM[] = (state.bossRelicChoices ?? []).map((rid) => {
    const def = catalog.relics[rid];
    return {
      id: rid,
      name: def?.name ?? rid,
      rarity: 'boss',
      description: def?.description ?? '',
    };
  });

  const potions: PotionSlotVM[] = state.potions.map((pid, idx) => {
    if (!pid) {
      return { slotIndex: idx, id: null, name: null, description: null, target: null, canUse: false };
    }
    const pDef = catalog.potions[pid]!;
    return {
      slotIndex: idx,
      id: pid,
      name: pDef.name,
      description: pDef.description,
      target: pDef.target,
      canUse: state.phase === 'combat' && !state.combat?.pendingChoice,
    };
  });

  const masterDeck = state.masterDeck.map((c) => projectDeckCard(c.uid, c.defId, catalog));

  let combatVM: CombatVM | null = null;
  if (state.combat) {
    const c = state.combat;
    const enc = catalog.encounters.find((e) => e.id === c.encounterId);
    const aliveEnemies = c.enemies.filter((e) => e.hp > 0 && !e.escaped);
    let incomingTotalDamage = 0;

    const enemiesVM: EnemyVM[] = aliveEnemies.map((e) => {
      const eDef = catalog.enemies[e.defId];
      const displayEnemyName = eDef?.name ?? e.name;
      const tier = eDef?.tier ?? 'normal';
      const ascBonus = getAscensionEnemyDamageBonus(asc, tier);

      const m = e.currentMove;
      const rawBase = m.useDividerFormula
        ? Math.floor(state.hp / 12) + 1
        : m.damage !== undefined
          ? m.damage + (m.damage > 0 ? ascBonus : 0)
          : undefined;
      const priorUses = m.escalateHitsPerUse
        ? e.moveHistory.filter((id) => id === m.id).length
        : 0;
      const hits = (m.hits ?? 1) + priorUses;
      const perHit =
        rawBase !== undefined && rawBase > 0 && m.intent !== 'stun'
          ? computeEnemyIntentDamage(rawBase, e.statuses, c.playerStatuses)
          : null;
      const total = perHit !== null ? perHit * hits : 0;

      const willDieToPoison =
        (e.statuses.poison ?? 0) >= e.hp &&
        !(e.statuses.unawakened && e.statuses.unawakened > 0) &&
        (e.statuses.invincible === undefined || e.statuses.invincible >= e.hp);

      if (!willDieToPoison) {
        incomingTotalDamage += total;
      }

      const intentSummary = describeMoveEffects(m, catalog, perHit, hits, asc);
      let intentMathDetail: string | null = null;
      if (rawBase !== undefined && perHit !== null && m.intent !== 'stun') {
        const str = e.statuses.strength ?? 0;
        const wk = (e.statuses.weak ?? 0) > 0 ? ' × 0.75(虚弱)' : '';
        const vuln = (c.playerStatuses.vulnerable ?? 0) > 0 ? ' × 1.5(你易伤)' : '';
        intentMathDetail = `伤害构成：基础 ${rawBase}${str !== 0 ? (str > 0 ? ` + 力量 ${str}` : ` - 力量 ${Math.abs(str)}`) : ''}${wk}${vuln} = 单段 ${perHit}${hits > 1 ? ` × ${hits} 段` : ''}`;
      }

      const movePool: EnemyMoveInfoVM[] = (eDef?.moves ?? [m]).map((mv) => {
        const mvBase = mv.useDividerFormula
          ? Math.floor(state.hp / 12) + 1
          : mv.damage !== undefined
            ? mv.damage + (mv.damage > 0 ? ascBonus : 0)
            : undefined;
        const mvHits =
          (mv.hits ?? 1) +
          (mv.escalateHitsPerUse ? e.moveHistory.filter((id) => id === mv.id).length : 0);
        const mvPerHit =
          mvBase !== undefined && mvBase > 0
            ? computeEnemyIntentDamage(mvBase, e.statuses, c.playerStatuses)
            : null;
        return {
          id: mv.id,
          name: mv.name,
          intent: mv.intent,
          intentBadge: INTENT_BADGE_MAP[mv.intent] ?? '行动',
          summary: describeMoveEffects(mv, catalog, mvPerHit, mvHits, asc),
          isCurrent: mv.id === m.id,
        };
      });

      return {
        uid: e.uid,
        defId: e.defId,
        name: displayEnemyName,
        tier,
        hp: e.hp,
        maxHp: e.maxHp,
        block: e.block,
        intent: m.intent,
        intentBadge: INTENT_BADGE_MAP[m.intent] ?? '行动',
        moveName: willDieToPoison ? `${m.name}（回合初毒发阵亡）` : m.name,
        intentSummary,
        intentMathDetail,
        intentDamagePerHit: perHit,
        intentHits: hits,
        intentTotalDamage: willDieToPoison ? 0 : total,
        statuses: projectStatuses(e.statuses),
        movePool,
      };
    });

    const focus = c.playerStatuses.focus ?? 0;
    const orbsVM: OrbVM[] = c.orbs.map((o, idx) => {
      const nums = computeOrbNumbers(o, focus);
      return {
        uid: o.uid,
        type: o.type,
        label: ORB_LABELS[o.type],
        passive: nums.passive,
        evoke: nums.evoke,
        isFront: idx === 0,
      };
    });

    const frostEndBlock = orbsVM.reduce((sum, o, idx) => {
      if (o.type !== 'frost') return sum;
      const extraCable = idx === 0 && state.relics.some((r) => r.id === 'gold_plated_cables') ? o.passive : 0;
      return sum + o.passive + extraCable;
    }, 0);

    const autoEndBlock =
      frostEndBlock +
      (c.playerStatuses.metallicize ?? 0) +
      (c.playerStatuses.plated_armor ?? 0) +
      (c.playerBlock + frostEndBlock === 0 && state.relics.some((r) => r.id === 'orichalcum') ? 6 : 0);

    const incomingNetHpLoss = Math.max(0, incomingTotalDamage - (c.playerBlock + autoEndBlock));

    const handVM: HandCardVM[] = c.hand.map((ci) => {
      const def = catalog.cards[ci.defId]!;
      return {
        uid: ci.uid,
        defId: ci.defId,
        name: def.name,
        type: def.type,
        rarity: def.rarity,
        target: def.target,
        upgraded: Boolean(def.upgraded),
        exhaust: Boolean(def.exhaust),
        ethereal: Boolean(def.ethereal),
        preview: previewCardStats(state, catalog, ci, selectedTargetEnemyUid),
      };
    });

    combatVM = {
      encounterName: enc?.name ?? c.encounterId,
      roomType: c.roomType,
      isBurningElite: Boolean(c.isBurningElite),
      turn: c.turn,
      energy: c.energy,
      maxEnergy: c.maxEnergy,
      playerBlock: c.playerBlock,
      playerStatuses: projectStatuses(c.playerStatuses),
      orbSlots: c.orbSlots,
      orbs: orbsVM,
      enemies: enemiesVM,
      incomingTotalDamage,
      incomingNetHpLoss,
      hand: handVM,
      drawPile: c.drawPile.map((ci) => projectDeckCard(ci.uid, ci.defId, catalog)),
      discardPile: c.discardPile.map((ci) => projectDeckCard(ci.uid, ci.defId, catalog)),
      exhaustPile: c.exhaustPile.map((ci) => projectDeckCard(ci.uid, ci.defId, catalog)),
      pendingChoice: c.pendingChoice,
    };
  }

  const rewards: RewardVM[] = state.rewards.map((rw) => {
    if (rw.kind === 'gold') {
      return { id: rw.id, kind: 'gold', label: `${rw.amount} 金币`, claimed: rw.claimed };
    }
    if (rw.kind === 'emerald_key') {
      return {
        id: rw.id,
        kind: 'emerald_key',
        label: '🟢 绿宝石钥匙（解锁第 4 幕终焉核心的三枚圣钥之一）',
        claimed: rw.claimed,
      };
    }
    if (rw.kind === 'sapphire_key') {
      return {
        id: rw.id,
        kind: 'sapphire_key',
        label: '🔵 蓝宝石钥匙（与本宝箱遗物二选一，集齐三钥解锁第 4 幕）',
        claimed: rw.claimed,
      };
    }
    if (rw.kind === 'potion') {
      const p = catalog.potions[rw.potionId];
      return { id: rw.id, kind: 'potion', label: `药水：${p?.name ?? rw.potionId}（${p?.description ?? ''}）`, claimed: rw.claimed };
    }
    if (rw.kind === 'relic') {
      const r = catalog.relics[rw.relicId];
      const excl = rw.linkedSapphireId ? '【与蓝宝石钥匙二选一】' : '';
      return { id: rw.id, kind: 'relic', label: `遗物${excl}：${r?.name ?? rw.relicId}（${r?.description ?? ''}）`, claimed: rw.claimed };
    }
    return {
      id: rw.id,
      kind: 'cards',
      label: '选择 1 张卡牌加入牌组（可跳过）',
      claimed: rw.claimed,
      cards: rw.cardIds.map((cid, i) => projectDeckCard(`rwc_${i}_${cid}`, cid, catalog)),
    };
  });

  let shopVM: ShopVM | null = null;
  if (state.shop) {
    const s = state.shop;
    const hasPurgeable = state.masterDeck.some((c) => !catalog.cards[c.defId]?.cannotPurge);
    shopVM = {
      cards: s.cards.map((c) => ({
        offerId: c.id,
        price: c.price,
        sold: c.sold,
        onSale: Boolean(c.onSale),
        affordable: state.gold >= c.price,
        card: projectDeckCard(c.id, c.cardId, catalog),
      })),
      relics: s.relics.map((r) => {
        const def = catalog.relics[r.relicId];
        return {
          offerId: r.id,
          relicId: r.relicId,
          name: def?.name ?? r.relicId,
          description: def?.description ?? '',
          price: r.price,
          sold: r.sold,
          affordable: state.gold >= r.price,
        };
      }),
      potions: s.potions.map((p) => {
        const def = catalog.potions[p.potionId];
        return {
          offerId: p.id,
          potionId: p.potionId,
          name: def?.name ?? p.potionId,
          description: def?.description ?? '',
          price: p.price,
          sold: p.sold,
          affordable: state.gold >= p.price,
        };
      }),
      purgePrice: s.purgePrice,
      purgeUsed: s.purgeUsed,
      canPurge: !s.purgeUsed && state.gold >= s.purgePrice && hasPurgeable,
      pendingPurge: state.shopPendingPurge,
    };
  }

  let eventVM: EventVM | null = null;
  if (state.activeEvent) {
    const evDef = catalog.events.find((e) => e.id === state.activeEvent!.eventId);
    if (evDef) {
      eventVM = {
        eventId: evDef.id,
        title: evDef.title,
        narrative: evDef.narrative,
        resolvedText: state.activeEvent.resolvedText,
        pendingDeckAction: state.activeEvent.pendingDeckAction,
        options: evDef.options.map((o) => ({
          id: o.id,
          label: o.label,
          hint: o.hint,
          enabled: !o.requiresGold || state.gold >= o.requiresGold,
        })),
      };
    }
  }

  const titles = customActTitles ?? DEFAULT_ACT_TITLES;

  return {
    seed: state.seed,
    ascension: asc,
    keys,
    characterId: state.characterId,
    characterName: displayCharName,
    availableCharacters: Object.values(catalog.characters),
    hp: state.hp,
    maxHp: state.maxHp,
    gold: state.gold,
    act: state.act,
    actTitle: titles[state.act],
    floor: state.floor,
    maxFloorDisplay: state.act === 4 || (keys.ruby && keys.emerald && keys.sapphire) ? 49 : 45,
    currentNodeId: state.currentNodeId,
    phase: state.phase,
    bossName,
    relics,
    bossRelicChoices,
    potions,
    masterDeck,
    mapNodes,
    reachableNodeIds,
    neowOptions: state.neowOptions,
    combat: combatVM,
    rewards,
    shop: shopVM,
    restPendingUpgrade: state.restPendingUpgrade,
    restHealAmount: Math.max(1, Math.floor(state.maxHp * 0.3)),
    canRecallRubyKey: state.act <= 3 && !keys.ruby,
    event: eventVM,
    stats: state.stats,
    logs: state.logs,
  };
}
