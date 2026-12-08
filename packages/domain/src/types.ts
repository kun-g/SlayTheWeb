import type { RngStreams } from './prng.js';

export type CharacterId = 'ironclad' | 'silent' | 'defect';
export type CardType = 'attack' | 'skill' | 'power' | 'status' | 'curse';
export type CardRarity = 'starter' | 'common' | 'uncommon' | 'rare' | 'special' | 'curse';
export type CardTarget = 'enemy' | 'all_enemies' | 'self';
export type OrbType = 'lightning' | 'frost' | 'dark' | 'plasma';

export type StatusId =
  | 'strength'
  | 'dexterity'
  | 'focus'
  | 'vulnerable'
  | 'weak'
  | 'frail'
  | 'poison'
  | 'corpse_explosion'
  | 'accuracy'
  | 'after_image'
  | 'infinite_blades'
  | 'noxious_fumes'
  | 'electrodynamics'
  | 'loop'
  | 'echo_form'
  | 'ritual'
  | 'enrage'
  | 'metallicize'
  | 'plated_armor'
  | 'thorns'
  | 'vigor'
  | 'feel_no_pain'
  | 'dark_embrace'
  | 'combust'
  | 'evolve'
  | 'fire_breathing'
  | 'demon_form'
  | 'double_tap'
  | 'no_draw'
  | 'lose_strength_eot'
  | 'regen'
  | 'asleep'
  | 'curl_up'
  | 'angry'
  | 'artifact'
  | 'entangled'
  | 'flight'
  | 'slow'
  | 'slow_stacks'
  | 'intangible'
  | 'time_warp'
  | 'curiosity'
  | 'unawakened'
  | 'invincible'
  | 'invincible_cap'
  | 'beat_of_death';

export type StatusMap = Partial<Record<StatusId, number>>;

export interface OrbInstance {
  uid: string;
  type: OrbType;
  evokeAmount: number;
}

export type EffectAtom =
  | {
      kind: 'damage';
      amount: number;
      hits?: number;
      strengthMultiplier?: number;
      bonusPerStrikeInDeck?: number;
      useCurrentBlock?: boolean;
      lifesteal?: boolean;
      allEnemies?: boolean;
      feedMaxHp?: number;
      doubleHitsIfPoisoned?: boolean;
      isShiv?: boolean;
    }
  | { kind: 'finisher_damage'; amount: number }
  | { kind: 'block'; amount: number }
  | { kind: 'apply_status'; target: 'self' | 'enemy' | 'all_enemies'; status: StatusId; amount: number }
  | { kind: 'multiply_status'; target: 'self' | 'enemy'; status: StatusId; factor: number }
  | { kind: 'draw'; count: number }
  | { kind: 'compile_driver_draw' }
  | { kind: 'gain_energy'; amount: number }
  | { kind: 'lose_hp'; amount: number }
  | { kind: 'heal'; amount: number }
  | { kind: 'add_card'; cardId: string; destination: 'hand' | 'discard' | 'draw_random'; count: number }
  | { kind: 'choice_discard_hand'; count: number; random?: boolean }
  | { kind: 'choice_exhaust_hand'; count: number; random?: boolean; blockPerCard?: number; drawPerCard?: number }
  | { kind: 'choice_upgrade_hand'; count: number; allHand?: boolean }
  | { kind: 'choice_discard_to_draw_top'; count: number }
  | { kind: 'choice_seek_draw_pile'; count: number }
  | { kind: 'calculated_gamble' }
  | { kind: 'fiend_fire'; baseDamagePerCard: number }
  | { kind: 'second_wind'; blockPerNonAttack: number }
  | { kind: 'dropkick_combo' }
  | { kind: 'channel_orb'; orbType: OrbType; count: number }
  | { kind: 'evoke_orb'; times: number; allOrbs?: boolean }
  | { kind: 'increase_orb_slots'; amount: number }
  | { kind: 'consume_orb_slot_for_focus'; focusGain: number };

export interface CardDef {
  id: string;
  name: string;
  character?: CharacterId | 'colorless';
  type: CardType;
  rarity: CardRarity;
  cost: number;
  target: CardTarget;
  upgraded?: boolean;
  upgradesTo?: string;
  exhaust?: boolean;
  ethereal?: boolean;
  innate?: boolean;
  cannotPurge?: boolean;
  costReducedOnHpLoss?: boolean;
  tags?: string[];
  descriptionTemplate: string;
  effects: EffectAtom[];
  endOfTurnAutoEffect?: { kind: 'burn_damage'; amount: number } | { kind: 'regret_lose_hp_per_hand' };
}

