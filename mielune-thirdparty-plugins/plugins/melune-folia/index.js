/**
 * melune-folia (镜面画廊) — v3.7.6
 *
 * Official melune-ext/v1 full visual stage package:
 * 1) 竖版封面视界 (歌单 | 专辑 | 歌手球面蜂窝 | 在播队列)
 * 2) 14 个全新专属横屏皮肤舞台：全部推翻重做为棱镜舞台 / 绒光晨曦 / 暗房胶片 /
 *    玻璃轨道 / 黑白社论 / 流光 K 歌 / 专注舱 / 蓝调午夜 / 像素街机 / 纸感花园 /
 *    全息电台 / 琥珀 Hi-Fi / 磁带倒带 / 极光放映厅，每套带独立插画与专属参数。
 * v3.7.6: 皮肤舞台接入当前歌曲封面主题色——从宿主播放器 store / 当前曲目 / 舞台封面图提取主色、辅色、
 *         强调色，写入舞台背景光晕、氛围层与 Canvas 场景配色，切歌自动更新、失败回退皮肤原色；
 *         流畅度再优化——复用音频状态 / 歌词特征 / 频谱缓冲 / 场景配色对象，后台隐藏时暂停 Canvas 重绘。
 * v3.7.5: 修复皮肤画廊浮层被遮挡 / 文案截断——全屏安全区适配、网格取消固定行高裁切、
 *         卡片标题与副标题允许换行完整显示、右侧内容区不被关闭按钮挤压、左侧导航可滚动；
 *         修正黑胶时钟类卡片重复显示引擎名。
 * v3.7.4: 面板改为独立全屏页面（presentation: page），五个设置页全部重做为简洁短文案布局；
 *         去掉会截断的长段落与长 kv-grid 值，舞台列表按默认 / 热门 / 歌词 / 创意 / 复古分组，
 *         所有文字可换行完整显示；同步修正旧版「23 特效 / 四类各 6 种」残留文案为 40 套 / 各 10 套。
 * v3.7.3: 四类画廊分类各 10 套、四类宿主引擎各 10 个专属舞台（共 40 套特效舞台 + 默认舞台与 3 个原生效果）；
 *         新增 17 套独立场景舞台与完整卡面；底层 120Hz 高刷优化——不节流 rAF、按真实帧间隔估算刷新率与帧预算、
 *         掉帧自动降 Canvas 内部渲染倍率、复用帧对象/频带缓冲、缓存颜色解析与 Canvas 引用、降频写调试快照。
 * v3.7.2: 重新打开皮肤画廊自动定位并高亮上次选中的舞台；底层律动引擎升级为多源音频驱动——
 *         宿主频谱 → DOM 媒体 captureStream 实时频谱 → 歌词逐字/逐行时间戳 + 副歌高潮区间 + 插值进度
 *         构造旋律/音高/16 段动态频带包络（不伪造固定 BPM）；重做 5 套律动类舞台的旋律光环、
 *         轨道弧、摇摆聚光、月晕流星与多重涟漪，让无频谱平台也能明显跟随音乐律动。
 * v3.7.1: 修复切换皮肤时旧动画循环继续运行导致串场 / 动画消失；音频循环异常自动续帧、
 *         上下文丢失恢复、ResizeObserver 尺寸监听与像素上限；移除逐帧 CSS 变量写入；
 *         修复 prevEnergy 未更新、樱花回廊拱门回跳、月相表盘渐变异常、爵士音符字体缺失；
 *         重写铬光唱片架为轻量高光弧、精修潮汐 / 落日 / 晨曦 / 棱镜 / 纸感花园细节。
 * v3.7.0: 23 套特效舞台（四类引擎各 6 种）全部改为独立 Canvas 场景与独立音频映射，
 *         删除旧版 DOM 图形动画系统；新增星云拼贴 / 铬光唱片架 / 樱花回廊 / 蓝图立方 /
 *         落日公路 / 月相表盘 / 潮汐时钟 / 余烬沙漏 / 星轨天文钟 9 套全新舞台。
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

const PLUGIN_VERSION = '3.7.6';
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
    id: 'nebula-mosaic', label: '星云拼贴', title: '星云拼贴',
    source: '参考 Folia Major 宇宙星图与 YesPlayMusic 专辑墙',
    desc: '深空星云铺满封面矩阵，星座连线与螺旋星尘随鼓点旋转，像把整片银河铺成封面墙。',
    values: {
      coverFlowStyle: 'coda', coverFlowScale: 'large', coverFlowSpread: 'wide',
      showVinyl: false, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: true, gravityStrength: 'vivid', gravityScroll: true, gravityScrollSensitivity: 'normal',
      mosaicDensity: 'spacious', tileGap: 8, showTileCaptions: true, clockStyle: 'vinyl-desk', clockShowSeconds: false,
    },
  },
  {
    id: 'chrome-deck', label: '铬光唱片架', title: '铬光唱片架',
    source: '参考 Folia Major 金属反光舞台与 MoeKoeMusic 3D 唱片架',
    desc: '液态铬金属圆盘与冷色光带沿轨道滑过封面墙，金属高光随高频闪烁。',
    values: {
      coverFlowStyle: 'coda', coverFlowScale: 'standard', coverFlowSpread: 'balanced',
      showVinyl: true, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: true, gravityStrength: 'normal', gravityScroll: true, gravityScrollSensitivity: 'normal',
      mosaicDensity: 'auto', tileGap: 4, showTileCaptions: false, clockStyle: 'vinyl-desk', clockShowSeconds: false,
    },
  },
  {
    id: 'sakura-marquee', label: '樱花回廊', title: '樱花回廊',
    source: '参考 YesPlayMusic 轻盈留白与 Folia Major 花瓣粒子舞台',
    desc: '粉色鸟居回廊环绕 3D 封面墙，花瓣随人声旋舞，鼓点时花瓣爆开。',
    values: {
      coverFlowStyle: 'aurora', coverFlowScale: 'large', coverFlowSpread: 'wide',
      showVinyl: false, rimGlow: true, highlightGlow: true, contrast: 'soft',
      gravityParallax: true, gravityStrength: 'normal', gravityScroll: true, gravityScrollSensitivity: 'brisk',
      mosaicDensity: 'auto', tileGap: 4, showTileCaptions: false, clockStyle: 'standby', clockShowSeconds: false,
    },
  },
  {
    id: 'blueprint-3d', label: '蓝图立方', title: '蓝图立方',
    source: '参考工程蓝图与 3D 等距线框立方体概念',
    desc: '深蓝蓝图网格上悬浮等距线框立方，频谱让立方体逐层展开与旋转。',
    values: {
      coverFlowStyle: 'coda', coverFlowScale: 'compact', coverFlowSpread: 'compact',
      showVinyl: true, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: true, gravityStrength: 'normal', gravityScroll: true, gravityScrollSensitivity: 'normal',
      mosaicDensity: 'compact', tileGap: 2, showTileCaptions: false, clockStyle: 'minimal', clockShowSeconds: false,
    },
  },
  {
    id: 'sunset-drive', label: '落日公路', title: '落日公路',
    source: '参考 Synthwave 复古未来主义落日与公路透视',
    desc: '霓虹落日悬在公路尽头，透视路面与车灯线随低频向观者飞驰。',
    values: {
      coverFlowStyle: 'aurora', coverFlowScale: 'large', coverFlowSpread: 'wide',
      showVinyl: true, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: true, gravityStrength: 'vivid', gravityScroll: true, gravityScrollSensitivity: 'brisk',
      mosaicDensity: 'auto', tileGap: 4, showTileCaptions: false, clockStyle: 'standby', clockShowSeconds: false,
    },
  },
  {
    id: 'lunar-dial', label: '月相表盘', title: '月相表盘',
    source: '参考天文月相盘与 Folia Major 静谧夜空',
    desc: '八相月轮围着黑胶时钟缓缓公转，每一下低频都让月晕增亮。',
    values: {
      coverFlowStyle: 'coda', coverFlowScale: 'large', coverFlowSpread: 'wide',
      showVinyl: true, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: true, gravityStrength: 'normal', gravityScroll: true, gravityScrollSensitivity: 'normal',
      mosaicDensity: 'auto', tileGap: 2, showTileCaptions: false, clockStyle: 'standby', clockShowSeconds: true,
    },
  },
  {
    id: 'tide-clock', label: '潮汐时钟', title: '潮汐时钟',
    source: '参考海洋潮汐层浪与月影水面',
    desc: '层叠海浪在屏幕底部涨落，月光倒影随中频摇曳，鼓点荡开涟漪。',
    values: {
      coverFlowStyle: 'coda', coverFlowScale: 'large', coverFlowSpread: 'wide',
      showVinyl: true, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: true, gravityStrength: 'normal', gravityScroll: true, gravityScrollSensitivity: 'normal',
      mosaicDensity: 'auto', tileGap: 2, showTileCaptions: false, clockStyle: 'minimal', clockShowSeconds: false,
    },
  },
  {
    id: 'ember-hourglass', label: '余烬沙漏', title: '余烬沙漏',
    source: '参考暗黑电影感沙漏与余烬粒子',
    desc: '黑金沙漏里的余烬随高频倾泻，低频让炉火骤亮、火星向上飘散。',
    values: {
      coverFlowStyle: 'coda', coverFlowScale: 'large', coverFlowSpread: 'wide',
      showVinyl: true, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: true, gravityStrength: 'normal', gravityScroll: true, gravityScrollSensitivity: 'normal',
      mosaicDensity: 'auto', tileGap: 2, showTileCaptions: false, clockStyle: 'vinyl-desk', clockShowSeconds: false,
    },
  },
  {
    id: 'starlight-orbit', label: '星轨天文钟', title: '星轨天文钟',
    source: '参考古典星盘与长曝光星轨摄影',
    desc: '多层星盘刻度反向旋转，金色星轨与流星随节拍划过夜空。',
    values: {
      coverFlowStyle: 'coda', coverFlowScale: 'large', coverFlowSpread: 'wide',
      showVinyl: true, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: true, gravityStrength: 'normal', gravityScroll: true, gravityScrollSensitivity: 'normal',
      mosaicDensity: 'auto', tileGap: 2, showTileCaptions: false, clockStyle: 'standby', clockShowSeconds: true,
    },
  },
  {
    id: 'golden-salon', label: '金色沙龙', title: '金色沙龙',
    source: '参考宫廷镜厅与黑金舞台',
    desc: '金色拱镜与吊灯光斑层层排开，低频推开镜面光波。',
    values: {
      coverFlowStyle: 'coda', coverFlowScale: 'large', coverFlowSpread: 'wide',
      showVinyl: false, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: false, gravityStrength: 'normal', gravityScroll: false, gravityScrollSensitivity: 'normal',
      mosaicDensity: 'spacious', tileGap: 6, showTileCaptions: true, clockStyle: 'standby', clockShowSeconds: true,
    },
  },
  {
    id: 'orchid-mosaic', label: '兰紫花墙', title: '兰紫花墙',
    source: '参考夜兰花园与矩阵花砖',
    desc: '兰紫花砖随音乐波浪般起伏，高频点亮花瓣边缘。',
    values: {
      coverFlowStyle: 'coda', coverFlowScale: 'large', coverFlowSpread: 'wide',
      showVinyl: false, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: true, gravityStrength: 'normal', gravityScroll: true, gravityScrollSensitivity: 'normal',
      mosaicDensity: 'spacious', tileGap: 6, showTileCaptions: true, clockStyle: 'vinyl-desk', clockShowSeconds: false,
    },
  },
  {
    id: 'ivory-portrait', label: '象牙画框', title: '象牙画框',
    source: '参考古典画廊与象牙浮雕',
    desc: '一排象牙画框沿透视长廊滑过，聚光灯扫过画框边缘。',
    values: {
      coverFlowStyle: 'aurora', coverFlowScale: 'large', coverFlowSpread: 'wide',
      showVinyl: true, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: true, gravityStrength: 'vivid', gravityScroll: true, gravityScrollSensitivity: 'brisk',
      mosaicDensity: 'auto', tileGap: 4, showTileCaptions: false, clockStyle: 'standby', clockShowSeconds: false,
    },
  },
  {
    id: 'poem-stream', label: '诗行瀑布', title: '诗行瀑布',
    source: '参考竖排诗句与雨幕文字',
    desc: '一行行诗句如瀑布垂落，逐字脉冲让字行发亮。',
    values: {
      coverFlowStyle: 'coda', coverFlowScale: 'large', coverFlowSpread: 'wide',
      showVinyl: false, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: false, gravityStrength: 'normal', gravityScroll: false, gravityScrollSensitivity: 'normal',
      mosaicDensity: 'spacious', tileGap: 6, showTileCaptions: true, clockStyle: 'standby', clockShowSeconds: true,
    },
  },
  {
    id: 'neon-ballad', label: '霓虹情书', title: '霓虹情书',
    source: '参考霓虹手写信与夜雨橱窗',
    desc: '霓虹手写线条在夜雨玻璃上流动，副歌点亮整封情书。',
    values: {
      coverFlowStyle: 'coda', coverFlowScale: 'large', coverFlowSpread: 'wide',
      showVinyl: false, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: false, gravityStrength: 'normal', gravityScroll: false, gravityScrollSensitivity: 'normal',
      mosaicDensity: 'spacious', tileGap: 6, showTileCaptions: true, clockStyle: 'standby', clockShowSeconds: true,
    },
  },
  {
    id: 'vinyl-poet', label: '唱片诗人', title: '唱片诗人',
    source: '参考黑胶书桌与羽毛笔',
    desc: '黑胶时钟旁墨迹与羽毛笔环绕，逐字节奏落下诗句。',
    values: {
      coverFlowStyle: 'coda', coverFlowScale: 'large', coverFlowSpread: 'wide',
      showVinyl: true, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: true, gravityStrength: 'normal', gravityScroll: true, gravityScrollSensitivity: 'normal',
      mosaicDensity: 'auto', tileGap: 2, showTileCaptions: false, clockStyle: 'vinyl-desk', clockShowSeconds: true,
    },
  },
  {
    id: 'echo-beacon', label: '回响灯塔', title: '回响灯塔',
    source: '参考海岸灯塔与回声光弧',
    desc: '灯塔光束缓缓扫过海面，歌词重音荡开一圈圈回响光弧。',
    values: {
      coverFlowStyle: 'coda', coverFlowScale: 'large', coverFlowSpread: 'wide',
      showVinyl: true, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: true, gravityStrength: 'normal', gravityScroll: true, gravityScrollSensitivity: 'normal',
      mosaicDensity: 'auto', tileGap: 2, showTileCaptions: false, clockStyle: 'vinyl-desk', clockShowSeconds: true,
    },
  },
  {
    id: 'ripple-lines', label: '涟漪歌词', title: '涟漪歌词',
    source: '参考水波投影与矩阵水面',
    desc: '封面矩阵像水面一样从中心向外荡开涟漪，歌词重音推动波心。',
    values: {
      coverFlowStyle: 'coda', coverFlowScale: 'large', coverFlowSpread: 'wide',
      showVinyl: false, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: true, gravityStrength: 'normal', gravityScroll: true, gravityScrollSensitivity: 'normal',
      mosaicDensity: 'spacious', tileGap: 6, showTileCaptions: true, clockStyle: 'vinyl-desk', clockShowSeconds: false,
    },
  },
  {
    id: 'origami-crane', label: '折纸千鹤', title: '折纸千鹤',
    source: '参考千纸鹤与折纸光影',
    desc: '一群折纸千鹤沿屏风飞过，鼓点时翅膀展开、纸影轻颤。',
    values: {
      coverFlowStyle: 'coda', coverFlowScale: 'large', coverFlowSpread: 'wide',
      showVinyl: false, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: false, gravityStrength: 'normal', gravityScroll: false, gravityScrollSensitivity: 'normal',
      mosaicDensity: 'spacious', tileGap: 6, showTileCaptions: true, clockStyle: 'standby', clockShowSeconds: true,
    },
  },
  {
    id: 'circuit-bloom', label: '电路开花', title: '电路开花',
    source: '参考电路板与赛博植物',
    desc: '电路走线随音乐生长，中频处绽开一朵朵发光电路花。',
    values: {
      coverFlowStyle: 'aurora', coverFlowScale: 'large', coverFlowSpread: 'wide',
      showVinyl: true, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: true, gravityStrength: 'vivid', gravityScroll: true, gravityScrollSensitivity: 'brisk',
      mosaicDensity: 'auto', tileGap: 4, showTileCaptions: false, clockStyle: 'standby', clockShowSeconds: false,
    },
  },
  {
    id: 'bubble-lab', label: '气泡实验室', title: '气泡实验室',
    source: '参考玻璃气泡与折射光斑',
    desc: '彩色气泡从底部升起，低频让气泡膨胀、高频让折射光闪动。',
    values: {
      coverFlowStyle: 'aurora', coverFlowScale: 'large', coverFlowSpread: 'wide',
      showVinyl: true, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: true, gravityStrength: 'vivid', gravityScroll: true, gravityScrollSensitivity: 'brisk',
      mosaicDensity: 'auto', tileGap: 4, showTileCaptions: false, clockStyle: 'standby', clockShowSeconds: false,
    },
  },
  {
    id: 'stained-glass', label: '彩窗拼贴', title: '彩窗拼贴',
    source: '参考教堂花窗与彩色玻璃',
    desc: '彩窗玻璃拼片按频谱依次点亮，低频让整面花窗透出圣光。',
    values: {
      coverFlowStyle: 'coda', coverFlowScale: 'large', coverFlowSpread: 'wide',
      showVinyl: false, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: true, gravityStrength: 'normal', gravityScroll: true, gravityScrollSensitivity: 'normal',
      mosaicDensity: 'spacious', tileGap: 6, showTileCaptions: true, clockStyle: 'vinyl-desk', clockShowSeconds: false,
    },
  },
  {
    id: 'gramophone-brass', label: '黄铜留声机', title: '黄铜留声机',
    source: '参考老上海留声机与黄铜喇叭',
    desc: '黄铜喇叭随旋律摇摆，声波像金粉一样从喇叭口扩散。',
    values: {
      coverFlowStyle: 'coda', coverFlowScale: 'large', coverFlowSpread: 'wide',
      showVinyl: false, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: false, gravityStrength: 'normal', gravityScroll: false, gravityScrollSensitivity: 'normal',
      mosaicDensity: 'spacious', tileGap: 6, showTileCaptions: true, clockStyle: 'standby', clockShowSeconds: true,
    },
  },
  {
    id: 'crt-memories', label: '显像管记忆', title: '显像管记忆',
    source: '参考 80 年代 CRT 电视与录像带',
    desc: '显像管扫描线、彩色测试条与故障错位随节拍闪动。',
    values: {
      coverFlowStyle: 'coda', coverFlowScale: 'large', coverFlowSpread: 'wide',
      showVinyl: false, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: true, gravityStrength: 'normal', gravityScroll: true, gravityScrollSensitivity: 'normal',
      mosaicDensity: 'spacious', tileGap: 6, showTileCaptions: true, clockStyle: 'vinyl-desk', clockShowSeconds: false,
    },
  },
  {
    id: 'film-premiere', label: '胶片首映', title: '胶片首映',
    source: '参考黄金年代影院霓虹与首映礼',
    desc: '首映礼灯泡招牌一圈圈跑马闪烁，胶片卷盘随旋律翻转。',
    values: {
      coverFlowStyle: 'aurora', coverFlowScale: 'large', coverFlowSpread: 'wide',
      showVinyl: true, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: true, gravityStrength: 'vivid', gravityScroll: true, gravityScrollSensitivity: 'brisk',
      mosaicDensity: 'auto', tileGap: 4, showTileCaptions: false, clockStyle: 'standby', clockShowSeconds: false,
    },
  },
  {
    id: 'pocket-radio', label: '口袋收音机', title: '口袋收音机',
    source: '参考复古便携收音机与调频刻度',
    desc: '调频指针随旋律滑动，暖色声波从刻度盘荡出。',
    values: {
      coverFlowStyle: 'coda', coverFlowScale: 'large', coverFlowSpread: 'wide',
      showVinyl: true, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: true, gravityStrength: 'normal', gravityScroll: true, gravityScrollSensitivity: 'normal',
      mosaicDensity: 'auto', tileGap: 2, showTileCaptions: false, clockStyle: 'vinyl-desk', clockShowSeconds: true,
    },
  },
  {
    id: 'moon-projection', label: '露天放映', title: '露天放映',
    source: '参考露天电影与月光放映机',
    desc: '放映机光束穿过夜色，胶片颗粒与月光云层一起流动。',
    values: {
      coverFlowStyle: 'coda', coverFlowScale: 'large', coverFlowSpread: 'wide',
      showVinyl: true, rimGlow: true, highlightGlow: true, contrast: 'high',
      gravityParallax: true, gravityStrength: 'normal', gravityScroll: true, gravityScrollSensitivity: 'normal',
      mosaicDensity: 'auto', tileGap: 2, showTileCaptions: false, clockStyle: 'vinyl-desk', clockShowSeconds: true,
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
  'golden-salon': 'landscape-studio',
  'orchid-mosaic': 'folia-canvas-mosaic',
  'ivory-portrait': 'coverflow-3d',
  'poem-stream': 'landscape-studio',
  'neon-ballad': 'landscape-studio',
  'vinyl-poet': 'folia-vinyl-clock',
  'echo-beacon': 'folia-vinyl-clock',
  'ripple-lines': 'folia-canvas-mosaic',
  'origami-crane': 'landscape-studio',
  'circuit-bloom': 'coverflow-3d',
  'bubble-lab': 'coverflow-3d',
  'stained-glass': 'folia-canvas-mosaic',
  'gramophone-brass': 'landscape-studio',
  'crt-memories': 'folia-canvas-mosaic',
  'film-premiere': 'coverflow-3d',
  'pocket-radio': 'folia-vinyl-clock',
  'moon-projection': 'folia-vinyl-clock',
  'default': 'landscape-studio',
  'nebula-mosaic': 'folia-canvas-mosaic',
  'chrome-deck': 'coverflow-3d',
  'sakura-marquee': 'coverflow-3d',
  'blueprint-3d': 'coverflow-3d',
  'sunset-drive': 'coverflow-3d',
  'lunar-dial': 'folia-vinyl-clock',
  'tide-clock': 'folia-vinyl-clock',
  'ember-hourglass': 'folia-vinyl-clock',
  'starlight-orbit': 'folia-vinyl-clock',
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
  'nebula-mosaic': { category: 'hot', art: 'nebula', tag: '深空星云 · 银河封面墙', accent: '#8b5cf6', bg: ['#1a0f3d', '#05030f'], covers: ['#c4b5fd', '#7c3aed', '#38bdf8', '#f0abfc'] },
  'chrome-deck': { category: 'hot', art: 'chrome', tag: '液态铬光 · 金属唱片架', accent: '#e2e8f0', bg: ['#1b1f27', '#07080b'], covers: ['#f8fafc', '#94a3b8', '#38bdf8', '#0f172a'] },
  'sakura-marquee': { category: 'creative', art: 'sakura', tag: '樱花回廊 · 花瓣旋舞', accent: '#fb7185', bg: ['#3b1524', '#14060c'], covers: ['#fecdd3', '#fb7185', '#fff1f2', '#9f1239'] },
  'blueprint-3d': { category: 'creative', art: 'blueprint', tag: '蓝图线框 · 等距立方', accent: '#38bdf8', bg: ['#071b33', '#020812'], covers: ['#7dd3fc', '#0ea5e9', '#e0f2fe', '#0c4a6e'] },
  'sunset-drive': { category: 'creative', art: 'sunset', tag: '落日电波 · 公路透视', accent: '#f472b6', bg: ['#2b0b3a', '#08030f'], covers: ['#f9a8d4', '#f97316', '#a78bfa', '#1e1b4b'] },
  'lunar-dial': { category: 'lyric', art: 'lunar', tag: '月相表盘 · 静谧公转', accent: '#fde68a', bg: ['#101a33', '#04060d'], covers: ['#fef3c7', '#f59e0b', '#cbd5e1', '#1e293b'] },
  'tide-clock': { category: 'lyric', art: 'tide', tag: '潮汐层浪 · 月光倒影', accent: '#2dd4bf', bg: ['#062a33', '#020a0e'], covers: ['#99f6e4', '#0d9488', '#e0f2fe', '#134e4a'] },
  'ember-hourglass': { category: 'collab', art: 'ember', tag: '余烬沙漏 · 黑金炉火', accent: '#f59e0b', bg: ['#241207', '#080301'], covers: ['#fde68a', '#d97706', '#fef3c7', '#451a03'] },
  'starlight-orbit': { category: 'collab', art: 'starlight', tag: '星轨天文钟 · 古典星盘', accent: '#fbbf24', bg: ['#151033', '#05030f'], covers: ['#fde68a', '#818cf8', '#e2e8f0', '#1e1b4b'] },
  'golden-salon': { category: 'hot', art: 'salon', tag: '金色镜厅 · 吊灯光斑', accent: '#f6c453', bg: ['#2a1d08', '#0b0702'], covers: ['#fef3c7', '#f6c453', '#7c4a03', '#1c1305'] },
  'orchid-mosaic': { category: 'hot', art: 'orchid', tag: '兰紫花砖 · 波浪矩阵', accent: '#c084fc', bg: ['#26113f', '#08030f'], covers: ['#e9d5ff', '#c084fc', '#6d28d9', '#1e1b4b'] },
  'ivory-portrait': { category: 'hot', art: 'ivory', tag: '象牙画框 · 画廊长廊', accent: '#e7d8b8', bg: ['#241f17', '#0a0805'], covers: ['#faf5e9', '#d6c3a1', '#8c7858', '#1c1917'] },
  'poem-stream': { category: 'lyric', art: 'poem', tag: '诗行瀑布 · 垂落字幕', accent: '#60a5fa', bg: ['#0b1d3a', '#03060f'], covers: ['#dbeafe', '#60a5fa', '#1d4ed8', '#0f172a'] },
  'neon-ballad': { category: 'lyric', art: 'ballad', tag: '霓虹情书 · 夜雨玻璃', accent: '#f472b6', bg: ['#35102b', '#0a0308'], covers: ['#fbcfe8', '#f472b6', '#be185d', '#1f2937'] },
  'vinyl-poet': { category: 'lyric', art: 'poet', tag: '唱片诗人 · 墨迹羽毛', accent: '#c4b5fd', bg: ['#1b1638', '#07040f'], covers: ['#ede9fe', '#a78bfa', '#4c1d95', '#111827'] },
  'echo-beacon': { category: 'lyric', art: 'beacon', tag: '回响灯塔 · 扫海光束', accent: '#fde68a', bg: ['#0d2330', '#03080d'], covers: ['#fef9c3', '#fbbf24', '#0e7490', '#082f49'] },
  'ripple-lines': { category: 'lyric', art: 'ripple', tag: '涟漪歌词 · 水波矩阵', accent: '#38bdf8', bg: ['#08283b', '#020912'], covers: ['#bae6fd', '#38bdf8', '#0369a1', '#0c4a6e'] },
  'origami-crane': { category: 'creative', art: 'origami', tag: '折纸千鹤 · 屏风纸影', accent: '#fb923c', bg: ['#2b1710', '#0b0503'], covers: ['#ffedd5', '#fb923c', '#c2410c', '#1c1917'] },
  'circuit-bloom': { category: 'creative', art: 'circuit', tag: '电路开花 · 赛博植物', accent: '#34d399', bg: ['#06261f', '#020a08'], covers: ['#a7f3d0', '#34d399', '#047857', '#052e2b'] },
  'bubble-lab': { category: 'creative', art: 'bubble', tag: '气泡实验室 · 玻璃折射', accent: '#22d3ee', bg: ['#08202b', '#02080c'], covers: ['#cffafe', '#22d3ee', '#0e7490', '#164e63'] },
  'stained-glass': { category: 'creative', art: 'glasswork', tag: '彩窗拼贴 · 花窗圣光', accent: '#f59e0b', bg: ['#241407', '#090401'], covers: ['#fde68a', '#f59e0b', '#dc2626', '#1e3a8a'] },
  'gramophone-brass': { category: 'collab', art: 'gramophone', tag: '黄铜留声机 · 金粉声波', accent: '#d4a24e', bg: ['#28180a', '#0a0502'], covers: ['#fef3c7', '#d4a24e', '#78350f', '#1c1917'] },
  'crt-memories': { category: 'collab', art: 'crt', tag: '显像管记忆 · CRT 扫描', accent: '#4ade80', bg: ['#0b1f14', '#030805'], covers: ['#bbf7d0', '#4ade80', '#f87171', '#1f2937'] },
  'film-premiere': { category: 'collab', art: 'premiere', tag: '胶片首映 · 跑马灯牌', accent: '#f43f5e', bg: ['#2b0c16', '#0a0306'], covers: ['#fecdd3', '#f43f5e', '#fbbf24', '#1c1917'] },
  'pocket-radio': { category: 'collab', art: 'radio', tag: '口袋收音机 · 调频刻度', accent: '#fb923c', bg: ['#24160c', '#090402'], covers: ['#fed7aa', '#fb923c', '#9a3412', '#1c1917'] },
  'moon-projection': { category: 'collab', art: 'projection', tag: '露天放映 · 月光放映机', accent: '#fde68a', bg: ['#121a2e', '#04060d'], covers: ['#fef3c7', '#fde68a', '#64748b', '#0f172a'] },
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
  'nebula-mosaic': {
    art: 'cover', split: '40% 60%', artSize: 'min(50vh, 198px)', radius: '26px',
    bg: 'linear-gradient(150deg, #1a0f3d 0%, #120a2c 50%, #05030f 100%)',
    overlay: 'radial-gradient(circle at 74% 28%, rgba(139,92,246,.36), transparent 50%), radial-gradient(circle at 20% 74%, rgba(56,189,248,.22), transparent 48%)',
    decor: 'radial-gradient(circle at 18% 22%, rgba(255,255,255,.32) 0 1.5px, transparent 2px), radial-gradient(circle at 72% 68%, rgba(255,255,255,.26) 0 1.5px, transparent 2px)',
    decorOpacity: '.85', decorBlend: 'screen', coverBorder: '1px solid rgba(196,181,253,.5)',
    coverShadow: '0 22px 54px rgba(0,0,0,.55), 0 0 40px rgba(139,92,246,.22)', hudBg: 'rgba(18,10,42,.82)', hudBorder: 'rgba(196,181,253,.48)',
  },
  'chrome-deck': {
    art: 'cover', split: '44% 56%', artSize: 'min(52vh, 206px)', radius: '20px',
    bg: 'linear-gradient(135deg, #232833 0%, #11141b 52%, #050608 100%)',
    overlay: 'linear-gradient(120deg, rgba(255,255,255,.14) 0 18%, transparent 34%), radial-gradient(circle at 76% 34%, rgba(56,189,248,.26), transparent 50%)',
    decor: 'repeating-linear-gradient(115deg, transparent 0 46px, rgba(255,255,255,.09) 46px 48px)',
    decorOpacity: '.8', decorBlend: 'screen', coverBorder: '1px solid rgba(226,232,240,.55)',
    coverShadow: '0 24px 58px rgba(0,0,0,.62), 0 0 38px rgba(148,163,184,.22)', hudBg: 'rgba(16,19,26,.82)', hudBorder: 'rgba(226,232,240,.46)',
  },
  'sakura-marquee': {
    art: 'cover', split: '42% 58%', artSize: 'min(52vh, 204px)', radius: '30px',
    bg: 'linear-gradient(150deg, #3b1524 0%, #220b16 54%, #0c0307 100%)',
    overlay: 'radial-gradient(circle at 78% 26%, rgba(251,113,133,.34), transparent 52%), radial-gradient(circle at 16% 80%, rgba(254,205,211,.20), transparent 48%)',
    decor: 'radial-gradient(circle at 88% 70%, rgba(251,113,133,.16) 0 44px, transparent 46px)',
    decorOpacity: '.8', coverBorder: '1px solid rgba(254,205,211,.5)', font: 'Georgia, "Songti SC", serif',
    coverShadow: '0 22px 52px rgba(0,0,0,.5), 0 0 38px rgba(251,113,133,.2)', hudBg: 'rgba(42,12,24,.8)', hudBorder: 'rgba(254,205,211,.5)',
  },
  'blueprint-3d': {
    art: 'cover', split: '40% 60%', artSize: 'min(50vh, 196px)', radius: '6px',
    bg: 'linear-gradient(145deg, #0a2442 0%, #071b33 52%, #020812 100%)',
    overlay: 'radial-gradient(circle at 72% 32%, rgba(56,189,248,.24), transparent 54%)',
    decor: 'linear-gradient(rgba(125,211,252,.13) 1px, transparent 1px), linear-gradient(90deg, rgba(125,211,252,.13) 1px, transparent 1px)',
    decorOpacity: '.75', decorBlend: 'screen', canvas: 'saturate(1.15) contrast(1.08)', coverBorder: '1px solid rgba(125,211,252,.5)',
    coverShadow: '0 18px 44px rgba(0,0,0,.55)', hudBg: 'rgba(6,24,44,.84)', hudBorder: 'rgba(125,211,252,.48)',
  },
  'sunset-drive': {
    art: 'cover', split: '46% 54%', artSize: 'min(54vh, 212px)', radius: '18px',
    bg: 'linear-gradient(180deg, #1a0b38 0%, #3a1045 48%, #0b0414 100%)',
    overlay: 'radial-gradient(ellipse 70% 46% at 68% 52%, rgba(244,114,182,.35), transparent 64%), radial-gradient(ellipse 60% 40% at 30% 70%, rgba(249,115,22,.20), transparent 62%)',
    decor: 'repeating-linear-gradient(180deg, transparent 0 34px, rgba(244,114,182,.12) 34px 35px)',
    decorOpacity: '.8', decorBlend: 'screen', coverBorder: '1px solid rgba(249,168,212,.5)',
    coverShadow: '0 22px 54px rgba(0,0,0,.58), 0 0 40px rgba(244,114,182,.2)', hudBg: 'rgba(24,8,40,.82)', hudBorder: 'rgba(249,168,212,.48)',
  },
  'lunar-dial': {
    art: 'cover', split: '40% 60%', artSize: 'min(50vh, 198px)', radius: '50%',
    bg: 'linear-gradient(150deg, #132042 0%, #0c1730 52%, #04060d 100%)',
    overlay: 'radial-gradient(circle at 76% 26%, rgba(253,230,138,.30), transparent 48%)',
    decor: 'repeating-radial-gradient(circle at 78% 42%, transparent 0 46px, rgba(253,230,138,.11) 46px 48px)',
    decorOpacity: '.85', decorBlend: 'screen', font: 'Georgia, serif', coverBorder: '1px solid rgba(253,230,138,.48)',
    coverShadow: '0 22px 54px rgba(0,0,0,.55), 0 0 42px rgba(253,230,138,.16)', hudBg: 'rgba(10,18,40,.82)', hudBorder: 'rgba(253,230,138,.46)',
  },
  'tide-clock': {
    art: 'cover', split: '42% 58%', artSize: 'min(52vh, 204px)', radius: '28px',
    bg: 'linear-gradient(160deg, #083640 0%, #062a33 46%, #020a0e 100%)',
    overlay: 'radial-gradient(ellipse 72% 46% at 70% 24%, rgba(45,212,191,.28), transparent 62%), radial-gradient(ellipse 80% 38% at 40% 100%, rgba(14,116,144,.36), transparent 68%)',
    decor: 'repeating-radial-gradient(ellipse 80% 40% at 50% 100%, transparent 0 42px, rgba(153,246,228,.12) 42px 44px)',
    decorOpacity: '.8', decorBlend: 'screen', coverBorder: '1px solid rgba(153,246,228,.45)',
    coverShadow: '0 22px 52px rgba(0,0,0,.5), 0 0 40px rgba(45,212,191,.18)', hudBg: 'rgba(4,28,36,.82)', hudBorder: 'rgba(153,246,228,.46)',
  },
  'ember-hourglass': {
    art: 'cover', split: '42% 58%', artSize: 'min(50vh, 198px)', radius: '14px',
    bg: 'linear-gradient(150deg, #341808 0%, #1e0d05 54%, #080301 100%)',
    overlay: 'radial-gradient(circle at 70% 54%, rgba(245,158,11,.32), transparent 50%)',
    decor: 'repeating-linear-gradient(135deg, transparent 0 40px, rgba(251,191,36,.08) 40px 41px)',
    decorOpacity: '.75', coverBorder: '1px solid rgba(251,191,36,.48)', font: 'Georgia, serif',
    coverShadow: '0 22px 52px rgba(0,0,0,.6), 0 0 40px rgba(245,158,11,.2)', hudBg: 'rgba(32,14,5,.82)', hudBorder: 'rgba(253,230,138,.46)',
  },
  'starlight-orbit': {
    art: 'cover', split: '40% 60%', artSize: 'min(50vh, 198px)', radius: '50%',
    bg: 'linear-gradient(150deg, #1b1545 0%, #110c2e 52%, #04030c 100%)',
    overlay: 'radial-gradient(circle at 74% 32%, rgba(251,191,36,.28), transparent 50%), radial-gradient(circle at 22% 74%, rgba(129,140,248,.22), transparent 48%)',
    decor: 'repeating-conic-gradient(from 0deg, rgba(251,191,36,.08) 0 2deg, transparent 2deg 15deg)',
    decorOpacity: '.8', decorBlend: 'screen', font: 'Georgia, serif', coverBorder: '1px solid rgba(253,230,138,.48)',
    coverShadow: '0 22px 54px rgba(0,0,0,.58), 0 0 42px rgba(251,191,36,.18)', hudBg: 'rgba(14,10,36,.82)', hudBorder: 'rgba(253,230,138,.46)',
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
/* v3.7.6 歌曲主题色：舞台底色叠加封面主色 / 辅色光晕，未取到封面时自动回退皮肤原强调色 */
html[data-folia-skin] .ls-root { background: radial-gradient(ellipse 92% 118% at 6% 0%, rgba(var(--fs-song-a, var(--fs-glow-rgb)), .36), transparent 60%), radial-gradient(ellipse 72% 88% at 100% 10%, rgba(var(--fs-song-b, var(--fs-glow-rgb)), .25), transparent 62%), var(--fs-bg) !important; }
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

