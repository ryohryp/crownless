// Pure, deterministic core state and rules for Crownless 3D Voxel RPG.
// Runs identically in Browser ESM and Node test runner.

export const SAVE_STORAGE_KEY = 'crownless.ruin-run.save.v1';

export const MATERIAL_CATALOG = Object.freeze({
  iron_ore: { id: 'iron_ore', name: '鉄鉱石', icon: '🪨', desc: '武具鍛造の基本となる良質な鉱石。' },
  rune_shard: { id: 'rune_shard', name: 'ルーン欠片', icon: '💠', desc: '古代の魔力が宿る蒼い結晶片。' },
  ruin_core: { id: 'ruin_core', name: '遺跡の核', icon: '⚙️', desc: '遺跡の守護者が抱えていた動力核。' },
  dragon_scale: { id: 'dragon_scale', name: '古竜の鱗', icon: '🐉', desc: '竜の炎を弾く黄金の硬鱗。' },
  wild_herb: { id: 'wild_herb', name: '薬草', icon: '🌿', desc: '探索中の応急手当や鍛冶の焼き入れに使う。' },
});

export const GEAR_CATALOG = Object.freeze({
  rusty_shortsword: {
    id: 'rusty_shortsword',
    slot: 'weapon',
    name: '旅立ちの短剣',
    stars: 1,
    atk: 18,
    dragonBonusPct: 0,
    ruinBonusPct: 0,
    visualTier: 'rusty',
    desc: '名もなき旅人が最初に携える古びた短剣。',
  },
  iron_blade: {
    id: 'iron_blade',
    slot: 'weapon',
    name: '鉄の長剣',
    stars: 2,
    atk: 64,
    dragonBonusPct: 0,
    ruinBonusPct: 10,
    visualTier: 'iron',
    desc: '鍛冶師が打った堅実な長剣。守護者相手にも刃が通る。',
  },
  rune_greataxe: {
    id: 'rune_greataxe',
    slot: 'weapon',
    name: 'ルーンの大斧',
    stars: 4,
    atk: 168,
    dragonBonusPct: 10,
    ruinBonusPct: 25,
    visualTier: 'rune',
    desc: '蒼いルーンが刻まれた重戦斧。石造りの守護者を砕く。',
  },
  ancient_dragon_greatsword: {
    id: 'ancient_dragon_greatsword',
    slot: 'weapon',
    name: '古竜の大剣',
    stars: 5,
    atk: 412,
    dragonBonusPct: 30,
    ruinBonusPct: 20,
    visualTier: 'dragon',
    desc: '古竜の鱗と遺跡の核を鍛え上げた伝説の大剣。',
  },
  wayfinder_lantern: {
    id: 'wayfinder_lantern',
    slot: 'tool',
    name: '導きのランタン',
    stars: 3,
    atk: 0,
    walkEfficiencyBonus: 0.35,
    gatherBonus: 1,
    visualTier: 'lantern',
    desc: '現実の移動効率を高め、採集の発見量を増やす探索具。',
  },
});

export const RECIPES = Object.freeze([
  {
    id: 'iron_blade',
    gearId: 'iron_blade',
    costs: { iron_ore: 3, wild_herb: 1 },
  },
  {
    id: 'wayfinder_lantern',
    gearId: 'wayfinder_lantern',
    costs: { iron_ore: 2, rune_shard: 2 },
  },
  {
    id: 'rune_greataxe',
    gearId: 'rune_greataxe',
    costs: { iron_ore: 4, rune_shard: 3, ruin_core: 1 },
  },
  {
    id: 'ancient_dragon_greatsword',
    gearId: 'ancient_dragon_greatsword',
    costs: { iron_ore: 5, rune_shard: 4, ruin_core: 2, dragon_scale: 2 },
  },
]);

