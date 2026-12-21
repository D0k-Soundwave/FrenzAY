// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-026, VCH-010, EDT-023, EDT-027. Every display edits every song,
// build job 3 (docs/design/every-view.md 3.1 to 3.4, section 10): the parts
// lens writes back. One test per row of the table in 3.3, each on a block
// of parts and the same edit on a block of cells; the part a new note goes
// to (3.2); each edit changes exactly the stored fields it names and
// nothing else in the song; nothing is refused for being the wrong kind of
// note (3.4): every edit leaves a song the checks accept.
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const { describe, it, expect } = require('../../helpers/harness.js');
const G = require('../../helpers/plan-guard.js');

const App = G.app();
const core = App.core;
const P = core.partCells;
// How the song names the instrument `id`: by id where it lists it (every song made in the app does, FMT-033).
const { named } = require('../../helpers/instrument-ids.js');
const inst = (s, id) => named(App, s, id);

const ROWS = 16;
function partsSong(extra) {
  const s = core.createSong({ rows: ROWS });
  s.speed = 3;
  s.ornaments.push({ name: '', loop: 0, steps: [0, 4, 7] });
  s.patterns[0].parts = Object.assign({
    tune: [{ row: 0, length: 4, note: 72 }, { row: 4, length: 4, note: 74 }, { row: 8, length: 8, note: 76 }],
    chords: [{ row: 0, length: 8, note: 60 }, { row: 0, length: 8, note: 64 }, { row: 0, length: 8, note: 67 }],
    bass: [{ row: 0, length: 4, note: 36 }, { row: 8, length: 8, note: 38 }]
  }, extra || {});
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}
function cellsSong() {
  const s = core.createSong({ rows: ROWS });
  s.speed = 3;
  const ch = App.core.positionCells(s.patterns[0]);
  ch[0][0] = { note: 72, sample: 0, volume: 15 };
  ch[0][4] = { note: 74 };
  ch[1][0] = { note: 60, sample: 0 };
  ch[2][0] = { note: 36, sample: 0 };
  ch[2][4] = { note: 'off' };
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}
const clone = (s) => JSON.parse(JSON.stringify(s));
// Every path where two songs differ, to the leaf.
function diff(a, b, at, out) {
  out = out || [];
  at = at || '';
  if (JSON.stringify(a) === JSON.stringify(b)) return out;
  if (a && b && typeof a === 'object' && typeof b === 'object' && Array.isArray(a) === Array.isArray(b)) {
    new Set(Object.keys(a).concat(Object.keys(b))).forEach((k) => diff(a[k], b[k], at + '.' + k, out));
    return out;
  }
  out.push(at);
  return out;
}
// Applies an edit to a copy: -> { song, r, paths } and checks the song still passes the checks.
function run(song, fn) {
  const before = clone(song);
  const s = clone(song);
  const r = fn(s);
  expect(core.validateSong(heldSong(s)).errors).toEqual([]);
  return { song: s, r, paths: diff(before, s), before };
}
const only = (paths, prefixes) => paths.every((p) => prefixes.some((x) => p === x || p.startsWith(x + '.')));
const tune = (s) => s.patterns[0].parts.tune;
const holds = (list, x) => list.some((n) => JSON.stringify(n) === JSON.stringify(x));

describe('which part a new note goes to (3.2)', () => {
  it('each channel\'s home part in the block: Tune A, Chords B, Bass C', () => {
    const s = partsSong();
    const h = P.homes(s, 0);
    expect([h.tune, h.chords, h.bass]).toEqual([0, 1, 2]);
    expect([0, 1, 2].map((c) => P.homePart(s, 0, c))).toEqual(['tune', 'chords', 'bass']);
  });
  it('a part moved to another channel (EDT-028) takes the notes typed there', () => {
    const s = partsSong();
    s.planner = { channels: ['1C', '1B', '1A'] };
    expect(P.homePart(s, 0, 2)).toBe('tune');
    expect(P.homePart(s, 0, 0)).toBe('bass');
  });
  it('the instrument column naming a drum makes a hit of that drum, its level from the volume', () => {
    const { song, r, paths } = run(partsSong(), (s) => P.edit(s, 0, { channel: 1, row: 6 }, { kind: 'note', note: 60 }, { drum: 'hat', volume: 11 }));
    expect(song.patterns[0].parts.drums).toEqual([{ row: 6, drum: 'hat', level: 2 }]);
    expect(only(paths, ['.patterns.0.parts.drums'])).toBe(true);
    expect(r.landed.part).toBe('drums');
  });
});

