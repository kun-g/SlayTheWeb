import type { CardDef } from '@slaytheweb/domain';

function silentPair(
  base: Omit<CardDef, 'upgradesTo' | 'character'>,
  plus: Omit<CardDef, 'upgraded' | 'character'>
): CardDef[] {
  return [
    { ...base, character: 'silent', upgradesTo: plus.id },
    { ...plus, character: 'silent', upgraded: true },
  ];
}

export const SILENT_CARD_LIST: CardDef[] = [
  // ================= STARTER & SPECIAL =================
  ...silentPair(
    {
      id: 'silent_strike',
      name: '打击',
      type: 'attack',
      rarity: 'starter',
      cost: 1,
      target: 'enemy',
      tags: ['strike'],
      descriptionTemplate: '造成 {damage} 点伤害。',
      effects: [{ kind: 'damage', amount: 6 }],
    },
    {
      id: 'silent_strike_plus',
      name: '打击+',
      type: 'attack',
      rarity: 'starter',
      cost: 1,
      target: 'enemy',
      tags: ['strike'],
      descriptionTemplate: '造成 {damage} 点伤害。',
      effects: [{ kind: 'damage', amount: 9 }],
    }
  ),
  ...silentPair(
    {
      id: 'silent_defend',
      name: '防御',
      type: 'skill',
      rarity: 'starter',
      cost: 1,
      target: 'self',
      descriptionTemplate: '获得 {block} 点格挡。',
      effects: [{ kind: 'block', amount: 5 }],
    },
    {
      id: 'silent_defend_plus',
      name: '防御+',
      type: 'skill',
      rarity: 'starter',
      cost: 1,
      target: 'self',
      descriptionTemplate: '获得 {block} 点格挡。',
      effects: [{ kind: 'block', amount: 8 }],
    }
  ),
  ...silentPair(
    {
      id: 'survivor',
      name: '幸存者',
      type: 'skill',
      rarity: 'starter',
      cost: 1,
      target: 'self',
      descriptionTemplate: '获得 {block} 点格挡，选择弃置 1 张手牌。',
      effects: [
        { kind: 'block', amount: 8 },
        { kind: 'choice_discard_hand', count: 1 },
      ],
    },
    {
      id: 'survivor_plus',
      name: '幸存者+',
      type: 'skill',
      rarity: 'starter',
      cost: 1,
      target: 'self',
      descriptionTemplate: '获得 {block} 点格挡，选择弃置 1 张手牌。',
      effects: [
        { kind: 'block', amount: 11 },
        { kind: 'choice_discard_hand', count: 1 },
      ],
    }
  ),
  ...silentPair(
    {
      id: 'neutralize',
      name: '中和',
      type: 'attack',
      rarity: 'starter',
      cost: 0,
      target: 'enemy',
      descriptionTemplate: '造成 {damage} 点伤害，施加 1 层虚弱。',
      effects: [
        { kind: 'damage', amount: 3 },
        { kind: 'apply_status', target: 'enemy', status: 'weak', amount: 1 },
      ],
    },
    {
      id: 'neutralize_plus',
      name: '中和+',
      type: 'attack',
      rarity: 'starter',
      cost: 0,
      target: 'enemy',
      descriptionTemplate: '造成 {damage} 点伤害，施加 2 层虚弱。',
      effects: [
        { kind: 'damage', amount: 4 },
        { kind: 'apply_status', target: 'enemy', status: 'weak', amount: 2 },
      ],
    }
  ),
  ...silentPair(
    {
      id: 'shiv',
      name: '小刀',
      type: 'attack',
      rarity: 'special',
      cost: 0,
      target: 'enemy',
      exhaust: true,
      descriptionTemplate: '造成 {damage} 点伤害。消耗。',
      effects: [{ kind: 'damage', amount: 4, isShiv: true }],
    },
    {
      id: 'shiv_plus',
      name: '小刀+',
      type: 'attack',
      rarity: 'special',
      cost: 0,
      target: 'enemy',
      exhaust: true,
      descriptionTemplate: '造成 {damage} 点伤害。消耗。',
      effects: [{ kind: 'damage', amount: 6, isShiv: true }],
    }
  ),

  // ================= COMMON =================
  ...silentPair(
    {
      id: 'poisoned_stab',
      name: '带毒刺击',
      type: 'attack',
      rarity: 'common',
      cost: 1,
      target: 'enemy',
      descriptionTemplate: '造成 {damage} 点伤害，施加 3 层中毒。',
      effects: [
        { kind: 'damage', amount: 6 },
        { kind: 'apply_status', target: 'enemy', status: 'poison', amount: 3 },
      ],
    },
    {
      id: 'poisoned_stab_plus',
      name: '带毒刺击+',
      type: 'attack',
      rarity: 'common',
      cost: 1,
      target: 'enemy',
      descriptionTemplate: '造成 {damage} 点伤害，施加 4 层中毒。',
      effects: [
        { kind: 'damage', amount: 8 },
        { kind: 'apply_status', target: 'enemy', status: 'poison', amount: 4 },
      ],
    }
  ),
  ...silentPair(
    {
      id: 'deadly_poison',
      name: '致命毒药',
      type: 'skill',
      rarity: 'common',
      cost: 1,
      target: 'enemy',
      descriptionTemplate: '对目标敌人施加 5 层中毒。',
      effects: [{ kind: 'apply_status', target: 'enemy', status: 'poison', amount: 5 }],
    },
    {
      id: 'deadly_poison_plus',
      name: '致命毒药+',
      type: 'skill',
      rarity: 'common',
      cost: 1,
      target: 'enemy',
      descriptionTemplate: '对目标敌人施加 7 层中毒。',
      effects: [{ kind: 'apply_status', target: 'enemy', status: 'poison', amount: 7 }],
    }
  ),
  ...silentPair(
    {
      id: 'bane',
      name: '灾祸',
      type: 'attack',
      rarity: 'common',
      cost: 1,
      target: 'enemy',
      descriptionTemplate: '造成 {damage} 点伤害；若目标已中毒，再造成一次 {damage} 点伤害。',
      effects: [{ kind: 'damage', amount: 7, doubleHitsIfPoisoned: true }],
    },
    {
      id: 'bane_plus',
      name: '灾祸+',
      type: 'attack',
      rarity: 'common',
      cost: 1,
      target: 'enemy',
      descriptionTemplate: '造成 {damage} 点伤害；若目标已中毒，再造成一次 {damage} 点伤害。',
      effects: [{ kind: 'damage', amount: 10, doubleHitsIfPoisoned: true }],
    }
  ),
  ...silentPair(
    {
      id: 'blade_dance',
      name: '刀刃之舞',
      type: 'skill',
      rarity: 'common',
      cost: 1,
      target: 'self',
      descriptionTemplate: '将 3 张【小刀】置入手牌。',
      effects: [{ kind: 'add_card', cardId: 'shiv', destination: 'hand', count: 3 }],
    },
    {
      id: 'blade_dance_plus',
      name: '刀刃之舞+',
      type: 'skill',
      rarity: 'common',
      cost: 1,
      target: 'self',
      descriptionTemplate: '将 4 张【小刀】置入手牌。',
      effects: [{ kind: 'add_card', cardId: 'shiv', destination: 'hand', count: 4 }],
    }
  ),
  ...silentPair(
    {
      id: 'cloak_and_dagger',
      name: '斗篷与匕首',
      type: 'skill',
      rarity: 'common',
      cost: 1,
      target: 'self',
      descriptionTemplate: '获得 {block} 点格挡，将 1 张【小刀】置入手牌。',
      effects: [
        { kind: 'block', amount: 6 },
        { kind: 'add_card', cardId: 'shiv', destination: 'hand', count: 1 },
      ],
    },
    {
      id: 'cloak_and_dagger_plus',
      name: '斗篷与匕首+',
      type: 'skill',
      rarity: 'common',
      cost: 1,
      target: 'self',
      descriptionTemplate: '获得 {block} 点格挡，将 2 张【小刀】置入手牌。',
      effects: [
        { kind: 'block', amount: 6 },
        { kind: 'add_card', cardId: 'shiv', destination: 'hand', count: 2 },
      ],
    }
  ),
  ...silentPair(
    {
      id: 'backflip',
      name: '后空翻',
      type: 'skill',
      rarity: 'common',
      cost: 1,
      target: 'self',
      descriptionTemplate: '获得 {block} 点格挡，抽 2 张牌。',
      effects: [
        { kind: 'block', amount: 5 },
        { kind: 'draw', count: 2 },
      ],
    },
    {
      id: 'backflip_plus',
      name: '后空翻+',
      type: 'skill',
      rarity: 'common',
      cost: 1,
      target: 'self',
      descriptionTemplate: '获得 {block} 点格挡，抽 2 张牌。',
      effects: [
        { kind: 'block', amount: 8 },
        { kind: 'draw', count: 2 },
      ],
    }
  ),
  ...silentPair(
    {
      id: 'acrobatics',
      name: '杂技',
      type: 'skill',
      rarity: 'common',
      cost: 1,
      target: 'self',
      descriptionTemplate: '抽 3 张牌，然后选择弃置 1 张手牌。',
      effects: [
        { kind: 'draw', count: 3 },
        { kind: 'choice_discard_hand', count: 1 },
      ],
    },
    {
      id: 'acrobatics_plus',
      name: '杂技+',
      type: 'skill',
      rarity: 'common',
      cost: 1,
      target: 'self',
      descriptionTemplate: '抽 4 张牌，然后选择弃置 1 张手牌。',
      effects: [
        { kind: 'draw', count: 4 },
        { kind: 'choice_discard_hand', count: 1 },
      ],
    }
  ),
  ...silentPair(
    {
      id: 'dagger_throw',
      name: '投掷匕首',
      type: 'attack',
      rarity: 'common',
      cost: 1,
      target: 'enemy',
      descriptionTemplate: '造成 {damage} 点伤害，抽 1 张牌并弃置 1 张手牌。',
      effects: [
        { kind: 'damage', amount: 9 },
        { kind: 'draw', count: 1 },
        { kind: 'choice_discard_hand', count: 1 },
      ],
    },
    {
      id: 'dagger_throw_plus',
      name: '投掷匕首+',
      type: 'attack',
      rarity: 'common',
      cost: 1,
      target: 'enemy',
      descriptionTemplate: '造成 {damage} 点伤害，抽 1 张牌并弃置 1 张手牌。',
      effects: [
        { kind: 'damage', amount: 12 },
        { kind: 'draw', count: 1 },
        { kind: 'choice_discard_hand', count: 1 },
      ],
    }
  ),
  ...silentPair(
    {
      id: 'dagger_spray',
      name: '匕首雨',
      type: 'attack',
      rarity: 'common',
      cost: 1,
      target: 'all_enemies',
      descriptionTemplate: '对所有敌人造成 {damage} 点伤害 2 次。',
      effects: [{ kind: 'damage', amount: 4, hits: 2, allEnemies: true }],
    },
    {
      id: 'dagger_spray_plus',
      name: '匕首雨+',
      type: 'attack',
      rarity: 'common',
      cost: 1,
      target: 'all_enemies',
      descriptionTemplate: '对所有敌人造成 {damage} 点伤害 2 次。',
      effects: [{ kind: 'damage', amount: 6, hits: 2, allEnemies: true }],
    }
  ),

  // ================= UNCOMMON =================
  ...silentPair(
    {
      id: 'noxious_fumes',
      name: '毒雾',
      type: 'power',
      rarity: 'uncommon',
      cost: 1,
      target: 'self',
      descriptionTemplate: '每回合开始时，对所有敌人施加 2 层中毒。',
      effects: [{ kind: 'apply_status', target: 'self', status: 'noxious_fumes', amount: 2 }],
    },
    {
      id: 'noxious_fumes_plus',
      name: '毒雾+',
      type: 'power',
      rarity: 'uncommon',
      cost: 1,
      target: 'self',
      descriptionTemplate: '每回合开始时，对所有敌人施加 3 层中毒。',
      effects: [{ kind: 'apply_status', target: 'self', status: 'noxious_fumes', amount: 3 }],
    }
  ),
  ...silentPair(
    {
      id: 'crippling_cloud',
      name: '致残毒云',
      type: 'skill',
      rarity: 'uncommon',
      cost: 2,
      target: 'all_enemies',
      exhaust: true,
      descriptionTemplate: '对所有敌人施加 4 层中毒与 2 层虚弱。消耗。',
      effects: [
        { kind: 'apply_status', target: 'all_enemies', status: 'poison', amount: 4 },
        { kind: 'apply_status', target: 'all_enemies', status: 'weak', amount: 2 },
      ],
    },
    {
      id: 'crippling_cloud_plus',
      name: '致残毒云+',
      type: 'skill',
      rarity: 'uncommon',
      cost: 2,
      target: 'all_enemies',
      exhaust: true,
      descriptionTemplate: '对所有敌人施加 7 层中毒与 2 层虚弱。消耗。',
      effects: [
        { kind: 'apply_status', target: 'all_enemies', status: 'poison', amount: 7 },
        { kind: 'apply_status', target: 'all_enemies', status: 'weak', amount: 2 },
      ],
    }
  ),
  ...silentPair(
    {
      id: 'catalyst',
      name: '催化剂',
      type: 'skill',
      rarity: 'uncommon',
      cost: 1,
      target: 'enemy',
      exhaust: true,
      descriptionTemplate: '将目标敌人的中毒层数翻倍。消耗。',
      effects: [{ kind: 'multiply_status', target: 'enemy', status: 'poison', factor: 2 }],
    },
    {
      id: 'catalyst_plus',
      name: '催化剂+',
      type: 'skill',
      rarity: 'uncommon',
      cost: 1,
      target: 'enemy',
      exhaust: true,
      descriptionTemplate: '将目标敌人的中毒层数变为 3 倍。消耗。',
      effects: [{ kind: 'multiply_status', target: 'enemy', status: 'poison', factor: 3 }],
    }
  ),
  ...silentPair(
    {
      id: 'accuracy',
      name: '精准',
      type: 'power',
      rarity: 'uncommon',
      cost: 1,
      target: 'self',
      descriptionTemplate: '所有【小刀】造成的伤害增加 4 点。',
      effects: [{ kind: 'apply_status', target: 'self', status: 'accuracy', amount: 4 }],
    },
    {
      id: 'accuracy_plus',
      name: '精准+',
      type: 'power',
      rarity: 'uncommon',
      cost: 1,
      target: 'self',
      descriptionTemplate: '所有【小刀】造成的伤害增加 6 点。',
      effects: [{ kind: 'apply_status', target: 'self', status: 'accuracy', amount: 6 }],
    }
  ),
  ...silentPair(
    {
      id: 'infinite_blades',
      name: '无限刀刃',
      type: 'power',
      rarity: 'uncommon',
      cost: 1,
      target: 'self',
      descriptionTemplate: '每回合开始时，将 1 张【小刀】置入手牌。',
      effects: [{ kind: 'apply_status', target: 'self', status: 'infinite_blades', amount: 1 }],
    },
    {
      id: 'infinite_blades_plus',
      name: '无限刀刃+',
      type: 'power',
      rarity: 'uncommon',
      cost: 1,
      target: 'self',
      innate: true,
      descriptionTemplate: '固有。每回合开始时，将 1 张【小刀】置入手牌。',
      effects: [{ kind: 'apply_status', target: 'self', status: 'infinite_blades', amount: 1 }],
    }
  ),
  ...silentPair(
    {
      id: 'finisher',
      name: '终结技',
      type: 'attack',
      rarity: 'uncommon',
      cost: 1,
      target: 'enemy',
      descriptionTemplate: '本回合每打出过一张攻击牌，造成一次 {damage} 点伤害。',
      effects: [{ kind: 'finisher_damage', amount: 6 }],
    },
    {
      id: 'finisher_plus',
      name: '终结技+',
      type: 'attack',
      rarity: 'uncommon',
      cost: 1,
      target: 'enemy',
      descriptionTemplate: '本回合每打出过一张攻击牌，造成一次 {damage} 点伤害。',
      effects: [{ kind: 'finisher_damage', amount: 8 }],
    }
  ),
  ...silentPair(
    {
      id: 'footwork',
      name: '灵动步法',
      type: 'power',
      rarity: 'uncommon',
      cost: 1,
      target: 'self',
      descriptionTemplate: '获得 2 点敏捷。',
      effects: [{ kind: 'apply_status', target: 'self', status: 'dexterity', amount: 2 }],
    },
    {
      id: 'footwork_plus',
      name: '灵动步法+',
      type: 'power',
      rarity: 'uncommon',
      cost: 1,
      target: 'self',
      descriptionTemplate: '获得 3 点敏捷。',
      effects: [{ kind: 'apply_status', target: 'self', status: 'dexterity', amount: 3 }],
    }
  ),
  ...silentPair(
    {
      id: 'leg_sweep',
      name: '扫堂腿',
      type: 'skill',
      rarity: 'uncommon',
      cost: 2,
      target: 'enemy',
      descriptionTemplate: '施加 2 层虚弱，获得 {block} 点格挡。',
      effects: [
        { kind: 'apply_status', target: 'enemy', status: 'weak', amount: 2 },
        { kind: 'block', amount: 11 },
      ],
    },
    {
      id: 'leg_sweep_plus',
      name: '扫堂腿+',
      type: 'skill',
      rarity: 'uncommon',
      cost: 2,
      target: 'enemy',
      descriptionTemplate: '施加 3 层虚弱，获得 {block} 点格挡。',
      effects: [
        { kind: 'apply_status', target: 'enemy', status: 'weak', amount: 3 },
        { kind: 'block', amount: 14 },
      ],
    }
  ),
  ...silentPair(
    {
      id: 'calculated_gamble',
      name: '孤注一掷',
      type: 'skill',
      rarity: 'uncommon',
      cost: 0,
      target: 'self',
      exhaust: true,
      descriptionTemplate: '弃置全部手牌，然后抽取等量的牌。消耗。',
      effects: [{ kind: 'calculated_gamble' }],
    },
    {
      id: 'calculated_gamble_plus',
      name: '孤注一掷+',
      type: 'skill',
      rarity: 'uncommon',
      cost: 0,
      target: 'self',
      exhaust: false,
      descriptionTemplate: '弃置全部手牌，然后抽取等量的牌。',
      effects: [{ kind: 'calculated_gamble' }],
    }
  ),

  // ================= RARE =================
  ...silentPair(
    {
      id: 'corpse_explosion',
      name: '尸爆术',
      type: 'skill',
      rarity: 'rare',
      cost: 2,
      target: 'enemy',
      descriptionTemplate: '施加 6 层中毒；该敌人死亡时对全体敌人造成等同于其最大生命的伤害。',
      effects: [
        { kind: 'apply_status', target: 'enemy', status: 'poison', amount: 6 },
        { kind: 'apply_status', target: 'enemy', status: 'corpse_explosion', amount: 1 },
      ],
    },
    {
      id: 'corpse_explosion_plus',
      name: '尸爆术+',
      type: 'skill',
      rarity: 'rare',
      cost: 2,
      target: 'enemy',
      descriptionTemplate: '施加 9 层中毒；该敌人死亡时对全体敌人造成等同于其最大生命的伤害。',
      effects: [
        { kind: 'apply_status', target: 'enemy', status: 'poison', amount: 9 },
        { kind: 'apply_status', target: 'enemy', status: 'corpse_explosion', amount: 1 },
      ],
    }
  ),
  ...silentPair(
    {
      id: 'after_image',
      name: '余像',
      type: 'power',
      rarity: 'rare',
      cost: 1,
      target: 'self',
      descriptionTemplate: '你每打出一张牌，获得 1 点格挡。',
      effects: [{ kind: 'apply_status', target: 'self', status: 'after_image', amount: 1 }],
    },
    {
      id: 'after_image_plus',
      name: '余像+',
      type: 'power',
      rarity: 'rare',
      cost: 1,
      target: 'self',
      innate: true,
      descriptionTemplate: '固有。你每打出一张牌，获得 1 点格挡。',
      effects: [{ kind: 'apply_status', target: 'self', status: 'after_image', amount: 1 }],
    }
  ),
  ...silentPair(
    {
      id: 'adrenaline',
      name: '肾上腺素',
      type: 'skill',
      rarity: 'rare',
      cost: 0,
      target: 'self',
      exhaust: true,
      descriptionTemplate: '获得 1 点能量，抽 2 张牌。消耗。',
      effects: [
        { kind: 'gain_energy', amount: 1 },
        { kind: 'draw', count: 2 },
      ],
    },
    {
      id: 'adrenaline_plus',
      name: '肾上腺素+',
      type: 'skill',
      rarity: 'rare',
      cost: 0,
      target: 'self',
      exhaust: true,
      descriptionTemplate: '获得 2 点能量，抽 2 张牌。消耗。',
      effects: [
        { kind: 'gain_energy', amount: 2 },
        { kind: 'draw', count: 2 },
      ],
    }
  ),
  ...silentPair(
    {
      id: 'die_die_die',
      name: '死吧死吧死吧',
      type: 'attack',
      rarity: 'rare',
      cost: 1,
      target: 'all_enemies',
      exhaust: true,
      descriptionTemplate: '对所有敌人造成 {damage} 点伤害。消耗。',
      effects: [{ kind: 'damage', amount: 13, allEnemies: true }],
    },
    {
      id: 'die_die_die_plus',
      name: '死吧死吧死吧+',
      type: 'attack',
      rarity: 'rare',
      cost: 1,
      target: 'all_enemies',
      exhaust: true,
      descriptionTemplate: '对所有敌人造成 {damage} 点伤害。消耗。',
      effects: [{ kind: 'damage', amount: 17, allEnemies: true }],
    }
  ),
];

export const SILENT_STARTER_DECK: string[] = [
  'silent_strike',
  'silent_strike',
  'silent_strike',
  'silent_strike',
  'silent_strike',
  'silent_defend',
  'silent_defend',
  'silent_defend',
  'silent_defend',
  'silent_defend',
  'survivor',
  'neutralize',
];