export const LANDMARKS = Object.freeze([
  {
    id: 'bridge_overlook',
    name: '石橋の渓谷',
    kind: 'castle',
    badge: '開始地点',
    requiredKm: 0,
    mapPos: { x: 0.25, y: 0.62 },
    lore: '夕映えの王城と古い石橋を見渡す旅立ちの丘。',
    discoveryDrops: { iron_ore: 1, wild_herb: 1 },
    guardian: null,
    blessing: null,
  },
  {
    id: 'ruin_sanctum',
    name: '忘れられた遺跡',
    kind: 'ruin',
    badge: '遺跡の守護者',
    requiredKm: 1.2,
    mapPos: { x: 0.72, y: 0.56 },
    lore: '蒼いルーンが明滅する古代神殿。石の巨人が門を塞ぐ。',
    discoveryDrops: { iron_ore: 2, rune_shard: 2 },
    guardian: {
      id: 'ruin_guardian',
      name: '遺跡の守護者',
      level: 28,
      maxHp: 620,
      atk: 34,
      def: 12,
      isDragonKin: false,
      isRuinKin: true,
      xpReward: 140,
      drops: { iron_ore: 2, rune_shard: 2, ruin_core: 1 },
    },
    blessing: {
      id: 'ruin_blessing',
      name: '遺跡の加護',
      effectLabel: '攻撃力 +15%',
      atkPct: 0.15,
    },
  },
  {
    id: 'dragon_ridge',
    name: '古竜の峰',
    kind: 'dragon',
    badge: '古竜の眷属',
    requiredKm: 2.4,
    mapPos: { x: 0.76, y: 0.26 },
    lore: '雪山の彼方にそびえる竜の巣。翼影が谷を横切る。',
    discoveryDrops: { rune_shard: 2, wild_herb: 2 },
    guardian: {
      id: 'ancient_wyvern',
      name: '古竜の眷属',
      level: 34,
      maxHp: 1180,
      atk: 54,
      def: 18,
      isDragonKin: true,
      isRuinKin: false,
      xpReward: 260,
      drops: { rune_shard: 2, dragon_scale: 2, iron_ore: 2 },
    },
    blessing: {
      id: 'dragon_blessing',
      name: '竜脈の加護',
      effectLabel: '毎ターン MP+10',
      mpRegen: 10,
    },
  },
  {
    id: 'citadel_gate',
    name: '白亜の城塞',
    kind: 'castle',
    badge: '城門の巨兵',
    requiredKm: 3.6,
    mapPos: { x: 0.44, y: 0.24 },
    lore: '石橋の先に輝く王城の前庭。失われた王冠の伝承が残る。',
    discoveryDrops: { iron_ore: 3, rune_shard: 2 },
    guardian: {
      id: 'citadel_colossus',
      name: '城門の巨兵',
      level: 38,
      maxHp: 1520,
      atk: 64,
      def: 22,
      isDragonKin: true,
      isRuinKin: true,
      xpReward: 380,
      drops: { iron_ore: 3, ruin_core: 2, dragon_scale: 2 },
    },
    blessing: {
      id: 'citadel_blessing',
      name: '城塞の加護',
      effectLabel: '最大HP +20%',
      maxHpPct: 0.2,
    },
  },
]);

export const SKILLS = Object.freeze([
  {
    id: 'slash',
    name: '斬撃',
    mpCost: 0,
    mpGain: 14,
    multiplier: 1.0,
    desc: '基本の剣戟。MPを14回復する。',
  },
  {
    id: 'guard',
    name: '見切り防御',
    mpCost: 0,
    mpGain: 20,
    multiplier: 0,
    desc: '敵の攻撃を65%軽減し、次の攻撃威力を1.35倍にする。',
  },
  {
    id: 'dragon_slash',
    name: '竜破斬',
    mpCost: 30,
    mpGain: 0,
    multiplier: 2.15,
    desc: '蒼銀の斬撃波を放つ強撃。竜・守護者に大ダメージ。',
  },
  {
    id: 'rune_flash',
    name: 'ルーン閃',
    mpCost: 45,
    mpGain: 0,
    multiplier: 2.35,
    healPct: 0.28,
    desc: 'ルーンの閃光で斬り裂き、最大HPの28%を回復する。',
  },
]);

function cloneMaterials(src = {}) {
  const out = {};
  for (const key of Object.keys(MATERIAL_CATALOG)) {
    out[key] = Math.max(0, Math.floor(Number(src[key]) || 0));
  }
  return out;
}

export function createInitialState() {
  const state = {
    version: 1,
    scene: 'overlook', // 'overlook' | 'battle' | 'town' | 'map'
    hero: {
      level: 1,
      xp: 0,
      nextXp: 100,
      baseMaxHp: 220,
      baseMaxMp: 100,
      baseAtk: 24,
      baseDef: 10,
      hp: 220,
      mp: 100,
      equippedWeaponId: 'rusty_shortsword',
      equippedToolId: null,
    },
    materials: cloneMaterials({
      iron_ore: 2,
      rune_shard: 0,
      ruin_core: 0,
      dragon_scale: 0,
      wild_herb: 2,
    }),
    craftedGear: ['rusty_shortsword'],
    walkedKm: 0,
    selectedLandmarkId: 'ruin_sanctum',
    discoveredLandmarkIds: ['bridge_overlook'],
    claimedLandmarkIds: [],
    visitDayBuckets: [],
    gatheringCount: 0,
    bridgeSurvey: null,
    bridgeBest: 0, // 0=new, 1=returned, 2=outer sentinel, 3=deep sentinel
    victories: 0,
    battle: null,
    lastRevealGearId: null,
    lastLog: '石橋の渓谷から旅立ちの時。素材を集め、遺跡を目指そう。',
  };
  return syncHeroCaps(state, true);
}

