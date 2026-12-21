// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-015, BGN-022. The Pro lessons' checks (ui/lesson-checks.js;
// docs/design/lessons.md sections 8 and 9), each on the Pro lesson song:
// not done at the step's start, done after the change, and back down on
// Undo (the song as it was). The tracker: cells changed in a channel, an
// instrument changed, a volume changed, a vibrato effect, more
// virtual-channel notes, more places in the order then Play, a .tap saved
// from Export. The Timeline: a clip moved, a block copied, the loop
// changed, a block that plays more times, a track muted, both layouts
// seen, a WAV saved with two times through the loop. Both Pro lessons'
// steps come from the data.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/lessons-model.js');
load('src/ui/song-model.js');
const M = App.ui.lessonsModel;
const C = App.ui.lessonChecks;
const core = App.core;
const SM = App.ui.songModel;
const copy = (v) => JSON.parse(JSON.stringify(v));
const isNote = (c) => !!c && typeof c.note === 'number';

// A check on the song against its copy at the step's start.
function at(song, start, flags) { return { song, block: 0, start, origin: start, flags: flags || {} }; }
function fresh() { const song = M.buildProSong(); return { song, start: C.copy(song) }; }
// The rows of channel c of block 0 that hold a note.
function noteRows(song, c) {
  const out = [];
  App.core.positionCells(song.patterns[0])[c].forEach((cell, r) => { if (isNote(cell)) out.push(r); });
  return out;
}

