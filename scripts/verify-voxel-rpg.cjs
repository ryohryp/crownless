'use strict';

const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const outDir = path.join(root, '.qa', 'browser');

function startServer() {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(root, 'scripts', 'serve-slice.cjs')], {
      cwd: root,
      env: { ...process.env, PORT: '0' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`Server start timeout: ${stderr}`));
    }, 5000);

    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      const m = chunk.match(/http:\/\/localhost:(\d+)/);
      if (m) {
        clearTimeout(timer);
        resolve({ child, url: `http://127.0.0.1:${m[1]}` });
      }
    });
    child.stderr.on('data', (c) => {
      stderr += c;
    });
  });
}

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const { child, url } = await startServer();
  let browser;
  try {
    browser = await chromium.launch({
      headless: true,
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl'],
    });

    // 1. Desktop & Mobile viewport layout / overflow / zero-error checks
    for (const vp of [
      { width: 360, height: 844, isMobile: true, hasTouch: true },
      { width: 430, height: 932, isMobile: true, hasTouch: true },
      { width: 1280, height: 720, isMobile: false, hasTouch: false },
    ]) {
      const ctx = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        isMobile: vp.isMobile,
        hasTouch: vp.hasTouch,
      });
      const page = await ctx.newPage();
      const errors = [];
      const failed = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('response', (r) => {
        if (r.url().startsWith(url) && r.status() >= 400) failed.push(`${r.status()} ${r.url()}`);
      });

      await page.goto(url + '/', { waitUntil: 'networkidle' });
      await page.waitForFunction(
        () =>
          Boolean(window.CrownlessVoxel?.getState?.()) &&
          (window.CrownlessVoxel?.getLoadedModels?.().length || 0) >= 6
      );
      await page.waitForTimeout(350);

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      assert.equal(overflow, false, `No horizontal overflow at ${vp.width}x${vp.height}`);
      assert.equal(failed.length, 0, `No 4xx/5xx responses: ${failed.join(', ')}`);
      assert.equal(errors.length, 0, `No page errors: ${errors.join('; ')}`);

      if (vp.width === 1280) {
        await page.screenshot({ path: path.join(outDir, 'voxel-overlook-desktop.png') });
      }
      await ctx.close();
    }

    // 2. Full playable loop at 390x844 phone viewport
    const phoneCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    const page = await phoneCtx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto(url + '/', { waitUntil: 'networkidle' });
    await page.waitForFunction(
      () =>
        Boolean(window.CrownlessVoxel?.getState?.()) &&
        (window.CrownlessVoxel?.getLoadedModels?.().length || 0) >= 6
    );
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(outDir, 'voxel-overlook-phone.png') });

    // Gather twice
    await page.locator('[data-action="gather"]').click();
    await page.locator('[data-action="gather"]').click();
    const afterGather = await page.evaluate(() => window.CrownlessVoxel.getState().materials.iron_ore);
    assert.ok(afterGather >= 6, 'Gathering should add iron_ore');

    // Walk twice to discover ruin_sanctum (1.2 km)
    await page.locator('[data-action="walk-sim"]').click();
    await page.locator('[data-action="walk-sim"]').click();
    const discovered = await page.evaluate(() =>
      window.CrownlessVoxel.getState().discoveredLandmarkIds.includes('ruin_sanctum')
    );
    assert.equal(discovered, true, 'Walking 1.2km should discover ruin_sanctum');

    // Enter Guardian Battle
    await page.locator('[data-action="enter-portal"]').click();
    await page.waitForTimeout(350);
    assert.equal(
      await page.locator('#boss-hud').isVisible(),
      true,
      'Boss HUD should be visible in Guardian battle'
    );
    await page.screenshot({ path: path.join(outDir, 'voxel-battle-phone.png') });

    // Execute slash and guard
    await page.locator('[data-battle-skill="slash"]').click();
    await page.waitForTimeout(300);
    const bossHpAfterSlash = await page.evaluate(() => window.CrownlessVoxel.getState().battle.enemy.hp);
    assert.ok(bossHpAfterSlash < 620, 'Slash should reduce Guardian HP');

    await page.locator('[data-battle-skill="guard"]').click();
    await page.waitForTimeout(300);

    // Retreat safely keeping materials
    await page.locator('[data-battle-skill="retreat"]').click();
    await page.waitForTimeout(250);
    assert.equal(
      await page.evaluate(() => window.CrownlessVoxel.getState().scene),
      'overlook',
      'Retreat returns cleanly to overlook'
    );

    // Open Town Forge (製作) and craft iron_blade
    await page.locator('.dock-btn[data-dock="craft"]').click();
    await page.waitForTimeout(350);
    await page.locator('[data-craft-id="iron_blade"]').click();
    await page.waitForTimeout(400);

    assert.equal(
      await page.locator('#forge-reveal-modal').isVisible(),
      true,
      'Forge reveal modal should display after crafting'
    );
    await page.screenshot({ path: path.join(outDir, 'voxel-town-reveal-phone.png') });

    await page.locator('[data-action="close-reveal"]').click();
    const equipped = await page.evaluate(() => window.CrownlessVoxel.getState().hero.equippedWeaponId);
    assert.equal(equipped, 'iron_blade', 'Crafted weapon should be equipped');
    assert.equal(errors.length, 0, `Phone loop errors: ${errors.join('; ')}`);

    await phoneCtx.close();
    console.log('PASS: Crownless 3D Voxel RPG verified at 360/390/430/1280px with full gather -> walk -> battle -> craft loop');
  } finally {
    if (browser) await browser.close();
    child.kill();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
