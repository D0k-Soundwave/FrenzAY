// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-015, BGN-022. The lessons' progress and signals
// (docs/design/lessons.md sections 5 to 8): progress kept per lesson (done,
// the step reached, the lesson's song); reopening carries on from the step
// reached with the song as it was left, and Start again begins at step 1
// with a fresh song, a finished lesson staying ticked; a step's count comes
// from the step's start and goes back down on Undo; the save signals (a
// .tap from Share, a .tap from Export, a WAV with its times through the
// loop) and a track muted.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/lessons-model.js');
const M = App.ui.lessonsModel;
const P = M.progress;
const G = M.signals;

describe('progress kept per lesson (sections 5 and 6)', () => {
  it('a lesson never opened is new, with nothing kept', () => {
    expect(P.of(P.empty(), 'blues')).toEqual({ done: false, step: null, songId: null });
    expect(P.shown(P.empty(), 'blues')).toEqual({ state: 'new', done: false });
    expect(P.reopen(P.empty(), 'blues')).toEqual({ carryOn: false, step: 1, songId: null });
  });
  it('the step reached and the lesson\'s song are kept, and reopening carries on from there', () => {
    let rec = P.reach(P.empty(), 'blues', 1, 'song-1');
    rec = P.reach(rec, 'blues', 4);
    expect(P.of(rec, 'blues')).toEqual({ done: false, step: 4, songId: 'song-1' });
    expect(P.reopen(rec, 'blues')).toEqual({ carryOn: true, step: 4, songId: 'song-1' });
    expect(P.shown(rec, 'blues')).toEqual({ state: 'part-way', step: 4, total: 8, done: false });
  });
  it('a lesson left at step 1 starts afresh', () => {
    const rec = P.reach(P.empty(), 'blues', 1, 'song-1');
    expect(P.reopen(rec, 'blues').carryOn).toBe(false);
  });
  it('each lesson keeps its own progress', () => {
    let rec = P.reach(P.empty(), 'metal', 5, 'a');
    rec = P.reach(rec, 'blues', 2, 'b');
    expect(P.of(rec, 'metal').step).toBe(5);
    expect(P.of(rec, 'blues').songId).toBe('b');
  });
  it('finished: done and ticked, nothing part way; the record is a new one each time', () => {
    const before = P.reach(P.empty(), 'blues', 8, 'a');
    const rec = P.finish(before, 'blues');
    expect(P.of(rec, 'blues')).toEqual({ done: true, step: null, songId: null });
    expect(P.shown(rec, 'blues')).toEqual({ state: 'done', done: true });
    expect(P.of(before, 'blues').step).toBe(8);
  });
  it('Start again: step 1 and no song kept (a fresh copy is built), a finished lesson stays ticked', () => {
    let rec = P.finish(P.empty(), 'blues');
    rec = P.reach(rec, 'blues', 6, 'again');
    expect(P.shown(rec, 'blues')).toEqual({ state: 'part-way', step: 6, total: 8, done: true });
    rec = P.startAgain(rec, 'blues');
    expect(P.of(rec, 'blues')).toEqual({ done: true, step: 1, songId: null });
    expect(P.reopen(rec, 'blues').carryOn).toBe(false);
  });
  it('Start again leaves the other lessons as they were', () => {
    let rec = P.reach(P.empty(), 'metal', 5, 'a');
    rec = P.reach(rec, 'blues', 3, 'b');
    rec = P.startAgain(rec, 'metal');
    expect(P.of(rec, 'blues')).toEqual({ done: false, step: 3, songId: 'b' });
  });
  it('a record read back is tidied: unknown lessons, steps past the last and odd values left out', () => {
    const rec = P.clean({ lessons: { lofiBeats: { done: true, step: 9, songId: 7 }, blues: { step: 3, songId: 'x' }, nothing: { step: 2 } } });
    expect(rec).toEqual({ lessons: { lofiBeats: { done: true, step: null, songId: null }, blues: { done: false, step: 3, songId: 'x' } } });
    expect(P.clean(null)).toEqual({ lessons: {} });
    expect(P.clean({ lessons: 'x' })).toEqual({ lessons: {} });
  });
});

describe('the next lesson (section 5 point 6)', () => {
  it('follows the list; the last has none', () => {
    expect(M.nextOf('fourChordPop')).toBe('gameLoop');
    expect(M.nextOf('metal')).toBe('lofiBeats');
    // The list (section 7) ended with the two Pro lessons, the tracker then the Timeline (nextOf('lofiBeats') was
    // 'classic', nextOf('classic') 'timeline'); they are v2 (D0k, 11 December 2026), so the last Simple lesson has none.
    expect(M.nextOf('lofiBeats')).toBe(null);
    expect(M.nextOf('classic')).toBe(null);
  });
});

