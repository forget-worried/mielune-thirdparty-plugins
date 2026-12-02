// melune-theme-studio v0.0.4 — 外观定制台 (melune-ext/v1)
// 接入宿主真实可用的外观桥接：歌词样式、横屏舞台、播放器快捷胶囊；
// 强调色 / 深浅模式宿主未开放全局写入，作为本地方案留存。
// v0.0.4 重写：所有桥接调用先校验权限与存在性并包裹 try/catch，避免 setup 抛错导致插件不显示；
// 可生效的外观项直接下发到宿主，不可生效的项如实标注边界。

const CONFIG_KEY = 'theme.config.v4';

const LYRIC_STYLES = [
  { id: 'ts-classic', label: '经典歌词', shortLabel: '经典', variant: 'classic', fontScale: 1, highlightGlow: true, contrast: 'soft', showBackgroundPill: false },
  { id: 'ts-poster', label: '海报歌词', shortLabel: '海报', variant: 'poster', fontScale: 1.08, highlightGlow: true, contrast: 'high', showBackgroundPill: true },
  { id: 'ts-editorial', label: '杂志歌词', shortLabel: '杂志', variant: 'editorial', fontScale: 0.96, highlightGlow: false, contrast: 'soft', showBackgroundPill: true },
];

const LANDSCAPE_STAGES = [
  { id: 'ts-studio', label: '原生舞台', shortLabel: '舞台', engine: 'landscape-studio', options: { rimGlow: true, autoRecenter: true } },
  { id: 'ts-coverflow', label: '3D 封面流', shortLabel: '封面流', engine: 'coverflow-3d', options: { coverFlowScale: 'standard', coverFlowSpread: 'wide' } },
  { id: 'ts-mosaic', label: '蜂窝马赛克', shortLabel: '蜂窝', engine: 'folia-canvas-mosaic', options: { honeycombScale: 'standard', showTileCaptions: true } },
];

const ACCENT_PRESETS = [
  { id: 'nebula', hex: '#7C6CFF', label: '星云紫', gradient: 'linear-gradient(135deg, #7C6CFF, #5A48E8)' },
  { id: 'ocean', hex: '#3D8BFF', label: '海盐蓝', gradient: 'linear-gradient(135deg, #3D8BFF, #1F6FE0)' },
  { id: 'mint', hex: '#22C55E', label: '薄荷绿', gradient: 'linear-gradient(135deg, #22C55E, #16A34A)' },
  { id: 'peach', hex: '#FF8A4C', label: '蜜桃橙', gradient: 'linear-gradient(135deg, #FF8A4C, #F26A24)' },
  { id: 'rose', hex: '#FF5C8A', label: '玫瑰粉', gradient: 'linear-gradient(135deg, #FF5C8A, #E83E72)' },
  { id: 'amber', hex: '#F5B544', label: '琥珀金', gradient: 'linear-gradient(135deg, #F5B544, #E09A1F)' },
  { id: 'teal', hex: '#14B8A6', label: '青碧色', gradient: 'linear-gradient(135deg, #14B8A6, #0E9486)' },
  { id: 'slate', hex: '#64748B', label: '暗夜灰', gradient: 'linear-gradient(135deg, #64748B, #475569)' },
];

const QUICK_COLORS = [
  { hex: '#FF3B30', label: '正红' },
  { hex: '#FFD60A', label: '明黄' },
  { hex: '#30D158', label: '翠绿' },
  { hex: '#64D2FF', label: '天蓝' },
  { hex: '#BF5AF2', label: '香芋紫' },
  { hex: '#FF9F0A', label: '橙黄' },
  { hex: '#A2845E', label: '卡其棕' },
  { hex: '#8E8E93', label: '中灰' },
];

const DEFAULTS = {
  lyricStyle: 'ts-classic',
  landscape: 'ts-studio',
  shortcutVisible: true,
  accent: '#7C6CFF',
  useCustomAccent: false,
  customAccent: '',
};

function hasPerm(ctx, perm) {
  const list = Array.isArray(ctx && ctx.permissions) ? ctx.permissions : [];
  return list.includes(perm);
}

function normalizeHex(input) {
  const text = String(input || '').trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(text)) return null;
  return `#${text.toLowerCase()}`;
}

function accentOf(cfg) {
  if (cfg.useCustomAccent && cfg.customAccent) return cfg.customAccent;
  return cfg.accent;
}

function gradientOf(hex) {
  const preset = ACCENT_PRESETS.find((p) => p.hex.toLowerCase() === String(hex).toLowerCase());
  if (preset) return preset.gradient;
  return `linear-gradient(135deg, ${hex}, ${hex})`;
}

