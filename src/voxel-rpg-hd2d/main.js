import {
  GEAR_CATALOG,
  SAVE_STORAGE_KEY,
  advanceRealWorldWalk,
  beginBridgeSurvey,
  chooseBridgeRoute,
  returnBridgeSurvey,
  startBridgeSentinel,
  craftItem,
  createEphemeralGeoSession,
  createInitialState,
  equipGear,
  gatherAtOverlook,
  loadState,
  performBattleAction,
  restAtTown,
  saveState,
  selectLandmark,
  startGuardianBattle,
  useHerb,
} from './state.js';
import { WorldRenderer } from './world-renderer.js';
import { renderDrawerContent, renderForgeRevealModal, renderHud, renderMinimap } from './ui.js';

const loaded = loadState();
let state = loaded.state;
let activeDrawer = null;
let revealGearId = null;
let lastSaveMsg = '';
const geoSession = createEphemeralGeoSession();

const canvas = document.getElementById('world-canvas');
const minimapCanvas = document.getElementById('minimap-canvas');
const drawerEl = document.getElementById('drawer-overlay');
const revealEl = document.getElementById('forge-reveal-modal');
const floatingLayer = document.getElementById('floating-numbers');

const hudElements = {
  distanceBadge: document.getElementById('distance-badge'),
  heroLevel: document.getElementById('hero-level'),
  heroLocation: document.getElementById('hero-location'),
  hpBar: document.getElementById('hp-bar'),
  mpBar: document.getElementById('mp-bar'),
  hpText: document.getElementById('hp-text'),
  mpText: document.getElementById('mp-text'),
  statusLog: document.getElementById('status-log'),
  materialStrip: document.getElementById('material-strip'),
  bossHud: document.getElementById('boss-hud'),
  bossName: document.getElementById('boss-name'),
  bossHpBar: document.getElementById('boss-hp-bar'),
  bossHpText: document.getElementById('boss-hp-text'),
  bossTelegraph: document.getElementById('boss-telegraph'),
  actionBar: document.getElementById('action-bar'),
};

const renderer = new WorldRenderer(canvas);
syncRendererWeapon();

function syncRendererWeapon() {
  const weapon = GEAR_CATALOG[state.hero.equippedWeaponId];
  renderer.setHeroWeapon(weapon?.visualTier || 'rusty');
}

function persistState() {
  const res = saveState(state);
  if (!res.ok) {
    state.lastLog = `⚠️ セーブ失敗: ${res.error}`;
    lastSaveMsg = state.lastLog;
  }
  return res;
}

function spawnFloatingNumber(text, kind, anchor) {
  if (!floatingLayer) return;
  const el = document.createElement('div');
  el.className = `float-num ${kind}`;
  el.textContent = text;
  el.style.left = `${Math.round(anchor.x)}px`;
  el.style.top = `${Math.round(anchor.y)}px`;
  floatingLayer.appendChild(el);
  setTimeout(() => el.remove(), 950);
}

function refreshUI() {
  renderHud(hudElements, state, activeDrawer);
  renderDrawerContent(drawerEl, activeDrawer, state, { saveMessage: lastSaveMsg });
  renderForgeRevealModal(revealEl, revealGearId);
}

function setSceneAndRefresh(nextScene, opts = {}) {
  state.scene = nextScene;
  renderer.setScene(nextScene, opts);
  refreshUI();
}

function openDrawer(drawerId) {
  activeDrawer = activeDrawer === drawerId ? null : drawerId;
  if (activeDrawer === 'craft' || activeDrawer === 'base') {
    if (state.scene !== 'town') {
      state.scene = 'town';
      renderer.setScene('town');
    }
  }
  refreshUI();
}

