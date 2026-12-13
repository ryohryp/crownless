// Procedural 3D Voxel Models & Dioramas using Three.js.
// Keeps geometry lightweight via shared unit geometries and cached materials.

export function createVoxelKit(THREE) {
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const materialCache = new Map();

  function getMat(color, opts = {}) {
    const emissive = opts.emissive || 0x000000;
    const emissiveIntensity = opts.emissiveIntensity || 0;
    const roughness = opts.roughness ?? 0.85;
    const metalness = opts.metalness ?? 0.08;
    const transparent = Boolean(opts.transparent);
    const opacity = opts.opacity ?? 1;
    const key = `${color}_${emissive}_${emissiveIntensity}_${roughness}_${metalness}_${transparent}_${opacity}`;
    if (!materialCache.has(key)) {
      materialCache.set(
        key,
        new THREE.MeshStandardMaterial({
          color,
          emissive,
          emissiveIntensity,
          roughness,
          metalness,
          transparent,
          opacity,
        })
      );
    }
    return materialCache.get(key);
  }

  function box(parent, w, h, d, x, y, z, color, opts = {}) {
    const mesh = new THREE.Mesh(unitBox, getMat(color, opts));
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    if (opts.castShadow !== false) mesh.castShadow = true;
    if (opts.receiveShadow !== false) mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  return { unitBox, getMat, box };
}

export function buildWeaponMesh(THREE, kit, visualTier = 'rusty') {
  const group = new THREE.Group();
  const { box } = kit;

  if (visualTier === 'lantern') {
    box(group, 0.14, 0.14, 0.14, 0, 0.1, 0, 0x5d4a36, { metalness: 0.5 });
    box(group, 0.24, 0.34, 0.24, 0, 0.34, 0, 0xffd266, {
      emissive: 0xffaa22,
      emissiveIntensity: 1.4,
    });
    box(group, 0.28, 0.08, 0.28, 0, 0.54, 0, 0x4b3a2b, { metalness: 0.6 });
    return group;
  }

  // Hilt
  box(group, 0.12, 0.36, 0.12, 0, 0.16, 0, 0x4d3322);
  // Pommel
  box(group, 0.18, 0.12, 0.18, 0, -0.04, 0, visualTier === 'dragon' ? 0xf2c249 : 0x7a7f86, {
    metalness: 0.6,
  });

  if (visualTier === 'rusty') {
    box(group, 0.34, 0.1, 0.14, 0, 0.36, 0, 0x6b5a4d, { metalness: 0.35 });
    box(group, 0.14, 0.95, 0.06, 0, 0.88, 0, 0x8f7a6e, { metalness: 0.4, roughness: 0.75 });
  } else if (visualTier === 'iron') {
    box(group, 0.44, 0.1, 0.16, 0, 0.36, 0, 0xb8c2cc, { metalness: 0.7, roughness: 0.35 });
    box(group, 0.16, 1.32, 0.07, 0, 1.06, 0, 0xd8e2ec, { metalness: 0.8, roughness: 0.25 });
  } else if (visualTier === 'rune') {
    box(group, 0.4, 0.12, 0.16, 0, 0.36, 0, 0x637282, { metalness: 0.7 });
    box(group, 0.14, 1.45, 0.1, 0, 1.12, 0, 0x495664, { metalness: 0.65 });
    // Axe head + glowing rune core
    box(group, 0.62, 0.54, 0.1, 0.22, 1.42, 0, 0x9ab0c4, { metalness: 0.75, roughness: 0.3 });
    box(group, 0.2, 0.32, 0.14, 0.22, 1.42, 0, 0x3ae8ff, {
      emissive: 0x1fc8ff,
      emissiveIntensity: 1.5,
    });
  } else {
    // Ancient Dragon Greatsword (古竜の大剣) — gold guard, glowing core, wide serrated blade
    box(group, 0.68, 0.14, 0.2, 0, 0.38, 0, 0xf2c249, { metalness: 0.75, roughness: 0.25 });
    box(group, 0.28, 1.72, 0.09, 0, 1.3, 0, 0xe8eff8, { metalness: 0.82, roughness: 0.2 });
    box(group, 0.12, 1.42, 0.12, 0, 1.24, 0, 0xffcc4d, {
      emissive: 0xff9914,
      emissiveIntensity: 1.1,
    });
    box(group, 0.18, 0.26, 0.09, 0, 2.24, 0, 0xf5f9ff, { metalness: 0.85, roughness: 0.2 });
  }

  return group;
}

export function buildVoxelHero(THREE, kit, weaponTier = 'rusty') {
  const root = new THREE.Group();
  const { box } = kit;

  // Legs / boots
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.22, 0.45, 0);
  box(leftLeg, 0.32, 0.45, 0.34, 0, -0.22, 0, 0x3b271c);
  box(leftLeg, 0.34, 0.18, 0.4, 0, -0.38, 0.04, 0x261810);
  root.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.22, 0.45, 0);
  box(rightLeg, 0.32, 0.45, 0.34, 0, -0.22, 0, 0x3b271c);
  box(rightLeg, 0.34, 0.18, 0.4, 0, -0.38, 0.04, 0x261810);
  root.add(rightLeg);

  // Torso (leather tunic + belt)
  const body = new THREE.Group();
  body.position.set(0, 0.95, 0);
  box(body, 0.82, 0.88, 0.5, 0, 0, 0, 0x5c3e2b);
  box(body, 0.86, 0.16, 0.54, 0, -0.26, 0, 0x302117);
  box(body, 0.18, 0.18, 0.56, 0, -0.26, 0, 0xd8a83e, { metalness: 0.6 });
  root.add(body);

  // Crimson Cloak with white/cream emblem crest on back (-Z side when facing +Z, or +Z depending on orientation)
  // Let's make hero face +Z (eyes on +Z, cloak on -Z)
  const cloak = new THREE.Group();
  cloak.position.set(0, 1.15, -0.32);
  box(cloak, 0.96, 0.26, 0.24, 0, 0.18, 0.08, 0x9b2d23);
  box(cloak, 0.92, 0.92, 0.14, 0, -0.34, -0.06, 0xa83226);
  // White V-crest emblem on back of cloak
  box(cloak, 0.16, 0.34, 0.06, -0.18, -0.3, -0.12, 0xf2e6cc);
  box(cloak, 0.16, 0.34, 0.06, 0.18, -0.3, -0.12, 0xf2e6cc);
  box(cloak, 0.22, 0.2, 0.06, 0, -0.46, -0.12, 0xf2e6cc);
  root.add(cloak);

  // Head + spiky blonde hair
  const head = new THREE.Group();
  head.position.set(0, 1.84, 0);
  box(head, 0.82, 0.8, 0.8, 0, 0, 0, 0xf4c7a1);
  // Eyes on +Z
  box(head, 0.12, 0.16, 0.06, -0.18, -0.02, 0.4, 0x222633);
  box(head, 0.12, 0.16, 0.06, 0.18, -0.02, 0.4, 0x222633);
  // Blonde voxel hair helmet & spikes
  box(head, 0.9, 0.28, 0.88, 0, 0.36, -0.02, 0xf2c14e);
  box(head, 0.9, 0.68, 0.24, 0, 0.1, -0.34, 0xe5b13a);
  box(head, 0.16, 0.48, 0.66, -0.42, 0.16, -0.06, 0xe5b13a);
  box(head, 0.16, 0.48, 0.66, 0.42, 0.16, -0.06, 0xe5b13a);
  // Spiky crown tufts
  box(head, 0.24, 0.26, 0.24, -0.22, 0.56, 0.12, 0xf7cf66);
  box(head, 0.26, 0.3, 0.26, 0.1, 0.58, -0.04, 0xf2c14e);
  box(head, 0.22, 0.22, 0.22, 0.28, 0.52, 0.18, 0xf7cf66);
  box(head, 0.22, 0.22, 0.22, -0.08, 0.52, 0.3, 0xf7cf66);
  root.add(head);

  // Arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.56, 1.24, 0);
  box(leftArm, 0.26, 0.62, 0.26, 0, -0.24, 0, 0x6e4a34);
  box(leftArm, 0.24, 0.2, 0.24, 0, -0.58, 0, 0xf4c7a1);
  root.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.56, 1.24, 0);
  box(rightArm, 0.26, 0.62, 0.26, 0, -0.24, 0, 0x6e4a34);
  box(rightArm, 0.24, 0.2, 0.24, 0, -0.58, 0, 0xf4c7a1);

  const weaponAnchor = new THREE.Group();
  weaponAnchor.position.set(0.06, -0.56, 0.16);
  weaponAnchor.rotation.x = Math.PI * 0.42;
  weaponAnchor.add(buildWeaponMesh(THREE, kit, weaponTier));
  rightArm.add(weaponAnchor);
  root.add(rightArm);

  root.userData = { leftLeg, rightLeg, leftArm, rightArm, cloak, head, weaponAnchor };
  return root;
}

