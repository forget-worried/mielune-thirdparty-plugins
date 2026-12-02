// melune-genre-radio v0.0.4 — 曲风电台 (melune-ext/v1)
// 44 个心情 / 场景 / 语言曲风频道，点选后用酷狗曲库多关键词聚合检索、去重洗牌（单频道上限 300 首）并送入原生播放队列。
// v0.0.4：频道图标全部改为一致线宽的白色矢量线性图标（内联 SVG data-URI，离线可用）；曲目池上限提升至 300 首。

const LAST_KEY = 'radio.last.v4';

const GROUPS = [
  { id: 'mood', title: '心情氛围', tag: '心情' },
  { id: 'scene', title: '生活场景', tag: '场景' },
  { id: 'style', title: '曲风语言', tag: '曲风' },
];

// 44 个频道对应的矢量线性图标（64×64 viewBox，统一描边，内联 SVG 渲染）
const ICONS = {
  // —— 心情氛围 ——
  chill: '<path d="M16 26c4-4 8-4 12 0s8 4 12 0"/><path d="M16 36c4-4 8-4 12 0s8 4 12 0"/><path d="M22 46c3-3 7-3 10 0"/>',
  emo: '<path d="M20 40a8 8 0 1 1 2-15.7A10 10 0 0 1 41 27a7 7 0 0 1-1 13z"/><path d="M32 46l-2 5h4z" fill="#fff" stroke="none"/>',
  sleep: '<path d="M40 16a14 14 0 1 0 8 22A16 16 0 0 1 40 16z"/><path d="M22 18l1.5 3 3 1.5-3 1.5-1.5 3-1.5-3-3-1.5 3-1.5z" fill="#fff" stroke="none"/>',
  happy: '<circle cx="32" cy="32" r="16"/><path d="M24 32c2 4 5 6 8 6s6-2 8-6"/><circle cx="26" cy="27" r="1.5" fill="#fff" stroke="none"/><circle cx="38" cy="27" r="1.5" fill="#fff" stroke="none"/>',
  lucky: '<path d="M32 16l4 10 11 1-8 7 2 11-9-6-9 6 2-11-8-7 11-1z"/>',
  healing: '<path d="M32 46S16 36 16 25a8 8 0 0 1 16-3 8 8 0 0 1 16 3c0 11-16 21-16 21z"/><path d="M24 30h5l3-5 4 10 3-5h5"/>',
  romantic: '<path d="M32 46S16 36 16 25a8 8 0 0 1 16-3 8 8 0 0 1 16 3c0 11-16 21-16 21z"/>',
  buddha: '<circle cx="32" cy="32" r="16"/><path d="M32 40c-5 0-9-2-11-6 4 0 7 1 11 4 4-3 7-4 11-4-2 4-6 6-11 6z"/>',
  night: '<path d="M38 18a13 13 0 1 0 7 20A15 15 0 0 1 38 18z"/><circle cx="24" cy="22" r="1.5" fill="#fff" stroke="none"/>',
  pub: '<path d="M22 18h20l-3 12a7 7 0 0 1-14 0z"/><path d="M32 37v9M25 46h14"/>',
  slow08: '<path d="M22 16h20M22 48h20M24 16c0 10 8 10 8 16s-8 6-8 16M40 16c0 10-8 10-8 16s8 6 8 16"/>',
  heartbreak: '<path d="M32 46S16 36 16 25a8 8 0 0 1 16-3 8 8 0 0 1 16 3c0 11-16 21-16 21z"/><path d="M32 22l-4 7 5 5-4 7"/>',
  tangping: '<circle cx="32" cy="32" r="16"/><path d="M22 32h20"/>',
  mofish: '<path d="M18 32c6-8 16-8 22 0-6 8-16 8-22 0z"/><path d="M40 32l8-7v14z"/><circle cx="24" cy="30" r="1.5" fill="#fff" stroke="none"/>',

  // —— 生活场景 ——
  fitness: '<path d="M18 26v12M46 26v12M22 30h20M22 34h20M14 24v16M50 24v16"/>',
  shower: '<path d="M26 16h12M32 16v6M24 26h16a4 4 0 0 1 4 4v2H20v-2a4 4 0 0 1 4-4z"/><path d="M26 38v4M32 38v5M38 38v4"/>',
  commute: '<rect x="16" y="18" width="32" height="24" rx="4"/><path d="M16 30h32M23 42v3M41 42v3"/><circle cx="23" cy="36" r="2" fill="#fff" stroke="none"/><circle cx="41" cy="36" r="2" fill="#fff" stroke="none"/>',
  cleaning: '<path d="M28 16l8 14M24 30l16 4-6 12-14-4z"/><path d="M28 34l6 10"/>',
  library: '<path d="M32 20c-4-3-9-4-14-3v24c5-1 10 0 14 3 4-3 9-4 14-3V17c-5-1-10 0-14 3z"/><path d="M32 20v24"/>',
  gaming: '<path d="M18 28a14 10 0 0 1 28 0l3 8a5 5 0 0 1-8 4l-3-4H26l-3 4a5 5 0 0 1-8-4z"/><path d="M24 30v6M21 33h6"/><circle cx="38" cy="31" r="1.5" fill="#fff" stroke="none"/><circle cx="42" cy="35" r="1.5" fill="#fff" stroke="none"/>',
  driving: '<path d="M16 34l3-8a4 4 0 0 1 4-3h18a4 4 0 0 1 4 3l3 8v6H16z"/><circle cx="23" cy="40" r="3"/><circle cx="41" cy="40" r="3"/>',
  wakeup: '<circle cx="32" cy="34" r="13"/><path d="M22 22l-5-4M42 22l5-4M32 30v5l4 3"/>',
  travel: '<rect x="20" y="22" width="24" height="24" rx="4"/><path d="M27 22v-4h10v4M26 30v8M38 30v8"/>',
  seaside: '<circle cx="32" cy="24" r="7"/><path d="M16 40c4-4 8-4 12 0s8 4 12 0 8-4 8 0"/>',
  rainy: '<path d="M20 36a8 8 0 1 1 2-15.7A10 10 0 0 1 41 23a7 7 0 0 1-1 13z"/><path d="M26 42l-2 5M33 42l-2 5M40 42l-2 5"/>',
  kids: '<path d="M32 16a10 12 0 0 1 10 12c0 6-5 10-10 10s-10-4-10-10a10 12 0 0 1 10-12z"/><path d="M32 38c0 4-3 6-2 10"/>',
  ktv: '<rect x="26" y="14" width="12" height="20" rx="6"/><path d="M24 38h16M32 34v8M28 46h8"/>',
  oldies: '<circle cx="32" cy="32" r="16"/><circle cx="32" cy="32" r="6"/><circle cx="32" cy="32" r="1.5" fill="#fff" stroke="none"/>',

  // —— 曲风语言 ——
  dj: '<circle cx="24" cy="32" r="8"/><circle cx="40" cy="32" r="8"/><circle cx="24" cy="32" r="2" fill="#fff" stroke="none"/><circle cx="40" cy="32" r="2" fill="#fff" stroke="none"/>',
  douyin: '<path d="M26 38V22l14-3v16"/><circle cx="23" cy="38" r="3"/><circle cx="37" cy="35" r="3"/>',
  edm: '<path d="M34 14L22 34h8l-2 16 12-20h-8z"/>',
  guofeng: '<path d="M16 42l12-18 8 12 4-6 8 12z"/><circle cx="40" cy="20" r="4"/>',
  cantonese: '<path d="M16 20h32v20H28l-8 7z"/><path d="M24 27h16M24 33h10"/>',
  western: '<circle cx="32" cy="32" r="16"/><path d="M16 32h32M32 16a24 24 0 0 1 0 32M32 16a24 24 0 0 0 0 32"/>',
  rap: '<path d="M18 42l-2-16 10 8 6-12 6 12 10-8-2 16z"/>',
  lightmusic: '<rect x="16" y="18" width="32" height="20" rx="3"/><path d="M24 18v20M32 18v20M40 18v20"/>',
  rock: '<circle cx="24" cy="40" r="8"/><path d="M29 34L44 19M41 16l4 4"/>',
  rnb: '<path d="M16 32h6l4-10 6 20 6-20 4 10h6"/>',
  folk: '<circle cx="22" cy="40" r="7"/><path d="M27 36L45 18M42 15l4 4"/>',
  sweetvoice: '<circle cx="32" cy="24" r="5"/><circle cx="39" cy="29" r="5"/><circle cx="36" cy="38" r="5"/><circle cx="28" cy="38" r="5"/><circle cx="25" cy="29" r="5"/><circle cx="32" cy="32" r="2" fill="#fff" stroke="none"/>',
  kpop: '<path d="M32 44S18 35 18 26a6 6 0 0 1 12-2 6 6 0 0 1 12 2c0 9-10 18-10 18z"/><path d="M38 16v10"/>',
  japanese: '<circle cx="32" cy="32" r="3"/><path d="M32 20v6M32 38v6M20 32h6M38 32h6M24 24l4 4M36 36l4 4M40 24l-4 4M28 36l-4 4"/>',
  country: '<circle cx="32" cy="22" r="5"/><path d="M16 42c6-8 16-8 32 0M22 42c4-5 10-5 16 0"/>',
  classical: '<path d="M24 16v32M24 16c10 0 16 8 16 20M20 48h14M28 22v16M32 24v16M36 28v12"/>',
};

