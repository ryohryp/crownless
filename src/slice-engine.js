/* Pure game rules. The browser and node:test use the same deterministic transitions. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./neighborhood.js'),require('./expedition-field.js'),require('./tower-field.js'),require('./fen-field.js'));
  else root.CrownlessSlice = factory(root.CrownlessNeighborhood,root.CrownlessField,root.CrownlessTowerField,root.CrownlessFenField);
})(typeof globalThis === 'object' ? globalThis : this, function (N,F,T,M) {
  'use strict';
  const VERSION = 1;
  const PLACES = [
    { id: 'wood', name: '囁きの森', teaser: '霧の中に、折れた枝と獣の足跡が続いている。', subtitle: '根の下に、誰かの剣が眠る。', terrain: 'FOREST', weapon: 'fang', enemy: 'wolf', reward: '狼牙と鍛冶素材', hint: '回避のあとに、一撃を返す。', color: '#93ae8e' },
    { id: 'tower', name: '鐘なき塔', teaser: '霧の向こうから、鳴るはずのない鐘の音がする。', subtitle: '鳴らない鐘を、今も守る者。', terrain: 'WATCHTOWER', weapon: 'shield', enemy: 'knight', reward: '鐘鉄と鍛冶素材', hint: '守りを固め、敵の隙を待つ。', color: '#c5ad79' },
    { id: 'fen', name: '星沈みの湿原', teaser: '水辺の霧の奥で、青い光がゆっくり揺れている。', subtitle: '水面に、消えた星が映る。', terrain: 'WETLAND', weapon: 'bow', enemy: 'wraith', reward: '霧葦と鍛冶素材', hint: '鎧を貫き、狙った獲物を射る。', color: '#91b4bd' },
    { id: 'crypt', name: '灰冠の廟', teaser: '石の下から、乾いた金属音がかすかに響く。', subtitle: '王冠だけが、主を忘れない。', terrain: 'ROYAL TOMB', weapon: 'crown', enemy: 'king', reward: '灰の王冠', hint: 'この小さな旅の、最初の到達点。', color: '#b1a0ca' },
  ];
  const GEAR = {
    rust: { name: '欠けた鉄剣', short: '鉄剣', family: 'rust', trait: 'balanced', attack: 4 },
    fang: { name: '牙の短剣', short: '短剣', family: 'fang', trait: 'fang', attack: 5 },
    fang_blood: { name: '血染めの短剣', short: '血短剣', family: 'fang', trait: 'bloodrush', attack: 5 },
    fang_moon: { name: '月影の短剣', short: '月短剣', family: 'fang', trait: 'moonstep', attack: 5 },
    forged_fang: { name: '鍛ち牙の短剣', short: '鍛ち牙', family: 'fang', trait: 'moonstep', attack: 6 },
    shield: { name: '番人の盾', short: '剣と盾', family: 'shield', trait: 'sentinel', attack: 4 },
    shield_thorn: { name: '返し棘の盾', short: '棘盾', family: 'shield', trait: 'thorn', attack: 4 },
    shield_oath: { name: '誓壁の盾', short: '誓盾', family: 'shield', trait: 'oath', attack: 4 },
    bow: { name: '葦の長弓', short: '長弓', family: 'bow', trait: 'piercer', attack: 5 },
    bow_hunter: { name: '灰羽の長弓', short: '灰羽弓', family: 'bow', trait: 'hunter', attack: 5 },
    bow_recurve: { name: '骨角の短弓', short: '骨角弓', family: 'bow', trait: 'recurve', attack: 5 },
    crown: { name: '灰の王冠', short: '王冠', family: 'crown', trait: 'crown', attack: 4 },
  };
  const GEAR_IDS = Object.freeze(Object.keys(GEAR));
  const UPGRADEABLE = GEAR_IDS.filter(id => id !== 'crown');
  // Only these weapons existed before reinforcement became per-weapon (#577).
  // Post-migration variants must never inherit the old shared `level`.
  const LEGACY_UPGRADEABLE = new Set(['rust', 'fang', 'shield', 'bow']);
  const emptyUpgrades = () => Object.fromEntries(UPGRADEABLE.map(id => [id, 0]));
  const emptyQualities = () => Object.fromEntries(GEAR_IDS.map(id => [id, 0]));
  const QUALITY_STEPS = [
    { max: 10, quality: -1 },
    { max: 65, quality: 0 },
    { max: 90, quality: 1 },
    { max: 98, quality: 2 },
    { max: 100, quality: 3 },
  ];
  const DISMANTLE_SCRAP = 2;
  const LOCAL_HERB_COST = 2;
  const LOCAL_MATERIAL_COST = 3;
  const REGIONAL_MATERIAL = Object.freeze({wood:'wolfFang',tower:'watchIron',fen:'marshFiber'});
  // Legacy catalog retained for saved weapon IDs and older test fixtures; no new expedition drops equippable gear.
  const VARIANT_LOOT = {
    wood: ['fang_blood', 'fang_moon'],
    tower: ['shield_thorn', 'shield_oath'],
    fen: ['bow_hunter', 'bow_recurve'],
  };
  const MATERIALS = Object.freeze({
    wolfFang: { name:'狼牙', source:'囁きの森' },
    watchIron: { name:'鐘鉄', source:'鐘なき塔' },
    marshFiber: { name:'霧葦', source:'星沈みの湿原' }
  });
  // ADR 0013: one explorer-made tool, no speculative equipment/effects framework.
  // The starter wood treasure already yields one fang and enough scrap without combat.
  const SCOUT_LANTERN=Object.freeze({id:'scout_lantern',name:'斥候の灯',
    material:'wolfFang',count:1,scrap:4,
    effect:'森の古い倒木付近で、霧の乱れを調べられる。秘密の入口は自動で開かない。'});
  const MATERIAL_IDS = Object.freeze(Object.keys(MATERIALS));
  const emptyMaterials = () => Object.fromEntries(MATERIAL_IDS.map(id => [id,0]));
  const RECIPES = Object.freeze({
    forged_fang: { materials:{wolfFang:2}, scrap:4, quality:1, origin:'囁きの森' },
    fang_moon: { materials:{wolfFang:3}, scrap:6, quality:0, origin:'囁きの森', requiresBlueprint:true },
    shield: { materials:{watchIron:2}, scrap:4, quality:0, origin:'鐘なき塔' },
    shield_thorn: { materials:{watchIron:2,wolfFang:1}, scrap:6, quality:0, origin:'鐘なき塔と囁きの森', requiresBlueprint:true },
    bow: { materials:{marshFiber:2}, scrap:4, quality:0, origin:'星沈みの湿原' },
    bow_hunter: { materials:{marshFiber:3,wolfFang:1}, scrap:6, quality:0, origin:'星沈みの湿原と囁きの森', requiresBlueprint:true }
  });
  // These clients are simulated NPCs. This is NOT a networked player marketplace.
  const COMMISSIONS = Object.freeze({
    wood: { recipe:'forged_fang', requester:'森の斥候', outcome:'斥候が鍛えた短剣で獣道を切り開いた。', reward:6 },
    tower: { recipe:'shield', requester:'塔の見張り', outcome:'見張りが新しい盾で塔への道を守り抜いた。', reward:6 },
    fen: { recipe:'bow', requester:'湿原の案内人', outcome:'案内人が製作された弓で旅人の退路を確保した。', reward:6 }
  });
  const emptyCommission = () => ({ pending:null, completed:0, support:null, lastResult:null });
  const ENEMY_MATERIAL = Object.freeze({ wolf:'wolfFang', forest_hunter:'wolfFang', knight:'watchIron', wraith:'marshFiber' });
  const LOOT_CUES = {
    wood: ['枝の下に鋭い牙の跡がある。鍛冶師なら使えそうだ。', '霧の奥には、より大きな獣の牙が眠る。'],
    tower: ['朽ちた鐘に珍しい鉄の響きがある。', '鎧の残骸に、鍛ち直せる鐘鉄が混じっている。'],
    fen: ['水辺にしなやかな霧葦が群生している。', '奥の亡霊のまわりで、特別な霧葦が揺れる。'],
    crypt: ['王墓には灰冠の記憶が残る。', '王冠以外に武具はないが、帰還のための鉄片が見つかる。']
  };
  const ENEMIES = {
    wolf: { name: '茨牙の狼', art: 'wolf', hp: 16, archetype: '速攻型', patterns: [
      ['quick', 'heavy', 'open'],
      ['quick', 'quick', 'heavy', 'open'],
      ['quick', 'heavy', 'quick', 'open'],
    ], elitePatterns: [
      ['pounce', 'quick', 'open', 'heavy'],
      ['quick', 'pounce', 'heavy', 'open'],
      ['pounce', 'quick', 'pounce', 'open'],
    ] },
    forest_hunter: { name: '苔鎧の狩人', art: 'knight', hp: 18, archetype: '狩人型', patterns: [
      ['guard', 'quick', 'heavy', 'open'],
      ['quick', 'guard', 'heavy', 'quick', 'open'],
      ['guard', 'heavy', 'quick', 'guard', 'open'],
    ] },
    knight: { name: '鐘守の亡兵', hp: 20, archetype: '防御型', patterns: [
      ['guard', 'heavy', 'open', 'quick'],
      ['guard', 'quick', 'heavy', 'guard', 'open'],
      ['guard', 'heavy', 'quick', 'guard', 'heavy', 'open'],
    ] },
    wraith: { name: '沼灯の亡霊', hp: 17, archetype: '狩人型', patterns: [
      ['quick', 'quick', 'open', 'heavy'],
      ['quick', 'open', 'heavy', 'quick', 'guard'],
      ['quick', 'heavy', 'quick', 'guard', 'open'],
    ] },
    king: { name: '灰冠の騎士', hp: 27, archetype: '重装型', patterns: [
      ['guard', 'heavy', 'quick', 'open'],
      ['guard', 'quick', 'heavy', 'quick', 'open'],
      ['guard', 'heavy', 'quick', 'guard', 'heavy', 'open'],
    ] },
  };
  const INTENTS = {
    quick: { name: '薙ぎ払い', damage: 6, help: '横薙ぎ。防御で受け流せば反撃の好機。回避では半分受け、追撃できない。' },
    pounce: { name: '飛びかかり', damage: 10, help: '主だけの鋭い踏み込み。回避なら無傷と追撃、防御では少し削られる。' },
    heavy: { name: '大振り', damage: 12, help: '回避がおすすめ。防御だけでは削られる。' },
    guard: { name: '守りを固める', damage: 0, help: '攻撃を 3 軽減する。防御で気力を整える。' },
    open: { name: '体勢を崩している', damage: 0, help: '攻撃の好機。強撃なら大きく削れる。' },
    feint: { name: 'フェイント', damage: 4, help: '回避を誘う牽制。通常攻撃で先手を取れば技を潰して追撃できる。回避すると被弾。' },
    break: { name: '崩し', damage: 7, help: '守りを崩す一撃。通常攻撃で技を潰すか、回避する。防御すると崩される。' },
    intercept: { name: '迎撃', damage: 6, help: '強撃を待ち構える。通常攻撃へ切り替えるか、防御で整えられる。' },
    frenzy: { name: '窮鼠の一撃', damage: 8, help: '手負いの反撃。隙を見せたふりだ。回避なら無傷で追撃、防御なら軽減できる。' },
  };
  const copy = s => JSON.parse(JSON.stringify(s));
  function hydrateKnownRecord(value, defaultsFactory) {
    if (value === undefined) return defaultsFactory();
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
    return { ...defaultsFactory(), ...value };
  }
  const place = id => PLACES.find(p => p.id === id);
  function isRoadsideEvent(s, x = s?.expedition) {
    if (!x || x.stage !== 'path' || ![1, 3].includes(x.room)) return false;
    const placeIndex = PLACES.findIndex(p => p.id === x.place);
    return placeIndex >= 0 && (s.runs + x.depth + x.room + placeIndex) % 2 === 1;
  }
  const gearFamily = id => GEAR[id]?.family || id;
  const upgradeKey = id => UPGRADEABLE.includes(id) ? id : null;
  function weaponQuality(s, id = s.equipped) {
    const q = s?.qualities?.[id];
    return Number.isInteger(q) ? Math.max(-1, Math.min(3, q)) : 0;
  }
  // ADR 0012: only earned landmark control grants passive combat blessings.
  const LANDMARK_COMBAT_BLESSINGS = Object.freeze({
    'tokyo-tower': { attack: 1 },
    'osaka-castle': { defense: 1 }
  });
  function landmarkBlessings(s) {
    const owned = new Set(Array.isArray(s?.claimedLandmarks) ? s.claimedLandmarks : []);
    const active = Object.entries(LANDMARK_COMBAT_BLESSINGS)
      .filter(([id]) => owned.has(id)).map(([, bonus]) => bonus);
    return {
      attack: Math.max(0, ...active.map(b => b.attack || 0)),
      defense: Math.max(0, ...active.map(b => b.defense || 0))
    };
  }
  function weaponAttack(s, id = s.equipped, qualityOverride = null) {
    const gear = GEAR[id];
    if (!gear) return 0;
    const q = Number.isInteger(qualityOverride) ? Math.max(-1, Math.min(3, qualityOverride)) : weaponQuality(s, id);
    return Math.max(1, gear.attack + q);
  }
  const qualityLabel = q => `品質 ${q > 0 ? '+' : ''}${q}`;
  function rollQuality(s, x, id, salt = 0) {
    if (id === 'crown') return 0;
    const placeIndex = Math.max(0, PLACES.findIndex(p => p.id === x.place));
    const gearIndex = Math.max(0, Object.keys(GEAR).indexOf(id));
    const roll = ((s.runs * 37 + x.depth * 17 + x.room * 13 + placeIndex * 11 + gearIndex * 19 + x.gear.length * 23 + salt * 29) % 100 + 100) % 100;
    return QUALITY_STEPS.find(step => roll < step.max)?.quality ?? 0;
  }
  const startingCharacters = () => [
    { id:'traveler', name:'旅人', role:'adventurer', equipped:'rust', experience:0, skills:{} },
    { id:'smith', name:'見習い鍛冶師', role:'smith', equipped:'rust', experience:0, skills:{} },
    { id:'merchant', name:'行商人', role:'merchant', equipped:'rust', experience:0, skills:{} }
  ];
  const initial = () => ({ version: VERSION, mode: null, designs:{}, unlocked: ['wood'], cleared: [], owned: ['rust'], equipped: 'rust', qualities: emptyQualities(), scrap: 0, materials:emptyMaterials(), characters:startingCharacters(), activeCharacter:0, commission:emptyCommission(), level: 0, upgrades: emptyUpgrades(), runs: 0, victories: 0, grudge: null, maintenance: null, claimedLandmarks: [], ownedTools: [], forestCache: false, expedition: null, report: null, neighborhood:N.initial() });
  const maxHp = s => 30 + (Number.isInteger(s.level) ? s.level : 0) * 5 + (s.owned.includes('crown') ? 6 : 0) + (s.neighborhood?.buildings.includes('lodge') ? 4 : 0);
  function weaponLevel(s, id = s.equipped) {
    const legacy = LEGACY_UPGRADEABLE.has(id) && Number.isInteger(s?.level)
      ? Math.max(0, Math.min(4, s.level))
      : 0;
    const key = upgradeKey(id);
    const specific = key && Number.isInteger(s?.upgrades?.[key]) ? Math.max(0, Math.min(4, s.upgrades[key])) : 0;
    return Math.max(legacy, specific);
  }
  const upgradeCost = (s, id = s.equipped) => Math.max(2, (id === 'rust' && weaponLevel(s, id) === 0 ? 4 : 8 + weaponLevel(s, id) * 6) - (s.neighborhood?.buildings.includes('forge') ? 2 : 0));
  function combatProfile(s, id = s.equipped) {
    const gear = GEAR[id];
    const family = gearFamily(id);
    const level = weaponLevel(s, id);
    const p = {
      family,
      heavyBonus: 4 + (family === 'bow' || family === 'rust' ? level : 0),
      dodgeFocus: family === 'fang' ? 5 + level : 3,
      block: family === 'shield' ? 12 + Math.ceil(level / 2) : 9,
      counter: family === 'shield' ? 3 + Math.floor(level / 2) : 0,
      pierce: family === 'bow',
      heavyCost: 2,
      dodgeCost: 1,
      lowHpBonus: 0,
      openBonus: 0,
    };
    if (!gear) return p;
    if (gear.trait === 'bloodrush') p.lowHpBonus = 2;
    if (gear.trait === 'moonstep') { p.dodgeCost = 0; p.dodgeFocus = 4 + level; }
    if (gear.trait === 'thorn') { p.block -= 2; p.counter += 3; }
    if (gear.trait === 'oath') { p.block += 3; p.counter = 0; }
    if (gear.trait === 'hunter') p.openBonus = 3;
    if (gear.trait === 'recurve') { p.heavyCost = 1; p.pierce = false; p.heavyBonus = 3 + level; }
    return p;
  }
  function gearText(s, id, qualityOverride = null) {
    const gear = GEAR[id];
    if (!gear) return '';
    if (id === 'crown') return '持ち帰った証。すべての装備で最大体力 +6。';
    const p = combatProfile(s, id), attack = weaponAttack(s, id, qualityOverride);
    let text = '';
    if (p.family === 'fang') text = `攻撃 ${attack}。回避後の追撃 +${p.dodgeFocus}。`;
    else if (p.family === 'shield') text = `攻撃 ${attack}。防御で ${p.block} 軽減${p.counter ? `・${p.counter} 反撃` : ''}。`;
    else if (p.family === 'bow') text = `攻撃 ${attack}。強撃 ${attack + p.heavyBonus} / 気力 ${p.heavyCost}${p.pierce ? '・守りを貫通' : ''}。`;
    else text = `攻撃 ${attack}。強撃は気力 ${p.heavyCost} で ${attack + p.heavyBonus} ダメージ。`;
    if (gear.trait === 'bloodrush') text += ' 体力半分以下で攻撃 +2。';
    if (gear.trait === 'moonstep') text += ' 回避の気力消費 0。';
    if (gear.trait === 'thorn') text += ' 受けは薄いが反撃が強い。';
    if (gear.trait === 'oath') text += ' 反撃を捨てて受けに特化。';
    if (gear.trait === 'hunter') text += ' 敵が隙を見せた時、攻撃 +3。';
    if (gear.trait === 'recurve') text += ' 強撃が軽い代わりに守りは貫けない。';
    return text;
  }
  function enemyProfile(e) {
    const archetype = ENEMIES[e.kind]?.archetype || '不明';
    let trait = null;
    if (e.elite && e.depth >= 2) {
      if (e.kind === 'wolf') trait = { id: 'feral', name: '猛攻', help: '薙ぎ払いと大振りの威力 +2。' };
      else if (e.kind === 'knight' || e.kind === 'king') trait = { id: 'ironhide', name: '鉄皮', help: '通常攻撃を 2 軽減。強撃・貫通には無効。' };
      else if (e.kind === 'wraith') trait = { id: 'relentless', name: '執念', help: '攻撃行動の威力 +1。' };
    }
    return { archetype, trait };
  }
  const hash01 = (seed, t) => {
    let h = Math.imul((seed + 1) * 2654435761 ^ (t + 1) * 40503, 2246822519);
    h ^= h >>> 13; h = Math.imul(h, 3266489917); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
  function proceduralId(e, pattern) {
    if (e.turn === 0) return pattern[0];
    const pools = {
      wolf: ['quick', 'heavy', 'feint', 'open'],
      forest_hunter: ['guard', 'quick', 'feint', 'heavy', 'open'],
      knight: ['guard', 'heavy', 'break', 'intercept', 'quick', 'open'],
      wraith: ['quick', 'feint', 'heavy', 'guard', 'open'],
      king: ['guard', 'heavy', 'break', 'quick', 'open'],
    };
    const pool = pools[e.kind] || pattern;
    const seq = [pattern[0]];
    for (let t = 1; t <= e.turn; t++) {
      const prev = seq[t - 1];
      const prev2 = seq[t - 2];
      const sinceOpen = seq.length - 1 - seq.lastIndexOf('open');
      const weights = pool.map(id => {
        let w = 1.0;
        if (id === 'open') {
          if (prev === 'open' || (sinceOpen < 2 && seq.includes('open'))) w = 0;
          else if (prev === 'heavy' || prev === 'pounce') w = 2.5;
          else if (sinceOpen >= 3 || (!seq.includes('open') && t >= 3)) w = 3.0;
          else w = 0.4;
        }
        if (['heavy', 'pounce', 'guard', 'break', 'intercept'].includes(id) && id === prev) w = 0;
        if (id === prev && id === prev2) w = 0;
        return [id, w];
      });
      const total = weights.reduce((a, [, w]) => a + w, 0);
      let r = hash01(e.seed, t) * total, pick = weights[0][0];
      for (const [id, w] of weights) {
        if (w > 0 && r < w) { pick = id; break; }
        r -= w;
      }
      seq.push(pick);
    }
    return seq[e.turn];
  }
  const intent = e => {
    const enemy = ENEMIES[e.kind];
    const patterns = e.elite && enemy.elitePatterns ? enemy.elitePatterns : enemy.patterns;
    const pattern = patterns[Math.max(0, Math.min(2, e.depth - 1))];
    let id = Number.isInteger(e.seed) ? proceduralId(e, pattern) : pattern[e.turn % pattern.length];
    if (e.frenzy && id === 'open') id = 'frenzy';
    let damage = INTENTS[id].damage ? INTENTS[id].damage + e.depth - 1 + (e.elite ? 2 : 0) : 0;
    const trait = enemyProfile(e).trait?.id;
    if (damage && trait === 'feral') damage += 2;
    if (damage && trait === 'relentless') damage += 1;
    return { id, ...INTENTS[id], damage };
  };
  function lootCue(placeId, depth) {
    const cues = LOOT_CUES[placeId] || LOOT_CUES.crypt;
    if (depth <= 1) return '奥ほど希少素材の気配が濃い。命がけで持ち帰り、職人に託そう。';
    return cues[Math.min(cues.length - 1, depth - 2)];
  }
  function discover(s, id) {
    if (!place(id) || s.unlocked.includes(id)) return s;
    const n = copy(s); n.unlocked.push(id); return n;
  }
  function start(s, id) {
    if (s.activeCharacter !== 0 || s.expedition || !s.mode || !s.unlocked.includes(id) || !place(id) || (id === 'crypt' && s.cleared.length < 2)) return s;
    const n = copy(s); n.report = null; n.runs++;
    // Help earned through a past NPC commission is a one-expedition, same-region benefit.
    const supported = n.commission.support === id;
    // A cache built on a previous safe expedition makes the forest feel changed on revisit.
    const cached = id === 'wood' && Boolean(n.forestCache);
    const cachedScout = cached && n.forestCache === 'scout';
    const cachedTrail = cached && n.forestCache === 'trail';
    if (cached) n.forestCache = false;
    if (supported) n.commission.support = null;
    n.commission.lastResult = null;
    n.neighborhood = N.begin(n.neighborhood || N.migrate(n),id);
    const visitorGift = !supported && N.traveler(N.get(n.neighborhood,n.neighborhood.active));
    if (visitorGift) n.neighborhood = N.takeTraveler(n.neighborhood);
    const sharpened = n.maintenance === 'sharp' ? 3 : 0; n.maintenance = null;
    const grudge = n.grudge?.place === id && ENEMIES[n.grudge.enemy] ? { ...n.grudge, used: false } : null;
    const intro = [
      sharpened ? '研いだ刃はまだ鋭い。次の三戦、初撃が強くなる。' : null,
      grudge ? `敗走の記憶が残っている。${ENEMIES[grudge.enemy].name}への一撃に執念を乗せられる。` : null,
      supported ? `${COMMISSIONS[id].requester}の支援で薬草 +1。鍛冶師の納品が帰ってきた。` : null,
      visitorGift ? `${visitorGift.name}（架空NPC）の補給袋を受け取った。薬草 +1。ここからの一度限りの支援。` : null,
      cached ? (cachedScout ? '以前に残した偵察道具を回収。集中 +2。入口周辺の通常道を偵察済みにした。隠し道はまだ見えない。' : cachedTrail ? '以前に残した行軍食を回収。持久力 +2。今回は奥まで踏み込めそうだ。' : '以前の遠征で隠した補給箱を回収。薬草 +1。森に残した痕跡が役立った。') : null,
    ].filter(Boolean).join(' ') || '火はここで待っている。まずは足跡をたどろう。';
    // A recovered scout kit charts nearby ordinary trails before the first step.
    // Walls and deliberately hidden routes stay blocked; this changes planning,
    // not the field movement rules or secret discovery requirements.
    const scoutField = id === 'wood' && cachedScout ? F.initial() : null;
    if (scoutField) {
      const nearby = F.neighbors(F.START).flatMap(cell => [cell, ...F.neighbors(cell)]);
      for (const cell of nearby) {
        if (F.WALLS.includes(cell) || cell === F.SECRET || cell === F.LANTERN_PASS) continue;
        if (Math.floor(scoutField.seen / 2 ** cell) % 2 === 0) scoutField.seen += 2 ** cell;
      }
    }
    n.expedition = { place: id, depth: 1, room: 0, hp: maxHp(s), stamina: cachedTrail ? 5 : 3, focus: cachedScout ? 2 : 0, stagger: false, sharpened, sharpenedApplied: false, potions: (supported || visitorGift || (cached && !cachedScout && !cachedTrail)) ? 3 : 2, scrap: 0, materials:emptyMaterials(), gear: [], gearQuality: [], seals: [], grudge, enemy: null, stage: 'path', log: [intro], ...(id==='wood' ? {field:scoutField || F.initial()} : id==='tower' ? {tower:T.initial()} : id==='fen' ? {fen:M.initial()} : {}) };
    return n;
  }
  // A landmark expedition is bound to one *discovered* fantasy place by the UI.
  // Its conquest is awarded only after defeating the regional boss and returning alive.
  // Capture is separate from the old neighborhood's biome-wide territorial state.
  function startLandmark(s, biome, landmarkId) {
    if (typeof landmarkId !== 'string' || !/^[a-z][a-z0-9-]{1,63}$/.test(landmarkId)) return s;
    const n = start(s, biome);
    if (n === s) return s;
    n.expedition.landmarkId = landmarkId;
    if (n.claimedLandmarks?.includes(landmarkId) && n.expedition.potions < 3) {
      n.expedition.potions++;
      n.expedition.log.unshift('支配拠点の補給路。薬草 +1 を持って遠征へ。');
    }
    return n;
  }
  // One local trade creates a tangible expedition advantage without new save fields.
  // The selected district must actually contain the woodland herbalist's shop.
  function startWithLocalHerb(s) {
    const d = s?.neighborhood && N.get(s.neighborhood);
    if (!d || d.biome !== 'wood' || N.pointOfInterest(d)?.family !== 'shop' || s.scrap < LOCAL_HERB_COST) return s;
    const n = start(s, 'wood');
    if (n === s) return s;
    // Two separate assistance sources may overlap; never charge for a potion that cannot fit.
    if (n.expedition.potions >= 3) {
      n.expedition.log.unshift('地域の支援で薬草は十分。露店での追加購入は見送った。');
      return n;
    }
    n.scrap -= LOCAL_HERB_COST;
    n.expedition.potions = Math.min(3,n.expedition.potions+1);
    n.expedition.log.unshift('枝角の露店の薬師から、森の薬草を一束買った。鉄片 −2 / 今回の遠征の薬草 +1。');
    return n;
  }
  // A found shop opens a repeatable non-combat path to smithing materials.
  // No currency or items are minted by repeated map taps; trade uses banked scrap.
  function tradeLocalMaterial(s) {
    const d=s?.neighborhood && N.get(s.neighborhood);
    const item=d && REGIONAL_MATERIAL[d.biome];
    if (!s?.mode || s.expedition || s.report || !item || N.pointOfInterest(d)?.family!=='shop' ||
        s.scrap<LOCAL_MATERIAL_COST || s.materials[item]>=1e6) return s;
    const n=copy(s);
    n.scrap-=LOCAL_MATERIAL_COST;
    n.materials[item]++;
    return n;
  }
  // Following a newly revealed rumor is an OPTIONAL harder first fight;
  // the extra regional crafting material is at risk until a safe return.
  function startWithLocalClue(s) {
    const d=s?.neighborhood && N.get(s.neighborhood);
    if (!d || !REGIONAL_MATERIAL[d.biome] || N.pointOfInterest(d)?.family!=='event') return s;
    const n=start(s,d.biome);
    if (n===s) return s;
    if(d.biome==='tower'){
      // Enter the actual bell-and-guardian labyrinth, not an instant fight.
      n.expedition.tower.rumor=true;
      n.expedition.log=['鐘がないのに、石床の下から音がする。奥からは鎧の足音。隣の石床を進めば分かれ道に着く。'];
      return n;
    }
    encounter(n.expedition,true,n.runs);
    n.expedition.enemy.clue=true;
    n.expedition.enemy.maxHp+=4;
    n.expedition.enemy.hp+=4;
    n.expedition.log=[`「${N.pointOfInterest(d).name}」の手掛かりを追った。敵は強いが、討伐すれば${MATERIALS[REGIONAL_MATERIAL[d.biome]].name}をさらに1つ得る。生還で確定。`];
    return n;
  }
  // The resolved bell only changes its original coarse district. The newly arrived
  // bell keeper offers a voluntary tactical lead before a later expedition.
  // Use existing focus rather than a new timed buff/save field.
  function startWithBellSignal(s) {
    const d = s?.neighborhood && N.get(s.neighborhood);
    if (!d || d.id !== s.designs?.shield_thorn || d.biome !== 'tower' ||
        N.pointOfInterest(d)?.family !== 'event') return s;
    const n = start(s,'tower');
    if (n === s) return s;
    n.expedition.focus = 3;
    n.expedition.log.unshift('修復された鐘が鳴る。鐘守の弟子・ユノの合図で、最初の攻撃に集中 +3。');
    return n;
  }
  function encounter(x, risky, runs = 0) {
    const elite = x.room === 4;
    const kind = x.place === 'wood' && x.room === 2 ? 'forest_hunter' : place(x.place).enemy;
    const hp = ENEMIES[kind].hp + (x.depth - 1) * 5 + (elite ? 6 : 0) + (risky ? 3 : 0);
    x.enemy = { kind, hp, maxHp: hp, turn: 0, depth: x.depth, elite, risky };
    if (x.room > 0 && !elite) x.enemy.seed = Math.abs(runs * 7919 + x.depth * 131 + x.room * 17 + (risky ? 5 : 0)) % 99991;
    x.stage = 'fight'; x.stamina = Math.max(2, x.stamina); x.stagger = false; x.sharpenedApplied = false;
    const profile = enemyProfile(x.enemy);
    x.log = [elite ? `土地の主が、帰り道を塞いだ。${profile.trait ? `《${profile.trait.name}》の気配。` : ''}` : risky ? '宝の気配を追った。獲物も、こちらを見ている。' : '足音が止んだ。敵の構えをよく見よう。'];
  }
  function finish(s, died) {
    const x = s.expedition;
    let completedHere = false;
    const gearQuality = Array.isArray(x.gearQuality) ? [...x.gearQuality] : [];
    while (gearQuality.length < x.gear.length) gearQuality.push(0);
    s.report = { died, place: x.place, depth: x.depth, scrap: x.scrap, gear: [...x.gear], gearQuality: [...gearQuality], materials:{...emptyMaterials(),...(x.materials||{})}, newGear: [], duplicates: [], hp: x.hp, cleared: [...x.seals], defeatedBy: died && x.enemy ? x.enemy.kind : null, ...(x.landmarkId ? {landmarkId:x.landmarkId} : {}) };
    if (died && x.enemy) s.grudge = { place: x.place, enemy: x.enemy.kind };
    // A survivor remembers what the footprints taught them; no generic XP grind.
    if (!died && x.place === 'wood' && x.field?.tracks && !s.characters[0].skills.trailReading) {
      s.characters[0].skills.trailReading = true;
      s.report.newSkill = 'trailReading';
    }
    // The moonlit trail's blueprint is carried at risk until safe return.
    if (!died && x.place === 'wood' && x.foundDesign === 'fang_moon' && !s.designs.fang_moon) {
      s.designs.fang_moon = 'wood';
      s.report.newDesign = 'fang_moon';
    }
    // The old wetland causeway yields a different bow technique, not a ready-made weapon.
    if (!died && x.place === 'fen' && x.foundDesign === 'bow_hunter' && !s.designs.bow_hunter) {
      s.designs.bow_hunter = 'fen';
      s.report.newDesign = 'bow_hunter';
    }
    // A found design is still carried loot; only a safe return teaches the smith.
    if (!died && x.foundDesign === 'shield_thorn' && !s.designs.shield_thorn) {
      const origin = N.get(s.neighborhood,s.neighborhood.active);
      if (origin?.biome === 'tower' && N.pointOfInterest(origin)?.family === 'event') {
        s.designs.shield_thorn = origin.id;
        s.report.newDesign = 'shield_thorn';
      }
    }
    if (!died) {
      s.scrap += x.scrap;
      for (const id of MATERIAL_IDS) s.materials[id] += x.materials?.[id] ?? 0;
      const newGear = [];
      const duplicates = [];
      for (let i = 0; i < x.gear.length; i++) {
        const id = x.gear[i], quality = Number.isInteger(gearQuality[i]) ? gearQuality[i] : 0;
        if (id === 'crown') {
          if (!s.owned.includes(id)) { s.owned.push(id); s.qualities[id] = 0; newGear.push(id); }
          continue;
        }
        if (!s.owned.includes(id)) {
          s.owned.push(id); s.qualities[id] = quality; newGear.push(id);
        } else {
          duplicates.push({ id, quality, decision: null });
        }
      }
      // The NPC's report reaches camp only after a safe return to the supplied region.
      if (s.commission.pending === x.place && COMMISSIONS[x.place] && (x.room > 0 || x.stage === 'cleared')) {
        const job = COMMISSIONS[x.place];
        s.commission.pending = null;
        completedHere = true;
        s.commission.completed++;
        s.commission.support = x.place;
        s.commission.lastResult = x.place;
        s.scrap += job.reward;
      }
      s.report.newGear = [...new Set(newGear)];
      s.report.duplicates = duplicates;
      s.cleared = [...new Set([...s.cleared, ...x.seals])]; s.victories++; s.maintenance = 'ready';
      // Landmarks are claimed individually and only after boss victory + safe return.
      if (x.landmarkId && x.seals.includes(x.place)) {
        s.claimedLandmarks = [...new Set([...(s.claimedLandmarks || []), x.landmarkId])];
      }
    }
    s.neighborhood = N.settle(s.neighborhood || N.migrate(s),x,died,completedHere);
    s.expedition = null;
    return s;
  }
  // New adventures yield raw resources; legacy in-progress gear is still honored by finish().
  function victory(s) {
    const x = s.expedition, e = x.enemy;
    if (!x.materials) x.materials = emptyMaterials(); // Older combat fixtures.
    x.materials = {...emptyMaterials(),...x.materials};
    if (!Array.isArray(x.gearQuality)) x.gearQuality = [];
    while (x.gearQuality.length < x.gear.length) x.gearQuality.push(0);
    const loot = (e.elite ? 5 : 2) * x.depth + (e.risky ? 3 : 0);
    x.scrap += loot;
    x.log.push(`討伐。鉄片を ${loot} 個、背嚢へ。生還するまで確定しない。`);
    const materialId = ENEMY_MATERIAL[e.kind];
    if (e.clue && x.place === 'tower' && x.room === 0 && !s.designs.shield_thorn) {
      x.foundDesign = 'shield_thorn';
      x.log.push('鳴らない鐘の刻：亡兵の盾から「返し棘の盾」の製法を発見！ 生還するまで設計図は失う危険がある。');
    }
    if (materialId) {
      const active = N.get(s.neighborhood,s.neighborhood.active);
      const aided = x.room === 0 && active?.aided && active.biome === x.place;
      const amount = e.elite ? Math.min(3,x.depth+1) : 1;
      x.materials[materialId] += amount + (aided ? 1 : 0) + (e.clue ? 1 : 0);
      if (e.clue) x.log.push(`土地の噂を追い当てた！ ${MATERIALS[materialId].name} +1。生還まで未確定。`);
      if (aided) x.log.push(`${N.trace(active).name}の採集路。最初の戦利品に${MATERIALS[materialId].name} +1。生還するまで未確定。`);
      x.log.push(`${MATERIALS[materialId].name} +${amount}。装備そのものは落ちない。素材を持ち帰って鍛冶師に託そう。`);
    }
    if (e.elite) {
      if (x.depth === 1 && x.place === 'crypt') {
        if (x.gear.includes('crown') || s.owned.includes('crown')) {
          x.scrap += 4;
          x.log.push('灰の王冠はすでに持ち帰った。新たな鉄片 +4。');
        } else {
          x.gear.push('crown'); x.gearQuality.push(0);
          x.log.push('灰の王冠を見つけた。これは装備ではなく、旅の到達を記す遺物だ。');
        }
      } else if (!materialId) {
        x.scrap += 4;
        x.log.push('古い武具はもう使えない。鉄片 +4。');
      }
      x.seals.push(x.place); x.stage = 'cleared';
    } else if (x.place==='fen' && x.depth===1 && x.room===0 && x.fen
        && e.kind==='wraith' && x.fen.pos===M.WRAITH) {
      x.fen.wraith=true;
      x.stage='path';
      x.log.unshift('水面の亡霊は霧に溶けた。浅瀬にも帰路にも、まだ歩ける道がある。');
    } else if (x.place==='tower' && x.depth===1 && x.room===0 && x.tower
        && e.kind==='knight' && x.tower.pos===T.GUARD) {
      x.tower.guard=true;
      x.stage='path';
      // Keep the secret room a discovery, not an unsolicited victory spoiler.
      const mystery=x.tower.relic
        ? '背嚢の素材を持ち帰るか、上階へ進むか。'
        : x.tower.open
          ? '見つけた隠し階段の奥も、まだ調べられる。'
          : x.tower.echo
            ? 'さっきの鐘の反響は、まだ石壁の向こうから聞こえる。'
            : 'どこからか鐘に似た音が聞こえる。';
      x.log.unshift('塔の番人が退いた。上階への階段が開いた。'+mystery);
    } else if (x.place==='wood' && x.depth===1 && x.room===0 && x.field
        && e.kind==='wolf' && (x.field.pos===F.DEN || x.field.pos===F.EXIT)) {
      // This wolf belongs to the physical forest scene, not the legacy five-fight
      // corridor. The player returns to the SAME explored field with earned loot.
      // Older saves with an already-started gate wolf fight are also supported.
      x.field.wolf=true;
      x.stage='path';
      x.log.unshift('狼は倒れた。森に静けさが戻る。宝箱を探すもよし、石門から帰るもよし。');
    } else { x.room++; x.stage = 'path'; }
    x.enemy = null; x.stagger = false; x.focus = 0;
  }
  function attackPreview(s, action) {
    const x = s.expedition;
    if (!x?.enemy || !['strike', 'heavy'].includes(action)) return 0;
    const e = x.enemy, next = api.intent(e), p = combatProfile(s);
    let damage = weaponAttack(s, s.equipped) + landmarkBlessings(s).attack + x.focus + (action === 'heavy' ? p.heavyBonus : 0);
    if (x.sharpened > 0 && !x.sharpenedApplied) damage += 3;
    if (x.grudge && !x.grudge.used && x.grudge.enemy === e.kind) damage += 3;
    if (x.stagger) damage += weaponAttack(s, s.equipped);
    if (p.lowHpBonus && x.hp <= Math.ceil(maxHp(s) / 2)) damage += p.lowHpBonus;
    if (p.openBonus && next.id === 'open') damage += p.openBonus;
    if (action === 'heavy' && next.id === 'open') damage += 5;
    if (next.id === 'guard' && !(p.pierce && action === 'heavy')) damage = Math.max(0, damage - 3);
    if (enemyProfile(e).trait?.id === 'ironhide' && action === 'strike' && !p.pierce) damage = Math.max(0, damage - 2);
    return damage;
  }
  function act(s, action) {
    const n = copy(s), x = n.expedition;
    if (!x) return s;
    if (action === 'return' && x.stage !== 'fight') return finish(n, false);
    if (action === 'heal' && x.potions > 0 && x.hp < maxHp(n)) {
      x.potions--; const healed = Math.min(12, maxHp(n) - x.hp); x.hp += healed;
      x.log = [`薬草で体力 +${healed}。${x.stage === 'fight' ? '使う間に敵が動く。' : '息を整えた。'}`];
      if (x.stage !== 'fight') return n;
    } else if (x.stage === 'cleared' && action === 'deeper' && x.depth < 3) {
      x.depth++; x.room = 0; x.stage = 'path'; x.log = [`さらに深く。${lootCue(x.place, x.depth)}`]; return n;
    } else if (x.stage === 'path') {
      // ADR 0013: the crafted lamp enables a deliberate, saved-in-expedition
      // investigation on an ordinary forest tile. Never uncover the secret,
      // bypass forest skills, or reveal any hidden tile from the tool alone.
      if(action==='lantern-examine' && x.place==='wood' && x.depth===1 &&
        x.room===0 && x.field?.pos===F.TRACKS && !x.field.lanternClue &&
        !x.field.tracksRisk && n.ownedTools?.includes(SCOUT_LANTERN.id)){
        x.field.lanternClue=true;
        const scrap=Math.max(0,Math.min(2,1000-x.scrap));
        x.scrap+=scrap;
        x.log=[`斥候の灯で霧を照らすと、古い倒木の方から青白い反射が返った。根元に鉄片 +${scrap}。奥の道は自分の目で調べよう。生還まで背嚢の中だ。`];
        return n;
      }
      // The new northern shortcut hides a one-time salvage choice. The bag is
      // still at risk until the explorer returns alive.
      if((action==='forest-passage-salvage'||action==='forest-passage-careful') && x.place==='wood' && x.depth===1 &&
        x.room===0 && x.field?.pos===F.LANTERN_PASS && x.field.lanternPassage &&
        !x.field.passageSalvaged && x.materials.wolfFang<1000000 &&
        (action==='forest-passage-careful' ? x.potions>0 : x.hp>4)){
        if(action==='forest-passage-careful')x.potions--;
        else x.hp-=4;
        x.materials.wolfFang+=1;
        x.field.passageSalvaged=true;
        x.log=[action==='forest-passage-careful' ? '薬草を使って傷を防ぎ、根元から狼牙 +1。薬草 −1。生還まで未確定。' : '北の抜け道の崩れた根を掘り返した。体力 −4、狼牙 +1。生還するまで背嚢の中だ。'];
        return n;
      }
      // A second decision after salvaging: leave safely or spend health to
      // recover additional iron from the newly exposed roots.
      if((action==='forest-passage-deeper'||action==='forest-passage-careful-iron'||action==='forest-passage-herbal-iron'||action==='forest-passage-leave') &&
        x.place==='wood' && x.depth===1 && x.room===0 &&
        x.field?.pos===F.LANTERN_PASS && x.field.passageSalvaged &&
        !x.field.passageFollowup){
        if(action==='forest-passage-deeper'){
          if(x.hp<=3)return s;
          x.hp-=3;
          x.scrap=Math.min(1000,x.scrap+4);
          x.log=['さらに根の奥へ手を伸ばした。体力 −3、鉄片を最大4個回収。生還まで未確定。'];
        }else if(action==='forest-passage-herbal-iron'){
          if(x.potions<1 || x.scrap>994)return s;
          x.potions--;
          const found=Math.min(6,1000-x.scrap);
          x.scrap+=found;
          x.log=[`薬草の香りで根元の虫を遠ざけ、鉄片 +${found} を回収。薬草 −1、体力消費なし。生還まで未確定。`];
        }else if(action==='forest-passage-careful-iron'){
          if(x.focus<2)return s;
          x.focus-=2;
          const found=Math.min(2,1000-x.scrap);
          x.scrap+=found;
          x.log=[`集中して根の隙間から鉄片 +${found} を拾った。集中 −2、体力消費なし。生還まで未確定。`];
        }else{
          x.log=['崩れた根をそれ以上掘らず、戦利品を守って引き返すことにした。'];
        }
        x.field.passageFollowup=true;
        return n;
      }
      // Leave a tangible trace in the forest. The cache is consumed on the next
      // forest departure, not on death or a reload at camp.
      if((action==='forest-passage-build-cache' || action==='forest-passage-build-scout-cache' || action==='forest-passage-build-trail-cache') && x.place==='wood' && x.depth===1 &&
        x.room===0 && x.stage==='path' && x.field?.pos===F.LANTERN_PASS &&
        x.field.passageSpoorDone && !n.forestCache && x.scrap >= (action==='forest-passage-build-trail-cache' ? 5 : action==='forest-passage-build-scout-cache' ? 4 : 3)){
        const scout = action==='forest-passage-build-scout-cache';
        const trail = action==='forest-passage-build-trail-cache';
        x.scrap -= trail ? 5 : scout ? 4 : 3;
        n.forestCache = trail ? 'trail' : scout ? 'scout' : true;
        x.log=[trail ? '鉄片5個で行軍食を封じた。次の森の遠征で持久力 +2。生還せずとも残る。' : scout ? '鉄片4個で偵察道具を隠した。次の森の遠征で集中 +2。生還せずとも残る。' : '鉄片3個で北の抜け道に補給箱を隠した。次の森の遠征で薬草 +1。生還せずとも補給箱は残る。'];
        return n;
      }
      // Final optional gamble; rewards are unconfirmed until safe return.
      if((action==='forest-passage-spoor'||action==='forest-passage-spoor-careful'||action==='forest-passage-spoor-scout'||action==='forest-passage-spoor-trap'||action==='forest-passage-spoor-bait'||action==='forest-passage-spoor-rest'||action==='forest-passage-spoor-herb'||action==='forest-passage-spoor-ambush'||action==='forest-passage-spoor-cache'||action==='forest-passage-spoor-leave') && x.place==='wood' && x.depth===1 && x.room===0 && x.field?.pos===F.LANTERN_PASS && x.field.passageFollowup && !x.field.passageSpoorDone){
        if(action==='forest-passage-spoor-rest'){
          // Spend uncertain iron on a temporary shelter: survival now versus crafting later.
          if(x.scrap<4 || x.hp>=maxHp(s))return s;
          x.scrap-=4;
          const healed=Math.min(8,maxHp(s)-x.hp);
          x.hp+=healed;
          x.log=[`鉄片4個で風除けを組み、体力を ${healed} 回復した。残りの素材は生還まで未確定。`];
        }else if(action==='forest-passage-spoor-herb'){
          // Spend a fang to retrieve medicinal plants: keep exploring or bank the fang.
          if(x.materials.wolfFang<1 || x.potions>=3)return s;
          x.materials.wolfFang--;
          const found=Math.min(2,3-x.potions);
          x.potions+=found;
          x.log=[`狼牙を目印に獣道の薬草群生地を見つけた。狼牙 −1、薬草 +${found}。追跡はここで終了。`];
        }else if(action==='forest-passage-spoor-trap'){
          // Convert carried, still-at-risk iron into a snare rather than losing health.
          if(x.scrap<3 || x.materials.wolfFang>=1000000)return s;
          x.scrap-=3;
          x.materials.wolfFang++;
          x.log=['拾った鉄片3個で獣道に罠を仕掛け、落ちた狼牙を1個回収した。体力は温存。素材は生還まで未確定。'];
        }else if(action==='forest-passage-spoor-bait'){
          // Trade one unconfirmed fang for extra smithing iron: a genuine
          // choice between weapon material and route-building material.
          if(x.materials.wolfFang<1 || x.scrap>994)return s;
          x.materials.wolfFang--;
          x.scrap+=5;
          x.log=['狼牙1個を囮にして獣を誘い出し、巣の鉄片5個を拾った。生還するまで素材は未確定。'];
        }else if(action==='forest-passage-spoor-ambush'){
          // A costly mixed-resource gamble: more fang for smithing, less iron and health for the return.
          if(x.hp<=3 || x.scrap<2 || x.materials.wolfFang>999997)return s;
          x.hp-=3; x.scrap-=2; x.materials.wolfFang+=2;
          x.log=['鉄片2個で音の出る罠を作り、獣が逸れた隙に狼牙2個を回収。体力 −3。生還まで未確定。'];
        }else if(action==='forest-passage-spoor-cache'){
          // A risky detour with a distinct reward: recover a rare regional material
          // rather than converting iron and fangs again. Nothing is banked until return.
          if(x.hp<=6 || x.materials.marshFiber>=1000000)return s;
          x.hp-=6;
          x.materials.marshFiber++;
          x.log=['獣道を外れて苔の洞を探り、霧葦 +1 を発見。体力 −6。生還まで失う危険がある。'];
        }else if(action==='forest-passage-spoor-scout'){
          if(x.focus<3 || x.materials.wolfFang>=1000000)return s;
          x.focus-=3;
          x.materials.wolfFang++;
          x.log=['足跡の乱れを読み、獣に近づかず落ちた狼牙を回収した。集中 −3、狼牙 +1。生還まで未確定。'];
        }else if(action==='forest-passage-spoor'||action==='forest-passage-spoor-careful'){
          const careful=action==='forest-passage-spoor-careful';
          if(x.hp<=(careful?2:5) || (careful&&x.potions<1) || x.materials.wolfFang>999997)return s;
          x.hp-=careful?2:5;
          if(careful)x.potions--;
          x.materials.wolfFang+=2;
          x.log=[careful?'薬草で獣の気配を消して獣道を追った。薬草 −1、体力 −2、狼牙 +2。生還まで未確定。':'獣道へ踏み込んだ。体力 −5、狼牙 +2。生還まで未確定。'];
        }else x.log=['獣道を追わず、戦利品を守って引き返した。'];
        x.field.passageSpoorDone=true; return n;
      }
      // The discovered stone ring presents a one-time, player-controlled
      // choice: preserve the current expedition or risk health for smithing loot.
      if ((action==='forest-glade-rest'||action==='forest-glade-excavate'||action==='forest-glade-moss'||action==='forest-glade-waymark'||action==='forest-glade-ritual'||action==='forest-glade-trial'||action==='forest-glade-barter'||action==='forest-glade-omen') &&
          x.place==='wood' && x.depth===1 && x.room===0 &&
          x.field?.pos===F.GLADE && x.field.glade && !x.field.gladeChoice) {
        if(action==='forest-glade-trial'){
          // A risky two-stage expedition choice: opening the sealed hollow
          // commits this stone-ring visit, but the reward can still be declined.
          if(x.hp<=3)return s;
          x.hp-=3;
          x.field.gladeTrial=true;
          x.log=['石環の封印をこじ開けた。体力 −3。奥に鉄片が光る。さらに傷を負って回収するか、ここで諦めるか。'];
          x.field.gladeChoice=true;
          return n;
        }else if(action==='forest-glade-ritual'){
          // A one-time tactical trade: sacrifice a healing potion to prepare for the next fight.
          if(x.potions<1 || (x.focus>=5 && x.stamina>=5))return s;
          x.potions--;
          x.focus=Math.min(5,x.focus+3);
          x.stamina=Math.min(5,x.stamina+2);
          x.log=['石環に薬草を捧げ、戦いに備えた。薬草 −1、集中 +3、持久力 +2。回復薬を残すか、次の戦闘に賭けるか。'];
        }else if(action==='forest-glade-waymark'){
          // A visible choice with a consequence on the next expedition, not another loot trade.
          if(n.forestCache || x.scrap<4)return s;
          x.scrap-=4;
          n.forestCache='scout';
          x.log=['石環に偵察の道標を残した。鉄片 −4。次の森への出発時に入口付近の通常道を先に見渡し、集中 +2。倒れても道標は残る。'];
        }else if(action==='forest-glade-moss'){
          // A rare cross-region ingredient rewards returning alive rather than fighting.
          if(x.hp<=4 || x.materials.marshFiber>=1000000)return s;
          x.hp-=4;
          x.materials.marshFiber++;
          x.log=['石環の裏にある湿った裂け目を調べ、霧葦 +1 を採集。体力 −4。生還できなければ失う。'];
        }else if(action==='forest-glade-omen'){
          if(x.scrap<2 || x.focus>=3)return s;
          x.scrap-=2;
          x.focus=3;
          x.log=['石環に鉄片2個を供え、次の戦いに備えて敵の気配を読む。集中が3になった。遠征中の一度きりの選択だ。'];
        }else if(action==='forest-glade-barter'){
          if(x.materials.wolfFang<1 || x.scrap>994)return s;
          x.materials.wolfFang--;
          x.scrap+=5;
          x.log=['石環の祭壇に狼牙を供え、埋もれた鉄片 +5 を得た。どちらの素材も生還までは背嚢の中だ。'];
        }else if(action==='forest-glade-rest'){
          if(x.scrap<3 || x.hp>=maxHp(n))return s;
          x.scrap-=3;
          const healed=Math.min(12,maxHp(n)-x.hp);
          x.hp+=healed;
          x.log=[`石環の苔に鉄片3個を供え、体力 +${healed}。深追いせず、生還の可能性を高めた。`];
        }else if(action==='forest-glade-excavate'){
          if(x.hp<=5 || x.materials.wolfFang>=1000000)return s;
          x.hp-=5;
          x.materials.wolfFang++;
          x.log=['石環の根を掘り起こし、古い狼牙 +1 を発見。体力 −5。生還できなければ失う。'];
        }else return s;
        x.field.gladeChoice=true;
        return n;
      }
      // The second step is optional: a player may cut losses and return alive.
      if((action==='forest-glade-trial-claim'||action==='forest-glade-trial-herb'||action==='forest-glade-trial-focus'||action==='forest-glade-trial-leave') &&
        x.place==='wood' && x.depth===1 && x.room===0 &&
        x.field?.pos===F.GLADE && x.field.gladeTrial && !x.field.gladeTrialDone){
        if(action==='forest-glade-trial-claim'){
          if(x.hp<=4 || x.scrap>993)return s;
          x.hp-=4;
          x.scrap+=6;
          x.log=['封印の奥から鉄片 +6 を回収。体力 −4。帰還できなければ失う。'];
        }else if(action==='forest-glade-trial-herb'){
          if(x.potions<1 || x.scrap>995)return s;
          x.potions--;
          x.scrap+=4;
          x.log=['薬草で傷を防ぎながら封印の奥から鉄片 +4 を回収。薬草 −1。生還できなければ鉄片は失う。'];
        }else if(action==='forest-glade-trial-focus'){
          // Spend combat readiness rather than healing or health to salvage safely.
          if(x.focus<2 || x.scrap>996)return s;
          x.focus-=2;
          x.scrap+=3;
          x.log=['石の継ぎ目を見極め、集中 −2 で鉄片 +3 を安全に回収。次の戦闘の備えを失うが体力は守れた。生還で確定。'];
        }else x.log=['石環の奥の鉄片を諦めた。残った体力で生還を目指す。'];
        x.field.gladeTrialDone=true;
        return n;
      }
      // ADR 0015: the thorn search and lantern investigation are exclusive.
      // Both rewards remain provisional until a genuine safe return.
      if(action==='forest-tracks-risk' && x.place==='wood' && x.depth===1 &&
        x.room===0 && x.field?.pos===F.TRACKS && x.field.tracks &&
        !x.field.tracksRisk && !x.field.lanternClue &&
        x.hp>4 && x.materials.wolfFang<1000000){
        x.hp-=4;
        x.materials.wolfFang++;
        x.field.tracksRisk=true;
        x.log=['獣の足跡を追って棘の茂みに踏み込んだ。体力 −4。古い獣骨から狼牙 +1 を拾った。生還まで失う危険がある。'];
        return n;
      }
      // The tracks offer a second-stage, optional expedition gamble. Rewards
      // remain in the expedition bag and are only banked on safe return.
      if (action.startsWith('forest-forage-') && x.place==='wood' && x.depth===1 &&
          x.room===0 && x.field?.pos===F.TRACKS && x.field.tracks &&
          !x.field.tracksRisk && !x.field.lanternClue &&
          !x.field.foragingDone) {
        const stage=x.field.foragingStage||0;
        if(action==='forest-forage-retreat'){
          x.field.foragingDone=true;
          x.log=['棘の奥を諦め、今ある戦利品を守ることにした。帰還するか別の道を探そう。'];
          return n;
        }
        if(action==='forest-forage-herbs' && stage===0 && x.potions<3){
          const gained=Math.min(2,3-x.potions);
          x.potions+=gained; x.field.foragingDone=true;
          x.log=[`安全な茂みで薬草 +${gained}。奥の鉱脈は見送った。`];
          return n;
        }
        if(action==='forest-forage-press' && x.hp>3 && stage<2){
          x.hp-=3; x.field.foragingStage=stage+1;
          if(stage===1){
            const gained=Math.min(6,Math.max(0,1000-x.scrap));
            x.scrap+=gained; x.field.foragingDone=true;
            x.log=[`二度目の棘を越え、鉱脈から鉄片 +${gained}。体力 −3。生還まで未確定。`];
          }else x.log=['棘を越えて鉱脈を見つけた。体力 −3。ここで掘るか、さらに奥へ進むか、引き返すか。'];
          return n;
        }
        // Sacrifice one healing herb to pad the ore bag: a safer but costly extraction.
        if(action==='forest-forage-pad' && stage===1 && x.potions>0){
          x.potions-=1;
          const gained=Math.min(5,Math.max(0,1000-x.scrap));
          x.scrap+=gained; x.field.foragingDone=true;
          x.log=[`薬草を緩衝材に使い、体力を減らさず鉄片 +${gained} を回収。薬草 −1。生還まで未確定。`];
          return n;
        }
        if(action==='forest-forage-extract' && stage===1){
          const gained=Math.min(3,Math.max(0,1000-x.scrap));
          x.scrap+=gained; x.field.foragingDone=true;
          x.log=[`浅い鉱脈から鉄片 +${gained}。生還すれば製作に使える。`];
          return n;
        }
      }
      // A voluntary listening action reveals a risk clue without moving or starting combat.
      if (action === 'tower-listen' && x.place === 'tower' && x.depth === 1 &&
          x.room === 0 && x.tower && x.tower.pos === 19 &&
          !x.tower.guard && !x.tower.listened) {
        // Earn one tactical clue, not repeatable loot or a free combat buff.
        x.tower.listened = true;
        x.log = ['耳を澄ますと、鎧の足音が止み、盾を据える音がした。姿はまだ見えないが、初手は守りを固めそうだ。強撃で攻めるか、戦利品を持ち帰るか。'];
        return n;
      }
      // The collapsed stair offers combat preparation or at-risk smithing material.
      if ((action === 'tower-cache-focus' || action === 'tower-cache-iron') &&
          x.place === 'tower' && x.depth === 1 && x.room === 0 && x.tower &&
          x.tower.pos === T.CACHE && !x.tower.cache) {
        // Do not consume the one-shot cache for a focus boost that cannot help.
        if (action === 'tower-cache-focus' && x.focus >= 3) return s;
        if (action === 'tower-cache-iron') {
          if (x.hp <= 2 || x.materials.watchIron >= 1000000) return s;
          x.hp -= 2;
          x.materials.watchIron += 1;
          x.log = ['崩れた石をこじ開け、鐘鉄 +1 を拾った。体力 −2。生還するまで素材は背嚢の中だ。'];
        } else {
          x.focus = Math.max(3, x.focus);
          x.log = ['鐘鉄の採掘は諦め、古い兵士の訓練刻印を読み解いた。集中を3以上に整えた。崩れた石段からはもう素材を取れない。'];
        }
        x.tower.cache = true;
        return n;
      }
      // A learned exploration skill is an intentional action, not just an
      // invisible condition on terrain. Scope it to meaningful clues, so the
      // player never has to press "scan" on every tile.
      if (action === 'skill-trail-read' || action === 'field-follow-trail') {
        if (x.depth !== 1 || x.room !== 0 ||
            n.activeCharacter !== 0 || !n.characters[0].skills?.trailReading) return s;
        if (x.place === 'wood' && x.field) {
          if (x.field.pos === 22 && !n.designs.fang_moon && !x.foundDesign) {
            x.foundDesign = 'fang_moon';
            x.log = ['《獣道読み》発動！ 古い足跡を辿ると、落ち葉の下から小さな隠し包みを発見。月影の短剣の製法だ。生還して鍛冶師に渡そう。'];
            return n;
          }
          // Reusable tactical knowledge: a deliberate read beside the living
          // wolf helps prepare one strike, but cannot stack or be farmed.
          if (action === 'skill-trail-read' && !x.field.wolf &&
              F.wolfAwareness(x.field) === 'alert' && x.focus < 3) {
            x.focus = 3;
            x.log = ['《獣道読み》発動！ 爪跡と足運びから狼の間合いを見切った。集中 +3。巣穴へ踏み込めば先手を狙える。別の道へ引き返すこともできる。'];
            return n;
          }
        }
        if (action === 'skill-trail-read' && x.place === 'fen' && x.fen) {
          const opened = M.uncover(x.fen, M.CAUSEWAY, true);
          if (opened) {
            x.fen = opened;
            x.log = ['《獣道読み》発動！ 水面に消える足跡を追うと、泥の下から古い踏み石が現れた！ 体力を削る浅瀬を通らず、星の祭壇へ歩いて渡れる。'];
            return n;
          }
        }
        return s;
      }
      // A real first-room terrain choice. Only ONE adjacent step per tap;
      // touching a covered non-adjacent tile never teleports the character.
      if (x.place === 'fen' && x.depth===1 && x.room===0 && x.fen
          && action.startsWith('fen-step:')) {
        const to=Number(action.slice('fen-step:'.length));
        const trailReading=n.characters[0].skills?.trailReading===true;
        const opened=M.uncover(x.fen,to,trailReading);
        if(opened){
          x.fen=opened;
          x.log=to===M.CAUSEWAY
            ? ['《獣道読み》で水面に消える足跡を追うと、泥の下から古い踏み石が現れた！ この道なら冷たい浅瀬を渡らずに星の祭壇へ行ける。']
            : ['葦の下を流れる水音に耳を澄ます。浮かぶ石を押すと、星明かりへ続く浅瀬が姿を現した。渡れば体力 −3。'];
          return n;
        }
        const from=x.fen.pos;
        // First contact is an earned, safe observation. A second deliberate
        // tap starts combat; neither tap can bypass adjacency or hidden fog.
        if(to===M.WRAITH&&!x.fen.wraith&&!x.fen.scouted&&M.canMove(x.fen,to)){
          x.fen={...x.fen,scouted:true};
          x.log=['水面の波紋が先に走った。亡霊の初手は速い薙ぎ払い。防御で受け流せば反撃の好機になる。今なら素材を持って生還できる。もう一度青白い影を選べば戦闘。'];
          return n;
        }
        const next=M.move(x.fen,to);
        if(!next)return s;
        if(to===M.SHOAL && x.hp<=3){
          x.log=['冷たい水に足を入れかけた。体力が足りない。薬草を使うか、陸路へ引き返そう。'];
          return n;
        }
        x.fen=next;
        if(to===M.APPROACH&&trailReading&&!next.trail){
          x.log=['泥の上の獣の足跡が、深い水の手前で途切れている。《獣道読み》なら、この水面を調べられる。'];
        }else if(to===M.CAUSEWAY){
          x.log=['隠れていた踏み石を一歩ずつ渡る。泥に沈まず、向こうの星明かりが近づいてきた。'];
        }else if(to===M.REEDS&&!next.sound){
          next.sound=true;
          x.log=['足元の葦が逆向きに揺れた。水の下から乾いた石を叩く音が聞こえる。渡れる場所があるのかもしれない。'];
        }else if(to===M.SHOAL){
          x.hp-=3;
          x.log=['水音を頼りに浅瀬を渡った。泥に足を取られ体力 −3。水の向こうに青い星明かりが揺れる。'];
        }else if(to===M.STAR){
          const firstVisit=!next.star;
          if(firstVisit){
            next.star=true;
            x.materials.marshFiber=Math.min(1000000,x.materials.marshFiber+1);
            x.scrap=Math.min(1000,x.scrap+4);
          }
          if(from===M.CAUSEWAY&&trailReading&&!n.designs.bow_hunter&&!x.foundDesign){
            x.foundDesign='bow_hunter';
            x.log=[(firstVisit?'沈んだ星の祭壇を発見！ 霧葦 +1、鉄片 +4。 ':'')+
              '獣道の先の古い狩人の刻印から「灰羽の長弓」の製法を発見！ 生還するまで製法は失う危険がある。'];
          }else x.log=[firstVisit?'沈んだ星の祭壇を発見！ 霧葦 +1、鉄片 +4。持ち帰れれば鍛冶に使える。':'星の祭壇には、以前訪れた跡が残っている。'];
        }else if(to===M.HERBS&&!next.herbs){
          next.herbs=true;
          const herbs=Math.min(1,3-x.potions);
          x.potions+=herbs;
          x.log=[`水際の小島に薬草が残っていた。薬草 +${herbs}。亡霊を避ける準備ができた。`];
        }else if(to===M.WRAITH&&!next.wraith){
          encounter(x,true,n.runs);
          x.log.unshift('水の上に青白い人影が立った。湿原の亡霊が道を塞ぐ。');
        }else if(to===M.EXIT){
          x.log=['乾いた岸へ帰り着いた。背嚢の素材を持ち帰る。'];
          return finish(n,false);
        }else x.log=['泥の少ない足場を選び、一歩進んだ。深い水には近寄らない。'];
        return n;
      }
      if (x.place === 'tower' && x.depth===1 && x.room===0 && x.tower
          && action.startsWith('tower-step:')) {
        const to=Number(action.slice('tower-step:'.length));
        const opened=T.uncover(x.tower,to);
        if(opened){
          x.tower=opened;
          x.log=['壁の裂け目に耳を寄せると、鐘の音が床下から響いた。石を押すと隠し階段が開いた！'];
          return n;
        }
        const from=x.tower.pos;
        const next=T.move(x.tower,to);
        if(!next)return s;
        x.tower=next;
        if(to===T.ECHO&&!next.echo){
          next.echo=true;
          x.log=['崩れた鐘の欠片に触れると、音が壁の向こうから返る。床下に別の空間があるようだ。'];
        }else if((to===22||to===18)&&!next.echo&&!next.open){
          // A distant, ambiguous sound invites investigation without a route marker.
          x.log=[next.guard
            ? (to===22 ? '上階を離れた通路で、鐘の余韻がかすかに聞こえる。' : '上階から離れた石床で、鐘の余韻が足元に強く響く。')
            : to===22
              ? '石壁の奥から、かすかな鐘の余韻が聞こえる。どこから響くのだろう。'
              : '足元の石床に、先ほどより近い鐘の余韻が伝わる。石の下に何かあるのだろうか。'];
        }else if(to===T.RELIC&&!next.relic){
          next.relic=true;
          x.materials.watchIron=Math.min(1000000,x.materials.watchIron+1);
          x.scrap=Math.min(1000,x.scrap+4);
          x.log=['秘密の納骨室を発見！ 鐘鉄 +1、鉄片 +4。素材は生還して初めて確定する。'];
        }else if(to===T.CACHE&&!next.cache){
          x.log=['崩れた階段の奥から鐘鉄の響き。石をこじ開ければ傷つくが素材が手に入る。壁の訓練刻印を読めば安全に戦闘へ備えられる。'];
        }else if(from===22&&to===23&&next.rumor&&!next.guard){
          // The chosen danger has a consequence before combat; turning back remains possible.
          x.log=['足音が急に近づいた。曲がり角の壁に大きな盾の影。番人はまだ見えない。ここなら引き返せる。'];
        }else if(to===19&&!next.guard){
          x.log=['石段の奥で金属が石をこする音がした。耳を澄ませば、何か分かりそうだ。'];
        }else if(to===14&&!next.guard){
          // Make the unbanked stake explicit before an optional guardian fight.
          const carried=x.materials.watchIron||x.scrap
            ? `背嚢の鐘鉄 ${x.materials.watchIron}・鉄片 ${x.scrap} を守って`
            : '背嚢はまだ空だ。';
          // Bring back the earned tactical clue at the moment it can change the decision.
          const clue=next.listened?'耳に残る盾の音。初手は強撃が効きそうだ。':'';
          x.log=[`上階の石段から、鎧が石床を打つ足音。${clue}${carried}生還するか、番人のいる先へ進むか。`];
        }else if(to===T.GUARD&&!next.guard){
          encounter(x,true,n.runs);
          if(next.rumor){
            x.enemy.clue=true;
            x.enemy.maxHp+=4;
            x.enemy.hp+=4;
            x.log.unshift('鐘の謎を追って番人に踏み込んだ。倒せば鐘鉄 +1 と盾の製法の手掛かり。生還までは未確定。');
            // Carrying the discovered bell iron makes the dangerous second route
            // tactically different, without a new buff field or free loot.
            if(next.relic&&x.focus<3){
              x.focus++;
              x.log.unshift('納骨室の鐘鉄が番人の盾に共鳴した。初手の攻撃に集中 +1。');
            }
          }else x.log.unshift('鎧の足音！ 鐘なき塔の番人が立ちはだかる。戦って退ければ上へ進める。');
        }else if(to===T.STAIRS){
          x.room=1;
          x.log=['鐘の残響を背に上階へ進む。さらに奥には別の選択と敵が待つ。'];
        }else x.log=['石畳を一歩進んだ。崩れた壁と足音の反響を確かめる。'];
        return n;
      }
      if (x.place === 'wood' && x.depth === 1 && x.room === 0 && x.field
          && action.startsWith('field-step:')) {
        const to=Number(action.slice('field-step:'.length));
        // First investigate the vine-covered rock barrier; the explorer does
        // not walk through until the newly uncovered opening is tapped again.
        const lanternOpening=F.uncoverLanternPassage(x.field,to);
        if(lanternOpening){
          x.field=lanternOpening;
          x.log=['斥候の灯が示した霧の継ぎ目を、倒木の裏から調べた。木々の間に北への抜け道が開いた！ もう一度タップすると歩ける。'];
          return n;
        }
        const uncovered=F.uncover(x.field,to);
        if(uncovered){
          x.field=uncovered;
          x.log=['揺れるツタを調べると、倒木の裏に本物の隠し道が開いた！ 奥から青白い光が漏れる。'];
          return n;
        }
        const field=F.move(x.field,to);
        if (!field) return s;
        const wolfBefore=F.wolfAwareness(x.field);
        x.field=field;
        let discovered=false;
        if(to === F.FOX && !field.fox){
          discovered=true;
          field.fox=true;
          x.log=['茂みから白い狐が飛び出した！ 狼かと思ったが、狐は戦わずに奥の倒木へ駆けていく。'];
        } else if(to === F.FOX_NEST && field.fox && !field.foxCache){
          discovered=true;
          field.foxCache=true;
          const scrap=Math.min(3,1000-x.scrap);
          const herb=x.potions<3?1:0;
          x.scrap+=scrap;
          x.potions+=herb;
          x.log=[`狐が消えた倒木の根元に、古い旅人の革袋を発見。鉄片 +${scrap}、薬草 +${herb}。戦わずに得られた戦利品だ。`];
        } else if(to === F.GLADE && !field.glade){
          discovered=true;
          field.glade=true;
          x.scrap=Math.min(1000,x.scrap+4);
          x.log=['深い森の奥で、忘れられた石環を発見！ 苔の下から鉄片 +4。ここにも誰かが暮らしていた。'];
        } else if(to === F.SHRINE && !field.shrine){
          discovered=true;
          field.shrine=true;
          const healed=Math.min(6,maxHp(n)-x.hp);
          const potion=x.potions<3?1:0;
          x.hp+=healed; x.potions+=potion;
          x.log=[`苔むした祠を発見。青白い加護に包まれた。体力 +${healed}、薬草 +${potion}。`];
        } else if (to === F.TREASURE && !field.treasure) {
          discovered=true;
          field.treasure=true;
          // A real find: enough scrap and one crafting material, never an
          // instant equippable drop. At risk until the expedition ends alive.
          if(x.scrap<=994 && x.materials.wolfFang<=998){
            x.scrap+=6; x.materials.wolfFang+=1;
            x.log=['古い宝箱を発見！ 鉄片 +6、狼牙 +1。持ち帰れば鍛冶師の素材になる。'];
          } else x.log=['古い宝箱を開けた。背嚢がいっぱいでこれ以上は持てない。'];
        } else if (to === F.CACHE && !field.cache) {
          field.cache=true;
          // The tree's torn roots are visible on approach. A small wound is
          // the deliberate price for real loot, banked only if returned alive.
          if(x.hp>3 && x.scrap<=996){
            x.hp-=3; x.scrap+=4;
            x.log=['倒木の根に埋もれた鉄片を発見。体力 −3、背嚢に鉄片 +4。生還で確定。'];
          } else x.log=['倒木の根元には何かあるが、今は拾えない。'];
        } else if (to === F.TRACKS && !field.tracks) {
          field.tracks=true; x.focus=Math.max(3,x.focus);
          x.log=[n.characters[0].skills?.trailReading
            ? '獣の足取りが読めた。次の一撃に集中 +3。危険な巣穴を迂回する道も見える。'
            : '獣の足跡から道の読み方をつかんだ。次の一撃に集中 +3。無事に生還すると、新しい探索技術《獣道読み》を習得できる！'];
        } else if(to === 10 && !field.fox){
          // Approach cue without announcing the fox or showing a quest marker.
          // It appears before the player chooses to investigate the bushes.
          x.log=['北の茂みがかすかに揺れた。金色の目が一瞬こちらを見た。小さな足音が聞こえる。'];
        } else if(!field.tracks && F.adjacent(to,F.TRACKS) && F.visible(field,F.TRACKS)){
          // A nearby walkable path gives only a hint, not a discovered track,
          // navigation marker, opened secret or provisional loot.
          x.log=['湿った土に細い爪跡が続いている。霧の奥で枝が折れた。足跡の先を自分で確かめよう。'];
        } else x.log=['霧が少し晴れた。まだ踏み込んでいない道が見えてくる。'];
        if(to === 22 && n.characters[0].skills?.trailReading && !n.designs.fang_moon && !x.foundDesign) {
          x.log=['落ち葉に不自然な足跡が続いている。《獣道読み》を使えば、何が隠れているか調べられそうだ。'];
        }
        if (to !== F.DEN && to !== F.EXIT) {
          const wolfNow=F.wolfAwareness(field);
          // Finding a shrine or passage is its own discovery moment. Keep
          // that feedback visible even if a wolf simultaneously notices us.
          if(!discovered && wolfNow==='alert' && wolfBefore!=='alert') {
            x.log=['茂みから狼が現れた！ こちらに気づいて唸っている。巣穴へ進めば戦闘、脇道へ戻れば避けられる。'];
          } else if(wolfBefore==='alert' && wolfNow!=='alert') {
            x.log=['狼の視線を振り切った。遠ざかる足音を背に、別の道を探せる。'];
          }
        }
        if (to === F.DEN && !field.wolf) {
          encounter(x,true,n.runs);
          x.log.unshift('身構えた狼が飛びかかってきた！ 危険を承知で巣穴へ踏み込んだ。');
        } else if(to === F.DEN && field.wolf) {
          x.log=['討伐した狼の巣穴。もう襲ってくる獣はいない。宝を探して森を歩こう。'];
        } else if(to === F.EXIT) {
          x.log=['霧の石門を抜け、無事に帰還した。見つけた宝と素材を持ち帰る。'];
          return finish(n,false);
        }
        return n;
      }
      if ([1, 3].includes(x.room)) {
        const roadside = isRoadsideEvent(n, x);
        if (roadside) {
          if (!['trade', 'pray'].includes(action)) return s;
          if (action === 'trade') {
            if (x.scrap < 3 || x.potions >= 2) return s;
            x.scrap -= 3; x.potions += 1; x.log = ['朽ちた行商人の荷車から、使える薬草を見つけた。鉄片 −3 / 薬草 +1。'];
          } else {
            if (x.hp <= 3) return s;
            x.hp -= 3; x.focus = Math.max(x.focus, 3); x.log = ['古い道標へ血を捧げた。体力 −3 / 次の一撃 +3。'];
          }
        } else {
          if (!['rest', 'search'].includes(action)) return s;
          if (action === 'rest') { x.hp = Math.min(maxHp(n), x.hp + 6); x.log = ['小さな灯りのそばで休んだ。体力 +6。']; }
          else { x.hp -= 4; x.scrap += 5 * x.depth; x.log = [`茨の中の遺品を拾う。体力 −4 / 鉄片 +${5 * x.depth}。`]; }
        }
        x.room++; if (x.hp <= 0) return finish(n, true); return n;
      }
      if (!['careful', 'risky'].includes(action)) return s;
      if(x.place==='tower'&&x.room===0&&x.depth===1&&x.tower?.rumor)return s;
      encounter(x, action === 'risky', n.runs); return n;
    } else if (x.stage === 'fight') {
      if (!['strike', 'heavy', 'guard', 'dodge', 'flee'].includes(action)) return s;
      const p = combatProfile(n);
      if ((action === 'heavy' && x.stamina < p.heavyCost) || (action === 'dodge' && x.stamina < p.dodgeCost)) return s;
      x.log = [];
    } else return s;
    const e = x.enemy, next = api.intent(e), p = combatProfile(n);
    if (action === 'flee') {
      const damage = Math.max(2, next.damage);
      x.hp -= damage;
      return finish(n, x.hp <= 0);
    }
    const followUp = x.stagger;
    // A break is an opening for this choice, not a bonus banked for later.
    // Rejected actions return above, so they cannot consume the opening.
    if (!['strike', 'heavy'].includes(action)) {
      x.stagger = false;
      if (followUp) x.log.push('攻める機会を見送った。敵が体勢を立て直す。');
    }
    let damage = 0;
    if (action === 'strike' || action === 'heavy') {
      damage = attackPreview(n, action);
      // Listening is tactical knowledge, not a free damage buff. Acknowledge
      // the player's earned read only on the guardian's first shield stance.
      if (x.place === 'tower' && x.depth === 1 && x.room === 0 &&
          x.tower?.listened && e.kind === 'knight' && e.turn === 0 && next.id === 'guard') {
        x.log.push(action === 'heavy'
          ? '耳で覚えた盾の音に合わせて強撃を放った。調査が戦いの判断につながった。'
          : '盾の構えを知っていたが、斬撃は守りに阻まれた。');
      }
      if (x.sharpened > 0 && !x.sharpenedApplied) { x.sharpened--; x.sharpenedApplied = true; x.log.push('研ぎ澄まされた刃が走る！ 初撃に勢いが乗った（与えるダメージ +3）。'); }
      if (x.grudge && !x.grudge.used && x.grudge.enemy === e.kind) { x.grudge.used = true; n.grudge = null; x.log.push('敗走の執念を一撃に乗せた。与えるダメージ +3。'); }
      if (action === 'heavy' && p.heavyBonus > 4) { x.log.push(`補強の重み！ 強撃の威力が ${p.heavyBonus - 4} 底上げされた。`); }
      if (x.stagger) { x.stagger = false; x.log.push('崩し追撃！ 体勢の崩れへ必殺の一撃を叩き込んだ。'); }
      if (action === 'heavy' && next.id === 'guard' && p.pierce) { x.stagger = true; x.log.push('守りを貫いた。敵の体勢が崩れた！ 次の一撃が必殺追撃になる。'); }
      x.stamina = Math.min(3, x.stamina + (action === 'heavy' ? -p.heavyCost : 1)); x.focus = 0;
    }
    if (action === 'guard') { x.stamina = Math.min(3, x.stamina + 1); if (p.counter && next.damage > 0) damage = p.counter; }
    if (action === 'dodge') {
      x.stamina -= p.dodgeCost;
      x.focus = next.damage > 0 && !['quick', 'feint'].includes(next.id) ? p.dodgeFocus : 0;
    }
    e.hp = Math.max(0, e.hp - damage);
    if (damage > 0) x.log.push(`こちらの一撃。${damage} ダメージ。`);
    if (e.hp <= 0) { victory(n); return n; }
    if (next.id === 'frenzy') e.frenzy = false;
    else if (!e.frenzy && !e.wounded && e.hp * 2 <= e.maxHp) { e.frenzy = true; e.wounded = true; x.log.push('傷ついた敵が、牙を剥く。次の隙は罠かもしれない。'); }
    // A correct read must do more than save HP: it sets up the next decisive blow.
    // Keep this inside existing stagger/save/UI mechanics; no extra command or resource.
    const interrupted = action === 'strike' && (next.id === 'feint' || next.id === 'break');
    const parried = action === 'guard' && next.id === 'quick';
    if (interrupted || parried) {
      x.stagger = true;
      x.log.push(interrupted
        ? `先手で${next.name}を潰した！ 次の一撃が崩し追撃になる。`
        : '薙ぎ払いを受け流した！ 次の一撃が崩し追撃になる。');
    }
    const block = action === 'guard' ? p.block : 0;
    let taken = interrupted ? 0 : action === 'dodge'
      ? (next.id === 'feint' ? next.damage : next.id === 'quick' ? Math.max(1, Math.ceil(next.damage / 2)) : 0)
      : next.id === 'break' && action === 'guard'
        ? Math.max(2, next.damage - Math.floor(block / 2))
        : next.id === 'intercept' && action === 'heavy'
          ? next.damage + 4 : Math.max(0, next.damage - block);
    if (taken > 0) taken = Math.max(1, taken - landmarkBlessings(n).defense);
    x.hp -= taken;
    if (action === 'dodge') {
      if (['quick', 'feint'].includes(next.id)) x.log.push(`${next.name}をかわしきれない。体力 −${taken}。追撃の好機は作れない。`);
      else if (next.damage) {
        if (['heavy', 'pounce'].includes(next.id)) { x.stagger = true; x.log.push(`身をかわした。${next.name}の隙を突き、敵の体勢が崩れた！ 次の一撃が必殺追撃になる。`); }
        else x.log.push(`身をかわした。次の攻撃 +${x.focus}。`);
      }
      else x.log.push('攻撃は来ない。回避に気力を使った。');
    } else {
      x.log.push(taken ? `${next.name}。体力 −${taken}。` : next.damage ? '攻撃を受け止めた。体力消費なし。' : '敵は攻撃してこない。');
    }
    e.turn++;
    if (x.hp <= 0) return finish(n, true);
    return n;
  }
  // A fight is an obstacle on the expedition, not a requirement to tap through
  // a dozen predictable counters. Reuse the exact same rules, loot and death.
  // Call api.act (not the closed-over act) so installed gameplay wrappers apply.
  function resolveFight(s) {
    if (s?.expedition?.stage !== 'fight') return s;
    let current = s, turns = 0;
    const startingHp = s.expedition.hp;
    const startingPotions = s.expedition.potions;
    while (current.expedition?.stage === 'fight' && turns < 48) {
      const x = current.expedition, next = api.intent(x.enemy), p = combatProfile(current);
      const strike = attackPreview(current, 'strike');
      let action;
      if (strike >= x.enemy.hp) action = 'strike';
      else if (x.potions > 0 && x.hp <= maxHp(current) - 12 && x.hp > Math.max(0, next.damage)) action = 'heal';
      else if (x.stagger && (next.damage === 0 || x.hp > next.damage + 7)) action = 'strike';
      else if (['heavy', 'pounce', 'frenzy'].includes(next.id)) action = x.stamina >= p.dodgeCost ? 'dodge' : 'guard';
      else if (next.id === 'quick') action = 'guard';
      else if (['feint', 'break', 'intercept'].includes(next.id)) action = 'strike';
      else if (next.id === 'open' || (next.id === 'guard' && p.pierce))
        action = x.stamina >= p.heavyCost ? 'heavy' : 'strike';
      else action = 'strike';
      const after = api.act(current, action);
      if (after === current) break; // Defensive against invalid or intercepted actions.
      current = after;
      turns++;
    }
    if (current === s) return s;
    if (current.expedition) {
      const x = current.expedition;
      const summary = x.stage === 'fight'
        ? '決着はまだつかない。残りは手動で進めるか撤退できる。'
        : `戦闘をまとめて決着（${turns}手）。体力 ${startingHp} → ${x.hp}、薬草 ${startingPotions} → ${x.potions}。`;
      // In the local forest, the primary result is that the only wolf is
      // gone and exploration has resumed; don't obscure that with turn stats.
      x.log = x.field?.wolf && x.room===0 && x.stage==='path'
        ? [x.log[0],summary,...x.log.slice(1)].slice(0,10)
        : [summary, ...x.log].slice(0, 10);
    }
    return current;
  }
  function maintain(s) {
    if (s.expedition || s.maintenance !== 'ready') return s;
    const n = copy(s); n.maintenance = 'sharp'; return n;
  }
  function equip(s, id) {
    if (s.expedition || !s.owned.includes(id) || !GEAR[id] || id === 'crown' || GEAR[id].family === 'relic') return s;
    const n = copy(s); n.equipped = id; n.characters[n.activeCharacter].equipped = id; return n;
  }
  function switchCharacter(s, index) {
    if (s.expedition || s.report || !Number.isInteger(index) || index < 0 || index >= s.characters.length || index === s.activeCharacter) return s;
    const n = copy(s);
    n.characters[n.activeCharacter].equipped = n.equipped;
    n.activeCharacter = index;
    n.equipped = n.characters[index].equipped;
    return n;
  }
  // A smith supplies all new equippable gear; item IDs are unique in this small local prototype.
  function craftItem(s, id) {
    const recipe = RECIPES[id];
    if (!recipe || (recipe.requiresBlueprint && !s.designs?.[id]) || s.expedition || s.report || s.activeCharacter !== 1 || s.owned.includes(id) || s.scrap < recipe.scrap) return s;
    if (Object.entries(recipe.materials).some(([material,count]) => (s.materials?.[material] ?? 0) < count)) return s;
    const n = copy(s);
    for (const [material,count] of Object.entries(recipe.materials)) n.materials[material] -= count;
    n.scrap -= recipe.scrap;
    n.owned.push(id);
    n.qualities[id] = recipe.quality;
    n.characters[1].experience += 1;
    return n;
  }
  function canCraftScoutLantern(s) {
    return Boolean(s && !s.expedition && !s.report && s.activeCharacter===1 &&
      !s.ownedTools?.includes(SCOUT_LANTERN.id) &&
      s.scrap>=SCOUT_LANTERN.scrap &&
      (s.materials?.[SCOUT_LANTERN.material]||0)>=SCOUT_LANTERN.count);
  }
  function craftScoutLantern(s) {
    if(!canCraftScoutLantern(s))return s;
    const n=copy(s);
    n.scrap-=SCOUT_LANTERN.scrap;
    n.materials[SCOUT_LANTERN.material]-=SCOUT_LANTERN.count;
    n.ownedTools.push(SCOUT_LANTERN.id);
    n.characters[1].experience++;
    return n;
  }
  function craftWolfFang(s) { return craftItem(s,'forged_fang'); }
  // Repeatable commission: consumes real materials but produces a simulated NPC's gear,
  // never an extra player-owned copy of the unique equipment ID.
  function supplyCommission(s, placeId) {
    const job = COMMISSIONS[placeId];
    if (!job || !s.unlocked.includes(placeId) || s.expedition || s.report || s.activeCharacter !== 1 || s.commission.pending !== null) return s;
    const recipe = RECIPES[job.recipe];
    if (s.scrap < recipe.scrap || Object.entries(recipe.materials).some(([id,q]) => (s.materials[id] ?? 0) < q)) return s;
    const n = copy(s);
    for (const [id,q] of Object.entries(recipe.materials)) n.materials[id] -= q;
    n.scrap -= recipe.scrap;
    n.characters[1].experience++;
    n.commission.pending = placeId;
    return n;
  }
  function upgrade(s, id = s.equipped) {
    const key = upgradeKey(id);
    if (s.expedition || !key || !s.owned.includes(id)) return s;
    const level = weaponLevel(s, id), cost = upgradeCost(s, id);
    if (level >= 4 || s.scrap < cost) return s;
    const n = copy(s); n.scrap -= cost; n.upgrades[key] = level + 1; return n;
  }
  function resolveDuplicate(s, index, choice) {
    if (s.expedition || !s.report || s.report.died || !['keep','dismantle'].includes(choice)) return s;
    const duplicate = s.report.duplicates?.[index];
    if (!duplicate || duplicate.decision || !s.owned.includes(duplicate.id)) return s;
    const n = copy(s), item = n.report.duplicates[index];
    if (choice === 'keep') n.qualities[item.id] = item.quality;
    else n.scrap += DISMANTLE_SCRAP;
    item.decision = choice;
    return n;
  }
  function locationSession(anchor = null) {
    const latitude = Number(anchor?.latitude), longitude = Number(anchor?.longitude), accuracy = Number(anchor?.accuracy);
    const valid = Number.isFinite(latitude) && Math.abs(latitude) <= 90 && Number.isFinite(longitude) && Math.abs(longitude) <= 180 && Number.isFinite(accuracy) && accuracy >= 0;
    return { anchor: valid ? { latitude, longitude, accuracy } : null };
  }
  function discoverDistrict(s,d) {
    if (s.expedition || s.report) return s;
    const neighborhood = N.discover(s.neighborhood,d);
    if (neighborhood === s.neighborhood) return s;
    return {...s,neighborhood,unlocked:[...new Set([...s.unlocked,d.biome])]};
  }
  function selectDistrict(s,id) {
    if (s.expedition || s.report) return s;
    const neighborhood = N.select(s.neighborhood,id);
    return neighborhood === s.neighborhood ? s : {...s,neighborhood};
  }
  function buildHome(s,id) {
    if (s.expedition || s.report) return s;
    const neighborhood = N.build(s.neighborhood,id);
    return neighborhood === s.neighborhood ? s : {...s,neighborhood};
  }
  function renameHome(s,name) {
    if (s.expedition || s.report) return s;
    const neighborhood = N.rename(s.neighborhood,name);
    return neighborhood === s.neighborhood ? s : {...s,neighborhood};
  }
  function observe(session, fix) {
    if (!fix || !Number.isFinite(fix.latitude) || Math.abs(fix.latitude) > 90 || !Number.isFinite(fix.longitude) || Math.abs(fix.longitude) > 180 || !Number.isFinite(fix.accuracy) || fix.accuracy < 0 || fix.accuracy > 60) return { status: 'inaccurate' };
    if (Number.isFinite(fix.speed) && fix.speed > 1.5) return { status: 'moving' };
    if (!session.anchor) { session.anchor = { latitude: fix.latitude, longitude: fix.longitude, accuracy: fix.accuracy }; return { status: 'anchored' }; }
    const a = session.anchor, north = (fix.latitude - a.latitude) * 111320;
    const deltaLongitude = ((fix.longitude - a.longitude + 540) % 360) - 180;
    const east = deltaLongitude * 111320 * Math.cos(a.latitude * Math.PI / 180);
    const distance = Math.hypot(north, east);
    if (distance < 150 + a.accuracy + fix.accuracy) return { status: 'nearby' };
    const district = N.cell(north,east,a.accuracy+fix.accuracy);
    if (!district) return { status:Math.max(Math.abs(north),Math.abs(east)) > N.RANGE*N.CELL_METERS ? 'faraway' : 'boundary' };
    return { status: 'discovered', place: district.biome, district };
  }
  function serialize(s) { return JSON.stringify(s); }
  function parse(raw) {
    if (!raw) return initial();
    try {
      const s = JSON.parse(raw);
      if (s.version === VERSION && s.claimedLandmarks === undefined) s.claimedLandmarks = [];
      if (s.version === VERSION && s.designs === undefined) s.designs = {};
      if (s.version === VERSION && s.ownedTools === undefined) s.ownedTools = [];
      if (s.version === VERSION && s.neighborhood === undefined) s.neighborhood = N.migrate(s);
      if (s.version === VERSION) s.neighborhood = N.hydrateLegacy(s.neighborhood);
      if (!N.valid(s.neighborhood)) throw Error('neighborhood');
      if (s.version === VERSION) s.upgrades = hydrateKnownRecord(s.upgrades, emptyUpgrades);
      if (s.version === VERSION) s.materials = hydrateKnownRecord(s.materials, emptyMaterials);
      if (s.version === VERSION && s.characters === undefined) { s.characters = startingCharacters(); s.characters[0].equipped = s.equipped; }
      if (s.version === VERSION && Array.isArray(s.characters)) {
        for (const c of s.characters) if (c && typeof c === 'object' && c.skills === undefined) c.skills = {};
      }
      if (s.version === VERSION && s.activeCharacter === undefined) s.activeCharacter = 0;
      if (s.version === VERSION && s.commission === undefined) s.commission = emptyCommission();
      if (s.version === VERSION && s.grudge === undefined) s.grudge = null;
      if (s.version === VERSION && s.maintenance === undefined) s.maintenance = null;
      if (s.version === VERSION) s.qualities = hydrateKnownRecord(s.qualities, emptyQualities);
      if (s.version === VERSION && s.expedition) {
        s.expedition.materials = hydrateKnownRecord(s.expedition.materials, emptyMaterials);
        if (Array.isArray(s.expedition.gear) && s.expedition.gearQuality === undefined) s.expedition.gearQuality = s.expedition.gear.map(() => 0);
        if (s.expedition.sharpened === undefined) s.expedition.sharpened = 0;
        if (s.expedition.sharpenedApplied === undefined) s.expedition.sharpenedApplied = false;
        if (s.expedition.grudge === undefined) s.expedition.grudge = null;
        if (s.expedition.stagger === undefined) s.expedition.stagger = false;
      }
      if (s.version === VERSION && s.report) {
        s.report.materials = hydrateKnownRecord(s.report.materials, emptyMaterials);
        if (Array.isArray(s.report.gear) && s.report.gearQuality === undefined) s.report.gearQuality = s.report.gear.map(() => 0);
        if (s.report.duplicates === undefined) s.report.duplicates = [];
        if (s.report.defeatedBy === undefined) s.report.defeatedBy = null;
      }
      const ids = PLACES.map(p => p.id), keys = Object.keys(initial());
      const validArray = (a, allowed) => Array.isArray(a) && a.length <= allowed.length && new Set(a).size === a.length && a.every(v => allowed.includes(v));
      const int = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
      const validUpgrades = u => u && typeof u === 'object' && !Array.isArray(u) && Object.keys(u).length === UPGRADEABLE.length && UPGRADEABLE.every(id => Object.prototype.hasOwnProperty.call(u,id) && int(u[id],0,4)) && Object.keys(u).every(id => UPGRADEABLE.includes(id));
      const validQualities = q => q && typeof q === 'object' && !Array.isArray(q) && Object.keys(q).length === GEAR_IDS.length && GEAR_IDS.every(id => Object.prototype.hasOwnProperty.call(q,id) && int(q[id],-1,3)) && Object.keys(q).every(id => Object.prototype.hasOwnProperty.call(GEAR,id));
      const validDesigns = v => v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).every(id => (id === 'shield_thorn' && typeof v[id] === 'string' && N.get(s.neighborhood,v[id])?.biome === 'tower' && N.pointOfInterest(N.get(s.neighborhood,v[id]))?.family === 'event') || (id === 'fang_moon' && v[id] === 'wood') || (id === 'bow_hunter' && v[id] === 'fen'));
      const validMaterials = m => m && typeof m === 'object' && !Array.isArray(m) && Object.keys(m).length === MATERIAL_IDS.length && MATERIAL_IDS.every(id => int(m[id],0,1e6)) && Object.keys(m).every(id => Object.hasOwn(MATERIALS,id));
      const validCommission = c => c && typeof c === 'object' && !Array.isArray(c)
        && Object.keys(c).length === 4 && Object.keys(c).every(id => ['pending','completed','support','lastResult'].includes(id))
        && (c.pending === null || Object.hasOwn(COMMISSIONS,c.pending))
        && (c.support === null || Object.hasOwn(COMMISSIONS,c.support))
        && (c.lastResult === null || Object.hasOwn(COMMISSIONS,c.lastResult))
        && int(c.completed,0,1e6);
      const validCharacters = (c,active) => Array.isArray(c) && c.length === 3 && int(active,0,2) && c.every((v,i) => v && typeof v === 'object' && Object.keys(v).length === 6 && v.skills && typeof v.skills === 'object' && !Array.isArray(v.skills) && Object.keys(v.skills).every(k => i === 0 && k === 'trailReading' && typeof v.skills[k] === 'boolean') && v.id === ['traveler','smith','merchant'][i] && v.role === ['adventurer','smith','merchant'][i] && typeof v.name === 'string' && v.name.length < 30 && s.owned.includes(v.equipped) && v.equipped !== 'crown' && int(v.experience,0,1e6));
      const validLoot = (gear, quality) => Array.isArray(gear) && gear.length <= 12 && gear.every(id => Object.prototype.hasOwnProperty.call(GEAR,id)) && Array.isArray(quality) && quality.length === gear.length && quality.every(q => int(q,-1,3));
      const validDuplicates = d => Array.isArray(d) && d.length <= 12 && d.every(item => item && typeof item === 'object' && !Array.isArray(item) && Object.keys(item).length === 3 && Object.keys(item).every(k => ['id','quality','decision'].includes(k)) && Object.prototype.hasOwnProperty.call(GEAR,item.id) && item.id !== 'crown' && int(item.quality,-1,3) && [null,'keep','dismantle'].includes(item.decision));
      const validGrudge = g => g === null || (g && typeof g === 'object' && !Array.isArray(g) && Object.keys(g).length === 2 && ids.includes(g.place) && Object.prototype.hasOwnProperty.call(ENEMIES,g.enemy));
      const validExpeditionGrudge = g => g === null || (g && typeof g === 'object' && !Array.isArray(g) && Object.keys(g).length === 3 && ids.includes(g.place) && Object.prototype.hasOwnProperty.call(ENEMIES,g.enemy) && typeof g.used === 'boolean');
      if (s.version !== VERSION || Object.keys(s).some(k => !keys.includes(k)) || ![null, 'demo', 'walk'].includes(s.mode) || (!Array.isArray(s.claimedLandmarks) || s.claimedLandmarks.length > 500 || new Set(s.claimedLandmarks).size !== s.claimedLandmarks.length || !s.claimedLandmarks.every(id=>typeof id==='string' && /^[a-z][a-z0-9-]{1,63}$/.test(id))) || !validArray(s.unlocked, ids) || !s.unlocked.includes('wood') || !validArray(s.cleared, ids) || !validArray(s.owned, Object.keys(GEAR)) || !validArray(s.ownedTools, [SCOUT_LANTERN.id]) || !s.owned.includes('rust') || !s.owned.includes(s.equipped) || s.equipped === 'crown' || !int(s.level, 0, 4) || !validUpgrades(s.upgrades) || !validQualities(s.qualities) || !validDesigns(s.designs) || !validGrudge(s.grudge) || ![null,'ready','sharp'].includes(s.maintenance) || !int(s.scrap, 0, 1e9) || !validMaterials(s.materials) || !validCharacters(s.characters,s.activeCharacter) || !validCommission(s.commission) || !int(s.runs, 0, 1e9) || !int(s.victories, 0, s.runs)) throw Error('save');
      if (s.expedition) {
        const x = s.expedition;
        const allowedFocus = gearFamily(s.equipped) === 'fang' ? [0,3,4,5,6,7,8,9] : [0,3];
        // The hidden bell relic grants exactly +1 focus on the tower rumor route.
        // Accept that earned value on reload, without relaxing unrelated saves.
        if (x.place === 'tower' && x.tower?.rumor && x.tower?.relic) allowedFocus.push(1);
        if (Object.keys(x).some(k => !['place','depth','room','field','tower','fen','hp','stamina','focus','stagger','sharpened','sharpenedApplied','landmarkId' ,'potions','scrap','materials','gear','gearQuality','seals','grudge','enemy','stage','log','foundDesign'].includes(k)) || !(x.foundDesign === undefined || x.foundDesign === 'shield_thorn' || (x.foundDesign === 'fang_moon' && x.place === 'wood') || (x.foundDesign === 'bow_hunter' && x.place === 'fen')) || !(x.landmarkId === undefined || (typeof x.landmarkId==='string' && /^[a-z][a-z0-9-]{1,63}$/.test(x.landmarkId))) || !(x.field === undefined || (x.place==='wood' && F.valid(x.field))) || !(x.tower===undefined || (x.place==='tower'&&T.valid(x.tower))) || !(x.fen===undefined || (x.place==='fen'&&M.valid(x.fen))) || !s.unlocked.includes(x.place) || !int(x.depth,1,3) || !int(x.room,0,4) || !int(x.hp,1,maxHp(s)) || !int(x.stamina,0,3) || !allowedFocus.includes(x.focus) || typeof x.stagger !== 'boolean' || !int(x.sharpened,0,3) || typeof x.sharpenedApplied !== 'boolean' || !validExpeditionGrudge(x.grudge) || !int(x.potions,0,3) || !int(x.scrap,0,1000) || !validMaterials(x.materials) || !validLoot(x.gear,x.gearQuality) || !Array.isArray(x.seals) || x.seals.length > 3 || !x.seals.every(v => ids.includes(v)) || !['path','fight','cleared'].includes(x.stage) || !Array.isArray(x.log) || x.log.length > 10 || !x.log.every(v => typeof v === 'string' && v.length < 250)) throw Error('run');
        if (x.stage === 'fight') {
          const e = x.enemy;
          if (!e || Object.keys(e).some(k => !['kind','hp','maxHp','turn','depth','elite','risky','seed','frenzy','wounded','clue'].includes(k)) || !(e.seed === undefined || int(e.seed,0,99990)) || !(e.frenzy === undefined || typeof e.frenzy === 'boolean') || !(e.wounded === undefined || typeof e.wounded === 'boolean') || !(e.clue === undefined || typeof e.clue === 'boolean') || !ENEMIES[e.kind] || !int(e.maxHp,1,80) || !int(e.hp,1,e.maxHp) || !int(e.turn,0,1e6) || e.depth !== x.depth || typeof e.elite !== 'boolean' || typeof e.risky !== 'boolean') throw Error('enemy');
        } else if (x.enemy !== null) throw Error('enemy');
      }
      if (s.report) {
        const r = s.report;
        if (Object.keys(r).some(k => !['died','place' ,'depth','scrap','materials','gear','gearQuality','newGear','duplicates','hp','cleared','defeatedBy','landmarkId','newDesign','newSkill'].includes(k)) || !(r.newSkill === undefined || r.newSkill === 'trailReading') || !(r.newDesign === undefined || r.newDesign === 'shield_thorn' || (r.newDesign === 'fang_moon' && r.place === 'wood') || (r.newDesign === 'bow_hunter' && r.place === 'fen')) || !(r.landmarkId === undefined || (typeof r.landmarkId==='string' && /^[a-z][a-z0-9-]{1,63}$/.test(r.landmarkId))) || typeof r.died !== 'boolean' || !ids.includes(r.place) || !int(r.depth,1,3) || !int(r.scrap,0,1000) || !validMaterials(r.materials) || !validLoot(r.gear,r.gearQuality) || !validArray(r.newGear,Object.keys(GEAR)) || !validDuplicates(r.duplicates) || !(r.defeatedBy === null || Object.prototype.hasOwnProperty.call(ENEMIES,r.defeatedBy)) || !int(r.hp,-30,80) || !Array.isArray(r.cleared) || r.cleared.length > 3 || !r.cleared.every(v => ids.includes(v))) throw Error('report');
      }
      if (s.neighborhood.active !== null && (!s.expedition || N.get(s.neighborhood,s.neighborhood.active).biome !== s.expedition.place)) throw Error('district');
      if (s.neighborhood.districts.some(d => !s.unlocked.includes(d.biome))) throw Error('district');
      // Recover a documented safe-return conquest if an older save recorded the
      // named victory report but omitted the flag. Reconcile only AFTER the
      // complete save/report schema has passed validation. A generic tower clear
      // can never claim a named landmark through this path.
      if (s.report?.landmarkId && !s.report.died &&
          s.report.cleared.includes(s.report.place) &&
          !s.claimedLandmarks.includes(s.report.landmarkId)) {
        s.claimedLandmarks = [...s.claimedLandmarks,s.report.landmarkId];
      }
      return s;
    } catch { return null; }
  }
  const api = { VERSION, PLACES, GEAR, SCOUT_LANTERN, ENEMIES, INTENTS, landmarkBlessings, VARIANT_LOOT, MATERIALS, RECIPES, COMMISSIONS, DISMANTLE_SCRAP, LOCAL_HERB_COST, LOCAL_MATERIAL_COST, REGIONAL_MATERIAL, initial, maxHp, gearFamily, weaponLevel, weaponQuality, weaponAttack, qualityLabel, rollQuality, upgradeCost, combatProfile, gearText, enemyProfile, attackPreview, intent, lootCue, place, isRoadsideEvent, discover, start, startLandmark, startWithLocalHerb, startWithLocalClue, tradeLocalMaterial, startWithBellSignal, act, resolveFight, maintain, equip, switchCharacter, craftItem, canCraftScoutLantern, craftScoutLantern, craftWolfFang, supplyCommission, upgrade, resolveDuplicate, locationSession, observe, serialize, parse, discoverDistrict,selectDistrict,buildHome,renameHome };
  return api;
});
