import {
  MODULE_KEY,
  CHANNEL_NAME,
  LOCAL_STORE_KEY,
  SCANNED_BUTTONS_KEY,
  normalizeStore,
  compilePresetToCSS,
  buildNativeThemeJson,
  stickerToSvg,
  escCssUrl,
} from './shared/compiler.js';

const RUNTIME_STYLE_ID = 'ts-runtime-style';
const CUSTOM_FX_STYLE_ID = 'ts-custom-fx-style';
const FX_KEYFRAMES_ID = 'ts-fx-keyframes-style';

const STUDIO_URL = new URL('studio.html', import.meta.url).href;

const KNOWN_BTN_LABELS = {
  'leftNavDrawerIcon': 'AI 配置',
  'sys-settings-button': '系统设置',
  'advanced-formatting-button': '高级格式化',
  'WI-settings-button': '世界书',
  'user-settings-button': '用户设置',
  'backgrounds-button': '背景图',
  'extensions-settings-button': '扩展',
  'persona-management-button': 'User 人设',
  'rm_button_characters': '角色卡管理',
};

let store = null;
let scannedButtons = [];
let channel = null;
let topBarExpanded = false;
let activeFxCount = 0;
let tunerTarget = 'sticker:0';
let tunerMinimized = false;

function getST() {
  return window.SillyTavern?.getContext?.() || {};
}

function getActivePreset() {
  if (!store) return null;
  return store.presets.find((p) => p.id === store.activePresetId) || store.presets[0] || null;
}

function loadInitialStore() {
  const st = getST();
  const extData = st.extensionSettings?.[MODULE_KEY];
  let localData = null;
  try {
    const raw = localStorage.getItem(LOCAL_STORE_KEY);
    if (raw) localData = JSON.parse(raw);
  } catch (e) {
    console.warn('[Aviana的视觉工坊] 读取本地缓存失败:', e);
  }

  const extTime = Number(extData?.savedAt || 0);
  const localTime = Number(localData?.savedAt || 0);
  const chosen = localTime > extTime ? localData : (extData || localData);
  store = normalizeStore(chosen);
  store.savedAt = Math.max(extTime, localTime, Date.now());
  persistStore({ broadcast: false });
}

function persistStore({ broadcast = true } = {}) {
  if (!store) return;
  store.savedAt = Date.now();
  const st = getST();
  if (st.extensionSettings) {
    st.extensionSettings[MODULE_KEY] = structuredClone(store);
    st.saveSettingsDebounced?.();
  }
  try {
    localStorage.setItem(LOCAL_STORE_KEY, JSON.stringify(store));
  } catch (e) {
    console.warn('[Aviana的视觉工坊] 写入 localStorage 失败:', e);
  }
  if (broadcast && channel) {
    try {
      channel.postMessage({ type: 'STORE_UPDATE', store });
    } catch (_) {}
  }
}

