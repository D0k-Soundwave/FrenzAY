// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-015. The lessons' checks (docs/design/lessons.md sections 3 to 5
// and 9): each of the 13 skill kinds is not done on the lesson's song as it
// opens, is done after the change the skill asks for, and goes back down
// after Undo; counted steps count up and back down; the shared steps' kinds
// read the song and the flags as the first lesson's did.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/lessons-model.js');
const C = App.ui.lessonChecks;
const M = App.ui.lessonsModel;
const core = App.core;
const copy = (v) => JSON.parse(JSON.stringify(v));

// A lesson's song as it opens, and a check on its first block (the block
// on screen when the step began) against that song.
function setUp(id) {
  const song = M.buildSong(id);
  const origin = C.copy(song);
  const spec = M.skillCheck(id);
  const run = (s, block) => C.check(spec, { song: s, block: block || 0, start: origin, origin: origin, flags: {} });
  return { song, origin, spec, run };
}
// The change, then Undo (the song as it was).
function doneThenUndone(id, change) {
  const t = setUp(id);
  expect(t.run(t.song).done).toBe(false);
  const changed = copy(t.song);
  change(changed);
  expect(t.run(changed).done).toBe(true);
  expect(t.run(copy(t.origin)).done).toBe(false);
  return t;
}
const tune = (s, b) => s.patterns[b || 0].parts.tune;
const bass = (s, b) => s.patterns[b || 0].parts.bass;
const drums = (s, b) => s.patterns[b || 0].parts.drums;
const setBar = (s, bar, root, quality) => {
  const p = s.patterns[0];
  p.chords = p.chords.filter((c) => c.bar !== bar).concat([{ bar: bar, root: root, quality: quality }]);
};

describe('there are 13 skill kinds', () => {
  it('names the kinds of lessons.md section 4', () => {
    expect(C.SKILL_KINDS.length).toBe(13);
    expect(C.SKILL_KINDS.slice().sort()).toEqual(['beat', 'chordIs', 'chordOrder', 'endsOnHome', 'fillPattern', 'hits', 'loop', 'move', 'octave', 'order', 'ownNotes', 'sameChord', 'sound']);
  });
  // 8 used since ten starter styles stay (the ten-styles ruling, 11 December
  // 2026): order, endsOnHome, octave, ownNotes and sameChord are used by no
  // lesson; their checks stay, each tested on a remaining song below. Was 12
  // (13 before the Darkwave lesson, the only octave one, was withdrawn).
  it('every Simple lesson uses one of them, and 8 of the 13 are used', () => {
    const used = {};
    App.presets.lessons.simple.map((l) => l.id).forEach((id) => { const k = M.skillCheck(id).kind; expect(C.SKILL_KINDS.indexOf(k) !== -1).toBe(true); used[k] = true; });
    expect(Object.keys(used).length).toBe(8); // was 12
    ['order', 'endsOnHome', 'octave', 'ownNotes', 'sameChord'].forEach((k) => expect(used[k], k).toBe(undefined));
  });
  it('an unknown kind is an error, not a pass', () => {
    expect(() => C.check({ kind: 'nothing' }, { song: M.buildSong('blues'), block: 0 })).toThrow();
  });
});

describe('chordOrder: bars 1 to 4 on vi, IV, I, V (Four-chord pop)', () => {
  it('counts each bar put right, and is done with all four', () => {
    const t = setUp('fourChordPop');
    const s = copy(t.song);
    setBar(s, 0, 9, 'minor');
    expect(t.run(s)).toEqual({ done: false, have: 1, need: 4 });
    setBar(s, 1, 5, 'major'); setBar(s, 2, 0, 'major'); setBar(s, 3, 7, 'major');
    expect(t.run(s)).toEqual({ done: true, have: 4, need: 4 });
    expect(t.run(copy(t.origin)).have).toBe(0);
  });
  it('a major chord on the vi degree is not the sad chord; a seventh of the same kind counts', () => {
    const t = setUp('fourChordPop');
    const s = copy(t.song);
    setBar(s, 0, 9, 'major');
    expect(t.run(s).have).toBe(0);
    setBar(s, 0, 9, 'minorSeventh');
    expect(t.run(s).have).toBe(1);
  });
  it('a split bar counts only when both halves are on the degree', () => {
    const t = setUp('fourChordPop');
    const s = copy(t.song);
    setBar(s, 0, 9, 'minor');
    s.patterns[0].chords.push({ bar: 0, half: 1, root: 7, quality: 'major' });
    expect(t.run(s).have).toBe(0);
  });
});

