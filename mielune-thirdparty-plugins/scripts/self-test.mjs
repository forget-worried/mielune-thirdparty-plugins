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
    appVersion: '2.6.4',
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

      await panel.onAction('playGenre', { id: 'guofeng' });
      assert.ok(played.length > 0, '曲风电台：曲目已送入播放队列');
      const radioView = panel.render();
      const radioItems = radioView.sections.flatMap((s) => s.blocks).filter((b) => b.type === 'media-grid').flatMap((b) => b.items);
      const activeItem = radioItems.find((i) => i.id === 'genre-guofeng');
      const idleItem = radioItems.find((i) => i.id === 'genre-chill');
      assert.ok(activeItem && activeItem.badge === '播放中', '曲风电台：选中频道标注播放中');
      assert.ok(queries.some((q) => q.includes('热门新歌')), '曲风电台：检索优先热门新歌 / 榜单');
      // 选中频道写入本机存储，跨重启记住
      assert.strictEqual(JSON.parse(ctx.store.get('lastGenre')), 'guofeng', '曲风电台：上次选中频道持久化到本机存储');
      // 选中态：底色整格铺满（24×24 全出血），取宿主强调色（自测环境回退 #5B8DEF），图标固定尺寸，无四周高亮边框
      const activeSvg = decodeURIComponent(activeItem.coverUrl);
      assert.ok(activeItem.coverUrl.includes('5B8DEF'), '曲风电台：选中频道底色跟随强调色');
      assert.ok(activeSvg.includes('width="24" height="24"') && !activeSvg.includes('x="1.5"'), '曲风电台：选中底色整格铺满图块');
      assert.ok(activeItem.coverUrl.includes('scale(0.82)'), '曲风电台：选中图标固定尺寸帧正常');
      assert.ok(!activeItem.coverUrl.includes('2E3A52') && !activeItem.coverUrl.includes('33415C'), '曲风电台：不再使用旧深色强调底');
      // 未选中：中性描边透出宿主灰底，深色 / 浅色外观均可读
      assert.ok(idleItem && idleItem.coverUrl.includes('D9DCE2'), '曲风电台：未选中频道中性描边，深色外观可读');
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
      await panel.onAction('switchPlatform', { id: 'qq' });
      const view = panel.render();
      validateView(view, manifest.id);
      const platItems = view.sections.flatMap((s) => s.blocks).filter((b) => b.type === 'media-grid').flatMap((b) => b.items).filter((i) => String(i.id).startsWith('plat-'));
      assert.ok(platItems.length === 9, `全源导入：9 个来源按钮（实际 ${platItems.length}）`);
      const activePlat = platItems.find((i) => i.id === 'plat-qq');
      const idlePlat = platItems.find((i) => i.id === 'plat-netease');
      assert.ok(activePlat && activePlat.badge === '当前', '全源导入：选中来源标注当前');
      assert.ok(activePlat.coverUrl && activePlat.coverUrl.startsWith('data:image/svg+xml'), '全源导入：来源使用内嵌矢量图标');
      assert.ok(activePlat.coverUrl.includes('5B8DEF'), '全源导入：选中来源外圈光圈提示');
      assert.ok(idlePlat && !idlePlat.coverUrl.includes('5B8DEF'), '全源导入：未选中来源无光圈');

      // 页面写明支持的输入范围，不承诺登录读取私人歌单
      const allText = JSON.stringify(view);
      assert.ok(allText.includes('公开歌单链接') && allText.includes('一行一首'), '全源导入：页面写明支持的输入范围');

      // 「包含版本」开关存在且可持久化
      const toggles = view.sections
        .flatMap((s) => s.blocks)
        .flatMap((b) => (Array.isArray(b.blocks) ? b.blocks : []))
        .filter((b) => b.type === 'toggle');
      const verToggle = toggles.find((t) => t.id === 'includeVersions');
      assert.ok(verToggle, '全源导入：包含 Live/DJ/伴奏/Remix 版本开关存在');
      await panel.onAction('toggleIncludeVersions');
      const savedPrefs = JSON.parse(ctx.store.get('prefs.v1') || '{}');
      assert.strictEqual(savedPrefs.includeVersions, true, '全源导入：版本开关持久化到本机存储');

      // 链接二维码：生成后以内嵌 SVG 展示，且明确不做扫码登录
      const qrUrl = 'https://music.163.com/playlist?id=1234567890';
      await panel.onAction('generateQr', { value: qrUrl });
      const qrView = panel.render();
      const qrBlock = qrView.sections.flatMap((s) => s.blocks).filter((b) => b.type === 'media-grid').find((b) => b.items.some((i) => i.id === 'qr-preview'));
      assert.ok(qrBlock, '全源导入：生成二维码后展示二维码区块');
      const qrItem = qrBlock.items.find((i) => i.id === 'qr-preview');
      assert.ok(qrItem.coverUrl && qrItem.coverUrl.startsWith('data:image/svg+xml'), '全源导入：二维码为离线生成的内嵌 SVG');
      assert.strictEqual(qrItem.subtitle, qrUrl, '全源导入：二维码下方标注原始链接');
      const qrText = JSON.stringify(qrView);
      assert.ok(qrText.includes('不做扫码登录'), '全源导入：明确二维码不用于扫码登录');

      // 切到其他来源后二维码预览应清除，不残留
      await panel.onAction('switchPlatform', { id: 'netease' });
      const afterQrView = panel.render();
      const afterQrBlock = afterQrView.sections.flatMap((s) => s.blocks).filter((b) => b.type === 'media-grid').some((b) => b.items.some((i) => i.id === 'qr-preview'));
      assert.ok(!afterQrBlock, '全源导入：切换来源后清除二维码预览');

      ok('全源导入：平台切换闭环 · 矢量图标与选中光圈正常');
    }
  }

  console.log(`\n全部通过：${passed} 项断言，${dirs.length} 款插件。`);
}

main().catch((err) => {
  console.error(`\n自测失败：${(err && err.message) || err}`);
  process.exit(1);
});
