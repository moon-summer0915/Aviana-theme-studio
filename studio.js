import {
  CHANNEL_NAME,
  LOCAL_STORE_KEY,
  SCANNED_BUTTONS_KEY,
  PRESET_PATTERNS,
  PRESET_STICKERS,
  CLICK_FX_PRESETS,
  createDefaultLayer,
  createDefaultPreset,
  normalizeStore,
  compilePresetToCSS,
  buildNativeThemeJson,
  stickerToSvg,
  escCssUrl,
} from './shared/compiler.js';

const DEFAULT_MOCK_BUTTONS = [
  { key: 'leftNavDrawerIcon', label: 'AI 配置', glyph: '🎛️' },
  { key: 'sys-settings-button', label: '系统设置', glyph: '⚙️' },
  { key: 'WI-settings-button', label: '世界书', glyph: '📖' },
  { key: 'user-settings-button', label: '用户设置', glyph: '🎨' },
  { key: 'backgrounds-button', label: '背景图', glyph: '🖼️' },
  { key: 'extensions-settings-button', label: '扩展', glyph: '🧩' },
  { key: 'rm_button_characters', label: '角色卡', glyph: '👤' },
];

let store = null;
let scannedButtons = [];
let channel = null;
let currentTab = 'topbar';
let selectedLayerId = null;
let selectedStickerId = null;
let mockExpanded = false;
let saveTimer = null;

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getActivePreset() {
  return store.presets.find((p) => p.id === store.activePresetId) || store.presets[0];
}

function loadData() {
  try {
    const raw = localStorage.getItem(LOCAL_STORE_KEY);
    store = normalizeStore(raw ? JSON.parse(raw) : null);
  } catch (_) {
    store = normalizeStore(null);
  }
  try {
    const rawBtns = localStorage.getItem(SCANNED_BUTTONS_KEY);
    scannedButtons = rawBtns ? JSON.parse(rawBtns) : [];
  } catch (_) {
    scannedButtons = [];
  }
}

function saveAndSync({ immediate = false } = {}) {
  store.savedAt = Date.now();
  const preset = getActivePreset();
  if (preset) preset.updatedAt = Date.now();

  const doSave = () => {
    try {
      localStorage.setItem(LOCAL_STORE_KEY, JSON.stringify(store));
    } catch (_) {}
    if (channel) {
      try {
        channel.postMessage({ type: 'STORE_UPDATE', store });
      } catch (_) {}
    }
    setStatus('已同步到酒馆 ✓');
  };

  clearTimeout(saveTimer);
  if (immediate) doSave();
  else {
    setStatus('编辑中…');
    saveTimer = setTimeout(doSave, 180);
  }
}

function setStatus(text) {
  const el = document.getElementById('st-sync-status');
  if (el) el.textContent = text;
}

function getEffectiveButtons() {
  if (scannedButtons.length > 0) {
    return scannedButtons.map((b, i) => ({
      ...b,
      glyph: DEFAULT_MOCK_BUTTONS[i % DEFAULT_MOCK_BUTTONS.length]?.glyph || '✦',
    }));
  }
  return DEFAULT_MOCK_BUTTONS;
}

/* ---------------- 仿酒馆预览画布渲染 ---------------- */
function renderPreview() {
  const preset = getActivePreset();
  const styleEl = document.getElementById('ts-studio-preview-style');
  const sleepBtn = document.getElementById('btn-toggle-sleep');
  if (sleepBtn) {
    sleepBtn.textContent = store.masterSleep ? '🛑 休眠: 开(已还原)' : '🛑 休眠: 关';
    sleepBtn.classList.toggle('btn-danger', store.masterSleep);
  }

  styleEl.textContent = store.masterSleep
    ? ''
    : compilePresetToCSS(preset, { masterSleep: false, previewScope: '#ts-mock-phone' });

  renderMockTopBar(preset);
  renderMockStickers(preset);
}

function renderMockTopBar(preset) {
  const bar = document.getElementById('ts-mock-topbar');
  const valEl = document.getElementById('ts-mock-valance');
  if (!bar || !valEl) return;

  bar.innerHTML = '';
  bar.classList.remove('ts-collapsed', 'ts-expanded', 'ts-veil-active');

  if (store.masterSleep || preset.modules?.topBar === false) {
    bar.style.display = 'flex';
    bar.style.justifyContent = 'space-around';
    bar.style.padding = '6px';
    valEl.style.display = 'none';
    getEffectiveButtons().forEach((b) => {
      const d = document.createElement('div');
      d.className = 'drawer';
      d.innerHTML = `<div class="drawer-toggle"><i class="drawer-icon">${b.glyph}</i></div>`;
      bar.appendChild(d);
    });
    return;
  }

  const tb = preset.topBar;
  const bgWrap = document.createElement('div');
  bgWrap.id = 'ts-mock-bg-layers';
  const veilWrap = document.createElement('div');
  veilWrap.id = 'ts-mock-veil-layers';

  (tb.layers || [])
    .filter((l) => l && l.visible !== false)
    .forEach((l) => {
      const div = document.createElement('div');
      div.className = 'ts-topbar-layer-item';
      div.setAttribute('data-ts-layer-id', l.id);
      if (l.role === 'veil') {
        if (tb.veil?.enabled) veilWrap.appendChild(div);
      } else {
        bgWrap.appendChild(div);
      }
    });

  bar.appendChild(bgWrap);

  const btns = getEffectiveButtons();
  const iconsCfg = tb.icons || {};
  const explicitKept = btns.filter((b) => iconsCfg[b.key]?.visibleInCollapsed && !iconsCfg[b.key]?.hidden);
  let keptSet = new Set(explicitKept.map((b) => b.key));
  if (tb.collapse?.enabled && keptSet.size === 0) {
    const maxV = Math.max(1, Number(tb.collapse.maxVisible ?? 3));
    btns.filter((b) => !iconsCfg[b.key]?.hidden).slice(0, maxV).forEach((b) => keptSet.add(b.key));
  }

  btns.forEach((b) => {
    const d = document.createElement('div');
    d.className = 'drawer' + (keptSet.has(b.key) ? ' ts-keep-visible' : '');
    d.setAttribute('data-ts-btn-key', b.key);
    d.innerHTML = `<div class="drawer-toggle" title="${escHtml(b.label)}"><i class="drawer-icon">${b.glyph}</i></div>`;
    bar.appendChild(d);
  });

  if (tb.collapse?.enabled) {
    bar.classList.add(mockExpanded ? 'ts-expanded' : 'ts-collapsed');
    const expBtn = document.createElement('button');
    expBtn.id = 'ts-mock-expand-btn';
    expBtn.type = 'button';
    expBtn.style.order = '9999';
    const trigImg = escCssUrl(tb.collapse.triggerImageUrl);
    expBtn.innerHTML = trigImg
      ? `<img src="${trigImg}" alt="" />`
      : `<span>${mockExpanded ? '✕' : escHtml(tb.collapse.triggerEmoji || '✿')}</span>`;
    expBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      mockExpanded = !mockExpanded;
      renderMockTopBar(preset);
    });
    bar.appendChild(expBtn);
  }

  bar.appendChild(veilWrap);
  if (tb.veil?.enabled) bar.classList.add('ts-veil-active');

  if (tb.valance?.enabled) {
    valEl.style.display = 'block';
    requestAnimationFrame(() => {
      const rect = bar.getBoundingClientRect();
      const parentRect = bar.parentElement.getBoundingClientRect();
      valEl.style.top = `${Math.round(rect.bottom - parentRect.top + Number(tb.valance.offsetTopPx ?? 0))}px`;
      valEl.style.left = `${Math.round(rect.left - parentRect.left)}px`;
      valEl.style.width = `${Math.round(rect.width)}px`;
    });
  } else {
    valEl.style.display = 'none';
  }
}

