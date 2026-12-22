const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const E = require('../src/slice-engine.js');
const F = require('../src/travel-footprints.js');
const code = fs.readFileSync(require('node:path').join(__dirname,'../src/slice-app.js'),'utf8');
function browser(seed = {}, storageFails = false, realChronicle = false, walkableForest = false, walkableTower = false) {
  const store = new Map(Object.entries(seed)), callbacks = {}, elements = {};
  const chronicleContainer = {innerHTML:'',querySelectorAll:()=>[]};
  for (const id of ['#game','#save-status','#save-label','#help-toggle','#help','#home-name']) elements[id] = {innerHTML:'',hidden:true,textContent:'',value:'',addEventListener(type,fn){this[type]=fn;},setAttribute(){}};
  const context = {CrownlessSlice:E,CrownlessFenField:require('../src/fen-field.js'),CrownlessNearbyHome:require('../src/nearby-home-view.js'),CrownlessNeighborhood:require('../src/neighborhood.js'),CrownlessArt:{scene:()=>'<svg></svg>',icon:()=>'<svg></svg>'},isSecureContext:true,
    document:{querySelector:selector=>elements[selector] || null},
    localStorage:{getItem:k=>{if(storageFails)throw Error('blocked');return store.get(k)??null;},setItem:(k,v)=>{if(storageFails)throw Error('blocked');store.set(k,v);},removeItem:k=>{if(storageFails)throw Error('blocked');store.delete(k);}},
    navigator:{geolocation:{getCurrentPosition(ok,error){callbacks.ok=ok;callbacks.error=error;}}},
    addEventListener:(name,fn)=>{callbacks[name]=fn;},confirm:()=>callbacks.confirmRestart!==false,location:{reload(){callbacks.reloaded=true;}}};
  context.window=context;
  if (walkableForest) context.CrownlessField=require('../src/expedition-field.js');
  if (walkableTower) context.CrownlessTowerField=require('../src/tower-field.js');
  context.CrownlessTravelFootprints=F;
  context.CrownlessTravelChronicleUI={
    getFootprints(mode='walk'){
      return F.parse(context.localStorage.getItem('crownless-travel-footprints-v1-'+mode));
    },
    recordFootprint(coords,mode='walk',day=F.dayString()){
      const k='crownless-travel-footprints-v1-'+mode;
      try {
        const data=F.parse(context.localStorage.getItem(k)), result=F.record(data,coords,day);
        if (result.journal!==data) context.localStorage.setItem(k,JSON.stringify(result.journal));
        return result;
      } catch { return {status:'save-failed'}; }
    },
    showFootprints(){callbacks.showFootprints=true;}
  };
  if (realChronicle) {
    elements['#game'].querySelector=selector=>
      selector==='.chronicle-panel' && elements['#game'].innerHTML.includes('class="chronicle-panel"')
        ? chronicleContainer : null;
    vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'../src/travel-chronicle-ui.js'),'utf8'),context);
  }
  vm.runInNewContext(code,context);
  return {store,elements,callbacks,chronicleHTML:()=>chronicleContainer.innerHTML,click(action,value){elements['#game'].click({target:{closest:()=>({dataset:{action,value},disabled:false})}});},html:()=>elements['#game'].innerHTML};
}

test('a saved combat opening exposes the actual follow-up damage and disappears after guarding', () => {
  let s = E.act(E.start({...E.initial(),mode:'demo'},'wood'),'careful');
  s = E.act(E.act(s,'guard'),'dodge');
  const damage = E.attackPreview(s,'strike');
  const seed = {'crownless-expedition-mode':'demo','crownless-expedition-v1-demo':E.serialize(s)};
  const b = browser(seed);
  assert.match(b.html(),/体勢を崩した！/);
  assert.match(b.html(),new RegExp(`崩し追撃 <span class="cost">${damage}</span>`));
  assert.match(b.html(),/今の一手だけ/);
  assert.match(b.html(),/敵は攻撃してこない。<\/span>/);
  b.click('guard');
  assert.doesNotMatch(b.html(),/class="combat-opening"/);
  assert.doesNotMatch(b.html(),/崩し追撃 <span/);
});

test('follow-up finish is marked for feedback and banks loot only on return', () => {
  let s = E.act(E.start({...E.initial(),mode:'demo'},'wood'),'careful');
  s = E.act(E.act(s,'guard'),'dodge');
  s.expedition.enemy.hp = E.attackPreview(s,'strike');
  const b = browser({'crownless-expedition-mode':'demo','crownless-expedition-v1-demo':E.serialize(s)});
  b.click('strike');
  assert.match(b.html(),/data-combat-result="follow-up"/);
  const key = 'crownless-expedition-v1-demo';
  assert.equal(JSON.parse(b.store.get(key)).scrap,0);
  b.click('return');
  assert.equal(JSON.parse(b.store.get(key)).scrap,2);
  assert.doesNotMatch(b.html(),/data-combat-result="follow-up"/);
});

test('settings opens above camp without changing its save or current screen', () => {
  const b = browser(); b.click('mode','demo');
  const html = b.html(), saved = b.store.get('crownless-expedition-v1-demo');
  b.click('settings');
  assert.equal(b.elements['#help'].hidden,false);
  assert.equal(b.html(),html);
  assert.equal(b.store.get('crownless-expedition-v1-demo'),saved);
});