describe('the tracker\'s checks (section 8)', () => {
  it('cells: three channel A cells differ, counted one by one, back down on Undo; another channel\'s do not count', () => {
    const { song, start } = fresh();
    const spec = { kind: 'cells', channel: 0, need: 3 };
    expect(C.check(spec, at(song, start))).toEqual({ done: false, have: 0, need: 3 });
    const rows = noteRows(song, 0);
    const before = copy(song);
    song.patterns[0].channels['1B'][noteRows(song, 1)[0]].note += 2;
    expect(C.check(spec, at(song, start)).have).toBe(0);
    song.patterns[0].channels['1A'][rows[0]].note += 1;
    expect(C.check(spec, at(song, start))).toEqual({ done: false, have: 1, need: 3 });
    // A note typed on an empty row counts too.
    const empty = song.patterns[0].channels['1A'].indexOf(null);
    song.patterns[0].channels['1A'][empty] = { note: 72 };
    song.patterns[0].channels['1A'][rows[1]].note -= 1;
    expect(C.check(spec, at(song, start))).toEqual({ done: true, have: 3, need: 3 });
    expect(C.check(spec, at(before, start)).have).toBe(0);
  });

  it('instrument: a note given another instrument number; the same number again does not count; back down on Undo', () => {
    const { song, start } = fresh();
    const spec = { kind: 'instrument', need: 1 };
    expect(C.check(spec, at(song, start)).done).toBe(false);
    const first = song.patterns[0].channels['1A'][noteRows(song, 0)[0]];
    // Read and written through the one reader and writer: the lesson song names its instruments by id (FMT-033).
    expect(core.cellInstrument(song, first)).toBe(0);
    core.setCellInstrument(song, first, 0);
    expect(C.check(spec, at(song, start)).done).toBe(false);
    const was = copy(song);
    core.setCellInstrument(song, song.patterns[0].channels['1A'][noteRows(song, 0)[3]], 2);
    expect(C.check(spec, at(song, start)).done).toBe(true);
    expect(core.validateSong(song).errors).toEqual([]);
    expect(C.check(spec, at(was, start)).done).toBe(false);
  });

  it('volume: a note given a volume it did not have; back down on Undo', () => {
    const { song, start } = fresh();
    const spec = { kind: 'volume', need: 1 };
    expect(C.check(spec, at(song, start)).done).toBe(false);
    const was = copy(song);
    song.patterns[1].channels['1C'][noteRows(song, 2)[4]].volume = 8;
    expect(C.check(spec, at(song, start)).done).toBe(true);
    expect(core.validateSong(song).errors).toEqual([]);
    expect(C.check(spec, at(was, start)).done).toBe(false);
  });

  it('vibrato: a held note given the vibrato effect (7104); a vibrato of depth 0 does not count; back down on Undo', () => {
    const { song, start } = fresh();
    const spec = { kind: 'vibrato', need: 1 };
    expect(C.check(spec, at(song, start)).done).toBe(false);
    const cell = song.patterns[0].channels['1A'][noteRows(song, 0)[4]];
    cell.effects = [{ type: 'vibrato', frames: 1, depth: 0 }];
    expect(C.check(spec, at(song, start)).done).toBe(false);
    const was = copy(song);
    cell.effects = [{ type: 'vibrato', frames: 1, depth: 4 }];
    expect(core.validateSong(song).errors).toEqual([]);
    expect(C.check(spec, at(song, start))).toEqual({ done: true, have: 1, need: 1 });
    // A vibrato there before the step began does not count again.
    expect(C.check(spec, at(song, C.copy(song))).done).toBe(false);
    expect(C.check(spec, at(was, start)).done).toBe(false);
  });

  it('virtual: a note put in the virtual channel where it has room; a stop does not count; back down on Undo', () => {
    const { song, start } = fresh();
    const spec = { kind: 'virtual', need: 1 };
    expect(C.check(spec, at(song, start)).done).toBe(false);
    expect(C.possible(spec, at(song, start))).toEqual({ ok: true });
    const room = core.virtualRoom(song, 0);
    const row = room.rows.findIndex((r) => r.open);
    expect(row >= 0).toBe(true);
    const was = copy(song);
    const list = core.ensureVirtualList(song.patterns[0]);
    list[row] = { note: 'off' };
    expect(C.check(spec, at(song, start)).done).toBe(false);
    list[row] = { note: 76, sample: 0 };
    expect(core.validateSong(song).errors).toEqual([]);
    expect(C.check(spec, at(song, start))).toEqual({ done: true, have: 1, need: 1 });
    expect(core.virtualRoom(song, 0).rows[row].lands !== null).toBe(true);
    expect(C.check(spec, at(was, start)).done).toBe(false);
  });

  it('positionsPlayed: more places in the song order, then Play pressed with them all there; back down on Undo', () => {
    const { song, start } = fresh();
    const spec = { kind: 'positionsPlayed' };
    expect(C.check(spec, at(song, start, { playedPositions: 2 })).done).toBe(false);
    const was = copy(song);
    song.positions.push(1);
    expect(C.check(spec, at(song, start))).toEqual({ done: false, have: 1, need: 1 });
    // Played before the place was added: not yet.
    expect(C.check(spec, at(song, start, { playedPositions: 2 })).done).toBe(false);
    expect(C.check(spec, at(song, start, { playedPositions: 3 })).done).toBe(true);
    expect(C.check(spec, at(was, start, { playedPositions: 3 })).done).toBe(false);
  });

  it('exportTap: a .tap saved from Save as or the Export stage since the step began (the store\'s signal)', () => {
    const { song, start } = fresh();
    const spec = { kind: 'exportTap' };
    const base = M.signals.base({ exportTapSaved: 2, spectrumSaved: 1 });
    expect(C.check(spec, at(song, start, M.signals.proFlags({ exportTapSaved: 2, spectrumSaved: 1 }, base))).done).toBe(false);
    // A .tap from Share is not this step's.
    expect(C.check(spec, at(song, start, M.signals.proFlags({ exportTapSaved: 2, spectrumSaved: 2 }, base))).done).toBe(false);
    expect(C.check(spec, at(song, start, M.signals.proFlags({ exportTapSaved: 3, spectrumSaved: 1 }, base))).done).toBe(true);
  });
});

