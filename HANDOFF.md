# hemOS — Handoff

> **Current handoff:** Read [DESKTOP-AUDIT.md](DESKTOP-AUDIT.md) first. The historical notes below describe an older desktop and ISO.
>
> **Waiting to be done:** [Publish 0.7.5 to the update server](HANDOFF-UPDATE-SERVER.md).

**Last updated:** 2026-12-29 (commit `1286580` on `main`, `https://github.com/JRH89/hemos`)

## What hemOS Is

A real, bootable Arch-based x86_64 Linux desktop OS (UEFI + BIOS Live ISO + disk installer) where **Pure Blood** owns the visible desktop layer on top of Linux + Hyprland 0.57+ (with Sway fallback on software rendering):

- Zero AUR (official Arch `core`/`extra` repos + `bloodbank` only)
- Zero Electron, zero Waybar, zero Walker, zero bash script soup
- Zero window titlebars / no `×` close buttons (keyboard-first tiling)
- One compiled native Blood GPU binary (`hemos-ui`) serving `hemos-launcher`, `hemos-bar`, and `hemos-hub` via `pkg/ui` + `wgpu-native v29` (Vulkan)

## Current State (`v0.7.0` ISO built, ready to download & verify)

- **Repo:** `/home/jrh89/Projects/hemos` (HEAD `1286580`, pushed to `origin/main`)
- **Local checks:** `blood test` (`8/8` passed), `blood check` (`ok`), `blood lint` (`0 lint findings`)
- **Local Blood toolchain:** `0.0.27`
- **GitHub Actions ISO build SUCCEEDED (`3m38s`):**
  - Workflow: `.github/workflows/iso.yml`
  - Run ID: `52704755638` (`https://github.com/JRH89/hemos/actions/runs/52704755638`)
  - All steps passed, including `--headless-render` GPU verification and artifact upload (`hemos-live-iso-x86_64`).
- **Previous ISO on disk:** `/home/jrh89/Projects/hemos/out/hemos-0.6.0-x86_64.iso` (1.5 GB — replace with `0.7.0` from run `52704755638`)

## What Just Changed in `v0.7.0` (`1286580`)

Fixes for the 4 issues from the `v0.6.0` live VM screenshot:

1. **Clean desktop boot with visible wallpaper (no auto-opened terminal)**
   - Removed the auto-launched terminal from `generate_hyprland_config` in `linux_os.blood`.
   - Removed the auto-welcome terminal injection from `iso/airootfs/usr/local/bin/hemos-session` (Sway fallback).
   - Replaced the near-black placeholder wallpaper with a generated 1920×1080 dark obsidian/indigo/crimson aurora mountain PNG at `iso/airootfs/usr/share/hemos/wallpaper.png` (1.2 MB).
   - Updated `generate_sway_config` in `linux_os.blood` to use `/usr/share/hemos/wallpaper.png fill`.
2. **Full-width edge-to-edge native Wayland layer-shell `hemos-bar`**
   - Rewrote `gui/bar.blood` to call `ui.Window.open_layer` (`zwlr_layer_shell_v1`) when `WAYLAND_DISPLAY` is set (and `--headless-render` is not passed), anchored `bottom: .Some(0), left: .Some(0), right: .Some(0)` with `exclusive_zone: 34`, `layer: .Some(.Top)`, `keyboard: .None`.
   - Uses a clean flat hairline design instead of thick bordered pills.
   - Falls back to `ui.app.run` for `--headless-render` and non-Wayland environments.
   - Removed the hardcoded `move = "10 monitor_h-46"` Hyprland window rule for `hemos-bar` (layer-shell anchors itself).
3. **Fixed broken apps in `hemos-launcher` (`gui/main.blood`)**
   - Tracks `terminal: bool` on `AppTile` and wraps `Terminal=true` apps with `foot -c ~/.config/hemos/foot.ini -e <cmd>` (or `ghostty -e <cmd>`).
   - Filters out `.desktop` entries whose binary does not exist in `/usr/local/bin`, `/usr/bin`, or `/bin` (`binary_exists`).
   - Filters out noisy utility entries (`avahi`, `bssh`, `bvnc`, `qv4l2`, `qvidcap`, `lstopo`, `foot-server`, `footclient`, `thunar-settings`/`bulk`/`volman`, `xterm`, `xdg-*`) and deduplicates names.
   - Added curated top entries (`Terminal`, `Browser`, `Files`, `hemOS AI Hub`, `Neovim`, `System Monitor`, `Next Theme`).
   - Updated `gui/main.blood` `main()` to provide `ui.WaylandHost`.
4. **Packages & ISO version**
   - Bumped `iso_version="0.7.0"` in `iso/profiledef.sh`.
   - Added `nano`, `thunar`, `imv`, `grim`, `slurp`, `wl-clipboard`, `ttf-dejavu`, `htop` to `iso/packages.x86_64` (all official Arch repos, zero AUR).
   - Added `SUPER + B` (`chromium`) and `SUPER + E` (`thunar`) bindings to `hyprland.lua`.
   - Bumped terminal font sizes in `foot.ini` and `ghostty.conf` to `12`.

## Repo Layout

