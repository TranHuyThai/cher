# cher

A local-first study booklet for desktop. The three sample questions cover recurrences, binary search and induction. Use **+** to add a question, write a Markdown prompt and choose Done. Use the pencil beside the page number to edit any prompt, then choose Done. Drag a question by its label or focus it and press Alt+Up or Alt+Down to reorder it. Hover or focus a row to reveal Delete. The sidebar button beside the book icon toggles the desktop list. Answers open in Preview. Double-click the answer area or choose Edit to write Markdown, then choose Preview to render it. Answer previews preserve individual line breaks and extra blank lines, including space at the end. Questions follow standard Markdown spacing. Use `$n^2$` inline or put `$$` on lines above and below a display equation. Fonts and KaTeX ship locally. Raw HTML, remote images and link navigation are disabled.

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

For frontend development alone use `npm run dev`. Browser mode uses localStorage at that origin under `cher.booklet.v1`. It has separate data and does not exercise Rust. Clearing browser data removes those answers.

## How edits reach disk

1. Start with `src/main.tsx`. The editor updates a question in the whole booklet, so navigating away keeps pending edits. Preview uses react-markdown, remark-math and rehype-katex.
2. In `src/storage.ts`, the hook saves after 500 ms of inactivity, every five seconds during continuous edits, and when the tab is hidden. The header shows the last successful save in local time. Hover over it for the date. Older booklets gain a timestamp on their next save. The disk icon or Cmd/Ctrl+S saves immediately. Writes run one at a time. The window close handler waits for pending changes. Wait for **Saved** before quitting the process, rebuilding or reloading. Forced exits can lose pending edits.
3. In `src-tauri/src/lib.rs`, Tauri deserializes the command payload into a Rust Booklet. Only Rust chooses the app-local data directory. The two commands return a booklet or a new revision on success and an error string on failure.
4. In `src-tauri/src/booklet.rs`, serde maps camelCase JSON to Rust fields. First launch creates schema version 1 from `src/sample.json` only if the file is absent. Saves validate IDs and version, lock a sibling file, compare the revision, sync a temporary file and atomically replace the JSON. Invalid files block loading. Stale saves fail instead of overwriting a newer revision.

The one desktop booklet is plain text. Back it up with the app closed.

- macOS — `~/Library/Application Support/com.tranhuythai.cher/booklet.json`
- Windows — `%LOCALAPPDATA%\com.tranhuythai.cher\booklet.json`
- Linux — `$XDG_DATA_HOME/com.tranhuythai.cher/booklet.json` (usually under `~/.local/share`)

On a save error copy unsaved work somewhere safe. Retry with Save after correcting the problem. For a revision conflict reopen the latest file and reapply your changes manually.

## Verify

```sh
npm run build
cargo test --manifest-path src-tauri/Cargo.toml
npx playwright install chromium
npm test
```

The build type-checks and bundles the UI. Rust tests cover first launch, JSON round trips, stale writes and malformed data. Playwright starts Vite and tests Chromium. Set CHROMIUM_PATH to use an installed Chromium executable.

On each desktop OS run the native app, enter **bold** Markdown and math in Q1, switch to Q2 and back, and check Preview. Add Q4 and an answer. Save with the shortcut, wait for Saved, quit completely and reopen. Verify both answers and the new prompt. Repeat with the disk icon and autosave. Try closing the window immediately after editing. At portrait widths use the menu to switch questions.

## Scope

The question ID plus the prompt or answer role identifies a stable block. Source page is separate and nullable. Future ink should live separately with document anchors that account for reflow. Viewport pixels cannot reliably locate content after resizing. The responsive drawer and Tauri library entry point leave room for iPadOS. No iOS project, signing, Pencil input, PDF import, AI, tutor or sync is included. iPad testing requires macOS, Xcode, signing and device validation.
