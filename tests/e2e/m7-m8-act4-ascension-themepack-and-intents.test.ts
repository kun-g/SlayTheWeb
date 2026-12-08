import { describe, expect, it } from 'vitest';
import { beginCombat } from '@slaytheweb/domain';
import { GameEngine } from '@slaytheweb/application';
import {
  applyThemePack,
  createClassicCatalog,
  THEME_PACKS,
  validateContentCatalog,
} from '@slaytheweb/content-classic';
import { invokeAgentTool } from '@slaytheweb/plugin-agent-autopilot';

describe('SlayTheWeb M7-M8: Enemy Intent Breakdown, 3 Keys & Act 4 Corrupt Heart, Ascension 0-20, and Pluggable Theme Pack', () => {
  const baseCatalog = createClassicCatalog();

  it('1. Enemy Intent Clarity & Inspector: acid_slime_m lick/spit and spike_slime_s expose semantic badge, 1-line summary, math formula, and movePool + cold query', () => {
    const eng = new GameEngine(baseCatalog, 'INTENT-CLARITY-2026', 'ironclad', 0);
    const snap = eng.exportSnapshot();
    beginCombat(snap, baseCatalog, 'enc_small_slimes', 'monster', []);
    // Force acid_slime_m onto 'lick' ('麻痹舔舐') and spike_slime_s onto 'tackle' ('尖刺冲撞') — exact screenshot scene!
    const acidDef = baseCatalog.enemies.acid_slime_m!;
    const spikeDef = baseCatalog.enemies.spike_slime_s!;
    snap.combat!.enemies[0]!.currentMove = acidDef.moves.find((m) => m.id === 'lick')!;
    snap.combat!.enemies[1]!.currentMove = spikeDef.moves.find((m) => m.id === 'tackle')!;
    eng.restoreSnapshot(snap);

    const vm = eng.getViewModel();
    const [acidVm, spikeVm] = vm.combat!.enemies;
    expect(acidVm!.name).toBe('中型酸液史莱姆');
    expect(acidVm!.moveName).toBe('麻痹舔舐');
    expect(acidVm!.intentBadge).toBe('负面');
    expect(acidVm!.intentDamagePerHit).toBeNull();
    // 1-line tactical breakdown explains Weak effect directly inside enemy card!
    expect(acidVm!.intentSummary).toContain('虚弱');

    // Full move pool exposes lick, corrosive_spit (Slimed), and tackle
    expect(acidVm!.movePool.length).toBe(3);
    const spitInfo = acidVm!.movePool.find((m) => m.id === 'corrosive_spit')!;
    expect(spitInfo.intentBadge).toBe('攻+负面');
    expect(spitInfo.summary).toContain('黏液');

    expect(spikeVm!.name).toBe('小型尖刺史莱姆');
    expect(spikeVm!.moveName).toBe('尖刺冲撞');
    expect(spikeVm!.intentBadge).toBe('攻击');
    expect(spikeVm!.intentDamagePerHit).toBe(5);
    expect(spikeVm!.intentSummary).toContain('5');
    expect(spikeVm!.intentMathDetail).toBeTruthy();

    // Agent cold-state tool 'enemy_moves' also inspects complete move pools cleanly
    const toolRes = invokeAgentTool(eng, { notes: '' }, 'query_cold_state', { scope: 'enemy_moves' });
    expect(toolRes.ok).toBe(true);
    expect(toolRes.isReadOnly).toBe(true);
    const moveData = toolRes.data as Array<{ name: string; currentIntent: string; movePool: unknown[] }>;
    expect(moveData).toHaveLength(2);
    expect(moveData[0]!.currentIntent).toContain('虚弱');
    expect(moveData[0]!.movePool).toHaveLength(3);
  });

  it('2. Three Keys + Act 4 Corrupt Heart: Ruby Recall, Burning Elite Emerald Key, Treasure Sapphire Key exclusivity, Invincible 200 cap, Beat of Death pulse, and True Ending', () => {
    const eng = new GameEngine(baseCatalog, 'ACT4-HEART-2026', 'ironclad', 0);
    eng.dispatch({ type: 'CHOOSE_NEOW', optionId: eng.getViewModel().neowOptions[0]!.id });

    // Every generated Act 1-3 map spawns a Burning Elite when Emerald Key is not yet collected
    const burningNodes = Object.values(eng.getState().map.nodes).filter((n) => n.isBurningElite);
    expect(burningNodes.length).toBe(1);

    // 2a. Ruby Key via REST_RECALL at Campfire
    const restSnap = eng.exportSnapshot();
    restSnap.phase = 'rest';
    eng.restoreSnapshot(restSnap);
    expect(eng.getViewModel().canRecallRubyKey).toBe(true);
    expect(eng.dispatch({ type: 'REST_RECALL' }).ok).toBe(true);
    expect(eng.getState().keys.ruby).toBe(true);
    expect(eng.getState().phase).toBe('map');

    // 2b. Sapphire Key mutually exclusive with chest relic in Treasure room
    const treasureSnap = eng.exportSnapshot();
    const chestNode = Object.values(treasureSnap.map.nodes).find((n) => n.type === 'treasure')!;
    // Connect current position directly to treasure node to enter it through executeCommand
    const startId = treasureSnap.map.startNodeIds[0]!;
    treasureSnap.currentNodeId = startId;
    treasureSnap.map.nodes[startId]!.nextIds = [chestNode.id];
    treasureSnap.phase = 'map';
    eng.restoreSnapshot(treasureSnap);

    expect(eng.dispatch({ type: 'TRAVEL_TO_NODE', nodeId: chestNode.id }).ok).toBe(true);
    expect(eng.getState().phase).toBe('reward');
    const sapphireReward = eng.getState().rewards.find((r) => r.kind === 'sapphire_key')!;
    const chestRelicReward = eng.getState().rewards.find((r) => r.kind === 'relic')!;
    expect(sapphireReward).toBeDefined();
    expect(chestRelicReward).toBeDefined();

    const relicsBeforeChest = eng.getState().relics.length;
    expect(eng.dispatch({ type: 'CLAIM_REWARD', rewardId: sapphireReward.id }).ok).toBe(true);
    expect(eng.getState().keys.sapphire).toBe(true);
    // Mutual exclusivity: linked chest relic is automatically forfeited!
    const relicAfterSapphire = eng.getState().rewards.find((r) => r.id === chestRelicReward.id)!;
    expect(relicAfterSapphire.claimed).toBe(true);
    expect(eng.getState().relics.length).toBe(relicsBeforeChest);
    eng.dispatch({ type: 'PROCEED_FROM_REWARDS' });

    // 2c. Burning Elite combat grants flame buff to enemy and drops Emerald Key on victory
    const eliteSnap = eng.exportSnapshot();
    const burningNode = burningNodes[0]!;
    eliteSnap.currentNodeId = startId;
    eliteSnap.map.nodes[startId]!.nextIds = [burningNode.id];
    eliteSnap.phase = 'map';
    eng.restoreSnapshot(eliteSnap);

    expect(eng.dispatch({ type: 'TRAVEL_TO_NODE', nodeId: burningNode.id }).ok).toBe(true);
    expect(eng.getState().combat!.isBurningElite).toBe(true);
    // Burning elite gets either +MaxHP or Strength/Metallicize/Regen
    const be = eng.getState().combat!.enemies[0]!;
    const baseMax = baseCatalog.enemies[be.defId]!.maxHp;
    const hasFlameBuff =
      be.maxHp > baseMax ||
      (be.statuses.strength ?? 0) > 0 ||
      (be.statuses.artifact ?? 0) >= 2 ||
      (be.statuses.ritual ?? 0) >= 2;
    expect(hasFlameBuff).toBe(true);

    // Defeat Burning Elite and claim Emerald Key
    const winBurning = eng.exportSnapshot();
    for (const e of winBurning.combat!.enemies) e.hp = 1;
    winBurning.combat!.energy = 5;
    winBurning.combat!.hand = [{ uid: 'kill_be', defId: 'immolate_plus' }];
    eng.restoreSnapshot(winBurning);
    expect(eng.dispatch({ type: 'PLAY_CARD', cardUid: 'kill_be' }).ok).toBe(true);
    expect(eng.getState().phase).toBe('reward');
    const emeraldReward = eng.getState().rewards.find((r) => r.kind === 'emerald_key')!;
    expect(emeraldReward).toBeDefined();
    expect(eng.dispatch({ type: 'CLAIM_REWARD', rewardId: emeraldReward.id }).ok).toBe(true);
    expect(eng.getState().keys).toEqual({ ruby: true, emerald: true, sapphire: true });
    eng.dispatch({ type: 'PROCEED_FROM_REWARDS' });

    // 2d. Defeating Act 3 Boss with all 3 Keys transitions to Act 4 (46F..49F) instead of ending at Act 3!
    const act3BossSnap = eng.exportSnapshot();
    act3BossSnap.act = 3;
    act3BossSnap.floor = 45;
    beginCombat(act3BossSnap, baseCatalog, 'boss_time_eater', 'boss', []);
    act3BossSnap.combat!.enemies[0]!.hp = 5;
    act3BossSnap.combat!.energy = 5;
    act3BossSnap.combat!.hand = [{ uid: 'kill_act3', defId: 'bludgeon_plus' }];
    eng.restoreSnapshot(act3BossSnap);

    expect(eng.dispatch({ type: 'PLAY_CARD', cardUid: 'kill_act3', targetEnemyUid: eng.getState().combat!.enemies[0]!.uid }).ok).toBe(true);
    expect(eng.getState().act).toBe(4);
    expect(eng.getState().phase).toBe('map');
    expect(eng.getViewModel().maxFloorDisplay).toBe(49);

    // Traverse Act 4 linear corridor: 46F Rest -> 47F Shop -> 48F Shield & Spear -> 49F Corrupt Heart
    const f46 = eng.getViewModel().reachableNodeIds[0]!;
    expect(eng.dispatch({ type: 'TRAVEL_TO_NODE', nodeId: f46 }).ok).toBe(true);
    expect(eng.getState().phase).toBe('rest');
    expect(eng.getState().floor).toBe(46);
    eng.dispatch({ type: 'REST_HEAL' });

    const f47 = eng.getViewModel().reachableNodeIds[0]!;
    expect(eng.dispatch({ type: 'TRAVEL_TO_NODE', nodeId: f47 }).ok).toBe(true);
    expect(eng.getState().phase).toBe('shop');
    expect(eng.getState().floor).toBe(47);
    eng.dispatch({ type: 'LEAVE_ROOM' });

    const f48 = eng.getViewModel().reachableNodeIds[0]!;
    expect(eng.dispatch({ type: 'TRAVEL_TO_NODE', nodeId: f48 }).ok).toBe(true);
    expect(eng.getState().phase).toBe('combat');
    expect(eng.getState().floor).toBe(48);
    expect(eng.getState().combat!.enemies.map((e) => e.defId)).toEqual(['spire_shield', 'spire_spear']);

    // Defeat Spire Shield & Spear
    const win48 = eng.exportSnapshot();
    for (const e of win48.combat!.enemies) e.hp = 1;
    win48.combat!.energy = 5;
    win48.combat!.hand = [{ uid: 'kill_48', defId: 'immolate_plus' }];
    eng.restoreSnapshot(win48);
    eng.dispatch({ type: 'PLAY_CARD', cardUid: 'kill_48' });
    expect(eng.getState().phase).toBe('reward');
    eng.dispatch({ type: 'PROCEED_FROM_REWARDS' });

    // Enter 49F Corrupt Heart!
    const f49 = eng.getViewModel().reachableNodeIds[0]!;
    expect(eng.dispatch({ type: 'TRAVEL_TO_NODE', nodeId: f49 }).ok).toBe(true);
    expect(eng.getState().floor).toBe(49);
    const heart = eng.getState().combat!.enemies[0]!;
    expect(heart.defId).toBe('corrupt_heart');
    expect(heart.statuses.invincible).toBe(200);
    expect(heart.statuses.beat_of_death).toBe(1);

    // Verify Invincible 200 cap + Beat of Death 1 pulse!
    const heartFight = eng.exportSnapshot();
    const startHp = 70;
    heartFight.hp = startHp;
    heartFight.combat!.playerBlock = 0;
    heartFight.combat!.energy = 10;
    heartFight.combat!.playerStatuses.strength = 350; // Bludgeon+ deals ~392 raw damage!
    heartFight.combat!.hand = [
      { uid: 'hit_1', defId: 'bludgeon_plus' },
      { uid: 'hit_2', defId: 'strike' },
      { uid: 'def_1', defId: 'impervious_plus' },
    ];
    eng.restoreSnapshot(heartFight);

    const heartInitialHp = eng.getState().combat!.enemies[0]!.hp;
    const heartUid = eng.getState().combat!.enemies[0]!.uid;
    eng.dispatch({ type: 'PLAY_CARD', cardUid: 'hit_1', targetEnemyUid: heartUid });

    // Clamped at exactly 200 HP loss on Turn 1! And Beat of Death pulsed 1 damage to player!
    expect(eng.getState().combat!.enemies[0]!.hp).toBe(heartInitialHp - 200);
    expect(eng.getState().combat!.enemies[0]!.statuses.invincible).toBe(0);
    expect(eng.getState().hp).toBe(startHp - 1);

    // Second attack in the SAME turn deals 0 HP loss because Invincible remaining shield is 0!
    eng.dispatch({ type: 'PLAY_CARD', cardUid: 'hit_2', targetEnemyUid: heartUid });
    expect(eng.getState().combat!.enemies[0]!.hp).toBe(heartInitialHp - 200);
    expect(eng.getState().hp).toBe(startHp - 2);

    // Gain block and end turn -> Turn 2 resets Corrupt Heart's Invincible cap back to 200!
    eng.dispatch({ type: 'PLAY_CARD', cardUid: 'def_1' });
    eng.dispatch({ type: 'END_TURN' });
    expect(eng.getState().combat!.enemies[0]!.statuses.invincible).toBe(200);

    // Finish off Corrupt Heart across turns (respecting 200 cap) -> True Ending Victory!
    const finishHeart = eng.exportSnapshot();
    finishHeart.combat!.enemies[0]!.hp = 150;
    finishHeart.combat!.energy = 5;
    finishHeart.combat!.playerStatuses.strength = 200;
    finishHeart.combat!.hand = [{ uid: 'final_blow', defId: 'bludgeon_plus' }];
    eng.restoreSnapshot(finishHeart);

    expect(eng.dispatch({ type: 'PLAY_CARD', cardUid: 'final_blow', targetEnemyUid: heartUid }).ok).toBe(true);
    expect(eng.getState().phase).toBe('victory');
    expect(eng.getState().stats.trueEndingCleared).toBe(true);
  });

  it('3. Ascension 20 Modifiers: reduced Max HP, 90% start HP, 2 potion slots, unpurgeable ascenders_bane, and A19+ Corrupt Heart scaling', () => {
    const engA0 = new GameEngine(baseCatalog, 'ASC-CHECK', 'ironclad', 0);
    const engA20 = new GameEngine(baseCatalog, 'ASC-CHECK', 'ironclad', 20);

    // A14 reduces Ironclad Max HP (80 -> 76), A6 starts at 90% HP (68), A11 limits potion slots to 2
    expect(engA20.getState().maxHp).toBeLessThan(engA0.getState().maxHp);
    expect(engA20.getState().hp).toBeLessThan(engA20.getState().maxHp);
    expect(engA20.getState().maxPotionSlots).toBe(2);
    expect(engA20.getState().potions).toHaveLength(2);

    // A10 injects Ascender's Bane ('进阶之灾') with cannotPurge: true
    const bane = engA20.getState().masterDeck.find((c) => c.defId === 'ascenders_bane');
    expect(bane).toBeDefined();
    const baneVm = engA20.getViewModel().masterDeck.find((c) => c.uid === bane!.uid)!;
    expect(baneVm.cannotPurge).toBe(true);

    // Attempting to purge Ascender's Bane in a Shop is rejected!
    const shopSnap = engA20.exportSnapshot();
    shopSnap.gold = 500;
    shopSnap.phase = 'shop';
    shopSnap.shop = {
      cards: [],
      relics: [],
      potions: [],
      purgePrice: 83,
      purgeUsed: false,
    };
    shopSnap.shopPendingPurge = true;
    engA20.restoreSnapshot(shopSnap);

    const purgeRes = engA20.dispatch({ type: 'SHOP_PURGE_CARD', deckCardUid: bane!.uid });
    expect(purgeRes.ok).toBe(false);
    expect(engA20.getState().masterDeck.some((c) => c.uid === bane!.uid)).toBe(true);

    // A19+ Corrupt Heart spawns with tighter Invincible cap (180) and stronger Beat of Death (2)
    const heartA20 = engA20.exportSnapshot();
    beginCombat(heartA20, baseCatalog, 'boss_corrupt_heart', 'boss', []);
    expect(heartA20.combat!.enemies[0]!.statuses.invincible).toBe(180);
    expect(heartA20.combat!.enemies[0]!.statuses.beat_of_death).toBe(2);
  });

  it('4. M8 Pluggable Theme Pack: Aetherfall skin passes full schema validation and hot-swaps mid-combat with zero state mutation', () => {
    const aetherCatalog = applyThemePack(baseCatalog, 'aetherfall');
    expect(validateContentCatalog(aetherCatalog)).toEqual([]);

    const eng = new GameEngine(baseCatalog, 'THEME-SWAP-2026', 'ironclad', 0);
    const snap = eng.exportSnapshot();
    beginCombat(snap, baseCatalog, 'enc_small_slimes', 'monster', []);
    eng.restoreSnapshot(snap);

    const beforeStateJson = JSON.stringify(eng.getState());
    expect(eng.getViewModel().characterName).toBe('铁甲战士');
    expect(eng.getViewModel().combat!.enemies[0]!.name).toBe('中型酸液史莱姆');
    expect(eng.getViewModel().actTitle).toBe(THEME_PACKS.classic.actTitles[1]);

    // Hot-swap to Aetherfall original dark-fantasy world mid-combat
    eng.setThemeCatalog(aetherCatalog, THEME_PACKS.aetherfall.actTitles);
    expect(eng.getViewModel().characterName).toBe('烬誓重卫');
    expect(eng.getViewModel().combat!.enemies[0]!.name).toBe('中型蚀液怪');
    expect(eng.getViewModel().actTitle).toBe(THEME_PACKS.aetherfall.actTitles[1]);

    // Underlying RunState & RNG streams were NOT mutated at all!
    expect(JSON.stringify(eng.getState())).toBe(beforeStateJson);
  });
});
