import type { ContentCatalog } from '@slaytheweb/domain';

export type ThemePackId = 'classic' | 'aetherfall';

export interface ThemePackMeta {
  id: ThemePackId;
  name: string;
  tagline: string;
  actTitles: Record<1 | 2 | 3 | 4, string>;
  blessingNpcName: string;
}

export const THEME_PACKS: Record<ThemePackId, ThemePackMeta> = {
  classic: {
    id: 'classic',
    name: '经典尖塔',
    tagline: '致敬经典爬塔术语与角色设定',
    actTitles: {
      1: '第 1 幕 · 腐朽尖塔底部',
      2: '第 2 幕 · 异界之城',
      3: '第 3 幕 · 深渊彼岸',
      4: '第 4 幕 · 终焉核心',
    },
    blessingNpcName: '古老巨鲸涅奥',
  },
  aetherfall: {
    id: 'aetherfall',
    name: '以太裂塔（原创世界观）',
    tagline: '100% 原创暗黑奇幻命名体系，机制零改动无缝热切换',
    actTitles: {
      1: '第 1 幕 · 灰烬地脉回廊',
      2: '第 2 幕 · 齿轮浮空旧都',
      3: '第 3 幕 · 星骸虚空裂隙',
      4: '第 4 幕 · 裂塔原初魔核',
    },
    blessingNpcName: '灰烬守望者·奥姆',
  },
};

const AETHERFALL_CHARACTER_NAMES: Record<string, { name: string; title: string }> = {
  ironclad: { name: '烬誓重卫', title: '熔炉血契重剑士' },
  silent: { name: '影蚀猎人', title: '夜雾毒刃潜行者' },
  defect: { name: '晶核机偶', title: '以太矩阵构装体' },
};

const AETHERFALL_ENEMY_NAMES: Record<string, string> = {
  cultist: '灰烬狂信徒',
  jaw_worm: '岩甲噬虫',
  red_louse: '赤甲尘螨',
  green_louse: '翠毒尘螨',
  acid_slime_s: '幼生蚀液怪',
  spike_slime_s: '幼生晶刺怪',
  acid_slime_m: '中型蚀液怪',
  spike_slime_m: '中型晶刺怪',
  acid_slime_l: '巨型蚀液母体',
  spike_slime_l: '巨型晶刺母体',
  fungi_beast: '腐殖孢兽',
  blue_slaver: '寒铁捕猎者',
  red_slaver: '赤链捕猎者',
  looter: '遗迹盗掠者',
  gremlin_nob: '碎颅狂魔领主',
  lagavulin: '蛰眠晶甲兽',
  sentry_a: '方尖碑卫兵·左',
  sentry_b: '方尖碑卫兵·中',
  slime_boss: '蚀骨凝胶主宰',
  hexaghost: '六曜幽冥星骸',
  byrd: '旧都风翼鸦',
  chosen: '星教裁断官',
  shelled_parasite: '重壳寄宿体',
  centurion: '旧都铁卫长',
  book_of_stabbing: '千刃禁咒法典',
  taskmaster: '血鞭督战官',
  bronze_automaton: '发条青铜巨神兵',
  the_champ: '角斗场不败霸主',
  orb_walker: '以太巡界机兵',
  spiker: '棱晶反伤体',
  exploder: '过载爆裂核',
  maw: '虚空饕餮巨颚',
  giant_head: '沉眠泰坦石首',
  nemesis: '虚空幽镰使徒',
  time_eater: '时砂裁决官',
  awakened_one: '双生虚空神使',
  spire_shield: '魔核壁垒·玄盾',
  spire_spear: '魔核锋芒·贯矛',
  corrupt_heart: '裂塔原初魔核',
};

const AETHERFALL_RELIC_NAMES: Record<string, string> = {
  burning_blood: '余烬圣血',
  ring_of_the_snake: '影蛇指环',
  cracked_core: '裂隙晶核',
  snecko_skull: '毒蟒骨冠',
  cursed_key: '噬魂秘钥',
  sozu: '封魔竹滴',
  velvet_choker: '绯红束环',
  philosophers_stone: '赤炼贤石',
  ectoplasm: '星界灵质',
  astrolabe: '以太星盘',
  black_star: '黯蚀黑星',
};

export function applyThemePack(base: ContentCatalog, themeId: ThemePackId): ContentCatalog {
  if (themeId === 'classic') return base;

  const characters = structuredClone(base.characters);
  for (const [id, over] of Object.entries(AETHERFALL_CHARACTER_NAMES)) {
    const ch = characters[id as keyof typeof characters];
    if (ch) {
      ch.name = over.name;
      ch.title = over.title;
    }
  }

  const enemies = structuredClone(base.enemies);
  for (const [id, name] of Object.entries(AETHERFALL_ENEMY_NAMES)) {
    if (enemies[id]) enemies[id]!.name = name;
  }

  const encounters = base.encounters.map((enc) => {
    const firstEnemyName = AETHERFALL_ENEMY_NAMES[enc.enemies[0] ?? ''];
    return firstEnemyName && enc.enemies.length === 1
      ? { ...enc, name: firstEnemyName }
      : { ...enc };
  });

  const relics = structuredClone(base.relics);
  for (const [id, name] of Object.entries(AETHERFALL_RELIC_NAMES)) {
    if (relics[id]) relics[id]!.name = name;
  }

  return {
    ...base,
    characters,
    enemies,
    encounters,
    relics,
  };
}