function handleAction(action, targetEl) {
  if (action === 'close-drawer') {
    activeDrawer = null;
    refreshUI();
    return;
  }

  if (action === 'open-drawer') {
    const id = targetEl?.dataset?.drawer;
    if (id) openDrawer(id);
    return;
  }

  if (action === 'bridge-start' || action === 'bridge-quarry' || action === 'bridge-ledge') {
    activeDrawer = null;
    if (action === 'bridge-start') beginBridgeSurvey(state);
    else {
      const route = action === 'bridge-quarry' ? 'quarry' : 'ledge';
      if (chooseBridgeRoute(state, route).ok) renderer.setPaintedRoute(route);
    }
    refreshUI();
    return;
  }
  if (action === 'bridge-cancel' && state.bridgeSurvey?.phase === 'route') {
    state.bridgeSurvey = null;
    state.lastLog = '旅立ちの丘へ戻った。';
    refreshUI();
    return;
  }
  if (action === 'bridge-fight' || action === 'bridge-deep') {
    const res = startBridgeSentinel(state, action === 'bridge-deep' ? 'deep' : 'outer');
    if (res.ok) renderer.setScene('battle', { guardianId: res.battle.enemy.id });
    refreshUI();
    return;
  }
  if (action === 'bridge-return') {
    if (returnBridgeSurvey(state).ok) {
      setSceneAndRefresh('town');
      persistState();
      refreshUI();
    }
    return;
  }
  if (action === 'goto-overlook') {
    activeDrawer = null;
    setSceneAndRefresh('overlook');
    return;
  }

  if (action === 'gather') {
    gatherAtOverlook(state);
    persistState();
    refreshUI();
    return;
  }

  if (action === 'walk-sim') {
    advanceRealWorldWalk(state, 0.6);
    persistState();
    refreshUI();
    return;
  }

  if (action === 'geo-check') {
    if (!navigator.geolocation) {
      state.lastLog = 'この端末では位置情報が利用できません。「歩行シミュレート」をご利用ください。';
      refreshUI();
      return;
    }
    state.lastLog = '現在地を確認中…（座標は保存されません）';
    refreshUI();
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const res = geoSession.processCoordinates(state, pos.coords);
        if (!res.ok) state.lastLog = res.reason;
        persistState();
        refreshUI();
      },
      () => {
        state.lastLog = '位置情報が許可されませんでした。「歩行シミュレート」で進行できます。';
        refreshUI();
      },
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 }
    );
    return;
  }

  if (action === 'enter-portal' || action === 'rematch-guardian') {
    activeDrawer = null;
    const res = startGuardianBattle(state);
    if (!res.ok) {
      state.lastLog = res.reason;
      refreshUI();
      return;
    }
    renderer.setScene('battle', { guardianId: res.battle.enemy.id });
    refreshUI();
    return;
  }

  if (action === 'return-after-battle') {
    if (state.battle?.bridgeDepth && !returnBridgeSurvey(state).ok) return;
    state.battle = null;
    setSceneAndRefresh('town');
    persistState();
    return;
  }

  if (action === 'rest-town') {
    restAtTown(state);
    persistState();
    refreshUI();
    return;
  }

  if (action === 'use-herb') {
    const res = useHerb(state);
    if (!res.ok) state.lastLog = res.reason;
    persistState();
    refreshUI();
    return;
  }

  if (action === 'close-reveal') {
    revealGearId = null;
    renderer.hideForgeReveal();
    refreshUI();
    return;
  }

  if (action === 'save-now') {
    const res = persistState();
    lastSaveMsg = res.ok ? '✅ セーブデータを保存しました。' : `⚠️ ${res.error}`;
    refreshUI();
    return;
  }

  if (action === 'reset-save') {
    try {
      localStorage.removeItem(SAVE_STORAGE_KEY);
    } catch {
      // ignore storage clear error
    }
    state = createInitialState();
    activeDrawer = null;
    revealGearId = null;
    lastSaveMsg = '';
    renderer.hideForgeReveal();
    syncRendererWeapon();
    setSceneAndRefresh('overlook');
  }
}

