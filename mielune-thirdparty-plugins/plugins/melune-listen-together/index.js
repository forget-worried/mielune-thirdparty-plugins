// melune-listen-together v0.0.3 — 一起听（自建中继房间 · 直达同曲匹配）(melune-ext/v1)
// 粘贴各音乐平台的一起看 / 分享链接或文案：自动去噪、拆分歌名与歌手，联合检索打分，
// 粘贴即匹配同一首开播；候选曲目可手动点选。配合自建 HTTP 中继跨端对齐曲目与播放/暂停。
// 边界：宿主插件沙箱不暴露播放进度读取与拖动接口，只能对齐曲目与播放/暂停，无法逐句锁定进度；
//       中继地址需自行部署（参考 scripts/relay-server.mjs），未配置时退化为离线邀请口令对齐。

const CONFIG_KEY = 'together.config.v3';
const TOKEN_PREFIX = 'melune-together.';
const POLL_INTERVAL_MS = 5000;
const MAX_CANDIDATES = 8;

const PLATFORMS = [
  { id: 'netease', label: '网易云', color: '#C20C0C', match: /music\.163\.com|163cn\.tv/i },
  { id: 'qq', label: 'QQ音乐', color: '#31C27C', match: /y\.qq\.com|c\.y\.qq|u\.y\.qq|qq\.com/i },
  { id: 'qishui', label: '汽水音乐', color: '#1D6FF2', match: /qishui|music\.douyin\.com|douyin\.com\/music/i },
  { id: 'apple', label: 'Apple', color: '#FA243C', match: /music\.apple\.com|apple\.com\/music/i },
  { id: 'kugou', label: '酷狗', color: '#2B6CE5', match: /kugou\.com|kugou/i },
  { id: 'kuwo', label: '酷我', color: '#FFB017', match: /kuwo\.cn/i },
  { id: 'bodian', label: '波点', color: '#7C5CFF', match: /bodian|h5app\.kuwo\.cn\/m\/bodian/i },
  { id: 'migu', label: '咪咕', color: '#0085D0', match: /migu\.cn|migu/i },
  { id: 'fanqie', label: '番茄音乐', color: '#FF6A00', match: /fanqie|fanqienovel/i },
];

const DEFAULTS = {
  relayBase: '',
  roomCode: '',
  role: '', // '' | 'host' | 'guest'
  lastPlatform: '',
  lastKeyword: '',
  lastTitle: '',
  lastArtist: '',
  lastId: '',
  lastTrack: null,
  candidates: [],
  remoteTitle: '',
  remoteArtist: '',
  remoteHash: '',
  remotePlaying: false,
  remoteTs: 0,
  remoteFrom: '',
};

const NOISE_RE = /(网易云音乐|QQ音乐|汽水音乐|Apple\s*Music|苹果音乐|酷狗音乐|酷我音乐|波点音乐|咪咕音乐|番茄音乐|一起来听|一起看|分享歌曲|分享[：:]?|歌曲|复制这条信息[，,]?|复制口令[，,]?|打开(我|网易云|QQ|汽水|酷狗|酷我|咪咕|番茄)?|来听这首|来听|快来听听?|这首|点击链接|https?:\/\/\S+|@\S+)/gi;
const VERSION_WORDS = /live|现场|演唱会|伴奏|翻唱|cover|remix|dj版|纯音乐|钢琴版|吉他版|小提琴|古筝|民乐|official|mv|铃声|加速版|降速版|demo|小样|管弦乐|舞曲版/i;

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
    /[?&](?:song|songid|song_id|id|mid|musicid|music_id|hash|disstid|playlistId|collection|album|albumId)=([A-Za-z0-9_/-]+)/i,
    /\/(?:song|songDetail|songdetail|play_detail|playlist|playlist_detail|album|songlist|music)\/([A-Za-z0-9_/-]+)/i,
    /\b(\d{6,})\b/,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m && m[1]) return m[1].slice(0, 64);
  }
  return '';
}

function splitTitleArtist(cleaned) {
  const parts = cleaned.split(/[-—–|·，,、]/);
  const title = (parts[0] || '').trim();
  const artist = (parts[1] || '').trim();
  return { title, artist };
}

