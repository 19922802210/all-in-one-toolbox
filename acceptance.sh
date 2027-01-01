#!/usr/bin/env bash
# 一键验收（Linux / macOS）。Linux 云电脑（如 Muse）拉最新代码后直接：bash acceptance.sh
# One-click acceptance (Linux / macOS). On a Linux cloud machine, after pulling: bash acceptance.sh
#
# - 验收依赖（jsdom、playwright-core）版本锁在 tools/acceptance/package-lock.json。
#   第一次运行会自动 `npm ci` 装到 tools/acceptance/node_modules，之后一直优先用这份，不受外部 NODE_PATH 里其他版本影响。
#   Test dependencies are pinned in tools/acceptance/package-lock.json, installed automatically on first run,
#   and always take precedence over whatever an external NODE_PATH provides.
# - Python 文档依赖（python-docx、openpyxl、reportlab、pypdf）按 all-in-one-toolbox/scripts/requirements-documents.txt 的精确版本
#   装进 tools/acceptance/.venv（没有现成可用解释器时才安装；可用 DOCS_PYTHON 指定现成的 Python）。
#   Python document dependencies are installed at the exact versions in all-in-one-toolbox/scripts/requirements-documents.txt
#   into tools/acceptance/.venv (only when no interpreter already has them; set DOCS_PYTHON to reuse an existing one).
# - 云函数 document-bridge 的 Node 依赖按它自己的 package-lock.json `npm ci` 装到 tools/acceptance/cloud/node_modules，
#   再用 NODE_PATH 提供给两个小程序测试；不往简洁版仓库里放 node_modules。
#   The document-bridge cloud function's Node dependencies are installed with `npm ci` from its own package-lock.json into
#   tools/acceptance/cloud/node_modules and exposed through NODE_PATH, so the lite edition keeps no node_modules in its folder.
# - 浏览器验收需要 Chromium：先用 CHROMIUM_PATH 或本机已有的；都没有就自动下载无头 Chromium。下载也失败（例如离线）时才标为“跳过”并写明原因。
#   Browser acceptance needs Chromium: CHROMIUM_PATH or an existing install; otherwise a headless shell is downloaded automatically. Only if that fails (e.g. offline) is it marked skipped, with the reason.
# 只跑某几个项目 / only some projects: bash acceptance.sh aiboard ledger
set -u
cd "$(dirname "$0")"
command -v node >/dev/null || { echo "需要 Node 20+ / Node 20+ is required"; exit 2; }
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
[ "$NODE_MAJOR" -ge 20 ] || { echo "需要 Node 20+，当前 $(node -v) / Node 20+ required, found $(node -v)"; exit 2; }

ROOT="$PWD"
DEPS="$ROOT/tools/acceptance"
# Git Bash / MSYS 下把 POSIX 路径转成 Windows 路径再交给 Node / Python（Linux / macOS 原样返回）
# Convert POSIX paths to native Windows paths for Node / Python under Git Bash / MSYS (no-op on Linux / macOS)
to_native() { if command -v cygpath >/dev/null 2>&1; then cygpath -m "$1"; else printf '%s\n' "$1"; fi; }
# NODE_PATH 的分隔符随平台：Windows 是分号，Linux / macOS 是冒号 / NODE_PATH delimiter per platform
NODE_DELIM="$(node -p 'require("path").delimiter')"
FORCE_BROWSER=0
# --install：兼容旧用法（现在默认就会自动下载）；--reinstall-browser：忽略本机浏览器，重新下载 / --install kept for compatibility; --reinstall-browser forces a fresh download
if [ "${1:-}" = "--install" ]; then shift; fi
if [ "${1:-}" = "--reinstall-browser" ]; then FORCE_BROWSER=1; shift; fi

# 1) 锁定版本的依赖：缺了就按 lockfile 安装 / pinned deps: install from the lockfile if missing
if [ ! -f "$DEPS/node_modules/jsdom/package.json" ] || [ ! -f "$DEPS/node_modules/playwright-core/package.json" ]; then
  if command -v npm >/dev/null; then
    echo "安装验收依赖（按 lockfile）/ installing pinned test dependencies (npm ci) ..."
    (cd "$DEPS" && npm ci --no-audit --no-fund --loglevel=error) || echo "提示 / note: npm ci 失败（可能没联网），将尝试使用外部 NODE_PATH 里的依赖 / npm ci failed (offline?), falling back to external NODE_PATH"
  else
    echo "提示 / note: 没有 npm，无法安装锁定版本的依赖 / npm not found; cannot install pinned dependencies"
  fi
fi
# 2) 本仓库锁定的版本永远排在最前 / the repo's pinned copy always comes first
export NODE_PATH="$(to_native "$DEPS/node_modules")${NODE_PATH:+$NODE_DELIM$NODE_PATH}"

# 3) Python 文档依赖：按 requirements-documents.txt 的精确版本安装到 tools/acceptance/.venv
#    Python document deps: install the exact pinned versions into tools/acceptance/.venv
DOCS_VENV="$DEPS/.venv"
docs_py_ok() { [ -n "$1" ] && "$1" -c 'import docx, openpyxl, reportlab, pypdf' >/dev/null 2>&1; }
docs_py_runnable() { [ -n "$1" ] && { [ -x "$1" ] || command -v "$1" >/dev/null 2>&1; }; }
DOCS_PY=""
if docs_py_runnable "${DOCS_PYTHON:-}" && docs_py_ok "$DOCS_PYTHON"; then DOCS_PY="$DOCS_PYTHON"; fi
if [ -z "$DOCS_PY" ]; then
  for c in "$DOCS_VENV/bin/python" "$DOCS_VENV/Scripts/python.exe" python3 python; do
    if docs_py_runnable "$c" && docs_py_ok "$c"; then DOCS_PY="$c"; break; fi
  done
