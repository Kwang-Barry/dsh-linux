#!/usr/bin/env bash
# Install or update DSH Linux (Ubuntu x64 community build based on DeepSeek Harness).
#
#   curl -fsSL https://github.com/Kwang-Barry/dsh-linux/releases/latest/download/install-ubuntu.sh | bash
#
# Options:
#   --format appimage|deb  Artifact format to install (default: appimage)
#   --version <tag>        Install a specific release tag (default: newest SemVer release)
#   --prefix <dir>         Install prefix for AppImage mode (default: ~/.local)
#   --repo <owner/repo>    GitHub repository (default: Kwang-Barry/dsh-linux)
#   --update               Install only when a newer release exists
#   --check                Report whether an update is available without installing
#   --force                Reinstall even when the installed copy is current
set -euo pipefail

REPO="${DSH_LINUX_REPO:-Kwang-Barry/dsh-linux}"
FORMAT="appimage"
PREFIX="${PREFIX:-$HOME/.local}"
VERSION=""
MODE="install"
FORCE=0

while [ $# -gt 0 ]; do
  case "$1" in
    --format) FORMAT="${2:?--format requires appimage or deb}"; shift 2 ;;
    --version) VERSION="${2:?--version requires a tag}"; shift 2 ;;
    --prefix) PREFIX="${2:?--prefix requires a directory}"; shift 2 ;;
    --repo) REPO="${2:?--repo requires owner/repo}"; shift 2 ;;
    --update) MODE="update"; shift ;;
    --check) MODE="check"; shift ;;
    --force) FORCE=1; shift ;;
    -h|--help) sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "install-ubuntu: unknown argument $1" >&2; exit 2 ;;
  esac
done

case "$FORMAT" in
  appimage|deb) ;;
  *) echo "install-ubuntu: --format must be appimage or deb (got $FORMAT)" >&2; exit 2 ;;
esac

case "$(uname -m)" in
  x86_64|amd64) ;;
  *) echo "install-ubuntu: only x86_64/amd64 is supported (got $(uname -m))" >&2; exit 1 ;;
esac

command -v curl >/dev/null || { echo "install-ubuntu: curl is required" >&2; exit 1; }
command -v python3 >/dev/null || { echo "install-ubuntu: python3 is required" >&2; exit 1; }
command -v sha256sum >/dev/null || { echo "install-ubuntu: sha256sum is required" >&2; exit 1; }

api="https://api.github.com/repos/$REPO/releases"
if [ -n "$VERSION" ]; then
  tag="v${VERSION#v}"
  release_json="$(curl -fsSL "$api/tags/$tag")"
else
  # Strict SemVer 2.0.0 ranking so final releases (e.g. 0.4.0) always outrank prereleases (0.4.0-rc.1).
  tag="$(curl -fsSL "$api?per_page=100" | python3 -c '
import json, re, sys

SEMVER = re.compile(r"^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z.-]+)?$")

def key(tag_name):
    m = SEMVER.match(tag_name)
    if not m:
        return None
    major, minor, patch = int(m.group(1)), int(m.group(2)), int(m.group(3))
    pre = m.group(4)
    if pre is None:
        return (major, minor, patch, 1, ())
    parts = []
    for item in pre.split("."):
        if item.isdigit():
            parts.append((0, int(item), ""))
        else:
            parts.append((1, 0, item))
    return (major, minor, patch, 0, tuple(parts))

best = None
for rel in json.load(sys.stdin):
    if rel.get("draft"):
        continue
    t = rel.get("tag_name", "")
    k = key(t)
    if k is None:
        continue
    if best is None or k > best[0]:
        best = (k, t)
if best:
    print(best[1])
')"
  [ -n "$tag" ] || { echo "install-ubuntu: no published release found in $REPO" >&2; exit 1; }
  release_json="$(curl -fsSL "$api/tags/$tag")"
fi

tag="$(printf '%s' "$release_json" | python3 -c 'import json,sys; print(json.load(sys.stdin)["tag_name"])')"
assets="$(printf '%s' "$release_json" | python3 -c '
import json,sys
for asset in json.load(sys.stdin).get("assets", []):
    print(asset["name"] + "\t" + asset["browser_download_url"])
')"

sums_line="$(printf '%s\n' "$assets" | grep -E '(^|/)SHA256SUMS\.txt$' | head -1 || true)"
[ -n "$sums_line" ] || { echo "install-ubuntu: release $tag has no SHA256SUMS.txt" >&2; exit 1; }
sums_url="${sums_line#*$'\t'}"

