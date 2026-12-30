/**
 * melune-folia (镜面画廊) — v3.6.1
 *
 * Official melune-ext/v1 full visual stage package:
 * 1) 竖版封面视界 (歌单 | 专辑 | 歌手球面蜂窝 | 在播队列)
 * 2) 14 个独立横屏皮肤舞台: 每套皮肤都通过 registerLandscapeStage 注册为真正的舞台
 *    （沉浸工作台 / 封面矩阵 / 3D 封面墙 / 黑胶时钟四类引擎），不再只是设置里的预设参数。
 * v3.6.1: skin button opens full-screen stage gallery overlay (hot / lyric / creative / collab
 *        sidebar + two-column preview cards with green selected check like QQ Music skin center),
 *        intercepting host [data-landscape-mode-switch] via DOM capture; panel look tab now uses
 *        2-column media-grid preview cards; 14 skin stages reference Folia Major / YesPlayMusic /
 *        MoeKoeMusic layouts and keep unique skin-* stage ids.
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

const PLUGIN_VERSION = '3.6.1';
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

const SKIN_CATEGORIES = [
  { id: 'hot', label: '热门', icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2c.6 3.2-1.7 5.2-3.4 7C6.8 10.9 6 12.7 6 14.5A6 6 0 0 0 18 14.5c0-2.3-1.2-4.1-2.5-5.6-.6.8-1.2 1.3-1.9 1.6.3-2.7-.3-6.1-1.6-8.5zm0 18a4 4 0 0 1-4-4c0-1.7 1-3.1 2.4-4.2.5 1.3 1.3 2.4 2.2 3.1.8-.9 1.6-1.8 2.1-2.9A4 4 0 0 1 16 16a4 4 0 0 1-4 4z"/></svg>' },
  { id: 'lyric', label: '歌词动效', icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l1.5 5.5L19 9l-5.5 1.5L12 16l-1.5-5.5L5 9l5.5-1.5L12 2zm7 11l.8 2.7L22 16.5l-2.2.8L19 20l-.8-2.7L16 16.5l2.2-.8L19 13zM5 14l.6 2.1L7.7 17l-2.1.9L5 20l-.6-2.1L2.3 17l2.1-.9L5 14z"/></svg>' },
  { id: 'creative', label: '创意', icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2L4 14h6l-1 8 9-12h-6l1-8z"/></svg>' },
  { id: 'collab', label: 'IP联名', icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.3-9.2C1.3 8.3 3.4 5 6.7 5c2 0 3.7 1.1 5.3 3 1.6-1.9 3.3-3 5.3-3 3.3 0 5.4 3.3 4 6.8C19.5 16.4 12 21 12 21z"/></svg>' },
];

const SKIN_GALLERY_META = {
  'coda-gallery': { category: 'hot', tag: '日白夜黑 · 镜面画廊', accent: '#34d399', bg: ['#17352b', '#07100d'], covers: ['#f2efe6', '#9dd9c5', '#263238', '#d7c7a3'] },
  'aurora-cinema': { category: 'hot', tag: '暗底极光 · 影院宽幅', accent: '#38bdf8', bg: ['#0c2540', '#050b14'], covers: ['#0ea5e9', '#7c3aed', '#f472b6', '#1e293b'] },
  'midnight-vinyl': { category: 'collab', tag: '黑胶唱片页 · 床头时钟', accent: '#c4b5fd', bg: ['#17122b', '#05040a'], covers: ['#312e81', '#111827', '#6d28d9', '#1f2937'] },
  'daylight-paper': { category: 'hot', tag: '日光留白 · 安静柔和', accent: '#b45309', bg: ['#f6f1e7', '#d9d0bf'], covers: ['#e7dcc5', '#b45309', '#faf6ec', '#7c6f5a'] },
  'neon-pulse': { category: 'hot', tag: '暗底高光 · 霓虹脉冲', accent: '#22d3ee', bg: ['#0b1b2a', '#020409'], covers: ['#06b6d4', '#ec4899', '#8b5cf6', '#0f172a'] },
  'studio-focus': { category: 'lyric', tag: '专辑聚焦 · 纯净无黑胶', accent: '#f97316', bg: ['#2a170c', '#0a0503'], covers: ['#f59e0b', '#7c2d12', '#fed7aa', '#1c1917'] },
  'yesplay-amber': { category: 'collab', tag: 'YesPlay 暖色 · 琥珀黑胶', accent: '#fbbf24', bg: ['#2b1d0f', '#0c0704'], covers: ['#d97706', '#78350f', '#fde68a', '#292524'] },
  'musicfree-tape': { category: 'collab', tag: '极简磁带 · 歌名底栏', accent: '#a3a3a3', bg: ['#1c1c1e', '#08080a'], covers: ['#52525b', '#27272a', '#a1a1aa', '#18181b'] },
  'folia-noir': { category: 'creative', tag: 'Noir 夜色 · 高对比', accent: '#e5e7eb', bg: ['#09090b', '#000000'], covers: ['#f4f4f5', '#27272a', '#a1a1aa', '#18181b'] },
  'imax-silver': { category: 'hot', tag: '宽银幕 · 柔对比居中', accent: '#60a5fa', bg: ['#1e293b', '#060a12'], covers: ['#94a3b8', '#1d4ed8', '#e2e8f0', '#334155'] },
  'ktv-stage': { category: 'lyric', tag: '投屏大字 · 歌词动效', accent: '#f43f5e', bg: ['#2a0a13', '#0a0204'], covers: ['#fb7185', '#be123c', '#fecdd3', '#1c1917'] },
  'jazz-bar': { category: 'lyric', tag: '暖光卡片 · 爵士吧台', accent: '#f59e0b', bg: ['#2a1a10', '#0b0604'], covers: ['#b45309', '#451a03', '#fcd34d', '#1c1917'] },
  'cyber-arcade': { category: 'creative', tag: '霓虹街机 · 极致紧凑', accent: '#a855f7', bg: ['#160b2d', '#030206'], covers: ['#a855f7', '#22d3ee', '#f472b6', '#111827'] },
  'daylight-pocket': { category: 'creative', tag: '日光小卡 · 轻盈省电', accent: '#047857', bg: ['#e9f7f1', '#c8e6d9'], covers: ['#a7f3d0', '#047857', '#ffffff', '#6b7280'] },
};

function skinMeta(skin) {
  const id = typeof skin === 'string' ? skin : skin && skin.id;
  return SKIN_GALLERY_META[id] || SKIN_GALLERY_META['coda-gallery'];
}

function skinCategoryLabel(catId) {
  const found = SKIN_CATEGORIES.find((c) => c.id === catId);
  return found ? found.label : '热门';
}

function skinsInCategory(catId) {
  return SKIN_STAGES.filter((s) => skinMeta(s).category === catId);
}

function previewSvgDataUrl(skin) {
  const meta = skinMeta(skin);
  const engine = skinEngine(skin);
  const c = meta.covers;
  const bg1 = meta.bg[0];
  const bg2 = meta.bg[1];
  const accent = meta.accent;
  let art = '';
  if (engine === 'coverflow-3d') {
    art = `<g transform="translate(240 130) rotate(-10 120 110)"><rect width="150" height="190" rx="16" fill="${c[2]}"/></g>`
      + `<g transform="translate(280 120) rotate(-4 120 110)"><rect width="165" height="200" rx="16" fill="${c[1]}"/></g>`
      + `<g transform="translate(220 110)"><rect width="190" height="220" rx="20" fill="${c[0]}" stroke="${accent}" stroke-width="4"/></g>`
      + `<rect x="140" y="360" width="240" height="12" rx="6" fill="${accent}" opacity="0.85"/>`;
  } else if (engine === 'folia-vinyl-clock') {
    art = `<circle cx="360" cy="235" r="95" fill="#0b0b0f" stroke="${accent}" stroke-width="5" opacity="0.95"/>`
      + `<circle cx="360" cy="235" r="36" fill="${c[0]}"/>`
      + `<circle cx="360" cy="235" r="8" fill="${accent}"/>`
      + `<text x="240" y="200" font-family="Arial, sans-serif" font-size="88" font-weight="800" fill="#ffffff" opacity="0.92">22:08</text>`
      + `<rect x="250" y="332" width="160" height="10" rx="5" fill="${accent}" opacity="0.8"/>`;
  } else if (engine === 'folia-canvas-mosaic') {
    const fills = [c[0], c[1], c[2], c[3], c[1], c[2]];
    for (let i = 0; i < 6; i += 1) {
      const col = i % 3;
      const row = Math.floor(i / 3);
      art += `<rect x="${132 + col * 126}" y="${150 + row * 126}" width="112" height="112" rx="14" fill="${fills[i]}" opacity="${i === 0 ? '1' : '0.92'}"/>`;
    }
    art += `<rect x="132" y="398" width="360" height="10" rx="5" fill="${accent}" opacity="0.8"/>`;
  } else {
    art = `<rect x="136" y="160" width="190" height="190" rx="20" fill="${c[0]}" stroke="${accent}" stroke-width="4"/>`
      + `<circle cx="231" cy="255" r="58" fill="${c[1]}" opacity="0.9"/>`
      + `<rect x="360" y="182" width="170" height="22" rx="11" fill="#ffffff" opacity="0.9"/>`
      + `<rect x="360" y="228" width="220" height="14" rx="7" fill="${accent}" opacity="0.9"/>`
      + `<rect x="360" y="262" width="150" height="14" rx="7" fill="#ffffff" opacity="0.45"/>`
      + `<rect x="360" y="296" width="190" height="14" rx="7" fill="#ffffff" opacity="0.28"/>`
      + `<circle cx="410" cy="372" r="18" fill="${accent}" opacity="0.9"/>`
      + `<rect x="446" y="362" width="110" height="12" rx="6" fill="#ffffff" opacity="0.55"/>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480">`
    + `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${bg1}"/><stop offset="1" stop-color="${bg2}"/></linearGradient></defs>`
    + `<rect width="640" height="480" fill="url(#g)"/>`
    + `<circle cx="590" cy="40" r="170" fill="${accent}" opacity="0.12"/>`
    + `<circle cx="40" cy="450" r="160" fill="${accent}" opacity="0.08"/>`
    + art + `</svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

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

    // ===================== 皮肤舞台选择界面（像音乐 App 的皮肤中心） =====================
    // The host 2.9.0 top-right "皮肤" button only cycles 4 engine slots (toggleMode).
    // Plugins share the WebView global scope, so we capture [data-landscape-mode-switch]
    // clicks in capture phase and open a full-screen two-column stage gallery with sidebar
    // categories (热门 / 歌词动效 / 创意 / IP联名), live CSS previews, green selected border
    // and a check badge. Selecting a card re-registers skin stages (selected first) and
    // calls the host preview API so the chosen skin stage is shown immediately.
    let pickerCategory = 'hot';
    let pickerOpen = false;
    let pickerHost = null;
    let pickerShadow = null;
    let pickerDocClick = null;
    let pickerKeyDown = null;
    const PICKER_GLOBAL_KEY = '__meluneFoliaSkinPicker_v1__';

    function skinPreviewHtml(skin) {
      const meta = skinMeta(skin);
      const engine = skinEngine(skin);
      const c = meta.covers;
      const vars = `--accent:${meta.accent};--bg1:${meta.bg[0]};--bg2:${meta.bg[1]};--c0:${c[0]};--c1:${c[1]};--c2:${c[2]};--c3:${c[3]}`;
      if (engine === 'coverflow-3d') {
        return `<div class="pv pv-cover" style="${vars}"><i class="cf cf4"></i><i class="cf cf3"></i><i class="cf cf2"></i><i class="cf cf1"></i><span class="pv-line"></span></div>`;
      }
      if (engine === 'folia-vinyl-clock') {
        return `<div class="pv pv-clock" style="${vars}"><div class="ck-time">22:08</div><div class="ck-vinyl"></div><div class="ck-song"></div></div>`;
      }
      if (engine === 'folia-canvas-mosaic') {
        return `<div class="pv pv-mosaic" style="${vars}"><div class="mz-grid"><i></i><i></i><i></i><i></i><i></i><i></i></div><span class="pv-line"></span></div>`;
      }
      return `<div class="pv pv-studio" style="${vars}"><div class="st-cover"></div><div class="st-lyrics"><b></b><b class="on"></b><b></b><b></b></div><div class="st-controls"><i></i><i class="play"></i><i></i></div></div>`;
    }

    function pickerCss() {
      return `
        :host { all: initial; }
        * { box-sizing: border-box; }
        .wrap { position: fixed; inset: 0; z-index: 2147483000; display: flex; align-items: center; justify-content: center;
          background: rgba(5,5,7,.9); -webkit-backdrop-filter: blur(18px); backdrop-filter: blur(18px); padding: 22px;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif; color: #fff; }
        .panel { width: min(1180px, 96vw); height: min(720px, 92vh); background: #0f0f12; border: 1px solid rgba(255,255,255,.08);
          border-radius: 28px; display: flex; overflow: hidden; box-shadow: 0 30px 90px rgba(0,0,0,.62); }
        .rail { width: 118px; flex: 0 0 118px; padding: 28px 10px; display: flex; flex-direction: column; gap: 12px;
          align-items: center; background: rgba(255,255,255,.025); }
        .cat { width: 92px; padding: 13px 4px; border-radius: 16px; background: transparent; border: 0; color: rgba(255,255,255,.58);
          display: flex; flex-direction: column; align-items: center; gap: 7px; font-size: 12.5px; font-weight: 600; cursor: pointer;
          font-family: inherit; transition: color .16s ease, background .16s ease, transform .16s ease; }
        .cat:hover { color: #fff; transform: translateY(-1px); }
        .cat svg { width: 24px; height: 24px; fill: currentColor; display: block; }
        .cat.active { color: #2ee673; background: rgba(46,230,115,.09); }
        .main { flex: 1; min-width: 0; padding: 28px 30px 22px; display: flex; flex-direction: column; }
        .head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; margin-bottom: 18px; flex: 0 0 auto; }
        .title { font-size: 24px; line-height: 1.2; font-weight: 800; letter-spacing: -.02em; }
        .hint { margin-top: 5px; font-size: 12.5px; color: rgba(255,255,255,.42); }
        .close { width: 44px; height: 44px; border-radius: 50%; border: 0; background: rgba(255,255,255,.1); color: #fff;
          font-size: 26px; line-height: 40px; font-weight: 300; cursor: pointer; flex: 0 0 auto; font-family: inherit; transition: background .16s ease; }
        .close:hover { background: rgba(255,255,255,.18); }
        .grid { flex: 1; min-height: 0; overflow-y: auto; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 18px 20px; align-content: start; padding: 2px 6px 8px 2px; overscroll-behavior: contain; }
        .grid::-webkit-scrollbar { width: 6px; }
        .grid::-webkit-scrollbar-thumb { background: rgba(255,255,255,.18); border-radius: 99px; }
        .card { position: relative; border: 0; background: transparent; color: inherit; padding: 0; text-align: left;
          cursor: pointer; font-family: inherit; min-width: 0; }
        .thumb { position: relative; width: 100%; padding-top: 56.25%; border-radius: 20px; overflow: hidden;
          border: 2px solid rgba(255,255,255,.09); background: #17171b; box-shadow: 0 10px 28px rgba(0,0,0,.25);
          transition: transform .18s ease, border-color .18s ease, box-shadow .18s ease; }
        .card:hover .thumb { transform: translateY(-2px); border-color: rgba(255,255,255,.22); }
        .card.selected .thumb { border-color: #2ee673; box-shadow: 0 0 0 2px rgba(46,230,115,.22), 0 14px 40px rgba(46,230,115,.17); }
        .check { position: absolute; right: 12px; bottom: 12px; z-index: 20; width: 34px; height: 34px; border-radius: 50%;
          background: #18b85a; box-shadow: 0 5px 16px rgba(0,0,0,.4); display: none; align-items: center; justify-content: center; }
        .card.selected .check { display: flex; }
        .check svg { width: 19px; height: 19px; stroke: #fff; stroke-width: 3; fill: none; stroke-linecap: round; stroke-linejoin: round; }
        .label { margin-top: 10px; padding: 0 2px; font-size: 16.5px; line-height: 1.25; font-weight: 750;
          white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .sub { margin-top: 3px; padding: 0 2px; font-size: 12px; color: rgba(255,255,255,.42);
          white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .pv { position: absolute; inset: 0; background: linear-gradient(135deg, var(--bg1), var(--bg2)); overflow: hidden; }
        .pv::after { content: ''; position: absolute; width: 58%; padding-top: 58%; right: -12%; top: -20%; border-radius: 50%;
          background: var(--accent); opacity: .13; pointer-events: none; }
        .pv-line { position: absolute; left: 40%; bottom: 9%; width: 20%; height: 3.2%; min-height: 4px; border-radius: 99px;
          background: rgba(255,255,255,.82); }
        .cf { position: absolute; display: block; border-radius: 12%; background: linear-gradient(145deg, var(--c1), #111);
          border: 1px solid rgba(255,255,255,.18); box-shadow: 0 10px 22px rgba(0,0,0,.35); }
        .cf1 { left: 28%; top: 18%; width: 28%; height: 54%; background: linear-gradient(145deg, var(--c0), #17171a);
          border: 2px solid var(--accent); z-index: 4; }
        .cf2 { left: 53%; top: 23%; width: 18%; height: 46%; transform: rotate(5deg); z-index: 3; background: linear-gradient(145deg, var(--c1), #111); }
        .cf3 { left: 69%; top: 27%; width: 14%; height: 39%; transform: rotate(8deg); z-index: 2; background: linear-gradient(145deg, var(--c2), #111); }
        .cf4 { left: 81%; top: 31%; width: 11%; height: 32%; transform: rotate(10deg); z-index: 1; opacity: .85; background: linear-gradient(145deg, var(--c3), #111); }
        .st-cover { position: absolute; left: 10%; top: 18%; width: 25%; height: 62%; border-radius: 12%;
          background: linear-gradient(145deg, var(--c0), var(--c1)); border: 2px solid rgba(255,255,255,.22);
          box-shadow: 0 9px 22px rgba(0,0,0,.35); }
        .st-lyrics { position: absolute; left: 43%; right: 8%; top: 22%; height: 58%; display: flex; flex-direction: column;
          justify-content: center; gap: 8%; }
        .st-lyrics b { display: block; height: 10%; border-radius: 99px; background: rgba(255,255,255,.3); width: 76%; }
        .st-lyrics b.on { background: var(--accent); width: 94%; height: 13%; box-shadow: 0 0 18px var(--accent); }
        .st-controls { position: absolute; left: 45%; bottom: 8%; display: flex; align-items: center; gap: 14px; }
        .st-controls i { display: block; width: 16px; height: 16px; border-radius: 50%; background: rgba(255,255,255,.28); }
        .st-controls i.play { width: 28px; height: 28px; background: var(--accent); box-shadow: 0 0 18px var(--accent); }
        .mz-grid { position: absolute; left: 9%; right: 9%; top: 12%; bottom: 23%; display: grid;
          grid-template-columns: repeat(3, 1fr); grid-template-rows: repeat(2, 1fr); gap: 4%; }
        .mz-grid i { display: block; border-radius: 14%; background: linear-gradient(145deg, var(--c0), #111); }
        .mz-grid i:nth-child(2) { background: linear-gradient(145deg, var(--c1), #111); }
        .mz-grid i:nth-child(3) { background: linear-gradient(145deg, var(--c2), #111); }
        .mz-grid i:nth-child(4) { background: linear-gradient(145deg, var(--c3), #111); }
        .mz-grid i:nth-child(5) { background: linear-gradient(145deg, var(--c1), #111); }
        .mz-grid i:nth-child(6) { background: linear-gradient(145deg, var(--c2), #111); }
        .ck-time { position: absolute; left: 0; right: 0; top: 20%; text-align: center; font-size: 42px; line-height: 1;
          font-weight: 800; letter-spacing: .04em; color: #fff; opacity: .92; text-shadow: 0 2px 18px rgba(0,0,0,.4); }
        .ck-vinyl { position: absolute; left: 11%; bottom: 10%; width: 20%; padding-top: 20%; border-radius: 50%;
          background: radial-gradient(circle at 50% 50%, var(--c0) 0 21%, #0a0a0d 22% 100%);
          border: 2px solid rgba(255,255,255,.2); box-shadow: 0 8px 20px rgba(0,0,0,.4); }
        .ck-song { position: absolute; left: 38%; bottom: 14%; width: 42%; height: 5%; min-height: 5px; border-radius: 99px;
          background: rgba(255,255,255,.52); }
        @media (max-width: 760px) {
          .wrap { padding: 0; }
          .panel { width: 100vw; height: 100vh; max-width: none; max-height: none; border-radius: 0; flex-direction: column; }
          .rail { width: 100%; flex: 0 0 auto; flex-direction: row; padding: 10px 12px; gap: 6px; overflow-x: auto;
            border-bottom: 1px solid rgba(255,255,255,.07); }
          .cat { width: auto; flex: 0 0 auto; flex-direction: row; padding: 9px 13px; gap: 6px; font-size: 12px; }
          .cat svg { width: 17px; height: 17px; }
          .main { padding: 16px 16px 12px; }
          .title { font-size: 21px; }
          .close { width: 38px; height: 38px; font-size: 22px; line-height: 34px; }
          .grid { grid-template-columns: 1fr; gap: 15px; }
          .label { font-size: 15px; }
        }
      `;
    }

    function closePicker() {
      pickerOpen = false;
      if (pickerHost && pickerHost.style) pickerHost.style.display = 'none';
    }

    function renderPicker() {
      if (!pickerShadow) return;
      const curSkinId = resolveSkinState(prefs).id;
      const list = skinsInCategory(pickerCategory);
      const cards = list.map((skin) => {
        const meta = skinMeta(skin);
        const selected = skin.id === curSkinId;
        return `<button type="button" class="card${selected ? ' selected' : ''}" data-skin-id="${skin.id}">
          <div class="thumb">${skinPreviewHtml(skin)}<span class="check"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span></div>
          <div class="label">${skin.label}</div>
          <div class="sub">${engineLabel(skinEngine(skin))} · ${meta.tag}</div>
        </button>`;
      }).join('');
      const cats = SKIN_CATEGORIES.map((cat) =>
        `<button type="button" class="cat${cat.id === pickerCategory ? ' active' : ''}" data-cat="${cat.id}">${cat.icon}<span>${cat.label}</span></button>`
      ).join('');
      pickerShadow.innerHTML = `<style>${pickerCss()}</style>
        <div class="wrap" data-picker-backdrop="1">
          <div class="panel" role="dialog" aria-modal="true" aria-label="镜面画廊皮肤舞台">
            <div class="rail">${cats}</div>
            <div class="main">
              <div class="head">
                <div>
                  <div class="title">${skinCategoryLabel(pickerCategory)}</div>
                  <div class="hint">镜面画廊 · ${SKIN_STAGES.length} 个独立皮肤舞台 · 当前 ${getSkin(curSkinId).label}</div>
                </div>
                <button type="button" class="close" data-close-picker="1" aria-label="关闭">×</button>
              </div>
              <div class="grid">${cards}</div>
            </div>
          </div>
        </div>`;
    }

    async function pickSkinFromOverlay(skin) {
      closePicker();
      const engine = skinEngine(skin);
      if (!skinCategoryEnabled(prefs, engine)) {
        const keyByEngine = {
          'landscape-studio': 'enableStudio',
          'folia-canvas-mosaic': 'enableMosaic',
          'coverflow-3d': 'enableCoverFlow',
          'folia-vinyl-clock': 'enableClock',
        };
        await savePrefs({ [keyByEngine[engine]]: true });
      }
      let result = await activateSkinStage(skin, true);
      if (result === 'saved' && hasLandscapeStage && engine !== 'folia-vinyl-clock') {
        if (previewLegacyStage(engine)) result = 'preview';
      }
      if (ctx.ui && typeof ctx.ui.toast === 'function') {
        if (result === 'preview') ctx.ui.toast(`已切换到皮肤舞台：${skin.label}`);
        else if (result === 'pending-clock') ctx.ui.toast(`已选择：${skin.label}，开始播放后进入黑胶时钟`);
        else ctx.ui.toast(`已选择皮肤舞台：${skin.label}`);
      }
    }

    function onPickerShadowClick(ev) {
      const target = ev && ev.target;
      if (!target) return;
      function closest(sel) {
        try {
          return target.closest ? target.closest(sel) : null;
        } catch {
          return null;
        }
      }
      if (closest('[data-close-picker]')) {
        closePicker();
        return;
      }
      const wrap = closest('.wrap');
      if (wrap && wrap === target) {
        closePicker();
        return;
      }
      const catEl = closest('[data-cat]');
      if (catEl) {
        const id = String(catEl.getAttribute('data-cat') || 'hot');
        if (SKIN_CATEGORIES.some((c) => c.id === id)) {
          pickerCategory = id;
          renderPicker();
        }
        return;
      }
      const skinEl = closest('[data-skin-id]');
      if (skinEl) {
        const skin = getSkin(String(skinEl.getAttribute('data-skin-id') || 'coda-gallery'));
        pickSkinFromOverlay(skin);
      }
    }

    function ensurePickerHost() {
      if (typeof document === 'undefined' || !document || typeof document.createElement !== 'function') return false;
      if (pickerHost) return true;
      const host = document.createElement('div');
      host.id = 'melune-folia-skin-picker-host';
      host.style.position = 'fixed';
      host.style.inset = '0';
      host.style.zIndex = '2147483000';
      host.style.display = 'none';
      const shadow = typeof host.attachShadow === 'function' ? host.attachShadow({ mode: 'open' }) : host;
      shadow.addEventListener('click', onPickerShadowClick);
      const parent = document.body || document.documentElement;
      if (!parent || typeof parent.appendChild !== 'function') return false;
      parent.appendChild(host);
      pickerHost = host;
      pickerShadow = shadow;
      return true;
    }

    function openPicker() {
      if (!hasLandscapeStage) {
        if (ctx.ui && typeof ctx.ui.toast === 'function') ctx.ui.toast(`当前${platformLabel}未开放横屏舞台`);
        return;
      }
      if (!ensurePickerHost()) {
        if (ctx.ui && typeof ctx.ui.toast === 'function') ctx.ui.toast('当前环境不支持皮肤舞台浮层，请在面板外观页切换皮肤舞台');
        return;
      }
      const curMeta = skinMeta(getSkin(resolveSkinState(prefs).id));
      pickerCategory = curMeta.category || 'hot';
      pickerHost.style.display = 'block';
      pickerOpen = true;
      renderPicker();
    }

    function cleanupPickerHooks() {
      try {
        if (pickerDocClick && typeof document !== 'undefined' && document.removeEventListener) {
          document.removeEventListener('click', pickerDocClick, true);
        }
      } catch {}
      try {
        if (pickerKeyDown && typeof document !== 'undefined' && document.removeEventListener) {
          document.removeEventListener('keydown', pickerKeyDown, true);
        }
      } catch {}
      try {
        if (pickerHost && pickerHost.parentNode && typeof pickerHost.parentNode.removeChild === 'function') {
          pickerHost.parentNode.removeChild(pickerHost);
        }
      } catch {}
      pickerHost = null;
      pickerShadow = null;
      pickerOpen = false;
      pickerDocClick = null;
      pickerKeyDown = null;
    }

    if (typeof document !== 'undefined' && document && typeof document.addEventListener === 'function') {
      try {
        if (typeof window !== 'undefined' && window && window[PICKER_GLOBAL_KEY] && typeof window[PICKER_GLOBAL_KEY].cleanup === 'function') {
          window[PICKER_GLOBAL_KEY].cleanup();
        }
      } catch {}
      pickerDocClick = (ev) => {
        if (!ev || !ev.target) return;
        let trigger = null;
        try {
          trigger = ev.target.closest ? ev.target.closest('[data-landscape-mode-switch]') : null;
        } catch {}
        if (!trigger) return;
        if (!hasLandscapeStage) return;
        try {
          if (typeof ev.preventDefault === 'function') ev.preventDefault();
          if (typeof ev.stopPropagation === 'function') ev.stopPropagation();
          if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
        } catch {}
        openPicker();
      };
      pickerKeyDown = (ev) => {
        if (ev && ev.key === 'Escape' && pickerOpen) {
          try {
            if (typeof ev.preventDefault === 'function') ev.preventDefault();
            if (typeof ev.stopPropagation === 'function') ev.stopPropagation();
          } catch {}
          closePicker();
        }
      };
      try {
        document.addEventListener('click', pickerDocClick, true);
        document.addEventListener('keydown', pickerKeyDown, true);
        if (typeof window !== 'undefined' && window) {
          window[PICKER_GLOBAL_KEY] = { cleanup: cleanupPickerHooks, open: openPicker, close: closePicker };
        }
      } catch {}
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
              id: 'open-skin-picker',
              label: '皮肤舞台',
              action: 'openSkinPicker',
              variant: 'primary',
              disabled: !hasLandscapeStage,
            },
            {
              id: 'quick-current-skin',
              label: '进入当前皮肤',
              action: 'previewSelectedSkin',
              variant: 'secondary',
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
          text: '进入横屏后点右上角「皮肤」按钮即可打开全屏皮肤舞台选择界面：左侧「热门 / 歌词动效 / 创意 / IP联名」分类，右侧双列带实时样式预览卡片，绿色描边与对勾标示当前舞台；14 套皮肤已全部注册为独立舞台（沉浸 / 矩阵 / 3D / 时钟四类引擎），点选任意皮肤会直接切换对应舞台并永久记住。',
        },
        {
          type: 'media-grid',
          title: '皮肤舞台 · 14 个独立舞台（点选即切换并永久记住）',
          columns: 2,
          items: SKIN_STAGES.map((p) => {
            const meta = skinMeta(p);
            return {
              id: `skin-${p.id}`,
              title: p.label,
              subtitle: `${engineLabel(skinEngine(p))} · ${meta.tag}`,
              badge: curSkinId === p.id ? '使用中' : skinCategoryLabel(meta.category),
              coverUrl: previewSvgDataUrl(p),
              placeholderColor: `linear-gradient(135deg, ${meta.bg[0]}, ${meta.bg[1]})`,
              action: 'selectSkinStage',
              payload: { id: p.id },
            };
          }),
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
          text: '14 套皮肤全部注册为独立横屏皮肤舞台（registerLandscapeStage），参考 Folia Major / YesPlayMusic / MoeKoeMusic 设计；右上角「皮肤」按钮打开全屏舞台选择界面（热门 / 歌词动效 / 创意 / IP联名分类 + 双列预览卡片 + 绿色选中对勾）；默认选中 Coda 画廊舞台，存储升级 folia.prefs.v8 自动迁移旧参数。',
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
        if (action === 'openSkinPicker') {
          openPicker();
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