const FALLBACK_ICON = '<path d="M26 40V24l14-3v16"/><circle cx="23" cy="40" r="3"/><circle cx="37" cy="37" r="3"/>';

const TILE_BG = 'linear-gradient(135deg, #2B2E36, #1B1D22)';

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

const POOL_CAP = 300;
const QUERY_PAGES = 4;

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

// 内联白色矢量图标（SVG data-URI），无需联网图片资源
function iconUri(inner) {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none" ` +
    `stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">` +
    `${inner}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

module.exports = defineMelunePlugin({
  async setup(ctx) {
    let lastGenreId = await ctx.storage.get(LAST_KEY, '');
    let loadingGenre = '';

    function genreById(id) {
      return GENRES.find((g) => g.id === id);
    }

    async function fetchPool(genre) {
      const map = new Map();
      const queries = [genre.keyword, `${genre.keyword} 热门`, `${genre.keyword} 经典`];
      for (const q of queries) {
        for (let page = 1; page <= QUERY_PAGES; page += 1) {
          try {
            const res = await ctx.kugou.searchSongs(q, page, 30);
            const songs = res && Array.isArray(res.songs) ? res.songs : [];
            if (!songs.length) break;
            for (const s of songs) {
              const t = toTrack(s);
              const key = t.hash || t.title;
              if (key && !map.has(key)) map.set(key, t);
            }
          } catch (err) {
            ctx.log('warn', `曲风检索子查询失败：${(err && err.message) || err}`);
          }
        }
      }
      return [...map.values()];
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
        const songs = await fetchPool(genre);
        const tracks = shuffle(songs).slice(0, POOL_CAP);
        if (!tracks.length) {
          ctx.ui.toast(`「${genre.label}」暂未匹配到曲目，换个频道试试`);
          return;
        }
        if (ctx.player && typeof ctx.player.playTracks === 'function') {
          await ctx.player.playTracks(tracks, 0);
        }
        lastGenreId = genre.id;
        await ctx.storage.set(LAST_KEY, lastGenreId);
        ctx.ui.haptic('success');
        ctx.ui.toast(`已开播「${genre.label}」· ${tracks.length} 首随机`);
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
        const last = genreById(lastGenreId);
        return last ? { text: last.label, tone: 'accent' } : { text: `${GENRES.length} 曲风`, tone: 'muted' };
      },

      render() {
        const sections = [
          {
            blocks: [
              {
                type: 'hero-banner',
                title: '曲风电台',
                subtitle: `${GENRES.length} 种心情曲风 · 多关键词聚合 · 单频道至多 ${POOL_CAP} 首随机`,
                badge: `${GENRES.length} 频道`,
                tone: 'accent',
              },
            ],
          },
        ];

        for (const group of GROUPS) {
          const items = GENRES.filter((g) => g.group === group.id).map((g) => ({
            id: `genre-${g.id}`,
            title: g.label,
            subtitle: group.tag,
            badge: lastGenreId === g.id ? '播放中' : undefined,
            coverUrl: iconUri(ICONS[g.id] || FALLBACK_ICON),
            placeholderColor: TILE_BG,
            active: lastGenreId === g.id,
            action: 'playGenre',
            payload: { id: g.id },
          }));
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
              text: '频道曲目由本机直连酷狗曲库按多组关键词聚合、去重洗牌后送入播放队列；曲库缺失或灰度试听的曲目可能无法播放，可切换其他频道。',
            },
          ],
        });

        return { subtitle: '按心情 / 场景 / 曲风选择频道', sections };
      },

      async onAction(action, payload) {
        if (action === 'playGenre') {
          await playGenre(String((payload && payload.id) || ''));
        }
      },
    });
  },

  teardown() {},
});
