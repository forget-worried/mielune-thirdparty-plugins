/**
 * melune-folia (镜面画廊) — v3.6.0
 *
 * Official melune-ext/v1 full visual stage package:
 * 1) 竖版封面视界 (歌单 | 专辑 | 歌手球面蜂窝 | 在播队列)
 * 2) 14 个独立横屏皮肤舞台: 每套皮肤都通过 registerLandscapeStage 注册为真正的舞台
 *    （沉浸工作台 / 封面矩阵 / 3D 封面墙 / 黑胶时钟四类引擎），不再只是设置里的预设参数。
 * v3.6.0: dynamic rewrite — presets promoted to 14 registered landscape stages with unique
 *        stage ids, host stage picker labels and options; selected skin persisted as the
 *        active stage (v8 storage), re-registration puts selected skin first for legacy
 *        hosts, and the look tab becomes a skin-stage selector instead of preset chips.
 * v3.5.5: default landscape entry stage always starts from Studio; shortLabel "皮肤" so
 *        host top-right mode-switch button becomes a Skin button; Look hero overlap fix.
 * v3.5.4: declare player.control permission and guard player hook with try/catch.
 * v3.5.3: mobile defaults to the landscape entry stage; persistence and clock auto-open.
 * v3.5.1: 14 visual styles inspired by Folia Major / YesPlayMusic / MusicFree,
 *       5-tab panel (外观 / 音频 / 歌词 / 系统 / 关于), full host option wiring.
 */

const PLUGIN_VERSION = '3.6.0';
const STORAGE_KEY = 'folia.prefs.v8';
const LEGACY_KEY_V7 = 'folia.prefs.v7';
const LEGACY_KEY_V6 = 'folia.prefs.v6';
const LEGACY_KEY_V5 = 'folia.prefs.v5';
const LEGACY_KEY_V4 = 'folia.prefs.v4';
const LEGACY_KEY_V3 = 'folia.prefs.v3';
const LEGACY_KEY_V2 = 'folia.prefs.v2';
const LEGACY_KEY_V1 = 'folia.prefs.v1';

const PANEL_TABS = [
  { id: 'look', label: '外观' },
  { id: 'audio', label: '音频' },
  { id: 'lyrics', label: '歌词' },
  { id: 'system', label: '系统' },
  { id: 'about', label: '关于' },
];

const SKIN_FIELDS = [
  'coverFlowStyle',
  'coverFlowScale',
  'coverFlowSpread',
  'showVinyl',
  'rimGlow',
  'highlightGlow',
  'contrast',
  'gravityParallax',
  'gravityStrength',
  'gravityScroll',
  'gravityScrollSensitivity',
  'mosaicDensity',
  'tileGap',
  'showTileCaptions',
  'clockStyle',
  'clockShowSeconds',
];