function renderMockStickers(preset) {
  const bg = document.getElementById('ts-mock-bg-stickers');
  const fg = document.getElementById('ts-mock-fg-stickers');
  bg.innerHTML = '';
  fg.innerHTML = '';
  if (store.masterSleep || preset.modules?.stickers === false) return;

  (preset.stickers || [])
    .filter((s) => s && s.visible !== false)
    .forEach((stk) => {
      const el = document.createElement('div');
      el.className = 'ts-mock-sticker';
      el.style.left = `${Number(stk.x ?? 50)}%`;
      el.style.top = `${Number(stk.y ?? 20)}%`;
      // 模拟屏按比例缩小展示贴纸尺寸
      el.style.width = `${Math.round(Number(stk.widthPx ?? 80) * 0.72)}px`;
      el.style.opacity = `${Number(stk.opacity ?? 0.9)}`;
      el.style.transform = `translate(-50%, -50%) rotate(${Number(stk.rotateDeg ?? 0)}deg)`;
      if (stk.id === selectedStickerId && currentTab === 'stickers') {
        el.style.outline = '1px dashed rgba(243,184,208,0.9)';
        el.style.outlineOffset = '3px';
      }

      if (stk.sourceType === 'url') {
        const safe = escCssUrl(stk.imageUrl);
        if (!safe) return;
        el.innerHTML = `<img src="${safe}" alt="" />`;
      } else {
        el.innerHTML = stickerToSvg(stk.presetId || 'magnolia', stk.presetColor || '#f8d7e6');
      }

      el.addEventListener('click', (e) => {
        e.stopPropagation();
        selectedStickerId = stk.id;
        switchTab('stickers');
      });

      if (stk.layer === 'bg') bg.appendChild(el);
      else fg.appendChild(el);
    });
}

/* ---------------- 预览区点击特效试玩 ---------------- */
function triggerMockClickFx(clientX, clientY) {
  const preset = getActivePreset();
  if (store.masterSleep || preset.modules?.clickFx === false || !preset.clickFx?.enabled) return;
  const stage = document.getElementById('ts-mock-phone');
  const fxLayer = document.getElementById('ts-mock-fx-layer');
  const rect = stage.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;

  const fx = preset.clickFx;
  const dur = Math.max(200, Math.min(2000, Number(fx.durationMs ?? 600)));
  const size = Math.max(16, Math.min(120, Number(fx.sizePx ?? 40)));
  const color = fx.color || '#f7c8dc';

  const node = document.createElement('div');
  node.className = 'ts-fx-node';
  node.style.left = `${x}px`;
  node.style.top = `${y}px`;

  if (fx.preset === 'ripple') {
    const ring = document.createElement('div');
    ring.style.width = `${size}px`;
    ring.style.height = `${size}px`;
    ring.style.borderRadius = '50%';
    ring.style.border = `2px solid ${color}`;
    ring.style.animation = `ts-fx-ripple ${dur}ms ease-out forwards`;
    node.appendChild(ring);
  } else if (fx.preset === 'petals' || fx.preset === 'sparkles') {
    const count = fx.preset === 'petals' ? 5 : 6;
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count;
      const d = size * 0.75;
      const p = document.createElement('span');
      p.textContent = fx.preset === 'petals' ? '❀' : '✦';
      p.style.position = 'absolute';
      p.style.color = color;
      p.style.fontSize = `${Math.max(12, Math.round(size * 0.36))}px`;
      p.style.setProperty('--dx', `${Math.round(Math.cos(a) * d)}px`);
      p.style.setProperty('--dy', `${Math.round(Math.sin(a) * d)}px`);
      p.style.setProperty('--rot', `${Math.round((Math.random() - 0.5) * 120)}deg`);
      p.style.animation = `ts-fx-burst ${dur}ms ease-out forwards`;
      node.appendChild(p);
    }
  } else if (fx.preset === 'emoji') {
    const el = document.createElement('div');
    el.style.animation = `ts-fx-emoji ${dur}ms ease-out forwards`;
    const safeUrl = escCssUrl(fx.imageUrl);
    el.innerHTML = safeUrl
      ? `<img src="${safeUrl}" style="width:${size * 0.7}px;height:${size * 0.7}px;object-fit:contain;" alt="" />`
      : `<span style="font-size:${Math.max(16, Math.round(size * 0.55))}px;">${escHtml(fx.emoji || '🌸')}</span>`;
    node.appendChild(el);
  } else if (fx.preset === 'custom') {
    document.getElementById('ts-studio-customfx-style').textContent = fx.customCss || '';
    node.innerHTML = fx.customHtml || '<div class="ts-c-fx">✨</div>';
  }

  fxLayer.appendChild(node);
  setTimeout(() => node.remove(), dur + 80);
}