describe('the Timeline\'s checks (section 8)', () => {
  it('orderMoved: a clip dragged to a new place; dragged back, or Undo, is not done', () => {
    const { song, start } = fresh();
    const spec = { kind: 'orderMoved' };
    expect(C.check(spec, at(song, start)).done).toBe(false);
    const was = copy(song);
    expect(SM.move(song, 1, 0)).toBe(true);
    expect(song.positions).toEqual([1, 0]);
    expect(C.check(spec, at(song, start)).done).toBe(true);
    expect(C.check(spec, at(was, start)).done).toBe(false);
    SM.move(song, 1, 0);
    expect(C.check(spec, at(song, start)).done).toBe(false);
  });

  it('moreBlocks: a clip copied from its menu makes one more block; back down on Undo', () => {
    const { song, start } = fresh();
    const spec = { kind: 'moreBlocks' };
    expect(C.check(spec, at(song, start)).done).toBe(false);
    const was = copy(song);
    expect(SM.copy(song, 0)).toBe(1);
    expect(SM.blocks(song).length).toBe(3);
    expect(C.check(spec, at(song, start)).done).toBe(true);
    expect(C.check(spec, at(was, start)).done).toBe(false);
  });

  it('loopMoved: where the loop starts or ends set elsewhere; back down on Undo', () => {
    const { song, start } = fresh();
    const spec = { kind: 'loopMoved' };
    expect(C.check(spec, at(song, start)).done).toBe(false);
    const was = copy(song);
    core.setLoopStart(song, 1, 0);
    expect(C.check(spec, at(song, start)).done).toBe(true);
    expect(C.check(spec, at(was, start)).done).toBe(false);
    const end = copy(was);
    core.setLoopEnd(end, 0, 64);
    expect(C.check(spec, at(end, start)).done).toBe(true);
  });

  it('playsMore: a clip\'s edge pulled so its block plays twice; a new copy playing once does not count; back down on Undo', () => {
    const { song, start } = fresh();
    const spec = { kind: 'playsMore' };
    expect(C.check(spec, at(song, start)).done).toBe(false);
    const copied = copy(song);
    SM.copy(copied, 1);
    expect(C.check(spec, at(copied, start)).done).toBe(false);
    const was = copy(song);
    expect(SM.setPlays(song, 0, 2)).toBe(true);
    expect(SM.blocks(song).map((b) => b.count)).toEqual([2, 1]);
    expect(C.check(spec, at(song, start)).done).toBe(true);
    expect(C.check(spec, at(was, start)).done).toBe(false);
  });

  it('muted: a track muted, as the mixer\'s flag gives it; unmuted is not done', () => {
    const { song, start } = fresh();
    const spec = { kind: 'muted' };
    const base = M.signals.base({});
    expect(C.check(spec, at(song, start, M.signals.proFlags({}, base))).done).toBe(false);
    expect(C.check(spec, at(song, start, M.signals.proFlags({ listening: { mute: [false, true, false] } }, base))).done).toBe(true);
    expect(C.check(spec, at(song, start, M.signals.proFlags({ virtualListening: 'mute' }, base))).done).toBe(true);
    expect(C.check(spec, at(song, start, M.signals.proFlags({ listening: { mute: [false, false, false] } }, base))).done).toBe(false);
  });

  it('layouts: Classic shown and then the Timeline again; Classic alone, or the Timeline alone, is not done', () => {
    const { song, start } = fresh();
    const spec = { kind: 'layouts', go: 'classic', back: 'timeline' };
    expect(C.check(spec, at(song, start, { layouts: ['timeline'] })).done).toBe(false);
    expect(C.check(spec, at(song, start, { layouts: ['timeline', 'classic'] })).done).toBe(false);
    expect(C.check(spec, at(song, start, { layouts: ['timeline', 'standard', 'timeline'] })).done).toBe(false);
    expect(C.check(spec, at(song, start, { layouts: ['timeline', 'classic', 'timeline'] })).done).toBe(true);
  });

  it('wavTimes: a WAV saved since the step began with two times through the loop; one time, or a WAV saved before, is not done', () => {
    const { song, start } = fresh();
    const spec = { kind: 'wavTimes', times: 2 };
    const base = M.signals.base({ wavSaved: { count: 1, times: 2 } });
    const flags = (w) => M.signals.proFlags({ wavSaved: w }, base);
    expect(C.check(spec, at(song, start, flags({ count: 1, times: 2 }))).done).toBe(false);
    expect(C.check(spec, at(song, start, flags({ count: 2, times: 1 }))).done).toBe(false);
    expect(C.check(spec, at(song, start, flags({ count: 2, times: 2 }))).done).toBe(true);
  });
});

