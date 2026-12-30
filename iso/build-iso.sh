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

echo "[2/4] Staging complete ArchISO profile (UEFI systemd-boot + BIOS syslinux + live hemos user)..."
rm -rf "$STAGE_DIR" "$WORK_DIR"
cp -a "$RELENG" "$STAGE_DIR"

# Overlay hemOS profiledef, package list, and keep releng's clean pacman.conf
cp "$ISO_SRC/profiledef.sh" "$STAGE_DIR/profiledef.sh"
cp "$ISO_SRC/packages.x86_64" "$STAGE_DIR/packages.x86_64"
install -Dm644 "$STAGE_DIR/pacman.conf" "$STAGE_DIR/airootfs/etc/pacman.conf"

# Brand UEFI systemd-boot menu & speed up boot timeout to 3s
sed -i 's/^timeout .*/timeout 3/' "$STAGE_DIR/efiboot/loader/loader.conf"
if [ -f "$STAGE_DIR/efiboot/loader/entries/01-archiso-linux.conf" ]; then
  sed -i 's/^title .*/title   hemOS Live (x86_64, UEFI)/' "$STAGE_DIR/efiboot/loader/entries/01-archiso-linux.conf"
fi

# Fix root shell (/bin/bash instead of missing zsh!) and add live non-root `hemos` user for Wayland/Sway/Hyprland
cat > "$STAGE_DIR/airootfs/etc/passwd" <<'EOF'
root:x:0:0:root:/root:/usr/bin/bash
hemos:x:1000:1000:hemOS Live:/home/hemos:/usr/bin/bash
EOF

cat > "$STAGE_DIR/airootfs/etc/shadow" <<'EOF'
root::14871::::::
hemos::14871::::::
EOF

cat > "$STAGE_DIR/airootfs/etc/group" <<'EOF'
root:x:0:root
wheel:x:998:hemos
video:x:986:hemos
audio:x:995:hemos
input:x:994:hemos
seat:x:970:hemos
hemos:x:1000:
EOF

mkdir -p "$STAGE_DIR/airootfs/etc/sudoers.d"
echo "%wheel ALL=(ALL:ALL) NOPASSWD: ALL" > "$STAGE_DIR/airootfs/etc/sudoers.d/10-hemos-live"

# Autologin `hemos` on tty1 and auto-launch hemOS Wayland desktop session!
mkdir -p "$STAGE_DIR/airootfs/etc/systemd/system/getty@tty1.service.d"
cat > "$STAGE_DIR/airootfs/etc/systemd/system/getty@tty1.service.d/autologin.conf" <<'EOF'
[Service]
ExecStart=
ExecStart=-/sbin/agetty -o '-p -f -- \\u' --noclear --autologin hemos %I $TERM
EOF

# Enable NetworkManager + seatd on live ISO
mkdir -p "$STAGE_DIR/airootfs/etc/systemd/system/multi-user.target.wants"
ln -sf /usr/lib/systemd/system/NetworkManager.service "$STAGE_DIR/airootfs/etc/systemd/system/multi-user.target.wants/NetworkManager.service"
ln -sf /usr/lib/systemd/system/seatd.service "$STAGE_DIR/airootfs/etc/systemd/system/multi-user.target.wants/seatd.service"

# Live hostname = hemos (not archiso)
echo "hemos" > "$STAGE_DIR/airootfs/etc/hostname"

# Live user home + crisp minimal prompt + auto-start hemos-session on tty1
mkdir -p "$STAGE_DIR/airootfs/home/hemos"
cat > "$STAGE_DIR/airootfs/home/hemos/.bashrc" <<'EOF'
export PS1='\[\e[1;31m\]hemOS\[\e[0m\] \[\e[90m\]\w\[\e[0m\] \[\e[31m\]$\[\e[0m\] '
EOF
cat > "$STAGE_DIR/airootfs/home/hemos/.bash_profile" <<'EOF'
[ -f ~/.bashrc ] && . ~/.bashrc
if [ -z "${WAYLAND_DISPLAY:-}" ] && [ "$(tty)" = "/dev/tty1" ]; then
  exec /usr/local/bin/hemos-session
