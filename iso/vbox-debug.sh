#!/usr/bin/env bash
# Temporary: boot the released ISO in VirtualBox and dump the session errors.
set -x
sudo rmmod kvm_amd kvm_intel kvm 2>/dev/null
sudo apt-get update -qq
sudo apt-get install -y -qq "linux-headers-$(uname -r)" build-essential imagemagick libxt6t64 libxmu6 libxcursor1 libxinerama1 libxrandr2 libsdl2-2.0-0 libsdl2-ttf-2.0-0 libopus0 libvpx9 libtpms0 liblzf1 libcurl4t64 libgl1 libegl1 libasound2t64 libpulse0 libdevmapper1.02.1 >/tmp/apt.log 2>&1 || tail -20 /tmp/apt.log
base=https://download.virtualbox.org/virtualbox
latest=$(curl -fsSL $base/LATEST.TXT)
cd /tmp
curl -fsSLO "$base/$latest/SHA256SUMS"
run=$(grep -oE "VirtualBox-$latest-[0-9]+-Linux_amd64.run" SHA256SUMS | head -1)
curl -fsSLO "$base/$latest/$run"
sha256sum -c --ignore-missing SHA256SUMS || exit 1
sudo sh "$run" 2>&1 | tail -25
sudo modprobe vboxdrv || { sudo tail -40 /var/log/vbox-setup.log; exit 1; }
ls -ld / /opt /opt/VirtualBox
sudo chown root:root /opt; sudo chmod 755 /opt
sudo rmmod kvm_amd kvm_intel kvm 2>/dev/null
VBoxManage --version
curl -fsSL -o /tmp/h.iso https://github.com/JRH89/hemos/releases/download/v0.7.0/hemos-desktop-x86_64.iso
v() { sudo VBoxManage "$@"; }
v createvm --name h --ostype ArchLinux_64 --register
v modifyvm h --memory 4096 --cpus 2 --firmware efi --graphicscontroller vmsvga --vram 128 --mouse usbtablet --nic1 nat --uart1 0x3F8 4 --uartmode1 file /tmp/serial.log
v storagectl h --name SATA --add sata --portcount 2
v storageattach h --storagectl SATA --port 1 --device 0 --type dvddrive --medium /tmp/h.iso
ldd /opt/VirtualBox/VBoxHeadless /opt/VirtualBox/VBoxC.so /opt/VirtualBox/VBoxDD.so /opt/VirtualBox/VBoxVMM.so /opt/VirtualBox/VBoxRT.so | grep -B3 "not found"
if ! v startvm h --type headless; then
  sudo timeout 20 /opt/VirtualBox/VBoxHeadless --startvm h 2>&1 | tail -30
  sudo find "/root/VirtualBox VMs/h/Logs" -name "*.log" -exec tail -n 60 {} +
  sudo dmesg | tail -25
  lscpu | grep -iE "model name|virtual|hypervisor"; lsmod | grep -iE "kvm|vbox"
  exit 1
fi
shot() { v controlvm h screenshotpng "/tmp/$1.png"; sudo convert "/tmp/$1.png" -resize 800x -quality 55 "/tmp/$1.jpg"; echo "SHOT $1 $(sudo base64 -w0 "/tmp/$1.jpg")"; }
type() { v controlvm h keyboardputstring "$1"; sleep 1; v controlvm h keyboardputscancode 1c 9c; }
set +x
sleep 45; shot t45; sleep 45; shot t90
v controlvm h keyboardputscancode 1d 38 3c bc b8 9d; sleep 4; type hemos; sleep 4; shot tty2
type "(ls -l /dev/dri; systemctl --no-pager status seatd getty@tty1; journalctl -b --no-pager | grep -v audit | tail -250) 2>&1 | sudo tee /dev/ttyS0 >/dev/null"; sleep 25
type "echo ==A | sudo tee /dev/ttyS0; timeout 15 hemos-compositor 2>&1 | sudo tee /dev/ttyS0 >/dev/null"; sleep 22
type "echo ==B | sudo tee /dev/ttyS0; WLR_RENDERER_ALLOW_SOFTWARE=1 WLR_RENDERER=pixman timeout 20 hemos-compositor 2>&1 | sudo tee /dev/ttyS0 >/dev/null"; sleep 12; shot pixman; sleep 14
type "echo ==C | sudo tee /dev/ttyS0; WLR_RENDERER_ALLOW_SOFTWARE=1 WLR_NO_HARDWARE_CURSORS=1 WLR_DRM_NO_ATOMIC=1 timeout 20 hemos-compositor 2>&1 | sudo tee /dev/ttyS0 >/dev/null"; sleep 12; shot legacy; sleep 14
echo "SERIAL BEGIN"; sudo cat /tmp/serial.log; echo "SERIAL END"
sudo grep -iE "error|3D|HM:|NEM|VMMDev: Guest Log" "/root/VirtualBox VMs/h/Logs/VBox.log" | tail -20
