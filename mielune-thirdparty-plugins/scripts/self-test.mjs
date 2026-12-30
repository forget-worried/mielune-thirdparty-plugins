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

async function showTab(panel, tab) {
  await panel.onAction('switchTab', { id: 'mainTab', value: tab });
  return panel.render();
}

function makeCtx() {
  const store = new Map();
  const logs = [];
  const toasts = [];
  const played = [];
  const queries = [];
  let panel = null;
  let trackHandler = null;
  const playerState = { current: null, playing: false, failNext: false };
  const registryByUrl = {};
  const installedCalls = { install: [], all: 0 };
  const stages = [];
  let audioResolver = null;
  const kugouState = { account: null, accounts: [], routeHandler: null, routeCalls: [] };
  const launchHooks = [];
  const authLoginHooks = [];
  const uiStageCalls = { set: [], preview: [] };
  const installedMock = [
    { id: 'melune-genre-radio', name: '曲风电台', version: '1.1.0', sha256: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', enabled: true, registryUrl: '', updatedAt: 0, icon: 'layout-grid', category: 'audio' },
    { id: 'melune-multi-import', name: '多平台歌单迁移', version: '1.1.11', sha256: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', enabled: true, registryUrl: '', updatedAt: 0 },
    { id: 'melune-updater', name: '更新器-PC', version: '1.0.0', sha256: 'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc', enabled: true, registryUrl: '', updatedAt: 0, icon: 'tool', category: 'utility' },
  ];
  const ctx = {
    pluginId: 'mock',
    appVersion: '2.7.2-beta.4',
    env: { platform: 'desktop', os: 'windows', isDesktop: true },
    permissions: ['storage', 'network', 'kugou.api', 'kugou.auth', 'ui.panel', 'kugou.playlist', 'player.control', 'audio.resolver', 'lifecycle.launch'],
    storage: {
      get: async (k, f) => (store.has(k) ? JSON.parse(store.get(k)) : f),
      set: async (k, v) => void store.set(k, JSON.stringify(v)),
      remove: async (k) => void store.delete(k),
    },
    http: {
      request: async () => ({ status: 200, body: '{}', headers: {} }),
      getText: async () => ({ status: 200, body: '{}', headers: {}, url: 'https://mock.local/' }),
      getJson: async (url) => {
        const clean = String(url).replace(/[?&]t=\d+$/, '');
        return registryByUrl[url] || registryByUrl[clean] || {};
      },
      postJson: async () => ({ status: 200, json: {}, body: '{}' }),
    },
    network: {
      getJson: async () => ({}),
    },
    plugins: {
      listInstalled: () => installedMock.map((p) => ({ ...p })),
      getInstalled: (id) => installedMock.find((p) => p.id === id) || null,
      checkUpdate: () => null,
      installOrUpdate: async (manifest) => {
        installedCalls.install.push(manifest.id);
        return { ok: true, updated: true };
      },
      updateAllAvailable: async () => {
        installedCalls.all += 1;
        return { updated: 1, failed: 0 };
      },
    },
    kugou: {
      searchSongs: async (q, page = 1) => {
        queries.push(q);
        const pg = Number(page) || 1;
        const songs = [];
        for (let i = 0; i < 30; i += 1) {
          const title = i === 0 ? `${q}-伴奏版` : i === 2 ? `${q}-DJ版` : `${q}-测试曲-${pg}-${i}`;
          songs.push({
            id: `${q}-${pg}-${i}`,
            hash: `h-${q}-${pg}-${i}`,
            title,
            artist: q,
            album: '测试专辑',
            duration: i === 3 ? 35 : 200 + i,
            isGray: i === 1,
            coverUrl: '',
          });
        }
        // 无关搜索结果（不应进入队列）
        songs.push({ id: `junk-${q}-${pg}`, hash: `junk-${q}-${pg}`, title: '完全无关歌曲', artist: '无关歌手', album: '无关专辑', duration: 210, coverUrl: '' });
        return { songs };
      },
      listUserPlaylists: async () => [],
      createPlaylist: async (name) => ({ id: 'new', listId: 'new', name, trackCount: 0, isOwner: true }),
      addTracksToPlaylist: async () => 0,
      refreshPlaylists: async () => [],
      getActiveAccount: () => kugouState.account,
      listAccounts: () => kugouState.accounts.slice(),
      refreshAccount: async () => {},
      callRoute: async (route, params, options) => {
        kugouState.routeCalls.push({ route, params, options });
        if (typeof kugouState.routeHandler === 'function') {
          return kugouState.routeHandler(route, params, options);
        }
        return { status: 200, body: { status: 1, error_code: 0, data: {} } };
      },
    },
    auth: {
      isWebLoginSupported: () => true,
      openWebLogin: async () => ({ ok: true, cookie: 'MUSIC_U=mock-cookie; sessionid=mock-cookie' }),
    },
    crypto: {
      md5Hex: (text) => {
        let h = 0;
        for (const ch of String(text)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
        return h.toString(16).padStart(8, '0').repeat(4);
      },
      aes128EcbHex: () => '00112233445566778899aabbccddeeff',
    },
    audio: {
      listOtherSourceIds: () => [],
      resolveFromInstalledSources: async () => null,
    },
    registerAudioResolver: (r) => { audioResolver = r; },
    registerSearchProvider: () => {},
    registerLandscapeStage: (s) => stages.push(s),
    clearLandscapeStages: () => { stages.length = 0; },
    ui: {
      toast: (m) => toasts.push(m),
      haptic: () => {},
      copy: async () => {},
      refreshPanel: () => {},
      openPlaylist: () => {},
      getLandscapeStage: () => 'studio',
      setLandscapeStage: (stage) => { uiStageCalls.set.push(stage); },
      previewLandscapeStage: (stage) => { uiStageCalls.preview.push(stage); },
      getPlayerShortcutVisible: () => true,
      setPlayerShortcutVisible: () => {},
      openPortraitCoverWall: () => {},
    },
    player: {
      getCurrentTrack: () => playerState.current,
      isPlaying: () => playerState.playing,
      pause: async () => { playerState.playing = false; },
      playTracks: async (tracks, startIndex = 0) => {
        played.push(tracks);
        playerState.current = tracks[startIndex || 0] || null;
        if (playerState.failNext) {
          playerState.failNext = false;
          playerState.playing = false;
          return;
        }
        playerState.playing = true;
      },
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
    onAppLaunch: (h) => { launchHooks.push(h); },
    onAuthLogin: (h) => { authLoginHooks.push(h); },
    store,
  };
  return { ctx, getPanel: () => panel, played, toasts, store, logs, queries, trackHandler: () => trackHandler, registryByUrl, installedCalls, playerState, kugouState, launchHooks, authLoginHooks, stages, uiStageCalls, getAudioResolver: () => audioResolver };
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

  const { ctx, getPanel, played, toasts, trackHandler, queries, store, registryByUrl, installedCalls, playerState, kugouState, launchHooks, authLoginHooks, stages, uiStageCalls, getAudioResolver } = makeCtx();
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

  return { manifest, panel, plugin, played, toasts, ctx, trackHandler, queries, code, store, registryByUrl, installedCalls, playerState, kugouState, launchHooks, authLoginHooks, stages, uiStageCalls, getAudioResolver };
}

async function main() {
  const dirs = fs.readdirSync(PLUGINS_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  for (const dir of dirs) {
    console.log(`\n● ${dir}`);
    const { manifest, panel, plugin, played, toasts, ctx, trackHandler, queries, code, store, registryByUrl, installedCalls, playerState, kugouState, launchHooks, authLoginHooks, stages, uiStageCalls, getAudioResolver } = await runPlugin(dir);

    if (manifest.id === 'melune-daily-checkin') {
      assert.strictEqual(manifest.name, '畅听签到', '畅听签到 1.3.3：显示名保持四字「畅听签到」');
      assert.strictEqual(manifest.version, '1.3.3', '畅听签到 1.3.3：版本号正确');
      assert.strictEqual(panel.getBadge().tone, 'muted', '畅听签到：未登录徽标 tone 合法');
      const today = (() => {
        const d = new Date();
        const p = (n) => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
      })();
      const account = { userid: '10001', nickname: '测试用户', isVip: true, tvipEndTime: '2027-02-10 11:14:07', vipEndTime: '' };
      kugouState.account = account;
      kugouState.accounts = [account];
      let vipDetailVariant = 'concept-s';
      const routeHandler = (route) => {
        if (route === '/youth/day/vip') return { status: 200, body: { status: 1, error_code: 0, error_msg: '领取成功' } };
        if (route === '/youth/day/vip/upgrade') return { status: 200, body: { status: 1, error_code: 0, error_msg: '升级成功' } };
        if (route === '/youth/month/vip/record') return { status: 200, body: { status: 1, error_code: 0, data: { month: today.slice(0, 7), list: [{ day: today }] } } };
        if (route === '/user/vip/detail') {
          return {
            status: 200,
            body: {
              status: 1,
              error_code: 0,
              data: vipDetailVariant === 'standard'
                ? {
                    user_type: 1 | 16,
                    vip_type: 1,
                    su_vip_end_time: '2027-01-02 03:42:50',
                    vip_end_time: '',
                    busi_vip: [
                      { product_type: 'svip', is_vip: 1, vip_end_time: '2027-01-02 03:42:50' },
                      { product_type: 'tvip', is_vip: 1, vip_end_time: '2027-02-10 11:14:07' },
                    ],
                  }
                : {
                    // 真实概念版接口常见形态：没有 user_type，仅有 s_vip_end_time（单 s）与 busi_vip。
                    vip_type: 5,
                    is_vip: 0,
                    vip_end_time: '2024-01-01 00:00:00',
                    s_vip_end_time: '2027-01-02 03:42:50',
                    busi_vip: [
                      { busi_type: 'concept', product_type: 'svip', is_vip: 1, vip_end_time: '2027-01-02 03:42:50' },
                      { busi_type: 'concept', product_type: 'tvip', is_vip: 1, vip_end_time: '2027-02-10 11:14:07' },
                    ],
                  },
            },
          };
        }
        if (route === '/youth/union/vip') {
          return { status: 200, body: { status: 1, error_code: 0, data: {} } };
        }
        if (route === '/user/batch/union/vipinfo') {
          return { status: 200, body: { status: 1, error_code: 0, data: { busi_vip: { '10001': [] } } } };
        }
        return { status: 200, body: { status: 1, error_code: 0, data: {} } };
      };
      kugouState.routeHandler = routeHandler;
      assert.ok(launchHooks.length === 1 && authLoginHooks.length === 1, '畅听签到：注册启动与登录自动签到钩子');
      const cfg0 = JSON.parse(ctx.store.get('config.v1'));
      assert.strictEqual(cfg0.autoRunOnLaunch, false, '畅听签到 1.3.3：首次安装自动签到默认关闭');
      assert.strictEqual(cfg0.configVersion, 2, '畅听签到 1.3.3：配置版本升级到 v2');
      await launchHooks[0]();
      await new Promise((r) => setTimeout(r, 40));
      assert.strictEqual(
        kugouState.routeCalls.filter((c) => c.route === '/youth/day/vip').length,
        0,
        '畅听签到 1.3.3：关闭状态下软件启动不会自动签到',
      );
      const offView = panel.render();
      validateView(offView, manifest.id);
      const autoSectionOff = offView.sections.find((s) => s.title === '自动化设置');
      const autoToggleOff = autoSectionOff && autoSectionOff.blocks.find((b) => b.type === 'toggle' && b.id === 'autoRunOnLaunch');
      assert.ok(autoToggleOff && autoToggleOff.value === false, '畅听签到 1.3.3：自动化设置显示自动签到开关且默认关闭');
      assert.ok(!autoSectionOff.blocks.some((b) => b.type === 'notice'), '畅听签到 1.3.3：自动化设置不再显示开关提示卡片');
      // 打开开关后立即执行一次自动签到
      await panel.onAction('toggle_config', { id: 'autoRunOnLaunch', value: true });
      await new Promise((r) => setTimeout(r, 90));
      const cfgOn = JSON.parse(ctx.store.get('config.v1'));
      assert.strictEqual(cfgOn.autoRunOnLaunch, true, '畅听签到 1.3.3：打开开关写入配置');
      assert.strictEqual(
        kugouState.routeCalls.filter((c) => c.route === '/youth/day/vip').length,
        1,
        '畅听签到 1.3.3：打开开关后立即执行自动签到',
      );
      assert.strictEqual(
        kugouState.routeCalls.filter((c) => c.route === '/youth/day/vip/upgrade').length,
        1,
        '畅听签到 1.3.3：自动签到包含特权升级',
      );
      panel.render();
      await new Promise((r) => setTimeout(r, 60));
      const view2 = panel.render();
      validateView(view2, manifest.id);
      const text = JSON.stringify(view2);
      const benefitsSection = view2.sections.find((s) => s.title === '酷狗会员权益矩阵');
      assert.ok(benefitsSection, '畅听签到：酷狗会员权益矩阵区块存在');
      const benefitGrid = benefitsSection.blocks.find((b) => b.type === 'kv-grid');
      assert.strictEqual(benefitGrid, undefined, '畅听签到 1.3.3：权益矩阵不再使用会单行截断的 kv-grid');
      const benefitNotices = benefitsSection.blocks.filter((b) => b.type === 'notice' && ['超级 VIP', '豪华 VIP', '概念版 VIP', '畅听 VIP'].includes(b.title));
      assert.strictEqual(benefitNotices.length, 4, '畅听签到 1.3.3：权益矩阵使用 4 张可换行卡片完整展示');
      assert.deepStrictEqual(
        benefitNotices.map((b) => b.title),
        ['超级 VIP', '豪华 VIP', '概念版 VIP', '畅听 VIP'],
        '畅听签到 1.3.3：权益名称与截图一致',
      );
      assert.strictEqual(benefitNotices[0].text, '生效中 · 有效期至 2027-01-02 03:42:50', '畅听签到 1.3.3：概念版接口缺少 user_type 但 s_vip_end_time 有效时，超级 VIP 正常显示生效中');
      assert.strictEqual(benefitNotices[2].text, '生效中 · 有效期至 2027-01-02 03:42:50', '畅听签到 1.3.3：概念版 VIP 完整展示到期时间');
      assert.ok(text.includes('生效中 · 有效期至 2027-02-10 11:14:07'), '畅听签到 1.3.3：畅听 VIP 完整展示到期时间');
      assert.ok(benefitNotices[1].text === '未开通', '畅听签到 1.3.3：未开通会员显示未开通');
      assert.ok(!text.includes('软件运行自动静默签到已开启') && !text.includes('软件运行自动静默签到已关闭'), '畅听签到 1.3.3：开启状态同样不显示提示卡片');
      assert.ok(code.includes('CONFIG_VERSION') && code.includes('if (!config.autoRunOnLaunch) return;'), '畅听签到 1.3.3：自动签到受开关控制');
      const vipDetailBefore = kugouState.routeCalls.filter((c) => c.route === '/user/vip/detail').length;
      vipDetailVariant = 'standard';
      await panel.onAction('refresh_benefits');
      assert.ok(kugouState.routeCalls.filter((c) => c.route === '/user/vip/detail').length > vipDetailBefore, '畅听签到：刷新会员权益会重新拉取接口');
      assert.ok(kugouState.routeCalls.some((c) => c.route === '/youth/union/vip'), '畅听签到 1.3.3：同时请求 /youth/union/vip 合并补充字段');
      assert.ok(toasts.some((t) => t.includes('已刷新酷狗会员权益')), '畅听签到：刷新权益有成功提示');
      const standardBenefitNotices = panel.render().sections.find((s) => s.title === '酷狗会员权益矩阵').blocks.filter((b) => b.type === 'notice' && ['超级 VIP', '豪华 VIP', '概念版 VIP', '畅听 VIP'].includes(b.title));
      assert.strictEqual(standardBenefitNotices[0].text, '生效中 · 有效期至 2027-01-02 03:42:50', '畅听签到 1.3.3：标准 user_type & 16 + su_vip_end_time 形态同样识别超级 VIP');
      await panel.onAction('claim_active');
      assert.ok(kugouState.routeCalls.filter((c) => c.route === '/youth/day/vip').length >= 2, '畅听签到：手动一键今日签到仍可用');
      assert.ok(JSON.parse(ctx.store.get('history.v1'))['10001'].claimed.includes(today), '畅听签到：签到后写入历史记录');
      // 关闭开关后不再自动签到
      await panel.onAction('toggle_config', { id: 'autoRunOnLaunch', value: false });
      const cfgOff = JSON.parse(ctx.store.get('config.v1'));
      assert.strictEqual(cfgOff.autoRunOnLaunch, false, '畅听签到 1.3.3：关闭开关写入配置');
      const vipCallsBeforeOff = kugouState.routeCalls.filter((c) => c.route === '/youth/day/vip').length;
      await launchHooks[0]();
      await new Promise((r) => setTimeout(r, 40));
      assert.strictEqual(
        kugouState.routeCalls.filter((c) => c.route === '/youth/day/vip').length,
        vipCallsBeforeOff,
        '畅听签到 1.3.3：关闭状态再次触发启动不会自动签到',
      );
      const offView2 = panel.render();
      const autoToggleOff2 = offView2.sections.find((s) => s.title === '自动化设置').blocks.find((b) => b.type === 'toggle' && b.id === 'autoRunOnLaunch');
      assert.ok(autoToggleOff2 && autoToggleOff2.value === false, '畅听签到 1.3.3：关闭后开关状态同步为关');
      if (typeof plugin.teardown === 'function') await plugin.teardown();

      // 旧版 v1.3.0 强制开启配置迁移：升级后默认改为关闭，避免继续自动签到
      const legacy = makeCtx();
      legacy.store.set('config.v1', JSON.stringify({ autoRunOnLaunch: true, enableConceptTasks: false }));
      legacy.kugouState.account = account;
      legacy.kugouState.accounts = [account];
      legacy.kugouState.routeHandler = routeHandler;
      const legacyPlugin = loadPlugin(code, legacy.ctx);
      await legacyPlugin.setup(legacy.ctx);
      await new Promise((r) => setTimeout(r, 40));
      const legacyCfg = JSON.parse(legacy.store.get('config.v1'));
      assert.strictEqual(legacyCfg.autoRunOnLaunch, false, '畅听签到 1.3.3：从 1.3.0 升级后自动签到开关默认关闭');
      assert.strictEqual(legacyCfg.configVersion, 2, '畅听签到 1.3.3：旧配置迁移为 v2');
      assert.strictEqual(legacy.kugouState.routeCalls.filter((c) => c.route === '/youth/day/vip').length, 0, '畅听签到 1.3.3：迁移后不会因旧强制开启配置而自动签到');
      const legacyToggle = legacy.getPanel().render().sections.find((s) => s.title === '自动化设置').blocks.find((b) => b.type === 'toggle' && b.id === 'autoRunOnLaunch');
      assert.ok(legacyToggle && legacyToggle.value === false, '畅听签到 1.3.3：迁移后开关显示关闭');
      if (typeof legacyPlugin.teardown === 'function') await legacyPlugin.teardown();
      ok('畅听签到 v1.3.3：修复超级 VIP 权益识别（s_vip_end_time / union 合并） · 权益卡片完整换行不截断 · 自动签到开关默认关闭 · 删除提示卡片 · 旧配置迁移关闭');
      continue;
    }

    if (manifest.id === 'melune-folia') {
      const TAG = 'Folia 3.7.6';
      const SKIN_IDS = [
        'prism-stage', 'velvet-dawn', 'noir-frame', 'glass-orbit', 'mono-editorial',
        'karaoke-bloom', 'focus-pod', 'midnight-jazz', 'pixel-arcade', 'paper-bloom',
        'hologram-radio', 'amber-hifi', 'cassette-rewind', 'aurora-screening',
        'nebula-mosaic', 'chrome-deck', 'sakura-marquee', 'blueprint-3d', 'sunset-drive',
        'lunar-dial', 'tide-clock', 'ember-hourglass', 'starlight-orbit',
        'golden-salon', 'orchid-mosaic', 'ivory-portrait',
        'poem-stream', 'neon-ballad', 'vinyl-poet', 'echo-beacon', 'ripple-lines',
        'origami-crane', 'circuit-bloom', 'bubble-lab', 'stained-glass',
        'gramophone-brass', 'crt-memories', 'film-premiere', 'pocket-radio', 'moon-projection',
      ];
      const OLD_SKIN_IDS = [
        'coda-gallery', 'aurora-cinema', 'midnight-vinyl', 'daylight-paper', 'neon-pulse', 'studio-focus',
        'yesplay-amber', 'musicfree-tape', 'folia-noir', 'imax-silver', 'ktv-stage', 'jazz-bar',
        'cyber-arcade', 'daylight-pocket',
      ];
      const SAFE_TYPES = new Set(['hero-banner', 'filter-chips', 'notice', 'toggle', 'segmented', 'kv-grid']);
      assert.strictEqual(manifest.name, '镜面画廊', `${TAG}：名称保持「镜面画廊」`);
      assert.strictEqual(manifest.version, '3.7.6', `${TAG}：版本号正确`);
      assert.strictEqual(manifest.presentation, 'page', `${TAG}：清单声明独立全屏页面呈现`);
      assert.deepStrictEqual(manifest.platforms, ['android', 'ios', 'desktop'], `${TAG}：声明手机端与电脑端全平台`);
      assert.ok(Array.isArray(manifest.permissions) && manifest.permissions.includes('player.control'), `${TAG}：permissions 正式声明 player.control`);
      assert.ok(Array.isArray(manifest.hostPermissions) && manifest.hostPermissions.includes('player.control'), `${TAG}：hostPermissions 同步声明 player.control`);
      const NATIVE_IDS = ['native-mosaic', 'native-coverflow', 'native-clock'];
      assert.strictEqual(stages.length, 44, `${TAG}：40 套特效舞台 + 默认舞台 + 3 个宿主原生效果全部注册`);
      assert.deepStrictEqual(stages.map((x) => x.id), [...SKIN_IDS, 'default', ...NATIVE_IDS].map((id) => `skin-${id}`), `${TAG}：44 个舞台 id 唯一且按顺序注册（默认舞台与原生效果排最后但分类置首）`);
      const engineCount = {};
      for (const x of stages.filter((st) => SKIN_IDS.includes(st.id.replace(/^skin-/, '')))) engineCount[x.engine] = (engineCount[x.engine] || 0) + 1;
      assert.deepStrictEqual(engineCount, { 'landscape-studio': 10, 'folia-canvas-mosaic': 10, 'coverflow-3d': 10, 'folia-vinyl-clock': 10 }, `${TAG}：四类引擎各 10 种专属特效舞台（10/10/10/10）`);
      const categoryCount = {};
      for (const x of SKIN_IDS) { const m = code.match(new RegExp("'" + x + "': \\{ category: '([a-z]+)'")); const cat = m ? m[1] : '?'; categoryCount[cat] = (categoryCount[cat] || 0) + 1; }
      assert.deepStrictEqual(categoryCount, { hot: 10, lyric: 10, creative: 10, collab: 10 }, `${TAG}：画廊四个分类各 10 种舞台皮肤（热门/歌词动效/创意/复古联名 = 10/10/10/10）`);
      assert.ok(stages.every((x) => !OLD_SKIN_IDS.some((old) => x.id === `skin-${old}`)), `${TAG}：旧 14 套舞台 id 已全部推翻替换`);
      assert.ok(stages.every((x) => x.shortLabel === '皮肤'), `${TAG}：全部舞台 shortLabel 为「皮肤」`);
      assert.ok(stages.every((x) => x.label && !String(x.label).startsWith('skin-')), `${TAG}：每个舞台都有可读名称`);
      const stagesEngines = new Set(stages.map((x) => x.engine));
      assert.ok(stagesEngines.has('landscape-studio') && stagesEngines.has('folia-canvas-mosaic') && stagesEngines.has('coverflow-3d') && stagesEngines.has('folia-vinyl-clock'), `${TAG}：全部舞台覆盖四类宿主引擎`);
      assert.strictEqual(stages[0].id, 'skin-prism-stage', `${TAG}：默认第一个舞台为棱镜舞台`);
      assert.strictEqual(stages[0].engine, 'landscape-studio', `${TAG}：棱镜舞台映射沉浸工作台引擎`);
      assert.ok(stages[0].options && stages[0].options.gap === 2 && stages[0].options.contrast === 'high', `${TAG}：舞台注册携带对应皮肤完整 options 参数`);
      assert.strictEqual(new Set(stages.map((x) => x.label)).size, 44, `${TAG}：44 个舞台名称互不重复`);
      const defaultStage = stages.find((x) => x.id === 'skin-default');
      assert.ok(defaultStage && defaultStage.label === '默认舞台' && defaultStage.engine === 'landscape-studio', `${TAG}：默认舞台注册为无特效的沉浸台原生舞台`);
      assert.strictEqual(defaultStage.options.showVinyl, true, `${TAG}：默认舞台使用宿主原生默认参数`);
      const nativeMosaic = stages.find((x) => x.id === 'skin-native-mosaic');
      const nativeCover = stages.find((x) => x.id === 'skin-native-coverflow');
      const nativeClock = stages.find((x) => x.id === 'skin-native-clock');
      assert.ok(nativeMosaic && nativeMosaic.label === '矩阵引擎' && nativeMosaic.engine === 'folia-canvas-mosaic', `${TAG}：默认分类包含原生矩阵引擎舞台`);
      assert.ok(nativeCover && nativeCover.label === '3D 引擎' && nativeCover.engine === 'coverflow-3d', `${TAG}：默认分类包含原生 3D 引擎舞台`);
      assert.ok(nativeClock && nativeClock.label === '时钟屏保' && nativeClock.engine === 'folia-vinyl-clock', `${TAG}：默认分类包含原生时钟屏保舞台`);

      const seg = panel.render().sections.flatMap((s) => s.blocks).find((b) => b.type === 'segmented');
      assert.deepStrictEqual(seg.options.map((o) => o.label), ['外观', '音频', '歌词', '系统', '关于'], `${TAG}：五类分段页签齐全`);
      const subTitle = String(panel.render().subtitle || '');
      assert.ok(subTitle.length <= 44 && subTitle.includes('40 套特效舞台'), `${TAG}：面板副标题简洁明确，不再出现旧版 23 特效文案`);
      assert.ok(!subTitle.includes('23 特效') && !subTitle.includes('各 6 种'), `${TAG}：面板副标题无旧版数量残留`);
      for (const tab of ['look', 'audio', 'lyrics', 'system', 'about']) {
        await panel.onAction('switchPanelTab', { id: 'foliaPanelTab', value: tab });
        const v = panel.render();
        validateView(v, manifest.id);
        const tabBlocks = v.sections[1].blocks;
        assert.ok(tabBlocks.length > 0, `${TAG}：${tab} 页签有内容`);
        assert.ok(tabBlocks.every((b) => SAFE_TYPES.has(b.type)), `${TAG}：${tab} 页签仅使用宿主稳定支持的区块类型，避免整页空白`);
        assert.ok(!tabBlocks.some((b) => b.type === 'media-grid' || b.type === 'button-row'), `${TAG}：${tab} 页签已移除导致旧宿主空白的 media-grid/button-row`);
      }
      await panel.onAction('switchPanelTab', { id: 'foliaPanelTab', value: 'look' });
      const lookBlocks = panel.render().sections[1].blocks;
      const hero = lookBlocks.find((b) => b.type === 'hero-banner');
      assert.ok(hero && hero.compact === true, `${TAG}：外观页使用紧凑 Hero 摘要`);
      assert.ok(!hero.badge && !hero.primaryAction && !hero.secondaryAction, `${TAG}：Hero 内不放徽标与按钮，避免窄屏遮挡`);
      assert.ok(!lookBlocks.some((b) => b.type === 'media-grid' || b.type === 'button-row'), `${TAG}：外观页修复空白，改用稳定 filter-chips 渲染`);
      const actionChips = lookBlocks.find((b) => b.type === 'filter-chips' && b.items.some((i) => i.action === 'openSkinPicker'));
      assert.ok(actionChips, `${TAG}：提供打开全屏皮肤画廊的快捷入口`);
      assert.deepStrictEqual(actionChips.items.map((i) => i.label), ['打开皮肤画廊', '进入当前舞台', '矩阵引擎', '3D 引擎'], `${TAG}：画廊与预览快捷入口齐全`);
      const stageToggleSubs = lookBlocks.filter((b) => b.type === 'toggle' && /个专属舞台/.test(String(b.sub || ''))).map((b) => String(b.sub));
      assert.strictEqual(stageToggleSubs.length, 4, `${TAG}：四类引擎开关齐全`);
      assert.ok(stageToggleSubs.every((sub) => sub.includes('10 个专属舞台')), `${TAG}：四类引擎开关均显示 10 个专属舞台（${stageToggleSubs.join(' / ')}）`);
      assert.ok(lookBlocks.some((b) => b.type === 'notice' && b.title === '舞台列表' && String(b.text || '').includes('44 个舞台')), `${TAG}：外观页简洁说明 44 个舞台（含默认舞台与原生效果）`);
      assert.ok(lookBlocks.every((b) => !/23 套|23 特效|各 6 种/.test(`${JSON.stringify(b)}`)), `${TAG}：外观页所有区块无旧版数量残留`);
      const allChips = lookBlocks.filter((b) => b.type === 'filter-chips' && b.items.some((i) => i.action === 'selectSkinStage'));
      assert.strictEqual(allChips.length, 5, `${TAG}：外观页按五类分区展示舞台（默认置首）`);
      assert.deepStrictEqual(allChips.map((b) => b.title.split('（')[0]), ['默认舞台', '热门舞台', '歌词动效', '创意空间', '复古联名'], `${TAG}：默认舞台分类排在第一位且其余四类名称保持一致`);
      assert.deepStrictEqual(allChips.map((b) => b.items.length), [4, 10, 10, 10, 10], `${TAG}：五类舞台列表数量清晰可读（4/10/10/10/10）`);
      const flatChips = allChips.flatMap((b) => b.items);
      assert.strictEqual(flatChips.length, 44, `${TAG}：提供 44 个舞台切换条目`);
      assert.ok(flatChips.every((i) => i.action === 'selectSkinStage' && i.id.startsWith('skin-')), `${TAG}：每个条目直接调用舞台切换 action`);
      assert.ok(flatChips.some((i) => i.active === true && i.id === 'skin-prism-stage'), `${TAG}：默认高亮棱镜舞台`);
      assert.deepStrictEqual(allChips[0].items.map((i) => i.id), ['skin-default', 'skin-native-mosaic', 'skin-native-coverflow', 'skin-native-clock'], `${TAG}：默认分类包含默认舞台与矩阵 / 3D / 时钟三个宿主原生效果`);

      await panel.onAction('selectSkinStage', { id: 'pixel-arcade' });
      assert.strictEqual(stages.length, 44, `${TAG}：切换后重新注册仍保持 44 个舞台不重复`);
      assert.strictEqual(stages[0].id, 'skin-pixel-arcade', `${TAG}：切换像素街机后该舞台排到最前`);
      const pixelStage = stages.find((x) => x.id === 'skin-pixel-arcade');
      assert.ok(pixelStage && pixelStage.engine === 'coverflow-3d', `${TAG}：像素街机映射 3D 封面墙引擎`);
      assert.ok(pixelStage.options.coverFlowStyle === 'aurora' && pixelStage.options.coverFlowScale === 'compact' && pixelStage.options.showVinyl === true, `${TAG}：像素街机舞台 options 写入 3D 封面参数`);
      assert.strictEqual(JSON.parse(store.get('folia.prefs.v9')).selectedSkin, 'pixel-arcade', `${TAG}：舞台选择持久记录到 folia.prefs.v9`);
      assert.strictEqual(JSON.parse(store.get('folia.prefs.v9')).defaultStage, 'skin-pixel-arcade', `${TAG}：默认横屏舞台同步为所选舞台 id`);

      await panel.onAction('selectSkinStage', { id: 'amber-hifi' });
      assert.strictEqual(JSON.parse(store.get('folia.prefs.v9')).selectedSkin, 'amber-hifi', `${TAG}：琥珀 Hi-Fi 可直接切换为专属舞台`);
      await panel.onAction('selectSkinStage', { id: 'default' });
      assert.strictEqual(JSON.parse(store.get('folia.prefs.v9')).selectedSkin, 'default', `${TAG}：默认舞台可选择并持久记录`);
      assert.strictEqual(JSON.parse(store.get('folia.prefs.v9')).defaultStage, 'skin-default', `${TAG}：默认舞台同步为横屏默认舞台`);
      assert.strictEqual(stages[0].id, 'skin-default', `${TAG}：选择默认舞台后排到注册首位`);
      await panel.onAction('selectSkinStage', { id: 'pixel-arcade' });

      const restart = makeCtx();
      for (const [k, v] of store.entries()) restart.store.set(k, v);
      const restartPlugin = loadPlugin(code, restart.ctx);
      await restartPlugin.setup(restart.ctx);
      const restartChips = restart.getPanel().render().sections[1].blocks
        .filter((b) => b.type === 'filter-chips')
        .flatMap((b) => b.items || [])
        .find((i) => i.id === 'skin-pixel-arcade');
      assert.ok(restartChips && restartChips.active === true, `${TAG}：重启插件后仍高亮上次选中的新舞台`);
      assert.strictEqual(restart.stages[0].id, 'skin-pixel-arcade', `${TAG}：重启后所选新舞台仍排最前`);
      assert.strictEqual(restart.stages.find((x) => x.id === 'skin-pixel-arcade').options.coverFlowScale, 'compact', `${TAG}：重启后舞台参数仍生效`);

      const mobile = makeCtx();
      mobile.ctx.env = { platform: 'android', os: 'android', isDesktop: false };
      const mobilePlugin = loadPlugin(code, mobile.ctx);
      await mobilePlugin.setup(mobile.ctx);
      assert.strictEqual(mobile.stages.length, 44, `${TAG}：手机端正常注册 44 个舞台`);
      const mobilePrefs = JSON.parse(mobile.store.get('folia.prefs.v9'));
      assert.strictEqual(mobilePrefs.activeUiTab, 'landscape', `${TAG}：手机端默认横屏入口`);
      assert.strictEqual(mobilePrefs.defaultStage, 'skin-prism-stage', `${TAG}：手机端默认选择棱镜舞台`);
      await mobile.getPanel().onAction('selectSkinStage', { id: 'paper-bloom' });
      assert.strictEqual(JSON.parse(mobile.store.get('folia.prefs.v9')).selectedSkin, 'paper-bloom', `${TAG}：手机端新舞台同样持久记录`);
      assert.strictEqual(mobile.stages.find((x) => x.id === 'skin-paper-bloom').engine, 'folia-canvas-mosaic', `${TAG}：纸感花园映射矩阵引擎`);

      const crossDesk = makeCtx();
      for (const [k, v] of mobile.store.entries()) crossDesk.store.set(k, v);
      crossDesk.ctx.env = { platform: 'desktop', os: 'windows', isDesktop: true };
      const crossDeskPlugin = loadPlugin(code, crossDesk.ctx);
      await crossDeskPlugin.setup(crossDesk.ctx);
      await crossDesk.getPanel().onAction('switchPanelTab', { id: 'foliaPanelTab', value: 'system' });
      const deskSystem = crossDesk.getPanel().render().sections[1].blocks;
      const deskSeg = deskSystem.find((b) => b.type === 'segmented' && b.id === 'foliaUiTab');
      assert.strictEqual(deskSeg.value, 'landscape', `${TAG}：电脑端继承已保存的横屏选择`);
      await crossDesk.getPanel().onAction('switchUiTab', { value: 'portrait' });
      assert.strictEqual(JSON.parse(crossDesk.store.get('folia.prefs.v9')).activeUiTab, 'portrait', `${TAG}：手动切回竖版后持久保存`);

      const noStage = makeCtx();
      delete noStage.ctx.registerLandscapeStage;
      const noStagePlugin = loadPlugin(code, noStage.ctx);
      await noStagePlugin.setup(noStage.ctx);
      await noStage.getPanel().onAction('switchUiTab', { value: 'landscape' });
      await noStage.getPanel().onAction('switchPanelTab', { id: 'foliaPanelTab', value: 'system' });
      const noStageSeg = noStage.getPanel().render().sections[1].blocks.find((b) => b.type === 'segmented' && b.id === 'foliaUiTab');
      assert.strictEqual(noStageSeg.value, 'portrait', `${TAG}：宿主未开放横屏舞台时自动回退竖版视界`);

      // v8 → v9 迁移：旧版皮肤 id 映射到全新专属舞台，defaultStage 同步派生
      const migrated = makeCtx();
      migrated.store.set('folia.prefs.v8', JSON.stringify({ defaultStage: 'skin-neon-pulse', activeUiTab: 'landscape', selectedSkin: 'neon-pulse', coverFlowStyle: 'aurora', coverFlowScale: 'compact', showVinyl: true }));
      const migratedPlugin = loadPlugin(code, migrated.ctx);
      await migratedPlugin.setup(migrated.ctx);
      const migratedPrefs = JSON.parse(migrated.store.get('folia.prefs.v9'));
      assert.strictEqual(migratedPrefs.selectedSkin, 'glass-orbit', `${TAG}：旧版 neon-pulse 自动迁移到新舞台玻璃轨道`);
      assert.strictEqual(migratedPrefs.defaultStage, 'skin-glass-orbit', `${TAG}：迁移后默认舞台改为新舞台 id`);
      assert.strictEqual(migratedPrefs.activeUiTab, 'landscape', `${TAG}：迁移保留默认横屏入口`);
      assert.strictEqual(migrated.stages[0].id, 'skin-glass-orbit', `${TAG}：迁移后新舞台排最前`);
      const migratedLegacy = makeCtx();
      migratedLegacy.store.set('folia.prefs.v7', JSON.stringify({ activeUiTab: 'landscape', selectedPreset: 'cyber-arcade' }));
      const migratedLegacyPlugin = loadPlugin(code, migratedLegacy.ctx);
      await migratedLegacyPlugin.setup(migratedLegacy.ctx);
      assert.strictEqual(JSON.parse(migratedLegacy.store.get('folia.prefs.v9')).selectedSkin, 'pixel-arcade', `${TAG}：更旧版 cyber-arcade 预设同样迁移到像素街机`);

      // 预览其它舞台只临时进入；无歌曲时点时钟在开播后自动进入
      playerState.current = { id: 'skin-test', title: '皮肤切换测试', artist: '测试歌手' };
      uiStageCalls.preview.length = 0;
      await panel.onAction('previewSelectedSkin', {});
      await panel.onAction('previewLandscapeMosaic', {});
      await panel.onAction('previewLandscapeCoverFlow', {});
      await panel.onAction('previewLandscapeClock', {});
      assert.ok(uiStageCalls.preview.includes('coverflow') && uiStageCalls.preview.includes('mosaic') && uiStageCalls.preview.includes('clock'), `${TAG}：皮肤舞台预览可直达对应引擎/舞台`);
      assert.strictEqual(JSON.parse(store.get('folia.prefs.v9')).selectedSkin, 'pixel-arcade', `${TAG}：预览其它引擎不会改动当前所选皮肤舞台`);

      playerState.current = null;
      uiStageCalls.preview.length = 0;
      await panel.onAction('previewLandscapeClock', {});
      assert.strictEqual(uiStageCalls.preview.length, 0, `${TAG}：无歌曲时不强行打开时钟皮肤舞台`);
      playerState.current = { id: 'clock-test', title: '黑胶时钟测试', artist: '测试歌手' };
      const onTrack = trackHandler();
      if (typeof onTrack === 'function') onTrack(playerState.current);
      assert.ok(uiStageCalls.preview.includes('clock'), `${TAG}：无歌曲点时钟后开始播放会自动进入时钟舞台`);

      await panel.onAction('setCoverFlowSpread', { value: 'balanced' });
      assert.strictEqual(stages.find((x) => x.id === 'skin-pixel-arcade').options.coverFlowSpread, 'compact', `${TAG}：旧 balanced 取值归一为宿主可识别的 compact`);
      await panel.onAction('setCoverFlowScale', { value: 'standard' });
      assert.ok(stages.find((x) => x.id === 'skin-pixel-arcade').options.coverFlowScale === 'standard', `${TAG}：补齐标准主卡尺寸`);
      const tweaked = panel.render().sections[1].blocks.find((b) => b.type === 'notice' && String(b.title || '').includes('已微调'));
      assert.ok(tweaked, `${TAG}：微调参数后仍保留并标注上次所选舞台`);
      await panel.onAction('setHoneycombScale', { value: 'large' });
      assert.strictEqual(stages.find((x) => x.id === 'skin-pixel-arcade').options.honeycombScale, 'large', `${TAG}：歌手蜂窝尺寸接入宿主参数`);
      await panel.onAction('toggleGravityScroll', {});
      assert.strictEqual(stages.find((x) => x.id === 'skin-pixel-arcade').options.gravityScroll, false, `${TAG}：重力倾斜开关即时更新舞台参数`);
      await panel.onAction('toggleStageModule', { key: 'enableClock' });
      assert.strictEqual(stages.length, 34, `${TAG}：停用时钟类后 10 个时钟特效舞台不再注册，默认舞台与宿主原生效果始终保留`);
      await panel.onAction('resetPrefs', {});
      const vReset = panel.render();
      assert.strictEqual(vReset.sections[0].blocks[0].value, 'look', `${TAG}：恢复默认设置回到外观页`);
      const resetPrefs = JSON.parse(store.get('folia.prefs.v9'));
      assert.strictEqual(resetPrefs.activeUiTab, 'landscape', `${TAG}：恢复默认后仍默认横屏入口`);
      assert.strictEqual(resetPrefs.selectedSkin, 'prism-stage', `${TAG}：恢复默认后选中棱镜舞台`);
      assert.strictEqual(resetPrefs.defaultStage, 'skin-prism-stage', `${TAG}：恢复默认后默认舞台为 skin-prism-stage`);
      assert.strictEqual(stages.length, 44, `${TAG}：恢复默认后 44 个舞台全部注册`);

      // v3.6.2：全新全屏皮肤画廊浮层（左侧短词分类、右侧不同分类标题、14 张专属插画卡片）
      const prevDoc = globalThis.document;
      const prevWin = globalThis.window;
      const docListeners = {};
      const bodyChildren = [];
      const fakeDoc = {
        body: {
          children: bodyChildren,
          appendChild(el) { bodyChildren.push(el); el.parentNode = this; },
          removeChild(el) { const i = bodyChildren.indexOf(el); if (i >= 0) bodyChildren.splice(i, 1); el.parentNode = null; }
        },
        addEventListener(type, fn) { (docListeners[type] || (docListeners[type] = [])).push(fn); },
        removeEventListener(type, fn) { docListeners[type] = (docListeners[type] || []).filter((x) => x !== fn); },
        createElement() {
          return {
            id: '', style: {}, parentNode: null, _shadow: null, _html: '',
            attachShadow() { this._shadow = { innerHTML: '', listeners: {}, addEventListener(t, fn) { this.listeners[t] = fn; } }; return this._shadow; },
            set innerHTML(v) { if (this._shadow) this._shadow.innerHTML = v; else this._html = v; },
            get innerHTML() { return this._shadow ? this._shadow.innerHTML : this._html; }
          };
        }
      };
      fakeDoc.documentElement = fakeDoc.body;
      globalThis.document = fakeDoc;
      globalThis.window = globalThis;
      try {
        const domCtx = makeCtx();
        domCtx.playerState.current = { id: 'overlay-test', title: '浮层测试', artist: '测试歌手' };
        const domPlugin = loadPlugin(code, domCtx.ctx);
        await domPlugin.setup(domCtx.ctx);
        assert.ok(globalThis.window.__meluneFoliaSkinPicker_v1__, `${TAG}：皮肤画廊浮层安装全局钩子`);
        const capture = (docListeners.click || []).slice(-1)[0];
        assert.ok(typeof capture === 'function', `${TAG}：document 捕获阶段监听皮肤按钮点击`);
        let prevented = 0, stopped = 0, immediate = 0;
        const fakeBtnEv = () => ({
          target: { closest: (sel) => (sel === '[data-landscape-mode-switch]' ? {} : null) },
          preventDefault() { prevented += 1; },
          stopPropagation() { stopped += 1; },
          stopImmediatePropagation() { immediate += 1; },
        });
        capture(fakeBtnEv());
        assert.strictEqual(prevented, 1, `${TAG}：拦截宿主皮肤按钮原点击轮换`);
        assert.strictEqual(stopped, 1, `${TAG}：阻止宿主原 toggleMode 冒泡`);
        assert.strictEqual(immediate, 1, `${TAG}：捕获阶段立即停止事件`);
        assert.strictEqual(bodyChildren.length, 1, `${TAG}：全屏皮肤画廊浮层挂载到页面`);
        const hostEl = bodyChildren[0];
        assert.strictEqual(hostEl.style.display, 'block', `${TAG}：皮肤画廊浮层打开`);
        const html = hostEl._shadow.innerHTML;
        assert.ok(html.includes('<span class="cat-tx">经典</span>') && html.includes('<span class="cat-tx">律动</span>') && html.includes('<span class="cat-tx">趣玩</span>') && html.includes('<span class="cat-tx">怀旧</span>'), `${TAG}：左侧保留 经典/律动/趣玩/怀旧 四个短词`);
        assert.ok(html.indexOf('data-cat="default"') > 0 && html.indexOf('data-cat="default"') < html.indexOf('data-cat="hot"') && html.includes('<span class="cat-tx">默认</span>') && html.indexOf('<span class="cat-tx">默认</span>') < html.indexOf('<span class="cat-tx">经典</span>'), `${TAG}：左侧导航新增「默认」分类且排在第一位`);
        assert.ok(html.includes('<h2>热门舞台</h2>') && html.includes('SKIN GALLERY · 经典'), `${TAG}：右侧内容分类标题与左侧名称不同（热门舞台）`);
        assert.ok(html.includes('data-skin-id="prism-stage"') && html.includes('class="card selected"'), `${TAG}：默认选中棱镜舞台并带主题色选中态`);
        assert.ok(html.includes('data-active-skin="prism-stage"') && html.includes('--pk-a:#34d399'), `${TAG}：画廊主题变量跟随当前皮肤（棱镜舞台）`);
        assert.ok(html.includes('<svg class="art" data-face="stage"') && html.includes('viewBox="0 0 640 360"') && html.includes('bg-prism-stage') && html.includes('class="no">01<'), `${TAG}：每张卡片内联渲染完整横屏舞台卡面 SVG（避免 data URI 在宿主被拦截）与编号`);
        assert.ok(html.includes('face-glare') && html.includes('class="tag"') && html.includes('class="check"'), `${TAG}：卡面带高光玻璃质感、风格标签与选中对勾`);
        assert.ok(html.includes('sh-prism-stage') && html.includes('<circle') && html.includes('translate') && html.includes('fill="url(#ac-prism-stage)"'), `${TAG}：卡面 SVG 绘制微缩封面卡、标题歌词、进度条、HUD 与主题渐变`);
        assert.ok(!html.includes('background-image:url("data:image/svg'), `${TAG}：卡面不再依赖可能被 CSP 拦截的 data URI 背景`);
        assert.ok(html.includes('data-close-picker') && html.includes('class="check"'), `${TAG}：浮层含关闭按钮与对勾徽标`);
        assert.ok(html.includes('width: 76px') && html.includes('.cat-tx { display: block; font-size: 12.5px;') && html.includes('white-space: nowrap'), `${TAG}：窄屏左侧栏收窄为 76px 且短词不换行，保证图标与文字完整显示`);
        assert.ok(html.includes('env(safe-area-inset-top)') && html.includes('env(safe-area-inset-bottom)'), `${TAG}：浮层全屏适配安全区，避免刘海 / 底部指示条遮挡`);
        assert.ok(html.includes('.head > div { flex: 1 1 auto; min-width: 0; }') && html.includes('.head p { margin: 8px 0 0; font-size: 12.5px; line-height: 1.45; color: rgba(255,255,255,.44); white-space: normal; overflow-wrap: anywhere; }'), `${TAG}：标题区与关闭按钮分栏且副标题可换行，不再被挤压遮挡`);
        assert.ok(html.includes('.card { position: relative; width: 100%; min-width: 0;') && !html.includes('content-visibility: auto') && !html.includes('contain-intrinsic-size'), `${TAG}：舞台卡片取消固定行高裁切，避免卡片之间重叠或截断`);
        assert.ok(html.includes('.label { margin-top: 10px; padding: 0 3px; font-size: 16.5px; line-height: 1.3; font-weight: 750; white-space: normal;') && html.includes('.sub { margin-top: 3px; padding: 0 3px; font-size: 11.5px; line-height: 1.45; color: rgba(255,255,255,.45); white-space: normal;'), `${TAG}：卡片名称与副标题允许完整换行显示，不再出现省略号`);
        assert.ok(html.includes('overflow-x: hidden') && html.includes('grid-auto-rows: max-content'), `${TAG}：舞台网格禁止横向溢出并取消固定行高`);
        const shadowClick = hostEl._shadow.listeners.click;
        assert.ok(typeof shadowClick === 'function', `${TAG}：浮层阴影根绑定卡片点击委托`);
        shadowClick({ target: { closest: (sel) => (sel === '[data-cat]' ? { getAttribute: () => 'default' } : null) } });
        const htmlDefault = hostEl._shadow.innerHTML;
        assert.ok(htmlDefault.includes('<h2>默认舞台</h2>') && htmlDefault.includes('data-skin-id="default"') && htmlDefault.includes('bg-default') && !htmlDefault.includes('data-skin-id="prism-stage"'), `${TAG}：默认分类展示无特效默认舞台卡面`);
        assert.ok(htmlDefault.includes('data-skin-id="native-mosaic"') && htmlDefault.includes('data-skin-id="native-coverflow"') && htmlDefault.includes('data-skin-id="native-clock"') && htmlDefault.includes('bg-native-mosaic') && htmlDefault.includes('bg-native-coverflow') && htmlDefault.includes('bg-native-clock'), `${TAG}：默认分类同时展示矩阵引擎 / 3D 引擎 / 时钟屏保原生卡面`);
        shadowClick({ target: { closest: (sel) => (sel === '[data-cat]' ? { getAttribute: () => 'creative' } : null) } });
        const html2 = hostEl._shadow.innerHTML;
        assert.ok(html2.includes('<h2>创意空间</h2>') && html2.includes('<span class="cat-tx">趣玩</span>'), `${TAG}：点击脑洞入口后右侧标题变为创意空间`);
        assert.ok(html2.includes('data-skin-id="pixel-arcade"') && html2.includes('data-skin-id="paper-bloom"') && html2.includes('data-skin-id="hologram-radio"') && !html2.includes('data-skin-id="prism-stage"'), `${TAG}：脑洞分类展示 3 个全新创意舞台`);
        assert.ok(html2.includes('bg-pixel-arcade') && html2.includes('bg-paper-bloom') && html2.includes('bg-hologram-radio'), `${TAG}：创意舞台各自拥有独立插画预览`);
        assert.strictEqual((html2.match(/data-skin-id="/g) || []).length, 10, `${TAG}：创意空间分类显示 10 张舞台卡片`);
        assert.ok(html2.includes('data-skin-id="origami-crane"') && html2.includes('data-skin-id="circuit-bloom"') && html2.includes('data-skin-id="bubble-lab"') && html2.includes('data-skin-id="stained-glass"'), `${TAG}：创意空间新增折纸千鹤 / 电路开花 / 气泡实验室 / 彩窗拼贴 4 套舞台`);
        for (const catId of ['hot', 'lyric', 'collab']) {
          shadowClick({ target: { closest: (sel) => (sel === '[data-cat]' ? { getAttribute: () => catId } : null) } });
          const catHtml = hostEl._shadow.innerHTML;
          assert.strictEqual((catHtml.match(/data-skin-id="/g) || []).length, 10, `${TAG}：${catId} 分类显示 10 张舞台卡片`);
        }
        shadowClick({ target: { closest: (sel) => (sel === '[data-cat]' ? { getAttribute: () => 'creative' } : null) } });
        shadowClick({ target: { closest: (sel) => (sel === '[data-skin-id]' ? { getAttribute: () => 'pixel-arcade' } : null) } });
        await new Promise((r) => setTimeout(r, 20));
        assert.strictEqual(JSON.parse(domCtx.store.get('folia.prefs.v9')).selectedSkin, 'pixel-arcade', `${TAG}：浮层点选像素街机写入持久化`);
        assert.strictEqual(domCtx.stages[0].id, 'skin-pixel-arcade', `${TAG}：浮层点选后重新注册并排到首位`);
        assert.ok(domCtx.uiStageCalls.preview.includes('coverflow'), `${TAG}：浮层点选后调用宿主预览展示所选舞台`);
        assert.strictEqual(hostEl.style.display, 'none', `${TAG}：选中后浮层隐藏展示舞台`);
        capture(fakeBtnEv());
        assert.strictEqual(hostEl.style.display, 'block', `${TAG}：再次点击皮肤按钮重新打开画廊`);
        const html3 = hostEl._shadow.innerHTML;
        assert.ok(html3.includes('data-active-skin="pixel-arcade"') && html3.includes('--pk-a:#c084fc'), `${TAG}：切换皮肤后画廊配色与主题变量同步跟随当前皮肤`);
        const keydown = (docListeners.keydown || []).slice(-1)[0];
        keydown({ key: 'Escape', preventDefault() {}, stopPropagation() {} });
        assert.strictEqual(hostEl.style.display, 'none', `${TAG}：Esc 关闭皮肤选择浮层`);
        capture(fakeBtnEv());
        shadowClick({ target: { closest: (sel) => (sel === '[data-close-picker]' ? {} : null) } });
        assert.strictEqual(hostEl.style.display, 'none', `${TAG}：点击圆形 X 关闭皮肤选择浮层`);
        globalThis.window.__meluneFoliaSkinPicker_v1__.cleanup();
        assert.strictEqual(bodyChildren.length, 0, `${TAG}：重载/卸载时清理浮层与捕获监听`);
        assert.strictEqual((docListeners.click || []).length, 0, `${TAG}：cleanup 移除 document 捕获点击监听`);
      } finally {
        if (prevDoc === undefined) delete globalThis.document; else globalThis.document = prevDoc;
        if (prevWin === undefined) delete globalThis.window; else globalThis.window = prevWin;
      }

      // v3.6.3：黑胶时钟舞台持久恢复 + 宿主主题层注入（时钟退出再进入不丢舞台）
      {
        const prevDoc2 = globalThis.document;
        const prevWin2 = globalThis.window;
        const styleChildren = [];
        const stageEl = { getAttribute(k) { return k === 'data-landscape-mode' ? 'studio' : null; } };
        const lsStyle = {};
        const canvasCalls = { clearRect: 0, arc: 0, fill: 0, stroke: 0 };
        const fakeCanvas = {
          width: 0, height: 0, clientWidth: 960, clientHeight: 540,
          addEventListener() {},
          getContext() { return fakeCtx; },
        };
        const fakeCtxTarget = { canvas: fakeCanvas };
        const fakeCtx = new Proxy(fakeCtxTarget, {
          get(t, prop) {
            if (prop in t) return t[prop];
            if (prop === 'createLinearGradient' || prop === 'createRadialGradient' || prop === 'createPattern') return () => ({ addColorStop() {} });
            if (prop === 'measureText') return () => ({ width: 12 });
            if (prop === 'clearRect') return () => { canvasCalls.clearRect += 1; };
            if (prop === 'arc' || prop === 'ellipse') return () => { canvasCalls.arc += 1; };
            if (prop === 'fill' || prop === 'fillRect' || prop === 'fillText') return () => { canvasCalls.fill += 1; };
            if (prop === 'stroke' || prop === 'strokeRect' || prop === 'strokeText') return () => { canvasCalls.stroke += 1; };
            return () => {};
          },
          set(t, prop, v) { t[prop] = v; return true; },
        });
        const fxLayers = [];
        const lsRoot = {
          attrs: {},
          style: {
            setProperty(k, v) { lsStyle[k] = v; },
            removeProperty(k) { delete lsStyle[k]; },
            getPropertyValue(k) { return lsStyle[k] || ''; },
          },
          setAttribute(k, v) { this.attrs[k] = v; },
          getAttribute(k) { return this.attrs[k] || ''; },
          removeAttribute(k) { delete this.attrs[k]; },
          appendChild(el) { fxLayers.push(el); el.parentNode = this; },
          removeChild(el) { const i = fxLayers.indexOf(el); if (i >= 0) fxLayers.splice(i, 1); el.parentNode = null; },
          querySelector(sel) {
            if (sel === '.fs-back') return fxLayers.find((x) => String(x.className || '').includes('fs-back')) || null;
            if (sel === '.fs-front') return fxLayers.find((x) => String(x.className || '').includes('fs-front')) || null;
            if (sel === '.fx-canvas') return fxLayers.some((x) => String(x.className || '').includes('fs-front')) ? fakeCanvas : null;
            if (sel === '.fs-fx') return fxLayers[0] || null;
            return null;
          },
          querySelectorAll(sel) { return sel === '.fs-fx' ? fxLayers.slice() : []; },
        };
        const htmlEl = {
          attrs: {},
          setAttribute(k, v) { this.attrs[k] = v; },
          removeAttribute(k) { delete this.attrs[k]; },
        };
        const fakePlayerStore = {
          isPlaying: false,
          audioEnergy: 0,
          audioSpectrum: Array.from({ length: 16 }, () => 0),
        };
        const fakeAppEl = {
          __vue_app__: {
            config: { globalProperties: { $pinia: { _s: new Map([['player', fakePlayerStore]]) } } },
          },
        };
        const clockDoc = {
          head: {
            children: styleChildren,
            appendChild(el) { styleChildren.push(el); el.parentNode = this; },
            removeChild(el) { const i = styleChildren.indexOf(el); if (i >= 0) styleChildren.splice(i, 1); el.parentNode = null; },
          },
          documentElement: htmlEl,
          addEventListener() {},
          removeEventListener() {},
          getElementById(id) { return styleChildren.find((x) => x.id === id) || null; },
          querySelector(sel) {
            if (sel === '[data-orientation-stage]') return stageEl;
            if (sel === '.ls-root') return lsRoot;
            if (sel === '#app') return fakeAppEl;
            return null;
          },
          createElement(tag) {
            if (tag === 'style') return { id: '', textContent: '', parentNode: null };
            return {
              tagName: String(tag || 'div').toUpperCase(), className: '', attrs: {}, innerHTML: '', parentNode: null,
              setAttribute(k, v) { this.attrs[k] = v; },
              getAttribute(k) { return this.attrs[k] || ''; },
              querySelector(sel) {
                if (sel === '.fx-canvas' && String(this.className || '').includes('fs-front')) return fakeCanvas;
                return null;
              },
            };
          },
        };
        const prevRaf = globalThis.requestAnimationFrame;
        const prevCancelRaf = globalThis.cancelAnimationFrame;
        let rafCb = null;
        globalThis.requestAnimationFrame = (cb) => { rafCb = cb; return 1; };
        globalThis.cancelAnimationFrame = () => { rafCb = null; };
        globalThis.document = clockDoc;
        globalThis.window = globalThis;
        try {
          const clockCtx = makeCtx();
          clockCtx.store.set('folia.prefs.v9', JSON.stringify({ selectedSkin: 'midnight-jazz', defaultStage: 'skin-midnight-jazz', activeUiTab: 'landscape' }));
          clockCtx.playerState.current = { id: 'clock-persist', title: '时钟持久测试', artist: '测试歌手' };
          const clockPlugin = loadPlugin(code, clockCtx.ctx);
          await clockPlugin.setup(clockCtx.ctx);
          assert.ok(clockCtx.uiStageCalls.set.includes('clock'), `${TAG}：黑胶时钟皮肤同步写入宿主默认横屏模式 clock`);
          assert.ok(styleChildren.length === 1 && styleChildren[0].textContent.includes('html[data-folia-skin="midnight-jazz"]') && styleChildren[0].textContent.includes('.ls-root'), `${TAG}：向宿主注入皮肤独立主题层与动效 CSS`);
          const themeCss = styleChildren[0].textContent;
          assert.ok(!themeCss.includes('舞台动效系统 v3.6.9') && !themeCss.includes('@keyframes') && !themeCss.includes('animation:') && !themeCss.includes('.fx-shapes') && !themeCss.includes('.fx-floor-eq'), `${TAG}：旧版 DOM/CSS 动画与共享模板全部删除`);
          assert.ok(themeCss.includes('舞台动效系统 v3.7.6') && themeCss.includes('.fs-front .fx-canvas') && themeCss.includes('mix-blend-mode: screen'), `${TAG}：改为全屏 Canvas 场景渲染层`);
          assert.ok(code.includes('const FOLIA_SCENES') && code.includes('function foliaFxHtml') && code.includes('function drawFoliaFx') && code.includes('FOLIA_SCENES[skinId]') && code.includes('scene(ctx, audio)'), `${TAG}：每套舞台调用独立场景函数绘制`);
          assert.ok(!code.includes('updateFoliaMotion') && !code.includes('fxMotifsCache'), `${TAG}：旧逐帧 DOM 动画系统已移除`);
          const sceneKeys = [...code.matchAll(/^  '([a-z0-9-]+)': \(ctx, A\) => \{$/gm)].map((m) => m[1]);
          const uniqueSceneKeys = Array.from(new Set(sceneKeys));
          assert.strictEqual(uniqueSceneKeys.length, 40, `${TAG}：40 套特效舞台各有独立 Canvas 场景函数（${uniqueSceneKeys.length}/40）`);
          assert.ok(SKIN_IDS.every((id) => uniqueSceneKeys.includes(id)), `${TAG}：40 个舞台 id 与 40 个场景函数一一对应，无重复无遗漏`);
          assert.ok(!uniqueSceneKeys.includes('default') && code.includes('if (isPlainStage(skin))') && code.includes('removeFxLayer(root)'), `${TAG}：默认分类原生舞台不加载 Canvas 场景`);
          assert.ok(themeCss.includes('html[data-folia-skin] .ls-root .ls-stage-layer { z-index: 2; }') && themeCss.includes('.fs-back { z-index: 1; }') && themeCss.includes('.fs-front { z-index: 40; }'), `${TAG}：独立 FX 层分为背景动效层与顶层星尘光束层`);
          assert.ok(themeCss.includes('.fx-canvas') && themeCss.includes('.fx-atmo') && code.includes('clientWidth || winW') && code.includes('devicePixelRatio'), `${TAG}：Canvas 全屏自适应尺寸与 DPR 缩放`);
          assert.ok(code.includes('audioEnergy') && code.includes('audioSpectrum') && !code.includes('RHYTHM_BPM'), `${TAG}：读取宿主真实 audioEnergy/audioSpectrum，移除固定 BPM 假节拍`);
          const skinIds = ['prism-stage','velvet-dawn','noir-frame','glass-orbit','mono-editorial','karaoke-bloom','focus-pod','midnight-jazz','pixel-arcade','paper-bloom','hologram-radio','amber-hifi','cassette-rewind','aurora-screening'];
          assert.ok(code.includes('--fs-b${i}') && code.includes('fxBands') && code.includes('lowBand') && code.includes('midBand') && code.includes('highBand'), `${TAG}：16 段频谱逐帧平滑并分发至各场景`);
          assert.ok(code.includes("skin.id === 'default'") && code.includes('isPlainStage') && code.includes('removeFxLayer(root)'), `${TAG}：默认舞台与原生效果跳过 FX 层并清理皮肤主题 / 律动变量`);
          assert.ok(code.includes('visual.reactive !== false'), `${TAG}：音频驱动循环对所有特效舞台启用`);
          assert.ok(themeCss.includes('html[data-folia-picking="1"] .ls-root { visibility: hidden !important; }'), `${TAG}：打开皮肤画廊时冻结并隐藏底层舞台动画`);
          assert.ok(!code.includes('backdrop-filter:') && !code.includes('-webkit-backdrop-filter') && code.includes('contain: paint') && !code.includes('content-visibility: auto'), `${TAG}：画廊移除 backdrop-filter，卡片取消固定 content-visibility 裁切避免文字被遮挡`);
          assert.ok(code.includes('pickerArtCache') && code.includes('updatePickerCategory') && code.includes("pickerArtCache[id] = skinArtSvg(skin)"), `${TAG}：舞台卡面 SVG 字符串缓存复用且切换分类只更新卡片网格`);
          assert.strictEqual(htmlEl.attrs['data-folia-skin'], 'midnight-jazz', `${TAG}：页面根节点写入当前皮肤主题标记`);
          assert.strictEqual(lsRoot.attrs['data-folia-skin'], 'midnight-jazz', `${TAG}：横屏舞台根节点写入当前皮肤主题标记`);
          assert.strictEqual(lsRoot.attrs['data-folia-playing'], '0', `${TAG}：暂停状态背景动效冻结`);
          clockCtx.playerState.playing = true;
          fakePlayerStore.isPlaying = true;
          fakePlayerStore.audioEnergy = 0.72;
          fakePlayerStore.audioSpectrum = Array.from({ length: 16 }, (_, i) => 0.25 + (i % 4) * 0.16);
          await new Promise((r) => setTimeout(r, 320));
          assert.strictEqual(lsRoot.attrs['data-folia-playing'], '1', `${TAG}：播放时律动舞台进入动态背景状态`);
          assert.ok(typeof rafCb === 'function', `${TAG}：播放时启动音频分析动画循环`);
          let fakeNow = performance.now();
          for (let i = 0; i < 12; i += 1) {
            fakeNow += 40;
            if (typeof rafCb === 'function') await rafCb(fakeNow);
          }
          assert.ok(canvasCalls.clearRect >= 8 && canvasCalls.fill > 0, `${TAG}：真实音频循环逐帧重绘 Canvas 场景（${canvasCalls.clearRect} 帧）`);
          assert.ok(fxLayers.length === 2 && fakeCanvas.width > 0 && fakeCanvas.height > 0, `${TAG}：FX 层与全屏 Canvas 正常创建并初始化像素尺寸`);
          assert.ok(code.includes('smoothEnergy') && code.includes('bassSlow') && code.includes('lastBeatAt') && code.includes('prevEnergy = energyRaw'), `${TAG}：真实响度 / 频谱通量 / 低频鼓点检测状态完整（修复 prevEnergy 未更新）`);
          assert.ok(code.includes('beatSkin === skinId && beatRoot === root') && code.includes('liveSkin !== beatSkin') && code.includes('FOLIA_SCENES[liveSkin]'), `${TAG}：切皮肤 / 重建舞台根时重启并切换场景，旧循环不再串画`);
          assert.ok(code.includes('errorFrames <= 12') && code.includes('contextlost') && code.includes('contextrestored') && code.includes('ResizeObserver') && code.includes('maxPixels'), `${TAG}：异常自动续帧 / 上下文丢失恢复 / ResizeObserver 与像素上限性能保护`);
          assert.ok(code.includes('captureStream') && code.includes('createMediaStreamSource') && code.includes('readMediaSpectrum'), `${TAG}：频谱缺失时尝试 DOM 媒体 captureStream + WebAudio 实时分析`);
          assert.ok(code.includes('readLyricFeatures') && code.includes('climaxRange') && code.includes('getInterpolatedTimeMs') && code.includes('wordHit') && code.includes('lineHit') && code.includes('chorusEnv'), `${TAG}：无频谱时读取歌词逐字/逐行时间戳、副歌高潮区间与插值播放进度构造旋律包络`);
          assert.ok(code.includes('bandsTarget') && code.includes('melodyFlow') && code.includes('melodyRaw') && code.includes("const sourceMode = hasSpectrum ? 'spectrum'"), `${TAG}：无频谱时生成 16 段动态频带目标并输出旋律/音高特征`);
          assert.ok(code.includes('fxRenderScale') && code.includes('fxDisplayHz') && code.includes('fxFrameMsAvg') && code.includes('budgetMs') && code.includes('fxFrame.q = fxRenderScale') && code.includes('audio.q = st.scale || 1') && code.includes('audio.hz = frame.hz || 60'), `${TAG}：120Hz 高刷引擎按真实帧间隔估算刷新率并动态调整 Canvas 内部渲染倍率`);
          assert.ok(code.includes('fxBandsTarget') && code.includes('fxFrame.spectrum = spectrum') && code.includes("if ((frameCounter & 3) === 0)") && code.includes('FOLIA_RGB_CACHE') && code.includes('const alpha = Math.round'), `${TAG}：120Hz 优化：复用 frame/频带数组、降频写调试快照、缓存颜色解析与 Canvas 引用`);
          assert.ok(themeCss.includes('--fs-song-a') && themeCss.includes('--fs-song-cover') && themeCss.includes('fx-song-cover') && themeCss.includes('data-folia-song-cover="1"'), `${TAG}：舞台背景接入歌曲主题色渐变光晕与封面模糊兜底层`);
          assert.ok(code.includes('resolveSongCoverUrl') && code.includes('paletteFromImageElement') && code.includes('syncSongPalette') && code.includes('getSongCanvasColors') && code.includes('songPaletteCache'), `${TAG}：从宿主 store / 当前曲目 / 舞台封面图解析当前歌曲封面并提取主题配色（带缓存）`);
          assert.ok(code.includes('audio.song = sc ? sc.song : null') && code.includes('audio.a = sc ? sc.accent :') && code.includes('audio.c = sc ? sc.covers :'), `${TAG}：Canvas 场景强调色与封面配色跟随当前歌曲主题色，回退皮肤原色`);
          assert.ok(code.includes('const audio = fxAudio') && code.includes('const audioStateBuf') && code.includes('lyricFeaturesBuf') && code.includes('hostSpectrumBuf') && code.includes('mediaSpectrumBuf'), `${TAG}：流畅度优化：复用场景音频 / 音频状态 / 歌词特征 / 频谱缓冲对象，减少 120Hz 分配与 GC`);
          assert.ok(code.includes('document.hidden') && code.includes('scheduleNext();\n            return;'), `${TAG}：后台 / 熄屏时跳过 Canvas 逐帧重绘，回前台自动恢复`);
          assert.ok(code.includes('if (liveRoot) syncSongPalette(liveRoot, true)'), `${TAG}：onTrackChange 切歌立即重新读取当前歌曲主题色`);
          assert.ok(code.includes('ownerRoot: root') && code.includes('fxCanvasState.ownerRoot === root') && code.includes('maxPixels = 1800000'), `${TAG}：每帧不再 querySelector 并提升像素上限配合高刷`);
          assert.ok(code.includes('scrollPickerToSelected') && code.includes("card.classList.add('located')") && code.includes('card.scrollIntoView') && code.includes('scroll-margin: 28px') && code.includes('.card.located .thumb'), `${TAG}：重新打开画廊自动滚动定位并高亮上次选中的舞台卡片`);
          assert.ok(String(code).includes('scrollPickerToSelected(resolveSkinState(prefs).id)'), `${TAG}：openPicker 渲染后调用定位逻辑`);
          // 律动类 5 套皮肤加入旋律/逐字驱动的动态元素
          assert.ok(code.includes('A.melody * 0.16 + A.wordHit * 0.10') && code.includes('中央随逐字节拍扩散的声波环'), `${TAG}：流光 K 歌加入旋律光晕与逐字声波环`);
          assert.ok(code.includes('三道旋律轨道弧') && code.includes('A.t * (0.55 + A.melody * 0.55)'), `${TAG}：专注舱加入旋律轨道弧`);
          assert.ok(code.includes('摇摆聚光灯') && code.includes('舞台中央的爵士光晕'), `${TAG}：午夜爵士加入摇摆聚光与光晕光圈`);
          assert.ok(code.includes('旋律月晕环') && code.includes('一颗流星沿轨道掠过'), `${TAG}：月相表盘加入旋律月晕环与逐字流星`);
          assert.ok(code.includes('多重涟漪') && code.includes('waveSpeed = 0.55 + layer * 0.28 + A.melody * 0.55'), `${TAG}：潮汐时钟加入旋律浪速与多重节拍涟漪`);
          assert.ok(!code.includes('rootNow.style.setProperty') && !code.includes("root.style.setProperty('--fs-b' + i"), `${TAG}：停止逐帧写 23 个 CSS 变量，消除样式重算抖动`);
          assert.ok(!code.includes("FOLIA_SCENES['prism-stage']") || code.includes('const scene = FOLIA_SCENES[skinId]'), `${TAG}：未匹配皮肤不再回退成棱镜场景`);
          // v3.7.2：模拟无频谱平台（Android / Web 常量能量）：宿主不给 spectrum 时由歌词逐字 + 副歌区间 + 播放进度驱动
          fakePlayerStore.audioSpectrum = Array.from({ length: 16 }, () => 0);
          fakePlayerStore.currentTimeMs = 42000;
          fakePlayerStore.durationMs = 200000;
          fakePlayerStore.climaxRange = { startMs: 40000, endMs: 60000 };
          fakePlayerStore.lyrics = { lines: [{ startMs: 41700, endMs: 43000, text: '律动测试', words: [{ startMs: 41700, endMs: 42000, word: '律' }, { startMs: 42000, endMs: 42500, word: '动' }] }] };
          await new Promise((r) => setTimeout(r, 340));
          assert.ok(typeof rafCb === 'function', `${TAG}：无频谱时循环仍正常启动`);
          for (let i = 0; i < 16; i += 1) {
            fakeNow += 40;
            if (typeof rafCb === 'function') await rafCb(fakeNow);
          }
          const fx = lsRoot.__foliaFxState || {};
          assert.strictEqual(fx.source, 'lyric', `${TAG}：无频谱时切换为歌词旋律驱动源（${fx.source}）`);
          assert.ok(fx.melody > 0.2 && fx.wordHit > 0.5 && fx.pulse > 0.3, `${TAG}：歌词逐字触发脉冲与旋律强度（melody=${fx.melody && fx.melody.toFixed(2)}, word=${fx.wordHit && fx.wordHit.toFixed(2)}, pulse=${fx.pulse && fx.pulse.toFixed(2)}）`);
          assert.ok(Array.isArray(fx.bands) && fx.bands.some((v) => v > 0.05), `${TAG}：无频谱时仍有非零 16 段律动频带`);
          const framesBefore = canvasCalls.clearRect;
          for (let i = 0; i < 6; i += 1) { fakeNow += 40; if (typeof rafCb === 'function') await rafCb(fakeNow); }
          assert.ok(canvasCalls.clearRect > framesBefore, `${TAG}：无频谱歌词驱动下持续逐帧重绘舞台 Canvas`);
          clockCtx.playerState.current = { id: 'song-theme-test', title: '主题色测试', artist: '测试歌手', coverUrl: 'https://example.invalid/cover.jpg' };
          await new Promise((r) => setTimeout(r, 420));
          assert.ok(String(lsStyle['--fs-song-cover'] || '').includes('https://example.invalid/cover.jpg') && lsRoot.attrs['data-folia-song-cover'] === '1', `${TAG}：封面取色不可用时回退真实封面模糊底图并随当前歌曲更新`);
          await clockCtx.getPanel().onAction('selectSkinStage', { id: 'default' });
          assert.strictEqual(JSON.parse(clockCtx.store.get('folia.prefs.v9')).selectedSkin, 'default', `${TAG}：浮层/面板选择默认舞台写入持久化`);
          assert.ok(!('data-folia-skin' in htmlEl.attrs) && !('data-folia-skin' in lsRoot.attrs), `${TAG}：默认舞台移除页面与舞台根节点的皮肤主题标记，完全恢复宿主原生界面`);
          assert.ok(!('data-folia-playing' in lsRoot.attrs) && lsStyle['--fs-energy'] === undefined && lsStyle['--fs-song-cover'] === undefined && !('data-folia-song-cover' in lsRoot.attrs) && fxLayers.length === 0, `${TAG}：默认舞台移除 FX 层、歌曲主题色变量且不加载任何律动变量与播放动效`);
          assert.strictEqual(clockCtx.stages[0].id, 'skin-default', `${TAG}：默认舞台注册排首位且使用宿主原生 studio 引擎`);
          assert.ok(clockCtx.uiStageCalls.preview.includes('clock'), `${TAG}：切换前退出横屏再进入处于 studio 时自动恢复所选黑胶时钟舞台`);
          if (globalThis.window.__meluneFoliaSkinPicker_v1__ && typeof globalThis.window.__meluneFoliaSkinPicker_v1__.cleanup === 'function') {
            globalThis.window.__meluneFoliaSkinPicker_v1__.cleanup();
          }
          assert.strictEqual(styleChildren.length, 0, `${TAG}：清理时移除主题层样式与观察器`);
          assert.ok(!('data-folia-skin' in htmlEl.attrs), `${TAG}：清理时移除页面皮肤主题标记`);
        } finally {
          if (prevRaf === undefined) delete globalThis.requestAnimationFrame; else globalThis.requestAnimationFrame = prevRaf;
          if (prevCancelRaf === undefined) delete globalThis.cancelAnimationFrame; else globalThis.cancelAnimationFrame = prevCancelRaf;
          if (prevDoc2 === undefined) delete globalThis.document; else globalThis.document = prevDoc2;
          if (prevWin2 === undefined) delete globalThis.window; else globalThis.window = prevWin2;
        }
      }

      // 权限兜底：旧宿主/未授权时访问 ctx.player.onTrackChange 会抛错，setup 不得因此整体失败
      const denied = makeCtx();
      denied.ctx.player = {
        getCurrentTrack: () => { throw new Error('插件「melune-folia」未获得权限：player.control'); },
        onTrackChange: () => { throw new Error('插件「melune-folia」未获得权限：player.control'); },
      };
      const deniedPlugin = loadPlugin(code, denied.ctx);
      await deniedPlugin.setup(denied.ctx);
      assert.strictEqual(denied.stages.length, 44, `${TAG}：player.control 被拒时仍正常注册 44 个舞台，插件不被卸载`);
      assert.ok(denied.logs.some(([lvl, msg]) => lvl === 'warn' && String(msg).includes('player.control')), `${TAG}：跳过播放钩子时写入 warn 日志而非抛出未捕获异常`);
      assert.ok(denied.getPanel().render().sections.length > 0, `${TAG}：播放桥接被拒时设置面板仍可打开`);
      ok('镜面画廊 v3.7.6：当前歌曲封面主题色渲染舞台背景与场景 / 封面模糊兜底 / 音频与场景对象复用降 GC / 后台暂停重绘 / 四分类各10套 / 40套独立场景 / 120Hz高刷');
      continue;
    }

    if (manifest.id === 'melune-smart-unblock') {
      assert.strictEqual(manifest.name, '解灰引擎', '解灰 v2.1.2：改名「解灰引擎」');
      assert.strictEqual(manifest.version, '2.1.2', '解灰 v2.1.2：版本号正确');
      const seg = panel.render().sections.flatMap((s) => s.blocks).find((b) => b.type === 'segmented');
      assert.deepStrictEqual(seg.options.map((o) => o.label), ['引擎', '通道', '记录', '系统', '关于'], '解灰 v2.1.2：五类分段页签齐全');
      for (const tab of ['engine', 'channels', 'history', 'system', 'about']) {
        await panel.onAction('switch_tab', { id: 'unblockPanelTab', value: tab });
        validateView(panel.render(), manifest.id);
      }
      await panel.onAction('switch_tab', { id: 'unblockPanelTab', value: 'channels' });
      await panel.onAction('toggle_channel', { key: 'kuwo' });
      assert.strictEqual(JSON.parse(ctx.store.get('config.v4')).channels.kuwo, false, '解灰 v2.1.2：通道开关写入 config.v4');
      await panel.onAction('toggle_channel', { key: 'kuwo' });
      await panel.onAction('save_blocklist', { value: '铃声, 广播剧' });
      assert.strictEqual(JSON.parse(ctx.store.get('config.v4')).blockedWords, '铃声, 广播剧', '解灰 v2.1.2：自定义屏蔽词写入配置');
      await panel.onAction('save_custom_api', { value: 'https://api.example.com/match' });
      assert.strictEqual(JSON.parse(ctx.store.get('config.v4')).customApiBase, 'https://api.example.com/match', '解灰 v2.1.2：自建接口写入配置');
      await panel.onAction('save_custom_api', { value: '' });
      await panel.onAction('save_blocklist', { value: '' });
      await panel.onAction('toggle_auto', {});
      assert.strictEqual(JSON.parse(ctx.store.get('config.v4')).autoFallback, false, '解灰 v2.1.2：自动解灰开关持久化');
      await panel.onAction('toggle_auto', {});
      const resolver = getAudioResolver();
      assert.ok(resolver && String(resolver.label).includes('2.1.2'), '解灰 v2.1.2：注册解析器且标注新版本');
      // 候选匹配回归：伪原唱/错歌手必须被过滤，真原唱保留
      const savedGetText = ctx.http.getText;
      const savedGetJson = ctx.http.getJson;
      const savedSearch = ctx.kugou.searchSongs;
      ctx.kugou.searchSongs = async () => ({ songs: [], total: 0 });
      ctx.http.getJson = async () => ({});
      ctx.http.getText = async () => ({
        status: 200,
        body: JSON.stringify({
          abslist: [
            { MUSICRID: 'MUSIC_1', SONGNAME: '晴天 (原唱 周杰伦)', ARTIST: 'RyaVocal', ALBUM: '测试', DURATION: 270 },
            { MUSICRID: 'MUSIC_2', SONGNAME: '晴天', ARTIST: '周杰伦', ALBUM: '叶惠美', DURATION: 269 },
          ],
        }),
      });
      const testSong = { id: 't1', hash: 'h1', title: '晴天', artist: '周杰伦', album: '叶惠美', duration: 269 };
      const cands = await resolver.searchCandidates(testSong, '320');
      assert.strictEqual(cands.length, 1, '解灰 v2.1.2：伪原唱候选被过滤');
      assert.strictEqual(cands[0].artist, '周杰伦', '解灰 v2.1.2：真实原唱候选保留');
      // 历史记录与面板展示
      const oldPeer = ctx.audio.resolveFromInstalledSources;
      ctx.audio.resolveFromInstalledSources = async () => ({ url: 'https://mock.local/audio.mp3', quality: '320', sourceTag: '测试音源', headers: {} });
      const fb = await resolver.resolveFallback(testSong, '320');
      assert.ok(fb && fb.url === 'https://mock.local/audio.mp3', '解灰 v2.1.2：已装音源联动可用');
      await panel.onAction('switch_tab', { id: 'unblockPanelTab', value: 'history' });
      const histView = panel.render();
      assert.ok(JSON.stringify(histView).includes('测试音源') && JSON.stringify(histView).includes('晴天'), '解灰 v2.1.2：解灰记录写入最近结果');
      await panel.onAction('clear_history', {});
      assert.strictEqual(JSON.parse(ctx.store.get('history.v1')).length, 0, '解灰 v2.1.2：清空记录生效');
      ctx.http.getText = savedGetText;
      ctx.http.getJson = savedGetJson;
      ctx.kugou.searchSongs = savedSearch;
      ctx.audio.resolveFromInstalledSources = oldPeer;
      await panel.onAction('reset_config', {});
      ok('解灰引擎 v2.1.2：五类页签 · 修复 B站/咪咕/网易云与伪原唱 · 搜索缓存 · 解灰记录 · 自定义屏蔽词 · 重置配置');
      continue;
    }

    if (manifest.id === 'melune-team-vip') {
      assert.strictEqual(manifest.name, '车队管家', '车队管家 v1.2.3：改名成功');
      assert.strictEqual(manifest.version, '1.2.3', '车队管家 v1.2.3：版本号正确');
      assert.ok(code.includes('https://echoteam.oneday.vip'), '车队管家 v1.2.3：切换到新版社区码池');
      const account = { userid: '20001', nickname: '车队测试', isVip: true };
      kugouState.account = account;
      kugouState.accounts = [account];
      kugouState.routeHandler = (route) => {
        if (route === '/team/period/info') {
          return {
            status: 200,
            body: {
              status: 1,
              error_code: 0,
              data: { current_period_info: { id: 288, name: '第288期', start_time: '2026-12-30', end_time: '2027-01-05', status: 0, team_member_count: 3 } },
            },
          };
        }
        if (route === '/team/my/info') {
          return {
            status: 200,
            body: {
              status: 1,
              error_code: 0,
              data: {
                my_create_team_list: [{ team_code: 'ABCD12', member_count: 1, captain: '20001', member_list: [{ userid: '20001', nick_name: '车队测试', role: 1 }] }],
                my_join_team_list: [],
              },
            },
          };
        }
        return { status: 200, body: { status: 1, error_code: 0, data: {} } };
      };
      ctx.http.postJson = async (url) => {
        if (String(url).includes('/v2/snapshot')) return { status: 200, json: { ok: true, token: 'mock-token' }, body: '{"ok":true}' };
        if (String(url).includes('/v2/join')) return { status: 200, json: { reason: 'pool_empty' }, body: '{"reason":"pool_empty"}' };
        return { status: 200, json: {}, body: '{}' };
      };
      const seg = panel.render().sections.flatMap((s) => s.blocks).find((b) => b.type === 'segmented');
      assert.deepStrictEqual(seg.options.map((o) => o.label), ['状态', '队伍', '设置', '记录', '关于'], '车队管家 v1.2.3：五类分段页签齐全');
      await panel.onAction('run_now', {});
      const statusView = panel.render();
      validateView(statusView, manifest.id);
      assert.ok(JSON.stringify(statusView).includes('第288期') && JSON.stringify(statusView).includes('1/3'), '车队管家 v1.2.3：自动刷新同步期次与队伍人数');
      await panel.onAction('switch_tab', { id: 'teamPanelTab', value: 'teams' });
      const teamsView = panel.render();
      assert.ok(JSON.stringify(teamsView).includes('ABCD12'), '车队管家 v1.2.3：队伍页展示队伍码');
      await panel.onAction('share_team', {});
      assert.ok(toasts.some((t) => t.includes('已复制邀请文案')), '车队管家 v1.2.3：邀请文案复制可用');
      for (const tab of ['settings', 'logs', 'about']) {
        await panel.onAction('switch_tab', { id: 'teamPanelTab', value: tab });
        validateView(panel.render(), manifest.id);
      }
      await panel.onAction('switch_tab', { id: 'teamPanelTab', value: 'settings' });
      await panel.onAction('reset_pool_identity', {});
      assert.ok(toasts.some((t) => t.includes('重置') || t.includes('码池')), '车队管家 v1.2.3：重置码池身份入口可用');
      ok('车队管家 v1.2.3：五类页签 · 新码池地址 · 自动建队/快照 · 邀请文案复制 · 码池身份重置');
      continue;
    }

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
      assert.strictEqual(played[0].length, 120, '曲风电台 1.1.2：熟悉模式下首次队列满 120 首');
      // v1.1.5：严格过滤伴奏 / 消音 / 铃声 / DJ 改版 / 灰歌 / 异常时长 / 无关结果
      const allQueued = played.flat();
      assert.ok(!allQueued.some((s) => /(伴奏|消音|铃声|片段|翻唱|DJ版|串烧)/i.test(String(s.title || ''))), '曲风电台 1.1.5：队列不含伴奏 / 消音 / 铃声 / 翻唱 / DJ 改版 / 串烧');
      assert.ok(!allQueued.some((s) => s.isGray === true), '曲风电台 1.1.5：队列过滤灰歌');
      assert.ok(!allQueued.some((s) => Number(s.duration || 0) < 60), '曲风电台 1.1.5：队列过滤异常短时长');
      assert.ok(!allQueued.some((s) => String(s.artist || '') === '无关歌手'), '曲风电台 1.1.5：严格匹配歌手 / 主题，不混入无关搜索结果');
      assert.ok(queries.some((q) => q === '周杰伦'), '曲风电台 1.1.5：国风频道使用精选歌手池（周杰伦）检索');
      assert.ok(code.includes('queryMatchesSong') && code.includes('isBadQualitySong') && code.includes('interleaveBuckets'), '曲风电台 1.1.5：严格匹配 / 质量过滤 / 歌手桶交错逻辑在位');
      assert.ok(code.includes('NET_QUERIES') && code.includes('scoreCuratedMatch') && code.includes('buildCuratedSongs') && code.includes('LIVE_INSTANCE_KEY'), '曲风电台 1.2.0：热门歌单精选池 / 严格歌名歌手匹配 / 全局实例热更新注册表在位');
      // v1.1.2：播放中切换模式必须立刻按新模式重建队列并换歌
      const firstHashesBeforeSwitch = played[0].map((s) => s.hash);
      await panel.onAction('switchMode', { value: 'fresh' });
      const freshQueue = played[played.length - 1];
      assert.strictEqual(freshQueue.length, 120, '曲风电台 1.1.2：切到新鲜模式后立即重新开播 120 首');
      assert.notStrictEqual(freshQueue[0].hash, firstHashesBeforeSwitch[0], '曲风电台 1.1.2：切换模式后第一首换歌');
      assert.ok(!freshQueue.slice(0, 10).some((s) => firstHashesBeforeSwitch.includes(s.hash)), '曲风电台 1.1.2：新鲜模式优先深页新歌，不与熟悉模式开头重合');
      await panel.onAction('switchMode', { value: 'default' });
      const defaultQueue = played[played.length - 1];
      assert.strictEqual(defaultQueue.length, 120, '曲风电台 1.1.2：切到默认模式后立即重新开播 120 首');
      assert.notStrictEqual(defaultQueue[0].hash, freshQueue[0].hash, '曲风电台 1.1.2：默认与新鲜模式选曲集合不同');
      // 切回熟悉模式，方便后续断言面板状态
      await panel.onAction('switchMode', { value: 'familiar' });
      const radioView = panel.render();
      const radioGrids = radioView.sections.flatMap((s) => s.blocks).filter((b) => b.type === 'media-grid');
      assert.ok(radioGrids.length >= 1 && radioGrids.every((g) => g.columns === 3), '曲风电台 1.2.1：频道列表全部 3 列布局（电脑端不再双列放大）');
      const radioItems = radioGrids.flatMap((b) => b.items);
      const activeItem = radioItems.find((i) => i.id === 'genre-guofeng');
      const idleItem = radioItems.find((i) => i.id === 'genre-chill');
      assert.ok(activeItem && activeItem.badge === '播放中', '曲风电台：选中频道标注播放中');
      assert.ok(queries.some((q) => ['周杰伦', '许嵩', '音阙诗听'].includes(q)), '曲风电台 1.1.5：按频道精选歌手池轮换检索');
      // 选中频道写入本机存储，跨重启记住
      assert.strictEqual(JSON.parse(ctx.store.get('lastGenre')), 'guofeng', '曲风电台：上次选中频道持久化到本机存储');
      // 选中态：近满尺寸圆角裁切图标 + 极窄主题色边框（自测环境强调色回退 #5B8DEF）
      const activeSvg = decodeURIComponent(activeItem.coverUrl);
      assert.ok(activeItem.coverUrl.startsWith('data:image/svg+xml;charset=utf-8,'), '曲风电台 1.5.6：选中频道改为近满尺寸圆角图标 + 极窄主题色边框');
      assert.ok(activeSvg.includes('<linearGradient id="sel"') && activeSvg.includes('fill="url(#sel)"') && activeSvg.includes('<clipPath id="ic"><rect x="1.15" y="1.15" width="21.7" height="21.7" rx="5.5"/>'), '曲风电台 1.5.6：选中态使用圆角裁切与主题色渐变窄边');
      assert.ok(activeItem.coverUrl.includes('5B8DEF') && activeSvg.includes('stroke="#ffffff" stroke-opacity="0.62"'), '曲风电台 1.5.6：窄边跟随宿主强调色并带白色内描边');
      assert.ok(activeSvg.includes('<image href="data:image/png;base64,') && activeSvg.includes('x="1.15" y="1.15" width="21.7" height="21.7"'), '曲风电台 1.5.6：内嵌图标接近满尺寸，不再缩小成小方框');
      assert.ok(!activeSvg.includes('cx="19.4"') && !activeSvg.includes('x="2.9" y="2.9"'), '曲风电台 1.5.6：移除旧版小圆点与缩小内框');
      assert.ok(!activeItem.coverUrl.includes('2E3A52') && !activeItem.coverUrl.includes('33415C'), '曲风电台：不再使用旧深色强调底');
      // 未选中：直接输出内嵌 3D 彩色 PNG，不再重绘单色线条
      assert.ok(idleItem && idleItem.coverUrl.startsWith('data:image/png;base64,'), '曲风电台 1.5.4：未选中频道直接显示彩色 3D 图标');
      assert.ok(idleItem && !idleItem.coverUrl.includes('5B8DEF'), '曲风电台：未选中频道无强调色');
      assert.deepStrictEqual(orderOf(radioView), orderBefore, '曲风电台：选中后频道保持原顺序，不前置');

      // 「换一批」顶部主卡片主操作位 + 面板底部按钮行各一份；数量文案不再写死 300 首
      const hero = radioView.sections.flatMap((s) => s.blocks).find((b) => b.type === 'hero-banner');
      assert.ok(hero && hero.primaryAction && hero.primaryAction.action === 'replayGenre', '曲风电台：顶部主卡片显示换一批操作');
      assert.ok(hero && !/300 首随机/.test(hero.subtitle), '曲风电台：数量文案以曲库实际匹配为准');
      const bottomRow = radioView.sections.flatMap((s) => s.blocks).find((b) => b.type === 'button-row' && b.buttons.some((x) => x.action === 'replayGenre'));
      assert.ok(bottomRow && bottomRow.buttons.some((x) => x.action === 'replayGenre'), '曲风电台：面板底部也有换一批按钮');
      await panel.onAction('replayGenre', { id: 'guofeng' });
      assert.ok(played.length >= 2, '曲风电台：换一批重新送入播放队列');

      // v1.1.3：播到队尾前提前预取下一轮；播完瞬间直接接上下一轮 120 首，不打断、不空等
      const qBefore = played[played.length - 1];
      const lastTrack = qBefore[qBefore.length - 1];
      playerState.current = lastTrack;
      playerState.playing = true;
      trackHandler()(lastTrack);
      await new Promise((r) => setTimeout(r, 120));
      const midTrack = qBefore[Math.floor(qBefore.length / 2)];
      playerState.current = midTrack;
      trackHandler()(midTrack);
      const countBeforeEnd = played.length;
      playerState.current = null;
      playerState.playing = false;
      trackHandler()(null); // 中途瞬态 null 不应触发续播
      await new Promise((r) => setTimeout(r, 150));
      assert.strictEqual(played.length, countBeforeEnd, '曲风电台 1.1.3：队列中途瞬态 null 不误触发换轮，不打断当前歌曲');
      // 回到队尾再触发真正结束
      playerState.current = lastTrack;
      playerState.playing = true;
      trackHandler()(lastTrack);
      await new Promise((r) => setTimeout(r, 90));
      playerState.current = null;
      playerState.playing = false;
      trackHandler()(null);
      await new Promise((r) => setTimeout(r, 200));
      assert.strictEqual(played.length, countBeforeEnd + 1, '曲风电台 1.1.3：120 首播完瞬间消费预取池，无缝续上下一轮 120 首');
      const nextQueue = played[played.length - 1];
      assert.strictEqual(nextQueue.length, 120, '曲风电台 1.1.3：续播的新一轮队列仍满 120 首');
      assert.notStrictEqual(nextQueue[0].hash, lastTrack.hash, '曲风电台 1.1.3：续播从新一轮第一首开始，不重复卡在上一轮');
      assert.ok(JSON.parse(ctx.store.get('round.v1') || '{}').guofeng >= 2, '曲风电台 1.1.3：续播成功后轮次推进并持久化');
      // 新一轮播放中间切歌时绝不能替换队列
      const midNew = nextQueue[10];
      playerState.current = midNew;
      playerState.playing = true;
      trackHandler()(midNew);
      await new Promise((r) => setTimeout(r, 60));
      assert.strictEqual(played.length, countBeforeEnd + 1, '曲风电台 1.1.3：新一轮播放中途不会重复换队列，歌声连续');
      assert.ok(code.includes('ensureTailPrefetch') && code.includes('startFastWatcher') && code.includes('scheduleRetry'), '曲风电台 1.1.3：尾段预取 / 250ms 快检 / 失败重试逻辑在位');

      // v1.1.4：热更新前已把当前频道 / 模式 / 轮次 / 队列写入 session.v2 轻量快照
      assert.strictEqual(manifest.version, '1.5.7', '曲风电台：版本号 1.5.7');
      assert.ok(Array.isArray(manifest.permissions) && manifest.permissions.includes('player.control'), '曲风电台 1.4.0：permissions 正式声明 player.control，宿主运行时才会授予播放控制权限');
      const sessionRaw = ctx.store.get('session.v2');
      assert.ok(sessionRaw, '曲风电台 1.1.4：播放中写入 session.v2 会话快照');
      const sessionSnap = JSON.parse(sessionRaw);
      assert.strictEqual(sessionSnap.genreId, 'guofeng', '曲风电台 1.1.4：会话快照记录当前频道');
      assert.strictEqual(sessionSnap.mode, 'familiar', '曲风电台 1.1.4：会话快照记录当前听歌模式');
      assert.strictEqual(sessionSnap.queue.length, 120, '曲风电台 1.1.4：会话快照保留完整 120 首队列');
      assert.strictEqual(typeof sessionSnap.paused, 'boolean', '曲风电台 1.3.0：会话快照记录播放中 / 已暂停状态');
      assert.strictEqual(typeof sessionSnap.index, 'number', '曲风电台 1.3.0：会话快照记录队列位置');
      // 顶部主卡片副标题显示当前播放分类 + 当前曲目
      const heroBeforeHot = radioView.sections.flatMap((s) => s.blocks).find((b) => b.type === 'hero-banner');
      assert.ok(heroBeforeHot && /分类：国风/.test(heroBeforeHot.subtitle), '曲风电台 1.3.0：顶部副标题显示当前播放分类');
      assert.ok(heroBeforeHot && /正在播放|已暂停/.test(heroBeforeHot.subtitle), '曲风电台 1.3.0：顶部副标题保留播放状态');

      // 模拟热更新：不调用旧 teardown 直接加载新实例，宿主仍在播放上一实例队列里的歌
      const hot = makeCtx();
      for (const [k, v] of ctx.store.entries()) hot.store.set(k, v);
      hot.playerState.current = midNew;
      hot.playerState.playing = true;
      const oldPlayedCount = played.length;
      const pluginHot = loadPlugin(code, hot.ctx);
      await pluginHot.setup(hot.ctx);
      const hotPanel = hot.getPanel();
      const hotView = hotPanel.render();
      const hotBlocks = hotView.sections.flatMap((s) => s.blocks);
      const hotItems = hotBlocks.filter((b) => b.type === 'media-grid').flatMap((b) => b.items);
      const hotActive = hotItems.find((i) => i.id === 'genre-guofeng');
      assert.ok(hotActive && hotActive.badge === '播放中', '曲风电台 1.1.4：热更新后自动恢复「播放中」状态');
      const hotSeg = hotBlocks.find((b) => b.type === 'segmented' && b.id === 'listenMode');
      assert.ok(hotSeg && hotSeg.value === 'familiar', '曲风电台 1.1.4：热更新后自动恢复听歌模式');
      const hotKv = hotBlocks.find((b) => b.type === 'kv-grid');
      assert.ok(hotKv && hotKv.items.some((i) => i.label === '本轮队列' && String(i.value).includes('120 首')), '曲风电台 1.1.4：热更新后恢复本轮 120 首队列');
      const hotHero = hotBlocks.find((b) => b.type === 'hero-banner');
      assert.ok(hotHero && /分类：国风/.test(hotHero.subtitle), '曲风电台 1.3.0：热更新恢复后主卡片仍显示当前分类');
      assert.ok(code.includes('LIVE_INSTANCE_KEY') && code.includes('lifecycle.generation') && code.includes('takeSnapshot'), '曲风电台 1.3.0：全局实例注册表 / 代际校验 / 同步快照移交在位');
      // 旧实例已被全局热更新钩子销毁：旧回调触发 null 也不应该再续播 / 抢占队列
      if (trackHandler()) trackHandler()(null);
      await new Promise((r) => setTimeout(r, 220));
      assert.strictEqual(played.length, oldPlayedCount, '曲风电台 1.1.4：热更新后旧实例回调失效，不再操作播放队列');
      // 旧面板若被宿主缓存，点击操作必须被代际校验拦截，不得写入旧闭包或抢占队列
      await panel.onAction('replayGenre', { id: 'guofeng' });
      assert.strictEqual(played.length, oldPlayedCount, '曲风电台 1.3.0：旧实例面板操作自动失效');
      // 旧 teardown 晚到也不得误杀已接管的新实例
      plugin.teardown();
      // 新实例无需卸载重装即可直接换一批
      await hotPanel.onAction('replayGenre', { id: 'guofeng' });
      assert.strictEqual(hot.played.length, 1, '曲风电台 1.1.4：热更新后新实例可直接换一批，无需卸载重装');
      assert.strictEqual(hot.played[0].length, 120, '曲风电台 1.1.4：热更新后新实例队列仍满 120 首');

      // 连续第二次热更新（仍不调用旧 teardown）：代际号递增，上一新实例也立即失效
      const hot2 = makeCtx();
      for (const [k, v] of hot.store.entries()) hot2.store.set(k, v);
      hot2.playerState.current = hot.playerState.current;
      hot2.playerState.playing = true;
      const hot2Plugin = loadPlugin(code, hot2.ctx);
      await hot2Plugin.setup(hot2.ctx);
      const hot2Panel = hot2.getPanel();
      const hot2View = hot2Panel.render();
      const hot2Blocks = hot2View.sections.flatMap((s) => s.blocks);
      const hot2Items = hot2Blocks.filter((b) => b.type === 'media-grid').flatMap((b) => b.items);
      const hot2Active = hot2Items.find((i) => i.id === 'genre-guofeng');
      assert.ok(hot2Active && hot2Active.badge === '播放中', '曲风电台 1.3.0：连续热更新后仍恢复播放中');
      const hot2Hero = hot2Blocks.find((b) => b.type === 'hero-banner');
      assert.ok(hot2Hero && /正在播放 · 分类：国风/.test(hot2Hero.subtitle), '曲风电台 1.3.0：连续热更新后主卡片显示播放中与分类');
      const hotPlayedBefore = hot.played.length;
      hot.trackHandler()(null);
      await new Promise((r) => setTimeout(r, 220));
      assert.strictEqual(hot.played.length, hotPlayedBefore, '曲风电台 1.3.0：连续热更新后上一实例回调不再抢占队列');
      assert.ok(hot.store.has('session.v2'), '曲风电台 1.3.0：上一实例残留回调不会误清空会话快照');

      // 留一份 hot2 的快照副本，后面用于验证「暂停态 + 宿主无当前曲目」的恢复路径
      await new Promise((r) => setTimeout(r, 30));
      const hot2StoreCopy = new Map(hot2.store);
      const pauseSnap = JSON.parse(hot2StoreCopy.get('session.v2'));
      pauseSnap.paused = true;
      pauseSnap.index = 5;
      pauseSnap.nowPlaying = '暂停恢复测试曲';
      const pausedStoreMap = new Map(hot2StoreCopy);
      pausedStoreMap.set('session.v2', JSON.stringify(pauseSnap));

      // 模拟宿主真实热更新顺序：先 unload 调旧 teardown，再加载新实例；且故意去掉存储里的 session.v2，
      // 验证同步交接槽在 teardown 先行时仍能无损移交会话，而不是依赖可能竞态的异步落盘
      const hostReload = makeCtx();
      for (const [k, v] of hot2StoreCopy.entries()) {
        if (k !== 'session.v2') hostReload.store.set(k, v);
      }
      hostReload.playerState.current = hot2.playerState.current;
      hostReload.playerState.playing = true;
      hot2Plugin.teardown();
      const hostReloadPlugin = loadPlugin(code, hostReload.ctx);
      await hostReloadPlugin.setup(hostReload.ctx);
      const hostReloadPanel = hostReload.getPanel();
      const hostReloadBlocks = hostReloadPanel.render().sections.flatMap((s) => s.blocks);
      const hostReloadItems = hostReloadBlocks.filter((b) => b.type === 'media-grid').flatMap((b) => b.items);
      const hostReloadActive = hostReloadItems.find((i) => i.id === 'genre-guofeng');
      assert.ok(hostReloadActive && hostReloadActive.badge === '播放中', '曲风电台 1.3.0：teardown 先行时也通过交接槽恢复播放中');
      const hostReloadHero = hostReloadBlocks.find((b) => b.type === 'hero-banner');
      assert.ok(hostReloadHero && /正在播放 · 分类：国风/.test(hostReloadHero.subtitle), '曲风电台 1.3.0：teardown 先行恢复后主卡片显示播放中与分类');
      const hostReloadKv = hostReloadBlocks.find((b) => b.type === 'kv-grid');
      assert.ok(hostReloadKv && hostReloadKv.items.some((i) => i.label === '本轮队列' && String(i.value).includes('120 首')), '曲风电台 1.3.0：teardown 先行恢复后队列仍为 120 首');

      // 切到外部曲目：清除「播放中」徽标并保留上次频道的记忆高亮
      hostReload.playerState.current = { hash: 'external-999', title: '外部歌曲' };
      hostReload.trackHandler()({ hash: 'external-999', title: '外部歌曲' });
      const afterView = hostReloadPanel.render();
      const afterItems = afterView.sections.flatMap((s) => s.blocks).filter((b) => b.type === 'media-grid').flatMap((b) => b.items);
      const afterActive = afterItems.find((i) => i.id === 'genre-guofeng');
      assert.ok(afterActive && afterActive.badge === '上次', '曲风电台：外部曲目后清除播放中，保留上次选中');
      const afterSvg = decodeURIComponent(afterActive.coverUrl);
      assert.ok(afterActive.coverUrl.startsWith('data:image/svg+xml;charset=utf-8,') && afterSvg.includes('fill-opacity="0.16"') && afterSvg.includes('stroke-opacity="0.9"') && afterSvg.includes('stroke-width="1.1"') && afterSvg.includes('x="1.15" y="1.15" width="21.7" height="21.7"'), '曲风电台 1.5.6：上次频道改为半透明主题色窄边单层描边且图标保持全亮');
      assert.strictEqual(hostReload.store.has('session.v2'), false, '曲风电台 1.1.4：切到外部曲目后清理会话快照');

      // 已暂停状态恢复：宿主当前曲目为空时也必须按 session.v2 恢复暂停态、队列与当前曲目
      hostReloadPlugin.teardown();
      const paused = makeCtx();
      for (const [k, v] of pausedStoreMap.entries()) paused.store.set(k, v);
      paused.playerState.current = null;
      paused.playerState.playing = false;
      const pausedPlugin = loadPlugin(code, paused.ctx);
      await pausedPlugin.setup(paused.ctx);
      const pausedPanel = paused.getPanel();
      const pausedView = pausedPanel.render();
      const pausedBlocks = pausedView.sections.flatMap((s) => s.blocks);
      const pausedItems = pausedBlocks.filter((b) => b.type === 'media-grid').flatMap((b) => b.items);
      const pausedActive = pausedItems.find((i) => i.id === 'genre-guofeng');
      assert.ok(pausedActive && pausedActive.badge === '已暂停', '曲风电台 1.3.0：从快照恢复「已暂停」状态');
      const pausedSvg = decodeURIComponent(pausedActive.coverUrl);
      assert.ok(pausedSvg.includes('opacity="0.82"') && pausedSvg.includes('fill-opacity="0.08"') && !pausedSvg.includes('cx="18.7"') && pausedSvg.includes('x="1.15" y="1.15" width="21.7" height="21.7"'), '曲风电台 1.5.6：已暂停态使用一致窄边 + 图标轻降透明柔光，不再放大暂停徽标');
      const pausedHero = pausedBlocks.find((b) => b.type === 'hero-banner');
      assert.ok(pausedHero && /已暂停 · 分类：国风 · 暂停恢复测试曲/.test(pausedHero.subtitle), '曲风电台 1.3.0：暂停恢复后副标题显示已暂停 / 分类 / 当前曲目');
      const pausedKv = pausedBlocks.find((b) => b.type === 'kv-grid');
      assert.ok(pausedKv && pausedKv.items.some((i) => i.label === '本轮队列' && String(i.value).includes('120 首')), '曲风电台 1.3.0：暂停恢复后队列仍为 120 首');
      pausedPlugin.teardown();
      // 清理本测试实例留下的全局交接槽，避免影响后续「无会话重启」场景
      delete globalThis.__meluneGenreRadioHandoff_v1;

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
      const savedSvg = decodeURIComponent(savedItem.coverUrl);
      assert.ok(savedItem.coverUrl.startsWith('data:image/svg+xml;charset=utf-8,') && savedSvg.includes('fill-opacity="0.16"') && savedSvg.includes('stroke-opacity="0.9"') && savedSvg.includes('stroke-width="1.1"') && savedSvg.includes('x="1.15" y="1.15" width="21.7" height="21.7"'), '曲风电台 1.5.6：重启恢复上次频道保留半透明窄边历史选中态');
      assert.ok(idle2 && idle2.badge === undefined, '曲风电台：其余频道保持未选中');

      // v1.2.0：热门主题歌单优先 → 歌名与歌手严格双匹配 → 纯精选池满 120，不掺入无关歌与歌单外曲目
      const cur = makeCtx();
      cur.ctx.network = {
        getJson: async (url) => {
          if (url.includes('/api/search/get/web')) {
            return { result: { playlists: [
              { id: 9001, name: '国风精选合集', description: '国风 古风 中国风', playCount: 980000, trackCount: 50 },
              { id: 9002, name: '古风热门必听', description: '古风 国风', playCount: 760000, trackCount: 50 },
              { id: 9003, name: '中国风经典', description: '中国风 国风', playCount: 660000, trackCount: 50 },
            ] } };
          }
          if (url.includes('/api/v6/playlist/detail')) {
            const m = url.match(/id=(\d+)/);
            const base = m ? (Number(m[1]) - 9000) * 50 : 0;
            const trackIds = [];
            for (let i = 1; i <= 50; i += 1) trackIds.push({ id: base + i });
            return { playlist: { trackIds } };
          }
          if (url.includes('/api/song/detail')) {
            const m = url.match(/ids=([^&]+)/);
            const ids = [];
            try { (m ? decodeURIComponent(m[1]) : '[]').replace(/[\[\]]/g, '').split(',').forEach((x) => { if (x) ids.push(Number(x)); }); } catch (e) {}
            return { songs: ids.map((id) => ({ id, name: `精选曲${id}`, artists: [{ name: `歌手${id}` }] })) };
          }
          return {};
        },
      };
      cur.ctx.kugou.searchSongs = async (q) => {
        cur.queries.push(q);
        const parts = String(q).split(' ');
        const title = parts[0];
        const artist = parts[1] || '';
        const m = title.match(/^精选曲(\d+)$/);
        if (!m) return { songs: [] };
        const id = m[1];
        return { songs: [
          { id: `g-${id}`, hash: `gh-${id}`, title, artist, album: '国风专辑', duration: 230, coverUrl: '' },
          { id: `junk-${id}`, hash: `junk-${id}`, title: `${title} (翻唱)`, artist: '无关翻唱', album: '翻唱集', duration: 210, coverUrl: '' },
        ] };
      };
      const pluginCur = loadPlugin(code, cur.ctx);
      await pluginCur.setup(cur.ctx);
      const curPanel = cur.getPanel();
      await curPanel.onAction('playGenre', { id: 'guofeng' });
      assert.strictEqual(cur.played.length, 1, '曲风电台 1.2.0：热门歌单精选池可正常开播');
      assert.strictEqual(cur.played[0].length, 120, '曲风电台 1.2.0：热门主题歌单严格匹配后可填满 120 首');
      assert.ok(cur.played[0].every((x) => /^精选曲\d+$/.test(String(x.title || ''))), '曲风电台 1.2.0：歌单精选池按歌名 + 歌手严格匹配，翻唱与无关曲目不混入');
      assert.ok(cur.queries.some((q) => /^精选曲\d+ 歌手\d+$/.test(q)), '曲风电台 1.2.0：按歌单曲目的歌名 + 歌手组合逐首回查本机曲库');
      const curKv = curPanel.render().sections.flatMap((s) => s.blocks).find((b) => b.type === 'kv-grid');
      assert.ok(curKv && curKv.items.some((i) => i.label === '选曲来源' && i.value === '热门歌单'), '曲风电台 1.2.0：面板显示选曲来源为热门歌单');
      assert.ok(code.includes('ctx.network.getJson') && code.includes('loadCuratedPlaylists'), '曲风电台 1.2.0：通过宿主受控网络读取公开热门歌单，失败自动回退精选歌手池');

      await curPanel.onAction('setSleepPreset', { value: '15' });
      const sleepSaved = JSON.parse(cur.store.get('sleep.v1') || '{}');
      assert.ok(sleepSaved.until > Date.now() + 10 * 60000, '曲风电台 1.3.1：15 分钟睡眠定时写入本机存储');
      let qView1 = curPanel.render();
      let qKv = qView1.sections.flatMap((s) => s.blocks).find((b) => b.type === 'kv-grid');
      assert.ok(qKv && qKv.items.some((i) => i.label === '睡眠定时' && /分钟后/.test(String(i.value))), '曲风电台 1.3.1：状态区显示睡眠定时剩余时间');
      await curPanel.onAction('toggleSleepMode');
      const sleepSaved2 = JSON.parse(cur.store.get('sleep.v1') || '{}');
      assert.strictEqual(sleepSaved2.mode, 'stop', '曲风电台 1.3.1：睡眠定时可切换到点停止电台');
      await curPanel.onAction('setSleepCustom', { value: '45' });
      assert.ok(JSON.parse(cur.store.get('sleep.v1') || '{}').until > Date.now() + 40 * 60000, '曲风电台 1.3.1：自定义 45 分钟睡眠定时生效');
      await curPanel.onAction('setSleepPreset', { value: 'off' });
      assert.strictEqual(JSON.parse(cur.store.get('sleep.v1') || '{}').until, 0, '曲风电台 1.3.1：关闭睡眠定时');
      qView1 = curPanel.render();
      const diagCol = qView1.sections.flatMap((s) => s.blocks).find((b) => b.type === 'collapsible' && b.id === 'hotDiag');
      assert.ok(diagCol && diagCol.blocks.some((b) => b.type === 'kv-grid' && b.items.some((i) => i.label === '代际号') && b.items.some((i) => i.label === '登记定时器') && b.items.some((i) => i.label === '启动时旧实例')), '曲风电台 1.3.1：热更新诊断展示代际号 / 定时器数量 / 旧实例处理结果');
      assert.ok(diagCol.blocks.some((b) => b.type === 'button-row' && b.buttons.some((x) => x.action === 'reclaimInstance')), '曲风电台 1.3.1：热更新诊断提供强制重新接管按钮');
      const reclaimBefore = cur.toasts.length;
      await curPanel.onAction('reclaimInstance');
      assert.ok(cur.toasts.slice(reclaimBefore).some((t) => String(t).includes('已强制接管')), '曲风电台 1.3.1：强制重新接管可执行并给出反馈');
      assert.ok(code.includes('diagView') && code.includes('forceReclaim') && code.includes('setSleepMinutes'), '曲风电台 1.3.1：诊断 / 强制接管 / 睡眠定时逻辑在位');


      // v1.4.0：分类规则重做｜当前队列功能已彻底移除
      const qView0 = curPanel.render();
      const qBlocks0 = qView0.sections.flatMap((s) => s.blocks);
      const qButtons0 = qBlocks0.filter((b) => b.type === 'button-row').flatMap((b) => b.buttons || []);
      const removedQueueActions = ['nextTrack', 'removeTrack', 'dislikeTrack', 'copyTrack', 'jumpTrack'];
      assert.ok(!qButtons0.some((b) => removedQueueActions.includes(b.action)), '曲风电台 1.4.0：面板不再提供下一首 / 移除 / 不喜欢 / 复制歌名按钮');
      assert.ok(!qBlocks0.some((b) => b.type === 'track-list' && (b.items || []).some((i) => i.action === 'jumpTrack')), '曲风电台 1.4.0：队列条目不再可点击跳播');
      assert.ok(!qView0.sections.some((sec) => /当前队列/.test(String(sec.title || ''))), '曲风电台 1.4.0：面板不再渲染当前队列区域');
      assert.ok(!/nextTrack|removeTrack|dislikeTrack|copyTrack|jumpTrack|当前队列|persistDislike|isDisliked|markDisliked|queueCurrent|applyQueue/.test(code), '曲风电台 1.4.0：当前队列 / 不喜欢相关代码已从底层删除干净');
      assert.ok(code.includes("ctx.storage.remove('dislike.v1')"), '曲风电台 1.4.0：启动时清理旧版不喜欢存储键');
      assert.ok(code.includes('playlistAliasScore') && code.includes('playlistRejectedForGenre') && code.includes('artistFitAll') && code.includes('fitArtists') && code.includes('isWrongForGenre'), '曲风电台 1.4.0：歌单别名校验 / 综合歌手主题词校验 / 频道错类过滤逻辑在位');
      assert.ok(!code.includes('playlistRelevantToQuery'), '曲风电台 1.4.0：旧的宽松歌单相关性判断已移除');
      const curItems = qView0.sections.flatMap((sec) => sec.blocks).filter((b) => b.type === 'media-grid').flatMap((b) => b.items || []);
      assert.strictEqual(curItems.length, 44, '曲风电台 1.5.0：仍保持 44 个频道');
      assert.ok(!curItems.some((i) => i.id === 'genre-mandopop'), '曲风电台 1.5.0：移除汽水音乐没有的华语流行，腾出唯一分类名额');
      assert.ok(!curItems.some((i) => i.id === 'genre-slow08'), '曲风电台 1.5.0：不含非曲风项沉浸 0.8x');
      assert.ok(curItems.some((i) => i.id === 'genre-library' && i.title === '图书馆'), '曲风电台 1.5.0：图书馆独立成频道');
      assert.ok(curItems.some((i) => i.id === 'genre-focus' && i.title === '专注模式'), '曲风电台 1.5.0：拆出独立的专注模式频道');
      assert.ok(curItems.some((i) => i.id === 'genre-fitness' && i.title === '动感健身'), '曲风电台 1.5.0：运动健身对齐为动感健身');
      assert.ok(curItems.some((i) => i.id === 'genre-night' && i.title === '夜晚'), '曲风电台 1.5.0：晚安夜听对齐为夜晚');
      assert.ok(curItems.some((i) => i.id === 'genre-douyin' && i.title === '抖音漫游'), '曲风电台 1.5.0：抖音热歌对齐为抖音漫游');
      assert.ok(curItems.some((i) => i.id === 'genre-oldies' && i.title === '怀旧老歌'), '曲风电台 1.5.0：怀旧经典对齐为怀旧老歌');
      assert.ok(curItems.some((i) => i.id === 'genre-ktv' && i.title === 'KTV必点'), '曲风电台 1.5.0：KTV 必点对齐为 KTV必点');
      assert.ok(curItems.some((i) => i.id === 'genre-dj' && i.title === 'DJ模式'), '曲风电台 1.5.0：DJ 模式对齐为 DJ模式');
      const expectedTitles = ['动感健身','Chill 放松','快乐时光','通勤必听','驾车','起床','深夜 EMO','DJ模式','助眠模式','抖音漫游','洗澡','电音','好运','图书馆','粤语','失恋必听','躺平','欧美','打扫','国风','打游戏','专注模式','说唱','夜晚','治愈','轻音乐','小酒馆','KTV必点','浪漫情歌','摇滚','R&B','佛系时间','怀旧老歌','民谣','甜美女声','K-pop','日语','旅行','摸鱼','儿歌','雨天','海边','乡村','古典'];
      assert.deepStrictEqual(curItems.map((i) => i.title).slice().sort(), expectedTitles.slice().sort(), '曲风电台 1.5.0：44 个频道标题与汽水音乐听歌模式逐项一致');
      assert.ok(code.includes('CALM_GENRE_IDS') && /CALM_GENRE_IDS = new Set\(\[[^\]]*'focus'/.test(code), '曲风电台 1.5.0：专注模式纳入安静曲库保护');
      assert.ok(code.includes('"focus": "data:image/png;base64,'), '曲风电台 1.5.4：专注模式拥有独立 3D 彩色靶心图标');

      // v1.4.0 行为级验证：综合歌手的普通流行歌不得混入国风 / 深夜 EMO；主题词命中的作品正常收录
      const strict = makeCtx();
      strict.ctx.network = { getJson: async () => ({}) };
      strict.ctx.kugou.searchSongs = async (q, page = 1) => {
        const pg = Number(page) || 1;
        const songs = [];
        const push = (id, title, artist, album) => songs.push({ id, hash: id, title, artist, album, duration: 220, coverUrl: '' });
        if (q === '周杰伦') {
          push('jay-dao', '稻香', '周杰伦', '魔杰座');
          push('jay-cry', '说好不哭', '周杰伦', '说好不哭');
        } else if (q === '音阙诗听') {
          push('yq-mang', '芒种', '音阙诗听', '芒种');
        } else if (['国风', '古风', '中国风', '戏腔', '江湖'].includes(q)) {
          for (let i = 0; i < 30; i += 1) push(`gf-${q}-${pg}-${i}`, `${q}主题曲${pg}${i}`, `国风歌手${i}`, '国风');
        } else if (['深夜', '失眠', '孤单', '伤感', 'emo'].includes(q)) {
          for (let i = 0; i < 30; i += 1) push(`emo-${q}-${pg}-${i}`, `${q}主题曲${pg}${i}`, `深夜歌手${i}`, '深夜');
        }
        return { songs };
      };
      const strictPlugin = loadPlugin(code, strict.ctx);
      await strictPlugin.setup(strict.ctx);
      const strictPanel = strict.getPanel();
      await strictPanel.onAction('playGenre', { id: 'guofeng' });
      const gfQueue = strict.played[strict.played.length - 1] || [];
      assert.strictEqual(gfQueue.length, 120, '曲风电台 1.4.0：国风频道在严格规则下仍满 120 首');
      assert.ok(gfQueue.some((s) => s.title === '芒种' && s.artist === '音阙诗听'), '曲风电台 1.4.0：国风专属歌手作品正常收录');
      assert.ok(!gfQueue.some((s) => s.artist === '周杰伦' && (s.title === '稻香' || s.title === '说好不哭')), '曲风电台 1.4.0：周杰伦普通流行歌不再被整库塞进国风');
      await strictPanel.onAction('playGenre', { id: 'emo' });
      const emoQueue = strict.played[strict.played.length - 1] || [];
      assert.ok(emoQueue.some((s) => s.title === '说好不哭'), '曲风电台 1.4.0：歌名命中主题词的周杰伦作品可进入深夜 EMO');
      assert.ok(!emoQueue.some((s) => s.title === '稻香'), '曲风电台 1.4.0：未命中主题词的周杰伦作品被深夜 EMO 排除');

      // 歌单名未命中频道别名时，即使歌单播放量很高也不采用
      const badPl = makeCtx();
      badPl.ctx.network = {
        getJson: async (url) => {
          if (url.includes('/api/search/get/web')) {
            return { result: { playlists: [{ id: 7001, name: '华语经典100首', description: '国风 古风 伤感 全部都有', playCount: 99999999, trackCount: 99 }] } };
          }
          if (url.includes('/api/v6/playlist/detail')) return { playlist: { trackIds: [{ id: 7001 }] } };
          if (url.includes('/api/song/detail')) return { songs: [{ id: 7001, name: '稻香', artists: [{ name: '周杰伦' }] }] };
          return {};
        },
      };
      badPl.ctx.kugou.searchSongs = async (q, page = 1) => {
        const pg = Number(page) || 1;
        const songs = [];
        if (['国风', '古风', '中国风', '戏腔', '江湖'].includes(q)) {
          for (let i = 0; i < 30; i += 1) songs.push({ id: `b-${q}-${pg}-${i}`, hash: `b-${q}-${pg}-${i}`, title: `${q}主题曲${pg}${i}`, artist: `国风歌手${i}`, album: '国风', duration: 220, coverUrl: '' });
        }
        return { songs };
      };
      const badPlPlugin = loadPlugin(code, badPl.ctx);
      await badPlPlugin.setup(badPl.ctx);
      const badPlPanel = badPl.getPanel();
      await badPlPanel.onAction('playGenre', { id: 'guofeng' });
      assert.ok(!badPl.queries.some((q) => /^稻香 周杰伦$/.test(String(q))), '曲风电台 1.4.0：歌单名未命中频道别名时不再回查该歌单曲目');
      const badPlQueue = badPl.played[badPl.played.length - 1] || [];
      assert.ok(badPlQueue.length === 120 && !badPlQueue.some((s) => s.title === '稻香'), '曲风电台 1.4.0：无关高播歌单被拒绝后仍用频道主题池正常开播');
      badPlPlugin.teardown();

      // v1.5.1 回归：热门歌单只命中 1 首时，器乐频道 / 粤语频道不得只剩 1 首
      const onePl = makeCtx();
      onePl.ctx.network = {
        getJson: async (url) => {
          if (url.includes('/api/search/get/web')) {
            const q = decodeURIComponent((url.match(/[?&]s=([^&]+)/) || [])[1] || '');
            return { result: { playlists: [{ id: 8801, name: `${q}精选歌单`, description: '', playCount: 88888, trackCount: 60 }] } };
          }
          if (url.includes('/api/v6/playlist/detail')) return { playlist: { trackIds: [{ id: 1 }, { id: 2 }] } };
          if (url.includes('/api/song/detail')) return { songs: [{ id: 8801, name: '唯一歌单曲', artists: [{ name: '唯一歌手' }] }] };
          return {};
        },
      };
      onePl.ctx.kugou.searchSongs = async (q, page = 1) => {
        const pg = Number(page) || 1;
        const songs = [];
        if (q === '唯一歌单曲 唯一歌手') {
          songs.push({ id: 'only-one', hash: 'only-one', title: '唯一歌单曲', artist: '唯一歌手', album: '歌单', duration: 210, coverUrl: '' });
          return { songs };
        }
        const make = (title, artist = q) => {
          for (let i = 0; i < 30; i += 1) songs.push({ id: `${q}-${pg}-${i}`, hash: `${q}-${pg}-${i}`, title: `${title}${pg}-${i}`, artist, album: '测试', duration: 220, coverUrl: '' });
        };
        if (q === 'Beyond') { make('海阔天空', 'Beyond'); return { songs }; }
        if (q === '陈奕迅') {
          make('富士山下', '陈奕迅');
          songs.push({ id: 'eason-mandarin', hash: 'eason-mandarin', title: '十年', artist: '陈奕迅', album: '测试', duration: 210, coverUrl: '' });
          return { songs };
        }
        const isInstrumental = ['纯音乐', '轻音乐', '钢琴曲', '背景音乐', '安静纯音乐', '纯音乐 安静', '轻音乐 钢琴', '安静 钢琴', '学习 纯音乐', '阅读 纯音乐'].some((k) => q.includes(k)) || ['图书馆', '阅读', '自习', '学习', '专注', '工作', '心流', '办公', '沉浸', '效率'].some((k) => q.includes(k));
        if (isInstrumental) { make('纯音乐 安静钢琴'); return { songs }; }
        if (['粤语', '港乐'].some((k) => q.includes(k))) { make(`${q} 经典粤语曲目`); return { songs }; }
        return { songs };
      };
      const onePlPlugin = loadPlugin(code, onePl.ctx);
      await onePlPlugin.setup(onePl.ctx);
      const onePlPanel = onePl.getPanel();
      await onePlPanel.onAction('playGenre', { id: 'lightmusic' });
      const lightQueue = onePl.played[onePl.played.length - 1] || [];
      assert.strictEqual(lightQueue.length, 120, '曲风电台 1.5.1：歌单只命中 1 首时，轻音乐通过歌手 / 关键词补池仍满 120 首');
      assert.ok(lightQueue.some((s) => String(s.title || '').includes('纯音乐')), '曲风电台 1.5.1：轻音乐频道不再误杀标题含「纯音乐」的曲目');
      await onePlPanel.onAction('playGenre', { id: 'library' });
      const libQueue = onePl.played[onePl.played.length - 1] || [];
      assert.strictEqual(libQueue.length, 120, '曲风电台 1.5.1：图书馆频道补池满 120 首');
      await onePlPanel.onAction('playGenre', { id: 'focus' });
      const focusQueue = onePl.played[onePl.played.length - 1] || [];
      assert.strictEqual(focusQueue.length, 120, '曲风电台 1.5.1：专注模式补池满 120 首');
      await onePlPanel.onAction('playGenre', { id: 'cantonese' });
      const cantoQueue = onePl.played[onePl.played.length - 1] || [];
      assert.strictEqual(cantoQueue.length, 120, '曲风电台 1.5.1：粤语频道歌单命中少时通过歌手池补满 120 首');
      assert.ok(cantoQueue.some((s) => s.artist === 'Beyond'), '曲风电台 1.5.1：粤语专区歌手 Beyond 作品进入粤语兜底池');
      assert.ok(cantoQueue.some((s) => String(s.title || '').includes('富士山下')), '曲风电台 1.5.1：双语歌手陈奕迅的粤语经典《富士山下》可收录');
      assert.ok(!cantoQueue.some((s) => String(s.title || '').includes('十年')), '曲风电台 1.5.1：双语歌手陈奕迅的国语歌《十年》不混入粤语频道');
      assert.ok(code.includes('buildKeywordFallbackPool') && code.includes('INSTRUMENTAL_GENRE_IDS') && code.includes('INSTRUMENTAL_OK_RE'), '曲风电台 1.5.1：器乐标题放行 / 关键词兜底补池逻辑在位');
      const oneKv = onePlPanel.render().sections.flatMap((sec) => sec.blocks).find((b) => b.type === 'kv-grid');
      onePlPlugin.teardown();

      // v1.5.2：DJ模式选曲重做 + 图标去重对齐
      const djCtx = makeCtx();
      djCtx.ctx.network = { getJson: async () => ({}) };
      const djQueries = [];
      djCtx.ctx.kugou.searchSongs = async (q, page = 1) => {
        const pg = Number(page) || 1;
        djQueries.push(q);
        const songs = [];
        if (q === '周杰伦' || q === '凤凰传奇' || q === '大张伟') {
          songs.push({ id: `${q}-pop`, hash: `${q}-pop`, title: '普通流行歌', artist: q, album: '流行', duration: 220, coverUrl: '' });
          return { songs };
        }
        if (q === 'Alan Walker') {
          for (let i = 0; i < 5; i += 1) songs.push({ id: `aw-${pg}-${i}`, hash: `aw-${pg}-${i}`, title: `Faded ${pg}${i}`, artist: 'Alan Walker', album: 'Different World', duration: 200, coverUrl: '' });
          return { songs };
        }
        if (q === 'DJ阿卓') {
          for (let i = 0; i < 5; i += 1) songs.push({ id: `az-${pg}-${i}`, hash: `az-${pg}-${i}`, title: `沦陷 (DJ阿卓版)${pg}${i}`, artist: '王靖雯', album: 'DJ热歌', duration: 210, coverUrl: '' });
          return { songs };
        }
        const isDjTerm = ['DJ', 'DJ版', 'DJ舞曲', 'DJ热歌', 'DJ remix', '舞曲', '劲爆舞曲', '夜店舞曲', '车载DJ', '慢摇', '蹦迪', 'DJ小鱼儿', 'DJ R7', 'DJ名龙', 'DJAh', 'DJ阿智', 'DJ伟然'].includes(q);
        if (isDjTerm) {
          const cnt = ['DJ版', '慢摇', '车载DJ'].includes(q) ? (q === 'DJ版' ? 5 : 30) : 0;
          for (let i = 0; i < cnt; i += 1) {
            let title = `${q}热曲${pg}${i}`;
            if (q === 'DJ版') title = `热门歌曲 (DJ版)${pg}${i}`;
            if (q === '慢摇') title = `DJ慢摇版热曲${pg}${i}`;
            if (q === '车载DJ') title = `车载DJ热曲${pg}${i}`;
            songs.push({ id: `dj-${q}-${pg}-${i}`, hash: `dj-${q}-${pg}-${i}`, title, artist: `DJ歌手${i}`, album: 'DJ舞曲', duration: 210, coverUrl: '' });
          }
          return { songs };
        }
        return { songs };
      };
      const djPlugin = loadPlugin(code, djCtx.ctx);
      await djPlugin.setup(djCtx.ctx);
      const djPanel = djCtx.getPanel();
      await djPanel.onAction('playGenre', { id: 'dj' });
      const djQueue = djCtx.played[djCtx.played.length - 1] || [];
      assert.strictEqual(djQueue.length, 120, '曲风电台 1.5.2：DJ模式重建后仍满 120 首');
      assert.ok(!djQueries.includes('周杰伦') && !djQueries.includes('凤凰传奇') && !djQueries.includes('大张伟'), '曲风电台 1.5.2：DJ模式不再检索周杰伦 / 凤凰传奇 / 大张伟等综合流行歌手');
      assert.ok(!djQueue.some((s) => ['周杰伦', '凤凰传奇', '大张伟'].includes(s.artist) || s.title === '普通流行歌'), '曲风电台 1.5.2：DJ模式不再混入普通流行歌');
      assert.ok(djQueue.some((s) => /DJ版/.test(String(s.title || ''))), '曲风电台 1.5.2：DJ模式包含 DJ版 混音曲目');
      assert.ok(djQueue.some((s) => s.artist === 'Alan Walker'), '曲风电台 1.5.2：DJ模式保留电音 / DJ 制作人作品');
      assert.ok(djQueue.some((s) => s.artist === '王靖雯' && /DJ阿卓版/.test(String(s.title || ''))), '曲风电台 1.5.2：DJ 名称写在歌名里的混音曲目可正常收录');
      assert.ok(djQueue.some((s) => /慢摇|车载DJ/.test(String(s.title || ''))), '曲风电台 1.5.2：DJ频道放行车载 / 慢摇类 DJ 曲目');
      assert.ok(code.includes('CAR_TITLE_RE') && code.includes("genre.id !== 'dj' && CAR_TITLE_RE"), '曲风电台 1.5.2：车载 / 慢摇仅对 DJ 频道放行，其它频道继续拦截');

      const iconBlock = code.slice(code.indexOf('const ICONS = {'), code.indexOf('};', code.indexOf('const ICONS = {')));
      const iconEntries = [...iconBlock.matchAll(/"([a-z0-9]+)":\s*"((?:[^"\\]|\\.)*)"/g)].map((m) => [m[1], JSON.parse('"' + m[2] + '"')]);
      const iconMap = new Map(iconEntries);
      const genreBlock = code.slice(code.indexOf('const GENRES = ['), code.indexOf('\n];', code.indexOf('const GENRES = [')));
      const genreIds = [...genreBlock.matchAll(/"id": "([a-z0-9]+)"/g)].map((m) => m[1]);
      assert.strictEqual(genreIds.length, 44, '曲风电台 1.5.4：44 个频道完整');
      assert.strictEqual(iconEntries.length, 44, '曲风电台 1.5.4：44 个分类图标全部为独立 3D 彩色图标');
      assert.ok(genreIds.every((id) => iconMap.has(id)), '曲风电台 1.5.4：每个频道都有对应 3D 彩色图标');
      assert.strictEqual(new Set(iconEntries.map((e) => e[1])).size, iconEntries.length, '曲风电台 1.5.4：44 个 3D 彩色图标互不重复');
      const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      for (const [id, uri] of iconEntries) {
        assert.ok(String(uri).startsWith('data:image/png;base64,'), `曲风电台 1.5.4：${id} 使用内嵌 PNG data-URI`);
        const buf = Buffer.from(String(uri).slice('data:image/png;base64,'.length), 'base64');
        assert.ok(buf.slice(0, 8).equals(PNG_SIG), `曲风电台 1.5.4：${id} PNG 文件头合法`);
        assert.strictEqual(buf.readUInt32BE(16), 160, `曲风电台 1.5.4：${id} 图标宽 160`);
        assert.strictEqual(buf.readUInt32BE(20), 160, `曲风电台 1.5.4：${id} 图标高 160`);
      }
      assert.ok(code.includes('Fluent Emoji 3D') && !code.includes('const FALLBACK_ICON'), '曲风电台 1.5.4：图标升级为 Fluent Emoji 3D 且移除旧线性回退');
      assert.ok(code.includes("if (state === 'idle') return base;") && code.includes('clipPath id="ic"') && code.includes('linearGradient id="sel"') && !code.includes('playDot') && !code.includes('pauseBadge'), '曲风电台 1.5.6：播放中 / 暂停 / 上次状态统一使用近满尺寸圆角窄边，无角落圆点或暂停徽标');
      djPlugin.teardown();

      // v1.5.3：打游戏频道必须高燃，不混入综合流行歌与安静纯音乐
      const gameCtx = makeCtx();
      gameCtx.ctx.network = { getJson: async () => ({}) };
      const gameQueries = [];
      gameCtx.ctx.kugou.searchSongs = async (q, page = 1) => {
        const pg = Number(page) || 1;
        gameQueries.push(q);
        const songs = [];
        const push = (id, title, artist, album = '游戏战歌') => songs.push({ id, hash: id, title, artist, album, duration: 220, coverUrl: '' });
        if (['周杰伦', '林俊杰', '邓紫棋', '五月天', '汪苏泷', '许嵩'].includes(q)) {
          push(`${q}-pop`, '等你下课', q, '流行');
          return { songs };
        }
        if (q === 'Two Steps From Hell') {
          for (let i = 0; i < 30; i += 1) push(`tsfh-${pg}-${i}`, `Victory ${pg}${i}`, 'Two Steps From Hell', 'Battlecry');
          return { songs };
        }
        if (q === 'Vicetone') {
          for (let i = 0; i < 30; i += 1) push(`vic-${pg}-${i}`, `Nevada ${pg}${i}`, 'Vicetone', 'Nevada');
          return { songs };
        }
        if (q === 'Alan Walker') {
          push('aw-faded', 'Faded', 'Alan Walker', 'Different World');
          push('aw-ignite', 'Ignite 高燃', 'Alan Walker', 'Battle');
          return { songs };
        }
        if (['游戏战歌', '战歌', '高燃', '燃曲', '超燃', '燃爆', '电竞', '史诗战歌', '激燃', '燃向', '游戏BGM', '高燃BGM', '电竞BGM', '战斗BGM', '高燃电音', '电音战歌', '逆战', '王者荣耀', '英雄联盟', '和平精英', 'Phonk', 'Drift Phonk'].includes(q)) {
          for (let i = 0; i < 30; i += 1) {
            push(`game-${q}-${pg}-${i}`, `${q}高燃战歌${pg}${i}`, `战歌歌手${i}`);
          }
          push(`game-piano-${q}-${pg}`, `${q}钢琴版`, '钢琴歌手');
          push(`game-calm-${q}-${pg}`, '安静纯音乐', '安静歌手');
          push(`game-soft-${q}-${pg}`, `${q}高燃抒情慢歌`, '伤感歌手');
          return { songs };
        }
        return { songs };
      };
      const gamePlugin = loadPlugin(code, gameCtx.ctx);
      await gamePlugin.setup(gameCtx.ctx);
      const gamePanel = gameCtx.getPanel();
      await gamePanel.onAction('playGenre', { id: 'gaming' });
      const gameQueue = gameCtx.played[gameCtx.played.length - 1] || [];
      assert.strictEqual(gameQueue.length, 120, '曲风电台 1.5.3：打游戏频道重做后仍满 120 首');
      assert.ok(!gameQueries.includes('周杰伦') && !gameQueries.includes('林俊杰') && !gameQueries.includes('邓紫棋') && !gameQueries.includes('五月天'), '曲风电台 1.5.3：打游戏频道不再检索周杰伦 / 林俊杰 / 邓紫棋 / 五月天等综合流行歌手');
      assert.ok(!gameQueue.some((s) => s.title === '等你下课'), '曲风电台 1.5.3：普通流行情歌不混入打游戏频道');
      assert.ok(gameQueue.some((s) => s.artist === 'Two Steps From Hell' && /Victory/.test(String(s.title || ''))), '曲风电台 1.5.3：打游戏频道包含史诗战歌 Victory');
      assert.ok(gameQueue.some((s) => s.artist === 'Vicetone' && /Nevada/.test(String(s.title || ''))), '曲风电台 1.5.3：打游戏频道包含高燃电音 Nevada');
      assert.ok(gameQueue.some((s) => /高燃战歌/.test(String(s.title || ''))), '曲风电台 1.5.3：打游戏频道包含高燃战歌曲目');
      assert.ok(!gameQueue.some((s) => /钢琴版/.test(String(s.title || '')) || s.title === '安静纯音乐' || /抒情/.test(String(s.title || ''))), '曲风电台 1.5.3：钢琴版、安静纯音乐与抒情慢歌不混入打游戏频道');
      assert.ok(gameQueue.some((s) => /Ignite/.test(String(s.title || ''))) && !gameQueue.some((s) => s.title === 'Faded'), '曲风电台 1.5.3：混合艺人 Alan Walker 只放行高燃曲目，慢歌 Faded 被排除');
      assert.ok(code.includes('GAMING_SOFT_RE') && code.includes('fitArtists') && code.includes('Two Steps From Hell') && code.includes('Vicetone') && code.includes('游戏战歌'), '曲风电台 1.5.3：打游戏高燃艺人池 / 混合艺人主题词校验 / 软歌拦截在位');
      gamePlugin.teardown();

      // 全 44 频道逐一开播：默认模拟曲库下每个频道都能满 120 首
      const allCtx = makeCtx();
      const allPlugin = loadPlugin(code, allCtx.ctx);
      await allPlugin.setup(allCtx.ctx);
      const allPanel = allCtx.getPanel();
      const allItems = allPanel.render().sections.flatMap((sec) => sec.blocks).filter((b) => b.type === 'media-grid').flatMap((b) => b.items || []);
      let filledChannels = 0;
      for (const item of allItems) {
        const gid = String(item.id || '').replace(/^genre-/, '');
        const before = allCtx.played.length;
        await allPanel.onAction('playGenre', { id: gid });
        const last = allCtx.played[allCtx.played.length - 1];
        if (allCtx.played.length > before && last && last.length === 120) filledChannels += 1;
      }
      assert.strictEqual(allItems.length, 44, '曲风电台 1.4.0：全量开播测试覆盖 44 个频道');
      assert.strictEqual(filledChannels, 44, '曲风电台 1.4.0：44 个频道在严格分类规则下均满 120 首');
      allPlugin.teardown();

      // v1.5.7：当前歌曲音源不可用（起播失败）时自动跳过并继续播放下一首
      const skipCtx = makeCtx();
      const skipPlugin = loadPlugin(code, skipCtx.ctx);
      await skipPlugin.setup(skipCtx.ctx);
      const skipPanel = skipCtx.getPanel();
      skipCtx.playerState.failNext = true;
      await skipPanel.onAction('playGenre', { id: 'chill' });
      await new Promise((r) => setTimeout(r, 900));
      const skipQueue = skipCtx.played[0] || [];
      assert.ok(skipCtx.played.length >= 2 && skipCtx.played[1] === skipQueue, '曲风电台 1.5.7：首曲起播失败后自动用同队列跳过并继续播放');
      assert.strictEqual(skipCtx.playerState.current && skipCtx.playerState.current.hash, skipQueue[1] && skipQueue[1].hash, '曲风电台 1.5.7：自动切到队列下一首，不卡在失效音源');
      assert.strictEqual(skipCtx.playerState.playing, true, '曲风电台 1.5.7：跳过失效歌曲后恢复播放');
      assert.ok(skipCtx.toasts.some((t) => String(t).includes('自动跳过')), '曲风电台 1.5.7：自动跳过时给出提示');
      assert.ok(code.includes('checkAutoSkip') && code.includes('verifyPlaybackStarted') && code.includes('autoSkipUnavailableTrack') && code.includes('AUTO_SKIP_BURST_MAX'), '曲风电台 1.5.7：起播校验 / 自动跳过 / 连续失效保护逻辑在位');
      skipPlugin.teardown();

      ok(`曲风电台：点选频道随机开播（队列 ${played[0].length} 首）· 全 44 频道实测满 120 首 · 分类严格校验 · 源失效自动跳过 · 当前队列已清除 · 模式切换/热更新/睡眠定时/取色适配/换一批双份可达`);
    }

    if (manifest.id === 'melune-multi-import') {
      // v2.1.2：恢复网易云 PC 扫码登录，保留改名、三平台 Cookie 详细教程、扫码高清存相册与排版规范
      assert.strictEqual(manifest.version, '2.1.2', '多平台歌单迁移：版本号 2.1.2');
      assert.strictEqual(manifest.name, '多平台歌单迁移', '多平台歌单迁移：显示名已改为「多平台歌单迁移」');
      assert.strictEqual(manifest.id, 'melune-multi-import', '多平台歌单迁移：插件 ID 保持不变以兼容更新');
      assert.strictEqual(manifest.icon, 'playlist-add', '多平台歌单迁移 v2.1.1：保留歌单导入 playlist-add 图标');
      assert.deepStrictEqual(manifest.platforms, ['android', 'ios', 'desktop'], '多平台歌单迁移 v2.1.1：三端可用');
      assert.strictEqual(manifest.presentation, 'page', '多平台歌单迁移 v2.1.1：独立页面呈现');
      assert.strictEqual(manifest.entrySurface, 'library', '多平台歌单迁移 v2.1.1：资料库入口挂载');
      assert.strictEqual(manifest.minAppVersion, '2.8.3-beta.1', '多平台歌单迁移 v2.1.1：最低宿主版本保持不变');
      assert.ok(manifest.permissions.includes('audio.resolver') && manifest.permissions.includes('player.control'), '多平台歌单迁移 v2.1.1：声明音源解析与播放控制权限');
      assert.ok(!/酷狗直转|酷狗账号|酷狗歌单/.test(manifest.description || '') && !/酷狗直转/.test(manifest.tagline || ''), '多平台歌单迁移 v2.1.1：清单文案已去除酷狗直转');

      // 结构锁定：三家来源 setup 完整内嵌、隔离上下文、定时器热重载清理
      for (const fn of ['setupNetease', 'setupQq', 'setupQishui']) {
        assert.ok(code.includes(`async function ${fn}(ctx)`), `多平台歌单迁移 v2.1.1：内嵌 ${fn} 来源实现`);
      }
      assert.ok(code.includes('makeChildCtx') && code.includes("'src.ncm.'") && code.includes("'src.qq.'") && code.includes("'src.qishui.'"), '多平台歌单迁移 v2.1.1：三平台存储命名空间隔离');
      assert.ok(code.includes('__meluneMultiImportCleanup') && code.includes('teardown()') && code.includes('disposed = true') && code.includes('__setInterval') && code.includes('__clearInterval'), '多平台歌单迁移 v2.1.2：热更新清理槽、teardown 与网易云扫码定时器回收在位');
      assert.ok(code.includes('openWebLogin') && code.includes('startNeteaseWebLogin') && code.includes('startQishuiWebLogin') && code.includes('startQqWebLogin'), '多平台歌单迁移 v2.1.2：三平台均接入官方网页登录桥');
      assert.ok(
        code.includes('startQrLogin') &&
          code.includes('/api/login/qrcode/unikey') &&
          code.includes('/api/login/qrcode/client/login') &&
          code.includes('ncmQrFold') &&
          code.includes('ncmQrLogin') &&
          code.includes('ncmStartQrTop') &&
          code.includes('ncmGenQr') &&
          code.includes('ncmRefreshQr') &&
          code.includes("mliHandleQrSave(ctx, '网易云音乐'"),
        '多平台歌单迁移 v2.1.2：网易云 PC 扫码界面、状态、接口与轮询代码已恢复',
      );
      assert.ok(code.includes('startQishuiQrLogin') && code.includes('startQqQrLogin') && code.includes('startWxQr'), '多平台歌单迁移 v2.1.2：汽水协议扫码与 QQ 微信 / QQ 扫码登录链路保留');
      assert.ok(
        code.includes("id: 'ncmCookieGuide'") &&
          code.includes("id: 'qqCookieGuide'") &&
          code.includes("id: 'qsCookieGuide'") &&
          code.includes('MUSIC_U') &&
          code.includes('qqmusic_key') &&
          code.includes('sessionid'),
        '多平台歌单迁移 v2.1.1：网易云 / QQ 音乐 / 汽水音乐三处 Cookie 详细教程齐全',
      );
      assert.ok(!code.includes('loginWithQqPhoneCode') && !code.includes('sendQqPhoneAuthCode') && !code.includes('qqPhoneSmsFold') && !code.includes('sendPhoneCode') && !code.includes('loginWithPhoneCode'), '多平台歌单迁移 v2.1.1：QQ 手机号 + 验证码登录代码已彻底删除');
      assert.ok(!/酷狗直转|hubKugou|kgCopy|kgRefresh|hubRenderKugou|kugou\.com/.test(code), '多平台歌单迁移 v2.1.1：酷狗直转页面与专用代码已完全移除');
      assert.ok(code.includes('registerAudioResolver') && code.includes('registerSearchProvider'), '多平台歌单迁移 v2.1.1：注册三平台音源解析器与搜索提供器');
      assert.ok(code.includes('hubSmartLink') && code.includes('hubParseUniversalText') && code.includes('hubImportUniversal'), '多平台歌单迁移 v2.1.1：总览 / 智能链接 / 通用导入模块在位');
      assert.ok(!code.includes('switchPlatform'), '多平台歌单迁移 v2.1.1：旧顶层自研登录壳已完全移除');

      // 高清二维码：离线编码 + 原生相册保存通道
      const qhStart = code.indexOf('// ===== 高清二维码离线编码与相册保存（共享） =====');
      const qhEnd = code.indexOf('// ===== 主壳 =====');
      assert.ok(qhStart > 0 && qhEnd > qhStart, '多平台歌单迁移 v2.1.1：高清二维码共享模块位于主壳之前');
      const helperMod = { exports: {} };
      // eslint-disable-next-line no-new-func
      new Function('module', 'exports', `${code.slice(qhStart, qhEnd)}\nmodule.exports = { mliQrHighResDataUri, mliSaveQrToAlbum };`)(helperMod, helperMod.exports);
      const qrBuilt = helperMod.exports.mliQrHighResDataUri('https://music.163.com/login?codekey=self-test', 1080);
      assert.ok(qrBuilt && /^data:image\/(gif|png);base64,/.test(qrBuilt.dataUri), '多平台歌单迁移 v2.1.1：离线编码生成位图 data URI');
      assert.ok(qrBuilt.width >= 1000 && qrBuilt.height >= 1000 && qrBuilt.width === qrBuilt.height, `多平台歌单迁移 v2.1.1：高清二维码尺寸 ≥1000×1000（实际 ${qrBuilt.width}×${qrBuilt.height}）`);
      if (qrBuilt.format === 'gif') {
        const gifBuf = Buffer.from(qrBuilt.dataUri.split(',')[1], 'base64');
        assert.ok(gifBuf.slice(0, 3).toString() === 'GIF' && gifBuf.readUInt16LE(6) === qrBuilt.width && gifBuf.readUInt16LE(8) === qrBuilt.height, '多平台歌单迁移 v2.1.1：GIF 回退位图头部尺寸正确');
      }
      const prevWindow = globalThis.window;
      let capSaved = null;
      globalThis.window = {
        Capacitor: {
          Plugins: {
            EchoSystem: {
              saveImageToGallery: async (arg) => {
                capSaved = arg;
                return { saved: true };
              },
            },
          },
        },
      };
      const capRes = await helperMod.exports.mliSaveQrToAlbum(
        { ui: { toast: () => {}, haptic: () => {} } },
        { text: 'https://music.163.com/login?codekey=self-test', fileName: 'MELUNE_SELF_TEST', size: 1080 },
      );
      if (prevWindow === undefined) delete globalThis.window;
      else globalThis.window = prevWindow;
      assert.ok(capRes.ok && capRes.via === 'capacitor' && capSaved && /^data:image\/(gif|png);base64,/.test(capSaved.base64Image), '多平台歌单迁移 v2.1.1：安卓/iOS Capacitor 通道可把高清二维码写入相册');
      assert.ok(/^MELUNE_SELF_TEST\.(gif|png)$/.test(capSaved.fileName) && capRes.width >= 1000, '多平台歌单迁移 v2.1.1：保存文件名为高清位图且尺寸达标');

      // 网易云 / 汽水 / QQ 三张扫码卡片接入保存高清按钮
      const saveLabelCount = (code.match(/actionLabel: '保存高清二维码到相册'/g) || []).length;
      const saveActionCount = (code.match(/action: 'saveQr'/g) || []).length;
      const saveHandlerCount = (code.match(/action === 'saveQr'/g) || []).length;
      assert.strictEqual(saveLabelCount, 3, '多平台歌单迁移 v2.1.2：网易云 / 汽水 / QQ 三张扫码卡片提供保存高清到相册按钮');
      assert.ok(saveActionCount === 3 && saveHandlerCount === 3 && code.includes('mliHandleQrSave(ctx, \'汽水音乐\'') && code.includes('mliHandleQrSave(ctx, \'QQ 音乐\'') && code.includes("mliHandleQrSave(ctx, '网易云音乐'"), '多平台歌单迁移 v2.1.2：网易云 / 汽水 / QQ 三端 saveQr 动作全部接线');
      assert.ok(code.includes('echo_sys_save_image') && code.includes('saveImageToGallery') && code.includes("createElement('a')") && code.includes('toDataURL(\'image/png\')'), '多平台歌单迁移 v2.1.1：保存通道覆盖 Tauri / Capacitor / 浏览器下载并输出 PNG');

      // 总览页：4 个入口卡片 + 5 段导航 + 自有图标 + 换行说明
      const homeView = panel.render();
      validateView(homeView, manifest.id);
      const homeBlocks = homeView.sections.flatMap((s) => s.blocks);
      const hero = homeBlocks.find((b) => b.type === 'hero-banner');
      assert.ok(hero && hero.title === '多平台歌单迁移' && String(hero.avatarUrl).startsWith('data:image/svg+xml') && hero.badge === 'v2.1.2', '多平台歌单迁移 v2.1.2：总览 hero 图标与版本徽标正确');
      const nav = homeBlocks.find((b) => b.type === 'segmented' && b.id === 'hubNav');
      assert.ok(nav && nav.options.length === 5 && nav.value === 'home', '多平台歌单迁移 v2.1.1：全局 5 段导航（总览 + 4 个入口，无酷狗）');
      const cards = homeBlocks.filter((b) => b.type === 'media-grid').flatMap((b) => b.items);
      assert.strictEqual(cards.length, 4, `多平台歌单迁移 v2.1.1：总览 4 个来源卡片（实际 ${cards.length}）`);
      for (const id of ['netease', 'qq', 'qishui', 'universal']) {
        const card = cards.find((c) => c.id === `hub-card-${id}`);
        assert.ok(card && String(card.coverUrl).startsWith('data:image/svg+xml'), `多平台歌单迁移 v2.1.1：${id} 卡片自带矢量图标`);
        assert.ok(card.subtitle.length <= 8, `多平台歌单迁移 v2.1.1：${id} 卡片副标题精简不截断（${card.subtitle}）`);
      }
      assert.ok(!cards.some((c) => c.id === 'hub-card-kugou'), '多平台歌单迁移 v2.1.1：总览不再出现酷狗入口');
      const descList = homeBlocks.find((b) => b.type === 'action-list');
      assert.ok(descList && descList.items.length === 4 && descList.items.every((it) => it.subtitle && it.subtitle.length > 10), '多平台歌单迁移 v2.1.1：来源说明改走可换行副标题，长文案完整显示');
      const smartInput = homeBlocks.find((b) => b.type === 'text-input' && b.id === 'hubLinkInput');
      assert.ok(smartInput && smartInput.multiline, '多平台歌单迁移 v2.1.1：总览智能链接支持多行粘贴');
      assert.ok(!JSON.stringify(homeView).includes('酷狗'), '多平台歌单迁移 v2.1.1：总览页文案不再出现酷狗');

      // 三家来源面板均可正常切换渲染，子插件不抛异常
      const allBlockRows = [];
      const collectRows = (view) => {
        const out = [];
        const walk = (blocks) => {
          for (const b of blocks || []) {
            if (!b) continue;
            if (b.type === 'button-row') out.push(b);
            if (Array.isArray(b.blocks)) walk(b.blocks);
          }
        };
        for (const sec of view.sections || []) walk(sec.blocks);
        return out;
      };
      for (const [id, keyword] of [['netease', '网易云'], ['qq', 'QQ'], ['qishui', '汽水']]) {
        await panel.onAction('switchHub', { value: id });
        const v = panel.render();
        validateView(v, manifest.id);
        const txt = JSON.stringify(v);
        assert.ok(txt.includes(keyword), `多平台歌单迁移 v2.1.1：${id} 来源面板可正常渲染`);
        assert.ok(!txt.includes('页面渲染异常') && !txt.includes('尚未初始化完成'), `多平台歌单迁移 v2.1.1：${id} 来源已完成初始化`);
        const n = v.sections.flatMap((s) => s.blocks).find((b) => b.type === 'segmented' && b.id === 'hubNav');
        assert.strictEqual(n && n.value, id, `多平台歌单迁移 v2.1.1：${id} 来源页保持全局导航选中态`);
        if (id === 'qq') {
          assert.ok(!txt.includes('手机号') && !txt.includes('验证码') && !txt.includes('短信'), '多平台歌单迁移 v2.1.1：QQ 音乐页不再出现手机号 / 验证码 / 短信入口');
        }
        allBlockRows.push(...collectRows(v));
      }

      // 网易云连接页：网页安全登录 + PC 扫码 + Cookie 登录与教程齐全
      await panel.onAction('switchHub', { value: 'netease' });
      await panel.onAction('switchTab', { value: 'connect' });
      let ncmView = panel.render();
      validateView(ncmView, manifest.id);
      allBlockRows.push(...collectRows(ncmView));
      const ncmText = JSON.stringify(ncmView);
      const ncmCookieGuide = ncmView.sections.flatMap((s) => s.blocks).find((b) => b.type === 'collapsible' && b.id === 'ncmCookieGuide');
      assert.ok(ncmCookieGuide && ncmCookieGuide.blocks.filter((b) => b.type === 'notice').length >= 6, '多平台歌单迁移 v2.1.2：网易云 Cookie 登录附 6 步以上详细教程');
      assert.ok(ncmText.includes('网页安全登录') && ncmText.includes('Cookie 获取教程') && ncmText.includes('MUSIC_U'), '多平台歌单迁移 v2.1.2：网易云连接页保留网页登录与 MUSIC_U 教程');
      assert.ok(ncmText.includes('PC 扫码') && ncmText.includes('生成登录二维码') && ncmText.includes('扫码登录（解锁 VIP 歌单）'), '多平台歌单迁移 v2.1.2：网易云连接页恢复 PC 扫码入口与二维码折叠区');

      // QQ 音乐连接页：Cookie 教程齐全
      await panel.onAction('switchHub', { value: 'qq' });
      await panel.onAction('switchTab', { value: 'connect' });
      const qqConnectView = panel.render();
      validateView(qqConnectView, manifest.id);
      allBlockRows.push(...collectRows(qqConnectView));
      const qqText = JSON.stringify(qqConnectView);
      const qqCookieGuide = qqConnectView.sections.flatMap((s) => s.blocks).find((b) => b.type === 'collapsible' && b.id === 'qqCookieGuide');
      assert.ok(qqCookieGuide && qqCookieGuide.blocks.filter((b) => b.type === 'notice').length >= 6, '多平台歌单迁移 v2.1.1：QQ 音乐 Cookie 登录附 6 步以上详细教程');
      assert.ok(qqText.includes('Cookie 获取教程') && qqText.includes('qqmusic_key') && qqText.includes('uin'), '多平台歌单迁移 v2.1.1：QQ 音乐教程写明 uin + qqmusic_key 关键字段');
      assert.ok(!qqText.includes('手机号') && !qqText.includes('验证码') && !qqText.includes('短信'), '多平台歌单迁移 v2.1.1：QQ 音乐连接页仍无手机号 / 验证码 / 短信入口');

      // 汽水音乐连接页：Cookie 教程齐全；未生成二维码时 saveQr 给出友好提示
      await panel.onAction('switchHub', { value: 'qishui' });
      await panel.onAction('switchTab', { value: 'connect' });
      const qsConnectView = panel.render();
      validateView(qsConnectView, manifest.id);
      allBlockRows.push(...collectRows(qsConnectView));
      const qsText = JSON.stringify(qsConnectView);
      const qsCookieGuide = qsConnectView.sections.flatMap((s) => s.blocks).find((b) => b.type === 'collapsible' && b.id === 'qsCookieGuide');
      assert.ok(qsCookieGuide && qsCookieGuide.blocks.filter((b) => b.type === 'notice').length >= 7, '多平台歌单迁移 v2.1.1：汽水音乐 Cookie 登录附 7 步详细教程');
      assert.ok(qsText.includes('Cookie 获取教程') && qsText.includes('sessionid') && qsText.includes('api.qishui.com'), '多平台歌单迁移 v2.1.1：汽水音乐教程写明 sessionid 与鉴权域说明');
      await panel.onAction('saveQr', {});
      assert.ok(toasts.some((t) => String(t).includes('请先生成登录二维码')), '多平台歌单迁移 v2.1.1：二维码未生成时保存动作给出友好提示');

      // 通用歌单导入：文本清单 -> 并行匹配 -> 预览 -> 建单写入
      const createdNames = [];
      ctx.kugou.listUserPlaylists = async () => [];
      ctx.kugou.createPlaylist = async (name) => {
        createdNames.push(name);
        return { id: 'kg-new', listId: 'kg-new', name };
      };
      ctx.kugou.addTracksToPlaylist = async () => 0;
      await panel.onAction('switchHub', { value: 'universal' });
      let uniView = panel.render();
      validateView(uniView, manifest.id);
      const uniInput = uniView.sections.flatMap((s) => s.blocks).find((b) => b.type === 'text-input' && b.id === 'uniInput');
      assert.ok(uniInput && uniInput.multiline, '多平台歌单迁移 v2.1.1：通用导入提供多行文本输入');
      assert.ok(!JSON.stringify(uniView).includes('酷狗'), '多平台歌单迁移 v2.1.1：通用导入页不再出现酷狗链接文案');
      await panel.onAction('uniParse', { value: '青花瓷 - 周杰伦\n晴天 - 周杰伦\n稻香 - 周杰伦' });
      uniView = panel.render();
      validateView(uniView, manifest.id);
      allBlockRows.push(...collectRows(uniView));
      const uniText = JSON.stringify(uniView);
      assert.ok(uniText.includes('导入 3 首'), '多平台歌单迁移 v2.1.1：通用导入三条文本全部匹配并给出导入按钮');
      assert.ok(uniView.sections.flatMap((s) => s.blocks).some((b) => b.type === 'track-list' && b.items && b.items.length === 3), '多平台歌单迁移 v2.1.1：通用导入展示已匹配曲目预览');
      await panel.onAction('uniImport', {});
      uniView = panel.render();
      validateView(uniView, manifest.id);
      assert.ok(JSON.stringify(uniView).includes('导入完成') && JSON.stringify(uniView).includes('已写入'), '多平台歌单迁移 v2.1.1：通用导入完成并提示新歌单');
      assert.ok(createdNames.some((n) => n.includes('多平台歌单迁移')), '多平台歌单迁移 v2.1.1：通用导入按默认安全名称创建歌单');

      // 排版规范：所有按钮行最多 2 列（避免 3 列被截断），按钮文案长度受限
      for (const row of allBlockRows) {
        assert.ok(row.buttons.length <= 2, `多平台歌单迁移 v2.1.1：按钮行不超过 2 个（实际 ${row.buttons.length}：${row.buttons.map((b) => b.label).join(' / ')}）`);
        for (const btn of row.buttons) {
          assert.ok(String(btn.label || '').length <= 8, `多平台歌单迁移 v2.1.1：按钮文案精简不截断（${btn.label}）`);
        }
      }

      // 旧酷狗直转入场已移除：切到 kugou 应回退到总览
      await panel.onAction('switchHub', { value: 'kugou' });
      const fallbackView = panel.render();
      const fallbackNav = fallbackView.sections.flatMap((s) => s.blocks).find((b) => b.type === 'segmented' && b.id === 'hubNav');
      assert.ok(fallbackNav && fallbackNav.value === 'home', '多平台歌单迁移 v2.1.1：旧 kugou 入口回退到总览，不再渲染酷狗页面');

      // 返回总览与条带可用性
      await panel.onAction('switchHub', { value: 'home' });
      const backHome = panel.render();
      validateView(backHome, manifest.id);
      const badge = panel.getBadge();
      assert.ok(badge && typeof badge.text === 'string' && badge.text.length > 0, '多平台歌单迁移 v2.1.1：入口徽标正常');
      if (typeof globalThis.__meluneMultiImportCleanup === 'function') globalThis.__meluneMultiImportCleanup();

      ok('多平台歌单迁移 v2.1.2：改名兼容 · 网易云 PC 扫码恢复 · 三平台 Cookie 详细教程 · 网易云 / 汽水 / QQ 扫码高清存相册 · 按钮两列文案不截断 · 通用匹配导入闭环');
    }

    if (manifest.id === 'melune-song-recognition') {
      // 纯桌面平台 + 独立页面 + 资料库入口；不声明 media.local（避免桌面端被兼容规则隐藏）
      assert.strictEqual(manifest.name, '听歌识曲-PC', '听歌识曲：插件显示名为听歌识曲-PC');
      assert.strictEqual(manifest.version, '1.2.7', '听歌识曲：版本号 1.2.7');
      assert.deepStrictEqual(manifest.platforms, ['desktop'], '听歌识曲：仅声明桌面端平台');
      assert.strictEqual(manifest.presentation, 'page', '听歌识曲：独立页面呈现');
      assert.strictEqual(manifest.entrySurface, 'library', '听歌识曲：资料库入口挂载');
      assert.ok(!(manifest.permissions || []).includes('media.local'), '听歌识曲：不依赖本机音频读取权限');
      assert.ok((manifest.permissions || []).includes('kugou.api'), '听歌识曲：复用 kugou.api 走宿主识曲链路');
      // 整屏优先 + 系统音频回环：getDisplayMedia 约束含 displaySurface monitor 与 systemAudio include
      assert.ok(code.includes('displaySurface: \'monitor\''), '听歌识曲：getDisplayMedia 整屏优先（displaySurface monitor）');
      assert.ok(code.includes('systemAudio: \'include\''), '听歌识曲：getDisplayMedia 请求纳入系统音频回环');
      assert.ok(code.includes('openDisplayStream') && code.includes('openLoopbackStream') && code.includes('openMicStream'), '听歌识曲：屏幕回环/回环输入/麦克风三路采集齐全');
      assert.ok(code.includes('共享时包含系统音频'), '听歌识曲：弹窗前提示手动打开系统音频开关');

      const hero = panel.render().sections.flatMap((s) => s.blocks).find((b) => b.type === 'hero-banner');
      assert.ok(hero && hero.primaryAction && hero.primaryAction.action === 'start_match', '听歌识曲：初始主操作为开始识曲');

      // 已移除常驻识曲悬浮球：源码与面板均不再包含悬浮球相关标识
      assert.ok(!/persistentOrb|persistent_orb|floatingCapsule|setOrbVisible|checkOverlayPermission|openOverlaySettings|updateOrbState|onOrbAction|toggle_orb|悬浮球/.test(code), '听歌识曲：已彻底移除常驻识曲悬浮球相关代码');
      const toggles = panel.render().sections
        .flatMap((s) => s.blocks)
        .filter((b) => b.type === 'toggle');
      assert.ok(!toggles.some((t) => t.id === 'persistent_orb' || t.action === 'toggle_orb'), '听歌识曲：识曲偏好不再显示常驻识曲悬浮球开关');
      const bgToggle = toggles.find((t) => t.id === 'bg_match_mode');
      assert.ok(bgToggle, '听歌识曲：后台持续识曲开关存在');
      await panel.onAction('toggle_background');
      const savedPrefs = JSON.parse(ctx.store.get('songRecognition.prefs.v1') || '{}');
      assert.strictEqual(savedPrefs.backgroundMode, false, '听歌识曲：后台开关持久化到本机存储');
      assert.ok(!('persistentOrb' in savedPrefs), '听歌识曲：偏好存储不再写入 persistentOrb 字段');

      // 开始识曲不抛错，停止识曲清理采集；清空历史不抛错
      await panel.onAction('start_match');
      await panel.onAction('stop_match');
      await panel.onAction('clear_history');
      assert.ok(JSON.parse(ctx.store.get('songRecognition.history.v1') || '[]').length === 0, '听歌识曲：历史记录已清空');

      // v1.2.7：识别结果手动纠错
      ctx.audioMatch.getSnapshot = async () => ({ pcmBase64: 'AAAA', bytesCount: 16000, durationMs: 3200, level: 0.4, active: true });
      await panel.onAction('start_match');
      await new Promise((r) => setTimeout(r, 700));
      let sView = panel.render();
      validateView(sView, manifest.id);
      const resList = sView.sections.flatMap((s) => s.blocks).find((b) => b.type === 'track-list' && b.items.some((i) => i.id.startsWith('rec1_')));
      assert.ok(resList, '听歌识曲 1.2.7：桥接识曲命中后展示本次识别结果');
      assert.ok(resList.items[0].secondaryAction && resList.items[0].secondaryAction.action === 'open_correct', '听歌识曲 1.2.7：每条识别结果右侧提供纠错入口');
      const resBtn = sView.sections.flatMap((s) => s.blocks).find((b) => b.type === 'button-row' && b.buttons.some((x) => x.action === 'open_correct'));
      assert.ok(resBtn && resBtn.buttons.some((x) => x.action === 'favorite_result'), '听歌识曲 1.2.7：结果区提供「结果不对？纠错」与收藏按钮');
      await panel.onAction('open_correct', { index: 0 });
      await new Promise((r) => setTimeout(r, 60));
      sView = panel.render();
      validateView(sView, manifest.id);
      const corrBar = sView.sections.flatMap((s) => s.blocks).find((b) => b.type === 'search-bar' && b.action === 'search_correction');
      assert.ok(corrBar && corrBar.value.includes('测试识别曲'), '听歌识曲 1.2.7：打开纠错自动带入原结果作为搜索词');
      const corrList = sView.sections.flatMap((s) => s.blocks).find((b) => b.type === 'track-list' && b.items.some((i) => i.action === 'choose_correction'));
      assert.ok(corrList && corrList.items.length > 0, '听歌识曲 1.2.7：纠错搜索展示候选歌曲');
      await panel.onAction('search_correction', { value: '测试识别曲' });
      await new Promise((r) => setTimeout(r, 50));
      await panel.onAction('choose_correction', { index: 0 });
      sView = panel.render();
      validateView(sView, manifest.id);
      const correctedList = sView.sections.flatMap((s) => s.blocks).filter((b) => b.type === 'track-list' && b.items.some((i) => i.badge === '已纠错'))[0];
      assert.ok(correctedList && correctedList.items.some((i) => i.badge === '已纠错'), '听歌识曲 1.2.7：选择候选后结果替换并标记已纠错');
      let sHist = JSON.parse(ctx.store.get('songRecognition.history.v1') || '[]');
      assert.ok(sHist.length > 0 && sHist[0].corrected === true && sHist[0].title.includes('测试识别曲'), '听歌识曲 1.2.7：纠错结果写入历史并标记手动纠错');

      // 历史增强：时间 / 通道 / 置信度 / 收藏状态，复制 / 导出 / 收藏 / 单条删除
      const histList = sView.sections.flatMap((s) => s.blocks).find((b) => b.type === 'track-list' && b.items.some((i) => String(i.id).startsWith('hist_')));
      assert.ok(histList && /宿主桥接采集/.test(String(histList.items[0].subtitle)) && /置信度/.test(String(histList.items[0].subtitle)), '听歌识曲 1.2.7：历史条目显示采集通道与置信度');
      await panel.onAction('select_history', { index: 0 });
      sView = panel.render();
      const selNotice = sView.sections.flatMap((s) => s.blocks).find((b) => b.type === 'notice' && b.title === '已选历史记录');
      assert.ok(selNotice && /宿主桥接采集/.test(selNotice.text) && /未收藏/.test(selNotice.text), '听歌识曲 1.2.7：选中历史展示时间 / 通道 / 置信度 / 收藏状态');
      const histRow = sView.sections.flatMap((s) => s.blocks).find((b) => b.type === 'button-row' && b.buttons.some((x) => x.action === 'toggle_favorite'));
      assert.ok(histRow && ['toggle_favorite', 'copy_history_item', 'delete_history_item'].every((a) => histRow.buttons.some((x) => x.action === a)), '听歌识曲 1.2.7：已选历史提供收藏 / 复制 / 删除操作');
      await panel.onAction('toggle_favorite');
      sHist = JSON.parse(ctx.store.get('songRecognition.history.v1') || '[]');
      assert.strictEqual(sHist[0].favorited, true, '听歌识曲 1.2.7：收藏状态写入历史');
      const toastBeforeCopy = toasts.length;
      await panel.onAction('copy_history_item');
      assert.ok(toasts.slice(toastBeforeCopy).some((t) => String(t).includes('已复制：')), '听歌识曲 1.2.7：复制单条历史歌曲信息');
      const toastBeforeExport = toasts.length;
      await panel.onAction('export_history');
      assert.ok(toasts.slice(toastBeforeExport).some((t) => String(t).includes('已导出并复制')), '听歌识曲 1.2.7：导出全部识别历史');
      await panel.onAction('delete_history_item');
      sHist = JSON.parse(ctx.store.get('songRecognition.history.v1') || '[]');
      assert.strictEqual(sHist.length, 0, '听歌识曲 1.2.7：删除单条历史后记录移除');

      // 采集诊断：明确当前通道 / 权限状态 / 最近事件
      sView = panel.render();
      const diagKv = sView.sections.flatMap((s) => s.blocks).find((b) => b.type === 'kv-grid' && b.items.some((i) => i.label === '采集通道'));
      assert.ok(diagKv && diagKv.items.some((i) => i.label === '采集通道' && i.value === '宿主桥接采集') && diagKv.items.some((i) => i.label === '权限状态' && i.value === '已授权'), '听歌识曲 1.2.7：采集诊断显示当前通道为宿主桥接采集与授权状态');
      assert.ok(diagKv.items.some((i) => i.label === '采集设备') && diagKv.items.some((i) => i.label === '最近事件'), '听歌识曲 1.2.7：采集诊断显示采集设备与最近事件');

      // 权限拒绝 / 设备被占用 / 音频流中断给出可执行修复提示
      const errCtx = makeCtx();
      errCtx.ctx.audioMatch.startCapture = async () => ({ granted: false, error: 'NotAllowedError: permission denied' });
      const errPlugin = loadPlugin(code, errCtx.ctx);
      await errPlugin.setup(errCtx.ctx);
      const errPanel = errCtx.getPanel();
      await errPanel.onAction('start_match');
      const errView = errPanel.render();
      validateView(errView, manifest.id);
      const errNotice = errView.sections.flatMap((s) => s.blocks).find((b) => b.type === 'notice' && b.title === '采集修复建议');
      assert.ok(errNotice && /权限被拒绝/.test(errNotice.text) && /隐私与安全/.test(errNotice.text), '听歌识曲 1.2.7：权限被拒时给出系统授权路径与系统音频开关的修复提示');
      const errKv = errView.sections.flatMap((s) => s.blocks).find((b) => b.type === 'kv-grid' && b.items.some((i) => i.label === '权限状态'));
      assert.ok(errKv && errKv.items.some((i) => i.label === '权限状态' && i.value === '权限被拒绝'), '听歌识曲 1.2.7：权限被拒时诊断状态同步显示');
      assert.ok(code.includes('explainCaptureError') && code.includes('设备被占用') && code.includes('音频流已中断'), '听歌识曲 1.2.7：设备占用与音频流中断修复提示逻辑在位');
      if (typeof errPlugin.teardown === 'function') await errPlugin.teardown();

      ok('听歌识曲：纯桌面入口 · 三路采集与诊断 · 结果手动纠错 · 历史增强（导出/复制/收藏/删除）· 开始/停止/清空历史闭环');
    }

    if (manifest.id === 'melune-updater') {
      // 跨平台（手机 + 桌面）+ 独立页面 + 资料库入口；不申请 kugou / 播控权限
      assert.strictEqual(manifest.name, '插件更新', '插件更新 1.0.10：插件显示名为四字「插件更新」');
      assert.strictEqual(manifest.version, '1.2.5', '插件更新 1.2.5：版本号 1.2.5');
      assert.deepStrictEqual(manifest.platforms, ['android', 'desktop'], '更新器 1.0.8：声明手机端与桌面端双平台');
      assert.strictEqual(manifest.presentation, 'page', '更新器：独立页面呈现');
      assert.strictEqual(manifest.entrySurface, 'library', '更新器：资料库入口挂载');
      const perms = manifest.permissions || [];
      assert.ok(perms.includes('storage') && perms.includes('network') && perms.includes('ui.panel'), '更新器：声明 storage/network/ui.panel 权限');
      assert.ok(!perms.includes('kugou.api') && !perms.includes('player.control'), '更新器：不依赖 kugou / 播控权限');

      // 先等 setup 内首次空巡检结束，避免 busy 重入守卫挡住手动重拉
      await new Promise((r) => setTimeout(r, 50));
      // 填充两个源的 mock 注册表：genre-radio 版本升级、multi-import 同版最新、updater 同版最新、song-recognition 本地未装
      const SHA = (ch) => ch.repeat(64);
      const OFFICIAL_URL = 'https://raw.githubusercontent.com/HaydenXue/melune-plugins/main/melune-desktop-registry.json';
      const THIRDPARTY_URL = 'https://raw.githubusercontent.com/forget-worried/mielune-thirdparty-plugins/main/mielune-thirdparty-plugins/melune-registry.json';
      registryByUrl[OFFICIAL_URL] = { protocol: 'melune-registry/v1', id: 'off', name: '官方', plugins: [] };
      registryByUrl[THIRDPARTY_URL] = {
        protocol: 'melune-registry/v1',
        id: 'tp',
        name: '第三方',
        plugins: [
          { protocol: 'melune-ext/v1', id: 'melune-genre-radio', name: '曲风电台', version: '1.1.1', sha256: SHA('d'), permissions: ['ui.panel'], downloadUrl: 'https://example.com/a.js' },
          { protocol: 'melune-ext/v1', id: 'melune-multi-import', name: '多平台歌单迁移', version: '1.1.11', sha256: SHA('b'), permissions: ['ui.panel'], downloadUrl: 'https://example.com/b.js' },
          { protocol: 'melune-ext/v1', id: 'melune-updater', name: '更新器-PC', version: '1.0.0', sha256: SHA('c'), permissions: ['ui.panel'], downloadUrl: 'https://example.com/c.js' },
          { protocol: 'melune-ext/v1', id: 'melune-song-recognition', name: '听歌识曲-PC', version: '1.2.5', sha256: SHA('e'), permissions: ['ui.panel'], downloadUrl: 'https://example.com/e.js' },
        ],
      };

      // 触发一次刷新（setup 内首次巡检早于 mock 数据填充，需手动重拉）
      await panel.onAction('refresh');
      await new Promise((r) => setTimeout(r, 30));
      const view = panel.render();
      validateView(view, manifest.id);
      const lists = view.sections.flatMap((s) => s.blocks).filter((b) => b.type === 'action-list' || b.type === 'track-list');
      const titles = view.sections.map((s) => s.title).filter(Boolean);
      const mainTabs = view.sections.flatMap((s) => s.blocks).find((b) => b.type === 'segmented' && b.id === 'mainTab');
      assert.ok(mainTabs && mainTabs.options.map((o) => o.label).join('/') === '已装/更新/源端/备份/历史/设置', '插件更新 1.2.5：主面板改为 6 个分类页签（已装/更新/源端/备份/历史/设置）');

      const updateView = await showTab(panel, 'updates');
      const updateLists = updateView.sections.flatMap((s) => s.blocks).filter((b) => b.type === 'action-list' || b.type === 'track-list');
      const updatable = updateLists.find((l) => l.items.some((i) => i.id === 'up-melune-genre-radio'));
      assert.ok(updatable, '更新器：曲风电台被识别为可更新条目');
      const updateTitles = updateView.sections.map((s) => s.title).filter(Boolean);
      assert.ok(updateTitles.includes('可更新插件'), '更新器：更新页含可更新插件分组标题');
      const missingView = await showTab(panel, 'sources');
      const missingLists = missingView.sections.flatMap((s) => s.blocks).filter((b) => b.type === 'action-list' || b.type === 'track-list');
      const missing = missingLists.find((l) => l.items.some((i) => i.id === 'miss-melune-song-recognition'));
      assert.ok(missing, '更新器：听歌识曲归入本机未装分组');

      const installedView = await showTab(panel, 'installed');
      const installedListsNow = installedView.sections.flatMap((s) => s.blocks).filter((b) => b.type === 'action-list' || b.type === 'track-list');
      const latestList = installedListsNow.find((l) => l.items.some((i) => i.id === 'log-melune-multi-import' || i.id === 'log-melune-updater'));
      assert.ok(latestList, '更新器：多平台歌单迁移 / 更新器自身归入已装插件清单');
      const latestItem = latestList && latestList.items.find((i) => i.id === 'log-melune-multi-import');
      assert.ok(latestItem && latestItem.badge === '已最新' && latestItem.badgeTone === 'success', '更新器 1.0.6：已是最新插件在合并分组内带「已最新」徽标');
      assert.ok(!titles.includes('已是最新'), '更新器 1.0.6：不再单独出现「已是最新」分组（已合并）');

      // 单插件更新走宿主桥接 installOrUpdate
      await panel.onAction('updateOne', { id: 'melune-genre-radio' });
      assert.ok(installedCalls.install.includes('melune-genre-radio'), '更新器：单插件更新调用宿主 installOrUpdate 桥接');

      // 全量一键更新走宿主桥接 updateAllAvailable
      await panel.onAction('updateAll');
      assert.strictEqual(installedCalls.all, 1, '更新器：全量更新调用宿主 updateAllAvailable 桥接');

      // 降级路径：宿主未开放 ctx.plugins 时，面板给出明确警告提示，不抛错；
      // 同时退化为源巡检：源条目完整列出并生成复制安装链接动作
      const degraded = makeCtx();
      degraded.ctx.plugins = null;
      degraded.registryByUrl[THIRDPARTY_URL] = {
        protocol: 'melune-registry/v1',
        id: 'tp',
        name: '第三方',
        plugins: [
          { protocol: 'melune-ext/v1', id: 'melune-song-recognition', name: '听歌识曲-PC', version: '1.2.5', sha256: SHA('e'), permissions: ['ui.panel'], downloadUrl: 'https://example.com/e.js' },
        ],
      };
      const dPlugin = loadPlugin(code, degraded.ctx);
      await dPlugin.setup(degraded.ctx);
      await new Promise((r) => setTimeout(r, 40));
      const dPanel = degraded.getPanel();
      const dSettingsView = await showTab(dPanel, 'settings');
      const notices = dSettingsView.sections.flatMap((s) => s.blocks).filter((b) => b.type === 'notice');
      assert.ok(notices.some((n) => n.tone === 'warning'), '更新器：无桥接时展示桥接缺失警告提示');
      const dView = await showTab(dPanel, 'sources');
      const dList = dView.sections.flatMap((s) => s.blocks).find((b) => b.type === 'track-list');
      assert.ok(dList && dList.items.length === 1, '更新器：无桥接时源条目完整列出');
      const dItem = dList.items[0];
      assert.strictEqual(dItem.action, 'openInstallLink', '更新器：源条目动作指向安装深链');
      assert.strictEqual(dItem.actionLabel, '复制安装链接', '更新器：无深链打开桥接时按钮为复制安装链接');
      assert.strictEqual(dItem.payload.pluginId, 'melune-song-recognition', '更新器：深链携带插件 ID');
      assert.ok(dItem.payload.registryUrl === THIRDPARTY_URL, '更新器：深链携带源地址');

      // —— v1.0.2：桌面插件中心直连（Pinia plugins store）识别已装 + 点更新直走宿主校验管线 ——
      const storeCalls = { confirm: [], refresh: 0, cancelled: 0 };
      const storeInstalled = [
        { manifest: { id: 'melune-genre-radio', name: '曲风电台', version: '1.1.0', sha256: SHA('a') }, enabled: true, registryUrl: '', updatedAt: 0 },
        { manifest: { id: 'melune-multi-import', name: '多平台歌单迁移', version: '1.1.11', sha256: SHA('b') }, enabled: true, registryUrl: '', updatedAt: 0 },
        { manifest: { id: 'melune-updater', name: '更新器-PC', version: '1.0.0', sha256: SHA('c') }, enabled: true, registryUrl: '', updatedAt: 0 },
      ];
      const storeMock = {
        installed: storeInstalled,
        registries: [{ id: 'tp', url: THIRDPARTY_URL }],
        pendingReview: null,
        getAvailableUpdate: () => null,
        refreshAllRegistries: async () => {
          storeCalls.refresh += 1;
          return { syncedCount: 1, updatesCount: 0 };
        },
        confirmPendingInstall: async () => {
          const req = storeMock.pendingReview; // 同步阶段捕获（对齐宿主实现）
          storeCalls.confirm.push(req);
          await new Promise((r) => setTimeout(r, 5));
          return true;
        },
        cancelInstallReview: () => {
          storeCalls.cancelled += 1;
          storeMock.pendingReview = null;
        },
      };
      const fakeApp = { config: { globalProperties: { $pinia: { _s: new Map([['plugins', storeMock]]) } } } };
      globalThis.document = { getElementById: (id) => (id === 'app' ? { __vue_app__: fakeApp } : null) };
      try {
        const sCtx = makeCtx();
        sCtx.ctx.plugins = null;
        sCtx.registryByUrl[OFFICIAL_URL] = { protocol: 'melune-registry/v1', id: 'off', name: '官方', plugins: [] };
        sCtx.registryByUrl[THIRDPARTY_URL] = {
          protocol: 'melune-registry/v1',
          id: 'tp',
          name: '第三方',
          plugins: [
            { protocol: 'melune-ext/v1', id: 'melune-genre-radio', name: '曲风电台', version: '1.1.1', sha256: SHA('d'), permissions: ['ui.panel'], downloadUrl: 'https://example.com/a.js' },
            { protocol: 'melune-ext/v1', id: 'melune-multi-import', name: '多平台歌单迁移', version: '1.1.11', sha256: SHA('b'), permissions: ['ui.panel'], downloadUrl: 'https://example.com/b.js' },
            { protocol: 'melune-ext/v1', id: 'melune-updater', name: '更新器-PC', version: '1.0.0', sha256: SHA('c'), permissions: ['ui.panel'], downloadUrl: 'https://example.com/c.js' },
            { protocol: 'melune-ext/v1', id: 'melune-song-recognition', name: '听歌识曲-PC', version: '1.2.5', sha256: SHA('e'), permissions: ['ui.panel'], downloadUrl: 'https://example.com/e.js' },
          ],
        };
        const sPlugin = loadPlugin(code, sCtx.ctx);
        await sPlugin.setup(sCtx.ctx);
        await new Promise((r) => setTimeout(r, 40));
        const sPanel = sCtx.getPanel();
        const sView0 = await showTab(sPanel, 'settings');

        const sKv = sView0.sections.flatMap((s) => s.blocks).find((b) => b.type === 'kv-grid');
        assert.ok(sKv && sKv.items.some((i) => i.value === '插件中心'), '更新器 1.0.2：识别到桌面插件中心直连通道');
        assert.ok(sKv && sKv.items.some((i) => i.value === '3 款'), '更新器 1.0.2：直连插件中心读到本机已装 3 款');
        const sUpdateView = await showTab(sPanel, 'updates');
        const sUpList = sUpdateView.sections.flatMap((s) => s.blocks).find((b) => b.type === 'track-list' && b.items.some((i) => i.id === 'up-melune-genre-radio'));
        assert.ok(sUpList, '更新器 1.0.2：直连通道下识别出可更新插件');
        const sUpItem = sUpList.items.find((i) => i.id === 'up-melune-genre-radio');
        assert.strictEqual(sUpItem.action, 'updateOne', '更新器 1.0.2：可更新条目动作指向一键更新');
        assert.strictEqual(sUpItem.actionLabel, '更新', '更新器 1.0.2：可更新条目按钮为「更新」');
        const sBadge = sPanel.getBadge();
        assert.ok(sBadge && sBadge.text === '1 个更新', '更新器 1.2.4：入口角标提示可更新数量（N 个更新）');

        await sPanel.onAction('updateOne', { id: 'melune-genre-radio' });
        assert.strictEqual(storeCalls.confirm.length, 1, '更新器 1.0.2：点击更新走宿主 confirmPendingInstall 校验管线');
        const reviewReq = storeCalls.confirm[0];
        assert.ok(reviewReq && reviewReq.manifest && reviewReq.manifest.id === 'melune-genre-radio' && reviewReq.isUpdate === true, '更新器 1.0.2：安装请求携带目标清单并标记 isUpdate');
        assert.strictEqual(storeMock.pendingReview, null, '更新器 1.0.2：确认后审阅弹窗状态立即清空，不残留弹窗');
        assert.ok(sCtx.toasts.some((t) => t.includes('已更新') && t.includes('曲风电台')), '更新器 1.0.2：更新成功给出完成提示');

        await sPanel.onAction('updateAll');
        assert.strictEqual(storeCalls.confirm.length, 2, '更新器 1.0.2：一键更新全部逐条走宿主 confirmPendingInstall');

        // 自动检查开关：开启 → 持久化 + 立即巡检 + 发现新版提醒；关闭 → 持久化
        await sPanel.onAction('toggleAutoCheck', { id: 'autoCheck', value: true });
        const autoSaved = JSON.parse(sCtx.store.get('updater.auto.v1') || '{}');
        assert.strictEqual(autoSaved.enabled, true, '更新器 1.0.2：自动检查开关开启持久化');
        const sView1 = await showTab(sPanel, 'settings');
        const toggleBlk = sView1.sections.flatMap((s) => s.blocks).find((b) => b.type === 'toggle' && b.id === 'autoCheck');
        assert.ok(toggleBlk && toggleBlk.value === true, '更新器 1.0.2：面板开关显示开启态');
        assert.ok(sCtx.toasts.some((t) => t.includes('发现插件更新')), '更新器 1.0.2：自动检查发现新版发出提醒');
        await sPanel.onAction('toggleAutoCheck', { id: 'autoCheck', value: false });
        const autoSaved2 = JSON.parse(sCtx.store.get('updater.auto.v1') || '{}');
        assert.strictEqual(autoSaved2.enabled, false, '更新器 1.0.2：自动检查开关关闭持久化');
        if (typeof sPlugin.teardown === 'function') await sPlugin.teardown();
      } finally {
        delete globalThis.document;
      }

      // —— v1.0.7：自动检查分组内的自动静默更新（扫描到新版即后台静默更新，不弹窗） ——
      {
        const sCalls = { confirm: [] };
        const sStore = {
          installed: [
            { manifest: { id: 'melune-genre-radio', name: '曲风电台', version: '1.1.0', sha256: SHA('a') }, enabled: true, registryUrl: '', updatedAt: 0 },
            { manifest: { id: 'melune-multi-import', name: '多平台歌单迁移', version: '1.1.11', sha256: SHA('b') }, enabled: true, registryUrl: '', updatedAt: 0 },
          ],
          registries: [{ id: 'tp', url: THIRDPARTY_URL }],
          pendingReview: null,
          getAvailableUpdate: () => null,
          refreshAllRegistries: async () => ({ syncedCount: 1, updatesCount: 0 }),
          confirmPendingInstall: async () => {
            const req = sStore.pendingReview; // 同步阶段捕获（对齐宿主实现）
            sCalls.confirm.push(req);
            await new Promise((r) => setTimeout(r, 5));
            if (req && req.manifest) {
              const idx = sStore.installed.findIndex((p) => p.manifest && p.manifest.id === req.manifest.id);
              if (idx >= 0) sStore.installed.splice(idx, 1, { manifest: Object.assign({}, req.manifest), enabled: true, registryUrl: req.registryUrl || '', updatedAt: Date.now() });
            }
            return true;
          },
          cancelInstallReview: () => { sStore.pendingReview = null; },
        };
        const sApp = { config: { globalProperties: { $pinia: { _s: new Map([['plugins', sStore]]) } } } };
        globalThis.document = { getElementById: (id) => (id === 'app' ? { __vue_app__: sApp } : null) };
        try {
          const vCtx = makeCtx();
          vCtx.ctx.plugins = null;
          const vRegistry = () => ({
            protocol: 'melune-registry/v1', id: 'tp', name: '第三方',
            plugins: [
              { protocol: 'melune-ext/v1', id: 'melune-genre-radio', name: '曲风电台', version: '1.1.1', sha256: SHA('d'), permissions: ['ui.panel'], downloadUrl: 'https://example.com/a.js' },
              { protocol: 'melune-ext/v1', id: 'melune-multi-import', name: '多平台歌单迁移', version: '1.1.11', sha256: SHA('b'), permissions: ['ui.panel'], downloadUrl: 'https://example.com/b.js' },
            ],
          });
          vCtx.registryByUrl[OFFICIAL_URL] = { protocol: 'melune-registry/v1', id: 'off', name: '官方', plugins: [] };
          vCtx.registryByUrl[THIRDPARTY_URL] = vRegistry();
          const vPlugin = loadPlugin(code, vCtx.ctx);
          await vPlugin.setup(vCtx.ctx);
          await new Promise((r) => setTimeout(r, 60));
          const vPanel = vCtx.getPanel();
          let vView = await showTab(vPanel, 'settings');
          const autoSection = vView.sections.find((s) => s.title === '自动检查');
          assert.ok(autoSection && autoSection.blocks.some((b) => b.type === 'toggle' && b.id === 'autoCheck'), '更新器 1.0.7：自动检查分组保留自动检查开关');
          const silentToggle0 = autoSection && autoSection.blocks.find((b) => b.type === 'toggle' && b.id === 'autoSilent');
          assert.ok(silentToggle0 && silentToggle0.value === false && silentToggle0.action === 'toggleAutoSilent', '更新器 1.0.7：自动检查分组内新增「自动静默更新」开关（默认关闭）');
          assert.ok(autoSection.blocks.some((b) => b.type === 'kv-grid' && b.items.some((i) => i.label === '静默更新' && i.value === '未开启')), '更新器 1.0.7：通道状态区显示静默自动更新状态（未开启）');
          // v1.0.8：自定义自动拉取间隔（默认 60 分钟，可改为分钟 / 小时 / 天）
          const intervalBlk0 = autoSection.blocks.find((b) => b.type === 'text-input' && b.id === 'autoIntervalInput');
          assert.ok(intervalBlk0 && intervalBlk0.action === 'setAutoInterval' && intervalBlk0.value === '60', '更新器 1.0.8：自动检查分组提供自定义间隔输入框，默认 60 分钟');
          assert.ok(autoSection.blocks.some((b) => b.type === 'kv-grid' && b.items.some((i) => i.label === '检查间隔' && i.value === '1 小时')), '更新器 1.0.8：通道状态区显示当前自动检查间隔');
          await vPanel.onAction('setAutoInterval', { value: '15分钟' });
          assert.strictEqual(JSON.parse(vCtx.store.get('updater.auto.v1') || '{}').intervalMin, 15, '更新器 1.0.8：自定义间隔「15分钟」解析并持久化为 15');
          await vPanel.onAction('setAutoInterval', { value: 'abc' });
          assert.strictEqual(JSON.parse(vCtx.store.get('updater.auto.v1') || '{}').intervalMin, 15, '更新器 1.0.8：非法间隔不覆盖已保存设置');
          await vPanel.onAction('setAutoInterval', { value: '2小时' });
          const intervalSaved = JSON.parse(vCtx.store.get('updater.auto.v1') || '{}');
          assert.strictEqual(intervalSaved.intervalMin, 120, '更新器 1.0.8：自定义间隔「2小时」换算为 120 分钟并持久化');
          const intervalBlk1 = vPanel.render().sections.find((s) => s.title === '自动检查').blocks.find((b) => b.type === 'text-input' && b.id === 'autoIntervalInput');
          assert.ok(intervalBlk1 && intervalBlk1.value === '120', '更新器 1.0.8：保存后面板输入框显示新的间隔');
          await vPanel.onAction('setAutoInterval', { value: '0' });
          assert.strictEqual(JSON.parse(vCtx.store.get('updater.auto.v1') || '{}').intervalMin, 120, '更新器 1.0.8：超出范围（0 分钟）的间隔被拒绝');
          await vPanel.onAction('setAutoInterval', { value: '1天' });
          assert.strictEqual(JSON.parse(vCtx.store.get('updater.auto.v1') || '{}').intervalMin, 1440, '更新器 1.0.8：自定义间隔「1天」换算为 1440 分钟');

          // 仅开启自动检查：仍为弹窗提醒模式，不自动安装
          await vPanel.onAction('toggleAutoCheck', { id: 'autoCheck', value: true });
          await new Promise((r) => setTimeout(r, 40));
          assert.ok(vCtx.toasts.some((t) => t.includes('发现插件更新')), '更新器 1.0.7：仅开自动检查时仍弹出更新提醒');
          assert.strictEqual(sCalls.confirm.length, 0, '更新器 1.0.7：未开静默更新时不会自动安装插件');
          const beforeRepeat = vCtx.toasts.length;
          await vPanel.onAction('refresh');
          assert.ok(vCtx.toasts.slice(beforeRepeat).some((t) => t.includes('发现插件更新')), '更新器 1.0.8：同样一批可更新插件再次巡检仍会弹出更新提示');

          // 再开启自动静默更新：立即把扫描到的可更新插件静默更新掉
          const toastsBefore = vCtx.toasts.length;
          await vPanel.onAction('toggleAutoSilent', { id: 'autoSilent', value: true });
          await new Promise((r) => setTimeout(r, 200));
          const silentSaved = JSON.parse(vCtx.store.get('updater.auto.v1') || '{}');
          assert.strictEqual(silentSaved.silent, true, '更新器 1.0.7：自动静默更新开关开启持久化 silent=true');
          const upConfirm = sCalls.confirm.find((c) => c && c.manifest && c.manifest.id === 'melune-genre-radio');
          assert.ok(upConfirm && upConfirm.isUpdate === true, '更新器 1.0.7：静默更新扫描到的可更新插件走宿主 confirmPendingInstall 且标记 isUpdate');
          const newToasts = vCtx.toasts.slice(toastsBefore);
          assert.ok(!newToasts.some((t) => t.includes('已更新')), '更新器 1.0.7：静默更新成功不弹「已更新」Toast');
          assert.ok(!newToasts.some((t) => t.includes('发现插件更新')), '更新器 1.0.7：静默更新模式不再弹「发现插件更新」提醒');
          vView = vPanel.render();
          const vKv = vView.sections.flatMap((s) => s.blocks).find((b) => b.type === 'kv-grid' && b.items.some((i) => i.label === '上次静默'));
          assert.ok(vKv && vKv.items.some((i) => i.label === '上次静默' && /\d{2}-\d{2} \d{2}:\d{2}/.test(i.value)), '更新器 1.0.7：面板记录上次静默更新时间');
          const silentToggle1 = vView.sections.find((s) => s.title === '自动检查').blocks.find((b) => b.type === 'toggle' && b.id === 'autoSilent');
          assert.ok(silentToggle1 && silentToggle1.value === true, '更新器 1.0.7：面板开关显示静默更新开启态');
          assert.ok(vView.sections.flatMap((s) => s.blocks).some((b) => b.type === 'kv-grid' && b.items.some((i) => i.label === '静默更新' && i.value === '已开启')), '更新器 1.0.7：状态区显示静默更新已开启');

          // 再次自动巡检发现新的可更新插件（多平台歌单迁移 1.1.11 → 1.1.12）：无需手动点更新，自动静默更新
          vCtx.registryByUrl[THIRDPARTY_URL] = {
            protocol: 'melune-registry/v1', id: 'tp', name: '第三方',
            plugins: [
              { protocol: 'melune-ext/v1', id: 'melune-genre-radio', name: '曲风电台', version: '1.1.1', sha256: SHA('d'), permissions: ['ui.panel'], downloadUrl: 'https://example.com/a.js' },
              { protocol: 'melune-ext/v1', id: 'melune-multi-import', name: '多平台歌单迁移', version: '1.1.13', sha256: SHA('b'), permissions: ['ui.panel'], downloadUrl: 'https://example.com/b.js' },
            ],
          };
          const before2 = vCtx.toasts.length;
          await vPanel.onAction('refresh');
          await new Promise((r) => setTimeout(r, 220));
          const miConfirm = sCalls.confirm.find((c) => c && c.manifest && c.manifest.id === 'melune-multi-import');
          assert.ok(miConfirm && miConfirm.manifest.version === '1.1.13', '更新器 1.0.7：自动巡检扫描到新版后自动静默更新，无需手动点击');
          assert.ok(sCalls.confirm.length === 2, '更新器 1.0.7：每款可更新插件只静默更新一次，不循环重复安装');
          assert.ok(!vCtx.toasts.slice(before2).some((t) => t.includes('发现插件更新') || t.includes('已更新')), '更新器 1.0.7：自动巡检触发的静默更新同样不弹提醒与成功 Toast');
          await new Promise((r) => setTimeout(r, 60));
          const lastSaved = JSON.parse(vCtx.store.get('updater.auto.v1') || '{}');
          assert.ok(lastSaved.lastSilentAt > 0 && lastSaved.lastSilentUpdated === 1, '更新器 1.0.7：上次静默更新时间与数量持久化到本机存储');

          // 关闭静默更新：持久化并恢复弹窗提醒
          await vPanel.onAction('toggleAutoSilent', { id: 'autoSilent', value: false });
          const offSaved = JSON.parse(vCtx.store.get('updater.auto.v1') || '{}');
          assert.strictEqual(offSaved.silent, false, '更新器 1.0.7：自动静默更新开关关闭持久化 silent=false');
          const offToggle = vPanel.render().sections.find((s) => s.title === '自动检查').blocks.find((b) => b.type === 'toggle' && b.id === 'autoSilent');
          assert.ok(offToggle && offToggle.value === false, '更新器 1.0.7：关闭后面板开关显示关闭态');
          if (typeof vPlugin.teardown === 'function') await vPlugin.teardown();
        } finally {
          delete globalThis.document;
        }
      }

      // —— v1.0.8：跨平台（手机端 Android 适配：官方手机源自动切换 · 手机插件中心直连识别已装并一键更新 · Capacitor 唤起深链） ——
      {
        const OFFICIAL_MOBILE_URL = 'https://raw.githubusercontent.com/HaydenXue/melune-plugins/main/melune-registry.json';
        const aCalls = { confirm: [], requested: [], opened: [] };
        const aStore = {
          installed: [
            { manifest: { id: 'melune-genre-radio', name: '曲风电台', version: '1.1.0', sha256: SHA('a') }, enabled: true, registryUrl: '', updatedAt: 0 },
            { manifest: { id: 'melune-multi-import', name: '多平台歌单迁移', version: '1.1.11', sha256: SHA('b') }, enabled: true, registryUrl: '', updatedAt: 0 },
          ],
          registries: [{ id: 'tp', url: THIRDPARTY_URL }],
          pendingReview: null,
          getAvailableUpdate: () => null,
          refreshAllRegistries: async () => ({ syncedCount: 1, updatesCount: 0 }),
          confirmPendingInstall: async () => {
            const req = aStore.pendingReview;
            aCalls.confirm.push(req);
            await new Promise((r) => setTimeout(r, 5));
            if (req && req.manifest) {
              const idx = aStore.installed.findIndex((p) => p.manifest && p.manifest.id === req.manifest.id);
              if (idx >= 0) aStore.installed.splice(idx, 1, { manifest: Object.assign({}, req.manifest), enabled: true, registryUrl: req.registryUrl || '', updatedAt: Date.now() });
            }
            return true;
          },
          cancelInstallReview: () => { aStore.pendingReview = null; },
        };
        const aApp = { config: { globalProperties: { $pinia: { _s: new Map([['plugins', aStore]]) } } } };
        globalThis.document = { getElementById: (id) => (id === 'app' ? { __vue_app__: aApp } : null) };
        globalThis.Capacitor = {
          getPlatform: () => 'android',
          Plugins: { App: { openUrl: async (arg) => { aCalls.opened.push(arg && arg.url); return { completed: true }; } } },
        };
        try {
          const aCtx = makeCtx();
          aCtx.ctx.env = { platform: 'android', os: 'android', isDesktop: false };
          aCtx.ctx.plugins = null;
          aCtx.ctx.http.getJson = async (url) => {
            const clean = String(url).replace(/[?&]t=\d+$/, '');
            aCalls.requested.push(clean);
            if (clean === OFFICIAL_MOBILE_URL) {
              return {
                protocol: 'melune-registry/v1', id: 'off-m', name: '官方手机源',
                plugins: [
                  { protocol: 'melune-ext/v1', id: 'melune-multi-import', name: '多平台歌单迁移', version: '1.1.12', sha256: SHA('b'), permissions: ['ui.panel'], downloadUrl: 'https://example.com/b.js' },
                ],
              };
            }
            if (clean === THIRDPARTY_URL) {
              return {
                protocol: 'melune-registry/v1', id: 'tp', name: '第三方',
                plugins: [
                  { protocol: 'melune-ext/v1', id: 'melune-genre-radio', name: '曲风电台', version: '1.1.1', sha256: SHA('d'), permissions: ['ui.panel'], downloadUrl: 'https://example.com/a.js' },
                ],
              };
            }
            throw new Error('unexpected url ' + clean);
          };
          const aPlugin = loadPlugin(code, aCtx.ctx);
          await aPlugin.setup(aCtx.ctx);
          await new Promise((r) => setTimeout(r, 60));
          const aPanel = aCtx.getPanel();
          const aView = aPanel.render();
          validateView(aView, manifest.id);
          assert.ok(aCalls.requested.includes(OFFICIAL_MOBILE_URL), '更新器 1.0.8：手机端自动巡检官方手机源 melune-registry.json');
          assert.ok(!aCalls.requested.includes(OFFICIAL_URL), '更新器 1.0.8：手机端不请求 PC 桌面官方源');
          const aHero = aView.sections[0].blocks[0];
          assert.strictEqual(aHero.title, '插件更新', '插件更新 1.0.10：面板主标题为四字「插件更新」');
          const aSettingsBlocks = (await showTab(aPanel, 'settings')).sections.flatMap((s) => s.blocks);
          assert.ok(aSettingsBlocks.some((b) => b.type === 'kv-grid' && b.items.some((i) => i.label === '接入通道' && i.value === '插件中心')), '更新器 1.0.8：手机端识别到手机插件中心直连通道');
          assert.ok(aSettingsBlocks.some((b) => b.type === 'kv-grid' && b.items.some((i) => i.label === '已装插件' && i.value === '2 款')), '更新器 1.0.8：手机端读到本机已装 2 款插件');
          const aUpdateBlocks = (await showTab(aPanel, 'updates')).sections.flatMap((s) => s.blocks);
          const aUpList = aUpdateBlocks.find((b) => b.type === 'track-list' && b.items.some((i) => i.id === 'up-melune-genre-radio'));
          assert.ok(aUpList && aUpList.items.some((i) => i.id === 'up-melune-multi-import'), '更新器 1.0.8：手机端同样能识别出可更新插件');
          await aPanel.onAction('updateOne', { id: 'melune-genre-radio' });
          const aReq = aCalls.confirm.find((c) => c && c.manifest && c.manifest.id === 'melune-genre-radio');
          assert.ok(aReq && aReq.isUpdate === true, '更新器 1.0.8：手机端点击更新同样走宿主 confirmPendingInstall 校验管线');
          await aPanel.onAction('openInstallLink', { registryUrl: THIRDPARTY_URL, pluginId: 'melune-genre-radio', pluginName: '曲风电台' });
          assert.ok(aCalls.opened.some((u) => String(u || '').startsWith('melune://ext/install?')), '更新器 1.0.8：手机端经 Capacitor App.openUrl 唤起 melune:// 安装深链');
          if (typeof aPlugin.teardown === 'function') await aPlugin.teardown();
        } finally {
          delete globalThis.document;
          delete globalThis.Capacitor;
        }
      }

      // —— v1.0.2：本机安装记录只读（Tauri KV 兜底）+ 经 Tauri 打开 melune:// 安装深链 ——
      const invokeCalls = [];
      const kvInstalled = [
        { manifest: { id: 'melune-genre-radio', name: '曲风电台', version: '1.1.0', sha256: SHA('a') }, enabled: true, updatedAt: 0 },
        { manifest: { id: 'melune-multi-import', name: '多平台歌单迁移', version: '1.1.11', sha256: SHA('b') }, enabled: true, updatedAt: 0 },
      ];
      globalThis.window = globalThis;
      globalThis.__TAURI_INTERNALS__ = {
        invoke: async (cmd, args) => {
          invokeCalls.push([cmd, args]);
          if (cmd === 'echo_sys_kv_get') {
            return { value: args && args.key === 'plugins.installed.v1' ? JSON.stringify(kvInstalled) : null };
          }
          if (cmd === 'echo_sys_open_external') return { opened: true };
          return null;
        },
      };
      try {
        const kCtx = makeCtx();
        kCtx.ctx.plugins = null;
        kCtx.registryByUrl[OFFICIAL_URL] = { protocol: 'melune-registry/v1', id: 'off', name: '官方', plugins: [] };
        kCtx.registryByUrl[THIRDPARTY_URL] = {
          protocol: 'melune-registry/v1',
          id: 'tp',
          name: '第三方',
          plugins: [
            { protocol: 'melune-ext/v1', id: 'melune-genre-radio', name: '曲风电台', version: '1.1.1', sha256: SHA('d'), permissions: ['ui.panel'], downloadUrl: 'https://example.com/a.js' },
            { protocol: 'melune-ext/v1', id: 'melune-multi-import', name: '多平台歌单迁移', version: '1.1.11', sha256: SHA('b'), permissions: ['ui.panel'], downloadUrl: 'https://example.com/b.js' },
          ],
        };
        const kPlugin = loadPlugin(code, kCtx.ctx);
        await kPlugin.setup(kCtx.ctx);
        await new Promise((r) => setTimeout(r, 40));
        const kPanel = kCtx.getPanel();
        const kView = await showTab(kPanel, 'updates');
        assert.ok(invokeCalls.some(([cmd, args]) => cmd === 'echo_sys_kv_get' && args && args.key === 'plugins.installed.v1'), '更新器 1.0.2：只读通道读取本机 plugins.installed.v1 安装记录');
        const kUp = kView.sections.flatMap((s) => s.blocks).find((b) => b.type === 'track-list' && b.items.some((i) => i.id === 'up-melune-genre-radio'));
        assert.ok(kUp, '更新器 1.0.2：只读通道也能识别出可更新插件');
        const kUpItem = kUp.items.find((i) => i.id === 'up-melune-genre-radio');
        assert.strictEqual(kUpItem.actionLabel, '打开安装窗', '更新器 1.0.2：只读通道下提供打开安装窗入口');
        await kPanel.onAction('openInstallLink', kUpItem.payload);
        assert.ok(invokeCalls.some(([cmd, args]) => cmd === 'echo_sys_open_external' && String(args && args.url || '').startsWith('melune://ext/install?')), '更新器 1.0.2：经 Tauri 打开 melune:// 安装深链');
        if (typeof kPlugin.teardown === 'function') await kPlugin.teardown();
      } finally {
        delete globalThis.__TAURI_INTERNALS__;
        delete globalThis.window;
      }

      // —— v1.0.3：GitHub Raw 直连不可达时，自动切换到 ghfast 镜像线路，并记住可用线路 ——
      {
        const mCtx = makeCtx();
        mCtx.ctx.plugins = null;
        const ghfast = (u) => `https://ghfast.top/${u}`;
        mCtx.ctx.http.getJson = async (url) => {
          const clean = String(url).replace(/[?&]t=\d+$/, '');
          if (clean === ghfast(OFFICIAL_URL)) return { protocol: 'melune-registry/v1', id: 'off', name: '官方', plugins: [] };
          if (clean === ghfast(THIRDPARTY_URL)) {
            return {
              protocol: 'melune-registry/v1',
              id: 'tp',
              name: '第三方',
              plugins: [
                { protocol: 'melune-ext/v1', id: 'melune-song-recognition', name: '听歌识曲-PC', version: '1.2.5', sha256: SHA('e'), permissions: ['ui.panel'], downloadUrl: 'https://example.com/e.js' },
              ],
            };
          }
          throw new Error('network blocked');
        };
        const mPlugin = loadPlugin(code, mCtx.ctx);
        await mPlugin.setup(mCtx.ctx);
        await new Promise((r) => setTimeout(r, 60));
        const mPanel = mCtx.getPanel();
        const mBlocks = (await showTab(mPanel, 'settings')).sections.flatMap((s) => s.blocks);
        const mSrcList = mBlocks.find((b) => b.type === 'action-list' && b.items.some((i) => i.id && String(i.id).startsWith('source-status-')));
        assert.ok(mSrcList && mSrcList.items.some((i) => String(i.subtitle || '') === '1 条 · ghfast 加速'), '更新器 1.0.3：直连不可达时自动切换 ghfast 镜像线路并显示命中线路');
        assert.ok(!mBlocks.some((b) => b.type === 'notice' && b.tone === 'error'), '更新器 1.0.3：镜像线路命中后不再报「源不可达」');
        const mMissBlocks = (await showTab(mPanel, 'sources')).sections.flatMap((s) => s.blocks);
        const mMiss = mMissBlocks.find((b) => b.type === 'track-list' && b.items.some((i) => i.id === 'miss-melune-song-recognition'));
        assert.ok(mMiss, '更新器 1.0.3：镜像线路取回的源条目正常展示');
        const savedEp = JSON.parse(mCtx.store.get('updater.endpoints.v1') || '{}');
        assert.strictEqual(savedEp['official-desktop'], ghfast(OFFICIAL_URL), '更新器 1.0.3：官方源记住可用镜像线路');
        assert.strictEqual(savedEp['thirdparty'], ghfast(THIRDPARTY_URL), '更新器 1.0.3：第三方源记住可用镜像线路');
        if (typeof mPlugin.teardown === 'function') await mPlugin.teardown();
      }

      // —— v1.0.3：所有线路（含镜像与 CDN）都失败时，错误信息给出已尝试线路数 ——
      {
        const fCtx = makeCtx();
        fCtx.ctx.plugins = null;
        fCtx.ctx.http.getJson = async () => { throw new Error('offline'); };
        fCtx.ctx.http.getText = async () => '';
        const fPlugin = loadPlugin(code, fCtx.ctx);
        await fPlugin.setup(fCtx.ctx);
        await new Promise((r) => setTimeout(r, 60));
        const fBlocks = (await showTab(fCtx.getPanel(), 'settings')).sections.flatMap((s) => s.blocks);
        const fNotice = fBlocks.find((b) => b.type === 'notice' && b.tone === 'error');
        assert.ok(fNotice && /已尝试 \d+ 条线路均失败/.test(fNotice.text), '更新器 1.0.3：全部线路失败时错误信息列出已尝试线路数');
        if (typeof fPlugin.teardown === 'function') await fPlugin.teardown();
      }

      // —— v1.2.0：自动识别应用内第三方源 · 第三方源列表展示与删除 · 已装插件卸载（二次确认） ——
      {
        const HOST_URL = 'https://raw.githubusercontent.com/someone/friend-plugins/main/melune-registry.json';
        let hostHash = 2166136261;
        for (const ch of HOST_URL.toLowerCase()) {
          hostHash ^= ch.charCodeAt(0);
          hostHash = Math.imul(hostHash, 16777619);
        }
        const HOST_ID = 'host-' + (hostHash >>> 0).toString(36);
        const hostCalls = { removed: [], uninstalled: [] };
        const hostPlugins = [
          { protocol: 'melune-ext/v1', id: 'melune-genre-radio', name: '曲风电台', version: '1.1.2', sha256: SHA('f'), permissions: ['ui.panel'], icon: 'layout-grid', category: 'music', downloadUrl: 'https://example.com/a.js' },
          { protocol: 'melune-ext/v1', id: 'melune-lyric-plus', name: '歌词增强', version: '1.0.0', sha256: SHA('9'), permissions: ['ui.panel'], icon: 'text', category: 'utility', downloadUrl: 'https://example.com/l.js' },
        ];
        const hostStore = {
          installed: [
            { manifest: { id: 'melune-genre-radio', name: '曲风电台', version: '1.1.0', sha256: SHA('a'), permissions: ['ui.panel'], icon: 'layout-grid', category: 'music' }, enabled: true, registryUrl: HOST_URL, updatedAt: 0 },
            { manifest: { id: 'melune-updater', name: '插件更新', version: '1.2.0', sha256: SHA('c'), permissions: ['ui.panel'], icon: 'tool', category: 'utility' }, enabled: true, registryUrl: '', updatedAt: 0 },
          ],
          registries: [
            { id: 'friend-plugins', name: '朋友的第三方源', url: HOST_URL, addedAt: 1, plugins: hostPlugins },
            { id: 'mielune-thirdparty-plugins', name: '弥音 · 第三方扩展插件', url: THIRDPARTY_URL, addedAt: 1, plugins: [] },
            { id: 'haydenxue-melune-plugins', name: '官方插件源', url: OFFICIAL_URL, addedAt: 1, plugins: [] },
          ],
          pendingReview: null,
          getAvailableUpdate: () => null,
          confirmPendingInstall: async () => true,
          cancelInstallReview: () => { hostStore.pendingReview = null; },
          refreshAllRegistries: async () => ({ syncedCount: 1, updatesCount: 0 }),
          removeRegistry: async (url) => {
            hostCalls.removed.push(url);
            const i = hostStore.registries.findIndex((r) => r.url === url);
            if (i >= 0) hostStore.registries.splice(i, 1);
          },
          uninstallPlugin: async (id) => {
            hostCalls.uninstalled.push(id);
            const i = hostStore.installed.findIndex((p) => p.manifest && p.manifest.id === id);
            if (i >= 0) hostStore.installed.splice(i, 1);
          },
        };
        const hostApp = { config: { globalProperties: { $pinia: { _s: new Map([['plugins', hostStore]]) } } } };
        globalThis.document = { getElementById: (id) => (id === 'app' ? { __vue_app__: hostApp } : null) };
        try {
          const cCtx = makeCtx();
          cCtx.ctx.plugins = null;
          cCtx.registryByUrl[OFFICIAL_URL] = { protocol: 'melune-registry/v1', id: 'off', name: '官方', plugins: [] };
          cCtx.registryByUrl[THIRDPARTY_URL] = { protocol: 'melune-registry/v1', id: 'tp', name: '第三方', plugins: [] };
          cCtx.registryByUrl[HOST_URL] = { protocol: 'melune-registry/v1', id: 'friend-plugins', name: '朋友的第三方源', plugins: hostPlugins };
          const cPlugin = loadPlugin(code, cCtx.ctx);
          await cPlugin.setup(cCtx.ctx);
          await new Promise((r) => setTimeout(r, 60));
          const cPanel = cCtx.getPanel();
          let cBlocks = (await showTab(cPanel, 'settings')).sections.flatMap((s) => s.blocks);
          const cHero = cBlocks.find((b) => b.type === 'hero-banner');
          assert.ok(cHero && !cHero.secondaryAction, '更新器 1.2.1：主卡片保持精简无额外按钮');
          assert.ok(!cBlocks.some((b) => b.action === 'copySources'), '更新器 1.2.1：面板中不再有复制源地址动作');
          assert.ok(!cBlocks.some((b) => b.type === 'text-input' && b.action === 'addSource'), '更新器 1.2.1：面板内不再提供添加第三方源输入框（改为自动识别应用内源）');

          // 自动识别应用内源并展示列表：官方源过滤，第三方源显示「应用内」类型与条数
          let srcList = cBlocks.find((b) => b.type === 'action-list' && b.items.some((i) => i.id === 'src-' + HOST_ID));
          assert.ok(srcList, '更新器 1.2.1：自动识别应用插件源里添加的第三方源并出现在源列表');
          const hostItem = srcList && srcList.items.find((i) => i.id === 'src-' + HOST_ID);
          assert.strictEqual(hostItem.title, '朋友的第三方源', '更新器 1.2.1：源列表显示应用内源的名称');
          assert.ok(String(hostItem.subtitle || '').includes('应用内添加源') && String(hostItem.subtitle || '').includes('2 条'), '更新器 1.2.1：源列表显示来源类型与命中条数');
          assert.strictEqual(hostItem.badge, '应用内', '更新器 1.2.1：应用内源带「应用内」徽标');
          assert.ok(hostItem.secondaryAction && hostItem.secondaryAction.action === 'removeSource' && hostItem.secondaryAction.label === '删除', '更新器 1.2.1：每个第三方源右侧提供「删除」按钮');
          assert.ok(!srcList.items.some((i) => String(i.title || '').includes('官方')), '更新器 1.2.1：官方默认源不会混入第三方源列表');
          assert.ok(!srcList.items.some((i) => i.id === 'src-thirdparty' || String(i.title || '').includes('自有') || String(i.title || '').includes('第三方扩展源')), '更新器 1.2.1：自有插件源不归入第三方插件源列表（应用内添加同地址也不单列）');
          assert.ok(cBlocks.some((b) => b.type === 'action-list' && b.items.some((i) => i.title === '弥音-官方插件')), '插件更新 1.2.5：官方源状态名称改为「弥音-官方插件」');
          assert.ok(cBlocks.some((b) => b.type === 'action-list' && b.items.some((i) => i.title === '弥音-扩展插件')), '插件更新 1.2.5：扩展源状态名称改为「弥音-扩展插件」（原自有插件源）');
          assert.ok(!cBlocks.some((b) => b.type === 'action-list' && b.items.some((i) => String(i.title || '').includes('第三方扩展源'))), '更新器 1.2.1：面板不再把咱们的插件标成第三方扩展源');
          assert.ok(cBlocks.some((b) => b.type === 'action-list' && b.items.some((i) => i.title === '朋友的第三方源' && String(i.subtitle || '').includes('2 条'))), '更新器 1.2.1：源状态区显示应用内源命中条数');

          // 应用内源直接参与版本比对与未装列表
          const cUpdatesBlocks = (await showTab(cPanel, 'updates')).sections.flatMap((s) => s.blocks);
          let cUp = cUpdatesBlocks.find((b) => b.type === 'track-list' && b.items.some((i) => i.id === 'up-melune-genre-radio'));
          assert.ok(cUp && cUp.items.find((i) => i.id === 'up-melune-genre-radio').subtitle.includes('1.1.2'), '更新器 1.2.1：应用内源里的插件参与版本比对并被识别为可更新');
          const cSourcesBlocks = (await showTab(cPanel, 'sources')).sections.flatMap((s) => s.blocks);
          let cMiss = cSourcesBlocks.find((b) => b.type === 'track-list' && b.items.some((i) => i.id === 'miss-melune-lyric-plus'));
          assert.ok(cMiss, '更新器 1.2.1：应用内源里本机未装的插件也正常列出');

          // 已装插件列表：整行看日志，右侧按钮改为卸载
          cBlocks = (await showTab(cPanel, 'installed')).sections.flatMap((s) => s.blocks);
          let installedList = cBlocks.find((b) => b.type === 'track-list' && b.items.some((i) => i.id === 'log-melune-genre-radio'));
          assert.ok(installedList, '更新器 1.2.1：已装插件列表正常展示');
          let genreRow = installedList.items.find((i) => i.id === 'log-melune-genre-radio');
          assert.strictEqual(genreRow.action, 'viewChangelog', '更新器 1.2.1：已装插件整行点击仍进入更新日志');
          assert.ok(genreRow.secondaryAction && genreRow.secondaryAction.action === 'uninstall' && genreRow.secondaryAction.label === '卸载', '更新器 1.2.1：宿主持有卸载能力时已装插件右侧显示「卸载」');
          assert.ok(cBlocks.some((b) => b.type === 'notice' && String(b.text || '').includes('右侧「卸载」')), '更新器 1.2.1：已装分组有卸载操作提示');

          // 点击卸载即直接卸载，不出现确认 / 取消二次确认
          assert.strictEqual(hostCalls.uninstalled.length, 0, '更新器 1.2.1：点击卸载前不会调用宿主卸载');
          await cPanel.onAction('uninstall', { id: 'melune-genre-radio' });
          await new Promise((r) => setTimeout(r, 60));
          assert.ok(hostCalls.uninstalled.includes('melune-genre-radio'), '更新器 1.2.1：点击卸载立即调用宿主 uninstallPlugin');
          cBlocks = cPanel.render().sections.flatMap((s) => s.blocks);
          assert.ok(!cBlocks.some((b) => b.type === 'notice' && String(b.title || '').includes('确认卸载')), '更新器 1.2.1：卸载不再弹出确认卸载提示');
          assert.ok(!cBlocks.some((b) => b.type === 'button-row' && b.buttons.some((x) => x.action === 'confirmUninstall' || x.action === 'cancelUninstall')), '更新器 1.2.1：面板不再出现确认卸载 / 取消按钮');
          assert.ok(cCtx.toasts.some((t) => t.includes('已卸载插件') && t.includes('曲风电台')), '更新器 1.2.1：卸载成功给出完成提示');
          cBlocks = cPanel.render().sections.flatMap((s) => s.blocks);
          installedList = cBlocks.find((b) => b.type === 'track-list' && b.items.some((i) => i.id.startsWith('log-')));
          assert.ok(installedList && !installedList.items.some((i) => i.id === 'log-melune-genre-radio'), '更新器 1.2.1：卸载后已装列表不再显示该插件');
          assert.ok(installedList && installedList.items.some((i) => i.id === 'log-melune-updater'), '更新器 1.2.1：其它已装插件保持不受影响');

          // 删除应用内第三方源 → 同步调用宿主 removeRegistry 并移出应用源，同时本插件不再统计
          await cPanel.onAction('removeSource', { id: hostItem.secondaryAction.payload.id });
          await new Promise((r) => setTimeout(r, 60));
          assert.ok(hostCalls.removed.includes(HOST_URL), '更新器 1.2.1：删除应用内源时同步调用宿主 removeRegistry');
          assert.ok(!hostStore.registries.some((r) => r.url === HOST_URL), '更新器 1.2.1：应用内插件源存储中已移除该源');
          assert.ok(cCtx.toasts.some((t) => t.includes('已删除第三方源') && t.includes('朋友的第三方源')), '更新器 1.2.1：删除源给出明确提示');
          cBlocks = (await showTab(cPanel, 'settings')).sections.flatMap((s) => s.blocks);
          assert.ok(!cBlocks.some((b) => b.type === 'action-list' && b.items.some((i) => i.id === 'src-' + HOST_ID)), '更新器 1.2.1：删除后源列表不再显示该源');
          const afterRemoveUpdates = (await showTab(cPanel, 'updates')).sections.flatMap((s) => s.blocks);
          const afterRemoveSources = (await showTab(cPanel, 'sources')).sections.flatMap((s) => s.blocks);
          assert.ok(![...afterRemoveUpdates, ...afterRemoveSources].some((b) => (b.type === 'action-list' || b.type === 'track-list') && b.items.some((i) => i.id === 'miss-melune-lyric-plus' || i.id === 'up-melune-genre-radio')), '更新器 1.2.1：删除后该源插件不再参与版本比对');
          const hiddenSaved = JSON.parse(cCtx.store.get('updater.hidden-sources.v1') || '[]');
          assert.ok(hiddenSaved.includes(HOST_URL.toLowerCase()), '更新器 1.2.1：已删除源的隐藏记录持久化到 updater.hidden-sources.v1');

          // 其它第三方源清空后回到空态，自有插件源仍固定保留并参与巡检
          cBlocks = (await showTab(cPanel, 'settings')).sections.flatMap((s) => s.blocks);
          assert.ok(cBlocks.some((b) => b.type === 'notice' && b.title === '还没有其它第三方插件源'), '更新器 1.2.1：其它第三方源清空后显示空态提示并引导去应用内添加');
          assert.ok(!cBlocks.some((b) => b.type === 'action-list' && b.items.some((i) => String(i.id || '').startsWith('src-'))), '更新器 1.2.1：第三方源列表清空');
          assert.ok(cBlocks.some((b) => b.type === 'action-list' && b.items.some((i) => i.title === '弥音-扩展插件')), '更新器 1.2.5：其它第三方源清空不影响「弥音-扩展插件」源');
          if (typeof cPlugin.teardown === 'function') await cPlugin.teardown();
        } finally {
          delete globalThis.document;
        }
      }

      // —— v1.0.5：已装插件更新日志（日志列表入口 · 自动发现与解析 · 详情页折叠展示 · 当前已装/可更新标注 · 无日志兜底 · 详情页直接更新） ——
      {
        const T = makeCtx();
        const CHANGELOG_URL = 'https://raw.githubusercontent.com/forget-worried/mielune-thirdparty-plugins/main/mielune-thirdparty-plugins/%E6%9B%B4%E6%96%B0%E6%97%A5%E5%BF%97.md';
        const CHANGELOG_MD = [
          '# 更新日志（Changelog）',
          '',
          '## 2026-12-20 · 第四十五轮更新',
          '',
          '### 更新器-PC `melune-updater` — v1.0.5（新增：查看已装插件更新日志）',
          '',
          '- **新增更新日志入口**：面板列出本机全部已装插件。',
          '- **详情页**：按版本折叠展示更新日志。',
          '',
          '### 曲风电台 `melune-genre-radio` — v1.1.1（修复电台选曲）',
          '',
          '- 修复选曲偏置。',
          '- 优化频道搜索。',
          '',
          '## 2026-12-15 · 第三十三轮更新',
          '',
          '### 曲风电台 `melune-genre-radio` — v1.1.0（三档模式）',
          '',
          '- 新增默认 / 熟悉 / 新鲜三档听歌模式。',
          '',
          '## 2026-12-01 · 第一轮更新',
          '',
          '### 曲风电台 `melune-genre-radio` — v1.0.0（首版）',
          '',
          '- 44 个心情曲风频道。',
        ].join('\n');
        T.registryByUrl[OFFICIAL_URL] = { protocol: 'melune-registry/v1', id: 'off', name: '官方', plugins: [] };
        T.registryByUrl[THIRDPARTY_URL] = {
          protocol: 'melune-registry/v1',
          id: 'tp',
          name: '第三方',
          plugins: [
            { protocol: 'melune-ext/v1', id: 'melune-genre-radio', name: '曲风电台', version: '1.1.1', sha256: SHA('d'), permissions: ['ui.panel'], downloadUrl: 'https://example.com/a.js' },
            { protocol: 'melune-ext/v1', id: 'melune-multi-import', name: '多平台歌单迁移', version: '1.1.11', sha256: SHA('b'), permissions: ['ui.panel'], downloadUrl: 'https://example.com/b.js' },
            { protocol: 'melune-ext/v1', id: 'melune-updater', name: '更新器-PC', version: '1.0.7', sha256: SHA('c'), permissions: ['ui.panel'], downloadUrl: 'https://example.com/c.js' },
          ],
        };
        T.ctx.http.getText = async (url) => {
          const clean = String(url).replace(/[?&]t=\d+$/, '');
          let plain = clean;
          if (plain.startsWith('https://ghfast.top/')) plain = plain.slice('https://ghfast.top/'.length);
          else if (plain.startsWith('https://gh-proxy.com/')) plain = plain.slice('https://gh-proxy.com/'.length);
          if (plain === CHANGELOG_URL) return CHANGELOG_MD;
          throw new Error('404');
        };
        const tPlugin = loadPlugin(code, T.ctx);
        await tPlugin.setup(T.ctx);
        await new Promise((r) => setTimeout(r, 60));
        const tPanel = T.getPanel();
        let tView = tPanel.render();
        assert.ok(tView.sections.some((s) => s.title === '已装插件 · 日志'), '更新器 1.0.6：面板以「已装插件 · 日志」合并分组承载已是最新与更新日志');
        assert.ok(!tView.sections.some((s) => s.title === '已是最新'), '更新器 1.0.6：不再单独渲染「已是最新」分类');
        assert.ok(!tView.sections.some((s) => s.title === '已装插件更新日志'), '更新器 1.0.6：不再单独渲染「已装插件更新日志」分类');
        const mergedLists = tView.sections.flatMap((s) => s.blocks).filter((b) => b.type === 'track-list' && b.items.some((i) => i.id.startsWith('log-')));
        assert.strictEqual(mergedLists.length, 1, '更新器 1.0.6：已装插件只在合并分组的一个列表中展示，不重复出现');
        const mergedList = mergedLists[0];
        const mergedLatest = mergedList.items.find((i) => i.id === 'log-melune-multi-import');
        assert.ok(mergedLatest && mergedLatest.badge === '已最新' && mergedLatest.badgeTone === 'success' && mergedLatest.action === 'viewChangelog' && mergedLatest.actionLabel === '查看日志', '更新器 1.0.6：已是最新插件在合并分组内同时带「已最新」徽标与「查看日志」按钮');
        const mergedUp = mergedList.items.find((i) => i.id === 'log-melune-genre-radio');
        assert.ok(mergedUp && mergedUp.badge === '可更新' && mergedUp.badgeTone === 'warning', '更新器 1.0.6：可更新插件在合并分组内仍带「可更新」徽标');
        const logList = tView.sections.flatMap((s) => s.blocks).find((b) => b.type === 'track-list' && b.items.some((i) => i.id === 'log-melune-genre-radio'));
        assert.ok(logList, '更新器 1.0.5：已装插件更新日志列表包含本机已装插件');
        const logItem = logList.items.find((i) => i.id === 'log-melune-genre-radio');
        assert.strictEqual(logItem.action, 'viewChangelog', '更新器 1.0.5：日志条目动作指向 viewChangelog');
        assert.strictEqual(logItem.actionLabel, '查看日志', '更新器 1.0.5：日志条目按钮为「查看日志」');
        assert.ok(logItem.subtitle.includes('v1.1.0') && logItem.subtitle.includes('v1.1.1'), '更新器 1.0.5：日志条目副标题显示已装 / 源端版本');
        assert.ok(logItem.badge === '可更新', '更新器 1.0.5：有新版插件的日志条目带「可更新」徽标');
        assert.ok(logList.items.some((i) => i.id === 'log-melune-updater'), '更新器 1.0.5：更新器自身也在已装日志列表');

        // 点击查看日志 → 详情页（自动发现并解析更新日志.md）
        await tPanel.onAction('viewChangelog', { id: 'melune-genre-radio' });
        tView = tPanel.render();
        validateView(tView, manifest.id);
        const tBlocks = tView.sections.flatMap((s) => s.blocks);
        const tHeader = tBlocks.find((b) => b.type === 'compact-header');
        assert.ok(tHeader && tHeader.title.includes('曲风电台') && tHeader.title.includes('日志'), '更新器 1.0.5：点「查看日志」进入插件更新日志详情页');
        assert.ok(tHeader && tHeader.backAction && tHeader.backAction.action === 'closeChangelog', '更新器 1.0.5：详情页头部带「返回」按钮');
        // v1.0.9：详情页头部读取并显示对应已装插件的真实图标（按 icon + category 生成同款渐变图标）
        assert.ok(tHeader && /^data:image\/svg\+xml/.test(String(tHeader.coverUrl || '')), '插件更新 1.0.9：日志详情页头部携带对应插件图标 coverUrl');
        assert.ok(tHeader && decodeURIComponent(tHeader.coverUrl).includes('#6366f1') && decodeURIComponent(tHeader.coverUrl).includes('#ec4899'), '插件更新 1.0.9：曲风电台详情页图标按 layout-grid 使用紫粉渐变');
        assert.ok(logItem.coverUrl && logItem.coverUrl === mergedUp.coverUrl, '插件更新 1.0.9：已装插件列表条目同样显示对应插件图标');
        // v1.0.10：已装列表改用宿主唯一支持 coverUrl 的 track-list，保证列表行真的渲染图标；自身图标恢复 Tabler 小扳手
        assert.ok(mergedLists.length > 0 && mergedLists.every((b) => b.type === 'track-list'), '插件更新 1.0.10：已装插件列表使用 track-list 以渲染图标');
        assert.ok(mergedList.items.every((i) => /^data:image\/svg\+xml/.test(String(i.coverUrl || ''))), '插件更新 1.0.10：已装插件列表每一项都带对应插件图标');
        assert.ok(mergedList.items.some((i) => /^data:image\/svg\+xml/.test(String(i.coverUrl || ''))) && new Set(mergedList.items.map((i) => i.coverUrl)).size > 1, '插件更新 1.0.10：不同插件显示各自不同的图标');
        assert.ok(logItem.secondaryAction && logItem.secondaryAction.action === 'viewChangelog' && logItem.secondaryAction.label === '查看日志', '插件更新 1.0.10：列表行右侧保留「查看日志」按钮');
        const selfUpItem = mergedList.items.find((i) => i.id === 'log-melune-updater');
        const selfSvg = selfUpItem ? decodeURIComponent(selfUpItem.coverUrl) : '';
        assert.ok(selfSvg.includes('M7 10h3V7L6.5 3.5') && !selfSvg.includes('M4 15a2 2 0 0 1 2-2h1'), '插件更新 1.0.10：插件更新自身恢复小扳手图标（Tabler tool），不再是耳机样式');
        assert.ok(tHeader && tHeader.subtitle.includes('v1.1.0') && tHeader.subtitle.includes('v1.1.1'), '更新器 1.0.5：详情页头部显示已装 / 源端版本');
        assert.ok(tBlocks.some((b) => b.type === 'notice' && String(b.text || '').includes('来源：弥音-扩展插件')), '插件更新 1.2.5：日志详情来源显示为「弥音-扩展插件」');
        const cols = tBlocks.filter((b) => b.type === 'collapsible');
        assert.strictEqual(cols.length, 3, '更新器 1.0.5：只展示该插件的 3 条更新日志记录（不串入其它插件条目）');
        assert.ok(cols[0].title.startsWith('v1.1.1') && cols[0].summary.includes('可更新'), '更新器 1.0.5：日志按新到旧排序，可更新版本标注「可更新」');
        assert.ok(cols[1].title.startsWith('v1.1.0') && cols[1].summary.includes('当前已装'), '更新器 1.0.5：已装版本对应日志标注「当前已装」');
        assert.strictEqual(cols[1].defaultOpen, true, '更新器 1.0.5：当前已装版本日志默认展开');
        assert.ok(cols[2].title.startsWith('v1.0.0') && cols[2].summary.includes('2026-12-01') && cols[2].defaultOpen === false, '更新器 1.0.5：旧版本日志列出、带日期且默认收起');
        assert.ok(cols[1].blocks.some((b) => b.type === 'notice' && b.text.includes('三档听歌模式')), '更新器 1.0.5：日志正文解析为可读要点');
        assert.ok(tBlocks.some((b) => b.type === 'kv-grid' && b.items.some((i) => i.label === '已装版本' && i.value === 'v1.1.0') && b.items.some((i) => i.label === '日志条目' && i.value === '3 个')), '更新器 1.0.5：详情页概览显示已装版本与日志条目数');
        const tBtnRow = tBlocks.find((b) => b.type === 'button-row');
        assert.ok(tBtnRow && tBtnRow.buttons.some((x) => x.action === 'refreshChangelog'), '更新器 1.0.5：详情页提供「重新获取更新日志」按钮');
        const updBtn = tBtnRow && tBtnRow.buttons.find((x) => x.id === 'updateFromChangelog');
        assert.ok(updBtn && updBtn.action === 'updateOne' && updBtn.label === '更新到新版', '更新器 1.0.5：可更新插件在详情页直接提供「更新到新版」短按钮');

        // 详情页直接更新：走宿主安装管线
        await tPanel.onAction('updateOne', { id: 'melune-genre-radio' });
        assert.ok(T.installedCalls && T.installedCalls.install.includes('melune-genre-radio'), '更新器 1.0.5：详情页点击更新走宿主安装管线');

        // 返回主面板
        await tPanel.onAction('closeChangelog');
        tView = tPanel.render();
        assert.ok(tView.sections.some((s) => s.title === '已装插件 · 日志'), '更新器 1.0.6：点返回回到更新器主面板');
        const heroBlock = tView.sections.flatMap((s) => s.blocks).find((b) => b.type === 'hero-banner');
        assert.ok(heroBlock && decodeURIComponent(heroBlock.avatarUrl || '').includes('M7 10h3V7L6.5 3.5'), '插件更新 1.0.10：主卡片头像同样为小扳手图标');

        // 源端日志文件里没有该插件记录：兜底页给出版本信息与说明，不报错
        await tPanel.onAction('viewChangelog', { id: 'melune-multi-import' });
        tView = tPanel.render();
        const fbBlocks = tView.sections.flatMap((s) => s.blocks);
        assert.ok(fbBlocks.some((b) => b.type === 'notice' && b.tone === 'warning' && b.title.includes('暂未找到')), '更新器 1.0.5：源端无该插件日志记录时给出兜底提示，不报错');
        assert.ok(fbBlocks.some((b) => b.type === 'kv-grid' && b.items.some((i) => i.label === '已装版本' && i.value === 'v1.1.11')), '更新器 1.0.5：无日志兜底页显示当前版本信息');
        const fbHeader = fbBlocks.find((b) => b.type === 'compact-header');
        assert.ok(fbHeader && /^data:image\/svg\+xml/.test(String(fbHeader.coverUrl || '')), '插件更新 1.0.9：无日志兜底页头部也显示插件图标');
        assert.ok(!fbBlocks.some((b) => b.type === 'collapsible'), '更新器 1.0.5：无日志兜底页不串入其它插件日志');
        await tPanel.onAction('closeChangelog');
        if (typeof tPlugin.teardown === 'function') await tPlugin.teardown();
      }

      // —— v1.0.5：插件源完全没有更新日志文件（全部 404）时，详情页给出明确原因与当前版本说明 ——
      {
        const T2 = makeCtx();
        T2.registryByUrl[OFFICIAL_URL] = { protocol: 'melune-registry/v1', id: 'off', name: '官方', plugins: [] };
        T2.registryByUrl[THIRDPARTY_URL] = {
          protocol: 'melune-registry/v1',
          id: 'tp',
          name: '第三方',
          plugins: [
            { protocol: 'melune-ext/v1', id: 'melune-multi-import', name: '多平台歌单迁移', version: '1.1.11', sha256: SHA('b'), permissions: ['ui.panel'], tagline: '手机号 / 扫码直登 · 通用歌单导入', description: '账号歌单一键迁入。', downloadUrl: 'https://example.com/b.js' },
          ],
        };
        T2.ctx.http.getText = async () => { throw new Error('404'); };
        const t2Plugin = loadPlugin(code, T2.ctx);
        await t2Plugin.setup(T2.ctx);
        await new Promise((r) => setTimeout(r, 60));
        const t2Panel = T2.getPanel();
        await t2Panel.onAction('viewChangelog', { id: 'melune-multi-import' });
        const t2Blocks = t2Panel.render().sections.flatMap((s) => s.blocks);
        const t2Notice = t2Blocks.find((b) => b.type === 'notice' && b.tone === 'warning');
        assert.ok(t2Notice && /更新日志文件/.test(t2Notice.text), '更新器 1.0.5：源仓库没有更新日志文件时明确说明原因');
        assert.ok(t2Blocks.some((b) => b.type === 'notice' && b.title === '当前版本说明'), '更新器 1.0.5：无日志时展示清单里的当前版本说明');
        if (typeof t2Plugin.teardown === 'function') await t2Plugin.teardown();
      }

      // —— v1.2.2：更新历史 · 失败保护 · 旧版恢复 · 忽略版本 ——
      {
        const uCalls = { confirm: [] };
        let failNextUpdate = true;
        const uStore = {
          installed: [
            {
              manifest: {
                protocol: 'melune-ext/v1', id: 'melune-genre-radio', name: '曲风电台', version: '1.1.0',
                sha256: SHA('a'), permissions: ['ui.panel'], icon: 'layout-grid', category: 'music',
                downloadUrl: 'https://example.com/a-1.1.0.js',
              },
              enabled: true, registryUrl: THIRDPARTY_URL, updatedAt: 0,
            },
            {
              manifest: {
                protocol: 'melune-ext/v1', id: 'melune-multi-import', name: '多平台歌单迁移', version: '1.1.11',
                sha256: SHA('b'), permissions: ['ui.panel'], icon: 'package', category: 'utility',
                downloadUrl: 'https://example.com/b-1.1.11.js',
              },
              enabled: true, registryUrl: THIRDPARTY_URL, updatedAt: 0,
            },
          ],
          registries: [{ id: 'tp', url: THIRDPARTY_URL }],
          pendingReview: null,
          getAvailableUpdate: () => null,
          refreshAllRegistries: async () => ({ syncedCount: 1, updatesCount: 0 }),
          confirmPendingInstall: async () => {
            const req = uStore.pendingReview;
            uCalls.confirm.push(req);
            await new Promise((r) => setTimeout(r, 5));
            if (!req || !req.manifest) return false;
            if (failNextUpdate && req.manifest.id === 'melune-genre-radio' && req.manifest.version === '1.2.0') return false;
            const idx = uStore.installed.findIndex((p) => p.manifest && p.manifest.id === req.manifest.id);
            if (idx >= 0) uStore.installed.splice(idx, 1, { manifest: Object.assign({}, req.manifest), enabled: true, registryUrl: req.registryUrl || '', updatedAt: Date.now() });
            return true;
          },
          cancelInstallReview: () => { uStore.pendingReview = null; },
        };
        const uApp = { config: { globalProperties: { $pinia: { _s: new Map([['plugins', uStore]]) } } } };
        globalThis.document = { getElementById: (id) => (id === 'app' ? { __vue_app__: uApp } : null) };
        try {
          const uCtx = makeCtx();
          uCtx.ctx.plugins = null;
          uCtx.ctx.http.getText = async () => { throw new Error('404'); };
          uCtx.registryByUrl[OFFICIAL_URL] = { protocol: 'melune-registry/v1', id: 'off', name: '官方', plugins: [] };
          uCtx.registryByUrl[THIRDPARTY_URL] = {
            protocol: 'melune-registry/v1', id: 'tp', name: '第三方',
            plugins: [
              { protocol: 'melune-ext/v1', id: 'melune-genre-radio', name: '曲风电台', version: '1.2.0', sha256: SHA('d'), permissions: ['ui.panel'], icon: 'layout-grid', category: 'music', downloadUrl: 'https://example.com/a.js' },
              { protocol: 'melune-ext/v1', id: 'melune-multi-import', name: '多平台歌单迁移', version: '1.1.11', sha256: SHA('b'), permissions: ['ui.panel'], icon: 'package', category: 'utility', downloadUrl: 'https://example.com/b.js' },
            ],
          };
          const uPlugin = loadPlugin(code, uCtx.ctx);
          await uPlugin.setup(uCtx.ctx);
          await new Promise((r) => setTimeout(r, 60));
          const uPanel = uCtx.getPanel();
          let uView = await showTab(uPanel, 'updates');
          validateView(uView, manifest.id);
          let uBlocks = uView.sections.flatMap((s) => s.blocks);
          const uUpList = uBlocks.find((b) => b.type === 'track-list' && b.items.some((i) => i.id === 'up-melune-genre-radio'));
          assert.ok(uUpList, '插件更新 1.2.2：v1.2.2 测试环境中识别到可更新插件');

          // 先模拟一次更新失败：旧版保持可用，写入失败保护与备份
          await uPanel.onAction('updateOne', { id: 'melune-genre-radio' });
          await new Promise((r) => setTimeout(r, 60));
          assert.ok(uCtx.toasts.some((t) => String(t).includes('更新失败：曲风电台') && String(t).includes('旧版仍保留')), '插件更新 1.2.2：更新失败给出明确提示且旧版保留');
          const failureSaved = JSON.parse(uCtx.store.get('updater.last-failure.v1') || '{}');
          assert.strictEqual(failureSaved.id, 'melune-genre-radio', '插件更新 1.2.2：失败保护记录失败插件与原因');
          assert.ok(failureSaved.reason && failureSaved.fromVersion === '1.1.0' && failureSaved.toVersion === '1.2.0', '插件更新 1.2.2：失败保护记录版本变化');
          const uBackups = JSON.parse(uCtx.store.get('updater.backups.v1') || '{}');
          const gBackup = uBackups['melune-genre-radio'];
          assert.ok(gBackup && gBackup.version === '1.1.0' && gBackup.rollbackable === true && gBackup.manifest.downloadUrl === 'https://example.com/a-1.1.0.js', '插件更新 1.2.2：更新前保存旧版版本 / 哈希 / 清单备份，可恢复');
          let uHistory = JSON.parse(uCtx.store.get('updater.history.v1') || '[]');
          assert.ok(uHistory.length > 0 && uHistory[0].action === 'update' && uHistory[0].ok === false && uHistory[0].pluginId === 'melune-genre-radio', '插件更新 1.2.2：更新失败写入更新历史');
          assert.strictEqual(uStore.installed.find((p) => p.manifest.id === 'melune-genre-radio').manifest.version, '1.1.0', '插件更新 1.2.2：更新失败后本机旧版保持 1.1.0 不丢失');

          uView = await showTab(uPanel, 'updates');
          uBlocks = uView.sections.flatMap((s) => s.blocks);
          const failSection = uView.sections.find((s) => s.title === '更新失败保护');
          assert.ok(failSection && failSection.blocks.some((b) => b.type === 'notice' && b.tone === 'error' && /1.1.0/.test(String(b.text))), '插件更新 1.2.2：面板展示更新失败保护与旧版信息');
          const failBtns = failSection.blocks.find((b) => b.type === 'button-row').buttons;
          assert.ok(failBtns.some((x) => x.action === 'retryFailed'), '插件更新 1.2.2：失败保护提供重试更新');
          assert.ok(failBtns.some((x) => x.action === 'rollbackVersion'), '插件更新 1.2.2：失败保护提供恢复旧版');
          assert.ok(failBtns.some((x) => x.action === 'dismissFailure'), '插件更新 1.2.2：失败保护提供知道了');
          const backupView = await showTab(uPanel, 'backups');
          assert.ok(backupView.sections.flatMap((s) => s.blocks).some((b) => b.type === 'track-list' && b.items.some((i) => i.id === 'bk-melune-genre-radio' && i.badge === '可恢复' && String(i.subtitle || '').startsWith('第三方 · '))), '插件更新 1.2.2：旧版备份列表显示可恢复备份，并在副标题标注第三方来源');
          const histView0 = await showTab(uPanel, 'history');
          const histSection = histView0.sections.find((s) => s.title === '更新历史');
          assert.ok(histSection && histSection.blocks.some((b) => b.type === 'action-list' && b.items.some((i) => i.title.includes('曲风电台') && i.badge === '失败')), '插件更新 1.2.2：更新历史展示失败记录');
          assert.ok(histSection.blocks.some((b) => b.type === 'button-row' && b.buttons.some((x) => x.action === 'copyDiagnostics') && b.buttons.some((x) => x.action === 'clearHistory')), '插件更新 1.2.2：更新历史提供复制诊断与清空历史');
          await showTab(uPanel, 'updates');

          // 失败后重试成功 → 清除失败保护，历史记录成功
          failNextUpdate = false;
          uCalls.confirm.length = 0;
          await uPanel.onAction('retryFailed');
          await new Promise((r) => setTimeout(r, 60));
          assert.ok(uCalls.confirm.length === 1 && uCalls.confirm[0].manifest.version === '1.2.0', '插件更新 1.2.2：失败保护「重试更新」重新走宿主校验管线');
          assert.ok(!uCtx.store.has('updater.last-failure.v1'), '插件更新 1.2.2：重试成功后清除失败保护状态');
          uHistory = JSON.parse(uCtx.store.get('updater.history.v1') || '[]');
          assert.ok(uHistory[0].action === 'update' && uHistory[0].ok === true && uHistory[0].toVersion === '1.2.0', '插件更新 1.2.2：重试成功写入历史');
          assert.ok(uCtx.toasts.some((t) => String(t).includes('已更新：曲风电台')), '插件更新 1.2.2：重试成功给出完成提示');

          // 旧版恢复：使用备份清单经宿主管线安装回 1.1.0
          uCalls.confirm.length = 0;
          await uPanel.onAction('rollbackVersion', { id: 'melune-genre-radio' });
          await new Promise((r) => setTimeout(r, 60));
          assert.ok(uCalls.confirm.length === 1 && uCalls.confirm[0].manifest.version === '1.1.0' && uCalls.confirm[0].manifest.downloadUrl === 'https://example.com/a-1.1.0.js', '插件更新 1.2.2：恢复旧版使用旧版备份清单走宿主校验管线');
          assert.strictEqual(uStore.installed.find((p) => p.manifest.id === 'melune-genre-radio').manifest.version, '1.1.0', '插件更新 1.2.2：旧版恢复后本机版本回到 1.1.0');
          uHistory = JSON.parse(uCtx.store.get('updater.history.v1') || '[]');
          assert.ok(uHistory[0].action === 'rollback' && uHistory[0].ok === true && uHistory[0].toVersion === '1.1.0', '插件更新 1.2.2：旧版恢复写入更新历史');

          // 忽略版本 / 取消忽略
          await uPanel.onAction('ignoreVersion', { id: 'melune-genre-radio' });
          await new Promise((r) => setTimeout(r, 20));
          const ignoredSaved = JSON.parse(uCtx.store.get('updater.ignored.v1') || '{}');
          assert.strictEqual(ignoredSaved['melune-genre-radio'].version, '1.2.0', '插件更新 1.2.2：忽略版本写入本机存储');
          uView = await showTab(uPanel, 'updates');
          uBlocks = uView.sections.flatMap((s) => s.blocks);
          assert.ok(!uBlocks.some((b) => b.type === 'track-list' && b.items.some((i) => i.id === 'up-melune-genre-radio')), '插件更新 1.2.2：已忽略版本不再出现在可更新列表');
          const ignSection = uView.sections.find((s) => s.title === '已忽略版本');
          assert.ok(ignSection && ignSection.blocks.some((b) => b.type === 'track-list' && b.items.some((i) => i.id === 'ign-melune-genre-radio' && i.secondaryAction.action === 'unignoreVersion')), '插件更新 1.2.2：已忽略版本单独成组并提供取消忽略');
          await uPanel.onAction('viewChangelog', { id: 'melune-genre-radio' });
          uView = uPanel.render();
          const ignDetailBtn = uView.sections.flatMap((s) => s.blocks).find((b) => b.type === 'button-row' && b.buttons.some((x) => x.action === 'unignoreVersion'));
          assert.ok(ignDetailBtn, '插件更新 1.2.2：更新日志详情页可取消忽略版本');
          await uPanel.onAction('closeChangelog');
          await uPanel.onAction('unignoreVersion', { id: 'melune-genre-radio' });
          await new Promise((r) => setTimeout(r, 20));
          assert.strictEqual(Object.keys(JSON.parse(uCtx.store.get('updater.ignored.v1') || '{}')).length, 0, '插件更新 1.2.2：取消忽略后移除记录');
          uView = await showTab(uPanel, 'updates');
          uBlocks = uView.sections.flatMap((s) => s.blocks);
          assert.ok(uBlocks.some((b) => b.type === 'track-list' && b.items.some((i) => i.id === 'up-melune-genre-radio')), '插件更新 1.2.2：取消忽略后插件重新出现在可更新列表');
          await uPanel.onAction('viewChangelog', { id: 'melune-genre-radio' });
          uView = uPanel.render();
          const detailIgnoreBtn = uView.sections.flatMap((s) => s.blocks).find((b) => b.type === 'button-row' && b.buttons.some((x) => x.action === 'ignoreVersion'));
          assert.ok(detailIgnoreBtn, '插件更新 1.2.2：更新日志详情页提供忽略此版本按钮');
          await uPanel.onAction('closeChangelog');

          // 复制诊断 / 清空历史
          await uPanel.onAction('copyDiagnostics');
          assert.ok(uCtx.toasts.some((t) => String(t).includes('已复制诊断信息')), '插件更新 1.2.2：可复制诊断信息');
          await uPanel.onAction('clearHistory');
          assert.deepStrictEqual(JSON.parse(uCtx.store.get('updater.history.v1') || '[]'), [], '插件更新 1.2.2：清空更新历史持久化');
          uView = await showTab(uPanel, 'history');
          assert.ok(uView.sections.find((s) => s.title === '更新历史').blocks.some((b) => b.type === 'notice' && /暂无更新历史/.test(String(b.text))), '插件更新 1.2.2：清空后显示历史空态');
          if (typeof uPlugin.teardown === 'function') await uPlugin.teardown();
        } finally {
          delete globalThis.document;
        }
      }

      // —— v1.2.3：源端可安装条目点击「安装」直接走宿主校验安装管线 ——
      {
        const installCalls = [];
        const mStore = {
          installed: [],
          registries: [{ id: 'tp', url: THIRDPARTY_URL }],
          pendingReview: null,
          getAvailableUpdate: () => null,
          refreshAllRegistries: async () => ({ syncedCount: 1, updatesCount: 0 }),
          requestInstallReview(manifest, registryUrl, registryName) {
            this.pendingReview = { manifest: Object.assign({}, manifest), registryUrl: registryUrl || '', registryName: registryName || '', isUpdate: this.installed.some((p) => p.manifest && p.manifest.id === manifest.id) };
          },
          confirmPendingInstall: async () => {
            const req = mStore.pendingReview;
            await new Promise((r) => setTimeout(r, 5));
            if (!req || !req.manifest) return false;
            installCalls.push(req);
            mStore.installed.unshift({ manifest: Object.assign({}, req.manifest), enabled: true, registryUrl: req.registryUrl || '', updatedAt: Date.now() });
            return true;
          },
          cancelInstallReview: () => { mStore.pendingReview = null; },
        };
        const mApp = { config: { globalProperties: { $pinia: { _s: new Map([['plugins', mStore]]) } } } };
        globalThis.document = { getElementById: (id) => (id === 'app' ? { __vue_app__: mApp } : null) };
        try {
          const mCtx = makeCtx();
          mCtx.ctx.plugins = null;
          mCtx.ctx.http.getText = async () => { throw new Error('404'); };
          mCtx.registryByUrl[OFFICIAL_URL] = { protocol: 'melune-registry/v1', id: 'off', name: '官方', plugins: [] };
          mCtx.registryByUrl[THIRDPARTY_URL] = {
            protocol: 'melune-registry/v1', id: 'tp', name: '第三方',
            plugins: [
              { protocol: 'melune-ext/v1', id: 'melune-new-plugin', name: '新插件', version: '2.0.0', sha256: SHA('e'), permissions: ['ui.panel'], icon: 'package', category: 'utility', downloadUrl: 'https://example.com/new.js' },
            ],
          };
          const mPlugin = loadPlugin(code, mCtx.ctx);
          await mPlugin.setup(mCtx.ctx);
          await new Promise((r) => setTimeout(r, 60));
          const mPanel = mCtx.getPanel();
          let mView = await showTab(mPanel, 'sources');
          validateView(mView, manifest.id);
          const missList1 = mView.sections.flatMap((s) => s.blocks).find((b) => b.type === 'track-list' && b.items.some((i) => i.id === 'miss-melune-new-plugin'));
          assert.ok(missList1 && missList1.items.find((i) => i.id === 'miss-melune-new-plugin').action === 'installMissing', '插件更新 1.2.3：源端可安装条目在直连宿主时提供「安装」直装动作，不再只跳深链');
          assert.ok(!missList1.items.find((i) => i.id === 'miss-melune-new-plugin').actionLabel.includes('安装窗'), '插件更新 1.2.3：直连宿主时按钮文案为「安装」');
          await mPanel.onAction('installMissing', { id: 'melune-new-plugin' });
          await new Promise((r) => setTimeout(r, 80));
          assert.ok(installCalls.length === 1 && installCalls[0].manifest.id === 'melune-new-plugin', '插件更新 1.2.3：点击安装直接调用宿主校验安装管线');
          assert.ok(mStore.installed.some((p) => p.manifest && p.manifest.id === 'melune-new-plugin'), '插件更新 1.2.3：安装成功后新插件写入宿主已装列表');
          assert.ok(mCtx.toasts.some((t) => String(t).includes('已安装：新插件')), '插件更新 1.2.3：安装成功给出完成提示');
          const mHist = JSON.parse(mCtx.store.get('updater.history.v1') || '[]');
          assert.ok(mHist[0] && mHist[0].action === 'install' && mHist[0].ok === true && mHist[0].pluginId === 'melune-new-plugin', '插件更新 1.2.3：插件安装结果写入更新历史');
          mView = mPanel.render();
          const missList2 = mView.sections.flatMap((s) => s.blocks).find((b) => b.type === 'track-list' && b.items.some((i) => i.id === 'miss-melune-new-plugin'));
          assert.ok(!missList2, '插件更新 1.2.3：安装完成后该插件从源端可安装列表移出');
          if (typeof mPlugin.teardown === 'function') await mPlugin.teardown();
        } finally {
          delete globalThis.document;
        }
      }

      // —— v1.2.4：入口角标常显（全部最新显示 0）· 已装列表按最近更新倒序并标出最新更新的插件 ——
      {
        const mkLocal = (id, name, version, sha, updatedAt) => ({
          manifest: { protocol: 'melune-ext/v1', id, name, version, sha256: sha, permissions: ['ui.panel'], icon: 'tool', category: 'utility' },
          enabled: true,
          registryUrl: '',
          updatedAt,
        });
        const mStore = {
          installed: [
            mkLocal('melune-genre-radio', '曲风电台', '1.1.0', SHA('a'), 1000),
            mkLocal('melune-multi-import', '多平台歌单迁移', '1.1.11', SHA('b'), 3000),
            mkLocal('melune-updater', '更新器-PC', '1.0.0', SHA('c'), 2000),
          ],
          registries: [{ id: 'tp', url: THIRDPARTY_URL }],
          pendingReview: null,
          getAvailableUpdate: () => null,
          refreshAllRegistries: async () => ({ syncedCount: 1, updatesCount: 0 }),
          requestInstallReview(manifest, registryUrl, registryName) {
            this.pendingReview = { manifest: Object.assign({}, manifest), registryUrl: registryUrl || '', registryName: registryName || '', isUpdate: this.installed.some((p) => p.manifest && p.manifest.id === manifest.id) };
          },
          confirmPendingInstall: async () => {
            const req = mStore.pendingReview;
            await new Promise((r) => setTimeout(r, 5));
            if (!req || !req.manifest) return false;
            mStore.installed = mStore.installed.filter((p) => !(p.manifest && p.manifest.id === req.manifest.id));
            mStore.installed.unshift({ manifest: Object.assign({}, req.manifest), enabled: true, registryUrl: req.registryUrl || '', updatedAt: Date.now() });
            return true;
          },
          cancelInstallReview: () => { mStore.pendingReview = null; },
        };
        const mApp = { config: { globalProperties: { $pinia: { _s: new Map([['plugins', mStore]]) } } } };
        globalThis.document = { getElementById: (id) => (id === 'app' ? { __vue_app__: mApp } : null) };
        try {
          const rCtx = makeCtx();
          rCtx.ctx.plugins = null;
          rCtx.ctx.http.getText = async () => { throw new Error('404'); };
          rCtx.registryByUrl[OFFICIAL_URL] = { protocol: 'melune-registry/v1', id: 'off', name: '官方', plugins: [] };
          rCtx.registryByUrl[THIRDPARTY_URL] = {
            protocol: 'melune-registry/v1', id: 'tp', name: '第三方',
            plugins: [
              { protocol: 'melune-ext/v1', id: 'melune-genre-radio', name: '曲风电台', version: '1.1.1', sha256: SHA('d'), permissions: ['ui.panel'], downloadUrl: 'https://example.com/a.js' },
              { protocol: 'melune-ext/v1', id: 'melune-multi-import', name: '多平台歌单迁移', version: '1.1.11', sha256: SHA('b'), permissions: ['ui.panel'], downloadUrl: 'https://example.com/b.js' },
              { protocol: 'melune-ext/v1', id: 'melune-updater', name: '更新器-PC', version: '1.0.0', sha256: SHA('c'), permissions: ['ui.panel'], downloadUrl: 'https://example.com/c.js' },
            ],
          };
          const rPlugin = loadPlugin(code, rCtx.ctx);
          await rPlugin.setup(rCtx.ctx);
          await new Promise((r) => setTimeout(r, 60));
          const rPanel = rCtx.getPanel();
          let rView = rPanel.render();
          validateView(rView, manifest.id);
          let rBadge = rPanel.getBadge();
          assert.ok(rBadge && rBadge.text === '1 个更新' && rBadge.tone === 'warning', '插件更新 1.2.4：有更新时入口角标显示「N 个更新」');
          let logList = rView.sections.flatMap((s) => s.blocks).find((b) => b.type === 'track-list' && b.items.some((i) => i.id === 'log-melune-multi-import'));
          assert.ok(logList, '插件更新 1.2.4：已装插件列表正常渲染');
          assert.deepStrictEqual(logList.items.map((i) => i.id), ['log-melune-multi-import', 'log-melune-updater', 'log-melune-genre-radio'], '插件更新 1.2.4：已装插件按 updatedAt 倒序排列');
          const topRecent = logList.items[0];
          assert.ok(topRecent.badge === '最近更新' && topRecent.badgeTone === 'accent' && /更新/.test(String(topRecent.subtitle)), '插件更新 1.2.4：排最前的最近更新插件带「最近更新」徽标与更新时间');
          assert.ok(logList.items[1].badge === '已最新' && logList.items[2].badge === '可更新', '插件更新 1.2.4：其余插件保留已最新 / 可更新徽标');
          const notice = rView.sections.flatMap((s) => s.blocks).find((b) => b.type === 'notice' && /按最近更新倒序排列/.test(String(b.text)));
          assert.ok(notice, '插件更新 1.2.4：已装列表说明提示按最近更新排序');

          await rPanel.onAction('updateOne', { id: 'melune-genre-radio' });
          await new Promise((r) => setTimeout(r, 80));
          rView = rPanel.render();
          rBadge = rPanel.getBadge();
          assert.ok(rBadge && rBadge.text === '0 个更新' && rBadge.tone === 'success', '插件更新 1.2.4：全部更新后入口角标显示 0 个更新');
          const savedUpdated = JSON.parse(rCtx.store.get('updater.updatedAt.v1') || '{}');
          assert.ok(savedUpdated['melune-genre-radio'] && savedUpdated['melune-genre-radio'].at > 0, '插件更新 1.2.4：更新成功后记录最近更新时间');
          logList = rView.sections.flatMap((s) => s.blocks).find((b) => b.type === 'track-list' && b.items.some((i) => i.id === 'log-melune-genre-radio'));
          assert.ok(logList, '插件更新 1.2.4：更新后已装列表仍正常渲染');
          assert.strictEqual(logList.items[0].id, 'log-melune-genre-radio', '插件更新 1.2.4：刚更新的插件自动排到已装列表最前');
          assert.ok(logList.items[0].badge === '最近更新' && /刚刚更新/.test(String(logList.items[0].subtitle)), '插件更新 1.2.4：刚更新的插件带「最近更新」徽标并显示刚刚更新');
          assert.ok(logList.items.slice(1).every((i) => i.badge === '已最新'), '插件更新 1.2.4：未更新插件保持已最新');
          if (typeof rPlugin.teardown === 'function') await rPlugin.teardown();
        } finally {
          delete globalThis.document;
        }
      }

      // —— v1.2.5：分类页签 · 已装插件分类筛选（全部/账号/音频/歌词/工具）· 官方/第三方来源标记 · 源名称改为弥音-官方插件 / 弥音-扩展插件 ——
      {
        const V_MANIFEST = (id, name, version, sha, icon, category) => ({
          protocol: 'melune-ext/v1', id, name, version, sha256: sha, permissions: ['ui.panel'], icon, category,
          downloadUrl: `https://example.com/${id}.js`,
        });
        const vOwn = [
          V_MANIFEST('melune-daily-checkin', '畅听签到', '1.3.3', SHA('1'), 'calendar-check', 'account'),
          V_MANIFEST('melune-genre-radio', '曲风电台', '1.5.7', SHA('2'), 'layout-grid', 'audio'),
          V_MANIFEST('melune-multi-import', '多平台歌单迁移', '2.1.2', SHA('3'), 'playlist-add', 'utility'),
          V_MANIFEST('melune-updater', '插件更新', '1.2.5', SHA('4'), 'tool', 'utility'),
        ];
        const vOfficial = [V_MANIFEST('melune-lyrics-plus', '歌词增强', '1.0.0', SHA('5'), 'music', 'lyrics')];
        const vStore = {
          installed: [
            ...vOwn.map((m) => ({ manifest: m, enabled: true, registryUrl: THIRDPARTY_URL, updatedAt: 1000 })),
            { manifest: vOfficial[0], enabled: true, registryUrl: OFFICIAL_URL, updatedAt: 500 },
          ],
          registries: [{ id: 'tp', url: THIRDPARTY_URL }],
          pendingReview: null,
          getAvailableUpdate: () => null,
          refreshAllRegistries: async () => ({ syncedCount: 1, updatesCount: 0 }),
          confirmPendingInstall: async () => true,
          cancelInstallReview: () => { vStore.pendingReview = null; },
        };
        const vApp = { config: { globalProperties: { $pinia: { _s: new Map([['plugins', vStore]]) } } } };
        globalThis.document = { getElementById: (id) => (id === 'app' ? { __vue_app__: vApp } : null) };
        try {
          const vCtx = makeCtx();
          vCtx.ctx.plugins = null;
          vCtx.registryByUrl[OFFICIAL_URL] = { protocol: 'melune-registry/v1', id: 'off', name: '官方', plugins: vOfficial };
          vCtx.registryByUrl[THIRDPARTY_URL] = { protocol: 'melune-registry/v1', id: 'tp', name: '第三方', plugins: vOwn };
          const vPlugin = loadPlugin(code, vCtx.ctx);
          await vPlugin.setup(vCtx.ctx);
          await new Promise((r) => setTimeout(r, 60));
          const vPanel = vCtx.getPanel();
          let vView = vPanel.render();
          validateView(vView, manifest.id);
          const vBlocks = vView.sections.flatMap((s) => s.blocks);
          const vSeg = vBlocks.find((b) => b.type === 'segmented' && b.id === 'mainTab');
          assert.ok(vSeg && vSeg.action === 'switchTab' && vSeg.value === 'installed' && vSeg.options.length === 6, '插件更新 1.2.5：主面板使用分段胶囊页签分类，默认停留在「已装」');
          assert.ok(!vView.sections.some((s) => s.title === '更新历史' || s.title === '自动检查' || s.title === '旧版备份'), '插件更新 1.2.5：分类后默认页只展示「已装」，其它分组收进对应页签');
          const chips = vBlocks.find((b) => b.type === 'filter-chips');
          assert.ok(chips && chips.items.map((i) => i.label).join('/') === '全部/账号/音频/歌词/工具', '插件更新 1.2.5：已装插件提供「全部/账号/音频/歌词/工具」分类筛选胶囊');
          assert.deepStrictEqual(chips.items.map((i) => i.count), [5, 1, 1, 1, 2], '插件更新 1.2.5：分类胶囊显示各分类插件数量');
          assert.ok(chips.items.every((i) => i.action === 'setInstalledCategory') && chips.items.find((i) => i.label === '全部').active === true, '插件更新 1.2.5：分类胶囊默认选中「全部」并绑定筛选动作');
          let vList = vBlocks.find((b) => b.type === 'track-list' && b.items.some((i) => i.id.startsWith('log-')));
          assert.ok(vList && vList.items.length === 5, '插件更新 1.2.5：「全部」下展示全部已装插件');
          const vThirdItem = vList.items.find((i) => i.id === 'log-melune-daily-checkin');
          const vOfficialItem = vList.items.find((i) => i.id === 'log-melune-lyrics-plus');
          assert.ok(vThirdItem && String(vThirdItem.subtitle).startsWith('第三方 · '), '插件更新 1.2.5：扩展源插件条目显示「第三方」分类');
          assert.ok(vOfficialItem && String(vOfficialItem.subtitle).startsWith('官方 · '), '插件更新 1.2.5：官方源插件条目显示「官方」分类');

          await vPanel.onAction('setInstalledCategory', { value: 'audio' });
          vView = vPanel.render();
          const vAudioBlocks = vView.sections.flatMap((s) => s.blocks);
          const vAudioChips = vAudioBlocks.find((b) => b.type === 'filter-chips');
          assert.ok(vAudioChips && vAudioChips.items.find((i) => i.label === '音频').active === true, '插件更新 1.2.5：点击「音频」后筛选胶囊切换选中态');
          let vFiltered = vAudioBlocks.find((b) => b.type === 'track-list' && b.items.some((i) => i.id.startsWith('log-')));
          assert.deepStrictEqual(vFiltered.items.map((i) => i.id), ['log-melune-genre-radio'], '插件更新 1.2.5：点击「音频」后只展示音频分类已装插件');
          assert.strictEqual(JSON.parse(vCtx.store.get('updater.installed-filter.v1') || 'null'), 'audio', '插件更新 1.2.5：已装插件分类筛选持久化');
          await vPanel.onAction('setInstalledCategory', { value: 'lyrics' });
          vFiltered = vPanel.render().sections.flatMap((s) => s.blocks).find((b) => b.type === 'track-list' && b.items.some((i) => i.id.startsWith('log-')));
          assert.deepStrictEqual(vFiltered.items.map((i) => i.id), ['log-melune-lyrics-plus'], '插件更新 1.2.5：点击「歌词」后只展示歌词分类插件（官方）');

          const vSettings = await showTab(vPanel, 'settings');
          const vSettingsBlocks = vSettings.sections.flatMap((s) => s.blocks);
          const vStatusList = vSettingsBlocks.find((b) => b.type === 'action-list' && b.items.some((i) => String(i.id || '').startsWith('source-status-')));
          assert.ok(vStatusList && vStatusList.items.some((i) => i.title === '弥音-官方插件' && i.subtitle.includes('1 条')), '插件更新 1.2.5：设置页源状态显示「弥音-官方插件」');
          assert.ok(vStatusList && vStatusList.items.some((i) => i.title === '弥音-扩展插件' && i.subtitle.includes('4 条')), '插件更新 1.2.5：设置页源状态显示「弥音-扩展插件」');
          assert.ok(!vStatusList.items.some((i) => String(i.title || '').includes('官方手机源') || String(i.title || '').includes('自有插件源')), '插件更新 1.2.5：旧源名称「官方手机源 / 自有插件源」不再显示');
          const vHistory = await showTab(vPanel, 'history');
          assert.ok(vHistory.sections.some((s) => s.title === '更新历史'), '插件更新 1.2.5：点击「历史」页签展示更新历史');
          if (typeof vPlugin.teardown === 'function') await vPlugin.teardown();
        } finally {
          delete globalThis.document;
        }
      }

      ok('插件更新（v1.2.5）：分类页签 · 已装插件账号/音频/歌词/工具筛选 · 官方/第三方来源标记 · 弥音-官方插件/弥音-扩展插件源名称 · 入口角标常显 · 最近更新倒序 · 更新历史 · 失败保护 · 忽略版本 · 双源巡检')
    }
  }

  console.log(`\n全部通过：${passed} 项断言，${dirs.length} 款插件。`);
  process.exit(0);
}

main().catch((err) => {
  console.error(`\n自测失败：${(err && err.message) || err}`);
  process.exit(1);
});