function downloadJsonFile(filename, dataObj) {
  const blob = new Blob([JSON.stringify(dataObj, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function copyTextSafe(text) {
  try {
    await navigator.clipboard.writeText(text);
    window.toastr?.success?.('已复制到剪贴板！', 'Aviana的视觉工坊');
  } catch (_) {
    window.prompt('请长按全选复制以下内容：', text);
  }
}

/* ---------------- 顶栏按钮自动扫描 ---------------- */
function scanTopBarButtons({ broadcast = true } = {}) {
  const holder = document.getElementById('top-settings-holder');
  if (!holder) return [];

  const drawers = Array.from(holder.children).filter((el) => el.classList?.contains('drawer'));
  const usedKeys = new Set();
  const list = [];

  drawers.forEach((drawer, idx) => {
    const toggle = drawer.querySelector('.drawer-toggle');
    const icon = drawer.querySelector('.drawer-icon');
    const rawId =
      icon?.id ||
      toggle?.id ||
      drawer.id ||
      icon?.getAttribute('data-i18n') ||
      toggle?.getAttribute('title') ||
      icon?.getAttribute('title') ||
      '';

    const faMatch = icon?.className?.match(/fa-[a-z0-9-]+/gi)?.filter((c) => !['fa-solid', 'fa-regular', 'fa-brands', 'fa-fw', 'fa-lg', 'fa-xl'].includes(c)) || [];
    let key = (rawId || faMatch[0] || `btn_${idx}`).replace(/[^a-zA-Z0-9_-]/g, '_');
    if (usedKeys.has(key)) key = `${key}_${idx}`;
    usedKeys.add(key);

    drawer.setAttribute('data-ts-btn-key', key);

    let label =
      KNOWN_BTN_LABELS[icon?.id] ||
      KNOWN_BTN_LABELS[toggle?.id] ||
      KNOWN_BTN_LABELS[drawer.id] ||
      icon?.getAttribute('title') ||
      toggle?.getAttribute('title') ||
      drawer.getAttribute('title') ||
      '';

    if (!label) {
      const i18n = icon?.getAttribute('data-i18n') || toggle?.getAttribute('data-i18n');
      if (i18n) label = i18n;
      else if (faMatch[0]) label = `图标(${faMatch[0].replace('fa-', '')})`;
      else label = `按钮 #${idx + 1}`;
    }

    let selectorHint = '';
    if (icon?.id) selectorHint = `.drawer:has(#${icon.id})`;
    else if (toggle?.id) selectorHint = `.drawer:has(#${toggle.id})`;
    else if (drawer.id) selectorHint = `#${drawer.id}`;
    else selectorHint = `.drawer:nth-of-type(${idx + 1})`;

    list.push({
      key,
      label: String(label).slice(0, 24),
      iconClass: icon?.className || 'fa-solid fa-star',
      selectorHint,
      defaultOrder: idx,
    });
  });

  scannedButtons = list;
  try {
    localStorage.setItem(SCANNED_BUTTONS_KEY, JSON.stringify(list));
  } catch (_) {}

  if (broadcast && channel) {
    try {
      channel.postMessage({ type: 'SCANNED_BUTTONS', buttons: list });
    } catch (_) {}
  }
  return list;
}

/* ---------------- 顶栏辅助层与下摆幕帘 ---------------- */
function cleanupTopBarRuntime() {
  const holder = document.getElementById('top-settings-holder');
  if (holder) {
    holder.classList.remove('ts-collapsed', 'ts-expanded', 'ts-veil-active', 'ts-veil-peeking');
    holder.querySelectorAll('.drawer').forEach((d) => d.classList.remove('ts-keep-visible'));
    document.getElementById('ts-topbar-bg-layers')?.remove();
    document.getElementById('ts-topbar-veil-layers')?.remove();
    document.getElementById('ts-topbar-expand-btn')?.remove();
  }
  document.getElementById('ts-topbar-valance')?.remove();
}

function positionValance() {
  const valEl = document.getElementById('ts-topbar-valance');
  const holder = document.getElementById('top-settings-holder');
  const preset = getActivePreset();
  if (!valEl || !holder || !preset || store?.masterSleep || preset.modules?.topBar === false || !preset.topBar?.valance?.enabled) {
    if (valEl) valEl.style.display = 'none';
    return;
  }
  const rect = holder.getBoundingClientRect();
  const offset = Number(preset.topBar.valance.offsetTopPx ?? 0);
  valEl.style.display = 'block';
  valEl.style.top = `${Math.round(rect.bottom + offset)}px`;
  valEl.style.left = `${Math.round(rect.left)}px`;
  valEl.style.width = `${Math.round(rect.width)}px`;
}

function renderTopBarRuntime(preset) {
  const holder = document.getElementById('top-settings-holder');
  if (!holder) return;

  if (store.masterSleep || preset.modules?.topBar === false) {
    cleanupTopBarRuntime();
    return;
  }

  const tb = preset.topBar || {};
  const layers = (tb.layers || []).filter((l) => l && l.visible !== false);

  let bgWrap = document.getElementById('ts-topbar-bg-layers');
  if (!bgWrap) {
    bgWrap = document.createElement('div');
    bgWrap.id = 'ts-topbar-bg-layers';
    holder.prepend(bgWrap);
  }
  bgWrap.innerHTML = '';

  let veilWrap = document.getElementById('ts-topbar-veil-layers');
  if (!veilWrap) {
    veilWrap = document.createElement('div');
    veilWrap.id = 'ts-topbar-veil-layers';
    holder.appendChild(veilWrap);
  }
  veilWrap.innerHTML = '';

  layers.forEach((l) => {
    const div = document.createElement('div');
    div.className = 'ts-topbar-layer-item';
    div.setAttribute('data-ts-layer-id', l.id);
    if (l.role === 'veil') {
      if (tb.veil?.enabled) veilWrap.appendChild(div);
    } else {
      bgWrap.appendChild(div);
    }
  });

  if (tb.veil?.enabled) {
    holder.classList.add('ts-veil-active');
  } else {
    holder.classList.remove('ts-veil-active', 'ts-veil-peeking');
  }

  // 折叠展开模式
  const drawers = Array.from(holder.children).filter((el) => el.classList?.contains('drawer'));
  drawers.forEach((d) => d.classList.remove('ts-keep-visible'));

  let expandBtn = document.getElementById('ts-topbar-expand-btn');
  if (tb.collapse?.enabled) {
    const iconsCfg = tb.icons || {};
    const explicitVisible = drawers.filter((d) => {
      const k = d.getAttribute('data-ts-btn-key');
      return iconsCfg[k]?.visibleInCollapsed && !iconsCfg[k]?.hidden;
    });
    if (explicitVisible.length > 0) {
      explicitVisible.forEach((d) => d.classList.add('ts-keep-visible'));
    } else {
      const maxV = Math.max(1, Number(tb.collapse.maxVisible ?? 3));
      let count = 0;
      for (const d of drawers) {
        const k = d.getAttribute('data-ts-btn-key');
        if (iconsCfg[k]?.hidden) continue;
        d.classList.add('ts-keep-visible');
        count++;
        if (count >= maxV) break;
      }
    }

    if (!expandBtn) {
      expandBtn = document.createElement('button');
      expandBtn.id = 'ts-topbar-expand-btn';
      expandBtn.type = 'button';
      expandBtn.title = '展开/收起顶栏';
      expandBtn.style.order = '9999';
      expandBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        topBarExpanded = !topBarExpanded;
        syncCollapseStateClass();
        requestAnimationFrame(positionValance);
      });
      holder.appendChild(expandBtn);
    }

    const trigImg = escCssUrl(tb.collapse.triggerImageUrl);
    expandBtn.innerHTML = trigImg
      ? `<img src="${trigImg}" alt="展开" />`
      : `<span>${topBarExpanded ? '✕' : (tb.collapse.triggerEmoji || '✿')}</span>`;

    syncCollapseStateClass();
  } else {
    holder.classList.remove('ts-collapsed', 'ts-expanded');
    expandBtn?.remove();
  }

  // 悬垂幕帘
  let valEl = document.getElementById('ts-topbar-valance');
  if (tb.valance?.enabled) {
    if (!valEl) {
      valEl = document.createElement('div');
      valEl.id = 'ts-topbar-valance';
      document.body.appendChild(valEl);
    }
    requestAnimationFrame(positionValance);
  } else {
    valEl?.remove();
  }
}

function syncCollapseStateClass() {
  const holder = document.getElementById('top-settings-holder');
  if (!holder) return;
  holder.classList.toggle('ts-collapsed', !topBarExpanded);
  holder.classList.toggle('ts-expanded', topBarExpanded);
  const expandBtn = document.getElementById('ts-topbar-expand-btn');
  const preset = getActivePreset();
  if (expandBtn && preset && !preset.topBar?.collapse?.triggerImageUrl) {
    expandBtn.innerHTML = `<span>${topBarExpanded ? '✕' : (preset.topBar?.collapse?.triggerEmoji || '✿')}</span>`;
  }
}

/* ---------------- 全屏贴纸渲染 ---------------- */
function cleanupStickers() {
  document.getElementById('ts-sticker-bg-layer')?.remove();
  document.getElementById('ts-sticker-fg-layer')?.remove();
}

function renderStickers(preset) {
  if (store.masterSleep || preset.modules?.stickers === false) {
    cleanupStickers();
    return;
  }

  let bgLayer = document.getElementById('ts-sticker-bg-layer');
  if (!bgLayer) {
    bgLayer = document.createElement('div');
    bgLayer.id = 'ts-sticker-bg-layer';
    document.body.appendChild(bgLayer);
  }
  let fgLayer = document.getElementById('ts-sticker-fg-layer');
  if (!fgLayer) {
    fgLayer = document.createElement('div');
    fgLayer.id = 'ts-sticker-fg-layer';
    document.body.appendChild(fgLayer);
  }

  bgLayer.innerHTML = '';
  fgLayer.innerHTML = '';

  const list = (preset.stickers || []).filter((s) => s && s.visible !== false);
  list.forEach((stk) => {
    const item = document.createElement('div');
    item.className = 'ts-sticker-item';
    item.setAttribute('data-ts-sticker-id', stk.id);
    item.style.left = `${Number(stk.x ?? 50)}%`;
    item.style.top = `${Number(stk.y ?? 20)}%`;
    item.style.width = `${Number(stk.widthPx ?? 80)}px`;
    item.style.opacity = `${Number(stk.opacity ?? 0.9)}`;
    item.style.transform = `translate(-50%, -50%) rotate(${Number(stk.rotateDeg ?? 0)}deg)`;

    if (stk.sourceType === 'url') {
      const safe = escCssUrl(stk.imageUrl);
      if (!safe) return;
      const img = document.createElement('img');
      img.src = safe;
      img.alt = stk.name || '贴纸';
      item.appendChild(img);
    } else {
      item.innerHTML = stickerToSvg(stk.presetId || 'magnolia', stk.presetColor || '#f8d7e6');
    }

    if (stk.layer === 'bg') bgLayer.appendChild(item);
    else fgLayer.appendChild(item);
  });
}

/* ---------------- 轻量点击特效引擎 ---------------- */
function ensureFxKeyframes() {
  if (document.getElementById(FX_KEYFRAMES_ID)) return;
  const st = document.createElement('style');
  st.id = FX_KEYFRAMES_ID;
  st.textContent = `
@keyframes ts-fx-ripple {
  0% { transform: translate(-50%, -50%) scale(0.2); opacity: 0.9; }
  100% { transform: translate(-50%, -50%) scale(1.8); opacity: 0; }
}
@keyframes ts-fx-burst {
  0% { transform: translate(-50%, -50%) scale(0.5); opacity: 1; }
  100% { transform: translate(calc(-50% + var(--dx, 0px)), calc(-50% + var(--dy, -26px))) scale(1.1) rotate(var(--rot, 40deg)); opacity: 0; }
}
@keyframes ts-fx-emoji {
  0% { transform: translate(-50%, -50%) scale(0.55); opacity: 1; }
  100% { transform: translate(-50%, calc(-50% - 42px)) scale(1.25); opacity: 0; }
}
`;
  document.head.appendChild(st);
}

function initClickEffects() {
  ensureFxKeyframes();
  let fxLayer = document.getElementById('ts-fx-layer');
  if (!fxLayer) {
    fxLayer = document.createElement('div');
    fxLayer.id = 'ts-fx-layer';
    document.body.appendChild(fxLayer);
  }

  document.addEventListener(
    'pointerdown',
    (e) => {
      if (!store || store.masterSleep) return;
      const preset = getActivePreset();
      if (!preset || preset.modules?.clickFx === false || !preset.clickFx?.enabled) return;
      if (e.target.closest?.('#ts-micro-tuner')) return;
      if (activeFxCount >= 8) return;

      const fx = preset.clickFx;
      const dur = Math.max(200, Math.min(2000, Number(fx.durationMs ?? 600)));
      const size = Math.max(16, Math.min(120, Number(fx.sizePx ?? 40)));
      const color = fx.color || '#f7c8dc';

      const node = document.createElement('div');
      node.className = 'ts-fx-node';
      node.style.left = `${e.clientX}px`;
      node.style.top = `${e.clientY}px`;

      if (fx.preset === 'ripple') {
        const ring = document.createElement('div');
        ring.style.width = `${size}px`;
        ring.style.height = `${size}px`;
        ring.style.borderRadius = '50%';
        ring.style.border = `2px solid ${color}`;
        ring.style.boxShadow = `0 0 10px ${color}`;
        ring.style.animation = `ts-fx-ripple ${dur}ms ease-out forwards`;
        node.appendChild(ring);
      } else if (fx.preset === 'petals' || fx.preset === 'sparkles') {
        const count = fx.preset === 'petals' ? 5 : 6;
        for (let i = 0; i < count; i++) {
          const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
          const dist = size * (0.65 + Math.random() * 0.5);
          const p = document.createElement('span');
          p.textContent = fx.preset === 'petals' ? '❀' : '✦';
          p.style.position = 'absolute';
          p.style.color = color;
          p.style.fontSize = `${Math.max(12, Math.round(size * 0.36))}px`;
          p.style.setProperty('--dx', `${Math.round(Math.cos(angle) * dist)}px`);
          p.style.setProperty('--dy', `${Math.round(Math.sin(angle) * dist)}px`);
          p.style.setProperty('--rot', `${Math.round((Math.random() - 0.5) * 140)}deg`);
          p.style.animation = `ts-fx-burst ${dur}ms ease-out forwards`;
          node.appendChild(p);
        }
      } else if (fx.preset === 'emoji') {
        const el = document.createElement('div');
        el.style.animation = `ts-fx-emoji ${dur}ms ease-out forwards`;
        const safeUrl = escCssUrl(fx.imageUrl);
        if (safeUrl) {
          el.innerHTML = `<img src="${safeUrl}" style="width:${size * 0.7}px;height:${size * 0.7}px;object-fit:contain;display:block;" alt="" />`;
        } else {
          el.textContent = fx.emoji || '🌸';
          el.style.fontSize = `${Math.max(16, Math.round(size * 0.55))}px`;
        }
        node.appendChild(el);
      } else if (fx.preset === 'custom') {
        let customStyle = document.getElementById(CUSTOM_FX_STYLE_ID);
        if (!customStyle) {
          customStyle = document.createElement('style');
          customStyle.id = CUSTOM_FX_STYLE_ID;
          document.head.appendChild(customStyle);
        }
        if (customStyle.textContent !== (fx.customCss || '')) {
          customStyle.textContent = fx.customCss || '';
        }
        node.innerHTML = fx.customHtml || '<div class="ts-c-fx">✨</div>';
      }

      fxLayer.appendChild(node);
      activeFxCount++;
      setTimeout(() => {
        node.remove();
        activeFxCount = Math.max(0, activeFxCount - 1);
      }, dur + 80);
    },
    { passive: true }
  );
}

/* ---------------- 统一样式应用总入口 ---------------- */
function applyAll({ refreshPanel = true } = {}) {
  if (!store) return;
  const preset = getActivePreset();
  let styleEl = document.getElementById(RUNTIME_STYLE_ID);
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = RUNTIME_STYLE_ID;
    document.head.appendChild(styleEl);
  }

  if (store.masterSleep || !preset) {
    styleEl.textContent = '';
    cleanupTopBarRuntime();
    cleanupStickers();
  } else {
    styleEl.textContent = compilePresetToCSS(preset, { masterSleep: false, forNativeExport: false });
    renderTopBarRuntime(preset);
    renderStickers(preset);
  }

  if (refreshPanel) refreshExtensionPanelUI();
}

/* ---------------- 酒馆内悬浮精准微调窗 ---------------- */
function openMicroTuner() {
  if (document.getElementById('ts-micro-tuner')) return;
  const win = document.createElement('div');
  win.id = 'ts-micro-tuner';
  document.body.appendChild(win);
  renderMicroTuner();
}

function renderMicroTuner() {
  const win = document.getElementById('ts-micro-tuner');
  if (!win) return;
  const preset = getActivePreset();
  if (!preset) return;

  win.classList.toggle('ts-minimized', tunerMinimized);
  const stickers = preset.stickers || [];

  const targetOptions = [
    ...stickers.map((s, idx) => `<option value="sticker:${idx}" ${tunerTarget === `sticker:${idx}` ? 'selected' : ''}>贴纸 · ${s.name || idx + 1}</option>`),
    `<option value="valance" ${tunerTarget === 'valance' ? 'selected' : ''}>顶栏下摆悬垂幕帘</option>`,
    `<option value="veil" ${tunerTarget === 'veil' ? 'selected' : ''}>顶栏帷幕图标透明度</option>`,
    `<option value="topbar" ${tunerTarget === 'topbar' ? 'selected' : ''}>顶栏悬浮边距/圆角</option>`,
  ].join('');

  if (tunerMinimized) {
    win.innerHTML = `
      <div class="ts-tuner-header">
        <span>🎯 微调窗</span>
        <button class="ts-btn" style="min-height:26px;padding:2px 8px;" data-tuner-act="toggle-min">展开</button>
      </div>
    `;
    bindTunerEvents(win);
    return;
  }

  let controlsHtml = '';
  if (tunerTarget.startsWith('sticker:')) {
    const idx = Number(tunerTarget.split(':')[1]);
    const stk = stickers[idx];
    if (!stk) {
      controlsHtml = `<div class="ts-muted">当前预设暂无该贴纸，请先在 Studio 添加。</div>`;
    } else {
      controlsHtml = `
        <div class="ts-dpad">
          <span></span><button data-nudge="y:-1">▲</button><span></span>
          <button data-nudge="x:-1">◀</button><button data-tuner-act="toggle-stk-layer" title="切换前景/背景">${stk.layer === 'bg' ? '后景' : '前景'}</button><button data-nudge="x:1">▶</button>
          <span></span><button data-nudge="y:1">▼</button><span></span>
        </div>
        <div class="ts-slider-row">
          <div class="ts-slider-head"><span>宽度尺寸</span><span>${stk.widthPx}px</span></div>
          <input type="range" min="20" max="320" step="2" data-stk-field="widthPx" value="${stk.widthPx}">
        </div>
        <div class="ts-slider-row">
          <div class="ts-slider-head"><span>旋转角度</span><span>${stk.rotateDeg}°</span></div>
          <input type="range" min="-180" max="180" step="1" data-stk-field="rotateDeg" value="${stk.rotateDeg}">
        </div>
        <div class="ts-slider-row">
          <div class="ts-slider-head"><span>透明度</span><span>${Math.round((stk.opacity ?? 1) * 100)}%</span></div>
          <input type="range" min="0.05" max="1" step="0.05" data-stk-field="opacity" value="${stk.opacity}">
        </div>
      `;
    }
  } else if (tunerTarget === 'valance') {
    const v = preset.topBar.valance;
    controlsHtml = `
      <div class="ts-slider-row">
        <div class="ts-slider-head"><span>幕帘高度</span><span>${v.heightPx}px</span></div>
        <input type="range" min="8" max="140" step="1" data-val-field="heightPx" value="${v.heightPx}">
      </div>
      <div class="ts-slider-row">
        <div class="ts-slider-head"><span>上下微调偏移</span><span>${v.offsetTopPx}px</span></div>
        <input type="range" min="-30" max="40" step="1" data-val-field="offsetTopPx" value="${v.offsetTopPx}">
      </div>
      <div class="ts-slider-row">
        <div class="ts-slider-head"><span>底部羽化</span><span>${v.featherBottomPx}px</span></div>
        <input type="range" min="0" max="60" step="1" data-val-field="featherBottomPx" value="${v.featherBottomPx}">
      </div>
      <div class="ts-slider-row">
        <div class="ts-slider-head"><span>透明度</span><span>${Math.round((v.opacity ?? 0.9) * 100)}%</span></div>
        <input type="range" min="0.1" max="1" step="0.05" data-val-field="opacity" value="${v.opacity}">
      </div>
    `;
  } else if (tunerTarget === 'veil') {
    const veil = preset.topBar.veil;
    controlsHtml = `
      <label class="ts-switch-label">
        <input type="checkbox" data-veil-bool="enabled" ${veil.enabled ? 'checked' : ''}>
        <span>开启顶栏帷幕遮罩</span>
      </label>
      <div class="ts-slider-row">
        <div class="ts-slider-head"><span>遮罩下图标显隐度</span><span>${Math.round((veil.iconOpacity ?? 0.18) * 100)}%</span></div>
        <input type="range" min="0" max="1" step="0.02" data-veil-field="iconOpacity" value="${veil.iconOpacity}">
      </div>
    `;
  } else if (tunerTarget === 'topbar') {
    const tb = preset.topBar;
    controlsHtml = `
      <div class="ts-slider-row">
        <div class="ts-slider-head"><span>悬浮宽度</span><span>${tb.widthPercent}%</span></div>
        <input type="range" min="50" max="100" step="1" data-tb-field="widthPercent" value="${tb.widthPercent}">
      </div>
      <div class="ts-slider-row">
        <div class="ts-slider-head"><span>距顶部距离</span><span>${tb.topOffsetPx}px</span></div>
        <input type="range" min="0" max="40" step="1" data-tb-field="topOffsetPx" value="${tb.topOffsetPx}">
      </div>
      <div class="ts-slider-row">
        <div class="ts-slider-head"><span>圆角大小</span><span>${tb.radiusPx}px</span></div>
        <input type="range" min="0" max="36" step="1" data-tb-field="radiusPx" value="${tb.radiusPx}">
      </div>
    `;
  }

  win.innerHTML = `
    <div class="ts-tuner-header">
      <span>🎯 Aviana 微调窗</span>
      <div style="display:flex;gap:4px;">
        <button class="ts-btn" style="min-height:26px;padding:2px 8px;" data-tuner-act="toggle-min">收起</button>
        <button class="ts-btn" style="min-height:26px;padding:2px 8px;" data-tuner-act="close">✕</button>
      </div>
    </div>
    <div class="ts-tuner-body">
      <select class="ts-tuner-select" id="ts-tuner-target-select">${targetOptions}</select>
      ${controlsHtml}
      <div class="ts-row" style="margin-top:4px;">
        <button class="ts-btn ts-btn-primary" style="flex:1;" data-tuner-act="save-sync">💾 保存并同步</button>
      </div>
    </div>
  `;

  bindTunerEvents(win);
}

function bindTunerEvents(win) {
  const header = win.querySelector('.ts-tuner-header');
  if (header) {
    let dragging = false, sx = 0, sy = 0, origRight = 12, origBottom = 78;
    header.onpointerdown = (e) => {
      if (e.target.closest('button')) return;
      dragging = true;
      sx = e.clientX;
      sy = e.clientY;
      origRight = parseFloat(getComputedStyle(win).right) || 12;
      origBottom = parseFloat(getComputedStyle(win).bottom) || 78;
      header.setPointerCapture(e.pointerId);
    };
    header.onpointermove = (e) => {
      if (!dragging) return;
      const dx = e.clientX - sx;
      const dy = e.clientY - sy;
      win.style.right = `${Math.max(4, Math.min(window.innerWidth - 90, origRight - dx))}px`;
      win.style.bottom = `${Math.max(8, Math.min(window.innerHeight - 60, origBottom - dy))}px`;
    };
    header.onpointerup = () => { dragging = false; };
  }

  win.querySelector('#ts-tuner-target-select')?.addEventListener('change', (e) => {
    tunerTarget = e.target.value;
    renderMicroTuner();
  });

  win.querySelectorAll('[data-tuner-act]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.getAttribute('data-tuner-act');
      if (act === 'close') win.remove();
      else if (act === 'toggle-min') {
        tunerMinimized = !tunerMinimized;
        renderMicroTuner();
      } else if (act === 'save-sync') {
        persistStore({ broadcast: true });
        window.toastr?.success?.('微调已保存并同步到工坊！', 'Aviana的视觉工坊');
      } else if (act === 'toggle-stk-layer') {
        const idx = Number(tunerTarget.split(':')[1]);
        const stk = getActivePreset()?.stickers?.[idx];
        if (stk) {
          stk.layer = stk.layer === 'bg' ? 'fg' : 'bg';
          applyAll({ refreshPanel: false });
          renderMicroTuner();
        }
      }
    });
  });

  win.querySelectorAll('[data-nudge]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [axis, delta] = btn.getAttribute('data-nudge').split(':');
      const idx = Number(tunerTarget.split(':')[1]);
      const stk = getActivePreset()?.stickers?.[idx];
      if (!stk) return;
      stk[axis] = Math.max(-10, Math.min(110, Number(stk[axis] ?? 50) + Number(delta) * 1.5));
      applyAll({ refreshPanel: false });
    });
  });

  win.querySelectorAll('[data-stk-field]').forEach((input) => {
    input.addEventListener('input', () => {
      const field = input.getAttribute('data-stk-field');
      const idx = Number(tunerTarget.split(':')[1]);
      const stk = getActivePreset()?.stickers?.[idx];
      if (!stk) return;
      stk[field] = Number(input.value);
      const labelSpan = input.previousElementSibling?.querySelector('span:last-child');
      if (labelSpan) labelSpan.textContent = field === 'opacity' ? `${Math.round(stk[field] * 100)}%` : `${stk[field]}${field === 'rotateDeg' ? '°' : 'px'}`;
      applyAll({ refreshPanel: false });
    });
  });

  win.querySelectorAll('[data-val-field]').forEach((input) => {
    input.addEventListener('input', () => {
      const field = input.getAttribute('data-val-field');
      const v = getActivePreset()?.topBar?.valance;
      if (!v) return;
      v[field] = Number(input.value);
      const labelSpan = input.previousElementSibling?.querySelector('span:last-child');
      if (labelSpan) labelSpan.textContent = field === 'opacity' ? `${Math.round(v[field] * 100)}%` : `${v[field]}px`;
      applyAll({ refreshPanel: false });
    });
  });

  win.querySelectorAll('[data-veil-field]').forEach((input) => {
    input.addEventListener('input', () => {
      const field = input.getAttribute('data-veil-field');
      const veil = getActivePreset()?.topBar?.veil;
      if (!veil) return;
      veil[field] = Number(input.value);
      const labelSpan = input.previousElementSibling?.querySelector('span:last-child');
      if (labelSpan) labelSpan.textContent = `${Math.round(veil[field] * 100)}%`;
      applyAll({ refreshPanel: false });
    });
  });

  win.querySelectorAll('[data-veil-bool]').forEach((input) => {
    input.addEventListener('change', () => {
      const field = input.getAttribute('data-veil-bool');
      const veil = getActivePreset()?.topBar?.veil;
      if (!veil) return;
      veil[field] = input.checked;
      applyAll({ refreshPanel: false });
    });
  });

  win.querySelectorAll('[data-tb-field]').forEach((input) => {
    input.addEventListener('input', () => {
      const field = input.getAttribute('data-tb-field');
      const tb = getActivePreset()?.topBar;
      if (!tb) return;
      tb[field] = Number(input.value);
      const labelSpan = input.previousElementSibling?.querySelector('span:last-child');
      if (labelSpan) labelSpan.textContent = `${tb[field]}${field === 'widthPercent' ? '%' : 'px'}`;
      applyAll({ refreshPanel: false });
    });
  });
}

