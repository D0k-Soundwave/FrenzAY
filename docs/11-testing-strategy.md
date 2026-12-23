# 11 Testing strategy

> **Superseded in part (17 December 2026):** two guards are added by the foundation rework: every test song and starter frame for frame and every export byte for byte, and a page check that fails the build when any page in a Chromium-based browser shows a console error, warning or DevTools issue (QAL-001; foundation.md 4 and 5). Each engine feature and chip variation is proved by a test that plays it (foundation.md 3).

Tests are the executable specification. Most fail until the matching roadmap task is done.

## Layers

| Layer | Tool | Location | What |
|---|---|---|---|
| Unit | Plain Node runner (`tests/run-all.js`, as in PixULA) | `tests/unit/` | Pure modules: tuning, volume, formats, allocator, analysis, optimisation |
| Licence | Plain Node runner | `tests/licence/` | SPDX headers, 0BSD-only players, notices register, product name only in the identity file and the files it lists (NFR-009) |
| Architecture | Plain Node runner | `tests/architecture/` | The folder rules: classic scripts only, no `fetch` or network calls, third-party files only in `vendor` and never loaded at start-up, `index.html` loads only relative deferred scripts |
| Golden | Plain Node runner + fixtures | `tests/golden/` | Register-stream comparisons (engine, sequencer, players) |
| Player | Plain Node runner + Z80 emulator (test-only tool, never shipped) | `tests/players/` | Our Z80 players produce the same register frames as the sequencer |
| E2E | Playwright (dev only) | `tests/e2e/` | App loads, edits, plays, exports in Chrome, Edge and Firefox on Windows (PLT-002), **both from a folder (`file://`) and from a web address**. Apple devices (Mac, iPhone, iPad) are not test targets and are not tested: there is no WebKit test project (removed on 15 November 2026; it had been kept until then because it cost nothing) |
| Hardware | Manual checklist | `docs/checklists/hardware.md` | Real 128K, Pentagon (Next in v2) |

## Running and writing tests
- `npm test` (or `node tests/run-all.js`) runs every `*.test.js` under `tests/` except the browser tests, each as its own Node process, and prints the totals. It needs nothing installed. `node tests/run-all.js formats` runs only the files whose path contains "formats".
- Run plainly, a test of a part that is not built yet counts as a failure, because the work is not finished. `node tests/run-all.js --allow-not-built` succeeds when the only failures are "not built yet" and fails for any real fault; the automatic check on every push uses it, so a failed push check always means something is really wrong. The browser day set also runs on GitHub on every push (Firefox with a stand-in sound system); the release check runs locally.
- A test file is a plain Node script. It takes `describe`, `it`, `expect` and `load` from `tests/helpers/harness.js`. `load('src/core/tuning.js')` runs that app file as the browser would (a classic script) and returns the shared `App` object. A test file whose app file does not exist yet fails with one line: "not built yet".
- The harness has its own test (`tests/unit/tools/harness.test.js`): every matcher must pass when it should and fail when it should.
- `npm run test:e2e` runs the browser tests with Playwright (the only installed test tool). Each project runs from a folder and from a web address; the web address is served by `tests/helpers/static-server.js`, a test tool that is not part of the app. The server's port is worked out from the repository folder (`tests/helpers/test-port.js`; `TEST_PORT` in the environment overrides it); a server already running on the port is used only if it answers for the same folder.

## The foundation guard (ENG-016, step 0)

Every shipped song (24 [M, 12 December 2026]: the demo, 13 examples, 10 starter tunes) must export to the same bytes and play the same frames on both machines, the 128K and the Pentagon, before and after every change made for the foundation. What a change may not move: the engine's register frames (every chip, the loop frame, the outro); the length and hash of 18 PC and Spectrum files per song and machine (the project file, .psg, .ym, .vgm, .musicxml, .xay, and the .tap, .tzx, .asm and bare binary in the smallest, compact and stream forms); the six game builds' size figures and slowest frame in T-states; the WAV; the Z80 runs of the compact and stream game builds (slowest and typical frame, and a hash of the frames written); and saved project files loading to the same frames. Totals [M]: 864 files, 288 builds, 48 WAVs, 96 Z80 runs.

- **Where.** `tests/golden/foundation-guard.test.js` (quick part), `tests/golden/foundation-guard-full.test.js` (full part), the recorded baseline `tests/golden/foundation/baseline.json`, and the recorder `tests/helpers/foundation-guard.js`.
- **Quick and full.** The quick part checks the frames, the project files and the PC files for all 24 songs, and every Spectrum export for 3 of them: 10.2 s [M, 12 December 2026, this PC]. The full part checks the Spectrum exports of the other 21 and the WAV and Z80 runs for all 24: 87.0 s [M, same date and method]. Both run inside `npm test`.
- **Re-recording.** `node tests/helpers/foundation-guard.js record` rewrites the baseline (89.7 s [M]); it is never run by the test runner. A baseline is re-recorded only for a change that is meant to alter a song's output, with the reason given in the commit; a change that is not meant to must leave the guard passing. A new shipped song is recorded when it is added.
- **The rule it protects.** A 128K or Pentagon song never grows or slows because of the foundation (ENG-016, EXP-008). The same idea holds for each later machine format: its own songs are recorded the same way when the machine is addressed.

