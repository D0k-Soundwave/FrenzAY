// SPDX-License-Identifier: GPL-3.0-or-later
// Imported songs in Simple view (docs/design/imported-songs.md): a song
// whose music is in channel cells is shown with one part for each channel
// that has notes, named by what it mostly plays, and Simple edits those
// cells directly: nothing is fitted again, so an unchanged song is the same
// song, and each edit changes only the cells it touches. REQ: BGN-001,
// EDT-020 (no re-fit), imported-songs.md sections 3, 4 and 7.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const fs = require('node:fs');
const path = require('node:path');

const App = load('src/formats/pt3.js');
load('src/core/channel-parts.js');
const core = App.core;
const cp = core.channelParts;

const ROOT = path.join(__dirname, '..', '..', '..');
const pt3 = (name) => App.formats.importPT3(fs.readFileSync(path.join(ROOT, 'tests/golden/pt3', name))).song;
const copy = (v) => JSON.parse(JSON.stringify(v));
const cellNotes = (list) => list.filter((c) => c && typeof c.note === 'number').length;
const frames = (song) => Array.from(core.renderRegisterFrames(song), (f) => Array.from(f).join(','));
// The rows of channel `ch` of pattern `p` whose cells differ between two songs.
function changedRows(a, b, p, ch) {
  const out = [];
  App.core.positionCells(a.patterns[p])[ch].forEach((cell, r) => { if (JSON.stringify(cell) !== JSON.stringify(App.core.positionCells(b.patterns[p])[ch][r])) out.push(r); });
  return out;
}
// A small song of channel cells: speed 1, 16 rows, notes on A and B.
function small(cellsA, cellsB) {
  const song = core.createSong({ rows: 16, speed: 1 });
  Object.entries(cellsA || {}).forEach(([r, c]) => { song.patterns[0].channels['1A'][Number(r)] = c; });
  Object.entries(cellsB || {}).forEach(([r, c]) => { song.patterns[0].channels['1B'][Number(r)] = c; });
  return song;
}

describe('which songs Simple shows as channel parts', () => {
  it('a tracker song is a channel song; a new song and a song with part notes are not', () => {
    expect(cp.isCellSong(pt3('summer.pt3'))).toBe(true);
    expect(cp.isCellSong(core.createSong())).toBe(false);
    const simple = core.createSong();
    simple.patterns[0].parts = { tune: [{ row: 0, length: 2, note: 60 }] };
    expect(cp.isCellSong(simple)).toBe(false);
  });
  it('every tracker test song is a channel song', () => {
    fs.readdirSync(path.join(ROOT, 'tests/golden/pt3')).filter((f) => f.endsWith('.pt3')).forEach((f) => {
      expect(cp.isCellSong(pt3(f))).toBe(true);
    });
  });
});

describe('the parts of a channel song (section 3)', () => {
  it('one part for each channel with notes, named by what it mostly plays, the bigger share first', () => {
    const list = cp.partList(pt3('summer.pt3'));
    expect(list.map((p) => p.key)).toEqual(['ch0', 'ch1', 'ch2']);
    // Channel A: 462 drum hits and 270 bass notes; B and C play the tune with
    // ornaments that jump octaves, which are not chords, so both are Lead.
    expect(list.map((p) => [p.roles, p.number])).toEqual([[['drums', 'bass'], null], [['lead'], 1], [['lead'], 2]]);
  });
  it('a channel of chord ornaments is Chords', () => {
    const song = small({ 0: { sample: 0, ornament: 1, note: 60 }, 4: { note: 62 } });
    song.ornaments.push({ name: '', loop: 0, steps: [0, 4, 7] });
    expect(cp.partList(song)[0].roles).toEqual(['chords']);
  });
  it('a channel with no notes has no part', () => {
    const song = small({ 0: { sample: 0, note: 60 } });
    expect(cp.partList(song).map((p) => p.key)).toEqual(['ch0']);
  });
  it('two parts that would get the same name are numbered', () => {
    const song = small({ 0: { sample: 0, note: 72 } }, { 0: { sample: 0, note: 76 } });
    const list = cp.partList(song);
    expect(list.map((p) => [p.roles, p.number])).toEqual([[['lead'], 1], [['lead'], 2]]);
  });
});

