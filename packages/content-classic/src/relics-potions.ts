import type { PotionDef, RelicDef } from '@slaytheweb/domain';

const RELIC_LIST: RelicDef[] = [
  // Starter Relics
  { id: 'burning_blood', character: 'ironclad', name: '燃烧之血', rarity: 'starter', price: 150, description: '每场战斗结束时，恢复 6 点生命。' },
  { id: 'ring_of_the_snake', character: 'silent', name: '蛇之戒指', rarity: 'starter', price: 150, description: '每场战斗第 1 回合额外抽 2 张牌。' },
  { id: 'cracked_core', character: 'defect', name: '破损核心', rarity: 'starter', price: 150, description: '每场战斗开始时，生成 1 个⚡闪电充能球。' },

  // Shared Common & Uncommon Relics
  { id: 'akabeko', name: '赤牛木雕', rarity: 'common', price: 155, description: '每场战斗你的第一次攻击额外造成 8 点伤害。' },
  { id: 'vajra', name: '金刚杵', rarity: 'common', price: 160, description: '每场战斗开始时获得 1 点力量。' },
  { id: 'oddly_smooth_stone', name: '奇异圆石', rarity: 'common', price: 160, description: '每场战斗开始时获得 1 点敏捷。' },
  { id: 'bag_of_preparation', name: '准备背包', rarity: 'common', price: 155, description: '每场战斗第 1 回合额外抽 2 张牌。' },
  { id: 'lantern', name: '古老提灯', rarity: 'common', price: 150, description: '每场战斗第 1 回合额外获得 1 点能量。' },
  { id: 'anchor', name: '重铁船锚', rarity: 'common', price: 155, description: '每场战斗开始时获得 10 点格挡。' },
  { id: 'pen_nib', name: '钢笔尖', rarity: 'common', price: 165, description: '每打出第 10 张攻击牌时造成双倍伤害。' },
  { id: 'orichalcum', name: '奥利哈钢', rarity: 'common', price: 155, description: '若回合结束时没有任何格挡，自动获得 6 点格挡。' },
  { id: 'bag_of_marbles', name: '弹珠袋', rarity: 'common', price: 150, description: '每场战斗开始时对所有敌人施加 1 层易伤。' },
  { id: 'blood_vial', name: '血瓶', rarity: 'common', price: 145, description: '每场战斗开始时恢复 2 点生命。' },
  { id: 'bronze_scales', name: '青铜鳞片', rarity: 'common', price: 160, description: '每场战斗开始时获得 3 点荆棘反伤。' },
  { id: 'red_skull', character: 'ironclad', name: '红头骨', rarity: 'common', price: 165, description: '当你的生命不高于 50% 时，获得 3 点额外力量。' },
  { id: 'paper_phrog', character: 'ironclad', name: '折纸青蛙', rarity: 'uncommon', price: 245, description: '处于易伤状态的敌人受到的攻击伤害从 +50% 提升至 +75%。' },

  // Silent & Ninja Relics
  { id: 'snecko_skull', character: 'silent', name: '异蛇头骨', rarity: 'common', price: 165, description: '每当你对敌人施加中毒时，额外多施加 1 层中毒。' },
  { id: 'shuriken', name: '手里剑', rarity: 'uncommon', price: 240, description: '你在同一回合内每打出 3 张攻击牌，获得 1 点力量。' },
  { id: 'kunai', name: '苦无', rarity: 'uncommon', price: 240, description: '你在同一回合内每打出 3 张攻击牌，获得 1 点敏捷。' },
  { id: 'ornamental_fan', name: '华丽折扇', rarity: 'uncommon', price: 210, description: '你在同一回合内每打出 3 张攻击牌，获得 4 点格挡。' },

  // Defect Relics
  { id: 'data_disk', character: 'defect', name: '数据磁盘', rarity: 'common', price: 165, description: '每场战斗开始时获得 1 点集中。' },
  { id: 'symbiotic_virus', character: 'defect', name: '共生病毒', rarity: 'uncommon', price: 230, description: '每场战斗开始时生成 1 个🟣黑暗充能球。' },
  { id: 'gold_plated_cables', character: 'defect', name: '镀金线缆', rarity: 'uncommon', price: 245, description: '你最前排的充能球每回合结束额外触发 1 次被动能力。' },
  { id: 'runic_capacitor', character: 'defect', name: '符文电容', rarity: 'shop', price: 175, description: '每场战斗开始时额外拥有 3 个充能球槽位。' },

  // Sustain & Elite Relics
  { id: 'horn_cleat', name: '船夹板', rarity: 'uncommon', price: 235, description: '每场战斗第 2 回合开始时获得 14 点格挡。' },
  { id: 'meat_on_the_bone', name: '带骨肉', rarity: 'uncommon', price: 255, description: '战斗结束时若你的生命不高于 50%，恢复 12 点生命。' },
  { id: 'mercury_hourglass', name: '水银沙漏', rarity: 'uncommon', price: 230, description: '每回合开始时对所有敌人造成 3 点伤害。' },
  { id: 'pantograph', name: '缩放仪', rarity: 'uncommon', price: 220, description: '首领战开始时恢复 25 点生命。' },
  { id: 'preserved_insect', name: '昆虫标本', rarity: 'common', price: 170, description: '精英房间中的敌人初始生命降低 25%。' },
  { id: 'lees_waffle', name: '李家华夫饼', rarity: 'shop', price: 165, description: '拾取时最大生命提升 7 点，并恢复全部生命。' },

  // Boss Relics
  { id: 'black_star', name: '黑星', rarity: 'boss', price: 300, description: '击败精英敌人时将掉落 2 件遗物。' },
  { id: 'cursed_key', name: '被诅咒的钥匙', rarity: 'boss', price: 300, description: '每回合额外获得 1 点能量。每次打开非首领宝箱时获得 1 张诅咒牌。' },
  { id: 'sozu', name: '添水竹筒', rarity: 'boss', price: 300, description: '每回合额外获得 1 点能量。你无法再获得任何新的药水。' },
  { id: 'velvet_choker', name: '天鹅绒颈圈', rarity: 'boss', price: 300, description: '每回合额外获得 1 点能量。每回合最多只能打出 6 张牌。' },
  { id: 'philosophers_stone', name: '贤者之石', rarity: 'boss', price: 300, description: '每回合额外获得 1 点能量。所有敌人战斗开始时获得 1 点力量。' },
  { id: 'ectoplasm', name: '灵体外质', rarity: 'boss', price: 300, description: '每回合额外获得 1 点能量。你无法再获得任何金币。' },
  { id: 'astrolabe', name: '星盘', rarity: 'boss', price: 300, description: '拾取时，立即将牌组中随机 3 张可升级卡牌淬炼升级。' },

  { id: 'golden_idol', name: '黄金神像', rarity: 'special', price: 200, description: '古老遗迹夺得的黄金神像，象征冒险者的胆识。' },
];

