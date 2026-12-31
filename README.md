# cher

cher opens in a local Library. Use the folder and document buttons beside the heading to create items in the current folder. Navigate with the folder tree, grid or breadcrumbs. **Recently modified** lists booklets across folders. The ellipsis on a card or list row opens Rename, Move and Delete. Drag a booklet or folder onto a folder card, a sidebar folder or a breadcrumb to move it. Drop on Library to return it to the root. On touch screens use Move from the ellipsis menu. External file import is not supported. Toggle the folder panel beside Library.

Open a booklet to study. New booklets start empty. Choose **Add your first question** to begin. The top-left arrow returns to the Library after pending saves finish. If a write fails, the editor stays open for recovery.

## Editor

The three sample questions cover recurrences, binary search and induction. Use **+** to add a question, write a Markdown prompt and choose Done. Use the pencil beside the page number to edit any prompt, then choose Done. Drag a question by its label or focus it and press Alt+Up or Alt+Down to reorder it. Hover or focus a row to reveal Delete. Use the panel button next to Questions to hide the list and the button on the left edge to reopen it. Answers open in Preview. Double-click the answer area or choose Edit to write Markdown, then choose Preview to render it. Answer previews preserve individual line breaks and extra blank lines, including space at the end. Questions follow standard Markdown spacing. Use `$n^2$` inline or put `$$` on lines above and below a display equation. Fonts and KaTeX ship locally. Raw HTML, remote images and link navigation are disabled.

Drag the divider above **Your working** to change how much of the question is visible. Scroll inside a shortened prompt to read the rest. Double-click the divider to collapse or expand, or focus it and use Up, Down, Home, End or Enter. The booklet remembers each question’s height. Both the editor and preview grow with the answer, so scroll the document to read long solutions.

Drag the right edge of the Questions sidebar to resize it. Double-click the handle to reset, or focus it and use Left, Right, Home, End or Enter. Width is stored locally on this device. Narrow screens use the drawer.

Under **Your working**, use the arrows to move between pages for the current question. The counter gives your position. Add page appends a blank page and opens it in Preview. Delete page asks for confirmation and keeps at least one page. Existing answers open as the first page. The source page number above the question stays unchanged.

## Run

Install Node.js 22.12+ with npm, current stable Rust through rustup (at least 1.89 for file locking), and the [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/) for your OS. macOS needs Xcode Command Line Tools. Windows needs Visual Studio C++ Build Tools, the MSVC Rust toolchain and WebView2. Linux needs the WebKitGTK 4.1 development packages and a working graphical session.

From the repository root run

```sh
npm ci
npm run tauri dev
```

For an offline desktop executable run `npm run tauri build -- --no-bundle` on the target OS. Find it under `src-tauri/target/release/`. This does not sign or package an installer.

For frontend development alone use `npm run dev`. The browser preview stores its own library in localStorage under `cher.library.v1`. On first use it copies the previous `cher.booklet.v1` data if present. It does not access desktop files. Browser storage is limited to the same browser and origin. Clearing site data removes it. Browser deletion is permanent. Use one editing tab at a time.

## How edits reach disk

1. Start with `src/main.tsx`. The editor updates a question in the whole booklet, so navigating away keeps pending edits. Preview uses react-markdown, remark-math and rehype-katex.
2. In `src/storage.ts`, the hook saves after 500 ms of inactivity, every five seconds during continuous edits, and when the tab is hidden. The header shows the last successful save in local time. Hover over it for the date. Older booklets gain a timestamp on their next save. The disk icon or Cmd/Ctrl+S saves immediately. Writes run one at a time. The window close handler waits for pending changes. Wait for **Saved** before quitting the process, rebuilding or reloading. Forced exits can lose pending edits.
3. `src/libraryStore.ts` calls the four commands in `src-tauri/src/lib.rs` on native platforms. The commands list the Library, change its contents, load a booklet and save it. Rust derives the app-local directory from the Tauri app handle. Only relative paths cross the UI boundary.
4. `src-tauri/src/library.rs` scans real folders and reads package titles directly from the documents. There is no database or separate index. A library-wide file lock serializes native operations. Rust validates path components, rejects symlinks along managed paths, and prevents entering a package as a folder. Keep the library app-managed and close cher before external changes.
5. `src-tauri/src/booklet.rs` validates schema version 1, stable IDs and revisions, syncs a temporary file beside the original, then atomically replaces `booklet.json`. A stale save fails. A damaged package appears as unreadable and is never automatically replaced.

