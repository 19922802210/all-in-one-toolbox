// 离线合规检查:index.html 不得引用外部 http(s) 资源,必须含全部工具与二维码库来源声明
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const errors = [];

// 去掉 JS 注释与 HTML 注释后再查外链(库头部注释里的来源 URL 允许)
const noComments = html
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '');
const patterns = [
  [/\b(?:src|href|action|poster)\s*=\s*["']?\s*(?:https?:)?\/\//i, 'src/href 外链'],
  [/url\(\s*["']?\s*(?:https?:)?\/\//i, 'CSS url() 外链'],
  [/@import\s+(?:url\()?\s*["']?\s*(?:https?:)?\/\//i, '@import 外链'],
  [/\bimport\s*\(?\s*["']https?:/i, 'JS import 外链'],
  [/\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon)\b/, '网络请求 API'],
  [/<link\b[^>]*\bhref\s*=\s*["']?https?:/i, 'link 外链'],
];
for (const [re, name] of patterns) if (re.test(noComments)) errors.push('发现' + name);

// 版权头与来源声明
if (!/qrcode-generator 1\.4\.4/.test(html) || !/Kazuhiko Arase/.test(html) || !/MIT/.test(html)) errors.push('二维码库头部缺少来源/作者/许可证声明');
if (!/stringToBytesFuncs\['UTF-8'\]/.test(html)) errors.push('未设置二维码 UTF-8 字节函数');
// 11 个工具都在
for (const id of ['timestamp', 'json', 'wordcount', 'textlines', 'textcase', 'url', 'base64', 'password', 'daterange', 'unit', 'qrcode']) {
  if (!new RegExp("id: '" + id + "'").test(html)) errors.push('缺少工具 ' + id);
}
// 脚本块语法
const vm = require('node:vm');
for (const m of html.matchAll(/<script id="(\w+)">([\s\S]*?)<\/script>/g)) {
  try { new vm.Script(m[2]); } catch (e) { errors.push('脚本 ' + m[1] + ' 语法错误:' + e.message); }
}
if (/\u2014/.test(html)) errors.push('含 em dash');
// 界面脚本不得使用 innerHTML/outerHTML/insertAdjacentHTML/document.write(防 XSS,用户数据一律走 textContent)
const ui = (/<script id="ui">([\s\S]*?)<\/script>/.exec(html) || [])[1] || '';
if (!ui) errors.push('缺少 ui 脚本块');
if (/\.(?:innerHTML|outerHTML)\b|insertAdjacentHTML|document\.write/.test(ui)) errors.push('ui 脚本使用了 innerHTML 等 HTML 注入接口');
// 深色主题下原生控件配色与二维码白底
if (!/color-scheme:dark/.test(html)) errors.push('深色主题缺少 color-scheme');
if (!/fillStyle = '#fff'[\s\S]{0,80}fillStyle = '#000'/.test(ui)) errors.push('二维码必须固定黑码白底');
// 主色必须是统一界面规范 v1 的橙色:浅色 #FF7A1A,深色 #FF8A33;样式里不得出现其他 --primary 取值
const style = (/<style>([\s\S]*?)<\/style>/.exec(html) || [])[1] || '';
const block = (sel) => { const i = style.indexOf(sel + '{'); return i < 0 ? '' : style.slice(i, style.indexOf('}', i)); };
const prim = (b) => ((/--primary:\s*([^;}]+)/.exec(b) || [])[1] || '').trim().toUpperCase();
if (prim(block(':root')) !== '#FF7A1A') errors.push('浅色主色必须是规范色 #FF7A1A,当前 ' + (prim(block(':root')) || '未定义'));
if (prim(block(':root[data-theme="dark"]')) !== '#FF8A33') errors.push('深色主色必须是规范色 #FF8A33,当前 ' + (prim(block(':root[data-theme="dark"]')) || '未定义'));
for (const m of style.matchAll(/--primary:\s*([^;}]+)/g)) {
  if (!['#FF7A1A', '#FF8A33'].includes(m[1].trim().toUpperCase())) errors.push('--primary 取值不是规范色:' + m[1].trim());
}

// 中英双语:字典在 <script id="i18n">,zh 与 en 的 key 必须完全一致;boot 脚本要在样式表前设置 <html lang>
const i18nSrc = (/<script id="i18n">([\s\S]*?)<\/script>/.exec(html) || [])[1] || '';
if (!i18nSrc) errors.push('缺少 i18n 字典脚本块');
else {
  try {
    const I18N = vm.runInNewContext(i18nSrc + ';I18N', {});
    const zk = Object.keys(I18N.dict.zh), ek = Object.keys(I18N.dict.en);
    const onlyZh = zk.filter((k) => !(k in I18N.dict.en)), onlyEn = ek.filter((k) => !(k in I18N.dict.zh));
    if (onlyZh.length) errors.push('en 字典缺少 key:' + onlyZh.join(', '));
    if (onlyEn.length) errors.push('zh 字典缺少 key:' + onlyEn.join(', '));
  } catch (e) { errors.push('i18n 字典无法运行:' + e.message); }
}
const boot = (/<script id="boot">([\s\S]*?)<\/script>/.exec(html) || [])[1] || '';
if (!/webtoolset\.lang/.test(boot) || !/setAttribute\('lang'/.test(boot)) errors.push('boot 脚本没有按语言设置 <html lang>');

if (errors.length) { console.error('检查失败:\n- ' + errors.join('\n- ')); process.exit(1); }
console.log('check 通过:无外链,11 个工具齐全,二维码库来源完整,ui 无 innerHTML,深色主题与二维码配色正确,主色为规范色,中英字典 key 一致');