function labelOf(list, id) {
  const hit = list.find((o) => o.id === id);
  return hit ? hit.label : list[0].label;
}

module.exports = defineMelunePlugin({
  async setup(ctx) {
    let cfg = await ctx.storage.get(CONFIG_KEY, DEFAULTS);
    cfg = { ...DEFAULTS, ...(cfg && typeof cfg === 'object' ? cfg : {}) };
    delete cfg.avatarId;
    delete cfg.mode;

    const lyricReady = hasPerm(ctx, 'lyric.style');
    const landscapeReady = hasPerm(ctx, 'landscape.stage');

    // 注册歌词样式预设（权限 / 桥接不满足时静默跳过）
    if (lyricReady && typeof ctx.registerLyricStyle === 'function') {
      try {
        for (const s of LYRIC_STYLES) {
          ctx.registerLyricStyle({
            id: s.id,
            label: s.label,
            shortLabel: s.shortLabel,
            engine: 'folia-editorial',
            options: {
              variant: s.variant,
              fontScale: s.fontScale,
              highlightGlow: s.highlightGlow,
              contrast: s.contrast,
              showBackgroundPill: s.showBackgroundPill,
            },
          });
        }
      } catch (err) {
        ctx.log('warn', `歌词样式注册跳过：${(err && err.message) || err}`);
      }
    }

    // 注册横屏舞台预设
    if (landscapeReady && typeof ctx.registerLandscapeStage === 'function') {
      try {
        for (const s of LANDSCAPE_STAGES) {
          ctx.registerLandscapeStage({
            id: s.id,
            label: s.label,
            shortLabel: s.shortLabel,
            engine: s.engine,
            options: s.options,
          });
        }
      } catch (err) {
        ctx.log('warn', `横屏舞台注册跳过：${(err && err.message) || err}`);
      }
    }

    async function save(next) {
      cfg = { ...cfg, ...next };
      await ctx.storage.set(CONFIG_KEY, cfg);
      ctx.ui.refreshPanel();
    }

    function applyLyricStyle() {
      if (!lyricReady || !ctx.ui || typeof ctx.ui.setLyricStyle !== 'function') return;
      try {
        ctx.ui.setLyricStyle(cfg.lyricStyle);
      } catch (err) {
        ctx.log('warn', `歌词样式下发跳过：${(err && err.message) || err}`);
      }
    }

    function applyLandscape() {
      if (!landscapeReady || !ctx.ui || typeof ctx.ui.setLandscapeStage !== 'function') return;
      try {
        ctx.ui.setLandscapeStage(cfg.landscape);
      } catch (err) {
        ctx.log('warn', `横屏舞台下发跳过：${(err && err.message) || err}`);
      }
    }

    function applyShortcut() {
      if (!ctx.ui || typeof ctx.ui.setPlayerShortcutVisible !== 'function') return;
      try {
        ctx.ui.setPlayerShortcutVisible(Boolean(cfg.shortcutVisible));
      } catch (err) {
        ctx.log('warn', `快捷胶囊下发跳过：${(err && err.message) || err}`);
      }
    }

    // 启动时把已保存的可生效外观项下发一次
    applyLyricStyle();
    applyLandscape();
    applyShortcut();

    function colorItems(list) {
      return list.map((c) => {
        const hex = normalizeHex(c.hex) || c.hex;
        const active = accentOf(cfg).toLowerCase() === hex.toLowerCase();
        return {
          id: `quick-${c.id || hex}`,
          title: c.label,
          subtitle: hex,
          badge: active ? '已选' : undefined,
          placeholderColor: gradientOf(hex),
          action: 'pickAccent',
          payload: { hex },
        };
      });
    }

    ctx.registerPanel({
      getBadge() {
        return { text: labelOf(LYRIC_STYLES, cfg.lyricStyle), tone: 'accent' };
      },

      render() {
        const accent = accentOf(cfg);
        return {
          subtitle: '歌词样式 · 横屏舞台 · 快捷胶囊 · 本地方案配色',
          sections: [
            {
              blocks: [
                {
                  type: 'hero-banner',
                  title: '外观定制台',
                  subtitle: `歌词：${labelOf(LYRIC_STYLES, cfg.lyricStyle)} · 舞台：${labelOf(LANDSCAPE_STAGES, cfg.landscape)}`,
                  badge: accent.toUpperCase(),
                  tone: 'accent',
                },
              ],
            },
            {
              title: '歌词样式（实时生效）',
              blocks: [
                {
                  type: 'segmented',
                  id: 'lyricStyle',
                  value: cfg.lyricStyle,
                  action: 'setLyricStyle',
                  options: LYRIC_STYLES.map((s) => ({ id: s.id, label: s.shortLabel })),
                },
              ],
            },
            {
              title: '横屏舞台（实时生效）',
              blocks: [
                {
                  type: 'filter-chips',
                  items: LANDSCAPE_STAGES.map((s) => ({
                    id: s.id,
                    label: s.label,
                    active: cfg.landscape === s.id,
                    action: 'setLandscape',
                    payload: { id: s.id },
                  })),
                },
              ],
            },
            {
              title: '播放器快捷胶囊',
              blocks: [
                {
                  type: 'toggle',
                  id: 'shortcutVisible',
                  label: '在播放器旁显示插件快捷胶囊',
                  sub: '关闭后隐藏本插件的首页快捷入口',
                  value: cfg.shortcutVisible,
                  action: 'toggleShortcut',
                },
              ],
            },
            {
              title: '强调色 · 本地方案留存',
              blocks: [
                {
                  type: 'media-grid',
                  columns: 4,
                  circle: true,
                  emptyText: '暂无配色',
                  items: colorItems(ACCENT_PRESETS),
                },
                {
                  type: 'media-grid',
                  columns: 4,
                  circle: true,
                  emptyText: '暂无配色',
                  items: colorItems(QUICK_COLORS),
                },
                {
                  type: 'text-input',
                  id: 'customAccent',
                  label: '自定义强调色（十六进制）',
                  placeholder: '#7C6CFF',
                  value: cfg.useCustomAccent ? cfg.customAccent : '',
                  submitLabel: '保存自定义颜色',
                  action: 'setCustomAccent',
                  hint: '输入 6 位十六进制颜色码，如 #FF5C8A；留空则回到上方精选配色。',
                  clearable: true,
                },
                {
                  type: 'kv-grid',
                  columns: 2,
                  items: [
                    { label: '当前强调色', value: accent, accent: true },
                    { label: '配色来源', value: cfg.useCustomAccent ? '自定义' : '精选预设' },
                  ],
                },
              ],
            },
            {
              blocks: [
                {
                  type: 'collapsible',
                  id: 'themeAbout',
                  title: '能力说明与重置',
                  summary: '哪些外观可生效 · 一键还原默认',
                  blocks: [
                    {
                      type: 'notice',
                      tone: 'info',
                      text: '歌词样式、横屏舞台、快捷胶囊会直接下发到宿主生效；全局强调色与深浅模式当前未向第三方插件开放写入接口，所选颜色作为本地方案留存，App 全局主题需在弥音「设置 → 外观」中切换。',
                    },
                    {
                      type: 'button-row',
                      buttons: [
                        { id: 'resetTheme', label: '恢复默认外观方案', action: 'resetTheme', variant: 'secondary' },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        };
      },

      async onAction(action, payload) {
        if (action === 'setLyricStyle') {
          const id = String((payload && (payload.value || payload.id)) || 'ts-classic');
          if (!LYRIC_STYLES.some((s) => s.id === id)) return;
          await save({ lyricStyle: id });
          applyLyricStyle();
          ctx.ui.haptic('selection');
          return;
        }
        if (action === 'setLandscape') {
          const id = String((payload && payload.id) || 'ts-studio');
          if (!LANDSCAPE_STAGES.some((s) => s.id === id)) return;
          await save({ landscape: id });
          applyLandscape();
          ctx.ui.haptic('selection');
          return;
        }
        if (action === 'toggleShortcut') {
          await save({ shortcutVisible: !cfg.shortcutVisible });
          applyShortcut();
          ctx.ui.haptic('selection');
          return;
        }
        if (action === 'pickAccent') {
          const hex = normalizeHex((payload && payload.hex) || '');
          if (!hex) return;
          await save({ accent: hex, useCustomAccent: false, customAccent: '' });
          ctx.ui.haptic('selection');
          return;
        }
        if (action === 'setCustomAccent') {
          const raw = String((payload && payload.value) || '').trim();
          if (!raw) {
            await save({ useCustomAccent: false, customAccent: '' });
            ctx.ui.toast('已回到精选配色');
            return;
          }
          const hex = normalizeHex(raw);
          if (!hex) {
            ctx.ui.toast('颜色码格式不正确，请输入 6 位十六进制（如 #FF5C8A）');
            return;
          }
          await save({ useCustomAccent: true, customAccent: hex });
          ctx.ui.haptic('success');
          ctx.ui.toast(`已保存自定义强调色 ${hex}`);
          return;
        }
        if (action === 'resetTheme') {
          await save({ ...DEFAULTS });
          applyLyricStyle();
          applyLandscape();
          applyShortcut();
          ctx.ui.toast('已恢复默认外观方案');
          return;
        }
      },
    });
  },

  teardown() {},
});
