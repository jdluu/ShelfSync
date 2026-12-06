# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

One React interface ships in a Tauri shell on Windows and Linux desktops and on Android phones and
tablets, including e-ink Android devices. It is a web UI in a native wrapper, so it follows its own
design language rather than Material or Fluent.

## Users

People who run their own book server (Calibre-Web, Kavita, Komga, Grimmory, or any other OPDS
catalog) on a home machine, NAS, or VPS. They reach it over their LAN, a tailnet, or the internet.
They read on a phone, tablet, or e-ink device, usually in the evening, and want a few books at a
time on that device without fuss.

Their job: "Get the right file of the right book onto this device, intact, so I can read it
offline in my reading app."

## Product Purpose

ShelfSync connects to any OPDS catalog, lets the reader browse it, and downloads
publications into an offline library on the device. Every download is staged, checked against its
expected length and hash when the server provides them, and only then moved into place. The app
remembers the state of every copy it holds: complete, downloading, failed, unavailable, or
superseded.

Success means the reader opens the app, finds a book, and has a verified copy on the device in
seconds. Nothing they own is ever deleted without their explicit action.

ShelfSync is not a reader. Reading happens in a separate app (Leafline is the companion reader),
and the two share only the downloaded file.

## Positioning

A client for any OPDS server that treats the downloaded file as the product: verified, tracked
against later catalog changes, and never silently removed. Reading apps with built-in OPDS
browsing treat downloads as a side effect. ShelfSync owns the download-and-keep loop and nothing
else.

## Operating Context

- The reader configures a catalog once (URL plus optional username and password) and returns to
  it from a saved list.
- Public catalogs need no credentials. Private catalogs use HTTP Basic Auth scoped to the
  catalog's origin.
- Downloads land in the app's own storage. Choosing a different folder is not supported yet.
- A "refresh" walks the catalog again and reconciles the local library: new and changed
  publications are recorded, removed ones are marked unavailable, and files stay where they are.
- On Android the downloaded file is opened by a separate reading app.

## Capabilities and Constraints

- Works with any OPDS 1.x catalog. Server-specific behavior stays in the provider adapter, and
  domain models stay provider-neutral.
- Publications are identified by provider-scoped canonical ids, never by filename, path, title,
  or unscoped integer id.
- Credentials: on Android they are stored encrypted with a non-exportable Android Keystore key. On
  desktop they live in memory for the session only, and saved catalogs ask for the password again.
  (Decided 2026-12-04.)
- The Library tab shows what is on this device and its state, separate from browsing the remote
  catalog, and works without a connection. (Decided 2026-12-04.)
- Catalog search uses the server's OpenSearch description when the catalog advertises one.
- No accounts, no cloud service, no telemetry. The app talks only to the catalogs the reader adds
  (and to GitHub for update checks).
- No EPUB rendering or reading UI, ever.
- Terminology: **catalog** is the remote OPDS feed; **library** is what is on this device;
  **publication** is a book entry; **format** is one downloadable file type of a publication.

## Brand Commitments

- Name: ShelfSync. The wordmark and book titles are the only places a serif appears.
- Voice: plain, calm, specific. Say what happened and what to do next, with no exclamation
  marks, no jargon such as "OPDS feed entry" where "book" works, and no marketing language.
- Visual language is defined in DESIGN.md (paper, lamplight, and e-ink themes).

## Evidence on Hand

- Screenshots in `screenshots/` show the catalog with sample data, not real users.
- There are no testimonials, usage numbers, or press. Do not invent any.

## Product Principles

1. **The file is the product.** A download is done only when it is verified and in place.
2. **The reader owns their library.** Nothing local is deleted or overwritten without an explicit
   action, and the app never depends on a third-party service.
3. **Any OPDS server, no special cases in the UI.** Server quirks belong in the adapter.
4. **Seconds, not clicks.** Connect, find, download, done; repeat visits start where the reader
   left off.
5. **Calm under failure.** Errors say what happened and what to try, and never lose state.

## Accessibility & Inclusion

- WCAG 2.2 AA contrast in every theme, including the e-ink theme.
- Full keyboard operation on desktop and screen-reader labels on every control.
- E-ink mode guarantees zero motion and high contrast. `prefers-reduced-motion` is honored
  everywhere.