describe('loop: the loop start or end differs from the lesson song\'s (Game loop)', () => {
  it('moving the start or the end is done, Undo is not', () => {
    doneThenUndone('gameLoop', (s) => { expect(core.setLoopStart(s, 1, 0).ok).toBe(true); });
    doneThenUndone('gameLoop', (s) => { expect(core.setLoopEnd(s, 0, null).ok).toBe(true); });
  });
});

describe('move: notes of a part with a movement', () => {
  it('Demo tune counts Echo on Tune notes up to four, and back down', () => {
    const t = setUp('demoTune');
    const s = copy(t.song);
    tune(s).slice(0, 3).forEach((n) => { n.moves = { echo: true }; });
    expect(t.run(s)).toEqual({ done: false, have: 3, need: 4 });
    tune(s)[3].moves = { echo: true };
    expect(t.run(s)).toEqual({ done: true, have: 4, need: 4 });
    delete tune(s)[3].moves;
    expect(t.run(s).have).toBe(3);
  });
  it('another movement is not Echo', () => {
    const t = setUp('demoTune');
    const s = copy(t.song);
    tune(s).slice(0, 4).forEach((n) => { n.moves = { vibrato: true }; });
    expect(t.run(s).have).toBe(0);
  });
  // The Folk tune and Spooky tests (Slide in, Vibrato) went with their lessons (D0k, 11 December 2026).
  it('Sci-fi: any movement on a Bass note, a move of its own included; one on the Tune is not', () => {
    doneThenUndone('sciFi', (s) => { bass(s)[0].moves = { fadeOut: true }; });
    doneThenUndone('sciFi', (s) => { bass(s)[0].move = { lane: [0, 1, 2] }; });
    const t = setUp('sciFi');
    const s = copy(t.song);
    tune(s)[0].moves = { vibrato: true };
    expect(t.run(s).done).toBe(false);
  });
});

// The checks no lesson uses since ten starter styles stay (the ten-styles
// ruling, 11 December 2026): order, endsOnHome, ownNotes and sameChord (and
// octave, below) keep their code, each tested on a remaining song's lesson
// song with the spec its lesson had (was: order on Rock band, endsOnHome on
// Lullaby, ownNotes on Baroque, sameChord on Funk).
function setUpWith(id, spec) {
  const song = M.buildSong(id);
  const origin = C.copy(song);
  const run = (s) => C.check(spec, { song: s, block: 0, start: origin, origin: origin, flags: {} });
  return { song, origin, spec, run };
}

describe('order: verse, chorus, verse, chorus (no lesson; on Metal)', () => {
  // Metal plays Intro, Verse, Chorus, Break, Solo, Verse, Chorus, End: the
  // longest start of the run is the Verse and Chorus, two of the four.
  const at = (s, name) => s.patterns.findIndex((p) => p.name === name);
  it('the song as it opens has two of the four; Intro, Verse, Chorus, Verse, Chorus is done; the song as it was is not', () => {
    const t = setUpWith('metal', { kind: 'order', verse: 'Verse', chorus: 'Chorus' });
    expect(t.run(t.song)).toEqual({ done: false, have: 2, need: 4 });
    const s = copy(t.song);
    s.positions = [at(s, 'Intro'), at(s, 'Verse'), at(s, 'Chorus'), at(s, 'Verse'), at(s, 'Chorus'), at(s, 'End')];
    expect(t.run(s)).toEqual({ done: true, have: 4, need: 4 });
    s.positions = [at(s, 'Verse'), at(s, 'Chorus'), at(s, 'Break'), at(s, 'Verse'), at(s, 'Chorus')];
    expect(t.run(s)).toEqual({ done: false, have: 2, need: 4 });
    expect(t.run(copy(t.origin)).done).toBe(false);
  });
});

