// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-002, EDT-009. The interaction standard's shared layer
// (docs/design/interaction.md 1.1 to 1.4): what a press does to the choice,
// what a key asks for, the clipboard's text and its conversions between
// notes and tracker cells, interpolate; and the guard that every view that
// registers with the layer has its row in the rule-by-view browser table.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/interact.js');
const ia = App.ui.interact;

const ROOT = path.join(__dirname, '..', '..', '..');
// Every view registered with the layer, however the file names the layer (ui.interact or a short
// name such as ia), and a name held in a constant of the same file (var VIEW = o.view || 'order-list').
function registeredViews() {
  const dir = path.join(ROOT, 'src', 'ui');
  const out = [];
  fs.readdirSync(dir).filter((f) => f.endsWith('.js')).forEach((f) => {
    const text = fs.readFileSync(path.join(dir, f), 'utf8');
    for (const m of text.matchAll(/\b(?:interact|ia)\.register\('([a-z-]+)'/g)) out.push(m[1]);
    for (const m of text.matchAll(/\b(?:interact|ia)\.register\(([A-Z_]+)\b/g)) {
      const c = text.match(new RegExp('\\b' + m[1] + " = [^;\\n]*?'([a-z-]+)'"));
      if (c) out.push(c[1]);
    }
  });
  return [...new Set(out)];
}
const key = (k, mods) => Object.assign({ key: k, code: /^[a-z]$/i.test(k) ? 'Key' + k.toUpperCase() : k, ctrlKey: false, shiftKey: false, altKey: false, metaKey: false }, mods || {});

describe('choosing (1.1)', () => {
  it('a plain press chooses only, Shift a range, Ctrl adds or takes out', () => {
    expect(ia.how({})).toBe('only');
    expect(ia.how({ shiftKey: true })).toBe('range');
    expect(ia.how({ ctrlKey: true })).toBe('toggle');
    expect(ia.how({}, true)).toBe('toggle');
  });
  it('picks', () => {
    const order = ['a', 'b', 'c', 'd'];
    expect(ia.pick(order, ['a'], 'a', 'c', 'only')).toEqual({ chosen: ['c'], anchor: 'c' });
    expect(ia.pick(order, ['a'], 'a', 'c', 'toggle')).toEqual({ chosen: ['a', 'c'], anchor: 'c' });
    expect(ia.pick(order, ['a', 'c'], 'c', 'a', 'toggle').chosen).toEqual(['c']);
    expect(ia.pick(order, ['b'], 'b', 'd', 'range')).toEqual({ chosen: ['b', 'c', 'd'], anchor: 'b' });
    expect(ia.pick(order, ['c'], 'c', 'a', 'range').chosen).toEqual(['a', 'b', 'c']);
    expect(ia.pick(order, [], null, 'b', 'range')).toEqual({ chosen: ['b'], anchor: 'b' });
  });
  it('a box chooses what it touched; with Shift it adds', () => {
    expect(ia.boxPick(['a'], ['b', 'c'], false)).toEqual(['b', 'c']);
    expect(ia.boxPick(['a', 'b'], ['b', 'c'], true)).toEqual(['a', 'b', 'c']);
  });
});

describe('keys (1.3, 1.4)', () => {
  const x = { axis: 'x' };
  it('the clipboard keys, duplicate, delete, choose all and Esc', () => {
    expect(ia.keyRule(key('x', { ctrlKey: true }), x)).toEqual({ rule: 'cut' });
    expect(ia.keyRule(key('c', { ctrlKey: true }), x)).toEqual({ rule: 'copy' });
    expect(ia.keyRule(key('v', { ctrlKey: true }), x)).toEqual({ rule: 'paste' });
    expect(ia.keyRule(key('D', { ctrlKey: true, shiftKey: true }), x)).toEqual({ rule: 'duplicate' });
    expect(ia.keyRule(key('d', { ctrlKey: true }), x)).toBe(null);
    expect(ia.keyRule(key('a', { ctrlKey: true }), x)).toEqual({ rule: 'selectAll' });
    expect(ia.keyRule(key('Delete'), x)).toEqual({ rule: 'remove' });
    expect(ia.keyRule(key('Backspace'), x)).toEqual({ rule: 'remove' });
    expect(ia.keyRule(key('Escape'), x)).toEqual({ rule: 'clear' });
    expect(ia.keyRule(key('v', { ctrlKey: true, altKey: true }), x)).toBe(null);
  });
  it('arrows along the time axis nudge, with Shift change length; across, a note or an octave', () => {
    expect(ia.keyRule(key('ArrowRight'), x)).toEqual({ rule: 'nudge', by: 1 });
    expect(ia.keyRule(key('ArrowLeft', { shiftKey: true }), x)).toEqual({ rule: 'length', by: -1 });
    expect(ia.keyRule(key('ArrowUp'), x)).toEqual({ rule: 'pitch', by: 1, unit: 'note' });
    expect(ia.keyRule(key('ArrowDown', { shiftKey: true }), x)).toEqual({ rule: 'pitch', by: -1, unit: 'octave' });
    const y = { axis: 'y' };
    expect(ia.keyRule(key('ArrowDown'), y)).toEqual({ rule: 'nudge', by: 1 });
    expect(ia.keyRule(key('ArrowRight'), y)).toEqual({ rule: 'pitch', by: 1, unit: 'note' });
  });
  it('the tracker keeps its arrows for the cursor; Ctrl+Up/Down a semitone, with Shift an octave', () => {
    const tr = { axis: 'y', tracker: true };
    expect(ia.keyRule(key('ArrowDown'), tr)).toBe(null);
    expect(ia.keyRule(key('ArrowUp', { ctrlKey: true }), tr)).toEqual({ rule: 'pitch', by: 1, unit: 'note' });
    expect(ia.keyRule(key('ArrowDown', { ctrlKey: true, shiftKey: true }), tr)).toEqual({ rule: 'pitch', by: -1, unit: 'octave' });
  });
});

describe('interpolate (1.4, Ctrl+I)', () => {
  it('fills evenly between the ends, whole numbers', () => {
    expect(ia.interpolate(15, 3, 5)).toEqual([15, 12, 9, 6, 3]);
    expect(ia.interpolate(1, 15, 3)).toEqual([1, 8, 15]);
    expect(ia.interpolate(4, 4, 1)).toEqual([4]);
  });
});

describe('the clipboard every view shares (1.3)', () => {
  it('keeps the last thing copied, in any view', () => {
    ia.clearClipboard();
    expect(ia.latest()).toBe(null);
    ia.put('notes', { notes: [{ row: 0, length: 2, note: 60 }] }, 'simple-roll');
    expect(ia.latest().kind).toBe('notes');
    expect(ia.notesOf(ia.latest())).toEqual([{ row: 0, length: 2, note: 60 }]);
  });
  it('as text it reads back, and other text is not ours', () => {
    const text = ia.toText('blocks', { patterns: [1, 2] });
    expect(ia.fromText(text)).toEqual({ kind: 'blocks', data: { patterns: [1, 2] } });
    expect(ia.fromText('hello')).toBe(null);
    expect(ia.fromText('{"kind":"other"}')).toBe(null);
  });
  it('notes and tracker cells turn into each other (paste between views)', () => {
    const block = { rows: 8, channels: [[{ note: 60, sample: 1 }, null, { note: 'off' }, null, { note: 62 }, null, null, null]] };
    expect(ia.notesOfBlock(block)).toEqual([{ row: 0, length: 2, note: 60, channel: 0 }, { row: 4, length: 4, note: 62, channel: 0 }]);
    const back = ia.blockOfNotes([{ row: 0, length: 2, note: 60 }, { row: 4, length: 2, note: 62 }], 8);
    expect(back.rows).toBe(8);
    expect(back.channels[0]).toEqual([{ note: 60 }, null, { note: 'off' }, null, { note: 62 }, null, { note: 'off' }, null]);
    expect(ia.notesOf({ kind: 'cells', data: { block: block } }).length).toBe(2);
  });
});

describe('the rule-by-view table (interaction.md 7)', () => {
  const spec = fs.readFileSync(path.join(ROOT, 'tests', 'e2e', 'interaction-rules-responsive.spec.js'), 'utf8');
  const table = spec.slice(spec.indexOf('const TABLE'), spec.indexOf('// end of TABLE'));
  const rows = [...table.matchAll(/^ {2}'([a-z-]+)': \{/gm)].map((m) => m[1]);
  // The views of the audit (the standard's 18), each a row.
  const VIEWS = ['simple-roll', 'drum-grid', 'chord-row', 'song-blocks', 'sounds', 'tracker', 'pro-roll', 'notation', 'tab', 'split',
    'order-list', 'timeline-tracks', 'timeline-roll', 'classic', 'arrange', 'project-lists', 'mixer', 'sound-editors'];
  it('has a row for every view of the standard', () => {
    VIEWS.forEach((v) => expect(rows).toContain(v));
  });
  it('every row says each of 1.1 to 1.4: a test, or not yet with why', () => {
    rows.forEach((v) => {
      const body = table.slice(table.indexOf(`  '${v}': {`));
      const end = body.indexOf('\n  },');
      const row = body.slice(0, end);
      ['1.1', '1.2', '1.3', '1.4'].forEach((rule) => {
        expect({ v, rule, said: new RegExp(`'${rule.replace('.', '\\.')}': `).test(row) }).toEqual({ v, rule, said: true });
      });
    });
  });
  it('every view that registers with the layer has its row', () => {
    const registered = registeredViews();
    // The guard sees the views registered through a short name too (ia.register).
    ['arp-steps', 'sfx-lanes', 'sfx-list', 'songs-list', 'order-list'].forEach((v) => expect(registered).toContain(v));
    registered.forEach((v) => expect(rows).toContain(v));
  });
});

describe('the item menus rule-by-view table (interaction.md 1.5, section 2)', () => {
  const spec = fs.readFileSync(path.join(ROOT, 'tests', 'e2e', 'item-menus-responsive.spec.js'), 'utf8');
  const table = spec.slice(spec.indexOf('const TABLE'), spec.indexOf('// end of TABLE'));
  const rows = [...table.matchAll(/^ {2}'([a-z-]+)': \{/gm)].map((m) => m[1]);
  const VIEWS = ['simple-roll', 'drum-grid', 'chord-row', 'song-blocks', 'sounds', 'tracker', 'pro-roll', 'notation', 'tab', 'split',
    'order-list', 'timeline-tracks', 'timeline-roll', 'classic', 'arrange', 'project-lists', 'mixer', 'sound-editors'];
  it('has a row for every view of the standard and every view that registers with the layer', () => {
    VIEWS.forEach((v) => expect(rows).toContain(v));
    registeredViews().forEach((v) => expect(rows).toContain(v));
  });
  it('every row says each way (menu, double click, long press, Menu key): a test, or not yet with why', () => {
    rows.forEach((v) => {
      const body = table.slice(table.indexOf(`  '${v}': {`));
      const next = body.slice(1).search(/\n {2}'[a-z-]+': \{/);
      const row = next === -1 ? body : body.slice(0, next + 1);
      ['menu', 'double', 'long', 'key'].forEach((way) => {
        expect({ v, way, said: new RegExp(`\\b${way}: ('has'|notYet\\()`).test(row) }).toEqual({ v, way, said: true });
      });
    });
  });
});

describe('the keys rule-by-view table and the keys sheet (interaction.md 1.13)', () => {
  const spec = fs.readFileSync(path.join(ROOT, 'tests', 'e2e', 'keys-rules-responsive.spec.js'), 'utf8');
  const table = spec.slice(spec.indexOf('const TABLE'), spec.indexOf('// ---- opening the views'));
  const rows = [...table.matchAll(/^ {2}'([a-z-]+)': /gm)].map((m) => m[1]);
  const names = spec.slice(spec.indexOf('const VIEW_NAMES'), spec.indexOf('test(\'the table has every view'));
  const sheet = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'keys-sheet.js'), 'utf8');
  const sheetViews = sheet.slice(sheet.indexOf('var VIEWS = {'), sheet.indexOf('var CAPS = {'));
  const sheetCaps = sheet.slice(sheet.indexOf('var CAPS = {'), sheet.indexOf('var ORDER'));
  it('every view that registers with the layer has its row, its name in the list and its keys on the sheet', () => {
    registeredViews().forEach((v) => {
      expect({ v, row: rows.includes(v) }).toEqual({ v, row: true });
      expect({ v, named: names.includes(`'${v}'`) }).toEqual({ v, named: true });
      expect({ v, sheet: sheetViews.includes(`'${v}': {`) }).toEqual({ v, sheet: true });
      expect({ v, caps: sheetCaps.includes(`'${v}': [`) }).toEqual({ v, caps: true });
    });
  });
});
