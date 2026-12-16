#!/usr/bin/env node
// 沙箱模拟自测：以 mock ctx 驱动全部插件完成 setup → render → onAction 冒烟校验
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PLUGINS_DIR = path.join(ROOT, 'plugins');

let passed = 0;
function ok(name) {
  passed += 1;
  console.log(`  ✓ ${name}`);
}

function makeCtx() {
  const store = new Map();
  const logs = [];
  const toasts = [];
  const played = [];
  const queries = [];
  let panel = null;
  let trackHandler = null;
  const ctx = {
    pluginId: 'mock',
    appVersion: '2.7.2-beta.4',
    env: { platform: 'desktop', os: 'windows', isDesktop: true },
    permissions: ['storage', 'network', 'kugou.api', 'ui.panel', 'kugou.playlist', 'player.control'],
    storage: {
      get: async (k, f) => (store.has(k) ? JSON.parse(store.get(k)) : f),
      set: async (k, v) => void store.set(k, JSON.stringify(v)),
      remove: async (k) => void store.delete(k),
    },
    http: {
      request: async () => ({ status: 200, body: '{}', headers: {} }),
      getText: async () => '{}',
      getJson: async () => ({}),
      postJson: async () => ({ status: 200, json: {}, body: '{}' }),
    },
    kugou: {
      searchSongs: async (q) => {
        queries.push(q);
        return {
          songs: [
            { id: '1', hash: 'h1', title: `${q}-测试曲`, artist: '测试歌手', album: '测试专辑', duration: 240, coverUrl: '' },
            { id: '2', hash: 'h2', title: `${q}-第二首`, artist: '另一歌手', album: '测试专辑', duration: 200, coverUrl: '' },
          ],
        };
      },
      listUserPlaylists: async () => [],
      createPlaylist: async (name) => ({ id: 'new', listId: 'new', name, trackCount: 0, isOwner: true }),
      addTracksToPlaylist: async () => 0,
      refreshPlaylists: async () => [],
    },
    ui: {
      toast: (m) => toasts.push(m),
      haptic: () => {},
      copy: async () => {},
      refreshPanel: () => {},
      openPlaylist: () => {},
    },
    player: {
      getCurrentTrack: () => null,
      isPlaying: () => false,
      pause: async () => {},
      playTracks: async (tracks) => played.push(tracks),
      onTrackChange: (h) => { trackHandler = h; },
    },
    audioMatch: (() => {
      const ticks = [];
      return {
        ticks,
        started: false,
        async startCapture() { this.started = true; return { granted: true, started: true, backgroundActive: true }; },
        async getSnapshot() {
          return { pcmBase64: '', bytesCount: 16000, durationMs: 3200, level: 0.4, active: true };
        },
        async stopCapture() { this.started = false; },
        async matchPcmBase64() {
          return [{ hash: 'rec1', hash320: 'rec1', title: '测试识别曲', artist: '识曲歌手', album: '测试专辑', durationMs: 200000, coverUrl: '', dist: 3 }];
        },
        async notifyResult() {},
        async onCaptureTick(h) { ticks.push(h); },
        async onOrbAction() {},
        async setOrbVisible() {},
        async updateOrbState() {},
      };
    })(),
    media: {
      checkPermission: async () => true,
      requestPermission: async () => true,
      scanLocalAudio: async () => ({
        granted: true,
        tracks: [{ title: '国风-测试曲', artist: '测试歌手', album: '测试专辑', duration: 240 }],
      }),
    },
    log: (lvl, msg) => logs.push([lvl, msg]),
    registerPanel: (p) => { panel = p; },
    store,
  };
  return { ctx, getPanel: () => panel, played, toasts, store, logs, queries, trackHandler: () => trackHandler };
}

function loadPlugin(code, ctx) {
  const module = { exports: {} };
  const defineMelunePlugin = (def) => def;
  // eslint-disable-next-line no-new-func
  const fn = new Function('module', 'exports', 'defineMelunePlugin', `'use strict';\n${code}`);
  fn(module, module.exports, defineMelunePlugin);
  return module.exports;
}

