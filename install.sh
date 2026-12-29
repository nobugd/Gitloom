#!/usr/bin/env bash
# Gitloom installer for Linux (x64) and macOS.
#
#   curl -fsSL https://raw.githubusercontent.com/nobugd/OpenGitDesktop/main/install.sh | bash
#
# Linux:  Debian / Ubuntu / Mint get the .deb (apt, also installs Git);
#         any other distro gets the AppImage in ~/.local/bin.
# macOS:  Apple Silicon only: the ready-made .dmg, copied to /Applications.
#         To build from source instead, see INSTALL.md.
# Set GITLOOM_NO_LAUNCH=1 to install without opening the app.

# Everything runs inside main(), so a download cut short never runs half a script.
main() {
  set -euo pipefail

  local repo=nobugd/OpenGitDesktop
  local api="https://api.github.com/repos/$repo/releases/latest"
  tmp=$(mktemp -d)  # not local: the EXIT trap runs after main() returns
  trap 'rm -rf "$tmp"' EXIT

  say()  { printf '==> %s\n' "$*"; }
  fail() { printf 'Error: %s\n' "$*" >&2; exit 1; }
  launch() { [ "${GITLOOM_NO_LAUNCH:-}" != 1 ]; }

  command -v curl >/dev/null 2>&1 || fail "curl is required."

  say "Finding the latest release..."
  local release
  release=$(curl -fsSL -H 'User-Agent: gitloom-install' "$api") || fail "could not read $api"
  # First download URL whose file name matches the pattern (an extended regex).
  asset_url() {
    printf '%s\n' "$release" | grep -oE '"browser_download_url": *"[^"]*'"$1"'"' | head -n1 | cut -d'"' -f4
  }
  download() {  # $1 url, $2 file
    [ -n "$1" ] || fail "this release has no installer for your system."
    say "Downloading ${1##*/}..."
    curl -fL --progress-bar "$1" -o "$2"
  }

  local sudo=""
  [ "$(id -u)" -eq 0 ] || sudo=sudo

  case "$(uname -s)" in
    Linux)
      [ "$(uname -m)" = x86_64 ] || fail "only x64 Linux builds are published for now (this machine is $(uname -m))."

      if command -v apt-get >/dev/null 2>&1; then
        download "$(asset_url '_amd64\.deb')" "$tmp/gitloom.deb"
        chmod 644 "$tmp/gitloom.deb"   # apt's sandbox user must be able to read it
        chmod 755 "$tmp"
        say "Installing the .deb package (this asks for your password)..."
        $sudo apt-get update -qq
        $sudo apt-get install -y git "$tmp/gitloom.deb"
        say "Gitloom installed. Find it in your app menu, or run: gitloom"
        if launch && [ -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]; then
          nohup gitloom >/dev/null 2>&1 &
        fi
      else
        local bin="$HOME/.local/bin" app
        app="$bin/Gitloom.AppImage"
        mkdir -p "$bin"
        download "$(asset_url '\.AppImage')" "$tmp/Gitloom.AppImage"
        chmod +x "$tmp/Gitloom.AppImage"
        mv -f "$tmp/Gitloom.AppImage" "$app"
        say "Gitloom installed: $app"
        command -v git >/dev/null 2>&1 || say "Git was not found: install it with your package manager (the app needs it)."
        say "If it does not start, install FUSE 2 (libfuse2 / fuse2 / fuse-libs)."
        if launch && [ -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]; then
          nohup "$app" >/dev/null 2>&1 &
        fi
      fi
      ;;

    Darwin)
      # Asked of the CPU: under Rosetta, uname says x86_64 on Apple Silicon too.
      [ "$(sysctl -n hw.optional.arm64 2>/dev/null)" = 1 ] || fail "only Apple Silicon Macs (M1 or newer) have a ready-made build. To build from source, see INSTALL.md."

      if ! git --version >/dev/null 2>&1; then
        say "Git is required: opening the Command Line Tools installer. Finish it, then open the app."
        xcode-select --install 2>/dev/null || true
      fi

      download "$(asset_url '_aarch64\.dmg')" "$tmp/Gitloom.dmg"

      say "Installing to /Applications..."
      local mnt="$tmp/mnt" dest=/Applications/Gitloom.app
      mkdir -p "$mnt"
      hdiutil attach -nobrowse -readonly -quiet -mountpoint "$mnt" "$tmp/Gitloom.dmg"
      local s=""
      [ -w /Applications ] || s=$sudo
      $s rm -rf "$dest"
      $s cp -R "$mnt/Gitloom.app" /Applications/
      hdiutil detach "$mnt" -quiet || true

      # The build is not code-signed yet: clear the quarantine flag so it opens.
      $s xattr -dr com.apple.quarantine "$dest" 2>/dev/null || true
      say "Gitloom installed: $dest"
      if launch; then open -a Gitloom; fi
      ;;

    *)
      fail "unsupported system $(uname -s). On Windows, run in PowerShell: irm https://raw.githubusercontent.com/$repo/main/install.ps1 | iex"
      ;;
  esac
}

main "$@"