describe('the roll reads every note of the block (section 4.1)', () => {
  it('every note of every block is on its part, lasting to the next note, note off or the end', () => {
    const song = pt3('summer.pt3');
    song.patterns.forEach((p, pi) => {
      const parts = cp.notesOf(song, pi);
      App.core.positionCells(p).forEach((list, ch) => {
        if (!parts['ch' + ch]) { expect(cellNotes(list)).toBe(0); return; }
        expect(parts['ch' + ch].length).toBe(cellNotes(list));
      });
    });
    const first = cp.notesOf(song, 0);
    expect(first.ch0.length).toBe(64);
    expect(first.ch1.length).toBe(32);
    expect(first.ch2.length).toBe(23);
    expect(first.ch1[0]).toMatchObject({ row: 0, length: 2 });
  });
  it('drum hits are marked with their drum; the bass and the tune are not', () => {
    const parts = cp.notesOf(pt3('summer.pt3'), 0);
    expect(parts.ch0[0].drum).toBe('kick');
    expect(parts.ch0[1].drum).toBe('hat');
    expect(parts.ch0[2].drum).toBe(null);
    expect(parts.ch2.every((n) => n.drum === null)).toBe(true);
    const hits = parts.ch0.filter((n) => n.drum).length;
    expect([hits, parts.ch0.length - hits]).toEqual([42, 22]);
  });
  it('a note off ends a note', () => {
    const parts = cp.notesOf(small({ 2: { note: 60 }, 5: { note: 'off' }, 9: { note: 62 } }), 0);
    expect(parts.ch0.map((n) => [n.row, n.length])).toEqual([[2, 3], [9, 7]]);
  });
});

describe('Simple edits the cells directly (sections 4.3 and 7)', () => {
  it('writing back the parts unchanged changes nothing', () => {
    const song = pt3('summer.pt3');
    const before = copy(song);
    song.patterns.forEach((p, pi) => { expect(cp.apply(song, pi, cp.notesOf(song, pi)).ok).toBe(true); });
    expect(song).toEqual(before);
  });
  it('moving a note moves its cell and keeps the note before it the length it was', () => {
    const song = pt3('summer.pt3');
    const before = copy(song);
    const parts = cp.notesOf(song, 0);
    const n = parts.ch2.find((x) => x.row === 4);
    n.row = 5; n.note += 2;
    expect(cp.apply(song, 0, parts).ok).toBe(true);
    expect(changedRows(before, song, 0, 2)).toEqual([4, 5]);
    expect(song.patterns[0].channels['1C'][5].note).toBe(before.patterns[0].channels['1C'][4].note + 2);
    expect(song.patterns[0].channels['1C'][4]).toEqual({ note: 'off' });
    const after = cp.notesOf(song, 0).ch2;
    expect(after[0]).toMatchObject({ row: 0, length: 4 });
    expect(changedRows(before, song, 0, 0)).toEqual([]);
    expect(changedRows(before, song, 0, 1)).toEqual([]);
  });
  it('a note added inside the block does not silence the other notes', () => {
    const song = pt3('summer.pt3');
    const before = copy(song);
    const parts = cp.notesOf(song, 0);
    parts.ch2.push({ row: 2, length: 1, note: 72 });
    expect(cp.apply(song, 0, parts).ok).toBe(true);
    expect(changedRows(before, song, 0, 2)).toEqual([2, 3]);
    expect(song.patterns[0].channels['1C'][2]).toEqual({ note: 72 });
    expect(cp.notesOf(song, 0).ch2.length).toBe(24);
    // Channels A and B play exactly as before, frame by frame.
    const a = frames(before), b = frames(song);
    expect(a.length).toBe(b.length);
    const toneA = (f) => f.split(',').slice(0, 4).join(',') + '|' + f.split(',')[8] + ',' + f.split(',')[9];
    expect(b.map(toneA)).toEqual(a.map(toneA));
  });
  it('deleting a note keeps the next note its sound', () => {
    const song = small({ 0: { sample: 1, volume: 12, note: 60 }, 4: { note: 62 }, 8: { note: 64 } });
    song.samples.push(copy(song.samples[0]));
    const parts = cp.notesOf(song, 0);
    parts.ch0.splice(0, 1);
    expect(cp.apply(song, 0, parts).ok).toBe(true);
    const ch = song.patterns[0].channels['1A'];
    expect(ch[0]).toBe(null);
    expect(ch[4]).toEqual({ note: 62, sample: 1, volume: 12 });
  });
  it('deleting a note that cut the one before it leaves a note off there', () => {
    const song = small({ 0: { note: 60 }, 4: { note: 62 }, 8: { note: 64 } });
    const parts = cp.notesOf(song, 0);
    parts.ch0.splice(1, 1);
    cp.apply(song, 0, parts);
    expect(song.patterns[0].channels['1A'][4]).toEqual({ note: 'off' });
    expect(cp.notesOf(song, 0).ch0.map((n) => [n.row, n.length])).toEqual([[0, 4], [8, 8]]);
  });
  it('a shorter note gets a note off; a longer one loses it and never runs past the next note', () => {
    const song = small({ 0: { note: 60 }, 8: { note: 64 } });
    let parts = cp.notesOf(song, 0);
    parts.ch0[0].length = 3;
    cp.apply(song, 0, parts);
    expect(song.patterns[0].channels['1A'][3]).toEqual({ note: 'off' });
    parts = cp.notesOf(song, 0);
    parts.ch0[0].length = 12;
    cp.apply(song, 0, parts);
    expect(song.patterns[0].channels['1A'][3]).toBe(null);
    expect(cp.notesOf(song, 0).ch0.map((n) => [n.row, n.length])).toEqual([[0, 8], [8, 8]]);
  });
  it('a tempo change on a moved note stays on its step', () => {
    const song = small({ 0: { note: 60, effects: [{ type: 'speed', frames: 4 }] }, 8: { note: 64 } });
    const parts = cp.notesOf(song, 0);
    parts.ch0[0].row = 2;
    cp.apply(song, 0, parts);
    expect(song.patterns[0].channels['1A'][0]).toEqual({ effects: [{ type: 'speed', frames: 4 }] });
    expect(song.patterns[0].channels['1A'][2]).toEqual({ note: 60 });
  });
  it('one note at a time on a part: a second note on a taken step is refused and the parts free there are named', () => {
    const song = pt3('summer.pt3');
    const before = copy(song);
    const parts = cp.notesOf(song, 0);
    parts.ch0.push({ row: 5, length: 2, note: 69 });
    const r = cp.apply(song, 0, parts);
    expect(r.ok).toBe(false);
    expect(r.why).toBe('taken');
    expect(r.free).toEqual(['ch1', 'ch2']);
    expect(song).toEqual(before);
    expect(cp.freeAt(song, 0, 5, 'ch0')).toEqual(['ch1', 'ch2']);
    expect(cp.freeAt(song, 0, 4, 'ch0')).toEqual([]);
  });
});