describe('the edits, one by one (3.3), on a block of parts and on a block of cells', () => {
  it('type a note on an empty step: a new note of the home part, lasting to its next note; the note sounding there is cut', () => {
    const { song, r, paths } = run(partsSong(), (s) => P.edit(s, 0, { channel: 0, row: 2 }, { kind: 'note', note: 79 }));
    expect(holds(tune(song), { row: 2, length: 2, note: 79 })).toBe(true);
    expect(tune(song)[0]).toEqual({ row: 0, length: 2, note: 72 });
    expect(only(paths, ['.patterns.0.parts.tune'])).toBe(true);
    expect(r.kind).toBe('parts');
    expect(r.landed).toEqual({ part: 'tune', key: 'tune:3', row: 2, channel: 0, typed: 0 });
    const c = run(cellsSong(), (s) => P.edit(s, 0, { channel: 0, row: 2 }, { kind: 'note', note: 79 }));
    expect(c.song.patterns[0].channels['1A'][2]).toEqual({ note: 79 });
    expect(c.r.kind).toBe('cells');
    expect(only(c.paths, ['.patterns.0.channels.1A.2'])).toBe(true);
  });
  it('the sound and loudness carry from the part\'s note before', () => {
    const s0 = partsSong();
    s0.patterns[0].parts.tune[1].loudness = 9;
    const { song } = run(s0, (s) => P.edit(s, 0, { channel: 0, row: 6 }, { kind: 'note', note: 79 }));
    expect(tune(song).find((n) => n.row === 6)).toEqual({ row: 6, length: 2, note: 79, loudness: 9 });
  });
  it('type a note over a head: the note takes the pitch; over a chord the whole chord moves', () => {
    const a = run(partsSong(), (s) => P.edit(s, 0, { channel: 0, row: 4 }, { kind: 'note', note: 77 }));
    expect(a.paths).toEqual(['.patterns.0.parts.tune.1.note']);
    const b = run(partsSong(), (s) => P.edit(s, 0, { channel: 1, row: 0 }, { kind: 'note', note: 62 }));
    expect(b.song.patterns[0].parts.chords.map((n) => n.note)).toEqual([62, 66, 69]);
    expect(only(b.paths, ['.patterns.0.parts.chords'])).toBe(true);
    const c = run(cellsSong(), (s) => P.edit(s, 0, { channel: 0, row: 4 }, { kind: 'note', note: 77 }));
    expect(c.paths).toEqual(['.patterns.0.channels.1A.4.note']);
  });
  it('type a note over a rest piece: a new note of that channel\'s home part there', () => {
    const s0 = partsSong({ drums: [{ row: 4, drum: 'snare' }] });
    s0.speed = 1;
    const pieces = core.partColumns.heard(s0, 0).pieces;
    const rest = pieces.find((p) => p.role === 'rest' && !pieces.some((q) => q.channel === p.channel && q.row === p.row && q.role !== 'rest'));
    expect(!!rest).toBe(true);
    const home = P.homePart(s0, 0, rest.channel);
    const { song, paths } = run(s0, (s) => P.edit(s, 0, { channel: rest.channel, row: rest.row }, { kind: 'note', note: 70 }));
    expect(song.patterns[0].parts[home].some((n) => n.row === rest.row && n.note === 70)).toBe(true);
    expect(only(paths, ['.patterns.0.parts.' + home])).toBe(true);
  });
  it('a rest (note off): the note sounding on the channel ends there; where none sounds nothing changes', () => {
    const a = run(partsSong(), (s) => P.edit(s, 0, { channel: 0, row: 10 }, { kind: 'off' }));
    expect(a.paths).toEqual(['.patterns.0.parts.tune.2.length']);
    expect(tune(a.song)[2].length).toBe(2);
    const b = run(partsSong(), (s) => P.edit(s, 0, { channel: 2, row: 6 }, { kind: 'off' }));
    expect(b.paths).toEqual([]);
    expect(b.r.notice).toBe('nothing-sounding');
    const c = run(cellsSong(), (s) => P.edit(s, 0, { channel: 0, row: 6 }, { kind: 'off' }));
    expect(c.song.patterns[0].channels['1A'][6]).toEqual({ note: 'off' });
  });
  it('delete on a head takes the note out; a chord whole, or one note of it; a drum hit', () => {
    const a = run(partsSong(), (s) => P.edit(s, 0, { channel: 0, row: 4 }, { kind: 'delete' }));
    expect(tune(a.song).map((n) => n.row)).toEqual([0, 8]);
    expect(only(a.paths, ['.patterns.0.parts.tune'])).toBe(true);
    const b = run(partsSong(), (s) => P.edit(s, 0, { channel: 1, row: 0 }, { kind: 'delete' }));
    expect(b.song.patterns[0].parts.chords).toEqual([]);
    const c = run(partsSong(), (s) => P.edit(s, 0, { channel: 1, row: 0 }, { kind: 'delete', note: 64 }));
    expect(c.song.patterns[0].parts.chords.map((n) => n.note)).toEqual([60, 67]);
    const s0 = partsSong({ drums: [{ row: 12, drum: 'kick', roll: 2 }] });
    const hit = core.partColumns.heard(s0, 0).pieces.find((p) => p.role === 'drum');
    const d = run(s0, (s) => P.edit(s, 0, { channel: hit.channel, row: 12 }, { kind: 'delete' }));
    expect(d.song.patterns[0].parts.drums).toEqual([]);
    expect(only(d.paths, ['.patterns.0.parts.drums'])).toBe(true);
    const e = run(cellsSong(), (s) => P.edit(s, 0, { channel: 0, row: 4 }, { kind: 'delete' }));
    expect(e.song.patterns[0].channels['1A'][4]).toBe(null);
  });
  it('delete on R-- (a written end leaving the channel silent): the note rings on to its part\'s next note', () => {
    const { song, paths } = run(partsSong(), (s) => P.edit(s, 0, { channel: 2, row: 4 }, { kind: 'delete' }));
    expect(paths).toEqual(['.patterns.0.parts.bass.0.length']);
    expect(song.patterns[0].parts.bass[0].length).toBe(8);
    const c = run(cellsSong(), (s) => P.edit(s, 0, { channel: 2, row: 4 }, { kind: 'delete' }));
    expect(c.song.patterns[0].channels['1C'][4]).toBe(null);
  });
  it('delete on an echo or a rest piece takes nothing out and says what it is', () => {
    const s0 = partsSong();
    s0.patterns[0].parts.tune[0].moves = { echo: true };
    s0.patterns[0].parts.bass = [];
    const echo = core.partColumns.heard(s0, 0).pieces.find((p) => p.role === 'echo');
    expect(!!echo).toBe(true);
    const { paths, r } = run(s0, (s) => P.edit(s, 0, { channel: echo.channel, row: echo.row }, { kind: 'delete' }));
    const startsThere = core.partColumns.heard(s0, 0).pieces.some((p) => p.channel === echo.channel && p.row === echo.row && p.role !== 'echo');
    expect(startsThere).toBe(false);
    expect(paths).toEqual([]);
    expect(r.notice).toBe('delete-echo');
  });
  it('hold and drag, change length: the note\'s length', () => {
    const a = run(partsSong(), (s) => P.edit(s, 0, { channel: 0, row: 8 }, { kind: 'length', rows: 3 }));
    expect(a.paths).toEqual(['.patterns.0.parts.tune.2.length']);
    const roll = run(partsSong(), (s) => core.partColumns.write(s, 0, { kind: 'length', channel: 0, row: 8, length: 5 }));
    expect(tune(roll.song)[2].length).toBe(5);
    const c = run(cellsSong(), (s) => P.edit(s, 0, { channel: 0, row: 4 }, { kind: 'length', rows: 3 }));
    expect(c.song.patterns[0].channels['1A'][7]).toEqual({ note: 'off' });
  });
  it('move: the note\'s step and pitch; onto another channel it becomes that channel\'s part\'s note', () => {
    const a = run(partsSong(), (s) => P.edit(s, 0, { channel: 0, row: 4 }, { kind: 'move', row: 5, note: 70 }));
    expect(tune(a.song)[1]).toEqual({ row: 5, length: 4, note: 70 });
    expect(only(a.paths, ['.patterns.0.parts.tune.1'])).toBe(true);
    const b = run(partsSong(), (s) => P.edit(s, 0, { channel: 0, row: 4 }, { kind: 'move', row: 4, channel: 2, note: 40 }));
    expect(b.r.becomes).toBe('bass');
    expect(holds(b.song.patterns[0].parts.bass, { row: 4, length: 4, note: 40 })).toBe(true);
    expect(tune(b.song).length).toBe(2);
    const roll = run(partsSong(), (s) => core.partColumns.write(s, 0, { kind: 'move', channel: 0, row: 4, to: { channel: 0, row: 6, note: 71 } }));
    expect(tune(roll.song)[1]).toEqual({ row: 6, length: 4, note: 71 });
    const c = run(cellsSong(), (s) => P.edit(s, 0, { channel: 0, row: 4 }, { kind: 'move', row: 6, note: 70 }));
    expect([c.song.patterns[0].channels['1A'][4], c.song.patterns[0].channels['1A'][6]]).toEqual([null, { note: 70 }]);
  });
  it('sound: a song instrument goes into the note\'s cells; a palette tone is its sound; a kit drum makes it a hit', () => {
    const a = run(partsSong(), (s) => P.edit(s, 0, { channel: 0, row: 4 }, { kind: 'sound', sample: 0 }));
    expect(tune(a.song)[1].cells).toEqual([Object.assign({ at: 0 }, inst(a.song, 0))]);
    expect(a.paths).toEqual(['.patterns.0.parts.tune.1.cells']);
    const s0 = partsSong();
    s0.palette = { name: '', sounds: [{ id: 'lead', name: 'Lead', kind: 'tone', sound: core.partSoundOf(s0, 'tune').sound }] };
    heldSong(s0);
    const b = run(s0, (s) => P.edit(s, 0, { channel: 0, row: 4 }, { kind: 'sound', sound: 'lead' }));
    expect(b.paths).toEqual(['.patterns.0.parts.tune.1.sound']);
    const c = run(partsSong(), (s) => P.edit(s, 0, { channel: 0, row: 4 }, { kind: 'sound', drum: 'snare' }));
    expect(c.song.patterns[0].parts.drums).toEqual([{ row: 4, drum: 'snare' }]);
    expect(tune(c.song).length).toBe(2);
    const d = run(cellsSong(), (s) => P.edit(s, 0, { channel: 0, row: 4 }, { kind: 'sound', sample: 0 }));
    expect(d.song.patterns[0].channels['1A'][4]).toEqual(Object.assign({ note: 74 }, inst(d.song, 0)));
  });
  it('volume: the note\'s loudness on its own step; on a later step its cells\' volume', () => {
    const a = run(partsSong(), (s) => P.edit(s, 0, { channel: 0, row: 4 }, { kind: 'volume', volume: 9 }));
    expect(a.paths).toEqual(['.patterns.0.parts.tune.1.loudness']);
    const b = run(partsSong(), (s) => P.edit(s, 0, { channel: 0, row: 10 }, { kind: 'volume', volume: 7 }));
    expect(tune(b.song)[2].cells).toEqual([{ at: 2, volume: 7 }]);
    const c = run(cellsSong(), (s) => P.edit(s, 0, { channel: 0, row: 4 }, { kind: 'volume', volume: 9 }));
    expect(c.song.patterns[0].channels['1A'][4].volume).toBe(9);
  });
  it('effect: a tone slide is the note\'s own field; any other effect goes into its cells; B is the tempo cell', () => {
    const a = run(partsSong(), (s) => P.edit(s, 0, { channel: 0, row: 4 }, { kind: 'effect', effects: [{ type: 'slide', delay: 1, step: 4 }] }));
    expect(a.paths).toEqual(['.patterns.0.parts.tune.1.toneSlide']);
    const b = run(partsSong(), (s) => P.edit(s, 0, { channel: 0, row: 4 }, { kind: 'effect', effects: [{ type: 'vibrato', frames: 1, depth: 20 }] }));
    expect(tune(b.song)[1].cells).toEqual([{ at: 0, effects: [{ type: 'vibrato', frames: 1, depth: 20 }] }]);
    // A second effect on a note with a slide: it goes into its cells; the slide stays the note's own (D0k, 16 December 2026).
    const s1 = partsSong();
    s1.patterns[0].parts.tune[1].toneSlide = { delay: 1, step: 4 };
    const c = run(s1, (s) => P.edit(s, 0, { channel: 0, row: 6 }, { kind: 'effect', effects: [{ type: 'vibrato', frames: 1, depth: 20 }] }));
    expect(tune(c.song)[1].cells).toEqual([{ at: 2, effects: [{ type: 'vibrato', frames: 1, depth: 20 }] }]);
    expect(tune(c.song)[1].toneSlide).toEqual({ delay: 1, step: 4 });
    expect(c.paths).toEqual(['.patterns.0.parts.tune.1.cells']);
    const d = run(partsSong(), (s) => P.edit(s, 0, { channel: 1, row: 4 }, { kind: 'effect', effects: [{ type: 'speed', frames: 4 }] }));
    expect(d.paths).toEqual(['.patterns.0.channels.1B.4']);
    const e = run(cellsSong(), (s) => P.edit(s, 0, { channel: 0, row: 4 }, { kind: 'effect', effects: [{ type: 'vibrato', frames: 1, depth: 20 }] }));
    expect(e.song.patterns[0].channels['1A'][4].effects).toEqual([{ type: 'vibrato', frames: 1, depth: 20 }]);
  });
  it('noise: the base noise of a note starting there; on a later step its cells\' noise', () => {
    const a = run(partsSong(), (s) => P.edit(s, 0, { channel: 0, row: 4 }, { kind: 'noise', noise: 5 }));
    expect(a.paths).toEqual(['.patterns.0.parts.tune.1.baseNoise']);
    const b = run(partsSong(), (s) => P.edit(s, 0, { channel: 0, row: 9 }, { kind: 'noise', noise: 6 }));
    expect(tune(b.song)[2].cells).toEqual([{ at: 1, noise: 6 }]);
    const c = run(cellsSong(), (s) => P.edit(s, 0, { channel: 0, row: 4 }, { kind: 'noise', noise: 5 }));
    expect(c.song.patterns[0].channels['1A'][4].noise).toBe(5);
  });
  it('envelope and ornament: the note takes them in its cells; an ornament on a chord opens the chord selector', () => {
    const a = run(partsSong(), (s) => P.edit(s, 0, { channel: 2, row: 8 }, { kind: 'envelope', envelope: { shape: 10, period: 300 } }));
    expect(a.song.patterns[0].parts.bass[1].cells).toEqual([{ at: 0, envelope: { shape: 10, period: 300 } }]);
    expect(a.paths).toEqual(['.patterns.0.parts.bass.1.cells']);
    const b = run(partsSong(), (s) => P.edit(s, 0, { channel: 0, row: 4 }, { kind: 'ornament', ornament: 1 }));
    expect(tune(b.song)[1].cells).toEqual([{ at: 0, ornament: 1 }]);
    const c = run(partsSong(), (s) => P.edit(s, 0, { channel: 1, row: 0 }, { kind: 'ornament', ornament: 1 }));
    expect(c.r.open).toBe('chord-selector');
    expect(c.paths).toEqual([]);
    const d = run(cellsSong(), (s) => P.edit(s, 0, { channel: 0, row: 4 }, { kind: 'envelope', envelope: { shape: 10, period: 300 } }));
    expect(d.song.patterns[0].channels['1A'][4].envelope).toEqual({ shape: 10, period: 300 });
  });
  it('the rolls add a note with its drawn length', () => {
    const a = run(partsSong(), (s) => core.partColumns.write(s, 0, { kind: 'add', channel: 2, row: 4, length: 2, note: 43 }));
    expect(holds(a.song.patterns[0].parts.bass, { row: 4, length: 2, note: 43 })).toBe(true);
    const c = run(cellsSong(), (s) => core.partColumns.write(s, 0, { kind: 'add', channel: 1, row: 8, length: 2, note: 62 }));
    expect([c.song.patterns[0].channels['1B'][8], c.song.patterns[0].channels['1B'][10]]).toEqual([{ note: 62 }, { note: 'off' }]);
  });
});