describe('fillPattern: Fill for me\'s bass line or chord part', () => {
  it('Reggae and ska: chord stabs (starts as held); Little orchestra and Synthwave did too until they were taken out', () => {
    doneThenUndone('reggaeSka', (s) => { s.fill = { bass: s.fill.bass, chords: 'stabs' }; });
  });
  it('a song naming no fill reads as the Write stage reads it: the first of the list', () => {
    const s = M.buildSong('blues');
    delete s.fill;
    expect(C.check({ kind: 'fillPattern', part: 'chords', pattern: 'held' }, { song: s, block: 0 }).done).toBe(true);
    expect(C.check({ kind: 'fillPattern', part: 'bass', pattern: 'steady' }, { song: s, block: 0 }).done).toBe(true);
  });
});

describe('endsOnHome: the block\'s last Tune note is the key\'s home note (no lesson; on Four-chord pop, in C)', () => {
  const last = (s) => tune(s).reduce((a, x) => (x.row > a.row ? x : a));
  it('the verse ends on C; moved to E it is not done; any C is', () => {
    const t = setUpWith('fourChordPop', { kind: 'endsOnHome', part: 'tune' });
    expect(t.run(t.song).done).toBe(true);
    const s = copy(t.song);
    last(s).note = 76;
    expect(t.run(s).done).toBe(false);
    last(s).note = 60;
    expect(t.run(s).done).toBe(true);
  });
});

// The check run on the Four-chord pop song: no lesson uses it since the
// Darkwave lesson was withdrawn (D0k, 10 December 2026; was run on its song).
function setUpOctave() {
  const song = M.buildSong('fourChordPop');
  const origin = C.copy(song);
  const spec = { kind: 'octave', part: 'bass', by: 12 };
  const run = (s) => C.check(spec, { song: s, block: 0, start: origin, origin: origin, flags: {} });
  return { song, origin, spec, run };
}

describe('octave: every Bass note of the block an octave up', () => {
  it('all up an octave is done, half is counted, Undo is back to none', () => {
    const t = setUpOctave();
    const s = copy(t.song);
    const all = bass(s);
    all.slice(0, 5).forEach((n) => { n.note += 12; });
    const half = t.run(s);
    expect(half.done).toBe(false);
    expect(half.have).toBe(5);
    expect(half.need).toBe(all.length);
    all.slice(5).forEach((n) => { n.note += 12; });
    expect(t.run(s).done).toBe(true);
    expect(t.run(copy(t.origin)).have).toBe(0);
  });
  it('a copy an octave up beside the notes left where they were is not done', () => {
    const t = setUpOctave();
    const s = copy(t.song);
    s.patterns[0].parts.bass = bass(s).concat(bass(s).map((n) => Object.assign({}, n, { note: n.note + 12 })));
    expect(t.run(s).done).toBe(false);
  });
});

describe('hits: drum hits, with an optional bar, drum and roll', () => {
  // The Trance and Fanfare tests (hits in the last bar, a roll) went with their lessons (D0k, 11 December 2026).
  it('Metal: four more kick hits anywhere in the block; snares do not count', () => {
    const t = setUp('metal');
    const s = copy(t.song);
    const used = {};
    drums(s).forEach((h) => { used[h.row + ':' + h.drum] = true; });
    const free = [];
    for (let r = 0; r < s.patterns[0].rows && free.length < 4; r++) if (!used[r + ':kick']) free.push({ row: r, drum: 'kick' });
    s.patterns[0].parts.drums = drums(s).concat(free.map((h) => ({ row: h.row, drum: 'snare' })));
    expect(t.run(s).have).toBe(0);
    s.patterns[0].parts.drums = drums(s).concat(free);
    expect(t.run(s).done).toBe(true);
  });
});

