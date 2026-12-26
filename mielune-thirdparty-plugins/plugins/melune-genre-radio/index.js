// melune-genre-radio v1.3.2 — 曲风电台 (melune-ext/v1)
// 44 个心情 / 场景 / 曲风频道；图标为 Lucide 开源线性图标（ISC）内嵌 SVG data-URI，离线可用。
//
// v1.3.2：修复宿主报「插件「melune-genre-radio」未获得权限：player.control」——
//   宿主按插件清单 permissions（不是 hostPermissions）授予运行时权限，本版把 player.control
//   正式加入 permissions；播放状态读取、队列播放 / 暂停与睡眠定时控制恢复，其余功能全部保留。
//
// v1.3.0：顶部主卡片显示当前播放分类；热更新自愈再加固
//   - 顶部主卡片副标题：已暂停 / 正在播放 · 分类：当前频道 · 当前曲目；
//   - 全局实例注册表 LIVE_INSTANCE_KEY + 全局代际号：新实例第一步同步强杀旧实例、旧定时器、旧回调与旧全局槽；
//   - 宿主先 teardown 再 setup 时通过同步交接槽移交 session.v2 快照（频道 / 模式 / 轮次 / 队列 / 播放中或已暂停 / 当前曲目）；
//   - 旧实例残留回调、异步续写、onTrackChange 与旧面板动作全部因代际校验自动失效；旧 teardown 晚到也不误伤新实例。
//
// v1.2.0：选曲质量重做 + 热更新自愈加固 + 三端排版优化
//   1) 每个频道优先读取对应主题的公开热门歌单（只读 GET，不登录不上传），取热门歌单前若干首，
//      逐首严格匹配弥音曲库（歌名 + 歌手双重校验）；匹配不足时再用频道精选歌手池补齐，
//      不再把「同名歌手的随便一首歌」塞进氛围 / 场景频道，从源头保证分类准确、曲目热门好听。
//   2) 热更新 / 重载自愈升级为全局实例注册表 + 统一计时器回收 + 实例代际校验：旧实例的定时器、
//      预取任务、回调与异步续写全部立即失效，新实例自动接管；播放中的队列与状态会从轻量快照恢复，
//      更新后不需要卸载重装即可直接使用。
//   3) 面板排版重做：按钮文案精简、频道卡片统一 3 列、所有长说明改用可换行提示块，
//      状态格子只保留短值，手机端与电脑端文字均完整可读不截断。
//
// v1.1.5：选曲质量大修：44 个频道全部改为精选热门歌手 / 风格代表艺人池，严格过滤伴奏 / DJ / 灰歌。
// v1.1.4：热更新自愈。v1.1.3：无限无缝续播。v1.1.2：全分类满 120 首 + 三档模式即时换歌。
// v1.1.0：三档听歌模式（默认 / 熟悉 / 新鲜）。

const GROUPS = [
  { id: 'mood', title: '心情氛围', tag: '心情' },
  { id: 'scene', title: '生活场景', tag: '场景' },
  { id: 'style', title: '曲风语言', tag: '曲风' },
];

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

const FALLBACK_ICON =
  '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>';

