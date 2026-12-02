// melune-theme-studio v0.0.1 — 外观定制台 (melune-ext/v1)
// 外观模式 / 账号头像标识 / 主题强调色 / 自定义配色；方案存隔离沙箱，宿主开放外观接口时即时下发。

const CONFIG_KEY = 'theme.config.v1';

const MODE_OPTIONS = [
  { id: 'system', label: '跟随系统' },
  { id: 'light', label: '浅色模式' },
  { id: 'dark', label: '深色模式' },
];

const ACCENT_PRESETS = [
  { id: 'nebula', hex: '#7C6CFF', label: '星云紫' },
  { id: 'ocean', hex: '#3D8BFF', label: '海盐蓝' },
  { id: 'mint', hex: '#22C55E', label: '薄荷绿' },
  { id: 'peach', hex: '#FF8A4C', label: '蜜桃橙' },
  { id: 'rose', hex: '#FF5C8A', label: '玫瑰粉' },
  { id: 'amber', hex: '#F5B544', label: '琥珀金' },
  { id: 'teal', hex: '#14B8A6', label: '青碧色' },
  { id: 'slate', hex: '#64748B', label: '暗夜灰' },
];

const AVATAR_PRESETS = [
  { id: 'star', glyph: '✦', color: '#7C6CFF', label: '星芒' },
  { id: 'moon', glyph: '☾', color: '#3D8BFF', label: '月辉' },
  { id: 'leaf', glyph: '❀', color: '#22C55E', label: '叶语' },
  { id: 'fire', glyph: '✹', color: '#FF8A4C', label: '焰光' },
  { id: 'heart', glyph: '♥', color: '#FF5C8A', label: '心迹' },
  { id: 'note', glyph: '♫', color: '#14B8A6', label: '音符' },
  { id: 'cloud', glyph: '☁', color: '#64748B', label: '云栖' },
  { id: 'sun', glyph: '☀', color: '#F5B544', label: '晴日' },
];

const DEFAULTS = {
  mode: 'system',
  accent: '#7C6CFF',
  useCustomAccent: false,
  customAccent: '',
  avatarId: 'star',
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

function avatarOf(cfg) {
  return AVATAR_PRESETS.find((a) => a.id === cfg.avatarId) || AVATAR_PRESETS[0];
}

module.exports = defineMelunePlugin({
  async setup(ctx) {
    let cfg = await ctx.storage.get(CONFIG_KEY, DEFAULTS);
    cfg = {
      ...DEFAULTS,
      ...(cfg && typeof cfg === 'object' ? cfg : {}),
    };

    async function save(next) {
      cfg = { ...cfg, ...next };
      await ctx.storage.set(CONFIG_KEY, cfg);
      applyToHost();
      ctx.ui.refreshPanel();
    }

    // 防御式下发：仅在宿主开放对应外观接口时调用，旧版宿主静默忽略。
    function applyToHost() {
      try {
        if (ctx.ui && typeof ctx.ui.setAppearance === 'function') ctx.ui.setAppearance(cfg.mode);
        if (ctx.ui && typeof ctx.ui.setAccentColor === 'function') ctx.ui.setAccentColor(accentOf(cfg));
        const av = avatarOf(cfg);
        if (ctx.ui && typeof ctx.ui.setAvatar === 'function') ctx.ui.setAvatar({ glyph: av.glyph, color: av.color });
      } catch (err) {
        ctx.log('warn', `外观接口暂不可用：${(err && err.message) || err}`);
      }
    }

    ctx.registerPanel({
      getBadge() {
        return { text: modeLabel(cfg.mode), tone: 'accent' };
      },

      render() {
        const accent = accentOf(cfg);
        const avatar = avatarOf(cfg);

        return {
          subtitle: '外观模式 · 头像标识 · 强调色定制',
          sections: [
            {
              blocks: [
                {
                  type: 'hero-banner',
                  title: '外观定制台',
                  subtitle: `当前：${modeLabel(cfg.mode)} · 强调色 ${accent} · 头像 ${avatar.label}`,
                  badge: avatar.glyph,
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
              title: '主题强调色',
              blocks: [
                {
                  type: 'badge-list',
                  title: '精选配色',
                  items: ACCENT_PRESETS.map((p) => ({
                    label: `${p.hex} ${p.label}`,
                    active: !cfg.useCustomAccent && cfg.accent.toLowerCase() === p.hex.toLowerCase(),
                    action: 'pickAccent',
                    payload: { hex: p.hex, id: p.id },
                  })),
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
              title: '账号头像标识',
              blocks: [
                {
                  type: 'badge-list',
                  title: '八款专属头像',
                  items: AVATAR_PRESETS.map((a) => ({
                    label: `${a.glyph} ${a.label}`,
                    active: cfg.avatarId === a.id,
                    action: 'pickAvatar',
                    payload: { id: a.id },
                  })),
                },
                {
                  type: 'kv-grid',
                  columns: 2,
                  items: [
                    { label: '当前头像', value: `${avatar.glyph} ${avatar.label}`, accent: true },
                    { label: '标识底色', value: avatar.color },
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
                      text: '本插件将外观方案保存在隔离沙箱；当弥音宿主开放外观 / 强调色 / 头像写入接口时会即时下发，旧版本宿主则作为本地方案留存，不影响 App 本体设置。',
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
          const mode = String((payload && payload.id) || 'system');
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
        if (action === 'pickAvatar') {
          const id = String((payload && payload.id) || 'star');
          if (!AVATAR_PRESETS.some((a) => a.id === id)) return;
          await save({ avatarId: id });
          ctx.ui.haptic('selection');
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