export function getActiveBlessings(state) {
  const seen = new Set();
  const list = [];
  for (const landmarkId of state.claimedLandmarkIds || []) {
    if (seen.has(landmarkId)) continue;
    seen.add(landmarkId);
    const lm = LANDMARKS.find((item) => item.id === landmarkId);
    if (lm && lm.blessing) list.push(lm.blessing);
  }
  return list;
}

export function getHeroStats(state) {
  const weapon = GEAR_CATALOG[state.hero.equippedWeaponId] || GEAR_CATALOG.rusty_shortsword;
  const tool = state.hero.equippedToolId ? GEAR_CATALOG[state.hero.equippedToolId] : null;
  const blessings = getActiveBlessings(state);

  let atkPct = 0;
  let maxHpPct = 0;
  let mpRegen = 0;
  for (const b of blessings) {
    if (b.atkPct) atkPct += b.atkPct;
    if (b.maxHpPct) maxHpPct += b.maxHpPct;
    if (b.mpRegen) mpRegen += b.mpRegen;
  }

  const levelBonusHp = (state.hero.level - 1) * 34;
  const levelBonusMp = (state.hero.level - 1) * 8;
  const levelBonusAtk = (state.hero.level - 1) * 7;
  const levelBonusDef = (state.hero.level - 1) * 3;

  const maxHp = Math.round((state.hero.baseMaxHp + levelBonusHp) * (1 + maxHpPct));
  const maxMp = state.hero.baseMaxMp + levelBonusMp;
  const atk = Math.round((state.hero.baseAtk + levelBonusAtk + weapon.atk) * (1 + atkPct));
  const def = state.hero.baseDef + levelBonusDef;

  return {
    maxHp,
    maxMp,
    atk,
    def,
    mpRegen,
    weapon,
    tool,
    blessings,
    walkEfficiencyBonus: tool?.walkEfficiencyBonus || 0,
    gatherBonus: tool?.gatherBonus || 0,
  };
}

export function syncHeroCaps(state, fillFull = false) {
  const stats = getHeroStats(state);
  if (fillFull) {
    state.hero.hp = stats.maxHp;
    state.hero.mp = stats.maxMp;
  } else {
    state.hero.hp = Math.min(stats.maxHp, Math.max(0, state.hero.hp));
    state.hero.mp = Math.min(stats.maxMp, Math.max(0, state.hero.mp));
  }
  return state;
}

export function getNextUndiscoveredLandmark(state) {
  return LANDMARKS.find((lm) => !state.discoveredLandmarkIds.includes(lm.id)) || null;
}

export function getRemainingKmToNextLandmark(state) {
  const next = getNextUndiscoveredLandmark(state);
  if (!next) return 0;
  return Math.max(0, Number((next.requiredKm - state.walkedKm).toFixed(2)));
}

export function getTargetLandmark(state) {
  return (
    LANDMARKS.find((lm) => lm.id === state.selectedLandmarkId) ||
    LANDMARKS.find((lm) => lm.id === 'ruin_sanctum') ||
    LANDMARKS[0]
  );
}

export function addMaterials(state, drops) {
  const gained = {};
  for (const [id, rawCount] of Object.entries(drops || {})) {
    const count = Math.max(0, Math.floor(rawCount));
    if (!MATERIAL_CATALOG[id] || count <= 0) continue;
    state.materials[id] = (state.materials[id] || 0) + count;
    gained[id] = (gained[id] || 0) + count;
  }
  return gained;
}

export function formatDropsText(drops) {
  return Object.entries(drops || {})
    .filter(([, count]) => count > 0)
    .map(([id, count]) => `${MATERIAL_CATALOG[id]?.name || id}×${count}`)
    .join(' / ');
}

export function grantXp(state, amount) {
  let xp = Math.max(0, Math.floor(amount));
  state.hero.xp += xp;
  let leveledUp = 0;
  while (state.hero.xp >= state.hero.nextXp) {
    state.hero.xp -= state.hero.nextXp;
    state.hero.level += 1;
    state.hero.nextXp = Math.round(state.hero.nextXp * 1.25 + 40);
    leveledUp += 1;
  }
  if (leveledUp > 0) {
    syncHeroCaps(state, true);
  }
  return { xpGained: xp, leveledUp, level: state.hero.level };
}

export function gatherAtOverlook(state) {
  const stats = getHeroStats(state);
  state.gatheringCount += 1;
  const bonus = stats.gatherBonus;
  const cycle = state.gatheringCount % 3;
  const drops = {
    iron_ore: 2 + bonus,
    wild_herb: 1 + (cycle === 1 ? 1 : 0),
    rune_shard: (cycle === 0 ? 2 : 1) + (bonus > 0 ? 1 : 0),
  };
  const gained = addMaterials(state, drops);
  const xpRes = grantXp(state, 25);
  state.lastLog = `周辺を探索し、${formatDropsText(gained)} を入手した！`;
  return { gained, xpRes, log: state.lastLog };
}

