// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-015, BGN-021, BGN-022. The lessons data (presets/lessons.js;
// docs/design/lessons.md sections 1 to 4 and 9): one Simple lesson for each
// style starter and Four-chord pop, first; every lesson's starter tune
// exists and its song builds; every listed change applies and changes the
// song; no skill is already done on the fresh song; every step's word id
// exists; the steps and their total come from the lesson.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/lessons-model.js');
load('src/ui/strings-lessons-en.js');
const M = App.ui.lessonsModel;
const C = App.ui.lessonChecks;
const data = App.presets.lessons;
const S = App.ui.startModel;
// A word id the table lacks reads back as the id in brackets.
const has = (id) => App.ui.t(id) !== '[' + id + ']';

const styles = App.presets.styles.list.filter((s) => !s.nothing).map((s) => s.id);
const simpleIds = data.simple.map((l) => l.id);

describe('the Simple lessons (section 1)', () => {
  it('are 10: Four-chord pop, then one for each style starter but Empty, in the starters\' order', () => {
    const ids = simpleIds;
    expect(styles.length).toBe(9); // was 20 before the ten starter styles were kept (D0k, 11 December 2026)
    expect(ids.length).toBe(10); // was 21
    expect(ids[0]).toBe('fourChordPop');
    expect(ids.slice(1)).toEqual(styles);
    expect(M.list('simple').slice(0, 10)).toEqual(ids);
  });
  it('every lesson\'s starter has its own approved tune', () => {
    simpleIds.forEach((id) => { expect(M.tuneOf(id).id).toBe(M.find(id).starter); });
  });
  it('every lesson names a guide topic of BGN-021', () => {
    simpleIds.forEach((id) => { expect(data.guides.indexOf(M.find(id).guide) !== -1).toBe(true); });
  });
  it('the Pro lessons are v2 (D0k, 11 December 2026): their data stays, but neither list shows them', () => {
    // Was: the Pro lessons first in Pro and last in Simple (M.list('pro').length 10 + 2, M.list('simple').slice(10) the two).
    const pro = (data.pro || []).map((l) => l.id);
    expect(pro).toEqual(['classic', 'timeline']);
    expect(M.list('pro')).toEqual(simpleIds);
    expect(M.list('simple')).toEqual(simpleIds);
    pro.forEach((id) => { expect(M.list('pro').indexOf(id)).toBe(-1); expect(M.list('simple').indexOf(id)).toBe(-1); });
  });
  it('there are two Pro lessons: the tracker in the Classic layout, then the Timeline (section 1)', () => {
    expect(data.pro.map((l) => [l.id, l.layout, l.pro])).toEqual([['classic', 'classic', true], ['timeline', 'timeline', true]]);
  });
});

