// melune-sound-effects v0.0.1 — 音效增强台 (melune-ext/v1)
// 九款音效预设 + 六段均衡曲线建议；选中方案存隔离沙箱，宿主开放 DSP 接口时即时下发。

const CONFIG_KEY = 'effects.config.v1';

const BAND_LABELS = ['60Hz', '150Hz', '400Hz', '1kHz', '3kHz', '8kHz'];

const EFFECTS = [
  {
    id: 'smart',
    name: '智能音效',
    desc: '跟随曲风智能适配',
    tag: '自适应',
    tone: 'accent',
    bands: [0, 0, 0, 0, 0, 0],
  },
  {
    id: 'surround',
    name: '360环绕Pro',
    desc: '多角度超大声场',
    tag: '环绕',
    tone: 'indigo',
    bands: [2, 1, 0, 1, 2, 3],
  },
  {
    id: 'bass',
    name: '超重低音',
    desc: '澎湃低音带来更多震撼',
    tag: '低音',
    tone: 'rose',
    bands: [6, 4, 1, 0, -1, -1],
  },
  {
    id: 'vocal',
    name: '清澈人声',
    desc: '更具穿透力的人声体验',
    tag: '人声',
    tone: 'emerald',
    bands: [-2, -1, 1, 3, 4, 2],
  },
  {
    id: 'sound3d',
    name: '3D音效',
    desc: '足不出户享受现场',
    tag: '空间',
    tone: 'indigo',
    bands: [3, 2, 1, 2, 3, 2],
  },
  {
    id: 'hifi',
    name: 'HIFI现场',
    desc: '亲临最high音乐现场',
    tag: '现场',
    tone: 'accent',
    bands: [2, 1, 1, 0, 1, 2],
  },
  {
    id: 'edm',
    name: '动感电音',
    desc: '独具一格电子音乐风格',
    tag: '电音',
    tone: 'rose',
    bands: [5, 3, 2, 1, 3, 4],
  },
  {
    id: 'rock',
    name: '摇滚音效',
    desc: '再现饱含激情音乐节奏',
    tag: '摇滚',
    tone: 'warning',
    bands: [4, 3, 1, 2, 3, 1],
  },
  {
    id: 'vinyl',
    name: '复古唱片Pro',
    desc: '复古怀旧年代感',
    tag: '怀旧',
    tone: 'warning',
    bands: [3, 2, 1, -1, -2, -4],
  },
];

const DEFAULTS = { activeId: 'smart', enabled: true };

function formatGain(gain) {
  const n = Number(gain) || 0;
  return `${n > 0 ? '+' : ''}${n}dB`;
}

module.exports = defineMelunePlugin({
  async setup(ctx) {
    let cfg = await ctx.storage.get(CONFIG_KEY, DEFAULTS);
    cfg = { ...DEFAULTS, ...(cfg && typeof cfg === 'object' ? cfg : {}) };
    if (!EFFECTS.some((e) => e.id === cfg.activeId)) cfg.activeId = DEFAULTS.activeId;

    async function save(next) {
      cfg = { ...cfg, ...next };
      await ctx.storage.set(CONFIG_KEY, cfg);
      applyToHost();
      ctx.ui.refreshPanel();
    }

    function currentEffect() {
      return EFFECTS.find((e) => e.id === cfg.activeId) || EFFECTS[0];
    }

    // 防御式下发：仅在宿主开放 DSP / 均衡接口时调用，旧版宿主静默忽略。
    function applyToHost() {
      try {
        if (!cfg.enabled) {
          if (ctx.audio && typeof ctx.audio.resetEqualizer === 'function') ctx.audio.resetEqualizer();
          return;
        }
        const effect = currentEffect();
        const bands = BAND_LABELS.map((label, i) => ({ label, gain: effect.bands[i] }));
        if (ctx.audio && typeof ctx.audio.setEqualizer === 'function') ctx.audio.setEqualizer(bands);
        if (ctx.ui && typeof ctx.ui.setEqualizer === 'function') ctx.ui.setEqualizer(bands);
      } catch (err) {
        ctx.log('warn', `音效接口暂不可用：${(err && err.message) || err}`);
      }
    }

    ctx.registerPanel({
      getBadge() {
        if (!cfg.enabled) return { text: '音效关', tone: 'muted' };
        return { text: currentEffect().name, tone: 'accent' };
      },

      render() {
        const effect = currentEffect();
        return {
          subtitle: '九款沉浸音效 · 六段均衡预设',
          sections: [
            {
              blocks: [
                {
                  type: 'hero-banner',
                  title: '音效增强台',
                  subtitle: cfg.enabled ? `当前：${effect.name} · ${effect.desc}` : '音效增强已关闭',
                  badge: effect.tag,
                  tone: effect.tone,
                },
                {
                  type: 'toggle',
                  id: 'effectEnabled',
                  label: '启用音效预设',
                  sub: '关闭后恢复宿主默认均衡曲线',
                  value: cfg.enabled,
                  action: 'toggleEnabled',
                },
              ],
            },
            {
              title: '音效预设',
              blocks: [
                {
                  type: 'track-list',
                  emptyText: '暂无预设',
                  items: EFFECTS.map((e, i) => ({
                    id: `effect-${e.id}`,
                    title: e.name,
                    artist: e.desc,
                    badge: e.tag,
                    badgeTone: e.tone,
                    active: cfg.enabled && cfg.activeId === e.id,
                    action: 'selectEffect',
                    payload: { id: e.id, index: i },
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
                    value: formatGain(effect.bands[i]),
                    accent: effect.bands[i] > 0,
                    muted: effect.bands[i] < 0,
                  })),
                },
                {
                  type: 'collapsible',
                  id: 'effectAbout',
                  title: '预设说明',
                  summary: '均衡曲线与适用场景',
                  blocks: [
                    {
                      type: 'notice',
                      tone: 'info',
                      text: '每款音效对应一组六段均衡建议曲线；插件仅在隔离沙箱内保存你的选择，宿主开放 DSP 均衡接口时自动下发，未开放时不改动 App 本体音频设置。',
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
          if (!EFFECTS.some((e) => e.id === id)) return;
          await save({ activeId: id, enabled: true });
          ctx.ui.haptic('success');
          ctx.ui.toast(`已切换：${currentEffect().name}`);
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
