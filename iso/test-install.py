#!/usr/bin/env python3
"""Install hemOS from an ISO in a UEFI virtual machine, then boot the installed disk.

Uses the developer install, disk encryption and a German keyboard, where Y and Z swap places.
Typing the passwords by key position proves that the unlock prompt, login and desktop use that layout.

Usage: sudo iso/test-install.py ISO SCREENSHOT_DIRECTORY
"""
import glob
import os
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import time

PASSWORD = "zany7crazy"
PASSPHRASE = "lazy9zebra"
OVMF = "/usr/share/OVMF"
PROMPT = r"\$(\x1b\[0m)? "


class VM:
    def __init__(self, work, name, arguments):
        self.log = b""
        self.seen = 0
        monitor, serial = f"{work}/{name}.monitor", f"{work}/{name}.serial"
        self.process = subprocess.Popen([
            "qemu-system-x86_64", "-machine", "q35", "-enable-kvm", "-cpu", "host", "-m", "6144", "-smp", "4",
            "-drive", f"if=pflash,format=raw,readonly=on,file={OVMF}/OVMF_CODE_4M.fd",
            "-drive", f"if=pflash,format=raw,file={work}/vars.fd",
            "-drive", f"file={work}/disk.qcow2,format=qcow2,if=virtio,cache=unsafe",
            "-device", "virtio-vga,xres=1280,yres=720", "-nic", "user,model=virtio-net-pci", "-display", "none",
            "-monitor", f"unix:{monitor},server,nowait", "-serial", f"unix:{serial},server,nowait", *arguments])
        self.monitor, self.serial = self.connect(monitor), self.connect(serial)

    @staticmethod
    def connect(path):
        for _ in range(100):
            try:
                connection = socket.socket(socket.AF_UNIX)
                connection.connect(path)
                return connection
            except OSError:
                time.sleep(0.1)
        raise SystemExit(f"Could not connect to {path}")

    def read(self, timeout):
        self.serial.settimeout(timeout)
        try:
            data = self.serial.recv(65536)
        except TimeoutError:
            return
        self.log += data
        sys.stdout.buffer.write(data)
        sys.stdout.flush()

    def wait(self, seconds):
        """Keep reading the console meanwhile. The firmware stops when nobody reads its output."""
        end = time.time() + seconds
        while (left := end - time.time()) > 0:
            self.read(left)

    def expect(self, pattern, timeout=60):
        """Wait for new console output that matches, and return everything up to it."""
        end = time.time() + timeout
        while True:
            text = self.log[self.seen:]
            match = re.search(pattern.encode(), text)
            if match:
                self.seen += match.end()
                return text[:match.end()].decode(errors="replace")
            if time.time() > end:
                raise SystemExit(f"Timed out waiting for {pattern!r}. Last output:\n{self.log[-3000:].decode(errors='replace')}")
            self.read(1)

    def send(self, line):
        time.sleep(0.3)
        self.serial.sendall(line.encode() + b"\r")

    def answer(self, pattern, line, timeout=60):
        self.expect(pattern, timeout)
        self.send(line)

    def run(self, command, timeout=60):
        self.send(f"{command}; echo finished=$?")
        output = self.expect(r"finished=\d+", timeout)
        if not output.endswith("finished=0"):
            raise SystemExit(f"Command failed: {command}")
        return output

    def order(self, command):
        self.monitor.sendall(command.encode() + b"\n")
        self.wait(0.15)

    def press(self, *keys):
        for key in keys:
            self.order(f"sendkey {key}")

    def type_german(self, text):
        """Press the keys that carry these letters on a German keyboard."""
        self.press(*text.translate(str.maketrans("yz", "zy")), "ret")

    def screenshot(self, path):
        image = path + ".ppm"
        self.order(f"screendump {image}")
        self.wait(1.5)
        colors = subprocess.run(["convert", image, "-format", "%k", "info:"], capture_output=True, text=True, check=True)
        subprocess.run(["convert", image, "-resize", "960x", "-quality", "70", path], check=True)
        os.remove(image)
        return int(colors.stdout)

    def stop(self):
        self.process.terminate()
        self.process.wait()


