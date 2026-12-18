// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-026, UIX-027, VCH-010. Every display edits every song, build job 1
// (docs/design/every-view.md 1.2 and 2.1): the planner says where each sound
// came from (`sources`), core.blockPlanWritten maps its lists back to what is
// written, core.partColumns.heard cuts each channel into heard pieces, and
// core.blockKind and core.songKind say what plays a block and what an empty
// block takes. Checked on every block with parts of every test song and
// starter, and on small songs built for each case.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const G = require('../../helpers/plan-guard.js');

const App = G.app();
const core = App.core;
const PC = core.partColumns;
const songs = G.songs();

function songWith(parts, extra) {
  const s = core.createSong({ rows: 32 });
  s.speed = 6;
  s.patterns[0].parts = parts;
  Object.assign(s, extra || {});
  return s;
}
const blocksWithParts = (song) => song.patterns.map((p, i) => i).filter((i) => core.hasPartNotes(song.patterns[i]));
const planOf = (song, i) => App.allocator.plan(core.blockPlan(song, i, core.songPace(song)));
const brief = (p) => p.channel + ' ' + p.from + '-' + p.to + ' ' + p.key + ' ' + p.role;

describe('the planner names the written thing heard on every channel of every frame', () => {
  it('a source exactly where a part is heard, on every block of the test songs', () => {
    for (const [id, song] of songs) {
      for (const i of blocksWithParts(song)) {
        const r = planOf(song, i);
        expect(r.sources.length, id).toBe(r.frames.length);
        r.lanes.forEach((lane, f) => lane.forEach((l, c) => {
          if ((l === null) !== (r.sources[f][c] === null)) throw new Error(`${id} block ${i} frame ${f} channel ${c}: lane ${l}, source ${r.sources[f][c]}`);
        }));
      }
    }
  });
  it('a part moved to another channel (EDT-028) names its source on that channel', () => {
    const r = App.allocator.plan(core.blockPlan(songWith({ tune: [{ row: 0, length: 4, note: 72 }] }, { planner: { channels: ['1C', '1A', '1B'] } }), 0, 6));
    expect(r.sources[0]).toEqual([null, null, 'tune:0']);
    expect(r.lanes[0]).toEqual([null, null, 'tune']);
  });
  it('the written map leaves the planner\'s input as it was', () => {
    for (const [id, song] of songs) {
      for (const i of blocksWithParts(song)) {
        const pace = core.songPace(song);
        expect(JSON.stringify(core.blockPlanWritten(song, i, pace).input), id + ' block ' + i).toBe(JSON.stringify(core.blockPlan(song, i, pace)));
      }
    }
  });
});

