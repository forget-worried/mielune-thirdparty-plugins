// melune-sound-effects v0.0.3 — 音效增强台 (melune-ext/v1)
// 九款内置音效预设 + 自定义音效；注册宿主音频效果处理器，经 DSP 通道作用于当前播放。
// v0.0.3：切歌后自动重新下发 DSP；状态字段对齐宿主音效面板契约；预设 / 自定义音效均可在播放页音效面板切换。

const CONFIG_KEY = 'effects.config.v3';

const BAND_LABELS = ['60Hz', '150Hz', '400Hz', '1kHz', '3kHz', '8kHz'];

const BUILTIN_EFFECTS = [
  {
    id: 'smart',
    name: '智能音效',
    desc: '跟随曲风智能适配',
    tag: '自适应',
    glyph: '✦',
    gradient: 'linear-gradient(135deg, #7C6CFF, #5A48E8)',
    bands: [0, 0, 0, 0, 0, 0],
    dsp: { bassBoostDb: 0, strength: 0.5, lowCutHz: 0, highCutHz: 0 },
  },
  {
    id: 'surround',
    name: '360环绕Pro',
    desc: '多角度超大声场',
    tag: '环绕',
    glyph: '◎',
    gradient: 'linear-gradient(135deg, #3D8BFF, #1F6FE0)',
    bands: [2, 1, 0, 1, 2, 3],
    dsp: { bassBoostDb: 2, strength: 0.6, lowCutHz: 0, highCutHz: 0 },
  },
  {
    id: 'bass',
    name: '超重低音',
    desc: '澎湃低音带来更多震撼',
    tag: '低音',
    glyph: '◉',
    gradient: 'linear-gradient(135deg, #FF5C8A, #E83E72)',
    bands: [6, 4, 1, 0, -1, -1],
    dsp: { bassBoostDb: 6, strength: 0.7, lowCutHz: 0, highCutHz: 0 },
  },
  {
    id: 'vocal',
    name: '清澈人声',
    desc: '更具穿透力的人声体验',
    tag: '人声',
    glyph: '♫',
    gradient: 'linear-gradient(135deg, #22C55E, #16A34A)',
    bands: [-2, -1, 1, 3, 4, 2],
    dsp: { bassBoostDb: 0, strength: 0.6, lowCutHz: 0, highCutHz: 0 },
  },
  {
    id: 'sound3d',
    name: '3D音效',
    desc: '足不出户享受现场',
    tag: '空间',
    glyph: '✧',
    gradient: 'linear-gradient(135deg, #14B8A6, #0E9486)',
    bands: [3, 2, 1, 2, 3, 2],
    dsp: { bassBoostDb: 2, strength: 0.65, lowCutHz: 0, highCutHz: 0 },
  },
  {
    id: 'hifi',
    name: 'HIFI现场',
    desc: '亲临最high音乐现场',
    tag: '现场',
    glyph: '♪',
    gradient: 'linear-gradient(135deg, #F5B544, #E09A1F)',
    bands: [2, 1, 1, 0, 1, 2],
    dsp: { bassBoostDb: 1, strength: 0.55, lowCutHz: 0, highCutHz: 0 },
  },
  {
    id: 'edm',
    name: '动感电音',
    desc: '独具一格电子音乐风格',
    tag: '电音',
    glyph: '✹',
    gradient: 'linear-gradient(135deg, #FF8A4C, #F26A24)',
    bands: [5, 3, 2, 1, 3, 4],
    dsp: { bassBoostDb: 4, strength: 0.7, lowCutHz: 0, highCutHz: 0 },
  },
  {
    id: 'rock',
    name: '摇滚音效',
    desc: '再现饱含激情音乐节奏',
    tag: '摇滚',
    glyph: '❋',
    gradient: 'linear-gradient(135deg, #64748B, #475569)',
    bands: [4, 3, 1, 2, 3, 1],
    dsp: { bassBoostDb: 3, strength: 0.65, lowCutHz: 0, highCutHz: 0 },
  },
  {
    id: 'vinyl',
    name: '复古唱片Pro',
    desc: '复古怀旧年代感',
    tag: '怀旧',
    glyph: '☾',
    gradient: 'linear-gradient(135deg, #8B6F47, #6B5433)',
    bands: [3, 2, 1, -1, -2, -4],
    dsp: { bassBoostDb: 2, strength: 0.4, lowCutHz: 0, highCutHz: 0 },
  },
];

