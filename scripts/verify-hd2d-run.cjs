'use strict';
const {spawn} = require('node:child_process');
const assert = require('node:assert/strict');
const {mkdirSync} = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const out = path.resolve(process.env.CROWNLESS_CAPTURE_DIR || '.qa/browser/hd2d-run');
mkdirSync(out, {recursive:true});
const server = spawn(process.execPath, [path.join(__dirname, 'serve-slice.cjs')], {cwd:path.resolve(__dirname, '..'), env:{...process.env,PORT:'0'}, stdio:['ignore','pipe','inherit']});
(async () => {
  let browser;
  try {
    const origin = await new Promise((resolve,reject)=>{
      const timer = setTimeout(()=>reject(new Error('server start timed out')),8000);
      server.once('exit',code=>{clearTimeout(timer);reject(new Error('server exit '+code));});
      server.stdout.on('data',chunk=>{
        const m = String(chunk).match(/localhost:(\d+)/);
        if (m) {clearTimeout(timer);resolve('http://127.0.0.1:'+m[1]);}
      });
    });
    browser = await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
    for (const width of [360,390,430,1280]) {
      const page = await browser.newPage({viewport:{width,height:width===1280?800:844},isMobile:width<500,hasTouch:width<500});
      const errs = [];
      page.on('pageerror',e=>errs.push(e.message));
      page.on('console', m=>{ if(m.type()==='error') errs.push('console: '+m.text()); });
      page.on('response',r=>{if(r.url().startsWith(origin)&&r.status()>=400) errs.push(r.status()+' '+r.url());});
      const button = key => page.locator('[data-action="'+key+'"]');
      const skill = key => page.locator('[data-battle-skill="'+key+'"]');
      const state = () => page.evaluate(()=>window.CrownlessVoxel.getState());
      const capture = async (key) => {
        if (![390,1280].includes(width)) return;
        await page.waitForTimeout(750);
        await page.screenshot({path:path.join(out,key+'-'+width+'.png')});
      };
      await page.goto(origin+'/hd2d-run.html',{waitUntil:'networkidle'});
      await page.waitForFunction(()=>{
        const loaded=window.CrownlessVoxel?.getLoadedModels() || [];
        return ['hero','painted_valley','painted_arena','painted_forge','ruin_guardian','hd2d_traveler'].every((key)=>loaded.includes(key));
      });
      assert.equal(await page.evaluate(()=>window.CrownlessVoxel.getRendererMode()), 'webgl');
      assert.deepEqual(await page.evaluate(()=> {
        const s=window.CrownlessVoxel.getHd2dTravelerState();
        return [s.depthTest,s.depthWrite,s.alphaCutoff];
      }),[true,true,.55], 'HD-2D art respects scene depth and has sharp cutout');
      if (width===1280) { await capture('04-overlook'); await page.close(); continue; }
      await capture('04-overlook');
      const pos=await page.evaluate(()=>window.CrownlessVoxel.getHd2dTravelerState().position);
      // Exercise the real canvas pointer control, not a synthetic change of scene state.
      const canvas=page.locator('#world-canvas');
      await canvas.tap({position:{x:Math.round(width*.36),y:Math.round(844*.60)}});
      await page.waitForFunction(p=>{
        const a=window.CrownlessVoxel.getHd2dTravelerState();
        return Math.hypot(a.position[0]-p[0],a.position[2]-p[2]) > .19 && a.column>0;
      },pos);
      await capture('04b-after-canvas-walk');
      await page.keyboard.down('d');
      try {
        await page.waitForFunction(()=>{const a=window.CrownlessVoxel.getHd2dTravelerState();return a.row===2 && a.column>0;});
      } finally { await page.keyboard.up('d'); }
      await button('bridge-start').click();
      await capture('05-route-choice');
      await button('bridge-quarry').click();
      assert.equal((await state()).materials.iron_ore,2);
      await button('bridge-fight').click();
      await capture('06-smash-telegraph');
      await skill('guard').click();
      assert.match(await page.locator('#boss-telegraph').innerText(), /反撃の好機/);
      await capture('07-counter-opening');
      const win = async () => {
        for (let turn=0;turn<9;turn++){
          const s=await state();
          if(s.battle.outcome==='victory') return;
          const choice = s.battle.telegraph.id==='heavy_smash'?'guard':s.hero.mp>=30?'dragon_slash':'slash';
          await skill(choice).click();
        }
        assert.equal((await state()).battle.outcome,'victory');
      };
      await win();
      assert.equal((await state()).materials.rune_shard,0);
      await button('return-after-battle').click();
      assert.equal((await state()).materials.rune_shard,2);
      assert.equal((await state()).bridgeBest,2);
      await page.locator('.dock-btn[data-dock="craft"]').click();
      await page.locator('[data-craft-id="iron_blade"]').click();
      await capture('08-sword-forged');
      assert.equal((await state()).hero.equippedWeaponId,'iron_blade');
      await button('close-reveal').click();
      await button('goto-overlook').click();
      await button('bridge-start').click();
      await button('bridge-ledge').click();
      await button('bridge-deep').click();
      assert.equal((await state()).battle.telegraph.id,'sweep');
      await capture('09-deep-sentinel');
      await win();
      await button('return-after-battle').click();
      assert.equal((await state()).materials.ruin_core,1);
      assert.equal((await state()).walkedKm,0);
      assert.deepEqual((await state()).claimedLandmarkIds,[]);
      await capture('10-safe-return');
      await page.reload({waitUntil:'networkidle'});
      assert.equal((await state()).bridgeBest,3);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      assert.deepEqual(errs,[]);
      await page.close();
      console.log('PASS phone '+width+'px: HD-2D canvas walk & facing, route, counter, smith, save');
    }
  } finally {
    if(browser) await browser.close();
    server.kill();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
