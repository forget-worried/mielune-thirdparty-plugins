// melune-updater v1.0.1 — 更新器-PC (melune-ext/v1)
// 面向电脑端的插件巡检器：同时巡检「官方 PC 桌面源」与「第三方扩展源」，拉取最新插件清单并与
// 本机已装插件逐条比对（语义版本升级 + 同版本 SHA-256 热修复），经宿主插件管理桥接完成
// 单插件独立热更新或全量一键更新，无损保留各插件隔离沙箱数据。
//
// 能力边界（依 PureTone melune-ext/v1 沙箱规范）：
//  - 读取本机已装清单 / 版本比对 / 下载校验并覆盖安装更新，必须由宿主开放受控桥接；
//    第三方插件沙箱无法跨前缀读取安装记录，也无法写安装目录。
//  - 未探测到宿主桥接时，本面板退化为「源仓库巡检 + 安装深链生成」：完整列出两个源的条目，
//    为每条生成 melune://ext/install 安装深链并支持复制；本机已装与一键更新请在扩展中心完成。
//
// 兼容的宿主桥接子域：ctx.plugins（方法名兼容 listInstalled / getInstalledPlugins、
// installOrUpdate / install / installPlugin、updateAllAvailable / updateAll）。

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

    // ---- 宿主插件管理桥接探测（旧宿主 / 未打补丁时为 null，走降级巡检） ----
    function detectBridge() {
      const p = ctx.plugins || null;
      if (!p || typeof p !== 'object') return null;
      const listInstalled =
        p.listInstalled || p.getInstalledPlugins || p.listInstalledPlugins || null;
      if (typeof listInstalled !== 'function') return null;
      const install =
        p.installOrUpdate || p.install || p.installPlugin || p.installPluginManifest || null;
      const updateAll =
        p.updateAllAvailable || p.updateAll || p.updateAllAvailablePlugins || null;
      return {
        listInstalled,
        install: typeof install === 'function' ? install : null,
        updateAll: typeof updateAll === 'function' ? updateAll : null,
      };
    }

    // 探测宿主是否开放了「打开 melune:// 深链」的桥接（当前官方宿主未开放，保留向前兼容）
    // 补丁桥接命名：ctx.ui.openExternalUrl(url)；旧名 openExternal/openUrl/openDeepLink 一并兼容
    function detectDeepLinkOpener() {
      const ui = ctx.ui || {};
      const p = ctx.plugins || {};
      const candidates = [
        ui.openExternalUrl,
        ui.openExternal,
        ui.openUrl,
        ui.openDeepLink,
        p.openDeepLink,
        p.openUrl,
      ];
      return candidates.find((c) => typeof c === 'function') || null;
    }

    const bridge = detectBridge();
    const bridgeOk = Boolean(bridge);
    const deepLinkOpener = detectDeepLinkOpener();

    let installed = []; // { id, name, version, sha256, enabled, registryUrl, updatedAt }
    let remoteMap = {}; // id -> { manifest, registryUrl, registryName, sourceId }
    let updateList = []; // 可更新
    let latestList = []; // 已是最新
    let missingList = []; // 源端有、本地未装（无桥接时即全部源条目）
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

    function buildInstallLink(registryUrl, pluginId) {
      const reg = String(registryUrl || '').trim();
      const id = String(pluginId || '').trim();
      if (!reg || !id) return '';
      return `melune://ext/install?registry=${encodeURIComponent(reg)}&id=${encodeURIComponent(id)}`;
    }

    async function fetchJson(url, headers, timeoutMs) {
      // 优先 getJson；失败时退回 getText 手动解析，避免宿主 JSON 解析异常导致整条源丢失
      try {
        const json = await ctx.http.getJson(url, headers, timeoutMs);
        if (json && typeof json === 'object') return json;
      } catch (err) {
        const text = await ctx.http.getText(url, headers, timeoutMs);
        if (text && text.body) {
          try {
            return JSON.parse(text.body);
          } catch {
            // 继续抛出让上层记录失败
          }
        }
        throw err instanceof Error ? err : new Error(String(err || '源不可达'));
      }
      return null;
    }

    async function fetchRegistry(source) {
      const headers = { Accept: 'application/json', 'Cache-Control': 'no-cache' };
      const data = await fetchJson(source.registryUrl, headers, 8000);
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
          // 1. 读取本机已装快照（仅宿主桥接可读；无桥接时保持空列表，不伪造已装）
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
          ctx.log(
            'info',
            `巡检完成：已装 ${installed.length}，可更新 ${updateList.length}，源条目 ${Object.keys(remoteMap).length}`,
          );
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
      if (!bridgeOk || !bridge.install || busy) return;
      updatingId = item.local.id;
      ctx.ui.refreshPanel();
      try {
        const result = await bridge.install(item.manifest, item.registryUrl);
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
      if (!bridgeOk || !bridge.updateAll || busy) return;
      busy = true;
      ctx.ui.refreshPanel();
      try {
        const result = await bridge.updateAll();
        const updated = Number(result?.updated || 0);
        const failed = Number(result?.failed || 0);
        if (updated > 0) {
          ctx.ui.toast(
            failed > 0 ? `已热更新 ${updated} 款（${failed} 款失败）` : `已无损热更新 ${updated} 款插件`,
          );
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

    async function openInstallLink(registryUrl, pluginId, pluginName) {
      const link = buildInstallLink(registryUrl, pluginId);
      if (!link) return;
      if (deepLinkOpener) {
        try {
          await deepLinkOpener(link);
          ctx.ui.toast(`已唤起安装：「${pluginName}」`);
          return;
        } catch (err) {
          ctx.log('warn', `深链唤起失败，改为复制链接：${err?.message || err}`);
        }
      }
      await ctx.ui.copy(link);
      ctx.ui.toast('已复制安装深链，请在扩展中心添加源或搜索安装');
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
      const sourceCount = Object.keys(remoteMap).length;

      // 顶部主卡片
      const stats = [{ label: '源条目', value: String(sourceCount) }];
      if (bridgeOk) {
        stats.unshift(
          { label: '已装', value: String(installed.length) },
          { label: '可更新', value: String(updateList.length) },
        );
      }
      sections.push({
        title: undefined,
        blocks: [
          {
            type: 'hero-banner',
            title: '插件更新器-PC',
            subtitle: bridgeOk
              ? `双源巡检 · 本机已装 ${installed.length} 款 · 可更新 ${updateList.length} 款`
              : '双源巡检 · 当前宿主未开放本机清单 / 更新桥接，仅做源条目巡检与安装链接生成',
            badge: updateList.length > 0 ? `${updateList.length} 款可更新` : '已是最新',
            tone: updateList.length > 0 ? 'accent' : 'emerald',
            stats,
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
              title: '本机已装清单与一键更新需在扩展中心完成',
              text: '第三方插件沙箱无法读取本机安装记录，也不能直接覆盖安装别的插件。当前面板可巡检两个源的全部条目并生成安装深链；如需版本比对与一键热更新，请在宿主「扩展插件」中心操作，或使用已开放插件管理桥接的宿主版本。',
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

      // 可更新条目（仅宿主桥接可读本机版本时）
      if (bridgeOk && updateList.length > 0) {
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
                  disabled: busy || !bridge.updateAll,
                  allowWhileBusy: true,
                },
              ],
            },
          ],
        });
      }

      // 已是最新（仅宿主桥接）
      if (bridgeOk && latestList.length > 0) {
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

      // 源端条目（本机未装 / 无桥接时全部展示）
      if (missingList.length > 0) {
        sections.push({
          title: bridgeOk ? '源端可安装（本机未装）' : '源仓库条目',
          blocks: [
            {
              type: 'action-list',
              items: missingList.map((m) => ({
                id: `miss-${m.manifest.id}`,
                title: m.manifest.name,
                subtitle: `v${m.manifest.version} · ${m.registryName}${m.manifest.author ? ` · ${m.manifest.author}` : ''}`,
                badge: bridgeOk ? '未安装' : '源条目',
                badgeTone: 'muted',
                action: 'openInstallLink',
                payload: {
                  registryUrl: m.registryUrl,
                  pluginId: m.manifest.id,
                  pluginName: m.manifest.name,
                },
                actionLabel: deepLinkOpener ? '打开安装' : '复制安装链接',
              })),
            },
          ],
        });
      }

      // 本地已装但源端无记录（仅宿主桥接）
      if (bridgeOk && unknownList.length > 0) {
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

      return { subtitle: '双源插件巡检与安装链接生成', sections };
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
        case 'openInstallLink':
          await openInstallLink(
            String(p.registryUrl || ''),
            String(p.pluginId || ''),
            String(p.pluginName || ''),
          );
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
