# Feature Observation Report — basis for Night Reader

> Clean-room note: this document records *observed behaviour* of a third-party
> Android e-book reader application ("the reference app") purely as a functional
> specification for an independent reimplementation. No source code, bytecode,
> artwork, fonts or string resources from the reference app were copied into
> Night Reader. All Night Reader code and assets are original works released
> under the MIT license. Night Reader is not affiliated with or endorsed by the
> reference app's publisher.

## Method

A single APK of the reference app (v10.8, package `com.flyersoft.moonreaderp`)
was inspected *statically* — package manifest, shipped asset file names, native
library names, version changelog shipped as an asset, and user-visible string
resources — in order to enumerate its feature surface. The app was not run in an
emulator, and no decompiled code was reused.

## Observed feature surface (one by one)

### Formats & rendering
1. Text formats: TXT, HTML/EPUB, FB2, MOBI/AZW3 (dedicated loader), Markdown
   (flexmark on classpath), comics (CBZ/CBR/AVIF images).
2. Fixed-layout formats: PDF (bundled native PDF engine `librdpdf`) and DjVu
   (`libmydjvu`), incl. PDF outlines, annotation list, locked-document notice.
3. CSS support for reflowable books (per-format styles, e.g. an FB2 stylesheet).
4. DRM: refuses DRM-locked books with an explanatory message.

### Reading experience
5. Page-turn modes: paged with realistic page-turn / curl animation, horizontal
   slide, vertical scroll, dual-page mode on tablets/foldables.
6. "Pagination based on character size" option (v10.7) — density-driven paging.
7. Tap zones, hardware-key page turn, tilt-to-turn, Bluetooth page turners,
   D-pad/remote control support (Chromebook / TV).
8. Auto-scroll (including "by pixel", tips screen included).
9. Day/night themes: 12 built-in themes (3 day, "true black" night set, pro set,
   nature), custom background images, per-book theme override, automatic
   day/night switching, blue-light filter, in-app brightness.
10. Typography: bundled fonts (Arial, Calluna, Times New Roman, Vollkorn),
    custom font loading, font size/line spacing/margins, alignment, hyphenation
    dictionaries for 22 languages, punctuation/line-break rules for CJK,
    vertical text, focused-reading modes (highlight first word of sentence /
    first char of word / initial part of word — v10.3).
11. Reader bar customization (buttons), mini status bar customization (v10.8),
    "double-tap to zoom" for PDF/DjVu/comics (v10.8).

### Study tools
12. Bookmarks: manual, quick corner bookmark toggle, bookmark tabs management,
    copy/export actions; auto bookmarks.
13. Highlights & annotations incl. PDF annotations (color-coded), notes,
    export; text replacement ("names replacement" with preview, v10.1).
14. Dictionary lookup: built-in + custom online dictionaries.
15. TTS: background text-to-speech service (foreground media playback
    permission), auto-pause instead of stop (v10.3), char filters, tips screen.
16. Copy/export chapter text from the chapter dialog (v10.6).

### Library management
17. Bookshelf with covers, list/grid, sorting, search, groups ("favorites"),
    tags, recent-books list, book information dialog, cover rating display
    (v10.8), shortcuts to launcher.
18. File import via system file browser (SAF), built-in file browser with
    ext-SDCard root grant, "clear reading records".
19. Reading progress: percent, "N hrs M mins left in book / mins left in
    chapter", resume reading, progress sync.

### Online & sync
20. OPDS/online catalogs: Project Gutenberg, Feedbooks, MobileRead,
    moonreader.com (preset catalog files shipped in assets), download
    service with cancel dialog, net book info page.
21. Cloud: Dropbox, Google Drive (Limited Access mode, v10.5), WebDAV, FTP;
    shelf/progress/annotation sync, Wi-Fi-only backup, backup/restore.
22. Share/submit: bug report, feedback.

### Platform & security
23. Fingerprint/password protection for launch.
24. Home-screen widget (widget service + widget options activity).
25. Localization in ~24 languages incl. Chinese variant conversion tables
    (Simplified/Traditional, pinyin).
26. Android adaptation: target SDK 36 (Android 15/16), 16 KB page sizes,
    Chromebook, foldables, flip phones, notifications permission, media
    playback foreground service.
27. Permissions requested: INTERNET, network state, external storage (incl.
    MANAGE_EXTERNAL_STORAGE), biometric/fingerprint, notifications, foreground
    service (media playback), install-shortcut.

## What Night Reader v0.1 implements (parity table)

| Area | Reference app | Night Reader v0.1 |
| --- | --- | --- |
| Formats | TXT/HTML/EPUB/FB2/MOBI/PDF/DjVu/comics | TXT, EPUB 2/3, HTML, FB2, Markdown (JS) |
| Page modes | real curl / slide / scroll / dual-page | paged (slide / fade / none) + scrolling |
| Density option | character-size pagination | character-density pagination toggle |
| Tap zones | configurable zones | left/center/right zones |
| Themes | 12 themes, background images, bluelight filter | 6 original themes (night-first) |
| Typography | bundled/custom fonts, hyphenation | system serif/mono/sans, size, spacing, margins |
| Bookmarks | manual + auto + tabs | manual + auto-bookmark, list, jump |
| Highlights | precise selection, notes, export | paragraph-level highlights (5 colors) + notes |
| TTS | background engine, auto-pause | page-level speak & auto-advance (on-device engine) |
| TOC | full TOC/PDF outlines | EPUB nav/NCX, TXT chapter detection, FB2 sections |
| Statistics | charts by year/month | totals, streak, 14-day bar chart, per-book |
| Shelf | groups/tags/rating/cover text | grid/list, sort, search, collections, continue-reading |
| Net library | OPDS + download manager | OPDS browse + download (3 presets + custom URL) |
| Cloud sync | Dropbox/Drive/WebDAV/FTP | — (roadmap) |
| Backup | full backup/restore, cloud | JSON export/import |
| Security | fingerprint/passcode | — (roadmap) |
| Widget | home-screen widget | — (roadmap) |
| Formats deferred | — | PDF/DjVu/MOBI/comics, true page curl, volume-key paging, custom font files, hyphenation dicts |

Deferred items are tracked in the README roadmap; v0.1 focuses on a polished,
reliable core reading experience.