test('banked crown epilogue can be revisited without restarting or advancing the journey', () => {
  const s = {...E.initial(),mode:'demo',runs:4,victories:3,owned:['rust','crown'],cleared:['wood','tower','crypt']};
  const key = 'crownless-expedition-v1-demo';
  const b = browser({'crownless-expedition-mode':'demo',[key]:E.serialize(s)});
  b.click('tab','gear');
  assert.match(b.html(),/最初の物語を振り返る/);
  const saved = b.store.get(key);
  b.click('ending-open');
  assert.match(b.html(),/EPILOGUE/);
  assert.match(b.html(),/3 <small>回の生還 \/ 遠征 4 回/);
  b.click('ending-continue');
  assert.match(b.html(),/neighborhood-rebuild/);
  assert.equal(b.store.get(key),saved);
  const unearned = browser(); unearned.click('mode','demo'); unearned.click('ending-open');
  assert.doesNotMatch(unearned.html(),/EPILOGUE/);
});
test('late GPS completion cannot mutate the other mode or a started expedition', () => {
  const b=browser(); b.click('mode','walk'); b.click('gps'); const late=b.callbacks.ok;
  b.click('switch-mode'); late({coords:{latitude:35,longitude:139,accuracy:10,speed:0}});
  assert.match(b.html(),/散策体験モード/); assert.doesNotMatch(b.html(),/ここを今回の起点/);
  b.click('switch-mode'); b.click('gps'); const afterStart=b.callbacks.ok;
  b.click('depart','wood'); afterStart({coords:{latitude:35,longitude:139,accuracy:10,speed:0}});
  assert.match(b.html(),/最初の足跡/); assert.doesNotMatch(b.html(),/ここを今回の起点/);
});
test('denied and timed-out location requests leave a playable fallback', () => {
  const b=browser(); b.click('mode','walk'); b.click('gps'); b.callbacks.error({code:1});
  assert.match(b.html(),/位置情報は許可されませんでした/);
  b.click('gps'); b.callbacks.error({code:3}); assert.match(b.html(),/現在地を取得できません/);
  b.click('switch-mode'); b.click('depart','wood'); assert.match(b.html(),/最初の足跡/);
});
test('corrupt save is never overwritten or allowed to fake unsaved gameplay', () => {
  const k='crownless-expedition-v1-demo', b=browser({[k]:'{broken'});
  b.click('mode','demo');
  assert.equal(b.store.get(k),'{broken');
  assert.match(b.html(),/セーブを読み込めません/);
  assert.match(b.html(),/data-action="restart-invalid-save"/);
  b.click('depart','wood');
  assert.equal(b.store.get(k),'{broken');
  assert.doesNotMatch(b.html(),/茨牙の狼/);
  assert.equal(b.elements['#save-status'].hidden,false);
});
test('cancel keeps invalid game bytes; confirming fresh start preserves other mode and discovered landmarks',()=>{
  const k='crownless-expedition-v1-demo';
  const walk='crownless-expedition-v1-walk';
  const fkey='crownless-travel-footprints-v1-demo';
  const oldWalk=E.serialize({...E.initial(),mode:'walk',scrap:27});
  const visits=F.record(F.initial(),{latitude:35.7101,longitude:139.8107,accuracy:8,speed:0},'2026-10-10').journal;
  const seed={[k]:'{broken',[walk]:oldWalk,[fkey]:JSON.stringify(visits),'crownless-expedition-mode':'demo'};
  const b=browser(seed,false,true);
  assert.match(b.html(),/セーブを読み込めません/);
  b.callbacks.confirmRestart=false;
  b.click('restart-invalid-save');
  assert.equal(b.store.get(k),'{broken');
  b.callbacks.confirmRestart=true;
  b.click('restart-invalid-save');
  const clean=E.parse(b.store.get(k));
  assert.equal(clean.mode,'demo');
  assert.deepEqual(clean.claimedLandmarks,[]);
  assert.equal(clean.scrap,0);
  assert.equal(b.store.get(walk),oldWalk);
  assert.equal(b.store.get(fkey),JSON.stringify(visits));
  assert.doesNotMatch(b.html(),/セーブを読み込めません/);
  assert.match(b.html(),/class="game-layout neighborhood-rebuild living-map-home"/);
  b.click('tab','chronicle');
  assert.match(b.chronicleHTML(),/天穿つ白塔/);
  assert.match(b.chronicleHTML(),/発見済み・未支配/);
  b.click('landmark-siege','tokyo-skytree');
  const siege=E.parse(b.store.get(k));
  assert.equal(siege.expedition.landmarkId,'tokyo-skytree');
  assert.equal(siege.expedition.place,'tower');
  assert.match(b.html(),/天穿つ白塔/);
});
test('unavailable storage does not prevent starting or playing', () => {
  const b=browser({},true); b.click('mode','demo'); b.click('depart','wood'); b.click('careful');
  assert.match(b.html(),/茨牙の狼/); assert.equal(b.elements['#save-status'].hidden,false);
});
test('mode progression is isolated and concurrent updates cannot be overwritten', () => {
  const b=browser(); b.click('mode','demo'); b.click('scout','tower');
  const demo=b.store.get('crownless-expedition-v1-demo'); assert.ok(JSON.parse(demo).unlocked.includes('tower'));
  b.click('switch-mode'); assert.deepEqual(JSON.parse(b.store.get('crownless-expedition-v1-walk')).unlocked,['wood']);
  b.click('switch-mode'); assert.ok(JSON.parse(b.store.get('crownless-expedition-v1-demo')).unlocked.includes('tower'));
  const other={...E.initial(),mode:'demo',scrap:123}; b.store.set('crownless-expedition-v1-demo',JSON.stringify(other));
  b.click('depart','wood'); assert.match(b.html(),/別のタブで旅が進んで/);
  assert.equal(JSON.parse(b.store.get('crownless-expedition-v1-demo')).scrap,123);
});
test('individual weapon reinforcement is shown and variants expose their distinct traits', () => {
  const k='crownless-expedition-v1-demo';
  const state={...E.initial(),mode:'demo',scrap:100,owned:['rust','fang','fang_moon','shield','bow'],equipped:'fang_moon'};
  const b=browser({[k]:E.serialize(state),'crownless-expedition-mode':'demo'});
  b.click('tab','gear');
  assert.match(b.html(),/月影の短剣を補強する/);
  assert.match(b.html(),/月影の短剣 · 装備中 · 補強 0\/4/);
  assert.match(b.html(),/回避の気力消費 0/);
  b.click('upgrade');
  assert.match(b.html(),/月影の短剣 · 装備中 · 補強 1\/4/);
  b.click('equip','fang');
  assert.match(b.html(),/牙の短剣 · 装備中 · 補強 0\/4/);
  b.click('equip','shield');
  assert.match(b.html(),/番人の盾 · 装備中 · 補強 0\/4/);
});
test('new variant gear is shown at reinforcement zero despite a maxed legacy journey level', () => {
  const k='crownless-expedition-v1-demo';
  const state={...E.initial(),mode:'demo',level:4,owned:['rust','shield','shield_oath'],equipped:'shield_oath'};
  state.upgrades.shield=4;
  const b=browser({[k]:E.serialize(state),'crownless-expedition-mode':'demo'});
  b.click('tab','gear');
  assert.match(b.html(),/番人の盾 · 補強 4\/4/);
  assert.match(b.html(),/誓壁の盾 · 装備中 · 補強 0\/4/);
  assert.match(b.html(),/誓壁の盾を補強する/);
});

test('deeper choice hints at regional crafting material without awarding a weapon', () => {
  const k='crownless-expedition-v1-demo';
  const state={...E.initial(),mode:'demo',runs:1,expedition:{place:'wood',depth:1,room:4,hp:30,stamina:3,focus:0,potions:2,scrap:9,gear:['fang'],seals:['wood'],enemy:null,stage:'cleared',log:[]}};
  const b=browser({[k]:E.serialize(state),'crownless-expedition-mode':'demo'});
  assert.match(b.html(),/鋭い牙/);
  assert.match(b.html(),/深層 2 へ踏み込む/);
  assert.match(b.html(),/追加素材の可能性/);
  assert.doesNotMatch(b.html(),/血染めの短剣|月影の短剣/);
});
test('forest mid-run encounter surfaces a different enemy and archetype', () => {
  const k='crownless-expedition-v1-demo';
  const state={...E.initial(),mode:'demo',runs:1,expedition:{place:'wood',depth:1,room:2,hp:27,stamina:3,focus:0,potions:2,scrap:4,gear:[],seals:[],enemy:{kind:'forest_hunter',hp:18,maxHp:18,turn:0,depth:1,elite:false,risky:false},stage:'fight',log:['別の足音が近づく。']}};
  const b=browser({[k]:E.serialize(state),'crownless-expedition-mode':'demo'});
  assert.match(b.html(),/苔鎧の狩人/);
  assert.match(b.html(),/狩人型/);
  assert.doesNotMatch(b.html(),/主・茨牙の狼/);
});

test('forest guardian announces its unique pounce intent', () => {
  const k='crownless-expedition-v1-demo';
  const state={...E.initial(),mode:'demo',runs:1,expedition:{place:'wood',depth:1,room:4,hp:25,stamina:3,focus:0,potions:2,scrap:6,gear:[],seals:[],enemy:{kind:'wolf',hp:24,maxHp:24,turn:0,depth:1,elite:true,risky:false},stage:'fight',log:['土地の主が、帰り道を塞いだ。']}};
  const b=browser({[k]:E.serialize(state),'crownless-expedition-mode':'demo'});
  assert.match(b.html(),/主・茨牙の狼/);
  assert.match(b.html(),/飛びかかり/);
  assert.match(b.html(),/主だけの鋭い踏み込み/);
});