## Browser test sets
Three sets of browser projects (`tests/helpers/e2e-sets.js`; `playwright.config.js` reads `E2E_SET`):

- **Day-to-day set** (`npm run test:e2e:day`): for jobs. Folder Chromium, folder Firefox, web Chromium, and the three tablet and phone projects from the folder, all held sideways (tablet 1024 x 768 and 1180 x 820; phone 844 x 390). The tablet and phone projects run only the responsive spec files, as in the whole matrix. Passing extra arguments after `--` (a spec file, `--reporter=dot`) works; workers default to 4. Size: 3,363 tests on 3 December 2026 with the six projects, before the three upright ones were removed on 7 December 2026 [M: `playwright test --list` with the set named]; the figure is to be measured again.
- **Release set** (`npm run test:e2e:release`, `E2E_SET=release`): the release check (below; release checklist 3.4). Folder Chrome and folder Firefox run every test; folder laptop and the three folder tablet and phone projects run the responsive spec files; web Chrome and web Firefox run only the tests tagged `@platform`; web tablet (1024 x 768) and web phone (844 x 390), both sideways, run the `@platform` tests of their responsive files and of `web-app.spec.js` (no manifest, no service worker, the four tab icons) and `platform-proof.spec.js`. Folder Edge joins with the smoke test and the two page-check files (`clean-console-responsive.spec.js`, `clean-console-wide-responsive.spec.js`; QAL-001) where Edge is installed, and the installed Chrome and Edge also run the page crawl at 1280 x 800 and 1920 x 1080 (`PAGE_CHECK` in `tests/helpers/e2e-sets.js`). Chromium and Brave are left out (the same engine as Chrome). Size: 4,335 tests on 5 December 2026 [M: `playwright test --list` with the set named; Edge not installed]. A test tagged `@platform` (`PLATFORM` in `tests/helpers/e2e-sets.js`) tests what differs between a folder and a web address: anything that opens or saves a file, reads or writes storage (settings, autosave, recovery, the first-start answer), that nothing installs or registers a service worker, and the identity and About links. A new test of any of these carries the tag; when unsure, tag it.
- **Whole matrix** (`npm run test:e2e`): every project, folder and web, including the laptop size, the installed Chrome, Edge and Brave, and the web copies of the tablet and phone sizes: 9,738 tests on 3 December 2026 [M: `playwright test --list`]. Optional; it never blocks a release. It runs as two passes (`npm run test:e2e:matrix`, `tests/helpers/run-e2e-matrix.js`): every test not tagged `@paced`, then the `@paced` tests with one worker. The parallel pass has 4 workers unless asked; at most 4 workers while D0k is at the PC; 8 only when the job prompt says he is away (D0k, 7 December 2026), never more. A test tagged `@paced` (`PACED` in `tests/helpers/e2e-sets.js`) measures time on the machine: a click answered during an import, the mixer's drawing count, a beat heard on its frame, a highlight that goes out after a while. Its limits are the same in both passes; the serial pass is where they are judged, since the load of several browsers at once is not the condition they measure. Both passes reach 0 failures for a run to pass. A test that fails only under 8 workers is a timing fault: fix it at its cause or tag it `@paced`, never raise a limit. `--set=NAME` runs the two passes on a named set (the release set does).

**The release check** (D0k, 5 December 2026):

1. One run of the release set: `npm run test:e2e:release -- --workers=4 --reporter=line > e2e.txt 2>&1` (at most 4 workers while D0k is at the PC, 8 only when the job prompt says he is away; the paced pass always has one). The parallel pass then runs in two parts: the folder projects with the workers asked, then the web projects with at most 6 (measured: eight Firefox browsers at once from a web address made real but slow work outlast its waits in three runs in a row). Every failure is fixed at its cause (never weakened, skipped or retried); then that spec file runs with `--repeat-each=3` in every release project it belongs to, and the check carries on from where it was, with no restart.
2. Then the watch list and every `@paced` test three times: `npm run test:e2e:watch -- --workers=4` (`tests/helpers/e2e-watch.js`). The watch list holds the tests fixed before for a timing fault; a test whose timing fault is fixed joins it.
3. Last, one full run of the release set on the final commit: 0 failures in both passes. That run is the release proof; its totals per project are reported. Or (D0k, 7 December 2026) a run whose only failures outside the upright projects each pass 3 of 3 alone and are listed in the report; main may then be pushed.

