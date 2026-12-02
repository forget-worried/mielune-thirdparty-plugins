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
      onTrackChange: () => {},
    },
    log: (lvl, msg) => logs.push([lvl, msg]),
    registerPanel: (p) => { panel = p; },
  };
  return { ctx, getPanel: () => panel, played, toasts, store, logs };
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

  const { ctx, getPanel, played, toasts } = makeCtx();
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

  return { manifest, panel, played, toasts, ctx };
}

async function main() {
  const dirs = fs.readdirSync(PLUGINS_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  for (const dir of dirs) {
    console.log(`\n● ${dir}`);
    const { manifest, panel, played, toasts, ctx } = await runPlugin(dir);

    if (manifest.id === 'melune-theme-studio') {
      await panel.onAction('setLyricStyle', { id: 'ts-poster' });
      await panel.onAction('setLandscape', { id: 'ts-coverflow' });
      await panel.onAction('toggleShortcut', {});
      await panel.onAction('pickAccent', { hex: '#FF5C8A' });
      await panel.onAction('setCustomAccent', { value: '#14B8A6' });
      const view = panel.render();
      validateView(view, manifest.id);
      ok('外观定制：歌词样式 / 横屏舞台 / 快捷胶囊 / 配色动作闭环');
    }

    if (manifest.id === 'melune-sound-effects') {
      await panel.onAction('selectEffect', { id: 'bass' });
      await panel.onAction('pickCustomGlyph', { glyph: '♫' });
      await panel.onAction('pickCustomColor', { hex: '#FF5C8A' });
      await panel.onAction('saveCustomEffect', { value: '深夜电台' });
      await panel.onAction('selectEffect', { id: 'bass' });
      await panel.onAction('toggleEnabled');
      await panel.onAction('resetEffect');
      const view = panel.render();
      validateView(view, manifest.id);
      ok('音效增强：预设切换 / 自定义保存 / 开关 / 重置动作闭环');
    }

    if (manifest.id === 'melune-genre-radio') {
      await panel.onAction('playGenre', { id: 'guofeng' });
      assert.ok(played.length > 0, '曲风电台：曲目已送入播放队列');
      ok(`曲风电台：点选频道随机开播（队列 ${played[0].length} 首）`);
    }

    if (manifest.id === 'melune-listen-together') {
      await panel.onAction('parseLink', { value: '网易云音乐 分享：《晴天》- 周杰伦 https://music.163.com/song?id=186016' });
      await panel.onAction('playTogether', {});
      assert.ok(played.length > 0, '一起听：解析后曲目已送入播放队列');
      await panel.onAction('createRoom', {});
      await panel.onAction('joinRoom', { value: 'AB1234' });
      const view = panel.render();
      validateView(view, manifest.id);
      ok('一起听：链接解析 / 匹配开播 / 房间口令闭环');
    }

    if (manifest.id === 'melune-multi-import') {
      await panel.onAction('switchPlatform', { id: 'qq' });
      const view = panel.render();
      validateView(view, manifest.id);
      ok('全源导入：平台切换动作闭环');
    }
  }

  console.log(`\n全部通过：${passed} 项断言，${dirs.length} 款插件。`);
}

main().catch((err) => {
  console.error(`\n自测失败：${(err && err.message) || err}`);
  process.exit(1);
});
