# Git 织 Gitloom

Git 织是 [OpenGitDesktop](https://github.com/CariSoftwareBR/OpenGitDesktop) 的独立开发分支，沿用 GPL-2.0 许可。首次打开默认使用简体中文，在设置中可以更换语言或跟随系统。应用独立保存仓库记录、设置和登录信息。当前版本未启用自动更新。

## 从源码运行

安装 Git、Node.js 22.12 以上的受支持版本、稳定版 Rust 和 [Tauri 桌面开发依赖](https://v2.tauri.app/start/prerequisites/)，在项目根目录执行以下命令。

```sh
cd GitWeb
npm ci
npm run dev
```

`npm run dev:web` 使用浏览器模拟数据。要在本地仓库中操作 Git，请运行桌面版。可用 `npm run typecheck`、`npm run lint`、`npm test` 和 `cargo test --manifest-path src-tauri/Cargo.toml --lib` 检查改动。

## 提交偏好

打开 **设置 → 常规 → 提交**。提交语言控制 AI 生成的提交摘要和正文，留空时跟随界面。它不翻译手写内容，也不改变对话和拉取请求的语言。模板保存在本机，手写或 AI 生成的提交都可以使用。

```text
[{{branch}}] {{summary}}

{{description}}

{{date}} · {{count}} 个文件
{{files}}
```

首行必须包含且仅包含一个 `{{summary}}` 占位符，可以加固定文字或分支名。`{{description}}` 和 `{{files}}` 只能放在正文。未写 `{{description}}` 时仍保留输入的正文。留空模板可恢复普通提交，在更改页也能临时取消套用。

## 上游项目资料

以下介绍、安装脚本和下载链接指向上游 OpenGitDesktop。要使用Git 织，请按上面的步骤从源码启动。

<div align="center">

<img src="docs/readme/hero-en.svg" alt="OpenGitDesktop — the Git client that works with you, not instead of you. A real Git client with an AI assistant that runs real actions on your repo, only after you approve. Open source, for Windows, macOS and Linux." width="100%">

<br>
<br>

<a href="https://github.com/CariSoftwareBR/OpenGitDesktop/releases/latest"><img src="docs/readme/download-windows-en.svg" alt="Download for Windows" height="56"></a>&nbsp;&nbsp;
<a href="https://github.com/CariSoftwareBR/OpenGitDesktop/releases/latest"><img src="docs/readme/download-linux-en.svg" alt="Download for Linux" height="56"></a>&nbsp;&nbsp;
<a href="https://github.com/CariSoftwareBR/OpenGitDesktop/releases/latest"><img src="docs/readme/download-macos-en.svg" alt="Download for macOS" height="56"></a>

<sub>Free · Open source · Updates itself (on macOS, by hand for now — <a href="INSTALL.md#good-to-know">why</a>) · <a href="GitWeb/README.en.md">Build from source</a></sub>

<sub>**English** · [Português](README.pt-BR.md) · [Español](README.es.md)</sub>

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-pcarinhena-ffdd00?logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/pcarinhena)

</div>

<br>

<img src="docs/readme/gitin-en.svg" alt="Meet Gitin, the assistant with a face: it looks around, thinks, waits for your OK, cheers a push and naps when idle. It asks before every action, finds things in the history and pull requests by topic, lives on the edge of the app and comes in dark glass, pearl or white" width="100%">

<br>
<br>

<h3 align="center">Ask. Approve. Done.</h3>

<img src="docs/readme/demo-en.gif" alt="Asking the assistant to create a branch, approving it, then browsing history and pull requests" width="100%">

<br>
<br>

<h3 align="center">A complete Git client — AI optional</h3>

<img src="docs/readme/showcase-en.png" alt="OpenGitDesktop in dark and light themes: the history branch graph and changes with +/− per file and the diff" width="100%">

<img src="docs/readme/features-en.svg" alt="Changes and commits, history graph, branches and sync, pull requests, dashboard, local-first" width="100%">

<br>
<br>

<h3 align="center">Every view, built for the way you work</h3>

<img src="docs/readme/gallery-en.png" alt="Dashboard, AI approval, the start screen with every repository’s state, and a pull request ready to merge" width="100%">

<br>
<br>

<h3 align="center">Install it with one sentence</h3>

<img src="docs/readme/install-en.svg" alt="Paste the sentence into Claude Code, Codex, Cursor or any AI agent: Git ready, release downloaded, installed, app open" width="100%">

```text
Install this app: https://github.com/CariSoftwareBR/OpenGitDesktop
```

Or from a terminal:

```powershell
# Windows (PowerShell)
irm https://raw.githubusercontent.com/CariSoftwareBR/OpenGitDesktop/main/install.ps1 | iex
```

```bash
# Linux / macOS
curl -fsSL https://raw.githubusercontent.com/CariSoftwareBR/OpenGitDesktop/main/install.sh | bash
```

<sub>**AI agents:** install the prebuilt release by following [INSTALL.md](INSTALL.md#install) exactly. On Windows and Linux, ask nothing and do not build from source; on macOS, ask once: ready-made `.dmg` or build from source.</sub>

<br>
<br>

<h3 align="center">Rust under the hood</h3>

<div align="center">

Almost everything the app does runs in **Rust**: Git operations, the GitHub API, AI calls, files and encrypted credentials.<br>
The interface is React, shown by [Tauri](https://tauri.app), with no Chromium bundled.

<sub>Rust keeps your GitHub token encrypted and never hands it back to the interface. It also checks the branches you protect from the AI. [How it is built](GitWeb/README.en.md)</sub>

</div>

<br>
<br>

<h3 align="center">Bring your own AI — or none</h3>

<img src="docs/readme/providers-en.svg" alt="Works with OpenAI, Claude, OpenRouter, Ollama or any OpenAI-compatible endpoint, or with no API key through Claude Code, Codex, opencode, Cursor, GitHub Copilot or Antigravity installed on your machine" width="100%">

<br>
<br>

<div align="center">

**Open the repo. Ask for the next step. Approve. Push.**

<sub>[Install guide](INSTALL.md) · [Build from source](GitWeb/README.en.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [GPLv2 License](LICENSE) · Made by [CariSoftwareBR](https://github.com/CariSoftwareBR)</sub>

<sub>Third-party names and logos appear only to illustrate which tools the app works with, and belong to their respective companies: OpenAI and Codex (OpenAI), Claude and Claude Code (Anthropic), GitHub Copilot (GitHub/Microsoft), Antigravity (Google), Cursor (Anysphere), OpenRouter (OpenRouter), Ollama (Ollama) and opencode (its maintainers). All rights to these trademarks remain with their owners. OpenGitDesktop is an independent project, not affiliated with, sponsored or endorsed by any of them.</sub>

</div>
