// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-043, UIX-039, UIX-040. Spec: docs/design/layout.md 1.5 and 1.6; board desktop-195.
// Text size: the table of sizes (a table of constants, D0k's sizes), the scale the app is drawn at for each, the
// store's value, and the one route every length takes (the app root's zoom, with the window's own lengths given by
// tokens so that they are not grown twice).
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/ui/layout.js');
const App = load('src/ui/store.js');
const ui = App.ui;

describe('the Text size table (layout.md 1.5, board desktop-195)', () => {
  it('is Automatic, Smaller 90%, Normal 100%, Larger 115%, Largest 130%, Automatic first and the default', () => {
    expect(ui.TEXT_SIZES.map((s) => s.id)).toEqual(['auto', 'smaller', 'normal', 'larger', 'largest']);
    expect(ui.TEXT_SIZES.map((s) => s.factor)).toEqual([null, 0.9, 1, 1.15, 1.3]);
    expect(ui.TEXT_SIZE_DEFAULT).toBe('auto');
    expect(Object.isFrozen(ui.TEXT_SIZES)).toBe(true);
  });
});

describe('appScale: the scale the app is drawn at', () => {
  it('Automatic is Normal with the gentle growth of a large window (1.6)', () => {
    expect(ui.appScale('auto', 1280, 720)).toBe(1);
    expect(ui.appScale('auto', 1920, 1080)).toBe(1);
    expect(ui.appScale('auto', 2560, 1440)).toBe(1.15);
    expect(ui.appScale('auto', 2300, 1300)).toBe(ui.autoScale(2300, 1300));
  });
  it('a chosen size is kept as chosen, on any window', () => {
    for (const [w, h] of [[844, 390], [1280, 720], [1920, 1080], [2560, 1440]]) {
      expect(ui.appScale('smaller', w, h)).toBe(0.9);
      expect(ui.appScale('normal', w, h)).toBe(1);
      expect(ui.appScale('larger', w, h)).toBe(1.15);
      expect(ui.appScale('largest', w, h)).toBe(1.3);
    }
  });
  it('anything else is Automatic', () => {
    expect(ui.appScale(undefined, 2560, 1440)).toBe(1.15);
    expect(ui.appScale('huge', 1280, 720)).toBe(1);
  });
  it('hover help text at 12 px Normal shows at about 14 px at Larger (12 x 1.15 = 13.8)', () => {
    expect(Math.round(12 * ui.appScale('larger', 1280, 720) * 10) / 10).toBe(13.8);
  });
});

// Every size is offered and drawn as chosen (D0k's ruling of 22 December 2026, replacing "only what fits"): nothing
// is dropped because it does not fit; the bars fold further into More instead (layout.md 3). So there is no list of
// sizes tried or offered, and the frame draws the scale appScale gives, nothing smaller.
describe('every size is offered and drawn as chosen', () => {
  it('there is no fall-back list of sizes and no list of sizes offered', () => {
    expect(ui.scaleSteps).toBe(undefined);
    expect(ui.textSizesOffered).toBe(undefined);
  });
  it('the frame tries no other size: it has no fit check that changes the scale', () => {
    const frame = fs.readFileSync(path.join(__dirname, '../../../src/ui/frame.js'), 'utf8');
    expect(/textFit|fitsHere|scaleSteps/.test(frame)).toBe(false);
  });
});

describe('the store keeps the choice (UIX-040: app state, never in a song)', () => {
  it('starts on Automatic and takes only the sizes of the table', () => {
    const store = ui.createStore({ song: App.core.createSong({ rows: 16 }) });
    expect(store.state.textSize).toBe('auto');
    store.set({ textSize: 'largest' });
    expect(store.state.textSize).toBe('largest');
    expect(() => store.set({ textSize: 'huge' })).toThrow();
  });
  it('is kept in the app settings at start-up, as the other Look choices are', () => {
    const start = fs.readFileSync(path.join('src', 'start.js'), 'utf8');
    expect(start).toContain("['textSize', function (v) { return App.ui.TEXT_SIZES.some(function (s) { return s.id === v; }); }]");
  });
});

describe('one route for every length (UIX-043: text and what holds it grow together)', () => {
  // Inside a zoomed app root the browser grows 100vw and 100vh too [M: Chromium 158, 22 December 2026: 100vw drawn
  // 1664 px wide in a 1280 px window at zoom 1.3], so the window's own lengths are the tokens --win-w and --win-h.
  const dir = path.join('src', 'ui');
  const sheets = fs.readdirSync(dir).filter((f) => f.endsWith('.css')).map((f) => path.join(dir, f))
    .concat(fs.readdirSync(path.join(dir, 'help')).filter((f) => f.endsWith('.css')).map((f) => path.join(dir, 'help', f)));
  it('no style sheet but the tokens uses a window unit (vw, vh, dvw, dvh, svh, lvh, vmin, vmax)', () => {
    const bad = [];
    for (const f of sheets) {
      if (path.basename(f) === 'tokens.css') continue;
      const text = fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      const hits = text.match(/[0-9.]+(?:[dsl]?v[wh]|vmin|vmax)\b/g);
      if (hits) bad.push(f + ': ' + hits.join(', '));
    }
    expect(bad).toEqual([]);
  });
  it('the tokens give the window\'s size in the app\'s own pixels', () => {
    const tokens = fs.readFileSync(path.join(dir, 'tokens.css'), 'utf8');
    expect(tokens).toContain('--win-w: calc(100vw / var(--app-zoom));');
    expect(tokens).toContain('--win-h: calc(100vh / var(--app-zoom));');
    expect(tokens).toContain('--win-dh: calc(100dvh / var(--app-zoom));');
    expect(tokens).toContain('--app-zoom: 1;');
  });
  it('no style rule switches on the window\'s real size: width and height rules are container queries on the app root', () => {
    const bad = [];
    for (const f of sheets) {
      const text = fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      const hits = text.match(/@media[^{]*\((?:min-|max-)?(?:width|height)\b[^{]*\{/g);
      if (hits) bad.push(f + ': ' + hits.join(', '));
    }
    expect(bad).toEqual([]);
    const base = fs.readFileSync(path.join(dir, 'base.css'), 'utf8');
    expect(base).toMatch(/#app \{[^}]*container: app \/ size;/);
    const queries = sheets.reduce((n, f) => n + (fs.readFileSync(f, 'utf8').match(/@container app \(/g) || []).length, 0);
    // 21 since the tablet's Simple top bar stopped wrapping below 960 px (its play bar folds into More instead); 22
    // with the one shared rule for vertical space at short heights (base.css --fit-space, UIX-039); 23 with the front
    // page stacking its two cards below 640 px (UIX-046).
    expect(queries).toBe(23);
  });
  it('the scale is set in one place: the app root\'s zoom and --app-zoom, from appScale', () => {
    const frame = fs.readFileSync(path.join(dir, 'frame.js'), 'utf8');
    expect(frame).toContain('ui.appScale(store.state.textSize, win.innerWidth, win.innerHeight)');
    expect(frame).toContain("root.style.setProperty('--app-zoom', String(scale))");
  });
});