export function restAtTown(state) {
  syncHeroCaps(state, true);
  state.lastLog = '夕暮れの宿と鍛冶場の火で英気を養い、HP・MPが全回復した。';
  return { log: state.lastLog };
}

export function useHerb(state) {
  if ((state.materials.wild_herb || 0) <= 0) {
    return { ok: false, reason: '薬草が足りません。' };
  }
  const stats = getHeroStats(state);
  if (state.hero.hp >= stats.maxHp) {
    return { ok: false, reason: 'HPはすでに満タンです。' };
  }
  state.materials.wild_herb -= 1;
  const heal = Math.round(stats.maxHp * 0.45);
  state.hero.hp = Math.min(stats.maxHp, state.hero.hp + heal);
  state.lastLog = `薬草を使用し、HPが ${heal} 回復した。`;
  return { ok: true, heal, log: state.lastLog };
}

function recordVisitDayBucket(state, date = new Date()) {
  const day = date.toISOString().slice(0, 10);
  if (!state.visitDayBuckets.includes(day)) {
    state.visitDayBuckets.push(day);
    if (state.visitDayBuckets.length > 30) {
      state.visitDayBuckets = state.visitDayBuckets.slice(-30);
    }
  }
}

export function advanceRealWorldWalk(state, baseKm = 0.6, now = new Date()) {
  const stats = getHeroStats(state);
  const effectiveKm = Number((Math.max(0.1, baseKm) * (1 + stats.walkEfficiencyBonus)).toFixed(2));
  state.walkedKm = Number((state.walkedKm + effectiveKm).toFixed(2));
  recordVisitDayBucket(state, now);

  const newlyDiscovered = [];
  const discoveryLoot = {};
  for (const lm of LANDMARKS) {
    if (!state.discoveredLandmarkIds.includes(lm.id) && state.walkedKm >= lm.requiredKm) {
      state.discoveredLandmarkIds.push(lm.id);
      state.selectedLandmarkId = lm.id;
      newlyDiscovered.push(lm);
      const gained = addMaterials(state, lm.discoveryDrops);
      for (const [k, v] of Object.entries(gained)) {
        discoveryLoot[k] = (discoveryLoot[k] || 0) + v;
      }
    }
  }

  if (newlyDiscovered.length > 0) {
    const names = newlyDiscovered.map((l) => l.name).join('・');
    state.lastLog = `現実の移動(${effectiveKm}km)が異界と共鳴！ 新拠点「${names}」を発見 (${formatDropsText(discoveryLoot)})`;
  } else {
    const rem = getRemainingKmToNextLandmark(state);
    const next = getNextUndiscoveredLandmark(state);
    state.lastLog = next
      ? `${effectiveKm}km移動した。「${next.name}」まであと ${rem.toFixed(1)} km。`
      : `${effectiveKm}km踏破した。すべてのランドマークを発見済み！`;
  }

  return {
    effectiveKm,
    newlyDiscovered,
    discoveryLoot,
    remainingKm: getRemainingKmToNextLandmark(state),
    log: state.lastLog,
  };
}

// Privacy-safe foreground check: calculates coarse bucket movement delta from an
// ephemeral in-memory anchor without ever persisting raw coordinates or routes.
export function createEphemeralGeoSession() {
  let anchorLat = null;
  let anchorLon = null;
  return {
    processCoordinates(state, coords) {
      const lat = Number(coords?.latitude);
      const lon = Number(coords?.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        return { ok: false, reason: '位置座標が不正です。' };
      }
      if (anchorLat === null || anchorLon === null) {
        anchorLat = lat;
        anchorLon = lon;
        // First foreground check grants a small stationary resonance step without storing coords.
        const result = advanceRealWorldWalk(state, 0.4);
        return { ok: true, initialCheck: true, ...result };
      }
      // Approximate flat-earth meters between two checks, quantized to 50m buckets.
      const dLatM = (lat - anchorLat) * 111320;
      const dLonM = (lon - anchorLon) * 111320 * Math.cos((anchorLat * Math.PI) / 180);
      const distKm = Math.min(2.0, Math.max(0.25, Math.hypot(dLatM, dLonM) / 1000));
      anchorLat = lat;
      anchorLon = lon;
      const result = advanceRealWorldWalk(state, distKm);
      return { ok: true, initialCheck: false, ...result };
    },
  };
}

export function canCraftRecipe(state, recipeId) {
  const recipe = RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return { ok: false, reason: 'レシピが見つかりません。' };
  if (state.craftedGear.includes(recipe.gearId)) {
    return { ok: false, reason: 'すでに鍛造済みです。' };
  }
  for (const [matId, needed] of Object.entries(recipe.costs)) {
    if ((state.materials[matId] || 0) < needed) {
      return { ok: false, reason: `${MATERIAL_CATALOG[matId]?.name || matId}が不足しています。` };
    }
  }
  return { ok: true, recipe };
}