document.addEventListener('click', (event) => {
  const dockBtn = event.target.closest('.dock-btn');
  if (dockBtn) {
    if (state.bridgeSurvey) return;
    const dockId = dockBtn.dataset.dock;
    if (dockId === 'expedition') {
      activeDrawer = null;
      renderer.hideForgeReveal();
      revealGearId = null;
      setSceneAndRefresh('overlook');
      return;
    }
    openDrawer(dockId);
    return;
  }

  const minimapWrap = event.target.closest('#minimap-trigger');
  if (minimapWrap && !state.bridgeSurvey) {
    openDrawer('map');
    return;
  }

  const battleBtn = event.target.closest('[data-battle-skill]');
  if (battleBtn) {
    const skillId = battleBtn.dataset.battleSkill;
    const res = performBattleAction(state, skillId);
    if (!res.ok) {
      state.lastLog = res.reason;
      refreshUI();
      return;
    }
    if (res.outcome === 'retreated') {
      state.battle = null;
      setSceneAndRefresh(state.scene === 'town' ? 'town' : 'overlook');
      persistState();
      return;
    }
    if (res.heroDamageDealt > 0) {
      renderer.triggerSlashEffect();
      spawnFloatingNumber(String(res.heroDamageDealt), 'enemy-hit', renderer.getEnemyScreenAnchor());
    }
    if (res.heroHealed > 0) {
      spawnFloatingNumber(`+${res.heroHealed}`, 'hero-heal', renderer.getHeroScreenAnchor());
    }
    if (res.enemyDamage > 0) {
      const battleAtImpact = state.battle;
      setTimeout(() => {
        if (state.battle !== battleAtImpact) return;
        renderer.triggerEnemySmash();
        spawnFloatingNumber(`-${res.enemyDamage}`, 'hero-hit', renderer.getHeroScreenAnchor());
      }, 220);
    }
    if (res.outcome === 'defeat') {
      const lostBattle = state.battle;
      setTimeout(() => {
        if (state.battle !== lostBattle) return;
        state.battle = null;
        setSceneAndRefresh('town');
        persistState();
      }, 650);
    }
    persistState();
    refreshUI();
    return;
  }

  const craftBtn = event.target.closest('[data-craft-id]');
  if (craftBtn) {
    const res = craftItem(state, craftBtn.dataset.craftId);
    if (!res.ok) {
      state.lastLog = res.reason;
      refreshUI();
      return;
    }
    syncRendererWeapon();
    activeDrawer = null;
    state.scene = 'town';
    renderer.setScene('town');
    revealGearId = res.gear.id;
    renderer.showForgeReveal(res.gear.visualTier);
    persistState();
    refreshUI();
    return;
  }

  const equipBtn = event.target.closest('[data-equip-id]');
  if (equipBtn) {
    const res = equipGear(state, equipBtn.dataset.equipId);
    if (!res.ok) state.lastLog = res.reason;
    syncRendererWeapon();
    persistState();
    refreshUI();
    return;
  }

  const landmarkBtn = event.target.closest('[data-select-landmark]');
  if (landmarkBtn) {
    selectLandmark(state, landmarkBtn.dataset.selectLandmark);
    persistState();
    refreshUI();
    return;
  }

  const actionEl = event.target.closest('[data-action]');
  if (actionEl) {
    handleAction(actionEl.dataset.action, actionEl);
  }
});

// Tap-to-walk on canvas during overlook scene
canvas.addEventListener('pointerdown', (event) => {
  if (activeDrawer || revealGearId) return;
  renderer.walkToScreenTap(event.clientX, event.clientY);
});

window.addEventListener('keydown', (event) => {
  renderer.setKey(event.key, true);
});
window.addEventListener('keyup', (event) => {
  renderer.setKey(event.key, false);
});
window.addEventListener('resize', () => renderer.resize());

// Minimap pulse loop
let mapPhase = 0;
function updateMinimapLoop() {
  mapPhase += 0.04;
  renderMinimap(minimapCanvas, state, mapPhase);
  requestAnimationFrame(updateMinimapLoop);
}
updateMinimapLoop();

refreshUI();

// Diagnostic / test hook (non-cheating state readout)
window.CrownlessVoxel = {
  getState: () => state,
  getRendererMode: () => renderer.mode,
  getHd2dTravelerState: () => renderer.getHd2dTravelerState(),
  getLoadedModels: () => renderer.getLoadedModels(),
};
