// 视觉工坊核心共享模块：数据模型、内置轻图形、CSS 编译器、原生主题导出器

export const MODULE_KEY = 'theme-studio';
export const CHANNEL_NAME = 'theme-studio-sync-v1';
export const LOCAL_STORE_KEY = 'theme_studio_store_v1';
export const SCANNED_BUTTONS_KEY = 'theme_studio_scanned_topbar_v1';

export const PRESET_PATTERNS = [
  { id: 'none', name: '无纹理' },
  { id: 'dots', name: '波点' },
  { id: 'grid', name: '细格纹' },
  { id: 'diagonal', name: '斜纹' },
  { id: 'paper', name: '宣纸微粒' },
  { id: 'lace', name: '蕾丝花边' },
];

export const PRESET_STICKERS = [
  { id: 'magnolia', name: '玉兰花枝' },
  { id: 'sparkle', name: '星芒闪烁' },
  { id: 'bow', name: '丝带蝴蝶结' },
  { id: 'stamp', name: '邮票边框' },
  { id: 'moon', name: '弯月星辰' },
  { id: 'flower', name: '小雏菊' },
];

export const CLICK_FX_PRESETS = [
  { id: 'ripple', name: '水波纹涟漪' },
  { id: 'petals', name: '花瓣星光四散' },
  { id: 'sparkles', name: '小光点炸开' },
  { id: 'emoji', name: '自定义 Emoji 冒出' },
  { id: 'custom', name: '自定义动画代码' },
];