**The window-size check** (`tests/e2e/window-size-check.spec.js`, docs/design/layout.md section 8): every main screen and the Settings window at the 14 window sizes of layout.md 8.1 (`tests/helpers/window-sizes.js`), measured by `tests/helpers/bar-measure.js` and `tests/helpers/screen-check.js`. The sizes are set by the test itself, so one project runs it: folder Chrome in the release set runs all 14; folder Chromium in the day-to-day set runs a cut of four, one of each kind (1280 x 720, 1920 x 1080 at 150%, the 844 x 390 phone and the 1024 x 768 tablet); `SIZE_CHECK=all` runs all 14 there. Its lines `SIZE-CHECK` are the measured table.

A job runs the spec files it touched plus the smoke test in the day-to-day set and says which it ran. An unknown set name is an error, never the whole matrix.

**One browser run at a time.** The repository is one folder and one job runs at a time. Before any browser run, a job checks that no other Playwright run is alive in the folder (a process whose command line holds `playwright` and the folder) and stops it, or waits, if one is: a stopped job's run can keep going after the job has ended, and two runs share the test server, the `test-results` folder and the review pictures.

**Review pictures.** Browser tests that take review pictures write them to `capture-out/review/design/` (git-ignored) through `tests/helpers/review-dir.js`, so a test run never rewrites the committed pictures in `docs/design/review/`. A job asked for the committed pictures runs those tests with the setting `REVIEW_PICTURES=docs` and commits what changed. `node scripts/make-review-shots.js` writes to `docs/design/review/` as before.

The browser tests play at a quarter of their volume out of the speakers (about -12 dB): `tests/helpers/quiet-speakers.js`, loaded by `playwright.config.js`, runs a script in every page that puts a gain of 0.25 just before the destination of each live audio context. It is test set-up only: the app, the exports, offline renders and every level a test reads before the destination are unchanged. Every browser takes this route (Chromium has no switch for its sound output; a page gain is the one thing a test can read back); `tests/e2e/quiet-speakers.spec.js` proves a known tone reads the same in the page and a quarter at the speakers.

## The page check (QAL-001)

Every browser spec takes its `test` and `expect` from `tests/helpers/clean-page.js`, never from the browser test tool (an architecture test fails a spec that does). While a test runs, the shared watcher listens on every page the test opens and fails the test at its end, with the kind and the step named, on any console error or warning, uncaught page error, failed request, HTTP response of 400 or above and, in Chromium-based browsers, every entry the DevTools Issues panel would list. A request the browser aborts while the test itself navigates (`goto`, `reload`) is not a fault; any other abort of an app file is.

