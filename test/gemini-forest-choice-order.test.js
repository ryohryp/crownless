'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const D = require('../src/gemini-forest-discoveries.js');
const R = require('../src/gemini-rpg-loop.js');

const tracks = {x:800,z:365,state:'IDLE'};
const shrine = {x:660,z:230,state:'IDLE'};
const gate = {x:910,z:235,state:'IDLE'};

test('gate-first cautious scouting earns a later opening; shrine-first cannot earn it retroactively', () => {
  const gateFirst = new Set();
  assert.equal(D.uncover(tracks,gateFirst,'return',140,140).ok,true);
  const careful = D.uncover(gate,gateFirst,'return',100,140,false,'cautious');
  assert.equal(careful.ok,true);
  assert.equal(careful.material,1);
  assert.equal(careful.damage,6,'gate-first keeps its original wound cost');
  assert.equal(gateFirst.has('hollow-scout'),true);
  assert.equal(D.guardianOpeningSeconds(gateFirst),2.4);
  assert.equal(gateFirst.has('shrine'),false,'the detour cannot auto-discover the shrine');

  const shrineFirst = new Set();
  assert.equal(D.uncover(tracks,shrineFirst,'return',140,140).ok,true);
  const safe = D.uncover(shrine,shrineFirst,'return',140,140,false,'material');
  assert.equal(safe.ok,true);
  assert.equal(safe.material,1);
  const late = D.uncover(gate,shrineFirst,'return',100,140,false,'cautious');
  assert.equal(late.ok,true,'the late gate still offers its one-fang salvage');
  assert.equal(late.material,1);
  assert.equal(late.damage,4,'shrine-first moss knowledge saves 2 HP on careful salvage');
  assert.equal(shrineFirst.has('hollow-scout'),false,
    'an already visited shrine cannot grant a phantom future guardian bonus');
  assert.equal(D.guardianOpeningSeconds(shrineFirst),1.8,
    'tracks remain useful, but late salvage cannot change a past encounter');
});

test('shrine-first late salvage remains provisional, one-time and lost on defeat', () => {
  const found = new Set();
  const run = R.create();
  assert.equal(R.clearWave(run),true);
  for (const [spot,choice] of [[tracks,'auto'],[shrine,'material'],[gate,'cautious']]) {
    const result = D.uncover(spot,found,run.phase,100,140,false,choice);
    assert.equal(result.ok,true);
    for (let i=0;i<result.material;i++) assert.equal(R.claimMaterial(run),true);
  }
  assert.equal(run.unbanked,3);
  assert.equal(run.banked,0);
  assert.equal(D.uncover(gate,found,run.phase,94,140,false,'cautious').ok,false,
    'late salvage cannot be repeated in the same expedition');
  assert.equal(found.has('hollow-scout'),false);
  assert.equal(R.loseExpedition(run),true);
  assert.equal(run.unbanked,0);
  assert.equal(run.banked,0);
});

test('late track discovery feedback never promises a retroactive shrine injury reduction', () => {
  const html = fs.readFileSync('gemini-feel-lab.html', 'utf8').replace(/\r\n/g, '\n');
  const start = html.indexOf("      spawnPopup(discovery.spot.id==='shrine' && discovery.damage?");
  const suffix = ",f.x,f.z,f.y+48,'#fde68a');";
  const end = html.indexOf(suffix, start);
  assert(start >= 0 && end > start, 'evaluate the live discovery popup expression');
  const popup = html.slice(start, end + suffix.length);
  const messageFor = ids => {
    const messages = [];
    vm.runInNewContext(popup, {
      discovery: {spot: {id: 'traces'}, material: 1, damage: 0},
      state: {forestFinds: new Set(['traces', ...ids])},
      spawnPopup: message => messages.push(message),
      f: {x: 800, z: 365, y: 0}
    });
    assert.equal(messages.length, 1);
    return messages[0];
  };
  const early = messageFor([]);
  assert.match(early, /牙 \+1（未帰還）/);
  assert.match(early, /この先の危険な調査で負傷 -3/);
  assert.doesNotMatch(early, /祠|石門|右|左/,
    'an unvisited site must remain undisclosed');
  const late = messageFor(['shrine']);
  assert.match(late, /牙 \+1（未帰還）/);
  assert.match(late, /済んだ調査には効かない/);
  assert.match(late, /まだ茨の軋みを追える/,
    'shrine-first readers get a sensory lead to the still-unexplored gate');
  assert.doesNotMatch(late, /祠|石門|右|左|負傷 -3|3軽減/,
    'do not reveal the gate location or retroactively change shrine injury');
  const found = new Set(['shrine']);
  const gate = {x:910,z:235};
  assert.equal(D.uncover(gate,found,'return',140,140,false,'cautious').reason,'trail',
    'the gate remains blocked until the player actually reads the tracks');
  const tracks = D.uncover({x:800,z:365},found,'return',140,140);
  assert.equal(tracks.ok,true);
  assert.equal(tracks.material,1);
  const afterClue = D.uncover(gate,found,'return',140,140,false,'cautious');
  assert.equal(afterClue.ok,true,
    'late track reading makes the gate choice available without auto-discovery');
  assert.equal(afterClue.material,1);
  assert.equal(found.has('hollow-scout'),false,
    'shrine-first exploration never earns a retroactive guardian opening');
});

