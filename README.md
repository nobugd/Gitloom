<p align="center">
  <a href="README.md"><img src="https://img.shields.io/badge/Language-English-2563eb?style=for-the-badge" alt="English"></a>
  <a href="README.zh-CN.md"><img src="https://img.shields.io/badge/语言-简体中文-e11d48?style=for-the-badge" alt="简体中文"></a>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-GPL--2.0-22c55e?style=flat-square" alt="License: GPL-2.0"></a>
  <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux-0ea5e9?style=flat-square" alt="Platforms: Windows, macOS, Linux">
  <a href="https://github.com/nobugd/OpenGitDesktop/releases/latest"><img src="https://img.shields.io/github/v/release/nobugd/OpenGitDesktop?label=latest%20release&style=flat-square" alt="Latest release"></a>
</p>

<h1 align="center">Gitloom</h1>

<p align="center">
  <strong>A local-first desktop Git client for Windows, macOS, and Linux — with an AI assistant that asks before it touches your repository.</strong>
</p>

<p align="center">
  <img src="docs/media/gitloom-intro.gif" alt="Gitloom in action: staging changes, writing a commit, and reviewing the branch graph" width="92%">
</p>

---

## Why Gitloom

Gitloom brings the everyday Git workflow into one focused desktop window — and adds a supervised AI copilot for the moments you would rather describe than click.

| | |
|---|---|
| **A complete Git client** | Stage, commit, browse history, manage branches, resolve conflicts, stash, and sync — without dropping to the terminal. |
| **AI that stays on a leash** | Gitin can propose and run real Git actions, but every change requires your explicit per-action approval. Read-only lookups run instantly. |
| **Bring your own AI — or none** | Use OpenAI, Claude, OpenRouter, Ollama, LM Studio, or any OpenAI-compatible endpoint. No API key? Use an installed coding-agent CLI instead. Gitloom works fully without AI too. |
| **Local-first by design** | Settings, credentials, and repository state live on your machine. Tokens and API keys are encrypted with a key held in your OS vault. |
| **Built for real repositories** | Powered by your system Git CLI, with first-class support for branches, worktrees, push review, GitHub pull requests, GitLab-aware project links, and per-project module visibility. |
| **Native feel, small footprint** | A Tauri 2 shell (Rust backend + React/TypeScript UI) — no bundled Chromium. |

---

## Screenshots

![Gitloom hero view with the branch graph, changes, and diff](docs/media/hero.png)

| Changes | History |
|---|---|
| ![Staging files and reviewing a diff in Gitloom](docs/media/changes.png) | ![Branch graph and commit history in Gitloom](docs/media/history.png) |
| **Gitin AI assistant** | **Settings** |
| ![Gitin proposing actions with approval cards in Gitloom](docs/media/assistant.png) | ![Settings for themes, language, commit templates, and AI in Gitloom](docs/media/settings.png) |

![Gitloom first-run welcome screen](docs/media/welcome.png)

---

## Features

### Git workflow

| Area | What you get |
|---|---|
| **Changes & staging** | Per-file stage, unstage, and discard; hunk-level staging and unstaging; diff viewer with file context menu. |
| **Commit composer** | Write commits with a template composer. Generate commit messages with AI using a configurable template, language, and length — globally or overridden per repository. |
| **History** | Branch graph, commit details, changed files, per-commit diffs, and authorship insight for the files you are reviewing. |
| **Branches** | Recent, local, and remote branch groups; create, switch, pin, and delete branches; worktree support. |
| **Merge, rebase & conflicts** | Merge branches, use the rebase planner, and resolve merge conflicts in a dedicated conflict editor. |
| **Stash** | Create, apply, pop, and drop stashes from the main navigation. |
| **Fetch, pull & push** | Guided sync that adapts to ahead/behind/upstream state, with a push review sheet before publishing commits. |

### Hosting, collaboration & insight

| Area | What you get |
|---|---|
| **Per-project hosting** | Automatic detection of GitHub, GitLab, or generic Git remotes, with manual overrides for project URL, commit links, and internal tool links. |
| **Module visibility** | Per project, show only the modules that make sense: pull/merge requests, CI actions or pipelines, collaborators, notifications, dashboard, and custom links. |
| **GitHub sign-in** | OAuth Device Flow for github.com or a Personal Access Token for github.com / GitHub Enterprise. The token is encrypted in the OS vault and never handed back to the UI. |
| **Pull requests** | List, create, review files and comments, merge, close, and reopen GitHub pull requests. |
| **Collaborators** | View repository access, invite by username, cancel invitations, remove collaborators, and adjust permissions on organization repositories. |
| **CI actions** | Browse GitHub Actions workflow runs, jobs, and steps. |
| **Notifications inbox** | A timeline of GitHub notifications, invitations, releases, stars, and pull request activity. |
| **Dashboard analytics** | Commit activity over time, weekday/hour heatmap, contribution calendar, churn, hotspots, languages, contributors, branch status, and recent commits. |
| **Repository explorer & workbench** | A start screen with recent repositories, grouping, filtering, and batch actions; a resizable workbench that keeps changes, history, the project file explorer, and diffs together. |

### Gitin — the supervised AI assistant