test('deep combat surfaces archetype, elite trait, changed action costs and loot stakes', () => {
  const k='crownless-expedition-v1-demo';
  const state={...E.initial(),mode:'demo',runs:2,owned:['rust','fang_moon'],equipped:'fang_moon',expedition:{place:'wood',depth:2,room:4,hp:30,stamina:3,focus:0,potions:2,scrap:12,gear:[],seals:[],enemy:{kind:'wolf',hp:28,maxHp:28,turn:0,depth:2,elite:true,risky:false},stage:'fight',log:['土地の主が、帰り道を塞いだ。《猛攻》の気配。']}};
  const b=browser({[k]:E.serialize(state),'crownless-expedition-mode':'demo'});
  assert.match(b.html(),/速攻型/);
  assert.match(b.html(),/《猛攻》/);
  assert.match(b.html(),/回避/);
  assert.match(b.html(),/気力 −0/);
  assert.match(b.html(),/背嚢：鉄片 12/);
});
test('at-risk loot compares found weapon traits with the equipped weapon before extraction', () => {
  const k='crownless-expedition-v1-demo';
  const state={...E.initial(),mode:'demo',owned:['rust','shield'],equipped:'shield',expedition:{place:'wood',depth:2,room:2,hp:26,stamina:3,focus:0,potions:2,scrap:13,gear:['fang_moon'],seals:[],enemy:null,stage:'path',log:['月影の短剣を発見した。']}};
  const b=browser({[k]:E.serialize(state),'crownless-expedition-mode':'demo'});
  assert.match(b.html(),/AT RISK · 生還で確定/);
  assert.match(b.html(),/現在装備：番人の盾/);
  assert.match(b.html(),/防御で 12 軽減/);
  assert.match(b.html(),/＋ 月影の短剣/);
  assert.match(b.html(),/未帰還 · .*回避の気力消費 0/);
});

test('return report compares newly banked variants and sends player to gear tab', () => {
  const k='crownless-expedition-v1-demo';
  const state={...E.initial(),mode:'demo',owned:['rust','fang_blood'],report:{died:false,place:'wood',depth:2,scrap:14,gear:['fang_blood'],newGear:['fang_blood'],hp:18,cleared:['wood']}};
  const b=browser({[k]:E.serialize(state),'crownless-expedition-mode':'demo'});
  assert.match(b.html(),/新しい一本を、火へ/);
  assert.match(b.html(),/血染めの短剣/);
  assert.match(b.html(),/体力半分以下で攻撃 \+2/);
  assert.match(b.html(),/持ち帰った装備を比べる/);
});



test('safe return with sufficient materials offers direct forge handoff without free crafting', () => {
  const key='crownless-expedition-v1-demo';
  const base=E.initial();
  const report={died:false,place:'wood',depth:1,scrap:6,gear:[],newGear:[],duplicates:[],hp:24,cleared:[],materials:{...base.materials,wolfFang:1}};
  const s={...base,mode:'demo',scrap:9,materials:{...base.materials,wolfFang:2},report};
  const b=browser({'crownless-expedition-mode':'demo',[key]:E.serialize(s)});
  assert.match(b.html(),/data-action="report-forge"/);
  assert.match(b.html(),/今すぐ鍛冶師に渡す/);
  b.click('report-forge');
  const saved=E.parse(b.store.get(key));
  assert.equal(saved.report,null);
  assert.equal(saved.activeCharacter,1);
  assert.equal(saved.scrap,9,'handoff does not consume currency');
  assert.equal(saved.materials.wolfFang,2,'handoff does not consume materials');
  assert.equal(saved.owned.includes('forged_fang'),false,'smith crafting remains an explicit choice');
  assert.match(b.html(),/鍛冶師が/);
  assert.match(b.html(),/data-action="craft-item" data-value="forged_fang"/);
  b.click('craft-item','forged_fang');
  assert.equal(E.parse(b.store.get(key)).owned.includes('forged_fang'),true);
});

test('first forest craft handoff offers an equipped rematch through the actual action route', () => {
  const key='crownless-expedition-v1-demo';
  const b=browser({},false,false,true);
  const saved=()=>E.parse(b.store.get(key));
  b.click('mode','demo');
  b.click('tab','explore');
  b.click('depart','wood');
  const wolfRoute=[21,22,23,18,13,8];
  for (const id of wolfRoute) b.click('field-step',String(id));
  assert.equal(saved().expedition.enemy.kind,'wolf');
  b.click('auto-fight');
  assert.equal(saved().materials.wolfFang,0,'fang is not banked in the field');
  for (const id of [13,18,17,18,13,8,9,4]) b.click('field-step',String(id));
  const returned=saved();
  assert.equal(returned.report.died,false);
  assert.equal(returned.materials.wolfFang,2);
  assert.equal(returned.scrap,11);
  assert.match(b.html(),/data-action="report-forge"/);
  b.click('report-forge');
  assert.equal(saved().activeCharacter,1);
  assert.equal(saved().materials.wolfFang,2);
  b.click('craft-item','forged_fang');
  assert.equal(saved().materials.wolfFang,0);
  assert.equal(saved().scrap,7);
  const crafted=b.store.get(key);
  b.click('craft-item','forged_fang');
  assert.equal(b.store.get(key),crafted,'repeat craft does not consume more material');
  const reload=browser({'crownless-expedition-mode':'demo',[key]:crafted},false,false,true);
  reload.click('tab','gear');
  reload.click('craft-item','forged_fang');
  assert.equal(reload.store.get(key),crafted,'reload cannot duplicate the crafted weapon');
  b.click('character','0');
  b.click('equip','forged_fang');
  assert.equal(saved().equipped,'forged_fang');
  assert.match(b.html(),/この装備で囁きの森へもう一度/,'direct forge route must retain the return destination');
  const prepared=saved();
  const walk=(s)=>wolfRoute.reduce((n,id)=>E.act(n,'field-step:'+id),E.start(s,'wood'));
  const baseline=walk(E.equip(prepared,'rust'));
  b.click('depart','wood');
  for (const id of wolfRoute) b.click('field-step',String(id));
  const upgraded=saved();
  assert.deepEqual(upgraded.expedition.enemy,baseline.expedition.enemy);
  const oldHp=baseline.expedition.enemy.hp;
  const newHp=upgraded.expedition.enemy.hp;
  const baseDamage=oldHp-E.act(baseline,'strike').expedition.enemy.hp;
  b.click('strike');
  const craftedDamage=newHp-saved().expedition.enemy.hp;
  assert.equal(baseDamage,7);
  assert.equal(craftedDamage,10);
});

test('forge handoff never appears on failure or while duplicate loot is unresolved', () => {
  const k='crownless-expedition-v1-demo',base=E.initial();
  const report={died:true,place:'wood',depth:1,scrap:0,gear:[],newGear:[],duplicates:[],hp:0,cleared:[],materials:{...base.materials}};
  const seed=s=>({'crownless-expedition-mode':'demo',[k]:E.serialize(s)});
  let b=browser(seed({...base,mode:'demo',scrap:10,materials:{...base.materials,wolfFang:2},report}));
  assert.doesNotMatch(b.html(),/data-action="report-forge"/);
  const safe={...report,died:false,hp:22,duplicates:[{id:'rust',quality:0,decision:null}]};
  b=browser(seed({...base,mode:'demo',scrap:10,materials:{...base.materials,wolfFang:2},report:safe}));
  assert.doesNotMatch(b.html(),/data-action="report-forge"/);
});

