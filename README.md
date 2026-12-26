<div align="center">

<img src="docs/images/banner.png" alt="PageShelf — A quiet home for your saved pages" width="100%">

**English** · [简体中文](README.zh-CN.md)

**A local library for web archives and Markdown notes.**<br>
Keep your files where they are. Search, read, and explore connected ideas in one calm workspace on your Mac.

[![Source version](https://img.shields.io/badge/source-0.2.2-1E40AF.svg)](package.json)
[![Platform](https://img.shields.io/badge/platform-macOS%20·%20Apple%20Silicon-lightgrey.svg)](#quickstart)
[![Formats](https://img.shields.io/badge/formats-HTML%20·%20MHTML%20·%20Markdown-1E40AF.svg)](#features)
[![Electron](https://img.shields.io/badge/built%20with-Electron%20%2B%20React-47848F.svg)](docs/DEVELOPMENT.md)

[Quickstart](#quickstart) · [Development guide](docs/DEVELOPMENT.md) · [简体中文使用指南](docs/guide.zh-CN.md)

<img src="docs/images/reader-light.png" alt="PageShelf: source folders, article list and focused reading view" width="100%">

</div>

## Contents

[Why](#why) · [Features](#features) · [How it works](#how-it-works) · [Quickstart](#quickstart) · [Search](#search) · [Screenshots](#screenshots) · [Keyboard shortcuts](#keyboard-shortcuts) · [FAQ](#faq) · [Development](#development) · [Contributing](#contributing)

## Why

Saved pages tend to disappear into folders. A useful article becomes a forgotten filename; a set of notes loses its reading order; finding one paragraph means opening file after file.

PageShelf gives those files a shared reading space. Add a folder, search across its contents, and switch between a clean reading view and the original page. Your HTML, MHTML and Markdown files stay in their original locations, ready for your usual editors and file tools.

## Features

| | Feature | Details |
| --- | --- | --- |
| 📁 | **Your folders, your files** | Add multiple local sources. Rename, reorder, pause, relocate or rescan them. Removing a source leaves its files in place. |
| 📄 | **Three familiar formats** | Read HTML, MHTML web archives and Markdown. Files with the same path and stem are grouped as one article with multiple formats. |
| 🔍 | **Full-text search** | Search titles, body text, series, tags and paths. Combine terms, match phrases, exclude words, and filter by source, format or article type. |
| 📖 | **A focused reader** | Extracted reading view, original webpage and Markdown when available. Navigate headings with a table of contents and jump between search matches. |
| 🧵 | **Series and connections** | Numbered files become ordered series with previous/next navigation. Follow Markdown wikilinks within the same source. |
| 🌗 | **A workspace that fits** | Light, dark and system themes; four reading sizes; adjustable columns; keyboard navigation and restored navigation state. |
| 🖥️ | **Local desktop app** | Reading and search run on your Mac. Archived-page scripts are disabled; external links ask before opening in your browser. |
| 🗑️ | **System Trash integration** | PageShelf checks the file list and versions again when you confirm. If only some files move, retry the remaining ones. |

## How it works

<img src="docs/images/workflow.svg" alt="Local folders are scanned and indexed for search and reading" width="100%">

PageShelf rebuilds its index at startup, caches extracted text locally and watches enabled folders for changes. Use the sidebar scan command if automatic updates are unavailable.

Search all folders by relevance to see up to three best matches when multiple folders match. The remaining results stay grouped by folder and series. Click a body match or press Enter in the search field to open the matching file and jump to the first passage.

## Quickstart

### Run from source

On an Apple Silicon Mac, install Node.js 24.15 or later in the 24.x line, or Node.js 26 or later. Open Terminal in the folder containing [package.json](package.json).

```sh
npm ci
npm run dev
```

Click **添加目录** (Add folder) and select a folder containing saved pages or notes. To try the articles shown in the screenshots, add [reading](examples/library/reading/), [design](examples/library/design/) and [projects](examples/library/projects/) as separate sources. The interface is in Simplified Chinese.

Development uses your normal library by default. To try the app with a separate test library, follow the [isolation instructions](docs/DEVELOPMENT.md#run-and-build).

### Build and open the Mac app

Quit the development app before packaging.

```sh
npm run package:mac
open release/PageShelf-darwin-arm64
```

Open **PageShelf.app** in the Finder window or drag it into **Applications** to install. If you already have the Apple Silicon ZIP, unzip it first. Check the version under **PageShelf → 关于 PageShelf**. Original-page progress sync between windows requires **0.2.2** or later.

The local build has no Developer ID signature or notarization. See [Verify a Mac build](docs/DEVELOPMENT.md#verify-a-mac-build) for the bundle and ZIP checks.

## Search

| Query | Finds |
| --- | --- |
| `本地 搜索` | Articles containing both terms |
| `"阅读视图"` | An exact phrase |
| `搜索 -临时` | Articles containing 搜索, excluding 临时 |

Use the source, format and type controls to narrow results. Matches are highlighted in the list and reader; `n` and `Shift+N` move between body matches.

## Screenshots

| Dark reading view | Full-text search |
| --- | --- |
| <img src="docs/images/reader-dark.png" alt="Dark reading view"> | <img src="docs/images/search.png" alt="Search results and highlighted body matches"> |

<details>
<summary><b>Source folder management</b></summary>

<img src="docs/images/sources.png" alt="Managing three sample source folders" width="100%">

</details>

All screenshots show the real desktop application using the included sample library. The current interface is in Simplified Chinese.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `⌘K` or `/` | Focus search |
| `j` / `k` / `Enter` | Next article / previous article / open |
| `[` / `]` | Previous / next article in a series |
| `v` | Switch reading view |
| `n` / `Shift+N` | Next / previous body match |
| `t` | Switch theme |
| `⌘\` | Toggle sidebar |
| `Shift+M` | Manage source folders |
| `⌘[` / `⌘]` | Back / forward |
| `?` | Open shortcut help |

## FAQ

<details><summary><b>Does it upload my files or require an account?</b></summary>

No. Reading, indexing and search happen locally. PageShelf does not require a cloud account or an AI API key.
</details>

<details><summary><b>Does it download webpages?</b></summary>

PageShelf reads files you have already saved. Save a webpage as HTML or MHTML using your browser, then add its folder as a source.
</details>

<details><summary><b>What happens when I remove a source?</b></summary>

Only its index is removed; the original files stay where they are. Moving an article to Trash is a separate action with a confirmation listing the associated files.
</details>

<details><summary><b>Will all archived pages look exactly like the live website?</b></summary>

PageShelf provides both an extracted reading view and an original-page view. Scripts are disabled, and remote images do not load automatically. Embedded MHTML images and supported local images can be displayed. Short HTML that cannot provide enough extracted text falls back to the original page.
</details>

<details><summary><b>Does it track read status, bookmarks or reading progress?</b></summary>

Use the clock button in the reader to reopen up to 12 recent articles. Reading positions for unchanged files persist across restarts on this Mac. When you scroll an HTML or MHTML file in the library or a separate preview window, all open original views of that file follow along. You can keep reading in the preview with the library closed. Other files and the extracted reading view keep their own positions. Read status and bookmarks are unavailable.
</details>

<details><summary><b>Where are settings stored?</b></summary>

Library configuration and content cache live in `~/.html-library/`. Interface preferences live in `~/Library/Application Support/PageShelf/`. Your source files stay in their original folders.
</details>

## Development

```sh
npm test
npm run check
```

See the [development guide](docs/DEVELOPMENT.md) for architecture, targeted tests, packaging and reproducible screenshots. A detailed [Chinese user guide](docs/guide.zh-CN.md) covers folder management, search, reading and recovery.

## Contributing

When reporting a bug, include your macOS version, the file format, steps to reproduce the problem and a small example you can share publicly. Use sample folders in screenshots and remove personal paths from logs. Run the relevant tests before submitting a change.

Third-party browser libraries and font notices are kept with their sources and included in the packaged app. See [VENDOR.md](src-ui/vendor/VENDOR.md) and the [development guide](docs/DEVELOPMENT.md#third-party-notices).
