#!/usr/bin/env bash
# hemOS — Launch real bootable hemOS Live ISO in a KVM-accelerated UEFI QEMU VM
# Usage: ./iso/run-vm.sh [--disk-only | --live-only] [--fullscreen] [--resolution WIDTHxHEIGHT]
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
OUT_DIR="$ROOT_DIR/out"
ISO="$(ls -t "$OUT_DIR"/hemos-*.iso 2>/dev/null | head -n 1 || true)"
DISK="$OUT_DIR/hemos-vm.qcow2"
VARS="$OUT_DIR/OVMF_VARS.fd"
MODE=""
RESOLUTION="1920x1080"
FULLSCREEN_FLAGS=()
usage() {
  echo "Usage: $0 [--disk-only | --live-only] [--fullscreen] [--resolution WIDTHxHEIGHT]" >&2
  exit 2
}
while [ "$#" -gt 0 ]; do
  case "$1" in
    --disk-only|--live-only)
      [ -z "$MODE" ] || usage
      MODE="$1"
      ;;
    --fullscreen) FULLSCREEN_FLAGS=(-full-screen) ;;
    --resolution)
      [ "$#" -ge 2 ] || usage
      RESOLUTION="$2"
      shift
      ;;
    *) usage ;;
  esac
  shift
done
[[ "$RESOLUTION" =~ ^([1-9][0-9]{2,3})x([1-9][0-9]{2,3})$ ]] || usage
WIDTH="${BASH_REMATCH[1]}"
HEIGHT="${BASH_REMATCH[2]}"
(( WIDTH >= 640 && WIDTH <= 7680 && HEIGHT >= 480 && HEIGHT <= 4320 )) || usage
if [ "$MODE" = --live-only ]; then
  VARS="$OUT_DIR/OVMF_VARS.live.fd"
fi

if ! command -v qemu-system-x86_64 >/dev/null 2>&1; then
  echo "qemu-system-x86_64 not found. Install with:" >&2
  echo "  sudo pacman -S --needed qemu-desktop edk2-ovmf" >&2
  exit 1
fi

DISK_FLAGS=()
if [ "$MODE" != --live-only ]; then
  if [ ! -f "$DISK" ]; then
    echo "Creating 20G virtual SSD at $DISK..."
    qemu-img create -f qcow2 "$DISK" 20G
  fi
  DISK_FLAGS=(-drive "file=$DISK,format=qcow2,if=virtio")
fi

KVM_FLAGS=()
if [ -r /dev/kvm ] && [ -w /dev/kvm ]; then
  KVM_FLAGS=(-enable-kvm -cpu host)
fi

UEFI_FLAGS=()
if [ -f /usr/share/edk2/x64/OVMF_CODE.4m.fd ] && [ -f /usr/share/edk2/x64/OVMF_VARS.4m.fd ]; then
  if [ ! -f "$VARS" ]; then
    cp /usr/share/edk2/x64/OVMF_VARS.4m.fd "$VARS"
  fi
  UEFI_FLAGS=(
    -drive "if=pflash,format=raw,readonly=on,file=/usr/share/edk2/x64/OVMF_CODE.4m.fd"
    -drive "if=pflash,format=raw,file=$VARS"
  )
fi

CD_FLAGS=()
if [ "$MODE" != --disk-only ]; then
  if [ -z "$ISO" ] || [ ! -f "$ISO" ]; then
    echo "No hemos-*.iso found in $OUT_DIR" >&2
    exit 1
  fi
  CD_FLAGS=(-cdrom "$ISO" -boot menu=on,order=dc)
fi

echo "Booting hemOS UEFI VM (2 vCPU, 2G RAM, KVM, VirGL GPU, ${WIDTH}x${HEIGHT})..."
exec qemu-system-x86_64 \
  -machine q35 \
  "${KVM_FLAGS[@]}" \
  -m 2048 -smp 2 \
  "${UEFI_FLAGS[@]}" \
  "${DISK_FLAGS[@]}" \
  "${CD_FLAGS[@]}" \
  -device "virtio-vga-gl,xres=$WIDTH,yres=$HEIGHT" \
  -display sdl,gl=on \
  "${FULLSCREEN_FLAGS[@]}" \
  -device virtio-keyboard-pci \
  -device virtio-tablet-pci \
  -audiodev sdl,id=audio0 \
  -device ich9-intel-hda \
  -device hda-duplex,audiodev=audio0 \
  -nic user,model=virtio-net-pci