test('shrine-first moss seam changes a real gate choice, not forceful loot or the guardian', () => {
  for (const [crafted,tempered,ordinary,afterShrine] of [
    [false,false,6,4], [true,false,3,1], [true,true,0,0]
  ]) {
    assert.equal(D.gateSalvageDamage('cautious',tempered,crafted,false),ordinary);
    assert.equal(D.gateSalvageDamage('cautious',tempered,crafted,true),afterShrine);
    const found=new Set(['traces','shrine']);
    if(afterShrine>0){
      assert.equal(D.uncover(gate,found,'return',afterShrine,140,crafted,'cautious',tempered).reason,'weak',
        'the moss seam cannot permit a lethal salvage');
      assert.equal(found.has('hollow'),false,'a rejected choice never consumes the gate');
    }
    const reward=D.uncover(gate,found,'return',afterShrine+1,140,crafted,'cautious',tempered);
    assert.equal(reward.ok,true);
    assert.equal(reward.damage,afterShrine);
    assert.equal(reward.material,1,'safer salvage never increases the unbanked reward');
    assert.equal(found.has('hollow-scout'),false,
      'shrine-first exploration never creates a retroactive guardian bonus');
    assert.equal(D.uncover(gate,found,'return',140,140,crafted,'cautious',tempered).ok,false,
      'the reward remains one-time');
  }
  assert.equal(D.gateSalvageDamage('material',false,true,true),8,
    'shrine knowledge does not make forceful two-fang salvage safer');
  assert.equal(D.gateSalvageDamage('material',true,true,true),4);
});


test('shrine-first moss knowledge improves gate herbs, without loot, overheal or repeat farming', () => {
  for (const [ids,hp,expected] of [
    [['traces'],60,45], [['traces','shrine'],60,55],
    [['traces','shrine'],90,50], [['traces','shrine'],130,10]
  ]) {
    const found=new Set(ids);
    const outcome=D.uncover(gate,found,'return',hp,140,false,'heal');
    assert.equal(outcome.ok,true);
    assert.equal(outcome.heal,expected,'recovery is capped by missing HP');
    assert.equal(outcome.material,0,'healing cannot mint provisional fangs');
    assert.equal(outcome.damage,0);
    assert.equal(found.has('hollow-scout'),false,'healing does not earn gate-first scouting');
    assert.equal(D.uncover(gate,found,'return',hp,140,false,'cautious').ok,false,
      'the gate choice is one-time, not an herb-and-fang exploit');
  }
  const full=new Set(['traces','shrine']);
  assert.equal(D.uncover(gate,full,'return',140,140,false,'heal').reason,'full');
  assert.equal(full.has('hollow'),false,'a useless heal does not consume the gate');

  const html=fs.readFileSync('gemini-feel-lab.html','utf8').replace(/\r\n/g, '\n');
  const start=html.indexOf('      const gateHealAmount=');
  const end=html.indexOf("      document.getElementById('forestGateStakes')",start);
  assert(start>=0 && end>start,'evaluate the live gate healing button');
  const live=html.slice(start,end);
  const label=(ids,missing)=>{
    const heal={textContent:''};
    vm.runInNewContext(live,{state:{forestFinds:new Set(ids)},missing,heal});
    return heal.textContent;
  };
  assert.match(label(['traces'],80),/HP \+45・素材なし/);
  assert.match(label(['traces','shrine'],80),/HP \+55・苔の手がかりで回復 \+10・素材なし/);
  assert.match(label(['traces','shrine'],50),/HP \+50・苔の手がかりで回復 \+5・素材なし/);
  assert.match(label(['traces','shrine'],10),/HP \+10・素材なし/);
  assert.doesNotMatch(label(['traces','shrine'],10),/回復 \+10/);
  assert.equal(label(['traces','shrine'],0),'傷がないため回復不可');
});

