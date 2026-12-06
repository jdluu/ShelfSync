#!/usr/bin/env bash
# Builds the signed Android APK for a release tag on this machine and attaches
# it to that tag's GitHub release.
#
#   pnpm release:android vX.Y.Z
#
# Signing material never leaves this machine: Gradle reads
# ~/Keys/ShelfSync/keystore.properties (or $SHELFSYNC_KEYS_DIR). The upload is
# refused unless the APK is signed with the published release certificate,
# because Android rejects updates signed with any other key.
set -euo pipefail

# SHA-256 of the ShelfSync release certificate. Never change this: a new key
# forces every user to uninstall and lose their local library.
readonly RELEASE_CERT_SHA256="93930359127505e9b6ce9f9452adde5d8ebca8be5ebff964c905e57192ae9c50"
readonly APK="src-tauri/gen/android/app/build/outputs/apk/universal/release/app-universal-release.apk"

die() {
  echo "release-android: $*" >&2
  exit 1
}

tag="${1:-}"
[[ "$tag" =~ ^v[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.]+)?$ ]] || die "usage: pnpm release:android vX.Y.Z"

keys_dir="${SHELFSYNC_KEYS_DIR:-$HOME/Keys/ShelfSync}"
[ -f "$keys_dir/keystore.properties" ] || die "missing $keys_dir/keystore.properties"

cd "$(git rev-parse --show-toplevel)"
git rev-parse -q --verify "refs/tags/$tag" >/dev/null || die "no local tag $tag (git fetch --tags)"
[ "$(git rev-parse HEAD)" = "$(git rev-parse "$tag^{commit}")" ] ||
  die "HEAD is not $tag; run: git switch --detach $tag"
[ -z "$(git status --porcelain --untracked-files=no)" ] || die "the working tree has uncommitted changes"
gh release view "$tag" >/dev/null 2>&1 || die "no GitHub release for $tag; create it first"

export ANDROID_HOME="${ANDROID_HOME:-$HOME/.local/android-sdk}"
if [ -z "${NDK_HOME:-}" ]; then
  NDK_HOME="${ANDROID_NDK_HOME:-$(find "$ANDROID_HOME/ndk" -mindepth 1 -maxdepth 1 -type d | sort -V | tail -1)}"
  export NDK_HOME
fi
[ -d "$NDK_HOME" ] || die "Android NDK not found; set NDK_HOME"

pnpm install --frozen-lockfile
rm -f "$APK"
pnpm tauri android build --apk

apksigner="$(find "$ANDROID_HOME/build-tools" -name apksigner -type f | sort -V | tail -1)"
[ -x "$apksigner" ] || die "apksigner not found under $ANDROID_HOME/build-tools"
digest="$("$apksigner" verify --print-certs "$APK" | sed -n 's/^Signer #1 certificate SHA-256 digest: //p')"
[ "$digest" = "$RELEASE_CERT_SHA256" ] ||
  die "APK is signed with ${digest:-no certificate}, not the release key; refusing to upload"

gh release upload "$tag" "$APK" --clobber
echo "release-android: attached $(basename "$APK") to $tag (certificate verified)"
