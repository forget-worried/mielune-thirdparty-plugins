// 一起听 · 自建中继参考服务端（零依赖，Node.js 18+）
// ----------------------------------------------------------------------------
// 用途：为 melune-listen-together 插件提供房间状态中转。房主把当前曲目 + 播放/暂停
// 状态推到本服务，客人轮询拉取并在本机对齐同一首、镜像播放/暂停。
//
// 运行：
//   node scripts/relay-server.mjs
//   PORT=8787 DATA_FILE=./rooms.json node scripts/relay-server.mjs
//
// 部署：把本文件放到任意能被两台手机访问到的公网机器 / 容器 / Serverless 节点，
//   启动后在插件「中继服务地址」填根地址，例如 https://your-relay.example.com
//   （不要带 /rooms 后缀，插件会自动拼接 /rooms/<口令>）。
//
// HTTP 契约（与插件 index.js 对齐）：
//   GET  /rooms/:code        → 200 房间状态 JSON；不存在 → 404
//   PUT  /rooms/:code        → 写入房间状态，body 为状态 JSON，返回 { ok: true }
//   POST /rooms/:code        → 同 PUT（兼容不支持 PUT 的托管环境）
//   GET  /health             → 200 { ok: true }
//
// 状态 JSON 示例：
//   {
//     "v": 1,
//     "code": "ABC123",
//     "role": "host",
//     "track": { "title": "晴天", "artist": "周杰伦", "hash": "...", "album": "", "coverUrl": "", "duration": 269, "keyword": "晴天 周杰伦", "platform": "netease" },
//     "playing": true,
//     "ts": 1733111111111
//   }
//
// 说明：本服务只中转“曲目标识 + 播放/暂停”，不传输音频流；播放进度位置由各自
// 本机播放器维护，插件沙箱无法跨端读写进度，因此不做逐句进度同步。

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const PORT = Number(process.env.PORT || 8787);
const DATA_FILE = process.env.DATA_FILE ? path.resolve(process.env.DATA_FILE) : '';
const ROOM_TTL_MS = 60 * 60 * 1000; // 房间状态保留 1 小时
const MAX_BODY_BYTES = 16 * 1024;

/** @type {Map<string, { state: any; savedAt: number }>} */
const rooms = new Map();

function loadPersisted() {
  if (!DATA_FILE || !fs.existsSync(DATA_FILE)) return;
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const obj = JSON.parse(raw);
    for (const [code, entry] of Object.entries(obj || {})) {
      if (entry && entry.state) rooms.set(code, entry);
    }
  } catch (err) {
    console.warn('[relay] 读取持久化文件失败：', err.message);
  }
}

function persist() {
  if (!DATA_FILE) return;
  try {
    const obj = Object.fromEntries(rooms.entries());
    fs.writeFileSync(DATA_FILE, JSON.stringify(obj), 'utf8');
  } catch (err) {
    console.warn('[relay] 写入持久化文件失败：', err.message);
  }
}

function cleanup() {
  const now = Date.now();
  let changed = false;
  for (const [code, entry] of rooms) {
    if (now - entry.savedAt > ROOM_TTL_MS) {
      rooms.delete(code);
      changed = true;
    }
  }
  if (changed) persist();
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,PUT,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const method = req.method.toUpperCase();

  if (method === 'OPTIONS') {
    sendJson(res, 204, {});
    return;
  }

  if (url.pathname === '/health') {
    sendJson(res, 200, { ok: true, rooms: rooms.size });
    return;
  }

  const roomMatch = url.pathname.match(/^\/rooms\/([A-Za-z0-9_-]+)$/);
  if (!roomMatch) {
    sendJson(res, 404, { ok: false, error: 'not found' });
    return;
  }
  const code = roomMatch[1];

  if (method === 'GET') {
    const entry = rooms.get(code);
    if (!entry) {
      sendJson(res, 404, { ok: false, error: 'room not found' });
      return;
    }
    sendJson(res, 200, entry.state);
    return;
  }

  if (method === 'PUT' || method === 'POST') {
    try {
      const raw = await readBody(req);
      const state = raw ? JSON.parse(raw) : {};
      if (!state || typeof state !== 'object') throw new Error('invalid json');
      state.code = code;
      state.ts = Number(state.ts || Date.now());
      rooms.set(code, { state, savedAt: Date.now() });
      persist();
      sendJson(res, 200, { ok: true, code });
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err.message });
    }
    return;
  }

  sendJson(res, 405, { ok: false, error: 'method not allowed' });
});

loadPersisted();
setInterval(cleanup, 10 * 60 * 1000);

server.listen(PORT, () => {
  console.log(`[relay] 一起听中继已启动：http://0.0.0.0:${PORT}`);
  console.log(`[relay] 健康检查：http://127.0.0.1:${PORT}/health`);
  if (DATA_FILE) console.log(`[relay] 持久化文件：${DATA_FILE}`);
});
