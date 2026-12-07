// melune-genre-radio v0.0.12 — 曲风电台 (melune-ext/v1)
// 44 个心情 / 场景 / 语言曲风频道；图标采用 Lucide 开源线性图标（ISC）内嵌，离线可用。
// 选中频道在本机存储中记住：软件关闭后再次打开仍保留上次频道；开播频道标注「播放中」并带轻柔明暗呼吸，恢复自上次的频道标注「上次」。
// 选中态重写：方块内底色与描边直接取宿主强调色（封面取色 --accent），深浅外观模式自适应对比度；不在方块四周绘制高亮边框。
// 点选后用本机曲库多关键词聚合检索：热门新歌 / 榜单优先，其次流行与基础关键词，按来源层级与页序加权洗牌后送入原生播放队列；频道固定按清单原顺序展示，选中后不移动位置；换一批顶部 / 底部各一份；实际可播数量以曲库匹配结果为准。

const GROUPS = [
  { id: 'mood', title: '心情氛围', tag: '心情' },
  { id: 'scene', title: '生活场景', tag: '场景' },
  { id: 'style', title: '曲风语言', tag: '曲风' },
];

// 44 个频道对应的 Lucide 线性图标（24 viewBox，统一描边，内嵌 SVG data-URI 离线渲染）
const ICONS = {
  "chill": "<path d=\"M12.8 19.6A2 2 0 1 0 14 16H2\" />\n  <path d=\"M17.5 8a2.5 2.5 0 1 1 2 4H2\" />\n  <path d=\"M9.8 4.4A2 2 0 1 1 11 8H2\" />",
  "emo": "<path d=\"M13 16a3 3 0 0 1 0 6H7a5 5 0 1 1 4.9-6z\" />\n  <path d=\"M18.376 14.512a6 6 0 0 0 3.461-4.127c.148-.625-.659-.97-1.248-.714a4 4 0 0 1-5.259-5.26c.255-.589-.09-1.395-.716-1.248a6 6 0 0 0-4.594 5.36\" />",
  "sleep": "<path d=\"M18 5h4\" />\n  <path d=\"M20 3v4\" />\n  <path d=\"M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401\" />",
  "happy": "<path d=\"M10 2.015a3 3 0 0 1 .836 3.216\" />\n  <path d=\"M14.53 8.849c0-.798.37-1.596 1.755-1.596 1.126 0 1.855-.515 1.855-1.684C18.153 2.948 20.6 2 22 2\" />\n  <path d=\"M15 2h.01\" />\n  <path d=\"M21 16h.01\" />\n  <path d=\"M22 11.764a3 3 0 0 0-4.246.247\" />\n  <path d=\"M22 7h.01\" />\n  <path d=\"M3.828 15.828 8.13 20.13\" />\n  <path d=\"m5.46 11.462 7.001 7\" />\n  <path d=\"M6 3h.01\" />\n  <path d=\"M6.591 8.465a1 1 0 0 1 1.585-.249l7.595 7.454a1 1 0 0 1-.341 1.646l-12.134 4.68A1 1 0 0 1 2 20.713L6.54 8.579z\" />",
  "lucky": "<path d=\"M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z\" />",
  "healing": "<path d=\"M19.414 14.414C21 12.828 22 11.5 22 9.5a5.5 5.5 0 0 0-9.591-3.676.6.6 0 0 1-.818.001A5.5 5.5 0 0 0 2 9.5c0 2.3 1.5 4 3 5.5l5.535 5.362a2 2 0 0 0 2.879.052 2.12 2.12 0 0 0-.004-3 2.124 2.124 0 1 0 3-3 2.124 2.124 0 0 0 3.004 0 2 2 0 0 0 0-2.828l-1.881-1.882a2.41 2.41 0 0 0-3.409 0l-1.71 1.71a2 2 0 0 1-2.828 0 2 2 0 0 1 0-2.828l2.823-2.762\" />",
  "romantic": "<path d=\"M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5\" />",
  "buddha": "<path d=\"M12 5a3 3 0 1 1 3 3m-3-3a3 3 0 1 0-3 3m3-3v1M9 8a3 3 0 1 0 3 3M9 8h1m5 0a3 3 0 1 1-3 3m3-3h-1m-2 3v-1\" />\n  <circle cx=\"12\" cy=\"8\" r=\"2\" />\n  <path d=\"M12 10v12\" />\n  <path d=\"M12 22c4.2 0 7-1.667 7-5-4.2 0-7 1.667-7 5\" />\n  <path d=\"M12 22c-4.2 0-7-1.667-7-5 4.2 0 7 1.667 7 5\" />",
  "night": "<path d=\"M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401\" />",
  "pub": "<path d=\"M17 11h1a3 3 0 0 1 0 6h-1\" />\n  <path d=\"M9 12v6\" />\n  <path d=\"M13 12v6\" />\n  <path d=\"M14 7.5c-1 0-1.44.5-3 .5s-2-.5-3-.5-1.72.5-2.5.5a2.5 2.5 0 0 1 0-5c.78 0 1.57.5 2.5.5S9.44 2 11 2s2 1.5 3 1.5 1.72-.5 2.5-.5a2.5 2.5 0 0 1 0 5c-.78 0-1.5-.5-2.5-.5\" />\n  <path d=\"M5 8v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8\" />",
  "slow08": "<path d=\"M5 22h14\" />\n  <path d=\"M5 2h14\" />\n  <path d=\"M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22\" />\n  <path d=\"M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2\" />",
  "heartbreak": "<path d=\"M12.409 5.824c-.702.792-1.15 1.496-1.415 2.166l2.153 2.156a.5.5 0 0 1 0 .707l-2.293 2.293a.5.5 0 0 0 0 .707L12 15\" />\n  <path d=\"M13.508 20.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5a5.5 5.5 0 0 1 9.591-3.677.6.6 0 0 0 .818.001A5.5 5.5 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5z\" />",
  "tangping": "<path d=\"M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8\" />\n  <path d=\"M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4\" />\n  <path d=\"M12 4v6\" />\n  <path d=\"M2 18h20\" />",
  "mofish": "<path d=\"M6.5 12c.94-3.46 4.94-6 8.5-6s6.06 2.54 7 6c-.94 3.47-3.44 6-7 6s-7.56-2.53-8.5-6\" />\n  <path d=\"M18 12v.5\" />\n  <path d=\"M16 17.93a9.77 9.77 0 0 1 0-11.86\" />\n  <path d=\"M7 10.67C7 8 5.58 5.97 2.73 5.5c-1 1.5-1 5 .23 6.5-1.24 1.5-1.24 5-.23 6.5C5.58 18.03 7 16 7 13.33\" />\n  <path d=\"M10.46 7.26C10.2 5.88 9.17 4.24 8 3h5.8a2 2 0 0 1 1.98 1.67l.23 1.4\" />\n  <path d=\"m16.01 17.93-.23 1.4A2 2 0 0 1 13.8 21H9.5a5.96 5.96 0 0 0 1.49-3.98\" />",
  "fitness": "<path d=\"M17.596 12.768a2 2 0 1 0 2.829-2.829l-1.768-1.767a2 2 0 0 0 2.828-2.829l-2.828-2.828a2 2 0 0 0-2.829 2.828l-1.767-1.768a2 2 0 1 0-2.829 2.829z\" />\n  <path d=\"m2.5 21.5 1.4-1.4\" />\n  <path d=\"m20.1 3.9 1.4-1.4\" />\n  <path d=\"M5.343 21.485a2 2 0 1 0 2.829-2.828l1.767 1.768a2 2 0 1 0 2.829-2.829l-6.364-6.364a2 2 0 1 0-2.829 2.829l1.768 1.767a2 2 0 0 0-2.828 2.829z\" />\n  <path d=\"m9.6 14.4 4.8-4.8\" />",
  "shower": "<path d=\"m4 4 2.5 2.5\" />\n  <path d=\"M13.5 6.5a4.95 4.95 0 0 0-7 7\" />\n  <path d=\"M15 5 5 15\" />\n  <path d=\"M14 17v.01\" />\n  <path d=\"M10 16v.01\" />\n  <path d=\"M13 13v.01\" />\n  <path d=\"M16 10v.01\" />\n  <path d=\"M11 20v.01\" />\n  <path d=\"M17 14v.01\" />\n  <path d=\"M20 11v.01\" />",
  "commute": "<path d=\"M8 6v6\" />\n  <path d=\"M15 6v6\" />\n  <path d=\"M2 12h19.6\" />\n  <path d=\"M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2s-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3\" />\n  <circle cx=\"7\" cy=\"18\" r=\"2\" />\n  <path d=\"M9 18h5\" />\n  <circle cx=\"16\" cy=\"18\" r=\"2\" />",
  "cleaning": "<path d=\"M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z\" />\n  <path d=\"M20 2v4\" />\n  <path d=\"M22 4h-4\" />\n  <circle cx=\"4\" cy=\"20\" r=\"2\" />",
  "library": "<path d=\"M12 5v16\" />\n  <path d=\"M20.001 19A2 2 0 0 0 22 17V5a2 2 0 0 0-1.999-2L16 3.002A5 5 0 0 0 12 5a5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 1.999 2H8a5 5 0 0 1 4 2 5 5 0 0 1 4-2z\" />",
  "gaming": "<line x1=\"6\" x2=\"10\" y1=\"11\" y2=\"11\" />\n  <line x1=\"8\" x2=\"8\" y1=\"9\" y2=\"13\" />\n  <line x1=\"15\" x2=\"15.01\" y1=\"12\" y2=\"12\" />\n  <line x1=\"18\" x2=\"18.01\" y1=\"10\" y2=\"10\" />\n  <path d=\"M17.32 5H6.68a4 4 0 0 0-3.978 3.59l-.017.152C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.545-.604-6.584-.685-7.258q-.01-.075-.017-.151A4 4 0 0 0 17.32 5\" />",
  "driving": "<path d=\"m21 8-2 2-1.5-3.7A2 2 0 0 0 15.646 5H8.4a2 2 0 0 0-1.903 1.257L5 10 3 8\" />\n  <path d=\"M7 14h.01\" />\n  <path d=\"M17 14h.01\" />\n  <rect width=\"18\" height=\"8\" x=\"3\" y=\"10\" rx=\"2\" />\n  <path d=\"M5 18v2\" />\n  <path d=\"M19 18v2\" />",
  "wakeup": "<circle cx=\"12\" cy=\"13\" r=\"8\" />\n  <path d=\"M12 9v4l2 2\" />\n  <path d=\"M5 3 2 6\" />\n  <path d=\"m22 6-3-3\" />\n  <path d=\"M6.38 18.7 4 21\" />\n  <path d=\"M17.64 18.67 20 21\" />",
  "travel": "<path d=\"M6 20a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2\" />\n  <path d=\"M8 18V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v14\" />\n  <path d=\"M10 20h4\" />\n  <circle cx=\"16\" cy=\"20\" r=\"2\" />\n  <circle cx=\"8\" cy=\"20\" r=\"2\" />",
  "seaside": "<circle cx=\"12\" cy=\"12\" r=\"4\" />\n  <path d=\"M12 2v2\" />\n  <path d=\"M12 20v2\" />\n  <path d=\"m4.93 4.93 1.41 1.41\" />\n  <path d=\"m17.66 17.66 1.41 1.41\" />\n  <path d=\"M2 12h2\" />\n  <path d=\"M20 12h2\" />\n  <path d=\"m6.34 17.66-1.41 1.41\" />\n  <path d=\"m19.07 4.93-1.41 1.41\" />",
  "rainy": "<path d=\"M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242\" />\n  <path d=\"M16 14v6\" />\n  <path d=\"M8 14v6\" />\n  <path d=\"M12 16v6\" />",
  "kids": "<path d=\"M10 16c.5.3 1.2.5 2 .5s1.5-.2 2-.5\" />\n  <path d=\"M15 12h.01\" />\n  <path d=\"M19.38 6.813A9 9 0 0 1 20.8 10.2a2 2 0 0 1 0 3.6 9 9 0 0 1-17.6 0 2 2 0 0 1 0-3.6A9 9 0 0 1 12 3c2 0 3.5 1.1 3.5 2.5s-.9 2.5-2 2.5c-.8 0-1.5-.4-1.5-1\" />\n  <path d=\"M9 12h.01\" />",
  "ktv": "<path d=\"M12 19v3\" />\n  <path d=\"M19 10v2a7 7 0 0 1-14 0v-2\" />\n  <rect x=\"9\" y=\"2\" width=\"6\" height=\"13\" rx=\"3\" />",
  "oldies": "<circle cx=\"12\" cy=\"12\" r=\"10\" />\n  <path d=\"M12 6v6l4 2\" />",
  "dj": "<circle cx=\"12\" cy=\"12\" r=\"10\" />\n  <path d=\"M6 12c0-1.7.7-3.2 1.8-4.2\" />\n  <circle cx=\"12\" cy=\"12\" r=\"2\" />\n  <path d=\"M18 12c0 1.7-.7 3.2-1.8 4.2\" />",
  "douyin": "<path d=\"M16.247 7.761a6 6 0 0 1 0 8.478\" />\n  <path d=\"M19.075 4.933a10 10 0 0 1 0 14.134\" />\n  <path d=\"M4.925 19.067a10 10 0 0 1 0-14.134\" />\n  <path d=\"M7.753 16.239a6 6 0 0 1 0-8.478\" />\n  <circle cx=\"12\" cy=\"12\" r=\"2\" />",
  "edm": "<path d=\"M15.914 4a1.5 1.5 0 0 0-2.474-1.561l-9 9A1.5 1.5 0 0 0 5.5 14h4.002a.5.5 0 0 1 .471.666L8.086 20a1.5 1.5 0 0 0 2.475 1.56l9-9A1.5 1.5 0 0 0 18.5 10h-3.997a.5.5 0 0 1-.472-.667z\" />",
  "guofeng": "<path d=\"m8 3 4 8 5-5 5 15H2z\" />",
  "cantonese": "<path d=\"M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719\" />",
  "western": "<circle cx=\"12\" cy=\"12\" r=\"10\" />\n  <path d=\"M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20\" />\n  <path d=\"M2 12h20\" />",
  "rap": "<path d=\"M12 19v3\" />\n  <path d=\"M19 10v2a7 7 0 0 1-14 0v-2\" />\n  <rect x=\"9\" y=\"2\" width=\"6\" height=\"13\" rx=\"3\" />",
  "lightmusic": "<path d=\"M10 13v4\" />\n  <path d=\"M14 13v4\" />\n  <path d=\"M18 13v4\" />\n  <path d=\"M2 13h20\" />\n  <path d=\"M22 11.5A3.5 3.5 0 0 0 18.5 8a3.52 3.52 0 0 1-3.173-2A7 7 0 0 0 2 9v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2z\" />\n  <path d=\"M6 13v4\" />",
  "rock": "<path d=\"m11.9 12.1 4.514-4.514\" />\n  <path d=\"M20.1 2.3a1 1 0 0 0-1.4 0l-1.114 1.114A2 2 0 0 0 17 4.828v1.344a2 2 0 0 1-.586 1.414A2 2 0 0 1 17.828 7h1.344a2 2 0 0 0 1.414-.586L21.7 5.3a1 1 0 0 0 0-1.4z\" />\n  <path d=\"m6 16 2 2\" />\n  <path d=\"M8.23 9.85A3 3 0 0 1 11 8a5 5 0 0 1 5 5 3 3 0 0 1-1.85 2.77l-.92.38A2 2 0 0 0 12 18a4 4 0 0 1-4 4 6 6 0 0 1-6-6 4 4 0 0 1 4-4 2 2 0 0 0 1.85-1.23z\" />",
  "rnb": "<path d=\"M2 13a2 2 0 0 0 2-2V7a2 2 0 0 1 4 0v13a2 2 0 0 0 4 0V4a2 2 0 0 1 4 0v13a2 2 0 0 0 4 0v-4a2 2 0 0 1 2-2\" />",
  "folk": "<path d=\"m11.9 12.1 4.514-4.514\" />\n  <path d=\"M20.1 2.3a1 1 0 0 0-1.4 0l-1.114 1.114A2 2 0 0 0 17 4.828v1.344a2 2 0 0 1-.586 1.414A2 2 0 0 1 17.828 7h1.344a2 2 0 0 0 1.414-.586L21.7 5.3a1 1 0 0 0 0-1.4z\" />\n  <path d=\"m6 16 2 2\" />\n  <path d=\"M8.23 9.85A3 3 0 0 1 11 8a5 5 0 0 1 5 5 3 3 0 0 1-1.85 2.77l-.92.38A2 2 0 0 0 12 18a4 4 0 0 1-4 4 6 6 0 0 1-6-6 4 4 0 0 1 4-4 2 2 0 0 0 1.85-1.23z\" />",
  "sweetvoice": "<path d=\"M2 10v3\" />\n  <path d=\"M6 6v11\" />\n  <path d=\"M10 3v18\" />\n  <path d=\"M14 8v7\" />\n  <path d=\"M18 5v13\" />\n  <path d=\"M22 10v3\" />",
  "kpop": "<path d=\"M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z\" />\n  <path d=\"M20 2v4\" />\n  <path d=\"M22 4h-4\" />\n  <circle cx=\"4\" cy=\"20\" r=\"2\" />",
  "japanese": "<path d=\"M2 17a5 5 0 0 0 10 0c0-2.76-2.5-5-5-3-2.5-2-5 .24-5 3\" />\n  <path d=\"M12 17a5 5 0 0 0 10 0c0-2.76-2.5-5-5-3-2.5-2-5 .24-5 3\" />\n  <path d=\"M7 14c3.22-2.91 4.29-8.75 5-12 1.66 2.38 4.94 9 5 12\" />\n  <path d=\"M22 9c-4.29 0-7.14-2.33-10-7 5.71 0 10 4.67 10 7\" />",
  "country": "<path d=\"M2 22 16 8\" />\n  <path d=\"M3.47 12.53 5 11l1.53 1.53a3.5 3.5 0 0 1 0 4.94L5 19l-1.53-1.53a3.5 3.5 0 0 1 0-4.94\" />\n  <path d=\"M7.47 8.53 9 7l1.53 1.53a3.5 3.5 0 0 1 0 4.94L9 15l-1.53-1.53a3.5 3.5 0 0 1 0-4.94\" />\n  <path d=\"M11.47 4.53 13 3l1.53 1.53a3.5 3.5 0 0 1 0 4.94L13 11l-1.53-1.53a3.5 3.5 0 0 1 0-4.94\" />\n  <path d=\"M20 2h2v2a4 4 0 0 1-4 4h-2V6a4 4 0 0 1 4-4\" />\n  <path d=\"M11.47 17.47 13 19l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L5 19l1.53-1.53a3.5 3.5 0 0 1 4.94 0\" />\n  <path d=\"M15.47 13.47 17 15l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L9 15l1.53-1.53a3.5 3.5 0 0 1 4.94 0\" />\n  <path d=\"M19.47 9.47 21 11l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L13 11l1.53-1.53a3.5 3.5 0 0 1 4.94 0\" />",
  "classical": "<path d=\"M2 10s3-3 3-8\" />\n  <path d=\"M22 10s-3-3-3-8\" />\n  <path d=\"M10 2c0 4.4-3.6 8-8 8\" />\n  <path d=\"M14 2c0 4.4 3.6 8 8 8\" />\n  <path d=\"M2 10s2 2 2 5\" />\n  <path d=\"M22 10s-2 2-2 5\" />\n  <path d=\"M8 15h8\" />\n  <path d=\"M2 22v-1a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v1\" />\n  <path d=\"M14 22v-1a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v1\" />"
};