| Area | What you get |
|---|---|
| **Tool calling** | Gitin works on the open repository with tools for branches, commits, sync, stash, tags, worktrees, pull requests, notifications, cloning, theme, and batch check/fetch/pull across recent repositories. |
| **Mandatory approval** | Every Git or GitHub action that changes something shows an approval card first and runs only after you approve it. Read-only lookups run without interrupting you. |
| **Providers** | OpenAI, Claude, OpenRouter, Ollama, LM Studio, or a local OpenAI-compatible endpoint; or harness CLIs already installed on your machine: Claude Code, Codex, opencode, Cursor, GitHub Copilot, and Antigravity. |
| **Commit generation** | AI commit messages respect your template, language, and length settings, with per-project overrides. |
| **Guardrails** | Protect branch patterns (such as `main`, `release/*`) from AI changes, require confirmation for dangerous actions, and review a local AI action log. |
| **Optional** | Every core Git feature works with AI disabled. |

### Personalization & platform

| Area | What you get |
|---|---|
| **Themes** | Dark, light, and high-contrast variants; follow the system theme or choose manually. High-contrast follows the OS contrast preference. |
| **Languages** | Interface and messages in English, 简体中文, Português (Brasil), and Español. AI-generated commit messages can use additional languages, including 日本語. Fresh installs start in Simplified Chinese and can switch at any time in Settings. |
| **Diagnostics** | Built-in checks for Git, Git identity, `safe.directory`, long paths, Git LFS, SSH, credential helper, and GitHub connectivity. |
| **Secure secrets** | Tokens and API keys are encrypted with AES-256-GCM using a key stored in Windows Credential Manager, macOS Keychain, or Linux Secret Service. |
| **Updates** | Auto-update is currently disabled in Gitloom. New versions are installed manually from Releases. |

---

## Download & install

Get the latest build from **[Releases](https://github.com/nobugd/OpenGitDesktop/releases/latest)**.

| Platform | Asset | Notes |
|---|---|---|
| **Windows 10/11 (x64)** | `Gitloom_<version>_x64-setup.exe` | NSIS installer, per-user install, no admin prompt required. |
| **Linux (x64, Debian/Ubuntu/Mint)** | `Gitloom_<version>_amd64.deb` | Installs through `apt`; installs Git as a dependency. |
| **Linux (x64, other distros)** | `Gitloom_<version>_amd64.AppImage` | Runs from `~/.local/bin`; needs FUSE 2 on some distributions. |
| **macOS 12+ (Apple Silicon)** | `Gitloom_<version>_aarch64.dmg` | Copy to `/Applications`. Intel Macs can build from source. |

### One-line installers

**Windows (PowerShell):**

```powershell
irm https://raw.githubusercontent.com/nobugd/OpenGitDesktop/main/install.ps1 | iex
```

**Linux / macOS:**

```bash
curl -fsSL https://raw.githubusercontent.com/nobugd/OpenGitDesktop/main/install.sh | bash
```

Gitloom uses the **Git CLI installed on your system**, so Git must be available on `PATH`. The Windows script installs Git via `winget` when missing; the Debian/Ubuntu script installs it via `apt`. On other systems, install Git with your package manager first.

> **Note:** Auto-update is currently disabled. Download new versions from [Releases](https://github.com/nobugd/OpenGitDesktop/releases/latest) and run the installer again.

---

## Quick start

1. **Open, clone, or create a repository** from the start screen. Recent repositories show their latest activity and allow batch actions.
2. **Review changes** in the Changes view: stage files or individual hunks, inspect the diff, and write a commit — or let AI draft the message from your template.
3. **Branch and sync** from the top bar: create or switch branches, merge or rebase, stash work, then fetch, pull, or push with a review of what is about to go out.
4. **Connect GitHub** with OAuth Device Flow or a Personal Access Token to manage pull requests, collaborators, CI runs, and notifications.
5. **Try Gitin (optional)** from the assistant panel on the right. Pick a provider, ask for the next step, and approve each action you want to run.
6. **Tune the workspace** in Settings: theme, language, per-project hosting modules, commit template, AI providers, protected branches, and diagnostics.

---

## Development

### Requirements

- **Git** installed and available on `PATH`
- **Node.js 22.12+** (CI uses Node 26; see `.nvmrc`)
- **Rust stable** (install via [rustup](https://rustup.rs))
- **[Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/)** for your platform (on Linux: WebKitGTK 4.1 and `libdbus-1-dev`)

### Run from source

```sh
cd GitWeb
npm ci
npm run dev
```

`npm run dev:web` runs the UI in a browser with mock data. Use the desktop app to operate on real local repositories.

### Build

```sh
cd GitWeb
npm run build          # package for the current platform
npm run build:win      # Windows NSIS installer
npm run build:mac      # macOS .app / .dmg
npm run build:linux    # Linux AppImage / .deb
npm run build:web      # UI bundle only
```

### Checks

```sh
cd GitWeb
npm run typecheck
npm run lint
npm test
cargo test --manifest-path src-tauri/Cargo.toml --lib
```

---

## License & attribution

Gitloom is an independent project distributed under the **GNU General Public License v2.0** — see [LICENSE](LICENSE).

It is based on and derived from [OpenGitDesktop](https://github.com/CariSoftwareBR/OpenGitDesktop) by [CariSoftwareBR](https://github.com/CariSoftwareBR), and preserves its GPL-2.0 licensing and attribution. Sincere thanks to the upstream authors and contributors.

Gitloom is not affiliated with or endorsed by GitHub, GitLab, OpenAI, Anthropic, or any other third-party product mentioned here; all trademarks belong to their respective owners.

<p align="center">
  <a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a>
</p>
