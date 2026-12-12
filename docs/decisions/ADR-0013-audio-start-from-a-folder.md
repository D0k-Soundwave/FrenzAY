# ADR-0013: How sound starts when the app is opened from a folder

**Status:** Accepted (D0k, 13 November 2026). Measured in Chrome, Brave and Firefox, and in the Safari engine (WebKit) on a Mac. Edge is accepted by D0k as the same engine as Chrome; it is measured the first time Edge is available. No Apple device is a test target (PLT-002). See "Not yet measured" and "More measurements".

**Requirements:** PLT-013, PLT-015, PLT-016, NFR-006, NFR-008. Roadmap M0.5.

## Context

The app must make sound when `index.html` is opened from a folder (`file://`) and when the same folder is on a web page, with no server. The sound engine belongs on the browser's audio thread (an AudioWorklet), which browsers normally load from a file by name. Reports said browsers refuse that for pages opened from a folder, and disagreed about what works instead. This record replaces the reports with measurements.

## What was measured

A proof page (`tests/folder-run/audio-proof.html`) tries each route in its own audio context, plays a 440 Hz tone through it and measures what arrives: the audio clock must be running, the level must be at least a fifth of the tone's level, and the pitch counted from zero crossings must be within 5 Hz of 440. "No error" is not accepted as proof of sound. The browser test `tests/e2e/audio-proof.spec.js` runs the page from a folder and from a web address and saves the measurements.

Measured on 13 November 2026 on the build PC (Windows 11), five full runs, all tagged **M**:

| Route | Chrome 157 (installed), from a folder | Chromium 158 (test build), from a folder | Firefox 159 (test build), from a folder | All three, from a web address |
|---|---|---|---|---|
| Audio thread from text, Blob address | **Refused** | **Refused** | Works | Works |
| Audio thread from text, data address | Works | Works | Works | Works |
| Audio thread from a separate file | **Refused** | **Refused** | Works | Works |
| Our own fallback: sound made in the page, queued in short buffers | Works | Works | Works | Works |
| Old built-in fallback (ScriptProcessorNode) | Unreliable | Unreliable | Works | Unreliable |
| Background worker from text, Blob address | Works | Works | Works | Works |
| Background worker from text, data address | Works | Works | Works | Works |

Details:

- Chrome's refusal is the same for both refused routes: `AbortError: Failed to load worklet module script ... (a dependency or cross-origin script failed to load)`. A page opened from a folder has no origin Chrome will trust, so it treats its own Blob addresses and its own files as foreign for audio-thread loading. A data address carries the code inside the address itself, so nothing is fetched and nothing is refused.
- The old ScriptProcessorNode gave the wrong pitch in 2 of the 10 Chrome and Chromium results that were inspected (461 Hz and 410 Hz against 440 Hz). It runs on the page's own thread and stumbles when the page is busy. It is also marked as deprecated by the browsers. It is not used.
- The queued-buffer fallback measured exactly 440.00 Hz with evenly spaced zero crossings across the joins between buffers in every run, so the joins are clean.
- Start time for the chosen method (below): 4 to 9 ms in Chrome and Chromium, about 60 ms in Firefox.
- The audio context ran at 96,000 samples a second on this PC. The engine must take the rate from the context and never assume 44,100 or 48,000.
- The proof page made no request outside its own folder or site.

## Decision

1. **Start method.** The audio-thread code is held as text in a script file. At the first user action that should make sound, the app creates the audio context and loads that text into it: first from a Blob address; if the browser refuses, from a data address. One attempt of each, in that order. Blob first because it is the ordinary route on a web page and leaves a readable address in error messages; the data address is what makes Chrome work from a folder. A refused Blob attempt costs a few milliseconds.
2. **Fallback.** If the browser refuses both, or has no audio thread at all, the same engine code runs in the page and its output is queued on the audio clock in short buffers, each starting exactly where the last ended. The queue is kept a short, fixed time ahead of the clock. The engine is written once and wrapped two ways, so what is heard is the same by either route.
3. **Never used:** loading audio-thread code from a file by name; ScriptProcessorNode.
4. **Background workers** (conversion, analysis, export builds) start from text the same way: Blob address first, data address second. Both worked everywhere measured.
5. **The proof stays in the test suite.** It runs in every browser project from a folder and from a web address, and a second test forces the refusal so the fallback path is exercised in every browser, not only in one that happens to refuse.

## Consequences

- No feature is lost when the app is opened from a folder, and no server is needed.
- The audio-thread code must be self-contained text: it cannot load other files. The engine file is therefore written so that the same source text runs on the audio thread and in the page.
- The fallback runs on the page's thread, so heavy work in the page could interrupt it. The amount queued ahead decides how much interruption it survives, at the cost of a matching delay before a change is heard. That figure is to be set by measurement when the engine exists (M1.4), not guessed here.
- If a browser later refuses data addresses for audio-thread code, the fallback already covers it and the test will show the change.

## Not yet measured

