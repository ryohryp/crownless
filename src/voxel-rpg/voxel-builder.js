// Procedural Fine-Grained 3D Voxel Models & Dioramas using Three.js.
// Combines crisp nearest-neighbor pixel-voxel textures (world-scaled UVs)
// with multi-part micro-voxel silhouettes for rich 3D pixel-art fidelity.

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makePixelCanvas(size, drawFn) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) drawFn(ctx, size);
  return canvas;
}

export function createVoxelTextures(THREE) {
  const textures = {};

  function buildTex(name, size, seed, painter) {
    const rng = mulberry32(seed);
    const canvas = makePixelCanvas(size, (ctx, s) => painter(ctx, s, rng));
    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestMipmapLinearFilter;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = true;
    textures[name] = tex;
  }

  // Lush pixel grass top
  buildTex('grassTop', 32, 101, (ctx, s, rng) => {
    // Cluster tones in patches; single bright grass pixels should be highlights, not noise.
    const palette = ['#51684a', '#64784e', '#778655', '#87945b', '#9a9e65'];
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const wave = Math.sin(x * Math.PI / 8) * .6 + Math.cos(y * Math.PI / 8 + x * Math.PI / 16) * .7;
        const tone = Math.round(2 + wave + (rng() - .5) * 1.2);
        ctx.fillStyle = palette[Math.max(0, Math.min(4, tone))];
        ctx.fillRect(x, y, 1, 1);
      }
    }
    ctx.fillStyle = '#a1a76a';
    for (let i = 0; i < 22; i++) {
      ctx.fillRect(Math.floor(rng() * s), Math.floor(rng() * s), 1, 1);
    }
  });

  // Stratified earthy cliff rock / dirt
  buildTex('cliffDirt', 16, 202, (ctx, s, rng) => {
    const palette = ['#6d625b', '#776b63', '#605650', '#807369', '#554b48'];
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const band = ((y >> 2) + Math.floor(rng() * 2)) % palette.length;
        ctx.fillStyle = palette[band];
        ctx.fillRect(x, y, 1, 1);
      }
    }
    // Embedded pebble pixels
    ctx.fillStyle = '#8b847a';
    for (let i = 0; i < 12; i++) {
      ctx.fillRect(Math.floor(rng() * (s - 1)), Math.floor(rng() * (s - 1)), 2, 1);
    }
  });

  // Medieval stone brick courses
  buildTex('stoneBrick', 16, 303, (ctx, s, rng) => {
    ctx.fillStyle = '#6c6b66';
    ctx.fillRect(0, 0, s, s);
    const tones = ['#9c9a92', '#8f8d85', '#a8a59c', '#828079'];
    for (let row = 0; row < 4; row++) {
      const y = row * 4;
      const offset = (row % 2) * 4;
      for (let col = -1; col < 3; col++) {
        const x = col * 8 + offset;
        ctx.fillStyle = tones[Math.floor(rng() * tones.length)];
        ctx.fillRect(x + 1, y + 1, 7, 3);
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(x + 1, y + 1, 7, 1);
      }
    }
  });

  // Ancient mossy dungeon/portal stone
  buildTex('mossyStone', 16, 404, (ctx, s, rng) => {
    ctx.fillStyle = '#3c424f';
    ctx.fillRect(0, 0, s, s);
    const tones = ['#5a6273', '#4f5766', '#677082', '#454c59'];
    for (let row = 0; row < 4; row++) {
      const y = row * 4;
      const offset = (row % 2) * 4;
      for (let col = -1; col < 3; col++) {
        const x = col * 8 + offset;
        ctx.fillStyle = tones[Math.floor(rng() * tones.length)];
        ctx.fillRect(x + 1, y + 1, 7, 3);
      }
    }
    // Moss & damp specks
    ctx.fillStyle = '#487a49';
    for (let i = 0; i < 16; i++) {
      ctx.fillRect(Math.floor(rng() * s), Math.floor(rng() * s), 1, 1);
    }
  });

  // Craggy Ruin Guardian stone armor
  buildTex('golemStone', 16, 505, (ctx, s, rng) => {
    const tones = ['#847c71', '#756e64', '#948b7f', '#665f56', '#a3998c'];
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        ctx.fillStyle = tones[Math.floor(rng() * tones.length)];
        ctx.fillRect(x, y, 1, 1);
      }
    }
    // Chiseled block seam
    ctx.fillStyle = '#49433d';
    ctx.fillRect(0, 7, s, 1);
    ctx.fillRect(7, 0, 1, s);
    ctx.fillStyle = '#52d6f5';
    ctx.fillRect(3, 7, 2, 1);
    ctx.fillRect(7, 11, 1, 2);
  });

  // Terracotta red roof tiles
  buildTex('redRoofTile', 16, 606, (ctx, s, rng) => {
    const tones = ['#c94c38', '#b83e2c', '#d85b44', '#a63626'];
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const tile = (Math.floor(x / 2) + Math.floor(y / 3)) % 2;
        ctx.fillStyle = tones[(tile + Math.floor(rng() * 2)) % tones.length];
        ctx.fillRect(x, y, 1, 1);
      }
      if (y % 4 === 3) {
        ctx.fillStyle = '#7e2519';
        ctx.fillRect(0, y, s, 1);
      }
    }
  });

  // Dappled pixel tree foliage
  buildTex('foliage', 16, 707, (ctx, s, rng) => {
    const tones = ['#398034', '#489b3f', '#5bb84d', '#2d682a', '#6fcf5a'];
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        ctx.fillStyle = tones[Math.floor(rng() * tones.length)];
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });

  // Sparkling turquoise river water
  buildTex('water', 16, 808, (ctx, s, rng) => {
    const tones = ['#1f73ab', '#2885c2', '#359cd9', '#196294'];
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        ctx.fillStyle = tones[Math.floor(rng() * tones.length)];
        ctx.fillRect(x, y, 1, 1);
      }
    }
    ctx.fillStyle = '#8ee7ff';
    for (let i = 0; i < 10; i++) {
      ctx.fillRect(Math.floor(rng() * (s - 2)), Math.floor(rng() * s), 3, 1);
    }
  });

  // Twilight cobblestone street
  buildTex('cobble', 16, 909, (ctx, s, rng) => {
    ctx.fillStyle = '#2c2f3b';
    ctx.fillRect(0, 0, s, s);
    const tones = ['#4a4e5e', '#565a6b', '#3f4352', '#626678'];
    for (let y = 0; y < s; y += 4) {
      for (let x = 0; x < s; x += 4) {
        const jx = (y / 4) % 2 === 0 ? 0 : 2;
        ctx.fillStyle = tones[Math.floor(rng() * tones.length)];
        ctx.fillRect((x + jx) % s, y, 3, 3);
      }
    }
  });

  // Tudor timber-framed plaster wall
  buildTex('timberWall', 16, 1010, (ctx, s, rng) => {
    const plaster = ['#d4c2a4', '#cab798', '#decdae'];
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        ctx.fillStyle = plaster[Math.floor(rng() * plaster.length)];
        ctx.fillRect(x, y, 1, 1);
      }
    }
    ctx.fillStyle = '#523724';
    ctx.fillRect(0, 0, s, 2);
    ctx.fillRect(0, s - 2, s, 2);
    ctx.fillRect(0, 0, 2, s);
    ctx.fillRect(s - 2, 0, 2, s);
    ctx.fillRect(7, 0, 2, s);
  });

  // Mountain slate & snow cap
  buildTex('mountainSlate', 16, 1111, (ctx, s, rng) => {
    const tones = ['#5c6d8f', '#6b7d9e', '#4f5e7d', '#7a8cad'];
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        ctx.fillStyle = tones[Math.floor(rng() * tones.length)];
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });

  buildTex('snowCap', 16, 1212, (ctx, s, rng) => {
    const tones = ['#edf3fc', '#dfe9f7', '#ffffff', '#cfdcf0'];
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        ctx.fillStyle = tones[Math.floor(rng() * tones.length)];
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });

  // Wood plank / treasure chest
  buildTex('woodCrate', 16, 1313, (ctx, s, rng) => {
    const tones = ['#6e4527', '#7d4f2d', '#5c381f', '#8a5934'];
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        ctx.fillStyle = y % 4 === 0 ? '#422816' : tones[Math.floor(rng() * tones.length)];
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });

  return textures;
}

