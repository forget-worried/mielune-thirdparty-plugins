// melune-theme-studio v0.0.3 — 外观定制台 (melune-ext/v1)
// 外观模式 / 主题强调色 / 自定义配色；方案存隔离沙箱。
// v0.0.3：修复分段控件取值（payload.value）；扩充自定义快速色板；修正说明文案，如实标注宿主能力边界。

const CONFIG_KEY = 'theme.config.v3';

const MODE_OPTIONS = [
  { id: 'system', label: '跟随系统' },
  { id: 'light', label: '浅色模式' },
  { id: 'dark', label: '深色模式' },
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

// 额外自定义快速色板（中性 / 莫兰迪 / 高饱和）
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
  mode: 'system',
  accent: '#7C6CFF',
  useCustomAccent: false,
  customAccent: '',
};

function normalizeHex(input) {
  const text = String(input || '').trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(text)) return null;
  return `#${text.toLowerCase()}`;
}

function modeLabel(mode) {
  const hit = MODE_OPTIONS.find((o) => o.id === mode);
  return hit ? hit.label : '跟随系统';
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

module.exports = defineMelunePlugin({
  async setup(ctx) {
    let cfg = await ctx.storage.get(CONFIG_KEY, DEFAULTS);
    cfg = {
      ...DEFAULTS,
      ...(cfg && typeof cfg === 'object' ? cfg : {}),
    };
    // 旧版头像字段不再使用，清理残留
    delete cfg.avatarId;

    async function save(next) {
      cfg = { ...cfg, ...next };
      await ctx.storage.set(CONFIG_KEY, cfg);
      ctx.ui.refreshPanel();
    }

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
        return { text: modeLabel(cfg.mode), tone: 'accent' };
      },

      render() {
        const accent = accentOf(cfg);

        return {
          subtitle: '外观模式 · 强调色 · 自定义配色',
          sections: [
            {
              blocks: [
                {
                  type: 'hero-banner',
                  title: '外观定制台',
                  subtitle: `当前：${modeLabel(cfg.mode)} · 强调色 ${accent}`,
                  badge: accent.toUpperCase(),
                  tone: 'accent',
                },
              ],
            },
            {
              title: '外观模式',
              blocks: [
                {
                  type: 'segmented',
                  id: 'appearanceMode',
                  value: cfg.mode,
                  action: 'setMode',
                  options: MODE_OPTIONS,
                },
              ],
            },
            {
              title: '主题强调色 · 精选配色',
              blocks: [
                {
                  type: 'media-grid',
                  columns: 4,
                  circle: true,
                  emptyText: '暂无配色',
                  items: colorItems(ACCENT_PRESETS),
                },
              ],
            },
            {
              title: '更多自定义色',
              blocks: [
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
                  submitLabel: '应用自定义颜色',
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
                  title: '方案说明与重置',
                  summary: '本地留存 · 可一键还原默认',
                  blocks: [
                    {
                      type: 'notice',
                      tone: 'info',
                      text: '本插件在面板内保存你的外观模式与配色方案。当前弥音宿主未向第三方插件开放全局主题色 / 深浅模式写入接口，因此面板内所选颜色作为本地方案留存；App 全局强调色需在弥音「设置 → 外观」中切换（动态 / 苹果红）。宿主后续开放外观接口后，本方案会即时下发。',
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
        if (action === 'setMode') {
          const mode = String((payload && (payload.value || payload.id)) || 'system');
          if (!MODE_OPTIONS.some((o) => o.id === mode)) return;
          await save({ mode });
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
          ctx.ui.toast(`已应用自定义强调色 ${hex}`);
          return;
        }
        if (action === 'resetTheme') {
          await save({ ...DEFAULTS });
          ctx.ui.toast('已恢复默认外观方案');
          return;
        }
      },
    });
  },

  teardown() {},
});
