// melune-multi-import v2.0.0 — 全源导入 · 多平台歌单工作台 (melune-ext/v1)
// 底层重写：整合 网易云源 v1.6.3 / QQ音乐 v1.4.2 / 汽水音乐 v1.4.2（Hayden Xue @HaydenXue, MIT）
// 的端侧登录、歌单直读、4 并发匹配导入与音源解析能力；另含智能链接路由、酷狗直转、通用文本导入。
// 所有请求均由本机直连平台官方公开接口，不经任何中转服务器；登录凭证只保存在插件隔离沙箱。

const VERSION_PENALTY_RE =
  /\b(dj|remix|live|karaoke|instrumental|cover|mashup)\b|伴奏|纯音乐|翻唱|铃声|串烧|慢摇|电音|现场版|吉他版|钢琴版/i;
const UNIVERSAL_MAX_TRACKS = 2000;
const UNIVERSAL_BATCH_SIZE = 8;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, Math.max(0, ms || 0)));
}

function normalizeText(input) {
  return String(input || '')
    .toLowerCase()
    .replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/[（(\[【][^）)\]】]{0,40}[）)\]】]/g, ' ')
    .replace(/[^\p{L}\p{N}\u4e00-\u9fff]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitArtistTokens(artist) {
  return String(artist || '')
    .split(/\s*(?:\/|、|&|,|，|\||;|\bfeat\.?\b|\bft\.?\b|\bx\b)\s*/i)
    .map((s) => normalizeText(s))
    .filter((s) => s.length >= 1);
}

function formatDuration(sec) {
  const s = Math.max(0, Math.round(Number(sec || 0)));
  if (!s) return '';
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

function parsePlainTextTracks(rawText) {
  const lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
  const out = [];
  const seen = new Set();
  for (const rawLine of lines) {
    let line = rawLine.trim();
    if (!line || line.startsWith('#') || /^https?:\/\//i.test(line)) continue;
    line = line.replace(/^(?:\[\d+\]|\(?\d{1,4}\)?[.)、\s-]+|[-•·]\s+)/, '').trim();
    if (!line) continue;
    let title = '';
    let artist = '';
    const bookMatch = /^《([^》]+)》\s*(?:[-—/|·]\s*)?(.*)$/.exec(line);
    if (bookMatch) {
      title = bookMatch[1].trim();
      artist = (bookMatch[2] || '').trim();
    } else {
      const sepMatch = /^(.+?)\s+(?:-|—|–|\/|\|)\s+(.+)$/.exec(line);
      if (sepMatch) {
        title = sepMatch[1].trim();
        artist = sepMatch[2].trim();
      } else {
        const tightDash = /^([^-\n]{2,}?)-([^-\n]{1,})$/.exec(line);
        if (tightDash) {
          title = tightDash[1].trim();
          artist = tightDash[2].trim();
        } else {
          title = line;
        }
      }
    }
    title = title.replace(/^["'《「『]+|["'》」』]+$/g, '').trim();
    artist = artist.replace(/^["'《「『]+|["'》」』]+$/g, '').trim();
    if (!title) continue;
    const dedupeKey = `${normalizeText(title)}::${normalizeText(artist)}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    out.push({ title, artist, durationSec: 0 });
    if (out.length >= UNIVERSAL_MAX_TRACKS) break;
  }
  return out;
}

function scoreCandidate(source, candidate) {
  if (!candidate || !candidate.hash) return -999;
  const srcTitleRaw = String(source.title || '');
  const srcTitle = normalizeText(srcTitleRaw);
  const candTitleRaw = String(candidate.title || '');
  const candTitle = normalizeText(candTitleRaw);
  if (!srcTitle || !candTitle) return 0;
  let score = 0;
  if (candTitle === srcTitle) {
    score += 52;
  } else if (candTitle.includes(srcTitle) || srcTitle.includes(candTitle)) {
    const ratio = Math.min(candTitle.length, srcTitle.length) / Math.max(candTitle.length, srcTitle.length, 1);
    score += Math.round(24 + ratio * 20);
  } else {
    const srcWords = srcTitle.split(' ').filter(Boolean);
    const hits = srcWords.filter((w) => candTitle.includes(w)).length;
    if (srcWords.length > 0 && hits > 0) {
      score += Math.round((hits / srcWords.length) * 26);
    }
  }
  const srcArtists = splitArtistTokens(source.artist);
  const candArtists = splitArtistTokens(candidate.artist);
  if (srcArtists.length > 0 && candArtists.length > 0) {
    let artistMatched = false;
    for (const sa of srcArtists) {
      if (candArtists.some((ca) => ca === sa || ca.includes(sa) || sa.includes(ca))) {
        artistMatched = true;
        break;
      }
    }
    score += artistMatched ? 34 : -10;
  } else if (srcArtists.length === 0) {
    score += 10;
  }
  const srcDur = Number(source.durationSec || 0);
  const candDur = Number(candidate.duration || 0);
  if (srcDur > 20 && candDur > 20) {
    const diff = Math.abs(srcDur - candDur);
    if (diff <= 4) score += 16;
    else if (diff <= 12) score += 8;
    else if (diff > 45) score -= 18;
  }
  if (VERSION_PENALTY_RE.test(candTitleRaw) && !VERSION_PENALTY_RE.test(srcTitleRaw)) {
    score -= 34;
  }
  if (candidate.isGray) score -= 12;
  return score;
}

function pickBestCandidate(source, candidates) {
  if (!Array.isArray(candidates) || !candidates.length) return null;
  let best = null;
  let bestScore = -999;
  for (const cand of candidates) {
    const s = scoreCandidate(source, cand);
    if (s > bestScore) {
      bestScore = s;
      best = cand;
    }
  }
  return bestScore >= 38 ? { song: best, score: bestScore } : null;
}

function isPlaylistCapacityError(err) {
  const msg = String((err && (err.message || err.errmsg)) || err || '');
  return /上限|已满|最多|超过|limit|max\s*(?:track|song|size|count)|exceed|full|overflow/i.test(msg);
}

function buildSplitPlaylistName(baseName, volumeIndex) {
  const clean = String(baseName || '导入歌单').trim() || '导入歌单';
  if (volumeIndex <= 1) return clean.slice(0, 40);
  const suffix = ` (${volumeIndex})`;
  return `${clean.slice(0, Math.max(1, 40 - suffix.length))}${suffix}`;
}

function msToSec(v) {
  const n = Number(v || 0);
  if (!n) return 0;
  return n > 1000 ? Math.round(n / 1000) : Math.round(n);
}

const HUB_ICON_PATHS = {
  'playlist-add': '<path fill="none" stroke="#ffffff" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 8H5m0 4h9m-3 4H5m10 0h6m-3-3v6"/>',
  music: '<g fill="none" stroke="#ffffff" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M3 17a3 3 0 1 0 6 0a3 3 0 0 0-6 0m10 0a3 3 0 1 0 6 0a3 3 0 0 0-6 0"/><path d="M9 17V4h10v13M9 8h10"/></g>',
  sparkles: '<path fill="none" stroke="#ffffff" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 18a2 2 0 0 1 2 2a2 2 0 0 1 2-2a2 2 0 0 1-2-2a2 2 0 0 1-2 2m0-12a2 2 0 0 1 2 2a2 2 0 0 1 2-2a2 2 0 0 1-2-2a2 2 0 0 1-2 2M9 18a6 6 0 0 1 6-6a6 6 0 0 1-6-6a6 6 0 0 1-6 6a6 6 0 0 1 6 6"/>',
  headphones: '<g fill="none" stroke="#ffffff" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M4 15a2 2 0 0 1 2-2h1a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zm11 0a2 2 0 0 1 2-2h1a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2z"/><path d="M4 15v-3a8 8 0 0 1 16 0v3"/></g>',
  'wave-sine': '<path fill="none" stroke="#ffffff" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 12h-2c-.894 0-1.662-.857-1.761-2c-.296-3.45-.749-6-2.749-6s-2.5 3.582-2.5 8s-.5 8-2.5 8s-2.452-2.547-2.749-6c-.1-1.147-.867-2-1.763-2h-2"/>',
};
const HUB_COVER_CACHE = {};
function hubCover(iconKey, from, to) {
  const key = `${iconKey}|${from}|${to}`;
  if (HUB_COVER_CACHE[key]) return HUB_COVER_CACHE[key];
  const path = HUB_ICON_PATHS[iconKey] || HUB_ICON_PATHS['playlist-add'];
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">' +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>` +
    '<rect width="96" height="96" rx="24" fill="url(#g)"/>' +
    `<g transform="translate(24 24) scale(2)">${path}</g>` +
    '</svg>';
  const uri = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  HUB_COVER_CACHE[key] = uri;
  return uri;
}


// ===== 内嵌来源：setupNetease =====
async function setupNetease(ctx) {
    const STORAGE_AUTH_KEY = 'ncm.auth.v1';
    const STORAGE_PREFS_KEY = 'ncm.prefs.v1';
    const STORAGE_DEVICE_KEY = 'ncm.device.v2';
    const STORAGE_PUBLIC_KEY = 'ncm.public.v1';
    const EAPI_KEY = 'e82ckenh8dichen8';
    const NCM_PC_APPVER = '3.0.18.203152';
    const NCM_PC_VERSIONCODE = '3001800';
    const NCM_PC_OSVER = 'Microsoft-Windows-10-Professional-build-22631-64bit';
    const NCM_PC_UA =
      'Mozilla/5.0 (Windows NT 10.0; WOW64) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/91.0.4472.164 NeteaseMusicDesktop/3.0.18.203152';

    const CURATED_CHARTS = [
      { id: '19723756', name: '云音乐飙升榜', sub: '每日急速升温', color: '#e11d48', coverUrl: '' },
      { id: '3778678', name: '云音乐热歌榜', sub: '全网高热金曲', color: '#ea580c', coverUrl: '' },
      { id: '3779629', name: '云音乐新歌榜', sub: '每日新声首发', color: '#2563eb', coverUrl: '' },
      { id: '2884035', name: '网易原创歌曲榜', sub: '独立原创佳作', color: '#7c3aed', coverUrl: '' },
      { id: '2250011882', name: '抖音排行榜', sub: '短视频热播单曲', color: '#0891b2', coverUrl: '' },
      { id: '3136952023', name: '华语怀旧经典', sub: '时光沉淀好歌', color: '#b45309', coverUrl: '' },
    ];
    const HOT_KEYWORDS = ['周杰伦', '王菲', '陈奕迅', '林俊杰', '邓紫棋', '陶喆', '粤语经典', '日系轻音'];

    function randomHex(len, upper) {
      const chars = upper ? '0123456789ABCDEF' : '0123456789abcdef';
      let out = '';
      for (let i = 0; i < len; i += 1) {
        out += chars[Math.floor(Math.random() * 16)];
      }
      return out;
    }

    let deviceProfile = await ctx.storage.get(STORAGE_DEVICE_KEY, null);
    if (!deviceProfile || !/^[0-9A-F]{32,64}$/.test(String(deviceProfile.deviceId || ''))) {
      deviceProfile = {
        deviceId: randomHex(52, true),
        nmtid: randomHex(32, false),
        createdAt: Date.now(),
      };
      await ctx.storage.set(STORAGE_DEVICE_KEY, deviceProfile);
    }

    let auth = await ctx.storage.get(STORAGE_AUTH_KEY, {
      musicU: '',
      uid: '',
      nickname: '',
      avatar: '',
      vipType: 0,
    });
    let publicProfile = await ctx.storage.get(STORAGE_PUBLIC_KEY, {
      uid: '',
      nickname: '',
    });
    let prefs = await ctx.storage.get(STORAGE_PREFS_KEY, {
      enableAsAudioSource: true,
      level: 'lossless',
    });

    let activeTab = 'browse'; // 'browse' | 'search' | 'connect' | 'settings'
    let qrState = { unikey: '', url: '', status: 'idle', statusText: '' };
    let qrPollTimer = null;
    let webLoginBusy = false;
    let manualCookieInput = '';
    let linkInput = '';
    let parsingLink = false;
    let searchQuery = '';
    let searching = false;
    let searchResults = [];
    let playlists = [];
    let loadingPlaylists = false;
    let chartCards = CURATED_CHARTS.map((c) => ({ ...c }));
    let selectedPlaylist = null;
    let importing = { active: false, playlistName: '', done: 0, total: 0, matched: 0, statusText: '' };

    function stopQrPolling() {
      if (qrPollTimer) {
        ctx.__clearInterval(qrPollTimer);
        qrPollTimer = null;
      }
    }

    async function startNeteaseWebLogin() {
      if (!ctx.auth || typeof ctx.auth.openWebLogin !== 'function') {
        ctx.ui.toast('请先更新弥音客户端至 v2.8.3-beta.6 以上，即可使用官方网页安全登录', 3600);
        return;
      }
      if (webLoginBusy) return;
      stopQrPolling();
      webLoginBusy = true;
      ctx.ui.refreshPanel();
      try {
        const res = await ctx.auth.openWebLogin({
          url: 'https://music.163.com/#/login',
          title: '网易云音乐官方网页登录',
          cookieUrls: [
            'https://music.163.com/',
            'https://interface.music.163.com/',
            'https://163.com/',
          ],
          requiredCookieGroups: [['MUSIC_U']],
          userAgent:
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          clearExistingCookies: true,
        });
        if (!res || !res.ok) {
          if (res && !res.cancelled && res.error) {
            ctx.ui.toast(res.error, 3400);
          }
          return;
        }
        const captured =
          String((res.cookies && res.cookies.MUSIC_U) || extractMusicU(res.cookie) || '').trim();
        if (captured.length < 16) {
          ctx.ui.toast('已关闭窗口但未获取到有效 MUSIC_U，请重试', 3200);
          return;
        }
        auth = { ...auth, musicU: captured };
        await ctx.storage.set(STORAGE_AUTH_KEY, auth);
        const ok = await fetchAccountProfile();
        if (!ok) {
          auth = { musicU: '', uid: '', nickname: '', avatar: '', vipType: 0 };
          await ctx.storage.set(STORAGE_AUTH_KEY, auth);
          ctx.ui.toast('获取网易云账号资料失败，请重试登录', 3200);
          return;
        }
        activeTab = 'browse';
        ctx.ui.haptic('success');
        ctx.ui.toast(`网易云官方网页登录成功：${auth.nickname}`);
        await loadUserPlaylists();
      } catch (e) {
        ctx.ui.toast(`官方网页登录失败：${(e && e.message) || '请重试'}`, 3400);
      } finally {
        webLoginBusy = false;
        ctx.ui.refreshPanel();
      }
    }

    function buildCookieHeader() {
      const parts = [
        'os=pc',
        `appver=${NCM_PC_APPVER}`,
        'channel=netease',
        `osver=${NCM_PC_OSVER}`,
        `deviceId=${deviceProfile.deviceId}`,
        `NMTID=${deviceProfile.nmtid}`,
      ];
      if (auth && auth.musicU) parts.push(`MUSIC_U=${auth.musicU}`);
      return parts.join('; ');
    }

    function extractMusicU(sources) {
      const list = Array.isArray(sources) ? sources : [sources];
      for (const raw of list) {
        const text = String(raw || '');
        if (!text) continue;
        for (const seg of text.split(/[\r\n;]+/)) {
          const m = /^\s*MUSIC_U=([^;\s,]+)/i.exec(seg);
          if (m && m[1] && m[1].trim().length >= 16) return m[1].trim();
        }
        const fb = /MUSIC_U=([^;\s\r\n,]+)/i.exec(text);
        if (fb && fb[1] && fb[1].trim().length >= 16) return fb[1].trim();
      }
      return '';
    }

    async function eapiPost(apiPath, payload = {}) {
      if (!ctx.crypto || typeof ctx.crypto.md5Hex !== 'function' || typeof ctx.crypto.aes128EcbHex !== 'function') {
        throw new Error('当前客户端版本不支持 EAPI 加密引擎，请升级弥音');
      }
      const seq = String(Math.floor(Math.random() * 1000)).padStart(4, '0');
      const headerObj = {
        osver: NCM_PC_OSVER,
        deviceId: deviceProfile.deviceId,
        os: 'pc',
        appver: NCM_PC_APPVER,
        versioncode: NCM_PC_VERSIONCODE,
        channel: 'netease',
        requestId: `${Date.now()}_${seq}`,
        ...(auth && auth.musicU ? { MUSIC_U: auth.musicU } : {}),
      };
      const bodyObj = { ...payload, e_r: false, header: JSON.stringify(headerObj) };
      const text = JSON.stringify(bodyObj);
      const digest = ctx.crypto.md5Hex(`nobody${apiPath}use${text}md5forencrypt`);
      const paramsHex = ctx.crypto.aes128EcbHex(`${apiPath}-36cd479b6b5-${text}-36cd479b6b5-${digest}`, EAPI_KEY);
      const eapiUrl = `https://interface.music.163.com${apiPath.replace(/^\/api\//, '/eapi/')}`;

      const res = await ctx.http.request({
        method: 'POST',
        url: eapiUrl,
        headers: {
          'User-Agent': NCM_PC_UA,
          Referer: 'https://music.163.com',
          'Content-Type': 'application/x-www-form-urlencoded',
          Cookie: buildCookieHeader(),
        },
        body: `params=${encodeURIComponent(paramsHex)}`,
        connectTimeoutMs: 7000,
        readTimeoutMs: 12000,
      });

      let json = null;
      try {
        json = res && res.body ? JSON.parse(res.body) : null;
      } catch {
        json = null;
      }
      const headerCookies = [];
      if (res && Array.isArray(res.setCookies)) headerCookies.push(...res.setCookies);
      if (res && res.headers && typeof res.headers['set-cookie'] === 'string') {
        headerCookies.push(res.headers['set-cookie']);
      }
      return { status: res ? res.status : 0, json, setCookies: headerCookies };
    }

    function normalizeNcmTrack(raw) {
      if (!raw || !raw.id || !raw.name) return null;
      const artists = Array.isArray(raw.ar)
        ? raw.ar.map((a) => String((a && a.name) || '').trim()).filter(Boolean)
        : Array.isArray(raw.artists)
          ? raw.artists.map((a) => String((a && a.name) || '').trim()).filter(Boolean)
          : [];
      return {
        ncmId: String(raw.id),
        title: String(raw.name || '').trim(),
        artist: artists.join(' / ') || '未知歌手',
        album: String(((raw.al && raw.al.name) || (raw.album && raw.album.name) || '')).trim(),
        coverUrl: String(((raw.al && raw.al.picUrl) || '')).replace(/^http:\/\//i, 'https://'),
        duration: Math.round(Number(raw.dt || raw.duration || 0) / 1000),
      };
    }

    async function hydrateChartCovers() {
      try {
        const res = await eapiPost('/api/toplist', {});
        const list = (res && res.json && Array.isArray(res.json.list) && res.json.list) || [];
        if (!list.length) return;
        const coverMap = new Map();
        for (const item of list) {
          if (item && item.id && item.coverImgUrl) {
            coverMap.set(String(item.id), {
              coverUrl: String(item.coverImgUrl).replace(/^http:\/\//i, 'https://'),
              sub: String(item.updateFrequency || '').trim(),
            });
          }
        }
        chartCards = chartCards.map((c) => {
          const hit = coverMap.get(c.id);
          return hit ? { ...c, coverUrl: hit.coverUrl, sub: hit.sub || c.sub } : c;
        });
        ctx.ui.refreshPanel();
      } catch {
        // non-fatal
      }
    }

    async function fetchAccountProfile() {
      const res = await eapiPost('/api/nuser/account/get', {});
      const profile = res && res.json && res.json.profile;
      const account = res && res.json && res.json.account;
      if (!profile || !profile.userId) return false;
      auth = {
        ...auth,
        uid: String(profile.userId),
        nickname: String(profile.nickname || `网易云用户 ${profile.userId}`),
        avatar: String(profile.avatarUrl || ''),
        vipType: Number((account && account.vipType) || profile.vipType || 0),
      };
      await ctx.storage.set(STORAGE_AUTH_KEY, auth);
      return true;
    }

    async function loadUserPlaylists(targetUidOverride) {
      const targetUid = String(targetUidOverride || (auth && auth.uid) || (publicProfile && publicProfile.uid) || '').trim();
      if (!targetUid) return false;
      loadingPlaylists = true;
      ctx.ui.refreshPanel();
      try {
        const res = await eapiPost('/api/user/playlist', {
          uid: Number(targetUid),
          limit: 60,
          offset: 0,
          includeVideo: false,
        });
        const list = (res && res.json && Array.isArray(res.json.playlist) && res.json.playlist) || [];
        playlists = list.map((pl) => ({
          id: String(pl.id),
          name: String(pl.name || '未命名歌单'),
          coverUrl: String(pl.coverImgUrl || '').replace(/^http:\/\//i, 'https://'),
          trackCount: Number(pl.trackCount || 0),
          creator: String((pl.creator && pl.creator.nickname) || ''),
          isOwned: String((pl.creator && pl.creator.userId) || '') === String(targetUid),
        }));
        if (!auth.musicU && list.length > 0) {
          const owned = list.find((pl) => String((pl.creator && pl.creator.userId) || '') === String(targetUid));
          const nick = String((owned && owned.creator && owned.creator.nickname) || publicProfile.nickname || `UID ${targetUid}`);
          publicProfile = { uid: targetUid, nickname: nick };
          await ctx.storage.set(STORAGE_PUBLIC_KEY, publicProfile);
        }
        return list.length > 0;
      } catch (e) {
        ctx.ui.toast(`拉取网易云歌单失败：${(e && e.message) || '请检查网络'}`);
        return false;
      } finally {
        loadingPlaylists = false;
        ctx.ui.refreshPanel();
      }
    }

    async function fetchNeteasePlaylistTracks(playlistId) {
      const detailRes = await eapiPost('/api/v6/playlist/detail', { id: Number(playlistId), n: 1000, s: 0 });
      const pl = detailRes && detailRes.json && detailRes.json.playlist;
      if (!pl) throw new Error('无法读取该网易云歌单（请确认歌单公开）');
      const trackIds = Array.isArray(pl.trackIds) ? pl.trackIds.map((t) => Number(t && t.id)).filter(Boolean) : [];
      const fallbackTracks = Array.isArray(pl.tracks) ? pl.tracks : [];
      if (!trackIds.length) {
        return {
          name: String(pl.name || '网易云歌单'),
          coverUrl: String(pl.coverImgUrl || '').replace(/^http:\/\//i, 'https://'),
          tracks: fallbackTracks.map(normalizeNcmTrack).filter(Boolean),
        };
      }
      const allTracks = [];
      const maxIds = trackIds.slice(0, 400);
      for (let i = 0; i < maxIds.length; i += 200) {
        const chunk = maxIds.slice(i, i + 200);
        const detail = await eapiPost('/api/v3/song/detail', { c: JSON.stringify(chunk.map((id) => ({ id }))) });
        const songs = (detail && detail.json && Array.isArray(detail.json.songs) && detail.json.songs) || [];
        for (const s of songs) {
          const norm = normalizeNcmTrack(s);
          if (norm) allTracks.push(norm);
        }
      }
      return {
        name: String(pl.name || '网易云歌单'),
        coverUrl: String(pl.coverImgUrl || '').replace(/^http:\/\//i, 'https://'),
        tracks: allTracks,
      };
    }

    async function openNeteasePlaylist(playlistId, playlistName) {
      const summary = playlists.find((p) => p.id === String(playlistId)) || chartCards.find((c) => c.id === String(playlistId));
      selectedPlaylist = {
        id: String(playlistId),
        name: playlistName || (summary && summary.name) || '网易云歌单',
        coverUrl: (summary && summary.coverUrl) || '',
        tracks: [],
        loading: true,
      };
      activeTab = 'browse';
      ctx.ui.refreshPanel();
      try {
        const res = await fetchNeteasePlaylistTracks(playlistId);
        if (selectedPlaylist && selectedPlaylist.id === String(playlistId)) {
          selectedPlaylist = {
            ...selectedPlaylist,
            name: res.name || selectedPlaylist.name,
            coverUrl: res.coverUrl || selectedPlaylist.coverUrl,
            tracks: res.tracks,
            loading: false,
          };
        }
      } catch (e) {
        ctx.ui.toast(`加载歌单失败：${(e && e.message) || '请稍后重试'}`);
        if (selectedPlaylist && selectedPlaylist.id === String(playlistId)) {
          selectedPlaylist = { ...selectedPlaylist, loading: false };
        }
      } finally {
        ctx.ui.refreshPanel();
      }
    }

    async function runSearch(keyword) {
      const kw = String(keyword !== undefined && keyword !== null ? keyword : searchQuery).trim();
      searchQuery = kw;
      if (!kw) {
        searchResults = [];
        ctx.ui.refreshPanel();
        return;
      }
      searching = true;
      ctx.ui.refreshPanel();
      try {
        const res = await eapiPost('/api/cloudsearch/pc', { s: kw, type: 1, limit: 30, offset: 0 });
        const list = (res && res.json && res.json.result && Array.isArray(res.json.result.songs) && res.json.result.songs) || [];
        searchResults = list.map(normalizeNcmTrack).filter(Boolean);
      } catch {
        searchResults = [];
        ctx.ui.toast('搜索网易云曲库失败，请稍后重试');
      } finally {
        searching = false;
        ctx.ui.refreshPanel();
      }
    }

    async function playNcmTrackList(tracks, startIndex) {
      if (!tracks || !tracks.length) return;
      if (!ctx.player || typeof ctx.player.playTracks !== 'function') {
        ctx.ui.toast('当前版本不支持插件直播，请升级弥音客户端');
        return;
      }
      const safeIdx = Math.max(0, Math.min(tracks.length - 1, Number(startIndex) || 0));
      const target = tracks[safeIdx];
      let firstUrl = '';
      try {
        const direct = await resolveNeteaseTrackUrl(target.ncmId, prefs.level === 'lossless' ? 'flac' : '320');
        if (direct && direct.url) firstUrl = direct.url;
      } catch {
        // fallback to audio.resolver / cross-source
      }
      const queueSongs = tracks.map((t, idx) => ({
        id: `ncm_${t.ncmId}`,
        hash: '',
        sourcePluginId: 'melune-netease-cloud',
        sourceTag: auth.musicU ? '网易云账号源' : '网易云音源',
        title: t.title,
        artist: t.artist,
        album: t.album,
        coverUrl: t.coverUrl,
        duration: t.duration,
        ...(idx === safeIdx && firstUrl ? { resolvedUrl: firstUrl } : {}),
      }));
      await ctx.player.playTracks(queueSongs, safeIdx);
      ctx.ui.haptic('light');
    }

    async function expandShortUrlIfNeeded(rawText) {
      const text = String(rawText || '').trim();
      const shortMatch = /https?:\/\/(?:163cn\.tv|163cn\.link)\/[A-Za-z0-9_-]+/i.exec(text);
      if (!shortMatch) return text;
      try {
        const res = await ctx.http.request({
          method: 'GET',
          url: shortMatch[0],
          headers: { 'User-Agent': NCM_PC_UA },
          connectTimeoutMs: 6000,
          readTimeoutMs: 8000,
        });
        const loc = (res && res.finalUrl) || (res && res.headers && (res.headers.location || res.headers.Location)) || '';
        const bodyUrl =
          res && typeof res.body === 'string'
            ? (res.body.match(/https?:\/\/(?:y\.)?music\.163\.com\/[^\s"'<>]+/i) || [])[0] || ''
            : '';
        return `${text} ${loc} ${bodyUrl}`.trim();
      } catch {
        return text;
      }
    }

    async function handlePublicLinkOrUidSubmit(rawValue) {
      const initial = String(rawValue || '').trim();
      if (!initial) {
        ctx.ui.toast('请粘贴网易云歌单链接、主页链接或 UID');
        return;
      }
      parsingLink = true;
      ctx.ui.refreshPanel();
      try {
        const expanded = await expandShortUrlIfNeeded(initial);
        const plMatch =
          /playlist(?:\?[^#\s]*?id=|\/)(\d+)/i.exec(expanded) ||
          /my\/m\/music\/playlist\?id=(\d+)/i.exec(expanded);
        if (plMatch && plMatch[1]) {
          linkInput = '';
          await openNeteasePlaylist(plMatch[1], '网易云分享歌单');
          return;
        }
        const userMatch =
          /user(?:\/home)?\?[^#\s]*?id=(\d+)/i.exec(expanded) ||
          /user\/(\d+)/i.exec(expanded);
        if (userMatch && userMatch[1]) {
          linkInput = '';
          selectedPlaylist = null;
          activeTab = 'browse';
          const ok = await loadUserPlaylists(userMatch[1]);
          ctx.ui.toast(ok ? `已免登录载入 ${playlists.length} 个公开歌单` : '未读取到公开歌单，请确认已设为公开');
          return;
        }
        const pureDigits = /^\d+$/.exec(expanded);
        if (pureDigits) {
          const numId = pureDigits[0];
          if (numId.length >= 9) {
            try {
              const res = await fetchNeteasePlaylistTracks(numId);
              if (res.tracks.length > 0) {
                linkInput = '';
                selectedPlaylist = { id: numId, name: res.name, coverUrl: res.coverUrl, tracks: res.tracks, loading: false };
                activeTab = 'browse';
                ctx.ui.refreshPanel();
                return;
              }
            } catch {
              // fall through to UID
            }
          }
          selectedPlaylist = null;
          activeTab = 'browse';
          const okUid = await loadUserPlaylists(numId);
          if (okUid) {
            linkInput = '';
            ctx.ui.toast(`已免登录载入 UID ${numId} 的 ${playlists.length} 个公开歌单`);
            return;
          }
          if (numId.length < 9) {
            linkInput = '';
            await openNeteasePlaylist(numId, '网易云歌单');
            return;
          }
        }
        ctx.ui.toast('未识别到网易云歌单链接或 UID，请在网易云点击「分享 → 复制链接」');
      } finally {
        parsingLink = false;
        ctx.ui.refreshPanel();
      }
    }

    async function startQrLogin() {
      stopQrPolling();
      qrState = { unikey: '', url: '', status: 'waiting', statusText: '正在生成 PC 通道安全二维码…' };
      ctx.ui.refreshPanel();
      try {
        const keyRes = await eapiPost('/api/login/qrcode/unikey', { type: 3 });
        const keyCode = Number((keyRes && keyRes.json && keyRes.json.code) || 0);
        const unikey = String((keyRes && keyRes.json && keyRes.json.unikey) || '').trim();
        if (keyCode === -462 || keyCode === 8821) {
          qrState = { unikey: '', url: '', status: 'blocked', statusText: `触发网易风控 (${keyCode})，建议改用上方免登录直读或 Cookie` };
          ctx.ui.refreshPanel();
          return;
        }
        if (!unikey) throw new Error('获取二维码凭证失败');
        qrState = {
          unikey,
          url: `https://music.163.com/login?codekey=${unikey}`,
          status: 'waiting',
          statusText: '建议用手机镜头直接扫电脑/另一台设备屏幕确认',
        };
        ctx.ui.refreshPanel();
        qrPollTimer = ctx.__setInterval(async () => {
          if (!qrState.unikey || qrState.status === 'success' || qrState.status === 'expired' || qrState.status === 'blocked') {
            stopQrPolling();
            return;
          }
          try {
            const chk = await eapiPost('/api/login/qrcode/client/login', { key: qrState.unikey, type: 3 });
            const code = Number((chk && chk.json && chk.json.code) || 0);
            if (code === 800) {
              qrState = { ...qrState, status: 'expired', statusText: '二维码已过期，点击刷新重新生成' };
              stopQrPolling();
              ctx.ui.refreshPanel();
            } else if (code === 802) {
              qrState = { ...qrState, status: 'scanned', statusText: '已扫码，请在网易云 App 点击确认登录' };
              ctx.ui.refreshPanel();
            } else if (code === -462 || code === 8821) {
              qrState = { ...qrState, status: 'blocked', statusText: `网易环境校验拦截 (${code})，请改用免登录直读或 Cookie` };
              stopQrPolling();
              ctx.ui.refreshPanel();
            } else if (code === 803) {
              const musicU = extractMusicU(chk.setCookies) || extractMusicU((chk.json && chk.json.cookie) || '');
              stopQrPolling();
              if (!musicU) {
                qrState = { ...qrState, status: 'expired', statusText: '未捕获登录凭证，请改用 Cookie 登录' };
                ctx.ui.refreshPanel();
                return;
              }
              auth = { ...auth, musicU };
              await ctx.storage.set(STORAGE_AUTH_KEY, auth);
              await fetchAccountProfile();
              qrState = { ...qrState, status: 'success', statusText: `欢迎回来，${auth.nickname}` };
              activeTab = 'browse';
              ctx.ui.haptic('success');
              ctx.ui.toast(`网易云登录成功：${auth.nickname || '已认证'}`);
              void loadUserPlaylists();
            }
          } catch {
            // retry next tick
          }
        }, 2500);
      } catch (e) {
        qrState = { unikey: '', url: '', status: 'expired', statusText: `生成失败：${(e && e.message) || '网络异常'}` };
        ctx.ui.refreshPanel();
      }
    }

    function normalizeCmp(s) {
      return String(s || '')
        .toLowerCase()
        .replace(/[（(【\[].*?[）)\]】]/g, '')
        .replace(/[^0-9a-zA-Z\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]+/g, '')
        .trim();
    }

    async function matchToKugouSong(track) {
      const primaryArtist = String(track.artist || '').split(/[/、&,，]+/)[0] || '';
      const kw = `${track.title} ${primaryArtist}`.trim();
      if (!kw) return null;
      const { songs } = await ctx.kugou.searchSongs(kw, 1, 8);
      if (!Array.isArray(songs) || !songs.length) return null;
      const targetTitle = normalizeCmp(track.title);
      const targetArtist = normalizeCmp(primaryArtist);
      let best = null;
      let bestScore = 0;
      for (const cand of songs) {
        if (!cand || !cand.hash) continue;
        const ct = normalizeCmp(cand.title);
        const ca = normalizeCmp(cand.artist);
        let score = 0;
        if (ct === targetTitle) score += 0.6;
        else if (ct.includes(targetTitle) || targetTitle.includes(ct)) score += 0.42;
        if (targetArtist && (ca.includes(targetArtist) || targetArtist.includes(ca))) score += 0.3;
        if (track.duration > 0 && cand.duration > 0 && Math.abs(track.duration - cand.duration) <= 8) score += 0.1;
        if (!cand.isGray) score += 0.05;
        if (score > bestScore) {
          bestScore = score;
          best = cand;
        }
      }
      return bestScore >= 0.62 ? best : null;
    }

    async function resolveSafeImportName(rawName) {
      let clean = String(rawName || '').trim() || '网易云歌单';
      const reservedRe = /^(?:我喜欢|我喜欢的音乐|我喜欢的歌曲|我收藏的|我收藏的音乐|我的喜欢|我的收藏|默认收藏|默认列表|本地音乐|红心歌单|喜欢|likes?|favorites?)$/i;
      if (reservedRe.test(clean) || (/喜欢的音乐$/.test(clean) && clean.indexOf('网易云') === -1)) {
        clean = `网易云 · ${clean}`;
      }
      let existing = [];
      try {
        if (ctx.kugou && typeof ctx.kugou.listUserPlaylists === 'function') {
          existing = (await ctx.kugou.listUserPlaylists()) || [];
        }
      } catch {
        existing = [];
      }
      const existingNames = new Set(
        (Array.isArray(existing) ? existing : [])
          .map((p) => String((p && p.name) || '').trim().toLowerCase())
          .filter(Boolean),
      );
      let candidate = clean;
      if (existingNames.has(candidate.toLowerCase())) {
        candidate = `${clean}（网易云导入）`;
      }
      let seq = 2;
      while (existingNames.has(candidate.toLowerCase()) && seq <= 20) {
        candidate = `${clean}（${seq}）`;
        seq += 1;
      }
      return candidate;
    }

    async function importNeteasePlaylist(playlistId, playlistName) {
      if (importing.active) {
        ctx.ui.toast('已有歌单正在导入中，请稍候');
        return;
      }
      importing = { active: true, playlistName: playlistName || '网易云歌单', done: 0, total: 0, matched: 0, statusText: '读取歌单曲目…' };
      ctx.ui.refreshPanel();
      try {
        const pre =
          selectedPlaylist && selectedPlaylist.id === String(playlistId) && selectedPlaylist.tracks.length > 0
            ? { name: selectedPlaylist.name, tracks: selectedPlaylist.tracks }
            : await fetchNeteasePlaylistTracks(playlistId);
        if (!pre.tracks.length) throw new Error('该歌单暂无可导入曲目');
        const targetPlaylistName = await resolveSafeImportName(pre.name);
        importing.playlistName = targetPlaylistName;
        importing.total = pre.tracks.length;
        ctx.ui.refreshPanel();

        const results = new Array(pre.tracks.length).fill(null);
        let cursor = 0;
        let finished = 0;
        let matchedCount = 0;
        const runWorker = async () => {
          while (true) {
            const idx = cursor;
            cursor += 1;
            if (idx >= pre.tracks.length) break;
            const hit = await matchToKugouSong(pre.tracks[idx]).catch(() => null);
            results[idx] = hit;
            finished += 1;
            if (hit) matchedCount += 1;
            importing.done = finished;
            importing.matched = matchedCount;
            if (finished % 4 === 0 || finished === pre.tracks.length) {
              importing.statusText = `4 并发匹配 ${finished}/${pre.tracks.length}（命中 ${matchedCount} 首）`;
              ctx.ui.refreshPanel();
            }
          }
        };
        await Promise.all(Array.from({ length: Math.min(4, pre.tracks.length) }, () => runWorker()));
        const matchedSongs = results.filter(Boolean);
        if (!matchedSongs.length) throw new Error('未能匹配到酷狗曲库曲目，请检查弥音登录态');
        const created = await ctx.kugou.createPlaylist(targetPlaylistName, false);
        const listId = created && (created.listId || created.id);
        if (!listId) throw new Error('创建云端歌单失败，请先登录弥音酷狗账号');
        for (let i = 0; i < matchedSongs.length; i += 30) {
          await ctx.kugou.addTracksToPlaylist(listId, matchedSongs.slice(i, i + 30));
        }
        await ctx.kugou.refreshPlaylists();
        ctx.ui.haptic('success');
        ctx.ui.toast(`已新建歌单「${targetPlaylistName}」：写入 ${matchedSongs.length}/${pre.tracks.length} 首`, 3500);
      } catch (e) {
        ctx.ui.toast(`导入失败：${(e && e.message) || '未知错误'}`, 3500);
      } finally {
        importing = { active: false, playlistName: '', done: 0, total: 0, matched: 0, statusText: '' };
        ctx.ui.refreshPanel();
      }
    }

    async function searchNeteaseDirect(song) {
      const primaryArtist = String(song.artist || '').split(/[/、&,，]+/)[0] || '';
      const kw = `${song.title} ${primaryArtist}`.trim();
      if (!kw) return [];
      const res = await eapiPost('/api/cloudsearch/pc', { s: kw, type: 1, limit: 8, offset: 0 });
      const list = (res && res.json && res.json.result && Array.isArray(res.json.result.songs) && res.json.result.songs) || [];
      const targetT = normalizeCmp(song.title);
      const targetA = normalizeCmp(primaryArtist);
      const out = [];
      for (const raw of list) {
        const norm = normalizeNcmTrack(raw);
        if (!norm) continue;
        const ct = normalizeCmp(norm.title);
        const ca = normalizeCmp(norm.artist);
        let score = 0;
        if (ct === targetT) score += 0.55;
        else if (ct.includes(targetT) || targetT.includes(ct)) score += 0.38;
        else continue;
        if (targetA && (ca.includes(targetA) || targetA.includes(ca))) score += 0.35;
        else if (targetA) continue;
        if (song.duration > 0 && norm.duration > 0) {
          const diff = Math.abs(song.duration - norm.duration);
          if (diff > 18) continue;
          score += diff <= 4 ? 0.1 : 0.05;
        }
        out.push({
          id: `external:netease-eapi:${norm.ncmId}`,
          channel: 'external',
          channelLabel: auth.musicU ? '网易云登录源' : '网易云直连',
          provider: 'custom',
          sourcePlatform: 'netease',
          externalId: norm.ncmId,
          title: norm.title,
          artist: norm.artist,
          album: norm.album,
          duration: norm.duration,
          quality: prefs.level === 'lossless' ? 'flac' : '320',
          score: Math.min(1, Number(score.toFixed(3))),
        });
      }
      return out.sort((a, b) => b.score - a.score).slice(0, 4);
    }

    async function resolveNeteaseTrackUrl(ncmId, quality) {
      const level =
        quality === 'high' || quality === 'flac' || prefs.level === 'lossless'
          ? 'lossless'
          : quality === '320' || prefs.level === 'exhigh'
            ? 'exhigh'
            : 'standard';
      const res = await eapiPost('/api/song/enhance/player/url/v1', {
        ids: JSON.stringify([Number(ncmId)]),
        level,
        encodeType: 'flac',
      });
      const first = res && res.json && Array.isArray(res.json.data) ? res.json.data[0] : null;
      const url = String((first && first.url) || '').trim();
      if (!/^https?:\/\//i.test(url)) return null;
      if (first && first.freeTrialInfo && first.freeTrialInfo.end > 0) return null;
      const br = Number((first && first.br) || 0);
      const q = br >= 700000 || /\.flac(?:\?|$)/i.test(url) ? 'flac' : br >= 256000 ? '320' : '128';
      return {
        url: url.replace(/^http:\/\//i, 'https://'),
        quality: q,
        sourceTag: auth.musicU ? '网易云账号源' : '网易云音源',
        sourcePlatform: 'netease',
        externalId: String(ncmId),
      };
    }

    ctx.registerAudioResolver({
      id: 'melune-netease-cloud',
      label: '网易云音乐扩展源',
      async searchCandidates(song) {
        if (!prefs.enableAsAudioSource) return [];
        const rawId = String((song && song.id) || '');
        if (rawId.startsWith('ncm_')) {
          const ncmId = rawId.slice(4);
          if (/^\d+$/.test(ncmId)) {
            return [
              {
                id: `external:netease-eapi:${ncmId}`,
                channel: 'external',
                channelLabel: auth.musicU ? '网易云登录源' : '网易云直连',
                provider: 'custom',
                sourcePlatform: 'netease',
                externalId: ncmId,
                title: song.title || '',
                artist: song.artist || '',
                album: song.album || '',
                duration: song.duration || 0,
                quality: prefs.level === 'lossless' ? 'flac' : '320',
                score: 1,
              },
            ];
          }
        }
        return searchNeteaseDirect(song).catch(() => []);
      },
      async resolveCandidate(cand, quality) {
        if (!cand || cand.sourcePlatform !== 'netease' || !cand.externalId) return null;
        return resolveNeteaseTrackUrl(cand.externalId, quality);
      },
      async resolveFallback(song, quality) {
        const rawId = String((song && song.id) || '');
        if (rawId.startsWith('ncm_')) {
          const ncmId = rawId.slice(4);
          if (/^\d+$/.test(ncmId)) {
            const direct = await resolveNeteaseTrackUrl(ncmId, quality).catch(() => null);
            if (direct && direct.url) return direct;
          }
        }
        if (!prefs.enableAsAudioSource) return null;
        const cands = await searchNeteaseDirect(song).catch(() => []);
        for (const c of cands.slice(0, 2)) {
          const resolved = await resolveNeteaseTrackUrl(c.externalId, quality);
          if (resolved && resolved.url) return resolved;
        }
        return null;
      },
    });

    if (typeof ctx.registerSearchProvider === 'function') {
      ctx.registerSearchProvider({
        id: 'melune-netease-cloud',
        label: '网易云源',
        badge: 'NCM',
        async search(query, page = 1, pageSize = 30) {
          const kw = String(query || '').trim();
          if (!kw) return { songs: [], total: 0 };
          const limit = Math.max(1, Math.min(50, Number(pageSize) || 30));
          const offset = Math.max(0, (Math.max(1, Number(page) || 1) - 1) * limit);
          const res = await eapiPost('/api/cloudsearch/pc', { s: kw, type: 1, limit, offset });
          const rawList =
            (res && res.json && res.json.result && Array.isArray(res.json.result.songs) && res.json.result.songs) || [];
          const total = Number((res && res.json && res.json.result && res.json.result.songCount) || rawList.length) || 0;
          const songs = rawList
            .map(normalizeNcmTrack)
            .filter(Boolean)
            .map((t) => ({
              id: `ncm_${t.ncmId}`,
              hash: '',
              title: t.title,
              artist: t.artist,
              album: t.album || '',
              coverUrl: t.coverUrl || '',
              duration: t.duration || 0,
              sourcePluginId: 'melune-netease-cloud',
              sourceTag: '网易云源',
            }));
          return { songs, total };
        },
      });
    }

    void hydrateChartCovers();
    if ((auth && auth.musicU && auth.uid) || (publicProfile && publicProfile.uid)) {
      void loadUserPlaylists();
    }

    ctx.registerPanel({
      getBadge() {
        if (importing.active) return { text: `导入 ${importing.done}/${importing.total}`, tone: 'accent' };
        if (auth && auth.musicU) return { text: auth.nickname || '已登录', tone: 'success' };
        if (publicProfile && publicProfile.uid) return { text: publicProfile.nickname || '已绑定', tone: 'accent' };
        return { text: '免登录可用', tone: 'muted' };
      },

      render() {
        const loggedIn = Boolean(auth && auth.musicU);
        const hasPublic = Boolean(publicProfile && publicProfile.uid);

        const sections = [
          {
            blocks: [
              {
                type: 'segmented',
                id: 'ncmTab',
                value: activeTab,
                action: 'switchTab',
                options: [
                  { id: 'browse', label: '发现与歌单', badge: playlists.length ? String(playlists.length) : undefined },
                  { id: 'search', label: '搜索' },
                  { id: 'connect', label: loggedIn ? '账号' : '链接/登录' },
                  { id: 'settings', label: '设置' },
                ],
              },
            ],
          },
        ];

        if (importing.active) {
          sections.push({
            blocks: [
              {
                type: 'progress',
                label: `正在导入「${importing.playlistName}」`,
                current: importing.done,
                total: Math.max(1, importing.total),
                detail: importing.statusText,
              },
            ],
          });
        }

        if (activeTab === 'browse') {
          if (selectedPlaylist) {
            const isChart = chartCards.some((c) => String(c.id) === String(selectedPlaylist.id));
            const heroCover =
              selectedPlaylist.coverUrl ||
              (selectedPlaylist.tracks[0] && selectedPlaylist.tracks[0].coverUrl) ||
              '';
            sections.push({
              blocks: [
                {
                  type: 'compact-header',
                  title: selectedPlaylist.name,
                  subtitle: selectedPlaylist.loading
                    ? '正在读取曲目列表…'
                    : `共 ${selectedPlaylist.tracks.length} 首 · 点单曲即刻试听`,
                  coverUrl: heroCover,
                  tone: 'rose',
                  badge: isChart ? '网易云热榜' : '网易云歌单',
                  backAction: { label: '返回', action: 'closePlaylist' },
                  primaryAction: {
                    label: '播放全部',
                    action: 'playPlaylistAt',
                    payload: { index: 0 },
                    loading: selectedPlaylist.loading,
                  },
                  secondaryAction: {
                    label: '导入弥音',
                    action: 'importPlaylist',
                    payload: { id: selectedPlaylist.id, name: selectedPlaylist.name },
                    disabled: selectedPlaylist.loading || !selectedPlaylist.tracks.length,
                  },
                },
                {
                  type: 'button-row',
                  buttons: [
                    {
                      id: 'ncmCopyPlaylistLink',
                      label: '复制网易云歌单链接',
                      action: 'copyPlaylistLink',
                      payload: { id: selectedPlaylist.id },
                    },
                  ],
                },
                {
                  type: 'track-list',
                  emptyText: selectedPlaylist.loading ? '正在拉取网易云曲目…' : '该歌单暂无曲目',
                  items: selectedPlaylist.tracks.slice(0, 150).map((t, idx) => ({
                    id: t.ncmId,
                    rank: isChart ? idx + 1 : undefined,
                    title: t.title,
                    artist: [t.artist, t.album].filter(Boolean).join(' · '),
                    coverUrl: t.coverUrl,
                    badge: `${Math.floor(t.duration / 60)}:${String(t.duration % 60).padStart(2, '0')}`,
                    badgeTone: 'muted',
                    action: 'playPlaylistAt',
                    payload: { index: idx },
                  })),
                },
              ],
            });
          } else {
            sections.push({
              blocks: [
                loggedIn
                  ? {
                      type: 'hero-banner',
                      compact: true,
                      tone: 'rose',
                      avatarUrl: auth.avatar || undefined,
                      title: auth.nickname || '网易云用户',
                      badge: auth.vipType > 0 ? '黑胶 VIP' : '已登录',
                      subtitle: `已同步 ${playlists.length} 个歌单 · 支持无损 FLAC 播流`,
                      primaryAction: { label: '刷新', action: 'refreshPlaylists', loading: loadingPlaylists },
                      secondaryAction: { label: '账号', action: 'switchTab', payload: { value: 'connect' } },
                    }
                  : hasPublic
                    ? {
                        type: 'hero-banner',
                        compact: true,
                        tone: 'rose',
                        title: publicProfile.nickname || `UID ${publicProfile.uid}`,
                        badge: '免登录直读',
                        subtitle: `已挂载 ${playlists.length} 个公开歌单 · 零风控免扫码`,
                        primaryAction: { label: '刷新', action: 'refreshPlaylists', loading: loadingPlaylists },
                        secondaryAction: { label: '管理', action: 'switchTab', payload: { value: 'connect' } },
                      }
                    : {
                        type: 'hero-banner',
                        compact: true,
                        tone: 'rose',
                        title: '网易云音源已就绪',
                        badge: '免登录可用',
                        subtitle: '支持链接/UID 免登录直读歌单，或登录黑胶 VIP 畅听无损',
                        primaryAction: { label: '绑定/登录', action: 'switchTab', payload: { value: 'connect' } },
                      },
              ],
            });

            if (loggedIn || hasPublic) {
              sections.push({
                blocks: [
                  {
                    type: 'compact-header',
                    title: loggedIn ? `${auth.nickname} 的歌单` : `${publicProfile.nickname} 的公开歌单`,
                    subtitle: loadingPlaylists ? '正在同步歌单…' : `共 ${playlists.length} 个歌单`,
                    primaryAction: { label: '刷新', action: 'refreshPlaylists', loading: loadingPlaylists },
                  },
                  {
                    type: 'media-grid',
                    columns: 3,
                    emptyText: loadingPlaylists ? '加载中…' : '暂无歌单，可前往「链接/登录」导入',
                    items: playlists.slice(0, 18).map((pl) => ({
                      id: pl.id,
                      title: pl.name,
                      subtitle: `${pl.trackCount} 首`,
                      badge: pl.isOwned ? '自建' : '收藏',
                      coverUrl: pl.coverUrl,
                      placeholderColor: '#e11d48',
                      action: 'openPlaylist',
                      payload: { id: pl.id, name: pl.name },
                    })),
                  },
                ],
              });
            }

            sections.push({
              blocks: [
                {
                  type: 'compact-header',
                  title: '网易云官方热榜',
                  subtitle: '免登录直接浏览 · 展开即播或一键迁入弥音',
                  secondaryAction: !loggedIn && !hasPublic ? { label: '粘贴链接', action: 'switchTab', payload: { value: 'connect' } } : undefined,
                },
                {
                  type: 'media-grid',
                  columns: 3,
                  items: chartCards.map((c) => ({
                    id: c.id,
                    title: c.name,
                    subtitle: c.sub,
                    badge: '热榜',
                    coverUrl: c.coverUrl,
                    placeholderColor: c.color,
                    action: 'openPlaylist',
                    payload: { id: c.id, name: c.name },
                  })),
                },
              ],
            });
          }
        } else if (activeTab === 'search') {
          sections.push({
            blocks: [
              {
                type: 'search-bar',
                id: 'ncmSearch',
                placeholder: '搜索网易云歌曲、歌手或专辑…',
                value: searchQuery,
                action: 'search',
                clearAction: 'clearSearch',
                submitLabel: searching ? '搜索中' : '搜索',
              },
              {
                type: 'filter-chips',
                items: HOT_KEYWORDS.map((kw) => ({
                  id: `kw-${kw}`,
                  label: kw,
                  active: searchQuery === kw,
                  action: 'search',
                  payload: { value: kw },
                })),
              },
              {
                type: 'track-list',
                title: searchResults.length ? `搜索结果（${searchResults.length}）` : undefined,
                emptyText: searching ? '正在检索网易云曲库…' : searchQuery ? '未找到匹配曲目' : '输入关键词或点选热词开始搜歌',
                items: searchResults.map((t, idx) => ({
                  id: t.ncmId,
                  title: t.title,
                  artist: [t.artist, t.album].filter(Boolean).join(' · '),
                  coverUrl: t.coverUrl,
                  badge: `${Math.floor(t.duration / 60)}:${String(t.duration % 60).padStart(2, '0')}`,
                  badgeTone: 'muted',
                  action: 'playSearchAt',
                  payload: { index: idx },
                })),
              },
            ],
          });
        } else if (activeTab === 'connect') {
          if (loggedIn) {
            sections.push({
              blocks: [
                {
                  type: 'hero-banner',
                  avatarUrl: auth.avatar || undefined,
                  title: auth.nickname || '网易云用户',
                  subtitle: `UID ${auth.uid} · ${auth.vipType > 0 ? '黑胶 VIP 已激活，支持无损直听' : '已连接网易云登录态'}`,
                  badge: auth.vipType > 0 ? '黑胶 VIP' : '已登录',
                  tone: 'rose',
                  stats: [
                    { label: '已同步歌单', value: String(playlists.length) },
                    { label: '首选音质', value: prefs.level === 'lossless' ? 'FLAC' : prefs.level === 'exhigh' ? '320K' : '标准' },
                  ],
                  primaryAction: { label: '查看我的歌单', action: 'switchTab', payload: { value: 'browse' } },
                  secondaryAction: { label: '退出登录', action: 'logout' },
                },
              ],
            });
          } else {
            sections.push({
              blocks: [
                {
                  type: 'hero-banner',
                  compact: true,
                  title: '连接网易云歌单与账号',
                  subtitle: '一键「官方网页安全登录」彻底防 -462 风控并解锁隐私歌单与黑胶无损；也支持粘贴链接免登录直读',
                  badge: '官方网页登录',
                  tone: 'rose',
                },
                {
                  type: 'button-row',
                  buttons: [
                    {
                      id: 'ncmWebLogin',
                      label: webLoginBusy ? '登录窗已打开…' : '网页安全登录',
                      action: 'startWebLogin',
                      variant: 'primary',
                    },
                    { id: 'ncmStartQrTop', label: 'PC 扫码', action: 'startQr', variant: 'secondary' },
                  ],
                },
              ],
            });
          }

          sections.push({
            blocks: [
              {
                type: 'text-input',
                id: 'ncmPublicLinkInput',
                label: '粘贴网易云歌单链接 / 个人主页链接 / UID',
                placeholder: 'https://music.163.com/playlist?id=... 或纯数字 UID',
                value: linkInput,
                action: 'openPublicLink',
                submitLabel: parsingLink ? '解析中…' : '立即读取',
                clearable: true,
              },
              ...(hasPublic
                ? [
                    {
                      type: 'button-row',
                      buttons: [
                        { id: 'ncmGoPublic', label: `打开 ${publicProfile.nickname} 的歌单`, action: 'viewPublicPlaylists', variant: 'primary' },
                        { id: 'ncmUnbindPublic', label: '解绑 UID', action: 'clearPublicUid', variant: 'secondary' },
                      ],
                    },
                  ]
                : []),
            ],
          });

          if (!loggedIn) {
            sections.push({
              blocks: [
                {
                  type: 'collapsible',
                  id: 'ncmQrFold',
                  title: 'PC 通道扫码登录（解锁隐私歌单与 VIP 音质）',
                  badge: 'type: 3',
                  defaultOpen: Boolean(qrState.url),
                  blocks: qrState.url
                    ? [
                        {
                          type: 'qr-card',
                          id: 'ncmQrLogin',
                          value: qrState.url,
                          title: '网易云音乐 PC 通道扫码',
                          statusText: qrState.statusText,
                          subtitle: '请用另一台手机直接扫屏（网易云 App 对本机相册截屏扫图容易触发风控）。',
                          actionLabel: '刷新二维码',
                          action: 'startQr',
                        },
                      ]
                    : [
                        {
                          type: 'button-row',
                          buttons: [{ id: 'ncmGenQr', label: '生成 PC 通道登录二维码', action: 'startQr', variant: 'primary' }],
                        },
                      ],
                },
                {
                  type: 'collapsible',
                  id: 'ncmCookieFold',
                  title: '粘贴 MUSIC_U Cookie 登录（100% 稳定绕过扫码风控）',
                  badge: '最稳定',
                  blocks: [
                    {
                      type: 'text-input',
                      id: 'ncmCookieInput',
                      label: 'MUSIC_U 或完整 Cookie',
                      placeholder: '浏览器登录 music.163.com → F12 → Cookies → 复制 MUSIC_U',
                      value: manualCookieInput,
                      action: 'loginWithCookie',
                      submitLabel: '验证登录',
                      clearable: true,
                    },
                  ],
                },
              ],
            });
          }
        } else {
          sections.push({
            blocks: [
              {
                type: 'toggle',
                id: 'ncmEnableSource',
                label: '作为弥音解灰 / 换源音源通道',
                sub: '开启后，酷狗灰歌或换源面板可自动检索网易云曲库',
                value: Boolean(prefs.enableAsAudioSource),
                action: 'toggleAudioSource',
              },
              {
                type: 'filter-chips',
                title: '首选网易云播流音质',
                items: [
                  { id: 'ncm-std', label: '标准', active: prefs.level === 'standard', action: 'setLevel', payload: { level: 'standard' } },
                  { id: 'ncm-hq', label: '极高 320K', active: prefs.level === 'exhigh', action: 'setLevel', payload: { level: 'exhigh' } },
                  { id: 'ncm-sq', label: '无损 FLAC', active: prefs.level === 'lossless', action: 'setLevel', payload: { level: 'lossless' } },
                ],
              },
              {
                type: 'button-row',
                buttons: [{ id: 'ncmResetFp', label: `刷新设备指纹 (${deviceProfile.deviceId.slice(0, 8)}…)`, action: 'resetDeviceId', variant: 'secondary' }],
              },
            ],
          });
        }

        return { displayMode: 'page', sections };
      },

      async onAction(action, payload) {
        if (action === 'switchTab' && payload && payload.value) {
          activeTab = String(payload.value);
          if (activeTab !== 'connect') stopQrPolling();
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'search') {
          await runSearch(payload && payload.value);
          return;
        }
        if (action === 'clearSearch') {
          searchQuery = '';
          searchResults = [];
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'playSearchAt' && payload) {
          await playNcmTrackList(searchResults, Number(payload.index || 0));
          return;
        }
        if (action === 'playPlaylistAt' && payload && selectedPlaylist) {
          await playNcmTrackList(selectedPlaylist.tracks, Number(payload.index || 0));
          return;
        }
        if (action === 'startWebLogin') {
          await startNeteaseWebLogin();
          return;
        }
        if (action === 'startQr') {
          await startQrLogin();
          return;
        }
        if (action === 'openPublicLink') {
          await handlePublicLinkOrUidSubmit(payload && payload.value);
          return;
        }
        if (action === 'viewPublicPlaylists') {
          selectedPlaylist = null;
          activeTab = 'browse';
          await loadUserPlaylists(publicProfile.uid);
          return;
        }
        if (action === 'clearPublicUid') {
          publicProfile = { uid: '', nickname: '' };
          await ctx.storage.set(STORAGE_PUBLIC_KEY, publicProfile);
          if (!auth.musicU) {
            playlists = [];
            selectedPlaylist = null;
          }
          ctx.ui.toast('已解绑免登录 UID');
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'loginWithCookie') {
          const raw = String((payload && payload.value) || '').trim();
          const cleaned = extractMusicU(raw) || raw.replace(/^MUSIC_U=/i, '').split(';')[0].trim();
          if (cleaned.length < 16) {
            ctx.ui.toast('请输入有效的 MUSIC_U Cookie 值');
            return;
          }
          manualCookieInput = '';
          auth = { ...auth, musicU: cleaned };
          await ctx.storage.set(STORAGE_AUTH_KEY, auth);
          const ok = await fetchAccountProfile();
          if (!ok) {
            auth = { musicU: '', uid: '', nickname: '', avatar: '', vipType: 0 };
            await ctx.storage.set(STORAGE_AUTH_KEY, auth);
            ctx.ui.toast('Cookie 无效或已过期，请检查后重试');
            return;
          }
          activeTab = 'browse';
          ctx.ui.haptic('success');
          ctx.ui.toast(`网易云登录成功：${auth.nickname}`);
          await loadUserPlaylists();
          return;
        }
        if (action === 'refreshPlaylists') {
          selectedPlaylist = null;
          await loadUserPlaylists();
          return;
        }
        if (action === 'openPlaylist' && payload && payload.id) {
          await openNeteasePlaylist(String(payload.id), String(payload.name || '网易云歌单'));
          return;
        }
        if (action === 'closePlaylist') {
          selectedPlaylist = null;
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'importPlaylist' && payload && payload.id) {
          await importNeteasePlaylist(String(payload.id), String(payload.name || '网易云歌单'));
          return;
        }
        if (action === 'copyPlaylistLink' && payload && payload.id) {
          const shareUrl = `https://music.163.com/#/playlist?id=${encodeURIComponent(String(payload.id))}`;
          if (ctx.ui && typeof ctx.ui.copy === 'function') {
            await ctx.ui.copy(shareUrl);
            ctx.ui.haptic('success');
            ctx.ui.toast('已复制网易云歌单链接');
          }
          return;
        }
        if (action === 'resetDeviceId') {
          deviceProfile = { deviceId: randomHex(52, true), nmtid: randomHex(32, false), createdAt: Date.now() };
          await ctx.storage.set(STORAGE_DEVICE_KEY, deviceProfile);
          qrState = { unikey: '', url: '', status: 'idle', statusText: '' };
          ctx.ui.toast('已刷新全新 52 位随机设备指纹');
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'logout') {
          stopQrPolling();
          auth = { musicU: '', uid: '', nickname: '', avatar: '', vipType: 0 };
          playlists = [];
          selectedPlaylist = null;
          qrState = { unikey: '', url: '', status: 'idle', statusText: '' };
          await ctx.storage.set(STORAGE_AUTH_KEY, auth);
          if (publicProfile && publicProfile.uid) void loadUserPlaylists(publicProfile.uid);
          ctx.ui.toast('已退出网易云登录');
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'toggleAudioSource') {
          prefs = { ...prefs, enableAsAudioSource: !prefs.enableAsAudioSource };
          await ctx.storage.set(STORAGE_PREFS_KEY, prefs);
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'setLevel' && payload && payload.level) {
          prefs = { ...prefs, level: String(payload.level) };
          await ctx.storage.set(STORAGE_PREFS_KEY, prefs);
          ctx.ui.refreshPanel();
        }
      },
    });
}


// ===== 内嵌来源：setupQishui =====
async function setupQishui(ctx) {
    const STORAGE_SAVED_KEY = 'qishui.saved.v1';
    const STORAGE_PREFS_KEY = 'qishui.prefs.v1';
    const STORAGE_AUTH_KEY = 'qishui.auth.v1';
    const STORAGE_DEVICE_KEY = 'qishui.device.v1';
    const QISHUI_API_BASE = 'https://api.qishui.com';
    const QISHUI_PC_UA = 'LunaPC/3.0.0(290101097)';
    const DESKTOP_CHROME_UA =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
    const MOBILE_UA =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1';

    const TRENDING_COLLECTIONS = [
      { id: 'douyin_hot', qqTopId: 60, name: '汽水 × 抖音热歌榜', sub: '短视频爆款循环', color: '#06b6d4', coverUrl: '' },
      { id: 'soda_rise', qqTopId: 62, name: '全网飙升新声', sub: '24 小时热度激增', color: '#2563eb', coverUrl: '' },
      { id: 'soda_pop', qqTopId: 4, name: '汽水流行风向', sub: '年轻世代精选', color: '#7c3aed', coverUrl: '' },
      { id: 'soda_new', qqTopId: 27, name: '每日新歌速递', sub: '最新上架单曲', color: '#0ea5e9', coverUrl: '' },
      { id: 'soda_net', qqTopId: 28, name: '氛围与网络热曲', sub: '驾车夜听必刷', color: '#14b8a6', coverUrl: '' },
      { id: 'soda_hit', qqTopId: 26, name: '华语热播精选', sub: '高人气金曲合集', color: '#ec4899', coverUrl: '' },
    ];
    const HOT_KEYWORDS = ['抖音热歌', '氛围感', 'DJ 舞曲', '周杰伦', '王菲', '夜车电音', '粤语翻唱', '治愈民谣'];

    function randomDigits(len) {
      let s = String(1 + Math.floor(Math.random() * 8));
      while (s.length < len) s += String(Math.floor(Math.random() * 10));
      return s;
    }

    function randomHex(len) {
      const chars = '0123456789abcdef';
      let out = '';
      for (let i = 0; i < len; i += 1) out += chars[Math.floor(Math.random() * 16)];
      return out;
    }

    function randomUuid() {
      const h = randomHex(32);
      return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
    }

    function randomBase64Url(len) {
      const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
      let out = '';
      for (let i = 0; i < len; i += 1) out += chars[Math.floor(Math.random() * chars.length)];
      return out;
    }

    let deviceProfile = await ctx.storage.get(STORAGE_DEVICE_KEY, null);
    if (!deviceProfile || !/^\d{16}$/.test(String(deviceProfile.deviceId || '')) || !/^\d{15}$/.test(String(deviceProfile.installId || ''))) {
      deviceProfile = {
        deviceId: randomDigits(16),
        installId: randomDigits(15),
        createdAt: Date.now(),
      };
      await ctx.storage.set(STORAGE_DEVICE_KEY, deviceProfile);
    }

    let auth = await ctx.storage.get(STORAGE_AUTH_KEY, {
      cookie: '',
      userId: '',
      nickname: '',
      avatar: '',
      isVip: false,
    });
    let savedPlaylists = await ctx.storage.get(STORAGE_SAVED_KEY, []);
    let prefs = await ctx.storage.get(STORAGE_PREFS_KEY, {
      enableAsAudioSource: true,
      apiBase: '', // optional self-hosted guowenye/qishui-api base URL, e.g. http://192.168.1.10:3000
      cookie: '', // optional sessionid cookie
      quality: 'highest', // 'medium' | 'higher' | 'highest'
    });
    if (!auth.cookie && prefs.cookie) {
      auth = { ...auth, cookie: prefs.cookie };
    }

    let activeTab = 'browse'; // 'browse' | 'search' | 'connect' | 'settings'
    let trendingCards = TRENDING_COLLECTIONS.map((c) => ({ ...c }));
    let userPlaylists = [];
    let loadingUserPlaylists = false;
    let apiRecommended = [];
    let selectedPlaylist = null;
    let searchQuery = '';
    let searching = false;
    let searchResults = [];
    let linkInput = '';
    let parsingLink = false;
    let apiBaseDraft = prefs.apiBase || '';
    let cookieDraft = auth.cookie || prefs.cookie || '';
    let suggestCookieFallback = false;
    let webLoginBusy = false;
    let lastAuthDiag = '';
    let qrState = { imageUrl: '', value: '', status: 'idle', statusText: '' };
    let qrPollGen = 0;
    let importing = { active: false, playlistName: '', done: 0, total: 0, matched: 0, statusText: '' };

    function stopQrPolling() {
      qrPollGen += 1;
    }

    function activeCookie() {
      return String((auth && auth.cookie) || (prefs && prefs.cookie) || '').trim();
    }

    function normalizePastedCookie(raw) {
      let text = String(raw || '').trim();
      if (!text) return '';
      // Support JSON cookie export arrays from browser extensions like EditThisCookie / Cookie-Editor
      if (text.startsWith('[') && text.endsWith(']')) {
        try {
          const arr = JSON.parse(text);
          if (Array.isArray(arr)) {
            const pairs = arr
              .filter((item) => item && typeof item.name === 'string' && typeof item.value === 'string')
              .map((item) => `${item.name.trim()}=${item.value.trim()}`);
            if (pairs.length) return pairs.join('; ');
          }
        } catch {
          // fall through
        }
      }
      // Strip leading "Cookie:" or DevTools header lines
      text = text
        .replace(/^cookie\s*:\s*/i, '')
        .replace(/[\r\n]+/g, '; ')
        .replace(/\s*;\s*/g, '; ')
        .replace(/^;+|;+$/g, '')
        .trim();
      // If user pasted a bare sessionid hex/token without "=", auto-wrap as sessionid=...
      if (text && !text.includes('=') && /^[a-z0-9_\-.]{16,}$/i.test(text)) {
        return `sessionid=${text}`;
      }
      return text;
    }

    function collectSetCookies(res) {
      const out = [];
      if (res && Array.isArray(res.setCookies)) out.push(...res.setCookies);
      if (res && res.headers) {
        const hdr = res.headers['set-cookie'] || res.headers['Set-Cookie'];
        if (hdr && out.length === 0) out.push(String(hdr));
      }
      return out;
    }

    function mergeCookieString(current, rawSetCookieList) {
      const skip = new Set([
        'path',
        'domain',
        'expires',
        'max-age',
        'samesite',
        'secure',
        'httponly',
        'priority',
        'partitioned',
      ]);
      const map = new Map();
      // 1) Parse existing serialized Cookie header (semicolon-delimited only)
      for (const pair of String(current || '').split(';')) {
        const idx = pair.indexOf('=');
        if (idx <= 0) continue;
        const k = pair.slice(0, idx).trim();
        const v = pair.slice(idx + 1).trim();
        if (!k || !v || skip.has(k.toLowerCase())) continue;
        map.set(k, v);
      }
      // 2) Parse each Set-Cookie header strictly by taking only the first ';' segment (NEVER split on ',' inside Expires!)
      for (const rawHeader of rawSetCookieList || []) {
        const str = String(rawHeader || '').trim();
        if (!str) continue;
        const firstSeg = str.split(';')[0].trim();
        const idx = firstSeg.indexOf('=');
        if (idx <= 0) continue;
        const k = firstSeg.slice(0, idx).trim();
        const v = firstSeg.slice(idx + 1).trim();
        if (!k || !v || skip.has(k.toLowerCase())) continue;
        map.set(k, v);
      }
      return Array.from(map.entries())
        .map(([k, v]) => `${k}=${v}`)
        .join('; ');
    }

    function harvestCookiesFromPayload(payload, currentCookie) {
      let merged = String(currentCookie || '');
      if (!payload || typeof payload !== 'object') return merged;
      const d = (payload.data && typeof payload.data === 'object' ? payload.data : {}) || {};
      const authObj = (d.auth && typeof d.auth === 'object' ? d.auth : {}) || {};
      const stringSources = [payload.cookie, d.session_cookie, d.cookie, authObj.cookie];
      for (const raw of stringSources) {
        if (typeof raw === 'string' && raw.includes('=')) {
          merged = mergeCookieString(merged, raw.split(';').map((s) => s.trim()).filter(Boolean));
        }
      }
      const keyCandidates = [
        ['sessionid', d.sessionid || d.session_id || authObj.sessionid || authObj.session_id],
        ['sessionid_ss', d.sessionid_ss || authObj.sessionid_ss],
        ['sid_tt', d.sid_tt || authObj.sid_tt],
        ['sid_guard', d.sid_guard || authObj.sid_guard],
      ];
      const kvList = [];
      for (const [k, v] of keyCandidates) {
        if (typeof v === 'string' && v.trim()) kvList.push(`${k}=${v.trim()}`);
      }
      if (kvList.length) merged = mergeCookieString(merged, kvList);
      return merged;
    }

    async function followRedirectsCollectingCookies(startUrl, initialCookie, maxHops = 6) {
      let cookie = String(initialCookie || '');
      let currentUrl = String(startUrl || '').trim();
      let hops = 0;
      let lastStatus = 0;
      for (let i = 0; i < maxHops; i += 1) {
        if (!currentUrl || !/^https?:\/\//i.test(currentUrl)) break;
        hops += 1;
        const headers = {
          'User-Agent': QISHUI_PC_UA,
          Accept: 'application/json, text/html, */*',
        };
        if (cookie) headers.Cookie = cookie;
        const res = await ctx.http.request({
          method: 'GET',
          url: currentUrl,
          headers,
          followRedirects: false,
          connectTimeoutMs: 7000,
          readTimeoutMs: 12000,
        }).catch(() => null);
        if (!res) break;
        lastStatus = Number(res.status || 0);
        cookie = mergeCookieString(cookie, collectSetCookies(res));
        if (res.body && res.body.trim().startsWith('{')) {
          try {
            cookie = harvestCookiesFromPayload(JSON.parse(res.body), cookie);
          } catch {
            // non-JSON redirect body
          }
        }
        const loc = String((res.headers && (res.headers.location || res.headers.Location)) || '').trim();
        if (lastStatus >= 300 && lastStatus < 400 && loc) {
          try {
            currentUrl = new URL(loc, currentUrl).toString();
          } catch {
            break;
          }
          continue;
        }
        break;
      }
      return { cookie, hops, lastStatus };
    }

    function hasQishuiSessionCookie(cookieStr) {
      return /(?:^|;\s*)(?:sessionid|sessionid_ss|sid_guard|sid_tt|passport_csrf_token)=[^;\s]+/i.test(
        String(cookieStr || ''),
      );
    }

    function hasCoreQishuiSession(cookieStr) {
      return /(?:^|;\s*)(?:sessionid|sessionid_ss|sid_guard|sid_tt)=[^;\s]+/i.test(String(cookieStr || ''));
    }

    function buildPassportQuery(session, bizTraceId) {
      const params = new URLSearchParams();
      params.set('passport_jssdk_version', '2.4.13');
      params.set('passport_jssdk_type', 'normal');
      params.set('is_from_ttaccountsdk', '1');
      params.set('aid', '386088');
      params.set('language', 'zh');
      params.set('account_sdk_source', 'web');
      params.set('p_js_v', '2.4.13');
      params.set('p_js_t', 'pro');
      params.set('p_zt', '3.3.5');
      params.set('p_ver', '1.0.29');
      params.set('request_host', 'app://resources');
      params.set('p_bd', '1.0.0.41');
      params.set('is_new_login', '1');
      params.set('is_from_iesaccountsaas', '1');
      params.set('device_platform', 'PC');
      params.set('version_code', '3.5.2');
      params.set('account_sdk_source_info', '00');
      params.set('biz_trace_id', bizTraceId);
      params.set('device_id', deviceProfile.deviceId);
      params.set('install_id', deviceProfile.installId);
      params.set('did', deviceProfile.deviceId);
      params.set('iid', deviceProfile.installId);
      params.set('msToken', session.msToken);
      return params.toString();
    }

    async function requestQishuiPassport(session, path, formObj) {
      const bizTraceId = randomHex(8);
      const url = `${QISHUI_API_BASE}${path}?${buildPassportQuery(session, bizTraceId)}`;
      const bodyStr = new URLSearchParams(formObj).toString();
      const stub = ctx.crypto && typeof ctx.crypto.md5Hex === 'function'
        ? String(ctx.crypto.md5Hex(bodyStr)).toUpperCase()
        : '';
      const headers = {
        Accept: 'application/json, text/javascript',
        'User-Agent': QISHUI_PC_UA,
        'x-tt-passport-verify-portrait': session.portraitId,
        'x-tt-passport-trace-id': bizTraceId,
        'Content-Type': 'application/x-www-form-urlencoded',
      };
      if (stub) headers['x-ss-stub'] = stub;
      if (session.cookie) {
        headers.Cookie = session.cookie;
        const csrfMatch = /(?:^|;\s*)passport_csrf_token=([^;\s]+)/i.exec(session.cookie);
        if (csrfMatch && csrfMatch[1]) headers['x-tt-passport-csrf-token'] = csrfMatch[1];
      }
      const res = await ctx.http.request({
        method: 'POST',
        url,
        headers,
        body: bodyStr,
        connectTimeoutMs: 7000,
        readTimeoutMs: 12000,
      });
      session.cookie = mergeCookieString(session.cookie, collectSetCookies(res));
      let json = null;
      try {
        json = res && res.body ? JSON.parse(res.body) : null;
      } catch {
        json = null;
      }
      return { status: res ? res.status : 0, json, cookie: session.cookie };
    }

    async function fetchQishuiProfileAndPlaylists() {
      const cookie = activeCookie();
      if (!cookie) {
        lastAuthDiag = '未检测到汽水会话 Cookie';
        return false;
      }
      loadingUserPlaylists = true;
      lastAuthDiag = '';
      ctx.ui.refreshPanel();
      try {
        const meRes = await ctx.http.request({
          method: 'GET',
          url: `${QISHUI_API_BASE}/luna/pc/me?aid=386088&device_platform=PC&version_code=3.5.2&device_id=${deviceProfile.deviceId}&install_id=${deviceProfile.installId}`,
          headers: { 'User-Agent': QISHUI_PC_UA, Cookie: cookie, Accept: 'application/json' },
          connectTimeoutMs: 6000,
          readTimeoutMs: 10000,
        });
        const meStatus = Number((meRes && meRes.status) || 0);
        let meJson = null;
        try {
          meJson = meRes && meRes.body ? JSON.parse(meRes.body) : null;
        } catch {
          meJson = null;
        }
        const myInfo = meJson && (meJson.my_info || (meJson.data && meJson.data.my_info));
        if (myInfo && (myInfo.id || myInfo.nickname)) {
          const avObj = myInfo.medium_avatar_url || myInfo.avatar_url || myInfo.thumb_avatar_url || '';
          const avUrl =
            typeof avObj === 'string'
              ? avObj.replace(/^http:\/\//i, 'https://')
              : Array.isArray(avObj.urls) && avObj.urls[0] && avObj.uri
                ? `${avObj.urls[0]}${avObj.uri}~c5_200x200.jpg`.replace(/^http:\/\//i, 'https://')
                : '';
          auth = {
            cookie,
            userId: String(myInfo.id || auth.userId || ''),
            nickname: String(myInfo.nickname || auth.nickname || '汽水用户'),
            avatar: avUrl || auth.avatar || '',
            isVip: Boolean(myInfo.is_vip || /vip/i.test(String(myInfo.vip_stage || ''))),
          };
          await ctx.storage.set(STORAGE_AUTH_KEY, auth);
        } else {
          const apiCode =
            meJson &&
            (meJson.status_code !== undefined && meJson.status_code !== null
              ? meJson.status_code
              : meJson.err_no !== undefined && meJson.err_no !== null
                ? meJson.err_no
                : meJson.data && meJson.data.error_code);
          const apiMsg = String((meJson && (meJson.status_msg || meJson.message || (meJson.data && meJson.data.description))) || '').trim();
          lastAuthDiag = `汽水接口校验未通过（HTTP ${meStatus || '超时'}${apiCode !== undefined ? ` / code=${apiCode}` : ''}${apiMsg ? `：${apiMsg}` : ''}）。抖音网页会话与汽水独立鉴权域可能未互通，建议优先使用上方「免登录分享链接直解」或从桌面端抓取含 api.qishui.com 作用域的 sessionid。`;
        }

        const plRes = await ctx.http.request({
          method: 'GET',
          url: `${QISHUI_API_BASE}/luna/pc/me/playlist?cursor=&count=50&aid=386088&device_platform=PC&version_code=3.5.2&device_id=${deviceProfile.deviceId}&install_id=${deviceProfile.installId}`,
          headers: { 'User-Agent': QISHUI_PC_UA, Cookie: cookie, Accept: 'application/json' },
          connectTimeoutMs: 6000,
          readTimeoutMs: 12000,
        });
        let plJson = null;
        try {
          plJson = plRes && plRes.body ? JSON.parse(plRes.body) : null;
        } catch {
          plJson = null;
        }
        const rawList = (plJson && (plJson.playlists || (plJson.data && plJson.data.playlists))) || [];
        if (Array.isArray(rawList) && rawList.length) {
          userPlaylists = rawList
            .map((item) => {
              const pid = String((item && item.id) || '').trim();
              if (!pid) return null;
              const coverObj = item.url_cover || {};
              const cover =
                typeof coverObj === 'string'
                  ? coverObj
                  : Array.isArray(coverObj.urls) && coverObj.urls[0] && coverObj.uri
                    ? `${coverObj.urls[0]}${coverObj.uri}~c5_300x300.jpg`
                    : '';
              return {
                id: pid,
                name: String(item.title || item.public_title || '汽水歌单').trim(),
                trackCount: Number(item.count_tracks || (item.resource_cnt && item.resource_cnt.track_cnt) || 0),
                coverUrl: cover,
              };
            })
            .filter(Boolean);
        }
        const ok = Boolean(auth.userId || userPlaylists.length);
        if (ok) lastAuthDiag = '';
        return ok;
      } catch (err) {
        lastAuthDiag = `连接汽水接口失败：${(err && err.message) || '网络异常'}，建议直接使用「免登录分享链接直解」`;
        return false;
      } finally {
        loadingUserPlaylists = false;
        ctx.ui.refreshPanel();
      }
    }

    async function startQishuiWebLogin() {
      if (!ctx.auth || typeof ctx.auth.openWebLogin !== 'function') {
        ctx.ui.toast('请先更新弥音客户端至最新版本，即可使用官方网页安全登录', 3600);
        return;
      }
      if (webLoginBusy) return;
      stopQrPolling();
      webLoginBusy = true;
      lastAuthDiag = '';
      qrState = { imageUrl: '', value: '', status: 'waiting', statusText: '正在打开抖音 / 汽水官方登录页，请在弹窗内完成登录…' };
      ctx.ui.refreshPanel();
      try {
        const res = await ctx.auth.openWebLogin({
          url: 'https://www.douyin.com/',
          title: '抖音 / 汽水账号官方网页登录',
          cookieUrls: [
            'https://www.douyin.com/',
            'https://sso.douyin.com/',
            'https://music.douyin.com/',
            'https://www.qishui.com/',
            'https://api.qishui.com/',
          ],
          requiredCookieGroups: [['sessionid'], ['sid_tt'], ['sessionid_ss']],
          userAgent: DESKTOP_CHROME_UA,
          clearExistingCookies: true,
        });
        if (!res || !res.ok) {
          if (res && res.cancelled) {
            qrState = { imageUrl: '', value: '', status: 'idle', statusText: '' };
          } else {
            qrState = {
              imageUrl: '',
              value: '',
              status: 'error',
              statusText: (res && res.error) || '网页登录未完成，请重试',
            };
            ctx.ui.toast(qrState.statusText, 3200);
          }
          ctx.ui.refreshPanel();
          return;
        }
        const captured = normalizePastedCookie(res.cookie || '');
        if (!captured) {
          throw new Error('已关闭登录窗口但未采集到有效会话 Cookie');
        }
        auth = { ...auth, cookie: captured };
        prefs = { ...prefs, cookie: captured };
        cookieDraft = captured;
        await ctx.storage.set(STORAGE_AUTH_KEY, auth);
        await ctx.storage.set(STORAGE_PREFS_KEY, prefs);
        qrState = { imageUrl: '', value: '', status: 'waiting', statusText: '已采集会话，正在向 api.qishui.com 核验账号与歌单…' };
        ctx.ui.refreshPanel();
        const synced = await fetchQishuiProfileAndPlaylists();
        if (synced) {
          suggestCookieFallback = false;
          qrState = { imageUrl: '', value: '', status: 'idle', statusText: '' };
          activeTab = 'browse';
          ctx.ui.haptic('success');
          ctx.ui.toast(`已同步汽水账号：${auth.nickname || '汽水用户'}${userPlaylists.length ? `（${userPlaylists.length} 个歌单）` : ''}`);
        } else {
          // Do NOT fake login success when ByteDance blocks cross-domain api.qishui.com auth!
          auth = { cookie: '', userId: '', nickname: '', avatar: '', isVip: false };
          prefs = { ...prefs, cookie: '' };
          await ctx.storage.set(STORAGE_AUTH_KEY, auth);
          await ctx.storage.set(STORAGE_PREFS_KEY, prefs);
          suggestCookieFallback = true;
          qrState = {
            imageUrl: '',
            value: '',
            status: 'error',
            statusText: lastAuthDiag || '抖音网页会话未能通过汽水独立接口鉴权，建议直接使用上方「免登录分享链接直解」导入歌单！',
          };
          ctx.ui.toast('抖音网页会话未通过汽水接口鉴权，推荐使用免登录分享链接导入', 3800);
        }
      } catch (e) {
        qrState = {
          imageUrl: '',
          value: '',
          status: 'error',
          statusText: `官方网页登录失败：${(e && e.message) || '请重试'}`,
        };
        ctx.ui.toast(qrState.statusText, 3400);
      } finally {
        webLoginBusy = false;
        ctx.ui.refreshPanel();
      }
    }

    async function startQishuiQrLogin() {
      stopQrPolling();
      const myGen = qrPollGen;
      qrState = { imageUrl: '', value: '', status: 'waiting', statusText: '正在向汽水通行证申请二维码…' };
      ctx.ui.refreshPanel();
      try {
        const session = {
          msToken: `${randomBase64Url(118)}==`,
          portraitId: `${randomUuid()}.login`,
          cookie: '',
          isFrontier: false,
          token: '',
        };
        const res = await requestQishuiPassport(session, '/passport/web/get_qrcode/', {
          need_logo: 'false',
          need_short_url: 'false',
          service: QISHUI_API_BASE,
          next: QISHUI_API_BASE,
        });
        const data = (res && res.json && res.json.data) || {};
        const token = String(data.token || '').trim();
        const qrImg = String(data.qrcode || '').trim();
        const indexUrl = String(data.qrcode_index_url || '').trim();
        if (!token || (!qrImg && !indexUrl)) {
          throw new Error(String(data.description || '汽水二维码生成失败'));
        }
        session.token = token;
        session.isFrontier = Boolean(data.is_frontier);
        if (myGen !== qrPollGen) return;
        qrState = {
          imageUrl: qrImg.startsWith('data:image/') ? qrImg : '',
          value: indexUrl,
          status: 'waiting',
          statusText: '请使用「抖音 App」或「汽水音乐 App」扫码授权登录',
        };
        ctx.ui.refreshPanel();

        void (async () => {
          let rateLimitHits = 0;
          for (let round = 0; round < 65; round += 1) {
            await new Promise((r) => setTimeout(r, 2600));
            if (myGen !== qrPollGen) return;
            try {
              const chk = await requestQishuiPassport(session, '/passport/web/check_qrconnect/', {
                need_logo: 'false',
                need_short_url: 'false',
                is_frontier: session.isFrontier ? 'true' : 'false',
                token: session.token,
                is_new_login: '1',
                next: QISHUI_API_BASE,
              });
              if (myGen !== qrPollGen) return;
              const d = (chk && chk.json && chk.json.data) || {};
              const errCode = Number(d.error_code || 0);
              const rawStatus = String(d.status || '').toLowerCase();
              if (errCode === 7) {
                rateLimitHits += 1;
                if (rateLimitHits >= 3) {
                  suggestCookieFallback = true;
                  qrState = {
                    ...qrState,
                    statusText: `汽水通行证限流冷却中 (7 · 第 ${rateLimitHits} 次)，正在自动重试；也可直接在下方粘贴分享链接或 Cookie`,
                  };
                  ctx.ui.refreshPanel();
                }
                // Temporary rate-limit cooldown (5s, matching libresoda!)
                await new Promise((r) => setTimeout(r, 5000));
                continue;
              }
              rateLimitHits = 0;
              if (errCode === 2046 || d.verify_center_decision_conf) {
                suggestCookieFallback = true;
                qrState = {
                  ...qrState,
                  status: 'error',
                  statusText:
                    '触发抖音/汽水二次安全校验（2046），纯协议扫码无法弹出官方滑块。请直接点击下方「官方网页安全登录（零 2046）」一键登录！',
                };
                ctx.ui.toast('触发汽水 2046 安全校验，请改用「官方网页安全登录」', 3600);
                ctx.ui.refreshPanel();
                return;
              }
              if (rawStatus === 'scanned' || rawStatus === '2') {
                qrState = { ...qrState, status: 'scanned', statusText: '已扫码，请在手机端点击「确认登录」' };
                ctx.ui.refreshPanel();
                continue;
              }
              if (rawStatus === 'expired' || rawStatus === '5' || errCode === 2) {
                qrState = { ...qrState, status: 'expired', statusText: '二维码已过期，请点击刷新' };
                ctx.ui.refreshPanel();
                return;
              }
              const isConfirmed =
                rawStatus === 'confirmed' ||
                rawStatus === 'success' ||
                rawStatus === '3' ||
                Boolean(d.logged_in);
              if (isConfirmed) {
                qrState = { ...qrState, status: 'scanned', statusText: '已确认授权，正在逐跳采集汽水登录凭证…' };
                ctx.ui.refreshPanel();
                session.cookie = harvestCookiesFromPayload(chk && chk.json, session.cookie);
                const redir = String(d.redirect_url || '').trim();
                let hopInfo = { cookie: session.cookie, hops: 0, lastStatus: 0 };
                if (redir && /^https?:\/\//i.test(redir)) {
                  hopInfo = await followRedirectsCollectingCookies(redir, session.cookie, 6);
                  session.cookie = hopInfo.cookie;
                }
                if (!hasCoreQishuiSession(session.cookie)) {
                  // Fallback probe: verify whether harvested non-standard session cookies authenticate /luna/pc/me
                  let verifiedViaMe = false;
                  if (hasQishuiSessionCookie(session.cookie) || session.cookie.length > 24) {
                    const meProbe = await ctx.http.request({
                      method: 'GET',
                      url: `${QISHUI_API_BASE}/luna/pc/me?aid=386088&device_platform=PC&version_code=3.5.2&device_id=${deviceProfile.deviceId}&install_id=${deviceProfile.installId}`,
                      headers: { 'User-Agent': QISHUI_PC_UA, Cookie: session.cookie, Accept: 'application/json' },
                      connectTimeoutMs: 6000,
                      readTimeoutMs: 10000,
                    }).catch(() => null);
                    const meJson = meProbe && meProbe.body ? JSON.parse(meProbe.body) : null;
                    const myInfo = meJson && (meJson.my_info || (meJson.data && meJson.data.my_info));
                    if (myInfo && (myInfo.id || myInfo.nickname)) {
                      verifiedViaMe = true;
                    }
                  }
                  if (!verifiedViaMe) {
                    suggestCookieFallback = true;
                    throw new Error(
                      `扫码已确认（追踪 ${hopInfo.hops} 跳 / HTTP ${hopInfo.lastStatus || 200}），但字节未下发 sessionid（可能命中风控），请使用下方 Cookie 兜底登录或分享链接直解`,
                    );
                  }
                }
                suggestCookieFallback = false;
                auth = { ...auth, cookie: session.cookie };
                prefs = { ...prefs, cookie: session.cookie };
                cookieDraft = session.cookie;
                await ctx.storage.set(STORAGE_AUTH_KEY, auth);
                await ctx.storage.set(STORAGE_PREFS_KEY, prefs);
                stopQrPolling();
                qrState = { imageUrl: '', value: '', status: 'idle', statusText: '' };
                activeTab = 'browse';
                ctx.ui.haptic('success');
                ctx.ui.toast('汽水音乐扫码登录成功，正在同步个人歌单…');
                await fetchQishuiProfileAndPlaylists();
                return;
              }
            } catch (err) {
              if (myGen === qrPollGen && err && err.message && /Cookie|兜底|sessionid|2046/.test(err.message)) {
                qrState = { ...qrState, status: 'error', statusText: err.message };
                ctx.ui.toast(err.message, 3600);
                ctx.ui.refreshPanel();
                return;
              }
            }
          }
          if (myGen === qrPollGen) {
            qrState = { ...qrState, status: 'expired', statusText: '扫码超时，请点击刷新二维码' };
            ctx.ui.refreshPanel();
          }
        })();
      } catch (e) {
        if (myGen !== qrPollGen) return;
        qrState = { imageUrl: '', value: '', status: 'error', statusText: `汽水二维码生成失败：${(e && e.message) || '请稍后重试'}` };
        ctx.ui.refreshPanel();
      }
    }

    async function resolveKugouUrlViaHost(bridgedSong, quality) {
      if (!bridgedSong || !bridgedSong.hash || !ctx.kugou || typeof ctx.kugou.getSongUrl !== 'function') return null;
      const res = await ctx.kugou.getSongUrl(bridgedSong.hash, quality || '320', {
        albumId: bridgedSong.albumId,
        albumAudioId: bridgedSong.mixSongId,
      }).catch(() => null);
      const body = res && res.body;
      const urls = [];
      if (body && Array.isArray(body.url)) urls.push(...body.url);
      else if (body && typeof body.url === 'string') urls.push(body.url);
      if (body && body.data && Array.isArray(body.data.url)) urls.push(...body.data.url);
      else if (body && body.data && typeof body.data.url === 'string') urls.push(body.data.url);
      const first = urls.find((u) => typeof u === 'string' && /^https?:\/\//i.test(u));
      if (!first) return null;
      return {
        url: first,
        quality: /\.flac(?:\?|$)/i.test(first) ? 'flac' : quality || '320',
      };
    }

    function cleanApiBase() {
      return String((prefs && prefs.apiBase) || '').trim().replace(/\/+$/, '');
    }

    async function callCustomQishuiApi(path) {
      const base = cleanApiBase();
      if (!base) return null;
      const headers = { 'User-Agent': MOBILE_UA };
      if (prefs.cookie) headers.Cookie = prefs.cookie;
      const res = await ctx.http.request({
        method: 'GET',
        url: `${base}${path}`,
        headers,
        connectTimeoutMs: 6000,
        readTimeoutMs: 12000,
      });
      try {
        return res && res.body ? JSON.parse(res.body) : null;
      } catch {
        return null;
      }
    }

    function extractRouterDataJson(html) {
      const str = String(html || '');
      const marker = str.indexOf('_ROUTER_DATA');
      if (marker < 0) return null;
      const start = str.indexOf('{', marker);
      if (start < 0) return null;
      let depth = 0;
      let inStr = false;
      let escaped = false;
      for (let i = start; i < str.length; i += 1) {
        const ch = str[i];
        if (inStr) {
          if (escaped) escaped = false;
          else if (ch === '\\') escaped = true;
          else if (ch === '"') inStr = false;
          continue;
        }
        if (ch === '"') inStr = true;
        else if (ch === '{') depth += 1;
        else if (ch === '}') {
          depth -= 1;
          if (depth === 0) {
            try {
              return JSON.parse(str.slice(start, i + 1));
            } catch {
              return null;
            }
          }
        }
      }
      return null;
    }

    function pickCoverUrl(obj) {
      if (!obj) return '';
      if (typeof obj === 'string') return obj.replace(/^http:\/\//i, 'https://');
      const urls = obj.urls || obj.url_list;
      const uri = obj.uri || '';
      if (Array.isArray(urls) && urls.length) {
        const prefix = String(urls[0] || '');
        if (uri && !prefix.includes(uri)) {
          return `${prefix}${uri}~c5_720x720.jpeg`.replace(/^http:\/\//i, 'https://');
        }
        return prefix.replace(/^http:\/\//i, 'https://');
      }
      return '';
    }

    function normalizeQishuiTrack(raw) {
      if (!raw) return null;
      const t = raw.track || (raw.entity && raw.entity.track) || raw;
      const id = String(t.id || t.track_id || raw.id || '').trim();
      const title = String(t.name || t.title || raw.name || '').trim();
      if (!title) return null;
      const artistsArr = Array.isArray(t.artists)
        ? t.artists.map((a) => String((a && (a.name || a.title)) || '').trim()).filter(Boolean)
        : t.artist
          ? [String(t.artist)]
          : [];
      const albumName = String((t.album && (t.album.name || t.album.title)) || t.albumName || '').trim();
      const coverUrl =
        pickCoverUrl((t.album && t.album.url_cover) || t.cover || t.url_cover || raw.coverUrl) || '';
      const rawDur = Number(t.duration || t.duration_ms || 0);
      const duration = rawDur > 10000 ? Math.round(rawDur / 1000) : Math.round(rawDur);
      const directUrl = String(t.url || t.play_url || raw.playUrl || '').trim();
      return {
        qishuiId: id || `${title}_${artistsArr[0] || ''}`,
        title,
        artist: artistsArr.join(' / ') || '汽水音乐人',
        album: albumName,
        coverUrl,
        duration,
        directUrl: /^https?:\/\//i.test(directUrl) ? directUrl : '',
      };
    }

    async function fetchTrendingCollectionTracks(qqTopId) {
      const res = await ctx.http.request({
        method: 'POST',
        url: 'https://u.y.qq.com/cgi-bin/musicu.fcg',
        headers: { 'Content-Type': 'application/json', Referer: 'https://y.qq.com/', 'User-Agent': MOBILE_UA },
        body: JSON.stringify({
          detail: {
            module: 'musicToplist.ToplistInfoServer',
            method: 'GetDetail',
            param: { topId: Number(qqTopId), offset: 0, num: 60, period: '' },
          },
        }),
        connectTimeoutMs: 7000,
        readTimeoutMs: 10000,
      });
      const json = res && res.body ? JSON.parse(res.body) : null;
      const list = (json && json.detail && json.detail.data && json.detail.data.songInfoList) || [];
      return list
        .map((s) => {
          const albumMid = String((s.album && s.album.mid) || '').trim();
          const singers = Array.isArray(s.singer) ? s.singer.map((a) => a.name).filter(Boolean).join(' / ') : '热门歌手';
          return {
            qishuiId: `trend_${s.mid || s.id}`,
            title: String(s.title || s.name || '').trim(),
            artist: singers,
            album: String((s.album && s.album.name) || ''),
            coverUrl: albumMid ? `https://y.qq.com/music/photo_new/T002R300x300M000${albumMid}.jpg` : '',
            duration: Number(s.interval || 0),
            directUrl: '',
          };
        })
        .filter((x) => Boolean(x.title));
    }

    async function hydrateTrendingCovers() {
      if (cleanApiBase()) {
        try {
          const rec = await callCustomQishuiApi('/recommend/playlist');
          const list = (rec && (rec.data || rec.playlists || rec.list)) || [];
          if (Array.isArray(list) && list.length) {
            apiRecommended = list.slice(0, 12).map((p) => ({
              id: String(p.id || p.playlist_id || ''),
              name: String(p.title || p.name || '汽水推荐歌单'),
              sub: `${Number(p.count_tracks || p.trackCount || 0) || '精选'} 首`,
              coverUrl: pickCoverUrl(p.url_cover || p.cover || p.coverUrl),
            }));
            ctx.ui.refreshPanel();
            return;
          }
        } catch {
          // fallback to built-in trending
        }
      }
      try {
        const reqBody = {};
        for (const c of trendingCards) {
          reqBody[`top_${c.qqTopId}`] = {
            module: 'musicToplist.ToplistInfoServer',
            method: 'GetDetail',
            param: { topId: c.qqTopId, offset: 0, num: 1, period: '' },
          };
        }
        const res = await ctx.http.request({
          method: 'POST',
          url: 'https://u.y.qq.com/cgi-bin/musicu.fcg',
          headers: { 'Content-Type': 'application/json', Referer: 'https://y.qq.com/', 'User-Agent': MOBILE_UA },
          body: JSON.stringify(reqBody),
          connectTimeoutMs: 6000,
          readTimeoutMs: 10000,
        });
        const json = res && res.body ? JSON.parse(res.body) : null;
        if (!json) return;
        trendingCards = trendingCards.map((c) => {
          const info = json[`top_${c.qqTopId}`] && json[`top_${c.qqTopId}`].data && json[`top_${c.qqTopId}`].data.data;
          const cover = info && (info.frontPicUrl || info.headPicUrl);
          return cover ? { ...c, coverUrl: String(cover).replace(/^http:\/\//i, 'https://') } : c;
        });
        ctx.ui.refreshPanel();
      } catch {
        // non-fatal
      }
    }

    async function fetchQishuiSharePlaylist(playlistId) {
      // 1. If custom qishui-api configured, try it first
      if (cleanApiBase()) {
        const apiRes = await callCustomQishuiApi(`/playlist/detail?id=${encodeURIComponent(playlistId)}`).catch(() => null);
        const rawList =
          (apiRes && (apiRes.tracks || (apiRes.data && (apiRes.data.tracks || apiRes.data.media_resources)))) || [];
        if (Array.isArray(rawList) && rawList.length) {
          const plInfo = (apiRes && (apiRes.playlist || (apiRes.data && apiRes.data.playlist))) || {};
          return {
            id: String(playlistId),
            name: String(plInfo.title || plInfo.name || '汽水歌单'),
            coverUrl: pickCoverUrl(plInfo.url_cover || plInfo.cover),
            tracks: rawList.map(normalizeQishuiTrack).filter(Boolean),
          };
        }
      }

      // 2. Pure on-device zero-login H5 share page _ROUTER_DATA parser!
      const h5Res = await ctx.http.request({
        method: 'GET',
        url: `https://music.douyin.com/qishui/share/playlist?playlist_id=${encodeURIComponent(playlistId)}`,
        headers: { 'User-Agent': MOBILE_UA, Accept: 'text/html,application/xhtml+xml' },
        connectTimeoutMs: 7000,
        readTimeoutMs: 12000,
      });
      const rd = extractRouterDataJson(h5Res && h5Res.body);
      const loader = (rd && rd.loaderData) || {};
      const page = loader.playlist_page || loader.playlist || Object.values(loader).find((v) => v && (v.playlistInfo || v.trackList || v.medias)) || {};
      const info = page.playlistInfo || page.playlist || {};
      const rawTracks =
        (Array.isArray(page.audioWithLyricsOptionList) && page.audioWithLyricsOptionList.length && page.audioWithLyricsOptionList) ||
        (Array.isArray(page.medias) && page.medias.length && page.medias) ||
        (Array.isArray(page.trackList) && page.trackList.length && page.trackList) ||
        (Array.isArray(info.tracks) && info.tracks) ||
        [];
      const tracks = rawTracks.map(normalizeQishuiTrack).filter(Boolean);
      if (!tracks.length) {
        throw new Error('该汽水歌单暂未公开曲目或链接已失效，请确认已在汽水音乐设为公开歌单');
      }
      return {
        id: String(info.id || playlistId),
        name: String(info.title || info.name || '汽水分享歌单'),
        coverUrl: pickCoverUrl(info.url_cover || info.cover) || (tracks[0] && tracks[0].coverUrl) || '',
        tracks,
      };
    }

    async function fetchQishuiSingleTrack(trackId) {
      const seoRes = await ctx.http.request({
        method: 'GET',
        url: `https://beta-luna.douyin.com/luna/h5/seo_track?track_id=${encodeURIComponent(trackId)}`,
        headers: { 'User-Agent': MOBILE_UA },
        connectTimeoutMs: 6000,
        readTimeoutMs: 10000,
      });
      const json = seoRes && seoRes.body ? JSON.parse(seoRes.body) : null;
      const trackRaw = json && (json.track || (json.seo_track && json.seo_track.track));
      const norm = normalizeQishuiTrack(trackRaw);
      if (norm) return norm;
      const h5 = await ctx.http.request({
        method: 'GET',
        url: `https://music.douyin.com/qishui/share/track?track_id=${encodeURIComponent(trackId)}`,
        headers: { 'User-Agent': MOBILE_UA },
        connectTimeoutMs: 7000,
        readTimeoutMs: 10000,
      });
      const rd = extractRouterDataJson(h5 && h5.body);
      const page = rd && rd.loaderData && (rd.loaderData.track_page || Object.values(rd.loaderData).find((v) => v && v.track));
      const fallback = normalizeQishuiTrack(page && (page.track || page.audioWithLyricsOption));
      if (!fallback) throw new Error('未能解析该汽水音乐单曲链接');
      return fallback;
    }

    async function openQishuiShareLink(rawValue) {
      const initial = String(rawValue || '').trim();
      if (!initial) {
        ctx.ui.toast('请粘贴汽水音乐歌单或单曲分享链接');
        return;
      }
      parsingLink = true;
      ctx.ui.refreshPanel();
      try {
        let text = initial;
        const shortMatch = /https?:\/\/(?:qishui\.douyin\.com|luna\.douyin\.com|v\.douyin\.com)\/[^\s"'<>]+/i.exec(initial);
        if (shortMatch && !/playlist_id=\d+|track_id=\d+/i.test(shortMatch[0])) {
          try {
            const res = await ctx.http.request({
              method: 'GET',
              url: shortMatch[0],
              headers: { 'User-Agent': MOBILE_UA },
              connectTimeoutMs: 7000,
              readTimeoutMs: 10000,
            });
            text = `${initial} ${(res && res.finalUrl) || ''} ${(res && res.headers && (res.headers.location || res.headers.Location)) || ''}`;
            // Sometimes H5 HTML already loaded directly on the redirected page
            const rdDirect = extractRouterDataJson(res && res.body);
            if (rdDirect && rdDirect.loaderData && rdDirect.loaderData.playlist_page) {
              const pInfo = rdDirect.loaderData.playlist_page.playlistInfo;
              if (pInfo && pInfo.id) text += ` playlist_id=${pInfo.id}`;
            }
          } catch {
            // keep initial
          }
        }

        const plMatch = /playlist_id=(\d+)/i.exec(text) || /playlist\/(\d+)/i.exec(text);
        if (plMatch && plMatch[1]) {
          linkInput = '';
          const parsed = await fetchQishuiSharePlaylist(plMatch[1]);
          selectedPlaylist = { ...parsed, loading: false };
          activeTab = 'browse';
          const nextSaved = [
            { id: parsed.id, name: parsed.name, coverUrl: parsed.coverUrl, trackCount: parsed.tracks.length, tracks: parsed.tracks.slice(0, 120) },
            ...savedPlaylists.filter((p) => p.id !== parsed.id),
          ].slice(0, 10);
          savedPlaylists = nextSaved;
          await ctx.storage.set(STORAGE_SAVED_KEY, nextSaved);
          ctx.ui.haptic('success');
          ctx.ui.toast(`已解析汽水歌单「${parsed.name}」（共 ${parsed.tracks.length} 首）`);
          return;
        }

        const trackMatch = /track_id=(\d+)/i.exec(text) || /track\/(\d+)/i.exec(text);
        if (trackMatch && trackMatch[1]) {
          linkInput = '';
          const single = await fetchQishuiSingleTrack(trackMatch[1]);
          selectedPlaylist = { id: `track_${single.qishuiId}`, name: single.title, coverUrl: single.coverUrl, tracks: [single], loading: false };
          activeTab = 'browse';
          ctx.ui.haptic('success');
          ctx.ui.toast(`已解析汽水单曲《${single.title}》`);
          return;
        }

        if (/^\d{10,}$/.test(initial)) {
          linkInput = '';
          const parsed = await fetchQishuiSharePlaylist(initial);
          selectedPlaylist = { ...parsed, loading: false };
          activeTab = 'browse';
          return;
        }

        ctx.ui.toast('未识别到汽水音乐歌单/单曲链接，请在汽水音乐点击「分享 → 复制链接」后粘贴');
      } catch (e) {
        ctx.ui.toast(`解析失败：${(e && e.message) || '请检查链接是否有效'}`, 3400);
      } finally {
        parsingLink = false;
        ctx.ui.refreshPanel();
      }
    }

    function normalizeCmp(s) {
      return String(s || '')
        .toLowerCase()
        .replace(/[（(【\[].*?[）)\]】]/g, '')
        .replace(/[^0-9a-zA-Z\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]+/g, '')
        .trim();
    }

    async function matchToKugouSong(track) {
      const primaryArtist = String(track.artist || '').split(/[/、&,，]+/)[0] || '';
      const kw = `${track.title} ${primaryArtist}`.trim();
      if (!kw) return null;
      const { songs } = await ctx.kugou.searchSongs(kw, 1, 8);
      if (!Array.isArray(songs) || !songs.length) return null;
      const targetTitle = normalizeCmp(track.title);
      const targetArtist = normalizeCmp(primaryArtist);
      let best = null;
      let bestScore = 0;
      for (const cand of songs) {
        if (!cand || !cand.hash) continue;
        const ct = normalizeCmp(cand.title);
        const ca = normalizeCmp(cand.artist);
        let score = 0;
        if (ct === targetTitle) score += 0.6;
        else if (ct.includes(targetTitle) || targetTitle.includes(ct)) score += 0.42;
        if (targetArtist && (ca.includes(targetArtist) || targetArtist.includes(ca))) score += 0.3;
        if (track.duration > 0 && cand.duration > 0 && Math.abs(track.duration - cand.duration) <= 8) score += 0.1;
        if (!cand.isGray) score += 0.05;
        if (score > bestScore) {
          bestScore = score;
          best = cand;
        }
      }
      return bestScore >= 0.6 ? best : null;
    }

    async function resolveCustomQishuiPlayUrl(qishuiId) {
      if (!cleanApiBase() || !qishuiId || String(qishuiId).startsWith('trend_')) return null;
      const res = await callCustomQishuiApi(`/media/player?id=${encodeURIComponent(qishuiId)}&quality=${encodeURIComponent(prefs.quality || 'highest')}`).catch(() => null);
      const url = String((res && (res.url || (res.data && res.data.url))) || '').trim();
      if (!/^https?:\/\//i.test(url)) return null;
      return {
        url,
        quality: prefs.quality === 'highest' ? 'flac' : '320',
        sourceTag: '汽水音乐直连',
      };
    }

    async function playQishuiTrackList(tracks, startIndex) {
      if (!tracks || !tracks.length) return;
      if (!ctx.player || typeof ctx.player.playTracks !== 'function') {
        ctx.ui.toast('当前版本不支持插件直播，请升级弥音客户端');
        return;
      }
      const safeIdx = Math.max(0, Math.min(tracks.length - 1, Number(startIndex) || 0));
      const target = tracks[safeIdx];
      let resolvedUrl = target.directUrl || '';
      if (!resolvedUrl && cleanApiBase()) {
        const custom = await resolveCustomQishuiPlayUrl(target.qishuiId);
        if (custom && custom.url) resolvedUrl = custom.url;
      }
      // Seamless match against KuGou hash when playing out-of-the-box without custom qishui-api!
      let matchedHash = '';
      if (!resolvedUrl) {
        const hit = await matchToKugouSong(target).catch(() => null);
        if (hit && hit.hash) matchedHash = hit.hash;
      }
      const queueSongs = tracks.map((t, idx) => ({
        id: `qishui_${t.qishuiId}`,
        hash: idx === safeIdx ? matchedHash : '',
        title: t.title,
        artist: t.artist,
        album: t.album,
        coverUrl: t.coverUrl,
        duration: t.duration,
        ...(idx === safeIdx && resolvedUrl ? { resolvedUrl } : {}),
      }));
      await ctx.player.playTracks(queueSongs, safeIdx);
      ctx.ui.haptic('light');
    }

    async function runSearch(keyword) {
      const kw = String(keyword !== undefined && keyword !== null ? keyword : searchQuery).trim();
      searchQuery = kw;
      if (!kw) {
        searchResults = [];
        ctx.ui.refreshPanel();
        return;
      }
      searching = true;
      ctx.ui.refreshPanel();
      try {
        if (cleanApiBase()) {
          const apiRes = await callCustomQishuiApi(`/search?q=${encodeURIComponent(kw)}`).catch(() => null);
          const list = (apiRes && (apiRes.tracks || apiRes.data || apiRes.list)) || [];
          if (Array.isArray(list) && list.length) {
            searchResults = list.map(normalizeQishuiTrack).filter(Boolean);
            return;
          }
        }
        // Zero-config fallback: instant search via MELUNE catalog so Search always works out-of-the-box!
        const res = await ctx.kugou.searchSongs(kw, 1, 25);
        searchResults = ((res && res.songs) || []).map((s) => ({
          qishuiId: `trend_${s.hash || s.id}`,
          title: s.title,
          artist: s.artist,
          album: s.album || '',
          coverUrl: s.coverUrl || '',
          duration: s.duration || 0,
          directUrl: '',
        }));
      } catch {
        searchResults = [];
        ctx.ui.toast('搜索失败，请检查网络连接');
      } finally {
        searching = false;
        ctx.ui.refreshPanel();
      }
    }

    async function resolveSafeImportName(rawName) {
      let clean = String(rawName || '').trim() || '汽水音乐歌单';
      const reservedRe = /^(?:我喜欢|我喜欢的音乐|我喜欢的歌曲|我收藏的|我收藏的音乐|我的喜欢|我的收藏|默认收藏|默认列表|本地音乐|红心歌单|喜欢|likes?|favorites?)$/i;
      if (reservedRe.test(clean) || (/喜欢的音乐$/.test(clean) && clean.indexOf('汽水') === -1)) {
        clean = `汽水 · ${clean}`;
      }
      let existing = [];
      try {
        if (ctx.kugou && typeof ctx.kugou.listUserPlaylists === 'function') {
          existing = (await ctx.kugou.listUserPlaylists()) || [];
        }
      } catch {
        existing = [];
      }
      const existingNames = new Set(
        (Array.isArray(existing) ? existing : [])
          .map((p) => String((p && p.name) || '').trim().toLowerCase())
          .filter(Boolean),
      );
      let candidate = clean;
      if (existingNames.has(candidate.toLowerCase())) {
        candidate = `${clean}（汽水导入）`;
      }
      let seq = 2;
      while (existingNames.has(candidate.toLowerCase()) && seq <= 20) {
        candidate = `${clean}（${seq}）`;
        seq += 1;
      }
      return candidate;
    }

    async function importSelectedPlaylist() {
      if (!selectedPlaylist || !selectedPlaylist.tracks.length) return;
      if (importing.active) {
        ctx.ui.toast('已有歌单正在导入中，请稍候');
        return;
      }
      const tracks = selectedPlaylist.tracks;
      const targetName = await resolveSafeImportName(selectedPlaylist.name || '汽水音乐歌单');
      importing = { active: true, playlistName: targetName, done: 0, total: tracks.length, matched: 0, statusText: '4 并发匹配弥音曲库…' };
      ctx.ui.refreshPanel();
      try {
        const results = new Array(tracks.length).fill(null);
        let cursor = 0;
        let finished = 0;
        let matchedCount = 0;
        const runWorker = async () => {
          while (true) {
            const idx = cursor;
            cursor += 1;
            if (idx >= tracks.length) break;
            const hit = await matchToKugouSong(tracks[idx]).catch(() => null);
            results[idx] = hit;
            finished += 1;
            if (hit) matchedCount += 1;
            importing.done = finished;
            importing.matched = matchedCount;
            if (finished % 4 === 0 || finished === tracks.length) {
              importing.statusText = `4 并发匹配 ${finished}/${tracks.length}（命中 ${matchedCount} 首）`;
              ctx.ui.refreshPanel();
            }
          }
        };
        await Promise.all(Array.from({ length: Math.min(4, tracks.length) }, () => runWorker()));
        const matchedSongs = results.filter(Boolean);
        if (!matchedSongs.length) throw new Error('未能匹配到酷狗曲库曲目，请检查弥音登录态');
        const created = await ctx.kugou.createPlaylist(targetName, false);
        const listId = created && (created.listId || created.id);
        if (!listId) throw new Error('创建云端歌单失败，请先登录弥音酷狗账号');
        for (let i = 0; i < matchedSongs.length; i += 30) {
          await ctx.kugou.addTracksToPlaylist(listId, matchedSongs.slice(i, i + 30));
        }
        await ctx.kugou.refreshPlaylists();
        ctx.ui.haptic('success');
        ctx.ui.toast(`已新建歌单「${targetName}」：写入 ${matchedSongs.length}/${tracks.length} 首`, 3500);
      } catch (e) {
        ctx.ui.toast(`导入失败：${(e && e.message) || '未知错误'}`, 3500);
      } finally {
        importing = { active: false, playlistName: '', done: 0, total: 0, matched: 0, statusText: '' };
        ctx.ui.refreshPanel();
      }
    }

    ctx.registerAudioResolver({
      id: 'melune-qishui-music',
      label: '汽水音乐扩展源',
      async searchCandidates(song) {
        if (!prefs.enableAsAudioSource || !cleanApiBase()) return [];
        const kw = `${song.title} ${String(song.artist || '').split(/[/、&,，]+/)[0] || ''}`.trim();
        const apiRes = await callCustomQishuiApi(`/search?q=${encodeURIComponent(kw)}`).catch(() => null);
        const list = (apiRes && (apiRes.tracks || apiRes.data || apiRes.list)) || [];
        return list
          .map(normalizeQishuiTrack)
          .filter(Boolean)
          .slice(0, 3)
          .map((t) => ({
            id: `external:qishui:${t.qishuiId}`,
            channel: 'external',
            channelLabel: '汽水音乐直连',
            provider: 'custom',
            sourcePlatform: 'qishui',
            externalId: t.qishuiId,
            title: t.title,
            artist: t.artist,
            album: t.album,
            duration: t.duration,
            quality: prefs.quality === 'highest' ? 'flac' : '320',
            score: 0.85,
          }));
      },
      async resolveCandidate(cand) {
        if (!cand || cand.sourcePlatform !== 'qishui' || !cand.externalId) return null;
        return resolveCustomQishuiPlayUrl(cand.externalId);
      },
      async resolveFallback(song, quality) {
        const rawId = String((song && song.id) || '');
        if (!rawId.startsWith('qishui_')) return null;
        const qId = rawId.slice(7);
        const custom = await resolveCustomQishuiPlayUrl(qId);
        if (custom && custom.url) return custom;
        // Seamless KuGou bridge for zero-config Qishui playlist playback (avoids 30s preview trap!)
        const bridged = await matchToKugouSong(song).catch(() => null);
        const bridgedStream = await resolveKugouUrlViaHost(bridged, quality);
        if (bridgedStream && bridgedStream.url) {
          return { ...bridgedStream, sourceTag: '汽水歌单 · 弥音桥接' };
        }
        return null;
      },
    });

    if (typeof ctx.registerSearchProvider === 'function') {
      ctx.registerSearchProvider({
        id: 'melune-qishui-music',
        label: '汽水音乐',
        badge: '汽水',
        async search(query, page = 1, pageSize = 25) {
          const kw = String(query || '').trim();
          if (!kw) return { songs: [], total: 0 };
          if (cleanApiBase()) {
            const apiRes = await callCustomQishuiApi(`/search?q=${encodeURIComponent(kw)}`).catch(() => null);
            const list = (apiRes && (apiRes.tracks || apiRes.data || apiRes.list)) || [];
            if (Array.isArray(list) && list.length) {
              const songs = list
                .map(normalizeQishuiTrack)
                .filter(Boolean)
                .map((t) => ({
                  id: `qishui_${t.qishuiId}`,
                  hash: '',
                  title: t.title,
                  artist: t.artist,
                  album: t.album || '',
                  coverUrl: t.coverUrl || '',
                  duration: t.duration || 0,
                  sourcePluginId: 'melune-qishui-music',
                  sourceTag: '汽水音乐',
                }));
              return { songs, total: songs.length };
            }
          }
          const kgRes = await ctx.kugou.searchSongs(kw, page, pageSize).catch(() => ({ songs: [], total: 0 }));
          const songs = ((kgRes && kgRes.songs) || []).map((s) => ({
            ...s,
            sourcePluginId: 'melune-qishui-music',
            sourceTag: '汽水 · 弥音曲库',
          }));
          return { songs, total: Number((kgRes && kgRes.total) || songs.length) || songs.length };
        },
      });
    }

    void hydrateTrendingCovers();
    if (activeCookie()) void fetchQishuiProfileAndPlaylists();

    ctx.registerPanel({
      getBadge() {
        if (importing.active) return { text: `导入 ${importing.done}/${importing.total}`, tone: 'accent' };
        if (activeCookie()) return { text: (auth && auth.nickname) || '已登录', tone: 'success' };
        if (cleanApiBase()) return { text: 'API 已连接', tone: 'success' };
        return { text: '免登录直读', tone: 'accent' };
      },

      render() {
        const hasCustomApi = Boolean(cleanApiBase());
        const loggedIn = Boolean(activeCookie());
        const sections = [
          {
            blocks: [
              {
                type: 'segmented',
                id: 'qishuiTab',
                value: activeTab,
                action: 'switchTab',
                options: [
                  { id: 'browse', label: '发现与歌单' },
                  { id: 'search', label: '搜索' },
                  { id: 'connect', label: loggedIn ? '账号/链接' : '扫码/链接' },
                  { id: 'settings', label: '设置' },
                ],
              },
            ],
          },
        ];

        if (importing.active) {
          sections.push({
            blocks: [
              {
                type: 'progress',
                label: `正在导入「${importing.playlistName}」`,
                current: importing.done,
                total: Math.max(1, importing.total),
                detail: importing.statusText,
              },
            ],
          });
        }

        if (activeTab === 'browse') {
          if (selectedPlaylist) {
            const heroCover =
              selectedPlaylist.coverUrl ||
              (selectedPlaylist.tracks[0] && selectedPlaylist.tracks[0].coverUrl) ||
              '';
            const isSavedLocal = savedPlaylists.some((p) => String(p.id) === String(selectedPlaylist.id));
            sections.push({
              blocks: [
                {
                  type: 'compact-header',
                  title: selectedPlaylist.name,
                  subtitle: selectedPlaylist.loading
                    ? '正在读取曲目列表…'
                    : `共 ${selectedPlaylist.tracks.length} 首 · 点单曲即刻无损播放`,
                  coverUrl: heroCover,
                  tone: 'teal',
                  badge: selectedPlaylist.isChart ? '汽水热榜' : '汽水歌单',
                  backAction: { label: '返回', action: 'closePlaylist' },
                  primaryAction: {
                    label: '播放全部',
                    action: 'playPlaylistAt',
                    payload: { index: 0 },
                    loading: selectedPlaylist.loading,
                  },
                  secondaryAction: {
                    label: '导入弥音',
                    action: 'importSelected',
                    disabled: selectedPlaylist.loading || !selectedPlaylist.tracks.length,
                  },
                },
                ...(!selectedPlaylist.isChart || isSavedLocal
                  ? [
                      {
                        type: 'button-row',
                        buttons: [
                          ...(!selectedPlaylist.isChart
                            ? [
                                {
                                  id: 'qsCopyPlaylistLink',
                                  label: '复制汽水歌单链接',
                                  action: 'copySelectedLink',
                                },
                              ]
                            : []),
                          ...(isSavedLocal
                            ? [
                                {
                                  id: 'qsDeleteSavedPlaylist',
                                  label: '删除此已导入汽水歌单',
                                  action: 'deleteSavedPlaylist',
                                  payload: { id: selectedPlaylist.id },
                                  variant: 'danger',
                                },
                              ]
                            : []),
                        ],
                      },
                    ]
                  : []),
                {
                  type: 'track-list',
                  emptyText: selectedPlaylist.loading ? '正在拉取歌单曲目…' : '暂无可显示曲目',
                  items: selectedPlaylist.tracks.slice(0, 150).map((t, idx) => ({
                    id: t.qishuiId,
                    rank: selectedPlaylist.isChart ? idx + 1 : undefined,
                    title: t.title,
                    artist: [t.artist, t.album].filter(Boolean).join(' · '),
                    coverUrl: t.coverUrl,
                    badge: t.duration ? `${Math.floor(t.duration / 60)}:${String(t.duration % 60).padStart(2, '0')}` : undefined,
                    badgeTone: 'muted',
                    action: 'playPlaylistAt',
                    payload: { index: idx },
                  })),
                },
              ],
            });
          } else {
            sections.push({
              blocks: [
                loggedIn
                  ? {
                      type: 'hero-banner',
                      compact: true,
                      tone: 'teal',
                      avatarUrl: auth.avatar || undefined,
                      title: (auth && auth.nickname) || '汽水音乐用户',
                      badge: auth && auth.isVip ? '汽水 VIP' : '已登录',
                      subtitle: `已同步 ${userPlaylists.length} 个个人歌单 · 无感桥接弥音无损音源`,
                      primaryAction: { label: '刷新', action: 'refreshUserPlaylists', loading: loadingUserPlaylists },
                      secondaryAction: { label: '账号', action: 'switchTab', payload: { value: 'connect' } },
                    }
                  : {
                      type: 'hero-banner',
                      compact: true,
                      tone: 'teal',
                      title: '汽水音乐已就绪',
                      badge: '免登录直解',
                      subtitle: '一键官方网页登录同步红心与自建歌单，或粘贴分享链接直听',
                      primaryAction: { label: '去登录', action: 'switchTab', payload: { value: 'connect' } },
                    },
              ],
            });

            if (userPlaylists.length) {
              sections.push({
                blocks: [
                  {
                    type: 'compact-header',
                    title: `${(auth && auth.nickname) || '我的'} 汽水歌单`,
                    subtitle: `已同步 ${userPlaylists.length} 个个人歌单 · 播放无缝桥接弥音无损音源`,
                    primaryAction: { label: '刷新', action: 'refreshUserPlaylists', loading: loadingUserPlaylists },
                  },
                  {
                    type: 'media-grid',
                    columns: 3,
                    items: userPlaylists.slice(0, 12).map((pl) => ({
                      id: pl.id,
                      title: pl.name,
                      subtitle: pl.trackCount ? `${pl.trackCount} 首` : '汽水歌单',
                      badge: '我的',
                      coverUrl: pl.coverUrl,
                      placeholderColor: '#00c9a7',
                      action: 'openQishuiPlaylistId',
                      payload: { id: pl.id, name: pl.name },
                    })),
                  },
                ],
              });
            }

            if (savedPlaylists.length) {
              sections.push({
                blocks: [
                  {
                    type: 'compact-header',
                    title: '我导入的汽水歌单',
                    subtitle: `已保存 ${savedPlaylists.length} 个汽水分享歌单（点进详情可单独删除）`,
                    primaryAction: { label: '解析新链接', action: 'switchTab', payload: { value: 'connect' } },
                    secondaryAction: { label: '清空全部', action: 'clearSavedPlaylists' },
                  },
                  {
                    type: 'media-grid',
                    columns: 3,
                    items: savedPlaylists.slice(0, 9).map((pl) => ({
                      id: pl.id,
                      title: pl.name,
                      subtitle: `${pl.trackCount} 首`,
                      badge: '汽水',
                      coverUrl: pl.coverUrl,
                      placeholderColor: '#00c9a7',
                      action: 'openSavedPlaylist',
                      payload: { id: pl.id },
                    })),
                  },
                ],
              });
            }

            if (apiRecommended.length) {
              sections.push({
                blocks: [
                  { type: 'compact-header', title: '汽水音乐每日推荐', subtitle: '来自你的自建 qishui-api 服务' },
                  {
                    type: 'media-grid',
                    columns: 3,
                    items: apiRecommended.map((p) => ({
                      id: p.id,
                      title: p.name,
                      subtitle: p.sub,
                      coverUrl: p.coverUrl,
                      placeholderColor: '#00c9a7',
                      action: 'openQishuiPlaylistId',
                      payload: { id: p.id, name: p.name },
                    })),
                  },
                ],
              });
            }

            sections.push({
              blocks: [
                {
                  type: 'compact-header',
                  title: '汽水 × 抖音热播精选',
                  subtitle: '开箱免登录直听 · 点进歌单即可一键迁入弥音',
                  secondaryAction: { label: '粘贴链接', action: 'switchTab', payload: { value: 'connect' } },
                },
                {
                  type: 'media-grid',
                  columns: 3,
                  items: trendingCards.map((c) => ({
                    id: c.id,
                    title: c.name,
                    subtitle: c.sub,
                    badge: '热榜',
                    coverUrl: c.coverUrl,
                    placeholderColor: c.color,
                    action: 'openTrending',
                    payload: { qqTopId: c.qqTopId, name: c.name },
                  })),
                },
              ],
            });
          }
        } else if (activeTab === 'search') {
          sections.push({
            blocks: [
              {
                type: 'search-bar',
                id: 'qsSearch',
                placeholder: hasCustomApi ? '通过自建 qishui-api 搜索汽水曲库…' : '搜索抖音热歌、汽水热门曲目或歌手…',
                value: searchQuery,
                action: 'search',
                clearAction: 'clearSearch',
                submitLabel: searching ? '搜索中' : '搜索',
              },
              {
                type: 'filter-chips',
                items: HOT_KEYWORDS.map((kw) => ({
                  id: `qskw-${kw}`,
                  label: kw,
                  active: searchQuery === kw,
                  action: 'search',
                  payload: { value: kw },
                })),
              },
              {
                type: 'track-list',
                title: searchResults.length ? `搜索结果（${searchResults.length}）` : undefined,
                emptyText: searching ? '正在检索曲目…' : searchQuery ? '未找到匹配曲目' : '输入歌名或点选上方抖音热词',
                items: searchResults.map((t, idx) => ({
                  id: t.qishuiId,
                  title: t.title,
                  artist: [t.artist, t.album].filter(Boolean).join(' · '),
                  coverUrl: t.coverUrl,
                  badge: t.duration ? `${Math.floor(t.duration / 60)}:${String(t.duration % 60).padStart(2, '0')}` : undefined,
                  badgeTone: 'muted',
                  action: 'playSearchAt',
                  payload: { index: idx },
                })),
              },
            ],
          });
        } else if (activeTab === 'connect') {
          // #1 Primary Zero-Login Flow: Share Link Importer (100% reliable, zero ByteDance 2046风控)
          sections.push({
            blocks: [
              {
                type: 'hero-banner',
                compact: true,
                tone: 'teal',
                title: '免登录直解汽水歌单 / 单曲',
                subtitle: '在汽水音乐 App 点「分享 → 复制链接」粘贴即可解析全量曲目并 4 并发迁入弥音，完全绕开字节 2046 风控',
                badge: '零风控 · 推荐',
              },
              {
                type: 'text-input',
                id: 'qsLinkInput',
                label: '粘贴汽水音乐歌单或单曲分享口令 / 短链',
                placeholder: '支持直接粘贴整段汽水分享口令、短链或歌单 ID…',
                value: linkInput,
                action: 'openLink',
                submitLabel: parsingLink ? '解析中…' : '立即解析',
                clearable: true,
              },
            ],
          });

          if (loggedIn) {
            sections.push({
              blocks: [
                {
                  type: 'hero-banner',
                  tone: 'teal',
                  avatarUrl: auth.avatar || undefined,
                  title: (auth && auth.nickname) || '已登录汽水音乐',
                  subtitle: auth && auth.isVip
                    ? '汽水 VIP 已连接 · 已自动同步你的个人「我喜欢」与自建歌单，播放无缝桥接弥音无损音源。'
                    : '已登录汽水账号 · 支持同步个人歌单与解析任意汽水分享链接。',
                  badge: auth && auth.isVip ? '汽水 VIP' : '已登录',
                  stats: [
                    { label: '已同步歌单', value: String(userPlaylists.length) },
                    { label: '播流通道', value: hasCustomApi ? '自建 API' : '无损桥接' },
                  ],
                  primaryAction: { label: '查看我的歌单', action: 'switchTab', payload: { value: 'browse' } },
                  secondaryAction: { label: '退出登录', action: 'logout' },
                },
              ],
            });
          } else {
            sections.push({
              blocks: [
                {
                  type: 'compact-header',
                  title: '抖音 / 汽水账号网页登录',
                  subtitle: '打开抖音官方网页完成登录并自动回传并实时核验汽水个人歌单',
                  badge: '需核验',
                },
                ...(qrState.statusText && !(qrState.imageUrl || qrState.value)
                  ? [{ type: 'notice', text: qrState.statusText, tone: qrState.status === 'error' ? 'warning' : 'info' }]
                  : []),
                ...(lastAuthDiag && !qrState.statusText
                  ? [{ type: 'notice', text: lastAuthDiag, tone: 'warning' }]
                  : []),
                {
                  type: 'button-row',
                  buttons: [
                    {
                      id: 'qsWebLogin',
                      label: webLoginBusy ? '登录窗已打开…' : '打开抖音官方网页登录',
                      action: 'startWebLogin',
                      variant: 'primary',
                    },
                  ],
                },
              ],
            });
          }

          sections.push({
            blocks: [
              {
                type: 'collapsible',
                id: 'qsCustomApiFold',
                title: hasCustomApi ? '已连接自建 qishui-api · Cookie / 实验性扫码' : '进阶：Cookie 智能粘贴 / 实验性协议扫码 / 自建 API',
                badge: hasCustomApi ? '已配置' : '进阶',
                defaultOpen: suggestCookieFallback || Boolean(qrState.imageUrl || qrState.value),
                blocks: [
                  {
                    type: 'text-input',
                    id: 'qsCookieInput',
                    label: '汽水 Cookie 或裸 sessionid（自动识别 Cookie: 前缀 / JSON 导出）',
                    placeholder: '粘贴含 sessionid / sid_tt 的汽水 Cookie，或直接粘贴 sessionid 值',
                    value: cookieDraft,
                    action: 'saveCookie',
                    submitLabel: '校验并同步',
                    clearable: true,
                  },
                  {
                    type: 'text-input',
                    id: 'qsApiBaseInput',
                    label: '自建开源 qishui-api 地址（直出汽水原流，可选）',
                    placeholder: '例如 http://192.168.1.10:3000（留空则走纯本地无损桥接）',
                    value: apiBaseDraft,
                    action: 'saveApiBase',
                    submitLabel: '保存地址',
                    clearable: true,
                  },
                  ...(qrState.imageUrl || qrState.value
                    ? [
                        {
                          type: 'qr-card',
                          id: 'qishuiQrLoginCard',
                          value: qrState.value || '',
                          imageUrl: qrState.imageUrl || undefined,
                          title: '实验性协议扫码（字节 2046 风控限制）',
                          statusText: qrState.statusText,
                          subtitle: '说明：字节通行证对非官方桌面端常触发 2046 二次滑块，如命中请使用上方免登录分享链接或 Cookie。',
                          actionLabel: '刷新二维码',
                          action: 'startQr',
                        },
                      ]
                    : [
                        {
                          type: 'button-row',
                          buttons: [
                            { id: 'qsStartQr', label: '实验性协议扫码（易命中 2046）', action: 'startQr', variant: 'secondary' },
                          ],
                        },
                      ]),
                ],
              },
            ],
          });
        } else {
          sections.push({
            blocks: [
              {
                type: 'toggle',
                id: 'qsEnableSource',
                label: '作为弥音解灰 / 换源音源通道',
                sub: hasCustomApi ? '已连接自建 qishui-api，可用于解灰检索与高品播流' : '配置自建 qishui-api 后可用于解灰换源；未配置时汽水歌单自动无感桥接播放',
                value: Boolean(prefs.enableAsAudioSource),
                action: 'toggleAudioSource',
              },
              {
                type: 'filter-chips',
                title: '首选汽水播流档位（连接自建 API 时生效）',
                items: [
                  { id: 'qs-med', label: '标准', active: prefs.quality === 'medium', action: 'setQuality', payload: { quality: 'medium' } },
                  { id: 'qs-high', label: '极高', active: prefs.quality === 'higher', action: 'setQuality', payload: { quality: 'higher' } },
                  { id: 'qs-max', label: '最高无损', active: prefs.quality === 'highest', action: 'setQuality', payload: { quality: 'highest' } },
                ],
              },
              ...(hasCustomApi
                ? [
                    {
                      type: 'button-row',
                      buttons: [{ id: 'qsClearApi', label: '断开自建 API 并恢复纯本地模式', action: 'clearCustomApi', variant: 'secondary' }],
                    },
                  ]
                : []),
            ],
          });
        }

        return { displayMode: 'page', sections };
      },

      async onAction(action, payload) {
        if (action === 'switchTab' && payload && payload.value) {
          activeTab = String(payload.value);
          if (activeTab !== 'connect') stopQrPolling();
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'startWebLogin') {
          await startQishuiWebLogin();
          return;
        }
        if (action === 'startQr') {
          await startQishuiQrLogin();
          return;
        }
        if (action === 'refreshUserPlaylists') {
          const ok = await fetchQishuiProfileAndPlaylists();
          if (!ok) ctx.ui.toast('未拉取到汽水个人歌单，请检查登录态或 Cookie');
          return;
        }
        if (action === 'logout') {
          stopQrPolling();
          auth = { cookie: '', userId: '', nickname: '', avatar: '', isVip: false };
          prefs = { ...prefs, cookie: '' };
          cookieDraft = '';
          userPlaylists = [];
          qrState = { imageUrl: '', value: '', status: 'idle', statusText: '' };
          await ctx.storage.set(STORAGE_AUTH_KEY, auth);
          await ctx.storage.set(STORAGE_PREFS_KEY, prefs);
          ctx.ui.toast('已退出汽水音乐登录');
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'openTrending' && payload && payload.qqTopId) {
          const hitCard = trendingCards.find((c) => c.qqTopId === Number(payload.qqTopId));
          selectedPlaylist = {
            id: `trend_${payload.qqTopId}`,
            name: String(payload.name || '抖音热播'),
            coverUrl: (hitCard && hitCard.coverUrl) || '',
            isChart: true,
            tracks: [],
            loading: true,
          };
          activeTab = 'browse';
          ctx.ui.refreshPanel();
          try {
            const tracks = await fetchTrendingCollectionTracks(Number(payload.qqTopId));
            selectedPlaylist = { ...selectedPlaylist, tracks, loading: false };
          } catch {
            ctx.ui.toast('加载热播精选失败，请稍后重试');
            selectedPlaylist = { ...selectedPlaylist, loading: false };
          }
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'openSavedPlaylist' && payload && payload.id) {
          const hit = savedPlaylists.find((p) => p.id === String(payload.id));
          if (hit && Array.isArray(hit.tracks) && hit.tracks.length) {
            selectedPlaylist = { id: hit.id, name: hit.name, coverUrl: hit.coverUrl, tracks: hit.tracks, loading: false };
            activeTab = 'browse';
            ctx.ui.refreshPanel();
            return;
          }
          await openQishuiShareLink(`https://music.douyin.com/qishui/share/playlist?playlist_id=${payload.id}`);
          return;
        }
        if (action === 'openQishuiPlaylistId' && payload && payload.id) {
          await openQishuiShareLink(`https://music.douyin.com/qishui/share/playlist?playlist_id=${payload.id}`);
          return;
        }
        if (action === 'closePlaylist') {
          selectedPlaylist = null;
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'deleteSavedPlaylist' && payload && payload.id) {
          const targetId = String(payload.id);
          const before = savedPlaylists.length;
          savedPlaylists = savedPlaylists.filter((p) => String(p.id) !== targetId);
          await ctx.storage.set(STORAGE_SAVED_KEY, savedPlaylists);
          if (selectedPlaylist && String(selectedPlaylist.id) === targetId) {
            selectedPlaylist = null;
          }
          if (savedPlaylists.length < before) {
            ctx.ui.haptic('success');
            ctx.ui.toast('已删除该汽水导入歌单');
          }
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'clearSavedPlaylists') {
          savedPlaylists = [];
          await ctx.storage.set(STORAGE_SAVED_KEY, []);
          selectedPlaylist = null;
          ctx.ui.haptic('success');
          ctx.ui.toast('已清空全部已保存的汽水歌单');
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'playPlaylistAt' && payload && selectedPlaylist) {
          await playQishuiTrackList(selectedPlaylist.tracks, Number(payload.index || 0));
          return;
        }
        if (action === 'importSelected') {
          await importSelectedPlaylist();
          return;
        }
        if (action === 'copySelectedLink' && selectedPlaylist && !selectedPlaylist.isChart) {
          const rawId = String(selectedPlaylist.id || '');
          const shareUrl = rawId.indexOf('track_') === 0
            ? `https://music.douyin.com/qishui/share/track?track_id=${encodeURIComponent(rawId.slice(6))}`
            : `https://music.douyin.com/qishui/share/playlist?playlist_id=${encodeURIComponent(rawId)}`;
          if (ctx.ui && typeof ctx.ui.copy === 'function') {
            await ctx.ui.copy(shareUrl);
            ctx.ui.haptic('success');
            ctx.ui.toast('已复制汽水分享链接');
          }
          return;
        }
        if (action === 'search') {
          await runSearch(payload && payload.value);
          return;
        }
        if (action === 'clearSearch') {
          searchQuery = '';
          searchResults = [];
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'playSearchAt' && payload) {
          await playQishuiTrackList(searchResults, Number(payload.index || 0));
          return;
        }
        if (action === 'openLink') {
          await openQishuiShareLink(payload && payload.value);
          return;
        }
        if (action === 'saveApiBase') {
          const val = String((payload && payload.value) || '').trim().replace(/\/+$/, '');
          if (val && !/^https?:\/\//i.test(val)) {
            ctx.ui.toast('服务地址需以 http:// 或 https:// 开头');
            return;
          }
          apiBaseDraft = val;
          prefs = { ...prefs, apiBase: val };
          await ctx.storage.set(STORAGE_PREFS_KEY, prefs);
          ctx.ui.toast(val ? '已保存自建 qishui-api 地址' : '已切换回纯本地免配置模式');
          void hydrateTrendingCovers();
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'saveCookie') {
          const val = normalizePastedCookie((payload && payload.value) || '');
          cookieDraft = val;
          lastAuthDiag = '';
          if (val) {
            prefs = { ...prefs, cookie: val };
            auth = { ...auth, cookie: val };
            await ctx.storage.set(STORAGE_PREFS_KEY, prefs);
            await ctx.storage.set(STORAGE_AUTH_KEY, auth);
            ctx.ui.toast('正在校验汽水 Cookie 并拉取歌单…');
            const ok = await fetchQishuiProfileAndPlaylists();
            if (ok) {
              suggestCookieFallback = false;
              activeTab = 'browse';
              ctx.ui.haptic('success');
              ctx.ui.toast(`已同步汽水账号：${auth.nickname || '汽水用户'}${userPlaylists.length ? `（${userPlaylists.length} 个歌单）` : ''}`);
            } else {
              // Revert invalid cookie so badge doesn't falsely claim logged-in!
              auth = { cookie: '', userId: '', nickname: '', avatar: '', isVip: false };
              prefs = { ...prefs, cookie: '' };
              await ctx.storage.set(STORAGE_AUTH_KEY, auth);
              await ctx.storage.set(STORAGE_PREFS_KEY, prefs);
              suggestCookieFallback = true;
              ctx.ui.toast(lastAuthDiag || 'Cookie 校验未通过，请确认包含有效的 sessionid', 3800);
            }
            ctx.ui.refreshPanel();
          } else {
            auth = { cookie: '', userId: '', nickname: '', avatar: '', isVip: false };
            prefs = { ...prefs, cookie: '' };
            userPlaylists = [];
            await ctx.storage.set(STORAGE_PREFS_KEY, prefs);
            await ctx.storage.set(STORAGE_AUTH_KEY, auth);
            ctx.ui.toast('已清空汽水 Cookie');
            ctx.ui.refreshPanel();
          }
          return;
        }
        if (action === 'clearCustomApi') {
          apiBaseDraft = '';
          cookieDraft = '';
          apiRecommended = [];
          prefs = { ...prefs, apiBase: '', cookie: '' };
          await ctx.storage.set(STORAGE_PREFS_KEY, prefs);
          ctx.ui.toast('已断开自建 API，恢复纯本地模式');
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'toggleAudioSource') {
          prefs = { ...prefs, enableAsAudioSource: !prefs.enableAsAudioSource };
          await ctx.storage.set(STORAGE_PREFS_KEY, prefs);
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'setQuality' && payload && payload.quality) {
          prefs = { ...prefs, quality: String(payload.quality) };
          await ctx.storage.set(STORAGE_PREFS_KEY, prefs);
          ctx.ui.refreshPanel();
        }
      },
    });
}


// ===== 内嵌来源：setupQq =====
async function setupQq(ctx) {
    const STORAGE_AUTH_KEY = 'qqm.auth.v1';
    const STORAGE_PREFS_KEY = 'qqm.prefs.v1';
    const STORAGE_SAVED_KEY = 'qqm.saved.v1';
    const STORAGE_DEVICE_KEY = 'qqm.device.v1';
    const QQ_UA =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
    const QQ_ANDROID_UA = 'QQMusic 20090008(android 14)';

    function randomHex(len) {
      const chars = '0123456789abcdef';
      let out = '';
      for (let i = 0; i < len; i += 1) out += chars[Math.floor(Math.random() * 16)];
      return out;
    }

    function randomUuid() {
      const h = randomHex(32);
      return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
    }

    let deviceProfile = await ctx.storage.get(STORAGE_DEVICE_KEY, null);
    if (!deviceProfile || !deviceProfile.guid || String(deviceProfile.guid).length < 16) {
      deviceProfile = { guid: randomHex(32), createdAt: Date.now() };
      await ctx.storage.set(STORAGE_DEVICE_KEY, deviceProfile);
    }

    const QQ_CHARTS = [
      { topId: 26, name: 'QQ 热歌榜', sub: '全站高热单曲', color: '#10b981', coverUrl: '' },
      { topId: 62, name: 'QQ 飙升榜', sub: '每日急速上升', color: '#0ea5e9', coverUrl: '' },
      { topId: 27, name: 'QQ 新歌榜', sub: '华语与全球首发', color: '#6366f1', coverUrl: '' },
      { topId: 4, name: '流行指数榜', sub: '实时热度风向', color: '#f59e0b', coverUrl: '' },
      { topId: 60, name: '抖音热歌榜', sub: '爆款热门旋律', color: '#ec4899', coverUrl: '' },
      { topId: 59, name: '香港地区榜', sub: '粤语人气新作', color: '#8b5cf6', coverUrl: '' },
    ];
    const HOT_KEYWORDS = ['周杰伦', '林俊杰', '陈奕迅', '王菲', '邓紫棋', '陶喆', '五月天', '粤语金曲'];

    let auth = await ctx.storage.get(STORAGE_AUTH_KEY, {
      uin: '',
      qqmusicKey: '',
      refreshKey: '',
      encryptUin: '',
      loginType: 0,
      rawCookie: '',
      nickname: '',
      avatar: '',
      vipLabel: '',
    });
    let savedPlaylists = await ctx.storage.get(STORAGE_SAVED_KEY, []);
    let prefs = await ctx.storage.get(STORAGE_PREFS_KEY, {
      enableAsAudioSource: true,
      level: 'flac', // 'standard' | '320' | 'flac'
    });

    let activeTab = 'browse'; // 'browse' | 'search' | 'connect' | 'settings'
    let chartCards = QQ_CHARTS.map((c) => ({ ...c }));
    let userPlaylists = [];
    let loadingUserPlaylists = false;
    let profileSyncError = '';
    let selectedPlaylist = null;
    let searchQuery = '';
    let searching = false;
    let searchResults = [];
    let linkInput = '';
    let parsingLink = false;
    let cookieInput = '';
    let phoneInput = '';
    let smsCodeInput = '';
    let smsStatusText = '';
    let smsSending = false;
    let smsSentAt = 0;
    let webLoginBusy = false;
    let qrState = { channel: 'wx', imageUrl: '', status: 'idle', statusText: '' };
    let qrPollGen = 0;
    let importing = { active: false, playlistName: '', done: 0, total: 0, matched: 0, statusText: '' };

    function stopQrPolling() {
      qrPollGen += 1;
    }

    function parseSetCookiesToMap(setCookies, existingMap) {
      const jar = existingMap instanceof Map ? new Map(existingMap) : new Map();
      const list = Array.isArray(setCookies) ? setCookies : setCookies ? [String(setCookies)] : [];
      for (const raw of list) {
        // Strictly take only the first name=value segment before ';' (NEVER split on ',' inside Expires!)
        const firstPart = String(raw || '').split(';')[0].trim();
        const eqIdx = firstPart.indexOf('=');
        if (eqIdx <= 0) continue;
        const name = firstPart.slice(0, eqIdx).trim();
        const val = firstPart.slice(eqIdx + 1).trim();
        if (!name || !val) continue;
        jar.set(name, val);
      }
      return jar;
    }

    function serializeCookieMap(jar) {
      return Array.from(jar.entries())
        .map(([k, v]) => `${k}=${v}`)
        .join('; ');
    }

    function extractCookieFromList(setCookies, name) {
      const jar = parseSetCookiesToMap(setCookies);
      if (jar.has(name)) return jar.get(name) || '';
      const lower = String(name || '').toLowerCase();
      for (const [k, v] of jar.entries()) {
        if (k.toLowerCase() === lower) return v;
      }
      return '';
    }

    function collectSetCookies(res) {
      const out = [];
      if (res && Array.isArray(res.setCookies)) out.push(...res.setCookies);
      if (res && res.headers) {
        const hdr = res.headers['set-cookie'] || res.headers['Set-Cookie'];
        if (hdr && out.length === 0) out.push(String(hdr));
      }
      return out;
    }

    function computePtqrToken(qrsig) {
      let e = 0;
      const s = String(qrsig || '');
      for (let i = 0; i < s.length; i += 1) {
        e += (e << 5) + s.charCodeAt(i);
      }
      return 2147483647 & e;
    }

    function computeGtk(pSkey) {
      let h = 5381;
      const s = String(pSkey || '');
      for (let i = 0; i < s.length; i += 1) {
        h += (h << 5) + s.charCodeAt(i);
      }
      return h & 0x7fffffff;
    }

    function inferLoginType(explicitType, musickey) {
      const n = Number(explicitType || 0);
      if (n === 1 || n === 2 || n === 6) return n;
      const key = String(musickey || '');
      if (key.startsWith('W_X')) return 1;
      if (key.startsWith('Q_H_L')) return 2;
      return n > 0 ? n : 2;
    }

    function normalizeHttpsUrl(rawUrl) {
      const clean = String(rawUrl || '').trim();
      if (!clean) return '';
      return clean.replace(/^http:\/\//i, 'https://');
    }

    function extractExactRawMusicId(rawBody) {
      const strMatch = /"str_musicid"\s*:\s*"(\d+)"/.exec(String(rawBody || ''));
      if (strMatch && strMatch[1]) return strMatch[1];
      const numMatch = /"musicid"\s*:\s*(\d{5,})/.exec(String(rawBody || ''));
      if (numMatch && numMatch[1]) return numMatch[1];
      return '';
    }

    function buildAndroidComm(extra = {}) {
      const hasAuth = Boolean(auth && auth.uin && auth.qqmusicKey);
      const uinStr = hasAuth ? String(auth.uin).trim() : '';
      const uidPart = uinStr || deviceProfile.guid;
      const comm = {
        ct: '11',
        cv: '20090008',
        v: '20090008',
        chid: '10003505',
        tmeAppID: 'qqmusic',
        traceid: `10002_${uidPart}_${Math.floor(Date.now() / 1000)}`,
        QIMEI36: '',
        OpenUDID: deviceProfile.guid,
        udid: deviceProfile.guid,
        os_ver: '14',
        phonetype: 'Pixel 8',
      };
      if (hasAuth) {
        comm.qq = uinStr;
        comm.authst = String(auth.qqmusicKey).trim();
        const lt = inferLoginType(auth.loginType, auth.qqmusicKey);
        if (lt > 0) comm.tmeLoginType = String(lt);
      }
      for (const [k, v] of Object.entries(extra || {})) {
        if (v === undefined || v === null || v === '') {
          delete comm[k];
        } else {
          comm[k] = String(v);
        }
      }
      return comm;
    }

    function buildAndroidLoginComm(extra = {}) {
      return buildAndroidComm({ qq: '', authst: '', tmeLoginType: '', ...extra });
    }

    async function musicuAndroidBatchPost(requestsMap, commExtra = {}) {
      const payload = {
        comm: buildAndroidComm(commExtra),
        ...requestsMap,
      };
      const headers = {
        'User-Agent': QQ_ANDROID_UA,
        'Content-Type': 'application/json',
      };
      if (auth && (auth.rawCookie || (auth.uin && auth.qqmusicKey))) {
        headers.Cookie =
          auth.rawCookie ||
          `uin=${auth.uin}; qqmusic_uin=${auth.uin}; qqmusic_key=${auth.qqmusicKey}; qm_keyst=${auth.qqmusicKey}; tmeLoginType=${inferLoginType(auth.loginType, auth.qqmusicKey)}`;
      }
      const res = await ctx.http.request({
        method: 'POST',
        url: 'https://u.y.qq.com/cgi-bin/musicu.fcg',
        headers,
        body: JSON.stringify(payload),
        connectTimeoutMs: 7000,
        readTimeoutMs: 12000,
      });
      try {
        return res && res.body ? JSON.parse(res.body) : null;
      } catch {
        return null;
      }
    }

    function describeQqLoginError(code, data) {
      const c = Number(code);
      const errMsg = String((data && (data.errMsg || data.msg || data.errmsg)) || '').trim();
      if (c === 1000 || c === 104401 || c === 104400) return `授权凭证无效或已过期 (${c})，请刷新二维码重新扫码`;
      if (c === 20261) return '登录参数校验未通过 (20261)，请重试或切换登录方式';
      if (c === 20271) return '短信验证码错误或已失效 (20271)，请核对后重试';
      if (c === 20272 || c === 20274) return `账号绑定状态异常 (${c})，请先在 QQ 音乐官方 App 确认账号绑定`;
      if (c === 20276) return '该手机号触发腾讯滑块安全验证 (20276)，建议使用上方微信或 QQ 扫码登录';
      if (c === 20277 || c === 20278 || c === 20450) return `账号当前受限 (${c})，暂无法通过此通道登录`;
      if (c === 20279) return '登录设备数已达上限 (20279)，请在 QQ 音乐官方 App 清理旧设备';
      if (c === 100001 || c === 104604) return `操作过于频繁 (${c})，请等待 1 分钟后再试`;
      return errMsg ? `QQ 音乐登录拒绝 (${c})：${errMsg}` : `QQ 音乐登录返回错误码 (${c})，请刷新重试或改用 Cookie`;
    }

    async function musicuAndroidLoginPost(moduleName, methodName, paramObj, commExtra = {}) {
      const payload = {
        comm: buildAndroidLoginComm(commExtra),
        req: {
          module: moduleName,
          method: methodName,
          param: paramObj || {},
        },
      };
      const res = await ctx.http.request({
        method: 'POST',
        url: 'https://u.y.qq.com/cgi-bin/musicu.fcg',
        headers: {
          'User-Agent': QQ_ANDROID_UA,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        connectTimeoutMs: 7000,
        readTimeoutMs: 12000,
      });
      const rawBody = String((res && res.body) || '');
      let parsed = null;
      try {
        parsed = rawBody ? JSON.parse(rawBody) : null;
      } catch {
        parsed = null;
      }
      const reqNode = parsed && parsed.req;
      if (!reqNode || typeof reqNode !== 'object') {
        throw new Error(`QQ 音乐登录服务返回异常（HTTP ${res ? res.status : 0}），请检查网络后重试`);
      }
      const exactMusicId = extractExactRawMusicId(rawBody);
      if (exactMusicId && reqNode.data && typeof reqNode.data === 'object') {
        reqNode.data._exactMusicId = exactMusicId;
      }
      return reqNode;
    }

    async function finalizeQqLoginData(data, loginType) {
      // CRITICAL: Read str_musicid / raw-regex exact ID FIRST!
      // WeChat musicid is an unsigned 64-bit integer (> Number.MAX_SAFE_INTEGER), so JS JSON.parse corrupts data.musicid!
      const uin = String(
        (data && (data.str_musicid || data._exactMusicId || data.musicid || data.uin)) || '',
      )
        .replace(/\D/g, '')
        .trim();
      const musickey = String((data && (data.musickey || data.qqmusic_key || data.qm_keyst)) || '').trim();
      if (!uin || !musickey) {
        throw new Error('登录已响应但未返回完整 musickey，请刷新重试或改用 Cookie 兜底');
      }
      const effectiveLoginType = inferLoginType(
        (data && (data.loginType || data.login_type)) || loginType,
        musickey,
      );
      const refreshKey = String((data && (data.refresh_key || data.refreshKey)) || '').trim();
      // Upstream Tencent LoginServer returns camelCase `encryptUin` (NOT `encrypt_uin`)!
      const encryptUin = String((data && (data.encryptUin || data.encrypt_uin || data.euin)) || '').trim();
      const initialNick = String((data && (data.nick || data.nickname)) || '').trim();
      const initialAvatar = normalizeHttpsUrl(data && (data.headpic || data.avatar));
      const cookieParts = [
        `uin=${uin}`,
        `qqmusic_uin=${uin}`,
        `qqmusic_key=${musickey}`,
        `qm_keyst=${musickey}`,
        `tmeLoginType=${effectiveLoginType}`,
      ];
      if (encryptUin) cookieParts.push(`euin=${encryptUin}`);
      auth = {
        uin,
        qqmusicKey: musickey,
        refreshKey,
        encryptUin,
        loginType: effectiveLoginType,
        rawCookie: cookieParts.join('; '),
        nickname: initialNick || (effectiveLoginType === 1 ? '微信 QQ 音乐用户' : `QQ ${uin}`),
        avatar: initialAvatar,
        vipLabel: '',
      };
      await ctx.storage.set(STORAGE_AUTH_KEY, auth);
      stopQrPolling();
      qrState = { channel: effectiveLoginType === 2 ? 'qq' : 'wx', imageUrl: '', status: 'idle', statusText: '' };
      smsStatusText = '';
      smsCodeInput = '';
      profileSyncError = '';
      activeTab = 'browse';
      ctx.ui.haptic('success');
      ctx.ui.toast('QQ 音乐登录成功，正在同步昵称、绿钻与个人歌单…');
      await loadUserQqPlaylists(auth.uin);
      if (auth.nickname && auth.nickname !== '微信 QQ 音乐用户') {
        ctx.ui.toast(`已同步账号：${auth.nickname}${userPlaylists.length ? `（${userPlaylists.length} 个歌单）` : ''}`);
      }
      ctx.ui.refreshPanel();
    }

    async function exchangeQqMusicLoginCode(code, channel) {
      const isWx = channel === 'wx';
      const reqNode = isWx
        ? await musicuAndroidLoginPost(
            'music.login.LoginServer',
            'Login',
            { code: String(code), strAppid: 'wx48db31d50e334801' },
            { tmeLoginType: 1 },
          )
        : await musicuAndroidLoginPost(
            'QQConnectLogin.LoginServer',
            'QQLogin',
            { code: String(code) },
            { tmeLoginType: 2 },
          );
      if (Number(reqNode.code || 0) !== 0) {
        throw new Error(describeQqLoginError(reqNode.code, reqNode.data));
      }
      await finalizeQqLoginData(reqNode.data || {}, isWx ? 1 : 2);
    }

    async function sendQqPhoneAuthCode(rawPhone) {
      const cleanPhone = String(rawPhone !== undefined && rawPhone !== null ? rawPhone : phoneInput).replace(/\D/g, '');
      phoneInput = cleanPhone;
      if (!/^1\d{10}$/.test(cleanPhone)) {
        smsStatusText = '请输入正确的 11 位中国大陆手机号';
        ctx.ui.toast(smsStatusText);
        ctx.ui.refreshPanel();
        return;
      }
      if (smsSending) return;
      smsSending = true;
      smsStatusText = '正在发送 QQ 音乐短信验证码…';
      ctx.ui.refreshPanel();
      try {
        const reqNode = await musicuAndroidLoginPost(
          'music.login.LoginServer',
          'SendPhoneAuthCode',
          { tmeAppid: 'qqmusic', areaCode: '86', phoneNo: cleanPhone },
          { tmeLoginMethod: 3 },
        );
        const code = Number(reqNode.code || 0);
        if (code === 0) {
          smsSentAt = Date.now();
          smsStatusText = `验证码已发送至 ${cleanPhone.slice(0, 3)}****${cleanPhone.slice(-4)}，请在下方输入后登录`;
          ctx.ui.haptic('success');
          ctx.ui.toast('短信验证码已发送');
        } else {
          smsStatusText = describeQqLoginError(code, reqNode.data);
          ctx.ui.toast(smsStatusText, 3600);
        }
      } catch (e) {
        smsStatusText = `发送失败：${(e && e.message) || '请检查网络连接'}`;
        ctx.ui.toast(smsStatusText);
      } finally {
        smsSending = false;
        ctx.ui.refreshPanel();
      }
    }

    async function loginWithQqPhoneCode(rawCode) {
      const cleanPhone = String(phoneInput || '').replace(/\D/g, '');
      const cleanCode = String(rawCode !== undefined && rawCode !== null ? rawCode : smsCodeInput).replace(/\D/g, '');
      smsCodeInput = cleanCode;
      if (!/^1\d{10}$/.test(cleanPhone)) {
        ctx.ui.toast('请先在上方填写 11 位手机号并获取验证码');
        return;
      }
      if (cleanCode.length < 4) {
        ctx.ui.toast('请输入短信收到的数字验证码');
        return;
      }
      smsStatusText = '正在验证短信验证码并同步凭证…';
      ctx.ui.refreshPanel();
      try {
        const reqNode = await musicuAndroidLoginPost(
          'music.login.LoginServer',
          'Login',
          { phoneNo: cleanPhone, code: cleanCode, loginMode: 1 },
          { tmeLoginMethod: 3, tmeLoginType: 0 },
        );
        if (Number(reqNode.code || 0) !== 0) {
          throw new Error(describeQqLoginError(reqNode.code, reqNode.data));
        }
        await finalizeQqLoginData(reqNode.data || {}, 0);
      } catch (e) {
        smsStatusText = (e && e.message) || '手机验证码登录失败，请重试';
        ctx.ui.toast(smsStatusText, 3600);
        ctx.ui.refreshPanel();
      }
    }

    async function startQqWebLogin() {
      if (!ctx.auth || typeof ctx.auth.openWebLogin !== 'function') {
        ctx.ui.toast('请先更新弥音客户端至 v2.8.3-beta.6 以上，即可使用官方网页安全登录', 3600);
        return;
      }
      if (webLoginBusy) return;
      stopQrPolling();
      webLoginBusy = true;
      qrState = { channel: 'wx', imageUrl: '', status: 'waiting', statusText: '正在打开 QQ 音乐官方网页登录窗口…' };
      ctx.ui.refreshPanel();
      try {
        const res = await ctx.auth.openWebLogin({
          url: 'https://y.qq.com/',
          title: 'QQ 音乐官方网页登录',
          cookieUrls: [
            'https://y.qq.com/',
            'https://u.y.qq.com/',
            'https://c.y.qq.com/',
            'https://qq.com/',
          ],
          requiredCookieGroups: [
            ['qqmusic_key', 'uin'],
            ['qm_keyst', 'uin'],
            ['qqmusic_key', 'qqmusic_uin'],
            ['qm_keyst', 'qqmusic_uin'],
            ['qqmusic_key', 'wxuin'],
            ['qm_keyst', 'wxuin'],
          ],
          userAgent: QQ_UA,
          clearExistingCookies: true,
        });
        if (!res || !res.ok) {
          if (res && res.cancelled) {
            qrState = { channel: 'wx', imageUrl: '', status: 'idle', statusText: '' };
          } else {
            qrState = {
              channel: 'wx',
              imageUrl: '',
              status: 'error',
              statusText: (res && res.error) || '网页登录未完成，请重试',
            };
            ctx.ui.toast(qrState.statusText, 3200);
          }
          ctx.ui.refreshPanel();
          return;
        }
        const rawCookie = String(res.cookie || '').trim();
        const ck = res.cookies || {};
        const rawUin = String(ck.qqmusic_uin || ck.wxuin || ck.uin || ck.p_uin || '').replace(/^o/i, '').replace(/\D/g, '');
        const rawKey = String(ck.qqmusic_key || ck.qm_keyst || '').trim();
        const rawEuin = String(ck.euin || ck.encryptUin || '').trim();
        if (!rawUin || !rawKey) {
          throw new Error('已关闭登录窗口但未采集到完整 qqmusic_key / uin，请重试');
        }
        const effectiveLoginType = inferLoginType(Number(ck.tmeLoginType || 0), rawKey);
        profileSyncError = '';
        auth = {
          uin: rawUin,
          qqmusicKey: rawKey,
          refreshKey: '',
          encryptUin: rawEuin,
          loginType: effectiveLoginType,
          rawCookie,
          nickname: effectiveLoginType === 1 ? '微信 QQ 音乐用户' : `QQ ${rawUin}`,
          avatar: '',
          vipLabel: '',
        };
        await ctx.storage.set(STORAGE_AUTH_KEY, auth);
        qrState = { channel: effectiveLoginType === 2 ? 'qq' : 'wx', imageUrl: '', status: 'idle', statusText: '' };
        activeTab = 'browse';
        ctx.ui.haptic('success');
        ctx.ui.toast('QQ 音乐官方网页登录成功，正在同步昵称、绿钻与个人歌单…');
        await loadUserQqPlaylists(auth.uin);
        if (auth.nickname && auth.nickname !== '微信 QQ 音乐用户') {
          ctx.ui.toast(`已同步账号：${auth.nickname}${userPlaylists.length ? `（${userPlaylists.length} 个歌单）` : ''}`);
        }
      } catch (e) {
        qrState = {
          channel: 'wx',
          imageUrl: '',
          status: 'error',
          statusText: `官方网页登录失败：${(e && e.message) || '请重试'}`,
        };
        ctx.ui.toast(qrState.statusText, 3400);
      } finally {
        webLoginBusy = false;
        ctx.ui.refreshPanel();
      }
    }

    async function startWxQrLogin() {
      stopQrPolling();
      const myGen = qrPollGen;
      qrState = { channel: 'wx', imageUrl: '', status: 'waiting', statusText: '正在向微信开放平台申请登录二维码…' };
      ctx.ui.refreshPanel();
      try {
        const pageRes = await ctx.http.request({
          method: 'GET',
          url: 'https://open.weixin.qq.com/connect/qrconnect?appid=wx48db31d50e334801&redirect_uri=https%3A%2F%2Fy.qq.com%2Fportal%2Fwx_redirect.html%3Flogin_type%3D2%26surl%3Dhttps%253A%252F%252Fy.qq.com%252F&response_type=code&scope=snsapi_login&state=STATE&href=https%3A%2F%2Fy.qq.com%2Fmediastyle%2Fmusic_v17%2Fsrc%2Fcss%2Fpopup_wechat.css#wechat_redirect',
          headers: { 'User-Agent': QQ_UA, Referer: 'https://y.qq.com/' },
          connectTimeoutMs: 7000,
          readTimeoutMs: 12000,
        });
        const uuidMatch = /\/connect\/qrcode\/([a-zA-Z0-9_-]+)/.exec(String((pageRes && pageRes.body) || ''));
        if (!uuidMatch || !uuidMatch[1]) throw new Error('未能提取微信扫码 UUID');
        const uuid = uuidMatch[1];
        const imgRes = await ctx.http.request({
          method: 'GET',
          url: `https://open.weixin.qq.com/connect/qrcode/${uuid}`,
          headers: { 'User-Agent': QQ_UA, Referer: 'https://open.weixin.qq.com/' },
          responseType: 'base64',
          connectTimeoutMs: 7000,
          readTimeoutMs: 12000,
        });
        const b64 = String((imgRes && imgRes.body) || '').trim();
        const mime = b64.startsWith('iVBOR') ? 'image/png' : 'image/jpeg';
        const imageUrl = b64.length > 80 ? `data:${mime};base64,${b64}` : `https://open.weixin.qq.com/connect/qrcode/${uuid}`;
        if (myGen !== qrPollGen) return;
        qrState = { channel: 'wx', imageUrl, status: 'waiting', statusText: '请使用微信扫一扫授权登录 QQ 音乐' };
        ctx.ui.refreshPanel();

        // Serial long-poll loop (prevents overlapping requests)
        void (async () => {
          let lastCode = '';
          for (let round = 0; round < 45; round += 1) {
            if (myGen !== qrPollGen) return;
            try {
              const lpUrl = `https://lp.open.weixin.qq.com/connect/l/qrconnect?uuid=${encodeURIComponent(uuid)}&_=${Date.now()}${lastCode ? `&last=${lastCode}` : ''}`;
              const lpRes = await ctx.http.request({
                method: 'GET',
                url: lpUrl,
                headers: { 'User-Agent': QQ_UA, Referer: 'https://open.weixin.qq.com/' },
                connectTimeoutMs: 7000,
                readTimeoutMs: 22000,
                callTimeoutMs: 25000,
              });
              if (myGen !== qrPollGen) return;
              const body = String((lpRes && lpRes.body) || '');
              const errMatch = /window\.wx_errcode\s*=\s*(\d+)/.exec(body);
              const codeMatch = /window\.wx_code\s*=\s*['"]([^'"]*)['"]/.exec(body);
              const errCode = errMatch ? Number(errMatch[1]) : 408;
              if (errCode === 405 && codeMatch && codeMatch[1]) {
                qrState = { ...qrState, status: 'scanned', statusText: '微信授权成功，正在换取 QQ 音乐登录态…' };
                ctx.ui.refreshPanel();
                try {
                  await exchangeQqMusicLoginCode(codeMatch[1], 'wx');
                } catch (exErr) {
                  if (myGen === qrPollGen) {
                    qrState = {
                      ...qrState,
                      status: 'error',
                      statusText: (exErr && exErr.message) || '换取 QQ 音乐凭证失败，请刷新重试',
                    };
                    ctx.ui.toast(qrState.statusText, 3600);
                    ctx.ui.refreshPanel();
                  }
                }
                return;
              }
              if (errCode === 404) {
                lastCode = '404';
                qrState = { ...qrState, status: 'scanned', statusText: '已扫码，请在微信上点击「确认登录」' };
                ctx.ui.refreshPanel();
                continue;
              }
              if (errCode === 402 || errCode === 403) {
                qrState = { ...qrState, status: 'expired', statusText: errCode === 403 ? '已取消授权，请重新生成二维码' : '二维码已过期，请点击刷新' };
                ctx.ui.refreshPanel();
                return;
              }
            } catch {
              await new Promise((r) => setTimeout(r, 1500));
            }
          }
          if (myGen === qrPollGen) {
            qrState = { ...qrState, status: 'expired', statusText: '扫码超时，请点击刷新二维码' };
            ctx.ui.refreshPanel();
          }
        })();
      } catch (e) {
        if (myGen !== qrPollGen) return;
        qrState = { channel: 'wx', imageUrl: '', status: 'error', statusText: `微信二维码生成失败：${(e && e.message) || '请稍后重试'}` };
        ctx.ui.refreshPanel();
      }
    }

    async function authorizeQqQrFromCallback(redirectUrl) {
      const sigxMatch = /[?&]ptsigx=([^&]+)/.exec(redirectUrl);
      const uinMatch = /[?&]uin=([^&]+)/.exec(redirectUrl);
      const checkSigUrl =
        sigxMatch && uinMatch
          ? `https://ssl.ptlogin2.graph.qq.com/check_sig?uin=${encodeURIComponent(uinMatch[1])}` +
            `&pttype=1&service=ptqrlogin&nodirect=0&ptsigx=${encodeURIComponent(sigxMatch[1])}` +
            `&s_url=${encodeURIComponent('https://graph.qq.com/oauth2.0/login_jump')}` +
            `&ptlang=2052&ptredirect=100&aid=716027609&daid=383&j_later=0&low_login_hour=0&regmaster=0` +
            `&pt_login_type=3&pt_aid=0&pt_aaid=16&pt_light=0&pt_3rd_aid=100497308`
          : redirectUrl;

      const jRes = await ctx.http.request({
        method: 'GET',
        url: checkSigUrl,
        headers: { 'User-Agent': QQ_UA, Referer: 'https://xui.ptlogin2.qq.com/' },
        followRedirects: false,
        connectTimeoutMs: 7000,
        readTimeoutMs: 12000,
      });
      const cookieJar = parseSetCookiesToMap(collectSetCookies(jRes));
      const pSkey = cookieJar.get('p_skey') || '';
      if (!pSkey) {
        throw new Error('QQ 互联 check_sig 未返回 p_skey，建议刷新二维码或切换微信扫码');
      }
      const gtk = computeGtk(pSkey);
      const authParams = new URLSearchParams();
      authParams.set('response_type', 'code');
      authParams.set('client_id', '100497308');
      authParams.set('redirect_uri', 'https://y.qq.com/portal/wx_redirect.html?login_type=1&surl=https://y.qq.com/');
      authParams.set('scope', 'get_user_info,get_app_friends');
      authParams.set('state', 'state');
      authParams.set('switch', '');
      authParams.set('from_ptlogin', '1');
      authParams.set('src', '1');
      authParams.set('update_auth', '1');
      authParams.set('openapi', '1010_1030');
      authParams.set('g_tk', String(gtk));
      authParams.set('auth_time', String(Math.floor(Date.now() / 1000) * 1000));
      authParams.set('ui', randomUuid());
      const oauthRes = await ctx.http.request({
        method: 'POST',
        url: 'https://graph.qq.com/oauth2.0/authorize',
        headers: {
          'User-Agent': QQ_UA,
          Referer: 'https://graph.qq.com/oauth2.0/show',
          'Content-Type': 'application/x-www-form-urlencoded',
          Cookie: serializeCookieMap(cookieJar),
        },
        body: authParams.toString(),
        followRedirects: false,
        connectTimeoutMs: 7000,
        readTimeoutMs: 12000,
      });
      const loc = String(
        (oauthRes && oauthRes.headers && (oauthRes.headers.location || oauthRes.headers.Location)) ||
          (oauthRes && oauthRes.url) ||
          '',
      );
      const codeM = /[?&]code=([^&#\s]+)/.exec(loc);
      if (!codeM || !codeM[1]) {
        throw new Error('QQ 互联授权回调未返回 code，请重新扫码或改用微信 / 手机号登录');
      }
      await exchangeQqMusicLoginCode(codeM[1], 'qq');
    }

    async function startQqQrLogin() {
      stopQrPolling();
      const myGen = qrPollGen;
      qrState = { channel: 'qq', imageUrl: '', status: 'waiting', statusText: '正在向 QQ 互联申请登录二维码…' };
      ctx.ui.refreshPanel();
      try {
        const showRes = await ctx.http.request({
          method: 'GET',
          url: `https://ssl.ptlogin2.qq.com/ptqrshow?appid=716027609&e=2&l=M&s=3&d=72&v=4&t=${Math.random()}&daid=383&pt_3rd_aid=100497308`,
          headers: { 'User-Agent': QQ_UA, Referer: 'https://xui.ptlogin2.qq.com/' },
          responseType: 'base64',
          connectTimeoutMs: 7000,
          readTimeoutMs: 12000,
        });
        const qrsig = extractCookieFromList(collectSetCookies(showRes), 'qrsig');
        const b64 = String((showRes && showRes.body) || '').trim();
        if (!qrsig || b64.length < 80) throw new Error('未能获取 QQ 登录二维码或 qrsig');
        const ptqrtoken = computePtqrToken(qrsig);
        if (myGen !== qrPollGen) return;
        qrState = {
          channel: 'qq',
          imageUrl: `data:image/png;base64,${b64}`,
          status: 'waiting',
          statusText: '请使用手机 QQ 扫一扫授权登录 QQ 音乐',
        };
        ctx.ui.refreshPanel();

        void (async () => {
          for (let round = 0; round < 70; round += 1) {
            await new Promise((r) => setTimeout(r, 2200));
            if (myGen !== qrPollGen) return;
            try {
              const pollUrl = `https://ssl.ptlogin2.qq.com/ptqrlogin?u1=https%3A%2F%2Fgraph.qq.com%2Foauth2.0%2Flogin_jump&ptqrtoken=${ptqrtoken}&ptredirect=0&h=1&t=1&g=1&from_ui=1&ptlang=2052&action=0-0-${Date.now()}&js_ver=20102616&js_type=1&login_sig=&pt_uistyle=40&aid=716027609&daid=383&pt_3rd_aid=100497308&has_onekey=1`;
              const pRes = await ctx.http.request({
                method: 'GET',
                url: pollUrl,
                headers: { 'User-Agent': QQ_UA, Referer: 'https://xui.ptlogin2.qq.com/', Cookie: `qrsig=${qrsig}` },
                connectTimeoutMs: 6000,
                readTimeoutMs: 10000,
              });
              if (myGen !== qrPollGen) return;
              const txt = String((pRes && pRes.body) || '');
              const cb = /ptuiCB\('([^']*)','([^']*)','([^']*)','([^']*)','([^']*)'/.exec(txt);
              if (!cb) continue;
              const code = cb[1];
              const redirectUrl = cb[3];
              if (code === '67') {
                qrState = { ...qrState, status: 'scanned', statusText: '已扫码，请在手机 QQ 上点击「确认授权」' };
                ctx.ui.refreshPanel();
                continue;
              }
              if (code === '65' || code === '68') {
                qrState = {
                  ...qrState,
                  status: 'expired',
                  statusText: code === '68' ? '已拒绝 QQ 授权，请重新生成二维码' : 'QQ 二维码已过期，请点击刷新',
                };
                ctx.ui.refreshPanel();
                return;
              }
              if (code === '0' && redirectUrl) {
                qrState = { ...qrState, status: 'scanned', statusText: 'QQ 授权通过，正在换取 QQ 音乐凭证…' };
                ctx.ui.refreshPanel();
                try {
                  await authorizeQqQrFromCallback(redirectUrl);
                } catch (exErr) {
                  if (myGen === qrPollGen) {
                    qrState = {
                      ...qrState,
                      status: 'error',
                      statusText: (exErr && exErr.message) || 'QQ 登录换票失败，请刷新重试',
                    };
                    ctx.ui.toast(qrState.statusText, 3600);
                    ctx.ui.refreshPanel();
                  }
                }
                return;
              }
            } catch {
              // retry transient poll error
            }
          }
          if (myGen === qrPollGen) {
            qrState = { ...qrState, status: 'expired', statusText: '扫码超时，请点击刷新二维码' };
            ctx.ui.refreshPanel();
          }
        })();
      } catch (e) {
        if (myGen !== qrPollGen) return;
        qrState = { channel: 'qq', imageUrl: '', status: 'error', statusText: `QQ 二维码生成失败：${(e && e.message) || '请稍后重试'}` };
        ctx.ui.refreshPanel();
      }
    }

    async function resolveKugouUrlViaHost(bridgedSong, quality) {
      if (!bridgedSong || !bridgedSong.hash || !ctx.kugou || typeof ctx.kugou.getSongUrl !== 'function') return null;
      const res = await ctx.kugou.getSongUrl(bridgedSong.hash, quality || '320', {
        albumId: bridgedSong.albumId,
        albumAudioId: bridgedSong.mixSongId,
      }).catch(() => null);
      const body = res && res.body;
      const urls = [];
      if (body && Array.isArray(body.url)) urls.push(...body.url);
      else if (body && typeof body.url === 'string') urls.push(body.url);
      if (body && body.data && Array.isArray(body.data.url)) urls.push(...body.data.url);
      else if (body && body.data && typeof body.data.url === 'string') urls.push(body.data.url);
      const first = urls.find((u) => typeof u === 'string' && /^https?:\/\//i.test(u));
      if (!first) return null;
      return {
        url: first,
        quality: /\.flac(?:\?|$)/i.test(first) ? 'flac' : quality || '320',
      };
    }

    function buildQqHeaders(extra = {}) {
      const headers = {
        'User-Agent': QQ_UA,
        Referer: 'https://y.qq.com/',
        Origin: 'https://y.qq.com',
        ...extra,
      };
      if (auth && (auth.rawCookie || (auth.uin && auth.qqmusicKey))) {
        headers.Cookie =
          auth.rawCookie || `uin=${auth.uin}; qqmusic_key=${auth.qqmusicKey}; qm_keyst=${auth.qqmusicKey}`;
      }
      return headers;
    }

    async function musicuPost(bodyObj) {
      const comm = {
        ct: 19,
        cv: 1859,
        uin: auth && auth.uin ? String(auth.uin) : '0',
        ...(auth && auth.qqmusicKey ? { authst: auth.qqmusicKey } : {}),
      };
      const res = await ctx.http.request({
        method: 'POST',
        url: 'https://u.y.qq.com/cgi-bin/musicu.fcg',
        headers: buildQqHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ comm, ...bodyObj }),
        connectTimeoutMs: 7000,
        readTimeoutMs: 12000,
      });
      try {
        return res && res.body ? JSON.parse(res.body) : null;
      } catch {
        return null;
      }
    }

    function albumMidToCover(albumMid) {
      const m = String(albumMid || '').trim();
      return m ? `https://y.gtimg.cn/music/photo_new/T002R300x300M000${m}.jpg` : '';
    }

    function normalizeQqSong(raw) {
      if (!raw) return null;
      const mid = String(raw.mid || raw.songmid || '').trim();
      const title = String(raw.title || raw.name || raw.songname || '').trim();
      if (!mid || !title) return null;
      const singers = Array.isArray(raw.singer)
        ? raw.singer.map((s) => String((s && (s.name || s.title)) || '').trim()).filter(Boolean)
        : [];
      const albumMid = String((raw.album && (raw.album.mid || raw.album.pmid)) || raw.albummid || '').trim();
      const albumName = String((raw.album && (raw.album.name || raw.album.title)) || raw.albumname || '').trim();
      const mediaMid = String((raw.file && raw.file.media_mid) || raw.strMediaMid || mid).trim();
      return {
        qqMid: mid,
        mediaMid,
        title,
        artist: singers.join(' / ') || '未知歌手',
        album: albumName,
        coverUrl: albumMidToCover(albumMid),
        duration: Math.max(0, Math.round(Number(raw.interval || 0))),
      };
    }

    async function hydrateChartCovers() {
      try {
        const reqBody = {};
        for (const c of chartCards) {
          reqBody[`top_${c.topId}`] = {
            module: 'musicToplist.ToplistInfoServer',
            method: 'GetDetail',
            param: { topId: c.topId, offset: 0, num: 1, period: '' },
          };
        }
        const json = await musicuPost(reqBody);
        if (!json) return;
        chartCards = chartCards.map((c) => {
          const info = json[`top_${c.topId}`] && json[`top_${c.topId}`].data && json[`top_${c.topId}`].data.data;
          const cover = info && (info.frontPicUrl || info.mbFrontLogoUrl || info.headPicUrl);
          return cover
            ? {
                ...c,
                coverUrl: String(cover).replace(/^http:\/\//i, 'https://'),
                sub: String((info && info.updateTime) || c.sub),
              }
            : c;
        });
        ctx.ui.refreshPanel();
      } catch {
        // non-fatal
      }
    }

    async function openQqTopChart(topId, fallbackName) {
      const card = chartCards.find((c) => c.topId === Number(topId));
      selectedPlaylist = {
        id: `top_${topId}`,
        name: fallbackName || (card && card.name) || 'QQ 音乐榜单',
        coverUrl: (card && card.coverUrl) || '',
        isChart: true,
        tracks: [],
        loading: true,
      };
      activeTab = 'browse';
      ctx.ui.refreshPanel();
      try {
        const json = await musicuPost({
          detail: {
            module: 'musicToplist.ToplistInfoServer',
            method: 'GetDetail',
            param: { topId: Number(topId), offset: 0, num: 80, period: '' },
          },
        });
        const data = json && json.detail && json.detail.data;
        const list = (data && Array.isArray(data.songInfoList) && data.songInfoList) || [];
        const tracks = list.map(normalizeQqSong).filter(Boolean);
        if (selectedPlaylist && selectedPlaylist.id === `top_${topId}`) {
          selectedPlaylist = {
            ...selectedPlaylist,
            name: (data && data.data && data.data.title) || selectedPlaylist.name,
            tracks,
            loading: false,
          };
        }
      } catch {
        ctx.ui.toast('加载 QQ 音乐榜单失败，请稍后重试');
        if (selectedPlaylist && selectedPlaylist.id === `top_${topId}`) {
          selectedPlaylist = { ...selectedPlaylist, loading: false };
        }
      } finally {
        ctx.ui.refreshPanel();
      }
    }

    async function fetchQqPlaylistById(disstid, options = {}) {
      const numTid = Number(String(disstid || '').replace(/\D/g, '') || 0);
      const numDirId = Number(options.dirId || 0);
      const fallbackName = String(options.fallbackName || 'QQ 音乐歌单');
      const fallbackCover = normalizeHttpsUrl(options.fallbackCover || '');

      // Primary: Official Android CGI music.srfDissInfo.DissInfo/CgiGetDiss
      // Supports private playlists, WeChat logins, AND "我喜欢" (dirid=201)!
      try {
        const baseParam = {
          disstid: numDirId === 201 && !numTid ? 0 : numTid,
          dirid: numDirId,
          tag: 1,
          song_begin: 0,
          song_num: 150,
          userinfo: 1,
          orderlist: 1,
          onlysong: 0,
          ...(auth && auth.encryptUin ? { enc_host_uin: auth.encryptUin } : {}),
        };
        const firstJson = await musicuAndroidBatchPost({
          diss: {
            module: 'music.srfDissInfo.DissInfo',
            method: 'CgiGetDiss',
            param: baseParam,
          },
        });
        const dissNode = firstJson && firstJson.diss;
        const dissData = dissNode && Number(dissNode.code || 0) === 0 ? dissNode.data : null;
        if (dissData && (Array.isArray(dissData.songlist) || dissData.dirinfo)) {
          const dirinfo = dissData.dirinfo || {};
          const rawSongs = Array.isArray(dissData.songlist) ? [...dissData.songlist] : [];
          const totalSongNum = Number(dissData.total_song_num || (dirinfo && dirinfo.songnum) || rawSongs.length || 0);
          let fetchedCursor = rawSongs.length;
          const MAX_PLAYLIST_TRACKS = 3000;
          let guardPages = 0;
          while (
            totalSongNum > rawSongs.length &&
            rawSongs.length < MAX_PLAYLIST_TRACKS &&
            fetchedCursor > 0 &&
            guardPages < 25
          ) {
            guardPages += 1;
            const pageJson = await musicuAndroidBatchPost({
              diss: {
                module: 'music.srfDissInfo.DissInfo',
                method: 'CgiGetDiss',
                param: { ...baseParam, song_begin: rawSongs.length, song_num: 150, userinfo: 0, tag: 0 },
              },
            }).catch(() => null);
            const more = pageJson && pageJson.diss && pageJson.diss.data && pageJson.diss.data.songlist;
            if (!Array.isArray(more) || !more.length) break;
            rawSongs.push(...more);
            fetchedCursor = more.length;
            if (more.length < 150) break;
          }
          const tracks = rawSongs.map(normalizeQqSong).filter(Boolean);
          const resolvedId = String(dirinfo.id || dirinfo.tid || disstid || (numDirId ? `dir_${numDirId}` : ''));
          return {
            id: resolvedId,
            tid: Number(dirinfo.id || dirinfo.tid || numTid || 0),
            dirId: Number(dirinfo.dirid || dirinfo.dirId || numDirId || 0),
            name: String(dirinfo.title || dirinfo.dissname || dirinfo.dirName || fallbackName),
            coverUrl: normalizeHttpsUrl(dirinfo.picurl || dirinfo.picUrl || dirinfo.logo || fallbackCover),
            tracks,
          };
        }
      } catch {
        // fall through to legacy public web endpoint
      }

      if (!numTid) {
        throw new Error('无法读取该 QQ 音乐歌单，请确认已登录有效账号');
      }
      const url = `https://c.y.qq.com/qzone/fcg-bin/fcg_ucc_getcdinfo_byids_cp.fcg?type=1&json=1&utf8=1&onlysong=0&disstid=${encodeURIComponent(numTid)}&format=json&inCharset=utf8&outCharset=utf-8`;
      const res = await ctx.http.request({
        method: 'GET',
        url,
        headers: buildQqHeaders(),
        connectTimeoutMs: 7000,
        readTimeoutMs: 12000,
      });
      const json = res && res.body ? JSON.parse(res.body) : null;
      const cd = json && Array.isArray(json.cdlist) ? json.cdlist[0] : null;
      if (!cd) throw new Error('无法读取该 QQ 音乐歌单，请确认链接正确且歌单公开');
      const tracks = (Array.isArray(cd.songlist) ? cd.songlist : []).map(normalizeQqSong).filter(Boolean);
      return {
        id: String(cd.disstid || numTid),
        tid: numTid,
        dirId: numDirId,
        name: String(cd.dissname || fallbackName),
        coverUrl: normalizeHttpsUrl(cd.logo || fallbackCover),
        tracks,
      };
    }

    async function openQqPlaylist(disstid, fallbackName, extra = {}) {
      const keyId = String(disstid || (extra.dirId ? `dir_${extra.dirId}` : ''));
      selectedPlaylist = {
        id: keyId,
        tid: Number(extra.tid || String(disstid || '').replace(/\D/g, '') || 0),
        dirId: Number(extra.dirId || 0),
        name: fallbackName || 'QQ 音乐歌单',
        coverUrl: normalizeHttpsUrl(extra.coverUrl || ''),
        tracks: [],
        loading: true,
      };
      activeTab = 'browse';
      ctx.ui.refreshPanel();
      try {
        const res = await fetchQqPlaylistById(extra.tid || disstid, {
          dirId: extra.dirId,
          fallbackName,
          fallbackCover: extra.coverUrl,
        });
        if (selectedPlaylist && selectedPlaylist.id === keyId) {
          selectedPlaylist = { ...res, id: keyId, loading: false };
        }
        // Save non-personal public playlists to recent pinned list for instant re-open
        if (res.tid > 0 && !extra.dirId) {
          const nextSaved = [
            { id: String(res.tid), tid: res.tid, dirId: 0, name: res.name, coverUrl: res.coverUrl, trackCount: res.tracks.length },
            ...savedPlaylists.filter((p) => String(p.id) !== String(res.tid)),
          ].slice(0, 12);
          savedPlaylists = nextSaved;
          await ctx.storage.set(STORAGE_SAVED_KEY, nextSaved);
        }
      } catch (e) {
        ctx.ui.toast(`加载歌单失败：${(e && e.message) || '请检查网络'}`);
        if (selectedPlaylist && selectedPlaylist.id === keyId) {
          selectedPlaylist = { ...selectedPlaylist, loading: false };
        }
      } finally {
        ctx.ui.refreshPanel();
      }
    }

    function formatQqVipLabel(vipData) {
      if (!vipData || typeof vipData !== 'object') return '';
      const id = vipData.identity && typeof vipData.identity === 'object' ? vipData.identity : {};
      const level = Number(id.level || 0);
      const lvlSuffix = level > 0 ? ` Lv.${level}` : '';
      if (Number(vipData.svip || 0) > 0) return `超级会员${lvlSuffix}`;
      if (Number(id.HugeVip || id.huge_vip || 0) > 0) return `豪华绿钻${lvlSuffix}`;
      if (Number(id.vip || 0) > 0) return `绿钻 VIP${lvlSuffix}`;
      return '';
    }

    function mapCreatedPlaylistItem(raw) {
      if (!raw || typeof raw !== 'object') return null;
      if (raw.invalid === true) return null;
      const dirId = Number(raw.dirId !== undefined && raw.dirId !== null ? raw.dirId : raw.dirid !== undefined && raw.dirid !== null ? raw.dirid : 0);
      const tid = Number(raw.tid !== undefined && raw.tid !== null ? raw.tid : raw.id !== undefined && raw.id !== null ? raw.id : raw.dissid !== undefined && raw.dissid !== null ? raw.dissid : 0);
      const dirShow = raw.dirShow === undefined ? 1 : Number(raw.dirShow);
      if (dirShow === 0 && dirId !== 201) return null;
      if (!tid && dirId !== 201) return null;
      const name = String(raw.dirName || raw.title || raw.dissname || raw.name || (dirId === 201 ? '我喜欢' : '自建歌单')).trim();
      const coverUrl = normalizeHttpsUrl(raw.bigpicUrl || raw.picUrl || raw.picurl || raw.albumPicUrl || raw.logo || '');
      const rawCount = raw.songNum !== undefined && raw.songNum !== null ? raw.songNum : raw.songnum !== undefined && raw.songnum !== null ? raw.songnum : raw.song_cnt;
      const trackCount = Math.max(0, Number(rawCount || 0) || 0);
      return {
        id: tid ? String(tid) : `dir_${dirId}`,
        tid,
        dirId,
        name,
        coverUrl,
        trackCount,
        badge: dirId === 201 ? '红心' : '自建',
      };
    }

    function mapFavPlaylistItem(raw) {
      if (!raw || typeof raw !== 'object') return null;
      const tid = Number(raw.tid !== undefined && raw.tid !== null ? raw.tid : raw.id !== undefined && raw.id !== null ? raw.id : raw.dissid !== undefined && raw.dissid !== null ? raw.dissid : 0);
      if (!tid) return null;
      const name = String(raw.title || raw.dirName || raw.dissname || raw.name || '收藏歌单').trim();
      const coverUrl = normalizeHttpsUrl(raw.picUrl || raw.picurl || raw.albumPicUrl || raw.logo || '');
      const rawFavCount = raw.songNum !== undefined && raw.songNum !== null ? raw.songNum : raw.songnum !== undefined && raw.songnum !== null ? raw.songnum : raw.song_cnt;
      const trackCount = Math.max(0, Number(rawFavCount || 0) || 0);
      return {
        id: String(tid),
        tid,
        dirId: 0,
        name,
        coverUrl,
        trackCount,
        badge: '收藏',
      };
    }

    async function loadUserQqPlaylists(targetUinOverride) {
      const targetUin = String(targetUinOverride || (auth && auth.uin) || '').replace(/\D/g, '');
      if (!targetUin) return false;
      loadingUserPlaylists = true;
      profileSyncError = '';
      ctx.ui.refreshPanel();
      try {
        const batchReq = {
          req_created: {
            module: 'music.musicasset.PlaylistBaseRead',
            method: 'GetPlaylistByUin',
            param: { uin: targetUin },
          },
        };
        if (auth && auth.qqmusicKey) {
          batchReq.req_vip = {
            module: 'VipLogin.VipLoginInter',
            method: 'vip_login_base',
            param: {},
          };
        }
        let knownEuin = String((auth && auth.encryptUin) || '').trim();
        if (knownEuin) {
          batchReq.req_home = {
            module: 'music.UnifiedHomepage.UnifiedHomepageSrv',
            method: 'GetHomepageHeader',
            param: { uin: knownEuin, IsQueryTabDetail: 1 },
          };
          batchReq.req_fav = {
            module: 'music.musicasset.PlaylistFavRead',
            method: 'CgiGetPlaylistFavInfo',
            param: { uin: knownEuin, offset: 0, size: 50 },
          };
        }

        const json = await musicuAndroidBatchPost(batchReq);
        const createdNode = json && json.req_created;
        const createdRaw =
          createdNode && Number(createdNode.code || 0) === 0 && createdNode.data && Array.isArray(createdNode.data.v_playlist)
            ? createdNode.data.v_playlist
            : [];
        const createdMapped = createdRaw.map(mapCreatedPlaylistItem).filter(Boolean);
        // Pin "我喜欢" (dirId === 201) to the very front
        createdMapped.sort((a, b) => (a.dirId === 201 ? -1 : b.dirId === 201 ? 1 : 0));

        let nextNick = String((auth && auth.nickname) || '').trim();
        let nextAvatar = normalizeHttpsUrl((auth && auth.avatar) || '');
        let nextVipLabel = String((auth && auth.vipLabel) || '').trim();

        const vipNode = json && json.req_vip;
        if (vipNode && Number(vipNode.code || 0) === 0 && vipNode.data) {
          nextVipLabel = formatQqVipLabel(vipNode.data);
        }

        // Check nick/avatar on any created playlist item first
        for (const item of createdRaw) {
          if (item && item.nick && (!nextNick || /^QQ\s+\d+$|^微信\s*QQ/.test(nextNick))) {
            nextNick = String(item.nick).trim();
          }
          if (item && item.avatar && !nextAvatar) {
            nextAvatar = normalizeHttpsUrl(item.avatar);
          }
        }

        let favRaw =
          json && json.req_fav && Number(json.req_fav.code || 0) === 0 && json.req_fav.data && Array.isArray(json.req_fav.data.v_list)
            ? json.req_fav.data.v_list
            : [];
        let homeBase =
          json && json.req_home && Number(json.req_home.code || 0) === 0 && json.req_home.data && json.req_home.data.Info
            ? json.req_home.data.Info.BaseInfo
            : null;

        // If encryptUin was missing (e.g. legacy v1.2.0 or Cookie login), recover it from CgiGetDiss creator!
        if (!knownEuin && (createdMapped.length > 0 || auth.qqmusicKey)) {
          const probe = createdMapped[0] || { tid: 0, dirId: 201 };
          const dissProbe = await musicuAndroidBatchPost({
            diss: {
              module: 'music.srfDissInfo.DissInfo',
              method: 'CgiGetDiss',
              param: {
                disstid: probe.dirId === 201 && !probe.tid ? 0 : probe.tid,
                dirid: probe.dirId,
                tag: 1,
                song_begin: 0,
                song_num: 1,
                userinfo: 1,
                orderlist: 0,
              },
            },
          }).catch(() => null);
          const creator = dissProbe && dissProbe.diss && dissProbe.diss.data && dissProbe.diss.data.dirinfo && dissProbe.diss.data.dirinfo.creator;
          if (creator) {
            if (creator.encrypt_uin) knownEuin = String(creator.encrypt_uin).trim();
            if (creator.nick) nextNick = String(creator.nick).trim();
            if (creator.headurl) nextAvatar = normalizeHttpsUrl(creator.headurl);
          }
          if (knownEuin) {
            const followUp = await musicuAndroidBatchPost({
              req_home: {
                module: 'music.UnifiedHomepage.UnifiedHomepageSrv',
                method: 'GetHomepageHeader',
                param: { uin: knownEuin, IsQueryTabDetail: 1 },
              },
              req_fav: {
                module: 'music.musicasset.PlaylistFavRead',
                method: 'CgiGetPlaylistFavInfo',
                param: { uin: knownEuin, offset: 0, size: 50 },
              },
            }).catch(() => null);
            if (followUp && followUp.req_home && Number(followUp.req_home.code || 0) === 0 && followUp.req_home.data && followUp.req_home.data.Info) {
              homeBase = followUp.req_home.data.Info.BaseInfo;
            }
            if (followUp && followUp.req_fav && Number(followUp.req_fav.code || 0) === 0 && followUp.req_fav.data && Array.isArray(followUp.req_fav.data.v_list)) {
              favRaw = followUp.req_fav.data.v_list;
            }
          }
        }

        if (homeBase) {
          if (homeBase.Name) nextNick = String(homeBase.Name).trim();
          const bestAv = normalizeHttpsUrl(homeBase.BigAvatar || homeBase.Avatar || '');
          if (bestAv) nextAvatar = bestAv;
          if (homeBase.EncryptedUin && !knownEuin) knownEuin = String(homeBase.EncryptedUin).trim();
        }

        const seenIds = new Set(createdMapped.map((p) => p.id));
        const favMapped = favRaw.map(mapFavPlaylistItem).filter((p) => p && !seenIds.has(p.id));
        const merged = [...createdMapped, ...favMapped];
        userPlaylists = merged;

        if (auth && auth.uin) {
          const updatedCookie =
            knownEuin && auth.rawCookie && !/(?:^|[;\s])euin=/i.test(auth.rawCookie)
              ? `${auth.rawCookie}; euin=${knownEuin}`
              : auth.rawCookie;
          auth = {
            ...auth,
            encryptUin: knownEuin || auth.encryptUin || '',
            nickname: nextNick || auth.nickname || `QQ ${targetUin}`,
            avatar: nextAvatar || auth.avatar || '',
            vipLabel: nextVipLabel,
            rawCookie: updatedCookie,
          };
          await ctx.storage.set(STORAGE_AUTH_KEY, auth);
        }

        if (merged.length === 0) {
          const isLikelyLegacyCorruptedWxId =
            targetUin.length >= 16 && !knownEuin && (!createdNode || Number(createdNode.code || 0) !== 0 || createdRaw.length === 0);
          if (isLikelyLegacyCorruptedWxId) {
            profileSyncError =
              '检测到旧版微信登录存在 64 位账号精度丢失，请点击下方「退出并重新扫码」一次即可立即恢复真实昵称、头像与全部个人歌单。';
          } else if (createdNode && Number(createdNode.code || 0) !== 0) {
            profileSyncError = `QQ 音乐歌单服务返回错误码 (${createdNode.code})，登录凭证可能已过期，建议重新扫码登录。`;
          }
        }

        return merged.length > 0 || Boolean(homeBase && homeBase.Name);
      } catch (e) {
        profileSyncError = `同步 QQ 音乐资料与歌单失败：${(e && e.message) || '请检查网络连接后点击刷新'}`;
        return false;
      } finally {
        loadingUserPlaylists = false;
        ctx.ui.refreshPanel();
      }
    }

    async function resolveQqTrackUrl(qqMid, mediaMid, quality) {
      const mMid = mediaMid || qqMid;
      const tiers = [];
      if (auth && auth.qqmusicKey && (quality === 'high' || quality === 'flac' || prefs.level === 'flac')) {
        tiers.push({ filename: `F000${mMid}.flac`, q: 'flac' });
      }
      if (auth && auth.qqmusicKey && (quality === '320' || prefs.level === '320' || prefs.level === 'flac')) {
        tiers.push({ filename: `M800${mMid}.mp3`, q: '320' });
      }
      tiers.push({ filename: `M500${mMid}.mp3`, q: '128' });

      for (const tier of tiers) {
        try {
          const vkeyReq = {
            req_0: {
              module: 'vkey.GetVkeyServer',
              method: 'CgiGetVkey',
              param: {
                guid: deviceProfile.guid || '7823415620',
                songmid: [qqMid],
                songtype: [0],
                filename: [tier.filename],
                uin: auth && auth.uin ? String(auth.uin) : '0',
                loginflag: 1,
                platform: '20',
              },
            },
          };
          const json =
            auth && auth.qqmusicKey
              ? await musicuAndroidBatchPost(vkeyReq)
              : await musicuPost(vkeyReq);
          const data = json && json.req_0 && json.req_0.data;
          const info = data && Array.isArray(data.midurlinfo) ? data.midurlinfo[0] : null;
          const purl = String((info && info.purl) || '').trim();
          const sip = (data && Array.isArray(data.sip) && data.sip.find((s) => /^https?:\/\//i.test(s))) || 'https://ws.stream.qqmusic.qq.com/';
          if (purl) {
            const fullUrl = `${sip.replace(/^http:\/\//i, 'https://')}${purl}`;
            return {
              url: fullUrl,
              quality: tier.q,
              sourceTag: auth && auth.qqmusicKey ? 'QQ音乐账号源' : 'QQ音乐直连',
            };
          }
        } catch {
          // try lower tier
        }
      }
      return null;
    }

    function normalizeCmp(s) {
      return String(s || '')
        .toLowerCase()
        .replace(/[（(【\[].*?[）)\]】]/g, '')
        .replace(/[^0-9a-zA-Z\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]+/g, '')
        .trim();
    }

    async function matchToKugouSong(track) {
      const primaryArtist = String(track.artist || '').split(/[/、&,，]+/)[0] || '';
      const kw = `${track.title} ${primaryArtist}`.trim();
      if (!kw) return null;
      const { songs } = await ctx.kugou.searchSongs(kw, 1, 8);
      if (!Array.isArray(songs) || !songs.length) return null;
      const targetTitle = normalizeCmp(track.title);
      const targetArtist = normalizeCmp(primaryArtist);
      let best = null;
      let bestScore = 0;
      for (const cand of songs) {
        if (!cand || !cand.hash) continue;
        const ct = normalizeCmp(cand.title);
        const ca = normalizeCmp(cand.artist);
        let score = 0;
        if (ct === targetTitle) score += 0.6;
        else if (ct.includes(targetTitle) || targetTitle.includes(ct)) score += 0.42;
        if (targetArtist && (ca.includes(targetArtist) || targetArtist.includes(ca))) score += 0.3;
        if (track.duration > 0 && cand.duration > 0 && Math.abs(track.duration - cand.duration) <= 8) score += 0.1;
        if (!cand.isGray) score += 0.05;
        if (score > bestScore) {
          bestScore = score;
          best = cand;
        }
      }
      return bestScore >= 0.62 ? best : null;
    }

    async function playQqTrackList(tracks, startIndex) {
      if (!tracks || !tracks.length) return;
      if (!ctx.player || typeof ctx.player.playTracks !== 'function') {
        ctx.ui.toast('当前版本不支持插件直播，请升级弥音客户端');
        return;
      }
      const safeIdx = Math.max(0, Math.min(tracks.length - 1, Number(startIndex) || 0));
      // Do NOT bypass the user's configured audio source priority (e.g. LX custom source or Smart Unblock)
      // by hardcoding a pre-resolved QQ vkey URL; pass rich track metadata so MELUNE's unified resolver chain
      // honors source priority first and cleanly falls back to QQ direct / KuGou bridge.
      const queueSongs = tracks.map((t) => ({
        id: `qqm_${t.qqMid}`,
        hash: '',
        title: t.title,
        artist: t.artist,
        album: t.album,
        coverUrl: t.coverUrl,
        duration: t.duration,
        sourcePlatform: 'qq',
        externalId: t.qqMid,
      }));
      await ctx.player.playTracks(queueSongs, safeIdx);
      ctx.ui.haptic('light');
    }

    async function runSearch(keyword) {
      const kw = String(keyword !== undefined && keyword !== null ? keyword : searchQuery).trim();
      searchQuery = kw;
      if (!kw) {
        searchResults = [];
        ctx.ui.refreshPanel();
        return;
      }
      searching = true;
      ctx.ui.refreshPanel();
      try {
        const json = await musicuPost({
          req: {
            module: 'music.search.SearchCgiService',
            method: 'DoSearchForQQMusicDesktop',
            param: { query: kw, page_num: 1, num_per_page: 30, search_type: 0 },
          },
        });
        const list = (json && json.req && json.req.data && json.req.data.body && json.req.data.body.song && json.req.data.body.song.list) || [];
        searchResults = list.map(normalizeQqSong).filter(Boolean);
      } catch {
        searchResults = [];
        ctx.ui.toast('搜索 QQ 音乐失败，请稍后重试');
      } finally {
        searching = false;
        ctx.ui.refreshPanel();
      }
    }

    async function handleQqLinkSubmit(rawValue) {
      const initial = String(rawValue || '').trim();
      if (!initial) {
        ctx.ui.toast('请粘贴 QQ 音乐歌单分享链接或纯数字歌单 ID');
        return;
      }
      parsingLink = true;
      ctx.ui.refreshPanel();
      try {
        let text = initial;
        const shortUrl = /https?:\/\/(?:c6?\.y\.qq\.com|i\.y\.qq\.com|y\.qq\.com)\/[^\s"'<>]+/i.exec(initial);
        if (shortUrl && !/playlist\/\d+|id=\d+|disstid=\d+/i.test(shortUrl[0])) {
          try {
            const r = await ctx.http.request({
              method: 'GET',
              url: shortUrl[0],
              headers: buildQqHeaders(),
              connectTimeoutMs: 6000,
              readTimeoutMs: 8000,
            });
            text = `${initial} ${(r && r.finalUrl) || ''} ${(r && r.headers && (r.headers.location || r.headers.Location)) || ''} ${String((r && r.body) || '').slice(0, 2000)}`;
          } catch {
            // keep initial
          }
        }

        const plMatch =
          /(?:playlist\/|disstid=|[?&]id=)(\d{6,})/i.exec(text) ||
          /^\s*(\d{8,})\s*$/.exec(text);
        if (plMatch && plMatch[1]) {
          linkInput = '';
          await openQqPlaylist(plMatch[1], 'QQ 音乐分享歌单');
          return;
        }
        ctx.ui.toast('未识别到 QQ 音乐歌单 ID，请在 QQ 音乐点「分享 → 复制链接」后粘贴');
      } finally {
        parsingLink = false;
        ctx.ui.refreshPanel();
      }
    }

    async function resolveSafeImportName(rawName) {
      let clean = String(rawName || '').trim() || 'QQ音乐歌单';
      const reservedRe = /^(?:我喜欢|我喜欢的音乐|我喜欢的歌曲|我收藏的|我收藏的音乐|我的喜欢|我的收藏|默认收藏|默认列表|本地音乐|红心歌单|喜欢|likes?|favorites?)$/i;
      if (reservedRe.test(clean) || (/喜欢的音乐$/.test(clean) && clean.indexOf('QQ') === -1)) {
        clean = `QQ音乐 · ${clean}`;
      }
      let existing = [];
      try {
        if (ctx.kugou && typeof ctx.kugou.listUserPlaylists === 'function') {
          existing = (await ctx.kugou.listUserPlaylists()) || [];
        }
      } catch {
        existing = [];
      }
      const existingNames = new Set(
        (Array.isArray(existing) ? existing : [])
          .map((p) => String((p && p.name) || '').trim().toLowerCase())
          .filter(Boolean),
      );
      let candidate = clean;
      if (existingNames.has(candidate.toLowerCase())) {
        candidate = `${clean}（QQ音乐导入）`;
      }
      let seq = 2;
      while (existingNames.has(candidate.toLowerCase()) && seq <= 20) {
        candidate = `${clean}（${seq}）`;
        seq += 1;
      }
      return candidate;
    }

    async function importSelectedPlaylist() {
      if (!selectedPlaylist || !selectedPlaylist.tracks.length) return;
      if (importing.active) {
        ctx.ui.toast('已有歌单正在导入中，请稍候');
        return;
      }
      const tracks = selectedPlaylist.tracks;
      const targetName = await resolveSafeImportName(selectedPlaylist.name || 'QQ音乐歌单');
      importing = { active: true, playlistName: targetName, done: 0, total: tracks.length, matched: 0, statusText: '4 并发匹配弥音曲库…' };
      ctx.ui.refreshPanel();
      try {
        const results = new Array(tracks.length).fill(null);
        let cursor = 0;
        let finished = 0;
        let matchedCount = 0;
        const runWorker = async () => {
          while (true) {
            const idx = cursor;
            cursor += 1;
            if (idx >= tracks.length) break;
            const hit = await matchToKugouSong(tracks[idx]).catch(() => null);
            results[idx] = hit;
            finished += 1;
            if (hit) matchedCount += 1;
            importing.done = finished;
            importing.matched = matchedCount;
            if (finished % 4 === 0 || finished === tracks.length) {
              importing.statusText = `4 并发匹配 ${finished}/${tracks.length}（命中 ${matchedCount} 首）`;
              ctx.ui.refreshPanel();
            }
          }
        };
        await Promise.all(Array.from({ length: Math.min(4, tracks.length) }, () => runWorker()));
        const matchedSongs = results.filter(Boolean);
        if (!matchedSongs.length) throw new Error('未能匹配到酷狗曲库曲目，请检查弥音登录态');
        const created = await ctx.kugou.createPlaylist(targetName, false);
        const listId = created && (created.listId || created.id);
        if (!listId) throw new Error('创建云端歌单失败，请先登录弥音酷狗账号');
        for (let i = 0; i < matchedSongs.length; i += 30) {
          await ctx.kugou.addTracksToPlaylist(listId, matchedSongs.slice(i, i + 30));
        }
        await ctx.kugou.refreshPlaylists();
        ctx.ui.haptic('success');
        ctx.ui.toast(`已新建歌单「${targetName}」：写入 ${matchedSongs.length}/${tracks.length} 首`, 3500);
      } catch (e) {
        ctx.ui.toast(`导入失败：${(e && e.message) || '未知错误'}`, 3500);
      } finally {
        importing = { active: false, playlistName: '', done: 0, total: 0, matched: 0, statusText: '' };
        ctx.ui.refreshPanel();
      }
    }

    async function searchQqCandidates(song) {
      const primaryArtist = String(song.artist || '').split(/[/、&,，]+/)[0] || '';
      const kw = `${song.title} ${primaryArtist}`.trim();
      if (!kw) return [];
      const json = await musicuPost({
        req: {
          module: 'music.search.SearchCgiService',
          method: 'DoSearchForQQMusicDesktop',
          param: { query: kw, page_num: 1, num_per_page: 6, search_type: 0 },
        },
      });
      const list = (json && json.req && json.req.data && json.req.data.body && json.req.data.body.song && json.req.data.body.song.list) || [];
      const targetT = normalizeCmp(song.title);
      const targetA = normalizeCmp(primaryArtist);
      const out = [];
      for (const raw of list) {
        const norm = normalizeQqSong(raw);
        if (!norm) continue;
        const ct = normalizeCmp(norm.title);
        const ca = normalizeCmp(norm.artist);
        let score = 0;
        if (ct === targetT) score += 0.55;
        else if (ct.includes(targetT) || targetT.includes(ct)) score += 0.38;
        else continue;
        if (targetA && (ca.includes(targetA) || targetA.includes(ca))) score += 0.35;
        else if (targetA) continue;
        if (song.duration > 0 && norm.duration > 0 && Math.abs(song.duration - norm.duration) <= 10) score += 0.1;
        out.push({
          id: `external:qqmusic:${norm.qqMid}`,
          channel: 'external',
          channelLabel: auth.qqmusicKey ? 'QQ音乐登录源' : 'QQ音乐直连',
          provider: 'custom',
          sourcePlatform: 'qqmusic',
          externalId: `${norm.qqMid}::${norm.mediaMid}`,
          title: norm.title,
          artist: norm.artist,
          album: norm.album,
          duration: norm.duration,
          quality: prefs.level === 'flac' ? 'flac' : '320',
          score: Math.min(1, Number(score.toFixed(3))),
        });
      }
      return out.sort((a, b) => b.score - a.score).slice(0, 3);
    }

    ctx.registerAudioResolver({
      id: 'melune-qq-music',
      label: 'QQ 音乐扩展源',
      async searchCandidates(song) {
        if (!prefs.enableAsAudioSource) return [];
        const rawId = String((song && song.id) || '');
        if (rawId.startsWith('qqm_')) {
          const mid = rawId.slice(4);
          return [
            {
              id: `external:qqmusic:${mid}`,
              channel: 'external',
              channelLabel: auth.qqmusicKey ? 'QQ音乐登录源' : 'QQ音乐直连',
              provider: 'custom',
              sourcePlatform: 'qqmusic',
              externalId: `${mid}::${mid}`,
              title: song.title || '',
              artist: song.artist || '',
              album: song.album || '',
              duration: song.duration || 0,
              quality: prefs.level === 'flac' ? 'flac' : '320',
              score: 1,
            },
          ];
        }
        return searchQqCandidates(song).catch(() => []);
      },
      async resolveCandidate(cand, quality) {
        if (!cand || cand.sourcePlatform !== 'qqmusic' || !cand.externalId) return null;
        const [qqMid, mediaMid] = String(cand.externalId).split('::');
        return resolveQqTrackUrl(qqMid, mediaMid || qqMid, quality);
      },
      async resolveFallback(song, quality) {
        const rawId = String((song && song.id) || '');
        if (rawId.startsWith('qqm_')) {
          const mid = rawId.slice(4);
          const direct = await resolveQqTrackUrl(mid, mid, quality).catch(() => null);
          if (direct && direct.url) return direct;
          // Seamless KuGou bridge when user plays a VIP QQ track without QQ login
          const bridged = await matchToKugouSong(song).catch(() => null);
          const bridgedStream = await resolveKugouUrlViaHost(bridged, quality);
          if (bridgedStream && bridgedStream.url) {
            return { ...bridgedStream, sourceTag: 'QQ歌单 · 弥音桥接' };
          }
          return null;
        }
        if (!prefs.enableAsAudioSource) return null;
        const cands = await searchQqCandidates(song).catch(() => []);
        for (const c of cands.slice(0, 2)) {
          const [qqMid, mediaMid] = String(c.externalId).split('::');
          const resolved = await resolveQqTrackUrl(qqMid, mediaMid || qqMid, quality);
          if (resolved && resolved.url) return resolved;
        }
        return null;
      },
    });

    if (typeof ctx.registerSearchProvider === 'function') {
      ctx.registerSearchProvider({
        id: 'melune-qq-music',
        label: 'QQ音乐',
        badge: 'QQ',
        async search(query, page = 1, pageSize = 30) {
          const kw = String(query || '').trim();
          if (!kw) return { songs: [], total: 0 };
          const json = await musicuPost({
            req: {
              module: 'music.search.SearchCgiService',
              method: 'DoSearchForQQMusicDesktop',
              param: {
                query: kw,
                page_num: Math.max(1, Number(page) || 1),
                num_per_page: Math.max(1, Math.min(50, Number(pageSize) || 30)),
                search_type: 0,
              },
            },
          });
          const rawList = (json && json.req && json.req.data && json.req.data.body && json.req.data.body.song && json.req.data.body.song.list) || [];
          const total = Number((json && json.req && json.req.data && json.req.data.meta && json.req.data.meta.sum) || rawList.length) || 0;
          const songs = rawList
            .map(normalizeQqSong)
            .filter(Boolean)
            .map((t) => ({
              id: `qqm_${t.qqMid}`,
              hash: '',
              title: t.title,
              artist: t.artist,
              album: t.album || '',
              coverUrl: t.coverUrl || '',
              duration: t.duration || 0,
              sourcePluginId: 'melune-qq-music',
              sourceTag: 'QQ音乐',
            }));
          return { songs, total };
        },
      });
    }

    void hydrateChartCovers();
    if (auth && auth.uin) void loadUserQqPlaylists(auth.uin);

    ctx.registerPanel({
      getBadge() {
        if (importing.active) return { text: `导入 ${importing.done}/${importing.total}`, tone: 'accent' };
        if (auth && auth.qqmusicKey) return { text: auth.nickname || '已登录', tone: 'success' };
        return { text: '免登录可用', tone: 'muted' };
      },

      render() {
        const loggedIn = Boolean(auth && auth.uin && auth.qqmusicKey);

        const sections = [
          {
            blocks: [
              {
                type: 'segmented',
                id: 'qqmTab',
                value: activeTab,
                action: 'switchTab',
                options: [
                  { id: 'browse', label: '发现与歌单' },
                  { id: 'search', label: '搜索' },
                  { id: 'connect', label: loggedIn ? '账号' : '扫码/链接' },
                  { id: 'settings', label: '设置' },
                ],
              },
            ],
          },
        ];

        if (importing.active) {
          sections.push({
            blocks: [
              {
                type: 'progress',
                label: `正在导入「${importing.playlistName}」`,
                current: importing.done,
                total: Math.max(1, importing.total),
                detail: importing.statusText,
              },
            ],
          });
        }

        if (activeTab === 'browse') {
          if (selectedPlaylist) {
            const heroCover =
              selectedPlaylist.coverUrl ||
              (selectedPlaylist.tracks[0] && selectedPlaylist.tracks[0].coverUrl) ||
              '';
            sections.push({
              blocks: [
                {
                  type: 'compact-header',
                  title: selectedPlaylist.name,
                  subtitle: selectedPlaylist.loading
                    ? '正在读取 QQ 音乐曲目…'
                    : `共 ${selectedPlaylist.tracks.length} 首 · 点单曲即刻试听`,
                  coverUrl: heroCover,
                  tone: 'emerald',
                  badge: selectedPlaylist.isChart ? 'QQ 官方榜单' : 'QQ 歌单',
                  backAction: { label: '返回', action: 'closePlaylist' },
                  primaryAction: {
                    label: '播放全部',
                    action: 'playPlaylistAt',
                    payload: { index: 0 },
                    loading: selectedPlaylist.loading,
                  },
                  secondaryAction: {
                    label: '导入弥音',
                    action: 'importSelected',
                    disabled: selectedPlaylist.loading || !selectedPlaylist.tracks.length,
                  },
                },
                {
                  type: 'button-row',
                  buttons: [
                    {
                      id: 'qqCopyPlaylistLink',
                      label: '复制 QQ 音乐链接',
                      action: 'copySelectedLink',
                    },
                  ],
                },
                {
                  type: 'track-list',
                  emptyText: selectedPlaylist.loading ? '正在拉取歌单曲目…' : '暂无可显示曲目',
                  items: selectedPlaylist.tracks.slice(0, 300).map((t, idx) => ({
                    id: t.qqMid,
                    rank: selectedPlaylist.isChart ? idx + 1 : undefined,
                    title: t.title,
                    artist: [t.artist, t.album].filter(Boolean).join(' · '),
                    coverUrl: t.coverUrl,
                    badge: `${Math.floor(t.duration / 60)}:${String(t.duration % 60).padStart(2, '0')}`,
                    badgeTone: 'muted',
                    action: 'playPlaylistAt',
                    payload: { index: idx },
                  })),
                },
              ],
            });
          } else {
            sections.push({
              blocks: [
                loggedIn
                  ? {
                      type: 'hero-banner',
                      compact: true,
                      tone: 'emerald',
                      avatarUrl: auth.avatar || undefined,
                      title: auth.nickname || `QQ ${auth.uin}`,
                      badge: auth.vipLabel || '已登录',
                      subtitle: `已同步 ${userPlaylists.length} 个歌单 · 支持无损 vkey 播流`,
                      primaryAction: { label: '刷新', action: 'refreshUserPlaylists', loading: loadingUserPlaylists },
                      secondaryAction: { label: '账号', action: 'switchTab', payload: { value: 'connect' } },
                    }
                  : {
                      type: 'hero-banner',
                      compact: true,
                      tone: 'emerald',
                      title: 'QQ 音乐音源已就绪',
                      badge: '免登录直听',
                      subtitle: '扫码或手机验证码登录可解锁个人红心歌单与绿钻音质',
                      primaryAction: { label: '去登录', action: 'switchTab', payload: { value: 'connect' } },
                    },
                ...(loggedIn && profileSyncError
                  ? [
                      { type: 'notice', text: profileSyncError, tone: 'warning' },
                      {
                        type: 'button-row',
                        buttons: [
                          { id: 'qqReloginFix', label: '退出并重新扫码', action: 'reloginQr', variant: 'primary' },
                          { id: 'qqRetrySync', label: '重试同步', action: 'refreshUserPlaylists', variant: 'secondary' },
                        ],
                      },
                    ]
                  : []),
              ],
            });

            if (userPlaylists.length) {
              sections.push({
                blocks: [
                  {
                    type: 'compact-header',
                    title: `${auth.nickname || '我的'} QQ 歌单`,
                    subtitle: `共 ${userPlaylists.length} 个歌单（红心 / 自建 / 收藏）`,
                    primaryAction: { label: '刷新', action: 'refreshUserPlaylists', loading: loadingUserPlaylists },
                  },
                  {
                    type: 'media-grid',
                    columns: 3,
                    items: userPlaylists.slice(0, 24).map((pl) => ({
                      id: pl.id,
                      title: pl.name,
                      subtitle: pl.trackCount ? `${pl.trackCount} 首` : 'QQ 歌单',
                      badge: pl.badge,
                      coverUrl: pl.coverUrl,
                      placeholderColor: '#10b981',
                      action: 'openPlaylist',
                      payload: { id: pl.id, tid: pl.tid, dirId: pl.dirId, name: pl.name, coverUrl: pl.coverUrl },
                    })),
                  },
                ],
              });
            }

            if (savedPlaylists.length) {
              sections.push({
                blocks: [
                  { type: 'compact-header', title: '最近打开的 QQ 歌单', subtitle: '支持直接展开收听或导入弥音' },
                  {
                    type: 'media-grid',
                    columns: 3,
                    items: savedPlaylists.slice(0, 6).map((pl) => ({
                      id: pl.id,
                      title: pl.name,
                      subtitle: `${pl.trackCount} 首`,
                      coverUrl: pl.coverUrl,
                      placeholderColor: '#10b981',
                      action: 'openPlaylist',
                      payload: { id: pl.id, name: pl.name },
                    })),
                  },
                ],
              });
            }

            sections.push({
              blocks: [
                {
                  type: 'compact-header',
                  title: 'QQ 音乐官方排行榜',
                  subtitle: '纯本地直连 musicu.fcg · 免登录即刻探索',
                  secondaryAction: { label: '粘贴链接', action: 'switchTab', payload: { value: 'connect' } },
                },
                {
                  type: 'media-grid',
                  columns: 3,
                  items: chartCards.map((c) => ({
                    id: String(c.topId),
                    title: c.name,
                    subtitle: c.sub,
                    badge: '榜单',
                    coverUrl: c.coverUrl,
                    placeholderColor: c.color,
                    action: 'openTopChart',
                    payload: { topId: c.topId, name: c.name },
                  })),
                },
              ],
            });
          }
        } else if (activeTab === 'search') {
          sections.push({
            blocks: [
              {
                type: 'search-bar',
                id: 'qqSearch',
                placeholder: '搜索 QQ 音乐歌曲、歌手或专辑…',
                value: searchQuery,
                action: 'search',
                clearAction: 'clearSearch',
                submitLabel: searching ? '搜索中' : '搜索',
              },
              {
                type: 'filter-chips',
                items: HOT_KEYWORDS.map((kw) => ({
                  id: `qqkw-${kw}`,
                  label: kw,
                  active: searchQuery === kw,
                  action: 'search',
                  payload: { value: kw },
                })),
              },
              {
                type: 'track-list',
                title: searchResults.length ? `搜索结果（${searchResults.length}）` : undefined,
                emptyText: searching ? '正在搜索 QQ 音乐曲库…' : searchQuery ? '未找到匹配曲目' : '输入关键词或点选热词开始搜歌',
                items: searchResults.map((t, idx) => ({
                  id: t.qqMid,
                  title: t.title,
                  artist: [t.artist, t.album].filter(Boolean).join(' · '),
                  coverUrl: t.coverUrl,
                  badge: `${Math.floor(t.duration / 60)}:${String(t.duration % 60).padStart(2, '0')}`,
                  badgeTone: 'muted',
                  action: 'playSearchAt',
                  payload: { index: idx },
                })),
              },
            ],
          });
        } else if (activeTab === 'connect') {
          if (loggedIn) {
            sections.push({
              blocks: [
                {
                  type: 'hero-banner',
                  tone: 'emerald',
                  avatarUrl: auth.avatar || undefined,
                  title: auth.nickname || `QQ ${auth.uin}`,
                  subtitle: `${auth.loginType === 1 ? '微信授权' : 'QQ 授权'} · ID ${auth.uin} · 已绑定 QQ 音乐安卓 CGI 凭证`,
                  badge: auth.vipLabel || '已登录',
                  stats: [
                    { label: '已同步歌单', value: String(userPlaylists.length) },
                    { label: '首选音质', value: prefs.level === 'flac' ? 'FLAC' : prefs.level === '320' ? '320K' : '标准' },
                  ],
                  primaryAction: { label: '查看我的歌单', action: 'switchTab', payload: { value: 'browse' } },
                  secondaryAction: { label: '退出登录', action: 'logout' },
                },
              ],
            });
          } else {
            sections.push({
              blocks: [
                {
                  type: 'hero-banner',
                  compact: true,
                  tone: 'emerald',
                  title: '连接 QQ 音乐账号',
                  subtitle: '推荐微信扫码或 QQ 扫码；也支持手机验证码与免登录链接直读',
                  badge: '三通道登录',
                },
                ...(qrState.imageUrl
                  ? [
                      {
                        type: 'qr-card',
                        id: 'qqQrLoginCard',
                        value: '',
                        imageUrl: qrState.imageUrl,
                        title: qrState.channel === 'wx' ? '微信扫码登录 QQ 音乐' : '手机 QQ 扫码登录 QQ 音乐',
                        statusText: qrState.statusText,
                        subtitle:
                          qrState.channel === 'wx'
                            ? '打开微信扫一扫完成授权，自动同步个人歌单与直连音源。'
                            : '打开手机 QQ 扫一扫确认授权，自动换取 QQ 音乐凭证。',
                        actionLabel: '刷新二维码',
                        action: qrState.channel === 'wx' ? 'startWxQr' : 'startQqQr',
                      },
                    ]
                  : qrState.statusText
                    ? [{ type: 'notice', text: qrState.statusText, tone: qrState.status === 'error' ? 'warning' : 'info' }]
                    : []),
                {
                  type: 'button-row',
                  buttons: [
                    { id: 'qqStartWxQr', label: '微信扫码', action: 'startWxQr', variant: 'primary' },
                    { id: 'qqStartQqQr', label: 'QQ 扫码', action: 'startQqQr', variant: 'secondary' },
                    {
                      id: 'qqWebLogin',
                      label: webLoginBusy ? '已打开…' : '网页登录',
                      action: 'startWebLogin',
                      variant: 'secondary',
                    },
                  ],
                },
              ],
            });
          }

          sections.push({
            blocks: [
              {
                type: 'text-input',
                id: 'qqLinkInput',
                label: '免登录直读：粘贴 QQ 音乐歌单链接或 ID',
                placeholder: 'https://y.qq.com/n/ryqq/playlist/... 或纯数字 ID',
                value: linkInput,
                action: 'openLink',
                submitLabel: parsingLink ? '解析中…' : '立即读取',
                clearable: true,
              },
            ],
          });

          sections.push({
            blocks: [
              ...(!loggedIn
                ? [
                    {
                      type: 'collapsible',
                      id: 'qqPhoneSmsFold',
                      title: '手机号验证码登录（免切 App 扫码）',
                      badge: '短信直登',
                      defaultOpen: Boolean(smsStatusText || smsSentAt > 0),
                      blocks: [
                        {
                          type: 'text-input',
                          id: 'qqPhoneInput',
                          label: '中国大陆手机号（+86）',
                          placeholder: '输入 11 位手机号，点右侧获取短信验证码',
                          value: phoneInput,
                          action: 'sendPhoneCode',
                          submitLabel: smsSending ? '发送中…' : '获取验证码',
                          clearable: true,
                        },
                        ...(smsStatusText
                          ? [
                              {
                                type: 'notice',
                                text: smsStatusText,
                                tone: /失败|错误|受限|滑块|20276/.test(smsStatusText) ? 'warning' : 'info',
                              },
                            ]
                          : []),
                        {
                          type: 'text-input',
                          id: 'qqSmsCodeInput',
                          label: '输入 6 位短信验证码',
                          placeholder: '输入收到的短信验证码',
                          value: smsCodeInput,
                          action: 'loginWithPhoneCode',
                          submitLabel: '验证码登录',
                          clearable: true,
                        },
                      ],
                    },
                  ]
                : []),
              {
                type: 'collapsible',
                id: 'qqCookieFold',
                title: loggedIn ? '更新 QQ 音乐 Cookie 凭证' : '备选：粘贴浏览器 Cookie 登录',
                badge: '最稳定',
                blocks: [
                  {
                    type: 'text-input',
                    id: 'qqCookieInput',
                    label: '粘贴 y.qq.com 完整 Cookie',
                    placeholder: '浏览器登录 y.qq.com → F12 → Cookies → 复制含 uin 与 qqmusic_key 的 Cookie',
                    value: cookieInput,
                    action: 'loginWithCookie',
                    submitLabel: '保存并同步',
                    clearable: true,
                  },
                ],
              },
            ],
          });
        } else {
          sections.push({
            blocks: [
              {
                type: 'toggle',
                id: 'qqEnableSource',
                label: '作为弥音解灰 / 换源音源通道',
                sub: '开启后，酷狗灰歌或换源面板可自动调用 QQ 音乐曲库匹配与播流',
                value: Boolean(prefs.enableAsAudioSource),
                action: 'toggleAudioSource',
              },
              {
                type: 'filter-chips',
                title: '首选 QQ 音乐播流音质',
                items: [
                  { id: 'qq-std', label: '标准 128K', active: prefs.level === 'standard', action: 'setLevel', payload: { level: 'standard' } },
                  { id: 'qq-hq', label: '高品 320K', active: prefs.level === '320', action: 'setLevel', payload: { level: '320' } },
                  { id: 'qq-sq', label: '无损 FLAC', active: prefs.level === 'flac', action: 'setLevel', payload: { level: 'flac' } },
                ],
              },
            ],
          });
        }

        return { displayMode: 'page', sections };
      },

      async onAction(action, payload) {
        if (action === 'switchTab' && payload && payload.value) {
          activeTab = String(payload.value);
          if (activeTab !== 'connect') stopQrPolling();
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'startWebLogin') {
          await startQqWebLogin();
          return;
        }
        if (action === 'startWxQr') {
          await startWxQrLogin();
          return;
        }
        if (action === 'startQqQr') {
          await startQqQrLogin();
          return;
        }
        if (action === 'sendPhoneCode') {
          await sendQqPhoneAuthCode(payload && payload.value);
          return;
        }
        if (action === 'loginWithPhoneCode') {
          await loginWithQqPhoneCode(payload && payload.value);
          return;
        }
        if (action === 'openTopChart' && payload && payload.topId) {
          await openQqTopChart(Number(payload.topId), String(payload.name || ''));
          return;
        }
        if (action === 'openPlaylist' && payload && (payload.id || payload.dirId)) {
          await openQqPlaylist(String(payload.id || ''), String(payload.name || ''), {
            tid: Number(payload.tid || 0),
            dirId: Number(payload.dirId || 0),
            coverUrl: String(payload.coverUrl || ''),
          });
          return;
        }
        if (action === 'reloginQr') {
          stopQrPolling();
          const prevChannel = auth && auth.loginType === 2 ? 'qq' : 'wx';
          auth = {
            uin: '',
            qqmusicKey: '',
            refreshKey: '',
            encryptUin: '',
            loginType: 0,
            rawCookie: '',
            nickname: '',
            avatar: '',
            vipLabel: '',
          };
          userPlaylists = [];
          profileSyncError = '';
          await ctx.storage.set(STORAGE_AUTH_KEY, auth);
          activeTab = 'connect';
          ctx.ui.refreshPanel();
          if (prevChannel === 'qq') await startQqQrLogin();
          else await startWxQrLogin();
          return;
        }
        if (action === 'closePlaylist') {
          selectedPlaylist = null;
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'playPlaylistAt' && payload && selectedPlaylist) {
          await playQqTrackList(selectedPlaylist.tracks, Number(payload.index || 0));
          return;
        }
        if (action === 'importSelected') {
          await importSelectedPlaylist();
          return;
        }
        if (action === 'copySelectedLink' && selectedPlaylist) {
          const cleanId = String(selectedPlaylist.id || '').replace(/^(?:top_|chart_)/, '');
          const shareUrl = selectedPlaylist.isChart
            ? `https://y.qq.com/n/ryqq/toplist/${encodeURIComponent(cleanId)}`
            : `https://y.qq.com/n/ryqq/playlist/${encodeURIComponent(cleanId)}`;
          if (ctx.ui && typeof ctx.ui.copy === 'function') {
            await ctx.ui.copy(shareUrl);
            ctx.ui.haptic('success');
            ctx.ui.toast('已复制 QQ 音乐歌单链接');
          }
          return;
        }
        if (action === 'search') {
          await runSearch(payload && payload.value);
          return;
        }
        if (action === 'clearSearch') {
          searchQuery = '';
          searchResults = [];
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'playSearchAt' && payload) {
          await playQqTrackList(searchResults, Number(payload.index || 0));
          return;
        }
        if (action === 'openLink') {
          await handleQqLinkSubmit(payload && payload.value);
          return;
        }
        if (action === 'refreshUserPlaylists') {
          const ok = await loadUserQqPlaylists();
          if (!ok) ctx.ui.toast(profileSyncError || '未拉取到个人歌单，请检查登录态或重新扫码');
          return;
        }
        if (action === 'loginWithCookie') {
          const raw = String((payload && payload.value) || '').trim();
          const uinMatch = /(?:^|[;\s])(?:qqmusic_|p_)?uin=o?(\d{5,})/i.exec(raw);
          const keyMatch = /(?:^|[;\s])(?:qqmusic_key|qm_keyst)=([^;\s]+)/i.exec(raw);
          const euinMatch = /(?:^|[;\s])(?:euin|encryptUin)=([^;\s]+)/i.exec(raw);
          const ltMatch = /(?:^|[;\s])tmeLoginType=(\d)/i.exec(raw);
          if (!uinMatch || !keyMatch) {
            ctx.ui.toast('未检测到有效的 uin 与 qqmusic_key/qm_keyst，请粘贴完整浏览器 Cookie');
            return;
          }
          cookieInput = '';
          profileSyncError = '';
          const parsedKey = keyMatch[1];
          auth = {
            uin: uinMatch[1],
            qqmusicKey: parsedKey,
            refreshKey: '',
            encryptUin: euinMatch ? euinMatch[1] : '',
            loginType: inferLoginType(ltMatch ? Number(ltMatch[1]) : 0, parsedKey),
            rawCookie: raw,
            nickname: `QQ ${uinMatch[1]}`,
            avatar: '',
            vipLabel: '',
          };
          await ctx.storage.set(STORAGE_AUTH_KEY, auth);
          ctx.ui.haptic('success');
          ctx.ui.toast('QQ 音乐 Cookie 已保存，正在同步昵称与个人歌单…');
          activeTab = 'browse';
          await loadUserQqPlaylists(auth.uin);
          return;
        }
        if (action === 'logout') {
          stopQrPolling();
          auth = {
            uin: '',
            qqmusicKey: '',
            refreshKey: '',
            encryptUin: '',
            loginType: 0,
            rawCookie: '',
            nickname: '',
            avatar: '',
            vipLabel: '',
          };
          userPlaylists = [];
          profileSyncError = '';
          smsStatusText = '';
          smsCodeInput = '';
          qrState = { channel: 'wx', imageUrl: '', status: 'idle', statusText: '' };
          await ctx.storage.set(STORAGE_AUTH_KEY, auth);
          ctx.ui.toast('已退出 QQ 音乐登录');
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'toggleAudioSource') {
          prefs = { ...prefs, enableAsAudioSource: !prefs.enableAsAudioSource };
          await ctx.storage.set(STORAGE_PREFS_KEY, prefs);
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'setLevel' && payload && payload.level) {
          prefs = { ...prefs, level: String(payload.level) };
          await ctx.storage.set(STORAGE_PREFS_KEY, prefs);
          ctx.ui.refreshPanel();
        }
      },
    });
}


// ===== 主壳 =====
const HUB_MOBILE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const HUB_IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const HUB_SHELL_KEY = 'hub.shell.v1';

module.exports = defineMelunePlugin({
  async setup(ctx) {
    if (typeof globalThis.__meluneMultiImportCleanup === 'function') {
      try {
        globalThis.__meluneMultiImportCleanup();
      } catch {}
    }

    const cleanups = [];
    let disposed = false;
    const panels = { netease: null, qq: null, qishui: null };
    const platformMeta = [
      {
        id: 'netease',
        name: '网易云音乐',
        desc: '官方网页扫码登录、免登录热榜 / 搜索 / 歌单链接直读、无损音源',
        icon: 'music',
        from: '#e60026',
        to: '#ff4b6e',
      },
      {
        id: 'qq',
        name: 'QQ 音乐',
        desc: '官方网页登录、微信 / QQ 扫码、手机验证码、红心与个人歌单',
        icon: 'music',
        from: '#12b76a',
        to: '#2dd4bf',
      },
      {
        id: 'qishui',
        name: '汽水音乐',
        desc: '抖音官方网页登录、零风控免登录分享链接、抖音热播精选',
        icon: 'sparkles',
        from: '#06b6d4',
        to: '#2563eb',
      },
      {
        id: 'kugou',
        name: '酷狗直转',
        desc: '把弥音已登录酷狗账号里的歌单，按原始哈希无损复制为新歌单',
        icon: 'headphones',
        from: '#3456be',
        to: '#5d82ff',
      },
      {
        id: 'universal',
        name: '通用歌单导入',
        desc: '文本清单 / 任意平台链接，自动匹配弥音曲库并建单',
        icon: 'playlist-add',
        from: '#8b5cf6',
        to: '#ec4899',
      },
    ];
    const META_BY_ID = {};
    platformMeta.forEach((m) => {
      META_BY_ID[m.id] = m;
    });

    let activePlatform = 'home';
    try {
      const saved = await ctx.storage.get(HUB_SHELL_KEY, null);
      if (saved && typeof saved === 'object' && typeof saved.activePlatform === 'string') {
        activePlatform = saved.activePlatform;
      }
    } catch {}
    if (!['home', 'netease', 'qq', 'qishui', 'kugou', 'universal'].includes(activePlatform)) {
      activePlatform = 'home';
    }

    let hubLinkInput = '';
    const baseUi = ctx.ui || {};
    function toast(msg, ms) {
      try {
        if (typeof baseUi.toast === 'function') baseUi.toast(msg, ms || 2400);
      } catch {}
    }
    function refresh() {
      if (disposed) return;
      try {
        if (typeof baseUi.refreshPanel === 'function') baseUi.refreshPanel();
      } catch {}
    }
    async function persistShell() {
      try {
        await ctx.storage.set(HUB_SHELL_KEY, { activePlatform });
      } catch {}
    }

    // ---------- 子插件隔离上下文 ----------
    function makeChildCtx(prefix, platform) {
      const proxy = Object.create(ctx);
      const myTimers = new Set();
      proxy.storage = {
        get: (k, fallback) => ctx.storage.get(prefix + k, fallback),
        set: (k, v) => ctx.storage.set(prefix + k, v),
        remove: (k) => ctx.storage.remove(prefix + k),
      };
      proxy.ui = {
        toast: (msg, ms) => {
          if (typeof baseUi.toast === 'function') return baseUi.toast(msg, ms);
        },
        haptic: () => {
          if (typeof baseUi.haptic === 'function') return baseUi.haptic();
        },
        copy: (text) => {
          if (typeof baseUi.copy === 'function') return baseUi.copy(text);
          return Promise.resolve();
        },
        refreshPanel: () => refresh(),
      };
      proxy.__setInterval = (fn, ms) => {
        const id = setInterval(() => {
          if (disposed) return;
          try {
            fn();
          } catch {}
        }, ms);
        myTimers.add(id);
        return id;
      };
      proxy.__clearInterval = (id) => {
        if (id == null) return;
        try {
          clearInterval(id);
        } catch {}
        myTimers.delete(id);
      };
      proxy.registerPanel = (panel) => {
        panels[platform] = panel;
      };
      const regResolver = ctx.registerAudioResolver;
      proxy.registerAudioResolver = (def) => {
        if (typeof regResolver === 'function') return regResolver.call(ctx, def);
        return undefined;
      };
      const regSearch = ctx.registerSearchProvider;
      proxy.registerSearchProvider = (def) => {
        if (typeof regSearch === 'function') return regSearch.call(ctx, def);
        return undefined;
      };
      const cleanup = () => {
        for (const id of myTimers) {
          try {
            clearInterval(id);
          } catch {}
        }
        myTimers.clear();
      };
      cleanups.push(cleanup);
      return proxy;
    }

    // ---------- 酷狗直转 ----------
    const kg = {
      loading: false,
      loaded: false,
      error: '',
      items: [],
      copyingIndex: -1,
      lastCreated: null,
    };

    function hubKugouSongFromRaw(item) {
      const hash = String(item.hash || item.FileHash || '').trim();
      if (!/^[a-f0-9]{32}$/i.test(hash)) return null;
      let title = String(item.name || item.songname || '').trim();
      let artist = '';
      if (Array.isArray(item.singerinfo) && item.singerinfo.length) {
        artist = item.singerinfo
          .map((s) => String((s && s.name) || '').trim())
          .filter(Boolean)
          .join(' / ');
      } else if (item.singername) {
        artist = String(item.singername).trim();
      }
      if (!artist && item.filename && String(item.filename).includes(' - ')) {
        const parts = String(item.filename).split(' - ');
        artist = parts[0].trim();
        title = parts.slice(1).join(' - ').trim() || title;
      }
      if (!title) return null;
      const cover = String((item.trans_param && item.trans_param.union_cover) || item.cover || '').replace('{size}', '240');
      return {
        id: hash,
        hash,
        title,
        artist,
        album: String((item.albuminfo && item.albuminfo.name) || item.album_name || ''),
        duration: msToSec(item.timelen || item.duration),
        coverUrl: cover,
      };
    }

    async function hubFetchKugouCollection(gcid) {
      const page = await ctx.http.getText(
        `https://www.kugou.com/songlist/${encodeURIComponent(gcid)}/`,
        { 'User-Agent': HUB_MOBILE_UA, Referer: 'https://m.kugou.com/' },
        12000,
      );
      const html = String((page && page.body) || '');
      const m = /window\.\$output\s*=\s*(\{[\s\S]*?\})\s*;\s*<\/script>/.exec(html);
      if (!m) throw new Error('未能解析酷狗歌单页面（歌单可能为私密，请设为公开后重试）');
      let data;
      try {
        data = JSON.parse(m[1]);
      } catch {
        throw new Error('酷狗歌单页面数据解析失败');
      }
      const info = (data && data.info) || {};
      const listInfo = info.listinfo || {};
      const rawSongs = Array.isArray(info.songs) ? info.songs : [];
      const songs = [];
      for (const item of rawSongs) {
        const song = hubKugouSongFromRaw(item);
        if (song) songs.push(song);
        if (songs.length >= UNIVERSAL_MAX_TRACKS) break;
      }
      if (!songs.length) throw new Error('该酷狗歌单暂无可读取曲目');
      const name = String(listInfo.name || '酷狗歌单').trim();
      return { name, songs, total: Number(listInfo.count || songs.length) };
    }

    async function hubFetchKugouSpecial(specialid) {
      const songs = [];
      let total = 0;
      let name = `酷狗歌单 ${specialid}`;
      for (let page = 1; page <= 10; page += 1) {
        const json = await ctx.http.getJson(
          `http://mobilecdn.kugou.com/api/v3/special/song?specialid=${encodeURIComponent(specialid)}&page=${page}&pagesize=300&version=9108&area_code=1`,
          { 'User-Agent': HUB_IPHONE_UA },
          10000,
        );
        const data = (json && json.data) || {};
        total = Number(data.total || total);
        const list = Array.isArray(data.info) ? data.info : [];
        if (!list.length) break;
        if (data.specialname) name = String(data.specialname).trim() || name;
        for (const item of list) {
          const song = hubKugouSongFromRaw(item);
          if (song) songs.push(song);
          if (songs.length >= UNIVERSAL_MAX_TRACKS) break;
        }
        if (songs.length >= UNIVERSAL_MAX_TRACKS || list.length < 300) break;
      }
      if (!songs.length) throw new Error('未能读取该酷狗精选歌单');
      return { name, songs, total: Math.max(total, songs.length) };
    }

    async function hubResolvePlaylistName(desired, fallback) {
      const reserved = /^(我喜欢|默认收藏|收藏|我的喜欢|我喜欢的音乐)$/i;
      let clean = String(desired || '')
        .replace(/[\u0000-\u001f<>:"/\\|?*]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (!clean || reserved.test(clean)) clean = String(fallback || '导入歌单').trim() || '导入歌单';
      let existing = [];
      try {
        existing = (await ctx.kugou.listUserPlaylists()) || [];
      } catch {}
      let list = Array.isArray(existing) ? existing : existing && existing.playlists;
      if (!Array.isArray(list)) list = [];
      const names = new Set(list.map((p) => String((p && p.name) || '').trim().toLowerCase()));
      let candidate = clean.slice(0, 40);
      if (!names.has(candidate.toLowerCase())) return candidate;
      for (let i = 2; i <= 60; i += 1) {
        const suffix = ` (${i})`;
        candidate = `${clean.slice(0, Math.max(1, 40 - suffix.length))}${suffix}`;
        if (!names.has(candidate.toLowerCase())) return candidate;
      }
      return `${clean.slice(0, 33)} (${Date.now() % 10000})`;
    }

    async function hubLoadKugou() {
      if (kg.loading) return;
      if (!ctx.kugou || typeof ctx.kugou.listUserPlaylists !== 'function') {
        kg.loaded = true;
        kg.error = '当前宿主版本不支持读取酷狗账号歌单';
        return;
      }
      kg.loading = true;
      kg.error = '';
      refresh();
      try {
        const res = await ctx.kugou.listUserPlaylists();
        const list = Array.isArray(res) ? res : res && res.playlists;
        kg.items = Array.isArray(list) ? list : [];
        kg.loaded = true;
      } catch (err) {
        kg.error = (err && err.message) || '读取酷狗账号歌单失败，请确认弥音已登录酷狗账号';
      } finally {
        kg.loading = false;
        refresh();
      }
    }

    async function hubKugouCopy(index) {
      const p = kg.items[index];
      if (!p || kg.copyingIndex >= 0) return;
      const pname = String(p.name || '酷狗歌单');
      kg.copyingIndex = index;
      refresh();
      try {
        let tracks = [];
        if (typeof ctx.kugou.getPlaylistTracks === 'function') {
          try {
            const direct = await ctx.kugou.getPlaylistTracks(p.id, p.globalCollectionId);
            const arr = Array.isArray(direct) ? direct : direct && direct.tracks;
            if (Array.isArray(arr)) tracks = arr;
          } catch {}
        }
        if (!tracks.length && p.globalCollectionId) {
          const fetched = await hubFetchKugouCollection(p.globalCollectionId);
          tracks = fetched.songs;
        }
        if (!tracks.length) throw new Error('无法读取该歌单曲目（可尝试在酷狗中设为公开）');
        const baseName = await hubResolvePlaylistName(`${pname} · 转存`, `${pname} · 转存`);
        let volume = 1;
        let cursor = 0;
        const created = [];
        while (cursor < tracks.length) {
          const name = buildSplitPlaylistName(baseName, volume);
          const pl = await ctx.kugou.createPlaylist(name, false);
          const listId = (pl && (pl.id || pl.listId)) || (typeof pl === 'string' ? pl : '');
          if (!listId) throw new Error('创建歌单失败，请检查酷狗登录状态');
          let added = 0;
          while (cursor < tracks.length) {
            const chunk = tracks.slice(cursor, cursor + 30);
            try {
              await ctx.kugou.addTracksToPlaylist(listId, chunk);
              cursor += chunk.length;
              added += chunk.length;
            } catch (err) {
              if (isPlaylistCapacityError(err) && added > 0) break;
              throw err;
            }
          }
          if (!added) throw new Error('写入新歌单失败（歌单容量不足或接口异常）');
          created.push({ id: listId, name, count: added });
          volume += 1;
          if (volume > 30) throw new Error('歌单分卷数量过多，已中止');
        }
        if (typeof ctx.kugou.refreshPlaylists === 'function') {
          try {
            await ctx.kugou.refreshPlaylists();
          } catch {}
        }
        kg.lastCreated = {
          id: created[0].id,
          name: created[0].name,
          count: tracks.length,
          volumes: created.length,
        };
        toast(`已无损转存 ${tracks.length} 首到「${created[0].name}」`, 3200);
        if (typeof baseUi.haptic === 'function') baseUi.haptic();
      } catch (err) {
        toast((err && err.message) || '转存失败', 3200);
      } finally {
        kg.copyingIndex = -1;
        refresh();
      }
    }

    // ---------- 通用歌单导入 ----------
    const uni = {
      input: '',
      phase: 'idle',
      loading: false,
      error: '',
      label: '',
      matched: [],
      unmatched: [],
      total: 0,
      done: 0,
      truncated: 0,
      targetName: '',
      suggestedName: '全源导入 · 歌单',
      importing: false,
      importedId: '',
      importedName: '',
      importedCount: 0,
    };
    let uniSeq = 0;

    function hubDetectPlatformFromLink(raw) {
      const t = String(raw || '').trim();
      if (!/^https?:\/\//i.test(t) && !/163cn\.tv|y\.qq\.com|music\.163\.com|qishui|douyin\.com|kugou\.com/i.test(t)) {
        return '';
      }
      if (/kugou\.com/i.test(t)) return 'kugou';
      if (/music\.163\.com|163cn\.(?:tv|link)|y\.music\.163\.com/i.test(t)) return 'netease';
      if (/y\.qq\.com|i\.y\.qq\.com|c6\.y\.qq\.com|qq\.com\/.*(?:playlist|playsquare|details)/i.test(t)) return 'qq';
      if (/qishui|music\.douyin\.com|luna\.douyin|douyin\.com/i.test(t)) return 'qishui';
      return '';
    }

    function hubParseKugouLink(raw) {
      const text = String(raw || '').trim();
      let m = /songlist\/(?:gcid_)?([A-Za-z0-9_-]{6,})/i.exec(text);
      if (m) return { type: 'collection', id: m[1].replace(/^gcid_/i, '') };
      m = /songlist\/single\/(\d+)\.html/i.exec(text) || /[?&](?:specialid|special_id)=(\d+)/i.exec(text);
      if (m) return { type: 'special', id: m[1] };
      m = /(?:gcid|global_collection_id)[=:]\s*([A-Za-z0-9_-]{6,})/i.exec(text);
      if (m) return { type: 'collection', id: m[1] };
      return null;
    }

    async function hubFetchUniversalKugou(raw) {
      const parsed = hubParseKugouLink(raw);
      if (!parsed) throw new Error('未识别到酷狗歌单链接或 gcid');
      const fetched =
        parsed.type === 'collection' ? await hubFetchKugouCollection(parsed.id) : await hubFetchKugouSpecial(parsed.id);
      return fetched;
    }

    async function hubParseUniversalKugou(raw, mySeq) {
      uni.input = raw;
      uni.loading = true;
      uni.phase = 'loading';
      uni.error = '';
      uni.matched = [];
      uni.unmatched = [];
      uni.importedId = '';
      uni.importedName = '';
      uni.importedCount = 0;
      uni.done = 0;
      uni.total = 0;
      uni.truncated = 0;
      uni.label = '酷狗歌单';
      uni.targetName = '';
      refresh();
      try {
        const fetched = await hubFetchUniversalKugou(raw);
        if (mySeq !== uniSeq) return;
        uni.label = `酷狗音乐 · ${fetched.name}`;
        uni.suggestedName = fetched.name || '全源导入 · 歌单';
        const seen = new Set();
        for (const song of fetched.songs) {
          const h = String(song.hash || '');
          if (!h || seen.has(h)) continue;
          seen.add(h);
          uni.matched.push({
            source: { title: song.title, artist: song.artist || '' },
            song,
          });
        }
        uni.unmatched = [];
        uni.total = fetched.total || fetched.songs.length;
        uni.truncated = Math.max(0, (fetched.total || 0) - fetched.songs.length);
        uni.done = uni.matched.length;
        uni.phase = uni.matched.length ? 'preview' : 'idle';
        if (!uni.matched.length) uni.error = '该酷狗歌单暂无可读取曲目';
      } catch (err) {
        if (mySeq !== uniSeq) return;
        uni.error = (err && err.message) || '酷狗歌单读取失败';
        uni.phase = 'idle';
      } finally {
        if (mySeq === uniSeq) {
          uni.loading = false;
          refresh();
        }
      }
    }

    async function hubParseUniversalText(raw, mySeq) {
      const sources = parsePlainTextTracks(raw);
      uni.input = raw;
      uni.loading = true;
      uni.phase = 'loading';
      uni.error = '';
      uni.matched = [];
      uni.unmatched = [];
      uni.importedId = '';
      uni.importedName = '';
      uni.importedCount = 0;
      uni.done = 0;
      uni.total = sources.length;
      uni.truncated = 0;
      uni.label = '文本清单';
      uni.suggestedName = '全源导入 · 歌单';
      uni.targetName = '';
      refresh();
      if (!sources.length) {
        uni.loading = false;
        uni.phase = 'idle';
        uni.error = '没有解析到有效歌曲，请每行输入「歌名 - 歌手」';
        refresh();
        return;
      }
      if (sources.length > UNIVERSAL_MAX_TRACKS) {
        uni.error = `单次最多处理 ${UNIVERSAL_MAX_TRACKS} 首，已截取前 ${UNIVERSAL_MAX_TRACKS} 首`;
      }
      const seenHashes = new Set();
      let cursor = 0;
      while (cursor < sources.length) {
        if (mySeq !== uniSeq) return;
        const batch = sources.slice(cursor, cursor + UNIVERSAL_BATCH_SIZE);
        const results = await Promise.all(
          batch.map(async (src) => {
            try {
              const query = `${src.title} ${src.artist || ''}`.trim();
              const res = await ctx.kugou.searchSongs(query, 1, 8);
              const list = (res && (res.songs || res.data || res)) || [];
              const picked = pickBestCandidate(src, Array.isArray(list) ? list : []);
              return { src, song: picked ? picked.song : null };
            } catch {
              return { src, song: null };
            }
          }),
        );
        if (mySeq !== uniSeq) return;
        for (const r of results) {
          if (r.song) {
            const h = String(r.song.hash || '');
            if (h && seenHashes.has(h)) {
              uni.unmatched.push({ ...r.src, reason: '重复歌曲' });
            } else {
              if (h) seenHashes.add(h);
              uni.matched.push({ source: r.src, song: r.song });
            }
          } else {
            uni.unmatched.push(r.src);
          }
          uni.done += 1;
        }
        cursor += batch.length;
        refresh();
      }
      if (mySeq !== uniSeq) return;
      uni.loading = false;
      uni.phase = uni.matched.length ? 'preview' : 'idle';
      if (!uni.matched.length) uni.error = '没有匹配到可导入的歌曲，请检查歌名与歌手';
      refresh();
    }

    async function hubParseUniversalInput(raw) {
      const text = String(raw || '').trim();
      uni.input = text;
      if (!text) {
        uni.error = '请先粘贴歌单链接或文本清单';
        refresh();
        return;
      }
      const mySeq = ++uniSeq;
      if (uni.loading) {
        uni.loading = false;
        refresh();
      }
      const platform = hubDetectPlatformFromLink(text);
      if (platform === 'kugou') {
        await hubParseUniversalKugou(text, mySeq);
        return;
      }
      await hubParseUniversalText(text, mySeq);
    }

    async function hubImportUniversal() {
      if (uni.importing || uni.loading) return;
      if (!uni.matched.length) {
        toast('没有可导入的歌曲');
        return;
      }
      if (!ctx.kugou || typeof ctx.kugou.createPlaylist !== 'function' || typeof ctx.kugou.addTracksToPlaylist !== 'function') {
        toast('当前宿主不支持写入酷狗歌单');
        return;
      }
      uni.importing = true;
      uni.error = '';
      uni.done = 0;
      uni.importedId = '';
      uni.importedName = '';
      uni.importedCount = 0;
      refresh();
      try {
        const baseName = await hubResolvePlaylistName(uni.targetName || uni.suggestedName || '全源导入 · 歌单', '全源导入 · 歌单');
        const queue = uni.matched.slice();
        let volume = 1;
        let cursor = 0;
        const created = [];
        while (cursor < queue.length) {
          const name = buildSplitPlaylistName(baseName, volume);
          const pl = await ctx.kugou.createPlaylist(name, false);
          const listId = (pl && (pl.id || pl.listId)) || (typeof pl === 'string' ? pl : '');
          if (!listId) throw new Error('创建新歌单失败，请检查酷狗登录状态');
          let added = 0;
          while (cursor < queue.length) {
            const chunk = queue.slice(cursor, cursor + 30);
            try {
              await ctx.kugou.addTracksToPlaylist(
                listId,
                chunk.map((item) => item.song),
              );
              cursor += chunk.length;
              added += chunk.length;
              uni.done = cursor;
              refresh();
            } catch (err) {
              if (isPlaylistCapacityError(err) && added > 0) break;
              throw err;
            }
          }
          if (!added) throw new Error('写入歌单失败（歌单容量不足或接口异常）');
          created.push({ id: listId, name, count: added });
          volume += 1;
          if (volume > 30) throw new Error('歌单分卷数量过多，已中止');
        }
        if (typeof ctx.kugou.refreshPlaylists === 'function') {
          try {
            await ctx.kugou.refreshPlaylists();
          } catch {}
        }
        uni.importedId = created[0].id;
        uni.importedName = created[0].name;
        uni.importedCount = cursor;
        uni.phase = 'done';
        toast(
          created.length > 1
            ? `已导入 ${cursor} 首，分成 ${created.length} 个歌单：${created[0].name} 等`
            : `已导入 ${cursor} 首到「${created[0].name}」`,
          3200,
        );
        if (typeof baseUi.haptic === 'function') baseUi.haptic();
      } catch (err) {
        uni.error = (err && err.message) || '导入失败';
        toast(uni.error, 3200);
        if (uni.matched.length) uni.phase = 'preview';
      } finally {
        uni.importing = false;
        refresh();
      }
    }

    // ---------- 平台切换 / 智能链接 ----------
    async function hubSwitchPlatform(id, opts) {
      if (!['home', 'netease', 'qq', 'qishui', 'kugou', 'universal'].includes(id)) return;
      activePlatform = id;
      await persistShell();
      if (id === 'kugou' && !kg.loaded && !kg.loading) {
        void hubLoadKugou();
      }
      if (!opts || !opts.silent) refresh();
    }

    async function hubHandleSmartInput(value) {
      const raw = String(value || '').trim();
      if (!raw) {
        toast('请先粘贴歌单链接或文本清单');
        return;
      }
      const platform = hubDetectPlatformFromLink(raw);
      if (platform === 'kugou') {
        await hubSwitchPlatform('universal', { silent: true });
        await hubParseUniversalInput(raw);
        refresh();
        return;
      }
      if (platform === 'netease' || platform === 'qq' || platform === 'qishui') {
        const panel = panels[platform];
        await hubSwitchPlatform(platform, { silent: true });
        if (!panel) {
          toast('该来源尚未加载完成，请稍后重试');
          refresh();
          return;
        }
        const action = platform === 'netease' ? 'openPublicLink' : 'openLink';
        await panel.onAction(action, { value: raw });
        refresh();
        return;
      }
      if (/^https?:\/\//i.test(raw)) {
        toast('暂不支持识别该链接，请在对应平台页使用链接导入');
        return;
      }
      await hubSwitchPlatform('universal', { silent: true });
      await hubParseUniversalInput(raw);
      refresh();
    }

    // ---------- 面板渲染 ----------
    function hubNavBlock() {
      return {
        type: 'segmented',
        id: 'hubNav',
        value: activePlatform,
        action: 'switchHub',
        options: [
          { id: 'home', label: '总览' },
          { id: 'netease', label: '网易云' },
          { id: 'qq', label: 'QQ音乐' },
          { id: 'qishui', label: '汽水' },
          { id: 'kugou', label: '酷狗' },
          { id: 'universal', label: '通用' },
        ],
      };
    }

    function hubPlatformStatus(id) {
      const panel = panels[id];
      if (!panel || typeof panel.getBadge !== 'function') return { text: '可使用', tone: 'accent' };
      try {
        const b = panel.getBadge();
        if (typeof b === 'string') return { text: b, tone: 'accent' };
        if (b && typeof b === 'object') return { text: String(b.text || '可使用'), tone: b.tone || 'accent' };
      } catch {}
      return { text: '可使用', tone: 'accent' };
    }

    function hubRenderHome() {
      const sections = [];
      const sourceCount = [panels.netease, panels.qq, panels.qishui].filter(Boolean).length;
      sections.push({
        blocks: [
          {
            type: 'hero-banner',
            title: '全源导入',
            subtitle: '网易云 / QQ 音乐 / 汽水音乐 / 酷狗 / 通用歌单，一个工作台全部接入：端侧直连、免登录可读、自动匹配入库',
            tone: 'accent',
            avatarUrl: hubCover('playlist-add', '#fa243c', '#ff6b4a'),
            badge: 'v2.0.0',
            stats: [
              { label: '导入入口', value: '5' },
              { label: '在线音源', value: String(sourceCount) },
              { label: '匹配引擎', value: '4 并发' },
            ],
          },
        ],
      });
      sections.push({
        title: '智能链接',
        blocks: [
          {
            type: 'text-input',
            id: 'hubLinkInput',
            label: '粘贴任意平台歌单链接，自动路由',
            multiline: true,
            rows: 3,
            value: hubLinkInput,
            placeholder: '网易云 / QQ 音乐 / 汽水音乐 / 酷狗 歌单链接，或每行一首「歌名 - 歌手」清单',
            action: 'hubSmartLink',
            submitLabel: '智能解析',
            hint: '识别平台后会自动跳转到对应来源页；文本清单会进入「通用」页自动匹配弥音曲库。',
          },
          {
            type: 'button-row',
            buttons: [
              { id: 'hubClearLinkBtn', label: '清空输入', action: 'hubClearLink', variant: 'ghost' },
              { id: 'hubToUniversalBtn', label: '通用歌单导入', action: 'switchHub', payload: { value: 'universal' }, variant: 'secondary' },
            ],
          },
        ],
      });
      const cards = platformMeta.map((m) => {
        const st = hubPlatformStatus(m.id);
        return {
          id: `hub-card-${m.id}`,
          title: m.name,
          subtitle: `${st.text} · ${m.desc}`,
          coverUrl: hubCover(m.icon, m.from, m.to),
          badge: st.text,
          action: 'switchHub',
          payload: { value: m.id },
        };
      });
      sections.push({
        title: '选择导入来源',
        blocks: [
          {
            type: 'media-grid',
            columns: 2,
            items: cards,
          },
        ],
      });
      sections.push({
        blocks: [
          {
            type: 'notice',
            tone: 'info',
            text: '三家音乐源已升级为官方网页登录 / 端侧直连（网易云、QQ 音乐、汽水音乐），登录态分别隔离保存；如遇接口风控，可改用免登录分享链接或通用清单导入。',
          },
        ],
      });
      return { displayMode: 'page', sections };
    }

    function hubRenderKugou() {
      const sections = [];
      sections.push({
        blocks: [
          {
            type: 'hero-banner',
            title: '酷狗直转',
            subtitle: '读取弥音已登录酷狗账号里的歌单，优先用原始曲目哈希无损复制为新歌单，不重新搜索匹配',
            tone: 'teal',
            avatarUrl: hubCover('headphones', '#3456be', '#5d82ff'),
            stats: [
              { label: '歌单数', value: String(kg.items.length || 0) },
              { label: '状态', value: kg.loading ? '读取中' : kg.error ? '异常' : '就绪' },
            ],
            primaryAction: { label: kg.loading ? '刷新中…' : '刷新歌单', action: 'kgRefresh' },
          },
        ],
      });
      if (kg.error) {
        sections.push({
          blocks: [{ type: 'notice', tone: 'warning', title: '读取失败', text: kg.error }],
        });
      }
      if (kg.lastCreated) {
        sections.push({
          blocks: [
            {
              type: 'notice',
              tone: 'success',
              title: '转存完成',
              text: `已写入「${kg.lastCreated.name}」：${kg.lastCreated.count} 首${kg.lastCreated.volumes > 1 ? `，共 ${kg.lastCreated.volumes} 个分卷` : ''}`,
            },
            {
              type: 'button-row',
              buttons: [
                { id: 'kgOpenCreatedBtn', label: '打开新歌单', action: 'kgOpenCreated', variant: 'primary' },
                { id: 'kgRefreshBtn', label: '刷新列表', action: 'kgRefresh', variant: 'secondary' },
              ],
            },
          ],
        });
      }
      if (kg.items.length) {
        sections.push({
          title: `我的酷狗歌单（${kg.items.length}）`,
          blocks: [
            {
              type: 'track-list',
              items: kg.items.slice(0, 80).map((p, i) => {
                const busy = kg.copyingIndex === i;
                return {
                  id: `kg-${p.globalCollectionId || p.id || i}`,
                  title: String(p.name || '未命名歌单'),
                  artist: p.isFavorite ? '我喜欢' : p.isOwner ? '我创建的' : '我收藏的',
                  coverUrl: String(p.coverUrl || ''),
                  badge: busy ? '复制中…' : `${Number(p.trackCount || 0) || '?'} 首`,
                  badgeTone: 'accent',
                  action: 'kgCopy',
                  payload: { index: i },
                  secondaryAction: {
                    label: busy ? '复制中…' : '无损复制',
                    action: 'kgCopy',
                    payload: { index: i },
                    icon: 'check',
                  },
                };
              }),
            },
          ],
        });
      } else if (!kg.loading && kg.loaded && !kg.error) {
        sections.push({
          blocks: [
            {
              type: 'notice',
              tone: 'info',
              title: '暂无歌单',
              text: '弥音内还没有读取到酷狗账号歌单。请先在弥音中登录酷狗账号并刷新歌单，再回到这里刷新。',
            },
          ],
        });
      }
      return { displayMode: 'page', sections };
    }

    function hubRenderUniversal() {
      const sections = [];
      const processed = uni.done;
      const total = Math.max(1, uni.total || 0);
      sections.push({
        blocks: [
          {
            type: 'hero-banner',
            title: '通用歌单导入',
            subtitle: '粘贴歌单链接或「歌名 - 歌手」文本清单，自动匹配弥音曲库并创建新歌单；支持网易云 / QQ / 汽水链接自动路由',
            tone: 'rose',
            avatarUrl: hubCover('playlist-add', '#8b5cf6', '#ec4899'),
            stats: [
              { label: '已匹配', value: String(uni.matched.length) },
              { label: '未匹配', value: String(uni.unmatched.length) },
              { label: '处理进度', value: uni.total ? `${uni.done}/${uni.total}` : '0/0' },
            ],
          },
        ],
      });
      sections.push({
        title: '输入歌单',
        blocks: [
          {
            type: 'text-input',
            id: 'uniInput',
            label: '歌单链接或歌曲文本清单',
            multiline: true,
            rows: 6,
            value: uni.input,
            placeholder: '支持：网易云 / QQ 音乐 / 汽水音乐 / 酷狗 歌单链接\n或每行一首：歌名 - 歌手\n或：《歌名》歌手、编号列表',
            action: 'uniParse',
            submitLabel: uni.loading ? '匹配中…' : '解析并匹配',
            hint: '单次最多 2000 首；匹配使用酷狗曲库并做歌名、歌手、时长、版本惩罚四维打分。',
          },
        ],
      });
      if (uni.loading) {
        sections.push({
          title: '正在匹配',
          blocks: [
            {
              type: 'progress',
              label: `正在匹配弥音曲库（已处理 ${uni.done}/${uni.total}）`,
              current: processed,
              total,
              tone: 'accent',
            },
            {
              type: 'button-row',
              buttons: [{ id: 'uniStopBtn', label: '停止匹配', action: 'uniStop', variant: 'ghost' }],
            },
          ],
        });
      }
      if (uni.error) {
        sections.push({
          blocks: [{ type: 'notice', tone: 'warning', title: '提示', text: uni.error }],
        });
      }
      if ((uni.phase === 'preview' || uni.phase === 'done') && (uni.matched.length || uni.unmatched.length)) {
        const done = uni.phase === 'done';
        if (done && uni.importedId) {
          sections.push({
            blocks: [
              {
                type: 'notice',
                tone: 'success',
                title: '导入完成',
                text: `已写入「${uni.importedName}」：${uni.importedCount} 首（来自 ${uni.label || '歌单'}）`,
              },
              {
                type: 'button-row',
                buttons: [
                  { id: 'uniOpenCreatedBtn', label: '打开新歌单', action: 'uniOpenCreated', variant: 'primary' },
                  { id: 'uniResetDoneBtn', label: '再导一个', action: 'uniReset', variant: 'secondary' },
                ],
              },
            ],
          });
        } else {
          sections.push({
            title: '匹配结果',
            blocks: [
              {
                type: 'notice',
                tone: uni.matched.length ? 'info' : 'warning',
                title: uni.truncated > 0 ? `已截取前 ${UNIVERSAL_MAX_TRACKS} 首` : '解析完成',
                text: `来源：${uni.label || '歌单'} · 已匹配 ${uni.matched.length} 首 · 未匹配 ${uni.unmatched.length} 首${uni.truncated > 0 ? ` · 源歌单超出 ${uni.truncated} 首` : ''}`,
              },
              {
                type: 'text-input',
                id: 'uniName',
                label: '新歌单名称',
                value: uni.targetName,
                placeholder: `留空自动命名：${uni.suggestedName || '全源导入 · 歌单'}`,
                action: 'uniSetName',
                submitLabel: '保存名称',
              },
              {
                type: 'button-row',
                buttons: [
                  {
                    id: 'uniImportBtn',
                    label: uni.importing ? '正在写入…' : `开始导入（${uni.matched.length} 首）`,
                    action: 'uniImport',
                    variant: 'primary',
                  },
                  { id: 'uniCopyUnmatchedBtn', label: '复制未匹配', action: 'uniCopyUnmatched', variant: 'secondary' },
                  { id: 'uniResetBtn', label: '重新开始', action: 'uniReset', variant: 'ghost' },
                ],
              },
              ...(uni.importing
                ? [
                    {
                      type: 'progress',
                      label: `正在写入弥音歌单（${uni.done}/${uni.matched.length}）`,
                      current: uni.done,
                      total: Math.max(1, uni.matched.length),
                      tone: 'accent',
                    },
                  ]
                : []),
            ],
          });
        }
        if (uni.matched.length) {
          sections.push({
            title: `已匹配预览（${uni.matched.length}）`,
            blocks: [
              {
                type: 'track-list',
                items: uni.matched.slice(0, 80).map((m, i) => {
                  const s = m.song || {};
                  return {
                    id: `uni-${s.hash || i}`,
                    title: String(s.title || m.source.title || '未知歌曲'),
                    artist: String(s.artist || m.source.artist || '未知歌手'),
                    album: String(s.album || ''),
                    coverUrl: String(s.coverUrl || ''),
                    durationText: formatDuration(s.duration),
                    badge: '已匹配',
                    badgeTone: 'success',
                    action: 'uniPlay',
                    payload: { index: i },
                  };
                }),
              },
              ...(uni.matched.length > 80
                ? [
                    {
                      type: 'notice',
                      tone: 'info',
                      text: `仅预览前 80 首，实际会导入全部 ${uni.matched.length} 首。`,
                    },
                  ]
                : []),
            ],
          });
        }
        if (uni.unmatched.length) {
          sections.push({
            blocks: [
              {
                type: 'collapsible',
                title: `未匹配曲目（${uni.unmatched.length}）`,
                defaultOpen: false,
                blocks: [
                  {
                    type: 'action-list',
                    items: uni.unmatched.slice(0, 120).map((u, i) => ({
                      id: `uni-un-${i}`,
                      title: `${u.title}${u.artist ? ` - ${u.artist}` : ''}${u.reason ? `（${u.reason}）` : ''}`,
                    })),
                  },
                ],
              },
            ],
          });
        }
      }
      return { displayMode: 'page', sections };
    }

    function hubRender() {
      if (activePlatform === 'netease' || activePlatform === 'qq' || activePlatform === 'qishui') {
        const panel = panels[activePlatform];
        if (panel && typeof panel.render === 'function') {
          try {
            const view = panel.render();
            const subSections = view && Array.isArray(view.sections) ? view.sections : [];
            return {
              displayMode: (view && view.displayMode) || 'page',
              sections: [{ blocks: [hubNavBlock()] }, ...subSections],
            };
          } catch (err) {
            return {
              displayMode: 'page',
              sections: [
                { blocks: [hubNavBlock()] },
                {
                  blocks: [
                    {
                      type: 'notice',
                      tone: 'warning',
                      title: '页面渲染异常',
                      text: (err && err.message) || '该来源面板渲染失败，请切换其他来源或重新打开插件',
                    },
                  ],
                },
              ],
            };
          }
        }
        return {
          displayMode: 'page',
          sections: [
            { blocks: [hubNavBlock()] },
            {
              blocks: [
                {
                  type: 'notice',
                  tone: 'info',
                  title: '正在加载来源',
                  text: '该来源面板尚未初始化完成，请稍候或重新打开插件。',
                },
              ],
            },
          ],
        };
      }
      if (activePlatform === 'kugou') {
        return { displayMode: 'page', sections: [{ blocks: [hubNavBlock()] }, ...hubRenderKugou().sections] };
      }
      if (activePlatform === 'universal') {
        return { displayMode: 'page', sections: [{ blocks: [hubNavBlock()] }, ...hubRenderUniversal().sections] };
      }
      return { displayMode: 'page', sections: [{ blocks: [hubNavBlock()] }, ...hubRenderHome().sections] };
    }

    async function hubOnAction(action, payload) {
      try {
        if (action === 'switchHub') {
          const target = String((payload && (payload.value || payload.id)) || '');
          hubLinkInput = '';
          await hubSwitchPlatform(target);
          return;
        }
        if (action === 'hubSmartLink') {
          const value = String((payload && payload.value) || '');
          hubLinkInput = value;
          await hubHandleSmartInput(value);
          return;
        }
        if (action === 'hubClearLink') {
          hubLinkInput = '';
          refresh();
          return;
        }
        if (action === 'hubPasteLink') {
          let text = '';
          try {
            if (typeof baseUi.readClipboard === 'function') text = await baseUi.readClipboard();
          } catch {}
          if (!text) {
            toast('未能读取剪贴板，请长按输入框粘贴');
            return;
          }
          hubLinkInput = String(text);
          refresh();
          await hubHandleSmartInput(hubLinkInput);
          return;
        }
        if (action === 'kgRefresh') {
          kg.loaded = false;
          await hubLoadKugou();
          return;
        }
        if (action === 'kgCopy') {
          await hubKugouCopy(Number((payload && payload.index) || 0));
          return;
        }
        if (action === 'kgOpenCreated') {
          if (kg.lastCreated && kg.lastCreated.id && baseUi.openPlaylist) {
            try {
              await baseUi.openPlaylist(kg.lastCreated.id);
            } catch {}
          } else {
            toast('未找到刚转存的歌单，可到弥音歌单列表查看');
          }
          return;
        }
        if (action === 'uniParse') {
          const value = String((payload && payload.value) || '');
          await hubHandleSmartInput(value);
          return;
        }
        if (action === 'uniStop') {
          uniSeq += 1;
          uni.loading = false;
          uni.phase = uni.matched.length ? 'preview' : 'idle';
          refresh();
          return;
        }
        if (action === 'uniSetName') {
          uni.targetName = String((payload && payload.value) || '').trim();
          refresh();
          return;
        }
        if (action === 'uniImport') {
          await hubImportUniversal();
          return;
        }
        if (action === 'uniPlay') {
          const idx = Number((payload && payload.index) || 0);
          const m = uni.matched[idx];
          if (!m) return;
          if (ctx.player && typeof ctx.player.playTracks === 'function') {
            try {
              await ctx.player.playTracks([m.song], 0);
            } catch (err) {
              toast((err && err.message) || '试听失败', 2600);
            }
          } else {
            toast('当前宿主不支持试听');
          }
          return;
        }
        if (action === 'uniCopyUnmatched') {
          if (!uni.unmatched.length) {
            toast('没有未匹配曲目');
            return;
          }
          const text = uni.unmatched.map((u) => `${u.title}${u.artist ? ` - ${u.artist}` : ''}`).join('\n');
          try {
            if (typeof baseUi.copy === 'function') await baseUi.copy(text);
            toast(`已复制 ${uni.unmatched.length} 首未匹配清单`, 2400);
          } catch {
            toast('复制失败');
          }
          return;
        }
        if (action === 'uniOpenCreated') {
          if (uni.importedId && typeof baseUi.openPlaylist === 'function') {
            try {
              await baseUi.openPlaylist(uni.importedId);
            } catch {}
          } else {
            toast('未找到刚导入的歌单，可到弥音歌单列表查看');
          }
          return;
        }
        if (action === 'uniReset') {
          uniSeq += 1;
          uni.input = '';
          uni.phase = 'idle';
          uni.loading = false;
          uni.error = '';
          uni.label = '';
          uni.matched = [];
          uni.unmatched = [];
          uni.total = 0;
          uni.done = 0;
          uni.truncated = 0;
          uni.targetName = '';
          uni.importing = false;
          uni.importedId = '';
          uni.importedName = '';
          uni.importedCount = 0;
          refresh();
          return;
        }
        if (activePlatform === 'netease' || activePlatform === 'qq' || activePlatform === 'qishui') {
          const panel = panels[activePlatform];
          if (panel && typeof panel.onAction === 'function') {
            await panel.onAction(action, payload || {});
            refresh();
            return;
          }
        }
      } catch (err) {
        toast((err && err.message) || '操作失败', 3000);
        refresh();
      }
    }

    ctx.registerPanel({
      getBadge() {
        if (activePlatform === 'netease' || activePlatform === 'qq' || activePlatform === 'qishui') {
          const b = hubPlatformStatus(activePlatform);
          return { text: b.text, tone: b.tone };
        }
        if (activePlatform === 'universal' && uni.matched.length && uni.phase === 'preview') {
          return { text: `${uni.matched.length} 首待导入`, tone: 'accent' };
        }
        if (activePlatform === 'kugou' && kg.lastCreated) {
          return { text: `已转存 ${kg.lastCreated.count} 首`, tone: 'success' };
        }
        return { text: '5 源', tone: 'accent' };
      },
      render: hubRender,
      onAction: hubOnAction,
    });

    // ---------- 装载三家来源（保留各自完整面板 / 搜索 / 音源解析能力） ----------
    try {
      await setupNetease(makeChildCtx('src.ncm.', 'netease'));
    } catch (err) {
      try {
        console.warn('[全源导入] 网易云源初始化失败:', err);
      } catch {}
    }
    try {
      await setupQq(makeChildCtx('src.qq.', 'qq'));
    } catch (err) {
      try {
        console.warn('[全源导入] QQ 音乐源初始化失败:', err);
      } catch {}
    }
    try {
      await setupQishui(makeChildCtx('src.qishui.', 'qishui'));
    } catch (err) {
      try {
        console.warn('[全源导入] 汽水音乐源初始化失败:', err);
      } catch {}
    }

    if (activePlatform === 'kugou') {
      void hubLoadKugou();
    }
    setTimeout(() => {
      if (!disposed) refresh();
    }, 30);

    const cleanupAll = () => {
      disposed = true;
      for (const fn of cleanups) {
        try {
          fn();
        } catch {}
      }
      cleanups.length = 0;
      if (globalThis.__meluneMultiImportCleanup === cleanupAll) {
        try {
          delete globalThis.__meluneMultiImportCleanup;
        } catch {}
      }
    };
    globalThis.__meluneMultiImportCleanup = cleanupAll;
    return cleanupAll;
  },
  teardown() {
    if (typeof globalThis.__meluneMultiImportCleanup === 'function') {
      try {
        globalThis.__meluneMultiImportCleanup();
      } catch {}
    }
  },
});

