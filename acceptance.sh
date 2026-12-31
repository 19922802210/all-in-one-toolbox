#!/usr/bin/env bash
# 一键验收（Linux / macOS）。Linux 云电脑（如 Muse）直接：bash acceptance.sh
# One-click acceptance (Linux / macOS). On a Linux cloud machine just run: bash acceptance.sh
# 只跑某几个项目 / only some projects: bash acceptance.sh office ledger
set -u
cd "$(dirname "$0")"
command -v node >/dev/null || { echo "需要 Node 20+ / Node 20+ is required"; exit 2; }
# --install：先装验收依赖（jsdom、playwright-core）和 Chromium，再跑验收 / install test deps and Chromium first
if [ "${1:-}" = "--install" ]; then
  shift
  (cd tools/acceptance && npm install --no-audit --no-fund) || { echo "依赖安装失败 / install failed"; exit 2; }
  (cd tools/acceptance && npx playwright-core install chromium) || echo "Chromium 下载失败，可用 CHROMIUM_PATH 指定本机 Chromium / Chromium download failed; set CHROMIUM_PATH"
  export NODE_PATH="$PWD/tools/acceptance/node_modules${NODE_PATH:+:$NODE_PATH}"
fi
if [ -z "${NODE_PATH:-}" ]; then
  # 自动找 jsdom / playwright-core（全局 npm 或常见位置）
  G="$(npm root -g 2>/dev/null || true)"
  export NODE_PATH="$G:/opt/kiro-agent/node_modules:$PWD/tools/acceptance/node_modules"
fi
if ! node -e "require('jsdom')" 2>/dev/null || ! node -e "require('playwright-core')" 2>/dev/null; then
  echo "提示 / note: 缺 jsdom 或 playwright-core，对应步骤会标为“跳过”。安装 / install: (cd tools/acceptance && npm i jsdom playwright-core)"
fi
exec node tools/acceptance/run.js "$@"