## Native storage and backup

App-local data locations for an ordinary desktop installation are

- macOS — `~/Library/Application Support/com.tranhuythai.cher/`
- Windows — `%LOCALAPPDATA%\com.tranhuythai.cher\`
- Linux — `$XDG_DATA_HOME/com.tranhuythai.cher/` (normally under `~/.local/share`)

Example directory layout under that location

```text
Library/
  Y1S2/
    CS2040S/
      2d7ae832-84d5-4baf-93c3-82a00e476232.cher/
        booklet.json
        assets/
  .trash/
    <deletion-id>/<removed folder or package>
library.lock
booklet.json     (original single-booklet backup, if present)
```

First launch stages the Library and publishes it by renaming the staged directory. It copies a valid old document or initializes the sample if none exists. A malformed legacy file blocks migration until repaired. The original file remains untouched. An existing empty Library stays empty.

Each `.cher` directory is one portable booklet. Its generated directory name stays fixed through title changes. The title, document ID, schema version, revision, save time, question IDs, source pages, Markdown prompts, answers, extra working pages and divider heights are in plain UTF-8 JSON. The package ID in the directory name and the document ID in the JSON are independent. The empty `assets/` directory is reserved for future package-relative files. There is no PDF, handwriting or sync data today.

Close cher, then copy the entire `.cher` directory for a backup. To restore, copy it into a Library folder without overwriting another package and relaunch. Ensure the copy has a unique package name and title within its folder. Native deletion moves the item and all descendants into `Library/.trash/<deletion-id>/`. To recover it, move the item back while cher is closed. Trash is hidden, has no in-app restore UI and is not automatically purged.

On a save error copy unsaved work somewhere safe. Retry with Save after correcting the problem. For a revision conflict reopen the latest file and reapply your changes manually.

## Verify

```sh
npm run build
cargo test --manifest-path src-tauri/Cargo.toml
npx playwright install chromium
npm test
```

The build type-checks and bundles the UI. Rust tests cover first launch, JSON round trips, stale writes and malformed data. Playwright starts Vite and tests Chromium. Set CHROMIUM_PATH to use an installed Chromium executable.

### macOS smoke test

1. Install Xcode Command Line Tools with `xcode-select --install`, then install Node and Rust as above. Run `npm ci` and `npm run tauri dev` from the checkout.
2. Create a folder, a subfolder and a booklet. Add a question, math and two working pages. Immediately use the book icon to return. Reopen and check both answers.
3. Rename the booklet, move it to the parent folder and move a folder with contents. Quit fully with Cmd+Q after Saved and relaunch. Verify the new hierarchy, title and answers.
4. In Finder use Shift+Cmd+G to open the macOS data location above. Check the package contents. Delete a disposable test folder in cher, restart and verify that the item is absent from the Library and present in hidden trash. Cmd+Shift+. toggles hidden files in Finder.

### iPadOS considerations

Keep using Tauri's app-local path resolver inside the sandbox. Do not hardcode a desktop path or persist absolute container URLs. External Files access and document pickers would need separate platform integration. Test background suspension, saving, locking, touch navigation and rotation on signed hardware before release. This checkout has no generated iOS project.

## Scope

The question ID plus the prompt or answer role identifies a stable block. Source page is separate and nullable. Future ink should live separately with document anchors that account for reflow. Viewport pixels cannot reliably locate content after resizing. The responsive drawer and Tauri library entry point leave room for iPadOS. No iOS project, signing, Pencil input, PDF import, AI, tutor or sync is included. iPad testing requires macOS, Xcode, signing and device validation.