const FALLBACK_ICON = '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>';

// 呼吸动画的帧状态与定时器（模块作用域，setup 与 teardown 共享）
let pulseTimer = null;
let pulseTick = false;

// 持久化存储键（只存上次选中的频道 id，不存账号 / Cookie / 歌单内容）
const STORAGE_KEY = 'lastGenre';

const GENRES = [
  // 心情氛围
  { id: 'chill', label: 'Chill 放松', keyword: 'chill 放松轻音乐', group: 'mood' },
  { id: 'emo', label: '深夜 EMO', keyword: '深夜 emo 伤感歌曲', group: 'mood' },
  { id: 'sleep', label: '助眠模式', keyword: '助眠安眠纯音乐', group: 'mood' },
  { id: 'happy', label: '快乐时光', keyword: '快乐开心欢快歌曲', group: 'mood' },
  { id: 'lucky', label: '好运', keyword: '好运喜庆吉祥歌曲', group: 'mood' },
  { id: 'healing', label: '治愈', keyword: '治愈温暖温柔歌曲', group: 'mood' },
  { id: 'romantic', label: '浪漫情歌', keyword: '浪漫情歌甜蜜对唱', group: 'mood' },
  { id: 'buddha', label: '佛系时间', keyword: '佛系禅意静心音乐', group: 'mood' },
  { id: 'night', label: '夜晚', keyword: '夜晚夜色安静歌曲', group: 'mood' },
  { id: 'pub', label: '小酒馆', keyword: '酒馆爵士慵懒', group: 'mood' },
  { id: 'slow08', label: '沉浸 0.8x', keyword: '慢速抒情降速歌曲', group: 'mood' },
  { id: 'heartbreak', label: '失恋必听', keyword: '失恋伤心情歌', group: 'mood' },
  { id: 'tangping', label: '躺平', keyword: '躺平慵懒佛系歌曲', group: 'mood' },
  { id: 'mofish', label: '摸鱼', keyword: '摸鱼轻松背景音乐', group: 'mood' },
  // 生活场景
  { id: 'fitness', label: '动感健身', keyword: '健身跑步动感电子', group: 'scene' },
  { id: 'shower', label: '洗澡', keyword: '洗澡欢快流行', group: 'scene' },
  { id: 'commute', label: '通勤必听', keyword: '通勤路上流行歌曲', group: 'scene' },
  { id: 'cleaning', label: '打扫', keyword: '打扫轻快活力歌曲', group: 'scene' },
  { id: 'library', label: '图书馆', keyword: '学习专注纯音乐', group: 'scene' },
  { id: 'gaming', label: '打游戏', keyword: '游戏战歌燃曲', group: 'scene' },
  { id: 'driving', label: '驾车', keyword: '驾车公路摇滚', group: 'scene' },
  { id: 'wakeup', label: '起床', keyword: '起床清晨活力歌曲', group: 'scene' },
  { id: 'travel', label: '旅行', keyword: '旅行路上风景歌曲', group: 'scene' },
  { id: 'seaside', label: '海边', keyword: '海边夏日清新', group: 'scene' },
  { id: 'rainy', label: '雨天', keyword: '雨天下雨忧郁歌曲', group: 'scene' },
  { id: 'kids', label: '儿歌', keyword: '儿歌童谣亲子', group: 'scene' },
  { id: 'ktv', label: 'KTV 必点', keyword: 'KTV 必点经典歌曲', group: 'scene' },
  { id: 'oldies', label: '怀旧老歌', keyword: '怀旧老歌经典', group: 'scene' },
  // 曲风语言
  { id: 'dj', label: 'DJ 模式', keyword: 'DJ 劲爆舞曲', group: 'style' },
  { id: 'douyin', label: '抖音漫游', keyword: '抖音热门流行', group: 'style' },
  { id: 'edm', label: '电音', keyword: '电子音乐 EDM 电音', group: 'style' },
  { id: 'guofeng', label: '国风', keyword: '国风古风中国风', group: 'style' },
  { id: 'cantonese', label: '粤语', keyword: '粤语经典流行', group: 'style' },
  { id: 'western', label: '欧美', keyword: '欧美英文流行', group: 'style' },
  { id: 'rap', label: '说唱', keyword: '说唱 Rap HipHop', group: 'style' },
  { id: 'lightmusic', label: '轻音乐', keyword: '轻音乐钢琴纯音乐', group: 'style' },
  { id: 'rock', label: '摇滚', keyword: '摇滚 Rock', group: 'style' },
  { id: 'rnb', label: 'R&B', keyword: 'R&B 节奏布鲁斯', group: 'style' },
  { id: 'folk', label: '民谣', keyword: '民谣吉他校园', group: 'style' },
  { id: 'sweetvoice', label: '甜美女声', keyword: '甜美女声温柔', group: 'style' },
  { id: 'kpop', label: 'K-pop', keyword: 'KPOP 韩语流行', group: 'style' },
  { id: 'japanese', label: '日语', keyword: '日语 J-Pop 动漫', group: 'style' },
  { id: 'country', label: '乡村', keyword: '乡村民谣 Country', group: 'style' },
  { id: 'classical', label: '古典', keyword: '古典音乐名曲', group: 'style' },
];

