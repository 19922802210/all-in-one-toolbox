// 从 index.html 提取 qrlib 与 core 脚本,在 vm 沙箱运行,返回 TOOLS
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
vm.runInContext(block('core'), ctx);
module.exports = { TOOLS: vm.runInContext('TOOLS', ctx), html };