test('gate salvage feedback acknowledges only an earned shrine-first wound reduction', () => {
  const html=fs.readFileSync('gemini-feel-lab.html','utf8').replace(/\r\n/g, '\n');
  const start=html.indexOf("      spawnPopup(discovery.spot.id==='shrine' && discovery.damage?");
  const suffix=",f.x,f.z,f.y+48,'#fde68a');";
  const end=html.indexOf(suffix,start);
  assert(start>=0 && end>start,'evaluate the actual in-game reward popup');
  const popup=html.slice(start,end+suffix.length);
  const feedback=(ids,damage,crafted=false,tempered=false) => {
    const messages=[];
    vm.runInNewContext(popup,{
      discovery:{spot:{id:'hollow'},material:1,damage},
      state:{forestFinds:new Set(ids)},
      shrineChoice:'cautious',
      rpg:{crafted,tempered},
      spawnPopup:message=>messages.push(message),
      f:{x:910,z:235,y:0}
    });
    assert.equal(messages.length,1);
    return messages[0];
  };
  const shrineFirst=feedback(['traces','shrine'],4);
  assert.match(shrineFirst,/苔の筋をたどり負傷 -2/);
  assert.match(shrineFirst,/牙 \+1（未帰還）／HP -4/);
  assert.doesNotMatch(shrineFirst,/先手猶予|石門の先|隠し道/);
  const gateFirst=feedback(['traces'],6);
  assert.doesNotMatch(gateFirst,/苔の筋をたどり負傷 -2/);
  assert.match(gateFirst,/牙 \+1（未帰還）／HP -6/);
  const tempered=feedback(['traces','shrine'],0,true,true);
  assert.match(tempered,/無傷で牙 \+1（未帰還）/);
  assert.doesNotMatch(tempered,/負傷 -2|HP -0/,
    'a wound-free blade must not claim a phantom injury reduction');
});


test('reading tracks first improves one shrine herb choice without creating free materials', () => {
  const shrine={x:660,z:230,state:'IDLE'};
  for(const [ids,hp,expected] of [
    [[],60,35], [['traces'],60,40], [['traces'],103,37], [['traces'],120,20]
  ]){
    const found=new Set(ids);
    const outcome=D.uncover(shrine,found,'return',hp,140,false,'heal');
    assert.equal(outcome.ok,true);
    assert.equal(outcome.heal,expected,'recovery is capped by actual missing HP');
    assert.equal(outcome.material,0,'herbs must not mint provisional or banked fangs');
    assert.equal(outcome.damage,0);
    assert.equal(D.uncover(shrine,found,'return',hp,140,false,'heal').ok,false,
      'a shrine herb choice cannot be farmed twice');
  }
  const full=new Set(['traces']);
  assert.equal(D.uncover(shrine,full,'return',140,140,false,'heal').reason,'full');
  assert.equal(full.has('shrine'),false,'rejecting a full-HP heal preserves the choice');
  const salvage=D.uncover(shrine,full,'return',140,140,false,'material');
  assert.equal(salvage.material,1);
  assert.equal(salvage.heal,0,'the material branch cannot also claim herbs');

  const run=R.create();
  assert.equal(R.clearWave(run),true);
  assert.equal(R.claimMaterial(run),true,'tracks provide one unsecured fang');
  const herbs=D.uncover(shrine,new Set(['traces']),'return',50,140,false,'heal');
  assert.equal(herbs.material,0);
  assert.equal(run.unbanked,1,'healing cannot create extra loot');
  assert.equal(R.returnAlive(run,50+herbs.heal),true);
  assert.equal(run.banked,1,'only an actual safe return banks the track fang');

  const html=fs.readFileSync('gemini-feel-lab.html','utf8').replace(/\r\n/g, '\n');
  const start=html.indexOf('      // Tracks reveal a better herb patch');
  const end=html.indexOf('      // Show what each material route',start);
  assert(start>=0 && end>start,'test the live phone shrine-heal label expression');
  const expression=html.slice(start,end);
  const label=(ids,missing)=>{
    const heal={textContent:''};
    vm.runInNewContext(expression,{state:{forestFinds:new Set(ids)},missing,heal});
    return heal.textContent;
  };
  assert.match(label([],80),/HP \+35・素材なし/);
  assert.match(label(['traces'],80),/HP \+40・足跡の手がかりで回復 \+5・素材なし/);
  assert.match(label(['traces'],37),/HP \+37・足跡の手がかりで回復 \+2・素材なし/);
  assert.match(label(['traces'],20),/HP \+20・素材なし/);
  assert.doesNotMatch(label(['traces'],20),/回復 \+5/);
  assert.equal(label(['traces'],0),'傷がないため回復不可');
});

