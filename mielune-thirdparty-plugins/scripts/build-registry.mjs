#!/usr/bin/env node
// 生成 melune-registry.json 并强制校验 SHA-256（改编自 xhd2005/melune-plugins, MIT）
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const PLUGINS_DIR = path.join(ROOT, 'plugins');
const REGISTRY_PATH = path.join(ROOT, 'melune-registry.json');
const CONFIG_PATH = path.join(ROOT, 'source-config.json');
const checkOnly = process.argv.includes('--check');

const config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
const branch = config.branch || 'main';
// 插件源在仓库内的子目录（仓库根 → sourceDir → plugins/...）；根目录发布时留空
const sourceDir = String(config.sourceDir || '').replace(/^\/+|\/+$/g, '');
const dirSegment = sourceDir ? `/${sourceDir}` : '';
const RAW_BASE = `https://raw.githubusercontent.com/${config.owner}/${config.repo}/${branch}${dirSegment}`;
const TREE_BASE = `https://github.com/${config.owner}/${config.repo}/tree/${branch}${dirSegment}`;

function sha256Utf8(content) {
  return crypto.createHash('sha256').update(Buffer.from(content, 'utf8')).digest('hex').toLowerCase();
}

const dirs = fs
  .readdirSync(PLUGINS_DIR, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

const plugins = [];
let hasMismatch = false;

for (const dir of dirs) {
  const pluginDir = path.join(PLUGINS_DIR, dir);
  const manifestPath = path.join(pluginDir, 'melune-plugin.json');
  if (!fs.existsSync(manifestPath)) continue;

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const entry = manifest.entry || 'index.js';
  const entryPath = path.join(pluginDir, entry);
  if (!fs.existsSync(entryPath)) {
    throw new Error(`Missing entry file for ${dir}: ${entryPath}`);
  }

  const code = fs.readFileSync(entryPath, 'utf8');
  if (code.includes('\r')) {
    console.error(`[EOL ERROR] ${dir}: entry contains CR characters; force LF before publishing`);
    hasMismatch = true;
  }
  const digest = sha256Utf8(code);

  if (manifest.sha256 !== digest) {
    if (checkOnly) {
      console.error(`[SHA MISMATCH] ${manifest.id}: manifest=${manifest.sha256} actual=${digest}`);
      hasMismatch = true;
    } else {
      manifest.sha256 = digest;
      fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
    }
  }

  plugins.push({
    ...manifest,
    sha256: digest,
    homepage: `${TREE_BASE}/plugins/${dir}`,
    downloadUrl: `${RAW_BASE}/plugins/${dir}/${entry}`,
  });
}

const registry = {
  protocol: 'melune-registry/v1',
  id: config.registryId || 'my-melune-plugins',
  name: config.registryName || '我的弥音扩展源',
  maintainer: config.maintainer || '忘忧',
  description: '面向 MELUNE v2.6.2+（melune-ext/v1）的整合扩展包：畅听签到 / 多平台歌单迁移 / 曲风电台 / 听歌识曲 / 镜面画廊 / 解灰引擎 / 车队管家 / 插件更新，全部插件附带完整性校验。',
  homepage: TREE_BASE,
  updatedAt: new Date().toISOString().slice(0, 10),
  plugins,
};

const serialized = `${JSON.stringify(registry, null, 2)}\n`;

if (checkOnly) {
  const existing = fs.existsSync(REGISTRY_PATH) ? fs.readFileSync(REGISTRY_PATH, 'utf8') : '';
  const parsedExisting = existing ? JSON.parse(existing) : null;
  if (!parsedExisting || JSON.stringify(parsedExisting.plugins) !== JSON.stringify(registry.plugins)) {
    console.error('[REGISTRY MISMATCH] melune-registry.json is out of sync with plugin bundles');
    hasMismatch = true;
  }
  if (hasMismatch) process.exit(1);
  console.log(`Verified ${plugins.length} melune-ext/v1 plugin(s) cleanly.`);
} else {
  fs.writeFileSync(REGISTRY_PATH, serialized, 'utf8');
  console.log(`Built melune-registry.json with ${plugins.length} plugin(s):`);
  for (const p of plugins) {
    console.log(`  - ${p.id}@${p.version} sha256=${p.sha256.slice(0, 16)}…`);
  }
}