fi
if [ -z "$DOCS_PY" ]; then
  BASE_PY=""
  for c in python3 python; do
    if command -v "$c" >/dev/null 2>&1; then BASE_PY="$c"; break; fi
  done
  if [ -n "$BASE_PY" ]; then
    echo "安装 Python 文档依赖（按锁定版本）/ installing pinned Python document dependencies ..."
    if (cd "$DEPS" && "$BASE_PY" -m venv .venv) >/dev/null 2>&1; then
      VPY="$DOCS_VENV/bin/python"
      [ -x "$VPY" ] || VPY="$DOCS_VENV/Scripts/python.exe"
      (cd "$ROOT/all-in-one-toolbox" && "$VPY" -m pip install --disable-pip-version-check --no-input --quiet -r scripts/requirements-documents.txt) \
        || echo "提示 / note: pip 安装失败（可能没联网），文档测试会失败并写明原因 / pip install failed (offline?), document tests will fail with a clear reason"
      docs_py_ok "$VPY" && DOCS_PY="$VPY"
    else
      echo "提示 / note: 无法创建 venv（可能缺 python3-venv），改用 pip --user / cannot create a venv; trying pip --user"
      (cd "$ROOT/all-in-one-toolbox" && "$BASE_PY" -m pip install --disable-pip-version-check --no-input --quiet --user --break-system-packages -r scripts/requirements-documents.txt) >/dev/null 2>&1 \
        || (cd "$ROOT/all-in-one-toolbox" && "$BASE_PY" -m pip install --disable-pip-version-check --no-input --quiet --user -r scripts/requirements-documents.txt) \
        || echo "提示 / note: pip 安装失败（可能没联网），文档测试会失败并写明原因 / pip install failed (offline?), document tests will fail with a clear reason"
      docs_py_ok "$BASE_PY" && DOCS_PY="$BASE_PY"
    fi
  else
    echo "提示 / note: 找不到 Python，文档测试会失败并写明原因 / no Python found; document tests will fail with a clear reason"
  fi
fi
if [ -n "$DOCS_PY" ]; then
  export DOCS_PYTHON="$(to_native "$DOCS_PY")"
  echo "Python 文档测试解释器 / Python for document tests: $DOCS_PY"
else
  echo "提示 / note: Python 文档依赖不可用，文档测试将失败 / Python document dependencies unavailable; document tests will fail"
fi

# 4) 云函数 document-bridge 的 Node 依赖：按它的 package-lock.json 装到 tools/acceptance/cloud/node_modules
#    Cloud function deps: npm ci from its package-lock.json into tools/acceptance/cloud/node_modules
CLOUD_DEPS="$DEPS/cloud"
CF_DIR="$ROOT/all-in-one-toolbox/cloudfunctions/document-bridge"
if [ -f "$CF_DIR/package-lock.json" ] && { [ ! -d "$CLOUD_DEPS/node_modules/mammoth" ] || [ ! -d "$CLOUD_DEPS/node_modules/exceljs" ] || [ ! -d "$CLOUD_DEPS/node_modules/docx" ] || [ ! -d "$CLOUD_DEPS/node_modules/pdfkit" ] || [ ! -d "$CLOUD_DEPS/node_modules/yauzl" ]; }; then
  if command -v npm >/dev/null; then
    echo "安装云函数依赖（按 package-lock.json）/ installing pinned cloud function dependencies (npm ci) ..."
    mkdir -p "$CLOUD_DEPS"
    cp "$CF_DIR/package.json" "$CF_DIR/package-lock.json" "$CLOUD_DEPS/"
    (cd "$CLOUD_DEPS" && npm ci --no-audit --no-fund --loglevel=error) || echo "提示 / note: npm ci 失败（可能没联网），云函数真实库测试会失败并写明原因 / npm ci failed (offline?), cloud function real-library tests will fail with a clear reason"
  else
    echo "提示 / note: 没有 npm，无法安装云函数依赖 / npm not found; cannot install cloud function dependencies"
  fi
fi
if [ -d "$CLOUD_DEPS/node_modules" ]; then export NODE_PATH="$(to_native "$CLOUD_DEPS/node_modules")$NODE_DELIM$NODE_PATH"; fi

# 5) Chromium：先找本机已有且能启动的；没有就自动下载无头 Chromium 到 tools/acceptance/.browsers（约 130MB，只下载一次）
#    Chromium: use an existing one that launches; otherwise download a headless shell into tools/acceptance/.browsers (~130 MB, once)
ENSURE_ARGS="--ensure"
[ "$FORCE_BROWSER" = 1 ] && ENSURE_ARGS="--ensure --force-install"
if CP="$(node tools/acceptance/chromium.js $ENSURE_ARGS)"; then
  export CHROMIUM_PATH="$(printf '%s\n' "$CP" | tail -n 1)"
else
  echo "提示 / note: 没有可用的 Chromium，浏览器验收会标为“跳过”并写明原因 / no usable Chromium; browser steps will be marked skipped"
fi

exec node tools/acceptance/run.js "$@"
