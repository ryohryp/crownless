import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GEAR_CATALOG,
  SAVE_STORAGE_KEY,
  advanceRealWorldWalk,
  craftItem,
  createEphemeralGeoSession,
  createInitialState,
  equipGear,
  gatherAtOverlook,
  getActiveBlessings,
  getHeroStats,
  loadState,
  performBattleAction,
  saveState,
  startGuardianBattle,
} from '../src/voxel-rpg/state.js';

test('initial state starts poorly equipped with only bridge_overlook discovered and 0 claimed', () => {
  const state = createInitialState();
  assert.equal(state.hero.level, 1);
  assert.equal(state.hero.equippedWeaponId, 'rusty_shortsword');
  assert.deepEqual(state.craftedGear, ['rusty_shortsword']);
  assert.deepEqual(state.discoveredLandmarkIds, ['bridge_overlook']);
  assert.deepEqual(state.claimedLandmarkIds, []);
  assert.equal(getActiveBlessings(state).length, 0);
});

test('gatherAtOverlook only grants materials and XP, never finished equippable gear', () => {
  const state = createInitialState();
  const beforeGear = [...state.craftedGear];
  const res = gatherAtOverlook(state);
  assert.ok(res.gained.iron_ore >= 2);
  assert.ok(state.hero.xp > 0);
  assert.deepEqual(state.craftedGear, beforeGear);
});

test('advanceRealWorldWalk discovers ruin_sanctum at 1.2km without granting ownership or blessing', () => {
  const state = createInitialState();
  advanceRealWorldWalk(state, 0.6);
  assert.equal(state.discoveredLandmarkIds.includes('ruin_sanctum'), false);

  const res = advanceRealWorldWalk(state, 0.6);
  assert.equal(res.newlyDiscovered.length, 1);
  assert.equal(res.newlyDiscovered[0].id, 'ruin_sanctum');
  assert.equal(state.discoveredLandmarkIds.includes('ruin_sanctum'), true);
  // Discovery alone never grants ownership or passive blessing
  assert.deepEqual(state.claimedLandmarkIds, []);
  assert.equal(getActiveBlessings(state).length, 0);
  assert.ok(state.materials.rune_shard >= 2);
});

test('craftItem creates equippable gear at the forge and increases hero stats or walk efficiency', () => {
  const state = createInitialState();
  const baseStats = getHeroStats(state);

  // Gather enough to craft iron_blade (3 iron_ore, 1 wild_herb) and wayfinder_lantern (2 iron_ore, 2 rune_shard)
  gatherAtOverlook(state);
  gatherAtOverlook(state);
  gatherAtOverlook(state);

  const bladeRes = craftItem(state, 'iron_blade');
  assert.equal(bladeRes.ok, true);
  assert.equal(state.hero.equippedWeaponId, 'iron_blade');
  assert.ok(getHeroStats(state).atk > baseStats.atk);

  const lanternRes = craftItem(state, 'wayfinder_lantern');
  assert.equal(lanternRes.ok, true);
  assert.equal(state.hero.equippedToolId, 'wayfinder_lantern');
  assert.equal(getHeroStats(state).walkEfficiencyBonus, GEAR_CATALOG.wayfinder_lantern.walkEfficiencyBonus);

  // Equipping old weapon works and drops ATK back accordingly
  const reEquip = equipGear(state, 'rusty_shortsword');
  assert.equal(reEquip.ok, true);
  assert.equal(getHeroStats(state).atk, baseStats.atk);
});

test('guardian battle: safe retreat preserves materials; victory drops materials only and claims outpost blessing once', () => {
  const state = createInitialState();
  advanceRealWorldWalk(state, 1.2);
  gatherAtOverlook(state);
  const ironBefore = state.materials.iron_ore;

  const startRes = startGuardianBattle(state, 'ruin_sanctum');
  assert.equal(startRes.ok, true);
  assert.equal(state.battle.enemy.name, '遺跡の守護者');

  // Guard + retreat keeps materials intact
  const guardRes = performBattleAction(state, 'guard');
  assert.equal(guardRes.ok, true);
  assert.equal(guardRes.guardUsed, true);

  const retreatRes = performBattleAction(state, 'retreat');
  assert.equal(retreatRes.ok, true);
  assert.equal(retreatRes.outcome, 'retreated');
  assert.equal(state.materials.iron_ore, ironBefore);
  assert.deepEqual(state.claimedLandmarkIds, []);

  // Equip ancient_dragon_greatsword via crafted materials to defeat guardian cleanly
  state.materials.iron_ore += 10;
  state.materials.rune_shard += 10;
  state.materials.ruin_core += 5;
  state.materials.dragon_scale += 5;
  const dragonSword = craftItem(state, 'ancient_dragon_greatsword');
  assert.equal(dragonSword.ok, true);

  const beforeVictoryGear = [...state.craftedGear];
  startGuardianBattle(state, 'ruin_sanctum');
  let finalRes = null;
  for (let i = 0; i < 6 && state.battle.outcome === 'ongoing'; i++) {
    finalRes = performBattleAction(state, state.hero.mp >= 30 ? 'dragon_slash' : 'slash');
  }
  assert.equal(finalRes.outcome, 'victory');
  assert.equal(finalRes.newlyClaimed, true);
  assert.deepEqual(state.claimedLandmarkIds, ['ruin_sanctum']);
  // No finished gear dropped from guardian
  assert.deepEqual(state.craftedGear, beforeVictoryGear);
  assert.ok(state.materials.ruin_core >= 1);

  // Blessing activates automatically and does not stack if landmark is fought again
  assert.equal(getActiveBlessings(state).length, 1);
  assert.equal(getActiveBlessings(state)[0].id, 'ruin_blessing');

  startGuardianBattle(state, 'ruin_sanctum');
  for (let i = 0; i < 6 && state.battle.outcome === 'ongoing'; i++) {
    performBattleAction(state, 'slash');
  }
  assert.deepEqual(state.claimedLandmarkIds, ['ruin_sanctum']);
  assert.equal(getActiveBlessings(state).length, 1);
});

test('privacy-safe geo session and saveState/loadState never persist raw coordinates and report storage failures', () => {
  const state = createInitialState();
  const geo = createEphemeralGeoSession();
  const first = geo.processCoordinates(state, { latitude: 35.681236, longitude: 139.767125 });
  assert.equal(first.ok, true);
  const second = geo.processCoordinates(state, { latitude: 35.689, longitude: 139.772 });
  assert.equal(second.ok, true);

  const mem = new Map();
  const storage = {
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => mem.set(k, v),
  };

  const saved = saveState(state, storage);
  assert.equal(saved.ok, true);
  const raw = mem.get(SAVE_STORAGE_KEY);
  assert.ok(raw);
  assert.equal(raw.includes('35.68'), false);
  assert.equal(raw.includes('139.76'), false);
  assert.equal(raw.includes('latitude'), false);

  const loaded = loadState(storage);
  assert.equal(loaded.ok, true);
  assert.equal(loaded.restored, true);
  assert.equal(loaded.state.walkedKm, state.walkedKm);

  const failingStorage = {
    getItem: () => null,
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
  };
  const failSave = saveState(state, failingStorage);
  assert.equal(failSave.ok, false);
  assert.match(failSave.error, /QuotaExceededError/);
});