// 频道表：kw 为轮换关键词（短词命中率高于长串），每轮换一个关键词 + 换一段页码，保证「换一批」真换歌
const GENRES = [
  // 心情氛围
  { id: 'chill', label: 'Chill 放松', group: 'mood', kw: ['放松', '慵懒', '轻音乐'], artists: ["房东的猫", "陈粒", "毛不易", "周深", "王菲", "孙燕姿", "梁静茹", "田馥甄", "李健", "朴树", "蔡健雅", "戴佩妮", "徐佳莹", "郭顶", "告五人", "落日飞车", "椅子乐团", "岑宁儿", "魏如萱", "刘惜君"] },
  { id: 'emo', label: '深夜 EMO', group: 'mood', kw: ['深夜伤感', '伤感慢歌'], artists: ["周杰伦", "林俊杰", "薛之谦", "李荣浩", "邓紫棋", "毛不易", "陈奕迅", "张杰", "汪苏泷", "许嵩", "徐良", "孙燕姿", "梁静茹", "田馥甄", "徐佳莹", "郁可唯", "张碧晨", "周深", "刘若英"], fit: ["泪", "哭", "伤", "痛", "心碎", "遗憾", "错过", "离开", "分手", "失恋", "孤单", "寂寞", "安静", "夜", "雨", "晚", "别", "以后", "如果", "其实", "不", "没", "最", "慢", "回忆", "昨天", "曾经", "一个人", "孤独", "好久不见", "说好", "可惜", "再见", "远方", "借", "消愁", "悲伤", "难受", "空白", "搁浅", "退后", "道歉", "原谅", "倒带", "晴天", "简单", "爱"] },
  { id: 'sleep', label: '助眠模式', group: 'mood', kw: ['助眠', '睡眠纯音乐', '白噪音'], artists: ["班得瑞", "久石让", "坂本龙一", "理查德·克莱德曼", "林海", "石进", "羽肿", "岸部真明", "押尾光太郎", "陈致逸", "HOYO-MiX", "雅尼", "恩雅", "神秘园", "宗次郎", "喜多郎"], terms: ["白噪音", "助眠", "睡眠"] },
  { id: 'happy', label: '快乐时光', group: 'mood', kw: ['欢快', '快乐歌曲', '元气'], artists: ["周杰伦", "孙燕姿", "蔡依林", "王心凌", "张韶涵", "邓紫棋", "大张伟", "凤凰传奇", "五月天", "告五人", "旺福", "徐良", "汪苏泷", "许嵩", "周深", "毛不易", "刘惜君", "张远", "陆虎", "王栎鑫"], fit: ["快乐", "开心", "笑", "阳光", "甜", "爱", "美好", "幸福", "青春", "夏天", "一起", "未来", "希望", "元气", "活力", "欢快", "乐", "喜"] },
  { id: 'lucky', label: '好运', group: 'mood', kw: ['好运', '喜庆', '吉祥'], artists: ["凤凰传奇", "乌兰图雅", "龚琳娜", "大张伟", "玖月奇迹", "降央卓玛", "阿宝", "王二妮", "扎西顿珠", "祖海", "谭晶", "雷佳", "张也", "刘和刚", "王铮亮", "周深"], terms: ["好运", "喜庆", "吉祥", "恭喜发财", "新年", "拜年"] },
  { id: 'healing', label: '治愈', group: 'mood', kw: ['治愈', '温暖', '温柔'], artists: ["周深", "毛不易", "房东的猫", "陈粒", "李健", "朴树", "孙燕姿", "梁静茹", "田馥甄", "蔡健雅", "戴佩妮", "徐佳莹", "郭顶", "告五人", "岑宁儿", "魏如萱", "刘惜君", "郁可唯", "张碧晨", "汪苏泷"], fit: ["愈", "暖", "温柔", "光", "爱", "陪", "好", "安", "梦", "风", "海", "星", "远方", "慢慢", "美好", "安静"] },
  { id: 'romantic', label: '浪漫情歌', group: 'mood', kw: ['浪漫', '甜蜜情歌', '对唱'], artists: ["周杰伦", "林俊杰", "王力宏", "陶喆", "陈奕迅", "张学友", "邓紫棋", "孙燕姿", "梁静茹", "蔡依林", "王心凌", "张韶涵", "田馥甄", "徐佳莹", "郁可唯", "张碧晨", "汪苏泷", "许嵩", "毛不易", "李荣浩"], fit: ["爱", "情", "恋", "甜", "心动", "告白", "喜欢", "吻", "抱", "陪", "永远", "幸福", "蜜", "浪漫", "月亮", "星空"] },
  { id: 'buddha', label: '佛系时间', group: 'mood', kw: ['禅意', '静心', '古琴'], artists: ["巫娜", "李志辉", "王俊雄", "刘星", "林海", "久石让", "坂本龙一", "班得瑞", "宗次郎", "喜多郎", "萨顶顶", "齐豫", "王菲", "霍尊", "龚琳娜", "陈致逸", "HOYO-MiX", "雅尼"], terms: ["禅意", "静心", "古琴", "心经", "大悲咒"] },
  { id: 'night', label: '夜晚', group: 'mood', kw: ['夜色', '深夜', '安静夜晚'], artists: ["周杰伦", "林俊杰", "陈奕迅", "薛之谦", "李荣浩", "邓紫棋", "毛不易", "汪苏泷", "许嵩", "李健", "朴树", "陈粒", "房东的猫", "郭顶", "告五人", "岑宁儿", "魏如萱", "田馥甄", "蔡健雅", "徐佳莹"], fit: ["夜", "晚", "月", "星", "静", "梦", "孤单", "想", "念", "风", "雨", "灯", "远方", "睡", "安"] },
  { id: 'pub', label: '小酒馆', group: 'mood', kw: ['酒馆', '爵士', '慵懒'], artists: ["Norah Jones", "Michael Bublé", "Frank Sinatra", "Louis Armstrong", "Ella Fitzgerald", "Chet Baker", "Billie Holiday", "Diana Krall", "Laufey", "王若琳", "蔡健雅", "陈粒", "李健", "宋冬野", "赵雷", "马頔", "好妹妹", "告五人", "落日飞车", "傻子与白痴"] },
  { id: 'slow08', label: '沉浸 0.8x', group: 'mood', kw: ['慢速', '降速', '抒情慢歌'], artists: ["周杰伦", "林俊杰", "陈奕迅", "薛之谦", "李荣浩", "邓紫棋", "毛不易", "孙燕姿", "梁静茹", "田馥甄", "蔡健雅", "戴佩妮", "徐佳莹", "郁可唯", "张碧晨", "汪苏泷", "许嵩", "刘惜君", "岑宁儿", "魏如萱"], fit: ["慢", "安静", "抒情", "泪", "伤", "爱", "情", "夜", "想", "念", "回忆", "以后", "如果", "其实"] },
  { id: 'heartbreak', label: '失恋必听', group: 'mood', kw: ['失恋', '伤感情歌', '心碎'], artists: ["周杰伦", "林俊杰", "薛之谦", "李荣浩", "邓紫棋", "毛不易", "陈奕迅", "张杰", "汪苏泷", "许嵩", "徐良", "孙燕姿", "梁静茹", "田馥甄", "徐佳莹", "郁可唯", "张碧晨", "周深", "刘若英", "蔡健雅"], fit: ["失恋", "分手", "眼泪", "泪", "哭", "伤", "痛", "心碎", "遗憾", "错过", "离开", "别", "以后", "如果", "其实", "不爱", "没", "孤单", "寂寞", "回忆", "昨天", "曾经", "一个人", "孤独", "好久不见", "说好", "可惜", "再见", "原谅", "退后", "搁浅", "倒带"] },
  { id: 'tangping', label: '躺平', group: 'mood', kw: ['躺平', '慵懒', '佛系'], artists: ["房东的猫", "陈粒", "毛不易", "李健", "朴树", "宋冬野", "赵雷", "马頔", "好妹妹", "告五人", "落日飞车", "椅子乐团", "傻子与白痴", "岑宁儿", "魏如萱", "郭顶", "梁静茹", "刘惜君", "班得瑞", "林海"], fit: ["懒", "慢", "躺", "晒", "风", "云", "海", "阳光", "下午", "咖啡", "猫", "朋友", "旅行", "自由", "平凡", "普通", "生活", "日子", "安静", "轻松"] },
  { id: 'mofish', label: '摸鱼', group: 'mood', kw: ['摸鱼', '轻松背景', '轻音乐'], artists: ["房东的猫", "陈粒", "毛不易", "李健", "朴树", "宋冬野", "赵雷", "马頔", "好妹妹", "告五人", "落日飞车", "椅子乐团", "傻子与白痴", "岑宁儿", "魏如萱", "郭顶", "班得瑞", "林海", "石进", "羽肿"], fit: ["轻", "慢", "风", "海", "云", "阳光", "下午", "咖啡", "猫", "旅行", "自由", "平凡", "普通", "生活", "日子", "安静", "放松", "轻松", "快乐"] },
  // 生活场景
  { id: 'fitness', label: '动感健身', group: 'scene', kw: ['健身', '跑步', '动感'], artists: ["周杰伦", "林俊杰", "邓紫棋", "蔡依林", "王心凌", "张韶涵", "潘玮柏", "五月天", "八三夭", "告五人", "大张伟", "凤凰传奇", "汪苏泷", "许嵩", "徐良", "张杰", "周深", "队长", "颜人中"] },
  { id: 'shower', label: '洗澡', group: 'scene', kw: ['洗澡', '欢快流行'], artists: ["周杰伦", "孙燕姿", "蔡依林", "王心凌", "张韶涵", "邓紫棋", "大张伟", "凤凰传奇", "五月天", "告五人", "旺福", "徐良", "汪苏泷", "许嵩", "周深", "毛不易", "刘惜君", "张远", "陆虎", "王栎鑫"], fit: ["爱", "快乐", "开心", "笑", "甜", "阳光", "夏天", "一起", "喜欢", "告白", "青春", "未来", "希望", "元气", "活力", "欢快", "乐"] },
  { id: 'commute', label: '通勤必听', group: 'scene', kw: ['通勤', '路上', '流行'], artists: ["周杰伦", "林俊杰", "陈奕迅", "薛之谦", "李荣浩", "邓紫棋", "孙燕姿", "梁静茹", "蔡依林", "王心凌", "张韶涵", "田馥甄", "蔡健雅", "戴佩妮", "徐佳莹", "毛不易", "汪苏泷", "许嵩", "五月天", "告五人"] },
  { id: 'cleaning', label: '打扫', group: 'scene', kw: ['打扫', '轻快', '活力'], artists: ["周杰伦", "孙燕姿", "蔡依林", "王心凌", "张韶涵", "邓紫棋", "大张伟", "凤凰传奇", "五月天", "告五人", "旺福", "徐良", "汪苏泷", "许嵩", "周深", "毛不易", "刘惜君", "张远", "陆虎", "王栎鑫"], fit: ["快乐", "开心", "笑", "阳光", "夏天", "一起", "元气", "活力", "欢快", "轻快", "乐", "爱"] },
  { id: 'library', label: '图书馆', group: 'scene', kw: ['学习', '专注', '纯音乐'], artists: ["班得瑞", "久石让", "坂本龙一", "理查德·克莱德曼", "林海", "石进", "羽肿", "岸部真明", "押尾光太郎", "陈致逸", "HOYO-MiX", "莫扎特", "巴赫", "肖邦", "德彪西", "舒伯特", "雅尼", "恩雅", "神秘园", "宗次郎"] },
  { id: 'gaming', label: '打游戏', group: 'scene', kw: ['游戏', '战歌', '燃曲'], artists: ["周杰伦", "林俊杰", "邓紫棋", "五月天", "八三夭", "告五人", "汪苏泷", "许嵩", "张杰", "潘玮柏", "王力宏", "陶喆", "蔡依林", "王心凌", "张韶涵", "大张伟", "凤凰传奇", "队长", "颜人中"] },
  { id: 'driving', label: '驾车', group: 'scene', kw: ['驾车', '公路', '摇滚'], artists: ["周杰伦", "林俊杰", "陈奕迅", "张学友", "王力宏", "陶喆", "五月天", "八三夭", "许巍", "汪峰", "朴树", "李健", "赵雷", "宋冬野", "告五人", "痛仰", "新裤子", "逃跑计划", "万能青年旅店", "凤凰传奇"] },
  { id: 'wakeup', label: '起床', group: 'scene', kw: ['清晨', '起床', '活力'], artists: ["周杰伦", "孙燕姿", "蔡依林", "王心凌", "张韶涵", "邓紫棋", "大张伟", "凤凰传奇", "五月天", "告五人", "旺福", "徐良", "汪苏泷", "许嵩", "周深", "毛不易", "刘惜君", "张远", "陆虎", "王栎鑫"], fit: ["清晨", "早", "阳光", "醒", "快乐", "开心", "笑", "元气", "活力", "未来", "希望", "青春", "夏天", "一起", "向前", "飞"] },
  { id: 'travel', label: '旅行', group: 'scene', kw: ['旅行', '风景', '轻快'], artists: ["许巍", "汪峰", "朴树", "李健", "赵雷", "宋冬野", "马頔", "好妹妹", "房东的猫", "陈粒", "告五人", "五月天", "逃跑计划", "痛仰", "新裤子", "万能青年旅店", "周杰伦", "孙燕姿", "梁静茹", "田馥甄"], fit: ["旅行", "远方", "路", "海", "山", "风", "自由", "出发", "走", "天空", "云", "阳光", "世界", "风景", "流浪"] },
  { id: 'seaside', label: '海边', group: 'scene', kw: ['海边', '夏日', '清新'], artists: ["周杰伦", "孙燕姿", "梁静茹", "田馥甄", "徐佳莹", "陈粒", "房东的猫", "告五人", "落日飞车", "椅子乐团", "傻子与白痴", "郭顶", "岑宁儿", "魏如萱", "夏日入侵企画", "棱镜", "橘子海", "新裤子", "五月天"], fit: ["海", "夏", "浪", "风", "蓝", "阳光", "沙滩", "潮", "岛", "晴", "浪花", "海边"] },
  { id: 'rainy', label: '雨天', group: 'scene', kw: ['雨天', '下雨', '忧郁'], artists: ["周杰伦", "林俊杰", "陈奕迅", "薛之谦", "李荣浩", "邓紫棋", "毛不易", "孙燕姿", "梁静茹", "田馥甄", "蔡健雅", "戴佩妮", "徐佳莹", "郁可唯", "张碧晨", "汪苏泷", "许嵩", "刘惜君", "陈粒", "房东的猫"], fit: ["雨", "夜", "窗", "潮湿", "泪", "想", "念", "安静", "慢", "孤单", "寂寞", "回忆", "风", "等"] },
  { id: 'kids', label: '儿歌', group: 'scene', kw: ['儿歌', '童谣', '亲子'], artists: ["宝宝巴士", "贝乐虎", "儿歌多多", "兔小贝", "碰碰狐", "巴塔木儿歌", "巧虎", "洪恩儿歌", "小伴龙", "智慧树", "鞠萍", "董浩", "月亮姐姐", "红果果", "绿泡泡", "金龟子", "小鹿姐姐"], terms: ["儿歌", "童谣", "亲子"] },
  { id: 'ktv', label: 'KTV 必点', group: 'scene', kw: ['KTV', '必点', '经典'], artists: ["周杰伦", "林俊杰", "陈奕迅", "张学友", "王力宏", "陶喆", "邓紫棋", "孙燕姿", "梁静茹", "蔡依林", "王心凌", "张韶涵", "田馥甄", "蔡健雅", "戴佩妮", "徐佳莹", "毛不易", "汪苏泷", "许嵩", "凤凰传奇"] },
  { id: 'oldies', label: '怀旧老歌', group: 'scene', kw: ['怀旧', '经典老歌', '金曲'], artists: ["邓丽君", "张学友", "刘德华", "王菲", "张国荣", "梅艳芳", "谭咏麟", "陈百强", "Beyond", "罗大佑", "李宗盛", "周华健", "任贤齐", "张信哲", "张雨生", "林忆莲", "孟庭苇", "齐秦", "王杰", "草蜢"] },
  // 曲风语言
  { id: 'dj', label: 'DJ 模式', group: 'style', kw: ['DJ', '劲爆', '舞曲'], artists: ["凤凰传奇", "大张伟", "蔡依林", "王心凌", "张韶涵", "邓紫棋", "潘玮柏", "周杰伦", "林俊杰", "五月天", "八三夭", "告五人", "汪苏泷", "许嵩", "徐良", "队长", "颜人中", "Alan Walker", "Avicii", "Marshmello", "The Chainsmokers", "David Guetta", "Calvin Harris", "Tiësto", "Martin Garrix", "Zedd", "Kygo", "DJ Snake", "Robin Schulz", "Imanbek"], allowRemix: true },
  { id: 'douyin', label: '抖音漫游', group: 'style', kw: ['抖音', '热门', '爆款'], artists: ["邓紫棋", "周杰伦", "林俊杰", "薛之谦", "队长", "颜人中", "程响", "王靖雯", "海来阿木", "房东的猫", "告五人", "张远", "陆虎", "苏醒", "王栎鑫", "毛不易", "周深", "单依纯", "希林娜依高", "王心凌", "张韶涵", "徐良", "汪苏泷", "许嵩", "蓝心羽", "阿YueYue", "叶炫清", "买辣椒也用券", "任然", "庄心妍", "半吨兄弟", "刘宇宁"] },
  { id: 'edm', label: '电音', group: 'style', kw: ['电音', 'EDM', '电子'], artists: ["Alan Walker", "Avicii", "Marshmello", "The Chainsmokers", "David Guetta", "Calvin Harris", "Tiësto", "Martin Garrix", "Zedd", "Kygo", "DJ Snake", "Robin Schulz", "Imanbek", "Illenium", "Gryffin", "ODESZA", "Flume", "Madeon", "Porter Robinson", "San Holo", "Seven Lions", "Armin van Buuren", "Hardwell", "Afrojack", "Steve Aoki", "Lost Frequencies", "徐梦圆"], allowRemix: true },
  { id: 'guofeng', label: '国风', group: 'style', kw: ['国风', '古风', '中国风'], artists: ["周杰伦", "许嵩", "音阙诗听", "等什么君", "邓寓君", "李玉刚", "凤凰传奇", "银临", "河图", "花粥", "陈粒", "霍尊", "周深", "张靓颖", "谭维维", "萨顶顶", "董贞", "刘珂矣", "半阳", "小曲儿", "排骨教主", "玄觞", "萧忆情", "叶洛洛"] },
  { id: 'cantonese', label: '粤语', group: 'style', kw: ['粤语', '港乐', '粤语经典'], artists: ["陈奕迅", "张学友", "Beyond", "刘德华", "李克勤", "容祖儿", "杨千嬅", "Twins", "谢霆锋", "王菲", "张国荣", "梅艳芳", "谭咏麟", "林峯", "卫兰", "郑秀文", "古巨基", "侧田", "周柏豪", "Dear Jane", "陈柏宇", "洪嘉豪", "林奕匡", "吴业坤", "许廷铿"] },
  { id: 'western', label: '欧美', group: 'style', kw: ['欧美', '英文歌', '英文流行'], artists: ["Taylor Swift", "Ed Sheeran", "Adele", "Bruno Mars", "Justin Bieber", "Coldplay", "Maroon 5", "Billie Eilish", "The Weeknd", "Ariana Grande", "Selena Gomez", "Rihanna", "Lady Gaga", "Katy Perry", "One Direction", "Charlie Puth", "Shawn Mendes", "Dua Lipa", "Post Malone", "Olivia Rodrigo", "Harry Styles", "Sam Smith", "Miley Cyrus", "Demi Lovato", "Imagine Dragons", "OneRepublic", "Avril Lavigne", "Beyoncé"] },
  { id: 'rap', label: '说唱', group: 'style', kw: ['说唱', 'Rap', '嘻哈'], artists: ["周杰伦", "潘玮柏", "王力宏", "陶喆", "GAI周延", "宝石Gem", "艾热", "那吾克热", "满舒克", "Tizzy T", "法老", "杨和苏", "早安", "功夫胖", "派克特", "艾福杰尼", "黄旭", "热狗", "顽童MJ116", "蛋堡", "王以太", "刘聪", "马思唯", "KnowKnow", "Higher Brothers", "谢帝", "弹壳", "姜云升", "沙一汀", "Capper", "Eminem", "Dr. Dre", "Snoop Dogg", "2Pac", "The Notorious B.I.G.", "Jay-Z", "Kendrick Lamar", "Drake", "J. Cole", "Travis Scott", "Lil Nas X", "Nicki Minaj"] },
  { id: 'lightmusic', label: '轻音乐', group: 'style', kw: ['轻音乐', '钢琴', '纯音乐'], artists: ["久石让", "坂本龙一", "班得瑞", "雅尼", "理查德·克莱德曼", "林海", "石进", "陈致逸", "HOYO-MiX", "羽肿", "三亩地", "岸部真明", "押尾光太郎", "宗次郎", "喜多郎", "神秘园", "恩雅", "乔治·温斯顿", "凯文·科恩", "马克西姆"] },
  { id: 'rock', label: '摇滚', group: 'style', kw: ['摇滚', 'Rock', '乐队'], artists: ["五月天", "八三夭", "告五人", "痛仰", "新裤子", "逃跑计划", "万能青年旅店", "许巍", "汪峰", "朴树", "郑钧", "唐朝", "黑豹", "窦唯", "崔健", "谢天笑", "二手玫瑰", "刺猬", "霓虹花园", "康姆士", "Linkin Park", "Green Day", "Nirvana", "Queen", "Guns N' Roses", "Bon Jovi", "AC/DC", "Foo Fighters", "Red Hot Chili Peppers", "Radiohead", "Coldplay", "Imagine Dragons", "OneRepublic"] },
  { id: 'rnb', label: 'R&B', group: 'style', kw: ['R&B', '节奏布鲁斯', '慢板'], artists: ["陶喆", "王力宏", "周杰伦", "林俊杰", "陈奕迅", "方大同", "曹格", "李玖哲", "萧敬腾", "林宥嘉", "邓紫棋", "蔡健雅", "徐佳莹", "袁娅维", "张碧晨", "单依纯", "余佳运", "颜人中", "队长", "Usher", "Chris Brown", "The Weeknd", "Frank Ocean", "SZA", "H.E.R.", "Daniel Caesar", "Giveon", "Bruno Mars", "Ne-Yo", "Craig David", "Beyoncé", "Alicia Keys", "John Legend", "Miguel", "Jhené Aiko", "Kehlani", "Brent Faiyaz", "Steve Lacy"] },
  { id: 'folk', label: '民谣', group: 'style', kw: ['民谣', '吉他', '校园'], artists: ["李健", "朴树", "赵雷", "宋冬野", "马頔", "好妹妹", "房东的猫", "陈粒", "郭顶", "许巍", "汪峰", "老狼", "高晓松", "叶蓓", "水木年华", "小娟&山谷里的居民", "丢火车", "麻园诗人", "五条人", "万能青年旅店", "痛仰", "周深", "毛不易"] },
  { id: 'sweetvoice', label: '甜美女声', group: 'style', kw: ['甜美女声', '女声', '温柔女声'], artists: ["王心凌", "张韶涵", "孙燕姿", "梁静茹", "田馥甄", "蔡依林", "邓紫棋", "徐佳莹", "郁可唯", "张碧晨", "周深", "单依纯", "希林娜依高", "刘惜君", "金莎", "张含韵", "杨丞琳", "郭静", "卓文萱", "陈绮贞", "戴佩妮", "蔡健雅"] },
  { id: 'kpop', label: 'K-pop', group: 'style', kw: ['KPOP', '韩语', '韩流'], artists: ["BLACKPINK", "BTS", "TWICE", "EXO", "SEVENTEEN", "Stray Kids", "aespa", "IVE", "NewJeans", "LE SSERAFIM", "ITZY", "(G)I-DLE", "Red Velvet", "MAMAMOO", "IU", "Taeyeon", "Zico", "PSY", "BIGBANG", "2NE1", "Girls' Generation", "SHINee", "NCT", "ENHYPEN", "TOMORROW X TOGETHER", "ATEEZ", "Jung Kook", "Jimin", "Jisoo", "Lisa", "Rosé", "Jennie"] },
  { id: 'japanese', label: '日语', group: 'style', kw: ['日语', 'J-Pop', '动漫'], artists: ["米津玄师", "YOASOBI", "RADWIMPS", "宇多田光", "仓木麻衣", "坂井泉水", "ZARD", "久石让", "坂本龙一", "星野源", "菅田将晖", "あいみょん", "Official髭男dism", "King Gnu", "ヨルシカ", "椎名林檎", "东京事变", "中岛美嘉", "滨崎步", "安室奈美惠", "岚", "乃木坂46", "花泽香菜", "水树奈奈", "LiSA", "Aimer", "泽野弘之", "和田光司", "高桥洋子", "美依礼芽"] },
  { id: 'country', label: '乡村', group: 'style', kw: ['乡村', 'Country', '民谣'], artists: ["Luke Combs", "Morgan Wallen", "Chris Stapleton", "Blake Shelton", "Thomas Rhett", "Florida Georgia Line", "Tim McGraw", "Faith Hill", "Shania Twain", "Carrie Underwood", "Miranda Lambert", "Kacey Musgraves", "Dolly Parton", "Johnny Cash", "Willie Nelson", "Kenny Rogers", "Taylor Swift", "Keith Urban", "Brad Paisley", "Jason Aldean", "Old Dominion", "Zac Brown Band", "Lady A", "Little Big Town", "The Chicks", "John Denver", "Eagles", "Creedence Clearwater Revival"] },
  { id: 'classical', label: '古典', group: 'style', kw: ['古典', '交响', '名曲'], artists: ["贝多芬", "莫扎特", "肖邦", "柴可夫斯基", "巴赫", "德彪西", "舒伯特", "勃拉姆斯", "李斯特", "瓦格纳", "威尔第", "帕格尼尼", "久石让", "坂本龙一", "理查德·克莱德曼", "郎朗", "李云迪", "马友友", "维也纳爱乐", "柏林爱乐", "伦敦爱乐", "皇家爱乐", "德累斯顿交响", "古斯塔夫·马勒", "拉赫玛尼诺夫", "德沃夏克", "西贝柳斯", "门德尔松", "舒曼", "维瓦尔第"] },
 ];

// v1.2.0：各频道对应的公开热门歌单检索词（优先用主题词搜歌单，再严格匹配回本机曲库；失败时回退精选歌手池）
const NET_QUERIES = {
  chill: ['放松', '慵懒', '轻音乐'],
  emo: ['失恋', '伤感', 'emo'],
  sleep: ['助眠', '睡眠', '催眠'],
  happy: ['快乐歌曲', '欢快', '元气'],
  lucky: ['好运', '喜庆', '新年'],
  healing: ['治愈', '温柔', '温暖'],
  romantic: ['浪漫情歌', '甜歌', '告白'],
  buddha: ['佛系', '禅意', '静心'],
  night: ['夜晚', '晚安', '深夜'],
  pub: ['小酒馆', '爵士', '微醺'],
  slow08: ['抒情慢歌', '慢歌', '降速'],
  heartbreak: ['失恋', '分手', '心碎'],
  tangping: ['慵懒', '躺平', '佛系'],
  mofish: ['摸鱼', '轻松', '轻音乐'],
  fitness: ['健身', '跑步', '运动'],
  shower: ['洗澡', '欢快', '元气'],
  commute: ['通勤', '流行', '路上'],
  cleaning: ['打扫', '轻快', '活力'],
  library: ['图书馆', '学习', '专注'],
  gaming: ['游戏战歌', '战歌', '燃'],
  driving: ['驾车', '公路', '开车'],
  wakeup: ['清晨', '早安', '起床'],
  travel: ['旅行', '出发', '公路旅行'],
  seaside: ['海边', '夏日', '清新'],
  rainy: ['雨天', '下雨', '雨'],
  kids: ['儿歌', '童谣', '儿童'],
  ktv: ['KTV必点', 'KTV', '经典'],
  oldies: ['怀旧老歌', '经典老歌', '怀旧'],
  dj: ['DJ', '舞曲', '劲爆'],
  douyin: ['抖音热门', '抖音', '爆款'],
  edm: ['电音', 'EDM', '电子音乐'],
  guofeng: ['国风', '古风', '中国风'],
  cantonese: ['粤语', '港乐', '粤语经典'],
  western: ['欧美', '英文歌', '英文流行'],
  rap: ['说唱', '嘻哈', 'Rap'],
  lightmusic: ['轻音乐', '钢琴', '纯音乐'],
  rock: ['摇滚', '乐队', 'Rock'],
  rnb: ['R&B', '节奏布鲁斯'],
  folk: ['民谣', '吉他', '校园民谣'],
  sweetvoice: ['甜美女声', '女声', '甜美'],
  kpop: ['K-pop', '韩流', '韩语'],
  japanese: ['日语', 'J-pop', '日系'],
  country: ['乡村音乐', 'Country', '乡村'],
  classical: ['古典音乐', '古典', '钢琴曲'],
};