export interface CardInstance {
  uid: string;
  defId: string;
  costOverrideThisTurn?: number;
  costOverrideCombat?: number;
}

export type RelicRarity = 'starter' | 'common' | 'uncommon' | 'rare' | 'boss' | 'shop' | 'special';

export interface RelicDef {
  id: string;
  name: string;
  character?: CharacterId;
  rarity: RelicRarity;
  description: string;
  price: number;
}

export interface RelicInstance {
  id: string;
  counter?: number;
  usedThisCombat?: boolean;
}

export interface PotionDef {
  id: string;
  name: string;
  character?: CharacterId;
  rarity: 'common' | 'uncommon' | 'rare';
  target: 'enemy' | 'self';
  combatOnly: boolean;
  description: string;
  price: number;
  effects: EffectAtom[];
}

export type IntentKind =
  | 'attack'
  | 'attack_block'
  | 'attack_debuff'
  | 'attack_buff'
  | 'block'
  | 'block_buff'
  | 'buff'
  | 'debuff'
  | 'sleep'
  | 'split'
  | 'stun'
  | 'unknown';

export interface EnemyMove {
  id: string;
  name: string;
  intent: IntentKind;
  damage?: number;
  hits?: number;
  useDividerFormula?: boolean;
  escalateHitsPerUse?: boolean;
  block?: number;
  selfStatuses?: StatusMap;
  playerStatuses?: StatusMap;
  clearSelfDebuffs?: boolean;
  addCardsToDiscard?: { cardId: string; count: number };
  addCardsToDraw?: { cardId: string; count: number }[];
  stealGold?: number;
  escape?: boolean;
}

export type EnemyAiPattern =
  | { kind: 'fixed_cycle'; startIndex?: number; firstMoveId?: string; cycleMoveIds: string[] }
  | { kind: 'weighted_no_repeat'; weights: { moveId: string; weight: number; maxStreak: number }[]; firstMoveId?: string }
  | { kind: 'lagavulin' }
  | { kind: 'gremlin_nob' }
  | { kind: 'slime_boss' }
  | { kind: 'hexaghost' }
  | { kind: 'the_champ' }
  | { kind: 'awakened_one' }
  | { kind: 'corrupt_heart' };

export interface EnemyDef {
  id: string;
  name: string;
  tier: 'normal' | 'elite' | 'boss';
  minHp: number;
  maxHp: number;
  initialStatuses?: StatusMap;
  initialBlock?: number;
  splitAtHalfHpInto?: [string, string];
  moves: EnemyMove[];
  ai: EnemyAiPattern;
}

export interface EncounterDef {
  id: string;
  name: string;
  act: 1 | 2 | 3 | 4;
  pool: 'easy' | 'hard' | 'elite' | 'boss';
  enemies: string[];
}

export type EventOutcomeAtom =
  | { kind: 'heal_pct'; pct: number }
  | { kind: 'heal_flat'; amount: number }
  | { kind: 'lose_hp'; amount: number }
  | { kind: 'gain_max_hp'; amount: number }
  | { kind: 'lose_max_hp_pct'; pct: number }
  | { kind: 'gain_gold'; amount: number }
  | { kind: 'lose_gold'; amount: number }
  | { kind: 'add_card'; cardId: string; count?: number }
  | { kind: 'gain_random_relic' }
  | { kind: 'gain_specific_relic'; relicId: string }
  | { kind: 'upgrade_random_cards'; count: number }
  | { kind: 'upgrade_all_starters' }
  | { kind: 'choose_remove_deck_card' }
  | { kind: 'choose_upgrade_deck_card' };

export interface EventOptionDef {
  id: string;
  label: string;
  hint: string;
  requiresGold?: number;
  outcomes: EventOutcomeAtom[];
  resultText: string;
}

export interface EventDef {
  id: string;
  act?: 1 | 2 | 3 | 'any';
  title: string;
  narrative: string;
  options: EventOptionDef[];
}

