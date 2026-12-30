#!/usr/bin/env bash
# hemOS v0.2.0 — Minimal Zero-Bloat ArchISO Profile
iso_name="hemos"
iso_label="HEMOS_0_6_0"
iso_publisher="hemOS Project <https://github.com/JRH89/hemos>"
iso_application="hemOS — Pure-Blood GPU Desktop OS (Zero AUR, Zero Electron)"
iso_version="0.7.0"
install_dir="hemos"
buildmodes=('iso')
bootmodes=('bios.syslinux' 'uefi.systemd-boot')
arch="x86_64"
pacman_conf="pacman.conf"
airootfs_image_type="squashfs"
airootfs_image_tool_options=('-comp' 'zstd' '-Xcompression-level' '6' '-b' '1M')
file_permissions=(
  ["/etc/shadow"]="0:0:400"
  ["/etc/sudoers.d/10-hemos-live"]="0:0:440"
  ["/root"]="0:0:750"
  ["/home/hemos"]="1000:1000:755"
  ["/home/hemos/.bashrc"]="1000:1000:644"
  ["/home/hemos/.bash_profile"]="1000:1000:644"
  ["/usr/local/bin/hemos"]="0:0:755"
  ["/usr/local/bin/hemos-ui"]="0:0:755"
  ["/usr/local/bin/hemos-launcher"]="0:0:755"
  ["/usr/local/bin/hemos-bar"]="0:0:755"
  ["/usr/local/bin/hemos-hub"]="0:0:755"
  ["/usr/local/lib/libwgpu_native.so"]="0:0:755"
  ["/usr/local/bin/hemos-session"]="0:0:755"
  ["/usr/local/bin/hemos-install"]="0:0:755"
)
