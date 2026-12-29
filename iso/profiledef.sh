#!/usr/bin/env bash
# hemOS v0.2.0 — Minimal Zero-Bloat ArchISO Profile
iso_name="hemos"
iso_label="HEMOS_0_5_0"
iso_publisher="hemOS Project <https://github.com/JRH89/hemos>"
iso_application="hemOS — Keyboard-First Dev & AI-Native Blood Desktop OS"
iso_version="0.5.0"
install_dir="hemos"
buildmodes=('iso')
bootmodes=('bios.syslinux.mbr' 'bios.syslinux.eltorito' 'uefi-x64.systemd-boot.esp' 'uefi-x64.systemd-boot.eltorito')
arch="x86_64"
pacman_conf="pacman.conf"
airootfs_image_type="squashfs"
airootfs_image_tool_options=('-comp' 'zstd' '-Xcompression-level' '6' '-b' '1M')
file_permissions=(
  ["/etc/shadow"]="0:0:400"
  ["/root"]="0:0:750"
  ["/usr/local/bin/hemos"]="0:0:755"
  ["/usr/local/bin/hemos-session"]="0:0:755"
  ["/usr/local/bin/hemos-install"]="0:0:755"
)