export interface CharacterDef {
  id: CharacterId;
  name: string;
  title: string;
  maxHp: number;
  starterRelic: string;
  starterDeck: string[];
  orbSlots: number;
  summary: string;
}

export interface ContentCatalog {
  characters: Record<CharacterId, CharacterDef>;
  cards: Record<string, CardDef>;
  relics: Record<string, RelicDef>;
  potions: Record<string, PotionDef>;
  enemies: Record<string, EnemyDef>;
  encounters: EncounterDef[];
  events: EventDef[];
  starterDeck: string[];
  starterRelic: string;
}

export type RoomType = 'monster' | 'elite' | 'rest' | 'shop' | 'event' | 'treasure' | 'boss';

export interface MapNode {
  id: string;
  floor: number;
  col: number;
  type: RoomType;
  nextIds: string[];
  isBurningElite?: boolean;
}

export interface MapGraph {
  act: number;
  bossEncounterId: string;
  nodes: Record<string, MapNode>;
  startNodeIds: string[];
}

export interface EnemyInstance {
  uid: string;
  defId: string;
  name: string;
  hp: number;
  maxHp: number;
  block: number;
  statuses: StatusMap;
  currentMove: EnemyMove;
  moveHistory: string[];
  turnCount: number;
  phase2Triggered?: boolean;
  escaped?: boolean;
}

export type PendingChoice =
  | {
      kind: 'discard_hand';
      prompt: string;
      minSelect: number;
      maxSelect: number;
      candidateUids: string[];
    }
  | {
      kind: 'exhaust_hand';
      prompt: string;
      minSelect: number;
      maxSelect: number;
      candidateUids: string[];
      blockPerCard: number;
      drawPerCard: number;
    }
  | {
      kind: 'upgrade_hand';
      prompt: string;
      minSelect: number;
      maxSelect: number;
      candidateUids: string[];
    }
  | {
      kind: 'discard_to_draw_top';
      prompt: string;
      minSelect: number;
      maxSelect: number;
      candidateUids: string[];
    }
  | {
      kind: 'seek_draw';
      prompt: string;
      minSelect: number;
      maxSelect: number;
      candidateUids: string[];
    };

export interface CombatState {
  encounterId: string;
  roomType: 'monster' | 'elite' | 'boss';
  isBurningElite?: boolean;
  turn: number;
  energy: number;
  maxEnergy: number;
  playerBlock: number;
  playerStatuses: StatusMap;
  orbSlots: number;
  orbs: OrbInstance[];
  drawPile: CardInstance[];
  hand: CardInstance[];
  discardPile: CardInstance[];
  exhaustPile: CardInstance[];
  enemies: EnemyInstance[];
  pendingChoice: PendingChoice | null;
  hpLostThisCombat: number;
  attacksPlayedThisTurn: number;
  cardsPlayedThisTurn: number;
  echoedCardsThisTurn: number;
}

export type RewardItem =
  | { id: string; kind: 'gold'; amount: number; claimed: boolean }
  | { id: string; kind: 'potion'; potionId: string; claimed: boolean }
  | { id: string; kind: 'relic'; relicId: string; linkedSapphireId?: string; claimed: boolean }
  | { id: string; kind: 'emerald_key'; claimed: boolean }
  | { id: string; kind: 'sapphire_key'; linkedRelicId?: string; claimed: boolean }
  | { id: string; kind: 'cards'; cardIds: string[]; claimed: boolean };

export interface ShopCardOffer {
  id: string;
  cardId: string;
  price: number;
  sold: boolean;
  onSale?: boolean;
}

export interface ShopRelicOffer {
  id: string;
  relicId: string;
  price: number;
  sold: boolean;
}

export interface ShopPotionOffer {
  id: string;
  potionId: string;
  price: number;
  sold: boolean;
}

export interface ShopState {
  cards: ShopCardOffer[];
  relics: ShopRelicOffer[];
  potions: ShopPotionOffer[];
  purgePrice: number;
  purgeUsed: boolean;
}

export interface ActiveEventState {
  eventId: string;
  resolvedText: string | null;
  pendingDeckAction: 'remove_card' | 'upgrade_card' | null;
}

export interface NeowOption {
  id: string;
  label: string;
  description: string;
}