export function setHeroWeaponTier(THREE, kit, heroGroup, weaponTier) {
  const anchor = heroGroup?.userData?.weaponAnchor;
  if (!anchor) return;
  while (anchor.children.length > 0) {
    anchor.remove(anchor.children[0]);
  }
  anchor.add(buildWeaponMesh(THREE, kit, weaponTier));
}

export function buildOverlookWorld(THREE, kit) {
  const root = new THREE.Group();
  const { box } = kit;

  // Sunset Sky Gradient Backdrop Plane + Glowing Sun Disc
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 4;
  skyCanvas.height = 256;
  const sctx = skyCanvas.getContext('2d');
  if (sctx) {
    const grad = sctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, '#2c3d72');
    grad.addColorStop(0.36, '#5c5c8a');
    grad.addColorStop(0.64, '#d97b62');
    grad.addColorStop(0.84, '#ffbf73');
    grad.addColorStop(1.0, '#ffe69e');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 4, 256);
  }
  const skyTex = new THREE.CanvasTexture(skyCanvas);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const skyPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(160, 76),
    new THREE.MeshBasicMaterial({ map: skyTex, fog: false, depthWrite: false })
  );
  skyPlane.position.set(0, 20, -48);
  root.add(skyPlane);

  // Warm sunset orb behind the left-center mountains
  const sunOrb = new THREE.Mesh(
    new THREE.CircleGeometry(6.5, 24),
    new THREE.MeshBasicMaterial({ color: 0xffe4a3, fog: false, transparent: true, opacity: 0.85 })
  );
  sunOrb.position.set(-14, 15.5, -46);
  root.add(sunOrb);

  // Foreground grassy cliff plateau where hero stands
  box(root, 15, 3, 12, -1, -1.5, 5, 0x4ea644);
  box(root, 15, 7, 12, -1, -6.5, 5, 0x6b4e39);
  // Terraced grass lip & rocks
  box(root, 5, 1.2, 4, -5.5, 0.4, 3.2, 0x5bb84f);
  box(root, 3.2, 0.8, 3.5, 4.2, 0.2, 6.2, 0x45943c);
  // Stepping stone path leading from portal toward overlook
  for (let i = 0; i < 6; i++) {
    box(root, 1.2, 0.16, 1.0, -3.8 + i * 0.95, 0.08, 3.4 + Math.sin(i) * 0.5, 0xa8a39a);
  }
  // Wildflowers (pink, yellow, white)
  const flowerColors = [0xff7eb3, 0xffd95c, 0xfff5e4, 0xff85a1];
  const flowerPos = [
    [-2.4, 0.2, 7.6], [-1.8, 0.2, 8.2], [2.4, 0.65, 6.8], [3.1, 0.65, 7.4],
    [-4.6, 1.1, 4.6], [1.2, 0.2, 8.6], [4.9, 0.65, 5.2], [-3.2, 0.2, 6.5],
  ];
  flowerPos.forEach(([fx, fy, fz], idx) => {
    box(root, 0.22, 0.22, 0.22, fx, fy, fz, flowerColors[idx % flowerColors.length]);
    box(root, 0.12, 0.14, 0.12, fx, fy - 0.12, fz, 0x3b7d31);
  });

  // Left Foreground: Ancient Stone Rune Portal Arch
  const portal = new THREE.Group();
  portal.position.set(-4.8, 1.0, 3.2);
  portal.rotation.y = 0.55;
  // Stone base & pillars
  box(portal, 3.8, 0.5, 1.4, 0, 0.25, 0, 0x7b7e7c);
  box(portal, 0.85, 3.4, 0.9, -1.25, 2.0, 0, 0x8e918e);
  box(portal, 0.85, 3.4, 0.9, 1.25, 2.0, 0, 0x828582);
  // Arch top blocks
  box(portal, 3.5, 0.8, 1.0, 0, 3.9, 0, 0x919490);
  box(portal, 2.1, 0.55, 0.95, 0, 4.45, 0, 0x7a7e7b);
  // Moss accents on arch
  box(portal, 0.7, 0.4, 0.95, -1.1, 4.15, 0.05, 0x4c9442);
  box(portal, 0.8, 0.35, 0.95, 0.9, 4.25, -0.05, 0x4c9442);
  // Glowing Cyan Rune Core
  const runeCore = new THREE.Group();
  runeCore.position.set(0, 2.25, 0);
  box(runeCore, 0.75, 0.75, 0.18, 0, 0, 0, 0x38e8ff, {
    emissive: 0x16b8ff,
    emissiveIntensity: 2.0,
    transparent: true,
    opacity: 0.92,
  });
  box(runeCore, 0.2, 1.65, 0.12, 0, 0, 0, 0x7df3ff, {
    emissive: 0x38e8ff,
    emissiveIntensity: 2.2,
  });
  box(runeCore, 1.35, 0.2, 0.12, 0, 0, 0, 0x7df3ff, {
    emissive: 0x38e8ff,
    emissiveIntensity: 2.2,
  });
  portal.add(runeCore);
  root.add(portal);

  // Midground: Deep Turquoise River & Valley
  box(root, 64, 1, 34, 0, -6.2, -14, 0x1e6ea8, { roughness: 0.25, metalness: 0.2 });
  // Lower cliff flanking left/right
  box(root, 18, 11, 18, -17, -2.5, -10, 0x624a38);
  box(root, 18, 2, 18, -17, 3.5, -10, 0x47953e);
  box(root, 20, 11, 20, 17, -2.5, -11, 0x624a38);
  box(root, 20, 2, 20, 17, 3.5, -11, 0x47953e);

  // Multi-Arch Stone Bridge spanning the valley
  const bridge = new THREE.Group();
  bridge.position.set(0, -1.5, -12);
  box(bridge, 26, 1.1, 3.2, 0, 3.2, 0, 0x9b978d);
  box(bridge, 26, 0.55, 0.35, 0, 3.9, 1.4, 0x827e76);
  box(bridge, 26, 0.55, 0.35, 0, 3.9, -1.4, 0x827e76);
  for (let i = -2; i <= 2; i++) {
    box(bridge, 1.6, 7.6, 3.1, i * 4.8, -1.0, 0, 0x7c7870);
  }
  root.add(bridge);

  // Waterfall pouring off the midground cliff into the river
  box(root, 4.2, 6.2, 1.2, 2.2, -3.2, -5.2, 0x5bd4f2, {
    emissive: 0x1a7aa8,
    emissiveIntensity: 0.35,
  });
  const waterDrops = [];
  for (let i = 0; i < 14; i++) {
    const drop = box(
      root,
      0.55,
      0.85,
      0.55,
      0.7 + (i % 4) * 0.95,
      -0.6 - (i * 0.42),
      -4.5,
      i % 2 === 0 ? 0xe0fbff : 0x82ebff,
      { emissive: 0x3ec4e8, emissiveIntensity: 0.45 }
    );
    drop.userData = { baseY: -0.5, speed: 3.5 + (i % 3) * 0.8, phase: i * 0.45 };
    waterDrops.push(drop);
  }

  // Voxel Trees scattered on cliffs
  function addVoxelTree(tx, ty, tz, scale = 1) {
    const t = new THREE.Group();
    t.position.set(tx, ty, tz);
    t.scale.setScalar(scale);
    box(t, 0.65, 1.8, 0.65, 0, 0.9, 0, 0x6b472b);
    box(t, 2.2, 1.3, 2.2, 0, 2.1, 0, 0x367d33);
    box(t, 1.7, 1.1, 1.7, 0, 3.0, 0, 0x4ca142);
    box(t, 1.0, 0.7, 1.0, 0, 3.7, 0, 0x62b84f);
    root.add(t);
  }
  addVoxelTree(-6.2, 0.8, 0.4, 1.05);
  addVoxelTree(6.2, 0.2, 4.2, 1.1);
  addVoxelTree(-11.5, 4.5, -9, 1.35);
  addVoxelTree(12.2, 4.5, -8.5, 1.35);
  addVoxelTree(14.8, 4.5, -14, 1.25);

  // Far Background: Cliffside Medieval Voxel Castle
  const castle = new THREE.Group();
  castle.position.set(7.5, 4.5, -24);
  // Castle cliff pedestal
  box(castle, 14, 12, 10, 0, -6.5, 0, 0x735b49);
  box(castle, 14.4, 1.5, 10.4, 0, 0.2, 0, 0x4c9742);
  // Keep walls
  box(castle, 9.5, 4.8, 6.2, 0, 3.2, 0, 0xd8cfc0);
  // Central tall keep & red spire
  box(castle, 3.6, 8.2, 3.6, 0, 5.2, -0.4, 0xe2dacb);
  box(castle, 4.2, 1.8, 4.2, 0, 9.8, -0.4, 0xc94b36);
  box(castle, 2.6, 1.8, 2.6, 0, 11.4, -0.4, 0xb83c28);
  box(castle, 1.1, 1.6, 1.1, 0, 12.8, -0.4, 0xc94b36);
  // Flagpole & gold banner
  box(castle, 0.2, 1.8, 0.2, 0, 14.2, -0.4, 0xead17c);
  box(castle, 1.2, 0.65, 0.14, 0.6, 14.6, -0.4, 0xe8b938);
  // Side towers
  for (const sx of [-4.4, 4.4]) {
    box(castle, 2.4, 6.4, 2.4, sx, 4.2, 1.6, 0xd4cab8);
    box(castle, 2.9, 1.5, 2.9, sx, 7.9, 1.6, 0xc94b36);
    box(castle, 1.5, 1.3, 1.5, sx, 9.1, 1.6, 0xb83c28);
  }
  root.add(castle);

  // Far Snow-Capped Mountain Peaks
  function addMountain(mx, mz, w, h) {
    const m = new THREE.Group();
    m.position.set(mx, 0, mz);
    box(m, w, h * 0.65, w * 0.8, 0, h * 0.3, 0, 0x627394);
    box(m, w * 0.66, h * 0.35, w * 0.56, 0, h * 0.72, 0, 0x7789ab);
    box(m, w * 0.42, h * 0.24, w * 0.38, 0, h * 0.92, 0, 0xeff4fc);
    root.add(m);
  }
  addMountain(-11, -34, 14, 18);
  addMountain(-24, -30, 12, 14);
  addMountain(22, -32, 15, 16);

  // Flying Voxel Dragon silhouette in the sunset sky
  const dragon = new THREE.Group();
  dragon.position.set(-7, 11.5, -22);
  box(dragon, 1.1, 0.9, 2.8, 0, 0, 0, 0x3b3545);
  box(dragon, 0.7, 0.7, 1.4, 0, 0.35, 1.7, 0x494154); // head/neck
  box(dragon, 0.5, 0.4, 2.2, 0, -0.1, -2.2, 0x342f3d); // tail
  const leftWing = new THREE.Group();
  leftWing.position.set(-0.6, 0.25, 0.2);
  box(leftWing, 3.2, 0.18, 1.6, -1.6, 0.1, 0, 0x463d52);
  dragon.add(leftWing);
  const rightWing = new THREE.Group();
  rightWing.position.set(0.6, 0.25, 0.2);
  box(rightWing, 3.2, 0.18, 1.6, 1.6, 0.1, 0, 0x463d52);
  dragon.add(rightWing);
  root.add(dragon);

  root.userData = { runeCore, waterDrops, dragon, leftWing, rightWing };
  return root;
}