if [ "$FORMAT" = "deb" ]; then
  deb_status="$(dpkg-query -W -f='${Status}\t${Version}' deepseek-harness 2>/dev/null || true)"
  current=""
  case "$deb_status" in
    "install ok installed"*) current="${deb_status#*$'\t'}" ;;
  esac
  target_ver="${tag#v}"
  # electron-builder/fpm replaces '-' with '~' in Debian package versions (e.g. 0.4.0-rc.1 -> 0.4.0~rc.1).
  target_deb_ver="${target_ver//-/\~}"
  if [ "$MODE" = "check" ]; then
    if [ "$current" != "$target_deb_ver" ]; then
      echo "update available (.deb): ${current:-not installed} -> $target_ver"
    else
      echo "up to date (.deb): $target_ver"
    fi
    exit 0
  fi
  if [ "$MODE" = "update" ] && [ "$FORCE" = "0" ] && [ "$current" = "$target_deb_ver" ]; then
    echo "up to date (.deb): $target_ver"
    exit 0
  fi

  deb_line="$(printf '%s\n' "$assets" | grep -E '\.deb$' | head -1 || true)"
  [ -n "$deb_line" ] || { echo "install-ubuntu: release $tag has no .deb asset" >&2; exit 1; }
  deb_name="${deb_line%%$'\t'*}"
  deb_url="${deb_line#*$'\t'}"

  tmp="$(mktemp -d)"
  trap 'rm -rf "$tmp"' EXIT
  chmod 755 "$tmp"
  echo "install-ubuntu: downloading $tag ($deb_name)"
  curl -fsSL -o "$tmp/$deb_name" "$deb_url"
  curl -fsSL -o "$tmp/SHA256SUMS.txt" "$sums_url"
  ( cd "$tmp" && sha256sum -c SHA256SUMS.txt --ignore-missing )

  apt_args=(install -y)
  if [ -n "$current" ] && [ "$current" = "$target_deb_ver" ]; then
    apt_args+=(--reinstall)
  elif [ -n "$current" ] && [ "$FORCE" = "1" ]; then
    apt_args+=(--reinstall --allow-downgrades)
  fi
  echo "install-ubuntu: installing $deb_name via apt"
  sudo apt-get "${apt_args[@]}" "$tmp/$deb_name"
  echo "install-ubuntu: installed deepseek-harness $target_ver (.deb)"
  echo "install-ubuntu: launch with 'deepseek-harness' or from your application menu"
  exit 0
fi

# AppImage mode: leaves desktop entry registration to upstream's native linux-appimage-entry.ts
# so deepseek-harness.desktop, dsh:// links, and "Manage dsh Command..." stay consistent.
version_file="$PREFIX/share/deepseek-harness/dsh-linux-version"
hash_file="$PREFIX/share/deepseek-harness/dsh-linux-appimage.sha256"
installed="$PREFIX/bin/deepseek-harness"
current="$(cat "$version_file" 2>/dev/null || true)"
expected_hash="$(cat "$hash_file" 2>/dev/null || true)"
actual_hash=""
[ -f "$installed" ] && actual_hash="$(sha256sum "$installed" | cut -d' ' -f1)"
healthy=0
[ -n "$expected_hash" ] && [ "$actual_hash" = "$expected_hash" ] && healthy=1

if [ "$MODE" = "check" ]; then
  if [ "$current" != "$tag" ]; then
    echo "update available (AppImage): ${current:-not installed} -> $tag"
  elif [ "$healthy" != "1" ]; then
    echo "installed AppImage is missing or modified; run dsh-ubuntu-update"
  else
    echo "up to date (AppImage): $tag"
  fi
  exit 0
fi

if [ "$MODE" = "update" ] && [ "$FORCE" = "0" ] && [ "$current" = "$tag" ] && [ "$healthy" = "1" ]; then
  echo "up to date (AppImage): $tag"
  exit 0
fi

appimage_line="$(printf '%s\n' "$assets" | grep -E '\.AppImage$' | head -1 || true)"
[ -n "$appimage_line" ] || { echo "install-ubuntu: release $tag has no AppImage asset" >&2; exit 1; }
appimage_name="${appimage_line%%$'\t'*}"
appimage_url="${appimage_line#*$'\t'}"

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
echo "install-ubuntu: downloading $tag ($appimage_name)"
curl -fsSL -o "$tmp/$appimage_name" "$appimage_url"
curl -fsSL -o "$tmp/SHA256SUMS.txt" "$sums_url"
( cd "$tmp" && sha256sum -c SHA256SUMS.txt --ignore-missing )
appimage_hash="$(grep -E "  $appimage_name$" "$tmp/SHA256SUMS.txt" | cut -d' ' -f1 | head -1)"
[ -n "$appimage_hash" ] || { echo "install-ubuntu: SHA256SUMS.txt has no entry for $appimage_name" >&2; exit 1; }

mkdir -p "$PREFIX/bin" "$PREFIX/share/deepseek-harness"
install -m 0755 "$tmp/$appimage_name" "$installed"
printf '%s\n' "$tag" > "$version_file"
printf '%s\n' "$appimage_hash" > "$hash_file"

cat > "$PREFIX/bin/dsh-ubuntu-update" <<EOF
#!/usr/bin/env bash
exec bash -c 'curl -fsSL "https://github.com/$REPO/releases/latest/download/install-ubuntu.sh" | bash -s -- --repo "$REPO" --prefix "$PREFIX" --update "\$@"' -- "\$@"
EOF
chmod 0755 "$PREFIX/bin/dsh-ubuntu-update"

echo "install-ubuntu: installed $tag to $installed"
echo "install-ubuntu: first launch automatically registers deepseek-harness.desktop and supports in-app updates + 'Manage dsh Command...'"
echo "install-ubuntu: run 'dsh-ubuntu-update' (or 'dsh-ubuntu-update --format deb') to update from terminal"
case ":$PATH:" in
  *":$PREFIX/bin:"*) ;;
  *) echo "install-ubuntu: add $PREFIX/bin to PATH to run 'deepseek-harness' from a terminal" ;;
esac