describe('each lesson\'s song (section 2)', () => {
  simpleIds.forEach((id) => {
    it(id + ': builds from its starter tune, each listed change applied', () => {
      const lesson = M.find(id);
      const plain = S.buildStarterTune(M.tuneOf(id));
      const song = M.buildSong(id);
      expect(song.patterns.length).toBe(plain.patterns.length);
      expect(song.positions).toEqual(plain.positions);
      // Each change on its own makes the song differ from the tune's.
      lesson.changes.forEach((c) => {
        const one = Object.assign({}, lesson, { changes: [c] });
        const was = data.simple;
        data.simple = was.map((l) => (l.id === id ? one : l));
        try { expect(JSON.stringify(M.buildSong(id)) !== JSON.stringify(plain)).toBe(true); } finally { data.simple = was; }
      });
      if (!lesson.changes.length) expect(JSON.stringify(song)).toBe(JSON.stringify(plain));
    });
    it(id + ': its skill is not already done on the fresh song, on the block the lesson opens on', () => {
      const song = M.buildSong(id);
      const r = C.check(M.skillCheck(id), { song: song, block: 0, start: C.copy(song), origin: C.copy(song), flags: {} });
      expect(r.done).toBe(false);
    });
    it(id + ': builds a fresh copy each time (Start again)', () => {
      const a = M.buildSong(id);
      a.patterns[0].parts.tune[0].note += 1;
      expect(M.buildSong(id).patterns[0].parts.tune[0].note).toBe(a.patterns[0].parts.tune[0].note - 1);
    });
  });
  it('the changes the design lists are the only ones (section 4)', () => {
    const changed = simpleIds.filter((id) => M.find(id).changes.length);
    // Was littleOrchestra, lullaby, synthwave, darkwave, then these three, before they were taken out (D0k, 10 and 11 December 2026).
    expect(changed).toEqual(['italoDisco', 'reggaeSka', 'lofiBeats']);
  });
  // The Lullaby test (the verse ends on another note of its chord in the lesson song) went with the Lullaby lesson (D0k, 11 December 2026).
  it('Reggae and ska starts on the other Fill for me choice (Little orchestra and Synthwave did too, until they were taken out)', () => {
    expect(M.buildSong('reggaeSka').fill.chords).toBe('held');
  });
  it('Italo disco starts on a plain pad, the style\'s own', () => {
    const song = M.buildSong('italoDisco');
    expect(App.core.partSoundsOf(song).chords.id).toBe('padPlain6');
    expect(M.skillCheck('italoDisco').ids.indexOf('padPlain6')).toBe(-1);
    expect(M.skillCheck('italoDisco').ids.indexOf('padArp1') !== -1).toBe(true);
  });
  it('Lo-fi beats: the first block\'s chords are plain, the second\'s stay sevenths', () => {
    const song = M.buildSong('lofiBeats');
    song.patterns[0].chords.forEach((c) => expect(C.SEVENTHS.indexOf(c.quality)).toBe(-1));
    expect(song.patterns[1].chords.every((c) => C.SEVENTHS.indexOf(c.quality) !== -1)).toBe(true);
  });
  // The Darkwave lesson's own test (its bass an octave up stays in range) left with the lesson (D0k, 10 December 2026).
  it('Drum and bass: its beat check names each block\'s beat and the style\'s group', () => {
    const spec = M.skillCheck('drumAndBass');
    // Its blocks as rewritten to the genre (genre-rewrites.md, 10 December
    // 2026; was { 0: 'dnb-intro-drop', 1: 'dnb-2' }).
    expect(spec.starter).toEqual({ 0: 'dnb-intro', 1: 'dnb-drop', 2: 'dnb-1', 3: 'dnb-outro' });
    const group = App.presets.beats.groups.filter((g) => g.id === spec.group)[0];
    const style = App.presets.styles.list.filter((s) => s.id === 'drumAndBass')[0];
    expect(group.beats.some((b) => b.id === style.beat)).toBe(true);
  });
  it('a change the data cannot make is an error', () => {
    const song = M.buildSong('blues');
    expect(() => M.applyChange(song, { change: 'fill', part: 'chords', to: 'nothing' })).toThrow();
    expect(() => M.applyChange(song, { change: 'sound', part: 'chords', to: 'nothing' })).toThrow();
    expect(() => M.applyChange(song, { change: 'lastNote', part: 'tune', block: 'Z', to: 'C4' })).toThrow();
    expect(() => M.applyChange(song, { change: 'other' })).toThrow();
  });
});

// The skills of a fill way or a chord change notes when they are done (the
// design side's ruling of 8 December 2026: the starter tunes' Bass and
// Chords are Fill for me's notes). Each is done as the chord track does it
// (chord-track.js): a fill way rewrites every bar Fill for me wrote; a
// chord picked rewrites its bar's.
describe('a skill of a fill way or a chord changes the Bass and the Chords', () => {
  const CM = App.ui.chordModel;
  const sets = App.presets.chordSets;
  const useFill = (song, part, to) => {
    song.fill = Object.assign({}, song.fill, { [part]: to });
    song.patterns.forEach((p, pi) => { const found = CM.filledBars(song, pi, CM.chordBars(p)); if (found.length) CM.update(song, pi, found, sets); });
  };
  const pick = (song, bar, chord) => {
    const changed = CM.setChord(song.patterns[0], bar, chord) ? [bar] : [];
    const found = CM.filledBars(song, 0, changed);
    if (found.length) CM.update(song, 0, found, sets);
  };
  const home = (song) => App.core.homeOf(song.key);
  const DO = {
    reggaeSka: (s) => useFill(s, 'chords', 'stabs'),
    fourChordPop: (s) => [[9, 'minor'], [5, 'major'], [0, 'major'], [7, 'major']].forEach((c, bar) => pick(s, bar, { root: (home(s) + c[0]) % 12, quality: c[1] })),
    blues: (s) => pick(s, 3, { root: (home(s) + 7) % 12, quality: CM.chordAt(s.patterns[0], 3).quality === 'seventh' ? 'major' : 'seventh' }),
    lofiBeats: (s) => { const c = CM.chordAt(s.patterns[0], 0); pick(s, 0, { root: c.root, quality: c.quality === 'minor' ? 'minorSeventh' : 'majorSeventh' }); }
  };
  Object.keys(DO).forEach((id) => {
    it(id + ': the skill done, its first block\'s Bass and Chords are not as they were', () => {
      const song = M.buildSong(id);
      const was = JSON.parse(JSON.stringify(song.patterns[0].parts));
      DO[id](song);
      const r = C.check(M.skillCheck(id), { song: song, block: 0, start: C.copy(M.buildSong(id)), origin: C.copy(M.buildSong(id)), flags: {} });
      expect(r.done, id + ' skill done').toBe(true);
      const now = song.patterns[0].parts;
      expect(JSON.stringify(now.bass) !== JSON.stringify(was.bass) || JSON.stringify(now.chords) !== JSON.stringify(was.chords), id).toBe(true);
      expect(now.tune).toEqual(was.tune);
    });
  });
});