export const CLASSIC_RELICS: Record<string, RelicDef> = Object.fromEntries(
  RELIC_LIST.map((r) => [r.id, r])
);

const POTION_LIST: PotionDef[] = [
  { id: 'fire_potion', name: '火焰药水', rarity: 'common', target: 'enemy', combatOnly: true, price: 50, description: '对目标敌人造成 20 点伤害。', effects: [{ kind: 'damage', amount: 20 }] },
  { id: 'explosive_potion', name: '爆炸药水', rarity: 'common', target: 'self', combatOnly: true, price: 52, description: '对所有敌人造成 10 点伤害。', effects: [{ kind: 'damage', amount: 10, allEnemies: true }] },
  { id: 'block_potion', name: '格挡药水', rarity: 'common', target: 'self', combatOnly: true, price: 48, description: '立即获得 12 点格挡。', effects: [{ kind: 'block', amount: 12 }] },
  { id: 'strength_potion', name: '力量药水', rarity: 'common', target: 'self', combatOnly: true, price: 55, description: '本场战斗获得 2 点力量。', effects: [{ kind: 'apply_status', target: 'self', status: 'strength', amount: 2 }] },
  { id: 'dexterity_potion', name: '敏捷药水', rarity: 'common', target: 'self', combatOnly: true, price: 52, description: '本场战斗获得 2 点敏捷。', effects: [{ kind: 'apply_status', target: 'self', status: 'dexterity', amount: 2 }] },
  { id: 'energy_potion', name: '能量药水', rarity: 'common', target: 'self', combatOnly: true, price: 52, description: '立即获得 2 点能量。', effects: [{ kind: 'gain_energy', amount: 2 }] },
  { id: 'swift_potion', name: '迅捷药水', rarity: 'common', target: 'self', combatOnly: true, price: 48, description: '立即抽 3 张牌。', effects: [{ kind: 'draw', count: 3 }] },
  { id: 'fear_potion', name: '恐惧药水', rarity: 'common', target: 'enemy', combatOnly: true, price: 50, description: '对目标敌人施加 3 层易伤。', effects: [{ kind: 'apply_status', target: 'enemy', status: 'vulnerable', amount: 3 }] },
  { id: 'weak_potion', name: '虚弱药水', rarity: 'common', target: 'enemy', combatOnly: true, price: 48, description: '对目标敌人施加 3 层虚弱。', effects: [{ kind: 'apply_status', target: 'enemy', status: 'weak', amount: 3 }] },
  { id: 'regen_potion', name: '再生药水', rarity: 'uncommon', target: 'self', combatOnly: true, price: 75, description: '获得 5 层再生（累计恢复 15 点生命）。', effects: [{ kind: 'apply_status', target: 'self', status: 'regen', amount: 5 }] },
  { id: 'poison_potion', character: 'silent', name: '剧毒药水', rarity: 'common', target: 'enemy', combatOnly: true, price: 52, description: '对目标敌人施加 6 层中毒。', effects: [{ kind: 'apply_status', target: 'enemy', status: 'poison', amount: 6 }] },
  { id: 'focus_potion', character: 'defect', name: '集中药水', rarity: 'common', target: 'self', combatOnly: true, price: 58, description: '本场战斗获得 2 点集中。', effects: [{ kind: 'apply_status', target: 'self', status: 'focus', amount: 2 }] },
  { id: 'capacity_potion', character: 'defect', name: '扩容药水', rarity: 'uncommon', target: 'self', combatOnly: true, price: 68, description: '本场战斗获得 2 个额外的充能球槽位。', effects: [{ kind: 'increase_orb_slots', amount: 2 }] },
];

export const CLASSIC_POTIONS: Record<string, PotionDef> = Object.fromEntries(
  POTION_LIST.map((p) => [p.id, p])
);
