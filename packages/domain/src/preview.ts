import type {
  CardDef,
  CardInstance,
  CombatState,
  ContentCatalog,
  EnemyDef,
  EnemyInstance,
  OrbInstance,
  RunState,
} from './types.js';

export interface CardPreview {
  effectiveCost: number;
  playable: boolean;
  unplayableReason?: string;
  baseDamage: number | null;
  finalDamage: number | null;
  hits: number;
  totalDamage: number | null;
  damageModified: 'up' | 'down' | 'none';
  baseBlock: number | null;
  finalBlock: number | null;
  blockModified: 'up' | 'down' | 'none';
  wouldKillTarget: boolean;
  renderedDescription: string;
}

export function getAscensionEnemyDamageBonus(
  ascension: number,
  tier: EnemyDef['tier']
): number {
  if (tier === 'normal' && ascension >= 2) return ascension >= 17 ? 2 : 1;
  if (tier === 'elite' && ascension >= 3) return ascension >= 18 ? 3 : 2;
  if (tier === 'boss' && ascension >= 4) return ascension >= 19 ? 4 : 2;
  return 0;
}

export function computeOrbNumbers(
  orb: OrbInstance,
  focus: number
): { passive: number; evoke: number } {
  if (orb.type === 'lightning') {
    return { passive: Math.max(0, 3 + focus), evoke: Math.max(0, 8 + focus) };
  }
  if (orb.type === 'frost') {
    return { passive: Math.max(0, 2 + focus), evoke: Math.max(0, 5 + focus) };
  }
  if (orb.type === 'dark') {
    return { passive: Math.max(0, 6 + focus), evoke: Math.max(0, orb.evokeAmount) };
  }
  return { passive: 1, evoke: 2 };
}

export function countStrikesInCombatOrDeck(state: RunState, catalog: ContentCatalog): number {
  const all: CardInstance[] = state.combat
    ? [...state.combat.hand, ...state.combat.drawPile, ...state.combat.discardPile]
    : state.masterDeck;
  return all.filter((ci) => {
    const def = catalog.cards[ci.defId];
    return def?.tags?.includes('strike') || def?.name.includes('打击') || def?.id.includes('strike');
  }).length;
}

export function getEffectiveCardCost(card: CardInstance, def: CardDef, combat: CombatState | null): number {
  if (def.cost < 0) return def.cost;
  if (card.costOverrideThisTurn !== undefined) return Math.max(0, card.costOverrideThisTurn);
  if (card.costOverrideCombat !== undefined) return Math.max(0, card.costOverrideCombat);
  let cost = def.cost;
  if (def.costReducedOnHpLoss && combat) {
    cost = Math.max(0, cost - combat.hpLostThisCombat);
  }
  return cost;
}

export function computeSingleAttackDamage(params: {
  base: number;
  playerStatuses: CombatState['playerStatuses'];
  enemyStatuses?: EnemyInstance['statuses'];
  relicIds: Set<string>;
  penNibReady: boolean;
  isFirstAttackOfCombat: boolean;
  strengthMultiplier?: number;
  isShiv?: boolean;
}): number {
  const str = (params.playerStatuses.strength ?? 0) * (params.strengthMultiplier ?? 1);
  const vigor = params.playerStatuses.vigor ?? 0;
  const accuracy = params.isShiv ? params.playerStatuses.accuracy ?? 0 : 0;
  const akabeko = params.isFirstAttackOfCombat && params.relicIds.has('akabeko') ? 8 : 0;
  let dmg = params.base + str + vigor + accuracy + akabeko;

  if ((params.playerStatuses.weak ?? 0) > 0) {
    dmg = Math.floor(dmg * 0.75);
  }
  if (params.penNibReady) {
    dmg = dmg * 2;
  }
  if (params.enemyStatuses) {
    if ((params.enemyStatuses.vulnerable ?? 0) > 0) {
      const mult = params.relicIds.has('paper_phrog') ? 1.75 : 1.5;
      dmg = Math.floor(dmg * mult);
    }
    if ((params.enemyStatuses.slow_stacks ?? 0) > 0) {
      dmg = Math.floor(dmg * (1 + (params.enemyStatuses.slow_stacks ?? 0) * 0.1));
    }
    if ((params.enemyStatuses.flight ?? 0) > 0) {
      dmg = Math.floor(dmg * 0.5);
    }
    if ((params.enemyStatuses.intangible ?? 0) > 0 && dmg > 1) {
      dmg = 1;
    }
  }
  return Math.max(0, dmg);
}

