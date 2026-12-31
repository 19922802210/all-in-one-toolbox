// 设置本机使用的 AppID：node scripts/set-appid.js wx0123456789abcdef
// Set the AppID used on this machine: node scripts/set-appid.js wx0123456789abcdef
//
// 写入 project.private.config.json（已被 .gitignore 忽略，不会提交）。微信开发者工具里
// project.private.config.json 的同名设置优先于 project.config.json。
// Writes project.private.config.json (git-ignored). In WeChat DevTools, settings in
// project.private.config.json override project.config.json.
// 清除 / clear: node scripts/set-appid.js --clear
const fs = require('fs');
const path = require('path');

const FILE = path.resolve(__dirname, '..', 'project.private.config.json');
const APPID_RE = /^wx[0-9a-f]{16}$/;

function read() { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { return {}; } }
function setAppId(arg, file) {
  const target = file || FILE;
  let cfg = {}; try { cfg = JSON.parse(fs.readFileSync(target, 'utf8')); } catch (e) { cfg = {}; }
  if (arg === '--clear') { delete cfg.appid; }
  else {
    const id = String(arg || '').trim();
    if (!APPID_RE.test(id)) throw new Error('AppID 格式应为 wx 加 16 位小写十六进制，例如 wx0123456789abcdef / AppID must be "wx" followed by 16 lowercase hex digits');
    cfg.appid = id;
  }
  fs.writeFileSync(target, JSON.stringify(cfg, null, 2) + '\n');
  return cfg;
}
module.exports = { setAppId, APPID_RE, read };
if (require.main === module) {
  try {
    const cfg = setAppId(process.argv[2]);
    console.log(cfg.appid ? `已写入 / Saved: appid = ${cfg.appid} → project.private.config.json` : '已清除本机 AppID / Cleared local AppID');
    console.log('如果开发者工具已打开本项目，请关闭项目后重新打开。/ If the project is open in DevTools, close and reopen it.');
  } catch (e) { console.error(e.message); process.exit(1); }
}