test('gate-first careful scouting lowers later shrine deep-search injury without removing its fight', () => {
  const shrine={x:660,z:230,state:'IDLE'};
  const gate={x:910,z:235,state:'IDLE'};
  const tracks={x:800,z:365,state:'IDLE'};
  for(const [crafted,tempered,normal,scouted] of [
    [false,false,9,8], [true,false,3,2], [true,true,1,1]
  ]) {
    const direct=new Set(['traces']);
    assert.equal(D.shrineRiskDamage(direct,crafted,tempered),normal);
    const found=new Set();
    assert.equal(D.uncover(tracks,found,'return',140,140).ok,true);
    const scout=D.uncover(gate,found,'return',140,140,crafted,'cautious',tempered);
    assert.equal(scout.ok,true);
    assert.equal(scout.material,1,'the scouting detour never mints extra fangs');
    assert.equal(found.has('hollow-scout'),true);
    assert.equal(D.shrineRiskDamage(found,crafted,tempered),scouted,
      'the earned gate clue reduces only future shrine search risk, with a 1 HP floor');
    assert.equal(D.uncover(shrine,found,'return',scouted,140,crafted,'risk',tempered).reason,'weak',
      'the deep search must never become lethal or consume a site on rejection');
    assert.equal(found.has('shrine'),false);
    const risk=D.uncover(shrine,found,'return',scouted+1,140,crafted,'risk',tempered);
    assert.equal(risk.ok,true);
    assert.equal(risk.damage,scouted);
    assert.equal(risk.material,3,'gate-first scouting adds one unsecured fang, not a free guardian bypass');
    assert.equal(risk.heal,0);
    assert.equal(D.uncover(shrine,found,'return',140,140,crafted,'risk',tempered).ok,false,
      'the deep reward remains one-time');
  }
  assert.equal(D.shrineRiskDamage(new Set(['hollow-scout']),true),6,
    'an invalid scouting flag without tracks cannot create a shortcut');
  const forced=new Set(['traces']);
  assert.equal(D.uncover(gate,forced,'return',140,140,true,'material').ok,true);
  assert.equal(D.shrineRiskDamage(forced,true),3,
    'forceful two-fang salvage does not earn the scouting injury reduction');
  const herbs=new Set(['traces']);
  assert.equal(D.uncover(gate,herbs,'return',120,140,true,'heal').ok,true);
  assert.equal(D.shrineRiskDamage(herbs,true),3,
    'choosing healing does not also earn a deep-search discount');
  const html=fs.readFileSync('gemini-feel-lab.html','utf8').replace(/\r\n/g, '\n');
  assert.match(html,/state\.forestFinds\.has\('hollow-scout'\) && !rpg\.tempered\?'／石門の見切りで負傷 -1'/,
    'the live phone button previews the extra injury reduction only when effective');
  assert.match(html,/CrownlessForestDiscoveries\.shrineRiskDamage\(state\.forestFinds,rpg\.crafted,rpg\.tempered\)/,
    'the actual preview and applied damage share the same rule');
});