const SKIN_STAGES = [
  {
    id: 'coda-gallery',
    label: 'Coda 画廊',
    title: 'Coda 镜面画廊',
    source: '参考 Folia Major「Midnight / Daylight」双主题',
    desc: '日白夜黑随主题切换，宽幅镜面倒影与饱满主卡。',
    values: {
      coverFlowStyle: 'coda',
      coverFlowScale: 'large',
      coverFlowSpread: 'wide',
      showVinyl: true,
      rimGlow: true,
      highlightGlow: true,
      contrast: 'high',
      gravityParallax: true,
      gravityStrength: 'normal',
      gravityScroll: true,
      gravityScrollSensitivity: 'normal',
      mosaicDensity: 'auto',
      tileGap: 2,
      showTileCaptions: false,
      clockStyle: 'vinyl-desk',
      clockShowSeconds: false,
    },
  },
  {
    id: 'aurora-cinema',
    label: '极光影院',
    title: '极光影院',
    source: '参考 YesPlayMusic 沉浸播放页',
    desc: '暗底极光与黑胶唱片，强视差广角扇面影院感。',
    values: {
      coverFlowStyle: 'aurora',
      coverFlowScale: 'large',
      coverFlowSpread: 'wide',
      showVinyl: true,
      rimGlow: true,
      highlightGlow: true,
      contrast: 'high',
      gravityParallax: true,
      gravityStrength: 'vivid',
      gravityScroll: true,
      gravityScrollSensitivity: 'brisk',
      mosaicDensity: 'spacious',
      tileGap: 6,
      showTileCaptions: false,
      clockStyle: 'minimal',
      clockShowSeconds: false,
    },
  },
  {
    id: 'midnight-vinyl',
    label: '午夜黑胶',
    title: '午夜黑胶',
    source: '参考 YesPlayMusic 黑胶唱片页',
    desc: '标准卡片紧凑堆叠，暗夜低光只留唱片与时钟。',
    values: {
      coverFlowStyle: 'aurora',
      coverFlowScale: 'standard',
      coverFlowSpread: 'compact',
      showVinyl: true,
      rimGlow: false,
      highlightGlow: false,
      contrast: 'high',
      gravityParallax: true,
      gravityStrength: 'subtle',
      gravityScroll: true,
      gravityScrollSensitivity: 'gentle',
      mosaicDensity: 'compact',
      tileGap: 2,
      showTileCaptions: false,
      clockStyle: 'vinyl-desk',
      clockShowSeconds: true,
    },
  },
  {
    id: 'daylight-paper',
    label: '日光留白',
    title: '日光留白',
    source: '参考 Folia Major「Daylight Default」',
    desc: '柔和对比与宽留白，关闭动态倾斜更安静。',
    values: {
      coverFlowStyle: 'coda',
      coverFlowScale: 'standard',
      coverFlowSpread: 'wide',
      showVinyl: false,
      rimGlow: false,
      highlightGlow: false,
      contrast: 'soft',
      gravityParallax: true,
      gravityStrength: 'subtle',
      gravityScroll: false,
      gravityScrollSensitivity: 'gentle',
      mosaicDensity: 'spacious',
      tileGap: 6,
      showTileCaptions: true,
      clockStyle: 'standby',
      clockShowSeconds: false,
    },
  },
  {
    id: 'neon-pulse',
    label: '霓虹脉冲',
    title: '霓虹脉冲',
    source: '参考 MusicFree 沉浸暗底高光',
    desc: '紧凑主卡 + 无缝矩阵，高亮光环与敏捷倾斜。',
    values: {
      coverFlowStyle: 'aurora',
      coverFlowScale: 'compact',
      coverFlowSpread: 'wide',
      showVinyl: true,
      rimGlow: true,
      highlightGlow: true,
      contrast: 'high',
      gravityParallax: true,
      gravityStrength: 'vivid',
      gravityScroll: true,
      gravityScrollSensitivity: 'brisk',
      mosaicDensity: 'compact',
      tileGap: 0,
      showTileCaptions: false,
      clockStyle: 'minimal',
      clockShowSeconds: true,
    },
  },
  {
    id: 'studio-focus',
    label: '录音棚',
    title: '录音棚焦点',
    source: '参考 YesPlayMusic 专辑封面聚焦',
    desc: '紧凑堆叠与纯净无黑胶，留给封面与歌词。',
    values: {
      coverFlowStyle: 'coda',
      coverFlowScale: 'compact',
      coverFlowSpread: 'compact',
      showVinyl: false,
      rimGlow: true,
      highlightGlow: true,
      contrast: 'high',
      gravityParallax: true,
      gravityStrength: 'subtle',
      gravityScroll: false,
      gravityScrollSensitivity: 'gentle',
      mosaicDensity: 'spacious',
      tileGap: 6,
      showTileCaptions: false,
      clockStyle: 'standby',
      clockShowSeconds: false,
    },
  },
  {
    id: 'yesplay-amber',
    label: 'YesPlay 琥珀',
    title: 'YesPlay 琥珀',
    source: '参考 YesPlayMusic 暖色黑胶页',
    desc: '暖调紧凑堆叠，低光柔对比，留出黑胶与床头时钟。',
    values: {
      coverFlowStyle: 'coda',
      coverFlowScale: 'large',
      coverFlowSpread: 'compact',
      showVinyl: true,
      rimGlow: false,
      highlightGlow: false,
      contrast: 'soft',
      gravityParallax: true,
      gravityStrength: 'subtle',
      gravityScroll: true,
      gravityScrollSensitivity: 'gentle',
      mosaicDensity: 'spacious',
      tileGap: 2,
      showTileCaptions: true,
      clockStyle: 'standby',
      clockShowSeconds: false,
    },
  },
  {
    id: 'musicfree-tape',
    label: 'MusicFree 磁带',
    title: 'MusicFree 磁带',
    source: '参考 MusicFree 极简磁带皮肤',
    desc: '无缝暗底与无黑胶，柔和对比、简洁歌名底栏。',
    values: {
      coverFlowStyle: 'aurora',
      coverFlowScale: 'standard',
      coverFlowSpread: 'wide',
      showVinyl: false,
      rimGlow: true,
      highlightGlow: false,
      contrast: 'soft',
      gravityParallax: true,
      gravityStrength: 'normal',
      gravityScroll: true,
      gravityScrollSensitivity: 'normal',
      mosaicDensity: 'auto',
      tileGap: 0,
      showTileCaptions: true,
      clockStyle: 'minimal',
      clockShowSeconds: false,
    },
  },
  {
    id: 'folia-noir',
    label: 'Folia 夜幕',
    title: 'Folia 夜幕',
    source: '参考 Folia Major Noir 夜色主题',
    desc: '高对比大卡紧凑堆叠，强视差与无缝暗夜矩阵。',
    values: {
      coverFlowStyle: 'coda',
      coverFlowScale: 'large',
      coverFlowSpread: 'compact',
      showVinyl: true,
      rimGlow: true,
      highlightGlow: true,
      contrast: 'high',
      gravityParallax: true,
      gravityStrength: 'vivid',
      gravityScroll: true,
      gravityScrollSensitivity: 'brisk',
      mosaicDensity: 'compact',
      tileGap: 0,
      showTileCaptions: false,
      clockStyle: 'vinyl-desk',
      clockShowSeconds: true,
    },
  },
  {
    id: 'imax-silver',
    label: 'IMAX 银幕',
    title: 'IMAX 银幕',
    source: '参考 YesPlayMusic 宽银幕沉浸布局',
    desc: '极光宽幅大卡与宽松矩阵，银幕柔对比、关闭重力滚动。',
    values: {
      coverFlowStyle: 'aurora',
      coverFlowScale: 'large',
      coverFlowSpread: 'wide',
      showVinyl: true,
      rimGlow: true,
      highlightGlow: true,
      contrast: 'soft',
      gravityParallax: true,
      gravityStrength: 'vivid',
      gravityScroll: false,
      gravityScrollSensitivity: 'gentle',
      mosaicDensity: 'spacious',
      tileGap: 6,
      showTileCaptions: false,
      clockStyle: 'standby',
      clockShowSeconds: false,
    },
  },
  {
    id: 'ktv-stage',
    label: 'KTV 大字',
    title: 'KTV 大字',
    source: '参考 MusicFree KTV / 电台大字模式',
    desc: '紧凑主卡宽幅展翼，宽缝矩阵带歌名，适合投屏大字。',
    values: {
      coverFlowStyle: 'coda',
      coverFlowScale: 'compact',
      coverFlowSpread: 'wide',
      showVinyl: false,
      rimGlow: true,
      highlightGlow: true,
      contrast: 'high',
      gravityParallax: false,
      gravityStrength: 'normal',
      gravityScroll: false,
      gravityScrollSensitivity: 'normal',
      mosaicDensity: 'spacious',
      tileGap: 6,
      showTileCaptions: true,
      clockStyle: 'standby',
      clockShowSeconds: true,
    },
  },
  {
    id: 'jazz-bar',
    label: '爵士吧台',
    title: '爵士吧台',
    source: '参考 Folia Major 爵士暖光卡片',
    desc: '标准卡紧凑堆叠，无光环柔对比，歌名底栏伴黑胶时钟。',
    values: {
      coverFlowStyle: 'coda',
      coverFlowScale: 'standard',
      coverFlowSpread: 'compact',
      showVinyl: true,
      rimGlow: false,
      highlightGlow: false,
      contrast: 'soft',
      gravityParallax: true,
      gravityStrength: 'subtle',
      gravityScroll: true,
      gravityScrollSensitivity: 'gentle',
      mosaicDensity: 'compact',
      tileGap: 2,
      showTileCaptions: true,
      clockStyle: 'vinyl-desk',
      clockShowSeconds: false,
    },
  },
  {
    id: 'cyber-arcade',
    label: '赛博街机',
    title: '赛博街机',
    source: '参考 MusicFree 霓虹街机高光',
    desc: '小卡极致紧凑与无缝矩阵，高光翻转、极简秒钟时钟。',
    values: {
      coverFlowStyle: 'aurora',
      coverFlowScale: 'compact',
      coverFlowSpread: 'compact',
      showVinyl: true,
      rimGlow: true,
      highlightGlow: true,
      contrast: 'high',
      gravityParallax: true,
      gravityStrength: 'vivid',
      gravityScroll: true,
      gravityScrollSensitivity: 'brisk',
      mosaicDensity: 'compact',
      tileGap: 0,
      showTileCaptions: false,
      clockStyle: 'minimal',
      clockShowSeconds: true,
    },
  },
  {
    id: 'daylight-pocket',
    label: '日光口袋',
    title: '日光口袋',
    source: '参考 Folia Major Daylight 便携小卡',
    desc: '小卡宽幅无黑胶，柔对比与紧凑矩阵，轻盈省电。',
    values: {
      coverFlowStyle: 'coda',
      coverFlowScale: 'compact',
      coverFlowSpread: 'wide',
      showVinyl: false,
      rimGlow: false,
      highlightGlow: false,
      contrast: 'soft',
      gravityParallax: true,
      gravityStrength: 'normal',
      gravityScroll: true,
      gravityScrollSensitivity: 'gentle',
      mosaicDensity: 'compact',
      tileGap: 2,
      showTileCaptions: true,
      clockStyle: 'standby',
      clockShowSeconds: false,
    },
  },
];


// 每套皮肤是一个真正的横屏舞台：按主视觉选择四类宿主引擎之一。
// 14 个舞台全部注册，id 唯一；shortLabel 统一为「皮肤」，宿主右上角按钮据此显示皮肤入口。
const SKIN_ENGINE_BY_ID = {
  'coda-gallery': 'landscape-studio',
  'aurora-cinema': 'landscape-studio',
  'midnight-vinyl': 'folia-vinyl-clock',
  'daylight-paper': 'folia-canvas-mosaic',
  'neon-pulse': 'coverflow-3d',
  'studio-focus': 'landscape-studio',
  'yesplay-amber': 'folia-canvas-mosaic',
  'musicfree-tape': 'folia-canvas-mosaic',
  'folia-noir': 'coverflow-3d',
  'imax-silver': 'folia-canvas-mosaic',
  'ktv-stage': 'landscape-studio',
  'jazz-bar': 'folia-vinyl-clock',
  'cyber-arcade': 'coverflow-3d',
  'daylight-pocket': 'folia-canvas-mosaic',
};

const ENGINE_LABELS = {
  'landscape-studio': '沉浸工作台',
  'folia-canvas-mosaic': '封面矩阵',
  'coverflow-3d': '3D 封面墙',
  'folia-vinyl-clock': '黑胶时钟',
};

const ENGINE_LEGACY_MODE = {
  'landscape-studio': 'studio',
  'folia-canvas-mosaic': 'mosaic',
  'coverflow-3d': 'coverflow',
  'folia-vinyl-clock': 'clock',
};

function skinEngine(skin) {
  return SKIN_ENGINE_BY_ID[skin && skin.id] || 'landscape-studio';
}

function skinStageId(skinOrId) {
  const id = typeof skinOrId === 'string' ? skinOrId : skinOrId && skinOrId.id;
  return `skin-${id}`;
}

function skinIdFromStage(stageId) {
  const raw = String(stageId || '');
  return raw.startsWith('skin-') ? raw.slice(5) : raw;
}

function engineLabel(engine) {
  return ENGINE_LABELS[engine] || '沉浸工作台';
}