/* ---------------- 底部 4 个主编辑面板渲染 ---------------- */
function switchTab(tab) {
  currentTab = tab;
  document.querySelectorAll('.nav-btn').forEach((b) => {
    b.classList.toggle('active', b.getAttribute('data-tab') === tab);
  });
  renderEditor();
  renderPreview();
}

function renderEditor() {
  const body = document.getElementById('st-editor-body');
  if (!body) return;
  if (currentTab === 'topbar') renderTopBarEditor(body);
  else if (currentTab === 'stickers') renderStickersEditor(body);
  else if (currentTab === 'clickfx') renderClickFxEditor(body);
  else renderPresetsEditor(body);
}

function renderTopBarEditor(body) {
  const p = getActivePreset();
  const tb = p.topBar;
  const layers = tb.layers || [];
  if (selectedLayerId && !layers.some((l) => l.id === selectedLayerId)) selectedLayerId = null;

  const btns = getEffectiveButtons();

  body.innerHTML = `
    <div class="card">
      <div class="card-title">
        <span>🎀 顶栏总体形态</span>
        <label class="switch"><input type="checkbox" id="tb-mod-on" ${p.modules.topBar !== false ? 'checked' : ''}><span>启用顶栏改造</span></label>
      </div>
      <div class="row">
        <div class="field">
          <label>摆放形式</label>
          <select id="tb-mode">
            <option value="floating" ${tb.mode === 'floating' ? 'selected' : ''}>悬浮胶囊</option>
            <option value="docked" ${tb.mode === 'docked' ? 'selected' : ''}>贴边通栏</option>
          </select>
        </div>
        <div class="field">
          <label>图标尺寸 <span>${tb.iconSizePx}px</span></label>
          <input type="range" min="12" max="30" id="tb-iconsize" value="${tb.iconSizePx}">
        </div>
      </div>
      <div class="row">
        <div class="field"><label>悬浮宽度 <span>${tb.widthPercent}%</span></label><input type="range" min="50" max="100" id="tb-width" value="${tb.widthPercent}"></div>
        <div class="field"><label>距顶偏移 <span>${tb.topOffsetPx}px</span></label><input type="range" min="0" max="36" id="tb-topoff" value="${tb.topOffsetPx}"></div>
        <div class="field"><label>圆角 <span>${tb.radiusPx}px</span></label><input type="range" min="0" max="36" id="tb-radius" value="${tb.radiusPx}"></div>
      </div>
    </div>

    <div class="card">
      <div class="card-title">
        <span>📚 顶栏图层堆栈（点击某层编辑）</span>
        <div style="display:flex;gap:6px;">
          <button class="btn" id="tb-add-underlay">+ 背景层</button>
          <button class="btn" id="tb-add-veil">+ 帷幕遮罩层</button>
        </div>
      </div>
      ${layers.map((l, idx) => `
        <div class="sub-item ${l.id === selectedLayerId ? 'active' : ''}" data-layer-card="${l.id}">
          <div class="row">
            <span style="font-size:13px;font-weight:600;">${l.role === 'veil' ? '🎭 [顶层帷幕]' : '🧱 [底衬]'} ${escHtml(l.name)}</span>
            <div style="display:flex;gap:4px;">
              <button class="btn" data-l-act="eye" data-id="${l.id}">${l.visible !== false ? '👁' : '🚫'}</button>
              <button class="btn" data-l-act="up" data-idx="${idx}">▲</button>
              <button class="btn" data-l-act="down" data-idx="${idx}">▼</button>
              <button class="btn btn-danger" data-l-act="del" data-id="${l.id}">✕</button>
            </div>
          </div>
          ${l.id === selectedLayerId ? renderLayerDetailForm(l) : ''}
        </div>
      `).join('')}
    </div>

    <div class="card">
      <div class="card-title">
        <span>🔽 折叠展开 & 🎭 帷幕穿透</span>
      </div>
      <label class="switch"><input type="checkbox" id="tb-col-on" ${tb.collapse.enabled ? 'checked' : ''}><span>开启顶栏折叠（平时只留少数图标，点击展开一条）</span></label>
      ${tb.collapse.enabled ? `
        <div class="row">
          <div class="field"><label>默认保留个数 <span>${tb.collapse.maxVisible}</span></label><input type="range" min="1" max="6" id="tb-col-max" value="${tb.collapse.maxVisible}"></div>
          <div class="field"><label>触发 Emoji</label><input type="text" id="tb-col-emoji" value="${escHtml(tb.collapse.triggerEmoji)}"></div>
          <div class="field"><label>触发按钮图片链接(可选)</label><input type="url" id="tb-col-img" placeholder="外链或 /img/xxx.png" value="${escHtml(tb.collapse.triggerImageUrl)}"></div>
        </div>
      ` : ''}

      <label class="switch"><input type="checkbox" id="tb-veil-on" ${tb.veil.enabled ? 'checked' : ''}><span>开启帷幕遮罩（图标藏在帷幕层下方，点击依然有效）</span></label>
      ${tb.veil.enabled ? `
        <div class="row">
          <div class="field"><label>帷幕下图标显隐度 <span>${Math.round(tb.veil.iconOpacity * 100)}%</span></label><input type="range" min="0" max="1" step="0.02" id="tb-veil-op" value="${tb.veil.iconOpacity}"></div>
          <label class="switch"><input type="checkbox" id="tb-veil-peek" ${tb.veil.peekOnTap ? 'checked' : ''}><span>点击时微亮显形</span></label>
          <label class="switch"><input type="checkbox" id="tb-veil-dot" ${tb.veil.dotHint ? 'checked' : ''}><span>显示极简定位点</span></label>
        </div>
      ` : ''}
    </div>

    <div class="card">
      <div class="card-title">
        <span>🌿 下摆悬垂幕帘（压在滑动聊天之上）</span>
        <label class="switch"><input type="checkbox" id="tb-val-on" ${tb.valance.enabled ? 'checked' : ''}><span>启用</span></label>
      </div>
      ${tb.valance.enabled ? `
        <div class="row">
          <div class="field">
            <label>来源</label>
            <select id="tb-val-src">
              <option value="preset" ${tb.valance.sourceType === 'preset' ? 'selected' : ''}>内置轻纹理</option>
              <option value="url" ${tb.valance.sourceType === 'url' ? 'selected' : ''}>图片外链 / 本地路径</option>
            </select>
          </div>
          ${tb.valance.sourceType === 'url' ? `
            <div class="field"><label>幕帘图片链接</label><input type="url" id="tb-val-url" placeholder="https://... 或 /img/玉兰边.png" value="${escHtml(tb.valance.imageUrl)}"></div>
          ` : `
            <div class="field">
              <label>纹理</label>
              <select id="tb-val-pid">${PRESET_PATTERNS.filter(x => x.id !== 'none').map(x => `<option value="${x.id}" ${tb.valance.presetId === x.id ? 'selected' : ''}>${x.name}</option>`).join('')}</select>
            </div>
            <div class="field" style="max-width:70px;"><label>颜色</label><input type="color" id="tb-val-color" value="${escHtml(tb.valance.presetColor || '#f7dce8')}"></div>
          `}
        </div>
        <div class="row">
          <div class="field"><label>高度 <span>${tb.valance.heightPx}px</span></label><input type="range" min="8" max="120" id="tb-val-h" value="${tb.valance.heightPx}"></div>
          <div class="field"><label>底部羽化 <span>${tb.valance.featherBottomPx}px</span></label><input type="range" min="0" max="50" id="tb-val-feather" value="${tb.valance.featherBottomPx}"></div>
          <div class="field"><label>透明度 <span>${Math.round(tb.valance.opacity * 100)}%</span></label><input type="range" min="0.1" max="1" step="0.05" id="tb-val-op" value="${tb.valance.opacity}"></div>
        </div>
        <label class="switch"><input type="checkbox" id="tb-val-rep" ${tb.valance.repeatX ? 'checked' : ''}><span>横向平铺（适合蕾丝花边）</span></label>
      ` : ''}
    </div>

    <div class="card">
      <div class="card-title">
        <span>🧩 顶栏按钮定制（${scannedButtons.length ? '已同步真实酒馆按钮' : '预览模拟按钮'}）</span>
        <button class="btn" id="tb-req-scan">🔄 刷新扫描</button>
      </div>
      ${btns.map((b, i) => {
        const cfg = tb.icons[b.key] || {};
        return `
          <div class="sub-item">
            <div class="row">
              <span style="font-size:13px;">${b.glyph} <b>${escHtml(b.label)}</b></span>
              <div style="display:flex;gap:8px;">
                <label class="switch"><input type="checkbox" data-ico-keep="${b.key}" ${cfg.visibleInCollapsed ? 'checked' : ''}><span>折叠时保留</span></label>
                <label class="switch"><input type="checkbox" data-ico-hide="${b.key}" ${cfg.hidden ? 'checked' : ''}><span>隐藏</span></label>
              </div>
            </div>
            <div class="row">
              <div class="field"><input type="url" data-ico-url="${b.key}" placeholder="替换图标图片URL" value="${escHtml(cfg.customImageUrl || '')}"></div>
              <div class="field" style="max-width:80px;"><input type="text" data-ico-emo="${b.key}" placeholder="或Emoji" value="${escHtml(cfg.customEmoji || '')}"></div>
              <div class="field" style="max-width:70px;"><input type="number" data-ico-ord="${b.key}" placeholder="顺序" value="${typeof cfg.order === 'number' ? cfg.order : i}"></div>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;

  bindTopBarEditorEvents(body, p);
}