export function craftItem(state, recipeId) {
  const check = canCraftRecipe(state, recipeId);
  if (!check.ok) return check;
  const { recipe } = check;
  for (const [matId, needed] of Object.entries(recipe.costs)) {
    state.materials[matId] -= needed;
  }
  state.craftedGear.push(recipe.gearId);
  const gear = GEAR_CATALOG[recipe.gearId];
  if (gear.slot === 'weapon') {
    state.hero.equippedWeaponId = gear.id;
  } else if (gear.slot === 'tool') {
    state.hero.equippedToolId = gear.id;
  }
  state.lastRevealGearId = gear.id;
  syncHeroCaps(state, false);
  state.lastLog = `鍛冶場で「${gear.name}」を鍛え上げ、装備した！`;
  return { ok: true, gear, log: state.lastLog };
}

export function equipGear(state, gearId) {
  if (!state.craftedGear.includes(gearId)) {
    return { ok: false, reason: '未所持の装備です。' };
  }
  const gear = GEAR_CATALOG[gearId];
  if (!gear) return { ok: false, reason: '不明な装備です。' };
  if (gear.slot === 'weapon') {
    state.hero.equippedWeaponId = gearId;
  } else if (gear.slot === 'tool') {
    state.hero.equippedToolId = gearId;
  }
  syncHeroCaps(state, false);
  state.lastLog = `「${gear.name}」を装備した。`;
  return { ok: true, gear, log: state.lastLog };
}

export function selectLandmark(state, landmarkId) {
  const lm = LANDMARKS.find((item) => item.id === landmarkId);
  if (!lm) return { ok: false, reason: '拠点が見つかりません。' };
  if (!state.discoveredLandmarkIds.includes(landmarkId)) {
    return { ok: false, reason: 'まだ発見されていない拠点です。現実の歩行または移動で解放できます。' };
  }
  state.selectedLandmarkId = landmarkId;
  state.lastLog = `目的地を「${lm.name}」に設定した。`;
  return { ok: true, landmark: lm };
}

const TELEGRAPHS = Object.freeze([
  { id: 'heavy_smash', label: '岩砕きの構え（大ダメージ予兆）', mult: 1.55 },
  { id: 'rune_pulse', label: 'ルーン充填（魔力衝撃）', mult: 1.25 },
  { id: 'sweep', label: '大地薙ぎ払い', mult: 1.0 },
]);

const BRIDGE_SENTINELS = Object.freeze({
  outer: { id: 'ruin_guardian', name: '橋下の番兵', level: 3, maxHp: 164, atk: 49, def: 5, isRuinKin: true, drops: { iron_ore: 1, rune_shard: 2 } },
  deep: { id: 'ruin_guardian', name: '封印の番兵', level: 8, maxHp: 335, atk: 78, def: 10, isRuinKin: true, drops: { rune_shard: 3, ruin_core: 1 } },
});

export function beginBridgeSurvey(state) {
  if (state.scene !== 'overlook' || state.bridgeSurvey) return { ok: false };
  state.bridgeSurvey = { phase: 'route', carried: {}, marker: 0 };
  state.lastLog = '石橋の下に青い火が灯った。採石場に寄るか、高台から先を見渡すか。';
  return { ok: true };
}

export function chooseBridgeRoute(state, route) {
  const trip = state.bridgeSurvey;
  if (trip?.phase !== 'route' || !['quarry', 'ledge'].includes(route)) return { ok: false };
  trip.phase = 'decision';
  trip.route = route;
  trip.carried = route === 'quarry' ? { iron_ore: 1, wild_herb: 1 } : { rune_shard: 1 };
  state.lastLog = route === 'quarry'
    ? '採石場で鉄鉱石と薬草を拾った。持ち帰れば長剣の材料が揃う。'
    : '高台から番兵の背を見た。先回りすれば、最初の一撃を弱められる。';
  return { ok: true };
}

export function startBridgeSentinel(state, depth = 'outer') {
  const trip = state.bridgeSurvey;
  const foe = BRIDGE_SENTINELS[depth];
  if (trip?.phase !== 'decision' || !foe ||
      (depth === 'deep' && (state.bridgeBest < 2 || state.hero.equippedWeaponId === 'rusty_shortsword'))) {
    return { ok: false };
  }
  // Take the first fight in the ravine without fabricating a real-world landmark visit.
  const scouted = trip.route === 'ledge';
  trip.phase = 'battle';
  state.scene = 'battle';
  state.battle = {
    bridgeDepth: depth, enemy: { ...foe, hp: foe.maxHp }, turn: 1,
    guardActive: false, focusBonus: false,
    telegraph: scouted ? { id: 'sweep', label: '高台から先回り。振り向きざまの薙ぎ払い', mult: 1.0 } : TELEGRAPHS[0],
    outcome: 'ongoing', lastDamageToEnemy: 0, lastDamageToHero: 0, rewards: null, newlyClaimed: false,
    log: '足元の石が浮いた。岩砕きを受け流せば、番兵に隙ができる。',
  };
  state.lastLog = state.battle.log;
  return { ok: true, battle: state.battle };
}

