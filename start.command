#!/bin/zsh
cd "$(dirname "$0")"
NODE_BIN="/Applications/ChatGPT.app/Contents/Resources/node"
if [[ ! -x "$NODE_BIN" ]]; then
  echo "未找到网站运行环境，请在 Codex 中打开本项目。"
  read -k 1
  exit 1
fi
"$NODE_BIN" server.cjs
