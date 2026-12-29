/**
 * 插件更新（melune-updater）v1.2.3 · melune-ext/v1 · 适配手机端与桌面端（跨平台）
 * 作者：忘忧 · 许可：MIT
 *
 * 能力总览：
 *  1. 多源巡检：官方源（桌面端自动用 melune-desktop-registry.json，手机端自动用 melune-registry.json）
 *     + 自有插件源（不归入第三方源分类）+ 用户自定义第三方源（数量不限，最多 20 个），按插件 ID 去重合并。
 *     每个源自动多线路容错（同一时刻并发竞速，先到先得）：
 *       上次成功线路 → ghfast 加速 → gh-proxy 加速 → GitHub Raw 直连（带时间戳防缓存）
 *       →（全部失败时兜底）jsDelivr CDN gcore / fastly / cdn
 *  2. 应用内第三方源自动识别：自动读取宿主插件中心已保存的插件源（应用「我的 → 扩展插件 → 插件源」里添加的其它第三方源），
 *     与自有插件源去重合并后参与巡检、版本比对、一键更新和自动检查；无需在插件内部重复添加。
 *     面板只把「其它第三方源」列在第三方插件源区，并显示命中状态、可删除；自有插件源固定内置，不归入第三方分类。
 *  3. 读取本机已装清单（三层通道，从强到弱，手机端 / 桌面端通用的 Pinia 插件中心直连为主）：
 *       a) 宿主受控桥接 ctx.plugins（宿主打了 host-patch 时优先）
 *       b) 宿主插件中心直连（Pinia `plugins` store，经挂载容器 #app.__vue_app__ 取得）
 *       c) 本机安装记录只读（桌面端 Tauri echo_sys_kv_get · plugins.installed.v1；手机端 Capacitor Preferences）
 *  4. 版本比对：远端语义版本更高，或同版本 SHA-256 变化（热修复）→ 标为「可更新」。
 *  5. 一键更新：复用宿主自带安装管线（下载 → SHA-256 校验 → 写安装记录 → 热重载），
 *     单插件更新 / 一键全部更新；不手写安装记录、不绕过宿主校验。
 *  6. 已装插件清单 + 更新日志 + 卸载（合并分组）：列出本机全部已装插件并按「可更新 / 已最新 / 无源记录」标注，
 *     点条目查看更新日志，右侧「卸载」直接走宿主 uninstallPlugin 卸载管线（不弹二次确认），
 *     从该插件所属插件源自动发现并解析更新日志（更新日志.md / CHANGELOG.md 等，兼容 GitHub Raw 镜像线路与
 *     manifest.changelogUrl / changelog 字段），按版本倒序折叠展示，标注「当前已装 / 可更新」，可直接在详情页更新。
 *  7. melune:// 安装深链：宿主桥接 / 桌面端 Tauri echo_sys_open_external / 手机端 Capacitor App / Browser / 复制链接 多级降级。
 *  8. 自动检查开关：开启后按用户自定义的间隔（默认 60 分钟，面板内可随时修改为任意 1 分钟 ~ 7 天）
 *     自动拉取最新版插件清单，只要有插件可更新就弹出 Toast 提醒并在插件入口显示角标。
 *  9. 自动静默更新：自动检查分组内新增开关，开启后自动扫描出的可更新插件直接静默后台更新
 *     （复用同一宿主校验安装管线：下载 → SHA-256 校验 → 写安装记录 → 热重载），不弹窗、不打扰，
 *     只在面板记录上次静默更新时间与更新数量。
 */

const UPDATER_AUTO_DEFAULT_MIN = 60;
const UPDATER_AUTO_MIN_MIN = 1;
const UPDATER_AUTO_MAX_MIN = 7 * 24 * 60; // 最长 7 天
const UPDATER_PER_TRY_TIMEOUT_MS = 9000;
const CHANGELOG_TTL_MS = 10 * 60 * 1000;
let __updaterAutoTimer = null;

