// melune-listen-together v0.0.1 — 一起听 (melune-ext/v1)
// 粘贴各音乐平台的一起看 / 分享链接或文案，识别平台与曲目关键词，
// 在本机曲库匹配同名曲目并送入播放队列，与好友听同一首。
// 说明：插件不搭建实时同步服务器，双方各自在本机匹配同一首曲目开播；
// 进度同步需由各平台官方一起听房间完成，本插件负责跨平台链接识别与本机开播。

const CONFIG_KEY = 'together.config.v1';

const PLATFORMS = [
  { id: 'netease', label: '网易云', glyph: '♫', color: '#C20C0C', match: /music\.163\.com|163cn\.tv/i },
  { id: 'qq', label: 'QQ音乐', glyph: '♪', color: '#31C27C', match: /y\.qq\.com|c\.y\.qq|u\.y\.qq/i },
  { id: 'qishui', label: '汽水音乐', glyph: '♬', color: '#1D6FF2', match: /qishui|music\.douyin\.com/i },
  { id: 'apple', label: 'Apple', glyph: '♩', color: '#FA243C', match: /music\.apple\.com|apple\.com\/music/i },
  { id: 'kugou', label: '酷狗', glyph: '♭', color: '#2B6CE5', match: /kugou\.com|kugou/i },
  { id: 'kuwo', label: '酷我', glyph: '♮', color: '#FFB017', match: /kuwo\.cn/i },
  { id: 'bodian', label: '波点', glyph: '◉', color: '#7C5CFF', match: /bodian|h5app\.kuwo\.cn\/m\/bodian/i },
  { id: 'migu', label: '咪咕', glyph: '♯', color: '#0085D0', match: /migu\.cn|migu/i },
  { id: 'fanqie', label: '番茄音乐', glyph: '✦', color: '#FF6A00', match: /fanqie|fanqienovel/i },
];

const DEFAULTS = { roomCode: '', lastPlatform: '', lastKeyword: '', lastTitle: '', lastId: '' };

function platformById(id) {
  return PLATFORMS.find((p) => p.id === id);
}

function detectPlatform(text) {
  for (const p of PLATFORMS) {
    if (p.match.test(text)) return p;
  }
  return null;
}

function extractId(text) {
  const patterns = [
    /[?&](?:song|songid|id|disstid|playlistId|collection|hash)=([A-Za-z0-9_/-]+)/i,
    /\/(?:song|playlist|album|songlist|playlist_detail)\/([A-Za-z0-9_/-]+)/i,
    /\b(\d{6,})\b/,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m && m[1]) return m[1].slice(0, 64);
  }
  return '';
}

function extractTitle(text) {
  const quoted = text.match(/《([^》]+)》/) || text.match(/“([^”]+)”/) || text.match(/「([^」]+)」/);
  if (quoted && quoted[1]) return quoted[1].trim();
  // 去掉链接与多余符号后，取 “歌名 - 歌手” 的歌名段
  const cleaned = text
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[【】\[\]()（）]/g, ' ')
    .trim();
  if (!cleaned) return '';
  const dash = cleaned.split(/[-—–|]/);
  const title = (dash[0] || cleaned).trim();
  // 过滤掉纯链接残留或过长的句子
  if (title.length > 30 || /^[A-Za-z0-9_/.-]+$/.test(title)) return '';
  return title;
}

function parseShare(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  const platform = detectPlatform(raw);
  const id = extractId(raw);
  const title = extractTitle(raw);
  const keyword = title || (platform ? `${platform.label} ${id}` : '');
  return {
    platformId: platform ? platform.id : 'unknown',
    platformLabel: platform ? platform.label : '未识别平台',
    id,
    title,
    keyword,
  };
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

function makeRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i += 1) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

