#!/usr/bin/env bash
# Package the installed desktop from the same files used to build the live medium.
set -euo pipefail

if [[ $# != 4 ]]; then
  printf 'Usage: %s STAGED_ROOT OUTPUT_DIR VERSION RELEASE\n' "$0" >&2
  exit 2
fi
stage=$(realpath "$1")
output=$(realpath -m "$2")
version=$3
release=$4
[[ $version =~ ^[0-9]+([.][0-9]+)*$ && $release =~ ^[1-9][0-9]*$ ]]
package="hemos-desktop-$version-$release-x86_64.pkg.tar.zst"
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
root="$scratch/root"

for component in hemos hemos-ui hemos-compositor hemos-session; do
  test -x "$stage/usr/local/bin/$component"
done
test -s "$stage/usr/local/lib/libwgpu_native.so"

cd "$stage"
shopt -s failglob
files=(
  usr/local/bin/hemos usr/local/bin/hemos-*
  usr/local/lib/libwgpu_native.so etc/ld.so.conf.d/hemos.conf
  etc/systemd/user/hemos-ssh-agent.service
  etc/fonts/conf.d/50-hemos.conf usr/share/fonts/hemos/*
  usr/share/hemos/wallpaper.png usr/share/hemos/wallpapers/* usr/share/hemos/starter/*
  usr/share/wayland-sessions/hemos.desktop
  usr/share/applications/hemos-*.desktop
  usr/share/hemos/icons/*.png
  usr/share/icons/hicolor/128x128/apps/hemos-*.png
)
mkdir -p "$root" "$output"
for file in "${files[@]}"; do
  [[ $file != usr/local/bin/hemos-install ]] || continue
  install -D -m "$(stat -c %a "$file")" "$file" "$root/$file"
done
size=$(du -sb "$root" | cut -f1)
cat > "$root/.PKGINFO" <<META
pkgname = hemos-desktop
pkgbase = hemos-desktop
pkgver = $version-$release
pkgdesc = hemOS desktop, compositor, applications and assets
url = https://github.com/JRH89/hemos
builddate = $(date +%s)
packager = hemOS
size = $size
arch = x86_64
license = MIT
META
# Include runtime dependencies so updates also bring in newly required tools.
while IFS= read -r dependency; do
  printf 'depend = %s\n' "$dependency"
done < <(sed -E '/^[[:space:]]*(#|$)/d' "$stage/usr/share/hemos/install-packages") >> "$root/.PKGINFO"

temporary=$(mktemp "$output/.hemos-desktop.XXXXXXXX")
trap 'rm -rf -- "$scratch"; rm -f -- "$temporary"' EXIT
bsdtar --zstd --uid 0 --gid 0 --uname root --gname root -cf "$temporary" -C "$root" .PKGINFO etc usr
chmod 644 "$temporary"
mv -f -- "$temporary" "$output/$package"
printf '%s\n' "$package"