export function returnBridgeSurvey(state) {
  const trip = state.bridgeSurvey;
  if (!trip || !['decision', 'won'].includes(trip.phase)) return { ok: false };
  const gained = addMaterials(state, trip.carried);
  state.bridgeBest = Math.max(state.bridgeBest, trip.marker, 1);
  if (trip.marker >= 2) {
    state.victories += 1;
    grantXp(state, trip.marker === 3 ? 85 : 40);
  }
  state.bridgeSurvey = null;
  state.battle = null;
  state.scene = 'town';
  syncHeroCaps(state, true);
  state.lastLog = `生還。持ち帰った素材：${formatDropsText(gained)}。${state.bridgeBest === 2 ? ' 鉄の長剣を装備すれば、封印の奥を調べられる。' : ''}`;
  return { ok: true, gained };
}

export function startGuardianBattle(state, landmarkId = state.selectedLandmarkId) {
  const lm = LANDMARKS.find((item) => item.id === landmarkId) || LANDMARKS[1];
  if (!lm.guardian) {
    return { ok: false, reason: 'この場所には守護者がいません。' };
  }
  if (!state.discoveredLandmarkIds.includes(lm.id)) {
    return { ok: false, reason: `「${lm.name}」はまだ未発見です。地図から歩行して発見してください。` };
  }
  syncHeroCaps(state, false);
  if (state.hero.hp <= 0) {
    syncHeroCaps(state, true);
  }

  state.scene = 'battle';
  state.selectedLandmarkId = lm.id;
  state.battle = {
    landmarkId: lm.id,
    landmarkName: lm.name,
    enemy: {
      ...lm.guardian,
      hp: lm.guardian.maxHp,
    },
    turn: 1,
    guardActive: false,
    focusBonus: false,
    telegraph: TELEGRAPHS[0],
    outcome: 'ongoing', // 'ongoing' | 'victory' | 'retreated' | 'defeat'
    lastDamageToEnemy: 0,
    lastDamageToHero: 0,
    rewards: null,
    newlyClaimed: false,
    log: `${lm.guardian.name}（Lv.${lm.guardian.level}）が立ちはだかった！`,
  };
  state.lastLog = state.battle.log;
  return { ok: true, battle: state.battle };
}

export function computeHeroAttackDamage(state, skill, enemy, focusBonus = false) {
  const stats = getHeroStats(state);
  const weapon = stats.weapon;
  let bonusMult = 1.0;
  if (enemy.isDragonKin && weapon.dragonBonusPct) {
    bonusMult += weapon.dragonBonusPct / 100;
  }
  if (enemy.isRuinKin && weapon.ruinBonusPct) {
    bonusMult += weapon.ruinBonusPct / 100;
  }
  if (skill.id === 'dragon_slash' && (enemy.isDragonKin || enemy.isRuinKin)) {
    bonusMult += 0.15;
  }
  const focusMult = focusBonus ? 1.35 : 1.0;
  // Tuned so Ancient Dragon Greatsword (ATK 412 + 30% bonus) hits ~328-460 against Guardians.
  const raw = Math.max(8, stats.atk * 0.65 * skill.multiplier * bonusMult * focusMult - enemy.def * 0.45);
  return Math.max(8, Math.round(raw));
}

