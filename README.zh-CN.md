<p align="center">
  <a href="README.md"><img src="https://img.shields.io/badge/Language-English-2563eb?style=for-the-badge" alt="English"></a>
  <a href="README.zh-CN.md"><img src="https://img.shields.io/badge/语言-简体中文-e11d48?style=for-the-badge" alt="简体中文"></a>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-GPL--2.0-22c55e?style=flat-square" alt="许可证：GPL-2.0"></a>
  <a href="https://github.com/nobugd/OpenGitDesktop/releases/latest"><img src="https://img.shields.io/github/v/release/nobugd/OpenGitDesktop?label=latest%20release&style=flat-square" alt="最新版本"></a>
  <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux-0ea5e9?style=flat-square" alt="支持平台：Windows、macOS、Linux">
</p>

<h1 align="center">Gitloom</h1>

<p align="center">
  <strong>本地优先的 Windows / macOS / Linux 桌面 Git 客户端 —— 内置一位动手前先征求你同意的 AI 助手。</strong>
</p>

<p align="center">
  <img src="docs/media/gitloom-intro.gif" alt="Gitloom 演示：暂存更改、撰写提交并查看分支图" width="92%">
</p>

---

## 为什么选择 Gitloom

Gitloom 把日常 Git 工作流收进一个专注的桌面窗口，并内置一位受监督的 AI 助手——有些操作，说出来比点出来更省事。

| | |
|---|---|
| **完整的 Git 客户端** | 暂存、提交、查看历史、管理分支、解决冲突、储藏与同步，无需切回终端。 |
| **有约束的 AI** | Gitin 可以提议并执行真实的 Git 操作，但任何改动仓库的动作都需要你逐项批准；只读查询即时执行。 |
| **自带 AI，也可以完全不用** | 支持 OpenAI、Claude、OpenRouter、Ollama、LM Studio 或任意 OpenAI 兼容端点；没有 API Key，也可以直接调用本机已安装的编码 Agent CLI。关闭 AI 后所有 Git 功能照常可用。 |
| **本地优先** | 设置、凭据与仓库状态保存在你的电脑上；令牌和 API Key 使用系统钥匙串中的密钥加密存储。 |
| **为真实仓库而生** | 基于系统 Git CLI，完整支持分支、工作树、推送前审查、GitHub Pull Request、GitLab 感知的项目链接，以及按项目控制模块显示。 |
| **原生质感，轻量内核** | Tauri 2 外壳（Rust 后端 + React / TypeScript 界面），不捆绑 Chromium。 |

---

## 界面截图

![Gitloom 主界面：分支图、更改列表与差异对比](docs/media/hero.png)

| 更改 | 历史 |
|---|---|
| ![在 Gitloom 中暂存文件并查看差异](docs/media/changes.png) | ![Gitloom 中的分支图与提交历史](docs/media/history.png) |
| **Gitin AI 助手** | **设置** |
| ![Gitin 在 Gitloom 中提议操作并展示审批卡片](docs/media/assistant.png) | ![Gitloom 设置：主题、语言、提交模板与 AI](docs/media/settings.png) |

![Gitloom 首次启动欢迎界面](docs/media/welcome.png)

---

## 功能特性

### Git 工作流

| 模块 | 能力 |
|---|---|
| **更改与暂存** | 按文件暂存、取消暂存、丢弃；按代码块暂存与取消暂存；差异查看器与文件右键菜单。 |
| **提交编辑** | 使用模板撰写提交信息。AI 生成提交信息时支持配置模板、语言与长度，可全局设置，也可按仓库单独覆盖。 |
| **历史记录** | 分支图、提交详情、变更文件、单次提交差异，以及所查看文件的责任归属信息。 |
| **分支** | 最近、本地、远程分支分组；创建、切换、固定与删除分支；支持工作树（worktree）。 |
| **合并、变基与冲突** | 合并分支、使用变基规划器，并在专用冲突编辑器中解决合并冲突。 |
| **储藏（Stash）** | 在主导航中创建、应用、弹出与删除储藏。 |
| **拉取、推送与同步** | 根据 ahead/behind/upstream 状态引导同步，推送前通过审查面板确认即将发布的提交。 |