describe('the heard pieces of a block of parts', () => {
  it('every heard frame of every channel lies in exactly one piece per written thing heard there, and nothing else is in a piece', () => {
    for (const [id, song] of songs) {
      for (const i of blocksWithParts(song)) {
        const h = PC.heard(song, i);
        const cover = h.sources.map(() => [[], [], []]);
        h.pieces.filter((p) => p.heard).forEach((p) => { for (let f = p.from; f < p.to; f++) cover[f][p.channel].push(p.key); });
        h.sources.forEach((row, f) => row.forEach((s, c) => {
          const want = s === null ? [] : s.split('+').sort();
          const got = cover[f][c].slice().sort();
          if (JSON.stringify(want) !== JSON.stringify(got)) throw new Error(`${id} block ${i} frame ${f} channel ${c}: heard ${want}, pieces ${got}`);
        }));
      }
    }
  });
  it('every written Tune, Bass and Chords note heard has exactly one head, at its first heard frame', () => {
    for (const [id, song] of songs) {
      for (const i of blocksWithParts(song)) {
        const heard = PC.heard(song, i).pieces.filter((p) => p.heard && /^(tune|bass|chords):/.test(p.key));
        const byKey = {};
        heard.forEach((p) => { (byKey[p.key] = byKey[p.key] || []).push(p); });
        Object.keys(byKey).forEach((k) => {
          const heads = byKey[k].filter((p) => p.role === 'head');
          if (heads.length !== 1) throw new Error(`${id} block ${i} ${k}: ${heads.length} heads`);
          const first = Math.min(...byKey[k].map((p) => p.from));
          expect(heads[0].from, k).toBe(first);
        });
      }
    }
  });
  it('every written note and hit named is one the block holds', () => {
    for (const [id, song] of songs) {
      for (const i of blocksWithParts(song)) {
        const parts = song.patterns[i].parts;
        PC.heard(song, i).pieces.forEach((p) => {
          const src = p.source.of || p.source;
          if (src.part === 'chords') expect(src.indexes.every((x) => parts.chords[x].row === src.row), id).toBe(true);
          else expect(!!parts[src.part][src.index], id + ' ' + p.key).toBe(true);
        });
      }
    }
  });
  it('rows and pitches: a piece starts in the step its first frame is in', () => {
    const s = songWith({ tune: [{ row: 2, length: 3, note: 72 }] });
    const p = PC.heard(s, 0).pieces[0];
    expect([p.channel, p.from, p.row, p.note, p.key, p.role]).toEqual([0, 12, 2, 72, 'tune:0', 'head']);
    expect(p.source).toEqual({ part: 'tune', index: 0 });
  });
  it('a drum\'s turn: the chord, then the drum, then the rest of the chord on its channel', () => {
    const s = songWith({ chords: [{ row: 0, length: 8, note: 60 }, { row: 0, length: 8, note: 64 }], drums: [{ row: 2, drum: 'snare' }] });
    const list = PC.heard(s, 0).pieces.filter((p) => p.channel === 1 && p.heard).map(brief);
    expect(list).toEqual(['1 0-12 chords:0 head', '1 12-14 drums:0 drum', '1 14-64 chords:0 rest']);
    const drum = PC.heard(s, 0).pieces.find((p) => p.role === 'drum');
    expect(drum.source).toEqual({ part: 'drums', index: 0, roll: false });
    expect(drum.note).toBe(null);
    expect(drum.cut > 0).toBe(true);
  });
  it('the demo song: a drum takes the Chords channel first and the chord is heard from the end of the drum on the same channel', () => {
    const song = songs[0][1];
    const any = blocksWithParts(song).some((i) => {
      const list = PC.heard(song, i).pieces.filter((p) => p.heard);
      return list.some((p) => p.key.startsWith('chords:') && list.some((d) => d.role === 'drum' && d.channel === p.channel && d.to === p.from));
    });
    expect(any).toBe(true);
  });
  it('a hop: the note\'s first piece is its head, the piece on the other channel a rest', () => {
    const input = { parts: { tune: { notes: [{ note: 72, on: 0, off: 10 }] } } };
    const r = { frames: new Array(10).fill(0), sources: [], voices: [] };
    for (let f = 0; f < 10; f++) {
      r.sources.push(f < 6 ? ['tune:0', null, null] : [null, null, 'tune:0']);
      r.voices.push(f < 6 ? [{ age: f, note: 72 }, null, null] : [null, null, { age: f, note: 72 }]);
    }
    const out = PC.piecesOf(r, input, { tune: [0] }, [0, 5, 10]).pieces;
    expect(out.map(brief)).toEqual(['0 0-6 tune:0 head', '2 6-10 tune:0 rest']);
    expect(out.map((p) => [p.row, p.rowEnd])).toEqual([[0, 2], [1, 2]]);
  });
  it('an echo names the note it echoes', () => {
    const s = songWith({ tune: [{ row: 0, length: 2, note: 72, moves: { echo: true } }, { row: 8, length: 2, note: 74 }] });
    const e = PC.heard(s, 0).pieces.find((p) => p.role === 'echo');
    expect(e.key).toBe('echo:tune:0');
    expect(e.source).toEqual({ part: 'echo', of: { part: 'tune', index: 0 } });
    expect(e.note).toBe(72);
  });
  it('a chord\'s echo names the chord', () => {
    const s = songWith({ chords: [{ row: 0, length: 2, note: 60, moves: { echo: true } }, { row: 0, length: 2, note: 67 }] });
    const e = PC.heard(s, 0).pieces.find((p) => p.role === 'echo');
    expect(e.key).toBe('echo:chords:0');
    expect(e.source).toEqual({ part: 'echo', of: { part: 'chords', row: 0, indexes: [0, 1] } });
  });
  it('a counter note names itself', () => {
    const s = songWith({ tune: [{ row: 0, length: 2, note: 72 }], counter: [{ row: 12, length: 2, note: 79 }, { row: 4, length: 2, note: 76 }] },
      { planner: { partWays: { tune: { counterInGaps: true } } } });
    const c = PC.heard(s, 0).pieces.filter((p) => p.role === 'counter');
    expect(c.map((p) => p.key)).toEqual(['counter:1', 'counter:0']);
    expect(c[0].source).toEqual({ part: 'counter', index: 1 });
  });
  it('a Thicken layer names the note it thickens, on another channel than the note', () => {
    const found = [];
    for (const [, song] of songs) {
      for (const i of blocksWithParts(song)) {
        PC.heard(song, i).pieces.filter((p) => p.role === 'thicken').forEach((p) => found.push([p, PC.heard(song, i)]));
      }
    }
    expect(found.length > 0).toBe(true);
    found.forEach(([p, h]) => {
      expect(p.key).toBe('thicken:' + (p.source.of.part === 'chords' ? 'chords:' + p.source.of.row : p.source.of.part + ':' + p.source.of.index));
      const own = h.sources[p.from].findIndex((s) => s !== null && s.split('+').indexOf(p.key.slice('thicken:'.length)) !== -1);
      expect(own !== -1 && own !== p.channel, p.key).toBe(true);
    });
  });
  it('the buzz voice: the Bass and the chord are each heard on the one channel, each naming the other', () => {
    const s = songWith({ chords: [{ row: 0, length: 8, note: 60 }, { row: 0, length: 8, note: 64 }], bass: [{ row: 0, length: 8, note: 36 }] },
      { planner: { ways: { buzzVoice: true } } });
    const heard = PC.heard(s, 0).pieces.filter((p) => p.heard);
    const bass = heard.find((p) => p.key === 'bass:0');
    const chord = heard.find((p) => p.key === 'chords:0');
    expect([bass.role, bass.channel, bass.with]).toEqual(['head', 1, ['chords:0']]);
    expect([chord.role, chord.channel, chord.with]).toEqual(['head', 1, ['bass:0']]);
  });
  it('hiss on top: the hi-hat is heard on the Bass\'s channel, both named', () => {
    const s = songWith({ tune: [{ row: 0, length: 8, note: 72 }], chords: [{ row: 0, length: 8, note: 60 }], bass: [{ row: 0, length: 8, note: 36 }], drums: [{ row: 2, drum: 'hat' }] },
      { planner: { ways: { hissOnBass: true } } });
    const heard = PC.heard(s, 0).pieces.filter((p) => p.heard);
    const hat = heard.find((p) => p.role === 'drum');
    expect([hat.channel, hat.with]).toEqual([2, ['bass:0']]);
    expect(heard.find((p) => p.key === 'bass:0').with).toEqual(['drums:0']);
  });
  it('a roll\'s quick hits name the hit they belong to', () => {
    const s = songWith({ drums: [{ row: 0, drum: 'snare', roll: 3 }] });
    const drums = PC.heard(s, 0).pieces.filter((p) => p.role === 'drum');
    expect(drums.length > 1).toBe(true);
    drums.forEach((p) => expect(p.key).toBe('drums:0'));
    expect(drums.some((p) => p.source.roll === true)).toBe(true);
  });
  it('chord notes the Tune holds, or the chord has twice, are shared pieces: drawn, never heard', () => {
    let count = 0;
    for (const [id, song] of songs) {
      for (const i of blocksWithParts(song)) {
        PC.heard(song, i).pieces.filter((p) => p.shared).forEach((p) => {
          count++;
          expect([p.role, p.heard, p.key.startsWith('chords:'), ['tune', 'bass', 'chords'].indexOf(p.by) !== -1], id).toEqual(['shared', false, true, true]);
          expect(song.patterns[i].parts.chords.some((n) => n.row === p.source.row && n.note % 12 === p.note % 12), id).toBe(true);
        });
      }
    }
    expect(count > 0).toBe(true);
    const merged = PC.heard(songWith({ chords: [{ row: 0, length: 4, note: 60 }, { row: 0, length: 4, note: 72 }, { row: 0, length: 4, note: 64 }] }), 0)
      .pieces.filter((p) => p.shared && p.by === 'chords');
    expect(merged.map((p) => [p.note, p.channel, p.from])).toEqual([[72, 1, 0]]);
  });
  it('is kept by the block\'s mark, and worked out again when the block changes', () => {
    const s = songWith({ tune: [{ row: 0, length: 4, note: 72 }] });
    const a = PC.heard(s, 0);
    expect(PC.heard(s, 0)).toBe(a);
    s.patterns[0].parts = { tune: [{ row: 0, length: 4, note: 74 }] };
    const b = PC.heard(s, 0);
    expect(b === a).toBe(false);
    expect(b.pieces[0].note).toBe(74);
  });
  it('a block of cells or an empty block has no pieces', () => {
    const s = core.createSong({ rows: 16 });
    expect(PC.heard(s, 0).kind).toBe('empty');
    expect(PC.heard(s, 0).pieces).toEqual([]);
    s.patterns[0].channels['1A'][0] = { note: 60, sample: 0, volume: 15 };
    expect(PC.heard(s, 0).kind).toBe('cells');
    expect(PC.heard(s, 0).pieces).toEqual([]);
  });
});