test('shrine and gate herb outcomes show only effective clue bonuses and lost fang choice', () => {
  const html=fs.readFileSync('gemini-feel-lab.html','utf8').replace(/\r\n/g, '\n');
  const start=html.indexOf('      // Show the actual earned herb benefit');
  const suffix="f.x,f.z,f.y+48,'#86efac');";
  const end=html.indexOf(suffix,start);
  assert(start>=0 && end>start,'evaluate the live healing popup expression');
  const expression=html.slice(start,end+suffix.length);
  const messageFor=(spot,ids,heal,crafted=false)=>{
    const messages=[];
    vm.runInNewContext(expression,{
      discovery:{spot:{id:spot},heal},
      state:{forestFinds:new Set(ids)},
      rpg:{crafted},
      spawnPopup:message=>messages.push(message),
      f:{x:660,z:230,y:0}
    });
    assert.equal(messages.length,1);
    return messages[0];
  };
  assert.match(messageFor('shrine',[],35),/HP \+35／牙は見送った/);
  assert.doesNotMatch(messageFor('shrine',[],35),/足跡で回復/);
  assert.match(messageFor('shrine',['traces'],40),/HP \+40／足跡で回復 \+5／牙は見送った/);
  assert.match(messageFor('shrine',['traces'],37),/HP \+37／足跡で回復 \+2／牙は見送った/);
  assert.match(messageFor('shrine',['traces'],20),/HP \+20／牙は見送った/);
  assert.doesNotMatch(messageFor('shrine',['traces'],20),/足跡で回復/);
  assert.match(messageFor('hollow',['traces'],45,true),/HP \+45／牙 \+2は見送った/);
  assert.match(messageFor('hollow',['traces','shrine'],55,false),
    /HP \+55／苔の手がかりで回復 \+10／牙 \+1は見送った/);
  assert.match(messageFor('hollow',['traces','shrine'],50,true),
    /HP \+50／苔の手がかりで回復 \+5／牙 \+2は見送った/);
  assert.match(messageFor('hollow',['traces','shrine'],10,true),/HP \+10／牙 \+2は見送った/);
  assert.doesNotMatch(messageFor('hollow',['traces','shrine'],10,true),/苔の手がかりで回復/,
    'a small HP deficit cannot claim an unused moss bonus');
  assert.doesNotMatch(messageFor('hollow',['traces'],45,true),/苔の手がかりで回復/,
    'gate-first herbs must not claim shrine knowledge');
  assert.doesNotMatch(messageFor('hollow',['traces'],45,true),/足跡で回復|牙は見送った/);
});


test('no-loot scouting preserves the last HP and trades the gate fang for a future opening', () => {
  const gate={x:910,z:235,state:'IDLE'};
  const shrine={x:660,z:230,state:'IDLE'};
  const found=new Set(['traces']);
  const result=D.uncover(gate,found,'return',1,140,false,'scout');
  assert.equal(result.ok,true,'unarmed and 1 HP must be able to observe without wounds');
  assert.equal(result.material,0,'observing must never mint an unbanked fang');
  assert.equal(result.damage,0);
  assert.equal(result.heal,0);
  assert.equal(found.has('hollow-scout'),true,'a deliberate pre-shrine observation earns the clue');
  assert.equal(D.guardianOpeningSeconds(found),2.4);
  assert.equal(D.shrineRiskDamage(found,false),8,'the later deep search uses the observed thorn motion');
  assert.equal(D.uncover(gate,found,'return',140,140,true,'material').ok,false,
    'observing consumes the one-time gate choice; it cannot later yield two fangs');
  assert.equal(found.has('shrine'),false,'scouting cannot auto-discover the shrine');
  const late=new Set(['traces']);
  assert.equal(D.uncover(shrine,late,'return',140,140,false,'material').ok,true);
  assert.equal(D.uncover(gate,late,'return',1,140,false,'scout').reason,'late',
    'observing after shrine discovery must not award retroactive combat insight');
  assert.equal(late.has('hollow'),false,'a rejected late choice must not consume the gate');
  assert.equal(late.has('hollow-scout'),false);
  assert.equal(D.uncover(gate,late,'return',5,140,false,'cautious').ok,true,
    'the late gate still offers the existing moss-assisted one-fang route');
  const run=R.create();
  assert.equal(R.clearWave(run),true);
  assert.equal(run.unbanked,0);
  assert.equal(R.returnAlive(run,1),true,'scouting does not block a living return');
  assert.equal(run.banked,0,'a scout-only return never banks free material');
});

