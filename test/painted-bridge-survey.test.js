import test from 'node:test';
import assert from 'node:assert/strict';
import { beginBridgeSurvey, chooseBridgeRoute, createInitialState, craftItem, loadState,
  performBattleAction, returnBridgeSurvey, saveState, startBridgeSentinel } from '../src/voxel-rpg-painted/state.js';

function start(state, route, depth) {
  assert.equal(beginBridgeSurvey(state).ok, true);
  assert.equal(chooseBridgeRoute(state, route).ok, true);
  if (depth) assert.equal(startBridgeSentinel(state, depth).ok, true);
}

function duel(state, max = 9) {
  for (let n = 0; n < max && state.battle.outcome === 'ongoing'; n++) {
    const skill = state.battle.telegraph.id === 'heavy_smash' ? 'guard'
      : state.hero.mp >= 30 ? 'dragon_slash' : 'slash';
    assert.equal(performBattleAction(state, skill).ok, true);
  }
  assert.equal(state.battle.outcome, 'victory');
}

test('survey opens without GPS; peaceful return banks ore once and enables smithing', () => {
  const state = createInitialState();
  start(state, 'quarry');
  assert.equal(chooseBridgeRoute(state, 'quarry').ok, false);
  assert.equal(state.materials.iron_ore, 2);
  assert.equal(craftItem(state, 'iron_blade').ok, false);
  const returned = returnBridgeSurvey(state);
  assert.deepEqual(returned.gained, { iron_ore: 1, wild_herb: 1 });
  assert.equal(returnBridgeSurvey(state).ok, false);
  assert.equal(craftItem(state, 'iron_blade').ok, true);
  assert.equal(state.walkedKm, 0);
  assert.deepEqual(state.discoveredLandmarkIds, ['bridge_overlook']);
  assert.deepEqual(state.claimedLandmarkIds, []);
});

test('guard creates a safe punish window; winning alone does not bank loot or unlock the deep route', () => {
  const state = createInitialState();
  start(state, 'quarry', 'outer');
  const before = state.hero.hp;
  performBattleAction(state, 'guard');
  assert.ok(before - state.hero.hp < 30);
  assert.equal(state.battle.telegraph.id, 'stagger');
  assert.equal(performBattleAction(state, 'dragon_slash').enemyDamage, 0);
  duel(state);
  assert.equal(state.materials.rune_shard, 0);
  assert.equal(state.bridgeBest, 0);
  returnBridgeSurvey(state);
  assert.equal(state.bridgeBest, 2);
  assert.equal(state.materials.rune_shard, 2);
  state.scene = 'overlook';
  start(state, 'ledge');
  assert.equal(startBridgeSentinel(state, 'deep').ok, false);
  assert.equal(craftItem(state, 'iron_blade').ok, true);
  assert.equal(startBridgeSentinel(state, 'deep').ok, true);
  assert.equal(state.battle.telegraph.id, 'sweep');
  duel(state);
  assert.equal(state.materials.ruin_core, 0);
  returnBridgeSurvey(state);
  assert.equal(state.bridgeBest, 3);
  assert.equal(state.materials.ruin_core, 1);
  assert.deepEqual(state.claimedLandmarkIds, []);
});

test('defeat drops only fresh cargo; safe retreat keeps gathered cargo', () => {
  const state = createInitialState();
  start(state, 'quarry', 'outer');
  state.hero.hp = 1;
  assert.equal(performBattleAction(state, 'slash').outcome, 'defeat');
  assert.equal(state.materials.iron_ore, 2);
  assert.equal(state.bridgeSurvey, null);
  state.scene = 'overlook';
  start(state, 'quarry', 'outer');
  assert.equal(performBattleAction(state, 'retreat').outcome, 'retreated');
  assert.equal(state.materials.iron_ore, 3);
  assert.equal(state.bridgeBest, 1);
});

test('the save migration keeps banked bridge progress but not unreturned expedition cargo', () => {
  const state = createInitialState();
  start(state, 'quarry');
  returnBridgeSurvey(state);
  state.scene = 'overlook';
  start(state, 'ledge');
  let payload;
  const storage = { setItem: (_k, value) => { payload = value; }, getItem: () => payload };
  assert.equal(saveState(state, storage).ok, true);
  const loaded = loadState(storage).state;
  assert.equal(loaded.bridgeBest, 1);
  assert.equal(loaded.bridgeSurvey, null);
  assert.equal(loaded.materials.iron_ore, 3);
  assert.equal(loaded.materials.rune_shard, 0);
});

test('painted experiment uses a separate save key', async () => {
  const painted = await import('../src/voxel-rpg-painted/state.js');
  const base = await import('../src/voxel-rpg/state.js');
  assert.equal(painted.SAVE_STORAGE_KEY, 'crownless.painted.save.v1');
  assert.notEqual(painted.SAVE_STORAGE_KEY, base.SAVE_STORAGE_KEY);
});
