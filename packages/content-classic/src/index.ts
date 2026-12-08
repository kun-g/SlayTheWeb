import { z } from 'zod';
import type { CardDef, CharacterDef, CharacterId, ContentCatalog } from '@slaytheweb/domain';
import { CLASSIC_CARDS, IRONCLAD_STARTER_DECK } from './cards.js';
import { SILENT_CARD_LIST, SILENT_STARTER_DECK } from './cards-silent.js';
import { DEFECT_CARD_LIST, DEFECT_STARTER_DECK } from './cards-defect.js';
import { CLASSIC_POTIONS, CLASSIC_RELICS } from './relics-potions.js';
import { CLASSIC_ENCOUNTERS, CLASSIC_ENEMIES, CLASSIC_EVENTS } from './enemies-events.js';

export const CLASSIC_CHARACTERS: Record<CharacterId, CharacterDef> = {
  ironclad: {
    id: 'ironclad',
    name: '铁甲战士',
    title: '恶魔契约重装剑士',
    maxHp: 80,
    starterRelic: 'burning_blood',
    starterDeck: IRONCLAD_STARTER_DECK,
    orbSlots: 0,
    summary: '擅长力量倍增、高额护甲撞击、消耗烧牌与战后回血续航。',
  },
  silent: {
    id: 'silent',
    name: '静默猎手',
    title: '迷雾沼泽剧毒刺客',
    maxHp: 70,
    starterRelic: 'ring_of_the_snake',
    starterDeck: SILENT_STARTER_DECK,
    orbSlots: 0,
    summary: '擅长无视护甲的层叠剧毒、尸爆连锁、高频小刀连击与弃牌过牌。',
  },
  defect: {
    id: 'defect',
    name: '故障机器人',
    title: '自我觉醒战斗构装体',
    maxHp: 75,
    starterRelic: 'cracked_core',
    starterDeck: DEFECT_STARTER_DECK,
    orbSlots: 3,
    summary: '操控⚡闪电、❄️寒冰、🟣黑暗与☀️等离子四系充能球，依靠集中与激发打出精密爆发。',
  },
};

const COLORLESS_SPECIAL_CARDS: CardDef[] = [
  {
    id: 'apparition',
    name: '灵体',
    character: 'colorless',
    type: 'skill',
    rarity: 'special',
    cost: 1,
    target: 'self',
    ethereal: true,
    exhaust: true,
    upgradesTo: 'apparition_plus',
    descriptionTemplate: '虚无。获得 1 层无形（受到的所有伤害降至 1）。消耗。',
    effects: [{ kind: 'apply_status', target: 'self', status: 'intangible', amount: 1 }],
  },
  {
    id: 'apparition_plus',
    name: '灵体+',
    character: 'colorless',
    type: 'skill',
    rarity: 'special',
    cost: 1,
    target: 'self',
    upgraded: true,
    exhaust: true,
    descriptionTemplate: '获得 1 层无形（受到的所有伤害降至 1）。消耗。',
    effects: [{ kind: 'apply_status', target: 'self', status: 'intangible', amount: 1 }],
  },
  {
    id: 'ascenders_bane',
    name: '进阶之灾',
    character: 'colorless',
    type: 'curse',
    rarity: 'curse',
    cost: -2,
    target: 'self',
    ethereal: true,
    cannotPurge: true,
    descriptionTemplate: '无法被打出。虚无。无法从牌组中移除。',
    effects: [],
  },
];

const MERGED_CARDS: Record<string, CardDef> = {
  ...Object.fromEntries(
    Object.entries(CLASSIC_CARDS).map(([id, def]) => [
      id,
      def.type === 'status' || def.type === 'curse'
        ? { ...def, character: 'colorless' as const }
        : { ...def, character: 'ironclad' as const },
    ])
  ),
  ...Object.fromEntries(SILENT_CARD_LIST.map((c) => [c.id, c])),
  ...Object.fromEntries(DEFECT_CARD_LIST.map((c) => [c.id, c])),
  ...Object.fromEntries(COLORLESS_SPECIAL_CARDS.map((c) => [c.id, c])),
};

export const CardDefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  type: z.enum(['attack', 'skill', 'power', 'status', 'curse']),
  rarity: z.enum(['starter', 'common', 'uncommon', 'rare', 'special', 'curse']),
  cost: z.number().int().min(-2).max(10),
  target: z.enum(['enemy', 'all_enemies', 'self']),
  upgraded: z.boolean().optional(),
  upgradesTo: z.string().optional(),
  descriptionTemplate: z.string().min(1),
  effects: z.array(z.record(z.any())),
});