test('phone gate offers an explicit scout-only tradeoff without revealing a hidden route', () => {
  const html=fs.readFileSync('gemini-feel-lab.html','utf8').replace(/\r\n/g, '\n');
  assert.match(html,/id="forestGateScout"[^>]*min-h-11/);
  assert.match(html,/const scoutOutclassed=rpg\.crafted && rpg\.tempered && cautiousCost===0/,
    'a tempered sword makes wound-free cautious salvage strictly better than no-loot scouting');
  assert.match(html,/scout\.disabled=state\.forestFinds\.has\('shrine'\) \|\| scoutOutclassed/);
  assert.match(html,/scout\.classList\.toggle\('hidden',scout\.disabled\)/,
    'the already-useless scout action must not crowd the shrine-first phone sheet');
  assert.match(html,/id="forestGateTitle"/,
    'the visible heading must reflect which gate options are still available');
  assert.match(html,/\['forestGateScout','scout'\]/,
    'the actual touch choice must call the new rule');
  assert.match(html,/discovery\.spot\.id==='hollow' && shrineChoice==='scout'/,
    'the zero-material choice still needs visible outcome feedback');
  assert.match(html,/観察は牙を持ち帰れない/);
  assert.match(html,/scout\.classList\.toggle\('hidden',scout\.disabled\)/,
    'both obsolete and dominated observations must disappear from the phone sheet');
  assert.doesNotMatch(html.match(/scout\.textContent=state\.forestFinds\.has\('shrine'\)[\s\S]*?;\n/)[0],/隠し道|祠の位置|石門の奥/,
    'the choice must not reveal an unvisited destination');
});

test('gate-first deep-search bonus is earned only after a guardian fight and living return', () => {
  const found=new Set();
  const run=R.create();
  assert.equal(R.clearWave(run),true);
  assert.equal(D.uncover(tracks,found,run.phase,140,140).ok,true);
  const scout=D.uncover(gate,found,run.phase,140,140,false,'scout');
  assert.equal(scout.ok,true);
  assert.equal(scout.material,0,'the scouting detour sacrifices the gate fang');
  assert.equal(D.shrineRiskMaterials(found),3);
  const risk=D.uncover(shrine,found,run.phase,140,140,false,'risk');
  assert.equal(risk.ok,true);
  assert.equal(risk.material,3,'the extra fang requires both deliberate scouting and deep search');
  assert.equal(D.uncover(shrine,found,run.phase,140,140,false,'risk').ok,false,
    'the bonus cannot be farmed by repeat taps');
  for(let i=0;i<risk.material;i++) assert.equal(R.claimMaterial(run),true);
  assert.equal(run.banked,0,'the extra fang is not banked on discovery');
  assert.equal(R.pushDeeper(run),true,'deep search requires the guardian wave');
  assert.equal(R.returnAlive(run,100),false,'the player cannot bank the bonus before winning');
  assert.equal(R.clearWave(run),true);
  assert.equal(R.returnAlive(run,100),true);
  assert.equal(run.banked,3);
  const ordinary=new Set(['traces']);
  assert.equal(D.shrineRiskMaterials(ordinary),2);
  assert.equal(D.uncover(shrine,ordinary,'return',140,140,false,'risk').material,2,
    'ordinary tracks without gate-first scouting retain the original two-fang risk');
  const lost=R.create();
  for(let i=0;i<3;i++) R.claimMaterial(lost);
  assert.equal(R.loseExpedition(lost),true);
  assert.equal(lost.banked,0,'defeat loses even the earned bonus');
});
