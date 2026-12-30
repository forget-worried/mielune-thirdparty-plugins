/**
 * melune-folia (镜面画廊) — v3.6.9
 *
 * Official melune-ext/v1 full visual stage package:
 * 1) 竖版封面视界 (歌单 | 专辑 | 歌手球面蜂窝 | 在播队列)
 * 2) 14 个全新专属横屏皮肤舞台：全部推翻重做为棱镜舞台 / 绒光晨曦 / 暗房胶片 /
 *    玻璃轨道 / 黑白社论 / 流光 K 歌 / 专注舱 / 蓝调午夜 / 像素街机 / 纸感花园 /
 *    全息电台 / 琥珀 Hi-Fi / 磁带倒带 / 极光放映厅，每套带独立插画与专属参数。
 * v3.6.9: 默认分类补齐宿主原生矩阵引擎 / 3D 引擎 / 时钟屏保；14 套舞台动效整段删除重写，
 *         取消与音乐脱节的慢速 CSS 动画，改为逐帧真实频谱 + 鼓点直接驱动图形；共享频谱地屏。
 * v3.6.8: 全新音乐律动视觉引擎 + 舞台卡面预览 + 默认舞台 —— 删除旧版静态渐变动画，
 *        改为独立 FX 动效层：动态径向频谱画布（64 条频谱柱 + 波形环 + 鼓点冲击波 + 粒子）、
 *        逐频段均衡器（--fs-b0..15）与 14 套舞台专属动态图形（棱镜碎片 / 晨曦日轮 / 胶片齿孔 /
 *        玻璃轨道 / 杂志大字 / K 歌聚光与均衡器 / 专注呼吸环 / 爵士烟雾音符 / 像素天空线 /
 *        纸感花瓣 / 全息雷达扫描 / 琥珀 VU 表 / 磁带卷盘 / 极光绸带放映）；全部由真实音频驱动；
 *        画廊卡片改为完整横屏舞台卡面（封面 + 标题歌词 + 进度条 + HUD 微缩预览）；
 *        左侧导航新增首位「默认」分类：默认舞台不加载任何皮肤主题 / FX / 律动，恢复宿主原生界面。
 * v3.6.7: 性能与音乐律动重做 —— 全面改用 GPU 合成属性（transform / opacity）驱动舞台动画，
 *        移除全屏背景位移重绘与封面滤镜逐帧重绘；为全部舞台加入随真实音频包络起伏的
 *        封面光晕 / 环形频谱 / 封面弹跳（--fs-pulse / --fs-energy / --fs-bass / --fs-mid / --fs-high）；
 *        音频读取兼容 Pinia ref 解包与多挂载点探测，新增低频鼓点检测（快速起音 + 慢衰减）；
 *        皮肤画廊缓存样式与骨架、移除 backdrop-filter 模糊、切分类只更新卡片网格，打开画廊时
 *        暂停舞台动画与音频循环，彻底解决舞台下拉卡顿。
 * v3.6.6: 全部 14 套舞台动画大修 —— 棱镜折光、绒光晨曦、暗房胶片、玻璃轨道、黑白社论、
 *        像素街机、纸感花园、全息电台、琥珀 Hi-Fi、磁带倒带、极光放映厅各自新增专属环境动画层
 *        （旋转棱镜光、晨雾呼吸、胶片扫描、轨道环转、社论光带、街机扫描线、纸感漂浮、全息雷达、
 *        琥珀灯丝暖光、磁带卷盘、极光绸带），封面加入缓慢推近 / 光扫 / 漂浮；全部 14 套共享
 *        真实 audioEnergy + audioSpectrum 驱动变量，随旋律 / 鼓点 / 高频自然起伏，暂停归零。
 * v3.6.5: 律动舞台背景改为真实音频频谱驱动 —— 从宿主 Vue/Pinia 播放器 store 读取
 *        audioEnergy + 16 段 audioSpectrum（桌面 Rust 引擎 / iOS 实时频段），用低频、中频、
 *        高频与真实响度瞬时变化分别驱动背景脉冲、扫光亮度、能量环缩放与暖光呼吸，
 *        不再用固定 BPM 假节拍；无频谱数据时退回柔和环境呼吸（不再错拍）。
 * v3.6.4: 律动分类舞台（流光 K 歌 / 专注舱 / 蓝调午夜）背景装饰层改为随播放状态驱动的动态氛围：
 *        karaoke-bloom 流光扫过 + 旋转光束、focus-pod 能量环呼吸、midnight-jazz 暖光漂移 + 旋转放射光；
 *        监听 ctx.player.isPlaying() 与宿主播放进度节拍，播放时启动、暂停时冻结，避免"背景不动"。
 * v3.6.3: clock stage persistence fix — syncHostDefaultStage now writes the clock legacy mode and
 *        watches [data-orientation-stage][data-landscape-mode] to re-enter the chosen skin when the
 *        host resets default mode after exiting landscape (host bridge refuses 'clock' in old builds);
 *        every skin now has its own DOM/CSS theme layer (background, layout split, cover shape,
 *        typography, HUD tint, canvas filter, art-style enforcement) instead of only changing options;
 *        gallery left nav renamed to 经典 / 律动 / 趣玩 / 怀旧 and the picker chrome now follows the
 *        currently selected skin (accent / background / selected ring / glow).
 * v3.6.2: gallery overlay short left nav + 14 skin-* stages with dedicated SVG art previews; panel
 *        removes media-grid/button-row (fixing blank panel on older hosts); prefs v9 migration.
 * v3.6.1: skin button opens full-screen stage gallery overlay; host click intercepted via capture.
 * v3.6.0: prefs promoted to 14 registered landscape stages with unique stage ids.
 * v3.5.4: player.control permission declared and guarded; mobile defaults to landscape entry.
 */

const PLUGIN_VERSION = '3.6.9';
const STORAGE_KEY = 'folia.prefs.v9';
const LEGACY_KEY_V8 = 'folia.prefs.v8';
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
    id: 'prism-stage',
    label: '棱镜舞台',
    title: '棱镜舞台',
    source: '参考 Folia Major 镜面光路与 YesPlayMusic 宽幅封面',
    desc: '棱镜折光主视觉、宽幅大卡、高对比高光，随主题在日白与夜黑之间翻转。',
    values: {
      coverFlowStyle: 'coda', coverFlowScale: 'large', coverFlowSpread: 'wide',
      showVinyl: true, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: true, gravityStrength: 'normal', gravityScroll: true, gravityScrollSensitivity: 'normal',
      mosaicDensity: 'auto', tileGap: 2, showTileCaptions: false, clockStyle: 'vinyl-desk', clockShowSeconds: false,
    },
  },
  {
    id: 'velvet-dawn',
    label: '绒光晨曦',
    title: '绒光晨曦',
    source: '参考 MoeKoeMusic 暖阳渐变与 Folia Major Daylight',
    desc: '暖橙晨雾、标准宽幅、柔和对比与轻量倾斜，适合清晨第一首歌。',
    values: {
      coverFlowStyle: 'coda', coverFlowScale: 'standard', coverFlowSpread: 'wide',
      showVinyl: false, rimGlow: false, highlightGlow: true, contrast: 'soft',
      gravityParallax: true, gravityStrength: 'subtle', gravityScroll: true, gravityScrollSensitivity: 'gentle',
      mosaicDensity: 'spacious', tileGap: 2, showTileCaptions: true, clockStyle: 'standby', clockShowSeconds: false,
    },
  },
  {
    id: 'noir-frame',
    label: '暗房胶片',
    title: '暗房胶片',
    source: '参考 Folia Major Noir 黑白胶片与 YesPlayMusic 暗色网格',
    desc: '暗房黑白胶片、零缝紧凑矩阵、高对比无底栏，画面像一整张底片。',
    values: {
      coverFlowStyle: 'coda', coverFlowScale: 'compact', coverFlowSpread: 'compact',
      showVinyl: false, rimGlow: true, highlightGlow: false, contrast: 'high',
      gravityParallax: false, gravityStrength: 'subtle', gravityScroll: false, gravityScrollSensitivity: 'gentle',
      mosaicDensity: 'compact', tileGap: 0, showTileCaptions: false, clockStyle: 'minimal', clockShowSeconds: false,
    },
  },
  {
    id: 'glass-orbit',
    label: '玻璃轨道',
    title: '玻璃轨道',
    source: '参考 MusicFree 沉浸高光与 YesPlayMusic 3D 卡片',
    desc: '玻璃质感轨道卡片、紧凑主卡与敏捷视差，切歌像卫星入轨。',
    values: {
      coverFlowStyle: 'aurora', coverFlowScale: 'compact', coverFlowSpread: 'wide',
      showVinyl: true, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: true, gravityStrength: 'vivid', gravityScroll: true, gravityScrollSensitivity: 'brisk',
      mosaicDensity: 'auto', tileGap: 2, showTileCaptions: false, clockStyle: 'minimal', clockShowSeconds: true,
    },
  },
  {
    id: 'mono-editorial',
    label: '黑白社论',
    title: '黑白社论',
    source: '参考 MoeKoeMusic 杂志排版与 Folia Major 留白网格',
    desc: '杂志式黑白留白、宽松矩阵与歌名底栏，安静耐看。',
    values: {
      coverFlowStyle: 'coda', coverFlowScale: 'standard', coverFlowSpread: 'wide',
      showVinyl: false, rimGlow: false, highlightGlow: false, contrast: 'soft',
      gravityParallax: true, gravityStrength: 'subtle', gravityScroll: false, gravityScrollSensitivity: 'gentle',
      mosaicDensity: 'spacious', tileGap: 6, showTileCaptions: true, clockStyle: 'standby', clockShowSeconds: false,
    },
  },
  {
    id: 'karaoke-bloom',
    label: '流光 K 歌',
    title: '流光 K 歌',
    source: '参考 MusicFree 投屏大字与 MoeKoeMusic 歌词高亮',
    desc: '投屏大字歌词、流光高亮扫过，关闭重力更稳更清晰。',
    values: {
      coverFlowStyle: 'coda', coverFlowScale: 'large', coverFlowSpread: 'wide',
      showVinyl: false, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: false, gravityStrength: 'normal', gravityScroll: false, gravityScrollSensitivity: 'normal',
      mosaicDensity: 'spacious', tileGap: 6, showTileCaptions: true, clockStyle: 'standby', clockShowSeconds: true,
    },
  },
  {
    id: 'focus-pod',
    label: '专注舱',
    title: '专注舱',
    source: '参考 YesPlayMusic 专辑聚焦与 MoeKoeMusic 极简播放页',
    desc: '紧凑卡片、纯净无黑胶、弱倾斜，只留下封面与歌词。',
    values: {
      coverFlowStyle: 'coda', coverFlowScale: 'compact', coverFlowSpread: 'compact',
      showVinyl: false, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: true, gravityStrength: 'subtle', gravityScroll: false, gravityScrollSensitivity: 'gentle',
      mosaicDensity: 'spacious', tileGap: 6, showTileCaptions: false, clockStyle: 'standby', clockShowSeconds: false,
    },
  },
  {
    id: 'midnight-jazz',
    label: '蓝调午夜',
    title: '蓝调午夜',
    source: '参考 YesPlayMusic 黑胶唱片页与爵士吧台暖光',
    desc: '黑胶唱片与蓝调时钟同屏，标准卡片、柔对比、显示秒钟。',
    values: {
      coverFlowStyle: 'aurora', coverFlowScale: 'standard', coverFlowSpread: 'compact',
      showVinyl: true, rimGlow: false, highlightGlow: false, contrast: 'soft',
      gravityParallax: true, gravityStrength: 'subtle', gravityScroll: true, gravityScrollSensitivity: 'gentle',
      mosaicDensity: 'compact', tileGap: 2, showTileCaptions: true, clockStyle: 'vinyl-desk', clockShowSeconds: true,
    },
  },
  {
    id: 'pixel-arcade',
    label: '像素街机',
    title: '像素街机',
    source: '参考 MusicFree 霓虹街机与 Folia Major 暗夜高光',
    desc: '像素霓虹卡片、极致紧凑扇面、敏捷视差与秒级街机时钟。',
    values: {
      coverFlowStyle: 'aurora', coverFlowScale: 'compact', coverFlowSpread: 'compact',
      showVinyl: true, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: true, gravityStrength: 'vivid', gravityScroll: true, gravityScrollSensitivity: 'brisk',
      mosaicDensity: 'compact', tileGap: 0, showTileCaptions: false, clockStyle: 'minimal', clockShowSeconds: true,
    },
  },
  {
    id: 'paper-bloom',
    label: '纸感花园',
    title: '纸感花园',
    source: '参考 Folia Major Daylight 纸感与 MoeKoeMusic 柔和卡片',
    desc: '纸感花园配色、宽松留白矩阵与歌名底栏，轻盈不刺眼。',
    values: {
      coverFlowStyle: 'coda', coverFlowScale: 'large', coverFlowSpread: 'wide',
      showVinyl: false, rimGlow: false, highlightGlow: false, contrast: 'soft',
      gravityParallax: true, gravityStrength: 'normal', gravityScroll: true, gravityScrollSensitivity: 'normal',
      mosaicDensity: 'spacious', tileGap: 6, showTileCaptions: true, clockStyle: 'standby', clockShowSeconds: false,
    },
  },
  {
    id: 'hologram-radio',
    label: '全息电台',
    title: '全息电台',
    source: '参考 MoeKoeMusic 电台波形与 YesPlayMusic 极简时钟',
    desc: '全息电台波形叠加极简大字时钟，暗底高光、秒钟跳动。',
    values: {
      coverFlowStyle: 'aurora', coverFlowScale: 'compact', coverFlowSpread: 'wide',
      showVinyl: true, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: true, gravityStrength: 'normal', gravityScroll: false, gravityScrollSensitivity: 'normal',
      mosaicDensity: 'auto', tileGap: 0, showTileCaptions: false, clockStyle: 'minimal', clockShowSeconds: true,
    },
  },
  {
    id: 'amber-hifi',
    label: '琥珀 Hi-Fi',
    title: '琥珀 Hi-Fi',
    source: '参考 YesPlayMusic 暖色播放页与 MoeKoeMusic 复古器材',
    desc: '琥珀暖光与复古功放刻度，柔和矩阵、歌名底栏、宽缝呼吸感。',
    values: {
      coverFlowStyle: 'coda', coverFlowScale: 'standard', coverFlowSpread: 'wide',
      showVinyl: true, rimGlow: false, highlightGlow: false, contrast: 'soft',
      gravityParallax: true, gravityStrength: 'subtle', gravityScroll: true, gravityScrollSensitivity: 'gentle',
      mosaicDensity: 'spacious', tileGap: 6, showTileCaptions: true, clockStyle: 'vinyl-desk', clockShowSeconds: false,
    },
  },
  {
    id: 'cassette-rewind',
    label: '磁带倒带',
    title: '磁带倒带',
    source: '参考 MusicFree 极简磁带与 MoeKoeMusic 复古卡带',
    desc: '双卷盘磁带界面、无缝暗底矩阵、歌名底栏与柔和对比。',
    values: {
      coverFlowStyle: 'aurora', coverFlowScale: 'compact', coverFlowSpread: 'wide',
      showVinyl: false, rimGlow: true, highlightGlow: false, contrast: 'soft',
      gravityParallax: true, gravityStrength: 'normal', gravityScroll: true, gravityScrollSensitivity: 'normal',
      mosaicDensity: 'auto', tileGap: 0, showTileCaptions: true, clockStyle: 'minimal', clockShowSeconds: false,
    },
  },
  {
    id: 'aurora-screening',
    label: '极光放映厅',
    title: '极光放映厅',
    source: '参考 YesPlayMusic 沉浸放映页与 Folia Major 极光影院',
    desc: '极光幕布大卡宽幅、强视差与高光扫光，像一场私人放映。',
    values: {
      coverFlowStyle: 'aurora', coverFlowScale: 'large', coverFlowSpread: 'wide',
      showVinyl: true, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: true, gravityStrength: 'vivid', gravityScroll: true, gravityScrollSensitivity: 'brisk',
      mosaicDensity: 'spacious', tileGap: 6, showTileCaptions: false, clockStyle: 'standby', clockShowSeconds: false,
    },
  },
  {
    id: 'default',
    label: '默认舞台',
    title: '默认舞台',
    source: '宿主原生横屏沉浸台（无任何特效）',
    desc: '不加载任何皮肤主题、光晕与动画特效，完全恢复宿主原本的横屏界面。',
    values: {
      coverFlowStyle: 'coda', coverFlowScale: 'large', coverFlowSpread: 'wide',
      showVinyl: true, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: true, gravityStrength: 'normal', gravityScroll: true, gravityScrollSensitivity: 'normal',
      mosaicDensity: 'auto', tileGap: 2, showTileCaptions: false, clockStyle: 'vinyl-desk', clockShowSeconds: false,
    },
  },
];

// 默认分类中的宿主原生效果（不加载任何皮肤主题 / FX 动效），与图片中的矩阵引擎 / 3D 引擎 / 时钟屏保一致。
const NATIVE_STAGES = [
  {
    id: 'native-mosaic', label: '矩阵引擎', title: '矩阵引擎', nativeMode: 'mosaic',
    source: '宿主原生动态封面墙', desc: '宿主自带的矩阵封面墙，不加载任何皮肤主题与动效。',
    values: {
      coverFlowStyle: 'coda', coverFlowScale: 'large', coverFlowSpread: 'wide',
      showVinyl: false, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: true, gravityStrength: 'normal', gravityScroll: true, gravityScrollSensitivity: 'normal',
      mosaicDensity: 'auto', tileGap: 2, showTileCaptions: false, clockStyle: 'vinyl-desk', clockShowSeconds: false,
    },
  },
  {
    id: 'native-coverflow', label: '3D 引擎', title: '3D 引擎', nativeMode: 'coverflow',
    source: '宿主原生 3D 封面墙', desc: '宿主自带的 3D 封面墙，不加载任何皮肤主题与动效。',
    values: {
      coverFlowStyle: 'coda', coverFlowScale: 'large', coverFlowSpread: 'wide',
      showVinyl: true, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: true, gravityStrength: 'normal', gravityScroll: true, gravityScrollSensitivity: 'normal',
      mosaicDensity: 'auto', tileGap: 2, showTileCaptions: false, clockStyle: 'vinyl-desk', clockShowSeconds: false,
    },
  },
  {
    id: 'native-clock', label: '时钟屏保', title: '时钟屏保', nativeMode: 'clock',
    source: '宿主原生黑胶时钟屏保', desc: '宿主自带的黑胶时钟屏保，不加载任何皮肤主题与动效。',
    values: {
      coverFlowStyle: 'coda', coverFlowScale: 'large', coverFlowSpread: 'wide',
      showVinyl: true, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: true, gravityStrength: 'normal', gravityScroll: true, gravityScrollSensitivity: 'normal',
      mosaicDensity: 'auto', tileGap: 2, showTileCaptions: false, clockStyle: 'vinyl-desk', clockShowSeconds: false,
    },
  },
];
const ALL_STAGES = [...SKIN_STAGES, ...NATIVE_STAGES];
function isPlainStage(skin) {
  return Boolean(skin && (skin.id === 'default' || skin.nativeMode));
}
function getSkinById(id) {
  return ALL_STAGES.find((p) => p.id === id) || SKIN_STAGES[0];
}

// 每套皮肤是一个真正的横屏舞台：全部使用新的 skin-* 专属舞台 id，按主视觉映射四类宿主引擎。
const SKIN_ENGINE_BY_ID = {
  'prism-stage': 'landscape-studio',
  'velvet-dawn': 'landscape-studio',
  'noir-frame': 'folia-canvas-mosaic',
  'glass-orbit': 'coverflow-3d',
  'mono-editorial': 'folia-canvas-mosaic',
  'karaoke-bloom': 'landscape-studio',
  'focus-pod': 'landscape-studio',
  'midnight-jazz': 'folia-vinyl-clock',
  'pixel-arcade': 'coverflow-3d',
  'paper-bloom': 'folia-canvas-mosaic',
  'hologram-radio': 'folia-vinyl-clock',
  'amber-hifi': 'folia-canvas-mosaic',
  'cassette-rewind': 'folia-canvas-mosaic',
  'aurora-screening': 'landscape-studio',
  'default': 'landscape-studio',
  'native-mosaic': 'folia-canvas-mosaic',
  'native-coverflow': 'coverflow-3d',
  'native-clock': 'folia-vinyl-clock',
};