export function createVoxelKit(THREE) {
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const textures = createVoxelTextures(THREE);
  const materialCache = new Map();
  const geoCache = new Map();

  function getMat(color, opts = {}) {
    const texName = opts.tex || '';
    const emissive = opts.emissive || 0x000000;
    const emissiveIntensity = opts.emissiveIntensity || 0;
    const roughness = opts.roughness ?? 0.84;
    const metalness = opts.metalness ?? 0.08;
    const transparent = Boolean(opts.transparent);
    const opacity = opts.opacity ?? 1;
    const key = `${texName}_${color}_${emissive}_${emissiveIntensity}_${roughness}_${metalness}_${transparent}_${opacity}`;
    if (!materialCache.has(key)) {
      const matOpts = {
        color: texName && color == null ? 0xffffff : color,
        emissive,
        emissiveIntensity,
        roughness,
        metalness,
        transparent,
        opacity,
      };
      if (texName && textures[texName]) {
        matOpts.map = textures[texName];
      }
      materialCache.set(key, new THREE.MeshStandardMaterial(matOpts));
    }
    return materialCache.get(key);
  }

  function getScaledBoxGeo(w, h, d, tileSize) {
    const key = `${w.toFixed(2)}_${h.toFixed(2)}_${d.toFixed(2)}_${tileSize}`;
    if (geoCache.has(key)) return geoCache.get(key);
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const uv = geo.attributes.uv;
    // BoxGeometry face order: +X (d,h), -X (d,h), +Y (w,d), -Y (w,d), +Z (w,h), -Z (w,h)
    const faceDims = [
      [d, h],
      [d, h],
      [w, d],
      [w, d],
      [w, h],
      [w, h],
    ];
    for (let f = 0; f < 6; f++) {
      const [uLen, vLen] = faceDims[f];
      const uScale = Math.max(0.25, uLen / tileSize);
      const vScale = Math.max(0.25, vLen / tileSize);
      for (let v = 0; v < 4; v++) {
        const idx = f * 4 + v;
        uv.setXY(idx, uv.getX(idx) * uScale, uv.getY(idx) * vScale);
      }
    }
    uv.needsUpdate = true;
    geoCache.set(key, geo);
    return geo;
  }

  function box(parent, w, h, d, x, y, z, color, opts = {}) {
    const geo = opts.tex ? getScaledBoxGeo(w, h, d, opts.tileSize || 2.0) : unitBox;
    const matColor = opts.tex ? opts.tint ?? 0xffffff : color;
    const mesh = new THREE.Mesh(geo, getMat(matColor, opts));
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    if (opts.castShadow !== false) mesh.castShadow = true;
    if (opts.receiveShadow !== false) mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  return { unitBox, textures, getMat, box };
}

export function buildWeaponMesh(THREE, kit, visualTier = 'rusty') {
  const group = new THREE.Group();
  const { box } = kit;

  if (visualTier === 'lantern') {
    box(group, 0.14, 0.12, 0.14, 0, 0.08, 0, 0x5d4a36, { metalness: 0.5 });
    box(group, 0.22, 0.34, 0.22, 0, 0.32, 0, 0xffd266, {
      emissive: 0xffaa22,
      emissiveIntensity: 1.5,
    });
    box(group, 0.28, 0.08, 0.28, 0, 0.52, 0, 0x4b3a2b, { metalness: 0.6 });
    box(group, 0.12, 0.1, 0.12, 0, 0.6, 0, 0x7a654f, { metalness: 0.6 });
    return group;
  }

  // Grip & Pommel
  box(group, 0.1, 0.34, 0.1, 0, 0.16, 0, 0x4d3322);
  box(group, 0.16, 0.1, 0.16, 0, -0.04, 0, visualTier === 'dragon' ? 0xf2c249 : 0x7a7f86, {
    metalness: 0.65,
  });

  if (visualTier === 'rusty') {
    box(group, 0.32, 0.08, 0.12, 0, 0.36, 0, 0x6b5a4d, { metalness: 0.35 });
    box(group, 0.13, 0.88, 0.05, 0, 0.84, 0, 0x8f7a6e, { metalness: 0.4, roughness: 0.72 });
    box(group, 0.08, 0.14, 0.05, 0, 1.32, 0, 0x9b8679, { metalness: 0.4 });
  } else if (visualTier === 'iron') {
    box(group, 0.46, 0.09, 0.14, 0, 0.36, 0, 0xb8c2cc, { metalness: 0.72, roughness: 0.32 });
    box(group, 0.15, 1.24, 0.06, 0, 1.02, 0, 0xdbe5ef, { metalness: 0.82, roughness: 0.24 });
    box(group, 0.07, 1.05, 0.08, 0, 0.96, 0, 0x9cb0c4, { metalness: 0.75 });
    box(group, 0.09, 0.18, 0.06, 0, 1.72, 0, 0xeef6ff, { metalness: 0.85 });
  } else if (visualTier === 'rune') {
    box(group, 0.38, 0.1, 0.14, 0, 0.36, 0, 0x637282, { metalness: 0.7 });
    box(group, 0.12, 1.48, 0.09, 0, 1.12, 0, 0x495664, { metalness: 0.65 });
    // Sculpted double-bevel axe head
    box(group, 0.52, 0.48, 0.09, 0.22, 1.42, 0, 0x9ab0c4, { metalness: 0.78, roughness: 0.28 });
    box(group, 0.14, 0.62, 0.06, 0.46, 1.42, 0, 0xd8ebff, { metalness: 0.85 });
    box(group, 0.18, 0.28, 0.12, 0.22, 1.42, 0, 0x3ae8ff, {
      emissive: 0x1fc8ff,
      emissiveIntensity: 1.7,
    });
  } else {
    // Ancient Dragon Greatsword (古竜の大剣) — winged gold crossguard + glowing rune fuller + stepped blade tip
    box(group, 0.66, 0.12, 0.18, 0, 0.38, 0, 0xf2c249, { metalness: 0.78, roughness: 0.24 });
    box(group, 0.14, 0.16, 0.16, -0.34, 0.44, 0, 0xffe07d, { metalness: 0.8 });
    box(group, 0.14, 0.16, 0.16, 0.34, 0.44, 0, 0xffe07d, { metalness: 0.8 });
    box(group, 0.26, 1.64, 0.08, 0, 1.26, 0, 0xe8eff8, { metalness: 0.84, roughness: 0.2 });
    box(group, 0.1, 1.4, 0.11, 0, 1.22, 0, 0xffcc4d, {
      emissive: 0xff9914,
      emissiveIntensity: 1.25,
    });
    box(group, 0.18, 0.2, 0.08, 0, 2.14, 0, 0xf5f9ff, { metalness: 0.86 });
    box(group, 0.1, 0.16, 0.08, 0, 2.3, 0, 0xffffff, { metalness: 0.88 });
  }

  return group;
}

export function buildVoxelHero(THREE, kit, weaponTier = 'rusty') {
  const root = new THREE.Group();
  const { box } = kit;

  // Articulated legs + cuffed boots
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.21, 0.46, 0);
  box(leftLeg, 0.28, 0.3, 0.3, 0, -0.14, 0, 0x3b2a20);
  box(leftLeg, 0.32, 0.2, 0.36, 0, -0.36, 0.04, 0x261810);
  box(leftLeg, 0.32, 0.07, 0.34, 0, -0.24, 0.01, 0x5c402c);
  root.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.21, 0.46, 0);
  box(rightLeg, 0.28, 0.3, 0.3, 0, -0.14, 0, 0x3b2a20);
  box(rightLeg, 0.32, 0.2, 0.36, 0, -0.36, 0.04, 0x261810);
  box(rightLeg, 0.32, 0.07, 0.34, 0, -0.24, 0.01, 0x5c402c);
  root.add(rightLeg);

  // Detailed Leather Tunic + Belt + Gold Buckle + Chest Strap
  const body = new THREE.Group();
  body.position.set(0, 0.94, 0);
  box(body, 0.78, 0.84, 0.46, 0, 0, 0, 0x5e402d);
  box(body, 0.46, 0.56, 0.5, 0, 0.08, 0, 0x73523b); // lighter jerkin panel
  box(body, 0.84, 0.14, 0.52, 0, -0.26, 0, 0x2b1d14); // belt
  box(body, 0.16, 0.16, 0.54, 0, -0.26, 0, 0xe8b848, { metalness: 0.68 }); // buckle
  root.add(body);

  // Crimson Shoulder Mantle & Pleated Cloak with Crisp Pixel-Stepped White Crest
  const cloak = new THREE.Group();
  cloak.position.set(0, 1.16, -0.3);
  // Shoulder mantle
  box(cloak, 0.98, 0.22, 0.28, 0, 0.18, 0.12, 0x8f281f);
  box(cloak, 0.3, 0.16, 0.34, -0.36, 0.24, 0.1, 0xa83226);
  box(cloak, 0.3, 0.16, 0.34, 0.36, 0.24, 0.1, 0xa83226);
  // Main pleated cape body
  box(cloak, 0.86, 0.88, 0.1, 0, -0.32, -0.06, 0xa83226);
  box(cloak, 0.22, 0.84, 0.13, -0.34, -0.34, -0.04, 0x8a261d);
  box(cloak, 0.22, 0.84, 0.13, 0.34, -0.34, -0.04, 0x8a261d);
  // Crisp stepped V-crest emblem on back
  box(cloak, 0.1, 0.28, 0.05, -0.18, -0.24, -0.12, 0xf6ebd2);
  box(cloak, 0.1, 0.28, 0.05, 0.18, -0.24, -0.12, 0xf6ebd2);
  box(cloak, 0.1, 0.16, 0.05, -0.09, -0.38, -0.12, 0xf6ebd2);
  box(cloak, 0.1, 0.16, 0.05, 0.09, -0.38, -0.12, 0xf6ebd2);
  box(cloak, 0.12, 0.14, 0.05, 0, -0.48, -0.12, 0xf6ebd2);
  root.add(cloak);

  // Sculpted Head + Multi-Layered Spiky Blonde Hair
  const head = new THREE.Group();
  head.position.set(0, 1.82, 0);
  box(head, 0.76, 0.74, 0.74, 0, 0, 0, 0xf4c7a1);
  // Eyes & eyebrows on +Z
  box(head, 0.1, 0.14, 0.05, -0.16, -0.02, 0.37, 0x222633);
  box(head, 0.1, 0.14, 0.05, 0.16, -0.02, 0.37, 0x222633);
  box(head, 0.04, 0.04, 0.06, -0.14, 0.02, 0.38, 0xffffff);
  box(head, 0.04, 0.04, 0.06, 0.18, 0.02, 0.38, 0xffffff);
  // Layered Blonde Hair Cap & Back Shag
  box(head, 0.84, 0.22, 0.82, 0, 0.34, -0.02, 0xf2c14e);
  box(head, 0.84, 0.62, 0.2, 0, 0.1, -0.32, 0xdfa732);
  box(head, 0.14, 0.44, 0.56, -0.39, 0.16, -0.06, 0xe5b13a);
  box(head, 0.14, 0.44, 0.56, 0.39, 0.16, -0.06, 0xe5b13a);
  // Fine spiky tufts (crown, bangs, back)
  const tufts = [
    [-0.24, 0.5, 0.12, 0.18, 0.2, 0.18, 0xf8d46c],
    [0.02, 0.54, 0.02, 0.2, 0.26, 0.2, 0xf2c14e],
    [0.24, 0.49, 0.14, 0.18, 0.2, 0.18, 0xf8d46c],
    [-0.14, 0.48, -0.2, 0.2, 0.22, 0.2, 0xe5b13a],
    [0.16, 0.48, -0.22, 0.2, 0.22, 0.2, 0xdfa732],
    [-0.08, 0.36, 0.34, 0.14, 0.18, 0.12, 0xf8d46c],
    [0.16, 0.34, 0.35, 0.12, 0.16, 0.12, 0xf2c14e],
  ];
  for (const [tx, ty, tz, tw, th, td, tc] of tufts) {
    box(head, tw, th, td, tx, ty, tz, tc);
  }
  root.add(head);

  // Arms + Leather Bracers
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.52, 1.24, 0);
  box(leftArm, 0.24, 0.34, 0.24, 0, -0.14, 0, 0x6e4a34);
  box(leftArm, 0.26, 0.22, 0.26, 0, -0.4, 0, 0x3b271c);
  box(leftArm, 0.22, 0.16, 0.22, 0, -0.56, 0, 0xf4c7a1);
  root.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.52, 1.24, 0);
  box(rightArm, 0.24, 0.34, 0.24, 0, -0.14, 0, 0x6e4a34);
  box(rightArm, 0.26, 0.22, 0.26, 0, -0.4, 0, 0x3b271c);
  box(rightArm, 0.22, 0.16, 0.22, 0, -0.56, 0, 0xf4c7a1);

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
    grad.addColorStop(0.0, '#2a3c70');
    grad.addColorStop(0.35, '#5b5b8c');
    grad.addColorStop(0.62, '#dc7d63');
    grad.addColorStop(0.84, '#ffbf73');
    grad.addColorStop(1.0, '#ffe8a6');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 4, 256);
  }
  const skyTex = new THREE.CanvasTexture(skyCanvas);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const skyPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(165, 80),
    new THREE.MeshBasicMaterial({ map: skyTex, fog: false, depthWrite: false })
  );
  skyPlane.position.set(0, 20, -48);
  root.add(skyPlane);

  const sunOrb = new THREE.Mesh(
    new THREE.CircleGeometry(6.8, 28),
    new THREE.MeshBasicMaterial({ color: 0xffe6a8, fog: false, transparent: true, opacity: 0.86 })
  );
  sunOrb.position.set(-14, 15.5, -46);
  root.add(sunOrb);

  // Foreground grassy cliff plateau with stratified rock texture & micro-terraces
  box(root, 15, 0.8, 12, -1, -0.4, 5, null, { tex: 'grassTop', tileSize: 2.0 });
  box(root, 15, 9.2, 12, -1, -5.4, 5, null, { tex: 'cliffDirt', tileSize: 2.5 });
  // Micro-terraced cliff ledges
  box(root, 5.4, 0.6, 4.2, -5.4, 0.3, 3.2, null, { tex: 'grassTop', tileSize: 1.8 });
  box(root, 5.4, 0.8, 4.2, -5.4, -0.4, 3.2, null, { tex: 'cliffDirt', tileSize: 2.0 });
  box(root, 3.6, 0.5, 3.8, 4.2, 0.25, 6.1, null, { tex: 'grassTop', tileSize: 1.8 });
  box(root, 2.2, 0.35, 2.2, -2.6, 0.18, 2.1, null, { tex: 'grassTop', tileSize: 1.5 });

  // Detailed Stepping Stone Path & pebbles
  for (let i = 0; i < 8; i++) {
    const px = -3.7 + i * 0.72;
    const pz = 3.2 + Math.sin(i * 0.7) * 0.55;
    box(root, 0.85, 0.14, 0.75, px, 0.06, pz, null, { tex: 'stoneBrick', tileSize: 1.4 });
    if (i % 2 === 0) {
      box(root, 0.26, 0.1, 0.24, px + 0.5, 0.05, pz + 0.42, 0x9b978e);
    }
  }

  // Denser micro-voxel wildflowers & grass tufts
  const flowerColors = [0xff7eb3, 0xffd95c, 0xfff5e4, 0xff85a1, 0x9be564];
  const flowerPos = [
    [-2.4, 0.16, 7.6], [-2.1, 0.16, 7.9], [-1.7, 0.16, 8.2], [2.4, 0.56, 6.8],
    [2.9, 0.56, 7.2], [3.3, 0.56, 6.5], [-4.5, 0.72, 4.6], [-4.1, 0.72, 4.9],
    [1.1, 0.16, 8.5], [4.8, 0.56, 5.2], [-3.2, 0.16, 6.5], [1.9, 0.16, 4.1],
  ];
  flowerPos.forEach(([fx, fy, fz], idx) => {
    box(root, 0.16, 0.16, 0.16, fx, fy, fz, flowerColors[idx % flowerColors.length]);
    box(root, 0.09, 0.12, 0.09, fx, fy - 0.1, fz, 0x3b7d31);
  });

  // Left Foreground: Finely Stepped Mossy Stone Rune Portal Arch
  const portal = new THREE.Group();
  portal.position.set(-4.8, 0.65, 3.2);
  portal.rotation.y = 0.55;
  const portalMeshGroup = new THREE.Group();
  portal.add(portalMeshGroup);
  box(portalMeshGroup, 4.0, 0.45, 1.5, 0, 0.22, 0, null, { tex: 'mossyStone', tileSize: 1.6 });
  box(portalMeshGroup, 3.4, 0.28, 1.2, 0, 0.55, 0, null, { tex: 'mossyStone', tileSize: 1.6 });
  // Pillars built with stepped plinth & capitals
  for (const px of [-1.25, 1.25]) {
    box(portalMeshGroup, 0.92, 0.4, 0.96, px, 0.86, 0, null, { tex: 'mossyStone', tileSize: 1.4 });
    box(portalMeshGroup, 0.76, 2.6, 0.82, px, 2.35, 0, null, { tex: 'mossyStone', tileSize: 1.5 });
    box(portalMeshGroup, 0.94, 0.32, 0.96, px, 3.76, 0, null, { tex: 'mossyStone', tileSize: 1.4 });
  }
  // Stepped arch voussoirs
  box(portalMeshGroup, 3.4, 0.55, 0.94, 0, 4.18, 0, null, { tex: 'mossyStone', tileSize: 1.5 });
  box(portalMeshGroup, 2.4, 0.45, 0.9, 0, 4.65, 0, null, { tex: 'mossyStone', tileSize: 1.5 });
  box(portalMeshGroup, 1.2, 0.35, 0.86, 0, 5.02, 0, null, { tex: 'mossyStone', tileSize: 1.4 });
  // Moss clusters on arch
  box(portalMeshGroup, 0.55, 0.26, 0.92, -1.0, 4.46, 0.04, null, { tex: 'foliage', tileSize: 1.2 });
  box(portalMeshGroup, 0.65, 0.24, 0.92, 0.85, 4.52, -0.04, null, { tex: 'foliage', tileSize: 1.2 });

  // Glowing Cyan Rune Sigil Core
  const runeCore = new THREE.Group();
  runeCore.position.set(0, 2.35, 0);
  box(runeCore, 0.65, 0.65, 0.14, 0, 0, 0, 0x38e8ff, {
    emissive: 0x16b8ff,
    emissiveIntensity: 2.1,
    transparent: true,
    opacity: 0.9,
  });
  box(runeCore, 0.16, 1.55, 0.1, 0, 0, 0, 0x9cf7ff, {
    emissive: 0x38e8ff,
    emissiveIntensity: 2.3,
  });
  box(runeCore, 1.25, 0.16, 0.1, 0, 0, 0, 0x9cf7ff, {
    emissive: 0x38e8ff,
    emissiveIntensity: 2.3,
  });
  portalMeshGroup.add(runeCore);

  // Floating cyan micro-voxel motes around portal
  const portalMotes = [];
  for (let i = 0; i < 10; i++) {
    const mote = box(
      portal,
      0.13,
      0.13,
      0.13,
      Math.cos(i * 1.3) * 0.95,
      1.1 + (i % 5) * 0.5,
      Math.sin(i * 1.7) * 0.45,
      0x8af4ff,
      { emissive: 0x38e8ff, emissiveIntensity: 2.2, castShadow: false }
    );
    mote.userData = { baseX: mote.position.x, baseZ: mote.position.z, phase: i * 0.7 };
    portalMotes.push(mote);
  }
  root.add(portal);

  // Midground: Textured Turquoise River & Stratified Cliffs
  box(root, 66, 1, 36, 0, -6.2, -14, null, {
    tex: 'water',
    tileSize: 4.0,
    roughness: 0.25,
    metalness: 0.18,
  });
  box(root, 18, 11, 18, -17, -2.5, -10, null, { tex: 'cliffDirt', tileSize: 3.0 });
  box(root, 18.4, 1.4, 18.4, -17, 3.6, -10, null, { tex: 'grassTop', tileSize: 2.5 });
  box(root, 20, 11, 20, 17, -2.5, -11, null, { tex: 'cliffDirt', tileSize: 3.0 });
  box(root, 20.4, 1.4, 20.4, 17, 3.6, -11, null, { tex: 'grassTop', tileSize: 2.5 });

  // Multi-Arch Stone Bridge with true stepped voxel arch ribs & crenellated parapets
  const bridge = new THREE.Group();
  bridge.position.set(0.2, -2.7, -17);
  bridge.rotation.y = 0.34;
  box(bridge, 26, 0.85, 3.2, 0, 3.3, 0, null, { tex: 'stoneBrick', tileSize: 1.8 });
  // Parapet walls + merlon crenellations
  box(bridge, 26, 0.42, 0.28, 0, 3.92, 1.42, null, { tex: 'stoneBrick', tileSize: 1.5 });
  box(bridge, 26, 0.42, 0.28, 0, 3.92, -1.42, null, { tex: 'stoneBrick', tileSize: 1.5 });
  for (let bx = -12; bx <= 12; bx += 2.0) {
    box(bridge, 0.75, 0.28, 0.34, bx, 4.26, 1.42, null, { tex: 'stoneBrick', tileSize: 1.2 });
    box(bridge, 0.75, 0.28, 0.34, bx, 4.26, -1.42, null, { tex: 'stoneBrick', tileSize: 1.2 });
  }
  // Piers + stepped voxel arch spandrels between piers
  for (let i = -2; i <= 2; i++) {
    box(bridge, 1.55, 7.6, 3.1, i * 4.8, -1.0, 0, null, { tex: 'stoneBrick', tileSize: 1.8 });
    box(bridge, 1.9, 0.7, 3.3, i * 4.8, -4.4, 0, null, { tex: 'mossyStone', tileSize: 1.6 });
  }
  for (let span = -2; span < 2; span++) {
    const cx = span * 4.8 + 2.4;
    box(bridge, 2.8, 0.45, 2.9, cx, 2.68, 0, null, { tex: 'stoneBrick', tileSize: 1.6 });
    box(bridge, 0.85, 0.75, 2.9, cx - 1.25, 2.25, 0, null, { tex: 'stoneBrick', tileSize: 1.5 });
    box(bridge, 0.85, 0.75, 2.9, cx + 1.25, 2.25, 0, null, { tex: 'stoneBrick', tileSize: 1.5 });
  }
  root.add(bridge);

  // Waterfall + Finer Multi-Stream Spray Voxels
  box(root, 4.0, 6.2, 1.0, 2.2, -3.2, -5.2, null, {
    tex: 'water',
    tileSize: 2.0,
    emissive: 0x1a7aa8,
    emissiveIntensity: 0.35,
  });
  box(root, 4.8, 0.45, 1.8, 2.2, -5.9, -4.4, 0xd8f8ff, {
    emissive: 0x5cd9f5,
    emissiveIntensity: 0.45,
  });
  const waterDrops = [];
  for (let i = 0; i < 24; i++) {
    const drop = box(
      root,
      0.28,
      0.52,
      0.28,
      0.55 + (i % 6) * 0.66,
      -0.6 - i * 0.24,
      -4.55 + (i % 2) * 0.14,
      i % 2 === 0 ? 0xe6fcff : 0x8ef0ff,
      { emissive: 0x3ec4e8, emissiveIntensity: 0.48, castShadow: false }
    );
    drop.userData = { baseY: -0.5, speed: 3.4 + (i % 4) * 0.7, phase: i * 0.31 };
    waterDrops.push(drop);
  }

  // Finer Multi-Cluster Voxel Trees
  function addVoxelTree(tx, ty, tz, scale = 1) {
    const t = new THREE.Group();
    t.position.set(tx, ty, tz);
    t.scale.setScalar(scale);
    box(t, 0.56, 1.8, 0.56, 0, 0.9, 0, null, { tex: 'woodCrate', tileSize: 1.4 });
    box(t, 0.95, 0.35, 0.95, 0, 0.18, 0, null, { tex: 'woodCrate', tileSize: 1.2 });
    const clusters = [
      [0, 2.05, 0, 2.0, 1.05, 2.0],
      [-0.55, 2.55, 0.35, 1.25, 0.95, 1.25],
      [0.52, 2.6, -0.28, 1.2, 0.95, 1.2],
      [0, 3.2, 0, 1.35, 0.85, 1.35],
      [0.12, 3.75, 0.08, 0.75, 0.55, 0.75],
    ];
    for (const [cx, cy, cz, cw, ch, cd] of clusters) {
      box(t, cw, ch, cd, cx, cy, cz, null, { tex: 'foliage', tileSize: 1.4 });
    }
    root.add(t);
  }
  addVoxelTree(-6.2, 0.65, 0.4, 1.05);
  addVoxelTree(6.2, 0.35, 4.2, 1.1);
  addVoxelTree(-11.5, 4.3, -9, 1.35);
  addVoxelTree(12.2, 4.3, -8.5, 1.35);
  addVoxelTree(14.8, 4.3, -14, 1.25);

  // Far Background: Detailed Cliffside Medieval Voxel Castle
  const castle = new THREE.Group();
  castle.position.set(5.8, 5.2, -31);
  castle.scale.setScalar(0.72);
  box(castle, 14, 12, 10, 0, -6.5, 0, null, { tex: 'cliffDirt', tileSize: 3.0 });
  box(castle, 14.4, 1.3, 10.4, 0, 0.2, 0, null, { tex: 'grassTop', tileSize: 2.5 });
  const castleKeep = new THREE.Group();
  castleKeep.position.set(0, 0.85, 0);
  castle.add(castleKeep);
  // Curtain walls & battlements
  box(castleKeep, 9.8, 4.6, 6.4, 0, 2.25, 0, null, { tex: 'stoneBrick', tileSize: 2.2 });
  for (let cx = -4.2; cx <= 4.2; cx += 1.4) {
    box(castleKeep, 0.65, 0.6, 0.65, cx, 4.85, 3.0, null, { tex: 'stoneBrick', tileSize: 1.5 });
  }
  // Lit castle windows
  for (const wx of [-2.4, 2.4]) {
    box(castleKeep, 0.55, 0.85, 0.16, wx, 2.55, 3.24, 0xffd166, {
      emissive: 0xffa62b,
      emissiveIntensity: 1.4,
    });
  }
  // Central tall keep & stepped terracotta spire
  box(castleKeep, 3.6, 8.2, 3.6, 0, 4.35, -0.4, null, { tex: 'stoneBrick', tileSize: 2.0 });
  box(castleKeep, 4.2, 1.5, 4.2, 0, 8.95, -0.4, null, { tex: 'redRoofTile', tileSize: 1.8 });
  box(castleKeep, 2.8, 1.4, 2.8, 0, 10.35, -0.4, null, { tex: 'redRoofTile', tileSize: 1.6 });
  box(castleKeep, 1.4, 1.4, 1.4, 0, 11.65, -0.4, null, { tex: 'redRoofTile', tileSize: 1.4 });
  box(castleKeep, 0.6, 0.9, 0.6, 0, 12.65, -0.4, null, { tex: 'redRoofTile', tileSize: 1.2 });
  box(castleKeep, 0.18, 1.8, 0.18, 0, 13.75, -0.4, 0xead17c);
  box(castleKeep, 1.1, 0.55, 0.12, 0.55, 14.25, -0.4, 0xe8b938);
  // Flanking towers
  for (const sx of [-4.5, 4.5]) {
    box(castleKeep, 2.4, 6.4, 2.4, sx, 3.35, 1.6, null, { tex: 'stoneBrick', tileSize: 1.8 });
    box(castleKeep, 2.9, 1.3, 2.9, sx, 7.05, 1.6, null, { tex: 'redRoofTile', tileSize: 1.6 });
    box(castleKeep, 1.6, 1.2, 1.6, sx, 8.25, 1.6, null, { tex: 'redRoofTile', tileSize: 1.4 });
    box(castleKeep, 0.7, 0.9, 0.7, sx, 9.25, 1.6, null, { tex: 'redRoofTile', tileSize: 1.2 });
  }
  root.add(castle);

  // Craggy Stepped Alpine Mountains with Snow Caps
  function addMountain(mx, mz, w, h) {
    const m = new THREE.Group();
    m.position.set(mx, 0, mz);
    // Piecewise, asymmetric stepped ridge rather than a stack of four slabs.
    const skyline = [.23,.32,.43,.49,.56,.64,.69,.85,.94,1,.89,.83,.77,.67,.52,.38,.28];
    const stone = [0x676277, 0x777283, 0x857c87, 0x777385];
    const snow = [0xc6c0c3, 0xd7c8c5, 0xc9c5d1];
    const step = w / skyline.length;
    skyline.forEach((r, i) => {
      const top = h * r;
      const x = (i - 8) * step;
      const z = Math.sin(i * .74) * w * .09;
      const depth = w * (.38 + r * .23);
      const snowHeight = Math.max(0, top - h * (.68 + Math.sin(i * 2.1) * .055));
      const stoneHeight = top - snowHeight;
      box(m, step + .015, stoneHeight, depth, x, stoneHeight / 2, z, stone[i % stone.length]);
      if (snowHeight > 0) {
        box(m, step + .015, snowHeight, depth * .82, x, stoneHeight + snowHeight / 2, z - .15, snow[i % snow.length]);
      }
    });
    root.add(m);
  }
  addMountain(-10, -38, 19, 15);
  addMountain(-24, -30, 12, 14);
  addMountain(22, -32, 15, 16);

  // Sculpted Flying Voxel Dragon in sunset sky
  const dragon = new THREE.Group();
  dragon.position.set(-7, 11.5, -22);
  box(dragon, 0.88, 0.68, 1.7, 0, 0, 0, 0x3d314a);
  const neck = box(dragon, 0.40, 0.45, 0.91, 0, 0.31, 0.9, 0x3d314a);
  neck.rotation.x = -0.57;
  box(dragon, 0.55, 0.38, 0.75, 0, 0.65, 1.55, 0x42344c);
  box(dragon, 0.14, 0.35, 0.38, -0.2, 0.9, 1.32, 0x433649);
  box(dragon, 0.14, 0.35, 0.38, 0.2, 0.9, 1.32, 0x433649);
  for (let i = 0; i < 9; i++) {
    const s = 0.46 - i * 0.043;
    const tail = box(dragon, s, s * .8, .41, i * i * .015, -.015*i, -.80-i*.28, 0x3c3047);
    tail.rotation.y = -.09 * i;
  }
  // Bent leading edge and notched trailing edge read as a drake even from the phone camera.
  function makeWing(side) {
    const wing = new THREE.Group();
    wing.position.set(0.34 * side, .21, .16);
    const front = new THREE.Shape();
    [[0,.41],[.74,1.22],[1.28,1.39],[2.05,.94],[3.15,.18],[2.5,.15],
      [2.2,-.75],[1.67,-.4],[1.25,-1.01],[.76,-.64],[.40,-.91],[0,-.52]]
      .forEach(([x,z], i) => i ? front.lineTo(x*side,z) : front.moveTo(x*side,z));
    front.closePath();
    const membrane = new THREE.Mesh(new THREE.ShapeGeometry(front), new THREE.MeshBasicMaterial({
      color:0x66506c, side:THREE.DoubleSide
    }));
    membrane.rotation.x = Math.PI / 2;
    wing.add(membrane);
    const bone = box(wing,.82,.08,.12,.37*side,.04,-.72,0x45364e,{castShadow:false});
    bone.rotation.y = side * .76;
    dragon.add(wing);
    return wing;
  }
  const leftWing = makeWing(-1);
  const rightWing = makeWing(1);
  root.add(dragon);

  root.userData = {
    runeCore,
    portalMeshGroup,
    bridge,
    castleKeep,
    portalMotes,
    waterDrops,
    dragon,
    leftWing,
    rightWing,
  };
  return root;
}

