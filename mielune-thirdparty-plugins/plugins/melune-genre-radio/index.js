// melune-genre-radio v1.1.4 — 曲风电台 (melune-ext/v1)
// 44 个心情 / 场景 / 曲风频道；图标为 Lucide 开源线性图标（ISC）内嵌 SVG data-URI，离线可用。
//
// v1.1.4：热更新 / 重载自愈 —— 每次 setup 先彻底销毁上一次实例的定时器与异步任务，
//   旧 onTrackChange 回调在销毁后自动失效；同时把当前播放队列轻量快照写入本机存储，
//   更新后新实例若检测到宿主仍在播放本队列中的歌，自动恢复频道、模式、轮次、队列与播放/暂停状态，
//   无需卸载重装即可继续使用与无缝续播。
//
// v1.1.3：无限续播真正无缝 —— 播到本轮后段（剩余 ≤15 首）就在后台提前预取下一轮 120 首；
//   队尾逐 250ms 快检 + onTrackChange 结束事件双通道，播完瞬间直接 playTracks 接上下一轮，不再等 4s tick 现场拉歌；
//   预取失败/空结果会自动重试（2.5s 起步退避），切频道 / 换模式 / 停止会作废旧预取；不再误触发替换导致断歌。
//
// v1.1.2：全分类满 120 首重构 + 三档模式即时换歌：
//   1) 每个频道用全部轮换关键词按「模式专属页序」翻页检索（最多 16 页 / 关键词），直到凑满 120 首；
//      已推过的歌优先靠后，只在候选不足时才回收旧歌补足，保证每个分类都能开到 120 首。
//   2) 默认＝热门页与深页交错（热门+新歌均衡）；熟悉＝固定热页 1-6 优先且保持搜索热度顺序；
//      新鲜＝深页 16→11 优先 + 每日推荐新歌置顶，三档模式取到的歌曲集合明显不同。
//   3) 点击默认 / 熟悉 / 新鲜模式会立刻按新模式重建当前频道队列并开播；未开播时记住偏好，下次点频道生效。
//
// v1.1.1：移除 media.local 权限（电脑端宿主会把仅声明该权限的插件判为不兼容并整插件隐藏），
//   熟悉模式改为纯检索层加权（最热页段 + 主词高权重），电脑端与手机端表现一致。
// v1.1.0：新增三档听歌模式（默认 / 熟悉 / 新鲜），选择后频道与「换一批」的选曲倾向随之变化：
//   默认＝热门流行与新歌均衡；熟悉＝热门熟知曲目为主、少放冷门；新鲜＝优先冷门新曲与陌生发现。
//
// v1.0.1：当前 120 首播完自动再拉一轮 120 首，无缝衔接（队列结束自动补单，不打断下一首）。
//
// v1.0.0 重构要点（相对 0.0.13）：
// 1) 播放状态改为「真实态」：onTrackChange 只做初判，另有 4s 低频校正（player.isPlaying + getCurrentTrack），
//    暂停 / 队列播完 / 手动切外部曲目都会即时退掉「播放中」，并区分「已暂停」。
// 2) 删除每秒整块刷新面板的呼吸动画：44 张 SVG 每秒重算太贵，改为静态三态视觉
//    （播放中＝强调色实心块 / 已暂停＝强调色描边环 / 上次＝浅填充），只用状态变化时刷新。
// 3) 颜色每次 render 现读宿主 --accent 与 .dark，换歌封面取色、切换深浅外观都立即生效；图标按色值缓存。
// 4) 入队曲目保留完整字段（albumId / mixSongId / 各档 hash / isVip / isGray），修掉取流失败与随机跳过。
// 5) 「换一批」真换池：关键词轮换 + 页段轮换 + 已推曲目记忆（跨重启），不再只是重排同一批歌。
// 6) 候选构建改并发（限流 5）+ 10 分钟内存缓存，首播从「12 次串行」降到 2~3 波请求。
// 7) 加载中点击其它频道给提示而不是静默丢弃；空结果不再清空正在播放的频道状态。
// 8) 新增：频道搜索、停止电台、播放中曲目提示、图例与状态说明。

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
  { id: 'chill', label: 'Chill 放松', group: 'mood', kw: ['chill', '放松轻音乐', '慵懒'] },
  { id: 'emo', label: '深夜 EMO', group: 'mood', kw: ['emo', '深夜伤感', '伤感慢歌'] },
  { id: 'sleep', label: '助眠模式', group: 'mood', kw: ['助眠', '睡眠纯音乐', '白噪音'] },
  { id: 'happy', label: '快乐时光', group: 'mood', kw: ['欢快', '快乐歌曲', '元气'] },
  { id: 'lucky', label: '好运', group: 'mood', kw: ['好运', '喜庆', '吉祥'] },
  { id: 'healing', label: '治愈', group: 'mood', kw: ['治愈', '温暖', '温柔'] },
  { id: 'romantic', label: '浪漫情歌', group: 'mood', kw: ['浪漫', '甜蜜情歌', '对唱'] },
  { id: 'buddha', label: '佛系时间', group: 'mood', kw: ['禅意', '静心', '佛系'] },
  { id: 'night', label: '夜晚', group: 'mood', kw: ['夜色', '深夜', '安静夜晚'] },
  { id: 'pub', label: '小酒馆', group: 'mood', kw: ['酒馆', '爵士', '慵懒'] },
  { id: 'slow08', label: '沉浸 0.8x', group: 'mood', kw: ['慢速', '降速', '抒情慢歌'] },
  { id: 'heartbreak', label: '失恋必听', group: 'mood', kw: ['失恋', '伤感情歌', '心碎'] },
  { id: 'tangping', label: '躺平', group: 'mood', kw: ['躺平', '慵懒', '佛系'] },
  { id: 'mofish', label: '摸鱼', group: 'mood', kw: ['摸鱼', '轻松背景', '轻音乐'] },
  // 生活场景
  { id: 'fitness', label: '动感健身', group: 'scene', kw: ['健身', '跑步', '动感电子'] },
  { id: 'shower', label: '洗澡', group: 'scene', kw: ['洗澡', '欢快流行', '洗澡歌'] },
  { id: 'commute', label: '通勤必听', group: 'scene', kw: ['通勤', '路上', '流行'] },
  { id: 'cleaning', label: '打扫', group: 'scene', kw: ['打扫', '轻快', '活力'] },
  { id: 'library', label: '图书馆', group: 'scene', kw: ['学习', '专注', '纯音乐'] },
  { id: 'gaming', label: '打游戏', group: 'scene', kw: ['游戏', '战歌', '燃曲'] },
  { id: 'driving', label: '驾车', group: 'scene', kw: ['驾车', '公路', '摇滚'] },
  { id: 'wakeup', label: '起床', group: 'scene', kw: ['清晨', '起床', '活力'] },
  { id: 'travel', label: '旅行', group: 'scene', kw: ['旅行', '风景', '轻快'] },
  { id: 'seaside', label: '海边', group: 'scene', kw: ['海边', '夏日', '清新'] },
  { id: 'rainy', label: '雨天', group: 'scene', kw: ['雨天', '下雨', '忧郁'] },
  { id: 'kids', label: '儿歌', group: 'scene', kw: ['儿歌', '童谣', '亲子'] },
  { id: 'ktv', label: 'KTV 必点', group: 'scene', kw: ['KTV', '必点', '经典'] },
  { id: 'oldies', label: '怀旧老歌', group: 'scene', kw: ['怀旧', '经典老歌', '金曲'] },
  // 曲风语言
  { id: 'dj', label: 'DJ 模式', group: 'style', kw: ['DJ', '劲爆', '舞曲'] },
  { id: 'douyin', label: '抖音漫游', group: 'style', kw: ['抖音', '热门', '爆款'] },
  { id: 'edm', label: '电音', group: 'style', kw: ['电音', 'EDM', '电子'] },
  { id: 'guofeng', label: '国风', group: 'style', kw: ['国风', '古风', '中国风'] },
  { id: 'cantonese', label: '粤语', group: 'style', kw: ['粤语', '港乐', '粤语经典'] },
  { id: 'western', label: '欧美', group: 'style', kw: ['欧美', '英文歌', '英文流行'] },
  { id: 'rap', label: '说唱', group: 'style', kw: ['说唱', 'Rap', '嘻哈'] },
  { id: 'lightmusic', label: '轻音乐', group: 'style', kw: ['轻音乐', '钢琴', '纯音乐'] },
  { id: 'rock', label: '摇滚', group: 'style', kw: ['摇滚', 'Rock', '乐队'] },
  { id: 'rnb', label: 'R&B', group: 'style', kw: ['R&B', '节奏布鲁斯', '慢板'] },
  { id: 'folk', label: '民谣', group: 'style', kw: ['民谣', '吉他', '校园'] },
  { id: 'sweetvoice', label: '甜美女声', group: 'style', kw: ['甜美女声', '女声', '温柔女声'] },
  { id: 'kpop', label: 'K-pop', group: 'style', kw: ['KPOP', '韩语', '韩流'] },
  { id: 'japanese', label: '日语', group: 'style', kw: ['日语', 'J-Pop', '动漫'] },
  { id: 'country', label: '乡村', group: 'style', kw: ['乡村', 'Country', '民谣'] },
  { id: 'classical', label: '古典', group: 'style', kw: ['古典', '交响', '名曲'] },
];