/* ===== 舞台动效系统 v3.7.6：每套舞台专属 Canvas 视觉场景 + 歌曲封面主题色 + 120Hz 高刷自适应 ====== */
html[data-folia-picking="1"] .ls-root { visibility: hidden !important; }
html[data-folia-skin] .ls-root .ls-stage-layer { z-index: 2; }
html[data-folia-skin] .ls-root .ls-corner-hud { z-index: 50; }
html[data-folia-skin] .ls-root > .fs-fx { position: absolute; inset: 0; overflow: hidden; pointer-events: none; contain: layout paint style; }
html[data-folia-skin] .ls-root > .fs-back { z-index: 1; }
html[data-folia-skin] .ls-root > .fs-front { z-index: 40; }
.fs-back .fx-song-cover { position: absolute; inset: -7%; background-image: var(--fs-song-cover, none); background-position: center; background-size: cover; background-repeat: no-repeat; opacity: 0; filter: blur(38px) saturate(1.35) brightness(.62); transform: translateZ(0) scale(1.1); transition: opacity .55s ease; }
html[data-folia-song-cover="1"] .fs-back .fx-song-cover { opacity: .58; }
.fs-back .fx-atmo { position: absolute; inset: 0; background: radial-gradient(ellipse 72% 60% at 26% 50%, rgba(var(--fs-song-a, var(--fs-glow-rgb)), .32), transparent 66%), radial-gradient(ellipse 60% 50% at 82% 22%, rgba(var(--fs-song-b, var(--fs-glow-rgb)), .20), transparent 62%), radial-gradient(ellipse 46% 42% at 70% 84%, rgba(var(--fs-song-c, var(--fs-glow-rgb)), .14), transparent 64%); opacity: .94; }
.fs-front .fx-canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; opacity: .9; mix-blend-mode: screen; }
html[data-folia-skin="mono-editorial"] .fx-canvas { opacity: .7; }
@media (prefers-reduced-motion: reduce) { .fs-front .fx-canvas { opacity: .45; } }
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
    case 'nebula':
      motif = `<circle cx="520" cy="88" r="150" fill="${a}" opacity=".14"/><circle cx="120" cy="280" r="120" fill="${c[2]}" opacity=".10"/>${Array.from({ length: 28 }, (_, i) => `<circle cx="${(i * 97) % 640}" cy="${(i * 53) % 360}" r="${1 + (i % 3) * 0.8}" fill="#fff" opacity="${0.25 + (i % 4) * 0.12}"/>`).join('')}`;
      break;
    case 'chrome':
      motif = `<circle cx="520" cy="80" r="140" fill="none" stroke="#fff" stroke-opacity=".18" stroke-width="18"/><circle cx="520" cy="80" r="100" fill="none" stroke="${a}" stroke-opacity=".35" stroke-width="6"/><polygon points="0,0 160,0 0,340" fill="#fff" opacity=".07"/>`;
      break;
    case 'sakura':
      motif = `<circle cx="560" cy="80" r="120" fill="${a}" opacity=".16"/>${Array.from({ length: 12 }, (_, i) => `<ellipse cx="${(i * 83 + 40) % 620}" cy="${(i * 61 + 30) % 340}" rx="12" ry="6" fill="${i % 2 ? a : c[0]}" opacity=".36" transform="rotate(${(i * 47) % 180} ${(i * 83 + 40) % 620} ${(i * 61 + 30) % 340})"/>`).join('')}`;
      break;
    case 'blueprint':
      motif = `<g fill="none" stroke="${a}" stroke-opacity=".36" stroke-width="2"><polygon points="520,30 590,66 590,142 520,178 450,142 450,66"/><path d="M450 66l70 36 70-36M520 102v76"/><polygon points="120,190 164,214 164,266 120,290 76,266 76,214"/><path d="M76 214l44 24 44-24M120 238v52"/></g>`;
      break;
    case 'sunset':
      motif = `<circle cx="520" cy="94" r="92" fill="${a}" opacity=".28"/>${[0, 1, 2, 3, 4].map((i) => `<rect x="410" y="${114 + i * 18}" width="220" height="${5 + i * 2}" fill="${meta.bg[1]}" opacity=".8"/>`).join('')}<path d="M320 330 L520 210 L640 330 Z" fill="none" stroke="${a}" stroke-opacity=".22" stroke-width="2"/>`;
      break;
    case 'lunar':
      motif = `<circle cx="530" cy="80" r="76" fill="#fef3c7" opacity=".28"/><circle cx="556" cy="66" r="62" fill="${meta.bg[0]}" opacity=".82"/>${Array.from({ length: 5 }, (_, i) => `<circle cx="${110 + i * 46}" cy="${280 - (i % 2) * 28}" r="${12 + (i % 3) * 6}" fill="#fef3c7" opacity=".28"/>`).join('')}`;
      break;
    case 'tide':
      motif = `<path d="M0 260 Q160 220 320 260 T640 260 V360 H0Z" fill="${a}" opacity=".16"/><path d="M0 300 Q180 260 360 300 T640 300 V360 H0Z" fill="${c[1]}" opacity=".22"/><circle cx="540" cy="74" r="54" fill="#e0f2fe" opacity=".24"/>`;
      break;
    case 'ember':
      motif = `<polygon points="520,20 610,180 430,180" fill="none" stroke="${a}" stroke-opacity=".4" stroke-width="2"/><polygon points="520,340 610,180 430,180" fill="none" stroke="${a}" stroke-opacity=".4" stroke-width="2"/><circle cx="520" cy="180" r="90" fill="${a}" opacity=".10"/>${Array.from({ length: 14 }, (_, i) => `<circle cx="${460 + (i * 37) % 120}" cy="${110 + (i * 53) % 150}" r="${1.5 + (i % 3)}" fill="${a}" opacity=".55"/>`).join('')}`;
      break;
    case 'starlight':
      motif = `<g fill="none" stroke="${a}" stroke-opacity=".30"><circle cx="520" cy="90" r="120" stroke-width="2"/><circle cx="520" cy="90" r="84" stroke-width="1"/><circle cx="520" cy="90" r="48" stroke-width="1"/></g>${Array.from({ length: 8 }, (_, i) => `<circle cx="${154 + Math.cos(i * Math.PI / 4) * 76}" cy="${260 + Math.sin(i * Math.PI / 4) * 54}" r="2.4" fill="#fde68a" opacity=".6"/>`).join('')}`;
      break;
    case 'salon':
      motif = `<g fill="none" stroke="${a}" stroke-opacity=".30" stroke-width="2">${[0,1,2].map((i)=>`<path d="M${74+i*182} 360V${130-i*10}a54 54 0 01108 0V360"/>`).join('')}</g><circle cx="320" cy="90" r="54" fill="${a}" opacity=".14"/>${[0,1,2,3].map((i)=>`<circle cx="${150+i*140}" cy="${48+(i%2)*22}" r="${8-(i%2)*2}" fill="${c[0]}" opacity=".5"/>`).join('')}`;
      break;
    case 'orchid':
      motif = `${Array.from({length:7},(_,i)=>`<ellipse cx="${70+i*88}" cy="${140+Math.sin(i*1.4)*72}" rx="30" ry="54" fill="${i%2?a:c[2]}" opacity=".22" transform="rotate(${i*28-40} ${70+i*88} ${140+Math.sin(i*1.4)*72})"/>`).join('')}<circle cx="520" cy="78" r="90" fill="${a}" opacity=".12"/>`;
      break;
    case 'ivory':
      motif = `<g fill="none" stroke="${a}" stroke-opacity=".32" stroke-width="3"><rect x="58" y="54" width="150" height="196" rx="4"/><rect x="246" y="84" width="150" height="196" rx="4"/><rect x="434" y="54" width="150" height="196" rx="4"/></g><polygon points="0,0 220,0 90,360 0,360" fill="${a}" opacity=".08"/>`;
      break;
    case 'poem':
      motif = `${[0,1,2,3,4,5].map((i)=>`<rect x="${64+i*90}" y="${24+(i%3)*34}" width="3" height="${180+(i%2)*80}" rx="1.5" fill="${i%2?c[1]:a}" opacity=".18"/><rect x="${80+i*90}" y="${60+(i%3)*20}" width="30" height="6" rx="3" fill="${c[0]}" opacity=".18"/>`).join('')}`;
      break;
    case 'ballad':
      motif = `<path d="M320 236c-74-52-112-92-112-136a62 62 0 01112-40 62 62 0 01112 40c0 44-38 84-112 136z" fill="${a}" opacity=".16" stroke="${a}" stroke-opacity=".42" stroke-width="2"/><path d="M60 40l520 280M50 110l520 280" stroke="${c[1]}" stroke-opacity=".10" stroke-width="1"/>`;
      break;
    case 'poet':
      motif = `<path d="M500 60c56 30 74 104 42 158-18 30-48 48-84 56" fill="none" stroke="${a}" stroke-opacity=".34" stroke-width="3"/><g fill="${c[0]}" opacity=".22">${[0,1,2].map((i)=>`<ellipse cx="${110+i*54}" cy="${280-i*36}" rx="30" ry="7" transform="rotate(-16 ${110+i*54} ${280-i*36})"/>`).join('')}</g>`;
      break;
    case 'beacon':
      motif = `<polygon points="540,60 640,300 300,360" fill="${a}" opacity=".13"/><circle cx="540" cy="60" r="20" fill="${a}" opacity=".55"/><path d="M0 302q80-30 160 0t160 0 160 0 160 0v58H0z" fill="${c[2]}" opacity=".34"/><circle cx="540" cy="60" r="54" fill="none" stroke="${a}" stroke-opacity=".22" stroke-width="2"/>`;
      break;
    case 'ripple':
      motif = `${[0,1,2,3].map((i)=>`<ellipse cx="320" cy="190" rx="${70+i*64}" ry="${34+i*30}" fill="none" stroke="${i%2?c[1]:a}" stroke-opacity="${0.34-i*0.07}" stroke-width="2"/>`).join('')}<circle cx="320" cy="190" r="18" fill="${a}" opacity=".30"/>`;
      break;
    case 'origami':
      motif = `<g fill="${c[0]}" opacity=".22" stroke="${a}" stroke-opacity=".38" stroke-width="1.5">${[0,1,2,3].map((i)=>`<polygon points="${110+i*140},${90+(i%2)*70} ${150+i*140},${74+(i%2)*70} ${156+i*140},${104+(i%2)*70} ${124+i*140},${116+(i%2)*70}"/>`).join('')}</g><path d="M0 300L640 250V360H0z" fill="${a}" opacity=".08"/>`;
      break;
    case 'circuit':
      motif = `<g fill="none" stroke="${a}" stroke-opacity=".34" stroke-width="2">${[0,1,2,3,4].map((i)=>`<path d="M${40+i*124} 360V${230-i*22}h56v-70h40"/>`).join('')}</g>${[0,1,2,3,4].map((i)=>`<circle cx="${152+i*124}" cy="${160-i*22}" r="12" fill="${i%2?a:c[1]}" opacity=".22"/><circle cx="${152+i*124}" cy="${160-i*22}" r="4" fill="${c[0]}" opacity=".5"/>`).join('')}`;
      break;
    case 'bubble':
      motif = `${Array.from({length:9},(_,i)=>`<circle cx="${74+i*66}" cy="${220+Math.sin(i*2.1)*70}" r="${18+(i%3)*10}" fill="none" stroke="${i%2?a:c[1]}" stroke-opacity=".28" stroke-width="2"/><circle cx="${68+i*66}" cy="${212+Math.sin(i*2.1)*70}" r="3" fill="#fff" opacity=".42"/>`).join('')}`;
      break;
    case 'glasswork':
      motif = `<g opacity=".26">${[0,1,2,3,4,5,6,7].map((i)=>`<polygon points="${i*88},0 ${i*88+44},90 ${i*88+88},0" fill="${c[i%4]}"/><polygon points="${i*88+44},90 ${i*88+88},0 ${i*88+88},120" fill="${c[(i+1)%4]}" opacity=".7"/>`).join('')}</g><circle cx="320" cy="96" r="70" fill="${a}" opacity=".10"/>`;
      break;
    case 'gramophone':
      motif = `<path d="M400 220c-40-90 10-190 120-190 70 0 120 52 120 120 0 66-56 110-130 110-46 0-84-16-110-40z" fill="${a}" opacity=".13" stroke="${a}" stroke-opacity=".40" stroke-width="2"/><g fill="none" stroke="${c[0]}" stroke-opacity=".20"><circle cx="520" cy="130" r="110" stroke-width="2"/><circle cx="520" cy="130" r="150" stroke-width="1.5"/></g><rect x="46" y="282" width="140" height="34" rx="10" fill="${a}" opacity=".14"/>`;
      break;
    case 'crt':
      motif = `<rect x="380" y="42" width="220" height="170" rx="18" fill="none" stroke="${a}" stroke-opacity=".38" stroke-width="3"/>${[0,1,2,3].map((i)=>`<rect x="${404+i*46}" y="66" width="34" height="50" fill="${c[i%4]}" opacity=".24"/>`).join('')}${[0,1,2,3,4].map((i)=>`<rect x="380" y="${130+i*14}" width="220" height="2" fill="${a}" opacity=".16"/>`).join('')}`;
      break;
    case 'premiere':
      motif = `<rect x="30" y="34" width="580" height="58" rx="29" fill="${a}" opacity=".14"/><rect x="30" y="34" width="580" height="58" rx="29" fill="none" stroke="${a}" stroke-opacity=".42" stroke-width="3"/>${Array.from({length:16},(_,i)=>`<circle cx="${60+i*35}" cy="63" r="${4+(i%2)*2}" fill="${c[i%4]}" opacity=".55"/>`).join('')}<circle cx="520" cy="230" r="62" fill="none" stroke="${a}" stroke-opacity=".28" stroke-width="3"/><circle cx="520" cy="230" r="12" fill="${a}" opacity=".5"/>`;
      break;
    case 'radio':
      motif = `<rect x="390" y="96" width="210" height="130" rx="18" fill="${a}" opacity=".10" stroke="${a}" stroke-opacity=".40" stroke-width="2"/><circle cx="442" cy="162" r="26" fill="none" stroke="${c[0]}" stroke-opacity=".44" stroke-width="3"/><rect x="486" y="140" width="92" height="8" rx="4" fill="${c[0]}" opacity=".20"/><rect x="486" y="158" width="92" height="8" rx="4" fill="${c[0]}" opacity=".16"/><rect x="524" y="132" width="6" height="44" rx="3" fill="${a}" opacity=".6"/>`;
      break;
    case 'projection':
      motif = `<polygon points="470,110 640,10 640,320 470,220" fill="${a}" opacity=".13"/><circle cx="470" cy="165" r="34" fill="${c[0]}" opacity=".18"/><circle cx="540" cy="78" r="46" fill="${a}" opacity=".12"/><circle cx="560" cy="62" r="34" fill="${c[0]}" opacity=".16"/><rect x="0" y="312" width="640" height="48" fill="#000" opacity=".25"/>`;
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

// v3.7.0：FX 层只保留一块全屏 Canvas，由每套舞台专属场景函数独立绘制（23 套 23 个场景，互不复用）。
function foliaFxHtml(skin) {
  void skin;
  return {
    back: '<div class="fx-song-cover"></div><div class="fx-atmo"></div>',
    front: '<canvas class="fx-canvas" aria-hidden="true"></canvas>',
  };
}

const FOLIA_RGB_CACHE = Object.create(null);
function foliaRgb(hex) {
  const key = String(hex || '#22c55e');
  const cached = FOLIA_RGB_CACHE[key];
  if (cached) return cached;
  const h = key.replace('#', '');
  const full = h.length === 3 ? h.split('').map((ch) => ch + ch).join('') : h;
  const n = parseInt(full || '22c55e', 16);
  const rgb = Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [34, 197, 94];
  FOLIA_RGB_CACHE[key] = rgb;
  return rgb;
}
function foliaRgba(hex, a) {
  const c = foliaRgb(hex);
  // 避免每帧大量 toFixed 产生临时字符串；四舍五入到千分位即可，120Hz 下显著降低 GC
  const alpha = Math.round(Math.max(0, Math.min(1, a)) * 1000) / 1000;
  return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + alpha + ')';
}
function foliaMixHex(hexA, hexB, t) {
  const a = foliaRgb(hexA);
  const b = foliaRgb(hexB);
  const k = Math.max(0, Math.min(1, Number(t) || 0));
  const r = Math.round(a[0] + (b[0] - a[0]) * k);
  const g = Math.round(a[1] + (b[1] - a[1]) * k);
  const bl = Math.round(a[2] + (b[2] - a[2]) * k);
  const toHex = (n) => (n < 16 ? '0' : '') + n.toString(16);
  return '#' + toHex(r) + toHex(g) + toHex(bl);
}
function foliaBezierCurve(ctx, w, h, fn) {
  ctx.beginPath();
  ctx.moveTo(0, fn(0));
  for (let x = 12; x <= w; x += 12) ctx.lineTo(x, fn(x));
}
function foliaDrawStar(ctx, x, y, r, alpha, color) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = foliaRgba(color || '#ffffff', alpha);
  ctx.fill();
}

