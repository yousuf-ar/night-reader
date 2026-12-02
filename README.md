<div align="center">

# Night Reader

**A free, open-source, night-first e-book reader for Android. Built with React Native.**

Read in the dark. TXT · EPUB · HTML · FB2 · Markdown — with themes, TTS,
bookmarks, highlights, statistics and an OPDS net library.

`v0.1.0` · MIT licensed · no ads · no tracking · works offline

</div>

---

## Why Night Reader

Night Reader started as a clean-room reimplementation of the *feature set* of a
popular proprietary Android reader (see [docs/FEATURES.md](docs/FEATURES.md) for
the observation methodology and parity table). It is **not** a copy of that app:
every line of code, every theme and every icon here is original, released under
an open license, and the app carries none of the original publisher's assets or
branding.

## Features (v0.1)

- **Bookshelf** — grid/list views, sort by recency/title/author/progress,
  full-text search over titles & authors, collections, "continue reading" hero,
  generated covers (original artwork, deterministic per book).
- **Reader** — paged mode (slide/fade/instant) and scrolling mode, tap zones,
  character-density pagination toggle, adjustable font (size, family, line
  spacing, margins), 6 night-first themes, auto-bookmark on exit, mini progress
  line, page number footer, minutes-left estimate based on your reading speed.
- **Formats** — TXT (with chapter detection incl. CJK patterns), EPUB 2/3
  (nav + NCX tables of contents), HTML, FB2 and Markdown.
- **Study tools** — bookmarks with list & jump, paragraph highlights in 5
  colors with optional notes, copy paragraph, table of contents navigation,
  chapter jump.
- **Read aloud** — text-to-speech with rate/pitch settings, page auto-advance.
- **Statistics** — total time, day streak, 14-day bar chart, per-book progress
  and reading rate (chars/min).
- **Explore** — OPDS net library: Project Gutenberg, Feedbooks public domain,
  Standard Ebooks presets plus any custom OPDS/Atom URL (experimental).
- **Backup** — one-tap JSON export/restore of your whole library state.
- **Privacy** — no INTERNET permission usage beyond the optional Explore tab;
  everything is stored locally on the device.

## Roadmap

Short-term (0.2.x): precise text-selection highlights · volume-key page turn ·
keep-screen-on · custom font file import · auto-scroll · blue-light filter ·
per-book theme override.

Mid-term: PDF/DjVu/MOBI support · true page-curl animation · OPDS
authentication · WebDAV sync · fingerprint app lock · home-screen widget ·
hyphenation dictionaries · additional UI languages.

See [docs/FEATURES.md](docs/FEATURES.md) for the full comparison table.

## Getting started (users)

1. Download the latest `NightReader-x.y.z-release.apk` from
   [Releases](../../releases).
2. Android will ask to install from an unknown source — accept it. The APK is
   signed with the project's public CI keystore.
3. Import a book (folder/other-app → *Open with* → Night Reader, or the import
   button on the shelf) and enjoy.

## Building from source

Requirements: Node.js >= 18, JDK 17, Android SDK 34 (or run via the included
GitHub Actions workflow, which builds the APK for you).

```bash
npm install                 # install JS dependencies
npm run android             # run on a connected device/emulator
# release build:
cd android && ./gradlew assembleRelease
# -> android/app/build/outputs/apk/release/app-release.apk
```

## Contributing

PRs are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md). Good first
issues are tagged `good first issue` in the tracker.

## License

[MIT](LICENSE) — copyright (c) 2026 the Night Reader contributors.
Third-party notices: [NOTICE.md](NOTICE.md).