function validateView(view, pluginId) {
  assert.ok(view && Array.isArray(view.sections), `${pluginId}: sections must be array`);
  for (const section of view.sections) {
    assert.ok(Array.isArray(section.blocks), `${pluginId}: blocks must be array`);
    for (const block of section.blocks) {
      assert.ok(typeof block.type === 'string', `${pluginId}: block.type required`);
    }
  }
}

async function runPlugin(dir) {
  const manifestPath = path.join(PLUGINS_DIR, dir, 'melune-plugin.json');
  const codePath = path.join(PLUGINS_DIR, dir, 'index.js');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const code = fs.readFileSync(codePath, 'utf8');

  assert.strictEqual(manifest.protocol, 'melune-ext/v1', `${dir}: protocol`);
  assert.ok(/^[a-z0-9][a-z0-9._-]{1,63}$/.test(manifest.id), `${dir}: id format`);
  assert.ok(manifest.version, `${dir}: version present`);
  assert.ok(manifest.description, `${dir}: description present`);
  ok(`${dir} 清单字段合法（v${manifest.version}）`);

  const { ctx, getPanel, played, toasts, trackHandler, queries, store } = makeCtx();
  const plugin = loadPlugin(code, ctx);
  assert.ok(plugin && typeof plugin.setup === 'function', `${dir}: setup() required`);
  await plugin.setup(ctx);
  const panel = getPanel();
  assert.ok(panel && typeof panel.render === 'function', `${dir}: registerPanel(render) required`);

  const view = panel.render();
  validateView(view, dir);
  if (typeof panel.getBadge === 'function') {
    const badge = panel.getBadge();
    assert.ok(!badge || typeof badge.text === 'string', `${dir}: badge shape`);
  }
  ok(`${dir} 面板渲染通过（${view.sections.length} 个区块）`);

  return { manifest, panel, played, toasts, ctx, trackHandler, queries, code, store };
}