function renderLayerDetailForm(l) {
  return `
    <div style="border-top:1px dashed rgba(255,255,255,0.14);padding-top:8px;display:flex;flex-direction:column;gap:8px;">
      <div class="row">
        <div class="field"><label>层名称</label><input type="text" data-ld="name" data-id="${l.id}" value="${escHtml(l.name)}"></div>
        <div class="field">
          <label>填充类型</label>
          <select data-ld="type" data-id="${l.id}">
            <option value="color" ${l.type === 'color' ? 'selected' : ''}>纯色</option>
            <option value="gradient" ${l.type === 'gradient' ? 'selected' : ''}>渐变</option>
            <option value="pattern" ${l.type === 'pattern' ? 'selected' : ''}>内置轻纹理</option>
            <option value="image" ${l.type === 'image' ? 'selected' : ''}>图片链接/路径</option>
            <option value="blur" ${l.type === 'blur' ? 'selected' : ''}>毛玻璃</option>
          </select>
        </div>
      </div>
      ${l.type === 'color' || l.type === 'blur' ? `
        <div class="row">
          <div class="field"><label>颜色 (支持 rgba)</label><input type="text" data-ld="color" data-id="${l.id}" value="${escHtml(l.color)}"></div>
          ${l.type === 'blur' ? `<div class="field"><label>模糊度 <span>${l.blurPx}px</span></label><input type="range" min="0" max="30" data-ld="blurPx" data-id="${l.id}" value="${l.blurPx}"></div>` : ''}
        </div>
      ` : ''}
      ${l.type === 'gradient' ? `<div class="field"><label>CSS 渐变</label><input type="text" data-ld="gradient" data-id="${l.id}" value="${escHtml(l.gradient)}"></div>` : ''}
      ${l.type === 'pattern' ? `
        <div class="row">
          <div class="field"><label>纹理图案</label><select data-ld="patternId" data-id="${l.id}">${PRESET_PATTERNS.map(pt => `<option value="${pt.id}" ${l.patternId === pt.id ? 'selected' : ''}>${pt.name}</option>`).join('')}</select></div>
          <div class="field" style="max-width:70px;"><label>纹理色</label><input type="color" data-ld="patternColor" data-id="${l.id}" value="${escHtml(l.patternColor || '#ffffff')}"></div>
        </div>
      ` : ''}
      ${l.type === 'image' ? `
        <div class="row">
          <div class="field"><label>图片外链或 /img/ 路径</label><input type="url" data-ld="imageUrl" data-id="${l.id}" placeholder="https://..." value="${escHtml(l.imageUrl)}"></div>
          <div class="field" style="max-width:95px;"><label>适配</label><select data-ld="imageFit" data-id="${l.id}"><option value="cover" ${l.imageFit === 'cover' ? 'selected' : ''}>铺满</option><option value="contain" ${l.imageFit === 'contain' ? 'selected' : ''}>完整</option></select></div>
        </div>
      ` : ''}
      <div class="row">
        <div class="field"><label>透明度 <span>${Math.round(l.opacity * 100)}%</span></label><input type="range" min="0" max="1" step="0.05" data-ld="opacity" data-id="${l.id}" value="${l.opacity}"></div>
        <div class="field"><label>底边羽化 <span>${l.maskFeatherPx}px</span></label><input type="range" min="0" max="40" data-ld="maskFeatherPx" data-id="${l.id}" value="${l.maskFeatherPx}"></div>
        <div class="field"><label>描边粗细 <span>${l.borderWidth}px</span></label><input type="range" min="0" max="4" data-ld="borderWidth" data-id="${l.id}" value="${l.borderWidth}"></div>
      </div>
    </div>
  `;
}

