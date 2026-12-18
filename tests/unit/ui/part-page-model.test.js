// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-031. A page for each part: opening it from the part chips, going
// back, the other parts muted for one visit only (the song is never touched),
// the sounds a part uses in the block, the movements applied to the chosen
// notes or to the whole part, and the background level that sets how faint the
// other parts are drawn.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/part-page-model.js');
const ui = App.ui;
const core = App.core;
const m = ui.partPageModel;

const heard = Object.freeze({ mute: Object.freeze([]), solo: Object.freeze([]), giveRoom: false });
const state = (extra) => Object.assign({
  part: 'tune', lastPart: 'tune', hiddenParts: {}, note: null, selection: [],
  partPage: null, otherMuted: false, mutedBefore: null, partListening: heard, backgroundLevel: 40
}, extra || {});

describe('part page: opening and going back', () => {
  it('names the parts that have a page: Tune, Chords, Bass and Drums', () => {
    expect(m.PAGES).toEqual(['tune', 'chords', 'bass', 'drums']);
    expect(m.hasPage('bass')).toBe(true);
    expect(m.hasPage('ch0')).toBe(false);
  });

  it('opening a part makes it the part written and shows it again if it was hidden', () => {
    const p = m.open(state({ hiddenParts: { bass: true, tune: true } }), 'bass');
    expect(p.partPage).toBe('bass');
    expect(p.part).toBe('bass');
    expect(p.hiddenParts).toEqual({ tune: true });
  });

  it('a chosen note is let go only when the part changes', () => {
    const same = m.open(state({ note: { part: 'tune', index: 2 } }), 'tune');
    expect('note' in same).toBe(false);
    const other = m.open(state({ note: { part: 'tune', index: 2 } }), 'bass');
    expect(other.note).toBe(null);
  });

  it('opening does not change the place, the choice or the playing', () => {
    const p = m.open(state(), 'chords');
    expect(Object.keys(p).sort()).toEqual(['hiddenParts', 'part', 'partPage'].concat('note' in p ? ['note'] : []).sort());
    expect(p.position).toBe(undefined);
    expect(p.selection).toBe(undefined);
    expect(p.playing).toBe(undefined);
  });

  it('going back leaves the page and nothing else when nothing was muted', () => {
    expect(m.leave(state({ partPage: 'tune' }))).toEqual({ partPage: null });
  });

  it('a part without a page cannot be opened', () => {
    expect(m.open(state(), 'ch0')).toBe(null);
  });
});

describe('part page: the other parts muted for one visit', () => {
  it('the other parts are heard by default', () => {
    const p = m.open(state(), 'tune');
    expect(p.otherMuted).toBe(undefined);
    expect(state().otherMuted).toBe(false);
  });

  it('muting mutes every part but the one on the page, keeping what was muted before', () => {
    const base = state({ partPage: 'tune', partListening: { mute: ['bass'], solo: [], giveRoom: false } });
    const p = m.setMuted(base, true);
    expect(p.otherMuted).toBe(true);
    expect(p.partListening.mute.slice().sort()).toEqual(['bass', 'chords', 'drums']);
    expect(p.mutedBefore).toEqual(['bass']);
  });

  it('muting is a setting of the screen: the song is not in the patch', () => {
    const p = m.setMuted(state({ partPage: 'drums' }), true);
    expect(Object.keys(p).sort()).toEqual(['mutedBefore', 'otherMuted', 'partListening']);
    expect(p.partListening.mute.slice().sort()).toEqual(['bass', 'chords', 'tune']);
  });

  it('muting is a no-op off a page', () => {
    expect(m.setMuted(state(), true)).toBe(null);
  });

  it('turning it off gives back what was muted before the visit', () => {
    const on = state({ partPage: 'tune', otherMuted: true, mutedBefore: ['bass'], partListening: { mute: ['bass', 'chords', 'drums'], solo: [], giveRoom: false } });
    const p = m.setMuted(on, false);
    expect(p.otherMuted).toBe(false);
    expect(p.partListening.mute).toEqual(['bass']);
    expect(p.mutedBefore).toBe(null);
  });

  it('going back gives back what was muted before the visit', () => {
    const on = state({ partPage: 'tune', otherMuted: true, mutedBefore: [], partListening: { mute: ['chords', 'bass', 'drums'], solo: [], giveRoom: true } });
    const p = m.leave(on);
    expect(p.partPage).toBe(null);
    expect(p.otherMuted).toBe(false);
    expect(p.partListening.mute).toEqual([]);
    expect(p.partListening.giveRoom).toBe(true);
  });

  it('moving to another part\'s page keeps the muting and mutes the others from there', () => {
    const on = state({ partPage: 'tune', otherMuted: true, mutedBefore: [], partListening: { mute: ['chords', 'bass', 'drums'], solo: [], giveRoom: false } });
    const p = m.open(on, 'drums');
    expect(p.partPage).toBe('drums');
    expect(p.partListening.mute.slice().sort()).toEqual(['bass', 'chords', 'tune']);
    expect(p.otherMuted).toBe(undefined);
  });

  it('a solo made elsewhere is left alone', () => {
    const p = m.setMuted(state({ partPage: 'tune', partListening: { mute: [], solo: ['bass'], giveRoom: false } }), true);
    expect(p.partListening.solo).toEqual(['bass']);
  });
});