export function buildGuardianMesh(THREE, kit, guardianId = 'ruin_guardian') {
  const g = new THREE.Group();
  const { box } = kit;

  const isWyvern = guardianId === 'ancient_wyvern';
  const isColossus = guardianId === 'citadel_colossus';

  const tint = isWyvern ? 0xa4545c : isColossus ? 0xf2eadc : 0xffffff;
  const trim = isWyvern ? 0x4d222b : isColossus ? 0xc2b28e : 0x5a534a;
  const glow = isWyvern ? 0xff8833 : isColossus ? 0xffe066 : 0x52ebff;

  // Sculpted Legs + Mossy Knee Plates
  for (const lx of [-0.66, 0.66]) {
    box(g, 0.72, 1.15, 0.72, lx, 0.58, 0, null, { tex: 'golemStone', tileSize: 1.2, tint });
    box(g, 0.82, 0.28, 0.84, lx, 0.14, 0.06, trim);
    box(g, 0.52, 0.28, 0.22, lx, 0.74, 0.38, null, { tex: 'mossyStone', tileSize: 1.0 });
  }

  // Heavy Torso + Shoulder Pauldrons + Glowing Core
  const torso = new THREE.Group();
  torso.position.set(0, 2.0, 0);
  box(torso, 2.05, 1.6, 1.3, 0, 0, 0, null, { tex: 'golemStone', tileSize: 1.4, tint });
  box(torso, 1.28, 0.84, 1.38, 0, 0.14, 0, trim);
  // Glowing Core Rune on chest
  box(torso, 0.44, 0.44, 1.44, 0, 0.14, 0, glow, {
    emissive: glow,
    emissiveIntensity: 1.9,
  });

  // Sculpted Head + Brow Ridge + Glowing Eyes
  box(torso, 0.92, 0.82, 0.92, 0, 1.22, 0.14, null, { tex: 'golemStone', tileSize: 1.1, tint });
  box(torso, 1.04, 0.2, 1.0, 0, 1.48, 0.16, trim);
  box(torso, 0.18, 0.16, 0.1, -0.22, 1.22, 0.62, glow, {
    emissive: glow,
    emissiveIntensity: 2.3,
  });
  box(torso, 0.18, 0.16, 0.1, 0.22, 1.22, 0.62, glow, {
    emissive: glow,
    emissiveIntensity: 2.3,
  });

  if (isWyvern) {
    box(torso, 3.9, 0.2, 1.25, 0, 0.52, -0.78, 0x4a1d24);
  }

  // Articulated Shoulder Pauldrons & Segmented Boulder Arms/Fists
  for (const [side, key] of [[-1, 'leftArm'], [1, 'rightArm']]) {
    const arm = new THREE.Group();
    arm.position.set(side * 1.48, 0.46, 0);
    box(arm, 1.0, 0.55, 1.0, 0, 0.18, 0, null, { tex: 'mossyStone', tileSize: 1.2 });
    box(arm, 0.78, 0.78, 0.78, 0, -0.35, 0, null, { tex: 'golemStone', tileSize: 1.2, tint });
    box(arm, 0.92, 0.88, 0.92, 0, -1.12, 0.14, null, { tex: 'golemStone', tileSize: 1.2, tint });
    // Knuckle plates
    box(arm, 0.76, 0.28, 0.2, 0, -1.36, 0.56, trim);
    torso.add(arm);
    g.userData[key] = arm;
  }

  g.add(torso);
  g.userData.torso = torso;
  return g;
}