export function buildGuardianMesh(THREE, kit, guardianId = 'ruin_guardian') {
  const g = new THREE.Group();
  const { box } = kit;

  const isWyvern = guardianId === 'ancient_wyvern';
  const isColossus = guardianId === 'citadel_colossus';

  const primary = isWyvern ? 0x7d343b : isColossus ? 0xe6dfd1 : 0x9b9082;
  const secondary = isWyvern ? 0x4d222b : isColossus ? 0xb5a890 : 0x6f665b;
  const glow = isWyvern ? 0xff8833 : isColossus ? 0xffe066 : 0x52ebff;

  // Legs
  box(g, 0.75, 1.2, 0.75, -0.68, 0.6, 0, secondary);
  box(g, 0.75, 1.2, 0.75, 0.68, 0.6, 0, secondary);

  // Heavy Torso
  const torso = new THREE.Group();
  torso.position.set(0, 2.0, 0);
  box(torso, 2.1, 1.65, 1.35, 0, 0, 0, primary);
  box(torso, 1.2, 0.75, 1.42, 0, 0.15, 0, secondary);
  // Glowing Core Rune on chest
  box(torso, 0.45, 0.45, 1.48, 0, 0.15, 0, glow, {
    emissive: glow,
    emissiveIntensity: 1.8,
  });

  // Head
  box(torso, 0.95, 0.85, 0.95, 0, 1.22, 0.15, primary);
  box(torso, 0.2, 0.18, 0.1, -0.22, 1.24, 0.64, glow, {
    emissive: glow,
    emissiveIntensity: 2.2,
  });
  box(torso, 0.2, 0.18, 0.1, 0.22, 1.24, 0.64, glow, {
    emissive: glow,
    emissiveIntensity: 2.2,
  });

  if (isWyvern) {
    box(torso, 3.8, 0.22, 1.3, 0, 0.5, -0.8, 0x451c22);
  }

  // Left & Right articulated Boulder Arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-1.5, 0.45, 0);
  box(leftArm, 0.85, 1.0, 0.85, 0, -0.1, 0, primary);
  box(leftArm, 0.95, 1.1, 0.95, 0, -1.05, 0.15, secondary);
  torso.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(1.5, 0.45, 0);
  box(rightArm, 0.85, 1.0, 0.85, 0, -0.1, 0, primary);
  box(rightArm, 0.95, 1.1, 0.95, 0, -1.05, 0.15, secondary);
  torso.add(rightArm);

  g.add(torso);
  g.userData = { torso, leftArm, rightArm };
  return g;
}