describe('the block operations (3.3)', () => {
  const sel = (r0, r1, c0, c1) => ({ rows: [r0, r1], channels: [c0, c1] });
  it('copy keeps the part notes the selection covers; paste puts each in its own part, replacing a note on the same step; magic paste keeps it', () => {
    const s0 = partsSong();
    const clip = P.copy(s0, 0, sel(4, 7, 0, 0));
    expect(clip.notes).toEqual([{ part: 'tune', channel: 0, note: { row: 0, length: 4, note: 74 } }]);
    const a = run(s0, (s) => P.paste(s, 0, { channel: 0, row: 8 }, clip));
    expect(tune(a.song).filter((n) => n.row === 8)).toEqual([{ row: 8, length: 4, note: 74 }]);
    expect(only(a.paths, ['.patterns.0.parts.tune'])).toBe(true);
    const b = run(s0, (s) => P.paste(s, 0, { channel: 0, row: 8 }, clip, { magic: true }));
    expect(b.paths).toEqual([]);
    // From a block of cells: each note to the home part of the channel it
    // lands on, with everything its cells give it (D0k, 16 December 2026:
    // tests/unit/core/part-note-keeps.test.js).
    const fromCells = P.copy(cellsSong(), 0, sel(0, 3, 2, 2));
    const c = run(s0, (s) => P.paste(s, 0, { channel: 2, row: 4 }, fromCells));
    expect(holds(c.song.patterns[0].parts.bass, { row: 4, length: 4, note: 36, cells: [Object.assign({ at: 0 }, inst(c.song, 0))] })).toBe(true);
    // Into a block of cells: the cells form, as today.
    const d = run(cellsSong(), (s) => P.paste(s, 0, { channel: 0, row: 8 }, P.copy(cellsSong(), 0, sel(0, 0, 0, 0))));
    expect(d.song.patterns[0].channels['1A'][8]).toEqual(Object.assign({ note: 72 }, inst(d.song, 0), { volume: 15 }));
  });
  it('insert and delete a row: on one channel its home part\'s notes move; on the whole row every part and the tempo cells', () => {
    const a = run(partsSong(), (s) => P.insertRow(s, 0, 4, 0));
    expect(tune(a.song).map((n) => [n.row, n.length])).toEqual([[0, 4], [5, 4], [9, 7]]);
    expect(only(a.paths, ['.patterns.0.parts.tune'])).toBe(true);
    const s0 = partsSong();
    s0.patterns[0].channels['1A'][6] = { effects: [{ type: 'speed', frames: 4 }] };
    const b = run(s0, (s) => P.deleteRow(s, 0, 4, null));
    expect(tune(b.song).map((n) => n.row)).toEqual([0, 7]);
    expect(b.song.patterns[0].channels['1A'][5]).toEqual({ effects: [{ type: 'speed', frames: 4 }] });
    const c = run(cellsSong(), (s) => P.insertRow(s, 0, 2, 0));
    expect(c.song.patterns[0].channels['1A'][5]).toEqual({ note: 74 });
  });
  it('transpose moves the part notes chosen (a block of cells: its cells)', () => {
    const a = run(partsSong(), (s) => P.transpose(s, 0, sel(0, 15, 0, 0), 2));
    expect(tune(a.song).map((n) => n.note)).toEqual([74, 76, 78]);
    expect(only(a.paths, ['.patterns.0.parts.tune'])).toBe(true);
    const c = run(cellsSong(), (s) => P.transpose(s, 0, sel(0, 15, 0, 0), 2));
    expect([c.song.patterns[0].channels['1A'][0].note, c.song.patterns[0].channels['1A'][4].note]).toEqual([74, 76]);
  });
  it('fade steps the loudness over the notes chosen', () => {
    const a = run(partsSong(), (s) => P.fade(s, 0, sel(0, 15, 0, 0), 15, 5));
    expect(tune(a.song).map((n) => n.loudness)).toEqual([15, 10, 5]);
    const c = run(cellsSong(), (s) => P.fade(s, 0, sel(0, 15, 0, 0), 15, 5));
    expect([c.song.patterns[0].channels['1A'][0].volume, c.song.patterns[0].channels['1A'][4].volume]).toEqual([15, 5]);
  });
  it('swap channels in a song of parts is the song\'s channel order: every block, said first', () => {
    const a = run(partsSong(), (s) => P.swapChannels(s, 0, 2, 0));
    expect(a.song.planner.channels).toEqual(['1C', '1B', '1A']);
    expect(a.r.everyBlock).toBe(true);
    expect(a.paths).toEqual(['.planner']);
    expect(P.homePart(a.song, 0, 2)).toBe('tune');
    const c = run(cellsSong(), (s) => P.swapChannels(s, 0, 2, 0));
    expect(c.song.patterns[0].channels['1C'][0].note).toBe(72);
  });
});

