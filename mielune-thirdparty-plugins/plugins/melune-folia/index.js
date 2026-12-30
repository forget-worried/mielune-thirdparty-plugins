/**
 * melune-folia (镜面画廊) — v3.5.5
 *
 * Official melune-ext/v1 full visual stage package:
 * 1) 竖版封面视界 (歌单 | 专辑 | 歌手球面蜂窝 | 在播队列)
 * 2) 横屏四大舞台: 沉浸工作台 (studio) + 封面矩阵 (mosaic)
 *    + 3D 封面墙 (coverflow) + 黑胶时钟屏保 (clock)
 * v3.5.5: default landscape entry stage always starts from Studio; register every
 *        stage with shortLabel "皮肤" so host top-right mode-switch button becomes a
 *        Skin button cycling Studio / Mosaic / CoverFlow / Clock; rebuild Look tab to
 *        avoid hero-banner overlap (badge/buttons removed, previews moved to button-row);
 *        storage v7 migrates all old prefs and resets defaultStage to Studio once.
 * v3.5.4: declare player.control permission so host grants player bridge instead of
 *        throwing "未获得权限：player.control" during setup; guard player hook with
 *        try/catch so the whole plugin still loads on permission-restricted hosts.
 * v3.5.3: mobile defaults to the landscape entry stage; defaultStage is persisted
 *        (including vinyl clock, which the host setLandscapeStage ignores) and clock
 *        opens immediately when a track is ready; 14 stored presets.
 * v3.5.2: desktop + mobile adaptation, persistent selectedPreset.
 * v3.5.1: 6 presets inspired by Folia Major / YesPlayMusic / MusicFree,
 *        5-tab panel (外观 / 音频 / 歌词 / 系统 / 关于), full host option wiring.
 */

const PLUGIN_VERSION = '3.5.5';
const STORAGE_KEY = 'folia.prefs.v7';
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

