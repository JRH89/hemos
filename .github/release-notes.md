## New in 0.7.3

- Open apps change color as soon as you pick a theme. Terminals pick it up when you open a new one.
- The launcher puts the best match first, so typing "text" opens Text Editor.
- Esc closes the right-click menu in Files and the dialogs in the apps.
- The disk image includes the Inter font, so every app looks the way it was designed.
- There is a new one-minute film of the desktop, also in your Videos folder.

## Download the desktop

Get **hemos-desktop-x86_64.iso** below. It is the whole OS: the hemOS Wayland compositor, launcher, Hub, Files, Setup and the other built-in apps on Arch Linux.

**Run it from a USB stick**
1. Write the ISO to a USB stick with [balenaEtcher](https://etcher.balena.io), or Rufus in DD mode. This erases the stick.
2. Turn off Secure Boot, then boot from the stick.
3. Choose **Try hemOS**. The live session leaves your disk alone unless you choose to install.

**Run it in a virtual machine**

Put the ISO in `out/` in a checkout of this repository, then run `./iso/run-vm.sh --live-only --fullscreen`. Any x86-64 VM with UEFI should also work.

hemOS is a development preview. Back up your files before installing it to a disk.

## Command-line tool

**hemos-linux-x86_64.tar.gz** is the standalone `hemos` command with the experimental kernel simulator. It does not include the desktop.
