## New in 0.7.2

- Every app is redesigned with one shared look, in all seven themes.
- The text editor has tabs, a full toolbar, line numbers, code coloring, and find and replace.
- The image app can crop, rotate, flip, adjust, filter, draw and resize, with undo.
- Files has thumbnails, a list view, multi-select, search, a right-click menu, and copy and paste for whole folders.
- Screenshots work again. Before, they failed with "Screenshot failed".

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