function bindTopBarEditorEvents(body, p) {
  const tb = p.topBar;
  const syncAndPreview = (rerenderEd = false) => {
    renderPreview();
    saveAndSync();
    if (rerenderEd) renderEditor();
  };

  body.querySelector('#tb-mod-on')?.addEventListener('change', (e) => { p.modules.topBar = e.target.checked; syncAndPreview(); });
  body.querySelector('#tb-mode')?.addEventListener('change', (e) => { tb.mode = e.target.value; syncAndPreview(); });

  const rangeMap = { 'tb-iconsize': 'iconSizePx', 'tb-width': 'widthPercent', 'tb-topoff': 'topOffsetPx', 'tb-radius': 'radiusPx' };
  Object.entries(rangeMap).forEach(([id, key]) => {
    body.querySelector(`#${id}`)?.addEventListener('input', (e) => {
      tb[key] = Number(e.target.value);
      const sp = e.target.previousElementSibling?.querySelector('span');
      if (sp) sp.textContent = `${tb[key]}${key === 'widthPercent' ? '%' : 'px'}`;
      syncAndPreview();
    });
  });

  body.querySelector('#tb-add-underlay')?.addEventListener('click', () => {
    const l = createDefaultLayer({ name: '新背景层', role: 'underlay', type: 'gradient' });
    tb.layers.push(l);
    selectedLayerId = l.id;
    syncAndPreview(true);
  });

  body.querySelector('#tb-add-veil')?.addEventListener('click', () => {
    const l = createDefaultLayer({ name: '艺术帷幕遮罩', role: 'veil', type: 'image', opacity: 0.92, maskFeatherPx: 8 });
    tb.layers.push(l);
    tb.veil.enabled = true;
    selectedLayerId = l.id;
    syncAndPreview(true);
  });

  body.querySelectorAll('[data-layer-card]').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('button,input,select')) return;
      const id = card.getAttribute('data-layer-card');
      selectedLayerId = selectedLayerId === id ? null : id;
      renderEditor();
    });
  });

  body.querySelectorAll('[data-l-act]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const act = btn.getAttribute('data-l-act');
      const id = btn.getAttribute('data-id');
      const idx = Number(btn.getAttribute('data-idx'));
      if (act === 'eye') {
        const l = tb.layers.find((x) => x.id === id);
        if (l) l.visible = l.visible === false;
      } else if (act === 'del') {
        tb.layers = tb.layers.filter((x) => x.id !== id);
      } else if (act === 'up' && idx > 0) {
        [tb.layers[idx - 1], tb.layers[idx]] = [tb.layers[idx], tb.layers[idx - 1]];
      } else if (act === 'down' && idx < tb.layers.length - 1) {
        [tb.layers[idx + 1], tb.layers[idx]] = [tb.layers[idx], tb.layers[idx + 1]];
      }
      syncAndPreview(true);
    });
  });

  body.querySelectorAll('[data-ld]').forEach((el) => {
    const ev = el.tagName === 'SELECT' ? 'change' : 'input';
    el.addEventListener(ev, () => {
      const id = el.getAttribute('data-id');
      const key = el.getAttribute('data-ld');
      const l = tb.layers.find((x) => x.id === id);
      if (!l) return;
      l[key] = el.type === 'range' ? Number(el.value) : el.value;
      const sp = el.previousElementSibling?.querySelector('span');
      if (sp) sp.textContent = key === 'opacity' ? `${Math.round(l[key] * 100)}%` : `${l[key]}px`;
      syncAndPreview(key === 'type');
    });
  });

  // 折叠与帷幕
  body.querySelector('#tb-col-on')?.addEventListener('change', (e) => { tb.collapse.enabled = e.target.checked; syncAndPreview(true); });
  body.querySelector('#tb-col-max')?.addEventListener('input', (e) => { tb.collapse.maxVisible = Number(e.target.value); syncAndPreview(); });
  body.querySelector('#tb-col-emoji')?.addEventListener('input', (e) => { tb.collapse.triggerEmoji = e.target.value; syncAndPreview(); });
  body.querySelector('#tb-col-img')?.addEventListener('input', (e) => { tb.collapse.triggerImageUrl = e.target.value; syncAndPreview(); });

  body.querySelector('#tb-veil-on')?.addEventListener('change', (e) => { tb.veil.enabled = e.target.checked; syncAndPreview(true); });
  body.querySelector('#tb-veil-op')?.addEventListener('input', (e) => {
    tb.veil.iconOpacity = Number(e.target.value);
    const sp = e.target.previousElementSibling?.querySelector('span');
    if (sp) sp.textContent = `${Math.round(tb.veil.iconOpacity * 100)}%`;
    syncAndPreview();
  });
  body.querySelector('#tb-veil-peek')?.addEventListener('change', (e) => { tb.veil.peekOnTap = e.target.checked; syncAndPreview(); });
  body.querySelector('#tb-veil-dot')?.addEventListener('change', (e) => { tb.veil.dotHint = e.target.checked; syncAndPreview(); });

  // 下摆幕帘
  body.querySelector('#tb-val-on')?.addEventListener('change', (e) => { tb.valance.enabled = e.target.checked; syncAndPreview(true); });
  body.querySelector('#tb-val-src')?.addEventListener('change', (e) => { tb.valance.sourceType = e.target.value; syncAndPreview(true); });
  body.querySelector('#tb-val-url')?.addEventListener('input', (e) => { tb.valance.imageUrl = e.target.value; syncAndPreview(); });
  body.querySelector('#tb-val-pid')?.addEventListener('change', (e) => { tb.valance.presetId = e.target.value; syncAndPreview(); });
  body.querySelector('#tb-val-color')?.addEventListener('input', (e) => { tb.valance.presetColor = e.target.value; syncAndPreview(); });
  body.querySelector('#tb-val-rep')?.addEventListener('change', (e) => { tb.valance.repeatX = e.target.checked; syncAndPreview(); });
  [['tb-val-h', 'heightPx', 'px'], ['tb-val-feather', 'featherBottomPx', 'px'], ['tb-val-op', 'opacity', '%']].forEach(([id, k, u]) => {
    body.querySelector(`#${id}`)?.addEventListener('input', (e) => {
      tb.valance[k] = Number(e.target.value);
      const sp = e.target.previousElementSibling?.querySelector('span');
      if (sp) sp.textContent = u === '%' ? `${Math.round(tb.valance[k] * 100)}%` : `${tb.valance[k]}px`;
      syncAndPreview();
    });
  });

  // 图标列表
  body.querySelector('#tb-req-scan')?.addEventListener('click', () => {
    channel?.postMessage({ type: 'REQUEST_SCAN' });
    setStatus('已向酒馆请求重新扫描…');
  });

  const ensureIconCfg = (k) => {
    if (!tb.icons[k]) tb.icons[k] = {};
    return tb.icons[k];
  };
  body.querySelectorAll('[data-ico-keep]').forEach((el) => el.addEventListener('change', () => {
    ensureIconCfg(el.getAttribute('data-ico-keep')).visibleInCollapsed = el.checked;
    syncAndPreview();
  }));
  body.querySelectorAll('[data-ico-hide]').forEach((el) => el.addEventListener('change', () => {
    ensureIconCfg(el.getAttribute('data-ico-hide')).hidden = el.checked;
    syncAndPreview();
  }));
  body.querySelectorAll('[data-ico-url]').forEach((el) => el.addEventListener('input', () => {
    ensureIconCfg(el.getAttribute('data-ico-url')).customImageUrl = el.value;
    syncAndPreview();
  }));
  body.querySelectorAll('[data-ico-emo]').forEach((el) => el.addEventListener('input', () => {
    ensureIconCfg(el.getAttribute('data-ico-emo')).customEmoji = el.value;
    syncAndPreview();
  }));
  body.querySelectorAll('[data-ico-ord]').forEach((el) => el.addEventListener('input', () => {
    ensureIconCfg(el.getAttribute('data-ico-ord')).order = Number(el.value);
    syncAndPreview();
  }));
}