export function performBattleAction(state, actionId) {
  const battle = state.battle;
  if (!battle || battle.outcome !== 'ongoing') {
    return { ok: false, reason: '現在進行中の戦闘がありません。' };
  }

  if (actionId === 'retreat' && battle.bridgeDepth) {
    battle.outcome = 'retreated';
    state.bridgeSurvey.phase = 'decision';
    const returned = returnBridgeSurvey(state);
    return { ...returned, outcome: 'retreated', log: state.lastLog };
  }

  if (actionId === 'retreat') {
    battle.outcome = 'retreated';
    state.scene = 'overlook';
    state.lastLog = `${battle.enemy.name}から安全に撤退した。集めた素材は手元に残った！`;
    battle.log = state.lastLog;
    return { ok: true, outcome: 'retreated', log: state.lastLog };
  }

  const skill = SKILLS.find((s) => s.id === actionId);
  if (!skill) {
    return { ok: false, reason: '未知の行動です。' };
  }
  if (state.hero.mp < skill.mpCost) {
    return { ok: false, reason: `MPが不足しています（必要: ${skill.mpCost}）。` };
  }

  const stats = getHeroStats(state);
  state.hero.mp = Math.min(stats.maxMp, state.hero.mp - skill.mpCost + skill.mpGain + stats.mpRegen);

  let heroDamageDealt = 0;
  let heroHealed = 0;
  let guardUsed = false;

  if (skill.id === 'guard') {
    battle.guardActive = true;
    battle.focusBonus = true;
    guardUsed = true;
  } else {
    heroDamageDealt = computeHeroAttackDamage(state, skill, battle.enemy, battle.focusBonus);
    battle.focusBonus = false;
    battle.guardActive = false;
    battle.enemy.hp = Math.max(0, battle.enemy.hp - heroDamageDealt);
    if (skill.healPct) {
      heroHealed = Math.round(stats.maxHp * skill.healPct);
      state.hero.hp = Math.min(stats.maxHp, state.hero.hp + heroHealed);
    }
  }

  battle.lastDamageToEnemy = heroDamageDealt;

  // Check victory before enemy counterattack.
  if (battle.enemy.hp <= 0) {
    battle.outcome = 'victory';
    battle.lastDamageToHero = 0;
    if (battle.bridgeDepth) {
      const trip = state.bridgeSurvey;
      for (const [id, amount] of Object.entries(battle.enemy.drops)) {
        trip.carried[id] = (trip.carried[id] || 0) + amount;
      }
      trip.phase = 'won';
      trip.marker = battle.bridgeDepth === 'deep' ? 3 : 2;
      battle.log = state.lastLog = `番兵が崩れた。拠点まで戻れば ${formatDropsText(trip.carried)} を確保できる。`;
      return { ok: true, outcome: 'victory', heroDamageDealt, heroHealed, log: battle.log };
    }
    state.victories += 1;

    // AGENTS.md invariant: Guardians ONLY drop materials & XP, never finished equippable gear.
    const gained = addMaterials(state, battle.enemy.drops);
    const xpRes = grantXp(state, battle.enemy.xpReward);

    let newlyClaimed = false;
    if (!state.claimedLandmarkIds.includes(battle.landmarkId)) {
      state.claimedLandmarkIds.push(battle.landmarkId);
      newlyClaimed = true;
      syncHeroCaps(state, false);
    }

    const lm = LANDMARKS.find((item) => item.id === battle.landmarkId);
    battle.rewards = { gained, xpRes, blessing: newlyClaimed ? lm?.blessing || null : null };
    battle.newlyClaimed = newlyClaimed;
    battle.log = newlyClaimed && lm?.blessing
      ? `${battle.enemy.name}を討伐！ 「${battle.landmarkName}」を制覇し、パッシブ加護『${lm.blessing.name}』を獲得！ (${formatDropsText(gained)})`
      : `${battle.enemy.name}を討伐！ ${formatDropsText(gained)} を獲得した！`;
    state.lastLog = battle.log;

    return {
      ok: true,
      outcome: 'victory',
      heroDamageDealt,
      heroHealed,
      rewards: battle.rewards,
      newlyClaimed,
      log: battle.log,
    };
  }

  // Enemy turn
  const telegraph = battle.telegraph || TELEGRAPHS[0];
  const rawEnemyDmg = Math.max(6, Math.round(battle.enemy.atk * telegraph.mult - stats.def * 0.45));
  const enemyDamage = telegraph.id === 'stagger' ? 0 :
    (battle.guardActive ? Math.max(3, Math.round(rawEnemyDmg * 0.35)) : rawEnemyDmg);
  battle.guardActive = false;
  state.hero.hp = Math.max(0, state.hero.hp - enemyDamage);
  battle.lastDamageToHero = enemyDamage;

  if (state.hero.hp <= 0) {
    battle.outcome = 'defeat';
    state.scene = 'town';
    // Player is carried back alive to town Forge/Inn with materials intact, HP restored.
    syncHeroCaps(state, true);
    if (battle.bridgeDepth) {
      state.bridgeSurvey = null;
      battle.log = '救助されて街に戻った。今回拾った素材だけを失った。倉庫の素材は無事だ。';
    } else {
      battle.log = '力尽きたが、拠点の仲間により街へ運ばれた。手持ちの素材はすべて無事だ！';
    }
    state.lastLog = battle.log;
    return {
      ok: true,
      outcome: 'defeat',
      heroDamageDealt,
      enemyDamage,
      log: battle.log,
    };
  }

  battle.turn += 1;
  const parry = Boolean(battle.bridgeDepth && guardUsed && telegraph.id === 'heavy_smash');
  battle.telegraph = parry ? { id: 'stagger', label: '体勢を崩した。反撃の好機', mult: 0 }
    : TELEGRAPHS[(battle.bridgeDepth ? battle.turn - 1 : battle.turn) % TELEGRAPHS.length];

  battle.log = guardUsed
    ? `見切り防御！ 被ダメージを ${enemyDamage} に抑え、次の反撃に備えた。`
    : `${skill.name}で ${heroDamageDealt} ダメージ！${enemyDamage ? ` 敵の反撃で ${enemyDamage} ダメージを受けた。` : ' 崩した体勢を突いて、反撃を許さなかった。'}`;
  state.lastLog = battle.log;

  return {
    ok: true,
    outcome: 'ongoing',
    heroDamageDealt,
    heroHealed,
    enemyDamage,
    guardUsed,
    log: battle.log,
  };
}

