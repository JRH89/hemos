#!/usr/bin/env bash
# Prepare a signed pacman repository in a release staging directory.
set -euo pipefail

if [[ $# != 3 ]]; then
  printf 'Usage: %s REPOSITORY_DIR PACKAGE SIGNING_KEY_FINGERPRINT\n' "$0" >&2
  exit 2
fi
repository=$(realpath -m "$1")
package=$(realpath "$2")
fingerprint=$3
[[ $fingerprint =~ ^[[:xdigit:]]{40}$ ]]
[[ ${package##*/} =~ ^hemos-desktop-[0-9.]+-[0-9]+-x86_64[.]pkg[.]tar[.]zst$ ]]
[[ $(pacman -Qp -- "$package") == hemos-desktop\ * ]]

mkdir -p "$repository"
target="$repository/${package##*/}"
if [[ -e $target || -e $target.sig ]]; then
  printf 'This package version already exists in the repository. Use a higher release.\n' >&2
  exit 1
fi
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
if [[ -n ${HEMOS_SIGNING_PASSPHRASE_FD:-} ]]; then
  gpg --batch --pinentry-mode loopback --passphrase-fd "$HEMOS_SIGNING_PASSPHRASE_FD" --local-user "$fingerprint" --detach-sign --output "$scratch/package.sig" "$package"
else
  gpg --batch --local-user "$fingerprint" --detach-sign --output "$scratch/package.sig" "$package"
fi
install -m644 "$package" "$target"
install -m644 "$scratch/package.sig" "$target.sig"
repo-add --sign --key "$fingerprint" --verify "$repository/hemos.db.tar.gz" "$target"