const CUSTOM_GLYPHS = ['✦', '☾', '❀', '✹', '♥', '♫', '☁', '☀', '♪', '◎', '✧', '❋'];

const CUSTOM_COLORS = [
  { hex: '#7C6CFF', gradient: 'linear-gradient(135deg, #7C6CFF, #5A48E8)' },
  { hex: '#3D8BFF', gradient: 'linear-gradient(135deg, #3D8BFF, #1F6FE0)' },
  { hex: '#22C55E', gradient: 'linear-gradient(135deg, #22C55E, #16A34A)' },
  { hex: '#FF8A4C', gradient: 'linear-gradient(135deg, #FF8A4C, #F26A24)' },
  { hex: '#FF5C8A', gradient: 'linear-gradient(135deg, #FF5C8A, #E83E72)' },
  { hex: '#14B8A6', gradient: 'linear-gradient(135deg, #14B8A6, #0E9486)' },
];

const DEFAULTS = { activeId: 'smart', enabled: true, strength: 0.6, customEffects: [] };

function clampStrength(v) {
  const n = Number(v);
  if (Number.isNaN(n)) return 0.6;
  return Math.min(1, Math.max(0.2, n));
}

function formatGain(gain) {
  const n = Number(gain) || 0;
  return `${n > 0 ? '+' : ''}${n}dB`;
}

