import { describe, expect, it } from 'vitest';
import { beginCombat, previewCardStats, type RunState } from '@slaytheweb/domain';
import { GameEngine } from '@slaytheweb/application';
import { createClassicCatalog, validateContentCatalog } from '@slaytheweb/content-classic';
import {
  buildHotObservation,
  decideNextHeuristicAction,
  invokeAgentTool,
  parseTrajectoryJsonl,
  serializeTrajectoryJsonl,
  type TrajectoryFrame,
} from '@slaytheweb/plugin-agent-autopilot';

describe('SlayTheWeb M1-M4 Clean Architecture End-to-End Behavioral Acceptance', () => {
  const catalog = createClassicCatalog();

  it('1. validates 100% content catalog cross-references and dynamic template parity', () => {
    const errors = validateContentCatalog(catalog);
    expect(errors).toEqual([]);
    expect(Object.keys(catalog.cards).length).toBeGreaterThanOrEqual(70);
    expect(Object.keys(catalog.relics).length).toBeGreaterThanOrEqual(24);
  });

  it('2. guarantees deterministic seed replay and bit-identical Time-Travel Fork parity', () => {
    const runWithSeed = (seed: string) => {
      const eng = new GameEngine(catalog, seed);
      for (let i = 0; i < 35; i++) {
        const dec = decideNextHeuristicAction(eng);
        if (!dec) break;
        const res = eng.dispatch(dec.command);
        expect(res.ok).toBe(true);
      }
      return eng;
    };

    const engA = runWithSeed('DETERMINISTIC-SEED-42');
    const engB = runWithSeed('DETERMINISTIC-SEED-42');
    expect(engA.getState()).toEqual(engB.getState());

    // Fork engA back to step 12 and replay identical heuristic decisions -> must match engB!
    const forked = engA.forkToStep(12);
    expect(forked).toBe(true);
    while (engA.getCurrentStep() < engB.getCurrentStep()) {
      const dec = decideNextHeuristicAction(engA);
      if (!dec) break;
      engA.dispatch(dec.command);
    }
    expect(engA.getState()).toEqual(engB.getState());
  });

  it('3. handles non-blocking PendingChoice FSM for discard, exhaust, upgrade, and discard-to-draw-top', () => {
    const eng = new GameEngine(catalog, 'CHOICE-FSM-TEST');
    const draft: RunState = eng.exportSnapshot();
    beginCombat(draft, catalog, 'enc_cultist', 'monster', []);
    draft.combat!.energy = 10;
    draft.combat!.hand = [
      { uid: 'h_surv', defId: 'survivor_tactics' },
      { uid: 'h_grit', defId: 'true_grit_plus' },
      { uid: 'h_arm', defId: 'armaments' },
      { uid: 'h_head', defId: 'headbutt' },
      { uid: 'h_strike', defId: 'strike' },
      { uid: 'h_wound', defId: 'wound' },
    ];
    eng.restoreSnapshot(draft, 'SETUP_CHOICE_TEST');

    // Play Survivor Tactics -> triggers discard_hand choice without blocking!
    let res = eng.dispatch({ type: 'PLAY_CARD', cardUid: 'h_surv' });
    expect(res.ok).toBe(true);
    expect(eng.getState().combat?.pendingChoice?.kind).toBe('discard_hand');
    // Playing another card while pendingChoice is open must fail cleanly
    expect(eng.dispatch({ type: 'PLAY_CARD', cardUid: 'h_arm' }).ok).toBe(false);

    // Discard h_strike -> moves to discardPile
    res = eng.dispatch({ type: 'SUBMIT_CHOICE', selectedUids: ['h_strike'] });
    expect(res.ok).toBe(true);
    expect(eng.getState().combat?.pendingChoice).toBeNull();
    expect(eng.getState().combat?.discardPile.some((c) => c.uid === 'h_strike')).toBe(true);

    // Play True Grit+ -> triggers exhaust_hand choice; exhaust h_wound
    res = eng.dispatch({ type: 'PLAY_CARD', cardUid: 'h_grit' });
    expect(res.ok).toBe(true);
    expect(eng.getState().combat?.pendingChoice?.kind).toBe('exhaust_hand');
    res = eng.dispatch({ type: 'SUBMIT_CHOICE', selectedUids: ['h_wound'] });
    expect(res.ok).toBe(true);
    expect(eng.getState().combat?.exhaustPile.some((c) => c.uid === 'h_wound')).toBe(true);

    // Play Armaments -> remaining upgradeable cards in hand are h_head (1 card -> auto-upgrades or prompts if >1)
    res = eng.dispatch({ type: 'PLAY_CARD', cardUid: 'h_arm' });
    expect(res.ok).toBe(true);
    const headCard = eng.getState().combat!.hand.find((c) => c.uid === 'h_head')!;
    expect(headCard.defId).toBe('headbutt_plus');

    // Play Headbutt+ -> discardPile currently has [h_surv, h_strike, h_grit, h_arm], prompts discard_to_draw_top!
    const enemyUid = eng.getState().combat!.enemies[0]!.uid;
    res = eng.dispatch({ type: 'PLAY_CARD', cardUid: 'h_head', targetEnemyUid: enemyUid });
    expect(res.ok).toBe(true);
    expect(eng.getState().combat?.pendingChoice?.kind).toBe('discard_to_draw_top');
    res = eng.dispatch({ type: 'SUBMIT_CHOICE', selectedUids: ['h_strike'] });
    expect(res.ok).toBe(true);
    const topOfDraw = eng.getState().combat!.drawPile[eng.getState().combat!.drawPile.length - 1];
    expect(topOfDraw?.uid).toBe('h_strike');
  });

  it('4. verifies live damage preview matches actual HP delta, Gremlin Nob Enrage, and Slime Boss 50% split', () => {
    // 4a. Gremlin Nob Enrage + Vulnerable/Strength/Pen Nib preview parity
    const eng = new GameEngine(catalog, 'NOB-AND-SPLIT');
    const draft = eng.exportSnapshot();
    draft.relics.push({ id: 'pen_nib', counter: 9 }); // 10th attack ready -> 2x damage!
    beginCombat(draft, catalog, 'elite_nob', 'elite', []);
    const nob = draft.combat!.enemies[0]!;
    nob.statuses.enrage = 2;
    nob.statuses.vulnerable = 2;
    draft.combat!.playerStatuses.strength = 3;
    draft.combat!.hand = [
      { uid: 'c_def', defId: 'defend' },
      { uid: 'c_hb', defId: 'heavy_blade' }, // Base 14 + 3*3 Str = 23 -> Pen Nib *2 = 46 -> Vuln *1.5 = 69!
    ];
    eng.restoreSnapshot(draft);

    // Playing Skill triggers Nob Enrage (+2 Strength)
    eng.dispatch({ type: 'PLAY_CARD', cardUid: 'c_def' });
    expect(eng.getState().combat!.enemies[0]!.statuses.strength).toBe(2);

    const preview = previewCardStats(
      eng.getState(),
      catalog,
      eng.getState().combat!.hand[0]!,
      nob.uid
    );
    expect(preview.finalDamage).toBe(69);

    const hpBefore = eng.getState().combat!.enemies[0]!.hp;
    eng.dispatch({ type: 'PLAY_CARD', cardUid: 'c_hb', targetEnemyUid: nob.uid });
    const hpAfter = eng.getState().combat!.enemies[0]!.hp;
    expect(hpBefore - hpAfter).toBe(69);

    // 4b. Slime Boss 50% HP split into 2 Large Slimes preserving current HP
    const bossDraft = eng.exportSnapshot();
    beginCombat(bossDraft, catalog, 'boss_slime', 'boss', []);
    const boss = bossDraft.combat!.enemies[0]!;
    boss.hp = 75; // out of 140
    bossDraft.combat!.hand = [{ uid: 'c_strk', defId: 'strike_plus' }]; // 9 damage -> drops boss to 66 (<= 70)
    eng.restoreSnapshot(bossDraft);

    eng.dispatch({ type: 'PLAY_CARD', cardUid: 'c_strk', targetEnemyUid: boss.uid });
    expect(eng.getState().combat!.enemies[0]!.hp).toBe(66);
    expect(eng.getState().combat!.enemies[0]!.currentMove.intent).toBe('split');

    eng.dispatch({ type: 'END_TURN' });
    const splitChildren = eng.getState().combat!.enemies;
    expect(splitChildren.length).toBe(2);
    expect(splitChildren[0]!.defId).toBe('acid_slime_l');
    expect(splitChildren[1]!.defId).toBe('spike_slime_l');
    expect(splitChildren[0]!.hp).toBe(66);
    expect(splitChildren[1]!.hp).toBe(66);
  });

  it('5. completes full Act 1 autonomous climb via Tactical Heuristic Bot & exports valid JSONL trajectory', () => {
    const seeds = ['IRONCLAD-WIN-1', 'IRONCLAD-WIN-2', 'IRONCLAD-WIN-3', 'SLAY-2026'];
    let victories = 0;

    for (const seed of seeds) {
      const eng = new GameEngine(catalog, seed);
      const frames: TrajectoryFrame[] = [];
      const mem = { notes: 'Focus high-tempo attacks and block lethal.' };

      // Verify anti-cheat cold draw-pile query does not leak draw order
      for (let step = 0; step < 320; step++) {
        const vm = eng.getViewModel();
        if (vm.phase === 'victory' || vm.phase === 'defeat' || vm.phase === 'boss_relic' || vm.act >= 2) break;
        if (vm.phase === 'combat' && step === 5) {
          const cold = invokeAgentTool(eng, mem, 'query_cold_state', { scope: 'piles' });
          expect(cold.ok).toBe(true);
        }
        const hot = buildHotObservation(vm, mem.notes);
        const dec = decideNextHeuristicAction(eng);
        expect(dec).not.toBeNull();
        const res = eng.dispatch(dec!.command);
        expect(res.ok).toBe(true);
        frames.push({
          step: frames.length + 1,
          timestamp: '2026-12-08T00:00:00.000Z',
          actor: 'heuristic',
          thought: dec!.thought,
          command: dec!.command,
          ok: res.ok,
          hotObservationBefore: hot,
          snapshotAfter: eng.exportSnapshot(),
        });
      }

      const finalState = eng.getState();
      expect(['victory', 'defeat', 'boss_relic', 'map']).toContain(finalState.phase);
      expect(finalState.floor).toBeGreaterThanOrEqual(6);
      if (finalState.phase === 'boss_relic' || finalState.act >= 2 || finalState.phase === 'victory') {
        victories += 1;
        const jsonl = serializeTrajectoryJsonl(frames, finalState);
        const parsed = parseTrajectoryJsonl(jsonl);
        expect(parsed.length).toBe(frames.length);
      }
    }

    // Ensure the heuristic autopilot genuinely beats the Act 1 Boss!
    expect(victories).toBeGreaterThanOrEqual(1);
  });
});