// 左侧导航使用更贴切的短词（经典 / 律动 / 趣玩 / 怀旧），右侧内容标题使用另一组名称，避免两边文字重复。
const SKIN_CATEGORIES = [
  { id: 'default', nav: '默认', title: '默认舞台', hint: '原始界面 · 不加任何动效', icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5a2 2 0 012-2h14a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V5zm2 0v10h14V5H5zm3 14h8v2H8v-2z"/></svg>' },
  { id: 'hot', nav: '经典', title: '热门舞台', hint: '经典主视觉 · 人气舞台', icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.7 6.1 6.6.6-5 4.4 1.5 6.5L12 16.2 6.2 19.6l1.5-6.5-5-4.4 6.6-.6L12 2z"/></svg>' },
  { id: 'lyric', nav: '律动', title: '歌词动效', hint: '大字歌词 · 律动氛围', icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10h2v4H4zm4-4h2v12H8zm4-2h2v16h-2zm4 4h2v8h-2zm4 2h2v4h-2z"/></svg>' },
  { id: 'creative', nav: '趣玩', title: '创意空间', hint: '趣味排版 · 互动脑洞', icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2L4 14h6l-1 8 9-12h-6l1-8z"/></svg>' },
  { id: 'collab', nav: '怀旧', title: '复古联名', hint: '复古器材 · 电影气质', icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.6 13.4a4.5 4.5 0 006.4 0l2.1-2.1a4.5 4.5 0 00-6.4-6.4l-1.2 1.2 1.4 1.4 1.2-1.2a2.5 2.5 0 113.6 3.6l-2.1 2.1a2.5 2.5 0 01-3.6 0l-1.4-1.4-1.4 1.4 1.4 1.4zm2.8-2.8a4.5 4.5 0 00-6.4 0l-2.1 2.1a4.5 4.5 0 006.4 6.4l1.2-1.2-1.4-1.4-1.2 1.2a2.5 2.5 0 11-3.6-3.6l2.1-2.1a2.5 2.5 0 013.6 0l1.4 1.4 1.4-1.4-1.4-1.4z"/></svg>' },
];

// 旧版 14 套皮肤 id → v3.6.2 全新 14 个专属舞台 id，用于老用户无缝迁移。
const LEGACY_SKIN_MAP = {
  'coda-gallery': 'prism-stage',
  'aurora-cinema': 'aurora-screening',
  'midnight-vinyl': 'midnight-jazz',
  'daylight-paper': 'paper-bloom',
  'neon-pulse': 'glass-orbit',
  'studio-focus': 'focus-pod',
  'yesplay-amber': 'amber-hifi',
  'musicfree-tape': 'cassette-rewind',
  'folia-noir': 'noir-frame',
  'imax-silver': 'mono-editorial',
  'ktv-stage': 'karaoke-bloom',
  'jazz-bar': 'velvet-dawn',
  'cyber-arcade': 'pixel-arcade',
  'daylight-pocket': 'hologram-radio',
};

const SKIN_GALLERY_META = {
  'prism-stage': { category: 'hot', art: 'prism', tag: '棱镜折光 · 宽幅大卡', accent: '#34d399', bg: ['#12352c', '#060d0b'], covers: ['#f4f1e8', '#7dd3fc', '#1f2937', '#fbbf24'] },
  'velvet-dawn': { category: 'hot', art: 'dawn', tag: '暖橙晨雾 · 柔和宽幅', accent: '#fb923c', bg: ['#3a1d10', '#0b0503'], covers: ['#fed7aa', '#f97316', '#7c2d12', '#fff7ed'] },
  'noir-frame': { category: 'hot', art: 'film', tag: '黑白胶片 · 零缝矩阵', accent: '#e5e7eb', bg: ['#101012', '#020203'], covers: ['#f4f4f5', '#27272a', '#a1a1aa', '#18181b'] },
  'glass-orbit': { category: 'hot', art: 'orbit', tag: '玻璃轨道 · 紧凑 3D', accent: '#38bdf8', bg: ['#0b2238', '#04070f'], covers: ['#7dd3fc', '#818cf8', '#e2e8f0', '#0f172a'] },
  'mono-editorial': { category: 'hot', art: 'editorial', tag: '杂志留白 · 黑白社论', accent: '#d4d4d8', bg: ['#e8e6e0', '#c9c5bb'], covers: ['#18181b', '#fafaf9', '#71717a', '#e4e4e7'] },
  'karaoke-bloom': { category: 'lyric', art: 'karaoke', tag: '投屏大字 · 流光高亮', accent: '#fb7185', bg: ['#340a1c', '#090205'], covers: ['#fecdd3', '#fb7185', '#be123c', '#1c1917'] },
  'focus-pod': { category: 'lyric', art: 'pod', tag: '专辑聚焦 · 纯净无黑胶', accent: '#f97316', bg: ['#24140b', '#080403'], covers: ['#fdba74', '#f97316', '#7c2d12', '#fff7ed'] },
  'midnight-jazz': { category: 'lyric', art: 'jazz', tag: '黑胶时钟 · 蓝调暖光', accent: '#f59e0b', bg: ['#17223d', '#060811'], covers: ['#fcd34d', '#b45309', '#1e293b', '#fde68a'] },
  'pixel-arcade': { category: 'creative', art: 'arcade', tag: '像素霓虹 · 街机扇面', accent: '#c084fc', bg: ['#190b2e', '#040207'], covers: ['#a855f7', '#22d3ee', '#f472b6', '#111827'] },
  'paper-bloom': { category: 'creative', art: 'paper', tag: '纸感花园 · 轻盈留白', accent: '#10b981', bg: ['#edf7f0', '#cfe7d8'], covers: ['#bbf7d0', '#34d399', '#ffffff', '#78716c'] },
  'hologram-radio': { category: 'creative', art: 'holo', tag: '全息电台 · 波形时钟', accent: '#22d3ee', bg: ['#06202a', '#02070a'], covers: ['#67e8f9', '#0891b2', '#a5f3fc', '#0f172a'] },
  'amber-hifi': { category: 'collab', art: 'hifi', tag: '琥珀暖光 · 复古功放', accent: '#fbbf24', bg: ['#2e1c0b', '#0b0603'], covers: ['#fde68a', '#d97706', '#78350f', '#292524'] },
  'cassette-rewind': { category: 'collab', art: 'tape', tag: '磁带倒带 · 复古卡带', accent: '#a3a3a3', bg: ['#1c1c1e', '#070708'], covers: ['#a1a1aa', '#52525b', '#27272a', '#f4f4f5'] },
  'aurora-screening': { category: 'collab', art: 'cinema', tag: '极光幕布 · 私人放映', accent: '#60a5fa', bg: ['#0b1b36', '#04060d'], covers: ['#60a5fa', '#a78bfa', '#f472b6', '#1e293b'] },
  'default': { category: 'default', art: 'default', tag: '宿主原生 · 沉浸台', accent: '#94a3b8', bg: ['#1c1f26', '#07080b'], covers: ['#e5e7eb', '#64748b', '#334155', '#94a3b8'] },
  'native-mosaic': { category: 'default', art: 'default', tag: '宿主原生 · 矩阵引擎', accent: '#22d3ee', bg: ['#0e1720', '#05080c'], covers: ['#67e8f9', '#0e7490', '#e2e8f0', '#1e293b'] },
  'native-coverflow': { category: 'default', art: 'default', tag: '宿主原生 · 3D 引擎', accent: '#a78bfa', bg: ['#15112a', '#07060f'], covers: ['#c4b5fd', '#6d28d9', '#f4f4f5', '#1e1b4b'] },
  'native-clock': { category: 'default', art: 'default', tag: '宿主原生 · 时钟屏保', accent: '#f59e0b', bg: ['#18181b', '#070708'], covers: ['#fde68a', '#b45309', '#f4f4f5', '#27272a'] },
};

function skinMeta(skin) {
  const id = typeof skin === 'string' ? skin : skin && skin.id;
  return SKIN_GALLERY_META[id] || SKIN_GALLERY_META['prism-stage'];
}

// 每套皮肤在宿主四类渲染引擎之上拥有独立的视觉主题层（背景 / 分栏 / 封面形态 / 字体 / HUD /
// 画布滤镜 / 封面与黑胶形态），不再只靠几个 options 参数换名。
const SKIN_VISUALS = {
  'prism-stage': {
    art: 'cover', split: '44% 56%', artSize: 'min(54vh, 214px)', radius: '30px',
    bg: 'linear-gradient(135deg, #0a2a22 0%, #12352c 46%, #050b09 100%)',
    overlay: 'radial-gradient(circle at 18% 28%, rgba(52,211,153,.28), transparent 46%), radial-gradient(circle at 86% 72%, rgba(125,211,252,.18), transparent 50%)',
    decor: 'repeating-linear-gradient(115deg, transparent 0 54px, rgba(52,211,153,.12) 54px 56px)',
    decorOpacity: '.7', decorBlend: 'screen',
    coverBorder: '1px solid rgba(52,211,153,.45)', coverShadow: '0 22px 50px rgba(0,0,0,.55), 0 0 34px rgba(52,211,153,.16)',
    hudBg: 'rgba(8,34,27,.78)', hudBorder: 'rgba(52,211,153,.45)',
  },
  'velvet-dawn': {
    art: 'cover', split: '40% 60%', artSize: 'min(52vh, 204px)', radius: '36px',
    bg: 'linear-gradient(150deg, #3a1d10 0%, #1c0c06 55%, #070302 100%)',
    overlay: 'radial-gradient(circle at 72% 20%, rgba(251,146,60,.40), transparent 48%), radial-gradient(circle at 14% 78%, rgba(254,215,170,.16), transparent 42%)',
    decor: 'radial-gradient(ellipse 80% 45% at 50% 100%, rgba(251,146,60,.18), transparent 70%)',
    decorOpacity: '.75', font: 'Georgia, "Songti SC", serif',
    coverBorder: '1px solid rgba(254,215,170,.4)', coverShadow: '0 24px 58px rgba(0,0,0,.48), 0 0 42px rgba(251,146,60,.18)',
    hudBg: 'rgba(45,20,10,.78)', hudBorder: 'rgba(253,186,116,.46)',
  },
  'noir-frame': {
    art: 'cover', split: '40% 60%', artSize: 'min(50vh, 196px)', radius: '5px',
    bg: 'linear-gradient(180deg, #0b0b0d 0%, #121214 100%)',
    overlay: 'radial-gradient(circle at 38% 45%, rgba(255,255,255,.10), transparent 48%)',
    decor: 'linear-gradient(180deg, #000 0 7%, transparent 7% 93%, #000 93%), repeating-linear-gradient(90deg, transparent 0 76px, rgba(255,255,255,.08) 76px 78px)',
    decorOpacity: '.85', canvas: 'grayscale(1) contrast(1.18) brightness(.96)',
    coverFilter: 'grayscale(1) contrast(1.1)', coverBorder: '2px solid rgba(244,244,245,.55)', coverShadow: '0 18px 40px rgba(0,0,0,.7)',
    hudBg: 'rgba(12,12,14,.86)', hudBorder: 'rgba(244,244,245,.48)',
  },
  'glass-orbit': {
    art: 'cover', split: '42% 58%', artSize: 'min(52vh, 204px)', radius: '26px',
    bg: 'linear-gradient(140deg, #081c30 0%, #0b2238 46%, #04070f 100%)',
    overlay: 'radial-gradient(ellipse 72% 50% at 28% 42%, rgba(56,189,248,.26), transparent 62%), radial-gradient(ellipse 60% 46% at 82% 66%, rgba(129,140,248,.22), transparent 64%)',
    decor: 'repeating-radial-gradient(ellipse 80% 55% at 25% 50%, transparent 0 58px, rgba(125,211,252,.12) 58px 60px)',
    decorOpacity: '.75', decorBlend: 'screen',
    coverBorder: '1px solid rgba(125,211,252,.45)', coverShadow: '0 22px 52px rgba(0,0,0,.5), 0 0 38px rgba(56,189,248,.18)',
    hudBg: 'rgba(7,24,44,.78)', hudBorder: 'rgba(125,211,252,.45)',
  },
  'mono-editorial': {
    art: 'cover', split: '38% 62%', artSize: 'min(48vh, 188px)', radius: '2px',
    bg: 'linear-gradient(120deg, #18181b 0%, #111113 58%, #1f1f23 100%)',
    overlay: 'linear-gradient(90deg, rgba(232,230,224,.10) 0 34%, transparent 34%), radial-gradient(circle at 80% 30%, rgba(232,230,224,.08), transparent 46%)',
    decor: 'repeating-linear-gradient(180deg, transparent 0 61px, rgba(244,244,245,.10) 61px 62px)',
    decorOpacity: '.65', font: 'Georgia, "Times New Roman", serif',
    canvas: 'grayscale(.88) contrast(1.14) brightness(1.06)', coverFilter: 'contrast(1.08) saturate(.7)',
    coverBorder: '1px solid rgba(244,244,245,.7)', coverShadow: '12px 14px 0 rgba(244,244,245,.16)',
    hudBg: 'rgba(24,24,27,.84)', hudBorder: 'rgba(244,244,245,.5)',
  },
  'karaoke-bloom': {
    rhythm: 'karaoke', art: 'cover', split: '34% 66%', artSize: 'min(46vh, 178px)', radius: '22px',
    bg: 'linear-gradient(140deg, #340a1c 0%, #1b0510 52%, #090205 100%)',
    overlay: 'radial-gradient(circle at 70% 38%, rgba(251,113,133,.34), transparent 52%), radial-gradient(circle at 14% 72%, rgba(190,18,60,.22), transparent 48%)',
    decor: 'linear-gradient(180deg, transparent 27%, rgba(251,113,133,.16) 27% 34%, transparent 34%), linear-gradient(180deg, transparent 64%, rgba(254,205,211,.10) 64% 68%, transparent 68%)',
    decorOpacity: '.8', font: '"Arial Black", "PingFang SC", sans-serif',
    coverBorder: '1px solid rgba(251,113,133,.5)', coverShadow: '0 22px 54px rgba(0,0,0,.52), 0 0 40px rgba(251,113,133,.2)',
    hudBg: 'rgba(42,8,22,.8)', hudBorder: 'rgba(251,113,133,.46)',
  },
  'focus-pod': {
    rhythm: 'pod', art: 'cover', split: '40% 60%', artSize: 'min(52vh, 202px)', radius: '999px',
    bg: 'radial-gradient(circle at 50% 46%, #1d120a 0%, #0d0805 58%, #050303 100%)',
    overlay: 'radial-gradient(circle at 50% 46%, rgba(249,115,22,.18), transparent 42%)',
    decor: 'repeating-radial-gradient(circle at 50% 46%, transparent 0 118px, rgba(249,115,22,.10) 118px 120px)',
    decorOpacity: '.7', decorBlend: 'screen',
    coverBorder: '2px solid rgba(253,186,116,.4)', coverShadow: '0 0 0 14px rgba(249,115,22,.08), 0 20px 50px rgba(0,0,0,.5)',
    hudBg: 'rgba(18,10,5,.78)', hudBorder: 'rgba(253,186,116,.4)',
  },
  'midnight-jazz': {
    rhythm: 'jazz', split: '42% 58%',
    bg: 'linear-gradient(150deg, #17223d 0%, #0b1020 48%, #060811 100%)',
    overlay: 'radial-gradient(circle at 74% 42%, rgba(245,158,11,.26), transparent 52%), radial-gradient(circle at 14% 80%, rgba(180,83,9,.18), transparent 46%)',
    decor: 'repeating-linear-gradient(90deg, transparent 0 96px, rgba(252,211,77,.06) 96px 97px)',
    decorOpacity: '.75', canvas: 'sepia(.16) saturate(1.12) contrast(1.02)', artFilter: 'sepia(.18) saturate(1.1)',
    hudBg: 'rgba(12,20,40,.82)', hudBorder: 'rgba(252,211,77,.45)',
  },
  'pixel-arcade': {
    art: 'cover', split: '38% 62%', artSize: 'min(50vh, 196px)', radius: '6px',
    bg: 'linear-gradient(140deg, #190b2e 0%, #0d0618 52%, #040207 100%)',
    overlay: 'radial-gradient(circle at 76% 30%, rgba(192,132,252,.32), transparent 50%), radial-gradient(circle at 16% 74%, rgba(34,211,238,.24), transparent 48%)',
    decor: 'repeating-linear-gradient(180deg, transparent 0 4px, rgba(192,132,252,.10) 4px 5px), linear-gradient(90deg, transparent 49.4%, rgba(34,211,238,.16) 49.4% 50.6%, transparent 50.6%)',
    decorOpacity: '.85', decorBlend: 'screen',
    canvas: 'saturate(1.55) contrast(1.16) hue-rotate(22deg)', coverFilter: 'saturate(1.35) contrast(1.1)',
    coverBorder: '2px solid rgba(192,132,252,.55)', coverShadow: '0 16px 42px rgba(0,0,0,.58), 0 0 34px rgba(192,132,252,.22)',
    hudBg: 'rgba(22,8,42,.82)', hudBorder: 'rgba(192,132,252,.5)',
  },
  'paper-bloom': {
    art: 'cover', split: '42% 58%', artSize: 'min(52vh, 204px)', radius: '34px',
    bg: 'linear-gradient(145deg, #153428 0%, #0f241b 55%, #07100c 100%)',
    overlay: 'radial-gradient(circle at 78% 24%, rgba(16,185,129,.28), transparent 50%), radial-gradient(circle at 16% 76%, rgba(187,247,208,.16), transparent 46%)',
    decor: 'radial-gradient(circle at 84% 78%, rgba(52,211,153,.14) 0 86px, transparent 88px), radial-gradient(circle at 12% 24%, rgba(255,255,255,.12) 0 54px, transparent 56px)',
    decorOpacity: '.7', canvas: 'brightness(1.08) saturate(.9) sepia(.06)', coverFilter: 'brightness(1.05) saturate(.92)',
    coverBorder: '1px solid rgba(187,247,208,.55)', coverShadow: '0 22px 50px rgba(0,0,0,.42), 0 0 38px rgba(16,185,129,.16)',
    hudBg: 'rgba(10,34,24,.78)', hudBorder: 'rgba(187,247,208,.5)',
  },
  'hologram-radio': {
    split: '44% 56%',
    bg: 'linear-gradient(150deg, #06202a 0%, #04121a 52%, #02070a 100%)',
    overlay: 'radial-gradient(circle at 68% 44%, rgba(34,211,238,.28), transparent 54%)',
    decor: 'repeating-radial-gradient(circle at 78% 50%, transparent 0 54px, rgba(103,232,249,.12) 54px 56px)',
    decorOpacity: '.8', decorBlend: 'screen',
    canvas: 'hue-rotate(155deg) saturate(1.22) brightness(1.05)', artFilter: 'hue-rotate(12deg) saturate(1.15)',
    hudBg: 'rgba(4,26,36,.82)', hudBorder: 'rgba(103,232,249,.46)',
  },
  'amber-hifi': {
    art: 'cover', split: '40% 60%', artSize: 'min(50vh, 198px)', radius: '14px',
    bg: 'linear-gradient(145deg, #2e1c0b 0%, #180d05 56%, #0b0603 100%)',
    overlay: 'radial-gradient(circle at 76% 34%, rgba(251,191,36,.28), transparent 52%), radial-gradient(circle at 16% 78%, rgba(217,119,6,.20), transparent 48%)',
    decor: 'repeating-linear-gradient(180deg, transparent 0 26px, rgba(253,230,138,.07) 26px 27px)',
    decorOpacity: '.75', canvas: 'sepia(.38) saturate(1.24) brightness(1.04) hue-rotate(-8deg)', coverFilter: 'sepia(.24) saturate(1.1)',
    coverBorder: '2px solid rgba(251,191,36,.45)', coverShadow: '0 20px 48px rgba(0,0,0,.52), 0 0 36px rgba(251,191,36,.16)',
    hudBg: 'rgba(36,20,6,.8)', hudBorder: 'rgba(253,230,138,.46)',
  },
  'cassette-rewind': {
    art: 'cover', split: '40% 60%', artSize: 'min(48vh, 190px)', radius: '12px',
    bg: 'linear-gradient(145deg, #1c1c1e 0%, #111113 55%, #070708 100%)',
    overlay: 'radial-gradient(circle at 50% 44%, rgba(255,255,255,.10), transparent 48%)',
    decor: 'linear-gradient(180deg, transparent 21%, rgba(255,255,255,.10) 21% 23%, transparent 23%), linear-gradient(180deg, transparent 77%, rgba(255,255,255,.10) 77% 79%, transparent 79%)',
    decorOpacity: '.75', canvas: 'grayscale(.5) contrast(1.1) brightness(.98)', coverFilter: 'grayscale(.35) contrast(1.06)',
    coverBorder: '2px solid rgba(161,161,170,.5)', coverShadow: '0 18px 42px rgba(0,0,0,.58)',
    hudBg: 'rgba(18,18,20,.82)', hudBorder: 'rgba(212,212,216,.42)',
  },
  'aurora-screening': {
    art: 'cover', split: '46% 54%', artSize: 'min(56vh, 220px)', radius: '18px',
    bg: 'linear-gradient(145deg, #0b1b36 0%, #0d1230 48%, #04060d 100%)',
    overlay: 'radial-gradient(ellipse 72% 52% at 24% 36%, rgba(96,165,250,.28), transparent 62%), radial-gradient(ellipse 64% 48% at 82% 68%, rgba(244,114,182,.20), transparent 64%)',
    decor: 'linear-gradient(100deg, rgba(96,165,250,.18), transparent 40%, rgba(244,114,182,.14)), linear-gradient(180deg, rgba(0,0,0,.34) 0 5%, transparent 5% 95%, rgba(0,0,0,.34) 95%)',
    decorOpacity: '.75', canvas: 'saturate(1.18) contrast(1.06)', coverFilter: 'saturate(1.08) contrast(1.04)',
    coverBorder: '1px solid rgba(96,165,250,.48)', coverShadow: '0 26px 60px rgba(0,0,0,.58), 0 0 46px rgba(96,165,250,.18)',
    hudBg: 'rgba(8,14,30,.82)', hudBorder: 'rgba(96,165,250,.45)',
  },
};

function skinHostThemeCss() {
  const accentRgb = (hex) => {
    const h = String(hex || '#22c55e').replace('#', '');
    const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
    const n = parseInt(full || '22c55e', 16);
    if (!Number.isFinite(n)) return '34,197,94';
    return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
  };
  const vars = SKIN_STAGES.map((skin) => {
    const v = SKIN_VISUALS[skin.id] || {};
    const meta = skinMeta(skin);
    const decls = [
      `--fs-accent:${meta.accent}`,
      `--fs-glow-rgb:${accentRgb(meta.accent)}`,
      `--fs-bg:${v.bg || `linear-gradient(145deg, ${meta.bg[0]}, ${meta.bg[1]})`}`,
      `--fs-overlay:${v.overlay || 'none'}`,
      `--fs-overlay-opacity:${v.overlayOpacity || '.85'}`,
      `--fs-decor:${v.decor || 'none'}`,
      `--fs-decor-opacity:${v.decorOpacity || '.6'}`,
      `--fs-decor-blend:${v.decorBlend || 'normal'}`,
      `--fs-split:${v.split || '42% 58%'}`,
      `--fs-art-size:${v.artSize || 'min(54vh, 210px)'}`,
      `--fs-radius:${v.radius || '20px'}`,
      `--fs-font:${v.font || 'inherit'}`,
      `--fs-canvas:${v.canvas || 'none'}`,
      `--fs-art-filter:${v.artFilter || 'none'}`,
      `--fs-cover-filter:${v.coverFilter || 'none'}`,
      `--fs-cover-border:${v.coverBorder || '0.75px solid rgba(255,255,255,.20)'}`,
      `--fs-cover-shadow:${v.coverShadow || '0 20px 44px rgba(0,0,0,.50)'}`,
      `--fs-hud-bg:${v.hudBg || 'rgba(10,12,22,.72)'}`,
      `--fs-hud-border:${v.hudBorder || 'rgba(255,255,255,.28)'}`,
    ];
    return `html[data-folia-skin="${skin.id}"]{${decls.join(';')}}`;
  }).join('\n');
  return `${vars}
html[data-folia-skin] .ls-root { background: var(--fs-bg) !important; }
html[data-folia-skin] .ls-root::before { content: ""; position: absolute; inset: 0; z-index: 0; pointer-events: none; background: var(--fs-overlay); opacity: var(--fs-overlay-opacity); }
html[data-folia-skin] .ls-root::after { content: ""; position: absolute; inset: 0; z-index: 0; pointer-events: none; background: var(--fs-decor); opacity: var(--fs-decor-opacity); mix-blend-mode: var(--fs-decor-blend); }
html[data-folia-skin] .ls-root .ls-stage-layer { z-index: 1; }
html[data-folia-skin] .ls-root .ls-corner-hud { z-index: 50; }
html[data-folia-skin] .ls-root .ls-split-grid { grid-template-columns: var(--fs-split) !important; }
html[data-folia-skin] .ls-root .ls-art-stage { width: var(--fs-art-size) !important; height: var(--fs-art-size) !important; }
html[data-folia-skin] .ls-root .ls-cover-card { position: relative; border-radius: var(--fs-radius) !important; border: var(--fs-cover-border) !important; box-shadow: var(--fs-cover-shadow) !important; }
html[data-folia-skin] .ls-root .ls-cover-card img { filter: var(--fs-cover-filter); }
html[data-folia-skin] .ls-root .ls-turntable-shell { filter: var(--fs-art-filter); }
html[data-folia-skin] .ls-root .ls-compact-deck,
html[data-folia-skin] .ls-root .ls-right-col { font-family: var(--fs-font); }
html[data-folia-skin] .ls-root .ls-chip-pill,
html[data-folia-skin] .ls-root .ls-chip-circle { background: var(--fs-hud-bg) !important; border-color: var(--fs-hud-border) !important; }
html[data-folia-skin] .ls-root [data-landscape-mosaic] canvas,
html[data-folia-skin] .ls-root [data-landscape-coverflow] canvas { filter: var(--fs-canvas) !important; }
html[data-folia-skin] .ls-root [data-landscape-clock-stage] { filter: var(--fs-art-filter); }
html[data-folia-skin] .ls-root .ls-stage-layer { isolation: isolate; }
html[data-folia-skin] .ls-root [data-landscape-clock-stage] .fclk-stage { position: relative; z-index: 1; }

/* ===== 舞台动效系统 v3.6.9：真实音频逐帧驱动（位移 / 旋转 / 缩放 / 透明度），取消与音乐无关的慢速 CSS 动画 ===== */
/* 打开皮肤画廊时隐藏并冻结底层舞台 */
html[data-folia-picking="1"] .ls-root { visibility: hidden !important; }
html[data-folia-skin] .ls-root .ls-stage-layer { z-index: 2; }
html[data-folia-skin] .ls-root .ls-corner-hud { z-index: 50; }
html[data-folia-skin] .ls-root > .fs-fx { position: absolute; inset: 0; overflow: hidden; pointer-events: none; contain: layout paint style; }
html[data-folia-skin] .ls-root > .fs-back { z-index: 1; }
html[data-folia-skin] .ls-root > .fs-front { z-index: 40; }
/* 通用极光底噪 */
.fs-back .fx-aurora { position: absolute; inset: -8%; }
.fx-aurora b { position: absolute; display: block; border-radius: 50%; background: radial-gradient(circle, rgba(var(--fs-glow-rgb), .58) 0%, rgba(var(--fs-glow-rgb), .18) 38%, transparent 68%); mix-blend-mode: screen; will-change: transform, opacity; }
.fx-aurora .a1 { width: 74vmax; height: 74vmax; left: -16%; top: -30%;  }
.fx-aurora .a2 { width: 56vmax; height: 56vmax; right: -16%; bottom: -28%; background: radial-gradient(circle, rgba(255,255,255,.20), rgba(var(--fs-glow-rgb),.26) 40%, transparent 68%);  }
.fx-aurora .a3 { width: 40vmax; height: 40vmax; left: 36%; top: 12%; opacity: .5;   }
/* 环形频谱刻度 */
.fx-rings { position: absolute; left: var(--fx-x, 22%); top: var(--fx-y, 50%); width: var(--fx-size, 76vmin); height: var(--fx-size, 76vmin); margin: calc(var(--fx-size, 76vmin) * -.5) 0 0 calc(var(--fx-size, 76vmin) * -.5); border-radius: 50%; scale: calc(.90 + var(--fs-bass, 0) * .16 + var(--fs-pulse, 0) * .10); transition: scale .07s linear; will-change: scale; }
.fx-rings i { position: absolute; display: block; border-radius: 50%; }
.fx-rings .r3 { inset: 17%; border: 1px solid rgba(var(--fs-glow-rgb), .36); box-shadow: 0 0 18px rgba(var(--fs-glow-rgb), .18); opacity: calc(.32 + var(--fs-energy, 0) * .42 + var(--fs-pulse, 0) * .16); }
/* 径向频谱画布 */
.fx-canvas { position: absolute; left: var(--fx-x, 22%); top: var(--fx-y, 50%); width: var(--fx-size, 76vmin); height: var(--fx-size, 76vmin); transform: translate(-50%, -50%); opacity: calc(.28 + var(--fs-energy, 0) * .72); transition: opacity .1s linear; }
html[data-folia-skin] .ls-root:not([data-folia-playing="1"]) .fx-canvas { opacity: .16; }
.fs-front .fx-sparks { position: absolute; inset: 0; }
.fx-shapes { position: absolute; inset: 0; opacity: calc(.86 + var(--fs-beat, 0) * .14); }
.fx-shapes > i, .fx-shapes > b { position: absolute; display: block; }
.fx-eq { position: absolute; }
.fx-eq i { position: absolute; display: block; }
/* 1) 棱镜舞台：漂浮棱镜碎片 + 旋转折光 */
html[data-folia-skin="prism-stage"] .ls-root { --fx-x: 22%; --fx-y: 50%; --fx-size: min(78vh, 60vw); }
html[data-folia-skin="prism-stage"] .fx-shapes .shard { width: 18vmin; height: 24vmin; background: linear-gradient(145deg, rgba(52,211,153,.58), rgba(125,211,252,.16)); clip-path: polygon(50% 0, 100% 100%, 12% 78%);  will-change: transform, opacity; }
html[data-folia-skin="prism-stage"] .fx-shapes .s1 { left: 3%; top: 8%; }
html[data-folia-skin="prism-stage"] .fx-shapes .s2 { left: 35%; top: 2%; width: 12vmin; height: 16vmin;  }
html[data-folia-skin="prism-stage"] .fx-shapes .s3 { right: 8%; top: 14%; width: 15vmin; height: 20vmin;  background: linear-gradient(145deg, rgba(125,211,252,.48), rgba(52,211,153,.12)); }
html[data-folia-skin="prism-stage"] .fx-shapes .s4 { right: 24%; bottom: 8%; width: 11vmin; height: 14vmin;  }
html[data-folia-skin="prism-stage"] .fx-shapes .s5 { left: 10%; bottom: 6%; width: 14vmin; height: 18vmin;  background: linear-gradient(145deg, rgba(251,191,36,.40), rgba(52,211,153,.12)); }
html[data-folia-skin="prism-stage"] .fx-shapes .s6 { left: 46%; bottom: 4%; width: 8vmin; height: 11vmin;  }
html[data-folia-skin="prism-stage"] .fx-rays { opacity: calc(.16 + var(--fs-mid, 0) * .38 + var(--fs-pulse, 0) * .26); }
/* 2) 绒光晨曦：暖阳呼吸 + 起伏晨丘 */
html[data-folia-skin="velvet-dawn"] .ls-root { --fx-x: 20%; --fx-y: 50%; --fx-size: min(76vh, 58vw); }
html[data-folia-skin="velvet-dawn"] .fx-shapes .sun { right: 4%; top: 2%; width: 34vmin; height: 34vmin; border-radius: 50%; background: radial-gradient(circle, #fff7ed 0 22%, #fdba74 38%, rgba(251,146,60,.55) 56%, transparent 72%); opacity: calc(.58 + var(--fs-energy, 0) * .34);  will-change: transform, opacity; }
html[data-folia-skin="velvet-dawn"] .fx-shapes .hill { left: -12%; bottom: -34%; width: 80vmin; height: 42vmin; border-radius: 50%; background: radial-gradient(ellipse at 50% 30%, rgba(124,45,18,.75), rgba(28,12,6,.9) 62%, transparent 74%);  }
html[data-folia-skin="velvet-dawn"] .fx-shapes .h2 { left: 36%; bottom: -42%; width: 66vmin; background: radial-gradient(ellipse at 50% 30%, rgba(251,146,60,.24), rgba(28,12,6,.75) 60%, transparent 74%);  }
/* 3) 暗房胶片：滚动齿孔胶片 + 放映机闪烁 */
html[data-folia-skin="noir-frame"] .ls-root { --fx-x: 50%; --fx-y: 50%; --fx-size: min(86vh, 72vw); }
html[data-folia-skin="noir-frame"] .fx-aurora b { background: radial-gradient(circle, rgba(255,255,255,.16), transparent 64%); }
html[data-folia-skin="noir-frame"] .fx-rays { background: repeating-conic-gradient(from 0deg, rgba(255,255,255,.24) 0 4deg, transparent 4deg 28deg); opacity: calc(.05 + var(--fs-mid, 0) * .16 + var(--fs-pulse, 0) * .14); }
html[data-folia-skin="noir-frame"] .fx-shapes .film { left: -10%; width: 120%; height: 4.4vmin; background: repeating-linear-gradient(90deg, rgba(255,255,255,.62) 0 2.2%, transparent 2.2% 5.4%), #050505; opacity: .82;  }
html[data-folia-skin="noir-frame"] .fx-shapes .film.top { top: 0; }
html[data-folia-skin="noir-frame"] .fx-shapes .film.bot { bottom: 0;  }
html[data-folia-skin="noir-frame"] .fx-shapes .gate { left: 0; top: 0; bottom: 0; width: 2px; background: rgba(255,255,255,.32);  }
html[data-folia-skin="noir-frame"] .fx-sparks i { background: #fff; box-shadow: 0 0 6px rgba(255,255,255,.5); }
/* 4) 玻璃轨道：双轨道卫星 + 悬浮玻璃片 */
html[data-folia-skin="glass-orbit"] .ls-root { --fx-x: 50%; --fx-y: 50%; --fx-size: min(88vh, 70vw); }
html[data-folia-skin="glass-orbit"] .fx-shapes .orbit.o2 { width: 46vmin; height: 46vmin; margin: -23vmin 0 0 -23vmin; border-color: rgba(129,140,248,.38);  }
html[data-folia-skin="glass-orbit"] .fx-shapes .orbit b { left: 50%; top: -1.1vmin; width: 2.2vmin; height: 2.2vmin; margin-left: -1.1vmin; border-radius: 50%; background: #7dd3fc; box-shadow: 0 0 16px #38bdf8; scale: calc(.8 + var(--fs-pulse, 0) * 1.2); transition: scale .06s linear; }
html[data-folia-skin="glass-orbit"] .fx-shapes .orbit.o2 b { background: #a5b4fc; box-shadow: 0 0 16px #818cf8; }
html[data-folia-skin="glass-orbit"] .fx-shapes .gcard { width: 16vmin; height: 22vmin; border-radius: 2.2vmin; border: 1px solid rgba(255,255,255,.28); background: linear-gradient(140deg, rgba(255,255,255,.20), rgba(125,211,252,.06) 46%, rgba(255,255,255,.12)); opacity: calc(.26 + var(--fs-mid, 0) * .34);  }
html[data-folia-skin="glass-orbit"] .fx-shapes .g1 { left: 6%; top: 14%; rotate: -12deg; }
html[data-folia-skin="glass-orbit"] .fx-shapes .g2 { right: 6%; bottom: 12%; rotate: 10deg;  }
/* 5) 黑白社论：杂志大字 + 版面线移动 */
html[data-folia-skin="mono-editorial"] .ls-root { --fx-x: 50%; --fx-y: 50%; --fx-size: min(88vh, 76vw); }
html[data-folia-skin="mono-editorial"] .fx-aurora b { background: radial-gradient(circle, rgba(24,24,27,.16), transparent 68%); }
html[data-folia-skin="mono-editorial"] .fx-rays { background: repeating-conic-gradient(from 0deg, rgba(24,24,27,.22) 0 4deg, transparent 4deg 28deg); opacity: calc(.05 + var(--fs-mid, 0) * .14 + var(--fs-pulse, 0) * .10); }
html[data-folia-skin="mono-editorial"] .fx-shapes .bigtype { left: 1%; top: -18%; font: 700 54vmin/1 Georgia, serif; letter-spacing: -.06em; color: rgba(24,24,27,.06); -webkit-text-stroke: 1px rgba(24,24,27,.16);  }
html[data-folia-skin="mono-editorial"] .fx-shapes .rule { height: 1px; background: rgba(24,24,27,.30);  }
html[data-folia-skin="mono-editorial"] .fx-shapes .r1 { left: 8%; top: 22%; width: 60vw; }
html[data-folia-skin="mono-editorial"] .fx-shapes .r2 { left: 28%; top: 76%; width: 64vw;  }
html[data-folia-skin="mono-editorial"] .fx-shapes .r3 { left: 2%; top: 90%; width: 36vw;  }
html[data-folia-skin="mono-editorial"] .fx-shapes .col { width: 10vmin; height: 32vmin; border: 1px solid rgba(24,24,27,.16); background: rgba(24,24,27,.04);  }
html[data-folia-skin="mono-editorial"] .fx-shapes .c1 { right: 6%; top: 12%; }
html[data-folia-skin="mono-editorial"] .fx-shapes .c2 { right: 18%; top: 38%; height: 22vmin;  }
html[data-folia-skin="mono-editorial"] .fx-sparks i { background: rgba(24,24,27,.75); box-shadow: none; }
/* 6) 流光 K 歌：双色聚光灯 + 歌词光条 + 16 段均衡器 */
html[data-folia-skin="karaoke-bloom"] .ls-root { --fx-x: 21%; --fx-y: 50%; --fx-size: min(80vh, 62vw); }
html[data-folia-skin="karaoke-bloom"] .fx-shapes .spot.s2 { left: auto; right: -4%; background: conic-gradient(from 172deg at 50% 0, transparent 0 16%, rgba(125,211,252,.30) 22%, transparent 30% 100%);   }
html[data-folia-skin="karaoke-bloom"] .fx-shapes .lyric { height: 4.2vmin; border-radius: 99px; background: linear-gradient(90deg, rgba(251,113,133,.9), rgba(255,255,255,.85)); opacity: calc(.30 + var(--fs-energy, 0) * .35 + var(--fs-pulse, 0) * .14);  }
html[data-folia-skin="karaoke-bloom"] .fx-shapes .l1 { right: 4%; top: 28%; width: 26vmin; }
html[data-folia-skin="karaoke-bloom"] .fx-shapes .l2 { right: 8%; top: 38%; width: 18vmin;  }
html[data-folia-skin="karaoke-bloom"] .fx-shapes .l3 { right: 6%; top: 48%; width: 12vmin; height: 2.6vmin;  }
html[data-folia-skin="karaoke-bloom"] .fx-eq { left: 46%; right: 4%; bottom: 7%; height: 15%; }
html[data-folia-skin="karaoke-bloom"] .fx-eq .eq { bottom: 0; width: 4%; height: 100%; border-radius: 99px; background: linear-gradient(0deg, rgba(251,113,133,.92), rgba(255,255,255,.82)); transform-origin: bottom; scale: 1 calc(.12 + var(--v, 0) * 1.08); transition: scale .05s linear; left: calc(var(--i) * 6%); opacity: calc(.50 + var(--v, 0) * .50); }
/* 7) 专注舱：单点聚能呼吸 */
html[data-folia-skin="focus-pod"] .ls-root { --fx-x: 22%; --fx-y: 50%; --fx-size: min(82vh, 64vw); }
html[data-folia-skin="focus-pod"] .fx-shapes .focus-core { left: var(--fx-x); top: var(--fx-y); width: 56vmin; height: 56vmin; margin: -28vmin 0 0 -28vmin; border-radius: 50%; background: radial-gradient(circle, rgba(249,115,22,.26) 0 28%, rgba(253,186,116,.12) 46%, transparent 68%);  will-change: transform, opacity; }
html[data-folia-skin="focus-pod"] .fx-shapes .focus-dot { width: 1.6vmin; height: 1.6vmin; border-radius: 50%; background: #fdba74; box-shadow: 0 0 18px #f97316;  }
html[data-folia-skin="focus-pod"] .fx-shapes .d1 { left: 9%; top: 22%; }
html[data-folia-skin="focus-pod"] .fx-shapes .d2 { right: 10%; bottom: 20%;  }
/* 8) 蓝调午夜：爵士烟雾 + 漂浮音符 + 暖光圆环 */
html[data-folia-skin="midnight-jazz"] .ls-root { --fx-x: 50%; --fx-y: 50%; --fx-size: min(88vh, 74vw); }
html[data-folia-skin="midnight-jazz"] .fx-shapes .smoke { width: 60vmax; height: 60vmax; border-radius: 50%; background: radial-gradient(circle, rgba(245,158,11,.34), rgba(59,130,246,.12) 42%, transparent 68%); mix-blend-mode: screen;  will-change: transform, opacity; }
html[data-folia-skin="midnight-jazz"] .fx-shapes .m1 { left: -14%; bottom: -32%; }
html[data-folia-skin="midnight-jazz"] .fx-shapes .m2 { right: -16%; top: -34%; background: radial-gradient(circle, rgba(59,130,246,.30), transparent 64%);  }
html[data-folia-skin="midnight-jazz"] .fx-shapes .note { font-family: Georgia, serif; font-size: 7vmin; color: rgba(245,158,11,.72); text-shadow: 0 0 18px rgba(245,158,11,.5);  will-change: transform, opacity; }
html[data-folia-skin="midnight-jazz"] .fx-shapes .n1 { left: 8%; top: 20%; }
html[data-folia-skin="midnight-jazz"] .fx-shapes .n2 { right: 8%; top: 16%; font-size: 9vmin;  }
html[data-folia-skin="midnight-jazz"] .fx-shapes .n3 { right: 16%; bottom: 14%; font-size: 6vmin;  }
/* 9) 像素街机：像素网格 + 扫描线 + 像素均衡器天空线 */
html[data-folia-skin="pixel-arcade"] .ls-root { --fx-x: 50%; --fx-y: 50%; --fx-size: min(88vh, 74vw); }
html[data-folia-skin="pixel-arcade"] .fx-shapes .pixel-grid { inset: -10%; background-image: linear-gradient(rgba(192,132,252,.12) 1px, transparent 1px), linear-gradient(90deg, rgba(34,211,238,.10) 1px, transparent 1px); background-size: 6vmin 6vmin; opacity: calc(.24 + var(--fs-energy, 0) * .20);  }
html[data-folia-skin="pixel-arcade"] .fx-shapes .scan { left: 0; right: 0; height: 2px; background: linear-gradient(90deg, transparent, #22d3ee, #c084fc, transparent); opacity: calc(.18 + var(--fs-high, 0) * .50 + var(--fs-pulse, 0) * .20);  }
html[data-folia-skin="pixel-arcade"] .fx-eq { left: 16%; right: 16%; bottom: 8%; height: 15%; }
html[data-folia-skin="pixel-arcade"] .fx-eq .px { bottom: 0; width: 4.4%; height: 100%; border-radius: 0; background: linear-gradient(0deg, #22d3ee, #c084fc); transform-origin: bottom; scale: 1 calc(.10 + var(--v, 0) * 1.12); transition: scale .05s steps(4); left: calc(var(--i) * 6.1%); opacity: calc(.55 + var(--v, 0) * .45); }
/* 10) 纸感花园：纸感暖阳 + 摇曳叶片 */
html[data-folia-skin="paper-bloom"] .ls-root { --fx-x: 50%; --fx-y: 50%; --fx-size: min(86vh, 72vw); }
html[data-folia-skin="paper-bloom"] .fx-shapes .sunpaper { right: 6%; top: 0; width: 42vmin; height: 42vmin; border-radius: 50%; background: radial-gradient(circle, rgba(253,230,138,.55), rgba(187,247,208,.22) 46%, transparent 68%);  }
html[data-folia-skin="paper-bloom"] .fx-shapes .petal { width: 10vmin; height: 16vmin; border-radius: 0 72% 0 72%; background: linear-gradient(135deg, rgba(16,185,129,.38), rgba(187,247,208,.72)); opacity: calc(.34 + var(--fs-energy, 0) * .26);  will-change: transform, opacity; }
html[data-folia-skin="paper-bloom"] .fx-shapes .p1 { left: 4%; top: 8%; }
html[data-folia-skin="paper-bloom"] .fx-shapes .p2 { right: 8%; top: 12%; width: 8vmin; height: 13vmin;  }
html[data-folia-skin="paper-bloom"] .fx-shapes .p3 { left: 12%; bottom: 6%; width: 12vmin; height: 18vmin;  }
html[data-folia-skin="paper-bloom"] .fx-shapes .p4 { right: 12%; bottom: 4%;  }
html[data-folia-skin="paper-bloom"] .fx-shapes .p5 { left: 40%; top: 2%; width: 7vmin; height: 11vmin;  }
html[data-folia-skin="paper-bloom"] .fx-shapes .p6 { right: 34%; bottom: 8%; width: 9vmin; height: 14vmin;  }
html[data-folia-skin="paper-bloom"] .fx-sparks i { background: rgba(6,95,70,.65); box-shadow: 0 0 6px rgba(16,185,129,.5); }
/* 11) 全息电台：雷达扫描 + 透视网格 + 全息均衡器 */
html[data-folia-skin="hologram-radio"] .ls-root { --fx-x: 50%; --fx-y: 50%; --fx-size: min(88vh, 74vw); }
html[data-folia-skin="hologram-radio"] .fx-shapes .holo-grid { left: -20%; right: -20%; bottom: -10%; height: 46%; background: repeating-linear-gradient(180deg, rgba(103,232,249,.22) 0 1px, transparent 1px 5vmin), repeating-linear-gradient(90deg, rgba(103,232,249,.18) 0 1px, transparent 1px 6vmin); transform: perspective(42vmin) rotateX(62deg); transform-origin: 50% 100%; opacity: calc(.20 + var(--fs-energy, 0) * .24);  }
html[data-folia-skin="hologram-radio"] .fx-shapes .holo-scan { left: 0; right: 0; height: 1.5px; background: linear-gradient(90deg, transparent, #67e8f9, transparent); opacity: calc(.20 + var(--fs-high, 0) * .45);  }
html[data-folia-skin="hologram-radio"] .fx-eq { left: 18%; right: 18%; bottom: 9%; height: 13%; }
html[data-folia-skin="hologram-radio"] .fx-eq .holo { bottom: 0; width: 4.2%; height: 100%; background: linear-gradient(0deg, rgba(34,211,238,.9), rgba(255,255,255,.85)); border-radius: 2px; transform-origin: bottom; scale: 1 calc(.10 + var(--v, 0) * 1.05); transition: scale .05s linear; left: calc(var(--i) * 6.1%); opacity: calc(.45 + var(--v, 0) * .50); }
/* 12) 琥珀 Hi-Fi：电子管暖光 + 双 VU 表随低频/中频摆动 */
html[data-folia-skin="amber-hifi"] .ls-root { --fx-x: 50%; --fx-y: 50%; --fx-size: min(86vh, 72vw); }
html[data-folia-skin="amber-hifi"] .fx-shapes .filament { left: 10%; top: 12%; width: 42vmin; height: 42vmin; border-radius: 50%; background: radial-gradient(circle, rgba(253,230,138,.52), rgba(217,119,6,.24) 40%, transparent 68%);  will-change: transform, opacity; }
html[data-folia-skin="amber-hifi"] .fx-shapes .vu { width: 22vmin; height: 12vmin; border-radius: 10px 10px 4px 4px; border: 1px solid rgba(251,191,36,.38); background: linear-gradient(180deg, rgba(253,230,138,.10), rgba(20,12,4,.55)); overflow: hidden; box-shadow: inset 0 0 18px rgba(251,191,36,.12); opacity: calc(.50 + var(--fs-energy, 0) * .40); }
html[data-folia-skin="amber-hifi"] .fx-shapes .vu.v1 { left: 6%; bottom: 10%; }
html[data-folia-skin="amber-hifi"] .fx-shapes .vu.v2 { right: 6%; bottom: 10%; }
html[data-folia-skin="amber-hifi"] .fx-shapes .vu b { left: 50%; bottom: -6%; width: 2px; height: 82%; margin-left: -1px; background: linear-gradient(0deg, #fbbf24, #fff); transform-origin: 50% 100%; rotate: calc(-48deg + var(--fs-bass, 0) * 96deg + var(--fs-pulse, 0) * 22deg); transition: rotate .06s linear; }
html[data-folia-skin="amber-hifi"] .fx-shapes .vu.v2 b { rotate: calc(-48deg + var(--fs-mid, 0) * 96deg + var(--fs-pulse, 0) * 18deg); background: linear-gradient(0deg, #f59e0b, #fde68a); }
html[data-folia-skin="amber-hifi"] .fx-shapes .amber-line { left: 15%; right: 15%; bottom: 24%; height: 1px; background: linear-gradient(90deg, transparent, rgba(251,191,36,.5), transparent); }
/* 13) 磁带倒带：双卷盘旋转 + 磁带电平条 */
html[data-folia-skin="cassette-rewind"] .ls-root { --fx-x: 50%; --fx-y: 50%; --fx-size: min(86vh, 72vw); }
html[data-folia-skin="cassette-rewind"] .fx-shapes .rl { left: 18%; margin-left: -11vmin; }
html[data-folia-skin="cassette-rewind"] .fx-shapes .rr { right: 18%;  }
html[data-folia-skin="cassette-rewind"] .fx-shapes .reel b { left: 50%; top: 50%; width: 5vmin; height: 5vmin; margin: -2.5vmin; border-radius: 50%; background: #111; box-shadow: 0 0 0 0.5vmin rgba(255,255,255,.28); }
html[data-folia-skin="cassette-rewind"] .fx-shapes .tape-line { left: 22%; right: 22%; top: 50%; height: 0.4vmin; background: rgba(255,255,255,.22); transform: translateY(11vmin); opacity: calc(.40 + var(--fs-energy, 0) * .30); }
html[data-folia-skin="cassette-rewind"] .fx-eq { left: 32%; right: 32%; bottom: 6%; height: 6%; }
html[data-folia-skin="cassette-rewind"] .fx-eq .tape { bottom: 0; width: 5.2%; height: 100%; background: linear-gradient(0deg, rgba(255,255,255,.35), rgba(255,255,255,.85)); border-radius: 2px; transform-origin: bottom; scale: 1 calc(.15 + var(--v, 0) * 1.0); transition: scale .05s linear; left: calc(var(--i) * 7.6%); opacity: calc(.40 + var(--v, 0) * .50); }
/* 14) 极光放映厅：极光绸带 + 宽银幕遮幅 */
html[data-folia-skin="aurora-screening"] .ls-root { --fx-x: 24%; --fx-y: 50%; --fx-size: min(82vh, 64vw); }
html[data-folia-skin="aurora-screening"] .fx-shapes .ribbon { width: 86vmin; height: 34vmin; border-radius: 50%; background: radial-gradient(ellipse at 50% 50%, rgba(96,165,250,.34), rgba(167,139,250,.18) 44%, transparent 70%); mix-blend-mode: screen;  will-change: transform, opacity; }
html[data-folia-skin="aurora-screening"] .fx-shapes .r1 { left: -18%; top: -6%; }
html[data-folia-skin="aurora-screening"] .fx-shapes .r2 { right: -26%; top: 30%; background: radial-gradient(ellipse, rgba(244,114,182,.28), rgba(167,139,250,.14) 46%, transparent 70%);  }
html[data-folia-skin="aurora-screening"] .fx-shapes .r3 { left: 8%; bottom: -22%; background: radial-gradient(ellipse, rgba(96,165,250,.24), rgba(52,211,153,.10) 48%, transparent 70%);  }
html[data-folia-skin="aurora-screening"] .fx-shapes .letter { left: 0; right: 0; height: 5.2vmin; }
html[data-folia-skin="aurora-screening"] .fx-shapes .letter.top { top: 0; background: linear-gradient(180deg, rgba(0,0,0,.78), rgba(0,0,0,.35)); }
html[data-folia-skin="aurora-screening"] .fx-shapes .letter.bot { bottom: 0; background: linear-gradient(0deg, rgba(0,0,0,.78), rgba(0,0,0,.35)); }

/* v3.6.9：恢复被清理动画属性时移除的基础几何造型（射线 / 频谱环 / 轨道 / 聚光 / 雷达 / 卷盘） */
.fx-rays { position: absolute; left: var(--fx-x, 22%); top: var(--fx-y, 50%); width: var(--fx-size, 76vmin); height: var(--fx-size, 76vmin); margin: calc(var(--fx-size, 76vmin) * -.5) 0 0 calc(var(--fx-size, 76vmin) * -.5); border-radius: 50%; background: repeating-conic-gradient(from 0deg, rgba(var(--fs-glow-rgb), .32) 0 5deg, transparent 5deg 22deg); -webkit-mask: radial-gradient(circle, transparent 0 40%, #000 52%, transparent 82%); mask: radial-gradient(circle, transparent 0 40%, #000 52%, transparent 82%); opacity: .16; scale: calc(.88 + var(--fs-bass, 0) * .22 + var(--fs-pulse, 0) * .10); transition: scale .08s linear; will-change: transform, scale, opacity; }
.fx-rings .r1 { position: absolute; display: block; inset: 0; border-radius: 50%; background: repeating-conic-gradient(from 0deg, rgba(var(--fs-glow-rgb), .92) 0 3deg, transparent 3deg 11deg); -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px)); mask: radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px)); opacity: .24; will-change: transform, opacity; }
.fx-rings .r2 { position: absolute; display: block; inset: 9%; border-radius: 50%; background: conic-gradient(from 90deg, transparent 0 38%, rgba(var(--fs-glow-rgb), .86) 50%, transparent 62% 100%); -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1px)); mask: radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1px)); opacity: .24; will-change: transform, opacity; }
html[data-folia-skin="glass-orbit"] .fx-shapes .orbit { left: 50%; top: 50%; width: 66vmin; height: 66vmin; margin: -33vmin 0 0 -33vmin; border-radius: 50%; border: 1px solid rgba(125,211,252,.32); opacity: .5; will-change: transform, opacity; }
html[data-folia-skin="glass-orbit"] .fx-shapes .orbit.o2 { width: 46vmin; height: 46vmin; margin: -23vmin 0 0 -23vmin; border-color: rgba(129,140,248,.38); }
html[data-folia-skin="karaoke-bloom"] .fx-shapes .spot { width: 44vmin; height: 96vmin; top: -36%; left: 2%; transform-origin: 50% 0; background: conic-gradient(from 168deg at 50% 0, transparent 0 16%, rgba(251,113,133,.38) 22%, rgba(255,255,255,.18) 25%, transparent 30% 100%); opacity: .3; will-change: transform, opacity; }
html[data-folia-skin="hologram-radio"] .fx-shapes .radar { left: 50%; top: 50%; width: 84vmin; height: 84vmin; margin: -42vmin 0 0 -42vmin; border-radius: 50%; background: conic-gradient(from 0deg, transparent 0 72%, rgba(34,211,238,.34) 86%, rgba(103,232,249,.62) 96%, transparent 100%); -webkit-mask: radial-gradient(circle, transparent 0 38%, #000 40% 98%, transparent 100%); mask: radial-gradient(circle, transparent 0 38%, #000 40% 98%, transparent 100%); opacity: .32; will-change: transform, opacity; }
html[data-folia-skin="cassette-rewind"] .fx-shapes .reel { top: 50%; width: 22vmin; height: 22vmin; margin-top: -11vmin; border-radius: 50%; border: 0.5vmin solid rgba(255,255,255,.28); background: repeating-conic-gradient(rgba(255,255,255,.40) 0 8deg, transparent 8deg 60deg); box-shadow: 0 0 0 1.6vmin rgba(255,255,255,.06); opacity: .46; will-change: transform, opacity; }
html[data-folia-skin="cassette-rewind"] .fx-shapes .rl { left: 18%; margin-left: -11vmin; }
html[data-folia-skin="cassette-rewind"] .fx-shapes .rr { right: 18%; }
/* v3.6.9：所有动态图形由 updateFoliaMotion() 按真实频谱 + 鼓点逐帧驱动，CSS 只负责几何造型 */
.fx-floor-eq { position: absolute; left: 1.6vmin; right: 1.6vmin; bottom: 0.6vmin; height: 9vmin; display: flex; align-items: flex-end; gap: 0.5vmin; opacity: .62; mix-blend-mode: screen; pointer-events: none; z-index: 2; }
.fx-floor-eq i { flex: 1 1 0; height: 100%; display: block; border-radius: 2px 2px 0 0; transform-origin: 50% 100%; transform: scaleY(calc(.06 + var(--v, 0) * 1.02)); background: linear-gradient(to top, rgba(var(--fs-glow-rgb), .85), rgba(255,255,255,.72)); box-shadow: 0 0 10px rgba(var(--fs-glow-rgb), .35); }
html[data-folia-skin="noir-frame"] .fx-floor-eq i, html[data-folia-skin="mono-editorial"] .fx-floor-eq i { background: linear-gradient(to top, rgba(255,255,255,.72), rgba(255,255,255,.25)); }
html[data-folia-skin="paper-bloom"] .fx-floor-eq i { background: linear-gradient(to top, rgba(16,185,129,.75), rgba(6,95,70,.42)); }
.fx-burst { position: absolute; left: var(--fx-x, 22%); top: var(--fx-y, 50%); width: calc(var(--fx-size, 76vmin) * .74); height: calc(var(--fx-size, 76vmin) * .74); margin: calc(var(--fx-size, 76vmin) * -.37) 0 0 calc(var(--fx-size, 76vmin) * -.37); border-radius: 50%; border: 2px solid rgba(var(--fs-glow-rgb), .85); box-shadow: 0 0 28px rgba(var(--fs-glow-rgb), .45), inset 0 0 24px rgba(var(--fs-glow-rgb), .28); opacity: 0; will-change: transform, opacity; }
.fx-beatflash { position: absolute; inset: 0; background: radial-gradient(circle at var(--fx-x, 22%) var(--fx-y, 50%), rgba(var(--fs-glow-rgb), .32), transparent 52%); opacity: calc(var(--fs-pulse, 0) * .75); pointer-events: none; }
.fx-aurora b, .fx-rays, .fx-rings .r1, .fx-rings .r2, .fx-shapes > i, .fx-shapes .petal, .fx-shapes .note, .fx-sparks i, .fx-beam, .fx-burst { will-change: transform, opacity; }
/* 图形在无 JS 首帧时也保持合理的静态形态 */
html[data-folia-skin] .fx-shapes .shard { opacity: .42; }
html[data-folia-skin] .fx-shapes .vu b { rotate: calc(-48deg + var(--fs-bass, 0) * 96deg + var(--fs-pulse, 0) * 20deg); transition: rotate .05s linear; }
html[data-folia-skin="amber-hifi"] .fx-shapes .vu.v2 b { rotate: calc(-48deg + var(--fs-mid, 0) * 96deg + var(--fs-pulse, 0) * 16deg); }

`;
}

// 舞台画廊浮层主题：根据当前选中皮肤实时换色（背景 / 高亮 / 选中描边 / 光晕）。
function skinPickerThemeVars(curSkinId) {
  const meta = skinMeta(getSkin(curSkinId));
  const hexToRgba = (hex, alpha) => {
    const h = String(hex || '').replace('#', '');
    const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
    const n = parseInt(full || '2ee673', 16);
    if (!Number.isFinite(n)) return `rgba(46,230,115,${alpha})`;
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
  };
  // 黑白社论 / 纸感花园的插画底色偏浅，直接拿来铺满全屏会让白色文字不可读；
  // 这两类改为深色底 + 同色系光晕，保证画廊文字清晰同时仍能一眼看出皮肤配色。
  const lum = (hex) => {
    const h = String(hex || '').replace('#', '');
    const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
    const n = parseInt(full || '000000', 16);
    if (!Number.isFinite(n)) return 0;
    return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  };
  const lightBg = lum(meta.bg[0]) > 0.55 || lum(meta.bg[1]) > 0.55;
  return [
    `--pk-a:${meta.accent}`,
    `--pk-glow:${hexToRgba(meta.accent, 0.24)}`,
    `--pk-glow-soft:${hexToRgba(meta.accent, 0.14)}`,
    `--pk-bg0:${lightBg ? '#17181b' : meta.bg[0]}`,
    `--pk-bg1:${lightBg ? '#0b0c0e' : meta.bg[1]}`,
    `--pk-rail:${hexToRgba(meta.accent, 0.08)}`,
  ].join(';');
}

function skinCategoryMeta(catId) {
  return SKIN_CATEGORIES.find((c) => c.id === catId) || SKIN_CATEGORIES[0];
}

function skinCategoryLabel(catId) {
  return skinCategoryMeta(catId).title;
}

function skinsInCategory(catId) {
  if (catId === 'default') return [getSkin('default'), ...NATIVE_STAGES];
  return SKIN_STAGES.filter((s) => skinMeta(s).category === catId);
}

function skinArtSvg(skin) {
  const meta = skinMeta(skin);
  const c = meta.covers;
  const a = meta.accent;
  const id = skin && skin.id ? skin.id : 'prism-stage';
  const engine = skinEngine(skin);
  const gid = `bg-${id}`;
  const defs = `<defs>
    <linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${meta.bg[0]}"/><stop offset="1" stop-color="${meta.bg[1]}"/></linearGradient>
    <linearGradient id="sh-${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c[0]}"/><stop offset="1" stop-color="${c[2]}"/></linearGradient>
    <linearGradient id="ac-${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${c[1]}"/></linearGradient>
    <linearGradient id="gl-${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".34"/><stop offset=".5" stop-color="#fff" stop-opacity=".04"/><stop offset="1" stop-color="#fff" stop-opacity=".16"/></linearGradient>
  </defs>`;
  const bg = `<rect width="640" height="360" fill="url(#${gid})"/>`;

  // 每套皮肤的标志性氛围图层（位于舞台 UI 之下）
  let motif = '';
  switch (meta.art) {
    case 'prism':
      motif = `<polygon points="0,280 360,30 470,0 200,360" fill="${a}" opacity=".18"/><polygon points="300,360 640,100 640,220 430,360" fill="${c[1]}" opacity=".16"/><polygon points="40,0 190,0 20,220 0,220" fill="${c[0]}" opacity=".12"/>`;
      break;
    case 'dawn':
      motif = `<circle cx="486" cy="94" r="92" fill="${c[1]}" opacity=".26"/><circle cx="486" cy="94" r="54" fill="${c[1]}" opacity=".82"/><ellipse cx="320" cy="372" rx="420" ry="120" fill="${meta.bg[1]}" opacity=".55"/><ellipse cx="160" cy="360" rx="280" ry="84" fill="${a}" opacity=".14"/>`;
      break;
    case 'film':
      motif = `<rect x="0" y="0" width="640" height="24" fill="#000" opacity=".7"/><rect x="0" y="336" width="640" height="24" fill="#000" opacity=".7"/>${[0,1,2,3].map((i)=>`<rect x="${30+i*156}" y="8" width="28" height="9" rx="2" fill="#fff" opacity=".35"/><rect x="${30+i*156}" y="343" width="28" height="9" rx="2" fill="#fff" opacity=".35"/>`).join('')}<polygon points="540,0 640,0 400,360 300,360" fill="#fff" opacity=".06"/>`;
      break;
    case 'orbit':
      motif = `<ellipse cx="320" cy="184" rx="290" ry="108" fill="none" stroke="${a}" stroke-opacity=".30" stroke-width="2" transform="rotate(-12 320 184)"/><ellipse cx="320" cy="184" rx="232" ry="76" fill="none" stroke="${c[1]}" stroke-opacity=".38" stroke-width="2" transform="rotate(13 320 184)"/><circle cx="574" cy="132" r="7" fill="${a}"/><circle cx="76" cy="226" r="5" fill="${c[1]}"/>`;
      break;
    case 'editorial':
      motif = `<text x="36" y="262" font-family="Georgia, serif" font-size="190" font-weight="700" fill="${c[0]}" opacity=".10">Aa</text><rect x="396" y="42" width="196" height="2" fill="${c[0]}" opacity=".35"/><rect x="396" y="60" width="140" height="2" fill="${c[0]}" opacity=".22"/>`;
      break;
    case 'karaoke':
      motif = `<polygon points="86,0 320,360 40,360" fill="${a}" opacity=".16"/><polygon points="520,0 650,300 410,360" fill="${c[1]}" opacity=".14"/><circle cx="540" cy="82" r="90" fill="${a}" opacity=".12"/>`;
      break;
    case 'pod':
      motif = `<circle cx="168" cy="180" r="150" fill="none" stroke="${a}" stroke-opacity=".26" stroke-width="2"/><circle cx="168" cy="180" r="198" fill="none" stroke="${a}" stroke-opacity=".14" stroke-width="2"/><circle cx="168" cy="180" r="116" fill="${a}" opacity=".08"/>`;
      break;
    case 'jazz':
      motif = `<circle cx="500" cy="180" r="124" fill="${a}" opacity=".10"/><circle cx="120" cy="308" r="150" fill="${c[1]}" opacity=".12"/><text x="512" y="112" font-family="Arial, sans-serif" font-size="32" fill="${a}" opacity=".45">♪</text><text x="446" y="286" font-family="Arial, sans-serif" font-size="24" fill="#fff" opacity=".28">♫</text>`;
      break;
    case 'arcade':
      motif = `${[0,1,2,3,4,5].map((i)=>`<rect x="${26+((i*107)%560)}" y="${16+((i*61)%300)}" width="${10+((i*11)%16)}" height="${10+((i*7)%16)}" fill="${c[i%4]}" opacity=".42"/>`).join('')}<rect x="0" y="92" width="640" height="2" fill="${a}" opacity=".45"/><rect x="0" y="286" width="640" height="2" fill="${a}" opacity=".3"/>`;
      break;
    case 'paper':
      motif = `<circle cx="530" cy="72" r="80" fill="${a}" opacity=".16"/><ellipse cx="70" cy="318" rx="120" ry="56" fill="${a}" opacity=".12"/><ellipse cx="590" cy="318" rx="110" ry="48" fill="${c[1]}" opacity=".18"/><path d="M560 180c30-46 76-56 84-50 8 34-18 72-68 80z" fill="${a}" opacity=".24"/>`;
      break;
    case 'holo':
      motif = `<circle cx="510" cy="180" r="124" fill="none" stroke="${a}" stroke-opacity=".26" stroke-width="2"/><circle cx="510" cy="180" r="86" fill="none" stroke="${a}" stroke-opacity=".20" stroke-width="2"/><path d="M510 180L604 110A124 124 0 00642 180Z" fill="${a}" opacity=".12"/>`;
      break;
    case 'hifi':
      motif = `<circle cx="538" cy="72" r="112" fill="${a}" opacity=".12"/><rect x="24" y="24" width="150" height="30" rx="15" fill="#000" opacity=".22"/><circle cx="52" cy="39" r="7" fill="${a}" opacity=".7"/>`;
      break;
    case 'tape':
      motif = `<circle cx="150" cy="300" r="104" fill="none" stroke="#fff" stroke-opacity=".08" stroke-width="2"/><circle cx="520" cy="66" r="90" fill="none" stroke="#fff" stroke-opacity=".08" stroke-width="2"/>`;
      break;
    case 'cinema':
      motif = `<polygon points="0,0 96,0 72,360 0,360" fill="#000" opacity=".55"/><polygon points="640,0 544,0 568,360 640,360" fill="#000" opacity=".55"/><polygon points="320,26 112,336 528,336" fill="${a}" opacity=".14"/>`;
      break;
    default:
      motif = `<circle cx="560" cy="64" r="120" fill="#fff" opacity=".035"/><rect x="0" y="0" width="640" height="6" fill="#fff" opacity=".08"/>`;
  }

  // 完整横屏舞台卡面：按宿主四类引擎画出对应的微缩界面
  let ui = '';
  const chrome = `<rect x="0" y="0" width="640" height="360" fill="url(#gl-${id})" opacity=".22"/>
    <rect x="20" y="18" width="68" height="22" rx="11" fill="#000" opacity=".32"/><circle cx="33" cy="29" r="4" fill="${a}"/><rect x="42" y="26" width="36" height="5" rx="2.5" fill="#fff" opacity=".78"/>
    <circle cx="590" cy="29" r="11" fill="#000" opacity=".28"/><circle cx="590" cy="29" r="4" fill="#fff" opacity=".72"/>
    <circle cx="558" cy="29" r="11" fill="#000" opacity=".28"/><rect x="555" y="26" width="6" height="6" rx="1.5" fill="${a}"/>`;
  if (engine === 'folia-canvas-mosaic') {
    const gap = skin && skin.values ? Number(skin.values.tileGap) || 2 : 2;
    const g = Math.max(0, Math.min(7, gap + 1));
    const tiles = [];
    for (let r = 0; r < 3; r += 1) {
      for (let col = 0; col < 4; col += 1) {
        const w = (640 - g * 5) / 4;
        const h = 88;
        tiles.push(`<rect x="${g + col * (w + g)}" y="${g + r * (h + g)}" width="${w}" height="${h}" rx="${meta.art === 'paper' ? 8 : 3}" fill="${c[(r * 4 + col) % 4]}" opacity="${0.34 + ((r * 4 + col) % 3) * 0.2}"/>`);
      }
    }
    ui = `<g opacity=".92">${tiles.join('')}</g>
      <rect x="0" y="0" width="640" height="360" fill="${meta.bg[1]}" opacity=".16"/>
      <rect x="26" y="300" width="250" height="16" rx="8" fill="#000" opacity=".55"/><rect x="34" y="305" width="120" height="6" rx="3" fill="#fff" opacity=".82"/>
      <rect x="510" y="300" width="104" height="16" rx="8" fill="#000" opacity=".45"/><rect x="520" y="306" width="60" height="4" rx="2" fill="${a}" opacity=".9"/>`;
  } else if (engine === 'coverflow-3d') {
    ui = `<ellipse cx="320" cy="306" rx="230" ry="26" fill="#000" opacity=".35"/>
      <g transform="translate(320 178)"><rect x="-228" y="-76" width="132" height="152" rx="12" fill="${c[1]}" opacity=".38" transform="skewY(7) translate(-24 0)"/><rect x="96" y="-76" width="132" height="152" rx="12" fill="${c[3]}" opacity=".42" transform="skewY(-7) translate(24 0)"/><rect x="-78" y="-96" width="156" height="192" rx="16" fill="url(#sh-${id})" stroke="${a}" stroke-opacity=".65" stroke-width="2"/><rect x="-64" y="-82" width="128" height="128" rx="10" fill="${c[2]}" opacity=".74"/><circle cx="0" cy="-18" r="30" fill="${a}" opacity=".78"/><rect x="-46" y="60" width="92" height="8" rx="4" fill="#fff" opacity=".62"/><rect x="-32" y="76" width="64" height="6" rx="3" fill="#fff" opacity=".32"/></g>
      <rect x="20" y="326" width="600" height="12" rx="6" fill="#000" opacity=".38"/><rect x="20" y="326" width="196" height="12" rx="6" fill="url(#ac-${id})"/><circle cx="216" cy="332" r="6" fill="#fff"/>`;
  } else if (engine === 'folia-vinyl-clock') {
    ui = `<circle cx="456" cy="190" r="118" fill="#0a0a0d" stroke="${a}" stroke-opacity=".55" stroke-width="3"/><circle cx="456" cy="190" r="94" fill="none" stroke="#fff" stroke-opacity=".10" stroke-width="1.5"/><circle cx="456" cy="190" r="72" fill="none" stroke="#fff" stroke-opacity=".08" stroke-width="1.5"/><circle cx="456" cy="190" r="48" fill="${c[1]}"/><circle cx="456" cy="190" r="12" fill="${a}"/><g transform="translate(456 190) rotate(34)"><rect x="0" y="-4" width="132" height="8" rx="4" fill="#000" opacity=".55"/><circle cx="128" cy="0" r="10" fill="${a}"/></g>
      <rect x="46" y="84" width="188" height="60" rx="12" fill="#000" opacity=".26"/><text x="62" y="128" font-family="Arial, sans-serif" font-size="42" font-weight="800" fill="#fff" opacity=".94">22:08</text><rect x="62" y="140" width="94" height="5" rx="2.5" fill="${a}" opacity=".85"/>
      <rect x="46" y="246" width="208" height="16" rx="8" fill="#000" opacity=".35"/><rect x="54" y="251" width="126" height="6" rx="3" fill="${a}" opacity=".85"/><rect x="54" y="275" width="162" height="6" rx="3" fill="#fff" opacity=".28"/>
      <rect x="46" y="306" width="210" height="12" rx="6" fill="#000" opacity=".34"/><rect x="46" y="306" width="78" height="12" rx="6" fill="url(#ac-${id})"/>`;
  } else {
    // landscape-studio：左封面（或黑胶） + 右标题/歌词 + 底部进度条
    const splitX = meta.art === 'editorial' ? 54 : 48;
    const coverX = splitX - 34;
    const coverSize = meta.art === 'editorial' ? 164 : 152;
    const coverY = 122 - coverSize / 2;
    const extra = meta.art === 'jazz' ? `<circle cx="${coverX + coverSize + 8}" cy="${112}" r="92" fill="#0b0b10" stroke="${a}" stroke-opacity=".5" stroke-width="2"/><circle cx="${coverX + coverSize + 8}" cy="${112}" r="30" fill="${c[1]}"/>` : '';
    const textX = splitX + 158;
    ui = `${extra}
      <g transform="rotate(${meta.art === 'prism' ? -4 : 0} ${coverX + coverSize / 2} 112)">
        <rect x="${coverX + 8}" y="${coverY + 10}" width="${coverSize}" height="${coverSize}" rx="${meta.art === 'film' ? 4 : 24}" fill="#000" opacity=".38"/>
        <rect x="${coverX}" y="${coverY}" width="${coverSize}" height="${coverSize}" rx="${meta.art === 'film' ? 4 : 24}" fill="url(#sh-${id})" stroke="${a}" stroke-opacity=".62" stroke-width="3"/>
        <rect x="${coverX + 18}" y="${coverY + 18}" width="${coverSize - 36}" height="${coverSize - 36}" rx="${meta.art === 'film' ? 2 : 16}" fill="${c[2]}" opacity=".72"/>
        <circle cx="${coverX + coverSize / 2}" cy="${coverY + coverSize / 2}" r="30" fill="${a}" opacity=".86"/>
        <circle cx="${coverX + coverSize / 2}" cy="${coverY + coverSize / 2}" r="10" fill="${c[3]}" opacity=".9"/>
      </g>
      <rect x="${textX}" y="86" width="54" height="18" rx="9" fill="${a}" opacity=".2" stroke="${a}" stroke-opacity=".5" stroke-width="1"/>
      <rect x="${textX + 12}" y="92" width="30" height="5" rx="2.5" fill="${a}"/>
      <rect x="${textX}" y="118" width="${meta.art === 'karaoke' ? 176 : 142}" height="16" rx="8" fill="#fff" opacity=".9"/>
      <rect x="${textX}" y="142" width="${meta.art === 'editorial' ? 92 : 112}" height="12" rx="6" fill="#fff" opacity=".48"/>
      <rect x="${textX}" y="176" width="${meta.art === 'karaoke' ? 166 : 132}" height="8" rx="4" fill="${a}" opacity=".82"/>
      <rect x="${textX}" y="194" width="${meta.art === 'karaoke' ? 148 : 106}" height="7" rx="3.5" fill="#fff" opacity=".34"/>
      <rect x="${textX}" y="212" width="${meta.art === 'karaoke' ? 136 : 88}" height="7" rx="3.5" fill="#fff" opacity=".22"/>
      <rect x="${textX}" y="258" width="${meta.art === 'editorial' ? 150 : 132}" height="5" rx="2.5" fill="#fff" opacity=".18"/><rect x="${textX}" y="258" width="${meta.art === 'editorial' ? 64 : 52}" height="5" rx="2.5" fill="url(#ac-${id})"/><circle cx="${textX + 52}" cy="260.5" r="6" fill="#fff" opacity=".85"/>
      <g transform="translate(${textX + 16} 296)" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2" stroke-linecap="round"><path d="M0-9L14 0 0 9z" fill="#fff" fill-opacity=".78" stroke="none"/><path d="M20 0h14M20-9v18"/><path d="M48 0h12M58-9v18"/></g>`;
    if (meta.art === 'editorial') {
      ui += `<text x="${textX + 168}" y="150" font-family="Georgia, serif" font-size="54" font-weight="700" fill="${c[0]}" opacity=".22">Aa</text><rect x="${textX}" y="232" width="176" height="2" fill="${c[0]}" opacity=".35"/>`;
    }
  }
  const footer = `<rect x="20" y="338" width="600" height="4" rx="2" fill="#000" opacity=".35"/><rect x="20" y="338" width="208" height="4" rx="2" fill="${a}" opacity=".85"/><circle cx="228" cy="340" r="5" fill="#fff"/>`;
  return `<svg class="art" data-face="stage" aria-label="${skin && skin.label ? skin.label : ''} 舞台卡面预览" viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${defs}${bg}${motif}${ui}${chrome}${footer}</svg>`;
}

function hexRgbTriplet(hex) {
  const h = String(hex || '#22c55e').replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full || '22c55e', 16);
  if (!Number.isFinite(n)) return '34,197,94';
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
}

// v3.6.8 全新动效层：每套舞台拥有独立的动态图形 + 通用极光/光束/频谱画布 + 逐频段均衡器。
function foliaFxHtml(skin) {
  const id = skin && skin.id ? skin.id : 'prism-stage';
  const eqBars = (count, cls) => Array.from({ length: count }, (_, i) =>
    `<i class="${cls}" style="--i:${i};--v:var(--fs-b${i % 16},0)"></i>`
  ).join('');
  const sparks = Array.from({ length: 12 }, (_, i) =>
    `<i style="left:${(i * 37 + 9) % 94}%;top:${(i * 53 + 7) % 88}%;animation-delay:${-((i % 6) * 1.1)}s"></i>`
  ).join('');
  let shapes = '';
  switch (id) {
    case 'prism-stage':
      shapes = Array.from({ length: 6 }, (_, i) => `<i class="shard s${i + 1}"></i>`).join('');
      break;
    case 'velvet-dawn':
      shapes = `<i class="sun"></i><i class="hill h1"></i><i class="hill h2"></i>`;
      break;
    case 'noir-frame':
      shapes = `<i class="film top"></i><i class="film bot"></i><i class="gate"></i>`;
      break;
    case 'glass-orbit':
      shapes = `<i class="orbit o1"><b></b></i><i class="orbit o2"><b></b></i><i class="gcard g1"></i><i class="gcard g2"></i>`;
      break;
    case 'mono-editorial':
      shapes = `<i class="bigtype">Aa</i><i class="rule r1"></i><i class="rule r2"></i><i class="rule r3"></i><i class="col c1"></i><i class="col c2"></i>`;
      break;
    case 'karaoke-bloom':
      shapes = `<i class="spot s1"></i><i class="spot s2"></i><i class="lyric l1"></i><i class="lyric l2"></i><i class="lyric l3"></i><div class="fx-eq">${eqBars(16, 'eq')}</div>`;
      break;
    case 'focus-pod':
      shapes = `<i class="focus-core"></i><i class="focus-dot d1"></i><i class="focus-dot d2"></i>`;
      break;
    case 'midnight-jazz':
      shapes = `<i class="smoke m1"></i><i class="smoke m2"></i><i class="note n1">♪</i><i class="note n2">♫</i><i class="note n3">♪</i>`;
      break;
    case 'pixel-arcade':
      shapes = `<i class="pixel-grid"></i><i class="scan"></i><div class="fx-eq">${eqBars(16, 'px')}</div>`;
      break;
    case 'paper-bloom':
      shapes = `<i class="sunpaper"></i>${Array.from({ length: 6 }, (_, i) => `<i class="petal p${i + 1}"></i>`).join('')}`;
      break;
    case 'hologram-radio':
      shapes = `<i class="radar"></i><i class="holo-grid"></i><i class="holo-scan"></i><div class="fx-eq">${eqBars(16, 'holo')}</div>`;
      break;
    case 'amber-hifi':
      shapes = `<i class="filament"></i><i class="vu v1"><b></b></i><i class="vu v2"><b></b></i><i class="amber-line"></i>`;
      break;
    case 'cassette-rewind':
      shapes = `<i class="reel rl"><b></b></i><i class="reel rr"><b></b></i><i class="tape-line"></i><div class="fx-eq">${eqBars(12, 'tape')}</div>`;
      break;
    case 'aurora-screening':
      shapes = `<i class="ribbon r1"></i><i class="ribbon r2"></i><i class="ribbon r3"></i><i class="letter top"></i><i class="letter bot"></i>`;
      break;
    default:
      shapes = '';
  }
  const floorEq = `<div class="fx-floor-eq">${Array.from({ length: 16 }, (_, i) => `<i style="--v:var(--fs-b${i},0)"></i>`).join('')}</div>`;
  const back = `<div class="fx-aurora"><b class="a1"></b><b class="a2"></b><b class="a3"></b></div><div class="fx-rays"></div><div class="fx-rings"><i class="r1"></i><i class="r2"></i><i class="r3"></i></div><canvas class="fx-canvas" aria-hidden="true"></canvas><div class="fx-beatflash"></div><div class="fx-burst"></div><div class="fx-shapes">${shapes}</div>${floorEq}`;
  const front = `<div class="fx-beam"></div><div class="fx-sparks">${sparks}</div>`;
  return { back, front };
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
  defaultStage: 'skin-prism-stage', // 默认横屏入口：棱镜舞台
  activePanelTab: 'look', // look | audio | lyrics | system | about
  selectedSkin: 'prism-stage', // 当前皮肤舞台 id（14 套之一）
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
  let rawSkin = String(src.selectedSkin || src.selectedPreset || '');
  if (LEGACY_SKIN_MAP[rawSkin]) rawSkin = LEGACY_SKIN_MAP[rawSkin];
  let selectedSkin = rawSkin;
  if (!ALL_STAGES.some((p) => p.id === selectedSkin)) {
    const fallbackPool = SKIN_STAGES.filter((p) => p.id !== 'default');
    const exact = fallbackPool.find((p) => SKIN_FIELDS.every((k) => next[k] === p.values[k]));
    selectedSkin = exact ? exact.id : fallbackPool[0].id;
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
  return ALL_STAGES.find((p) => p.id === key) || SKIN_STAGES[0];
}

function matchSkinId(prefs) {
  for (const skin of ALL_STAGES) {
    if (SKIN_FIELDS.every((k) => prefs[k] === skin.values[k])) return skin.id;
  }
  return 'custom';
}

function resolveSkinState(prefs) {
  const exact = matchSkinId(prefs);
  const stored = ALL_STAGES.some((p) => p.id === prefs.selectedSkin) ? prefs.selectedSkin : SKIN_STAGES[0].id;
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
  return [selected, ...ALL_STAGES.filter((s) => s.id !== selected.id)];
}

function enabledSkinStages(prefs) {
  return orderedSkins(prefs).filter((skin) => isPlainStage(skin) || skinCategoryEnabled(prefs, skinEngine(skin)));
}

function chip(id, label, active, action, payload) {
  return { id, label, active: Boolean(active), action, payload };
}

module.exports = defineMelunePlugin({
  async setup(ctx) {
    const isDesktop = Boolean(ctx.env && ctx.env.isDesktop);
    const platformLabel = isDesktop ? '电脑端' : '手机端';
    const hasLandscapeStage = typeof ctx.registerLandscapeStage === 'function';
    const savedV9 = await ctx.storage.get(STORAGE_KEY, null);
    const legacyV8 = savedV9 || (await ctx.storage.get(LEGACY_KEY_V8, null));
    const legacyV7 = legacyV8 || (await ctx.storage.get(LEGACY_KEY_V7, null));
    const legacyV6 = legacyV7 || (await ctx.storage.get(LEGACY_KEY_V6, null));
    const legacyV5 = legacyV6 || (await ctx.storage.get(LEGACY_KEY_V5, null));
    const legacyV4 = legacyV5 || (await ctx.storage.get(LEGACY_KEY_V4, null));
    const legacyV3 = legacyV4 || (await ctx.storage.get(LEGACY_KEY_V3, null));
    const legacyV2 = legacyV3 || (await ctx.storage.get(LEGACY_KEY_V2, null));
    const legacyV1 = legacyV2 || (await ctx.storage.get(LEGACY_KEY_V1, null));
    const initialDefault = {
      ...DEFAULT_PREFS,
      activeUiTab: hasLandscapeStage ? 'landscape' : 'portrait',
      defaultStage: 'skin-prism-stage',
    };
    let prefs = sanitizePrefs(legacyV1 || initialDefault);
    // v9 migration: all 14 stages are rebuilt with new skin-* ids + dedicated art. Old v8/v7
    // skin ids map through LEGACY_SKIN_MAP to the new stages; defaultStage is re-derived.
    if (!savedV9) {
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
          const hostSkin = ALL_STAGES.find((s) => skinStageId(s) === hostStage);
          if (hostSkin) prefs = sanitizePrefs({ ...prefs, ...hostSkin.values, selectedSkin: hostSkin.id });
        }
      } catch {}
    }
    if (!savedV9) {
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
    // ===================== 专属舞台主题层 + 时钟舞台默认模式恢复 =====================
    const THEME_STYLE_ID = 'melune-folia-theme-v1';
    let themeObserver = null;
    let restoreTimer = null;
    let restoreKey = '';
    let lastArtRoot = null;
    let artClickKey = '';
    let reactiveTimer = null;
    let beatRaf = null;
    let beatSkin = '';
    let cachedPlayerStore = null;
    let fxCanvasState = null;
    let fxMotifsCache = null;
    let fxMusicPhase = 0;
    const fxBands = new Array(16).fill(0);

    function removeFxLayer(root) {
      try {
        if (root && typeof root.querySelectorAll === 'function') {
          const nodes = root.querySelectorAll('.fs-fx');
          for (let i = 0; i < nodes.length; i += 1) {
            const n = nodes[i];
            if (n && n.parentNode && typeof n.parentNode.removeChild === 'function') n.parentNode.removeChild(n);
          }
        } else if (root && root.querySelector) {
          const one = root.querySelector('.fs-fx');
          if (one && one.parentNode && typeof one.parentNode.removeChild === 'function') one.parentNode.removeChild(one);
        }
      } catch {}
      fxCanvasState = null;
      fxMotifsCache = null;
      fxMusicPhase = 0;
      fxBands.fill(0);
    }

    function ensureFxLayer(root, skinId) {
      try {
        if (typeof document === 'undefined' || !document || typeof document.createElement !== 'function') return null;
        if (!root || !skinId || isPlainStage(getSkin(skinId))) return null;
        let back = root.querySelector ? root.querySelector('.fs-back') : null;
        let front = root.querySelector ? root.querySelector('.fs-front') : null;
        if (back && front) {
          if (back.getAttribute('data-fx-skin') === skinId) return back;
          removeFxLayer(root);
          back = null;
          front = null;
        }
        const skin = getSkin(skinId);
        const meta = skinMeta(skin);
        const html = foliaFxHtml(skin);
        const rgb = hexRgbTriplet(meta.accent);
        const rawBg = String(meta.bg && meta.bg[0] ? meta.bg[0] : '#000').replace('#', '');
        const fullBg = rawBg.length === 3 ? rawBg.split('').map((c) => c + c).join('') : rawBg;
        const num = parseInt(fullBg || '000000', 16);
        const lum = Number.isFinite(num) ? (0.299 * ((num >> 16) & 255) + 0.587 * ((num >> 8) & 255) + 0.114 * (num & 255)) / 255 : 0;
        back = document.createElement('div');
        back.className = 'fs-fx fs-back';
        back.setAttribute('data-fx-skin', skinId);
        back.setAttribute('data-fx-accent', rgb);
        back.setAttribute('data-fx-light', lum > 0.55 ? '1' : '0');
        back.innerHTML = html.back;
        front = document.createElement('div');
        front.className = 'fs-fx fs-front';
        front.setAttribute('data-fx-skin', skinId);
        front.innerHTML = html.front;
        root.appendChild(back);
        root.appendChild(front);
        fxCanvasState = null;
        fxMotifsCache = null;
        fxMusicPhase = 0;
        return back;
      } catch {
        return null;
      }
    }

    function drawFoliaFx(root, frame) {
      const spect = frame.spectrum;
      let hasBandData = false;
      for (let i = 0; i < 16; i += 1) {
        let target = 0;
        if (frame.hasSpectrum && spect && spect.length) {
          const raw = spect[Math.min(i, spect.length - 1)];
          target = Math.max(0, Math.min(1, ((Number(raw) || 0) - 0.08) / 0.86));
          hasBandData = true;
        } else {
          // 无真实频谱时只做低幅度柔和呼吸，不伪造节拍
          target = Math.max(0, Math.min(1, frame.energyRaw * (0.62 - i * 0.03)));
        }
        const cur = fxBands[i];
        const k = target > cur ? 18 : 6;
        fxBands[i] = cur + (target - cur) * (1 - Math.exp(-frame.dt * k));
        try {
          root.style.setProperty(`--fs-b${i}`, fxBands[i].toFixed(2));
        } catch {}
      }
      const canvas = root.querySelector ? root.querySelector('.fx-canvas') : null;
      if (!canvas || typeof canvas.getContext !== 'function') return;
      try {
        let st = fxCanvasState;
        const cssSize = Math.max(120, Math.round(canvas.clientWidth || 300));
        if (!st || st.canvas !== canvas) {
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          const back = root.querySelector('.fs-back');
          const dpr = Math.min(2, (typeof window !== 'undefined' && window && window.devicePixelRatio) || 1);
          st = {
            canvas,
            ctx,
            cssSize,
            dpr,
            accent: (back && back.getAttribute && back.getAttribute('data-fx-accent')) || '52,211,153',
            light: Boolean(back && back.getAttribute && back.getAttribute('data-fx-light') === '1'),
          };
          canvas.width = Math.max(1, Math.round(cssSize * dpr));
          canvas.height = Math.max(1, Math.round(cssSize * dpr));
          fxCanvasState = st;
        } else if (Math.abs(st.cssSize - cssSize) > 2) {
          st.cssSize = cssSize;
          canvas.width = Math.max(1, Math.round(cssSize * st.dpr));
          canvas.height = Math.max(1, Math.round(cssSize * st.dpr));
        }
        const ctx = st.ctx;
        const size = st.cssSize;
        const dpr = st.dpr;
        const rgb = st.accent;
        const white = st.light ? '18,24,34' : '255,255,255';
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const cx = size / 2;
        const cy = size / 2;
        const t = Number(frame.phase) || 0;
        const pulse = Math.max(0, Math.min(1, frame.pulse || 0));
        const energy = Math.max(0, Math.min(1, frame.energyVar || 0));
        const bass = Math.max(0, Math.min(1, frame.bass || 0));
        const baseR = size * (0.255 + bass * 0.03 + pulse * 0.02);

        // 1) 波形环：沿圆周随 16 段频谱起伏
        ctx.beginPath();
        const pts = 72;
        for (let j = 0; j < pts; j += 1) {
          const ang = (j / pts) * Math.PI * 2;
          const val = fxBands[j % 16];
          const wobble = Math.sin(t * 1.6 + j * 0.42) * size * 0.005 * (0.35 + energy);
          const rr = baseR * 0.95 + val * size * 0.018 + wobble;
          const x = cx + Math.cos(ang) * rr;
          const y = cy + Math.sin(ang) * rr;
          if (j === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.strokeStyle = `rgba(${rgb},${(0.24 + energy * 0.3).toFixed(3)})`;
        ctx.lineWidth = Math.max(1, size * 0.004);
        ctx.stroke();

        // 2) 64 条径向频谱柱（镜像 16 段）
        const count = 64;
        ctx.lineCap = 'round';
        for (let i = 0; i < count; i += 1) {
          const mirror = i < count / 2 ? Math.floor(i / 2) : Math.floor((count - 1 - i) / 2);
          const val = fxBands[mirror % 16];
          const ang = -Math.PI / 2 + (i / count) * Math.PI * 2;
          const inner = baseR + size * 0.016;
          const len = size * (0.016 + val * 0.145 + pulse * 0.02 * (i % 2 ? 0.7 : 1));
          const cos = Math.cos(ang);
          const sin = Math.sin(ang);
          ctx.beginPath();
          ctx.moveTo(cx + cos * inner, cy + sin * inner);
          ctx.lineTo(cx + cos * (inner + len), cy + sin * (inner + len));
          ctx.strokeStyle = i % 2
            ? `rgba(${white},${(0.16 + val * 0.46).toFixed(3)})`
            : `rgba(${rgb},${(0.34 + val * 0.62).toFixed(3)})`;
          ctx.lineWidth = Math.max(1.4, size * 0.012);
          ctx.stroke();
        }

        // 3) 鼓点冲击波
        if (pulse > 0.05 && frame.realSignal) {
          for (let k = 0; k < 2; k += 1) {
            const p = pulse - k * 0.25;
            if (p <= 0.02) continue;
            const r = baseR * 1.12 + (1 - p) * size * 0.17;
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(${rgb},${(p * 0.34).toFixed(3)})`;
            ctx.lineWidth = Math.max(1, size * 0.006 * p);
            ctx.stroke();
          }
        }

        // 4) 环绕粒子：随能量与频段游走
        for (let i = 0; i < 14; i += 1) {
          const ang = t * (0.5 + (i % 3) * 0.12) + i * 2.399;
          const rad = baseR * 1.25 + Math.sin(t * 0.8 + i) * size * 0.022 + fxBands[i % 16] * size * 0.055;
          const px = cx + Math.cos(ang) * rad;
          const py = cy + Math.sin(ang) * rad;
          const pr = size * (0.0035 + energy * 0.0055) * (i % 3 === 0 ? 1.5 : 1);
          ctx.beginPath();
          ctx.arc(px, py, pr, 0, Math.PI * 2);
          ctx.fillStyle = i % 2
            ? `rgba(${white},${(0.22 + energy * 0.34).toFixed(3)})`
            : `rgba(${rgb},${(0.40 + bass * 0.45).toFixed(3)})`;
          ctx.fill();
        }
        if (!hasBandData) {
          // 保持无频谱场景柔和
          ctx.globalAlpha = 1;
        }
      } catch {}
    }


    // v3.6.9：取消与音乐脱节的慢速 CSS 动画，改为逐帧读取真实频谱 / 响度 / 鼓点，
    // 用正弦相位 + 频段能量直接驱动每个舞台专属图形的位移、旋转、缩放与透明度。
    function collectFoliaMotion(root) {
      try {
        const fxBack = root.querySelector ? root.querySelector('.fs-fx.fs-back') : null;
        if (!fxBack) return null;
        const fxFront = root.querySelector ? root.querySelector('.fs-fx.fs-front') : null;
        const list = [];
        let idx = 0;
        const add = (el, kind, ph) => {
          if (!el) return;
          list.push({ el, kind, ph: typeof ph === 'number' ? ph : idx * 1.37, idx });
          idx += 1;
        };
        if (typeof fxBack.querySelectorAll === 'function') {
          const aur = fxBack.querySelectorAll('.fx-aurora b');
          for (let i = 0; i < aur.length; i += 1) add(aur[i], 'aurora', i * 2.1);
        }
        add(fxBack.querySelector ? fxBack.querySelector('.fx-rays') : null, 'rays', 0);
        add(fxBack.querySelector ? fxBack.querySelector('.fx-rings .r1') : null, 'ring1', 0);
        add(fxBack.querySelector ? fxBack.querySelector('.fx-rings .r2') : null, 'ring2', 0);
        add(fxBack.querySelector ? fxBack.querySelector('.fx-burst') : null, 'burst', 0);
        if (fxFront) {
          add(fxFront.querySelector ? fxFront.querySelector('.fx-beam') : null, 'beam', 0);
          if (typeof fxFront.querySelectorAll === 'function') {
            const sp = fxFront.querySelectorAll('.fx-sparks i');
            for (let i = 0; i < sp.length; i += 1) add(sp[i], 'spark', i * 1.71);
          }
        }
        const shapes = fxBack.querySelector ? fxBack.querySelector('.fx-shapes') : null;
        if (shapes && shapes.children) {
          for (let i = 0; i < shapes.children.length; i += 1) {
            const el = shapes.children[i];
            const cn = typeof el.className === 'string' ? el.className : '';
            if (cn.indexOf('fx-eq') >= 0) continue;
            let kind = '';
            if (cn.indexOf('shard') >= 0) kind = 'shard';
            else if (cn.indexOf('sunpaper') >= 0) kind = 'papersun';
            else if (cn.indexOf('sun') >= 0) kind = 'sun';
            else if (cn.indexOf('hill') >= 0) kind = 'hill';
            else if (cn.indexOf('film') >= 0) kind = 'film';
            else if (cn.indexOf('gate') >= 0) kind = 'gate';
            else if (cn.indexOf('orbit') >= 0) kind = 'orbit';
            else if (cn.indexOf('gcard') >= 0) kind = 'gcard';
            else if (cn.indexOf('bigtype') >= 0) kind = 'bigtype';
            else if (cn.indexOf('rule') >= 0) kind = 'rule';
            else if (cn.indexOf('col') >= 0) kind = 'col';
            else if (cn.indexOf('spot') >= 0) kind = 'spot';
            else if (cn.indexOf('lyric') >= 0) kind = 'lyric';
            else if (cn.indexOf('focus-core') >= 0) kind = 'focus';
            else if (cn.indexOf('focus-dot') >= 0) kind = 'dot';
            else if (cn.indexOf('smoke') >= 0) kind = 'smoke';
            else if (cn.indexOf('note') >= 0) kind = 'note';
            else if (cn.indexOf('pixel-grid') >= 0) kind = 'grid';
            else if (cn.indexOf('holo-grid') >= 0) kind = 'hologrid';
            else if (cn.indexOf('scan') >= 0) kind = 'scan';
            else if (cn.indexOf('petal') >= 0) kind = 'petal';
            else if (cn.indexOf('radar') >= 0) kind = 'radar';
            else if (cn.indexOf('filament') >= 0) kind = 'filament';
            else if (cn.indexOf('amber-line') >= 0) kind = 'amberline';
            else if (cn.indexOf('reel') >= 0) kind = 'reel';
            else if (cn.indexOf('tape-line') >= 0) kind = 'tapeline';
            else if (cn.indexOf('ribbon') >= 0) kind = 'ribbon';
            else if (cn.indexOf('letter') >= 0) kind = 'letter';
            else if (cn.indexOf('vu') >= 0) kind = 'vu';
            if (kind) add(el, kind, i * 1.31);
          }
        }
        return { back: fxBack, front: fxFront, list };
      } catch {
        return null;
      }
    }

    function resetFoliaMotion(root) {
      try {
        if (fxMotifsCache && fxMotifsCache.list) {
          for (let i = 0; i < fxMotifsCache.list.length; i += 1) {
            const el = fxMotifsCache.list[i].el;
            if (el && el.style) {
              el.style.removeProperty('transform');
              el.style.removeProperty('opacity');
            }
          }
        }
      } catch {}
      fxMotifsCache = null;
      fxMusicPhase = 0;
    }

    function updateFoliaMotion(root, frame) {
      try {
        if (!root || !root.querySelector) return;
        const fxBack = root.querySelector('.fs-fx.fs-back');
        if (!fxBack) return;
        if (!fxMotifsCache || fxMotifsCache.back !== fxBack) fxMotifsCache = collectFoliaMotion(root);
        if (!fxMotifsCache) return;
        const ph = Number(frame.phase) || 0;
        const energy = Math.max(0, Math.min(1, Number(frame.energyVar) || 0));
        const bass = Math.max(0, Math.min(1, Number(frame.bass) || 0));
        const mid = Math.max(0, Math.min(1, Number(frame.mid) || 0));
        const high = Math.max(0, Math.min(1, Number(frame.high) || 0));
        const pulse = Math.max(0, Math.min(1, Number(frame.pulse) || 0));
        const n = (v, d) => Number(v).toFixed(typeof d === 'number' ? d : 2);
        for (let i = 0; i < fxMotifsCache.list.length; i += 1) {
          const item = fxMotifsCache.list[i];
          const el = item.el;
          const p = item.ph;
          const cn = typeof el.className === 'string' ? el.className : '';
          let tf = '';
          let op = null;
          switch (item.kind) {
            case 'aurora':
              tf = `translate3d(${n(Math.sin(ph * 0.42 + p) * 3.2)}%, ${n(Math.cos(ph * 0.36 + p) * 2.6)}%, 0) scale(${n(0.88 + energy * 0.14 + pulse * 0.10, 3)})`;
              op = 0.22 + energy * 0.30 + pulse * 0.14;
              break;
            case 'rays':
              tf = `rotate(${n(ph * 9, 1)}deg)`;
              op = 0.08 + mid * 0.30 + pulse * 0.22;
              break;
            case 'ring1':
              tf = `rotate(${n(ph * 16, 1)}deg)`;
              op = 0.14 + energy * 0.38 + pulse * 0.32;
              break;
            case 'ring2':
              tf = `rotate(${n(-ph * 24, 1)}deg)`;
              op = 0.10 + mid * 0.42 + pulse * 0.28;
              break;
            case 'burst':
              tf = `scale(${n(0.62 + pulse * 1.25 + energy * 0.08, 3)})`;
              op = pulse * 0.72;
              break;
            case 'beam':
              tf = `translate3d(${n(Math.sin(ph * 0.55) * 9)}%, ${n(Math.cos(ph * 0.45) * 5)}%, 0) rotate(8deg)`;
              op = 0.05 + energy * 0.16 + pulse * 0.12;
              break;
            case 'spark':
              tf = `translate3d(${n(Math.sin(ph * 0.9 + p) * 9, 1)}px, ${n(Math.cos(ph * 0.8 + p) * 11, 1)}px, 0) scale(${n(0.55 + high * 1.5 + pulse * 0.5, 2)})`;
              op = 0.08 + high * 0.62 + pulse * 0.2;
              break;
            case 'shard':
              tf = `translate3d(${n(Math.sin(ph * 0.6 + p) * 2.4)}vmin, ${n(Math.cos(ph * 0.5 + p) * 1.8)}vmin, 0) rotate(${n(p * 38 + Math.sin(ph * 0.5 + p) * 12 + pulse * 10, 1)}deg) scale(${n(0.82 + bass * 0.28 + pulse * 0.12, 3)})`;
              op = 0.22 + mid * 0.35 + pulse * 0.2;
              break;
            case 'sun':
              tf = `translate3d(${n(Math.sin(ph * 0.4) * 1.6)}%, ${n(Math.cos(ph * 0.34) * 1.2)}%, 0) scale(${n(0.92 + bass * 0.18 + pulse * 0.08, 3)})`;
              op = 0.56 + energy * 0.28 + pulse * 0.12;
              break;
            case 'hill':
              tf = `translate3d(${n(Math.sin(ph * 0.35 + p) * 2.2)}%, 0, 0) scaleY(${n(0.94 + bass * 0.10 + pulse * 0.04, 3)})`;
              break;
            case 'film': {
              const dir = cn.indexOf('bot') >= 0 ? 1 : -1;
              tf = `translate3d(${n(dir * ((ph * 22) % 10))}%, 0, 0)`;
              op = 0.78 + high * 0.12 + pulse * 0.1;
              break;
            }
            case 'gate':
              op = 0.18 + high * 0.5 + pulse * 0.25;
              break;
            case 'orbit':
              tf = `rotate(${n((cn.indexOf('o2') >= 0 ? -ph * 22 : ph * 15), 1)}deg) scale(${n(0.92 + bass * 0.10 + pulse * 0.06, 3)})`;
              op = 0.34 + energy * 0.36 + pulse * 0.2;
              break;
            case 'gcard':
              tf = `translate3d(${n(Math.sin(ph * 0.75 + p) * 3)}vmin, ${n(Math.cos(ph * 0.65 + p) * 3.5 - pulse * 1.2)}vmin, 0) rotate(${n(Math.sin(ph * 0.5 + p) * 8, 1)}deg) scale(${n(0.94 + bass * 0.10 + pulse * 0.06, 3)})`;
              op = 0.24 + mid * 0.34 + pulse * 0.12;
              break;
            case 'bigtype':
              tf = `translate3d(${n(Math.sin(ph * 0.32) * 3.5)}%, ${n(Math.cos(ph * 0.28) * 1.2)}%, 0) scale(${n(1 + bass * 0.03, 3)})`;
              op = 0.55 + energy * 0.25;
              break;
            case 'rule':
              tf = `translate3d(${n(Math.sin(ph * 0.45 + p) * 2)}%, 0, 0) scaleX(${n(0.72 + mid * 0.28 + pulse * 0.14, 3)})`;
              op = 0.30 + mid * 0.35 + pulse * 0.2;
              break;
            case 'col':
              tf = `translate3d(0, ${n(Math.sin(ph * 0.5 + p) * 1.5)}%, 0) scaleY(${n(0.82 + bass * 0.26 + pulse * 0.08, 3)})`;
              op = 0.5 + energy * 0.25;
              break;
            case 'spot':
              tf = `rotate(${n(-12 + Math.sin(ph * 0.75 + p) * 22 + pulse * 10, 1)}deg) scale(${n(0.94 + bass * 0.12 + pulse * 0.10, 3)})`;
              op = 0.20 + mid * 0.34 + pulse * 0.24;
              break;
            case 'lyric':
              tf = `translate3d(${n(Math.sin(ph * 0.9 + p) * 1.4)}%, 0, 0) scaleX(${n(0.62 + mid * 0.34 + pulse * 0.2, 3)})`;
              op = 0.28 + energy * 0.32 + pulse * 0.18;
              break;
            case 'focus':
              tf = `scale(${n(0.84 + bass * 0.22 + pulse * 0.22, 3)})`;
              op = 0.24 + energy * 0.30 + pulse * 0.22;
              break;
            case 'dot':
              tf = `translate3d(0, ${n(Math.sin(ph * 1.2 + p) * 2.2)}vmin, 0) scale(${n(0.7 + pulse * 1.5 + high * 0.4, 3)})`;
              op = 0.2 + high * 0.55 + pulse * 0.3;
              break;
            case 'smoke':
              tf = `translate3d(${n(Math.sin(ph * 0.32 + p) * 4.5)}%, ${n(Math.cos(ph * 0.27 + p) * 3.5)}%, 0) scale(${n(0.94 + bass * 0.14 + pulse * 0.08, 3)})`;
              op = 0.22 + energy * 0.28 + pulse * 0.14;
              break;
            case 'note':
              tf = `translate3d(${n(Math.sin(ph * 0.7 + p) * 2.8)}vmin, ${n(Math.cos(ph * 0.55 + p) * 3.2)}vmin, 0) rotate(${n(Math.sin(ph * 0.6 + p) * 10, 1)}deg) scale(${n(0.88 + mid * 0.18 + pulse * 0.2, 3)})`;
              op = 0.26 + mid * 0.42 + pulse * 0.16;
              break;
            case 'grid':
              tf = `translate3d(0, ${n(-((ph * 6) % 6))}vmin, 0)`;
              op = 0.20 + energy * 0.24 + pulse * 0.08;
              break;
            case 'scan':
              tf = `translate3d(0, ${n((ph * 13) % 110)}vh, 0)`;
              op = 0.16 + high * 0.55 + pulse * 0.25;
              break;
            case 'petal':
              tf = `translate3d(${n(Math.sin(ph * 0.55 + p) * 3.8)}vmin, ${n(Math.cos(ph * 0.45 + p) * 3.2)}vmin, 0) rotate(${n(Math.sin(ph * 0.5 + p) * 24 + p * 30, 1)}deg) scale(${n(0.86 + mid * 0.22 + pulse * 0.14, 3)})`;
              op = 0.30 + mid * 0.34 + pulse * 0.14;
              break;
            case 'papersun':
              tf = `translate3d(${n(Math.sin(ph * 0.3) * 1.4)}%, 0, 0) scale(${n(0.94 + bass * 0.12 + pulse * 0.06, 3)})`;
              op = 0.52 + energy * 0.25;
              break;
            case 'radar':
              tf = `rotate(${n(ph * 22 + p * 20, 1)}deg) scale(${n(0.9 + bass * 0.10 + pulse * 0.10, 3)})`;
              op = 0.16 + mid * 0.38 + pulse * 0.24;
              break;
            case 'hologrid':
              tf = `perspective(42vmin) rotateX(62deg) translate3d(0, ${n((ph * 2.2) % 5)}vmin, 0)`;
              op = 0.18 + energy * 0.26 + pulse * 0.08;
              break;
            case 'filament':
              tf = `scale(${n(0.88 + bass * 0.16 + pulse * 0.16, 3)})`;
              op = 0.36 + energy * 0.30 + pulse * 0.22;
              break;
            case 'amberline':
              tf = `scaleX(${n(0.7 + bass * 0.5 + pulse * 0.2, 3)})`;
              op = 0.35 + energy * 0.4;
              break;
            case 'reel':
              tf = `rotate(${n(ph * 50 + p * 20, 1)}deg) scale(${n(0.9 + bass * 0.08 + pulse * 0.12, 3)})`;
              op = 0.38 + energy * 0.30 + pulse * 0.14;
              break;
            case 'tapeline':
              tf = `translate3d(${n(Math.sin(ph * 0.8) * 2)}%, 0, 0)`;
              op = 0.35 + energy * 0.35 + pulse * 0.2;
              break;
            case 'ribbon':
              tf = `translate3d(${n(Math.sin(ph * 0.42 + p) * 5)}%, ${n(Math.cos(ph * 0.34 + p) * 2.5)}%, 0) rotate(${n(Math.sin(ph * 0.32 + p) * 7, 1)}deg) scale(${n(0.94 + energy * 0.12 + pulse * 0.08, 3)})`;
              op = 0.28 + energy * 0.28 + pulse * 0.14;
              break;
            case 'letter':
              tf = `translate3d(0, ${n((cn.indexOf('top') >= 0 ? -1 : 1) * (energy * 1.4))}vmin, 0)`;
              break;
            case 'vu':
              op = 0.5 + energy * 0.4 + pulse * 0.1;
              break;
            default:
              break;
          }
          if (el.style) {
            if (tf) el.style.transform = tf;
            if (op !== null) el.style.opacity = n(op, 3);
          }
        }
      } catch {}
    }

    function isPlayerPlaying() {
      try {
        return Boolean(ctx.player && typeof ctx.player.isPlaying === 'function' && ctx.player.isPlaying());
      } catch {
        return false;
      }
    }

    // 宿主把实时音频数据放在 Pinia 的 player store（audioEnergy / 16 段 audioSpectrum）。
    // 插件与宿主共享同一 WebView，可通过 Vue 挂载根节点读取只读音频能量，用于让舞台动画
    // 跟随真实歌曲响度与频段变化；取不到时不会报错，会退回柔和环境呼吸。
    function unwrapRef(v) {
      return v && typeof v === 'object' && 'value' in v ? v.value : v;
    }

    function getHostPlayerStore() {
      if (cachedPlayerStore) {
        try {
          const connected = cachedPlayerStore.$state && cachedPlayerStore.$state.currentSong;
          if (cachedPlayerStore && (connected !== false)) return cachedPlayerStore;
        } catch {
          return cachedPlayerStore;
        }
      }
      try {
        if (typeof document === 'undefined' || !document || typeof document.querySelector !== 'function') return null;
        const candidates = [];
        const direct = document.querySelector('#app') || document.querySelector('[data-v-app]');
        if (direct) candidates.push(direct);
        if (typeof document.querySelectorAll === 'function') {
          try {
            const all = document.querySelectorAll('#app, [data-v-app], [data-v-app] > *');
            for (let i = 0; i < all.length; i += 1) candidates.push(all[i]);
          } catch {}
        }
        for (let i = 0; i < candidates.length; i += 1) {
          const el = candidates[i];
          const app = el && (el.__vue_app__ || (el._vnode && el._vnode.appContext && el._vnode.appContext.app));
          const g = app && app.config && app.config.globalProperties;
          const pinia = g && g.$pinia;
          if (!pinia) continue;
          let store = null;
          if (pinia._s && typeof pinia._s.get === 'function') store = pinia._s.get('player');
          if (!store && pinia.state && pinia.state.value) store = pinia.state.value.player;
          if (store) {
            cachedPlayerStore = store;
            return store;
          }
        }
      } catch {}
      return null;
    }

    function readHostAudioState() {
      let playing = isPlayerPlaying();
      let energy = 0;
      let spectrum = null;
      const store = getHostPlayerStore();
      if (store) {
        try {
          const spPlaying = unwrapRef(store.isPlaying);
          if (typeof spPlaying === 'boolean') playing = playing || spPlaying;
          else if (typeof spPlaying === 'function') playing = playing || Boolean(spPlaying());
          const e = Number(unwrapRef(store.audioEnergy));
          if (Number.isFinite(e)) energy = Math.max(0, Math.min(1, e));
          const sp = unwrapRef(store.audioSpectrum);
          if (Array.isArray(sp) && sp.length) {
            spectrum = sp.map((v) => {
              const n = Number(unwrapRef(v));
              return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0;
            });
          }
        } catch {}
      }
      return { playing, energy, spectrum };
    }

    function stopBeatLoop() {
      if (beatRaf && typeof cancelAnimationFrame === 'function') {
        try { cancelAnimationFrame(beatRaf); } catch {}
      }
      beatRaf = null;
      beatSkin = '';
      fxCanvasState = null;
      fxBands.fill(0);
    }

    function startBeatLoop(root, skinId) {
      if (typeof requestAnimationFrame !== 'function' || typeof performance === 'undefined') return;
      if (beatRaf) return;
      beatSkin = skinId;
      const fallbackStart = performance.now();
      let lastT = fallbackStart;
      let smoothEnergy = 0;
      let prevEnergy = 0;
      let bass = 0;
      let mid = 0;
      let high = 0;
      let bassSlow = 0;
      let prevBands = new Array(16).fill(0);
      let fluxSlow = 0;
      let beatPulse = 0;
      let transient = 0;
      let lastSignalAt = 0;
      let lastBeatAt = 0;
      const follow = (cur, target, attack, release, dt) => {
        const k = target > cur ? attack : release;
        return cur + (target - cur) * (1 - Math.exp(-dt * k));
      };
      const step = (now) => {
        beatRaf = null;
        try {
          const rootNow = typeof document !== 'undefined' && document && typeof document.querySelector === 'function'
            ? document.querySelector('.ls-root')
            : null;
          const audio = readHostAudioState();
          if (!rootNow || !rootNow.style || !audio.playing) {
            if (rootNow && rootNow.style) zeroReactiveVars(rootNow);
            beatSkin = '';
            return;
          }
          const nowSafe = typeof now === 'number' ? now : performance.now();
          const dt = Math.min(0.10, Math.max(0.008, (nowSafe - lastT) / 1000));
          lastT = nowSafe;

          const spectrum = audio.spectrum;
          let hasSpectrum = false;
          let bassRaw = 0;
          let midRaw = 0;
          let highRaw = 0;
          if (spectrum && spectrum.length >= 8) {
            hasSpectrum = spectrum.some((v) => v > 0.02);
            const n = spectrum.length;
            const norm = (v) => Math.max(0, Math.min(1, ((Number(v) || 0) - 0.08) / 0.86));
            const avg = (a, b) => {
              let sum = 0;
              const s = Math.max(0, a);
              const e = Math.min(b, n);
              for (let i = s; i < e; i += 1) sum += norm(spectrum[i]);
              return e > s ? sum / (e - s) : 0;
            };
            // 低频 0-2 段加权（对应鼓点 / bass），中频 3-8 段（旋律 / 人声），高频 9-15 段
            bassRaw = Math.min(1, ((Number(spectrum[0]) || 0) * 0.45 + (Number(spectrum[1]) || 0) * 0.35 + (Number(spectrum[2]) || 0) * 0.20));
            bassRaw = norm(bassRaw);
            midRaw = avg(Math.min(3, n - 1), Math.min(9, n));
            highRaw = avg(Math.min(9, n - 1), n);
          }
          let flux = 0;
          if (hasSpectrum) {
            const normB = (v) => Math.max(0, Math.min(1, ((Number(v) || 0) - 0.08) / 0.86));
            for (let bi = 0; bi < 16; bi += 1) {
              const cur = normB(spectrum[Math.min(bi, spectrum.length - 1)]);
              flux += Math.max(0, cur - prevBands[bi]);
              prevBands[bi] = cur;
            }
            flux /= 16;
          }
          fluxSlow = follow(fluxSlow, flux, 3.0, 1.2, dt);
          const energyRaw = audio.energy;
          if (!hasSpectrum && energyRaw > 0) {
            bassRaw = energyRaw;
            midRaw = energyRaw * 0.75;
            highRaw = energyRaw * 0.45;
          }
          const delta = energyRaw - prevEnergy;
          if (hasSpectrum || Math.abs(delta) > 0.02) lastSignalAt = nowSafe;
          const realSignal = (nowSafe - lastSignalAt) < 3200 && (hasSpectrum || energyRaw > 0.02);

          smoothEnergy = follow(smoothEnergy, energyRaw, 10, 3.0, dt);
          bass = follow(bass, bassRaw, 22, 4.2, dt);
          mid = follow(mid, midRaw, 10, 3.6, dt);
          high = follow(high, highRaw, 16, 5.2, dt);
          bassSlow = follow(bassSlow, bassRaw, 2.0, 1.5, dt);
          transient = Math.max(transient * Math.exp(-dt * 7.0), Math.min(1, Math.max(0, delta) * 8));

          // 低频鼓点检测：当前低频明显高于慢速均值时打一拍，再按指数衰减
          let hit = false;
          if (realSignal && hasSpectrum) {
            const threshold = Math.max(0.10, bassSlow * 1.22);
            const bassHit = bassRaw > threshold && (bassRaw - bassSlow) > 0.03;
            const fluxHit = flux > Math.max(0.03, fluxSlow * 1.45) && flux > 0.025;
            hit = (bassHit || fluxHit) && (nowSafe - lastBeatAt) > 110;
          }
          if (hit) {
            beatPulse = 1;
            lastBeatAt = nowSafe;
          } else {
            beatPulse *= Math.exp(-dt * 7.2);
          }
          if (!hasSpectrum && realSignal) beatPulse = Math.max(beatPulse, transient);

          let energyVar;
          let bassVar;
          let midVar;
          let highVar;
          let beatVar;
          let pulseVar;
          let swayVar;
          if (realSignal) {
            // 真实响度 + 分频能量 + 鼓点起音；所有舞台的动效都由这组变量直接驱动
            pulseVar = Math.min(1.15, Math.max(beatPulse, transient * 0.85));
            energyVar = Math.min(1, smoothEnergy);
            bassVar = Math.min(1.15, bass * 0.9 + pulseVar * 0.22);
            midVar = mid;
            highVar = high;
            beatVar = Math.min(1.2, Math.max(beatPulse * 0.92, bass * 0.68 + pulseVar * 0.28));
            swayVar = 0.5 + 0.5 * Math.sin((nowSafe - fallbackStart) / 1000 * 0.9 + mid * 2.4);
          } else {
            // 无频谱/能量数据时只做很轻的慢呼吸，不抢拍、不与旋律打架
            const t = (nowSafe - fallbackStart) / 1000;
            const ambient = 0.5 + 0.5 * Math.sin(t * Math.PI * 0.40);
            energyVar = 0.24 + ambient * 0.09;
            bassVar = 0.18 + ambient * 0.08;
            midVar = 0.16 + ambient * 0.07;
            highVar = 0.12 + ambient * 0.05;
            pulseVar = 0;
            beatVar = 0.14 + ambient * 0.08;
            swayVar = 0.5 + 0.5 * Math.sin(t * 0.55);
          }
          fxMusicPhase += dt * (realSignal ? (0.55 + smoothEnergy * 1.55 + beatPulse * 1.35) : 0.30);
          rootNow.style.setProperty('--fs-beat', beatVar.toFixed(3));
          rootNow.style.setProperty('--fs-pulse', pulseVar.toFixed(3));
          rootNow.style.setProperty('--fs-energy', energyVar.toFixed(3));
          rootNow.style.setProperty('--fs-bass', bassVar.toFixed(3));
          rootNow.style.setProperty('--fs-mid', midVar.toFixed(3));
          rootNow.style.setProperty('--fs-high', highVar.toFixed(3));
          rootNow.style.setProperty('--fs-sway', swayVar.toFixed(3));
          if (!isPlainStage(getSkin(skinId))) {
            const frame = {
              spectrum,
              hasSpectrum,
              energyRaw,
              dt,
              realSignal,
              pulse: pulseVar,
              energyVar,
              bass: bassVar,
              mid: midVar,
              high: highVar,
              now: nowSafe,
              phase: fxMusicPhase,
              flux,
            };
            drawFoliaFx(rootNow, frame);
            updateFoliaMotion(rootNow, frame);
          }
          beatRaf = requestAnimationFrame(step);
        } catch {
          beatRaf = null;
        }
      };
      beatRaf = requestAnimationFrame(step);
    }

    function clearReactiveVars(root) {
      try {
        if (root && root.style) {
          root.style.removeProperty('--fs-beat');
          root.style.removeProperty('--fs-pulse');
          root.style.removeProperty('--fs-sway');
          root.style.removeProperty('--fs-energy');
          root.style.removeProperty('--fs-bass');
          root.style.removeProperty('--fs-mid');
          root.style.removeProperty('--fs-high');
          for (let i = 0; i < 16; i += 1) root.style.removeProperty(`--fs-b${i}`);
        }
      } catch {}
    }

    function zeroReactiveVars(root) {
      try {
        if (root && root.style) {
          root.style.setProperty('--fs-beat', '0');
          root.style.setProperty('--fs-pulse', '0');
          root.style.setProperty('--fs-sway', '0');
          root.style.setProperty('--fs-energy', '0');
          root.style.setProperty('--fs-bass', '0');
          root.style.setProperty('--fs-mid', '0');
          root.style.setProperty('--fs-high', '0');
          for (let i = 0; i < 16; i += 1) root.style.setProperty(`--fs-b${i}`, '0');
        }
      } catch {}
    }

    function applyPlaybackReactive(root) {
      if (!root || typeof root.setAttribute !== 'function') return;
      if (pickerOpen) {
        stopBeatLoop();
        zeroReactiveVars(root);
        return;
      }
      try {
        if (typeof root.getBoundingClientRect === 'function') {
          const rect = root.getBoundingClientRect();
          if (rect && rect.width === 0 && rect.height === 0) {
            stopBeatLoop();
            zeroReactiveVars(root);
            return;
          }
        }
      } catch {}
      const skin = getSkin(prefs.selectedSkin);
      if (isPlainStage(skin)) {
        stopBeatLoop();
        resetFoliaMotion(root);
        removeFxLayer(root);
        clearReactiveVars(root);
        try {
          if (typeof root.removeAttribute === 'function') {
            root.removeAttribute('data-folia-skin');
            root.removeAttribute('data-folia-playing');
          }
        } catch {}
        return;
      }
      ensureFxLayer(root, skin.id);
      const visual = SKIN_VISUALS[skin.id] || {};
      const isReactive = visual.reactive !== false;
      const playing = isReactive && readHostAudioState().playing;
      const nextVal = playing ? '1' : '0';
      try {
        if (typeof root.getAttribute !== 'function' || root.getAttribute('data-folia-playing') !== nextVal) {
          root.setAttribute('data-folia-playing', nextVal);
        }
      } catch {}
      if (!isReactive) {
        stopBeatLoop();
        resetFoliaMotion(root);
        clearReactiveVars(root);
        return;
      }
      if (playing) {
        startBeatLoop(root, skin.id);
      } else {
        stopBeatLoop();
        resetFoliaMotion(root);
        zeroReactiveVars(root);
      }
    }

    function startReactivePolling() {
      if (reactiveTimer || typeof setInterval !== 'function' || typeof document === 'undefined' || !document || typeof document.querySelector !== 'function') return;
      reactiveTimer = setInterval(() => {
        try {
          const root = document.querySelector('.ls-root');
          if (root) applyPlaybackReactive(root);
          else stopBeatLoop();
        } catch {}
      }, 260);
    }

    function ensureHostThemeStyle() {
      try {
        if (typeof document === 'undefined' || !document) return null;
        const parent = document.head;
        if (!parent || typeof parent.appendChild !== 'function') return null;
        let el = null;
        if (typeof document.getElementById === 'function') el = document.getElementById(THEME_STYLE_ID);
        if (!el) {
          el = document.createElement('style');
          el.id = THEME_STYLE_ID;
          parent.appendChild(el);
        }
        el.textContent = skinHostThemeCss();
        return el;
      } catch {
        return null;
      }
    }

    function applyHostSkinTheme(skinId) {
      const skin = getSkin(skinId);
      try {
        ensureHostThemeStyle();
        const isDefault = isPlainStage(skin);
        const root = typeof document !== 'undefined' && document && typeof document.querySelector === 'function'
          ? document.querySelector('.ls-root')
          : null;
        const docEl = typeof document !== 'undefined' && document ? document.documentElement : null;
        if (isDefault) {
          if (docEl && typeof docEl.removeAttribute === 'function') docEl.removeAttribute('data-folia-skin');
          if (root && typeof root.removeAttribute === 'function') {
            root.removeAttribute('data-folia-skin');
            root.removeAttribute('data-folia-playing');
          }
          removeFxLayer(root);
          stopBeatLoop();
          if (root) clearReactiveVars(root);
          return;
        }
        if (docEl && typeof docEl.setAttribute === 'function') docEl.setAttribute('data-folia-skin', skin.id);
        if (root && typeof root.setAttribute === 'function') root.setAttribute('data-folia-skin', skin.id);
        if (root) ensureFxLayer(root, skin.id);
      } catch {}
    }

    function syncHostArtStyle(root) {
      if (!root || typeof root.querySelector !== 'function') return;
      if (root !== lastArtRoot) {
        lastArtRoot = root;
        artClickKey = '';
      }
      const skin = getSkin(prefs.selectedSkin);
      const visual = SKIN_VISUALS[skin.id] || {};
      const wantVinyl = visual.art ? visual.art === 'vinyl' : Boolean(skin.values.showVinyl);
      const btn = root.querySelector('[data-ls-art-style-btn]');
      const isVinyl = Boolean(root.querySelector('[data-ls-3d-vinyl]'));
      const key = skin.id + '|' + prefs.selectedSkin;
      if (btn && isVinyl !== wantVinyl && artClickKey !== key) {
        artClickKey = key;
        try {
          btn.click();
        } catch {}
      }
    }

    // 旧宿主 setLandscapeStage 不接受 'clock'，退出横屏再进入时会回到 studio。
    // 监听宿主横屏模式属性：当重新进入横屏且模式与当前所选皮肤引擎不一致时，自动用
    // previewLandscapeStage 恢复到所选皮肤舞台；同一错配只尝试一次，避免死循环。
    function restoreHostStageIfNeeded() {
      try {
        if (typeof document === 'undefined' || !document || typeof document.querySelector !== 'function') return;
        const stageEl = document.querySelector('[data-orientation-stage]');
        const root = document.querySelector('.ls-root');
        if (root) {
          const curSelSkin = getSkin(prefs.selectedSkin);
          if (isPlainStage(curSelSkin)) {
            if (typeof root.removeAttribute === 'function') {
              if (root.getAttribute('data-folia-skin')) root.removeAttribute('data-folia-skin');
              if (root.getAttribute('data-folia-playing')) root.removeAttribute('data-folia-playing');
            }
            removeFxLayer(root);
          } else {
            if (typeof root.setAttribute === 'function' && root.getAttribute('data-folia-skin') !== curSelSkin.id) {
              root.setAttribute('data-folia-skin', curSelSkin.id);
            }
            ensureFxLayer(root, curSelSkin.id);
          }
          syncHostArtStyle(root);
          applyPlaybackReactive(root);
        } else {
          lastArtRoot = null;
          artClickKey = '';
          stopBeatLoop();
        }
        const mode = stageEl ? String(stageEl.getAttribute('data-landscape-mode') || '') : '';
        if (!mode) return;
        const skin = getSkin(prefs.selectedSkin);
        const desired = ENGINE_LEGACY_MODE[skinEngine(skin)] || 'studio';
        if (mode === desired) {
          restoreKey = '';
          return;
        }
        if (!hasCurrentTrack()) return;
        const key = skin.id + ':' + mode + '>' + desired;
        if (restoreKey === key) return;
        restoreKey = key;
        if (restoreTimer) clearTimeout(restoreTimer);
        restoreTimer = setTimeout(() => {
          restoreTimer = null;
          if (!hasCurrentTrack()) return;
          const cur = getSkin(prefs.selectedSkin);
          const curDesired = ENGINE_LEGACY_MODE[skinEngine(cur)] || 'studio';
          const curEl = document.querySelector('[data-orientation-stage]');
          const curMode = curEl && typeof curEl.getAttribute === 'function'
            ? String(curEl.getAttribute('data-landscape-mode') || '')
            : '';
          if (curMode === curDesired) return;
          previewLegacyStage(skinEngine(cur));
        }, 140);
      } catch {}
    }

    function installThemeObserver() {
      try {
        if (typeof MutationObserver === 'function' && typeof document !== 'undefined' && document && document.body) {
          if (themeObserver) {
            try { themeObserver.disconnect(); } catch {}
          }
          themeObserver = new MutationObserver(() => restoreHostStageIfNeeded());
          themeObserver.observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['data-landscape-mode'],
          });
        }
      } catch {
        themeObserver = null;
      }
      restoreHostStageIfNeeded();
      startReactivePolling();
    }

    function cleanupThemeHooks() {
      if (reactiveTimer) {
        clearInterval(reactiveTimer);
        reactiveTimer = null;
      }
      stopBeatLoop();
      if (restoreTimer) {
        clearTimeout(restoreTimer);
        restoreTimer = null;
      }
      if (themeObserver) {
        try { themeObserver.disconnect(); } catch {}
        themeObserver = null;
      }
      restoreKey = '';
      lastArtRoot = null;
      artClickKey = '';
      cachedPlayerStore = null;
      try {
        if (typeof document !== 'undefined' && document && document.documentElement && typeof document.documentElement.removeAttribute === 'function') {
          document.documentElement.removeAttribute('data-folia-skin');
        }
        const liveRoot = typeof document !== 'undefined' && document && typeof document.querySelector === 'function'
          ? document.querySelector('.ls-root')
          : null;
        if (liveRoot) {
          if (typeof liveRoot.removeAttribute === 'function') {
            liveRoot.removeAttribute('data-folia-skin');
            liveRoot.removeAttribute('data-folia-playing');
          }
          if (liveRoot.style && typeof liveRoot.style.removeProperty === 'function') {
            liveRoot.style.removeProperty('--fs-beat');
            liveRoot.style.removeProperty('--fs-pulse');
            liveRoot.style.removeProperty('--fs-sway');
            liveRoot.style.removeProperty('--fs-energy');
            liveRoot.style.removeProperty('--fs-bass');
            liveRoot.style.removeProperty('--fs-mid');
            liveRoot.style.removeProperty('--fs-high');
            for (let i = 0; i < 16; i += 1) liveRoot.style.removeProperty(`--fs-b${i}`);
          }
        }
        if (liveRoot) removeFxLayer(liveRoot);
        fxCanvasState = null;
        const el = typeof document !== 'undefined' && document && typeof document.getElementById === 'function'
          ? document.getElementById(THEME_STYLE_ID)
          : null;
        if (el && el.parentNode && typeof el.parentNode.removeChild === 'function') el.parentNode.removeChild(el);
      } catch {}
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
      const legacyMode = ENGINE_LEGACY_MODE[engine] || 'studio';
      try {
        ctx.ui.setLandscapeStage(stageId);
      } catch {}
      if (hostStageSnapshot() === stageId) return true;
      // Legacy hosts accept studio / mosaic / coverflow / clock here; also try 'clock' so the
      // chosen clock skin becomes the persisted landscape entry when the host bridge supports it.
      try {
        ctx.ui.setLandscapeStage(legacyMode);
      } catch {}
      return hostStageSnapshot() === legacyMode;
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
        if (!isPlainStage(skin) && !skinCategoryEnabled(prefs, engine)) continue;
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
      applyHostSkinTheme(prefs.selectedSkin);
      restoreHostStageIfNeeded();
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
    // categories (经典 / 律动 / 趣玩 / 怀旧), themed live CSS previews matching the active skin
    // and a check badge. Selecting a card re-registers skin stages (selected first) and
    // calls the host preview API so the chosen skin stage is shown immediately.
    let pickerCategory = 'hot';
    let pickerOpen = false;
    let pickerHost = null;
    let pickerShadow = null;
    let pickerDocClick = null;
    let pickerKeyDown = null;
    const PICKER_GLOBAL_KEY = '__meluneFoliaSkinPicker_v1__';

    const pickerArtCache = Object.create(null);
    function skinPreviewHtml(skin) {
      const id = (skin && skin.id) || 'prism-stage';
      if (!pickerArtCache[id]) {
        try {
          pickerArtCache[id] = skinArtSvg(skin);
        } catch {
          return skinArtSvg(skin);
        }
      }
      return pickerArtCache[id];
    }
    function pickerCardsHtml(list, curSkinId) {
      const allSkins = SKIN_STAGES;
      return list.map((skin) => {
        const meta = skinMeta(skin);
        const selected = skin.id === curSkinId;
        const serial = isPlainStage(skin)
          ? '原'
          : String(allSkins.filter((x) => !isPlainStage(x)).findIndex((x) => x.id === skin.id) + 1).padStart(2, '0');
        return `<button type="button" class="card${selected ? ' selected' : ''}" data-skin-id="${skin.id}">
          <div class="thumb">
            ${skinPreviewHtml(skin)}
            <span class="face-glare"></span>
            <span class="no">${serial}</span>
            <span class="tag">${meta.tag}</span>
            <span class="check"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>
          </div>
          <div class="label">${skin.label}</div>
          <div class="sub">${engineLabel(skinEngine(skin))} · ${meta.tag}</div>
        </button>`;
      }).join('');
    }

    function pickerCss() {
      return `
        :host { all: initial; }
        * { box-sizing: border-box; }
        .wrap { position: fixed; inset: 0; z-index: 2147483000; display: flex; padding: 18px;
          background: #07080b; background-image: radial-gradient(900px 520px at 88% -10%, var(--pk-glow), transparent 62%),
          radial-gradient(720px 460px at 6% 110%, var(--pk-glow-soft), transparent 60%),
          linear-gradient(155deg, var(--pk-bg0) 0%, #07080b 56%, var(--pk-bg1) 100%);
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif; color: #fff; }
        .shell { width: 100%; height: 100%; max-width: 1500px; margin: 0 auto; display: flex; gap: 16px; min-height: 0; }
        .rail { width: 128px; flex: 0 0 128px; display: flex; flex-direction: column; gap: 12px; padding: 16px 10px;
          border-radius: 28px; background: linear-gradient(180deg, var(--pk-rail), rgba(255,255,255,.045));
          border: 1px solid var(--pk-glow-soft); min-height: 0; }
        .brand { display: flex; align-items: center; gap: 9px; padding: 4px 4px 14px; border-bottom: 1px solid rgba(255,255,255,.08); }
        .brand-mark { width: 34px; height: 34px; border-radius: 12px; display: flex; align-items: center; justify-content: center;
          font-size: 16px; font-weight: 800; color: #07110b; background: linear-gradient(145deg, #fff, var(--pk-a)); box-shadow: 0 8px 22px var(--pk-glow); flex: 0 0 auto; }
        .brand b { display: block; font-size: 14px; line-height: 1.2; white-space: nowrap; }
        .brand small { display: block; margin-top: 2px; font-size: 8px; letter-spacing: .12em; color: rgba(255,255,255,.36); white-space: nowrap; }
        .cats { display: flex; flex-direction: column; gap: 8px; }
        .cat { width: 100%; min-width: 0; padding: 12px 2px; border: 0; border-radius: 18px; background: transparent; color: rgba(255,255,255,.58);
          display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; cursor: pointer; font-family: inherit;
          transition: background .16s ease, color .16s ease, transform .16s ease; }
        .cat:hover { color: #fff; background: rgba(255,255,255,.06); transform: translateY(-1px); }
        .cat.active { color: #07110b; background: linear-gradient(145deg, #fff, var(--pk-a)); box-shadow: 0 8px 22px var(--pk-glow); }
        .cat-ico { width: 22px; height: 22px; display: block; flex: 0 0 auto; }
        .cat-ico svg { width: 22px; height: 22px; fill: currentColor; display: block; }
        .cat-tx { display: block; font-size: 12.5px; line-height: 1; font-weight: 700; white-space: nowrap; }
        .rail-foot { margin-top: auto; padding: 12px 4px 4px; border-top: 1px solid rgba(255,255,255,.08); text-align: center; }
        .rail-foot b { display: block; font-size: 24px; line-height: 1; font-weight: 800; color: var(--pk-a); }
        .rail-foot small { display: block; margin-top: 4px; font-size: 10px; color: rgba(255,255,255,.4); white-space: nowrap; }
        .main { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; padding: 6px 4px 0; }
        .head { flex: 0 0 auto; display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 4px 6px 18px; }
        .eyebrow { font-size: 10px; font-weight: 700; letter-spacing: .16em; color: var(--pk-a); opacity: .95; }
        .head h2 { margin: 7px 0 0; font-size: 30px; line-height: 1.05; font-weight: 800; letter-spacing: -.03em; }
        .head p { margin: 8px 0 0; font-size: 12.5px; color: rgba(255,255,255,.44); }
        .close { width: 44px; height: 44px; flex: 0 0 auto; border-radius: 50%; border: 0; background: rgba(255,255,255,.09); color: #fff;
          font-size: 26px; line-height: 40px; font-weight: 300; cursor: pointer; font-family: inherit; transition: background .16s ease, transform .16s ease; }
        .close:hover { background: rgba(255,255,255,.17); transform: rotate(90deg); }
        .grid { flex: 1; min-height: 0; overflow-y: auto; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 18px 18px; align-content: start; padding: 2px 6px 14px 2px; overscroll-behavior: contain;
          -webkit-overflow-scrolling: touch; contain: layout style paint; }
        .grid::-webkit-scrollbar { width: 6px; }
        .grid::-webkit-scrollbar-thumb { background: rgba(255,255,255,.16); border-radius: 99px; }
        .card { position: relative; min-width: 0; padding: 0; border: 0; background: transparent; color: inherit; text-align: left;
          font-family: inherit; cursor: pointer; contain: layout style paint; content-visibility: auto; contain-intrinsic-size: auto 240px; }
        .thumb { position: relative; width: 100%; padding-top: 56.25%; border-radius: 20px; overflow: hidden; background: #121318;
          border: 2px solid rgba(255,255,255,.08); box-shadow: 0 12px 30px rgba(0,0,0,.28);
          transition: transform .16s ease, border-color .16s ease, box-shadow .16s ease; contain: paint; }
        @media (hover: hover) { .card:hover .thumb { transform: translateY(-3px); border-color: rgba(255,255,255,.22); } }
        .card.selected .thumb { border-color: var(--pk-a); box-shadow: 0 0 0 2px var(--pk-glow-soft), 0 16px 42px var(--pk-glow); }
        .art { position: absolute; inset: 0; width: 100%; height: 100%; display: block; background-size: cover; background-position: center; background-repeat: no-repeat; pointer-events: none; transform: scale(1.001); }
        .face-glare { position: absolute; inset: 0; z-index: 2; pointer-events: none; border-radius: inherit;
          background: linear-gradient(122deg, rgba(255,255,255,.12) 0%, transparent 24% 72%, rgba(255,255,255,.07) 100%);
          box-shadow: inset 0 0 0 1px rgba(255,255,255,.10); }
        .no { position: absolute; left: 12px; top: 12px; z-index: 3; padding: 4px 8px; border-radius: 99px; background: rgba(7,8,11,.82);
          color: #fff; font-size: 10px; font-weight: 800; letter-spacing: .08em; }
        .tag { position: absolute; left: 12px; bottom: 12px; z-index: 3; max-width: calc(100% - 58px); padding: 5px 9px; border-radius: 99px;
          background: rgba(7,8,11,.80); color: rgba(255,255,255,.86); font-size: 10.5px; font-weight: 600; white-space: nowrap; overflow: hidden;
          text-overflow: ellipsis; }
        .check { position: absolute; right: 10px; bottom: 10px; z-index: 4; width: 34px; height: 34px; border-radius: 50%;
          background: var(--pk-a); box-shadow: 0 6px 18px rgba(0,0,0,.45), 0 0 18px var(--pk-glow); display: none; align-items: center; justify-content: center; }
        .card.selected .check { display: flex; }
        .check svg { width: 19px; height: 19px; stroke: #07110b; stroke-width: 3; fill: none; stroke-linecap: round; stroke-linejoin: round; }
        .label { margin-top: 10px; padding: 0 3px; font-size: 16.5px; line-height: 1.25; font-weight: 750; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .sub { margin-top: 3px; padding: 0 3px; font-size: 11.5px; line-height: 1.35; color: rgba(255,255,255,.4); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .foot { flex: 0 0 auto; padding: 10px 6px 2px; font-size: 11px; color: rgba(255,255,255,.32); text-align: center; }
        @media (max-width: 760px) {
          .wrap { padding: 10px; }
          .shell { gap: 10px; }
          .rail { width: 76px; flex: 0 0 76px; padding: 10px 6px; border-radius: 22px; gap: 8px; }
          .brand { padding: 2px 0 10px; justify-content: center; border-bottom: 0; }
          .brand-mark { width: 36px; height: 36px; border-radius: 13px; }
          .brand b, .brand small, .rail-foot { display: none; }
          .cats { gap: 6px; }
          .cat { padding: 10px 2px; border-radius: 15px; gap: 5px; }
          .cat-ico, .cat-ico svg { width: 20px; height: 20px; }
          .cat-tx { font-size: 11px; }
          .main { padding: 2px 0 0; }
          .head { padding: 2px 2px 12px; gap: 8px; }
          .eyebrow { font-size: 8px; letter-spacing: .1em; }
          .head h2 { margin-top: 5px; font-size: 22px; }
          .head p { margin-top: 5px; font-size: 10.5px; }
          .close { width: 36px; height: 36px; font-size: 22px; line-height: 32px; }
          .grid { gap: 12px 10px; padding: 2px 2px 10px 0; }
          .thumb { border-radius: 15px; }
          .no { left: 8px; top: 8px; padding: 3px 6px; font-size: 9px; }
          .tag { display: none; }
          .check { right: 7px; bottom: 7px; width: 26px; height: 26px; }
          .check svg { width: 15px; height: 15px; }
          .label { margin-top: 7px; font-size: 13.5px; }
          .sub { font-size: 10px; }
          .foot { display: none; }
        }
        @media (max-height: 520px) {
          .brand, .rail-foot, .foot { display: none; }
          .rail { padding-top: 8px; padding-bottom: 8px; }
          .cat { padding: 7px 2px; gap: 3px; }
          .head { padding-bottom: 8px; }
          .head h2 { font-size: 21px; }
          .head p { display: none; }
        }
      `;
    }

    function pickerShellHtml(curSkinId) {
      const catMeta = skinCategoryMeta(pickerCategory);
      const list = skinsInCategory(pickerCategory);
      const cards = pickerCardsHtml(list, curSkinId);
      const cats = SKIN_CATEGORIES.map((cat) =>
        `<button type="button" class="cat${cat.id === pickerCategory ? ' active' : ''}" data-cat="${cat.id}" title="${cat.title}"><span class="cat-ico">${cat.icon}</span><span class="cat-tx">${cat.nav}</span></button>`
      ).join('');
      const themeVars = skinPickerThemeVars(curSkinId);
      return `<div class="wrap" data-picker-backdrop="1" data-active-skin="${curSkinId}" style="${themeVars}">
          <div class="shell">
            <aside class="rail">
              <div class="brand"><span class="brand-mark">镜</span><div><b>镜面画廊</b><small>SKIN STAGE</small></div></div>
              <div class="cats">${cats}</div>
              <div class="rail-foot"><b>${ALL_STAGES.length}</b><small>舞台样式</small></div>
            </aside>
            <main class="main">
              <header class="head">
                <div>
                  <div class="eyebrow">SKIN GALLERY · ${catMeta.nav}</div>
                  <h2>${catMeta.title}</h2>
                  <p>${catMeta.hint} · 当前 ${getSkin(curSkinId).label} · 共 ${list.length} 个舞台</p>
                </div>
                <button type="button" class="close" data-close-picker="1" aria-label="关闭">×</button>
              </header>
              <div class="grid">${cards}</div>
              <footer class="foot">点击任意卡片立即切换专属舞台并永久记住 · Esc / 点击遮罩关闭</footer>
            </main>
          </div>
        </div>`;
    }

    function renderPicker() {
      if (!pickerShadow) return;
      const curSkinId = resolveSkinState(prefs).id;
      const shell = pickerShellHtml(curSkinId);
      const canQuery = typeof pickerShadow.querySelector === 'function';
      const mount = canQuery ? pickerShadow.querySelector('.mount') : null;
      if (mount) {
        mount.innerHTML = shell;
        return;
      }
      // 兼容不支持 querySelector 的简化环境 / 测试桩
      const style = pickerShadow.style ? '' : `<style>${pickerCss()}</style>`;
      if (pickerShadow.style) pickerShadow.innerHTML = shell;
      else pickerShadow.innerHTML = `${style}${shell}`;
    }

    function updatePickerCategory() {
      if (!pickerShadow) return;
      const curSkinId = resolveSkinState(prefs).id;
      const catMeta = skinCategoryMeta(pickerCategory);
      const list = skinsInCategory(pickerCategory);
      const canQuery = typeof pickerShadow.querySelector === 'function';
      const wrap = canQuery ? pickerShadow.querySelector('.wrap') : null;
      if (!wrap) {
        renderPicker();
        return;
      }
      try {
        wrap.setAttribute('data-active-skin', curSkinId);
        const catsEl = wrap.querySelector('.cats');
        if (catsEl && typeof catsEl.querySelectorAll === 'function') {
          const btns = catsEl.querySelectorAll('.cat');
          for (let i = 0; i < btns.length; i += 1) {
            const b = btns[i];
            if (b && b.classList) b.classList.toggle('active', b.getAttribute('data-cat') === pickerCategory);
          }
        }
        const ey = wrap.querySelector('.eyebrow');
        const h2 = wrap.querySelector('.head h2');
        const p = wrap.querySelector('.head p');
        const grid = wrap.querySelector('.grid');
        if (ey) ey.textContent = `SKIN GALLERY · ${catMeta.nav}`;
        if (h2) h2.textContent = catMeta.title;
        if (p) p.textContent = `${catMeta.hint} · 当前 ${getSkin(curSkinId).label} · 共 ${list.length} 个舞台`;
        if (grid) {
          grid.innerHTML = pickerCardsHtml(list, curSkinId);
          if (typeof grid.scrollTo === 'function') grid.scrollTo(0, 0);
          else grid.scrollTop = 0;
        }
      } catch {
        renderPicker();
      }
    }

    function setPickingAttr(on) {
      try {
        if (typeof document === 'undefined' || !document || !document.documentElement) return;
        const root = document.documentElement;
        if (on) {
          if (typeof root.setAttribute === 'function') root.setAttribute('data-folia-picking', '1');
        } else if (typeof root.removeAttribute === 'function') {
          root.removeAttribute('data-folia-picking');
        } else if (typeof root.setAttribute === 'function') {
          root.setAttribute('data-folia-picking', '0');
        }
      } catch {}
    }

    function closePicker() {
      pickerOpen = false;
      setPickingAttr(false);
      if (pickerHost && pickerHost.style) pickerHost.style.display = 'none';
      // 关闭后立刻让音频循环按当前播放状态恢复，不必等下一次轮询
      try {
        const root = typeof document !== 'undefined' && document && typeof document.querySelector === 'function'
          ? document.querySelector('.ls-root')
          : null;
        if (root) applyPlaybackReactive(root);
      } catch {}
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
          updatePickerCategory();
        }
        return;
      }
      const skinEl = closest('[data-skin-id]');
      if (skinEl) {
        const skin = getSkin(String(skinEl.getAttribute('data-skin-id') || SKIN_STAGES[0].id));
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
      try {
        if (typeof shadow.querySelector === 'function') {
          shadow.innerHTML = `<style>${pickerCss()}</style><div class="mount"></div>`;
        }
      } catch {}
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
      setPickingAttr(true);
      stopBeatLoop();
      const liveRoot = typeof document !== 'undefined' && document && typeof document.querySelector === 'function'
        ? document.querySelector('.ls-root')
        : null;
      if (liveRoot) zeroReactiveVars(liveRoot);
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
      setPickingAttr(false);
      pickerDocClick = null;
      pickerKeyDown = null;
    }

    function cleanupAllHooks() {
      try { cleanupThemeHooks(); } catch {}
      cleanupPickerHooks();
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
          window[PICKER_GLOBAL_KEY] = { cleanup: cleanupAllHooks, open: openPicker, close: closePicker };
        }
      } catch {}
    }

    registerCapabilities();
    syncHostDefaultStage();
    applyHostSkinTheme(prefs.selectedSkin);
    installThemeObserver();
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
          // Clean compact hero: text + two stats only, so narrow screens never overlap.
          type: 'hero-banner',
          compact: true,
          title: `镜面画廊 v${PLUGIN_VERSION}`,
          subtitle: `15 个特效舞台 + 3 个宿主原生效果 · 当前：${curSkin.label} · ${platformLabel}`,
          tone: 'emerald',
          stats: [
            { label: '当前皮肤舞台', value: curSkin.label },
            { label: '启用舞台数', value: `${enabledSkinCount}/${ALL_STAGES.length}` },
          ],
        },
        {
          // Use filter-chips instead of button-row/media-grid so every host version renders
          // the full panel without a blank section (older hosts omit newer block types).
          type: 'filter-chips',
          title: '皮肤画廊与快捷预览',
          items: [
            chip('open-picker', '打开全屏皮肤画廊', false, 'openSkinPicker'),
            chip('preview-current', '进入当前皮肤', false, 'previewSelectedSkin'),
            chip('preview-mosaic', '矩阵引擎', false, 'previewLandscapeMosaic'),
            chip('preview-coverflow', '3D 引擎', false, 'previewLandscapeCoverFlow'),
          ],
        },
        {
          type: 'notice',
          tone: 'info',
          title: `横屏舞台：${ALL_STAGES.length} 个舞台样式（15 特效 + 3 宿主原生）`,
          text: '进入横屏后点右上角「皮肤」按钮打开全屏皮肤画廊：左侧首位「默认」分类包含宿主原生的默认舞台、矩阵引擎、3D 引擎与时钟屏保（不加任何皮肤主题与 FX 动效），其后是「经典 / 律动 / 趣玩 / 怀旧」；右侧每张卡片都是完整横屏舞台卡面（封面或矩阵/3D 墙/黑胶时钟微缩界面 + 标题歌词 + 进度条 + HUD），14 套特效舞台支持随真实音乐驱动的动态图形、径向频谱画布与逐频段均衡器，当前舞台带主题色描边与对勾。',
        },
        ...(hasLandscapeStage
          ? []
          : [
              {
                type: 'notice',
                tone: 'warning',
                title: `当前${platformLabel}未开放横屏舞台`,
                text: '仍可使用竖版视界、皮肤舞台参数与全部设置；横屏舞台入口已自动收起，不影响已保存的皮肤舞台记录。',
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
        ...SKIN_CATEGORIES.map((cat) => ({
          type: 'filter-chips',
          title: `${cat.title} · ${cat.hint}`,
          items: skinsInCategory(cat.id).map((p) =>
            chip(`skin-${p.id}`, p.label, curSkinId === p.id, 'selectSkinStage', { id: p.id }),
          ),
        })),
        {
          type: 'toggle',
          id: 'stage-studio',
          label: '沉浸类皮肤舞台',
          sub: `沉浸工作台引擎 · ${countByEngine('landscape-studio')} 个专属舞台`,
          value: prefs.enableStudio,
          action: 'toggleStageModule',
          payload: { key: 'enableStudio' },
        },
        {
          type: 'toggle',
          id: 'stage-mosaic',
          label: '矩阵类皮肤舞台',
          sub: `封面矩阵引擎 · ${countByEngine('folia-canvas-mosaic')} 个专属舞台`,
          value: prefs.enableMosaic,
          action: 'toggleStageModule',
          payload: { key: 'enableMosaic' },
        },
        {
          type: 'toggle',
          id: 'stage-coverflow',
          label: '3D 封面类皮肤舞台',
          sub: `3D 封面墙引擎 · ${countByEngine('coverflow-3d')} 个专属舞台`,
          value: prefs.enableCoverFlow,
          action: 'toggleStageModule',
          payload: { key: 'enableCoverFlow' },
        },
        {
          type: 'toggle',
          id: 'stage-clock',
          label: '时钟类皮肤舞台',
          sub: `黑胶时钟引擎 · ${countByEngine('folia-vinyl-clock')} 个专属舞台`,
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
          type: 'filter-chips',
          title: '黑胶时钟屏保',
          items: [chip('preview-clock', '进入时钟屏保', false, 'previewLandscapeClock')],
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
          type: 'filter-chips',
          title: '竖版封面视界',
          items: [chip('open-portrait', '进入竖版视界', false, 'openPortraitCoverWall')],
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
            { label: '启用舞台数', value: `${enabledSkinCount}/${ALL_STAGES.length}` },
            { label: '舞台 ID', value: skinStageId(curSkin) },
            { label: '运行端', value: platformLabel },
            { label: '横屏舞台', value: hasLandscapeStage ? '可用' : '未开放' },
            { label: '插件版本', value: `v${PLUGIN_VERSION}` },
          ],
        },
        {
          type: 'filter-chips',
          title: '维护',
          items: [chip('reset-defaults', '恢复默认设置', false, 'resetPrefs')],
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
            { label: '皮肤舞台', value: `${SKIN_STAGES.length} 个特效 + 3 个原生` },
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
          text: '14 套特效舞台 + 1 个默认舞台 + 3 个宿主原生效果（矩阵引擎 / 3D 引擎 / 时钟屏保）全部注册为独立横屏舞台（registerLandscapeStage），宿主当前只开放 4 类渲染引擎，本插件在每类引擎之上为舞台分别做了独立主题层、专属动态图形与完整舞台参数；默认分类中的默认舞台与三个宿主原生效果都不加载任何皮肤主题、FX 层与律动变量，完全恢复宿主原生界面。右上角「皮肤」按钮打开全屏皮肤画廊（左侧首位「默认」含默认舞台 / 矩阵引擎 / 3D 引擎 / 时钟屏保，其后经典 / 律动 / 趣玩 / 怀旧，右侧完整舞台卡面预览 + 主题色选中对勾）；默认选中棱镜舞台，黑胶时钟舞台在退出横屏再进入后自动恢复，存储升级 folia.prefs.v9 自动迁移旧皮肤。',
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
          subtitle: `镜面画廊 v${PLUGIN_VERSION} · ${platformLabel}已适配 · 15 特效 + 3 原生舞台 · 五类设置分区`,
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
          const skin = getSkin(String((payload && payload.id) || SKIN_STAGES[0].id));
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
            defaultStage: 'skin-prism-stage',
            activePanelTab: 'look',
          });
          ctx.ui.toast('已恢复默认设置');
          return;
        }
      },
    });
  },
});