export function saveState(state, storage = globalThis.localStorage) {
  if (!storage || typeof storage.setItem !== 'function') {
    return { ok: false, error: '保存ストレージが利用できません。' };
  }
  try {
    const payload = {
      version: 1,
      hero: { ...state.hero },
      materials: cloneMaterials(state.materials),
      craftedGear: [...new Set(state.craftedGear)],
      walkedKm: Number(state.walkedKm) || 0,
      selectedLandmarkId: state.selectedLandmarkId,
      discoveredLandmarkIds: [...new Set(state.discoveredLandmarkIds)],
      claimedLandmarkIds: [...new Set(state.claimedLandmarkIds)],
      visitDayBuckets: [...new Set(state.visitDayBuckets)],
      gatheringCount: Number(state.gatheringCount) || 0,
      bridgeBest: state.bridgeBest,
      victories: Number(state.victories) || 0,
    };
    storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error?.message || 'セーブの書き込みに失敗しました。' };
  }
}

export function loadState(storage = globalThis.localStorage) {
  if (!storage || typeof storage.getItem !== 'function') {
    return { ok: false, state: createInitialState(), error: '保存ストレージが利用できません。' };
  }
  try {
    const raw = storage.getItem(SAVE_STORAGE_KEY);
    if (!raw) {
      return { ok: true, state: createInitialState(), restored: false };
    }
    const parsed = JSON.parse(raw);
    const state = createInitialState();
    if (parsed.hero && typeof parsed.hero === 'object') {
      Object.assign(state.hero, parsed.hero);
    }
    state.materials = cloneMaterials(parsed.materials);
    if (Array.isArray(parsed.craftedGear) && parsed.craftedGear.length > 0) {
      state.craftedGear = [...new Set(parsed.craftedGear.filter((id) => Boolean(GEAR_CATALOG[id])))];
    }
    if (!state.craftedGear.includes('rusty_shortsword')) {
      state.craftedGear.unshift('rusty_shortsword');
    }
    if (!state.craftedGear.includes(state.hero.equippedWeaponId)) {
      state.hero.equippedWeaponId = 'rusty_shortsword';
    }
    if (state.hero.equippedToolId && !state.craftedGear.includes(state.hero.equippedToolId)) {
      state.hero.equippedToolId = null;
    }
    state.walkedKm = Math.max(0, Number(parsed.walkedKm) || 0);
    if (Array.isArray(parsed.discoveredLandmarkIds)) {
      state.discoveredLandmarkIds = [
        ...new Set(['bridge_overlook', ...parsed.discoveredLandmarkIds.filter((id) => LANDMARKS.some((l) => l.id === id))]),
      ];
    }
    if (Array.isArray(parsed.claimedLandmarkIds)) {
      state.claimedLandmarkIds = [
        ...new Set(parsed.claimedLandmarkIds.filter((id) => LANDMARKS.some((l) => l.id === id && l.guardian))),
      ];
    }
    if (typeof parsed.selectedLandmarkId === 'string' && LANDMARKS.some((l) => l.id === parsed.selectedLandmarkId)) {
      state.selectedLandmarkId = parsed.selectedLandmarkId;
    }
    if (Array.isArray(parsed.visitDayBuckets)) {
      state.visitDayBuckets = parsed.visitDayBuckets.filter((s) => typeof s === 'string').slice(-30);
    }
    state.bridgeBest = Math.max(0, Math.min(3, Math.floor(Number(parsed.bridgeBest) || 0)));
    state.gatheringCount = Math.max(0, Math.floor(Number(parsed.gatheringCount) || 0));
    state.victories = Math.max(0, Math.floor(Number(parsed.victories) || 0));
    syncHeroCaps(state, false);
    if (state.hero.hp <= 0) syncHeroCaps(state, true);
    state.lastLog = '前回の冒険記録を読み込んだ。';
    return { ok: true, state, restored: true };
  } catch (error) {
    return { ok: false, state: createInitialState(), error: error?.message || 'セーブデータの読み込みに失敗しました。' };
  }
}
