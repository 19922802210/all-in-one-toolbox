/* 生成社交分享图 assets/og.png(1200×630)。
   设计用 HTML/CSS 写在下面的 page(),文案直接取自 js/i18n.js 的 hero 键,改完文案重跑即可。

   依赖本机的 Chromium(不随仓库提供,也不联网下载):
     - playwright-core:通过 NODE_PATH 或全局安装可 require 到即可;
     - CHROMIUM_PATH:Chromium / Chrome / chrome-headless-shell 可执行文件路径。
   中文字形:图里有一行中文。机器上有中文字体(macOS PingFang、Windows 微软雅黑、Linux Noto CJK)时直接可用;
   没有时用 --font-dir 指向含 Noto Sans SC woff2 的目录(如 @fontsource/noto-sans-sc/files),
   字体只在渲染时读取,不会进入站点。

   用法:
     NODE_PATH=/path/to/node_modules CHROMIUM_PATH=/path/to/chrome node tools/og-image.js [--font-dir DIR] [--html out.html]
   --html 只输出设计稿 HTML,便于在浏览器里预览,不截图。 */
'use strict';
const fs = require('fs');
const path = require('path');
const { zh, en } = require('../js/i18n.js');

const root = path.join(__dirname, '..');
const OUT = path.join(root, 'assets', 'og.png');
const W = 1200, H = 630;

function arg(name) {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : null;
}
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function fontFaces(dir) {
  if (!dir) return '';
  const pick = (re) => fs.readdirSync(dir).filter((f) => re.test(f));
  const faces = [];
  for (const w of [400, 700, 800]) {
    for (const f of pick(new RegExp('-(chinese-simplified|latin)-' + w + '-normal\\.woff2$'))) {
      const data = fs.readFileSync(path.join(dir, f)).toString('base64');
      faces.push(`@font-face{font-family:"OG Sans";font-weight:${w};src:url(data:font/woff2;base64,${data}) format("woff2");}`);
    }
  }
  if (!faces.length) throw new Error('--font-dir 里没有找到 *-chinese-simplified-/latin-{400,700,800}-normal.woff2');
  return faces.join('\n');
}

function page(faces) {
  const font = (faces ? '"OG Sans",' : '') + 'ui-sans-serif,system-ui,-apple-system,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC","Noto Sans SC",sans-serif';
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
${faces}
*{box-sizing:border-box;margin:0}
html,body{width:${W}px;height:${H}px;overflow:hidden}
body{background:#0f1013;color:#f2f1ed;font-family:${font};position:relative}
.grid{position:absolute;inset:0;background-image:linear-gradient(rgba(242,241,237,.07) 1px,transparent 1px),linear-gradient(90deg,rgba(242,241,237,.07) 1px,transparent 1px);background-size:64px 64px;-webkit-mask-image:radial-gradient(ellipse at 30% 45%,#000 15%,transparent 72%)}
.ring{position:absolute;right:96px;top:92px;width:230px;height:230px;border-radius:50%;border:3px solid #ff7a50;opacity:.55}
.ring::after{content:"";position:absolute;left:62%;top:44%;width:34px;height:34px;border-radius:50%;background:#ff7a50}
.box{position:absolute;left:88px;top:76px;right:88px;bottom:70px;display:flex;flex-direction:column}
.brand{display:flex;align-items:center;gap:18px;font-weight:800;font-size:36px;letter-spacing:.02em}
.brand svg{width:56px;height:56px}
.eyebrow{margin-top:auto;color:#ff7a50;font-weight:700;font-size:22px;letter-spacing:.16em;text-transform:uppercase}
h1{margin-top:18px;font-size:86px;line-height:1.04;font-weight:800;letter-spacing:-.02em}
h1 span{display:block}
h1 .hl{color:#ff7a50}
.zh{margin-top:26px;color:#a4a4ae;font-size:32px;font-weight:400}
.bar{position:absolute;left:0;bottom:0;width:100%;height:10px;background:#e4572e}
</style></head><body>
<div class="grid"></div><div class="ring"></div>
<div class="box">
  <div class="brand"><svg viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#e4572e"/><circle cx="16" cy="16" r="7" fill="none" stroke="#fff" stroke-width="3"/></svg>Xiaoding Studio</div>
  <p class="eyebrow">${esc(en['hero.eyebrow'])}</p>
  <h1><span>${esc(en['hero.t1'])}</span><span class="hl">${esc(en['hero.t2'])}</span></h1>
  <p class="zh" lang="zh-CN">${esc(zh['hero.t1'] + zh['hero.t2'])}</p>
</div>
<div class="bar"></div>
</body></html>`;
}

async function main() {
  const html = page(fontFaces(arg('--font-dir')));
  const htmlOut = arg('--html');
  if (htmlOut) { fs.writeFileSync(htmlOut, html); console.log('已写出设计稿 ' + htmlOut); return; }
  const exe = process.env.CHROMIUM_PATH;
  if (!exe || !fs.existsSync(exe)) throw new Error('请用 CHROMIUM_PATH 指定本机 Chromium 可执行文件');
  const { chromium } = require('playwright-core');
  const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--disable-gpu'] });
  try {
    const pg = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    /* 设计稿不加载任何网络资源 */
    await pg.route('**/*', (r) => (r.request().url().startsWith('data:') ? r.continue() : r.abort()));
    await pg.setContent(html, { waitUntil: 'load' });
    await pg.evaluate(() => document.fonts.ready);
    const fit = await pg.evaluate(() => {
      const b = document.querySelector('.box').getBoundingClientRect();
      return [...document.querySelectorAll('.box > *, h1 span')].every((e) => { const r = e.getBoundingClientRect(); return r.right <= b.right + 1 && r.bottom <= b.bottom + 1; });
    });
    if (!fit) throw new Error('文案超出画面,请缩短文案或调小字号');
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    await pg.screenshot({ path: OUT, type: 'png' });
  } finally {
    await browser.close();
  }
  const buf = fs.readFileSync(OUT);
  console.log(`已生成 ${path.relative(root, OUT)}:${buf.readUInt32BE(16)}×${buf.readUInt32BE(20)},${(buf.length / 1024).toFixed(1)} KB`);
}

if (require.main === module) main().catch((e) => { console.error(e.message || e); process.exit(1); });
module.exports = { page };