- **The allow-list** (`tests/helpers/clean-page-allowed.js`) holds only messages the browser itself makes and the app cannot change: browser, pattern and reason on each line. A unit test fails an entry with no reason or one that matches the address of an app file.
- **A test that provokes a message** (a damaged file's warning, a refused import) names it on itself, with `test.use({ expect: [...] })` or `expectMessage(...)` in the test; it fails if the message does not appear.
- **The widened crawl** (`clean-console-responsive.spec.js` and the wide crawl beside it) opens every screen, every shipped song and starter, every lesson step, the guide and Help pages, the phone Menu pages, a share-link page and a dropped file, waiting for the app's loader to be idle before leaving each screen. The wide crawl runs in the release set and in folder Chromium of the day set.
- **The watcher proves itself** (`clean-page-self.spec.js`): a planted `console.warn`, an uncaught error, a missing file, a failed request, a field without an id or name and a non-navigation abort each fail with kind and step named, on a test-only page, never the app. Playwright's own Chromium build does not raise the form-field issue; the installed Chrome does, so that one entry is proved there, and the page's own form rules (id or name on every field, unique ids, labels tied) cover every browser.

## Folder rule (PLT-016)
Every browser test runs twice: from a folder (`file://`) and from a web address. A feature that passes only from a web address is a failed test, not a known limit. Tests also check that the app makes no network request after loading (NFR-006), including from copied-in third-party files (PLT-019).

## Test archives (LHA)
- `tests/fixtures/lha/` holds eight small LHA archives of our own data (CC0). They are compressed by the app's own packer; `tests/helpers/lha-pack.js` adds the header forms the app does not write (levels 1 and 2, a stored folder name). Because the packer and the reader share an author, agreement between them proves little; each archive is therefore also unpacked by an independent program (7-Zip), and the tests compare the two results wherever 7-Zip is installed. Where it is not, those tests are skipped and the rest still run.

## Golden tests
- A golden test whose expected data has not been recorded yet reports "not recorded yet" and is counted with "not built yet": it cannot run, which is unfinished work, not a fault in the app.
- `node scripts/make-capture-files.js` writes what a capture session needs into `capture-out/` (not kept in the repository): each fixture song exported to PT3, what the app plays for each as a PSG file, the same for the six real PT3 songs, and a list of how many frames to record for each. `node scripts/make-review-shots.js` takes pictures of the built screens at the boards' sizes into `docs/design/review/`, for comparing with the approved boards. `node scripts/make-listening-set.js` writes the six real songs there as sound, each with its loop played once more, to play beside the same song in another player. `node scripts/compare-psg.js ours.psg reference.psg` compares two register streams and says where they first differ; it compares the low 6 bits of the mixer register unless told otherwise, and can skip frames at the start of the reference.
- `tests/golden/fixtures/` holds small test songs (our own or permissively licensed) and expected register streams (`.psg`).
- Expected streams are produced once by a reference player in an emulator (recorded, not copied code) and reviewed by ear.
- A test fails if any register differs in any frame (envelope R13 writes compared as "written/not written").

## Player tests (the key end-to-end guarantee)
1. Export a song as .tap (and .nex in v2).
2. Load it into the Z80 emulator (Node), run init, call play N times (or run interrupts).
3. Capture writes to AY ports.
4. Compare with `renderRegisterFrames(song)`: they must match frame for frame. This proves "what you hear is what exports" and "load-and-play".

The game exports (.asm and binary, `docs/design/game-export.md` section 7):
- `tests/players/game-build.test.js`: the game build of each player, placed at three addresses, equals a fresh sjasmplus assembly there and plays every test song as the app on both machines; Play keeps the alternate registers, IX, IY and the interrupt setting, never writes port `#7FFD`, and stays within the stack stated; the finished flag.
- `tests/players/game-export.test.js`: the exported `.bin` itself, made for three addresses, smallest and quickest player, every frame equal to the app.
- `tests/players/game-asm.test.js`: the `.asm` is plain assembler (decimal numbers, prefixed labels, no ORG, macros or local labels) with only the allowed header lines; every test song's `.asm`, assembled by sjasmplus 1.24.0 and by pasmo 0.5.3 (a second common assembler, build tool only, in `tools/pasmo/`), equals the `.bin` byte for byte.
- `tests/players/game-time.test.js`: no measured frame of any test song is slower than the time model the export states (the app has no Z80 core, so the slowest frame is worked out from the app's own twin of the player); prints every song's slowest frame.
- `tests/unit/ui/export-game.test.js` and `tests/e2e/export.spec.js`: the details row, the address checks that hold the export back, and the ready check's lines.

## Audio tests
- Offline render of a fixed register stream must equal a stored hash (deterministic engine).
- Live worklet output vs offline render: correlation > 0.999 over 2 s (Playwright, Chromium).

## Property tests
- Allocator invariants (docs/07) checked on 500 random seeded inputs.
- Format round trips: write -> read -> equal for random register streams.

## Performance
- Engine renders 9 channels at 44.1 kHz faster than 10x real time in Node.
- Player CPU: count T-states per play call in the emulator; game-safe 128K player within budget (NFR-005).

## Responsive and touch
- Unit: `tests/unit/ui/layout.test.js` pins the breakpoints and panel modes.
- E2E: `tests/e2e/responsive.spec.js` runs in desktop (1440×900, 1366×768), tablet and phone Playwright projects (Android Chrome, held sideways, at the reference sizes). It checks: no sideways scroll, no clipped text, 44 px targets on touch, menus/drawers inside the viewport, phone stage rail and note pad, audio unlock after a tap, Simple/Pro switch, command search, history.
- Phone and tablet tests run as Android Chrome at the reference sizes, held sideways only (UIX-021, D0k, 6 December 2026): phone 844 x 390, tablet 1024 x 768 and 1180 x 820. The six upright projects (tablet 768 x 1024 and 820 x 1180, phone 390 x 844, each from a folder and from a web address) were removed on 7 December 2026 with the upright layouts; what an upright screen shows is the turn screen, proved by `turn-screen-responsive.spec.js`, which turns the window at each project's own size. Apple devices are not test targets (PLT-002, D0k, 14 November 2026). The browser test projects are Chromium, Firefox, the laptop size, and the installed Chrome, Brave and Edge where present, plus the three phone and tablet projects; each runs from a folder and from a web address. No test is skipped because of a browser engine; the only skips are tests written for another layout or for touch.

## CI
GitHub Actions: lint (ESLint + SPDX), unit, licence, golden, player, e2e (the browser day set on every push, Firefox with a stand-in sound system; the release check runs locally), start-up size and time printed on every run with a warning above the guideline (NFR-002, NFR-008; the size never fails the run). Tagged releases publish the app folder as a zip; nothing is compiled.

## Manual checklists
`docs/checklists/hardware.md` and `docs/checklists/release.md` (to be written in M7).
