// melune-genre-radio v0.0.3 — 曲风电台 (melune-ext/v1)
// 44 个心情 / 场景 / 语言曲风频道，点选后用酷狗曲库多关键词聚合检索、去重洗牌并送入原生播放队列。
// v0.0.3：每个频道配参考图风格的白色线性图标（内联 SVG data-URI）；扩大曲目池；清单声明资料库入口。

const LAST_KEY = 'radio.last.v3';

const GROUPS = [
  { id: 'mood', title: '心情氛围', tag: '心情' },
  { id: 'scene', title: '生活场景', tag: '场景' },
  { id: 'style', title: '曲风语言', tag: '曲风' },
];

// 每个频道对应的线性图标字符（渲染为白色 SVG 图标，风格对齐参考图）
const GLYPHS = {
  chill: '❀', emo: '☹', sleep: '☾', happy: '☺', lucky: '✦', healing: '♡',
  romantic: '♥', buddha: '☸', night: '☾', pub: '◈', slow08: '≋', heartbreak: '♡',
  tangping: '○', mofish: '〜',
  fitness: '➤', shower: '◇', commute: '□', cleaning: '／', library: '▤', gaming: '✚',
  driving: '◉', wakeup: '☀', travel: '△', seaside: '♒', rainy: '☂', kids: '♪',
  ktv: '♬', oldies: '▣',
  dj: '♫', douyin: '♪', edm: '≡', guofeng: '◁', cantonese: '粤', western: 'E',
  rap: '♬', lightmusic: '♪', rock: '♮', rnb: 'R', folk: '♪', sweetvoice: '♀',
  kpop: '한', japanese: 'あ', country: '⌂', classical: '♫',
};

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

const POOL_CAP = 60;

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

// 内联白色线性图标（SVG data-URI），无需联网图片资源
function iconUri(glyph) {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">` +
    `<text x="32" y="34" font-size="28" text-anchor="middle" dominant-baseline="middle" ` +
    `fill="#FFFFFF" font-family="system-ui, -apple-system, sans-serif">${glyph}</text></svg>`;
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
        for (let page = 1; page <= 3; page += 1) {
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
                subtitle: `${GENRES.length} 种心情曲风 · 多关键词聚合随机开播`,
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
            coverUrl: iconUri(GLYPHS[g.id] || '♪'),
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
