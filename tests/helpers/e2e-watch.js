// SPDX-License-Identifier: GPL-3.0-or-later
// A test tool, not part of the app. The watch list: browser tests fixed
// before for a timing fault. The release check (docs/11, "Browser test
// sets"; release checklist 3.4) runs every one of them, and every @paced
// test, three times over after its release-set run. Add a test here when a
// timing fault in it is fixed.
//
// `node tests/helpers/e2e-watch.js [--workers=N] [playwright arguments]` (or
// `npm run test:e2e:watch`) runs, in the release set's projects, the watch
// list with --repeat-each=3 (4 workers unless asked, never more than 8),
// then every @paced test with --repeat-each=3 and one worker.
'use strict';
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const WATCH = Object.freeze([
  // Layout switches with Repeat on: a selection that ends on its own is not a stop.
  { file: 'timeline-layout.spec.js', title: 'switching to and from Timeline keeps song, cursor, selection and loop and never stops playback' },
  { file: 'classic-layout.spec.js', title: 'switching layout keeps the cursor and the chosen rows, never stops playback, and is remembered' },
  // A file the browser hands over late is still opened.
  { file: 'saving.spec.js', title: 'Open… with no file picker still opens a file handed over slowly' },
  // A drum box's sound is listened for from before the click.
  { file: 'drums.spec.js', title: 'a click adds a hit and sounds it, a second click takes it away; each is one undo step' },
  // Fixed in the release check of 4 and 5 December 2026.
  { file: 'pro-on-demand.spec.js', title: 'a redraw between the Pro files, with only the grid model run, waits for the rest without an error' },
  { file: 'heard-while-playing.spec.js', title: 'a drum hit and a beat from the Beats menu are heard while playing' },
  { file: 'web-app.spec.js', title: 'a new version waits: the status bar says so, and Reload brings it in' },
  { file: 'export.spec.js', title: 'an export with a WAV finishes on a page that gives no screen refreshes' },
  { file: 'copy-sound.spec.js', title: 'a sound file is read by the browser, its notes and hit found, and a note copied' },
  { file: 'quiet-speakers.spec.js', title: 'the speakers get a quarter of the level; the level measured in the page is the tone\'s own' },
  { file: 'saving.spec.js', title: 'a note typed and the page reloaded at once, with no wait, is offered back' },
  // Fixed in the release check of 5 December 2026: a box picked before its room mark was drawn.
  { file: 'write-parts.spec.js', title: 'lesson step 5 as its card says: after four drum boxes, pick Chords, then click a dotted place' },
  // Fixed in the release check of 6 December 2026: the loop ruler drawn again just after Loop is pressed.
  // The same release check: drum rows drawn again by a store change between finding a box and measuring it.
  { file: 'drums.spec.js', title: 'drag up or down for strong, normal or soft; the arrow keys do the same' },
  { file: 'convert.spec.js', title: 'in Pro a fresh import opens on the Import report of Convert' },
  { file: 'pro-workflow.spec.js', title: 'Settings > Keyboard: a key is changed by pressing it, the old key stops, it is kept for the next visit, and Reset to default puts it back' },
  { file: 'panels.spec.js', title: 'with only the database to go by, the panels are put in place as soon as it answers' },
  { file: 'loop-tablet.spec.js', title: 'the bar arrows move the ruler with the roll; a start in an earlier block waits at the left edge; two blocks of one name are told apart' },
]);

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function run(argv) {
  const asked = argv.find((a) => a.startsWith('--workers='));
  const workers = Math.min(8, Number(asked ? asked.split('=')[1] : 4) || 4);
  const rest = argv.filter((a) => !a.startsWith('--workers'));
  const bin = path.join(__dirname, '..', '..', 'node_modules', '.bin', process.platform === 'win32' ? 'playwright.cmd' : 'playwright');
  const env = { ...process.env, E2E_SET: process.env.E2E_SET || 'release' };
  const pass = (name, args) => {
    console.log(`\n== ${name} (set ${env.E2E_SET}): playwright test ${args.map((a) => (a.length > 80 ? a.slice(0, 77) + '...' : a)).join(' ')}`);
    const started = Date.now();
    // No shell: the titles' regular expression goes to Playwright unchanged.
    const r = spawnSync(process.execPath, [path.join(path.dirname(bin), '..', '@playwright', 'test', 'cli.js'), 'test', ...args], { stdio: 'inherit', env });
    console.log(`== ${name} took ${((Date.now() - started) / 60000).toFixed(1)} minutes`);
    return r.status === null ? 1 : r.status;
  };
  const files = [...new Set(WATCH.map((w) => w.file))];
  const grep = WATCH.map((w) => escape(w.title)).join('|');
  const watched = pass('watch list', [...files, '--grep', grep, '--grep-invert', '@paced', '--repeat-each=3', `--workers=${workers}`, `--output=${path.join('test-results', 'watch')}`, ...rest]);
  const paced = pass('paced', ['--grep', '@paced', '--repeat-each=3', '--workers=1', `--output=${path.join('test-results', 'watch-paced')}`, ...rest]);
  console.log(`\n== watch list ${watched ? 'FAILED' : 'passed'}; paced ${paced ? 'FAILED' : 'passed'}`);
  return watched || paced ? 1 : 0;
}

if (require.main === module) process.exit(run(process.argv.slice(2)));

module.exports = { WATCH };
