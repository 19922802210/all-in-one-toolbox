// 从 index.html 提取 qrlib、i18n 与 core 脚本,在 vm 沙箱运行,返回 TOOLS 与 I18N
// i18n 在 vm 里没有 window,默认中文,原有中文断言不变;core 不依赖 DOM,不加载 i18n 时返回文案 key(见 i18n.test.js)
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
function block(id) {
  const m = new RegExp('<script id="' + id + '">([\\s\\S]*?)</script>').exec(html);
  if (!m) throw new Error('找不到脚本块 ' + id);
  return m[1];
}
const ctx = vm.createContext({});
vm.runInContext(block('qrlib'), ctx);
vm.runInContext(block('i18n'), ctx);
vm.runInContext(block('core'), ctx);
module.exports = { TOOLS: vm.runInContext('TOOLS', ctx), I18N: vm.runInContext('I18N', ctx), html, block };