export function buildDungeonArena(THREE, kit, guardianId = 'ruin_guardian') {
  const root = new THREE.Group();
  const { box } = kit;

  // Stone block dungeon floor
  box(root, 18, 1, 16, 0, -0.5, 0, 0x2f3542);
  for (let x = -6; x <= 6; x += 3) {
    for (let z = -5; z <= 5; z += 3) {
      box(root, 2.7, 0.12, 2.7, x, 0.04, z, (x + z) % 2 === 0 ? 0x3b4252 : 0x333a48);
    }
  }

  // Back ruin wall with glowing blue rune glyph
  box(root, 18, 8, 1.2, 0, 4, -7.2, 0x262b38);
  box(root, 1.6, 2.4, 0.2, 4.2, 3.6, -6.5, 0x2fc8ff, {
    emissive: 0x16a8ff,
    emissiveIntensity: 1.5,
  });
  box(root, 1.6, 2.4, 0.2, -4.4, 3.8, -6.5, 0x2fc8ff, {
    emissive: 0x16a8ff,
    emissiveIntensity: 1.2,
  });

  // Left & Right Stone Pillars + Cyan Crystals
  for (const px of [-5.8, 5.8]) {
    box(root, 1.6, 6.2, 1.6, px, 3.1, -3.8, 0x454c5c);
    box(root, 2.0, 0.5, 2.0, px, 0.25, -3.8, 0x555d6e);
    box(root, 0.45, 0.95, 0.45, px + (px < 0 ? 0.9 : -0.9), 0.55, -2.5, 0x38e8ff, {
      emissive: 0x1bb8ff,
      emissiveIntensity: 1.8,
    });
  }

  // Guardian Boss
  const guardian = buildGuardianMesh(THREE, kit, guardianId);
  guardian.position.set(1.8, 0, -2.2);
  guardian.rotation.y = -0.38;
  root.add(guardian);

  // Cyan Crescent Slash VFX (hidden until attack)
  const slashGeo = new THREE.TorusGeometry(1.7, 0.11, 8, 24, Math.PI * 0.85);
  const slashMat = new THREE.MeshBasicMaterial({
    color: 0x7ef2ff,
    transparent: true,
    opacity: 0,
  });
  const slashArc = new THREE.Mesh(slashGeo, slashMat);
  slashArc.position.set(1.0, 1.8, -1.0);
  slashArc.rotation.set(0.4, 0.3, -0.5);
  root.add(slashArc);

  root.userData = { guardian, slashArc, slashMat };
  return root;
}