export type RunPhase =
  | 'neow'
  | 'map'
  | 'combat'
  | 'reward'
  | 'boss_relic'
  | 'shop'
  | 'rest'
  | 'event'
  | 'treasure'
  | 'victory'
  | 'defeat';

export interface RunKeys {
  ruby: boolean;
  emerald: boolean;
  sapphire: boolean;
}

export interface RunStats {
  floorsCleared: number;
  enemiesSlain: number;
  elitesSlain: number;
  bossesSlain: number;
  cardsPlayed: number;
  damageDealt: number;
  damageTaken: number;
  trueEndingCleared?: boolean;
}

export interface RunState {
  schemaVersion: 1;
  seed: string;
  rng: RngStreams;
  ascension: number; // 0..20
  characterId: CharacterId;
  characterName: string;
  hp: number;
  maxHp: number;
  gold: number;
  maxPotionSlots: number;
  potions: (string | null)[];
  relics: RelicInstance[];
  keys: RunKeys;
  masterDeck: CardInstance[];
  nextUid: number;
  act: 1 | 2 | 3 | 4;
  floor: number; // Global floor 0..49
  currentNodeId: string | null;
  visitedNodeIds: string[];
  easyCombatsSeen: number;
  cardPurgeCount: number;
  phase: RunPhase;
  map: MapGraph;
  neowOptions: NeowOption[];
  bossRelicChoices: string[];
  combat: CombatState | null;
  rewards: RewardItem[];
  shop: ShopState | null;
  activeEvent: ActiveEventState | null;
  restPendingUpgrade: boolean;
  shopPendingPurge: boolean;
  logs: string[];
  stats: RunStats;
}

export type GameCommand =
  | { type: 'START_NEW_RUN'; seed?: string; characterId?: CharacterId; ascension?: number }
  | { type: 'CHOOSE_NEOW'; optionId: string }
  | { type: 'TRAVEL_TO_NODE'; nodeId: string }
  | { type: 'PLAY_CARD'; cardUid: string; targetEnemyUid?: string }
  | { type: 'SUBMIT_CHOICE'; selectedUids: string[] }
  | { type: 'USE_POTION'; slotIndex: number; targetEnemyUid?: string }
  | { type: 'DISCARD_POTION'; slotIndex: number }
  | { type: 'END_TURN' }
  | { type: 'CLAIM_REWARD'; rewardId: string; chosenCardId?: string }
  | { type: 'PROCEED_FROM_REWARDS' }
  | { type: 'CHOOSE_BOSS_RELIC'; relicId?: string }
  | { type: 'REST_HEAL' }
  | { type: 'REST_RECALL' }
  | { type: 'REST_OPEN_SMITH' }
  | { type: 'REST_UPGRADE_CARD'; deckCardUid: string }
  | { type: 'SHOP_BUY_CARD'; offerId: string }
  | { type: 'SHOP_BUY_RELIC'; offerId: string }
  | { type: 'SHOP_BUY_POTION'; offerId: string }
  | { type: 'SHOP_OPEN_PURGE' }
  | { type: 'SHOP_PURGE_CARD'; deckCardUid: string }
  | { type: 'SHOP_CANCEL_PURGE' }
  | { type: 'LEAVE_ROOM' }
  | { type: 'CHOOSE_EVENT_OPTION'; optionId: string }
  | { type: 'EVENT_SELECT_DECK_CARD'; deckCardUid: string };

export interface DomainEvent {
  type:
    | 'RUN_STARTED'
    | 'ACT_ADVANCED'
    | 'KEY_OBTAINED'
    | 'ROOM_ENTERED'
    | 'CARD_PLAYED'
    | 'ORB_CHANNELED'
    | 'ORB_EVOKED'
    | 'DAMAGE_DEALT'
    | 'BLOCK_GAINED'
    | 'STATUS_APPLIED'
    | 'ENEMY_SLAIN'
    | 'ENEMY_SPLIT'
    | 'TURN_STARTED'
    | 'TURN_ENDED'
    | 'CHOICE_REQUESTED'
    | 'COMBAT_WON'
    | 'PLAYER_DEFEATED'
    | 'BOSS_DEFEATED'
    | 'RELIC_TRIGGERED'
    | 'POTION_USED'
    | 'DECK_MODIFIED';
  message: string;
}

export interface CommandResult {
  ok: boolean;
  error?: string;
  state: RunState;
  events: DomainEvent[];
}
