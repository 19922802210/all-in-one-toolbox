#!/usr/bin/env node
// 为浏览器验收准备 Chromium：先找本机已有的，能启动就用；找不到或启动不了，就自动下载无头 Chromium。
// Prepare Chromium for the browser acceptance: use an existing one if it launches; otherwise download a headless shell.
//
// 用法 / Usage:
//   node tools/acceptance/chromium.js --ensure                 找到或安装，最后一行输出可执行文件路径 / find or install; prints the path on the last line
//   node tools/acceptance/chromium.js --ensure --force-install 跳过查找，直接测试下载流程 / skip searching and test the download path
//
// 下载位置：PLAYWRIGHT_BROWSERS_PATH（如设置），否则 tools/acceptance/.browsers（已被 .gitignore 忽略）。
// Download target: PLAYWRIGHT_BROWSERS_PATH if set, else tools/acceptance/.browsers (git-ignored).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const HERE = __dirname;
const OWN_DIR = path.join(HERE, '.browsers');
// 容器里完整 chrome 会因 crashpad 启动失败，关掉崩溃上报即可 / full chrome dies on crashpad in containers
const LAUNCH_ARGS = ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--disable-crash-reporter', '--disable-crashpad-for-testing'];

const log = (m) => process.stderr.write(m + '\n');

function candidates() {
  const out = [];
  if (process.env.CHROMIUM_PATH) out.push(process.env.CHROMIUM_PATH);
  const roots = [process.env.PLAYWRIGHT_BROWSERS_PATH, OWN_DIR, path.join(os.homedir(), '.cache/ms-playwright'), '/opt/playwright', '/inner_container/opt/playwright', '/ms-playwright'].filter(Boolean);
  const found = [];
  const walk = (d, depth) => {
    let list = [];
    try { list = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
    for (const e of list) {
      const f = path.join(d, e.name);
      if (e.isFile() && /^(chrome-headless-shell|headless_shell|chrome)$/.test(e.name)) found.push(f);
      else if (e.isDirectory() && depth > 0) walk(f, depth - 1);
    }
  };
  roots.forEach((r) => walk(r, 4));
  // 无头 shell 优先 / headless shell first
  found.sort((a, b) => (/headless/.test(path.basename(a)) ? 0 : 1) - (/headless/.test(path.basename(b)) ? 0 : 1));
  out.push(...found);
  // 系统安装的 Chrome / Chromium / system-installed browsers
  for (const n of ['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable']) {
    const r = spawnSync('sh', ['-c', 'command -v ' + n], { encoding: 'utf8' });
    if (r.status === 0 && r.stdout.trim()) out.push(r.stdout.trim());
  }
  return [...new Set(out)].filter((f) => { try { return fs.statSync(f).isFile(); } catch (e) { return false; } });
}

let chromium = null;
function pw() {
  if (!chromium) chromium = require('playwright-core').chromium;
  return chromium;
}

// 真正启动一次并打开页面，确认可用 / launch for real and open a page
async function probe(exe) {
  let b;
  try {
    b = await pw().launch({ executablePath: exe, args: LAUNCH_ARGS, timeout: 30000 });
    const p = await b.newPage();
    await p.setContent('<p>ok</p>');
    const ok = (await p.textContent('p')) === 'ok';
    await b.close();
    return ok ? '' : '页面内容不对 / unexpected page content';
  } catch (e) {
    if (b) await b.close().catch(() => {});
    return e.message.split('\n').filter((l) => l.trim()).slice(0, 3).join(' | ');
  }
}

function cli(args, env) {
  const cliJs = path.join(path.dirname(require.resolve('playwright-core/package.json')), 'cli.js');
  const r = spawnSync(process.execPath, [cliJs, ...args], { env: { ...process.env, ...env }, stdio: ['ignore', 'inherit', 'inherit'], timeout: 900000 });
  return r.status === 0;
}

async function install() {
  const target = process.env.PLAYWRIGHT_BROWSERS_PATH || OWN_DIR;
  log(`下载无头 Chromium 到 / downloading headless Chromium to ${target} ...`);
  const ok = cli(['install', '--only-shell', 'chromium'], { PLAYWRIGHT_BROWSERS_PATH: target });
  if (!ok) { log('下载失败（可能没联网）/ download failed (offline?)'); return null; }
  process.env.PLAYWRIGHT_BROWSERS_PATH = target;
  return target;
}

async function ensure(force) {
  try { pw(); } catch (e) { log('找不到 playwright-core，先运行 acceptance.sh 安装验收依赖 / playwright-core missing'); return null; }
  if (!force) {
    for (const exe of candidates()) {
      const err = await probe(exe);
      if (!err) { log(`使用 / using Chromium: ${exe}`); return exe; }
      log(`跳过不可用的 / skip unusable: ${exe}（${err}）`);
    }
  }
  if (!(await install())) return null;
  const fresh = candidates().filter((f) => f.startsWith(process.env.PLAYWRIGHT_BROWSERS_PATH));
  for (const exe of fresh) {
    let err = await probe(exe);
    if (!err) { log(`使用新下载的 / using downloaded Chromium: ${exe}`); return exe; }
    // 缺系统库时：root 且有 apt-get 就自动补装；否则给出命令 / missing system libraries
    log(`新下载的 Chromium 启动失败 / downloaded Chromium failed to launch: ${err}`);
    const isRoot = typeof process.getuid === 'function' && process.getuid() === 0;
    const hasApt = spawnSync('sh', ['-c', 'command -v apt-get'], { encoding: 'utf8' }).status === 0;
    if (isRoot && hasApt) {
      log('以 root 身份补装 Chromium 依赖的系统库 / installing system libraries for Chromium (root, apt-get) ...');
      if (cli(['install-deps', 'chromium-headless-shell'], {})) {
        err = await probe(exe);
        if (!err) { log(`使用新下载的 / using downloaded Chromium: ${exe}`); return exe; }
      }
    } else {
      log(`缺系统库时请运行 / if system libraries are missing run: sudo node ${path.relative(process.cwd(), path.join(path.dirname(require.resolve('playwright-core/package.json')), 'cli.js'))} install-deps chromium-headless-shell`);
    }
  }
  return null;
}

module.exports = { candidates, probe, ensure, LAUNCH_ARGS };

if (require.main === module) {
  if (process.argv.includes('--ensure')) {
    ensure(process.argv.includes('--force-install')).then((exe) => {
      if (exe) { process.stdout.write(exe + '\n'); process.exit(0); }
      log('没有可用的 Chromium，浏览器验收会被标为“跳过” / no usable Chromium; browser acceptance will be marked skipped');
      process.exit(1);
    });
  } else {
    console.log(candidates().join('\n'));
  }
}