function renderStickersEditor(body) {
  const p = getActivePreset();
  const list = p.stickers || [];
  if (selectedStickerId && !list.some((s) => s.id === selectedStickerId)) selectedStickerId = null;

  body.innerHTML = `
    <div class="card">
      <div class="card-title">
        <span>🌸 全屏自由贴纸</span>
        <div style="display:flex;gap:8px;align-items:center;">
          <label class="switch"><input type="checkbox" id="stk-mod-on" ${p.modules.stickers !== false ? 'checked' : ''}><span>启用</span></label>
          <button class="btn btn-primary" id="stk-add-btn">+ 添加贴纸</button>
        </div>
      </div>
      ${list.length === 0 ? '<div style="font-size:12px;opacity:0.7;">还没有贴纸，点击右上角添加一张吧！</div>' : ''}
      ${list.map((s) => `
        <div class="sub-item ${s.id === selectedStickerId ? 'active' : ''}" data-stk-card="${s.id}">
          <div class="row">
            <span>${s.layer === 'bg' ? '🖼 [后景]' : '✨ [前景穿透]'} <b>${escHtml(s.name)}</b></span>
            <div style="display:flex;gap:4px;">
              <button class="btn" data-s-act="eye" data-id="${s.id}">${s.visible !== false ? '👁' : '🚫'}</button>
              <button class="btn btn-danger" data-s-act="del" data-id="${s.id}">✕</button>
            </div>
          </div>
          ${s.id === selectedStickerId ? `
            <div style="border-top:1px dashed rgba(255,255,255,0.14);padding-top:8px;display:flex;flex-direction:column;gap:8px;">
              <div class="row">
                <div class="field"><label>贴纸名</label><input type="text" data-sd="name" data-id="${s.id}" value="${escHtml(s.name)}"></div>
                <div class="field">
                  <label>放置层级</label>
                  <select data-sd="layer" data-id="${s.id}">
                    <option value="fg" ${s.layer === 'fg' ? 'selected' : ''}>前景顶层（穿透不挡点击）</option>
                    <option value="bg" ${s.layer === 'bg' ? 'selected' : ''}>后景底层（垫在聊天背后）</option>
                  </select>
                </div>
              </div>
              <div class="row">
                <div class="field">
                  <label>素材来源</label>
                  <select data-sd="sourceType" data-id="${s.id}">
                    <option value="preset" ${s.sourceType === 'preset' ? 'selected' : ''}>内置简约图形</option>
                    <option value="url" ${s.sourceType === 'url' ? 'selected' : ''}>图片外链 / 本地路径</option>
                  </select>
                </div>
                ${s.sourceType === 'url' ? `
                  <div class="field"><label>图片链接</label><input type="url" data-sd="imageUrl" data-id="${s.id}" placeholder="https://... 或 /img/贴纸.png" value="${escHtml(s.imageUrl)}"></div>
                ` : `
                  <div class="field"><label>图形</label><select data-sd="presetId" data-id="${s.id}">${PRESET_STICKERS.map(ps => `<option value="${ps.id}" ${s.presetId === ps.id ? 'selected' : ''}>${ps.name}</option>`).join('')}</select></div>
                  <div class="field" style="max-width:70px;"><label>颜色</label><input type="color" data-sd="presetColor" data-id="${s.id}" value="${escHtml(s.presetColor || '#f8d7e6')}"></div>
                `}
              </div>
              <div class="row">
                <div class="field"><label>左右 X <span>${s.x}%</span></label><input type="range" min="-10" max="110" step="1" data-sd="x" data-id="${s.id}" value="${s.x}"></div>
                <div class="field"><label>上下 Y <span>${s.y}%</span></label><input type="range" min="-10" max="110" step="1" data-sd="y" data-id="${s.id}" value="${s.y}"></div>
              </div>
              <div class="row">
                <div class="field"><label>宽度 <span>${s.widthPx}px</span></label><input type="range" min="20" max="320" step="2" data-sd="widthPx" data-id="${s.id}" value="${s.widthPx}"></div>
                <div class="field"><label>旋转 <span>${s.rotateDeg}°</span></label><input type="range" min="-180" max="180" step="1" data-sd="rotateDeg" data-id="${s.id}" value="${s.rotateDeg}"></div>
                <div class="field"><label>透明度 <span>${Math.round(s.opacity * 100)}%</span></label><input type="range" min="0.05" max="1" step="0.05" data-sd="opacity" data-id="${s.id}" value="${s.opacity}"></div>
              </div>
            </div>
          ` : ''}
        </div>
      `).join('')}
    </div>
  `;

  body.querySelector('#stk-mod-on')?.addEventListener('change', (e) => {
    p.modules.stickers = e.target.checked;
    renderPreview();
    saveAndSync();
  });

  body.querySelector('#stk-add-btn')?.addEventListener('click', () => {
    const stk = {
      id: `stk_${Math.random().toString(36).slice(2, 8)}`,
      name: `贴纸 ${list.length + 1}`,
      visible: true,
      layer: 'fg',
      sourceType: 'preset',
      presetId: 'sparkle',
      presetColor: '#f8d7e6',
      imageUrl: '',
      x: 18,
      y: 72,
      widthPx: 76,
      rotateDeg: 0,
      opacity: 0.9,
    };
    p.stickers.push(stk);
    selectedStickerId = stk.id;
    renderPreview();
    saveAndSync();
    renderEditor();
  });

  body.querySelectorAll('[data-stk-card]').forEach((c) => {
    c.addEventListener('click', (e) => {
      if (e.target.closest('button,input,select')) return;
      const id = c.getAttribute('data-stk-card');
      selectedStickerId = selectedStickerId === id ? null : id;
      renderEditor();
      renderPreview();
    });
  });

  body.querySelectorAll('[data-s-act]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const act = btn.getAttribute('data-s-act');
      const id = btn.getAttribute('data-id');
      if (act === 'eye') {
        const s = p.stickers.find((x) => x.id === id);
        if (s) s.visible = s.visible === false;
      } else if (act === 'del') {
        p.stickers = p.stickers.filter((x) => x.id !== id);
      }
      renderPreview();
      saveAndSync();
      renderEditor();
    });
  });

  body.querySelectorAll('[data-sd]').forEach((el) => {
    const ev = el.tagName === 'SELECT' ? 'change' : 'input';
    el.addEventListener(ev, () => {
      const id = el.getAttribute('data-id');
      const key = el.getAttribute('data-sd');
      const s = p.stickers.find((x) => x.id === id);
      if (!s) return;
      s[key] = el.type === 'range' ? Number(el.value) : el.value;
      const sp = el.previousElementSibling?.querySelector('span');
      if (sp) {
        sp.textContent = key === 'opacity' ? `${Math.round(s[key] * 100)}%`
          : key === 'x' || key === 'y' ? `${s[key]}%`
          : key === 'rotateDeg' ? `${s[key]}°` : `${s[key]}px`;
      }
      renderPreview();
      saveAndSync();
      if (key === 'sourceType') renderEditor();
    });
  });
}