| Path | Purpose |
| --- | --- |
| `types.blood`, `kernel.blood`, `vfs.blood`, `shell.blood`, `desktop.blood`, `linux_os.blood` | Root pure-Blood library (`caps: []`). `linux_os.blood` generates `hyprland.lua`, `sway.conf`, `foot.ini`, `ghostty.conf`, `tmux.conf`, `nvim-theme.lua`, MCP hub JSON, and `bwrap` args. |
| `hemos_tests.blood` | Unit tests (`8/8` passing). |
| `cli/` | `hemos` CLI binary (`status`, `bar`, `apps`, `launch`, `hub`, `theme`, `init-session`, `run`, `ai`, `doctor`, `selftest`, `mcp`). |
| `gui/main.blood` | `hemos-ui` entrypoint + `hemos-launcher` GPU app grid. |
| `gui/bar.blood` | `hemos-bar` GPU status bar (`zwlr_layer_shell_v1` on Wayland). |
| `gui/hub.blood` | `hemos-hub` GPU control center / AI & MCP hub. |
| `iso/packages.x86_64` | Official Arch repo package list (zero AUR). |
| `iso/profiledef.sh` | ArchISO profile metadata & `file_permissions=()` (every executable in `airootfs/` must be listed here). |
| `iso/build-iso.sh` | Builds BIOS + UEFI bootable x86_64 ISO via `mkarchiso`. |
| `iso/run-vm.sh` | Boots `out/hemos-*.iso` locally in QEMU/KVM (`virtio-vga-gl`, `-display sdl,gl=on`, `-m 2048 -smp 2`). |
| `iso/airootfs/usr/local/bin/hemos-session` | Session launcher: `start-hyprland -- -c ~/.config/hemos/hyprland.lua` on GPU, `sway --unsupported-gpu` on software. |
| `iso/airootfs/usr/local/bin/hemos-install` | Disk installer. |
| `iso/airootfs/usr/share/hemos/wallpaper.png` | 1920×1080 dark aurora/mountain wallpaper. |
| `.github/workflows/iso.yml` | Builds `hemos`, `hemos-ui` (with `wgpu-native v29`), runs `--headless-render`, builds ArchISO in Docker, uploads artifact. |

## Key Technical Notes & Gotchas

- **Hyprland 0.57+ uses Lua config** (`hyprland.lua`), started via `start-hyprland -- -c ~/.config/hemos/hyprland.lua` (do not pre-set `XDG_CURRENT_DESKTOP=hemOS`).
- **`foot` 1.25+** uses `[colors-dark]` (not `[colors]`).
- **Blood `pkg/ui` `run_bar_layer`:** Blood rejects closures that use ambient services/failures when passed to `win.poll_inputs_with`. Keep the callback pure (record `s.pending = .Some(other)` and handle process/env/fs side effects outside the callback in the loop).
- **Blood `wgpu-native v29` on Linux:** Blood's C sandbox rejects `-I` paths outside `/usr/local/include` or the package root. Local builds need `wgpu-native v29.0.1.1` in `/usr/local/{include,lib}` (already automated in `iso.yml`; unpacked locally at `~/.local/wgpu-native`).
- **ArchISO `mkarchiso`:** Keep `releng`'s `pacman.conf`. Every executable in `airootfs/` must be in `iso/profiledef.sh`'s `file_permissions=()` or `mkarchiso` strips `+x`.
- **Live ISO autologin:** Non-root user `hemos` (UID 1000, `/usr/bin/bash`, groups `wheel,video,audio,input,seat`, passwordless sudo) + `seatd` + `NetworkManager`.
- **Do not commit** `gui/wgpu-cc` or other stray build artifacts (already cleaned up in `1286580`).

## Exact Next Steps

1. **Download the `v0.7.0` artifact (ISO + headless GPU render previews) from run `52704755638`:**
   ```bash
   cd /home/jrh89/Projects/hemos
   gh run download 52704755638 -n hemos-live-iso-x86_64 -D /tmp/hemos-0.7.0
   ls -lh /tmp/hemos-0.7.0/
   mv /tmp/hemos-0.7.0/out/hemos-0.7.0-x86_64.iso /home/jrh89/Projects/hemos/out/
   ```
   Inspect `/tmp/hemos-0.7.0/tmp/verify-{launcher,bar,hub}.png` with `read_file` to confirm the updated UI renders cleanly.
2. **Dogfood the exact ISO in KVM before telling the user to test:**
   - Boot `out/hemos-0.7.0-x86_64.iso` with QEMU/KVM (`-device virtio-vga -display none -monitor stdio` or live SDL) and take screendumps (`screendump /tmp/x.ppm` → `ffmpeg` to PNG), inspecting each with `read_file`:
     1. **Boot shot:** clean desktop with visible aurora wallpaper + edge-to-edge full-width `hemos-bar` anchored at the bottom (NO auto-opened terminal covering the screen).
     2. **Launcher shot:** `Super+Space` opens `hemos-launcher` with clean dark 5-column grid and no broken/junk apps.
     3. **App launch shot:** terminal (`Super+Return`), `nano`, `btop`/`nvim` (via launcher `Terminal=true` wrapping), and `chromium` / `thunar` / `hemos-hub` open cleanly without overlapping the bar.
   - Watch for one subtle edge case in `gui/bar.blood`: `ui.Window.open_layer` passes initial `1920.0, 34.0` with `left: .Some(0), right: .Some(0)`; verify the bar stretches edge-to-edge cleanly at the VM's actual resolution (and updates its `Scene` width on resize/configure if the compositor assigns a width other than `1920`).
3. **Only after visual KVM verification passes**, tell the user to run `/home/jrh89/Projects/hemos/iso/run-vm.sh` (and note any residual caveats honestly).
