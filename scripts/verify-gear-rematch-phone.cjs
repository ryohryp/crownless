"use strict";

// One real-browser loop: discover a wolf, bank its materials, craft a weapon,
// then compare the first strike on a new visit. Demo mode uses no real GPS.
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "..");
const out = path.join(root, ".qa/browser");
const action = (name, value) =>
  `[data-action="${name}"]${value === undefined ? "" : `[data-value="${value}"]`}`;

function waitForPort(server) {
  return new Promise((resolve, reject) => {
    let output = "";
    const timer = setTimeout(() => reject(new Error("local game server did not start")), 10000);
    server.stdout.setEncoding("utf8").on("data", chunk => {
      output += chunk;
      const port = output.match(/http:\/\/localhost:(\d+)/)?.[1];
      if (port) { clearTimeout(timer); resolve(port); }
    });
    server.once("error", error => { clearTimeout(timer); reject(error); });
    server.once("exit", code => { clearTimeout(timer); reject(new Error("game server exited: " + code)); });
  });
}

async function main() {
  await fs.mkdir(out, { recursive: true });
  const server = spawn(process.execPath, ["scripts/serve-slice.cjs"], {
    cwd: root, env: { ...process.env, PORT: "0" }, stdio: ["ignore", "pipe", "inherit"],
  });
  let browser;
  try {
    const port = await waitForPort(server);
    browser = await chromium.launch();
    const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
    const context = await browser.newContext(phone);
    await context.tracing.start({ screenshots: true, snapshots: true });
    const errors = [];
    const newPage = async ctx => {
      const tab = await ctx.newPage();
      tab.setDefaultTimeout(7000);
      tab.on("pageerror", error => errors.push(error.message));
      return tab;
    };
    let page = await newPage(context);
    let comparison;
    const tap = (name, value) => page.locator(action(name, value)).tap();
    const openTab = name => page.locator(".bottom-navigation " + action("tab", name)).tap();
    const fieldStep = id => page.locator(".forest-field " + action("field-step", id)).tap();
    const hp = async () => Number(await page.getByRole("meter", { name: "敵の体力" }).getAttribute("aria-valuenow"));

    async function fightFirstStrike(file) {
      const panel = page.locator(".combat-enemy-summary");
      await panel.waitFor();
      const setup = {
        enemy: await panel.getByRole("heading").innerText(),
        intent: await page.locator(".combat-situation .intent strong").innerText(),
        initialHp: await hp(),
      };
      assert(setup.initialHp > 0, "the enemy must start at positive HP");
      await page.locator(".combat-manual > summary").tap();
      await page.screenshot({ path: path.join(out, file) });
      await tap("strike");
      return { setup, damage: setup.initialHp - await hp() };
    }

    async function descendToWolf() {
      await openTab("explore");
      const depart = page.locator(".nearby-card-actions " + action("depart", "wood"));
      if (await depart.count()) await depart.tap();
      else {
        const detail = page.locator(".action-forest-preview " + action("depart", "wood"));
        if (!(await detail.count())) await page.locator(".nearby-card-actions " + action("nearby-view")).tap();
        await detail.tap();
      }
      for (const id of [21, 22, 23, 18, 13, 8]) await fieldStep(id);
    }

    try {
      await page.goto(`http://127.0.0.1:${port}/expedition.html`);
      await tap("mode", "demo");
      await descendToWolf();
      assert.match(await page.locator(".combat-enemy-summary").textContent(), /欠けた鉄剣/);
      await tap("auto-fight");
      await page.locator('.forest-field[data-field-wolf="true"]').waitFor();
      // The hidden cache supplies the second fang; safe return banks both.
      for (const id of [13, 18, 17, 18, 13, 8, 9, 4]) await fieldStep(id);
      await page.locator(".report-layout").waitFor();
      await tap("continue");
      await openTab("gear");
      await tap("character", "1");
      await page.locator(".gear-quick-craft " + action("craft-item", "forged_fang")).tap();
      await tap("character", "0");
      // Branch two real browser sessions from the same legitimately earned save.
      // This isolates weapon choice from exploration knowledge, enemy seed, and loot.
      comparison = await browser.newContext({ ...phone, storageState: await context.storageState() });
      await comparison.tracing.start({ screenshots: true, snapshots: true });
      const trialUrl = page.url();
      await descendToWolf();
      const first = await fightFirstStrike("gear-rematch-before-390.png");
      page = await newPage(comparison);
      await page.goto(trialUrl);
      await openTab("gear");
      const weapon = page.locator(".gear-list " + action("equip", "forged_fang"));
      await weapon.tap();
      assert.match(await weapon.innerText(), /装備中/);
      await descendToWolf();
      assert.match(await page.locator(".combat-enemy-summary").textContent(), /鍛ち牙の短剣/);
      const rematch = await fightFirstStrike("gear-rematch-after-390.png");
      assert.deepEqual(rematch.setup, first.setup, "both strikes must target the same matchup");
      assert(first.damage > 0 && rematch.damage > first.damage,
        `crafted weapon should do more actual damage: ${first.damage} -> ${rematch.damage}`);
      assert.deepEqual(errors, [], "browser exceptions");
      console.log(`Gear rematch (390×844): first strike ${first.damage} → ${rematch.damage} damage`);
    } catch (error) {
      await context.tracing.stop({ path: path.join(out, "gear-rematch-baseline-failure.zip") });
      if (comparison) await comparison.tracing.stop({ path: path.join(out, "gear-rematch-equipped-failure.zip") });
      throw error;
    }
    await comparison.tracing.stop();
    await comparison.close();
    await context.tracing.stop();
    await context.close();
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