- **Microsoft Edge.** It is not installed on the build PC. Edge uses the same browser engine as Chrome, so the same result is expected, but that is an expectation (**A**), not a measurement. **Accepted on that basis by D0k on 13 November 2026**, on condition that it is measured the first time Edge is available: the browser test picks Edge up by itself wherever it is installed. The expectation is supported by Brave, a third browser on the same engine, which was then measured and behaved exactly as Chrome did (see "Added later the same day").
- **Safari.** It does not exist for Windows, and the WebKit test build for Windows is made without Web Audio, so it cannot stand in. A 2020 WebKit report (bug 219166, **P**, dated and possibly fixed since) said Safari refused a data address for audio-thread code. If that is still true and Safari also refuses the Blob address from a folder, the fallback is what will carry Safari; the fallback uses only buffer playback, which Safari has long supported, but this too is unmeasured (**A**).
- **Firefox as installed.** The Firefox measured is the test tool's build of Firefox 159, not a copy installed by a user.

To close these: open `tests/folder-run/audio-proof.html` in the browser in question, press the button, and read the first row of the table. On a Mac this can be done from a folder and from a web address; on an iPhone or iPad only from a web address, because as far as is known those devices do not open a folder of files in Safari (**A**, not checked).

## More measurements (13 November 2026)

- **Brave 157.0.8103.79 (installed), measured (M), three runs, from a folder and from a web address:** the same as Chrome in every row. From a folder the Blob address and the separate file are refused with the same message, the data address works, the fallback works at 440.00 Hz, workers start. The chosen start method used the data address from a folder and the Blob address from a web address.
- **Chrome 157 (installed), run by hand by D0k from the folder (M):** the proof page reported the chosen start method working through the data address at 440 Hz, the Blob address and separate file refused, the fallback working. This matches the automatic measurement.
- **WebKit 27.2 on a Mac (macOS 26.7.2), measured (M)** by a hand-started workflow on a hosted Mac. WebKit is the browser engine Safari uses; the Safari installed on that Mac was also version 27.2. From a folder: the Blob address is **refused** (`AbortError: Cross-origin script load denied by Cross-Origin Resource Sharing policy`), the data address **works**, a separate file works, the fallback works at 440 Hz, workers start. The chosen start method used the data address and started in 20 ms. From a web address every route works and the chosen method used the Blob address (22 ms). So the engine behaves like Chrome for the two routes the app uses, and the 2020 report that it refused the data address no longer holds for this version.
- **What that does and does not show.** It is the test tool's build of the WebKit engine on macOS, not the Safari app itself, and it is one run. It does not cover Safari on an iPhone or iPad, which stays unmeasured (**A**): there the app is used from a web address, where every route worked in this engine, and the fallback covers a refusal.

## Test targets (D0k, 14 November 2026)

No Apple device (Mac, iPhone, iPad) is a test target (PLT-002). In the "Not yet measured" list above, the Safari and iPhone and iPad entries are therefore **not test targets**, not open items; no fault that appears only on an Apple device will be chased unless a user reports it. Edge is the one browser still to be measured. The browsers this decision is proven in are Chrome, Edge (when available) and Firefox on Windows.

## Built and measured in M1.4 (13 November 2026)

The decision is now built as `src/engine/player.js` and tested in the browsers by `tests/e2e/engine-proof.spec.js`.

- **Routes used (M):** from a folder, Chrome 157, Chromium 158 and Brave 157 used the data address and Firefox 159 the Blob address; from a web address all four used the Blob address. Start took 64 to 80 ms.
- **Same samples by every route (M):** the audio thread's output, run in an offline audio context, equals offline rendering exactly: 0 of 88,163 samples different, in Chrome, Chromium and Firefox both ways and in Brave from a folder. The fallback route equals offline rendering exactly in the unit tests.
- **The figure left open above is now set.** "The amount queued ahead ... is to be set by measurement when the engine exists". It was 0.25 s in the proof page (an assumption). It is now 0.13 s while the page is in view and 2.13 s while it is hidden, each worked out from a stated reason (see `docs/02-architecture.md`, "player.js"). Measured: the fallback survived a 60 ms hold-up with no gap in all four browsers, and reported a gap after a 600 ms hold-up.
- **Speed (M):** the engine makes sound 17 to 27 times faster than real time at 96,000 samples a second on the build PC (Firefox slowest), so the fallback route has ample time.
- **Found: Brave alters sound that a page reads back.** From a web address Brave changed every sample of the read-back comparison by up to 0.1%, as a privacy measure. It does not change what is heard or what the app exports, because exports are plain arithmetic and never read sound back through the browser. Rule added to the architecture document: never make an export by reading sound back.
- **Still unmeasured for the built player:** Edge. (The Safari engine was not measured for the built player and, after the scope change above, will not be.)

## Sources

- Measurements: `tests/e2e/audio-proof.spec.js`, saved per browser under `test-results/audio-proof/` on each run.
- WebKit bug 219166, "Unable to fetch an audio worklet module using a data URL" (2020).
- Mozilla bug 1871765 (open), on `file:` and `data:` origins for worklets.
