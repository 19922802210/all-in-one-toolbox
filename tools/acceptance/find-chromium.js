#!/usr/bin/env node
// 找到一个真的能启动的无头 Chromium；找不到就自动下载（playwright-core 自带的下载器，只下无头 shell，约 110MB）。
// Find a headless Chromium that actually launches; if there is none, download one with playwright-core's own
// installer (headless shell only, about 110 MB).
//
// 用法 / Usage:
//   node tools/acceptance/find-chromium.js            只查找并试启动，打印路径 / locate and test-launch, print the path
//   node tools/acceptance/find-chromium.js --ensure   找不到或启动不了就下载，必要时装系统依赖 / download if needed, then system deps if needed
//   加 --no-install 永远不下载、不装依赖 / add --no-install to never download or install anything
// 成功：最后一行（stdout）是可执行文件路径，退出码 0。失败：stderr 写明原因和下一步怎么做，退出码 3（验收里记为“跳过”）。
// On success the last stdout line is the executable path and the exit code is 0. On failure stderr says why and what to
// do next, exit code 3 (recorded as "skipped" by the acceptance runner).
//
// 查找顺序 / Search order:
//   1. CHROMIUM_PATH
//   2. playwright 的浏览器目录（PLAYWRIGHT_BROWSERS_PATH，默认 ~/.cache/ms-playwright）和常见镜像目录，无头 shell 优先、新版本优先
//      playwright's browser folders (PLAYWRIGHT_BROWSERS_PATH, default ~/.cache/ms-playwright) and common image folders;
//      headless shell first, newest revision first
//   3. 系统里装的 chromium / google-chrome / microsoft-edge / system-installed browsers
// 每个候选都真的启动一次、打开一页再关掉，能启动才算找到。Every candidate is actually launched once.
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const LAUNCH_ARGS = ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--disable-crash-reporter', '--disable-crashpad-for-testing'];
// 下载源：先官方，失败再试国内镜像 / download hosts: official first, then a mirror
const MIRRORS = [null, 'https://npmmirror.com/mirrors/playwright'];

const log = (...a) => console.error(...a);

function loadPlaywright() {
  try {
    return { pw: require('playwright-core'), dir: path.dirname(require.resolve('playwright-core/package.json')) };
  } catch (e) {
    return null;
  }
}

/** playwright 默认把浏览器放在哪 / where playwright keeps browsers by default */
function browserRoots(pw) {
  // ACCEPT_BROWSER_ROOTS=a:b 只在这些目录里找（测试「全新机器」时用）/ search only these folders (to simulate a clean machine)
  if (process.env.ACCEPT_BROWSER_ROOTS) return process.env.ACCEPT_BROWSER_ROOTS.split(path.delimiter).filter(Boolean).map((r) => path.resolve(r));
  const roots = [];
  if (process.env.PLAYWRIGHT_BROWSERS_PATH && process.env.PLAYWRIGHT_BROWSERS_PATH !== '0') roots.push(process.env.PLAYWRIGHT_BROWSERS_PATH);
  if (pw) {
    try {
      // .../ms-playwright/chromium-NNNN/chrome-linux64/chrome → .../ms-playwright
      roots.push(path.resolve(pw.chromium.executablePath(), '..', '..', '..'));
    } catch (e) {
      /* 没装 / not installed */
    }
  }
  const home = os.homedir();
  roots.push(
    path.join(home, '.cache', 'ms-playwright'),
    path.join(home, 'Library', 'Caches', 'ms-playwright'),
    '/ms-playwright',
    '/opt/playwright',
    '/opt/ms-playwright',
    '/inner_container/opt/playwright'
  );
  return [...new Set(roots.map((r) => path.resolve(r)))];
}

function walk(dir, depth, found) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch (e) {
    return;
  }
  for (const e of entries) {
    const f = path.join(dir, e.name);
    if ((e.isFile() || e.isSymbolicLink()) && /^(chrome-headless-shell|headless_shell|chrome|Chromium|Google Chrome for Testing)$/.test(e.name)) found.push(f);
    else if (e.isDirectory() && depth > 0) walk(f, depth - 1, found);
  }
}

function systemBrowsers() {
  const names = ['chromium', 'chromium-browser', 'google-chrome-stable', 'google-chrome', 'chrome', 'microsoft-edge-stable', 'microsoft-edge'];
  const out = [];
  for (const n of names) {
    const r = spawnSync('sh', ['-c', `command -v ${n}`], { encoding: 'utf8' });
    const p = (r.stdout || '').trim();
    if (r.status === 0 && p) out.push(p);
  }
  out.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium');
  return out.filter((p) => fs.existsSync(p));
}

/** 所有候选，按优先级排好 / every candidate in priority order */
function candidates(pw) {
  const list = [];
  if (process.env.CHROMIUM_PATH) list.push({ path: process.env.CHROMIUM_PATH, source: 'CHROMIUM_PATH' });
  const found = [];
  for (const r of browserRoots(pw)) walk(r, 4, found);
  const rev = (f) => Number((/(?:chromium|headless_shell)[^/\\]*?-(\d+)/.exec(f) || [0, 0])[1]);
  const kind = (f) => (/headless/.test(path.basename(f)) ? 0 : 1);
  found.sort((a, b) => kind(a) - kind(b) || rev(b) - rev(a));
  found.forEach((f) => list.push({ path: f, source: 'playwright' }));
  if (!process.env.ACCEPT_BROWSER_ROOTS) systemBrowsers().forEach((f) => list.push({ path: f, source: 'system' }));
  const seen = new Set();
  return list.filter((c) => fs.existsSync(c.path) && !seen.has(c.path) && seen.add(c.path));
}