describe('effects on notes (section 4.2)', () => {
  it('names a note effect in plain words and takes it off, leaving a tempo change', () => {
    const song = small({
      0: { note: 60, effects: [{ type: 'slide', delay: 1, step: 4 }, { type: 'speed', frames: 3 }] },
      4: { note: 62, effects: [{ type: 'slide', delay: 1, step: -4 }] },
      8: { note: 64, effects: [{ type: 'portamento', delay: 1, step: 8 }] },
      12: { note: 65, effects: [{ type: 'vibrato', frames: 2, depth: 3 }] }
    });
    const parts = cp.notesOf(song, 0);
    expect(parts.ch0.map((n) => n.effect)).toEqual(['slides-down', 'slides-up', 'glides', 'wobbles']);
    cp.takeOffEffect(song, 0, 'ch0', 0);
    expect(song.patterns[0].channels['1A'][0]).toEqual({ note: 60, effects: [{ type: 'speed', frames: 3 }] });
    cp.takeOffEffect(song, 0, 'ch0', 1);
    expect(song.patterns[0].channels['1A'][4]).toEqual({ note: 62 });
  });
});

describe('the song own sounds (section 5.2)', () => {
  it('each sample and ornament pair played is one sound, under a category, with the part that plays it most', () => {
    const sounds = cp.soundsOf(pt3('summer.pt3'));
    expect(sounds.length > 10).toBe(true);
    sounds.forEach((s) => {
      expect(['drums', 'bass', 'chords', 'lead']).toContain(s.category);
      expect(s.count > 0).toBe(true);
      expect(/^ch\d$/.test(s.part)).toBe(true);
    });
    const kick = sounds.find((s) => s.sample === 0 && s.ornament === 0);
    expect(kick.category).toBe('drums');
    expect(kick.drum).toBe('kick');
    // numbered within their category, in the order they are first heard
    const leads = sounds.filter((s) => s.category === 'lead').map((s) => s.number);
    expect(leads).toEqual(leads.map((_, i) => i + 1));
  });
});

// Ruling of 6 December 2026: a key that was never read is shown as not set,
// never a made-up one. A PT3 or STC file holds no key, so its import marks the
// key unknown; the mark goes with the song's file until a key is chosen.
describe('an imported song whose file holds no key', () => {
  it('a PT3 import marks its key unknown', () => {
    expect(pt3('summer.pt3').keyUnknown).toBe(true);
  });
  it('a new song knows its key', () => {
    expect(core.createSong().keyUnknown).toBe(undefined);
  });
});