function renderClickFxEditor(body) {
  const p = getActivePreset();
  const fx = p.clickFx;
  body.innerHTML = `
    <div class="card">
      <div class="card-title">
        <span>✨ 轻量化点击交互特效</span>
        <label class="switch"><input type="checkbox" id="fx-mod-on" ${p.modules.clickFx !== false && fx.enabled ? 'checked' : ''}><span>开启特效</span></label>
      </div>
      <div class="row">
        <div class="field">
          <label>特效样式</label>
          <select id="fx-preset">${CLICK_FX_PRESETS.map(c => `<option value="${c.id}" ${fx.preset === c.id ? 'selected' : ''}>${c.name}</option>`).join('')}</select>
        </div>
        <div class="field" style="max-width:70px;"><label>主色</label><input type="color" id="fx-color" value="${escHtml(fx.color || '#f7c8dc')}"></div>
      </div>
      <div class="row">
        <div class="field"><label>尺寸 <span>${fx.sizePx}px</span></label><input type="range" min="18" max="110" id="fx-size" value="${fx.sizePx}"></div>
        <div class="field"><label>时长 <span>${fx.durationMs}ms</span></label><input type="range" min="250" max="1500" step="20" id="fx-dur" value="${fx.durationMs}"></div>
      </div>
      ${fx.preset === 'emoji' ? `
        <div class="row">
          <div class="field" style="max-width:95px;"><label>Emoji</label><input type="text" id="fx-emoji" value="${escHtml(fx.emoji)}"></div>
          <div class="field"><label>或自定义迷你图片URL</label><input type="url" id="fx-img" placeholder="留空则用左边 Emoji" value="${escHtml(fx.imageUrl)}"></div>
        </div>
      ` : ''}
      ${fx.preset === 'custom' ? `
        <div class="field"><label>自定义图形 HTML</label><textarea rows="2" id="fx-chtml">${escHtml(fx.customHtml)}</textarea></div>
        <div class="field"><label>自定义 CSS 动画</label><textarea rows="4" id="fx-ccss">${escHtml(fx.customCss)}</textarea></div>
      ` : ''}
    </div>
  `;

  body.querySelector('#fx-mod-on')?.addEventListener('change', (e) => {
    p.modules.clickFx = e.target.checked;
    fx.enabled = e.target.checked;
    saveAndSync();
  });
  body.querySelector('#fx-preset')?.addEventListener('change', (e) => { fx.preset = e.target.value; saveAndSync(); renderEditor(); });
  body.querySelector('#fx-color')?.addEventListener('input', (e) => { fx.color = e.target.value; saveAndSync(); });
  body.querySelector('#fx-size')?.addEventListener('input', (e) => {
    fx.sizePx = Number(e.target.value);
    e.target.previousElementSibling.querySelector('span').textContent = `${fx.sizePx}px`;
    saveAndSync();
  });
  body.querySelector('#fx-dur')?.addEventListener('input', (e) => {
    fx.durationMs = Number(e.target.value);
    e.target.previousElementSibling.querySelector('span').textContent = `${fx.durationMs}ms`;
    saveAndSync();
  });
  body.querySelector('#fx-emoji')?.addEventListener('input', (e) => { fx.emoji = e.target.value; saveAndSync(); });
  body.querySelector('#fx-img')?.addEventListener('input', (e) => { fx.imageUrl = e.target.value; saveAndSync(); });
  body.querySelector('#fx-chtml')?.addEventListener('input', (e) => { fx.customHtml = e.target.value; saveAndSync(); });
  body.querySelector('#fx-ccss')?.addEventListener('input', (e) => { fx.customCss = e.target.value; saveAndSync(); });
}

