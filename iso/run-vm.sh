#!/usr/bin/env bash
# hemOS — Launch real bootable hemOS Live ISO in a KVM-accelerated UEFI QEMU VM
# Usage: ./iso/run-vm.sh [--disk-only]
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
OUT_DIR="$ROOT_DIR/out"
ISO="$(ls -t "$OUT_DIR"/hemos-*.iso 2>/dev/null | head -n 1 || true)"
DISK="$OUT_DIR/hemos-vm.qcow2"
VARS="$OUT_DIR/OVMF_VARS.fd"

if ! command -v qemu-system-x86_64 >/dev/null 2>&1; then
  echo "qemu-system-x86_64 not found. Install with:" >&2
  echo "  sudo pacman -S --needed qemu-desktop edk2-ovmf" >&2
  exit 1
fi

if [ ! -f "$DISK" ]; then
  echo "Creating 20G virtual SSD at $DISK..."
  qemu-img create -f qcow2 "$DISK" 20G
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
if [ "${1:-}" != "--disk-only" ]; then
  if [ -z "$ISO" ] || [ ! -f "$ISO" ]; then
    echo "No hemos-*.iso found in $OUT_DIR" >&2
    exit 1
  fi
  CD_FLAGS=(-cdrom "$ISO" -boot menu=on,order=dc)
fi

echo "Booting hemOS UEFI VM (4 vCPU, 4G RAM, KVM, 20G virtio SSD)..."
exec qemu-system-x86_64 \
  -machine q35 \
  "${KVM_FLAGS[@]}" \
  -m 4096 -smp 4 \
  "${UEFI_FLAGS[@]}" \
  -drive "file=$DISK,format=qcow2,if=virtio" \
  "${CD_FLAGS[@]}" \
  -vga std \
  -device virtio-keyboard-pci \
  -device virtio-mouse-pci \
  -nic user,model=virtio-net-pci \
  -display gtk
