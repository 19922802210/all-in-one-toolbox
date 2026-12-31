#!/usr/bin/env bash
# 一键验收（Linux / macOS）。Linux 云电脑（如 Muse）拉最新代码后直接：bash acceptance.sh
# One-click acceptance (Linux / macOS). On a Linux cloud machine, after pulling: bash acceptance.sh
#
# - 验收依赖（jsdom、playwright-core）版本锁在 tools/acceptance/package-lock.json。
#   第一次运行会自动 `npm ci` 装到 tools/acceptance/node_modules，之后一直优先用这份，不受外部 NODE_PATH 里其他版本影响。
#   Test dependencies are pinned in tools/acceptance/package-lock.json, installed automatically on first run,
#   and always take precedence over whatever an external NODE_PATH provides.
# - 浏览器验收需要无头 Chromium：自动查找（CHROMIUM_PATH → playwright 浏览器目录 → 系统 chromium / chrome），每个候选都真的启动一次；
#   都不行就自动下载 playwright 的无头 shell（约 110MB，只需一次，官方源不通改用镜像），缺系统库且有 root / 免密 sudo 时自动装依赖。
#   不想自动下载：加 --no-install（或 ACCEPT_NO_INSTALL=1）。最后还是没有可用的 Chromium 时标为“跳过”并写明原因，不算通过。
#   Browser acceptance needs a headless Chromium. It is located automatically (CHROMIUM_PATH → playwright's browser folders →
#   system chromium / chrome) and every candidate is test-launched; if none works, playwright's headless shell is downloaded
#   (~110 MB, once; falls back to a mirror), and missing system libraries are installed when running as root or with
#   passwordless sudo. Opt out with --no-install (or ACCEPT_NO_INSTALL=1). If there is still no usable Chromium, it is skipped with the reason.
# 只跑某几个项目 / only some projects: bash acceptance.sh office ledger
set -u
cd "$(dirname "$0")"
command -v node >/dev/null || { echo "需要 Node 20+ / Node 20+ is required"; exit 2; }
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
[ "$NODE_MAJOR" -ge 20 ] || { echo "需要 Node 20+，当前 $(node -v) / Node 20+ required, found $(node -v)"; exit 2; }

DEPS="$PWD/tools/acceptance"
NO_INSTALL="${ACCEPT_NO_INSTALL:-0}"
# --install 保留兼容（现在默认就会自动下载）/ --install is kept for compatibility (downloading is now the default)
while [ $# -gt 0 ]; do
  case "$1" in
    --install) shift ;;
    --no-install) NO_INSTALL=1; shift ;;
    *) break ;;
  esac
done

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

# 3) 无头 Chromium：找一个能启动的，没有就下载 / headless Chromium: find one that launches, download if none
FC_ARGS="--ensure"
[ "$NO_INSTALL" = 1 ] && FC_ARGS="--ensure --no-install"
if CHROME="$(node tools/acceptance/find-chromium.js $FC_ARGS)"; then
  CHROME="$(printf '%s\n' "$CHROME" | tail -n 1)"
  export CHROMIUM_PATH="$CHROME"
  echo "浏览器验收用 / browser acceptance uses: $CHROMIUM_PATH"
else
  echo "提示 / note: 没有可用的 Chromium，浏览器验收会标为跳过（原因见上）/ no usable Chromium; browser steps will be skipped (see above)"
fi

exec node tools/acceptance/run.js "$@"
