#!/usr/bin/env bash
# 一键验收（Linux / macOS）。Linux 云电脑（如 Muse）拉最新代码后直接：bash acceptance.sh
# One-click acceptance (Linux / macOS). On a Linux cloud machine, after pulling: bash acceptance.sh
#
# - 验收依赖（jsdom、playwright-core）版本锁在 tools/acceptance/package-lock.json。
#   第一次运行会自动 `npm ci` 装到 tools/acceptance/node_modules，之后一直优先用这份，不受外部 NODE_PATH 里其他版本影响。
#   Test dependencies are pinned in tools/acceptance/package-lock.json, installed automatically on first run,
#   and always take precedence over whatever an external NODE_PATH provides.
# - 浏览器验收需要 Chromium：先用 CHROMIUM_PATH 或本机已有的；都没有就自动下载无头 Chromium。下载也失败（例如离线）时才标为“跳过”并写明原因。
#   Browser acceptance needs Chromium: CHROMIUM_PATH or an existing install; otherwise a headless shell is downloaded automatically. Only if that fails (e.g. offline) is it marked skipped, with the reason.
# 只跑某几个项目 / only some projects: bash acceptance.sh aiboard ledger
set -u
cd "$(dirname "$0")"
command -v node >/dev/null || { echo "需要 Node 20+ / Node 20+ is required"; exit 2; }
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
[ "$NODE_MAJOR" -ge 20 ] || { echo "需要 Node 20+，当前 $(node -v) / Node 20+ required, found $(node -v)"; exit 2; }

DEPS="$PWD/tools/acceptance"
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
export NODE_PATH="$DEPS/node_modules${NODE_PATH:+:$NODE_PATH}"

# 3) Chromium：先找本机已有且能启动的；没有就自动下载无头 Chromium 到 tools/acceptance/.browsers（约 130MB，只下载一次）
#    Chromium: use an existing one that launches; otherwise download a headless shell into tools/acceptance/.browsers (~130 MB, once)
ENSURE_ARGS="--ensure"
[ "$FORCE_BROWSER" = 1 ] && ENSURE_ARGS="--ensure --force-install"
if CP="$(node tools/acceptance/chromium.js $ENSURE_ARGS)"; then
  export CHROMIUM_PATH="$(printf '%s\n' "$CP" | tail -n 1)"
else
  echo "提示 / note: 没有可用的 Chromium，浏览器验收会标为“跳过”并写明原因 / no usable Chromium; browser steps will be marked skipped"
fi

exec node tools/acceptance/run.js "$@"
