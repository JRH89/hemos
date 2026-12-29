#!/usr/bin/env bash
# hemOS — Complete Self-Contained Bootable x86_64 Live ISO Builder (ArchISO + Pure Blood)
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
ISO_SRC="$ROOT_DIR/iso"
STAGE_DIR="/tmp/hemos-iso-profile"
WORK_DIR="/tmp/hemos-iso-work"
OUT_DIR="${HEMOS_ISO_OUT:-$ROOT_DIR/out}"

if ! command -v mkarchiso >/dev/null 2>&1; then
  echo "hemos iso: mkarchiso not found. Install with: sudo pacman -S --needed archiso" >&2
  exit 1
fi

RELENG="/usr/share/archiso/configs/releng"
if [ ! -d "$RELENG" ]; then
  echo "hemos iso: ArchISO releng template not found at $RELENG" >&2
  exit 1
fi

echo "[1/4] Building native Blood hemos binary..."
HEMOS_BIN="${HEMOS_BIN:-$ROOT_DIR/hemos}"
if [ ! -x "$HEMOS_BIN" ]; then
  (cd "$ROOT_DIR" && blood build hemos_cli.main -o "$HEMOS_BIN")
fi

echo "[2/4] Staging complete ArchISO profile (seeded from releng UEFI + BIOS bootloaders)..."
rm -rf "$STAGE_DIR" "$WORK_DIR"
cp -a "$RELENG" "$STAGE_DIR"

# Overlay hemOS profiledef, package list, and airootfs files (keep releng's clean pacman.conf)
cp "$ISO_SRC/profiledef.sh" "$STAGE_DIR/profiledef.sh"
cp "$ISO_SRC/packages.x86_64" "$STAGE_DIR/packages.x86_64"
install -Dm644 "$STAGE_DIR/pacman.conf" "$STAGE_DIR/airootfs/etc/pacman.conf"

mkdir -p "$STAGE_DIR/airootfs/usr/local/bin" "$STAGE_DIR/airootfs/usr/share/wayland-sessions"
install -Dm755 "$HEMOS_BIN" "$STAGE_DIR/airootfs/usr/local/bin/hemos"
install -Dm755 "$ISO_SRC/airootfs/usr/local/bin/hemos-session" "$STAGE_DIR/airootfs/usr/local/bin/hemos-session"
install -Dm755 "$ISO_SRC/airootfs/usr/local/bin/hemos-install" "$STAGE_DIR/airootfs/usr/local/bin/hemos-install"
install -Dm644 "$ISO_SRC/airootfs/usr/share/wayland-sessions/hemos.desktop" "$STAGE_DIR/airootfs/usr/share/wayland-sessions/hemos.desktop"

cat > "$STAGE_DIR/airootfs/etc/motd" <<'EOF'

  hemOS Live ISO — Zero-Bloat Arch + Hyprland/Sway + Pure Blood OS
  ----------------------------------------------------------------
  Start desktop session:  hemos-session
  Install to SSD / VM:    hemos-install
  Host status & AI hub:   hemos status  |  hemos hub  |  hemos doctor

EOF

echo "[3/4] Running mkarchiso (building bootable BIOS + UEFI x86_64 ISO)..."
mkdir -p "$OUT_DIR"
if [ "$(id -u)" -eq 0 ]; then
  mkarchiso -v -w "$WORK_DIR" -o "$OUT_DIR" "$STAGE_DIR"
else
  sudo mkarchiso -v -w "$WORK_DIR" -o "$OUT_DIR" "$STAGE_DIR"
fi

echo "[4/4] Done! Bootable hemOS ISO:"
ls -lh "$OUT_DIR"/hemos-*.iso
