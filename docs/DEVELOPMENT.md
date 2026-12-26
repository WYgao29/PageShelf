# Development

PageShelf is a macOS Electron app. The packaged UI loads from `pageshelf://app/` and calls the library process through a typed command bridge. The packaged app starts no web server. Vite serves the development UI at `127.0.0.1:5173`.

## Requirements

- macOS on Apple Silicon for the supported app package.
- Node.js 24.15+ within the 24.x line, or Node.js 26+.
- npm, with dependencies installed from [the lockfile](../package-lock.json) using `npm ci`.

## Run and build

```sh
npm ci
npm run dev
```

By default, development uses the normal library at `~/.html-library/`. Set `HTML_LIBRARY_DATA_DIR` to change the configuration and cache directory. To isolate Electron preferences and reading history as well, start a session with a fresh directory and add a copy of the [sample files](../examples/library/).

```sh
data_dir=$(mktemp -d) && HTML_LIBRARY_DATA_DIR="$data_dir" PAGESHELF_TEST=1 npm run dev
```

This stores Electron data in `$data_dir/user-data/`. The test flag alone leaves the system Trash active. Use the automated suite for file removal tests.

After quitting the development app, run `npm run build` to compile the UI and Electron code. To build and package in one step, run `npm run package:mac`.

The macOS packager uses `sips`, `iconutil` and `ditto`. It writes `release/PageShelf-darwin-arm64/PageShelf.app`, a versioned ZIP and a sibling `.manifest.json` containing the ZIP's SHA-256. It skips Developer ID signing and notarization. Set `PAGESHELF_RELEASE_DIR` for both packaging and smoke tests to keep an earlier build intact. For offline packaging, point `ELECTRON_ZIP_DIR` at the directory containing `electron-v<version>-darwin-arm64.zip`.

The About dialog shows the version, the first 12 characters of the Git commit and a marker for pending changes to [build inputs](../scripts/build-info.ts). Source exports without Git metadata show a local-build label. The bundled `Contents/Resources/PageShelf-build.json` records the full commit, Electron version, SHA-256 values of regular files and symlink targets. The manifest excludes itself.

## Library and file operations

[The source registry](../src/roots.js) assigns a file to the deepest available source folder. An incremental scan updates affected folders when files change. Check both parent and child counts when testing source changes. The [migration fixture](../test/helpers/fixture.js) generates 48 synthetic articles, including seven series and standalone items. [The ownership test](../test/library.test.js) checks that the parent keeps 40 items when the child takes eight, then returns to 48 when the child source is removed.

Removing a source leaves its files in place. Moving an article to Trash requires a separate confirmation. [The library](../src/library.js) checks the set of files and their versions again before moving them. If only some files move, retry the remaining files. Use temporary sources and the [desktop command tests](../test/server.test.js) to exercise these cases.

## Original-page reading progress

The library and HTML/MHTML preview windows run their isolated preload in subframes through Electron's `nodeIntegrationInSubFrames` option. Keep `sandbox` and `contextIsolation` enabled and `nodeIntegration` disabled. Only the main frame of the library window installs the desktop API or may invoke desktop commands. The embedded original keeps an empty iframe sandbox and the existing source policy that blocks scripts. Each preview loads a local `preview.html` shell with the item, file and revision in its URL fragment. It has no desktop bridge. Its iframe can navigate only to the selected original. Plain text previews load directly without a preload.

On load, the reader transfers a fresh message port to the specific frame. The source preload checks the parent, origin, message type and document URL. It reports scroll distances, plus numeric child indices for the last scrolling panel if needed. Replacing the frame closes the old port.

The library and preview shells share `ui.readingProgress.v1` in local storage. [The tracker](../src-ui/src/progress.ts) uses original-page progress even when text extraction falls back to the original. Extracted text keeps separate progress. Storage events forward newer matching scroll positions through the port. The tracker remembers the actual offset after restoration to avoid echoing a position limited by the other window's height. Compare scroll timestamps before flushing a pending write. Missing records and changed revisions invalidate the previous session.

Use `closePreview` in [the Electron tests](../scripts/electron-e2e.mjs) to verify the last scroll survives a normal window close and restart. It calls `BrowserWindow.close()`. Playwright's `page.close()` can skip the `pagehide` event that saves pending progress.

## Project structure

| Directory | Purpose |
| --- | --- |
| `src/` | Library indexing, metadata, search, file formats and cache |
| `shared/` | Command contracts, routes and shared parsing rules |
| `electron/` | Application windows, sandbox policy and library process |
| `src-ui/` | React UI, reading pipeline, themes, fonts and vendored libraries |
| `test/` | Library and desktop contract tests |
| `scripts/` | Builds, tests, packaging and documentation screenshots |
| `examples/library/` | Original sample articles for trying the application |
| `build/brand/` | PageShelf logos and app icons |

## Validation

```sh
npm test                    # Node tests, UI tests, production build and Electron E2E
npm test -- --unit          # Library and desktop contract tests
npm test -- --ui            # React and reader tests
npm test -- --electron      # Production build and real Electron E2E
npm run check              # Verify vendored library checksums
npm run benchmark:search   # In-memory search benchmark
npm run benchmark:library  # Six sources, 300 series and 3,000 Markdown files
```

Tests use temporary sample files and isolated configurations. Electron tests use an in-memory clipboard and a restricted trash substitute.

The library benchmark reports median service times after one warm-up and five measured runs. Pass a local source directory to `npm run benchmark:library -- /path/to/other/revision` to interleave calls and compare responses. Use revisions with the same sorting rules. The measurements cover library calls and exclude UI rendering and communication between processes.

## Verify a Mac build

Choose the package you want to verify. The [smoke test](../scripts/package-smoke.mjs) compares the bundled icon with `build/icon.icns`. Packaging generates this file. Run `npm run icons` if it is missing on a fresh checkout.

```sh
npm run smoke:mac                      # Test the package in the release directory
npm run smoke:mac -- --launch-services  # Launch that package through macOS
PAGESHELF_APP_PATH=/Applications/PageShelf.app npm run smoke:mac -- --launch-services
```

All three commands use a temporary library. The last one targets the copy in Applications. Check the executable, version and commit in `RUNNING_BUILD_OK` against the intended build. The test checks the bundle manifest, running UI, six layouts, listening ports and process exit. Verify the ZIP separately with `shasum -a 256` against `zip.sha256` in its sibling manifest.

## README screenshots

```sh
npm run build
node scripts/capture-readme.mjs
```

The capture script launches the real production app with a temporary library copied from `examples/library/`, then writes two banners and four screenshots into `docs/images/`. It never reads the normal library configuration. The screenshots show the current Chinese-language UI.

## Third-party notices

Font licenses are in `src-ui/assets/fonts/`. Browser-library provenance, versions, checksums and licenses are listed in [VENDOR.md](../src-ui/vendor/VENDOR.md). `scripts/build-notices.mjs` copies those notices and the bundled React, React DOM and Scheduler licenses into `dist/licenses/` for packaging. Electron's own notices remain in the app bundle.