test('camp home presents a persistent neighborhood and local expedition action', () => {
  const b=browser(); b.click('mode','demo');
  assert.match(b.html(),/living-map-home/);
  assert.match(b.html(),/最後の焚き火/);
  assert.match(b.html(),/西の木立/);
  assert.match(b.html(),/未開拓/);
  assert.match(b.html(),/data-action="district"/);
  assert.match(b.html(),/nearby-tile-stamp/);
  assert.match(b.html(),/nearby-paper-map/);
  assert.match(b.html(),/<\/section><nav class="camp-tabs bottom-navigation"/);
  assert.match(b.html(),/囁きの森へ遠征/);
  assert.match(b.html(),/土地を発見/);
  b.click('scout','tower');
  assert.match(b.html(),/鐘なき塔/);
  assert.match(b.html(),/北の見張り跡/);
  b.click('depart','tower');
  assert.match(b.html(),/最初の足跡/);
});

test('core camp nav owns six stable buttons and journal views are reversible', () => {
  const b=browser(); b.click('mode','demo');
  const nav=b.html().match(/<nav class="camp-tabs bottom-navigation"[^>]*>([\s\S]*?)<\/nav>/);
  assert.ok(nav,'dock must be included in initial camp markup');
  const buttons=[...nav[1].matchAll(/<button\b[^>]*>/g)].map(m=>m[0]);
  assert.equal(buttons.length,6);
  for(const button of buttons) assert.match(button,/class="[^"]*bottom-navigation-item/);
  assert.deepEqual(buttons.map(v=>(v.match(/data-action="([^"]+)"/)||[])[1]),['tab','tab','tab','tab','tab','tab']);
  assert.deepEqual(buttons.map(v=>(v.match(/aria-current="([^"]+)"/)||[])[1]),['page','false','false','false','false','false']);
  assert.deepEqual(buttons.map(v=>(v.match(/data-value="([^"]+)"/)||[])[1]),
    ['explore','home','gear','codex','chronicle','status']);
  b.click('tab','gear');
  const gear=b.html().match(/<nav class="camp-tabs bottom-navigation"[^>]*>([\s\S]*?)<\/nav>/)[1];
  assert.match(gear,/data-value="gear" aria-current="page"/);
  b.click('tab','codex');
  assert.match(b.html(),/class="codex-panel"/);
  assert.match(b.html(),/data-value="codex" aria-current="page"/);
  b.click('tab','chronicle');
  assert.match(b.html(),/class="chronicle-panel"/);
  assert.match(b.html(),/data-value="chronicle" aria-current="page"/);
  b.click('tab','explore');
  assert.match(b.html(),/class="nearby-track-board"/);
  assert.match(b.html(),/囁きの森へ遠征/);
  b.click('tab','home');
  assert.match(b.html(),/class="home-portrait"/);
  b.click('tab','gear');
  assert.match(b.html(),/class="gear-list"/);
});

test('home UI builds from banked materials, changes the map picture and safely renames the saved home', () => {
  const s={...E.initial(),mode:'demo'}; s.neighborhood.wood=2; s.neighborhood.stone=1;
  const key='crownless-expedition-v1-demo';
  const b=browser({'crownless-expedition-mode':'demo',[key]:E.serialize(s)});
  b.click('tab','home'); b.click('home-build','forge');
  const built=E.parse(b.store.get(key));
  assert.deepEqual(built.neighborhood.buildings,['forge']);
  assert.equal(built.neighborhood.wood,0);
  assert.match(b.html(),/焚き火に鍛冶小屋が建った拠点/);
  b.elements['#home-name'].value='<旅人の村>';
  b.click('home-name');
  assert.match(b.html(),/&lt;旅人の村&gt;/);
  assert.equal(E.parse(b.store.get(key)).neighborhood.name,'<旅人の村>');
  b.click('tab','explore');
  assert.match(b.html(),/建物 1/);
  b.click('tab','gear');
  assert.match(b.html(),/鉄片 2 で補強する/);
});

test('walk district identity survives reload using the same rounded origin, with no precise fix saved', () => {
  const b=browser(); b.click('mode','walk'); b.click('gps');
  b.callbacks.ok({coords:{latitude:35.00041,longitude:139.00047,accuracy:10,speed:0}});
  b.click('gps'); b.callbacks.ok({coords:{latitude:35.0004,longitude:139.005,accuracy:10,speed:0}});
  const first=E.parse(b.store.get('crownless-expedition-v1-walk')).neighborhood;
  const anchor=b.store.get('crownless-expedition-v1-walk-anchor');
  assert.doesNotMatch(anchor,/35\.00041|139\.00047/);
  const reloaded=browser(Object.fromEntries(b.store));
  reloaded.click('gps'); reloaded.callbacks.ok({coords:{latitude:35.0004,longitude:139.005,accuracy:10,speed:0}});
  const again=E.parse(reloaded.store.get('crownless-expedition-v1-walk')).neighborhood;
  assert.equal(again.selected,first.selected);
  assert.equal(again.districts.length,first.districts.length);
  assert.equal(reloaded.store.get('crownless-expedition-v1-walk-anchor'),anchor);
});

test('smith recipes show exact missing materials, source and ready-to-craft next action', () => {
  const key='crownless-expedition-v1-demo';
  const base={...E.initial(),mode:'demo',scrap:2};
  base.materials.wolfFang=1;
  const missing=browser({'crownless-expedition-mode':'demo',[key]:E.serialize(base)});
  missing.click('tab','gear');
  assert.match(missing.html(),/data-recipe-progress="forged_fang">不足：狼牙 あと1個（囁きの森） · 鉄片 あと2個/);
  base.materials.wolfFang=2; base.scrap=4;
  const ready=browser({'crownless-expedition-mode':'demo',[key]:E.serialize(base)});
  ready.click('tab','gear');
  assert.match(ready.html(),/素材が揃った。鍛冶師に交代して製作しよう。/);
  ready.click('character','1');
  assert.match(ready.html(),/素材が揃った。製作できる。/);
  ready.click('craft-item','forged_fang');
  assert.match(ready.html(),/製作済み · 倉庫から装備できる/);
});

test('smith commission is accessible in the gear UI and saves as a single pending NPC job', () => {
  const k='crownless-expedition-v1-demo';
  const s={...E.initial(),mode:'demo',scrap:10};
  s.materials.wolfFang=2;
  const b=browser({[k]:E.serialize(s),'crownless-expedition-mode':'demo'});
  b.click('tab','gear');
  assert.match(b.html(),/工房への依頼 · 架空のNPC/);
  assert.match(b.html(),/森の斥候に装備を納品/);
  b.click('character','1');
  b.click('commission','wood');
  let saved=JSON.parse(b.store.get(k));
  assert.equal(saved.commission.pending,'wood');
  assert.equal(saved.materials.wolfFang,0);
  assert.equal(saved.scrap,6);
  assert.deepEqual(saved.owned,['rust']);
  const prev=b.store.get(k);
  b.click('commission','wood');
  assert.equal(b.store.get(k),prev,'same commission cannot drain twice');
  assert.match(b.html(),/納品は完了/);
  b.click('character','0');
  b.click('depart','wood');
  saved=JSON.parse(b.store.get(k));
  assert.equal(saved.expedition.place,'wood');
});

test('normal combat offers one-tap resolution first with optional tactical controls', () => {
  const b=browser();
  b.click('mode','demo');
  b.click('depart','wood');
  b.click('careful');
  assert.match(b.html(),/data-action="auto-fight"/);
  assert.match(b.html(),/⚔ この戦闘を一気に決着/);
  assert.match(b.html(),/<section class="combat-situation">/);
  assert.match(b.html(),/<details class="combat-manual" ><summary>自分で戦う · 4つの行動から選ぶ<\/summary>/);
  assert.match(b.html(),/data-action="strike"/);
  assert.match(b.html(),/data-action="heavy"/);
  assert.match(b.html(),/data-action="guard"/);
  assert.match(b.html(),/data-action="dodge"/);
  assert.match(b.html(),/<details class="combat-support"><summary><span class="combat-support-closed">薬草・撤退・戦闘記録/);
  assert.match(b.html(),/data-action="flee"/,'retreat is still available via the supply/details panel');
  assert(b.html().indexOf('data-action="auto-fight"')<b.html().indexOf('data-action="strike"'),'one-click result is more prominent than manual tactics');
  b.click('auto-fight');
  assert.match(b.html(),/戦闘をまとめて決着/);
  assert.doesNotMatch(b.html(),/data-action="auto-fight"/);
  const saved=JSON.parse(b.store.get('crownless-expedition-v1-demo'));
  assert.equal(saved.expedition.room,1);
  assert.equal(saved.expedition.materials.wolfFang,1);
  assert.equal(saved.materials.wolfFang,0);
  assert.deepEqual(E.parse(E.serialize(saved)),saved);
});

test('revisited district reveals a named persistent NPC trace in its main detail', () => {
  const state={...E.initial(),mode:'demo'};
  state.neighborhood.districts[0].aided=true;
  const seed={'crownless-expedition-mode':'demo','crownless-expedition-v1-demo':E.serialize(state)};
  const b=browser(seed);
  assert.match(b.html(),/data-action="depart" data-value="wood"/);
  b.click('nearby-view','detail');
  assert.match(b.html(),/data-action="action-forest-lab"/);
  assert.match(b.html(),/district-trace/);
  assert.match(b.html(),/この土地に残った変化：斥候の道標/);
  assert.match(b.html(),/最初に倒した敵から狼牙 \+1/);
  assert.match(b.html(),/✦ この土地に残った変化/);
  const before=b.store.get('crownless-expedition-v1-demo');
  assert.deepEqual(E.parse(before),state);
});

test('fictional traveler supplies appear on selected district and vanish when used once',()=>{
  const s={...E.initial(),mode:'demo'};
  s.neighborhood.districts[0].visitor='supplies';
  const key='crownless-expedition-v1-demo';
  const b=browser({'crownless-expedition-mode':'demo',[key]:E.serialize(s)});
  assert.match(b.html(),/薬師の荷/);
  b.click('nearby-view','detail');
  assert.match(b.html(),/架空NPCが残したもの：薬師の補給袋/);
  assert.match(b.html(),/この土地からの次の遠征に薬草 \+1/);
  b.click('nearby-view','map');
  b.click('depart','wood');
  const departed=JSON.parse(b.store.get(key));
  assert.equal(departed.expedition.potions,3);
  assert.equal(departed.neighborhood.districts[0].visitor,'used');
  assert.match(departed.expedition.log.join(' '),/架空NPC/);
  assert.deepEqual(E.parse(E.serialize(departed)),departed);
  b.click('return');
  b.click('continue');
  b.click('tab','explore');
  assert.doesNotMatch(b.html(),/薬師の荷/);
  b.click('nearby-view','detail');
  assert.doesNotMatch(b.html(),/架空NPCが残したもの：薬師の補給袋/);
  assert.match(b.html(),/補給袋は受け取った/);
});

test('real GPS discovers a landmark and exposes its fantasy entry even when far from home',()=>{
  const b=browser(); b.click('mode','walk');
  b.click('gps'); b.callbacks.ok({coords:{latitude:35.658656,longitude:139.745364,accuracy:8,speed:0}});
  const key='crownless-travel-footprints-v1-walk';
  assert.equal(F.parse(b.store.get(key)).places[0].id,'tokyo-tower');
  assert.ok(b.callbacks.showFootprints);
  assert.match(b.html(),/chronicle-panel/);
  assert.ok(E.parse(b.store.get('crownless-expedition-v1-walk')).unlocked.includes('tower'));
  b.click('tab','explore'); b.click('gps'); b.callbacks.ok({coords:{latitude:34.68734,longitude:135.526,accuracy:8,speed:0}});
  assert.equal(F.parse(b.store.get(key)).places.length,2);
  assert.match(b.html(),/chronicle-panel/);
  assert.equal(F.parse(browser(Object.fromEntries(b.store)).store.get(key)).places.length,2);
});
test('simulated landmark tour and later return require no text input',()=>{
  const b=browser(); b.click('mode','demo');
  b.click('travel-demo','home');
  const key='crownless-travel-footprints-v1-demo';
  assert.equal(F.parse(b.store.get(key)).places[0].id,'tokyo-tower');
  b.click('tab','explore'); b.click('travel-demo','skytree');
  b.click('tab','explore'); b.click('travel-demo','far');
  assert.equal(F.parse(b.store.get(key)).places.length,3);
  b.click('tab','explore'); b.click('travel-demo','return');
  const tower=F.parse(b.store.get(key)).places.find(p=>p.id==='tokyo-tower');
  assert.equal(tower.visits.length,2);
  assert.equal(b.store.get('crownless-travel-footprints-v1-walk'),undefined);
});
test('an unregistered GPS area does not create a fake landmark',()=>{
  const b=browser(); b.click('mode','walk'); b.click('gps');
  b.callbacks.ok({coords:{latitude:35.7521,longitude:139.8623,accuracy:8,speed:0}});
  assert.equal(b.store.get('crownless-travel-footprints-v1-walk'),undefined);
  assert.match(b.html(),/まだ登録済みの名所がない/);
});


test('discovering Tokyo Tower enables entering its own named siege after returning home',()=>{
  const b=browser();b.click('mode','demo');b.click('travel-demo','home');
  b.click('landmark-siege','tokyo-tower');
  const saved=E.parse(b.store.get('crownless-expedition-v1-demo'));
  assert.equal(saved.expedition.landmarkId,'tokyo-tower');
  assert.equal(saved.expedition.place,'tower');
  assert.match(b.html(),/最初の足跡/);
  // Entered siege is not captured yet.
  assert.deepEqual(saved.claimedLandmarks,[]);
});
test('landmark conquest feedback is displayed after real boss victory and safe return',()=>{
  const key='crownless-expedition-v1-demo';
  let s=E.startLandmark(E.discover({...E.initial(),mode:'demo'},'tower'),'tower','tokyo-tower');
  s.expedition.stage='cleared';
  s.expedition.room=4;
  s.expedition.seals=['tower'];
  const b=browser({'crownless-expedition-mode':'demo',[key]:E.serialize(s)});
  b.click('return');
  assert.deepEqual(E.parse(b.store.get(key)).claimedLandmarks,['tokyo-tower']);
  assert.match(b.html(),/紅蓮の望楼を支配！/);
  assert.match(b.html(),/あなたの旗が旅の地図に刻まれた/);
  assert.match(b.html(),/この名所からの次の遠征で薬草 \+1/);
});

test('opening the travel atlas never silently rewrites the active demo game save',()=>{
  const b=browser({},false,true);
  b.click('mode','demo');
  b.click('travel-demo','home');
  const key='crownless-expedition-v1-demo';
  const before=b.store.get(key);
  assert.ok(before);
  assert.match(b.chronicleHTML(),/紅蓮の望楼/);
  assert.equal(b.store.get(key),before,'travel map rendering must be read-only');
  b.click('landmark-siege','tokyo-tower');
  const saved=E.parse(b.store.get(key));
  assert.equal(saved.expedition.landmarkId,'tokyo-tower');
  assert.doesNotMatch(b.html(),/別のタブで旅が進んでいます/);
});

test('boss victory -> return -> continue automatically reveals the visible flag on the real atlas',()=>{
  const key='crownless-expedition-v1-demo', landmark='tokyo-tower';
  let saved=E.startLandmark(E.discover({...E.initial(),mode:'demo'},'tower'),'tower',landmark);
  saved.expedition.stage='cleared';saved.expedition.room=4;saved.expedition.seals=['tower'];
  saved=E.act(saved,'return');
  const footprint=F.record(F.initial(),{latitude:35.658656,longitude:139.745364,accuracy:8,speed:0},'2026-10-10').journal;
  const b=browser({'crownless-expedition-mode':'demo',[key]:E.serialize(saved),
    'crownless-travel-footprints-v1-demo':JSON.stringify(footprint)},false,true);
  assert.match(b.html(),/紅蓮の望楼を支配！/);
  b.click('continue');
  assert.match(b.html(),/class="chronicle-panel"/);
  assert.match(b.chronicleHTML(),/紅蓮の望楼/);
  assert.match(b.chronicleHTML(),/⚑ あなたの支配拠点/);
  assert.match(b.chronicleHTML(),/⚑ 紅蓮の望楼に支配の旗が立った！/);
  assert.deepEqual(E.parse(b.store.get(key)).claimedLandmarks,[landmark]);
  const reload=browser(Object.fromEntries(b.store),false,true);
  reload.click('nearby-view','detail');
  assert.match(reload.html(),/class="landmark-status-strip"/);
  assert.match(reload.html(),/⚑ 紅蓮の望楼/);
  reload.click('landmark-map',landmark);
  assert.match(reload.chronicleHTML(),/⚑ あなたの支配拠点/);
});

test('a landmark retreat visibly keeps the flag down and explains the remaining condition',()=>{
  const key='crownless-expedition-v1-demo',landmark='tokyo-tower';
  const unfinished=E.act(E.startLandmark(E.discover({...E.initial(),mode:'demo'},'tower'),'tower',landmark),'return');
  const footprint=F.record(F.initial(),{latitude:35.658656,longitude:139.745364,accuracy:8,speed:0},'2026-10-10').journal;
  const b=browser({'crownless-expedition-mode':'demo',[key]:E.serialize(unfinished),
    'crownless-travel-footprints-v1-demo':JSON.stringify(footprint)},false,true);
  b.click('continue');
  assert.match(b.chronicleHTML(),/まだ未支配/);
  assert.match(b.chronicleHTML(),/土地の主を倒して生還/);
  assert.doesNotMatch(b.chronicleHTML(),/⚑ あなたの支配拠点/);
});

test('REAL click-path: a named landmark guardian dies, the flag CTA appears, and safe return persists conquest',()=>{
  const key='crownless-expedition-v1-demo', id='tokyo-tower';
  const fix={latitude:35.658656,longitude:139.745364,accuracy:8,speed:0};
  const footprint=F.record(F.initial(),fix,'2026-10-10').journal;
  let s=E.startLandmark(E.discover({...E.initial(),mode:'demo'},'tower'),'tower',id);
  s.expedition.room=4;
  s=E.act(s,'careful'); // The real engine spawns the guardian and its reward transition.
  assert.equal(s.expedition.enemy.elite,true);
  s.expedition.enemy.hp=1; // Shorten only the boss HP; never fabricate cleared/seals.
  const b=browser({'crownless-expedition-mode':'demo',[key]:E.serialize(s),
     'crownless-travel-footprints-v1-demo':JSON.stringify(footprint)},false,true);
  assert.match(b.html(),/紅蓮の望楼/);
  assert.match(b.html(),/守護者を攻略中/);
  b.click('strike'); // Actual browser click + E.act -> victory().
  const beaten=E.parse(b.store.get(key));
  assert.equal(beaten.expedition.stage,'cleared');
  assert.ok(beaten.expedition.seals.includes('tower'));
  assert.deepEqual(beaten.claimedLandmarks,[],'victory is provisional until safe return');
  assert.match(b.html(),/紅蓮の望楼を制圧した/);
  assert.match(b.html(),/⚑ 旗を立てて帰還する/);
  b.click('return'); // Actual browser click + finish().
  const returned=E.parse(b.store.get(key));
  assert.deepEqual(returned.claimedLandmarks,[id]);
  assert.match(b.html(),/紅蓮の望楼を支配！/);
  b.click('continue');
  assert.match(b.chronicleHTML(),/⚑ あなたの支配拠点/);
  const loaded=browser(Object.fromEntries(b.store),false,true);
  loaded.click('nearby-view','detail');
  assert.match(loaded.html(),/⚑ 紅蓮の望楼/);
  loaded.click('landmark-map',id);
  assert.match(loaded.chronicleHTML(),/⚑ あなたの支配拠点/);
});
test('generic tower guardian victory cannot silently masquerade as a named landmark capture',()=>{
  const key='crownless-expedition-v1-demo',id='tokyo-tower';
  const fix={latitude:35.658656,longitude:139.745364,accuracy:8,speed:0};
  const footprint=F.record(F.initial(),fix,'2026-10-10').journal;
  let s=E.start(E.discover({...E.initial(),mode:'demo'},'tower'),'tower');
  s.expedition.room=4;
  s=E.act(s,'careful');
  s.expedition.enemy.hp=1;
  s=E.act(s,'strike');
  assert.equal(s.expedition.stage,'cleared');
  s=E.act(s,'return');
  assert.deepEqual(s.claimedLandmarks,[]);
  const b=browser({'crownless-expedition-mode':'demo',[key]:E.serialize(s),
    'crownless-travel-footprints-v1-demo':JSON.stringify(footprint)},false,true);
  b.click('continue');
  b.click('tab','chronicle');
  assert.match(b.chronicleHTML(),/この地域種別の主を倒した履歴はありますが、この名所の攻略記録ではありません/);
  assert.doesNotMatch(b.chronicleHTML(),/⚑ あなたの支配拠点/);
});

test('a newly discovered event opens a higher-stakes hunt; a shop changes actual crafting stock', () => {
  const N=require('../src/neighborhood.js');
  let s={...E.initial(),mode:'demo',scrap:7};
  s=E.discoverDistrict(s,N.cell(400,0)); // First tower = event.
  s=E.discoverDistrict(s,N.cell(800,0)); // Second tower = shop.
  const key='crownless-expedition-v1-demo';
  const b=browser({'crownless-expedition-mode':'demo',[key]:E.serialize(s)},false,false,false,true);
  b.click('nearby-view','detail');
  assert.match(b.html(),/交易路を発見/);
  assert.match(b.html(),/鐘鉄/);
  b.click('poi','trade-material');
  const traded=E.parse(b.store.get(key));
  assert.equal(traded.scrap,4);
  assert.equal(traded.materials.watchIron,1);
  assert.match(b.html(),/共同倉庫へ \+1/);
  b.click('district','0,1');
  assert.match(b.html(),/異変の手掛かり/);
  assert.match(b.html(),/鐘の謎を調べる/);
  b.click('nearby-view','detail');
  assert.match(b.html(),/鐘の手掛かりを追って出発/);
  b.click('poi','clue');
  let current=E.parse(b.store.get(key));
  assert.equal(current.expedition.stage,'path');
  assert.equal(current.expedition.tower.rumor,true);
  assert.match(b.html(),/鐘がないのに/);
  for(const tile of [21,22])b.click('tower-step',String(tile));
  assert.match(b.html(),/床下の鐘の音を追う/);
  assert.match(b.html(),/鎧の足音を追う/);
  for(const tile of [23,18,19,14,9])b.click('tower-step',String(tile));
  current=E.parse(b.store.get(key));
  assert.equal(current.expedition.stage,'fight');
  assert.equal(current.expedition.enemy.clue,true);
  assert.equal(current.expedition.enemy.risky,true);
  assert.match(b.html(),/鐘守の亡兵/);
});


test('tower mystery shows an actionable design reward and smith recipe after safe return',()=>{
  const N=require('../src/neighborhood.js');
  let discovered=E.discoverDistrict({...E.initial(),mode:'demo'},N.cell(400,0));
  const key='crownless-expedition-v1-demo';
  const before=browser({'crownless-expedition-mode':'demo',[key]:E.serialize(discovered)},false,false,false,true);
  before.click('nearby-view','detail');
  assert.match(before.html(),/鐘の手掛かりを追って出発/);
  assert.match(before.html(),/鎧の足音の奥に何があるのか/);
  assert.doesNotMatch(before.html(),/固有の発見：鐘守の亡兵|返し棘の盾|討伐で鐘鉄/,
    'the undiscovered bell mystery must not reveal the guardian reward');
  before.click('tab','gear');
  assert.match(before.html(),/塔の秘伝設計図/);
  assert.doesNotMatch(before.html(),/data-action="craft-item" data-value="shield_thorn"/);
  before.click('tab','explore');
  before.click('poi','clue');
  for(const tile of [21,22,23,18,19,14,9])before.click('tower-step',String(tile));
  const fight=JSON.parse(before.store.get(key));
  assert.equal(fight.expedition.enemy.clue,true);
  fight.expedition.enemy.hp=1;
  let won=E.act(fight,'strike');
  assert.equal(won.expedition.foundDesign,'shield_thorn');
  const onTheRoad=browser({'crownless-expedition-mode':'demo',[key]:E.serialize(won)});
  assert.match(onTheRoad.html(),/生還すれば鍛冶師に製法が伝わる/);
  onTheRoad.click('return');
  assert.match(onTheRoad.html(),/新しい製作レシピを解放：返し棘の盾/);
  onTheRoad.click('continue');
  assert.match(onTheRoad.html(),/返し棘の盾/);
  assert.doesNotMatch(onTheRoad.html(),/塔の秘伝設計図/);
  const final=JSON.parse(onTheRoad.store.get(key));
  assert.equal(final.designs.shield_thorn,'0,1');
  assert.deepEqual(E.parse(E.serialize(final)),final);
});


test('restored tower map and Yuno are visible after safe return, and bell signal opens real combat',()=>{
  const N=require('../src/neighborhood.js');
  const origin=N.cell(400,0);
  let state=E.discoverDistrict({...E.initial(),mode:'demo'},origin);
  const key='crownless-expedition-v1-demo';
  const before=browser({'crownless-expedition-mode':'demo',[key]:E.serialize(state)});
  assert.doesNotMatch(before.html(),/鐘守の弟子・ユノ/);
  assert.doesNotMatch(before.html(),/data-action="bell-depart"/);
  state=E.startWithLocalClue(state);
  for(const tile of [21,22,23,18,19,14,9])state=E.act(state,'tower-step:'+tile);
  state.expedition.enemy.hp=1;
  state=E.act(E.act(state,'strike'),'return');
  const returned=browser({'crownless-expedition-mode':'demo',[key]:E.serialize(state)});
  assert.match(returned.html(),/再訪すると鐘守の弟子・ユノに会える/);
  returned.click('continue');
  returned.click('tab','explore');
  assert.match(returned.html(),/restored-bell/);
  assert.match(returned.html(),/🔔 鐘が戻った/);
  returned.click('nearby-view','detail');
  assert.match(returned.html(),/鐘守の弟子・ユノ/);
  assert.match(returned.html(),/鐘が戻った見張り跡/);
  assert.match(returned.html(),/data-action="bell-depart"/);
  const restored=JSON.parse(returned.store.get(key));
  assert.equal(restored.designs.shield_thorn,'0,1');
  returned.click('bell-depart');
  const departed=JSON.parse(returned.store.get(key));
  assert.equal(departed.expedition.focus,3);
  assert.match(returned.html(),/修復された鐘が鳴る/);
  assert.deepEqual(E.parse(E.serialize(departed)),departed);
});


test('character sheet shows actual equipped stats and learned exploration skill', () => {
  const s={...E.initial(),mode:'demo',runs:4,victories:3,designs:{fang_moon:'wood'},scrap:24};
  s.characters[0].skills.trailReading=true;
  s.owned.push('fang_moon'); s.equipped='fang_moon';s.characters[0].equipped='fang_moon';
  const key='crownless-expedition-v1-demo';
  const b=browser({'crownless-expedition-mode':'demo',[key]:E.serialize(s)});
  const before=b.store.get(key);
  b.click('tab','status');
  assert.match(b.html(),/プレイヤーのステータス/);
  assert.match(b.html(),/獣道読み/);
  assert.match(b.html(),/習得済み/);
  assert.match(b.html(),/月影の短剣/);
  assert.match(b.html(),/武器の基礎攻撃/);
  assert.match(b.html(),/遠征 <b>4<\/b> 回/);
  assert.match(b.html(),/帰還 <b>3<\/b> 回/);
  assert.match(b.html(),/アカウント共有/);
  assert.equal(b.store.get(key),before,'visiting status must not change save');
  b.click('tab','gear'); assert.match(b.html(),/class="gear-list"/);
  b.click('tab','status'); assert.match(b.html(),/獣道読み/);
});
test('status character browsing is read-only and shows role-specific real progress', () => {
  const s={...E.initial(),mode:'demo'};
  s.characters[1].experience=3;
  const key='crownless-expedition-v1-demo';
  const b=browser({'crownless-expedition-mode':'demo',[key]:E.serialize(s)});
  b.click('tab','status'); const saved=b.store.get(key);
  assert.match(b.html(),/未習得/);
  b.click('status-view','1');
  assert.match(b.html(),/見習い鍛冶師/);
  assert.match(b.html(),/鍛冶の仕事 3 回/);
  assert.match(b.html(),/閲覧中/);
  b.click('status-view','2');
  assert.match(b.html(),/交易技術は未実装/);
  assert.equal(b.store.get(key),saved);
  b.click('tab','gear');
  b.click('character','1');
  b.click('tab','status');
  assert.match(b.html(),/鍛冶職人 · 操作中/);
  assert.equal(E.parse(b.store.get(key)).activeCharacter,1);
});
test('status screen remains accessible with old migrated character records', () => {
  const s={...E.initial(),mode:'demo'}; s.characters.forEach(c=>delete c.skills);
  const key='crownless-expedition-v1-demo';
  const b=browser({'crownless-expedition-mode':'demo',[key]:JSON.stringify(s)});
  b.click('tab','status');
  assert.match(b.html(),/探索技能/);
  assert.match(b.html(),/獣道読み/);
  assert.doesNotMatch(b.html(),/NaN|undefined/);
  b.click('settings');
  assert.equal(b.elements['#help'].hidden,false);
});

test('trained explorer can reveal a hidden fen route from the phone UI and return with new recipe',()=>{
  let s=E.discover({...E.initial(),mode:'demo'},'fen');
  s.characters[0].skills.trailReading=true;
  s=E.start(s,'fen');
  for(const id of [21,16,11])s=E.act(s,'fen-step:'+id);
  const key='crownless-expedition-v1-demo';
  const b=browser({'crownless-expedition-mode':'demo',[key]:E.serialize(s)});
  assert.match(b.html(),/data-fen-reader="true"/);
  assert.match(b.html(),/data-fen-trail="false"/);
  assert.match(b.html(),/data-action="fen-step" data-value="6"/);
  assert.match(b.html(),/足跡が消えた水面を調べる/);
  b.click('fen-step','6');
  assert.match(b.html(),/古い踏み石が現れた/);
  assert.match(b.html(),/data-fen-trail="true"/);
  b.click('fen-step','6');
  assert.equal(E.parse(b.store.get(key)).expedition.fen.pos,6);
  b.click('fen-step','7');
  assert.match(b.html(),/灰羽の長弓/);
  assert.equal(E.parse(b.store.get(key)).designs.bow_hunter,undefined);
  b.click('return');
  assert.match(b.html(),/新しい製作レシピを解放：灰羽の長弓/);
  assert.equal(E.parse(b.store.get(key)).designs.bow_hunter,'fen');
  b.click('continue');
  b.click('tab','gear');
  assert.match(b.html(),/灰羽の長弓/);
  assert.doesNotMatch(b.html(),/湿原の灰羽の製法/);
  b.click('tab','status');
  assert.match(b.html(),/湿原でも水面へ続く獣道/);
  assert.deepEqual(E.parse(b.store.get(key)).designs,{bow_hunter:'fen'});
});

test('untrained explorer receives no UI action on the hidden fen causeway',()=>{
  let s=E.discover({...E.initial(),mode:'demo'},'fen');
  s=E.start(s,'fen');
  for(const id of [21,16,11])s=E.act(s,'fen-step:'+id);
  const key='crownless-expedition-v1-demo';
  const b=browser({'crownless-expedition-mode':'demo',[key]:E.serialize(s)});
  assert.match(b.html(),/data-fen-reader="false"/);
  assert.doesNotMatch(b.html(),/data-action="fen-step" data-value="6"/);
  b.click('fen-step','6');
  assert.equal(E.parse(b.store.get(key)).expedition.fen.trail,false);
});

test('first-screen skill unlock is unmistakable, persists through reload, then opens the learned status',()=>{
  let s=E.start({...E.initial(),mode:'demo'},'wood');
  for(const to of [21,22,23,18])s=E.act(s,'field-step:'+to);
  assert.equal(s.expedition.field.tracks,true,'player must really inspect the tracks');
  assert.equal(s.characters[0].skills.trailReading,undefined,'finding tracks does not grant skills before return');
  assert.match(s.expedition.log[0],/生還すると、新しい探索技術《獣道読み》/);
  const key='crownless-expedition-v1-demo';
  const b=browser({'crownless-expedition-mode':'demo',[key]:E.serialize(s)},false,false,true);
  assert.match(b.html(),/skill-learning-hint/);
  assert.match(b.html(),/無事に生還すると習得！/);
  b.click('return');
  const reported=E.parse(b.store.get(key));
  assert.equal(reported.report.newSkill,'trailReading');
  assert.equal(reported.characters[0].skills.trailReading,true);
  const html=b.html();
  assert.match(html,/skill-unlock-report/);
  assert.match(html,/SKILL UNLOCKED · 新しい探索技能/);
  assert.match(html,/《獣道読み》を習得！/);
  assert.match(html,/以前歩いた森の小道や、湿原の水辺/);
  assert(html.indexOf('skill-unlock-spotlight')<html.indexOf('result-number'),
    'skill acquisition must precede and visually dominate ordinary scrap rewards');
  assert.match(html,/人物画面で新しい技能を確認/);
  const again=browser({'crownless-expedition-mode':'demo',[key]:b.store.get(key)},false,false,true);
  assert.match(again.html(),/《獣道読み》を習得！/,'reload must not lose the skill-unlock report');
  b.click('continue');
  assert.match(b.html(),/プレイヤーのステータス/);
  assert.match(b.html(),/獣道読み/);
  assert.match(b.html(),/習得済み/);
  assert.equal(E.parse(b.store.get(key)).report,null);
});

test('previously learned and failed expeditions never show a false new-skill celebration',()=>{
  const key='crownless-expedition-v1-demo';
  let trained={...E.initial(),mode:'demo'};
  trained.characters[0].skills.trailReading=true;
  trained=E.start(trained,'wood');
  for(const to of [21,22,23,18])trained=E.act(trained,'field-step:'+to);
  const familiar=browser({'crownless-expedition-mode':'demo',[key]:E.serialize(trained)},false,false,true);
  assert.doesNotMatch(familiar.html(),/skill-learning-hint/);
  familiar.click('return');
  assert.doesNotMatch(familiar.html(),/skill-unlock-spotlight/);
  assert.equal(E.parse(familiar.store.get(key)).report.newSkill,undefined);
  const died={...E.initial(),mode:'demo'};
  died.report={died:true,place:'wood',depth:1,scrap:0,materials:{wolfFang:0,watchIron:0,marshFiber:0},
    gear:[],gearQuality:[],newGear:[],duplicates:[],hp:0,cleared:[],defeatedBy:null};
  const failed=browser({'crownless-expedition-mode':'demo',[key]:E.serialize(died)});
  assert.doesNotMatch(failed.html(),/skill-unlock-spotlight/);
});

test('earned skill has a visible, intentional forest button and clear activation feedback',()=>{
  let s={...E.initial(),mode:'demo'};
  s.characters[0].skills.trailReading=true;
  s=E.start(s,'wood');
  for(const to of [21,22])s=E.act(s,'field-step:'+to);
  const key='crownless-expedition-v1-demo';
  const b=browser({'crownless-expedition-mode':'demo',[key]:E.serialize(s)},false,false,true);
  assert.match(b.html(),/data-action="skill-trail-read"/);
  assert.match(b.html(),/⌁ 獣道読みを使う/);
  assert.match(b.html(),/落ち葉の下に続く奇妙な足跡/);
  b.click('skill-trail-read');
  assert.match(b.html(),/SKILL USED · 獣道読み/);
  assert.match(b.html(),/月影の短剣の設計図/);
  assert.doesNotMatch(b.html(),/data-action="skill-trail-read"/,'once discovered, the action disappears');
  assert.equal(E.parse(b.store.get(key)).expedition.foundDesign,'fang_moon');
});
test('earned skill is a visible fen investigation that reveals physical stepping stones',()=>{
  const N=require('../src/neighborhood.js');
  let s=E.discoverDistrict({...E.initial(),mode:'demo'},N.cell(0,N.CELL_METERS));
  s.characters[0].skills.trailReading=true;
  s=E.start(s,'fen');
  for(const to of [21,16,11])s=E.act(s,'fen-step:'+to);
  const key='crownless-expedition-v1-demo';
  const b=browser({'crownless-expedition-mode':'demo',[key]:E.serialize(s)});
  assert.match(b.html(),/data-action="skill-trail-read"/);
  assert.match(b.html(),/水に消えた足跡/);
  b.click('skill-trail-read');
  assert.match(b.html(),/SKILL USED · 獣道読み/);
  assert.match(b.html(),/data-fen-trail="true"/);
  assert.equal(E.parse(b.store.get(key)).expedition.fen.pos,11);
  assert.equal(E.parse(b.store.get(key)).expedition.fen.trail,true);
  assert.doesNotMatch(b.html(),/data-action="skill-trail-read"/);
});
