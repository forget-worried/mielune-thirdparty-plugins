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
      searchSongs: async (q) => ({
        songs: [
          { id: '1', hash: 'h1', title: `${q}-测试曲`, artist: '测试歌手', album: '测试专辑', duration: 240, coverUrl: '' },
          { id: '2', hash: 'h2', title: `${q}-第二首`, artist: '另一歌手', album: '测试专辑', duration: 200, coverUrl: '' },
        ],
      }),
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
  };
  return { ctx, getPanel: () => panel, played, toasts, store, logs, trackHandler: () => trackHandler };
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

  const { ctx, getPanel, played, toasts, trackHandler } = makeCtx();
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

  return { manifest, panel, played, toasts, ctx, trackHandler };
}

async function main() {
  const dirs = fs.readdirSync(PLUGINS_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  for (const dir of dirs) {
    console.log(`\n● ${dir}`);
    const { manifest, panel, played, toasts, ctx, trackHandler } = await runPlugin(dir);

    if (manifest.id === 'melune-genre-radio') {
      await panel.onAction('playGenre', { id: 'guofeng' });
      assert.ok(played.length > 0, '曲风电台：曲目已送入播放队列');
      const radioView = panel.render();
      const radioItems = radioView.sections.flatMap((s) => s.blocks).filter((b) => b.type === 'media-grid').flatMap((b) => b.items);
      const activeItem = radioItems.find((i) => i.id === 'genre-guofeng');
      const idleItem = radioItems.find((i) => i.id === 'genre-chill');
      assert.ok(activeItem && activeItem.badge === '播放中', '曲风电台：选中频道标注播放中');
      assert.ok(activeItem.coverUrl.includes('5B8DEF'), '曲风电台：选中频道方块边框高亮');
      assert.ok(activeItem.coverUrl.includes('B9D2FF'), '曲风电台：选中频道图标同步变色');
      assert.ok(idleItem && !idleItem.coverUrl.includes('5B8DEF'), '曲风电台：未选中频道无高亮边框');

      // 模拟切到外部曲目：选中高亮应自动清除
      trackHandler()({ hash: 'external-999', title: '外部歌曲' });
      const afterView = panel.render();
      const afterItems = afterView.sections.flatMap((s) => s.blocks).filter((b) => b.type === 'media-grid').flatMap((b) => b.items);
      const afterActive = afterItems.find((i) => i.id === 'genre-guofeng');
      assert.ok(afterActive && afterActive.badge !== '播放中', '曲风电台：切到外部曲目后清除选中徽标');
      assert.ok(afterActive && !afterActive.coverUrl.includes('5B8DEF'), '曲风电台：切到外部曲目后清除高亮边框');
      ok(`曲风电台：点选频道随机开播（队列 ${played[0].length} 首）· 边框高亮/图标变色/切走清除正常`);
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
      ok('全源导入：平台切换闭环 · 矢量图标与选中光圈正常');
    }
  }

  console.log(`\n全部通过：${passed} 项断言，${dirs.length} 款插件。`);
}

main().catch((err) => {
  console.error(`\n自测失败：${(err && err.message) || err}`);
  process.exit(1);
});
