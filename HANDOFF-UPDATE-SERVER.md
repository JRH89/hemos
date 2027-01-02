# Handoff: publish hemOS 0.7.5 to the update server

Written 2027-01-02.

## Where things stand

- hemOS 0.7.5 is [released](https://github.com/JRH89/hemos/releases/tag/v0.7.5). New installs from its ISO have everything.
- The package has **not** been published to `https://hemos-packages.hookerhillstudios.com`. Until it is, **Update everything** in Setup can't bring existing installs to 0.7.5.
- The cloud session that made the release couldn't publish. It has no SSH sign-in for the server, and its network settings block the address. It also couldn't see which version the server has now.

## What to publish

Publish the package that is inside the released ISO. Don't rebuild it, because a new build gets a different version number.

| | |
|---|---|
| File | `hemos-desktop-0.7.5-20270102060533-x86_64.pkg.tar.zst` |
| SHA-256 | `98fa269197b059f3fa9e7ef252d9d28204be40049907267be03a1b2e42984ac5` |
| Version | `0.7.5-20270102060533` |

It was copied out of the ISO after the ISO's checksum passed. To get it again on Linux, with `libarchive` and `squashfs-tools` installed:

```bash
curl -LO https://github.com/JRH89/hemos/releases/download/v0.7.5/hemos-desktop-x86_64.iso
bsdtar -xf hemos-desktop-x86_64.iso hemos/x86_64/airootfs.sfs
unsquashfs -d root hemos/x86_64/airootfs.sfs 'usr/share/hemos/hemos-desktop-*'
mkdir -p hemos-update
cp root/usr/share/hemos/hemos-desktop-*.pkg.tar.zst hemos-update/
echo 0.7.5-20270102060533 > hemos-update/hemos-desktop-build-version
```

## How to publish

You need a computer that can sign in to the server over SSH with a key, without typing a password. Run this from a checkout of the repository. Replace `USER@SERVER` with the server's SSH address, and `hemos-update` with the path to the folder that holds the package.

```bash
HEMOS_RELEASE_SERVER=USER@SERVER bash iso/publish-desktop.sh hemos-update
```

The script uploads the package, then signs it and adds it to the update list on the server. It stops without publishing if the server already has this version or a newer one.

On the server, it needs:

- The existing update list in `~/.local/share/hemos-release/repo`.
- The signing key `085DFE256418176EF313F2FB1472E88AC7D75424` in `~/.local/share/hemos-release/gnupg`.
- The signing passphrase in the desktop keyring, **and the keyring unlocked**. Sign in to the server's desktop first if the script fails at signing.

## Check that it worked

On an installed hemOS computer:

```bash
sudo pacman -Syu
pacman -Q hemos-desktop
```

The second command should print `hemos-desktop 0.7.5-20270102060533`. Restart, then check that the desktop opens.

## Not tested

- **Updating an older install to 0.7.5.** Only fresh installs were tested. Try the update on one computer or virtual machine before you announce it.
- **The publish script against the real server.** It was only run with stand-ins for `ssh` and `scp`, which confirmed that it picks the right file.
- **Installs from older images.** The README says some have desktop files that pacman doesn't manage, and need migration before they can use this package.

After publishing, update the README line that says the server's "current package is built from the earlier USB preview".