export function buildTownForgeWorld(THREE, kit) {
  const root = new THREE.Group();
  const { box } = kit;

  // Cobblestone square
  box(root, 20, 1, 16, 0, -0.5, 0, 0x3b3d4a);
  for (let x = -6; x <= 6; x += 2) {
    for (let z = -4; z <= 5; z += 2) {
      box(root, 1.7, 0.08, 1.7, x, 0.02, z, (x + z) % 4 === 0 ? 0x4f5261 : 0x444756);
    }
  }

  // Left & Back Timber-framed Medieval Houses
  function addHouse(hx, hz, rotY = 0) {
    const h = new THREE.Group();
    h.position.set(hx, 0, hz);
    h.rotation.y = rotY;
    box(h, 4.4, 3.6, 4.0, 0, 1.8, 0, 0xd1bfa3);
    box(h, 4.6, 0.35, 4.2, 0, 3.55, 0, 0x523624);
    box(h, 5.0, 1.8, 4.4, 0, 4.5, 0, 0x3f4e6b);
    // Warm lit windows
    box(h, 0.9, 0.9, 0.15, -1.0, 1.9, 2.02, 0xffc65c, {
      emissive: 0xff9b26,
      emissiveIntensity: 1.5,
    });
    box(h, 0.9, 0.9, 0.15, 1.0, 1.9, 2.02, 0xffc65c, {
      emissive: 0xff9b26,
      emissiveIntensity: 1.5,
    });
    // Blue heraldic banner
    box(h, 0.75, 1.6, 0.1, 0, 2.2, 2.08, 0x264b8a);
    box(h, 0.22, 1.0, 0.14, 0, 2.2, 2.1, 0xf2e8cf);
    box(h, 0.55, 0.22, 0.14, 0, 2.4, 2.1, 0xf2e8cf);
    root.add(h);
  }
  addHouse(-5.6, -2.5, 0.45);
  addHouse(-0.4, -5.2, 0);

  // Right: Blacksmith Forge Hearth + Anvil + Smith NPC
  const forge = new THREE.Group();
  forge.position.set(4.5, 0, -1.8);
  forge.rotation.y = -0.35;
  box(forge, 4.2, 3.8, 3.2, 0, 1.9, 0, 0x59534d); // stone chimney
  box(forge, 4.6, 1.2, 3.6, 0, 4.2, 0, 0x3f4e6b); // roof
  // Glowing hearth embers
  const fire = box(forge, 1.7, 1.2, 0.7, 0, 1.0, 1.35, 0xff6e1a, {
    emissive: 0xff5500,
    emissiveIntensity: 2.4,
  });
  // Anvil in front
  box(forge, 1.1, 0.55, 0.65, -1.1, 0.55, 2.5, 0x2e323b, { metalness: 0.7 });
  box(forge, 0.7, 0.35, 0.5, -1.1, 0.18, 2.5, 0x453224);

  // Blacksmith NPC behind anvil
  const smith = new THREE.Group();
  smith.position.set(-1.1, 0, 1.35);
  box(smith, 0.75, 0.9, 0.48, 0, 0.95, 0, 0x3b3532); // apron
  box(smith, 0.74, 0.72, 0.74, 0, 1.82, 0, 0xebb995); // head
  box(smith, 0.78, 0.3, 0.78, 0, 2.15, 0, 0x2b211a); // hair
  const hammerArm = new THREE.Group();
  hammerArm.position.set(0.52, 1.25, 0.1);
  box(hammerArm, 0.24, 0.55, 0.24, 0, -0.2, 0.15, 0xebb995);
  box(hammerArm, 0.12, 0.12, 0.6, 0, -0.45, 0.35, 0x6b472b);
  box(hammerArm, 0.28, 0.28, 0.32, 0, -0.45, 0.65, 0x8a939e, { metalness: 0.7 });
  smith.add(hammerArm);
  forge.add(smith);
  root.add(forge);

  // Glowing Street Lanterns
  for (const [lx, lz] of [[-2.5, 1.8], [1.4, -2.5]]) {
    box(root, 0.16, 2.4, 0.16, lx, 1.2, lz, 0x3a2a1d);
    box(root, 0.36, 0.42, 0.36, lx, 2.45, lz, 0xffcc55, {
      emissive: 0xff9f1a,
      emissiveIntensity: 1.8,
    });
  }

  // Golden Beam & Treasure Chest for Forge Reveal mode
  const revealStage = new THREE.Group();
  revealStage.visible = false;
  revealStage.position.set(0, 0, 1.2);
  const beam = box(revealStage, 1.4, 10, 1.4, 0, 5, 0, 0xffe07a, {
    emissive: 0xffb82e,
    emissiveIntensity: 1.8,
    transparent: true,
    opacity: 0.36,
    castShadow: false,
  });
  // Treasure chest to the left
  box(revealStage, 1.3, 0.85, 0.9, -2.1, 0.45, -0.3, 0x6b4226);
  box(revealStage, 1.36, 0.16, 0.96, -2.1, 0.88, -0.3, 0xd8a83e, { metalness: 0.6 });
  const showcasePivot = new THREE.Group();
  showcasePivot.position.set(0, 1.45, 0);
  revealStage.add(showcasePivot);
  root.add(revealStage);

  root.userData = { fire, hammerArm, revealStage, beam, showcasePivot };
  return root;
}