async function main() {
  const dirs = fs.readdirSync(PLUGINS_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  for (const dir of dirs) {
    console.log(`\n● ${dir}`);
    const { manifest, panel, played, toasts, ctx, trackHandler, queries, code } = await runPlugin(dir);

    if (manifest.id === 'melune-genre-radio') {
      const orderOf = (view) =>
        view.sections
          .flatMap((s) => s.blocks)
          .filter((b) => b.type === 'media-grid')
          .map((b) => b.items.map((i) => i.id));
      const orderBefore = orderOf(panel.render());

      // 三档听歌模式：选择器存在、默认选中、可切换并持久化到本机存储
      const findSeg = () => panel.render().sections.flatMap((s) => s.blocks).find((b) => b.type === 'segmented' && b.id === 'listenMode');
      const segBefore = findSeg();
      assert.ok(segBefore && segBefore.options.length === 3, '曲风电台：默认/熟悉/新鲜三档模式选择器存在');
      assert.deepStrictEqual(segBefore.options.map((o) => o.id), ['default', 'familiar', 'fresh'], '曲风电台：三档模式选项齐全');
      assert.strictEqual(segBefore.value, 'default', '曲风电台：初始选中默认模式');
      await panel.onAction('switchMode', { value: 'fresh' });
      assert.strictEqual(JSON.parse(ctx.store.get('mode.v1')), 'fresh', '曲风电台：新鲜模式写入本机存储');
      assert.strictEqual(findSeg().value, 'fresh', '曲风电台：切换后面板显示新鲜模式');
      await panel.onAction('switchMode', { value: 'familiar' });
      assert.strictEqual(findSeg().value, 'familiar', '曲风电台：切换到熟悉模式');

      await panel.onAction('playGenre', { id: 'guofeng' });
      assert.ok(played.length > 0, '曲风电台：曲目已送入播放队列');
      const radioView = panel.render();
      const radioItems = radioView.sections.flatMap((s) => s.blocks).filter((b) => b.type === 'media-grid').flatMap((b) => b.items);
      const activeItem = radioItems.find((i) => i.id === 'genre-guofeng');
      const idleItem = radioItems.find((i) => i.id === 'genre-chill');
      assert.ok(activeItem && activeItem.badge === '播放中', '曲风电台：选中频道标注播放中');
      assert.ok(queries.some((q) => ['国风', '古风', '中国风'].includes(q)), '曲风电台：按频道关键词轮换检索');
      // 选中频道写入本机存储，跨重启记住
      assert.strictEqual(JSON.parse(ctx.store.get('lastGenre')), 'guofeng', '曲风电台：上次选中频道持久化到本机存储');
      // 选中态：底色整格铺满（22×22 实心块），取宿主强调色（自测环境回退 #5B8DEF），图标固定尺寸
      const activeSvg = decodeURIComponent(activeItem.coverUrl);
      assert.ok(activeItem.coverUrl.includes('5B8DEF'), '曲风电台：选中频道底色跟随强调色');
      assert.ok(activeSvg.includes('width="22" height="22"'), '曲风电台：选中底色整格铺满图块（22×22）');
      assert.ok(activeItem.coverUrl.includes('scale(0.74)'), '曲风电台：选中图标固定尺寸帧正常');
      assert.ok(!activeItem.coverUrl.includes('2E3A52') && !activeItem.coverUrl.includes('33415C'), '曲风电台：不再使用旧深色强调底');
      // 未选中：中性描边透出宿主灰底，深色 / 浅色外观均可读
      assert.ok(idleItem && idleItem.coverUrl.includes('C9CDD6'), '曲风电台：未选中频道中性描边，深色外观可读');
      assert.ok(idleItem && !idleItem.coverUrl.includes('5B8DEF'), '曲风电台：未选中频道无强调色');
      assert.deepStrictEqual(orderOf(radioView), orderBefore, '曲风电台：选中后频道保持原顺序，不前置');

      // 「换一批」顶部主卡片主操作位 + 面板底部按钮行各一份；数量文案不再写死 300 首
      const hero = radioView.sections.flatMap((s) => s.blocks).find((b) => b.type === 'hero-banner');
      assert.ok(hero && hero.primaryAction && hero.primaryAction.action === 'replayGenre', '曲风电台：顶部主卡片显示换一批操作');
      assert.ok(hero && !/300 首随机/.test(hero.subtitle), '曲风电台：数量文案以曲库实际匹配为准');
      const bottomRow = radioView.sections.flatMap((s) => s.blocks).find((b) => b.type === 'button-row');
      assert.ok(bottomRow && bottomRow.buttons.some((x) => x.action === 'replayGenre'), '曲风电台：面板底部也有换一批按钮');
      await panel.onAction('replayGenre', { id: 'guofeng' });
      assert.ok(played.length >= 2, '曲风电台：换一批重新送入播放队列');

      // 模拟重启：新实例读取本机存储，上次频道标注「上次」并保留强调色高亮
      const restored = makeCtx();
      restored.store.set('lastGenre', JSON.stringify('guofeng'));
      const plugin2 = loadPlugin(code, restored.ctx);
      await plugin2.setup(restored.ctx);
      const panel2 = restored.getPanel();
      const v2 = panel2.render();
      const items2 = v2.sections.flatMap((s) => s.blocks).filter((b) => b.type === 'media-grid').flatMap((b) => b.items);
      const savedItem = items2.find((i) => i.id === 'genre-guofeng');
      const idle2 = items2.find((i) => i.id === 'genre-chill');
      assert.ok(savedItem && savedItem.badge === '上次', '曲风电台：重启恢复上次选中频道');
      assert.ok(savedItem.coverUrl.includes('5B8DEF'), '曲风电台：恢复频道保留强调色高亮');
      assert.ok(idle2 && idle2.badge === undefined, '曲风电台：其余频道保持未选中');

      // 切到外部曲目：清除「播放中」徽标与呼吸，保留上次频道的记忆高亮
      trackHandler()({ hash: 'external-999', title: '外部歌曲' });
      const afterView = panel.render();
      const afterItems = afterView.sections.flatMap((s) => s.blocks).filter((b) => b.type === 'media-grid').flatMap((b) => b.items);
      const afterActive = afterItems.find((i) => i.id === 'genre-guofeng');
      assert.ok(afterActive && afterActive.badge === '上次', '曲风电台：外部曲目后清除播放中，保留上次选中');
      assert.ok(afterActive.coverUrl.includes('5B8DEF'), '曲风电台：上次频道保留记忆高亮');

      ok(`曲风电台：点选频道随机开播（队列 ${played[0].length} 首）· 原位保持/持久化记忆/取色适配/换一批双份可达`);
    }

    if (manifest.id === 'melune-multi-import') {
      // 桌面端入口锁定：显式双端平台 + 独立页面 + 资料库入口（与官方 QQ/汽水插件清单对齐）
      assert.deepStrictEqual(manifest.platforms, ['android', 'desktop'], '全源导入：声明安卓与桌面双端平台');
      assert.strictEqual(manifest.presentation, 'page', '全源导入：独立页面呈现');
      assert.strictEqual(manifest.entrySurface, 'library', '全源导入：资料库入口挂载');
      await panel.onAction('switchPlatform', { id: 'qq' });
      const view = panel.render();
      validateView(view, manifest.id);
      const chips = view.sections
        .flatMap((s) => s.blocks)
        .filter((b) => b.type === 'filter-chips')
        .flatMap((b) => b.items)
        .filter((i) => String(i.id).startsWith('plat-'));
      assert.ok(chips.length === 5, `全源导入：5 个来源按钮（实际 ${chips.length}）`);
      const activePlat = chips.find((i) => i.id === 'plat-qq');
      const idlePlat = chips.find((i) => i.id === 'plat-netease');
      assert.ok(activePlat && activePlat.active === true, '全源导入：选中来源高亮当前');
      assert.ok(idlePlat && idlePlat.active === false, '全源导入：未选中来源保持普通态');

      // 手机号按平台独立保存：号码存草稿，不写入账号凭证；QQ 保存后，切到网易云不互通、号码为空
      await panel.onAction('setLoginPhone', { value: '13800138000' });
      const savedDrafts = JSON.parse(ctx.store.get('loginDrafts.v1') || '{}');
      assert.strictEqual(savedDrafts.qq && savedDrafts.qq.phone, '13800138000', '全源导入：手机号草稿保存到当前平台名下');
      const savedAccounts = JSON.parse(ctx.store.get('accounts.v1') || '{}');
      assert.ok(!savedAccounts.qq || !savedAccounts.qq.cookie, '全源导入：仅保存手机号不算已登录账号');
      const qqView = panel.render();
      assert.ok(!JSON.stringify(qqView).includes('我的账号'), '全源导入：保存手机号后不进入已登录视图');
      await panel.onAction('switchPlatform', { id: 'netease' });
      const neView = panel.render();
      const neBlocks = neView.sections.flatMap((s) => s.blocks).flatMap((b) => [b, ...(Array.isArray(b.blocks) ? b.blocks : [])]);
      const nePhoneInput = neBlocks.find((b) => b && b.id === 'loginPhone');
      assert.ok(nePhoneInput && !nePhoneInput.value, '全源导入：其它平台不读取已保存的手机号');

      // 通用导入入口：链接 / ID / 纯文本清单均可识别（切到通用来源查看）
      await panel.onAction('switchPlatform', { id: 'universal' });
      const uniView = panel.render();
      const allText = JSON.stringify(uniView);
      assert.ok(allText.includes('纯文本') && allText.includes('链接'), '全源导入：页面写明链接 / ID / 纯文本清单输入范围');

      // 自动去重开关存在且可持久化
      const toggles = uniView.sections
        .flatMap((s) => s.blocks)
        .flatMap((b) => (Array.isArray(b.blocks) ? b.blocks : []))
        .filter((b) => b.type === 'toggle');
      const dedupeToggle = toggles.find((t) => t.id === 'dedupeTracks');
      assert.ok(dedupeToggle, '全源导入：自动过滤重复曲目开关存在');
      await panel.onAction('toggleDedupe');
      const savedPrefs = JSON.parse(ctx.store.get('prefs.v1') || '{}');
      assert.strictEqual(savedPrefs.dedupeTracks, false, '全源导入：去重开关持久化到本机存储');

      // 回归锁定：正方形 SVG 画布嵌图（v1.1.3）。旧 v1.1.1 的双重编码写法必须不再出现：
      // <image href="${encodeURIComponent(uri)}" 会让内嵌 data URI 解不出图而空白。
      assert.ok(!/href="\$\{encodeURIComponent\(uri\)\}"/.test(code), '全源导入：内嵌位图不得二次 encodeURIComponent（旧 v1.1.1 空白根因已锁定）');
      assert.ok(!/mliEnlargeDataUri/.test(code), '全源导入：旧的位图 SVG 放大 helper 已移除');
      assert.ok(code.includes('mliSquareEmbedSvg'), '全源导入：正方形画布嵌图 helper 在位');
      assert.ok(code.includes('mliNormalizeImageDataUri'), '全源导入：图片地址归一化 helper 在位');
      const imageTagCount = code.split('<image ').length - 1;
      assert.ok(imageTagCount <= 1, '全源导入：<image> 仅存在于正方形画布嵌图 helper 内');

      ok('全源导入：平台切换闭环 · 手机号独立保存 · 通用导入入口与偏好开关正常');
    }

    if (manifest.id === 'melune-song-recognition') {
      // 纯桌面平台 + 独立页面 + 资料库入口；不声明 media.local（避免桌面端被兼容规则隐藏）
      assert.strictEqual(manifest.name, '听歌识曲-PC', '听歌识曲：插件显示名为听歌识曲-PC');
      assert.strictEqual(manifest.version, '1.2.2', '听歌识曲：版本号 1.2.2');
      assert.deepStrictEqual(manifest.platforms, ['desktop'], '听歌识曲：仅声明桌面端平台');
      assert.strictEqual(manifest.presentation, 'page', '听歌识曲：独立页面呈现');
      assert.strictEqual(manifest.entrySurface, 'library', '听歌识曲：资料库入口挂载');
      assert.ok(!(manifest.permissions || []).includes('media.local'), '听歌识曲：不依赖本机音频读取权限');
      assert.ok((manifest.permissions || []).includes('kugou.api'), '听歌识曲：复用 kugou.api 走宿主识曲链路');
      // 整屏优先 + 系统音频回环：getDisplayMedia 约束含 displaySurface monitor 与 systemAudio include
      assert.ok(code.includes('displaySurface: \'monitor\''), '听歌识曲：getDisplayMedia 整屏优先（displaySurface monitor）');
      assert.ok(code.includes('systemAudio: \'include\''), '听歌识曲：getDisplayMedia 请求纳入系统音频回环');
      assert.ok(code.includes('openDisplayStream') && code.includes('openLoopbackStream') && code.includes('openMicStream'), '听歌识曲：屏幕回环/回环输入/麦克风三路采集齐全');

      const hero = panel.render().sections.flatMap((s) => s.blocks).find((b) => b.type === 'hero-banner');
      assert.ok(hero && hero.primaryAction && hero.primaryAction.action === 'start_match', '听歌识曲：初始主操作为开始识曲');

      // 纯桌面不渲染常驻悬浮球开关；后台持续识曲开关存在且可持久化
      const toggles = panel.render().sections
        .flatMap((s) => s.blocks)
        .filter((b) => b.type === 'toggle');
      assert.ok(!toggles.some((t) => t.id === 'persistent_orb'), '听歌识曲：不提供手机悬浮球开关');
      const bgToggle = toggles.find((t) => t.id === 'bg_match_mode');
      assert.ok(bgToggle, '听歌识曲：后台持续识曲开关存在');
      await panel.onAction('toggle_background');
      const savedPrefs = JSON.parse(ctx.store.get('songRecognition.prefs.v1') || '{}');
      assert.strictEqual(savedPrefs.backgroundMode, false, '听歌识曲：后台开关持久化到本机存储');

      // 开始识曲不抛错，停止识曲清理采集；清空历史不抛错
      await panel.onAction('start_match');
      await panel.onAction('stop_match');
      await panel.onAction('clear_history');
      assert.ok(JSON.parse(ctx.store.get('songRecognition.history.v1') || '[]').length === 0, '听歌识曲：历史记录已清空');

      ok('听歌识曲：纯桌面入口 · 后台开关持久化 · 开始/停止/清空历史闭环');
    }
  }

  console.log(`\n全部通过：${passed} 项断言，${dirs.length} 款插件。`);
  process.exit(0);
}

main().catch((err) => {
  console.error(`\n自测失败：${(err && err.message) || err}`);
  process.exit(1);
});
