import * as THREE from '../../vendor/three.module.min.js';
import { GLTFLoader } from '../../vendor/GLTFLoader.js';
import {
  createVoxelKit,
  buildVoxelHero,
  setHeroWeaponTier,
  buildOverlookWorld,
  buildDungeonArena,
  buildTownForgeWorld,
  buildWeaponMesh,
} from './voxel-builder.js';

const WEAPON_GLB_MAP = {
  rusty: 'assets/models/weapon_rusty.glb',
  iron: 'assets/models/weapon_iron.glb',
  rune: 'assets/models/weapon_rune.glb',
  dragon: 'assets/models/weapon_dragon.glb',
};

import { buildPaintedBackdrop, paintedWeapon, emberMotes, glazePaintedMesh } from './painted-view.js';
import { addHd2dRiver, loadHd2dTraveler } from './hd2d-traveler.js';

const SCENE_BG = {
  overlook: 0x3b4875,
  battle: 0x161b29,
  town: 0x1f263e,
  map: 0x24344d,
};

export class WorldRenderer {
  constructor(canvas, onProjectionUpdate) {
    this.canvas = canvas;
    this.onProjectionUpdate = onProjectionUpdate;
    this.mode = 'webgl';
    this.currentSceneName = 'overlook';
    this.currentGuardianId = 'ruin_guardian';
    this.currentWeaponTier = 'rusty';
    this.keys = new Set();
    this.walkTarget = null;
    this.heroPos = { x: 0.1, y: 0.0, z: 4.65 };
    this.heroRotY = 2.65; // Facing toward the bridge/castle & slightly angled to camera
    this.animTime = 0;
    this.slashTimer = 0;
    this.enemyAnimTimer = 0;
    this.enemyAttackMode = 'idle'; // 'idle' | 'telegraph' | 'smash' | 'hit'
    this.shakeTimer = 0;
    this.revealActive = false;
    this.disposed = false;
    this.gltfLoader = new GLTFLoader();
    this.glbPromiseCache = new Map();
    this.loadedModelKeys = new Set();
    this.glbHeroRoot = null;
    this.glbWeaponAnchor = null;

    this._init();
  }