def install(work, iso, shots):
    media = f"{work}/media"
    os.mkdir(media)
    subprocess.run(["mount", "-o", "loop,ro", iso, media], check=True)
    try:
        boot = f"{media}/hemos/boot/x86_64"
        shutil.copy(f"{boot}/vmlinuz-linux", f"{work}/kernel")
        shutil.copy(f"{boot}/initramfs-linux.img", f"{work}/initrd")
        uuid = os.path.basename(glob.glob(f"{media}/boot/*.uuid")[0]).removesuffix(".uuid")
    finally:
        subprocess.run(["umount", media], check=True)
    vm = VM(work, "live", ["-cdrom", iso, "-kernel", f"{work}/kernel", "-initrd", f"{work}/initrd",
                           "-append", f"archisobasedir=hemos archisosearchuuid={uuid} console=tty0 console=ttyS0"])
    try:
        vm.answer("login: ", "hemos", 180)
        vm.expect(PROMPT)
        vm.run("until curl -sfI https://archlinux.org >/dev/null; do sleep 2; done", 90)
        vm.run("until ls /run/user/1000/wayland-*.hemos; do sleep 1; done", 60)
        vm.send("sudo hemos-install --profile developer")
        vm.answer("Keyboard layout", "nonsense")
        vm.answer("No layout has that name", "de")
        vm.expect("now uses the de layout")
        vm.answer("Target disk", "/dev/vda")
        vm.answer("Hostname", "")
        vm.answer("Username", "tester")
        vm.answer("Password for tester", PASSWORD)
        vm.answer("again", "a typo")
        vm.expect("don't match")
        vm.answer("Password for tester", PASSWORD)
        vm.answer("again", PASSWORD)
        vm.answer("Timezone", "")
        vm.answer("Encrypt", "y")
        vm.answer("Type YES", "YES")
        vm.answer("capital letters", "YES")
        vm.answer("Enter passphrase", PASSPHRASE)
        vm.answer("Verify passphrase", PASSPHRASE)
        vm.answer("Enter passphrase", PASSPHRASE)
        started = time.time()
        output = vm.expect("hemOS installed cleanly", 1500)
        print(f"\nInstalled in {time.time() - started:.0f} seconds")
        if "didn't finish installing" in output:
            raise SystemExit("The Blood tools did not install.")
        vm.expect(PROMPT)
        vm.send("sudo cryptsetup open /dev/vda2 check")
        vm.answer("Enter passphrase", PASSPHRASE)
        vm.expect(PROMPT)
        vm.run("sudo mount /dev/mapper/check /mnt && sudo mount /dev/vda1 /mnt/boot && df -h /mnt && cat /mnt/etc/vconsole.conf")
        as_user = "sudo arch-chroot /mnt runuser -l tester -c"
        for tool in "blood bloodbank lancet vein serum ekg aorta coagulate plasma git nvim".split():
            vm.run(f"{as_user} '{tool} --version'")
        vm.run(f"{as_user} 'bloodbank doctor && hemos-dev-setup choices'")
        vm.run("sudo arch-chroot /mnt pacman -Q sof-firmware intel-ucode amd-ucode wireless-regdb vulkan-nouveau intel-media-driver")
        vm.run("test $(sudo arch-chroot /mnt pacman -Qq | grep -cxE 'docker|htop|ttf-firacode-nerd') = 0")
        vm.run("sudo umount -R /mnt && sudo cryptsetup close check && sync")
        vm.screenshot(f"{shots}/1-live.jpg")
    finally:
        vm.stop()


def boot_installed(work, shots):
    vm = VM(work, "installed", [])
    try:
        vm.wait(35)
        vm.screenshot(f"{shots}/2-unlock.jpg")
        vm.type_german(PASSPHRASE)
        vm.wait(35)
        vm.screenshot(f"{shots}/3-login.jpg")
        vm.press(*"tester", "ret")
        vm.wait(3)
        vm.type_german(PASSWORD)
        for _ in range(12):
            vm.wait(5)
            colors = vm.screenshot(f"{shots}/4-desktop.jpg")
            print(f"Colors on screen after login: {colors}")
            if colors > 3000:
                break
        else:
            raise SystemExit("The installed desktop did not appear.")
        vm.wait(8)
        vm.press("meta_l-ret")
        vm.wait(5)
        # On a German keyboard the Y and Z positions type "zy".
        vm.press(*"echo", "spc", "y", "z", "ret")
        vm.press(*"blood", "spc", *"help", "ret")
        vm.wait(3)
        vm.screenshot(f"{shots}/5-terminal.jpg")
    finally:
        vm.stop()


def main():
    iso, shots = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2])
    os.makedirs(shots, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=os.path.dirname(iso)) as work:
        shutil.copy(f"{OVMF}/OVMF_VARS_4M.fd", f"{work}/vars.fd")
        subprocess.run(["qemu-img", "create", "-q", "-f", "qcow2", f"{work}/disk.qcow2", "20G"], check=True)
        install(work, iso, shots)
        boot_installed(work, shots)
    print("The installed system unlocked, logged in and started the desktop.")


main()