function escapeReg(s) { return String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

function extractTitleArtist(text) {
  const quoted = text.match(/《([^》]+)》/) || text.match(/“([^”]+)”/) || text.match(/「([^」]+)」/);
  const cleaned = text
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[《》“”「」【】\[\]()（）]/g, ' ')
    .replace(NOISE_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  let title = '', artist = '';
  if (quoted && quoted[1]) {
    const sp = splitTitleArtist(quoted[1]);
    title = sp.title; artist = sp.artist;
    if (!artist && cleaned) {
      const rest = cleaned.replace(new RegExp(escapeReg(title), 'g'), ' ').replace(NOISE_RE, ' ').trim();
      if (rest && !/^[A-Za-z0-9_/.-]+$/.test(rest)) artist = rest;
    }
  } else {
    if (!cleaned) return { title: '', artist: '' };
    const sp = splitTitleArtist(cleaned);
    title = sp.title; artist = sp.artist;
  }
  if (title.length > 30 || /^[A-Za-z0-9_/.-]+$/.test(title)) return { title: '', artist: '' };
  return { title, artist };
}

function parseShare(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;

  // 离线邀请口令：melune-together.<base64url-json>
  if (raw.startsWith(TOKEN_PREFIX)) {
    const decoded = decodeToken(raw.slice(TOKEN_PREFIX.length));
    if (decoded) {
      return {
        platformId: decoded.platform || 'invite',
        platformLabel: '一起听邀请',
        id: decoded.hash || '',
        title: decoded.title || '',
        artist: decoded.artist || '',
        keyword: decoded.keyword || decoded.title || '',
        fromToken: true,
      };
    }
  }

  const platform = detectPlatform(raw);
  const id = extractId(raw);
  const { title, artist } = extractTitleArtist(raw);
  const keyword = title ? (artist ? `${title} ${artist}` : title) : platform ? `${platform.label} ${id}` : '';
  return {
    platformId: platform ? platform.id : 'unknown',
    platformLabel: platform ? platform.label : '未识别平台',
    id,
    title,
    artist,
    keyword,
  };
}

function norm(s) {
  return String(s || '').toLowerCase().replace(/[\s\-_·,，.。!！?？'’'"“”()（）]/g, '');
}

// 去掉括号标注后再做核心名比较（括号内常是版本 / 专辑 / 现场标注）
function coreName(s) {
  return norm(String(s || '').replace(/\([^)]*\)|（[^）]*）|\[[^\]]*\]|【[^】]*】/g, ''));
}

function artistNames(song) {
  const names = [];
  if (song.artist) names.push(...String(song.artist).split(/[\/、,，&]/));
  if (Array.isArray(song.artists)) {
    for (const a of song.artists) if (a && a.name) names.push(a.name);
  }
  return names.map((n) => n.trim()).filter(Boolean);
}

function scoreTrack(song, title, artist) {
  const t = coreName(song.title);
  const a = artistNames(song).map(coreName).join(' ');
  const nt = coreName(title);
  const na = coreName(artist);
  let sc = 0;
  if (nt) {
    if (t === nt) sc += 12;
    else if (t.includes(nt) || nt.includes(t)) sc += 7;
  }
  if (na) {
    if (a === na) sc += 8;
    else if (a.includes(na) || na.includes(a)) sc += 4;
  }
  // 版本惩罚：目标是原唱时，避开 live / 伴奏 / 翻唱 / remix 等版本
  const blob = `${song.title || ''} ${song.artist || ''}`.toLowerCase();
  if (VERSION_WORDS.test(blob) && !VERSION_WORDS.test(String(title || ''))) sc -= 4;
  if (song.isGray) sc -= 2;
  return sc;
}

function toTrack(song) {
  return {
    id: String(song.id || song.hash || ''),
    hash: String(song.hash || ''),
    title: String(song.title || ''),
    artist: String(song.artist || ''),
    album: String(song.album || ''),
    albumId: song.albumId != null ? song.albumId : undefined,
    mixSongId: song.mixSongId != null ? song.mixSongId : undefined,
    duration: Number(song.duration || song.durationSec || 0),
    coverUrl: String(song.coverUrl || ''),
  };
}

function fmtDur(sec) {
  const n = Number(sec) || 0;
  if (!n) return '';
  const m = Math.floor(n / 60);
  const s = Math.round(n % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function makeRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i += 1) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

function b64encode(str) {
  try {
    if (typeof btoa === 'function') return btoa(unescape(encodeURIComponent(str)));
  } catch (err) { /* fallback below */ }
  return '';
}

function b64decode(b64) {
  try {
    if (typeof atob === 'function') return decodeURIComponent(escape(atob(b64)));
  } catch (err) { /* ignore */ }
  return '';
}

function encodeToken(payload) {
  const json = JSON.stringify(payload);
  const b64 = b64encode(json).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${TOKEN_PREFIX}${b64}`;
}

function decodeToken(token) {
  try {
    const b64 = token.replace(/-/g, '+').replace(/_/g, '/');
    const json = b64decode(b64);
    if (!json) return null;
    const obj = JSON.parse(json);
    return obj && typeof obj === 'object' ? obj : null;
  } catch (err) {
    return null;
  }
}

module.exports = defineMelunePlugin({
  async setup(ctx) {
    let cfg = await ctx.storage.get(CONFIG_KEY, DEFAULTS);
    cfg = { ...DEFAULTS, ...(cfg && typeof cfg === 'object' ? cfg : {}) };
    let parsing = false;
    let pollTimer = null;

    function httpAvailable() {
      return !!(ctx.http && typeof ctx.http.request === 'function');
    }

    function relayBase() {
      return String(cfg.relayBase || '').trim().replace(/\/+$/, '');
    }

    function relayUrl(code) {
      return `${relayBase()}/rooms/${encodeURIComponent(code)}`;
    }

    async function relayPush(state) {
      if (!httpAvailable() || !relayBase() || !cfg.roomCode) return false;
      const body = JSON.stringify(state);
      const headers = { 'Content-Type': 'application/json' };
      try {
        let res = await ctx.http.request({ method: 'PUT', url: relayUrl(cfg.roomCode), headers, body, readTimeoutMs: 8000 });
        if (res && (res.status === 405 || res.status === 404)) {
          res = await ctx.http.request({ method: 'POST', url: relayUrl(cfg.roomCode), headers, body, readTimeoutMs: 8000 });
        }
        return !!(res && res.status >= 200 && res.status < 300);
      } catch (err) {
        ctx.log('warn', `中继推送失败：${(err && err.message) || err}`);
        return false;
      }
    }

    async function relayPull(code) {
      if (!httpAvailable() || !relayBase()) return null;
      try {
        const res = await ctx.http.request({ method: 'GET', url: relayUrl(code), headers: {}, readTimeoutMs: 8000 });
        if (!res || res.status === 404 || !res.body) return null;
        if (res.status < 200 || res.status >= 300) return null;
        return JSON.parse(res.body);
      } catch (err) {
        ctx.log('warn', `中继拉取失败：${(err && err.message) || err}`);
        return null;
      }
    }

    async function save(next) {
      cfg = { ...cfg, ...next };
      await ctx.storage.set(CONFIG_KEY, cfg);
      ctx.ui.refreshPanel();
    }

    function currentTrack() {
      if (ctx.player && typeof ctx.player.getCurrentTrack === 'function') {
        return ctx.player.getCurrentTrack();
      }
      return null;
    }

    function isPlaying() {
      if (ctx.player && typeof ctx.player.isPlaying === 'function') return ctx.player.isPlaying();
      return false;
    }

    function sameTrack(a, b) {
      if (!a || !b) return false;
      if (a.hash && b.hash && String(a.hash) === String(b.hash)) return true;
      return coreName(a.title) && coreName(a.title) === coreName(b.title) && (!coreName(a.artist) || !coreName(b.artist) || coreName(a.artist) === coreName(b.artist));
    }

    // 联合检索 + 打分排序，返回最佳曲目、其余候选与弱匹配标记
    async function resolveTracks(title, artist, preferHash) {
      if (!ctx.kugou || typeof ctx.kugou.searchSongs !== 'function') return null;
      const queries = [...new Set([
        title && artist ? `${title} ${artist}` : '',
        title || '',
        artist && title ? `${artist} ${title}` : '',
      ].filter(Boolean))];
      const pool = new Map();
      for (const q of queries) {
        try {
          const res = await ctx.kugou.searchSongs(q, 1, 15);
          const songs = res && Array.isArray(res.songs) ? res.songs : [];
          for (const s of songs) {
            const t = toTrack(s);
            const key = t.hash || t.title;
            if (!key || pool.has(key)) continue;
            const sc = scoreTrack(t, title, artist) + (preferHash && t.hash && t.hash === preferHash ? 20 : 0);
            pool.set(key, { ...t, score: sc });
          }
        } catch (err) {
          ctx.log('warn', `曲目子查询失败：${(err && err.message) || err}`);
        }
      }
      const all = [...pool.values()].sort((x, y) => y.score - x.score);
      if (!all.length) return null;
      const best = all[0];
      const weak = best.score < 6;
      return { best, rest: all.slice(1), candidates: all.slice(0, MAX_CANDIDATES), weak };
    }

    async function playTrackList(first, rest) {
      const tracks = [first, ...rest.filter((t) => t && t.hash !== first.hash)];
      if (ctx.player && typeof ctx.player.playTracks === 'function') {
        await ctx.player.playTracks(tracks, 0);
      }
    }

    async function playResolved(title, artist, preferHash) {
      const resolved = await resolveTracks(title, artist, preferHash);
      if (!resolved) {
        ctx.ui.toast('未在本机曲库匹配到该曲目');
        return null;
      }
      await playTrackList(resolved.best, resolved.rest);
      await save({
        lastTitle: resolved.best.title,
        lastArtist: resolved.best.artist,
        lastTrack: resolved.best,
        lastKeyword: title || resolved.best.title,
        candidates: resolved.candidates,
      });
      ctx.ui.haptic('success');
      ctx.ui.toast(`${resolved.weak ? '弱匹配，请从下方候选挑选' : '已匹配'}「${resolved.best.title}」${resolved.best.artist ? ` - ${resolved.best.artist}` : ''}`);
      return resolved.best;
    }

    async function playCandidate(hash) {
      const list = Array.isArray(cfg.candidates) ? cfg.candidates : [];
      const target = list.find((t) => t.hash === hash) || list[0];
      if (!target) return;
      await playTrackList(target, list.filter((t) => t.hash !== target.hash));
      await save({ lastTrack: target, lastTitle: target.title, lastArtist: target.artist });
      ctx.ui.haptic('selection');
      if (cfg.role === 'host') await pushHostState();
    }

    async function pushHostState() {
      if (cfg.role !== 'host' || !cfg.roomCode) return;
      const cur = currentTrack();
      const track = cur || cfg.lastTrack;
      if (!track) return;
      const ok = await relayPush({
        v: 1,
        code: cfg.roomCode,
        role: 'host',
        track: {
          title: track.title,
          artist: track.artist,
          hash: track.hash,
          album: track.album,
          coverUrl: track.coverUrl,
          duration: track.duration,
          keyword: cfg.lastKeyword,
          platform: cfg.lastPlatform,
        },
        playing: isPlaying(),
        ts: Date.now(),
      });
      if (!ok && relayBase()) ctx.ui.toast('中继推送失败，检查中继地址或网络');
    }

    async function pollRemote() {
      if (cfg.role !== 'guest' || !cfg.roomCode) return;
      const state = await relayPull(cfg.roomCode);
      if (!state || !state.track) return;
      const remote = state.track;
      await save({
        remoteTitle: remote.title || '',
        remoteArtist: remote.artist || '',
        remoteHash: remote.hash || '',
        remotePlaying: Boolean(state.playing),
        remoteTs: Number(state.ts || 0),
        remoteFrom: state.role === 'host' ? '房主' : '对方',
      });
      const cur = currentTrack();
      if (!sameTrack(cur, remote)) {
        const played = await playResolved(remote.title, remote.artist, remote.hash);
        if (played) return;
      }
      // 播放 / 暂停镜像（进度位置无法跨端同步）
      if (state.playing === false && isPlaying()) {
        await ctx.player.pause();
      }
    }

    function startPolling() {
      stopPolling();
      if (cfg.role === 'guest' && relayBase()) {
        pollTimer = setInterval(() => { void pollRemote(); }, POLL_INTERVAL_MS);
      }
    }

    function stopPolling() {
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    }

    // 房主切歌 / 暂停后自动把当前状态推到中继
    if (ctx.player && typeof ctx.player.onTrackChange === 'function') {
      ctx.player.onTrackChange(() => { void pushHostState(); });
    }

    async function matchAndPlay(keyword, title, artist, preferHash) {
      if (!ctx.kugou || typeof ctx.kugou.searchSongs !== 'function') {
        ctx.ui.toast('当前宿主未开放曲库检索权限');
        return;
      }
      if (!title && !keyword) {
        ctx.ui.toast('未能识别曲目，请粘贴包含歌名的分享文案');
        return;
      }
      parsing = true;
      ctx.ui.refreshPanel();
      try {
        const best = await playResolved(title || keyword, artist, preferHash);
        if (best && cfg.role === 'host') await pushHostState();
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
        if (cfg.roomCode) return { text: `${cfg.role === 'host' ? '房主' : '客人'} ${cfg.roomCode}`, tone: 'accent' };
        return { text: '一起听', tone: 'muted' };
      },

      render() {
        const platform = platformById(cfg.lastPlatform);
        const synced = cfg.remoteTs ? new Date(cfg.remoteTs).toLocaleTimeString() : '—';
        const relayConfigured = !!relayBase();
        const candidates = Array.isArray(cfg.candidates) ? cfg.candidates : [];

        const platformItems = PLATFORMS.map((p) => ({
          id: `plat-${p.id}`,
          title: p.label,
          subtitle: p.id === cfg.lastPlatform ? '本次识别' : '支持',
          badge: p.id === cfg.lastPlatform ? '已识别' : undefined,
          placeholderColor: p.color,
          action: 'noop',
          payload: {},
        }));

        const candidateItems = candidates.slice(0, MAX_CANDIDATES).map((t, idx) => ({
          id: `cand-${t.hash || idx}`,
          title: t.title,
          artist: t.artist,
          album: t.album,
          coverUrl: t.coverUrl,
          durationText: fmtDur(t.duration),
          badge: idx === 0 ? '推荐' : undefined,
          badgeTone: idx === 0 ? 'accent' : 'muted',
          active: cfg.lastTrack && cfg.lastTrack.hash === t.hash,
          action: 'playCandidate',
          payload: { hash: t.hash },
        }));

        return {
          subtitle: '粘贴链接即自动匹配同一首 · 建房对齐播放状态',
          sections: [
            {
              blocks: [
                {
                  type: 'hero-banner',
                  title: '一起听',
                  subtitle: cfg.lastTitle ? `正在识别：${cfg.lastTitle}${cfg.lastArtist ? ` - ${cfg.lastArtist}` : ''}` : '把好友发来的一起看 / 分享链接贴进来，自动匹配开播',
                  badge: cfg.roomCode ? `${cfg.role === 'host' ? '房主' : '客人'} ${cfg.roomCode}` : '未建房',
                  tone: 'accent',
                },
                {
                  type: 'text-input',
                  id: 'shareLink',
                  label: '分享链接 / 邀请口令',
                  placeholder: '粘贴网易云 / QQ / 汽水 / Apple / 酷狗 / 酷我 / 波点 / 咪咕 / 番茄 的链接，或一起听邀请口令',
                  submitLabel: '解析并一起听',
                  action: 'parseLink',
                  hint: '粘贴后自动识别歌名与歌手并匹配开播；文案带《歌名》或“歌名 - 歌手”时最准。',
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
                    { label: '歌手', value: cfg.lastArtist || '—', muted: !cfg.lastArtist },
                    { label: '识别关键词', value: cfg.lastKeyword || '—', muted: !cfg.lastKeyword },
                  ],
                },
                {
                  type: 'button-row',
                  buttons: [
                    {
                      id: 'playTogether',
                      label: parsing ? '匹配中…' : '重新匹配开播',
                      action: 'playTogether',
                      variant: 'primary',
                      loading: parsing,
                      disabled: parsing || (!cfg.lastKeyword && !cfg.lastTitle),
                    },
                  ],
                },
              ],
            },
            ...(candidateItems.length ? [{
              title: '匹配候选（点选切换）',
              blocks: [
                {
                  type: 'track-list',
                  title: '',
                  emptyText: '暂无候选',
                  items: candidateItems,
                },
              ],
            }] : []),
            {
              title: '中继房间（自建）',
              blocks: [
                {
                  type: 'text-input',
                  id: 'relayBase',
                  label: '中继服务地址',
                  value: cfg.relayBase,
                  placeholder: 'https://your-relay.example.com',
                  submitLabel: '保存中继地址',
                  action: 'saveRelay',
                  hint: relayConfigured ? '已配置中继，房间状态可跨设备对齐。' : '未配置时仅支持离线邀请口令，无法跨设备同步。',
                },
                {
                  type: 'kv-grid',
                  columns: 2,
                  items: [
                    { label: '房间口令', value: cfg.roomCode || '未生成', accent: !!cfg.roomCode },
                    { label: '我的角色', value: cfg.role === 'host' ? '房主' : cfg.role === 'guest' ? '客人' : '—', muted: !cfg.role },
                    { label: '对方曲目', value: cfg.remoteTitle || '—', muted: !cfg.remoteTitle },
                    { label: '最近同步', value: synced, muted: !cfg.remoteTs },
                  ],
                },
                {
                  type: 'button-row',
                  buttons: [
                    { id: 'createRoom', label: '建房（房主）', action: 'createRoom', variant: 'primary', disabled: !!cfg.roomCode },
                    { id: 'joinRoom', label: '加入房间', action: 'joinRoom', variant: 'secondary', disabled: !!cfg.roomCode },
                    { id: 'copyInvite', label: '复制邀请', action: 'copyInvite', variant: 'secondary', disabled: !cfg.lastTrack && !cfg.lastTitle },
                    { id: 'syncNow', label: '立即同步', action: 'syncNow', variant: 'secondary', disabled: cfg.role !== 'guest' },
                    { id: 'leaveRoom', label: '离开房间', action: 'leaveRoom', variant: 'danger', disabled: !cfg.roomCode },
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
              blocks: [
                {
                  type: 'notice',
                  tone: 'info',
                  text: '房间需配合自建 HTTP 中继（参考插件源 scripts/relay-server.mjs）：房主推送当前曲目与播放/暂停，客人轮询对齐。宿主插件沙箱不暴露进度读取与拖动接口，因此只能对齐同一首与播放/暂停，无法逐句锁定播放进度；跨平台曲目以本机曲库可匹配到的版本为准。',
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
            lastArtist: parsed.artist,
            lastId: parsed.id,
          });
          ctx.ui.haptic('selection');
          // 粘贴即自动匹配开播（无需再点开播按钮）
          if (parsed.title || parsed.keyword) {
            await matchAndPlay(parsed.keyword, parsed.title, parsed.artist, parsed.id);
          } else {
            ctx.ui.toast(`识别到${parsed.platformLabel}，但未提取到歌名，请补充歌名后重试`);
          }
          return;
        }

        if (action === 'saveRelay') {
          const base = String((payload && payload.value) || '').trim();
          await save({ relayBase: base });
          startPolling();
          ctx.ui.toast(base ? '中继地址已保存' : '已清空中继地址');
          return;
        }

        if (action === 'playTogether') {
          await matchAndPlay(cfg.lastKeyword, cfg.lastTitle, cfg.lastArtist, cfg.lastId);
          return;
        }

        if (action === 'playCandidate') {
          await playCandidate(String((payload && payload.hash) || ''));
          return;
        }

        if (action === 'createRoom') {
          const code = makeRoomCode();
          await save({ roomCode: code, role: 'host' });
          startPolling();
          await pushHostState();
          ctx.ui.haptic('success');
          ctx.ui.toast(`已建房 ${code}，把邀请发给好友加入`);
          return;
        }

        if (action === 'joinRoom') {
          const code = String((payload && payload.value) || '').trim().toUpperCase();
          if (!code) {
            ctx.ui.toast('请输入 6 位房间口令');
            return;
          }
          await save({ roomCode: code, role: 'guest' });
          startPolling();
          await pollRemote();
          ctx.ui.haptic('success');
          ctx.ui.toast(`已加入房间 ${code}，正在对齐…`);
          return;
        }

        if (action === 'copyInvite') {
          const track = cfg.lastTrack || { title: cfg.lastTitle, artist: cfg.lastArtist, hash: cfg.lastId, keyword: cfg.lastKeyword, platform: cfg.lastPlatform };
          if (!track || !track.title) {
            ctx.ui.toast('请先解析并开播一首曲目');
            return;
          }
          const token = encodeToken({
            title: track.title,
            artist: track.artist || '',
            hash: track.hash || '',
            album: track.album || '',
            duration: track.duration || 0,
            keyword: cfg.lastKeyword || track.title,
            platform: cfg.lastPlatform || '',
            ts: Date.now(),
          });
          if (ctx.ui && typeof ctx.ui.copy === 'function') {
            await ctx.ui.copy(token);
          }
          ctx.ui.toast('邀请口令已复制，发给好友粘贴即可');
          return;
        }

        if (action === 'syncNow') {
          await pollRemote();
          ctx.ui.toast('已手动同步一次');
          return;
        }

        if (action === 'leaveRoom') {
          stopPolling();
          await save({
            roomCode: '',
            role: '',
            remoteTitle: '',
            remoteArtist: '',
            remoteHash: '',
            remotePlaying: false,
            remoteTs: 0,
            remoteFrom: '',
            candidates: [],
          });
          ctx.ui.toast('已离开房间');
          return;
        }

        if (action === 'noop') return;
      },
    });
  },

  teardown() {
    // 轮询句柄在闭包内；宿主重载时由运行时回收，这里保留空钩子对齐契约。
  },
});
