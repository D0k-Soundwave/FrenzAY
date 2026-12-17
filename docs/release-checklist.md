# Release checklist

The steps of a release as they stand (roadmap M7.4, 30 November 2026), in order. Each step names the command or check that proves it. The release is started only on D0k's word "release v1" (the go-ahead); a job then runs sections 4 and 5 with `gh` as his signed-in account. The go-ahead and the hardware checks (3.7) are the only steps marked **D0k only**.

Nothing here is built or compiled: the app is the folder of files in the repository (ADR-0012). A step that fails stops the release until it is fixed and the earlier steps are run again.

## 1. The version

| Step | Command or check | Proof |
|---|---|---|
| 1.1 The version number | v1 is `1.0.0`, tagged `v1.0.0` (the initial version is v1; the Next is v2) | major.minor.patch |
| 1.2 Stamp it | `node scripts/set-version.js 1.0.0` | It rewrites the identity file (`src/identity.js`, the one place the version is set; the app reads it as `App.version`) and the copies in `package.json` and `package-lock.json`, and prints the three files |
| 1.3 Every place agrees | `node tests/run-all.js version` | 0 failed. `tests/unit/tools/version.test.js` checks the identity file, both package files and the service worker |

A new version also renames the offline copy kept at a web address (the service worker's cache is named for `App.version`), so users of the installed web app are offered the update.

## 2. Notices and wording

| Step | Command or check | Proof |
|---|---|---|
| 2.1 `THIRD_PARTY_NOTICES.md` is complete | Read its first table: every component the app ships has a row with status "In use"; planned components are marked "Planned" | `tests/licence/notices.test.js` and `tests/licence/notices-data.test.js` pass |
| 2.2 The About screen's notices are current | `node scripts/make-notices-data.js`, then `node tests/run-all.js notices` | No change to `src/ui/notices-data.js` after the script (`git status` clean); 0 failed. The test also fails if a file in `vendor/` belongs to no row, or a row's files or licence text are missing |
| 2.3 The help text is current | `node scripts/make-help-data.js`, then `node tests/run-all.js help-data` | No change to `src/ui/help/`; 0 failed |
| 2.4 The source code's address | `sourceAddress` in `src/identity.js` | The address of the public repository, opened in a browser, shows this release's source |
| 2.5 The repository is public | The public repository made in section 5 | GPL obligation (`docs/09-licensing.md`, Mechanics 6): public source, tagged releases, the source link in About |

## 3. Tests and checks

| Step | Command or check | Proof |
|---|---|---|
| 3.1 Unit, licence and architecture tests | `npm test` | The summary line says 0 failed |
| 3.2 Lint and SPDX headers | `npm run lint` | No errors |
| 3.3 The name is only where it may be | Part of `npm test` (`tests/licence/name-allowed.test.js`) | 0 failed |
| 3.4 Browser tests, the release check | The release set, as `docs/11-testing-strategy.md` "The release check" says: (1) `npm run test:e2e:release -- --workers=4 --reporter=line > e2e.txt 2>&1` (at most 4 workers while D0k is at the PC; 8 only when the job prompt says he is away; the @paced pass has one), every failure fixed at its cause and its spec file run with `--repeat-each=3` in each release project, then carry on; (2) `npm run test:e2e:watch -- --workers=4`, the watch list and every @paced test three times; (3) one full release-set run on the final commit. Read the failed count in the file (never only its last lines). The 22-project matrix (`npm run test:e2e:matrix`) is optional and never blocks a release | Step 3's run: 0 failed in both passes, its totals per project reported. A test of a screen that is not built yet fails by design; each such failure is named in the release notes or the screen is built first |
| 3.5 Folder run | Open `index.html` by double-clicking it in a copy of the folder, in Chrome, Edge and Firefox on Windows | The app starts, the demo song plays, a song saves and opens again |
| 3.6 Every file states its licence (REUSE) | Run the "Licence check (REUSE)" workflow by hand on GitHub (`.github/workflows/licence-check.yml`, started from the Actions page) | The run passes (it passed on 3 December 2026 [M, REUSE tool 3.3 run locally: 1,283 of 1,283 files with licence and copyright]). The records are in `REUSE.toml`, the texts in `LICENSES/`, and `tests/licence/reuse.test.js` fails in `npm test` when a committed file is covered by neither a header nor a record |
| 3.7 Hardware checks | Roadmap M7.3: the exports loaded and played on the MiSTer and the ZX Spectrum Next in their 128K and Pentagon modes, and in Spectaculator. **D0k only** | Each check ticked in M7.3 |

## 4. The commit and CI

| Step | Command or check | Proof |
|---|---|---|
| 4.1 The version commit | `git commit` of the files stamped in 1.2 (and 2.2, 2.3 if they changed) | Author and committer `D0k`, with the GitHub noreply address of his account |
| 4.2 The outgoing scan | On D0k's machine only: the local scan of outgoing commits that the pre-push check runs, started by hand first with the range `origin/main..main`, and its RESULT line read | `RESULT clean`: every commit's author and committer is D0k, and no message, path or added line names an AI tool or its maker, or carries a co-author line |
| 4.3 Push | `git push origin main` | The push is accepted (the pre-push check runs the same scan again) |
| 4.4 CI passes | Read the "CI" workflow result on GitHub for that commit, then `gh run list --branch main --limit 1` | Every job green: the four test parts and lint |

## 5. The v1 switch: tag, new public repository, release

Started only on D0k's word "release v1", by a job using `gh` as his signed-in account. Steps run in this order; a failed step stops the switch.

| Step | Command or check | Proof |
|---|---|---|
| 5.1 The go-ahead. **D0k only** | D0k says "release v1" after 3.7 | The job starts |
| 5.2 The release tree is clean | List every song-type file (`.pt3 .stc .sqt .stp .mod .mid .ym .psg .vgm .ay` and the rest) and every file under `src/formats/` and `src/players/`, with its origin | Only our own code and songs: no third-party song, no ported code. Review screenshots (`docs/design/review/`), board sources and generators are left out |
| 5.3 The tag | `git tag -a v1.0.0 -m "v1.0.0"` on the commit CI passed, then `git push origin v1.0.0` | `git describe --tags` on that commit gives `v1.0.0`. Tagged releases are a GPL obligation |
| 5.4 Pages off | Turn off GitHub Pages on `D0k-Soundwave/FrenzAY` | `gh api repos/D0k-Soundwave/FrenzAY/pages` answers 404 |
| 5.5 The old repository is renamed and made private | Rename it `FrenzAY-Alpha`, then set it private | `gh repo view D0k-Soundwave/FrenzAY-Alpha` shows private. Reusing the name `FrenzAY` ends GitHub's redirects to the renamed repository, which is intended |
| 5.6 The new public repository | Create `D0k-Soundwave/FrenzAY` as a public repository | It is public and empty |
| 5.7 One fresh history | Push the release tree of 5.2 as one commit, with every correction in; author and committer D0k with the GitHub noreply address; the tag `v1.0.0` on it | `git log` shows one commit by D0k with the noreply address; the outgoing scan of 4.2 reads `RESULT clean` |
| 5.8 Pages on | Turn on GitHub Pages on the new repository | The web address `d0k-soundwave.github.io/FrenzAY` is the same address as before and opens the app (it offers to install and, after one visit, starts with the network off) |
| 5.9 The run is green | Read the "CI" workflow run on the new repository to the end (`gh run list`, `gh run view`) | Every job green; fix at the cause until it is |
| 5.10 The release notes | What is new, what is known not to work yet (from 3.4), the supported browsers (Chrome, Edge and Firefox on Windows; Android Chrome for phone and tablet) | The notes name no author but D0k, and no AI tool, its maker or a co-author line. Searched with the same words the commit checks use before publishing |
| 5.11 The release | `npm run build:portable` writes the zip to `release/` (named from the identity file and version, the same bytes every time; `tests/unit/tools/build-portable.test.js`), then `gh release create v1.0.0 --notes-file notes.md release/<name>.zip`. The zip holds `index.html`, `sw.js`, `src/`, `vendor/`, `shells/web/`, `LICENSE.md`, `LICENSES/`, `THIRD_PARTY_NOTICES.md` and `README.md` | The zip, unpacked into a new folder, opens by double-clicking `index.html` (as 3.5) |
| 5.12 Local clones | Point local clones at the new repository | `git remote -v` shows `D0k-Soundwave/FrenzAY` |

## Not part of a release

- No installer, desktop or store build (ADR-0012), so the GPL's "licence and notices in the installer" has nothing to apply to; the licence and notices travel in the folder and are shown in the About screen.
- The source is shipped as written (no build step), so the web copy is readable source with nothing more to publish.