/** 真的启动一次 / actually launch it once */
async function tryLaunch(pw, exe) {
  let b;
  try {
    b = await pw.chromium.launch({ executablePath: exe, args: LAUNCH_ARGS, timeout: 30000 });
    const p = await b.newPage();
    await p.setContent('<p id="x">ok</p>');
    const t = await p.textContent('#x');
    const version = b.version();
    await b.close();
    return t === 'ok' ? { ok: true, version } : { ok: false, error: 'page did not render' };
  } catch (e) {
    if (b) await b.close().catch(() => {});
    return { ok: false, error: String(e.message || e) };
  }
}

async function firstWorking(pw) {
  const tried = [];
  for (const c of candidates(pw)) {
    const r = await tryLaunch(pw, c.path);
    if (r.ok) return { found: { ...c, version: r.version }, tried };
    tried.push({ ...c, error: r.error.split('\n').find((l) => l.trim()) || r.error });
  }
  return { found: null, tried };
}

function cli(dir, args, extraEnv) {
  const r = spawnSync(process.execPath, [path.join(dir, 'cli.js'), ...args], { stdio: ['ignore', 2, 2], env: { ...process.env, ...extraEnv }, timeout: 15 * 60 * 1000 });
  return r.status === 0;
}

/** 下载无头 shell；官方源不通就换镜像 / download the headless shell; fall back to a mirror */
function download(dir) {
  for (const host of MIRRORS) {
    log(host ? `改用镜像 / trying mirror ${host} …` : '下载无头 Chromium（约 110MB，只需一次）/ downloading headless Chromium (~110 MB, once) …');
    if (cli(dir, ['install', '--only-shell', 'chromium'], host ? { PLAYWRIGHT_DOWNLOAD_HOST: host } : {})) return true;
  }
  return false;
}

const missingLibs = (tried) => tried.some((t) => /shared librar|missing dependencies|libnss|libatk|libgbm|libasound|error while loading/i.test(t.error));
const canInstallSystem = () => process.getuid && (process.getuid() === 0 || spawnSync('sudo', ['-n', 'true']).status === 0);

async function main() {
  const args = process.argv.slice(2);
  const ensure = args.includes('--ensure');
  const noInstall = args.includes('--no-install') || process.env.ACCEPT_NO_INSTALL === '1';
  const pwInfo = loadPlaywright();
  if (!pwInfo) {
    log('SKIP: 找不到 playwright-core；先运行 bash acceptance.sh（会按 lockfile 安装）/ playwright-core not found; run bash acceptance.sh first (installs it from the lockfile)');
    process.exit(3);
  }
  const { pw, dir } = pwInfo;
  if (process.env.CHROMIUM_PATH && !fs.existsSync(process.env.CHROMIUM_PATH)) log(`提示 / note: CHROMIUM_PATH 指向的文件不存在，忽略 / CHROMIUM_PATH does not exist, ignored: ${process.env.CHROMIUM_PATH}`);

  let { found, tried } = await firstWorking(pw);
  if (!found && ensure && !noInstall) {
    if (download(dir)) ({ found, tried } = await firstWorking(pw));
    else log('Chromium 下载失败（官方源和镜像都不通）/ Chromium download failed (official host and mirror)');
  }
  if (!found && ensure && !noInstall && missingLibs(tried)) {
    if (canInstallSystem()) {
      log('Chromium 缺系统库，安装依赖（apt / dnf，需要几分钟）/ Chromium is missing system libraries; installing them …');
      if (cli(dir, ['install-deps', 'chromium-headless-shell'])) ({ found, tried } = await firstWorking(pw));
    } else {
      log('Chromium 缺系统库，需要管理员权限安装 / Chromium is missing system libraries and needs admin rights to install them:');
      log(`  sudo node ${path.join(dir, 'cli.js')} install-deps chromium-headless-shell`);
    }
  }

  if (found) {
    log(`Chromium ${found.version}（${found.source}）`);
    console.log(found.path);
    return;
  }
  log('SKIP: 没有能启动的 Chromium / no Chromium that launches');
  if (!tried.length) log('  没找到任何 Chromium / none found' + (noInstall ? '（已关闭自动下载 / auto-download is off）' : ensure ? '' : '；加 --ensure 自动下载 / add --ensure to download one'));
  tried.slice(0, 4).forEach((t) => log(`  ${t.path}（${t.source}）: ${t.error.slice(0, 200)}`));
  log('  也可以自己指定 / or point to one yourself: CHROMIUM_PATH=/path/to/chrome bash acceptance.sh');
  process.exit(3);
}

if (require.main === module) main();
module.exports = { candidates, tryLaunch, firstWorking, LAUNCH_ARGS };
