// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: PLT-001, PLT-014, NFR-008, NFR-009. The folder skeleton: every source
// folder in docs/02-architecture.md exists with an index file, the files load
// as classic scripts, and index.html loads exactly the start-up list.
// REUSE-IgnoreStart
// (lines below mention licence tags as text, not as this file's licence)
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { readFileSync, existsSync } = require('node:fs');

const FOLDERS = ['core', 'engine', 'formats', 'allocator', 'analysis', 'conversion',
  'optimise', 'ui', 'platform', 'presets', 'notation', 'players'];

describe('folder skeleton', () => {
  it.each(FOLDERS)('src/%s has an index file that makes its place on App', (name) => {
    const file = `src/${name}/index.js`;
    expect(existsSync(file)).toBe(true);
    const App = load(file);
    expect(typeof App[name]).toBe('object');
  });

  it('the players folder is 0BSD and every other index file is GPL', () => {
    for (const name of FOLDERS) {
      const head = readFileSync(`src/${name}/index.js`, 'utf8').split('\n')[0];
      expect(head, name).toBe(`// SPDX-License-Identifier: ${name === 'players' ? '0BSD' : 'GPL-3.0-or-later'}`);
    }
  });

  it('an index file does not wipe what an earlier file put on App', () => {
    const App = load('src/core/index.js');
    App.core.keepMe = 1;
    (0, eval)(readFileSync('src/core/index.js', 'utf8'));
    expect(App.core.keepMe).toBe(1);
    delete App.core.keepMe;
  });
});