function renderPresetsEditor(body) {
  const p = getActivePreset();
  body.innerHTML = `
    <div class="card">
      <div class="card-title"><span>🎨 美化方案存档槽</span></div>
      <div class="row">
        <div class="field">
          <label>当前方案</label>
          <select id="pr-select">${store.presets.map(item => `<option value="${item.id}" ${item.id === store.activePresetId ? 'selected' : ''}>${escHtml(item.name)}</option>`).join('')}</select>
        </div>
        <div class="field"><label>方案名称</label><input type="text" id="pr-name" value="${escHtml(p.name)}"></div>
      </div>
      <div class="row">
        <button class="btn btn-primary" id="pr-new">+ 新建空白方案</button>
        <button class="btn" id="pr-dup">📄 复制当前方案</button>
        <button class="btn btn-danger" id="pr-del">🗑 删除当前</button>
      </div>
    </div>

    <div class="card">
      <div class="card-title"><span>📦 三合一导出与导入</span></div>
      <button class="btn btn-primary" id="ex-native">📦 导出「酒馆原生主题 (.json)」（无插件朋友也能直接导入！）</button>
      <button class="btn" id="ex-proj">💾 导出「Aviana 视觉工坊工程 (.json)」（完整备份与二次编辑）</button>
      <button class="btn" id="ex-css">📋 复制「纯 CSS 片段」（给 CSS 修改工具叠着用）</button>
      <div style="border-top:1px dashed rgba(255,255,255,0.14);padding-top:8px;">
        <label class="btn" style="width:100%;">
          📥 导入工程预设 (.json)
          <input type="file" id="im-proj-file" accept=".json,application/json" style="display:none;">
        </label>
      </div>
    </div>
  `;

  body.querySelector('#pr-select')?.addEventListener('change', (e) => {
    store.activePresetId = e.target.value;
    renderPreview();
    saveAndSync({ immediate: true });
    renderEditor();
  });
  body.querySelector('#pr-name')?.addEventListener('input', (e) => {
    p.name = e.target.value;
    saveAndSync();
  });
  body.querySelector('#pr-new')?.addEventListener('click', () => {
    const np = createDefaultPreset(`新方案 ${store.presets.length + 1}`);
    store.presets.push(np);
    store.activePresetId = np.id;
    renderPreview();
    saveAndSync({ immediate: true });
    renderEditor();
  });
  body.querySelector('#pr-dup')?.addEventListener('click', () => {
    const copy = structuredClone(p);
    copy.id = `preset_${Math.random().toString(36).slice(2, 9)}`;
    copy.name = `${p.name} (副本)`;
    store.presets.push(copy);
    store.activePresetId = copy.id;
    renderPreview();
    saveAndSync({ immediate: true });
    renderEditor();
  });
  body.querySelector('#pr-del')?.addEventListener('click', () => {
    if (store.presets.length <= 1) return alert('至少要保留 1 个方案哦～');
    store.presets = store.presets.filter((x) => x.id !== p.id);
    store.activePresetId = store.presets[0].id;
    renderPreview();
    saveAndSync({ immediate: true });
    renderEditor();
  });

  const dl = (name, obj) => {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    const u = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = u;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(u), 1000);
  };

  body.querySelector('#ex-native')?.addEventListener('click', () => dl(`${p.name || 'Aviana主题'}_酒馆原生主题.json`, buildNativeThemeJson(p)));
  body.querySelector('#ex-proj')?.addEventListener('click', () => dl(`Aviana视觉工坊工程备份.json`, store));
  body.querySelector('#ex-css')?.addEventListener('click', async () => {
    const css = compilePresetToCSS(p, { forNativeExport: true });
    try {
      await navigator.clipboard.writeText(css);
      setStatus('已复制纯 CSS 片段 ✓');
    } catch (_) {
      prompt('请复制纯 CSS：', css);
    }
  });

  body.querySelector('#im-proj-file')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (parsed.custom_css && !parsed.presets) {
        alert('这是酒馆原生主题文件，请直接在酒馆「用户设置 → 导入主题」中使用哦～');
        return;
      }
      store = normalizeStore(parsed);
      renderPreview();
      saveAndSync({ immediate: true });
      renderEditor();
      setStatus('工程导入并同步成功 ✓');
    } catch (_) {
      alert('导入失败：JSON 格式不正确');
    }
  });
}

/* ---------------- 初始化与跨页监听 ---------------- */
function init() {
  loadData();

  if ('BroadcastChannel' in window) {
    channel = new BroadcastChannel(CHANNEL_NAME);
    channel.onmessage = (e) => {
      const msg = e.data || {};
      if (msg.type === 'SCANNED_BUTTONS' && Array.isArray(msg.buttons)) {
        scannedButtons = msg.buttons;
        renderPreview();
        if (currentTab === 'topbar') renderEditor();
        setStatus(`已同步 ${scannedButtons.length} 个真实顶栏按钮 ✓`);
      } else if (msg.type === 'STORE_UPDATE' && msg.store) {
        store = normalizeStore(msg.store);
        renderPreview();
        renderEditor();
        setStatus('已接收来自酒馆微调窗的更新 ✓');
      }
    };
    channel.postMessage({ type: 'REQUEST_SCAN' });
  }

  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.getAttribute('data-tab')));
  });

  document.getElementById('btn-sync-now')?.addEventListener('click', () => saveAndSync({ immediate: true }));
  document.getElementById('btn-toggle-sleep')?.addEventListener('click', () => {
    store.masterSleep = !store.masterSleep;
    renderPreview();
    saveAndSync({ immediate: true });
  });

  document.getElementById('ts-mock-topbar')?.addEventListener('click', () => switchTab('topbar'));
  document.getElementById('ts-mock-chat')?.addEventListener('click', (e) => {
    triggerMockClickFx(e.clientX, e.clientY);
  });

  setStatus(scannedButtons.length ? `已同步 ${scannedButtons.length} 个顶栏按钮` : '就绪（打开酒馆可同步真实按钮）');
  renderPreview();
  renderEditor();
}

init();