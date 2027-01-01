// 打包成可直接导入微信开发者工具的 zip：node scripts/pack.js [输出目录]
// Build a zip that imports straight into WeChat DevTools: node scripts/pack.js [outDir]
//
// - 纯 Node 实现，不依赖 zip / PowerShell，Windows、macOS、Linux 生成的 zip 结构一致。
//   Pure Node (zlib), so the zip is identical on every OS.
// - zip 里只有一个顶层文件夹 all-in-one-toolbox/，解压后在开发者工具里「导入」选这个文件夹。
//   The zip holds one top-level folder, all-in-one-toolbox/; import that folder in DevTools.
// - project.config.json 不写 appid：导入时开发者工具会让你在弹窗里填自己的 AppID。
//   project.config.json has no appid, so DevTools asks for your own AppID in the import dialog.
// - 不打包个人文件：project.private.config.json（含你本机填的 AppID）、、node_modules、测试与脚本。
//   Personal files are never packed: project.private.config.json (your AppID), node_modules, tests, scripts.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const projectDir = path.resolve(__dirname, '..');
const NAME = path.basename(projectDir);
const EXCLUDE_TOP = new Set(['project.private.config.json', 'config.js', 'test', 'scripts', 'cloudfunctions', '.kiro', 'package.json', 'package-lock.json', '进度.md']);
const EXCLUDE_ANY = new Set(['.git', 'node_modules', '.DS_Store', 'Thumbs.db']);
const EXCLUDE_SUFFIX = ['.log', '.zip'];

// src：要打包的目录，默认是本项目；单测传入临时副本，避免往真实项目目录里写文件
function listFiles(src = projectDir) {
  const out = [];
  (function walk(dir, rel) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const r = rel ? rel + '/' + e.name : e.name;
      if (!rel && EXCLUDE_TOP.has(e.name)) continue;
      if (EXCLUDE_ANY.has(e.name) || EXCLUDE_SUFFIX.some((s) => e.name.endsWith(s))) continue;
      if (e.isDirectory()) walk(path.join(dir, e.name), r);
      else if (e.isFile()) out.push(r);
    }
  })(src, '');
  return out;
}

// CRC32
const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function crc32(buf) { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

// project.config.json：去掉 appid（以及游客模式占位），其余设置原样
function projectConfig(buf) {
  const cfg = JSON.parse(buf.toString('utf8'));
  delete cfg.appid;
  return Buffer.from(JSON.stringify(cfg, null, 2) + '\n', 'utf8');
}

function buildZip(files, src = projectDir) {
  const parts = []; const central = []; let offset = 0;
  const DOS_TIME = 0, DOS_DATE = (2026 - 1980) << 9 | 12 << 5 | 31; // 固定时间，zip 可重复生成
  for (const rel of files) {
    // Never include a user's local config; ship the placeholder under the static import name.
    let data = fs.readFileSync(path.join(src, rel === 'config.js' ? 'config.example.js' : rel));
    if (rel === 'project.config.json') data = projectConfig(data);
    const name = Buffer.from(NAME + '/' + rel, 'utf8');
    // Info-ZIP Unicode Path 扩展字段：老版本 unzip 不认 UTF-8 标志时也能还原中文文件名
    const up = Buffer.alloc(9); up.writeUInt16LE(0x7075, 0); up.writeUInt16LE(5 + name.length, 2); up.writeUInt8(1, 4); up.writeUInt32LE(crc32(name), 5);
    const extra = Buffer.concat([up, name]);
    const comp = zlib.deflateRawSync(data, { level: 9 });
    const useDeflate = comp.length < data.length;
    const body = useDeflate ? comp : data;
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(useDeflate ? 8 : 0, 8); local.writeUInt16LE(DOS_TIME, 10); local.writeUInt16LE(DOS_DATE, 12);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(body.length, 18); local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26); local.writeUInt16LE(extra.length, 28);
    parts.push(local, name, extra, body);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(0x0800, 8);
    cen.writeUInt16LE(useDeflate ? 8 : 0, 10); cen.writeUInt16LE(DOS_TIME, 12); cen.writeUInt16LE(DOS_DATE, 14);
    cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(body.length, 20); cen.writeUInt32LE(data.length, 24);
    cen.writeUInt16LE(name.length, 28); cen.writeUInt16LE(extra.length, 30); cen.writeUInt32LE(offset, 42);
    central.push(cen, name, extra);
    offset += local.length + name.length + extra.length + body.length;
  }
  const cenBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cenBuf.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, cenBuf, end]);
}

function pack(outDir, src = projectDir) {
  const files = listFiles(src);
  if (!files.includes('config.example.js')) throw new Error('missing config.example.js');
  files.push('config.js');
  if (!files.includes('project.config.json') || !files.includes('app.json')) throw new Error('缺少 project.config.json 或 app.json / missing project.config.json or app.json');
  const dir = path.resolve(outDir || path.dirname(projectDir));
  fs.mkdirSync(dir, { recursive: true });
  const out = path.join(dir, NAME + '.zip');
  fs.writeFileSync(out, buildZip(files, src));
  return { out, files };
}

module.exports = { pack, listFiles, projectConfig };
if (require.main === module) {
  try {
    const r = pack(process.argv[2]);
    console.log(`已生成 / Created: ${r.out}（${r.files.length} 个文件 / files）`);
    console.log(`解压后在微信开发者工具「导入」里选择文件夹 ${NAME}/，在 AppID 一栏填你自己的小程序 AppID。`);
    console.log(`After unzipping, import the folder ${NAME}/ in WeChat DevTools and enter your own AppID in the AppID field.`);
  } catch (e) { console.error('打包失败 / Pack failed: ' + e.message); process.exit(1); }
}