const STORAGE_KEY = 'lastGenre';
const STORAGE_ROUND = 'round.v1';
const STORAGE_RECENT = 'recent.v1';
const STORAGE_MODE = 'mode.v1';
const STORAGE_SESSION = 'session.v2';
const GLOBAL_DISPOSE_KEY = '__meluneGenreRadioHotDispose_v1';

// 三档听歌模式：默认均衡 / 熟悉热门熟知为主 / 新鲜优先冷门新曲与陌生发现
const MODE_META = {
  default: {
    label: '默认',
    desc: '热门流行与新歌均衡搭配',
    tip: '已切换默认模式：热门流行与新歌均衡搭配',
  },
  familiar: {
    label: '熟悉',
    desc: '热门熟知曲目为主，少放冷门',
    tip: '已切换熟悉模式：热门熟知曲目为主，少放冷门',
  },
  fresh: {
    label: '新鲜',
    desc: '优先冷门新曲与陌生发现',
    tip: '已切换新鲜模式：优先冷门新曲与陌生发现',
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

let moduleTickTimer = null;
let moduleFastTimer = null;
let moduleRetryTimer = null;
let moduleDispose = null;

module.exports = defineMelunePlugin({
  async setup(ctx) {
    // 热更新 / 重复 setup 自愈：先销毁上一个实例，避免旧定时器、旧回调与新实例并存打架
    if (moduleDispose) {
      try {
        moduleDispose();
      } catch (err) {
        // 忽略旧实例清理异常
      }
      moduleDispose = null;
    }
    // 跨模块实例保护：有些宿主热更新不会调用旧 teardown，这里通过全局槽先销毁上一份代码里的旧实例
    try {
      const prevGlobalDispose =
        typeof globalThis !== 'undefined' ? globalThis[GLOBAL_DISPOSE_KEY] : null;
      if (typeof prevGlobalDispose === 'function') prevGlobalDispose();
    } catch (err) {
      // 忽略
    }
    if (moduleTickTimer) {
      clearInterval(moduleTickTimer);
      moduleTickTimer = null;
    }
    if (moduleFastTimer) {
      clearInterval(moduleFastTimer);
      moduleFastTimer = null;
    }
    if (moduleRetryTimer) {
      clearTimeout(moduleRetryTimer);
      moduleRetryTimer = null;
    }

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

    const rounds = new Map(); // genreId -> 已推轮次（内存）
    const pools = new Map(); // `genreId:mode` -> { at, items }
    let recentHashes = new Set();
    let recentTexts = new Set(); // 标题|歌手 复合键：hash / id 缺失或同源换号时也能去重
    let listenMode = 'default'; // 默认 / 熟悉 / 新鲜
    let disposed = false;

    function disposeInstance() {
      if (disposed) return;
      disposed = true;
      try {
        if (typeof globalThis !== 'undefined' && globalThis[GLOBAL_DISPOSE_KEY] === disposeInstance) {
          globalThis[GLOBAL_DISPOSE_KEY] = null;
        }
      } catch (err) {
        // 忽略
      }
      sessionSeq += 1;
      fastWatcherToken += 1;
      switchToken += 1;
      stopFastWatcher();
      clearRetryTimer();
      if (moduleTickTimer) {
        clearInterval(moduleTickTimer);
        moduleTickTimer = null;
      }
      if (moduleFastTimer) {
        clearInterval(moduleFastTimer);
        moduleFastTimer = null;
      }
      if (moduleRetryTimer) {
        clearTimeout(moduleRetryTimer);
        moduleRetryTimer = null;
      }
    }
    moduleDispose = disposeInstance;
    try {
      if (typeof globalThis !== 'undefined') globalThis[GLOBAL_DISPOSE_KEY] = disposeInstance;
    } catch (err) {
      // 忽略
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
      if (restored && genreById(String(restored))) savedGenreId = String(restored);
    } catch (err) {
      ctx.log('warn', `读取上次频道失败：${(err && err.message) || err}`);
    }
    try {
      const savedRounds = await ctx.storage.get(STORAGE_ROUND, null);
      if (savedRounds && typeof savedRounds === 'object') {
        Object.keys(savedRounds).forEach((k) => {
          const n = Number(savedRounds[k]);
          if (Number.isFinite(n) && n > 0) rounds.set(k, n);
        });
      }
    } catch (err) {
      // 忽略
    }
    try {
      const savedRecent = await ctx.storage.get(STORAGE_RECENT, null);
      if (Array.isArray(savedRecent)) {
        recentHashes = new Set(savedRecent.map(String));
      } else if (savedRecent && typeof savedRecent === 'object') {
        if (Array.isArray(savedRecent.h)) recentHashes = new Set(savedRecent.h.map(String));
        if (Array.isArray(savedRecent.t)) recentTexts = new Set(savedRecent.t.map(String));
      }
    } catch (err) {
      // 忽略
    }
    try {
      const savedMode = await ctx.storage.get(STORAGE_MODE, 'default');
      if (MODE_META[String(savedMode)]) listenMode = String(savedMode);
    } catch (err) {
      // 忽略
    }

    async function persistGenre(id) {
      try {
        await ctx.storage.set(STORAGE_KEY, id);
      } catch (err) {
        ctx.log('warn', `记住频道失败：${(err && err.message) || err}`);
      }
    }

    async function persistRounds() {
      try {
        const obj = {};
        rounds.forEach((v, k) => {
          obj[k] = v;
        });
        await ctx.storage.set(STORAGE_ROUND, obj);
      } catch (err) {
        // 忽略
      }
    }

    async function rememberPushed(songs) {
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
      try {
        await ctx.storage.set(STORAGE_RECENT, { h: hArr, t: tArr });
      } catch (err) {
        // 忽略
      }
    }

    async function persistMode() {
      try {
        await ctx.storage.set(STORAGE_MODE, listenMode);
      } catch (err) {
        ctx.log('warn', `记住听歌模式失败：${(err && err.message) || err}`);
      }
    }

    // ---- 热更新会话快照：让新实例接上仍在播放的队列与频道状态 ----
    function snapshotSession() {
      if (!playingGenreId || !queueList.length) return null;
      return {
        v: 2,
        at: Date.now(),
        genreId: playingGenreId,
        mode: listenMode,
        round: rounds.get(playingGenreId) || 1,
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
      if (disposed) return;
      try {
        const snap = snapshotSession();
        if (!snap) {
          if (ctx.storage && typeof ctx.storage.remove === 'function') await ctx.storage.remove(STORAGE_SESSION);
          else await ctx.storage.set(STORAGE_SESSION, null);
          return;
        }
        await ctx.storage.set(STORAGE_SESSION, snap);
      } catch (err) {
        // 忽略：快照失败不影响播放
      }
    }

    async function restoreSession() {
      if (disposed) return;
      try {
        const snap = await ctx.storage.get(STORAGE_SESSION, null);
        if (disposed || !snap || typeof snap !== 'object' || !snap.genreId) return;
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
        if (!curHash || !hashes.has(curHash)) return;
        let playing = false;
        try {
          playing = ctx.player && typeof ctx.player.isPlaying === 'function' ? Boolean(ctx.player.isPlaying()) : false;
        } catch (err) {
          playing = false;
        }
        if (MODE_META[String(snap.mode)]) listenMode = String(snap.mode);
        queueList = savedQueue.slice(0, POOL_TARGET);
        queueIndex = Math.max(0, queuePositionOf(cur));
        lastQueueCount = queueList.length;
        currentHashes = hashes;
        playingGenreId = genre.id;
        savedGenreId = genre.id;
        playingPaused = !playing;
        if (cur && cur.title) nowPlayingLabel = `${cur.title}${cur.artist ? ' · ' + cur.artist : ''}`;
        const savedRound = Number(snap.round);
        if (Number.isFinite(savedRound) && savedRound > 0) {
          rounds.set(genre.id, Math.max(rounds.get(genre.id) || 0, savedRound));
        }
      } catch (err) {
        // 忽略：无快照按普通启动处理
      }
    }

    await restoreSession();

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

    // 每日推荐里命中该频道关键词的曲目当作「新鲜层」：比纯关键词搜索更贴近“最近在火的歌”
    async function fetchDailyHits(genre) {
      if (!ctx.kugou || typeof ctx.kugou.callRoute !== 'function') return [];
      let list = [];
      try {
        const res = await ctx.kugou.callRoute('/everyday/recommend', {});
        const data = (res && res.body && res.body.data) || {};
        list = Array.isArray(data.song_list) ? data.song_list : Array.isArray(data.list) ? data.list : [];
      } catch (err) {
        return [];
      }
      if (!list.length) return [];
      const tokens = tokensOf(genre);
      const hits = [];
      list.forEach((raw) => {
        const song = normalizeSong(raw);
        if (!song) return;
        const text = songText(song);
        if (tokens.some((t) => t && text.includes(t))) hits.push(song);
      });
      return hits;
    }

    function rotate(list, start) {
      const arr = Array.isArray(list) ? list : [];
      if (!arr.length) return [];
      const n = arr.length;
      const s = ((start % n) + n) % n;
      return arr.slice(s).concat(arr.slice(0, s));
    }

    // 三档模式的页序：决定取「热门熟知」还是「深页新发现」，是模式换歌的核心
    function modePageOrder(mode, round) {
      const n = Math.max(1, Number(round) || 1);
      if (mode === 'familiar') {
        // 熟悉：热页 1-6 优先（按轮次小范围轮换），之后才向 7-16 页扩展
        const lead = [1, 2, 3, 4, 5, 6];
        return rotate(lead, (n - 1) % 3).concat([7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
      }
      if (mode === 'fresh') {
        // 新鲜：深页 16→12 优先，再往前退，尽量避开前排熟歌
        const deep = [16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
        return rotate(deep.slice(0, 5), (n - 1) % 5).concat(deep.slice(5));
      }
      // 默认：热页与深页交错，热门流行与新歌均衡
      const mix = [1, 12, 2, 14, 3, 10, 4, 16, 5, 8, 6, 13, 7, 11, 9, 15];
      return rotate(mix.slice(0, 6), (n - 1) % 3).concat(mix.slice(6));
    }

    function genreKeywords(genre) {
      const out = [];
      const push = (v) => {
        const s = String(v || '').trim();
        if (!s) return;
        const low = s.toLowerCase();
        if (out.some((x) => x.toLowerCase() === low)) return;
        out.push(s);
      };
      (genre.kw || []).forEach(push);
      push(genre.label);
      // 去掉英文前缀的中文短词（如「Chill 放松」→「放松」）补作兜底关键词，提升冷门频道候选量
      (genre.kw || []).forEach((raw) => {
        const s = String(raw || '').trim();
        const cn = s.replace(/[A-Za-z0-9&\-_.\s]+/g, '').trim();
        if (cn && cn !== s) push(cn);
      });
      return out.length ? out : [genre.label];
    }

    async function buildPool(genre, round, mode) {
      const safeMode = mode === 'familiar' || mode === 'fresh' ? mode : 'default';
      const cacheKey = `${genre.id}:${safeMode}:${round}`;
      const cached = pools.get(cacheKey);
      if (cached && Date.now() - cached.at < POOL_CACHE_MS && cached.items.length >= POOL_TARGET) {
        return cached.items;
      }

      const kwsAll = genreKeywords(genre);
      const primaryKws = (genre.kw || []).map((x) => String(x || '').trim()).filter(Boolean);
      const kwBase = primaryKws.length ? primaryKws : [genre.label];
      const kwOrder = rotate(kwBase, (Math.max(1, round) - 1) % kwBase.length);
      const extraKws = kwsAll.filter((k) => !kwOrder.some((x) => x.toLowerCase() === k.toLowerCase()));
      const pageOrder = modePageOrder(safeMode, round);
      const queries = [];
      // 主关键词走完整模式页序（最多 16 页 × 关键词）；深页对冷门频道可能为空，不禁用后续页，保证最终一定翻到有数据的页
      for (let pi = 0; pi < pageOrder.length; pi += 1) {
        for (let ki = 0; ki < kwOrder.length; ki += 1) {
          queries.push({ kw: kwOrder[ki], page: pageOrder[pi], pageRank: pi, kwRank: ki });
        }
      }
      // 兜底关键词（频道中文名 / 去英文前缀短词）排在主关键词全部页之后，只在主词仍凑不满 120 首时继续补
      if (extraKws.length) {
        const extraPages = [1, 2, 3, 4, 5, 6];
        for (let pi = 0; pi < extraPages.length; pi += 1) {
          for (let ei = 0; ei < extraKws.length; ei += 1) {
            queries.push({
              kw: extraKws[ei],
              page: extraPages[pi],
              pageRank: pageOrder.length + pi,
              kwRank: kwOrder.length + ei,
            });
          }
        }
      }

      const seenHash = new Set();
      const seenText = new Set();
      const entries = [];
      let freshCount = 0;
      const dailyPromise = fetchDailyHits(genre);

      function addSong(song, meta) {
        if (!song) return false;
        const hashKey = String(song.hash || song.id || '');
        const textKey = pushedTextKey(song);
        if (hashKey && seenHash.has(hashKey)) return false;
        if (textKey !== '|' && seenText.has(textKey)) return false;
        if (hashKey) seenHash.add(hashKey);
        if (textKey !== '|') seenText.add(textKey);
        const isNew = !(hashKey && recentHashes.has(hashKey)) && !recentTexts.has(textKey);
        if (isNew) freshCount += 1;
        entries.push({
          song,
          fresh: isNew,
          pageRank: meta.pageRank,
          kwRank: meta.kwRank || 0,
          daily: Boolean(meta.daily),
        });
        return true;
      }

      // 分波并发检索，候选足够（240 条）且新歌已满 120 就提前停止
      for (let i = 0; i < queries.length; i += CONCURRENCY) {
        const batch = queries.slice(i, i + CONCURRENCY);
        const results = await runLimited(batch.map((q) => () => searchPage(q.kw, q.page)), CONCURRENCY);
        if (disposed) return [];
        for (let bi = 0; bi < batch.length; bi += 1) {
          (results[bi] || []).forEach((song) =>
            addSong(song, { pageRank: batch[bi].pageRank, kwRank: batch[bi].kwRank }),
          );
        }
        if (entries.length >= POOL_TARGET * 2 && freshCount >= POOL_TARGET) break;
      }

      const daily = await dailyPromise;
      if (disposed) return [];
      daily.forEach((song) => {
        // 熟悉模式把每日推荐放到最后（新歌不算「熟知」）；默认 / 新鲜置顶
        addSong(song, {
          pageRank: safeMode === 'familiar' ? 10000 : -1,
          daily: true,
        });
      });

      // 按页序分组：默认 / 新鲜组内随机打散；熟悉模式组内按关键词交替且保持搜索原始热度序
      const groups = new Map();
      entries.forEach((e) => {
        const key = e.daily ? (safeMode === 'familiar' ? 'daily-back' : 'daily-front') : `page-${e.pageRank}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(e);
      });
      const pageKeys = [...groups.keys()].sort((a, b) => {
        if (a === 'daily-front') return -1;
        if (b === 'daily-front') return 1;
        if (a === 'daily-back') return 1;
        if (b === 'daily-back') return -1;
        return Number(a.slice(5)) - Number(b.slice(5));
      });
      const ordered = [];
      pageKeys.forEach((key) => {
        const bucket = groups.get(key);
        if (safeMode === 'familiar' && key.startsWith('page-')) {
          const byKw = new Map();
          bucket.forEach((e) => {
            if (!byKw.has(e.kwRank)) byKw.set(e.kwRank, []);
            byKw.get(e.kwRank).push(e);
          });
          const lists = [...byKw.keys()].sort((a, b) => a - b).map((k) => byKw.get(k));
          let cursor = 0;
          let added = true;
          while (added) {
            added = false;
            lists.forEach((list) => {
              if (cursor < list.length) {
                ordered.push(list[cursor]);
                added = true;
              }
            });
            cursor += 1;
          }
        } else {
          shuffle(bucket).forEach((e) => ordered.push(e));
        }
      });

      const freshEntries = ordered.filter((e) => e.fresh);
      const recycledEntries = ordered.filter((e) => !e.fresh);
      // 先新歌后回收旧歌：候选够 120 时优先全新；候选不足时用旧歌补满 120，绝不因去重缩水
      const picked = freshEntries.concat(recycledEntries).slice(0, POOL_TARGET).map((e) => e.song);
      pools.set(cacheKey, { at: Date.now(), items: picked });
      return picked;
    }

    // ---- 播放 ----
    async function waitLoadingIdle(maxMs) {
      const deadline = Date.now() + (maxMs || 15000);
      while (!disposed && loadingGenre && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 120));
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
      if (moduleFastTimer) {
        clearInterval(moduleFastTimer);
        moduleFastTimer = null;
      }
    }

    function clearRetryTimer() {
      if (moduleRetryTimer) {
        clearTimeout(moduleRetryTimer);
        moduleRetryTimer = null;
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
          if (disposed || seq !== sessionSeq || playingGenreId !== genre.id || listenMode !== mode) return;
          if (!Array.isArray(songs) || !songs.length) return;
          prefetched = { key, genreId: genre.id, mode, round, songs: songs.slice(0, POOL_TARGET) };
        })
        .catch((err) => {
          if (prefetchTask === task) prefetchTask = null;
          if (disposed) return;
          ctx.log('warn', `曲风预取下一轮失败：${(err && err.message) || err}`);
        });
      prefetchTask = task;
    }

    // 队尾 250ms 快检：只在本轮最后 3 首启用，播完立刻续上下一轮；平时不增加定时开销
    function startFastWatcher() {
      if (!playingGenreId) return;
      if (moduleFastTimer) return;
      const token = ++fastWatcherToken;
      fastNullStreak = 0;
      moduleFastTimer = setInterval(() => {
        if (disposed || token !== fastWatcherToken) return;
        if (!playingGenreId || switchingRound) return;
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
      moduleRetryTimer = setTimeout(() => {
        moduleRetryTimer = null;
        if (disposed || !playingGenreId || playingGenreId !== genreId || switchingRound) return;
        void handleQueueEnded();
      }, delay);
    }

    // 队列播完：优先直接消费已预取的下一轮 120 首（毫秒级衔接）；没预取到就现场拉取，失败自动重试
    async function handleQueueEnded() {
      if (disposed || !playingGenreId || switchingRound) return;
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
        if (disposed || seq !== sessionSeq || playingGenreId !== genre.id || listenMode !== mode) return;
        if (!next) {
          const round = currentNextRound(genre.id);
          const songs = await buildPool(genre, round, mode);
          if (disposed || seq !== sessionSeq || playingGenreId !== genre.id || listenMode !== mode) return;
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
        if (disposed || seq !== sessionSeq || playingGenreId !== genre.id) return;
        playingPaused = false;
        savedGenreId = genre.id;
        retryDelayMs = 2500;
        poolTip = '';
        await persistGenre(genre.id);
        await rememberPushed(queueList);
        await persistSession();
        if (disposed) return;
        nowPlayingLabel = `${queueList[0].title}${queueList[0].artist ? ' · ' + queueList[0].artist : ''}`;
        refresh();
      } catch (err) {
        if (disposed) return;
        ctx.log('warn', `曲风自动续播失败：${(err && err.message) || err}`);
        if (seq === sessionSeq && playingGenreId === genre.id) scheduleRetry(genre.id);
      } finally {
        if (!disposed && token === switchToken) switchingRound = false;
      }
    }

    function exitGenreState() {
      if (disposed) return;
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
      if (disposed) return;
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
        if (disposed || seq !== sessionSeq) return;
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
        if (disposed || seq !== sessionSeq) return;
        playingGenreId = genre.id;
        playingPaused = false;
        savedGenreId = genre.id;
        nowPlayingLabel = `${queue[0].title}${queue[0].artist ? ' · ' + queue[0].artist : ''}`;
        await persistGenre(genre.id);
        await rememberPushed(queue);
        await persistSession();
        if (disposed) return;
        if (ctx.ui.haptic) ctx.ui.haptic('success');
        toast(`「${genre.label}」已开播 · ${MODE_META[listenMode].label}模式 · 本轮 ${queue.length} 首 · 播完自动无缝续播`);
      } catch (err) {
        if (disposed) return;
        ctx.log('warn', `曲风检索失败：${(err && err.message) || err}`);
        toast('曲目检索失败，请稍后重试');
      } finally {
        if (!disposed) {
          loadingGenre = '';
          refresh();
        }
      }
    }

    async function stopRadio() {
      if (disposed) return;
      try {
        if (ctx.player && typeof ctx.player.pause === 'function') await ctx.player.pause();
      } catch (err) {
        // 忽略
      }
      if (disposed) return;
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
        if (disposed) return;
        if (g) toast(`已停止「${g.label}」，下次可以继续`);
      }
      currentHashes = new Set();
      queueList = [];
      queueIndex = 0;
      refresh();
    }

    // ---- 播放状态校正：不靠猜，pause / 队列结束 / 切外部曲目都会退态 ----
    function trackHashOf(track) {
      return String((track && (track.hash || track.id)) || '');
    }

    if (ctx.player && typeof ctx.player.onTrackChange === 'function') {
      ctx.player.onTrackChange((track) => {
        if (disposed) return;
        if (!track) {
          // 队列播完的即时通道：只有上一首确实是队尾才立刻尝试续播，避开切歌瞬态 null
          if (playingGenreId && !switchingRound && queueList.length && queueIndex >= queueList.length - 1) {
            ensureTailPrefetch();
            const seq = sessionSeq;
            setTimeout(() => {
              if (!disposed && seq === sessionSeq && playingGenreId && !switchingRound) void handleQueueEnded();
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
            refresh();
          }
          return;
        }
        // 被外部曲目替换：退态并保留上次频道记忆（换轮瞬间忽略）
        if (playingGenreId && !switchingRound) exitGenreState();
      });
    }

    function startTick() {
      moduleTickTimer = setInterval(() => {
        if (disposed || !playingGenreId) return;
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
        if (nextPaused !== playingPaused) {
          playingPaused = nextPaused;
          if (cur && cur.title) nowPlayingLabel = `${cur.title}${cur.artist ? ' · ' + cur.artist : ''}`;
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
        const iconCache = new Map(); // 单次渲染内复用同一张图

        const iconFor = (id, state) => {
          const key = `${id}|${state}`;
          if (!iconCache.has(key)) iconCache.set(key, buildIconUri(ICONS[id] || FALLBACK_ICON, state, palette));
          return iconCache.get(key);
        };

        const primary = activeGenre
          ? {
              label: `换一批「${activeGenre.label}」`,
              action: 'replayGenre',
              payload: { id: activeGenre.id },
              loading: Boolean(loadingGenre),
            }
          : lastGenre
            ? {
                label: `继续播放「${lastGenre.label}」`,
                action: 'playGenre',
                payload: { id: lastGenre.id },
                loading: Boolean(loadingGenre),
              }
            : null;

        const hero = {
          type: 'hero-banner',
          title: '曲风电台',
          subtitle: activeGenre
            ? (playingPaused ? '已暂停 · ' : '正在播放 · ') + (nowPlayingLabel || activeGenre.label)
            : `${GENRES.length} 种心情曲风 · 用本机曲库直接开播`,
          badge: activeGenre ? (playingPaused ? '已暂停' : '播放中') : lastGenre ? `上次 · ${lastGenre.label}` : `${GENRES.length} 频道`,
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
                { id: 'default', label: '默认模式' },
                { id: 'familiar', label: '熟悉模式' },
                { id: 'fresh', label: '新鲜模式' },
              ],
            },
          ],
        });

        sections.push({
          blocks: [
            {
              type: 'search-bar',
              id: 'channelQuery',
              placeholder: '搜频道：助眠 / 粤语 / 健身 / 通勤…',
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
            const hay = `${g.label} ${(g.kw || []).join(' ')} ${group.tag}`.toLowerCase();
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
                text: `没找到包含「${channelQuery.trim()}」的频道，换个词试试，或者清空筛选看全部 ${GENRES.length} 个频道。`,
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
                text: `正在为「${(genreById(loadingGenre) || {}).label || ''}」拉取候选曲目（关键词轮换 + 页段轮换，通常 1~3 秒）。`,
              },
            ],
          });
        }
        if (poolTip) sections.push({ blocks: [{ type: 'notice', tone: 'warning', text: poolTip }] });

        sections.push({
          blocks: [
            {
              type: 'kv-grid',
              items: [
                { label: '听歌模式', value: `${MODE_META[listenMode].label} · ${MODE_META[listenMode].desc}` },
                { label: '频道总数', value: `${GENRES.length} 个` },
                { label: '本轮队列', value: `${lastQueueCount || POOL_TARGET} 首（目标 ${POOL_TARGET} 首）` },
                { label: '自动续播', value: '后段预取下一轮 120 首 · 播完瞬间无缝接续（无限循环不断歌）' },
                { label: '模式换歌', value: '切换默认 / 熟悉 / 新鲜会立即重选并开播' },
                { label: '播放状态', value: activeGenre ? (playingPaused ? '已暂停' : '播放中') : lastGenre ? '未播放（上次频道已记住）' : '未开始' },
                { label: '取色来源', value: palette.dark ? '封面取色 · 深色' : '封面取色 · 浅色' },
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
              text: `听歌模式：默认＝热页与深页交错，热门流行与新歌均衡；熟悉＝热页 1-6 优先、保留搜索热度顺序，热门熟知曲目为主；新鲜＝深页 16→12 优先 + 每日推荐新歌置顶，优先陌生发现。切换模式会立刻按新模式重建当前频道队列并换歌；「换一批」会换页序与关键词并把已推曲目排后，候选不足时回收旧歌补满 120 首。自动续播：每轮 120 首播到后段（剩余约 15 首）会在后台预取下一轮，队尾 250ms 快检 + 结束事件双通道，播完瞬间接上下一轮 120 首并无限循环，不打断歌曲、不出现长空档；预取失败自动重试。每轮尽量凑满 ${POOL_TARGET} 首（实际可播数量取决于本机曲库命中与试听权限）。歌词条：播放中＝强调色实心块，已暂停＝同色描边环，上次＝浅填充。`,
            },
          ],
        });

        return { subtitle: '按心情 / 场景 / 曲风选频道', sections };
      },

      async onAction(action, payload) {
        if (action === 'switchMode') {
          const next = String((payload && payload.value) || 'default');
          const nextMode = MODE_META[next] ? next : 'default';
          const changed = nextMode !== listenMode;
          listenMode = nextMode;
          await persistMode();
          if (!changed) {
            refresh();
            return;
          }
          // 正在播放 / 已暂停 / 上次频道：切换模式后立刻按新模式重建队列并换歌，绝不沿用旧模式队列
          const targetId = playingGenreId || savedGenreId;
          if (targetId && genreById(targetId)) {
            await waitLoadingIdle();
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
  },

  teardown() {
    if (moduleDispose) {
      try {
        moduleDispose();
      } catch (err) {
        // 忽略
      }
      moduleDispose = null;
    }
    if (moduleTickTimer) {
      clearInterval(moduleTickTimer);
      moduleTickTimer = null;
    }
    if (moduleFastTimer) {
      clearInterval(moduleFastTimer);
      moduleFastTimer = null;
    }
    if (moduleRetryTimer) {
      clearTimeout(moduleRetryTimer);
      moduleRetryTimer = null;
    }
  },
});