module.exports = defineMelunePlugin({
  async setup(ctx) {
    const SNAPSHOT_KEY = 'updater.snapshot.v1';
    const AUTO_KEY = 'updater.auto.v1';
    const ENDPOINTS_KEY = 'updater.endpoints.v1';
    const CUSTOM_SOURCES_KEY = 'updater.sources.v1';
    const HIDDEN_SOURCES_KEY = 'updater.hidden-sources.v1';
    const HISTORY_KEY = 'updater.history.v1';
    const BACKUPS_KEY = 'updater.backups.v1';
    const IGNORED_KEY = 'updater.ignored.v1';
    const FAILURE_KEY = 'updater.last-failure.v1';
    const UPDATED_KEY = 'updater.updatedAt.v1';
    const TAB_KEY = 'updater.tab.v1';
    const FILTER_KEY = 'updater.installed-filter.v1';
    const HISTORY_MAX = 80;
    const MAX_CUSTOM_SOURCES = 20;
    const HOST_INSTALLED_KEY = 'plugins.installed.v1';
    const JSON_HEADERS = { Accept: 'application/json, text/plain, */*', 'Cache-Control': 'no-cache' };
    const TEXT_HEADERS = { Accept: 'text/plain, text/markdown, */*', 'Cache-Control': 'no-cache' };
    const MIRROR_PREFIXES = ['https://ghfast.top/', 'https://gh-proxy.com/'];
    const CHANGELOG_FILE_NAMES = ['更新日志.md', 'CHANGELOG.md', 'changelog.md'];

    // ---------- 已装插件图标：读取本机 / 源端清单的 icon + category，生成与宿主一致的渐变图标 ----------
    // 与宿主 pluginUiMeta.ts 一致的 Tabler 图标路径（tool 为小扳手，避免被误画成耳机）
    const PLUGIN_ICON_PATHS = {
      "layout-grid": "<path fill=\"none\" stroke=\"#ffffff\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M4 5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zm10 0a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1zM4 15a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zm10 0a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1z\"/>",
      "calendar-check": "<path fill=\"none\" stroke=\"#ffffff\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M11.5 21H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v6M16 3v4M8 3v4m-4 4h16m-5 8l2 2l4-4\"/>",
      "users-group": "<path fill=\"none\" stroke=\"#ffffff\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M10 13a2 2 0 1 0 4 0a2 2 0 0 0-4 0m-2 8v-1a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v1M15 5a2 2 0 1 0 4 0a2 2 0 0 0-4 0m2 5h2a2 2 0 0 1 2 2v1M5 5a2 2 0 1 0 4 0a2 2 0 0 0-4 0m-2 8v-1a2 2 0 0 1 2-2h2\"/>",
      "microphone": "<path fill=\"none\" stroke=\"#ffffff\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M15 12.9A5 5 0 1 0 11.098 9M15 12.9l-3.902-3.899l-7.513 8.584a2 2 0 1 0 2.827 2.83z\"/>",
      "download": "<path fill=\"none\" stroke=\"#ffffff\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2M7 11l5 5l5-5m-5-7v12\"/>",
      "devices": "<g fill=\"none\" stroke=\"#ffffff\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"M13 9a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-6a1 1 0 0 1-1-1z\"/><path d=\"M18 8V5a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h9m3-9h2\"/></g>",
      "headphones": "<g fill=\"none\" stroke=\"#ffffff\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"M4 15a2 2 0 0 1 2-2h1a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zm11 0a2 2 0 0 1 2-2h1a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2z\"/><path d=\"M4 15v-3a8 8 0 0 1 16 0v3\"/></g>",
      "playlist-add": "<path fill=\"none\" stroke=\"#ffffff\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M19 8H5m0 4h9m-3 4H5m10 0h6m-3-3v6\"/>",
      "moon": "<path fill=\"none\" stroke=\"#ffffff\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M12 3h.393a7.5 7.5 0 0 0 7.92 12.446A9 9 0 1 1 12 2.992z\"/>",
      "wand": "<path fill=\"none\" stroke=\"#ffffff\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M6 21L21 6l-3-3L3 18zm9-15l3 3M9 3a2 2 0 0 0 2 2a2 2 0 0 0-2 2a2 2 0 0 0-2-2a2 2 0 0 0 2-2m10 10a2 2 0 0 0 2 2a2 2 0 0 0-2 2a2 2 0 0 0-2-2a2 2 0 0 0 2-2\"/>",
      "sparkles": "<path fill=\"none\" stroke=\"#ffffff\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M16 18a2 2 0 0 1 2 2a2 2 0 0 1 2-2a2 2 0 0 1-2-2a2 2 0 0 1-2 2m0-12a2 2 0 0 1 2 2a2 2 0 0 1 2-2a2 2 0 0 1-2-2a2 2 0 0 1-2 2M9 18a6 6 0 0 1 6-6a6 6 0 0 1-6-6a6 6 0 0 1-6 6a6 6 0 0 1 6 6\"/>",
      "wave-sine": "<path fill=\"none\" stroke=\"#ffffff\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M21 12h-2c-.894 0-1.662-.857-1.761-2c-.296-3.45-.749-6-2.749-6s-2.5 3.582-2.5 8s-.5 8-2.5 8s-2.452-2.547-2.749-6c-.1-1.147-.867-2-1.763-2h-2\"/>",
      "music": "<g fill=\"none\" stroke=\"#ffffff\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\"><path d=\"M3 17a3 3 0 1 0 6 0a3 3 0 0 0-6 0m10 0a3 3 0 1 0 6 0a3 3 0 0 0-6 0\"/><path d=\"M9 17V4h10v13M9 8h10\"/></g>",
      "tool": "<path fill=\"none\" stroke=\"#ffffff\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M7 10h3V7L6.5 3.5a6 6 0 0 1 8 8l6 6a2 2 0 0 1-3 3l-6-6a6 6 0 0 1-8-8z\"/>",
      "puzzle": "<path fill=\"none\" stroke=\"#ffffff\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2\" d=\"M4 7h3a1 1 0 0 0 1-1V5a2 2 0 0 1 4 0v1a1 1 0 0 0 1 1h3a1 1 0 0 1 1 1v3a1 1 0 0 0 1 1h1a2 2 0 0 1 0 4h-1a1 1 0 0 0-1 1v3a1 1 0 0 1-1 1h-3a1 1 0 0 1-1-1v-1a2 2 0 0 0-4 0v1a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1h1a2 2 0 0 0 0-4H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1\"/>",
    };
    const PLUGIN_ICON_GRADIENTS = {
      "layout-grid": ["#6366f1", "#ec4899"],
      "calendar-check": ["#3456be", "#5d82ff"],
      "users-group": ["#ff6b4a", "#ff375f"],
      "microphone": ["#f43f5e", "#fb7185"],
      "download": ["#0ea5e9", "#6366f1"],
      "devices": ["#007aff", "#5856d6"],
      "headphones": ["#a855f7", "#ec4899"],
      "playlist-add": ["#fa243c", "#ff6b4a"],
      "moon": ["#312e81", "#6366f1"],
      "wand": ["#8b5cf6", "#ec4899"],
      "sparkles": ["#0ea5e9", "#3456be"],
      "wave-sine": ["#0ea5e9", "#3456be"],
      "music": ["#0ea5e9", "#3456be"],
      "tool": ["#10b981", "#0d9488"],
      "puzzle": ["#10b981", "#0d9488"],
    };
    const pluginCoverCache = {};
    function pluginCover(manifest) {
      const m = manifest && typeof manifest === 'object' ? manifest : {};
      const direct = String(m.iconUrl || m.coverUrl || m.logo || '').trim();
      if (/^(https?:|data:image)/i.test(direct)) return direct;
      const rawIconKey = String(m.icon || '').trim().toLowerCase();
      const iconKey = rawIconKey === 'microphone-2' || rawIconKey === 'karaoke' ? 'microphone'
        : rawIconKey === 'mosaic' ? 'layout-grid'
        : rawIconKey === 'listen-together' ? 'headphones'
        : rawIconKey;
      const category = String(m.category || 'utility').trim().toLowerCase();
      const cacheKey = `${iconKey}|${category}`;
      if (pluginCoverCache[cacheKey]) return pluginCoverCache[cacheKey];
      let grad = PLUGIN_ICON_GRADIENTS[iconKey];
      if (iconKey === 'sparkles' && category === 'lyrics') grad = ['#8b5cf6', '#ec4899'];
      if (!grad) {
        if (category === 'audio') grad = ['#0ea5e9', '#3456be'];
        else if (category === 'account') grad = ['#3456be', '#6366f1'];
        else if (category === 'lyrics') grad = ['#8b5cf6', '#ec4899'];
        else grad = ['#10b981', '#0d9488'];
      }
      const path = PLUGIN_ICON_PATHS[iconKey] || PLUGIN_ICON_PATHS.puzzle;
      const svg =
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">' +
        `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${grad[0]}"/><stop offset="1" stop-color="${grad[1]}"/></linearGradient></defs>` +
        '<rect width="96" height="96" rx="24" fill="url(#g)"/>' +
        `<g transform="translate(24 24) scale(2)" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${path}</g>` +
        '</svg>';
      const uri = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      pluginCoverCache[cacheKey] = uri;
      return uri;
    }

    const OFFICIAL_DESKTOP_URL = 'https://raw.githubusercontent.com/HaydenXue/melune-plugins/main/melune-desktop-registry.json';
    const OFFICIAL_MOBILE_URL = 'https://raw.githubusercontent.com/HaydenXue/melune-plugins/main/melune-registry.json';
    const THIRDPARTY_URL = 'https://raw.githubusercontent.com/forget-worried/mielune-thirdparty-plugins/main/mielune-thirdparty-plugins/melune-registry.json';

    // 平台判断：优先读宿主注入的 ctx.env，其次 Capacitor / Tauri 全局特征，默认按桌面端处理
    function currentPlatform() {
      try {
        const e = ctx && ctx.env;
        if (e && typeof e.platform === 'string' && e.platform) return e.platform.toLowerCase();
        if (e && e.isAndroid === true) return 'android';
        if (e && e.isDesktop === false) return 'android';
      } catch (err) { /* ignore */ }
      const g = globalScope();
      try {
        if (g && g.Capacitor && typeof g.Capacitor.getPlatform === 'function') {
          const p = String(g.Capacitor.getPlatform() || '').toLowerCase();
          if (p) return p;
        }
      } catch (err) { /* ignore */ }
      try {
        if (g && (g.__TAURI_INTERNALS__ || g.__TAURI__)) return 'desktop';
      } catch (err) { /* ignore */ }
      return 'desktop';
    }

    function isMobilePlatform() {
      const p = currentPlatform();
      return p === 'android' || p === 'ios' || p === 'mobile';
    }

    function platformLabel() {
      return isMobilePlatform() ? '手机' : '桌面';
    }

    // 官方源随平台切换：桌面端读 PC 桌面官方源，手机端读手机官方源
    function officialSources() {
      if (isMobilePlatform()) {
        return [{ id: 'official-mobile', name: '弥音-官方插件', kind: 'official', registryUrl: OFFICIAL_MOBILE_URL }];
      }
      return [{ id: 'official-desktop', name: '弥音-官方插件', kind: 'official', registryUrl: OFFICIAL_DESKTOP_URL }];
    }

    // 自有插件源（原 id 保留 thirdparty 以兼容已记住的线路与历史状态；对外不再归类为第三方插件）
    const SOURCES = [
      {
        id: 'thirdparty',
        name: '弥音-扩展插件',
        registryUrl: THIRDPARTY_URL,
      },
    ];

    // ---------- 插件源工具：自有源 / 其它第三方源自动识别 / 去重 / 删除 ----------
    function urlKey(u) {
      return String(u || '').trim().toLowerCase().replace(/[?#].*$/, '').replace(/\/+$/, '');
    }

    function isOwnRegistryUrl(url) {
      return urlKey(url) === urlKey(THIRDPARTY_URL);
    }

    function isOfficialRegistryUrl(url, id) {
      const clean = urlKey(url);
      const officialKeys = [urlKey(OFFICIAL_DESKTOP_URL), urlKey(OFFICIAL_MOBILE_URL)];
      if (officialKeys.indexOf(clean) >= 0) return true;
      const rid = String(id || '').trim().toLowerCase();
      return (
        rid === 'haydenxue-melune-plugins' ||
        rid === 'xhd2005-melune-plugins' ||
        rid === 'haydenxue-melune-desktop-plugins' ||
        rid === 'xhd2005-melune-desktop-plugins'
      );
    }

    // 读取应用插件中心里用户自己添加的第三方源（宿主 Pinia plugins store.registries）
    function readHostRegistries() {
      const store = findHostPluginsStore();
      if (!store) return [];
      const out = [];
      const seen = {};
      try {
        const regs = store.registries;
        if (!Array.isArray(regs)) return [];
        regs.forEach((r) => {
          if (!r || typeof r !== 'object') return;
          const url = String(r.url || '').trim();
          if (!/^https:\/\//i.test(url)) return;
          const rid = String(r.id || '');
          if (isOfficialRegistryUrl(url, rid)) return;
          // 自有插件源固定内置，就算应用内也添加了同一地址，也不放进「其它第三方源」
          if (isOwnRegistryUrl(url)) return;
          const key = urlKey(url);
          if (!key || seen[key]) return;
          seen[key] = true;
          const name = String(r.name || '').trim() || `应用内源 · ${shortUrl(url)}`;
          out.push({
            id: `host-${hashText(key)}`,
            host: true,
            kind: 'host',
            registryId: rid,
            name,
            registryUrl: url,
            cachedPlugins: Array.isArray(r.plugins) ? r.plugins : [],
            addedAt: Number(r.addedAt) || 0,
          });
        });
      } catch (err) { /* ignore */ }
      return out;
    }

    // 自有插件源：始终内置参与巡检，不归入「第三方插件源」列表，也不允许在第三方列表里删除
    function ownSources() {
      return SOURCES.map((s) => Object.assign({}, s, { own: true, kind: 'own' }));
    }

    // 合并后的「其它第三方源」：应用内源优先（可同步删除）→ 旧版插件内手动源；排除官方源与自有源
    function thirdPartySources() {
      const out = [];
      const seen = {};
      const add = (src) => {
        const key = urlKey(src && src.registryUrl);
        if (!key || seen[key] || key === urlKey(THIRDPARTY_URL)) return;
        if (!src.host && hiddenSourceUrls.indexOf(key) >= 0) return;
        seen[key] = true;
        out.push(src);
      };
      readHostRegistries().forEach(add);
      for (const c of customSources) {
        add({
          id: c.id || customSourceId(c.url),
          name: c.name || `旧版手动源 · ${shortUrl(c.url)}`,
          registryUrl: c.url,
          custom: true,
          kind: 'custom',
        });
      }
      return out;
    }

    // ---------- 自定义源工具 ----------
    function hashText(str) {
      const s = String(str || '');
      let h = 2166136261;
      for (let i = 0; i < s.length; i += 1) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      return (h >>> 0).toString(36);
    }

    function customSourceId(url) {
      return `custom-${hashText(url)}`;
    }

    function shortUrl(u) {
      const s = String(u || '').replace(/^https?:\/\//i, '');
      if (s.length <= 44) return s;
      return `${s.slice(0, 22)}…${s.slice(-18)}`;
    }

    // 把用户粘贴的地址规范成「候选注册表 JSON 链接」列表：
    //  - raw.githubusercontent.com 链接：原样使用
    //  - github.com/<o>/<r>/blob/<分支>/<路径>：换成 raw 链接
    //  - github.com/<o>/<r> 或 /tree/<分支>[/<目录>]：按常见索引文件名探测
    //  - 其它 https 链接：原样使用（http 自动升级为 https）
    function normalizeSourceInput(raw) {
      let s = String(raw || '').trim().replace(/[\u200b-\u200d\ufeff]/g, '');
      s = s.replace(/^[<「\"'\s]+/, '').replace(/[>」\"'\s]+$/, '');
      if (!s) return [];
      if (!/^https?:\/\//i.test(s)) {
        if (/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}(?:[/:?#]|$)/i.test(s)) s = `https://${s}`;
        else return [];
      }
      let u;
      try {
        u = new URL(s);
      } catch (err) {
        return [];
      }
      if (u.protocol === 'http:') u.protocol = 'https:';
      const host = u.hostname.toLowerCase();
      const segs = u.pathname.split('/').filter(Boolean).map((x) => {
        try { return decodeURIComponent(x); } catch (e) { return x; }
      });
      if (host === 'github.com' && segs.length >= 2) {
        const owner = segs[0];
        const repo = segs[1].replace(/\.git$/i, '');
        const rawBase = `https://raw.githubusercontent.com/${owner}/${repo}`;
        if (segs.length >= 5 && (segs[2] === 'blob' || segs[2] === 'raw')) {
          return [`${rawBase}/${segs[3]}/${segs.slice(4).join('/')}`];
        }
        if (segs[2] === 'tree' && segs.length >= 4) {
          const dir = segs.slice(4).join('/');
          const prefix = dir ? `${rawBase}/${segs[3]}/${dir}` : `${rawBase}/${segs[3]}`;
          return [`${prefix}/melune-registry.json`, `${prefix}/melune-desktop-registry.json`];
        }
        if (segs.length === 2) {
          const out = [];
          for (const branch of ['main', 'master']) {
            for (const file of ['melune-registry.json', 'melune-desktop-registry.json']) {
              out.push(`${rawBase}/${branch}/${file}`);
            }
          }
          return out;
        }
        return [];
      }
      return [u.toString()];
    }

    // 单个 URL 的加速线路展开（raw 链接自动附 ghfast / gh-proxy 镜像）
    function mirrorTemplatesFor(base) {
      const out = [];
      if (/^https:\/\/raw\.githubusercontent\.com\//i.test(base)) {
        for (const prefix of MIRROR_PREFIXES) out.push(`${prefix}${base}`);
      }
      out.push(base);
      return out;
    }

    // 全部生效源：平台对应的官方源 + 自有插件源 + 其它第三方源（应用内添加 / 旧版手动）
    function allSources() {
      const out = officialSources().map((s) => Object.assign({}, s));
      for (const s of ownSources()) out.push(Object.assign({}, s));
      for (const s of thirdPartySources()) out.push(Object.assign({}, s));
      return out;
    }

    async function persistCustomSources() {
      try {
        await ctx.storage.set(CUSTOM_SOURCES_KEY, customSources);
      } catch (err) { /* ignore */ }
    }

    async function persistHiddenSources() {
      try {
        await ctx.storage.set(HIDDEN_SOURCES_KEY, hiddenSourceUrls);
      } catch (err) { /* ignore */ }
    }

    // ---------- 运行态 ----------
    let installed = [];        // 本机已装插件快照（归一化后）
    let remoteMap = {};        // 插件 ID → { manifest, registry, registryUrl, registryName }
    let sourceErrors = [];     // [{ source, message }]
    let sourceStatus = [];     // [{ source, ok, via, count }]
    let lastGoodEndpoints = {}; // { [sourceId]: 上次命中的线路模板 }
    let customSources = [];    // [{ id, url, name, addedAt }] 旧版插件内手动源（保留兼容）
    let hiddenSourceUrls = []; // 已从插件删除的其它第三方源 URL（旧版手动源删除后不再自动恢复）
    let uninstallingId = '';     // 正在卸载的插件 ID
    let busy = false;
    let refreshPromise = null;
    let updatingId = '';
    let lastCheckedAt = 0;
    let autoCheck = false;
    let autoIntervalMin = UPDATER_AUTO_DEFAULT_MIN; // 自动拉取间隔（分钟，用户可自定义 1 分钟 ~ 7 天）
    let autoSilent = false;      // 自动静默更新：自动检查发现新版后直接后台更新
    let silentInFlight = false;
    let lastSilentAt = 0;
    let lastSilentUpdated = 0;
    let lastNotifiedSig = '';
    let lastAutoAt = 0;
    let changelogView = null;   // { id, loading, ok, entries, error, via } 当前打开的更新日志详情页
    let changelogCache = {};    // { [registryUrl::pluginId]: { at, ok, entries, error, via, url } }
    let historyLog = [];       // 最近更新 / 检查 / 回滚 / 忽略记录
    let backups = {};          // 插件 ID → 更新前旧版备份
    let ignoredVersions = {};  // 插件 ID → 已忽略的版本 / 哈希
    let lastUpdateFailure = null; // 最近一次更新失败信息（用于失败保护和重试）
    let lastUpdatedMap = {};      // 插件 ID → { at, name } 最近一次更新 / 安装 / 恢复时间
    let historySeq = 0;
    let activeTab = 'installed';   // 主面板分类页签：已装 / 更新 / 源端 / 备份 / 历史 / 设置
    let installedCategoryFilter = 'all'; // 已装插件筛选：全部 / 账号 / 音频 / 歌词 / 工具

    // ---------- 通用小工具 ----------
    function globalScope() {
      try {
        if (typeof globalThis !== 'undefined' && globalThis) return globalThis;
      } catch (err) { /* ignore */ }
      try {
        if (typeof window !== 'undefined' && window) return window;
      } catch (err) { /* ignore */ }
      return {};
    }

    function fmtTime(ts) {
      const n = Number(ts) || 0;
      if (n <= 0) return '尚未巡检';
      try {
        const d = new Date(n);
        const pad = (x) => String(x).padStart(2, '0');
        return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
      } catch (err) {
        return '—';
      }
    }

    // 面板简写：kv-grid 单行截断，通道名只留短文案，完整说明放到页面提示里
    function shortChannelLabel(id) {
      if (id === 'bridge') return '宿主桥接';
      if (id === 'store') return '插件中心';
      if (id === 'kv') return '本机只读';
      return '仅源巡检';
    }

    // ---------- 版本比较 ----------
    function parseVersion(v) {
      const s = String(v || '').trim().replace(/^v/i, '');
      const m = s.match(/^(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:-([0-9A-Za-z.-]+))?/);
      if (!m) return null;
      return {
        major: Number(m[1]) || 0,
        minor: Number(m[2]) || 0,
        patch: Number(m[3]) || 0,
        pre: m[4] ? m[4].split('.') : [],
      };
    }

    function compareSemver(a, b) {
      const pa = parseVersion(a);
      const pb = parseVersion(b);
      if (!pa || !pb) return String(a || '').localeCompare(String(b || ''));
      if (pa.major !== pb.major) return pa.major > pb.major ? 1 : -1;
      if (pa.minor !== pb.minor) return pa.minor > pb.minor ? 1 : -1;
      if (pa.patch !== pb.patch) return pa.patch > pb.patch ? 1 : -1;
      const apre = pa.pre.length === 0;
      const bpre = pb.pre.length === 0;
      if (apre && bpre) return 0;
      if (apre) return 1;
      if (bpre) return -1;
      const len = Math.max(pa.pre.length, pb.pre.length);
      for (let i = 0; i < len; i += 1) {
        const x = pa.pre[i];
        const y = pb.pre[i];
        if (x === undefined) return -1;
        if (y === undefined) return 1;
        const nx = /^\d+$/.test(x) ? Number(x) : null;
        const ny = /^\d+$/.test(y) ? Number(y) : null;
        if (nx !== null && ny !== null) {
          if (nx !== ny) return nx > ny ? 1 : -1;
          continue;
        }
        if (nx !== null) return -1;
        if (ny !== null) return 1;
        if (x !== y) return x > y ? 1 : -1;
      }
      return 0;
    }

    // ---------- 宿主桥接（ctx.plugins，需宿主 host-patch） ----------
    function detectBridge() {
      const p = ctx && ctx.plugins;
      if (!p || typeof p !== 'object') return null;
      const listKey = ['listInstalled', 'getInstalledPlugins', 'listInstalledPlugins'].find((k) => typeof p[k] === 'function');
      const installKey = ['installOrUpdate', 'install', 'installPlugin', 'installPluginManifest'].find((k) => typeof p[k] === 'function');
      const allKey = ['updateAllAvailable', 'updateAll', 'updateAllAvailablePlugins'].find((k) => typeof p[k] === 'function');
      const uninstallKey = ['uninstallPlugin', 'uninstall', 'removeInstalledPlugin', 'removePlugin'].find((k) => typeof p[k] === 'function');
      if (!listKey && !installKey && !allKey && !uninstallKey) return null;
      return {
        listInstalled: listKey ? () => p[listKey]() : null,
        install: installKey ? (manifest, registryUrl) => p[installKey](manifest, registryUrl) : null,
        updateAll: allKey ? () => p[allKey]() : null,
        uninstall: uninstallKey ? (id) => p[uninstallKey](id) : null,
      };
    }

    function bridgeNow() {
      try {
        return detectBridge();
      } catch (err) {
        return null;
      }
    }

    // ---------- 宿主深链唤起（ctx 上的可选桥接） ----------
    function detectDeepLinkOpener() {
      const cands = [];
      try {
        if (ctx && ctx.ui) {
          cands.push(ctx.ui.openExternalUrl, ctx.ui.openExternal, ctx.ui.openUrl, ctx.ui.openDeepLink);
        }
        if (ctx && ctx.plugins) {
          cands.push(ctx.plugins.openDeepLink, ctx.plugins.openUrl);
        }
      } catch (err) { /* ignore */ }
      // 手机端（Capacitor WebView）：依次尝试 App.openUrl / Browser.open / 宿主系统插件
      try {
        const g = globalScope();
        const cap = g && g.Capacitor;
        const plugins = cap && cap.Plugins;
        if (plugins) {
          const app = plugins.App;
          if (app && typeof app.openUrl === 'function') cands.push((url) => app.openUrl({ url }));
          const browser = plugins.Browser;
          if (browser && typeof browser.open === 'function') cands.push((url) => browser.open({ url }));
          const sys = plugins.EchoSystem || plugins.System || plugins.NativeSystem || plugins.NativeBridge;
          if (sys) {
            for (const key of ['openExternal', 'openExternalUrl', 'openUrl']) {
              if (typeof sys[key] === 'function') {
                const sysFn = sys[key];
                cands.push((url) => sysFn.call(sys, { url }));
              }
            }
          }
        }
      } catch (err) { /* ignore */ }
      for (const fn of cands) {
        if (typeof fn === 'function') return (url) => fn(url);
      }
      return null;
    }

    // ---------- 宿主插件中心直连（Pinia plugins store） ----------
    function isPluginsStoreLike(s) {
      if (!s || typeof s !== 'object') return false;
      try {
        return Array.isArray(s.installed) && typeof s.confirmPendingInstall === 'function';
      } catch (err) {
        return false;
      }
    }

    function findHostPluginsStore() {
      try {
        const g = globalScope();
        const directPinia = g && g.__PINIA__ && g.__PINIA__._s && typeof g.__PINIA__._s.get === 'function' ? g.__PINIA__ : null;
        if (directPinia) {
          const s = directPinia._s.get('plugins');
          if (isPluginsStoreLike(s)) return s;
        }
        let doc = null;
        try {
          if (typeof document !== 'undefined' && document) doc = document;
        } catch (err) { /* ignore */ }
        if (!doc) doc = g.document || null;
        if (!doc) return null;

        const candidates = [];
        const push = (el) => {
          if (el && candidates.indexOf(el) < 0) candidates.push(el);
        };
        try {
          if (typeof doc.getElementById === 'function') push(doc.getElementById('app'));
        } catch (err) { /* ignore */ }
        try {
          if (typeof doc.querySelectorAll === 'function') {
            const nodes = doc.querySelectorAll('#app, #app > div, #app > main, body > div');
            for (let i = 0; i < nodes.length; i += 1) push(nodes[i]);
          }
        } catch (err) { /* ignore */ }

        for (const el of candidates) {
          const app = el && el.__vue_app__;
          if (!app) continue;
          const pinia = app.config && app.config.globalProperties ? app.config.globalProperties.$pinia : null;
          if (!pinia) continue;
          if (pinia._s && typeof pinia._s.get === 'function') {
            const s = pinia._s.get('plugins');
            if (isPluginsStoreLike(s)) return s;
          }
          if (pinia._s && typeof pinia._s.values === 'function') {
            for (const cand of pinia._s.values()) {
              if (isPluginsStoreLike(cand)) return cand;
            }
          }
        }
      } catch (err) { /* ignore */ }
      return null;
    }

    // ---------- 本机安装记录只读通道：桌面端 Tauri KV / 手机端 Capacitor Preferences ----------
    function findTauriInvoke() {
      try {
        const g = globalScope();
        const internals = g.__TAURI_INTERNALS__ || null;
        if (internals && typeof internals.invoke === 'function') {
          return (cmd, args) => internals.invoke(cmd, args || {});
        }
        const t = g.__TAURI__;
        if (t) {
          if (t.core && typeof t.core.invoke === 'function') return (cmd, args) => t.core.invoke(cmd, args || {});
          if (typeof t.invoke === 'function') return (cmd, args) => t.invoke(cmd, args || {});
        }
        if (typeof g.invoke === 'function') return (cmd, args) => g.invoke(cmd, args || {});
      } catch (err) { /* ignore */ }
      return null;
    }

    function findCapacitorPreferences() {
      try {
        const g = globalScope();
        const cap = g && g.Capacitor;
        const prefs = cap && cap.Plugins && cap.Plugins.Preferences;
        if (prefs && typeof prefs.get === 'function') return (key) => prefs.get({ key });
      } catch (err) { /* ignore */ }
      return null;
    }

    function hasKvChannel() {
      return Boolean(findTauriInvoke() || findCapacitorPreferences());
    }

    function channelInfo() {
      const bridge = bridgeNow();
      if (bridge && (bridge.listInstalled || bridge.install || bridge.updateAll)) {
        const storeFlags = findHostPluginsStore();
        return {
          id: 'bridge',
          label: '宿主受控桥接（ctx.plugins）',
          canList: Boolean(bridge.listInstalled),
          canUpdate: Boolean(bridge.install),
          canUpdateAll: Boolean(bridge.updateAll),
          canUninstall: Boolean(bridge.uninstall) || Boolean(storeFlags && typeof storeFlags.uninstallPlugin === 'function'),
          canRemoveSource: Boolean(storeFlags && typeof storeFlags.removeRegistry === 'function'),
        };
      }
      const store = findHostPluginsStore();
      if (store) {
        return {
          id: 'store',
          label: `${platformLabel()}插件中心直连`,
          canList: true,
          canUpdate: true,
          canUpdateAll: true,
          canUninstall: typeof store.uninstallPlugin === 'function',
          canRemoveSource: typeof store.removeRegistry === 'function',
        };
      }
      if (hasKvChannel()) {
        return { id: 'kv', label: '本机安装记录只读', canList: true, canUpdate: false, canUpdateAll: false, canUninstall: false, canRemoveSource: false };
      }
      return { id: 'none', label: '仅源巡检（未接入宿主）', canList: false, canUpdate: false, canUpdateAll: false, canUninstall: false, canRemoveSource: false };
    }

    function canOpenDeepLink() {
      try {
        return Boolean(detectDeepLinkOpener() || hasKvChannel());
      } catch (err) {
        return false;
      }
    }

    // ---------- 解析注册表 ----------
    function extractPlugins(json) {
      if (!json || typeof json !== 'object') return [];
      if (!Array.isArray(json.plugins)) throw new Error('索引缺少 plugins 数组');
      const out = [];
      for (const item of json.plugins) {
        if (!item || typeof item !== 'object') continue;
        const id = String(item.id || '').trim();
        const version = String(item.version || '').trim();
        const downloadUrl = String(item.downloadUrl || item.entryUrl || '').trim();
        const sha256 = String(item.sha256 || '').trim().toLowerCase();
        if (!id || !version) continue;
        if (!/^https:\/\//i.test(downloadUrl)) continue;
        if (!/^[a-f0-9]{64}$/.test(sha256)) continue;
        out.push(Object.assign({}, item, { id, version, downloadUrl, sha256 }));
      }
      return out;
    }

    function withCacheBust(template, bust) {
      if (!bust) return template;
      const sep = template.indexOf('?') >= 0 ? '&' : '?';
      return `${template}${sep}t=${Date.now()}`;
    }

    function labelOfEndpoint(template, sourceUrl) {
      if (template === sourceUrl) return 'GitHub Raw 直连';
      if (template.indexOf('https://ghfast.top/') === 0) return 'ghfast 加速';
      if (template.indexOf('https://gh-proxy.com/') === 0) return 'gh-proxy 加速';
      if (template.indexOf('gcore.jsdelivr.net') >= 0) return 'jsDelivr(gcore)';
      if (template.indexOf('fastly.jsdelivr.net') >= 0) return 'jsDelivr(fastly)';
      if (template.indexOf('cdn.jsdelivr.net') >= 0) return 'jsDelivr 主站';
      if (template.indexOf('https://raw.githubusercontent.com/') === 0) return 'GitHub Raw 直连';
      return '直连线路';
    }

    function buildEndpointCandidates(src) {
      const base = src.registryUrl;
      const m = /^https:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/([^/]+)\/(.+)$/i.exec(base);
      const fresh = [];
      const cache = [];
      const seen = new Set();
      const add = (arr, tpl) => {
        const t = String(tpl || '').trim();
        if (!t || !/^https:\/\//i.test(t) || seen.has(t)) return;
        seen.add(t);
        arr.push(t);
      };
      const lastGood = lastGoodEndpoints[src.id];
      if (typeof lastGood === 'string') add(fresh, lastGood);
      if (m) {
        for (const prefix of MIRROR_PREFIXES) add(fresh, `${prefix}${base}`);
        add(fresh, base);
        const owner = m[1];
        const repo = m[2];
        const branch = m[3].split('@')[0].split('?')[0];
        const filePath = m[4];
        add(cache, `https://gcore.jsdelivr.net/gh/${owner}/${repo}@${branch}/${filePath}`);
        add(cache, `https://fastly.jsdelivr.net/gh/${owner}/${repo}@${branch}/${filePath}`);
        add(cache, `https://cdn.jsdelivr.net/gh/${owner}/${repo}@${branch}/${filePath}`);
      } else {
        add(fresh, base);
      }
      return { fresh, cache };
    }

    async function fetchJsonOnce(url) {
      if (typeof ctx.http.getJson === 'function') {
        try {
          const json = await ctx.http.getJson(url, JSON_HEADERS, UPDATER_PER_TRY_TIMEOUT_MS);
          if (json && typeof json === 'object') return json;
        } catch (err) { /* fall through */ }
      }
      if (typeof ctx.http.getText === 'function') {
        try {
          const res = await ctx.http.getText(url, JSON_HEADERS, UPDATER_PER_TRY_TIMEOUT_MS);
          const body = typeof res === 'string' ? res : (res && typeof res === 'object' ? res.body : '');
          if (body && typeof body === 'string') {
            const parsed = JSON.parse(body);
            if (parsed && typeof parsed === 'object') return parsed;
          }
        } catch (err) { /* fall through */ }
      }
      throw new Error('无响应或返回内容不是有效 JSON');
    }

    // 同一层内的线路并发竞速，首个返回「合法注册表（含 plugins 数组）」的线路获胜
    function raceJsonCandidates(templates, sourceUrl) {
      return new Promise((resolve, reject) => {
        const list = templates.slice();
        if (list.length === 0) {
          reject(new Error('无可用线路'));
          return;
        }
        let pending = list.length;
        let settled = false;
        const failedLabels = [];
        list.forEach((tpl) => {
          const label = labelOfEndpoint(tpl, sourceUrl);
          fetchJsonOnce(withCacheBust(tpl, true)).then((json) => {
            if (settled) return;
            if (!json || typeof json !== 'object' || !Array.isArray(json.plugins)) {
              throw new Error('返回内容缺少 plugins 数组');
            }
            settled = true;
            resolve({ json, template: tpl, label });
          }).catch(() => {
            failedLabels.push(label);
            pending -= 1;
            if (!settled && pending === 0) {
              settled = true;
              reject(new Error(`已尝试 ${failedLabels.length} 条线路均失败（${failedLabels.join('、')}）`));
            }
          });
        });
      });
    }

    async function fetchRegistry(src) {
      const { fresh, cache } = buildEndpointCandidates(src);
      let firstErr = null;
      if (fresh.length > 0) {
        try {
          return await raceJsonCandidates(fresh, src.registryUrl);
        } catch (err) {
          firstErr = err;
        }
      }
      if (cache.length > 0) {
        try {
          const hit = await raceJsonCandidates(cache, src.registryUrl);
          hit.cached = true;
          return hit;
        } catch (err) {
          if (!firstErr) firstErr = err;
        }
      }
      throw firstErr || new Error('源不可达：无可用线路');
    }

    // ---------- 读取本机已装清单 ----------
    function normalizeSnapshot(raw) {
      const list = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.plugins) ? raw.plugins : []);
      const out = [];
      for (const p of list) {
        if (!p || typeof p !== 'object') continue;
        const m = p.manifest && typeof p.manifest === 'object' ? p.manifest : p;
        const id = String(p.id || m.id || '').trim();
        if (!id) continue;
        out.push({
          id,
          name: String(p.name || m.name || id),
          version: String(p.version || m.version || '0.0.0'),
          sha256: String(p.sha256 || m.sha256 || '').toLowerCase(),
          enabled: p.enabled !== false,
          registryUrl: String(p.registryUrl || p.sourceUrl || ''),
          updatedAt: Number(p.updatedAt || 0),
          tagline: String(p.tagline || m.tagline || ''),
          description: String(p.description || m.description || ''),
          author: String(p.author || m.author || ''),
          icon: String(p.icon || m.icon || ''),
          iconUrl: String(p.iconUrl || m.iconUrl || p.coverUrl || m.coverUrl || ''),
          category: String(p.category || m.category || ''),
          manifest: m && typeof m === 'object' ? Object.assign({}, m) : null,
        });
      }
      return out;
    }

    // ---------- 插件分类 / 来源（官方 / 第三方）与主面板页签 ----------
    const MAIN_TABS = [
      { id: 'installed', label: '已装' },
      { id: 'updates', label: '更新' },
      { id: 'sources', label: '源端' },
      { id: 'backups', label: '备份' },
      { id: 'history', label: '历史' },
      { id: 'settings', label: '设置' },
    ];
    const INSTALLED_CATEGORY_OPTIONS = [
      { id: 'all', label: '全部' },
      { id: 'account', label: '账号' },
      { id: 'audio', label: '音频' },
      { id: 'lyrics', label: '歌词' },
      { id: 'utility', label: '工具' },
    ];

    function normalizeMainTab(v) {
      const id = String(v || '').trim();
      return MAIN_TABS.some((t) => t.id === id) ? id : 'installed';
    }

    function normalizeCategoryFilter(v) {
      const id = String(v || '').trim();
      return INSTALLED_CATEGORY_OPTIONS.some((c) => c.id === id) ? id : 'all';
    }

    function normalizePluginCategory(raw, p) {
      const c = String(raw || '').trim().toLowerCase();
      if (c === 'account' || c === '账号') return 'account';
      if (c === 'audio' || c === 'music' || c === '音频') return 'audio';
      if (c === 'lyrics' || c === 'lyric' || c === '歌词') return 'lyrics';
      if (c === 'utility' || c === 'tool' || c === 'tools' || c === '工具' || c === '系统') return 'utility';
      // 清单未写分类时按 ID / 名称做保守兜底
      const text = `${(p && p.id) || ''} ${(p && p.name) || ''}`.toLowerCase();
      if (/lyric|歌词/.test(text)) return 'lyrics';
      if (/checkin|sign|account|login|签到|账号/.test(text)) return 'account';
      if (/radio|song|music|audio|listen|recogni|识曲|电台|音乐|音频|听歌|一起听|封面/.test(text)) return 'audio';
      return 'utility';
    }

    function pluginCategoryOf(p) {
      const entry = p && p.id && remoteMap ? remoteMap[p.id] : null;
      const rm = entry && entry.manifest ? entry.manifest : null;
      const lm = p && p.manifest && typeof p.manifest === 'object' ? p.manifest : null;
      const raw = (p && p.category) || (lm && lm.category) || (rm && rm.category) || '';
      return normalizePluginCategory(raw, p || rm || {});
    }

    function pluginOriginOf(p) {
      const entry = p && p.id && remoteMap ? remoteMap[p.id] : null;
      if (entry) {
        if (entry.origin === 'official' || entry.sourceKind === 'official') return 'official';
        return 'third';
      }
      const url = String((p && p.registryUrl) || '');
      if (url && isOfficialRegistryUrl(url)) return 'official';
      return 'third';
    }

    function originTagOf(p) {
      return pluginOriginOf(p) === 'official' ? '官方' : '第三方';
    }

    function originToneOf(p) {
      return pluginOriginOf(p) === 'official' ? 'accent' : 'muted';
    }

    async function readInstalledList() {
      let best = [];
      const take = (cand) => {
        if (Array.isArray(cand) && cand.length > best.length) best = cand;
      };

      const bridge = bridgeNow();
      if (bridge && bridge.listInstalled) {
        try {
          take(normalizeSnapshot(await bridge.listInstalled()));
        } catch (err) {
          ctx.log('warn', `桥接读取已装清单失败：${String(err && err.message ? err.message : err)}`);
        }
      }

      const store = findHostPluginsStore();
      if (store) {
        try {
          take(normalizeSnapshot(store.installed));
        } catch (err) { /* ignore */ }
      }

      if (best.length === 0) {
        const invoke = findTauriInvoke();
        if (invoke) {
          try {
            const res = await invoke('echo_sys_kv_get', { key: HOST_INSTALLED_KEY });
            const rawText = res && typeof res === 'object' ? res.value : res;
            if (typeof rawText === 'string' && rawText) {
              take(normalizeSnapshot(JSON.parse(rawText)));
            }
          } catch (err) {
            ctx.log('warn', `读取本机安装记录失败：${String(err && err.message ? err.message : err)}`);
          }
        }
      }

      // 手机端只读兜底：Capacitor Preferences（若宿主把安装记录存在原生偏好里）
      if (best.length === 0) {
        const prefGet = findCapacitorPreferences();
        if (prefGet) {
          try {
            const res = await prefGet(HOST_INSTALLED_KEY);
            const rawText = res && typeof res === 'object' ? res.value : res;
            if (typeof rawText === 'string' && rawText) {
              take(normalizeSnapshot(JSON.parse(rawText)));
            }
          } catch (err) {
            ctx.log('warn', `手机端读取本机安装记录失败：${String(err && err.message ? err.message : err)}`);
          }
        }
      }

      return best;
    }

    // ---------- 更新历史 / 旧版备份 / 忽略版本（v1.2.2） ----------
    function historyActionLabel(action) {
      if (action === 'update') return '手动更新';
      if (action === 'install') return '安装插件';
      if (action === 'silent') return '静默更新';
      if (action === 'rollback') return '旧版恢复';
      if (action === 'ignore') return '忽略版本';
      if (action === 'unignore') return '取消忽略';
      if (action === 'check') return '检查更新';
      return '操作';
    }

    async function persistHistory() {
      try {
        await ctx.storage.set(HISTORY_KEY, historyLog.slice(0, HISTORY_MAX));
      } catch (err) { /* ignore */ }
    }
    async function persistBackups() {
      try {
        await ctx.storage.set(BACKUPS_KEY, backups);
      } catch (err) { /* ignore */ }
    }
    async function persistIgnored() {
      try {
        await ctx.storage.set(IGNORED_KEY, ignoredVersions);
      } catch (err) { /* ignore */ }
    }
    async function persistLastUpdated() {
      try {
        await ctx.storage.set(UPDATED_KEY, lastUpdatedMap);
      } catch (err) { /* ignore */ }
    }
    function ownUpdateStamp(id) {
      const rec = lastUpdatedMap[String(id || '').trim()];
      if (!rec) return 0;
      if (typeof rec === 'number') return Number(rec) || 0;
      return Number(rec && rec.at) || 0;
    }
    function pluginUpdateStamp(p) {
      return Math.max(ownUpdateStamp(p && p.id), Number(p && p.updatedAt) || 0);
    }
    function markPluginUpdated(id, name) {
      const key = String(id || '').trim();
      if (!key) return;
      lastUpdatedMap[key] = { at: Date.now(), name: String(name || '') };
      const ids = Object.keys(lastUpdatedMap).sort((a, b) => ownUpdateStamp(b) - ownUpdateStamp(a));
      ids.slice(80).forEach((k) => { delete lastUpdatedMap[k]; });
      void persistLastUpdated();
    }
    function fmtUpdatedLabel(ts) {
      const n = Number(ts) || 0;
      if (n <= 0) return '';
      const diff = Date.now() - n;
      if (diff >= 0 && diff < 120000) return '刚刚更新';
      if (diff >= 0 && diff < 3600000) return `${Math.max(1, Math.floor(diff / 60000))} 分钟前更新`;
      try {
        const d = new Date(n);
        const pad = (x) => String(x).padStart(2, '0');
        return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())} 更新`;
      } catch (err) {
        return '';
      }
    }
    function sortInstalledByRecent(list) {
      return list.slice().sort((a, b) => {
        const d = pluginUpdateStamp(b) - pluginUpdateStamp(a);
        if (d) return d;
        return String(a.name || a.id).localeCompare(String(b.name || b.id));
      });
    }
    async function persistFailure() {
      try {
        if (lastUpdateFailure) await ctx.storage.set(FAILURE_KEY, lastUpdateFailure);
        else if (ctx.storage && typeof ctx.storage.remove === 'function') await ctx.storage.remove(FAILURE_KEY);
        else await ctx.storage.set(FAILURE_KEY, null);
      } catch (err) { /* ignore */ }
    }
    function recordHistory(entry) {
      const now = Date.now();
      historySeq += 1;
      const item = Object.assign({
        key: `${now.toString(36)}-${historySeq}`,
        at: now,
        action: 'update',
        pluginId: '',
        name: '',
        fromVersion: '',
        toVersion: '',
        ok: false,
        message: '',
        via: '',
      }, entry || {});
      historyLog = [item, ...historyLog].slice(0, HISTORY_MAX);
      void persistHistory();
      return item;
    }

    function backupManifestOf(item) {
      const local = item && item.local ? item.local : {};
      const raw = local.manifest && typeof local.manifest === 'object' ? local.manifest : null;
      if (!raw) return null;
      const downloadUrl = String(raw.downloadUrl || raw.entryUrl || '').trim();
      const sha256 = String(raw.sha256 || local.sha256 || '').trim().toLowerCase();
      const version = String(raw.version || local.version || '').trim();
      const id = String(raw.id || local.id || '').trim();
      if (!id || !version || !/^https:\/\//i.test(downloadUrl) || !/^[a-f0-9]{64}$/.test(sha256)) return null;
      return Object.assign({}, raw, { id, version, downloadUrl, sha256 });
    }

    function saveBackupFor(item) {
      if (!item || !item.local || !item.local.id) return null;
      const local = item.local;
      const manifest = backupManifestOf(item);
      const backup = {
        id: local.id,
        name: local.name || (item.manifest && item.manifest.name) || local.id,
        version: local.version,
        sha256: String(local.sha256 || '').toLowerCase(),
        registryUrl: item.registryUrl || local.registryUrl || '',
        registryName: item.registryName || '',
        savedAt: Date.now(),
        manifest,
        rollbackable: Boolean(manifest),
      };
      backups[local.id] = backup;
      // 只保留最近 30 份备份，避免存储膨胀
      const ids = Object.keys(backups).sort((a, b) => (Number(backups[b].savedAt) || 0) - (Number(backups[a].savedAt) || 0));
      ids.slice(30).forEach((id) => { delete backups[id]; });
      void persistBackups();
      return backup;
    }

    function isVersionIgnored(id, manifest) {
      const rec = ignoredVersions[String(id || '')];
      if (!rec || !manifest) return false;
      const ver = String(manifest.version || '');
      if (String(rec.version || '') !== ver) return false;
      const sha = String(manifest.sha256 || '').toLowerCase();
      if (rec.sha256 && sha && String(rec.sha256).toLowerCase() !== sha) return false;
      return true;
    }

    // ---------- 比对分类 ----------
    function classify() {
      const updatable = [];
      const latest = [];
      const missing = [];
      const unknown = [];
      const ignored = [];

      const installedById = {};
      for (const p of installed) installedById[p.id] = p;

      for (const id of Object.keys(remoteMap)) {
        const entry = remoteMap[id];
        const local = installedById[id];
        if (!local) {
          missing.push({
            local: null,
            manifest: entry.manifest,
            registry: entry.registry,
            registryUrl: entry.registryUrl,
            registryName: entry.registryName,
          });
          continue;
        }
        const cmp = compareSemver(entry.manifest.version, local.version);
        const hotfix = cmp === 0 && Boolean(entry.manifest.sha256) && Boolean(local.sha256) && entry.manifest.sha256 !== local.sha256;
        const item = {
          local,
          manifest: entry.manifest,
          registry: entry.registry,
          registryUrl: entry.registryUrl,
          registryName: entry.registryName,
          newer: cmp > 0,
          hotfix,
        };
        if (cmp > 0 || hotfix) {
          if (isVersionIgnored(id, entry.manifest)) {
            ignored.push(Object.assign({ ignoredAt: Number(ignoredVersions[id] && ignoredVersions[id].at) || 0 }, item));
          } else {
            updatable.push(item);
          }
        } else {
          latest.push(item);
        }
      }

      for (const p of installed) {
        if (!remoteMap[p.id]) unknown.push({ local: p });
      }

      const byName = (a, b) => String(a.local.name || '').localeCompare(String(b.local.name || ''));
      updatable.sort(byName);
      latest.sort(byName);
      missing.sort((a, b) => String(a.manifest.name || '').localeCompare(String(b.manifest.name || '')));
      unknown.sort(byName);
      ignored.sort((a, b) => String(a.local.name || '').localeCompare(String(b.local.name || '')));

      return { updatable, latest, missing, unknown, ignored };
    }

    // ---------- 持久化 / 自动检查 ----------
    async function persistAuto() {
      try {
        await ctx.storage.set(AUTO_KEY, {
          enabled: autoCheck,
          silent: autoSilent,
          intervalMin: autoIntervalMin,
          lastSilentAt,
          lastSilentUpdated,
          lastNotifiedSig,
          lastAutoAt,
        });
      } catch (err) { /* ignore */ }
    }

    function clampIntervalMin(v) {
      const n = Math.round(Number(v));
      if (!Number.isFinite(n) || n <= 0) return UPDATER_AUTO_DEFAULT_MIN;
      return Math.min(UPDATER_AUTO_MAX_MIN, Math.max(UPDATER_AUTO_MIN_MIN, n));
    }

    function describeInterval(min) {
      const m = clampIntervalMin(min);
      if (m >= 1440 && m % 1440 === 0) return `${m / 1440} 天`;
      if (m >= 60 && m % 60 === 0) return `${m / 60} 小时`;
      return `${m} 分钟`;
    }

    // 支持「30」「30分钟」「2小时」「1天」等写法，统一换算为分钟；无法识别返回 null
    function parseIntervalInput(raw) {
      let s = String(raw == null ? '' : raw).trim().replace(/\s+/g, '').toLowerCase();
      if (!s) return null;
      s = s.replace(/（[^）]*）|\([^)]*\)/g, '');
      let m = s.match(/^(\d+(?:\.\d+)?)(分钟|分|min|mins|m)$/);
      if (m) return Math.round(Number(m[1]));
      m = s.match(/^(\d+(?:\.\d+)?)(小时|时|h|hr|hrs)$/);
      if (m) return Math.round(Number(m[1]) * 60);
      m = s.match(/^(\d+(?:\.\d+)?)(天|日|d)$/);
      if (m) return Math.round(Number(m[1]) * 1440);
      m = s.match(/^(\d+(?:\.\d+)?)$/);
      if (m) return Math.round(Number(m[1]));
      return null;
    }

    function stopAutoTimer() {
      if (__updaterAutoTimer) {
        try {
          clearInterval(__updaterAutoTimer);
        } catch (err) { /* ignore */ }
        __updaterAutoTimer = null;
      }
    }

    function startAutoTimer() {
      stopAutoTimer();
      if (!autoCheck) return;
      if (typeof setInterval !== 'function') return;
      const intervalMs = clampIntervalMin(autoIntervalMin) * 60 * 1000;
      __updaterAutoTimer = setInterval(() => {
        if (!autoCheck || busy) return;
        void refresh();
      }, intervalMs);
    }

    function updateSignature(updatable) {
      return updatable
        .map((u) => `${u.local.id}@${u.manifest.version}@${String(u.manifest.sha256 || '').slice(0, 12)}`)
        .sort()
        .join(',');
    }

    async function maybeNotify() {
      if (!autoCheck) return;
      const { updatable } = classify();
      const sig = updateSignature(updatable);
      lastAutoAt = Date.now();
      // 只要本次巡检发现存在可更新插件，就给出提示（不再因为「同一批更新已提醒过」而静默跳过）
      if (sig) {
        lastNotifiedSig = sig;
        const silentNow = autoSilent && channelInfo().canUpdate;
        if (!silentNow) {
          const names = updatable
            .slice(0, 3)
            .map((u) => u.local.name || u.manifest.name || u.local.id)
            .join('、');
          const more = updatable.length > 3 ? ` 等 ${updatable.length} 款` : '';
          ctx.ui.toast(`发现插件更新：${names}${more}，可在「插件更新」一键更新`, 3600);
        }
      } else if (lastNotifiedSig) {
        lastNotifiedSig = '';
      }
      await persistAuto();
    }

    // ---------- 自动静默更新 ----------
    // 自动检查开启 + 自动静默更新开启 + 存在可更新插件时，直接后台走宿主校验安装管线逐条更新：
    // 不弹审阅窗、不弹成功 Toast（静默），失败只写日志；结束后刷新面板并记录上次静默更新时间与数量。
    async function runSilentAutoUpdate() {
      if (!autoCheck || !autoSilent || silentInFlight || busy) return;
      const chan = channelInfo();
      if (!chan.canUpdate) return;
      const { updatable } = classify();
      if (updatable.length === 0) return;
      silentInFlight = true;
      busy = true;
      updatingId = '';
      ctx.ui.refreshPanel();
      let updated = 0;
      let failed = 0;
      try {
        // 失败保护：静默更新前同样先为每款插件保存旧版备份
        updatable.forEach((item) => { saveBackupFor(item); });
        const bridge = bridgeNow();
        if (bridge && bridge.updateAll) {
          const res = await bridge.updateAll();
          updated = Number(res && res.updated) || 0;
          failed = Number(res && res.failed) || 0;
          if (updated > 0) updatable.slice(0, updated).forEach((it) => markPluginUpdated(it.local.id, it.local.name || it.manifest.name));
          recordHistory({
            action: 'silent',
            name: '批量静默更新',
            ok: failed === 0,
            message: `成功 ${updated} 款${failed ? `，失败 ${failed} 款` : ''}`,
            via: '宿主桥接',
          });
          if (failed > 0) {
            lastUpdateFailure = {
              id: '',
              name: '批量静默更新',
              fromVersion: '',
              toVersion: '',
              reason: `有 ${failed} 款插件更新失败，旧版保持可用`,
              at: Date.now(),
            };
          }
        } else {
          for (const item of updatable.slice()) {
            const localId = item.local.id;
            const name = item.local.name || item.manifest.name || localId;
            updatingId = localId;
            const r = await installThroughHostStore(item);
            if (r.ok) {
              updated += 1;
              markPluginUpdated(localId, name);
              recordHistory({
                action: 'silent',
                pluginId: localId,
                name,
                fromVersion: item.local.version,
                toVersion: item.manifest.version,
                ok: true,
                message: '后台静默更新完成',
                via: '宿主校验管线',
              });
              if (lastUpdateFailure && lastUpdateFailure.id === localId) {
                lastUpdateFailure = null;
              }
            } else {
              failed += 1;
              const reason = (r && r.reason) || '宿主校验未通过';
              ctx.log('warn', `自动静默更新失败：${localId}（${reason}）`);
              recordHistory({
                action: 'silent',
                pluginId: localId,
                name,
                fromVersion: item.local.version,
                toVersion: item.manifest.version,
                ok: false,
                message: reason,
                via: '宿主校验管线',
              });
              lastUpdateFailure = {
                id: localId,
                name,
                fromVersion: item.local.version,
                toVersion: item.manifest.version,
                reason,
                at: Date.now(),
              };
            }
          }
          updatingId = '';
        }
      } catch (err) {
        failed += 1;
        const reason = String(err && err.message ? err.message : err) || '静默更新异常';
        ctx.log('warn', `自动静默更新异常：${reason}`);
        recordHistory({ action: 'silent', name: '批量静默更新', ok: false, message: reason });
        lastUpdateFailure = {
          id: '',
          name: '批量静默更新',
          fromVersion: '',
          toVersion: '',
          reason,
          at: Date.now(),
        };
      } finally {
        busy = false;
        updatingId = '';
        silentInFlight = false;
      }
      if (updated > 0) {
        lastSilentAt = Date.now();
        lastSilentUpdated = updated;
      }
      await persistAuto();
      await persistFailure();
      if (failed > 0) ctx.log('warn', `自动静默更新完成：成功 ${updated} 款，失败 ${failed} 款`);
      // 刷新面板与角标（不再触发静默更新，避免失败时循环重试）
      await refresh({ triggerSilent: false });
    }

    async function toggleAutoSilent(payload) {
      const next = payload && typeof payload.value === 'boolean' ? payload.value : !autoSilent;
      autoSilent = next;
      await persistAuto();
      if (autoSilent) {
        const chan = channelInfo();
        if (!chan.canUpdate) {
          ctx.ui.toast('当前通道不支持直接安装更新，自动静默更新仅在可直更通道生效');
        } else if (!autoCheck) {
          ctx.ui.toast('已开启自动静默更新：请同时开启「自动检查插件更新」，发现新版时会自动后台更新');
        } else {
          ctx.ui.toast('已开启自动静默更新：自动检查发现新版插件会直接后台静默更新');
        }
      } else {
        ctx.ui.toast('已关闭自动静默更新');
      }
      ctx.ui.refreshPanel();
      if (autoSilent && autoCheck && !busy) {
        void runSilentAutoUpdate();
      }
    }

    // ---------- 巡检 ----------
    async function syncHostRegistries() {
      const store = findHostPluginsStore();
      if (!store || typeof store.refreshAllRegistries !== 'function') return;
      try {
        const regs = store.registries;
        if (Array.isArray(regs) && regs.length === 0) return;
        await store.refreshAllRegistries();
      } catch (err) {
        ctx.log('warn', `宿主插件源刷新失败：${String(err && err.message ? err.message : err)}`);
      }
    }

    function refresh(opts) {
      const allowSilent = !(opts && opts.triggerSilent === false);
      if (refreshPromise) return refreshPromise;
      refreshPromise = (async () => {
        busy = true;
        ctx.ui.refreshPanel();
        try {
          const sourcesNow = allSources();
          const results = await Promise.all(sourcesNow.map(async (src) => {
            try {
              const hit = await fetchRegistry(src);
              return { src, reg: hit.json, via: hit.label || '', cached: Boolean(hit.cached), template: hit.template || '', error: '' };
            } catch (err) {
              const errMsg = String(err && err.message ? err.message : err) || '源不可达';
              // 应用内第三方源：网络暂时不可达时回退宿主插件中心缓存里的插件清单
              let cachedList = [];
              try {
                if (Array.isArray(src.cachedPlugins) && src.cachedPlugins.length) {
                  cachedList = extractPlugins({ plugins: src.cachedPlugins });
                }
              } catch (e) { cachedList = []; }
              if (cachedList.length) {
                return { src, reg: { name: src.name, plugins: cachedList }, via: '宿主缓存', cached: false, template: '', error: '' };
              }
              return { src, reg: null, via: '', cached: false, template: '', error: errMsg };
            }
          }));

          const nextMap = {};
          const nextErrors = [];
          const nextStatus = [];
          let endpointChanged = false;
          for (const r of results) {
            if (!r.reg) {
              nextErrors.push({ id: r.src.id, url: r.src.registryUrl, source: r.src.name, message: r.error || '源不可达' });
              nextStatus.push({ id: r.src.id, url: r.src.registryUrl, kind: r.src.kind || '', source: r.src.name, ok: false, via: '', count: 0 });
              continue;
            }
            let list = [];
            try {
              list = extractPlugins(r.reg);
            } catch (err) {
              nextErrors.push({ id: r.src.id, url: r.src.registryUrl, source: r.src.name, message: String(err && err.message ? err.message : err) });
              nextStatus.push({ id: r.src.id, url: r.src.registryUrl, kind: r.src.kind || '', source: r.src.name, ok: false, via: '', count: 0 });
              continue;
            }
            nextStatus.push({
              id: r.src.id,
              url: r.src.registryUrl,
              kind: r.src.kind || '',
              source: r.src.name,
              ok: true,
              via: r.cached ? `${r.via}（CDN 缓存）` : r.via,
              count: list.length,
            });
            // 记住可用线路（优先记住直连/加速线路，不记 CDN 兜底），下次优先走它
            if (!r.cached && r.template && lastGoodEndpoints[r.src.id] !== r.template) {
              lastGoodEndpoints[r.src.id] = r.template;
              endpointChanged = true;
            }
            const isOfficialSrc = Boolean((r.src && r.src.kind === 'official') || isOfficialRegistryUrl(r.src.registryUrl));
            const isOwnSrc = Boolean(r.src && (r.src.own || isOwnRegistryUrl(r.src.registryUrl)));
            const regName = isOfficialSrc
              ? '弥音-官方插件'
              : isOwnSrc
                ? '弥音-扩展插件'
                : String(r.reg.name || r.src.name);
            for (const m of list) {
              nextMap[m.id] = {
                manifest: m,
                registry: r.reg,
                registryUrl: r.src.registryUrl,
                registryName: regName,
                sourceKind: isOfficialSrc ? 'official' : (r.src.kind || 'third'),
                origin: isOfficialSrc ? 'official' : 'third',
              };
            }
          }
          remoteMap = nextMap;
          sourceErrors = nextErrors;
          sourceStatus = nextStatus;
          if (endpointChanged) {
            try {
              await ctx.storage.set(ENDPOINTS_KEY, lastGoodEndpoints);
            } catch (err) { /* ignore */ }
          }

          installed = await readInstalledList();
          lastCheckedAt = Date.now();

          try {
            await ctx.storage.set(SNAPSHOT_KEY, {
              at: lastCheckedAt,
              installed: installed.length,
              sources: sourcesNow.map((s) => ({ id: s.id, url: s.registryUrl })),
            });
          } catch (err) { /* ignore */ }

          // 顺带刷新宿主插件中心自己的注册表（后台执行，不阻塞面板），让扩展中心同步看到更新
          if (findHostPluginsStore()) {
            void syncHostRegistries();
          }

          await maybeNotify();
          if (opts && opts.manual) {
            const upCount = classify().updatable.length;
            recordHistory({
              action: 'check',
              name: '手动检查更新',
              ok: nextErrors.length < sourcesNow.length,
              message: `源 ${sourcesNow.length} 个 · 条目 ${Object.keys(nextMap).length} · 可更新 ${upCount}${nextErrors.length ? ` · ${nextErrors.length} 个源不可达` : ''}`,
            });
          }
        } catch (err) {
          ctx.log('warn', `插件更新巡检异常：${String(err && err.message ? err.message : err)}`);
        } finally {
          busy = false;
          refreshPromise = null;
          ctx.ui.refreshPanel();
          // 自动检查 + 自动静默更新均开启时：本次巡检发现可更新插件即后台静默更新
          if (allowSilent && autoCheck && autoSilent && !silentInFlight) {
            void runSilentAutoUpdate();
          }
        }
      })();
      return refreshPromise;
    }

    // ---------- 安装 / 更新 ----------
    const SHA_RE = /^[a-f0-9]{64}$/;

    async function installThroughHostStore(item) {
      const store = findHostPluginsStore();
      if (!store) return { ok: false, reason: '宿主插件中心不可用' };
      if (!item || !item.manifest || !SHA_RE.test(String(item.manifest.sha256 || ''))) {
        return { ok: false, reason: '远端清单校验信息不完整' };
      }
      try {
        // 走宿主自带的「审阅 → 确认」安装链路：确认函数内部调用 installVerifiedManifest
        // （下载代码 → 强制 SHA-256 校验 → 写入安装记录 → 热重载），全程由宿主校验，不手写安装记录。
        const manifestCopy = Object.assign({}, item.manifest);
        const registryUrl = item.registryUrl || '';
        const registryName = item.registryName || '';
        if (typeof store.requestInstallReview === 'function') {
          store.requestInstallReview(manifestCopy, registryUrl, registryName);
        } else {
          store.pendingReview = {
            manifest: manifestCopy,
            registryUrl,
            registryName,
            isUpdate: installed.some((p) => p && p.id === manifestCopy.id),
          };
        }
        const task = store.confirmPendingInstall();
        // confirmPendingInstall 在同步阶段已捕获 pendingReview，这里立刻收起审阅弹窗 → 点更新 / 安装即完成
        if (typeof store.cancelInstallReview === 'function') {
          try {
            store.cancelInstallReview();
          } catch (err) { /* ignore */ }
        }
        const ok = await task;
        return ok ? { ok: true } : { ok: false, reason: '宿主校验未通过或安装被拒绝' };
      } catch (err) {
        if (typeof store.cancelInstallReview === 'function') {
          try {
            store.cancelInstallReview();
          } catch (e) { /* ignore */ }
        }
        return { ok: false, reason: String(err && err.message ? err.message : err) || '更新失败' };
      }
    }

    async function updateOne(id) {
      if (busy) {
        ctx.ui.toast('正在处理中，请稍候再试');
        return;
      }
      const { updatable } = classify();
      const item = updatable.find((u) => u.local.id === id);
      if (!item) {
        ctx.ui.toast('当前没有该插件的可更新版本，请先点「立即检查更新」');
        return;
      }
      const localId = item.local.id;
      const name = item.local.name || item.manifest.name || localId;
      const fromVersion = item.local.version;
      const toVersion = item.manifest.version;
      // 失败保护：更新前先保存旧版版本 / 哈希 / 可用时的旧版清单，更新失败不丢旧版记录
      saveBackupFor(item);
      lastUpdateFailure = null;
      await persistFailure();
      const fail = async (reason, via) => {
        const why = reason || '更新失败';
        lastUpdateFailure = { id: localId, name, fromVersion, toVersion, reason: why, at: Date.now() };
        recordHistory({ action: 'update', pluginId: localId, name, fromVersion, toVersion, ok: false, message: why, via: via || '' });
        await persistFailure();
        ctx.ui.toast(`更新失败：${name}（${why}），旧版仍保留`);
      };
      const succeed = async (via) => {
        markPluginUpdated(localId, name);
        recordHistory({ action: 'update', pluginId: localId, name, fromVersion, toVersion, ok: true, message: '已更新并热重载', via: via || '' });
        ctx.ui.toast(`已更新：${name} v${toVersion}`);
      };
      const bridge = bridgeNow();

      if (bridge && bridge.install) {
        busy = true;
        updatingId = localId;
        ctx.ui.refreshPanel();
        try {
          const res = await bridge.install(item.manifest, item.registryUrl);
          const ok = res !== false && (!res || res.ok !== false);
          if (ok) await succeed('宿主桥接');
          else await fail((res && (res.reason || res.error)) || '宿主安装返回失败', '宿主桥接');
        } catch (err) {
          await fail(String(err && err.message ? err.message : err) || '宿主安装异常', '宿主桥接');
        } finally {
          busy = false;
          updatingId = '';
          await refresh();
        }
        return;
      }

      if (findHostPluginsStore()) {
        busy = true;
        updatingId = localId;
        ctx.ui.refreshPanel();
        try {
          const r = await installThroughHostStore(item);
          if (r.ok) await succeed('宿主校验管线');
          else await fail(r.reason, '宿主校验管线');
        } finally {
          busy = false;
          updatingId = '';
          await refresh();
        }
        return;
      }

      // 无直更通道：唤起 / 复制安装深链，由宿主自己的审阅安装流程完成
      await openInstallLink(item.registryUrl, localId, name);
      recordHistory({ action: 'update', pluginId: localId, name, fromVersion, toVersion, ok: true, message: '已唤起安装深链，等待宿主完成', via: 'melune://' });
    }

    // 源端可安装插件：直连宿主可用时，点击「安装」直接走宿主校验安装管线，不再只跳深链
    async function installMissing(id) {
      if (busy) {
        ctx.ui.toast('正在处理中，请稍候再试');
        return;
      }
      const targetId = String(id || '').trim();
      const { missing } = classify();
      const item = missing.find((m) => m && m.manifest && String(m.manifest.id || '') === targetId);
      if (!item) {
        ctx.ui.toast('当前没有该插件的可安装版本，请先点「立即检查更新」');
        return;
      }
      const name = item.manifest.name || targetId;
      const toVersion = String(item.manifest.version || '');
      if (!channelInfo().canUpdate) {
        await openInstallLink(item.registryUrl, targetId, name);
        return;
      }
      busy = true;
      updatingId = targetId;
      ctx.ui.refreshPanel();
      let ok = false;
      let reason = '';
      let via = '';
      try {
        const bridge = bridgeNow();
        if (bridge && bridge.install) {
          via = '宿主桥接';
          const res = await bridge.install(item.manifest, item.registryUrl);
          ok = res !== false && (!res || res.ok !== false);
          if (!ok) reason = (res && (res.reason || res.error)) || '宿主安装返回失败';
        } else if (findHostPluginsStore()) {
          via = '宿主校验管线';
          const r = await installThroughHostStore(item);
          ok = Boolean(r && r.ok);
          if (!ok) reason = (r && r.reason) || '宿主校验未通过或安装被拒绝';
        } else {
          reason = '当前宿主未开放直接安装通道';
        }
      } catch (err) {
        reason = String(err && err.message ? err.message : err) || '安装异常';
      } finally {
        busy = false;
        updatingId = '';
      }
      recordHistory({
        action: 'install',
        pluginId: targetId,
        name,
        fromVersion: '',
        toVersion,
        ok,
        message: ok ? '已安装并热重载' : reason,
        via,
      });
      if (ok) {
        markPluginUpdated(targetId, name);
        ctx.ui.toast(`已安装：${name} v${toVersion}`);
      } else {
        ctx.ui.toast(`安装失败：${name}（${reason || '未知原因'}）`);
      }
      await refresh();
    }

    async function updateAll() {
      if (busy) {
        ctx.ui.toast('正在处理中，请稍候再试');
        return;
      }
      const { updatable } = classify();
      if (updatable.length === 0) {
        ctx.ui.toast('当前没有可更新的插件');
        return;
      }
      const chan = channelInfo();
      if (!chan.canUpdate) {
        const first = updatable[0];
        await openInstallLink(first.registryUrl, first.local.id, first.local.name);
        return;
      }

      busy = true;
      // 每款待更新插件都先备份旧版记录，批量更新中途失败也能追溯和尝试恢复
      updatable.forEach((item) => { saveBackupFor(item); });
      lastUpdateFailure = null;
      await persistFailure();
      ctx.ui.refreshPanel();
      let updated = 0;
      let failed = 0;
      const errors = [];
      try {
        const bridge = bridgeNow();
        if (bridge && bridge.updateAll) {
          const res = await bridge.updateAll();
          updated = Number(res && res.updated) || 0;
          failed = Number(res && res.failed) || 0;
          if (updated > 0) updatable.slice(0, updated).forEach((it) => markPluginUpdated(it.local.id, it.local.name || it.manifest.name));
          recordHistory({
            action: 'update',
            name: '批量更新',
            ok: failed === 0,
            message: `成功 ${updated} 款${failed ? `，失败 ${failed} 款` : ''}`,
            via: '宿主桥接',
          });
          if (failed > 0) {
            lastUpdateFailure = { id: '', name: '批量更新', fromVersion: '', toVersion: '', reason: `有 ${failed} 款插件更新失败，旧版仍保留`, at: Date.now() };
          }
        } else {
          for (const item of updatable.slice()) {
            const name = item.local.name || item.manifest.name || item.local.id;
            updatingId = item.local.id;
            ctx.ui.refreshPanel();
            const r = await installThroughHostStore(item);
            if (r.ok) {
              updated += 1;
              markPluginUpdated(item.local.id, name);
              recordHistory({
                action: 'update',
                pluginId: item.local.id,
                name,
                fromVersion: item.local.version,
                toVersion: item.manifest.version,
                ok: true,
                message: '已更新并热重载',
                via: '宿主校验管线',
              });
            } else {
              failed += 1;
              const why = r.reason || '失败';
              errors.push(`${name}：${why}`);
              recordHistory({
                action: 'update',
                pluginId: item.local.id,
                name,
                fromVersion: item.local.version,
                toVersion: item.manifest.version,
                ok: false,
                message: why,
                via: '宿主校验管线',
              });
              if (!lastUpdateFailure) {
                lastUpdateFailure = {
                  id: item.local.id,
                  name,
                  fromVersion: item.local.version,
                  toVersion: item.manifest.version,
                  reason: why,
                  at: Date.now(),
                };
              }
            }
          }
          updatingId = '';
        }
      } catch (err) {
        failed += 1;
        const why = String(err && err.message ? err.message : err) || '未知错误';
        errors.push(why);
        recordHistory({ action: 'update', name: '批量更新', ok: false, message: why });
        lastUpdateFailure = { id: '', name: '批量更新', fromVersion: '', toVersion: '', reason: why, at: Date.now() };
      } finally {
        busy = false;
        updatingId = '';
      }
      await persistFailure();

      if (failed === 0) {
        ctx.ui.toast(updated > 0 ? `已更新 ${updated} 款插件` : '没有插件需要更新');
      } else {
        ctx.ui.toast(`更新完成：成功 ${updated} 款，失败 ${failed} 款${errors.length ? `（${errors[0]}）` : ''}`);
      }
      await refresh();
    }

    // ---------- 忽略版本 / 旧版恢复 / 失败重试 ----------
    async function ignoreVersion(id) {
      const targetId = String(id || '').trim();
      const entry = remoteMap[targetId];
      const local = installed.find((p) => p.id === targetId) || null;
      if (!entry || !entry.manifest) {
        ctx.ui.toast('没有找到该插件的源端版本信息');
        return;
      }
      ignoredVersions[targetId] = {
        version: String(entry.manifest.version || ''),
        sha256: String(entry.manifest.sha256 || '').toLowerCase(),
        at: Date.now(),
        name: (local && local.name) || entry.manifest.name || targetId,
      };
      await persistIgnored();
      recordHistory({
        action: 'ignore',
        pluginId: targetId,
        name: ignoredVersions[targetId].name,
        fromVersion: local ? local.version : '',
        toVersion: String(entry.manifest.version || ''),
        ok: true,
        message: '已忽略该版本，后续升级到新版本时会重新提示',
      });
      ctx.ui.toast(`已忽略 ${ignoredVersions[targetId].name} v${ignoredVersions[targetId].version}，出新版仍会提示`);
      ctx.ui.refreshPanel();
    }

    async function unignoreVersion(id) {
      const targetId = String(id || '').trim();
      if (!ignoredVersions[targetId]) return;
      const rec = ignoredVersions[targetId];
      delete ignoredVersions[targetId];
      await persistIgnored();
      recordHistory({
        action: 'unignore',
        pluginId: targetId,
        name: rec.name || targetId,
        toVersion: rec.version || '',
        ok: true,
        message: '已取消忽略，重新提示该版本',
      });
      ctx.ui.toast(`已取消忽略：${rec.name || targetId}`);
      ctx.ui.refreshPanel();
    }

    async function rollbackVersion(id) {
      if (busy) {
        ctx.ui.toast('正在处理中，请稍候再试');
        return;
      }
      const targetId = String(id || '').trim();
      const backup = backups[targetId];
      if (!backup) {
        ctx.ui.toast('没有找到该插件的旧版备份');
        return;
      }
      const name = backup.name || targetId;
      if (!backup.manifest || !backup.rollbackable) {
        recordHistory({
          action: 'rollback',
          pluginId: targetId,
          name,
          fromVersion: '',
          toVersion: backup.version,
          ok: false,
          message: '旧版安装包未保留：宿主安装记录没有旧版下载地址，无法自动恢复',
        });
        ctx.ui.toast(`旧版记录已保留，但宿主未保存旧版安装包，无法自动恢复 ${name} v${backup.version}`);
        ctx.ui.refreshPanel();
        return;
      }
      const item = {
        local: installed.find((p) => p.id === targetId) || { id: targetId, name, version: '' },
        manifest: backup.manifest,
        registryUrl: backup.registryUrl || '',
        registryName: backup.registryName || '旧版恢复',
      };
      busy = true;
      updatingId = targetId;
      ctx.ui.refreshPanel();
      let ok = false;
      let reason = '';
      try {
        const bridge = bridgeNow();
        if (bridge && bridge.install) {
          const res = await bridge.install(item.manifest, item.registryUrl);
          ok = res !== false && (!res || res.ok !== false);
          if (!ok) reason = (res && (res.reason || res.error)) || '宿主安装返回失败';
        } else if (findHostPluginsStore()) {
          const r = await installThroughHostStore(item);
          ok = Boolean(r && r.ok);
          if (!ok) reason = (r && r.reason) || '宿主校验未通过';
        } else {
          reason = '当前宿主未开放直接安装通道';
        }
      } catch (err) {
        reason = String(err && err.message ? err.message : err) || '恢复异常';
      } finally {
        busy = false;
        updatingId = '';
      }
      recordHistory({
        action: 'rollback',
        pluginId: targetId,
        name,
        fromVersion: '',
        toVersion: backup.version,
        ok,
        message: ok ? `已恢复旧版 v${backup.version}` : reason,
        via: '宿主校验管线',
      });
      if (ok) {
        markPluginUpdated(targetId, name);
        lastUpdateFailure = null;
        await persistFailure();
        ctx.ui.toast(`已恢复旧版：${name} v${backup.version}`);
      } else {
        ctx.ui.toast(`恢复旧版失败：${name}（${reason || '未知原因'}）`);
      }
      await refresh();
    }

    async function retryFailedUpdate() {
      if (!lastUpdateFailure) return;
      const id = String(lastUpdateFailure.id || '');
      if (!id) {
        await updateAll();
        return;
      }
      await updateOne(id);
    }

    async function dismissFailure() {
      lastUpdateFailure = null;
      await persistFailure();
      ctx.ui.refreshPanel();
    }

    async function clearHistory() {
      historyLog = [];
      await persistHistory();
      ctx.ui.toast('已清空更新历史');
      ctx.ui.refreshPanel();
    }

    async function copyDiagnostics() {
      const chan = channelInfo();
      const lines = [
        `插件更新诊断 · ${new Date().toLocaleString()}`,
        `通道：${chan.label}`,
        `已装：${installed.length} 款 · 源条目：${Object.keys(remoteMap).length} · 可更新：${classify().updatable.length}`,
        `最近巡检：${fmtTime(lastCheckedAt)}`,
        `源错误：${sourceErrors.length ? sourceErrors.map((e) => `${e.source}(${e.message})`).join('；') : '无'}`,
        '--- 最近操作 ---',
      ];
      historyLog.slice(0, 15).forEach((h) => {
        lines.push(`${fmtTime(h.at)} · ${historyActionLabel(h.action)} · ${h.name || h.pluginId || '系统'} · ${h.ok ? '成功' : '失败'}${h.message ? ` · ${h.message}` : ''}`);
      });
      const text = lines.join('\n');
      try {
        if (ctx.ui && typeof ctx.ui.copy === 'function') await ctx.ui.copy(text);
        ctx.ui.toast('已复制诊断信息');
      } catch (err) {
        ctx.ui.toast('复制诊断信息失败');
      }
    }

    // ---------- 卸载已装插件（宿主管线） ----------
    async function uninstallInstalled(id) {
      const targetId = String(id || '').trim();
      if (!targetId) return;
      if (busy) {
        ctx.ui.toast('正在处理中，请稍候再试');
        return;
      }
      const target = installed.find((p) => p.id === targetId) || null;
      const name = (target && target.name) || targetId;
      const selfId = String((ctx && ctx.pluginId) || '');
      busy = true;
      uninstallingId = targetId;
      ctx.ui.refreshPanel();
      let ok = false;
      try {
        const bridge = bridgeNow();
        if (bridge && bridge.uninstall) {
          await bridge.uninstall(targetId);
          ok = true;
        } else {
          const store = findHostPluginsStore();
          if (store && typeof store.uninstallPlugin === 'function') {
            await store.uninstallPlugin(targetId);
            ok = true;
          }
        }
        if (!ok) {
          ctx.ui.toast('当前宿主未开放卸载接口，请到「扩展插件」中卸载');
        } else {
          if (targetId !== selfId) ctx.ui.toast(`已卸载插件：${name}`);
        }
      } catch (err) {
        ctx.ui.toast(`卸载失败：${name}（${String(err && err.message ? err.message : err) || '未知错误'}）`);
      } finally {
        busy = false;
        uninstallingId = '';
        if (targetId !== selfId) {
          await refresh();
        } else {
          try { ctx.ui.refreshPanel(); } catch (err) { /* ignore */ }
        }
      }
    }

    // ---------- 深链 ----------
    function buildInstallLink(registryUrl, pluginId) {
      const reg = String(registryUrl || '').trim();
      const id = String(pluginId || '').trim();
      if (!id || !/^https:\/\//i.test(reg)) return '';
      return `melune://ext/install?registry=${encodeURIComponent(reg)}&id=${encodeURIComponent(id)}`;
    }

    async function openInstallLink(registryUrl, pluginId, pluginName) {
      const link = buildInstallLink(registryUrl, pluginId);
      if (!link) {
        ctx.ui.toast('该条目缺少可用的源地址或插件 ID，无法生成安装链接');
        return;
      }
      const name = pluginName || pluginId;
      const opener = detectDeepLinkOpener();
      if (opener) {
        try {
          await opener(link);
          ctx.ui.toast(`已唤起安装：${name}`);
          return;
        } catch (err) {
          ctx.log('warn', `深链唤起失败：${String(err && err.message ? err.message : err)}`);
        }
      }
      const invoke = findTauriInvoke();
      if (invoke) {
        try {
          const res = await invoke('echo_sys_open_external', { url: link });
          const opened = res && typeof res === 'object' ? Boolean(res.opened) : Boolean(res);
          if (opened) {
            ctx.ui.toast(`已唤起安装：${name}（在安装窗确认即可）`);
            return;
          }
        } catch (err) {
          ctx.log('warn', `打开安装深链失败：${String(err && err.message ? err.message : err)}`);
        }
      }
      try {
        await ctx.ui.copy(link);
      } catch (err) { /* ignore */ }
      ctx.ui.toast('已复制安装深链，可在弥音扩展中心导入源或粘贴安装');
    }

    // ---------- 自定义源（添加 / 探测 / 移除） ----------
    // 并发探测一批候选注册表地址（每个地址自动展开镜像线路），首个返回合法注册表的结果获胜
    function probeCustomSource(bases) {
      return new Promise((resolve, reject) => {
        const pairs = [];
        for (const b of bases) {
          for (const tpl of mirrorTemplatesFor(b)) pairs.push({ base: b, tpl });
        }
        if (pairs.length === 0) {
          reject(new Error('无可探测的候选地址'));
          return;
        }
        let pending = pairs.length;
        let settled = false;
        pairs.forEach((pair) => {
          fetchJsonOnce(withCacheBust(pair.tpl, true)).then((json) => {
            if (settled) return;
            if (!json || typeof json !== 'object' || !Array.isArray(json.plugins)) {
              throw new Error('返回内容缺少 plugins 数组');
            }
            settled = true;
            resolve({ url: pair.base, reg: json });
          }).catch(() => {
            pending -= 1;
            if (!settled && pending === 0) {
              settled = true;
              reject(new Error('源不可达或返回内容不是有效的插件注册表 JSON（需含 plugins 数组）'));
            }
          });
        });
      });
    }

    async function addCustomSource(inputValue) {
      const raw = String(inputValue || '').trim();
      if (!raw) {
        ctx.ui.toast('请先粘贴第三方插件源的注册表链接或 GitHub 仓库地址');
        return;
      }
      const bases = normalizeSourceInput(raw);
      if (bases.length === 0) {
        ctx.ui.toast('地址无法识别：请粘贴 https:// 开头的 JSON 链接，或 github.com 仓库 / 文件页面地址');
        return;
      }
      const current = allSources();
      const dup = current.find((s) => s.registryUrl === raw || bases.indexOf(s.registryUrl) >= 0);
      if (dup) {
        ctx.ui.toast(`该源已在列表中：${dup.name}`);
        return;
      }
      if (customSources.length >= MAX_CUSTOM_SOURCES) {
        ctx.ui.toast(`自定义源最多 ${MAX_CUSTOM_SOURCES} 个，请先移除不用的源`);
        return;
      }
      busy = true;
      ctx.ui.refreshPanel();
      let added = false;
      try {
        const probe = await probeCustomSource(bases);
        const url = probe.url;
        const id = customSourceId(url);
        const again = allSources().find((s) => s.id === id || s.registryUrl === url);
        if (again) {
          ctx.ui.toast(`该源已在列表中：${again.name}`);
          return;
        }
        const list = extractPlugins(probe.reg);
        const regName = String(probe.reg.name || '').trim();
        customSources.push({
          id,
          url,
          name: regName || `自定义源 · ${shortUrl(url)}`,
          addedAt: Date.now(),
        });
        await persistCustomSources();
        added = true;
        ctx.ui.toast(`已添加自定义源：${regName || shortUrl(url)}（识别到 ${list.length} 条插件）`);
      } catch (err) {
        ctx.ui.toast(`添加自定义源失败：${String(err && err.message ? err.message : err) || '源不可达'}`);
      } finally {
        busy = false;
        if (added) await refresh();
        else ctx.ui.refreshPanel();
      }
    }

    // 删除第三方源：应用内添加的源调用宿主 removeRegistry 同步移出应用；内置 / 旧版手动源写入隐藏列表
    async function removeThirdPartySource(id) {
      if (busy) {
        ctx.ui.toast('正在处理中，请稍候再试');
        return;
      }
      const key = String(id || '');
      const list = thirdPartySources();
      const src = list.find((s) => s.id === key) || null;
      if (!src) {
        ctx.ui.toast('未找到该第三方插件源');
        return;
      }
      const uk = urlKey(src.registryUrl);
      const label = src.name || shortUrl(src.registryUrl);
      busy = true;
      ctx.ui.refreshPanel();
      let hostRemoved = false;
      try {
        const store = findHostPluginsStore();
        if (store && typeof store.removeRegistry === 'function') {
          const regs = Array.isArray(store.registries) ? store.registries : [];
          const inHost = regs.some((r) => r && urlKey(r.url) === uk);
          if (inHost) {
            await store.removeRegistry(src.registryUrl);
            hostRemoved = true;
          }
        }
        const idx = customSources.findIndex((c) => urlKey(c.url) === uk);
        if (idx >= 0) {
          customSources.splice(idx, 1);
          await persistCustomSources();
        }
        if (hiddenSourceUrls.indexOf(uk) < 0) {
          hiddenSourceUrls.push(uk);
          await persistHiddenSources();
        }
        if (lastGoodEndpoints[src.id]) {
          delete lastGoodEndpoints[src.id];
          try { await ctx.storage.set(ENDPOINTS_KEY, lastGoodEndpoints); } catch (err) { /* ignore */ }
        }
        if (hostRemoved) {
          ctx.ui.toast(`已删除第三方源：${label}（已同步移出应用插件源）`);
        } else if (src.host) {
          ctx.ui.toast(`已从插件隐藏：${label}（当前宿主未开放删除接口，可到扩展中心手动移除）`);
        } else {
          ctx.ui.toast(`已删除第三方源：${label}`);
        }
      } catch (err) {
        ctx.ui.toast(`删除第三方源失败：${String(err && err.message ? err.message : err) || '未知错误'}`);
      } finally {
        busy = false;
      }
      await refresh();
    }

    // ---------- 已装插件更新日志（发现 / 解析 / 缓存） ----------
    function cleanInlineMd(s) {
      return String(s || '')
        .replace(/\*\*(.+?)\*\*/g, '$1')
        .replace(/__(.+?)__/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
        .trim();
    }

    // 把一段 Markdown 正文拆成逐条可读段落（去列表符号 / 粗体 / 反引号 / 链接语法）
    function bodyToParagraphs(body) {
      const out = [];
      for (const raw of String(body || '').replace(/\r\n?/g, '\n').split('\n')) {
        if (!raw.trim()) continue;
        if (/^\s*-{3,}\s*$/.test(raw)) continue;
        if (/^\s*#/.test(raw)) continue;
        const indent = (raw.match(/^\s*/) || [''])[0].length;
        let line = raw.trim().replace(/^[-*+•]\s+/, '').replace(/^\d+[.)、]\s*/, '');
        line = cleanInlineMd(line);
        if (!line) continue;
        out.push((indent >= 2 ? '· ' : '') + line);
      }
      return out;
    }

    // 解析 Markdown 更新日志：
    //  - 主格式：「## 日期 · 第 N 轮更新」下挂多个「### 名称 `插件ID` — v版本号（摘要）」；
    //  - 兜底格式（单插件 CHANGELOG）：整份文件按「## v版本号」分节。
    function parseChangelogDoc(text) {
      const entries = [];
      const rounds = [];
      const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
      let roundTitle = '';
      let roundDate = '';
      let curRound = null;
      let cur = null;
      const flushEntry = () => {
        if (!cur) return;
        const item = {
          roundTitle: cur.roundTitle,
          date: cur.date,
          heading: cur.heading,
          ids: cur.ids,
          version: cur.version,
          summary: cur.summary,
          paragraphs: bodyToParagraphs(cur.lines.join('\n')),
        };
        if (item.version) entries.push(item);
        cur = null;
      };
      const flushRound = () => {
        if (!curRound) return;
        rounds.push({
          title: curRound.title,
          date: curRound.date,
          paragraphs: bodyToParagraphs(curRound.lines.join('\n')),
        });
        curRound = null;
      };
      for (const raw of lines) {
        const line = raw.replace(/\s+$/, '');
        if (/^##\s+/.test(line) && !/^###/.test(line)) {
          flushEntry();
          flushRound();
          roundTitle = line.replace(/^##\s+/, '').trim();
          const dm = roundTitle.match(/(\d{4}-\d{2}-\d{2})/);
          roundDate = dm ? dm[1] : '';
          curRound = { title: roundTitle, date: roundDate, lines: [] };
          continue;
        }
        if (/^###\s+/.test(line)) {
          flushEntry();
          const heading = line.replace(/^###\s+/, '').trim();
          const ids = [];
          const re = /`([^`]+)`/g;
          let m;
          while ((m = re.exec(heading))) ids.push(String(m[1] || '').trim());
          let vm = /(?:—|–|--|-)\s*v?(\d+\.\d+(?:\.\d+)?(?:[-+][0-9A-Za-z.]+)?)/.exec(heading);
          if (!vm) vm = /\bv(\d+\.\d+(?:\.\d+)?(?:[-+][0-9A-Za-z.]+)?)/i.exec(heading);
          const version = vm ? vm[1] : '';
          let summary = vm ? heading.slice(vm.index + vm[0].length).trim() : heading;
          summary = summary.replace(/^[（(]\s*/, '').replace(/\s*[）)]$/, '').trim();
          cur = { roundTitle, date: roundDate, heading, ids, version, summary, lines: [] };
          continue;
        }
        if (cur) cur.lines.push(raw);
        else if (curRound) curRound.lines.push(raw);
      }
      flushEntry();
      flushRound();
      if (entries.length === 0) {
        for (const r of rounds) {
          let vm = /(?:—|–|--|-)\s*v?(\d+\.\d+(?:\.\d+)?(?:[-+][0-9A-Za-z.]+)?)/.exec(r.title);
          if (!vm) vm = /\bv?(\d+\.\d+(?:\.\d+)?(?:[-+][0-9A-Za-z.]+)?)/.exec(r.title);
          if (!vm) continue;
          const version = vm[1];
          let summary = r.title.slice(vm.index + vm[0].length).replace(/[\s·\-—:|（(]+/g, ' ').trim();
          summary = summary.replace(/^[（(]\s*/, '').replace(/\s*[）)]$/, '').trim();
          entries.push({
            roundTitle: r.title,
            date: r.date,
            heading: r.title,
            ids: [],
            version,
            summary,
            paragraphs: r.paragraphs,
          });
        }
      }
      return entries;
    }

    function isChangelogText(text) {
      if (typeof text !== 'string') return false;
      const t = text.trim();
      if (t.length < 20) return false;
      if (/^\{/.test(t) || /^\[/.test(t)) return false; // JSON 不算更新日志
      return /(^|\n)#{2,3}\s+\S/.test(t);
    }

    // 依据注册表地址推导候选更新日志地址（同目录常见文件名 + 仓库根目录 + 单插件日志位置）
    function changelogUrlCandidates(entry, pluginId) {
      const out = [];
      const add = (u, scope) => {
        const s = String(u || '').trim();
        if (!/^https:\/\//i.test(s)) return;
        if (out.some((x) => x.url === s)) return;
        out.push({ url: s, scope });
      };
      const manifest = (entry && entry.manifest) || {};
      if (typeof manifest.changelogUrl === 'string' && /^https:\/\//i.test(manifest.changelogUrl.trim())) {
        add(manifest.changelogUrl.trim(), 'repo');
        return out;
      }
      const base = String((entry && entry.registryUrl) || '').trim();
      const m = /^https:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/([^/]+)\/(.+)$/i.exec(base);
      if (!m) {
        try {
          const u = new URL(base);
          const dir = u.pathname.slice(0, u.pathname.lastIndexOf('/') + 1);
          for (const n of CHANGELOG_FILE_NAMES) add(`${u.origin}${dir}${encodeURIComponent(n)}`, 'repo');
        } catch (err) { /* ignore */ }
        return out;
      }
      const owner = m[1];
      const repo = m[2];
      const branch = m[3].split('@')[0].split('?')[0];
      const filePath = m[4];
      const dir = filePath.indexOf('/') >= 0 ? filePath.slice(0, filePath.lastIndexOf('/') + 1) : '';
      const root = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}`;
      add(`${root}/${dir}plugins/${pluginId}/CHANGELOG.md`, 'plugin');
      add(`${root}/${dir}changelogs/${pluginId}.md`, 'plugin');
      for (const n of CHANGELOG_FILE_NAMES) add(`${root}/${dir}${encodeURIComponent(n)}`, 'repo');
      if (dir) {
        for (const n of CHANGELOG_FILE_NAMES) add(`${root}/${encodeURIComponent(n)}`, 'repo');
      }
      return out;
    }

    async function fetchTextOnce(url) {
      if (typeof ctx.http.getText === 'function') {
        const res = await ctx.http.getText(url, TEXT_HEADERS, UPDATER_PER_TRY_TIMEOUT_MS);
        const body = typeof res === 'string'
          ? res
          : (res && typeof res === 'object' ? (typeof res.body === 'string' ? res.body : (typeof res.text === 'string' ? res.text : '')) : '');
        if (body) return body;
      }
      throw new Error('无响应或返回空内容');
    }

    // 全部候选地址（含镜像线路）并发竞速，首个返回「可用更新日志」的地址获胜
    function fetchChangelogDoc(entry, pluginId) {
      return new Promise((resolve, reject) => {
        const cands = changelogUrlCandidates(entry, pluginId);
        const pairs = [];
        for (const c of cands) {
          for (const tpl of mirrorTemplatesFor(c.url)) pairs.push({ url: c.url, scope: c.scope, tpl });
        }
        if (pairs.length === 0) {
          reject(new Error('该插件源没有可探测的更新日志地址'));
          return;
        }
        let pending = pairs.length;
        let settled = false;
        pairs.forEach((p) => {
          fetchTextOnce(withCacheBust(p.tpl, true)).then((text) => {
            if (settled) return;
            if (!isChangelogText(text)) throw new Error('返回内容不是更新日志');
            settled = true;
            resolve({
              url: p.url,
              scope: p.scope,
              via: labelOfEndpoint(p.tpl, p.url),
              entries: parseChangelogDoc(text),
            });
          }).catch(() => {
            pending -= 1;
            if (!settled && pending === 0) {
              settled = true;
              reject(new Error('插件源未提供更新日志文件（已探测更新日志.md / CHANGELOG.md 等常见位置）'));
            }
          });
        });
      });
    }

    // 读取某个已装插件的更新日志（带 10 分钟内存缓存）
    async function loadChangelogFor(pluginId) {
      const id = String(pluginId || '');
      const entry = remoteMap[id];
      if (!entry) {
        return { ok: false, entries: [], error: '未在插件源中找到该插件', via: '', url: '' };
      }
      const manifest = entry.manifest || {};
      if (typeof manifest.changelog === 'string' && manifest.changelog.trim()) {
        const body = manifest.changelog.trim();
        return {
          ok: true,
          entries: [{
            roundTitle: '',
            date: '',
            heading: `${manifest.name || id} v${manifest.version || ''}`,
            ids: [id],
            version: String(manifest.version || ''),
            summary: String(manifest.tagline || ''),
            paragraphs: bodyToParagraphs(body),
          }],
          error: '',
          via: '清单内嵌',
          url: '',
        };
      }
      const key = `${entry.registryUrl}::${id}`;
      const cached = changelogCache[key];
      const ttl = cached && cached.ok ? CHANGELOG_TTL_MS : 60 * 1000;
      if (cached && Date.now() - cached.at < ttl) return cached;
      try {
        const doc = await fetchChangelogDoc(entry, id);
        const entries = doc.scope === 'plugin' ? doc.entries.slice() : doc.entries.filter((en) => en.ids.indexOf(id) >= 0);
        const res = {
          at: Date.now(),
          ok: entries.length > 0,
          entries,
          error: entries.length > 0 ? '' : '更新日志文件中没有该插件的记录',
          via: doc.via || '',
          url: doc.url || '',
        };
        changelogCache[key] = res;
        return res;
      } catch (err) {
        const res = {
          at: Date.now(),
          ok: false,
          entries: [],
          error: String(err && err.message ? err.message : err) || '获取更新日志失败',
          via: '',
          url: '',
        };
        changelogCache[key] = res;
        return res;
      }
    }

    // 打开 / 刷新某个已装插件的更新日志详情页
    async function openChangelog(pluginId, force) {
      const id = String(pluginId || '');
      if (!id) return;
      if (force) {
        const entry = remoteMap[id];
        if (entry) delete changelogCache[`${entry.registryUrl}::${id}`];
      }
      changelogView = { id, loading: true, ok: false, entries: [], error: '', via: '', url: '' };
      ctx.ui.refreshPanel();
      const res = await loadChangelogFor(id);
      if (!changelogView || changelogView.id !== id) {
        ctx.ui.refreshPanel();
        return;
      }
      changelogView = {
        id,
        loading: false,
        ok: Boolean(res.ok),
        entries: Array.isArray(res.entries) ? res.entries : [],
        error: res.error || '',
        via: res.via || '',
        url: res.url || '',
      };
      ctx.ui.refreshPanel();
    }

    // ---------- 自动检查开关 ----------
    async function toggleAutoCheck(payload) {
      const next = payload && typeof payload.value === 'boolean' ? payload.value : !autoCheck;
      autoCheck = next;
      await persistAuto();
      if (autoCheck) {
        startAutoTimer();
        ctx.ui.toast(`已开启自动检查：每 ${describeInterval(autoIntervalMin)} 自动拉取，发现新版插件会及时提醒`);
      } else {
        stopAutoTimer();
        ctx.ui.toast('已关闭自动检查');
      }
      ctx.ui.refreshPanel();
      if (autoCheck) await refresh();
    }

    // 自定义自动拉取间隔：支持分钟数 / 30分钟 / 2小时 / 1天，保存后立即按新间隔重建定时器
    async function setAutoInterval(payload) {
      const raw = payload && payload.value != null ? payload.value : '';
      const parsed = parseIntervalInput(raw);
      if (parsed === null) {
        ctx.ui.toast('间隔格式无法识别：请填分钟数（如 60），或写 30分钟 / 2小时 / 1天');
        return;
      }
      if (parsed < UPDATER_AUTO_MIN_MIN || parsed > UPDATER_AUTO_MAX_MIN) {
        ctx.ui.toast(`自动检查间隔需在 ${UPDATER_AUTO_MIN_MIN} 分钟 ~ ${UPDATER_AUTO_MAX_MIN / 1440} 天之间`);
        return;
      }
      autoIntervalMin = parsed;
      await persistAuto();
      if (autoCheck) startAutoTimer();
      ctx.ui.toast(`自动检查间隔已设为每 ${describeInterval(autoIntervalMin)}${autoCheck ? '，下次拉取按新间隔执行' : ''}`);
      ctx.ui.refreshPanel();
    }

    // ---------- 面板渲染 ----------
    function renderChangelogView(cls) {
      const v = changelogView;
      if (!v) return null;
      const id = v.id;
      const local = installed.find((p) => p.id === id) || null;
      const entry = remoteMap[id] || null;
      const remote = entry ? entry.manifest : null;
      const upItem = cls.updatable.find((u) => u.local.id === id) || null;
      const name = (local && local.name) || (remote && remote.name) || id;
      const subParts = [];
      if (local && remote) subParts.push(`v${local.version} → v${remote.version}`);
      else if (local) subParts.push(`已装 v${local.version}`);
      else if (remote) subParts.push(`源端 v${remote.version}`);
      const header = {
        type: 'compact-header',
        title: `${name} · 日志`,
        subtitle: subParts.join(' · ') || '更新日志',
        tone: 'accent',
        coverUrl: pluginCover(remote && (remote.icon || remote.iconUrl || remote.coverUrl) ? remote : (local || remote || {})),
        backAction: { label: '返回', action: 'closeChangelog' },
      };
      if (remote) header.badge = upItem ? '可更新' : '已是最新';
      const blocks = [header];
      if (v.loading) {
        blocks.push({
          type: 'notice',
          tone: 'info',
          title: '正在读取更新日志…',
          text: '正在从插件源获取该插件的更新日志，通常几秒内完成。',
        });
      } else if (!v.ok || !Array.isArray(v.entries) || v.entries.length === 0) {
        blocks.push({
          type: 'notice',
          tone: 'warning',
          title: '暂未找到该插件的更新日志',
          text: `${v.error ? `原因：${v.error}。` : ''}该插件所属插件源未提供更新日志文件（通常为源仓库里的「更新日志.md」或「CHANGELOG.md」），可稍后点「重新获取更新日志」再试，或查看下方当前版本说明。`,
        });
        const kv = [];
        if (local) kv.push({ label: '已装版本', value: `v${local.version}`, accent: true });
        if (remote) kv.push({ label: '源端版本', value: `v${remote.version}`, accent: true });
        const author = (remote && remote.author) || (local && local.author) || '';
        const sourceName = (entry && entry.registryName) || '';
        if (sourceName || author) {
          blocks.push({
            type: 'notice',
            tone: 'info',
            title: '插件信息',
            text: [sourceName ? `来源：${sourceName}` : '', author ? `作者：${author}` : ''].filter(Boolean).join(' · '),
          });
        }
        if (kv.length > 0) blocks.push({ type: 'kv-grid', columns: 2, items: kv });
        const tagline = (remote && remote.tagline) || (local && local.tagline) || '';
        const desc = (remote && remote.description) || (local && local.description) || '';
        const intro = [tagline, desc].filter(Boolean).join('\n');
        if (intro) blocks.push({ type: 'notice', title: '当前版本说明', text: intro });
      } else {
        const entries = v.entries;
        const kv = [];
        if (local) kv.push({ label: '已装版本', value: `v${local.version}`, accent: true });
        if (remote) kv.push({ label: '源端版本', value: `v${remote.version}`, accent: Boolean(upItem) });
        kv.push({ label: '日志条目', value: `${entries.length} 个` });
        blocks.push({ type: 'kv-grid', columns: 2, items: kv });
        const chAuthor = (remote && remote.author) || (local && local.author) || '';
        const chSource = (entry && entry.registryName) || '';
        if (chSource || chAuthor) {
          blocks.push({
            type: 'notice',
            tone: 'info',
            title: '插件信息',
            text: [chSource ? `来源：${chSource}` : '', chAuthor ? `作者：${chAuthor}` : ''].filter(Boolean).join(' · '),
          });
        }
        const remoteVersion = remote ? String(remote.version || '') : '';
        // 排序：版本号倒序（新到旧）；版本号高于源端当前最新版的异常旧档（如历史回退过的版本号）沉底，避免误导
        const sortedEntries = entries
          .map((en, i) => ({ en, i }))
          .sort((a, b) => {
            const ga = remoteVersion && compareSemver(a.en.version, remoteVersion) > 0 ? 1 : 0;
            const gb = remoteVersion && compareSemver(b.en.version, remoteVersion) > 0 ? 1 : 0;
            if (ga !== gb) return ga - gb;
            const c = compareSemver(b.en.version, a.en.version);
            if (c !== 0) return c;
            return a.i - b.i;
          })
          .map((x) => x.en);
        sortedEntries.forEach((en, idx) => {
          const cmpLocal = local ? compareSemver(en.version, local.version) : 0;
          const cmpRemote = remoteVersion ? compareSemver(en.version, remoteVersion) : 0;
          const isCurrent = Boolean(local) && cmpLocal === 0;
          const isLatest = Boolean(remoteVersion) && cmpRemote === 0;
          const isNewer = Boolean(local) && cmpLocal > 0 && (!remoteVersion || cmpRemote <= 0);
          const tag = isCurrent ? '当前已装' : (isNewer ? '可更新' : '');
          const summary = [tag || '旧版', en.date].filter(Boolean).join(' · ');
          const subBlocks = [];
          if (en.summary) subBlocks.push({ type: 'notice', tone: 'info', text: en.summary });
          const paras = en.paragraphs || [];
          const MAX_PARAS = 12;
          for (const p of paras.slice(0, MAX_PARAS)) subBlocks.push({ type: 'notice', text: p });
          if (paras.length > MAX_PARAS) {
            subBlocks.push({ type: 'notice', text: `… 其余 ${paras.length - MAX_PARAS} 条要点已省略，可在插件源仓库查看完整更新日志。` });
          }
          if (subBlocks.length === 0) subBlocks.push({ type: 'notice', text: '该版本未记录详细说明。' });
          blocks.push({
            type: 'collapsible',
            id: `cl-${id}-${idx}`,
            title: `v${en.version}`,
            summary,
            defaultOpen: isCurrent || isLatest || (!local && idx === 0),
            blocks: subBlocks,
          });
        });
      }
      const ignoredHere = Boolean(remote && isVersionIgnored(id, remote));
      const buttons = [
        {
          id: 'reloadChangelog',
          label: v.loading ? '读取中…' : '重新获取',
          action: 'refreshChangelog',
          payload: { id },
          variant: 'secondary',
          disabled: Boolean(v.loading),
          loading: Boolean(v.loading),
        },
      ];
      if (upItem && remote && channelInfo().canUpdate) {
        buttons.unshift({
          id: 'updateFromChangelog',
          label: busy ? '更新中…' : '更新到新版',
          action: 'updateOne',
          payload: { id },
          variant: 'primary',
          disabled: busy || Boolean(v.loading),
          loading: busy,
        });
      }
      if (remote && ignoredHere) {
        buttons.unshift({
          id: 'unignoreFromChangelog',
          label: '取消忽略',
          action: 'unignoreVersion',
          payload: { id },
          variant: 'ghost',
        });
      } else if (upItem && remote) {
        buttons.unshift({
          id: 'ignoreFromChangelog',
          label: '忽略此版本',
          action: 'ignoreVersion',
          payload: { id },
          variant: 'ghost',
        });
      }
      blocks.push({ type: 'button-row', buttons });
      return { displayMode: 'page', sections: [{ title: '', blocks }] };
    }

    function render() {
      const cls = classify();
      const ignored = cls.ignored || [];
      if (changelogView) {
        const clView = renderChangelogView(cls);
        if (clView) return clView;
      }
      const chan = channelInfo();
      const canList = chan.canList;
      const sourceCount = Object.keys(remoteMap).length;
      const updatable = cls.updatable;
      const latest = cls.latest;
      const missing = cls.missing;
      const unknown = cls.unknown;
      const sections = [];

      // 1) 顶部主卡片
      const stats = [{ label: '源条目', value: String(sourceCount) }];
      if (canList) {
        stats.unshift(
          { label: '已装', value: String(installed.length) },
          { label: '可更新', value: String(updatable.length) },
        );
      }
      const hero = {
        type: 'hero-banner',
        title: '插件更新',
        avatarUrl: pluginCover({ icon: 'tool', category: 'utility' }),
        subtitle: canList
          ? `已装 ${installed.length} 款 · 可更新 ${updatable.length} 款 · 自动检查${autoCheck ? '已开' : '未开'}`
          : `${allSources().length} 个源 · ${sourceCount} 条条目 · 仅源巡检`,
        tone: updatable.length > 0 ? 'accent' : 'emerald',
        stats,
        primaryAction: {
          label: busy ? '巡检中…' : '立即检查更新',
          action: 'refresh',
          loading: busy,
          allowWhileBusy: true,
        },
      };
      if (updatable.length > 0) hero.badge = `${updatable.length} 款可更新`;
      else if (canList && lastCheckedAt > 0) hero.badge = '已是最新';
      sections.push({ title: '', blocks: [hero] });

      // 2) 分类页签（与宿主设置页一致的分段胶囊样式）
      const tab = normalizeMainTab(activeTab);
      const tabOptions = MAIN_TABS.map((t) => ({ id: t.id, label: t.label }));
      sections.push({
        title: '',
        blocks: [
          {
            type: 'segmented',
            id: 'mainTab',
            value: tab,
            action: 'switchTab',
            options: tabOptions,
          },
        ],
      });

      // 3) 更新失败保护：保留旧版、给出原因与重试 / 恢复 / 忽略入口
      const pushFailureSection = () => {
        if (!lastUpdateFailure) return;
        const f = lastUpdateFailure;
        const fBackup = f.id ? backups[f.id] : null;
        const canRetry = !f.id || updatable.some((u) => u.local.id === f.id);
        const fButtons = [];
        if (canRetry) {
          fButtons.push({ id: 'retryFailed', label: busy ? '处理中…' : '重试更新', action: 'retryFailed', variant: 'primary', disabled: busy, loading: busy });
        }
        if (fBackup) {
          fButtons.push({
            id: 'rollbackFailed',
            label: fBackup.rollbackable ? '恢复旧版' : '旧版记录',
            action: 'rollbackVersion',
            payload: { id: f.id },
            variant: 'secondary',
            disabled: busy,
          });
        }
        fButtons.push({ id: 'dismissFailed', label: '知道了', action: 'dismissFailure', variant: 'ghost' });
        sections.push({
          title: '更新失败保护',
          blocks: [
            {
              type: 'notice',
              tone: 'error',
              title: `更新失败：${f.name || f.id || '批量更新'}`,
              text: `${f.reason || '更新未完成'}。旧版保持可用${fBackup ? `，已保存旧版 v${fBackup.version} 备份记录（${fBackup.rollbackable ? '可尝试恢复' : '宿主未保留旧版安装包，仅保留记录'}）` : ''}；可重试更新，或先忽略该版本等下一个新版。`,
            },
            { type: 'button-row', buttons: fButtons },
          ],
        });
      };

      // 4) 已忽略版本
      const pushIgnoredSection = () => {
        if (!(canList && ignored.length > 0)) return;
        sections.push({
          title: '已忽略版本',
          blocks: [
            {
              type: 'notice',
              tone: 'muted',
              text: '这些版本已手动忽略，不再出现在可更新列表；等源端发布更高版本或同版新哈希时会重新提示。',
            },
            {
              type: 'track-list',
              items: ignored.map((u) => {
                const name = u.local.name || u.manifest.name || u.local.id;
                const subtitle = `${originTagOf(u.manifest || u.local)} · v${u.local.version} → v${u.manifest.version} · 已忽略`;
                return {
                  id: `ign-${u.local.id}`,
                  title: name,
                  coverUrl: pluginCover(u.manifest || u.local),
                  subtitle,
                  artist: subtitle,
                  badge: '已忽略',
                  badgeTone: 'muted',
                  action: 'viewChangelog',
                  actionLabel: '查看日志',
                  payload: { id: u.local.id },
                  secondaryAction: { label: '取消忽略', action: 'unignoreVersion', payload: { id: u.local.id } },
                };
              }),
            },
          ],
        });
      };

      // 5) 已装插件（含分类筛选与最近更新倒序）
      const installedSorted = canList ? sortInstalledByRecent(installed) : [];
      const installedCatCounts = {};
      for (const p of installedSorted) {
        const c = pluginCategoryOf(p);
        installedCatCounts[c] = (installedCatCounts[c] || 0) + 1;
      }
      const installedFilter = normalizeCategoryFilter(installedCategoryFilter);
      installedCategoryFilter = installedFilter;
      const pushInstalledSection = () => {
        if (!(canList && installed.length > 0)) {
          sections.push({
            title: '已装插件 · 日志',
            blocks: [
              {
                type: 'notice',
                tone: 'muted',
                title: '暂未读取到已装插件',
                text: '当前宿主未开放本机安装清单，或本机还没有安装插件。可先点顶部「立即检查更新」巡检源端，再到「源端」页查看可安装插件。',
              },
            ],
          });
          return;
        }
        const topRecentId = pluginUpdateStamp(installedSorted[0]) > 0 ? installedSorted[0].id : '';
        const filteredInstalled = installedSorted.filter((p) => installedFilter === 'all' || pluginCategoryOf(p) === installedFilter);
        const installedBlocks = [];
        installedBlocks.push({
          type: 'notice',
          tone: 'info',
          text: '已装插件按最近更新倒序排列；先按分类筛选，再点条目查看更新日志，右侧「卸载」会立即移除本机插件（不清除插件隔离存储）。',
        });
        installedBlocks.push({
          type: 'filter-chips',
          items: INSTALLED_CATEGORY_OPTIONS.map((opt) => ({
            id: `cat-${opt.id}`,
            label: opt.label,
            count: opt.id === 'all' ? installedSorted.length : (installedCatCounts[opt.id] || 0),
            active: installedFilter === opt.id,
            action: 'setInstalledCategory',
            payload: { value: opt.id },
            allowWhileBusy: true,
          })),
        });
        installedBlocks.push({
          // 使用 track-list 才能在每一行渲染 coverUrl 图标；整行点击进入更新日志，右侧按钮按通道能力显示「查看日志 / 卸载」
          type: 'track-list',
          emptyText: '该分类下暂无已装插件',
          items: filteredInstalled.map((p) => {
            const entry = remoteMap[p.id];
            const up = updatable.find((u) => u.local.id === p.id);
            const updateTs = pluginUpdateStamp(p);
            const updatedLabel = updateTs > 0 ? fmtUpdatedLabel(updateTs) : '';
            const subtitleParts = [originTagOf(p)];
            if (entry) {
              subtitleParts.push(up ? `v${p.version} → v${entry.manifest.version}` : `v${p.version}${updatedLabel ? ` · ${updatedLabel}` : ''}`);
            } else {
              subtitleParts.push(`v${p.version} · 无源记录${updatedLabel ? ` · ${updatedLabel}` : ''}`);
            }
            const subtitle = subtitleParts.join(' · ');
            const payload = { id: p.id };
            const item = {
              id: `log-${p.id}`,
              title: p.name || p.id,
              coverUrl: pluginCover(entry ? (entry.manifest && (entry.manifest.icon || entry.manifest.iconUrl || entry.manifest.coverUrl) ? entry.manifest : p) : p),
              subtitle,
              artist: subtitle,
              action: 'viewChangelog',
              actionLabel: '查看日志',
              payload,
              secondaryAction: chan.canUninstall
                ? { label: uninstallingId === p.id ? '卸载中' : '卸载', action: 'uninstall', payload }
                : { label: '查看日志', action: 'viewChangelog', payload },
            };
            if (up) {
              item.badge = '可更新';
              item.badgeTone = 'warning';
            } else if (p.id === topRecentId) {
              item.badge = '最近更新';
              item.badgeTone = 'accent';
            } else if (entry) {
              item.badge = '已最新';
              item.badgeTone = 'success';
            } else {
              item.badge = '无源记录';
              item.badgeTone = 'muted';
            }
            return item;
          }),
        });
        sections.push({
          title: '已装插件 · 日志',
          blocks: installedBlocks,
        });
      };

      // 6) 可更新插件
      const pushUpdatesSection = () => {
        if (canList && updatable.length > 0) {
          const blocks = [
            {
              // track-list 是宿主少数支持 coverUrl 的列表块：每行都能显示对应插件的真实图标
              type: 'track-list',
              items: updatable.map((u) => {
                const name = u.local.name || u.manifest.name || u.local.id;
                const isUpdating = updatingId === u.local.id;
                const subtitle = `${originTagOf(u.manifest || u.local)} · ${u.newer
                  ? `v${u.local.version} → v${u.manifest.version}`
                  : `v${u.local.version} · 同版热修复`}`;
                const item = {
                  id: `up-${u.local.id}`,
                  title: name,
                  subtitle,
                  artist: subtitle,
                  coverUrl: pluginCover(u.manifest || u.local),
                };
                if (chan.canUpdate) {
                  const payload = { id: u.local.id };
                  const label = isUpdating ? '更新中' : '更新';
                  item.action = 'updateOne';
                  item.payload = payload;
                  item.actionLabel = isUpdating ? '更新中…' : '更新';
                  item.variant = 'primary';
                  item.disabled = busy || isUpdating;
                  item.secondaryAction = { label, action: 'updateOne', payload };
                } else {
                  const fullLabel = canOpenDeepLink() ? '打开安装窗' : '复制安装链接';
                  const shortLabel = canOpenDeepLink() ? '安装' : '复制';
                  const payload = { registryUrl: u.registryUrl, pluginId: u.local.id, pluginName: name };
                  item.action = 'openInstallLink';
                  item.payload = payload;
                  item.actionLabel = fullLabel;
                  item.secondaryAction = { label: shortLabel, action: 'openInstallLink', payload };
                }
                return item;
              }),
            },
          ];
          if (chan.canUpdate) {
            blocks.push({
              type: 'button-row',
              buttons: [
                {
                  id: 'updateAll',
                  label: busy ? '更新中…' : `全部更新（${updatable.length}）`,
                  action: 'updateAll',
                  variant: 'primary',
                  loading: busy,
                  disabled: busy,
                },
              ],
            });
          }
          sections.push({ title: '可更新插件', blocks });
        } else {
          sections.push({
            title: '可更新插件',
            blocks: [
              {
                type: 'notice',
                tone: 'muted',
                text: canList
                  ? '当前没有可更新插件，已装插件均为最新版本；点顶部「立即检查更新」可重新巡检源端。'
                  : '当前未接入本机安装记录，无法判断可更新插件；可前往「源端」页查看源仓库条目。',
              },
            ],
          });
        }
      };

      // 7) 源端可安装
      const pushSourcesSection = () => {
        if (missing.length > 0) {
          const linkLabel = canOpenDeepLink() ? '打开安装窗' : '复制安装链接';
          sections.push({
            title: canList ? '源端可安装' : '源仓库条目',
            blocks: [
              {
                type: 'track-list',
                items: missing.map((u) => {
                  const name = u.manifest.name || u.manifest.id;
                  const subtitle = `${originTagOf(u.manifest)} · v${u.manifest.version}`;
                  const payload = { registryUrl: u.registryUrl, pluginId: u.manifest.id, pluginName: name };
                  if (chan.canUpdate) {
                    const isInstalling = updatingId === u.manifest.id;
                    const directPayload = { id: u.manifest.id };
                    return {
                      id: `miss-${u.manifest.id}`,
                      title: name,
                      coverUrl: pluginCover(u.manifest),
                      subtitle,
                      artist: subtitle,
                      badge: '未装',
                      badgeTone: 'muted',
                      action: 'installMissing',
                      actionLabel: isInstalling ? '安装中…' : '安装',
                      payload: directPayload,
                      variant: 'primary',
                      disabled: busy || isInstalling,
                      secondaryAction: { label: isInstalling ? '安装中' : '安装', action: 'installMissing', payload: directPayload },
                    };
                  }
                  return {
                    id: `miss-${u.manifest.id}`,
                    title: name,
                    coverUrl: pluginCover(u.manifest),
                    subtitle,
                    artist: subtitle,
                    badge: '未装',
                    badgeTone: 'muted',
                    action: 'openInstallLink',
                    actionLabel: linkLabel,
                    payload,
                    secondaryAction: { label: linkLabel === '打开安装窗' ? '安装' : '复制', action: 'openInstallLink', payload },
                  };
                }),
              },
            ],
          });
        }
        if (canList && unknown.length > 0) {
          sections.push({
            title: '无源记录插件',
            blocks: [
              {
                type: 'track-list',
                items: unknown.map((u) => {
                  const subtitle = `${originTagOf(u.local)} · v${u.local.version} · 无源记录`;
                  const payload = { id: u.local.id };
                  return {
                    id: `unk-${u.local.id}`,
                    title: u.local.name || u.local.id,
                    coverUrl: pluginCover(u.local),
                    subtitle,
                    artist: subtitle,
                    badge: '无源',
                    badgeTone: 'muted',
                    action: 'viewChangelog',
                    actionLabel: '查看日志',
                    payload,
                    secondaryAction: { label: '查看日志', action: 'viewChangelog', payload },
                  };
                }),
              },
            ],
          });
        }
        if (missing.length === 0 && !(canList && unknown.length > 0)) {
          sections.push({
            title: canList ? '源端可安装' : '源仓库条目',
            blocks: [
              {
                type: 'notice',
                tone: 'muted',
                text: '源端暂无可安装的新插件，也没有无源记录插件。',
              },
            ],
          });
        }
      };

      // 8) 旧版备份
      const backupList = Object.keys(backups)
        .map((id) => backups[id])
        .filter((b) => b && b.id)
        .sort((a, b) => (Number(b.savedAt) || 0) - (Number(a.savedAt) || 0));
      const pushBackupsSection = () => {
        if (backupList.length > 0) {
          sections.push({
            title: '旧版备份',
            blocks: [
              {
                type: 'notice',
                tone: 'info',
                text: '每次更新前都会记录旧版版本与哈希；若宿主安装记录保留了旧版下载地址，可直接点「恢复旧版」回滚。',
              },
              {
                type: 'track-list',
                items: backupList.slice(0, 10).map((b) => {
                  const entry = remoteMap[b.id];
                  const meta = { id: b.id, registryUrl: '' };
                  const subtitle = `${originTagOf(meta)} · v${b.version} · ${b.rollbackable ? '可恢复' : '仅记录（旧版包未保留）'} · 备份于 ${fmtTime(b.savedAt)}`;
                  return {
                    id: `bk-${b.id}`,
                    title: b.name || b.id,
                    coverUrl: pluginCover((entry && entry.manifest) || { id: b.id, name: b.name }),
                    subtitle,
                    artist: subtitle,
                    badge: b.rollbackable ? '可恢复' : '仅记录',
                    badgeTone: b.rollbackable ? 'success' : 'muted',
                    secondaryAction: { label: '恢复旧版', action: 'rollbackVersion', payload: { id: b.id } },
                  };
                }),
              },
            ],
          });
        } else {
          sections.push({
            title: '旧版备份',
            blocks: [
              {
                type: 'notice',
                tone: 'muted',
                text: '暂无旧版备份：每次更新前会自动记录旧版版本与哈希，宿主保留旧版安装包时可一键恢复。',
              },
            ],
          });
        }
      };

      // 9) 更新历史
      const pushHistorySection = () => {
        const historyBlocks = [];
        if (historyLog.length === 0) {
          historyBlocks.push({
            type: 'notice',
            tone: 'muted',
            text: '暂无更新历史：手动检查、更新、静默更新、忽略版本与旧版恢复都会记录在这里。',
          });
        } else {
          historyBlocks.push({
            type: 'action-list',
            items: historyLog.slice(0, 12).map((h) => {
              const ver = h.fromVersion && h.toVersion
                ? `v${h.fromVersion} → v${h.toVersion}`
                : h.toVersion
                  ? `v${h.toVersion}`
                  : '';
              const subtitle = [fmtTime(h.at), ver, h.message].filter(Boolean).join(' · ');
              return {
                id: `hist-${h.key}`,
                title: `${h.name || h.pluginId || '系统'} · ${historyActionLabel(h.action)}`,
                subtitle,
                badge: h.ok ? '成功' : '失败',
                badgeTone: h.ok ? 'success' : 'warning',
              };
            }),
          });
          historyBlocks.push({
            type: 'button-row',
            buttons: [
              { id: 'copyDiag', label: '复制诊断', action: 'copyDiagnostics', variant: 'secondary' },
              { id: 'clearHistory', label: '清空历史', action: 'clearHistory', variant: 'ghost' },
            ],
          });
          if (historyLog.length > 12) {
            historyBlocks.push({ type: 'notice', tone: 'muted', text: `仅展示最近 12 条，共保留 ${historyLog.length} 条记录。` });
          }
        }
        sections.push({ title: '更新历史', blocks: historyBlocks });
      };

      // 10) 设置：自动检查 / 源状态 / 第三方源 / 异常提示
      const pushSettingsSections = () => {
        const kvItems = [
          { label: '接入通道', value: shortChannelLabel(chan.id), accent: chan.id === 'bridge' || chan.id === 'store' },
          { label: '上次巡检', value: fmtTime(lastCheckedAt) },
          { label: '检查间隔', value: describeInterval(autoIntervalMin), accent: autoCheck },
          { label: '已装插件', value: canList ? `${installed.length} 款` : '未接入', muted: !canList },
          { label: '可更新', value: canList ? `${updatable.length} 款` : '—', accent: updatable.length > 0 },
        ];
        if (canList && chan.canUpdate) {
          kvItems.push({ label: '静默更新', value: autoSilent ? '已开启' : '未开启', accent: autoSilent });
        }
        if (lastSilentAt > 0) {
          kvItems.push({ label: '上次静默', value: fmtTime(lastSilentAt) });
        }
        const sourceStatusBlocks = sourceStatus.length
          ? [
              {
                type: 'action-list',
                items: sourceStatus.map((s, idx) => ({
                  id: `source-status-${idx}`,
                  title: s.source,
                  subtitle: s.ok ? `${s.count} 条 · ${s.via || '直连'}` : '不可达',
                  badge: s.ok ? '正常' : '异常',
                  badgeTone: s.ok ? 'success' : 'warning',
                })),
              },
            ]
          : [];
        sections.push({
          title: '自动检查',
          blocks: [
            {
              type: 'toggle',
              id: 'autoCheck',
              label: '自动检查插件更新',
              sub: `按下方间隔（当前每 ${describeInterval(autoIntervalMin)}）自动检查，有新版立即提醒并在入口显示角标。`,
              value: autoCheck,
              action: 'toggleAutoCheck',
            },
            ...(canList && chan.canUpdate
              ? [
                  {
                    type: 'toggle',
                    id: 'autoSilent',
                    label: '自动静默更新',
                    sub: '发现新版后后台自动完成下载、校验、安装与热重载，不弹窗、不打断使用。',
                    value: autoSilent,
                    action: 'toggleAutoSilent',
                  },
                ]
              : []),
            {
              type: 'text-input',
              id: 'autoIntervalInput',
              label: '自定义自动拉取间隔',
              placeholder: '例：30分钟 / 2小时 / 1天',
              value: String(autoIntervalMin),
              submitLabel: '保存间隔',
              action: 'setAutoInterval',
              hint: `当前每 ${describeInterval(autoIntervalMin)} 检查一次，可填 1 分钟 ~ 7 天，保存后立即重新计时。`,
              clearable: false,
            },
            {
              type: 'kv-grid',
              columns: 2,
              items: kvItems,
            },
            ...sourceStatusBlocks,
          ],
        });

        // 其它第三方插件源（自有插件源固定内置，不归入这里）
        const tpSources = thirdPartySources();
        const tpBlocks = [];
        const kindMeta = {
          host: { short: '应用内', full: '应用内添加源' },
          custom: { short: '旧版', full: '旧版手动源' },
        };
        if (tpSources.length > 0) {
          tpBlocks.push({
            type: 'notice',
            tone: 'info',
            text: '已自动识别并同步应用「扩展插件 → 插件源」里添加的其它第三方源，无需在本插件内重复添加；点「删除」会同步把应用内该源移除。',
          });
          tpBlocks.push({
            type: 'action-list',
            items: tpSources.map((src) => {
              const meta = kindMeta[src.kind] || { short: '第三方', full: '第三方源' };
              const uk = urlKey(src.registryUrl);
              const st = sourceStatus.find((x) => x.id === src.id) || sourceStatus.find((x) => urlKey(x.url) === uk);
              const stat = st ? (st.ok ? `${st.count} 条 · ${st.via || '直连'}` : '不可达') : '待检查';
              return {
                id: `src-${src.id}`,
                title: src.name || shortUrl(src.registryUrl),
                subtitle: `${meta.full} · ${stat} · ${shortUrl(src.registryUrl)}`,
                badge: meta.short,
                badgeTone: src.kind === 'host' ? 'accent' : 'muted',
                secondaryAction: { label: '删除', action: 'removeSource', payload: { id: src.id } },
              };
            }),
          });
        } else {
          tpBlocks.push({
            type: 'notice',
            tone: 'info',
            title: '还没有其它第三方插件源',
            text: '在应用「我的 → 扩展插件 → 插件源」添加其它第三方源后，这里会自动识别并纳入更新检查，不需要在插件内重复添加。',
          });
        }
        sections.push({ title: '第三方插件源', blocks: tpBlocks });

        if (!canList) {
          sections.push({
            blocks: [
              {
                type: 'notice',
                tone: 'warning',
                title: '未接入本机安装记录',
                text: '宿主未开放插件管理桥接，也未发现可直连的宿主插件中心：当前只做源巡检。源端条目可点「打开安装窗 / 复制安装链接」生成 melune:// 安装深链，由弥音扩展中心完成安装与更新。',
              },
            ],
          });
        }
        if (sourceErrors.length > 0) {
          const totalSources = allSources().length;
          const allDown = sourceErrors.length >= totalSources;
          sections.push({
            blocks: [
              {
                type: 'notice',
                tone: allDown ? 'error' : 'warning',
                title: allDown
                  ? (totalSources <= 2 ? '两个插件源都不可达' : `全部 ${totalSources} 个插件源都不可达`)
                  : '部分插件源不可达',
                text: `${sourceErrors.map((e) => `${e.source}：${e.message}`).join('；')}。每个源已自动并发尝试 ghfast / gh-proxy 加速、GitHub Raw 直连及 jsDelivr 备用线路；不可达源的插件条目暂不显示，稍后点「立即检查更新」重试。`,
              },
            ],
          });
        }
      };

      // 按分类页签只渲染当前分组，避免整页过长
      if (tab === 'installed') {
        pushInstalledSection();
      } else if (tab === 'updates') {
        pushFailureSection();
        pushIgnoredSection();
        pushUpdatesSection();
      } else if (tab === 'sources') {
        pushSourcesSection();
      } else if (tab === 'backups') {
        pushBackupsSection();
      } else if (tab === 'history') {
        pushHistorySection();
      } else {
        pushSettingsSections();
      }

      return { displayMode: 'page', sections };
    }

    function getBadge() {
      try {
        const { updatable } = classify();
        const n = updatable.length;
        if (n > 0) return { text: `${n} 个更新`, tone: 'warning' };
        return { text: '0 个更新', tone: 'success' };
      } catch (err) {
        return { text: '0 个更新', tone: 'muted' };
      }
    }

    // ---------- 面板动作 ----------
    async function onAction(action, payload) {
      const p = payload && typeof payload === 'object' ? payload : {};
      try {
        if (action === 'switchTab') {
          activeTab = normalizeMainTab(p.value || p.id);
          try { await ctx.storage.set(TAB_KEY, activeTab); } catch (err) { /* ignore */ }
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'setInstalledCategory') {
          installedCategoryFilter = normalizeCategoryFilter(p.value);
          try { await ctx.storage.set(FILTER_KEY, installedCategoryFilter); } catch (err) { /* ignore */ }
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'refresh') {
          await refresh({ manual: true });
          return;
        }
        if (action === 'ignoreVersion') {
          await ignoreVersion(String(p.id || ''));
          return;
        }
        if (action === 'unignoreVersion') {
          await unignoreVersion(String(p.id || ''));
          return;
        }
        if (action === 'rollbackVersion') {
          await rollbackVersion(String(p.id || ''));
          return;
        }
        if (action === 'retryFailed') {
          await retryFailedUpdate();
          return;
        }
        if (action === 'dismissFailure') {
          await dismissFailure();
          return;
        }
        if (action === 'clearHistory') {
          await clearHistory();
          return;
        }
        if (action === 'copyDiagnostics') {
          await copyDiagnostics();
          return;
        }
        if (action === 'updateOne') {
          await updateOne(String(p.id || ''));
          return;
        }
        if (action === 'installMissing') {
          await installMissing(String(p.id || ''));
          return;
        }
        if (action === 'updateAll') {
          await updateAll();
          return;
        }
        if (action === 'uninstall') {
          await uninstallInstalled(String(p.id || '').trim());
          return;
        }
        if (action === 'addSource') {
          await addCustomSource(p.value);
          return;
        }
        if (action === 'removeSource') {
          await removeThirdPartySource(p.id);
          return;
        }
        if (action === 'openInstallLink') {
          await openInstallLink(String(p.registryUrl || ''), String(p.pluginId || ''), String(p.pluginName || p.pluginId || ''));
          return;
        }
        if (action === 'toggleAutoCheck') {
          await toggleAutoCheck(p);
          return;
        }
        if (action === 'setAutoInterval') {
          await setAutoInterval(p);
          return;
        }
        if (action === 'toggleAutoSilent') {
          await toggleAutoSilent(p);
          return;
        }
        if (action === 'viewChangelog') {
          await openChangelog(String(p.id || ''));
          return;
        }
        if (action === 'refreshChangelog') {
          await openChangelog(String(p.id || ''), true);
          return;
        }
        if (action === 'closeChangelog') {
          changelogView = null;
          ctx.ui.refreshPanel();
          return;
        }
      } catch (err) {
        ctx.log('warn', `插件更新动作 ${action} 失败：${String(err && err.message ? err.message : err)}`);
        ctx.ui.toast(`操作失败：${String(err && err.message ? err.message : err) || '未知错误'}`);
      }
    }

    // ---------- 初始化 ----------
    try {
      const savedAuto = await ctx.storage.get(AUTO_KEY, null);
      if (savedAuto && typeof savedAuto === 'object') {
        autoCheck = Boolean(savedAuto.enabled);
        autoSilent = Boolean(savedAuto.silent);
        autoIntervalMin = clampIntervalMin(savedAuto.intervalMin);
        lastSilentAt = Number(savedAuto.lastSilentAt) || 0;
        lastSilentUpdated = Number(savedAuto.lastSilentUpdated) || 0;
        lastNotifiedSig = typeof savedAuto.lastNotifiedSig === 'string' ? savedAuto.lastNotifiedSig : '';
        lastAutoAt = Number(savedAuto.lastAutoAt) || 0;
      }
    } catch (err) { /* ignore */ }
    try {
      const snap = await ctx.storage.get(SNAPSHOT_KEY, null);
      if (snap && typeof snap === 'object' && Number(snap.at) > 0) lastCheckedAt = Number(snap.at);
    } catch (err) { /* ignore */ }
    try {
      const savedCustom = await ctx.storage.get(CUSTOM_SOURCES_KEY, null);
      if (Array.isArray(savedCustom)) {
        const nextCustom = [];
        for (const c of savedCustom) {
          if (!c || typeof c !== 'object') continue;
          const url = String(c.url || '').trim();
          if (!/^https:\/\//i.test(url)) continue;
          if (nextCustom.some((x) => x.url === url)) continue;
          nextCustom.push({
            id: typeof c.id === 'string' && c.id ? c.id : customSourceId(url),
            url,
            name: typeof c.name === 'string' && c.name.trim() ? c.name.trim() : `自定义源 · ${shortUrl(url)}`,
            addedAt: Number(c.addedAt) || 0,
          });
        }
        customSources = nextCustom.slice(0, MAX_CUSTOM_SOURCES);
      }
    } catch (err) { /* ignore */ }
    try {
      const savedHidden = await ctx.storage.get(HIDDEN_SOURCES_KEY, null);
      if (Array.isArray(savedHidden)) {
        const nextHidden = [];
        for (const u of savedHidden) {
          const k = urlKey(u);
          if (k && nextHidden.indexOf(k) < 0) nextHidden.push(k);
        }
        hiddenSourceUrls = nextHidden;
      }
    } catch (err) { /* ignore */ }
    try {
      const savedHistory = await ctx.storage.get(HISTORY_KEY, null);
      if (Array.isArray(savedHistory)) {
        historyLog = savedHistory.filter((h) => h && typeof h === 'object').slice(0, HISTORY_MAX);
      }
    } catch (err) { /* ignore */ }
    try {
      const savedBackups = await ctx.storage.get(BACKUPS_KEY, null);
      if (savedBackups && typeof savedBackups === 'object' && !Array.isArray(savedBackups)) {
        const next = {};
        for (const id of Object.keys(savedBackups)) {
          const b = savedBackups[id];
          if (!b || typeof b !== 'object' || !b.id) continue;
          const m = b.manifest && typeof b.manifest === 'object' ? b.manifest : null;
          const ok = Boolean(m && /^https:\/\//i.test(String(m.downloadUrl || '')) && /^[a-f0-9]{64}$/i.test(String(m.sha256 || '')));
          next[id] = Object.assign({}, b, { manifest: ok ? m : null, rollbackable: ok });
        }
        backups = next;
      }
    } catch (err) { /* ignore */ }
    try {
      const savedIgnored = await ctx.storage.get(IGNORED_KEY, null);
      if (savedIgnored && typeof savedIgnored === 'object' && !Array.isArray(savedIgnored)) {
        const next = {};
        for (const id of Object.keys(savedIgnored)) {
          const r = savedIgnored[id];
          if (!r || typeof r !== 'object' || !r.version) continue;
          next[id] = { version: String(r.version), sha256: String(r.sha256 || '').toLowerCase(), at: Number(r.at) || 0, name: String(r.name || id) };
        }
        ignoredVersions = next;
      }
    } catch (err) { /* ignore */ }
    try {
      const savedUpdated = await ctx.storage.get(UPDATED_KEY, null);
      if (savedUpdated && typeof savedUpdated === 'object' && !Array.isArray(savedUpdated)) {
        const next = {};
        for (const id of Object.keys(savedUpdated)) {
          const r = savedUpdated[id];
          const at = typeof r === 'number' ? r : Number(r && r.at) || 0;
          if (!id || at <= 0) continue;
          next[id] = { at, name: String((r && r.name) || '') };
        }
        lastUpdatedMap = next;
      }
    } catch (err) { /* ignore */ }
    try {
      const savedFailure = await ctx.storage.get(FAILURE_KEY, null);
      if (savedFailure && typeof savedFailure === 'object' && savedFailure.reason) {
        lastUpdateFailure = {
          id: String(savedFailure.id || ''),
          name: String(savedFailure.name || ''),
          fromVersion: String(savedFailure.fromVersion || ''),
          toVersion: String(savedFailure.toVersion || ''),
          reason: String(savedFailure.reason || ''),
          at: Number(savedFailure.at) || Date.now(),
        };
      }
    } catch (err) { /* ignore */ }
    try {
      const savedTab = await ctx.storage.get(TAB_KEY, null);
      activeTab = normalizeMainTab(savedTab);
    } catch (err) { /* ignore */ }
    try {
      const savedFilter = await ctx.storage.get(FILTER_KEY, null);
      installedCategoryFilter = normalizeCategoryFilter(savedFilter);
    } catch (err) { /* ignore */ }
    try {
      const eps = await ctx.storage.get(ENDPOINTS_KEY, null);
      if (eps && typeof eps === 'object') {
        const next = {};
        for (const s of allSources()) {
          const v = eps[s.id];
          if (typeof v === 'string' && /^https:\/\//i.test(v)) next[s.id] = v;
        }
        lastGoodEndpoints = next;
      }
    } catch (err) { /* ignore */ }

    ctx.registerPanel({ render, onAction, getBadge });

    if (autoCheck) startAutoTimer();
    void refresh();
  },

  teardown() {
    if (__updaterAutoTimer) {
      try {
        clearInterval(__updaterAutoTimer);
      } catch (err) { /* ignore */ }
      __updaterAutoTimer = null;
    }
  },
});
