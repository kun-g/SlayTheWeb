import type { CardDef } from '@slaytheweb/domain';

function defectPair(
  base: Omit<CardDef, 'upgradesTo' | 'character'>,
  plus: Omit<CardDef, 'upgraded' | 'character'>
): CardDef[] {
  return [
    { ...base, character: 'defect', upgradesTo: plus.id },
    { ...plus, character: 'defect', upgraded: true },
  ];
}

export const DEFECT_CARD_LIST: CardDef[] = [
  // ================= STARTER =================
  ...defectPair(
    {
      id: 'defect_strike',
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
      id: 'defect_strike_plus',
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
  ...defectPair(
    {
      id: 'defect_defend',
      name: '防御',
      type: 'skill',
      rarity: 'starter',
      cost: 1,
      target: 'self',
      descriptionTemplate: '获得 {block} 点格挡。',
      effects: [{ kind: 'block', amount: 5 }],
    },
    {
      id: 'defect_defend_plus',
      name: '防御+',
      type: 'skill',
      rarity: 'starter',
      cost: 1,
      target: 'self',
      descriptionTemplate: '获得 {block} 点格挡。',
      effects: [{ kind: 'block', amount: 8 }],
    }
  ),
  ...defectPair(
    {
      id: 'zap',
      name: '电击',
      type: 'skill',
      rarity: 'starter',
      cost: 1,
      target: 'self',
      descriptionTemplate: '生成 1 个⚡闪电充能球。',
      effects: [{ kind: 'channel_orb', orbType: 'lightning', count: 1 }],
    },
    {
      id: 'zap_plus',
      name: '电击+',
      type: 'skill',
      rarity: 'starter',
      cost: 0,
      target: 'self',
      descriptionTemplate: '生成 1 个⚡闪电充能球。',
      effects: [{ kind: 'channel_orb', orbType: 'lightning', count: 1 }],
    }
  ),
  ...defectPair(
    {
      id: 'dualcast',
      name: '双重释放',
      type: 'skill',
      rarity: 'starter',
      cost: 1,
      target: 'self',
      descriptionTemplate: '激发你最前排的充能球 2 次。',
      effects: [{ kind: 'evoke_orb', times: 2 }],
    },
    {
      id: 'dualcast_plus',
      name: '双重释放+',
      type: 'skill',
      rarity: 'starter',
      cost: 0,
      target: 'self',
      descriptionTemplate: '激发你最前排的充能球 2 次。',
      effects: [{ kind: 'evoke_orb', times: 2 }],
    }
  ),

  // ================= COMMON =================
  ...defectPair(
    {
      id: 'ball_lightning',
      name: '球状闪电',
      type: 'attack',
      rarity: 'common',
      cost: 1,
      target: 'enemy',
      descriptionTemplate: '造成 {damage} 点伤害，生成 1 个⚡闪电充能球。',
      effects: [
        { kind: 'damage', amount: 7 },
        { kind: 'channel_orb', orbType: 'lightning', count: 1 },
      ],
    },
    {
      id: 'ball_lightning_plus',
      name: '球状闪电+',
      type: 'attack',
      rarity: 'common',
      cost: 1,
      target: 'enemy',
      descriptionTemplate: '造成 {damage} 点伤害，生成 1 个⚡闪电充能球。',
      effects: [
        { kind: 'damage', amount: 10 },
        { kind: 'channel_orb', orbType: 'lightning', count: 1 },
      ],
    }
  ),
  ...defectPair(
    {
      id: 'cold_snap',
      name: '寒流',
      type: 'attack',
      rarity: 'common',
      cost: 1,
      target: 'enemy',
      descriptionTemplate: '造成 {damage} 点伤害，生成 1 个❄️寒冰充能球。',
      effects: [
        { kind: 'damage', amount: 6 },
        { kind: 'channel_orb', orbType: 'frost', count: 1 },
      ],
    },
    {
      id: 'cold_snap_plus',
      name: '寒流+',
      type: 'attack',
      rarity: 'common',
      cost: 1,
      target: 'enemy',
      descriptionTemplate: '造成 {damage} 点伤害，生成 1 个❄️寒冰充能球。',
      effects: [
        { kind: 'damage', amount: 9 },
        { kind: 'channel_orb', orbType: 'frost', count: 1 },
      ],
    }
  ),
  ...defectPair(
    {
      id: 'coolheaded',
      name: '冷静头脑',
      type: 'skill',
      rarity: 'common',
      cost: 1,
      target: 'self',
      descriptionTemplate: '生成 1 个❄️寒冰充能球，抽 1 张牌。',
      effects: [
        { kind: 'channel_orb', orbType: 'frost', count: 1 },
        { kind: 'draw', count: 1 },
      ],
    },
    {
      id: 'coolheaded_plus',
      name: '冷静头脑+',
      type: 'skill',
      rarity: 'common',
      cost: 1,
      target: 'self',
      descriptionTemplate: '生成 1 个❄️寒冰充能球，抽 2 张牌。',
      effects: [
        { kind: 'channel_orb', orbType: 'frost', count: 1 },
        { kind: 'draw', count: 2 },
      ],
    }
  ),
  ...defectPair(
    {
      id: 'charge_battery',
      name: '充电',
      type: 'skill',
      rarity: 'common',
      cost: 1,
      target: 'self',
      descriptionTemplate: '获得 {block} 点格挡，抽 1 张牌。',
      effects: [
        { kind: 'block', amount: 7 },
        { kind: 'draw', count: 1 },
      ],
    },
    {
      id: 'charge_battery_plus',
      name: '充电+',
      type: 'skill',
      rarity: 'common',
      cost: 1,
      target: 'self',
      descriptionTemplate: '获得 {block} 点格挡，抽 1 张牌。',
      effects: [
        { kind: 'block', amount: 10 },
        { kind: 'draw', count: 1 },
      ],
    }
  ),
  ...defectPair(
    {
      id: 'sweeping_beam',
      name: '扫射光束',
      type: 'attack',
      rarity: 'common',
      cost: 1,
      target: 'all_enemies',
      descriptionTemplate: '对所有敌人造成 {damage} 点伤害，抽 1 张牌。',
      effects: [
        { kind: 'damage', amount: 6, allEnemies: true },
        { kind: 'draw', count: 1 },
      ],
    },
    {
      id: 'sweeping_beam_plus',
      name: '扫射光束+',
      type: 'attack',
      rarity: 'common',
      cost: 1,
      target: 'all_enemies',
      descriptionTemplate: '对所有敌人造成 {damage} 点伤害，抽 1 张牌。',
      effects: [
        { kind: 'damage', amount: 9, allEnemies: true },
        { kind: 'draw', count: 1 },
      ],
    }
  ),
  ...defectPair(
    {
      id: 'compile_driver',
      name: '编译冲击',
      type: 'attack',
      rarity: 'common',
      cost: 1,
      target: 'enemy',
      descriptionTemplate: '造成 {damage} 点伤害；每拥有一种不同类型的充能球抽 1 张牌。',
      effects: [{ kind: 'damage', amount: 7 }, { kind: 'compile_driver_draw' }],
    },
    {
      id: 'compile_driver_plus',
      name: '编译冲击+',
      type: 'attack',
      rarity: 'common',
      cost: 1,
      target: 'enemy',
      descriptionTemplate: '造成 {damage} 点伤害；每拥有一种不同类型的充能球抽 1 张牌。',
      effects: [{ kind: 'damage', amount: 10 }, { kind: 'compile_driver_draw' }],
    }
  ),
  ...defectPair(
    {
      id: 'leap',
      name: '飞跃',
      type: 'skill',
      rarity: 'common',
      cost: 1,
      target: 'self',
      descriptionTemplate: '获得 {block} 点格挡。',
      effects: [{ kind: 'block', amount: 9 }],
    },
    {
      id: 'leap_plus',
      name: '飞跃+',
      type: 'skill',
      rarity: 'common',
      cost: 1,
      target: 'self',
      descriptionTemplate: '获得 {block} 点格挡。',
      effects: [{ kind: 'block', amount: 12 }],
    }
  ),

  // ================= UNCOMMON =================
  ...defectPair(
    {
      id: 'defragment',
      name: '碎片整理',
      type: 'power',
      rarity: 'uncommon',
      cost: 1,
      target: 'self',
      descriptionTemplate: '获得 1 点集中（强化所有充能球效果）。',
      effects: [{ kind: 'apply_status', target: 'self', status: 'focus', amount: 1 }],
    },
    {
      id: 'defragment_plus',
      name: '碎片整理+',
      type: 'power',
      rarity: 'uncommon',
      cost: 1,
      target: 'self',
      descriptionTemplate: '获得 2 点集中（强化所有充能球效果）。',
      effects: [{ kind: 'apply_status', target: 'self', status: 'focus', amount: 2 }],
    }
  ),
  ...defectPair(
    {
      id: 'capacitor',
      name: '扩容电容',
      type: 'power',
      rarity: 'uncommon',
      cost: 1,
      target: 'self',
      descriptionTemplate: '获得 2 个额外的充能球槽位。',
      effects: [{ kind: 'increase_orb_slots', amount: 2 }],
    },
    {
      id: 'capacitor_plus',
      name: '扩容电容+',
      type: 'power',
      rarity: 'uncommon',
      cost: 1,
      target: 'self',
      descriptionTemplate: '获得 3 个额外的充能球槽位。',
      effects: [{ kind: 'increase_orb_slots', amount: 3 }],
    }
  ),
  ...defectPair(
    {
      id: 'consume',
      name: '吞噬电路',
      type: 'skill',
      rarity: 'uncommon',
      cost: 2,
      target: 'self',
      descriptionTemplate: '失去 1 个充能球槽位，获得 2 点集中。',
      effects: [{ kind: 'consume_orb_slot_for_focus', focusGain: 2 }],
    },
    {
      id: 'consume_plus',
      name: '吞噬电路+',
      type: 'skill',
      rarity: 'uncommon',
      cost: 2,
      target: 'self',
      descriptionTemplate: '失去 1 个充能球槽位，获得 3 点集中。',
      effects: [{ kind: 'consume_orb_slot_for_focus', focusGain: 3 }],
    }
  ),
  ...defectPair(
    {
      id: 'glacier',
      name: '冰川',
      type: 'skill',
      rarity: 'uncommon',
      cost: 2,
      target: 'self',
      descriptionTemplate: '获得 {block} 点格挡，生成 2 个❄️寒冰充能球。',
      effects: [
        { kind: 'block', amount: 7 },
        { kind: 'channel_orb', orbType: 'frost', count: 2 },
      ],
    },
    {
      id: 'glacier_plus',
      name: '冰川+',
      type: 'skill',
      rarity: 'uncommon',
      cost: 2,
      target: 'self',
      descriptionTemplate: '获得 {block} 点格挡，生成 2 个❄️寒冰充能球。',
      effects: [
        { kind: 'block', amount: 10 },
        { kind: 'channel_orb', orbType: 'frost', count: 2 },
      ],
    }
  ),
  ...defectPair(
    {
      id: 'doom_and_gloom',
      name: '漆黑阴郁',
      type: 'attack',
      rarity: 'uncommon',
      cost: 2,
      target: 'all_enemies',
      descriptionTemplate: '对所有敌人造成 {damage} 点伤害，生成 1 个🟣黑暗充能球。',
      effects: [
        { kind: 'damage', amount: 10, allEnemies: true },
        { kind: 'channel_orb', orbType: 'dark', count: 1 },
      ],
    },
    {
      id: 'doom_and_gloom_plus',
      name: '漆黑阴郁+',
      type: 'attack',
      rarity: 'uncommon',
      cost: 2,
      target: 'all_enemies',
      descriptionTemplate: '对所有敌人造成 {damage} 点伤害，生成 1 个🟣黑暗充能球。',
      effects: [
        { kind: 'damage', amount: 14, allEnemies: true },
        { kind: 'channel_orb', orbType: 'dark', count: 1 },
      ],
    }
  ),
  ...defectPair(
    {
      id: 'fusion',
      name: '核聚变',
      type: 'skill',
      rarity: 'uncommon',
      cost: 2,
      target: 'self',
      descriptionTemplate: '生成 1 个☀️等离子充能球（每回合 +1 能量，激发 +2 能量）。',
      effects: [{ kind: 'channel_orb', orbType: 'plasma', count: 1 }],
    },
    {
      id: 'fusion_plus',
      name: '核聚变+',
      type: 'skill',
      rarity: 'uncommon',
      cost: 1,
      target: 'self',
      descriptionTemplate: '生成 1 个☀️等离子充能球（每回合 +1 能量，激发 +2 能量）。',
      effects: [{ kind: 'channel_orb', orbType: 'plasma', count: 1 }],
    }
  ),
  ...defectPair(
    {
      id: 'loop',
      name: '回路循环',
      type: 'power',
      rarity: 'uncommon',
      cost: 1,
      target: 'self',
      descriptionTemplate: '每回合开始时，额外触发你最前排充能球的被动能力 1 次。',
      effects: [{ kind: 'apply_status', target: 'self', status: 'loop', amount: 1 }],
    },
    {
      id: 'loop_plus',
      name: '回路循环+',
      type: 'power',
      rarity: 'uncommon',
      cost: 1,
      target: 'self',
      descriptionTemplate: '每回合开始时，额外触发你最前排充能球的被动能力 2 次。',
      effects: [{ kind: 'apply_status', target: 'self', status: 'loop', amount: 2 }],
    }
  ),
  ...defectPair(
    {
      id: 'boot_sequence',
      name: '启动序列',
      type: 'skill',
      rarity: 'uncommon',
      cost: 0,
      target: 'self',
      innate: true,
      exhaust: true,
      descriptionTemplate: '固有。获得 {block} 点格挡。消耗。',
      effects: [{ kind: 'block', amount: 10 }],
    },
    {
      id: 'boot_sequence_plus',
      name: '启动序列+',
      type: 'skill',
      rarity: 'uncommon',
      cost: 0,
      target: 'self',
      innate: true,
      exhaust: true,
      descriptionTemplate: '固有。获得 {block} 点格挡。消耗。',
      effects: [{ kind: 'block', amount: 13 }],
    }
  ),

  // ================= RARE =================
  ...defectPair(
    {
      id: 'electrodynamics',
      name: '电动力学',
      type: 'power',
      rarity: 'rare',
      cost: 2,
      target: 'self',
      descriptionTemplate: '闪电充能球现在会命中所有敌人！立即生成 2 个⚡闪电充能球。',
      effects: [
        { kind: 'apply_status', target: 'self', status: 'electrodynamics', amount: 1 },
        { kind: 'channel_orb', orbType: 'lightning', count: 2 },
      ],
    },
    {
      id: 'electrodynamics_plus',
      name: '电动力学+',
      type: 'power',
      rarity: 'rare',
      cost: 2,
      target: 'self',
      descriptionTemplate: '闪电充能球现在会命中所有敌人！立即生成 3 个⚡闪电充能球。',
      effects: [
        { kind: 'apply_status', target: 'self', status: 'electrodynamics', amount: 1 },
        { kind: 'channel_orb', orbType: 'lightning', count: 3 },
      ],
    }
  ),
  ...defectPair(
    {
      id: 'echo_form',
      name: '回响形态',
      type: 'power',
      rarity: 'rare',
      cost: 3,
      target: 'self',
      ethereal: true,
      descriptionTemplate: '虚无。每回合你打出的第 1 张牌会生效两次。',
      effects: [{ kind: 'apply_status', target: 'self', status: 'echo_form', amount: 1 }],
    },
    {
      id: 'echo_form_plus',
      name: '回响形态+',
      type: 'power',
      rarity: 'rare',
      cost: 3,
      target: 'self',
      ethereal: false,
      descriptionTemplate: '每回合你打出的第 1 张牌会生效两次。',
      effects: [{ kind: 'apply_status', target: 'self', status: 'echo_form', amount: 1 }],
    }
  ),
  ...defectPair(
    {
      id: 'seek',
      name: '检索',
      type: 'skill',
      rarity: 'rare',
      cost: 0,
      target: 'self',
      exhaust: true,
      descriptionTemplate: '从抽牌堆任意挑选 1 张牌置入手牌。消耗。',
      effects: [{ kind: 'choice_seek_draw_pile', count: 1 }],
    },
    {
      id: 'seek_plus',
      name: '检索+',
      type: 'skill',
      rarity: 'rare',
      cost: 0,
      target: 'self',
      exhaust: true,
      descriptionTemplate: '从抽牌堆任意挑选 2 张牌置入手牌。消耗。',
      effects: [{ kind: 'choice_seek_draw_pile', count: 2 }],
    }
  ),
];

export const DEFECT_STARTER_DECK: string[] = [
  'defect_strike',
  'defect_strike',
  'defect_strike',
  'defect_strike',
  'defect_defend',
  'defect_defend',
  'defect_defend',
  'defect_defend',
  'zap',
  'dualcast',
];