// The Pro roll edits one column of a block as notes over its cells (interaction.md 1.2 and 1.3):
// a channel or the virtual channel. A moved note carries its sound, volume and effects;
// a copy plays the same; two notes never start on one row of a column.
describe('one column of a block as notes (the Pro roll)', () => {
  load('src/core/virtual.js');
  it('reads a channel\'s notes with what each is made with', () => {
    const song = small({ 0: { note: 60, sample: 1, volume: 12 }, 4: { note: 62, effects: [{ type: 'vibrato', speed: 2, depth: 3 }] }, 6: { note: 'off' } });
    const notes = cp.columnNotes(song, song.patterns[0], 0);
    expect(notes.map((n) => [n.row, n.length, n.note])).toEqual([[0, 4, 60], [4, 2, 62]]);
    expect(notes[1].own.sample).toBe(1);
    expect(notes[1].own.volume).toBe(12);
    expect(notes[1].own.effects[0].type).toBe('vibrato');
  });
  it('a moved note keeps its cell\'s sound, volume and effect and leaves an empty cell behind', () => {
    const song = small({ 0: { note: 60, sample: 1, volume: 12, effects: [{ type: 'vibrato', speed: 2, depth: 3 }] }, 2: { note: 'off' } });
    const p = song.patterns[0];
    const notes = cp.columnNotes(song, p, 0);
    notes[0].row = 8; notes[0].note = 64;
    expect(cp.writeColumn(song, p, 0, notes)).toBe(true);
    expect(p.channels['1A'][0]).toBe(null);
    expect(p.channels['1A'][8]).toEqual({ note: 64, sample: 1, volume: 12, effects: [{ type: 'vibrato', speed: 2, depth: 3 }] });
    expect(p.channels['1A'][10]).toEqual({ note: 'off' });
  });
  it('a copy plays with the sound of the note it copies, even where the channel carried it', () => {
    const song = small({ 0: { note: 60, sample: 2, volume: 9 }, 2: { note: 62 }, 3: { note: 'off' } });
    const p = song.patterns[0];
    const notes = cp.columnNotes(song, p, 0);
    const copyNote = { row: 12, length: 1, note: notes[1].note, own: notes[1].own };
    expect(cp.writeColumn(song, p, 0, notes.concat([copyNote]))).toBe(true);
    expect(p.channels['1A'][12].sample).toBe(2);
    expect(p.channels['1A'][12].volume).toBe(9);
    expect(p.channels['1A'][13]).toEqual({ note: 'off' });
  });
  it('two notes on one row of a column are refused and nothing changes', () => {
    const song = small({ 0: { note: 60 }, 4: { note: 62 } });
    const before = copy(song.patterns[0]);
    const notes = cp.columnNotes(song, song.patterns[0], 0);
    notes[1].row = 0;
    expect(cp.writeColumn(song, song.patterns[0], 0, notes)).toBe(false);
    expect(song.patterns[0]).toEqual(before);
  });
  it('a shorter note writes an off; a longer one takes its off away', () => {
    const song = small({ 0: { note: 60 }, 4: { note: 'off' } });
    const p = song.patterns[0];
    const notes = cp.columnNotes(song, p, 0);
    notes[0].length = 2;
    cp.writeColumn(song, p, 0, notes);
    expect(p.channels['1A'][2]).toEqual({ note: 'off' });
    expect(p.channels['1A'][4]).toBe(null);
    const again = cp.columnNotes(song, p, 0);
    again[0].length = 6;
    cp.writeColumn(song, p, 0, again);
    expect(p.channels['1A'][2]).toBe(null);
    expect(p.channels['1A'][6]).toEqual({ note: 'off' });
  });
  it('writes the virtual channel, making the column when it has none and dropping it when emptied', () => {
    const song = small({});
    const p = song.patterns[0];
    expect(cp.columnNotes(song, p, 'virtual')).toEqual([]);
    expect(cp.writeColumn(song, p, 'virtual', [{ row: 4, length: 2, note: 67, pick: true, sample: 1 }])).toBe(true);
    expect(p.channels.v1.length).toBe(16);
    expect(p.channels.v1[4]).toEqual({ note: 67, sample: 1 });
    expect(p.channels.v1[6]).toEqual({ note: 'off' });
    expect(cp.writeColumn(song, p, 'virtual', [])).toBe(true);
    expect(p.channels.v1).toBe(undefined);
  });
});