export function buildDungeonArena(THREE, kit, guardianId = 'ruin_guardian') {
  const root = new THREE.Group();
  const { box } = kit;

  // Textured Mossy Stone Dungeon Floor + Relief Tiles
  box(root, 18, 1, 16, 0, -0.5, 0, null, { tex: 'mossyStone', tileSize: 2.2 });
  for (let x = -6; x <= 6; x += 3) {
    for (let z = -5; z <= 5; z += 3) {
      box(root, 2.75, 0.1, 2.75, x, 0.05, z, null, { tex: 'mossyStone', tileSize: 1.6 });
    }
  }

  // Ruin Back Wall + Carved Glowing Cyan Pixel-Rune Panels
  box(root, 18, 8, 1.2, 0, 4, -7.2, null, { tex: 'mossyStone', tileSize: 2.2 });
  for (const rx of [-4.4, 4.2]) {
    box(root, 1.8, 2.8, 0.22, rx, 3.6, -6.55, 0x263248);
    box(root, 0.24, 1.9, 0.16, rx, 3.6, -6.42, 0x38e8ff, {
      emissive: 0x16a8ff,
      emissiveIntensity: 1.6,
    });
    box(root, 1.1, 0.24, 0.16, rx, 3.6, -6.42, 0x38e8ff, {
      emissive: 0x16a8ff,
      emissiveIntensity: 1.6,
    });
    box(root, 0.55, 0.55, 0.16, rx, 4.25, -6.42, 0x7df3ff, {
      emissive: 0x38e8ff,
      emissiveIntensity: 1.8,
    });
  }

  // Fluted Ruin Pillars with Stepped Capitals + Multi-Shard Crystal Clusters
  for (const px of [-5.8, 5.8]) {
    box(root, 2.0, 0.45, 2.0, px, 0.22, -3.8, null, { tex: 'mossyStone', tileSize: 1.5 });
    box(root, 1.5, 5.5, 1.5, px, 3.15, -3.8, null, { tex: 'mossyStone', tileSize: 1.6 });
    box(root, 2.0, 0.45, 2.0, px, 6.0, -3.8, null, { tex: 'mossyStone', tileSize: 1.5 });
    const cx = px + (px < 0 ? 0.95 : -0.95);
    box(root, 0.36, 0.95, 0.36, cx, 0.52, -2.5, 0x38e8ff, {
      emissive: 0x1bb8ff,
      emissiveIntensity: 1.9,
    });
    box(root, 0.22, 0.6, 0.22, cx + 0.24, 0.34, -2.3, 0x8ef5ff, {
      emissive: 0x38e8ff,
      emissiveIntensity: 1.8,
    });
  }

  // Guardian Boss
  const guardian = buildGuardianMesh(THREE, kit, guardianId);
  guardian.position.set(1.8, 0, -2.2);
  guardian.rotation.y = -0.38;
  root.add(guardian);

  // Cyan Crescent Slash VFX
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

  // Cobblestone Square
  box(root, 20, 1, 16, 0, -0.5, 0, null, { tex: 'cobble', tileSize: 2.0 });

  // Tudor Timber-Framed Medieval Houses
  function addHouse(hx, hz, rotY = 0) {
    const h = new THREE.Group();
    h.position.set(hx, 0, hz);
    h.rotation.y = rotY;
    box(h, 4.4, 3.5, 4.0, 0, 1.75, 0, null, { tex: 'timberWall', tileSize: 2.0 });
    box(h, 4.7, 0.32, 4.3, 0, 3.55, 0, 0x4c3220);
    box(h, 5.1, 1.3, 4.5, 0, 4.3, 0, 0x3d4c69);
    box(h, 3.6, 0.8, 3.2, 0, 5.2, 0, 0x34425c);
    // Mullioned Lit Windows
    for (const wx of [-1.05, 1.05]) {
      box(h, 0.92, 0.92, 0.14, wx, 1.9, 2.02, 0xffc65c, {
        emissive: 0xff9b26,
        emissiveIntensity: 1.5,
      });
      box(h, 0.1, 0.94, 0.18, wx, 1.9, 2.04, 0x452d1d);
      box(h, 0.94, 0.1, 0.18, wx, 1.9, 2.04, 0x452d1d);
    }
    // Heraldic Banner
    box(h, 0.78, 1.65, 0.1, 0, 2.2, 2.08, 0x264b8a);
    box(h, 0.2, 1.0, 0.14, 0, 2.2, 2.1, 0xf2e8cf);
    box(h, 0.56, 0.2, 0.14, 0, 2.4, 2.1, 0xf2e8cf);
    root.add(h);
  }
  addHouse(-5.6, -2.5, 0.45);
  addHouse(-0.4, -5.2, 0);

  // Blacksmith Forge Hearth + Anvil + Animated Hammering Smith + Rising Ember Voxels
  const forge = new THREE.Group();
  forge.position.set(4.5, 0, -1.8);
  forge.rotation.y = -0.35;
  box(forge, 4.2, 3.8, 3.2, 0, 1.9, 0, null, { tex: 'stoneBrick', tileSize: 1.8 });
  box(forge, 4.6, 1.1, 3.6, 0, 4.2, 0, 0x3f4e6b);
  const fire = box(forge, 1.7, 1.2, 0.7, 0, 1.0, 1.35, 0xff6e1a, {
    emissive: 0xff5500,
    emissiveIntensity: 2.4,
  });
  // Anvil + stump
  box(forge, 1.15, 0.28, 0.65, -1.1, 0.72, 2.5, 0x2e323b, { metalness: 0.75 });
  box(forge, 0.7, 0.28, 0.48, -1.1, 0.46, 2.5, 0x3b404b, { metalness: 0.7 });
  box(forge, 0.72, 0.34, 0.52, -1.1, 0.17, 2.5, null, { tex: 'woodCrate', tileSize: 1.0 });

  const smith = new THREE.Group();
  smith.position.set(-1.1, 0, 1.35);
  box(smith, 0.75, 0.9, 0.48, 0, 0.95, 0, 0x3b3532);
  box(smith, 0.72, 0.7, 0.72, 0, 1.82, 0, 0xebb995);
  box(smith, 0.76, 0.28, 0.76, 0, 2.14, 0, 0x2b211a);
  const hammerArm = new THREE.Group();
  hammerArm.position.set(0.5, 1.25, 0.1);
  box(hammerArm, 0.24, 0.55, 0.24, 0, -0.2, 0.15, 0xebb995);
  box(hammerArm, 0.11, 0.11, 0.6, 0, -0.45, 0.35, 0x6b472b);
  box(hammerArm, 0.28, 0.28, 0.32, 0, -0.45, 0.65, 0x8a939e, { metalness: 0.75 });
  smith.add(hammerArm);
  forge.add(smith);
  root.add(forge);

  // Rising orange ember voxels near forge
  const forgeEmbers = [];
  for (let i = 0; i < 10; i++) {
    const ember = box(
      root,
      0.11,
      0.11,
      0.11,
      3.5 + Math.sin(i * 1.9) * 0.65,
      0.8 + (i % 5) * 0.4,
      -0.4 + Math.cos(i * 1.4) * 0.4,
      i % 2 === 0 ? 0xffae38 : 0xff621a,
      { emissive: 0xff6a1a, emissiveIntensity: 2.2, castShadow: false }
    );
    ember.userData = { baseX: ember.position.x, phase: i * 0.6 };
    forgeEmbers.push(ember);
  }

  // Glowing Street Lanterns
  for (const [lx, lz] of [[-2.5, 1.8], [1.4, -2.5]]) {
    box(root, 0.16, 2.4, 0.16, lx, 1.2, lz, 0x3a2a1d);
    box(root, 0.38, 0.44, 0.38, lx, 2.45, lz, 0xffcc55, {
      emissive: 0xff9f1a,
      emissiveIntensity: 1.8,
    });
  }

  // Golden Beam & Iron-Banded Treasure Chest for Forge Reveal mode
  const revealStage = new THREE.Group();
  revealStage.visible = false;
  revealStage.position.set(0, 0, 1.2);
  const beam = box(revealStage, 1.5, 10, 1.5, 0, 5, 0, 0xffe07a, {
    emissive: 0xffb82e,
    emissiveIntensity: 1.8,
    transparent: true,
    opacity: 0.36,
    castShadow: false,
  });
  box(revealStage, 1.32, 0.85, 0.92, -2.1, 0.45, -0.3, null, { tex: 'woodCrate', tileSize: 1.0 });
  box(revealStage, 1.38, 0.16, 0.98, -2.1, 0.88, -0.3, 0xd8a83e, { metalness: 0.65 });
  box(revealStage, 0.24, 0.24, 0.12, -2.1, 0.72, 0.18, 0xf2c249, { metalness: 0.75 });
  const showcasePivot = new THREE.Group();
  showcasePivot.position.set(0, 1.45, 0);
  revealStage.add(showcasePivot);
  root.add(revealStage);

  root.userData = { fire, hammerArm, forgeEmbers, revealStage, beam, showcasePivot };
  return root;
}