/* ---------------- 扩展抽屉 UI ---------------- */
function mountExtensionPanel() {
  const container = document.getElementById('extensions_settings2') || document.getElementById('extensions_settings');
  if (!container || document.getElementById('ts-ext-drawer')) return;

  const wrapper = document.createElement('div');
  wrapper.id = 'ts-ext-drawer';
  wrapper.className = 'inline-drawer';
  wrapper.innerHTML = `
    <div class="inline-drawer-toggle inline-drawer-header">
      <b>✨ Aviana的视觉工坊</b>
      <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
    </div>
    <div class="inline-drawer-content">
      <div class="ts-ext-card" id="ts-ext-card-body"></div>
    </div>
  `;
  container.appendChild(wrapper);
  refreshExtensionPanelUI();
}

function refreshExtensionPanelUI() {
  const body = document.getElementById('ts-ext-card-body');
  if (!body || !store) return;
  const preset = getActivePreset();

  const presetOptions = store.presets
    .map((p) => `<option value="${p.id}" ${p.id === store.activePresetId ? 'selected' : ''}>${p.name}</option>`)
    .join('');

  body.innerHTML = `
    <label class="ts-switch-label">
      <input type="checkbox" id="ts-master-sleep" ${store.masterSleep ? 'checked' : ''}>
      <span><b>🛑 紧急休眠（一键还原原生外观）</b></span>
    </label>

    <div class="ts-row">
      <select class="ts-ext-select" id="ts-preset-select" style="flex:1;">${presetOptions}</select>
    </div>

    <div class="ts-btn-grid">
      <button type="button" class="ts-btn ts-btn-primary" id="ts-open-studio-btn">🎨 打开视觉工坊</button>
      <button type="button" class="ts-btn" id="ts-open-tuner-btn">🎯 悬浮微调窗</button>
    </div>

    <div class="ts-divider"></div>
    <div class="ts-muted">模块独立开关（方便与美化管理工具叠用）：</div>
    <div class="ts-row">
      <label class="ts-switch-label"><input type="checkbox" data-mod-toggle="topBar" ${preset?.modules?.topBar !== false ? 'checked' : ''}><span>顶栏改造</span></label>
      <label class="ts-switch-label"><input type="checkbox" data-mod-toggle="stickers" ${preset?.modules?.stickers !== false ? 'checked' : ''}><span>自由贴纸</span></label>
      <label class="ts-switch-label"><input type="checkbox" data-mod-toggle="clickFx" ${preset?.modules?.clickFx !== false ? 'checked' : ''}><span>点击特效</span></label>
    </div>

    <div class="ts-divider"></div>
    <div class="ts-btn-grid">
      <button type="button" class="ts-btn" id="ts-rescan-btn">🔍 扫描顶栏按钮 (${scannedButtons.length})</button>
      <button type="button" class="ts-btn" id="ts-export-native-btn">📦 导出原生主题JSON</button>
      <button type="button" class="ts-btn" id="ts-export-proj-btn">💾 导出工坊工程JSON</button>
      <button type="button" class="ts-btn" id="ts-copy-css-btn">📋 复制纯CSS片段</button>
    </div>
    <div class="ts-muted">Studio 独立地址：<br><span style="word-break:break-all;opacity:0.9;">${STUDIO_URL}</span></div>
  `;

  body.querySelector('#ts-master-sleep')?.addEventListener('change', (e) => {
    store.masterSleep = e.target.checked;
    persistStore({ broadcast: true });
    applyAll({ refreshPanel: false });
  });

  body.querySelector('#ts-preset-select')?.addEventListener('change', (e) => {
    store.activePresetId = e.target.value;
    persistStore({ broadcast: true });
    applyAll({ refreshPanel: true });
  });

  body.querySelector('#ts-open-studio-btn')?.addEventListener('click', () => {
    scanTopBarButtons({ broadcast: true });
    window.open(STUDIO_URL, '_blank');
  });

  body.querySelector('#ts-open-tuner-btn')?.addEventListener('click', () => {
    openMicroTuner();
  });

  body.querySelectorAll('[data-mod-toggle]').forEach((chk) => {
    chk.addEventListener('change', () => {
      const mod = chk.getAttribute('data-mod-toggle');
      const p = getActivePreset();
      if (!p) return;
      p.modules[mod] = chk.checked;
      persistStore({ broadcast: true });
      applyAll({ refreshPanel: false });
    });
  });

  body.querySelector('#ts-rescan-btn')?.addEventListener('click', () => {
    scanTopBarButtons({ broadcast: true });
    refreshExtensionPanelUI();
    applyAll({ refreshPanel: false });
    window.toastr?.info?.(`已扫描到 ${scannedButtons.length} 个顶栏按钮`, 'Aviana的视觉工坊');
  });

  body.querySelector('#ts-export-native-btn')?.addEventListener('click', () => {
    const p = getActivePreset();
    if (!p) return;
    downloadJsonFile(`${p.name || 'Aviana主题'}_酒馆原生主题.json`, buildNativeThemeJson(p));
  });

  body.querySelector('#ts-export-proj-btn')?.addEventListener('click', () => {
    downloadJsonFile(`Aviana视觉工坊工程备份.json`, store);
  });

  body.querySelector('#ts-copy-css-btn')?.addEventListener('click', () => {
    const p = getActivePreset();
    if (!p) return;
    copyTextSafe(compilePresetToCSS(p, { forNativeExport: true }));
  });
}

