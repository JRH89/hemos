#!/usr/bin/env bash
# Publish exactly the desktop package produced by a completed ISO build.
set -euo pipefail
if [[ $# != 1 ]]; then
    printf 'Usage: %s ISO_OUTPUT_DIRECTORY\n' "$0" >&2
    exit 2
fi
output=$(realpath "$1")
read -r version < "$output/hemos-desktop-build-version"
[[ $version =~ ^[0-9]+([.][0-9]+)*-[1-9][0-9]*$ ]]
package="$output/hemos-desktop-$version-x86_64.pkg.tar.zst"
test -f "$package"
server=${HEMOS_RELEASE_SERVER:?Set HEMOS_RELEASE_SERVER to the SSH destination for signed releases}
remote_dir=".local/share/hemos-release/incoming"
ssh -o BatchMode=yes "$server" "mkdir -p '$remote_dir'"
scp -q "$package" "$server:$remote_dir/"
ssh -o BatchMode=yes "$server" bash -s -- "${package##*/}" <<'REMOTE'
set -euo pipefail
name=$1
[[ $name =~ ^hemos-desktop-[0-9.]+-[0-9]+-x86_64[.]pkg[.]tar[.]zst$ ]]
base="$HOME/.local/share/hemos-release"
package="$base/incoming/$name"
repo="$base/repo"
fingerprint=085DFE256418176EF313F2FB1472E88AC7D75424
export GNUPGHOME="$base/gnupg"
export DBUS_SESSION_BUS_ADDRESS="unix:path=/run/user/$(id -u)/bus"
exec 9>"$base/publish.lock"
flock -x 9
incoming=$(pacman -Qp -- "$package" | awk '{print $2}')
current=$(bsdtar -xOf "$repo/hemos.db.tar.gz" '*/desc' | awk '/^%VERSION%$/{getline;print;exit}') || current=
if [[ -n $current && $(vercmp "$incoming" "$current") -le 0 ]]; then
    printf 'Package %s is not newer than the published version %s.\n' "$incoming" "$current" >&2
    exit 1
fi
test ! -e "$repo/$name"
secret-tool lookup application hemos-release purpose signing-passphrase |
  gpg --batch --yes --pinentry-mode loopback --passphrase-fd 0 --local-user "$fingerprint" --detach-sign --output "$repo/$name.sig" "$package"
install -m644 "$package" "$repo/$name"
repo-add --sign --key "$fingerprint" --verify "$repo/hemos.db.tar.gz" "$repo/$name"
rm -f -- "$package"
printf 'Published %s\n' "$incoming"
REMOTE