const STORAGE_KEY = 'lastGenre';
const STORAGE_ROUND = 'round.v1';
const STORAGE_RECENT = 'recent.v1';
const STORAGE_MODE = 'mode.v1';
const STORAGE_SESSION = 'session.v2';
const STORAGE_DISLIKE = 'dislike.v1';
const STORAGE_SLEEP = 'sleep.v1';
const GLOBAL_DISPOSE_KEY = '__meluneGenreRadioHotDispose_v1';
const LIVE_INSTANCE_KEY = '__meluneGenreRadioLive_v3';
const NET_API_BASE = 'https://music.163.com';
const NET_CACHE_MS = 6 * 60 * 60 * 1000;
const NET_SEARCH_LIMIT = 12;
const NET_TRACK_BATCH = 50;
const CURATED_POOL_TARGET = 150; // 单轮最多映射 150 首精选歌单曲目，最终仍只取 120 首

// 三档听歌模式：默认均衡 / 熟悉热门熟知为主 / 新鲜优先冷门新曲与陌生发现
const MODE_META = {
  default: {
    label: '默认',
    desc: '热门流行与新歌均衡搭配',
    tip: '已切换默认模式：精选歌手热门曲均衡穿插',
  },
  familiar: {
    label: '熟悉',
    desc: '热门熟知曲目为主，少放冷门',
    tip: '已切换熟悉模式：精选歌手最热曲目为主',
  },
  fresh: {
    label: '新鲜',
    desc: '优先冷门新曲与陌生发现',
    tip: '已切换新鲜模式：精选歌手较冷门曲目优先',
  },
};

const POOL_TARGET = 120; // 一轮入队 120 首；播完自动再补 120 首，无限叠加
const POOL_CACHE_MS = 10 * 60 * 1000;
const PERSIST_CAP = 5000; // 本机留存的已推曲目上限；内存会话内不裁剪，保证同轮/跨轮都不重复
const PAGE_SIZE = 30;
const PAGES_PER_KW = 3; // 兼容旧常量；v1.1.2 实际按模式页序最多翻到第 16 页
const MAX_SEARCH_PAGES = 16;
const MAX_SEARCH_REQUESTS = 80; // 主关键词最多 16 页 + 兜底关键词 6 页；正常频道几波就会提前停止
const CONCURRENCY = 6;
const TICK_MS = 4000;

// ---- 颜色工具 ----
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
  m = c.match(/^#([0-9a-f]{8})$/i);
  if (m) {
    const n = parseInt(m[1].slice(0, 6), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  m = c.match(/rgba?\(\s*([0-9.]+)[,\s]+([0-9.]+)[,\s]+([0-9.]+)/i);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  return null;
}

function mixRgb(a, b, t) {
  return [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t));
}

function luminance(rgb) {
  const f = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]);
}

function toHex(rgb) {
  return '#' + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
}

