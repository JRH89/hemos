## New in 0.7.5

More hardware support, in the live ISO and on installed systems:

- Sound firmware for many newer Intel laptops.
- Processor updates for Intel and AMD.
- Wi-Fi region rules, for 5 and 6 GHz networks.
- Graphics support for the apps on NVIDIA cards, using the open source driver.
- Hardware video playback on Intel graphics.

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