const PRESET_FIELDS = [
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

const STYLE_PRESETS = [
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

const DEFAULT_PREFS = {
  activeUiTab: 'landscape', // 'portrait' | 'landscape' (setup falls back to portrait when host lacks stage API)
  defaultStage: 'studio', // default landscape entry is always Studio; other stages switch via top-right Skin button
  activePanelTab: 'look', // look | audio | lyrics | system | about
  selectedPreset: 'coda-gallery', // preset id | custom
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
  const defaultStage =
    src.defaultStage === 'mosaic' || src.defaultStage === 'coverflow' || src.defaultStage === 'clock'
      ? src.defaultStage
      : 'studio';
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
    defaultStage,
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
  let selectedPreset = String(src.selectedPreset || '');
  if (selectedPreset !== 'custom' && !STYLE_PRESETS.some((p) => p.id === selectedPreset)) {
    const exact = STYLE_PRESETS.find((p) => PRESET_FIELDS.every((k) => next[k] === p.values[k]));
    selectedPreset = exact ? exact.id : 'custom';
  }
  return { ...next, selectedPreset };
}

function stageLabel(stage) {
  if (stage === 'mosaic') return '封面矩阵';
  if (stage === 'coverflow') return '3D 封面';
  if (stage === 'clock') return '黑胶时钟';
  return '沉浸台';
}

function getPreset(id) {
  return STYLE_PRESETS.find((p) => p.id === id) || STYLE_PRESETS[0];
}

function matchPresetId(prefs) {
  for (const preset of STYLE_PRESETS) {
    if (PRESET_FIELDS.every((k) => prefs[k] === preset.values[k])) return preset.id;
  }
  return 'custom';
}

function resolvePresetState(prefs) {
  const exact = matchPresetId(prefs);
  const stored = STYLE_PRESETS.some((p) => p.id === prefs.selectedPreset) ? prefs.selectedPreset : 'custom';
  if (stored !== 'custom') return { id: stored, customized: exact !== stored };
  return { id: exact, customized: false };
}

function chip(id, label, active, action, payload) {
  return { id, label, active: Boolean(active), action, payload };
}

module.exports = defineMelunePlugin({
  async setup(ctx) {
    const isDesktop = Boolean(ctx.env && ctx.env.isDesktop);
    const platformLabel = isDesktop ? '电脑端' : '手机端';
    const hasLandscapeStage = typeof ctx.registerLandscapeStage === 'function';
    const savedV7 = await ctx.storage.get(STORAGE_KEY, null);
    const legacyV6 = savedV7 || (await ctx.storage.get(LEGACY_KEY_V6, null));
    const legacyV5 = legacyV6 || (await ctx.storage.get(LEGACY_KEY_V5, null));
    const legacyV4 = legacyV5 || (await ctx.storage.get(LEGACY_KEY_V4, null));
    const legacyV3 = legacyV4 || (await ctx.storage.get(LEGACY_KEY_V3, null));
    const legacyV2 = legacyV3 || (await ctx.storage.get(LEGACY_KEY_V2, null));
    const legacyV1 = legacyV2 || (await ctx.storage.get(LEGACY_KEY_V1, null));
    const initialDefault = {
      ...DEFAULT_PREFS,
      activeUiTab: hasLandscapeStage ? 'landscape' : 'portrait',
      defaultStage: 'studio',
    };
    let prefs = sanitizePrefs(legacyV1 || initialDefault);
    // v7 migration: default landscape entry is always Studio; other stages are switched
    // at runtime from the host top-right Skin button (shortLabel "皮肤").
    if (!savedV7) {
      prefs = {
        ...prefs,
        activeUiTab: hasLandscapeStage ? 'landscape' : 'portrait',
        defaultStage: 'studio',
      };
    }
    if (!hasLandscapeStage) {
      prefs = { ...prefs, activeUiTab: 'portrait' };
    }
    if (!savedV7) {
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
    function openClockNow() {
      if (!hasLandscapeStage || typeof ctx.ui.previewLandscapeStage !== 'function') return false;
      try {
        ctx.ui.previewLandscapeStage('clock');
        return true;
      } catch {
        return false;
      }
    }

    function registerCapabilities() {
      if (typeof ctx.registerLandscapeStage !== 'function') return;
      if (typeof ctx.clearLandscapeStages === 'function') {
        ctx.clearLandscapeStages();
      }
      if (prefs.enableStudio) {
        ctx.registerLandscapeStage({
          id: 'studio',
          label: '沉浸工作台',
          shortLabel: '皮肤',
          engine: 'landscape-studio',
          opaque: false,
          supportsPortraitWall: true,
          options: {
            contrast: prefs.contrast,
            highlightGlow: prefs.highlightGlow,
          },
        });
      }
      if (prefs.enableMosaic) {
        ctx.registerLandscapeStage({
          id: 'mosaic',
          label: '镜面画廊 · 封面矩阵',
          shortLabel: '皮肤',
          engine: 'folia-canvas-mosaic',
          opaque: true,
          supportsPortraitWall: true,
          options: {
            gap: prefs.tileGap,
            showTileCaptions: prefs.showTileCaptions,
            rimGlow: prefs.rimGlow,
            autoRecenter: prefs.autoRecenter,
            contrast: prefs.contrast,
            highlightGlow: prefs.highlightGlow,
            showVinyl: prefs.showVinyl,
            mosaicDensity: prefs.mosaicDensity,
            portraitGap: prefs.portraitGap,
            portraitShowCaptions: prefs.portraitShowCaptions,
            portraitDefaultTab: prefs.portraitDefaultTab,
            honeycombScale: prefs.honeycombScale,
            gravityParallax: prefs.gravityParallax,
            gravityStrength: prefs.gravityStrength,
          },
        });
      }
      if (prefs.enableCoverFlow) {
        ctx.registerLandscapeStage({
          id: 'coverflow',
          label: '3D 封面墙',
          shortLabel: '皮肤',
          engine: 'coverflow-3d',
          opaque: false,
          supportsPortraitWall: true,
          options: {
            coverFlowScale: prefs.coverFlowScale,
            coverFlowSpread: prefs.coverFlowSpread,
            coverFlowStyle: prefs.coverFlowStyle,
            showVinyl: prefs.showVinyl,
            contrast: prefs.contrast,
            highlightGlow: prefs.highlightGlow,
            gravityParallax: prefs.gravityParallax,
            gravityStrength: prefs.gravityStrength,
            gravityScroll: prefs.gravityScroll,
            gravityScrollSensitivity: prefs.gravityScrollSensitivity,
          },
        });
      }
      if (prefs.enableClock) {
        ctx.registerLandscapeStage({
          id: 'clock',
          label: '黑胶时钟屏保',
          shortLabel: '皮肤',
          engine: 'folia-vinyl-clock',
          opaque: true,
          supportsPortraitWall: false,
          options: {
            clockStyle: prefs.clockStyle,
            clockShowSeconds: prefs.clockShowSeconds,
            contrast: prefs.contrast,
            highlightGlow: prefs.highlightGlow,
          },
        });
      }
    }

    async function savePrefs(nextPatch) {
      prefs = sanitizePrefs({ ...prefs, ...nextPatch });
      await ctx.storage.set(STORAGE_KEY, prefs);
      registerCapabilities();
      ctx.ui.refreshPanel();
    }

    registerCapabilities();
    if (hasLandscapeStage && prefs.defaultStage !== 'clock' && typeof ctx.ui.setLandscapeStage === 'function') {
      try {
        ctx.ui.setLandscapeStage(prefs.defaultStage);
      } catch {}
    }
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
      `镜面画廊 v${PLUGIN_VERSION} 已就绪 (tab=${prefs.activePanelTab}, preset=${prefs.selectedPreset}, stage=${prefs.activeUiTab}, defaultStage=${prefs.defaultStage}, platform=${isDesktop ? 'desktop' : 'mobile'})`,
    );

    function renderLookTab(curStage, curPresetId, enabledStageCount, presetCustomized) {
      const curPreset = getPreset(curPresetId);
      const blocks = [
        {
          // Clean hero: no badge / action buttons inside, avoiding narrow-screen text overlap.
          type: 'hero-banner',
          title: `镜面画廊 v${PLUGIN_VERSION}`,
          subtitle: `${STYLE_PRESETS.length} 套皮肤预设 · 默认横屏入口：沉浸台 · ${platformLabel}`,
          tone: 'emerald',
          stats: [
            { label: '当前皮肤', value: curPresetId === 'custom' ? '自定义' : curPreset.label },
            { label: '启用舞台', value: `${enabledStageCount}/4` },
          ],
        },
        {
          type: 'button-row',
          buttons: [
            {
              id: 'quick-studio',
              label: '进入沉浸台',
              action: 'previewLandscapeStudio',
              variant: 'primary',
              disabled: !prefs.enableStudio || !hasLandscapeStage,
            },
            {
              id: 'quick-mosaic',
              label: '封面矩阵',
              action: 'previewLandscapeMosaic',
              variant: 'secondary',
              disabled: !prefs.enableMosaic || !hasLandscapeStage,
            },
            {
              id: 'quick-coverflow',
              label: '3D 封面',
              action: 'previewLandscapeCoverFlow',
              variant: 'secondary',
              disabled: !prefs.enableCoverFlow || !hasLandscapeStage,
            },
          ],
        },
        {
          type: 'notice',
          tone: 'info',
          title: '默认横屏入口：沉浸台',
          text: '进入横屏默认从沉浸台开始；右上角「皮肤」按钮点一下即可在 沉浸台 / 封面矩阵 / 3D 封面 / 黑胶时钟 间循环切换。',
        },
        {
          type: 'filter-chips',
          title: '皮肤预设（点击套用并永久记住）',
          items: STYLE_PRESETS.map((p) =>
            chip(`preset-${p.id}`, p.label, curPresetId === p.id, 'applyPreset', { id: p.id }),
          ),
        },
        ...(hasLandscapeStage
          ? []
          : [
              {
                type: 'notice',
                tone: 'warning',
                title: `当前${platformLabel}未开放横屏舞台`,
                text: '仍可使用竖版视界、皮肤预设与全部参数设置；横屏舞台按钮已自动收起，不影响已保存的预设记录。',
              },
            ]),
        {
          type: 'notice',
          tone: 'info',
          title:
            curPresetId === 'custom'
              ? '自定义皮肤'
              : presetCustomized
                ? `已选皮肤：${curPreset.title}（已微调）`
                : `当前皮肤：${curPreset.title}`,
          text:
            curPresetId === 'custom'
              ? '当前参数为自定义组合；可在「音频 / 歌词」页微调，或点选上方皮肤预设一键恢复。'
              : `${curPreset.desc} ${curPreset.source}。${presetCustomized ? ' 最近选择的预设仍已记住。' : ' 已记住该预设，下次打开仍保持。'}`,
        },
        {
          type: 'toggle',
          id: 'stage-studio',
          label: '沉浸工作台',
          sub: '左封面转盘 + 右歌词播控',
          value: prefs.enableStudio,
          action: 'toggleStageModule',
          payload: { key: 'enableStudio' },
        },
        {
          type: 'toggle',
          id: 'stage-mosaic',
          label: '封面矩阵',
          sub: '自适应密度 + 黑胶主卡 + 双指缩放',
          value: prefs.enableMosaic,
          action: 'toggleStageModule',
          payload: { key: 'enableMosaic' },
        },
        {
          type: 'toggle',
          id: 'stage-coverflow',
          label: '3D 封面墙',
          sub: 'Coda 镜面 / 极光影院 3D 画廊',
          value: prefs.enableCoverFlow,
          action: 'toggleStageModule',
          payload: { key: 'enableCoverFlow' },
        },
        {
          type: 'toggle',
          id: 'stage-clock',
          label: '黑胶时钟屏保',
          sub: '大时钟 + 旋转黑胶 + 实时歌词',
          value: prefs.enableClock,
          action: 'toggleStageModule',
          payload: { key: 'enableClock' },
        },
        {
          type: 'button-row',
          buttons: [
            { id: 'quick-mosaic', label: '封面矩阵', action: 'previewLandscapeMosaic', variant: 'secondary', disabled: !prefs.enableMosaic || !hasLandscapeStage },
            { id: 'quick-coverflow', label: '3D 封面', action: 'previewLandscapeCoverFlow', variant: 'primary', disabled: !prefs.enableCoverFlow || !hasLandscapeStage },
            { id: 'quick-clock', label: '黑胶时钟', action: 'previewLandscapeClock', variant: 'secondary', disabled: !prefs.enableClock || !hasLandscapeStage },
          ],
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

    function renderSystemTab(curStage, curPresetId, enabledStageCount, presetCustomized) {
      return [
        {
          type: 'notice',
          tone: 'info',
          title: '界面入口模式',
          text: isDesktop
            ? hasLandscapeStage
              ? '电脑端已适配：横屏舞台与竖版视界可自由切换，桌面端选择会被永久记住；鼠标移动驱动 3D 视差。'
              : '电脑端已适配：当前版本未开放横屏舞台，将自动使用竖版视界，预设与参数仍可正常保存。'
            : '手机端已适配：竖版封面视界与横屏舞台可自由切换，重力倾斜与触控手势均已开启。',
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
            { label: '当前舞台', value: stageLabel(curStage) },
            { label: '启用舞台', value: `${enabledStageCount}/4` },
            {
              label: '当前样式',
              value:
                curPresetId === 'custom'
                  ? '自定义'
                  : `${getPreset(curPresetId).label}${presetCustomized ? ' · 微调' : ''}`,
            },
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

    function renderAboutTab(curPresetId, presetCustomized) {
      const curPreset = curPresetId === 'custom' ? null : getPreset(curPresetId);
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
            { label: '预设样式', value: `${STYLE_PRESETS.length} 套` },
          ],
        },
        {
          type: 'notice',
          tone: 'success',
          title: curPreset ? `当前预设：${curPreset.title}${presetCustomized ? '（已微调）' : ''}` : '当前为自定义样式',
          text: curPreset ? `${curPreset.desc}（${curPreset.source}）· 已持久记住该预设，重启后仍保持。` : '可在「外观」页一键套用预设样式。',
        },
        {
          type: 'notice',
          tone: 'info',
          title: '关于本次重做',
          text: 'v3.5.3：手机端默认进入横屏舞台，默认舞台（含黑胶时钟）与所选预设写入独立持久记录；黑胶时钟会记住并直接进入横屏时钟屏保。',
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
        const curStage = prefs.defaultStage || 'studio';
        if (curStage === 'mosaic' && prefs.enableMosaic) return { text: '矩阵生效', tone: 'accent' };
        if (curStage === 'coverflow' && prefs.enableCoverFlow) return { text: '3D 封面', tone: 'accent' };
        if (curStage === 'clock' && prefs.enableClock) return { text: '黑胶时钟', tone: 'accent' };
        return { text: `v${PLUGIN_VERSION} 镜面画廊`, tone: 'success' };
      },

      render() {
        const hostStage = ctx.ui.getLandscapeStage ? ctx.ui.getLandscapeStage() : 'studio';
        const activeStage = prefs.defaultStage || hostStage || 'studio';
        const enabledStageCount = [
          prefs.enableStudio,
          prefs.enableMosaic,
          prefs.enableCoverFlow,
          prefs.enableClock,
        ].filter(Boolean).length;
        const presetState = resolvePresetState(prefs);
        const curPresetId = presetState.id;
        const presetCustomized = presetState.customized;
        const activeTab = prefs.activePanelTab || 'look';

        let bodyBlocks;
        if (activeTab === 'audio') bodyBlocks = renderAudioTab();
        else if (activeTab === 'lyrics') bodyBlocks = renderLyricsTab();
        else if (activeTab === 'system') bodyBlocks = renderSystemTab(activeStage, curPresetId, enabledStageCount, presetCustomized);
        else if (activeTab === 'about') bodyBlocks = renderAboutTab(curPresetId, presetCustomized);
        else bodyBlocks = renderLookTab(activeStage, curPresetId, enabledStageCount, presetCustomized);

        return {
          subtitle: `镜面画廊 v${PLUGIN_VERSION} · ${platformLabel}已适配 · ${STYLE_PRESETS.length} 套预设样式 · 五类设置分区`,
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
        if (action === 'applyPreset') {
          const preset = getPreset(String((payload && payload.id) || 'coda-gallery'));
          await savePrefs({ ...preset.values, selectedPreset: preset.id });
          ctx.ui.toast(`已套用并记住预设：${preset.title}`);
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
            ctx.ui.toast(prefs[key] ? '已启用该舞台模块' : '已停用该舞台模块');
          }
          return;
        }
        if (action === 'setDefaultStage') {
          const rawStage = String((payload && payload.stage) || 'studio');
          const stage = ['studio', 'mosaic', 'coverflow', 'clock'].includes(rawStage) ? rawStage : 'studio';
          await savePrefs({ defaultStage: stage, activeUiTab: hasLandscapeStage ? 'landscape' : prefs.activeUiTab });
          if (!hasLandscapeStage) {
            ctx.ui.toast(`已记住默认横屏舞台：${stageLabel(stage)}（当前${platformLabel}未开放横屏舞台）`);
            return;
          }
          if (stage === 'clock') {
            if (hasCurrentTrack() && openClockNow()) {
              pendingClockOpen = false;
              ctx.ui.toast('已记住默认横屏舞台：黑胶时钟，正在进入时钟屏保');
            } else {
              pendingClockOpen = true;
              ctx.ui.toast('已记住默认横屏舞台：黑胶时钟，播放歌曲后自动进入');
            }
            return;
          }
          try {
            ctx.ui.setLandscapeStage && ctx.ui.setLandscapeStage(stage);
          } catch {}
          ctx.ui.toast(`已记住默认横屏舞台：${stageLabel(stage)}`);
          return;
        }
        if (action === 'previewLandscapeStudio') {
          if (!hasLandscapeStage) {
            ctx.ui.toast(`当前${platformLabel}未开放横屏舞台，已保留预设设置`);
            return;
          }
          await savePrefs({ enableStudio: true, activeUiTab: 'landscape' });
          if (typeof ctx.ui.previewLandscapeStage === 'function') ctx.ui.previewLandscapeStage('studio');
          else {
            ctx.ui.setLandscapeStage && ctx.ui.setLandscapeStage('studio');
            ctx.ui.toast('旋转至横屏即可进入沉浸台');
          }
          return;
        }
        if (action === 'previewLandscapeMosaic') {
          if (!hasLandscapeStage) {
            ctx.ui.toast(`当前${platformLabel}未开放横屏舞台，已保留预设设置`);
            return;
          }
          // Preview only: default entry stays Studio; the host top-right Skin button switches stages at runtime.
          await savePrefs({ enableMosaic: true, activeUiTab: 'landscape' });
          if (typeof ctx.ui.previewLandscapeStage === 'function') ctx.ui.previewLandscapeStage('mosaic');
          else {
            ctx.ui.setLandscapeStage && ctx.ui.setLandscapeStage('mosaic');
            ctx.ui.toast('旋转至横屏即可体验封面矩阵');
          }
          return;
        }
        if (action === 'previewLandscapeCoverFlow') {
          if (!hasLandscapeStage) {
            ctx.ui.toast(`当前${platformLabel}未开放横屏舞台，已保留预设设置`);
            return;
          }
          // Preview only: do not overwrite defaultStage (default entry remains Studio).
          await savePrefs({ enableCoverFlow: true, activeUiTab: 'landscape' });
          if (typeof ctx.ui.previewLandscapeStage === 'function') ctx.ui.previewLandscapeStage('coverflow');
          else {
            ctx.ui.setLandscapeStage && ctx.ui.setLandscapeStage('coverflow');
            ctx.ui.toast('旋转至横屏即可体验 3D 封面墙');
          }
          return;
        }
        if (action === 'previewLandscapeClock') {
          if (!hasLandscapeStage) {
            ctx.ui.toast(`当前${platformLabel}未开放横屏舞台，已保留预设设置`);
            return;
          }
          // Preview only: default entry stays Studio; clock opens via previewLandscapeStage immediately or on next play.
          await savePrefs({ enableClock: true, activeUiTab: 'landscape' });
          if (hasCurrentTrack() && openClockNow()) {
            pendingClockOpen = false;
            ctx.ui.toast('正在进入黑胶时钟屏保');
          } else {
            pendingClockOpen = true;
            ctx.ui.toast('开始播放后自动进入黑胶时钟屏保');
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
            defaultStage: 'studio',
            activePanelTab: 'look',
          });
          ctx.ui.toast('已恢复默认设置');
          return;
        }
      },
    });
  },
});