#!/usr/bin/env node
// 把本仓库 templates/*.md 复制到 herdr-core 的模板目录。
// 跨平台：Windows 用 %APPDATA%\herdr-core\templates，macOS/Linux 用 ~/.config/herdr-core/templates；
// 设置 XDG_CONFIG_HOME 时优先使用它（两个平台都生效）。

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..');
const srcDir = path.join(repoRoot, 'templates');

function templatesDir() {
  const xdg = process.env.XDG_CONFIG_HOME;
  if (xdg) return path.join(xdg, 'herdr-core', 'templates');
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    return path.join(appData, 'herdr-core', 'templates');
  }
  return path.join(os.homedir(), '.config', 'herdr-core', 'templates');
}

const dryRun = process.argv.includes('--dry-run');
const destDir = templatesDir();

if (!fs.existsSync(srcDir)) {
  console.error(`templates 目录不存在：${srcDir}`);
  process.exit(1);
}

const files = fs.readdirSync(srcDir).filter((f) => f.endsWith('.md')).sort();
if (files.length === 0) {
  console.error(`没有模板文件：${srcDir}`);
  process.exit(1);
}

console.log(`源目录：  ${srcDir}`);
console.log(`目标目录：${destDir}`);
if (dryRun) console.log('（dry-run，不写文件）');

if (!dryRun) fs.mkdirSync(destDir, { recursive: true });

for (const name of files) {
  const src = path.join(srcDir, name);
  const dest = path.join(destDir, name);
  const body = fs.readFileSync(src);
  const exists = fs.existsSync(dest);
  const same = exists && Buffer.compare(body, fs.readFileSync(dest)) === 0;
  if (same) {
    console.log(`= ${name}（已是最新）`);
    continue;
  }
  if (dryRun) {
    console.log(`~ ${name}（${exists ? '会备份后覆盖' : '会新建'}）`);
    continue;
  }
  if (exists) {
    const bak = `${dest}.bak-${Date.now()}`;
    fs.copyFileSync(dest, bak);
    console.log(`↩ ${name} 已备份到 ${bak}`);
  }
  fs.writeFileSync(dest, body);
  console.log(`+ ${name}（${exists ? '已覆盖' : '已新建'}）`);
}

console.log('完成。可用 `hc templates` 确认。');