// 单频道最多保留的候选上限（并非承诺可播数量；实际以本机曲库匹配结果为准）
const POOL_CAP = 300;
const QUERY_PAGES = 4;

// ---- 颜色解析与混合：读取宿主强调色（封面取色 --accent），按深浅外观自动调对比度 ----
function parseRgb(color) {
  if (!color) return null;
  const c = String(color).trim();
  let m = c.match(/^#([0-9a-f]{3})$/i);
  if (m) {
    const h = m[1].split('').map((x) => x + x).join('');
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  m = c.match(/^#([0-9a-f]{6})$/i);
  if (m) {
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  m = c.match(/rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)/i);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  return null;
}

function mixRgb(a, b, t) {
  return [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t));
}

function toHex(rgb) {
  return '#' + rgb.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('').toUpperCase();
}

// 在渲染时读取宿主页面：深浅类名 `.dark` 与强调色变量 `--accent`；读取不到时回退深色 + 默认强调蓝
function readPalette() {
  let dark = true;
  let accent = null;
  try {
    if (typeof document !== 'undefined' && document.documentElement) {
      const root = document.documentElement;
      dark = root.classList ? root.classList.contains('dark') : true;
      if (typeof getComputedStyle === 'function') {
        const v = getComputedStyle(root).getPropertyValue('--accent');
        if (v && v.trim()) accent = v.trim();
      }
    }
  } catch (err) {
    dark = true;
    accent = null;
  }
  const acc = parseRgb(accent) || [91, 141, 239]; // 默认强调蓝 #5B8DEF
  // 深色模式下描边向白提亮保证可读；浅色模式下向黑压深保证对比
  const glyphActive = dark ? mixRgb(acc, [255, 255, 255], 0.16) : mixRgb(acc, [15, 23, 42], 0.1);
  return {
    dark,
    accentHex: toHex(acc),
    glyphActiveHex: toHex(glyphActive),
    chipActiveOpacity: dark ? 0.2 : 0.13,
    chipSavedOpacity: dark ? 0.12 : 0.08,
    idleChipHex: dark ? '#FFFFFF' : '#0F172A',
    idleChipOpacity: dark ? 0.07 : 0.06,
    idleGlyphHex: dark ? '#D9DCE2' : '#3A3D44',
  };
}

function shuffle(list) {
  const arr = list.slice();
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function toTrack(song) {
  return {
    id: String(song.id || song.hash || ''),
    hash: String(song.hash || ''),
    title: String(song.title || ''),
    artist: String(song.artist || ''),
    album: String(song.album || ''),
    duration: Number(song.duration || song.durationSec || 0),
    coverUrl: String(song.coverUrl || ''),
  };
}

// 内嵌线性图标（SVG data-URI）：state = active（开播中）/ saved（上次选中）/ idle（未选中）
// 选中底色整格铺满图块（0,0 24×24 全出血），描边走宿主强调色；呼吸只作用于开播态的描边亮度；图标尺寸固定 scale(0.82)，不画四周边框。
function iconUri(inner, state, palette, pulse) {
  let stroke = palette.idleGlyphHex;
  let glyphOpacity = 1;
  let bgRect = '';
  if (state === 'active') {
    stroke = palette.glyphActiveHex;
    glyphOpacity = pulse ? 0.86 : 1;
    bgRect = `<rect x="0" y="0" width="24" height="24" rx="8" fill="${palette.accentHex}" fill-opacity="${palette.chipActiveOpacity}" stroke="none"/>`;
  } else if (state === 'saved') {
    stroke = palette.glyphActiveHex;
    glyphOpacity = 0.72;
    bgRect = `<rect x="0" y="0" width="24" height="24" rx="8" fill="${palette.accentHex}" fill-opacity="${palette.chipSavedOpacity}" stroke="none"/>`;
  }
  const glyph = `<g transform="translate(12 12) scale(0.82) translate(-12 -12)" opacity="${glyphOpacity}">${inner}</g>`;
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" ' +
    `stroke="${stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">` +
    bgRect + glyph + '</svg>';
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

module.exports = defineMelunePlugin({
  async setup(ctx) {
    let savedGenreId = ''; // 本机记住的上次选中频道（跨重启保留）
    let playingGenreId = ''; // 当前正在本插件队列里播放的频道
    let loadingGenre = '';
    let ownHashes = new Set();
    const palette = readPalette();

    function genreById(id) {
      return GENRES.find((g) => g.id === id);
    }

    // 启动时从本机存储恢复上次选中的频道；只存频道 id，不涉及账号 / Cookie
    try {
      const restored = await ctx.storage.get(STORAGE_KEY, null);
      if (restored && genreById(String(restored))) savedGenreId = String(restored);
    } catch (err) {
      savedGenreId = '';
      ctx.log('warn', `读取上次频道失败：${(err && err.message) || err}`);
    }

    function startPulse() {
      if (pulseTimer || !playingGenreId) return;
      pulseTimer = setInterval(() => {
        pulseTick = !pulseTick;
        if (ctx.ui && typeof ctx.ui.refreshPanel === 'function') ctx.ui.refreshPanel();
      }, 1000);
    }

    function stopPulse() {
      if (pulseTimer) {
        clearInterval(pulseTimer);
        pulseTimer = null;
      }
      pulseTick = false;
    }

    // 切到外部曲目：清除「播放中」状态与呼吸动画；上次选中的频道保留（持久化高亮不残留播放态）
    if (ctx.player && typeof ctx.player.onTrackChange === 'function') {
      ctx.player.onTrackChange((track) => {
        const hash = String((track && (track.hash || track.id)) || '');
        if (hash && ownHashes.has(hash)) {
          if (!playingGenreId) playingGenreId = savedGenreId;
          return;
        }
        if (playingGenreId) {
          playingGenreId = '';
          stopPulse();
          if (ctx.ui && typeof ctx.ui.refreshPanel === 'function') ctx.ui.refreshPanel();
        }
      });
    }

    // 热门新歌优先：tier 0 热门新歌 / 榜单，tier 1 流行，tier 2 基础关键词；怀旧老歌频道保留经典倾向
    function queriesFor(genre) {
      if (genre.id === 'oldies') {
        return [`${genre.keyword} 经典`, `${genre.keyword} 怀旧`, genre.keyword];
      }
      return [`${genre.keyword} 热门新歌 榜单`, `${genre.keyword} 流行`, genre.keyword];
    }

    async function fetchPool(genre) {
      const map = new Map();
      const queries = queriesFor(genre);
      for (let tier = 0; tier < queries.length; tier += 1) {
        const q = queries[tier];
        for (let page = 1; page <= QUERY_PAGES; page += 1) {
          try {
            const res = await ctx.kugou.searchSongs(q, page, 30);
            const songs = res && Array.isArray(res.songs) ? res.songs : [];
            if (!songs.length) break;
            for (const s of songs) {
              const t = toTrack(s);
              const key = t.hash || t.title;
              if (!key) continue;
              const prev = map.get(key);
              // 同一首去重时保留更热门层级（tier 小）、更早页序（page 小）的记录
              if (!prev || tier < prev.tier || (tier === prev.tier && page < prev.page)) {
                map.set(key, { track: t, tier, page });
              }
            }
          } catch (err) {
            ctx.log('warn', `曲风检索子查询失败：${(err && err.message) || err}`);
          }
        }
      }
      return [...map.values()];
    }

    async function persistGenre(id) {
      try {
        await ctx.storage.set(STORAGE_KEY, id);
      } catch (err) {
        ctx.log('warn', `记住频道失败：${(err && err.message) || err}`);
      }
    }

    async function playGenre(id) {
      const genre = genreById(id);
      if (!genre || loadingGenre) return;
      if (!ctx.kugou || typeof ctx.kugou.searchSongs !== 'function') {
        ctx.ui.toast('当前宿主未开放曲库检索权限');
        return;
      }
      loadingGenre = genre.id;
      ctx.ui.refreshPanel();
      try {
        const entries = await fetchPool(genre);
        // 按来源层级分桶：热门新歌 / 榜单桶在前，流行桶次之，基础关键词桶兜底；桶内各自洗牌后轮流取歌，保证开播队列里当前热门新歌占比更高
        const buckets = [[], [], []];
        for (const e of entries) buckets[Math.min(e.tier, 2)].push(e.track);
        buckets.forEach((b) => shuffle(b));
        const tracks = [];
        let added = true;
        while (added && tracks.length < POOL_CAP) {
          added = false;
          for (const b of buckets) {
            if (b.length) {
              tracks.push(b.shift());
              added = true;
              if (tracks.length >= POOL_CAP) break;
            }
          }
        }
        if (!tracks.length) {
          playingGenreId = '';
          ownHashes = new Set();
          stopPulse();
          ctx.ui.toast(`「${genre.label}」暂未匹配到可播曲目，换个频道试试`);
          return;
        }
        ownHashes = new Set(tracks.map((t) => t.hash).filter(Boolean));
        if (ctx.player && typeof ctx.player.playTracks === 'function') {
          await ctx.player.playTracks(tracks, 0);
        }
        savedGenreId = genre.id;
        playingGenreId = genre.id;
        await persistGenre(genre.id);
        startPulse();
        ctx.ui.haptic('success');
        ctx.ui.toast(`已开播「${genre.label}」· 本次匹配 ${tracks.length} 首`);
      } catch (err) {
        ctx.log('warn', `曲风检索失败：${(err && err.message) || err}`);
        ctx.ui.toast('曲目检索失败，请稍后重试');
      } finally {
        loadingGenre = '';
        ctx.ui.refreshPanel();
      }
    }

    ctx.registerPanel({
      getBadge() {
        const last = genreById(playingGenreId || savedGenreId);
        return last ? { text: last.label, tone: 'accent' } : { text: `${GENRES.length} 曲风`, tone: 'muted' };
      },

      render() {
        const activeGenre = genreById(playingGenreId);
        // 换一批操作：顶部主卡片主操作位一份；面板底部再放一份，滑到底部也能直接点到
        const reshuffle = activeGenre
          ? {
              label: `换一批「${activeGenre.label}」`,
              action: 'replayGenre',
              payload: { id: activeGenre.id },
              loading: Boolean(loadingGenre),
            }
          : null;
        const hero = {
          type: 'hero-banner',
          title: '曲风电台',
          subtitle: `${GENRES.length} 种心情曲风 · 热门新歌优先 · 曲目以本机曲库实际匹配为准`,
          badge: `${GENRES.length} 频道`,
          tone: 'accent',
        };
        if (reshuffle) hero.primaryAction = reshuffle;
        const sections = [{ blocks: [hero] }];

        for (const group of GROUPS) {
          // 固定按清单原顺序展示，选中 / 开播后不调整位置
          const groupGenres = GENRES.filter((g) => g.group === group.id);
          const items = groupGenres.map((g) => {
            const isPlaying = playingGenreId === g.id;
            const isSaved = !isPlaying && savedGenreId === g.id;
            const isLoading = loadingGenre === g.id;
            const state = isPlaying ? 'active' : isSaved ? 'saved' : 'idle';
            const badge = isLoading ? '加载中' : isPlaying ? '播放中' : isSaved ? '上次' : undefined;
            return {
              id: `genre-${g.id}`,
              title: g.label,
              subtitle: group.tag,
              badge,
              coverUrl: iconUri(ICONS[g.id] || FALLBACK_ICON, state, palette, pulseTick),
              placeholderColor: palette.idleGlyphHex,
              action: 'playGenre',
              payload: { id: g.id },
            };
          });
          sections.push({
            title: group.title,
            blocks: [
              {
                type: 'media-grid',
                columns: 3,
                emptyText: '暂无频道',
                items,
              },
            ],
          });
        }

        sections.push({
          blocks: [
            {
              type: 'notice',
              tone: 'info',
              text: '频道曲目由本机曲库按多组固定关键词聚合：热门新歌 / 榜单优先，流行与基础关键词兜底，去重分桶洗牌后送入播放队列；每次拉取一批候选，实际可播数量以曲库匹配结果为准，曲库缺失或灰度试听的曲目可能无法播放，可切换其他频道或点「换一批」。上次选中的频道会在本机记住，下次打开自动恢复；图标与描边跟随宿主强调色（封面取色），深浅外观下均保持可读。',
            },
          ],
        });

        if (reshuffle) {
          sections.push({
            blocks: [
              {
                type: 'button-row',
                buttons: [
                  {
                    id: 'reshuffle-bottom',
                    ...reshuffle,
                    variant: 'secondary',
                  },
                ],
              },
            ],
          });
        }

        return { subtitle: '按心情 / 场景 / 曲风选择频道', sections };
      },

      async onAction(action, payload) {
        if (action === 'playGenre' || action === 'replayGenre') {
          await playGenre(String((payload && payload.id) || ''));
        }
      },
    });
  },

  teardown() {
    if (pulseTimer) {
      clearInterval(pulseTimer);
      pulseTimer = null;
    }
    pulseTick = false;
  },
});