describe('a step\'s count from its start (section 5 points 2 and 3)', () => {
  it('step 2 counts Tune notes changed in the block on screen when it began, and back down on Undo', () => {
    const song = M.buildSong('blues');
    const began = M.begin(song, 1);
    const tune = song.patterns[1].parts.tune;
    tune[0].note += 1; tune[1].note += 1;
    expect(M.stepProgress('blues', 2, began, song, began.start, {})).toEqual({ done: false, have: 2, need: 3 });
    tune[1].note -= 1;
    expect(M.stepProgress('blues', 2, began, song, began.start, {}).have).toBe(1);
    // A change in another block does not count.
    song.patterns[0].parts.tune[0].note += 1;
    expect(M.stepProgress('blues', 2, began, song, began.start, {}).have).toBe(1);
  });
  it('the step began holds a copy: later edits do not move its start', () => {
    const song = M.buildSong('blues');
    const began = M.begin(song, 0);
    song.patterns[0].parts.tune[0].note += 1;
    expect(began.start.patterns[0].parts.tune[0].note).toBe(song.patterns[0].parts.tune[0].note - 1);
  });
  it('a step that can no longer be done says so', () => {
    const song = M.buildSong('demoTune');
    const began = M.begin(song, 0);
    song.patterns[0].parts.tune = song.patterns[0].parts.tune.slice(0, 1);
    expect(M.canDo('demoTune', 2, began, song)).toEqual({ ok: false, what: 'notes' });
    expect(M.canDo('demoTune', 1, began, song).ok).toBe(true);
  });
  it('the skill step\'s words are the lesson\'s own; step 8\'s are the Spectrum step\'s', () => {
    expect(M.words('blues', 7)).toEqual({ title: 'lesson.blues.skill.title', body: 'lesson.blues.skill.body', status: 'lesson.blues.skill.status' });
    expect(M.words('blues', 8).title).toBe('lesson.spectrum.title');
    expect(M.nameId('fourChordPop')).toBe('lesson.fourChordPop.name');
    expect(M.nameId('blues')).toBe('start.style.blues');
  });
});

describe('the signals (sections 3 and 8)', () => {
  const state = (more) => Object.assign({ spectrumSaved: 0, exportTapSaved: 0, wavSaved: null }, more);
  it('the store starts every signal at nothing', () => {
    const s = App.ui.createStore({ song: M.buildSong('blues') }).state;
    expect(s.exportTapSaved).toBe(0);
    expect(s.wavSaved).toBe(null);
    expect(G.muted(s)).toBe(false);
  });
  it('a .tap from Share and a .tap from Export are told apart', () => {
    const base = G.base(state());
    expect(G.spectrumSaved(state({ spectrumSaved: 1 }), base)).toBe(true);
    expect(G.tapFromExport(state({ spectrumSaved: 1 }), base)).toBe(false);
    expect(G.tapFromExport(state({ exportTapSaved: 1 }), base)).toBe(true);
    expect(G.tapFromExport(state({ exportTapSaved: 1 }), G.base(state({ exportTapSaved: 1 })))).toBe(false);
  });
  it('a WAV saved with two times through the loop; one saved before the step began does not count', () => {
    const base = G.base(state({ wavSaved: { count: 1, times: 2 } }));
    expect(G.wavSaved(state({ wavSaved: { count: 1, times: 2 } }), base, 2)).toBe(false);
    expect(G.wavSaved(state({ wavSaved: { count: 2, times: 1 } }), base, 2)).toBe(false);
    expect(G.wavSaved(state({ wavSaved: { count: 2, times: 2 } }), base, 2)).toBe(true);
    expect(G.wavSaved(state({ wavSaved: { count: 2, times: 3 } }), base)).toBe(true);
  });
  it('a track muted: a part, a mixer channel, the noise, the buzz or the virtual channel; a solo is not a mute', () => {
    const none = App.ui.mixerModel ? App.ui.mixerModel.NO_LISTENING : { mute: [false, false, false], solo: [false, false, false] };
    const base = { listening: none, partListening: { mute: [], solo: [], giveRoom: false }, virtualListening: 'none' };
    expect(G.muted(base)).toBe(false);
    expect(G.muted(Object.assign({}, base, { listening: Object.assign({}, none, { mute: [false, true, false] }) }))).toBe(true);
    expect(G.muted(Object.assign({}, base, { listening: Object.assign({}, none, { solo: [true, false, false] }) }))).toBe(false);
    expect(G.muted(Object.assign({}, base, { listening: Object.assign({}, none, { muteNoise: true }) }))).toBe(true);
    expect(G.muted(Object.assign({}, base, { listening: Object.assign({}, none, { muteEnvelope: true }) }))).toBe(true);
    expect(G.muted(Object.assign({}, base, { partListening: { mute: ['bass'], solo: [], giveRoom: false } }))).toBe(true);
    expect(G.muted(Object.assign({}, base, { virtualListening: 'mute' }))).toBe(true);
    expect(G.muted(Object.assign({}, base, { virtualListening: 'solo' }))).toBe(false);
  });
});
