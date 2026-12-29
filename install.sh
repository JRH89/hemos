#!/usr/bin/env sh
set -eu

REPO="JRH89/hemos"
INSTALL_DIR="${HEMOS_INSTALL_DIR:-$HOME/.blood/bin}"

OS="$(uname -s)"
ARCH="$(uname -m)"
case "$OS/$ARCH" in
  Linux/x86_64)  TARGET="linux-x86_64" ;;
  Darwin/arm64)  TARGET="macos-arm64" ;;
  *)
    echo "hemos: unsupported platform $OS/$ARCH — install from source via bloodbank install github:$REPO" >&2
    exit 1
    ;;
esac

TAG="$(curl -fsSL "https://api.github.com/repos/$REPO/releases/latest" | sed -n 's/.*"tag_name": *"\([^"]*\)".*/\1/p' | head -n 1)"
if [ -z "$TAG" ]; then
  echo "hemos: could not resolve latest release tag" >&2
  exit 1
fi

ARCHIVE="hemos-$TARGET.tar.gz"
BASE="https://github.com/$REPO/releases/download/$TAG"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

curl -fsSL "$BASE/$ARCHIVE" -o "$TMP/$ARCHIVE"
curl -fsSL "$BASE/SHA256SUMS.txt" -o "$TMP/SHA256SUMS.txt"

(
  cd "$TMP"
  grep "  $ARCHIVE\$" SHA256SUMS.txt > check.sha256
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum -c check.sha256
  else
    shasum -a 256 -c check.sha256
  fi
)

mkdir -p "$INSTALL_DIR"
tar -xzf "$TMP/$ARCHIVE" -C "$TMP"
mv "$TMP/hemos" "$INSTALL_DIR/hemos"
chmod +x "$INSTALL_DIR/hemos"
echo "✓ installed hemos $TAG to $INSTALL_DIR/hemos"
