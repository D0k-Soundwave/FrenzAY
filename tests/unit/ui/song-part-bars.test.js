// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-026. The Song stage's part bars (one part of one block) chosen and cut, copied, pasted and cleared
// through the shared layer (interaction.md 1.1 and 1.3), on a stand-in page: a plain click still opens the part in
// Write, Ctrl+click and Shift+click choose, a paste goes into the part chosen, each change one step of undo, and
// the bar's menu starts with its own "Clear this part in this block" (section 2), then the Edit rows.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { createDocument } = require('../../helpers/mini-dom.js');
const App = load('src/ui/song-stage.js');
const ui = App.ui;
const doc = createDocument();

function make() {
  const song = App.core.createSong({ rows: 16 });
  song.patterns.push(JSON.parse(JSON.stringify(song.patterns[0])));
  song.patterns[0].name = 'Intro'; song.patterns[1].name = 'Verse';
  song.positions = [0, 1];
  song.patterns.forEach((p) => { p.parts = {}; });
  song.patterns[0].parts.tune = [{ row: 0, length: 4, note: 60 }, { row: 8, length: 4, note: 64 }];
  song.patterns[0].parts.drums = [{ row: 0, drum: 'kick' }];
  const store = ui.createStore({ song, view: 'simple', stage: 'song' });
  const stage = ui.createSongStage(doc, store, { soundParts: () => {} });
  doc.body.appendChild(stage.element);
  stage.update(store.state, null);
  store.subscribe((state, changed) => stage.update(state, changed));
  const parts = (i) => store.state.song.patterns[i].parts;
  return { store, el: stage.element, parts };
}
const view = () => ui.interact.view('song-parts');
const bar = (el, id) => el.querySelector('.song-bar[data-ia-item="' + id + '"]');
const click = (el, mods) => el.dispatchEvent(Object.assign({ type: 'click', bubbles: true, target: el, button: 0 }, mods || {}));

describe('choosing part bars', () => {
  it('the bars are a view of the shared layer with Cut, Copy, Paste, Delete and an item menu', () => {
    make();
    const caps = ui.interact.caps('song-parts');
    for (const c of ['selectAll', 'copy', 'cut', 'paste', 'remove', 'clear', 'menu']) expect(caps, c).toContain(c);
  });
  it('every part of every block is a bar, empty ones too; Ctrl+click chooses, Shift+click widens', () => {
    const { el, store } = make();
    store.set({ part: 'bass' });
    expect(view().probe().items.length).toBe(8);
    click(bar(el, 'tune:0'), { ctrlKey: true });
    expect(view().probe().chosen).toEqual(['tune:0']);
    expect(store.state.part).toBe('bass');
    click(bar(el, 'bass:0'), { shiftKey: true });
    expect(view().probe().chosen).toEqual(['tune:0', 'chords:0', 'bass:0']);
    expect(bar(el, 'bass:0').classList.contains('ia-chosen')).toBe(true);
  });
  it('a plain click on a bar that plays still opens that part in Write, and lets the choice go', () => {
    const { el, store } = make();
    view().choose(['drums:1']);
    click(bar(el, 'tune:0'));
    expect(store.state.stage).toBe('write');
    expect(store.state.part).toBe('tune');
    expect(view().probe().chosen).toEqual([]);
  });
});

describe('cut, copy, paste, clear: one step of undo each', () => {
  it('a tune bar copied pastes into the bass bar chosen in another block', () => {
    const { parts, store } = make();
    view().choose(['tune:0']);
    expect(ui.interact.command('copy', 'song-parts')).toBe(true);
    expect(ui.interact.latest().kind).toBe('part-bars');
    view().choose(['bass:1']);
    expect(ui.interact.command('paste', 'song-parts')).toBe(true);
    expect(parts(1).bass.map((n) => n.note)).toEqual([60, 64]);
    store.undo();
    expect(parts(1).bass || []).toEqual([]);
  });
  it('drum hits paste only into a drums bar', () => {
    const { parts } = make();
    view().choose(['drums:0']);
    ui.interact.command('copy', 'song-parts');
    view().choose(['tune:1']);
    expect(view().paste(ui.interact.latest())).toBe(false);
    expect(parts(1).tune || []).toEqual([]);
    view().choose(['drums:1']);
    expect(ui.interact.command('paste', 'song-parts')).toBe(true);
    expect(parts(1).drums).toEqual([{ row: 0, drum: 'kick' }]);
  });
  it('cut empties the bar and undo puts every note back', () => {
    const { parts, store } = make();
    view().choose(['tune:0']);
    expect(ui.interact.command('cut', 'song-parts')).toBe(true);
    expect(parts(0).tune).toEqual([]);
    store.undo();
    expect(parts(0).tune.length).toBe(2);
  });
  it('Delete clears the bars chosen; the menu calls it Clear this part in this block', () => {
    const { parts, el } = make();
    view().choose(['tune:0', 'drums:0']);
    expect(ui.interact.command('remove', 'song-parts')).toBe(true);
    expect(parts(0).tune).toEqual([]);
    expect(parts(0).drums).toEqual([]);
    expect(ui.t('part.clear-here')).toBe('Clear this part in this block');
    expect(el.querySelector('.song-parts').getAttribute('data-ia-menus')).toBe('song-parts');
  });
  it('the bar\'s menu starts with its own action, Clear this part in this block (section 2), which clears the bars chosen', () => {
    const { parts } = make();
    view().choose(['tune:0', 'drums:0']);
    const open = ui.interact.openItemMenu;
    let given = null;
    ui.interact.openItemMenu = (anchor, o) => { given = o; return true; };
    try { view().openMenu(); } finally { ui.interact.openItemMenu = open; }
    expect(given.own.map((r) => r.key)).toEqual(['part.clear-here', 'part.sound', 'part.mute', 'part.solo']);
    expect(given.editWords).toBe(undefined);
    given.own[0].run();
    expect(parts(0).tune).toEqual([]);
    expect(parts(0).drums).toEqual([]);
  });
});