// 每套皮肤一个独立场景函数：不同几何、不同运动规律、不同音频频段映射，确保动画互不重复。
const FOLIA_SCENES = {
  // 01 棱镜舞台：六片棱镜绕着封面左侧旋转，频谱决定棱镜长度，鼓点触发折光闪爆
  'prism-stage': (ctx, A) => {
    const cx = A.w * 0.24, cy = A.h * 0.5, R = Math.min(A.w, A.h) * (0.15 + A.bass * 0.06 + A.pulse * 0.035);
    const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 2.6);
    halo.addColorStop(0, foliaRgba(A.a, 0.15 + A.bass * 0.14));
    halo.addColorStop(0.45, foliaRgba('#7dd3fc', 0.06 + A.mid * 0.07));
    halo.addColorStop(1, foliaRgba(A.a, 0));
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(cx, cy, R * 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 3; i += 1) {
      const ang = -0.55 + i * 0.55 + Math.sin(A.t * 0.5 + i) * 0.08;
      const g = ctx.createLinearGradient(cx, cy, cx + Math.cos(ang) * A.h * 1.4, cy + Math.sin(ang) * A.h * 1.4);
      g.addColorStop(0, foliaRgba(A.a, 0.22 + A.mid * 0.25));
      g.addColorStop(1, foliaRgba(A.a, 0));
      ctx.strokeStyle = g; ctx.lineWidth = A.h * 0.06;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(ang) * A.h * 1.4, cy + Math.sin(ang) * A.h * 1.4); ctx.stroke();
    }
    for (let i = 0; i < 6; i += 1) {
      const band = A.bands[i % 16];
      const ang = A.t * 0.28 + i * (Math.PI / 3) + A.pulse * 0.4;
      const rr = R * (0.75 + band * 0.55);
      const x = cx + Math.cos(ang) * rr, y = cy + Math.sin(ang) * rr;
      const sz = Math.min(A.w, A.h) * (0.05 + band * 0.05);
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang + 0.6);
      ctx.beginPath(); ctx.moveTo(0, -sz); ctx.lineTo(sz * 0.72, sz * 0.7); ctx.lineTo(-sz * 0.66, sz * 0.58); ctx.closePath();
      ctx.fillStyle = foliaRgba(i % 2 ? A.c[1] : A.a, 0.14 + band * 0.4);
      ctx.fill(); ctx.strokeStyle = foliaRgba('#ffffff', 0.22 + band * 0.3); ctx.lineWidth = 1.2; ctx.stroke();
      ctx.restore();
    }
    for (let i = 0; i < 18; i += 1) {
      const ang = A.t * 0.6 + i * 1.7, rad = R * (1.1 + (i % 5) * 0.22) + Math.sin(A.t + i) * 12;
      foliaDrawStar(ctx, cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad, 1.2 + A.high * 2.2, 0.25 + A.high * 0.55, i % 3 ? '#ffffff' : A.c[0]);
    }
  },
  // 02 绒光晨曦：暖阳随贝斯升起，三层晨丘随中频起伏，云霞随高频流动
  'velvet-dawn': (ctx, A) => {
    const horizon = A.h * 0.64;
    const sunX = A.w * 0.72, sunY = horizon - A.h * (0.08 + A.bass * 0.13);
    const R = Math.min(A.w, A.h) * (0.16 + A.pulse * 0.025);
    const sg = ctx.createRadialGradient(sunX, sunY, R * 0.1, sunX, sunY, R * 2.2);
    sg.addColorStop(0, foliaRgba('#fff7ed', 0.95));
    sg.addColorStop(0.35, foliaRgba('#fdba74', 0.7));
    sg.addColorStop(0.7, foliaRgba(A.a, 0.24));
    sg.addColorStop(1, foliaRgba(A.a, 0));
    ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sunX, sunY, R * 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.translate(sunX, sunY); ctx.rotate(A.t * 0.08);
    for (let i = 0; i < 12; i += 1) {
      ctx.rotate(Math.PI / 6);
      const len = R * (1.5 + A.mid * 0.9 + Math.sin(A.t + i) * 0.12);
      const rg = ctx.createLinearGradient(R, 0, len, 0);
      rg.addColorStop(0, foliaRgba('#fde68a', 0.34)); rg.addColorStop(1, foliaRgba('#fde68a', 0));
      ctx.strokeStyle = rg; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(R * 1.08, 0); ctx.lineTo(len, 0); ctx.stroke();
    }
    ctx.restore();
    // 柔云：随高频缓慢横移，边缘用径向渐变自然融化
    for (let ci = 0; ci < 4; ci += 1) {
      const cx = ((ci * 193 + A.t * (8 + ci * 4)) % (A.w + 360)) - 180;
      const cy = A.h * (0.20 + (ci % 2) * 0.13);
      const cw = A.w * (0.18 + (ci % 3) * 0.045);
      const ca = 0.09 + A.high * 0.10;
      const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, cw);
      cg.addColorStop(0, 'rgba(255,237,213,' + ca.toFixed(3) + ')');
      cg.addColorStop(1, 'rgba(255,237,213,0)');
      ctx.save(); ctx.translate(cx, cy); ctx.scale(1, 0.34); ctx.translate(-cx, -cy);
      ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(cx, cy, cw, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    for (let layer = 0; layer < 3; layer += 1) {
      const base = horizon + layer * A.h * 0.075;
      const amp = A.h * (0.024 + layer * 0.012) * (0.7 + A.mid * 0.7);
      ctx.beginPath(); ctx.moveTo(0, A.h);
      for (let x = 0; x <= A.w; x += 14) {
        const y = base + Math.sin(x / A.w * (5.5 + layer * 1.6) + A.t * (0.6 + layer * 0.22) + layer * 1.8) * amp
          + Math.sin(x / A.w * 11 - A.t * 0.5) * amp * 0.35;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(A.w, A.h); ctx.closePath();
      ctx.fillStyle = layer === 0 ? 'rgba(90,32,12,.88)' : layer === 1 ? 'rgba(46,18,8,.9)' : 'rgba(16,7,3,.94)';
      ctx.fill();
      ctx.strokeStyle = foliaRgba('#fdba74', 0.14 - layer * 0.03); ctx.lineWidth = 1.2; ctx.stroke();
    }
    for (let i = 0; i < 22; i += 1) {
      const x = ((i * 137 + A.t * (18 + i % 4 * 9)) % (A.w + 40)) - 20;
      const y = A.h * (0.18 + ((i * 53) % 40) / 100) + Math.sin(A.t * 0.6 + i) * 8;
      foliaDrawStar(ctx, x, y, 1.4 + A.high * 2.4, 0.16 + A.high * 0.45, '#ffe4c4');
    }
  },
  // 03 流光 K 歌：双色聚光扫射 + 逐字歌词光条 + 四层观众荧光棒海
  'karaoke-bloom': (ctx, A) => {
    const topY = -A.h * 0.12;
    // 歌词高潮底色：随旋律亮度与逐字触发一起起伏
    const halo = ctx.createRadialGradient(A.w * 0.52, A.h * 0.48, 0, A.w * 0.52, A.h * 0.48, Math.min(A.w, A.h) * 0.78);
    halo.addColorStop(0, foliaRgba('#fb7185', 0.10 + A.melody * 0.16 + A.wordHit * 0.10 + A.pulse * 0.12));
    halo.addColorStop(0.55, foliaRgba('#7dd3fc', 0.03 + A.mid * 0.08));
    halo.addColorStop(1, foliaRgba('#fb7185', 0));
    ctx.fillStyle = halo; ctx.fillRect(0, 0, A.w, A.h);
    for (let i = 0; i < 2; i += 1) {
      const originX = A.w * (i ? 0.86 : 0.14);
      const ang = (i ? -1 : 1) * (0.28 + Math.sin(A.t * 0.8 + i * 2.2) * 0.26 + A.pulse * 0.12 + A.melody * 0.10 * (i ? -1 : 1));
      ctx.save(); ctx.translate(originX, topY); ctx.rotate((i ? Math.PI : 0) + ang);
      const g = ctx.createLinearGradient(0, 0, 0, A.h * 1.25);
      g.addColorStop(0, foliaRgba(i ? '#7dd3fc' : '#fb7185', 0.30 + A.mid * 0.3 + A.wordHit * 0.14));
      g.addColorStop(1, foliaRgba(i ? '#7dd3fc' : '#fb7185', 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-A.w * (0.15 + A.pulse * 0.04), A.h * 1.25); ctx.lineTo(A.w * (0.15 + A.pulse * 0.04), A.h * 1.25); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    // 中央随逐字节拍扩散的声波环
    for (let k = 0; k < 3; k += 1) {
      const pr = A.w * (0.10 + k * 0.055 + (1 - A.pulse) * 0.10 + A.wordHit * 0.05);
      ctx.beginPath(); ctx.arc(A.w * 0.52, A.h * 0.46, Math.max(4, pr), 0, Math.PI * 2);
      ctx.strokeStyle = foliaRgba(k % 2 ? '#fda4af' : '#bae6fd', (0.05 + A.melody * 0.14) * (1 - k * 0.22) + A.pulse * 0.10);
      ctx.lineWidth = 1.2 + A.pulse * 1.8; ctx.stroke();
    }
    for (let i = 0; i < 12; i += 1) {
      const band = A.bands[i % 16];
      const x = A.w * (0.08 + ((i * 71) % 84) / 100), y = A.h * (0.12 + ((i * 37) % 62) / 100);
      const r = 8 + band * 26 + Math.sin(A.t * 1.2 + i) * 4;
      ctx.beginPath(); ctx.arc(x, y, Math.max(2, r), 0, Math.PI * 2);
      ctx.fillStyle = foliaRgba(i % 2 ? '#fda4af' : '#bae6fd', 0.07 + band * 0.18); ctx.fill();
    }
    for (let line = 0; line < 5; line += 1) {
      const band = A.bands[(line * 2 + 3) % 16];
      const x = A.w * 0.54, y = A.h * (0.22 + line * 0.09);
      const wLine = A.w * (0.12 + band * 0.26) * (1 + (line === 1 ? A.pulse * 0.1 : 0));
      const lg = ctx.createLinearGradient(x, 0, x + wLine, 0);
      lg.addColorStop(0, foliaRgba('#fb7185', 0.85)); lg.addColorStop(1, foliaRgba('#ffffff', 0.65));
      ctx.fillStyle = lg; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + wLine, y - 4); ctx.lineTo(x + wLine, y + 4); ctx.lineTo(x, y + 10); ctx.closePath(); ctx.fill();
    }
    const baseY = A.h * 0.92;
    for (let i = 0; i < 16; i += 1) {
      const band = A.bands[i];
      const x = A.w * (0.08 + i * 0.055), barH = A.h * (0.03 + band * 0.17 + A.pulse * 0.02);
      ctx.fillStyle = foliaRgba(i % 2 ? '#fb7185' : '#7dd3fc', 0.4 + band * 0.4);
      ctx.fillRect(x, baseY - barH, Math.max(3, A.w * 0.018), barH);
    }
  },
  // 04 专注舱：单点聚能呼吸环 + 环形节拍脉冲 + 十二颗环绕微粒
  'focus-pod': (ctx, A) => {
    const cx = A.w * 0.24, cy = A.h * 0.5;
    const base = Math.min(A.w, A.h) * 0.075;
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, base * (4.2 + A.energy * 1.4));
    glow.addColorStop(0, foliaRgba('#fdba74', 0.38 + A.energy * 0.25));
    glow.addColorStop(0.5, foliaRgba(A.a, 0.16)); glow.addColorStop(1, foliaRgba(A.a, 0));
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, base * 5.6, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 5; i += 1) {
      const r = base * (0.8 + i * 0.6) + A.bass * base * 0.35 + A.pulse * base * (0.25 + i * 0.14);
      ctx.beginPath(); ctx.arc(cx, cy, Math.max(2, r), 0, Math.PI * 2);
      ctx.strokeStyle = foliaRgba(i % 2 ? '#fdba74' : A.a, (0.34 - i * 0.045) + A.energy * 0.28 + A.pulse * 0.18);
      ctx.lineWidth = 1.5 + A.pulse * 2.4; ctx.stroke();
    }
    // 三道旋律轨道弧：随亮度旋转并改变弧长，逐字触发起脉冲
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(A.t * (0.55 + A.melody * 0.55));
    for (let k = 0; k < 3; k += 1) {
      const or = base * (2.15 + k * 0.62 + A.pulse * 0.30);
      const a0 = k * 2.1;
      const arc = 0.55 + A.melody * 0.85 + A.pulse * 0.35;
      ctx.beginPath(); ctx.arc(0, 0, or, a0, a0 + arc);
      ctx.strokeStyle = foliaRgba(k % 2 ? '#fdba74' : A.a, 0.16 + A.melody * 0.24 + A.pulse * 0.20);
      ctx.lineWidth = 1.4 + A.pulse * 1.4; ctx.lineCap = 'round'; ctx.stroke();
    }
    ctx.restore();
    for (let i = 0; i < 12; i += 1) {
      const ang = A.t * (0.45 + A.melody * 0.5) + i * (Math.PI / 6);
      const rad = base * (2.6 + Math.sin(A.t * 0.9 + i) * 0.25 + A.bands[i % 16] * 0.9 + A.pulse * 0.35);
      const x = cx + Math.cos(ang) * rad, y = cy + Math.sin(ang) * rad;
      foliaDrawStar(ctx, x, y, 1.6 + A.pulse * 2.4, 0.35 + A.high * 0.45, '#fdba74');
    }
  },
  // 05 极光放映厅：三条极光绸带随高 / 中 / 低频分层飘动 + 胶片遮幅 + 星光
  'aurora-screening': (ctx, A) => {
    const layers = [
      { y: A.h * 0.26, amp: A.h * 0.075, freq: 4.6, speed: 0.42, color: '#60a5fa', band: A.lowBand },
      { y: A.h * 0.42, amp: A.h * 0.095, freq: 3.5, speed: -0.32, color: '#a78bfa', band: A.midBand },
      { y: A.h * 0.58, amp: A.h * 0.065, freq: 5.2, speed: 0.55, color: '#f472b6', band: A.highBand },
    ];
    for (let li = 0; li < layers.length; li += 1) {
      const L = layers[li], energy = (L.band || 0) * 0.9 + A.energy * 0.3;
      const fn = (x) => L.y + Math.sin(x / A.w * L.freq + A.t * L.speed + li * 1.9) * L.amp * (0.6 + energy)
        + Math.sin(x / A.w * L.freq * 2.3 - A.t * 0.6) * L.amp * 0.3;
      const grad = ctx.createLinearGradient(0, L.y - L.amp * 2, 0, L.y + L.amp * 2.4);
      grad.addColorStop(0, foliaRgba(L.color, 0)); grad.addColorStop(0.45, foliaRgba(L.color, 0.16 + energy * 0.24)); grad.addColorStop(1, foliaRgba(L.color, 0));
      foliaBezierCurve(ctx, A.w, A.h, fn);
      ctx.lineTo(A.w, fn(A.w) + L.amp * 3.4); ctx.lineTo(0, fn(0) + L.amp * 3.4); ctx.closePath();
      ctx.fillStyle = grad; ctx.fill();
      foliaBezierCurve(ctx, A.w, A.h, fn);
      ctx.strokeStyle = foliaRgba(L.color, 0.22 + energy * 0.25); ctx.lineWidth = 1.6; ctx.stroke();
    }
    for (let i = 0; i < 36; i += 1) {
      const x = (i * 97) % A.w, y = (i * 53) % Math.round(A.h * 0.8);
      foliaDrawStar(ctx, x, y, 1 + A.high * 1.8, 0.14 + A.high * 0.45, '#dbeafe');
    }
    ctx.fillStyle = 'rgba(0,0,0,.62)';
    ctx.fillRect(0, 0, A.w, A.h * 0.055); ctx.fillRect(0, A.h * 0.945, A.w, A.h * 0.055);
  },
  // 06 暗房胶片：齿孔胶片上下反向滚动 + 放映机光束闪烁 + 高感光颗粒
  'noir-frame': (ctx, A) => {
    ctx.fillStyle = 'rgba(0,0,0,.78)';
    ctx.fillRect(0, 0, A.w, A.h * 0.085); ctx.fillRect(0, A.h * 0.915, A.w, A.h * 0.085);
    const holeW = A.w * 0.032, gap = A.w * 0.062, off = (A.t * 42) % gap;
    for (let x = -gap + off; x < A.w + gap; x += gap) {
      ctx.fillStyle = 'rgba(235,235,235,.78)';
      ctx.fillRect(x, A.h * 0.022, holeW, A.h * 0.032);
      ctx.fillRect(A.w - x - holeW, A.h * 0.946, holeW, A.h * 0.032);
    }
    const flicker = 0.05 + A.energy * 0.12 + A.pulse * 0.10 + Math.sin(A.t * 7.5) * 0.012 + Math.sin(A.t * 13.2) * 0.004;
    const bg = ctx.createLinearGradient(0, 0, A.w, A.h);
    bg.addColorStop(0, 'rgba(255,255,255,0)'); bg.addColorStop(0.45, 'rgba(255,255,255,' + (flicker * 0.6).toFixed(3) + ')'); bg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.moveTo(A.w * 0.05, 0); ctx.lineTo(A.w * 0.18, 0); ctx.lineTo(A.w * 0.62, A.h); ctx.lineTo(A.w * 0.42, A.h); ctx.closePath(); ctx.fill();
    for (let i = 0; i < 90; i += 1) {
      const x = (i * 197 + A.t * (i % 3 ? 26 : -18)) % A.w;
      const y = (i * 89 + Math.sin(A.t * 2 + i) * 8 + A.h) % A.h;
      ctx.fillStyle = 'rgba(255,255,255,' + (0.04 + ((i * 13) % 9) / 100 + A.high * 0.1).toFixed(3) + ')';
      ctx.fillRect(x, Math.abs(y), 1.4, 1.4);
    }
    const v = ctx.createRadialGradient(A.w * 0.5, A.h * 0.5, Math.min(A.w, A.h) * 0.2, A.w * 0.5, A.h * 0.5, Math.max(A.w, A.h) * 0.7);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.62)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, A.w, A.h);
  },
  // 07 黑白社论：编辑网格 + 刊头大字缓移 + 版面分割线随频谱伸缩 + 油墨色块
  'mono-editorial': (ctx, A) => {
    const colW = A.w / 12;
    for (let i = 0; i <= 12; i += 1) {
      ctx.fillStyle = 'rgba(255,255,255,' + (i % 4 === 0 ? 0.16 : 0.07) + ')';
      ctx.fillRect(i * colW, 0, 1, A.h);
    }
    ctx.save();
    ctx.translate(A.w * 0.02 + Math.sin(A.t * 0.22) * A.w * 0.02, A.h * 0.74);
    ctx.rotate(-0.06 + Math.sin(A.t * 0.18) * 0.02);
    ctx.font = 'italic 700 ' + Math.round(A.h * 0.82) + 'px Georgia, "Times New Roman", serif';
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.16 + A.energy * 0.12) + ')';
    ctx.fillStyle = 'rgba(255,255,255,.045)';
    ctx.fillText('Aa', 0, 0); ctx.strokeText('Aa', 0, 0);
    ctx.restore();
    for (let i = 0; i < 5; i += 1) {
      const band = A.bands[(i * 3 + 2) % 16];
      const y = A.h * (0.16 + i * 0.16) + Math.sin(A.t * 0.4 + i) * 5;
      const fullW = A.w * (0.62 + band * 0.3 + (i % 2 ? A.pulse * 0.08 : 0));
      ctx.fillStyle = 'rgba(255,255,255,' + (0.24 + band * 0.3) + ')';
      ctx.fillRect(A.w * 0.34, y, fullW, i === 1 ? 3 : 1.4);
      ctx.fillStyle = foliaRgba(A.a, 0.45 + band * 0.3);
      ctx.fillRect(A.w * 0.34, y + 8, fullW * (0.2 + band * 0.5), 4);
    }
    for (let i = 0; i < 3; i += 1) {
      const band = A.bands[(i * 5 + 7) % 16];
      ctx.fillStyle = 'rgba(255,255,255,' + (0.05 + band * 0.1) + ')';
      ctx.fillRect(A.w * (0.7 + i * 0.08), A.h * (0.1 + (i % 2) * 0.5), A.w * 0.055, A.h * (0.18 + band * 0.28));
    }
  },
  // 08 纸感花园：剪纸暖阳 + 六瓣花朵绕中心绽放 + 花粉光点随高频飘散
  'paper-bloom': (ctx, A) => {
    const cx = A.w * 0.5, cy = A.h * 0.5;
    const sunX = A.w * 0.78, sunY = A.h * 0.22, sr = Math.min(A.w, A.h) * (0.16 + A.bass * 0.03);
    const sg = ctx.createRadialGradient(sunX, sunY, sr * 0.15, sunX, sunY, sr);
    sg.addColorStop(0, 'rgba(253,230,138,.62)'); sg.addColorStop(0.7, 'rgba(187,247,208,.24)'); sg.addColorStop(1, 'rgba(187,247,208,0)');
    ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sunX, sunY, sr, 0, Math.PI * 2); ctx.fill();
    for (let fl = 0; fl < 5; fl += 1) {
      const band = A.bands[(fl * 3 + 1) % 16];
      const fx = A.w * (0.14 + ((fl * 23) % 72) / 100) + Math.sin(A.t * 0.35 + fl * 1.7) * 10;
      const fy = A.h * (0.18 + ((fl * 41) % 64) / 100) + Math.cos(A.t * 0.42 + fl * 1.3) * 7;
      const petals = 6, pr = Math.min(A.w, A.h) * (0.022 + band * 0.022);
      const angle = A.t * (fl % 2 ? 0.34 : -0.28) + fl * 1.2 + A.pulse * 0.3;
      const petalLen = pr * (1.7 + band * 1.4 + A.pulse * 0.4);
      ctx.save(); ctx.translate(fx, fy);
      for (let k = 0; k < petals; k += 1) {
        ctx.save(); ctx.rotate(angle + k * Math.PI / 3);
        ctx.beginPath(); ctx.ellipse(0, -petalLen * 0.62, pr * 0.56, petalLen * 0.68, 0, 0, Math.PI * 2);
        ctx.fillStyle = foliaRgba(k % 2 ? '#bbf7d0' : A.a, 0.19 + band * 0.24 + A.mid * 0.1); ctx.fill();
        ctx.restore();
      }
      ctx.beginPath(); ctx.arc(0, 0, pr * 0.45, 0, Math.PI * 2); ctx.fillStyle = 'rgba(253,230,138,.65)'; ctx.fill();
      ctx.restore();
    }
    for (let i = 0; i < 28; i += 1) {
      const x = (i * 131 + Math.sin(A.t * 0.5 + i) * 30) % A.w;
      const y = (i * 67 + A.t * (10 + i % 5 * 6)) % A.h;
      foliaDrawStar(ctx, x, A.h - y, 1.2 + A.high * 2.1, 0.18 + A.high * 0.4, i % 3 ? '#bbf7d0' : '#fde68a');
    }
  },
  // 09 琥珀 Hi-Fi：双 VU 表指针随低频 / 中频摆动 + 电子管灯丝呼吸 + 暖光声波
  'amber-hifi': (ctx, A) => {
    const cx = A.w * 0.5, cy = A.h * 0.5;
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.min(A.w, A.h) * 0.5);
    glow.addColorStop(0, 'rgba(253,230,138,' + (0.20 + A.bass * 0.25 + A.pulse * 0.12).toFixed(3) + ')');
    glow.addColorStop(0.45, 'rgba(217,119,6,.14)'); glow.addColorStop(1, 'rgba(217,119,6,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, A.w, A.h);
    const meters = [{ x: A.w * 0.16, y: A.h * 0.82, val: A.bass, col: '#fbbf24' }, { x: A.w * 0.84, y: A.h * 0.82, val: A.mid, col: '#f59e0b' }];
    for (let mi = 0; mi < meters.length; mi += 1) {
      const m = meters[mi], R = Math.min(A.w, A.h) * 0.16;
      ctx.beginPath(); ctx.arc(m.x, m.y, R, Math.PI * 1.12, Math.PI * 1.88);
      ctx.strokeStyle = 'rgba(251,191,36,.32)'; ctx.lineWidth = 3; ctx.stroke();
      for (let i = 0; i <= 8; i += 1) {
        const ang = Math.PI * (1.12 + i * 0.095); const r1 = R * 0.88, r2 = R * (i % 2 ? 0.94 : 1);
        ctx.beginPath(); ctx.moveTo(m.x + Math.cos(ang) * r1, m.y + Math.sin(ang) * r1);
        ctx.lineTo(m.x + Math.cos(ang) * r2, m.y + Math.sin(ang) * r2);
        ctx.strokeStyle = 'rgba(253,230,138,.55)'; ctx.lineWidth = 1.2; ctx.stroke();
      }
      const na = Math.PI * (1.12 + Math.max(0, Math.min(1, m.val * 1.15 + A.pulse * 0.12)) * 0.76);
      ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(m.x + Math.cos(na) * R * 0.8, m.y + Math.sin(na) * R * 0.8);
      ctx.strokeStyle = m.col; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.beginPath(); ctx.arc(m.x, m.y, 4, 0, Math.PI * 2); ctx.fillStyle = '#fde68a'; ctx.fill();
    }
    for (let i = 0; i < 5; i += 1) {
      const y = A.h * (0.28 + i * 0.08);
      ctx.beginPath();
      for (let x = A.w * 0.26; x <= A.w * 0.74; x += 10) {
        const k = Math.floor((x - A.w * 0.26) / (A.w * 0.48) * 15);
        const amp = A.h * (0.008 + A.bands[Math.min(15, k)] * 0.065);
        const yy = y + Math.sin(x * 0.03 + A.t * (1 + i * 0.25) + i) * amp;
        if (x === A.w * 0.26) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.strokeStyle = foliaRgba('#fbbf24', 0.12 + A.energy * 0.16); ctx.lineWidth = 1.4; ctx.stroke();
    }
  },
  // 10 磁带倒带：双卷盘按能量变速旋转 + 磁带波浪连接 + 底部机械电平条
  'cassette-rewind': (ctx, A) => {
    const cy = A.h * 0.5, R = Math.min(A.w, A.h) * 0.145;
    const cx1 = A.w * 0.26, cx2 = A.w * 0.74;
    const spd = A.t * (0.8 + A.energy * 2.2) + A.pulse * 0.5;
    for (let ri = 0; ri < 2; ri += 1) {
      const x = ri ? cx2 : cx1;
      ctx.beginPath(); ctx.arc(x, cy, R, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = 4; ctx.stroke();
      ctx.beginPath(); ctx.arc(x, cy, R * 0.86, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.save(); ctx.translate(x, cy); ctx.rotate(spd * (ri ? -1 : 1));
      for (let s = 0; s < 6; s += 1) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath(); ctx.moveTo(R * 0.25, 0); ctx.lineTo(R * 0.82, 0);
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.32 + A.bass * 0.35) + ')'; ctx.lineWidth = 3.4; ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(0, 0, R * 0.24, 0, Math.PI * 2); ctx.fillStyle = '#111'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.restore();
    }
    ctx.beginPath();
    const baseY = cy + R * 1.35;
    for (let x = cx1; x <= cx2; x += 8) {
      const k = (x - cx1) / (cx2 - cx1);
      const y = baseY + Math.sin(k * Math.PI) * R * 0.5 + Math.sin(k * 18 + A.t * 2.2) * (2 + A.mid * 10);
      if (x === cx1) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.22 + A.mid * 0.3) + ')'; ctx.lineWidth = 2.4; ctx.stroke();
    for (let i = 0; i < 12; i += 1) {
      const band = A.bands[i + 2];
      const h = A.h * (0.01 + band * 0.075);
      ctx.fillStyle = foliaRgba('#e4e4e7', 0.3 + band * 0.5);
      ctx.fillRect(A.w * 0.32 + i * A.w * 0.03, A.h * 0.93 - h, A.w * 0.018, h);
    }
  },
  // 11 星云拼贴：螺旋银河粒子 + 星座连线随鼓点点亮 + 超新星冲击环
  'nebula-mosaic': (ctx, A) => {
    const cx = A.w * 0.5, cy = A.h * 0.5;
    const blob1 = ctx.createRadialGradient(A.w * 0.3, A.h * 0.4, 0, A.w * 0.3, A.h * 0.4, A.w * 0.4);
    blob1.addColorStop(0, 'rgba(139,92,246,.26)'); blob1.addColorStop(1, 'rgba(139,92,246,0)');
    ctx.fillStyle = blob1; ctx.fillRect(0, 0, A.w, A.h);
    const blob2 = ctx.createRadialGradient(A.w * 0.72, A.h * 0.62, 0, A.w * 0.72, A.h * 0.62, A.w * 0.36);
    blob2.addColorStop(0, 'rgba(56,189,248,.18)'); blob2.addColorStop(1, 'rgba(56,189,248,0)');
    ctx.fillStyle = blob2; ctx.fillRect(0, 0, A.w, A.h);
    ctx.globalCompositeOperation = 'screen';
    const count = 150;
    for (let i = 0; i < count; i += 1) {
      const arm = i % 3, rad = Math.pow(i / count, 0.72) * Math.min(A.w, A.h) * 0.46;
      const ang = arm * Math.PI * 2 / 3 + rad * 0.028 + A.t * (0.12 + A.energy * 0.15) + Math.sin(A.t * 0.5 + i) * 0.06;
      const x = cx + Math.cos(ang) * rad * 1.35, y = cy + Math.sin(ang) * rad * 0.72;
      const band = A.bands[i % 16];
      ctx.beginPath(); ctx.arc(x, y, 0.8 + band * 2.4 + (i % 7 === 0 ? 1 : 0), 0, Math.PI * 2);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,' + (0.3 + band * 0.5) + ')' : foliaRgba(arm === 0 ? '#c4b5fd' : arm === 1 ? '#38bdf8' : '#f0abfc', 0.22 + band * 0.55);
      ctx.fill();
    }
    const stars = [];
    for (let i = 0; i < 8; i += 1) {
      const ang = i * 0.86 + A.t * 0.06, rad = Math.min(A.w, A.h) * (0.30 + (i % 3) * 0.06);
      stars.push([cx + Math.cos(ang) * rad * 1.3, cy + Math.sin(ang) * rad * 0.7]);
    }
    ctx.beginPath();
    for (let i = 0; i < stars.length; i += 1) { if (i === 0) ctx.moveTo(stars[i][0], stars[i][1]); else ctx.lineTo(stars[i][0], stars[i][1]); }
    ctx.strokeStyle = 'rgba(196,181,253,' + (0.16 + A.mid * 0.3) + ')'; ctx.lineWidth = 1; ctx.stroke();
    for (let i = 0; i < stars.length; i += 1) {
      foliaDrawStar(ctx, stars[i][0], stars[i][1], 2.4 + A.bands[i * 2] * 4 + A.pulse * 2, 0.6 + A.bands[i * 2] * 0.4, '#ffffff');
    }
    if (A.pulse > 0.05) {
      ctx.beginPath(); ctx.arc(cx, cy, Math.min(A.w, A.h) * (0.1 + (1 - A.pulse) * 0.55), 0, Math.PI * 2);
      ctx.strokeStyle = foliaRgba('#c4b5fd', A.pulse * 0.55); ctx.lineWidth = 2 + A.pulse * 3; ctx.stroke();
    }
  },
  // 12 玻璃轨道：三层倾斜椭圆轨道 + 玻璃球体拖尾 + 轨道上的折射光斑
  'glass-orbit': (ctx, A) => {
    const cx = A.w * 0.5, cy = A.h * 0.5, base = Math.min(A.w, A.h) * 0.38;
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 3; i += 1) {
      const rx = base * (0.55 + i * 0.2), ry = rx * (0.32 + i * 0.035), tilt = -0.32 + i * 0.28;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(tilt);
      ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.strokeStyle = foliaRgba(i % 2 ? '#818cf8' : '#7dd3fc', 0.2 + A.energy * 0.22); ctx.lineWidth = 1.4; ctx.stroke();
      const band = A.bands[i * 4 + 2];
      const ang = A.t * (0.5 + i * 0.22) * (i % 2 ? -1 : 1) + i * 2.1;
      const ox = Math.cos(ang) * rx, oy = Math.sin(ang) * ry;
      for (let k = 0; k < 8; k += 1) {
        const ta = ang - k * 0.07 * (i % 2 ? -1 : 1);
        ctx.beginPath(); ctx.arc(Math.cos(ta) * rx, Math.sin(ta) * ry, Math.max(0.8, 5 - k * 0.55), 0, Math.PI * 2);
        ctx.fillStyle = foliaRgba(i % 2 ? '#a5b4fc' : '#7dd3fc', (1 - k / 8) * (0.35 + band * 0.4)); ctx.fill();
      }
      const orbR = 7 + band * 12 + A.pulse * 5;
      const og = ctx.createRadialGradient(ox - orbR * 0.3, oy - orbR * 0.3, 0, ox, oy, orbR);
      og.addColorStop(0, 'rgba(255,255,255,.92)'); og.addColorStop(0.55, foliaRgba('#7dd3fc', 0.6)); og.addColorStop(1, foliaRgba('#38bdf8', 0.08));
      ctx.fillStyle = og; ctx.beginPath(); ctx.arc(ox, oy, Math.max(3, orbR), 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    const sh = ctx.createLinearGradient(A.w * 0.2, 0, A.w * 0.3, A.h);
    sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.5, 'rgba(186,230,253,' + (0.05 + A.high * 0.15) + ')'); sh.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sh; ctx.beginPath(); ctx.moveTo(A.w * 0.18, 0); ctx.lineTo(A.w * 0.26, 0); ctx.lineTo(A.w * 0.5, A.h); ctx.lineTo(A.w * 0.34, A.h); ctx.closePath(); ctx.fill();
  },
  // 13 像素街机：8-bit 天际线均衡器 + 像素外星人随鼓点跳跃 + CRT 扫描线
  'pixel-arcade': (ctx, A) => {
    const grid = 8, cols = Math.floor(A.w / 34);
    ctx.fillStyle = 'rgba(192,132,252,.08)';
    for (let x = 0; x < A.w; x += 68) ctx.fillRect(x, 0, 1, A.h);
    for (let y = 0; y < A.h; y += 68) ctx.fillRect(0, y, A.w, 1);
    const baseY = A.h * 0.92;
    for (let i = 0; i < cols; i += 1) {
      const band = A.bands[Math.floor(i / cols * 16)];
      const blocks = Math.max(1, Math.round((0.4 + band * 6 + A.pulse * 1.2) * (1 - i / cols * 0.35)));
      for (let b = 0; b < blocks; b += 1) {
        ctx.fillStyle = foliaRgba(b % 2 ? '#22d3ee' : '#c084fc', 0.24 + band * 0.4);
        ctx.fillRect(i * 34 + 4, baseY - b * grid - grid, 26, grid - 1);
      }
    }
    // 像素小外星人：由方块拼成，随脉冲上下跳动
    const px = A.w * 0.5, py = A.h * 0.34 + Math.sin(A.t * 2.2) * 10 - A.pulse * 16, s = 7;
    const sprite = [
      '00111100','01111110','11011011','11111111','00100100','01011010','10100101',
    ];
    for (let r = 0; r < sprite.length; r += 1) {
      for (let c = 0; c < sprite[r].length; c += 1) {
        if (sprite[r][c] !== '1') continue;
        ctx.fillStyle = foliaRgba(r < 3 ? '#22d3ee' : '#c084fc', 0.45 + A.high * 0.35);
        ctx.fillRect(px + (c - 4) * s * 2, py + (r - 3.5) * s * 2, s * 2 - 2, s * 2 - 2);
      }
    }
    const scanY = (A.t * 70) % A.h;
    ctx.fillStyle = 'rgba(34,211,238,' + (0.12 + A.high * 0.28) + ')';
    ctx.fillRect(0, scanY, A.w, 2);
    ctx.fillStyle = 'rgba(0,0,0,.16)';
    for (let y = 0; y < A.h; y += 4) ctx.fillRect(0, y, A.w, 1);
  },
  // 14 铬光唱片架：液态金属同心环 + 高光扫掠 + 冷色星芒
  'chrome-deck': (ctx, A) => {
    const cx = A.w * 0.5, cy = A.h * 0.5, base = Math.min(A.w, A.h) * 0.34;
    ctx.globalCompositeOperation = 'screen';
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, base * 1.1);
    glow.addColorStop(0, 'rgba(248,250,252,' + (0.08 + A.energy * 0.08).toFixed(3) + ')');
    glow.addColorStop(0.55, foliaRgba('#38bdf8', 0.05)); glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, base * 1.1, 0, Math.PI * 2); ctx.fill();
    // 五层液态金属环：底环 + 两段反向扫亮的渐变高光弧 + 刻度，避免逐段创建上百个渐变导致掉帧
    for (let ring = 0; ring < 5; ring += 1) {
      const R = Math.max(2, base * (0.42 + ring * 0.16) + A.bass * base * 0.08 + A.pulse * 10);
      const dir = ring % 2 ? -1 : 1;
      const rot = A.t * (0.28 + ring * 0.04) * dir + ring * 0.8;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.strokeStyle = foliaRgba(ring % 2 ? '#94a3b8' : '#e2e8f0', 0.10 + A.energy * 0.10 + ring * 0.015);
      ctx.lineWidth = 2 + ring * 0.8 + A.pulse * 1.5; ctx.stroke();
      for (let h = 0; h < 2; h += 1) {
        const a0 = rot + h * Math.PI + Math.sin(A.t * 1.1 + ring + h) * 0.25;
        const span = 0.55 + A.high * 0.5 + A.pulse * 0.25;
        const gx0 = cx + Math.cos(a0) * R, gy0 = cy + Math.sin(a0) * R;
        const gx1 = cx + Math.cos(a0 + span) * R, gy1 = cy + Math.sin(a0 + span) * R;
        const g = ctx.createLinearGradient(gx0, gy0, gx1, gy1);
        g.addColorStop(0, foliaRgba('#f8fafc', 0.04 + A.high * 0.10));
        g.addColorStop(0.5, foliaRgba('#f8fafc', 0.32 + A.high * 0.30 + A.pulse * 0.16));
        g.addColorStop(1, foliaRgba('#38bdf8', 0.05));
        ctx.beginPath(); ctx.arc(cx, cy, R, a0, a0 + span);
        ctx.strokeStyle = g; ctx.lineWidth = 2.4 + ring * 1.05 + A.pulse * 2.6; ctx.stroke();
      }
      if (ring % 2 === 0) {
        ctx.strokeStyle = foliaRgba('#cbd5e1', 0.15); ctx.lineWidth = 1;
        for (let ti = 0; ti < 12; ti += 1) {
          const ang = rot + ti * Math.PI / 6;
          const r1 = R + 4, r2 = R + 10 + A.bands[ti % 16] * 12;
          ctx.beginPath(); ctx.moveTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
          ctx.lineTo(cx + Math.cos(ang) * r2, cy + Math.sin(ang) * r2); ctx.stroke();
        }
      }
    }
    const sweep = ((A.t * 90) % (A.w + 260)) - 130;
    const sg = ctx.createLinearGradient(sweep - 90, 0, sweep + 90, 0);
    sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.5, 'rgba(255,255,255,' + (0.10 + A.energy * 0.15) + ')'); sg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(-0.5); ctx.translate(-cx, -cy);
    ctx.fillStyle = sg; ctx.fillRect(sweep - 90, -A.h * 0.2, 180, A.h * 1.4);
    ctx.restore();
    for (let i = 0; i < 14; i += 1) {
      const ang = i * 2.399 + A.t * 0.2, rad = base * (0.6 + (i % 4) * 0.3);
      foliaDrawStar(ctx, cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad * 0.8, 1 + A.high * 3, 0.2 + A.high * 0.5, '#f8fafc');
    }
  },
  // 15 樱花回廊：朱红鸟居回廊纵深穿梭 + 旋舞花瓣 + 鼓点花瓣爆散
  'sakura-marquee': (ctx, A) => {
    const cx = A.w * 0.5, cy = A.h * 0.5;
    const speed = 0.20 + A.energy * 0.22;
    for (let k = 0; k < 6; k += 1) {
      // 每条鸟居独立循环 0→1，并在远近两端渐隐，避免整组拱门回跳造成闪烁
      const depth = (((k / 6 + A.t * speed) % 1) + 1) % 1;
      const scale = 0.32 + depth * 1.35;
      const wArch = A.w * 0.28 * scale, hArch = A.h * 0.46 * scale;
      const x = cx, y = cy - A.h * 0.04 * scale;
      const fade = Math.sin(depth * Math.PI);
      const alpha = (0.05 + fade * 0.42) * (0.72 + A.mid * 0.42);
      ctx.strokeStyle = foliaRgba('#fb7185', alpha * (0.8 + A.mid * 0.5));
      ctx.lineWidth = Math.max(2, 10 * scale);
      ctx.beginPath();
      ctx.moveTo(x - wArch, y + hArch); ctx.lineTo(x - wArch, y - hArch * 0.35);
      ctx.quadraticCurveTo(x, y - hArch * 0.72, x + wArch, y - hArch * 0.35);
      ctx.lineTo(x + wArch, y + hArch); ctx.stroke();
      ctx.lineWidth = Math.max(1.5, 6 * scale);
      ctx.beginPath(); ctx.moveTo(x - wArch * 0.7, y - hArch * 0.18); ctx.lineTo(x + wArch * 0.7, y - hArch * 0.18); ctx.stroke();
    }
    for (let i = 0; i < 32; i += 1) {
      const band = A.bands[i % 16];
      const ang = A.t * (0.35 + (i % 5) * 0.07) + i * 1.13;
      const rad = Math.min(A.w, A.h) * (0.12 + (i % 9) * 0.055) + Math.sin(A.t + i) * 12 + A.pulse * 24;
      const x = cx + Math.cos(ang) * rad * 1.4, y = cy + Math.sin(ang) * rad * 0.75;
      const size = 4 + band * 7 + A.pulse * 3;
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang * 1.6 + i);
      for (let p = 0; p < 2; p += 1) {
        ctx.beginPath(); ctx.ellipse((p ? 1 : -1) * size * 0.45, 0, size * 0.7, size * 0.38, (p ? 1 : -1) * 0.6, 0, Math.PI * 2);
        ctx.fillStyle = foliaRgba(i % 3 ? '#fecdd3' : '#fb7185', 0.26 + band * 0.38); ctx.fill();
      }
      ctx.restore();
    }
  },
  // 16 蓝图立方：等距线框立方逐层展开 + 蓝图网格 + 测量标尺扫描
  'blueprint-3d': (ctx, A) => {
    const grid = 46;
    ctx.strokeStyle = 'rgba(125,211,252,.12)'; ctx.lineWidth = 1;
    for (let x = (A.t * 8) % grid; x < A.w; x += grid) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, A.h); ctx.stroke(); }
    for (let y = (A.t * 8) % grid; y < A.h; y += grid) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(A.w, y); ctx.stroke(); }
    const cube = (cx, cy, s, rot, alpha, color) => {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); ctx.strokeStyle = foliaRgba(color, alpha); ctx.lineWidth = 1.6;
      const dx = s * 0.87, dy = s * 0.5;
      ctx.beginPath();
      ctx.moveTo(0, -s); ctx.lineTo(dx, -dy); ctx.lineTo(dx, dy); ctx.lineTo(0, s); ctx.lineTo(-dx, dy); ctx.lineTo(-dx, -dy); ctx.closePath();
      ctx.moveTo(0, 0); ctx.lineTo(0, -s); ctx.moveTo(0, 0); ctx.lineTo(dx, -dy); ctx.moveTo(0, 0); ctx.lineTo(-dx, -dy);
      ctx.moveTo(0, s); ctx.lineTo(0, 0);
      ctx.stroke(); ctx.restore();
    };
    for (let i = 0; i < 4; i += 1) {
      const band = A.bands[(i * 4 + 1) % 16];
      const x = A.w * (0.22 + (i % 2) * 0.42), y = A.h * (0.28 + Math.floor(i / 2) * 0.34);
      const s = Math.min(A.w, A.h) * (0.06 + band * 0.085 + A.pulse * 0.02);
      const rot = A.t * 0.3 * (i % 2 ? -1 : 1) + i * 0.2;
      cube(x, y, s, rot, 0.25 + band * 0.5, i % 2 ? '#7dd3fc' : '#38bdf8');
      cube(x, y, s * (0.55 + A.energy * 0.5), -rot * 0.7, 0.14 + band * 0.3, '#e0f2fe');
    }
    const scanX = (A.t * 120) % A.w;
    ctx.fillStyle = 'rgba(125,211,252,.24)'; ctx.fillRect(scanX, 0, 2, A.h);
    for (let i = 0; i < 16; i += 1) {
      const band = A.bands[i];
      const x = A.w * 0.08 + i * A.w * 0.055;
      ctx.fillStyle = foliaRgba('#38bdf8', 0.2 + band * 0.5);
      ctx.fillRect(x, A.h * 0.94 - band * A.h * 0.08, A.w * 0.032, 2 + band * 8);
    }
  },
  // 17 落日公路：条纹霓虹落日 + 向地平线飞驰的透视公路 + 复古星空
  'sunset-drive': (ctx, A) => {
    const horizon = A.h * 0.58, vpX = A.w * 0.5;
    const sunX = A.w * 0.72, sunY = horizon - A.h * 0.05, R = A.h * (0.16 + A.bass * 0.025);
    const sg = ctx.createLinearGradient(0, sunY - R, 0, sunY + R);
    sg.addColorStop(0, '#fde68a'); sg.addColorStop(0.5, '#fb923c'); sg.addColorStop(1, '#f472b6');
    ctx.save(); ctx.beginPath(); ctx.arc(sunX, sunY, R, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = sg; ctx.fillRect(sunX - R, sunY - R, R * 2, R * 2);
    for (let i = 0; i < 7; i += 1) {
      const yy = sunY + i * R * 0.16 - R * 0.1;
      ctx.fillStyle = 'rgba(8,3,15,.9)'; ctx.fillRect(sunX - R, yy, R * 2, 2 + i * 1.8);
    }
    ctx.restore();
    const glow = ctx.createRadialGradient(sunX, sunY, R * 0.8, sunX, sunY, R * 2.2);
    glow.addColorStop(0, 'rgba(244,114,182,.26)'); glow.addColorStop(1, 'rgba(244,114,182,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(sunX, sunY, R * 2.2, 0, Math.PI * 2); ctx.fill();
    // 山脊
    ctx.beginPath(); ctx.moveTo(0, horizon);
    for (let x = 0; x <= A.w; x += 30) {
      const y = horizon - Math.abs(Math.sin(x * 0.008 + 1.2)) * A.h * 0.07 - Math.abs(Math.sin(x * 0.02)) * A.h * 0.025;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(A.w, horizon); ctx.closePath(); ctx.fillStyle = 'rgba(16,6,32,.9)'; ctx.fill();
    // 透视路面
    ctx.fillStyle = 'rgba(10,4,24,.72)'; ctx.fillRect(0, horizon, A.w, A.h - horizon);
    ctx.strokeStyle = 'rgba(244,114,182,' + (0.34 + A.energy * 0.25) + ')'; ctx.lineWidth = 1.6;
    for (let i = -8; i <= 8; i += 1) {
      ctx.beginPath(); ctx.moveTo(vpX + i * 10, horizon); ctx.lineTo(vpX + i * A.w * 0.14, A.h); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(244,114,182,' + (0.22 + A.energy * 0.24).toFixed(3) + ')';
    ctx.fillRect(0, horizon - 1, A.w, 2 + A.pulse * 2);
    const move = ((A.t * (0.35 + A.bass * 0.9)) % 1 + 1) % 1;
    for (let i = 0; i < 10; i += 1) {
      const p = ((i + move) / 10);
      const y = horizon + Math.pow(p, 2.1) * (A.h - horizon);
      ctx.fillStyle = 'rgba(253,230,138,' + (0.16 + p * 0.55).toFixed(3) + ')';
      ctx.fillRect(vpX - p * A.w * 0.22, y, p * A.w * 0.44, 1.5 + p * 3);
      if (i % 2 === 0) {
        ctx.fillStyle = 'rgba(255,247,237,' + (0.28 + p * 0.5).toFixed(3) + ')';
        ctx.fillRect(vpX - p * A.w * 0.018, y + 4, Math.max(1.5, p * A.w * 0.036), 1.5 + p * 5);
      }
    }
    for (let i = 0; i < 26; i += 1) {
      foliaDrawStar(ctx, (i * 113) % A.w, (i * 47) % Math.round(horizon * 0.72), 1 + A.high * 1.6, 0.2 + A.high * 0.4, '#fbcfe8');
    }
  },
  // 18 蓝调午夜：爵士烟雾团 + 漂浮音符 + 琥珀聚光灯
  'midnight-jazz': (ctx, A) => {
    ctx.globalCompositeOperation = 'screen';
    // 摇摆聚光灯：光束角度与亮度跟随旋律 / 歌词脉冲
    ctx.save();
    ctx.translate(A.w * 0.82, 0);
    ctx.rotate(Math.sin(A.t * 0.62) * 0.09 + (A.melody - 0.5) * 0.10 + A.pulse * 0.04);
    const cone = ctx.createLinearGradient(A.w * 0.0, 0, A.w * 0.1, A.h);
    cone.addColorStop(0, foliaRgba('#f59e0b', 0.20 + A.mid * 0.18 + A.wordHit * 0.14));
    cone.addColorStop(1, foliaRgba('#f59e0b', 0));
    ctx.fillStyle = cone;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(A.w * 0.09, 0); ctx.lineTo(-A.w * 0.08, A.h); ctx.lineTo(-A.w * 0.60, A.h); ctx.closePath(); ctx.fill();
    ctx.restore();
    // 舞台中央的爵士光晕与扩散光圈
    const jg = ctx.createRadialGradient(A.w * 0.5, A.h * 0.56, 0, A.w * 0.5, A.h * 0.56, Math.min(A.w, A.h) * 0.62);
    jg.addColorStop(0, foliaRgba('#f59e0b', 0.06 + A.melody * 0.14 + A.pulse * 0.10));
    jg.addColorStop(0.6, foliaRgba('#3b82f6', 0.03 + A.mid * 0.06));
    jg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = jg; ctx.fillRect(0, 0, A.w, A.h);
    for (let k = 0; k < 2; k += 1) {
      const rr = Math.min(A.w, A.h) * (0.20 + k * 0.12 + (1 - A.pulse) * 0.10 + A.melody * 0.06);
      ctx.beginPath(); ctx.ellipse(A.w * 0.5, A.h * 0.58, rr * 1.5, rr * 0.72, 0, 0, Math.PI * 2);
      ctx.strokeStyle = foliaRgba('#fbbf24', (0.10 + A.melody * 0.16 + A.pulse * 0.12) * (1 - k * 0.3));
      ctx.lineWidth = 1.3 + A.pulse * 1.6; ctx.stroke();
    }
    for (let i = 0; i < 10; i += 1) {
      const band = A.bands[i % 16];
      const x = A.w * (0.18 + i * 0.075) + Math.sin(A.t * 0.32 + i * 1.7) * 60;
      const y = A.h * (0.78 - i * 0.055) + Math.cos(A.t * 0.4 + i) * 26;
      const r = Math.min(A.w, A.h) * (0.12 + band * 0.1 + (i % 3) * 0.04);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, foliaRgba(i % 2 ? '#f59e0b' : '#3b82f6', 0.10 + band * 0.15 + A.energy * 0.06)); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    // 手绘八分音符（避免部分安卓 WebView 缺少音乐符号字体出现方框）
    const drawNote = (x, y, size, color, rot) => {
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.fillStyle = color;
      ctx.beginPath(); ctx.ellipse(0, 0, size * 0.42, size * 0.30, -0.32, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(size * 0.23, -size * 1.5, size * 0.12, size * 1.5);
      ctx.beginPath(); ctx.moveTo(size * 0.35, -size * 1.5);
      ctx.quadraticCurveTo(size * 1.05, -size * 1.16, size * 0.62, -size * 0.55);
      ctx.quadraticCurveTo(size * 0.78, -size * 1.0, size * 0.35, -size * 1.08);
      ctx.closePath(); ctx.fill(); ctx.restore();
    };
    const noteBase = Math.min(A.w, A.h) * 0.066;
    for (let i = 0; i < 6; i += 1) {
      const band = A.bands[(i * 3 + 1) % 16];
      const x = A.w * (0.14 + i * 0.14) + Math.sin(A.t * 0.7 + i * 2) * 22;
      const y = A.h * (0.3 + (i % 3) * 0.2) + Math.cos(A.t * 0.55 + i) * 18 - A.pulse * 12;
      drawNote(x, y, noteBase * (0.78 + (i % 3) * 0.16), foliaRgba(i % 2 ? '#fbbf24' : '#fcd34d', 0.32 + band * 0.5 + A.mid * 0.18), -0.18 + Math.sin(A.t * 0.6 + i) * 0.14);
    }
  },
  // 19 全息电台：旋转雷达扫描 + 透视全息网格 + 故障扫描带 + 波形环
  'hologram-radio': (ctx, A) => {
    const cx = A.w * 0.5, cy = A.h * 0.48, base = Math.min(A.w, A.h) * 0.36;
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 4; i += 1) {
      ctx.beginPath(); ctx.arc(cx, cy, base * (0.35 + i * 0.25), 0, Math.PI * 2);
      ctx.strokeStyle = foliaRgba('#22d3ee', 0.10 + i * 0.04 + A.energy * 0.12); ctx.lineWidth = 1.2; ctx.stroke();
    }
    const sweep = A.t * 1.4;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(sweep);
    const wedge = ctx.createLinearGradient(0, 0, base, 0);
    wedge.addColorStop(0, foliaRgba('#22d3ee', 0.35 + A.mid * 0.2)); wedge.addColorStop(1, foliaRgba('#22d3ee', 0));
    ctx.fillStyle = wedge; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, base, -0.38, 0); ctx.closePath(); ctx.fill();
    ctx.restore();
    // 透视网格地面
    const gy = A.h * 0.72;
    ctx.strokeStyle = foliaRgba('#67e8f9', 0.20 + A.energy * 0.16); ctx.lineWidth = 1;
    for (let i = -8; i <= 8; i += 1) {
      ctx.beginPath(); ctx.moveTo(cx + i * 14, gy); ctx.lineTo(cx + i * A.w * 0.13, A.h); ctx.stroke();
    }
    const offset = (A.t * 0.6) % 1;
    for (let i = 0; i < 8; i += 1) {
      const p = ((i + offset) / 8); const y = gy + Math.pow(p, 2) * (A.h - gy);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(A.w, y); ctx.stroke();
    }
    // 故障扫描带
    const gl = (A.t * 170) % A.h;
    ctx.fillStyle = 'rgba(103,232,249,' + (0.08 + A.high * 0.24) + ')'; ctx.fillRect(0, gl, A.w, 2);
    ctx.fillStyle = 'rgba(34,211,238,' + (0.04 + A.pulse * 0.10) + ')'; ctx.fillRect(0, gl - 8, A.w, 6);
    // 波形环
    ctx.beginPath();
    for (let j = 0; j <= 60; j += 1) {
      const ang = j / 60 * Math.PI * 2; const r = base * 0.72 + A.bands[j % 16] * base * 0.16;
      const x = cx + Math.cos(ang) * r, y = cy + Math.sin(ang) * r * 0.62;
      if (j === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = foliaRgba('#67e8f9', 0.28 + A.mid * 0.35); ctx.lineWidth = 1.6; ctx.stroke();
  },
  // 20 月相表盘：八相月轮椭圆公转 + 中央月面环形山 + 月晕随低频增强
  'lunar-dial': (ctx, A) => {
    const cx = A.w * 0.5, cy = A.h * 0.45;
    const R = Math.min(A.w, A.h) * (0.13 + A.bass * 0.022 + A.pulse * 0.020), orbRx = A.w * (0.36 + A.melody * 0.018), orbRy = A.h * (0.22 + A.melody * 0.012);
    const halo = ctx.createRadialGradient(cx, cy, R * 0.6, cx, cy, R * (2.8 + A.melody * 0.8));
    halo.addColorStop(0, foliaRgba('#fde68a', 0.25 + A.energy * 0.20 + A.melody * 0.14)); halo.addColorStop(1, foliaRgba('#fde68a', 0));
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(cx, cy, R * (2.8 + A.melody * 0.8), 0, Math.PI * 2); ctx.fill();
    // 旋律月晕环：随节拍外扩，逐字触发更亮
    for (let k = 0; k < 3; k += 1) {
      const pr = R * (1.35 + k * 0.42 + (1 - A.pulse) * 0.30 + A.wordHit * 0.12);
      ctx.beginPath(); ctx.arc(cx, cy, Math.max(4, pr), 0, Math.PI * 2);
      ctx.strokeStyle = foliaRgba(k % 2 ? '#fef3c7' : '#fde68a', (0.08 + A.melody * 0.18 + A.pulse * 0.10) * (1 - k * 0.22));
      ctx.lineWidth = 1.2 + A.pulse * 1.8; ctx.stroke();
    }
    const mg = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.3, R * 0.1, cx, cy, R);
    mg.addColorStop(0, '#fffbe8'); mg.addColorStop(0.7, '#f5d78e'); mg.addColorStop(1, '#c79b4a');
    ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 5; i += 1) {
      const ang = i * 1.7, rr = R * (0.18 + (i % 3) * 0.16);
      ctx.beginPath(); ctx.arc(cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr, R * (0.08 + (i % 2) * 0.07), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(120,82,28,.22)'; ctx.fill();
    }
    ctx.beginPath(); ctx.ellipse(cx, cy, orbRx, orbRy, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(253,230,138,.18)'; ctx.lineWidth = 1; ctx.stroke();
    for (let i = 0; i < 8; i += 1) {
      const phase = i / 8, ang = phase * Math.PI * 2 + A.t * (0.16 + A.melody * 0.22) + A.pulse * 0.12;
      const x = cx + Math.cos(ang) * orbRx, y = cy + Math.sin(ang) * orbRy;
      const r = Math.max(4, (R * 0.28) * (0.82 + Math.sin(ang) * 0.16) + A.bands[(i * 2) % 16] * 7 + A.pulse * 3);
      const phaseAngle = phase * Math.PI * 2 + A.t * (0.42 + A.melody * 0.55);
      const lit = Math.cos(phaseAngle) * 0.5 + 0.5;
      const litDir = Math.sin(phaseAngle) >= 0 ? 1 : -1;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = 'rgba(16,22,40,.9)'; ctx.fill();
      ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
      // 先画整颗亮月，再用偏移的暗圆切出真实月相（新月→弦月→满月连续过渡）
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = 'rgba(254,243,199,.92)'; ctx.fill();
      ctx.beginPath(); ctx.arc(x + litDir * lit * r * 2.02, y, r * 1.01, 0, Math.PI * 2); ctx.fillStyle = 'rgba(15,23,42,.94)'; ctx.fill();
      ctx.restore();
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(253,230,138,' + (0.22 + lit * 0.36).toFixed(3) + ')'; ctx.lineWidth = 1; ctx.stroke();
    }
    for (let i = 0; i < 24; i += 1) {
      const tw = 0.5 + 0.5 * Math.sin(A.t * (1.2 + (i % 4) * 0.35) + i * 1.9);
      foliaDrawStar(ctx, (i * 173) % A.w, (i * 67) % A.h, 1 + A.high * 1.4 + tw * 0.8, 0.14 + A.high * 0.35 + tw * 0.12, '#ffffff');
    }
    // 逐字/逐行触发：一颗流星沿轨道掠过
    if (A.wordHit > 0.05 || A.lineHit > 0.05) {
      const sweep = 1 - Math.max(A.wordHit, A.lineHit * 0.8);
      const mAng = Math.PI * (0.15 + sweep * 0.75);
      const mx = cx + Math.cos(mAng) * orbRx * 1.18, my = cy + Math.sin(mAng) * orbRy * 1.18;
      const tailAng = mAng - 0.22;
      const tg = ctx.createLinearGradient(mx, my, cx + Math.cos(tailAng) * orbRx * 1.18, cy + Math.sin(tailAng) * orbRy * 1.18);
      tg.addColorStop(0, foliaRgba('#fffbe8', 0.75)); tg.addColorStop(1, foliaRgba('#fde68a', 0));
      ctx.strokeStyle = tg; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(cx + Math.cos(tailAng) * orbRx * 1.18, cy + Math.sin(tailAng) * orbRy * 1.18); ctx.stroke();
      foliaDrawStar(ctx, mx, my, 2.6, 0.9, '#fffbe8');
    }
  },
  // 21 潮汐时钟：四层海浪涨落 + 月光水面倒影 + 鼓点涟漪扩散
  'tide-clock': (ctx, A) => {
    const moonX = A.w * 0.74, moonY = A.h * 0.25, mr = Math.min(A.w, A.h) * (0.09 + A.pulse * 0.010);
    const moonHalo = ctx.createRadialGradient(moonX, moonY, mr * 0.8, moonX, moonY, mr * (3.4 + A.melody * 1.1));
    moonHalo.addColorStop(0, foliaRgba('#99f6e4', 0.12 + A.melody * 0.14 + A.pulse * 0.10)); moonHalo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = moonHalo; ctx.beginPath(); ctx.arc(moonX, moonY, mr * (3.4 + A.melody * 1.1), 0, Math.PI * 2); ctx.fill();
    const mg = ctx.createRadialGradient(moonX, moonY, mr * 0.2, moonX, moonY, mr);
    mg.addColorStop(0, 'rgba(240,253,250,.9)'); mg.addColorStop(1, 'rgba(153,246,228,.15)');
    ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(moonX, moonY, mr, 0, Math.PI * 2); ctx.fill();
    const seaTop = A.h * 0.62;
    for (let layer = 0; layer < 4; layer += 1) {
      const base = seaTop + layer * A.h * 0.09;
      const amp = A.h * (0.025 + layer * 0.008) * (0.62 + A.mid * 0.7 + A.melody * 0.38 + (layer === 3 ? A.bass * 0.5 : 0) + A.pulse * 0.22);
      const waveSpeed = 0.55 + layer * 0.28 + A.melody * 0.55 + A.pulse * 0.25;
      ctx.beginPath(); ctx.moveTo(0, A.h);
      for (let x = 0; x <= A.w; x += 12) {
        const y = base + Math.sin(x / A.w * (7 + layer * 2.1) + A.t * waveSpeed + layer * 1.6) * amp
          + Math.sin(x / 52 + A.t * (0.9 + A.melody * 0.7) + layer) * amp * 0.22;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(A.w, A.h); ctx.closePath();
      const c = ['rgba(13,148,136,.38)', 'rgba(15,118,110,.44)', 'rgba(14,116,144,.52)', 'rgba(8,47,73,.68)'][layer];
      ctx.fillStyle = c; ctx.fill();
      ctx.strokeStyle = foliaRgba('#99f6e4', 0.18 + layer * 0.04 + A.mid * 0.12); ctx.lineWidth = 1.4; ctx.stroke();
      for (let k = 0; k < 5; k += 1) {
        const sx = A.w * (0.08 + k * 0.21) + Math.sin(A.t * 0.5 + k + layer) * 18;
        const sy = base + Math.sin(sx / A.w * (7 + layer * 2.1) + A.t * (0.7 + layer * 0.3) + layer * 1.6) * amp
          + Math.sin(sx / 52 + A.t * 1.1 + layer) * amp * 0.22;
        ctx.fillStyle = foliaRgba('#ccfbf1', 0.16 + A.high * 0.26 + layer * 0.02);
        ctx.beginPath(); ctx.arc(sx, sy, 1 + (k % 2) * 0.8, 0, Math.PI * 2); ctx.fill();
      }
    }
    // 月光倒影
    const ref = ctx.createLinearGradient(0, seaTop, 0, A.h);
    ref.addColorStop(0, 'rgba(240,253,250,' + (0.22 + A.mid * 0.16) + ')'); ref.addColorStop(1, 'rgba(240,253,250,0)');
    ctx.fillStyle = ref;
    for (let i = 0; i < 12; i += 1) {
      const ww = mr * (0.4 + Math.sin(A.t * 2 + i) * 0.2 + (i % 3) * 0.1);
      ctx.fillRect(moonX - ww + Math.sin(A.t * 1.4 + i) * 8, seaTop + i * A.h * 0.03, ww * 2, 3);
    }
    // 逐字/逐行节拍的多重涟漪：两圈错开扩散
    for (let k = 0; k < 2; k += 1) {
      const p = Math.max(0, A.pulse - k * 0.18);
      if (p > 0.035) {
        ctx.beginPath(); ctx.ellipse(A.w * 0.5, seaTop, A.w * (0.09 + k * 0.04 + (1 - p) * 0.36), A.h * (0.018 + k * 0.008 + (1 - p) * 0.08), 0, 0, Math.PI * 2);
        ctx.strokeStyle = foliaRgba('#99f6e4', p * (0.48 - k * 0.12)); ctx.lineWidth = 2 - k * 0.5; ctx.stroke();
      }
    }
  },
  // 22 余烬沙漏：黑金沙漏倾泻余烬 + 炉火随低频骤亮 + 向上火星
  'ember-hourglass': (ctx, A) => {
    const cx = A.w * 0.5, cy = A.h * 0.5, H = Math.min(A.w, A.h) * 0.36, W = H * 0.56;
    const glow = ctx.createRadialGradient(cx, cy + H * 0.25, 0, cx, cy + H * 0.25, H * 1.2);
    glow.addColorStop(0, 'rgba(253,230,138,' + (0.14 + A.bass * 0.24 + A.pulse * 0.12).toFixed(3) + ')');
    glow.addColorStop(0.5, 'rgba(217,119,6,.12)'); glow.addColorStop(1, 'rgba(217,119,6,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, A.w, A.h);
    ctx.strokeStyle = foliaRgba('#fbbf24', 0.32 + A.energy * 0.25); ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx - W, cy - H); ctx.lineTo(cx + W, cy - H);
    ctx.quadraticCurveTo(cx + W * 0.86, cy - H * 0.2, cx, cy);
    ctx.quadraticCurveTo(cx - W * 0.86, cy - H * 0.2, cx - W, cy - H);
    ctx.moveTo(cx - W, cy + H); ctx.lineTo(cx + W, cy + H);
    ctx.quadraticCurveTo(cx + W * 0.86, cy + H * 0.2, cx, cy);
    ctx.quadraticCurveTo(cx - W * 0.86, cy + H * 0.2, cx - W, cy + H);
    ctx.stroke();
    ctx.fillStyle = 'rgba(251,191,36,.28)';
    ctx.beginPath(); ctx.moveTo(cx - W * 0.6, cy + H * 0.82); ctx.lineTo(cx + W * 0.6, cy + H * 0.82); ctx.lineTo(cx + W * 0.2, cy + H * 0.42); ctx.lineTo(cx - W * 0.2, cy + H * 0.42); ctx.closePath(); ctx.fill();
    for (let i = 0; i < 40; i += 1) {
      const speed = 0.4 + (i % 7) * 0.12 + A.energy * 0.6;
      const p = ((i / 40) + A.t * speed * 0.25) % 1;
      const yy = cy - H * 0.55 + p * H * 1.35;
      const xx = cx + Math.sin(i * 2.4 + A.t * 2) * W * (0.12 + p * 0.34) * (1 - Math.abs(p - 0.55));
      const r = 1.2 + (i % 4) * 0.7 + A.high * 1.4;
      ctx.beginPath(); ctx.arc(xx, yy, r, 0, Math.PI * 2);
      ctx.fillStyle = foliaRgba(i % 2 ? '#fde68a' : '#f97316', 0.28 + (1 - p) * 0.4 + A.pulse * 0.15); ctx.fill();
    }
    for (let i = 0; i < 18; i += 1) {
      const p = ((i / 18) + A.t * (0.12 + (i % 3) * 0.05)) % 1;
      const x = cx + Math.sin(i * 3.1 + A.t * 0.8) * W * 1.4;
      const y = cy + H * 0.9 - p * H * 2.0;
      foliaDrawStar(ctx, x, y, 1.2 + A.high * 2, (1 - p) * 0.45 + A.pulse * 0.25, '#fb923c');
    }
  },
  // 23 星轨天文钟：四层星盘刻度反向旋转 + 长曝光星轨 + 节拍流星
  'starlight-orbit': (ctx, A) => {
    const cx = A.w * 0.5, cy = A.h * 0.5, base = Math.min(A.w, A.h) * 0.38;
    ctx.globalCompositeOperation = 'screen';
    for (let ring = 0; ring < 4; ring += 1) {
      const R = base * (0.34 + ring * 0.21) + A.bass * base * 0.03;
      const rot = A.t * (ring % 2 ? -0.24 : 0.18) * (1 + ring * 0.22) + ring * 0.9;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.strokeStyle = foliaRgba(ring % 2 ? '#818cf8' : '#fbbf24', 0.16 + A.energy * 0.12 + A.bands[ring * 4] * 0.2); ctx.lineWidth = 1.2; ctx.stroke();
      for (let i = 0; i < 24; i += 1) {
        const aa = rot + i / 24 * Math.PI * 2;
        const len = R * (i % 6 === 0 ? 0.09 : 0.04) * (1 + A.bands[(i + ring * 3) % 16] * 0.9);
        ctx.beginPath(); ctx.moveTo(cx + Math.cos(aa) * R, cy + Math.sin(aa) * R);
        ctx.lineTo(cx + Math.cos(aa) * (R + len), cy + Math.sin(aa) * (R + len));
        ctx.strokeStyle = foliaRgba(i % 6 === 0 ? '#fde68a' : '#ffffff', 0.18 + A.bands[i % 16] * 0.35); ctx.lineWidth = 1; ctx.stroke();
      }
    }
    ctx.save(); ctx.translate(cx, cy);
    for (let i = 0; i < 40; i += 1) {
      const ang = i * 0.42 + A.t * 0.03, rad = base * (0.5 + (i % 6) * 0.09);
      ctx.beginPath(); ctx.arc(Math.cos(ang) * rad, Math.sin(ang) * rad, 1 + A.high * 1.8, 0, Math.PI * 2);
      ctx.fillStyle = foliaRgba(i % 4 ? '#fde68a' : '#c7d2fe', 0.2 + A.high * 0.4); ctx.fill();
    }
    ctx.restore();
    if (A.pulse > 0.05) {
      const sx = cx - base * 1.3 + (1 - A.pulse) * base * 1.2, sy = cy - base * 0.7 + (1 - A.pulse) * base * 0.6;
      const lg = ctx.createLinearGradient(sx, sy, sx + base * 0.6, sy + base * 0.3);
      lg.addColorStop(0, 'rgba(255,255,255,' + (A.pulse * 0.7) + ')'); lg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = lg; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + base * 0.6, sy + base * 0.3); ctx.stroke();
    }
  },
  // 24 金色沙龙：拱镜长廊 + 吊灯光斑 + 扫过镜面的金色光波
  'golden-salon': (ctx, A) => {
    ctx.globalCompositeOperation = 'screen';
    const H = A.h, W = A.w;
    for (let i = 0; i < 4; i += 1) {
      const x = W * (0.12 + i * 0.25);
      const w = W * 0.15;
      const h = H * (0.42 + 0.06 * Math.sin(A.t * 0.6 + i * 1.3)) * (1 + A.bass * 0.12);
      ctx.beginPath(); ctx.moveTo(x - w * 0.5, H);
      ctx.lineTo(x - w * 0.5, H * 0.48 - h * 0.5);
      ctx.quadraticCurveTo(x, H * 0.48 - h * 0.5 - w * 0.62, x + w * 0.5, H * 0.48 - h * 0.5);
      ctx.lineTo(x + w * 0.5, H); ctx.closePath();
      ctx.fillStyle = foliaRgba(i % 2 ? '#f6c453' : '#fef3c7', 0.05 + A.bands[(i * 3) % 16] * 0.10 + A.melody * 0.04);
      ctx.fill(); ctx.strokeStyle = foliaRgba('#f6c453', 0.20 + A.mid * 0.18); ctx.lineWidth = 1.6; ctx.stroke();
    }
    const sweep = ((A.t * 0.22) % 1) * (W + H * 0.8) - H * 0.4;
    const sg = ctx.createLinearGradient(sweep, 0, sweep + H * 0.5, H * 0.4);
    sg.addColorStop(0, 'rgba(246,196,83,0)'); sg.addColorStop(0.5, foliaRgba('#fef3c7', 0.20 + A.high * 0.16)); sg.addColorStop(1, 'rgba(246,196,83,0)');
    ctx.fillStyle = sg; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 9; i += 1) {
      const bx = W * (0.14 + (i * 37 % 74) / 100), by = H * (0.14 + (i * 23 % 30) / 100) + Math.sin(A.t * 0.8 + i) * 8;
      const br = 8 + (i % 4) * 5 + A.bands[i % 16] * 22;
      const bg = ctx.createRadialGradient(bx, by, 0, bx, by, br);
      bg.addColorStop(0, foliaRgba('#fef3c7', 0.34 + A.high * 0.25)); bg.addColorStop(1, 'rgba(246,196,83,0)');
      ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
    }
  },
  // 25 兰紫花墙：花砖矩阵波浪起伏 + 花瓣边缘高光
  'orchid-mosaic': (ctx, A) => {
    ctx.globalCompositeOperation = 'screen';
    const cols = 10, rows = 4, cw = A.w / cols, ch = A.h / rows;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const idx = (r * cols + c) % 16;
        const wave = 0.5 + 0.5 * Math.sin(c * 0.8 + r * 1.1 - A.t * (0.9 + A.melody * 0.9));
        const v = Math.max(A.bands[idx] * 0.75, wave * 0.35);
        const x = c * cw + cw * 0.5, y = r * ch + ch * 0.5 + Math.sin(A.t * 0.7 + c * 0.6) * 4;
        const pr = Math.min(cw, ch) * (0.18 + v * 0.22);
        ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4 + Math.sin(A.t * 0.5 + c + r) * 0.3);
        ctx.beginPath();
        ctx.ellipse(-pr * 0.45, 0, pr * 0.62, pr * 0.34, 0, 0, Math.PI * 2);
        ctx.ellipse(pr * 0.45, 0, pr * 0.62, pr * 0.34, 0, 0, Math.PI * 2);
        ctx.ellipse(0, -pr * 0.45, pr * 0.34, pr * 0.62, 0, 0, Math.PI * 2);
        ctx.ellipse(0, pr * 0.45, pr * 0.34, pr * 0.62, 0, 0, Math.PI * 2);
        ctx.fillStyle = foliaRgba((r + c) % 2 ? '#c084fc' : '#e9d5ff', 0.10 + v * 0.26 + A.pulse * 0.08); ctx.fill();
        ctx.restore();
      }
    }
  },
  // 26 象牙画框：透视画框长廊 + 顶部聚光灯
  'ivory-portrait': (ctx, A) => {
    const cx = A.w * 0.5, cy = A.h * 0.48;
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 7; i += 1) {
      const p = ((i + (A.t * 0.16) % 1) / 7);
      const s = 0.42 + p * 1.25;
      const w = A.w * 0.16 * s, h = A.h * 0.34 * s;
      const x = cx + (i % 2 ? 1 : -1) * A.w * 0.22 * (0.4 + p) - w / 2;
      const y = cy - h / 2 + Math.sin(A.t * 0.5 + i) * 6;
      ctx.strokeStyle = foliaRgba('#e7d8b8', (0.26 - p * 0.18) * (0.7 + A.bands[i * 2] * 0.8)); ctx.lineWidth = 2 + A.pulse * 1.5;
      ctx.strokeRect(x, y, w, h);
      ctx.strokeStyle = foliaRgba('#faf5e9', 0.10); ctx.lineWidth = 1; ctx.strokeRect(x + w * 0.09, y + h * 0.09, w * 0.82, h * 0.82);
    }
    const lampX = A.w * (0.5 + Math.sin(A.t * 0.4) * 0.22);
    const lg = ctx.createLinearGradient(lampX, 0, cx, A.h);
    lg.addColorStop(0, foliaRgba('#faf5e9', 0.15 + A.high * 0.12)); lg.addColorStop(1, 'rgba(231,216,184,0)');
    ctx.fillStyle = lg; ctx.beginPath(); ctx.moveTo(lampX - 18, 0); ctx.lineTo(lampX + 18, 0); ctx.lineTo(cx + A.w * 0.18, A.h); ctx.lineTo(cx - A.w * 0.18, A.h); ctx.closePath(); ctx.fill();
  },
  // 27 诗行瀑布：竖排字行垂落 + 逐字高亮
  'poem-stream': (ctx, A) => {
    ctx.globalCompositeOperation = 'screen';
    for (let c = 0; c < 11; c += 1) {
      const x = A.w * (0.08 + c * 0.084);
      const speed = 16 + (c % 4) * 9 + A.mid * 34;
      const off = (A.t * speed + c * 57) % (A.h + 80);
      for (let k = 0; k < 6; k += 1) {
        const y = (off + k * 46) % (A.h + 80) - 40;
        const band = A.bands[(c + k) % 16];
        const hot = k === 2 && (A.wordHit > 0.2 || A.lineHit > 0.3);
        ctx.fillStyle = foliaRgba(hot ? '#ffffff' : (c % 2 ? '#60a5fa' : '#dbeafe'), (0.10 + band * 0.34 + (hot ? A.wordHit * 0.35 : 0)));
        ctx.fillRect(x, y, 2 + band * 3.5, 24 + band * 16);
      }
      ctx.fillStyle = foliaRgba('#60a5fa', 0.05 + A.melody * 0.08);
      ctx.fillRect(x - 6, 0, 1, A.h);
    }
  },
  // 28 霓虹情书：手绘霓虹心形 + 夜雨玻璃流光
  'neon-ballad': (ctx, A) => {
    ctx.globalCompositeOperation = 'screen';
    const cx = A.w * 0.5, cy = A.h * 0.46, R = Math.min(A.w, A.h) * (0.17 + A.pulse * 0.025);
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.sin(A.t * 0.4) * 0.05);
    ctx.beginPath();
    for (let i = 0; i <= 72; i += 1) {
      const a = i / 72 * Math.PI * 2;
      const hx = 16 * Math.pow(Math.sin(a), 3);
      const hy = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a));
      const px = hx / 16 * R, py = hy / 16 * R;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.strokeStyle = foliaRgba('#f472b6', 0.34 + A.melody * 0.26 + A.pulse * 0.22); ctx.lineWidth = 2.2 + A.pulse * 2.6; ctx.stroke();
    ctx.strokeStyle = foliaRgba('#fbcfe8', 0.14 + A.wordHit * 0.30); ctx.lineWidth = 0.9; ctx.stroke();
    ctx.restore();
    for (let i = 0; i < 22; i += 1) {
      const rx = (i * 89) % A.w, ry = (i * 53 + A.t * (40 + (i % 4) * 18)) % A.h;
      ctx.strokeStyle = foliaRgba('#fbcfe8', 0.06 + A.high * 0.14); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 5, ry + 22); ctx.stroke();
    }
  },
  // 29 唱片诗人：旋转墨迹轨道 + 羽毛笔弧线 + 诗句落点
  'vinyl-poet': (ctx, A) => {
    ctx.globalCompositeOperation = 'screen';
    const cx = A.w * 0.74, cy = A.h * 0.5, R = Math.min(A.w, A.h) * (0.25 + A.bass * 0.02);
    for (let i = 0; i < 3; i += 1) {
      const rr = R * (0.72 + i * 0.26);
      ctx.beginPath(); ctx.arc(cx, cy, rr, A.t * (0.22 + i * 0.09), A.t * (0.22 + i * 0.09) + 1.2 + A.melody * 0.8);
      ctx.strokeStyle = foliaRgba(i % 2 ? '#c4b5fd' : '#ede9fe', 0.16 + A.bands[i * 4] * 0.26 + A.pulse * 0.12); ctx.lineWidth = 1.6 + A.pulse * 1.6; ctx.stroke();
    }
    for (let i = 0; i < 10; i += 1) {
      const ang = i * 0.63 + A.t * 0.5;
      const rr = R * (0.36 + (i % 4) * 0.2) + A.high * 8;
      const x = cx + Math.cos(ang) * rr, y = cy + Math.sin(ang) * rr * 0.72;
      const s = 4 + A.bands[i % 16] * 10 + A.wordHit * 8;
      ctx.beginPath(); ctx.ellipse(x, y, s * 1.5, s * 0.6, ang * 0.5, 0, Math.PI * 2);
      ctx.fillStyle = foliaRgba('#c4b5fd', 0.20 + A.mid * 0.25); ctx.fill();
    }
    ctx.save(); ctx.translate(A.w * 0.18, A.h * 0.34);
    ctx.rotate(-0.5 + Math.sin(A.t * 0.7) * 0.22 + A.melody * 0.16);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(A.w * 0.16, -A.h * 0.16, A.w * 0.24, A.h * 0.04);
    ctx.strokeStyle = foliaRgba('#ede9fe', 0.24 + A.melody * 0.25 + A.lineHit * 0.2); ctx.lineWidth = 2 + A.high * 2; ctx.stroke();
    ctx.restore();
  },
  // 30 回响灯塔：旋转扫海光束 + 歌词重音回声环
  'echo-beacon': (ctx, A) => {
    ctx.globalCompositeOperation = 'screen';
    const lx = A.w * 0.84, ly = A.h * 0.26;
    for (let k = 0; k < 2; k += 1) {
      const ang = Math.PI * 0.78 + Math.sin(A.t * (0.42 + A.melody * 0.25) + k * Math.PI) * 0.55;
      const len = A.w * 0.8;
      const g = ctx.createLinearGradient(lx, ly, lx + Math.cos(ang) * len, ly + Math.sin(ang) * len);
      g.addColorStop(0, foliaRgba('#fde68a', 0.20 + A.melody * 0.16 + A.pulse * 0.10)); g.addColorStop(1, 'rgba(253,230,138,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(lx, ly);
      ctx.lineTo(lx + Math.cos(ang - 0.12) * len, ly + Math.sin(ang - 0.12) * len);
      ctx.lineTo(lx + Math.cos(ang + 0.12) * len, ly + Math.sin(ang + 0.12) * len); ctx.closePath(); ctx.fill();
    }
    for (let i = 0; i < 4; i += 1) {
      const rr = Math.min(A.w, A.h) * (0.12 + i * 0.11 + (1 - A.pulse) * 0.12);
      ctx.beginPath(); ctx.arc(lx, ly, rr, Math.PI * 0.55, Math.PI * 1.45);
      ctx.strokeStyle = foliaRgba('#fde68a', (0.18 + A.lineHit * 0.20 + A.melody * 0.12) * (1 - i * 0.2)); ctx.lineWidth = 1.4; ctx.stroke();
    }
    ctx.fillStyle = foliaRgba('#fbbf24', 0.55 + A.pulse * 0.35);
    ctx.beginPath(); ctx.arc(lx, ly, 7 + A.pulse * 5, 0, Math.PI * 2); ctx.fill();
  },
  // 31 涟漪歌词：矩阵水波从中心扩散 + 波心脉冲
  'ripple-lines': (ctx, A) => {
    ctx.globalCompositeOperation = 'screen';
    const cx = A.w * 0.5, cy = A.h * 0.5, cols = 12, rows = 5;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const x = A.w * (c + 0.5) / cols, y = A.h * (r + 0.5) / rows;
        const d = Math.hypot((x - cx) / A.w, (y - cy) / A.h);
        const wave = 0.5 + 0.5 * Math.sin(d * 16 - A.t * (1.8 + A.melody * 1.6));
        const v = wave * (0.35 + A.bands[(r * cols + c) % 16] * 0.75) + A.pulse * 0.25 * (1 - d);
        const rad = Math.max(1.2, Math.min(A.w, A.h) * (0.010 + v * 0.020));
        ctx.beginPath(); ctx.arc(x, y + Math.sin(d * 12 - A.t) * 3, rad, 0, Math.PI * 2);
        ctx.fillStyle = foliaRgba((r + c) % 3 === 0 ? '#e0f2fe' : '#38bdf8', 0.12 + v * 0.42); ctx.fill();
      }
    }
    for (let k = 0; k < 3; k += 1) {
      const rr = Math.min(A.w, A.h) * (0.10 + k * 0.07 + (1 - A.pulse) * 0.10);
      ctx.beginPath(); ctx.ellipse(cx, cy, rr * 1.7, rr, 0, 0, Math.PI * 2);
      ctx.strokeStyle = foliaRgba('#bae6fd', 0.10 + A.pulse * 0.22); ctx.lineWidth = 1.2; ctx.stroke();
    }
  },
  // 32 折纸千鹤：三角纸鹤扇翅飞过 + 屏风折影
  'origami-crane': (ctx, A) => {
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 6; i += 1) {
      const x = ((i * 137 + A.t * (26 + (i % 3) * 12)) % (A.w + 180)) - 90;
      const y = A.h * (0.24 + (i % 3) * 0.2) + Math.sin(A.t * 0.9 + i * 1.8) * 20;
      const s = Math.min(A.w, A.h) * (0.06 + (i % 2) * 0.02);
      const flap = Math.sin(A.t * (1.3 + A.melody * 1.1) + i * 1.4) * 0.35 + A.high * 0.25;
      ctx.save(); ctx.translate(x, y); ctx.rotate(-0.12 + Math.sin(A.t * 0.6 + i) * 0.08);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-s * 1.2, -s * (0.45 + flap)); ctx.lineTo(-s * 0.15, s * 0.12); ctx.closePath();
      ctx.fillStyle = foliaRgba(i % 2 ? '#fb923c' : '#ffedd5', 0.22 + A.bands[i * 2] * 0.35); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(s * 1.2, -s * (0.45 + flap)); ctx.lineTo(s * 0.15, s * 0.12); ctx.closePath();
      ctx.fillStyle = foliaRgba(i % 2 ? '#ffedd5' : '#fb923c', 0.22 + A.bands[i * 2] * 0.35); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-s * 0.2, s * 0.05); ctx.lineTo(s * 0.2, s * 0.05); ctx.lineTo(s * 0.7, s * 0.48); ctx.lineTo(0, s * 0.3); ctx.lineTo(-s * 0.5, s * 0.46); ctx.closePath();
      ctx.fillStyle = foliaRgba('#f97316', 0.16 + A.mid * 0.22); ctx.fill();
      ctx.restore();
    }
    ctx.strokeStyle = foliaRgba('#ffedd5', 0.06 + A.melody * 0.06); ctx.lineWidth = 1;
    for (let i = 1; i < 5; i += 1) { ctx.beginPath(); ctx.moveTo(A.w * i / 5, 0); ctx.lineTo(A.w * i / 5 + 20, A.h); ctx.stroke(); }
  },
  // 33 电路开花：脉络从底部生长 + 节点花朵脉冲
  'circuit-bloom': (ctx, A) => {
    ctx.globalCompositeOperation = 'screen';
    const trunks = 5;
    for (let i = 0; i < trunks; i += 1) {
      const bx = A.w * (0.12 + i * 0.19);
      const grow = (A.t * (0.35 + A.melody * 0.35) + i * 0.7) % 3;
      const hgt = A.h * Math.min(1, 0.28 + grow * 0.22);
      const band = A.bands[(i * 3 + 1) % 16];
      ctx.strokeStyle = foliaRgba(i % 2 ? '#34d399' : '#a7f3d0', 0.22 + band * 0.34); ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(bx, A.h); ctx.lineTo(bx, A.h - hgt * 0.55);
      ctx.lineTo(bx + A.w * 0.06, A.h - hgt * 0.7); ctx.lineTo(bx + A.w * 0.06, A.h - hgt); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx, A.h - hgt * 0.42); ctx.lineTo(bx - A.w * 0.055, A.h - hgt * 0.56); ctx.lineTo(bx - A.w * 0.055, A.h - hgt * 0.72); ctx.stroke();
      const fx = bx + A.w * 0.06, fy = A.h - hgt;
      const fr = Math.min(A.w, A.h) * (0.036 + band * 0.03 + A.pulse * 0.015);
      for (let k = 0; k < 5; k += 1) {
        const ang = k * Math.PI * 0.4 + A.t * 0.6 + i;
        ctx.beginPath(); ctx.ellipse(fx + Math.cos(ang) * fr * 0.7, fy + Math.sin(ang) * fr * 0.7, fr * 0.55, fr * 0.28, ang, 0, Math.PI * 2);
        ctx.fillStyle = foliaRgba(k % 2 ? '#34d399' : '#a7f3d0', 0.16 + band * 0.30); ctx.fill();
      }
      ctx.beginPath(); ctx.arc(fx, fy, fr * 0.3, 0, Math.PI * 2); ctx.fillStyle = foliaRgba('#ecfdf5', 0.46 + A.pulse * 0.3); ctx.fill();
    }
  },
  // 34 气泡实验室：折射气泡上升 + 鼓点破裂光环
  'bubble-lab': (ctx, A) => {
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 16; i += 1) {
      const speed = 22 + (i % 5) * 11 + A.mid * 26;
      const x = A.w * (0.06 + (i * 37) % 88 / 100) + Math.sin(A.t * 0.8 + i) * 18;
      const y = A.h + 40 - ((A.t * speed + i * 73) % (A.h + 90));
      const r = Math.min(A.w, A.h) * (0.022 + (i % 4) * 0.010) * (1 + A.bass * 0.30 + A.bands[i % 16] * 0.35);
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.strokeStyle = foliaRgba(i % 3 ? '#22d3ee' : '#cffafe', 0.20 + A.high * 0.32); ctx.lineWidth = 1.4; ctx.stroke();
      ctx.beginPath(); ctx.arc(x - r * 0.32, y - r * 0.34, r * 0.22, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,' + (0.28 + A.high * 0.32) + ')'; ctx.fill();
    }
    for (let k = 0; k < 2; k += 1) {
      if (A.pulse > 0.06) {
        const pr = Math.min(A.w, A.h) * (0.16 + k * 0.08 + (1 - A.pulse) * 0.30);
        ctx.beginPath(); ctx.arc(A.w * 0.5, A.h * 0.48, pr, 0, Math.PI * 2);
        ctx.strokeStyle = foliaRgba('#cffafe', A.pulse * (0.26 - k * 0.08)); ctx.lineWidth = 1.4; ctx.stroke();
      }
    }
  },
  // 35 花窗拼贴：彩色玻璃碎片按频段点亮 + 顶部圣光
  'stained-glass': (ctx, A) => {
    ctx.globalCompositeOperation = 'screen';
    const cols = 8, rows = 4, cw = A.w / cols, ch = A.h / rows;
    const palette = ['#fde68a', '#f59e0b', '#dc2626', '#1e3a8a', '#7c3aed'];
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const idx = (r * cols + c) % 16;
        const v = A.bands[idx];
        const x = c * cw, y = r * ch;
        const cut = ((r + c) % 2 ? 0.5 : 0.12) * cw;
        ctx.beginPath(); ctx.moveTo(x, y + ch * 0.08); ctx.lineTo(x + cut, y); ctx.lineTo(x + cw, y + ch * 0.18); ctx.lineTo(x + cw, y + ch * 0.88); ctx.lineTo(x + cw * 0.4, y + ch); ctx.lineTo(x, y + ch * 0.8); ctx.closePath();
        ctx.fillStyle = foliaRgba(palette[(r * 2 + c) % palette.length], 0.06 + v * 0.30 + A.pulse * 0.05);
        ctx.fill(); ctx.strokeStyle = foliaRgba('#fde68a', 0.08 + v * 0.14); ctx.lineWidth = 1; ctx.stroke();
      }
    }
    const sx = A.w * 0.5 + Math.sin(A.t * 0.3) * A.w * 0.16;
    const g = ctx.createLinearGradient(sx, 0, A.w * 0.5, A.h);
    g.addColorStop(0, foliaRgba('#fef3c7', 0.18 + A.chorus * 0.16 + A.melody * 0.10)); g.addColorStop(1, 'rgba(253,230,138,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(sx - 30, 0); ctx.lineTo(sx + 30, 0); ctx.lineTo(A.w * 0.68, A.h); ctx.lineTo(A.w * 0.32, A.h); ctx.closePath(); ctx.fill();
  },
  // 36 黄铜留声机：旋转黄铜喇叭 + 金粉声波扩散
  'gramophone-brass': (ctx, A) => {
    ctx.globalCompositeOperation = 'screen';
    const hx = A.w * 0.78, hy = A.h * 0.4;
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(Math.sin(A.t * 0.55) * 0.14 + (A.melody - 0.5) * 0.12);
    ctx.beginPath(); ctx.moveTo(-A.w * 0.10, A.h * 0.18); ctx.quadraticCurveTo(-A.w * 0.12, -A.h * 0.12, A.w * 0.16, -A.h * 0.20);
    ctx.quadraticCurveTo(A.w * 0.02, -A.h * 0.04, A.w * 0.08, A.h * 0.06); ctx.closePath();
    ctx.fillStyle = foliaRgba('#d4a24e', 0.13 + A.mid * 0.18 + A.pulse * 0.08); ctx.fill();
    ctx.strokeStyle = foliaRgba('#fef3c7', 0.32 + A.high * 0.24); ctx.lineWidth = 1.8; ctx.stroke();
    ctx.restore();
    for (let k = 0; k < 4; k += 1) {
      const r = Math.min(A.w, A.h) * (0.10 + k * 0.07 + ((A.t * 0.35) % 0.2));
      ctx.beginPath(); ctx.arc(hx - A.w * 0.08, hy, r, Math.PI * 0.72, Math.PI * 1.28);
      ctx.strokeStyle = foliaRgba('#d4a24e', (0.20 + A.melody * 0.20) * (1 - k * 0.18)); ctx.lineWidth = 1.5; ctx.stroke();
    }
    for (let i = 0; i < 22; i += 1) {
      const x = hx - ((A.t * (30 + (i % 4) * 14) + i * 37) % (A.w * 0.8));
      const y = hy + Math.sin(A.t + i * 1.9) * A.h * 0.14;
      ctx.fillStyle = foliaRgba('#fef3c7', 0.16 + A.high * 0.30); ctx.fillRect(x, y, 2.2, 2.2);
    }
  },
  // 37 显像管记忆：CRT 扫描线 + 彩条测试卡 + 节拍故障错位
  'crt-memories': (ctx, A) => {
    ctx.globalCompositeOperation = 'screen';
    const bars = ['#f87171', '#4ade80', '#38bdf8', '#fbbf24', '#c084fc', '#f472b6'];
    for (let i = 0; i < 6; i += 1) {
      const v = A.bands[i * 2];
      ctx.fillStyle = foliaRgba(bars[i], 0.07 + v * 0.18 + A.high * 0.05);
      ctx.fillRect(A.w * (0.6 + i * 0.045), A.h * 0.12, A.w * 0.035, A.h * (0.18 + v * 0.12));
    }
    const scanOff = (A.t * 70) % 8;
    ctx.fillStyle = 'rgba(0,0,0,.18)';
    for (let y = -8 + scanOff; y < A.h; y += 8) ctx.fillRect(0, y, A.w, 2);
    const gl = (A.t * 160) % A.h;
    const shift = A.pulse > 0.45 ? (Math.random() - 0.5) * A.w * 0.04 : 0;
    ctx.fillStyle = foliaRgba('#4ade80', 0.06 + A.pulse * 0.16);
    ctx.fillRect(-10 + shift, gl, A.w + 20, 3 + A.pulse * 12);
    ctx.fillStyle = foliaRgba('#f87171', 0.05 + A.high * 0.10);
    ctx.fillRect(10 - shift, gl - 10, A.w + 20, 2);
    for (let i = 0; i < 3; i += 1) {
      const bx = A.w * (0.08 + i * 0.12), by = A.h * (0.72 + Math.sin(A.t * 0.6 + i) * 0.02);
      ctx.strokeStyle = foliaRgba('#4ade80', 0.16 + A.mid * 0.16); ctx.lineWidth = 1.2; ctx.strokeRect(bx, by, A.w * 0.07, A.h * 0.08);
    }
  },
  // 38 胶片首映：跑马灯泡边框 + 旋转胶片盘
  'film-premiere': (ctx, A) => {
    ctx.globalCompositeOperation = 'screen';
    const step = A.w * 0.055;
    const phase = A.t * 5.5;
    for (let i = 0; i < 20; i += 1) {
      const x = i * step + step * 0.5;
      const on = (i + Math.floor(phase)) % 3 === 0 || (i + Math.floor(phase)) % 3 === 1 && A.pulse > 0.3;
      ctx.beginPath(); ctx.arc(x, A.h * 0.12, 4 + (on ? A.pulse * 3 : 0), 0, Math.PI * 2);
      ctx.fillStyle = foliaRgba(on ? '#fecdd3' : '#fbbf24', on ? 0.52 + A.pulse * 0.3 : 0.14); ctx.fill();
    }
    const rx = A.w * 0.78, ry = A.h * 0.44, rr = Math.min(A.w, A.h) * 0.14;
    ctx.save(); ctx.translate(rx, ry); ctx.rotate(A.t * (0.6 + A.mid * 0.5) + A.pulse * 0.25);
    for (let k = 0; k < 5; k += 1) {
      const ang = k * Math.PI * 0.4;
      ctx.beginPath(); ctx.arc(Math.cos(ang) * rr * 0.6, Math.sin(ang) * rr * 0.6, rr * 0.24, 0, Math.PI * 2);
      ctx.fillStyle = foliaRgba('#f43f5e', 0.10 + A.bands[k * 2] * 0.20); ctx.fill();
      ctx.strokeStyle = foliaRgba('#fecdd3', 0.22); ctx.lineWidth = 1; ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(0, 0, rr * 0.26, 0, Math.PI * 2); ctx.fillStyle = foliaRgba('#fbbf24', 0.44); ctx.fill();
    ctx.restore();
    const beam = ctx.createLinearGradient(rx, ry, A.w * 0.2, A.h * 0.6);
    beam.addColorStop(0, foliaRgba('#fecdd3', 0.14 + A.high * 0.12)); beam.addColorStop(1, 'rgba(254,205,211,0)');
    ctx.fillStyle = beam; ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(A.w * 0.05, A.h * 0.42); ctx.lineTo(A.w * 0.05, A.h * 0.78); ctx.closePath(); ctx.fill();
  },
  // 39 口袋收音机：调频指针滑动 + 声波刻度弧
  'pocket-radio': (ctx, A) => {
    ctx.globalCompositeOperation = 'screen';
    const dx = A.w * 0.2, dy = A.h * 0.72, dw = A.w * 0.46, dh = A.h * 0.16;
    ctx.strokeStyle = foliaRgba('#fb923c', 0.26 + A.mid * 0.18); ctx.lineWidth = 2;
    ctx.strokeRect(dx, dy, dw, dh);
    for (let i = 0; i <= 12; i += 1) {
      const tx = dx + dw * i / 12;
      ctx.beginPath(); ctx.moveTo(tx, dy + dh); ctx.lineTo(tx, dy + dh + (i % 3 === 0 ? 10 : 5));
      ctx.strokeStyle = foliaRgba('#fed7aa', 0.16 + A.bands[i % 16] * 0.22); ctx.lineWidth = 1; ctx.stroke();
    }
    const needle = dx + dw * (0.5 + 0.45 * Math.sin(A.t * (0.5 + A.melody * 0.4)));
    ctx.fillStyle = foliaRgba('#fb923c', 0.65 + A.pulse * 0.3); ctx.fillRect(needle - 1.5, dy - 4, 3, dh + 8);
    const ax = dx + dw * 0.86, ay = dy;
    ctx.strokeStyle = foliaRgba('#fed7aa', 0.32); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + 34, ay - A.h * 0.24); ctx.stroke();
    for (let k = 0; k < 4; k += 1) {
      const r = A.w * (0.04 + k * 0.035) + A.pulse * A.w * 0.02;
      ctx.beginPath(); ctx.arc(ax + 34, ay - A.h * 0.24, r, -Math.PI * 0.7, -Math.PI * 0.1);
      ctx.strokeStyle = foliaRgba('#fb923c', (0.18 + A.melody * 0.18) * (1 - k * 0.2)); ctx.lineWidth = 1.4; ctx.stroke();
    }
  },
  // 40 露天放映：放映机光束 + 移动胶片条 + 月光云层
  'moon-projection': (ctx, A) => {
    ctx.globalCompositeOperation = 'screen';
    const px = A.w * 0.74, py = A.h * 0.72;
    const g = ctx.createLinearGradient(px, py, A.w * 0.25, A.h * 0.3);
    g.addColorStop(0, foliaRgba('#fde68a', 0.20 + A.melody * 0.14 + A.pulse * 0.08)); g.addColorStop(1, 'rgba(253,230,138,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(A.w * 0.02, A.h * 0.14); ctx.lineTo(A.w * 0.02, A.h * 0.78); ctx.closePath(); ctx.fill();
    const strip = (A.t * 46) % 54;
    ctx.fillStyle = foliaRgba('#fef3c7', 0.10 + A.high * 0.10);
    ctx.fillRect(0, A.h * 0.86, A.w, A.h * 0.10);
    for (let i = 0; i < 14; i += 1) {
      const x = i * 54 - strip;
      ctx.fillStyle = 'rgba(255,255,255,' + (0.24 + A.bands[i % 16] * 0.2) + ')';
      ctx.fillRect(x + 8, A.h * 0.88, 30, 6); ctx.fillRect(x + 8, A.h * 0.92, 30, 18);
    }
    const mx = A.w * 0.26, my = A.h * 0.24, mr = Math.min(A.w, A.h) * 0.09;
    ctx.beginPath(); ctx.arc(mx, my, mr * (1 + A.bass * 0.12), 0, Math.PI * 2);
    ctx.fillStyle = foliaRgba('#fef3c7', 0.22 + A.melody * 0.16); ctx.fill();
    for (let c = 0; c < 3; c += 1) {
      const cx = ((c * 190 + A.t * (10 + c * 6)) % (A.w + 200)) - 100, cy = A.h * (0.18 + c * 0.09);
      const cg = ctx.createLinearGradient(cx - 80, cy, cx + 80, cy);
      cg.addColorStop(0, 'rgba(255,255,255,0)'); cg.addColorStop(0.5, 'rgba(226,232,240,' + (0.06 + A.mid * 0.08) + ')'); cg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = cg; ctx.fillRect(cx - 90, cy, 180, A.h * 0.07);
    }
    if (A.pulse > 0.08) {
      ctx.strokeStyle = foliaRgba('#fde68a', A.pulse * 0.25); ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(px, py, 10 + (1 - A.pulse) * 36, 0, Math.PI * 2); ctx.stroke();
    }
  },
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
    let beatRoot = null;
    let cachedPlayerStore = null;
    let fxCanvasState = null;
    let fxResizeObserver = null;
    let fxMusicPhase = 0;
    // v3.7.3 120Hz 高刷引擎：按实际帧间隔估算刷新率与帧预算，动态调整 Canvas 内部渲染倍率（CSS 尺寸不变）
    let fxRenderScale = 1;
    let fxDisplayHz = 60;
    let fxHasDisplayHz = false;
    let fxFrameMsAvg = 16.7;
    let fxScaleCheckFrames = 0;
    let fxGoodFrames = 0;
    const fxBandsTarget = new Array(16).fill(0);
    const fxFrame = { spectrum: null, hasSpectrum: false, energyRaw: 0, dt: 0.016, realSignal: false, pulse: 0, energyVar: 0, bass: 0, mid: 0, high: 0, now: 0, phase: 0, flux: 0, skinId: '', bandsTarget: null, melody: 0, pitch: 0.5, flow: 0, wordHit: 0, lineHit: 0, chorus: 0, source: 'spectrum', q: 1, hz: 60 };
    // v3.7.2 多源律动引擎：优先宿主频谱 → 其次 DOM 媒体 captureStream 实时频谱 → 再用歌词逐字/逐行、副歌高潮区间与播放进度构造可见的旋律包络。
    let mediaAnalyser = null;
    let mediaTapScanAt = 0;
    const fxBands = new Array(16).fill(0);
    // v3.7.6 歌曲主题色 + 流畅度优化：缓存封面取色结果，复用音频状态 / 频谱 / 歌词特征 / 场景音频对象
    const songPaletteCache = Object.create(null);
    let songPalette = null;
    let songPaletteVersion = 0;
    let songPaletteTryingUrl = '';
    let songPaletteTryAt = 0;
    let songPaletteScanAt = 0;
    let songVarsRoot = null;
    let songVarsVersion = -1;
    let songCoverFallbackUrl = '';
    let songSceneCache = null;
    const mediaSpectrumBuf = new Array(16).fill(0);
    let hostSpectrumBuf = new Array(16);
    const lyricFeaturesBuf = { hasLyrics: false, lineHit: 0, wordHit: 0, progress: 0, density: 0 };
    const climaxRangeBuf = { startMs: 0, endMs: 0 };
    const audioStateBuf = { playing: false, energy: 0, spectrum: null, timeMs: 0, durationMs: 0, climaxRange: null, lyric: lyricFeaturesBuf };
    const fxAudio = {
      w: 0, h: 0, t: 0, pulse: 0, energy: 0, bass: 0, mid: 0, high: 0,
      bands: fxBands, lowBand: 0, midBand: 0, highBand: 0,
      a: '#34d399', c: ['#ffffff', '#94a3b8', '#334155', '#0f172a'], bg: ['#0b0d12', '#030407'],
      real: false, melody: 0, pitch: 0.5, flow: 0, wordHit: 0, lineHit: 0, chorus: 0,
      source: 'spectrum', q: 1, hz: 60, song: null,
    };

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
      if (fxResizeObserver) {
        try { fxResizeObserver.disconnect(); } catch {}
        fxResizeObserver = null;
      }
      fxCanvasState = null;
      fxMusicPhase = 0;
      fxBands.fill(0);
    }

    function ensureFxLayer(root, skinId) {
      try {
        if (typeof document === 'undefined' || !document || typeof document.createElement !== 'function') return null;
        if (!root || !skinId || isPlainStage(getSkin(skinId))) return null;
        let back = root.querySelector ? root.querySelector('.fs-back') : null;
        let front = root.querySelector ? root.querySelector('.fs-front') : null;
        const liveCanvas = front && typeof front.querySelector === 'function' ? front.querySelector('.fx-canvas') : null;
        const layerIntact = Boolean(
          back && front && liveCanvas
          && back.getAttribute && back.getAttribute('data-fx-skin') === skinId
          && front.getAttribute && front.getAttribute('data-fx-skin') === skinId
          && (typeof root.contains !== 'function' || (root.contains(back) && root.contains(front)))
        );
        if (layerIntact) return back;
        removeFxLayer(root);
        back = null;
        front = null;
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
        const canvas = typeof front.querySelector === 'function' ? front.querySelector('.fx-canvas') : null;
        if (canvas && typeof canvas.addEventListener === 'function') {
          try {
            canvas.addEventListener('contextlost', (ev) => {
              try { if (ev && typeof ev.preventDefault === 'function') ev.preventDefault(); } catch {}
              fxCanvasState = null;
            });
            canvas.addEventListener('contextrestored', () => { fxCanvasState = null; });
          } catch {}
          if (typeof ResizeObserver === 'function') {
            try {
              if (!fxResizeObserver) {
                fxResizeObserver = new ResizeObserver(() => { fxCanvasState = null; });
              } else {
                fxResizeObserver.disconnect();
              }
              fxResizeObserver.observe(canvas);
            } catch {}
          }
        }
        fxCanvasState = null;
        fxMusicPhase = 0;
        fxBands.fill(0);
        return back;
      } catch {
        return null;
      }
    }

    function drawFoliaFx(root, frame) {
      const spect = frame.spectrum;
      const fallbackBands = frame.bandsTarget;
      for (let i = 0; i < 16; i += 1) {
        let target = 0;
        if (frame.hasSpectrum && spect && spect.length) {
          const raw = spect[Math.min(i, spect.length - 1)];
          target = Math.max(0, Math.min(1, ((Number(raw) || 0) - 0.08) / 0.86));
        } else if (fallbackBands && fallbackBands.length >= 16) {
          target = Math.max(0, Math.min(1, Number(fallbackBands[i]) || 0));
        } else {
          target = Math.max(0, Math.min(1, frame.energyRaw * (0.62 - i * 0.03)));
        }
        const cur = fxBands[i];
        const k = target > cur ? 18 : 6;
        fxBands[i] = cur + (target - cur) * (1 - Math.exp(-frame.dt * k));
      }
      // 120Hz 下避免每帧 querySelector：优先复用已绑定并仍存活的 Canvas 引用
      let canvas = fxCanvasState && fxCanvasState.canvas && fxCanvasState.ownerRoot === root ? fxCanvasState.canvas : null;
      if (canvas && canvas.isConnected === false) canvas = null;
      if (!canvas && root && typeof root.querySelector === 'function') canvas = root.querySelector('.fx-canvas');
      if (!canvas || typeof canvas.getContext !== 'function') return;
      try {
        let st = fxCanvasState;
        const targetScale = Math.max(0.5, Math.min(1, fxRenderScale));
        if (!st || st.canvas !== canvas) {
          const winW = (typeof window !== 'undefined' && window && window.innerWidth) || 960;
          const winH = (typeof window !== 'undefined' && window && window.innerHeight) || 540;
          const cw = Math.max(240, Math.round(canvas.clientWidth || winW));
          const ch = Math.max(140, Math.round(canvas.clientHeight || winH));
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          let baseDpr = Math.min(2, (typeof window !== 'undefined' && window && window.devicePixelRatio) || 1);
          // 限制超高清全屏 Canvas 的像素总量，避免移动端逐帧重绘时掉帧或上下文丢失
          const maxPixels = 1800000;
          if (cw * ch * baseDpr * baseDpr > maxPixels) {
            baseDpr = Math.max(0.75, Math.sqrt(maxPixels / Math.max(1, cw * ch)));
          }
          st = { canvas, ctx, ownerRoot: root, w: cw, h: ch, baseDpr, dpr: baseDpr * targetScale, scale: targetScale };
          canvas.width = Math.max(1, Math.round(cw * st.dpr));
          canvas.height = Math.max(1, Math.round(ch * st.dpr));
          fxCanvasState = st;
        } else if (Math.abs((st.scale || 1) - targetScale) > 0.001) {
          st.scale = targetScale;
          st.dpr = st.baseDpr * targetScale;
          canvas.width = Math.max(1, Math.round(st.w * st.dpr));
          canvas.height = Math.max(1, Math.round(st.h * st.dpr));
        }
        const ctx = st.ctx;
        if (!ctx) return;
        const getAttr = root && typeof root.getAttribute === 'function' ? root.getAttribute('data-folia-skin') : '';
        const skinId = getAttr || frame.skinId || prefs.selectedSkin;
        const scene = FOLIA_SCENES[skinId];
        const cw = st.w;
        const ch = st.h;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        if (!scene) return;
        const meta = skinMeta(skinId);
        ctx.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.shadowBlur = 0;
        ctx.shadowColor = 'transparent';
        ctx.lineCap = 'butt';
        ctx.lineJoin = 'miter';
        try { ctx.setLineDash([]); } catch {}
        let low = 0, midB = 0, highB = 0;
        for (let i = 0; i < 4; i += 1) low += fxBands[i];
        for (let i = 4; i < 11; i += 1) midB += fxBands[i];
        for (let i = 11; i < 16; i += 1) highB += fxBands[i];
        // 复用同一个场景音频对象，避免 120Hz 下每帧创建几十个字段的新对象触发 GC
        const audio = fxAudio;
        audio.w = cw; audio.h = ch;
        audio.t = Number(frame.phase) || 0;
        audio.pulse = Math.max(0, Math.min(1, Number(frame.pulse) || 0));
        audio.energy = Math.max(0, Math.min(1, Number(frame.energyVar) || 0));
        audio.bass = Math.max(0, Math.min(1, Number(frame.bass) || 0));
        audio.mid = Math.max(0, Math.min(1, Number(frame.mid) || 0));
        audio.high = Math.max(0, Math.min(1, Number(frame.high) || 0));
        audio.lowBand = low / 4; audio.midBand = midB / 7; audio.highBand = highB / 5;
        const sc = getSongCanvasColors(skinId);
        audio.a = sc ? sc.accent : (meta.accent || '#34d399');
        audio.c = sc ? sc.covers : (meta.covers || ['#ffffff', '#94a3b8', '#334155', '#0f172a']);
        audio.bg = meta.bg || ['#0b0d12', '#030407'];
        audio.song = sc ? sc.song : null;
        audio.real = Boolean(frame.realSignal);
        audio.melody = Math.max(0, Math.min(1, Number(frame.melody) || 0));
        audio.pitch = Math.max(0, Math.min(1, Number(frame.pitch) || 0.5));
        audio.flow = Math.max(0, Math.min(1, Number(frame.flow) || 0));
        audio.wordHit = Math.max(0, Math.min(1, Number(frame.wordHit) || 0));
        audio.lineHit = Math.max(0, Math.min(1, Number(frame.lineHit) || 0));
        audio.chorus = Math.max(0, Math.min(1, Number(frame.chorus) || 0));
        audio.source = frame.source || 'spectrum';
        audio.q = st.scale || 1;
        audio.hz = frame.hz || 60;
        ctx.save();
        try {
          scene(ctx, audio);
        } finally {
          try { ctx.restore(); } catch {}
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

    // ===================== v3.7.6 当前歌曲主题色：封面取色 → 舞台背景 / Canvas 场景 =====================
    function normalizeCoverUrl(raw) {
      const str = String(raw || '').trim();
      if (!str || str === 'cover' || str === 'none' || str === 'null' || str === 'undefined') return '';
      if (/^(https?:|data:image\/|blob:|\/\/|\/|\.\/)/i.test(str)) return str;
      return '';
    }

    function pickCoverFromObject(obj, depth) {
      try {
        if (!obj) return '';
        if (typeof obj === 'string') return normalizeCoverUrl(obj);
        if (depth > 2) return '';
        const val = unwrapRef(obj);
        if (!val || typeof val !== 'object') return '';
        const directKeys = ['coverUrl', 'cover_url', 'cover', 'picUrl', 'pic_url', 'pic', 'artworkUrl', 'artwork_url', 'artwork', 'albumCover', 'album_cover', 'imgUrl', 'img_url', 'imageUrl', 'image_url', 'poster', 'thumbnail'];
        for (let i = 0; i < directKeys.length; i += 1) {
          const raw = unwrapRef(val[directKeys[i]]);
          if (typeof raw === 'string') {
            const url = normalizeCoverUrl(raw);
            if (url) return url;
          } else if (raw && typeof raw === 'object') {
            const nestedUrl = normalizeCoverUrl(raw.url || raw.src || raw.href || raw.currentSrc);
            if (nestedUrl) return nestedUrl;
          }
        }
        const nestedKeys = ['currentSong', 'currentTrack', 'song', 'track', 'album', 'al', 'meta', 'info'];
        for (let i = 0; i < nestedKeys.length; i += 1) {
          const url = pickCoverFromObject(val[nestedKeys[i]], depth + 1);
          if (url) return url;
        }
      } catch {}
      return '';
    }

    function resolveSongCoverUrl(root) {
      let url = '';
      try {
        const store = getHostPlayerStore();
        if (store) {
          url = pickCoverFromObject(unwrapRef(store.currentSong), 0)
            || pickCoverFromObject(unwrapRef(store.currentTrack), 0)
            || pickCoverFromObject(unwrapRef(store.song), 0)
            || pickCoverFromObject(unwrapRef(store.current), 0);
        }
      } catch {}
      if (!url && ctx.player && typeof ctx.player.getCurrentTrack === 'function') {
        try { url = pickCoverFromObject(ctx.player.getCurrentTrack(), 0); } catch {}
      }
      if (!url && root && typeof root.querySelector === 'function') {
        try {
          const img = root.querySelector('.ls-cover-card img')
            || root.querySelector('.ls-art-stage img')
            || root.querySelector('.ls-right-col img')
            || root.querySelector('img');
          if (img) url = normalizeCoverUrl(img.currentSrc || img.src || (typeof img.getAttribute === 'function' ? img.getAttribute('src') : ''));
        } catch {}
      }
      if (!url && root && typeof root.querySelector === 'function') {
        try {
          const nodes = [root.querySelector('.ls-cover-card'), root.querySelector('.ls-art-stage')];
          for (let i = 0; i < nodes.length && !url; i += 1) {
            const node = nodes[i];
            const bg = node && (node.style && node.style.backgroundImage ? node.style.backgroundImage : '');
            const m = bg && String(bg).match(/url\(["']?([^"')]+)["']?\)/i);
            if (m && m[1]) url = normalizeCoverUrl(m[1]);
          }
        } catch {}
      }
      return url;
    }

    function paletteFromImageElement(img) {
      try {
        if (typeof document === 'undefined' || !document || typeof document.createElement !== 'function') return null;
        const nw = Number(img.naturalWidth || img.width) || 0;
        const nh = Number(img.naturalHeight || img.height) || 0;
        if (!nw || !nh) return null;
        const size = 28;
        const canvas = document.createElement('canvas');
        if (!canvas || typeof canvas.getContext !== 'function') return null;
        canvas.width = size;
        canvas.height = size;
        const c2d = canvas.getContext('2d', { willReadFrequently: true });
        if (!c2d || typeof c2d.drawImage !== 'function' || typeof c2d.getImageData !== 'function') return null;
        const side = Math.min(nw, nh);
        const sx = (nw - side) / 2;
        const sy = (nh - side) / 2;
        c2d.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        const data = c2d.getImageData(0, 0, size, size).data;
        const buckets = new Map();
        let colorPixels = 0;
        let satSum = 0;
        for (let i = 0; i < data.length; i += 4) {
          const alpha = data[i + 3];
          if (alpha < 150) continue;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
          const sat = max > 0 ? (max - min) / max : 0;
          if (lum < 0.05 || lum > 0.97) continue;
          const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
          let bk = buckets.get(key);
          if (!bk) { bk = { n: 0, r: 0, g: 0, b: 0, sat: 0, lum: 0 }; buckets.set(key, bk); }
          bk.n += 1;
          bk.r += r;
          bk.g += g;
          bk.b += b;
          bk.sat += sat;
          bk.lum += lum;
          colorPixels += 1;
          satSum += sat;
        }
        if (colorPixels < 16) return null;
        if (satSum / colorPixels < 0.075) return null;
        const ranked = [];
        buckets.forEach((bk) => {
          const n = bk.n;
          const r = bk.r / n;
          const g = bk.g / n;
          const b = bk.b / n;
          const sat = bk.sat / n;
          const lum = bk.lum / n;
          const score = n * (0.35 + sat * 1.45) * (0.72 + Math.min(0.45, Math.abs(lum - 0.5) * 0.9));
          ranked.push({ n, r, g, b, sat, lum, score });
        });
        if (!ranked.length) return null;
        ranked.sort((a, b) => b.score - a.score);
        const picked = [];
        const dist = (p, q) => Math.sqrt((p.r - q.r) * (p.r - q.r) + (p.g - q.g) * (p.g - q.g) + (p.b - q.b) * (p.b - q.b));
        for (let i = 0; i < ranked.length && picked.length < 4; i += 1) {
          const cand = ranked[i];
          let far = true;
          for (let j = 0; j < picked.length; j += 1) {
            if (dist(cand, picked[j]) < 72) { far = false; break; }
          }
          if (far) picked.push(cand);
        }
        if (!picked.length) return null;
        const toHex = (c) => {
          const h = (n) => {
            const v = Math.max(0, Math.min(255, Math.round(n)));
            return (v < 16 ? '0' : '') + v.toString(16);
          };
          return '#' + h(c.r) + h(c.g) + h(c.b);
        };
        let accentCand = picked[0];
        const poolSize = Math.min(10, ranked.length);
        for (let i = 0; i < poolSize; i += 1) {
          const c = ranked[i];
          const weight = c.sat * (0.7 + Math.min(1, c.n / 60));
          const bestWeight = accentCand.sat * (0.7 + Math.min(1, accentCand.n / 60));
          if (weight > bestWeight) accentCand = c;
        }
        const primary = toHex(picked[0]);
        let accent = toHex(accentCand);
        let secondary = picked[1] ? toHex(picked[1]) : '';
        if (!secondary || secondary === primary) secondary = foliaMixHex(primary, accent !== primary ? accent : '#ffffff', 0.45);
        return {
          primary,
          accent,
          secondary,
          light: foliaMixHex(primary, '#ffffff', 0.52),
          dark: foliaMixHex(primary, '#05060a', 0.74),
        };
      } catch {
        return null;
      }
    }

    function loadSongPalette(url, cb) {
      try {
        if (!url || typeof Image !== 'function' || typeof document === 'undefined' || !document) { cb(null); return; }
        let done = false;
        const img = new Image();
        const finish = (palette) => {
          if (done) return;
          done = true;
          try { clearTimeout(timer); } catch {}
          cb(palette || null);
        };
        const timer = setTimeout(() => finish(null), 7000);
        img.onload = () => {
          try { finish(paletteFromImageElement(img)); } catch { finish(null); }
        };
        img.onerror = () => finish(null);
        if (!/^(data:|blob:|\/|\.\/)/i.test(url)) {
          try { img.crossOrigin = 'anonymous'; } catch {}
        }
        try { img.decoding = 'async'; } catch {}
        img.src = url;
      } catch {
        cb(null);
      }
    }

    function getSongCanvasColors(skinId) {
      if (!songPalette || !songPalette.primary) return null;
      const cached = songSceneCache;
      if (cached && cached.skinId === skinId && cached.version === songPalette.version) return cached;
      const meta = skinMeta(skinId);
      const accent = foliaMixHex(meta.accent || '#34d399', songPalette.accent || songPalette.primary, 0.58);
      const covers = [
        songPalette.light || foliaMixHex(songPalette.primary, '#ffffff', 0.5),
        songPalette.primary,
        songPalette.secondary || (meta.covers && meta.covers[2]) || '#334155',
        (meta.covers && meta.covers[3]) || '#0f172a',
      ];
      const song = {
        a: songPalette.accent || songPalette.primary,
        b: songPalette.primary,
        c: songPalette.secondary || songPalette.primary,
        dark: songPalette.dark || '#05060a',
      };
      songSceneCache = { skinId, version: songPalette.version, accent, covers, song };
      return songSceneCache;
    }

    function clearCoverFallback(root) {
      if (!root) return;
      try {
        if (root.style) root.style.removeProperty('--fs-song-cover');
        if (typeof root.removeAttribute === 'function') root.removeAttribute('data-folia-song-cover');
      } catch {}
      songCoverFallbackUrl = '';
    }

    function applyCoverFallback(root, url) {
      if (!root || !root.style || !url) return;
      try {
        const esc = String(url).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
        root.style.setProperty('--fs-song-cover', `url("${esc}")`);
        if (typeof root.setAttribute === 'function') root.setAttribute('data-folia-song-cover', '1');
        songCoverFallbackUrl = url;
      } catch {}
    }

    function applySongVars(root, palette) {
      if (!root || !root.style || !palette || !palette.primary) return;
      try {
        clearCoverFallback(root);
        root.style.setProperty('--fs-song-a', hexRgbTriplet(palette.accent || palette.primary));
        root.style.setProperty('--fs-song-b', hexRgbTriplet(palette.secondary || palette.primary));
        root.style.setProperty('--fs-song-c', hexRgbTriplet(palette.light || palette.primary));
        if (typeof root.setAttribute === 'function') root.setAttribute('data-folia-song', '1');
        songVarsRoot = root;
        songVarsVersion = palette.version;
      } catch {}
    }

    function clearSongVars(root) {
      if (!root) return;
      try {
        if (root.style) {
          root.style.removeProperty('--fs-song-a');
          root.style.removeProperty('--fs-song-b');
          root.style.removeProperty('--fs-song-c');
        }
        if (typeof root.removeAttribute === 'function') root.removeAttribute('data-folia-song');
      } catch {}
      clearCoverFallback(root);
      if (songVarsRoot === root) {
        songVarsRoot = null;
        songVarsVersion = -1;
      }
    }

    function syncSongPalette(root, force) {
      try {
        if (!root || typeof root.setAttribute !== 'function') return;
        const skin = getSkin(prefs.selectedSkin);
        if (isPlainStage(skin)) return;
        if (songPalette && (songVarsRoot !== root || songVarsVersion !== songPalette.version)) {
          applySongVars(root, songPalette);
        }
        const nowAt = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
        if (!force && nowAt - songPaletteScanAt < 420) return;
        songPaletteScanAt = nowAt;
        const url = resolveSongCoverUrl(root);
        if (!url) {
          if (songPalette) {
            songPalette = null;
            songPaletteVersion += 1;
            songSceneCache = null;
          }
          clearSongVars(root);
          return;
        }
        if (songPalette && songPalette.url === url) return;
        if (url === songPaletteTryingUrl && nowAt - songPaletteTryAt < 60000) {
          if (!songPalette && songCoverFallbackUrl === url) applyCoverFallback(root, url);
          return;
        }
        const cached = songPaletteCache[url];
        if (cached && cached.primary) {
          cached.url = url;
          cached.version = ++songPaletteVersion;
          songPalette = cached;
          songPaletteTryingUrl = url;
          songPaletteTryAt = nowAt;
          songSceneCache = null;
          applySongVars(root, cached);
          return;
        }
        songPaletteTryingUrl = url;
        songPaletteTryAt = nowAt;
        loadSongPalette(url, (palette) => {
          if (songPaletteTryingUrl !== url) return;
          if (!palette) {
            if (!songPalette || songPalette.url !== url) {
              songPalette = null;
              songPaletteVersion += 1;
              songSceneCache = null;
            }
            const fallbackRoot = songVarsRoot || root;
            clearSongVars(fallbackRoot);
            // 封面 CDN 不允许 Canvas 读取像素时，直接用同一张封面做低透明模糊底图，同样随歌曲换色
            applyCoverFallback(fallbackRoot, url);
            return;
          }
          palette.url = url;
          palette.version = ++songPaletteVersion;
          songPaletteCache[url] = palette;
          songPalette = palette;
          songSceneCache = null;
          const live = songVarsRoot && songVarsRoot.isConnected !== false ? songVarsRoot : root;
          if (live && live.isConnected !== false) applySongVars(live, palette);
        });
      } catch {}
    }

    function ensureMediaAnalyser(now) {
      if (mediaAnalyser && mediaAnalyser.ctx && mediaAnalyser.ctx.state === 'running') return mediaAnalyser;
      if (now - mediaTapScanAt < 1500) return mediaAnalyser;
      mediaTapScanAt = now;
      try {
        if (typeof window === 'undefined' || !window) return mediaAnalyser;
        const AC = window.AudioContext || window.webkitAudioContext;
        if (typeof AC !== 'function' || typeof document === 'undefined' || !document || typeof document.querySelectorAll !== 'function') return mediaAnalyser;
        const els = document.querySelectorAll('audio, video');
        for (let i = 0; i < els.length; i += 1) {
          const el = els[i];
          if (!el || el.__foliaTap) continue;
          const cap = typeof el.captureStream === 'function'
            ? el.captureStream
            : (typeof el.mozCaptureStream === 'function' ? el.mozCaptureStream : null);
          if (!cap) continue;
          try {
            const stream = cap.call(el);
            if (!stream || typeof stream.getAudioTracks !== 'function' || stream.getAudioTracks().length === 0) continue;
            const ac = new AC();
            const src = ac.createMediaStreamSource(stream);
            const an = ac.createAnalyser();
            an.fftSize = 128;
            an.smoothingTimeConstant = 0.58;
            src.connect(an);
            el.__foliaTap = true;
            if (ac.state === 'suspended' && typeof ac.resume === 'function') {
              try { const pr = ac.resume(); if (pr && typeof pr.catch === 'function') pr.catch(() => {}); } catch {}
            }
            mediaAnalyser = { ctx: ac, analyser: an, data: new Uint8Array(an.frequencyBinCount), el, stream };
            return mediaAnalyser;
          } catch {}
        }
      } catch {}
      return mediaAnalyser;
    }

    function readMediaSpectrum(now) {
      const tap = ensureMediaAnalyser(now);
      if (!tap) return null;
      try {
        if (!tap.el || tap.el.paused || tap.el.ended) return null;
        if (tap.ctx.state !== 'running') {
          try { const pr = tap.ctx.resume(); if (pr && typeof pr.catch === 'function') pr.catch(() => {}); } catch {}
          return null;
        }
        tap.analyser.getByteFrequencyData(tap.data);
        const n = tap.data.length;
        let maxV = 0;
        for (let i = 0; i < n; i += 1) if (tap.data[i] > maxV) maxV = tap.data[i];
        if (maxV < 4) return null;
        const out = mediaSpectrumBuf;
        for (let b = 0; b < 16; b += 1) {
          const lo = Math.floor(Math.pow(b / 16, 1.55) * (n * 0.78));
          const hi = Math.max(lo + 1, Math.floor(Math.pow((b + 1) / 16, 1.55) * (n * 0.78)));
          let sum = 0;
          let cnt = 0;
          for (let k = lo; k < hi && k < n; k += 1) { sum += tap.data[k]; cnt += 1; }
          out[b] = Math.max(0, Math.min(1, (cnt ? sum / cnt : 0) / 255));
        }
        return out;
      } catch {
        return null;
      }
    }

    function readLyricFeatures(store, timeMs) {
      // 复用同一个歌词特征对象，避免 120Hz 下每帧分配临时对象
      const out = lyricFeaturesBuf;
      out.hasLyrics = false;
      out.lineHit = 0;
      out.wordHit = 0;
      out.progress = 0;
      out.density = 0;
      try {
        const lyricObj = unwrapRef(store.lyrics);
        const lines = lyricObj && Array.isArray(lyricObj.lines) ? lyricObj.lines : null;
        if (!lines || !lines.length) return out;
        let lo = 0;
        let hi = lines.length - 1;
        let idx = -1;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          const l = lines[mid];
          const s = Number(unwrapRef(l.startMs)) || 0;
          let nextS = mid + 1 < lines.length ? Number(unwrapRef(lines[mid + 1].startMs)) || 0 : 0;
          if (!nextS || nextS <= s) nextS = s + 3000;
          if (timeMs >= s && timeMs < nextS) { idx = mid; break; }
          if (timeMs < s) hi = mid - 1;
          else lo = mid + 1;
        }
        if (idx < 0) idx = Math.max(0, Math.min(lines.length - 1, lo - 1));
        const line = lines[idx];
        const start = Number(unwrapRef(line.startMs)) || 0;
        let end = Number(unwrapRef(line.endMs)) || 0;
        const nextStart = idx + 1 < lines.length ? Number(unwrapRef(lines[idx + 1].startMs)) || 0 : 0;
        if (!end || end <= start) end = nextStart > start ? nextStart : start + 4500;
        if (nextStart > start && end > nextStart) end = nextStart;
        const span = Math.max(260, end - start);
        out.hasLyrics = true;
        out.progress = Math.max(0, Math.min(1, (timeMs - start) / span));
        const active = timeMs >= start - 180 && timeMs < end + 160;
        if (!active) return out;
        const age = timeMs - start;
        out.lineHit = age >= -120 && age < 560 ? Math.max(0, 1 - Math.max(0, age) / 560) : 0;
        const wordsRaw = unwrapRef(line.words);
        const words = Array.isArray(wordsRaw) ? wordsRaw : null;
        if (words && words.length) {
          let wIdx = -1;
          for (let wi = 0; wi < words.length; wi += 1) {
            const ws = Number(unwrapRef(words[wi].startMs)) || 0;
            if (ws <= timeMs + 25) wIdx = wi;
            else break;
          }
          if (wIdx >= 0) {
            const w = words[wIdx];
            const ws = Number(unwrapRef(w.startMs)) || 0;
            const wa = timeMs - ws;
            out.wordHit = wa >= -40 && wa < 300 ? Math.max(0, 1 - Math.max(0, wa) / 300) : 0;
          }
          out.density = Math.max(0, Math.min(1, words.length / Math.max(0.6, span / 1000) / 4.2));
        } else {
          out.density = 0.22;
        }
      } catch {}
      return out;
    }

    function readHostAudioState(nowAt) {
      // 复用同一个状态对象 / 频谱缓冲，避免 120Hz 下每帧 map 新数组与对象
      let playing = isPlayerPlaying();
      let energy = 0;
      let spectrum = null;
      let timeMs = 0;
      let durationMs = 0;
      let climaxRange = null;
      lyricFeaturesBuf.hasLyrics = false;
      lyricFeaturesBuf.lineHit = 0;
      lyricFeaturesBuf.wordHit = 0;
      lyricFeaturesBuf.progress = 0;
      lyricFeaturesBuf.density = 0;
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
            if (hostSpectrumBuf.length !== sp.length) hostSpectrumBuf = new Array(sp.length);
            let hostAny = false;
            for (let i = 0; i < sp.length; i += 1) {
              const n = Number(unwrapRef(sp[i]));
              const v = Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0;
              hostSpectrumBuf[i] = v;
              if (v > 0.02) hostAny = true;
            }
            if (hostAny) spectrum = hostSpectrumBuf;
          }
          if (!spectrum) {
            const tapped = readMediaSpectrum(nowAt);
            if (tapped) {
              let tappedAny = false;
              for (let i = 0; i < tapped.length; i += 1) {
                if (tapped[i] > 0.015) { tappedAny = true; break; }
              }
              if (tappedAny) spectrum = tapped;
            }
          }
          let t = 0;
          if (typeof store.getInterpolatedTimeMs === 'function') {
            try { t = Number(store.getInterpolatedTimeMs()); } catch {}
          }
          if (!Number.isFinite(t) || t <= 0) t = Number(unwrapRef(store.currentTimeMs)) || 0;
          timeMs = Math.max(0, Number.isFinite(t) ? t : 0);
          durationMs = Math.max(0, Number(unwrapRef(store.durationMs)) || 0);
          const cr = unwrapRef(store.climaxRange);
          if (cr && typeof cr === 'object') {
            const cs = Number(unwrapRef(cr.startMs));
            const ce = Number(unwrapRef(cr.endMs));
            if (Number.isFinite(cs) && Number.isFinite(ce) && ce > cs) {
              climaxRangeBuf.startMs = cs;
              climaxRangeBuf.endMs = ce;
              climaxRange = climaxRangeBuf;
            }
          }
          readLyricFeatures(store, timeMs);
        } catch {}
      }
      const state = audioStateBuf;
      state.playing = playing;
      state.energy = energy;
      state.spectrum = spectrum;
      state.timeMs = timeMs;
      state.durationMs = durationMs;
      state.climaxRange = climaxRange;
      state.lyric = lyricFeaturesBuf;
      return state;
    }

    function stopBeatLoop() {
      if (beatRaf && typeof cancelAnimationFrame === 'function') {
        try { cancelAnimationFrame(beatRaf); } catch {}
      }
      beatRaf = null;
      beatSkin = '';
      beatRoot = null;
      fxCanvasState = null;
      fxBands.fill(0);
    }

    function startBeatLoop(root, skinId) {
      if (typeof requestAnimationFrame !== 'function' || typeof performance === 'undefined') return;
      // 切换皮肤 / 舞台 DOM 重建时必须重启循环，否则旧循环会把旧场景继续画到新画布上，
      // 导致「变成别的效果」或画布被移除后「卡没」。
      if (beatRaf) {
        if (beatSkin === skinId && beatRoot === root) return;
        stopBeatLoop();
      }
      beatSkin = skinId;
      beatRoot = root;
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
      let errorFrames = 0;
      let melodyFlow = 0;
      let melodyPitch = 0.5;
      let frameCounter = 0;
      const clamp01 = (v) => Math.max(0, Math.min(1, Number.isFinite(Number(v)) ? Number(v) : 0));
      const follow = (cur, target, attack, release, dt) => {
        const k = target > cur ? attack : release;
        return cur + (target - cur) * (1 - Math.exp(-dt * k));
      };
      const scheduleNext = () => {
        if (typeof requestAnimationFrame !== 'function') { beatRaf = null; return; }
        try { beatRaf = requestAnimationFrame(step); } catch { beatRaf = null; }
      };
      const step = (now) => {
        beatRaf = null;
        try {
          const rootNow = beatRoot;
          const connected = rootNow && (typeof rootNow.isConnected !== 'boolean' || rootNow.isConnected);
          if (!connected || !rootNow.style) {
            beatSkin = '';
            beatRoot = null;
            return;
          }
          // 后台 / 熄屏时不再逐帧重绘 Canvas，回到前台立刻恢复，省电且避免无意义 GPU 占用
          if (typeof document !== 'undefined' && document && document.hidden) {
            lastT = typeof now === 'number' ? now : performance.now();
            scheduleNext();
            return;
          }
          const liveSkin = (typeof rootNow.getAttribute === 'function' && rootNow.getAttribute('data-folia-skin')) || skinId;
          if (isPlainStage(getSkin(liveSkin)) || !FOLIA_SCENES[liveSkin]) {
            zeroReactiveVars(rootNow);
            beatSkin = '';
            beatRoot = null;
            return;
          }
          if (liveSkin !== beatSkin) {
            beatSkin = liveSkin;
            fxMusicPhase = 0;
            fxBands.fill(0);
          }
          const nowSafe = typeof now === 'number' ? now : performance.now();
          const rawDt = (nowSafe - lastT) / 1000;
          const dt = Math.min(0.10, Math.max(0.008, rawDt));
          lastT = nowSafe;
          // v3.7.3：不节流 rAF，120Hz 屏每帧都画；用真实帧间隔估算屏幕刷新率与帧预算，
          // 掉帧时自动降低 Canvas 内部渲染倍率（CSS 尺寸不变），流畅后再逐步升回，兼顾高刷与稳定。
          if (rawDt > 0.004 && rawDt < 0.06) {
            fxFrameMsAvg = follow(fxFrameMsAvg, rawDt * 1000, 2.4, 1.6, dt);
            fxHasDisplayHz = true;
            fxDisplayHz = fxFrameMsAvg <= 10.6 ? 120 : (fxFrameMsAvg <= 14.6 ? 90 : 60);
          }
          const budgetMs = 1000 / (fxDisplayHz >= 100 ? 120 : (fxDisplayHz >= 80 ? 90 : 60));
          fxScaleCheckFrames += 1;
          if (fxScaleCheckFrames >= 36) {
            fxScaleCheckFrames = 0;
            if (fxFrameMsAvg > budgetMs * 1.45 && fxRenderScale > 0.5) {
              fxRenderScale = Math.max(0.5, fxRenderScale - 0.12);
              fxGoodFrames = 0;
            } else if (fxFrameMsAvg > budgetMs * 1.15 && fxRenderScale > 0.5) {
              fxRenderScale = Math.max(0.5, fxRenderScale - 0.06);
              fxGoodFrames = 0;
            } else if (fxFrameMsAvg < budgetMs * 0.92 && fxRenderScale < 1) {
              fxGoodFrames += 36;
              if (fxGoodFrames >= 180) {
                fxRenderScale = Math.min(1, fxRenderScale + 0.08);
                fxGoodFrames = 0;
              }
            } else {
              fxGoodFrames = 0;
            }
          }

          const audio = readHostAudioState(nowSafe);
          if (!audio.playing) {
            zeroReactiveVars(rootNow);
            beatSkin = '';
            beatRoot = null;
            return;
          }
          const timeMs = Math.max(0, Number(audio.timeMs) || 0);
          const durationMs = Math.max(0, Number(audio.durationMs) || 0);
          const lyric = audio.lyric || {};
          const lyricHas = Boolean(lyric.hasLyrics);
          const lineHit = clamp01(lyric.lineHit || 0);
          const wordHit = clamp01(lyric.wordHit || 0);
          const density = clamp01(lyric.density || 0);

          // 副歌高潮区间包络：宿主识别到高潮段时，在进入/退出前后平滑起落
          let chorusEnv = 0;
          const cr = audio.climaxRange;
          if (cr) {
            const cs = Number(cr.startMs) || 0;
            const ce = Number(cr.endMs) || 0;
            if (ce > cs && timeMs >= cs - 600 && timeMs <= ce + 600) {
              const rise = Math.min(1, Math.max(0, (timeMs - (cs - 600)) / 600));
              const fall = Math.min(1, Math.max(0, ((ce + 600) - timeMs) / 600));
              const breathe = 0.72 + 0.28 * Math.sin(timeMs / 1000 * 1.1);
              chorusEnv = clamp01(Math.min(rise, fall) * breathe);
            }
          }
          const progress = durationMs > 0 ? clamp01(timeMs / durationMs) : (timeMs > 0 ? ((timeMs / 1000) % 240) / 240 : 0);
          // 无频谱时的连续旋律波：随真实播放时间推进，不依赖固定 BPM，也绝不是 CSS 定时器
          const flowWave = 0.5 + 0.5 * (
            0.62 * Math.sin(timeMs / 1000 * 0.72 + 0.4)
            + 0.38 * Math.sin(timeMs / 1000 * 1.48 + 1.1)
          );

          const spectrum = audio.spectrum;
          let hasSpectrum = false;
          let bassRaw = 0;
          let midRaw = 0;
          let highRaw = 0;
          let pitchRaw = 0.5;
          let melodyRaw = 0;
          let peakV = 0;
          let flux = 0;
          if (spectrum && spectrum.length >= 8) {
            hasSpectrum = spectrum.some((v) => v > 0.02);
            const n = spectrum.length;
            const norm = (v) => Math.max(0, Math.min(1, ((Number(v) || 0) - 0.08) / 0.86));
            const avg = (a, b) => {
              let sum = 0;
              const st = Math.max(0, a);
              const en = Math.min(b, n);
              for (let i = st; i < en; i += 1) sum += norm(spectrum[i]);
              return en > st ? sum / (en - st) : 0;
            };
            if (hasSpectrum) {
              bassRaw = norm((Number(spectrum[0]) || 0) * 0.45 + (Number(spectrum[1]) || 0) * 0.35 + (Number(spectrum[2]) || 0) * 0.20);
              midRaw = avg(Math.min(3, n - 1), Math.min(9, n));
              highRaw = avg(Math.min(9, n - 1), n);
              let sumW = 0;
              let sumIW = 0;
              for (let si = 0; si < 16; si += 1) {
                const cur = norm(spectrum[Math.min(si, n - 1)]);
                flux += Math.max(0, cur - prevBands[si]);
                prevBands[si] = cur;
                const wi = norm(spectrum[Math.min(si, n - 1)]);
                sumW += wi;
                sumIW += wi * si;
                if (wi > peakV) peakV = wi;
              }
              flux /= 16;
              pitchRaw = sumW > 0.001 ? clamp01((sumIW / sumW) / 15) : 0.5;
              melodyRaw = clamp01(midRaw * 0.55 + highRaw * 0.18 + bassRaw * 0.10 + peakV * 0.32);
            }
          }
          if (!hasSpectrum) {
            // 多源兜底：有歌词就按逐字/逐行真实时间戳起脉冲；有副歌区间就随高潮起落；再叠加随时间流动的旋律波
            const hostE = clamp01(audio.energy);
            bassRaw = clamp01(0.30 + 0.20 * chorusEnv + 0.16 * lineHit + 0.10 * flowWave + 0.06 * hostE);
            midRaw = clamp01(0.27 + 0.22 * flowWave + 0.18 * wordHit + 0.14 * chorusEnv + 0.10 * density + 0.05 * hostE);
            highRaw = clamp01(0.20 + 0.22 * wordHit + 0.15 * lineHit + 0.14 * flowWave + 0.08 * chorusEnv);
            melodyRaw = clamp01(0.32 + 0.26 * flowWave + 0.20 * wordHit + 0.12 * chorusEnv + 0.08 * density);
            pitchRaw = clamp01(0.5 + 0.30 * Math.sin(timeMs / 1000 * 0.52 + 0.8) * (0.35 + 0.65 * flowWave));
            flux = Math.max(wordHit * 0.55, lineHit * 0.32, chorusEnv * 0.10);
          }
          fluxSlow = follow(fluxSlow, flux, 3.0, 1.2, dt);
          const energyRaw = hasSpectrum
            ? clamp01(Math.max(clamp01(audio.energy), bassRaw * 0.45 + midRaw * 0.35 + highRaw * 0.20))
            : clamp01(0.28 + 0.24 * flowWave + 0.20 * chorusEnv + 0.14 * lineHit + 0.10 * wordHit + 0.08 * density);
          const delta = energyRaw - prevEnergy;
          prevEnergy = energyRaw;
          const structured = !hasSpectrum && (lyricHas || Boolean(audio.climaxRange) || durationMs > 0);
          if (hasSpectrum || (audio.energy > 0.02 && (nowSafe - lastSignalAt) < 3200)) lastSignalAt = nowSafe;
          const realSignal = hasSpectrum || structured || ((nowSafe - lastSignalAt) < 3200 && audio.energy > 0.02);

          smoothEnergy = follow(smoothEnergy, energyRaw, 9, 3.0, dt);
          bass = follow(bass, bassRaw, 20, 4.2, dt);
          mid = follow(mid, midRaw, 11, 3.6, dt);
          high = follow(high, highRaw, 16, 5.2, dt);
          bassSlow = follow(bassSlow, bassRaw, 2.0, 1.5, dt);
          melodyFlow = follow(melodyFlow, melodyRaw, hasSpectrum ? 9 : 6.5, 2.6, dt);
          melodyPitch = follow(melodyPitch, pitchRaw, 5.0, 2.2, dt);
          transient = Math.max(transient * Math.exp(-dt * 7.0), Math.min(1, Math.max(0, delta) * 8));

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
            if (!hasSpectrum && realSignal) {
              // 歌词逐字/逐行起音 → 干脆的舞台脉冲（来自真实时间轴，不是假节拍）
              if (wordHit > 0.86 && nowSafe - lastBeatAt > 95) {
                beatPulse = 1;
                lastBeatAt = nowSafe;
              } else if (lineHit > 0.90 && nowSafe - lastBeatAt > 180) {
                beatPulse = 1;
                lastBeatAt = nowSafe;
              }
              const boost = Math.max(
                lyricHas ? wordHit * 0.92 : 0,
                lyricHas ? lineHit * 0.68 : 0,
                chorusEnv * 0.44
              );
              if (boost > 0) beatPulse = Math.max(beatPulse, boost);
            }
            beatPulse *= Math.exp(-dt * (hasSpectrum ? 7.2 : 6.2));
          }

          let energyVar;
          let bassVar;
          let midVar;
          let highVar;
          let beatVar;
          let pulseVar;
          let swayVar;
          let bandsTarget = null;
          if (realSignal) {
            pulseVar = Math.min(1.15, Math.max(
              beatPulse,
              transient * 0.85,
              !hasSpectrum ? Math.max(lineHit * 0.42, wordHit * 0.62) : 0
            ));
            energyVar = Math.min(1, smoothEnergy);
            bassVar = Math.min(1.15, bass * 0.9 + pulseVar * 0.22);
            midVar = mid;
            highVar = high;
            beatVar = Math.min(1.2, Math.max(beatPulse * 0.92, bass * 0.68 + pulseVar * 0.28));
            swayVar = 0.5 + 0.5 * Math.sin(timeMs / 1000 * (0.80 + smoothEnergy * 0.80) + mid * 2.4 + progress * Math.PI * 2);
            if (!hasSpectrum) {
              const tSec = timeMs / 1000;
              bandsTarget = fxBandsTarget;
              for (let bi = 0; bi < 16; bi += 1) {
                let v;
                if (bi < 4) {
                  v = bassRaw * (0.74 + 0.26 * Math.sin(tSec * (0.95 + bi * 0.11) + bi * 0.7));
                } else if (bi < 11) {
                  v = midRaw * (0.50 + 0.26 * Math.sin(tSec * (1.25 + (bi - 4) * 0.10) + bi * 1.4) + 0.22 * wordHit + 0.14 * lineHit);
                } else {
                  v = highRaw * (0.46 + 0.28 * Math.sin(tSec * (1.9 + (bi - 11) * 0.15) + bi * 1.9) + 0.24 * wordHit + 0.18 * chorusEnv);
                }
                bandsTarget[bi] = clamp01(v * (0.86 + 0.20 * chorusEnv) + 0.06 * flowWave);
              }
            }
          } else {
            const tSec = (nowSafe - fallbackStart) / 1000;
            const ambient = 0.5 + 0.5 * Math.sin(tSec * Math.PI * 0.40);
            energyVar = 0.24 + ambient * 0.09;
            bassVar = 0.18 + ambient * 0.08;
            midVar = 0.16 + ambient * 0.07;
            highVar = 0.12 + ambient * 0.05;
            pulseVar = 0;
            beatVar = 0.14 + ambient * 0.08;
            swayVar = 0.5 + 0.5 * Math.sin(tSec * 0.55);
            bandsTarget = fxBandsTarget;
            for (let bi = 0; bi < 16; bi += 1) bandsTarget[bi] = clamp01((0.10 + ambient * 0.08) * (0.75 - bi * 0.025));
          }
          fxMusicPhase += dt * (realSignal
            ? (0.45 + smoothEnergy * 1.10 + mid * 0.85 + melodyFlow * 0.55 + beatPulse * 1.25)
            : 0.30);
          // 只保留极轻量的内部状态快照，不再每帧写 23 个 CSS 变量触发样式重算；
          // 所有视觉都已由 Canvas 场景直接消费。
          const fxState = rootNow.__foliaFxState || (rootNow.__foliaFxState = {});
          fxState.skinId = liveSkin;
          fxState.energy = energyVar;
          fxState.bass = bassVar;
          fxState.mid = midVar;
          fxState.high = highVar;
          fxState.beat = beatVar;
          fxState.pulse = pulseVar;
          fxState.sway = swayVar;
          fxState.melody = melodyFlow;
          fxState.pitch = melodyPitch;
          fxState.wordHit = wordHit;
          fxState.lineHit = lineHit;
          fxState.chorus = chorusEnv;
          const sourceMode = hasSpectrum ? 'spectrum' : (lyricHas ? 'lyric' : (structured ? 'structure' : 'ambient'));
          fxState.source = sourceMode;
          fxState.hz = fxDisplayHz;
          fxState.scale = fxRenderScale;
          frameCounter += 1;
          // 调试快照的频带数组降频到每 4 帧写入一次，避免 120Hz 下每帧生成 16 个字符串/数字
          if (!fxState.bands || fxState.bands.length !== 16) fxState.bands = new Array(16).fill(0);
          if ((frameCounter & 3) === 0) {
            for (let bi = 0; bi < 16; bi += 1) fxState.bands[bi] = Math.round(fxBands[bi] * 1000) / 1000;
          }
          // 复用同一个 frame 对象，减少 120Hz 下每帧对象分配与 GC
          fxFrame.spectrum = spectrum;
          fxFrame.hasSpectrum = hasSpectrum;
          fxFrame.energyRaw = energyRaw;
          fxFrame.dt = dt;
          fxFrame.realSignal = realSignal;
          fxFrame.pulse = pulseVar;
          fxFrame.energyVar = energyVar;
          fxFrame.bass = bassVar;
          fxFrame.mid = midVar;
          fxFrame.high = highVar;
          fxFrame.now = nowSafe;
          fxFrame.phase = fxMusicPhase;
          fxFrame.flux = flux;
          fxFrame.skinId = liveSkin;
          fxFrame.bandsTarget = hasSpectrum ? null : bandsTarget;
          fxFrame.melody = melodyFlow;
          fxFrame.pitch = melodyPitch;
          fxFrame.flow = melodyFlow;
          fxFrame.wordHit = wordHit;
          fxFrame.lineHit = lineHit;
          fxFrame.chorus = chorusEnv;
          fxFrame.source = sourceMode;
          fxFrame.q = fxRenderScale;
          fxFrame.hz = fxDisplayHz;
          drawFoliaFx(rootNow, fxFrame);
          errorFrames = 0;
          scheduleNext();
        } catch {
          // 单帧异常不能终止循环；连续异常时才交给外部轮询重新拉起
          errorFrames += 1;
          if (errorFrames <= 12 && beatRoot) scheduleNext();
          else { beatSkin = ''; beatRoot = null; beatRaf = null; }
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
        removeFxLayer(root);
        clearReactiveVars(root);
        clearSongVars(root);
        songSceneCache = null;
        try {
          if (typeof root.removeAttribute === 'function') {
            root.removeAttribute('data-folia-skin');
            root.removeAttribute('data-folia-playing');
          }
        } catch {}
        return;
      }
      ensureFxLayer(root, skin.id);
      try {
        if (typeof root.getAttribute === 'function' && typeof root.setAttribute === 'function' && root.getAttribute('data-folia-skin') !== skin.id) {
          root.setAttribute('data-folia-skin', skin.id);
        }
      } catch {}
      syncSongPalette(root);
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
        clearReactiveVars(root);
        return;
      }
      if (playing) {
        startBeatLoop(root, skin.id);
      } else {
        stopBeatLoop();
        clearReactiveVars(root);
        // 暂停时清空画布，避免残留上一帧画面看起来像「卡住」
        try {
          const canvas = typeof root.querySelector === 'function' ? root.querySelector('.fx-canvas') : null;
          const ctx = canvas && typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
          if (ctx && canvas.width && canvas.height) {
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.clearRect(0, 0, canvas.width, canvas.height);
          }
        } catch {}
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
          if (root) {
            clearReactiveVars(root);
            clearSongVars(root);
          }
          songSceneCache = null;
          return;
        }
        if (docEl && typeof docEl.setAttribute === 'function') docEl.setAttribute('data-folia-skin', skin.id);
        if (root && typeof root.setAttribute === 'function') root.setAttribute('data-folia-skin', skin.id);
        if (root) {
          ensureFxLayer(root, skin.id);
          applyPlaybackReactive(root);
        }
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
      if (fxResizeObserver) {
        try { fxResizeObserver.disconnect(); } catch {}
        fxResizeObserver = null;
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
          <div class="sub">${String(meta.tag || '').startsWith(engineLabel(skinEngine(skin))) ? meta.tag : `${engineLabel(skinEngine(skin))} · ${meta.tag}`}</div>
        </button>`;
      }).join('');
    }

    function pickerCss() {
      return `
        :host { all: initial; }
        * { box-sizing: border-box; }
        .wrap { --pk-pad: 18px; position: fixed; inset: 0; z-index: 2147483647; display: flex; overflow: hidden;
          padding: calc(var(--pk-pad) + env(safe-area-inset-top)) calc(var(--pk-pad) + env(safe-area-inset-right)) calc(var(--pk-pad) + env(safe-area-inset-bottom)) calc(var(--pk-pad) + env(safe-area-inset-left));
          background: #07080b; background-image: radial-gradient(900px 520px at 88% -10%, var(--pk-glow), transparent 62%),
          radial-gradient(720px 460px at 6% 110%, var(--pk-glow-soft), transparent 60%),
          linear-gradient(155deg, var(--pk-bg0) 0%, #07080b 56%, var(--pk-bg1) 100%);
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif; color: #fff; }
        .shell { width: 100%; height: 100%; max-width: 1500px; margin: 0 auto; display: flex; gap: 16px; min-height: 0; }
        .rail { width: 128px; flex: 0 0 128px; display: flex; flex-direction: column; gap: 12px; padding: 16px 10px;
          border-radius: 28px; background: linear-gradient(180deg, var(--pk-rail), rgba(255,255,255,.045));
          border: 1px solid var(--pk-glow-soft); min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; }
        .rail::-webkit-scrollbar { display: none; }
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
        .head > div { flex: 1 1 auto; min-width: 0; }
        .eyebrow { font-size: 10px; font-weight: 700; letter-spacing: .16em; color: var(--pk-a); opacity: .95; }
        .head h2 { margin: 7px 0 0; font-size: 30px; line-height: 1.05; font-weight: 800; letter-spacing: -.03em; }
        .head p { margin: 8px 0 0; font-size: 12.5px; line-height: 1.45; color: rgba(255,255,255,.44); white-space: normal; overflow-wrap: anywhere; }
        .close { width: 44px; height: 44px; flex: 0 0 auto; border-radius: 50%; border: 0; background: rgba(255,255,255,.09); color: #fff;
          font-size: 26px; line-height: 40px; font-weight: 300; cursor: pointer; font-family: inherit; transition: background .16s ease, transform .16s ease; }
        .close:hover { background: rgba(255,255,255,.17); transform: rotate(90deg); }
        .grid { flex: 1; min-height: 0; overflow-y: auto; overflow-x: hidden; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 18px 18px; align-content: start; align-items: start; grid-auto-rows: max-content; padding: 2px 6px 18px 2px; overscroll-behavior: contain;
          -webkit-overflow-scrolling: touch; contain: layout style paint; }
        .grid::-webkit-scrollbar { width: 6px; }
        .grid::-webkit-scrollbar-thumb { background: rgba(255,255,255,.16); border-radius: 99px; }
        .card { position: relative; width: 100%; min-width: 0; padding: 0; border: 0; background: transparent; color: inherit; text-align: left;
          font-family: inherit; cursor: pointer; display: flex; flex-direction: column; align-items: stretch;
          scroll-margin: 28px; }
        .thumb { position: relative; width: 100%; padding-top: 56.25%; border-radius: 20px; overflow: hidden; background: #121318;
          border: 2px solid rgba(255,255,255,.08); box-shadow: 0 12px 30px rgba(0,0,0,.28);
          transition: transform .16s ease, border-color .16s ease, box-shadow .16s ease; contain: paint; }
        @media (hover: hover) { .card:hover .thumb { transform: translateY(-3px); border-color: rgba(255,255,255,.22); } }
        .card.selected .thumb { border-color: var(--pk-a); box-shadow: 0 0 0 2px var(--pk-glow-soft), 0 16px 42px var(--pk-glow); }
        .card.located .thumb { border-color: #fff; box-shadow: 0 0 0 3px var(--pk-a), 0 0 46px var(--pk-glow); }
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
        .label { margin-top: 10px; padding: 0 3px; font-size: 16.5px; line-height: 1.3; font-weight: 750; white-space: normal; overflow: visible; text-overflow: clip; overflow-wrap: anywhere; word-break: break-word; }
        .sub { margin-top: 3px; padding: 0 3px; font-size: 11.5px; line-height: 1.45; color: rgba(255,255,255,.45); white-space: normal; overflow: visible; text-overflow: clip; overflow-wrap: anywhere; word-break: break-word; }
        .foot { flex: 0 0 auto; padding: 10px 6px 2px; font-size: 11px; color: rgba(255,255,255,.32); text-align: center; }
        @media (max-width: 760px) {
          .wrap { --pk-pad: 8px; }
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
          .head { padding: 4px 0 10px 2px; gap: 6px; }
          .eyebrow { font-size: 8px; letter-spacing: .1em; }
          .head h2 { margin-top: 5px; font-size: 22px; }
          .head p { margin-top: 5px; font-size: 10.5px; }
          .close { width: 36px; height: 36px; font-size: 22px; line-height: 32px; }
          .grid { gap: 16px 10px; padding: 2px 0 calc(14px + env(safe-area-inset-bottom)) 2px; }
          .thumb { border-radius: 15px; }
          .no { left: 8px; top: 8px; padding: 3px 6px; font-size: 9px; }
          .tag { display: none; }
          .check { right: 7px; bottom: 7px; width: 26px; height: 26px; }
          .check svg { width: 15px; height: 15px; }
          .label { margin-top: 7px; font-size: 13px; line-height: 1.35; }
          .sub { font-size: 10px; line-height: 1.5; }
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

    function scrollPickerToSelected(skinId) {
      if (!pickerShadow || typeof pickerShadow.querySelector !== 'function') return;
      const run = () => {
        try {
          const wrap = pickerShadow && pickerShadow.querySelector ? pickerShadow.querySelector('.wrap') : null;
          if (!wrap || typeof wrap.querySelector !== 'function') return;
          const id = skinId || resolveSkinState(prefs).id;
          const card = wrap.querySelector(`[data-skin-id="${id}"]`);
          if (!card) return;
          if (card.classList && typeof card.classList.add === 'function') {
            card.classList.add('located');
            if (typeof setTimeout === 'function') {
              setTimeout(() => { try { card.classList.remove('located'); } catch {} }, 1300);
            }
          }
          if (typeof card.scrollIntoView === 'function') {
            try { card.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' }); return; } catch {}
          }
          const grid = wrap.querySelector('.grid');
          if (grid && typeof grid.scrollTop === 'number') {
            const top = Number(card.offsetTop) || 0;
            const ch = Number(card.clientHeight) || 0;
            const gh = Number(grid.clientHeight) || 0;
            grid.scrollTop = Math.max(0, top - gh / 2 + ch / 2);
          }
        } catch {}
      };
      try {
        if (typeof requestAnimationFrame === 'function') {
          requestAnimationFrame(() => {
            run();
            if (typeof setTimeout === 'function') setTimeout(run, 140);
          });
        } else if (typeof setTimeout === 'function') {
          setTimeout(run, 30);
        } else {
          run();
        }
      } catch { run(); }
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
      // v3.7.2：再次进入画廊时自动滚动定位到上次选中的舞台卡片并短暂高亮
      scrollPickerToSelected(resolveSkinState(prefs).id);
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
          try {
            const liveRoot = typeof document !== 'undefined' && document && typeof document.querySelector === 'function'
              ? document.querySelector('.ls-root')
              : null;
            if (liveRoot) syncSongPalette(liveRoot, true);
          } catch {}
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
      const countByEngine = (engine) => SKIN_STAGES.filter((p) => !isPlainStage(p) && skinEngine(p) === engine).length;
      return [
        {
          type: 'hero-banner',
          compact: true,
          title: `镜面画廊 v${PLUGIN_VERSION}`,
          subtitle: `40 套特效舞台 · 四类各 10 套`,
          tone: 'emerald',
          stats: [
            { label: '当前舞台', value: curSkin.label },
            { label: '已启用', value: `${enabledSkinCount}/${ALL_STAGES.length}` },
          ],
        },
        {
          type: 'filter-chips',
          title: '快捷操作',
          items: [
            chip('open-picker', '打开皮肤画廊', false, 'openSkinPicker'),
            chip('preview-current', '进入当前舞台', false, 'previewSelectedSkin'),
            chip('preview-mosaic', '矩阵引擎', false, 'previewLandscapeMosaic'),
            chip('preview-coverflow', '3D 引擎', false, 'previewLandscapeCoverFlow'),
          ],
        },
        {
          type: 'notice',
          tone: 'info',
          title: `当前：${curSkin.title}${skinCustomized ? '（已微调）' : ''}`,
          text: `${engineLabel(curEngine)} · ${skinMeta(curSkin).tag} · 已记住`,
        },
        ...(hasLandscapeStage
          ? []
          : [
              {
                type: 'notice',
                tone: 'warning',
                title: `当前${platformLabel}未开放横屏舞台`,
                text: '竖版视界与全部设置仍可正常使用。',
              },
            ]),
        {
          type: 'toggle',
          id: 'stage-studio',
          label: '沉浸类皮肤舞台',
          sub: `沉浸工作台 · ${countByEngine('landscape-studio')} 个专属舞台`,
          value: prefs.enableStudio,
          action: 'toggleStageModule',
          payload: { key: 'enableStudio' },
        },
        {
          type: 'toggle',
          id: 'stage-mosaic',
          label: '矩阵类皮肤舞台',
          sub: `封面矩阵 · ${countByEngine('folia-canvas-mosaic')} 个专属舞台`,
          value: prefs.enableMosaic,
          action: 'toggleStageModule',
          payload: { key: 'enableMosaic' },
        },
        {
          type: 'toggle',
          id: 'stage-coverflow',
          label: '3D 封面类皮肤舞台',
          sub: `3D 封面墙 · ${countByEngine('coverflow-3d')} 个专属舞台`,
          value: prefs.enableCoverFlow,
          action: 'toggleStageModule',
          payload: { key: 'enableCoverFlow' },
        },
        {
          type: 'toggle',
          id: 'stage-clock',
          label: '时钟类皮肤舞台',
          sub: `黑胶时钟 · ${countByEngine('folia-vinyl-clock')} 个专属舞台`,
          value: prefs.enableClock,
          action: 'toggleStageModule',
          payload: { key: 'enableClock' },
        },
        {
          type: 'notice',
          tone: 'info',
          title: '舞台列表',
          text: '共 44 个舞台：40 套特效 + 默认舞台 + 3 个宿主原生。点击胶囊立即切换并记住。',
        },
        ...SKIN_CATEGORIES.map((cat) => {
          const items = skinsInCategory(cat.id);
          return {
            type: 'filter-chips',
            title: `${cat.title}（${items.length} 套）`,
            items: items.map((p) =>
              chip(`skin-${p.id}`, p.label, curSkinId === p.id, 'selectSkinStage', { id: p.id }),
            ),
          };
        }),
      ];
    }

    function renderAudioTab() {
      return [
        {
          type: 'notice',
          tone: 'info',
          title: '3D 封面墙与矩阵',
          text: '主卡、侧翼、视差、砖块间距与光效，全部即时生效。',
        },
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
          sub: '倾斜设备滚动封面',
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
          sub: '重力或光标驱动视角',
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
          sub: '矩阵舞台显示旋转唱片',
          value: prefs.showVinyl,
          action: 'toggleShowVinyl',
        },
        {
          type: 'toggle',
          id: 'tile-captions',
          label: '周围封面歌名底栏',
          sub: '侧卡底部显示歌名',
          value: prefs.showTileCaptions,
          action: 'toggleCaptions',
        },
        {
          type: 'toggle',
          id: 'rim-glow',
          label: '主卡霓虹光环',
          sub: '跟随封面主色描边',
          value: prefs.rimGlow,
          action: 'toggleRimGlow',
        },
        {
          type: 'toggle',
          id: 'highlight-glow',
          label: '高光扫光',
          sub: '关闭可省电',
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
          sub: '切歌后回焦播放卡',
          value: prefs.autoRecenter,
          action: 'toggleAutoRecenter',
        },
      ];
    }

    function renderLyricsTab() {
      return [
        {
          type: 'notice',
          tone: 'info',
          title: '黑胶时钟屏保',
          text: '充电摆台大时钟，旋转黑胶与实时歌词。',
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
          sub: '主时间旁显示秒',
          value: prefs.clockShowSeconds,
          action: 'toggleClockSeconds',
        },
        {
          type: 'filter-chips',
          title: '屏保预览',
          items: [chip('preview-clock', '进入时钟屏保', false, 'previewLandscapeClock')],
        },
        {
          type: 'notice',
          tone: 'info',
          title: '竖版视界',
          text: '球面蜂窝歌手簇，可调入口与间距。',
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
            chip('pg-2', '紧凑', prefs.portraitGap === 0, 'setPortraitGap', { gap: 0 }),
            chip('pg-8', '经典', prefs.portraitGap === 8, 'setPortraitGap', { gap: 8 }),
            chip('pg-12', '宽松', prefs.portraitGap === 12, 'setPortraitGap', { gap: 12 }),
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
          sub: '瓦片叠加名称',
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
          title: '界面入口',
          text: isDesktop
            ? hasLandscapeStage
              ? '电脑端：横屏舞台与竖版视界自由切换，选择会记住。'
              : '电脑端：当前未开放横屏舞台，自动使用竖版视界。'
            : '手机端：竖版与横屏自由切换，重力与触控已开启。',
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
          sub: '播放页顶部显示入口',
          value: typeof ctx.ui.getPlayerShortcutVisible === 'function' ? Boolean(ctx.ui.getPlayerShortcutVisible()) : true,
          action: 'togglePlayerShortcut',
        },
        {
          type: 'kv-grid',
          columns: 2,
          items: [
            { label: '当前舞台', value: `${curSkin.label}${skinCustomized ? ' · 微调' : ''}` },
            { label: '引擎', value: engineLabel(skinEngine(curSkin)) },
            { label: '已启用', value: `${enabledSkinCount}/${ALL_STAGES.length}` },
            { label: '平台', value: platformLabel },
            { label: '横屏舞台', value: hasLandscapeStage ? '可用' : '未开放' },
            { label: '版本', value: `v${PLUGIN_VERSION}` },
          ],
        },
        {
          type: 'notice',
          tone: 'info',
          title: '舞台 ID',
          text: skinStageId(curSkin),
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
            { label: '特效舞台', value: '40 套' },
          ],
        },
        {
          type: 'notice',
          tone: 'success',
          title: `当前舞台：${curSkin.title}${skinCustomized ? '（已微调）' : ''}`,
          text: `${engineLabel(skinEngine(curSkin))} · ${skinMeta(curSkin).tag}`,
        },
        {
          type: 'notice',
          tone: 'info',
          title: '舞台说明',
          text: '四类引擎各 10 套，共 40 套特效舞台；每套独立场景与卡面。',
        },
        {
          type: 'notice',
          tone: 'info',
          title: '原生舞台',
          text: '默认舞台、矩阵引擎、3D 引擎、时钟屏保不加动效。',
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
          subtitle: `v${PLUGIN_VERSION} · 40 套特效舞台 · 四类各 10 套`,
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