// 每次 render 都重新读：封面取色（--accent）和深浅类名（.dark）都会随播放 / 设置变化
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
  const acc = parseRgb(accent) || [91, 141, 239];
  // 图标在强调色块上的颜色：强调色偏亮时用深墨色，偏暗时用近白色，保证对比
  const onAccent = luminance(acc) > 0.55 ? [15, 23, 42] : [255, 255, 255];
  return {
    dark,
    accentHex: toHex(acc),
    accentRingHex: toHex(dark ? mixRgb(acc, [255, 255, 255], 0.18) : mixRgb(acc, [15, 23, 42], 0.06)),
    onAccentHex: toHex(onAccent),
    savedFillOpacity: dark ? 0.16 : 0.12,
    idleGlyphHex: dark ? '#C9CDD6' : '#4A4F58',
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

// 保留宿主 Song 的完整字段：albumId / mixSongId 缺失会导致取流失败或降质
function normalizeSong(song) {
  if (!song || typeof song !== 'object') return null;
  const hash = String(song.hash || '');
  const id = String(song.id || hash || '');
  const title = String(song.title || '');
  if (!hash && !id) return null;
  if (!title) return null;
  return {
    ...song,
    id,
    hash,
    title,
    artist: String(song.artist || ''),
    album: String(song.album || ''),
    duration: Number(song.duration || 0) || 0,
    coverUrl: String(song.coverUrl || ''),
  };
}

// 内嵌线性图标（SVG data-URI）：active 实心强调色块 / paused 强调色描边环 / saved 浅填充 / idle 纯线
function buildIconUri(inner, state, palette) {
  let stroke = palette.idleGlyphHex;
  let bg = '';
  if (state === 'active') {
    stroke = palette.onAccentHex;
    bg =
      `<rect x="1" y="1" width="22" height="22" rx="7" fill="${palette.accentHex}" stroke="none"/>`;
  } else if (state === 'paused') {
    stroke = palette.accentRingHex;
    bg =
      `<rect x="2" y="2" width="20" height="20" rx="6" fill="none" stroke="${palette.accentRingHex}" stroke-width="1.6" stroke-opacity="0.9"/>`;
  } else if (state === 'saved') {
    stroke = palette.accentRingHex;
    bg =
      `<rect x="1" y="1" width="22" height="22" rx="7" fill="${palette.accentHex}" fill-opacity="${palette.savedFillOpacity}" stroke="${palette.accentRingHex}" stroke-width="1.4" stroke-opacity="0.55"/>`;
  }
  const glyph =
    `<g stroke="${stroke}" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round" ` +
    'transform="translate(12 12) scale(0.74) translate(-12 -12)">' +
    inner +
    '</g>';
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">' + bg + glyph + '</svg>';
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function tokensOf(genre) {
  const out = new Set();
  [genre.label, ...(genre.kw || [])].forEach((raw) => {
    const s = String(raw || '').trim();
    if (!s) return;
    out.add(s.toLowerCase());
    s.split(/[\s/·]+/).forEach((part) => {
      const p = part.trim().toLowerCase();
      if (p.length >= 2) out.add(p);
    });
    // 中文短语取前两个字做宽松匹配（例如「深夜伤感」→「深夜」）
    const han = s.replace(/[^\u4e00-\u9fa5]/g, '');
    if (han.length >= 3) out.add(han.slice(0, 2));
  });
  return [...out];
}

function songText(song) {
  return `${song.title || ''} ${song.artist || ''} ${song.album || ''}`.toLowerCase();
}

// 诊断展示用的时钟（HH:mm:ss），不依赖宿主本地化
function formatClock(ts) {
  const d = new Date(Number(ts) || 0);
  if (Number.isNaN(d.getTime())) return '--:--';
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

let moduleDispose = null;
// 旧版本遗留的全局槽位：升级到 v1.3.0 时一并清理，避免旧版实例残留
const LEGACY_LIVE_KEYS = ['__meluneGenreRadioLive_v2', '__meluneGenreRadioLive_v1'];
const LEGACY_DISPOSE_KEYS = ['__meluneGenreRadioHotDispose_v0'];
const GEN_COUNTER_KEY = '__meluneGenreRadioGen_v1';
// 热更新同步交接槽：宿主先 teardown 旧实例、再 setup 新实例时，新实例仍能同步拿到最新 session.v2 快照
const HANDOFF_KEY = '__meluneGenreRadioHandoff_v1';

// 强杀任意版本实例登记的定时器（兼容新版 Map 与旧版 Set 两种结构）
function killTimerStore(timers) {
  if (!timers || typeof timers.forEach !== 'function') return;
  try {
    timers.forEach((value, key) => {
      const meta = value && typeof value === 'object' ? value : null;
      const id = meta && 'id' in meta ? meta.id : key !== undefined ? key : value;
      try { clearTimeout(id); } catch (err) { /* ignore */ }
      try { clearInterval(id); } catch (err) { /* ignore */ }
      if (meta && typeof meta.resolve === 'function') {
        try { meta.resolve(); } catch (err) { /* ignore */ }
      }
    });
    if (typeof timers.clear === 'function') timers.clear();
  } catch (err) {
    // ignore
  }
}

// 销毁旧实例：先拿同步快照 → 调旧 dispose → 再对定时器 / 清理函数做二次兜底清扫
function neutralizeInstance(inst, reason) {
  if (!inst) return null;
  let snap = null;
  try {
    if (typeof inst.takeSnapshot === 'function') snap = inst.takeSnapshot();
    else if (inst.snapshot && typeof inst.snapshot === 'object') snap = inst.snapshot;
  } catch (err) {
    snap = null;
  }
  try {
    if (typeof inst.dispose === 'function') inst.dispose(reason || 'superseded');
  } catch (err) {
    // ignore
  }
  killTimerStore(inst.timers);
  try {
    if (inst.cleanups && typeof inst.cleanups.forEach === 'function') {
      inst.cleanups.forEach((fn) => {
        try { if (typeof fn === 'function') fn(); } catch (err) { /* ignore */ }
      });
      if (typeof inst.cleanups.clear === 'function') inst.cleanups.clear();
    }
  } catch (err) {
    // ignore
  }
  return snap && typeof snap === 'object' ? snap : null;
}

module.exports = defineMelunePlugin({
  async setup(ctx) {
    // ---- v1.3.0 热更新 / 重载自愈：全局实例注册表 LIVE_INSTANCE_KEY + 代际校验 + 统一计时器回收 ----
    // 无论宿主是否调用旧 teardown：新实例第一步就同步销毁上一份代码的旧实例（旧定时器 / 旧回调 / 旧全局清理槽），
    // 并先把旧实例的 session.v2 快照同步接过来再走异步存储，避免新旧实例并存抢播放队列。
    const g = typeof globalThis !== 'undefined' ? globalThis : {};
    let carriedSnapshot = null;
    let handoffUsed = false;
    let prevInstanceFound = false;
    let generation = 1;
    try {
      const prevLive = g[LIVE_INSTANCE_KEY];
      prevInstanceFound = Boolean(prevLive);
      if (prevLive && prevLive.trackHandler && ctx.player && typeof ctx.player.offTrackChange === 'function') {
        try { ctx.player.offTrackChange(prevLive.trackHandler); } catch (err) { /* ignore */ }
      }
      carriedSnapshot = neutralizeInstance(prevLive, 'superseded');
      if (!carriedSnapshot) {
        // 宿主走正常热更新流程时，旧实例的 teardown 已先执行并清掉 LIVE_INSTANCE_KEY：从交接槽同步取快照
        const handoff = g[HANDOFF_KEY];
        if (handoff && handoff.snapshot && Number(handoff.at) && Date.now() - Number(handoff.at) < 30000) {
          carriedSnapshot = handoff.snapshot;
          handoffUsed = true;
        }
      }
      try { delete g[HANDOFF_KEY]; } catch (err) { g[HANDOFF_KEY] = null; }
      const prevGlobalDispose = g[GLOBAL_DISPOSE_KEY];
      if (typeof prevGlobalDispose === 'function' && (!prevLive || prevGlobalDispose !== prevLive.dispose)) {
        try { prevGlobalDispose(); } catch (err) { /* ignore */ }
      }
      for (const key of LEGACY_LIVE_KEYS) {
        if (g[key]) {
          neutralizeInstance(g[key], 'legacy');
          try { delete g[key]; } catch (err) { g[key] = null; }
        }
      }
      for (const key of LEGACY_DISPOSE_KEYS) {
        if (typeof g[key] === 'function') {
          try { g[key](); } catch (err) { /* ignore */ }
        }
      }
      generation = (Number(g[GEN_COUNTER_KEY]) || 0) + 1;
      g[GEN_COUNTER_KEY] = generation;
      if (g[LIVE_INSTANCE_KEY] === prevLive) {
        // 旧实例 dispose 时通常已清空；这里再确保不会留下悬空引用
        try { delete g[LIVE_INSTANCE_KEY]; } catch (err) { g[LIVE_INSTANCE_KEY] = null; }
      }
    } catch (err) {
      generation += 1;
    }
    if (moduleDispose) {
      try { moduleDispose('re-setup'); } catch (err) { /* ignore */ }
      moduleDispose = null;
    }

    const lifecycle = {
      key: 'melune-genre-radio',
      generation,
      instanceId: `${Date.now().toString(36)}-${generation}`,
      createdAt: Date.now(),
      alive: true,
      timers: new Map(),
      cleanups: new Set(),
      snapshot: carriedSnapshot || null,
      dispose: null,
      globalDispose: null,
      takeSnapshot: null,
    };
    // 热更新诊断：记录本次启动时旧实例的处理结果，供面板「热更新诊断」查看
    const diag = {
      prevInstanceFound,
      handoffUsed: Boolean(handoffUsed),
      legacyCleaned: 0,
      reclaims: 0,
      lastSnapshotAt: carriedSnapshot && carriedSnapshot.at ? Number(carriedSnapshot.at) : 0,
      lastError: '',
    };

    // ---- 状态 ----
    let savedGenreId = '';
    let playingGenreId = '';
    let playingPaused = false;
    let loadingGenre = '';
    let channelQuery = '';
    let poolTip = '';
    let currentHashes = new Set();
    let nowPlayingLabel = '';
    let switchingRound = false;
    let switchToken = 0;
    let lastQueueCount = 0;
    let queueList = [];
    let queueIndex = 0;
    let sessionSeq = 0;
    let prefetched = null; // { key, genreId, mode, round, songs }
    let prefetchTask = null; // { key, genreId, mode, round, promise }
    let fastWatcherToken = 0;
    let fastNullStreak = 0;
    let retryDelayMs = 2500;
    let poolSourceLabel = '热门歌单';
    let sessionPersistTimer = null;
    let tickTimer = null;
    let fastTimer = null;
    let retryTimer = null;

    const rounds = new Map(); // genreId -> 已推轮次（内存）
    const pools = new Map(); // `genreId:mode:round` -> { at, items, source }
    const poolSourceByGenre = new Map();
    const netPlaylistCache = new Map(); // genreId -> { at, playlists }
    const netPlaylistTracksCache = new Map(); // playlistId -> trackIds
    const netTrackDetailCache = new Map(); // netease song id -> { title, artist }
    let recentHashes = new Set();
    let recentTexts = new Set(); // 标题|歌手 复合键：hash / id 缺失或同源换号时也能去重
    let listenMode = 'default'; // 默认 / 熟悉 / 新鲜
    let dislikedHashes = new Set(); // 「不喜欢」：本轮跳过后，后续建池也过滤
    let dislikedTexts = new Set();
    let sleepUntil = 0; // 睡眠定时截止时间戳；0 表示未开启
    let sleepMode = 'pause'; // pause 到点暂停 / stop 到点停止电台
    let sleepFired = false;
    let disposed = false;

    // 代际校验：只有「全局注册表仍指向本实例 且 代际号未变 且 未被 dispose」才算存活
    function isAlive() {
      if (disposed || !lifecycle.alive) return false;
      try {
        const cur = g ? g[LIVE_INSTANCE_KEY] : null;
        return Boolean(cur && cur === lifecycle && cur.generation === generation && lifecycle.generation === generation);
      } catch (err) {
        return false;
      }
    }

    function runGuarded(fn, label) {
      if (!isAlive()) return;
      try {
        fn();
      } catch (err) {
        try { ctx.log('warn', `${label}异常：${(err && err.message) || err}`); } catch (e) { /* ignore */ }
      }
    }

    // 所有实例级定时器（预取、队尾快检、重试、界面刷新、延迟落盘、等待轮询）统一登记在 lifecycle.timers，dispose 时全部回收
    function clearRegisteredTimer(id) {
      if (!id) return;
      const meta = lifecycle.timers.get(id);
      try { clearTimeout(id); } catch (err) { /* ignore */ }
      try { clearInterval(id); } catch (err) { /* ignore */ }
      lifecycle.timers.delete(id);
      if (meta && typeof meta.resolve === 'function') {
        try { meta.resolve(); } catch (err) { /* ignore */ }
      }
    }
    function instSetTimeout(fn, ms) {
      let id = null;
      id = setTimeout(() => {
        lifecycle.timers.delete(id);
        if (!isAlive()) return;
        runGuarded(fn, '定时任务');
      }, ms);
      lifecycle.timers.set(id, { id, kind: 'timeout', resolve: null });
      return id;
    }
    function instClearTimeout(id) {
      clearRegisteredTimer(id);
    }
    function instSetInterval(fn, ms) {
      let id = null;
      id = setInterval(() => {
        if (!isAlive()) {
          try { clearInterval(id); } catch (err) { /* ignore */ }
          lifecycle.timers.delete(id);
          return;
        }
        runGuarded(fn, '周期任务');
      }, ms);
      lifecycle.timers.set(id, { id, kind: 'interval', resolve: null });
      return id;
    }
    function instClearInterval(id) {
      clearRegisteredTimer(id);
    }
    function instDelay(ms) {
      return new Promise((resolve) => {
        let id = null;
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          resolve();
        };
        id = setTimeout(() => {
          lifecycle.timers.delete(id);
          done();
        }, ms);
        lifecycle.timers.set(id, { id, kind: 'delay', resolve: done });
      });
    }

    function disposeInstance(reason) {
      if (disposed) return;
      try {
        lifecycle.snapshot = snapshotSession();
      } catch (err) {
        lifecycle.snapshot = null;
      }
      const finalSnap = lifecycle.snapshot;
      disposed = true;
      lifecycle.alive = false;
      // 代际立即作废：旧实例已排队的回调 / 异步续写 / onTrackChange 全部自动失效
      lifecycle.generation = -1;
      sessionSeq += 1;
      fastWatcherToken += 1;
      switchToken += 1;
      try {
        lifecycle.timers.forEach((meta, key) => {
          const id = meta && typeof meta === 'object' && 'id' in meta ? meta.id : key;
          try { clearTimeout(id); } catch (err) { /* ignore */ }
          try { clearInterval(id); } catch (err) { /* ignore */ }
          if (meta && typeof meta.resolve === 'function') {
            try { meta.resolve(); } catch (err) { /* ignore */ }
          }
        });
        lifecycle.timers.clear();
      } catch (err) {
        // ignore
      }
      try {
        lifecycle.cleanups.forEach((fn) => {
          try { if (typeof fn === 'function') fn(); } catch (err) { /* ignore */ }
        });
        lifecycle.cleanups.clear();
      } catch (err) {
        // ignore
      }
      try {
        // 只清理属于自己的全局槽位，旧 teardown 若晚到也不会误伤新实例
        if (g && g[LIVE_INSTANCE_KEY] === lifecycle) {
          try { delete g[LIVE_INSTANCE_KEY]; } catch (err) { g[LIVE_INSTANCE_KEY] = null; }
        }
        if (g && g[GLOBAL_DISPOSE_KEY] === lifecycle.globalDispose) {
          try { delete g[GLOBAL_DISPOSE_KEY]; } catch (err) { g[GLOBAL_DISPOSE_KEY] = null; }
        }
        if (g) {
          if (finalSnap) g[HANDOFF_KEY] = { at: Date.now(), snapshot: finalSnap };
          else {
            try { delete g[HANDOFF_KEY]; } catch (err) { g[HANDOFF_KEY] = null; }
          }
        }
      } catch (err) {
        // ignore
      }
      // 兜底落盘：即使宿主不调用 teardown，新实例也已同步取走 takeSnapshot()；这里再写一份到本机存储
      try {
        if (ctx.storage && typeof ctx.storage.set === 'function') {
          if (finalSnap) {
            Promise.resolve(ctx.storage.set(STORAGE_SESSION, finalSnap)).catch(() => {});
          } else if (typeof ctx.storage.remove === 'function') {
            Promise.resolve(ctx.storage.remove(STORAGE_SESSION)).catch(() => {});
          }
        }
      } catch (err) {
        // ignore
      }
    }
    lifecycle.dispose = disposeInstance;
    lifecycle.globalDispose = () => disposeInstance('global-slot');
    lifecycle.takeSnapshot = () => {
      try {
        return snapshotSession() || lifecycle.snapshot || null;
      } catch (err) {
        return lifecycle.snapshot || null;
      }
    };
    moduleDispose = disposeInstance;
    try {
      g[LIVE_INSTANCE_KEY] = lifecycle;
      g[GLOBAL_DISPOSE_KEY] = lifecycle.globalDispose;
    } catch (err) {
      // ignore
    }

    function pushedTextKey(song) {
      return `${String(song.title || '').trim().toLowerCase()}|${String(song.artist || '').trim().toLowerCase()}`;
    }

    const genreById = (id) => GENRES.find((g) => g.id === id) || null;
    const refresh = () => {
      if (ctx.ui && typeof ctx.ui.refreshPanel === 'function') ctx.ui.refreshPanel();
    };
    const toast = (msg, ms) => ctx.ui.toast(msg, ms);

    // ---- 启动恢复 ----
    try {
      const restored = await ctx.storage.get(STORAGE_KEY, '');
      if (!isAlive()) return;
      if (restored && genreById(String(restored))) savedGenreId = String(restored);
    } catch (err) {
      ctx.log('warn', `读取上次频道失败：${(err && err.message) || err}`);
    }
    if (!isAlive()) return;
    try {
      const savedRounds = await ctx.storage.get(STORAGE_ROUND, null);
      if (!isAlive()) return;
      if (savedRounds && typeof savedRounds === 'object') {
        Object.keys(savedRounds).forEach((k) => {
          const n = Number(savedRounds[k]);
          if (Number.isFinite(n) && n > 0) rounds.set(k, n);
        });
      }
    } catch (err) {
      // 忽略
    }
    if (!isAlive()) return;
    try {
      const savedRecent = await ctx.storage.get(STORAGE_RECENT, null);
      if (!isAlive()) return;
      if (Array.isArray(savedRecent)) {
        recentHashes = new Set(savedRecent.map(String));
      } else if (savedRecent && typeof savedRecent === 'object') {
        if (Array.isArray(savedRecent.h)) recentHashes = new Set(savedRecent.h.map(String));
        if (Array.isArray(savedRecent.t)) recentTexts = new Set(savedRecent.t.map(String));
      }
    } catch (err) {
      // 忽略
    }
    if (!isAlive()) return;
    try {
      const savedMode = await ctx.storage.get(STORAGE_MODE, 'default');
      if (!isAlive()) return;
      if (MODE_META[String(savedMode)]) listenMode = String(savedMode);
    } catch (err) {
      // 忽略
    }
    if (!isAlive()) return;
    try {
      const savedDislike = await ctx.storage.get(STORAGE_DISLIKE, null);
      if (!isAlive()) return;
      if (Array.isArray(savedDislike)) dislikedHashes = new Set(savedDislike.map(String));
      else if (savedDislike && typeof savedDislike === 'object') {
        if (Array.isArray(savedDislike.h)) dislikedHashes = new Set(savedDislike.h.map(String));
        if (Array.isArray(savedDislike.t)) dislikedTexts = new Set(savedDislike.t.map(String));
      }
    } catch (err) {
      // 忽略
    }
    if (!isAlive()) return;
    try {
      const savedSleep = await ctx.storage.get(STORAGE_SLEEP, null);
      if (!isAlive()) return;
      if (savedSleep && typeof savedSleep === 'object') {
        sleepMode = savedSleep.mode === 'stop' ? 'stop' : 'pause';
        const until = Number(savedSleep.until) || 0;
        // 只恢复尚未到期的定时，过期的直接丢弃，避免重载后突然暂停
        sleepUntil = until > Date.now() ? until : 0;
      }
    } catch (err) {
      // 忽略
    }

    async function persistGenre(id) {
      if (!isAlive()) return;
      try {
        await ctx.storage.set(STORAGE_KEY, id);
      } catch (err) {
        ctx.log('warn', `记住频道失败：${(err && err.message) || err}`);
      }
    }

    async function persistRounds() {
      if (!isAlive()) return;
      try {
        const obj = {};
        rounds.forEach((v, k) => {
          obj[k] = v;
        });
        if (!isAlive()) return;
        await ctx.storage.set(STORAGE_ROUND, obj);
      } catch (err) {
        // 忽略
      }
    }

    async function rememberPushed(songs) {
      if (!isAlive()) return;
      songs.forEach((s) => {
        if (!s) return;
        const key = String(s.hash || s.id || '');
        if (key) recentHashes.add(key);
        const textKey = pushedTextKey(s);
        if (textKey !== '|') recentTexts.add(textKey);
      });
      // 会话内存不裁剪；仅落盘时按上限裁剪旧条目，避免本机存储无限膨胀
      const hArr = [...recentHashes].slice(-PERSIST_CAP);
      const tArr = [...recentTexts].slice(-PERSIST_CAP);
      if (!isAlive()) return;
      try {
        await ctx.storage.set(STORAGE_RECENT, { h: hArr, t: tArr });
      } catch (err) {
        // 忽略
      }
    }

    async function persistMode() {
      if (!isAlive()) return;
      try {
        await ctx.storage.set(STORAGE_MODE, listenMode);
      } catch (err) {
        ctx.log('warn', `记住听歌模式失败：${(err && err.message) || err}`);
      }
    }

    // ---- 不喜欢：本轮跳过并让后续建池过滤 ----
    async function persistDislike() {
      if (!isAlive()) return;
      try {
        await ctx.storage.set(STORAGE_DISLIKE, {
          h: [...dislikedHashes].slice(-PERSIST_CAP),
          t: [...dislikedTexts].slice(-PERSIST_CAP),
        });
      } catch (err) {
        // 忽略
      }
    }
    function isDisliked(song) {
      if (!song) return false;
      const h = String(song.hash || song.id || '');
      if (h && dislikedHashes.has(h)) return true;
      const t = pushedTextKey(song);
      return t !== '|' && dislikedTexts.has(t);
    }
    function markDisliked(song) {
      if (!song) return;
      const h = String(song.hash || song.id || '');
      if (h) dislikedHashes.add(h);
      const t = pushedTextKey(song);
      if (t !== '|') dislikedTexts.add(t);
      void persistDislike();
    }

    // ---- 睡眠定时：到点暂停或停止，剩余时间随会话快照恢复 ----
    function sleepRemainMs() {
      return sleepUntil > 0 ? Math.max(0, sleepUntil - Date.now()) : 0;
    }
    function sleepLabel() {
      if (!sleepUntil) return '关闭';
      const ms = sleepRemainMs();
      if (ms <= 0) return '即将生效';
      const totalMin = Math.ceil(ms / 60000);
      if (totalMin >= 60) {
        const h = Math.floor(totalMin / 60);
        const m = totalMin % 60;
        return m ? `${h} 小时 ${m} 分后${sleepMode === 'stop' ? '停止' : '暂停'}` : `${h} 小时后${sleepMode === 'stop' ? '停止' : '暂停'}`;
      }
      return `${totalMin} 分钟后${sleepMode === 'stop' ? '停止' : '暂停'}`;
    }
    async function persistSleep() {
      if (!isAlive()) return;
      try {
        await ctx.storage.set(STORAGE_SLEEP, { until: sleepUntil, mode: sleepMode });
      } catch (err) {
        // 忽略
      }
    }
    async function setSleepMinutes(minutes) {
      if (!isAlive()) return;
      const min = Math.floor(Number(minutes) || 0);
      if (!min || min <= 0) {
        sleepUntil = 0;
        sleepFired = false;
        await persistSleep();
        if (!isAlive()) return;
        toast('已关闭睡眠定时');
        refresh();
        return;
      }
      const clamped = Math.min(Math.max(min, 1), 720);
      sleepUntil = Date.now() + clamped * 60000;
      sleepFired = false;
      await persistSleep();
      if (!isAlive()) return;
      schedulePersistSession();
      toast(`睡眠定时：${clamped} 分钟后${sleepMode === 'stop' ? '停止电台' : '暂停播放'}`);
      refresh();
    }
    async function setSleepMode(mode) {
      sleepMode = mode === 'stop' ? 'stop' : 'pause';
      await persistSleep();
      if (!isAlive()) return;
      const mins = sleepUntil ? Math.max(1, Math.round(sleepRemainMs() / 60000)) : 0;
      if (mins) sleepUntil = Date.now() + mins * 60000;
      await persistSleep();
      if (!isAlive()) return;
      schedulePersistSession();
      refresh();
    }
    let sleepBusy = false;
    async function checkSleep() {
      if (!isAlive() || !sleepUntil || sleepFired || sleepBusy) return;
      if (Date.now() < sleepUntil) return;
      sleepBusy = true;
      sleepFired = true;
      const mode = sleepMode;
      sleepUntil = 0;
      try {
        if (mode === 'stop') {
          await stopRadio();
          if (isAlive()) toast('睡眠定时生效：已停止电台', 3000);
        } else if (ctx.player && typeof ctx.player.pause === 'function') {
          await ctx.player.pause();
          if (!isAlive()) return;
          playingPaused = true;
          schedulePersistSession();
          toast('睡眠定时生效：已暂停播放', 3000);
          refresh();
        }
        await persistSleep();
      } catch (err) {
        // 忽略
      } finally {
        sleepBusy = false;
      }
    }

    // ---- 热更新会话快照：让新实例接上正在播放 / 已暂停的频道、模式、轮次、队列与播放状态 ----
    function snapshotSession() {
      if (!playingGenreId || !queueList.length) return null;
      const idx = Math.min(Math.max(0, Number(queueIndex) || 0), queueList.length - 1);
      const cur = queueList[idx];
      return {
        v: 2,
        at: Date.now(),
        genreId: playingGenreId,
        mode: listenMode,
        round: rounds.get(playingGenreId) || 1,
        paused: Boolean(playingPaused),
        index: idx,
        sleep: { until: Number(sleepUntil) || 0, mode: sleepMode },
        nowPlaying: nowPlayingLabel || (cur ? `${cur.title || ''}${cur.artist ? ' · ' + cur.artist : ''}` : ''),
        queue: queueList.slice(0, POOL_TARGET).map((s) => ({
          id: s.id || s.hash || '',
          hash: s.hash || '',
          title: s.title || '',
          artist: s.artist || '',
          album: s.album || '',
          duration: Number(s.duration || 0) || 0,
          coverUrl: s.coverUrl || '',
        })),
      };
    }

    async function persistSession() {
      if (!isAlive()) return;
      try {
        const snap = snapshotSession();
        if (!isAlive()) return;
        if (!snap) {
          try { if (g && g[HANDOFF_KEY]) delete g[HANDOFF_KEY]; } catch (err) { /* ignore */ }
          if (ctx.storage && typeof ctx.storage.remove === 'function') await ctx.storage.remove(STORAGE_SESSION);
          else await ctx.storage.set(STORAGE_SESSION, null);
          return;
        }
        await ctx.storage.set(STORAGE_SESSION, snap);
        diag.lastSnapshotAt = Number(snap.at) || Date.now();
      } catch (err) {
        // 忽略：快照失败不影响播放
      }
    }

    // 播放中切歌 / 暂停恢复时轻量防抖落盘（定时器统一登记，dispose 时回收）
    function schedulePersistSession() {
      if (!isAlive()) return;
      if (sessionPersistTimer) {
        instClearTimeout(sessionPersistTimer);
        sessionPersistTimer = null;
      }
      sessionPersistTimer = instSetTimeout(() => {
        sessionPersistTimer = null;
        if (!isAlive()) return;
        void persistSession();
      }, 260);
    }

    async function restoreSession() {
      if (!isAlive()) return;
      // 同步移交的会话快照必须与存储里的上次频道一致，避免「清理插件数据」后又被内存快照恢复
      if (carriedSnapshot && String(carriedSnapshot.genreId || '') !== savedGenreId) carriedSnapshot = null;
      let snap = carriedSnapshot;
      if (!snap) {
        try {
          snap = await ctx.storage.get(STORAGE_SESSION, null);
        } catch (err) {
          snap = null;
        }
      }
      if (!isAlive() || !snap || typeof snap !== 'object' || !snap.genreId) return;
      try {
        const genre = genreById(String(snap.genreId));
        if (!genre) return;
        const savedQueue = Array.isArray(snap.queue) ? snap.queue.map(normalizeSong).filter(Boolean) : [];
        if (!savedQueue.length) return;
        let cur = null;
        try {
          cur = ctx.player && typeof ctx.player.getCurrentTrack === 'function' ? ctx.player.getCurrentTrack() : null;
        } catch (err) {
          cur = null;
        }
        const curHash = trackHashOf(cur);
        const hashes = new Set(savedQueue.map((s) => String(s.hash || s.id)));
        // 宿主此刻若正在播外部曲目（不在快照队列里），不恢复电台状态，交给正常外部曲目逻辑处理
        if (cur && curHash && !hashes.has(curHash)) return;
        let playing = false;
        try {
          playing = ctx.player && typeof ctx.player.isPlaying === 'function' ? Boolean(ctx.player.isPlaying()) : false;
        } catch (err) {
          playing = false;
        }
        if (MODE_META[String(snap.mode)]) listenMode = String(snap.mode);
        // 睡眠定时随会话快照恢复：只接未到期的一份，避免重载后突然暂停
        if (snap.sleep && typeof snap.sleep === 'object') {
          const until = Number(snap.sleep.until) || 0;
          if (until > Date.now()) {
            sleepUntil = until;
            sleepMode = snap.sleep.mode === 'stop' ? 'stop' : 'pause';
            sleepFired = false;
          }
        }
        queueList = savedQueue.slice(0, POOL_TARGET);
        lastQueueCount = queueList.length;
        currentHashes = hashes;
        playingGenreId = genre.id;
        savedGenreId = genre.id;
        if (curHash && hashes.has(curHash)) {
          queueIndex = Math.max(0, queuePositionOf(cur));
          playingPaused = !playing;
          if (cur && cur.title) nowPlayingLabel = `${cur.title}${cur.artist ? ' · ' + cur.artist : ''}`;
        } else {
          const savedIdx = Number(snap.index);
          queueIndex = Number.isFinite(savedIdx) ? Math.min(Math.max(0, Math.floor(savedIdx)), queueList.length - 1) : 0;
          // 宿主当前没有曲目（刚重载完尚未接上播放器）：按快照恢复暂停态，避免 4s tick 误判队列播完而自动换轮
          playingPaused = snap.paused === true || !playing;
          const fallbackTrack = queueList[queueIndex];
          nowPlayingLabel =
            String(snap.nowPlaying || '') ||
            (fallbackTrack ? `${fallbackTrack.title}${fallbackTrack.artist ? ' · ' + fallbackTrack.artist : ''}` : '');
          if (!playingPaused) {
            // 快照标记播放中但宿主播放器还没接上：先按暂停展示，等宿主状态变化后再校正
            playingPaused = true;
          }
        }
        const savedRound = Number(snap.round);
        if (Number.isFinite(savedRound) && savedRound > 0) {
          rounds.set(genre.id, Math.max(rounds.get(genre.id) || 0, savedRound));
        }
        lifecycle.snapshot = snapshotSession();
      } catch (err) {
        // 忽略：无快照按普通启动处理
      }
    }

    await restoreSession();
    if (!isAlive()) return;

    // ---- 候选池 ----
    async function runLimited(tasks, limit) {
      const results = [];
      let cursor = 0;
      const workers = new Array(Math.min(limit, tasks.length)).fill(0).map(async () => {
        while (cursor < tasks.length) {
          const i = cursor;
          cursor += 1;
          try {
            results[i] = await tasks[i]();
          } catch (err) {
            results[i] = null;
          }
        }
      });
      await Promise.all(workers);
      return results;
    }

    async function searchPage(keyword, page) {
      const res = await ctx.kugou.searchSongs(keyword, page, PAGE_SIZE);
      const list = res && Array.isArray(res.songs) ? res.songs : [];
      return list.map(normalizeSong).filter(Boolean);
    }

    function normalizeMatchText(v) {
      return String(v || '')
        .toLowerCase()
        .replace(/[\s·•・.,，。!！?？'’"“”()（）\[\]【】\-_/／&＆+＋]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    }

    const BAD_TITLE_RE = /(伴奏|消音|卡拉ok|铃声|片段|试听版|抢先听|抢先版|电台版|播客|有声书|有声剧|广播剧|串烧|连播|翻唱|山寨|盗版|demo|剪辑版|女声版|男声版|女生版|男生版|烟嗓版|撕心裂肺|车载|慢摇|教学|讲解|鉴赏|音乐课|现场版|演唱会|live版|清唱|钢琴版|吉他版|纯音乐|八音盒|乐器版|合唱版|戏腔版|抖音版|治愈版|热播版)/i;
    const REMIX_RE = /(dj版|dj remix|remix|舞曲版|夜店版|电音版)/i;

    // 严格匹配：歌手查询必须命中歌手字段；主题/场景词查询必须命中歌名或专辑，杜绝搜索结果的无关条目
    function queryMatchesSong(song, query, kind) {
      const q = normalizeMatchText(query);
      if (!q) return false;
      if (kind === 'artist') {
        const artist = normalizeMatchText(song.artist);
        if (!artist) return false;
        if (artist.includes(q)) return true;
        // 处理「GAI周延」这类中英混排歌手名，避免只匹配到其中一半
        const compactQ = q.replace(/\s+/g, '');
        const compactA = artist.replace(/\s+/g, '');
        return compactA.includes(compactQ);
      }
      const hay = normalizeMatchText(`${song.title || ''} ${song.artist || ''} ${song.album || ''}`);
      return hay.includes(q);
    }

    function isBadQualitySong(song, genre) {
      const text = `${song.title || ''} ${song.album || ''}`.toLowerCase();
      if (song.isGray) return true;
      if (BAD_TITLE_RE.test(text)) return true;
      if (!genre.allowRemix && REMIX_RE.test(text)) return true;
      const dur = Number(song.duration || 0);
      const maxDur = genre.id === 'classical' || genre.id === 'lightmusic' ? 1200 : 600;
      if (dur && (dur < 60 || dur > maxDur)) return true;
      return false;
    }

    function rotate(list, start) {
      const arr = Array.isArray(list) ? list : [];
      if (!arr.length) return [];
      const n = arr.length;
      const s = ((start % n) + n) % n;
      return arr.slice(s).concat(arr.slice(0, s));
    }

    // 三档模式：熟悉只取搜索第 1 页（最热最熟知）；默认取 1-3 页按热度穿插；新鲜从第 2-3 页起（同歌手较冷门但仍在精选池内）
    function modePageOrder(mode) {
      if (mode === 'familiar') return [1];
      if (mode === 'fresh') return [2, 3, 1];
      return [1, 2, 3];
    }

    function interleaveBuckets(entries) {
      const buckets = new Map();
      entries.forEach((e) => {
        const key = e.bucketKey || e.song.id || e.song.hash;
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key).push(e);
      });
      const lists = [...buckets.values()].map((list) => list.sort((a, b) => b.score - a.score));
      lists.sort((a, b) => (b[0] ? b[0].score : 0) - (a[0] ? a[0].score : 0));
      const out = [];
      let cursor = 0;
      let guard = 0;
      while (out.length < entries.length && guard < 2000) {
        guard += 1;
        let added = false;
        for (const list of lists) {
          if (cursor < list.length) {
            out.push(list[cursor]);
            added = true;
          }
        }
        if (!added) break;
        cursor += 1;
      }
      return out;
    }

    async function buildArtistPool(genre, round, mode) {
      const safeMode = mode === 'familiar' || mode === 'fresh' ? mode : 'default';

      const roundNo = Math.max(1, Number(round) || 1);
      const artists = Array.isArray(genre.artists) ? genre.artists.filter(Boolean) : [];
      const terms = Array.isArray(genre.terms) ? genre.terms.filter(Boolean) : [];
      const rotatedArtists = rotate(artists, ((roundNo - 1) * 3) % Math.max(1, artists.length));
      const rotatedTerms = rotate(terms, roundNo - 1);
      const baseQueries = rotatedArtists
        .map((q) => ({ q, kind: 'artist' }))
        .concat(rotatedTerms.map((q) => ({ q, kind: 'term' })));
      if (!baseQueries.length) return [];

      const pageOrder = modePageOrder(safeMode);
      const queries = [];
      // 按页优先展开：先把每位精选歌手的第 1 页热门曲扫一遍，再进入第 2 / 3 页，避免单个歌手占满整轮
      pageOrder.forEach((page, pageIdx) => {
        baseQueries.forEach((bq, qi) => {
          queries.push({ q: bq.q, kind: bq.kind, page, pageRank: pageIdx, qRank: qi });
        });
      });

      const seenHash = new Set();
      const seenText = new Set();
      const entries = [];
      let freshCount = 0;
      let fitCount = 0;

      function addSong(song, meta) {
        if (!song || isBadQualitySong(song, genre)) return false;
        if (!queryMatchesSong(song, meta.q, meta.kind)) return false;
        const hashKey = String(song.hash || song.id || '');
        const textKey = pushedTextKey(song);
        if (hashKey && seenHash.has(hashKey)) return false;
        if (textKey !== '|' && seenText.has(textKey)) return false;
        if (hashKey) seenHash.add(hashKey);
        if (textKey !== '|') seenText.add(textKey);
        const titleLow = normalizeMatchText(song.title);
        const nq = normalizeMatchText(meta.q);
        const fitTokens = Array.isArray(genre.fit)
          ? genre.fit.map((t) => normalizeMatchText(t)).filter((t) => t.length >= 2)
          : [];
        const fitHit = fitTokens.length === 0
          ? true
          : fitTokens.some((t) => titleLow.includes(t) || normalizeMatchText(song.album).includes(t));
        const isNew = !(hashKey && recentHashes.has(hashKey)) && !recentTexts.has(textKey);
        if (isNew) freshCount += 1;
        if (fitHit) fitCount += 1;
        let score = 1200 - meta.page * 150 - meta.index * 2;
        if (meta.kind === 'artist') score += 150;
        if (fitHit && Array.isArray(genre.fit) && genre.fit.length) score += 90;
        if (nq && titleLow.includes(nq)) score += 30;
        if (song.album && !/未知/.test(song.album)) score += 8;
        if (Number(song.duration || 0) >= 120) score += 8;
        entries.push({
          song,
          fresh: isNew,
          fitHit,
          score,
          bucketKey: `${meta.kind}:${meta.q}`,
          page: meta.page,
        });
        return true;
      }

      for (let i = 0; i < queries.length; i += CONCURRENCY) {
        const batch = queries.slice(i, i + CONCURRENCY);
        const results = await runLimited(
          batch.map((q) => () => searchPage(q.q, q.page)),
          CONCURRENCY,
        );
        if (!isAlive()) return [];
        for (let bi = 0; bi < batch.length; bi += 1) {
          (results[bi] || []).forEach((song, idx) =>
            addSong(song, { ...batch[bi], index: idx }),
          );
        }
        const enoughFit = !Array.isArray(genre.fit) || !genre.fit.length || fitCount >= POOL_TARGET * 1.2;
        if (entries.length >= POOL_TARGET * 2.3 && enoughFit && freshCount >= POOL_TARGET && i + CONCURRENCY >= 18) break;
      }

      // 氛围/场景频道优先保留「标题命中氛围词」的曲目；不足 120 时用同歌手精选池补齐，绝不放入池外结果
      let baseEntries = entries;
      if (Array.isArray(genre.fit) && genre.fit.length) {
        const fitEntries = entries.filter((e) => e.fitHit);
        const otherEntries = entries.filter((e) => !e.fitHit);
        baseEntries = fitEntries.length >= POOL_TARGET
          ? fitEntries
          : fitEntries.concat(otherEntries);
      }

      const freshEntries = interleaveBuckets(baseEntries.filter((e) => e.fresh));
      const recycledEntries = interleaveBuckets(baseEntries.filter((e) => !e.fresh));
      return freshEntries.concat(recycledEntries).slice(0, POOL_TARGET).map((e) => e.song);
    }

    // ---- v1.2.0 热门歌单精选池（只读公开主题歌单 → 严格匹配本机曲库） ----
    const NET_HEADERS = {
      'User-Agent':
        'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
      Referer: 'https://music.163.com/',
      Accept: 'application/json, text/plain, */*',
    };

    async function netGetJson(url) {
      if (!isAlive()) return null;
      if (!ctx.network || typeof ctx.network.getJson !== 'function') return null;
      try {
        const res = await ctx.network.getJson(url, NET_HEADERS, 9000);
        return res && typeof res === 'object' ? res : null;
      } catch (err) {
        ctx.log('warn', `精选歌单读取失败：${(err && err.message) || err}`);
        return null;
      }
    }

    function playlistRelevantToQuery(p, query) {
      const q = normalizeMatchText(query);
      if (!q) return true;
      const hay = normalizeMatchText(`${p.name || ''} ${p.description || ''} ${(p.tags || []).join(' ')}`);
      const toks = q.split(' ').filter(Boolean);
      if (!toks.length) return true;
      return toks.some((t) => hay.includes(t));
    }

    async function loadCuratedPlaylists(genre) {
      if (!isAlive()) return [];
      const cached = netPlaylistCache.get(genre.id);
      if (cached && Date.now() - cached.at < NET_CACHE_MS && cached.playlists.length) return cached.playlists;
      const rawQueries = (NET_QUERIES[genre.id] || []).concat(genre.kw || []).filter(Boolean);
      const queries = [];
      const seenQ = new Set();
      rawQueries.forEach((q) => {
        const s = String(q || '').trim();
        if (s && !seenQ.has(s)) {
          seenQ.add(s);
          queries.push(s);
        }
      });
      if (!queries.length) queries.push(String(genre.label || '').trim());
      let rawList = [];
      let matchedQuery = queries[0] || '';
      for (let i = 0; i < Math.min(queries.length, 3); i += 1) {
        if (!isAlive()) return [];
        const q = queries[i];
        const url = `${NET_API_BASE}/api/search/get/web?s=${encodeURIComponent(q)}&type=1000&limit=${NET_SEARCH_LIMIT}&offset=0`;
        const data = await netGetJson(url);
        if (!isAlive()) return [];
        const raw = data && data.result && Array.isArray(data.result.playlists) ? data.result.playlists : [];
        if (raw.length) {
          rawList = raw;
          matchedQuery = q;
          break;
        }
      }
      if (!rawList.length) return [];
      let list = rawList.filter(
        (p) =>
          p &&
          p.id &&
          Number(p.trackCount || 0) >= 12 &&
          Number(p.playCount || 0) >= 3000 &&
          playlistRelevantToQuery(p, matchedQuery),
      );
      if (list.length < 2) {
        list = rawList.filter((p) => p && p.id && Number(p.trackCount || 0) >= 12);
      }
      list = list.sort((a, b) => Number(b.playCount || 0) - Number(a.playCount || 0));
      const picked = [];
      const seenIds = new Set();
      for (const p of list) {
        const id = String(p.id || '');
        if (!id || seenIds.has(id)) continue;
        seenIds.add(id);
        picked.push({
          id,
          name: String(p.name || ''),
          playCount: Number(p.playCount || 0) || 0,
          trackCount: Number(p.trackCount || 0) || 0,
        });
        if (picked.length >= 8) break;
      }
      if (picked.length) netPlaylistCache.set(genre.id, { at: Date.now(), playlists: picked });
      return picked;
    }

    async function loadPlaylistTrackIds(playlistId) {
      const id = String(playlistId || '');
      if (!id) return [];
      if (netPlaylistTracksCache.has(id)) return netPlaylistTracksCache.get(id);
      const data = await netGetJson(`${NET_API_BASE}/api/v6/playlist/detail?id=${encodeURIComponent(id)}`);
      if (!isAlive()) return [];
      const pl = data && data.playlist;
      let ids = [];
      if (pl && Array.isArray(pl.trackIds)) {
        ids = pl.trackIds.map((x) => String((x && (x.id || x)) || '')).filter(Boolean);
      }
      if (!ids.length && pl && Array.isArray(pl.tracks)) {
        ids = pl.tracks.map((t) => String((t && t.id) || '')).filter(Boolean);
      }
      if (ids.length) netPlaylistTracksCache.set(id, ids);
      return ids;
    }

    async function loadNetTrackDetails(ids) {
      const unique = [];
      const seen = new Set();
      (ids || []).forEach((id) => {
        const s = String(id || '');
        if (s && !seen.has(s) && !netTrackDetailCache.has(s)) {
          seen.add(s);
          unique.push(s);
        }
      });
      if (netTrackDetailCache.size > 5000) netTrackDetailCache.clear();
      for (let i = 0; i < unique.length; i += NET_TRACK_BATCH) {
        if (!isAlive()) return [];
        const batch = unique.slice(i, i + NET_TRACK_BATCH);
        const url = `${NET_API_BASE}/api/song/detail?ids=${encodeURIComponent('[' + batch.join(',') + ']')}`;
        const data = await netGetJson(url);
        if (!isAlive()) return [];
        const songs = data && Array.isArray(data.songs) ? data.songs : [];
        songs.forEach((t) => {
          if (!t || !t.id) return;
          const artists = Array.isArray(t.artists) ? t.artists : Array.isArray(t.ar) ? t.ar : [];
          const title = String(t.name || '').trim();
          const artist = artists
            .map((a) => String((a && a.name) || '').trim())
            .filter(Boolean)
            .join(' / ');
          if (title) netTrackDetailCache.set(String(t.id), { title, artist });
        });
      }
      return (ids || []).map((id) => netTrackDetailCache.get(String(id))).filter(Boolean);
    }

    // 歌单曲目 → 本机曲库严格对齐：歌名必须一致 / 高重合，歌手必须命中，避免同名翻唱或无关结果混入
    function scoreCuratedMatch(song, cand) {
      const nt = normalizeMatchText(cand.title);
      const st = normalizeMatchText(song.title);
      if (!nt || !st) return 0;
      let titleScore = 0;
      if (st === nt) {
        titleScore = 100;
      } else {
        const shorter = st.length < nt.length ? st : nt;
        const longer = st.length < nt.length ? nt : st;
        if (shorter.length >= 2 && longer.includes(shorter) && shorter.length / longer.length >= 0.55) {
          titleScore = 68;
        }
      }
      if (!titleScore) return 0;
      const rawParts = String(cand.artist || '')
        .split(/[\/／、,，&]|\sfeat\.?\s|\sft\.?\s/i)
        .map((x) => normalizeMatchText(x))
        .filter(Boolean);
      const sa = normalizeMatchText(song.artist);
      if (!sa || !rawParts.length) return 0;
      let artistScore = 0;
      for (const part of rawParts) {
        if (sa.includes(part)) {
          artistScore = 48;
          break;
        }
        if (sa.length >= 2 && part.includes(sa)) {
          artistScore = 36;
          break;
        }
        const toks = part.split(' ').filter((t) => t.length >= 3);
        if (toks.length >= 2 && toks.every((t) => sa.includes(t))) {
          artistScore = 32;
          break;
        }
      }
      if (!artistScore) return 0;
      return titleScore + artistScore;
    }

    async function mapCuratedCandidates(candidates, genre, target) {
      const out = [];
      const seenH = new Set();
      const seenT = new Set();
      const limit = target || CURATED_POOL_TARGET;
      let cursor = 0;
      while (cursor < candidates.length && out.length < limit && isAlive()) {
        const chunk = candidates.slice(cursor, cursor + 24);
        cursor += 24;
        const results = await runLimited(
          chunk.map((c) => async () => {
            if (!isAlive()) return null;
            const q = `${c.title || ''} ${c.artist || ''}`.trim();
            if (!q) return null;
            try {
              const res = await ctx.kugou.searchSongs(q, 1, 6);
              const list = res && Array.isArray(res.songs) ? res.songs.map(normalizeSong).filter(Boolean) : [];
              let best = null;
              let bestScore = 0;
              for (const s of list) {
                if (isBadQualitySong(s, genre)) continue;
                const sc = scoreCuratedMatch(s, c);
                if (sc > bestScore) {
                  best = s;
                  bestScore = sc;
                }
              }
              return best;
            } catch (err) {
              return null;
            }
          }),
          8,
        );
        if (!isAlive()) return [];
        for (const s of results) {
          if (!s) continue;
          const h = String(s.hash || s.id || '');
          const t = pushedTextKey(s);
          if (h && seenH.has(h)) continue;
          if (t !== '|' && seenT.has(t)) continue;
          if (h) seenH.add(h);
          if (t !== '|') seenT.add(t);
          out.push(s);
        }
      }
      return out;
    }

    async function buildCuratedSongs(genre, roundNo, mode) {
      const playlists = await loadCuratedPlaylists(genre);
      if (!isAlive() || !playlists.length) return [];
      const pickCount = mode === 'familiar' ? 2 : mode === 'fresh' ? 4 : 3;
      const skipCount = mode === 'fresh' ? 1 : 0;
      const chosen = playlists.slice(skipCount, skipCount + pickCount);
      const useList = chosen.length ? chosen : playlists.slice(0, pickCount);
      const idLists = await runLimited(
        useList.map((pl) => () => loadPlaylistTrackIds(pl.id)),
        3,
      );
      if (!isAlive()) return [];
      const streams = [];
      useList.forEach((pl, i) => {
        const ids = idLists[i] || [];
        if (!ids.length) return;
        const span = Math.min(ids.length, 50);
        let start = 0;
        if (mode === 'fresh') {
          start = (Math.min(Math.max(0, ids.length - span), 70) + (roundNo - 1) * 30) % ids.length;
        } else {
          start = ((roundNo - 1) * (mode === 'familiar' ? 18 : 26)) % ids.length;
        }
        const seq = [];
        for (let j = 0; j < span; j += 1) seq.push(ids[(start + j) % ids.length]);
        streams.push(seq);
      });
      if (!streams.length) return [];
      const idOrder = [];
      const seenIds = new Set();
      for (let pos = 0; pos < 50; pos += 1) {
        for (const seq of streams) {
          const id = seq[pos];
          if (id && !seenIds.has(id)) {
            seenIds.add(id);
            idOrder.push(id);
          }
        }
      }
      const details = await loadNetTrackDetails(idOrder);
      if (!isAlive() || !details.length) return [];
      const candidates = [];
      const seenCand = new Set();
      details.forEach((t) => {
        if (!t || !t.title) return;
        const key = `${normalizeMatchText(t.title)}|${normalizeMatchText(t.artist)}`;
        if (seenCand.has(key)) return;
        seenCand.add(key);
        candidates.push(t);
      });
      return mapCuratedCandidates(candidates, genre, CURATED_POOL_TARGET);
    }

    function isRecentSong(song) {
      const h = String((song && (song.hash || song.id)) || '');
      if (h && recentHashes.has(h)) return true;
      const t = pushedTextKey(song || {});
      return t !== '|' && recentTexts.has(t);
    }

    // v1.2.0 总候选池：先取主题热门歌单精选匹配结果，不足 120 再用精选歌手池补齐
    async function buildPool(genre, round, mode) {
      const safeMode = mode === 'familiar' || mode === 'fresh' ? mode : 'default';
      const cacheKey = `${genre.id}:${safeMode}:${round}`;
      const cached = pools.get(cacheKey);
      if (cached && Date.now() - cached.at < POOL_CACHE_MS && cached.items.length >= POOL_TARGET) {
        const usable = cached.items.filter((s) => !isDisliked(s));
        if (usable.length >= POOL_TARGET) return usable;
      }
      const roundNo = Math.max(1, Number(round) || 1);
      let curatedSongs = [];
      try {
        curatedSongs = await buildCuratedSongs(genre, roundNo, safeMode);
      } catch (err) {
        ctx.log('warn', `精选歌单建池失败：${(err && err.message) || err}`);
      }
      if (!isAlive()) return [];
      const merged = [];
      const seenH = new Set();
      const seenT = new Set();
      const pushSong = (song) => {
        if (!song) return false;
        if (isDisliked(song)) return false;
        const h = String(song.hash || song.id || '');
        const t = pushedTextKey(song);
        if (h && seenH.has(h)) return false;
        if (t !== '|' && seenT.has(t)) return false;
        if (h) seenH.add(h);
        if (t !== '|') seenT.add(t);
        merged.push(song);
        return true;
      };
      curatedSongs.forEach(pushSong);
      if (merged.length < POOL_TARGET) {
        let fallback = [];
        try {
          fallback = await buildArtistPool(genre, roundNo, safeMode);
        } catch (err) {
          ctx.log('warn', `精选歌手补池失败：${(err && err.message) || err}`);
        }
        if (!isAlive()) return [];
        fallback.forEach(pushSong);
      }
      if (!merged.length) return [];
      const fresh = [];
      const old = [];
      merged.forEach((s) => {
        if (isRecentSong(s)) old.push(s);
        else fresh.push(s);
      });
      const picked = fresh.concat(old).slice(0, POOL_TARGET);
      const source = curatedSongs.length >= 40 ? '热门歌单' : '精选歌手';
      poolSourceByGenre.set(genre.id, source);
      pools.set(cacheKey, { at: Date.now(), items: picked, source });
      return picked;
    }

    // ---- 播放 ----
    async function waitLoadingIdle(maxMs) {
      const deadline = Date.now() + (maxMs || 15000);
      while (isAlive() && loadingGenre && Date.now() < deadline) {
        await instDelay(120);
        if (!isAlive()) return;
      }
    }

    function queuePositionOf(track) {
      const h = trackHashOf(track);
      if (!h) return -1;
      return queueList.findIndex((s) => String((s && (s.hash || s.id)) || '') === h);
    }

    function prefetchKeyFor(genreId, mode, round) {
      return `${genreId}|${mode}|${round}`;
    }

    function currentNextRound(genreId) {
      return (rounds.get(genreId) || 0) + 1;
    }

    function stopFastWatcher() {
      fastWatcherToken += 1;
      fastNullStreak = 0;
      if (fastTimer) {
        instClearInterval(fastTimer);
        fastTimer = null;
      }
    }

    function clearRetryTimer() {
      if (retryTimer) {
        instClearTimeout(retryTimer);
        retryTimer = null;
      }
    }

    // 后台预取下一轮 120 首：不递增轮次、不改当前队列；只有真正续播时才消费
    function ensureTailPrefetch() {
      if (!playingGenreId) return;
      const genre = genreById(playingGenreId);
      if (!genre) return;
      const mode = listenMode;
      const round = currentNextRound(genre.id);
      const key = prefetchKeyFor(genre.id, mode, round);
      if (prefetched && prefetched.key === key) return;
      if (prefetchTask && prefetchTask.key === key) return;
      const seq = sessionSeq;
      const task = { key, genreId: genre.id, mode, round, promise: null };
      task.promise = buildPool(genre, round, mode)
        .then((songs) => {
          if (prefetchTask === task) prefetchTask = null;
          if (!isAlive() || seq !== sessionSeq || playingGenreId !== genre.id || listenMode !== mode) return;
          if (!Array.isArray(songs) || !songs.length) return;
          prefetched = { key, genreId: genre.id, mode, round, songs: songs.slice(0, POOL_TARGET) };
        })
        .catch((err) => {
          if (prefetchTask === task) prefetchTask = null;
          if (!isAlive()) return;
          ctx.log('warn', `曲风预取下一轮失败：${(err && err.message) || err}`);
        });
      prefetchTask = task;
    }

    // 队尾 250ms 快检：只在本轮最后 3 首启用，播完立刻续上下一轮；平时不增加定时开销
    function startFastWatcher() {
      if (!playingGenreId) return;
      if (fastTimer) return;
      const token = ++fastWatcherToken;
      fastNullStreak = 0;
      fastTimer = instSetInterval(() => {
        if (!isAlive() || token !== fastWatcherToken) return;
        if (!playingGenreId || switchingRound) return;
        if (playingPaused) {
          fastNullStreak = 0;
          return;
        }
        let cur = null;
        let playing = false;
        try {
          cur = ctx.player && typeof ctx.player.getCurrentTrack === 'function' ? ctx.player.getCurrentTrack() : null;
          playing = ctx.player && typeof ctx.player.isPlaying === 'function' ? Boolean(ctx.player.isPlaying()) : false;
        } catch (err) {
          return;
        }
        if (!cur) {
          fastNullStreak += 1;
          // 连续两次（约 500ms）确认已停播再切，避免切歌瞬态 null 误触发断歌；onTrackChange(null) 通道会更快衔接
          if ((fastNullStreak >= 2 && !playing) || fastNullStreak >= 6) {
            stopFastWatcher();
            void handleQueueEnded();
          }
          return;
        }
        fastNullStreak = 0;
        const h = trackHashOf(cur);
        if (h && currentHashes.has(h)) {
          const pos = queuePositionOf(cur);
          if (pos >= 0) queueIndex = pos;
          if (queueIndex >= queueList.length - 3) ensureTailPrefetch();
          else stopFastWatcher();
          return;
        }
        stopFastWatcher();
      }, 250);
    }

    function scheduleRetry(genreId) {
      clearRetryTimer();
      const delay = retryDelayMs;
      retryDelayMs = Math.min(10000, Math.round(retryDelayMs * 1.6));
      retryTimer = instSetTimeout(() => {
        retryTimer = null;
        if (!isAlive() || !playingGenreId || playingGenreId !== genreId || switchingRound) return;
        void handleQueueEnded();
      }, delay);
    }

    // 队列播完：优先直接消费已预取的下一轮 120 首（毫秒级衔接）；没预取到就现场拉取，失败自动重试
    async function handleQueueEnded() {
      if (!isAlive() || !playingGenreId || switchingRound || playingPaused) return;
      const genre = genreById(playingGenreId);
      if (!genre) return;
      const seq = sessionSeq;
      const mode = listenMode;
      try {
        const c = ctx.player && typeof ctx.player.getCurrentTrack === 'function' ? ctx.player.getCurrentTrack() : null;
        if (c) return; // 瞬态 null，已经恢复到下一首，不要换队列
      } catch (err) {
        // 读不到就当结束处理
      }
      switchingRound = true;
      const token = ++switchToken;
      clearRetryTimer();
      try {
        let next = prefetched && prefetched.genreId === genre.id && prefetched.mode === mode ? prefetched : null;
        if (!next && prefetchTask && prefetchTask.genreId === genre.id && prefetchTask.mode === mode) {
          try {
            await prefetchTask.promise;
          } catch (err) {
            // 忽略，下面还有现场构建兜底
          }
          if (prefetched && prefetched.genreId === genre.id && prefetched.mode === mode) next = prefetched;
        }
        if (!isAlive() || seq !== sessionSeq || playingGenreId !== genre.id || listenMode !== mode) return;
        if (!next) {
          const round = currentNextRound(genre.id);
          const songs = await buildPool(genre, round, mode);
          if (!isAlive() || seq !== sessionSeq || playingGenreId !== genre.id || listenMode !== mode) return;
          if (Array.isArray(songs) && songs.length) {
            next = { key: prefetchKeyFor(genre.id, mode, round), genreId: genre.id, mode, round, songs: songs.slice(0, POOL_TARGET) };
          }
        }
        if (!next || !next.songs || !next.songs.length) {
          poolTip = `「${genre.label}」下一轮暂时没拉到曲目，正在自动重试…`;
          refresh();
          scheduleRetry(genre.id);
          return;
        }
        prefetched = null;
        rounds.set(genre.id, Math.max(rounds.get(genre.id) || 0, next.round));
        void persistRounds();
        queueList = next.songs.slice(0, POOL_TARGET);
        queueIndex = 0;
        lastQueueCount = queueList.length;
        currentHashes = new Set(queueList.map((s) => String(s.hash || s.id)));
        await ctx.player.playTracks(queueList, 0);
        if (!isAlive() || seq !== sessionSeq || playingGenreId !== genre.id) return;
        playingPaused = false;
        savedGenreId = genre.id;
        retryDelayMs = 2500;
        poolTip = '';
        await persistGenre(genre.id);
        await rememberPushed(queueList);
        await persistSession();
        if (!isAlive()) return;
        nowPlayingLabel = `${queueList[0].title}${queueList[0].artist ? ' · ' + queueList[0].artist : ''}`;
        refresh();
      } catch (err) {
        if (!isAlive()) return;
        ctx.log('warn', `曲风自动续播失败：${(err && err.message) || err}`);
        if (seq === sessionSeq && playingGenreId === genre.id) scheduleRetry(genre.id);
      } finally {
        if (isAlive() && token === switchToken) switchingRound = false;
      }
    }

    function exitGenreState() {
      if (!isAlive()) return;
      if (!playingGenreId && !queueList.length) return;
      sessionSeq += 1;
      stopFastWatcher();
      clearRetryTimer();
      prefetched = null;
      prefetchTask = null;
      switchingRound = false;
      playingGenreId = '';
      playingPaused = false;
      nowPlayingLabel = '';
      currentHashes = new Set();
      queueList = [];
      queueIndex = 0;
      void persistSession();
      refresh();
    }

    async function playGenre(id) {
      if (!isAlive()) return;
      const genre = genreById(id);
      if (!genre) return;
      if (loadingGenre) {
        if (loadingGenre !== id) toast(`正在加载「${(genreById(loadingGenre) || {}).label || ''}」，稍等一下再点`);
        return;
      }
      if (!ctx.kugou || typeof ctx.kugou.searchSongs !== 'function') {
        toast('当前宿主未开放曲库检索权限');
        return;
      }
      loadingGenre = genre.id;
      poolTip = '';
      sessionSeq += 1;
      const seq = sessionSeq;
      stopFastWatcher();
      clearRetryTimer();
      prefetched = null;
      prefetchTask = null;
      switchingRound = false;
      retryDelayMs = 2500;
      refresh();
      try {
        const round = (rounds.get(genre.id) || 0) + 1;
        rounds.set(genre.id, round);
        void persistRounds();
        const songs = await buildPool(genre, round, listenMode);
        if (!isAlive() || seq !== sessionSeq) return;
        if (!songs.length) {
          poolTip = `「${genre.label}」这一轮没匹配到曲目，再点一次会换关键词与页段重试。`;
          toast(poolTip, 3000);
          return;
        }
        const queue = songs.slice(0, POOL_TARGET);
        queueList = queue;
        queueIndex = 0;
        lastQueueCount = queue.length;
        currentHashes = new Set(queue.map((s) => String(s.hash || s.id)));
        if (!ctx.player || typeof ctx.player.playTracks !== 'function') {
          toast('当前宿主未开放播放控制权限');
          return;
        }
        await ctx.player.playTracks(queue, 0);
        if (!isAlive() || seq !== sessionSeq) return;
        playingGenreId = genre.id;
        playingPaused = false;
        savedGenreId = genre.id;
        nowPlayingLabel = `${queue[0].title}${queue[0].artist ? ' · ' + queue[0].artist : ''}`;
        await persistGenre(genre.id);
        await rememberPushed(queue);
        await persistSession();
        if (!isAlive()) return;
        if (ctx.ui.haptic) ctx.ui.haptic('success');
        toast(`「${genre.label}」已开播 · ${MODE_META[listenMode].label}模式 · 本轮 ${queue.length} 首 · 播完自动无缝续播`);
      } catch (err) {
        if (!isAlive()) return;
        ctx.log('warn', `曲风检索失败：${(err && err.message) || err}`);
        toast('曲目检索失败，请稍后重试');
      } finally {
        if (isAlive()) {
          loadingGenre = '';
          refresh();
        }
      }
    }

    async function stopRadio() {
      if (!isAlive()) return;
      try {
        if (ctx.player && typeof ctx.player.pause === 'function') await ctx.player.pause();
      } catch (err) {
        // 忽略
      }
      if (!isAlive()) return;
      sessionSeq += 1;
      stopFastWatcher();
      clearRetryTimer();
      prefetched = null;
      prefetchTask = null;
      switchingRound = false;
      if (playingGenreId) {
        const g = genreById(playingGenreId);
        savedGenreId = playingGenreId;
        playingGenreId = '';
        playingPaused = false;
        nowPlayingLabel = '';
        await persistGenre(savedGenreId);
        await persistSession();
        if (!isAlive()) return;
        if (g) toast(`已停止「${g.label}」，下次可以继续`);
      }
      currentHashes = new Set();
      queueList = [];
      queueIndex = 0;
      // 手动停止电台时一并关闭睡眠定时，避免之后莫名其妙暂停别的播放
      if (sleepUntil) {
        sleepUntil = 0;
        sleepFired = false;
        await persistSleep();
        if (!isAlive()) return;
      }
      refresh();
    }

    // ---- 队列操作：下一首 / 移除当前 / 跳播 / 不喜欢 / 复制 ----
    function queueCurrent() {
      if (!queueList.length) return null;
      const idx = Math.min(Math.max(0, Number(queueIndex) || 0), queueList.length - 1);
      return queueList[idx] || null;
    }
    async function applyQueue(index, reason) {
      if (!isAlive()) return;
      if (!queueList.length) {
        await stopRadio();
        return;
      }
      if (!ctx.player || typeof ctx.player.playTracks !== 'function') {
        toast('当前宿主未开放播放控制权限');
        return;
      }
      const target = Math.min(Math.max(0, Number(index) || 0), queueList.length - 1);
      sessionSeq += 1;
      const seq = sessionSeq;
      stopFastWatcher();
      clearRetryTimer();
      prefetched = null;
      prefetchTask = null;
      switchingRound = false;
      queueIndex = target;
      lastQueueCount = queueList.length;
      currentHashes = new Set(queueList.map((s) => String(s.hash || s.id)));
      await ctx.player.playTracks(queueList, target);
      if (!isAlive() || seq !== sessionSeq) return;
      playingPaused = false;
      const cur = queueList[target];
      if (cur) nowPlayingLabel = `${cur.title || ''}${cur.artist ? ' · ' + cur.artist : ''}`;
      if (queueList.length && target >= queueList.length - 15) ensureTailPrefetch();
      if (queueList.length && target >= queueList.length - 3) startFastWatcher();
      schedulePersistSession();
      if (reason) toast(reason);
      refresh();
    }
    async function playNextTrack() {
      if (!isAlive()) return;
      if (!queueList.length) {
        toast('队列还是空的，先点一个频道开播');
        return;
      }
      if (queueIndex >= queueList.length - 1) {
        toast('已到本轮最后一首，正在续播下一轮');
        ensureTailPrefetch();
        await handleQueueEnded();
        return;
      }
      await applyQueue(queueIndex + 1, '已跳到下一首');
    }
    async function removeCurrentTrack() {
      if (!isAlive() || !queueList.length) return;
      const idx = Math.min(Math.max(0, Number(queueIndex) || 0), queueList.length - 1);
      const cur = queueList[idx];
      queueList.splice(idx, 1);
      lastQueueCount = queueList.length;
      if (!queueList.length) {
        await stopRadio();
        toast('队列已清空，电台已停止');
        return;
      }
      const nextIdx = Math.min(idx, queueList.length - 1);
      await applyQueue(nextIdx, `已从队列移除「${(cur && cur.title) || '当前歌曲'}」`);
    }
    async function dislikeCurrentTrack() {
      if (!isAlive()) return;
      if (!queueList.length) {
        toast('队列还是空的，先点一个频道开播');
        return;
      }
      const idx = Math.min(Math.max(0, Number(queueIndex) || 0), queueList.length - 1);
      const cur = queueList[idx];
      markDisliked(cur);
      queueList.splice(idx, 1);
      lastQueueCount = queueList.length;
      if (!queueList.length) {
        await stopRadio();
        toast('已记录不喜欢，队列已播完');
        return;
      }
      const nextIdx = Math.min(idx, queueList.length - 1);
      await applyQueue(
        nextIdx,
        `已减少「${(cur && cur.title) || '这首歌'}」的推荐，后续建池不再优先推送`,
      );
    }
    async function jumpToTrack(index) {
      if (!isAlive() || !queueList.length) return;
      const target = Math.min(Math.max(0, Number(index) || 0), queueList.length - 1);
      await applyQueue(target, `已跳到第 ${target + 1} 首`);
    }
    async function copyCurrentTrack() {
      const cur = queueCurrent();
      if (!cur) {
        toast('当前没有播放中的曲目');
        return;
      }
      const text = `${cur.title || ''}${cur.artist ? ' - ' + cur.artist : ''}`.trim();
      try {
        if (ctx.ui && typeof ctx.ui.copy === 'function') await ctx.ui.copy(text);
        toast(`已复制：${text}`);
      } catch (err) {
        toast(`复制失败：${text}`);
      }
    }

    // ---- 热更新诊断：实例 / 代际 / 定时器 / 快照 / 旧实例处理结果 ----
    function aliveState() {
      if (disposed || !lifecycle.alive) return 'disposed';
      try {
        const cur = g ? g[LIVE_INSTANCE_KEY] : null;
        if (cur === lifecycle && Number(cur.generation) === generation && Number(lifecycle.generation) === generation) {
          return 'alive';
        }
        return 'superseded';
      } catch (err) {
        return 'unknown';
      }
    }
    // 强制接管：若全局槽被残留实例占据，先销毁它再把控制权交回本实例；已被销毁的实例无法复活
    function forceReclaim() {
      if (disposed || !lifecycle.alive) {
        diag.lastError = '本实例已被销毁，无法接管，请关闭并重新打开插件面板';
        return false;
      }
      try {
        const cur = g ? g[LIVE_INSTANCE_KEY] : null;
        if (cur && cur !== lifecycle) neutralizeInstance(cur, 'reclaim');
        lifecycle.generation = generation;
        g[LIVE_INSTANCE_KEY] = lifecycle;
        g[GLOBAL_DISPOSE_KEY] = lifecycle.globalDispose;
        diag.reclaims += 1;
        diag.lastError = '';
        return true;
      } catch (err) {
        diag.lastError = (err && err.message) || '接管失败';
        return false;
      }
    }
    function diagView() {
      const state = aliveState();
      const stateLabel =
        state === 'alive' ? '存活 · 正在接管播放队列' : state === 'superseded' ? '已被新实例接管' : state === 'disposed' ? '已销毁' : '未知';
      const timerCount = lifecycle.timers && typeof lifecycle.timers.size === 'number' ? lifecycle.timers.size : 0;
      const snapAt = Number(diag.lastSnapshotAt) || Number(lifecycle.snapshot && lifecycle.snapshot.at) || 0;
      return {
        state,
        stateLabel,
        instanceId: String(lifecycle.instanceId || ''),
        generation,
        timerCount,
        prevInstanceFound: Boolean(diag.prevInstanceFound),
        handoffUsed: Boolean(diag.handoffUsed),
        reclaims: Number(diag.reclaims) || 0,
        lastError: String(diag.lastError || ''),
        snapshotText: snapAt ? formatClock(snapAt) : '暂无快照',
        queueText: queueList.length ? `第 ${Math.min(queueIndex + 1, queueList.length)} / ${queueList.length} 首` : '空队列',
      };
    }

    // ---- 播放状态校正：不靠猜，pause / 队列结束 / 切外部曲目都会退态 ----
    function trackHashOf(track) {
      return String((track && (track.hash || track.id)) || '');
    }

    if (ctx.player && typeof ctx.player.onTrackChange === 'function') {
      const handlerGen = generation;
      const trackHandler = (track) => {
        // 旧实例注册在宿主的 onTrackChange 可能无法反注册：这里用代际 + 全局注册表双重校验让它立即失效
        if (!isAlive() || handlerGen !== generation || handlerGen !== lifecycle.generation) return;
        if (!track) {
          // 队列播完的即时通道：只有上一首确实是队尾才立刻尝试续播，避开切歌瞬态 null
          if (playingGenreId && !switchingRound && queueList.length && queueIndex >= queueList.length - 1) {
            ensureTailPrefetch();
            const seq = sessionSeq;
            instSetTimeout(() => {
              if (isAlive() && seq === sessionSeq && playingGenreId && !switchingRound) void handleQueueEnded();
            }, 100);
          }
          return; // 其余 null 交给 4s tick 兜底，这里不退态
        }
        const h = trackHashOf(track);
        if (h && currentHashes.has(h)) {
          if (playingGenreId) {
            playingPaused = false;
            const pos = queuePositionOf(track);
            if (pos >= 0) queueIndex = pos;
            if (track && track.title) {
              nowPlayingLabel = `${track.title}${track.artist ? ' · ' + track.artist : ''}`;
            }
            // 播到后段就提前在后台预取下一轮 120 首；最后 3 首启动 250ms 快检
            if (queueList.length && queueIndex >= queueList.length - 15) ensureTailPrefetch();
            if (queueList.length && queueIndex >= queueList.length - 3) startFastWatcher();
            schedulePersistSession();
            refresh();
          }
          return;
        }
        // 被外部曲目替换：退态并保留上次频道记忆（换轮瞬间忽略）
        if (playingGenreId && !switchingRound) exitGenreState();
      };
      lifecycle.trackHandler = trackHandler;
      const offTrack = ctx.player.onTrackChange(trackHandler);
      if (typeof offTrack === 'function') lifecycle.cleanups.add(offTrack);
    }

    function startTick() {
      tickTimer = instSetInterval(() => {
        if (!isAlive()) return;
        // 睡眠定时独立于播放来源：到点即暂停 / 停止
        void checkSleep();
        if (!isAlive() || !playingGenreId) return;
        let playing = true;
        let cur = null;
        try {
          playing = ctx.player && typeof ctx.player.isPlaying === 'function' ? Boolean(ctx.player.isPlaying()) : true;
          cur = ctx.player && typeof ctx.player.getCurrentTrack === 'function' ? ctx.player.getCurrentTrack() : null;
        } catch (err) {
          return;
        }
        const h = trackHashOf(cur);
        if (!cur) {
          // 已暂停且宿主没有当前曲目：保持暂停态，不自动换轮 / 不自动续播
          if (playingPaused) return;
          // 队列已播完：优先消费预取池并瞬间接续下一轮 120 首（内部有 switchingRound 防重入）
          ensureTailPrefetch();
          void handleQueueEnded();
          return;
        }
        if (!h || !currentHashes.has(h)) {
          // 被外部曲目替换：退态并保留上次频道记忆
          if (!switchingRound) exitGenreState();
          return;
        }
        const pos = queuePositionOf(cur);
        if (pos >= 0) queueIndex = pos;
        if (queueList.length && queueIndex >= queueList.length - 15) ensureTailPrefetch();
        if (queueList.length && queueIndex >= queueList.length - 3) startFastWatcher();
        const nextPaused = !playing;
        const nextLabel = cur && cur.title ? `${cur.title}${cur.artist ? ' · ' + cur.artist : ''}` : nowPlayingLabel;
        if (nextPaused !== playingPaused || nextLabel !== nowPlayingLabel) {
          playingPaused = nextPaused;
          nowPlayingLabel = nextLabel;
          schedulePersistSession();
          refresh();
        }
      }, TICK_MS);
    }
    startTick();

    // ---- 面板 ----
    ctx.registerPanel({
      getBadge() {
        const g = genreById(playingGenreId || savedGenreId);
        return g ? { text: g.label, tone: 'accent' } : { text: `${GENRES.length} 曲风`, tone: 'muted' };
      },

      render() {
        const palette = readPalette();
        const activeGenre = genreById(playingGenreId);
        const lastGenre = genreById(savedGenreId);
        const focusGenre = activeGenre || lastGenre;
        const iconCache = new Map(); // 单次渲染内复用同一张图

        const iconFor = (id, state) => {
          const key = `${id}|${state}`;
          if (!iconCache.has(key)) iconCache.set(key, buildIconUri(ICONS[id] || FALLBACK_ICON, state, palette));
          return iconCache.get(key);
        };

        const primary = activeGenre
          ? {
              label: '换一批',
              action: 'replayGenre',
              payload: { id: activeGenre.id },
              loading: Boolean(loadingGenre),
            }
          : lastGenre
            ? {
                label: '继续播放',
                action: 'playGenre',
                payload: { id: lastGenre.id },
                loading: Boolean(loadingGenre),
              }
            : null;

        const activeTrackRaw = activeGenre && queueList.length
          ? queueList[Math.min(Math.max(0, Number(queueIndex) || 0), queueList.length - 1)]
          : null;
        const activeTrackLabel =
          nowPlayingLabel ||
          (activeTrackRaw ? `${activeTrackRaw.title || ''}${activeTrackRaw.artist ? ' · ' + activeTrackRaw.artist : ''}` : '') ||
          '等待播放';
        const hero = {
          type: 'hero-banner',
          title: '曲风电台',
          subtitle: activeGenre
            ? `${playingPaused ? '已暂停' : '正在播放'} · 分类：${activeGenre.label} · ${activeTrackLabel}`
            : `${GENRES.length} 种心情曲风 · 选频道即用本机曲库开播`,
          badge: activeGenre ? (playingPaused ? '已暂停' : '播放中') : lastGenre ? '上次' : `${GENRES.length} 频道`,
          tone: 'accent',
        };
        if (primary) hero.primaryAction = primary;
        if (activeGenre) hero.secondaryAction = { label: '停止', action: 'stopRadio' };

        const sections = [{ blocks: [hero] }];

        sections.push({
          blocks: [
            {
              type: 'segmented',
              id: 'listenMode',
              value: listenMode,
              action: 'switchMode',
              options: [
                { id: 'default', label: '默认' },
                { id: 'familiar', label: '熟悉' },
                { id: 'fresh', label: '新鲜' },
              ],
            },
            {
              type: 'notice',
              tone: 'info',
              text: '默认：热门均衡 · 熟悉：热门熟知 · 新鲜：更多新发现',
            },
          ],
        });

        sections.push({
          blocks: [
            {
              type: 'search-bar',
              id: 'channelQuery',
              placeholder: '搜频道（如 助眠 / 粤语）',
              value: channelQuery,
              action: 'filterChannels',
              submitLabel: '筛选',
              clearAction: 'clearChannelFilter',
            },
          ],
        });

        const q = channelQuery.trim().toLowerCase();
        let matched = 0;
        for (const group of GROUPS) {
          const items = GENRES.filter((g) => {
            if (!q) return g.group === group.id;
            if (g.group !== group.id) return false;
            const hay = `${g.label} ${(g.kw || []).join(' ')} ${(g.artists || []).join(' ')} ${group.tag}`.toLowerCase();
            return hay.includes(q);
          }).map((g) => {
            const isPlaying = playingGenreId === g.id;
            const isSaved = !isPlaying && savedGenreId === g.id;
            const isLoading = loadingGenre === g.id;
            const state = isPlaying ? (playingPaused ? 'paused' : 'active') : isSaved ? 'saved' : 'idle';
            const badge = isLoading
              ? '加载中'
              : isPlaying
                ? (playingPaused ? '已暂停' : '播放中')
                : isSaved
                  ? '上次'
                  : undefined;
            return {
              id: `genre-${g.id}`,
              title: g.label,
              subtitle: group.tag,
              badge,
              coverUrl: iconFor(g.id, state),
              placeholderColor: palette.idleGlyphHex,
              action: 'playGenre',
              payload: { id: g.id },
            };
          });
          matched += items.length;
          if (!items.length) continue;
          sections.push({
            title: q ? `${group.title} · 命中 ${items.length}` : group.title,
            blocks: [{ type: 'media-grid', columns: 3, emptyText: '暂无频道', items }],
          });
        }

        if (!matched) {
          sections.push({
            blocks: [
              {
                type: 'notice',
                tone: 'warning',
                text: `没找到包含「${channelQuery.trim()}」的频道，换个词试试，或清空筛选查看全部 ${GENRES.length} 个频道。`,
              },
            ],
          });
        }

        if (loadingGenre) {
          sections.push({
            blocks: [
              {
                type: 'notice',
                tone: 'info',
                text: `正在为「${(genreById(loadingGenre) || {}).label || ''}」读取热门歌单并匹配曲库，通常 3~6 秒…`,
              },
            ],
          });
        }
        if (poolTip) sections.push({ blocks: [{ type: 'notice', tone: 'warning', text: poolTip }] });

        const sourceLabel = focusGenre ? poolSourceByGenre.get(focusGenre.id) || '热门歌单' : '热门歌单';
        sections.push({
          blocks: [
            {
              type: 'kv-grid',
              items: [
                { label: '听歌模式', value: MODE_META[listenMode].label },
                { label: '当前频道', value: focusGenre ? focusGenre.label : '未选择' },
                { label: '本轮队列', value: `${lastQueueCount || POOL_TARGET} 首` },
                { label: '选曲来源', value: sourceLabel },
                { label: '自动续播', value: '已开启' },
                { label: '睡眠定时', value: sleepLabel() },
                { label: '播放状态', value: activeGenre ? (playingPaused ? '已暂停' : '播放中') : lastGenre ? '上次已记' : '未开始' },
              ],
            },
          ],
        });

        // 当前队列：下一首 / 移除当前 / 不喜欢 / 复制，队列条目可直接跳播
        if (activeGenre && queueList.length) {
          const curIdx = Math.min(Math.max(0, Number(queueIndex) || 0), queueList.length - 1);
          const curSong = queueList[curIdx];
          const playLabel = `${curSong ? curSong.title || '当前曲目' : '当前曲目'}${curSong && curSong.artist ? ' · ' + curSong.artist : ''}`;
          const upNext = [];
          for (let i = curIdx; i < Math.min(queueList.length, curIdx + 8); i += 1) {
            const s = queueList[i];
            if (!s) continue;
            upNext.push({
              id: `q-${i}-${s.hash || s.id || i}`,
              title: s.title || '',
              artist: s.artist || '',
              album: s.album || '',
              coverUrl: s.coverUrl || '',
              badge: i === curIdx ? (playingPaused ? '当前 · 已暂停' : '当前 · 播放中') : `第 ${i + 1} 首`,
              badgeTone: i === curIdx ? 'accent' : undefined,
              action: 'jumpTrack',
              payload: { index: i },
            });
          }
          sections.push({
            title: `当前队列 · 第 ${curIdx + 1} / ${queueList.length} 首`,
            blocks: [
              {
                type: 'notice',
                tone: 'info',
                text: `正在播放：${playLabel}`,
              },
              {
                type: 'button-row',
                buttons: [
                  { id: 'next-track', label: '下一首', action: 'nextTrack', variant: 'secondary' },
                  { id: 'remove-track', label: '移除当前', action: 'removeTrack', variant: 'ghost' },
                  { id: 'dislike-track', label: '不喜欢', action: 'dislikeTrack', variant: 'ghost' },
                  { id: 'copy-track', label: '复制歌名', action: 'copyTrack', variant: 'ghost' },
                ],
              },
              { type: 'track-list', items: upNext },
            ],
          });
        }

        // 睡眠定时：15 / 30 / 60 分钟快捷档 + 自定义分钟数
        const sleepRemain = sleepRemainMs();
        const presetValue = !sleepUntil
          ? 'off'
          : sleepRemain > 55 * 60000 && sleepRemain <= 60 * 60000
            ? '60'
            : sleepRemain > 25 * 60000 && sleepRemain <= 30 * 60000
              ? '30'
              : sleepRemain > 10 * 60000 && sleepRemain <= 15 * 60000
                ? '15'
                : 'custom';
        const sleepBlocks = [
          {
            type: 'segmented',
            id: 'sleepPreset',
            value: presetValue,
            action: 'setSleepPreset',
            size: 'sm',
            options: [
              { id: 'off', label: '关闭' },
              { id: '15', label: '15 分' },
              { id: '30', label: '30 分' },
              { id: '60', label: '60 分' },
            ],
          },
          {
            type: 'text-input',
            id: 'sleepCustom',
            label: '自定义分钟数',
            placeholder: '例：45（1~720 分钟）',
            value: '',
            submitLabel: '开始计时',
            action: 'setSleepCustom',
            clearable: false,
          },
          {
            type: 'toggle',
            id: 'sleepStopMode',
            label: '到点停止电台',
            sub: '关闭则到点只暂停当前播放',
            value: sleepMode === 'stop',
            action: 'toggleSleepMode',
          },
          {
            type: 'notice',
            tone: sleepUntil ? 'info' : 'muted',
            text: sleepUntil ? `睡眠定时：${sleepLabel()}，到点后${sleepMode === 'stop' ? '停止电台' : '暂停播放'}` : '睡眠定时未开启：可选 15 / 30 / 60 分钟或填自定义分钟数',
          },
        ];
        sections.push({ title: '睡眠定时', blocks: sleepBlocks });

        // 热更新诊断：只在需要排查时展开，不干扰日常使用
        const dv = diagView();
        sections.push({
          blocks: [
            {
              type: 'collapsible',
              id: 'hotDiag',
              title: '热更新诊断',
              summary: dv.state === 'alive' ? `正常 · 第 ${dv.generation} 代` : `${dv.stateLabel} · 第 ${dv.generation} 代`,
              defaultOpen: false,
              blocks: [
                {
                  type: 'kv-grid',
                  items: [
                    { label: '实例状态', value: dv.stateLabel },
                    { label: '代际号', value: `第 ${dv.generation} 代` },
                    { label: '实例 ID', value: dv.instanceId },
                    { label: '登记定时器', value: `${dv.timerCount} 个` },
                    { label: '启动时旧实例', value: dv.prevInstanceFound ? '已发现并销毁' : '无残留' },
                    { label: '快照交接', value: dv.handoffUsed ? '已从交接槽恢复' : '未使用交接槽' },
                    { label: '最近快照', value: dv.snapshotText },
                    { label: '队列位置', value: dv.queueText },
                    { label: '手动接管', value: dv.reclaims ? `已接管 ${dv.reclaims} 次` : '未使用' },
                  ],
                },
                ...(dv.lastError ? [{ type: 'notice', tone: 'warning', text: `诊断信息：${dv.lastError}` }] : []),
                {
                  type: 'notice',
                  tone: 'info',
                  text: '正常情况无需操作：插件更新或重载时，新实例会自动销毁旧实例、回收旧定时器与回调，并从会话快照恢复频道、模式、队列与播放状态。若出现「明明在播放却提示已被接管」或状态不同步，点下方按钮强制把控制权交回当前实例。',
                },
                {
                  type: 'button-row',
                  buttons: [
                    { id: 'reclaim-instance', label: '强制重新接管', action: 'reclaimInstance', variant: 'secondary' },
                    { id: 'refresh-diag', label: '刷新诊断', action: 'refreshDiag', variant: 'ghost' },
                  ],
                },
              ],
            },
          ],
        });

        const buttons = [];
        if (primary) buttons.push({ id: 'reshuffle-bottom', ...primary, variant: 'secondary' });
        if (activeGenre) buttons.push({ id: 'stop-bottom', label: '停止电台', action: 'stopRadio', variant: 'secondary' });
        if (buttons.length) sections.push({ blocks: [{ type: 'button-row', buttons }] });

        sections.push({
          blocks: [
            {
              type: 'notice',
              tone: 'info',
              text: '选曲规则：优先从对应主题的公开热门歌单精选曲目，逐首严格匹配本机曲库；自动过滤伴奏、翻唱、改版、灰歌与异常时长。',
            },
            {
              type: 'collapsible',
              id: 'radioHelp',
              title: '模式与选曲说明',
              summary: 'v1.3.1',
              defaultOpen: false,
              blocks: [
                {
                  type: 'notice',
                  title: '三档听歌模式',
                  text: '默认：热门与新发现均衡搭配。熟悉：热门熟知曲目为主。新鲜：优先歌单里更靠后的新发现曲目，再回补热门。切换模式会立即按新模式重建当前频道队列并开播。',
                },
                {
                  type: 'notice',
                  title: '分类与质量',
                  text: '每个频道先从对应主题的公开热门歌单里取曲，再按「歌名一致 + 歌手命中」逐首匹配本机曲库，不再把同名歌手的任意歌曲塞进氛围或场景频道；歌单匹配不足时才用频道精选歌手池补齐，仍然只保留与频道主题贴合的曲目。',
                },
                {
                  type: 'notice',
                  title: '自动续播',
                  text: '每轮 120 首，播到剩余约 15 首时后台预取下一轮；播完后无缝接上，不打断当前歌曲。',
                },
                {
                  type: 'notice',
                  title: '热更新与状态恢复',
                  text: '插件更新或重载时，新实例会先回收旧实例的定时器、预取任务、回调与旧全局槽，并同步接管会话快照，恢复当前频道、听歌模式、轮次、120 首队列与播放中 / 已暂停状态；顶部主卡片同步显示当前播放分类。无需卸载重装。',
                },
              ],
            },
          ],
        });

        return { subtitle: '按心情 / 场景 / 曲风选频道', sections };
      },

      async onAction(action, payload) {
        // 诊断类动作允许在「已被新实例接管」时执行，用于把控制权抢回来
        if (action === 'reclaimInstance') {
          const reclaimed = forceReclaim();
          if (reclaimed) {
            if (ctx.ui.haptic) ctx.ui.haptic('success');
            toast(`已强制接管：第 ${generation} 代实例重新掌控播放队列与定时器`);
          } else {
            toast(diag.lastError || '接管失败，请关闭并重新打开插件面板');
          }
          refresh();
          return;
        }
        if (action === 'refreshDiag') {
          refresh();
          return;
        }
        // 旧实例面板（宿主若缓存）触发的操作一律忽略，避免旧闭包覆盖新实例状态 / 存储
        if (!isAlive()) return;
        if (action === 'nextTrack') {
          if (ctx.ui.haptic) ctx.ui.haptic('light');
          await playNextTrack();
          return;
        }
        if (action === 'removeTrack') {
          if (ctx.ui.haptic) ctx.ui.haptic('medium');
          await removeCurrentTrack();
          return;
        }
        if (action === 'dislikeTrack') {
          if (ctx.ui.haptic) ctx.ui.haptic('medium');
          await dislikeCurrentTrack();
          return;
        }
        if (action === 'copyTrack') {
          if (ctx.ui.haptic) ctx.ui.haptic('light');
          await copyCurrentTrack();
          return;
        }
        if (action === 'jumpTrack') {
          if (ctx.ui.haptic) ctx.ui.haptic('light');
          await jumpToTrack(Number((payload && payload.index) || 0));
          return;
        }
        if (action === 'setSleepPreset') {
          const val = String((payload && payload.value) || 'off');
          if (val === 'custom') return;
          if (ctx.ui.haptic) ctx.ui.haptic('selection');
          await setSleepMinutes(val === 'off' ? 0 : Number(val));
          return;
        }
        if (action === 'setSleepCustom') {
          const raw = String((payload && payload.value) || '').trim();
          const num = Number(raw.replace(/[^\d]/g, ''));
          if (!num || num < 1 || num > 720) {
            toast('请输入 1~720 之间的分钟数');
            return;
          }
          if (ctx.ui.haptic) ctx.ui.haptic('selection');
          await setSleepMinutes(num);
          return;
        }
        if (action === 'toggleSleepMode') {
          if (ctx.ui.haptic) ctx.ui.haptic('selection');
          await setSleepMode(sleepMode === 'stop' ? 'pause' : 'stop');
          const mins = sleepUntil ? Math.max(1, Math.round(sleepRemainMs() / 60000)) : 0;
          toast(mins ? `到点将${sleepMode === 'stop' ? '停止电台' : '暂停播放'}（约 ${mins} 分钟后）` : `已设置到点${sleepMode === 'stop' ? '停止电台' : '暂停播放'}`);
          return;
        }
        if (action === 'switchMode') {
          const next = String((payload && payload.value) || 'default');
          const nextMode = MODE_META[next] ? next : 'default';
          const changed = nextMode !== listenMode;
          listenMode = nextMode;
          await persistMode();
          if (!isAlive()) return;
          if (!changed) {
            refresh();
            return;
          }
          // 正在播放 / 已暂停 / 上次频道：切换模式后立刻按新模式重建队列并换歌，绝不沿用旧模式队列
          const targetId = playingGenreId || savedGenreId;
          if (targetId && genreById(targetId)) {
            await waitLoadingIdle();
            if (!isAlive()) return;
            toast(`已切换${MODE_META[listenMode].label}模式，正在按新模式重新选曲…`, 1800);
            refresh();
            await playGenre(targetId);
            return;
          }
          toast(MODE_META[listenMode].tip, 2200);
          refresh();
          return;
        }
        if (action === 'playGenre' || action === 'replayGenre') {
          await playGenre(String((payload && payload.id) || ''));
          return;
        }
        if (action === 'stopRadio') {
          await stopRadio();
          return;
        }
        if (action === 'filterChannels') {
          channelQuery = String((payload && payload.value) || '');
          refresh();
          return;
        }
        if (action === 'clearChannelFilter') {
          channelQuery = '';
          refresh();
          return;
        }
        if (action === 'noop') {
          refresh();
        }
      },
    });

    // 热更新 / 重载后主动刷新两次面板（立即一次 + 两次延迟兜底），避免宿主缓存旧界面
    if (!isAlive()) return;
    refresh();
    instSetTimeout(refresh, 60);
    instSetTimeout(refresh, 600);
    // 恢复出的会话再回写一次快照，覆盖旧实例可能仍在路上的延迟写入
    if (playingGenreId) {
      void persistSession();
      instSetTimeout(() => {
        if (isAlive()) void persistSession();
      }, 900);
    }
  },

  teardown() {
    // 宿主调用旧 teardown：只销毁当前模块闭包对应的实例，绝不误伤已接管的新实例
    if (moduleDispose) {
      const fn = moduleDispose;
      moduleDispose = null;
      try {
        fn('teardown');
      } catch (err) {
        // 忽略
      }
    }
  },
});