describe('the part bar\'s menu: Sound..., Mute, Solo after Clear this part in this block (approved board, 12 December 2026)', () => {
  function menuOf(choose) {
    const open = ui.interact.openItemMenu;
    let given = null;
    ui.interact.openItemMenu = (anchor, o) => { given = o; return true; };
    try { view().choose(choose); view().openMenu(); } finally { ui.interact.openItemMenu = open; }
    return given;
  }
  const row = (m, key) => m.own.find((r) => r.key === key);
  it('the rows are Clear this part in this block, Sound..., Mute, Solo, in that order, with their words', () => {
    make();
    const m = menuOf(['tune:1']);
    expect(m.own.map((r) => r.key)).toEqual(['part.clear-here', 'part.sound', 'part.mute', 'part.solo']);
    expect(ui.t('part.sound')).toBe('Sound...');
    expect(ui.t('part.mute')).toBe('Mute');
    expect(ui.t('part.solo')).toBe('Solo');
    m.own.forEach((r) => expect(typeof r.run, r.key).toBe('function'));
  });
  it('Sound... opens the Sounds stage for that part, as the part\'s sound is changed elsewhere; the song is not changed', () => {
    const { store } = make();
    store.set({ part: 'tune' });
    const before = JSON.stringify(store.state.song);
    row(menuOf(['bass:1']), 'part.sound').run();
    expect(store.state.stage).toBe('sounds');
    expect(store.state.part).toBe('bass');
    expect(JSON.stringify(store.state.song)).toBe(before);
  });
  it('Mute mutes the part chosen, as the Arrange stage\'s Mute does; a second Mute hears it again', () => {
    const { store } = make();
    row(menuOf(['bass:0']), 'part.mute').run();
    expect(store.state.partListening.mute).toEqual(['bass']);
    expect(store.state.partListening.solo).toEqual([]);
    row(menuOf(['bass:0']), 'part.mute').run();
    expect(store.state.partListening.mute).toEqual([]);
  });
  it('Solo puts the part chosen on solo; with bars of two parts chosen both go on solo, and off again together', () => {
    const { store } = make();
    row(menuOf(['tune:0', 'drums:1']), 'part.solo').run();
    expect(store.state.partListening.solo.slice().sort()).toEqual(['drums', 'tune']);
    row(menuOf(['tune:0', 'drums:1']), 'part.solo').run();
    expect(store.state.partListening.solo).toEqual([]);
  });
  it('Mute and Solo keep the rest of the listening setting (Give its room to others)', () => {
    const { store } = make();
    store.set({ partListening: { mute: ['chords'], solo: [], giveRoom: true } });
    row(menuOf(['tune:0']), 'part.mute').run();
    expect(store.state.partListening.mute.slice().sort()).toEqual(['chords', 'tune']);
    expect(store.state.partListening.giveRoom).toBe(true);
  });
  it('Mute and Solo never change the song (a setting of the screen, as everywhere else)', () => {
    const { store } = make();
    const before = JSON.stringify(store.state.song);
    row(menuOf(['tune:0']), 'part.mute').run();
    row(menuOf(['tune:0']), 'part.solo').run();
    expect(JSON.stringify(store.state.song)).toBe(before);
  });
});

describe('the model: Mute or Solo for the parts of the bars chosen', () => {
  const M = () => ui.songModel;
  const L = (mute, solo) => ({ mute, solo, giveRoom: false });
  it('turns the parts on when any is off, off when all are on', () => {
    expect(M().toggleParts(L([], []), 'mute', ['tune']).mute).toEqual(['tune']);
    expect(M().toggleParts(L(['tune'], []), 'mute', ['tune', 'bass']).mute.slice().sort()).toEqual(['bass', 'tune']);
    expect(M().toggleParts(L(['tune', 'bass'], []), 'mute', ['tune', 'bass']).mute).toEqual([]);
    expect(M().toggleParts(L(['tune'], ['bass']), 'solo', ['bass']).solo).toEqual([]);
  });
  it('returns a new setting and leaves the one given as it was', () => {
    const l = L(['tune'], []);
    const next = M().toggleParts(l, 'mute', ['bass']);
    expect(l.mute).toEqual(['tune']);
    expect(next).not.toBe(l);
  });
});