function uid(prefix = 'id') {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export function escCssUrl(url) {
  if (!url || typeof url !== 'string') return '';
  return url.trim().replace(/[\r\n"\\]/g, (m) => (m === '"' ? '%22' : ''));
}

export function patternToDataUri(patternId, color = '#ffffff') {
  const c = encodeURIComponent(color || '#ffffff');
  switch (patternId) {
    case 'dots':
      return `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16'%3E%3Ccircle cx='4' cy='4' r='1.5' fill='${c}' fill-opacity='0.35'/%3E%3C/svg%3E")`;
    case 'grid':
      return `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='20' height='20'%3E%3Cpath d='M20 0H0v20' fill='none' stroke='${c}' stroke-opacity='0.22' stroke-width='1'/%3E%3C/svg%3E")`;
    case 'diagonal':
      return `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12'%3E%3Cpath d='M-2,10 l12,-12 M0,12 l12,-12 M10,14 l4,-4' stroke='${c}' stroke-opacity='0.22' stroke-width='1'/%3E%3C/svg%3E")`;
    case 'paper':
      return `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='60' height='60'%3E%3Ccircle cx='12' cy='18' r='0.9' fill='${c}' fill-opacity='0.22'/%3E%3Ccircle cx='44' cy='9' r='0.7' fill='${c}' fill-opacity='0.18'/%3E%3Ccircle cx='28' cy='47' r='1' fill='${c}' fill-opacity='0.16'/%3E%3Cpath d='M6 34 q10 -4 18 2' stroke='${c}' stroke-opacity='0.14' fill='none'/%3E%3C/svg%3E")`;
    case 'lace':
      return `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='32' height='24'%3E%3Cpath d='M0,0 Q16,22 32,0' fill='none' stroke='${c}' stroke-opacity='0.55' stroke-width='1.5'/%3E%3Ccircle cx='16' cy='15' r='2.5' fill='${c}' fill-opacity='0.45'/%3E%3Ccircle cx='0' cy='5' r='1.5' fill='${c}' fill-opacity='0.35'/%3E%3Ccircle cx='32' cy='5' r='1.5' fill='${c}' fill-opacity='0.35'/%3E%3C/svg%3E")`;
    default:
      return '';
  }
}

export function stickerToSvg(presetId, color = '#f6d5e3') {
  const c = color || '#f6d5e3';
  switch (presetId) {
    case 'magnolia':
      return `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg"><path d="M10 105 C36 82, 62 65, 108 26" stroke="${c}" stroke-width="3" fill="none" stroke-linecap="round" opacity="0.85"/><ellipse cx="64" cy="48" rx="14" ry="8" transform="rotate(-35 64 48)" fill="${c}" opacity="0.9"/><ellipse cx="78" cy="58" rx="13" ry="7" transform="rotate(15 78 58)" fill="${c}" opacity="0.75"/><ellipse cx="52" cy="60" rx="11" ry="6" transform="rotate(-70 52 60)" fill="${c}" opacity="0.8"/><circle cx="66" cy="56" r="4" fill="#fff6d6" opacity="0.95"/><ellipse cx="95" cy="26" rx="9" ry="5" transform="rotate(-25 95 26)" fill="${c}" opacity="0.85"/></svg>`;
    case 'sparkle':
      return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><path d="M50 6 L57 43 L94 50 L57 57 L50 94 L43 57 L6 50 L43 43 Z" fill="${c}" opacity="0.92"/><path d="M22 18 L25 26 L33 29 L25 32 L22 40 L19 32 L11 29 L19 26 Z" fill="${c}" opacity="0.65"/></svg>`;
    case 'bow':
      return `<svg viewBox="0 0 120 80" xmlns="http://www.w3.org/2000/svg"><path d="M60 36 C38 10, 12 16, 16 40 C20 58, 42 52, 60 38 Z" fill="${c}" opacity="0.88"/><path d="M60 36 C82 10, 108 16, 104 40 C100 58, 78 52, 60 38 Z" fill="${c}" opacity="0.88"/><path d="M56 40 L42 74 L54 66 Z" fill="${c}" opacity="0.72"/><path d="M64 40 L78 74 L66 66 Z" fill="${c}" opacity="0.72"/><circle cx="60" cy="38" r="7" fill="#fff" fill-opacity="0.85"/></svg>`;
    case 'stamp':
      return `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg"><rect x="10" y="10" width="100" height="100" rx="6" fill="none" stroke="${c}" stroke-width="4" stroke-dasharray="6 5" opacity="0.9"/><rect x="20" y="20" width="80" height="80" rx="3" fill="none" stroke="${c}" stroke-width="1.5" opacity="0.6"/></svg>`;
    case 'moon':
      return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><path d="M62 14 A34 34 0 1 0 86 68 A27 27 0 1 1 62 14 Z" fill="${c}" opacity="0.9"/><circle cx="74" cy="28" r="3" fill="${c}"/><circle cx="84" cy="44" r="2" fill="${c}" opacity="0.7"/></svg>`;
    case 'flower':
    default:
      return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><g fill="${c}" opacity="0.9"><circle cx="50" cy="24" r="14"/><circle cx="74" cy="42" r="14"/><circle cx="65" cy="70" r="14"/><circle cx="35" cy="70" r="14"/><circle cx="26" cy="42" r="14"/></g><circle cx="50" cy="50" r="11" fill="#fff2b2"/></svg>`;
  }
}

export function stickerToDataUri(presetId, color) {
  const svg = stickerToSvg(presetId, color);
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

export function createDefaultLayer(partial = {}) {
  return {
    id: uid('layer'),
    name: '新图层',
    visible: true,
    role: 'underlay', // 'underlay' | 'veil'
    type: 'color', // 'color' | 'gradient' | 'pattern' | 'image' | 'blur'
    color: 'rgba(28, 24, 38, 0.55)',
    gradient: 'linear-gradient(135deg, rgba(244,196,218,0.28), rgba(164,194,244,0.25))',
    patternId: 'dots',
    patternColor: '#ffffff',
    imageUrl: '',
    imageFit: 'cover',
    opacity: 1,
    blurPx: 12,
    borderWidth: 0,
    borderColor: 'rgba(255,255,255,0.28)',
    borderStyle: 'solid',
    maskFeatherPx: 0,
    ...partial,
  };
}

export function createDefaultPreset(name = '玉兰微光（默认）') {
  return {
    id: uid('preset'),
    name,
    updatedAt: Date.now(),
    modules: {
      topBar: true,
      stickers: true,
      clickFx: true,
    },
    topBar: {
      mode: 'floating', // 'docked' | 'floating'
      widthPercent: 94,
      topOffsetPx: 8,
      paddingX: 10,
      paddingY: 4,
      radiusPx: 18,
      gapPx: 4,
      iconSizePx: 18,
      hideNativeTopBg: true,
      collapse: {
        enabled: false,
        maxVisible: 3,
        triggerEmoji: '✿',
        triggerImageUrl: '',
      },
      veil: {
        enabled: false,
        iconOpacity: 0.18,
        peekOnTap: true,
        dotHint: false,
      },
      valance: {
        enabled: false,
        sourceType: 'preset', // 'preset' | 'url'
        presetId: 'lace',
        presetColor: '#f7dce8',
        imageUrl: '',
        heightPx: 26,
        opacity: 0.9,
        offsetTopPx: 0,
        repeatX: true,
        featherBottomPx: 10,
      },
      layers: [
        createDefaultLayer({
          name: '底层磨砂',
          role: 'underlay',
          type: 'blur',
          blurPx: 14,
          color: 'rgba(24, 22, 34, 0.58)',
          borderWidth: 1,
          borderColor: 'rgba(255, 255, 255, 0.22)',
        }),
        createDefaultLayer({
          name: '顶层淡纹',
          role: 'underlay',
          type: 'pattern',
          patternId: 'paper',
          patternColor: '#ffffff',
          opacity: 0.7,
        }),
      ],
      icons: {}, // key -> { label, order, visibleInCollapsed, hidden, customImageUrl, customEmoji }
    },
    stickers: [
      {
        id: uid('stk'),
        name: '右上角玉兰',
        visible: true,
        layer: 'fg', // 'fg' | 'bg'
        sourceType: 'preset',
        presetId: 'magnolia',
        presetColor: '#f8d7e6',
        imageUrl: '',
        x: 84,
        y: 8,
        widthPx: 92,
        rotateDeg: 0,
        opacity: 0.9,
      },
    ],
    clickFx: {
      enabled: true,
      preset: 'petals',
      color: '#f7c8dc',
      emoji: '🌸',
      imageUrl: '',
      durationMs: 620,
      sizePx: 42,
      customHtml: '<div class="ts-c-fx">✨</div>',
      customCss:
        '.ts-c-fx { font-size: 22px; animation: ts-c-rise 0.6s ease-out forwards; }\n@keyframes ts-c-rise { 0% { transform: translate(-50%,-50%) scale(0.5); opacity: 1; } 100% { transform: translate(-50%,-130%) scale(1.25); opacity: 0; } }',
    },
  };
}

export function createDefaultStore() {
  const first = createDefaultPreset('玉兰微光（默认）');
  return {
    version: 1,
    masterSleep: false,
    activePresetId: first.id,
    presets: [first],
  };
}

export function normalizeStore(raw) {
  const def = createDefaultStore();
  if (!raw || typeof raw !== 'object') return def;
  const presets = Array.isArray(raw.presets) && raw.presets.length
    ? raw.presets.map((p) => {
        const base = createDefaultPreset(p?.name || '未命名方案');
        return {
          ...base,
          ...p,
          modules: { ...base.modules, ...(p?.modules || {}) },
          topBar: {
            ...base.topBar,
            ...(p?.topBar || {}),
            collapse: { ...base.topBar.collapse, ...(p?.topBar?.collapse || {}) },
            veil: { ...base.topBar.veil, ...(p?.topBar?.veil || {}) },
            valance: { ...base.topBar.valance, ...(p?.topBar?.valance || {}) },
            layers: Array.isArray(p?.topBar?.layers) ? p.topBar.layers : base.topBar.layers,
            icons: p?.topBar?.icons && typeof p.topBar.icons === 'object' ? p.topBar.icons : {},
          },
          stickers: Array.isArray(p?.stickers) ? p.stickers : base.stickers,
          clickFx: { ...base.clickFx, ...(p?.clickFx || {}) },
        };
      })
    : def.presets;
  const activePresetId = presets.some((p) => p.id === raw.activePresetId)
    ? raw.activePresetId
    : presets[0].id;
  return {
    version: 1,
    masterSleep: Boolean(raw.masterSleep),
    activePresetId,
    presets,
  };
}

function compileLayerCssBlock(layer) {
  const rules = [`opacity: ${Number(layer.opacity ?? 1)};`];
  if (layer.type === 'color') {
    rules.push(`background-color: ${layer.color || 'transparent'};`);
  } else if (layer.type === 'gradient') {
    rules.push(`background-image: ${layer.gradient || 'none'};`);
  } else if (layer.type === 'pattern') {
    const uri = patternToDataUri(layer.patternId, layer.patternColor);
    if (uri) {
      rules.push(`background-image: ${uri};`);
      rules.push(`background-repeat: repeat;`);
    }
  } else if (layer.type === 'image') {
    const safe = escCssUrl(layer.imageUrl);
    if (safe) {
      rules.push(`background-image: url("${safe}");`);
      rules.push(`background-size: ${layer.imageFit === 'contain' ? 'contain' : 'cover'};`);
      rules.push(`background-position: center;`);
      rules.push(`background-repeat: no-repeat;`);
    }
  } else if (layer.type === 'blur') {
    const b = Number(layer.blurPx ?? 10);
    rules.push(`background-color: ${layer.color || 'rgba(20,20,30,0.45)'};`);
    rules.push(`backdrop-filter: blur(${b}px);`);
    rules.push(`-webkit-backdrop-filter: blur(${b}px);`);
  }

  if (Number(layer.borderWidth) > 0) {
    rules.push(
      `border: ${Number(layer.borderWidth)}px ${layer.borderStyle || 'solid'} ${layer.borderColor || 'rgba(255,255,255,0.25)'};`
    );
  }
  if (Number(layer.maskFeatherPx) > 0) {
    const f = Number(layer.maskFeatherPx);
    rules.push(
      `-webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - ${f}px), transparent 100%);`
    );
    rules.push(
      `mask-image: linear-gradient(to bottom, #000 calc(100% - ${f}px), transparent 100%);`
    );
  }
  return rules.join(' ');
}

/**
 * 将视觉方案编译为 CSS
 * @param {object} preset
 * @param {object} options { masterSleep, forNativeExport, previewScope }
 */
export function compilePresetToCSS(preset, options = {}) {
  if (!preset || options.masterSleep) return '/* 视觉工坊已休眠 */';
  const { forNativeExport = false, previewScope = '' } = options;
  const scope = previewScope ? `${previewScope} ` : '';
  const chunks = [`/* 视觉工坊自动生成: ${preset.name} */`];

  // 1. 顶栏样式
  if (preset.modules?.topBar !== false) {
    const tb = preset.topBar || {};
    const isFloat = tb.mode === 'floating';
    const holderSel = previewScope ? `${scope}.ts-mock-topbar` : '#top-settings-holder';

    if (!previewScope && tb.hideNativeTopBg) {
      chunks.push(`#top-bar { background: transparent !important; border-color: transparent !important; box-shadow: none !important; }`);
    }

    chunks.push(`
${holderSel} {
  position: ${isFloat ? (previewScope ? 'relative' : 'fixed') : 'relative'} !important;
  ${isFloat && !previewScope ? `top: ${Number(tb.topOffsetPx ?? 8)}px !important; left: 50% !important; transform: translateX(-50%) !important; z-index: 50 !important;` : ''}
  ${isFloat && previewScope ? `margin: ${Number(tb.topOffsetPx ?? 8)}px auto 0 !important;` : ''}
  width: ${isFloat ? `${Number(tb.widthPercent ?? 94)}%` : '100%'} !important;
  max-width: ${isFloat ? '860px' : 'none'} !important;
  padding: ${Number(tb.paddingY ?? 4)}px ${Number(tb.paddingX ?? 10)}px !important;
  border-radius: ${Number(tb.radiusPx ?? 18)}px !important;
  gap: ${Number(tb.gapPx ?? 4)}px !important;
  overflow: visible !important;
  background: transparent !important;
  box-sizing: border-box !important;
  display: flex !important;
  align-items: center !important;
  justify-content: space-around !important;
  flex-wrap: nowrap !important;
}
${holderSel} .drawer {
  position: relative !important;
  z-index: 5 !important;
}
${holderSel} .drawer-icon {
  font-size: ${Number(tb.iconSizePx ?? 18)}px !important;
  transition: opacity 0.2s ease, transform 0.15s ease !important;
}
`);

    // 图标隐藏 / 排序 / 换图
    const iconsMap = tb.icons || {};
    Object.entries(iconsMap).forEach(([key, cfg]) => {
      if (!cfg) return;
      const btnSel = previewScope
        ? `${holderSel} [data-ts-btn-key="${key}"]`
        : forNativeExport && cfg.selectorHint
          ? `${holderSel} ${cfg.selectorHint}`
          : `${holderSel} [data-ts-btn-key="${key}"]`;

      const itemRules = [];
      if (cfg.hidden) itemRules.push('display: none !important;');
      if (typeof cfg.order === 'number') itemRules.push(`order: ${cfg.order} !important;`);
      if (itemRules.length) {
        chunks.push(`${btnSel} { ${itemRules.join(' ')} }`);
      }

      if (cfg.customImageUrl) {
        const safe = escCssUrl(cfg.customImageUrl);
        chunks.push(`
${btnSel} .drawer-icon {
  color: transparent !important;
  font-size: 0 !important;
  width: ${Number(tb.iconSizePx ?? 18) + 6}px !important;
  height: ${Number(tb.iconSizePx ?? 18) + 6}px !important;
  background-image: url("${safe}") !important;
  background-size: contain !important;
  background-position: center !important;
  background-repeat: no-repeat !important;
  display: inline-block !important;
}
${btnSel} .drawer-icon::before { content: none !important; }
`);
      } else if (cfg.customEmoji) {
        const em = String(cfg.customEmoji).replace(/"/g, '\\"');
        chunks.push(`
${btnSel} .drawer-icon {
  font-size: 0 !important;
  color: transparent !important;
}
${btnSel} .drawer-icon::before {
  content: "${em}" !important;
  font-size: ${Number(tb.iconSizePx ?? 18)}px !important;
  color: initial !important;
}
`);
      }
    });

    // 折叠与帷幕遮罩
    if (tb.collapse?.enabled) {
      chunks.push(`
${holderSel}.ts-collapsed .drawer:not(.ts-keep-visible) {
  display: none !important;
}
`);
    }

    if (tb.veil?.enabled) {
      const iconOp = Number(tb.veil.iconOpacity ?? 0.18);
      chunks.push(`
${holderSel}.ts-veil-active .drawer-icon {
  opacity: ${iconOp} !important;
}
${tb.veil.peekOnTap ? `${holderSel}.ts-veil-active:active .drawer-icon, ${holderSel}.ts-veil-active.ts-veil-peeking .drawer-icon { opacity: 0.92 !important; }` : ''}
${tb.veil.dotHint ? `${holderSel}.ts-veil-active .drawer-toggle::after { content: ""; position: absolute; width: 4px; height: 4px; border-radius: 50%; background: rgba(255,255,255,0.45); bottom: 2px; left: 50%; transform: translateX(-50%); pointer-events: none; }` : ''}
`);
    }

    // 顶栏多层渲染（运行时写进挂载层，原生导出降级为 pseudo + 背景）
    const activeLayers = (tb.layers || []).filter((l) => l && l.visible !== false);
    if (forNativeExport) {
      const underlay = activeLayers.find((l) => l.role !== 'veil');
      const veil = activeLayers.find((l) => l.role === 'veil');
      if (underlay) {
        chunks.push(`${holderSel} { ${compileLayerCssBlock(underlay)} }`);
      }
      if (veil && tb.veil?.enabled) {
        chunks.push(`
${holderSel}::before {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  z-index: 15;
  ${compileLayerCssBlock(veil)}
}`);
      }
    } else {
      activeLayers.forEach((layer) => {
        chunks.push(`
${holderSel} [data-ts-layer-id="${layer.id}"] {
  ${compileLayerCssBlock(layer)}
}`);
      });
    }

    // 顶栏下摆悬垂幕帘
    if (tb.valance?.enabled) {
      const v = tb.valance;
      const vImg = v.sourceType === 'url'
        ? (escCssUrl(v.imageUrl) ? `url("${escCssUrl(v.imageUrl)}")` : '')
        : patternToDataUri(v.presetId || 'lace', v.presetColor || '#f7dce8');

      if (vImg) {
        const feather = Number(v.featherBottomPx ?? 0);
        const maskRule = feather > 0
          ? `-webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - ${feather}px), transparent 100%); mask-image: linear-gradient(to bottom, #000 calc(100% - ${feather}px), transparent 100%);`
          : '';
        const valSel = previewScope ? `${scope}.ts-mock-valance` : '#ts-topbar-valance';

        if (forNativeExport) {
          chunks.push(`
${holderSel}::after {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  top: calc(100% + ${Number(v.offsetTopPx ?? 0)}px);
  height: ${Number(v.heightPx ?? 26)}px;
  pointer-events: none;
  z-index: 45;
  background-image: ${vImg};
  background-repeat: ${v.repeatX ? 'repeat-x' : 'no-repeat'};
  background-position: top center;
  background-size: ${v.repeatX ? 'auto 100%' : '100% 100%'};
  opacity: ${Number(v.opacity ?? 0.9)};
  ${maskRule}
}`);
        } else {
          chunks.push(`
${valSel} {
  height: ${Number(v.heightPx ?? 26)}px;
  opacity: ${Number(v.opacity ?? 0.9)};
  background-image: ${vImg};
  background-repeat: ${v.repeatX ? 'repeat-x' : 'no-repeat'};
  background-size: ${v.repeatX ? 'auto 100%' : '100% 100%'};
  ${maskRule}
}`);
        }
      }
    }
  }

  // 2. 导出纯 CSS 时把静态贴纸编译进 body::after 多重背景
  if (forNativeExport && preset.modules?.stickers !== false) {
    const validStickers = (preset.stickers || []).filter((s) => s && s.visible !== false);
    const urls = [];
    const positions = [];
    const sizes = [];
    validStickers.forEach((s) => {
      const img = s.sourceType === 'url'
        ? (escCssUrl(s.imageUrl) ? `url("${escCssUrl(s.imageUrl)}")` : '')
        : stickerToDataUri(s.presetId, s.presetColor);
      if (img) {
        urls.push(img);
        positions.push(`${Number(s.x ?? 50)}% ${Number(s.y ?? 20)}%`);
        sizes.push(`${Number(s.widthPx ?? 80)}px auto`);
      }
    });
    if (urls.length) {
      chunks.push(`
body::after {
  content: "";
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 900;
  background-image: ${urls.join(', ')};
  background-position: ${positions.join(', ')};
  background-size: ${sizes.join(', ')};
  background-repeat: no-repeat;
}`);
    }
  }

  return chunks.join('\n');
}

/**
 * 打包导出成酒馆原生 UI Theme (.json)，无插件用户可直接导入
 */
export function buildNativeThemeJson(preset) {
  const css = compilePresetToCSS(preset, { forNativeExport: true });
  return {
    name: `${preset.name || '视觉工坊'} (原生导出)`,
    blur_strength: 10,
    main_text_color: 'rgba(235, 232, 240, 1)',
    italics_text_color: 'rgba(189, 184, 206, 1)',
    underline_text_color: 'rgba(244, 196, 218, 1)',
    quote_text_color: 'rgba(255, 233, 214, 1)',
    blur_tint_color: 'rgba(24, 22, 34, 0.72)',
    chat_tint_color: 'rgba(20, 18, 28, 0.55)',
    user_mes_blur_tint_color: 'rgba(42, 36, 56, 0.35)',
    bot_mes_blur_tint_color: 'rgba(24, 22, 34, 0.35)',
    shadow_color: 'rgba(0, 0, 0, 0.35)',
    shadow_width: 2,
    border_color: 'rgba(255, 255, 255, 0.16)',
    font_scale: 1,
    fast_ui_mode: true,
    waifuMode: false,
    avatar_style: 1,
    chat_display: 1,
    noShadows: false,
    chat_width: 50,
    custom_css: css,
  };
}
