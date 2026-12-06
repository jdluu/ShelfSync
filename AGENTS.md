# AGENTS.md

Runtime instructions for ShelfSync, a Tauri 2 (Rust + React/TS) client for **any OPDS catalog**
that downloads verified publications into an offline library. Not a reader.

The only markdown files in the repo are `README.md` (users), `AGENTS.md` (this file),
`PRODUCT.md` (product truth: users, purpose, principles), and `DESIGN.md` (visual system). Release
notes live on GitHub Releases, not in a changelog file.

## Commands

Non-login shells miss the toolchain: `export PATH="$HOME/.local/bin:$HOME/.local/share/pnpm/bin:$HOME/.cargo/bin:$PATH"`

| Purpose | Command |
|---|---|
| Install | `pnpm install --frozen-lockfile` |
| Desktop dev | `pnpm tauri dev` |
| Typecheck + bundle (CI) | `pnpm build` |
| Lint/format (CI) | `pnpm exec biome check .` |
| Frontend tests (CI) | `pnpm test:coverage` (`pnpm vitest run` without the coverage floor) |
| One spec | `pnpm vitest run src/__tests__/design/tokens.test.ts` |
| One test by name | `pnpm vitest run -t "tokens"` |
| Rust fmt (CI) | `cargo fmt --manifest-path src-tauri/Cargo.toml --check` |
| Rust clippy (CI) | `cargo clippy --manifest-path src-tauri/Cargo.toml --locked -- -D warnings` |
| Rust tests (CI) | `cargo llvm-cov --locked --manifest-path src-tauri/Cargo.toml --summary-only --fail-under-lines 87` (needs `cargo install cargo-llvm-cov`; plain `cargo test --locked` runs the same tests) |
| Rust one module | `cargo test --manifest-path src-tauri/Cargo.toml --lib credentials` |
| E2E (CI) | `pnpm test:e2e` (Playwright + Chromium against `e2e/app/fakeBackend.ts`; first run `pnpm exec playwright install chromium`) |
| Android dev | `pnpm android` (device or emulator) |
| Android APK / AAB | `pnpm build:android` / `pnpm build:android:aab` (need `ANDROID_NDK_HOME`) |
| Android release | `pnpm release:android vX.Y.Z` (on the tag; signs with `~/Keys/ShelfSync`, verifies, uploads) |

No `pnpm test` script exists. If `pnpm lint` prints "Linter process terminated abnormally", re-run
`node node_modules/@biomejs/biome/bin/biome check .`, because that OOM has faked a green exit
before. CI uses the latest stable Rust, so run `rustup update stable` before trusting a local
clippy pass.

### Build output on this machine

Rust build output does not land in `src-tauri/target/`. The global `~/.cargo/config.toml` sets
`build.target-dir` to a nested btrfs subvolume (`~/.buildcache/cargo-target`), because `/` is a
snapshotted btrfs subvolume: a snapshot taken while `target/` exists keeps every block referenced, so
`cargo clean` frees nothing. Do not set `CARGO_TARGET_DIR` back inside the repo, and expect
`src-tauri/target/` to be absent or empty.

## Boundaries

### Always do
- Land work as a `feat|fix|perf|refactor|test|chore|docs/...` branch -> PR -> CI green -> squash
  auto-merge -> branch deleted. `main` is protected by a ruleset (PR required, `frontend` and `rust`
  checks required); never push to it directly.
- Keep each PR to one concern and each commit atomic, with a conventional message.
- Add tests for new logic: `src/__tests__/` (mirroring `src/` paths) and a `#[cfg(test)]` mod
  beside Rust code. Tests assert observable behavior, not implementation details.
- Keep domain models provider-neutral; keep server-specific quirks in the provider adapter.
- Gate desktop-only code behind `#[cfg(desktop)]`. Android needs only `INTERNET` and
  `ACCESS_NETWORK_STATE`.
- Preserve redaction: `CatalogConfig` has a manual `Debug` printing `***`; `OpdsCredentials` keeps
  plain `Serialize` and must never reach a log sink.

