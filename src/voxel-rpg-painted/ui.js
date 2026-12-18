import {
  GEAR_CATALOG,
  LANDMARKS,
  MATERIAL_CATALOG,
  RECIPES,
  SKILLS,
  canCraftRecipe,
  getActiveBlessings,
  getHeroStats,
  getNextUndiscoveredLandmark,
  getRemainingKmToNextLandmark,
  getTargetLandmark,
} from './state.js';

export function renderMinimap(canvas, state, animPhase = 0) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const cx = w / 2;
  const cy = h / 2;
  const r = w / 2 - 2;

  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  // Terrain background
  const bg = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
  bg.addColorStop(0, '#446d46');
  bg.addColorStop(0.65, '#2b4f3a');
  bg.addColorStop(1, '#182b2e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // River ribbon
  ctx.strokeStyle = '#2d82ba';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.72);
  ctx.bezierCurveTo(w * 0.35, h * 0.45, w * 0.65, h * 0.65, w, h * 0.3);
  ctx.stroke();

  // Subtle grid ring
  ctx.strokeStyle = 'rgba(235, 209, 145, 0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.55, 0, Math.PI * 2);
  ctx.stroke();

  // Landmarks
  for (const lm of LANDMARKS) {
    const lx = lm.mapPos.x * w;
    const ly = lm.mapPos.y * h;
    const discovered = state.discoveredLandmarkIds.includes(lm.id);
    const claimed = state.claimedLandmarkIds.includes(lm.id);
    const selected = state.selectedLandmarkId === lm.id;

    if (selected) {
      ctx.strokeStyle = `rgba(255, 224, 118, ${0.45 + 0.35 * Math.sin(animPhase * 4)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(lx, ly, 7, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = claimed
      ? '#ffd866'
      : discovered
        ? lm.kind === 'ruin'
          ? '#ff5f6d'
          : lm.kind === 'dragon'
            ? '#c070ff'
            : '#7cf2ff'
        : 'rgba(180, 190, 210, 0.45)';
    ctx.beginPath();
    ctx.arc(lx, ly, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Player directional cyan arrow at center
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#5cf0ff';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, -7);
  ctx.lineTo(5, 5);
  ctx.lineTo(0, 2);
  ctx.lineTo(-5, 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

export function renderHud(elements, state, activeDrawer) {
  const stats = getHeroStats(state);
  const mapButton = document.getElementById('minimap-trigger');
  if (mapButton) mapButton.disabled = Boolean(state.bridgeSurvey);
  const target = getTargetLandmark(state);
  const nextUndiscovered = getNextUndiscoveredLandmark(state);
  const remKm = getRemainingKmToNextLandmark(state);

  // Distance badge on minimap
  if (elements.distanceBadge) {
    elements.distanceBadge.textContent = nextUndiscovered
      ? `📍 あと ${remKm.toFixed(1)} km`
      : `📍 全拠点発見済 (${state.walkedKm.toFixed(1)}km)`;
  }

  // Bottom-left hero status
  if (elements.heroLevel) elements.heroLevel.textContent = `Lv.${state.hero.level}`;
  if (elements.heroLocation) {
    elements.heroLocation.textContent =
      state.scene === 'battle'
        ? (state.battle?.bridgeDepth === 'deep' ? '石橋の渓谷・封印の奥'
           : state.battle?.bridgeDepth === 'outer' ? '石橋の渓谷・橋の下'
           : `${state.battle?.landmarkName || target.name}・決戦`)
        : state.scene === 'town'
          ? '夕暮れの街・鍛冶場'
          : '現実の位置と連動した世界';
  }
  const hpPct = Math.max(0, Math.min(100, (state.hero.hp / stats.maxHp) * 100));
  const mpPct = Math.max(0, Math.min(100, (state.hero.mp / stats.maxMp) * 100));
  if (elements.hpBar) elements.hpBar.style.width = `${hpPct}%`;
  if (elements.mpBar) elements.mpBar.style.width = `${mpPct}%`;
  if (elements.hpText) elements.hpText.textContent = `${state.hero.hp} / ${stats.maxHp}`;
  if (elements.mpText) elements.mpText.textContent = `${state.hero.mp} / ${stats.maxMp}`;

  // Status toast/log banner
  if (elements.statusLog) {
    elements.statusLog.textContent = state.lastLog || '';
  }

  // Visible material counter strip
  if (elements.materialStrip) {
    const mats = state.materials || {};
    elements.materialStrip.innerHTML = [
      `<span>🪨鉄<b>${mats.iron_ore || 0}</b></span>`,
      `<span>💠ルーン<b>${mats.rune_shard || 0}</b></span>`,
      `<span>⚙️核<b>${mats.ruin_core || 0}</b></span>`,
      `<span>🐉鱗<b>${mats.dragon_scale || 0}</b></span>`,
      `<span>🌿薬草<b>${mats.wild_herb || 0}</b></span>`,
    ].join('');
  }

  const anyCraftable = RECIPES.some((r) => canCraftRecipe(state, r.id).ok);

  // Dock active state
  document.querySelectorAll('.dock-btn').forEach((btn) => {
    const id = btn.dataset.dock;
    const isActive =
      (activeDrawer && activeDrawer === id) ||
      (!activeDrawer &&
        ((id === 'expedition' && state.scene === 'overlook') ||
          (id === 'craft' && state.scene === 'town' && activeDrawer === 'craft') ||
          (id === 'base' && state.scene === 'town')));
    btn.classList.toggle('active', Boolean(isActive));
    btn.disabled = Boolean(state.bridgeSurvey);
    if (id === 'craft') {
      btn.classList.toggle('craft-ready', anyCraftable);
    }
  });

  // Top Boss HUD during battle
  if (elements.bossHud) {
    const inBattle = state.scene === 'battle' && state.battle;
    elements.bossHud.hidden = !inBattle;
    if (inBattle) {
      const b = state.battle;
      const bossPct = Math.max(0, Math.min(100, (b.enemy.hp / b.enemy.maxHp) * 100));
      elements.bossName.textContent = `${b.enemy.name}  Lv.${b.enemy.level}`;
      elements.bossHpBar.style.width = `${bossPct}%`;
      elements.bossHpText.textContent = `${b.enemy.hp} / ${b.enemy.maxHp}`;
      elements.bossTelegraph.textContent =
        b.outcome === 'ongoing'
          ? `予兆: ${b.telegraph.label}`
          : b.outcome === 'victory'
            ? (b.bridgeDepth ? '番兵撃破・素材は帰還まで未確保' : '討伐完了！')
            : b.outcome;
    }
  }

  // Contextual Action Bar
  if (elements.actionBar) {
    renderActionBar(elements.actionBar, state);
  }
}

function renderActionBar(container, state) {
  if (state.scene === 'battle' && state.battle) {
    const b = state.battle;
    if (b.outcome === 'victory') {
      container.innerHTML = `
        <button class="action-pill primary" data-action="return-after-battle">
          <span>🏰 拠点へ生還する</span>
        </button>
        ${b.bridgeDepth ? '' : `<button class="action-pill" data-action="rematch-guardian">
          <span>⚔️ もう一度挑む</span>
        </button>`}
      `;
      return;
    }

    container.innerHTML = `
      ${SKILLS.map((sk) => {
        const disabled = state.hero.mp < sk.mpCost ? 'disabled' : '';
        const counter = b.bridgeDepth && sk.id === 'guard' && b.telegraph.id === 'heavy_smash';
        const mpTag = counter ? '<small>岩砕きを受け流す</small>' :
          (sk.mpCost > 0 ? `<small>MP ${sk.mpCost}</small>` : `<small>+MP${sk.mpGain}</small>`);
        return `
          <button class="action-pill ${counter ? 'primary' : sk.id === 'dragon_slash' ? 'accent' : ''}" data-battle-skill="${sk.id}" ${disabled}>
            <span>${sk.name}</span>
            ${mpTag}
          </button>
        `;
      }).join('')}
      <button class="action-pill warn" data-battle-skill="retreat">
        <span>🏃 帰還</span>
        <small>素材保持</small>
      </button>
    `;
    return;
  }

  if (state.scene === 'town') {
    container.innerHTML = `
      <button class="action-pill primary" data-action="open-drawer" data-drawer="craft">
        <span>⚒️ 鍛冶場で製作</span>
      </button>
      <button class="action-pill" data-action="rest-town">
        <span>🔥 休息して全回復</span>
      </button>
      <button class="action-pill" data-action="goto-overlook">
        <span>🌄 遠征の地へ</span>
      </button>
    `;
    return;
  }

  const trip = state.bridgeSurvey;
  if (trip?.phase === 'route') {
    container.innerHTML = `
      <button class="action-pill primary" data-action="bridge-quarry">
        <span>採石場に寄る</span><small>鉄鉱石・薬草</small>
      </button>
      <button class="action-pill accent" data-action="bridge-ledge">
        <span>高台から偵察</span><small>ルーン・先手</small>
      </button>
      <button class="action-pill" data-action="bridge-cancel"><span>戻る</span></button>
    `;
    return;
  }
  if (trip?.phase === 'decision') {
    const canGoDeep = state.bridgeBest >= 2 && state.hero.equippedWeaponId !== 'rusty_shortsword';
    container.innerHTML = `
      <button class="action-pill" data-action="bridge-return"><span>街へ持ち帰る</span><small>素材を確保</small></button>
      <button class="action-pill primary" data-action="bridge-fight"><span>橋下の番兵に挑む</span><small>敗北すると今回分を失う</small></button>
      ${canGoDeep ? '<button class="action-pill accent" data-action="bridge-deep"><span>封印の奥へ</span><small>長剣で次の遠征</small></button>' : ''}
    `;
    return;
  }

  // Overlook default contextual actions
  const target = getTargetLandmark(state);
  const nextUndiscovered = getNextUndiscoveredLandmark(state);
  const canFight = target.guardian && state.discoveredLandmarkIds.includes(target.id);

  container.innerHTML = `
    <button class="action-pill primary" data-action="bridge-start">
      <span>橋の下を探索</span>
      <small>${state.bridgeBest === 0 ? 'ここから冒険を始める' : 'もう一度遠征へ'}</small>
    </button>
    <button class="action-pill" data-action="gather">
      <span>🌿 素材採集</span>
      <small>鉄・ルーン</small>
    </button>
    <button class="action-pill" data-action="walk-sim">
      <span>歩行を試す</span>
      <small>${nextUndiscovered ? '+0.6km' : '探索済'}</small>
    </button>
    ${
      canFight
        ? `<button class="action-pill primary" data-action="enter-portal">
            <span>⚔️ ${target.guardian.name}へ</span>
            <small>Lv.${target.guardian.level}</small>
          </button>`
        : ''
    }
  `;
}

export function renderDrawerContent(drawerEl, drawerId, state, extra = {}) {
  if (!drawerId) {
    drawerEl.hidden = true;
    drawerEl.innerHTML = '';
    return;
  }
  drawerEl.hidden = false;
  const stats = getHeroStats(state);

  if (drawerId === 'equip') {
    const weapons = state.craftedGear
      .map((id) => GEAR_CATALOG[id])
      .filter((g) => g && g.slot === 'weapon');
    const tools = state.craftedGear
      .map((id) => GEAR_CATALOG[id])
      .filter((g) => g && g.slot === 'tool');

    drawerEl.innerHTML = `
      <div class="sheet-card">
        <div class="sheet-header">
          <h3>⚔️ 装備・所持素材</h3>
          <button class="close-btn" data-action="close-drawer" aria-label="閉じる">✕</button>
        </div>
        <div class="stat-strip">
          <span>攻撃力 <b>${stats.atk}</b></span>
          <span>防御力 <b>${stats.def}</b></span>
          <span>最大HP <b>${stats.maxHp}</b></span>
        </div>
        <div class="section-label">鍛造した武器（装備すると見た目・威力が変化）</div>
        <div class="card-list">
          ${weapons
            .map((w) => {
              const equipped = state.hero.equippedWeaponId === w.id;
              return `
                <div class="item-row ${equipped ? 'equipped' : ''}">
                  <div>
                    <div class="item-title">${w.name} <span class="stars">${'★'.repeat(w.stars)}</span></div>
                    <div class="item-sub">攻撃力 ${w.atk}${w.dragonBonusPct ? ` ・ 竜特効 +${w.dragonBonusPct}%` : ''}${w.ruinBonusPct ? ` ・ 遺跡特効 +${w.ruinBonusPct}%` : ''}</div>
                  </div>
                  <button class="mini-btn ${equipped ? 'active' : ''}" data-equip-id="${w.id}" ${equipped ? 'disabled' : ''}>
                    ${equipped ? '装備中' : '装備'}
                  </button>
                </div>
              `;
            })
            .join('')}
        </div>
        ${
          tools.length > 0
            ? `<div class="section-label">探索道具</div>
               <div class="card-list">
                 ${tools
                   .map((t) => {
                     const equipped = state.hero.equippedToolId === t.id;
                     return `
                       <div class="item-row ${equipped ? 'equipped' : ''}">
                         <div>
                           <div class="item-title">${t.name} <span class="stars">${'★'.repeat(t.stars)}</span></div>
                           <div class="item-sub">${t.desc}</div>
                         </div>
                         <button class="mini-btn ${equipped ? 'active' : ''}" data-equip-id="${t.id}" ${equipped ? 'disabled' : ''}>
                           ${equipped ? '装備中' : '装備'}
                         </button>
                       </div>
                     `;
                   })
                   .join('')}
               </div>`
            : ''
        }
        <div class="section-label">所持素材</div>
        <div class="mat-grid">
          ${Object.values(MATERIAL_CATALOG)
            .map(
              (m) => `
              <div class="mat-chip">
                <span>${m.icon} ${m.name}</span>
                <b>×${state.materials[m.id] || 0}</b>
              </div>
            `
            )
            .join('')}
        </div>
      </div>
    `;
    return;
  }

  if (drawerId === 'skills') {
    drawerEl.innerHTML = `
      <div class="sheet-card">
        <div class="sheet-header">
          <h3>📖 スキル・応急手当</h3>
          <button class="close-btn" data-action="close-drawer" aria-label="閉じる">✕</button>
        </div>
        <div class="card-list">
          ${SKILLS.map(
            (sk) => `
            <div class="item-row">
              <div>
                <div class="item-title">${sk.name} <span class="mp-pill">${sk.mpCost > 0 ? `MP ${sk.mpCost}` : `MP +${sk.mpGain}`}</span></div>
                <div class="item-sub">${sk.desc}</div>
              </div>
            </div>
          `
          ).join('')}
        </div>
        <div class="sheet-footer">
          <button class="action-pill primary full" data-action="use-herb">
            <span>🌿 薬草でHP回復（所持: ${state.materials.wild_herb || 0}）</span>
          </button>
        </div>
      </div>
    `;
    return;
  }

  if (drawerId === 'craft') {
    drawerEl.innerHTML = `
      <div class="sheet-card">
        <div class="sheet-header">
          <h3>⚒️ 夕暮れの鍛冶場・製作</h3>
          <button class="close-btn" data-action="close-drawer" aria-label="閉じる">✕</button>
        </div>
        <div class="mat-grid compact">
          ${Object.values(MATERIAL_CATALOG)
            .map((m) => `<div class="mat-chip"><span>${m.icon} ${m.name}</span><b>×${state.materials[m.id] || 0}</b></div>`)
            .join('')}
        </div>
        <div class="card-list">
          ${RECIPES.map((recipe) => {
            const gear = GEAR_CATALOG[recipe.gearId];
            const crafted = state.craftedGear.includes(gear.id);
            const check = canCraftRecipe(state, recipe.id);
            const costStr = Object.entries(recipe.costs)
              .map(([id, n]) => `${MATERIAL_CATALOG[id].name}×${n}`)
              .join(' / ');
            return `
              <div class="item-row ${crafted ? 'equipped' : ''}">
                <div>
                  <div class="item-title">${gear.name} <span class="stars">${'★'.repeat(gear.stars)}</span></div>
                  <div class="item-sub">${gear.slot === 'weapon' ? `攻撃力 ${gear.atk}` : '探索効率+35% / 採集+1'}${gear.dragonBonusPct ? ` ・ 竜特効 +${gear.dragonBonusPct}%` : ''}</div>
                  <div class="item-cost">必要素材: ${costStr}</div>
                </div>
                <button class="mini-btn ${check.ok ? 'gold' : ''}" data-craft-id="${recipe.id}" ${check.ok ? '' : 'disabled'}>
                  ${crafted ? '鍛造済' : '鍛造'}
                </button>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
    return;
  }

  if (drawerId === 'map') {
    const next = getNextUndiscoveredLandmark(state);
    const remKm = getRemainingKmToNextLandmark(state);
    drawerEl.innerHTML = `
      <div class="sheet-card">
        <div class="sheet-header">
          <h3>🗺️ 現実の移動 × 異界マップ</h3>
          <button class="close-btn" data-action="close-drawer" aria-label="閉じる">✕</button>
        </div>
        <div class="world-link-banner">
          <div class="link-split">
            <div class="link-half real">
              <span class="link-tag">現実世界</span>
              <small>累計 ${state.walkedKm.toFixed(1)} km 踏破</small>
            </div>
            <div class="link-arrow">➜</div>
            <div class="link-half fantasy">
              <span class="link-tag">Crownless</span>
              <small>${next ? `${next.name}まで ${remKm.toFixed(1)}km` : '全拠点開放済み'}</small>
            </div>
          </div>
          <div class="link-caption">📍 現実の移動が、世界の探索につながる（生座標は保存されません）</div>
        </div>
        <div class="link-actions">
          <button class="action-pill primary" data-action="walk-sim">
            <span>🚶 +0.6km 歩行シミュレート</span>
          </button>
          <button class="action-pill" data-action="geo-check">
            <span>📡 現在地で共鳴チェック</span>
          </button>
        </div>
        <div class="card-list">
          ${LANDMARKS.map((lm) => {
            const discovered = state.discoveredLandmarkIds.includes(lm.id);
            const claimed = state.claimedLandmarkIds.includes(lm.id);
            const selected = state.selectedLandmarkId === lm.id;
            return `
              <div class="item-row ${selected ? 'equipped' : ''}">
                <div>
                  <div class="item-title">
                    ${lm.kind === 'ruin' ? '💀' : lm.kind === 'dragon' ? '🏛️' : '🏰'} ${lm.name}
                    <span class="badge ${claimed ? 'gold' : discovered ? 'cyan' : ''}">
                      ${claimed ? '制覇済' : discovered ? '発見済' : `あと${Math.max(0, lm.requiredKm - state.walkedKm).toFixed(1)}km`}
                    </span>
                  </div>
                  <div class="item-sub">${lm.lore}${lm.blessing ? ` ／ 加護: ${lm.blessing.name} (${lm.blessing.effectLabel})` : ''}</div>
                </div>
                ${
                  lm.guardian && discovered
                    ? `<button class="mini-btn gold" data-select-landmark="${lm.id}">${selected ? '選択中' : '向かう'}</button>`
                    : ''
                }
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
    return;
  }

  if (drawerId === 'base') {
    const blessings = getActiveBlessings(state);
    drawerEl.innerHTML = `
      <div class="sheet-card">
        <div class="sheet-header">
          <h3>🏰 拠点・獲得した加護</h3>
          <button class="close-btn" data-action="close-drawer" aria-label="閉じる">✕</button>
        </div>
        <p class="sheet-note">発見した拠点の守護者を討伐して生還すると、その土地固有のパッシブ加護が以降の冒険すべてに自動適用されます。</p>
        <div class="section-label">発動中のパッシブ加護 (${blessings.length} / 3)</div>
        <div class="card-list">
          ${
            blessings.length > 0
              ? blessings
                  .map(
                    (b) => `
                <div class="item-row equipped">
                  <div>
                    <div class="item-title">✨ ${b.name}</div>
                    <div class="item-sub">${b.effectLabel}</div>
                  </div>
                  <span class="badge gold">有効</span>
                </div>
              `
                  )
                  .join('')
              : `<div class="item-row"><div class="item-sub">まだ制覇した拠点はありません。「忘れられた遺跡」の守護者に挑みましょう。</div></div>`
          }
        </div>
        <div class="sheet-footer row">
          <button class="action-pill" data-action="rest-town"><span>🔥 拠点で休息</span></button>
          <button class="action-pill primary" data-action="open-drawer" data-drawer="craft"><span>⚒️ 鍛冶場へ</span></button>
        </div>
      </div>
    `;
    return;
  }

  if (drawerId === 'menu') {
    drawerEl.innerHTML = `
      <div class="sheet-card">
        <div class="sheet-header">
          <h3>▦ メニュー・設定</h3>
          <button class="close-btn" data-action="close-drawer" aria-label="閉じる">✕</button>
        </div>
        <div class="item-row">
          <div>
            <div class="item-title">操作ガイド</div>
            <div class="item-sub">展望台では画面タップまたは WASD / 矢印キーで移動できます。採集→鍛造→守護者討伐で世界が広がります。</div>
          </div>
        </div>
        ${
          extra.saveMessage
            ? `<div class="save-msg">${extra.saveMessage}</div>`
            : ''
        }
        <div class="sheet-footer col">
          <button class="action-pill primary full" data-action="save-now"><span>💾 冒険データを手動セーブ</span></button>
          <button class="action-pill warn full" data-action="reset-save"><span>🔄 最初からやり直す</span></button>
          <a class="action-pill full link-btn" href="expedition.html"><span>📜 旧プロトタイプ（Whispering Woods）を開く</span></a>
        </div>
      </div>
    `;
  }
}

export function renderForgeRevealModal(modalEl, gearId) {
  if (!gearId || !GEAR_CATALOG[gearId]) {
    modalEl.hidden = true;
    modalEl.innerHTML = '';
    return;
  }
  const gear = GEAR_CATALOG[gearId];
  modalEl.hidden = false;
  modalEl.innerHTML = `
    <div class="reveal-card">
      <div class="reveal-kicker">✨ 鍛冶鍛造完了 ✨</div>
      <div class="reveal-name">${gear.name}</div>
      <div class="reveal-stars">${'★'.repeat(gear.stars)}</div>
      <div class="reveal-stats">
        ${gear.slot === 'weapon' ? `<div>攻撃力 <b>${gear.atk}</b></div>` : `<div>探索効率 <b>+35%</b></div>`}
        ${gear.dragonBonusPct ? `<div>竜特効 <b>+${gear.dragonBonusPct}%</b></div>` : ''}
        ${gear.ruinBonusPct ? `<div>遺跡特効 <b>+${gear.ruinBonusPct}%</b></div>` : ''}
      </div>
      <p class="reveal-desc">${gear.desc}</p>
      <button class="action-pill primary full" data-action="close-reveal">
        <span>⚔️ 装備して冒険を続ける</span>
      </button>
    </div>
  `;
}
