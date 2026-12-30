#!/usr/bin/env bash
# 一键验收（Linux / macOS）。Linux 云电脑（如 Muse）直接：bash acceptance.sh
# One-click acceptance (Linux / macOS). On a Linux cloud machine just run: bash acceptance.sh
# 只跑某几个项目 / only some projects: bash acceptance.sh office ledger
set -u
cd "$(dirname "$0")"
command -v node >/dev/null || { echo "需要 Node 20+ / Node 20+ is required"; exit 2; }
if [ -z "${NODE_PATH:-}" ]; then
  # 自动找 jsdom / playwright-core（全局 npm 或常见位置）
  G="$(npm root -g 2>/dev/null || true)"
  export NODE_PATH="$G:/opt/kiro-agent/node_modules:$PWD/tools/acceptance/node_modules"
fi
if ! node -e "require('jsdom')" 2>/dev/null || ! node -e "require('playwright-core')" 2>/dev/null; then
  echo "提示 / note: 缺 jsdom 或 playwright-core，对应步骤会标为“跳过”。安装 / install: (cd tools/acceptance && npm i jsdom playwright-core)"
fi
exec node tools/acceptance/run.js "$@"