/* ---------------- 双页同步与初始化 ---------------- */
function setupSyncChannel() {
  if ('BroadcastChannel' in window) {
    channel = new BroadcastChannel(CHANNEL_NAME);
    channel.onmessage = (event) => {
      const msg = event.data || {};
      if (msg.type === 'STORE_UPDATE' && msg.store) {
        store = normalizeStore(msg.store);
        store.savedAt = msg.store.savedAt || Date.now();
        const st = getST();
        if (st.extensionSettings) {
          st.extensionSettings[MODULE_KEY] = structuredClone(store);
          st.saveSettingsDebounced?.();
        }
        applyAll({ refreshPanel: true });
        renderMicroTuner();
      } else if (msg.type === 'REQUEST_SCAN') {
        scanTopBarButtons({ broadcast: true });
      }
    };
  }

  window.addEventListener('storage', (e) => {
    if (e.key === LOCAL_STORE_KEY && e.newValue) {
      try {
        const incoming = normalizeStore(JSON.parse(e.newValue));
        store = incoming;
        applyAll({ refreshPanel: true });
      } catch (_) {}
    }
  });
}

function observeTopBarChanges() {
  const holder = document.getElementById('top-settings-holder');
  if (!holder) return;
  let timer = null;
  const obs = new MutationObserver((mutations) => {
    const hasDrawerChange = mutations.some((m) =>
      [...m.addedNodes, ...m.removedNodes].some((n) => n.classList?.contains?.('drawer'))
    );
    if (!hasDrawerChange) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      scanTopBarButtons({ broadcast: true });
      applyAll({ refreshPanel: true });
    }, 250);
  });
  obs.observe(holder, { childList: true });
  window.addEventListener('resize', () => requestAnimationFrame(positionValance));
}

jQuery(async () => {
  loadInitialStore();
  setupSyncChannel();
  scanTopBarButtons({ broadcast: false });
  mountExtensionPanel();
  initClickEffects();
  applyAll({ refreshPanel: true });
  observeTopBarChanges();

  // 延迟再扫一次以捕获较慢加载的第三方扩展顶栏图标
  setTimeout(() => {
    scanTopBarButtons({ broadcast: true });
    applyAll({ refreshPanel: true });
  }, 1800);
});