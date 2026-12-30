/* 把 js/i18n.js 的中文字典同步到 HTML 里的无 JS 兜底文本。
   改完文案后运行:node tools/sync-fallback.js
   - data-i18n="key" 且内部只有纯文本的元素:替换文本
   - data-i18n-attr="attr:key;..." 的元素:替换对应属性值
   只改这两类位置,不动其他 HTML。测试会检查二者一致。 */
'use strict';
const fs = require('fs');
const path = require('path');
const { zh } = require('../js/i18n.js');

const root = path.join(__dirname, '..');
const pages = ['index.html', 'about.html', '404.html'];
const escText = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s) => escText(s).replace(/"/g, '&quot;');

function sync(html) {
  /* 属性 */
  html = html.replace(/<\w+\b[^>]*\bdata-i18n-attr="([^"]+)"[^>]*>/g, (tag, spec) => {
    for (const pair of spec.split(';')) {
      const i = pair.indexOf(':');
      if (i < 1) continue;
      const attr = pair.slice(0, i).trim(), key = pair.slice(i + 1).trim();
      if (!(key in zh)) throw new Error('缺键 ' + key);
      const re = new RegExp('(\\s' + attr.replace(/[-]/g, '\\-') + '=")[^"]*(")');
      tag = re.test(tag) ? tag.replace(re, (m, a, b) => a + escAttr(zh[key]) + b) : tag.replace(/(\s*\/?>)$/, ' ' + attr + '="' + escAttr(zh[key]) + '"$1');
    }
    return tag;
  });
  /* 文本 */
  html = html.replace(/(<(\w+)\b[^>]*\bdata-i18n="([^"]+)"[^>]*>)([^<]*)(<)/g, (m, open, tagName, key, text, lt) => {
    if (!(key in zh)) throw new Error('缺键 ' + key);
    return open + escText(zh[key]) + lt;
  });
  return html;
}

if (require.main === module) {
  for (const p of pages) {
    const f = path.join(root, p);
    const before = fs.readFileSync(f, 'utf8');
    const after = sync(before);
    if (after !== before) { fs.writeFileSync(f, after); console.log('已更新 ' + p); }
  }
}
module.exports = { sync };