describe('the kind of a block and of a song', () => {
  function mixed() {
    const s = core.createSong({ rows: 16 });
    s.patterns.push(JSON.parse(JSON.stringify(s.patterns[0])), JSON.parse(JSON.stringify(s.patterns[0])));
    s.patterns[0].parts = { tune: [{ row: 0, length: 4, note: 72 }] };
    s.patterns[1].channels['1B'][3] = { note: 60, sample: 0 };
    return s;
  }
  it('parts, cells, empty, block by block', () => {
    const s = mixed();
    expect([0, 1, 2].map((i) => core.blockKind(s, i))).toEqual(['parts', 'cells', 'empty']);
    expect(core.blockKind(s, 9)).toBe('empty');
  });
  it('part notes decide over cells; a note off alone is no note; an extra column or the virtual channel holds notes too', () => {
    const s = mixed();
    s.patterns[0].channels['1A'][0] = { note: 62, sample: 0 };
    expect(core.blockKind(s, 0)).toBe('parts');
    s.patterns[2].channels['1A'][0] = { note: 'off' };
    expect(core.blockKind(s, 2)).toBe('empty');
    s.patterns[2].channels.v1 = new Array(16).fill(null);
    s.patterns[2].channels.v1[5] = { note: 64, sample: 0 };
    expect(core.blockKind(s, 2)).toBe('cells');
    s.patterns[2].channels.v1 = undefined;
    s.patterns[2].extra = { '1A': [new Array(16).fill(null)], '1B': [], '1C': [] };
    s.patterns[2].extra['1A'][0][1] = { note: 64, sample: 0 };
    expect(core.blockKind(s, 2)).toBe('cells');
  });
  it('a song: parts where any block has parts, else cells where any has a cell note, else the kind it was started as', () => {
    const s = mixed();
    expect(core.songKind(s)).toBe('parts');
    s.patterns[0].parts = {};
    expect(core.songKind(s)).toBe('cells');
    const empty = core.createSong({ rows: 16 });
    expect(core.songKind(empty)).toBe('parts');
    empty.kind = 'cells';
    expect(core.songKind(empty)).toBe('cells');
    empty.patterns[0].parts = { bass: [{ row: 0, length: 2, note: 40 }] };
    expect(core.songKind(empty)).toBe('parts');
  });
  it('the song checks take a kind of parts or cells, or none, and refuse anything else', () => {
    const s = core.createSong({ rows: 16 });
    expect(core.validateSong(s).ok).toBe(true);
    s.kind = 'cells';
    expect(core.validateSong(s).ok).toBe(true);
    s.kind = 'parts';
    expect(core.validateSong(s).ok).toBe(true);
    s.kind = 'tracker';
    expect(core.validateSong(s).errors).toEqual(['kind: must be parts or cells']);
  });
  it('the test songs: every block of a song made in Simple is parts or empty; every PT3 file is cells', () => {
    for (const [id, song] of songs) {
      const kinds = song.patterns.map((p, i) => core.blockKind(song, i));
      if (id.startsWith('pt3 ')) {
        expect(kinds.every((k) => k !== 'parts'), id).toBe(true);
        expect(core.songKind(song), id).toBe('cells');
      } else if (kinds.some((k) => k === 'parts')) expect(core.songKind(song), id).toBe('parts');
    }
  });
});