describe('beat: another of the style\'s beats over the block (Drum and bass)', () => {
  const beats = () => App.presets.beats;
  const find = (id) => App.ui.drumModel.findBeat ? App.ui.drumModel.findBeat(beats(), id) : null;
  const put = (s, b, id) => { s.patterns[b].parts.drums = App.ui.drumModel.beatHits(find(id), s.patterns[b].rows); };
  it('Drum and bass 1 over the first block (made with its own beat) is done, Undo is not', () => {
    doneThenUndone('drumAndBass', (s) => put(s, 0, 'dnb-1'));
  });
  // The Drum and bass starter as rewritten to its genre: its Break is the
  // block made with a beat of the menu (Drum and bass 1, its first bar
  // with the crash, its last the fill), the others with beats of its own.
  it('the beat the block was made with is not another beat', () => {
    const t = setUp('drumAndBass');
    const s = copy(t.song);
    const b = s.patterns.findIndex((p) => p.name === 'Break');
    expect(t.spec.starter[b]).toBe('dnb-1');
    put(s, b, 'dnb-1');
    expect(t.run(s, b).done).toBe(false);
    put(s, b, 'break-1');
    expect(t.run(s, b).done).toBe(true);
  });
  it('a beat of another group is not one of the style\'s beats', () => {
    const t = setUp('drumAndBass');
    const s = copy(t.song);
    put(s, 0, 'rock-1');
    expect(t.run(s).done).toBe(false);
  });
});

describe('sound: the Chords sound is one of the arpeggio pads (Italo disco)', () => {
  it('an arpeggio pad is done, a plain pad is not, Undo is not', () => {
    const lib = App.presets.library.sounds;
    doneThenUndone('italoDisco', (s) => { App.ui.soundsModel.useSound(s, 'chords', lib.padArp1); });
    const t = setUp('italoDisco');
    const s = copy(t.song);
    App.ui.soundsModel.useSound(s, 'chords', lib.padPlain1);
    expect(t.run(s).done).toBe(false);
  });
});

describe('ownNotes: four more own Bass notes (no lesson; on Blues)', () => {
  it('Fill for me\'s notes do not count; each own note added does, four is done; the song as it was has none', () => {
    const t = setUpWith('blues', { kind: 'ownNotes', part: 'bass', need: 4 });
    expect(t.run(t.song)).toEqual({ done: false, have: 0, need: 4 });
    const s = copy(t.song);
    const mine = [0, 1, 2].map((k) => ({ row: 1 + k * 12, length: 1, note: 45 }));
    s.patterns[0].parts.bass = bass(s).concat(mine.map((n) => Object.assign({ fill: true }, n)));
    expect(t.run(s).have).toBe(0);
    s.patterns[0].parts.bass = bass(t.song).concat(mine);
    expect(t.run(s)).toEqual({ done: false, have: 3, need: 4 });
    s.patterns[0].parts.bass.push({ row: 49, length: 1, note: 45 });
    expect(t.run(s)).toEqual({ done: true, have: 4, need: 4 });
    expect(t.run(copy(t.origin)).have).toBe(0);
  });
});

describe('sameChord: bars 1 to 4 the same chord (no lesson; on Reggae and ska)', () => {
  it('G, C, D, C is not done; G in all four is; one bar changed again is not', () => {
    const t = setUpWith('reggaeSka', { kind: 'sameChord', bars: 4 });
    expect(t.run(t.song).done).toBe(false);
    const s = copy(t.song);
    [1, 2, 3].forEach((bar) => setBar(s, bar, 7, 'major'));
    expect(t.run(s).done).toBe(true);
    setBar(s, 2, 7, 'minor');
    expect(t.run(s).done).toBe(false);
    expect(t.run(copy(t.origin)).done).toBe(false);
  });
});

describe('chordIs: a bar\'s chord on a degree or of a kind', () => {
  it('Blues: bar 4 on the fifth chord (E in A), any kind', () => {
    doneThenUndone('blues', (s) => setBar(s, 3, 4, 'seventh'));
    doneThenUndone('blues', (s) => setBar(s, 3, 4, 'major'));
    const t = setUp('blues');
    const s = copy(t.song);
    setBar(s, 2, 4, 'seventh');
    expect(t.run(s).done).toBe(false);
  });
  it('Lo-fi beats: any bar a seventh, major seventh or minor seventh', () => {
    doneThenUndone('lofiBeats', (s) => setBar(s, 2, 0, 'majorSeventh'));
    doneThenUndone('lofiBeats', (s) => setBar(s, 1, 7, 'seventh'));
    doneThenUndone('lofiBeats', (s) => setBar(s, 0, 2, 'minorSeventh'));
  });
  it('degrees read as Roman numerals, lower case minor', () => {
    expect(C.degreeOf('vi')).toEqual({ semitones: 9, minor: true });
    expect(C.degreeOf('IV')).toEqual({ semitones: 5, minor: false });
    expect(C.degreeOf('bVII')).toEqual({ semitones: 10, minor: false });
    expect(C.degreeOf('V', true)).toEqual({ semitones: 7, minor: null });
    expect(() => C.degreeOf('X')).toThrow();
  });
});