const DEFAULT_PREFS = {
  activeUiTab: 'landscape', // 'portrait' | 'landscape' (setup falls back to portrait when host lacks stage API)
  defaultStage: 'skin-coda-gallery', // 默认横屏入口：Coda 画廊皮肤舞台
  activePanelTab: 'look', // look | audio | lyrics | system | about
  selectedSkin: 'coda-gallery', // 当前皮肤舞台 id（14 套之一）
  portraitDefaultTab: 'albums',
  portraitGap: 8,
  portraitShowCaptions: false,
  honeycombScale: 'standard',
  enableStudio: true,
  enableMosaic: true,
  enableCoverFlow: true,
  enableClock: true,
  tileGap: 2,
  showTileCaptions: false,
  rimGlow: true,
  autoRecenter: true,
  contrast: 'high',
  highlightGlow: true,
  showVinyl: true,
  mosaicDensity: 'auto', // auto | compact | spacious
  coverFlowScale: 'large', // compact | standard | large
  coverFlowSpread: 'wide', // wide | compact
  coverFlowStyle: 'coda', // coda | aurora
  clockStyle: 'vinyl-desk', // vinyl-desk | standby | minimal
  clockShowSeconds: false,
  gravityParallax: true,
  gravityStrength: 'normal', // subtle | normal | vivid
  gravityScroll: true,
  gravityScrollSensitivity: 'normal', // gentle | normal | brisk
};

function sanitizePrefs(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const gapNum = Number(src.tileGap);
  const tileGap = gapNum === 0 || gapNum === 2 || gapNum === 6 ? gapNum : 2;
  const pGapNum = Number(src.portraitGap);
  const portraitGap = pGapNum === 0 || pGapNum === 8 || pGapNum === 12 ? pGapNum : 8;
  const activeUiTab = src.activeUiTab === 'landscape' ? 'landscape' : 'portrait';
  const activePanelTab = PANEL_TABS.some((t) => t.id === src.activePanelTab) ? src.activePanelTab : 'look';
  const portraitDefaultTab =
    src.portraitDefaultTab === 'playlists' || src.portraitDefaultTab === 'artists' || src.portraitDefaultTab === 'queue'
      ? src.portraitDefaultTab
      : 'albums';
  const mosaicDensity = src.mosaicDensity === 'compact' || src.mosaicDensity === 'spacious' ? src.mosaicDensity : 'auto';
  const clockStyle = src.clockStyle === 'standby' || src.clockStyle === 'minimal' ? src.clockStyle : 'vinyl-desk';
  const coverFlowStyle = src.coverFlowStyle === 'aurora' ? 'aurora' : 'coda';
  const coverFlowScale =
    src.coverFlowScale === 'compact' || src.coverFlowScale === 'standard' ? src.coverFlowScale : 'large';
  // Host CoverFlowStage only treats 'compact' as compact spread; migrate legacy 'balanced' to 'compact'.
  const coverFlowSpread = src.coverFlowSpread === 'compact' || src.coverFlowSpread === 'balanced' ? 'compact' : 'wide';
  const honeycombScale =
    src.honeycombScale === 'compact' || src.honeycombScale === 'large' ? src.honeycombScale : 'standard';
  const gravityScrollSensitivity =
    src.gravityScrollSensitivity === 'gentle' || src.gravityScrollSensitivity === 'brisk'
      ? src.gravityScrollSensitivity
      : 'normal';

  const next = {
    activeUiTab,
    activePanelTab,
    portraitDefaultTab,
    portraitGap,
    portraitShowCaptions: Boolean(src.portraitShowCaptions),
    honeycombScale,
    enableStudio: src.enableStudio !== false,
    enableMosaic: src.enableMosaic !== false,
    enableCoverFlow: src.enableCoverFlow !== false,
    enableClock: src.enableClock !== false,
    tileGap,
    showTileCaptions: Boolean(src.showTileCaptions),
    rimGlow: src.rimGlow !== false,
    autoRecenter: src.autoRecenter !== false,
    contrast: src.contrast === 'soft' ? 'soft' : 'high',
    highlightGlow: src.highlightGlow !== false,
    showVinyl: src.showVinyl !== false,
    mosaicDensity,
    coverFlowScale,
    coverFlowSpread,
    coverFlowStyle,
    clockStyle,
    clockShowSeconds: Boolean(src.clockShowSeconds),
    gravityParallax: src.gravityParallax !== false,
    gravityStrength: src.gravityStrength === 'subtle' || src.gravityStrength === 'vivid' ? src.gravityStrength : 'normal',
    gravityScroll: src.gravityScroll !== false,
    gravityScrollSensitivity,
  };
  let selectedSkin = String(src.selectedSkin || src.selectedPreset || '');
  if (!SKIN_STAGES.some((p) => p.id === selectedSkin)) {
    const exact = SKIN_STAGES.find((p) => SKIN_FIELDS.every((k) => next[k] === p.values[k]));
    selectedSkin = exact ? exact.id : 'coda-gallery';
  }
  return { ...next, selectedSkin, defaultStage: skinStageId(selectedSkin) };
}

function stageLabel(stage) {
  if (stage === 'mosaic') return '封面矩阵';
  if (stage === 'coverflow') return '3D 封面';
  if (stage === 'clock') return '黑胶时钟';
  return '沉浸台';
}

function getSkin(id) {
  const key = skinIdFromStage(id);
  return SKIN_STAGES.find((p) => p.id === key) || SKIN_STAGES[0];
}

function matchSkinId(prefs) {
  for (const skin of SKIN_STAGES) {
    if (SKIN_FIELDS.every((k) => prefs[k] === skin.values[k])) return skin.id;
  }
  return 'custom';
}

function resolveSkinState(prefs) {
  const exact = matchSkinId(prefs);
  const stored = SKIN_STAGES.some((p) => p.id === prefs.selectedSkin) ? prefs.selectedSkin : 'coda-gallery';
  return { id: stored, customized: exact !== stored };
}

function buildStageOptions(skin, prefs, isSelected) {
  const v = isSelected ? prefs : skin.values;
  return {
    gap: v.tileGap,
    showTileCaptions: Boolean(v.showTileCaptions),
    rimGlow: Boolean(v.rimGlow),
    autoRecenter: Boolean(v.autoRecenter),
    contrast: v.contrast === 'soft' ? 'soft' : 'high',
    highlightGlow: Boolean(v.highlightGlow),
    showVinyl: Boolean(v.showVinyl),
    mosaicDensity: v.mosaicDensity,
    coverFlowScale: v.coverFlowScale,
    coverFlowSpread: v.coverFlowSpread,
    coverFlowStyle: v.coverFlowStyle,
    gravityParallax: Boolean(v.gravityParallax),
    gravityStrength: v.gravityStrength,
    gravityScroll: Boolean(v.gravityScroll),
    gravityScrollSensitivity: v.gravityScrollSensitivity,
    clockStyle: v.clockStyle,
    clockShowSeconds: Boolean(v.clockShowSeconds),
    portraitGap: prefs.portraitGap,
    portraitShowCaptions: Boolean(prefs.portraitShowCaptions),
    portraitDefaultTab: prefs.portraitDefaultTab,
    honeycombScale: prefs.honeycombScale,
  };
}

function skinCategoryEnabled(prefs, engine) {
  if (engine === 'landscape-studio') return prefs.enableStudio;
  if (engine === 'folia-canvas-mosaic') return prefs.enableMosaic;
  if (engine === 'coverflow-3d') return prefs.enableCoverFlow;
  if (engine === 'folia-vinyl-clock') return prefs.enableClock;
  return false;
}

function orderedSkins(prefs) {
  const selected = getSkin(prefs.selectedSkin);
  return [selected, ...SKIN_STAGES.filter((s) => s.id !== selected.id)];
}

function enabledSkinStages(prefs) {
  return orderedSkins(prefs).filter((skin) => skinCategoryEnabled(prefs, skinEngine(skin)));
}

function chip(id, label, active, action, payload) {
  return { id, label, active: Boolean(active), action, payload };
}