  _init() {
    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: true,
        powerPreference: 'default',
        failIfMajorPerformanceCaveat: false,
        preserveDrawingBuffer: true,
      });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.12;
    } catch {
      this.mode = 'fallback2d';
      this.ctx2d = this.canvas.getContext('2d');
      this._startLoop();
      return;
    }

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(SCENE_BG.overlook);
    this.scene.fog = new THREE.FogExp2(0x7c6a82, 0.014);

    this.camera = new THREE.PerspectiveCamera(46, 16 / 9, 0.2, 140);
    this.camera.position.set(1.5, 4.4, 12.2);
    this.cameraLookAt = new THREE.Vector3(1.2, 2.2, -6);

    // Lights
    this.hemiLight = new THREE.HemisphereLight(0xffdfb8, 0x2c3b59, 1.05);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffcf87, 1.85);
    this.sunLight.position.set(-14, 16, -18);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 65;
    this.sunLight.shadow.camera.left = -18;
    this.sunLight.shadow.camera.right = 18;
    this.sunLight.shadow.camera.top = 18;
    this.sunLight.shadow.camera.bottom = -18;
    this.scene.add(this.sunLight);

    this.fillLight = new THREE.DirectionalLight(0x88b4ff, 0.55);
    this.fillLight.position.set(10, 8, 12);
    this.scene.add(this.fillLight);

    this.pointLight = new THREE.PointLight(0x38e8ff, 2.2, 12);
    this.pointLight.position.set(-4.8, 3.2, 3.2);
    this.scene.add(this.pointLight);

    this.kit = createVoxelKit(THREE);
    this.hero = buildVoxelHero(THREE, this.kit, this.currentWeaponTier);
    this.scene.add(this.hero);

    this.overlookGroup = buildOverlookWorld(THREE, this.kit);
    this.battleGroup = buildDungeonArena(THREE, this.kit, this.currentGuardianId);
    this.townGroup = buildTownForgeWorld(THREE, this.kit);

    this.scene.add(this.overlookGroup);
    this.scene.add(this.battleGroup);
    this.scene.add(this.townGroup);

    this._applySceneVisibility();
    this.resize();
    this._loadBlenderAssets();
    this._loadPaintedStages();
    void this._loadHd2dTraveler();
    this._startLoop();
  }

  async _loadHd2dTraveler() {
    try {
      const actor=await loadHd2dTraveler(THREE, 'assets/action-forest/crownless-hd2d-traveller.png');
      if (this.disposed) return;
      this.hd2dTraveler=actor;
      actor.update(this.hero.position, this.camera, this.currentSceneName, 0);
      this.scene.add(actor.sprite, actor.shadow);
      this.hero.visible=false;
      this.loadedModelKeys.add('hd2d_traveler');
    } catch (error) {
      console.error('HD-2D traveler unavailable:', error.message);
    }
  }

  getHd2dTravelerState() {
    return this.hd2dTraveler?.read() ?? null;
  }

  getLoadedModels() {
    return Array.from(this.loadedModelKeys);
  }

  _prepareGlbMesh(obj) {
    obj.traverse((child) => {
      if (!child.isMesh) return;
      if (child.material?.name === 'VoxelEmissive') {
        child.material = new THREE.MeshBasicMaterial({
          vertexColors: true,
          toneMapped: false,
        });
      } else {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    return obj;
  }

  _fetchGlb(key, url) {
    if (!this.glbPromiseCache.has(key)) {
      const p = new Promise((resolve, reject) => {
        this.gltfLoader.load(
          url,
          (gltf) => {
            this.loadedModelKeys.add(key);
            resolve(gltf.scene);
          },
          undefined,
          reject
        );
      });
      this.glbPromiseCache.set(key, p);
    }
    return this.glbPromiseCache.get(key).then((scene) => this._prepareGlbMesh(scene.clone(true)));
  }

  _loadBlenderAssets() {
    if (this.mode !== 'webgl') return;

    // 1. Hero body + equipped weapon
    this._fetchGlb('hero', 'assets/models/painted_hero.glb')
      .catch(() => this._fetchGlb('hero_fallback', 'assets/models/hero.glb'))
      .then((heroMesh) => {
        if (this.disposed) return;
        while (this.hero.children.length > 0) {
          this.hero.remove(this.hero.children[0]);
        }
        this.glbHeroRoot = new THREE.Group();
        this.glbHeroRoot.add(heroMesh);
        this.glbWeaponAnchor = new THREE.Group();
        this.glbWeaponAnchor.position.set(0.43, 0.93, 0.15);
        this.glbWeaponAnchor.rotation.x = Math.PI * 0.42;
        this.glbHeroRoot.add(this.glbWeaponAnchor);
        this.hero.add(this.glbHeroRoot);
        this.setHeroWeapon(this.currentWeaponTier);
      })
      .catch(() => {});

    // 2. Overlook architecture (Rune Portal, Castle, Stone Bridge)
    this._fetchGlb('rune_portal', 'assets/models/rune_portal.glb')
      .then((portalGlb) => {
        if (this.disposed) return;
        const container = this.overlookGroup.userData.portalMeshGroup;
        if (container) {
          while (container.children.length > 0) container.remove(container.children[0]);
          container.add(portalGlb);
        }
      })
      .catch(() => {});

    this._fetchGlb('castle', 'assets/models/castle.glb')
      .then((castleGlb) => {
        if (this.disposed) return;
        const keep = this.overlookGroup.userData.castleKeep;
        if (keep) {
          while (keep.children.length > 0) keep.remove(keep.children[0]);
          castleGlb.scale.setScalar(0.95);
          keep.add(castleGlb);
        }
      })
      .catch(() => {});

    this._fetchGlb('stone_bridge', 'assets/models/stone_bridge.glb')
      .then((bridgeGlb) => {
        if (this.disposed) return;
        const bridge = this.overlookGroup.userData.bridge;
        if (bridge) {
          while (bridge.children.length > 0) bridge.remove(bridge.children[0]);
          bridgeGlb.position.set(0, 3.3, 0);
          bridgeGlb.scale.setScalar(1.06);
          bridge.add(bridgeGlb);
        }
      })
      .catch(() => {});

    // 3. Ruin Guardian Boss
    this._applyGuardianGlbIfNeeded(this.currentGuardianId);
  }

  _loadPaintedStages() {
    this.glbPaintedStages = new Map();
    for (const [key, mood, target] of [
      ['painted_valley', 'valley', () => this.overlookGroup],
      ['painted_arena', 'arena', () => this.battleGroup],
      ['painted_forge', 'forge', () => this.townGroup],
    ]) {
      this._fetchGlb(key, 'assets/models/' + key + '.glb').then((model) => {
        if (this.disposed) return;
        const scenicLayer = new THREE.Group();
        model.traverse(glazePaintedMesh);
        scenicLayer.add(buildPaintedBackdrop(THREE, mood), model);
        if (mood === 'valley') {
          scenicLayer.userData.river = addHd2dRiver(THREE);
          scenicLayer.add(scenicLayer.userData.river);
        }
        if (mood !== 'arena') {
          const motes = emberMotes(THREE, mood);
          scenicLayer.add(motes);
          scenicLayer.userData.motes = motes;
        }
        this.glbPaintedStages.set(mood, scenicLayer);
        this._paintStage(target(), mood);
      }).catch(() => {});
    }
  }

  _paintStage(group, mood) {
    const decor = this.glbPaintedStages?.get(mood);
    if (!group || !decor || group.userData.painted) return;
    const { guardian, slashArc, revealStage } = group.userData;
    for (const mesh of group.children) {
      if (mesh !== guardian && mesh !== slashArc && mesh !== revealStage) mesh.visible = false;
    }
    group.add(decor);
    group.userData.painted = decor;
  }

  setPaintedRoute(route) {
    if (route === 'quarry') this.walkTarget = { x: -2.8, z: 2.65 };
    if (route === 'ledge') this.walkTarget = { x: 3.0, z: 2.7 };
  }

  _applyGuardianGlbIfNeeded(guardianId) {
    const modelName = guardianId === 'ruin_guardian' ? 'ruin_guardian' : 'painted_guardian';
    this._fetchGlb(modelName, 'assets/models/painted_sentinel.glb')
      .then((guardianGlb) => {
        if (this.disposed || this.currentGuardianId !== guardianId) return;
        const guardian = this.battleGroup?.userData?.guardian;
        if (!guardian) return;
        while (guardian.children.length > 0) guardian.remove(guardian.children[0]);
        guardian.userData = { isGlb: true };
        guardianGlb.rotation.y = Math.PI * -.10;
        if (guardianId !== 'ruin_guardian') guardianGlb.scale.setScalar(1.18);
        guardian.add(guardianGlb);
      })
      .catch(() => {});
  }

  resize() {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect?.width || window.innerWidth));
    const h = Math.max(320, Math.round(rect?.height || window.innerHeight));
    if (this.mode === 'fallback2d') {
      this.canvas.width = w;
      this.canvas.height = h;
      return;
    }
    const aspect = w / h;
    this.camera.aspect = aspect;
    // Widen FOV slightly on portrait phones so overlook & battle scenes stay framed above bottom HUD
    this.camera.fov = aspect < 0.75 ? 60 : aspect < 1.0 ? 52 : 46;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  setScene(sceneName, opts = {}) {
    this.currentSceneName = sceneName;
    if (opts.guardianId && opts.guardianId !== this.currentGuardianId) {
      this.setGuardian(opts.guardianId);
    }
    this._applySceneVisibility();
  }

  setGuardian(guardianId) {
    this.currentGuardianId = guardianId;
    if (this.mode !== 'webgl') return;
    if (this.battleGroup) {
      this.scene.remove(this.battleGroup);
    }
    this.battleGroup = buildDungeonArena(THREE, this.kit, guardianId);
    this.scene.add(this.battleGroup);
    this._paintStage(this.battleGroup, 'arena');
    this._applyGuardianGlbIfNeeded(guardianId);
    this._applySceneVisibility();
  }

  setHeroWeapon(weaponTier) {
    this.currentWeaponTier = weaponTier || 'rusty';
    if (this.mode !== 'webgl' || !this.hero) return;
    if (this.glbWeaponAnchor) {
      while (this.glbWeaponAnchor.children.length > 0) {
        this.glbWeaponAnchor.remove(this.glbWeaponAnchor.children[0]);
      }
      if (this.loadedModelKeys.has('hero')) {
        this.glbWeaponAnchor.add(paintedWeapon(THREE, this.currentWeaponTier));
        return;
      }
      const glbUrl = WEAPON_GLB_MAP[this.currentWeaponTier];
      if (glbUrl) {
        const expectedTier = this.currentWeaponTier;
        this._fetchGlb(`weapon_${expectedTier}`, glbUrl)
          .then((wMesh) => {
            if (this.disposed || this.currentWeaponTier !== expectedTier || !this.glbWeaponAnchor) return;
            while (this.glbWeaponAnchor.children.length > 0) {
              this.glbWeaponAnchor.remove(this.glbWeaponAnchor.children[0]);
            }
            this.glbWeaponAnchor.add(wMesh);
          })
          .catch(() => {});
      } else {
        this.glbWeaponAnchor.add(buildWeaponMesh(THREE, this.kit, this.currentWeaponTier));
      }
      return;
    }
    setHeroWeaponTier(THREE, this.kit, this.hero, this.currentWeaponTier);
  }

  showForgeReveal(weaponTier) {
    this.revealActive = true;
    if (this.mode !== 'webgl' || !this.townGroup) return;
    const { revealStage, showcasePivot } = this.townGroup.userData;
    while (showcasePivot.children.length > 0) {
      showcasePivot.remove(showcasePivot.children[0]);
    }
    const tier = weaponTier || 'dragon';
    if (this.glbPaintedStages?.has('forge')) {
      const weapon = paintedWeapon(THREE, tier);
      weapon.scale.setScalar(1.45);
      showcasePivot.add(weapon);
      revealStage.visible = true;
      return;
    }
    const glbUrl = WEAPON_GLB_MAP[tier];
    if (glbUrl) {
      this._fetchGlb(`weapon_${tier}`, glbUrl)
        .then((wMesh) => {
          if (this.disposed || !this.revealActive) return;
          while (showcasePivot.children.length > 0) showcasePivot.remove(showcasePivot.children[0]);
          wMesh.scale.setScalar(1.4);
          showcasePivot.add(wMesh);
        })
        .catch(() => {
          const fallback = buildWeaponMesh(THREE, this.kit, tier);
          fallback.scale.setScalar(1.35);
          showcasePivot.add(fallback);
        });
    } else {
      const weaponMesh = buildWeaponMesh(THREE, this.kit, tier);
      weaponMesh.scale.setScalar(1.35);
      showcasePivot.add(weaponMesh);
    }
    revealStage.visible = true;
  }

  hideForgeReveal() {
    this.revealActive = false;
    if (this.mode === 'webgl' && this.townGroup) {
      this.townGroup.userData.revealStage.visible = false;
    }
  }

  setKey(key, down) {
    const k = key.toLowerCase();
    if (down) this.keys.add(k);
    else this.keys.delete(k);
  }

  walkToScreenTap(clientX, clientY) {
    if (this.currentSceneName !== 'overlook') return;
    const rect = this.canvas.getBoundingClientRect();
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((clientY - rect.top) / rect.height) * 2 - 1;
    if (this.camera) {
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(nx, -ny), this.camera);
      const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),0), new THREE.Vector3());
      if (hit) {
        // Taps across the bridge or on the bank still walk up to the safe edge.
        this.walkTarget = {
          x: Math.max(-3.53, Math.min(3.90, hit.x)),
          z: Math.max(2.68, Math.min(7.72, hit.z)),
        };
      }
    }
  }

  triggerSlashEffect() {
    this.slashTimer = 0.45;
    this.enemyAnimTimer = 0.4;
    this.enemyAttackMode = 'hit';
    this.shakeTimer = 0.22;
  }

  triggerEnemySmash() {
    this.enemyAnimTimer = 0.55;
    this.enemyAttackMode = 'smash';
    this.shakeTimer = 0.28;
  }

  getEnemyScreenAnchor() {
    if (this.mode !== 'webgl' || !this.camera) {
      return { x: this.canvas.clientWidth * 0.62, y: this.canvas.clientHeight * 0.36 };
    }
    const worldPos = new THREE.Vector3(1.8, 3.2, -2.2);
    worldPos.project(this.camera);
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    return {
      x: (worldPos.x * 0.5 + 0.5) * w,
      y: (-worldPos.y * 0.5 + 0.5) * h,
    };
  }

  getHeroScreenAnchor() {
    if (this.mode !== 'webgl' || !this.camera || !this.hero) {
      return { x: this.canvas.clientWidth * 0.34, y: this.canvas.clientHeight * 0.56 };
    }
    const worldPos = new THREE.Vector3(
      this.hero.position.x,
      this.hero.position.y + 2.2,
      this.hero.position.z
    );
    worldPos.project(this.camera);
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    return {
      x: (worldPos.x * 0.5 + 0.5) * w,
      y: (-worldPos.y * 0.5 + 0.5) * h,
    };
  }

  _applySceneVisibility() {
    if (this.mode !== 'webgl') return;
    const active = this.currentSceneName === 'map' ? 'overlook' : this.currentSceneName;
    this.overlookGroup.visible = active === 'overlook';
    this.battleGroup.visible = active === 'battle';
    this.townGroup.visible = active === 'town';

    this.scene.background.setHex(SCENE_BG[this.currentSceneName] || SCENE_BG.overlook);

    if (active === 'overlook') {
      this.scene.fog.color.setHex(0x77728e);
      this.scene.fog.density = 0.021;
      this.hemiLight.color.setHex(0xc6cae2);
      this.hemiLight.groundColor.setHex(0x464362);
      this.hemiLight.intensity = 1.17;
      this.sunLight.color.setHex(0xffaf63);
      this.sunLight.intensity = 2.45;
      this.sunLight.position.set(-12, 11, -7);
      this.pointLight.color.setHex(0x38e8ff);
      this.pointLight.position.set(-4.8, 3.2, 3.2);
      this.pointLight.intensity = 2.4;
      this.hero.position.set(this.heroPos.x, 0, this.heroPos.z);
      this.hero.rotation.y = this.heroRotY;
    } else if (active === 'battle') {
      this.scene.fog.color.setHex(0x8f8583);
      this.scene.fog.density = 0.018;
      this.hemiLight.color.setHex(0xa8c2ff);
      this.hemiLight.groundColor.setHex(0x585062);
      this.hemiLight.intensity = 1.35;
      this.sunLight.color.setHex(0xf4ce9a);
      this.sunLight.intensity = 1.75;
      this.sunLight.position.set(-7, 12, 8);
      this.pointLight.color.setHex(0x38e8ff);
      this.pointLight.position.set(-4.6, 2.2, -2.2);
      this.pointLight.intensity = 2.8;
      this.hero.position.set(-1.48, 0, 1.4);
      this.hero.rotation.y = 2.35;
    } else if (active === 'town') {
      this.scene.fog.color.setHex(0xa68077);
      this.scene.fog.density = 0.016;
      this.hemiLight.color.setHex(0x9fb4eb);
      this.hemiLight.groundColor.setHex(0x2c2420);
      this.hemiLight.intensity = 1.05;
      this.sunLight.color.setHex(0xffaa5c);
      this.sunLight.intensity = 1.35;
      this.sunLight.position.set(8, 10, 6);
      this.pointLight.color.setHex(0xff7d29);
      this.pointLight.position.set(3.4, 2.1, -0.4);
      this.pointLight.intensity = 3.2;
      this.hero.position.set(this.revealActive ? -2.6 : -0.8, 0, 2.2);
      this.hero.rotation.y = 2.05;
    }
  }

  _updateOverlookWalk(dt) {
    if (this.currentSceneName !== 'overlook') return false;
    let dx = 0;
    let dz = 0;
    if (this.keys.has('w') || this.keys.has('arrowup')) dz -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) dz += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) dx -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) dx += 1;

    if (dx !== 0 || dz !== 0) {
      this.walkTarget = null;
    } else if (this.walkTarget) {
      const tx = this.walkTarget.x - this.heroPos.x;
      const tz = this.walkTarget.z - this.heroPos.z;
      const dist = Math.hypot(tx, tz);
      if (dist < 0.14) {
        this.walkTarget = null;
      } else {
        dx = tx / dist;
        dz = tz / dist;
      }
    }

    if (dx !== 0 || dz !== 0) {
      const len = Math.hypot(dx, dz) || 1;
      const speed = 3.2 * dt;
      this.heroPos.x = Math.max(-3.6, Math.min(4.0, this.heroPos.x + (dx / len) * speed));
      this.heroPos.z = Math.max(2.6, Math.min(7.8, this.heroPos.z + (dz / len) * speed));
      this.heroRotY = Math.atan2(dx, dz);
      this.hero.position.set(this.heroPos.x, 0, this.heroPos.z);
      this.hero.rotation.y = this.heroRotY;
      return true;
    }
    return false;
  }

  _animateScene(dt) {
    this.animTime += dt;
    const t = this.animTime;
    const isWalking = this._updateOverlookWalk(dt);

    // Hero idle / walk / attack limb animation (works for both GLB and procedural fallback)
    if (this.glbHeroRoot) {
      if (isWalking) {
        this.glbHeroRoot.position.y = Math.abs(Math.sin(t * 11)) * 0.08;
        this.glbHeroRoot.rotation.z = Math.sin(t * 11) * 0.045;
      } else {
        this.glbHeroRoot.position.y = Math.sin(t * 2.2) * 0.025;
        this.glbHeroRoot.rotation.z = 0;
      }
      if (this.glbWeaponAnchor && this.slashTimer <= 0) {
        this.glbWeaponAnchor.rotation.x = Math.PI * 0.42 + Math.sin(t * 2.2) * 0.05;
      }
    } else if (this.hero.userData?.leftLeg) {
      const { leftLeg, rightLeg, leftArm, rightArm, cloak } = this.hero.userData;
      if (isWalking) {
        const swing = Math.sin(t * 11) * 0.55;
        leftLeg.rotation.x = swing;
        rightLeg.rotation.x = -swing;
        leftArm.rotation.x = -swing * 0.7;
        rightArm.rotation.x = swing * 0.5;
      } else {
        leftLeg.rotation.x = 0;
        rightLeg.rotation.x = 0;
        leftArm.rotation.x = Math.sin(t * 2.2) * 0.06;
        if (this.slashTimer <= 0) {
          rightArm.rotation.x = -0.18 + Math.sin(t * 2.2) * 0.06;
        }
      }
      cloak.rotation.x = 0.08 + Math.sin(t * 3.1) * 0.06;
    }

    // Overlook world ambient animations
    if (this.overlookGroup.visible) {
      const { runeCore, portalMotes, waterDrops, dragon, leftWing, rightWing } =
        this.overlookGroup.userData;
      if (runeCore && runeCore.parent) {
        runeCore.rotation.z = t * 0.85;
        runeCore.position.y = 2.35 + Math.sin(t * 2.5) * 0.14;
      }
      if (portalMotes) {
        for (const mote of portalMotes) {
          const p = (t * 0.9 + mote.userData.phase) % 3.2;
          mote.position.y = 1.0 + p;
          mote.position.x = mote.userData.baseX + Math.sin(t * 2 + mote.userData.phase) * 0.16;
        }
      }
      for (const drop of waterDrops) {
        drop.position.y = drop.userData.baseY - ((t * drop.userData.speed + drop.userData.phase) % 5.6);
      }
      // Circling dragon in sunset sky
      dragon.position.x = -6 + Math.sin(t * 0.28) * 9;
      dragon.position.y = 11.5 + Math.sin(t * 0.7) * 1.1;
      dragon.position.z = -22 + Math.cos(t * 0.28) * 4;
      dragon.rotation.y = Math.cos(t * 0.28) > 0 ? 1.2 : -1.2;
      leftWing.rotation.z = Math.sin(t * 5.2) * 0.42;
      rightWing.rotation.z = -Math.sin(t * 5.2) * 0.42;
    }

    // Battle arena animations
    if (this.battleGroup.visible) {
      const { guardian, slashArc, slashMat } = this.battleGroup.userData;
      const { torso, leftArm: gLeft, rightArm: gRight } = guardian.userData || {};
      if (torso && gLeft && gRight) {
        torso.position.y = 2.0 + Math.sin(t * 2.4) * 0.08;
        gLeft.rotation.x = Math.sin(t * 1.8) * 0.1;
        gRight.rotation.x = -Math.sin(t * 1.8) * 0.1;
      } else {
        guardian.position.y = Math.sin(t * 2.4) * 0.06;
      }

      if (this.slashTimer > 0) {
        this.slashTimer = Math.max(0, this.slashTimer - dt);
        const progress = 1 - this.slashTimer / 0.45;
        if (this.glbWeaponAnchor) {
          this.glbWeaponAnchor.rotation.x = -0.3 + progress * 2.2;
        } else if (this.hero.userData?.rightArm) {
          this.hero.userData.rightArm.rotation.x = -1.7 + progress * 2.4;
        }
        slashMat.opacity = Math.sin(progress * Math.PI) * 0.95;
        slashArc.rotation.z = -0.9 + progress * 1.8;
        slashArc.scale.setScalar(0.9 + progress * 0.35);
      } else {
        slashMat.opacity = 0;
      }

      if (this.enemyAnimTimer > 0) {
        this.enemyAnimTimer = Math.max(0, this.enemyAnimTimer - dt);
        const p = this.enemyAnimTimer / 0.55;
        if (this.enemyAttackMode === 'hit') {
          guardian.position.x = 1.8 + Math.sin(p * Math.PI * 3) * 0.25;
        } else if (this.enemyAttackMode === 'smash') {
          if (gLeft && gRight) {
            gLeft.rotation.x = -Math.sin(p * Math.PI) * 1.3;
            gRight.rotation.x = -Math.sin(p * Math.PI) * 1.3;
          } else {
            guardian.rotation.x = -Math.sin(p * Math.PI) * 0.16;
          }
          guardian.position.z = -2.2 + Math.sin(p * Math.PI) * 0.9;
        }
      } else {
        guardian.position.set(1.8, 0, -2.2);
        guardian.rotation.x = 0;
      }
    }

    // Town & Blacksmith Forge animations
    if (this.townGroup.visible) {
      const { fire, hammerArm, forgeEmbers, revealStage, showcasePivot } = this.townGroup.userData;
      fire.scale.y = 1.1 + Math.sin(t * 11) * 0.2;
      hammerArm.rotation.x = -0.35 + Math.abs(Math.sin(t * 4.5)) * 0.95;
      if (forgeEmbers) {
        for (const ember of forgeEmbers) {
          const rise = (t * 1.4 + ember.userData.phase) % 2.4;
          ember.position.y = 0.8 + rise;
          ember.position.x = ember.userData.baseX + Math.sin(t * 3 + ember.userData.phase) * 0.18;
        }
      }
      if (revealStage.visible) {
        showcasePivot.rotation.y = t * 1.35;
        showcasePivot.position.y = 1.45 + Math.sin(t * 2.5) * 0.12;
      }
    }

    for (const decor of this.glbPaintedStages?.values() || []) {
      if (decor.userData.motes) { decor.userData.motes.position.y = Math.sin(t * .9) * .28; decor.userData.motes.rotation.y = t * .075; }
      if (decor.userData.river) decor.userData.river.material.uniforms.time.value=t;
    }

    // Camera framing & subtle sway
    let camX = 0;
    let camY = 4.6;
    let camZ = 13.6;
    let lookX = 0.4;
    let lookY = 0.6;
    let lookZ = -5;

    if (this.currentSceneName === 'battle') {
      camX = -1.0;
      camY = 5.6;
      camZ = 10.0;
      lookX = 0.23;
      lookY = 1.0;
      lookZ = -1.0;
    } else if (this.currentSceneName === 'town') {
      camX = -0.4;
      camY = 3.4;
      camZ = 8.8;
      lookX = 0.6;
      lookY = 1.2;
      lookZ = -1.0;
      if (this.revealActive) {
        this.hero.position.x = -2.8;
        camX = 0.0;
        camY = 3.2;
        camZ = 6.8;
        lookX = 0.0;
        lookY = 1.4;
        lookZ = 1.0;
      }
    } else {
      // Frame hero cleanly above bottom HUD while keeping Rune Portal, Bridge, Castle & Dragon in view
      const portrait = this.camera.aspect < 0.75;
      camX = this.heroPos.x * 0.25 + (portrait ? 1.85 : 2.6) + Math.sin(t * 0.35) * 0.12;
      camY = portrait ? 6.95 : 8.8;
      camZ = 15.5 + (this.heroPos.z - 5.4) * 0.25;
      lookX = 1.9 + this.heroPos.x * 0.2;
      lookY = portrait ? -.80 : .35;
      lookZ = -5;
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      camX += (Math.random() - 0.5) * 0.28;
      camY += (Math.random() - 0.5) * 0.22;
    }

    this.camera.position.lerp(new THREE.Vector3(camX, camY, camZ), Math.min(1, dt * 6));
    this.cameraLookAt.lerp(new THREE.Vector3(lookX, lookY, lookZ), Math.min(1, dt * 6));
    this.camera.lookAt(this.cameraLookAt);
    this.camera.updateMatrixWorld();
    this.hd2dTraveler?.update(this.hero.position,this.camera,this.currentSceneName,dt,this.slashTimer > .12);
  }

  _drawFallback2D() {
    if (!this.ctx2d) return;
    const ctx = this.ctx2d;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    if (this.currentSceneName === 'battle') {
      grad.addColorStop(0, '#141928');
      grad.addColorStop(1, '#2a3347');
    } else if (this.currentSceneName === 'town') {
      grad.addColorStop(0, '#1f2544');
      grad.addColorStop(1, '#3b2b25');
    } else {
      grad.addColorStop(0, '#3e4e82');
      grad.addColorStop(0.55, '#f2aa6b');
      grad.addColorStop(1, '#3b7338');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e7cfa0';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Crownless Voxel Stage (2D Fallback)', w / 2, h * 0.48);
  }

  _startLoop() {
    let last = performance.now();
    const tick = (now) => {
      if (this.disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      if (this.mode === 'webgl') {
        this._animateScene(dt);
        this.renderer.render(this.scene, this.camera);
        if (this.onProjectionUpdate) this.onProjectionUpdate();
      } else {
        this.animTime += dt;
        this._drawFallback2D();
      }
      this._rafId = requestAnimationFrame(tick);
    };
    this._rafId = requestAnimationFrame(tick);
  }

  dispose() {
    this.disposed = true;
    if (this._rafId) cancelAnimationFrame(this._rafId);
    if (this.renderer) this.renderer.dispose();
  }
}
