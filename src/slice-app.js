/* UI deliberately has no network client, telemetry, background GPS, or precise-location storage. */
(() => {
  'use strict';
  const E = window.CrownlessSlice, A = window.CrownlessArt, N = window.CrownlessNeighborhood;
  const root = document.querySelector('#game');
  const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  let state = E.initial(), selected = 'wood', tab = 'explore', statusCharacter = 0, nearbyView = 'map', nearbyPage = null, notice = '', busy = false, lastReturnedPlace = null, prioritizeReinforcement = false, endingOpen = false;
  let session = E.locationSession(), currentKey = null, lastRaw = null, saveBlocked = false, invalidSave = false, conflict = false, locationRequest = 0;
  const blessingText = () => {
    const bonus = E.landmarkBlessings(state);
    return [bonus.attack ? '紅蓮の闘志：攻撃 +1' : '',
      bonus.defense ? '王城の加護：被ダメージ −1' : ''].filter(Boolean).join(' / ');
  };
  const key = mode => `crownless-expedition-v1-${mode}`;
  const walkAnchorKey = 'crownless-expedition-v1-walk-anchor';
  const coarseAnchor = anchor => anchor && Number.isFinite(anchor.latitude) && Number.isFinite(anchor.longitude)
    ? { latitude: Math.round(anchor.latitude * 1000) / 1000, longitude: Math.round(anchor.longitude * 1000) / 1000, accuracy: Math.max(60, Number(anchor.accuracy) || 60) }
    : null;
  function restoreWalkSession() {
    if (state.mode !== 'walk') return E.locationSession();
    try {
      const anchor = coarseAnchor(JSON.parse(localStorage.getItem(walkAnchorKey) || 'null'));
      return E.locationSession(anchor);
    } catch { return E.locationSession(); }
  }
  function saveWalkAnchor() {
    if (state.mode !== 'walk' || !session.anchor) return;
    try { localStorage.setItem(walkAnchorKey, JSON.stringify(coarseAnchor(session.anchor))); } catch { /* Game save can still continue without a persisted walk anchor. */ }
  }
  const warning = message => { const el = document.querySelector('#save-status'); el.hidden = !message; el.textContent = message; document.querySelector('#save-label').textContent = message ? '保存停止中・この画面でのみ進行' : '端末に自動保存'; };
  function loadMode(mode) {
    state = E.initial(); state.mode = mode; currentKey = key(mode); lastRaw = null; saveBlocked = false; invalidSave = false; conflict = false; warning('');
    try {
      lastRaw = localStorage.getItem(currentKey);
      const loaded = E.parse(lastRaw);
      if (loaded && (!loaded.mode || loaded.mode === mode)) { state = loaded; state.mode = mode; }
      else { invalidSave = true; saveBlocked = true; warning('このモードのセーブを読み込めません。古い記録を破棄して再開できます。'); }
      localStorage.setItem('crownless-expedition-mode', mode);
    } catch { saveBlocked = true; warning('このブラウザでは保存できません。ページを閉じると今回の進行は失われます。'); }
    locationRequest++; busy = false; session = restoreWalkSession(); selected = state.expedition?.place || N.get(state.neighborhood).biome; tab = 'explore'; statusCharacter = state.activeCharacter; nearbyView='map'; nearbyPage=null; notice = ''; lastReturnedPlace = null; prioritizeReinforcement = false; endingOpen = false; render();
  }
  function save() {
    if (!currentKey || saveBlocked) return;
    try {
      if (localStorage.getItem(currentKey) !== lastRaw) { conflict = true; warning('別のタブで進行が変わりました。上書きを防ぐため停止しました。再読み込みしてください。'); return; }
      lastRaw = E.serialize(state); localStorage.setItem(currentKey, lastRaw);
    } catch { saveBlocked = true; warning('保存に失敗しました。この画面では続けられますが、再読み込みで進行が戻る場合があります。'); }
  }
  function button(action, title, body = '', options = {}) {
    return `<button class="${options.class || 'choice'}" data-action="${action}" ${options.value ? `data-value="${options.value}"` : ''} ${typeof options.current === 'boolean' ? `aria-current="${options.current ? 'page' : 'false'}"` : ''} ${options.disabled ? 'disabled' : ''}>${body ? `<strong>${title}</strong><small>${body}</small>` : title}</button>`;
  }
  function scene(id, title, subtitle, enemy = null, tag = '', journey = null) {
    const stages = ['足跡','灯り','狩場','遺品','土地の主'];
    const room = journey ? Math.min(4,Math.max(0,journey.room)) : 0;
    const sceneTrail = journey ? `<div class="journey-scene-trail" role="group" aria-label="遠征の進行・${room+1} / 5">
      ${stages.map((name,i) => `<span class="journey-trail-stop ${i<room?'passed':i===room?'here':''}" ${i===room?'aria-current="step"':''}><span aria-hidden="true">${i<room?'✓':i===room?'◆':'·'}</span><small>${name}</small></span>`).join('')}
    </div>` : '';
    return `<div class="scene${journey?' expedition-world-scene':''}" ${journey?`data-journey-room="${room}" data-journey-stage="${journey.stage}"`:''}>${A.scene(id, enemy, state.equipped,journey)}<span class="scene-top">${enemy ? 'HOLD YOUR GROUND' : journey ? 'THE ROAD BEYOND · 遠征中' : 'BEYOND THE MIST'}</span><div class="scene-top-actions">${tag ? `<span class="scene-tag">${tag}</span>` : ''}<button class="scene-settings" data-action="settings" aria-label="旅の設定と遊び方">⚙ 設定</button></div><div class="scene-caption"><p class="kicker">${subtitle}</p><h2>${title}</h2></div>${sceneTrail}</div>`;
  }
  function forestField(x, title) {
    const F=window.CrownlessField, field=x.field;
    const wolfStatus=F.wolfAwareness(field);
    const names={wall:'絡む木々',exit:'生還できる霧の石門',cache:'倒木の下の光',tracks:'獣の足跡',den:field.wolf?'空になった獣の巣穴':'獣の巣穴',treasure:field.treasure?'開いた宝箱':'まだ閉じた宝箱',glade:field.glade?'発見した古い石環':'苔むした石環',fox:field.fox?'狐が飛び出した茂み':'草の揺れる小道','fox-nest':field.foxCache?'空になった革袋':field.fox?'狐が逃げ込んだ倒木':'古い倒木',shrine:field.shrine?'光が消えた祠':'苔むした祠',secret:field.secret?'開けた隠し道':'揺れるツタ','lantern-pass':field.lanternPassage?'灯りで開いた北の抜け道':'霧に埋もれた木々',camp:'遠征の起点',trail:'森の小道'};
    const icons={wall:'♠',exit:'⛩',cache:'✦',tracks:'⌁',den:field.wolf?'✓':'⚔',treasure:field.treasure?'□':'✧',glade:field.glade?'◉':'◇',fox:field.fox?'⌁':'♧','fox-nest':field.foxCache?'□':'♧',shrine:field.shrine?'▤':'✴',secret:field.secret?'⌁':'♧','lantern-pass':'✧',camp:'⌂',trail:'·'};
    const cells=Array.from({length:F.COUNT},(_,i)=>{
      const kind=F.landmark(i), seen=F.visible(field,i), near=F.adjacent(field.pos,i);
      const [col,row]=F.coords(i);
      const here=i===field.pos, known=seen&&!here;
      const investigatePass=kind==='lantern-pass'&&near&&field.pos===F.CACHE&&field.lanternClue&&!field.lanternPassage;
      const passable=(near&&kind!=='wall'&&(kind!=='lantern-pass'||field.lanternPassage))||investigatePass;
      // Navigation marks only ordinary, currently traversable adjacent land.
      // Secret vines are intentionally never marked, even after discovery.
      // A live wolf den is a combat choice, never a safe-path waypoint.
      const guided=seen&&kind!=='secret'&&kind!=='lantern-pass'&&!(kind==='den'&&!field.wolf)&&F.canMove(field,i);
      const used=(kind==='cache'&&field.cache)||(kind==='tracks'&&field.tracks)||(kind==='treasure'&&field.treasure)||(kind==='den'&&field.wolf)||(kind==='shrine'&&field.shrine)||(kind==='secret'&&field.secret)||(kind==='glade'&&field.glade)||(kind==='fox'&&field.fox)||(kind==='fox-nest'&&field.foxCache);
      const icon=here?'<span class="field-hero" aria-hidden="true"><i></i></span>'
        : seen?(used?'✓':icons[kind]):'';
      const classes=['field-cell',seen?'revealed':'veiled',kind,here?'here':'',passable?'can-step':'',guided?'walk-nav':'',used?'spent':''].filter(Boolean).join(' ');
      const inspectVines=kind==='secret'&&near&&!field.secret;
      const label=here?'旅人の現在地':investigatePass?'斥候の灯が示す霧の継ぎ目':inspectVines?'揺れるツタ':seen?names[kind]:'まだ見えない土地';
      if(passable)return `<button type="button" class="${classes}" style="grid-column:${col+1};grid-row:${row+1}" data-action="field-step" data-value="${i}" aria-label="${label}${(kind==='secret'&&!field.secret)||investigatePass?'を調べる':'へ一歩進む'}">${icon}</button>`;
      return `<span class="${classes}" style="grid-column:${col+1};grid-row:${row+1}" aria-label="${label}">${icon}</span>`;
    }).join('');
    return `<section class="forest-field" data-field-pos="${field.pos}" data-field-seen="${field.seen}" data-field-cache="${field.cache}" data-field-tracks="${field.tracks}" data-field-treasure="${Boolean(field.treasure)}" data-field-wolf="${Boolean(field.wolf)}" data-field-secret="${Boolean(field.secret)}" data-field-lantern-passage="${Boolean(field.lanternPassage)}" data-field-shrine="${Boolean(field.shrine)}" data-field-glade="${Boolean(field.glade)}" data-field-fox="${Boolean(field.fox)}" data-field-fox-cache="${Boolean(field.foxCache)}" data-wolf-state="${wolfStatus}" aria-label="探索できる森のフィールド">
      <div class="forest-field-header"><span class="kicker">THE UNCHARTED WOOD · 霧の森</span><h2>${esc(title)}</h2>${wolfStatus==='alert'?'': '<small>行きたい方向の地面をタップして歩こう。</small>'}</div>
      ${wolfStatus==='alert' ? '<div class="forest-wolf-warning" role="status">⚠ 狼に気づかれた · 巣穴へ進むと戦闘</div>' : ''}
      <div class="field-terrain" role="group" aria-label="霧の森を歩く"><div class="field-worldspace"><canvas class="forest-world-canvas" width="840" height="840" aria-hidden="true"></canvas>${cells}</div></div>
      <div class="forest-field-footer"><span>♧ 深い森</span><strong>${field.treasure?'✦ 宝箱を発見':'霧の森を探索中'}</strong><span>${field.shrine?'祠の加護':field.secret?'隠し道を発見':'霧の石門へ'}</span></div>
    </section>`;
  }
  // Tower entry is a *different* actual field, not a forest reskin:
  // hard stone walls, a sound clue and a deliberately unsignposted secret stair.
  function towerField(x,title){
    const T=window.CrownlessTowerField, f=x.tower;
    const names={wall:'崩れた石壁',start:'塔の入口',floor:'冷たい石床',
      // Only a listened-to echo earns the bell fragment's name.
      echo:f.echo?'反響する鐘の欠片':'かすかに鳴る石床',
      secret:f.open?'発見した隠し階段':'ひびの入った石壁',relic:f.relic?'空の納骨室':'封じられた納骨室',
      cache:'崩れた階段',guard:f.guard?'退いた番人':'鎧の足音',stairs:'上階への階段'};
    const cells=Array.from({length:T.COUNT},(_,i)=>{
      const kind=T.kind(i),seen=T.visible(f,i),near=T.adjacent(f.pos,i);
      const canStep=T.canMove(f,i);
      const [col,row]=T.coords(i),here=i===f.pos;
      const guardianThreat=kind==='guard'&&!f.guard&&seen&&canStep;
      const earnedGuardianClue=guardianThreat&&f.listened===true;
      const classes=['field-cell',kind,seen?'revealed':'veiled',here?'here':'',canStep?'can-step':'',
        seen&&canStep&&kind!=='secret'&&!guardianThreat?'walk-nav':'',
        guardianThreat?'guardian-threat':'',earnedGuardianClue?'guardian-clue-earned':''].filter(Boolean).join(' ');
      const label=here?'旅人の現在地':earnedGuardianClue?'盾を据える音を聞き取った番人（踏み込むと戦闘）':guardianThreat?'鎧の足音（踏み込むと戦闘）':seen?names[kind]:'未踏の塔内';
      const style=`grid-column:${col+1};grid-row:${row+1}`;
      if(canStep)return `<button type="button" class="${classes}" style="${style}"
        data-action="tower-step" data-value="${i}" aria-label="${label}へ進む"></button>`;
      return `<span class="${classes}" style="${style}" aria-label="${label}"></span>`;
    }).join('');
    // Echoes and loot must change what the traveler understands on revisiting.
    // Do not name the hidden chamber or its material before it is discovered.
    const sceneCue=f.guard
      ? '番人は退いた。上階への道が開いた。背嚢を持ち帰るか、先へ進むか。'
      : f.relic
        ? '納骨室で鐘鉄を見つけた。まだ背嚢の中だ。生還して持ち帰るか、番人に挑むか。'
        : f.open
          ? f.pos===T.ECHO
            ? '石壁の奥に隠し階段が開いた。この石床から進める。'
            : f.pos===T.SECRET
              ? '見つけた隠し階段の中にいる。奥から冷たい風が吹く。先を確かめよう。'
              : '隠し階段を見つけた石床は別の場所だ。足場をたどって戻ろう。'
          : f.echo
            ? f.pos===T.ECHO
              ? '鐘の欠片の反響が石壁の向こうから返る。この石床で壁を調べよう。'
              : '鐘の反響を聞いた石床は別の場所だ。足場をたどって戻ろう。'
            : f.rumor
              ? '鐘がないのに、石床の下から鳴る。床をタップして分かれ道へ。'
              : '鐘の反響をたどって、石床をタップして進もう。';
    return `<section class="forest-field tower-field" data-field-pos="${f.pos}" data-field-seen="${f.seen}"
      data-tower-echo="${f.echo}" data-tower-open="${f.open}" data-tower-relic="${f.relic}"
      data-tower-guard="${f.guard}" data-tower-cache="${f.cache}" aria-label="歩いて探索できる鐘なき塔の入口階">
      <div class="forest-field-header"><span class="kicker">THE SILENT BELL · 石の塔</span>
      <h2>${esc(title)}</h2><small>${esc(sceneCue)}</small></div>
      <div class="field-terrain" role="group" aria-label="鐘なき塔の入口階を歩く">
      <div class="field-worldspace"><canvas class="forest-world-canvas" width="600" height="600" aria-hidden="true"></canvas>${cells}</div></div>
      <div class="forest-field-footer"><span>♜ 崩れた塔</span>
      <strong>${f.relic?'✦ 秘密の納骨室を発見':f.open?'隠し階段を発見':f.echo?'✦ 鐘の反響を発見':f.pos===18?'鐘の余韻が近い':f.pos===22?'かすかな鐘の余韻':'鐘の残響を探す'}</strong>
      <span>${f.guard?'上階への道が開いた':'鎧の足音が響く'}</span></div></section>`;
  }
  function fenField(x,title){
    const M=window.CrownlessFenField,f=x.fen;
    const trailReading=state.characters[0]?.skills?.trailReading===true;
    const names={causeway:'発見した古い踏み石',water:'深い水',start:'乾いた岸',exit:'帰還できる岸',bank:'湿った足場',
      reeds:'水音の聞こえる葦',shoal:f.shoal?'発見した浅瀬':'揺れる水面',
      star:f.star?'光の消えた祭壇':'沈んだ星明かり',wraith:f.wraith?'消えた亡霊':'漂う青白い影',
      herbs:f.herbs?'刈り取った薬草':'水際の薬草'};
    const cells=Array.from({length:M.COUNT},(_,i)=>{
      const kind=i===M.CAUSEWAY&&!f.trail?'water':M.kind(i),seen=M.visible(f,i),canStep=M.canMove(f,i);
      const investigate=(i===M.SHOAL&&f.pos===M.REEDS&&f.sound&&!f.shoal)||
        (i===M.CAUSEWAY&&f.pos===M.APPROACH&&trailReading&&!f.trail);
      const [col,row]=M.coords(i),here=i===f.pos;
      // Mark only a visible, adjacent living threat; never reveal fog or a hidden path.
      const wraithThreat=kind==='wraith'&&!f.wraith&&seen&&canStep;
      const classes=['field-cell',kind,seen?'revealed':'veiled',here?'here':'',
        canStep||investigate?'can-step':'',wraithThreat?'fen-wraith-threat':'',
        seen&&canStep&&kind!=='shoal'&&kind!=='causeway'&&!(kind==='wraith'&&!f.wraith)?'walk-nav':''].filter(Boolean).join(' ');
      const label=here?'旅人の現在地':investigate&&i===M.CAUSEWAY?'足跡が消えた水面':wraithThreat&&f.scouted?'薙ぎ払いの気配を読んだ亡霊（再選択で戦闘）':seen?names[kind]:'未踏の湿原';
      const style='grid-column:'+(col+1)+';grid-row:'+(row+1);
      if(canStep||investigate)return '<button type="button" class="'+classes+'" style="'+style+
        '" data-action="fen-step" data-value="'+i+'" aria-label="'+label+
        (investigate?'を調べる':wraithThreat&&!f.scouted?'の気配を探る':i===M.SHOAL?'へ進む（体力−3）':'へ進む')+(wraithThreat?' · 戦闘の危険':'')+'"></button>';
      return '<span class="'+classes+'" style="'+style+'" aria-label="'+label+'"></span>';
    }).join('');
    return '<section class="forest-field fen-field" data-field-pos="'+f.pos+'" data-field-seen="'+f.seen+
      '" data-fen-sound="'+f.sound+'" data-fen-shoal="'+f.shoal+'" data-fen-star="'+f.star+
      '" data-fen-wraith="'+f.wraith+'" data-fen-scouted="'+Boolean(f.scouted)+'" data-fen-herbs="'+f.herbs+'" data-fen-trail="'+Boolean(f.trail)+'" data-fen-reader="'+trailReading+'" aria-label="歩いて探索する星沈みの湿原">'+
      '<div class="forest-field-header"><span class="kicker">FALLEN STARS · 沈む湿地</span><h2>'+esc(title)+
      '</h2><small>水の音を聞き、踏める足場を選んで進もう。</small></div>'+
      '<div class="field-terrain" role="group" aria-label="足場と深い水のある湿原を歩く">'+
      '<div class="field-worldspace"><canvas class="forest-world-canvas" width="600" height="600" aria-hidden="true"></canvas>'+cells+'</div></div>'+
      '<div class="forest-field-footer"><span>✧ 星沈みの湿原</span><strong>'+
      (f.star?'✦ 星の祭壇を発見':f.trail?'古い踏み石を発見':f.shoal?'浅瀬の向こうへ':f.sound?'水底に不思議な音':'霧の中を進む')+
      '</strong><span>'+(f.wraith?'亡霊は去った':f.scouted?'薙ぎ払いを見切った · 戦うか帰るか':'水面には気配がある')+'</span></div></section>';
  }
  // Only offer an explicit skill action when it can change this expedition.
  // Showing it everywhere would turn discovery into repetitive "scan" taps.
  function trailSkillOpportunity(x) {
    if (!state.characters[0]?.skills?.trailReading || x.depth!==1 || x.room!==0 || x.stage!=='path') return null;
    if(x.place==='wood' && x.field) {
      if(x.field.pos===22 && !state.designs?.fang_moon && !x.foundDesign)
        return ['⌁ 獣道読みを使う','落ち葉の下に続く奇妙な足跡を追う'];
      if(!x.field.wolf && window.CrownlessField?.wolfAwareness(x.field)==='alert' && x.focus<3)
        return ['⌁ 獣道読みを使う','狼の間合いを見切り、集中 +3 で備える'];
    }
    if(x.place==='fen' && x.fen && x.fen.pos===window.CrownlessFenField?.APPROACH && !x.fen.trail)
      return ['⌁ 獣道読みを使う','水に消えた足跡から隠れた踏み石を探す'];
    return null;
  }
  const trailSkillButton = x => {
    const choice=trailSkillOpportunity(x);
    return choice ? button('skill-trail-read',choice[0],choice[1],{class:'skill-active'}) : '';
  };
  const trailSkillResult = x => (x.log[0]||'').startsWith('《獣道読み》発動！');
  const trailResultLabel = '<span class="skill-activation-label">⌁ SKILL USED · 獣道読み</span>';

  function fenDecision(x){
    return '<div class="field-decision"><div class="field-status">'+vitals(x)+
      '<div class="path-risk"><span>持ち帰れる鉄片</span><strong>'+x.scrap+
      '</strong><small>倒れれば失う</small></div></div>'+
      '<p class="field-moment'+(trailSkillResult(x)?' skill-result':'')+'" role="status">'+
      (trailSkillResult(x)?trailResultLabel:'')+esc(x.log[0]||'深い水には踏み込めない。小島を選んで進もう。')+'</p>'+
      '<div class="field-choices">'+trailSkillButton(x)+button('return','ここで生還する','拾った霧葦と鉄片を持ち帰る',{class:'secondary'})+
      button('heal','薬草 '+x.potions+' · 体力 +12','',{class:'text-button',disabled:x.potions===0||x.hp===E.maxHp(state)})+
      '</div></div>';
  }
  function towerDecision(x){
    const T=window.CrownlessTowerField,f=x.tower;
    // First real fork: two ways forward, one adjacent cell per click.
    // Finding the reliquary changes the next choice: bank the discovery or risk it.
    // Before discovery, do not spoil the safe route or its reward.
    const foundRelicAtFork=Boolean(f?.rumor&&f.pos===22&&f.relic&&!f.guard);
    const foundStairAtFork=Boolean(f?.rumor&&f.pos===22&&f.open&&!f.relic&&!f.guard);
    const fork=f?.rumor&&f.pos===22&&!f.guard
      ? '<div class="tower-rumor-fork" aria-label="鐘の謎の分かれ道"><p>'+
        (foundRelicAtFork?'納骨室で鐘鉄を発見。鎧の足音に、背嚢の鐘鉄がかすかに応える。帰れば確定、進めば失うかもしれない。':foundStairAtFork?'鐘の反響を調べ、石壁の奥に隠し階段を見つけた。先を確かめるか、鎧の足音を追うか。':'床下には鐘の音。奥には鎧の足音。どちらを追う？')+'</p>'+
        (foundRelicAtFork
          ? button('return','鐘鉄を守って生還','背嚢の素材を確定する',{class:'secondary'})
          : button('tower-step',foundStairAtFork?'反響する石床へ戻る':'床下の鐘の音を追う',foundStairAtFork?'まず鐘の欠片の石床へ一歩。そこから隠し階段へ進める':'石の向こうで残響が揺れる。何がある？',{value:String(T.ECHO),class:'secondary'}))+
        button('tower-step','鎧の足音を追う',foundRelicAtFork
          ? (x.focus<3?'鐘鉄の共鳴で初手 +1。':'')+(state.designs?.shield_thorn?'勝てば鐘鉄 +1':'勝てば盾の製法')+'、敗れれば背嚢を失う'
          : '重い足音が近づく。まだ引き返せる',{value:'23',class:'secondary'})+
        '</div>'
      : '';
    const cacheChoices=x.tower?.pos===window.CrownlessTowerField?.CACHE&&!x.tower.cache
      ? button('tower-cache-iron','鐘鉄をこじ取る','体力 −2 / 鐘鉄 +1 · 生還で確定',
          {disabled:x.hp<=2||x.materials.watchIron>=1000000})+
        button('tower-cache-focus','刻印を読み解く',
          x.focus>=3?'集中は既に十分 · 鐘鉄を選べる':'鐘鉄を諦めて集中を3以上に / 次の戦闘に備える',
          {disabled:x.focus>=3})
      : '';
    const echoChoice=x.tower?.pos===window.CrownlessTowerField?.ECHO
      ? button('tower-step',x.tower.open?'見つけた隠し階段へ進む':'鐘の反響を確かめる',x.tower.open?'この石床からだけ進める · 戦利品は生還まで未確定':'壁の向こうに響く音を調べる',
          {value:String(window.CrownlessTowerField.SECRET),class:'tower-echo-investigate'}) : '';
    const listenChoice=x.tower?.pos===19&&!x.tower.guard&&!x.tower.listened
      ? button('tower-listen','足音に耳を澄ます','石段の奥の気配を確かめる',
          {class:'tower-echo-investigate'}) : '';
    // At the guardian's threshold, make the safe-return alternative explicit.
    const guardAhead=x.tower?.pos===14&&!x.tower.guard;
    const relicFound=x.tower?.pos===window.CrownlessTowerField?.RELIC&&x.tower.relic;
    const relicChoice=relicFound
      ? (x.tower.guard?'鐘鉄を持ち帰るか、開いた上階への石段へ戻るか。':'鐘鉄を持ち帰るか、鎧の足音を追うか。')
      : '';
    // The guardian threshold is the last safe decision after collecting tower loot.
    const thresholdChoice=guardAhead
      ? (x.materials?.watchIron||0)>0?'鐘鉄を持ち帰るか、鎧の足音を追うか。'
        : x.scrap>0?'鉄片を守って帰るか、鎧の足音を追うか。':''
      : '';
    const safeReturnLabel=guardAhead
      ? (x.materials?.watchIron||0)>0?'鐘鉄を守って生還':x.scrap>0?'鉄片を守って生還':'番人を避けて生還'
      : (x.materials?.watchIron||0)>0?'鐘鉄を持って生還':x.scrap>0?'鉄片を持って生還':'ここで生還する';
    const safeReturnHint=guardAhead?'番人とは戦わず素材を確定する':(x.materials?.watchIron||0)>0
      ? (x.scrap>0?'背嚢の鐘鉄と鉄片を確定する':'背嚢の鐘鉄を確定する')
      : x.scrap>0?'背嚢の鉄片を確定する':'集めた素材を確定する';
    return `<div class="field-decision"><div class="field-status">${vitals(x)}
      <div class="path-risk" data-tower-bag="true"><span>背嚢の戦利品</span><strong>鐘鉄 ${x.materials?.watchIron || 0} · 鉄片 ${x.scrap}</strong><small>生還で確定 · 倒れれば失う</small></div></div>
      <p class="field-moment" role="status">${esc(x.log[0]||'静かな石の塔。音のする方へ進める。')}${(relicChoice||thresholdChoice)?`<br>${esc(relicChoice||thresholdChoice)}`:''}</p>
      <div class="field-choices">${fork}${cacheChoices}${echoChoice}${listenChoice}${foundRelicAtFork?'':button('return',safeReturnLabel,safeReturnHint,{class:'secondary'})}
      ${button('heal',`薬草 ${x.potions} · 体力 +12`,'',{class:'text-button',disabled:x.potions===0||x.hp===E.maxHp(state)})}</div></div>`;
  }
  function fieldDecision(x){
    const wolfStatus=window.CrownlessField?.wolfAwareness(x.field);
    const skillPending=x.field.tracks&&!state.characters[0]?.skills?.trailReading;
    const event=x.field.wolf?'狼を倒した！ 同じ森を探索できる。残る宝箱を探してもいい。':wolfStatus==='alert'?'狼の視線がこちらを追っている。巣穴へ踏み込んで戦うか、横道へ逃げるか。':x.field.pos===20?'森の入り口。どこへ踏み込む？':x.field.tracksRisk?'棘の奥で狼牙を拾った。まだ背嚢の中だ。生還して確保するか、狼の気配がする奥へ進むか。':x.field.cache&&x.field.tracks?'素材と足跡を見つけた。奥に進むか、生還するか。':x.field.cache?'傷つきながら鉄片を拾った。持ち帰るか先へ進むか。':x.field.tracks?'獣の足跡を読んだ。危険な巣穴を避ける道を探せ。':'足元の霧が晴れた。知らない道が現れた。';
    return `<div class="field-decision"><div class="field-status">${vitals(x)}<div class="path-risk" data-forest-bag="true"><span>背嚢の戦利品</span><strong>${x.materials?.wolfFang>0?'狼牙 '+x.materials.wolfFang+' · ':''}鉄片 ${x.scrap}</strong><small>生還で確定 · 倒れれば失う</small></div></div>
      ${skillPending?'<p class="skill-learning-hint" role="status">⌁ 新しい探索技術《獣道読み》の手掛かりを得た。<strong>無事に生還すると習得！</strong></p>':''}
      <p class="field-moment${trailSkillResult(x)?' skill-result':''}" role="status">${trailSkillResult(x)?trailResultLabel:''}${esc(x.log[0]||event)}</p>
      <div class="field-choices">${x.field.pos===window.CrownlessField.TRACKS && x.field.tracks && !x.field.lanternClue && !x.field.tracksRisk && x.field.foragingDone
        ? '<div class="forest-tracks-fork" role="group" aria-label="獣の足跡の分かれ道"><p>茂みの奥に獣骨の気配。棘を越えれば何か見つかるかもしれない。斥候の灯があれば安全に別の痕跡を調べられる。どちらも生還まで未確定。</p>'+
          (state.ownedTools?.includes(E.SCOUT_LANTERN.id) ? button('lantern-examine','斥候の灯で霧を照らす','体力消費なし · 手掛かりを探す',{class:'primary'}) : '')+
          button('forest-tracks-risk','棘の茂みへ踏み込む','体力 −4 · 獣骨を調べる（危険）',{class:'secondary',disabled:x.hp<=4||x.materials.wolfFang>=1000000})+'</div>' : ''}
      ${x.field.pos===window.CrownlessField.TRACKS && x.field.tracks && !x.field.tracksRisk && !x.field.lanternClue && !x.field.foragingDone
        ? '<div class="forest-tracks-fork" role="group" aria-label="棘の鉱脈を探索"><p>'+(x.field.foragingStage ? '棘の向こうに鉱脈を発見。ここで掘るか、さらに体力を賭けるか。' : '安全な薬草か、体力を賭けて鉱脈を探すか。')+'</p>'+
          (x.field.foragingStage
            ? button('forest-forage-extract','ここで鉱石を掘る','鉄片 +3 · 生還で確定',{class:'primary'})+
              button('forest-forage-pad','薬草で背嚢を補強して掘る','薬草 −1 · 鉄片 +5 · 体力消費なし',{class:'secondary',disabled:x.potions<=0})
            : button('forest-forage-herbs','安全な薬草を採る','薬草 +2まで · 鉱脈は諦める',{class:'primary',disabled:x.potions>=3}))+
          button('forest-forage-press','棘の奥へ踏み込む','体力 −3 · さらに探索',{class:'secondary',disabled:x.hp<=3})+
          (state.ownedTools?.includes(E.SCOUT_LANTERN.id) ? button('lantern-examine','斥候の灯で痕跡を照らす','採集をせずに隠し道の手掛かりを探す',{class:'secondary'}) : '')+
          button('forest-tracks-risk','獣骨の痕跡を追う','体力 −4 · 狼牙を探す',{class:'secondary',disabled:x.hp<=4})+
          button('forest-forage-retreat','この寄り道を諦める','戦利品を守って別の道へ',{class:'secondary'})+'</div>' : ''}
      ${x.field.pos===window.CrownlessField.GLADE && x.field.glade && !x.field.gladeChoice
        ? '<div class="forest-glade-choice" role="group" aria-label="古い石環の選択"><p>石環の下に埋もれた狼牙の気配。傷を負って掘るか、鉄片を供えて体力を回復するか、狼牙を鉄片に交換するか。選べるのは一度だけ。</p>'+
          button('forest-glade-trial','封印された空洞をこじ開ける','体力 −3 · 奥の戦利品を見てから撤退判断',{class:'secondary',disabled:x.hp<=3})+button('forest-glade-rest','鉄片を供えて休む','鉄片 −3 · 体力 +12まで',{class:'primary',disabled:x.scrap<3||x.hp>=E.maxHp(state)})+
          button('forest-glade-excavate','根を掘って狼牙を探す','体力 −5 · 狼牙 +1（生還で確定）',{class:'secondary',disabled:x.hp<=5||x.materials.wolfFang>=1000000})+button('forest-glade-omen','石環で戦いの予兆を読む','鉄片 −2 · 集中を3にする',{class:'secondary',disabled:x.scrap<2||x.focus>=3})+button('forest-glade-barter','狼牙を供えて鉄片を探す','狼牙 −1 · 鉄片 +5（生還で確定）',{class:'secondary',disabled:x.materials.wolfFang<1||x.scrap>994})+button('forest-glade-moss','石環の裏の湿地を調べる','体力 −4 · 希少素材 霧葦 +1（生還で確定）',{class:'secondary',disabled:x.hp<=4||x.materials.marshFiber>=1000000})+button('forest-glade-ritual','薬草を捧げて戦いに備える','薬草 −1 · 集中 +3・持久力 +2（最大5）',{class:'secondary',disabled:x.potions<1||(x.focus>=5&&x.stamina>=5)})+button('forest-glade-waymark','次の遠征へ偵察の道標を残す','鉄片 −4 · 次回の森で入口周辺を偵察・集中 +2',{class:'secondary',disabled:x.scrap<4||Boolean(state.forestCache)})+'</div>' : ''}
      ${x.field.pos===window.CrownlessField.GLADE && x.field.gladeTrial && !x.field.gladeTrialDone
        ? '<div class="forest-glade-choice" role="group" aria-label="石環の封印の奥"><p>封印の奥に鉄片が6個。ここから先は体力をさらに失う。回収するか撤退するか。</p>'+
          button('forest-glade-trial-claim','傷を負って鉄片を回収','体力 −4 · 鉄片 +6（生還で確定）',{class:'secondary',disabled:x.hp<=4||x.scrap>993})+
          button('forest-glade-trial-herb','薬草で傷を防ぎ回収','薬草 −1 · 鉄片 +4（生還で確定）',{class:'secondary',disabled:x.potions<1||x.scrap>995})+
          button('forest-glade-trial-focus','継ぎ目を読んで鉄片を回収','集中 −2 · 鉄片 +3 · 体力消費なし（生還で確定）',{class:'secondary',disabled:x.focus<2||x.scrap>996})+
          button('forest-glade-trial-leave','危険を避けて引き返す','追加の体力消費なし',{class:'primary'})+'</div>' : ''}
      ${x.field.pos===window.CrownlessField.LANTERN_PASS && !x.field.passageSalvaged
        ? '<div class="forest-passage-choice" role="group" aria-label="北の抜け道の採集"><p>抜け道の根元に狼の古い骨。傷を負って掘るか、薬草を使って安全に回収するか。一度だけ選べる。</p>'+button('forest-passage-salvage','崩れた根を掘る','体力 −4 · 古い獣骨を探す（生還で確定）',{class:'secondary',disabled:x.hp<=4||x.materials.wolfFang>=1000000})+button('forest-passage-careful','薬草で傷を防いで掘る','薬草 −1 · 狼牙 +1（生還で確定）',{class:'primary',disabled:x.potions<=0||x.materials.wolfFang>=1000000})+'</div>' : ''}
      ${x.field.pos===window.CrownlessField.LANTERN_PASS && x.field.passageSalvaged && !x.field.passageFollowup
        ? '<div class="forest-passage-choice" role="group" aria-label="北の抜け道の追加探索"><p>骨の下に鉄の光。さらに掘れば鉄片を拾えるが、帰還前の体力を失う。</p>'+button('forest-passage-deeper','さらに根の奥を探る','体力 −3 · 鉄片を最大4個回収',{class:'secondary',disabled:x.hp<=3})+button('forest-passage-careful-iron','集中して鉄片を拾う','集中 −2 · 体力消費なし · 鉄片を最大2個回収',{class:'secondary',disabled:x.focus<2})+button('forest-passage-herbal-iron','薬草で虫を払い鉄片を探す','薬草 −1 · 体力消費なし · 鉄片を最大6個回収',{class:'secondary',disabled:x.potions<1||x.scrap>994})+button('forest-passage-leave','ここで切り上げる','戦利品を守って帰路へ',{class:'primary'})+'</div>' : ''}
       ${x.field.pos===window.CrownlessField.LANTERN_PASS && x.field.passageFollowup && !x.field.passageSpoorDone ? '<div class="forest-passage-choice" role="group" aria-label="北の抜け道の獣道"><p>根の先に獣道。追うか、撤退するか。</p>'+button('forest-passage-spoor','獣道を追う','体力 −5 · 狼牙 +2（生還で確定）',{class:'secondary',disabled:x.hp<=5||x.materials.wolfFang>999997})+button('forest-passage-spoor-careful','薬草で気配を消して追う','薬草 −1 · 体力 −2 · 狼牙 +2（生還で確定）',{class:'secondary',disabled:x.potions<1||x.hp<=2||x.materials.wolfFang>999997})+button('forest-passage-spoor-scout','集中して足跡を読む','集中 −3 · 体力消費なし · 狼牙 +1（生還で確定）',{class:'secondary',disabled:x.focus<3||x.materials.wolfFang>=1000000})+button('forest-passage-spoor-trap','鉄片で罠を仕掛ける','鉄片 −3 · 体力消費なし · 狼牙 +1（生還で確定）',{class:'secondary',disabled:x.scrap<3||x.materials.wolfFang>=1000000})+button('forest-passage-spoor-bait','狼牙を囮にして鉄片を探す','狼牙 −1 · 鉄片 +5（生還で確定）',{class:'secondary',disabled:x.materials.wolfFang<1||x.scrap>994})+button('forest-passage-spoor-rest','鉄片で風除けを作って休む','鉄片 −4 · 体力 +8まで · 獣道の追跡は終了',{class:'secondary',disabled:x.scrap<4||x.hp>=E.maxHp(state)})+button('forest-passage-spoor-herb','狼牙を目印に薬草を探す','狼牙 −1 · 薬草 +2まで · 追跡終了',{class:'secondary',disabled:x.materials.wolfFang<1||x.potions>=3})+button('forest-passage-spoor-ambush','音の罠で獣を誘い出す','鉄片 −2 · 体力 −3 · 狼牙 +2（生還で確定）',{class:'secondary',disabled:x.scrap<2||x.hp<=3||x.materials.wolfFang>999997})+button('forest-passage-spoor-cache','苔の洞へ危険な寄り道','体力 −6 · 霧葦 +1（生還で確定）',{class:'secondary',disabled:x.hp<=6||x.materials.marshFiber>=1000000})+button('forest-passage-spoor-leave','獣道には入らない','損失なしで撤退',{class:'primary'})+'</div>' : ''}
      ${x.field.pos===window.CrownlessField.LANTERN_PASS && x.field.passageSpoorDone && !state.forestCache
        ? '<div class="forest-passage-choice" role="group" aria-label="次の遠征に残す補給箱"><p>ここに補給箱を残せば、次に森へ来た時に使える。持ち帰る鉄片を減らすか？</p>'+button('forest-passage-build-cache','次の遠征の補給箱を作る','鉄片 −3 · 次回の森の遠征で薬草 +1',{class:'primary',disabled:x.scrap<3})+button('forest-passage-build-scout-cache','偵察道具を隠す','鉄片 −4 · 次回の森の遠征で集中 +2',{class:'secondary',disabled:x.scrap<4})+button('forest-passage-build-trail-cache','行軍食を隠す','鉄片 −5 · 次回の森の遠征で持久力 +2',{class:'secondary',disabled:x.scrap<5})+'</div>' : ''}
      ${state.forestCache ? '<p class="scout-lantern-clue" role="status">✦ 北の抜け道に'+(state.forestCache==='scout'?'偵察道具':state.forestCache==='trail'?'行軍食':'補給箱')+'を設置済み。次の森の遠征で回収できる。</p>' : ''}
      ${x.field.lanternClue ? '<p class="scout-lantern-clue" role="status">✦ 灯りが映した痕跡：倒木の近くで霧が揺らいでいる。周囲を歩いて調べよう。</p>' : ''}
      ${trailSkillButton(x)}
      ${x.foundDesign==='fang_moon' ? '<p class="notice" role="status">✦ 月影の短剣の設計図を背嚢に入れた。生還するまで失う可能性がある。</p>' : ''}
      ${button('return',x.materials?.wolfFang>0?'狼牙を持って生還':x.scrap>0?'鉄片を持って生還':'ここで生還する','拾った素材を確定する',{class:'secondary'})}
      ${button('heal',`薬草 ${x.potions} · 体力 +12`,'',{class:'text-button',disabled:x.potions===0||x.hp===E.maxHp(state)})}</div>
    </div>`;
  }
  const logs = x => `<div class="combat-log" role="status" aria-live="polite">${x.log.map(v => `<p>${esc(v)}</p>`).join('')}</div>`;
  const materialList = m => Object.entries(E.MATERIALS).filter(([id]) => (m?.[id] || 0) > 0).map(([id,v]) => `${v.name} ${m[id]}`).join(' · ');
  const canCraft = (s,id) => { const recipe=E.RECIPES[id]; return !!recipe && (!recipe.requiresBlueprint || !!s.designs?.[id]) && !s.owned.includes(id) && s.scrap >= recipe.scrap && Object.entries(recipe.materials).every(([mat,count]) => (s.materials?.[mat] || 0) >= count); };
  const ledger = x => `<div class='loot-ledger'><p class='kicker'>AT RISK · 生還で確定</p><strong>${x.scrap}</strong> <small>鉄片 / 背嚢の中</small>${materialList(x.materials) ? `<p><small>未帰還の素材：${materialList(x.materials)}</small></p>` : ''}${x.gear.length ? `<p><small data-current-gear-id='${state.equipped}'>現在装備：${E.GEAR[state.equipped].name} · ${E.qualityLabel(E.weaponQuality(state,state.equipped))} · ${E.gearText(state,state.equipped)}</small></p>` : ''}${x.gear.map((g,i) => { const q=x.gearQuality?.[i] ?? 0; const current=state.owned.includes(g) ? ` / 所持 ${E.qualityLabel(E.weaponQuality(state,g))}` : ''; const foundAttack = E.weaponAttack(state,g,q), currentAttack = E.weaponAttack(state,state.equipped); const delta = foundAttack - currentAttack; const compare = delta > 0 ? `装備中より攻撃 +${delta}` : delta < 0 ? `装備中より攻撃 ${delta}` : '装備中と攻撃は同じ'; return `<p data-found-gear-id='${g}'>＋ ${E.GEAR[g].name} · ${E.qualityLabel(q)}<br><small>未帰還 · ${E.gearText(state,g,q)}${current}<br>${compare}（${foundAttack} / 現在 ${currentAttack}）</small></p>`; }).join('')}</div>`;
  function onboard() {
    return `<div class="game-layout onboard"><section class="visual-column">${scene('camp','まだ、名もなき旅人。','A FIRE WORTH RETURNING TO')}<div class="journey-note"><b>01</b><span>霧の先には、まだ知らない場所。<br>戦利品を持ち帰り、ここに自分の拠点を育てよう。</span></div></section><section class="panel"><p class="kicker">A SMALL JOURNEY. SOMETHING TO LOSE.</p><h1>霧の向こうへ。<br>生きて、帰ろう。</h1><p class="intro">欠けた剣と、ふた束の薬草。<br>あなたの旅は、それだけで始まる。<br>踏み込むか、引き返すか。<br>持ち帰った素材を鍛冶師に渡し、装備を作ろう。<br>建材を集め、自分の拠点と領域を育てよう。</p><div class="button-stack">${button('mode','まずは体験する <span>約 15 分</span>','',{class:'primary',value:'demo'})}${button('mode','現実の散策で発見する','',{class:'secondary',value:'walk'})}</div><p class="small rule-line">体験モードは、室内で移動を再現します。<br>散策モードは、安全に立ち止まって現在地を確認。<br>位置情報を送信せず、移動履歴も残しません。</p></section></div>`;
  }
  function homeArt() {
    const n = state.neighborhood, forge = n.buildings.includes('forge'), lodge = n.buildings.includes('lodge');
    return '<svg class="homestead-art" viewBox="0 0 240 150" aria-label="' + (lodge ? '鍛冶小屋と窓明かりのある集落' : forge ? '焚き火に鍛冶小屋が建った拠点' : '小さな焚き火だけの野営地') + '" role="img"><ellipse cx="120" cy="121" rx="105" ry="20" fill="#6d8060" opacity=".25"/><path d="M20 120 Q80 108 120 124 T220 116" fill="none" stroke="#7e7655" stroke-width="2"/>' +
      (forge ? '<path d="M25 88H85V119H25Z" fill="#897451"/><path d="M18 88L55 60L93 88Z" fill="#5a5e4e"/><path d="M73 62V47H82V74" fill="#6c6a5a"/><rect x="43" y="99" width="15" height="20" fill="#423d31"/><path d="M75 41Q87 34 77 25" fill="none" stroke="#adb099" stroke-width="4"/><circle cx="52" cy="108" r="4" fill="#e1a65d"/>' : '<path d="M33 114L57 81L80 114Z" fill="#928464"/><path d="M50 114L57 98L65 114" fill="#4c503f"/>') +
      (lodge ? '<path d="M151 79H210V119H151Z" fill="#a18a63"/><path d="M141 80L181 50L220 80Z" fill="#685c46"/><rect x="175" y="96" width="12" height="23" fill="#494437"/><rect x="156" y="91" width="11" height="13" fill="#efd291"/><rect x="195" y="91" width="10" height="13" fill="#efd291"/><path d="M138 116H224M139 108V123M219 108V123" stroke="#776747" stroke-width="3"/>' : '<path d="M161 117L178 99L191 117M186 118L201 103L216 118" fill="#8d9073" opacity=".45"/>') +
      '<path d="M105 122L128 121M108 126L130 116" stroke="#62523a" stroke-width="4"/><path d="M116 118Q106 107 118 96Q115 108 124 110Q134 119 116 123" fill="#db9850"/><path d="M118 119Q114 113 120 107Q125 117 118 119" fill="#f4d888"/></svg>';
  }
  function mapPins() {
    const n = state.neighborhood, chosen = N.get(n);
    const districts = [...n.districts];
    const rx = Math.max(1,...districts.map(d=>Math.abs(d.x))), ry = Math.max(1,...districts.map(d=>Math.abs(d.y)));
    const pos = d => [50+d.x/(rx*2+1)*96,43-d.y/(ry*2+1)*52];
    const landmark = d => {
      const art = {
        wood:'<path d="M12 35l7-11 7 11M7 38l9-14 9 14M23 37l7-12 8 12M16 39v4M30 38v5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
        tower:'<path d="M15 39h19M18 37V19h13v18M15 19h19M18 15h13v4M21 25h7M23 31h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
        fen:'<path d="M7 33c7-4 12 4 19 0s10 3 15 0M8 38c6-3 11 3 17 0s11 3 15 0M16 29V18M16 21l-4-4M16 24l5-5M31 30V17M31 21l4-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
        crypt:'<path d="M11 39h27M15 35l5-17h11l4 17M20 18l5-6 6 6M20 28h11M24 23h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'
      }[d.biome];
      const flag = d.claimed ? '<path class="district-claim-flag" d="M34 12v16M35 13l7 3-7 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' : '';
      return '<svg class="district-landmark-svg" viewBox="0 0 48 48" focusable="false" aria-hidden="true">'+art+flag+'</svg>';
    };
    const paths = districts.map(d => { const [x,y]=pos(d); return '<path class="district-road '+(d.claimed ? 'claimed' : '')+'" d="M50 43L'+x+' '+y+'"/>'; }).join('');
    const markers = districts.map(d => {
      const [x,y]=pos(d);
      const poi=N.pointOfInterest(d), poiArt=window.CrownlessMapPixelArt?.sprite?.(poi.family) || A.poiStamp?.(d.biome,poi.family) || poi.icon;
      const kind=poi.family==='shop'?'店':'異変';
      const regionName=E.place(d.biome).name;
      const restored=state.designs?.shield_thorn===d.id;
      return '<button class="district-pin biome-'+d.biome+' poi-'+poi.family+' '+(d.claimed ? 'claimed ' : '')+(restored ? ' restored-bell' : '')+(d.id===n.selected ? ' selected' : '')+'" style="left:'+x+'%;top:'+y+'%" data-action="district" data-value="'+d.id+'" data-poi-family="'+poi.family+'" aria-label="'+esc(regionName+'（'+N.title(d)+'）：'+(restored ? '鐘が戻った塔・鐘守の弟子ユノ' : kind+'・'+poi.name)+(d.claimed ? '、あなたの領域' : '')+(d.aided ? '、'+N.trace(d).name : '')+(N.traveler(d) ? '、架空NPCの'+N.TRAVELER.parcel : ''))+'" aria-pressed="'+(d.id===n.selected)+'"><span class="district-landmark" aria-hidden="true">'+landmark(d)+'</span><span class="district-poi-mark" aria-hidden="true">'+poiArt+'</span><strong>'+esc(regionName)+'</strong><small>'+esc(N.title(d))+' · '+(restored ? '🔔 鐘が戻った · ユノ' : N.traveler(d) ? '✦ NPC '+N.TRAVELER.parcel : d.aided ? '✦ '+N.trace(d).name : d.claimed ? 'あなたの領域' : kind+' · '+poi.name)+'</small></button>';
    }).join('');
    const frontier = '<div class="district-frontier-fog" aria-hidden="true"></div><span class="district-frontier-mark district-frontier-mark--nw" aria-hidden="true">?</span><span class="district-frontier-mark district-frontier-mark--se" aria-hidden="true">?</span>';
    return '<section class="exploration-atlas neighborhood-atlas" data-living-atlas="true" aria-label="拠点と近所の領域"><div class="atlas-home-header"><div><strong>'+esc(n.name)+'</strong><small>'+ (state.mode==='demo' ? '体験の近所' : '散策の起点の近所')+' · 発見 '+n.districts.length+' / 開拓 '+N.claims(n)+'</small></div><span><b>建材</b>木材 '+n.wood+' · 石材 '+n.stone+'</span></div><div class="atlas-field neighborhood-field"><div class="neighborhood-canvas" style="width:'+((rx*2+1)*140)+'px;height:'+((ry*2+1)*140)+'px"><svg class="district-roads" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">'+paths+'</svg>'+frontier+'<button class="district-home" data-action="tab" data-value="home" aria-label="'+esc(n.name)+'の拠点を育てる">'+homeArt()+'<strong>'+esc(n.name)+'</strong><small>'+ (n.buildings.length ? '建物 '+n.buildings.length+' · 拠点を育てる' : 'まだ小さな野営地')+'</small></button>'+markers+'</div></div><p class="atlas-home-caption">主を倒し、帰還した土地に、あなたの旗が立つ。</p></section>';
  }
  // The neighborhood atlas and the travel atlas are separate maps. Keep earned
  // landmark flags visible from the main screen rather than hiding them in a tab.
  function landmarkFlagPreview() {
    const F=window.CrownlessTravelFootprints, ui=window.CrownlessTravelChronicleUI;
    let found=[];
    try { found=F?.discovered(ui?.getFootprints?.(state.mode)) || []; }
    catch { return ''; } // Browsers with blocked storage must still play.
    if (!found.length) return '';
    return '<section class="landmark-status-strip" aria-label="発見した名所と支配旗">'
      + '<span class="landmark-status-title">幻想の名所 · 支配の旗</span>'
      + '<div class="landmark-status-sites">'+found.map(p=>button('landmark-map',
          (state.claimedLandmarks?.includes(p.id)?'⚑ ':'👣 ')+esc(p.name),
          state.claimedLandmarks?.includes(p.id)?'支配済み':'未支配',
          {class:'landmark-status-site',value:p.id})).join('')+'</div>'
      + '</section>';
  }
  function homePanel() {
    const n = state.neighborhood;
    return '<div class="homestead-panel"><p class="kicker">A PLACE TO CALL YOUR OWN</p><h2>'+esc(n.name)+'</h2><p class="home-materials">木材 <b>'+n.wood+'</b> · 石材 <b>'+n.stone+'</b> · 領域 <b>'+N.claims(n)+'</b></p><p class="small">建材は遠征から生還すると持ち帰れる。土地の主を倒して帰ると、その土地にあなたの旗が立つ。</p><div class="home-buildings">'+Object.entries(N.BUILDINGS).map(([id,b]) => { const built=n.buildings.includes(id); return '<section class="home-building '+(built ? 'built' : '')+'"><div><h3>'+(built ? '✓ ' : '')+b.name+'</h3><p>'+b.benefit+'</p></div>'+ (built ? '<small>建設済み · '+b.story+'</small>' : button('home-build',b.name+'を建てる','木材 '+b.wood+' · 石材 '+b.stone+(b.claims ? ' · 領域 '+b.claims+' が必要' : ''),{class:'secondary',value:id,disabled:!N.canBuild(n,id)}))+'</section>'; }).join('')+'</div><div class="home-name"><label for="home-name">この拠点に名前をつける</label><div><input id="home-name" maxlength="16" value="'+esc(n.name)+'" autocomplete="off">'+button('home-name','名付ける','',{class:'secondary'})+'</div></div>'+ (notice ? '<p class="notice" role="status">'+esc(notice)+'</p>' : '')+'</div>';
  }
  function scouting() {
    return `<div class="discovery"><p>${state.mode === 'demo' ? '散策を体験する — 歩くほど、地図の線と色が増えていく。' : '画面を閉じて散策し、安全に止まれる場所で発見する。'}</p>${state.mode === 'demo' ? `<div class="choice-grid">${button('scout','丘の道を歩いた','',{value:'tower'})}${button('scout','水辺の道を歩いた','',{value:'fen'})}${button('scout','南の小道を歩いた','',{value:'crypt'})}${button('scout','森の道を歩いた','',{value:'wood'})}</div><p class="small">ランドマーク発見を体験する（GPS不要）</p><div class="choice-grid">${button('travel-demo','東京タワーへ','',{value:'home'})}${button('travel-demo','東京スカイツリーへ','',{value:'skytree'})}${button('travel-demo','大阪城へ','',{value:'far'})}${button('travel-demo','東京タワーに再訪','',{value:'return'})}</div>` : `${button('gps',busy ? '現在地を確認中…' : '近くのランドマークを発見する','',{class:'secondary',disabled:busy})}<p class="small" style="margin-top:10px">実在の名所に対応した幻想の地点を発見。地図に足跡が残ります。安全に立ち止まって操作してください。</p>`}${notice ? `<p class="notice" role="status">${esc(notice)}</p>` : ''}</div>`;
  }
  function explorePanel() {
    const d = N.get(state.neighborhood), p = E.place(d.biome), poi=N.pointOfInterest(d), locked = p.id==='crypt' && state.cleared.length<2;
    const materialId=E.REGIONAL_MATERIAL[d.biome];
    const material=materialId && E.MATERIALS[materialId];
    const recipeId={wood:'forged_fang',tower:'shield',fen:'bow'}[d.biome];
    const recipe=recipeId && E.RECIPES[recipeId];
    const ownedMaterials=materialId ? state.materials[materialId] : 0;
    const opportunity=material
      ? poi.family==='shop'
        ? '<div class="poi-unlock"><strong>交易路を発見：'+esc(material.name)+'</strong><p>鉄片 '+E.LOCAL_MATERIAL_COST+' → '+esc(material.name)+' 1個。現在 '+ownedMaterials+' / 製作に'+recipe.materials[materialId]+'個。鍛冶師が「'+esc(E.GEAR[recipeId].name)+'」を製作できる。</p>'
          +button('poi','この店で'+esc(material.name)+'を買う','鉄片 −'+E.LOCAL_MATERIAL_COST+' / '+esc(material.name)+' +1',{class:'secondary',value:'trade-material',disabled:state.scrap<E.LOCAL_MATERIAL_COST || ownedMaterials>=1e6})+'</div>'
        : '<div class="poi-unlock"><strong>新しい遠征：'+esc(poi.name)+'の手掛かり</strong><p>'+esc(E.ENEMIES[p.enemy].name)+'の強敵（体力 +4）を追う。勝てば'+esc(material.name)+'を通常より1個多く持ち帰れる。帰還できなければ失う。</p></div>'
      : '<div class="poi-unlock"><strong>王墓の伝承</strong><p>灰冠の廟に挑むには、他の土地を2つ踏破する必要がある。王墓の主は防御を固める。敵の構えに合わせて攻撃を変えよう。</p></div>';
    const designOrigin=state.designs?.shield_thorn;
    const restoredBell = d.id === designOrigin && d.biome === 'tower' && poi.family === 'event';
    const towerDesignNote=d.biome==='tower' && poi.family==='event'
      ? designOrigin===d.id ? '<p class="notice">✓ この土地で「返し棘の盾」の設計図を発見済み。鍛冶師の製作一覧に残っている。</p>'
        : designOrigin ? '<p class="small">別の見張り跡で「返し棘の盾」の設計図を入手済み。</p>'
        : '<p class="small">鎧の足音の奥に何があるのかは、まだ分からない。</p>'
      : '';
    const poiArt=A.poiStamp?.(d.biome,poi.family) || poi.icon;
    const bellPanel=restoredBell
      ? '<section class="district-trace restored-bell-notice" aria-label="鐘が戻った塔"><strong>🔔 この土地の歴史が変わった：鐘が戻った見張り跡</strong><p>亡兵を倒して生還した夜、鳴らなかった鐘がふたたび街道に響いた。旅人の帰りを知らせる鐘だ。</p><p><b>鐘守の弟子・ユノ（架空NPC）</b>「鐘を直してくれてありがとう。次の遠征では、敵の呼吸を鐘で知らせるよ。」</p><small>この地点から合図を受けて出発すると、最初の攻撃に集中 +3。何度でも依頼できるが、効果はその遠征だけ。</small>'
        +button('bell-depart','ユノの鐘の合図で遠征','この地点限定 / 最初の一撃に集中 +3',{class:'secondary',disabled:state.activeCharacter!==0})
        +'</section>' : '';
    const herbalist = d.biome === 'wood' && poi.family === 'shop'
      ? '<p class="small">森の薬草を一束買うと、今回の遠征は薬草3つで出発できる。使わなければ鉄片は装備の強化に残せる。</p>'
        + button('poi','薬草を買って、この森へ遠征','鉄片 '+E.LOCAL_HERB_COST+' / 薬草 +1',{class:'secondary',value:'herb',disabled:state.scrap < E.LOCAL_HERB_COST})
      : '';
    const poiCard='<details class="district-poi-card"><summary><span class="district-poi-icon" aria-hidden="true">'+poiArt+'</span><span class="district-poi-title"><small>'+esc(restoredBell ? '解決した異変' : poi.label)+'</small><strong>'+esc(restoredBell ? '鐘の戻った塔の残響' : poi.name)+'</strong></span><span class="district-poi-toggle" aria-hidden="true">＋</span></summary><div class="district-poi-content"><p>'+esc(restoredBell ? '亡兵の影は退き、街道に鐘が戻った。残響にはまだ危険があるが、強敵の手掛かりも追える。' : poi.description)+'</p>'+ (poi.family==='event' && material
      ? button('poi',d.biome==='tower'?'鐘の手掛かりを追って出発':'強敵の手掛かりを追って出発',d.biome==='tower'?'石床の鐘の音を調べる / 生還で素材を確定':'討伐で'+esc(material.name)+' +1 / 生還で確定',{class:'primary',value:'clue',disabled:locked || state.activeCharacter!==0})
      : button('poi',poi.actionLabel,'',{class:'secondary',value:poi.action,disabled:poi.action==='depart' && locked}))
      +opportunity+towerDesignNote+herbalist+'</div></details>';
    const localTrace = N.trace(d);
    const traceNotice = localTrace ? '<div class="district-trace" role="status"><strong>✦ この土地に残った変化：'+esc(localTrace.name)+'</strong><p>'+esc(localTrace.story)+'</p><small>'+esc(localTrace.benefit)+'。持ち帰って初めて確定する。</small></div>' : '';
    const visitorNotice = N.traveler(d) ? '<div class="district-trace" role="status"><strong>✦ 架空NPCが残したもの：'+esc(N.TRAVELER.parcel)+'</strong><p>'+esc(N.TRAVELER.intro)+'</p><small>'+esc(N.TRAVELER.benefit)+'。薬草はこの地点から出発すると受け取れる。</small></div>' : d.visitor === 'used' ? '<p class="small">旅の薬師イオの補給袋は受け取った。旅人の痕跡だけが残っている。</p>' : '';
    return '<div class="map-home-detail"><div class="district-detail"><div><small>'+ (d.claimed ? '⚑ あなたの領域 · 生還 '+d.returns+' 回' : '未開拓 · 主を倒して帰還すると領域になる')+'</small><h2>'+N.title(d)+'</h2><p>'+p.name+' · '+ (d.claimed ? '開拓済みの道から、帰還時の木材・石材が各 +1。' : '最初の戦闘だけでも、帰れば建材を持ち帰れる。')+'</p><p class="poi-reveal-line">'+(restoredBell ? '🔔 鐘が戻った · ユノが滞在中' : material ? (poi.family==='shop' ? '◆ 発見した店：地域素材を交易できる' : '✦ 発見した異変：強敵を追う特別な遠征') : (poi.family==='shop' ? '◆ 発見した古物商：王墓の情報' : '✦ 発見した儀式跡：王墓の情報'))+'</p></div>'+button('depart',locked ? '他の土地を2か所踏破' : 'この土地へ遠征','',{class:'primary',value:p.id,disabled:locked})+'</div>'+bellPanel+visitorNotice+traceNotice+poiCard+'<details class="map-home-scouting"><summary>'+ (state.mode==='demo' ? '近所を歩く · 室内で体験' : '立ち止まって近所を発見')+'</summary>'+scouting()+'</details>'+ (state.neighborhood.districts.length>6 ? '<details class="district-list"><summary>発見した土地をすべて見る</summary>'+state.neighborhood.districts.map(v=>button('district',N.title(v),v.claimed ? 'あなたの領域' : '未開拓',{value:v.id})).join('')+'</details>' : '')+ (notice ? '<p class="notice map-home-notice" role="status">'+esc(notice)+'</p>' : '')+'</div>';
  }
  function canReinforceEquipped() {
    const id = state.equipped;
    return Boolean(
      id &&
      state.owned.includes(id) &&
      E.weaponLevel(state, id) < 4 &&
      state.scrap >= E.upgradeCost(state, id)
    );
  }

  function gearPanel() {
    const id = state.equipped, level = E.weaponLevel(state,id), cost = E.upgradeCost(state,id);
    const retryPlace = lastReturnedPlace && state.unlocked.includes(lastReturnedPlace) ? E.place(lastReturnedPlace) : null;
    const retry = retryPlace && state.activeCharacter === 0
      ? `<div class="button-stack">${button('depart',`この装備で${retryPlace.name}へもう一度`,`${E.GEAR[id].name}を試す / 遠征準備へ`,{class:prioritizeReinforcement ? 'secondary' : 'primary',value:retryPlace.id})}</div>`
      : '';
    const maintenance = state.maintenance === 'ready'
      ? `<div class="rule-line"><div class="section-heading"><h3 style="margin:0">焚き火で刃を研ぐ</h3><span class="small">次の遠征だけ</span></div><p class="small">生還した勢いを次の旅へ。最初の3戦、それぞれ最初の一撃だけ +3。</p>${button('maintain','刃を研ぐ','鉄片は使わない',{class:'primary'})}</div>`
      : state.maintenance === 'sharp'
        ? '<p class="notice">刃は研ぎ澄まされている。次の遠征の最初の3戦で、初撃 +3。</p>'
        : '';
    const roleChoices = state.characters.map((c,i) =>
      button('character', `${c.name}${state.activeCharacter === i ? ' · 操作中' : ''}`,
        c.role === 'smith' ? `鍛冶熟練 ${c.experience}` : c.role === 'merchant' ? '交易（今後の実験）' : '遠征と素材採集',
        {class:state.activeCharacter === i ? 'choice selected' : 'secondary',value:String(i)})).join('');
    // Offer one actionable smith recipe before the long catalogue. Newly
    // earned blueprint gear wins when multiple items are craftable.
    const readyRecipes = state.activeCharacter === 1
      ? Object.keys(E.RECIPES).filter(recipeId => canCraft(state,recipeId)) : [];
    const quickCraftId = readyRecipes.find(id => E.RECIPES[id].requiresBlueprint) || readyRecipes[0] || null;
    const quickCraft = quickCraftId
      ? '<div class="gear-quick-craft" aria-label="今すぐ製作できる装備"><p class="small">素材が揃った：'
        +esc(E.GEAR[quickCraftId].name)+'。今ここで製作できる。</p>'
        +button('craft-item',esc(E.GEAR[quickCraftId].name)+'を製作','',{class:'primary',value:quickCraftId})+'</div>'
      : '';
    // One discoverable starter exploration craft, sourced from the normal
    // combat-free woodland chest and banked only after safe return.
    const lantern=E.SCOUT_LANTERN;
    const lanternOwned=state.ownedTools?.includes(lantern.id);
    const lanternHave=state.materials?.[lantern.material]||0;
    const lanternReady=E.canCraftScoutLantern(state);
    const lanternSpec=`<section class="argon-tool-spec" aria-label="探索道具の製作">
      <div class="argon-tool-spec-title"><span class="argon-tool-mark" aria-hidden="true">✧</span><div>
        <span class="kicker">EXPLORE TOOL · 探索道具</span><h3>${lantern.name}</h3>
        <p class="small">${lantern.effect}</p></div>
        <span class="argon-tool-status">${lanternOwned?'製作済み':lanternReady?'製作可能':'製作準備'}</span></div>
      <div class="argon-tool-materials" aria-label="必要素材と所持数">
        <span class="${lanternHave>=lantern.count?'enough':'missing'}">${E.MATERIALS[lantern.material].name} ${lanternHave} / ${lantern.count}</span>
        <span class="${state.scrap>=lantern.scrap?'enough':'missing'}">鉄片 ${state.scrap} / ${lantern.scrap}</span>
      </div>
      <p class="small argon-tool-next">${lanternOwned?'次の森の遠征で、獣の足跡付近から霧の反射を調べられる。'
        : lanternHave<lantern.count?'森の宝箱から狼牙を持ち帰ろう。狼と戦わずに探せる。'
        : state.scrap<lantern.scrap?'鉄片をあと'+(lantern.scrap-state.scrap)+'個集めて、生還しよう。'
        : state.activeCharacter===1?'素材が揃った。鍛冶師が製作できる。':'素材が揃った。鍛冶師に交代すると製作できる。'}</p>
      ${!lanternOwned&&state.activeCharacter===1
        ? button('craft-tool',lanternReady?'斥候の灯を製作する':'素材を集めて製作する','',{class:lanternReady?'primary':'secondary',disabled:!lanternReady})
        : ''}</section>`;
    const recipes = Object.entries(E.RECIPES).map(([recipeId,recipe]) => {
      const materials = Object.entries(recipe.materials).map(([materialId,count]) => `${E.MATERIALS[materialId].name} ${count}個`).join(' · ');
      const done = state.owned.includes(recipeId);
      if (recipe.requiresBlueprint && !state.designs?.[recipeId]) return recipeId === 'fang_moon'
        ? '<div class="home-building blueprint-locked"><div><h3>？ 森の月影の製法</h3><p>獣の足跡を読んで生還すると、新しい隠し包みを見抜けるようになる。</p></div><p class="small">手掛かり：足跡調査 → 生還 → 森の小道を再探索</p></div>'
        : recipeId === 'bow_hunter'
          ? '<div class="home-building blueprint-locked"><div><h3>？ 湿原の灰羽の製法</h3><p>森で身につけた《獣道読み》が、湿原の足跡にも役立つかもしれない。</p></div><p class="small">手掛かり：森で技を習得 → 湿原の水辺を探索 → 踏み石の先で製法を見つけて生還</p></div>'
          : '<div class="home-building blueprint-locked"><div><h3>？ 塔の秘伝設計図</h3><p>「鳴らない鐘の刻」の強敵から製法を見つけ、生きて帰れば新しい盾を製作できる。発見前は製作できない。</p></div><p class="small">手掛かり：塔の異変 → 強敵討伐 → 生還</p></div>';
      const info = `${materials} + 鉄片 ${recipe.scrap} · 産地：${recipe.origin}`;
      const learnedAt = recipe.requiresBlueprint && state.designs?.[recipeId] ? N.get(state.neighborhood,state.designs[recipeId]) : null;
      const missing = Object.entries(recipe.materials)
        .map(([materialId,count]) => ({materialId,needed:Math.max(0,count-(state.materials?.[materialId] || 0))}))
        .filter(({needed}) => needed > 0)
        .map(({materialId,needed}) => `${E.MATERIALS[materialId].name} あと${needed}個（${E.MATERIALS[materialId].source}）`);
      const scrapGap = Math.max(0,recipe.scrap-state.scrap);
      if (scrapGap) missing.push(`鉄片 あと${scrapGap}個`);
      const progress = done ? '' : missing.length
        ? `<p class="small" data-recipe-progress="${recipeId}">不足：${missing.join(' · ')}</p>`
        : `<p class="small" data-recipe-progress="${recipeId}">${state.activeCharacter === 1 ? '素材が揃った。製作できる。' : '素材が揃った。鍛冶師に交代して製作しよう。'}</p>`;
      const make = done ? '<p class="notice">製作済み · 倉庫から装備できる</p>'
        : state.activeCharacter === 1
          ? recipeId===quickCraftId
            ? '<p class="small">この装備は上の製作ボタンから作れる。</p>'
            : button('craft-item',`${E.GEAR[recipeId].name}を製作`,info,{class:'secondary',value:recipeId,disabled:!canCraft(state,recipeId)})
          : `<p class="small">必要素材：${info}</p>`;
      return `<div class="home-building"><div><h3>${E.GEAR[recipeId].name}</h3><p>${E.gearText(state,recipeId,recipe.quality)}</p></div>${learnedAt ? '<p class="notice">✦ '+N.title(learnedAt)+'で製法を発見した。</p>' : ''}${progress}${make}</div>`;
    }).join('');
    const commissionRows = Object.entries(E.COMMISSIONS).filter(([placeId]) => state.unlocked.includes(placeId)).map(([placeId,job]) => {
      const recipe=E.RECIPES[job.recipe];
      const material=Object.entries(recipe.materials).map(([id,n])=>E.MATERIALS[id].name+' '+n+'個').join('・');
      const unavailable=state.activeCharacter!==1 || state.commission.pending!==null || state.scrap<recipe.scrap || Object.entries(recipe.materials).some(([id,n])=>(state.materials[id]||0)<n);
      return button('commission',job.requester+'に装備を納品',material+'＋鉄片 '+recipe.scrap+' ／ 報酬：鉄片 +'+job.reward+'と次回地域支援',{class:'secondary',value:placeId,disabled:unavailable});
    }).join('');
    const commissioned = state.commission.pending ? E.COMMISSIONS[state.commission.pending].requester+'への納品は完了。該当地域からの生還で報告が届く。' : 'どのNPCを助けるか選ぼう。';
    const commissionNews = state.commission.lastResult ? E.COMMISSIONS[state.commission.lastResult].outcome+' 次の同地域遠征は薬草 +1。' : '';
    const commissionSection = '<details class="rule-line" '+(state.commission.pending || state.commission.lastResult ? 'open' : '')+'><summary>工房への依頼 · 架空のNPC</summary>'+
      '<p class="small">実プレイヤーではない依頼主に、素材から装備を作って渡す。同じ土地で1戦以上して生還すると結果が届く。持ち物に武器は複製されない。</p>'+
      '<p class="small">完了 '+state.commission.completed+' 件 · '+commissioned+'</p>'+
      (commissionNews ? '<p class="notice">'+commissionNews+'</p>' : '')+'<div class="choice-grid">'+commissionRows+'</div></details>';
    // The workshop already owns recipes and role switching. Surface its next
    // actionable step instead of importing a parallel Argon crafting system.
    const forgeCue = state.activeCharacter !== 1 && Object.keys(E.RECIPES).some(id => canCraft(state,id))
      ? '<div class="editorial-forge-cue" role="status"><strong>共同倉庫に製作できる素材があります</strong><span>鍛冶師へ交代すると武具を製作できます。</span></div>'
      : '';
    const workshop = `<section class="rule-line" aria-label="冒険者と鍛冶師の製作">
      <h3>冒険者と職人の仕事</h3>
      <p class="small">戦闘で得るのは素材。遠征は旅人、装備を生み出すのは鍛冶師。安全な拠点で交代し、倉庫を共有する。</p>
      ${forgeCue}${quickCraft}
      <div class="choice-grid">${roleChoices}</div>
      ${lanternSpec}
      <p class="small">共同倉庫：${materialList(state.materials) || '素材なし'} · 鉄片 ${state.scrap}</p>
      <div class="home-buildings">${recipes}</div>
      ${commissionSection}
      ${notice ? `<p class="notice" role="status">${esc(notice)}</p>` : ''}
    </section>`;
    const previewState = {...state, scrap: Math.max(state.scrap, cost)};
    const nextPower = level < 4 ? reinforcementResult(state, E.upgrade(previewState, id), id) : '';
    const powerPreview = nextPower ? `<p class="small reinforcement-preview"><strong>補強後の成果：</strong>${nextPower}</p>` : '';
    return `<p class="kicker">MAKE IT HOME. MAKE IT YOURS.</p><h2>次の旅の、戦い方。</h2>${workshop}<p class="small">敵は完成装備を落とさない。地域の素材と職人の技で、次の武器が生まれる。</p>${maintenance}<div class="gear-list">${state.owned.filter(g => g !== 'crown' && E.GEAR[g]?.family !== 'relic').map(g => button('equip',`${E.GEAR[g].name}${state.equipped === g ? ' · 装備中' : ''} · 補強 ${E.weaponLevel(state,g)}/4`,`${E.qualityLabel(E.weaponQuality(state,g))} · ${E.gearText(state,g)}`,{value:g,class:`choice ${state.equipped === g ? 'selected' : ''}`})).join('')}</div>${state.owned.includes('crown') ? '<p class="badge">灰の王冠 · 永続で最大体力 +6</p>' + button('ending-open','最初の物語を振り返る','',{class:'secondary'}) : ''}<div class="rule-line"><div class="section-heading"><h3 style="margin:0">${E.GEAR[id].name}を補強する</h3><span class="small">${level} / 4</span></div><p class="small">この一本の得意行動だけが一段強くなる。別の武器には影響しない。</p>${powerPreview}${button('upgrade',level >= 4 ? 'この武器の補強を終えた' : `鉄片 ${cost} で補強する`,'',{class:'secondary',disabled:level >= 4 || state.scrap < cost})}${notice ? `<p class="notice" role="status">${esc(notice)}</p>` : ''}</div>${retry}`;
  }
  function reinforcementResult(beforeState, afterState, id) {
    const gear = E.GEAR[id];
    const before = E.combatProfile(beforeState, id);
    const after = E.combatProfile(afterState, id);
    if (before.family === 'fang' && before.dodgeFocus !== after.dodgeFocus) return `回避後の追撃 +${before.dodgeFocus} → +${after.dodgeFocus}`;
    if (before.family === 'shield') {
      const changes = [];
      if (before.block !== after.block) changes.push(`防御 ${before.block} → ${after.block} 軽減`);
      if (before.counter !== after.counter) changes.push(`反撃 ${before.counter} → ${after.counter}`);
      if (changes.length) return changes.join(' / ');
    }
    const beforeHeavy = E.weaponAttack(beforeState,id) + before.heavyBonus;
    const afterHeavy = E.weaponAttack(afterState,id) + after.heavyBonus;
    if (beforeHeavy !== afterHeavy) return `強撃 ${beforeHeavy} → ${afterHeavy}`;
    return '得意行動が一段強くなった';
  }


  // This is a read-only character sheet. The account's shared warehouse and
  // expedition totals are clearly labelled; browsing never swaps characters.
  function characterStatus(nav) {
    const index = Number.isInteger(statusCharacter) && statusCharacter >= 0 &&
      statusCharacter < state.characters.length ? statusCharacter : state.activeCharacter;
    const person = state.characters[index];
    const active = index === state.activeCharacter;
    const gearId = person.equipped;
    const gear = E.GEAR[gearId];
    const preview = {...state, equipped:gearId};
    const learnedTrail = person.role === 'adventurer' && person.skills?.trailReading === true;
    const learnedDesigns = Object.keys(state.designs || {}).length;
    const ownedCount = state.owned.filter(id => id !== 'crown').length;
    const materialCount = Object.values(state.materials || {}).reduce((a,b) => a + b, 0);
    const title = person.role === 'adventurer' ? '探索者' : person.role === 'smith' ? '鍛冶職人' : '行商人';
    const mark = person.role === 'adventurer' ? '✧' : person.role === 'smith' ? '⚒' : '◇';
    const next = person.role !== 'adventurer'
      ? person.role === 'smith'
        ? '探索で見つけた素材や製法を使い、装備を作る。'
        : '交易技能は今後の実装対象。現在は所持品と記録を確認できる。'
      : !learnedTrail ? '囁きの森で獣の足跡を調べ、無事に生還する。'
      : !state.designs?.fang_moon ? 'もう一度囁きの森へ。覚えた《獣道読み》で小道を調べる。'
      : !state.designs?.bow_hunter ? '星沈みの湿原へ。足跡が水面に消える場所を探し、踏み石の先へ進む。'
      : !state.owned.includes('bow_hunter') ? '湿原で見つけた灰羽の長弓の製法を鍛冶師に渡す。'
      : '灰羽の長弓を装備して、敵の隙を狙った攻撃を試す。';
    const skillBody = person.role === 'adventurer'
      ? learnedTrail
        ? '<div class="status-skill unlocked"><span class="status-skill-mark" aria-hidden="true">⌁</span><div><strong>獣道読み <small>習得済み</small></strong><p>森の隠し包みだけでなく、湿原でも水面へ続く獣道の痕跡を読み取れる。</p></div></div>'
        : '<div class="status-skill"><span class="status-skill-mark" aria-hidden="true">⌁</span><div><strong>獣道読み <small>未習得</small></strong><p>森の足跡を調べ、生還すると身につく探索技術。</p></div></div>'
      : person.role === 'smith'
        ? '<div class="status-skill"><span class="status-skill-mark" aria-hidden="true">⚒</span><div><strong>鍛冶の仕事 '+person.experience+' 回</strong><p>製作とNPC向け納品を合わせた実績。技量ボーナスではない。</p></div></div>'
        : '<div class="status-skill"><span class="status-skill-mark" aria-hidden="true">◇</span><div><strong>交易技術は未実装</strong><p>行商人の専門成長は今後のプレイテストで検証する。</p></div></div>';
    const statCards = person.role === 'adventurer'
      ? '<div class="status-numbers"><div><small>最大体力</small><strong>'+E.maxHp(state)+'</strong></div><div><small>武器の基礎攻撃</small><strong>'+E.weaponAttack(preview,gearId)+'</strong></div><div><small>武器補強</small><strong>'+E.weaponLevel(preview,gearId)+'<em>/4</em></strong></div></div>'
      : '<div class="status-numbers"><div><small>保管している武具</small><strong>'+ownedCount+'</strong></div><div><small>共有の素材数</small><strong>'+materialCount+'</strong></div><div><small>発見済み製法</small><strong>'+learnedDesigns+'</strong></div></div>';
    const roles = state.characters.map((c,i) =>
      button('status-view',c.name+(i===state.activeCharacter?' · 操作中':''),'',
        {class:'status-role'+(i===index?' selected':''),value:String(i),current:i===index})).join('');
    return `<div class="game-layout character-status-layout">
      <section class="status-visual" aria-label="${esc(person.name)}の人物像">
        ${A.scene('camp',null,gearId)}
        <div class="status-identity"><p class="kicker">CHARACTER RECORD</p>
          <span class="status-mark" aria-hidden="true">${mark}</span>
          <h1>${esc(person.name)}</h1><p>${title} · ${active?'操作中':'閲覧中'}</p></div>
      </section>
      <section class="panel character-status-panel" aria-label="プレイヤーのステータス">
        <div class="status-panel-content">
          <header class="status-heading"><div><p class="kicker">PERSONAL RECORD</p><h2>人物と成長</h2></div>${button('settings','⚙ 設定','',{class:'status-settings'})}</header>
          <nav class="status-roles" aria-label="人物の記録を選ぶ">${roles}</nav>
          <p class="status-role-note">閲覧しても操作キャラクターは変わりません。交代は装備画面から。</p>
          ${statCards}
          <section class="status-section"><h3>装備</h3><strong>${esc(gear.name)}</strong><p>${esc(E.gearText(preview,gearId))}</p></section>
          <section class="status-section"><h3>${person.role === 'adventurer'?'探索技能':'仕事と技能'}</h3>${skillBody}</section>
          <section class="status-section status-next"><h3>次の成長の手掛かり</h3><p>${next}</p></section>
          <section class="status-section status-shared"><h3>旅の記録 <small>アカウント共有</small></h3>
            <div class="status-history"><span>遠征 <b>${state.runs}</b> 回</span><span>帰還 <b>${state.victories}</b> 回</span><span>踏破した地域 <b>${state.cleared.length}</b></span></div>
            <p>発見した製法 ${learnedDesigns} 種 · 支配した名所 ${state.claimedLandmarks.length} か所。人物ごとの遠征回数ではありません。</p>
          </section>
          ${button('tab','装備と役割を確認する','',{class:'secondary status-gear-link',value:'gear'})}
        </div>
      </section>
      ${nav}
    </div>`;
  }

  function camp() {
    const level = E.weaponLevel(state, state.equipped);
    const nav = `<nav class="camp-tabs bottom-navigation" aria-label="主要ナビゲーション">${button('tab','近所','',{class:'bottom-navigation-item'+(tab === 'explore' ? ' active' : ''),value:'explore',current:tab === 'explore'})}${button('tab','拠点','',{class:'bottom-navigation-item'+(tab === 'home' ? ' active' : ''),value:'home',current:tab === 'home'})}${button('tab','装備','',{class:'bottom-navigation-item'+(tab === 'gear' ? ' active' : ''),value:'gear',current:tab === 'gear'})}${button('tab','手記','',{class:'bottom-navigation-item'+(tab === 'codex' ? ' active' : ''),value:'codex',current:tab === 'codex'})}${button('tab','冒険録','',{class:'bottom-navigation-item'+(tab === 'chronicle' ? ' active' : ''),value:'chronicle',current:tab === 'chronicle'})}${button('tab','人物','',{class:'bottom-navigation-item'+(tab === 'status' ? ' active' : ''),value:'status',current:tab === 'status'})}</nav>`;
    if (tab === 'explore') return window.CrownlessNearbyHome.render({state,N,E,A,button,scouting,landmarkFlagPreview,notice,nav,view:nearbyView,page:nearbyPage});
    if (tab === 'status') return characterStatus(nav);
    return `<div class="game-layout camp-layout ${tab === 'explore' ? 'living-map-home' : tab === 'home' ? 'homestead-home' : tab === 'gear' ? 'gear-home' : 'journal-home'}"><section class="visual-column"><div class="mode-strip"><span class="mode-pill">${state.mode === 'demo' ? '散策体験モード' : '現実の散策モード'}</span><span>遠征 ${state.runs} 回 · 生還 ${state.victories} 回</span></div>${tab === 'home' ? '<div class="home-portrait">'+homeArt()+'<p>'+esc(state.neighborhood.name)+' · '+(state.neighborhood.buildings.length ? '育ち始めた集落' : '野営地')+'</p></div>' : scene('camp','帰りを待つ火。','THE LAST HEARTH',null,'安全な拠点')}${mapPins()}${tab === 'explore' ? landmarkFlagPreview() : ''}<div class="stat-strip"><div class="stat">最大体力<b>${E.maxHp(state)}</b></div><div class="stat">手元の鉄片<b>${state.scrap}</b></div><div class="stat">装備<b><em>${E.GEAR[state.equipped].name}<small> · ${E.qualityLabel(E.weaponQuality(state,state.equipped))}${level > 0 ? ` · 補強 ${level}/4` : ''}</small></em></b></div></div></section><section class="panel">${tab === 'gear' ? gearPanel() : tab === 'home' ? homePanel() : tab === 'codex' ? '<div class="codex-panel" aria-label="旅人の手記"></div>' : tab === 'chronicle' ? '<div class="chronicle-panel" aria-label="旅の冒険録"></div>' : explorePanel()}<button class="text-button" data-action="switch-mode">${state.mode === 'demo' ? '現実の散策モードへ' : '散策体験モードへ'} <span aria-hidden="true">↗</span></button></section>${nav}</div>`;
  }
  function vitals(x) {
    return `<div class="vitals"><div><div class="hp-row"><span>あなたの体力</span><strong class="${x.hp < 10 ? 'danger' : ''}">${x.hp} <small class="small">/ ${E.maxHp(state)}</small></strong></div><div class="bar" role="meter" aria-label="あなたの体力" aria-valuenow="${x.hp}" aria-valuemin="0" aria-valuemax="${E.maxHp(state)}"><span style="width:${100*x.hp/E.maxHp(state)}%"></span></div></div><div><span class="small">気力 · ${x.stamina} / 3</span><div class="stamina" aria-hidden="true">${'◆'.repeat(x.stamina)}<span class="empty">${'◇'.repeat(3-x.stamina)}</span></div></div></div>`;
  }
  function route(x) {
    return `<div class="route" aria-label="遠征の進み具合">${['足跡','灯り','狩場','遺品','土地の主'].map((v,i) => `<span class="route-step ${i === x.room ? 'current' : i < x.room ? 'done' : ''}"><i>${i < x.room ? '✓' : i+1}</i>${v}</span>`).join('')}</div>`;
  }
  function fight(x) {
    const e = x.enemy, next = E.intent(e), profile = E.combatProfile(state), info = E.enemyProfile(e);
    const level = E.weaponLevel(state, state.equipped);
    const strike = E.attackPreview(state,'strike'), strong = E.attackPreview(state,'heavy');
    const opening = x.stagger ? `<div class="combat-opening" role="status"><strong>体勢を崩した！</strong><span>今の一手だけ、攻撃に追加ダメージ。${next.damage ? '敵の反撃にも注意。' : '敵は攻撃してこない。'}</span></div>` : '';
    // Only an investigated guardian reveals the earned tactic at the first attack choice.
    const earnedClue=x.place==='tower'&&x.tower?.listened&&!x.tower.guard&&e.kind==='knight'&&e.turn===0&&next.id==='guard'
      ? ' · 耳に残る盾の音。初手は強撃が効きそうだ。' : x.place==='fen'&&x.fen?.scouted&&!x.fen.wraith&&e.kind==='wraith'&&e.turn===0&&next.id==='quick'
        ? ' · 水面で読んだ薙ぎ払い。防御で受け流せば崩し追撃の好機。' : '';
    // The combat log lives in a collapsed support panel on phones. Surface
    // the first earned shield read beside the next combat decision instead.
    // The relic's earned +1 also belongs beside the opening choice, not in the log.
    const earnedClueOutcome=x.place==='tower'&&x.tower?.listened&&e.kind==='knight'&&e.turn===1
      ? x.log.find(line=>/^(耳で覚えた盾の音|盾の構えを知っていたが)/.test(line)) : x.place==='fen'&&x.fen?.scouted&&e.kind==='wraith'&&e.turn===1
        ? x.log.find(line=>line.startsWith('薙ぎ払いを受け流した！')) : null;
    // Keep tower resonance separate from fen/tower parry feedback.
    const earnedResonanceOutcome=x.place==='tower'&&x.tower?.rumor&&x.tower?.relic&&e.kind==='knight'&&e.turn===0&&x.focus>0&&
      x.log.some(line=>line.startsWith('納骨室の鐘鉄が番人の盾に共鳴した'))
      ? '✦ 鐘鉄の共鳴：次の攻撃 +1。納骨室での発見が力になる。' : null;
    const earnedOutcome=earnedClueOutcome||earnedResonanceOutcome;
    const strikeLabel = x.stagger ? '崩し追撃' : E.gearFamily(state.equipped) === 'bow' ? '射る' : '斬る';
    const enemyTag = `${info.archetype}${info.trait ? ` · 《${info.trait.name}》${info.trait.help}` : ''}`;
    const strongHelp = `気力 −${profile.heavyCost} / 大きな一撃${profile.heavyBonus > 4 ? ` · 補強 +${profile.heavyBonus - 4}` : ''}`;
    const guardHelp = `気力 +1 / ${profile.counter ? `${profile.block} 軽減・${profile.counter} 反撃` : `${profile.block} ダメージ軽減`}${level > 0 && profile.family === 'shield' ? ` · 補強 +${level}` : ''}`;
    const strikeHelp = `気力 +1 / 表示は与えるダメージ${x.sharpened > 0 && !x.sharpenedApplied ? ' · 研ぎ澄まし +3' : ''}`;
    const dodgeHelp = next.adaptive
      ? next.id === 'feint'
        ? `気力 −${profile.dodgeCost} / 足運びを読まれている・被弾・追撃なし`
        : `気力 −${profile.dodgeCost} / この対策行動は回避可能`
      : next.id === 'quick'
        ? `気力 −${profile.dodgeCost} / 薙ぎ払いは半分被弾・追撃なし`
        : next.damage
          ? `気力 −${profile.dodgeCost} / 無傷・次の攻撃 +${profile.dodgeFocus}${['heavy','pounce'].includes(next.id) ? '・体勢崩し' : ''}${profile.family === 'fang' && level > 0 ? ` · 補強 +${level}` : ''}`
          : `気力 −${profile.dodgeCost} / 攻撃なし・追撃なし`;
    const siege=landmarkOf(state.expedition?.landmarkId);
    const combatNote = e.turn === 0
      ? ''
      : `<div class="combat-turn-note">${logs(x)}</div>`;
    return `${siege ? `<p class="landmark-siege-progress" role="status">⚔ ${esc(siege.name)}の守護者を攻略中 · 倒して生還すると⚑支配</p>` : ''}${blessingText() ? `<p class="small combat-blessings" role="status">⚑ 領地の加護 · ${esc(blessingText())}</p>` : ''}<section class="combat-situation"><div class="combat-enemy-summary"><p class="kicker">${e.elite ? 'GUARDIAN' : 'ENCOUNTER'} / ${E.GEAR[state.equipped].name} · ${E.qualityLabel(E.weaponQuality(state,state.equipped))}${level > 0 ? ` · 補強 +${level}` : ''}</p><div class="hp-row"><h2 style="margin:0">${e.elite ? '主・' : ''}${E.ENEMIES[e.kind].name}</h2><span>${e.hp} <small class="small">/ ${e.maxHp}</small></span></div><p class="small combat-enemy-tag">${enemyTag}</p><div class="bar enemy-bar" role="meter" aria-label="敵の体力" aria-valuenow="${e.hp}" aria-valuemin="0" aria-valuemax="${e.maxHp}"><span style="width:${e.hp/e.maxHp*100}%"></span></div></div><div class="combat-vitals">${vitals(x)}</div><div class="intent" role="status"><p class="kicker">敵の次の行動 · 選ぶまで時間は進まない</p><span class="damage">${next.damage ? next.damage : '—'}</span><strong>${next.name}</strong><small>${next.help}${earnedClue}</small></div>${opening}${earnedOutcome?`<p class="combat-clue-outcome" role="status">${esc(earnedOutcome)}</p>`:''}</section><section class="combat-decision"><div class="combat-fast-choice">${button('auto-fight',e.elite?'⚔ 主との戦闘を一気に決着':'⚔ この戦闘を一気に決着','結果を確認して探索に戻る · 負傷・敗北の可能性あり',{class:'primary'})}</div><details class="combat-manual" ${e.elite?'open':''}><summary>自分で戦う · 4つの行動から選ぶ</summary><div class="choice-grid combat-choice-grid" data-opening="${x.stagger}">${button('strike',`${strikeLabel} <span class="cost">${strike}</span>`,strikeHelp)}${button('heavy',`${x.stagger ? '崩し強撃' : '強撃'} <span class="cost">${strong}</span>`,strongHelp,{disabled:x.stamina < profile.heavyCost})}${button('guard','防御',guardHelp)}${button('dodge','回避',dodgeHelp,{disabled:x.stamina < profile.dodgeCost})}</div></details></section><details class="combat-support"><summary><span class="combat-support-closed">薬草・撤退・戦闘記録 · 背嚢の鉄片 ${x.scrap}</span><span class="combat-support-open">← 戦闘に戻る</span></summary><div class="combat-foot">${button('heal',`薬草 ${x.potions} · 体力 +12`,'敵も行動する',{class:'choice',disabled:x.potions === 0 || x.hp === E.maxHp(state)})}${button('flee',`撤退 · 体力 −${Math.max(2,next.damage)}`,x.hp <= Math.max(2,next.damage) ? '生還できない' : '残れば戦利品を持ち帰れる',{class:'choice',disabled:x.hp <= Math.max(2,next.damage)})}</div>${combatNote}<p class="small combat-bagline">背嚢：鉄片 ${x.scrap}${materialList(x.materials) ? ' / '+materialList(x.materials) : ''} · 生還で確定${x.focus ? ` / 追撃 +${x.focus}` : ''}</p></details>`;
  }
  function landmarkOf(id) {
    return window.CrownlessTravelFootprints?.LANDMARKS?.find(place=>place.id===id) || null;
  }
  function pathPanel(x) {
    const event = [1,3].includes(x.room), clear = x.stage === 'cleared';
    const siege = landmarkOf(x.landmarkId);
    const captured = Boolean(siege && x.seals.includes(x.place));
    const roadside = event && E.isRoadsideEvent(state, x);
    const title = clear ? (captured ? `⚑ ${siege.name}を制圧した！` : x.place === 'crypt' ? '灰の冠は、あなたの手に。' : '土地の主を越えた。') : roadside ? '朽ちた荷車が、道を塞ぐ。' : event ? (x.room === 1 ? '消えかけの灯り。' : '茨の奥に、銀の光。') : x.room === 4 ? 'この先に、主がいる。' : x.room === 0 ? '最初の足跡をたどる。' : '奥から、息づかい。';
    const detail = clear ? (captured ? '土地の主を倒した。ここで戦利品を持って帰れば、この名所にあなたの支配旗が立つ。さらに深層へ進んで倒れると、旗を確定できない。' : '手に入れたものを、焚き火へ。まだ余力があるなら、より危険な深層へ進むこともできる。') : roadside ? '荷台には乾いた薬草が残る。傍らの古い道標には、血を捧げた旅人の傷跡が刻まれている。' : event ? '息を整えるか、傷を引き受けて遺品を拾うか。引き返す道も、まだ残っている。' : x.room === 4 ? `この土地の主が奥を守っている。深層では、より多くの希少素材を持ち帰れる。` : '静かな道をたどるか、宝の気配を追うか。深く踏み込むほど、敵の読み方も変わる。';
    const summary = clear ? (captured ? `⚑ ${siege.name}の主を撃破！ 次は「旗を立てて帰還」で支配を確定しよう。` : '戦利品を確定して帰るか、さらに深層へ踏み込むか。') : roadside ? '鉄片を薬草へ替えるか、体力を代価に次の一撃を研ぎ澄ますか。' : event ? '休息するか、傷を負って遺品を拾うか。' : x.room === 4 ? '土地の主へ挑む。生還できる余力を残そう。' : '静かな道をたどるか、宝の気配を追うか。';
    const bellSignal = x.room === 0 && x.focus === 3 && x.log.some(line => line.startsWith('修復された鐘が鳴る'))
      ? '<p class="notice bell-signal-notice" role="status">🔔 修復された鐘が鳴る。ユノの合図で次の一撃に集中 +3。</p>' : '';
    const foundDesign = x.foundDesign ? '<p class="notice" role="status">✦ 「返し棘の盾」の設計図を背嚢に入れた。ここで生還すれば鍛冶師に製法が伝わる。敗北すると失う。</p>' : '';
    const cue = x.depth >= 2 && !event && !clear ? `<p class="notice">${E.lootCue(x.place,x.depth)} 素材は生還するまで確定しない。</p>` : '';
    const decisions = clear ? `${button('return',captured ? '⚑ 旗を立てて帰還する' : '戦利品を持って帰る','',{class:'primary'})}${x.depth < 3 ? `<p class="notice">${E.lootCue(x.place,x.depth+1)}</p>${button('deeper',`深層 ${x.depth+1} へ踏み込む`,`敵の行動も変化 / 追加素材の可能性 / 鉄片 ×${x.depth+1}`)}` : '<p class="small">最深部へ到達した。火のもとへ帰ろう。</p>'}` : roadside ? `${button('trade','荷車の薬草を拾う','鉄片 −3 / 薬草 +1',{disabled:x.scrap < 3 || x.potions >= 2})}${button('pray','道標へ血を捧げる','体力 −3 / 次の一撃 +3',{disabled:x.hp <= 3})}` : event ? `${button('rest','火のそばで休む','体力 +6 / 遺品は残す')}${button('search',`茨の遺品を拾う`,`体力 −4 / 鉄片 +${5*x.depth}`,{disabled:x.hp <= 4})}` : `${button('careful',x.room === 4 ? '主に挑む' : '静かに足跡をたどる','通常の敵 / 体力を温存したい')}${button('risky','宝の気配を追う',x.depth >= 2 ? '敵の体力 +3 / 鉄片 +3 / 素材を確保' : '敵の体力 +3 / 鉄片 +3')}`;
    const retreat = !clear ? button('return','ここで生還する','',{class:'secondary'}) : '';
    const heal = !clear ? `<div class="combat-foot">${button('heal',`薬草を使う（残り ${x.potions}）· 体力 +12`,'',{class:'text-button',disabled:x.potions === 0 || x.hp === E.maxHp(state)})}<span class="small">安全に使える</span></div>` : '';
    return `<div class="path-decision">${siege ? `<div class="landmark-siege-progress" role="status">${captured ? '⚑ 制圧完了・帰還で支配確定' : `⚔ ランドマーク攻略中：${esc(siege.name)}`}</div>` : ''}
      <div class="path-scroll">
        <div class="path-mobile-status">${vitals(x)}<div class="path-risk"><span>背嚢</span><strong>鉄片 ${x.scrap}</strong><small>${materialList(x.materials) ? `${materialList(x.materials)} · 生還で確定` : '素材は生還で確定'}</small></div></div>
        <div class="path-copy"><p class="kicker">${clear ? 'A WAY HOME' : 'ONE MORE ROOM?'}</p><h2>${title}</h2><p class="path-summary">${summary}</p>${bellSignal}${foundDesign}<div class="path-desktop-details"><p class="intro">${detail}</p>${ledger(x)}${cue}${logs(x)}</div></div>
      </div>
      <div class="path-actions"><div class="button-stack">${decisions}</div>${!clear ? `<div class="path-secondary-row">${retreat}${heal}</div>` : ''}</div>
    </div>`;
  }
  function expedition() {
    const x = state.expedition, p = E.place(x.place), isFight = x.stage === 'fight';
    const localDistrict = N.get(state.neighborhood,state.neighborhood.active);
    const siege=landmarkOf(x.landmarkId);
    const enemyArt = x.enemy ? (E.ENEMIES[x.enemy.kind].art || x.enemy.kind) : null;
    const fieldActive=x.place==='wood'&&x.depth===1&&x.room===0&&x.stage==='path'&&Boolean(x.field)&&Boolean(window.CrownlessField);
    const towerActive=x.place==='tower'&&x.depth===1&&x.room===0&&x.stage==='path'&&Boolean(x.tower)&&Boolean(window.CrownlessTowerField);
    const fenActive=x.place==='fen'&&x.depth===1&&x.room===0&&x.stage==='path'&&Boolean(x.fen)&&Boolean(window.CrownlessFenField);
    const worldActive=fieldActive||towerActive||fenActive;
    return `<div class="game-layout expedition-layout ${isFight ? 'battle-layout' : ''} ${worldActive?'field-layout':''}" data-combat-result="${x.log.some(line => line.startsWith('崩し追撃！')) ? 'follow-up' : ''}" data-combat-turn="${x.depth}:${x.room}:${x.enemy?.turn ?? 'path'}"><section class="visual-column">${fieldActive?forestField(x,siege ? siege.name : localDistrict ? N.title(localDistrict) : p.name):towerActive?towerField(x,siege ? siege.name : localDistrict ? N.title(localDistrict) : p.name):fenActive?fenField(x,siege ? siege.name : localDistrict ? N.title(localDistrict) : p.name):scene(x.place,siege ? siege.name : localDistrict ? N.title(localDistrict) : p.name,`DEPTH ${String(x.depth).padStart(2,'0')} · ${x.stage === 'cleared' ? '踏破' : `${x.room+1} / 5`}`,enemyArt,`${E.GEAR[state.equipped].name}`,isFight ? null : x)}${worldActive?'':route(x)+vitals(x)}<div class="journey-note"><b>${String(x.depth).padStart(2,'0')}</b><span>深層 ${x.depth} · 戦利品を失っても、持ち込んだ装備は残る。<br>深層ほど敵は強く、より多くの希少素材を持ち帰れる。</span></div></section><section class="panel ${isFight ? 'combat-panel' : 'path-panel'} ${worldActive ? 'field-panel' : ''}">${isFight ? fight(x) : fieldActive ? fieldDecision(x) : towerActive ? towerDecision(x) : fenActive ? fenDecision(x) : pathPanel(x)}</section></div>`;
  }
  function ending() {
    return `<div class="game-layout report-layout"><section class="visual-column">${scene('camp','灰の冠は、火のそばに。','THE CROWN CAME HOME',null,'旅の到達点')}</section><section class="panel report-panel"><div class="report-scroll"><p class="kicker">EPILOGUE · 名もなき旅人</p><h1>冠を持ち帰った。<br>それでも、旅は続く。</h1><p class="intro">霧の王墓から持ち帰った灰の冠を、あなたは焚き火のそばへ置いた。名は刻まれない。けれど、歩いた土地と、生きて帰った夜だけは残る。</p><div class="result-number">${state.victories} <small>回の生還 / 遠征 ${state.runs} 回</small></div><p class="notice">灰の王冠 · 最大体力 +6。ここから先も、まだ見ぬ素材と職人の仕事が残っている。</p><p class="small rule-line">これは終わりではなく、最初の物語の区切り。地図へ戻れば、踏破した土地にも再び遠征できる。</p></div><div class="report-actions">${button('ending-continue','旅の地図へ戻る','',{class:'primary'})}</div></section></div>`;
  }
  function report() {
    const r = state.report;
    const duplicates = Array.isArray(r.duplicates) ? r.duplicates : [];
    const unresolved = duplicates.filter(d => !d.decision).length;
    const keptDuplicate = duplicates.some(d => d.decision === 'keep');
    const hasNewBattleGear = r.newGear.some(g => g !== 'crown');
    const canPowerUp = !r.died && canReinforceEquipped();
    const recovery = r.died && window.CrownlessRescueCache?.cacheFromReport
      ? window.CrownlessRescueCache.cacheFromReport(r, r.place)
      : null;
    const recoveryParts = recovery
      ? [recovery.gear ? `${E.GEAR[recovery.gear]?.name}（${E.qualityLabel(recovery.quality ?? 0)}）` : '', recovery.scrap ? `鉄片 ${recovery.scrap}` : ''].filter(Boolean)
      : [];
    const grudgeEnemy = r.died && r.defeatedBy ? E.ENEMIES?.[r.defeatedBy] : null;
    const grudgeHook = grudgeEnemy ? ` 奴の間合いは見切った。次に${grudgeEnemy.name}と戦えば、最初の一撃に執念を乗せられる。` : '';
    const defeatIntro = recovery
      ? `背嚢は落としたが、${E.place(r.place).name}の敗走跡に${recoveryParts.join('と')}が残っている。次に同じ土地へ出れば回収できる。${grudgeHook}`
      : `背嚢の中身は霧の中へ。手元の鉄片と装備は無事だ。次は早めに帰るか、別の装備で挑もう。${grudgeHook}`;
    const lootRows = r.gear.map((g,i) => {
      const q = r.gearQuality?.[i] ?? 0;
      return `<div class='reward'><span class='reward-icon'>♢</span><div><strong>${r.died ? (recovery?.gear === g ? '敗走跡に残った：' : '失った：') : ''}${E.GEAR[g].name} ${g === 'crown' ? '' : `· ${E.qualityLabel(q)}`}</strong><small>${r.died ? (recovery?.gear === g ? '次に同じ土地へ出れば背嚢へ戻る。生還で確定。' : 'もう一度、深層で探そう。') : E.gearText(state,g,q)}</small></div></div>`;
    }).join('');
    const duplicateRows = !r.died && duplicates.length ? `<div class='rule-line'><div class='section-heading'><h3 style='margin:0'>同名武器を比べる</h3><span class='small'>${unresolved ? `残り ${unresolved}` : '整理済み'}</span></div>${duplicates.map((d,i) => {
      const currentQ = E.weaponQuality(state,d.id), currentAttack = E.weaponAttack(state,d.id), foundAttack = E.weaponAttack(state,d.id,d.quality);
      const delta = foundAttack - currentAttack;
      const compare = delta > 0 ? `新しい一本は攻撃 +${delta}` : delta < 0 ? `今の一本より攻撃 ${delta}` : '攻撃は同じ';
      const done = d.decision === 'keep' ? `<p class='notice'>この一本に入れ替えた。現在 ${E.qualityLabel(E.weaponQuality(state,d.id))}。</p>` : d.decision === 'dismantle' ? `<p class='notice'>鉄片 ${E.DISMANTLE_SCRAP} に分解した。</p>` : '';
      const actions = d.decision ? done : `<div class='choice-grid'>${button('loot-keep','この一本に入れ替える',`${E.qualityLabel(d.quality)} / 攻撃 ${foundAttack}`,{value:String(i)})}${button('loot-dismantle',`鉄片 ${E.DISMANTLE_SCRAP} に分解`,`今の一本 ${E.qualityLabel(currentQ)} / 攻撃 ${currentAttack}`,{value:String(i)})}</div>`;
      return `<div class='reward loot-compare'><span class='reward-icon'>↔</span><div><strong>${E.GEAR[d.id].name} · ${E.qualityLabel(d.quality)}</strong><small>今の一本 ${E.qualityLabel(currentQ)} / 攻撃 ${currentAttack} → 発見品 攻撃 ${foundAttack}。${compare}。</small>${actions}</div></div>`;
    }).join('')}</div>` : '';
    const homeOpportunity = state.neighborhood.result && !r.died && (state.neighborhood.result.claimed || Object.keys(N.BUILDINGS).some(id => N.canBuild(state.neighborhood,id)));
    const scoutReady = !r.died && !state.ownedTools?.includes(E.SCOUT_LANTERN.id) &&
      state.scrap>=E.SCOUT_LANTERN.scrap &&
      (state.materials?.[E.SCOUT_LANTERN.material]||0)>=E.SCOUT_LANTERN.count;
    const readyToCraft = !r.died && (scoutReady || Object.keys(E.RECIPES).some(id => canCraft(state,id)));
    const commissionFinished = !r.died && state.commission.lastResult === r.place;
    const blueprintReward = r.newDesign === 'shield_thorn' && !r.died ? '<div class="home-return" role="status"><strong>✦ 新しい製作レシピを解放：返し棘の盾</strong><p>「鳴らない鐘の刻」の亡兵から盾の製法を持ち帰った。鍛冶師に交代すれば製作可能。さらにこの場所の鐘が戻り、再訪すると鐘守の弟子・ユノに会える。</p><small>必要：鐘鉄 2個＋森の狼牙 1個＋鉄片 6個。防御の軽減は薄いが、反撃が強い。</small></div>'
      : r.newDesign === 'fang_moon' && !r.died ? '<div class="home-return" role="status"><strong>✦ 新しい製作レシピを解放：月影の短剣</strong><p>《獣道読み》で隠し包みを見つけ、製法を持ち帰った。鍛冶師に交代すれば製作できる。</p><small>必要：狼牙 3個＋鉄片 6個。回避時の気力消費を抑える短剣。</small></div>'
      : r.newDesign === 'bow_hunter' && !r.died ? '<div class="home-return" role="status"><strong>✦ 新しい製作レシピを解放：灰羽の長弓</strong><p>森で覚えた《獣道読み》が湿原の隠し道を開いた。生還して製法を鍛冶師に渡した。</p><small>必要：霧葦 3個＋狼牙 1個＋鉄片 6個。敵が隙を見せた時に攻撃 +3。</small></div>' : '';
    const learnedSkill = r.newSkill === 'trailReading' && !r.died;
    const skillReward = learnedSkill ? `<section class="skill-unlock-spotlight" role="status" aria-label="新しい探索技能を習得">
      <span class="skill-unlock-mark" aria-hidden="true">⌁</span>
      <p class="kicker">SKILL UNLOCKED · 新しい探索技能</p>
      <h2>《獣道読み》を習得！</h2>
      <p>森の獣の足跡を読んだ経験が、生還によって身についた。</p>
      <p class="skill-unlock-effect"><strong>新しくできること</strong> 以前歩いた森の小道や、湿原の水辺に隠された道を見抜ける。</p>
    </section>` : '';
    const resultDistrict = state.neighborhood.result && N.get(state.neighborhood,state.neighborhood.result.id);
    const placedTrace = commissionFinished && N.trace(resultDistrict);
    const commissionFeedback = commissionFinished ? '<p class="notice">架空のNPCからの報告：'+E.COMMISSIONS[r.place].outcome+' 鉄片 +'+E.COMMISSIONS[r.place].reward+'。次の同地域遠征で薬草 +1。'+(placedTrace ? ' 【'+N.title(resultDistrict)+'】に「'+placedTrace.name+'」が残った。再訪すると採集が変わる。' : '')+'</p>' : '';
    const capturedSite = r.landmarkId && state.claimedLandmarks?.includes(r.landmarkId)
      ? window.CrownlessTravelFootprints?.LANDMARKS?.find(p => p.id === r.landmarkId) : null;
    const landmarkOutcome = capturedSite && !r.died && r.cleared.includes(r.place)
      ? '<div class="home-return"><strong>⚑ '+esc(capturedSite.name)+'を支配！</strong><p>あなたの旗が旅の地図に刻まれた。</p><small>この名所からの次の遠征で薬草 +1（最大3個）。再訪しても支配は残る。</small></div>'
      : r.landmarkId
        ? '<p class="notice">この名所の支配には土地の主の撃破と無事な帰還が必要。今はまだ未支配。</p>' : '';
    const visitorId = state.neighborhood.result?.visitorId;
    const visitorDistrict = visitorId ? N.get(state.neighborhood,visitorId) : null;
    const visitorNews = visitorDistrict && N.traveler(visitorDistrict)
      ? '<p class="notice">✦ 別の旅人の痕跡：'+N.TRAVELER.name+'（架空NPC）が【'+esc(N.title(visitorDistrict))+'】に補給袋を残した。そこから次の遠征へ出ると薬草 +1。</p>'
      : '';
    const craftNow = !r.died && unresolved === 0 && readyToCraft;
    const nextLabel = learnedSkill ? '人物画面で新しい技能を確認' : commissionFinished ? '鍛冶師に報告を伝える' : readyToCraft ? '職人に素材を渡す' : unresolved ? `同名武器をあと ${unresolved} 本整理する` : keptDuplicate ? '入れ替えた装備を確認する' : homeOpportunity ? '拠点を育てる' : hasNewBattleGear ? '持ち帰った装備を比べる' : canPowerUp ? '補強へ進む' : '焚き火で次の準備をする';
    // Short editorial return loop: guide an actual action without promising
    // a craft when ingredients/blueprints are still missing.
    const returnLoop = r.died
      ? '<section class="editorial-return-loop editorial-return-loop--lost" aria-label="敗走後の次の行動"><div class="editorial-return-steps"><span class="is-warning">01 敗走</span><span>02 準備</span><span>03 再遠征</span></div><p>持ち帰れなかった素材は製作に使えません。装備を見直して、次は早めの生還も選べます。</p></section>'
      : `<section class="editorial-return-loop" aria-label="生還から次の遠征まで">
          <div class="editorial-return-steps"><span class="is-complete">01 生還 ✓</span><span class="${readyToCraft ? 'is-ready' : ''}">02 ${readyToCraft ? '製作可能' : '製作準備'}</span><span>03 次の遠征</span></div>
          <p>${readyToCraft ? (scoutReady ? '森で持ち帰った素材で「斥候の灯」を製作できる。鍛冶師に交代し、次の遠征で霧の手掛かりを調べよう。' : '共同倉庫の素材で製作できる武具があります。装備画面で鍛冶師に交代しましょう。') : (materialList(r.materials) || r.scrap > 0) ? '持ち帰った素材を共同倉庫に確保しました。製作に足りない素材を確認しましょう。' : '次の探索で素材を集め、無事に持ち帰ることが製作につながります。'}</p>
        </section>`;
    return `<div class="game-layout report-layout${learnedSkill?' skill-unlock-report':''}"><section class="visual-column">${scene('camp',r.died ? '火は、まだ消えていない。' : learnedSkill ? '世界が、少し違って見える。' : 'おかえり、旅人。',r.died ? 'THE ROAD IS NOT OVER' : learnedSkill ? 'A NEW WAY TO SEE' : 'YOU MADE IT HOME')}</section><section class="panel report-panel"><div class="report-scroll">${skillReward}<p class='kicker'>${r.died ? 'EXPEDITION LOST' : 'SAFE RETURN'} / ${E.place(r.place).name}</p><h1>${r.died ? '命だけを、持ち帰った。' : learnedSkill ? '新たな技を手にした。' : duplicates.length ? '持ち帰った一本を、比べる。' : r.newGear.length ? '新しい一本を、火へ。' : '欲張らずに、帰る強さ。'}</h1><p class='intro'>${r.died ? defeatIntro : learnedSkill ? '足跡から学んだ知識が、次の冒険への可能性を広げた。' : '背嚢の素材を確保した。鍛冶師に渡せば、次の遠征で使う装備を製作できる。'}</p>${returnLoop}<div class='result-number'>${r.died ? '' : '+'}${r.scrap} <small>${r.died ? '鉄片を落とした' : '鉄片を確保'}</small></div>${materialList(r.materials) ? `<p class='notice'>${r.died ? '失った素材' : '持ち帰った素材'}：${materialList(r.materials)}。鍛冶師の仕事に使える。</p>` : ''}${blueprintReward}${commissionFeedback}${visitorNews}${landmarkOutcome}${state.neighborhood.result ? `<div class="home-return"><strong>${state.neighborhood.result.claimed ? '⚑ '+N.title(N.get(state.neighborhood,state.neighborhood.result.id))+'を開拓！' : state.neighborhood.result.died ? '土地と拠点は残っている。' : '拠点へ建材を持ち帰った。'}</strong><p>木材 +${state.neighborhood.result.wood} · 石材 +${state.neighborhood.result.stone}</p><small>${state.neighborhood.result.claimed ? 'この土地に、あなたの旗が立つ。' : '持ち帰った建材で、拠点に建物を増やせる。'}</small></div>` : ''}${lootRows}${duplicateRows}${recovery?.scrap ? `<div class='reward'><span class='reward-icon'>↺</span><div><strong>敗走跡：鉄片 ${recovery.scrap}</strong><small>次に同じ土地へ出れば背嚢へ戻る。生還するまで未確定。</small></div></div>` : ''}${!r.died && state.owned.includes('crown') ? `<p class='notice'>灰冠の廟を越えた。名もなき旅人の、最初の物語が残った。</p>` : ''}<p class='small rule-line'>${r.died ? (recovery ? '敗走は全損ではない。取り戻しに行くか、別の土地へ向かうかを選べる。' : '遠征の失敗で、恒久的な進行は失われません。') : state.cleared.length >= 2 && !state.owned.includes('crown') ? '二つの土地を越えた。次は「灰冠の廟」の主に挑める。' : '別の土地では異なる素材が見つかる。鍛冶師なら武具に変えられる。'}</p></div><div class="report-actions">${craftNow ? button('report-forge','⚒ 今すぐ鍛冶師に渡す','素材が揃った · 製作画面へ直行',{class:'primary'}) : ''}${button('continue',r.died && recovery ? '敗走跡を回収する準備へ' : nextLabel,'',{class:craftNow?'secondary':'primary',disabled:unresolved > 0})}</div></section></div>`;
  }
  function render() {
    const help = document.querySelector('#help'), helpToggle = document.querySelector('#help-toggle');
    if (help && !help.hidden) { help.hidden = true; helpToggle?.setAttribute('aria-expanded', 'false'); }
    if (conflict) { root.innerHTML = '<div class="help"><h2>別のタブで旅が進んでいます。</h2><p>最新のセーブを読み直してください。</p><button class="primary" data-action="reload">再読み込み</button></div>'; return; }
    root.innerHTML = !state.mode ? onboard() : state.expedition ? expedition() : endingOpen ? ending() : state.report ? report() : camp();
    if (invalidSave) {
      // A bad save is not playable progression: otherwise every action looks
      // successful but none persists. Keep the original bytes untouched until
      // the player explicitly elects to restart this ONE mode.
      root.innerHTML = '<section class="save-recovery-panel" role="alert"><h2>セーブを読み込めません</h2>'
        + '<p>このモードは現在、冒険を進めても保存されません。古いゲーム記録を破棄すると、新しい冒険を保存できます。'
        + '発見済みランドマークの足跡は残ります。</p>'
        + button('restart-invalid-save','このモードを最初からやり直す','',{class:'primary'})
        + '</section>';
      return;
    }
    // Paint only when the new forest is active; retain accessible tile controls.
    // No engine mutation: the terrain renderer reads already validated DOM state.
    window.CrownlessForestWorld?.mount?.(root);
    window.CrownlessTowerWorld?.mount?.(root);
    window.CrownlessFenWorld?.mount?.(root);
    const codexPanel = root.querySelector?.('.codex-panel');
    if (codexPanel) window.CrownlessCodexUI?.renderCodex?.(codexPanel);
    const chroniclePanel = root.querySelector?.('.chronicle-panel');
    if (chroniclePanel) window.CrownlessTravelChronicleUI?.renderChronicle?.(chroniclePanel);
    const mapWindow = root.querySelector?.('.neighborhood-field'), marker = root.querySelector?.('.district-pin.selected');
    if (mapWindow && marker) {
      mapWindow.scrollLeft = marker.offsetLeft-mapWindow.clientWidth/2;
      mapWindow.scrollTop = marker.offsetTop-mapWindow.clientHeight/2;
    }
  }
  function locationResult(coords) {
    const result = E.observe(session,coords);
    // A real visit is valuable even on the first fix, at home, or far from
    // the old neighborhood-only exploration origin. Keep its save separate.
    const footprint = state.mode === 'walk' ? window.CrownlessTravelChronicleUI?.recordFootprint?.(coords,'walk') : null;
    const messages = { anchored:'ここを散策の起点にしました。少し場所を変えてから、また安全に立ち止まって発見してください。', nearby:'まだ同じ土地の中です。距離を稼ぐ必要はありません。別の安全な場所へ移動した日に、また試せます。', inaccurate:'位置の精度が足りませんでした。屋外の開けた場所で再度試すか、散策体験モードで続けられます。', boundary:'土地の境目で、位置の誤差が残っています。無理に移動せず、別の安全な場所に立ち寄った時にまた確認できます。', faraway:'今の拠点から離れた地域です。この版では拠点周辺の開拓を体験できます。', moving:'移動中のようです。安全な場所で立ち止まってから再度試してください。' };
    if (result.status === 'anchored') { session.anchor = coarseAnchor(session.anchor); saveWalkAnchor(); }
    if (result.status === 'discovered') {
      const known = Boolean(N.get(state.neighborhood,result.district.id));
      state = E.discoverDistrict(state,result.district); selected = result.place;
      const poi=N.pointOfInterest(result.district); notice = known ? `${N.title(result.district)}に戻った。${poi.name}も地図に残っています。` : state.neighborhood.selected === result.district.id ? `${N.title(result.district)}を発見。「${poi.name}」を発見！ ${poi.family==='shop'?'新しい素材の交易ができる。':'強敵の手掛かりから、追加素材を狙える。'}` : 'この近所の地図はいっぱいです。発見済みの土地で開拓を続けられます。';
      if (!known && N.traveler(N.get(state.neighborhood,result.district.id))) notice += ' 架空NPC・旅の薬師イオが、この土地に補給袋を残している。';
      save();
    } else notice = messages[result.status];
    if (footprint?.status === 'first' || footprint?.status === 'revisited') {
      const first=footprint.status === 'first';
      state = E.discover(state,footprint.place.biome);
      save();
      notice = first ? `✦ ${footprint.place.realName}付近で「${footprint.place.name}」を発見！ ${footprint.place.seal}を獲得。`
        : `👣 「${footprint.place.name}」を再訪！ 足跡が一つ増えた。`;
      window.CrownlessTravelChronicleUI?.showFootprints?.(notice);
      tab='chronicle';
    } else if (footprint?.status === 'same-day') {
      notice = 'この名所は本日発見済み。';
      window.CrownlessTravelChronicleUI?.showFootprints?.(notice);
      tab='chronicle';
    } else if (footprint?.status === 'no-landmark') {
      notice='この周辺には、まだ登録済みの名所がない。別の場所で新しい冒険を見つけよう。';
    } else if (footprint?.status === 'save-failed' || footprint?.status === 'conflict') {
      notice += ' 発見の印章を保存できませんでした。';
    } else if (footprint?.status === 'moving' || footprint?.status === 'inaccurate') {
      notice = messages[footprint.status];
    }
    busy = false; render();
  }
  root.addEventListener('click', event => {
    const target = event.target.closest('button[data-action]');
    if (!target || target.disabled) return;
    const { action, value } = target.dataset;
    if (action === 'reload') { location.reload(); return; }
    if (invalidSave && action !== 'restart-invalid-save') return;
    if (action === 'restart-invalid-save') {
      if (!invalidSave || !currentKey) return;
      if (!window.confirm('このモードの古いゲーム記録と装備を破棄して、新しい冒険を始めますか？ 発見済みランドマークの足跡は残ります。')) return;
      try {
        // Only remove this mode's broken game state. Walk/demo records and
        // landmark discovery logs are independent, and are not overwritten.
        const mode=state.mode;
        localStorage.removeItem(currentKey);
        loadMode(mode);
        save();
      } catch {
        warning('初期化できませんでした。ブラウザの保存設定を確認してください。');
      }
      return;
    }
    if (conflict) return;
    if (action === 'settings') {
      const help = document.querySelector('#help');
      help.hidden = false;
      document.querySelector('#help-toggle').setAttribute('aria-expanded','true');
      return;
    }
    const before = state;
    if (action === 'mode') { loadMode(value); save(); return; }
    if (action === 'switch-mode') { loadMode(state.mode === 'demo' ? 'walk' : 'demo'); save(); return; }
    if (action === 'district') { state = E.selectDistrict(state,value); selected = N.get(state.neighborhood).biome; tab = 'explore'; nearbyView = 'map'; nearbyPage=null; notice = ''; }
    else if (action === 'action-forest-lab') {
      // Only a selected, already-discovered woodland in the current mode can
      // launch the optional lab. No coordinate, route, inventory or save is sent.
      const d = N.get(state.neighborhood);
      const discoveredWood = state.mode && d?.biome === 'wood' &&
        state.neighborhood?.districts?.some(site => site.id === d.id);
      if (discoveredWood && !state.expedition && !state.report &&
          state.activeCharacter === 0 && !conflict && !saveBlocked) {
        window.location.assign('gemini-feel-lab.html?from=discovered-wood');
        return;
      }
      notice = '発見済みの森を選び、旅人で拠点にいるときだけ試せます。';
    }
    else if (action === 'nearby-view') { nearbyView = ['detail','scout'].includes(value) ? value : 'map'; notice = ''; }
    else if (action === 'nearby-page') { nearbyPage=Math.max(0,Number(value)||0); nearbyView='map'; }
    else if (action === 'poi') { const d=N.get(state.neighborhood), poi=N.pointOfInterest(d);
      if (value==='trade-material') {
        state=E.tradeLocalMaterial(state);
        const item=E.REGIONAL_MATERIAL[d.biome];
        notice=state!==before ? `${poi.name}で${E.MATERIALS[item].name}を購入。鉄片 −${E.LOCAL_MATERIAL_COST}、共同倉庫へ +1。鍛冶師の製作に使える。` : '交易できない。鉄片と持ち物を確認しよう。';
      } else if (value==='clue') {
        state=E.startWithLocalClue(state);
        if (state!==before) { selected=d.biome; lastReturnedPlace=null; prioritizeReinforcement=false; locationRequest++; busy=false; notice=''; }
        else notice='この手掛かりを追うには冒険者を選び、遠征できる状態にしよう。';
      } else if (value==='gear') { tab='gear'; notice=`${poi.name}で旅支度を見直す。`; } else if (value==='depart' || value==='herb') { const next=value==='herb' ? E.startWithLocalHerb(state) : E.start(state,d.biome); if (next!==state) { selected=d.biome; lastReturnedPlace=null; prioritizeReinforcement=false; locationRequest++; busy=false; state=next; } } }
    else if (action === 'bell-depart') {
      state=E.startWithBellSignal(state);
      if (state!==before) { selected='tower'; lastReturnedPlace=null; prioritizeReinforcement=false; locationRequest++; busy=false; notice=''; }
      else notice='鐘守の弟子に会うには、鐘が戻った元の塔を選び、冒険者で出発しよう。';
    }
    else if (action === 'home-build') { state = E.buildHome(state,value); if (state !== before) notice = N.BUILDINGS[value].story; }
    else if (action === 'home-name') { state = E.renameHome(state,document.querySelector('#home-name').value); }
    else if (action === 'select') { selected = value; tab = 'explore'; notice = ''; lastReturnedPlace = null; prioritizeReinforcement = false; }
    else if (action === 'tab') { tab = value; if (tab === 'status') statusCharacter = state.activeCharacter; nearbyView = 'map'; nearbyPage=null; notice = ''; }
    else if (action === 'status-view') { const i = Number(value); if (Number.isInteger(i) && i >= 0 && i < state.characters.length) statusCharacter = i; }
    else if (action === 'landmark-map') {
      tab='chronicle'; notice='';
      window.CrownlessTravelChronicleUI?.showFootprints?.();
    }
    else if (action === 'landmark-siege') {
      const F=window.CrownlessTravelFootprints;
      const site=F?.discovered(window.CrownlessTravelChronicleUI?.getFootprints?.(state.mode))?.find(p=>p.id===value);
      if (!site) {
        notice='この地点はまだ発見されていない。現地で発見してから攻略しよう。';
        window.CrownlessTravelChronicleUI?.showFootprints?.(notice);
      } else if (state.activeCharacter !== 0 || state.expedition || state.report) {
        notice='遠征には冒険者が必要。報告を終えてから、装備画面で旅人に切り替えよう。';
        window.CrownlessTravelChronicleUI?.showFootprints?.(notice);
      } else {
        state=E.startLandmark(E.discover(state,site.biome),site.biome,site.id);
        if (state.expedition) {
          locationRequest++; busy=false; selected=site.biome;
          notice=''; lastReturnedPlace=null; prioritizeReinforcement=false;
        }
      }
    }
    else if (action === 'travel-demo') {
      const points={home:{latitude:35.658656,longitude:139.745364,accuracy:8,speed:0},skytree:{latitude:35.7101,longitude:139.8107,accuracy:8,speed:0},far:{latitude:34.68734,longitude:135.526,accuracy:8,speed:0}};
      const demoDate=new Date(); if (value==='return') demoDate.setDate(demoDate.getDate()+1);
      const day=window.CrownlessTravelFootprints?.dayString?.(demoDate);
      const visit=window.CrownlessTravelChronicleUI?.recordFootprint?.(points[value==='far'?'far':value==='skytree'?'skytree':'home'],'demo',day);
      if (visit?.status === 'first' || visit?.status === 'revisited') {
        state=E.discover(state,visit.place.biome);
        save();
      }
      notice=visit?.status==='first' ? `✦ ${visit.place.realName}付近で「${visit.place.name}」を発見！`
        : visit?.status==='revisited' ? `👣 「${visit.place.name}」を再訪！`
        : visit?.status==='same-day' ? 'この名所の足跡はすでに記録済み。'
        : 'この地点は発見できませんでした。';
      window.CrownlessTravelChronicleUI?.showFootprints?.(notice);
      tab='chronicle';
    }
    else if (action === 'scout') {
      const demoSession = E.locationSession(); E.observe(demoSession,{latitude:0,longitude:0,accuracy:5}); session = demoSession;
      const current = N.get(state.neighborhood);
      const cells = {tower:[0,Math.max(1,current.y+1)],fen:[Math.max(1,current.x+1),0],crypt:[0,Math.min(-1,current.y-1)],wood:[Math.min(-1,current.x-1),0]};
      const [dx,dy] = cells[value];
      const offsets = { [value]:[dy*N.CELL_METERS/111320,dx*N.CELL_METERS/111320] };
      nearbyView='map'; nearbyPage=null; locationResult({latitude:offsets[value][0],longitude:offsets[value][1],accuracy:5,speed:0}); return;
    } else if (action === 'gps') {
      if (!navigator.geolocation || !window.isSecureContext) { notice = 'この環境では位置情報を使えません。HTTPS または localhost で開くか、散策体験モードで遊べます。'; render(); return; }
      busy = true; const request = ++locationRequest; render();
      navigator.geolocation.getCurrentPosition(position => {
        if (request === locationRequest && state.mode === 'walk' && !state.expedition && !conflict) { nearbyView='map'; nearbyPage=null; locationResult(position.coords); }
      }, error => {
        if (request !== locationRequest || state.mode !== 'walk' || state.expedition || conflict) return;
        busy = false; notice = error.code === 1 ? '位置情報は許可されませんでした。設定を変えずに、散策体験モードでも遊べます。' : '現在地を取得できませんでした。後ほど試すか、散策体験モードで続けられます。'; render();
      }, { enableHighAccuracy:true, maximumAge:0, timeout:12000 }); return;
    } else if (action === 'depart') { selected = value; lastReturnedPlace = null; prioritizeReinforcement = false; locationRequest++; busy = false; state = E.start(state,value); }
    else if (action === 'depart-as-adventurer') {
      // Leave ordinary departures unchanged. Smithing leaves the smith active,
      // so route this explicit one-tap CTA through the real role transition.
      const ready = E.switchCharacter(state,0);
      const next = E.start(ready,value);
      if (next.expedition) {
        state = next; selected = value; lastReturnedPlace = null;
        prioritizeReinforcement = false; locationRequest++; busy = false; notice = '';
      } else {
        notice = '遠征できません。冒険者の状態と、土地の解放条件を確認しよう。';
      }
    }
    else if (action === 'field-step') { state=E.act(state,'field-step:'+value); }
    else if (action === 'lantern-examine') { state=E.act(state,'lantern-examine'); }
    else if (action.startsWith('forest-glade-')) { state=E.act(state,action); }
    else if (action === 'forest-tracks-risk') { state=E.act(state,'forest-tracks-risk'); }
    else if (action.startsWith('forest-forage-')) { state=E.act(state,action); }
    else if (action.startsWith('forest-passage-')) { state=E.act(state,action); }
    else if (action === 'tower-step') { state=E.act(state,'tower-step:'+value); }
    else if (action === 'fen-step') { state=E.act(state,'fen-step:'+value); }
    else if (action === 'auto-fight') { state = E.resolveFight(state); }
    else if (action === 'report-forge' && state.report && !state.report.died &&
      !(state.report.duplicates || []).some(d => !d.decision) &&
      (Object.keys(E.RECIPES).some(id => canCraft(state,id)) ||
        (!state.ownedTools?.includes(E.SCOUT_LANTERN.id) &&
          state.scrap >= E.SCOUT_LANTERN.scrap &&
          (state.materials?.[E.SCOUT_LANTERN.material] || 0) >= E.SCOUT_LANTERN.count))) {
      // Keep the return destination until the traveler equips the new craft.
      // The usual next-expedition affordance must also survive the direct forge route.
      lastReturnedPlace = state.report.place;
      prioritizeReinforcement = false;
      state = E.switchCharacter({...state,report:null},1);
      tab='gear'; notice='持ち帰った素材を鍛冶師に渡した。製作できる装備・道具を選ぼう。';
    }
    else if (action === 'character') { state = E.switchCharacter(state,Number(value)); notice = state !== before ? `${state.characters[state.activeCharacter].name}に切り替えた。` : ''; tab='gear'; }
    else if (action === 'commission') { state = E.supplyCommission(state,value); notice = state !== before ? E.COMMISSIONS[value].requester+'へ装備を納品した。旅人に切り替え、'+E.place(value).name+'から生還すると報告が届く。' : ''; tab='gear'; }
    else if (action === 'craft-tool') {
      state = E.craftScoutLantern(state);
      notice = state !== before ? '鍛冶師が斥候の灯を完成させた。旅人に交代して森の足跡を調べよう。' : '';
      tab='gear';
    }
    else if (action === 'craft-item' || action === 'craft-wolf-fang') { const recipeId = action === 'craft-item' ? value : 'forged_fang'; state = E.craftItem(state,recipeId); notice = state !== before ? `鍛冶師が${E.GEAR[recipeId].name}を完成させた。旅人に切り替えて試そう。` : ''; tab='gear'; }
    else if (action === 'equip') { state = E.equip(state,value); notice = `${E.GEAR[value].name}を装備した。`; }
    else if (action === 'maintain') { state = E.maintain(state); if (state !== before) notice = '刃を研いだ。次の遠征の最初の3戦で、初撃が +3 される。'; }
    else if (action === 'upgrade') { const id=state.equipped; state = E.upgrade(state,id); if (state !== before) { prioritizeReinforcement = false; const delta = reinforcementResult(before,state,id); const destination = lastReturnedPlace ? E.place(lastReturnedPlace)?.name : ''; notice = `${E.GEAR[id].name}を補強した。${delta}。${destination ? `${destination}で` : '次の遠征で'}試してみよう。`; } }
    else if (action === 'loot-keep') { state = E.resolveDuplicate(state,Number(value),'keep'); }
    else if (action === 'loot-dismantle') { state = E.resolveDuplicate(state,Number(value),'dismantle'); }
    else if (action === 'ending-open' && !state.expedition && !state.report && state.owned.includes('crown')) { endingOpen = true; }
    else if (action === 'ending-continue') { endingOpen = false; tab = 'explore'; notice = ''; }
    else if (action === 'continue') {
      const duplicates = state.report.duplicates || [];
      if (duplicates.some(d => !d.decision)) return;
      const hasNewBattleGear = !state.report.died && state.report.newGear.some(g => g !== 'crown');
      const keptDuplicate = !state.report.died && duplicates.some(d => d.decision === 'keep');
      const canPowerUp = !state.report.died && canReinforceEquipped();
      const canMaintain = !state.report.died && state.maintenance === 'ready';
      const gearStep = hasNewBattleGear || canPowerUp || canMaintain;
      lastReturnedPlace = gearStep ? state.report.place : null;
      prioritizeReinforcement = gearStep && !hasNewBattleGear && canPowerUp;
      const homeOpportunity = state.neighborhood.result && !state.report.died && (state.neighborhood.result.claimed || Object.keys(N.BUILDINGS).some(id => N.canBuild(state.neighborhood,id)));
      const forgeReady = !state.report.died && (Object.keys(E.RECIPES).some(id => canCraft(state,id)) ||
        (!state.ownedTools?.includes(E.SCOUT_LANTERN.id) &&
          state.scrap>=E.SCOUT_LANTERN.scrap &&
          (state.materials?.[E.SCOUT_LANTERN.material]||0)>=E.SCOUT_LANTERN.count));
      const commissionFinished = !state.report.died && state.commission.lastResult === state.report.place;
      tab = homeOpportunity ? 'home' : gearStep ? 'gear' : 'explore';
      if (forgeReady || commissionFinished || state.report.newDesign) tab = 'gear';
      if (state.report.newSkill === 'trailReading' && !state.report.died) { tab = 'status'; statusCharacter = 0; }
      // First non-combat return should land next to its now affordable tool.
      if (forgeReady && !state.ownedTools?.includes(E.SCOUT_LANTERN.id) &&
          state.scrap>=E.SCOUT_LANTERN.scrap &&
          (state.materials?.[E.SCOUT_LANTERN.material]||0)>=E.SCOUT_LANTERN.count) tab='gear';
      if (keptDuplicate) { lastReturnedPlace = state.report.place; prioritizeReinforcement = false; tab = 'gear'; }
      const completedLandmark = state.report.landmarkId &&
        state.claimedLandmarks?.includes(state.report.landmarkId) &&
        !state.report.died && state.report.cleared.includes(state.report.place);
      const landmarkExpedition = Boolean(state.report.landmarkId);
      const conqueredName=window.CrownlessTravelFootprints?.LANDMARKS?.find(p=>p.id===state.report.landmarkId)?.name || '幻想の名所';
      const crownEnding = !state.report.died && state.report.newGear.includes('crown');
      endingOpen = crownEnding;
      const homeResult = state.neighborhood.result;
      state = {...state,report:null}; notice = homeOpportunity ? `${homeResult.claimed ? '新しい領域を開拓した。' : ''}木材 ${homeResult.wood}・石材 ${homeResult.stone} を拠点に持ち帰った。` : '';
      if (landmarkExpedition && !crownEnding) {
        tab='chronicle';
        notice=completedLandmark
          ? `⚑ ${conqueredName}に支配の旗が立った！ 旅の地図に刻まれた。`
          : `${conqueredName}はまだ未支配。土地の主を倒して生還すると旗が立つ。`;
        window.CrownlessTravelChronicleUI?.showFootprints?.(notice);
      }
    }
    else state = E.act(state, action);
    if (state !== before) save();
    render();
    if (event.detail === 0) {
      const focusTarget = document.querySelector(`[data-action="${action}"]:not(:disabled)`) || document.querySelector('[data-action="strike"]');
      focusTarget?.focus({preventScroll:true});
    }
    if (['depart','continue','return','flee'].includes(action) || (before.expedition && state.expedition?.stage !== before.expedition.stage)) {
      document.querySelector('.panel')?.scrollIntoView({block:'nearest',behavior:'instant'});
    }
  });
  document.querySelector('#help-toggle').addEventListener('click', e => {
    const help = document.querySelector('#help'); help.hidden = !help.hidden;
    e.currentTarget.setAttribute('aria-expanded', String(!help.hidden));
  });
  window.addEventListener('storage', event => {
    if (currentKey && event.key === currentKey && event.newValue !== lastRaw) { conflict = true; warning('別のタブで進行が変わりました。再読み込みすると最新の旅へ戻れます。'); render(); }
  });
  try { const mode = localStorage.getItem('crownless-expedition-mode'); if (['demo','walk'].includes(mode)) loadMode(mode); else render(); }
  catch { render(); warning('このブラウザでは保存を利用できません。'); }
})();