module.exports = defineMelunePlugin({
  async setup(ctx) {
    const isDesktop = Boolean(ctx.env && ctx.env.isDesktop);
    const platformLabel = isDesktop ? '电脑端' : '手机端';
    const hasLandscapeStage = typeof ctx.registerLandscapeStage === 'function';
    const savedV8 = await ctx.storage.get(STORAGE_KEY, null);
    const legacyV7 = savedV8 || (await ctx.storage.get(LEGACY_KEY_V7, null));
    const legacyV6 = legacyV7 || (await ctx.storage.get(LEGACY_KEY_V6, null));
    const legacyV5 = legacyV6 || (await ctx.storage.get(LEGACY_KEY_V5, null));
    const legacyV4 = legacyV5 || (await ctx.storage.get(LEGACY_KEY_V4, null));
    const legacyV3 = legacyV4 || (await ctx.storage.get(LEGACY_KEY_V3, null));
    const legacyV2 = legacyV3 || (await ctx.storage.get(LEGACY_KEY_V2, null));
    const legacyV1 = legacyV2 || (await ctx.storage.get(LEGACY_KEY_V1, null));
    const initialDefault = {
      ...DEFAULT_PREFS,
      activeUiTab: hasLandscapeStage ? 'landscape' : 'portrait',
      defaultStage: 'skin-coda-gallery',
    };
    let prefs = sanitizePrefs(legacyV1 || initialDefault);
    // v8 migration: 14 presets are promoted to real landscape stages. Old v7/v6/v5...
    // selectedPreset values map to stage ids; defaultStage is derived from the selected skin.
    if (!savedV8) {
      prefs = {
        ...prefs,
        activeUiTab: hasLandscapeStage ? 'landscape' : 'portrait',
      };
    }
    if (!hasLandscapeStage) {
      prefs = { ...prefs, activeUiTab: 'portrait' };
    }
    // If a picker-capable host already stored one of our skin stage ids as default stage,
    // adopt it as the selected skin on launch so picker choice survives restarts.
    if (hasLandscapeStage && typeof ctx.ui.getLandscapeStage === 'function') {
      try {
        const hostStage = String(ctx.ui.getLandscapeStage() || '');
        if (hostStage.startsWith('skin-')) {
          const hostSkin = SKIN_STAGES.find((s) => skinStageId(s) === hostStage);
          if (hostSkin) prefs = sanitizePrefs({ ...prefs, ...hostSkin.values, selectedSkin: hostSkin.id });
        }
      } catch {}
    }
    if (!savedV8) {
      await ctx.storage.set(STORAGE_KEY, prefs);
    }
    let pendingClockOpen = false;
    function hasCurrentTrack() {
      try {
        return Boolean(ctx.player && typeof ctx.player.getCurrentTrack === 'function' && ctx.player.getCurrentTrack());
      } catch {
        return false;
      }
    }
    function previewLegacyStage(engine) {
      if (!hasLandscapeStage || typeof ctx.ui.previewLandscapeStage !== 'function') return false;
      try {
        ctx.ui.previewLandscapeStage(ENGINE_LEGACY_MODE[engine] || 'studio');
        return true;
      } catch {
        return false;
      }
    }
    function openClockNow() {
      return previewLegacyStage('folia-vinyl-clock');
    }
    function hostStageSnapshot() {
      try {
        return ctx.ui.getLandscapeStage ? ctx.ui.getLandscapeStage() : null;
      } catch {
        return null;
      }
    }
    function syncHostDefaultStage() {
      if (!hasLandscapeStage || typeof ctx.ui.setLandscapeStage !== 'function') return false;
      const skin = getSkin(prefs.selectedSkin);
      const stageId = skinStageId(skin);
      const engine = skinEngine(skin);
      try {
        ctx.ui.setLandscapeStage(stageId);
      } catch {}
      if (hostStageSnapshot() === stageId) return true;
      // Legacy host setLandscapeStage only accepts studio / mosaic / coverflow.
      if (ENGINE_LEGACY_MODE[engine] !== 'clock') {
        try {
          ctx.ui.setLandscapeStage(ENGINE_LEGACY_MODE[engine]);
        } catch {}
      }
      return false;
    }

    function registerCapabilities() {
      if (typeof ctx.registerLandscapeStage !== 'function') return;
      if (typeof ctx.clearLandscapeStages === 'function') {
        ctx.clearLandscapeStages();
      }
      // Register selected skin first, then other skins in preset order. This keeps every
      // skin as a real stage entry for picker-capable hosts, while legacy 4-engine hosts
      // resolve the selected skin first for its engine (find() picks first matching engine).
      for (const skin of orderedSkins(prefs)) {
        const engine = skinEngine(skin);
        if (!skinCategoryEnabled(prefs, engine)) continue;
        const isSelected = skin.id === prefs.selectedSkin;
        ctx.registerLandscapeStage({
          id: skinStageId(skin),
          label: skin.label,
          shortLabel: '皮肤',
          engine,
          opaque: engine === 'folia-canvas-mosaic' || engine === 'folia-vinyl-clock',
          supportsPortraitWall: engine !== 'folia-vinyl-clock',
          options: buildStageOptions(skin, prefs, isSelected),
        });
      }
    }

    async function savePrefs(nextPatch) {
      prefs = sanitizePrefs({ ...prefs, ...nextPatch });
      await ctx.storage.set(STORAGE_KEY, prefs);
      registerCapabilities();
      syncHostDefaultStage();
      ctx.ui.refreshPanel();
    }

    async function activateSkinStage(skin, preview) {
      await savePrefs({ ...skin.values, selectedSkin: skin.id });
      if (!hasLandscapeStage) return 'saved';
      const engine = skinEngine(skin);
      if (engine === 'folia-vinyl-clock' && !hasCurrentTrack()) {
        pendingClockOpen = true;
        return 'pending-clock';
      }
      if (preview && hasCurrentTrack()) {
        previewLegacyStage(engine);
        pendingClockOpen = false;
        return 'preview';
      }
      return 'saved';
    }

    registerCapabilities();
    syncHostDefaultStage();
    try {
      if (ctx.player && typeof ctx.player.onTrackChange === 'function') {
        ctx.player.onTrackChange((track) => {
          if (!track || !pendingClockOpen || !hasLandscapeStage) return;
          pendingClockOpen = false;
          openClockNow();
        });
      }
    } catch (err) {
      // Host sandbox throws when player.control is not granted (e.g. old host or revoked permission).
      // Never let optional clock auto-open hook abort the whole plugin setup.
      try {
        ctx.log('warn', `player.control 不可用，已跳过开播自动进入黑胶时钟：${err && err.message ? err.message : err}`);
      } catch {}
    }
    ctx.log(
      'info',
      `镜面画廊 v${PLUGIN_VERSION} 已就绪 (tab=${prefs.activePanelTab}, skin=${prefs.selectedSkin}, stage=${prefs.activeUiTab}, defaultStage=${prefs.defaultStage}, platform=${isDesktop ? 'desktop' : 'mobile'})`,
    );

    function renderLookTab(curSkinId, enabledSkinCount, skinCustomized) {
      const curSkin = getSkin(curSkinId);
      const curEngine = skinEngine(curSkin);
      const countByEngine = (engine) => SKIN_STAGES.filter((p) => skinEngine(p) === engine).length;
      const blocks = [
        {
          // Clean hero: no badge / action buttons inside, avoiding narrow-screen text overlap.
          type: 'hero-banner',
          title: `镜面画廊 v${PLUGIN_VERSION}`,
          subtitle: `${SKIN_STAGES.length} 个独立皮肤舞台 · 当前：${curSkin.label} · ${platformLabel}`,
          tone: 'emerald',
          stats: [
            { label: '当前皮肤舞台', value: curSkin.label },
            { label: '启用舞台数', value: `${enabledSkinCount}/${SKIN_STAGES.length}` },
          ],
        },
        {
          type: 'button-row',
          buttons: [
            {
              id: 'quick-current-skin',
              label: '进入当前皮肤',
              action: 'previewSelectedSkin',
              variant: 'primary',
              disabled: !skinCategoryEnabled(prefs, curEngine) || !hasLandscapeStage,
            },
            {
              id: 'quick-mosaic',
              label: '矩阵引擎',
              action: 'previewLandscapeMosaic',
              variant: 'secondary',
              disabled: !prefs.enableMosaic || !hasLandscapeStage,
            },
            {
              id: 'quick-coverflow',
              label: '3D 引擎',
              action: 'previewLandscapeCoverFlow',
              variant: 'secondary',
              disabled: !prefs.enableCoverFlow || !hasLandscapeStage,
            },
          ],
        },
        {
          type: 'notice',
          tone: 'info',
          title: `横屏皮肤舞台：${SKIN_STAGES.length} 个独立舞台`,
          text: '进入横屏后点右上角「皮肤」按钮即可打开皮肤舞台选择界面；14 套皮肤已作为独立舞台注册（沉浸 / 矩阵 / 3D / 时钟四类引擎），点选任意皮肤会直接切换到对应舞台并永久记住。',
        },
        {
          type: 'filter-chips',
          title: '皮肤舞台（点击直接切换舞台并永久记住）',
          items: SKIN_STAGES.map((p) =>
            chip(`skin-${p.id}`, p.label, curSkinId === p.id, 'selectSkinStage', { id: p.id }),
          ),
        },
        ...(hasLandscapeStage
          ? []
          : [
              {
                type: 'notice',
                tone: 'warning',
                title: `当前${platformLabel}未开放横屏舞台`,
                text: '仍可使用竖版视界、皮肤舞台参数与全部设置；横屏舞台按钮已自动收起，不影响已保存的皮肤舞台记录。',
              },
            ]),
        {
          type: 'notice',
          tone: 'info',
          title: skinCustomized
            ? `当前皮肤舞台：${curSkin.title}（已微调）`
            : `当前皮肤舞台：${curSkin.title} · ${engineLabel(curEngine)}`,
          text: `${curSkin.desc} ${curSkin.source}。舞台 ID：${skinStageId(curSkin)}${skinCustomized ? ' · 参数已微调，当前舞台仍记住该皮肤。' : ' · 已记住该皮肤舞台。'}`,
        },
        {
          type: 'toggle',
          id: 'stage-studio',
          label: '沉浸类皮肤舞台',
          sub: `沉浸工作台引擎 · ${countByEngine('landscape-studio')} 个皮肤舞台`,
          value: prefs.enableStudio,
          action: 'toggleStageModule',
          payload: { key: 'enableStudio' },
        },
        {
          type: 'toggle',
          id: 'stage-mosaic',
          label: '矩阵类皮肤舞台',
          sub: `封面矩阵引擎 · ${countByEngine('folia-canvas-mosaic')} 个皮肤舞台`,
          value: prefs.enableMosaic,
          action: 'toggleStageModule',
          payload: { key: 'enableMosaic' },
        },
        {
          type: 'toggle',
          id: 'stage-coverflow',
          label: '3D 类皮肤舞台',
          sub: `3D 封面墙引擎 · ${countByEngine('coverflow-3d')} 个皮肤舞台`,
          value: prefs.enableCoverFlow,
          action: 'toggleStageModule',
          payload: { key: 'enableCoverFlow' },
        },
        {
          type: 'toggle',
          id: 'stage-clock',
          label: '时钟类皮肤舞台',
          sub: `黑胶时钟引擎 · ${countByEngine('folia-vinyl-clock')} 个皮肤舞台`,
          value: prefs.enableClock,
          action: 'toggleStageModule',
          payload: { key: 'enableClock' },
        },
      ];
      return blocks;
    }

    function renderAudioTab() {
      const blocks = [
        {
          type: 'filter-chips',
          title: '3D 主卡尺寸',
          items: [
            chip('cf-compact', '紧凑', prefs.coverFlowScale === 'compact', 'setCoverFlowScale', { value: 'compact' }),
            chip('cf-standard', '标准', prefs.coverFlowScale === 'standard', 'setCoverFlowScale', { value: 'standard' }),
            chip('cf-large', '大卡', prefs.coverFlowScale === 'large', 'setCoverFlowScale', { value: 'large' }),
          ],
        },
        {
          type: 'filter-chips',
          title: '侧翼排布',
          items: [
            chip('cf-wide', '宽幅展翼', prefs.coverFlowSpread === 'wide', 'setCoverFlowSpread', { value: 'wide' }),
            chip('cf-compact', '紧凑堆叠', prefs.coverFlowSpread === 'compact', 'setCoverFlowSpread', { value: 'compact' }),
          ],
        },
        {
          type: 'filter-chips',
          title: '镜面视觉',
          items: [
            chip('cfs-coda', 'Coda 镜面', prefs.coverFlowStyle === 'coda', 'setCoverFlowStyle', { value: 'coda' }),
            chip('cfs-aurora', '极光影院', prefs.coverFlowStyle === 'aurora', 'setCoverFlowStyle', { value: 'aurora' }),
          ],
        },
        {
          type: 'toggle',
          id: 'gravity-scroll',
          label: '重力倾斜翻阅',
          sub: '轻倾设备即可顺滑滚动 3D 封面',
          value: prefs.gravityScroll,
          action: 'toggleGravityScroll',
        },
        ...(prefs.gravityScroll
          ? [
              {
                type: 'filter-chips',
                title: '倾斜灵敏度',
                items: [
                  chip('gs-gentle', '轻柔', prefs.gravityScrollSensitivity === 'gentle', 'setGravityScrollSensitivity', { value: 'gentle' }),
                  chip('gs-normal', '标准', prefs.gravityScrollSensitivity === 'normal', 'setGravityScrollSensitivity', { value: 'normal' }),
                  chip('gs-brisk', '敏捷', prefs.gravityScrollSensitivity === 'brisk', 'setGravityScrollSensitivity', { value: 'brisk' }),
                ],
              },
            ]
          : []),
        {
          type: 'toggle',
          id: 'gravity-parallax',
          label: '3D 视差倾斜',
          sub: '手机重力 / 桌面光标驱动视角与扫光',
          value: prefs.gravityParallax,
          action: 'toggleGravityParallax',
        },
        ...(prefs.gravityParallax
          ? [
              {
                type: 'filter-chips',
                title: '视差强度',
                items: [
                  chip('grav-sub', '轻柔', prefs.gravityStrength === 'subtle', 'setGravityStrength', { value: 'subtle' }),
                  chip('grav-norm', '标准', prefs.gravityStrength === 'normal', 'setGravityStrength', { value: 'normal' }),
                  chip('grav-viv', '强烈', prefs.gravityStrength === 'vivid', 'setGravityStrength', { value: 'vivid' }),
                ],
              },
            ]
          : []),
        {
          type: 'filter-chips',
          title: '矩阵砖块密度',
          items: [
            chip('md-auto', '智能', prefs.mosaicDensity === 'auto', 'setMosaicDensity', { value: 'auto' }),
            chip('md-compact', '紧凑', prefs.mosaicDensity === 'compact', 'setMosaicDensity', { value: 'compact' }),
            chip('md-spacious', '大气', prefs.mosaicDensity === 'spacious', 'setMosaicDensity', { value: 'spacious' }),
          ],
        },
        {
          type: 'filter-chips',
          title: '矩阵砖块间距',
          items: [
            chip('gap-0', '无缝', prefs.tileGap === 0, 'setGap', { gap: 0 }),
            chip('gap-2', '微缝', prefs.tileGap === 2, 'setGap', { gap: 2 }),
            chip('gap-6', '宽松', prefs.tileGap === 6, 'setGap', { gap: 6 }),
          ],
        },
        {
          type: 'toggle',
          id: 'show-vinyl',
          label: '中央半露黑胶',
          sub: '矩阵与极光舞台显示旋转唱片',
          value: prefs.showVinyl,
          action: 'toggleShowVinyl',
        },
        {
          type: 'toggle',
          id: 'tile-captions',
          label: '周围封面歌名底栏',
          sub: '在矩阵侧卡底部显示半透明歌名',
          value: prefs.showTileCaptions,
          action: 'toggleCaptions',
        },
        {
          type: 'toggle',
          id: 'rim-glow',
          label: '主卡霓虹光环',
          sub: '跟随封面主色渲染高亮描边',
          value: prefs.rimGlow,
          action: 'toggleRimGlow',
        },
        {
          type: 'toggle',
          id: 'highlight-glow',
          label: '高光扫光',
          sub: '低帧耗设备可关闭以省电',
          value: prefs.highlightGlow,
          action: 'toggleHighlightGlow',
        },
        {
          type: 'filter-chips',
          title: '画面对比度',
          items: [
            chip('ct-soft', '柔和', prefs.contrast === 'soft', 'setContrast', { value: 'soft' }),
            chip('ct-high', '高对比', prefs.contrast === 'high', 'setContrast', { value: 'high' }),
          ],
        },
        {
          type: 'toggle',
          id: 'auto-recenter',
          label: '切歌自动居中',
          sub: '切换曲目后平滑回焦中央播放卡',
          value: prefs.autoRecenter,
          action: 'toggleAutoRecenter',
        },
      ];
      return blocks;
    }

    function renderLyricsTab() {
      return [
        {
          type: 'notice',
          tone: 'info',
          title: '黑胶时钟屏保',
          text: '充电摆台大时钟、旋转黑胶与实时歌词，内置防烧屏微移。',
        },
        {
          type: 'filter-chips',
          title: '时钟主题',
          items: [
            chip('clk-vinyl', '黑胶摆台', prefs.clockStyle === 'vinyl-desk', 'setClockStyle', { value: 'vinyl-desk' }),
            chip('clk-standby', '床头大字', prefs.clockStyle === 'standby', 'setClockStyle', { value: 'standby' }),
            chip('clk-minimal', '极简暗夜', prefs.clockStyle === 'minimal', 'setClockStyle', { value: 'minimal' }),
          ],
        },
        {
          type: 'toggle',
          id: 'clock-seconds',
          label: '显示秒钟',
          sub: '主时间旁展示跳动秒钟',
          value: prefs.clockShowSeconds,
          action: 'toggleClockSeconds',
        },
        {
          type: 'button-row',
          buttons: [
            { id: 'preview-clock', label: '进入时钟屏保', action: 'previewLandscapeClock', variant: 'primary', disabled: !prefs.enableClock },
          ],
        },
        {
          type: 'notice',
          tone: 'info',
          title: '竖版视界',
          text: '球面蜂窝歌手簇与四向惯性拖拽，可设默认入口栏目与间距。',
        },
        {
          type: 'filter-chips',
          title: '竖版默认入口',
          items: [
            chip('pt-alb', '专辑', prefs.portraitDefaultTab === 'albums', 'setPortraitTab', { tab: 'albums' }),
            chip('pt-pl', '歌单', prefs.portraitDefaultTab === 'playlists', 'setPortraitTab', { tab: 'playlists' }),
            chip('pt-art', '歌手', prefs.portraitDefaultTab === 'artists', 'setPortraitTab', { tab: 'artists' }),
            chip('pt-q', '队列', prefs.portraitDefaultTab === 'queue', 'setPortraitTab', { tab: 'queue' }),
          ],
        },
        {
          type: 'filter-chips',
          title: '竖版间距',
          items: [
            chip('pg-2', '紧凑 2px', prefs.portraitGap === 0, 'setPortraitGap', { gap: 0 }),
            chip('pg-8', '经典 8px', prefs.portraitGap === 8, 'setPortraitGap', { gap: 8 }),
            chip('pg-12', '宽松 12px', prefs.portraitGap === 12, 'setPortraitGap', { gap: 12 }),
          ],
        },
        {
          type: 'filter-chips',
          title: '歌手蜂窝尺寸',
          items: [
            chip('hc-compact', '紧凑', prefs.honeycombScale === 'compact', 'setHoneycombScale', { value: 'compact' }),
            chip('hc-standard', '标准', prefs.honeycombScale === 'standard', 'setHoneycombScale', { value: 'standard' }),
            chip('hc-large', '宽松', prefs.honeycombScale === 'large', 'setHoneycombScale', { value: 'large' }),
          ],
        },
        {
          type: 'toggle',
          id: 'portrait-captions',
          label: '竖版标题底栏',
          sub: '专辑 / 队列瓦片叠加名称',
          value: prefs.portraitShowCaptions,
          action: 'togglePortraitCaptions',
        },
        {
          type: 'button-row',
          buttons: [
            { id: 'open-portrait', label: '进入竖版视界', action: 'openPortraitCoverWall', variant: 'primary' },
          ],
        },
      ];
    }

    function renderSystemTab(curSkinId, enabledSkinCount, skinCustomized) {
      const curSkin = getSkin(curSkinId);
      return [
        {
          type: 'notice',
          tone: 'info',
          title: '界面入口模式',
          text: isDesktop
            ? hasLandscapeStage
              ? '电脑端已适配：横屏皮肤舞台与竖版视界可自由切换，所选舞台会被永久记住；鼠标移动驱动 3D 视差。'
              : '电脑端已适配：当前版本未开放横屏舞台，将自动使用竖版视界，皮肤舞台参数仍可正常保存。'
            : '手机端已适配：竖版封面视界与横屏皮肤舞台可自由切换，重力倾斜与触控手势均已开启。',
        },
        {
          type: 'segmented',
          id: 'foliaUiTab',
          value: prefs.activeUiTab,
          action: 'switchUiTab',
          options: [
            { id: 'portrait', label: '竖版视界' },
            { id: 'landscape', label: '横屏舞台' },
          ],
        },
        {
          type: 'toggle',
          id: 'player-shortcut',
          label: '播放页快捷入口',
          sub: '在播放页顶部显示封面视界与横屏按钮',
          value: typeof ctx.ui.getPlayerShortcutVisible === 'function' ? Boolean(ctx.ui.getPlayerShortcutVisible()) : true,
          action: 'togglePlayerShortcut',
        },
        {
          type: 'kv-grid',
          columns: 2,
          items: [
            { label: '当前皮肤舞台', value: `${curSkin.label}${skinCustomized ? ' · 微调' : ''}` },
            { label: '当前引擎', value: engineLabel(skinEngine(curSkin)) },
            { label: '启用舞台数', value: `${enabledSkinCount}/${SKIN_STAGES.length}` },
            { label: '舞台 ID', value: skinStageId(curSkin) },
            { label: '运行端', value: platformLabel },
            { label: '横屏舞台', value: hasLandscapeStage ? '可用' : '未开放' },
            { label: '插件版本', value: `v${PLUGIN_VERSION}` },
          ],
        },
        {
          type: 'button-row',
          buttons: [
            { id: 'reset-defaults', label: '恢复默认设置', action: 'resetPrefs', variant: 'secondary' },
          ],
        },
      ];
    }

    function renderAboutTab(curSkinId, skinCustomized) {
      const curSkin = getSkin(curSkinId);
      return [
        {
          type: 'kv-grid',
          columns: 2,
          items: [
            { label: '插件名称', value: '镜面画廊' },
            { label: '版本', value: `v${PLUGIN_VERSION}` },
            { label: '维护', value: '忘忧' },
            { label: '许可', value: 'MIT' },
            { label: '舞台引擎', value: '4 套' },
            { label: '皮肤舞台', value: `${SKIN_STAGES.length} 个` },
          ],
        },
        {
          type: 'notice',
          tone: 'success',
          title: `当前皮肤舞台：${curSkin.title}${skinCustomized ? '（已微调）' : ''}`,
          text: `${curSkin.desc}（${curSkin.source}）· 引擎：${engineLabel(skinEngine(curSkin))} · 舞台 ID：${skinStageId(curSkin)} · 已持久记住。`,
        },
        {
          type: 'notice',
          tone: 'info',
          title: '关于本次重写',
          text: '14 套预设全部升级为独立横屏皮肤舞台（registerLandscapeStage），不再只是设置里的预设；右上角「皮肤」按钮用于打开舞台选择；默认选中 Coda 画廊舞台，存储升级 folia.prefs.v8 自动迁移旧参数。',
        },
        {
          type: 'kv-grid',
          columns: 2,
          items: [
            { label: '原作', value: 'Hayden Xue' },
            { label: '最低宿主', value: '2.7.0-beta.3' },
          ],
        },
      ];
    }

    ctx.registerPanel({
      getBadge() {
        if (!hasLandscapeStage) return { text: `v${PLUGIN_VERSION} 镜面画廊`, tone: 'success' };
        const curSkin = getSkin(prefs.selectedSkin);
        const engine = skinEngine(curSkin);
        if (engine === 'folia-canvas-mosaic' && prefs.enableMosaic) return { text: curSkin.label, tone: 'accent' };
        if (engine === 'coverflow-3d' && prefs.enableCoverFlow) return { text: curSkin.label, tone: 'accent' };
        if (engine === 'folia-vinyl-clock' && prefs.enableClock) return { text: curSkin.label, tone: 'accent' };
        return { text: `v${PLUGIN_VERSION} 镜面画廊`, tone: 'success' };
      },

      render() {
        const enabledSkinCount = enabledSkinStages(prefs).length;
        const skinState = resolveSkinState(prefs);
        const curSkinId = skinState.id;
        const skinCustomized = skinState.customized;
        const activeTab = prefs.activePanelTab || 'look';

        let bodyBlocks;
        if (activeTab === 'audio') bodyBlocks = renderAudioTab();
        else if (activeTab === 'lyrics') bodyBlocks = renderLyricsTab();
        else if (activeTab === 'system') bodyBlocks = renderSystemTab(curSkinId, enabledSkinCount, skinCustomized);
        else if (activeTab === 'about') bodyBlocks = renderAboutTab(curSkinId, skinCustomized);
        else bodyBlocks = renderLookTab(curSkinId, enabledSkinCount, skinCustomized);

        return {
          subtitle: `镜面画廊 v${PLUGIN_VERSION} · ${platformLabel}已适配 · ${SKIN_STAGES.length} 个皮肤舞台 · 五类设置分区`,
          sections: [
            {
              blocks: [
                {
                  type: 'segmented',
                  id: 'foliaPanelTab',
                  value: activeTab,
                  action: 'switchPanelTab',
                  options: PANEL_TABS,
                },
              ],
            },
            {
              blocks: bodyBlocks,
            },
          ],
        };
      },

      async onAction(action, payload) {
        if (action === 'switchPanelTab') {
          const v = String((payload && payload.value) || 'look');
          await savePrefs({ activePanelTab: PANEL_TABS.some((t) => t.id === v) ? v : 'look' });
          return;
        }
        if (action === 'selectSkinStage' || action === 'applyPreset') {
          const skin = getSkin(String((payload && payload.id) || 'coda-gallery'));
          if (!skinCategoryEnabled(prefs, skinEngine(skin))) {
            const keyByEngine = {
              'landscape-studio': 'enableStudio',
              'folia-canvas-mosaic': 'enableMosaic',
              'coverflow-3d': 'enableCoverFlow',
              'folia-vinyl-clock': 'enableClock',
            };
            await savePrefs({ [keyByEngine[skinEngine(skin)]]: true });
          }
          const result = await activateSkinStage(skin, true);
          if (!hasLandscapeStage) {
            ctx.ui.toast(`已切换并记住皮肤舞台：${skin.title}（当前${platformLabel}未开放横屏舞台）`);
          } else if (result === 'preview') {
            ctx.ui.toast(`已切换到皮肤舞台：${skin.title}（${engineLabel(skinEngine(skin))}）`);
          } else if (result === 'pending-clock') {
            ctx.ui.toast(`已切换到皮肤舞台：${skin.title}，开始播放后自动进入黑胶时钟`);
          } else {
            ctx.ui.toast(`已切换到皮肤舞台：${skin.title}，播放歌曲后可预览`);
          }
          return;
        }
        if (action === 'previewSelectedSkin') {
          if (!hasLandscapeStage) {
            ctx.ui.toast(`当前${platformLabel}未开放横屏舞台，已保留皮肤舞台设置`);
            return;
          }
          const curSkin = getSkin(prefs.selectedSkin);
          const engine = skinEngine(curSkin);
          await savePrefs({ activeUiTab: 'landscape' });
          if (engine === 'folia-vinyl-clock' && !hasCurrentTrack()) {
            pendingClockOpen = true;
            ctx.ui.toast('开始播放后自动进入黑胶时钟皮肤舞台');
            return;
          }
          if (hasCurrentTrack() && previewLegacyStage(engine)) {
            pendingClockOpen = false;
            ctx.ui.toast(`正在进入皮肤舞台：${curSkin.label}`);
          } else {
            ctx.ui.toast(`已选中皮肤舞台：${curSkin.label}，播放歌曲后可进入`);
          }
          return;
        }
        if (action === 'switchUiTab') {
          const picked =
            (payload && payload.value) ||
            (payload && payload.id && payload.id !== 'folia-ui-tab' ? payload.id : '') ||
            'portrait';
          const nextTab = String(picked) === 'landscape' ? 'landscape' : 'portrait';
          if (nextTab === 'landscape' && !hasLandscapeStage) {
            await savePrefs({ activeUiTab: 'portrait' });
            ctx.ui.toast(`当前${platformLabel}未开放横屏舞台，已保持竖版视界`);
            return;
          }
          await savePrefs({ activeUiTab: nextTab });
          ctx.ui.toast(nextTab === 'landscape' ? '已切换横屏舞台，并记住该选择' : '已切换竖版视界，并记住该选择');
          return;
        }
        if (action === 'openPortraitCoverWall') {
          if (typeof ctx.ui.openPortraitCoverWall === 'function') {
            ctx.ui.openPortraitCoverWall(prefs.portraitDefaultTab);
          } else {
            ctx.ui.toast('请升级至最新版弥音客户端以体验竖版封面视界');
          }
          return;
        }
        if (action === 'setPortraitTab') {
          await savePrefs({ portraitDefaultTab: String((payload && payload.tab) || 'albums') });
          ctx.ui.toast('已更新竖版默认入口栏目');
          return;
        }
        if (action === 'setPortraitGap') {
          await savePrefs({ portraitGap: Number(payload && payload.gap) });
          ctx.ui.toast(`竖版砖墙间距已设为 ${prefs.portraitGap === 0 ? '2' : prefs.portraitGap}px`);
          return;
        }
        if (action === 'setHoneycombScale') {
          const raw = String((payload && payload.value) || 'standard');
          const v = raw === 'compact' || raw === 'large' ? raw : 'standard';
          await savePrefs({ honeycombScale: v });
          ctx.ui.toast(v === 'compact' ? '歌手蜂窝已设为紧凑' : v === 'large' ? '歌手蜂窝已设为宽松' : '歌手蜂窝已设为标准');
          return;
        }
        if (action === 'togglePortraitCaptions') {
          await savePrefs({ portraitShowCaptions: !prefs.portraitShowCaptions });
          ctx.ui.toast(prefs.portraitShowCaptions ? '已开启竖版标题底栏' : '已切换为纯净竖版封面墙');
          return;
        }
        if (action === 'toggleStageModule') {
          const key = String((payload && payload.key) || '');
          if (key === 'enableStudio' || key === 'enableMosaic' || key === 'enableCoverFlow' || key === 'enableClock') {
            await savePrefs({ [key]: !prefs[key] });
            ctx.ui.toast(prefs[key] ? '已启用该类别皮肤舞台' : '已停用该类别皮肤舞台');
          }
          return;
        }
        if (action === 'setDefaultStage') {
          const rawStage = String((payload && payload.stage) || 'studio');
          const engine = rawStage === 'mosaic' ? 'folia-canvas-mosaic' : rawStage === 'coverflow' ? 'coverflow-3d' : rawStage === 'clock' ? 'folia-vinyl-clock' : 'landscape-studio';
          const skin = SKIN_STAGES.find((p) => skinEngine(p) === engine) || SKIN_STAGES[0];
          await savePrefs({ ...skin.values, selectedSkin: skin.id, activeUiTab: hasLandscapeStage ? 'landscape' : prefs.activeUiTab });
          ctx.ui.toast(`已切换到皮肤舞台：${skin.title}`);
          return;
        }
        if (action === 'previewLandscapeStudio') {
          if (!hasLandscapeStage) {
            ctx.ui.toast(`当前${platformLabel}未开放横屏舞台，已保留皮肤舞台设置`);
            return;
          }
          await savePrefs({ enableStudio: true, activeUiTab: 'landscape' });
          if (typeof ctx.ui.previewLandscapeStage === 'function') previewLegacyStage('landscape-studio');
          else {
            ctx.ui.setLandscapeStage && ctx.ui.setLandscapeStage('studio');
            ctx.ui.toast('旋转至横屏即可进入沉浸类皮肤舞台');
          }
          return;
        }
        if (action === 'previewLandscapeMosaic') {
          if (!hasLandscapeStage) {
            ctx.ui.toast(`当前${platformLabel}未开放横屏舞台，已保留皮肤舞台设置`);
            return;
          }
          await savePrefs({ enableMosaic: true, activeUiTab: 'landscape' });
          if (typeof ctx.ui.previewLandscapeStage === 'function') previewLegacyStage('folia-canvas-mosaic');
          else {
            ctx.ui.setLandscapeStage && ctx.ui.setLandscapeStage('mosaic');
            ctx.ui.toast('旋转至横屏即可体验矩阵类皮肤舞台');
          }
          return;
        }
        if (action === 'previewLandscapeCoverFlow') {
          if (!hasLandscapeStage) {
            ctx.ui.toast(`当前${platformLabel}未开放横屏舞台，已保留皮肤舞台设置`);
            return;
          }
          await savePrefs({ enableCoverFlow: true, activeUiTab: 'landscape' });
          if (typeof ctx.ui.previewLandscapeStage === 'function') previewLegacyStage('coverflow-3d');
          else {
            ctx.ui.setLandscapeStage && ctx.ui.setLandscapeStage('coverflow');
            ctx.ui.toast('旋转至横屏即可体验 3D 类皮肤舞台');
          }
          return;
        }
        if (action === 'previewLandscapeClock') {
          if (!hasLandscapeStage) {
            ctx.ui.toast(`当前${platformLabel}未开放横屏舞台，已保留皮肤舞台设置`);
            return;
          }
          await savePrefs({ enableClock: true, activeUiTab: 'landscape' });
          if (hasCurrentTrack() && openClockNow()) {
            pendingClockOpen = false;
            ctx.ui.toast('正在进入黑胶时钟皮肤舞台');
          } else {
            pendingClockOpen = true;
            ctx.ui.toast('开始播放后自动进入黑胶时钟皮肤舞台');
          }
          return;
        }
        if (action === 'setCoverFlowScale') {
          const raw = String((payload && payload.value) || 'large');
          const v = raw === 'compact' || raw === 'standard' ? raw : 'large';
          await savePrefs({ coverFlowScale: v });
          ctx.ui.toast(v === 'large' ? '主卡尺寸：大卡' : v === 'standard' ? '主卡尺寸：标准' : '主卡尺寸：紧凑');
          return;
        }
        if (action === 'setCoverFlowSpread') {
          const rawSpread = String((payload && payload.value) || 'wide');
          const v = rawSpread === 'compact' || rawSpread === 'balanced' ? 'compact' : 'wide';
          await savePrefs({ coverFlowSpread: v });
          ctx.ui.toast(v === 'wide' ? '侧翼排布：宽幅展翼' : '侧翼排布：紧凑堆叠');
          return;
        }
        if (action === 'setCoverFlowStyle') {
          const v = String((payload && payload.value) || 'coda') === 'aurora' ? 'aurora' : 'coda';
          await savePrefs({ coverFlowStyle: v });
          ctx.ui.toast(v === 'coda' ? '已切换 Coda 镜面画廊' : '已切换极光影院');
          return;
        }
        if (action === 'toggleGravityScroll') {
          await savePrefs({ gravityScroll: !prefs.gravityScroll });
          ctx.ui.toast(prefs.gravityScroll ? '已开启重力倾斜翻阅' : '已关闭重力倾斜翻阅');
          return;
        }
        if (action === 'setGravityScrollSensitivity') {
          const raw = String((payload && payload.value) || 'normal');
          const v = raw === 'gentle' || raw === 'brisk' ? raw : 'normal';
          await savePrefs({ gravityScrollSensitivity: v });
          ctx.ui.toast(v === 'gentle' ? '灵敏度：轻柔' : v === 'brisk' ? '灵敏度：敏捷' : '灵敏度：标准');
          return;
        }
        if (action === 'setMosaicDensity') {
          const raw = String((payload && payload.value) || 'auto');
          const v = raw === 'compact' || raw === 'spacious' ? raw : 'auto';
          await savePrefs({ mosaicDensity: v });
          ctx.ui.toast(v === 'compact' ? '矩阵密度：紧凑' : v === 'spacious' ? '矩阵密度：大气' : '矩阵密度：智能');
          return;
        }
        if (action === 'toggleShowVinyl') {
          await savePrefs({ showVinyl: !prefs.showVinyl });
          ctx.ui.toast(prefs.showVinyl ? '已显示旋转黑胶' : '已隐藏旋转黑胶');
          return;
        }
        if (action === 'setClockStyle') {
          const raw = String((payload && payload.value) || 'vinyl-desk');
          const v = raw === 'standby' || raw === 'minimal' ? raw : 'vinyl-desk';
          await savePrefs({ clockStyle: v });
          ctx.ui.toast(v === 'standby' ? '时钟：床头大字' : v === 'minimal' ? '时钟：极简暗夜' : '时钟：黑胶摆台');
          return;
        }
        if (action === 'toggleClockSeconds') {
          await savePrefs({ clockShowSeconds: !prefs.clockShowSeconds });
          ctx.ui.toast(prefs.clockShowSeconds ? '已显示秒钟' : '已隐藏秒钟');
          return;
        }
        if (action === 'setGap') {
          await savePrefs({ tileGap: Number(payload && payload.gap) });
          ctx.ui.toast(`矩阵间距：${prefs.tileGap}px`);
          return;
        }
        if (action === 'toggleCaptions') {
          await savePrefs({ showTileCaptions: !prefs.showTileCaptions });
          ctx.ui.toast(prefs.showTileCaptions ? '已开启矩阵歌名底栏' : '已隐藏矩阵歌名底栏');
          return;
        }
        if (action === 'toggleRimGlow') {
          await savePrefs({ rimGlow: !prefs.rimGlow });
          ctx.ui.toast(prefs.rimGlow ? '已开启主卡光环' : '已关闭主卡光环');
          return;
        }
        if (action === 'toggleHighlightGlow') {
          await savePrefs({ highlightGlow: !prefs.highlightGlow });
          ctx.ui.toast(prefs.highlightGlow ? '已开启高光扫光' : '已关闭高光扫光（省电）');
          return;
        }
        if (action === 'setContrast') {
          const v = String((payload && payload.value) || 'high') === 'soft' ? 'soft' : 'high';
          await savePrefs({ contrast: v });
          ctx.ui.toast(v === 'soft' ? '画面对比度：柔和' : '画面对比度：高对比');
          return;
        }
        if (action === 'toggleAutoRecenter') {
          await savePrefs({ autoRecenter: !prefs.autoRecenter });
          ctx.ui.toast(prefs.autoRecenter ? '已开启切歌自动居中' : '已关闭切歌自动居中');
          return;
        }
        if (action === 'toggleGravityParallax') {
          await savePrefs({ gravityParallax: !prefs.gravityParallax });
          ctx.ui.toast(prefs.gravityParallax ? '已开启 3D 视差' : '已关闭 3D 视差');
          return;
        }
        if (action === 'setGravityStrength') {
          const raw = String((payload && payload.value) || 'normal');
          const v = raw === 'subtle' || raw === 'vivid' ? raw : 'normal';
          await savePrefs({ gravityStrength: v });
          ctx.ui.toast(v === 'subtle' ? '视差：轻柔' : v === 'vivid' ? '视差：强烈' : '视差：标准');
          return;
        }
        if (action === 'togglePlayerShortcut') {
          const cur = typeof ctx.ui.getPlayerShortcutVisible === 'function' ? Boolean(ctx.ui.getPlayerShortcutVisible()) : true;
          if (typeof ctx.ui.setPlayerShortcutVisible === 'function') {
            ctx.ui.setPlayerShortcutVisible(!cur);
            ctx.ui.refreshPanel();
            ctx.ui.toast(!cur ? '已显示播放页快捷入口' : '已隐藏播放页快捷入口');
          }
        }
        if (action === 'resetPrefs') {
          await savePrefs({
            ...DEFAULT_PREFS,
            activeUiTab: hasLandscapeStage ? 'landscape' : 'portrait',
            defaultStage: 'skin-coda-gallery',
            activePanelTab: 'look',
          });
          ctx.ui.toast('已恢复默认设置');
          return;
        }
      },
    });
  },
});