### 托管平台、协作与洞察

| 模块 | 能力 |
|---|---|
| **按项目识别托管平台** | 自动识别 GitHub、GitLab 或通用 Git 远程仓库，并可手动覆盖项目地址、提交链接与内部工具链接。 |
| **模块可见性** | 每个项目可只显示需要的模块：Pull/Merge Request、CI Actions 或流水线、协作者、通知、数据面板以及自定义链接。 |
| **GitHub 登录** | 支持 github.com 的 OAuth Device Flow，或用于 github.com / GitHub Enterprise 的 Personal Access Token。令牌加密保存在系统密钥库中，不会回传给界面。 |
| **Pull Request** | 列出、创建、查看文件与评论、合并、关闭与重新打开 GitHub Pull Request。 |
| **协作者** | 查看仓库访问权限、按用户名邀请、取消邀请、移除协作者，并在组织仓库中调整权限。 |
| **CI Actions** | 浏览 GitHub Actions 的工作流运行、作业与步骤。 |
| **通知收件箱** | 汇总 GitHub 通知、邀请、发布、Star 与 Pull Request 动态的时间线。 |
| **数据面板分析** | 提交趋势、星期/小时热力图、贡献日历、代码增减、热点文件、语言分布、贡献者、分支状态与最近提交。 |
| **仓库浏览器与工作台** | 起始页提供最近仓库、分组、筛选与批量操作；可调整布局的工作台把更改、历史、项目文件浏览器与差异视图放在一起。 |

### Gitin —— 受监督的 AI 助手

| 模块 | 能力 |
|---|---|
| **工具调用** | Gitin 在当前打开的仓库中工作，可操作分支、提交、同步、储藏、标签、工作树、Pull Request、通知、克隆、主题，并可在最近仓库间批量检查、拉取与获取。 |
| **强制审批** | 任何会改变仓库状态的 Git 或 GitHub 操作都会先显示审批卡片，只有你批准后才会执行；只读查询不会打断你。 |
| **模型提供方** | 支持 OpenAI、Claude、OpenRouter、Ollama、LM Studio 或本地 OpenAI 兼容端点；也可使用本机已安装的 Agent CLI：Claude Code、Codex、opencode、Cursor、GitHub Copilot 与 Antigravity。 |
| **提交信息生成** | AI 生成的提交信息遵循你的模板、语言与长度设置，并支持按项目覆盖。 |
| **安全护栏** | 可保护分支模式（如 `main`、`release/*`）免受 AI 修改，对危险操作要求二次确认，并提供本地 AI 操作日志。 |
| **完全可选** | 关闭 AI 后，所有核心 Git 功能均可正常使用。 |

### 个性化与平台

| 模块 | 能力 |
|---|---|
| **主题** | 深色、浅色与高对比度版本；可跟随系统或手动选择。高对比度会跟随系统对比度偏好。 |
| **语言** | 界面与提示消息支持 English、简体中文、Português（Brasil）与 Español；AI 生成的提交信息还支持包括 日本語 在内的其他语言。全新安装默认使用简体中文，可随时在设置中切换。 |
| **诊断** | 内置 Git、Git 身份、`safe.directory`、长路径、Git LFS、SSH、凭据助手与 GitHub 连通性检查。 |
| **安全凭据** | 令牌与 API Key 使用 AES-256-GCM 加密，密钥保存在 Windows 凭据管理器、macOS 钥匙串或 Linux Secret Service 中。 |
| **更新方式** | Gitloom 当前未启用自动更新，新版本需从 Releases 手动下载安装。 |

---

## 下载与安装