fi
EOF

# Install Pure-Blood hemos CLI + unified GPU desktop suite (hemos-ui -> launcher, bar, hub) + wgpu-native
mkdir -p "$STAGE_DIR/airootfs/usr/local/bin" "$STAGE_DIR/airootfs/usr/local/lib" "$STAGE_DIR/airootfs/etc/ld.so.conf.d" "$STAGE_DIR/airootfs/usr/share/wayland-sessions" "$STAGE_DIR/airootfs/usr/share/hemos"
install -Dm755 "$HEMOS_BIN" "$STAGE_DIR/airootfs/usr/local/bin/hemos"
if [ -f "$ROOT_DIR/libwgpu_native.so" ]; then
  install -Dm755 "$ROOT_DIR/libwgpu_native.so" "$STAGE_DIR/airootfs/usr/local/lib/libwgpu_native.so"
  echo "/usr/local/lib" > "$STAGE_DIR/airootfs/etc/ld.so.conf.d/hemos.conf"
fi
if [ -f "$ISO_SRC/airootfs/usr/share/hemos/wallpaper.png" ]; then
  install -Dm644 "$ISO_SRC/airootfs/usr/share/hemos/wallpaper.png" "$STAGE_DIR/airootfs/usr/share/hemos/wallpaper.png"
fi
if [ -x "$ROOT_DIR/hemos-ui" ]; then
  install -Dm755 "$ROOT_DIR/hemos-ui" "$STAGE_DIR/airootfs/usr/local/bin/hemos-ui"
  printf '#!/usr/bin/env sh\nexport LD_LIBRARY_PATH="/usr/local/lib:${LD_LIBRARY_PATH:-}"\nexec /usr/local/bin/hemos-ui launcher "$@"\n' > "$STAGE_DIR/airootfs/usr/local/bin/hemos-launcher"
  printf '#!/usr/bin/env sh\nexport LD_LIBRARY_PATH="/usr/local/lib:${LD_LIBRARY_PATH:-}"\nexec /usr/local/bin/hemos-ui bar "$@"\n' > "$STAGE_DIR/airootfs/usr/local/bin/hemos-bar"
  printf '#!/usr/bin/env sh\nexport LD_LIBRARY_PATH="/usr/local/lib:${LD_LIBRARY_PATH:-}"\nexec /usr/local/bin/hemos-ui hub "$@"\n' > "$STAGE_DIR/airootfs/usr/local/bin/hemos-hub"
  chmod 755 "$STAGE_DIR/airootfs/usr/local/bin/hemos-launcher" "$STAGE_DIR/airootfs/usr/local/bin/hemos-bar" "$STAGE_DIR/airootfs/usr/local/bin/hemos-hub"
fi
install -Dm755 "$ISO_SRC/airootfs/usr/local/bin/hemos-session" "$STAGE_DIR/airootfs/usr/local/bin/hemos-session"
install -Dm755 "$ISO_SRC/airootfs/usr/local/bin/hemos-install" "$STAGE_DIR/airootfs/usr/local/bin/hemos-install"
install -Dm644 "$ISO_SRC/airootfs/usr/share/wayland-sessions/hemos.desktop" "$STAGE_DIR/airootfs/usr/share/wayland-sessions/hemos.desktop"

cat > "$STAGE_DIR/airootfs/etc/motd" <<'EOF'

  hemOS Live — Zero-Bloat Arch + Hyprland/Sway + Pure Blood OS
  ------------------------------------------------------------
  Launch desktop:       hemos-session
  Install to SSD / VM:  sudo hemos-install
  Host status & AI:     hemos status  |  hemos hub  |  hemos doctor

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
