// melune-multi-import v1.2.1 — 全源导入 · 多平台账号歌单迁入引擎 (melune-ext/v1)
// 支持：网易云音乐 / QQ音乐 / 汽水音乐 / 酷狗音乐 / 通用歌单导入(任意平台链接·ID·文本清单)
// v1.2.1：三平台登录再修（对照 NeriPlayer / Ncrust / SPlayer-Next / folia-android / MeloX 2026-12 开源实现）：
//         1) 网易云扫码改走 eapi + PC 客户端身份 + type=3（AES-128-ECB 签名，取码/轮询同一 deviceId），
//            803 忽略同名空 MUSIC_U 取最后非空，并支持响应头 x-refresh-token 兜底；
//         2) QQ 扫码建码前暖身拿 pt_login_sig 并全程带完整 Cookie 罐；check_sig / authorize 手动逐跳跟随 302
//            收集 p_skey 与 code（不再只读首跳）；换票失败容忍 3 次重试不再立即判死；uin 以 check_sig 为准；
//         3) 汽水二维码改本地小体积 GIF 重绘（原 18KB 官方 PNG 面板不显示），载荷仍用官方 qrcode_index_url；
//            轮询先检查是否随 error_code=7 一起下发新 sessionid，再处理错误码；SSO 回调允许 qishui.com / douyin.com；
//         4) 汽水音乐重新开放官方网页版登录（music.douyin.com，抖音扫码/手机号登录后自动收割会话 Cookie）。
// v1.2.0：三平台登录彻底重写（对照 libresoda / qishui-reverse-report / SPlayer-Next 开源实现）：
//         1) 汽水官方 passport 扫码改用实测可用参数（jssdk 2.4.13 + account_sdk_source_info + msToken），
//            不再走会失败的设备注册；登录校验改容错、歌单列表改走免签名 /luna/me/playlist，
//            歌单详情优先走免签名 web 端点 /luna/pc/playlist/detail?device_platform=web；保留完整会话 Cookie；
//            移除无效的「抖音官方网页登录」与手机号通道；
//         2) QQ 网页登录改直达官方 xlogin 登录页（避免弹窗被 WebView 拦截），保留整串 Cookie；
//            QQ 扫码换票补回 qrsig、补 tmeLoginType:2，并带回完整 Cookie；
//         3) 网易云 / QQ 登录校验改为容错保存（官方页面已登录成功即不因资料接口波动判失败），
//            网易云网页登录直达 #/login；手机号 / 验证码通道保留并给出更明确的错误提示。
// v1.1.12：三平台登录大修 —— 接入宿主官方网页登录桥 ctx.auth.openWebLogin（网易云 / QQ / 抖音官方网页，
//         窗口内官方大二维码 + 自动收割 HttpOnly Cookie，汽水可直接登抖音官方网页）；网易云离线码提到
//         320px+ 高清并改用 /api/login/qrcode/client/login 轮询；QQ 官方码 s=8&d=220（296px）并直接跟随
//         ptuiCB jumpUrl 换票；汽水用官方 data.qrcode 原样码 + qrcode_index_url 原样载荷，error_code=7 冷却
//         5 秒继续轮询不再判失败；面板改用 qr-card 大卡展示，去掉遮挡二维码的角标。
// v1.1.10：汽水按开源实现重建设备注册 / 会话参数 / 短信 / 扫码会话回收；完整会话 Cookie 保留；
//         QQ 补 LoginServer 手机验证码通道（SendPhoneAuthCode / Login）。
// v1.1.7：QQ 扫码会话全量 Cookie 贯穿建码 / 轮询 / 换票；网易云会话 Cookie 持久化并补 noCheckToken
//         与响应体凭证兜底；会话标识键全程贯穿。
// v1.1.6：二维码保存接入桌面 Tauri / 安卓 Capacitor 原生落盘桥；汽水建码会话参数对齐参考实现、
//         http 位图回拉为 data URI；QQ 风控拦截时面板内明确指引并自动切到扫码 / Cookie 通道。
// 匹配与写入引擎改编自 xhd2005/melune-plugins「歌单导入」(MIT License, Copyright Hayden Xue)
// 合规声明：所有请求均由设备直连以下公开域名，不经任何中转服务器：
//   music.163.com / c.y.qq.com / u.y.qq.com / api.qishui.com / www.kugou.com / mobilecdn.kugou.com
// 登录凭证仅保存在本插件隔离沙箱 ext.data 内，绝不上传第三方。

const STORAGE_PREFS_KEY = 'prefs.v1';
const STORAGE_ACCOUNTS_KEY = 'accounts.v1';
const STORAGE_HISTORY_KEY = 'history.v1';
const STORAGE_CHECKPOINT_KEY = 'checkpoint.v1';
const STORAGE_DRAFTS_KEY = 'loginDrafts.v1';

const MAX_IMPORT_TRACKS = 2000;
const PREVIEW_PAGE_SIZE = 50;
const CHECKPOINT_INTERVAL = 25;
const WRITE_BATCH_SIZE = 30;
const MAX_ACCOUNT_PLAYLISTS = 300;

const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const MOBILE_UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';
const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1';
const LUNA_UA = 'LunaPC/3.5.2(412998333)';

const VERSION_PENALTY_RE =
  /\b(dj|remix|live|karaoke|instrumental|cover|mashup)\b|伴奏|纯音乐|翻唱|铃声|串烧|慢摇|电音|现场版|吉他版|钢琴版/i;
const PLAYLIST_CAPACITY_ERROR_RE = /上限|已满|最多|超过|limit|max\s*(?:track|song|size|count)|exceed|full|overflow/i;

const PLATFORM_META = {
  netease: {
    label: '网易云',
    full: '网易云音乐',
    mode: 'account',
    tone: 'rose',
    loginUrl: 'https://music.163.com/',
    cookieFields: ['MUSIC_U'],
    cookieHint: '在手机浏览器打开 music.163.com → 用手机号/微信/QQ 登录 → 复制整串 Cookie 粘贴（插件会自动提取 MUSIC_U）',
    phoneHint: '手机浏览器打开 music.163.com 登录后，长按地址栏旁的 🔒 → 网站设置/Cookie 不支持？直接用 Kiwi/支持书签脚本的浏览器导出 Cookie，或粘贴网页版 F12 里的整串 Cookie。',
    linkPlaceholder: '也可不登录：粘贴公开歌单链接 / 163cn.tv 短链 / 歌单 ID',
  },
  qq: {
    label: 'QQ音乐',
    full: 'QQ 音乐',
    mode: 'account',
    tone: 'emerald',
    loginUrl: 'https://y.qq.com/',
    cookieFields: ['uin', 'qm_keyst', 'qqmusic_key'],
    cookieHint: '在手机浏览器打开 y.qq.com 登录 → 复制整串 Cookie 直接粘贴，插件会自动拆出 uin 与 qm_keyst（也接受 uin=xxx; qm_keyst=xxx）',
    phoneHint: '手机浏览器登录 y.qq.com 后，点【我的音乐】让歌单加载出来，再取整串 Cookie 粘贴最稳。',
    linkPlaceholder: '也可不登录：粘贴公开歌单链接或歌单 ID',
  },
  qishui: {
    label: '汽水',
    full: '汽水音乐',
    mode: 'account',
    tone: 'indigo',
    loginUrl: 'https://music.douyin.com/',
    cookieFields: ['sessionid', 'sessionid_ss', 'sid_guard'],
    cookieHint: '推荐直接用面板里的「汽水音乐网页版登录」或「扫码登录」；也可在已登录汽水的网页版 / 客户端里复制整串 Cookie 粘贴（插件会保留完整会话字段）。',
    phoneHint: '汽水音乐暂不支持插件内手机号直登，请用网页版登录、扫码登录或粘贴已登录汽水的整串 Cookie。',
    linkPlaceholder: '',
  },
  kugou: {
    label: '酷狗',
    full: '酷狗音乐',
    mode: 'host',
    tone: 'accent',
    loginUrl: 'https://www.kugou.com/',
    cookieFields: [],
    cookieHint: '',
    phoneHint: '',
    linkPlaceholder: '粘贴酷狗歌单链接（www.kugou.com/songlist/gcid_… 或 /yy/special/single/….html）',
  },
  universal: {
    label: '通用',
    full: '通用歌单导入',
    mode: 'text',
    tone: 'rose',
    loginUrl: '',
    cookieFields: [],
    cookieHint: '',
    phoneHint: '',
    linkPlaceholder: '粘贴任意平台歌单链接 / 纯数字 ID，例如 music.163.com/playlist?id=…、y.qq.com/n/ryqq/playlist/…、kugou.com/songlist/…',
  },
};
const PLATFORM_ORDER = ['netease', 'qq', 'qishui', 'kugou', 'universal'];

// 各平台在插件内「真实可用」的登录通道。methods 只写实测能走通的，reason 写清不能走的原因。
const LOGIN_CAPS = {
  netease: { methods: ['phone', 'sms', 'qr'], reason: '' },
  qq: { methods: ['phone', 'sms', 'qr'], reason: '' },
  kugou: { methods: [], reason: '酷狗不需要在插件里再登录一次：弥音里已登录的酷狗账号，插件可以直接读歌单并按哈希无损直拷；没登录的话去弥音里登录酷狗即可。' },
  qishui: { methods: ['qr', 'cookie', 'web'], reason: '汽水音乐支持官方网页版登录（music.douyin.com）、抖音 / 汽水音乐 App 扫码登录（已修复 error_code=7 伴随下发会话 Cookie 的情况），也可粘贴已登录汽水的整串 Cookie。' },
  universal: { methods: [], reason: '通用导入不需要登录：粘链接、粘歌单 ID、或者贴「歌名 - 歌手」清单都能认。' },
};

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

function isPlaylistCapacityError(err) {
  const msg = String((err && (err.message || err.errmsg)) || err || '');
  return PLAYLIST_CAPACITY_ERROR_RE.test(msg);
}

function buildSplitPlaylistName(baseName, volumeIndex) {
  const clean = String(baseName || '导入歌单').trim() || '导入歌单';
  if (volumeIndex <= 1) return clean.slice(0, 40);
  const suffix = ` (${volumeIndex})`;
  return `${clean.slice(0, Math.max(1, 40 - suffix.length))}${suffix}`;
}

function compactSongForCheckpoint(song) {
  if (!song || !song.hash) return null;
  return {
    id: String(song.id || song.hash),
    hash: String(song.hash),
    hash320: song.hash320 || undefined,
    hashFlac: song.hashFlac || undefined,
    hashHigh: song.hashHigh || undefined,
    mixSongId: song.mixSongId || undefined,
    albumId: song.albumId || undefined,
    title: String(song.title || ''),
    artist: String(song.artist || ''),
    album: String(song.album || ''),
    duration: Number(song.duration || 0),
    coverUrl: String(song.coverUrl || ''),
  };
}

