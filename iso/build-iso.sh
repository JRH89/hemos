#!/usr/bin/env bash
# Build a bootable hemOS x86_64 Live ISO using ArchISO (requires Arch Linux + archiso package).
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
ISO_DIR="$ROOT_DIR/iso"
OUT_DIR="$ROOT_DIR/out"
WORK_DIR="/tmp/hemos-archiso-work"

if ! command -v mkarchiso >/dev/null 2>&1; then
  echo "hemos iso: mkarchiso not found. Install with: sudo pacman -S --needed archiso" >&2
  exit 1
fi

echo "[1/3] Building native Blood hemos binary..."
(cd "$ROOT_DIR" && blood build hemos_cli.main -o "$ISO_DIR/airootfs/usr/local/bin/hemos")
chmod +x "$ISO_DIR/airootfs/usr/local/bin/hemos" "$ISO_DIR/airootfs/usr/local/bin/hemos-session"

echo "[2/3] Preparing ArchISO profile..."
mkdir -p "$OUT_DIR"
cp /etc/pacman.conf "$ISO_DIR/pacman.conf"

echo "[3/3] Building bootable ISO (sudo mkarchiso)..."
sudo rm -rf "$WORK_DIR"
sudo mkarchiso -v -w "$WORK_DIR" -o "$OUT_DIR" "$ISO_DIR"
echo "✓ Bootable hemOS ISO ready in $OUT_DIR/"
ls -lh "$OUT_DIR"/hemos-*.iso
