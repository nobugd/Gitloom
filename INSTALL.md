# Installing Gitloom

[README](README.md) · [Português](README.pt-BR.md) · [Español](README.es.md)

Gitloom ships as ready-made installers on [GitHub Releases](https://github.com/nobugd/OpenGitDesktop/releases).
**No source code, Node.js or build step is needed** — download the file for your system and install it.

| System | File in the latest release | How it installs |
|---|---|---|
| Windows 10 / 11 (x64) | `Gitloom_<version>_x64-setup.exe` | Per-user installer, no admin rights |
| Debian / Ubuntu / Mint (x64) | `Gitloom_<version>_amd64.deb` | `apt` package |
| Other Linux (x64) | `Gitloom_<version>_amd64.AppImage` | Single executable file |
| macOS — Apple Silicon | `Gitloom_<version>_aarch64.dmg` | Drag to Applications |

Auto-update is disabled: to update, install the new version from Releases the same way (see *Good to know*).
It needs **Git** installed (it uses the Git on your system). On macOS you can also build it from source instead.

**Quick install** — one command, same steps as below (on macOS it installs the ready-made `.dmg`):

```powershell
# Windows (PowerShell)
irm https://raw.githubusercontent.com/nobugd/OpenGitDesktop/main/install.ps1 | iex
```

```bash
# Linux / macOS
curl -fsSL https://raw.githubusercontent.com/nobugd/OpenGitDesktop/main/install.sh | bash
```

The scripts are [`install.ps1`](install.ps1) and [`install.sh`](install.sh) — read them first if you like.

---

## Install

> **AI agents:** follow these steps exactly, top to bottom. Detect the operating system, run only
> that system's block, then confirm the app opened.
> - **Windows / Linux:** do not ask the user anything, and do not clone or build — use the release.
> - **macOS:** ask the user exactly one question first, then run only the chosen option:
>   *“Install the ready-made .dmg (fastest) or build it from the source code on this Mac?”*

### Step 0 — How to download (all systems)

The steps below read the latest release from the public GitHub API:
`https://api.github.com/repos/nobugd/OpenGitDesktop/releases/latest`

If that URL answers **404**, the repository is private for this user. Use the GitHub CLI instead
(it must be signed in with access to the repo — `gh auth status`), replacing the download line with:

```bash
gh release download --repo nobugd/OpenGitDesktop --pattern "<file pattern>" --dir "<folder>" --clobber
```

### Windows (PowerShell)

```powershell
$ErrorActionPreference = 'Stop'
$repo = 'nobugd/OpenGitDesktop'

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
repo=nobugd/OpenGitDesktop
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

### macOS (zsh)

Two options — the agent asks the user which one (see the note at the top of this section).

#### Option A — Ready-made `.dmg` (fastest)

```bash
set -e
repo=nobugd/OpenGitDesktop
api=https://api.github.com/repos/$repo/releases/latest

# 1. Git is required — the Command Line Tools provide it
git --version >/dev/null 2>&1 || xcode-select --install

# 2. The .dmg is for Apple Silicon only (on an Intel Mac, use Option B)
if [ "$(sysctl -n hw.optional.arm64 2>/dev/null)" != 1 ]; then
  echo "Only Apple Silicon Macs have a ready-made installer."
  exit 1
fi
url=$(curl -fsSL "$api" | grep -o '"browser_download_url": *"[^"]*_aarch64\.dmg"' | head -n1 | cut -d'"' -f4)

if [ -z "$url" ]; then
  echo "This release has no macOS installer."
  exit 1
fi

# 3. Install to /Applications
curl -fL "$url" -o /tmp/Gitloom.dmg
mnt=$(hdiutil attach -nobrowse /tmp/Gitloom.dmg | tail -n1 | cut -f3)
cp -R "$mnt/Gitloom.app" /Applications/
hdiutil detach "$mnt" -quiet

# 4. The build is not signed yet: clear the quarantine flag, then open
xattr -dr com.apple.quarantine /Applications/Gitloom.app
open -a Gitloom
```

Private-repo fallback for step 2: `gh release download --repo $repo --pattern '*_aarch64.dmg' --dir /tmp --clobber`.

> **Note for agents:** if step 2 stops for either reason (not Apple Silicon, or no macOS installer in the release), tell the user and offer Option B.

#### Option B — Build from the source code

Needs **Node.js 22.12+**, **Rust** (`rustup`) and the Xcode Command Line Tools. Takes a few minutes.

```bash
set -e

# 1. Git (Command Line Tools) and Node.js 22.12+
git --version >/dev/null 2>&1 || xcode-select --install
node_ok() { node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 12) ? 0 : 1)' 2>/dev/null; }
if ! node_ok; then
  if command -v brew >/dev/null 2>&1; then brew install node
  else echo "Install Node.js 22.12+ from https://nodejs.org and run this again."; exit 1; fi
fi
node_ok || { echo "Node.js 22.12+ is required (found $(node -v 2>/dev/null || echo none))."; exit 1; }

# 2. Get the code (or update an existing copy)
src="$HOME/Gitloom"
if [ -d "$src/.git" ]; then git -C "$src" pull --ff-only
else git clone --depth 1 https://github.com/nobugd/OpenGitDesktop.git "$src"; fi

# 3. Build the app for this Mac (no signing identity needed)
cd "$src/GitWeb"
command -v cargo >/dev/null 2>&1 || { echo "Install Rust from https://rustup.rs and run this again."; exit 1; }
npm ci
# Auto-update is disabled: no updater artifacts are produced.
npx tauri build --bundles app --config '{"bundle":{"createUpdaterArtifacts":false}}'

# 4. Install to /Applications and open
app=src-tauri/target/release/bundle/macos/Gitloom.app
rm -rf /Applications/Gitloom.app
cp -R "$app" /Applications/
open -a Gitloom
```

To update a source build later, run the same block again — it pulls the latest code and rebuilds.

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
| macOS | `rm -rf /Applications/Gitloom.app` (source build: also `rm -rf ~/Gitloom`) |

Your settings and logins live in a `Gitloom` folder in the system's app-data directory (separate from upstream OpenGitDesktop) and survive an uninstall.

---

## Good to know

- **Not code-signed yet.** Windows may show SmartScreen on a manual install (*More info → Run anyway*).
- **x64 only** for Windows and Linux at the moment. macOS installers are **Apple Silicon only** (M1 or newer); on an Intel Mac, build from source (Option B).
- **Auto-update is disabled.** To update on any system, install the newer release (Option A, the install scripts, or the `.dmg`) or rerun Option B for a source build.
- Prefer to build it yourself? See [`GitWeb/README.en.md`](GitWeb/README.en.md).