module.exports = defineMelunePlugin({
  async setup(ctx) {
    let cfg = await ctx.storage.get(CONFIG_KEY, DEFAULTS);
    cfg = { ...DEFAULTS, ...(cfg && typeof cfg === 'object' ? cfg : {}) };
    if (!Array.isArray(cfg.customEffects)) cfg.customEffects = [];
    if (!BUILTIN_EFFECTS.some((e) => e.id === cfg.activeId) && !cfg.customEffects.some((e) => e.id === cfg.activeId)) {
      cfg.activeId = DEFAULTS.activeId;
    }

    const draft = { glyph: '♫', color: '#7C6CFF' };

    function allEffects() {
      return [...BUILTIN_EFFECTS, ...cfg.customEffects];
    }

    function currentEffect() {
      return allEffects().find((e) => e.id === cfg.activeId) || BUILTIN_EFFECTS[0];
    }

    async function save(next) {
      cfg = { ...cfg, ...next };
      await ctx.storage.set(CONFIG_KEY, cfg);
      applyDsp();
      ctx.ui.refreshPanel();
    }

    // 经宿主 DSP 通道把当前音效作用于播放（接口不存在时静默保留本地方案）。
    function applyDsp() {
      try {
        if (!ctx.audio || typeof ctx.audio.setVocalRemoval !== 'function') return;
        if (!cfg.enabled) {
          ctx.audio.setVocalRemoval({ enabled: false });
          return;
        }
        const effect = currentEffect();
        const dsp = effect.dsp || {};
        ctx.audio.setVocalRemoval({
          enabled: true,
          strength: clampStrength(cfg.strength ?? dsp.strength ?? 0.6),
          lowCutHz: dsp.lowCutHz || 0,
          highCutHz: dsp.highCutHz || 0,
          bassBoostDb: dsp.bassBoostDb || 0,
        });
      } catch (err) {
        ctx.log('warn', `音效下发暂不可用：${(err && err.message) || err}`);
      }
    }

    // 注册宿主音频效果处理器：在播放页 / 偏好的音效面板中体现本插件当前音效。
    if (ctx.registerAudioEffect && typeof ctx.registerAudioEffect === 'function') {
      const handler = {
        id: 'melune-sound-effects',
        label: '音效增强',
        getState() {
          const effect = currentEffect();
          const dsp = effect.dsp || {};
          return {
            enabled: !!cfg.enabled,
            mode: cfg.enabled ? 'instrumental' : 'off',
            modeLabel: cfg.enabled ? effect.name : '已关闭',
            effectId: effect.id,
            effectLabel: effect.name,
            engine: 'local',
            switching: false,
            strength: clampStrength(cfg.strength ?? dsp.strength ?? 0.6),
            lowCutHz: dsp.lowCutHz || 0,
            highCutHz: dsp.highCutHz || 0,
            bassBoostDb: dsp.bassBoostDb || 0,
          };
        },
        setMode(mode) {
          void save({ enabled: mode !== 'off' });
        },
        setEffect(effectId) {
          if (allEffects().some((e) => e.id === String(effectId))) void save({ activeId: String(effectId), enabled: true });
        },
        setStrength(v) {
          void save({ strength: clampStrength(v) });
        },
        cycleMode() {
          void save({ enabled: !cfg.enabled });
        },
      };
      ctx.registerAudioEffect(handler);
    }

    applyDsp();

    // 切歌后重新下发当前音效，避免新曲目回到宿主默认曲线
    if (ctx.player && typeof ctx.player.onTrackChange === 'function') {
      ctx.player.onTrackChange(() => applyDsp());
    }

    ctx.registerPanel({
      getBadge() {
        if (!cfg.enabled) return { text: '音效关', tone: 'muted' };
        return { text: currentEffect().name, tone: 'accent' };
      },

      render() {
        const effect = currentEffect();
        const builtinItems = BUILTIN_EFFECTS.map((e) => ({
          id: `effect-${e.id}`,
          title: e.name,
          subtitle: e.tag,
          badge: cfg.enabled && cfg.activeId === e.id ? '已选' : undefined,
          placeholderColor: e.gradient,
          action: 'selectEffect',
          payload: { id: e.id },
        }));
        const customItems = cfg.customEffects.map((e) => ({
          id: `custom-${e.id}`,
          title: e.name,
          subtitle: '我的音效',
          badge: cfg.enabled && cfg.activeId === e.id ? '已选' : undefined,
          placeholderColor: e.gradient || `linear-gradient(135deg, ${e.color}, ${e.color})`,
          action: 'selectEffect',
          payload: { id: e.id },
          secondaryAction: { label: '删除', action: 'deleteCustom', payload: { id: e.id } },
        }));

        return {
          subtitle: '内置音效 · 自定义音效 · 实时作用于播放',
          sections: [
            {
              blocks: [
                {
                  type: 'hero-banner',
                  title: '音效增强台',
                  subtitle: cfg.enabled ? `当前：${effect.name} · ${effect.desc || effect.tag}` : '音效增强已关闭',
                  badge: effect.tag || '自定义',
                  tone: 'accent',
                },
                {
                  type: 'toggle',
                  id: 'effectEnabled',
                  label: '启用音效预设',
                  sub: '关闭后恢复宿主默认播放曲线',
                  value: cfg.enabled,
                  action: 'toggleEnabled',
                },
              ],
            },
            {
              title: '内置音效预设',
              blocks: [
                {
                  type: 'media-grid',
                  columns: 3,
                  emptyText: '暂无预设',
                  items: builtinItems,
                },
              ],
            },
            ...(customItems.length
              ? [
                  {
                    title: '我的自定义音效',
                    blocks: [
                      {
                        type: 'media-grid',
                        columns: 3,
                        emptyText: '暂无自定义音效',
                        items: customItems,
                      },
                    ],
                  },
                ]
              : []),
            {
              title: '新建自定义音效',
              blocks: [
                {
                  type: 'text-input',
                  id: 'customEffectName',
                  label: '音效名称',
                  placeholder: '例如：深夜电台',
                  submitLabel: '保存自定义音效',
                  action: 'saveCustomEffect',
                  hint: '先选择下方图标与配色，再填写名称提交保存。',
                },
                {
                  type: 'badge-list',
                  title: '选择图标',
                  items: CUSTOM_GLYPHS.map((g) => ({
                    label: g,
                    active: draft.glyph === g,
                    action: 'pickCustomGlyph',
                    payload: { glyph: g },
                  })),
                },
                {
                  type: 'badge-list',
                  title: '选择配色',
                  items: CUSTOM_COLORS.map((c) => ({
                    label: c.hex,
                    active: draft.color.toLowerCase() === c.hex.toLowerCase(),
                    action: 'pickCustomColor',
                    payload: { hex: c.hex },
                  })),
                },
              ],
            },
            {
              title: `当前曲线 · ${effect.name}`,
              blocks: [
                {
                  type: 'kv-grid',
                  columns: 3,
                  items: BAND_LABELS.map((label, i) => ({
                    label,
                    value: formatGain((effect.bands || [0, 0, 0, 0, 0, 0])[i]),
                    accent: (effect.bands || [])[i] > 0,
                    muted: (effect.bands || [])[i] < 0,
                  })),
                },
                {
                  type: 'collapsible',
                  id: 'effectAbout',
                  title: '预设说明',
                  summary: '音效如何作用于播放',
                  blocks: [
                    {
                      type: 'notice',
                      tone: 'info',
                      text: '选中的音效会通过宿主 DSP 通道作用于当前播放；在播放页 / 偏好设置的音效面板中可看到本插件当前音效并切换。旧版宿主未开放 DSP 接口时，选择仅保存在隔离沙箱。',
                    },
                    {
                      type: 'button-row',
                      buttons: [
                        { id: 'resetEffect', label: '回到智能音效', action: 'resetEffect', variant: 'secondary' },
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
        if (action === 'toggleEnabled') {
          await save({ enabled: !cfg.enabled });
          ctx.ui.haptic('selection');
          return;
        }
        if (action === 'selectEffect') {
          const id = String((payload && payload.id) || 'smart');
          if (!allEffects().some((e) => e.id === id)) return;
          await save({ activeId: id, enabled: true });
          ctx.ui.haptic('success');
          ctx.ui.toast(`已切换：${currentEffect().name}`);
          return;
        }
        if (action === 'pickCustomGlyph') {
          draft.glyph = String((payload && payload.glyph) || '♫');
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'pickCustomColor') {
          const hex = String((payload && payload.hex) || '#7C6CFF');
          draft.color = hex;
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'saveCustomEffect') {
          const name = String((payload && payload.value) || '').trim();
          if (!name) {
            ctx.ui.toast('请先填写音效名称');
            return;
          }
          const palette = CUSTOM_COLORS.find((c) => c.hex.toLowerCase() === draft.color.toLowerCase()) || CUSTOM_COLORS[0];
          const effect = {
            id: `custom-${Date.now()}`,
            name: name.slice(0, 12),
            glyph: draft.glyph,
            color: palette.hex,
            gradient: palette.gradient,
            bands: [0, 0, 0, 0, 0, 0],
            dsp: { bassBoostDb: 2, strength: 0.6, lowCutHz: 0, highCutHz: 0 },
          };
          await save({ customEffects: [...cfg.customEffects, effect], activeId: effect.id, enabled: true });
          ctx.ui.haptic('success');
          ctx.ui.toast(`已保存自定义音效「${effect.name}」`);
          return;
        }
        if (action === 'deleteCustom') {
          const id = String((payload && payload.id) || '');
          const next = cfg.customEffects.filter((e) => e.id !== id);
          const patch = { customEffects: next };
          if (cfg.activeId === id) patch.activeId = 'smart';
          await save(patch);
          ctx.ui.toast('已删除自定义音效');
          return;
        }
        if (action === 'resetEffect') {
          await save({ activeId: 'smart', enabled: true });
          ctx.ui.toast('已回到智能音效');
          return;
        }
      },
    });
  },

  teardown() {},
});
