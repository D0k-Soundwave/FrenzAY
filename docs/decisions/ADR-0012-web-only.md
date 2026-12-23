# ADR-0012: Web only, no desktop wrapper

**Status:** Accepted (D0k, 12 November 2026)

**The rule (D0k, 13 November 2026, absolute):** plain JavaScript, HTML and CSS, no UI framework. HTML, JS and CSS only; runs from a folder or a web page with no server; every feature works from a folder; where nothing exists to make that possible, we build it. No server, build step, wrapper or other language is ever the answer. Only D0k can agree an exception (PLT-016, PLT-019). Where the notes below say a folder-only limit is accepted ("best effort", "does not exist from disk"), read them with this rule: no part of it is exempt. There is no build that combines modules: the source files are the shipped files. "Zero dependencies" means nothing to install or fetch; copied-in third-party files follow PLT-019. Release 1 targets the 128K and Pentagon; the Next is v2.

**Context:** The brief is an app that runs entirely in HTML, JS and CSS, as light and responsive as possible. A desktop wrapper adds a second build, an installer, an updater, a Rust toolchain and platform testing, for an app that already runs from its index page in any browser.

**Decision:** FrenzAY is a static website and nothing else: `index.html` plus JS, CSS and assets, with no server code. It is never installed: it runs from one downloaded folder, and the same files run as a web page (D0k, 22 December 2026: "the entire point of this tool is that it doesnt install"; "it must entirely run from a single folder, so the user can just download the folder and run from there"). The web address keeps no offline copy (D0k, 23 December 2026). There is no Tauri shell, no Windows installer, no macOS or Linux build and no store app.

**Consequences:**
- One build, one test target, no Rust. Updates reach everyone through the web.
- Saving and opening use the browser: full file access on Chrome and Edge, a file picker and downloads on Firefox and Safari.
- Songs autosave in browser storage, which the browser or the user can clear, so the app reminds people to save a file copy.
- **It must run from a folder as well as from a web page** (D0k, 12 November 2026): double-click `index.html` and it works, with no server of any kind. Browsers block several things for pages opened from disk, so the shipped files avoid them (checked 12 November 2026):
  - JS modules (`type="module"`, `import`) are refused from disk in Chrome and Firefox. The shipped app therefore uses ordinary scripts.
  - Loading local files with `fetch`, workers by file name and audio-thread code by file name are refused. Everything is built into the JS files; workers and the audio thread are started from built-in code.
  - Starting the audio thread from a page opened from disk is unreliable across browsers, especially Chrome. This is the main technical risk: it is proven by a test first, with a fallback sound path (PLT-015).
  - **Model to follow: PixULA** (D0k's own app, GPL-3.0-or-later). It already runs from a folder and from a web page with zero dependencies and no build step: `index.html` loads about 160 ordinary script files in order, each attaching to `window`; files open through a file picker and save through Chrome's save dialog with a download fallback; storage is IndexedDB with a localStorage fallback; tests run in plain Node. FrenzAY uses the same structure and reuses those parts (PLT-014, PLT-017). PixULA has no sound, so the audio thread remains the one thing still to prove (PLT-015).
- There is no service worker and no manifest, on disk or at a web address: the downloaded folder is the offline copy.
  - Browser storage from disk differs by browser and may be refused, so autosave is best effort and saving a file is the real save (PLT-016).
- Songs are opened inside the app (PLT-005); opening by double-click needs an installed app and is withdrawn (PLT-006).
- `src/platform/` shrinks to a thin browser file-access layer.
