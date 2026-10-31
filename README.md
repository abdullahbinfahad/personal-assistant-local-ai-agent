# Personal Assistant Local

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![MIT License](https://img.shields.io/badge/License-MIT-green)
![Privacy First](https://img.shields.io/badge/Privacy-100%25_local-brightgreen)
![Ollama](https://img.shields.io/badge/Powered_by-Ollama-black)

> A private, local-first personal workspace for Ollama chat, selected-file analysis, practical PDF tools, and optional local task automation.

Personal Assistant Local is an original, loopback-only application. It is not affiliated with, endorsed by, or a replacement for any hosted AI service. It runs Chat through a locally installed Ollama model and keeps the browser bridge on `127.0.0.1`.

## What works now

| Area | Included behavior | Boundary |
| --- | --- | --- |
| Chat | Direct conversation through a local Ollama model | One request runs at a time; local CPU speed varies. |
| Selected files | Read DOCX, supported text files, and PDFs with embedded selectable text | No full-device scanning; scanned PDFs need OCR. |
| Full-document reports | Processes each readable section and reports coverage | Bounded section count protects local responsiveness. |
| PDF workbench | Merge, split, rotate, extract embedded text, protect, and unlock with a known password | Does not provide OCR, signing, redaction, or format conversion. |
| Agent mode | Optional Windows OpenManus adapter for focused workspace tasks | Requires a separately installed and user-configured local adapter. |
| Connections | Non-persistent setup checks for GitHub, Supabase, and Render | Tokens are not saved or granted to the agent automatically. |

## Quick start

Install [Ollama](https://ollama.com/download), Node.js 20+, pnpm, and Python 3.11+. Pull a local model such as `ollama pull qwen3:1.7b`, then use the platform launcher below. The app opens at `http://127.0.0.1:8765`.

| Platform | Start command |
| --- | --- |
| Windows | `powershell -ExecutionPolicy Bypass -File .\scripts\start-windows.ps1` |
| macOS / Linux | `chmod +x scripts/start-macos-linux.sh && ./scripts/start-macos-linux.sh` |

## Optional Agent mode

Chat, selected-file analysis, and PDF tools work without an agent adapter. Agent mode is intentionally optional: on Windows, set `PERSONAL_ASSISTANT_OPENMANUS_ROOT` to a compatible local installation containing `scripts\Invoke-OpenManus.ps1` and its virtual environment. The adapter receives the task plus only explicit selected-file paths in the local workspace. It does not grant full-disk or account access.

## Optional connections

The included connection panel can validate a GitHub token, a Supabase URL/key, or a Render API key for setup. It does not save those values, connect accounts automatically, send messages, or enable background automation. Integrate a provider only after you define the exact provider API, permission scope, storage approach, and user approval flow.

## Privacy and release checklist

Before publishing a fork or installing it on another machine, keep `workspace/`, `.env*`, logs, uploads, generated reports, private URLs, and personal profiles out of version control. The default profile is intentionally generic; add your own non-sensitive preferences in the local Memory panel.

## Development

```bash
pnpm install
pnpm check
pnpm build
```

Build output is copied into `app/web/` by the launchers and served by the loopback FastAPI bridge. The bridge dependencies are listed in `requirements.txt`.

## License

Released under the [MIT License](LICENSE).

## 🔍 Keywords

local AI assistant, private AI assistant, Ollama chat, offline AI, local-first app, PDF tools, PDF merge split, privacy AI, self-hosted assistant, TypeScript, FastAPI, personal workspace, no cloud AI