describe('the steps (section 3)', () => {
  it('every Simple lesson has 8 steps, the skill at step 7 and the Spectrum file at step 8, numbered from the data', () => {
    simpleIds.forEach((id) => {
      const steps = M.steps(id);
      expect(M.total(id)).toBe(steps.length);
      expect(steps.length).toBe(8);
      expect(steps.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
      expect(steps[6].skill).toBe(true);
      expect(steps[6].check.kind).toBe(M.find(id).skill.kind);
      expect(steps[6].stage).toBe(M.find(id).stage);
      expect(steps[7].check.kind).toBe('saved');
    });
  });
  it('the total follows the data, never the words', () => {
    const was = data.steps;
    data.steps = was.slice(0, 7).concat([was[7], was[7]]);
    try { expect(M.total('blues')).toBe(9); } finally { data.steps = was; }
    expect(M.total('blues')).toBe(8);
  });
  it('the shared steps are the seven core steps in their order', () => {
    expect(M.steps('blues').map((s) => s.check.kind)).toEqual(['played', 'changed', 'partSound', 'hits', 'addOwn', 'barChord', 'chordIs', 'saved']); // the seventh was sameChord for Funk
    expect(M.steps('blues').map((s) => s.stage)).toEqual(['write', 'write', 'sounds', 'write', 'write', 'write', 'write', null]);
  });
  it('the skills open their stage: the Song stage for the loop and the order, Sounds for a sound', () => {
    expect(M.find('gameLoop').stage).toBe('song');
    expect(M.find('demoTune').stage).toBe('write'); // was Rock band on the Song stage
    expect(M.find('italoDisco').stage).toBe('sounds');
  });
  it('the drum step has its usual words (Lullaby and Baroque had the soft words until they were taken out)', () => {
    expect(M.words('blues', 4).body).toBe('lesson.step4.body');
  });
  it('a step past the last is an error', () => {
    expect(() => M.words('blues', 9)).toThrow();
    expect(() => M.steps('nothing')).toThrow();
  });
});

describe('every word id exists (section 9)', () => {
  it('an id the table lacks is found missing', () => { expect(has('lesson.nothing.here')).toBe(false); });
  it('each step\'s title, body and status, each lesson\'s name and done words', () => {
    const missing = [];
    simpleIds.forEach((id) => {
      for (let n = 1; n <= M.total(id); n++) {
        const w = M.words(id, n);
        [w.title, w.body, w.status].forEach((x) => { if (!has(x)) missing.push(id + ' ' + n + ' ' + x); });
      }
      [M.nameId(id), M.doneId(id)].forEach((x) => { if (!has(x)) missing.push(id + ' ' + x); });
    });
    ['lesson.card', 'lesson.card.done', 'lesson.done.title', 'lesson.done.body', 'lesson.done.skill', 'lesson.done.guide', 'lesson.done.next',
      'lesson.cannot', 'lessons.title', 'lessons.first', 'lessons.done', 'lessons.part-way', 'lessons.pro', 'lesson.spectrum.share',
      'simple.lesson.skip', 'simple.lesson.leave', 'lesson.changed', 'lesson.added', 'lesson.safe', 'lesson.done.close'].forEach((x) => { if (!has(x)) missing.push(x); });
    expect(missing).toEqual([]);
  });
});
