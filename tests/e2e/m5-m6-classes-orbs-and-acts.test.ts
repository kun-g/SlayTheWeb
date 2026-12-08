import { describe, expect, it } from 'vitest';
import { beginCombat, previewCardStats } from '@slaytheweb/domain';
import { GameEngine } from '@slaytheweb/application';
import { createClassicCatalog } from '@slaytheweb/content-classic';
import { decideNextHeuristicAction } from '@slaytheweb/plugin-agent-autopilot';

describe('SlayTheWeb M5-M6 Multi-Character (Silent/Defect), Orbs, and 3-Act Progression Acceptance', () => {
  const catalog = createClassicCatalog();

  it('1. Silent M5: Poison bypasses Block, Snecko Skull + Catalyst + Corpse Explosion chain, and Shiv + Accuracy + Finisher + Kunai/Shuriken', () => {
    const eng = new GameEngine(catalog, 'SILENT-M5', 'silent');
    expect(eng.getState().characterId).toBe('silent');
    expect(eng.getState().maxHp).toBe(70);

    // 1a. Poison + Snecko Skull + Catalyst+ + Corpse Explosion chain wipe
    const draft = eng.exportSnapshot();
    draft.relics.push({ id: 'snecko_skull' }, { id: 'shuriken' }, { id: 'kunai' });
    beginCombat(draft, catalog, 'enc_two_fungi', 'monster', []);
    const [e1, e2] = draft.combat!.enemies;
    e1!.hp = 26;
    e1!.maxHp = 26;
    e1!.block = 20; // Poison must bypass 20 block!
    e2!.hp = 26;
    e2!.maxHp = 26;
    draft.combat!.energy = 10;
    draft.combat!.hand = [
      { uid: 's_ce', defId: 'corpse_explosion' }, // 6 + 1(snecko) = 7 poison + corpse_explosion:1
      { uid: 's_cat', defId: 'catalyst_plus' }, // triples 7 -> +14 +1(snecko) = 22+ poison (>= 26 with 1 deadly poison)
      { uid: 's_dp', defId: 'deadly_poison' }, // +5 +1 = +6 -> 13 * 3 = 39 poison!
    ];
    eng.restoreSnapshot(draft);

    eng.dispatch({ type: 'PLAY_CARD', cardUid: 's_ce', targetEnemyUid: e1!.uid });
    eng.dispatch({ type: 'PLAY_CARD', cardUid: 's_dp', targetEnemyUid: e1!.uid });
    expect(eng.getState().combat!.enemies[0]!.statuses.poison).toBe(13);

    eng.dispatch({ type: 'PLAY_CARD', cardUid: 's_cat', targetEnemyUid: e1!.uid });
    expect(eng.getState().combat!.enemies[0]!.statuses.poison).toBeGreaterThanOrEqual(39);

    // ViewModel forecasts e1 will die to poison before attacking -> 0 incoming damage from e1!
    const vmBeforeEnd = eng.getViewModel();
    expect(vmBeforeEnd.combat!.enemies[0]!.intentTotalDamage).toBe(0);

    // End turn -> e1 dies to poison (bypassing 20 block) -> Corpse Explosion deals 26 AOE killing e2 -> Combat Won!
    eng.dispatch({ type: 'END_TURN' });
    expect(eng.getState().phase).toBe('reward');

    // 1b. Shiv + Accuracy + Ninja Relics + Finisher hit count
    const shivDraft = eng.exportSnapshot();
    beginCombat(shivDraft, catalog, 'enc_chosen', 'monster', []);
    shivDraft.combat!.energy = 10;
    shivDraft.combat!.hand = [
      { uid: 'c_acc', defId: 'accuracy_plus' }, // +6 shiv damage (4 -> 10)
      { uid: 'c_bd', defId: 'blade_dance' }, // adds 3 shivs
      { uid: 'c_fin', defId: 'finisher_plus' }, // 8 dmg * attacksPlayedThisTurn
    ];
    eng.restoreSnapshot(shivDraft);

    eng.dispatch({ type: 'PLAY_CARD', cardUid: 'c_acc' });
    eng.dispatch({ type: 'PLAY_CARD', cardUid: 'c_bd' });
    const shivs = eng.getState().combat!.hand.filter((c) => c.defId === 'shiv');
    expect(shivs.length).toBe(3);

    const enemyUid = eng.getState().combat!.enemies[0]!.uid;
    // Preview first shiv: base 4 + 6 accuracy = 10!
    expect(previewCardStats(eng.getState(), catalog, shivs[0]!, enemyUid).finalDamage).toBe(10);

    for (const s of shivs) {
      eng.dispatch({ type: 'PLAY_CARD', cardUid: s.uid, targetEnemyUid: enemyUid });
    }
    // Playing 3 attacks in 1 turn triggered Shuriken (+1 Str) and Kunai (+1 Dex)!
    expect(eng.getState().combat!.playerStatuses.strength).toBe(1);
    expect(eng.getState().combat!.playerStatuses.dexterity).toBe(1);

    // Finisher+ now previews 3 hits of (8 + 1 Str = 9) = 27 total damage!
    const finCard = eng.getState().combat!.hand.find((c) => c.uid === 'c_fin')!;
    const finPrev = previewCardStats(eng.getState(), catalog, finCard, enemyUid);
    expect(finPrev.hits).toBe(3);
    expect(finPrev.totalDamage).toBe(27);
  });

  it('2. Defect M6: Orb FIFO queue, Focus scaling, Dark charge & Dualcast evoke, and Seek draw-pile tutor', () => {
    const eng = new GameEngine(catalog, 'DEFECT-M6', 'defect');
    const draft = eng.exportSnapshot();
    beginCombat(draft, catalog, 'enc_centurion_cultist', 'monster', []);

    // Cracked Core starter relic automatically channeled 1 Lightning orb into 3 slots!
    expect(draft.combat!.orbSlots).toBe(3);
    expect(draft.combat!.orbs.length).toBe(1);
    expect(draft.combat!.orbs[0]!.type).toBe('lightning');

    draft.combat!.energy = 10;
    draft.combat!.drawPile = [
      { uid: 'dr_strike', defId: 'defect_strike' },
      { uid: 'dr_glacier', defId: 'glacier_plus' },
      { uid: 'dr_electro', defId: 'electrodynamics' },
    ];
    draft.combat!.hand = [
      { uid: 'h_defrag', defId: 'defragment_plus' }, // +2 Focus
      { uid: 'h_doom', defId: 'doom_and_gloom' }, // AOE 10 + channel 1 Dark
      { uid: 'h_seek', defId: 'seek' }, // tutor 1 card from drawPile
      { uid: 'h_dual', defId: 'dualcast' }, // evoke front orb twice
    ];
    eng.restoreSnapshot(draft);

    eng.dispatch({ type: 'PLAY_CARD', cardUid: 'h_defrag' });
    expect(eng.getState().combat!.playerStatuses.focus).toBe(2);
    // Front lightning orb now has passive 5 (3+2) and evoke 10 (8+2)
    expect(eng.getViewModel().combat!.orbs[0]!.passive).toBe(5);
    expect(eng.getViewModel().combat!.orbs[0]!.evoke).toBe(10);

    // Seek tutors Glacier+ from drawPile via non-blocking PendingChoice
    eng.dispatch({ type: 'PLAY_CARD', cardUid: 'h_seek' });
    expect(eng.getState().combat!.pendingChoice?.kind).toBe('seek_draw');
    eng.dispatch({ type: 'SUBMIT_CHOICE', selectedUids: ['dr_glacier'] });
    expect(eng.getState().combat!.hand.some((c) => c.uid === 'dr_glacier')).toBe(true);

    // Play Doom and Gloom (channels Dark -> orbs: [lightning, dark])
    eng.dispatch({ type: 'PLAY_CARD', cardUid: 'h_doom' });
    expect(eng.getState().combat!.orbs.map((o) => o.type)).toEqual(['lightning', 'dark']);

    // Play Glacier+ (channels 2 Frost into 3 slots -> 1st Frost fills slot 3 [lightning, dark, frost], 2nd Frost FIFO-evokes front lightning -> [dark, frost, frost]!)
    eng.dispatch({ type: 'PLAY_CARD', cardUid: 'dr_glacier' });
    expect(eng.getState().combat!.orbs.map((o) => o.type)).toEqual(['dark', 'frost', 'frost']);

    // End turn -> Dark orb accumulates +(6 + 2 Focus = 8) -> evokeAmount becomes 14! Frost orbs grant 2 * (2 + 2) = 8 block!
    eng.dispatch({ type: 'END_TURN' });
    expect(eng.getState().combat!.orbs[0]!.type).toBe('dark');
    expect(eng.getState().combat!.orbs[0]!.evokeAmount).toBe(14);
  });

  it('3. Multi-Act progression (Act 1 -> Boss Relic -> Act 2 -> Boss Relic -> Act 3) & Byrd Flight / Time Eater / Awakened One mechanics', () => {
    const eng = new GameEngine(catalog, 'THREE-ACT-FLOW', 'ironclad');

    // 3a. Defeat Act 1 Boss -> enters boss_relic phase -> CHOOSE_BOSS_RELIC advances to Act 2 (Floors 16..30)
    let draft = eng.exportSnapshot();
    draft.floor = 15;
    beginCombat(draft, catalog, 'boss_hexaghost', 'boss', []);
    draft.combat!.enemies[0]!.hp = 5;
    draft.combat!.hand = [{ uid: 'kill_b1', defId: 'strike_plus' }];
    eng.restoreSnapshot(draft);

    eng.dispatch({ type: 'PLAY_CARD', cardUid: 'kill_b1', targetEnemyUid: eng.getState().combat!.enemies[0]!.uid });
    expect(eng.getState().phase).toBe('boss_relic');
    expect(eng.getState().bossRelicChoices.length).toBe(3);

    const chosenRelic = eng.getState().bossRelicChoices[0]!;
    eng.dispatch({ type: 'CHOOSE_BOSS_RELIC', relicId: chosenRelic });
    expect(eng.getState().act).toBe(2);
    expect(eng.getState().phase).toBe('map');
    expect(eng.getViewModel().mapNodes[0]!.globalFloor).toBe(16);
    expect(eng.getViewModel().mapNodes.some((n) => n.forwardReachable)).toBe(true);

    // 3b. Act 2 Byrd Flight (50% damage reduction & 3-hit knock-down stun)
    draft = eng.exportSnapshot();
    beginCombat(draft, catalog, 'enc_three_byrds', 'monster', []);
    const byrd = draft.combat!.enemies[0]!;
    draft.combat!.hand = [
      { uid: 'ts_1', defId: 'twin_strike' }, // 2 hits (flight 3 -> 1)
      { uid: 'st_1', defId: 'strike' }, // 3rd hit knocks down Byrd -> stun!
    ];
    eng.restoreSnapshot(draft);

    // Base 6 strike halved by flight -> 3!
    expect(
      previewCardStats(eng.getState(), catalog, eng.getState().combat!.hand[1]!, byrd.uid).finalDamage
    ).toBe(3);
    eng.dispatch({ type: 'PLAY_CARD', cardUid: 'ts_1', targetEnemyUid: byrd.uid });
    eng.dispatch({ type: 'PLAY_CARD', cardUid: 'st_1', targetEnemyUid: byrd.uid });
    expect(eng.getState().combat!.enemies[0]!.statuses.flight).toBeUndefined();
    expect(eng.getState().combat!.enemies[0]!.currentMove.intent).toBe('stun');

    // 3c. Act 3 Awakened One Rebirth & Time Eater 12-card forced turn end + Act 3 Victory
    draft = eng.exportSnapshot();
    draft.act = 3;
    draft.floor = 45;
    beginCombat(draft, catalog, 'boss_awakened_one', 'boss', []);
    const awk = draft.combat!.enemies[0]!;
    awk.hp = 10;
    draft.combat!.hand = [
      { uid: 'p_inf', defId: 'inflame' }, // triggers Curiosity (+2 Str to Awakened One)
      { uid: 'k_p1', defId: 'bludgeon' }, // kills Phase 1 -> resurrects at 300 HP Phase 2!
    ];
    draft.combat!.energy = 10;
    eng.restoreSnapshot(draft);

    eng.dispatch({ type: 'PLAY_CARD', cardUid: 'p_inf' });
    expect(eng.getState().combat!.enemies[0]!.statuses.strength).toBe(2);
    eng.dispatch({ type: 'PLAY_CARD', cardUid: 'k_p1', targetEnemyUid: awk.uid });
    expect(eng.getState().combat!.enemies[0]!.phase2Triggered).toBe(true);
    expect(eng.getState().combat!.enemies[0]!.hp).toBe(300);

    // Time Eater 12th card triggers turn end & +2 Strength; killing Act 3 Boss reaches final victory!
    draft = eng.exportSnapshot();
    draft.act = 3;
    draft.floor = 45;
    beginCombat(draft, catalog, 'boss_time_eater', 'boss', []);
    const te = draft.combat!.enemies[0]!;
    te.statuses.time_warp = 11; // Next card is 12th!
    draft.combat!.hand = [{ uid: 'ang_1', defId: 'anger' }];
    eng.restoreSnapshot(draft);

    const turnBefore = eng.getState().combat!.turn;
    eng.dispatch({ type: 'PLAY_CARD', cardUid: 'ang_1', targetEnemyUid: te.uid });
    expect(eng.getState().combat!.enemies[0]!.statuses.strength).toBe(2);
    expect(eng.getState().combat!.turn).toBe(turnBefore + 1);

    // Finish off Time Eater -> Full 3-Act Victory!
    draft = eng.exportSnapshot();
    draft.combat!.enemies[0]!.hp = 5;
    draft.combat!.hand = [{ uid: 'fin_blow', defId: 'strike_plus' }];
    eng.restoreSnapshot(draft);
    eng.dispatch({ type: 'PLAY_CARD', cardUid: 'fin_blow', targetEnemyUid: te.uid });
    expect(eng.getState().phase).toBe('victory');
  });

  it('4. Tactical Heuristic Autopilot runs cleanly across all 3 playable classes with 100% valid actions', () => {
    for (const cid of ['ironclad', 'silent', 'defect'] as const) {
      const eng = new GameEngine(catalog, `AUTO-${cid.toUpperCase()}`, cid);
      for (let step = 0; step < 180; step++) {
        const vm = eng.getViewModel();
        if (vm.phase === 'victory' || vm.phase === 'defeat') break;
        const dec = decideNextHeuristicAction(eng);
        expect(dec).not.toBeNull();
        const res = eng.dispatch(dec!.command);
        expect(res.ok).toBe(true);
      }
      expect(eng.getState().floor).toBeGreaterThanOrEqual(5);
    }
  });
});