describe('start-up list', () => {
  load('src/identity.js');
  const App = load('src/app.js');
  const page = readFileSync('index.html', 'utf8');
  const scripts = Array.from(page.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g), (m) => m[1]);

  it('index.html loads exactly the start-up files, in order', () => {
    expect(scripts).toEqual([...App.files.start]);
  });

  it('every listed file exists, at start-up and on demand', () => {
    const all = [...App.files.start, ...Object.values(App.files.onDemand).flat()];
    expect(all.filter((f) => !existsSync(f))).toEqual([]);
  });

  it('no file is both loaded at start-up and loaded on demand', () => {
    const later = Object.values(App.files.onDemand).flat();
    expect(App.files.start.filter((f) => later.includes(f))).toEqual([]);
  });

  it('only the shell, the engine and what they need load at start-up (NFR-008)', () => {
    const folders = App.files.start.map((f) => f.split('/').slice(1, -1).join('/')).filter(Boolean);
    expect(folders.filter((f) => !['core', 'engine', 'platform', 'ui', 'allocator', 'presets'].includes(f))).toEqual([]);
  });

  // From Simple slice 3 the piano roll is the first screen: its room map
  // asks the planner and its first click plays a part's sound, so the
  // planner and the parts' sounds load at start-up, and nothing else of
  // those two folders (docs/design/simple-build-plan.md 4).
  it('of the planner and the sounds, only what the piano roll needs loads at start-up', () => {
    const extra = App.files.start.filter((f) => /^src\/(allocator|presets)\//.test(f));
    expect(extra).toEqual(['src/presets/index.js', 'src/presets/part-sounds.js', 'src/allocator/index.js', 'src/allocator/planner.js']);
  });

  // The first screen is Start, so the Write stage's views (the roll, the drum
  // grid, the chord row and the Write tools) load once Start is drawn or when
  // Write opens; the models they and the top bar use stay at start-up.
  it('the Write stage loads on demand; its models stay at start-up', () => {
    const views = ['src/ui/roll.js', 'src/ui/drum-grid.js', 'src/ui/chord-track.js', 'src/ui/write-tools.js'];
    const models = ['src/ui/roll-model.js', 'src/ui/drum-model.js', 'src/ui/chord-model.js', 'src/ui/write-tools-model.js'];
    expect(views.filter((f) => App.files.start.includes(f))).toEqual([]);
    expect(App.files.onDemand.write).toEqual(['src/ui/strings-backing-en.js', 'src/ui/backing-model.js', 'src/ui/strings-sound-palette-en.js', 'src/ui/sound-palette-model.js', 'src/ui/sound-palette.js', 'src/ui/sound-palette.css', 'src/ui/drum-grid.js', 'src/ui/chord-track.js', 'src/ui/backing.js', 'src/ui/backing.css', 'src/ui/write-tools.js', 'src/ui/roll.js', 'src/ui/roll.css']);
    expect(models.filter((f) => !App.files.start.includes(f))).toEqual([]);
  });

  // The start-up review's small wins (3 December 2026): what the first
  // screen does not use waits for its first use.
  const sheets = Array.from(page.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*\bhref="([^"]+)"/g), (m) => m[1]);
  it('the roll\'s style sheet comes with the screens that draw its parts, not with the page', () => {
    expect(sheets).not.toContain('src/ui/roll.css');
    expect(App.files.shell).not.toContain('src/ui/roll.css');
    for (const g of ['write', 'pro', 'sounds', 'song']) expect(App.files.onDemand[g], g).toContain('src/ui/roll.css');
  });

  it('the top bar\'s own rules are in the frame\'s sheet, so they hold before the roll\'s sheet loads', () => {
    const frame = readFileSync('src/ui/frame.css', 'utf8');
    const roll = readFileSync('src/ui/roll.css', 'utf8');
    for (const rule of ['.simple-key.opens', '.simple-key .lock.off', '.simple-tempo.opens', '.count-in', '.pill.metronome']) {
      expect(frame.includes('#app ' + rule), rule).toBe(true);
      expect(roll.includes('#app ' + rule), rule).toBe(false);
    }
  });

  it('the first lesson and its tips load when first needed, after the Start screen\'s files', () => {
    expect(App.files.start).not.toContain('src/ui/lesson.js');
    expect(App.files.onDemand.start).not.toContain('src/ui/lesson.js');
    // The lessons list is a dialog: the dialogs come first (the rule below).
    expect(App.files.onDemand.lesson).toEqual(['src/ui/dialogs.js', 'src/ui/lesson.js']);
  });

  it('nothing installs or registers: no install group, no service worker, no manifest', () => {
    expect(App.files.onDemand.install).toBe(undefined);
    expect(existsSync('sw.js')).toBe(false);
    expect(existsSync('src/platform/install.js')).toBe(false);
    expect(existsSync('shells/web/manifest.webmanifest')).toBe(false);
  });
  // dialogs.js loads on first use: every group whose files open one of its
  // dialogs lists it first, and the start-up files load it before asking.
  const DIALOG_CALL = /\bui\.(openDialog|showFind|showImportReport|askLeaveUnkept|showRestore|showEarlier)\(/;
  it('the dialogs load on first use, before any file that opens one', () => {
    expect(App.files.start).not.toContain('src/ui/dialogs.js');
    expect(App.files.onDemand.dialogs).toEqual(['src/ui/dialogs.js']);
    for (const [g, list] of Object.entries(App.files.onDemand)) {
      const users = list.filter((f) => /\.js$/.test(f) && f !== 'src/ui/dialogs.js' && DIALOG_CALL.test(readFileSync(f, 'utf8')));
      if (!users.length) continue;
      expect(list.indexOf('src/ui/dialogs.js'), g).toBe(0);
    }
  });

  it('the start-up files that open a dialog load the dialogs first', () => {
    const users = App.files.start.filter((f) => f !== 'src/ui/dialogs.js' && DIALOG_CALL.test(readFileSync(f, 'utf8')));
    // song-files.js opens its progress dialog only after an import group (which lists the dialogs) has loaded;
    // frame.js opens Simple's box over the page (the Instrument Studio, the Arpeggio Builder: Simple reaches
    // everything, UIX-036) only after the instrument or chords group has loaded, and each lists the dialogs first.
    expect(users.sort()).toEqual(['src/start.js', 'src/ui/frame.js', 'src/ui/song-files.js']);
    const frame = readFileSync('src/ui/frame.js', 'utf8').split(/\n/);
    const frameCalls = frame.map((l, i) => i).filter((i) => DIALOG_CALL.test(frame[i]));
    expect(frameCalls.length).toBe(1);
    const before = frame.slice(Math.max(0, frameCalls[0] - 8), frameCalls[0]).join('\n');
    expect(before).toMatch(/App\.load\(kind === 'studio' \? 'instrument' : 'chords'\)\.then\(/);
    for (const g of ['instrument', 'chords']) expect(App.files.onDemand[g][0], g).toBe('src/ui/dialogs.js');
    const start = readFileSync('src/start.js', 'utf8');
    const calls = start.split(/\n/).filter((l) => DIALOG_CALL.test(l));
    expect(calls.length).toBeGreaterThan(0);
    // Each call waits for the group on its own line; Find comes with the palette group, which lists the dialogs.
    for (const l of calls) expect(/dialogs\(\)\.then\(/.test(l) || /App\.ui\.showFind\(/.test(l), l.trim()).toBe(true);
    expect(App.files.onDemand.palette[0]).toBe('src/ui/dialogs.js');
  });

  it('knows whether it was opened from a folder or a web address', () => {
    expect(App.runningFrom('file:')).toBe('folder');
    expect(App.runningFrom('http:')).toBe('site');
    expect(App.runningFrom('https:')).toBe('site');
  });
});

describe('start', () => {
  it('labels the app root from the identity file', () => {
    load('src/identity.js');
    load('src/app.js');
    const App = load('src/start.js');
    const attrs = {};
    const doc = {
      title: '',
      getElementById: (id) => (id === 'app' ? { setAttribute: (k, v) => { attrs[k] = v; } } : null),
    };
    App.start(doc);
    expect(attrs['aria-label']).toBe(App.identity.name);
    expect(doc.title).toBe(App.identity.name);
    expect(['folder', 'site']).toContain(attrs['data-running-from']);
  });

  it('index.html marks the root as an application', () => {
    const page = readFileSync('index.html', 'utf8');
    expect(page).toMatch(/<div id="app" role="application" aria-label="[^"]+">/);
  });
});
// REUSE-IgnoreEnd
