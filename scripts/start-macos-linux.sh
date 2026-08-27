#!/usr/bin/env bash
# Personal Assistant Local: loopback-only launcher for macOS and Linux.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

command -v ollama >/dev/null 2>&1 || { echo "Install Ollama first: https://ollama.com/download"; exit 1; }
command -v pnpm >/dev/null 2>&1 || { echo "Install Node.js 20+ and pnpm first."; exit 1; }
command -v python3 >/dev/null 2>&1 || { echo "Install Python 3.11+ first."; exit 1; }

if ! curl --silent --fail http://127.0.0.1:11434/api/tags >/dev/null; then
  (ollama serve >/tmp/personal-assistant-ollama.log 2>&1 &)
  sleep 2
fi

[ -d .venv ] || python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
pnpm install --frozen-lockfile
pnpm build
mkdir -p app/web
rm -rf app/web/assets
cp -R dist/public/assets app/web/
cp dist/public/index.html app/web/index.html
exec .venv/bin/python -m uvicorn app.bridge:app --host 127.0.0.1 --port 8765