describe('the Pro lessons\' steps, from the data (section 8)', () => {
  const kinds = {
    classic: ['played', 'cells', 'instrument', 'volume', 'vibrato', 'virtual', 'positionsPlayed', 'exportTap'],
    timeline: ['played', 'orderMoved', 'moreBlocks', 'loopMoved', 'playsMore', 'muted', 'layouts', 'wavTimes']
  };
  Object.keys(kinds).forEach((id) => {
    it(id + ': eight steps in its layout, numbered from the data, each a Pro check kind, under its stand-in word ids', () => {
      const steps = M.steps(id);
      expect(M.total(id)).toBe(8);
      expect(steps.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
      expect(steps.map((s) => s.check.kind)).toEqual(kinds[id]);
      steps.forEach((s, i) => {
        expect(C.PRO_KINDS.indexOf(s.check.kind) !== -1).toBe(true);
        expect(s.layout).toBe(id);
        expect(s.skill).toBe(false);
        expect(M.words(id, i + 1)).toEqual({
          title: 'placeholder.lesson.' + id + '.step' + (i + 1) + '.title',
          body: 'placeholder.lesson.' + id + '.step' + (i + 1) + '.body',
          status: 'placeholder.lesson.' + id + '.step' + (i + 1) + '.status'
        });
      });
      // The names are the help text's (BT); the rest of their words follow with their build.
      expect(M.nameId(id)).toBe('lesson.' + id + '.name');
      expect(M.doneId(id)).toBe('placeholder.lesson.' + id + '.done');
    });
    it(id + ': its song is the Pro lesson song, a fresh copy each time', () => {
      const a = M.buildSong(id);
      expect(a).toEqual(M.buildProSong());
      a.patterns[0].channels['1A'][0] = null;
      expect(M.buildSong(id).patterns[0].channels['1A'][0] !== null).toBe(true);
    });
    it(id + ': no step is already done on the fresh song with no signals, and every step can be done', () => {
      const song = M.buildSong(id);
      M.steps(id).forEach((s) => {
        const began = M.begin(song, 0);
        expect(M.stepProgress(id, s.n, began, song, C.copy(song), {}).done, id + ' step ' + s.n).toBe(false);
        expect(M.canDo(id, s.n, began, song).ok, id + ' step ' + s.n).toBe(true);
      });
    });
  });
  it('every Pro check kind is used by a step', () => {
    const used = {};
    ['classic', 'timeline'].forEach((id) => M.steps(id).forEach((s) => { used[s.check.kind] = true; }));
    expect(Object.keys(used).sort()).toEqual(C.PRO_KINDS.slice().sort());
  });
  it('the kept progress knows the Pro lessons', () => {
    let rec = M.progress.reach(M.progress.empty(), 'timeline', 5, 'song-1');
    rec = M.progress.clean(rec);
    expect(M.progress.of(rec, 'timeline')).toEqual({ done: false, step: 5, songId: 'song-1' });
    expect(M.progress.shown(rec, 'timeline')).toEqual({ state: 'part-way', step: 5, total: 8, done: false });
  });
});
