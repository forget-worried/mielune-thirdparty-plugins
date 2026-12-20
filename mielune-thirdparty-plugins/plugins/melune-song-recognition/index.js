// melune-song-recognition v1.2.5 — 听歌识曲-PC (melune-ext/v1)
// 采集通道：优先宿主原生 audioMatch 桥接；桥接未注册时退回 Web 标准直采。
// Web 直采按用户所选来源逐级尝试：立体声混音/回环输入设备（getUserMedia，免屏幕共享弹窗）→
// 整屏音频共享（getDisplayMedia，displaySurface 整屏优先并纳入系统音频回环）→ 麦克风（getUserMedia + AudioContext），
// 下采样 8kHz 单声道 16bit PCM，统一提交前端酷狗声纹匹配。
// 注：getDisplayMedia 的来源选择器为浏览器/WebView2 系统强制弹出，网页插件沙箱无法隐藏、无法预选整屏或
// 「共享系统音频」开关、也无法自动确认；需在弹窗内手动选择整屏并保留系统音频。附实时电平与静音诊断，
// 两条通道都不可用时明确降级，不伪造采集结果。
// 状态机改编自官方 melune-audio-match（MIT）。
// 「识曲偏好」新增「常驻识曲悬浮球」开关：经宿主 ctx.audioMatch 桥接（setOrbVisible / updateOrbState /
// onOrbAction / checkOverlayPermission / openOverlaySettings）控制常驻悬浮球显隐、实时状态与单击/停止/播放/收藏/
// 关闭动作，采集参数 floatingCapsule 随偏好透传。开启时若悬浮窗权限未授予，会强制拉起宿主悬浮窗权限设置
// （连续重试 openOverlaySettings 并复查权限），保留用户开启意图并监听窗口焦点 / 页面可见性 / 定时复查，
// 授权返回后自动显示悬浮球；客户端未开放悬浮球桥接时如实提示，不伪造成功。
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
    const TARGET_SAMPLE_RATE = 8000;

    // ---- 采集通道探测 ----
    const bridge = ctx.audioMatch || null;
    const bridgeReady = Boolean(bridge && typeof bridge.startCapture === 'function');
    // 匹配环节走前端酷狗引擎（不依赖原生命令），只要桥接对象上挂了 matchPcmBase64 即可复用
    const matchPcm =
      bridge && typeof bridge.matchPcmBase64 === 'function' ? bridge.matchPcmBase64.bind(bridge) : null;

    // Web 直采能力探测（防御 Node 自测 / 无浏览器全局的运行环境）
    const hasNav =
      typeof navigator !== 'undefined' &&
      navigator &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function';
    const hasDisplay =
      hasNav && typeof navigator.mediaDevices.getDisplayMedia === 'function';
    const AC =
      (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) ||
      (typeof AudioContext !== 'undefined' ? AudioContext : null);
    const webReady = Boolean(hasNav && AC && typeof btoa === 'function');

    // audioSource: 'auto'（回环输入→整屏共享→麦克风） | 'display'（仅屏幕/标签页音频） | 'mic'（仅麦克风）
    // persistentOrb: 常驻识曲悬浮球开关（待机吸附屏边，单击即刻识曲；需宿主开放悬浮球桥接）
    let prefs = { backgroundMode: true, audioSource: 'auto', persistentOrb: false };
    let orbVisible = false;
    let orbUnsub = null;
    let orbPendingPermission = false; // 用户已开启悬浮球但尚未拿到悬浮窗权限，等待授权后自动显示
    let orbPermTimer = null;
    let orbPermChecking = false;
    let orbPermFocusHandler = null;
    let orbPermVisHandler = null;
    const ORB_PERM_POLL_MS = 1500;
    const ORB_PERM_POLL_MAX = 120;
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
    let channel = 'none'; // 'bridge' | 'web' | 'none'

    // ---- Web 直采句柄与缓冲 ----
    let webStream = null;
    let webCtx = null;
    let webProcessor = null;
    let webSource = null;
    let webFloatChunks = [];
    let webFloatTotal = 0;
    let webStartTs = 0;
    let webLevel = 0;
    let webSourceLabel = '';
    let mutedMs = 0; // 连续静音累计（毫秒）

    const savedPrefs = await ctx.storage.get(PREFS_KEY, null);
    if (savedPrefs && typeof savedPrefs === 'object') {
      prefs.backgroundMode = savedPrefs.backgroundMode !== false;
      const src = String(savedPrefs.audioSource || 'auto');
      prefs.audioSource = ['auto', 'display', 'mic'].includes(src) ? src : 'auto';
      prefs.persistentOrb = Boolean(
        savedPrefs.persistentOrb !== undefined ? savedPrefs.persistentOrb : savedPrefs.floatingCapsule,
      );
    }
    const savedHistory = await ctx.storage.get(HISTORY_KEY, []);
    if (Array.isArray(savedHistory)) history = savedHistory.slice(0, 30);

    function persistPrefs() {
      void ctx.storage.set(PREFS_KEY, {
        backgroundMode: prefs.backgroundMode,
        audioSource: prefs.audioSource,
        persistentOrb: prefs.persistentOrb,
      });
    }
    function persistHistory() {
      void ctx.storage.set(HISTORY_KEY, history.slice(0, 30));
    }

    // ---- 常驻识曲悬浮球 ----
    function orbSupported() {
      return Boolean(bridge && (typeof bridge.setOrbVisible === 'function' || typeof bridge.updateOrbState === 'function'));
    }

    // 校验悬浮窗权限：宿主接口抛错时按「未知 → 不拦截」处理，由 setOrbVisible 的结果兜底
    async function checkOrbPermission() {
      if (!bridge || typeof bridge.checkOverlayPermission !== 'function') return true;
      try {
        const has = await bridge.checkOverlayPermission();
        return has !== false;
      } catch (err) {
        return true;
      }
    }

    // 强制拉起宿主悬浮窗权限设置页：连续尝试 retries 次（部分客户端首次调用会被前台窗口抢占而失败）
    async function forceOpenOrbPermission(retries = 2) {
      if (!bridge || typeof bridge.openOverlaySettings !== 'function') return false;
      for (let i = 0; i < Math.max(1, retries); i += 1) {
        try {
          const opened = await bridge.openOverlaySettings();
          if (opened !== false) return true;
        } catch (err) { /* 首次被占用时稍后重试 */ }
        if (i + 1 < retries) await new Promise((resolve) => setTimeout(resolve, 300));
      }
      return false;
    }

    // 停止等待悬浮窗授权后的自动开启
    function stopOrbPermissionWatch() {
      if (orbPermTimer) {
        clearInterval(orbPermTimer);
        orbPermTimer = null;
      }
      if (orbPermFocusHandler && typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('focus', orbPermFocusHandler);
      }
      orbPermFocusHandler = null;
      if (orbPermVisHandler && typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
        document.removeEventListener('visibilitychange', orbPermVisHandler);
      }
      orbPermVisHandler = null;
      orbPermChecking = false;
    }

    // 开启悬浮球时权限不足：保留开启意图，监听窗口焦点 / 页面可见性 + 定时复查，授权后自动显示悬浮球
    function startOrbPermissionWatch() {
      stopOrbPermissionWatch();
      if (!prefs.persistentOrb) return;
      orbPendingPermission = true;
      let attempts = 0;
      const tryGrant = async () => {
        if (!orbPendingPermission || !prefs.persistentOrb || orbPermChecking) return;
        orbPermChecking = true;
        try {
          const res = await applyOrbVisibility(true, { forcePermission: false });
          if (res.ok) {
            orbPendingPermission = false;
            stopOrbPermissionWatch();
            persistPrefs();
            ctx.ui.toast('悬浮窗权限已授权，常驻识曲悬浮球已自动开启');
            refreshUi();
          }
        } finally {
          orbPermChecking = false;
        }
      };
      if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        orbPermFocusHandler = () => { void tryGrant(); };
        window.addEventListener('focus', orbPermFocusHandler);
      }
      if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
        orbPermVisHandler = () => {
          if (!document.hidden) void tryGrant();
        };
        document.addEventListener('visibilitychange', orbPermVisHandler);
      }
      orbPermTimer = setInterval(() => {
        attempts += 1;
        if (attempts > ORB_PERM_POLL_MAX) {
          // 等待超时仍未授权：停止等待并回退开关，避免一直显示「等待授权」却无结果
          stopOrbPermissionWatch();
          if (orbPendingPermission) {
            orbPendingPermission = false;
            prefs.persistentOrb = false;
            persistPrefs();
            ctx.ui.toast('悬浮窗权限仍未授权：已停止等待，可重新开启悬浮球再次拉起权限设置');
            refreshUi();
          }
          return;
        }
        void tryGrant();
      }, ORB_PERM_POLL_MS);
      if (orbPermTimer && typeof orbPermTimer.unref === 'function') orbPermTimer.unref();
    }

    // 控制悬浮球显隐：返回 { ok, reason?, opened?, message? }；reason: 'unsupported' | 'no_permission' | 'failed'
    // show=true 且权限不足时默认强制拉起悬浮窗权限设置（forcePermission !== false），并复查是否已授权
    async function applyOrbVisibility(show, opts) {
      if (!bridge || typeof bridge.setOrbVisible !== 'function') {
        return { ok: false, reason: 'unsupported' };
      }
      const forcePermission = !(opts && opts.forcePermission === false);
      try {
        if (show) {
          let has = await checkOrbPermission();
          if (!has) {
            if (!forcePermission) return { ok: false, reason: 'no_permission', opened: false };
            const opened = await forceOpenOrbPermission(2);
            has = await checkOrbPermission();
            if (!has) return { ok: false, reason: 'no_permission', opened };
          }
        }
        const res = await bridge.setOrbVisible(show);
        if (show && res && res.hasPermission === false) {
          // 宿主报告无悬浮窗权限：强制打开权限设置；用户授权返回后由 watch 自动复查并显示
          orbVisible = false;
          const opened = forcePermission ? await forceOpenOrbPermission(2) : false;
          return { ok: false, reason: 'no_permission', opened };
        }
        if (show && res && res.ok === false) {
          // 部分客户端无权限时只返回 ok=false，不带 hasPermission：同样强制拉起权限设置一次
          orbVisible = false;
          const opened = forcePermission ? await forceOpenOrbPermission(1) : false;
          if (opened) return { ok: false, reason: 'no_permission', opened: true };
          return { ok: false, reason: 'failed' };
        }
        if (res && res.ok === false && !show) return { ok: false, reason: 'failed' };
        orbVisible = res && typeof res.visible === 'boolean' ? res.visible : show;
        if (show && orbVisible) orbPendingPermission = false;
        return { ok: true, visible: orbVisible };
      } catch (err) {
        return { ok: false, reason: 'failed', message: String((err && err.message) || err || '') };
      }
    }

    // 把当前识曲阶段 / 命中结果同步给悬浮球状态卡
    function pushOrbState() {
      if (!bridge || typeof bridge.updateOrbState !== 'function') return;
      if (!prefs.persistentOrb) return;
      const top = results[0] || null;
      const payload = { phase };
      if (top) {
        payload.title = top.title;
        payload.artist = top.artist;
        payload.hash = top.hash;
        payload.durationMs = top.durationMs;
      }
      if (phase === 'error' && errorText) payload.message = errorText;
      if (phase === 'empty') payload.message = '暂未匹配到歌曲';
      try {
        void Promise.resolve(bridge.updateOrbState(payload)).catch(() => {});
      } catch (err) { /* ignore */ }
    }

    function refreshUi() {
      pushOrbState();
      if (ctx.ui && typeof ctx.ui.refreshPanel === 'function') ctx.ui.refreshPanel.call(ctx.ui);
    }

    // 绑定悬浮球动作：单击开始 / 停止 / 播放 / 收藏 / 关闭悬浮球 / 回到面板
    async function bindOrbActions() {
      if (!bridge || typeof bridge.onOrbAction !== 'function') return;
      try {
        const unsub = await bridge.onOrbAction(async (ev) => {
          if (!ev || !ev.action) return;
          if (ev.action === 'start') {
            await startRecognition();
            return;
          }
          if (ev.action === 'stop') {
            await stopCapture(false, true);
            return;
          }
          if (ev.action === 'play') {
            const hit = (ev.hash && (results.find((r) => r.hash === ev.hash) || history.find((h) => h.hash === ev.hash))) || results[0] || history[0];
            if (hit && ctx.player && typeof ctx.player.playTracks === 'function') {
              await ctx.player.playTracks([toSong(hit)], 0);
              ctx.ui.toast(`正在播放：${hit.title}`);
            }
            return;
          }
          if (ev.action === 'favorite') {
            const hit = (ev.hash && (results.find((r) => r.hash === ev.hash) || history.find((h) => h.hash === ev.hash))) || results[0] || history[0];
            if (hit && ctx.player && typeof ctx.player.favoriteTrack === 'function') {
              await ctx.player.favoriteTrack(toSong(hit));
              ctx.ui.toast(`已收藏：${hit.title}`);
            }
            return;
          }
          if (ev.action === 'dismiss') {
            prefs.persistentOrb = false;
            orbPendingPermission = false;
            stopOrbPermissionWatch();
            persistPrefs();
            if (bridge && typeof bridge.setOrbVisible === 'function') {
              await bridge.setOrbVisible(false).catch(() => {});
            }
            orbVisible = false;
            ctx.ui.toast('已关闭常驻识曲悬浮球');
            refreshUi();
            return;
          }
          if (ev.action === 'open_app') refreshUi();
        });
        if (typeof unsub === 'function') orbUnsub = unsub;
      } catch (err) {
        ctx.log('warn', `绑定识曲悬浮球动作失败：${String((err && err.message) || err)}`);
      }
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

    // ---- 音频格式转换：Float32 多声道混叠 → 下采样 8kHz → Int16 小端 PCM ----
    function downsampleToPcm16(float32, srcRate, dstRate) {
      const ratio = srcRate > 0 ? srcRate / dstRate : 1;
      const outLen = Math.max(0, Math.floor(float32.length / ratio));
      const pcm = new Int16Array(outLen);
      for (let i = 0; i < outLen; i += 1) {
        const idx = Math.floor(i * ratio);
        let s = float32[Math.min(idx, float32.length - 1)] || 0;
        s = Math.max(-1, Math.min(1, s));
        pcm[i] = s < 0 ? Math.round(s * 32768) : Math.round(s * 32767);
      }
      return pcm;
    }
    function pcm16ToBase64(pcm) {
      const bytes = new Uint8Array(pcm.length * 2);
      for (let i = 0; i < pcm.length; i += 1) {
        const v = pcm[i];
        bytes[i * 2] = v & 0xff;
        bytes[i * 2 + 1] = (v >> 8) & 0xff;
      }
      let bin = '';
      const CHUNK = 0x8000;
      for (let i = 0; i < bytes.length; i += CHUNK) {
        bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
      }
      return btoa(bin);
    }

    function webResetBuffer() {
      webFloatChunks = [];
      webFloatTotal = 0;
      webLevel = 0;
      mutedMs = 0;
      webSourceLabel = '';
    }

    // ---- 三路 Web 采集源：屏幕音频回环 / 立体声混音回环输入 / 麦克风 ----
    async function openDisplayStream() {
      if (!hasDisplay) throw new Error('当前环境不支持屏幕/标签页音频共享');
      // displaySurface: monitor —— 提示浏览器优先共享整个屏幕；systemAudio: include —— 请求纳入系统音频回环轨道。
      // 注：浏览器原生选择器为系统强制弹出，网页沙箱无法去除、无法预选整屏、也无法代勾「共享系统音频」开关；
      // 弹出后请手动选择「整个屏幕」，并把底部「共享时包含系统音频」开关打开，再点「共享」。
      if (ctx.ui && typeof ctx.ui.toast === 'function') {
        ctx.ui.toast('请在共享弹窗打开「共享时包含系统音频」，再点共享');
      }
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface: 'monitor' },
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
        systemAudio: 'include',
      });
      const audioTracks = stream.getAudioTracks();
      if (!audioTracks || !audioTracks.length) {
        // 共享窗口/标签页时未勾选「共享系统音频」：清理轨道并抛出，便于上层回退
        stream.getTracks().forEach((t) => t.stop());
        throw new Error('共享时未打开「共享时包含系统音频」，未拿到音频轨道');
      }
      // 只保留音频轨，停止视频轨以降低占用
      stream.getVideoTracks().forEach((t) => t.stop());
      const label = audioTracks[0].label || '屏幕';
      return { stream, label: `屏幕音频 · ${label}` };
    }

    async function openLoopbackStream() {
      let devices = [];
      try {
        devices = await navigator.mediaDevices.enumerateDevices();
      } catch {
        devices = [];
      }
      const input = devices.filter((d) => d && d.kind === 'audioinput');
      const loopback = input.find((d) =>
        /混音|立体声|stereo\s*mix|loopback|what u hear|线路输入|line\s*in|回放|回环/i.test(d.label || ''),
      );
      if (!loopback) return null;
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: loopback.deviceId ? { exact: loopback.deviceId } : undefined,
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          channelCount: 1,
        },
        video: false,
      });
      return { stream, label: `回环输入 · ${loopback.label || '立体声混音'}` };
    }

    async function openMicStream() {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
        video: false,
      });
      const track = stream.getAudioTracks()[0];
      return { stream, label: `麦克风 · ${track ? track.label : '默认麦克风'}` };
    }

    async function webStartCapture() {
      let opened = null;
      const src = prefs.audioSource;
      if (src === 'mic') {
        opened = await openMicStream();
      } else if (src === 'display') {
        opened = await openDisplayStream();
      } else {
        // auto：回环输入设备（立体声混音/回环，免屏幕共享弹窗）→ 整屏音频共享（getDisplayMedia）→ 麦克风，逐级尝试
        const attempts = [openLoopbackStream, openDisplayStream, openMicStream];
        let lastErr = null;
        for (const fn of attempts) {
          try {
            opened = await fn();
            if (opened) break;
          } catch (e) {
            lastErr = e;
          }
        }
        if (!opened) throw lastErr || new Error('未取得可用音频输入');
      }

      webStream = opened.stream;
      webSourceLabel = opened.label;
      webCtx = new AC();
      webSource = webCtx.createMediaStreamSource(webStream);
      webProcessor = webCtx.createScriptProcessor(4096, 1, 1);
      webProcessor.onaudioprocess = (ev) => {
        const data = ev.inputBuffer.getChannelData(0);
        webFloatChunks.push(new Float32Array(data));
        webFloatTotal += data.length;
        let sum = 0;
        for (let i = 0; i < data.length; i += 8) {
          const v = data[i];
          sum += v * v;
        }
        webLevel = Math.min(1, Math.sqrt(sum / Math.max(1, data.length / 8)));
      };
      webSource.connect(webProcessor);
      webProcessor.connect(webCtx.destination);
      webStartTs = Date.now();
      mutedMs = 0;
    }

    function webStopCapture() {
      try { webProcessor && webProcessor.disconnect(); } catch { /* noop */ }
      try { webSource && webSource.disconnect(); } catch { /* noop */ }
      try { webCtx && void webCtx.close(); } catch { /* noop */ }
      if (webStream) {
        webStream.getTracks().forEach((t) => t.stop());
      }
      webStream = null;
      webCtx = null;
      webProcessor = null;
      webSource = null;
      webResetBuffer();
    }
    function webSnapshot() {
      if (!webFloatTotal) return { pcmBase64: '', bytesCount: 0, level: webLevel };
      const merged = new Float32Array(webFloatTotal);
      let off = 0;
      for (const c of webFloatChunks) {
        merged.set(c, off);
        off += c.length;
      }
      const srcRate = webCtx && webCtx.sampleRate ? webCtx.sampleRate : TARGET_SAMPLE_RATE;
      const pcm = downsampleToPcm16(merged, srcRate, TARGET_SAMPLE_RATE);
      return { pcmBase64: pcm16ToBase64(pcm), bytesCount: pcm.length * 2, level: webLevel };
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
      if (channel === 'bridge' && !skipNativeStop && bridge && typeof bridge.stopCapture === 'function') {
        await bridge.stopCapture().catch(() => {});
      } else if (channel === 'web') {
        webStopCapture();
      }
      if (!keepStatus) {
        phase = 'idle';
        elapsedMs = 0;
        level = 0;
      }
      refreshUi();
    }

    async function submitMatch(seq, isFinal, pcmBase64, bytesCount) {
      if (probingInFlight || seq !== sessionSeq || !matchPcm) return;
      probingInFlight = true;
      phase = 'probing';
      refreshUi();
      try {
        if (!pcmBase64 || bytesCount < 8000) {
          if (isFinal) {
            await stopCapture(true);
            phase = 'empty';
            refreshUi();
          } else {
            phase = 'listening';
            refreshUi();
          }
          return;
        }
        const hits = await matchPcm(pcmBase64);
        if (seq !== sessionSeq) return;
        if (Array.isArray(hits) && hits.length > 0) {
          results = hits.slice(0, 5);
          phase = 'matched';
          recordHistory(hits[0]);
          ctx.ui.haptic('success');
          if (prefs.backgroundMode && bridge && typeof bridge.notifyResult === 'function') {
            void bridge.notifyResult(hits[0].title, hits[0].artist);
          }
          await stopCapture(true);
          ctx.ui.toast(`识别成功：${hits[0].title}`);
          return;
        }
        if (isFinal) {
          await stopCapture(true);
          phase = 'empty';
          refreshUi();
        } else {
          phase = 'listening';
          refreshUi();
        }
      } catch (err) {
        if (seq !== sessionSeq) return;
        if (isFinal) {
          await stopCapture(true);
          phase = 'error';
          errorText = (err && err.message) || '识曲请求失败，请检查网络后重试';
          refreshUi();
        } else {
          phase = 'listening';
          refreshUi();
        }
      } finally {
        probingInFlight = false;
      }
    }

    function handleProgressSample(seq, durationMs, micLevel, active, pcmBase64, bytesCount) {
      if (seq !== sessionSeq) return;
      elapsedMs = Number(durationMs || 0);
      level = Number(micLevel || 0);
      for (const threshold of PROBE_THRESHOLDS_MS) {
        if (elapsedMs >= threshold && !firedThresholds.has(threshold) && !probingInFlight) {
          firedThresholds.add(threshold);
          const isFinal = threshold === PROBE_THRESHOLDS_MS[PROBE_THRESHOLDS_MS.length - 1];
          void submitMatch(seq, isFinal, pcmBase64, bytesCount);
          return;
        }
      }
      if (!active && !probingInFlight && phase !== 'matched') {
        if (elapsedMs >= 2500) {
          void submitMatch(seq, true, pcmBase64, bytesCount);
        } else {
          stopCapture(true, true);
          phase = 'empty';
          refreshUi();
        }
        return;
      }
      refreshUi();
    }

    function startPollingLoop(seq) {
      clearPoll();
      pollTimer = setInterval(async () => {
        if (seq !== sessionSeq) {
          clearPoll();
          return;
        }
        if (channel === 'bridge') {
          const snap = bridge ? await bridge.getSnapshot(false).catch(() => null) : null;
          if (seq !== sessionSeq || !snap) return;
          const full = bridge && typeof bridge.getSnapshot === 'function'
            ? await bridge.getSnapshot(true).catch(() => null)
            : null;
          handleProgressSample(
            seq,
            snap.durationMs,
            snap.level,
            snap.active,
            full ? full.pcmBase64 : '',
            full ? full.bytesCount : 0,
          );
        } else if (channel === 'web') {
          const snap = webSnapshot();
          if (snap.level < 0.01) {
            mutedMs += 320;
          } else {
            mutedMs = 0;
          }
          const active = webFloatTotal > 0;
          handleProgressSample(
            seq,
            Date.now() - webStartTs,
            snap.level,
            active,
            snap.pcmBase64,
            snap.bytesCount,
          );
        }
      }, 320);
    }

    async function startRecognition() {
      // 选择采集通道：原生桥接优先，其次 Web 直采，都不可用则降级
      if (bridgeReady) {
        channel = 'bridge';
      } else if (webReady && matchPcm) {
        channel = 'web';
      } else {
        channel = 'none';
        phase = 'error';
        errorText = '当前环境未开放音频采集（原生桥接与浏览器录音/屏幕共享均不可用），请升级主程序后重试';
        refreshUi();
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
        refreshUi();

        if (channel === 'bridge') {
          const startRes = await bridge.startCapture({
            maxDurationMs: MAX_DURATION_MS,
            background: prefs.backgroundMode,
            floatingCapsule: prefs.persistentOrb,
          });
          if (seq !== sessionSeq) return;
          const granted = Boolean(startRes && (startRes.granted || startRes.started));
          if (!granted) {
            // 原生桥接启动被拒：尝试退回 Web 直采
            if (webReady && matchPcm) {
              channel = 'web';
            } else {
              phase = 'error';
              errorText = (startRes && startRes.error) || '电脑音频未被授权，或主程序未开放桌面采集桥接';
              refreshUi();
              return;
            }
          } else if (prefs.backgroundMode && startRes.backgroundActive) {
            ctx.ui.toast('已启动后台识曲，可切到其他软件播放音频');
          }
        }

        if (channel === 'web') {
          try {
            await webStartCapture();
            if (seq !== sessionSeq) return;
          } catch (err) {
            phase = 'error';
            errorText = `音频采集启动失败：${(err && err.message) || '浏览器未授予录音/屏幕共享权限'}`;
            refreshUi();
            return;
          }
        }

        startPollingLoop(seq);
      } catch (err) {
        phase = 'error';
        errorText = (err && err.message) || '音频采集启动失败：当前环境未开放音频输入';
        refreshUi();
      }
    }

    if (bridge && typeof bridge.onCaptureTick === 'function') {
      await bridge.onCaptureTick((ev) => {
        if (!ev) return;
        if (phase !== 'listening' && phase !== 'probing') return;
        void handleProgressSample(sessionSeq, ev.durationMs, ev.level, ev.active, '', 0);
      });
    }

    // 绑定常驻识曲悬浮球动作（单击识曲 / 停止 / 播放 / 收藏 / 关闭悬浮球）
    await bindOrbActions();

    ctx.registerPanel({
      getBadge() {
        if (phase === 'listening' || phase === 'probing') return { text: '识曲中', tone: 'accent' };
        if (history.length > 0) return { text: `${history.length} 首`, tone: 'muted' };
        return { text: '就绪', tone: 'muted' };
      },

      render() {
        const isActive = phase === 'listening' || phase === 'probing';
        const secText = `${Math.max(0, elapsedMs / 1000).toFixed(1)}s`;
        const channelLabel =
          channel === 'bridge'
            ? '原生桥接采集'
            : channel === 'web'
              ? `浏览器采集 · ${webSourceLabel || '未选定来源'}`
              : '';
        const heroTitle =
          phase === 'listening'
            ? '正在聆听播放中的歌曲…'
            : phase === 'probing'
              ? '正在匹配声纹特征…'
              : phase === 'matched'
                ? '已为你找到匹配歌曲'
                : phase === 'empty'
                  ? '暂未匹配到歌曲'
                  : phase === 'error'
                    ? '电脑暂不支持识曲'
                    : '听歌识曲';
        const heroSub =
          phase === 'listening'
            ? `正在通过${channelLabel}采集声音（${secText}）`
            : phase === 'probing'
              ? `已采集 ${secText} 音频，正在检索曲库…`
              : phase === 'error'
                ? errorText
                : phase === 'empty'
                  ? '请确认音源正在播放、音量充足后再试一次'
                  : '采集播放声纹，分段采样后提交酷狗声纹匹配，命中结果一键播放 / 收藏';

        const sections = [
          {
            blocks: [
              {
                type: 'hero-banner',
                title: heroTitle,
                subtitle: heroSub,
                badge: channelLabel || '桌面识曲',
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

        // 静音诊断：采集已超过 4s 且持续静音，提示音源/共享方式问题
        if (isActive && elapsedMs > 4000 && mutedMs > 2000) {
          sections[0].blocks.push({
            type: 'notice',
            tone: 'rose',
            text: '当前采集到的声音很轻或为静音：识别电脑播放的歌曲时，请在共享弹窗选择「整个屏幕」并打开「共享时包含系统音频」；若使用麦克风，请确认扬声器外放且麦克风未被静音。',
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

        // 采集来源选择 + 后台持续识曲开关
        sections.push({
          title: '识曲偏好',
          blocks: [
            {
              type: 'segmented',
              id: 'audioSource',
              value: prefs.audioSource,
              action: 'switch_source',
              size: 'sm',
              options: [
                { id: 'auto', label: '自动选择' },
                { id: 'display', label: '屏幕音频' },
                { id: 'mic', label: '麦克风' },
              ],
            },
            {
              type: 'toggle',
              id: 'bg_match_mode',
              label: '后台持续识曲',
              sub: '识曲期间切到其他软件也能持续采音并推送结果通知',
              value: prefs.backgroundMode,
              action: 'toggle_background',
            },
            {
              type: 'toggle',
              id: 'persistent_orb',
              label: '常驻识曲悬浮球',
              sub: !orbSupported()
                ? '当前客户端未开放悬浮球桥接：可先打开记录偏好，升级主程序或宿主开放悬浮球后自动生效'
                : orbPendingPermission
                  ? '正在等待悬浮窗授权：已强制打开系统悬浮窗权限设置，授权后自动显示悬浮球'
                  : '待机时吸附屏边，单击即刻识曲，结果卡支持播放与收藏；开启时自动拉起悬浮窗权限，识曲中实时显示采样与匹配状态',
              value: prefs.persistentOrb,
              action: 'toggle_orb',
            },
          ],
        });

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
              text: '本插件仅适配电脑端。采集来源：「自动选择」依次尝试立体声混音回环输入（免屏幕共享弹窗）、整屏音频共享与麦克风；「屏幕音频」通过 getDisplayMedia 优先共享整个屏幕并纳入系统音频回环来捕捉播放声（浏览器/WebView2 原生选择器为系统强制弹出，插件无法隐藏或预选，需在弹窗内选择整屏并保留「共享时包含系统音频」）；「麦克风」仅收录环境外放声音。采集后下采样为 8kHz 单声道 16bit PCM 提交酷狗声纹匹配。若当前 WebView 环境未授予对应权限，面板会明确提示暂不支持，不会伪造采集结果。',
            },
          ],
        });

        return { subtitle: '播放声纹识别 · 结果一键播放收藏', sections };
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
        if (action === 'switch_source') {
          const src = String((payload && payload.value) || (payload && payload.id) || 'auto');
          prefs.audioSource = ['auto', 'display', 'mic'].includes(src) ? src : 'auto';
          persistPrefs();
          ctx.ui.haptic('selection');
          refreshUi();
          return;
        }
        if (action === 'toggle_background') {
          prefs.backgroundMode = !prefs.backgroundMode;
          persistPrefs();
          ctx.ui.haptic('selection');
          refreshUi();
          return;
        }
        if (action === 'toggle_orb') {
          const want = !prefs.persistentOrb;
          ctx.ui.haptic('selection');
          if (!want) {
            prefs.persistentOrb = false;
            orbPendingPermission = false;
            stopOrbPermissionWatch();
            persistPrefs();
            await applyOrbVisibility(false, { forcePermission: false });
            ctx.ui.toast('已关闭常驻识曲悬浮球');
            refreshUi();
            return;
          }
          if (!orbSupported()) {
            // 宿主未开放悬浮球桥接：记录偏好，宿主升级开放后自动生效，不伪造已显示
            prefs.persistentOrb = true;
            persistPrefs();
            ctx.ui.toast('已记录偏好：当前客户端未开放悬浮球能力，升级主程序后自动生效');
            refreshUi();
            return;
          }
          // 先记下用户开启意图：若权限不足，强制拉起权限设置并在授权后自动开启
          prefs.persistentOrb = true;
          persistPrefs();
          const res = await applyOrbVisibility(true);
          if (res.ok) {
            orbPendingPermission = false;
            stopOrbPermissionWatch();
            ctx.ui.toast('已开启常驻识曲悬浮球');
          } else if (res.reason === 'unsupported') {
            prefs.persistentOrb = true;
            persistPrefs();
            ctx.ui.toast('已记录偏好：当前客户端未开放悬浮球能力，升级主程序后自动生效');
          } else if (res.reason === 'no_permission') {
            // 权限未授予：强制打开了悬浮窗权限设置，保持开启意图并等待授权返回后自动显示悬浮球
            startOrbPermissionWatch();
            ctx.ui.toast(
              res.opened
                ? '已强制打开悬浮窗权限设置：请在系统设置中允许显示悬浮窗，授权后自动开启悬浮球'
                : '已强制请求悬浮窗权限：当前客户端未返回可打开的权限页，请到系统设置允许显示悬浮窗，授权后自动开启悬浮球',
            );
          } else {
            prefs.persistentOrb = false;
            orbPendingPermission = false;
            stopOrbPermissionWatch();
            persistPrefs();
            ctx.ui.toast(`开启常驻识曲悬浮球失败${res.message ? `：${res.message}` : ''}`);
          }
          refreshUi();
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
          refreshUi();
        }
      },
    });

    // 恢复上次保存的悬浮球偏好（静默：不弹成功提示；权限不足时进入等待授权状态，授权后自动显示）
    if (prefs.persistentOrb) {
      const restored = await applyOrbVisibility(true, { forcePermission: false });
      if (!restored.ok) {
        ctx.log('warn', `恢复常驻识曲悬浮球失败（${restored.reason || '未知原因'}）`);
        if (restored.reason === 'no_permission') startOrbPermissionWatch();
      }
    }

    activeCleanup = async () => {
      await stopCapture(false);
      stopOrbPermissionWatch();
      orbPendingPermission = false;
      try {
        if (bridge && typeof bridge.setOrbVisible === 'function') await bridge.setOrbVisible(false);
      } catch (err) { /* ignore */ }
      orbVisible = false;
      if (typeof orbUnsub === 'function') {
        try { orbUnsub(); } catch (err) { /* ignore */ }
        orbUnsub = null;
      }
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
