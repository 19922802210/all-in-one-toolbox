// 导出「私有精装版」：node scripts/export-private.js [输出目录]
// Export the private deluxe edition: node scripts/export-private.js [outDir]
//
// 私有精装版 = 精装版（本目录）的全部功能 + 允许放私有部署说明/配置示例，放进你自己的私有仓库。
// 这个脚本只复制本目录里能公开的源码，不会读取或写入任何真实环境 ID / AppID；
// config.js、project.private.config.json 始终被忽略，敏感配置只留在本机，不进任何仓库。
// The private deluxe edition is the deluxe app plus private deployment notes, kept in your own private repo.
// This script copies only source that is already public; it never reads or writes real env IDs or AppIDs.
const fs = require('fs');
const path = require('path');

const projectDir = path.resolve(__dirname, '..');
const defaultOut = path.resolve(projectDir, '..', '..', 'all-in-one-toolbox-private');
const outDir = path.resolve(process.argv[2] || defaultOut);

// 和打包脚本一样排除个人文件、测试与脚本；私有版额外带上云函数目录和部署说明
const EXCLUDE_TOP = new Set(['project.private.config.json', 'config.js', 'test', 'scripts', '.kiro', 'node_modules', '.git', '进度.md']);
const EXCLUDE_ANY = new Set(['.git', 'node_modules', '.DS_Store', 'Thumbs.db', '__pycache__']);
const EXCLUDE_SUFFIX = ['.log', '.zip', '.pyc'];

function walk(src, rel = '', out = []) {
  for (const e of fs.readdirSync(path.join(src, rel), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const r = rel ? rel + '/' + e.name : e.name;
    if (!rel && EXCLUDE_TOP.has(e.name)) continue;
    if (EXCLUDE_ANY.has(e.name) || EXCLUDE_SUFFIX.some((s) => e.name.endsWith(s))) continue;
    if (e.isDirectory()) walk(src, r, out);
    else if (e.isFile()) out.push(r);
  }
  return out;
}

function copy(src, dst, rel) {
  const target = path.join(dst, rel);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(path.join(src, rel), target);
}

const PRIVATE_README = `# 综合工具箱 · 私有精装版 / All-in-One Toolbox · Private Deluxe

这是「精装版」的私有副本，功能和公开的 \`all-in-one-toolbox\` 一致，只是放在你自己的私有仓库里，方便放私有部署说明和本机配置。

- 导入微信开发者工具：导入本文件夹，填自己的 AppID，把 \`config.example.js\` 复制为 \`config.js\` 并填云开发环境 ID。
- 本目录的 \`config.js\`、\`project.private.config.json\` 已被 \`.gitignore\` 忽略；**不要把真实环境 ID、AppID、密钥提交进仓库**，即使是私有仓库。
- 云函数：在 \`cloudfunctions/document-bridge\` 运行 \`npm ci\`，用微信开发者工具部署为事件云函数（入口 \`index.main\`，Node.js 20.19+）。PDF 导出需要把有使用权的中文字体放到 \`cloudfunctions/document-bridge/fonts/NotoSansSC-Regular.ttf\`。
- 公开仓库里的同款代码：\`all-in-one-toolbox/\`；导出脚本：\`all-in-one-toolbox/scripts/export-private.js\`。
- 限制与未验证项和公开版一致：本环境没有微信开发者工具和真机，界面渲染、真实模型调用、相册权限、云函数部署都未端到端验证。

## 与公开版的差异

- 只有本说明文件和目录名不同；源码由公开版导出脚本生成，不额外藏任何敏感信息。
- 敏感配置永远只在本机 \`config.js\`，不随仓库分发。
`;

function main() {
  if (outDir === projectDir || outDir.startsWith(projectDir + path.sep)) {
    console.error('输出目录不能放在项目目录里面，请换一个位置（例如仓库外的文件夹）');
    process.exit(1);
  }
  const files = walk(projectDir);
  fs.mkdirSync(outDir, { recursive: true });
  for (const rel of files) copy(projectDir, outDir, rel);
  fs.writeFileSync(path.join(outDir, 'PRIVATE-EDITION.md'), PRIVATE_README, 'utf8');
  const gitignore = path.join(outDir, '.gitignore');
  if (!fs.existsSync(gitignore)) fs.writeFileSync(gitignore, 'config.js\nproject.private.config.json\nnode_modules/\n*.zip\n', 'utf8');
  console.log('已导出私有精装版到：' + outDir);
  console.log('文件数：' + (files.length + 1));
  console.log('下一步：在 GitHub 新建一个私有仓库，把该目录推上去（真实环境 ID/AppID 只放本机 config.js，不要提交）。');
}

if (require.main === module) main();

module.exports = { walk, defaultOut, EXCLUDE_TOP };