module.exports = defineMelunePlugin({
  async setup(ctx) {
    let cfg = await ctx.storage.get(CONFIG_KEY, DEFAULTS);
    cfg = { ...DEFAULTS, ...(cfg && typeof cfg === 'object' ? cfg : {}) };
    let parsing = false;

    async function save(next) {
      cfg = { ...cfg, ...next };
      await ctx.storage.set(CONFIG_KEY, cfg);
      ctx.ui.refreshPanel();
    }

    async function matchAndPlay(keyword) {
      if (!ctx.kugou || typeof ctx.kugou.searchSongs !== 'function') {
        ctx.ui.toast('当前宿主未开放曲库检索权限');
        return;
      }
      if (!keyword) {
        ctx.ui.toast('未能识别曲目，请粘贴包含歌名的分享文案');
        return;
      }
      parsing = true;
      ctx.ui.refreshPanel();
      try {
        const res = await ctx.kugou.searchSongs(keyword, 1, 12);
        const songs = res && Array.isArray(res.songs) ? res.songs : [];
        const tracks = songs.map(toTrack).filter((t) => t.title);
        if (!tracks.length) {
          ctx.ui.toast(`未在本机曲库匹配到「${keyword}」`);
          return;
        }
        if (ctx.player && typeof ctx.player.playTracks === 'function') {
          await ctx.player.playTracks(tracks, 0);
        }
        ctx.ui.haptic('success');
        ctx.ui.toast(`已匹配 ${tracks.length} 首，一起听「${tracks[0].title}」`);
      } catch (err) {
        ctx.log('warn', `一起听匹配失败：${(err && err.message) || err}`);
        ctx.ui.toast('曲目匹配失败，请稍后重试');
      } finally {
        parsing = false;
        ctx.ui.refreshPanel();
      }
    }

    ctx.registerPanel({
      getBadge() {
        return cfg.roomCode ? { text: `房间 ${cfg.roomCode}`, tone: 'accent' } : { text: '一起听', tone: 'muted' };
      },

      render() {
        const platform = platformById(cfg.lastPlatform);
        const platformItems = PLATFORMS.map((p) => ({
          id: `plat-${p.id}`,
          title: p.label,
          subtitle: p.id === cfg.lastPlatform ? '本次识别' : '支持',
          badge: p.id === cfg.lastPlatform ? '已识别' : undefined,
          placeholderColor: p.color,
          action: 'noop',
          payload: {},
        }));

        return {
          subtitle: '粘贴分享链接 · 识别曲目 · 本机一起开播',
          sections: [
            {
              blocks: [
                {
                  type: 'hero-banner',
                  title: '一起听',
                  subtitle: cfg.lastTitle ? `正在识别：${cfg.lastTitle}` : '把好友发来的分享链接 / 文案贴进来',
                  badge: cfg.roomCode ? `房间 ${cfg.roomCode}` : '未建房',
                  tone: 'accent',
                },
                {
                  type: 'text-input',
                  id: 'shareLink',
                  label: '分享链接 / 文案',
                  placeholder: '粘贴网易云 / QQ / 汽水 / Apple / 酷狗 / 酷我 / 波点 / 咪咕 / 番茄 的一起看链接',
                  submitLabel: '解析分享',
                  action: 'parseLink',
                  hint: '文案中带《歌名》或“歌名 - 歌手”时识别最准。',
                  multiline: true,
                  rows: 3,
                },
              ],
            },
            {
              title: '识别结果',
              blocks: [
                {
                  type: 'kv-grid',
                  columns: 3,
                  items: [
                    { label: '平台', value: cfg.lastPlatform ? platform.label : '—', accent: !!cfg.lastPlatform },
                    { label: '曲目标识', value: cfg.lastId || '—', muted: !cfg.lastId },
                    { label: '识别关键词', value: cfg.lastKeyword || '—', muted: !cfg.lastKeyword },
                  ],
                },
                {
                  type: 'button-row',
                  buttons: [
                    {
                      id: 'playTogether',
                      label: parsing ? '匹配中…' : '一起听开播',
                      action: 'playTogether',
                      variant: 'primary',
                      loading: parsing,
                      disabled: parsing || !cfg.lastKeyword,
                    },
                  ],
                },
              ],
            },
            {
              title: '支持的音乐平台',
              blocks: [
                {
                  type: 'media-grid',
                  columns: 3,
                  emptyText: '暂无平台',
                  items: platformItems,
                },
              ],
            },
            {
              title: '房间口令（本地备忘）',
              blocks: [
                {
                  type: 'kv-grid',
                  columns: 2,
                  items: [
                    { label: '我的口令', value: cfg.roomCode || '未生成', accent: !!cfg.roomCode },
                    { label: '说明', value: '口头告知好友', muted: true },
                  ],
                },
                {
                  type: 'button-row',
                  buttons: [
                    { id: 'createRoom', label: '生成房间口令', action: 'createRoom', variant: 'secondary' },
                    { id: 'copyRoom', label: '复制口令', action: 'copyRoom', variant: 'secondary', disabled: !cfg.roomCode },
                  ],
                },
                {
                  type: 'text-input',
                  id: 'joinRoom',
                  label: '输入好友口令',
                  placeholder: '6 位房间口令',
                  submitLabel: '记下加入口令',
                  action: 'joinRoom',
                },
              ],
            },
            {
              blocks: [
                {
                  type: 'notice',
                  tone: 'info',
                  text: '本插件不搭建实时同步服务器：解析链接后在本机曲库匹配同名曲目开播，与好友各自由本机播放同一首；逐句进度同步请使用各平台官方一起听房间。跨平台曲目以本机曲库可匹配到的版本为准。',
                },
              ],
            },
          ],
        };
      },

      async onAction(action, payload) {
        if (action === 'parseLink') {
          const text = String((payload && payload.value) || '').trim();
          const parsed = parseShare(text);
          if (!parsed) {
            ctx.ui.toast('未识别到有效分享内容');
            return;
          }
          await save({
            lastPlatform: parsed.platformId,
            lastKeyword: parsed.keyword,
            lastTitle: parsed.title,
            lastId: parsed.id,
          });
          ctx.ui.haptic('selection');
          ctx.ui.toast(`识别到${parsed.platformLabel}${parsed.title ? `：${parsed.title}` : ''}`);
          return;
        }
        if (action === 'playTogether') {
          await matchAndPlay(cfg.lastKeyword);
          return;
        }
        if (action === 'createRoom') {
          const code = makeRoomCode();
          await save({ roomCode: code });
          ctx.ui.haptic('success');
          ctx.ui.toast(`房间口令：${code}`);
          return;
        }
        if (action === 'copyRoom') {
          if (ctx.ui && typeof ctx.ui.copy === 'function') {
            await ctx.ui.copy(cfg.roomCode);
            ctx.ui.toast('口令已复制');
          } else {
            ctx.ui.toast(`口令：${cfg.roomCode}`);
          }
          return;
        }
        if (action === 'joinRoom') {
          const code = String((payload && payload.value) || '').trim().toUpperCase();
          if (!code) {
            ctx.ui.toast('请输入 6 位口令');
            return;
          }
          await save({ roomCode: code });
          ctx.ui.toast(`已记下口令 ${code}`);
          return;
        }
        if (action === 'noop') return;
      },
    });
  },

  teardown() {},
});
