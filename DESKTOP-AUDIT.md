# hemOS desktop audit and handoff

Updated 2026-12-31. This is a development audit based on source inspection and the user's first physical USB session. It is a work queue, not a hardware certification. The earlier HANDOFF.md describes an obsolete Hyprland-era build. The current desktop uses the hemOS wlroots compositor in compositor/main.c.

## User report

The USB desktop booted and other controls worked. Wi-Fi did not work on the user's ThinkPad. The clock's calendar is too small and has no task entry. The user wants shutdown and restart, brightness, power profiles, weather, optional system metrics, and every customization accessible through both configuration files and UI.

## Work started

- gui/quick_settings.blood adds shutdown/restart, brightness controls, detected power profiles, and a bar metrics setting. Brightness uses brightnessctl and profiles use powerprofilesctl. Both packages are added to iso/packages.x86_64. They require testing on physical hardware, including authorization and systems without supported backlights or profiles.
- gui/bar.blood hides CPU and RAM by default. Quick Settings → Bar toggles ~/.config/hemos/bar-metrics between on and off. The bar refreshes every two seconds. Its Power button opens the new power controls.
- gui/calendar.blood enlarges the calendar and adds date selection, local task creation, and completion toggles. Task rows are stored in per-day files under ~/.local/share/hemos/calendar and saved atomically.
- Blood test, check and lint passed after these changes. The USB ISO predates them. Rebuild and validate before providing a new image.

## Priorities

1. **Installer and recovery.** The existing hemos-install wipes a whole chosen disk. It cannot preserve the user's encrypted existing installation for dual boot. Do not present it as a safe alongside installer. Build and test an explicit partition-preserving path on disposable encrypted virtual disks, preserve existing boot entries, and verify recovery. A physical disk requires a separate explicit authorization.
2. **Wi-Fi.** The image contains NetworkManager and firmware and enables NetworkManager. The Wi-Fi screen detects nmcli devices and opens nmtui in a terminal. USB boot does not inherently disable Wi-Fi. Gather the device PCI ID, kernel driver, firmware errors, rfkill state, NetworkManager device status and the exact failure on the ThinkPad. Verify scanning, passwords, hidden networks, reconnection, and error feedback. Avoid collecting network passwords in logs.
3. **System controls.** Test shutdown/restart without terminating the host, brightness bounds and feedback, external monitors, AC-only systems, and available power profiles. Confirm brightnessctl permissions and power-profiles-daemon activation under the actual login and polkit session. Add current profile and error details. Test suspend, display hotplug, sound output switching, and Bluetooth pairing/reconnect.
4. **Calendar and tasks.** The calendar now supports selecting a date, adding local tasks, and marking them complete. Next add editing, deletion, keyboard access, and local events. Protect updates from concurrent calendar windows and test reopen persistence in a guest. Calendar-provider linking, sync and conflict handling remain unimplemented.
5. **Weather.** No weather widget or location permission flow exists. Design opt-in location or manually entered location, a reliable data source, caching and offline/error states. Verify provider terms and network behavior before choosing a service. Never infer exact location without consent.
6. **Configuration.** There is no complete bidirectional configuration model. Inventory every desktop setting and shortcut, define validated versioned files under ~/.config/hemos, preserve unknown values, write atomically, and have UI and compositor consume the same source. Handle invalid edits, file change reload, defaults, profile import/export and backup exclusions for secrets. bar-metrics is currently a single text file containing on or off.
7. **Files and picker.** Files supports navigation, single selection, context actions, file copy/cut/paste, thumbnails and Trash through gio. Directory copy and robust cross-filesystem moves need work. Test large directories, permissions, collisions, removable drives, trash restore conflicts, and bulk operations. The media picker has separate navigation and needs the same polish and accessibility.
8. **Text Editor.** Multiline editing and basic find, clipboard and history exist. Validate selection, Unicode graphemes, scrolling, IME, large documents, atomic save failure and overwrite workflows. File open/save still use path fields. Native close and unsaved changes need robust confirmation.
9. **Desktop and bar.** Workspace-specific shortcuts, grouping, order controls, and bar pins exist. Drag positioning is absent. Check monitor scaling, multiple displays, dynamic width, overflow, focus, accessibility, theme updates and small screens. Built-in icons have fallbacks for other apps.
10. **Developer setup and secrets.** Package transactions, Git/SSH, basic variable scopes and keyring workflows have source implementations. Fresh installed regular-user verification is incomplete. Test authentication, keyring unlock and persistence, GitHub SSH, software transactions, backup/restore and project secret handling without logging credentials.
11. **Release readiness.** Run blood test, blood check, blood lint, native builds, automated tests and real VM interactions. Boot the exact ISO via UEFI and BIOS, install only to scratch VM disks, verify networking and services, then test actual supported hardware. Keep official Arch repos and bloodbank only. Preserve the zero Electron/Waybar/Walker/HTML and no-window-titlebar constraints.

## Key paths

- gui/bar.blood, gui/quick_settings.blood, gui/calendar.blood
- gui/essentials.blood, gui/editor.blood, gui/media.blood, gui/setup.blood
- gui/pins.blood, gui/icons.blood, compositor/main.c
- iso/packages.x86_64, iso/build-iso.sh, iso/airootfs/usr/local/bin/hemos-install
- Latest USB preview before this audit: out/hemos-0.7.0-native-usb-preview-x86_64.iso
- The user’s installed system and physical disks must be left untouched without explicit authorization.

## Verification caveats

Use a disposable live guest with a temporary UI binary overlay for visual checks. It does not prove laptop backlight, power profile, wireless hardware, installed-user authorization, or the next ISO. Public GitHub main does not yet contain the current local desktop implementation. Preserve the existing uncommitted work and coordinate before committing or publishing.
