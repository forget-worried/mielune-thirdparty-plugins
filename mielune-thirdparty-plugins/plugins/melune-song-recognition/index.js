// melune-song-recognition v1.2.7 — 听歌识曲-PC (melune-ext/v1)
// 采集通道：优先宿主原生 audioMatch 桥接；桥接未注册时退回 Web 标准直采。
// Web 直采按用户所选来源逐级尝试：立体声混音/回环输入设备（getUserMedia，免屏幕共享弹窗）→
// 整屏音频共享（getDisplayMedia，displaySurface 整屏优先并纳入系统音频回环）→ 麦克风（getUserMedia + AudioContext），
// 下采样 8kHz 单声道 16bit PCM，统一提交前端酷狗声纹匹配。
// 注：getDisplayMedia 的来源选择器为浏览器/WebView2 系统强制弹出，网页插件沙箱无法隐藏、无法预选整屏或
// 「共享系统音频」开关、也无法自动确认；需在弹窗内手动选择整屏并保留系统音频。附实时电平、采集诊断与静音诊断，
// 权限被拒 / 设备占用 / 音频流中断时给出可执行的修复提示，不伪造采集结果。
// v1.2.7：识别结果手动纠错（搜索候选替换）、历史增强（导出 / 复制 / 单条删除 / 收藏 / 通道与置信度）、采集状态诊断。
// 状态机改编自官方 melune-audio-match（MIT）。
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
    const matchPcm =
      bridge && typeof bridge.matchPcmBase64 === 'function' ? bridge.matchPcmBase64.bind(bridge) : null;

    const hasNav =
      typeof navigator !== 'undefined' &&
      navigator &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function';
    const hasDisplay = hasNav && typeof navigator.mediaDevices.getDisplayMedia === 'function';
    const AC =
      (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) ||
      (typeof AudioContext !== 'undefined' ? AudioContext : null);
    const webReady = Boolean(hasNav && AC && typeof btoa === 'function');

    // audioSource: 'auto'（回环输入→整屏共享→麦克风） | 'display'（仅屏幕/标签页音频） | 'mic'（仅麦克风）
    let prefs = { backgroundMode: true, audioSource: 'auto' };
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
    let captureKind = 'none'; // 'bridge' | 'display' | 'loopback' | 'mic' | 'none'
    let lastCaptureEvent = '';
    let diagnosticHint = '';
    let lowConfidence = false;

    // 手动纠错：把识别错的曲目从搜索结果里替换成正确歌曲
    let correction = null; // { index, query, loading, candidates, error }
    let correctionSeq = 0;

    // 历史选中项（用于单条播放 / 收藏 / 复制 / 删除）
    let selectedHistoryIndex = -1;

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
    let mutedMs = 0;

    const savedPrefs = await ctx.storage.get(PREFS_KEY, null);
    if (savedPrefs && typeof savedPrefs === 'object') {
      prefs.backgroundMode = savedPrefs.backgroundMode !== false;
      const src = String(savedPrefs.audioSource || 'auto');
      prefs.audioSource = ['auto', 'display', 'mic'].includes(src) ? src : 'auto';
    }
    const savedHistory = await ctx.storage.get(HISTORY_KEY, []);
    if (Array.isArray(savedHistory)) history = savedHistory.slice(0, 30);

    function persistPrefs() {
      void ctx.storage.set(PREFS_KEY, {
        backgroundMode: prefs.backgroundMode,
        audioSource: prefs.audioSource,
      });
    }
    function persistHistory() {
      void ctx.storage.set(HISTORY_KEY, history.slice(0, 30));
    }

    function refreshUi() {
      if (ctx.ui && typeof ctx.ui.refreshPanel === 'function') ctx.ui.refreshPanel.call(ctx.ui);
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
    function formatDateTime(ts) {
      const n = Number(ts) || 0;
      if (n <= 0) return '—';
      try {
        const d = new Date(n);
        const p = (x) => String(x).padStart(2, '0');
        return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
      } catch (err) {
        return '—';
      }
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
    function candidateFromSearch(song) {
      return {
        hash: String(song.hash || song.id || ''),
        hash320: song.hash320 || undefined,
        mixSongId: song.mixSongId || undefined,
        albumId: song.albumId || undefined,
        title: String(song.title || song.name || ''),
        artist: String(song.artist || ''),
        album: String(song.album || ''),
        durationMs: Math.max(0, Math.round((Number(song.durationMs) || Number(song.duration || 0) * 1000) || 0)),
        coverUrl: String(song.coverUrl || ''),
      };
    }

    function captureChannelName() {
      if (captureKind === 'bridge') return '宿主桥接采集';
      if (captureKind === 'display') return '屏幕音频回环';
      if (captureKind === 'loopback') return '立体声混音回环';
      if (captureKind === 'mic') return '麦克风采集';
      return '尚未启动';
    }
    function captureDeviceName() {
      if (captureKind === 'bridge') return '宿主原生采集桥接';
      if (webSourceLabel) return webSourceLabel;
      if (phase === 'idle') {
        if (prefs.audioSource === 'display') return '屏幕 / 系统音频';
        if (prefs.audioSource === 'mic') return '默认麦克风';
        return '自动选择（回环优先）';
      }
      return '未取得设备';
    }
    function capturePermissionText() {
      if (phase === 'listening' || phase === 'probing' || phase === 'matched') return '已授权';
      if (!isActivePhase() && phase === 'idle') return '未开始';
      if (diagnosticHint.includes('权限')) return '权限被拒绝';
      if (diagnosticHint.includes('占用')) return '设备被占用';
      if (diagnosticHint.includes('中断')) return '音频流中断';
      return '受限 / 异常';
    }
    function isActivePhase() {
      return phase === 'listening' || phase === 'probing';
    }

    function explainCaptureError(err) {
      const e = err || {};
      const name = String(e.name || '');
      const msg = String(e.message || e || '');
      if (/NotAllowed|Permission|Denied/i.test(name) || /权限|denied|not allowed/i.test(msg)) {
        return '权限被拒绝：请在系统「隐私与安全 → 麦克风 / 屏幕录制」里允许本应用，再点开始识曲；使用屏幕音频时请在共享弹窗选择「整个屏幕」并勾选「共享时包含系统音频」。';
      }
      if (/NotFound|DevicesNotFound/i.test(name)) {
        return '未找到可用音频设备：请确认扬声器 / 麦克风已连接，并在系统声音设置中启用后重试。';
      }
      if (/NotReadable|TrackStart|CouldNotStart/i.test(name)) {
        return '设备被占用或无法读取：请关闭正在独占麦克风 / 声卡的软件（会议、录音、直播软件）后，再点开始识曲重试。';
      }
      if (/Abort/i.test(name)) {
        return '采集被中断：请重新点击开始识曲；如使用屏幕音频，请重新选择整屏并保留系统音频。';
      }
      if (/音频流|interrupted|ended/i.test(msg)) {
        return '音频流已中断：请重新点击开始识曲，或把采集来源切成「麦克风」后重试。';
      }
      return `采集失败：${msg || '未知原因'}。可切换采集来源（自动选择 / 屏幕音频 / 麦克风）后重试，或确认系统已允许本应用录音。`;
    }

    function recordHistory(hit, meta) {
      if (!hit || !hit.hash) return null;
      const prev = history.find((x) => x.hash === hit.hash);
      const entry = {
        ...hit,
        matchedAt: Date.now(),
        channel: captureChannelName(),
        audioSource: captureDeviceName(),
        confidence: typeof hit.dist === 'number' ? formatScore(hit.dist) : (hit.confidence || '—'),
        favorited: prev ? Boolean(prev.favorited) : false,
        corrected: Boolean(meta && meta.corrected),
        originalTitle: (meta && meta.originalTitle) || '',
      };
      history = [entry, ...history.filter((x) => x.hash !== hit.hash)].slice(0, 30);
      persistHistory();
      return entry;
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
    }

    // ---- 三路 Web 采集源：屏幕音频回环 / 立体声混音回环输入 / 麦克风 ----
    async function openDisplayStream() {
      if (!hasDisplay) throw new Error('当前环境不支持屏幕/标签页音频共享');
      // displaySurface: monitor —— 提示浏览器优先共享整个屏幕；systemAudio: include —— 请求纳入系统音频回环轨道。
      if (ctx.ui && typeof ctx.ui.toast === 'function') {
        ctx.ui.toast('请在共享弹窗打开「共享时包含系统音频」，再点共享');
      }
      let stream;
      try {
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: { displaySurface: 'monitor' },
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
          systemAudio: 'include',
        });
      } catch (err) {
        throw err;
      }
      const audioTracks = stream.getAudioTracks();
      if (!audioTracks || !audioTracks.length) {
        stream.getTracks().forEach((t) => t.stop());
        const err = new Error('共享时未打开「共享时包含系统音频」，未拿到音频轨道');
        err.name = 'NotAllowedError';
        throw err;
      }
      stream.getVideoTracks().forEach((t) => t.stop());
      const label = audioTracks[0].label || '系统音频';
      return { stream, label: `屏幕音频 · ${label}`, kind: 'display' };
    }

    async function openLoopbackStream() {
      let devices = [];
      try {
        devices = await navigator.mediaDevices.enumerateDevices();
      } catch (err) {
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
      return { stream, label: `回环输入 · ${loopback.label || '立体声混音'}`, kind: 'loopback' };
    }

    async function openMicStream() {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
        video: false,
      });
      const track = stream.getAudioTracks()[0];
      return { stream, label: `麦克风 · ${track ? track.label : '默认麦克风'}`, kind: 'mic' };
    }

    function bindStreamEnded(stream, seq) {
      try {
        const tracks = stream && typeof stream.getAudioTracks === 'function' ? stream.getAudioTracks() : [];
        tracks.forEach((t) => {
          if (t && typeof t.addEventListener === 'function') {
            t.addEventListener('ended', () => {
              if (seq !== sessionSeq) return;
              if (!isActivePhase()) return;
              phase = 'error';
              errorText = '音频流已中断：请重新选择共享窗口并打开系统音频，或切换为麦克风后重试';
              diagnosticHint = explainCaptureError({ message: '音频流已中断' });
              lastCaptureEvent = '音频流中断';
              void stopCapture(true);
              refreshUi();
            });
          }
        });
      } catch (err) { /* ignore */ }
    }

    async function webStartCapture(seq) {
      let opened = null;
      const src = prefs.audioSource;
      if (src === 'mic') {
        opened = await openMicStream();
      } else if (src === 'display') {
        opened = await openDisplayStream();
      } else {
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
      captureKind = opened.kind || 'mic';
      lastCaptureEvent = `已打开${captureChannelName()}`;
      bindStreamEnded(webStream, seq);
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
      try { webProcessor && webProcessor.disconnect(); } catch (err) { /* noop */ }
      try { webSource && webSource.disconnect(); } catch (err) { /* noop */ }
      try { webCtx && void webCtx.close(); } catch (err) { /* noop */ }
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
            lastCaptureEvent = '采样结束但未取得有效音频';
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
          lowConfidence = Boolean(hits[0] && Number(hits[0].dist) > 12);
          recordHistory(hits[0]);
          lastCaptureEvent = `识别成功（${captureChannelName()}）`;
          diagnosticHint = '';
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
          lastCaptureEvent = '采样完成但未匹配到歌曲';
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
          diagnosticHint = '声纹匹配请求失败：请检查网络连接后重试；如多次失败，可切换采集来源或稍后再试。';
          lastCaptureEvent = '声纹匹配失败';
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
      diagnosticHint = '';
      lowConfidence = false;
      correction = null;

      if (bridgeReady) {
        channel = 'bridge';
      } else if (webReady && matchPcm) {
        channel = 'web';
      } else {
        channel = 'none';
        captureKind = 'none';
        phase = 'error';
        errorText = '当前环境未开放音频采集（原生桥接与浏览器录音/屏幕共享均不可用），请升级主程序后重试';
        diagnosticHint = explainCaptureError({ message: '未开放音频采集' });
        lastCaptureEvent = '没有可用采集通道';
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
        captureKind = channel === 'bridge' ? 'bridge' : 'none';
        lastCaptureEvent = channel === 'bridge' ? '启动宿主桥接采集' : '申请音频采集权限';
        refreshUi();

        if (channel === 'bridge') {
          let startRes = null;
          try {
            startRes = await bridge.startCapture({
              maxDurationMs: MAX_DURATION_MS,
              background: prefs.backgroundMode,
            });
          } catch (err) {
            startRes = { granted: false, error: (err && err.message) || '宿主采集启动异常' };
          }
          if (seq !== sessionSeq) return;
          const granted = Boolean(startRes && (startRes.granted || startRes.started));
          if (!granted) {
            if (webReady && matchPcm) {
              channel = 'web';
              captureKind = 'none';
              lastCaptureEvent = '宿主桥接未授权，改用浏览器采集';
              diagnosticHint = explainCaptureError({ message: (startRes && startRes.error) || '宿主桥接未授权' });
            } else {
              phase = 'error';
              errorText = (startRes && startRes.error) || '电脑音频未被授权，或主程序未开放桌面采集桥接';
              diagnosticHint = explainCaptureError({ message: errorText });
              lastCaptureEvent = '宿主桥接未授权';
              refreshUi();
              return;
            }
          } else {
            captureKind = 'bridge';
            lastCaptureEvent = '宿主桥接已启动';
            diagnosticHint = '';
            if (prefs.backgroundMode && startRes.backgroundActive) {
              ctx.ui.toast('已启动后台识曲，可切到其他软件播放音频');
            }
          }
        }

        if (channel === 'web') {
          try {
            await webStartCapture(seq);
            if (seq !== sessionSeq) return;
          } catch (err) {
            phase = 'error';
            errorText = `音频采集启动失败：${(err && err.message) || '浏览器未授予录音/屏幕共享权限'}`;
            diagnosticHint = explainCaptureError(err);
            lastCaptureEvent = '采集启动失败';
            captureKind = 'none';
            refreshUi();
            return;
          }
        }

        startPollingLoop(seq);
      } catch (err) {
        phase = 'error';
        errorText = (err && err.message) || '音频采集启动失败：当前环境未开放音频输入';
        diagnosticHint = explainCaptureError(err);
        lastCaptureEvent = '采集启动异常';
        refreshUi();
      }
    }

    // ---- 手动纠错：搜索正确歌曲并替换识别结果 ----
    async function runCorrectionSearch(rawQuery) {
      if (!correction) return;
      const q = String(rawQuery == null ? correction.query : rawQuery).trim();
      correction.query = q;
      correction.error = '';
      if (!q) {
        correction.error = '请输入歌名或歌手再搜索';
        correction.candidates = [];
        refreshUi();
        return;
      }
      if (!ctx.kugou || typeof ctx.kugou.searchSongs !== 'function') {
        correction.error = '当前宿主未开放曲库搜索，无法手动纠错';
        correction.candidates = [];
        refreshUi();
        return;
      }
      correction.loading = true;
      correction.candidates = [];
      const seq = ++correctionSeq;
      refreshUi();
      try {
        const res = await ctx.kugou.searchSongs(q, 1);
        if (seq !== correctionSeq || !correction) return;
        const songs = Array.isArray(res) ? res : (res && Array.isArray(res.songs) ? res.songs : []);
        const seen = {};
        correction.candidates = songs
          .map(candidateFromSearch)
          .filter((s) => {
            if (!s.hash || !s.title) return false;
            if (seen[s.hash]) return false;
            seen[s.hash] = true;
            return true;
          })
          .slice(0, 8);
        if (correction.candidates.length === 0) correction.error = '没有搜到候选歌曲，换个关键词试试';
      } catch (err) {
        if (seq !== correctionSeq || !correction) return;
        correction.error = `搜索失败：${(err && err.message) || '网络异常'}`;
      } finally {
        if (seq === correctionSeq && correction) {
          correction.loading = false;
          refreshUi();
        }
      }
    }

    function openCorrection(index) {
      const idx = Math.min(Math.max(0, Number(index) || 0), Math.max(0, results.length - 1));
      const hit = results[idx];
      if (!hit) {
        ctx.ui.toast('当前没有可纠正的识别结果');
        return;
      }
      correction = {
        index: idx,
        query: `${hit.title || ''}${hit.artist ? ' ' + hit.artist : ''}`.trim(),
        loading: false,
        candidates: [],
        error: '',
      };
      refreshUi();
      void runCorrectionSearch(correction.query);
    }

    function chooseCorrection(candidateIndex) {
      if (!correction) return;
      const idx = Number(candidateIndex);
      const cand = correction.candidates[idx];
      if (!cand) return;
      const old = results[correction.index] || null;
      const fixed = Object.assign({}, cand, { corrected: true });
      results = results.map((r, i) => (i === correction.index ? fixed : r));
      lowConfidence = false;
      recordHistory(fixed, { corrected: true, originalTitle: old ? old.title : '' });
      // 如果原错误结果已在历史里且与新歌曲不同，替换掉旧记录，避免同一识别留两条矛盾结果
      if (old && old.hash && old.hash !== fixed.hash) {
        history = history.filter((x) => !(x.hash === old.hash && x.corrected !== true && x.matchedAt > Date.now() - 120000));
        persistHistory();
      }
      selectedHistoryIndex = 0;
      correction = null;
      ctx.ui.haptic('success');
      ctx.ui.toast(`已纠正为：${fixed.title}${fixed.artist ? ' · ' + fixed.artist : ''}`);
      refreshUi();
    }

    // ---- 历史操作 ----
    function historyExportText() {
      const lines = [`听歌识曲识别历史（${history.length} 首）`];
      history.forEach((h, i) => {
        const flags = [h.favorited ? '已收藏' : '未收藏'];
        if (h.corrected) flags.push('手动纠错');
        lines.push(
          `${i + 1}. ${h.title || ''}${h.artist ? ' - ' + h.artist : ''} | ${formatDateTime(h.matchedAt)} | ${h.channel || '未知通道'} | 置信度 ${h.confidence || '—'} | ${flags.join(' · ')}`,
        );
      });
      return lines.join('\n');
    }

    async function copyText(text, okMsg) {
      try {
        if (ctx.ui && typeof ctx.ui.copy === 'function') {
          await ctx.ui.copy(text);
          ctx.ui.toast(okMsg || '已复制');
          return true;
        }
      } catch (err) { /* ignore */ }
      ctx.ui.toast('复制失败：当前宿主未开放剪贴板');
      return false;
    }

    if (bridge && typeof bridge.onCaptureTick === 'function') {
      await bridge.onCaptureTick((ev) => {
        if (!ev) return;
        if (!isActivePhase()) return;
        void handleProgressSample(sessionSeq, ev.durationMs, ev.level, ev.active, '', 0);
      });
    }

    ctx.registerPanel({
      getBadge() {
        if (isActivePhase()) return { text: '识曲中', tone: 'accent' };
        if (history.length > 0) return { text: `${history.length} 首`, tone: 'muted' };
        return { text: '就绪', tone: 'muted' };
      },

      render() {
        const isActive = isActivePhase();
        const secText = `${Math.max(0, elapsedMs / 1000).toFixed(1)}s`;
        const channelLabel = captureChannelName();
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
                  : '采集播放声纹，分段采样后提交酷狗声纹匹配，命中结果一键播放 / 收藏 / 手动纠错';

        const sections = [
          {
            blocks: [
              {
                type: 'hero-banner',
                title: heroTitle,
                subtitle: heroSub,
                badge: channelLabel,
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

        if (isActive && elapsedMs > 4000 && mutedMs > 2000) {
          sections[0].blocks.push({
            type: 'notice',
            tone: 'rose',
            text: '当前采集到的声音很轻或为静音：识别电脑播放的歌曲时，请在共享弹窗选择「整个屏幕」并打开「共享时包含系统音频」；若使用麦克风，请确认扬声器外放且麦克风未被静音。',
          });
        }

        // v1.2.7：采集诊断——明确当前通道 / 设备 / 权限 / 最近事件，异常时给出可执行的修复步骤
        const diagBlocks = [
          {
            type: 'kv-grid',
            columns: 2,
            items: [
              { label: '采集通道', value: captureChannelName(), accent: captureKind !== 'none' },
              { label: '采集设备', value: captureDeviceName() },
              { label: '权限状态', value: capturePermissionText(), accent: isActive },
              { label: '最近事件', value: lastCaptureEvent || (isActive ? '正在采集' : '暂无') },
            ],
          },
        ];
        if (diagnosticHint) {
          diagBlocks.push({
            type: 'notice',
            tone: phase === 'error' ? 'rose' : 'warning',
            title: '采集修复建议',
            text: diagnosticHint,
          });
        } else if (!isActive) {
          diagBlocks.push({
            type: 'notice',
            tone: 'muted',
            text: '「自动选择」会依次尝试立体声混音回环、屏幕音频共享、麦克风；开始识曲后这里会显示实际使用的通道与设备。',
          });
        }
        sections.push({ title: '采集诊断', blocks: diagBlocks });

        if (results.length > 0) {
          const resultBlocks = [
            ...(lowConfidence
              ? [{
                  type: 'notice',
                  tone: 'warning',
                  text: '这次匹配的置信度偏低，可能不是正确歌曲。可点下方「结果不对？手动纠错」，从搜索结果里选择正确歌曲。',
                }]
              : []),
            {
              type: 'track-list',
              items: results.map((item, idx) => {
                const fav = history.some((h) => h.hash === item.hash && h.favorited);
                return {
                  id: `${item.hash}_${idx}`,
                  title: item.title,
                  artist: item.artist,
                  album: item.album || '',
                  coverUrl: item.coverUrl || '',
                  badge: item.corrected ? '已纠错' : `匹配 ${formatScore(item.dist)}`,
                  badgeTone: item.corrected ? 'success' : idx === 0 ? 'success' : 'accent',
                  durationText: formatDuration(item.durationMs),
                  subtitle: `${item.artist || ''}${item.album ? ' · ' + item.album : ''}${fav ? ' · 已收藏' : ''}`,
                  action: 'play_hit',
                  payload: { index: idx, source: 'result' },
                  secondaryAction: { label: '纠错', action: 'open_correct', payload: { index: idx } },
                };
              }),
            },
            {
              type: 'button-row',
              buttons: [
                { id: 'open-correct', label: '结果不对？纠错', action: 'open_correct', payload: { index: 0 }, variant: 'secondary' },
                { id: 'fav-result', label: '收藏第一首', action: 'favorite_result', payload: { index: 0 }, variant: 'ghost' },
              ],
            },
          ];
          sections.push({ title: '本次识别结果', blocks: resultBlocks });
        }

        // 手动纠错：搜索候选并选择正确歌曲
        if (correction) {
          const origin = results[correction.index];
          const corrBlocks = [
            {
              type: 'search-bar',
              id: 'correctionQuery',
              placeholder: '输入歌名或歌手搜索正确歌曲',
              value: correction.query,
              action: 'search_correction',
              submitLabel: '搜索候选',
            },
            {
              type: 'notice',
              tone: 'info',
              text: `当前纠正第 ${correction.index + 1} 首${origin ? `：${origin.title}${origin.artist ? ' · ' + origin.artist : ''}` : ''}。点候选歌曲即可替换识别结果并写入历史。`,
            },
          ];
          if (correction.loading) {
            corrBlocks.push({ type: 'notice', tone: 'info', text: '正在搜索候选歌曲…' });
          } else if (correction.error) {
            corrBlocks.push({ type: 'notice', tone: 'warning', text: correction.error });
          }
          if (correction.candidates.length > 0) {
            corrBlocks.push({
              type: 'track-list',
              items: correction.candidates.map((c, i) => ({
                id: `cand_${i}_${c.hash}`,
                title: c.title,
                artist: c.artist,
                album: c.album || '',
                coverUrl: c.coverUrl || '',
                durationText: formatDuration(c.durationMs),
                subtitle: `${c.artist || ''}${c.album ? ' · ' + c.album : ''}`,
                badge: '选这首',
                badgeTone: 'accent',
                action: 'choose_correction',
                payload: { index: i },
              })),
            });
          }
          corrBlocks.push({
            type: 'button-row',
            buttons: [
              { id: 'cancel-correction', label: '取消纠错', action: 'close_correction', variant: 'ghost' },
            ],
          });
          sections.push({ title: '手动纠错', blocks: corrBlocks });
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
          ],
        });

        if (history.length > 0) {
          const historyBlocks = [
            {
              type: 'track-list',
              items: history.slice(0, 15).map((item, idx) => {
                const meta = [
                  formatDateTime(item.matchedAt),
                  item.channel || '未知通道',
                  item.confidence ? `置信度 ${item.confidence}` : '',
                  item.favorited ? '已收藏' : '未收藏',
                  item.corrected ? '已纠错' : '',
                ].filter(Boolean).join(' · ');
                return {
                  id: `hist_${item.hash}_${idx}`,
                  title: item.title,
                  artist: item.artist,
                  album: item.album || '',
                  coverUrl: item.coverUrl || '',
                  durationText: formatDuration(item.durationMs),
                  subtitle: meta,
                  badge: selectedHistoryIndex === idx ? '已选中' : (item.favorited ? '已收藏' : (item.corrected ? '已纠错' : undefined)),
                  badgeTone: selectedHistoryIndex === idx ? 'accent' : item.favorited ? 'success' : 'muted',
                  action: 'play_hit',
                  payload: { index: idx, source: 'history' },
                  secondaryAction: { label: '操作', action: 'select_history', payload: { index: idx } },
                };
              }),
            },
          ];
          const selected = selectedHistoryIndex >= 0 && selectedHistoryIndex < history.length ? history[selectedHistoryIndex] : null;
          if (selected) {
            historyBlocks.push({
              type: 'notice',
              tone: 'info',
              title: '已选历史记录',
              text: `${selected.title}${selected.artist ? ' · ' + selected.artist : ''}（${formatDateTime(selected.matchedAt)} · ${selected.channel || '未知通道'} · 置信度 ${selected.confidence || '—'} · ${selected.favorited ? '已收藏' : '未收藏'}${selected.corrected ? ' · 已纠错' : ''}）`,
            });
            historyBlocks.push({
              type: 'button-row',
              buttons: [
                { id: 'hist-play', label: '播放', action: 'play_hit', payload: { index: selectedHistoryIndex, source: 'history' }, variant: 'primary' },
                { id: 'hist-fav', label: selected.favorited ? '取消收藏' : '收藏', action: 'toggle_favorite', variant: 'secondary' },
                { id: 'hist-copy', label: '复制', action: 'copy_history_item', variant: 'secondary' },
                { id: 'hist-delete', label: '删除', action: 'delete_history_item', variant: 'ghost' },
              ],
            });
          }
          historyBlocks.push({
            type: 'button-row',
            buttons: [
              { id: 'hist-export', label: '导出历史', action: 'export_history', variant: 'secondary' },
              { id: 'hist-clear', label: '清空历史', action: 'clear_history', variant: 'ghost' },
            ],
          });
          sections.push({ title: '识别历史', blocks: historyBlocks });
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

        return { subtitle: '播放声纹识别 · 结果一键播放 / 收藏 / 手动纠错', sections };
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
        if (action === 'play_hit') {
          const src = payload && payload.source === 'history' ? history : results;
          const idx = Number((payload && payload.index) || 0);
          const hit = src[idx];
          if (!hit) return;
          if (payload && payload.source === 'history') selectedHistoryIndex = idx;
          ctx.ui.haptic('light');
          if (ctx.player && typeof ctx.player.playTracks === 'function') {
            await ctx.player.playTracks([toSong(hit)], 0);
            ctx.ui.toast(`正在播放：${hit.title}`);
          }
          refreshUi();
          return;
        }
        if (action === 'open_correct') {
          const idx = Number((payload && payload.index) || 0);
          ctx.ui.haptic('light');
          openCorrection(idx);
          return;
        }
        if (action === 'search_correction') {
          if (!correction) return;
          await runCorrectionSearch(payload && payload.value != null ? payload.value : correction.query);
          return;
        }
        if (action === 'choose_correction') {
          chooseCorrection(payload && payload.index);
          return;
        }
        if (action === 'close_correction') {
          correction = null;
          correctionSeq += 1;
          refreshUi();
          return;
        }
        if (action === 'favorite_result') {
          const idx = Number((payload && payload.index) || 0);
          const hit = results[idx];
          if (!hit) return;
          const entry = history.find((h) => h.hash === hit.hash) || recordHistory(hit);
          if (!entry) return;
          entry.favorited = !entry.favorited;
          history = [entry, ...history.filter((h) => h.hash !== entry.hash)].slice(0, 30);
          selectedHistoryIndex = 0;
          persistHistory();
          ctx.ui.toast(entry.favorited ? `已收藏：${entry.title}` : `已取消收藏：${entry.title}`);
          refreshUi();
          return;
        }
        if (action === 'select_history') {
          selectedHistoryIndex = Number((payload && payload.index) || 0);
          ctx.ui.haptic('selection');
          refreshUi();
          return;
        }
        if (action === 'toggle_favorite') {
          const target = selectedHistoryIndex >= 0 ? history[selectedHistoryIndex] : null;
          if (!target) {
            ctx.ui.toast('请先选择一条历史记录');
            return;
          }
          target.favorited = !target.favorited;
          persistHistory();
          ctx.ui.toast(target.favorited ? `已收藏：${target.title}` : `已取消收藏：${target.title}`);
          refreshUi();
          return;
        }
        if (action === 'copy_history_item') {
          const target = selectedHistoryIndex >= 0 ? history[selectedHistoryIndex] : null;
          if (!target) return;
          const text = `${target.title || ''}${target.artist ? ' - ' + target.artist : ''}`.trim();
          await copyText(text, `已复制：${text}`);
          return;
        }
        if (action === 'delete_history_item') {
          if (selectedHistoryIndex < 0 || selectedHistoryIndex >= history.length) return;
          const removed = history[selectedHistoryIndex];
          history = history.filter((_, i) => i !== selectedHistoryIndex);
          selectedHistoryIndex = -1;
          persistHistory();
          ctx.ui.haptic('light');
          ctx.ui.toast(`已删除历史记录：${(removed && removed.title) || ''}`);
          refreshUi();
          return;
        }
        if (action === 'export_history') {
          if (history.length === 0) {
            ctx.ui.toast('暂无可导出的识别历史');
            return;
          }
          await copyText(historyExportText(), `已导出并复制 ${history.length} 条识别历史`);
          return;
        }
        if (action === 'clear_history') {
          history = [];
          selectedHistoryIndex = -1;
          persistHistory();
          ctx.ui.haptic('light');
          ctx.ui.toast('已清空识曲历史');
          refreshUi();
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