export function computePlayerBlockGain(
  baseBlock: number,
  playerStatuses: CombatState['playerStatuses']
): number {
  const dex = playerStatuses.dexterity ?? 0;
  let blk = baseBlock + dex;
  if ((playerStatuses.frail ?? 0) > 0) {
    blk = Math.floor(blk * 0.75);
  }
  return Math.max(0, blk);
}

export function computeEnemyIntentDamage(
  baseDamage: number,
  enemyStatuses: EnemyInstance['statuses'],
  playerStatuses: CombatState['playerStatuses']
): number {
  let dmg = baseDamage + (enemyStatuses.strength ?? 0);
  if ((enemyStatuses.weak ?? 0) > 0) {
    dmg = Math.floor(dmg * 0.75);
  }
  if ((playerStatuses.vulnerable ?? 0) > 0) {
    dmg = Math.floor(dmg * 1.5);
  }
  if ((playerStatuses.intangible ?? 0) > 0 && dmg > 1) {
    dmg = 1;
  }
  return Math.max(0, dmg);
}

export function previewCardStats(
  state: RunState,
  catalog: ContentCatalog,
  card: CardInstance,
  targetEnemyUid?: string
): CardPreview {
  const def = catalog.cards[card.defId];
  if (!def) {
    return {
      effectiveCost: 0,
      playable: false,
      unplayableReason: '未知卡牌',
      baseDamage: null,
      finalDamage: null,
      hits: 1,
      totalDamage: null,
      damageModified: 'none',
      baseBlock: null,
      finalBlock: null,
      blockModified: 'none',
      wouldKillTarget: false,
      renderedDescription: '',
    };
  }

  const combat = state.combat;
  const effectiveCost = getEffectiveCardCost(card, def, combat);
  let playable = true;
  let unplayableReason: string | undefined;

  if (!combat) {
    playable = false;
    unplayableReason = '非战斗阶段';
  } else if (combat.pendingChoice) {
    playable = false;
    unplayableReason = '请先完成当前卡牌选择';
  } else if (def.cost < 0) {
    playable = false;
    unplayableReason = '状态/诅咒牌无法主动打出';
  } else if ((combat.playerStatuses.entangled ?? 0) > 0 && def.type === 'attack') {
    playable = false;
    unplayableReason = '被缠绕：本回合无法打出攻击牌';
  } else if (
    state.relics.some((r) => r.id === 'velvet_choker') &&
    combat.cardsPlayedThisTurn >= 6
  ) {
    playable = false;
    unplayableReason = '天鹅绒颈圈：每回合最多打出 6 张牌';
  } else if (effectiveCost > combat.energy) {
    playable = false;
    unplayableReason = '能量不足';
  }

  let baseDamage: number | null = null;
  let finalDamage: number | null = null;
  let hits = 1;
  let baseBlock: number | null = null;
  let finalBlock: number | null = null;

  const relicIds = new Set(state.relics.map((r) => r.id));
  const penNib = state.relics.find((r) => r.id === 'pen_nib');
  const penNibReady = penNib?.counter === 9;
  const akabekoRelic = state.relics.find((r) => r.id === 'akabeko');
  const isFirstAttackOfCombat = Boolean(akabekoRelic && !akabekoRelic.usedThisCombat);

  const targetEnemy =
    combat?.enemies.find((e) => e.uid === targetEnemyUid && e.hp > 0 && !e.escaped) ??
    (combat?.enemies.filter((e) => e.hp > 0 && !e.escaped).length === 1
      ? combat.enemies.find((e) => e.hp > 0 && !e.escaped)
      : undefined);

  for (const eff of def.effects) {
    if (eff.kind === 'damage' && baseDamage === null) {
      let rawBase = eff.amount;
      if (eff.useCurrentBlock) rawBase = combat ? combat.playerBlock : 0;
      if (eff.bonusPerStrikeInDeck) {
        rawBase += eff.bonusPerStrikeInDeck * countStrikesInCombatOrDeck(state, catalog);
      }
      baseDamage = rawBase;
      hits = eff.hits ?? 1;
      if (eff.doubleHitsIfPoisoned && targetEnemy && (targetEnemy.statuses.poison ?? 0) > 0) {
        hits *= 2;
      }
      finalDamage = combat
        ? computeSingleAttackDamage({
            base: rawBase,
            playerStatuses: combat.playerStatuses,
            enemyStatuses: eff.allEnemies ? undefined : targetEnemy?.statuses,
            relicIds,
            penNibReady,
            isFirstAttackOfCombat,
            strengthMultiplier: eff.strengthMultiplier,
            isShiv: eff.isShiv,
          })
        : rawBase;
    } else if (eff.kind === 'finisher_damage' && baseDamage === null) {
      baseDamage = eff.amount;
      hits = combat ? combat.attacksPlayedThisTurn : 0;
      finalDamage = combat
        ? computeSingleAttackDamage({
            base: eff.amount,
            playerStatuses: combat.playerStatuses,
            enemyStatuses: targetEnemy?.statuses,
            relicIds,
            penNibReady,
            isFirstAttackOfCombat,
          })
        : eff.amount;
    } else if (eff.kind === 'fiend_fire' && baseDamage === null) {
      baseDamage = eff.baseDamagePerCard;
      const otherHandCount = combat ? Math.max(0, combat.hand.filter((c) => c.uid !== card.uid).length) : 1;
      hits = Math.max(1, otherHandCount);
      finalDamage = combat
        ? computeSingleAttackDamage({
            base: eff.baseDamagePerCard,
            playerStatuses: combat.playerStatuses,
            enemyStatuses: targetEnemy?.statuses,
            relicIds,
            penNibReady,
            isFirstAttackOfCombat,
          })
        : eff.baseDamagePerCard;
    } else if (eff.kind === 'block' && baseBlock === null) {
      baseBlock = eff.amount;
      finalBlock = combat ? computePlayerBlockGain(eff.amount, combat.playerStatuses) : eff.amount;
    } else if (eff.kind === 'second_wind' && baseBlock === null) {
      baseBlock = eff.blockPerNonAttack;
      finalBlock = combat
        ? computePlayerBlockGain(eff.blockPerNonAttack, combat.playerStatuses)
        : eff.blockPerNonAttack;
    }
  }

  const damageModified: 'up' | 'down' | 'none' =
    baseDamage !== null && finalDamage !== null
      ? finalDamage > baseDamage
        ? 'up'
        : finalDamage < baseDamage
          ? 'down'
          : 'none'
      : 'none';

  const blockModified: 'up' | 'down' | 'none' =
    baseBlock !== null && finalBlock !== null
      ? finalBlock > baseBlock
        ? 'up'
        : finalBlock < baseBlock
          ? 'down'
          : 'none'
      : 'none';

  const echoActive = Boolean(
    combat && combat.echoedCardsThisTurn < (combat.playerStatuses.echo_form ?? 0)
  );
  const repeatMult =
    1 +
    (combat && (combat.playerStatuses.double_tap ?? 0) > 0 && def.type === 'attack' ? 1 : 0) +
    (echoActive ? 1 : 0);

  let totalDamage = finalDamage !== null ? finalDamage * hits * repeatMult : null;
  if (
    totalDamage !== null &&
    targetEnemy &&
    targetEnemy.statuses.invincible !== undefined
  ) {
    const maxThroughShield = targetEnemy.block + targetEnemy.statuses.invincible;
    totalDamage = Math.min(totalDamage, maxThroughShield);
  }

  const wouldKillTarget = Boolean(
    targetEnemy &&
      !(targetEnemy.statuses.unawakened && targetEnemy.statuses.unawakened > 0) &&
      totalDamage !== null &&
      totalDamage > 0 &&
      totalDamage >= targetEnemy.hp + targetEnemy.block
  );

  const renderedDescription = def.descriptionTemplate
    .replace(/\{damage\}/g, String(finalDamage ?? baseDamage ?? 0))
    .replace(/\{block\}/g, String(finalBlock ?? baseBlock ?? 0));

  return {
    effectiveCost,
    playable,
    unplayableReason,
    baseDamage,
    finalDamage,
    hits,
    totalDamage,
    damageModified,
    baseBlock,
    finalBlock,
    blockModified,
    wouldKillTarget,
    renderedDescription,
  };
}
