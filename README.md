# ShelfSync

![Platforms](https://img.shields.io/badge/Platforms-Windows%20%7C%20Linux%20%7C%20Android-success?style=for-the-badge)
![Tauri](https://img.shields.io/badge/Tauri-021021?style=for-the-badge&logo=tauri&logoColor=24C8DB)
![Rust](https://img.shields.io/badge/Rust-000000?style=for-the-badge&logo=rust&logoColor=white)
![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
[![License](https://img.shields.io/badge/License-MIT-blue?style=for-the-badge)](https://github.com/jdluu/ShelfSync/blob/main/LICENSE)

**ShelfSync** gets books from your own OPDS server onto your device, intact. Connect to any
OPDS catalog, such as [Calibre-Web](https://github.com/janeczku/calibre-web),
[Kavita](https://github.com/Kareadita/Kavita), or [Komga](https://github.com/gotson/komga).
Browse it and download books into an offline library on your desktop or Android
device.

ShelfSync is not an e-reader. Open the downloaded files in your reading app; the companion
reader is [Leafline](https://github.com/jdluu/Leafline).

> [!NOTE]
> ShelfSync is an early pre-release under active development. Behavior may change between
> releases. See [Releases](https://github.com/jdluu/ShelfSync/releases) for what changed in each
> one.

## Screenshots

**Connect your catalog**: point ShelfSync at any OPDS URL.

![Connect screen in the paper theme](screenshots/connect-paper.png)

**Browse and download**: catalog sections, search, and the state of every local copy.

| Paper (light) | Lamplight (dark) |
|---|---|
| ![Catalog in paper theme](screenshots/catalog-paper.png) | ![Catalog in lamplight theme](screenshots/catalog-lamplight.png) |

**Your library**: every book on this device, searchable and usable offline.

![Library in the lamplight theme](screenshots/library-lamplight.png)

## What it does

- **Works with any OPDS catalog.** Browse public catalogs or sign in with HTTP Basic Auth.
  Follow the catalog's sections and page links, and search it when the server supports OPDS
  search. Credentials are only ever sent to the catalog's own server.
- **Verified downloads.** Each file downloads to a temporary `.part` file. It is checked against
  the server's SHA-256 hash when the catalog provides one, and EPUBs are checked for a valid
  archive structure. Only then is it moved into place, so a failed or partial download never
  looks like a finished one.
- **An offline library you control.** The Library tab lists every book on this device, with
  search, without a catalog connection. On desktop, Open hands a book to your default reader.
  ShelfSync tracks every local copy as complete, downloading, failed, unavailable (removed from
  the server), or superseded (a newer file exists). Refreshing the catalog updates those states
  but never deletes your files; only you can.
- **Private by design.** No account, no cloud service, no telemetry. On Android, saved passwords
  are encrypted with a key held in the Android Keystore. On desktop, passwords stay in memory for
  the session only.
- **Comfortable to use.** Paper and lamplight themes, an e-ink mode with no animation, keyboard
  navigation, and screen-reader labels throughout.

## Installation

### Android (Obtainium)

[![Add to Obtainium](https://raw.githubusercontent.com/ImranR98/Obtainium/main/assets/graphics/badge_obtainium.png)](https://apps.obtainium.imranr.dev/redirect?r=obtainium%3A%2F%2Fadd%2Fhttps%3A%2F%2Fgithub.com%2Fjdluu%2FShelfSync)

Tap the badge on an Android device with [Obtainium](https://obtainium.imranr.dev/) installed, or
add `https://github.com/jdluu/ShelfSync` as a source manually. Obtainium tracks pre-releases if
you enable "Include prereleases" for the app.

You can also sideload `app-universal-release.apk` from the
[latest release](https://github.com/jdluu/ShelfSync/releases). ShelfSync needs only network
access. Downloads live in the app's private storage unless you choose a folder in the app.

### Desktop

Download the installer for your platform from the
[latest release](https://github.com/jdluu/ShelfSync/releases):

- **Windows:** the `x64-setup.exe` installer or the `.msi`
- **Linux:** the `.AppImage` (portable) or the `.deb`

## Building from source

Prerequisites: Rust (stable), Node.js LTS with pnpm, and the
[Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your platform. Android builds
also need the Android NDK and, for signed releases, the
[Infisical CLI](https://infisical.com/docs/cli/overview).

```bash
git clone https://github.com/jdluu/ShelfSync.git
cd ShelfSync
pnpm install
pnpm tauri dev      # run the desktop app in development mode
pnpm tauri build    # production build for your OS
pnpm build:android  # signed Android APK (fetches signing secrets from Infisical)
```

Contributor and agent instructions live in [AGENTS.md](AGENTS.md). Product scope is in
[PRODUCT.md](PRODUCT.md) and the visual system in [DESIGN.md](DESIGN.md).

## License

[MIT](LICENSE)