前往 **[Releases](https://github.com/nobugd/OpenGitDesktop/releases/latest)** 获取最新版本。

| 平台 | 安装包 | 说明 |
|---|---|---|
| **Windows 10/11（x64）** | `Gitloom_<version>_x64-setup.exe` | NSIS 安装包，按用户安装，无需管理员权限。 |
| **Linux（x64，Debian/Ubuntu/Mint）** | `Gitloom_<version>_amd64.deb` | 通过 `apt` 安装，并自动安装 Git 依赖。 |
| **Linux（x64，其他发行版）** | `Gitloom_<version>_amd64.AppImage` | 安装到 `~/.local/bin`；部分发行版需要 FUSE 2。 |
| **macOS 12+（Apple Silicon）** | `Gitloom_<version>_aarch64.dmg` | 复制到 `/Applications`。Intel Mac 可从源码构建。 |

### 一行命令安装

**Windows（PowerShell）：**

```powershell
irm https://raw.githubusercontent.com/nobugd/OpenGitDesktop/main/install.ps1 | iex
```

**Linux / macOS：**

```bash
curl -fsSL https://raw.githubusercontent.com/nobugd/OpenGitDesktop/main/install.sh | bash
```

Gitloom 使用**系统已安装的 Git CLI**，因此 `PATH` 中必须能找到 Git。Windows 脚本会在缺少 Git 时通过 `winget` 安装；Debian/Ubuntu 脚本会通过 `apt` 安装。其他系统请先用包管理器安装 Git。

> **注意：** 自动更新当前已禁用。请从 [Releases](https://github.com/nobugd/OpenGitDesktop/releases/latest) 下载新版本并重新运行安装包。

---

## 快速开始

1. **打开、克隆或创建仓库**：在起始页选择仓库。最近仓库会显示最新活动，并支持批量操作。
2. **查看并提交更改**：在“更改”视图中暂存文件或单个代码块，检查差异并撰写提交；也可以让 AI 按模板生成提交信息。
3. **分支与同步**：在顶栏创建或切换分支、合并或变基、储藏工作，然后在审查即将推送的内容后执行获取、拉取或推送。
4. **连接 GitHub**：使用 OAuth Device Flow 或 Personal Access Token 登录，管理 Pull Request、协作者、CI 运行与通知。
5. **试用 Gitin（可选）**：打开右侧助手面板，选择模型提供方，描述下一步操作，并逐项批准要执行的改动。
6. **调整工作环境**：在设置中配置主题、语言、按项目的托管模块、提交模板、AI 提供方、受保护分支与诊断。

---

## 开发

### 环境要求

- **Git** 已安装并可在 `PATH` 中调用
- **Node.js 22.12+**（CI 使用 Node 26，参见 `.nvmrc`）
- **Rust stable**（通过 [rustup](https://rustup.rs) 安装）
- 当前平台所需的 **[Tauri 2 前置依赖](https://v2.tauri.app/start/prerequisites/)**（Linux 需要 WebKitGTK 4.1 与 `libdbus-1-dev`）

### 从源码运行

```sh
cd GitWeb
npm ci
npm run dev
```

`npm run dev:web` 会在浏览器中使用模拟数据运行界面；要操作真实的本地仓库，请运行桌面应用。

### 构建

```sh
cd GitWeb
npm run build          # 为当前平台打包
npm run build:win      # Windows NSIS 安装包
npm run build:mac      # macOS .app / .dmg
npm run build:linux    # Linux AppImage / .deb
npm run build:web      # 仅构建界面
```

### 检查

```sh
cd GitWeb
npm run typecheck
npm run lint
npm test
cargo test --manifest-path src-tauri/Cargo.toml --lib
```

---

## 许可证与致谢

Gitloom 是一个独立项目，基于 **GNU General Public License v2.0** 发布 —— 详见 [LICENSE](LICENSE)。

本项目基于 [CariSoftwareBR](https://github.com/CariSoftwareBR) 的 [OpenGitDesktop](https://github.com/CariSoftwareBR/OpenGitDesktop) 派生并独立开发，保留其 GPL-2.0 许可与署名。衷心感谢上游作者与贡献者。

Gitloom 与 GitHub、GitLab、OpenAI、Anthropic 或本文提及的任何第三方产品均无关联，也未获得其认可；所有商标归各自所有者所有。

<p align="center">
  <a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a>
</p>
