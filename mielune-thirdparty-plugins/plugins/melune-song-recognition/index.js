// melune-song-recognition v1.0.0 — 听歌识曲 (melune-ext/v1)
// 状态机改编自官方 melune-audio-match（MIT），第三方定制：自定义 id 避开桌面内置黑名单，
// 桌面端裁剪悬浮球 / 通知栏保活概念，保留后台采集、结果与历史；桥接不可用时面板明确降级提示。
//
// 能力依赖（宿主 ctx.audioMatch，权限挂在 kugou.api 下）：
//   startCapture / getSnapshot / stopCapture / matchPcmBase64 / notifyResult / onCaptureTick
//   （setOrbVisible / updateOrbState / onOrbAction / checkOverlayPermission 为 Android 悬浮球能力，桌面端不绑定）
//
// 状态：idle | listening | probing | matched | empty | error
// 探测阈值：3.2s / 6.4s / 10.2s / 14.5s 分段采样提交声纹匹配，最长采集 16s。

let activeCleanup = null;

module.exports = defineMelunePlugin({
  async setup(ctx) {
    activeCleanup = null;

    const PREFS_KEY = 'songRecognition.prefs.v1';
    const HISTORY_KEY = 'songRecognition.history.v1';
    const PROBE_THRESHOLDS_MS = [3200, 6400, 10200, 14500];
    const MAX_DURATION_MS = 16000;

    const isDesktop = Boolean(ctx.env && ctx.env.isDesktop);
    const matchApi = ctx.audioMatch || null;
    const apiReady = Boolean(matchApi && typeof matchApi.startCapture === 'function');

    let prefs = { backgroundMode: true, persistentOrb: false };
    let history = [];
    let phase = 'idle';
    let elapsedMs = 0;
    let level = 0;
    let errorText = '';
    let results = [];
    let sessionSeq = 0;
    let pollTimer = null;
    let probingInFlight = false;
    const firedThresholds = new Set();

    const savedPrefs = await ctx.storage.get(PREFS_KEY, null);
    if (savedPrefs && typeof savedPrefs === 'object') {
      prefs.backgroundMode = savedPrefs.backgroundMode !== false;
      prefs.persistentOrb = Boolean(
        savedPrefs.persistentOrb !== undefined ? savedPrefs.persistentOrb : savedPrefs.floatingCapsule,
      );
    }
    const savedHistory = await ctx.storage.get(HISTORY_KEY, []);
    if (Array.isArray(savedHistory)) history = savedHistory.slice(0, 30);

    function persistPrefs() {
      void ctx.storage.set(PREFS_KEY, {
        backgroundMode: prefs.backgroundMode,
        persistentOrb: prefs.persistentOrb,
      });
    }
    function persistHistory() {
      void ctx.storage.set(HISTORY_KEY, history.slice(0, 30));
    }

    function formatScore(dist) {
      const n = Number(dist);
      if (!Number.isFinite(n) || n <= 0) return '95%';
      const pct = Math.max(60, Math.min(99, Math.round(100 - n * 4)));
      return `${pct}%`;
    }
    function formatDuration(ms) {
      const sec = Math.max(0, Math.round((Number(ms) || 0) / 1000));
      if (!sec) return '';
      const m = Math.floor(sec / 60);
      const s = sec % 60;
      return `${m}:${String(s).padStart(2, '0')}`;
    }
    function toSong(item) {
      return {
        id: item.hash,
        hash: item.hash,
        hash320: item.hash320 || undefined,
        mixSongId: item.mixSongId || undefined,
        albumId: item.albumId && item.albumId !== '0' ? item.albumId : undefined,
        title: item.title,
        artist: item.artist,
        album: item.album || '',
        duration: Math.max(0, Math.round((Number(item.durationMs) || 0) / 1000)),
        coverUrl: item.coverUrl || '',
      };
    }
    function recordHistory(hit) {
      if (!hit || !hit.hash) return;
      const entry = { ...hit, matchedAt: Date.now() };
      history = [entry, ...history.filter((x) => x.hash !== hit.hash)].slice(0, 30);
      persistHistory();
    }

    function clearPoll() {
      if (pollTimer !== null) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    }

    async function stopCapture(keepStatus, skipNativeStop) {
      sessionSeq += 1;
      clearPoll();
      probingInFlight = false;
      if (!skipNativeStop && matchApi && typeof matchApi.stopCapture === 'function') {
        await matchApi.stopCapture().catch(() => {});
      }
      if (!keepStatus) {
        phase = 'idle';
        elapsedMs = 0;
        level = 0;
      }
      ctx.ui.refreshPanel();
    }

    async function runProbe(seq, isFinal) {
      if (probingInFlight || seq !== sessionSeq || !matchApi) return;
      probingInFlight = true;
      phase = 'probing';
      ctx.ui.refreshPanel();
      try {
        const fullSnap = await matchApi.getSnapshot(true);
        if (seq !== sessionSeq) return;
        if (!fullSnap || !fullSnap.pcmBase64 || fullSnap.bytesCount < 8000) {
          if (isFinal) {
            await stopCapture(true);
            phase = 'empty';
            ctx.ui.refreshPanel();
          } else {
            phase = 'listening';
            ctx.ui.refreshPanel();
          }
          return;
        }
        const hits = await matchApi.matchPcmBase64(fullSnap.pcmBase64);
        if (seq !== sessionSeq) return;
        if (Array.isArray(hits) && hits.length > 0) {
          results = hits.slice(0, 5);
          phase = 'matched';
          recordHistory(hits[0]);
          ctx.ui.haptic('success');
          if (prefs.backgroundMode && typeof matchApi.notifyResult === 'function') {
            void matchApi.notifyResult(hits[0].title, hits[0].artist);
          }
          await stopCapture(true);
          ctx.ui.toast(`识别成功：${hits[0].title}`);
          return;
        }
        if (isFinal) {
          await stopCapture(true);
          phase = 'empty';
          ctx.ui.refreshPanel();
        } else {
          phase = 'listening';
          ctx.ui.refreshPanel();
        }
      } catch (err) {
        if (seq !== sessionSeq) return;
        if (isFinal) {
          await stopCapture(true);
          phase = 'error';
          errorText = (err && err.message) || '识曲请求失败，请检查网络后重试';
          ctx.ui.refreshPanel();
        } else {
          phase = 'listening';
          ctx.ui.refreshPanel();
        }
      } finally {
        probingInFlight = false;
      }
    }

    async function handleProgressSample(seq, durationMs, micLevel, active) {
      if (seq !== sessionSeq) return;
      elapsedMs = Number(durationMs || 0);
      level = Number(micLevel || 0);
      for (const threshold of PROBE_THRESHOLDS_MS) {
        if (elapsedMs >= threshold && !firedThresholds.has(threshold) && !probingInFlight) {
          firedThresholds.add(threshold);
          const isFinal = threshold === PROBE_THRESHOLDS_MS[PROBE_THRESHOLDS_MS.length - 1];
          void runProbe(seq, isFinal);
          return;
        }
      }
      if (!active && !probingInFlight && phase !== 'matched') {
        if (elapsedMs >= 2500) {
          void runProbe(seq, true);
        } else {
          await stopCapture(true, true);
          phase = 'empty';
          ctx.ui.refreshPanel();
        }
        return;
      }
      ctx.ui.refreshPanel();
    }

    function startPollingLoop(seq) {
      clearPoll();
      pollTimer = setInterval(async () => {
        if (seq !== sessionSeq) {
          clearPoll();
          return;
        }
        const snap = matchApi ? await matchApi.getSnapshot(false).catch(() => null) : null;
        if (seq !== sessionSeq || !snap) return;
        await handleProgressSample(seq, snap.durationMs, snap.level, snap.active);
      }, 320);
    }

    async function startRecognition() {
      if (!apiReady) {
        phase = 'error';
        errorText = isDesktop
          ? '当前电脑版本未开放麦克风识曲桥接，请在手机端使用或升级主程序'
          : '当前客户端版本暂不支持听歌识曲，请升级主程序';
        ctx.ui.refreshPanel();
        return;
      }
      try {
        if (ctx.player && typeof ctx.player.isPlaying === 'function' && ctx.player.isPlaying()) {
          await ctx.player.pause().catch(() => {});
        }
        await stopCapture(true);
        const seq = ++sessionSeq;
        firedThresholds.clear();
        results = [];
        errorText = '';
        elapsedMs = 0;
        level = 0;
        phase = 'listening';
        ctx.ui.refreshPanel();

        const startRes = await matchApi.startCapture({
          maxDurationMs: MAX_DURATION_MS,
          background: prefs.backgroundMode,
          floatingCapsule: false,
        });
        if (seq !== sessionSeq) return;
        const granted = Boolean(startRes && (startRes.granted || startRes.started));
        if (!granted) {
          phase = 'error';
          errorText =
            (startRes && startRes.error) ||
            (isDesktop
              ? '当前电脑版本未开放麦克风采集，请在手机端使用或升级主程序'
              : '需要麦克风权限才能进行听歌识曲');
          ctx.ui.refreshPanel();
          return;
        }
        if (prefs.backgroundMode && startRes.backgroundActive) {
          ctx.ui.toast('已启动后台识曲，可切到其他软件播放音频');
        }
        startPollingLoop(seq);
      } catch (err) {
        // 兜底：任何启动阶段的异常都落到明确错误态，避免停留在“聆听中”假状态
        phase = 'error';
        errorText =
          (err && err.message) ||
          (isDesktop
            ? '当前电脑版本未开放麦克风采集，请在手机端使用或升级主程序'
            : '麦克风启动失败，请检查权限后重试');
        ctx.ui.refreshPanel();
      }
    }

    // Android 悬浮球动作绑定（桌面端无悬浮窗概念，跳过）
    if (!isDesktop && matchApi && typeof matchApi.onOrbAction === 'function') {
      await matchApi.onOrbAction(async (ev) => {
        if (!ev || !ev.action) return;
        if (ev.action === 'stop') {
          await stopCapture(false, true);
          return;
        }
        if (ev.action === 'play') {
          const hit = results[0] || history[0];
          if (hit && ctx.player && typeof ctx.player.playTracks === 'function') {
            await ctx.player.playTracks([toSong(hit)], 0);
            ctx.ui.toast(`正在播放：${hit.title}`);
          }
          return;
        }
        if (ev.action === 'favorite') {
          const hit = results[0] || history[0];
          if (hit && ctx.player && typeof ctx.player.favoriteTrack === 'function') {
            await ctx.player.favoriteTrack(toSong(hit));
          }
          return;
        }
        if (ev.action === 'open_app') ctx.ui.refreshPanel();
      });
    }

    if (matchApi && typeof matchApi.onCaptureTick === 'function') {
      await matchApi.onCaptureTick((ev) => {
        if (!ev) return;
        if (phase !== 'listening' && phase !== 'probing') return;
        void handleProgressSample(sessionSeq, ev.durationMs, ev.level, ev.active);
      });
    }

    ctx.registerPanel({
      getBadge() {
        if (phase === 'listening' || phase === 'probing') return { text: '识曲中', tone: 'accent' };
        if (history.length > 0) return { text: `${history.length} 首`, tone: 'muted' };
        return { text: '就绪', tone: 'muted' };
      },

      render() {
        const isActive = phase === 'listening' || phase === 'probing';
        const secText = `${Math.max(0, elapsedMs / 1000).toFixed(1)}s`;
        const heroTitle =
          phase === 'listening'
            ? '正在聆听周围声音…'
            : phase === 'probing'
              ? '正在匹配声纹特征…'
              : phase === 'matched'
                ? '已为你找到匹配歌曲'
                : phase === 'empty'
                  ? '暂未匹配到歌曲'
                  : phase === 'error'
                    ? isDesktop
                      ? '电脑暂不支持识曲'
                      : '识曲启动失败'
                    : '听歌识曲';
        const heroSub =
          phase === 'listening'
            ? isDesktop
              ? `正在通过电脑麦克风采集声音（${secText}）`
              : prefs.backgroundMode
                ? `后台识曲已就绪（${secText}），切到短视频或其他软件也能持续识别`
                : `请将手机靠近音源（${secText}）`
            : phase === 'probing'
              ? `已采集 ${secText} 音频，正在检索曲库…`
              : phase === 'error'
                ? errorText
                : phase === 'empty'
                  ? '请靠近音源或提高音量后再试一次'
                  : isDesktop
                    ? '通过电脑麦克风一键采集环境声纹并匹配曲库（系统内录回采将在后续版本支持）'
                    : '开始识曲后，将手机靠近音源；支持后台持续识曲与结果一键播放、收藏。';

        const sections = [
          {
            blocks: [
              {
                type: 'hero-banner',
                title: heroTitle,
                subtitle: heroSub,
                badge: isDesktop ? '桌面麦克风识曲' : prefs.backgroundMode ? '支持后台识曲' : '前台识曲',
                tone: isActive ? 'accent' : phase === 'matched' ? 'emerald' : 'indigo',
                primaryAction: isActive
                  ? { label: '停止识曲', action: 'stop_match', allowWhileBusy: true }
                  : { label: phase === 'matched' || phase === 'empty' ? '再次识曲' : '开始识曲', action: 'start_match' },
              },
            ],
          },
        ];

        if (isActive) {
          sections[0].blocks.push({
            type: 'progress',
            label: phase === 'probing' ? '声纹匹配进度' : '采音进度',
            current: Math.min(15, Math.round(elapsedMs / 1000)),
            total: 15,
            detail: `${secText} · 音量 ${Math.round(level * 100)}%`,
            tone: 'accent',
          });
        }

        if (results.length > 0) {
          sections.push({
            title: '本次识别结果',
            blocks: [
              {
                type: 'track-list',
                items: results.map((item, idx) => ({
                  id: `${item.hash}_${idx}`,
                  title: item.title,
                  artist: item.artist,
                  album: item.album || '',
                  coverUrl: item.coverUrl || '',
                  badge: `匹配 ${formatScore(item.dist)}`,
                  badgeTone: idx === 0 ? 'success' : 'accent',
                  durationText: formatDuration(item.durationMs),
                  action: 'play_hit',
                  payload: { index: idx, source: 'result' },
                })),
              },
            ],
          });
        }

        // 后台持续识曲开关：桌面 / 手机均保留（依赖宿主桌面采集桥接）
        const toggles = [
          {
            type: 'toggle',
            id: 'bg_match_mode',
            label: '后台持续识曲',
            sub: '识曲期间切到其他软件也能持续采音并推送结果通知',
            value: prefs.backgroundMode,
            action: 'toggle_background',
          },
        ];
        if (!isDesktop) {
          toggles.push({
            type: 'toggle',
            id: 'persistent_orb',
            label: '常驻识曲悬浮球',
            sub: '待机时吸附屏边，单击即刻识曲，结果卡支持播放与收藏',
            value: prefs.persistentOrb,
            action: 'toggle_orb',
          });
        }
        sections.push({ title: '识曲偏好', blocks: toggles });

        if (history.length > 0) {
          sections.push({
            title: '识别历史',
            blocks: [
              {
                type: 'track-list',
                items: history.slice(0, 15).map((item, idx) => ({
                  id: `hist_${item.hash}_${idx}`,
                  title: item.title,
                  artist: item.artist,
                  album: item.album || '',
                  coverUrl: item.coverUrl || '',
                  durationText: formatDuration(item.durationMs),
                  action: 'play_hit',
                  payload: { index: idx, source: 'history' },
                })),
              },
              {
                type: 'button-row',
                buttons: [{ label: '清空识别历史', variant: 'ghost', action: 'clear_history' }],
              },
            ],
          });
        }

        sections.push({
          blocks: [
            {
              type: 'notice',
              tone: 'info',
              text: '识曲通过本机麦克风采集环境声音，分段采样后提交宿主既有听曲链路匹配，不经过第三方服务器。若桌面端提示未开放麦克风采集，需宿主版本提供桌面麦克风桥接后才可在 PC 上识曲；手机端可直接使用麦克风识曲。',
            },
          ],
        });

        return { subtitle: '麦克风环境声纹识别 · 结果一键播放收藏', sections };
      },

      async onAction(action, payload) {
        if (action === 'start_match') {
          ctx.ui.haptic('medium');
          await startRecognition();
          return;
        }
        if (action === 'stop_match') {
          ctx.ui.haptic('light');
          await stopCapture(false);
          return;
        }
        if (action === 'toggle_background') {
          prefs.backgroundMode = !prefs.backgroundMode;
          persistPrefs();
          ctx.ui.haptic('selection');
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'toggle_orb') {
          prefs.persistentOrb = !prefs.persistentOrb;
          persistPrefs();
          ctx.ui.haptic('selection');
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'play_hit') {
          const src = payload && payload.source === 'history' ? history : results;
          const idx = Number((payload && payload.index) || 0);
          const hit = src[idx];
          if (!hit) return;
          ctx.ui.haptic('light');
          if (ctx.player && typeof ctx.player.playTracks === 'function') {
            await ctx.player.playTracks([toSong(hit)], 0);
            ctx.ui.toast(`正在播放：${hit.title}`);
          }
          return;
        }
        if (action === 'clear_history') {
          history = [];
          persistHistory();
          ctx.ui.haptic('light');
          ctx.ui.toast('已清空识曲历史');
          ctx.ui.refreshPanel();
        }
      },
    });

    activeCleanup = async () => {
      await stopCapture(false);
    };
  },

  async teardown() {
    if (typeof activeCleanup === 'function') {
      const fn = activeCleanup;
      activeCleanup = null;
      await fn();
    }
  },
});