describe('the shared steps\' kinds (section 3)', () => {
  const song = () => M.buildSong('fourChordPop');
  const at = (s, start, flags) => ({ song: s, block: 0, start: start, origin: start, flags: flags || {} });
  it('played: Play then Stop', () => {
    const s = song();
    expect(C.check({ kind: 'played' }, at(s, s, { played: true })).done).toBe(false);
    expect(C.check({ kind: 'played' }, at(s, s, { played: true, stopped: true })).done).toBe(true);
  });
  it('changed: three Tune notes differ from the step\'s start, counted', () => {
    const s = song(); const start = C.copy(s);
    const spec = { kind: 'changed', part: 'tune', need: 3 };
    tune(s)[0].note += 1; tune(s)[1].note += 2;
    expect(C.check(spec, at(s, start))).toEqual({ done: false, have: 2, need: 3 });
    tune(s)[2].note -= 1;
    expect(C.check(spec, at(s, start)).done).toBe(true);
  });
  it('partSound: the Tune sound differs', () => {
    const s = song(); const start = C.copy(s);
    expect(C.check({ kind: 'partSound', part: 'tune' }, at(s, start)).done).toBe(false);
    App.ui.soundsModel.useSound(s, 'tune', App.presets.library.sounds.leadPlain1);
    expect(C.check({ kind: 'partSound', part: 'tune' }, at(s, start)).done).toBe(true);
  });
  it('hits: four more drum hits than at the step\'s start', () => {
    const s = song(); const start = C.copy(s);
    s.patterns[0].parts.drums = drums(s).concat([1, 3, 5].map((r) => ({ row: r, drum: 'crash' })));
    expect(C.check({ kind: 'hits', need: 4 }, at(s, start))).toEqual({ done: false, have: 3, need: 4 });
  });
  it('addOwn: more own Chords notes; Fill for me\'s do not count', () => {
    const s = song(); const start = C.copy(s);
    s.patterns[0].parts.chords.push({ row: 1, length: 1, note: 64, fill: true });
    expect(C.check({ kind: 'addOwn', part: 'chords' }, at(s, start)).done).toBe(false);
    s.patterns[0].parts.chords.push({ row: 1, length: 1, note: 67 });
    expect(C.check({ kind: 'addOwn', part: 'chords' }, at(s, start)).done).toBe(true);
  });
  it('barChord: bar 3\'s chord is set and differs', () => {
    const s = song(); const start = C.copy(s);
    expect(C.check({ kind: 'barChord', bar: 2 }, at(s, start)).done).toBe(false);
    setBar(s, 2, 5, 'major');
    expect(C.check({ kind: 'barChord', bar: 2 }, at(s, start)).done).toBe(true);
  });
  it('saved: the Spectrum file saved', () => {
    const s = song();
    expect(C.check({ kind: 'saved' }, at(s, s, {})).done).toBe(false);
    expect(C.check({ kind: 'saved' }, at(s, s, { saved: true })).done).toBe(true);
  });
});

describe('a step that can no longer be done (section 5 point 5)', () => {
  it('says what the song no longer has', () => {
    const s = M.buildSong('demoTune');
    const spec = M.skillCheck('demoTune');
    expect(C.possible(spec, { song: s, block: 0 }).ok).toBe(true);
    s.patterns[0].parts.tune = tune(s).slice(0, 2);
    expect(C.possible(spec, { song: s, block: 0 })).toEqual({ ok: false, what: 'notes' });
    expect(C.possible({ kind: 'changed', part: 'tune', need: 3 }, { song: s, block: 0 }).ok).toBe(false);
    expect(C.possible(spec, { song: s, block: 9 })).toEqual({ ok: false, what: 'block' });
  });
});