describe('nothing is refused for being the wrong kind of note (3.4)', () => {
  it('every field a cell holds is taken by a Tune, Bass and Chords note, and by a drum hit, leaving a song the checks accept', () => {
    const edits = [
      { kind: 'sound', sample: 0 }, { kind: 'volume', volume: 8 }, { kind: 'effect', effects: [{ type: 'vibrato', frames: 1, depth: 9 }, { type: 'slide', delay: 1, step: 2 }] },
      { kind: 'noise', noise: 3 }, { kind: 'envelope', envelope: { shape: 8, period: 99 } }, { kind: 'ornament', ornament: 1 }
    ];
    const s0 = partsSong({ drums: [{ row: 12, drum: 'kick' }] });
    const hit = core.partColumns.heard(s0, 0).pieces.find((p) => p.role === 'drum');
    for (const [channel, row] of [[0, 4], [2, 8], [1, 0], [hit.channel, 12]]) {
      for (const e of edits) {
        const r = run(s0, (s) => P.edit(s, 0, { channel, row }, e));
        if (!(e.kind === 'ornament' && channel === 1)) expect(r.paths.length > 0, channel + ' ' + e.kind).toBe(true);
      }
    }
  });
  it('a note taking cells keeps everything else it holds and gains only the field added (D0k, 16 December 2026)', () => {
    const s0 = partsSong();
    Object.assign(s0.patterns[0].parts.tune[1], { baseNoise: 4, onOff: { on: 2, off: 1 }, moves: { vibrato: true } });
    const { song, paths } = run(s0, (s) => P.edit(s, 0, { channel: 0, row: 4 }, { kind: 'ornament', ornament: 1 }));
    expect(tune(song)[1]).toEqual({ row: 4, length: 4, note: 74, baseNoise: 4, onOff: { on: 2, off: 1 }, moves: { vibrato: true }, cells: [{ at: 0, ornament: 1 }] });
    expect(paths).toEqual(['.patterns.0.parts.tune.1.cells']);
  });
});