### Ask first
- Any change to the Android signing key or the Tauri updater `pubkey`.
- Deleting user content, or dropping it from the local library.
- Storing desktop credentials anywhere but memory.

### Never do
- Render EPUBs or add reading UI. ShelfSync downloads and verifies; Leafline reads.
- Identify a publication by filename, local path, title, or unscoped integer id.
- Delete user content automatically; deletion is always explicit.
- Write credentials into source, fixtures, generated files, or committed env files.
- Depend on private or server-specific endpoints for the primary catalog flow; use standard OPDS.
- Commit keystores (`*.jks`, `*.keystore`, `*.p12`), private keys, `keystore.properties`,
  `keys/`, or `.env` files. Signing material belongs in `~/Keys/ShelfSync` only.
- Add markdown files beyond the four listed above.

Credentials live behind the `CredentialCipher` / `CredentialStore` traits in
`src-tauri/src/credentials/mod.rs`: `InMemorySessionStore` on desktop (never touches disk), AES/GCM
via Android Keystore JNI on Android (sealed base64 in `opds-credentials.json`, atomic write).
`CredentialStoreError::Corrupt` and `::Cipher` mean "prompt re-entry".

## App boundaries

Source of truth for the split with Leafline; the apps share only the downloaded file. Offline
states are `complete / downloading / failed / unavailable / superseded`; future progress sync is
KOReader-style records.

| Concern | Leafline | ShelfSync |
|---|---|---|
| Purpose | EPUB reading app | OPDS library client, no host role |
| Platform | Native Android (Kotlin, Compose) | Tauri desktop + Android shell |
| Rendering | Readium EPUB | none |
| Catalog | OPDS client only | browse, authenticated download, reconcile |
| Local data | Room: reading position, bookmarks, highlights | SQLite: publications, acquisitions, revisions, download jobs |

Leafline must never host a server, implement OPDS server logic, or duplicate ShelfSync's
download-job model beyond what reading needs.

## Project structure

```
src/                            React 19 + TS + Vite
  features/opds/                screens and containers
  services/, store/, types/     OPDS clients; Zustand stores; Zod schemas for every IPC payload
  utils/tauri.ts                safeInvoke / safeStoreLoad IPC wrappers
  design/tokens.ts              design tokens; DESIGN.md is the source of truth
  __tests__/                    Vitest specs mirroring src/ paths
src-tauri/src/
  commands/                     IPC handlers; commands/opds/ splits transport, catalog, download
  opds/                         parser, search, transport, http_client, acquisition, verify, downloader/, install/
  persist/, offline/            provider-scoped identity + job states; refresh reconciliation
  credentials/                  Cipher/Store traits; Android JNI impl
src-tauri/test/fixtures/opds/   XML fixtures
e2e/                            Playwright specs; e2e/app/ boots the real UI on a scripted IPC backend
scripts/release-android.sh      signs the APK with ~/Keys/ShelfSync, verifies the cert, uploads
screenshots/                    README images, referenced relatively from README.md
```

## Code style

Biome: 2-space indent, 100-column, double quotes, `recommended` rules. Match the surrounding file.
Frontend IPC goes through `safeInvoke`, never bare `invoke`; Rust errors are `thiserror` enums
(`anyhow` is not a dependency). Parse every IPC payload with its Zod schema from `src/types/`. See
`src/services/offlineLibrary.ts` and `src-tauri/src/opds/errors.rs`:

```ts
list: async (): Promise<OfflineLibrarySnapshot> => {
  const payload = await safeInvoke<unknown>("list_offline_library");
  return OfflineLibrarySnapshotSchema.parse(payload);
},
```
```rust
#[derive(Debug, thiserror::Error)]
pub enum AcquisitionError {
    #[error("Unsupported media type: {0}")]
    UnsupportedMediaType(String),
}
```

## Testing

Vitest + jsdom, specs in `src/__tests__/`. Mock the Tauri bridge, never the network; copy
`src/__tests__/features/opds/OpdsCatalogScreenContainer.test.tsx`:

