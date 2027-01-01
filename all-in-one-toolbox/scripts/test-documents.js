// Run document round-trip tests; prerequisites are documented in docs/chat-attachments.md.
// Python lookup order: DOCS_PYTHON env → root tools/acceptance/.venv (installed by acceptance.sh) → python3 / python.
// The first interpreter that can import all four packages runs the tests; if none can, the first available
// interpreter runs them anyway so the real ImportError is shown, and the install hint is printed.
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const CHECK = 'import docx, openpyxl, reportlab, pypdf';
const ARGS = ['-m', 'unittest', 'discover', '-s', 'test/document', '-v'];

function candidates() {
  const out = [];
  if (process.env.DOCS_PYTHON) out.push(process.env.DOCS_PYTHON);
  const repoRoot = path.resolve(__dirname, '..', '..');
  for (const rel of ['tools/acceptance/.venv/bin/python', 'tools/acceptance/.venv/Scripts/python.exe']) {
    const p = path.join(repoRoot, rel);
    if (fs.existsSync(p)) out.push(p);
  }
  out.push(process.platform === 'win32' ? 'python' : 'python3', 'python');
  return out;
}

let firstRunnable = null;
for (const cmd of candidates()) {
  const probe = spawnSync(cmd, ['-c', CHECK], { stdio: 'ignore' });
  if (probe.error) continue;
  if (probe.status === 0) {
    const result = spawnSync(cmd, ARGS, { stdio: 'inherit' });
    process.exit(result.status === 0 ? 0 : 1);
  }
  if (!firstRunnable) firstRunnable = cmd;
}

if (firstRunnable) {
  console.error('提示 / hint: 缺少文档依赖时先安装 / missing document packages, install them first:');
  console.error('  python3 -m pip install -r scripts/requirements-documents.txt');
  console.error('  或在仓库根目录运行 bash acceptance.sh 自动按锁定版本安装 / or run bash acceptance.sh from the repo root');
  const result = spawnSync(firstRunnable, ARGS, { stdio: 'inherit' });
  process.exit(result.status === 0 ? 0 : 1);
}

console.error('Document tests require Python and dependencies: install with "python3 -m pip install -r scripts/requirements-documents.txt" (or run bash acceptance.sh from the repo root).');
process.exit(1);