function formatDuration(sec) {
  const s = Math.max(0, Math.round(Number(sec || 0)));
  if (!s) return '';
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

function msToSec(v) {
  const n = Number(v || 0);
  if (!n) return 0;
  return n > 1000 ? Math.round(n / 1000) : Math.round(n);
}

function maskSecret(v) {
  const s = String(v || '');
  if (s.length <= 8) return '••••';
  return `${s.slice(0, 4)}••••${s.slice(-4)}`;
}

function cookieValue(cookie, name) {
  const m = new RegExp(`(?:^|;\\s*)${name}=([^;]+)`, 'i').exec(String(cookie || ''));
  return m ? m[1].trim() : '';
}

// ---------------- 凭证智能解析（v1.0.3） ----------------
// 手机用户往往只能整段复制 Cookie（甚至带 `Cookie:` 前缀、带换行、带引号），
// 这里统一清洗后按平台挑出必需字段，用户无需自己找 key。
function normalizeCredentialText(raw) {
  let text = String(raw || '');
  text = text.replace(/^\s*(cookie|set-cookie)\s*:/i, '');
  text = text.replace(/[\r\n\t]+/g, ' ');
  text = text.replace(/^["'`]+|["'`]+$/g, '').trim();
  text = text.replace(/\s{2,}/g, ' ');
  return text;
}

function parseCredentialPairs(raw) {
  const text = normalizeCredentialText(raw);
  const map = {};
  if (!text.includes('=')) return { text, map, pairs: 0 };
  const chunks = text.split(/;+\s*/);
  let pairs = 0;
  for (const chunk of chunks) {
    const m = /^([^=;\s]{1,64})\s*=\s*(.*)$/.exec(chunk.trim());
    if (!m) continue;
    const key = m[1].trim();
    const val = m[2].trim();
    if (!key) continue;
    map[key.toLowerCase()] = val;
    pairs += 1;
  }
  return { text, map, pairs };
}

function pickCredentialField(map, names) {
  for (const n of names) {
    const v = map[String(n).toLowerCase()];
    if (v) return v;
  }
  return '';
}

function detectCredentialPlatform(raw) {
  const { text, map, pairs } = parseCredentialPairs(raw);
  if (!text) return '';
  if (pairs) {
    if (map['music_u']) return 'netease';
    if (map['qm_keyst'] || map['qqmusic_key'] || map['uin'] || map['p_uin'] || map['p_skey']) return 'qq';
    if (map['sessionid'] && (map['sid_tt'] || map['sid_guard'] || map['ttwid'] || map['odin_tt'])) return 'qishui';
    if (map['sessionid']) return 'qishui';
    return '';
  }
  if (/^MUSIC_U=/i.test(text) || /^[0-9a-z%]{60,}$/i.test(text)) return 'netease';
  if (/^(Q_H_L_|Q_H_)/.test(text)) return 'qq';
  return '';
}

// 输出目标平台可直接使用的 Cookie 字符串；缺字段时抛出带引导的错误
function buildPlatformCredential(target, raw) {
  const { text, map, pairs } = parseCredentialPairs(raw);
  if (!text) throw new Error('请先粘贴凭证');
  if (target === 'netease') {
    const musicU = pickCredentialField(map, ['music_u']) || (!pairs ? text : '');
    if (!musicU) throw new Error('未识别到 MUSIC_U，请复制网易云整串 Cookie 或只粘贴 MUSIC_U 的值');
    return { cookie: `MUSIC_U=${musicU}; os=pc; appver=8.9.70`, field: 'MUSIC_U', hint: 'MUSIC_U' };
  }
  if (target === 'qq') {
    const uinRaw = pickCredentialField(map, ['uin', 'p_uin']);
    const uinMatch = /^o?0*(\d{5,15})$/.exec(uinRaw);
    const uin = uinMatch ? uinMatch[1] : !pairs && /^\d{5,15}$/.test(text) ? text : '';
    const key = pickCredentialField(map, ['qm_keyst', 'qqmusic_key', 'p_skey', 'skey']);
    if (!uin) throw new Error('未识别到 uin，请粘贴 y.qq.com / QQ 登录后的整串 Cookie（需含 uin=… 与 qm_keyst / qqmusic_key…）');
    if (!key) throw new Error('未识别到 qm_keyst / qqmusic_key / p_skey，请重新复制 QQ 音乐网页登录后的整串 Cookie');
    // 保留整串 Cookie（p_skey / skey / p_uin / psrf_* 等网页登录会一并下发，丢掉会导致接口风控），
    // 同时统一补齐 uin 与 key 别名，兼容仅粘贴关键字段的旧写法。
    const kept = {};
    if (pairs) Object.keys(map).forEach((k) => { if (map[k]) kept[k] = map[k]; });
    kept.uin = uin;
    if (!kept.qm_keyst) kept.qm_keyst = key;
    if (!kept.qqmusic_key) kept.qqmusic_key = key;
    const cookie = Object.keys(kept).map((k) => `${k}=${kept[k]}`).join('; ');
    return {
      cookie,
      field: 'uin + qm_keyst（保留完整 Cookie）',
      hint: `uin=${uin}, qm_keyst=${maskSecret(key)}`,
    };
  }
  if (target === 'qishui') {
    const sid = pickCredentialField(map, ['sessionid', 'sessionid_ss', 'sid_guard', 'sid_tt', 'session_id']) || (!pairs ? text : '');
    if (!sid) throw new Error('未识别到 sessionid，请粘贴汽水音乐已登录后的整串 Cookie 或 sessionid 的值');
    // 汽水会话校验与免签名接口同时依赖 uid_tt_ss / passport_csrf_token / sid_guard / sessionid_ss
    // 等一组 Cookie，必须原样保留整串，不能只留 sessionid。
    const kept = {};
    if (pairs) {
      Object.keys(map).forEach((k) => { if (map[k]) kept[k] = map[k]; });
    } else {
      kept.sessionid = sid;
    }
    if (!kept.sessionid) kept.sessionid = sid;
    const cookie = Object.keys(kept).map((k) => `${k}=${kept[k]}`).join('; ');
    return { cookie, field: '完整汽水会话 Cookie', hint: 'sessionid' };
  }
  throw new Error('当前平台不支持凭证登录');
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
    if (out.length >= MAX_IMPORT_TRACKS) break;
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

function extractNetEaseTrack(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const title = String(raw.name || '').trim();
  if (!title) return null;
  const artistsArr = Array.isArray(raw.ar) ? raw.ar : Array.isArray(raw.artists) ? raw.artists : [];
  const artist = artistsArr.map((a) => String((a && a.name) || '').trim()).filter(Boolean).join(' / ');
  return { id: String(raw.id || ''), title, artist, durationSec: msToSec(raw.dt || raw.duration) };
}

function extractQqTrack(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const title = String(raw.songname || raw.name || raw.title || '').trim();
  if (!title) return null;
  const singers = Array.isArray(raw.singer) ? raw.singer : [];
  const artist = singers.map((s) => String((s && (s.name || s.title)) || '').trim()).filter(Boolean).join(' / ');
  return { title, artist, durationSec: Math.round(Number(raw.interval || raw.duration || 0) || 0) };
}

function extractLunaTrack(entity) {
  const track =
    (entity && (entity.track ||
      (entity.track_wrapper && entity.track_wrapper.track) ||
      (entity.entity && entity.entity.track) ||
      (entity.entity && entity.entity.track_wrapper && entity.entity.track_wrapper.track))) ||
    entity;
  if (!track || (!track.id && !track.track_id)) return null;
  const title = String(track.name || track.title || '').trim();
  if (!title) return null;
  const artists = Array.isArray(track.artists) ? track.artists : [];
  const artist = artists.map((a) => String((a && a.name) || '').trim()).filter(Boolean).join(' / ');
  return {
    id: String(track.id || track.track_id),
    title,
    artist,
    durationSec: msToSec(track.duration || track.duration_ms),
  };
}

function lunaQuery(extra) {
  const base = {
    aid: '386088',
    app_name: 'luna_pc',
    region: 'cn',
    geo_region: 'cn',
    os_region: 'cn',
    device_id: '3753066532709850',
    iid: '3753066532713946',
    version_name: '3.5.2',
    version_code: '30050200',
    channel: 'official',
    build_mode: 'master',
    ac: 'wifi',
    tz_name: 'Asia/Shanghai',
    device_platform: 'windows',
    device_type: 'Windows',
    os_version: 'Windows 10',
    fp: '3753066532709850',
  };
  const merged = { ...base, ...(extra || {}) };
  return Object.keys(merged)
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(String(merged[k]))}`)
    .join('&');
}

function qqProfileAssetParams(uin, reqtype, offset, limit) {
  return [
    'format=json',
    'inCharset=utf8',
    'outCharset=utf-8',
    'platform=yqq.json',
    'needNewCode=0',
    `loginUin=${encodeURIComponent(uin)}`,
    'hostUin=0',
    'notice=0',
    'g_tk=5381',
    'ct=20',
    'cid=205360956',
    `userid=${encodeURIComponent(uin)}`,
    `reqtype=${reqtype}`,
    `sin=${offset}`,
    `ein=${offset + limit - 1}`,
  ].join('&');
}

// ============================================================================
// 内联模块 · 登录中心底座（无外部依赖，全部在插件沙箱内运行）
// - MD5：网易云密码摘要
// - AES-128-CBC + RSA(1024)：网易云 weapi 参数加密
// - hash33：QQ 扫码 ptqrtoken
// - QR：二维码生成（qrcode-generator，MIT，Copyright (c) 2009 Kazuhiko Arase）
// ============================================================================

// ---- UTF-8 / Base64 ----
function mliUtf8Bytes(str) {
  const out = [];
  for (let i = 0; i < str.length; i += 1) {
    let c = str.charCodeAt(i);
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
      const c2 = str.charCodeAt(++i);
      const cp = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00);
      out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
    } else if (c >= 0xdc00 && c <= 0xdfff) out.push(0xef, 0xbf, 0xbd);
    else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}

function mliBytesToBase64(bytes) {
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += B64[b0 >> 2];
    out += B64[((b0 & 3) << 4) | (b1 >> 4)];
    out += i + 1 < bytes.length ? B64[((b1 & 15) << 2) | (b2 >> 6)] : '=';
    out += i + 2 < bytes.length ? B64[b2 & 63] : '=';
  }
  return out;
}

function mliBytesToHex(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

// ---- MD5（RFC 1321，仅用于密码摘要）----
function mliMd5(str) {
  const bytes = mliUtf8Bytes(str);
  const bitLen = bytes.length * 8;
  const withPad = bytes.slice();
  withPad.push(0x80);
  while (withPad.length % 64 !== 56) withPad.push(0);
  const lenLo = bitLen >>> 0;
  const lenHi = Math.floor(bitLen / 4294967296) >>> 0;
  for (let i = 0; i < 4; i += 1) withPad.push((lenLo >>> (8 * i)) & 0xff);
  for (let i = 0; i < 4; i += 1) withPad.push((lenHi >>> (8 * i)) & 0xff);
  const S = [7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21];
  const K = [];
  for (let i = 0; i < 64; i += 1) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0;
  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;
  const rol = (x, n) => ((x << n) | (x >>> (32 - n))) >>> 0;
  for (let off = 0; off < withPad.length; off += 64) {
    const M = [];
    for (let i = 0; i < 16; i += 1) {
      M[i] = withPad[off + i * 4] | (withPad[off + i * 4 + 1] << 8) | (withPad[off + i * 4 + 2] << 16) | (withPad[off + i * 4 + 3] << 24);
    }
    let A = a0;
    let B = b0;
    let C = c0;
    let D = d0;
    for (let i = 0; i < 64; i += 1) {
      let F;
      let g;
      if (i < 16) { F = (B & C) | (~B & D); g = i; }
      else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
      else { F = C ^ (B | ~D); g = (7 * i) % 16; }
      F = (F + A + K[i] + M[g]) >>> 0;
      A = D;
      D = C;
      C = B;
      B = (B + rol(F, S[i])) >>> 0;
    }
    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }
  const out = [];
  for (const v of [a0, b0, c0, d0]) for (let i = 0; i < 4; i += 1) out.push((v >>> (8 * i)) & 0xff);
  return mliBytesToHex(out);
}

// ---- AES-128-CBC + PKCS7 ----
const MLI_AES_SBOX = (() => {
  const mul = (a, b) => {
    let r = 0;
    for (let i = 0; i < 8; i += 1) {
      if (b & 1) r ^= a;
      const hi = a & 0x80;
      a = (a << 1) & 0xff;
      if (hi) a ^= 0x1b;
      b >>= 1;
    }
    return r;
  };
  const inv = new Array(256).fill(0);
  for (let a = 1; a < 256; a += 1) {
    for (let b = 1; b < 256; b += 1) {
      if (mul(a, b) === 1) { inv[a] = b; break; }
    }
  }
  const s = new Array(256);
  for (let i = 0; i < 256; i += 1) {
    const b = inv[i];
    let v = b ^ ((b << 1) | (b >> 7)) ^ ((b << 2) | (b >> 6)) ^ ((b << 3) | (b >> 5)) ^ ((b << 4) | (b >> 4));
    s[i] = (v ^ 0x63) & 0xff;
  }
  return s;
})();

function mliAesExpandKey(key) {
  const w = new Array(44);
  for (let i = 0; i < 4; i += 1) w[i] = (key[i * 4] << 24) | (key[i * 4 + 1] << 16) | (key[i * 4 + 2] << 8) | key[i * 4 + 3];
  let rcon = 1;
  for (let i = 4; i < 44; i += 1) {
    let t = w[i - 1];
    if (i % 4 === 0) {
      t = ((t << 8) | (t >>> 24)) >>> 0;
      t = ((MLI_AES_SBOX[(t >>> 24) & 0xff] << 24) | (MLI_AES_SBOX[(t >>> 16) & 0xff] << 16) | (MLI_AES_SBOX[(t >>> 8) & 0xff] << 8) | MLI_AES_SBOX[t & 0xff]) >>> 0;
      t = (t ^ (rcon << 24)) >>> 0;
      rcon = ((rcon << 1) ^ (rcon & 0x80 ? 0x11b : 0)) & 0xff;
    }
    w[i] = (w[i - 4] ^ t) >>> 0;
  }
  return w;
}

function mliAesEncryptBlock(w, input) {
  const sb = MLI_AES_SBOX;
  const s = new Array(16);
  for (let i = 0; i < 4; i += 1) {
    const v = w[i];
    s[i * 4] = (input[i * 4] ^ ((v >>> 24) & 0xff)) & 0xff;
    s[i * 4 + 1] = (input[i * 4 + 1] ^ ((v >>> 16) & 0xff)) & 0xff;
    s[i * 4 + 2] = (input[i * 4 + 2] ^ ((v >>> 8) & 0xff)) & 0xff;
    s[i * 4 + 3] = (input[i * 4 + 3] ^ (v & 0xff)) & 0xff;
  }
  const t = new Array(16);
  const xt = (b) => ((b << 1) ^ (b & 0x80 ? 0x1b : 0)) & 0xff;
  for (let round = 1; round <= 10; round += 1) {
    for (let c = 0; c < 4; c += 1) {
      for (let r = 0; r < 4; r += 1) t[c * 4 + r] = sb[s[((c + r) % 4) * 4 + r]];
    }
    if (round !== 10) {
      for (let c = 0; c < 4; c += 1) {
        const a0 = t[c * 4];
        const a1 = t[c * 4 + 1];
        const a2 = t[c * 4 + 2];
        const a3 = t[c * 4 + 3];
        const b0 = xt(a0);
        const b1 = xt(a1);
        const b2 = xt(a2);
        const b3 = xt(a3);
        t[c * 4] = b0 ^ b1 ^ a1 ^ a2 ^ a3;
        t[c * 4 + 1] = a0 ^ b1 ^ b2 ^ a2 ^ a3;
        t[c * 4 + 2] = a0 ^ a1 ^ b2 ^ b3 ^ a3;
        t[c * 4 + 3] = b0 ^ a0 ^ a1 ^ a2 ^ b3;
      }
    }
    for (let i = 0; i < 4; i += 1) {
      const v = w[round * 4 + i];
      s[i * 4] = (t[i * 4] ^ ((v >>> 24) & 0xff)) & 0xff;
      s[i * 4 + 1] = (t[i * 4 + 1] ^ ((v >>> 16) & 0xff)) & 0xff;
      s[i * 4 + 2] = (t[i * 4 + 2] ^ ((v >>> 8) & 0xff)) & 0xff;
      s[i * 4 + 3] = (t[i * 4 + 3] ^ (v & 0xff)) & 0xff;
    }
  }
  return s;
}

function mliAesCbcBase64(plain, keyBytes, ivBytes) {
  const w = mliAesExpandKey(keyBytes);
  const padLen = 16 - (plain.length % 16);
  const data = plain.slice();
  for (let i = 0; i < padLen; i += 1) data.push(padLen);
  const out = [];
  let prev = ivBytes.slice();
  for (let off = 0; off < data.length; off += 16) {
    const block = [];
    for (let i = 0; i < 16; i += 1) block.push(data[off + i] ^ prev[i]);
    const enc = mliAesEncryptBlock(w, block);
    for (let i = 0; i < 16; i += 1) out.push(enc[i]);
    prev = enc;
  }
  return mliBytesToBase64(out);
}

// ---- 网易云 weapi ----
const MLI_NETEASE_RSA_N = 'e0b509f6259df8642dbc35662901477df22677ec152b5ff68ace615bb7b725152b3ab17a876aea8a5aa76d2e417629ec4ee341f56135fccf695280104e0312ecbda92557c93870114af6c9d05c4f7f0c3685b7a46bee255932575cce10b424d813cfe4875d3e82047b97ddef52741d546b8e289dc6935b3ece0462db0a22b8e7';
const MLI_WEAPI_IV = mliUtf8Bytes('0102030405060708');
const MLI_WEAPI_PRESET_KEY = '0CoJUm6Qyw8W8jud';
const MLI_WEAPI_BASE62 = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

function mliModPow(base, exp, mod) {
  let result = 1n;
  let b = base % mod;
  let e = exp;
  while (e > 0n) {
    if (e & 1n) result = (result * b) % mod;
    b = (b * b) % mod;
    e >>= 1n;
  }
  return result;
}

function mliRsaEncode(secretKey) {
  const text = secretKey.split('').reverse().join('');
  const m = BigInt('0x' + mliBytesToHex(mliUtf8Bytes(text)));
  return mliModPow(m, 65537n, BigInt('0x' + MLI_NETEASE_RSA_N)).toString(16).padStart(256, '0');
}

function mliWeapiEncrypt(payload) {
  let secretKey = '';
  for (let i = 0; i < 16; i += 1) secretKey += MLI_WEAPI_BASE62[Math.floor(Math.random() * MLI_WEAPI_BASE62.length)];
  const first = mliAesCbcBase64(mliUtf8Bytes(JSON.stringify(payload)), mliUtf8Bytes(MLI_WEAPI_PRESET_KEY), MLI_WEAPI_IV);
  const params = mliAesCbcBase64(mliUtf8Bytes(first), mliUtf8Bytes(secretKey), MLI_WEAPI_IV);
  return { params, encSecKey: mliRsaEncode(secretKey) };
}

// ---- 网易云 eapi（AES-128-ECB，2026-12 客户端扫码通道）----
const MLI_EAPI_KEY = 'e82ckenh8dichen8';
const MLI_EAPI_SEPARATOR = '-36cd479b6b5-';

function mliAesEcbEncryptHex(plain, keyBytes) {
  const w = mliAesExpandKey(keyBytes);
  const padLen = 16 - (plain.length % 16);
  const data = plain.slice();
  for (let i = 0; i < padLen; i += 1) data.push(padLen);
  const out = [];
  for (let off = 0; off < data.length; off += 16) {
    const enc = mliAesEncryptBlock(w, data.slice(off, off + 16));
    for (let i = 0; i < 16; i += 1) out.push(enc[i]);
  }
  return mliBytesToHex(out).toUpperCase();
}

// 对齐 Ncrust EapiCrypto / NeriPlayer NeteaseWebLoginTransport：
// urlPath 把 /eapi/ 换成 /api/，digest = md5("nobody"+path+"use"+json+"md5forencrypt")，
// 明文 = path + "-36cd479b6b5-" + json + "-36cd479b6b5-" + digest，再 AES-128-ECB。
function mliEapiEncrypt(path, payload) {
  const signPath = String(path || '').replace(/^\/eapi\//, '/api/');
  const json = JSON.stringify(payload);
  const digest = mliMd5('nobody' + signPath + 'use' + json + 'md5forencrypt');
  const plain = signPath + MLI_EAPI_SEPARATOR + json + MLI_EAPI_SEPARATOR + digest;
  return mliAesEcbEncryptHex(mliUtf8Bytes(plain), mliUtf8Bytes(MLI_EAPI_KEY));
}

// ---- QQ 扫码 token ----
function mliHash33(text, seed) {
  let e = seed || 0;
  for (let i = 0; i < text.length; i += 1) e += (e << 5) + text.charCodeAt(i);
  return 2147483647 & e;
}

// ---- 二维码 ----
const mliQrFactory = (function () {
    // qrcode-generator v1.4.4 · MIT · Copyright (c) 2009 Kazuhiko Arase
  var qrcode=function(){var t=function(t,r){var e=t,n=g[r],o=null,i=0,a=null,u=[],f={},c=function(t,r){o=function(t){for(var r=new Array(t),e=0;e<t;e+=1){r[e]=new Array(t);for(var n=0;n<t;n+=1)r[e][n]=null}return r}(i=4*e+17),l(0,0),l(i-7,0),l(0,i-7),s(),h(),d(t,r),e>=7&&v(t),null==a&&(a=p(e,n,u)),w(a,r)},l=function(t,r){for(var e=-1;e<=7;e+=1)if(!(t+e<=-1||i<=t+e))for(var n=-1;n<=7;n+=1)r+n<=-1||i<=r+n||(o[t+e][r+n]=0<=e&&e<=6&&(0==n||6==n)||0<=n&&n<=6&&(0==e||6==e)||2<=e&&e<=4&&2<=n&&n<=4)},h=function(){for(var t=8;t<i-8;t+=1)null==o[t][6]&&(o[t][6]=t%2==0);for(var r=8;r<i-8;r+=1)null==o[6][r]&&(o[6][r]=r%2==0)},s=function(){for(var t=B.getPatternPosition(e),r=0;r<t.length;r+=1)for(var n=0;n<t.length;n+=1){var i=t[r],a=t[n];if(null==o[i][a])for(var u=-2;u<=2;u+=1)for(var f=-2;f<=2;f+=1)o[i+u][a+f]=-2==u||2==u||-2==f||2==f||0==u&&0==f}},v=function(t){for(var r=B.getBCHTypeNumber(e),n=0;n<18;n+=1){var a=!t&&1==(r>>n&1);o[Math.floor(n/3)][n%3+i-8-3]=a}for(n=0;n<18;n+=1){a=!t&&1==(r>>n&1);o[n%3+i-8-3][Math.floor(n/3)]=a}},d=function(t,r){for(var e=n<<3|r,a=B.getBCHTypeInfo(e),u=0;u<15;u+=1){var f=!t&&1==(a>>u&1);u<6?o[u][8]=f:u<8?o[u+1][8]=f:o[i-15+u][8]=f}for(u=0;u<15;u+=1){f=!t&&1==(a>>u&1);u<8?o[8][i-u-1]=f:u<9?o[8][15-u-1+1]=f:o[8][15-u-1]=f}o[i-8][8]=!t},w=function(t,r){for(var e=-1,n=i-1,a=7,u=0,f=B.getMaskFunction(r),c=i-1;c>0;c-=2)for(6==c&&(c-=1);;){for(var g=0;g<2;g+=1)if(null==o[n][c-g]){var l=!1;u<t.length&&(l=1==(t[u]>>>a&1)),f(n,c-g)&&(l=!l),o[n][c-g]=l,-1==(a-=1)&&(u+=1,a=7)}if((n+=e)<0||i<=n){n-=e,e=-e;break}}},p=function(t,r,e){for(var n=A.getRSBlocks(t,r),o=b(),i=0;i<e.length;i+=1){var a=e[i];o.put(a.getMode(),4),o.put(a.getLength(),B.getLengthInBits(a.getMode(),t)),a.write(o)}var u=0;for(i=0;i<n.length;i+=1)u+=n[i].dataCount;if(o.getLengthInBits()>8*u)throw"code length overflow. ("+o.getLengthInBits()+">"+8*u+")";for(o.getLengthInBits()+4<=8*u&&o.put(0,4);o.getLengthInBits()%8!=0;)o.putBit(!1);for(;!(o.getLengthInBits()>=8*u||(o.put(236,8),o.getLengthInBits()>=8*u));)o.put(17,8);return function(t,r){for(var e=0,n=0,o=0,i=new Array(r.length),a=new Array(r.length),u=0;u<r.length;u+=1){var f=r[u].dataCount,c=r[u].totalCount-f;n=Math.max(n,f),o=Math.max(o,c),i[u]=new Array(f);for(var g=0;g<i[u].length;g+=1)i[u][g]=255&t.getBuffer()[g+e];e+=f;var l=B.getErrorCorrectPolynomial(c),h=k(i[u],l.getLength()-1).mod(l);for(a[u]=new Array(l.getLength()-1),g=0;g<a[u].length;g+=1){var s=g+h.getLength()-a[u].length;a[u][g]=s>=0?h.getAt(s):0}}var v=0;for(g=0;g<r.length;g+=1)v+=r[g].totalCount;var d=new Array(v),w=0;for(g=0;g<n;g+=1)for(u=0;u<r.length;u+=1)g<i[u].length&&(d[w]=i[u][g],w+=1);for(g=0;g<o;g+=1)for(u=0;u<r.length;u+=1)g<a[u].length&&(d[w]=a[u][g],w+=1);return d}(o,n)};f.addData=function(t,r){var e=null;switch(r=r||"Byte"){case"Numeric":e=M(t);break;case"Alphanumeric":e=x(t);break;case"Byte":e=m(t);break;case"Kanji":e=L(t);break;default:throw"mode:"+r}u.push(e),a=null},f.isDark=function(t,r){if(t<0||i<=t||r<0||i<=r)throw t+","+r;return o[t][r]},f.getModuleCount=function(){return i},f.make=function(){if(e<1){for(var t=1;t<40;t++){for(var r=A.getRSBlocks(t,n),o=b(),i=0;i<u.length;i++){var a=u[i];o.put(a.getMode(),4),o.put(a.getLength(),B.getLengthInBits(a.getMode(),t)),a.write(o)}var g=0;for(i=0;i<r.length;i++)g+=r[i].dataCount;if(o.getLengthInBits()<=8*g)break}e=t}c(!1,function(){for(var t=0,r=0,e=0;e<8;e+=1){c(!0,e);var n=B.getLostPoint(f);(0==e||t>n)&&(t=n,r=e)}return r}())},f.createTableTag=function(t,r){t=t||2;var e="";e+='<table style="',e+=" border-width: 0px; border-style: none;",e+=" border-collapse: collapse;",e+=" padding: 0px; margin: "+(r=void 0===r?4*t:r)+"px;",e+='">',e+="<tbody>";for(var n=0;n<f.getModuleCount();n+=1){e+="<tr>";for(var o=0;o<f.getModuleCount();o+=1)e+='<td style="',e+=" border-width: 0px; border-style: none;",e+=" border-collapse: collapse;",e+=" padding: 0px; margin: 0px;",e+=" width: "+t+"px;",e+=" height: "+t+"px;",e+=" background-color: ",e+=f.isDark(n,o)?"#000000":"#ffffff",e+=";",e+='"/>';e+="</tr>"}return e+="</tbody>",e+="</table>"},f.createSvgTag=function(t,r,e,n){var o={};"object"==typeof arguments[0]&&(t=(o=arguments[0]).cellSize,r=o.margin,e=o.alt,n=o.title),t=t||2,r=void 0===r?4*t:r,(e="string"==typeof e?{text:e}:e||{}).text=e.text||null,e.id=e.text?e.id||"qrcode-description":null,(n="string"==typeof n?{text:n}:n||{}).text=n.text||null,n.id=n.text?n.id||"qrcode-title":null;var i,a,u,c,g=f.getModuleCount()*t+2*r,l="";for(c="l"+t+",0 0,"+t+" -"+t+",0 0,-"+t+"z ",l+='<svg version="1.1" xmlns="http://www.w3.org/2000/svg"',l+=o.scalable?"":' width="'+g+'px" height="'+g+'px"',l+=' viewBox="0 0 '+g+" "+g+'" ',l+=' preserveAspectRatio="xMinYMin meet"',l+=n.text||e.text?' role="img" aria-labelledby="'+y([n.id,e.id].join(" ").trim())+'"':"",l+=">",l+=n.text?'<title id="'+y(n.id)+'">'+y(n.text)+"</title>":"",l+=e.text?'<description id="'+y(e.id)+'">'+y(e.text)+"</description>":"",l+='<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>',l+='<path d="',a=0;a<f.getModuleCount();a+=1)for(u=a*t+r,i=0;i<f.getModuleCount();i+=1)f.isDark(a,i)&&(l+="M"+(i*t+r)+","+u+c);return l+='" stroke="transparent" fill="black"/>',l+="</svg>"},f.createDataURL=function(t,r){t=t||2,r=void 0===r?4*t:r;var e=f.getModuleCount()*t+2*r,n=r,o=e-r;return I(e,e,function(r,e){if(n<=r&&r<o&&n<=e&&e<o){var i=Math.floor((r-n)/t),a=Math.floor((e-n)/t);return f.isDark(a,i)?0:1}return 1})},f.createImgTag=function(t,r,e){t=t||2,r=void 0===r?4*t:r;var n=f.getModuleCount()*t+2*r,o="";return o+="<img",o+=' src="',o+=f.createDataURL(t,r),o+='"',o+=' width="',o+=n,o+='"',o+=' height="',o+=n,o+='"',e&&(o+=' alt="',o+=y(e),o+='"'),o+="/>"};var y=function(t){for(var r="",e=0;e<t.length;e+=1){var n=t.charAt(e);switch(n){case"<":r+="&lt;";break;case">":r+="&gt;";break;case"&":r+="&amp;";break;case'"':r+="&quot;";break;default:r+=n}}return r};return f.createASCII=function(t,r){if((t=t||1)<2)return function(t){t=void 0===t?2:t;var r,e,n,o,i,a=1*f.getModuleCount()+2*t,u=t,c=a-t,g={"██":"█","█ ":"▀"," █":"▄","  ":" "},l={"██":"▀","█ ":"▀"," █":" ","  ":" "},h="";for(r=0;r<a;r+=2){for(n=Math.floor((r-u)/1),o=Math.floor((r+1-u)/1),e=0;e<a;e+=1)i="█",u<=e&&e<c&&u<=r&&r<c&&f.isDark(n,Math.floor((e-u)/1))&&(i=" "),u<=e&&e<c&&u<=r+1&&r+1<c&&f.isDark(o,Math.floor((e-u)/1))?i+=" ":i+="█",h+=t<1&&r+1>=c?l[i]:g[i];h+="\n"}return a%2&&t>0?h.substring(0,h.length-a-1)+Array(a+1).join("▀"):h.substring(0,h.length-1)}(r);t-=1,r=void 0===r?2*t:r;var e,n,o,i,a=f.getModuleCount()*t+2*r,u=r,c=a-r,g=Array(t+1).join("██"),l=Array(t+1).join("  "),h="",s="";for(e=0;e<a;e+=1){for(o=Math.floor((e-u)/t),s="",n=0;n<a;n+=1)i=1,u<=n&&n<c&&u<=e&&e<c&&f.isDark(o,Math.floor((n-u)/t))&&(i=0),s+=i?g:l;for(o=0;o<t;o+=1)h+=s+"\n"}return h.substring(0,h.length-1)},f.renderTo2dContext=function(t,r){r=r||2;for(var e=f.getModuleCount(),n=0;n<e;n++)for(var o=0;o<e;o++)t.fillStyle=f.isDark(n,o)?"black":"white",t.fillRect(o*r,n*r,r,r)},f};t.stringToBytes=(t.stringToBytesFuncs={default:function(t){for(var r=[],e=0;e<t.length;e+=1){var n=t.charCodeAt(e);r.push(255&n)}return r}}).default,t.createStringToBytes=function(t,r){var e=function(){for(var e=S(t),n=function(){var t=e.read();if(-1==t)throw"eof";return t},o=0,i={};;){var a=e.read();if(-1==a)break;var u=n(),f=n()<<8|n();i[String.fromCharCode(a<<8|u)]=f,o+=1}if(o!=r)throw o+" != "+r;return i}(),n="?".charCodeAt(0);return function(t){for(var r=[],o=0;o<t.length;o+=1){var i=t.charCodeAt(o);if(i<128)r.push(i);else{var a=e[t.charAt(o)];"number"==typeof a?(255&a)==a?r.push(a):(r.push(a>>>8),r.push(255&a)):r.push(n)}}return r}};var r,e,n,o,i,a=1,u=2,f=4,c=8,g={L:1,M:0,Q:3,H:2},l=0,h=1,s=2,v=3,d=4,w=5,p=6,y=7,B=(r=[[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50],[6,30,54],[6,32,58],[6,34,62],[6,26,46,66],[6,26,48,70],[6,26,50,74],[6,30,54,78],[6,30,56,82],[6,30,58,86],[6,34,62,90],[6,28,50,72,94],[6,26,50,74,98],[6,30,54,78,102],[6,28,54,80,106],[6,32,58,84,110],[6,30,58,86,114],[6,34,62,90,118],[6,26,50,74,98,122],[6,30,54,78,102,126],[6,26,52,78,104,130],[6,30,56,82,108,134],[6,34,60,86,112,138],[6,30,58,86,114,142],[6,34,62,90,118,146],[6,30,54,78,102,126,150],[6,24,50,76,102,128,154],[6,28,54,80,106,132,158],[6,32,58,84,110,136,162],[6,26,54,82,110,138,166],[6,30,58,86,114,142,170]],e=1335,n=7973,i=function(t){for(var r=0;0!=t;)r+=1,t>>>=1;return r},(o={}).getBCHTypeInfo=function(t){for(var r=t<<10;i(r)-i(e)>=0;)r^=e<<i(r)-i(e);return 21522^(t<<10|r)},o.getBCHTypeNumber=function(t){for(var r=t<<12;i(r)-i(n)>=0;)r^=n<<i(r)-i(n);return t<<12|r},o.getPatternPosition=function(t){return r[t-1]},o.getMaskFunction=function(t){switch(t){case l:return function(t,r){return(t+r)%2==0};case h:return function(t,r){return t%2==0};case s:return function(t,r){return r%3==0};case v:return function(t,r){return(t+r)%3==0};case d:return function(t,r){return(Math.floor(t/2)+Math.floor(r/3))%2==0};case w:return function(t,r){return t*r%2+t*r%3==0};case p:return function(t,r){return(t*r%2+t*r%3)%2==0};case y:return function(t,r){return(t*r%3+(t+r)%2)%2==0};default:throw"bad maskPattern:"+t}},o.getErrorCorrectPolynomial=function(t){for(var r=k([1],0),e=0;e<t;e+=1)r=r.multiply(k([1,C.gexp(e)],0));return r},o.getLengthInBits=function(t,r){if(1<=r&&r<10)switch(t){case a:return 10;case u:return 9;case f:case c:return 8;default:throw"mode:"+t}else if(r<27)switch(t){case a:return 12;case u:return 11;case f:return 16;case c:return 10;default:throw"mode:"+t}else{if(!(r<41))throw"type:"+r;switch(t){case a:return 14;case u:return 13;case f:return 16;case c:return 12;default:throw"mode:"+t}}},o.getLostPoint=function(t){for(var r=t.getModuleCount(),e=0,n=0;n<r;n+=1)for(var o=0;o<r;o+=1){for(var i=0,a=t.isDark(n,o),u=-1;u<=1;u+=1)if(!(n+u<0||r<=n+u))for(var f=-1;f<=1;f+=1)o+f<0||r<=o+f||0==u&&0==f||a==t.isDark(n+u,o+f)&&(i+=1);i>5&&(e+=3+i-5)}for(n=0;n<r-1;n+=1)for(o=0;o<r-1;o+=1){var c=0;t.isDark(n,o)&&(c+=1),t.isDark(n+1,o)&&(c+=1),t.isDark(n,o+1)&&(c+=1),t.isDark(n+1,o+1)&&(c+=1),0!=c&&4!=c||(e+=3)}for(n=0;n<r;n+=1)for(o=0;o<r-6;o+=1)t.isDark(n,o)&&!t.isDark(n,o+1)&&t.isDark(n,o+2)&&t.isDark(n,o+3)&&t.isDark(n,o+4)&&!t.isDark(n,o+5)&&t.isDark(n,o+6)&&(e+=40);for(o=0;o<r;o+=1)for(n=0;n<r-6;n+=1)t.isDark(n,o)&&!t.isDark(n+1,o)&&t.isDark(n+2,o)&&t.isDark(n+3,o)&&t.isDark(n+4,o)&&!t.isDark(n+5,o)&&t.isDark(n+6,o)&&(e+=40);var g=0;for(o=0;o<r;o+=1)for(n=0;n<r;n+=1)t.isDark(n,o)&&(g+=1);return e+=Math.abs(100*g/r/r-50)/5*10},o),C=function(){for(var t=new Array(256),r=new Array(256),e=0;e<8;e+=1)t[e]=1<<e;for(e=8;e<256;e+=1)t[e]=t[e-4]^t[e-5]^t[e-6]^t[e-8];for(e=0;e<255;e+=1)r[t[e]]=e;var n={glog:function(t){if(t<1)throw"glog("+t+")";return r[t]},gexp:function(r){for(;r<0;)r+=255;for(;r>=256;)r-=255;return t[r]}};return n}();function k(t,r){if(void 0===t.length)throw t.length+"/"+r;var e=function(){for(var e=0;e<t.length&&0==t[e];)e+=1;for(var n=new Array(t.length-e+r),o=0;o<t.length-e;o+=1)n[o]=t[o+e];return n}(),n={getAt:function(t){return e[t]},getLength:function(){return e.length},multiply:function(t){for(var r=new Array(n.getLength()+t.getLength()-1),e=0;e<n.getLength();e+=1)for(var o=0;o<t.getLength();o+=1)r[e+o]^=C.gexp(C.glog(n.getAt(e))+C.glog(t.getAt(o)));return k(r,0)},mod:function(t){if(n.getLength()-t.getLength()<0)return n;for(var r=C.glog(n.getAt(0))-C.glog(t.getAt(0)),e=new Array(n.getLength()),o=0;o<n.getLength();o+=1)e[o]=n.getAt(o);for(o=0;o<t.getLength();o+=1)e[o]^=C.gexp(C.glog(t.getAt(o))+r);return k(e,0).mod(t)}};return n}var A=function(){var t=[[1,26,19],[1,26,16],[1,26,13],[1,26,9],[1,44,34],[1,44,28],[1,44,22],[1,44,16],[1,70,55],[1,70,44],[2,35,17],[2,35,13],[1,100,80],[2,50,32],[2,50,24],[4,25,9],[1,134,108],[2,67,43],[2,33,15,2,34,16],[2,33,11,2,34,12],[2,86,68],[4,43,27],[4,43,19],[4,43,15],[2,98,78],[4,49,31],[2,32,14,4,33,15],[4,39,13,1,40,14],[2,121,97],[2,60,38,2,61,39],[4,40,18,2,41,19],[4,40,14,2,41,15],[2,146,116],[3,58,36,2,59,37],[4,36,16,4,37,17],[4,36,12,4,37,13],[2,86,68,2,87,69],[4,69,43,1,70,44],[6,43,19,2,44,20],[6,43,15,2,44,16],[4,101,81],[1,80,50,4,81,51],[4,50,22,4,51,23],[3,36,12,8,37,13],[2,116,92,2,117,93],[6,58,36,2,59,37],[4,46,20,6,47,21],[7,42,14,4,43,15],[4,133,107],[8,59,37,1,60,38],[8,44,20,4,45,21],[12,33,11,4,34,12],[3,145,115,1,146,116],[4,64,40,5,65,41],[11,36,16,5,37,17],[11,36,12,5,37,13],[5,109,87,1,110,88],[5,65,41,5,66,42],[5,54,24,7,55,25],[11,36,12,7,37,13],[5,122,98,1,123,99],[7,73,45,3,74,46],[15,43,19,2,44,20],[3,45,15,13,46,16],[1,135,107,5,136,108],[10,74,46,1,75,47],[1,50,22,15,51,23],[2,42,14,17,43,15],[5,150,120,1,151,121],[9,69,43,4,70,44],[17,50,22,1,51,23],[2,42,14,19,43,15],[3,141,113,4,142,114],[3,70,44,11,71,45],[17,47,21,4,48,22],[9,39,13,16,40,14],[3,135,107,5,136,108],[3,67,41,13,68,42],[15,54,24,5,55,25],[15,43,15,10,44,16],[4,144,116,4,145,117],[17,68,42],[17,50,22,6,51,23],[19,46,16,6,47,17],[2,139,111,7,140,112],[17,74,46],[7,54,24,16,55,25],[34,37,13],[4,151,121,5,152,122],[4,75,47,14,76,48],[11,54,24,14,55,25],[16,45,15,14,46,16],[6,147,117,4,148,118],[6,73,45,14,74,46],[11,54,24,16,55,25],[30,46,16,2,47,17],[8,132,106,4,133,107],[8,75,47,13,76,48],[7,54,24,22,55,25],[22,45,15,13,46,16],[10,142,114,2,143,115],[19,74,46,4,75,47],[28,50,22,6,51,23],[33,46,16,4,47,17],[8,152,122,4,153,123],[22,73,45,3,74,46],[8,53,23,26,54,24],[12,45,15,28,46,16],[3,147,117,10,148,118],[3,73,45,23,74,46],[4,54,24,31,55,25],[11,45,15,31,46,16],[7,146,116,7,147,117],[21,73,45,7,74,46],[1,53,23,37,54,24],[19,45,15,26,46,16],[5,145,115,10,146,116],[19,75,47,10,76,48],[15,54,24,25,55,25],[23,45,15,25,46,16],[13,145,115,3,146,116],[2,74,46,29,75,47],[42,54,24,1,55,25],[23,45,15,28,46,16],[17,145,115],[10,74,46,23,75,47],[10,54,24,35,55,25],[19,45,15,35,46,16],[17,145,115,1,146,116],[14,74,46,21,75,47],[29,54,24,19,55,25],[11,45,15,46,46,16],[13,145,115,6,146,116],[14,74,46,23,75,47],[44,54,24,7,55,25],[59,46,16,1,47,17],[12,151,121,7,152,122],[12,75,47,26,76,48],[39,54,24,14,55,25],[22,45,15,41,46,16],[6,151,121,14,152,122],[6,75,47,34,76,48],[46,54,24,10,55,25],[2,45,15,64,46,16],[17,152,122,4,153,123],[29,74,46,14,75,47],[49,54,24,10,55,25],[24,45,15,46,46,16],[4,152,122,18,153,123],[13,74,46,32,75,47],[48,54,24,14,55,25],[42,45,15,32,46,16],[20,147,117,4,148,118],[40,75,47,7,76,48],[43,54,24,22,55,25],[10,45,15,67,46,16],[19,148,118,6,149,119],[18,75,47,31,76,48],[34,54,24,34,55,25],[20,45,15,61,46,16]],r=function(t,r){var e={};return e.totalCount=t,e.dataCount=r,e},e={};return e.getRSBlocks=function(e,n){var o=function(r,e){switch(e){case g.L:return t[4*(r-1)+0];case g.M:return t[4*(r-1)+1];case g.Q:return t[4*(r-1)+2];case g.H:return t[4*(r-1)+3];default:return}}(e,n);if(void 0===o)throw"bad rs block @ typeNumber:"+e+"/errorCorrectionLevel:"+n;for(var i=o.length/3,a=[],u=0;u<i;u+=1)for(var f=o[3*u+0],c=o[3*u+1],l=o[3*u+2],h=0;h<f;h+=1)a.push(r(c,l));return a},e}(),b=function(){var t=[],r=0,e={getBuffer:function(){return t},getAt:function(r){var e=Math.floor(r/8);return 1==(t[e]>>>7-r%8&1)},put:function(t,r){for(var n=0;n<r;n+=1)e.putBit(1==(t>>>r-n-1&1))},getLengthInBits:function(){return r},putBit:function(e){var n=Math.floor(r/8);t.length<=n&&t.push(0),e&&(t[n]|=128>>>r%8),r+=1}};return e},M=function(t){var r=a,e=t,n={getMode:function(){return r},getLength:function(t){return e.length},write:function(t){for(var r=e,n=0;n+2<r.length;)t.put(o(r.substring(n,n+3)),10),n+=3;n<r.length&&(r.length-n==1?t.put(o(r.substring(n,n+1)),4):r.length-n==2&&t.put(o(r.substring(n,n+2)),7))}},o=function(t){for(var r=0,e=0;e<t.length;e+=1)r=10*r+i(t.charAt(e));return r},i=function(t){if("0"<=t&&t<="9")return t.charCodeAt(0)-"0".charCodeAt(0);throw"illegal char :"+t};return n},x=function(t){var r=u,e=t,n={getMode:function(){return r},getLength:function(t){return e.length},write:function(t){for(var r=e,n=0;n+1<r.length;)t.put(45*o(r.charAt(n))+o(r.charAt(n+1)),11),n+=2;n<r.length&&t.put(o(r.charAt(n)),6)}},o=function(t){if("0"<=t&&t<="9")return t.charCodeAt(0)-"0".charCodeAt(0);if("A"<=t&&t<="Z")return t.charCodeAt(0)-"A".charCodeAt(0)+10;switch(t){case" ":return 36;case"$":return 37;case"%":return 38;case"*":return 39;case"+":return 40;case"-":return 41;case".":return 42;case"/":return 43;case":":return 44;default:throw"illegal char :"+t}};return n},m=function(r){var e=f,n=t.stringToBytes(r),o={getMode:function(){return e},getLength:function(t){return n.length},write:function(t){for(var r=0;r<n.length;r+=1)t.put(n[r],8)}};return o},L=function(r){var e=c,n=t.stringToBytesFuncs.SJIS;if(!n)throw"sjis not supported.";!function(){var t=n("友");if(2!=t.length||38726!=(t[0]<<8|t[1]))throw"sjis not supported."}();var o=n(r),i={getMode:function(){return e},getLength:function(t){return~~(o.length/2)},write:function(t){for(var r=o,e=0;e+1<r.length;){var n=(255&r[e])<<8|255&r[e+1];if(33088<=n&&n<=40956)n-=33088;else{if(!(57408<=n&&n<=60351))throw"illegal char at "+(e+1)+"/"+n;n-=49472}n=192*(n>>>8&255)+(255&n),t.put(n,13),e+=2}if(e<r.length)throw"illegal char at "+(e+1)}};return i},D=function(){var t=[],r={writeByte:function(r){t.push(255&r)},writeShort:function(t){r.writeByte(t),r.writeByte(t>>>8)},writeBytes:function(t,e,n){e=e||0,n=n||t.length;for(var o=0;o<n;o+=1)r.writeByte(t[o+e])},writeString:function(t){for(var e=0;e<t.length;e+=1)r.writeByte(t.charCodeAt(e))},toByteArray:function(){return t},toString:function(){var r="";r+="[";for(var e=0;e<t.length;e+=1)e>0&&(r+=","),r+=t[e];return r+="]"}};return r},S=function(t){var r=t,e=0,n=0,o=0,i={read:function(){for(;o<8;){if(e>=r.length){if(0==o)return-1;throw"unexpected end of file./"+o}var t=r.charAt(e);if(e+=1,"="==t)return o=0,-1;t.match(/^\s$/)||(n=n<<6|a(t.charCodeAt(0)),o+=6)}var i=n>>>o-8&255;return o-=8,i}},a=function(t){if(65<=t&&t<=90)return t-65;if(97<=t&&t<=122)return t-97+26;if(48<=t&&t<=57)return t-48+52;if(43==t)return 62;if(47==t)return 63;throw"c:"+t};return i},I=function(t,r,e){for(var n=function(t,r){var e=t,n=r,o=new Array(t*r),i={setPixel:function(t,r,n){o[r*e+t]=n},write:function(t){t.writeString("GIF87a"),t.writeShort(e),t.writeShort(n),t.writeByte(128),t.writeByte(0),t.writeByte(0),t.writeByte(0),t.writeByte(0),t.writeByte(0),t.writeByte(255),t.writeByte(255),t.writeByte(255),t.writeString(","),t.writeShort(0),t.writeShort(0),t.writeShort(e),t.writeShort(n),t.writeByte(0);var r=a(2);t.writeByte(2);for(var o=0;r.length-o>255;)t.writeByte(255),t.writeBytes(r,o,255),o+=255;t.writeByte(r.length-o),t.writeBytes(r,o,r.length-o),t.writeByte(0),t.writeString(";")}},a=function(t){for(var r=1<<t,e=1+(1<<t),n=t+1,i=u(),a=0;a<r;a+=1)i.add(String.fromCharCode(a));i.add(String.fromCharCode(r)),i.add(String.fromCharCode(e));var f,c,g,l=D(),h=(f=l,c=0,g=0,{write:function(t,r){if(t>>>r!=0)throw"length over";for(;c+r>=8;)f.writeByte(255&(t<<c|g)),r-=8-c,t>>>=8-c,g=0,c=0;g|=t<<c,c+=r},flush:function(){c>0&&f.writeByte(g)}});h.write(r,n);var s=0,v=String.fromCharCode(o[s]);for(s+=1;s<o.length;){var d=String.fromCharCode(o[s]);s+=1,i.contains(v+d)?v+=d:(h.write(i.indexOf(v),n),i.size()<4095&&(i.size()==1<<n&&(n+=1),i.add(v+d)),v=d)}return h.write(i.indexOf(v),n),h.write(e,n),h.flush(),l.toByteArray()},u=function(){var t={},r=0,e={add:function(n){if(e.contains(n))throw"dup key:"+n;t[n]=r,r+=1},size:function(){return r},indexOf:function(r){return t[r]},contains:function(r){return void 0!==t[r]}};return e};return i}(t,r),o=0;o<r;o+=1)for(var i=0;i<t;i+=1)n.setPixel(i,o,e(i,o));var a=D();n.write(a);for(var u=function(){var t=0,r=0,e=0,n="",o={},i=function(t){n+=String.fromCharCode(a(63&t))},a=function(t){if(t<0);else{if(t<26)return 65+t;if(t<52)return t-26+97;if(t<62)return t-52+48;if(62==t)return 43;if(63==t)return 47}throw"n:"+t};return o.writeByte=function(n){for(t=t<<8|255&n,r+=8,e+=1;r>=6;)i(t>>>r-6),r-=6},o.flush=function(){if(r>0&&(i(t<<6-r),t=0,r=0),e%3!=0)for(var o=3-e%3,a=0;a<o;a+=1)n+="="},o.toString=function(){return n},o}(),f=a.toByteArray(),c=0;c<f.length;c+=1)u.writeByte(f[c]);return u.flush(),"data:image/gif;base64,"+u};return t}();qrcode.stringToBytesFuncs["UTF-8"]=function(t){return function(t){for(var r=[],e=0;e<t.length;e++){var n=t.charCodeAt(e);n<128?r.push(n):n<2048?r.push(192|n>>6,128|63&n):n<55296||n>=57344?r.push(224|n>>12,128|n>>6&63,128|63&n):(e++,n=65536+((1023&n)<<10|1023&t.charCodeAt(e)),r.push(240|n>>18,128|n>>12&63,128|n>>6&63,128|63&n))}return r}(t)},function(t){"function"==typeof define&&define.amd?define([],t):"object"==typeof exports&&(module.exports=t())}(function(){return qrcode});
  return qrcode;
})();

function mliQrSvgDataUri(text, quietZone) {
  const qr = mliQrFactory(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const quiet = typeof quietZone === 'number' ? quietZone : 2;
  const total = n + quiet * 2;
  let path = '';
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      if (qr.isDark(y, x)) path += `M${x + quiet} ${y + quiet}h1v1h-1z`;
    }
  }
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges">` +
    `<rect width="${total}" height="${total}" fill="#FFFFFF"/>` +
    `<path d="${path}" fill="#000000"/></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

// 离线编码的真位图二维码（GIF data URI）：面板 <img> 与安卓/桌面相册原生落盘都能解码，
// 避免 SVG 被当成位图存进相册后变成打不开的坏图。
function mliQrBitmapDataUri(text, quietZone, cellSize) {
  const qr = mliQrFactory(0, 'M');
  qr.addData(text);
  qr.make();
  const quiet = typeof quietZone === 'number' ? quietZone : 2;
  const cell = typeof cellSize === 'number' && cellSize > 0 ? cellSize : 4;
  return qr.createDataURL(cell, quiet * cell);
}

// 归一化图片地址：裸 base64 补 data URI 前缀；已是 data URI / http 地址则原样返回。
function mliNormalizeImageDataUri(src) {
  if (!src || typeof src !== 'string') return '';
  let uri = src;
  if (!/^data:|^https?:\/\//.test(uri)) uri = 'data:image/png;base64,' + uri;
  return uri;
}

// 把位图嵌进正方形 SVG 画布：宿主图块是固定正方形 object-cover，正方形 SVG 不会横向溢出被裁；
// 宽幅验证码位图在画布内按 meet 完整保留，字符不再被左右切掉。注意：内嵌 data URI 只写原始串，
// 不要再次 encodeURIComponent（双重编码会让 <image> 解不出图而空白）。
function mliSquareEmbedSvg(dataUri) {
  if (!dataUri || typeof dataUri !== 'string') return '';
  let uri = dataUri;
  if (!/^data:|^https?:\/\//.test(uri)) uri = 'data:image/png;base64,' + uri;
  if (uri.startsWith('data:image/svg+xml')) return uri;
  const s = 260;
  const pad = 14;
  const inner = s - pad * 2;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 ${s} ${s}" preserveAspectRatio="xMidYMid meet">` +
    `<rect width="${s}" height="${s}" fill="#FFFFFF"/>` +
    `<image href="${uri}" x="${pad}" y="${pad}" width="${inner}" height="${inner}" preserveAspectRatio="xMidYMid meet"/>` +
    `</svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

// 供 teardown 释放二维码轮询定时器
let mliActiveQrStop = null;

module.exports = defineMelunePlugin({
  async setup(ctx) {
    let prefs = await ctx.storage.get(STORAGE_PREFS_KEY, {
      dedupeTracks: true,
      createPrivate: false,
      gentleMode: false,
    });
    prefs = {
      dedupeTracks: prefs && typeof prefs.dedupeTracks === 'boolean' ? prefs.dedupeTracks : true,
      createPrivate: Boolean(prefs && prefs.createPrivate),
      gentleMode: Boolean(prefs && prefs.gentleMode),
    };

    let accounts = await ctx.storage.get(STORAGE_ACCOUNTS_KEY, {});
    if (!accounts || typeof accounts !== 'object') accounts = {};
    let loginDrafts = await ctx.storage.get(STORAGE_DRAFTS_KEY, {});
    if (!loginDrafts || typeof loginDrafts !== 'object') loginDrafts = {};
    let history = await ctx.storage.get(STORAGE_HISTORY_KEY, []);
    if (!Array.isArray(history)) history = [];
    let savedCheckpoint = await ctx.storage.get(STORAGE_CHECKPOINT_KEY, null);
    if (!savedCheckpoint || !Array.isArray(savedCheckpoint.results) || !savedCheckpoint.results.length) {
      savedCheckpoint = null;
    }

    let platform = 'netease';
    let phase = 'source'; // 'source' | 'parsing' | 'matching' | 'ready' | 'importing' | 'done'
    let errorMessage = '';
    let sourceLabel = '';
    let playlistName = '';
    let sourceTracks = [];
    let previewItems = [];
    let matchedChecked = 0;
    let fetchDone = 0;
    let fetchTotal = 0;
    let writeDone = 0;
    let writeTotal = 0;
    let writeTargetLabel = '';
    let stopRequested = false;
    let userPlaylists = [];
    let loadingPlaylists = false;
    let targetPlaylistMode = 'new';
    let selectedPlaylistId = '';
    let createdPlaylistId = '';
    let lastImportedSummary = '';
    let lastImportedSongs = [];
    let truncatedFromTotal = 0;
    let runSeq = 0;

    // 账号歌单浏览状态
    let accountPlaylists = [];
    let accountLoading = false;
    let accountError = '';
    let cookieInput = '';
    let linkInput = '';
    let textInput = '';
    let hostPlaylists = [];
    let hostLoading = false;

// 登录中心状态（手机号 / 验证码 / 扫码直登）
    let loginMethod = 'phone'; // 'phone' | 'qr' | 'cookie'
    let loginPhone = '';
    let loginPassword = '';
    let loginCaptcha = '';
    let loginBusy = false;
    let loginTip = '';
    let smsCooldownUntil = 0;
    let qrSession = null;
    let qrPollTimer = null;
    let qrPollSeq = 0;
    let qqExchangeFail = '';
    let qqCaptchaImage = '';
    let qqCaptchaKey = '';
    let qqCaptchaAnswer = '';
    let qqCaptchaCookie = '';
    let qqCaptchaVcode = '';

    // 预览筛选与单曲替换
    let previewFilter = 'all';
    let previewKeyword = '';
    let previewLimit = PREVIEW_PAGE_SIZE;
    let swapTargetIdx = -1;
    let swapQuery = '';
    let swapCandidates = [];
    let swapSearching = false;
    let directHashMode = false;

    async function savePrefs(patch) {
      prefs = { ...prefs, ...patch };
      await ctx.storage.set(STORAGE_PREFS_KEY, prefs);
      ctx.ui.refreshPanel();
    }

    async function saveAccounts() {
      await ctx.storage.set(STORAGE_ACCOUNTS_KEY, accounts);
    }

    async function saveDrafts() {
      await ctx.storage.set(STORAGE_DRAFTS_KEY, loginDrafts);
    }

    // 只有真实凭证（cookie / uid / uin）才算已登录；仅存的手机号草稿不计入
    function mliHasCredential(acc) {
      return Boolean(acc && (acc.cookie || acc.uid || acc.uin));
    }

    async function saveCheckpointSnapshot(checkedCount, items) {
      if (!sourceTracks.length) return;
      const snap = {
        version: 1,
        platform,
        sourceLabel,
        playlistName,
        directHashMode,
        sourceTracks: sourceTracks.map((t) => ({
          title: t.title,
          artist: t.artist || '',
          durationSec: Number(t.durationSec || 0),
        })),
        cursor: Math.min(checkedCount, sourceTracks.length),
        results: items.map((it) => ({
          match: compactSongForCheckpoint(it.match),
          score: Number(it.score || 0),
          included: Boolean(it.included),
        })),
        updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      };
      savedCheckpoint = snap;
      await ctx.storage.set(STORAGE_CHECKPOINT_KEY, snap);
    }

    async function clearCheckpointSnapshot() {
      savedCheckpoint = null;
      await ctx.storage.remove(STORAGE_CHECKPOINT_KEY);
    }

// ---------------- 登录中心：手机号 / 验证码 / 扫码 直登 ----------------
    // 全部请求走 ctx.http.request（可读多枚 Set-Cookie），登录成功后复用原有 Cookie 登录与歌单拉取流程。
    const NET_EASE_HDR = {
      'User-Agent': IPHONE_UA,
      Referer: 'https://music.163.com/',
      Accept: 'application/json, text/plain, */*',
    };

    function mliMaskPhone(p) {
      const s = String(p || '');
      return s.length >= 11 ? s.slice(0, 3) + '****' + s.slice(-4) : s;
    }

    function mliCanNativeLogin() {
      return Boolean(ctx.http && typeof ctx.http.request === 'function');
    }

    // 把二维码位图保存到本机相册 / 图片目录。ctx 白名单未暴露图片落盘时，
    // 依次尝试桌面 Tauri 内部命令与安卓 Capacitor 插件；都不可用则返回 false 由上层复制链接。
    // qrText：离线编码二维码的原始串，SVG 无法被原生相册当位图解码时，用它重编码为 GIF 位图。
    async function mliSaveQrImage(dataUri, fileName, qrText) {
      let uri = dataUri;
      if ((!uri || typeof uri !== 'string') && qrText) uri = mliQrBitmapDataUri(qrText, 2, 8);
      if (!uri) return { ok: false, reason: 'empty' };
      if (uri.startsWith('data:image/svg+xml') && qrText) uri = mliQrBitmapDataUri(qrText, 2, 8);
      const isGif = uri.startsWith('data:image/gif');
      const baseName = String(fileName || 'melune-login-qr').replace(/\.(png|jpg|jpeg|gif|webp)$/i, '');
      const name = isGif ? baseName + '.gif' : baseName + '.png';
      // 1) 官方 ctx 桥（宿主未来开放即优先走这里）
      const ctxBridges = [
        ctx.ui && ctx.ui.saveImageToGallery,
        ctx.ui && ctx.ui.saveImage,
        ctx.ui && ctx.ui.savePhoto,
        ctx.ui && ctx.ui.saveQRCode,
        ctx.media && ctx.media.saveImage,
      ].filter((f) => typeof f === 'function');
      for (const bridge of ctxBridges) {
        try {
          const r = await bridge(uri, name);
          if (!r || r.saved !== false) return { ok: true, via: 'ctx' };
        } catch (err) { /* 继续尝试下一条通道 */ }
      }
      // 2) 桌面 Tauri：内部命令 echo_sys_save_image 落盘到 图片/MELUNE
      // 3) 安卓 Capacitor：EchoSystem.saveImageToGallery 写入相册
      try {
        if (typeof window !== 'undefined' && window) {
          const internals = window.__TAURI_INTERNALS__;
          if (internals && typeof internals.invoke === 'function') {
            // 同时带 camelCase 与 snake_case 键，兼容不同 Tauri 版本的参数反序列化
            const r = await internals.invoke('echo_sys_save_image', {
              base64Image: uri, fileName: name,
              base64_image: uri, file_name: name,
            });
            if (r && r.saved !== false) return { ok: true, via: 'tauri', path: r.path || '' };
          }
          const capPlugins = window.Capacitor && window.Capacitor.Plugins;
          const echoSys = capPlugins && capPlugins.EchoSystem;
          if (echoSys && typeof echoSys.saveImageToGallery === 'function') {
            const r = await echoSys.saveImageToGallery({ base64Image: uri, fileName: name });
            if (r && r.saved !== false) return { ok: true, via: 'capacitor' };
          }
        }
      } catch (err) { /* 通道不可用 */ }
      return { ok: false, reason: 'bridge-unavailable' };
    }

    function mliCookiesToMap(lines) {
      const map = {};
      (lines || []).forEach((line) => {
        const first = String(line || '').split(';')[0];
        const idx = first.indexOf('=');
        if (idx > 0) {
          const k = first.slice(0, idx).trim();
          const v = first.slice(idx + 1).trim();
          if (k) map[k] = v;
        }
      });
      return map;
    }

    function mliResponseCookies(res) {
      const map = mliCookiesToMap((res && res.setCookies) || []);
      if (!Object.keys(map).length && res && res.headers && res.headers['set-cookie']) {
        Object.assign(map, mliCookiesToMap([res.headers['set-cookie']]));
      }
      return map;
    }

    // 原始 Set-Cookie 行（兼容 res.setCookies 数组与 headers['set-cookie'] 单串/数组）。
    function mliRawSetCookieLines(res) {
      if (!res) return [];
      const out = [];
      const push = (raw) => {
        if (Array.isArray(raw)) raw.forEach(push);
        else if (raw != null && String(raw)) {
          String(raw).split(/,(?=\s*[A-Za-z_][\w-]*=)/).forEach((part) => {
            if (String(part || '').trim()) out.push(part);
          });
        }
      };
      if (Array.isArray(res.setCookies) && res.setCookies.length) push(res.setCookies);
      if (res.headers && res.headers['set-cookie']) push(res.headers['set-cookie']);
      return out;
    }

    // 合并 Set-Cookie：同名空值 / 已删除值不覆盖已有有效值，后到的非空值覆盖先到的。
    function mliMergeResCookies(target, res) {
      const map = target || {};
      mliRawSetCookieLines(res).forEach((line) => {
        const first = String(line || '').split(';')[0];
        const idx = first.indexOf('=');
        if (idx <= 0) return;
        const k = first.slice(0, idx).trim();
        const v = first.slice(idx + 1).trim();
        if (!k) return;
        if (!v || /^(deleted|null|undefined)$/i.test(v)) return;
        map[k] = v;
      });
      return map;
    }

    function mliLastNonEmptyCookie(res, names) {
      const wanted = {};
      (names || []).forEach((n) => { wanted[String(n).toLowerCase()] = String(n); });
      let found = '';
      mliRawSetCookieLines(res).forEach((line) => {
        const first = String(line || '').split(';')[0];
        const idx = first.indexOf('=');
        if (idx <= 0) return;
        const k = first.slice(0, idx).trim();
        const v = first.slice(idx + 1).trim();
        if (!k || !v || /^(deleted|null|undefined)$/i.test(v)) return;
        if (wanted[k.toLowerCase()]) found = v;
      });
      return found;
    }

    async function mliHttp(opts) {
      if (!mliCanNativeLogin()) {
        throw new Error('当前弥音版本不支持内置登录，请升级弥音到支持插件网络请求的版本，或改用 Cookie 粘贴');
      }
      const res = await ctx.http.request(opts);
      if (!res || typeof res.status !== 'number') throw new Error('网络请求失败，请检查网络后重试');
      return res;
    }

    async function mliGetText(url, headers, timeoutMs) {
      return mliHttp({ method: 'GET', url, headers: headers || {}, readTimeoutMs: timeoutMs || 12000 });
    }

    function mliParseJson(text) {
      try {
        return JSON.parse(text);
      } catch (err) {
        return null;
      }
    }

    const neteaseJar = {};

    async function neteaseWeapi(path, payload) {
      const enc = mliWeapiEncrypt(Object.assign({ csrf_token: '' }, payload));
      const body = 'params=' + encodeURIComponent(enc.params) + '&encSecKey=' + encodeURIComponent(enc.encSecKey);
      const cookieHeader = Object.keys(neteaseJar).map((k) => k + '=' + neteaseJar[k]).join('; ');
      const res = await mliHttp({
        method: 'POST',
        url: 'https://music.163.com/weapi/' + path + '?csrf_token=',
        headers: Object.assign({}, NET_EASE_HDR, {
          'Content-Type': 'application/x-www-form-urlencoded',
          ...(cookieHeader ? { Cookie: cookieHeader } : {}),
        }),
        body,
        readTimeoutMs: 15000,
      });
      Object.assign(neteaseJar, mliResponseCookies(res));
      return { json: mliParseJson(res.body), res };
    }

    async function mliFinishAccountLogin(cookieText) {
      cookieInput = '';
      await doLogin(cookieText);
    }

    mliActiveQrStop = mliStopQrPoll;

    function mliStopQrPoll() {
      qrPollSeq += 1;
      if (qrPollTimer) {
        clearTimeout(qrPollTimer);
        qrPollTimer = null;
      }
    }

    function mliScheduleQrPoll(delayMs) {
      const seq = qrPollSeq;
      if (qrPollTimer) clearTimeout(qrPollTimer);
      qrPollTimer = setTimeout(() => {
        if (seq !== qrPollSeq) return;
        void mliQrPollOnce(seq);
      }, delayMs);
    }

    const MLI_NCM_PC_APPVER = '3.1.17.204416';
    const MLI_NCM_PC_UA =
      'Mozilla/5.0 (Windows NT 10.0; WOW64) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/91.0.4472.164 NeteaseMusicDesktop/' +
      MLI_NCM_PC_APPVER;

    function mliNcmDeviceId() {
      const hex = '0123456789ABCDEF';
      let out = '';
      for (let i = 0; i < 52; i += 1) out += hex[Math.floor(Math.random() * 16)];
      return out;
    }

    // 取码与轮询必须是同一台“设备”：设备信息只用于 eapi 登录请求，绝不混进最终账号 Cookie。
    function mliNcmDeviceHeader(deviceId) {
      const now = Date.now();
      return {
        os: 'pc',
        appver: MLI_NCM_PC_APPVER,
        osver: 'Microsoft-Windows-10-Professional-build-19045-64bit',
        channel: 'netease',
        deviceId,
        versioncode: '140',
        resolution: '1920x1080',
        mobilename: '',
        buildver: String(Math.floor(now / 1000)),
        __csrf: '',
        requestId: now + '_' + String(Math.floor(Math.random() * 10000)).padStart(4, '0'),
      };
    }

    function mliNcmDeviceCookie(deviceId) {
      return [
        'os=pc',
        'appver=' + MLI_NCM_PC_APPVER,
        'osver=' + encodeURIComponent('Microsoft-Windows-10-Professional-build-19045-64bit'),
        'channel=netease',
        'deviceId=' + deviceId,
        'versioncode=140',
        'resolution=1920x1080',
      ].join('; ');
    }

    async function mliNeteaseEapi(path, payload, deviceId) {
      const encrypted = mliEapiEncrypt('/eapi/' + path, payload);
      const res = await mliHttp({
        method: 'POST',
        url: 'https://interface.music.163.com/eapi/' + path,
        headers: {
          'User-Agent': MLI_NCM_PC_UA,
          Referer: 'https://music.163.com/',
          'Content-Type': 'application/x-www-form-urlencoded',
          Cookie: mliNcmDeviceCookie(deviceId),
        },
        body: 'params=' + encodeURIComponent(encrypted),
        readTimeoutMs: 15000,
      });
      const text = String((res && res.body) || '').trim();
      // 部分 eapi 写接口返回 AES-ECB 密文；扫码接口通常是明文 JSON，解不开时保持原样。
      let json = mliParseJson(text);
      if (!json && /^[0-9a-fA-F]+$/.test(text) && text.length % 2 === 0) {
        json = null;
      }
      return { json, res };
    }

    async function mliNeteaseQrCreate() {
      // 2026-12 网易云扫码：必须走客户端 eapi 通道 + type=3（PC 客户端身份）。
      // 旧 web/weapi type=1 因缺少 chainId 会被登录风控拦截：手机显示登录成功、PC 永远停在 801。
      const deviceId = mliNcmDeviceId();
      const header = mliNcmDeviceHeader(deviceId);
      const { json: body, res } = await mliNeteaseEapi(
        'login/qrcode/unikey',
        { type: 3, header, e_r: false },
        deviceId,
      );
      const json = body || {};
      const unikey = json && Number(json.code) === 200 && json.unikey ? String(json.unikey) : '';
      if (!unikey) {
        const code = json && json.code !== undefined ? `（code ${json.code}${json.message ? '：' + json.message : ''}）` : '';
        throw new Error('网易云二维码获取失败' + code + '，请稍后重试或改用官方网页登录');
      }
      const payloadUrl = 'https://music.163.com/login?codekey=' + unikey;
      return {
        platform: 'netease',
        key: unikey,
        deviceId,
        qrImage: mliQrBitmapDataUri(payloadUrl, 3, 8),
        qrText: payloadUrl,
        scanUrl: payloadUrl,
        status: 'waiting',
        tip: '用网易云音乐 App 扫一扫并确认登录（已切换 2026 新版客户端扫码通道）',
      };
    }

    async function mliNeteaseQrCheck(session) {
      const deviceId = session.deviceId || mliNcmDeviceId();
      const header = mliNcmDeviceHeader(deviceId);
      const { json: body, res } = await mliNeteaseEapi(
        'login/qrcode/client/login',
        { key: session.key, type: 3, header, e_r: false },
        deviceId,
      );
      const data = body || {};
      const code = Number(data.code);
      if (code === 800 || code === 8801) return { state: 'expired', tip: '二维码已过期，点「换一张」重新生成' };
      if (code === 801) return { state: 'waiting', tip: '等待手机扫码' };
      if (code === 802) return { state: 'scanned', tip: '已扫码，请在手机上点「确认登录」' };
      if (code === 803) {
        // 803 可能同时下发同名空 MUSIC_U 与真实 MUSIC_U：必须忽略空值取最后一个非空。
        let musicU = mliLastNonEmptyCookie(res, ['MUSIC_U', 'MUSIC_A']);
        if (!musicU) {
          const jar = {};
          mliMergeResCookies(jar, res);
          musicU = jar.MUSIC_U || jar.MUSIC_A || '';
        }
        if (!musicU) {
          let bodyCookie = String(data.cookie || '');
          try { bodyCookie = decodeURIComponent(bodyCookie); } catch (err) { /* 保持原串 */ }
          const m = bodyCookie.match(/(?:^|;\s*)MUSIC_U=([^;]+)/) || bodyCookie.match(/(?:^|;\s*)MUSIC_A=([^;]+)/);
          if (m) musicU = m[1].trim();
          else if (data.MUSIC_U) musicU = String(data.MUSIC_U).trim();
        }
        // NeriPlayer 兜底：个别设备不在 Set-Cookie 下发 MUSIC_U，而在响应头 x-refresh-token 返回
        if (!musicU && res && res.headers) {
          const rawRefresh = res.headers['x-refresh-token'] || res.headers['X-Refresh-Token'] || '';
          const refresh = Array.isArray(rawRefresh) ? rawRefresh[0] : String(rawRefresh || '');
          if (refresh.trim()) musicU = refresh.trim();
        }
        if (!musicU) return { state: 'error', tip: '已确认登录但未取到网易云凭证，请点「换一张」重扫，或改用官方网页登录' };
        return { state: 'success', cookie: 'MUSIC_U=' + musicU };
      }
      if (code === -462 || code === 8821) return { state: 'error', tip: '网易云要求安全验证，请改用官方网页登录或手机号 + 验证码' };
      return { state: 'waiting', tip: '等待手机扫码' };
    }

    async function mliQqQrCreate() {
      // 对齐 2026 版 SPlayer-Next / guohuiyuan music-lib：
      // 先 GET xlogin 暖身拿 pt_login_sig，再 ptqrshow；建码下发的全部 Cookie 带进后续轮询与换票。
      const loginJump = 'https://graph.qq.com/oauth2.0/login_jump';
      const baseJar = {};
      try {
        const warmUrl =
          'https://xui.ptlogin2.qq.com/cgi-bin/xlogin?appid=716027609&daid=383&style=33&login_text=' +
          encodeURIComponent('登录') +
          '&hide_title_bar=1&hide_border=1&target=self&s_url=' + encodeURIComponent(loginJump) +
          '&pt_3rd_aid=100497308&pt_feedback_link=' +
          encodeURIComponent('https://support.qq.com/products/77942?customInfo=.appid100497308') +
          '&theme=2&verify_theme=';
        const warmRes = await mliHttp({
          method: 'GET',
          url: warmUrl,
          headers: { 'User-Agent': DESKTOP_UA, Referer: 'https://xui.ptlogin2.qq.com/' },
          readTimeoutMs: 10000,
        });
        mliMergeResCookies(baseJar, warmRes);
      } catch (err) {
        // 暖身失败不阻塞建码
      }
      const sizes = [[8, 220], [5, 180], [3, 72]];
      let lastRes = null;
      let lastJar = {};
      for (let i = 0; i < sizes.length; i += 1) {
        const s = sizes[i][0];
        const d = sizes[i][1];
        const url =
          'https://ssl.ptlogin2.qq.com/ptqrshow?appid=716027609&e=2&l=M&s=' + s + '&d=' + d + '&v=4&t=' +
          Math.random() +
          '&daid=383&pt_3rd_aid=100497308&u1=' + encodeURIComponent(loginJump);
        const baseCookie = Object.keys(baseJar).map((k) => k + '=' + baseJar[k]).join('; ');
        try {
          const res = await mliHttp({
            method: 'GET',
            url,
            headers: {
              'User-Agent': DESKTOP_UA,
              Referer: 'https://xui.ptlogin2.qq.com/',
              ...(baseCookie ? { Cookie: baseCookie } : {}),
            },
            responseType: 'base64',
            readTimeoutMs: 12000,
          });
          const jar = Object.assign({}, baseJar);
          mliMergeResCookies(jar, res);
          if (jar.qrsig && res.body && String(res.body).length > 500) {
            lastRes = res;
            lastJar = jar;
            break;
          }
        } catch (err) {
          // 尝试下一档尺寸
        }
      }
      if (!lastRes || !lastJar.qrsig) throw new Error('QQ 二维码获取失败，请重试或改用官方网页登录');
      return {
        platform: 'qq',
        qrsig: lastJar.qrsig,
        jar: lastJar,
        qrImage: mliNormalizeImageDataUri('data:image/png;base64,' + lastRes.body),
        status: 'waiting',
        tip: '用手机 QQ 扫一扫；面板码太小时点「保存高清二维码到相册」再用 QQ 扫一扫→相册',
      };
    }

    async function mliQqQrCheck(session) {
      const jar = Object.assign({}, session.jar || {});
      if (!jar.qrsig) jar.qrsig = session.qrsig;
      const token = mliHash33(session.qrsig);
      const loginSig = jar.pt_login_sig || jar.login_sig || '';
      const url =
        'https://ssl.ptlogin2.qq.com/ptqrlogin?u1=' +
        encodeURIComponent('https://graph.qq.com/oauth2.0/login_jump') +
        '&ptqrtoken=' +
        token +
        '&ptredirect=0&h=1&t=1&g=1&from_ui=1&ptlang=2052&action=0-0-' +
        Date.now() +
        '&js_ver=26071711&js_type=1&login_sig=' + encodeURIComponent(loginSig) +
        '&pt_uistyle=40&aid=716027609&daid=383&pt_3rd_aid=100497308' +
        '&pt_js_version=c1987b96&has_onekey=1';
      const pollCookie = Object.keys(jar).map((k) => k + '=' + jar[k]).join('; ');
      const res = await mliGetText(url, {
        'User-Agent': DESKTOP_UA,
        Referer: 'https://xui.ptlogin2.qq.com/',
        Cookie: pollCookie,
      }, 15000);
      mliMergeResCookies(jar, res);
      session.jar = jar;
      const rawBody = String(res.body || '');
      const quoted = [];
      rawBody.replace(/'([^']*)'/g, (whole, val) => { quoted.push(val); return whole; });
      const code = quoted[0] || '';
      const jumpUrl = quoted[2] || '';
      const tipText = quoted[4] || quoted[3] || '';
      if (!code && !/ptuiCB/.test(rawBody)) return { state: 'waiting', tip: '等待手机扫码' };
      const sigx = (jumpUrl.match(/(?:\?|&)ptsigx=([^&]+)/) || [])[1] || '';
      const uin = (jumpUrl.match(/(?:\?|&)uin=([^&]+)/) || [])[1] ||
        (jumpUrl.match(/ptlogin2\.([^.]+)\.qq\.com/) || [])[1] || '';
      if (code === '66') return { state: 'waiting', tip: '二维码未失效，等待扫码' };
      if (code === '67') return { state: 'scanned', tip: '已扫码，请在手机上确认登录' };
      if (code === '65') return { state: 'expired', tip: '二维码已失效，点「换一张」重新生成' };
      if (code === '68') return { state: 'error', tip: '已取消登录' };
      if (code === '0') {
        if (!jumpUrl && (!sigx || !uin)) {
          return { state: 'error', tip: 'QQ 授权成功但回调参数不全，请改用官方网页登录' };
        }
        session.exchangeAttempts = Number(session.exchangeAttempts || 0) + 1;
        const cookies = await mliQqExchange(uin, sigx, jumpUrl, Object.assign({}, jar), session);
        if (!cookies) {
          // 扫过码后换票偶发失败不该立刻终止轮询（手机早已提示登录成功、插件却停住）。
          // 最多容忍 3 次重试，第 4 次才转终态错误。
          if (session.exchangeAttempts <= 3) {
            return {
              state: 'scanned',
              tip: `QQ 已确认登录，正在换取登录凭证（第 ${session.exchangeAttempts} 次重试）…` +
                (qqExchangeFail ? `（${qqExchangeFail}）` : ''),
              cooldownMs: 1200,
            };
          }
          return {
            state: 'error',
            tip: 'QQ 授权成功但换取凭证失败' + (qqExchangeFail ? `（${qqExchangeFail}）` : '') +
              '，请点「换一张」重试，或改用官方网页登录 / Cookie 粘贴',
          };
        }
        session.exchangeAttempts = 0;
        return { state: 'success', cookie: cookies };
      }
      return { state: 'waiting', tip: tipText || '等待手机扫码' };
    }

    // 扫码确认后的三段换取链路（对齐官方 H5 / 开源 QQMusicApi）：
    // 1) check_sig 换 p_skey；2) graph.qq.com/authorize 取授权 code；3) LoginServer QQLogin 落凭证
    async function mliQqExchange(uin, sigx, jumpUrl, extraJar, session) {
      qqExchangeFail = '';
      const jar = Object.assign({}, extraJar || {});
      if (session && session.jar) {
        Object.keys(session.jar).forEach((k) => { if (session.jar[k] && !jar[k]) jar[k] = session.jar[k]; });
      }
      const cookieHeaderOf = (j) => Object.keys(j).filter((k) => j[k]).map((k) => k + '=' + j[k]).join('; ');
      const resolveUrl = (base, loc) => {
        try { return new URL(String(loc), String(base)).toString(); } catch (err) { return ''; }
      };
      let sigUrl = String(jumpUrl || '');
      if (!/^https:\/\/(?:ssl\.ptlogin2|ptlogin2|graph\.qq\.com)/i.test(sigUrl)) {
        sigUrl = 'https://ssl.ptlogin2.graph.qq.com/check_sig?' + mliQsEncode({
          uin: uin || '',
          pttype: '1',
          service: 'ptqrlogin',
          nodirect: '0',
          ptsigx: sigx || '',
          s_url: 'https://graph.qq.com/oauth2.0/login_jump',
          ptlang: '2052',
          ptredirect: '100',
          aid: '716027609',
          daid: '383',
          j_later: '0',
          low_login_hour: '0',
          regmaster: '0',
          pt_login_type: '3',
          pt_aid: '0',
          pt_aaid: '16',
          pt_light: '0',
          pt_3rd_aid: '100497308',
        });
      }
      let checkSigUin = '';
      try {
        const parsed = new URL(sigUrl);
        checkSigUin = String(parsed.searchParams.get('uin') || '').replace(/\D/g, '');
      } catch (err) {
        checkSigUin = '';
      }
      if (!checkSigUin) checkSigUin = String(uin || '').replace(/^o/i, '').replace(/\D/g, '');

      // 1) check_sig：必须手动跟随 302，p_skey 往往写在跳转目标（或中间 302）的 Set-Cookie 上；
      //    只读第一跳会「缺少 p_skey」，表现正是手机已登录成功、插件却停在扫码卡。
      let sigRes;
      let sigFinalUrl = sigUrl;
      try {
        sigRes = await mliHttp({
          method: 'GET',
          url: sigUrl,
          headers: {
            'User-Agent': DESKTOP_UA,
            Referer: 'https://xui.ptlogin2.qq.com/',
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            Cookie: cookieHeaderOf(jar),
          },
          followRedirects: false,
          readTimeoutMs: 15000,
        });
      } catch (err) {
        qqExchangeFail = (err && err.message) || 'check_sig 请求失败';
        return '';
      }
      mliMergeResCookies(jar, sigRes);
      for (let hop = 0; hop < 3; hop += 1) {
        const location = String((sigRes && sigRes.headers && (sigRes.headers.location || sigRes.headers.Location)) || '');
        const status = Number((sigRes && sigRes.status) || 0);
        if (!location || status < 300 || status >= 400) break;
        const nextUrl = resolveUrl(sigFinalUrl, location);
        if (!nextUrl || !/^https:\/\//i.test(nextUrl)) break;
        try {
          const hopRes = await mliHttp({
            method: 'GET',
            url: nextUrl,
            headers: {
              'User-Agent': DESKTOP_UA,
              Referer: sigFinalUrl,
              Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
              Cookie: cookieHeaderOf(jar),
            },
            followRedirects: false,
            readTimeoutMs: 15000,
          });
          mliMergeResCookies(jar, hopRes);
          sigRes = hopRes;
          sigFinalUrl = nextUrl;
        } catch (err) {
          break;
        }
      }
      if (session) session.jar = jar;
      const pSkey = jar.p_skey || jar.pskey || jar.skey || '';
      if (!pSkey) {
        qqExchangeFail = 'check_sig 未返回 p_skey（HTTP ' + String(sigRes && sigRes.status) + '）';
        return '';
      }
      const gtk = mliHash33(pSkey, 5381);

      // 2) graph.qq.com/oauth2.0/authorize：Referer 用 xui 登录域，手动跟随后续跳转找 code。
      const authBody = mliQsEncode({
        response_type: 'code',
        client_id: '100497308',
        redirect_uri: 'https://y.qq.com/portal/wx_redirect.html?login_type=1&surl=https://y.qq.com/',
        scope: 'get_user_info,get_app_friends',
        state: 'state',
        switch: '',
        from_ptlogin: '1',
        src: '1',
        update_auth: '1',
        openapi: '1010_1030',
        g_tk: String(gtk),
        auth_time: String(Date.now()),
        ui: mliRandUuid(),
      });
      let authRes;
      try {
        authRes = await mliHttp({
          method: 'POST',
          url: 'https://graph.qq.com/oauth2.0/authorize',
          headers: {
            'User-Agent': DESKTOP_UA,
            Referer: 'https://xui.ptlogin2.qq.com/',
            Origin: 'https://graph.qq.com',
            'Content-Type': 'application/x-www-form-urlencoded',
            Cookie: cookieHeaderOf(jar),
          },
          body: authBody,
          followRedirects: false,
          readTimeoutMs: 15000,
        });
      } catch (err) {
        qqExchangeFail = '授权请求失败：' + ((err && err.message) || '网络异常');
        return '';
      }
      mliMergeResCookies(jar, authRes);
      let authStatus = Number((authRes && authRes.status) || 0);
      let authLocation = String((authRes && authRes.headers && (authRes.headers.location || authRes.headers.Location)) || '');
      let authBodyText = String((authRes && authRes.body) || '');
      let authBaseUrl = 'https://graph.qq.com/oauth2.0/authorize';
      const extractCode = (text) => {
        const m = String(text || '').match(/[?&]code=([^&"'\s]+)/) || String(text || '').match(/name="code"\s+value="([^"]+)"/);
        if (!m) return '';
        try { return decodeURIComponent(m[1]); } catch (err) { return m[1]; }
      };
      for (let hop = 0; hop < 4 && authStatus >= 300 && authStatus < 400 && authLocation && !extractCode(authLocation); hop += 1) {
        const nextUrl = resolveUrl(authBaseUrl, authLocation);
        if (!nextUrl || !/^https:\/\//i.test(nextUrl)) break;
        try {
          const hopRes = await mliHttp({
            method: 'GET',
            url: nextUrl,
            headers: {
              'User-Agent': DESKTOP_UA,
              Referer: authBaseUrl,
              Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
              Cookie: cookieHeaderOf(jar),
            },
            followRedirects: false,
            readTimeoutMs: 15000,
          });
          mliMergeResCookies(jar, hopRes);
          authStatus = Number(hopRes.status || 0);
          authLocation = String((hopRes.headers && (hopRes.headers.location || hopRes.headers.Location)) || '');
          authBodyText = String(hopRes.body || '');
          authBaseUrl = nextUrl;
        } catch (err) {
          break;
        }
      }
      let code = extractCode(authLocation) || extractCode(authBodyText);
      if (!code) {
        qqExchangeFail = '授权响应未返回 code（HTTP ' + String(authStatus) + '）';
        return '';
      }

      // 3) LoginServer QQLogin 换 qm_keyst；uin 以 check_sig 的 uin 为准（musicid 不一定是 QQ 号）。
      try {
        const res = await mliHttp({
          method: 'POST',
          url: 'https://u.y.qq.com/cgi-bin/musicu.fcg?format=json',
          headers: {
            'Content-Type': 'application/json',
            Referer: 'https://y.qq.com/',
            Origin: 'https://y.qq.com',
            'User-Agent': DESKTOP_UA,
            Cookie: cookieHeaderOf(jar),
          },
          body: JSON.stringify({
            comm: { g_tk: 5381, platform: 'yqq.json', ct: 24, cv: 0, tmeLoginType: 2 },
            req_1: { module: 'QQConnectLogin.LoginServer', method: 'QQLogin', param: { code } },
          }),
          readTimeoutMs: 15000,
        });
        mliMergeResCookies(jar, res);
        const json = mliParseJson(res.body) || {};
        const reqNode = (json && (json.req_1 || json.req)) || {};
        const data = (reqNode && reqNode.data) || {};
        const retCode = (reqNode && reqNode.code) || data.code || 0;
        const key =
          jar.qm_keyst || jar.qqmusic_key ||
          data.musickey || data.music_key || data.qqmusic_key || '';
        const jarUin = String(jar.uin || jar.p_uin || '').replace(/^o/i, '').replace(/\D/g, '');
        const dataUin = String(data.musicid || data.music_uin || data.qqmusic_uin || data.uin || '').replace(/^o/i, '').replace(/\D/g, '');
        const uinOut = checkSigUin || jarUin || dataUin;
        if (!key || !uinOut) {
          const reason = (reqNode && reqNode.message) || data.message ||
            (retCode ? `LoginServer 返回码 ${retCode}` : '');
          qqExchangeFail = reason || 'LoginServer 未返回 qm_keyst';
          return '';
        }
        const merged = jar;
        merged.uin = uinOut;
        if (!merged.qm_keyst) merged.qm_keyst = key;
        if (!merged.qqmusic_key) merged.qqmusic_key = key;
        if (data.musicid && !merged.str_musicid) merged.str_musicid = String(data.musicid);
        // 明确标记这是 QQ 通道会话，避免旧微信通道的 tmeLoginType / login_type 把解析带偏。
        delete merged.tmeLoginType;
        merged.login_type = '1';
        if (session) session.jar = merged;
        return Object.keys(merged).filter((k) => merged[k]).map((k) => k + '=' + merged[k]).join('; ');
      } catch (err) {
        qqExchangeFail = (err && err.message) || 'QQLogin 请求失败';
        return '';
      }
    }

    // QQ 官方手机验证码通道（对齐 QQMusicApi：music.login.LoginServer，Android 平台 CGI）
    // 与被腾讯风控的 ptlogin2 密码直登相互独立；未拿到凭证时提示改扫码 / Cookie 粘贴。
    async function mliQqMusicu(module, method, param, comm) {
      const body = {
        comm: Object.assign({ g_tk: 5381, platform: 'yqq.json', ct: 24, cv: 0 }, comm || {}),
        req_1: { module, method, param },
      };
      const res = await ctx.http.postJson(
        'https://u.y.qq.com/cgi-bin/musicu.fcg?format=json',
        body,
        { Referer: 'https://y.qq.com/', 'User-Agent': DESKTOP_UA },
        15000,
      );
      const json = (res && res.json) || {};
      const req = json.req_1 || {};
      const data = req.data || {};
      const code = Number(req.code || data.code || 0);
      return { json, req, code, data };
    }

    async function mliQqSendAuthCode(phone) {
      const r = await mliQqMusicu(
        'music.login.LoginServer',
        'SendPhoneAuthCode',
        { tmeAppid: 'qqmusic', areaCode: '86', phoneNo: phone },
        { tmeLoginMethod: 3 },
      );
      if (r.code === 20276) throw new Error('QQ 要求滑块 / 安全验证，请在官方 App 内完成，或改用扫码登录');
      if (r.code === 100001) throw new Error('QQ 请求过于频繁，请 10 分钟后再试，或改用扫码登录');
      if (r.code !== 0) throw new Error('QQ 未受理验证码请求（错误码 ' + r.code + '），请改用扫码或 Cookie 粘贴');
    }

    async function mliQqSmsLogin(phone, smsCode) {
      const r = await mliQqMusicu(
        'music.login.LoginServer',
        'Login',
        { code: smsCode, loginMode: 1, phoneNo: phone },
        { tmeLoginMethod: 3, tmeLoginType: 0 },
      );
      const d = r.data;
      const uin = String(d.musicid || d.music_uin || d.qqmusic_uin || d.uin || '').replace(/^o/, '');
      const key = String(d.musickey || d.music_key || d.qqmusic_key || '');
      if (!uin || !key) throw new Error('QQ 验证码登录未返回凭证（错误码 ' + r.code + '），请改用扫码或 Cookie 粘贴');
      return 'uin=' + uin + '; qm_keyst=' + key + '; qqmusic_key=' + key;
    }

    async function mliQrPollOnce(seq) {
      if (!qrSession || seq !== qrPollSeq) return;
      const session = qrSession;
      let result = { state: 'waiting', tip: '' };
      try {
        if (session.platform === 'netease') result = await mliNeteaseQrCheck(session);
        else if (session.platform === 'qishui') result = await mliQishuiQrCheck(session);
        else result = await mliQqQrCheck(session);
      } catch (err) {
        result = { state: 'waiting', tip: (err && err.message) || '网络波动，正在重试' };
      }
      if (seq !== qrPollSeq || !qrSession) return;
      qrSession.status = result.state;
      qrSession.tip = result.tip || qrSession.tip;
      if (result.state === 'success') {
        qrSession.status = 'success';
        qrSession.tip = '登录成功，正在读取歌单';
        mliStopQrPoll();
        ctx.ui.refreshPanel();
        await mliFinishAccountLogin(result.cookie);
        qrSession = null;
        ctx.ui.refreshPanel();
        return;
      }
      ctx.ui.refreshPanel();
      if (result.state === 'expired' || result.state === 'error') {
        mliStopQrPoll();
        return;
      }
      mliScheduleQrPoll(result.cooldownMs || (result.state === 'scanned' ? 2000 : 2500));
    }

    async function mliStartQrLogin() {
      mliStopQrPoll();
      qrSession = null;
      loginTip = '';
      loginBusy = true;
      ctx.ui.refreshPanel();
      try {
        if (platform === 'netease') qrSession = await mliNeteaseQrCreate();
        else if (platform === 'qishui') qrSession = await mliQishuiQrCreate();
        else qrSession = await mliQqQrCreate();
      } catch (err) {
        loginTip = (err && err.message) || '二维码生成失败';
        qrSession = null;
        ctx.ui.toast(loginTip, 3000);
      } finally {
        loginBusy = false;
        ctx.ui.refreshPanel();
        if (qrSession) mliScheduleQrPoll(1500);
      }
    }

    // ---------------- 官方网页登录（宿主 ctx.auth.openWebLogin 桥） ----------------
    // 桌面端打开隔离的 Tauri WebView2 官方登录窗口、安卓端走原生 EchoWebAuth；
    // 官方页面自己渲染大二维码，宿主自动收割 HttpOnly Cookie，彻底绕开面板二维码过小 / 遮挡问题。
    function mliWebLoginSupported() {
      if (!ctx.auth || typeof ctx.auth.openWebLogin !== 'function') return false;
      try {
        if (typeof ctx.auth.isWebLoginSupported === 'function') {
          const v = ctx.auth.isWebLoginSupported();
          if (v === false) return false;
        }
      } catch (err) {
        // 以 openWebLogin 是否存在为准
      }
      return true;
    }

    function mliWebLoginConfig(pid) {
      if (pid === 'netease') {
        return {
          url: 'https://music.163.com/#/login',
          title: '网易云音乐官方登录',
          cookieUrls: ['https://music.163.com/', 'https://interface.music.163.com/'],
          groups: [['MUSIC_U'], ['MUSIC_A']],
          platform: 'netease',
        };
      }
      if (pid === 'qq') {
        // 直接打开 QQ 官方 xlogin 登录页（手机号 / 账号 / 扫码都在同一页面内完成），
        // 不再打开 y.qq.com 首页——首页点登录会弹窗，桌面 WebView 容易拦截。
        return {
          url: 'https://xui.ptlogin2.qq.com/cgi-bin/xlogin?appid=716027609&daid=383&style=33&hide_title_bar=1&low_login=0&qlogin_auto_login=1&no_verifyimg=1&link_target=blank&pt_3rd_aid=100497308&s_url=https%3A%2F%2Fy.qq.com%2Fportal%2Fwx_redirect.html%3Flogin_type%3D1%26surl%3Dhttps%3A%2F%2Fy.qq.com%2F&target=self',
          title: 'QQ 音乐官方登录',
          cookieUrls: ['https://y.qq.com/', 'https://xui.ptlogin2.qq.com/', 'https://graph.qq.com/'],
          groups: [
            ['uin', 'qm_keyst'],
            ['uin', 'qqmusic_key'],
            ['uin', 'skey'],
            ['uin', 'p_skey'],
          ],
          platform: 'qq',
        };
      }
      if (pid === 'qishui') {
        // 汽水音乐官方网页版入口就是 music.douyin.com：窗口内用抖音扫码 / 手机号登录，
        // 宿主自动收割 .douyin.com 会话 Cookie（sessionid / sid_tt / sid_guard 等），插件再校验并拉歌单。
        return {
          url: 'https://music.douyin.com/',
          title: '汽水音乐网页版登录',
          cookieUrls: ['https://music.douyin.com/', 'https://www.douyin.com/', 'https://api.qishui.com/'],
          groups: [
            ['sessionid', 'sid_tt'],
            ['sessionid_ss', 'sid_tt'],
            ['sessionid', 'sid_guard'],
            ['sessionid_ss', 'sid_guard'],
          ],
          platform: 'qishui',
        };
      }
      return null;
    }

    function mliCookieTextFromWebResult(result) {
      const map = {};
      const addStr = (raw) => {
        if (!raw || typeof raw !== 'string') return;
        String(raw).split(/;\s*/).forEach((part) => {
          const idx = part.indexOf('=');
          if (idx <= 0) return;
          const k = part.slice(0, idx).trim();
          const v = part.slice(idx + 1).trim();
          if (k && v) map[k] = v;
        });
      };
      if (result && result.cookies) {
        if (Array.isArray(result.cookies)) result.cookies.forEach(addStr);
        else if (typeof result.cookies === 'object') {
          Object.keys(result.cookies).forEach((k) => {
            const v = result.cookies[k];
            if (k && v != null && String(v)) map[k] = String(v);
          });
        } else if (typeof result.cookies === 'string') addStr(result.cookies);
      }
      if (result && typeof result.cookie === 'string') addStr(result.cookie);
      return Object.keys(map).map((k) => k + '=' + map[k]).join('; ');
    }

    async function mliRunWebLogin() {
      const conf = mliWebLoginConfig(platform);
      if (!mliWebLoginSupported() || !conf) {
        loginTip = '当前弥音版本不支持官方网页登录，请升级弥音后重试，或使用下方二维码 / Cookie 登录。';
        ctx.ui.toast(loginTip, 3200);
        ctx.ui.refreshPanel();
        return;
      }
      mliStopQrPoll();
      qrSession = null;
      loginBusy = true;
      loginTip = '已打开官方登录窗口：请在弹出的窗口内扫码或登录，成功后会自动完成…';
      ctx.ui.refreshPanel();
      try {
        const result = await ctx.auth.openWebLogin({
          url: conf.url,
          title: conf.title,
          cookieUrls: conf.cookieUrls,
          requiredCookieGroups: conf.groups,
          clearExistingCookies: true,
          timeoutMs: 300000,
        });
        if (!result || !result.ok) {
          loginTip = result && result.cancelled
            ? '已取消官方网页登录'
            : '官方网页登录未完成：' + String((result && result.error) || '请重试');
          ctx.ui.toast(loginTip, 3000);
          return;
        }
        const cookieText = mliCookieTextFromWebResult(result);
        if (!cookieText) throw new Error('未捕获到登录凭证，请重试或使用二维码登录');
        loginTip = '已捕获官方登录凭证，正在校验并拉取歌单…';
        ctx.ui.refreshPanel();
        await mliFinishAccountLogin(cookieText);
        if (accountError) {
          loginTip = accountError;
          ctx.ui.toast(loginTip, 3600);
        } else {
          loginTip = '';
          ctx.ui.toast('官方网页登录成功，已自动拉取账号歌单');
        }
      } catch (err) {
        loginTip = (err && err.message) || '官方网页登录失败';
        ctx.ui.toast(loginTip, 3200);
      } finally {
        loginBusy = false;
        ctx.ui.refreshPanel();
      }
    }

    async function mliPhonePasswordLogin() {
      if (platform === 'qishui') {
        loginTip = '汽水音乐不支持手机号 + 密码登录，请用下面的「发送短信验证码」通道';
        ctx.ui.toast(loginTip);
        ctx.ui.refreshPanel();
        return;
      }
      if (platform === 'qq') {
        await mliQqPhoneLogin();
        return;
      }
      const phone = String(loginPhone || '').replace(/\D/g, '');
      if (!/^1\d{10}$/.test(phone)) {
        loginTip = '请填写 11 位手机号';
        ctx.ui.toast(loginTip);
        ctx.ui.refreshPanel();
        return;
      }
      if (String(loginPassword || '').length < 6) {
        loginTip = '请填写登录密码（至少 6 位）';
        ctx.ui.toast(loginTip);
        ctx.ui.refreshPanel();
        return;
      }
      loginBusy = true;
      loginTip = '正在登录网易云…';
      ctx.ui.refreshPanel();
      try {
        const { json, res } = await neteaseWeapi('login/cellphone', {
          phone,
          countrycode: '86',
          password: mliMd5(loginPassword),
          rememberLogin: 'true',
        });
        if (!json) throw new Error('登录接口无响应，请检查网络');
        if (json.code === 502 || json.code === 400) throw new Error('手机号或密码不正确');
        if (json.code === 501) throw new Error('账号不存在');
        if (json.code === 250 || json.code === 8810) throw new Error('账号被限制，请到网易云客户端处理');
        if (json.code !== 200) throw new Error(json.message || json.msg || '登录失败，请改用验证码登录');
        const jar = mliResponseCookies(res);
        const musicU = jar.MUSIC_U || jar.MUSIC_A || '';
        if (!musicU) throw new Error('登录成功但未取到凭证，请改用验证码登录');
        loginPassword = '';
        loginTip = '';
        await mliFinishAccountLogin('MUSIC_U=' + musicU);
      } catch (err) {
        loginTip = (err && err.message) || '登录失败';
        ctx.ui.toast(loginTip, 3200);
      } finally {
        loginBusy = false;
        ctx.ui.refreshPanel();
      }
    }

    async function mliSendSmsCode() {
      const phone = String(loginPhone || '').replace(/\D/g, '');
      if (!/^1\d{10}$/.test(phone)) {
        loginTip = '请先填写 11 位手机号';
        ctx.ui.toast(loginTip);
        ctx.ui.refreshPanel();
        return;
      }
      if (Date.now() < smsCooldownUntil) {
        ctx.ui.toast('验证码刚发过，请稍等几秒');
        return;
      }
      loginBusy = true;
      loginTip = '正在发送验证码…';
      ctx.ui.refreshPanel();
      try {
        if (platform === 'qq') {
          await mliQqSendAuthCode(phone);
          smsCooldownUntil = Date.now() + 60000;
          loginTip = 'QQ 验证码已发送到你的手机，填完后点「验证码登录」';
          ctx.ui.toast('QQ 验证码已发送');
          return;
        }
        if (platform === 'qishui') {
          throw new Error('汽水音乐不支持手机号直登，请用「扫码登录」或粘贴整串 Cookie');
        }
        const { json } = await neteaseWeapi('sms/captcha/sent', { ctcode: '86', cellphone: phone });
        if (!json || json.code !== 200) throw new Error((json && (json.message || json.msg)) || '验证码发送失败');
        smsCooldownUntil = Date.now() + 60000;
        loginTip = '验证码已发送，请查看短信（60 秒内可重发）';
        ctx.ui.toast('验证码已发送');
      } catch (err) {
        loginTip = (err && err.message) || '验证码发送失败';
        ctx.ui.toast(loginTip, 3200);
      } finally {
        loginBusy = false;
        ctx.ui.refreshPanel();
      }
    }

    async function mliCaptchaLogin() {
      const phone = String(loginPhone || '').replace(/\D/g, '');
      const captcha = String(loginCaptcha || '').replace(/\D/g, '');
      if (!/^1\d{10}$/.test(phone)) {
        loginTip = '请填写 11 位手机号';
        ctx.ui.toast(loginTip);
        ctx.ui.refreshPanel();
        return;
      }
      if (captcha.length < 4) {
        loginTip = '请填写短信验证码';
        ctx.ui.toast(loginTip);
        ctx.ui.refreshPanel();
        return;
      }
      loginBusy = true;
      loginTip = platform === 'qishui' ? '正在用验证码登录汽水音乐…' : (platform === 'qq' ? '正在用验证码登录 QQ 音乐…' : '正在登录网易云…');
      ctx.ui.refreshPanel();
      try {
        if (platform === 'qq') {
          const cookie = await mliQqSmsLogin(phone, captcha);
          loginCaptcha = '';
          loginTip = '';
          await mliFinishAccountLogin(cookie);
          return;
        }
        if (platform === 'qishui') {
          throw new Error('汽水音乐不支持手机号直登，请用「扫码登录」或粘贴整串 Cookie');
        }
        const { json, res } = await neteaseWeapi('login/cellphone', {
          phone,
          countrycode: '86',
          captcha,
          rememberLogin: 'true',
        });
        if (!json) throw new Error('登录接口无响应，请检查网络');
        if (json.code === 503) throw new Error('验证码不正确或已过期');
        if (json.code !== 200) throw new Error(json.message || json.msg || '登录失败');
        const jar = mliResponseCookies(res);
        const musicU = jar.MUSIC_U || jar.MUSIC_A || '';
        if (!musicU) throw new Error('登录成功但未取到凭证，请改用扫码登录');
        loginCaptcha = '';
        loginTip = '';
        await mliFinishAccountLogin('MUSIC_U=' + musicU);
      } catch (err) {
        loginTip = (err && err.message) || '登录失败';
        ctx.ui.toast(loginTip, 3200);
      } finally {
        loginBusy = false;
        ctx.ui.refreshPanel();
      }
    }


    // ============ QQ 音乐：手机号 + 密码（QQ 互联 ptlogin2） ============
    const MLI_QQ_MOD = BigInt(
      '0xF20CE00BAE5361F8FA3AE9CEFA495362FF7DA1BA628F64A347F0A8C012BF0B25' +
      '4A30CD92ABFFE7A6EE0DC424CB6166F8819EFA5BCCB20EDFB4AD02E412CCF579' +
      'B1CA711D55B8B0B3AEB60153D5E0693A2A86F3167D7847A0CB8B00004716A909' +
      '5D9BADC977CBB804DBDCBA6029A9710869A453F27DFDDF83C016D928B3CBF4C7',
    );

    function mliMd5Bytes(bytes) {
      const bitLen = bytes.length * 8;
      const pad = [];
      for (let i = 0; i < bytes.length; i += 1) pad.push(bytes[i]);
      pad.push(0x80);
      while (pad.length % 64 !== 56) pad.push(0);
      const lenLo = bitLen >>> 0;
      const lenHi = Math.floor(bitLen / 4294967296) >>> 0;
      for (let i = 0; i < 4; i += 1) pad.push((lenLo >>> (8 * i)) & 0xff);
      for (let i = 0; i < 4; i += 1) pad.push((lenHi >>> (8 * i)) & 0xff);
      const S = [7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
        5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
        4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
        6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21];
      const K = [];
      for (let i = 0; i < 64; i += 1) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0;
      let a0 = 0x67452301;
      let b0 = 0xefcdab89;
      let c0 = 0x98badcfe;
      let d0 = 0x10325476;
      const rol = (x, n) => ((x << n) | (x >>> (32 - n))) >>> 0;
      for (let off = 0; off < pad.length; off += 64) {
        const M = [];
        for (let i = 0; i < 16; i += 1) {
          M[i] = pad[off + i * 4] | (pad[off + i * 4 + 1] << 8) | (pad[off + i * 4 + 2] << 16) | (pad[off + i * 4 + 3] << 24);
        }
        let A = a0;
        let B = b0;
        let C = c0;
        let D = d0;
        for (let i = 0; i < 64; i += 1) {
          let F;
          let g;
          if (i < 16) { F = (B & C) | (~B & D); g = i; }
          else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
          else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
          else { F = C ^ (B | ~D); g = (7 * i) % 16; }
          F = (F + A + K[i] + M[g]) >>> 0;
          A = D;
          D = C;
          C = B;
          B = (B + rol(F, S[i])) >>> 0;
        }
        a0 = (a0 + A) >>> 0;
        b0 = (b0 + B) >>> 0;
        c0 = (c0 + C) >>> 0;
        d0 = (d0 + D) >>> 0;
      }
      const out = [];
      [a0, b0, c0, d0].forEach((v) => {
        for (let i = 0; i < 4; i += 1) out.push((v >>> (8 * i)) & 0xff);
      });
      return out;
    }

    function mliHexToBytesLocal(hex) {
      const out = new Uint8Array(Math.floor(hex.length / 2));
      for (let i = 0; i < out.length; i += 1) out[i] = parseInt(hex.substr(i * 2, 2), 16);
      return out;
    }

    function mliBigToBytesLocal(num, len) {
      let hex = num.toString(16);
      if (hex.length % 2) hex = '0' + hex;
      const raw = mliHexToBytesLocal(hex);
      const out = new Uint8Array(len);
      out.set(raw, len - raw.length);
      return out;
    }

    function mliQqRsa(msgBytes) {
      const k = 128;
      const em = new Uint8Array(k);
      em[0] = 0;
      em[1] = 2;
      const psLen = k - 3 - msgBytes.length;
      for (let i = 0; i < psLen; i += 1) em[2 + i] = 1 + Math.floor(Math.random() * 255);
      em[2 + psLen] = 0;
      em.set(msgBytes, 3 + psLen);
      const m = BigInt('0x' + mliBytesToHex(new Uint8Array(em)));
      return mliBigToBytesLocal(mliModPow(m, BigInt(3), MLI_QQ_MOD), k);
    }

    function mliTeaEncryptBytes(data, key) {
      const k = [];
      for (let i = 0; i < 4; i += 1) {
        k.push((((key[i * 4] << 24) >>> 0) | (key[i * 4 + 1] << 16) | (key[i * 4 + 2] << 8) | key[i * 4 + 3]) >>> 0);
      }
      const len = Math.ceil(data.length / 8) * 8;
      const buf = new Uint8Array(len);
      buf.set(data);
      const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
      const delta = 0x9e3779b9;
      for (let o = 0; o < len; o += 8) {
        let v0 = view.getUint32(o);
        let v1 = view.getUint32(o + 4);
        let sum = 0;
        for (let i = 0; i < 16; i += 1) {
          sum = (sum + delta) >>> 0;
          v0 = (v0 + (((((v1 << 4) >>> 0) + k[0]) >>> 0) ^ ((v1 + sum) >>> 0) ^ (((v1 >>> 5) + k[1]) >>> 0))) >>> 0;
          v1 = (v1 + (((((v0 << 4) >>> 0) + k[2]) >>> 0) ^ ((v0 + sum) >>> 0) ^ (((v0 >>> 5) + k[3]) >>> 0))) >>> 0;
        }
        view.setUint32(o, v0);
        view.setUint32(o + 4, v1);
      }
      return buf;
    }

    function mliQqPassword(password, uin, verifycode) {
      const uinBytes = mliBigToBytesLocal(BigInt(uin), 8);
      const md5pwd = new Uint8Array(mliMd5Bytes(mliUtf8Bytes(password)));
      const combined = new Uint8Array(24);
      combined.set(md5pwd, 0);
      combined.set(uinBytes, 16);
      const teaKey = new Uint8Array(mliMd5Bytes(combined));
      const rsaHex = mliBytesToHex(mliQqRsa(md5pwd));
      const vcodeHex = mliBytesToHex(new Uint8Array(mliUtf8Bytes(String(verifycode).toUpperCase())));
      const sLen = ('0000' + (rsaHex.length / 2).toString(16)).slice(-4);
      const cLen = ('0000' + (vcodeHex.length / 2).toString(16)).slice(-4);
      const saltHex = sLen + rsaHex + mliBytesToHex(new Uint8Array(uinBytes)) + cLen + vcodeHex;
      const enc = mliTeaEncryptBytes(mliHexToBytesLocal(saltHex), teaKey);
      return mliBytesToBase64(new Uint8Array(enc)).replace(/\//g, '-').replace(/\+/g, '*').replace(/=/g, '_');
    }

    async function mliQqPhoneLogin() {
      const phone = String(loginPhone || '').replace(/\D/g, '');
      if (!/^1\d{10}$/.test(phone)) {
        loginTip = '请填写 11 位手机号';
        ctx.ui.toast(loginTip);
        ctx.ui.refreshPanel();
        return;
      }
      if (String(loginPassword || '').length < 6) {
        loginTip = '请填写 QQ 密码（至少 6 位）';
        ctx.ui.toast(loginTip);
        ctx.ui.refreshPanel();
        return;
      }
      loginBusy = true;
      loginTip = '正在登录 QQ 音乐…';
      ctx.ui.refreshPanel();
      try {
        const jar = {};
        let ptLoginSig = '';
        let verifycode = '';

        if (!qqCaptchaImage) {
          // 首段：xlogin 取 pt_login_sig → check 判断是否要验证码 → 取验证码图；会话 Cookie 留存到二段复用
          try {
            const xloginUrl =
              'https://xui.ptlogin2.qq.com/cgi-bin/xlogin?which=Login&display=pc&response_type=code&client_id=100497308&redirect_uri=' +
              encodeURIComponent('https://y.qq.com/portal/wx_redirect.html?login_type=1&surl=https://y.qq.com/') +
              '&state=state&scope=all';
            const xRes = await mliHttp({
              method: 'GET',
              url: xloginUrl,
              headers: { 'User-Agent': DESKTOP_UA, Referer: 'https://xui.ptlogin2.qq.com/' },
              readTimeoutMs: 12000,
            });
            Object.assign(jar, mliResponseCookies(xRes));
            ptLoginSig = jar.pt_login_sig || '';
          } catch (err) {
            ptLoginSig = '';
          }

          const checkUrl =
            'https://ssl.ptlogin2.qq.com/check?regmaster=&pt_tea=2&pt_vcode=1&uin=' + phone +
            '&appid=716027609&js_ver=20102616&js_type=1&login_sig=' + encodeURIComponent(ptLoginSig) +
            '&u1=' + encodeURIComponent('https://graph.qq.com/oauth2.0/login_jump') +
            '&r=0.' + String(Date.now()).slice(-8) + '&pt_uistyle=40';
          const checkRes = await mliGetText(checkUrl, {
            'User-Agent': DESKTOP_UA,
            Referer: 'https://xui.ptlogin2.qq.com/',
            Cookie: Object.keys(jar).map((k) => k + '=' + jar[k]).join('; '),
          });
          const m = String(checkRes.body || '').match(/ptui_checkVC\('(\d)','([^']*)','([^']*)'/);
          if (!m) throw new Error('QQ 登录校验未通过，请改用扫码登录');
          Object.assign(jar, mliResponseCookies(checkRes));
          const needCaptcha = m[1] === '1';
          const vcodeFromCheck = m[2];
          const cookieStr = Object.keys(jar).map((k) => k + '=' + jar[k]).join('; ');

          if (needCaptcha) {
            const imgUrl =
              'https://ssl.captcha.qq.com/getimage?uin=' + phone + '&aid=716027609&cap_cd=' +
              encodeURIComponent(vcodeFromCheck) + '&0.' + String(Date.now()).slice(-8);
            const imgRes = await mliHttp({
              method: 'GET',
              url: imgUrl,
              headers: { 'User-Agent': DESKTOP_UA, Cookie: cookieStr },
              responseType: 'base64',
              readTimeoutMs: 12000,
            });
            if (!imgRes.body) throw new Error('图形验证码获取失败，请改用扫码登录');
            Object.assign(jar, mliResponseCookies(imgRes));
            qqCaptchaImage = mliSquareEmbedSvg(mliNormalizeImageDataUri('data:image/jpeg;base64,' + imgRes.body));
            qqCaptchaKey = vcodeFromCheck;
            qqCaptchaVcode = vcodeFromCheck;
            qqCaptchaCookie = Object.keys(jar).map((k) => k + '=' + jar[k]).join('; ');
            qqCaptchaAnswer = '';
            loginTip = '腾讯要求输入图形验证码，照图填写后点「继续登录」';
            return;
          }
          verifycode = vcodeFromCheck;
        } else {
          // 二段：复用首段会话直接提交，不再调 check，避免挑战码轮换导致刚填的答案被丢弃
          qqCaptchaCookie.split(';').forEach((part) => {
            const i = part.indexOf('=');
            if (i > 0) jar[part.slice(0, i).trim()] = part.slice(i + 1).trim();
          });
          ptLoginSig = jar.pt_login_sig || '';
          if (!qqCaptchaAnswer || qqCaptchaAnswer.length < 4) {
            loginTip = '请先填写图片里的验证码';
            return;
          }
          verifycode = qqCaptchaAnswer;
        }

        const p = mliQqPassword(loginPassword, phone, verifycode);
        const loginCookie = Object.keys(jar).map((k) => k + '=' + jar[k]).join('; ');
        const loginUrl =
          'https://ssl.ptlogin2.qq.com/login?u=' + phone +
          '&verifycode=' + encodeURIComponent(verifycode) +
          '&pt_vcode_v1=0&pt_ver=1&p=' + encodeURIComponent(p) +
          '&pt_randsalt=2&u1=' + encodeURIComponent('https://graph.qq.com/oauth2.0/login_jump') +
          '&ptredirect=0&h=1&t=1&g=1&from_ui=1&ptlang=2052&action=2-2-' + Date.now() +
          '&js_ver=20102616&js_type=1&login_sig=' + encodeURIComponent(ptLoginSig) +
          '&pt_uistyle=40&aid=716027609&daid=383&pt_3rd_aid=100497308';
        const loginRes = await mliGetText(loginUrl, {
          'User-Agent': DESKTOP_UA,
          Referer: 'https://xui.ptlogin2.qq.com/',
          Cookie: loginCookie,
        });
        const cb = String(loginRes.body || '').match(/ptuiCB\('(\d+)','\d+','([^']*)','\d+','([^']*)'/);
        if (!cb) throw new Error('QQ 登录返回异常，请改用扫码登录');
        const code = cb[1];
        const msg = cb[3] || '';
        if (code === '2' || code === '5') {
          // 验证码错误 / 过期：清空本地验证码状态，提示用户换一张
          qqCaptchaImage = '';
          qqCaptchaKey = '';
          qqCaptchaAnswer = '';
          qqCaptchaVcode = '';
          qqCaptchaCookie = '';
          throw new Error('图形验证码错误或已过期，请点「换一张验证码」后重新填写');
        }
        if (code === '3') throw new Error('QQ 账号或密码不正确');
        if (code === '4' || code === '7') {
          // 腾讯 ptlogin2 风控：纯 HTTP 插件无法复现浏览器指纹 / JS ticket，直登被拦。
          // 清掉验证码态，面板自动切到扫码，并在面板内持久说明可用通道。
          qqCaptchaImage = '';
          qqCaptchaKey = '';
          qqCaptchaAnswer = '';
          qqCaptchaVcode = '';
          qqCaptchaCookie = '';
          loginMethod = 'qr';
          accountError = 'QQ 密码直登被腾讯风控拦截（需浏览器环境校验，插件无法复现）。请改用「扫码登录」扫授权二维码，或切到「Cookie 粘贴」把登录后的整串 Cookie 粘进来。';
          throw new Error('腾讯风控拦截，已为你切到扫码登录');
        }
        if (code !== '0') throw new Error(msg || 'QQ 登录失败，请改用扫码登录');

        const sigUin = (cb[2].match(/(?:\?|&)uin=([^&]+)/) || [])[1] || '';
        const sigX = (cb[2].match(/(?:\?|&)ptsigx=([^&]+)/) || [])[1] || '';
        if (!sigUin || !sigX) throw new Error('QQ 登录成功但回调参数不全，请改用 Cookie 粘贴');
        const cookies = await mliQqExchange(sigUin, sigX);
        if (!cookies) throw new Error('QQ 登录成功但换取音乐凭证失败' + (qqExchangeFail ? `（${qqExchangeFail}）` : '') + '，请改用 Cookie 粘贴');
        loginPassword = '';
        qqCaptchaImage = '';
        qqCaptchaKey = '';
        qqCaptchaAnswer = '';
        qqCaptchaVcode = '';
        qqCaptchaCookie = '';
        loginTip = '';
        await mliFinishAccountLogin(cookies);
      } catch (err) {
        loginTip = (err && err.message) || 'QQ 登录失败';
        ctx.ui.toast(loginTip, 3200);
      } finally {
        loginBusy = false;
        ctx.ui.refreshPanel();
      }
    }


    // ---- 汽水：手机号 + 短信验证码登录（api.qishui.com passport） ----
    // 跨请求共享的安全 Cookie 罐：建码 / 发短信 / 登录 / 轮询全程复用，避免每次冷启动被风控判为新设备。
    const qishuiJar = {};
    function mliQishuiJarHeader() {
      return Object.keys(qishuiJar).map((k) => k + '=' + qishuiJar[k]).join('; ');
    }
    function mliQishuiHarvest(res) {
      mliMergeResCookies(qishuiJar, res);
    }

    // ============ 汽水音乐：官方抖音 passport 扫码登录 ============
    // 协议依据（均为 2026-12 实测可用）：
    //   - libresoda src/soda/http_login.rs（纯 HTTP 免签名扫码登录）
    //   - zihe114514/qishui-reverse-report docs/04-login.md、docs/07-endpoints.md
    // 实测结论：passport_jssdk_version=2.4.13 / passport_jssdk_type=normal + account_sdk_source_info=00
    // + 本地持久化 msToken/device_id/install_id/verify 才能建码与轮询成功；旧版 4.2.3/lite + 设备注册
    // 方案建码后轮询会被判无效；v1.2.1 起重新提供官方网页版登录（music.douyin.com）与扫码双通道。
    const MLI_QISHUI_AID = '386088';
    const MLI_QS_PC_VERSION = '3.5.2';
    const MLI_QS_PC_UA = 'LunaPC/3.5.2(412998333)';
    const MLI_QS_PASSPORT_UA =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
    let qishuiIdentity = null;

    function mliRandDigits(n, minFirst) {
      const start = typeof minFirst === 'number' ? minFirst : 0;
      let out = String(start + Math.floor(Math.random() * (10 - start)));
      for (let i = 1; i < n; i += 1) out += String(Math.floor(Math.random() * 10));
      return out;
    }

    function mliRandBytes(n) {
      const out = new Uint8Array(n);
      for (let i = 0; i < n; i += 1) out[i] = Math.floor(Math.random() * 256);
      return out;
    }

    function mliBase64Url(bytes) {
      return mliBytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }

    function mliRandHex(n) {
      return mliBytesToHex(mliRandBytes(n));
    }

    function mliRandUuid() {
      const h = mliRandHex(16);
      return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
    }

    function mliQishuiMakeIdentity() {
      return {
        device_id: mliRandDigits(16, 1),
        install_id: mliRandDigits(15, 1),
        cdid: mliRandUuid(),
        msToken: mliBase64Url(mliRandBytes(87)) + '==',
        verify: mliRandUuid() + '.login',
      };
    }

    async function mliQishuiIdentity() {
      if (qishuiIdentity && qishuiIdentity.device_id && qishuiIdentity.msToken) return qishuiIdentity;
      try {
        const saved = await ctx.storage.get('qishui.identity.v3', null);
        if (saved && saved.device_id && saved.install_id && saved.msToken && saved.verify) {
          qishuiIdentity = saved;
          return saved;
        }
      } catch (err) {
        // 忽略
      }
      qishuiIdentity = mliQishuiMakeIdentity();
      try {
        await ctx.storage.set('qishui.identity.v3', qishuiIdentity);
      } catch (err) {
        // 忽略
      }
      return qishuiIdentity;
    }

    function mliQishuiParams(device) {
      return {
        aid: MLI_QISHUI_AID,
        passport_jssdk_version: '2.4.13',
        passport_jssdk_type: 'normal',
        is_from_ttaccountsdk: '1',
        language: 'zh',
        account_sdk_source: 'web',
        p_js_v: '2.4.13',
        p_js_t: 'pro',
        p_zt: '3.3.5',
        p_ver: '1.0.29',
        request_host: 'app://resources',
        p_bd: '1.0.0.41',
        biz_trace_id: mliRandHex(8),
        is_new_login: '1',
        is_from_iesaccountsaas: '1',
        device_id: device.device_id,
        install_id: device.install_id,
        did: device.device_id,
        iid: device.install_id,
        cdid: device.cdid || '',
        device_platform: 'PC',
        version_code: MLI_QS_PC_VERSION,
        account_sdk_source_info: '00',
        msToken: device.msToken,
      };
    }

    function mliQsEncode(params) {
      return Object.keys(params)
        .map((k) => encodeURIComponent(k) + '=' + encodeURIComponent(params[k]))
        .join('&');
    }

    async function mliQishuiQrCreate() {
      // 每次建码重置会话 Cookie 罐，避免上一张码的 csrf / 旧会话串进本次登录。
      Object.keys(qishuiJar).forEach((k) => { delete qishuiJar[k]; });
      const device = await mliQishuiIdentity();
      const params = mliQishuiParams(device);
      params.next = 'https://api.qishui.com';
      params.need_logo = 'false';
      params.need_short_url = 'false';
      params.is_new_login = '1';
      const res = await mliGetText('https://api.qishui.com/passport/web/get_qrcode/?' + mliQsEncode(params), {
        Accept: 'application/json, text/javascript',
        'User-Agent': MLI_QS_PASSPORT_UA,
        'x-tt-passport-verify-portrait': device.verify,
        'x-tt-passport-trace-id': params.biz_trace_id,
      }, 15000);
      mliQishuiHarvest(res);
      const rawBody = String((res && res.body) || '');
      if (/^\s*<html|\s*<!doctype/i.test(rawBody)) {
        throw new Error('汽水 passport 返回了网页错误页，请稍后点「换一张」重试，或使用网页版登录 / Cookie 粘贴');
      }
      const json = mliParseJson(rawBody) || {};
      if (Number(json.status_code || 0) !== 0) {
        throw new Error(json.message || json.description || ('汽水二维码生成失败（status_code ' + String(json.status_code || '?') + '）'));
      }
      const data = json.data || {};
      if (Number(data.error_code || 0) !== 0) {
        throw new Error(data.description || data.message || ('汽水二维码生成失败（error_code ' + String(data.error_code) + '）'));
      }
      if (!data.token || !data.qrcode_index_url) {
        throw new Error(data.description || '汽水二维码生成失败，请稍后点「换一张」重试，或使用网页版登录');
      }
      // 官方 qrcode_index_url 就是二维码原文（2026-12-17 实测不能用旧 light/invoke/scan_login 改写，
      // 旧链接会 302 到 scan_error.html）；这里用本地小体积 GIF 重绘，避免 18KB 官方 PNG 在面板不显示。
      const qrPayload = String(data.qrcode_index_url);
      const qrImage = mliQrBitmapDataUri(qrPayload, 2, 6);
      const initialCookies = {};
      mliMergeResCookies(initialCookies, res);
      Object.keys(initialCookies).forEach((k) => { qishuiJar[k] = initialCookies[k]; });
      const initialSid = {};
      ['sessionid', 'sessionid_ss', 'sid_guard', 'sid_tt'].forEach((k) => {
        if (initialCookies[k]) initialSid[k] = initialCookies[k];
      });
      return {
        platform: 'qishui',
        key: data.token,
        qrImage,
        qrText: qrPayload,
        scanUrl: qrPayload,
        initialCookies,
        initialSid,
        status: 'waiting',
        tip: '用抖音或汽水音乐 App 扫码并点「确认登录」；扫不上可点「保存高清二维码到相册」再用扫一扫→相册',
        device,
        cookie: Object.keys(initialCookies).filter((k) => initialCookies[k]).map((k) => k + '=' + initialCookies[k]).join('; '),
      };
    }

    async function mliQishuiQrCheck(session) {
      const SID_KEYS = ['sessionid', 'sessionid_ss', 'sid_guard', 'sid_tt'];
      const device = session.device || (await mliQishuiIdentity());
      const params = mliQishuiParams(device);
      const body =
        'need_logo=false&need_short_url=false&is_frontier=true&is_new_login=1' +
        '&next=' + encodeURIComponent('https://api.qishui.com') +
        '&token=' + encodeURIComponent(session.key);
      const initial = Object.assign({}, session.initialCookies || {});
      const initialSid = Object.assign({}, session.initialSid || {});
      if (!Object.keys(initial).length && session.cookie) {
        String(session.cookie).split(';').forEach((part) => {
          const i = part.indexOf('=');
          if (i > 0) initial[part.slice(0, i).trim()] = part.slice(i + 1).trim();
        });
      }
      const all = {};
      Object.keys(initial).forEach((k) => { if (initial[k]) all[k] = initial[k]; });
      Object.keys(qishuiJar).forEach((k) => { if (qishuiJar[k]) all[k] = qishuiJar[k]; });
      const cookieHeader = () => Object.keys(all).filter((k) => all[k]).map((k) => k + '=' + all[k]).join('; ');
      const harvest = (r) => {
        mliMergeResCookies(all, r);
        mliMergeResCookies(qishuiJar, r);
      };
      const findNewSession = () =>
        SID_KEYS.find((k) => all[k] && String(all[k]) !== String(initialSid[k] || ''));
      const finishSuccess = () => {
        if (!findNewSession()) return null;
        session.cookie = cookieHeader();
        return { state: 'success', cookie: session.cookie };
      };

      const res = await mliHttp({
        method: 'POST',
        url: 'https://api.qishui.com/passport/web/check_qrconnect/?' + mliQsEncode(params),
        headers: {
          Accept: 'application/json, text/javascript',
          'User-Agent': MLI_QS_PASSPORT_UA,
          'Content-Type': 'application/x-www-form-urlencoded',
          'x-ss-stub': mliMd5(body).toUpperCase(),
          'x-tt-passport-verify-portrait': device.verify,
          'x-tt-passport-trace-id': params.biz_trace_id,
          ...(cookieHeader() ? { Cookie: cookieHeader() } : {}),
        },
        body,
        followRedirects: false,
        readTimeoutMs: 15000,
      });
      harvest(res);

      // 2026-12-17 实测：汽水可能「一边下发登录态 Cookie，一边回 error_code=7」。
      // 必须优先检查响应里是否出现新的 sessionid/sid_guard，不能先按 error 7 丢弃凭证。
      const early = finishSuccess();
      if (early) return early;

      const json = mliParseJson(res.body) || {};
      const data = json.data || {};
      const status = String(data.status || '').replace(/^"|"$/g, '').toLowerCase();
      const errCode = Number(data.error_code || json.error_code || json.status_code || 0);
      const accountFlow = String(data.account_flow || '').toLowerCase();
      const httpStatus = Number(res.status || 0);
      let location = String((res.headers && (res.headers.location || res.headers.Location)) || '');
      const redirectStart = String(data.redirect_url || location || '');

      // 扫码确认后的 SSO 回调链允许 qishui.com / douyin.com（含 sso 子域），最多跟 6 跳，
      // 全程累积 Cookie；任何一跳出现登录态即完成，不再死锁 api.qishui.com。
      const isTrustedCallback = (rawUrl) => {
        try {
          const u = new URL(String(rawUrl));
          if (u.protocol !== 'https:') return false;
          const host = u.hostname.toLowerCase();
          return host === 'qishui.com' || host.endsWith('.qishui.com') ||
            host === 'douyin.com' || host.endsWith('.douyin.com');
        } catch (err) {
          return false;
        }
      };
      const followCallback = async (startUrl) => {
        let target = String(startUrl || '');
        let base = 'https://api.qishui.com/';
        for (let hop = 0; hop < 6 && target; hop += 1) {
          let nextUrl = '';
          try { nextUrl = new URL(target, base).toString(); } catch (err) { break; }
          if (!isTrustedCallback(nextUrl)) break;
          if (findNewSession()) break;
          try {
            const hopRes = await mliHttp({
              method: 'GET',
              url: nextUrl,
              headers: {
                Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                'User-Agent': MLI_QS_PASSPORT_UA,
                'x-tt-passport-verify-portrait': device.verify,
                ...(cookieHeader() ? { Cookie: cookieHeader() } : {}),
              },
              followRedirects: false,
              readTimeoutMs: 15000,
            });
            harvest(hopRes);
            const nextLoc = String((hopRes.headers && (hopRes.headers.location || hopRes.headers.Location)) || '');
            if (hopRes.status >= 300 && hopRes.status < 400 && nextLoc) {
              base = nextUrl;
              target = nextLoc;
              continue;
            }
            break;
          } catch (err) {
            break;
          }
        }
      };

      const confirmedByPayload =
        /confirm|success|^3$/.test(status) || data.logged_in === true || data.session_cookie !== undefined;
      const redirectedToLogin = httpStatus >= 300 && httpStatus < 400 && Boolean(location);
      if ((confirmedByPayload || redirectedToLogin) && !/expire|timeout|cancel/.test(status)) {
        const followed = finishSuccess();
        if (followed) return followed;
        if (redirectStart) {
          await followCallback(redirectStart);
          const afterFollow = finishSuccess();
          if (afterFollow) return afterFollow;
        }
        // 响应体里兜底提取 session_cookie / sessionid（部分版本 302 正文带 Cookie 串）
        ['session_cookie', 'cookie'].forEach((k) => {
          if (typeof data[k] === 'string') {
            String(data[k]).split(';').forEach((part) => {
              const i = part.indexOf('=');
              if (i > 0) {
                const key = part.slice(0, i).trim();
                const val = part.slice(i + 1).trim();
                if (key && val) all[key] = val;
              }
            });
          }
        });
        ['sessionid', 'sessionid_ss', 'sid_guard', 'sid_tt', 'session_id'].forEach((k) => {
          if (typeof data[k] === 'string' && data[k].trim()) {
            const key = k === 'session_id' ? 'sessionid' : k;
            all[key] = data[k].trim();
          }
        });
        const extracted = finishSuccess();
        if (extracted) return extracted;
        if (confirmedByPayload) {
          return {
            state: 'error',
            tip: '扫码已确认但没拿到汽水登录态（可能被风控要求二次验证），请改用「汽水音乐网页版登录」或粘贴 Cookie',
          };
        }
      }

      if (errCode === 7) {
        return {
          state: 'waiting',
          tip: '汽水风控冷却中（错误码 7），5 秒后自动继续轮询；若多次失败请改用「汽水音乐网页版登录」',
          cooldownMs: 5000,
        };
      }
      if (errCode === 2046 || accountFlow === 'verify') {
        return {
          state: 'scanned',
          tip: '汽水要求二次安全验证：请在手机 App 完成，或直接用「汽水音乐网页版登录」',
          cooldownMs: 4000,
        };
      }
      if (errCode !== 0) {
        if (errCode === 16) {
          return { state: 'waiting', tip: '汽水设备校验中，请稍候，二维码保持有效…', cooldownMs: 4000 };
        }
        return { state: 'waiting', tip: '汽水二维码校验波动（错误码 ' + errCode + '），稍后自动重试…', cooldownMs: 3500 };
      }
      if (/expire|^4$/.test(status)) {
        return { state: 'expired', tip: '汽水二维码已过期，点「换一张」重新生成' };
      }
      if (/error|failed|refused|cancel/.test(status)) {
        return { state: 'waiting', tip: '汽水返回异常状态，稍后自动重试…', cooldownMs: 3500 };
      }
      if (/scan|^2$/.test(status)) {
        return { state: 'scanned', tip: '已扫码，请在手机上点「确认登录」' };
      }
      return { state: 'waiting', tip: '等待汽水音乐 / 抖音 App 扫码' };
    }

function mliQrBadge(status) {
      if (status === 'scanned') return '已扫码';
      if (status === 'expired') return '已过期';
      if (status === 'error') return '需重试';
      if (status === 'success') return '成功';
      return '待扫码';
    }

    function mliLoginMatrixBlock() {
      const rows = PLATFORM_ORDER.map((pid) => {
        const c = LOGIN_CAPS[pid] || { methods: [], reason: '' };
        const m = c.methods;
        let way = '链接 / 文本导入';
        if (pid === 'universal') way = '任意平台链接 / 歌单 ID / 文本清单';
        else if (pid === 'netease') way = '官方网页登录 / 手机号 + 密码 / 短信验证码 / 高清扫码';
        else if (pid === 'qq') way = '官方网页登录 / 手机号 + QQ 密码 / 高清扫码';
        else if (pid === 'qishui') way = '汽水音乐网页版登录 / 抖音·汽水官方扫码 / 整串 Cookie 粘贴';
        else if (m.indexOf('cookie') >= 0) way = 'Cookie 粘贴';
        else if (pid === 'kugou') way = '直接读弥音里已登录的酷狗账号';
        return { label: PLATFORM_META[pid].full, value: way };
      });
      return {
        type: 'collapsible',
        id: 'loginMatrix',
        title: '各平台分别支持哪种登录',
        summary: '网易云 / QQ / 汽水面板内直登，其余走链接或 Cookie',
        defaultOpen: false,
        blocks: [
          { type: 'kv-grid', items: rows },
          {
            type: 'notice',
            tone: 'info',
            text: '插件内登录只做实测能跑通的通道：网易云（官方网页登录 / 手机号 + 密码 / 验证码 / 2026 新版客户端扫码）、QQ 音乐（官方网页登录 / 手机号 + 密码 / 验证码 / 高清扫码）、汽水音乐（汽水音乐网页版登录 / 抖音·汽水官方扫码 / 整串 Cookie）、酷狗（直接读弥音里已登录的账号）。各平台手机号分别独立保存，互不互通；其余未登录的歌单，用「通用导入」粘链接 / ID 或贴文本清单即可整单迁移。',
          },
        ],
      };
    }

    function loginBlocksFor(meta) {
      const blocks = [];
      const caps = LOGIN_CAPS[platform] || { methods: [], reason: '' };
      const supportsPhone = caps.methods.indexOf('phone') >= 0;
      const supportsQr = caps.methods.indexOf('qr') >= 0;
      const supportsCookie = caps.methods.indexOf('cookie') >= 0 || caps.methods.length === 0;
      const canNative = mliCanNativeLogin() && (supportsQr || supportsPhone);

      if (!canNative) {
        blocks.push({
          type: 'notice',
          tone: 'warning',
          text: mliCanNativeLogin()
            ? `${caps.reason || meta.full + '暂未开放插件内直接登录。'} Cookie 一键登录：点「打开登录网址」登录 → 回插件复制整串 Cookie 粘贴 → 插件自动识别凭证，点「登录并拉取歌单」即可（自动提取 ${meta.cookieFields.join(' / ') || '所需字段'}）。`
            : `当前弥音版本未开放插件直连登录。${caps.reason || ''} Cookie 一键登录：点「打开登录网址」登录 → 回插件复制整串 Cookie 粘贴 → 插件自动识别凭证，点「登录并拉取歌单」即可（自动提取 ${meta.cookieFields.join(' / ') || '所需字段'}）。`,
        });
        blocks.push({
          type: 'button-row',
          buttons: [
            { id: 'openLoginApp', label: '打开登录网址', action: 'openLoginApp', variant: 'secondary', allowWhileBusy: true },
            { id: 'copyLoginUrl', label: '复制登录网址', action: 'copyLoginUrl', variant: 'secondary', allowWhileBusy: true },
          ],
        });
        blocks.push({
          type: 'text-input',
          id: 'cookieInput',
          label: `${meta.full} 凭证`,
          placeholder: '整串 Cookie、Cookie: xxx 前缀、或只填关键字段的值，都可以',
          value: cookieInput,
          multiline: true,
          rows: 4,
          clearable: true,
          submitLabel: accountLoading ? '登录中…' : '登录并拉取歌单',
          action: 'loginAccount',
          hint: meta.cookieHint,
        });
        if (accountError) blocks.push({ type: 'notice', tone: 'error', text: accountError });
        return blocks;
      }

      blocks.push({
        type: 'notice',
        tone: 'info',
        text: supportsPhone
          ? '内置登录：填手机号 + 密码，或收一条短信验证码就能登录，登录后自动列出你账号里的全部歌单（含私人歌单、我喜欢），不用再复制 Cookie。'
          : (platform === 'qishui'
            ? '内置登录：推荐用上方「汽水音乐网页版登录」（打开官方 music.douyin.com 用抖音扫码 / 手机号登录）；也可以用下方二维码扫码或粘贴整串 Cookie，登录后自动列出汽水账号里的全部歌单。'
            : '内置登录：直接扫码授权，登录后自动列出你账号里的全部歌单。二维码也可截图后在手机 App 的「扫一扫 → 相册」里选择。'),
      });

      const webConf = mliWebLoginConfig(platform);
      if (mliWebLoginSupported() && webConf) {
        blocks.push({
          type: 'notice',
          tone: 'info',
          text: platform === 'qishui'
            ? '点「汽水音乐网页版登录」，在弹出的官方 music.douyin.com 页面用抖音扫码或手机号登录，成功后自动完成；页面关闭前请等登录完成。'
            : `推荐：点「${meta.full}官方网页登录」，在弹出的官方页面扫码 / 登录，成功后自动完成，不需要手动复制 Cookie。`,
        });
        blocks.push({
          type: 'button-row',
          buttons: [
            {
              id: 'webLogin',
              label: `${meta.full}官方网页登录（推荐）`,
              action: 'webLogin',
              variant: 'primary',
              loading: loginBusy,
              allowWhileBusy: true,
            },
          ],
        });
      }

      const chips = [];
      if (supportsPhone) chips.push({ id: 'lm-phone', label: '手机号登录', active: loginMethod === 'phone', action: 'switchLoginMethod', payload: { method: 'phone' }, allowWhileBusy: true });
      chips.push({ id: 'lm-qr', label: '扫码登录', active: loginMethod === 'qr' || (!supportsPhone && loginMethod === 'cookie'), action: 'switchLoginMethod', payload: { method: 'qr' }, allowWhileBusy: true });
      chips.push({ id: 'lm-cookie', label: 'Cookie 粘贴', active: loginMethod === 'cookie', action: 'switchLoginMethod', payload: { method: 'cookie' }, allowWhileBusy: true });
      blocks.push({ type: 'filter-chips', items: chips });

      if (loginMethod === 'phone' && supportsPhone) {
        const isQq = platform === 'qq';
        const isQishui = platform === 'qishui';
        blocks.push({
          type: 'text-input',
          id: 'loginPhone',
          label: isQq ? '手机号（绑定的 QQ 号）' : '手机号',
          placeholder: '11 位手机号',
          value: loginPhone,
          action: 'setLoginPhone',
          submitLabel: '保存手机号',
          hint: isQq ? '用于 QQ 互联登录，只发给腾讯官方接口' : (isQishui ? '用于向汽水（抖音）账号体系发短信验证码，只发给官方接口' : '只用于向网易云发起登录，不上传任何第三方服务器'),
        });
        if (!isQishui) blocks.push({
          type: 'text-input',
          id: 'loginPwd',
          label: isQq ? 'QQ 密码' : '登录密码',
          placeholder: '填完点右侧按钮直接登录',
          value: '',
          action: 'doPhoneLogin',
          submitLabel: loginBusy ? '登录中…' : (isQq ? '用手机号 + 密码登录' : '用密码登录'),
          hint: isQq
            ? '密码在本地做 MD5 后经 RSA + TEA 加密发给腾讯，不保存明文；腾讯要验证码时会显示图片'
            : '密码只在本地做一次 MD5 摘要后发给网易云，插件不保存明文',
        });
        if (isQq) {
          if (qqCaptchaImage) {
            blocks.push({
              type: 'media-grid',
              columns: 1,
              items: [{
                id: 'qq-cap',
                title: '图形验证码（已放大，看清后再输入）',
                subtitle: '腾讯要求人机校验；看不清点下方「换一张」',
                coverUrl: qqCaptchaImage,
                action: 'noopQr',
              }],
            });
            blocks.push({
              type: 'button-row',
              buttons: [
                { id: 'refreshQqCaptcha', label: '换一张验证码', action: 'refreshQqCaptcha', variant: 'secondary', allowWhileBusy: true, loading: loginBusy },
              ],
            });
            blocks.push({
              type: 'text-input',
              id: 'qqCaptcha',
              label: '验证码',
              placeholder: '照上图输入',
              value: '',
              action: 'setQqCaptcha',
              submitLabel: loginBusy ? '登录中…' : '继续登录',
            });
          }
          // QQ 密码直登被风控时，另提供官方手机验证码通道（LoginServer）
          const coolRemainQq = Math.max(0, Math.ceil((smsCooldownUntil - Date.now()) / 1000));
          blocks.push({
            type: 'button-row',
            buttons: [
              { id: 'sendSmsQq', label: coolRemainQq > 0 ? `重发验证码（${coolRemainQq}s）` : '用短信验证码登录', action: 'sendSmsCode', variant: 'secondary', allowWhileBusy: true, loading: loginBusy, disabled: coolRemainQq > 0 },
            ],
          });
          if (coolRemainQq > 0) {
            blocks.push({ type: 'notice', tone: 'info', text: `验证码 60 秒内有效，已进入 ${coolRemainQq} 秒倒计时，结束后可重发。` });
          }
          blocks.push({
            type: 'text-input',
            id: 'loginCaptcha',
            label: 'QQ 短信验证码',
            placeholder: '收到验证码后填这里登录',
            value: '',
            action: 'doCaptchaLogin',
            submitLabel: loginBusy ? '登录中…' : '验证码登录',
          });
        } else {
        const coolRemain = Math.max(0, Math.ceil((smsCooldownUntil - Date.now()) / 1000));
        blocks.push({
          type: 'button-row',
          buttons: [
            { id: 'sendSms', label: coolRemain > 0 ? `重发验证码（${coolRemain}s）` : '发送短信验证码', action: 'sendSmsCode', variant: 'secondary', allowWhileBusy: true, loading: loginBusy, disabled: coolRemain > 0 },
          ],
        });
        if (coolRemain > 0) {
          blocks.push({ type: 'notice', tone: 'info', text: `验证码 60 秒内有效，已进入 ${coolRemain} 秒倒计时，结束后可重发。` });
        }
        blocks.push({
          type: 'text-input',
          id: 'loginCaptcha',
          label: '短信验证码',
          placeholder: '没设密码 / 密码不对时用这个',
          value: '',
          action: 'doCaptchaLogin',
          submitLabel: loginBusy ? '登录中…' : '验证码登录',
        });
        }
      } else if (loginMethod === 'qr' || !supportsPhone) {
        if (qrSession && qrSession.qrImage) {
          blocks.push({
            type: 'qr-card',
            id: 'qr-card',
            value: qrSession.qrText || qrSession.scanUrl || '',
            imageUrl: qrSession.qrImage,
            title: qrSession.status === 'success' ? '登录成功' : `${meta.full}扫码登录`,
            statusText: mliQrBadge(qrSession.status) + (qrSession.tip ? ' · ' + qrSession.tip : ''),
            subtitle: platform === 'qishui'
              ? '若面板二维码扫不出：点下方「保存高清二维码到相册」，再打开抖音 / 汽水音乐 App → 扫一扫 → 相册选择这张图。'
              : '若面板二维码扫不出：点下方「保存高清二维码到相册」，再打开手机 App → 扫一扫 → 相册选择这张图；也可以直接用上方官方网页登录。',
            action: 'saveQr',
            actionLabel: '保存高清二维码到相册',
          });
          blocks.push({
            type: 'button-row',
            buttons: [
              { id: 'saveQr', label: '保存高清二维码', action: 'saveQr', variant: 'secondary', allowWhileBusy: true },
              { id: 'refreshQr', label: '换一张', action: 'refreshQr', variant: 'secondary', allowWhileBusy: true, loading: loginBusy },
            ],
          });
        } else {
          blocks.push({
            type: 'button-row',
            buttons: [
              { id: 'startQr', label: loginBusy ? '生成中…' : `生成${meta.full}登录二维码`, action: 'startQrLogin', variant: 'primary', loading: loginBusy, allowWhileBusy: true },
            ],
          });
        }
      } else {
        blocks.push({
          type: 'notice',
          tone: 'info',
          text: 'Cookie 一键登录：① 点「打开登录网址」在网页 / App 登录 → ② 回到插件复制整串 Cookie 粘贴到这里 → ③ 插件自动识别凭证，点「登录并拉取歌单」即可。自动提取 ' + (meta.cookieFields.join(' / ') || '所需字段') + '。',
        });
        blocks.push({
          type: 'button-row',
          buttons: [
            { id: 'openLoginApp', label: '打开登录网址', action: 'openLoginApp', variant: 'secondary', allowWhileBusy: true },
            { id: 'copyLoginUrl', label: '复制登录网址', action: 'copyLoginUrl', variant: 'secondary', allowWhileBusy: true },
          ],
        });
        blocks.push({
          type: 'text-input',
          id: 'cookieInput',
          label: `${meta.full} 凭证`,
          placeholder: '整串 Cookie、Cookie: xxx 前缀、或只填关键字段的值，都可以',
          value: cookieInput,
          multiline: true,
          rows: 4,
          clearable: true,
          submitLabel: accountLoading ? '登录中…' : '登录并拉取歌单',
          action: 'loginAccount',
          hint: meta.cookieHint,
        });
      }

      if (loginTip) blocks.push({ type: 'notice', tone: 'info', text: loginTip });
      if (accountError) blocks.push({ type: 'notice', tone: 'error', text: accountError });
      blocks.push(mliLoginMatrixBlock());
      return blocks;
    }

    // ---------------- 网易云 ----------------
    function neteaseHeaders(cookie) {
      const h = {
        'User-Agent': DESKTOP_UA,
        Referer: 'https://music.163.com/',
        Accept: 'application/json, text/plain, */*',
      };
      if (cookie) h.Cookie = cookie;
      return h;
    }

    function normalizeNeteaseCookie(raw) {
      return buildPlatformCredential('netease', raw).cookie;
    }

    async function neteaseLogin(rawCookie) {
      const cookie = normalizeNeteaseCookie(rawCookie);
      if (!cookie) throw new Error('请先粘贴 MUSIC_U Cookie');
      const urls = [
        'https://music.163.com/api/nuser/account/get',
        'https://music.163.com/api/w/nuser/account/get',
        'https://music.163.com/wami/api/w/nuser/account/get',
      ];
      let profile = null;
      let lastErr = '';
      for (const url of urls) {
        try {
          const json = await ctx.http.getJson(url, neteaseHeaders(cookie), 10000);
          if (json && json.profile && json.profile.userId) {
            profile = json.profile;
            break;
          }
          lastErr = (json && (json.message || json.msg)) || '';
        } catch (err) {
          lastErr = (err && err.message) || '';
        }
      }
      const hasMusicU = Boolean(cookieValue(cookie, 'MUSIC_U') || cookieValue(cookie, 'MUSIC_A'));
      if (!profile) {
        // 容错：官方网页登录成功后 MUSIC_U 已是有效凭证，资料接口偶发风控波动时不丢弃登录态
        if (!hasMusicU) throw new Error('登录失败：Cookie 无效或已过期，请重新登录' + (lastErr ? '（' + lastErr + '）' : ''));
        profile = { userId: '', nickname: '' };
      }
      accounts.netease = { cookie, uid: String(profile.userId || ''), nickname: String(profile.nickname || '') };
      await saveAccounts();
      return accounts.netease;
    }

    async function neteaseAccountPlaylists() {
      const acc = accounts.netease;
      if (!acc) throw new Error('请先登录网易云账号');
      if (!acc.uid) {
        // 补一次 uid 解析（首次登录时资料接口波动的情况）
        try {
          const j = await ctx.http.getJson('https://music.163.com/api/nuser/account/get', neteaseHeaders(acc.cookie), 10000);
          if (j && j.profile && j.profile.userId) {
            acc.uid = String(j.profile.userId);
            acc.nickname = String(j.profile.nickname || acc.nickname || '');
            await saveAccounts();
          }
        } catch (err) {
          // 忽略
        }
      }
      if (!acc.uid) throw new Error('未能获取网易云账号 uid，请重新登录或更换登录方式');
      const out = [];
      for (let offset = 0; offset < MAX_ACCOUNT_PLAYLISTS; offset += 100) {
        const json = await ctx.http.getJson(
          `https://music.163.com/api/user/playlist?uid=${encodeURIComponent(acc.uid)}&limit=100&offset=${offset}`,
          neteaseHeaders(acc.cookie),
          10000,
        );
        const list = (json && Array.isArray(json.playlist) && json.playlist) || [];
        for (const p of list) {
          out.push({
            id: String(p.id),
            name: String(p.name || ''),
            trackCount: Number(p.trackCount || 0),
            coverUrl: String(p.coverImgUrl || ''),
            owned: !p.subscribed,
          });
        }
        if (!json || !json.more || !list.length) break;
      }
      return out;
    }

    async function fetchNetEasePlaylist(id, mySeq) {
      const acc = accounts.netease;
      const headers = neteaseHeaders(acc && acc.cookie);
      let json = await ctx.http.getJson(
        `https://music.163.com/api/v6/playlist/detail?id=${encodeURIComponent(id)}&n=1000&s=0`,
        headers,
        10000,
      );
      let pl = (json && json.playlist) || null;
      if (!pl) {
        json = await ctx.http.getJson(
          `https://music.163.com/api/playlist/detail?id=${encodeURIComponent(id)}`,
          headers,
          10000,
        );
        pl = (json && (json.playlist || json.result)) || null;
      }
      if (!pl) throw new Error('未能读取该网易云歌单（私密歌单请先登录 Cookie）');
      const name = String(pl.name || `网易云歌单 ${id}`).trim();
      const hydratedById = new Map();
      const initialList = Array.isArray(pl.tracks) ? pl.tracks : [];
      for (const raw of initialList) {
        const parsed = extractNetEaseTrack(raw);
        if (parsed && parsed.id) hydratedById.set(parsed.id, parsed);
      }
      const allTrackIds = Array.isArray(pl.trackIds)
        ? pl.trackIds.map((t) => String((t && t.id) || '').trim()).filter(Boolean)
        : [];
      const totalRaw = Math.max(allTrackIds.length, initialList.length);
      truncatedFromTotal = totalRaw > MAX_IMPORT_TRACKS ? totalRaw : 0;
      const trackIds = allTrackIds.slice(0, MAX_IMPORT_TRACKS);
      const missingIds = trackIds.filter((tid) => !hydratedById.has(tid));
      fetchTotal = trackIds.length || initialList.length;
      fetchDone = Math.min(fetchTotal, hydratedById.size);
      sourceLabel = `网易云音乐 · #${id}`;
      if (missingIds.length > 0) ctx.ui.refreshPanel();
      for (let i = 0; i < missingIds.length; i += 100) {
        if (stopRequested || mySeq !== runSeq) break;
        const chunk = missingIds.slice(i, i + 100);
        const cParam = JSON.stringify(chunk.map((tid) => ({ id: Number(tid) })));
        let batch = await ctx.http.getJson(
          `https://music.163.com/api/v3/song/detail?c=${encodeURIComponent(cParam)}`,
          headers,
          10000,
        );
        let songs = (batch && Array.isArray(batch.songs) ? batch.songs : null) || null;
        if (!songs || !songs.length) {
          batch = await ctx.http.getJson(
            `https://music.163.com/api/song/detail?ids=${encodeURIComponent(`[${chunk.join(',')}]`)}`,
            headers,
            10000,
          );
          songs = (batch && Array.isArray(batch.songs) ? batch.songs : null) || [];
        }
        for (const raw of songs) {
          const parsed = extractNetEaseTrack(raw);
          if (parsed && parsed.id) hydratedById.set(parsed.id, parsed);
        }
        fetchDone = Math.min(fetchTotal, hydratedById.size);
        ctx.ui.refreshPanel();
      }
      const tracks = [];
      if (trackIds.length > 0) {
        for (const tid of trackIds) {
          const item = hydratedById.get(tid);
          if (item) tracks.push(item);
        }
      } else {
        for (const raw of initialList.slice(0, MAX_IMPORT_TRACKS)) {
          const parsed = extractNetEaseTrack(raw);
          if (parsed) tracks.push(parsed);
        }
      }
      if (!tracks.length) throw new Error('该歌单暂无可读取曲目，请检查歌单隐私设置');
      return { name, tracks, label: `网易云音乐 · #${id}` };
    }

    // ---------------- QQ 音乐 ----------------
    function qqHeaders(cookie) {
      const h = {
        'User-Agent': DESKTOP_UA,
        Referer: 'https://y.qq.com/',
        Origin: 'https://y.qq.com',
        Accept: 'application/json, text/plain, */*',
      };
      if (cookie) h.Cookie = cookie;
      return h;
    }

    function extractQqUin(cookie) {
      const raw = cookieValue(cookie, 'uin') || cookieValue(cookie, 'p_uin');
      const m = /^o?0*(\d{5,15})$/.exec(raw);
      return m ? m[1] : '';
    }

    async function qqLogin(rawCookie) {
      const cookie = buildPlatformCredential('qq', rawCookie).cookie;
      const uin = extractQqUin(cookie);
      if (!uin) throw new Error('Cookie 中未找到 uin，请确认已复制 y.qq.com 整串 Cookie');
      let verified = false;
      try {
        const json = await ctx.http.getJson(
          `https://c.y.qq.com/rsc/fcgi-bin/fcg_user_created_diss?hostuin=${uin}&sin=0&size=5&format=json&inCharset=utf8&outCharset=utf-8`,
          qqHeaders(cookie),
          10000,
        );
        verified = Boolean(json && json.code === 0);
      } catch (err) {
        verified = false;
      }
      const hasKey = Boolean(
        cookieValue(cookie, 'qm_keyst') || cookieValue(cookie, 'qqmusic_key') ||
        cookieValue(cookie, 'p_skey') || cookieValue(cookie, 'skey'),
      );
      // 容错：网页登录成功后官方会下发 uin + qm_keyst/qqmusic_key（或 p_skey），
      // 资料接口偶发风控/限流时不丢弃已到手的登录态；凭证完全不完整才报错。
      if (!verified && !hasKey) throw new Error('登录校验失败：Cookie 无效或已过期，请重新登录');
      accounts.qq = { cookie, uin, nickname: `QQ ${uin}`, hasKeyst: Boolean(cookieValue(cookie, 'qm_keyst') || cookieValue(cookie, 'qqmusic_key')) };
      await saveAccounts();
      return accounts.qq;
    }

    async function qqFavoriteTotal(uin, cookie) {
      const json = await ctx.http.getJson(
        `https://c.y.qq.com/fav/fcgi-bin/fcg_get_profile_order_asset.fcg?${qqProfileAssetParams(uin, '1', 0, 1)}`,
        qqHeaders(cookie),
        10000,
      );
      if (!json || json.code !== 0) return 0;
      return Number((json.data && json.data.totalsong) || 0);
    }

    async function qqAccountPlaylists() {
      const acc = accounts.qq;
      if (!acc) throw new Error('请先登录 QQ 音乐账号');
      const out = [];
      const seen = new Set();
      const add = (p) => {
        if (!p.id || seen.has(p.id)) return;
        seen.add(p.id);
        out.push(p);
      };
      const favTotal = await qqFavoriteTotal(acc.uin, acc.cookie).catch(() => 0);
      if (favTotal > 0) {
        add({ id: 'fav', name: '我喜欢的歌曲', trackCount: favTotal, coverUrl: '', owned: true });
      }
      for (let sin = 0; sin < MAX_ACCOUNT_PLAYLISTS; sin += 100) {
        const json = await ctx.http.getJson(
          `https://c.y.qq.com/rsc/fcgi-bin/fcg_user_created_diss?hostuin=${acc.uin}&sin=${sin}&size=100&format=json&inCharset=utf8&outCharset=utf-8`,
          qqHeaders(acc.cookie),
          10000,
        );
        const data = (json && json.data) || {};
        const list = (Array.isArray(data.disslist) && data.disslist) || (Array.isArray(data.list) && data.list) || [];
        for (const p of list) {
          const id = String(p.dissid || p.tid || '');
          if (!id || id === '0') continue;
          add({
            id,
            name: String(p.diss_name || p.dissname || p.title || ''),
            trackCount: Number(p.song_cnt || p.song_num || p.song_count || p.songnum || 0),
            coverUrl: String(p.diss_cover || p.cover || p.imgurl || ''),
            owned: true,
          });
        }
        if (!list.length || list.length < 100) break;
      }
      for (let sin = 0; sin < MAX_ACCOUNT_PLAYLISTS; sin += 100) {
        const json = await ctx.http.getJson(
          `https://c.y.qq.com/fav/fcgi-bin/fcg_get_profile_order_asset.fcg?${qqProfileAssetParams(acc.uin, '3', sin, 100)}`,
          qqHeaders(acc.cookie),
          10000,
        );
        const list = (json && json.data && Array.isArray(json.data.cdlist) && json.data.cdlist) || [];
        for (const p of list) {
          const id = String(p.dissid || '');
          if (!id || id === '0') continue;
          add({
            id,
            name: String(p.dissname || ''),
            trackCount: Number(p.songnum || 0),
            coverUrl: String(p.logo || ''),
            owned: false,
          });
        }
        if (!list.length || list.length < 100) break;
      }
      return out;
    }

    async function fetchQqFavorites(mySeq) {
      const acc = accounts.qq;
      if (!acc) throw new Error('请先登录 QQ 音乐账号');
      const tracks = [];
      const seen = new Set();
      let total = 0;
      for (let sin = 0; sin < MAX_IMPORT_TRACKS; sin += 100) {
        if (stopRequested || mySeq !== runSeq) break;
        const json = await ctx.http.getJson(
          `https://c.y.qq.com/fav/fcgi-bin/fcg_get_profile_order_asset.fcg?${qqProfileAssetParams(acc.uin, '1', sin, 100)}`,
          qqHeaders(acc.cookie),
          10000,
        );
        if (!json || json.code !== 0) break;
        const data = json.data || {};
        total = Number(data.totalsong || total);
        const list = Array.isArray(data.songlist) ? data.songlist : [];
        for (const wrap of list) {
          const parsed = extractQqTrack(wrap && wrap.data);
          if (!parsed) continue;
          const k = `${normalizeText(parsed.title)}::${normalizeText(parsed.artist)}`;
          if (seen.has(k)) continue;
          seen.add(k);
          tracks.push(parsed);
          if (tracks.length >= MAX_IMPORT_TRACKS) break;
        }
        fetchTotal = Math.min(MAX_IMPORT_TRACKS, Math.max(total, tracks.length));
        fetchDone = tracks.length;
        ctx.ui.refreshPanel();
        if (!list.length || list.length < 100) break;
        if (total > 0 && tracks.length >= Math.min(total, MAX_IMPORT_TRACKS)) break;
      }
      if (total > MAX_IMPORT_TRACKS) truncatedFromTotal = total;
      if (!tracks.length) throw new Error('未读取到我喜欢的歌曲（请确认 Cookie 含 qm_keyst）');
      return { name: '我喜欢的歌曲', tracks, label: 'QQ 音乐 · 我喜欢' };
    }

    async function fetchQqPlaylist(id, mySeq) {
      const acc = accounts.qq;
      const headers = qqHeaders(acc && acc.cookie);
      const rpcTracks = [];
      const seenKeys = new Set();
      let dissName = `QQ 音乐歌单 ${id}`;
      let totalSongNum = 0;
      for (let begin = 0; begin < MAX_IMPORT_TRACKS; begin += 300) {
        if (stopRequested || mySeq !== runSeq) break;
        const rpcRes = await ctx.http.postJson(
          'https://u.y.qq.com/cgi-bin/musicu.fcg',
          {
            comm: { ct: 24, cv: 0 },
            req_0: {
              module: 'srf_diss_info.DissInfoServer',
              method: 'CgiGetDiss',
              param: {
                disstid: Number(id) || 0,
                dirid: 0,
                onlysonglist: begin === 0 ? 0 : 1,
                song_begin: begin,
                song_num: 300,
              },
            },
          },
          headers,
          10000,
        );
        const rpcData = rpcRes && rpcRes.json && rpcRes.json.req_0 && rpcRes.json.req_0.data;
        if (!rpcData) break;
        if (begin === 0) {
          dissName = String((rpcData.dirinfo && rpcData.dirinfo.title) || rpcData.dissname || dissName).trim();
          totalSongNum = Number((rpcData.dirinfo && rpcData.dirinfo.songnum) || rpcData.total_song_num || rpcData.songnum || 0);
          if (totalSongNum > MAX_IMPORT_TRACKS) truncatedFromTotal = totalSongNum;
        }
        const rpcSongs = (rpcData && (rpcData.songlist || rpcData.list)) || [];
        if (!Array.isArray(rpcSongs) || !rpcSongs.length) break;
        let addedOnPage = 0;
        for (const raw of rpcSongs) {
          const parsed = extractQqTrack(raw);
          if (!parsed) continue;
          const k = `${normalizeText(parsed.title)}::${normalizeText(parsed.artist)}::${parsed.durationSec}`;
          if (seenKeys.has(k)) continue;
          seenKeys.add(k);
          rpcTracks.push(parsed);
          addedOnPage += 1;
          if (rpcTracks.length >= MAX_IMPORT_TRACKS) break;
        }
        fetchTotal = Math.min(MAX_IMPORT_TRACKS, Math.max(totalSongNum || 0, rpcTracks.length));
        fetchDone = rpcTracks.length;
        sourceLabel = `QQ 音乐 · #${id}`;
        ctx.ui.refreshPanel();
        if (addedOnPage === 0 || rpcSongs.length < 300) break;
        if (totalSongNum > 0 && rpcTracks.length >= Math.min(totalSongNum, MAX_IMPORT_TRACKS)) break;
      }
      if (rpcTracks.length > 0) return { name: dissName, tracks: rpcTracks, label: `QQ 音乐 · #${id}` };

      const json1 = await ctx.http.getJson(
        `https://c.y.qq.com/qzone/fcg-bin/fcg_ucc_getcdinfo_byids_cp.fcg?type=1&json=1&utf8=1&onlysong=0&new_format=1&disstid=${encodeURIComponent(id)}&format=json&inCharset=utf8&outCharset=utf-8`,
        headers,
        10000,
      );
      const cd1 = json1 && Array.isArray(json1.cdlist) ? json1.cdlist[0] : null;
      if (cd1 && Array.isArray(cd1.songlist) && cd1.songlist.length > 0) {
        const tracks = cd1.songlist.map(extractQqTrack).filter(Boolean).slice(0, MAX_IMPORT_TRACKS);
        return { name: String(cd1.dissname || dissName).trim(), tracks, label: `QQ 音乐 · #${id}` };
      }
      throw new Error('未能读取该 QQ 音乐歌单（私密歌单请先登录含 qm_keyst 的 Cookie）');
    }

    // ---------------- 汽水音乐 ----------------
    function lunaHeaders(cookie) {
      return {
        'User-Agent': LUNA_UA,
        Accept: 'application/json, text/plain, */*',
        Cookie: cookie,
      };
    }

    function normalizeLunaCookie(raw) {
      return buildPlatformCredential('qishui', raw).cookie;
    }

    function qishuiJsonOk(json) {
      if (!json || typeof json !== 'object') return false;
      if (json.status_code !== undefined && json.status_code !== null && Number(json.status_code) !== 0) return false;
      if (json.status_code === undefined && json.code !== undefined && Number(json.code) !== 0 && Number(json.code) !== 200) return false;
      return true;
    }

    function qishuiErrText(json, fallback) {
      const si = json && json.status_info;
      const msg =
        (si && (si.status_msg || si.message)) ||
        (json && (json.message || json.msg || json.description)) || '';
      const code = json && (json.status_code != null ? json.status_code : json.code);
      if (msg) return msg + (code !== undefined && code !== null && code !== '' ? `（${code}）` : '');
      return (code !== undefined && code !== null && code !== '' ? `${fallback}（${code}）` : fallback);
    }

    async function qishuiLogin(rawCookie) {
      const cookie = normalizeLunaCookie(rawCookie);
      if (!cookie) throw new Error('请先粘贴汽水 sessionid / 整串 Cookie');
      const urls = [
        `https://api.qishui.com/luna/pc/me?${lunaQuery()}`,
        `https://api.qishui.com/luna/me?${lunaQuery()}`,
      ];
      let me = null;
      let lastErr = '';
      for (const url of urls) {
        try {
          const json = await ctx.http.getJson(url, lunaHeaders(cookie), 10000);
          if (qishuiJsonOk(json)) {
            const info = (json && (json.my_info || json.user_info || json.user || json.data)) || {};
            me = info && typeof info === 'object' ? info : {};
            break;
          }
          lastErr = qishuiErrText(json, 'sessionid 无效或已过期');
        } catch (err) {
          lastErr = (err && err.message) || '网络请求失败';
        }
      }
      if (!me) {
        // 容错：官方扫码 / 客户端登录后的完整会话（sessionid + sid_guard/sid_tt/sessionid_ss）即使资料接口波动，
        // 也先保存账号；歌单接口若真的失效会给出明确错误，不再把登录成功误报成失败。
        const hasSession = /(?:^|;\s*)sessionid=/.test(cookie);
        const hasGuard = /(?:^|;\s*)(sid_guard|sid_tt|sessionid_ss)=/.test(cookie);
        if (!hasSession || !hasGuard) throw new Error('登录失败：' + (lastErr || 'sessionid 无效或已过期'));
        me = {};
      }
      accounts.qishui = {
        cookie,
        uid: String(me.id || me.uid || me.user_id || ''),
        nickname: String(me.nickname || me.name || me.public_name || '汽水用户'),
      };
      await saveAccounts();
      return accounts.qishui;
    }

    async function qishuiAccountPlaylists() {
      const acc = accounts.qishui;
      if (!acc) throw new Error('请先登录汽水音乐账号');
      // 免签名优先：/luna/me/playlist 仅需 Cookie；PC 端两个接口作为兜底（带完整会话 Cookie 通常也可用）
      const sources = [
        (cursor) => `https://api.qishui.com/luna/me/playlist?${lunaQuery({ cursor, count: 100 })}`,
        (cursor) => `https://api.qishui.com/luna/pc/me/playlist?${lunaQuery({ cursor, count: 50 })}`,
        (cursor) => `https://api.qishui.com/luna/pc/user/playlist?${lunaQuery({ user_id: acc.uid || '0', count: 100, cursor })}`,
      ];
      const out = [];
      const seen = new Set();
      let lastErr = '';
      for (const buildUrl of sources) {
        const collected = [];
        const localSeen = new Set();
        let cursor = '';
        let okAny = false;
        for (let guard = 0; guard < 20 && collected.length < MAX_ACCOUNT_PLAYLISTS; guard += 1) {
          let json;
          try {
            json = await ctx.http.getJson(buildUrl(cursor), lunaHeaders(acc.cookie), 10000);
          } catch (err) {
            lastErr = (err && err.message) || '网络请求失败';
            break;
          }
          if (!qishuiJsonOk(json)) {
            lastErr = qishuiErrText(json, '拉取汽水歌单失败');
            break;
          }
          okAny = true;
          const root = json && json.data && typeof json.data === 'object' && !Array.isArray(json.data) ? json.data : json;
          const list =
            (Array.isArray(json.playlists) && json.playlists) ||
            (Array.isArray(json.playlist_list) && json.playlist_list) ||
            (Array.isArray(root.playlists) && root.playlists) ||
            (Array.isArray(root.playlist_list) && root.playlist_list) ||
            (Array.isArray(json.data) && json.data) ||
            (Array.isArray(root) ? root : []) ||
            [];
          for (const p of list) {
            const id = String((p && (p.id || p.playlist_id)) || '');
            if (!id || localSeen.has(id)) continue;
            localSeen.add(id);
            const resourceCnt = (p && p.resource_cnt) || {};
            const cover = p && (p.cover_url || (p.cover && (p.cover.url || p.cover.uri)) || p.coverUrl);
            collected.push({
              id,
              name: String((p && (p.title || p.public_title || p.name)) || '未命名歌单'),
              trackCount: Number((p && (p.count_tracks || p.track_count || resourceCnt.track_cnt)) || 0),
              coverUrl: typeof cover === 'string' ? cover : '',
              owned: true,
            });
            if (collected.length >= MAX_ACCOUNT_PLAYLISTS) break;
          }
          const nextRaw = json.next_cursor != null ? json.next_cursor : root.next_cursor != null ? root.next_cursor : (json.cursor != null ? json.cursor : root.cursor);
          const next = nextRaw != null ? String(nextRaw) : '';
          const hasMore = Boolean(json.has_more != null ? json.has_more : (root.has_more != null ? root.has_more : (next && next !== '0' && next !== cursor)));
          if (!hasMore || !next || next === cursor || !list.length) break;
          cursor = next;
        }
        if (okAny && collected.length) {
          for (const p of collected) {
            if (seen.has(p.id)) continue;
            seen.add(p.id);
            out.push(p);
          }
          break;
        }
      }
      if (!out.length && lastErr) throw new Error('拉取汽水歌单失败：' + lastErr);
      return out;
    }

    async function fetchQishuiPlaylist(id, mySeq) {
      const acc = accounts.qishui;
      if (!acc) throw new Error('请先登录汽水音乐账号');
      // 免签名 web 端点优先（libresoda fetch_playlist_detail_web 实测可用：device_platform=web&channel=pc_web），
      // PC 签名端点作为兜底。
      const webHeaders = {
        'User-Agent': DESKTOP_UA,
        Accept: 'application/json, text/plain, */*',
        Referer: 'https://www.qishui.com/',
        Cookie: acc.cookie,
      };
      const sources = [
        {
          url: (cursor) => `https://api.qishui.com/luna/pc/playlist/detail?playlist_id=${encodeURIComponent(id)}&cursor=${encodeURIComponent(cursor)}&cnt=20&aid=386088&device_platform=web&channel=pc_web`,
          headers: webHeaders,
        },
        {
          url: (cursor) => `https://api.qishui.com/luna/pc/playlist/detail?${lunaQuery({ playlist_id: id, cursor, count: 100 })}`,
          headers: lunaHeaders(acc.cookie),
        },
      ];
      let lastErr = '';
      for (const src of sources) {
        const tracks = [];
        let name = `汽水歌单 ${id}`;
        let total = 0;
        let cursor = '0';
        let okAny = false;
        for (let guard = 0; guard < 80; guard += 1) {
          if (stopRequested || mySeq !== runSeq) break;
          let json;
          try {
            json = await ctx.http.getJson(src.url(cursor), src.headers, 10000);
          } catch (err) {
            lastErr = (err && err.message) || '网络请求失败';
            break;
          }
          if (!qishuiJsonOk(json)) {
            lastErr = qishuiErrText(json, '拉取汽水歌单详情失败');
            break;
          }
          okAny = true;
          const root = json && json.data && typeof json.data === 'object' && !Array.isArray(json.data) ? json.data : json;
          const pl = json.playlist || root.playlist || null;
          if (pl) name = String(pl.title || pl.public_title || pl.name || name);
          if (pl && pl.count_tracks) total = Number(pl.count_tracks);
          else if (pl && pl.track_count) total = Number(pl.track_count);
          const resources =
            (Array.isArray(json.media_resources) && json.media_resources) ||
            (Array.isArray(root.media_resources) && root.media_resources) ||
            [];
          if (!resources.length) break;
          for (const item of resources) {
            if (item && item.type && item.type !== 'track') continue;
            const parsed = extractLunaTrack(item);
            if (parsed) tracks.push(parsed);
            if (tracks.length >= MAX_IMPORT_TRACKS) break;
          }
          fetchTotal = Math.min(MAX_IMPORT_TRACKS, Math.max(total, tracks.length));
          fetchDone = tracks.length;
          sourceLabel = `汽水音乐 · ${name}`;
          ctx.ui.refreshPanel();
          if (tracks.length >= MAX_IMPORT_TRACKS) break;
          if (total && tracks.length >= total) break;
          const nextRaw = json.next_cursor != null ? json.next_cursor : (root.next_cursor != null ? root.next_cursor : (json.cursor != null ? json.cursor : root.cursor));
          const next = nextRaw != null ? String(nextRaw) : '';
          if (!next || next === '' || next === cursor) break;
          cursor = next;
        }
        if (tracks.length) {
          if (total > MAX_IMPORT_TRACKS) truncatedFromTotal = total;
          return { name, tracks, label: `汽水音乐 · ${name}` };
        }
        if (okAny) lastErr = lastErr || '';
      }
      throw new Error(lastErr ? '拉取汽水歌单详情失败：' + lastErr : '该汽水歌单暂无可读取曲目');
    }

    // ---------------- 酷狗（宿主账号 + 公开链接） ----------------
    async function loadHostPlaylists() {
      if (hostLoading) return;
      hostLoading = true;
      ctx.ui.refreshPanel();
      try {
        const list = await ctx.kugou.listUserPlaylists();
        hostPlaylists = Array.isArray(list) ? list : [];
        accountError = '';
      } catch (err) {
        hostPlaylists = [];
        accountError = (err && err.message) || '读取酷狗账号歌单失败，请确认弥音已登录酷狗账号';
      } finally {
        hostLoading = false;
        ctx.ui.refreshPanel();
      }
    }

    function kugouSongFromRaw(item) {
      const hash = String(item.hash || item.FileHash || '').trim();
      if (!/^[a-f0-9]{32}$/i.test(hash)) return null;
      let title = String(item.name || item.songname || '').trim();
      let artist = '';
      if (Array.isArray(item.singerinfo) && item.singerinfo.length) {
        artist = item.singerinfo.map((s) => String((s && s.name) || '').trim()).filter(Boolean).join(' / ');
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

    async function fetchKugouCollection(gcid, mySeq) {
      const page = await ctx.http.getText(
        `https://www.kugou.com/songlist/${encodeURIComponent(gcid)}/`,
        { 'User-Agent': MOBILE_UA, Referer: 'https://m.kugou.com/' },
        12000,
      );
      const html = String((page && page.body) || '');
      const m = /window\.\$output\s*=\s*(\{[\s\S]*?\})\s*;\s*<\/script>/.exec(html);
      if (!m) throw new Error('未能解析酷狗歌单页面（歌单可能为私密，请在酷狗中设为公开后重试）');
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
        if (stopRequested || mySeq !== runSeq) break;
        const song = kugouSongFromRaw(item);
        if (song) songs.push(song);
        if (songs.length >= MAX_IMPORT_TRACKS) break;
      }
      if (!songs.length) throw new Error('该酷狗歌单暂无可读取曲目');
      const name = String(listInfo.name || '酷狗歌单').trim();
      if (Number(listInfo.count || 0) > MAX_IMPORT_TRACKS) truncatedFromTotal = Number(listInfo.count);
      return { name, songs, label: `酷狗音乐 · ${name}` };
    }

    async function fetchKugouSpecial(specialid, mySeq) {
      const songs = [];
      let total = 0;
      let name = `酷狗歌单 ${specialid}`;
      for (let page = 1; page <= 10; page += 1) {
        if (stopRequested || mySeq !== runSeq) break;
        const json = await ctx.http.getJson(
          `http://mobilecdn.kugou.com/api/v3/special/song?specialid=${encodeURIComponent(specialid)}&page=${page}&pagesize=300&version=9108&area_code=1`,
          { 'User-Agent': IPHONE_UA },
          10000,
        );
        const data = (json && json.data) || {};
        total = Number(data.total || total);
        const list = Array.isArray(data.info) ? data.info : [];
        if (!list.length) break;
        for (const item of list) {
          const song = kugouSongFromRaw(item);
          if (song) songs.push(song);
          if (songs.length >= MAX_IMPORT_TRACKS) break;
        }
        fetchTotal = Math.min(MAX_IMPORT_TRACKS, Math.max(total, songs.length));
        fetchDone = songs.length;
        ctx.ui.refreshPanel();
        if (songs.length >= MAX_IMPORT_TRACKS || list.length < 300) break;
      }
      if (total > MAX_IMPORT_TRACKS) truncatedFromTotal = total;
      if (!songs.length) throw new Error('未能读取该酷狗精选歌单');
      return { name, songs, label: `酷狗音乐 · #${specialid}` };
    }

    // ---------------- 链接解析 ----------------
    function parseLinkInput(raw, plat) {
      const text = String(raw || '').trim();
      if (!text) return null;
      if (plat === 'netease') {
        if (/^\d{5,15}$/.test(text)) return { kind: 'netease', id: text };
        const m = /playlist(?:\/|\?[^#]*\bid=)(\d{5,15})/i.exec(text) || /[?&]id=(\d{5,15})/i.exec(text);
        if (m) return { kind: 'netease', id: m[1] };
        if (/163cn\.tv|163cn\.link|music\.163\.com/i.test(text)) return { kind: 'netease-short', url: text };
        return null;
      }
      if (plat === 'qq') {
        if (/^\d{5,15}$/.test(text)) return { kind: 'qq', id: text };
        const m = /\/(?:playlist|playsquare|details)\/(\d{5,15})/i.exec(text) || /[?&](?:id|disstid|tid)=(\d{5,15})/i.exec(text);
        if (m) return { kind: 'qq', id: m[1] };
        if (/y\.qq\.com/i.test(text)) return { kind: 'qq-short', url: text };
        return null;
      }
      if (plat === 'kugou') {
        const gcid = /(gcid_[a-zA-Z0-9]+)/.exec(text);
        if (gcid) return { kind: 'kugou-gcid', id: gcid[1] };
        const sp = /special\/single\/(\d{4,12})/i.exec(text) || /^\d{4,12}$/.exec(text);
        if (sp) return { kind: 'kugou-special', id: sp[1] };
        return null;
      }
      return null;
    }

    async function resolveShortlinkId(url, plat) {
      const res = await ctx.http.request({
        method: 'GET',
        url,
        headers: { 'User-Agent': MOBILE_UA, Accept: 'text/html,application/xhtml+xml,*/*' },
        connectTimeoutMs: 5000,
        readTimeoutMs: 8000,
        followRedirects: true,
      });
      const finalUrl = String((res && res.url) || '');
      const locHeader = String((res && res.headers && (res.headers.location || res.headers.Location)) || '');
      const body = String((res && res.body) || '');
      const combined = `${finalUrl}\n${locHeader}\n${body.slice(0, 6000)}`;
      if (plat === 'netease') {
        const m = /playlist(?:\/|\?[^"'\s<>#]*\bid=)(\d{5,15})/i.exec(combined) || /[?&]id=(\d{5,15})/i.exec(finalUrl || locHeader);
        return m ? m[1] : '';
      }
      const m =
        /\/(?:playlist|playsquare|details)\/(\d{5,15})/i.exec(combined) ||
        /[?&](?:id|disstid|tid)=(\d{5,15})/i.exec(combined) ||
        /"disstid"\s*:\s*"?(\d{5,15})"?/i.exec(combined);
      return m ? m[1] : '';
    }

    // ---------------- 匹配引擎 ----------------
    function computePreviewStats() {
      let matchedCount = 0;
      let selectedCount = 0;
      let reviewCount = 0;
      let unmatchedCount = 0;
      for (const it of previewItems) {
        if (it.match && it.match.hash) {
          matchedCount += 1;
          if (it.included) selectedCount += 1;
          if (it.score < 62) reviewCount += 1;
        } else {
          unmatchedCount += 1;
        }
      }
      return { matchedCount, selectedCount, reviewCount, unmatchedCount };
    }

    function getFilteredPreviewItems() {
      const kw = normalizeText(previewKeyword);
      return previewItems.filter((it) => {
        const hasMatch = Boolean(it.match && it.match.hash);
        if (previewFilter === 'selected' && (!hasMatch || !it.included)) return false;
        if (previewFilter === 'review' && (!hasMatch || it.score >= 62)) return false;
        if (previewFilter === 'unmatched' && hasMatch) return false;
        if (kw) {
          const hay = normalizeText(
            `${it.source.title} ${it.source.artist} ${(it.match && it.match.title) || ''} ${(it.match && it.match.artist) || ''}`,
          );
          if (!hay.includes(kw)) return false;
        }
        return true;
      });
    }

    function collectSelectedSongs() {
      const out = [];
      const seenHash = new Set();
      for (const it of previewItems) {
        if (!it.included || !it.match || !it.match.hash) continue;
        const h = String(it.match.hash).toLowerCase();
        if (prefs.dedupeTracks && seenHash.has(h)) continue;
        seenHash.add(h);
        out.push(it.match);
      }
      return out;
    }

    async function loadUserPlaylistsSilent() {
      if (loadingPlaylists) return;
      loadingPlaylists = true;
      try {
        const list = await ctx.kugou.listUserPlaylists();
        userPlaylists = Array.isArray(list) ? list.filter((p) => p.isOwner && !p.isFavorite) : [];
      } catch {
        userPlaylists = [];
      } finally {
        loadingPlaylists = false;
      }
    }

    async function enterDirectPreview(songs, name, label) {
      directHashMode = true;
      playlistName = name;
      sourceLabel = label;
      sourceTracks = songs.map((s) => ({ title: s.title, artist: s.artist, durationSec: Number(s.duration || 0) }));
      const seen = new Set();
      previewItems = songs.map((s, i) => {
        const h = String(s.hash).toLowerCase();
        const isDup = prefs.dedupeTracks && seen.has(h);
        seen.add(h);
        return { index: i, source: sourceTracks[i], match: s, score: 100, included: !isDup };
      });
      matchedChecked = songs.length;
      previewFilter = 'all';
      previewKeyword = '';
      previewLimit = PREVIEW_PAGE_SIZE;
      swapTargetIdx = -1;
      targetPlaylistMode = 'new';
      selectedPlaylistId = '';
      phase = 'ready';
      await saveCheckpointSnapshot(matchedChecked, previewItems);
      await loadUserPlaylistsSilent();
      ctx.ui.haptic('success');
      ctx.ui.refreshPanel();
    }

    async function runMatchLoop(mySeq, startCursor, prefilledResults) {
      phase = 'matching';
      const total = sourceTracks.length;
      previewItems = sourceTracks.map((src, i) => {
        const prev = prefilledResults && prefilledResults[i];
        return {
          index: i,
          source: src,
          match: (prev && prev.match) || null,
          score: Number((prev && prev.score) || 0),
          included: prev ? Boolean(prev.included) : false,
        };
      });
      matchedChecked = startCursor;
      previewFilter = 'all';
      previewKeyword = '';
      previewLimit = PREVIEW_PAGE_SIZE;
      swapTargetIdx = -1;
      ctx.ui.refreshPanel();

      const seenHashes = new Set();
      for (let i = 0; i < startCursor; i += 1) {
        const h = previewItems[i] && previewItems[i].match && previewItems[i].match.hash;
        if (h) seenHashes.add(String(h).toLowerCase());
      }

      let cursor = startCursor;
      let consecutiveErrors = 0;
      let lastCheckpointAt = startCursor;
      let lastUiFlushAt = Date.now();
      let savingCheckpoint = false;

      const matchWithBackoff = async (track) => {
        const primaryQuery = track.artist ? `${track.title} ${track.artist}` : track.title;
        for (let attempt = 0; attempt < 2; attempt += 1) {
          try {
            const first = await ctx.kugou.searchSongs(primaryQuery, 1, 8);
            consecutiveErrors = 0;
            let picked = pickBestCandidate(track, (first && first.songs) || []);
            if (!picked && track.artist) {
              const retry = await ctx.kugou.searchSongs(track.title, 1, 8);
              picked = pickBestCandidate(track, (retry && retry.songs) || []);
            }
            return picked;
          } catch {
            consecutiveErrors += 1;
            const waitMs = consecutiveErrors >= 3 ? 2000 : prefs.gentleMode ? 1200 : 800;
            if (attempt === 0 && !stopRequested && mySeq === runSeq) {
              await sleep(waitMs);
            }
          }
        }
        return null;
      };

      const worker = async () => {
        while (!stopRequested && mySeq === runSeq) {
          const idx = cursor++;
          if (idx >= total) break;
          if (prefs.gentleMode) await sleep(120);
          const picked = await matchWithBackoff(sourceTracks[idx]);
          if (mySeq !== runSeq) return;
          if (picked && picked.song && picked.song.hash) {
            const h = String(picked.song.hash).toLowerCase();
            const isDup = prefs.dedupeTracks && seenHashes.has(h);
            seenHashes.add(h);
            previewItems[idx] = {
              index: idx,
              source: sourceTracks[idx],
              match: picked.song,
              score: picked.score,
              included: !isDup,
            };
          }
          matchedChecked += 1;
          if (!savingCheckpoint && (matchedChecked - lastCheckpointAt >= CHECKPOINT_INTERVAL || matchedChecked === total)) {
            savingCheckpoint = true;
            lastCheckpointAt = matchedChecked;
            try {
              await saveCheckpointSnapshot(matchedChecked, previewItems);
            } finally {
              savingCheckpoint = false;
            }
          }
          const now = Date.now();
          if (now - lastUiFlushAt >= 280 || matchedChecked === total) {
            lastUiFlushAt = now;
            ctx.ui.refreshPanel();
          }
        }
      };

      const concurrency = prefs.gentleMode ? 2 : 4;
      const workerCount = Math.min(concurrency, Math.max(1, total - startCursor));
      await Promise.all(Array.from({ length: workerCount }, () => worker()));
      if (mySeq !== runSeq) return;
      await saveCheckpointSnapshot(matchedChecked, previewItems);
      phase = 'ready';
      await loadUserPlaylistsSilent();
      ctx.ui.haptic('success');
      ctx.ui.refreshPanel();
    }

    async function beginImportFromTracks(fetched, mySeq) {
      if (mySeq !== runSeq) return;
      directHashMode = false;
      sourceTracks = fetched.tracks;
      playlistName = fetched.name || '导入歌单';
      sourceLabel = fetched.label || '外部歌单';
      targetPlaylistMode = 'new';
      selectedPlaylistId = '';
      await runMatchLoop(mySeq, 0, null);
    }

    async function runFetchAndImport(fetchFn, mySeq) {
      phase = 'parsing';
      fetchDone = 0;
      fetchTotal = 0;
      sourceTracks = [];
      previewItems = [];
      matchedChecked = 0;
      errorMessage = '';
      truncatedFromTotal = 0;
      stopRequested = false;
      ctx.ui.refreshPanel();
      try {
        const fetched = await fetchFn();
        await beginImportFromTracks(fetched, mySeq);
      } catch (err) {
        if (mySeq !== runSeq) return;
        phase = 'source';
        errorMessage = (err && err.message) || '歌单读取失败';
        ctx.ui.toast(errorMessage, 3200);
        ctx.ui.refreshPanel();
      }
    }

    // ---------------- 云端写入 ----------------
    async function writeTracksInBatches(initialListId, baseName, tracksToAdd, allowAutoSplit) {
      let activeListId = initialListId;
      let volumeIndex = 1;
      const volumeNames = [baseName];
      let totalAdded = 0;
      let failedBatches = 0;
      writeDone = 0;
      writeTotal = tracksToAdd.length;
      writeTargetLabel = baseName;
      ctx.ui.refreshPanel();
      for (let offset = 0; offset < tracksToAdd.length; offset += WRITE_BATCH_SIZE) {
        const batch = tracksToAdd.slice(offset, offset + WRITE_BATCH_SIZE);
        let batchOk = false;
        for (let attempt = 0; attempt < 3; attempt += 1) {
          try {
            const added = await ctx.kugou.addTracksToPlaylist(activeListId, batch);
            totalAdded += Number(added || batch.length);
            batchOk = true;
            break;
          } catch (err) {
            if (allowAutoSplit && isPlaylistCapacityError(err) && volumeIndex < 8) {
              volumeIndex += 1;
              const nextVolName = buildSplitPlaylistName(baseName, volumeIndex);
              const nextCreated = await ctx.kugou.createPlaylist(nextVolName, prefs.createPrivate);
              const nextId = nextCreated && (nextCreated.listId || nextCreated.id);
              if (!nextId) throw err;
              activeListId = nextId;
              writeTargetLabel = nextVolName;
              volumeNames.push(nextVolName);
              attempt = -1;
              continue;
            }
            if (attempt < 2) await sleep(attempt === 0 ? 600 : 1400);
          }
        }
        if (!batchOk) failedBatches += 1;
        writeDone = Math.min(tracksToAdd.length, offset + batch.length);
        ctx.ui.refreshPanel();
      }
      return { totalAdded, failedBatches, volumeNames, finalListId: activeListId };
    }

    async function executeImportConfirm() {
      const selectedSongs = collectSelectedSongs();
      if (!selectedSongs.length) {
        ctx.ui.toast('请先勾选至少 1 首已匹配曲目');
        return;
      }
      phase = 'importing';
      createdPlaylistId = '';
      lastImportedSongs = selectedSongs;
      ctx.ui.refreshPanel();
      try {
        let targetId = '';
        let targetName = '';
        const allowSplit = targetPlaylistMode === 'new';
        if (targetPlaylistMode === 'existing' && selectedPlaylistId) {
          const found = userPlaylists.find((p) => (p.listId || p.id) === selectedPlaylistId);
          targetId = selectedPlaylistId;
          targetName = (found && found.name) || '现有歌单';
        } else {
          targetName = String(playlistName || '').trim() || `导入歌单 ${new Date().toISOString().slice(0, 10)}`;
          const created = await ctx.kugou.createPlaylist(targetName, prefs.createPrivate);
          targetId = (created && (created.listId || created.id)) || '';
          if (!targetId) throw new Error('创建云端歌单失败，请确认弥音已登录酷狗账号');
        }
        const res = await writeTracksInBatches(targetId, targetName, selectedSongs, allowSplit);
        await ctx.kugou.refreshPlaylists().catch(() => {});
        createdPlaylistId = targetId;
        phase = 'done';
        const volText =
          res.volumeNames.length > 1
            ? `（超容量已分卷：${res.volumeNames.map((n) => `「${n}」`).join('、')}）`
            : `至「${targetName}」`;
        lastImportedSummary = `成功导入 ${res.totalAdded} 首${volText}${res.failedBatches ? ` · ${res.failedBatches} 批跳过` : ''}`;
        await clearCheckpointSnapshot();
        history = [
          {
            name: targetName,
            source: sourceLabel,
            matched: res.totalAdded,
            total: sourceTracks.length,
            at: new Date().toISOString().slice(0, 16).replace('T', ' '),
          },
          ...history,
        ].slice(0, 8);
        await ctx.storage.set(STORAGE_HISTORY_KEY, history);
        ctx.ui.haptic('success');
        ctx.ui.toast(`导入成功：${res.totalAdded} 首已迁入弥音`);
      } catch (err) {
        phase = 'ready';
        ctx.ui.toast((err && err.message) || '写入云端歌单失败，请检查账号登录状态', 3200);
      } finally {
        ctx.ui.refreshPanel();
      }
    }

    async function searchSwapCandidates(query) {
      const q = String(query || '').trim();
      swapQuery = q;
      if (!q) {
        swapCandidates = [];
        ctx.ui.refreshPanel();
        return;
      }
      swapSearching = true;
      ctx.ui.refreshPanel();
      try {
        const res = await ctx.kugou.searchSongs(q, 1, 6);
        swapCandidates = Array.isArray(res && res.songs) ? res.songs.slice(0, 6) : [];
      } catch {
        swapCandidates = [];
        ctx.ui.toast('搜索替换候选失败');
      } finally {
        swapSearching = false;
        ctx.ui.refreshPanel();
      }
    }

    // ---------------- 账号操作 ----------------
    async function doLogin(value) {
      accountError = '';
      const rawCredential = String(value || '').trim();
      if (!rawCredential) {
        accountError = '请先粘贴凭证（整串 Cookie 也可以）';
        ctx.ui.toast(accountError);
        ctx.ui.refreshPanel();
        return;
      }
      // 粘贴的凭证与当前平台不一致时，自动识别并切过去，省掉手机端来回切换
      const detected = detectCredentialPlatform(rawCredential);
      if (detected && detected !== platform && PLATFORM_META[detected] && PLATFORM_META[detected].mode === 'account') {
        platform = detected;
        accountPlaylists = [];
        accountError = '';
        linkInput = '';
        ctx.ui.toast(`已识别为${PLATFORM_META[detected].full}凭证，自动切换平台登录`);
      }
      accountLoading = true;
      ctx.ui.refreshPanel();
      try {
        let acc = null;
        if (platform === 'netease') acc = await neteaseLogin(value);
        else if (platform === 'qq') acc = await qqLogin(value);
        else if (platform === 'qishui') acc = await qishuiLogin(value);
        else throw new Error('当前平台不支持 Cookie 登录');
        cookieInput = '';
        ctx.ui.haptic('success');
        ctx.ui.toast(`已登录：${acc.nickname || PLATFORM_META[platform].full}（凭证已存放在本机沙箱）`);
        await refreshAccountPlaylists();
      } catch (err) {
        accountError = (err && err.message) || '登录失败';
        ctx.ui.toast(accountError, 3200);
      } finally {
        accountLoading = false;
        ctx.ui.refreshPanel();
      }
    }

    async function refreshAccountPlaylists() {
      accountError = '';
      accountLoading = true;
      accountPlaylists = [];
      ctx.ui.refreshPanel();
      try {
        if (platform === 'netease') accountPlaylists = await neteaseAccountPlaylists();
        else if (platform === 'qq') accountPlaylists = await qqAccountPlaylists();
        else if (platform === 'qishui') accountPlaylists = await qishuiAccountPlaylists();
        if (!accountPlaylists.length) accountError = '该账号下暂无歌单';
      } catch (err) {
        accountError = (err && err.message) || '拉取账号歌单失败';
      } finally {
        accountLoading = false;
        ctx.ui.refreshPanel();
      }
    }

    async function importAccountPlaylist(idx) {
      const p = accountPlaylists[idx];
      if (!p) return;
      const mySeq = ++runSeq;
      if (platform === 'netease') {
        await runFetchAndImport(() => fetchNetEasePlaylist(p.id, mySeq), mySeq);
      } else if (platform === 'qq') {
        if (p.id === 'fav') await runFetchAndImport(() => fetchQqFavorites(mySeq), mySeq);
        else await runFetchAndImport(() => fetchQqPlaylist(p.id, mySeq), mySeq);
      } else if (platform === 'qishui') {
        await runFetchAndImport(() => fetchQishuiPlaylist(p.id, mySeq), mySeq);
      }
    }

    async function importKugouHostPlaylist(idx) {
      const p = hostPlaylists[idx];
      if (!p) return;
      const gcid = String(p.globalCollectionId || '');
      if (!gcid) {
        ctx.ui.toast('该歌单缺少公开集合 ID，无法读取曲目（可尝试在酷狗中设为公开）', 3200);
        return;
      }
      const mySeq = ++runSeq;
      phase = 'parsing';
      fetchDone = 0;
      fetchTotal = Number(p.trackCount || 0);
      errorMessage = '';
      stopRequested = false;
      sourceLabel = `酷狗音乐 · ${p.name}`;
      ctx.ui.refreshPanel();
      try {
        const fetched = await fetchKugouCollection(gcid, mySeq);
        if (mySeq !== runSeq) return;
        await enterDirectPreview(fetched.songs, p.name || fetched.name, fetched.label);
      } catch (err) {
        if (mySeq !== runSeq) return;
        phase = 'source';
        errorMessage = (err && err.message) || '读取酷狗歌单失败';
        ctx.ui.toast(errorMessage, 3200);
        ctx.ui.refreshPanel();
      }
    }

    async function runLinkImport(value, parsedIn) {
      const raw = String(value || '').trim();
      linkInput = raw;
      if (!raw) {
        ctx.ui.toast('请先粘贴歌单链接或 ID');
        return;
      }
      const parsed = parsedIn || parseLinkInput(raw, platform);
      if (!parsed) {
        accountError = '未识别到有效歌单链接 / ID，请检查输入';
        ctx.ui.toast(accountError, 3000);
        ctx.ui.refreshPanel();
        return;
      }
      const mySeq = ++runSeq;
      if (parsed.kind === 'kugou-gcid' || parsed.kind === 'kugou-special') {
        phase = 'parsing';
        fetchDone = 0;
        fetchTotal = 0;
        errorMessage = '';
        stopRequested = false;
        ctx.ui.refreshPanel();
        try {
          const fetched =
            parsed.kind === 'kugou-gcid'
              ? await fetchKugouCollection(parsed.id, mySeq)
              : await fetchKugouSpecial(parsed.id, mySeq);
          if (mySeq !== runSeq) return;
          await enterDirectPreview(fetched.songs, fetched.name, fetched.label);
        } catch (err) {
          if (mySeq !== runSeq) return;
          phase = 'source';
          errorMessage = (err && err.message) || '读取酷狗歌单失败';
          ctx.ui.toast(errorMessage, 3200);
          ctx.ui.refreshPanel();
        }
        return;
      }
      await runFetchAndImport(async () => {
        if (parsed.kind === 'netease') return fetchNetEasePlaylist(parsed.id, mySeq);
        if (parsed.kind === 'netease-short') {
          const rid = await resolveShortlinkId(parsed.url, 'netease');
          if (!rid) throw new Error('网易云短链解析失败，请直接复制网页链接');
          return fetchNetEasePlaylist(rid, mySeq);
        }
        if (parsed.kind === 'qq') return fetchQqPlaylist(parsed.id, mySeq);
        if (parsed.kind === 'qq-short') {
          const rid = await resolveShortlinkId(parsed.url, 'qq');
          if (!rid) throw new Error('QQ 短链解析失败，请直接复制完整歌单链接');
          return fetchQqPlaylist(rid, mySeq);
        }
        throw new Error('不支持的链接类型');
      }, mySeq);
    }

    // 通用：一次试遍所有平台解析器，认出哪个平台就走哪个平台的取数逻辑
    function mliParseAnyLink(raw) {
      const text = String(raw || '').trim();
      if (!text) return null;
      const order = ['netease', 'qq', 'kugou'];
      for (let i = 0; i < order.length; i += 1) {
        const hit = parseLinkInput(text, order[i]);
        if (hit) return hit;
      }
      return null;
    }

    async function runUniversalImport(value) {
      const raw = String(value || '').trim();
      textInput = raw;
      if (!raw) {
        ctx.ui.toast('粘贴歌单链接 / 歌单 ID / 歌名清单都可以');
        return;
      }
      const hit = mliParseAnyLink(raw);
      if (hit) {
        const names = {
          netease: '网易云音乐', qq: 'QQ 音乐', 'netease-short': '网易云音乐', 'qq-short': 'QQ 音乐',
          kugou: '酷狗音乐', 'kugou-gcid': '酷狗音乐', 'kugou-special': '酷狗音乐',
        };
        ctx.ui.toast(`识别为${names[hit.kind] || '公开歌单'}，开始读取…`);
        await runLinkImport(raw, hit);
        return;
      }
      await runTextImport(raw);
    }

    async function runTextImport(value) {
      const raw = String(value || '').trim();
      textInput = raw;
      const tracks = parsePlainTextTracks(raw);
      if (!tracks.length) {
        ctx.ui.toast('未识别到有效曲目，请每行输入「歌名 - 歌手」');
        return;
      }
      const mySeq = ++runSeq;
      await runFetchAndImport(async () => {
        const today = new Date().toISOString().slice(0, 10);
        return {
          name: `通用导入 ${today}`,
          tracks,
          label: `通用导入 · 文本清单 ${tracks.length} 首`,
        };
      }, mySeq);
    }

    // ---------------- 面板 ----------------
    ctx.registerPanel({
      getBadge() {
        if (phase === 'matching') return { text: `匹配 ${matchedChecked}/${sourceTracks.length}`, tone: 'accent' };
        if (phase === 'importing') return { text: `写入 ${writeDone}/${writeTotal}`, tone: 'accent' };
        if (savedCheckpoint) return { text: '可断点续传', tone: 'warning' };
        return { text: '9 源导入', tone: 'muted' };
      },

      render() {
        const stepIdx =
          phase === 'matching' || phase === 'ready' ? 1 : phase === 'importing' || phase === 'done' ? 2 : 0;
        const sections = [
          {
            blocks: [
              {
                type: 'stepper',
                activeIndex: stepIdx,
                steps: [
                  { label: '选择来源', status: stepIdx > 0 ? 'done' : 'active' },
                  { label: '核对曲目', status: stepIdx === 1 ? 'active' : stepIdx > 1 ? 'done' : 'idle' },
                  { label: '导入歌单', status: phase === 'done' ? 'done' : stepIdx === 2 ? 'active' : 'idle' },
                ],
              },
            ],
          },
        ];

        if (phase === 'source' || phase === 'parsing') {
          const meta = PLATFORM_META[platform];
          sections.push({
            blocks: [
              {
                type: 'filter-chips',
                items: PLATFORM_ORDER.map((pid) => ({
                  id: `plat-${pid}`,
                  label: PLATFORM_META[pid].label,
                  active: platform === pid,
                  action: 'switchPlatform',
                  payload: { id: pid },
                })),
              },
              {
                type: 'hero-banner',
                title: `${meta.full}歌单迁入`,
                subtitle:
                  meta.mode === 'account'
                    ? '登录账号后自动列出全部歌单，点选即可整单迁入'
                    : meta.mode === 'host'
                      ? '直接读取弥音内已登录的酷狗账号歌单，原样无损复制'
                      : meta.mode === 'link'
                        ? '该平台暂无公开账号接口，粘贴歌单链接 / ID 即可全量迁入'
                        : '该平台暂无公开接口，复制歌单文字逐行导入',
                badge: meta.mode === 'account' ? '账号直登' : meta.mode === 'host' ? '无损直拷' : meta.mode === 'link' ? '链接导入' : '文本导入',
                tone: meta.tone,
              },
            ],
          });

          if (errorMessage) {
            sections.push({ blocks: [{ type: 'notice', tone: 'error', text: errorMessage }] });
          }
          if (accountError && !errorMessage) {
            sections.push({ blocks: [{ type: 'notice', tone: 'warning', text: accountError }] });
          }
          if (phase === 'parsing') {
            sections.push({
              blocks: [
                {
                  type: 'progress',
                  label: `正在获取「${sourceLabel || meta.full}」全部曲目`,
                  current: fetchDone,
                  total: Math.max(1, fetchTotal || 1),
                },
                {
                  type: 'button-row',
                  buttons: [{ id: 'stopParse', label: '停止读取', action: 'stopTask', variant: 'secondary', allowWhileBusy: true }],
                },
              ],
            });
          }

          if (phase === 'source') {
            // 账号登录区
            if (meta.mode === 'account') {
              const acc = accounts[platform];
              if (mliHasCredential(acc)) {
                sections.push({
                  title: '我的账号',
                  blocks: [
                    {
                      type: 'kv-grid',
                      columns: 2,
                      items: [
                        { label: '已登录', value: acc.nickname || meta.full, accent: true },
                        { label: '歌单数', value: String(accountPlaylists.length || '—') },
                      ],
                    },
                    {
                      type: 'button-row',
                      buttons: [
                        {
                          id: 'refreshAcc',
                          label: accountLoading ? '拉取中…' : '刷新账号歌单',
                          action: 'refreshAccountPlaylists',
                          variant: 'primary',
                          loading: accountLoading,
                        },
                        { id: 'logoutAcc', label: '退出登录', action: 'logoutPlatform', variant: 'secondary' },
                      ],
                    },
                    ...(accountPlaylists.length
                      ? [
                          {
                            type: 'track-list',
                            title: '点选歌单整单迁入',
                            emptyText: '暂无歌单',
                            items: accountPlaylists.slice(0, 60).map((p, i) => ({
                              id: `acc-pl-${p.id}`,
                              title: p.name,
                              artist: p.owned ? '我创建的' : '我收藏的',
                              coverUrl: p.coverUrl || '',
                              badge: `${p.trackCount || '?'} 首`,
                              badgeTone: 'accent',
                              action: 'importAccountPlaylist',
                              payload: { index: i },
                            })),
                          },
                        ]
                      : []),
                  ],
                });
              } else {
                sections.push({
                  title: '登录账号',
                  blocks: loginBlocksFor(meta),
                });
              }
            }
            // 酷狗宿主账号区
            if (meta.mode === 'host') {
              sections.push({
                title: '弥音内的酷狗账号歌单',
                blocks: [
                  {
                    type: 'notice',
                    tone: 'info',
                    text: '酷狗歌单本就同步在弥音中；此处可把任意歌单原样复制 / 合并为新歌单（哈希级无损，无需重新匹配）。',
                  },
                  {
                    type: 'button-row',
                    buttons: [
                      {
                        id: 'refreshHost',
                        label: hostLoading ? '读取中…' : '刷新酷狗歌单',
                        action: 'refreshHostPlaylists',
                        variant: 'primary',
                        loading: hostLoading,
                      },
                    ],
                  },
                  ...(hostPlaylists.length
                    ? [
                        {
                          type: 'track-list',
                          emptyText: '暂无歌单',
                          items: hostPlaylists.slice(0, 60).map((p, i) => ({
                            id: `host-pl-${p.id}`,
                            title: p.name,
                            artist: p.isFavorite ? '我喜欢' : p.isOwner ? '我创建的' : '我收藏的',
                            badge: `${p.trackCount || '?'} 首`,
                            badgeTone: 'accent',
                            action: 'importKugouHostPlaylist',
                            payload: { index: i },
                            secondaryAction: { label: '打开', action: 'openHostPlaylist', payload: { index: i } },
                          })),
                        },
                      ]
                    : []),
                ],
              });
            }

            // 链接导入区
            if (meta.linkPlaceholder) {
              sections.push({
                title: meta.mode === 'link' ? '歌单链接导入' : '链接 / ID 导入',
                blocks: [
                  ...(meta.mode === 'link' && (LOGIN_CAPS[platform] || {}).reason
                    ? [{ type: 'notice', tone: 'info', text: LOGIN_CAPS[platform].reason }]
                    : []),
                  {
                    type: 'text-input',
                    id: 'linkInput',
                    label: '歌单链接或 ID',
                    placeholder: meta.linkPlaceholder,
                    value: linkInput,
                    multiline: true,
                    rows: 2,
                    clearable: true,
                    submitLabel: '解析并匹配曲库',
                    action: 'startLinkImport',
                  },
                ],
              });
            }

            // 通用导入区（任意平台链接 / 歌单 ID / 文本清单）
            if (meta.mode === 'text') {
              sections.push({
                title: '通用导入 · 链接 / ID / 文本',
                blocks: [
                  {
                    type: 'notice',
                    tone: 'info',
                    text: '一个框全包：粘任意平台的歌单分享链接或纯数字歌单 ID（网易云 / QQ / 酷狗 / 汽水），插件自动认出平台并整单取数；认不出链接时，按「歌名 - 歌手」逐行当文本清单智能匹配。',
                  },
                  {
                    type: 'text-input',
                    id: 'anyInput',
                    label: '链接 / 歌单 ID / 歌名清单',
                    placeholder: 'https://music.163.com/playlist?id=3778678\n或：y.qq.com/n/ryqq/playlist/7599…\n或：晴天 - 周杰伦',
                    value: textInput,
                    multiline: true,
                    rows: 6,
                    clearable: true,
                    submitLabel: '识别并导入',
                    action: 'startUniversalImport',
                  },
                  {
                    type: 'button-row',
                    buttons: [
                      { id: 'anyText', label: '按纯文本清单导入', action: 'startTextImport', variant: 'secondary', allowWhileBusy: true },
                    ],
                  },
                ],
              });
            }
          }

          if (savedCheckpoint && phase === 'source') {
            sections.push({
              title: '未完成的导入任务',
              blocks: [
                {
                  type: 'hero-banner',
                  title: savedCheckpoint.playlistName || '恢复断点歌单',
                  subtitle: `进度 ${savedCheckpoint.cursor} / ${savedCheckpoint.sourceTracks.length} 首（更新于 ${savedCheckpoint.updatedAt}）`,
                  badge: '断点快照',
                  tone: 'accent',
                  primaryAction: { label: '继续断点匹配', action: 'resumeCheckpoint' },
                  secondaryAction: { label: '直接进预览', action: 'openCheckpointPreview' },
                },
              ],
            });
          }

          sections.push({
            blocks: [
              {
                type: 'collapsible',
                id: 'importPrefs',
                title: '导入偏好与防限流设置',
                summary: prefs.createPrivate ? '私密歌单 · 自动去重' : '公开歌单 · 自动去重',
                blocks: [
                  { type: 'toggle', id: 'dedupeTracks', label: '自动过滤歌单内重复曲目', value: prefs.dedupeTracks, action: 'toggleDedupe' },
                  { type: 'toggle', id: 'createPrivate', label: '默认创建为隐私歌单', value: prefs.createPrivate, action: 'togglePrivate' },
                  {
                    type: 'toggle',
                    id: 'gentleMode',
                    label: '超大歌单 429 稳健慢速并发',
                    sub: '网络频繁触发限流时开启（每首间隔平滑退避）',
                    value: prefs.gentleMode,
                    action: 'toggleGentleMode',
                  },
                ],
              },
              {
                type: 'collapsible',
                id: 'phoneGuide',
                title: '📱 只有手机、没有电脑怎么登录',
                summary: '整串 Cookie 粘贴即可 · 自动识别平台',
                blocks: [
                  {
                    type: 'notice',
                    tone: 'info',
                    text: '本插件已做手机适配：不需要会开发者工具，也不需要电脑。复制整串 Cookie 直接粘贴，插件会自动识别平台（QQ音乐 / 网易云 / 汽水）、自动拆出 uin、qm_keyst、MUSIC_U、sessionid 等字段。',
                  },
                  {
                    type: 'notice',
                    tone: 'warning',
                    text: '取 Cookie 的办法（手机）：① 用支持「查看 Cookie」的浏览器（如 Kiwi Browser）打开对应网页登录；② 或在小程序/网页版里登录后，用浏览器自带的「网页转文本 / 分享」拿到 Cookie 字符串；③ 拿到后整段粘贴，别只截一半。',
                  },
                ],
              },
              {
                type: 'collapsible',
                id: 'privacyNote',
                title: '数据与隐私说明',
                summary: '凭证仅存本机沙箱',
                blocks: [
                  {
                    type: 'notice',
                    tone: 'info',
                    text: '所有请求由本机直连各平台官方域名（music.163.com / y.qq.com / api.qishui.com / kugou.com），无中转服务器。Cookie 仅保存在本插件隔离存储内，可随时退出登录清除。',
                  },
                ],
              },
            ],
          });
        }

        // ---- 匹配中 / 预览 ----
        else if (phase === 'matching' || phase === 'ready') {
          if (phase === 'matching') {
            const matchedNow = previewItems.filter((it) => it.match && it.match.hash).length;
            sections.push({
              blocks: [
                {
                  type: 'hero-banner',
                  title: playlistName || '正在匹配曲库',
                  subtitle: `${sourceLabel} · 已扫描 ${matchedChecked}/${sourceTracks.length} 首`,
                  badge: `命中 ${matchedNow} 首`,
                  tone: 'indigo',
                  primaryAction: { label: '暂停并保存断点', action: 'stopTask', allowWhileBusy: true },
                },
                {
                  type: 'progress',
                  label: '正在 4 路并发智能匹配曲库与时长',
                  current: matchedChecked,
                  total: Math.max(1, sourceTracks.length),
                  detail: '每完成 25 首自动保存一次防丢快照',
                },
              ],
            });
          } else if (swapTargetIdx >= 0 && previewItems[swapTargetIdx]) {
            const targetItem = previewItems[swapTargetIdx];
            sections.push({
              title: '单曲替换纠错',
              blocks: [
                {
                  type: 'hero-banner',
                  title: `${targetItem.source.title}`,
                  subtitle: `原歌单歌手：${targetItem.source.artist || '未知'}${targetItem.source.durationSec ? ` · ${formatDuration(targetItem.source.durationSec)}` : ''}`,
                  badge: targetItem.match ? '已匹配可替换' : '手动补全',
                  tone: 'rose',
                  primaryAction: { label: '返回预览清单', action: 'closeSwapWorkbench' },
                },
                {
                  type: 'search-bar',
                  id: 'swapQueryInput',
                  placeholder: '调整关键词搜酷狗候选版本…',
                  value: swapQuery,
                  submitLabel: swapSearching ? '搜索中' : '搜索候选',
                  action: 'runSwapSearch',
                  clearAction: 'runSwapSearch',
                },
                {
                  type: 'track-list',
                  emptyText: swapSearching ? '正在拉取候选结果…' : '暂无候选，请尝试删减括号副标题再搜',
                  items: swapCandidates.map((cand, ci) => ({
                    id: `${cand.hash || ci}`,
                    title: cand.title || '未知歌曲',
                    artist: cand.artist || '未知歌手',
                    album: cand.album || '',
                    coverUrl: cand.coverUrl || '',
                    badge: '点击选用',
                    badgeTone: 'accent',
                    durationText: formatDuration(cand.duration),
                    action: 'applySwapCandidate',
                    payload: { index: ci },
                  })),
                },
              ],
            });
          } else {
            const stats = computePreviewStats();
            sections.push({
              blocks: [
                {
                  type: 'hero-banner',
                  title: playlistName || '核对导入清单',
                  subtitle: truncatedFromTotal
                    ? `原歌单共 ${truncatedFromTotal} 首，已载入前 ${MAX_IMPORT_TRACKS} 首`
                    : directHashMode
                      ? `${sourceLabel} · 酷狗哈希直拷，无需重新匹配`
                      : `${sourceLabel} · 点击任意歌曲可勾选剔除或替换版本`,
                  badge: `共 ${sourceTracks.length} 首`,
                  tone: 'indigo',
                  stats: [
                    { label: directHashMode ? '原样直拷' : '精准匹配', value: `${stats.matchedCount}` },
                    { label: '待确认/未找到', value: `${stats.reviewCount + stats.unmatchedCount}` },
                    { label: '将写入歌单', value: `${stats.selectedCount}` },
                  ],
                  primaryAction: {
                    label: `确认导入 ${stats.selectedCount} 首`,
                    action: 'confirmImport',
                    disabled: !stats.selectedCount,
                  },
                  secondaryAction: {
                    label: '队列试听',
                    action: 'playPreviewSongs',
                    disabled: !stats.selectedCount,
                  },
                },
              ],
            });

            const targetChips = [
              { id: 'target-new', label: '+ 新建云端歌单', active: targetPlaylistMode === 'new', action: 'setTargetMode', payload: { mode: 'new' } },
              ...userPlaylists.slice(0, 12).map((p) => {
                const pid = p.listId || p.id;
                return {
                  id: `pl-${pid}`,
                  label: p.name,
                  count: p.trackCount,
                  active: targetPlaylistMode === 'existing' && selectedPlaylistId === pid,
                  action: 'selectExistingTarget',
                  payload: { listId: pid },
                };
              }),
            ];
            sections.push({
              title: '目标歌单归宿',
              blocks: [
                { type: 'filter-chips', items: targetChips },
                ...(targetPlaylistMode === 'new'
                  ? [
                      {
                        type: 'text-input',
                        id: 'playlistName',
                        label: '新歌单名称',
                        placeholder: '输入云端歌单标题',
                        value: playlistName,
                        submitLabel: '确认',
                        action: 'renamePlaylist',
                      },
                    ]
                  : []),
              ],
            });

            const filtered = getFilteredPreviewItems();
            const shown = filtered.slice(0, previewLimit);
            sections.push({
              title: '曲目核对列表',
              blocks: [
                {
                  type: 'filter-chips',
                  items: [
                    { id: 'pf-all', label: '全部', count: previewItems.length, active: previewFilter === 'all', action: 'setPreviewFilter', payload: { filter: 'all' } },
                    { id: 'pf-sel', label: '将导入', count: stats.selectedCount, active: previewFilter === 'selected', action: 'setPreviewFilter', payload: { filter: 'selected' } },
                    { id: 'pf-rev', label: '低置信待确认', count: stats.reviewCount, active: previewFilter === 'review', action: 'setPreviewFilter', payload: { filter: 'review' } },
                    { id: 'pf-unm', label: '未找到', count: stats.unmatchedCount, active: previewFilter === 'unmatched', action: 'setPreviewFilter', payload: { filter: 'unmatched' } },
                  ],
                },
                {
                  type: 'search-bar',
                  id: 'previewSearch',
                  placeholder: '筛选歌名或歌手…',
                  value: previewKeyword,
                  submitLabel: '过滤',
                  action: 'setPreviewKeyword',
                  clearAction: 'setPreviewKeyword',
                },
                {
                  type: 'track-list',
                  emptyText: '当前筛选条件下无曲目',
                  items: shown.map((it) => {
                    const hasMatch = Boolean(it.match && it.match.hash);
                    const isLow = hasMatch && it.score < 62;
                    return {
                      id: `pv-${it.index}`,
                      title: hasMatch ? it.match.title : it.source.title,
                      artist: hasMatch ? `${it.match.artist}` : `${it.source.artist || '未知歌手'} · 原单未命中`,
                      coverUrl: (it.match && it.match.coverUrl) || '',
                      checked: hasMatch ? it.included : false,
                      badge: !hasMatch ? '未命中' : isLow ? '待核对' : directHashMode ? '直拷' : '已匹配',
                      badgeTone: !hasMatch ? 'warning' : isLow ? 'accent' : 'success',
                      durationText: formatDuration((it.match && it.match.duration) || it.source.durationSec),
                      action: hasMatch ? 'toggleIncludeItem' : 'openSwapWorkbench',
                      payload: { index: it.index },
                      secondaryAction: {
                        label: hasMatch ? '替换' : '补搜',
                        icon: 'search',
                        action: 'openSwapWorkbench',
                        payload: { index: it.index },
                      },
                    };
                  }),
                },
                ...(filtered.length > shown.length
                  ? [
                      {
                        type: 'button-row',
                        buttons: [
                          {
                            id: 'morePreview',
                            label: `展开更多（还有 ${filtered.length - shown.length} 首）`,
                            action: 'expandPreview',
                            variant: 'secondary',
                          },
                        ],
                      },
                    ]
                  : []),
                {
                  type: 'button-row',
                  buttons: [
                    { id: 'resetInput', label: '重新选择来源', action: 'resetToInput', variant: 'secondary' },
                    { id: 'toggleAllSel', label: '全选所有已匹配', action: 'selectAllMatched', variant: 'secondary' },
                  ],
                },
              ],
            });
          }
        }

        // ---- 写入 / 完成 ----
        else if (phase === 'importing') {
          sections.push({
            blocks: [
              {
                type: 'hero-banner',
                title: `正在写入「${writeTargetLabel || playlistName}」`,
                subtitle: '30 首/批云端分片同步，超限自动新建分卷',
                badge: '云端写入中',
                tone: 'indigo',
              },
              { type: 'progress', label: '同步进度', current: writeDone, total: Math.max(1, writeTotal) },
            ],
          });
        } else if (phase === 'done') {
          const missedCount = previewItems.filter((it) => !it.match || !it.match.hash).length;
          sections.push({
            blocks: [
              {
                type: 'hero-banner',
                title: '迁入完成',
                subtitle: lastImportedSummary,
                badge: '已完成',
                tone: 'emerald',
                primaryAction: createdPlaylistId
                  ? { label: '立即打开新歌单', action: 'openCreatedPlaylist' }
                  : { label: '继续导入新歌单', action: 'resetToInput' },
                secondaryAction: { label: '播放导入歌曲', action: 'playLastImported' },
              },
              {
                type: 'button-row',
                buttons: [
                  ...(missedCount > 0
                    ? [{ id: 'copyMiss', label: `复制未匹配清单 (${missedCount})`, action: 'copyUnmatched', variant: 'secondary' }]
                    : []),
                  { id: 'nextImport', label: '再导一张歌单', action: 'resetToInput', variant: 'primary' },
                ],
              },
            ],
          });
        }

        if (history.length > 0 && (phase === 'source' || phase === 'done')) {
          sections.push({
            blocks: [
              {
                type: 'collapsible',
                id: 'importHistory',
                title: '最近导入记录',
                summary: `${history.length} 条`,
                blocks: [
                  {
                    type: 'steps',
                    items: history.slice(0, 6).map((h) => ({
                      label: h.name || '导入歌单',
                      status: 'success',
                      detail: `${h.matched}/${h.total} · ${h.at}`,
                    })),
                  },
                ],
              },
            ],
          });
        }

        return { sections };
      },

      async onAction(action, payload) {
        if (action === 'switchPlatform') {
          const pid = String((payload && payload.id) || (payload && payload.value) || 'netease');
          if (!PLATFORM_META[pid]) return;
          platform = pid;
          errorMessage = '';
          accountError = '';
          accountPlaylists = [];
          cookieInput = '';
          linkInput = '';
          loginTip = '';
          // 手机号按平台独立保存：切到哪个平台只填它自己的号码，不互通（号码存草稿，不写入账号凭证）
          loginPhone = (loginDrafts[pid] && loginDrafts[pid].phone) || '';
          loginPassword = '';
          loginCaptcha = '';
          smsCooldownUntil = 0;
          mliStopQrPoll();
          qrSession = null;
          qqCaptchaImage = '';
          qqCaptchaKey = '';
          qqCaptchaAnswer = '';
          qqCaptchaVcode = '';
          qqCaptchaCookie = '';
          const capsList = (LOGIN_CAPS[pid] || { methods: [] }).methods;
          const preferPhone = capsList.indexOf('phone') >= 0 && (pid === 'netease' || pid === 'qishui');
          loginMethod = preferPhone ? 'phone' : (capsList.indexOf('qr') >= 0 ? 'qr' : 'cookie');
          if (pid === 'kugou' && !hostPlaylists.length) void loadHostPlaylists();
          if (PLATFORM_META[pid].mode === 'account' && mliHasCredential(accounts[pid]) && !accountPlaylists.length) {
            void refreshAccountPlaylists();
          }
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'loginAccount') {
          await doLogin((payload && payload.value) || cookieInput);
          return;
        }
// ---- 登录中心动作 ----
        if (action === 'webLogin') {
          await mliRunWebLogin();
          return;
        }
        if (action === 'switchLoginMethod') {
          const method = String((payload && payload.method) || 'phone');
          loginMethod = method === 'qr' || method === 'cookie' || method === 'phone' ? method : 'phone';
          loginTip = '';
          if (loginMethod !== 'qr') {
            mliStopQrPoll();
            qrSession = null;
          }
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'setLoginPhone') {
          loginPhone = String((payload && payload.value) || '').replace(/\D/g, '').slice(0, 11);
          // 号码只存到当前平台名下的草稿，其它平台不读取；未点「获取验证码 / 密码登录」前不算已登录
          loginDrafts[platform] = { phone: loginPhone };
          await saveDrafts();
          loginTip = '';
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'doPhoneLogin') {
          loginPassword = String((payload && payload.value) || loginPassword || '');
          await mliPhonePasswordLogin();
          return;
        }
        if (action === 'setQqCaptcha') {
          qqCaptchaAnswer = String((payload && payload.value) || '').replace(/\s/g, '');
          await mliQqPhoneLogin();
          return;
        }
        if (action === 'refreshQqCaptcha') {
          qqCaptchaImage = '';
          qqCaptchaKey = '';
          qqCaptchaAnswer = '';
          qqCaptchaVcode = '';
          qqCaptchaCookie = '';
          await mliQqPhoneLogin();
          return;
        }
        if (action === 'sendSmsCode') {
          await mliSendSmsCode();
          return;
        }
        if (action === 'doCaptchaLogin') {
          loginCaptcha = String((payload && payload.value) || loginCaptcha || '');
          await mliCaptchaLogin();
          return;
        }
        if (action === 'startQrLogin' || action === 'refreshQr') {
          await mliStartQrLogin();
          return;
        }
        if (action === 'noopQr') {
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'saveQr') {
          const dataUri = (qrSession && qrSession.qrImage) || '';
          if (!dataUri) {
            ctx.ui.toast('二维码还没生成，请先点「生成登录二维码」');
            return;
          }
          const saved = await mliSaveQrImage(dataUri, `${platform}-login-qr.png`, (qrSession && qrSession.qrText) || '');
          if (saved.ok) {
            ctx.ui.toast(saved.path ? `二维码已保存到：${saved.path}` : '二维码已保存到本机相册 / 图片目录', 3600);
            return;
          }
          // 原生落盘桥不可用时：优先复制扫码链接（可在浏览器 / App 内打开识别），其次复制位图
          const scanUrl = (qrSession && qrSession.scanUrl) || '';
          if (scanUrl) {
            await ctx.ui.copy(scanUrl);
            ctx.ui.toast('本机暂不支持直接存图，已复制扫码链接；可粘贴到浏览器打开后扫码', 3600);
          } else {
            await ctx.ui.copy(dataUri);
            ctx.ui.toast('本机暂不支持直接存图，已复制二维码位图，粘贴保存后再扫一扫识别', 3600);
          }
          return;
        }
        if (action === 'copyLoginUrl') {
          const url = (PLATFORM_META[platform] && PLATFORM_META[platform].loginUrl) || '';
          if (!url) {
            ctx.ui.toast('该平台无需网页登录，直接粘贴歌单链接即可');
            return;
          }
          await ctx.ui.copy(url);
          ctx.ui.toast(`已复制登录网址：${url}（到浏览器粘贴打开即可）`, 3600);
          return;
        }
        if (action === 'openLoginApp') {
          const url = (PLATFORM_META[platform] && PLATFORM_META[platform].loginUrl) || '';
          if (!url) {
            ctx.ui.toast('该平台没有可跳转的登录地址');
            return;
          }
          if (typeof ctx.ui.openUrl === 'function') {
            try {
              await ctx.ui.openUrl(url);
              ctx.ui.toast('已在浏览器 / 对应 App 中打开，登录后回到插件粘贴凭证即可');
              return;
            } catch (err) {
              // 回退到复制链接
            }
          }
          await ctx.ui.copy(url);
          ctx.ui.toast(`已复制登录网址：${url}，打开后登录再回插件粘贴凭证`, 3600);
          return;
        }
        if (action === 'logoutPlatform') {
          delete accounts[platform];
          delete loginDrafts[platform];
          await saveAccounts();
          await saveDrafts();
          accountPlaylists = [];
          accountError = '';
          qqCaptchaImage = '';
          qqCaptchaKey = '';
          qqCaptchaAnswer = '';
          qqCaptchaVcode = '';
          qqCaptchaCookie = '';
          ctx.ui.toast('已退出并清除本机保存的 Cookie 与手机号草稿');
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'refreshAccountPlaylists') {
          await refreshAccountPlaylists();
          return;
        }
        if (action === 'refreshHostPlaylists') {
          await loadHostPlaylists();
          return;
        }
        if (action === 'importAccountPlaylist') {
          await importAccountPlaylist(Number((payload && payload.index) ?? -1));
          return;
        }
        if (action === 'importKugouHostPlaylist') {
          await importKugouHostPlaylist(Number((payload && payload.index) ?? -1));
          return;
        }
        if (action === 'openHostPlaylist') {
          const p = hostPlaylists[Number((payload && payload.index) ?? -1)];
          if (p && ctx.ui.openPlaylist) ctx.ui.openPlaylist(p.listId || p.id);
          return;
        }
        if (action === 'startLinkImport') {
          await runLinkImport((payload && payload.value) || linkInput);
          return;
        }
        if (action === 'startTextImport') {
          await runTextImport((payload && payload.value) || textInput);
          return;
        }
        if (action === 'startUniversalImport') {
          await runUniversalImport((payload && payload.value) || textInput);
          return;
        }
        if (action === 'stopTask') {
          stopRequested = true;
          ctx.ui.toast('已请求停止并保留当前进度');
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'resumeCheckpoint' && savedCheckpoint) {
          const mySeq = ++runSeq;
          stopRequested = false;
          platform = savedCheckpoint.platform || platform;
          sourceLabel = savedCheckpoint.sourceLabel || '断点恢复';
          playlistName = savedCheckpoint.playlistName || '导入歌单';
          sourceTracks = savedCheckpoint.sourceTracks || [];
          directHashMode = Boolean(savedCheckpoint.directHashMode);
          if (directHashMode) {
            previewItems = sourceTracks.map((src, idx) => {
              const prev = savedCheckpoint.results[idx];
              return {
                index: idx,
                source: src,
                match: (prev && prev.match) || null,
                score: Number((prev && prev.score) || 0),
                included: prev ? Boolean(prev.included) : false,
              };
            });
            matchedChecked = sourceTracks.length;
            phase = 'ready';
            await loadUserPlaylistsSilent();
            ctx.ui.refreshPanel();
            return;
          }
          await runMatchLoop(mySeq, Number(savedCheckpoint.cursor || 0), savedCheckpoint.results || []);
          return;
        }
        if (action === 'openCheckpointPreview' && savedCheckpoint) {
          platform = savedCheckpoint.platform || platform;
          sourceLabel = savedCheckpoint.sourceLabel || '断点恢复';
          playlistName = savedCheckpoint.playlistName || '导入歌单';
          sourceTracks = savedCheckpoint.sourceTracks || [];
          directHashMode = Boolean(savedCheckpoint.directHashMode);
          previewItems = sourceTracks.map((src, idx) => {
            const prev = savedCheckpoint.results[idx];
            return {
              index: idx,
              source: src,
              match: (prev && prev.match) || null,
              score: Number((prev && prev.score) || 0),
              included: prev ? Boolean(prev.included) : false,
            };
          });
          matchedChecked = Number(savedCheckpoint.cursor || sourceTracks.length);
          phase = 'ready';
          await loadUserPlaylistsSilent();
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'toggleDedupe') {
          await savePrefs({ dedupeTracks: !prefs.dedupeTracks });
          return;
        }
        if (action === 'togglePrivate') {
          await savePrefs({ createPrivate: !prefs.createPrivate });
          return;
        }
        if (action === 'toggleGentleMode') {
          await savePrefs({ gentleMode: !prefs.gentleMode });
          return;
        }
        if (action === 'setTargetMode') {
          targetPlaylistMode = payload && payload.mode === 'existing' ? 'existing' : 'new';
          if (targetPlaylistMode === 'new') selectedPlaylistId = '';
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'selectExistingTarget') {
          targetPlaylistMode = 'existing';
          selectedPlaylistId = String((payload && payload.listId) || '');
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'renamePlaylist') {
          playlistName = String((payload && payload.value) || '').trim() || playlistName;
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'setPreviewFilter') {
          previewFilter = String((payload && payload.filter) || 'all');
          previewLimit = PREVIEW_PAGE_SIZE;
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'setPreviewKeyword') {
          previewKeyword = String((payload && payload.value) || '').trim();
          previewLimit = PREVIEW_PAGE_SIZE;
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'expandPreview') {
          previewLimit += PREVIEW_PAGE_SIZE;
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'toggleIncludeItem') {
          const idx = Number((payload && payload.index) ?? -1);
          if (previewItems[idx] && previewItems[idx].match) {
            previewItems[idx] = { ...previewItems[idx], included: !previewItems[idx].included };
            ctx.ui.refreshPanel();
          }
          return;
        }
        if (action === 'selectAllMatched') {
          previewItems = previewItems.map((it) => (it.match && it.match.hash ? { ...it, included: true } : it));
          ctx.ui.toast('已勾选全部匹配歌曲');
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'openSwapWorkbench') {
          const idx = Number((payload && payload.index) ?? -1);
          if (previewItems[idx]) {
            swapTargetIdx = idx;
            const s = previewItems[idx].source;
            swapQuery = s.artist ? `${s.title} ${s.artist}` : s.title;
            swapCandidates = [];
            ctx.ui.refreshPanel();
            void searchSwapCandidates(swapQuery);
          }
          return;
        }
        if (action === 'closeSwapWorkbench') {
          swapTargetIdx = -1;
          swapCandidates = [];
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'runSwapSearch') {
          await searchSwapCandidates((payload && payload.value) || '');
          return;
        }
        if (action === 'applySwapCandidate') {
          const ci = Number((payload && payload.index) ?? -1);
          const cand = swapCandidates[ci];
          if (swapTargetIdx >= 0 && previewItems[swapTargetIdx] && cand && cand.hash) {
            previewItems[swapTargetIdx] = {
              ...previewItems[swapTargetIdx],
              match: cand,
              score: 100,
              included: true,
            };
            ctx.ui.haptic('success');
            ctx.ui.toast(`已替换为「${cand.title}」`);
            swapTargetIdx = -1;
            swapCandidates = [];
            ctx.ui.refreshPanel();
          }
          return;
        }
        if (action === 'confirmImport') {
          await executeImportConfirm();
          return;
        }
        if (action === 'playPreviewSongs') {
          const list = collectSelectedSongs();
          if (list.length && ctx.player && ctx.player.playTracks) await ctx.player.playTracks(list, 0);
          return;
        }
        if (action === 'playLastImported') {
          if (lastImportedSongs.length && ctx.player && ctx.player.playTracks) {
            await ctx.player.playTracks(lastImportedSongs, 0);
          }
          return;
        }
        if (action === 'openCreatedPlaylist') {
          if (createdPlaylistId && ctx.ui.openPlaylist) ctx.ui.openPlaylist(createdPlaylistId);
          return;
        }
        if (action === 'copyUnmatched') {
          const missed = previewItems
            .filter((it) => !it.match || !it.match.hash)
            .map((it) => (it.source.artist ? `${it.source.title} - ${it.source.artist}` : it.source.title));
          if (missed.length) {
            await ctx.ui.copy(missed.join('\n'));
            ctx.ui.toast(`已复制 ${missed.length} 首未匹配曲目清单`);
          }
          return;
        }
        if (action === 'resetToInput') {
          phase = 'source';
          errorMessage = '';
          swapTargetIdx = -1;
          directHashMode = false;
          ctx.ui.refreshPanel();
        }
      },
    });

    ctx.log('info', '全源导入插件已就绪：网易云 / QQ / 汽水 / 酷狗 / 通用(任意链接·ID·文本)');
  },

  teardown() {
    // 释放二维码轮询定时器
    if (mliActiveQrStop) {
      try {
        mliActiveQrStop();
      } catch (err) {
        // 忽略
      }
    }
  },
});