```tsx
const tauriState = vi.hoisted(() => ({ enabled: false }));
vi.mock("@/utils/tauri", () => ({
  isTauri: () => tauriState.enabled,
  safeInvoke: vi.fn().mockResolvedValue([]), // never a bare vi.fn()
}));
```

A bare `vi.fn()` resolves `undefined`; a component awaiting it and reading `.length` throws *after*
the suite reports green, and vitest exits non-zero. Rust tests are hermetic: HTTP behavior is
tested against in-process `axum` servers, and `opds/live_grimmory_tests.rs` (misleadingly named)
parses a committed fixture.

End-to-end specs in `e2e/` run the real UI against `e2e/app/fakeBackend.ts`. A command the fake
does not answer fails the spec, so a new IPC command needs a case there too.

When a test fails, decide whether the logic or the test is wrong before changing either. A test
that only restates the implementation (class names, call counts with no observable effect) is
stale; rewrite it to assert what the user or caller sees.

## Git workflow

- Branch `type/short-topic` referencing an issue; conventional commits, no emojis or em dashes,
  `Closes #N` in the PR body. Never commit roadmap or planning docs.
- If `main` CI is red, fix CI on its own branch and merge it first, then rebase dependents
  (`git rebase main && git push --force-with-lease`).
- Track work as GitHub issues; there is no project board.

**Done when** every command marked `(CI)` above exits 0 locally and on the PR.

## Release and signing

Versioning follows [SemVer](https://semver.org/). While on `0.x`, a release with new user-facing
features bumps the minor version and a fixes-only release bumps the patch. Releases are
pre-releases until the updater works.

Signing material lives only on the maintainer's machine, in `~/Keys/ShelfSync/` (outside the
repo, so it survives deleting the checkout): `shelfsync-release.jks`, `keystore.properties`
(alias, passwords, keystore path relative to that folder), and the Tauri updater key. Gradle reads
it from there (`SHELFSYNC_KEYS_DIR` overrides). GitHub holds no signing material and no
signing-service credential; never add either. CI builds and publishes the desktop bundles only.

1. Bump the version in `package.json`, `src-tauri/Cargo.toml` (and `Cargo.lock`), and
   `src-tauri/tauri.conf.json` on a `chore/release-vX.Y.Z` branch and merge it through a PR. All
   three must match; `verify-version` reads only `tauri.conf.json`.
2. `git tag -a vX.Y.Z -m "ShelfSync vX.Y.Z" && git push origin vX.Y.Z`. The tag push runs
   `release.yml` as a `prerelease`.
3. Right away, create the release with curated notes:
   `gh release create vX.Y.Z --verify-tag --prerelease --title "ShelfSync vX.Y.Z" --notes-file notes.md`.
   The notes use Keep a Changelog sections (`Added`, `Changed`, `Fixed`, `Removed`, `Security`)
   written for users, followed by a `Commits` section listing
   `git log --oneline vPREV..vX.Y.Z`. The workflow's `publish` job finds the existing release
   and attaches assets with `--clobber`, keeping the notes.
4. Attach the Android APK from this machine: `git switch --detach vX.Y.Z && pnpm
   release:android vX.Y.Z`. It builds the APK, refuses to upload unless the signer is the release
   certificate (SHA-256 `9393…9c50`), and uploads with `--clobber`.
5. For stable: `gh workflow run release.yml --ref main -f tag=vX.Y.Z -f release_type=stable`.

Signing key policy: the Android release key must never rotate. Android refuses updates whose
signing certificate differs, so a new key forces every user to uninstall and lose local data. Bad
release recovery: re-tag cleanly (`gh release delete vX.Y.Z -y`, delete remote and local tag,
re-tag, push) or re-dispatch.

Known gap: in-app updates do not work. `bundle.createUpdaterArtifacts` is off (no `.sig`, desktop
bundles unsigned); the updater endpoint does not resolve while the newest release is a
pre-release; the updater key in `~/Keys/ShelfSync` is not a valid minisign key.