export function createClassicCatalog(): ContentCatalog {
  return {
    characters: CLASSIC_CHARACTERS,
    cards: MERGED_CARDS,
    relics: CLASSIC_RELICS,
    potions: CLASSIC_POTIONS,
    enemies: CLASSIC_ENEMIES,
    encounters: CLASSIC_ENCOUNTERS,
    events: CLASSIC_EVENTS,
    starterDeck: IRONCLAD_STARTER_DECK,
    starterRelic: 'burning_blood',
  };
}

export function validateContentCatalog(catalog: ContentCatalog): string[] {
  const errors: string[] = [];

  for (const [cid, ch] of Object.entries(catalog.characters)) {
    if (!catalog.relics[ch.starterRelic]) {
      errors.push(`Character ${cid} starterRelic "${ch.starterRelic}" missing`);
    }
    for (const cardId of ch.starterDeck) {
      if (!catalog.cards[cardId]) {
        errors.push(`Character ${cid} starterDeck references missing card "${cardId}"`);
      }
    }
  }

  for (const [id, card] of Object.entries(catalog.cards)) {
    const parsed = CardDefSchema.safeParse(card);
    if (!parsed.success) {
      errors.push(`Card ${id} failed schema: ${parsed.error.message}`);
    }
    if (card.id !== id) {
      errors.push(`Card key "${id}" mismatches card.id "${card.id}"`);
    }
    if (card.upgradesTo && !catalog.cards[card.upgradesTo]) {
      errors.push(`Card ${id} upgradesTo missing card "${card.upgradesTo}"`);
    }
    const hasDamageEffect = card.effects.some(
      (e) => e.kind === 'damage' || e.kind === 'fiend_fire' || e.kind === 'finisher_damage'
    );
    const hasBlockEffect = card.effects.some(
      (e) => e.kind === 'block' || e.kind === 'second_wind'
    );
    if (hasDamageEffect && !card.descriptionTemplate.includes('{damage}')) {
      errors.push(`Card ${id} deals attack damage but omits {damage} token in descriptionTemplate`);
    }
    if (hasBlockEffect && !card.descriptionTemplate.includes('{block}')) {
      errors.push(`Card ${id} grants block but omits {block} token in descriptionTemplate`);
    }
    for (const eff of card.effects) {
      if (eff.kind === 'add_card' && !catalog.cards[eff.cardId]) {
        errors.push(`Card ${id} add_card references missing card "${eff.cardId}"`);
      }
    }
  }

  for (const act of [1, 2, 3] as const) {
    for (const pool of ['easy', 'hard', 'elite', 'boss'] as const) {
      const matches = catalog.encounters.filter((e) => e.act === act && e.pool === pool);
      if (matches.length === 0) {
        errors.push(`Missing encounters for Act ${act} pool "${pool}"`);
      }
    }
  }

  for (const [eid, enemy] of Object.entries(catalog.enemies)) {
    if (enemy.splitAtHalfHpInto) {
      for (const childId of enemy.splitAtHalfHpInto) {
        if (!catalog.enemies[childId]) {
          errors.push(`Enemy ${eid} splitAtHalfHpInto references missing enemy "${childId}"`);
        }
      }
    }
    for (const m of enemy.moves) {
      if (m.addCardsToDraw) {
        for (const ad of m.addCardsToDraw) {
          if (!catalog.cards[ad.cardId]) errors.push(`Enemy ${eid} move ${m.id} addCardsToDraw missing ${ad.cardId}`);
        }
      }
      if (m.addCardsToDiscard && !catalog.cards[m.addCardsToDiscard.cardId]) {
        errors.push(`Enemy ${eid} move ${m.id} references missing card "${m.addCardsToDiscard.cardId}"`);
      }
    }
  }

  for (const enc of catalog.encounters) {
    for (const eid of enc.enemies) {
      if (!catalog.enemies[eid]) {
        errors.push(`Encounter ${enc.id} references missing enemy "${eid}"`);
      }
    }
  }

  for (const ev of catalog.events) {
    for (const opt of ev.options) {
      for (const out of opt.outcomes) {
        if (out.kind === 'add_card' && !catalog.cards[out.cardId]) {
          errors.push(`Event ${ev.id} references missing card "${out.cardId}"`);
        }
        if (out.kind === 'gain_specific_relic' && !catalog.relics[out.relicId]) {
          errors.push(`Event ${ev.id} references missing relic "${out.relicId}"`);
        }
      }
    }
  }

  return errors;
}

export {
  MERGED_CARDS as CLASSIC_CARDS,
  CLASSIC_RELICS,
  CLASSIC_POTIONS,
  CLASSIC_ENEMIES,
  CLASSIC_ENCOUNTERS,
  CLASSIC_EVENTS,
};

export * from './theme-packs.js';
