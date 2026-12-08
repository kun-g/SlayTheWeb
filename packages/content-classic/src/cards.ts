import type { CardDef } from '@slaytheweb/domain';

function pair(base: Omit<CardDef, 'upgradesTo'>, plus: Omit<CardDef, 'upgraded'>): CardDef[] {
  return [
    { ...base, upgradesTo: plus.id },
    { ...plus, upgraded: true },
  ];
}

const CARD_LIST: CardDef[] = [
  // ================= STARTER =================
  ...pair(
    {
      id: 'strike',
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
      id: 'strike_plus',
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
  ...pair(
    {
      id: 'defend',
      name: '防御',
      type: 'skill',
      rarity: 'starter',
      cost: 1,
      target: 'self',
      descriptionTemplate: '获得 {block} 点格挡。',
      effects: [{ kind: 'block', amount: 5 }],
    },
    {
      id: 'defend_plus',
      name: '防御+',
      type: 'skill',
      rarity: 'starter',
      cost: 1,
      target: 'self',
      descriptionTemplate: '获得 {block} 点格挡。',
      effects: [{ kind: 'block', amount: 8 }],
    }
  ),
  ...pair(
    {
      id: 'bash',
      name: '痛击',
      type: 'attack',
      rarity: 'starter',
      cost: 2,
      target: 'enemy',
      descriptionTemplate: '造成 {damage} 点伤害，施加 2 层易伤。',
      effects: [
        { kind: 'damage', amount: 8 },
        { kind: 'apply_status', target: 'enemy', status: 'vulnerable', amount: 2 },
      ],
    },
    {
      id: 'bash_plus',
      name: '痛击+',
      type: 'attack',
      rarity: 'starter',
      cost: 2,
      target: 'enemy',
      descriptionTemplate: '造成 {damage} 点伤害，施加 3 层易伤。',
      effects: [
        { kind: 'damage', amount: 10 },
        { kind: 'apply_status', target: 'enemy', status: 'vulnerable', amount: 3 },
      ],
    }
  ),

  // ================= COMMON =================
  ...pair(
    {
      id: 'anger',
      name: '愤怒',
      type: 'attack',
      rarity: 'common',
      cost: 0,
      target: 'enemy',
      descriptionTemplate: '造成 {damage} 点伤害，将 1 张本牌复制品放入弃牌堆。',
      effects: [
        { kind: 'damage', amount: 6 },
        { kind: 'add_card', cardId: 'anger', destination: 'discard', count: 1 },
      ],
    },
    {
      id: 'anger_plus',
      name: '愤怒+',
      type: 'attack',
      rarity: 'common',
      cost: 0,
      target: 'enemy',
      descriptionTemplate: '造成 {damage} 点伤害，将 1 张本牌复制品放入弃牌堆。',
      effects: [
        { kind: 'damage', amount: 8 },
        { kind: 'add_card', cardId: 'anger_plus', destination: 'discard', count: 1 },
      ],
    }
  ),
  ...pair(
    {
      id: 'armaments',
      name: '武装',
      type: 'skill',
      rarity: 'common',
      cost: 1,
      target: 'self',
      descriptionTemplate: '获得 {block} 点格挡，在本场战斗中升级手牌中的 1 张牌。',
      effects: [
        { kind: 'block', amount: 5 },
        { kind: 'choice_upgrade_hand', count: 1 },
      ],
    },
    {
      id: 'armaments_plus',
      name: '武装+',
      type: 'skill',
      rarity: 'common',
      cost: 1,
      target: 'self',
      descriptionTemplate: '获得 {block} 点格挡，在本场战斗中升级全部手牌。',
      effects: [
        { kind: 'block', amount: 5 },
        { kind: 'choice_upgrade_hand', count: 10, allHand: true },
      ],
    }
  ),
  ...pair(
    {
      id: 'body_slam',
      name: '全身撞击',
      type: 'attack',
      rarity: 'common',
      cost: 1,
      target: 'enemy',
      descriptionTemplate: '造成等同于你当前格挡值（{damage}）的伤害。',
      effects: [{ kind: 'damage', amount: 0, useCurrentBlock: true }],
    },
    {
      id: 'body_slam_plus',
      name: '全身撞击+',
      type: 'attack',
      rarity: 'common',
      cost: 0,
      target: 'enemy',
      descriptionTemplate: '造成等同于你当前格挡值（{damage}）的伤害。',
      effects: [{ kind: 'damage', amount: 0, useCurrentBlock: true }],
    }
  ),
  ...pair(
    {
      id: 'cleave',
      name: '顺势斩',
      type: 'attack',
      rarity: 'common',
      cost: 1,
      target: 'all_enemies',
      descriptionTemplate: '对所有敌人造成 {damage} 点伤害。',
      effects: [{ kind: 'damage', amount: 8, allEnemies: true }],
    },
    {
      id: 'cleave_plus',
      name: '顺势斩+',
      type: 'attack',
      rarity: 'common',
      cost: 1,
      target: 'all_enemies',
      descriptionTemplate: '对所有敌人造成 {damage} 点伤害。',
      effects: [{ kind: 'damage', amount: 11, allEnemies: true }],
    }
  ),
  ...pair(
    {
      id: 'clothesline',
      name: '金刚臂',
      type: 'attack',
      rarity: 'common',
      cost: 2,
      target: 'enemy',
      descriptionTemplate: '造成 {damage} 点伤害，施加 2 层虚弱。',
      effects: [
        { kind: 'damage', amount: 12 },
        { kind: 'apply_status', target: 'enemy', status: 'weak', amount: 2 },
      ],
    },
    {
      id: 'clothesline_plus',
      name: '金刚臂+',
      type: 'attack',
      rarity: 'common',
      cost: 2,
      target: 'enemy',
      descriptionTemplate: '造成 {damage} 点伤害，施加 3 层虚弱。',
      effects: [
        { kind: 'damage', amount: 14 },
        { kind: 'apply_status', target: 'enemy', status: 'weak', amount: 3 },
      ],
    }
  ),
  ...pair(
    {
      id: 'flex',
      name: '活动肌肉',
      type: 'skill',
      rarity: 'common',
      cost: 0,
      target: 'self',
      descriptionTemplate: '获得 2 点力量；回合结束时失去 2 点力量。',
      effects: [
        { kind: 'apply_status', target: 'self', status: 'strength', amount: 2 },
        { kind: 'apply_status', target: 'self', status: 'lose_strength_eot', amount: 2 },
      ],
    },
    {
      id: 'flex_plus',
      name: '活动肌肉+',
      type: 'skill',
      rarity: 'common',
      cost: 0,
      target: 'self',
      descriptionTemplate: '获得 4 点力量；回合结束时失去 4 点力量。',
      effects: [
        { kind: 'apply_status', target: 'self', status: 'strength', amount: 4 },
        { kind: 'apply_status', target: 'self', status: 'lose_strength_eot', amount: 4 },
      ],
    }
  ),
  ...pair(
    {
      id: 'headbutt',
      name: '头槌',
      type: 'attack',
      rarity: 'common',
      cost: 1,
      target: 'enemy',
      descriptionTemplate: '造成 {damage} 点伤害，将弃牌堆中的 1 张牌放到抽牌堆顶。',
      effects: [
        { kind: 'damage', amount: 9 },
        { kind: 'choice_discard_to_draw_top', count: 1 },
      ],
    },
    {
      id: 'headbutt_plus',
      name: '头槌+',
      type: 'attack',
      rarity: 'common',
      cost: 1,
      target: 'enemy',
      descriptionTemplate: '造成 {damage} 点伤害，将弃牌堆中的 1 张牌放到抽牌堆顶。',
      effects: [
        { kind: 'damage', amount: 12 },
        { kind: 'choice_discard_to_draw_top', count: 1 },
      ],
    }
  ),
  ...pair(
    {
      id: 'heavy_blade',
      name: '重刃',
      type: 'attack',
      rarity: 'common',
      cost: 2,
      target: 'enemy',
      descriptionTemplate: '造成 {damage} 点伤害。力量在本牌上生效 3 倍。',
      effects: [{ kind: 'damage', amount: 14, strengthMultiplier: 3 }],
    },
    {
      id: 'heavy_blade_plus',
      name: '重刃+',
      type: 'attack',
      rarity: 'common',
      cost: 2,
      target: 'enemy',
      descriptionTemplate: '造成 {damage} 点伤害。力量在本牌上生效 5 倍。',
      effects: [{ kind: 'damage', amount: 14, strengthMultiplier: 5 }],
    }
  ),
  ...pair(
    {
      id: 'iron_wave',
      name: '铁斩波',
      type: 'attack',
      rarity: 'common',
      cost: 1,
      target: 'enemy',
      descriptionTemplate: '获得 {block} 点格挡，造成 {damage} 点伤害。',
      effects: [
        { kind: 'block', amount: 5 },
        { kind: 'damage', amount: 5 },
      ],
    },
    {
      id: 'iron_wave_plus',
      name: '铁斩波+',
      type: 'attack',
      rarity: 'common',
      cost: 1,
      target: 'enemy',
      descriptionTemplate: '获得 {block} 点格挡，造成 {damage} 点伤害。',
      effects: [
        { kind: 'block', amount: 7 },
        { kind: 'damage', amount: 7 },
      ],
    }
  ),
  ...pair(
    {
      id: 'perfected_strike',
      name: '完美打击',
      type: 'attack',
      rarity: 'common',
      cost: 2,
      target: 'enemy',
      tags: ['strike'],
      descriptionTemplate: '造成 {damage} 点伤害（每有一张名字含“打击”的牌 +2 伤害）。',
      effects: [{ kind: 'damage', amount: 6, bonusPerStrikeInDeck: 2 }],
    },
    {
      id: 'perfected_strike_plus',
      name: '完美打击+',
      type: 'attack',
      rarity: 'common',
      cost: 2,
      target: 'enemy',
      tags: ['strike'],
      descriptionTemplate: '造成 {damage} 点伤害（每有一张名字含“打击”的牌 +3 伤害）。',
      effects: [{ kind: 'damage', amount: 6, bonusPerStrikeInDeck: 3 }],
    }
  ),
  ...pair(
    {
      id: 'pommel_strike',
      name: '剑柄打击',
      type: 'attack',
      rarity: 'common',
      cost: 1,
      target: 'enemy',
      tags: ['strike'],
      descriptionTemplate: '造成 {damage} 点伤害，抽 1 张牌。',
      effects: [
        { kind: 'damage', amount: 9 },
        { kind: 'draw', count: 1 },
      ],
    },
    {
      id: 'pommel_strike_plus',
      name: '剑柄打击+',
      type: 'attack',
      rarity: 'common',
      cost: 1,
      target: 'enemy',
      tags: ['strike'],
      descriptionTemplate: '造成 {damage} 点伤害，抽 2 张牌。',
      effects: [
        { kind: 'damage', amount: 10 },
        { kind: 'draw', count: 2 },
      ],
    }
  ),
  ...pair(
    {
      id: 'shrug_it_off',
      name: '耸肩无视',
      type: 'skill',
      rarity: 'common',
      cost: 1,
      target: 'self',
      descriptionTemplate: '获得 {block} 点格挡，抽 1 张牌。',
      effects: [
        { kind: 'block', amount: 8 },
        { kind: 'draw', count: 1 },
      ],
    },
    {
      id: 'shrug_it_off_plus',
      name: '耸肩无视+',
      type: 'skill',
      rarity: 'common',
      cost: 1,
      target: 'self',
      descriptionTemplate: '获得 {block} 点格挡，抽 1 张牌。',
      effects: [
        { kind: 'block', amount: 11 },
        { kind: 'draw', count: 1 },
      ],
    }
  ),
  ...pair(
    {
      id: 'thunderclap',
      name: '闪电霹雳',
      type: 'attack',
      rarity: 'common',
      cost: 1,
      target: 'all_enemies',
      descriptionTemplate: '对所有敌人造成 {damage} 点伤害并施加 1 层易伤。',
      effects: [
        { kind: 'damage', amount: 4, allEnemies: true },
        { kind: 'apply_status', target: 'all_enemies', status: 'vulnerable', amount: 1 },
      ],
    },
    {
      id: 'thunderclap_plus',
      name: '闪电霹雳+',
      type: 'attack',
      rarity: 'common',
      cost: 1,
      target: 'all_enemies',
      descriptionTemplate: '对所有敌人造成 {damage} 点伤害并施加 1 层易伤。',
      effects: [
        { kind: 'damage', amount: 7, allEnemies: true },
        { kind: 'apply_status', target: 'all_enemies', status: 'vulnerable', amount: 1 },
      ],
    }
  ),
  ...pair(
    {
      id: 'true_grit',
      name: '坚毅',
      type: 'skill',
      rarity: 'common',
      cost: 1,
      target: 'self',
      descriptionTemplate: '获得 {block} 点格挡，随机消耗 1 张手牌。',
      effects: [
        { kind: 'block', amount: 7 },
        { kind: 'choice_exhaust_hand', count: 1, random: true },
      ],
    },
    {
      id: 'true_grit_plus',
      name: '坚毅+',
      type: 'skill',
      rarity: 'common',
      cost: 1,
      target: 'self',
      descriptionTemplate: '获得 {block} 点格挡，选择并消耗 1 张手牌。',
      effects: [
        { kind: 'block', amount: 9 },
        { kind: 'choice_exhaust_hand', count: 1, random: false },
      ],
    }
  ),
  ...pair(
    {
      id: 'twin_strike',
      name: '双重打击',
      type: 'attack',
      rarity: 'common',
      cost: 1,
      target: 'enemy',
      tags: ['strike'],
      descriptionTemplate: '造成 {damage} 点伤害 2 次。',
      effects: [{ kind: 'damage', amount: 5, hits: 2 }],
    },
    {
      id: 'twin_strike_plus',
      name: '双重打击+',
      type: 'attack',
      rarity: 'common',
      cost: 1,
      target: 'enemy',
      tags: ['strike'],
      descriptionTemplate: '造成 {damage} 点伤害 2 次。',
      effects: [{ kind: 'damage', amount: 7, hits: 2 }],
    }
  ),
  ...pair(
    {
      id: 'survivor_tactics',
      name: '战术侧闪',
      type: 'skill',
      rarity: 'common',
      cost: 1,
      target: 'self',
      descriptionTemplate: '获得 {block} 点格挡，选择并弃置 1 张手牌。',
      effects: [
        { kind: 'block', amount: 9 },
        { kind: 'choice_discard_hand', count: 1 },
      ],
    },
    {
      id: 'survivor_tactics_plus',
      name: '战术侧闪+',
      type: 'skill',
      rarity: 'common',
      cost: 1,
      target: 'self',
      descriptionTemplate: '获得 {block} 点格挡，选择并弃置 1 张手牌。',
      effects: [
        { kind: 'block', amount: 12 },
        { kind: 'choice_discard_hand', count: 1 },
      ],
    }
  ),

  // ================= UNCOMMON =================
  ...pair(
    {
      id: 'battle_trance',
      name: '战斗专注',
      type: 'skill',
      rarity: 'uncommon',
      cost: 0,
      target: 'self',
      descriptionTemplate: '抽 3 张牌，本回合内不能再抽任何牌。',
      effects: [
        { kind: 'draw', count: 3 },
        { kind: 'apply_status', target: 'self', status: 'no_draw', amount: 1 },
      ],
    },
    {
      id: 'battle_trance_plus',
      name: '战斗专注+',
      type: 'skill',
      rarity: 'uncommon',
      cost: 0,
      target: 'self',
      descriptionTemplate: '抽 4 张牌，本回合内不能再抽任何牌。',
      effects: [
        { kind: 'draw', count: 4 },
        { kind: 'apply_status', target: 'self', status: 'no_draw', amount: 1 },
      ],
    }
  ),
  ...pair(
    {
      id: 'blood_for_blood',
      name: '以血还血',
      type: 'attack',
      rarity: 'uncommon',
      cost: 4,
      target: 'enemy',
      costReducedOnHpLoss: true,
      descriptionTemplate: '本场战斗每失去一次生命耗能减 1。造成 {damage} 点伤害。',
      effects: [{ kind: 'damage', amount: 18 }],
    },
    {
      id: 'blood_for_blood_plus',
      name: '以血还血+',
      type: 'attack',
      rarity: 'uncommon',
      cost: 3,
      target: 'enemy',
      costReducedOnHpLoss: true,
      descriptionTemplate: '本场战斗每失去一次生命耗能减 1。造成 {damage} 点伤害。',
      effects: [{ kind: 'damage', amount: 22 }],
    }
  ),
  ...pair(
    {
      id: 'bloodletting',
      name: '放血',
      type: 'skill',
      rarity: 'uncommon',
      cost: 0,
      target: 'self',
      descriptionTemplate: '失去 3 点生命，获得 2 点能量。',
      effects: [
        { kind: 'lose_hp', amount: 3 },
        { kind: 'gain_energy', amount: 2 },
      ],
    },
    {
      id: 'bloodletting_plus',
      name: '放血+',
      type: 'skill',
      rarity: 'uncommon',
      cost: 0,
      target: 'self',
      descriptionTemplate: '失去 3 点生命，获得 3 点能量。',
      effects: [
        { kind: 'lose_hp', amount: 3 },
        { kind: 'gain_energy', amount: 3 },
      ],
    }
  ),
  ...pair(
    {
      id: 'burning_pact',
      name: '燃烧契约',
      type: 'skill',
      rarity: 'uncommon',
      cost: 1,
      target: 'self',
      descriptionTemplate: '选择消耗 1 张手牌，抽 2 张牌。',
      effects: [{ kind: 'choice_exhaust_hand', count: 1, drawPerCard: 2 }],
    },
    {
      id: 'burning_pact_plus',
      name: '燃烧契约+',
      type: 'skill',
      rarity: 'uncommon',
      cost: 1,
      target: 'self',
      descriptionTemplate: '选择消耗 1 张手牌，抽 3 张牌。',
      effects: [{ kind: 'choice_exhaust_hand', count: 1, drawPerCard: 3 }],
    }
  ),
  ...pair(
    {
      id: 'carnage',
      name: '残杀',
      type: 'attack',
      rarity: 'uncommon',
      cost: 2,
      target: 'enemy',
      ethereal: true,
      descriptionTemplate: '虚无。造成 {damage} 点伤害。',
      effects: [{ kind: 'damage', amount: 20 }],
    },
    {
      id: 'carnage_plus',
      name: '残杀+',
      type: 'attack',
      rarity: 'uncommon',
      cost: 2,
      target: 'enemy',
      ethereal: true,
      descriptionTemplate: '虚无。造成 {damage} 点伤害。',
      effects: [{ kind: 'damage', amount: 28 }],
    }
  ),
  ...pair(
    {
      id: 'combust',
      name: '自燃',
      type: 'power',
      rarity: 'uncommon',
      cost: 1,
      target: 'self',
      descriptionTemplate: '每回合结束时，失去 1 点生命并对所有敌人造成 5 点伤害。',
      effects: [{ kind: 'apply_status', target: 'self', status: 'combust', amount: 5 }],
    },
    {
      id: 'combust_plus',
      name: '自燃+',
      type: 'power',
      rarity: 'uncommon',
      cost: 1,
      target: 'self',
      descriptionTemplate: '每回合结束时，失去 1 点生命并对所有敌人造成 7 点伤害。',
      effects: [{ kind: 'apply_status', target: 'self', status: 'combust', amount: 7 }],
    }
  ),
  ...pair(
    {
      id: 'dark_embrace',
      name: '黑暗之拥',
      type: 'power',
      rarity: 'uncommon',
      cost: 2,
      target: 'self',
      descriptionTemplate: '每有一张牌被消耗时，抽 1 张牌。',
      effects: [{ kind: 'apply_status', target: 'self', status: 'dark_embrace', amount: 1 }],
    },
    {
      id: 'dark_embrace_plus',
      name: '黑暗之拥+',
      type: 'power',
      rarity: 'uncommon',
      cost: 1,
      target: 'self',
      descriptionTemplate: '每有一张牌被消耗时，抽 1 张牌。',
      effects: [{ kind: 'apply_status', target: 'self', status: 'dark_embrace', amount: 1 }],
    }
  ),
  ...pair(
    {
      id: 'disarm',
      name: '缴械',
      type: 'skill',
      rarity: 'uncommon',
      cost: 1,
      target: 'enemy',
      exhaust: true,
      descriptionTemplate: '令目标敌人失去 2 点力量。消耗。',
      effects: [{ kind: 'apply_status', target: 'enemy', status: 'strength', amount: -2 }],
    },
    {
      id: 'disarm_plus',
      name: '缴械+',
      type: 'skill',
      rarity: 'uncommon',
      cost: 1,
      target: 'enemy',
      exhaust: true,
      descriptionTemplate: '令目标敌人失去 3 点力量。消耗。',
      effects: [{ kind: 'apply_status', target: 'enemy', status: 'strength', amount: -3 }],
    }
  ),
  ...pair(
    {
      id: 'dropkick',
      name: '飞身踢',
      type: 'attack',
      rarity: 'uncommon',
      cost: 1,
      target: 'enemy',
      descriptionTemplate: '造成 {damage} 点伤害。若敌人有易伤，获得 1 点能量并抽 1 张牌。',
      effects: [{ kind: 'damage', amount: 5 }, { kind: 'dropkick_combo' }],
    },
    {
      id: 'dropkick_plus',
      name: '飞身踢+',
      type: 'attack',
      rarity: 'uncommon',
      cost: 1,
      target: 'enemy',
      descriptionTemplate: '造成 {damage} 点伤害。若敌人有易伤，获得 1 点能量并抽 1 张牌。',
      effects: [{ kind: 'damage', amount: 8 }, { kind: 'dropkick_combo' }],
    }
  ),
  ...pair(
    {
      id: 'evolve',
      name: '进化',
      type: 'power',
      rarity: 'uncommon',
      cost: 1,
      target: 'self',
      descriptionTemplate: '每当你抽到一张状态牌时，抽 1 张牌。',
      effects: [{ kind: 'apply_status', target: 'self', status: 'evolve', amount: 1 }],
    },
    {
      id: 'evolve_plus',
      name: '进化+',
      type: 'power',
      rarity: 'uncommon',
      cost: 1,
      target: 'self',
      descriptionTemplate: '每当你抽到一张状态牌时，抽 2 张牌。',
      effects: [{ kind: 'apply_status', target: 'self', status: 'evolve', amount: 2 }],
    }
  ),
  ...pair(
    {
      id: 'feel_no_pain',
      name: '无惧疼痛',
      type: 'power',
      rarity: 'uncommon',
      cost: 1,
      target: 'self',
      descriptionTemplate: '每有一张牌被消耗时，获得 3 点格挡。',
      effects: [{ kind: 'apply_status', target: 'self', status: 'feel_no_pain', amount: 3 }],
    },
    {
      id: 'feel_no_pain_plus',
      name: '无惧疼痛+',
      type: 'power',
      rarity: 'uncommon',
      cost: 1,
      target: 'self',
      descriptionTemplate: '每有一张牌被消耗时，获得 4 点格挡。',
      effects: [{ kind: 'apply_status', target: 'self', status: 'feel_no_pain', amount: 4 }],
    }
  ),
  ...pair(
    {
      id: 'fire_breathing',
      name: '火焰呼吸',
      type: 'power',
      rarity: 'uncommon',
      cost: 1,
      target: 'self',
      descriptionTemplate: '每当你抽到状态或诅咒牌时，对所有敌人造成 6 点伤害。',
      effects: [{ kind: 'apply_status', target: 'self', status: 'fire_breathing', amount: 6 }],
    },
    {
      id: 'fire_breathing_plus',
      name: '火焰呼吸+',
      type: 'power',
      rarity: 'uncommon',
      cost: 1,
      target: 'self',
      descriptionTemplate: '每当你抽到状态或诅咒牌时，对所有敌人造成 10 点伤害。',
      effects: [{ kind: 'apply_status', target: 'self', status: 'fire_breathing', amount: 10 }],
    }
  ),
  ...pair(
    {
      id: 'flame_barrier',
      name: '火焰屏障',
      type: 'skill',
      rarity: 'uncommon',
      cost: 2,
      target: 'self',
      descriptionTemplate: '获得 {block} 点格挡与 2 点荆棘反伤。',
      effects: [
        { kind: 'block', amount: 12 },
        { kind: 'apply_status', target: 'self', status: 'thorns', amount: 2 },
      ],
    },
    {
      id: 'flame_barrier_plus',
      name: '火焰屏障+',
      type: 'skill',
      rarity: 'uncommon',
      cost: 2,
      target: 'self',
      descriptionTemplate: '获得 {block} 点格挡与 3 点荆棘反伤。',
      effects: [
        { kind: 'block', amount: 16 },
        { kind: 'apply_status', target: 'self', status: 'thorns', amount: 3 },
      ],
    }
  ),
  ...pair(
    {
      id: 'hemokinesis',
      name: '御血术',
      type: 'attack',
      rarity: 'uncommon',
      cost: 1,
      target: 'enemy',
      descriptionTemplate: '失去 2 点生命，造成 {damage} 点伤害。',
      effects: [
        { kind: 'lose_hp', amount: 2 },
        { kind: 'damage', amount: 15 },
      ],
    },
    {
      id: 'hemokinesis_plus',
      name: '御血术+',
      type: 'attack',
      rarity: 'uncommon',
      cost: 1,
      target: 'enemy',
      descriptionTemplate: '失去 2 点生命，造成 {damage} 点伤害。',
      effects: [
        { kind: 'lose_hp', amount: 2 },
        { kind: 'damage', amount: 20 },
      ],
    }
  ),
  ...pair(
    {
      id: 'inflame',
      name: '燃烧',
      type: 'power',
      rarity: 'uncommon',
      cost: 1,
      target: 'self',
      descriptionTemplate: '获得 2 点力量。',
      effects: [{ kind: 'apply_status', target: 'self', status: 'strength', amount: 2 }],
    },
    {
      id: 'inflame_plus',
      name: '燃烧+',
      type: 'power',
      rarity: 'uncommon',
      cost: 1,
      target: 'self',
      descriptionTemplate: '获得 3 点力量。',
      effects: [{ kind: 'apply_status', target: 'self', status: 'strength', amount: 3 }],
    }
  ),
  ...pair(
    {
      id: 'metallicize',
      name: '金属化',
      type: 'power',
      rarity: 'uncommon',
      cost: 1,
      target: 'self',
      descriptionTemplate: '每回合结束时，获得 3 点格挡。',
      effects: [{ kind: 'apply_status', target: 'self', status: 'metallicize', amount: 3 }],
    },
    {
      id: 'metallicize_plus',
      name: '金属化+',
      type: 'power',
      rarity: 'uncommon',
      cost: 1,
      target: 'self',
      descriptionTemplate: '每回合结束时，获得 4 点格挡。',
      effects: [{ kind: 'apply_status', target: 'self', status: 'metallicize', amount: 4 }],
    }
  ),
  ...pair(
    {
      id: 'power_through',
      name: '硬撑',
      type: 'skill',
      rarity: 'uncommon',
      cost: 1,
      target: 'self',
      descriptionTemplate: '将 2 张伤口加入手牌，获得 {block} 点格挡。',
      effects: [
        { kind: 'add_card', cardId: 'wound', destination: 'hand', count: 2 },
        { kind: 'block', amount: 15 },
      ],
    },
    {
      id: 'power_through_plus',
      name: '硬撑+',
      type: 'skill',
      rarity: 'uncommon',
      cost: 1,
      target: 'self',
      descriptionTemplate: '将 2 张伤口加入手牌，获得 {block} 点格挡。',
      effects: [
        { kind: 'add_card', cardId: 'wound', destination: 'hand', count: 2 },
        { kind: 'block', amount: 20 },
      ],
    }
  ),
  ...pair(
    {
      id: 'second_wind',
      name: '重振精神',
      type: 'skill',
      rarity: 'uncommon',
      cost: 1,
      target: 'self',
      descriptionTemplate: '消耗手牌中所有非攻击牌，每张获得 {block} 点格挡。',
      effects: [{ kind: 'second_wind', blockPerNonAttack: 5 }],
    },
    {
      id: 'second_wind_plus',
      name: '重振精神+',
      type: 'skill',
      rarity: 'uncommon',
      cost: 1,
      target: 'self',
      descriptionTemplate: '消耗手牌中所有非攻击牌，每张获得 {block} 点格挡。',
      effects: [{ kind: 'second_wind', blockPerNonAttack: 7 }],
    }
  ),
  ...pair(
    {
      id: 'shockwave',
      name: '震荡波',
      type: 'skill',
      rarity: 'uncommon',
      cost: 2,
      target: 'all_enemies',
      exhaust: true,
      descriptionTemplate: '对所有敌人施加 3 层虚弱与 3 层易伤。消耗。',
      effects: [
        { kind: 'apply_status', target: 'all_enemies', status: 'weak', amount: 3 },
        { kind: 'apply_status', target: 'all_enemies', status: 'vulnerable', amount: 3 },
      ],
    },
    {
      id: 'shockwave_plus',
      name: '震荡波+',
      type: 'skill',
      rarity: 'uncommon',
      cost: 2,
      target: 'all_enemies',
      exhaust: true,
      descriptionTemplate: '对所有敌人施加 5 层虚弱与 5 层易伤。消耗。',
      effects: [
        { kind: 'apply_status', target: 'all_enemies', status: 'weak', amount: 5 },
        { kind: 'apply_status', target: 'all_enemies', status: 'vulnerable', amount: 5 },
      ],
    }
  ),
  ...pair(
    {
      id: 'uppercut',
      name: '上勾拳',
      type: 'attack',
      rarity: 'uncommon',
      cost: 2,
      target: 'enemy',
      descriptionTemplate: '造成 {damage} 点伤害，施加 1 层虚弱与 1 层易伤。',
      effects: [
        { kind: 'damage', amount: 13 },
        { kind: 'apply_status', target: 'enemy', status: 'weak', amount: 1 },
        { kind: 'apply_status', target: 'enemy', status: 'vulnerable', amount: 1 },
      ],
    },
    {
      id: 'uppercut_plus',
      name: '上勾拳+',
      type: 'attack',
      rarity: 'uncommon',
      cost: 2,
      target: 'enemy',
      descriptionTemplate: '造成 {damage} 点伤害，施加 2 层虚弱与 2 层易伤。',
      effects: [
        { kind: 'damage', amount: 13 },
        { kind: 'apply_status', target: 'enemy', status: 'weak', amount: 2 },
        { kind: 'apply_status', target: 'enemy', status: 'vulnerable', amount: 2 },
      ],
    }
  ),

  // ================= RARE =================
  ...pair(
    {
      id: 'bludgeon',
      name: '重锤',
      type: 'attack',
      rarity: 'rare',
      cost: 3,
      target: 'enemy',
      descriptionTemplate: '造成 {damage} 点巨额伤害。',
      effects: [{ kind: 'damage', amount: 32 }],
    },
    {
      id: 'bludgeon_plus',
      name: '重锤+',
      type: 'attack',
      rarity: 'rare',
      cost: 3,
      target: 'enemy',
      descriptionTemplate: '造成 {damage} 点巨额伤害。',
      effects: [{ kind: 'damage', amount: 42 }],
    }
  ),
  ...pair(
    {
      id: 'demon_form',
      name: '恶魔形态',
      type: 'power',
      rarity: 'rare',
      cost: 3,
      target: 'self',
      descriptionTemplate: '每回合开始时，获得 2 点力量。',
      effects: [{ kind: 'apply_status', target: 'self', status: 'demon_form', amount: 2 }],
    },
    {
      id: 'demon_form_plus',
      name: '恶魔形态+',
      type: 'power',
      rarity: 'rare',
      cost: 3,
      target: 'self',
      descriptionTemplate: '每回合开始时，获得 3 点力量。',
      effects: [{ kind: 'apply_status', target: 'self', status: 'demon_form', amount: 3 }],
    }
  ),
  ...pair(
    {
      id: 'double_tap',
      name: '双发',
      type: 'skill',
      rarity: 'rare',
      cost: 1,
      target: 'self',
      descriptionTemplate: '本回合你的下一张攻击牌会打出两次。',
      effects: [{ kind: 'apply_status', target: 'self', status: 'double_tap', amount: 1 }],
    },
    {
      id: 'double_tap_plus',
      name: '双发+',
      type: 'skill',
      rarity: 'rare',
      cost: 1,
      target: 'self',
      descriptionTemplate: '本回合你的接下来 2 张攻击牌会打出两次。',
      effects: [{ kind: 'apply_status', target: 'self', status: 'double_tap', amount: 2 }],
    }
  ),
  ...pair(
    {
      id: 'feed',
      name: '狂宴',
      type: 'attack',
      rarity: 'rare',
      cost: 1,
      target: 'enemy',
      exhaust: true,
      descriptionTemplate: '造成 {damage} 点伤害。若斩杀敌人，永久增加 3 点最大生命。消耗。',
      effects: [{ kind: 'damage', amount: 10, feedMaxHp: 3 }],
    },
    {
      id: 'feed_plus',
      name: '狂宴+',
      type: 'attack',
      rarity: 'rare',
      cost: 1,
      target: 'enemy',
      exhaust: true,
      descriptionTemplate: '造成 {damage} 点伤害。若斩杀敌人，永久增加 4 点最大生命。消耗。',
      effects: [{ kind: 'damage', amount: 12, feedMaxHp: 4 }],
    }
  ),
  ...pair(
    {
      id: 'fiend_fire',
      name: '恶魔之火',
      type: 'attack',
      rarity: 'rare',
      cost: 2,
      target: 'enemy',
      exhaust: true,
      descriptionTemplate: '消耗所有其他手牌，每消耗一张造成 {damage} 点伤害。消耗。',
      effects: [{ kind: 'fiend_fire', baseDamagePerCard: 7 }],
    },
    {
      id: 'fiend_fire_plus',
      name: '恶魔之火+',
      type: 'attack',
      rarity: 'rare',
      cost: 2,
      target: 'enemy',
      exhaust: true,
      descriptionTemplate: '消耗所有其他手牌，每消耗一张造成 {damage} 点伤害。消耗。',
      effects: [{ kind: 'fiend_fire', baseDamagePerCard: 10 }],
    }
  ),
  ...pair(
    {
      id: 'immolate',
      name: '燔祭',
      type: 'attack',
      rarity: 'rare',
      cost: 2,
      target: 'all_enemies',
      descriptionTemplate: '对所有敌人造成 {damage} 点伤害，将 1 张灼伤放入弃牌堆。',
      effects: [
        { kind: 'damage', amount: 21, allEnemies: true },
        { kind: 'add_card', cardId: 'burn', destination: 'discard', count: 1 },
      ],
    },
    {
      id: 'immolate_plus',
      name: '燔祭+',
      type: 'attack',
      rarity: 'rare',
      cost: 2,
      target: 'all_enemies',
      descriptionTemplate: '对所有敌人造成 {damage} 点伤害，将 1 张灼伤放入弃牌堆。',
      effects: [
        { kind: 'damage', amount: 28, allEnemies: true },
        { kind: 'add_card', cardId: 'burn', destination: 'discard', count: 1 },
      ],
    }
  ),
  ...pair(
    {
      id: 'impervious',
      name: '岿然不动',
      type: 'skill',
      rarity: 'rare',
      cost: 2,
      target: 'self',
      exhaust: true,
      descriptionTemplate: '获得 {block} 点格挡。消耗。',
      effects: [{ kind: 'block', amount: 30 }],
    },
    {
      id: 'impervious_plus',
      name: '岿然不动+',
      type: 'skill',
      rarity: 'rare',
      cost: 2,
      target: 'self',
      exhaust: true,
      descriptionTemplate: '获得 {block} 点格挡。消耗。',
      effects: [{ kind: 'block', amount: 40 }],
    }
  ),
  ...pair(
    {
      id: 'limit_break',
      name: '突破极限',
      type: 'skill',
      rarity: 'rare',
      cost: 1,
      target: 'self',
      exhaust: true,
      descriptionTemplate: '将你的力量翻倍。消耗。',
      effects: [{ kind: 'multiply_status', target: 'self', status: 'strength', factor: 2 }],
    },
    {
      id: 'limit_break_plus',
      name: '突破极限+',
      type: 'skill',
      rarity: 'rare',
      cost: 1,
      target: 'self',
      exhaust: false,
      descriptionTemplate: '将你的力量翻倍。',
      effects: [{ kind: 'multiply_status', target: 'self', status: 'strength', factor: 2 }],
    }
  ),
  ...pair(
    {
      id: 'offering',
      name: '祭品',
      type: 'skill',
      rarity: 'rare',
      cost: 0,
      target: 'self',
      exhaust: true,
      descriptionTemplate: '失去 6 点生命，获得 2 点能量，抽 3 张牌。消耗。',
      effects: [
        { kind: 'lose_hp', amount: 6 },
        { kind: 'gain_energy', amount: 2 },
        { kind: 'draw', count: 3 },
      ],
    },
    {
      id: 'offering_plus',
      name: '祭品+',
      type: 'skill',
      rarity: 'rare',
      cost: 0,
      target: 'self',
      exhaust: true,
      descriptionTemplate: '失去 6 点生命，获得 2 点能量，抽 5 张牌。消耗。',
      effects: [
        { kind: 'lose_hp', amount: 6 },
        { kind: 'gain_energy', amount: 2 },
        { kind: 'draw', count: 5 },
      ],
    }
  ),
  ...pair(
    {
      id: 'reaper',
      name: '死神收割',
      type: 'attack',
      rarity: 'rare',
      cost: 2,
      target: 'all_enemies',
      exhaust: true,
      descriptionTemplate: '对所有敌人造成 {damage} 点伤害，恢复等同于未格挡伤害的生命。消耗。',
      effects: [{ kind: 'damage', amount: 4, allEnemies: true, lifesteal: true }],
    },
    {
      id: 'reaper_plus',
      name: '死神收割+',
      type: 'attack',
      rarity: 'rare',
      cost: 2,
      target: 'all_enemies',
      exhaust: true,
      descriptionTemplate: '对所有敌人造成 {damage} 点伤害，恢复等同于未格挡伤害的生命。消耗。',
      effects: [{ kind: 'damage', amount: 5, allEnemies: true, lifesteal: true }],
    }
  ),

  // ================= STATUS & CURSES =================
  {
    id: 'wound',
    name: '伤口',
    type: 'status',
    rarity: 'special',
    cost: -2,
    target: 'self',
    descriptionTemplate: '无法被打出。',
    effects: [],
  },
  {
    id: 'dazed',
    name: '晕眩',
    type: 'status',
    rarity: 'special',
    cost: -2,
    target: 'self',
    ethereal: true,
    descriptionTemplate: '无法被打出。虚无。',
    effects: [],
  },
  {
    id: 'slimed',
    name: '黏液',
    type: 'status',
    rarity: 'special',
    cost: 1,
    target: 'self',
    exhaust: true,
    descriptionTemplate: '消耗。',
    effects: [],
  },
  {
    id: 'burn',
    name: '灼伤',
    type: 'status',
    rarity: 'special',
    cost: -2,
    target: 'self',
    descriptionTemplate: '无法被打出。回合结束时受到 2 点伤害。',
    effects: [],
    endOfTurnAutoEffect: { kind: 'burn_damage', amount: 2 },
  },
  {
    id: 'burn_plus',
    name: '灼伤+',
    type: 'status',
    rarity: 'special',
    cost: -2,
    target: 'self',
    upgraded: true,
    descriptionTemplate: '无法被打出。回合结束时受到 4 点伤害。',
    effects: [],
    endOfTurnAutoEffect: { kind: 'burn_damage', amount: 4 },
  },
  {
    id: 'injury',
    name: '创伤',
    type: 'curse',
    rarity: 'curse',
    cost: -2,
    target: 'self',
    descriptionTemplate: '无法被打出。占据抽牌位置。',
    effects: [],
  },
  {
    id: 'regret',
    name: '悔恨',
    type: 'curse',
    rarity: 'curse',
    cost: -2,
    target: 'self',
    descriptionTemplate: '无法被打出。回合结束时，每有一张手牌失去 1 点生命。',
    effects: [],
    endOfTurnAutoEffect: { kind: 'regret_lose_hp_per_hand' },
  },
];

export const CLASSIC_CARDS: Record<string, CardDef> = Object.fromEntries(
  CARD_LIST.map((c) => [c.id, c])
);

export const IRONCLAD_STARTER_DECK: string[] = [
  'strike',
  'strike',
  'strike',
  'strike',
  'strike',
  'defend',
  'defend',
  'defend',
  'defend',
  'bash',
];
