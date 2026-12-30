// melune-daily-checkin / 畅听签到 v1.3.3 (melune-ext/v1)
// One-tap daily VIP claim, full 4-step concept tasks, full-month cloud calendar sync,
// KuGou membership benefits matrix (超级 VIP / 豪华 VIP / 概念版 VIP / 畅听 VIP),
// opt-in silent auto check-in when the app launches / account logs in (off by default),
// and per-account KuGou risk-control circuit breaker (12h background cooldown).

let autoFallbackCleanup = null;

module.exports = defineMelunePlugin({
  async setup(ctx) {
    const HISTORY_KEY = 'history.v1';
    const CONFIG_KEY = 'config.v1';
    const RISK_BLOCK_KEY = 'riskBlock.v1';
    const BENEFITS_KEY = 'benefits.v2';
    const RISK_COOLDOWN_MS = 12 * 60 * 60_000;
    const AUTO_FALLBACK_DELAY_MS = 4500;
    const CONFIG_VERSION = 2;

    const VIP_TIER_META = [
      { key: 'superVip', label: '超级 VIP' },
      { key: 'luxuryVip', label: '豪华 VIP' },
      { key: 'conceptVip', label: '概念版 VIP' },
      { key: 'listenVip', label: '畅听 VIP' },
    ];

    const VIP_ERROR_HINTS = {
      131001: '今日已领取，明天再来',
      20018: '登录已过期，请重新登录',
      297001: '今日特权已升级',
      297002: '当前已享高阶特权，无需重复升级',
    };

    const ALREADY_CODES = new Set([131001, 297001, 297002]);
    const ALREADY_RE = /已领取|已升级|无需升级|已完成|已是|已经|重复|上限|次数已用完/i;

    const pad = (n) => String(n).padStart(2, '0');
    const formatDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const formatMonth = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;

    function formatSecondsDate(sec) {
      const d = new Date(sec * 1000);
      if (Number.isNaN(d.getTime())) return '';
      return formatDate(d);
    }

    function normalizeVipTime(value) {
      if (value === undefined || value === null || value === '') return '';
      if (typeof value === 'number') {
        const ms = value > 1e12 ? value : value * 1000;
        const d = new Date(ms);
        if (Number.isNaN(d.getTime())) return '';
        return `${formatDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
      }
      const text = String(value).trim();
      if (!text) return '';
      if (/^\d{10}$/.test(text) || /^\d{13}$/.test(text)) return normalizeVipTime(Number(text));
      const m = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(text);
      if (m) return `${m[1]} ${m[2] || '00'}:${m[3] || '00'}:${m[4] || '00'}`;
      return text;
    }

    function isVipTimeFuture(value) {
      const text = normalizeVipTime(value);
      if (!text) return true;
      const ts = Date.parse(text.replace(/-/g, '/'));
      return Number.isNaN(ts) ? true : ts > Date.now();
    }

    function makeVipTier(active, endTime) {
      const formatted = normalizeVipTime(endTime);
      const isActive = Boolean(active) && isVipTimeFuture(formatted);
      return { active: isActive, endTime: isActive ? formatted : '' };
    }

    // Matches KuGou account rules:
    // super VIP = user_type bit 16, or a future su_vip_end_time / s_vip_end_time;
    // deluxe VIP = vip_type 6 (or an explicit 豪华 VIP name);
    // concept VIP = busi_vip product_type svip, listen VIP = busi_vip product_type tvip.
    function toVipProducts(value) {
      if (Array.isArray(value)) return value.filter((item) => item && typeof item === 'object');
      if (value && typeof value === 'object') return Object.values(value).filter((item) => item && typeof item === 'object');
      return [];
    }

    function isActiveVipProduct(item) {
      if (!item || typeof item !== 'object') return false;
      const flag = item.is_vip !== undefined && item.is_vip !== null ? item.is_vip : item.vip_valid;
      const active = flag === true || Number(flag) === 1;
      const endTime = item.vip_end_time || item.vip_endtime || item.expire_time || item.end_time || '';
      return active && isVipTimeFuture(endTime);
    }

    function pickNonEmptyText() {
      for (let i = 0; i < arguments.length; i += 1) {
        const value = arguments[i];
        if (value !== undefined && value !== null && String(value).trim() !== '') return value;
      }
      return '';
    }

    // /user/vip/detail and /youth/union/vip may expose different top-level fields
    // (for example user_type / su_vip_end_time vs s_vip_end_time), so merge both
    // responses before parsing instead of letting a sparse response hide an active tier.
    function mergeVipDetailData(primary, secondary) {
      const a = primary && typeof primary === 'object' && !Array.isArray(primary) ? primary : null;
      const b = secondary && typeof secondary === 'object' && !Array.isArray(secondary) ? secondary : null;
      if (!a && !b) return null;
      const merged = { ...(a || {}) };
      if (b) {
        for (const [key, value] of Object.entries(b)) {
          const current = merged[key];
          const empty = current === undefined || current === null || current === ''
            || (Array.isArray(current) && current.length === 0);
          if (empty && value !== undefined && value !== null && value !== '') merged[key] = value;
        }
      }
      const combined = [...toVipProducts(a && a.busi_vip), ...toVipProducts(b && b.busi_vip)];
      if (combined.length) {
        const seen = new Set();
        merged.busi_vip = combined.filter((item) => {
          const key = [item.busi_type, item.product_type, item.is_vip, item.vip_end_time]
            .map((v) => String(v === undefined || v === null ? '' : v))
            .join('|');
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
      }
      return merged;
    }

    function parseVipMatrix(detailData, unionList) {
      const data = detailData && typeof detailData === 'object' ? detailData : {};
      const combinedProducts = [...toVipProducts(data.busi_vip), ...toVipProducts(unionList)];
      const seenProducts = new Set();
      const products = combinedProducts.filter((item) => {
        const key = [item.busi_type, item.product_type, item.is_vip, item.vip_end_time]
          .map((v) => String(v === undefined || v === null ? '' : v))
          .join('|');
        if (seenProducts.has(key)) return false;
        seenProducts.add(key);
        return true;
      });
      const union = Array.isArray(unionList) ? unionList.filter((v) => v && typeof v === 'object') : [];
      const activeProduct = (type) => products.find((item) => {
        if (!item || typeof item !== 'object') return false;
        const productType = String(item.product_type || item.product || '').toLowerCase();
        return productType === type && isActiveVipProduct(item);
      }) || null;

      const userType = Number(data.user_type);
      const vipType = Number(data.vip_type);
      const superByType = Number.isFinite(userType) && userType >= 0 && (userType & 16) !== 0;
      const superEnd = normalizeVipTime(pickNonEmptyText(
        data.su_vip_end_time,
        data.su_vip_endtime,
        data.s_vip_end_time,
        data.s_vip_endtime,
        data.svip_end_time,
        data.su_vip_y_endtime,
        data.s_vip_y_endtime,
        data.super_vip_end_time,
      ));
      const superEndFuture = Boolean(superEnd) && isVipTimeFuture(superEnd);
      const explicitSuper = products.find((item) => {
        if (!item || typeof item !== 'object' || !isActiveVipProduct(item)) return false;
        const busi = String(item.busi_type || item.business || '').toLowerCase();
        const product = String(item.product_type || item.product || '').toLowerCase();
        return /^(suvip|su_vip|super|supervip|supvip)$/.test(product) && busi !== 'concept';
      });
      const vipName = String(pickNonEmptyText(data.vip_name, data.vipName, data.vip_type_name)).trim();
      const namedSuper = /超级|超\s*V|super/i.test(vipName) && !/豪华|豪\s*V/i.test(vipName);
      const namedDeluxe = /豪华|豪\s*V/i.test(vipName);
      const superActive = superByType || Boolean(explicitSuper) || superEndFuture || namedSuper;
      const superTier = makeVipTier(
        superActive,
        superEnd || (explicitSuper && explicitSuper.vip_end_time) || '',
      );

      const deluxeEnd = pickNonEmptyText(data.vip_end_time, data.vip_endtime);
      const deluxeTier = makeVipTier(vipType === 6 || namedDeluxe, deluxeEnd);

      const conceptProduct = activeProduct('svip');
      const listenProduct = activeProduct('tvip');
      const conceptTier = conceptProduct
        ? makeVipTier(true, conceptProduct.vip_end_time)
        : { active: false, endTime: '' };
      const listenTier = listenProduct
        ? makeVipTier(true, listenProduct.vip_end_time)
        : { active: false, endTime: '' };

      return {
        superVip: superTier,
        luxuryVip: deluxeTier,
        conceptVip: conceptTier,
        listenVip: listenTier,
        hasData: Boolean((detailData && Object.keys(data).length) || union.length),
      };
    }

    function formatBenefitTier(tier) {
      if (!tier) return '读取中…';
      if (!tier.active) return '未开通';
      return tier.endTime ? `生效中 · 有效期至 ${tier.endTime}` : '生效中';
    }

    function extractBody(resOrErr) {
      if (!resOrErr || typeof resOrErr !== 'object') return null;
      if (resOrErr.response && resOrErr.response.body && typeof resOrErr.response.body === 'object') {
        return resOrErr.response.body;
      }
      if (resOrErr.response && resOrErr.response.data && typeof resOrErr.response.data === 'object') {
        return resOrErr.response.data;
      }
      if (resOrErr.body && typeof resOrErr.body === 'object') return resOrErr.body;
      return resOrErr;
    }

    function pickDefined() {
      for (let i = 0; i < arguments.length; i += 1) {
        if (arguments[i] !== undefined && arguments[i] !== null) return arguments[i];
      }
      return undefined;
    }

    function isAlreadySatisfied(resOrErr) {
      const body = extractBody(resOrErr);
      const code = Number(body && pickDefined(body.error_code, body.errcode, body.code));
      if (Number.isFinite(code) && ALREADY_CODES.has(code)) return true;
      const msg = String(
        (body && pickDefined(body.error_msg, body.msg, body.errmsg)) ||
          (resOrErr && typeof resOrErr.message === 'string' ? resOrErr.message : ''),
      ).trim();
      return Boolean(msg && ALREADY_RE.test(msg));
    }

    function getErrorMsg(err, fallback) {
      const body = extractBody(err);
      const msg = body && pickDefined(body.error_msg, body.msg, body.errmsg, body.data && body.data.msg);
      if (typeof msg === 'string' && msg.trim()) return msg.trim();
      const code = Number(body && pickDefined(body.error_code, body.errcode, body.code));
      if (Number.isFinite(code) && code !== 0 && code !== 200) {
        return VIP_ERROR_HINTS[code] || `${fallback}（错误码 ${code}）`;
      }
      if (err && typeof err.message === 'string' && err.message.trim()) return err.message.trim();
      return `${fallback}，请稍后重试`;
    }

    function extractRiskControl(resOrErr, route = '') {
      const body = extractBody(resOrErr) || {};
      const headers = (resOrErr && (resOrErr.headers || (resOrErr.response && resOrErr.response.headers))) || {};
      const data = body && typeof body.data === 'object' && body.data ? body.data : {};
      const rawMsg = String(
        (body && pickDefined(body.error_msg, body.msg, body.errmsg)) ||
          (resOrErr && typeof resOrErr.message === 'string' ? resOrErr.message : ''),
      ).trim();
      const ssaCode = String(
        pickDefined(
          body.ssaCode,
          body.ssa_code,
          data.ssaCode,
          data.ssa_code,
          headers['ssa-code'],
          headers['SSA-CODE'],
          '',
        ),
      ).trim();
      const bodyEventId = String(pickDefined(data.event_id, body.event_id, '')).trim();
      const msgEventMatch = /bj_tx_event_[a-z0-9_]+/i.exec(rawMsg);
      const eventId = bodyEventId || ssaCode || (msgEventMatch ? msgEventMatch[0] : '');
      const code = Number(body && pickDefined(body.error_code, body.errcode, body.code));
      const isRisk =
        Boolean(eventId) ||
        code === 20028 ||
        /安全验证|安全校验|触发风控|风控拦截|风险控制|验证事件/i.test(rawMsg);
      if (!isRisk) return null;
      return {
        isRisk: true,
        eventId,
        errorCode: Number.isFinite(code) ? code : 0,
        route,
        message: rawMsg || '酷狗活动接口返回安全风控校验',
      };
    }

    function evalResp(resOrErr, fallback, successText = '已完成', route = '') {
      if (!resOrErr || typeof resOrErr !== 'object') {
        return { ok: false, already: false, risk: null, status: 'failed', detail: `${fallback}（无响应）` };
      }
      const risk = extractRiskControl(resOrErr, route);
      if (risk) {
        return {
          ok: false,
          already: false,
          risk,
          status: 'failed',
          detail: '触发酷狗风控，已暂停自动签到 12 小时',
        };
      }
      const body = extractBody(resOrErr) || {};
      const codeRaw = pickDefined(body.error_code, body.errcode, body.code);
      const codeNum = codeRaw !== undefined && codeRaw !== null && codeRaw !== '' ? Number(codeRaw) : null;
      const statusVal = body.status;
      const msg = String(pickDefined(body.error_msg, body.msg, body.errmsg, '')).trim();

      if (isAlreadySatisfied(resOrErr)) {
        return {
          ok: true,
          already: true,
          risk: null,
          status: 'already',
          detail: msg || (codeNum !== null ? VIP_ERROR_HINTS[codeNum] : '') || '今日已完成',
        };
      }
      if (statusVal === 0 || (codeNum !== null && Number.isFinite(codeNum) && codeNum !== 0 && codeNum !== 200)) {
        const hint = codeNum !== null ? VIP_ERROR_HINTS[codeNum] : '';
        return {
          ok: false,
          already: false,
          risk: null,
          status: 'failed',
          detail: msg || hint || (codeNum !== null ? `${fallback}（错误码 ${codeNum}）` : fallback),
        };
      }
      if (statusVal === 1 || codeNum === 0 || Number(resOrErr.status) === 200) {
        return { ok: true, already: false, risk: null, status: 'success', detail: msg || successText };
      }
      return { ok: false, already: false, risk: null, status: 'failed', detail: msg || fallback };
    }

    function evalCaught(err, fallback, alreadyFallback = '今日已完成', route = '') {
      const risk = extractRiskControl(err, route);
      if (risk) {
        return {
          ok: false,
          already: false,
          risk,
          status: 'failed',
          detail: '触发酷狗风控，已暂停自动签到 12 小时',
        };
      }
      if (isAlreadySatisfied(err)) {
        return { ok: true, already: true, risk: null, status: 'already', detail: getErrorMsg(err, alreadyFallback) };
      }
      return { ok: false, already: false, risk: null, status: 'failed', detail: getErrorMsg(err, fallback) };
    }

    const rawConfig = await ctx.storage.get(CONFIG_KEY, null);
    const storedConfig = rawConfig && typeof rawConfig === 'object' && !Array.isArray(rawConfig) ? rawConfig : {};
    // configVersion 2: auto check-in is user-controlled and off by default.
    // Older configs (including v1.3.0 where it was forced on) migrate to off once.
    const legacyConfig = Number(storedConfig.configVersion) !== CONFIG_VERSION;
    let config = {
      enableConceptTasks: Boolean(storedConfig.enableConceptTasks),
      autoRunOnLaunch: legacyConfig ? false : Boolean(storedConfig.autoRunOnLaunch),
      configVersion: CONFIG_VERSION,
    };
    try {
      await ctx.storage.set(CONFIG_KEY, config);
    } catch {
      // non-fatal
    }
    let history = await ctx.storage.get(HISTORY_KEY, {});
    if (!history || typeof history !== 'object' || Array.isArray(history)) history = {};
    let riskBlocks = await ctx.storage.get(RISK_BLOCK_KEY, {});
    if (!riskBlocks || typeof riskBlocks !== 'object' || Array.isArray(riskBlocks)) riskBlocks = {};
    let savedBenefits = await ctx.storage.get(BENEFITS_KEY, {});
    if (!savedBenefits || typeof savedBenefits !== 'object' || Array.isArray(savedBenefits)) {
      savedBenefits = {};
    }
    let benefitsCache = {};
    for (const [uid, rec] of Object.entries(savedBenefits)) {
      if (rec && rec.tiers && typeof rec.tiers === 'object') benefitsCache[uid] = rec.tiers;
    }
    let running = false;
    let autoClaiming = false;
    const autoAttempted = new Set();
    const cloudSyncPromises = {};
    const vipSyncPromises = {};
    const vipFetchPromises = {};
    let stepsByUser = {};
    let lastNotice = '';
    let lastNoticeTone = 'info';
    let lastSyncedMap = {};
    let lastVipSyncMap = {};
    let expiryCache = {};

    const logInfo = (msg) => typeof ctx.log === 'function' && ctx.log('info', msg);
    const logWarn = (msg) => typeof ctx.log === 'function' && ctx.log('warn', msg);

    function getActiveRiskBlock(uid) {
      const key = String(uid || '');
      if (!key) return null;
      const entry = riskBlocks[key];
      if (!entry || typeof entry !== 'object') return null;
      if (!entry.until || Date.now() >= Number(entry.until)) {
        delete riskBlocks[key];
        void ctx.storage.set(RISK_BLOCK_KEY, riskBlocks).catch(() => {});
        return null;
      }
      return entry;
    }

    async function tripRiskBlock(uid, riskInfo) {
      const key = String(uid || '');
      if (!key) return null;
      const entry = {
        until: Date.now() + RISK_COOLDOWN_MS,
        eventId: String((riskInfo && riskInfo.eventId) || '').trim(),
        route: String((riskInfo && riskInfo.route) || '').trim(),
        errorCode: Number((riskInfo && riskInfo.errorCode) || 0) || 0,
        triggeredAt: Date.now(),
      };
      riskBlocks[key] = entry;
      await ctx.storage.set(RISK_BLOCK_KEY, riskBlocks);
      return entry;
    }

    async function clearRiskBlock(uid) {
      const key = String(uid || '');
      if (!key || !riskBlocks[key]) return;
      delete riskBlocks[key];
      await ctx.storage.set(RISK_BLOCK_KEY, riskBlocks);
    }

    function formatRiskRemaining(untilTs) {
      const remMs = Math.max(60_000, Number(untilTs || 0) - Date.now());
      const totalMins = Math.ceil(remMs / 60_000);
      const hours = Math.floor(totalMins / 60);
      const mins = totalMins % 60;
      const d = new Date(untilTs);
      const clock = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
      if (hours > 0 && mins > 0) return `约 ${hours} 小时 ${mins} 分钟（至 ${clock}）`;
      if (hours > 0) return `约 ${hours} 小时（至 ${clock}）`;
      return `约 ${mins} 分钟（至 ${clock}）`;
    }

    function buildRiskNoticeText(entry) {
      if (!entry) return '';
      const evPart = entry.eventId ? `（事件 ${entry.eventId}）` : '';
      return `当前账号触发酷狗活动风控${evPart}，已自动暂停该账号后台签到 ${formatRiskRemaining(entry.until)}，切回其他正常账号不受影响。请先在酷狗概念版完成校验后再点「一键今日签到」重试。`;
    }

    function ensureUserRecord(uid) {
      const key = String(uid);
      if (!history[key] || typeof history[key] !== 'object') {
        history[key] = { claimed: [], failed: [] };
      }
      if (!Array.isArray(history[key].claimed)) history[key].claimed = [];
      if (!Array.isArray(history[key].failed)) history[key].failed = [];
      const claimedSet = new Set(history[key].claimed);
      history[key].failed = history[key].failed.filter((d) => !claimedSet.has(d));
      return history[key];
    }

    function calcStreak(claimedArr) {
      const set = new Set(Array.isArray(claimedArr) ? claimedArr : []);
      let streak = 0;
      const cur = new Date();
      if (!set.has(formatDate(cur))) cur.setDate(cur.getDate() - 1);
      while (set.has(formatDate(cur))) {
        streak += 1;
        cur.setDate(cur.getDate() - 1);
      }
      return streak;
    }

    function buildCalendar(claimedArr, failedArr) {
      const claimedSet = new Set(Array.isArray(claimedArr) ? claimedArr : []);
      const failedSet = new Set(Array.isArray(failedArr) ? failedArr : []);
      const now = new Date();
      const year = now.getFullYear();
      const month = now.getMonth();
      const todayDay = now.getDate();
      const todayStr = formatDate(now);
      const firstDay = new Date(year, month, 1);
      const daysInMonth = new Date(year, month + 1, 0).getDate();
      const startOffset = (firstDay.getDay() + 6) % 7;

      const cells = [];
      for (let i = 0; i < startOffset; i += 1) {
        cells.push({ empty: true, key: `pad-${i}` });
      }
      let claimedInMonth = 0;
      for (let day = 1; day <= daysInMonth; day += 1) {
        const key = `${year}-${pad(month + 1)}-${pad(day)}`;
        const isClaimed = claimedSet.has(key);
        if (isClaimed) claimedInMonth += 1;
        cells.push({
          empty: false,
          key,
          day,
          isToday: key === todayStr,
          isClaimed,
          isFailed: !isClaimed && failedSet.has(key),
          isFuture: day > todayDay,
        });
      }
      return {
        title: `${year}年${pad(month + 1)}月 · 本月已打卡 ${claimedInMonth}/${daysInMonth} 天`,
        claimedInMonth,
        cells,
      };
    }

    function extractDatesFromRecordPayload(res) {
      const body = extractBody(res) || {};
      const data = body.data || body;
      if (!data || typeof data !== 'object') return [];
      const fallbackMonth = typeof data.month === 'string' && /^\d{4}-\d{2}$/.test(data.month)
        ? data.month
        : formatMonth();
      const arrays = [
        data.list,
        data.sign_list,
        data.records,
        data.record_list,
        data.day_list,
        data.receive_days,
        Array.isArray(data) ? data : null,
      ].filter(Array.isArray);

      const dates = new Set();
      for (const arr of arrays) {
        for (const item of arr) {
          if (typeof item === 'string') {
            if (/^\d{4}-\d{2}-\d{2}/.test(item)) dates.add(item.slice(0, 10));
            else if (/^\d{8}$/.test(item)) dates.add(`${item.slice(0, 4)}-${item.slice(4, 6)}-${item.slice(6, 8)}`);
            continue;
          }
          if (typeof item === 'number') {
            if (item >= 1 && item <= 31) {
              dates.add(`${fallbackMonth}-${pad(item)}`);
            } else if (item > 1e9) {
              const fmt = formatSecondsDate(item > 1e12 ? item / 1000 : item);
              if (fmt) dates.add(fmt);
            }
            continue;
          }
          if (!item || typeof item !== 'object') continue;
          // Respect explicit unreceived flags only when explicitly 0 and no vip_type
          if (item.receive_vip === 0 && !item.vip_type && item.status === 0) continue;
          const raw = pickDefined(
            item.day,
            item.receive_day,
            item.date,
            item.sign_day,
            item.receive_time,
            item.time,
            item.addtime,
          );
          if (typeof raw === 'string') {
            if (/^\d{4}-\d{2}-\d{2}/.test(raw)) dates.add(raw.slice(0, 10));
            else if (/^\d{8}$/.test(raw)) dates.add(`${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`);
            else if (/^\d{1,2}$/.test(raw)) dates.add(`${fallbackMonth}-${pad(Number(raw))}`);
          } else if (typeof raw === 'number') {
            if (raw >= 1 && raw <= 31) {
              dates.add(`${fallbackMonth}-${pad(raw)}`);
            } else if (raw > 1e9) {
              const fmt = formatSecondsDate(raw > 1e12 ? raw / 1000 : raw);
              if (fmt) dates.add(fmt);
            }
          }
        }
      }
      return Array.from(dates);
    }

    async function fetchCloudMonthDates(userid) {
      const month = formatMonth();
      const found = new Set();
      let risk = null;
      try {
        // Pass explicit current month + latest_limit so KuGou never defaults to an older month!
        const res = await ctx.kugou.callRoute(
          '/youth/month/vip/record',
          { month, latest_limit: 100 },
          { userid },
        );
        risk = extractRiskControl(res, '/youth/month/vip/record');
        if (risk) return { dates: [], risk };
        for (const d of extractDatesFromRecordPayload(res)) found.add(d);
      } catch (e) {
        risk = extractRiskControl(e, '/youth/month/vip/record');
        if (risk) return { dates: [], risk };
        // fallback below
      }
      // Also query unfiltered latest records if current month returned fewer than 2 entries
      if (found.size < 2) {
        try {
          const res2 = await ctx.kugou.callRoute('/youth/month/vip/record', { latest_limit: 100 }, { userid });
          risk = extractRiskControl(res2, '/youth/month/vip/record');
          if (risk) return { dates: Array.from(found).sort(), risk };
          for (const d of extractDatesFromRecordPayload(res2)) found.add(d);
        } catch (e) {
          risk = extractRiskControl(e, '/youth/month/vip/record');
          if (risk) return { dates: Array.from(found).sort(), risk };
          // non-fatal
        }
      }
      return { dates: Array.from(found).sort(), risk: null };
    }

    async function fetchVipMatrix(userid) {
      if (!userid) return { tiers: null, expiry: '', hasData: false };
      if (vipFetchPromises[userid]) return vipFetchPromises[userid];
      const task = (async () => {
        let detailData = null;
        let unionList = [];
        try {
          const vipRes = await ctx.kugou.callRoute('/user/vip/detail', {}, { userid });
          if (!extractRiskControl(vipRes, '/user/vip/detail')) {
            const body = extractBody(vipRes);
            if (body && body.data && typeof body.data === 'object') detailData = body.data;
          }
        } catch (e) {
          if (!extractRiskControl(e, '/user/vip/detail')) {
            const body = extractBody(e);
            if (body && body.data && typeof body.data === 'object') detailData = body.data;
          }
        }
        let unionDetailData = null;
        try {
          const unionDetailRes = await ctx.kugou.callRoute('/youth/union/vip', {}, { userid });
          if (!extractRiskControl(unionDetailRes, '/youth/union/vip')) {
            const body = extractBody(unionDetailRes);
            if (body && body.data && typeof body.data === 'object') unionDetailData = body.data;
          }
        } catch {
          // optional: /user/vip/detail already carries the main matrix; this enriches it when available.
        }
        detailData = mergeVipDetailData(detailData, unionDetailData);
        try {
          const unionRes = await ctx.kugou.callRoute('/user/batch/union/vipinfo', { useridlist: [userid], busi_type: 'concept', get_type: '2' }, { userid });
          if (!extractRiskControl(unionRes, '/user/batch/union/vipinfo')) {
            const body = extractBody(unionRes);
            const data = body && body.data;
            const busiVip = data && data.busi_vip;
            if (Array.isArray(busiVip)) {
              unionList = busiVip;
            } else if (busiVip && typeof busiVip === 'object') {
              const arr = busiVip[userid] || busiVip[Number(userid)];
              if (Array.isArray(arr)) unionList = arr;
            }
          }
        } catch {
          // union endpoint is optional; /user/vip/detail carries the primary matrix.
        }
        const matrix = parseVipMatrix(detailData, unionList);
        const expiry = (matrix.listenVip && matrix.listenVip.active && matrix.listenVip.endTime)
          || (matrix.conceptVip && matrix.conceptVip.active && matrix.conceptVip.endTime)
          || '';
        return { tiers: matrix, expiry, hasData: matrix.hasData };
      })().finally(() => {
        delete vipFetchPromises[userid];
      });
      vipFetchPromises[userid] = task;
      return task;
    }

    async function applyVipMatrix(userid, matrixResult) {
      if (!userid || !matrixResult || !matrixResult.hasData || !matrixResult.tiers) return;
      const tiers = { ...matrixResult.tiers };
      delete tiers.hasData;
      benefitsCache[userid] = tiers;
      const at = Date.now();
      savedBenefits[userid] = { at, tiers };
      lastVipSyncMap[userid] = at;
      if (matrixResult.expiry) expiryCache[userid] = matrixResult.expiry;
      try {
        await ctx.storage.set(BENEFITS_KEY, savedBenefits);
      } catch {
        // cache persistence is best-effort
      }
    }

    async function syncVipMatrix(userid, silent = true) {
      if (!userid) return;
      if (vipSyncPromises[userid]) return vipSyncPromises[userid];
      lastVipSyncMap[userid] = Date.now();
      const task = (async () => {
        try {
          const result = await fetchVipMatrix(userid);
          const hasData = Boolean(result && result.hasData);
          await applyVipMatrix(userid, result);
          if (!silent) {
            ctx.ui.toast(hasData ? '已刷新酷狗会员权益' : '暂未获取到会员权益，请确认已登录酷狗账号');
          }
        } catch (e) {
          logWarn(`刷新会员权益失败：${getErrorMsg(e, '请稍后重试')}`);
          if (!silent) ctx.ui.toast('刷新会员权益失败，请稍后重试');
        } finally {
          delete vipSyncPromises[userid];
          ctx.ui.refreshPanel();
        }
      })();
      vipSyncPromises[userid] = task;
      return task;
    }

    function syncCloudState(userid, silent = true) {
      if (!userid) return Promise.resolve();
      if (cloudSyncPromises[userid]) {
        if (!silent) ctx.ui.toast('正在同步云端打卡记录…');
        return cloudSyncPromises[userid];
      }
      if (silent && getActiveRiskBlock(userid)) return Promise.resolve();
      lastSyncedMap[userid] = Date.now();
      const task = (async () => {
        try {
          const [cloudResult, vipResult] = await Promise.all([
            fetchCloudMonthDates(userid),
            fetchVipMatrix(userid).catch(() => null),
          ]);
          if (vipResult && vipResult.hasData) {
            await applyVipMatrix(userid, vipResult);
          }
          if (cloudResult.risk) {
            const entry = await tripRiskBlock(userid, cloudResult.risk);
            lastNoticeTone = 'warning';
            lastNotice = buildRiskNoticeText(entry);
            logWarn(`账号 ${userid} 同步签到记录触发酷狗风控，已自动冷却 12 小时`);
            if (!silent) ctx.ui.toast('当前账号触发酷狗活动风控，已暂停自动同步 12 小时');
            return;
          }
          const cloudDates = cloudResult.dates;
          const curMonthPrefix = formatMonth();
          const inMonthCloud = cloudDates.filter((d) => d.startsWith(curMonthPrefix));

          const rec = ensureUserRecord(userid);
          let changed = false;
          for (const d of cloudDates) {
            if (!rec.claimed.includes(d)) {
              rec.claimed.push(d);
              changed = true;
            }
          }
          if (rec.failed.length) {
            const claimedSet = new Set(rec.claimed);
            const nextFailed = rec.failed.filter((d) => !claimedSet.has(d));
            if (nextFailed.length !== rec.failed.length) {
              rec.failed = nextFailed;
              changed = true;
            }
          }
          if (changed) {
            rec.claimed.sort();
            await ctx.storage.set(HISTORY_KEY, history);
          }
          logInfo(`已同步云端记录：本月 ${inMonthCloud.length} 天 / 累计拉取 ${cloudDates.length} 天`);
          if (!silent) {
            ctx.ui.toast(`已同步云端打卡记录（本月 ${inMonthCloud.length} 天）`);
          }
        } catch (e) {
          logWarn(`同步云端打卡记录失败：${getErrorMsg(e, '请稍后重试')}`);
          if (!silent) ctx.ui.toast('同步云端打卡记录失败，请稍后重试');
        } finally {
          delete cloudSyncPromises[userid];
          ctx.ui.refreshPanel();
        }
      })();
      cloudSyncPromises[userid] = task;
      return task;
    }

    async function runConceptListenChain(userid) {
      const safeId = 666075191;
      let lastDetail = '听歌上报接口暂不可用';
      let succeededChannel = '';
      let already = false;

      try {
        await ctx.kugou
          .callRoute('/user/listen/report', { event: 'start', mixsongid: safeId, duration: 0 }, { userid })
          .catch(() => null);
        const endRes = await ctx.kugou.callRoute(
          '/user/listen/report',
          { event: 'end', mixsongid: safeId, duration: 180000 },
          { userid },
        );
        const ev = evalResp(endRes, '听歌事件上报未成功', '已通过听歌事件上报完成');
        if (ev.already) {
          already = true;
          succeededChannel = ev.detail || '今日听歌打卡已完成';
        } else if (ev.ok) {
          succeededChannel = ev.detail;
        } else {
          lastDetail = ev.detail;
        }
      } catch (e) {
        const ev = evalCaught(e, '听歌事件上报失败', '今日听歌打卡已完成');
        if (ev.ok) {
          already = ev.already;
          succeededChannel = ev.detail;
        } else {
          lastDetail = ev.detail;
        }
      }

      if (!succeededChannel) {
        try {
          const histRes = await ctx.kugou.callRoute('/playhistory/upload', { mxid: safeId }, { userid });
          const ev = evalResp(histRes, '播放历史上报未成功', '已通过播放历史上报完成');
          if (ev.ok) {
            already = ev.already;
            succeededChannel = ev.detail;
          } else {
            lastDetail = ev.detail;
          }
        } catch (e) {
          const ev = evalCaught(e, '播放历史上报失败', '今日听歌打卡已完成');
          if (ev.ok) {
            already = ev.already;
            succeededChannel = ev.detail;
          } else {
            lastDetail = ev.detail;
          }
        }
      }

      if (!succeededChannel) {
        try {
          const gradeRes = await ctx.kugou.callRoute('/user/grade/info', { d_sec: 0, diff_sec: 180 }, { userid });
          const ev = evalResp(gradeRes, '听歌时长上报未成功', '已通过听歌时长上报完成');
          if (ev.ok) {
            already = ev.already;
            succeededChannel = ev.detail;
          } else {
            lastDetail = ev.detail;
          }
        } catch (e) {
          const ev = evalCaught(e, '听歌时长上报失败', '今日听歌打卡已完成');
          if (ev.ok) {
            already = ev.already;
            succeededChannel = ev.detail;
          } else {
            lastDetail = ev.detail;
          }
        }
      }

      try {
        const legacyRes = await ctx.kugou.callRoute('/youth/listen/song', { mixsongid: safeId }, { userid });
        if (!succeededChannel) {
          const ev = evalResp(legacyRes, '听歌打卡未成功', '听歌打卡已完成');
          if (ev.ok) {
            already = ev.already;
            succeededChannel = ev.detail;
          }
        }
      } catch {
        // non-blocking
      }

      if (succeededChannel) {
        return { ok: true, already, status: already ? 'already' : 'success', detail: succeededChannel };
      }
      return { ok: false, already: false, status: 'failed', detail: lastDetail };
    }

    async function runForUser(userid, silent = false) {
      if (!silent) {
        await clearRiskBlock(userid);
      } else if (getActiveRiskBlock(userid)) {
        return false;
      }

      const today = formatDate();
      const steps = [
        { label: '基础畅听 VIP', status: 'running', detail: '领取中…' },
        { label: '特权升级同步', status: 'idle', detail: '' },
      ];
      if (config.enableConceptTasks) {
        steps.push({ label: '概念版广告打卡', status: 'idle', detail: '' });
        steps.push({ label: '概念版听歌打卡', status: 'idle', detail: '' });
      }
      stepsByUser[userid] = steps;
      ctx.ui.refreshPanel();

      const abortRisk = async (riskInfo) => {
        const entry = await tripRiskBlock(userid, riskInfo);
        lastNoticeTone = 'warning';
        lastNotice = buildRiskNoticeText(entry);
        logWarn(`账号 ${userid} 在 ${riskInfo.route || '签到接口'} 触发酷狗风控 (${riskInfo.eventId || riskInfo.errorCode})，已自动冷却 12 小时`);
        if (!silent) ctx.ui.toast('当前账号触发酷狗活动风控，已暂停自动签到 12 小时');
        ctx.ui.refreshPanel();
        return false;
      };

      let s1;
      try {
        const r1 = await ctx.kugou.callRoute('/youth/day/vip', { receive_day: today }, { userid });
        s1 = evalResp(r1, '基础畅听领取失败', '已领取 1 天畅听 VIP', '/youth/day/vip');
      } catch (e) {
        s1 = evalCaught(e, '基础畅听领取失败', '今日已领取，明天再来', '/youth/day/vip');
      }
      steps[0] = { label: '基础畅听 VIP', status: s1.status, detail: s1.detail };
      if (s1.risk) return abortRisk(s1.risk);

      steps[1] = { label: '特权升级同步', status: 'running', detail: '升级中…' };
      ctx.ui.refreshPanel();
      let s2;
      try {
        const r2 = await ctx.kugou.callRoute('/youth/day/vip/upgrade', {}, { userid });
        s2 = evalResp(r2, '特权升级未成功', '特权已升级', '/youth/day/vip/upgrade');
      } catch (e) {
        s2 = evalCaught(e, '特权升级失败', '今日特权已升级', '/youth/day/vip/upgrade');
      }
      steps[1] = { label: '特权升级同步', status: s2.status, detail: s2.detail };
      if (s2.risk) return abortRisk(s2.risk);

      let s3 = { ok: false, already: false, risk: null, status: 'skipped', detail: '已关闭' };
      let s4 = { ok: false, already: false, risk: null, status: 'skipped', detail: '已关闭' };
      if (config.enableConceptTasks) {
        steps[2] = { label: '概念版广告打卡', status: 'running', detail: '执行中…' };
        ctx.ui.refreshPanel();
        try {
          const r3 = await ctx.kugou.callRoute('/youth/vip', {}, { userid });
          s3 = evalResp(r3, '广告打卡未成功', '广告打卡已完成', '/youth/vip');
        } catch (e) {
          s3 = evalCaught(e, '广告打卡失败', '今日广告打卡已完成', '/youth/vip');
        }
        steps[2] = { label: '概念版广告打卡', status: s3.status, detail: s3.detail };
        if (s3.risk) return abortRisk(s3.risk);

        steps[3] = { label: '概念版听歌打卡', status: 'running', detail: '上报中…' };
        ctx.ui.refreshPanel();
        s4 = await runConceptListenChain(userid);
        steps[3] = { label: '概念版听歌打卡', status: s4.status, detail: s4.detail };
      }

      const ok = s1.ok || s2.ok || (config.enableConceptTasks && (s3.ok || s4.ok));
      const rec = ensureUserRecord(userid);
      if (ok) {
        if (!rec.claimed.includes(today)) rec.claimed.push(today);
        rec.failed = rec.failed.filter((d) => d !== today);
      } else if (!rec.claimed.includes(today) && !rec.failed.includes(today)) {
        rec.failed.push(today);
      }
      await ctx.storage.set(HISTORY_KEY, history);

      await Promise.all([
        Promise.resolve(ctx.kugou.refreshAccount(userid)).catch(() => {}),
        syncCloudState(userid, true).catch(() => {}),
      ]);

      if (ok) {
        lastNoticeTone = 'success';
        lastNotice = s1.already && s2.already
          ? '今日畅听与特权均已完成，无需重复领取'
          : `今日签到同步完成（${s1.detail || s2.detail || '成功'}）`;
        logInfo(lastNotice);
      } else {
        lastNoticeTone = 'error';
        lastNotice = `签到未完成：${s1.detail || s2.detail}`;
        logWarn(lastNotice);
      }
      if (!silent) ctx.ui.toast(lastNotice);
      ctx.ui.refreshPanel();
      return ok;
    }

    async function handleClaimActive(silent = false) {
      const acc = ctx.kugou.getActiveAccount();
      if (!acc) {
        if (!silent) ctx.ui.toast('请先在档案页登录酷狗账号');
        return;
      }
      if (running) return;
      running = true;
      ctx.ui.refreshPanel();
      try {
        await runForUser(acc.userid, silent);
      } finally {
        running = false;
        ctx.ui.refreshPanel();
      }
    }

    async function handleClaimAll() {
      const list = ctx.kugou.listAccounts();
      if (!list.length) {
        ctx.ui.toast('请先登录至少一个账号');
        return;
      }
      if (running) return;
      running = true;
      ctx.ui.refreshPanel();
      let okCount = 0;
      try {
        for (const acc of list) {
          const ok = await runForUser(acc.userid, true);
          if (ok) okCount += 1;
        }
        ctx.ui.toast(`多账号轮签完成：成功 ${okCount}/${list.length}`);
      } finally {
        running = false;
        ctx.ui.refreshPanel();
      }
    }

    function getAutoTargets(preferredUserid = '') {
      let list = [];
      try {
        list = typeof ctx.kugou.listAccounts === 'function' ? ctx.kugou.listAccounts() || [] : [];
      } catch {
        list = [];
      }
      if (!list.length && preferredUserid) {
        list = [{ userid: String(preferredUserid), nickname: '酷狗账号' }];
      }
      if (!list.length) {
        const active = ctx.kugou.getActiveAccount();
        if (active) list = [active];
      }
      return list.filter((acc) => acc && acc.userid);
    }

    // Opt-in silent check-in: only runs when the user has turned on the switch.
    // Runs once per account per app process on launch/login, plus a short bootstrap fallback.
    async function autoClaimOnStart(reason = 'launch', preferredUserid = '') {
      if (!config.autoRunOnLaunch) return;
      if (autoClaiming || running) return;
      const targets = getAutoTargets(preferredUserid);
      if (!targets.length) return;
      const today = formatDate();
      const pending = targets.filter((acc) => {
        const key = `${acc.userid}:${today}`;
        return !autoAttempted.has(key) && !getActiveRiskBlock(acc.userid);
      });
      if (!pending.length) return;
      for (const acc of pending) autoAttempted.add(`${acc.userid}:${today}`);
      autoClaiming = true;
      running = true;
      ctx.ui.refreshPanel();
      let okCount = 0;
      try {
        for (const acc of pending) {
          try {
            const ok = await runForUser(acc.userid, true);
            if (ok) okCount += 1;
          } catch (e) {
            logWarn(`账号 ${acc.userid} 自动签到异常：${getErrorMsg(e, '请稍后重试')}`);
          }
        }
        if (okCount > 0) {
          lastNoticeTone = 'success';
          lastNotice = `软件运行自动签到完成：成功 ${okCount}/${pending.length}`;
        } else {
          lastNoticeTone = 'warning';
          lastNotice = `软件运行自动签到未成功：0/${pending.length}，可手动点击一键今日签到重试`;
        }
        logInfo(`自动静默签到（${reason}）：${okCount}/${pending.length}`);
      } finally {
        autoClaiming = false;
        running = false;
        ctx.ui.refreshPanel();
      }
    }

    if (typeof ctx.onAppLaunch === 'function') {
      ctx.onAppLaunch(() => autoClaimOnStart('launch'));
    }
    if (typeof ctx.onAuthLogin === 'function') {
      ctx.onAuthLogin((userid) => autoClaimOnStart('login', String(userid || '')));
    }
    const autoFallbackTimer = setTimeout(() => {
      void autoClaimOnStart('bootstrap');
    }, AUTO_FALLBACK_DELAY_MS);
    autoFallbackCleanup = () => clearTimeout(autoFallbackTimer);

    ctx.registerPanel({
      getBadge() {
        const acc = ctx.kugou.getActiveAccount();
        if (!acc) return { text: '未登录', tone: 'muted' };
        if (getActiveRiskBlock(acc.userid)) {
          return { text: '风控冷却中', tone: 'warning' };
        }
        const rec = ensureUserRecord(acc.userid);
        const claimedToday = rec.claimed.includes(formatDate());
        const streak = calcStreak(rec.claimed);
        if (claimedToday) {
          return { text: streak > 1 ? `已签 · ${streak}天` : '今日已签 ✓', tone: 'success' };
        }
        return { text: '今日待签', tone: 'accent' };
      },

      render() {
        const acc = ctx.kugou.getActiveAccount();
        const accounts = ctx.kugou.listAccounts();
        if (!acc) {
          return {
            sections: [
              {
                blocks: [
                  {
                    type: 'notice',
                    tone: 'info',
                    title: '请先登录酷狗账号',
                    text: '在「我的」登录账号后，即可一键领取每日畅听 VIP 并同步月度打卡记录。',
                  },
                ],
              },
            ],
          };
        }

        const riskBlock = getActiveRiskBlock(acc.userid);
        const syncingCloud = Boolean(cloudSyncPromises[acc.userid]);
        const syncingBenefits = Boolean(vipSyncPromises[acc.userid]);
        const lastSyncAt = lastSyncedMap[acc.userid] || 0;
        if (!syncingCloud && !riskBlock && Date.now() - lastSyncAt > 45_000) {
          void syncCloudState(acc.userid, true);
        }

        const rec = ensureUserRecord(acc.userid);
        const today = formatDate();
        const claimedToday = rec.claimed.includes(today);
        const streak = calcStreak(rec.claimed);
        const cal = buildCalendar(rec.claimed, rec.failed);
        const userKey = String(acc.userid);
        const tiers = benefitsCache[userKey]
          || (savedBenefits[userKey] && savedBenefits[userKey].tiers)
          || null;
        // Notice blocks wrap long text on phones/desktops; kv-grid truncates to one line.
        const benefitBlocks = VIP_TIER_META.map((meta) => {
          const tier = tiers && tiers[meta.key];
          return {
            type: 'notice',
            tone: tier && tier.active ? 'success' : 'info',
            title: meta.label,
            text: tiers ? formatBenefitTier(tier) : '正在读取权益状态…',
          };
        });
        const activeBenefitCount = tiers
          ? VIP_TIER_META.filter((meta) => tiers[meta.key] && tiers[meta.key].active).length
          : 0;
        const listenTier = tiers && tiers.listenVip;

        const endTimeStr = (listenTier && listenTier.active && listenTier.endTime)
          || expiryCache[userKey]
          || acc.tvipEndTime
          || acc.vipEndTime
          || '';
        let remainDays = '--';
        if (endTimeStr) {
          const ts = Date.parse(String(endTimeStr).replace(/-/g, '/'));
          if (!Number.isNaN(ts)) {
            remainDays = String(Math.max(0, Math.ceil((ts - Date.now()) / (24 * 3600 * 1000))));
          }
        }

        const actionButtons = [
          {
            id: 'claim-active',
            label: running ? '签到中…' : claimedToday ? '今日已签 · 核验' : '一键今日签到',
            action: 'claim_active',
            variant: 'primary',
            loading: running,
          },
        ];
        if (accounts.length > 1) {
          actionButtons.push({
            id: 'claim-all',
            label: `全号轮签 (${accounts.length})`,
            action: 'claim_all',
            variant: 'secondary',
            disabled: running,
          });
        } else {
          actionButtons.push({
            id: 'sync-cloud',
            label: syncingCloud ? '同步中…' : '刷新云端日历',
            action: 'sync_cloud',
            variant: 'secondary',
            loading: syncingCloud,
            disabled: running,
          });
        }

        const primaryBlocks = [
          {
            type: 'hero-stat',
            label: `${acc.nickname} · 畅听剩余`,
            value: remainDays,
            unit: '天',
            sub: endTimeStr ? `有效期至 ${endTimeStr}` : '点击下方按钮同步最新权益状态',
            badge: `连签 ${streak} 天`,
          },
          { type: 'button-row', buttons: actionButtons },
        ];

        if (riskBlock) {
          primaryBlocks.push({
            type: 'notice',
            tone: 'warning',
            title: '该账号触发酷狗活动风控，已暂停自动签到',
            text: buildRiskNoticeText(riskBlock),
          });
        } else if (lastNotice) {
          primaryBlocks.push({ type: 'notice', tone: lastNoticeTone, text: lastNotice });
        }
        const steps = stepsByUser[acc.userid] || [];
        if (steps.length) {
          primaryBlocks.push({ type: 'steps', items: steps });
        }

        const benefitsNotice = tiers
          ? `当前共 ${activeBenefitCount} 项会员权益生效中；数据随云端同步每 45 秒自动刷新，也可手动刷新。`
          : '正在读取当前账号的酷狗会员权益，请稍候或点击「刷新会员权益」。';

        return {
          sections: [
            { title: '今日打卡', blocks: primaryBlocks },
            {
              title: '酷狗会员权益矩阵',
              blocks: [
                ...benefitBlocks,
                {
                  type: 'button-row',
                  buttons: [
                    {
                      id: 'refresh-benefits',
                      label: syncingBenefits ? '刷新中…' : '刷新会员权益',
                      action: 'refresh_benefits',
                      variant: 'secondary',
                      loading: syncingBenefits,
                      disabled: running && !syncingBenefits,
                    },
                  ],
                },
                { type: 'notice', tone: 'info', text: benefitsNotice },
              ],
            },
            { title: '本月打卡日历', blocks: [{ type: 'calendar', title: cal.title, cells: cal.cells }] },
            {
              title: '自动化设置',
              blocks: [
                {
                  type: 'toggle',
                  id: 'autoRunOnLaunch',
                  label: '软件运行自动静默签到',
                  sub: config.autoRunOnLaunch
                    ? '已开启：弥音启动或新账号登录时自动签到'
                    : '首次安装默认关闭，开启后才会自动签到',
                  value: Boolean(config.autoRunOnLaunch),
                  action: 'toggle_config',
                },
                {
                  type: 'toggle',
                  id: 'enableConceptTasks',
                  label: '附加概念版任务链路',
                  sub: '额外执行广告与听歌打卡上报',
                  value: Boolean(config.enableConceptTasks),
                  action: 'toggle_config',
                },
              ],
            },
          ],
        };
      },

      async onAction(action, payload) {
        if (action === 'claim_active') {
          await handleClaimActive(false);
          return;
        }
        if (action === 'claim_all') {
          await handleClaimAll();
          return;
        }
        if (action === 'sync_cloud') {
          const acc = ctx.kugou.getActiveAccount();
          if (acc) await syncCloudState(acc.userid, false);
          return;
        }
        if (action === 'refresh_benefits') {
          const acc = ctx.kugou.getActiveAccount();
          if (!acc) {
            ctx.ui.toast('请先在档案页登录酷狗账号');
            return;
          }
          await syncVipMatrix(acc.userid, false);
          return;
        }
        if (action === 'toggle_config' && payload && typeof payload.id === 'string') {
          if (payload.id !== 'enableConceptTasks' && payload.id !== 'autoRunOnLaunch') return;
          const next = { ...config, configVersion: CONFIG_VERSION };
          if (payload.id === 'enableConceptTasks') next.enableConceptTasks = Boolean(payload.value);
          if (payload.id === 'autoRunOnLaunch') next.autoRunOnLaunch = Boolean(payload.value);
          config = next;
          await ctx.storage.set(CONFIG_KEY, config);
          ctx.ui.refreshPanel();
          if (payload.id === 'autoRunOnLaunch' && config.autoRunOnLaunch) {
            // Turning the switch on takes effect immediately for the current run.
            void autoClaimOnStart('toggle');
          }
        }
      },
    });
  },

  teardown() {
    if (autoFallbackCleanup) {
      autoFallbackCleanup();
      autoFallbackCleanup = null;
    }
  },
});
