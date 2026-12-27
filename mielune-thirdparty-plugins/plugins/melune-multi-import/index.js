// melune-multi-import v2.1.2 — 多平台歌单迁移 · 网易云 / QQ音乐 / 汽水音乐 / 通用歌单工作台 (melune-ext/v1)
// 底层重写：整合 网易云源 v1.6.3 / QQ音乐 v1.4.2 / 汽水音乐 v1.4.2（Hayden Xue @HaydenXue, MIT）
// 的端侧登录、歌单直读、4 并发匹配导入与音源解析能力；另含智能链接路由、高清二维码相册保存与通用文本导入。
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

    async function matchToMeluneSong(track) {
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
            const hit = await matchToMeluneSong(pre.tracks[idx]).catch(() => null);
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
        if (!matchedSongs.length) throw new Error('未能匹配到弥音曲库曲目，请检查弥音登录态');
        const created = await ctx.kugou.createPlaylist(targetPlaylistName, false);
        const listId = created && (created.listId || created.id);
        if (!listId) throw new Error('创建云端歌单失败，请先登录弥音账号');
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
                      label: '复制歌单链接',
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
                      subtitle: `已同步 ${playlists.length} 个歌单 · 无损播流`,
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
                        subtitle: `已挂载 ${playlists.length} 个歌单 · 免登录直读`,
                        primaryAction: { label: '刷新', action: 'refreshPlaylists', loading: loadingPlaylists },
                        secondaryAction: { label: '管理', action: 'switchTab', payload: { value: 'connect' } },
                      }
                    : {
                        type: 'hero-banner',
                        compact: true,
                        tone: 'rose',
                        title: '网易云音源已就绪',
                        badge: '免登录可用',
                        subtitle: '链接 / UID 免登录 · VIP 无损',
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
                  subtitle: `UID ${auth.uid} · ${auth.vipType > 0 ? '黑胶 VIP 无损直听' : '已登录'}`,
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
                  subtitle: '官方网页登录防 -462 · 支持链接直读',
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
                        { id: 'ncmGoPublic', label: '打开该用户歌单', action: 'viewPublicPlaylists', variant: 'primary' },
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
                  title: '扫码登录（解锁 VIP 歌单）',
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
                          subtitle: '请用另一台手机扫码；也可点下方按钮把高清二维码保存到相册。',
                          actionLabel: '保存高清二维码到相册',
                          action: 'saveQr',
                        },
                        {
                          type: 'button-row',
                          buttons: [{ id: 'ncmRefreshQr', label: '刷新二维码', action: 'startQr', variant: 'secondary' }],
                        },
                      ]
                    : [
                        {
                          type: 'button-row',
                          buttons: [{ id: 'ncmGenQr', label: '生成登录二维码', action: 'startQr', variant: 'primary' }],
                        },
                      ],
                },
                {
                  type: 'collapsible',
                  id: 'ncmCookieFold',
                  title: '粘贴 Cookie 登录',
                  badge: '最稳定',
                  blocks: [
                    {
                      type: 'text-input',
                      id: 'ncmCookieInput',
                      label: 'MUSIC_U 或完整 Cookie',
                      placeholder: '粘贴 MUSIC_U 的值，或包含 MUSIC_U= 的整串 Cookie',
                      value: manualCookieInput,
                      action: 'loginWithCookie',
                      submitLabel: '验证登录',
                      clearable: true,
                      hint: '不会获取？展开下方「Cookie 获取教程」，跟着 6 步操作即可。',
                    },
                  ],
                },
                {
                  type: 'collapsible',
                  id: 'ncmCookieGuide',
                  title: 'Cookie 获取教程（电脑浏览器）',
                  badge: '详细步骤',
                  blocks: [
                    {
                      type: 'notice',
                      tone: 'info',
                      title: '第 1 步 · 先在浏览器登录',
                      text: '用电脑浏览器打开 music.163.com，点右上角「登录」，用手机网易云 App 扫码，或输入账号密码完成登录。',
                    },
                    {
                      type: 'notice',
                      tone: 'info',
                      title: '第 2 步 · 打开开发者工具',
                      text: '登录成功后按 F12（笔记本可试 Fn+F12，或在页面空白处右键选择「检查」），切到顶部的「Application / 应用」面板。',
                    },
                    {
                      type: 'notice',
                      tone: 'info',
                      title: '第 3 步 · 找到网易云 Cookie',
                      text: '左侧依次展开 Storage / 存储 → Cookies → https://music.163.com，右侧列表里显示的就是当前登录的全部 Cookie。',
                    },
                    {
                      type: 'notice',
                      tone: 'info',
                      title: '第 4 步 · 复制 MUSIC_U',
                      text: '在列表中找到名为 MUSIC_U 的一行，双击它的 Value（值）全选复制；只复制这一串值就可以登录。',
                    },
                    {
                      type: 'notice',
                      tone: 'info',
                      title: '第 5 步 · 或复制整串 Cookie',
                      text: '也可以切到「Network / 网络」，刷新页面后点任意一条 music.163.com 请求，在 Request Headers 里找到 Cookie:，复制冒号后面的整串内容。',
                    },
                    {
                      type: 'notice',
                      tone: 'success',
                      title: '第 6 步 · 回到插件粘贴',
                      text: '回到本页展开「粘贴 Cookie 登录」，把 MUSIC_U 值或整串 Cookie 粘进去，点「验证登录」。若提示无效，多半是 Cookie 已过期，请重新登录后再复制。',
                    },
                    {
                      type: 'notice',
                      tone: 'warning',
                      title: '安全提醒',
                      text: 'Cookie 相当于登录凭证，只粘贴到本插件即可，不要发给别人或公开截图。退出登录或在网页端退出后 Cookie 会失效，需要重新获取。',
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
                sub: '开启后，弥音灰歌或换源面板可自动检索网易云曲库',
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
                buttons: [{ id: 'ncmResetFp', label: '刷新设备指纹', action: 'resetDeviceId', variant: 'secondary' }],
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
        if (action === 'saveQr') {
          if (!qrState.url) {
            ctx.ui.toast('请先生成登录二维码');
            return;
          }
          await mliHandleQrSave(ctx, '网易云音乐', {
            text: qrState.url,
            fileName: `MELUNE_NETEASE_QR_${Date.now()}`,
            size: 1080,
          });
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

    async function resolveHostAudioUrl(bridgedSong, quality) {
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

    async function matchToMeluneSong(track) {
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
      // Seamless host-library match when playing out-of-the-box without custom qishui-api!
      let matchedHash = '';
      if (!resolvedUrl) {
        const hit = await matchToMeluneSong(target).catch(() => null);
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
            const hit = await matchToMeluneSong(tracks[idx]).catch(() => null);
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
        if (!matchedSongs.length) throw new Error('未能匹配到弥音曲库曲目，请检查弥音登录态');
        const created = await ctx.kugou.createPlaylist(targetName, false);
        const listId = created && (created.listId || created.id);
        if (!listId) throw new Error('创建云端歌单失败，请先登录弥音账号');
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
        // Seamless host-library bridge for zero-config Qishui playlist playback (avoids 30s preview trap!)
        const bridged = await matchToMeluneSong(song).catch(() => null);
        const bridgedStream = await resolveHostAudioUrl(bridged, quality);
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
          const hostSearchRes = await ctx.kugou.searchSongs(kw, page, pageSize).catch(() => ({ songs: [], total: 0 }));
          const songs = ((hostSearchRes && hostSearchRes.songs) || []).map((s) => ({
            ...s,
            sourcePluginId: 'melune-qishui-music',
            sourceTag: '汽水 · 弥音曲库',
          }));
          return { songs, total: Number((hostSearchRes && hostSearchRes.total) || songs.length) || songs.length };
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
                      subtitle: `已同步 ${userPlaylists.length} 个歌单 · 无损桥接`,
                      primaryAction: { label: '刷新', action: 'refreshUserPlaylists', loading: loadingUserPlaylists },
                      secondaryAction: { label: '账号', action: 'switchTab', payload: { value: 'connect' } },
                    }
                  : {
                      type: 'hero-banner',
                      compact: true,
                      tone: 'teal',
                      title: '汽水音乐已就绪',
                      badge: '免登录直解',
                      subtitle: '网页登录 / 分享链接直听',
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
                    subtitle: `已保存 ${savedPlaylists.length} 个分享歌单 · 可进详情删除`,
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
                subtitle: '粘贴分享链接解析 · 4 并发迁入弥音',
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
                    ? '汽水 VIP 已连接 · 个人歌单已同步 · 播放无损桥接'
                    : '已登录汽水账号 · 支持同步歌单与解析分享链接',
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
                  subtitle: '官方网页登录并自动回传凭证',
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
                      label: webLoginBusy ? '登录窗已打开…' : '抖音网页登录',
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
                title: hasCustomApi ? '已配置：Cookie / 扫码 / API' : '进阶：Cookie / 扫码 / API',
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
                    hint: '不会获取？展开下方「Cookie 获取教程」，跟着步骤操作即可。',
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
                          title: '实验性协议扫码',
                          statusText: qrState.statusText,
                          subtitle: '可点下方按钮保存高清二维码到相册。字节对非官方桌面端常触发 2046 滑块，命中时请改用分享链接或 Cookie。',
                          actionLabel: '保存高清二维码到相册',
                          action: 'saveQr',
                        },
                        {
                          type: 'button-row',
                          buttons: [{ id: 'qsRefreshQr', label: '刷新二维码', action: 'startQr', variant: 'secondary' }],
                        },
                      ]
                    : [
                        {
                          type: 'button-row',
                          buttons: [
                            { id: 'qsStartQr', label: '协议扫码', action: 'startQr', variant: 'secondary' },
                          ],
                        },
                      ]),
                ],
              },
              {
                type: 'collapsible',
                id: 'qsCookieGuide',
                title: 'Cookie 获取教程（电脑浏览器）',
                badge: '详细步骤',
                blocks: [
                  {
                    type: 'notice',
                    tone: 'info',
                    title: '第 1 步 · 先在浏览器登录抖音 / 汽水',
                    text: '用电脑浏览器打开 music.douyin.com（或 www.douyin.com），点右上角登录，用手机抖音扫码完成登录。',
                  },
                  {
                    type: 'notice',
                    tone: 'info',
                    title: '第 2 步 · 打开开发者工具',
                    text: '登录成功后按 F12（笔记本可试 Fn+F12，或在页面空白处右键选择「检查」），切到顶部的「Application / 应用」面板。',
                  },
                  {
                    type: 'notice',
                    tone: 'info',
                    title: '第 3 步 · 找到抖音 / 汽水 Cookie',
                    text: '左侧依次展开 Storage / 存储 → Cookies，分别点开 https://music.douyin.com、https://www.douyin.com、https://www.qishui.com，看哪个域名下存有 sessionid。',
                  },
                  {
                    type: 'notice',
                    tone: 'info',
                    title: '第 4 步 · 复制 sessionid',
                    text: '找到名为 sessionid 的一行，双击它的 Value（值）全选复制；只有 sessionid_ss 或 sid_tt 时也可以复制。若使用 Cookie-Editor 等扩展，导出 JSON 数组后可直接粘贴，插件会自动识别。',
                  },
                  {
                    type: 'notice',
                    tone: 'info',
                    title: '第 5 步 · 或复制整串 Cookie',
                    text: '切到「Network / 网络」，刷新页面后点任意一条 douyin.com 或 qishui.com 请求，在 Request Headers 里找到 Cookie:，复制冒号后面含 sessionid 的整串内容。',
                  },
                  {
                    type: 'notice',
                    tone: 'success',
                    title: '第 6 步 · 回到插件粘贴',
                    text: '回到本页展开「进阶：Cookie / 扫码 / API」，把整串 Cookie、sessionid 值或 JSON 导出粘到「汽水 Cookie 或裸 sessionid」输入框，点「校验并同步」。',
                  },
                  {
                    type: 'notice',
                    tone: 'warning',
                    title: '第 7 步 · 校验未通过怎么办',
                    text: '抖音网页登录态与汽水接口（api.qishui.com）的鉴权域不一定互通，提示未通过不一定是步骤错了。优先点上方「抖音网页登录」，或直接粘贴汽水歌单分享链接；如仍要用 Cookie，需要从已登录的汽水桌面端抓取含 api.qishui.com 作用域的 sessionid。',
                  },
                  {
                    type: 'notice',
                    tone: 'warning',
                    title: '安全提醒',
                    text: 'Cookie 相当于登录凭证，只粘贴到本插件即可，不要发给别人或公开截图。在网页端退出登录后 Cookie 会失效，需要重新获取。',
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
                      buttons: [{ id: 'qsClearApi', label: '断开并恢复本地', action: 'clearCustomApi', variant: 'secondary' }],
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
        if (action === 'saveQr') {
          if (!qrState.value && !qrState.imageUrl) {
            ctx.ui.toast('请先生成登录二维码');
            return;
          }
          await mliHandleQrSave(ctx, '汽水音乐', {
            text: qrState.value || '',
            imageUrl: qrState.imageUrl || '',
            fileName: `MELUNE_QISHUI_QR_${Date.now()}`,
            size: 1080,
          });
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
      if (c === 20272 || c === 20274) return `账号绑定状态异常 (${c})，请先在 QQ 音乐官方 App 确认账号绑定`;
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
        throw new Error('QQ 互联授权回调未返回 code，请重新扫码或改用微信登录');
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
          url: `https://ssl.ptlogin2.qq.com/ptqrshow?appid=716027609&e=2&l=M&s=8&d=220&v=4&t=${Math.random()}&daid=383&pt_3rd_aid=100497308`,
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

    async function resolveHostAudioUrl(bridgedSong, quality) {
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

    async function matchToMeluneSong(track) {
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
      // honors source priority first and cleanly falls back to QQ direct / host-library bridge.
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
            const hit = await matchToMeluneSong(tracks[idx]).catch(() => null);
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
        if (!matchedSongs.length) throw new Error('未能匹配到弥音曲库曲目，请检查弥音登录态');
        const created = await ctx.kugou.createPlaylist(targetName, false);
        const listId = created && (created.listId || created.id);
        if (!listId) throw new Error('创建云端歌单失败，请先登录弥音账号');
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
          // Seamless host-library bridge when user plays a VIP QQ track without QQ login
          const bridged = await matchToMeluneSong(song).catch(() => null);
          const bridgedStream = await resolveHostAudioUrl(bridged, quality);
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
                      label: '复制歌单链接',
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
                      subtitle: `已同步 ${userPlaylists.length} 个歌单 · 无损 vkey 播流`,
                      primaryAction: { label: '刷新', action: 'refreshUserPlaylists', loading: loadingUserPlaylists },
                      secondaryAction: { label: '账号', action: 'switchTab', payload: { value: 'connect' } },
                    }
                  : {
                      type: 'hero-banner',
                      compact: true,
                      tone: 'emerald',
                      title: 'QQ 音乐音源已就绪',
                      badge: '免登录直听',
                      subtitle: '微信 / QQ 扫码解锁红心与绿钻',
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
                  subtitle: `${auth.loginType === 1 ? '微信授权' : 'QQ 授权'} · UIN ${auth.uin}`,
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
                  subtitle: '微信 / QQ 扫码 · 网页登录 · 链接直读',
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
                          (qrState.channel === 'wx'
                            ? '打开微信扫一扫完成授权，自动同步个人歌单与直连音源。'
                            : '打开手机 QQ 扫一扫确认授权，自动换取 QQ 音乐凭证。') + ' 下方可保存高清二维码到相册。',
                        actionLabel: '保存高清二维码到相册',
                        action: 'saveQr',
                      },
                      {
                        type: 'button-row',
                        buttons: [
                          {
                            id: 'qqRefreshQr',
                            label: '刷新二维码',
                            action: qrState.channel === 'wx' ? 'startWxQr' : 'startQqQr',
                            variant: 'secondary',
                          },
                        ],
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
                  ],
                },
                {
                  type: 'button-row',
                  buttons: [
                    {
                      id: 'qqWebLogin',
                      label: webLoginBusy ? '正在打开网页…' : '官方网页登录',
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
              {
                type: 'collapsible',
                id: 'qqCookieFold',
                title: loggedIn ? '更新 Cookie 凭证' : '粘贴 Cookie 登录',
                badge: '最稳定',
                blocks: [
                  {
                    type: 'text-input',
                    id: 'qqCookieInput',
                    label: '粘贴 y.qq.com 完整 Cookie',
                    placeholder: '需同时包含 uin 与 qqmusic_key（或 qm_keyst），直接粘贴整串 Cookie',
                    value: cookieInput,
                    action: 'loginWithCookie',
                    submitLabel: '保存并同步',
                    clearable: true,
                    hint: '不会获取？展开下方「Cookie 获取教程」，跟着 6 步操作即可。',
                  },
                ],
              },
              {
                type: 'collapsible',
                id: 'qqCookieGuide',
                title: 'Cookie 获取教程（电脑浏览器）',
                badge: '详细步骤',
                blocks: [
                  {
                    type: 'notice',
                    tone: 'info',
                    title: '第 1 步 · 先在浏览器登录',
                    text: '用电脑浏览器打开 y.qq.com，点右上角「登录」，用微信或手机 QQ 扫码完成登录。',
                  },
                  {
                    type: 'notice',
                    tone: 'info',
                    title: '第 2 步 · 打开开发者工具',
                    text: '登录成功后按 F12（笔记本可试 Fn+F12，或在页面空白处右键选择「检查」），切到顶部的「Application / 应用」面板。',
                  },
                  {
                    type: 'notice',
                    tone: 'info',
                    title: '第 3 步 · 找到 QQ 音乐 Cookie',
                    text: '左侧依次展开 Storage / 存储 → Cookies → https://y.qq.com，右侧列表里显示的就是当前登录 Cookie。',
                  },
                  {
                    type: 'notice',
                    tone: 'info',
                    title: '第 4 步 · 认清两个关键字段',
                    text: '列表里必须有 uin（也可能是 p_uin 或 qqmusic_uin，值以 o 开头）和 qqmusic_key（也可能是 qm_keyst）。插件靠这两个字段校验登录，缺一不可。',
                  },
                  {
                    type: 'notice',
                    tone: 'info',
                    title: '第 5 步 · 复制整串 Cookie',
                    text: '切到「Network / 网络」，刷新页面后点任意一条 y.qq.com 请求，在 Request Headers 里找到 Cookie:，复制冒号后面的整串内容（整串最稳妥，不要只复制一个字段）。',
                  },
                  {
                    type: 'notice',
                    tone: 'success',
                    title: '第 6 步 · 回到插件粘贴',
                    text: '回到本页展开「粘贴 Cookie 登录」（已登录时为「更新 Cookie 凭证」），粘贴整串 Cookie 后点「保存并同步」。若提示缺少 uin 或 qqmusic_key，请重新登录并确认复制的是 y.qq.com 域名下的 Cookie。',
                  },
                  {
                    type: 'notice',
                    tone: 'warning',
                    title: '安全提醒',
                    text: 'Cookie 相当于登录凭证，只粘贴到本插件即可，不要发给别人或公开截图。在网页端退出登录后 Cookie 会失效，需要重新获取。',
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
                sub: '开启后，弥音灰歌或换源面板可自动调用 QQ 音乐曲库匹配与播流',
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
        if (action === 'saveQr') {
          if (!qrState.imageUrl) {
            ctx.ui.toast('请先生成登录二维码');
            return;
          }
          await mliHandleQrSave(ctx, 'QQ 音乐', {
            imageUrl: qrState.imageUrl,
            fileName: `MELUNE_QQ_QR_${qrState.channel || 'scan'}_${Date.now()}`,
            size: 1080,
          });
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



// ===== 高清二维码离线编码与相册保存（共享） =====
// qrcode-generator v1.4.4 · MIT · Copyright (c) 2009 Kazuhiko Arase
const mliQrFactory = (function () {
    // qrcode-generator v1.4.4 · MIT · Copyright (c) 2009 Kazuhiko Arase
  var qrcode=function(){var t=function(t,r){var e=t,n=g[r],o=null,i=0,a=null,u=[],f={},c=function(t,r){o=function(t){for(var r=new Array(t),e=0;e<t;e+=1){r[e]=new Array(t);for(var n=0;n<t;n+=1)r[e][n]=null}return r}(i=4*e+17),l(0,0),l(i-7,0),l(0,i-7),s(),h(),d(t,r),e>=7&&v(t),null==a&&(a=p(e,n,u)),w(a,r)},l=function(t,r){for(var e=-1;e<=7;e+=1)if(!(t+e<=-1||i<=t+e))for(var n=-1;n<=7;n+=1)r+n<=-1||i<=r+n||(o[t+e][r+n]=0<=e&&e<=6&&(0==n||6==n)||0<=n&&n<=6&&(0==e||6==e)||2<=e&&e<=4&&2<=n&&n<=4)},h=function(){for(var t=8;t<i-8;t+=1)null==o[t][6]&&(o[t][6]=t%2==0);for(var r=8;r<i-8;r+=1)null==o[6][r]&&(o[6][r]=r%2==0)},s=function(){for(var t=B.getPatternPosition(e),r=0;r<t.length;r+=1)for(var n=0;n<t.length;n+=1){var i=t[r],a=t[n];if(null==o[i][a])for(var u=-2;u<=2;u+=1)for(var f=-2;f<=2;f+=1)o[i+u][a+f]=-2==u||2==u||-2==f||2==f||0==u&&0==f}},v=function(t){for(var r=B.getBCHTypeNumber(e),n=0;n<18;n+=1){var a=!t&&1==(r>>n&1);o[Math.floor(n/3)][n%3+i-8-3]=a}for(n=0;n<18;n+=1){a=!t&&1==(r>>n&1);o[n%3+i-8-3][Math.floor(n/3)]=a}},d=function(t,r){for(var e=n<<3|r,a=B.getBCHTypeInfo(e),u=0;u<15;u+=1){var f=!t&&1==(a>>u&1);u<6?o[u][8]=f:u<8?o[u+1][8]=f:o[i-15+u][8]=f}for(u=0;u<15;u+=1){f=!t&&1==(a>>u&1);u<8?o[8][i-u-1]=f:u<9?o[8][15-u-1+1]=f:o[8][15-u-1]=f}o[i-8][8]=!t},w=function(t,r){for(var e=-1,n=i-1,a=7,u=0,f=B.getMaskFunction(r),c=i-1;c>0;c-=2)for(6==c&&(c-=1);;){for(var g=0;g<2;g+=1)if(null==o[n][c-g]){var l=!1;u<t.length&&(l=1==(t[u]>>>a&1)),f(n,c-g)&&(l=!l),o[n][c-g]=l,-1==(a-=1)&&(u+=1,a=7)}if((n+=e)<0||i<=n){n-=e,e=-e;break}}},p=function(t,r,e){for(var n=A.getRSBlocks(t,r),o=b(),i=0;i<e.length;i+=1){var a=e[i];o.put(a.getMode(),4),o.put(a.getLength(),B.getLengthInBits(a.getMode(),t)),a.write(o)}var u=0;for(i=0;i<n.length;i+=1)u+=n[i].dataCount;if(o.getLengthInBits()>8*u)throw"code length overflow. ("+o.getLengthInBits()+">"+8*u+")";for(o.getLengthInBits()+4<=8*u&&o.put(0,4);o.getLengthInBits()%8!=0;)o.putBit(!1);for(;!(o.getLengthInBits()>=8*u||(o.put(236,8),o.getLengthInBits()>=8*u));)o.put(17,8);return function(t,r){for(var e=0,n=0,o=0,i=new Array(r.length),a=new Array(r.length),u=0;u<r.length;u+=1){var f=r[u].dataCount,c=r[u].totalCount-f;n=Math.max(n,f),o=Math.max(o,c),i[u]=new Array(f);for(var g=0;g<i[u].length;g+=1)i[u][g]=255&t.getBuffer()[g+e];e+=f;var l=B.getErrorCorrectPolynomial(c),h=k(i[u],l.getLength()-1).mod(l);for(a[u]=new Array(l.getLength()-1),g=0;g<a[u].length;g+=1){var s=g+h.getLength()-a[u].length;a[u][g]=s>=0?h.getAt(s):0}}var v=0;for(g=0;g<r.length;g+=1)v+=r[g].totalCount;var d=new Array(v),w=0;for(g=0;g<n;g+=1)for(u=0;u<r.length;u+=1)g<i[u].length&&(d[w]=i[u][g],w+=1);for(g=0;g<o;g+=1)for(u=0;u<r.length;u+=1)g<a[u].length&&(d[w]=a[u][g],w+=1);return d}(o,n)};f.addData=function(t,r){var e=null;switch(r=r||"Byte"){case"Numeric":e=M(t);break;case"Alphanumeric":e=x(t);break;case"Byte":e=m(t);break;case"Kanji":e=L(t);break;default:throw"mode:"+r}u.push(e),a=null},f.isDark=function(t,r){if(t<0||i<=t||r<0||i<=r)throw t+","+r;return o[t][r]},f.getModuleCount=function(){return i},f.make=function(){if(e<1){for(var t=1;t<40;t++){for(var r=A.getRSBlocks(t,n),o=b(),i=0;i<u.length;i++){var a=u[i];o.put(a.getMode(),4),o.put(a.getLength(),B.getLengthInBits(a.getMode(),t)),a.write(o)}var g=0;for(i=0;i<r.length;i++)g+=r[i].dataCount;if(o.getLengthInBits()<=8*g)break}e=t}c(!1,function(){for(var t=0,r=0,e=0;e<8;e+=1){c(!0,e);var n=B.getLostPoint(f);(0==e||t>n)&&(t=n,r=e)}return r}())},f.createTableTag=function(t,r){t=t||2;var e="";e+='<table style="',e+=" border-width: 0px; border-style: none;",e+=" border-collapse: collapse;",e+=" padding: 0px; margin: "+(r=void 0===r?4*t:r)+"px;",e+='">',e+="<tbody>";for(var n=0;n<f.getModuleCount();n+=1){e+="<tr>";for(var o=0;o<f.getModuleCount();o+=1)e+='<td style="',e+=" border-width: 0px; border-style: none;",e+=" border-collapse: collapse;",e+=" padding: 0px; margin: 0px;",e+=" width: "+t+"px;",e+=" height: "+t+"px;",e+=" background-color: ",e+=f.isDark(n,o)?"#000000":"#ffffff",e+=";",e+='"/>';e+="</tr>"}return e+="</tbody>",e+="</table>"},f.createSvgTag=function(t,r,e,n){var o={};"object"==typeof arguments[0]&&(t=(o=arguments[0]).cellSize,r=o.margin,e=o.alt,n=o.title),t=t||2,r=void 0===r?4*t:r,(e="string"==typeof e?{text:e}:e||{}).text=e.text||null,e.id=e.text?e.id||"qrcode-description":null,(n="string"==typeof n?{text:n}:n||{}).text=n.text||null,n.id=n.text?n.id||"qrcode-title":null;var i,a,u,c,g=f.getModuleCount()*t+2*r,l="";for(c="l"+t+",0 0,"+t+" -"+t+",0 0,-"+t+"z ",l+='<svg version="1.1" xmlns="http://www.w3.org/2000/svg"',l+=o.scalable?"":' width="'+g+'px" height="'+g+'px"',l+=' viewBox="0 0 '+g+" "+g+'" ',l+=' preserveAspectRatio="xMinYMin meet"',l+=n.text||e.text?' role="img" aria-labelledby="'+y([n.id,e.id].join(" ").trim())+'"':"",l+=">",l+=n.text?'<title id="'+y(n.id)+'">'+y(n.text)+"</title>":"",l+=e.text?'<description id="'+y(e.id)+'">'+y(e.text)+"</description>":"",l+='<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>',l+='<path d="',a=0;a<f.getModuleCount();a+=1)for(u=a*t+r,i=0;i<f.getModuleCount();i+=1)f.isDark(a,i)&&(l+="M"+(i*t+r)+","+u+c);return l+='" stroke="transparent" fill="black"/>',l+="</svg>"},f.createDataURL=function(t,r){t=t||2,r=void 0===r?4*t:r;var e=f.getModuleCount()*t+2*r,n=r,o=e-r;return I(e,e,function(r,e){if(n<=r&&r<o&&n<=e&&e<o){var i=Math.floor((r-n)/t),a=Math.floor((e-n)/t);return f.isDark(a,i)?0:1}return 1})},f.createImgTag=function(t,r,e){t=t||2,r=void 0===r?4*t:r;var n=f.getModuleCount()*t+2*r,o="";return o+="<img",o+=' src="',o+=f.createDataURL(t,r),o+='"',o+=' width="',o+=n,o+='"',o+=' height="',o+=n,o+='"',e&&(o+=' alt="',o+=y(e),o+='"'),o+="/>"};var y=function(t){for(var r="",e=0;e<t.length;e+=1){var n=t.charAt(e);switch(n){case"<":r+="&lt;";break;case">":r+="&gt;";break;case"&":r+="&amp;";break;case'"':r+="&quot;";break;default:r+=n}}return r};return f.createASCII=function(t,r){if((t=t||1)<2)return function(t){t=void 0===t?2:t;var r,e,n,o,i,a=1*f.getModuleCount()+2*t,u=t,c=a-t,g={"██":"█","█ ":"▀"," █":"▄","  ":" "},l={"██":"▀","█ ":"▀"," █":" ","  ":" "},h="";for(r=0;r<a;r+=2){for(n=Math.floor((r-u)/1),o=Math.floor((r+1-u)/1),e=0;e<a;e+=1)i="█",u<=e&&e<c&&u<=r&&r<c&&f.isDark(n,Math.floor((e-u)/1))&&(i=" "),u<=e&&e<c&&u<=r+1&&r+1<c&&f.isDark(o,Math.floor((e-u)/1))?i+=" ":i+="█",h+=t<1&&r+1>=c?l[i]:g[i];h+="\n"}return a%2&&t>0?h.substring(0,h.length-a-1)+Array(a+1).join("▀"):h.substring(0,h.length-1)}(r);t-=1,r=void 0===r?2*t:r;var e,n,o,i,a=f.getModuleCount()*t+2*r,u=r,c=a-r,g=Array(t+1).join("██"),l=Array(t+1).join("  "),h="",s="";for(e=0;e<a;e+=1){for(o=Math.floor((e-u)/t),s="",n=0;n<a;n+=1)i=1,u<=n&&n<c&&u<=e&&e<c&&f.isDark(o,Math.floor((n-u)/t))&&(i=0),s+=i?g:l;for(o=0;o<t;o+=1)h+=s+"\n"}return h.substring(0,h.length-1)},f.renderTo2dContext=function(t,r){r=r||2;for(var e=f.getModuleCount(),n=0;n<e;n++)for(var o=0;o<e;o++)t.fillStyle=f.isDark(n,o)?"black":"white",t.fillRect(o*r,n*r,r,r)},f};t.stringToBytes=(t.stringToBytesFuncs={default:function(t){for(var r=[],e=0;e<t.length;e+=1){var n=t.charCodeAt(e);r.push(255&n)}return r}}).default,t.createStringToBytes=function(t,r){var e=function(){for(var e=S(t),n=function(){var t=e.read();if(-1==t)throw"eof";return t},o=0,i={};;){var a=e.read();if(-1==a)break;var u=n(),f=n()<<8|n();i[String.fromCharCode(a<<8|u)]=f,o+=1}if(o!=r)throw o+" != "+r;return i}(),n="?".charCodeAt(0);return function(t){for(var r=[],o=0;o<t.length;o+=1){var i=t.charCodeAt(o);if(i<128)r.push(i);else{var a=e[t.charAt(o)];"number"==typeof a?(255&a)==a?r.push(a):(r.push(a>>>8),r.push(255&a)):r.push(n)}}return r}};var r,e,n,o,i,a=1,u=2,f=4,c=8,g={L:1,M:0,Q:3,H:2},l=0,h=1,s=2,v=3,d=4,w=5,p=6,y=7,B=(r=[[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50],[6,30,54],[6,32,58],[6,34,62],[6,26,46,66],[6,26,48,70],[6,26,50,74],[6,30,54,78],[6,30,56,82],[6,30,58,86],[6,34,62,90],[6,28,50,72,94],[6,26,50,74,98],[6,30,54,78,102],[6,28,54,80,106],[6,32,58,84,110],[6,30,58,86,114],[6,34,62,90,118],[6,26,50,74,98,122],[6,30,54,78,102,126],[6,26,52,78,104,130],[6,30,56,82,108,134],[6,34,60,86,112,138],[6,30,58,86,114,142],[6,34,62,90,118,146],[6,30,54,78,102,126,150],[6,24,50,76,102,128,154],[6,28,54,80,106,132,158],[6,32,58,84,110,136,162],[6,26,54,82,110,138,166],[6,30,58,86,114,142,170]],e=1335,n=7973,i=function(t){for(var r=0;0!=t;)r+=1,t>>>=1;return r},(o={}).getBCHTypeInfo=function(t){for(var r=t<<10;i(r)-i(e)>=0;)r^=e<<i(r)-i(e);return 21522^(t<<10|r)},o.getBCHTypeNumber=function(t){for(var r=t<<12;i(r)-i(n)>=0;)r^=n<<i(r)-i(n);return t<<12|r},o.getPatternPosition=function(t){return r[t-1]},o.getMaskFunction=function(t){switch(t){case l:return function(t,r){return(t+r)%2==0};case h:return function(t,r){return t%2==0};case s:return function(t,r){return r%3==0};case v:return function(t,r){return(t+r)%3==0};case d:return function(t,r){return(Math.floor(t/2)+Math.floor(r/3))%2==0};case w:return function(t,r){return t*r%2+t*r%3==0};case p:return function(t,r){return(t*r%2+t*r%3)%2==0};case y:return function(t,r){return(t*r%3+(t+r)%2)%2==0};default:throw"bad maskPattern:"+t}},o.getErrorCorrectPolynomial=function(t){for(var r=k([1],0),e=0;e<t;e+=1)r=r.multiply(k([1,C.gexp(e)],0));return r},o.getLengthInBits=function(t,r){if(1<=r&&r<10)switch(t){case a:return 10;case u:return 9;case f:case c:return 8;default:throw"mode:"+t}else if(r<27)switch(t){case a:return 12;case u:return 11;case f:return 16;case c:return 10;default:throw"mode:"+t}else{if(!(r<41))throw"type:"+r;switch(t){case a:return 14;case u:return 13;case f:return 16;case c:return 12;default:throw"mode:"+t}}},o.getLostPoint=function(t){for(var r=t.getModuleCount(),e=0,n=0;n<r;n+=1)for(var o=0;o<r;o+=1){for(var i=0,a=t.isDark(n,o),u=-1;u<=1;u+=1)if(!(n+u<0||r<=n+u))for(var f=-1;f<=1;f+=1)o+f<0||r<=o+f||0==u&&0==f||a==t.isDark(n+u,o+f)&&(i+=1);i>5&&(e+=3+i-5)}for(n=0;n<r-1;n+=1)for(o=0;o<r-1;o+=1){var c=0;t.isDark(n,o)&&(c+=1),t.isDark(n+1,o)&&(c+=1),t.isDark(n,o+1)&&(c+=1),t.isDark(n+1,o+1)&&(c+=1),0!=c&&4!=c||(e+=3)}for(n=0;n<r;n+=1)for(o=0;o<r-6;o+=1)t.isDark(n,o)&&!t.isDark(n,o+1)&&t.isDark(n,o+2)&&t.isDark(n,o+3)&&t.isDark(n,o+4)&&!t.isDark(n,o+5)&&t.isDark(n,o+6)&&(e+=40);for(o=0;o<r;o+=1)for(n=0;n<r-6;n+=1)t.isDark(n,o)&&!t.isDark(n+1,o)&&t.isDark(n+2,o)&&t.isDark(n+3,o)&&t.isDark(n+4,o)&&!t.isDark(n+5,o)&&t.isDark(n+6,o)&&(e+=40);var g=0;for(o=0;o<r;o+=1)for(n=0;n<r;n+=1)t.isDark(n,o)&&(g+=1);return e+=Math.abs(100*g/r/r-50)/5*10},o),C=function(){for(var t=new Array(256),r=new Array(256),e=0;e<8;e+=1)t[e]=1<<e;for(e=8;e<256;e+=1)t[e]=t[e-4]^t[e-5]^t[e-6]^t[e-8];for(e=0;e<255;e+=1)r[t[e]]=e;var n={glog:function(t){if(t<1)throw"glog("+t+")";return r[t]},gexp:function(r){for(;r<0;)r+=255;for(;r>=256;)r-=255;return t[r]}};return n}();function k(t,r){if(void 0===t.length)throw t.length+"/"+r;var e=function(){for(var e=0;e<t.length&&0==t[e];)e+=1;for(var n=new Array(t.length-e+r),o=0;o<t.length-e;o+=1)n[o]=t[o+e];return n}(),n={getAt:function(t){return e[t]},getLength:function(){return e.length},multiply:function(t){for(var r=new Array(n.getLength()+t.getLength()-1),e=0;e<n.getLength();e+=1)for(var o=0;o<t.getLength();o+=1)r[e+o]^=C.gexp(C.glog(n.getAt(e))+C.glog(t.getAt(o)));return k(r,0)},mod:function(t){if(n.getLength()-t.getLength()<0)return n;for(var r=C.glog(n.getAt(0))-C.glog(t.getAt(0)),e=new Array(n.getLength()),o=0;o<n.getLength();o+=1)e[o]=n.getAt(o);for(o=0;o<t.getLength();o+=1)e[o]^=C.gexp(C.glog(t.getAt(o))+r);return k(e,0).mod(t)}};return n}var A=function(){var t=[[1,26,19],[1,26,16],[1,26,13],[1,26,9],[1,44,34],[1,44,28],[1,44,22],[1,44,16],[1,70,55],[1,70,44],[2,35,17],[2,35,13],[1,100,80],[2,50,32],[2,50,24],[4,25,9],[1,134,108],[2,67,43],[2,33,15,2,34,16],[2,33,11,2,34,12],[2,86,68],[4,43,27],[4,43,19],[4,43,15],[2,98,78],[4,49,31],[2,32,14,4,33,15],[4,39,13,1,40,14],[2,121,97],[2,60,38,2,61,39],[4,40,18,2,41,19],[4,40,14,2,41,15],[2,146,116],[3,58,36,2,59,37],[4,36,16,4,37,17],[4,36,12,4,37,13],[2,86,68,2,87,69],[4,69,43,1,70,44],[6,43,19,2,44,20],[6,43,15,2,44,16],[4,101,81],[1,80,50,4,81,51],[4,50,22,4,51,23],[3,36,12,8,37,13],[2,116,92,2,117,93],[6,58,36,2,59,37],[4,46,20,6,47,21],[7,42,14,4,43,15],[4,133,107],[8,59,37,1,60,38],[8,44,20,4,45,21],[12,33,11,4,34,12],[3,145,115,1,146,116],[4,64,40,5,65,41],[11,36,16,5,37,17],[11,36,12,5,37,13],[5,109,87,1,110,88],[5,65,41,5,66,42],[5,54,24,7,55,25],[11,36,12,7,37,13],[5,122,98,1,123,99],[7,73,45,3,74,46],[15,43,19,2,44,20],[3,45,15,13,46,16],[1,135,107,5,136,108],[10,74,46,1,75,47],[1,50,22,15,51,23],[2,42,14,17,43,15],[5,150,120,1,151,121],[9,69,43,4,70,44],[17,50,22,1,51,23],[2,42,14,19,43,15],[3,141,113,4,142,114],[3,70,44,11,71,45],[17,47,21,4,48,22],[9,39,13,16,40,14],[3,135,107,5,136,108],[3,67,41,13,68,42],[15,54,24,5,55,25],[15,43,15,10,44,16],[4,144,116,4,145,117],[17,68,42],[17,50,22,6,51,23],[19,46,16,6,47,17],[2,139,111,7,140,112],[17,74,46],[7,54,24,16,55,25],[34,37,13],[4,151,121,5,152,122],[4,75,47,14,76,48],[11,54,24,14,55,25],[16,45,15,14,46,16],[6,147,117,4,148,118],[6,73,45,14,74,46],[11,54,24,16,55,25],[30,46,16,2,47,17],[8,132,106,4,133,107],[8,75,47,13,76,48],[7,54,24,22,55,25],[22,45,15,13,46,16],[10,142,114,2,143,115],[19,74,46,4,75,47],[28,50,22,6,51,23],[33,46,16,4,47,17],[8,152,122,4,153,123],[22,73,45,3,74,46],[8,53,23,26,54,24],[12,45,15,28,46,16],[3,147,117,10,148,118],[3,73,45,23,74,46],[4,54,24,31,55,25],[11,45,15,31,46,16],[7,146,116,7,147,117],[21,73,45,7,74,46],[1,53,23,37,54,24],[19,45,15,26,46,16],[5,145,115,10,146,116],[19,75,47,10,76,48],[15,54,24,25,55,25],[23,45,15,25,46,16],[13,145,115,3,146,116],[2,74,46,29,75,47],[42,54,24,1,55,25],[23,45,15,28,46,16],[17,145,115],[10,74,46,23,75,47],[10,54,24,35,55,25],[19,45,15,35,46,16],[17,145,115,1,146,116],[14,74,46,21,75,47],[29,54,24,19,55,25],[11,45,15,46,46,16],[13,145,115,6,146,116],[14,74,46,23,75,47],[44,54,24,7,55,25],[59,46,16,1,47,17],[12,151,121,7,152,122],[12,75,47,26,76,48],[39,54,24,14,55,25],[22,45,15,41,46,16],[6,151,121,14,152,122],[6,75,47,34,76,48],[46,54,24,10,55,25],[2,45,15,64,46,16],[17,152,122,4,153,123],[29,74,46,14,75,47],[49,54,24,10,55,25],[24,45,15,46,46,16],[4,152,122,18,153,123],[13,74,46,32,75,47],[48,54,24,14,55,25],[42,45,15,32,46,16],[20,147,117,4,148,118],[40,75,47,7,76,48],[43,54,24,22,55,25],[10,45,15,67,46,16],[19,148,118,6,149,119],[18,75,47,31,76,48],[34,54,24,34,55,25],[20,45,15,61,46,16]],r=function(t,r){var e={};return e.totalCount=t,e.dataCount=r,e},e={};return e.getRSBlocks=function(e,n){var o=function(r,e){switch(e){case g.L:return t[4*(r-1)+0];case g.M:return t[4*(r-1)+1];case g.Q:return t[4*(r-1)+2];case g.H:return t[4*(r-1)+3];default:return}}(e,n);if(void 0===o)throw"bad rs block @ typeNumber:"+e+"/errorCorrectionLevel:"+n;for(var i=o.length/3,a=[],u=0;u<i;u+=1)for(var f=o[3*u+0],c=o[3*u+1],l=o[3*u+2],h=0;h<f;h+=1)a.push(r(c,l));return a},e}(),b=function(){var t=[],r=0,e={getBuffer:function(){return t},getAt:function(r){var e=Math.floor(r/8);return 1==(t[e]>>>7-r%8&1)},put:function(t,r){for(var n=0;n<r;n+=1)e.putBit(1==(t>>>r-n-1&1))},getLengthInBits:function(){return r},putBit:function(e){var n=Math.floor(r/8);t.length<=n&&t.push(0),e&&(t[n]|=128>>>r%8),r+=1}};return e},M=function(t){var r=a,e=t,n={getMode:function(){return r},getLength:function(t){return e.length},write:function(t){for(var r=e,n=0;n+2<r.length;)t.put(o(r.substring(n,n+3)),10),n+=3;n<r.length&&(r.length-n==1?t.put(o(r.substring(n,n+1)),4):r.length-n==2&&t.put(o(r.substring(n,n+2)),7))}},o=function(t){for(var r=0,e=0;e<t.length;e+=1)r=10*r+i(t.charAt(e));return r},i=function(t){if("0"<=t&&t<="9")return t.charCodeAt(0)-"0".charCodeAt(0);throw"illegal char :"+t};return n},x=function(t){var r=u,e=t,n={getMode:function(){return r},getLength:function(t){return e.length},write:function(t){for(var r=e,n=0;n+1<r.length;)t.put(45*o(r.charAt(n))+o(r.charAt(n+1)),11),n+=2;n<r.length&&t.put(o(r.charAt(n)),6)}},o=function(t){if("0"<=t&&t<="9")return t.charCodeAt(0)-"0".charCodeAt(0);if("A"<=t&&t<="Z")return t.charCodeAt(0)-"A".charCodeAt(0)+10;switch(t){case" ":return 36;case"$":return 37;case"%":return 38;case"*":return 39;case"+":return 40;case"-":return 41;case".":return 42;case"/":return 43;case":":return 44;default:throw"illegal char :"+t}};return n},m=function(r){var e=f,n=t.stringToBytes(r),o={getMode:function(){return e},getLength:function(t){return n.length},write:function(t){for(var r=0;r<n.length;r+=1)t.put(n[r],8)}};return o},L=function(r){var e=c,n=t.stringToBytesFuncs.SJIS;if(!n)throw"sjis not supported.";!function(){var t=n("友");if(2!=t.length||38726!=(t[0]<<8|t[1]))throw"sjis not supported."}();var o=n(r),i={getMode:function(){return e},getLength:function(t){return~~(o.length/2)},write:function(t){for(var r=o,e=0;e+1<r.length;){var n=(255&r[e])<<8|255&r[e+1];if(33088<=n&&n<=40956)n-=33088;else{if(!(57408<=n&&n<=60351))throw"illegal char at "+(e+1)+"/"+n;n-=49472}n=192*(n>>>8&255)+(255&n),t.put(n,13),e+=2}if(e<r.length)throw"illegal char at "+(e+1)}};return i},D=function(){var t=[],r={writeByte:function(r){t.push(255&r)},writeShort:function(t){r.writeByte(t),r.writeByte(t>>>8)},writeBytes:function(t,e,n){e=e||0,n=n||t.length;for(var o=0;o<n;o+=1)r.writeByte(t[o+e])},writeString:function(t){for(var e=0;e<t.length;e+=1)r.writeByte(t.charCodeAt(e))},toByteArray:function(){return t},toString:function(){var r="";r+="[";for(var e=0;e<t.length;e+=1)e>0&&(r+=","),r+=t[e];return r+="]"}};return r},S=function(t){var r=t,e=0,n=0,o=0,i={read:function(){for(;o<8;){if(e>=r.length){if(0==o)return-1;throw"unexpected end of file./"+o}var t=r.charAt(e);if(e+=1,"="==t)return o=0,-1;t.match(/^\s$/)||(n=n<<6|a(t.charCodeAt(0)),o+=6)}var i=n>>>o-8&255;return o-=8,i}},a=function(t){if(65<=t&&t<=90)return t-65;if(97<=t&&t<=122)return t-97+26;if(48<=t&&t<=57)return t-48+52;if(43==t)return 62;if(47==t)return 63;throw"c:"+t};return i},I=function(t,r,e){for(var n=function(t,r){var e=t,n=r,o=new Array(t*r),i={setPixel:function(t,r,n){o[r*e+t]=n},write:function(t){t.writeString("GIF87a"),t.writeShort(e),t.writeShort(n),t.writeByte(128),t.writeByte(0),t.writeByte(0),t.writeByte(0),t.writeByte(0),t.writeByte(0),t.writeByte(255),t.writeByte(255),t.writeByte(255),t.writeString(","),t.writeShort(0),t.writeShort(0),t.writeShort(e),t.writeShort(n),t.writeByte(0);var r=a(2);t.writeByte(2);for(var o=0;r.length-o>255;)t.writeByte(255),t.writeBytes(r,o,255),o+=255;t.writeByte(r.length-o),t.writeBytes(r,o,r.length-o),t.writeByte(0),t.writeString(";")}},a=function(t){for(var r=1<<t,e=1+(1<<t),n=t+1,i=u(),a=0;a<r;a+=1)i.add(String.fromCharCode(a));i.add(String.fromCharCode(r)),i.add(String.fromCharCode(e));var f,c,g,l=D(),h=(f=l,c=0,g=0,{write:function(t,r){if(t>>>r!=0)throw"length over";for(;c+r>=8;)f.writeByte(255&(t<<c|g)),r-=8-c,t>>>=8-c,g=0,c=0;g|=t<<c,c+=r},flush:function(){c>0&&f.writeByte(g)}});h.write(r,n);var s=0,v=String.fromCharCode(o[s]);for(s+=1;s<o.length;){var d=String.fromCharCode(o[s]);s+=1,i.contains(v+d)?v+=d:(h.write(i.indexOf(v),n),i.size()<4095&&(i.size()==1<<n&&(n+=1),i.add(v+d)),v=d)}return h.write(i.indexOf(v),n),h.write(e,n),h.flush(),l.toByteArray()},u=function(){var t={},r=0,e={add:function(n){if(e.contains(n))throw"dup key:"+n;t[n]=r,r+=1},size:function(){return r},indexOf:function(r){return t[r]},contains:function(r){return void 0!==t[r]}};return e};return i}(t,r),o=0;o<r;o+=1)for(var i=0;i<t;i+=1)n.setPixel(i,o,e(i,o));var a=D();n.write(a);for(var u=function(){var t=0,r=0,e=0,n="",o={},i=function(t){n+=String.fromCharCode(a(63&t))},a=function(t){if(t<0);else{if(t<26)return 65+t;if(t<52)return t-26+97;if(t<62)return t-52+48;if(62==t)return 43;if(63==t)return 47}throw"n:"+t};return o.writeByte=function(n){for(t=t<<8|255&n,r+=8,e+=1;r>=6;)i(t>>>r-6),r-=6},o.flush=function(){if(r>0&&(i(t<<6-r),t=0,r=0),e%3!=0)for(var o=3-e%3,a=0;a<o;a+=1)n+="="},o.toString=function(){return n},o}(),f=a.toByteArray(),c=0;c<f.length;c+=1)u.writeByte(f[c]);return u.flush(),"data:image/gif;base64,"+u};return t}();qrcode.stringToBytesFuncs["UTF-8"]=function(t){return function(t){for(var r=[],e=0;e<t.length;e++){var n=t.charCodeAt(e);n<128?r.push(n):n<2048?r.push(192|n>>6,128|63&n):n<55296||n>=57344?r.push(224|n>>12,128|n>>6&63,128|63&n):(e++,n=65536+((1023&n)<<10|1023&t.charCodeAt(e)),r.push(240|n>>18,128|n>>12&63,128|n>>6&63,128|63&n))}return r}(t)};
  return qrcode;
})();

// 用离线矩阵生成正方形高清二维码（1080 档）：WebView 有 Canvas 时输出 PNG，无 Canvas 时回退 GIF 位图。
function mliQrHighResDataUri(text, size) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  let qr;
  try {
    qr = mliQrFactory(0, 'M');
    qr.addData(raw);
    qr.make();
  } catch (err) {
    return null;
  }
  const n = qr.getModuleCount();
  const quiet = 4;
  const total = n + quiet * 2;
  const target = Math.max(512, Number(size) || 1080);
  const cell = Math.max(2, Math.floor(target / total));
  const px = cell * total;
  const doc = typeof document !== 'undefined' ? document : null;
  if (doc && typeof doc.createElement === 'function') {
    try {
      const canvas = doc.createElement('canvas');
      canvas.width = px;
      canvas.height = px;
      const g = canvas.getContext && canvas.getContext('2d');
      if (g) {
        g.fillStyle = '#FFFFFF';
        g.fillRect(0, 0, px, px);
        g.fillStyle = '#000000';
        for (let r = 0; r < n; r += 1) {
          for (let c = 0; c < n; c += 1) {
            if (qr.isDark(r, c)) g.fillRect((c + quiet) * cell, (r + quiet) * cell, cell, cell);
          }
        }
        const uri = canvas.toDataURL('image/png');
        if (uri && uri.indexOf('data:image/png') === 0) {
          return { dataUri: uri, width: px, height: px, format: 'png' };
        }
      }
    } catch (err) {}
  }
  try {
    const uri = qr.createDataURL(cell, quiet * cell);
    if (uri && uri.indexOf('data:image/') === 0) {
      return { dataUri: uri, width: px, height: px, format: 'gif' };
    }
  } catch (err) {}
  return null;
}

// 把官方二维码位图（QQ / 微信返回的原图）无平滑放大到 1080 正方形 PNG，保证像素边缘锐利。
async function mliUpscaleQrImageDataUri(src, size) {
  const raw = String(src || '').trim();
  if (!raw) return null;
  const normalized = /^data:|^https?:\/\//.test(raw) ? raw : 'data:image/png;base64,' + raw;
  const target = Math.max(512, Number(size) || 1080);
  const doc = typeof document !== 'undefined' ? document : null;
  if (doc && typeof Image !== 'undefined' && normalized.indexOf('data:') === 0) {
    try {
      const img = new Image();
      const loaded = await new Promise((resolve) => {
        let settled = false;
        const done = (ok) => {
          if (settled) return;
          settled = true;
          resolve(ok);
        };
        img.onload = () => done(true);
        img.onerror = () => done(false);
        img.src = normalized;
        if (img.complete && img.naturalWidth > 0) done(true);
        setTimeout(() => done(false), 3500);
      });
      if (loaded && img.naturalWidth > 0) {
        const canvas = doc.createElement('canvas');
        canvas.width = target;
        canvas.height = target;
        const g = canvas.getContext && canvas.getContext('2d');
        if (g) {
          g.fillStyle = '#FFFFFF';
          g.fillRect(0, 0, target, target);
          g.imageSmoothingEnabled = false;
          const pad = Math.round(target * 0.045);
          const inner = target - pad * 2;
          const ratio = Math.min(inner / img.naturalWidth, inner / img.naturalHeight);
          const w = Math.max(1, Math.round(img.naturalWidth * ratio));
          const h = Math.max(1, Math.round(img.naturalHeight * ratio));
          const dx = Math.round((target - w) / 2);
          const dy = Math.round((target - h) / 2);
          g.drawImage(img, dx, dy, w, h);
          const uri = canvas.toDataURL('image/png');
          if (uri && uri.indexOf('data:image/png') === 0) {
            return { dataUri: uri, width: target, height: target, format: 'png' };
          }
        }
      }
    } catch (err) {}
  }
  return { dataUri: normalized, width: 0, height: 0, format: 'png' };
}

function mliQrUriExt(uri) {
  const m = /^data:image\/([a-z0-9.+-]+);/i.exec(String(uri || ''));
  const kind = (m && m[1] ? m[1].toLowerCase() : 'png').replace('jpeg', 'jpg').replace('svg+xml', 'png');
  return kind === 'gif' || kind === 'jpg' || kind === 'webp' || kind === 'png' ? kind : 'png';
}

// 保存二维码位图到本地相册：优先 ctx 官方桥 → 桌面 Tauri → 安卓/iOS Capacitor → 浏览器下载。
async function mliSaveQrToAlbum(ctx, opts) {
  const options = opts || {};
  const text = String(options.text || '').trim();
  const targetSize = Number(options.size) || 1080;
  let prepared = null;
  if (text) prepared = mliQrHighResDataUri(text, targetSize);
  if (!prepared && options.imageUrl) prepared = await mliUpscaleQrImageDataUri(options.imageUrl, targetSize);
  if (!prepared || !prepared.dataUri) return { ok: false, reason: 'empty' };
  let uri = prepared.dataUri;
  if (uri.indexOf('data:image/svg+xml') === 0 && text) {
    const again = mliQrHighResDataUri(text, targetSize);
    if (again && again.dataUri) {
      prepared = again;
      uri = again.dataUri;
    }
  }
  const ext = mliQrUriExt(uri);
  const base =
    String(options.fileName || 'melune-qrcode')
      .replace(/[\\/:*?"<>|\s]+/g, '_')
      .replace(/\.(png|jpg|jpeg|gif|webp|svg)$/i, '')
      .slice(0, 80) || 'melune-qrcode';
  const name = `${base}.${ext}`;
  const dims = { name, width: prepared.width || 0, height: prepared.height || 0, format: ext };

  // 1) 宿主未来开放的 ctx 图片保存桥（存在即优先）
  const ui = (ctx && ctx.ui) || {};
  const media = (ctx && ctx.media) || {};
  const ctxBridges = [
    ui.saveImageToGallery,
    ui.saveImage,
    ui.savePhoto,
    ui.saveQRCode,
    ui.saveQRCodeToAlbum,
    ui.saveToGallery,
    media.saveImage,
  ].filter((fn) => typeof fn === 'function');
  for (const bridge of ctxBridges) {
    try {
      const r = await bridge(uri, name);
      if (!r || r.saved !== false) return { ok: true, via: 'ctx', ...dims };
    } catch (err) {}
  }

  // 2) 原生桥：桌面 Tauri / 安卓 & iOS Capacitor
  const g = typeof globalThis !== 'undefined' ? globalThis : {};
  const w = g.window && g.window !== g ? g.window : g;
  try {
    const internals = (w && w.__TAURI_INTERNALS__) || (w && w.__TAURI__ && w.__TAURI__.core) || null;
    if (internals && typeof internals.invoke === 'function') {
      const r = await internals.invoke('echo_sys_save_image', {
        base64Image: uri,
        fileName: name,
        base64_image: uri,
        file_name: name,
      });
      if (!r || r.saved !== false) {
        return { ok: true, via: 'tauri', path: (r && r.path) || '', ...dims };
      }
    }
    const capPlugins = w && w.Capacitor && w.Capacitor.Plugins;
    const echoSys = capPlugins && capPlugins.EchoSystem;
    if (echoSys && typeof echoSys.saveImageToGallery === 'function') {
      const r = await echoSys.saveImageToGallery({ base64Image: uri, fileName: name });
      if (!r || r.saved !== false) return { ok: true, via: 'capacitor', ...dims };
    }
  } catch (err) {}

  // 3) 浏览器 / PWA：触发标准下载
  try {
    const doc = w && w.document;
    if (doc && typeof doc.createElement === 'function') {
      const a = doc.createElement('a');
      a.href = uri;
      a.download = name;
      a.rel = 'noopener';
      a.style.display = 'none';
      (doc.body || doc.documentElement).appendChild(a);
      a.click();
      setTimeout(() => {
        try {
          a.remove();
        } catch (err) {
          try {
            if (a.parentNode) a.parentNode.removeChild(a);
          } catch (e2) {}
        }
      }, 600);
      return { ok: true, via: 'download', ...dims };
    }
  } catch (err) {}

  return { ok: false, reason: 'bridge-unavailable', ...dims };
}

async function mliHandleQrSave(ctx, platformLabel, opts) {
  const res = await mliSaveQrToAlbum(ctx, opts || {});
  const toast = (msg, ms) => {
    try {
      if (ctx && ctx.ui && typeof ctx.ui.toast === 'function') ctx.ui.toast(msg, ms || 2600);
    } catch (err) {}
  };
  if (res.ok) {
    const sizeText = res.width && res.height ? `（${res.width}×${res.height}）` : '';
    const native = res.via === 'ctx' || res.via === 'tauri' || res.via === 'capacitor';
    const where = native ? '高清二维码已保存到本地相册' : '高清二维码已下载到本地';
    toast(`${platformLabel}${where}${sizeText}`, 2800);
    try {
      if (ctx && ctx.ui && typeof ctx.ui.haptic === 'function') ctx.ui.haptic('success');
    } catch (err) {}
    return res;
  }
  if (res.reason === 'empty') {
    toast('二维码尚未生成，请稍后再试', 2600);
  } else {
    toast('当前环境无法直接写入相册，请长按二维码图片保存', 3200);
  }
  return res;
}

// ===== 主壳 =====
const HUB_SHELL_KEY = 'hub.shell.v1';
const HUB_TAB_IDS = ['home', 'netease', 'qq', 'qishui', 'universal'];
const HUB_VERSION = '2.1.2';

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
        tag: '登录 / 直读',
        desc: '官方网页登录或 PC 扫码登录；免登录热榜 / 搜索 / 公开歌单链接与 UID 直读；支持无损音源。',
        icon: 'music',
        from: '#e60026',
        to: '#ff4b6e',
      },
      {
        id: 'qq',
        name: 'QQ 音乐',
        tag: '扫码 / 网页',
        desc: '官方网页登录、微信扫码、手机 QQ 扫码或 Cookie 登录；支持红心与个人歌单同步、无损播流。',
        icon: 'music',
        from: '#12b76a',
        to: '#2dd4bf',
      },
      {
        id: 'qishui',
        name: '汽水音乐',
        tag: '分享 / 网页',
        desc: '抖音官方网页登录、零风控免登录分享链接、抖音热播精选；可选自建 API 直出原流。',
        icon: 'sparkles',
        from: '#06b6d4',
        to: '#2563eb',
      },
      {
        id: 'universal',
        name: '通用歌单导入',
        tag: '文本匹配',
        desc: '粘贴「歌名 - 歌手」文本清单，自动匹配弥音曲库并创建新歌单；支持未匹配清单复制与分卷写入。',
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
    if (!HUB_TAB_IDS.includes(activePlatform)) activePlatform = 'home';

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
      const wrapUi = (fn) => (...args) => {
        if (typeof fn === 'function') return fn(...args);
      };
      const rawUi = {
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
      // 透传宿主未来可能开放的图片保存桥；其余 UI 能力保持最小白名单
      ['saveImageToGallery', 'saveImage', 'savePhoto', 'saveQRCode', 'saveQRCodeToAlbum', 'saveToGallery'].forEach((k) => {
        if (typeof baseUi[k] === 'function') rawUi[k] = baseUi[k].bind(baseUi);
      });
      proxy.ui = rawUi;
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
      suggestedName: '多平台歌单迁移 · 歌单',
      importing: false,
      importedId: '',
      importedName: '',
      importedCount: 0,
    };
    let uniSeq = 0;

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
      uni.suggestedName = '多平台歌单迁移 · 歌单';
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

    function hubDetectPlatformFromLink(raw) {
      const t = String(raw || '').trim();
      if (!/^https?:\/\//i.test(t) && !/163cn\.tv|y\.qq\.com|music\.163\.com|qishui|douyin\.com/i.test(t)) return '';
      if (/music\.163\.com|163cn\.(?:tv|link)|y\.music\.163\.com/i.test(t)) return 'netease';
      if (/y\.qq\.com|i\.y\.qq\.com|c6\.y\.qq\.com|qq\.com\/.*(?:playlist|playsquare|details)/i.test(t)) return 'qq';
      if (/qishui|music\.douyin\.com|luna\.douyin|douyin\.com/i.test(t)) return 'qishui';
      return '';
    }

    async function hubImportUniversal() {
      if (uni.importing || uni.loading) return;
      if (!uni.matched.length) {
        toast('没有可导入的歌曲');
        return;
      }
      if (!ctx.kugou || typeof ctx.kugou.createPlaylist !== 'function' || typeof ctx.kugou.addTracksToPlaylist !== 'function') {
        toast('当前宿主不支持写入弥音歌单');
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
        const baseName = await hubResolvePlaylistName(uni.targetName || uni.suggestedName || '多平台歌单迁移 · 歌单', '多平台歌单迁移 · 歌单');
        const queue = uni.matched.slice();
        let volume = 1;
        let cursor = 0;
        const created = [];
        while (cursor < queue.length) {
          const name = buildSplitPlaylistName(baseName, volume);
          const pl = await ctx.kugou.createPlaylist(name, false);
          const listId = (pl && (pl.id || pl.listId)) || (typeof pl === 'string' ? pl : '');
          if (!listId) throw new Error('创建新歌单失败，请确认弥音已登录账号');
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
      activePlatform = HUB_TAB_IDS.includes(id) ? id : 'home';
      await persistShell();
      if (!opts || !opts.silent) refresh();
    }

    async function hubHandleSmartInput(value) {
      const raw = String(value || '').trim();
      if (!raw) {
        toast('请先粘贴歌单链接或歌曲清单');
        return;
      }
      const platform = hubDetectPlatformFromLink(raw);
      if (platform) {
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
        await hubSwitchPlatform('universal', { silent: true });
        uni.input = raw;
        uni.error = '暂不支持该链接：请粘贴网易云 / QQ 音乐 / 汽水音乐歌单链接，或改用「歌名 - 歌手」文本清单';
        refresh();
        toast('暂不支持该链接，可改用歌曲文本清单', 2800);
        return;
      }
      await hubSwitchPlatform('universal', { silent: true });
      const mySeq = ++uniSeq;
      if (uni.loading) uni.loading = false;
      await hubParseUniversalText(raw, mySeq);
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
          { id: 'universal', label: '通用' },
        ],
      };
    }

    function hubPlatformStatus(id) {
      if (id === 'universal') {
        if (uni.matched.length && uni.phase === 'preview') {
          return { text: `${uni.matched.length} 首待导入`, tone: 'accent' };
        }
        return { text: '可使用', tone: 'accent' };
      }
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
            title: '多平台歌单迁移',
            subtitle: '网易云 / QQ 音乐 / 汽水音乐官方登录与直连 + 通用歌单导入，一个工作台全部接入',
            tone: 'accent',
            avatarUrl: hubCover('playlist-add', '#fa243c', '#ff6b4a'),
            badge: `v${HUB_VERSION}`,
            stats: [
              { label: '导入入口', value: '4' },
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
            label: '粘贴歌单链接或歌曲清单',
            multiline: true,
            rows: 3,
            value: hubLinkInput,
            placeholder: '网易云 / QQ 音乐 / 汽水音乐 歌单链接\n或每行一首：歌名 - 歌手',
            action: 'hubSmartLink',
            submitLabel: '智能解析',
            hint: '歌单链接会自动跳转到对应来源页；「歌名 - 歌手」文本清单会进入「通用」页自动匹配弥音曲库。',
          },
          {
            type: 'button-row',
            buttons: [
              { id: 'hubClearLinkBtn', label: '清空输入', action: 'hubClearLink', variant: 'ghost' },
              { id: 'hubToUniversalBtn', label: '通用导入', action: 'switchHub', payload: { value: 'universal' }, variant: 'secondary' },
            ],
          },
        ],
      });
      const cards = platformMeta.map((m) => {
        const st = hubPlatformStatus(m.id);
        return {
          id: `hub-card-${m.id}`,
          title: m.name,
          subtitle: m.tag,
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
        title: '来源说明',
        blocks: [
          {
            type: 'action-list',
            items: platformMeta.map((m) => ({
              id: `hub-desc-${m.id}`,
              title: m.name,
              subtitle: m.desc,
            })),
          },
          {
            type: 'notice',
            tone: 'info',
            text: '三家音乐源的登录态分别隔离保存；扫码登录时可在二维码下方点「保存高清二维码到相册」；每处「粘贴 Cookie 登录」下方均附详细获取教程。如遇接口风控，可改用免登录分享链接、Cookie 或通用清单导入。',
          },
        ],
      });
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
            subtitle: '把「歌名 - 歌手」文本清单批量匹配到弥音曲库并创建新歌单；网易云 / QQ / 汽水链接会自动跳转对应来源',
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
        title: '输入歌曲清单',
        blocks: [
          {
            type: 'text-input',
            id: 'uniInput',
            label: '歌曲文本清单（每行一首）',
            multiline: true,
            rows: 6,
            value: uni.input,
            placeholder: '每行一首：歌名 - 歌手\n或：《歌名》歌手、编号列表\n也可粘贴网易云 / QQ / 汽水歌单链接自动跳转',
            action: 'uniParse',
            submitLabel: uni.loading ? '匹配中…' : '解析并匹配',
            hint: '单次最多 2000 首。匹配会按歌名、歌手、时长、版本四个维度打分，自动去重并跳过重复曲目。',
          },
        ],
      });
      if (uni.loading) {
        sections.push({
          title: '正在匹配',
          blocks: [
            {
              type: 'progress',
              label: `匹配弥音曲库（${uni.done}/${uni.total}）`,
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
                placeholder: `留空自动命名：${uni.suggestedName || '多平台歌单迁移 · 歌单'}`,
                action: 'uniSetName',
                submitLabel: '保存名称',
              },
              {
                type: 'button-row',
                buttons: [
                  {
                    id: 'uniImportBtn',
                    label: uni.importing ? '正在写入…' : `导入 ${uni.matched.length} 首`,
                    action: 'uniImport',
                    variant: 'primary',
                  },
                ],
              },
              {
                type: 'button-row',
                buttons: [
                  { id: 'uniCopyUnmatchedBtn', label: '复制未匹配', action: 'uniCopyUnmatched', variant: 'secondary' },
                  { id: 'uniResetBtn', label: '重新开始', action: 'uniReset', variant: 'ghost' },
                ],
              },
              ...(uni.importing
                ? [
                    {
                      type: 'progress',
                      label: `写入弥音歌单（${uni.done}/${uni.matched.length}）`,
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
                      title: `未匹配 ${i + 1}`,
                      subtitle: `${u.title}${u.artist ? ` - ${u.artist}` : ''}${u.reason ? `（${u.reason}）` : ''}`,
                    })),
                  },
                  ...(uni.unmatched.length > 120
                    ? [{ type: 'notice', tone: 'info', text: `仅展示前 120 首未匹配曲目，点「复制未匹配」可复制完整 ${uni.unmatched.length} 首清单。` }]
                    : []),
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
        return { text: '4 源', tone: 'accent' };
      },
      render: hubRender,
      onAction: hubOnAction,
    });

    // ---------- 装载三家来源（保留各自完整面板 / 搜索 / 音源解析能力） ----------
    try {
      await setupNetease(makeChildCtx('src.ncm.', 'netease'));
    } catch (err) {
      try {
        console.warn('[多平台歌单迁移] 网易云源初始化失败:', err);
      } catch {}
    }
    try {
      await setupQq(makeChildCtx('src.qq.', 'qq'));
    } catch (err) {
      try {
        console.warn('[多平台歌单迁移] QQ 音乐源初始化失败:', err);
      } catch {}
    }
    try {
      await setupQishui(makeChildCtx('src.qishui.', 'qishui'));
    } catch (err) {
      try {
        console.warn('[多平台歌单迁移] 汽水音乐源初始化失败:', err);
      } catch {}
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
