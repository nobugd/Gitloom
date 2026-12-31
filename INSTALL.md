# Installing Gitloom

[README](README.md) · [Português](README.pt-BR.md) · [Español](README.es.md)

Gitloom ships as ready-made installers on [GitHub Releases](https://github.com/nobugd/Gitloom/releases).
**No source code, Node.js or build step is needed** — download the file for your system and install it.
Windows is the primary platform; Linux builds are published alongside it. macOS is not packaged.

| System | File in the latest release | How it installs |
|---|---|---|
| Windows 10 / 11 (x64) | `Gitloom_<version>_x64-setup.exe` | Per-user installer, no admin rights |
| Debian / Ubuntu / Mint (x64) | `Gitloom_<version>_amd64.deb` | `apt` package |
| Other Linux (x64) | `Gitloom_<version>_amd64.AppImage` | Single executable file |

Gitloom checks GitHub Releases for a signed update shortly after launch and every 10 minutes, downloads it in the background, and installs only after you confirm the restart in **About**. Builds older than the first auto-update-enabled release must be updated manually once.
It needs **Git** installed (it uses the Git on your system).

**Quick install** — one command, same steps as below:

```powershell
# Windows (PowerShell)
irm https://raw.githubusercontent.com/nobugd/Gitloom/main/install.ps1 | iex
```

```bash
# Linux
curl -fsSL https://raw.githubusercontent.com/nobugd/Gitloom/main/install.sh | bash
```

The scripts are [`install.ps1`](install.ps1) and [`install.sh`](install.sh) — read them first if you like.

---

## Install

> **AI agents:** follow these steps exactly, top to bottom. Detect the operating system, run only
> that system's block, then confirm the app opened.
> - **Windows / Linux:** do not ask the user anything, and do not clone or build — use the release.
> - **macOS:** tell the user that macOS is not packaged anymore; only Windows and Linux releases are published.

### Step 0 — How to download (all systems)

The steps below read the latest release from the public GitHub API:
`https://api.github.com/repos/nobugd/Gitloom/releases/latest`

If that URL answers **404**, the repository is private for this user. Use the GitHub CLI instead
(it must be signed in with access to the repo — `gh auth status`), replacing the download line with:

```bash
gh release download --repo nobugd/Gitloom --pattern "<file pattern>" --dir "<folder>" --clobber
```

### Windows (PowerShell)

```powershell
$ErrorActionPreference = 'Stop'
$repo = 'nobugd/Gitloom'

# 1. Git is required — install it if missing
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  winget install --id Git.Git -e --source winget --accept-package-agreements --accept-source-agreements
}

# 2. Download the latest installer
$rel   = Invoke-RestMethod "https://api.github.com/repos/$repo/releases/latest" -Headers @{ 'User-Agent' = 'gitloom-install' }
$asset = $rel.assets | Where-Object { $_.name -like 'Gitloom_*_x64-setup.exe' } | Select-Object -First 1
$exe   = Join-Path $env:TEMP $asset.name
Invoke-WebRequest $asset.browser_download_url -OutFile $exe
Unblock-File $exe

# 3. Silent per-user install (no admin prompt)
Start-Process $exe -ArgumentList '/S' -Wait

# 4. Open the app
$app = Get-ChildItem "$env:LOCALAPPDATA\Gitloom" -Filter 'Gitloom.exe' -ErrorAction SilentlyContinue | Select-Object -First 1
Start-Process $app.FullName
```

Private-repo fallback for step 2: `gh release download --repo $repo --pattern 'Gitloom_*_x64-setup.exe' --dir $env:TEMP --clobber`, then set `$exe` to the downloaded file.

A Start-menu and desktop shortcut named **Gitloom** is created.

### Linux (bash)

```bash
set -e
repo=nobugd/Gitloom
api=https://api.github.com/repos/$repo/releases/latest
asset_url() { curl -fsSL "$api" | grep -o '"browser_download_url": *"[^"]*'"$1"'"' | head -n1 | cut -d'"' -f4; }

if command -v apt-get >/dev/null 2>&1; then
  # Debian / Ubuntu / Mint: .deb package (also installs Git if missing)
  curl -fL "$(asset_url '_amd64\.deb')" -o /tmp/gitloom.deb
  sudo apt-get update
  sudo apt-get install -y git /tmp/gitloom.deb
  nohup gitloom >/dev/null 2>&1 &
else
  # Any other distro: AppImage (install git with your package manager if `git --version` fails)
  mkdir -p "$HOME/.local/bin"
  curl -fL "$(asset_url '\.AppImage')" -o "$HOME/.local/bin/Gitloom.AppImage"
  chmod +x "$HOME/.local/bin/Gitloom.AppImage"
  nohup "$HOME/.local/bin/Gitloom.AppImage" >/dev/null 2>&1 &
fi
```

Private-repo fallback: `gh release download --repo $repo --pattern '*_amd64.deb' --dir /tmp --clobber` (or `--pattern '*.AppImage'`).

If the AppImage does not start on Ubuntu 22.04+, install FUSE 2: `sudo apt-get install -y libfuse2`.

### Done

The app opens on the start screen. From there: **Open** a local repository, **Clone** one, or sign in with GitHub.
The AI assistant is optional and is configured later in **Settings**.

---

## Uninstall

| System | Command |
|---|---|
| Windows | Settings → Apps → *Gitloom* → Uninstall (or run `uninstall.exe /S` from `%LOCALAPPDATA%\Gitloom`) |
| Debian / Ubuntu | `sudo apt-get remove gitloom` |
| AppImage | `rm ~/.local/bin/Gitloom.AppImage` |

Your settings and logins live in a `Gitloom` folder in the system's app-data directory (separate from upstream OpenGitDesktop) and survive an uninstall.

---

## Good to know

- **Not code-signed yet.** Windows may show SmartScreen on a manual install (*More info → Run anyway*).
- **x64 only** for Windows and Linux at the moment. Windows is the primary platform; Linux builds are published alongside it. macOS is not packaged.
- **Auto-update is enabled.** The app checks for a signed update from GitHub Releases, downloads it in the background and asks before restarting to install. You can also check manually in **About**. If you are on a version older than the first auto-update-enabled release, install that release once manually.
- Prefer to build it yourself? See [`GitWeb/README.en.md`](GitWeb/README.en.md).
