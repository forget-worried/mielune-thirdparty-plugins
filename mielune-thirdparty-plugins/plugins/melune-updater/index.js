// melune-updater v1.0.0 — 更新器-PC (melune-ext/v1)
// 面向电脑端的插件更新器：同时巡检「官方 PC 桌面源」与「第三方扩展源」，拉取最新清单并与
// 本机已装插件逐条比对（语义版本升级 + 同版本 SHA-256 热修复），经宿主插件管理桥接完成
// 单插件独立热更新或全量一键更新，无损保留各插件隔离沙箱数据。
// 仅适配桌面端；宿主未开放插件管理桥接（ctx.plugins）时给出明确降级提示，不伪造更新结果。
//
// 依赖宿主桥接（需 PureTone 主程序打配套插件管理补丁）：
//   ctx.plugins.listInstalled()      -> 本地已装插件只读快照
//   ctx.plugins.getInstalled(id)     -> 单条本地快照
//   ctx.plugins.checkUpdate(id)       -> 宿主侧更新候选（可选，兜底用本地比对）
//   ctx.plugins.installOrUpdate(m, u)-> 受控安装 / 热更新（走宿主 SHA-256 校验）
//   ctx.plugins.updateAllAvailable() -> 全量一键更新

module.exports = defineMelunePlugin({
  async setup(ctx) {
    const SNAPSHOT_KEY = 'updater.snapshot.v1';

    const SOURCES = [
      {
        id: 'official-desktop',
        name: '官方 PC 桌面源',
        registryUrl:
          'https://raw.githubusercontent.com/HaydenXue/melune-plugins/main/melune-desktop-registry.json',
      },
      {
        id: 'thirdparty',
        name: '第三方扩展源',
        registryUrl:
          'https://raw.githubusercontent.com/forget-worried/mielune-thirdparty-plugins/main/mielune-thirdparty-plugins/melune-registry.json',
      },
    ];

    // ---- 宿主插件管理桥接探测（旧宿主 / 未打补丁时为 null，走降级提示） ----
    const bridge = ctx.plugins || null;
    const bridgeOk = Boolean(
      bridge &&
        typeof bridge.listInstalled === 'function' &&
        typeof bridge.installOrUpdate === 'function',
    );

    let installed = []; // { id, name, version, sha256, enabled, registryUrl, updatedAt }
    let remoteMap = {}; // id -> { manifest, registryUrl, registryName, sourceId }
    let updateList = []; // 可更新
    let latestList = []; // 已是最新
    let missingList = []; // 源端有、本地未装
    let unknownList = []; // 本地已装、源端无记录
    let sourceErrors = []; // 拉取失败的源
    let lastCheckedAt = 0;
    let busy = false;
    let updatingId = '';
    let refreshPromise = null;

    // ---- 语义版本比较（与宿主 compareSemver 口径一致：>0 表示远端更新） ----
    function parseVersion(v) {
      const str = String(v || '').trim();
      const [main, pre] = str.split('-');
      const nums = main.split('.').map((n) => parseInt(n, 10) || 0);
      while (nums.length < 3) nums.push(0);
      return { nums, pre: pre ? pre.toLowerCase() : null };
    }
    function compareSemver(a, b) {
      const pa = parseVersion(a);
      const pb = parseVersion(b);
      for (let i = 0; i < 3; i += 1) {
        if (pa.nums[i] !== pb.nums[i]) return pa.nums[i] > pb.nums[i] ? 1 : -1;
      }
      if (pa.pre && !pb.pre) return -1;
      if (!pa.pre && pb.pre) return 1;
      if (pa.pre && pb.pre) return pa.pre < pb.pre ? -1 : pa.pre > pb.pre ? 1 : 0;
      return 0;
    }

    function normalizeSnapshot(raw) {
      const list = Array.isArray(raw) ? raw : [];
      return list
        .filter((p) => p && typeof p.id === 'string' && p.id)
        .map((p) => ({
          id: p.id,
          name: String(p.name || p.id),
          version: String(p.manifest?.version || p.version || '0.0.0'),
          sha256: String(p.manifest?.sha256 || p.sha256 || '').toLowerCase(),
          enabled: p.enabled !== false,
          registryUrl: p.registryUrl || p.manifest?.downloadUrl || '',
          updatedAt: Number(p.updatedAt || 0),
        }));
    }

    function isValidManifest(m) {
      return Boolean(
        m &&
          typeof m.id === 'string' &&
          m.id &&
          typeof m.version === 'string' &&
          m.version &&
          typeof m.sha256 === 'string' &&
          /^[0-9a-f]{64}$/i.test(m.sha256),
      );
    }

    async function fetchRegistry(source) {
      const headers = { Accept: 'application/json', 'Cache-Control': 'no-cache' };
      const data = await ctx.http.getJson(source.registryUrl, headers, 8000);
      const plugins = Array.isArray(data?.plugins) ? data.plugins : [];
      for (const manifest of plugins) {
        if (!isValidManifest(manifest)) continue;
        if (remoteMap[manifest.id]) continue; // 同 ID 去重，先到先得
        remoteMap[manifest.id] = {
          manifest,
          registryUrl: source.registryUrl,
          registryName: source.name,
          sourceId: source.id,
        };
      }
    }

    function classify() {
      updateList = [];
      latestList = [];
      missingList = [];
      unknownList = [];
      const installedIds = new Set();

      for (const local of installed) {
        installedIds.add(local.id);
        const remote = remoteMap[local.id];
        if (!remote) {
          unknownList.push(local);
          continue;
        }
        const cmp = compareSemver(remote.manifest.version, local.version);
        const hotfix =
          cmp === 0 && Boolean(local.sha256) && remote.manifest.sha256.toLowerCase() !== local.sha256;
        const item = {
          local,
          manifest: remote.manifest,
          registryUrl: remote.registryUrl,
          registryName: remote.registryName,
          newer: cmp > 0,
          hotfix,
        };
        if (cmp > 0 || hotfix) updateList.push(item);
        else latestList.push(item);
      }

      for (const id of Object.keys(remoteMap)) {
        if (!installedIds.has(id)) {
          missingList.push(remoteMap[id]);
        }
      }
    }

    function refresh() {
      if (refreshPromise) return refreshPromise;
      busy = true;
      refreshPromise = (async () => {
        sourceErrors = [];
      try {
        // 1. 读取本机已装快照
        if (bridgeOk) {
          installed = normalizeSnapshot(await bridge.listInstalled());
        } else {
          installed = [];
        }

        // 2. 并发拉取两个源的注册表
        remoteMap = {};
        const settled = await Promise.allSettled(SOURCES.map((s) => fetchRegistry(s)));
        settled.forEach((res, idx) => {
          if (res.status === 'rejected') {
            sourceErrors.push({
              source: SOURCES[idx].name,
              message: String(res.reason?.message || res.reason || '拉取失败'),
            });
          }
        });

        // 3. 逐条比对并分组
        classify();
        lastCheckedAt = Date.now();

        await ctx.storage.set(SNAPSHOT_KEY, {
          lastCheckedAt,
          installed: installed.map((p) => ({ id: p.id, name: p.name, version: p.version })),
          updateIds: updateList.map((u) => u.local.id),
        });
        ctx.log('info', `巡检完成：已装 ${installed.length}，可更新 ${updateList.length}`);
      } catch (err) {
        ctx.log('error', `巡检异常：${err?.message || err}`);
      } finally {
        busy = false;
        updatingId = '';
        ctx.ui.refreshPanel();
      }
      })();
      refreshPromise.finally(() => {
        refreshPromise = null;
      });
      return refreshPromise;
    }

    async function installOne(item) {
      if (!bridgeOk || busy) return;
      updatingId = item.local.id;
      ctx.ui.refreshPanel();
      try {
        const result = await bridge.installOrUpdate(item.manifest, item.registryUrl);
        const ok = Boolean(result?.ok);
        if (ok) {
          ctx.ui.toast(`已热更新「${item.local.name}」→ v${item.manifest.version}`);
          ctx.log('info', `单插件更新成功：${item.local.id}@${item.manifest.version}`);
        } else {
          ctx.ui.toast(result?.reason || `「${item.local.name}」更新未成功`);
          ctx.log('warn', `单插件更新未成功：${item.local.id} ${result?.reason || ''}`);
        }
      } catch (err) {
        ctx.ui.toast(`更新失败：${err?.message || err}`);
        ctx.log('error', `单插件更新异常：${item.local.id} ${err?.message || err}`);
      } finally {
        updatingId = '';
        await refresh();
      }
    }

    async function updateAll() {
      if (!bridgeOk || busy) return;
      busy = true;
      ctx.ui.refreshPanel();
      try {
        const result = await bridge.updateAllAvailable();
        const updated = Number(result?.updated || 0);
        const failed = Number(result?.failed || 0);
        if (updated > 0) {
          ctx.ui.toast(failed > 0 ? `已热更新 ${updated} 款（${failed} 款失败）` : `已无损热更新 ${updated} 款插件`);
        } else {
          ctx.ui.toast(failed > 0 ? `${failed} 款插件更新失败` : '当前没有可更新的插件');
        }
        ctx.log('info', `全量更新完成：成功 ${updated}，失败 ${failed}`);
      } catch (err) {
        ctx.ui.toast(`全量更新失败：${err?.message || err}`);
        ctx.log('error', `全量更新异常：${err?.message || err}`);
      } finally {
        busy = false;
        await refresh();
      }
    }

    function copySources() {
      const text = SOURCES.map((s) => `${s.name}\n${s.registryUrl}`).join('\n\n');
      void ctx.ui.copy(text);
      ctx.ui.toast('已复制两个插件源地址');
    }

    function fmtTime(ts) {
      if (!ts) return '尚未巡检';
      const d = new Date(ts);
      const pad = (n) => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }

    // 启动时先读取上次巡检快照用于展示，再异步刷新
    const saved = await ctx.storage.get(SNAPSHOT_KEY, null);
    if (saved && typeof saved === 'object') {
      lastCheckedAt = Number(saved.lastCheckedAt || 0);
    }
    void refresh();

    function render() {
      const sections = [];

      // 顶部主卡片
      sections.push({
        title: undefined,
        blocks: [
          {
            type: 'hero-banner',
            title: '插件更新器-PC',
            subtitle: `双源巡检 · 本机已装 ${installed.length} 款 · 可更新 ${updateList.length} 款`,
            badge: updateList.length > 0 ? `${updateList.length} 款可更新` : '已是最新',
            tone: updateList.length > 0 ? 'accent' : 'emerald',
            stats: [
              { label: '已装', value: String(installed.length) },
              { label: '可更新', value: String(updateList.length) },
              { label: '源条目', value: String(Object.keys(remoteMap).length) },
            ],
            primaryAction: {
              label: busy ? '巡检中…' : '重新巡检',
              action: 'refresh',
              loading: busy,
              allowWhileBusy: true,
            },
            secondaryAction: { label: '复制源地址', action: 'copySources' },
          },
        ],
      });

      // 桥接降级提示
      if (!bridgeOk) {
        sections.push({
          title: undefined,
          blocks: [
            {
              type: 'notice',
              tone: 'warning',
              title: '当前宿主未开放插件管理桥接',
              text: '本更新器需要 PureTone 主程序配套的插件管理补丁（ctx.plugins）才能读取本机已装版本并一键热更新。请在「扩展插件」中心直接查看与更新；若已打补丁，请重启主程序后再进入本面板。',
            },
          ],
        });
      }

      // 源不可达提示
      if (sourceErrors.length > 0) {
        sections.push({
          title: undefined,
          blocks: [
            {
              type: 'notice',
              tone: 'error',
              title: '部分插件源不可达',
              text: sourceErrors.map((e) => `${e.source}：${e.message}`).join('；'),
            },
          ],
        });
      }

      // 可更新条目
      if (updateList.length > 0) {
        sections.push({
          title: '可更新插件',
          blocks: [
            {
              type: 'action-list',
              items: updateList.map((u) => ({
                id: `up-${u.local.id}`,
                title: u.local.name,
                subtitle: `v${u.local.version} → v${u.manifest.version}${u.hotfix ? '（同版本热修复）' : ''} · ${u.registryName}`,
                badge: u.newer ? '版本升级' : '热修复',
                badgeTone: 'warning',
                action: 'updateOne',
                payload: { id: u.local.id },
                actionLabel: updatingId === u.local.id ? '更新中…' : '更新',
                variant: 'primary',
                disabled: busy,
              })),
            },
            {
              type: 'button-row',
              buttons: [
                {
                  id: 'update-all',
                  label: updateList.length > 1 ? `一键更新全部（${updateList.length}）` : '一键更新全部',
                  action: 'updateAll',
                  variant: 'primary',
                  loading: busy,
                  disabled: busy,
                  allowWhileBusy: true,
                },
              ],
            },
          ],
        });
      }

      // 已是最新
      if (latestList.length > 0) {
        sections.push({
          title: '已是最新',
          blocks: [
            {
              type: 'action-list',
              items: latestList.map((l) => ({
                id: `latest-${l.local.id}`,
                title: l.local.name,
                subtitle: `v${l.local.version} · ${l.registryName}`,
                badge: '最新',
                badgeTone: 'success',
                action: 'noop',
                payload: {},
              })),
            },
          ],
        });
      }

      // 源端有、本地未装（引导去扩展中心安装，本面板不擅自新装）
      if (missingList.length > 0) {
        sections.push({
          title: '源端可安装（本机未装）',
          blocks: [
            {
              type: 'action-list',
              items: missingList.map((m) => ({
                id: `miss-${m.manifest.id}`,
                title: m.manifest.name,
                subtitle: `v${m.manifest.version} · ${m.registryName}`,
                badge: '未安装',
                badgeTone: 'muted',
                action: 'openStore',
                payload: { registryUrl: m.registryUrl },
                actionLabel: '去扩展中心',
              })),
            },
          ],
        });
      }

      // 本地已装但源端无记录
      if (unknownList.length > 0) {
        sections.push({
          title: '未在源端找到记录',
          blocks: [
            {
              type: 'action-list',
              items: unknownList.map((u) => ({
                id: `unknown-${u.id}`,
                title: u.name,
                subtitle: `v${u.version} · 当前已安装`,
                badge: '无源记录',
                badgeTone: 'muted',
                action: 'noop',
                payload: {},
              })),
            },
          ],
        });
      }

      // 底部巡检时间
      sections.push({
        title: undefined,
        blocks: [
          {
            type: 'kv-grid',
            columns: 2,
            items: [
              { label: '上次巡检', value: fmtTime(lastCheckedAt) },
              { label: '适配端', value: '仅电脑端' },
            ],
          },
        ],
      });

      return { subtitle: '双源插件巡检与热更新', sections };
    }

    function getBadge() {
      if (updateList.length > 0) {
        return { text: `${updateList.length} 款可更新`, tone: 'warning' };
      }
      return null;
    }

    async function onAction(action, payload) {
      const p = payload || {};
      switch (action) {
        case 'refresh':
          await refresh();
          break;
        case 'updateOne': {
          const target = updateList.find((u) => u.local.id === String(p.id));
          if (target) await installOne(target);
          break;
        }
        case 'updateAll':
          await updateAll();
          break;
        case 'copySources':
          copySources();
          break;
        case 'openStore':
          // 纯插件沙箱无法直接唤起扩展中心安装窗；复制对应源地址引导用户前往
          if (p.registryUrl) {
            void ctx.ui.copy(String(p.registryUrl));
            ctx.ui.toast('已复制源地址，请在扩展中心添加后安装');
          }
          break;
        case 'noop':
        default:
          break;
      }
    }

    ctx.registerPanel({ render, onAction, getBadge });
  },

  teardown() {
    // 本插件不持有定时器 / 全局句柄，无需释放资源
  },
});
