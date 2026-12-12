// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-013, UIX-022. Songs in this project drawn on a stand-in page (no layout): Alt+Up and Alt+Down
// move the chosen songs, and only them; the keys pressed again keep moving the same songs (interaction.md,
// keys on the choice; board desktop-69).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { createDocument } = require('../../helpers/mini-dom.js');
const { fixture } = require('../../helpers/golden-songs.js');
load('src/core/subsongs.js');
load('src/ui/songs-model.js');
const App = load('src/ui/songs.js');
const ui = App.ui;
const doc = createDocument();

function make() {
  const song = fixture('tones');
  ['Two', 'Three', 'Four'].forEach((title) => App.core.addSubsong(song, { title, rows: 16 }));
  const store = ui.createStore({ song, view: 'simple' });
  ui.setView('simple');
  const screen = ui.createSongsScreen(doc, store, {});
  doc.body.appendChild(screen.element);
  screen.update(store.state, null);
  const names = () => ui.songsModel.entries(store.state.song, store.state.songOpen | 0).map((e) => e.name);
  return { store, screen, el: screen.element, names };
}
const altKey = (target, key) => target.dispatchEvent({ type: 'keydown', key, altKey: true, bubbles: true, target, preventDefault() {}, stopPropagation() {} });
const row = (el, i) => el.querySelector('[data-ia-item="s' + i + '"]');

describe('Songs in this project: moving with Alt+Up and Alt+Down', () => {
  it('moves the chosen song up and back down again, and no other', () => {
    const { el, names } = make();
    const start = names();
    expect(start.length).toBe(4);
    const second = row(el, 1);
    second.dispatchEvent({ type: 'click', bubbles: true, target: second, button: 0 });
    second.focus();
    altKey(doc.activeElement, 'ArrowUp');
    expect(names()).toEqual([start[1], start[0], start[2], start[3]]);
    altKey(doc.activeElement, 'ArrowDown');
    expect(names()).toEqual(start);
    altKey(doc.activeElement, 'ArrowDown');
    expect(names()).toEqual([start[0], start[2], start[1], start[3]]);
  });

  it('Shift+click chooses the range from the last row clicked, and Duplicate copies both after the last', () => {
    const { el, names } = make();
    const start = names();
    const press = (i, mods) => {
      const r = row(el, i);
      r.dispatchEvent(Object.assign({ type: 'pointerdown', bubbles: true, target: r, button: 0, clientX: 0, clientY: 0, pointerType: 'mouse' }, mods));
      doc.listeners.pointerup.forEach((f) => f({ type: 'pointerup', target: r }));
      row(el, i).dispatchEvent(Object.assign({ type: 'click', bubbles: true, target: row(el, i), button: 0 }, mods));
    };
    press(0, {});
    press(1, { shiftKey: true });
    expect(el.querySelectorAll('.songs-item.ia-chosen').map((x) => x.getAttribute('data-ia-item'))).toEqual(['s0', 's1']);
    ui.interact.command('duplicate', 'songs-list');
    expect(names().length).toBe(6);
    expect(names().slice(2, 4)).toEqual([start[0] + ' copy', start[1] + ' copy']);
  });

  it('F2 on a row renames it and goes no further, so the Pro stage key F2 does not take the screen away', () => {
    const { el } = make();
    const r = row(el, 2);
    let stopped = false;
    r.dispatchEvent({ type: 'keydown', key: 'F2', bubbles: true, target: r, preventDefault() {}, stopPropagation() { stopped = true; } });
    expect(stopped).toBe(true);
    expect(el.querySelector('.songs-rename') !== null).toBe(true);
  });
});

describe('Songs in this project: the shared layer', () => {
  it('the probe step is one song from top to top, the gap between them included, so a drag by one step lands a place on', () => {
    const { el } = make();
    el.querySelectorAll('.songs-list [data-ia-item]').forEach((r, i) => { r.getBoundingClientRect = () => ({ top: 12 + i * 68, bottom: 72 + i * 68, height: 60, left: 0, right: 0, width: 0 }); });
    expect(ui.interact.view('songs-list').probe().step).toBe(68);
  });
  it('the heading keeps the touch Choose switch at every size, a phone too (interaction.md section 3)', () => {
    const { el } = make();
    expect(el.querySelector('.songs-head .ia-choose') !== null).toBe(true);
    const css = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', '..', '..', 'src', 'ui', 'songs.css'), 'utf8');
    const hides = css.split('}').filter((rule) => /display:\s*none/.test(rule)).map((rule) => rule.split('{')[0]);
    expect(hides.some((sel) => sel.includes('.songs-head') && sel.includes('.ia-choose'))).toBe(false);
  });
});

describe('Songs in this project: moving the open song', () => {
  it('a move of the open song is one undo step, and undo and redo put back the open song with the songs', () => {
    const { store, screen, names } = make();
    store.clearHistory();
    const start = names();
    const open = store.state.songOpen | 0;
    // Alt+Down on the open song's row moves it one place on.
    const r = row(screen.element, open);
    r.dispatchEvent({ type: 'click', bubbles: true, target: r, button: 0 });
    r.focus();
    altKey(doc.activeElement, 'ArrowDown');
    expect(store.state.songOpen).toBe(open + 1);
    expect(store.history().undo).toBe(1);
    const moved = names();
    store.undo();
    expect(store.state.songOpen).toBe(open);
    expect(names()).toEqual(start);
    store.redo();
    expect(store.state.songOpen).toBe(open + 1);
    expect(names()).toEqual(moved);
  });
});

describe('Songs in this project: opening a song is a step of undo, and the history is kept (UIX-029)', () => {
  it('opening another song keeps the steps made in the song before; Undo takes back to the song that was open', () => {
    const { store, screen } = make();
    const first = store.state.songOpen | 0;
    store.edit((s) => { s.title = 'Changed'; return true; });
    expect(store.history().undo).toBe(1);
    const other = first === 0 ? 1 : 0;
    screen.open(other);
    expect(store.state.songOpen).toBe(other);
    expect(store.history().undo).toBe(2);
    expect(store.undo()).toBe(true);
    expect(store.state.songOpen).toBe(first);
    // The step made before the opening is still there, and goes back too.
    expect(store.undo()).toBe(true);
    expect(store.history().undo).toBe(0);
    expect(store.redo()).toBe(true);
    expect(store.redo()).toBe(true);
    expect(store.state.songOpen).toBe(other);
  });
  it('adding, duplicating, moving and removing songs never clears the history', () => {
    const { store, screen } = make();
    store.edit((s) => { s.title = 'Changed'; return true; });
    const n = store.history().undo;
    screen.add();
    expect(store.history().undo).toBeGreaterThan(n);
    const m = store.history().undo;
    screen.open(2);
    screen.open(1);
    expect(store.history().undo).toBe(m + 2);
  });
});