function songWith(parts) {
  const s = core.createSong({ rows: 16, speed: 6, target: { machine: 'ZX128' } });
  s.patterns = [{ name: 'A', rows: 16, channels: App.core.songChips.cellsFrom([0, 1, 2].map(() => new Array(16).fill(null))), parts }];
  s.positions = [0];
  return s;
}

describe('part page: the sounds a part uses in the block', () => {
  it('counts the notes on the part\'s usual sound and on each sound of their own', () => {
    const s = songWith({ tune: [{ row: 0, length: 2, note: 60 }, { row: 4, length: 2, note: 62 }, { row: 8, length: 2, note: 64 }] });
    const used = m.soundsUsed(s, s.patterns[0], 'tune');
    expect(used.length).toBe(1);
    expect(used[0].count).toBe(3);
    expect(used[0].own).toBe(false);
    expect(used[0].name).toBe(core.partSoundOf(s, 'tune').name);
  });

  it('a part with no notes uses its usual sound on none', () => {
    const s = songWith({});
    expect(m.soundsUsed(s, s.patterns[0], 'bass')).toEqual([]);
  });
});

describe('part page: movements for the chosen notes or the whole part', () => {
  const notes = () => [{ row: 0, length: 2, note: 60 }, { row: 4, length: 2, note: 62, moves: { vibrato: true } }, { row: 8, length: 2, note: 64, moves: { vibrato: true } }];

  it('names the four movements a note can have', () => {
    expect(m.MOVES.map((x) => x.key)).toEqual(['vibrato', 'slideIn', 'echo', 'fadeOut']);
  });

  it('with nothing chosen the targets are every note of the part', () => {
    expect(m.targets(notes(), [])).toEqual([0, 1, 2]);
  });

  it('with notes chosen the targets are those notes only', () => {
    expect(m.targets(notes(), [2])).toEqual([2]);
    expect(m.targets(notes(), [7])).toEqual([0, 1, 2]);
  });

  it('counts the notes that have a movement', () => {
    expect(m.countOn(notes(), 'vibrato')).toBe(2);
    expect(m.countOn(notes(), 'echo')).toBe(0);
  });

  it('applying a movement that some targets lack gives it to all of them', () => {
    const n = notes();
    const r = m.toggleMove(n, [0, 1, 2], 'vibrato');
    expect(r.on).toBe(true);
    expect(n.every((x) => x.moves && x.moves.vibrato)).toBe(true);
  });

  it('applying a movement every target has takes it from all of them', () => {
    const n = notes();
    const r = m.toggleMove(n, [1, 2], 'vibrato');
    expect(r.on).toBe(false);
    expect(n[1].moves).toBe(undefined);
    expect(n[2].moves).toBe(undefined);
  });

  it('with no targets nothing changes', () => {
    expect(m.toggleMove([], [], 'echo')).toEqual({ on: false, changed: 0 });
  });
});

describe('part page: how faint the other parts are drawn', () => {
  it('the faintness is the Settings background level as a fraction', () => {
    expect(m.faint({ backgroundLevel: 40 })).toBeCloseTo(0.4, 9);
    expect(m.faint({ backgroundLevel: 10 })).toBeCloseTo(0.1, 9);
    expect(m.faint({ backgroundLevel: 100 })).toBe(1);
  });

  it('a level out of range or missing is brought back into range', () => {
    expect(m.faint({ backgroundLevel: 5 })).toBeCloseTo(0.1, 9);
    expect(m.faint({ backgroundLevel: 500 })).toBe(1);
    expect(m.faint({})).toBeCloseTo(0.4, 9);
  });

  it('the default is fainter than the first board\'s half strength', () => {
    expect(ui.timeModel.LEVEL_DEFAULT).toBeLessThan(50);
    expect(m.faint({})).toBeLessThan(0.5);
  });
});
