// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-015. The lesson card's workings (docs/design/lessons.md sections
// 3 and 5): the steps and their total come from the lesson; the last step
// waits for Play on a Spectrum to be saved; the skill step begins on block A;
// a counted step shows its count in its own words, or in
// the shared count words where it has none; the skill's words name chords
// and notes in the song's key; the lessons list's rows; where the card
// stands on a phone.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/ui/strings-guide-en.js');
load('src/ui/lessons-model.js');
const App = load('src/ui/lesson.js');
const M = App.ui.lessonsModel;
const C = App.ui.lessonCard;

describe('the Four-chord pop lesson has eight steps from its data', () => {
  it('counts eight, the skill seventh, the Spectrum step last', () => {
    expect(M.total('fourChordPop')).toBe(8);
    const steps = M.steps('fourChordPop');
    expect(steps[6].skill).toBe(true);
    expect(steps[7].check.kind).toBe('saved');
    expect(steps[7].stage).toBe(null);
  });
  it('step 8 waits until the .tap is saved, and is done once it is', () => {
    const song = M.buildSong('fourChordPop');
    const began = M.begin(song, 0);
    expect(M.stepProgress('fourChordPop', 8, began, song, song, { played: true, stopped: true, saved: false }).done).toBe(false);
    expect(M.stepProgress('fourChordPop', 8, began, song, song, { saved: true }).done).toBe(true);
  });
});

describe('the skill step begins on block A', () => {
  it('finds the first place of block A in the song order', () => {
    const song = M.buildSong('fourChordPop');
    const a = song.positions.findIndex((p) => song.patterns[p].name === 'A');
    expect(a).not.toBe(-1);
    expect(C.skillPosition(song, 1)).toBe(a);
  });
  it('stays where the person is in a song with no block A', () => {
    const song = { positions: [0, 1], patterns: [{ name: 'X' }, { name: 'Y' }] };
    expect(C.skillPosition(song, 1)).toBe(1);
  });
  it('on block A the skill is not yet done; on block B of Four-chord pop it would be (the reason it starts on A)', () => {
    const song = M.buildSong('fourChordPop');
    const iA = song.patterns.findIndex((p) => p.name === 'A');
    const iB = song.patterns.findIndex((p) => p.name === 'B');
    expect(M.stepProgress('fourChordPop', 7, M.begin(song, iA), song, song, {}).done).toBe(false);
    expect(M.stepProgress('fourChordPop', 7, M.begin(song, iB), song, song, {}).done).toBe(true);
  });
});

describe('a counted step shows its count', () => {
  it('step 2 in its own words, three notes', () => {
    expect(C.countText('fourChordPop', 2, { have: 1, need: 3 })).toBe('1 of 3 changed');
  });
  it('step 4 in its own words, four hits', () => {
    expect(C.countText('fourChordPop', 4, { have: 2, need: 4 })).toBe('2 of 4 added');
  });
  it('a skill counting four added things uses the same words', () => {
    expect(C.countText('metal', 7, { have: 3, need: 4 })).toBe('3 of 4 added');
  });
  it('the chord order counts bars in the shared count words', () => {
    expect(C.countText('fourChordPop', 7, { have: 2, need: 4 })).toBe('2 of 4');
  });
  it('a step that is not counted shows nothing', () => {
    expect(C.countText('fourChordPop', 3, { have: 0, need: 0 })).toBe('');
    expect(C.countText('fourChordPop', 1, null)).toBe('');
  });
});

describe('the words of help text BS', () => {
  it('every guide topic and every "cannot" thing has its words', () => {
    const has = (id) => App.ui.stringIds('en').indexOf(id) !== -1;
    App.presets.lessons.guides.forEach((g) => expect(has('guide.' + g + '.title'), g).toBe(true));
    ['notes', 'bar', 'block', 'room'].forEach((w) => expect(has('lesson.cannot.' + w), w).toBe(true));
    expect(App.ui.t('lesson.cannot.bar')).toBe('more bars');
  });
  it('the done card names the lesson\'s guide topic', () => {
    expect(C.guideName('fourChordPop')).toBe('Notes and scales');
    expect(C.guideName('gameLoop')).toBe('Song structure: intro, verse, chorus and the rest');
    expect(C.guideName('blues')).toBe('Chords and how they fit together');
  });
});



describe('the skill words name chords and notes in the lesson song\'s key (help text BS)', () => {
  const t = App.ui.t;
  const body = (id, song) => C.stepText(id, 7, 'body', song);
  const status = (id, song) => C.stepText(id, 7, 'status', song);
  it('Blues, in A, asks for E, the fifth chord of A', () => {
    const song = M.buildSong('blues');
    expect(body('blues', song)).toBe(t('lesson.blues.skill.body').replace('(G in C)', '(E in A)'));
    expect(body('blues', song)).toContain('(E in A)');
  });
  it('Four-chord pop, in C, keeps its words (Lullaby did too until it was taken out)', () => {
    expect(body('fourChordPop', M.buildSong('fourChordPop'))).toBe(t('lesson.fourChordPop.skill.body'));
    expect(status('fourChordPop', M.buildSong('fourChordPop'))).toBe(t('lesson.fourChordPop.skill.status'));
  });
  it('in G, F and D the names move with the key, flats in a key with flats', () => {
    const song = M.buildSong('fourChordPop');
    song.key = { fifths: 1, mode: 'major' };
    expect(body('fourChordPop', song)).toContain('Em, C, G, D');
    expect(status('fourChordPop', song)).toBe('Lesson: make bars 1 to 4 Em, C, G, D');
    song.key = { fifths: -1, mode: 'major' };
    expect(body('fourChordPop', song)).toContain('Dm, B\u266D, F, C');
  });
  it('a lesson that names no chord keeps its words, and a step that is not the skill is never changed', () => {
    const song = M.buildSong('metal');
    expect(body('metal', song)).toBe(t('lesson.metal.skill.body'));
    expect(C.stepText('blues', 2, 'body', M.buildSong('blues'))).toBe(t('lesson.step2.body'));
  });
});

describe('the lessons list (section 7)', () => {
  const P = M.progress;
  it('Simple: Start here first, then the 10 in the starters\' order; no Pro lessons (v2, D0k, 11 December 2026)', () => {
    const rows = M.rows('simple', P.empty());
    // Was 12 with the two Pro lessons after them (23 before the ten starter styles were kept).
    expect(rows.length).toBe(10);
    expect(rows[0]).toEqual({ id: 'fourChordPop', pro: false, first: true, state: 'new', done: false, step: null, total: null });
    expect(rows.map((r) => r.id)).toEqual(App.presets.lessons.simple.map((l) => l.id));
    expect(rows.some((r) => r.pro)).toBe(false);
    expect(rows.filter((r) => r.first).length).toBe(1);
  });
  it('Pro: the same ten lessons; the two Pro lessons are not listed (was: the Pro lessons first)', () => {
    expect(M.rows('pro', P.empty()).map((r) => r.id)).toEqual(App.presets.lessons.simple.map((l) => l.id));
  });
  it('a kept record of a Pro lesson survives being read back, though the lesson is not listed', () => {
    expect(P.clean({ lessons: { classic: { done: true } } }).lessons.classic.done).toBe(true);
  });
  it('ticks for the finished lessons and the step of a lesson part way', () => {
    let rec = P.finish(P.empty(), 'gameLoop');
    rec = P.reach(rec, 'blues', 5, 'song-1');
    rec = P.reach(rec, 'fourChordPop', 1, 'song-2');
    const by = (id) => M.rows('simple', rec).filter((r) => r.id === id)[0];
    expect(by('gameLoop')).toMatchObject({ state: 'done', done: true, step: null });
    expect(by('blues')).toMatchObject({ state: 'part-way', done: false, step: 5, total: 8 });
    expect(App.ui.t('lessons.part-way', { n: by('blues').step, total: by('blues').total })).toBe('Step 5 of 8');
    // Step 1 is not "part way": nothing to carry on.
    expect(by('fourChordPop')).toMatchObject({ state: 'new', step: null });
    // A finished lesson started again keeps its tick and shows its step.
    rec = P.reach(P.startAgain(rec, 'gameLoop'), 'gameLoop', 3, 'song-3');
    expect(by('gameLoop')).toMatchObject({ state: 'part-way', done: true, step: 3 });
  });
  it('the Pro lessons are named by the help text', () => {
    expect(App.ui.t(M.nameId('classic'))).toBe('The tracker');
    expect(App.ui.t(M.nameId('timeline'))).toBe('The timeline');
  });
  it('a lesson\'s song is named "{lesson} lesson"', () => {
    expect(App.ui.t('lesson.song.name', { lesson: App.ui.t(M.nameId('blues')) })).toBe('Blues lesson');
  });
});

describe('where the card stands on a phone', () => {
  // A stand-in page: the elements' boxes as the page would give them.
  function root(layout, boxes) {
    return {
      getAttribute: (k) => (k === 'data-layout' ? layout : null),
      querySelector: (sel) => (boxes[sel] ? { getClientRects: () => [1], getBoundingClientRect: () => boxes[sel] } : null)
    };
  }
  const win = { innerHeight: 390 };
  it('below the top bar and the chips row, inside the window', () => {
    const at = C.phonePlace(root('phone', { '.topbar': { top: 0, bottom: 53, height: 53 }, '.write-bar': { top: 53, bottom: 105, height: 52 } }), win);
    expect(at.top).toBe(111);
    expect(at.top + at.maxHeight).toBeLessThanOrEqual(390 - 8);
  });
  it('a bar at the foot of the window does not push it down', () => {
    const at = C.phonePlace(root('phone', { '.topbar': { top: 0, bottom: 53, height: 53 }, '.write-bar': { top: 330, bottom: 390, height: 60 } }), win);
    expect(at.top).toBe(59);
  });
  it('anywhere but a phone, the style sheet places it', () => {
    expect(C.phonePlace(root('desktop', { '.topbar': { top: 0, bottom: 53, height: 53 } }), win)).toBe(null);
  });
});

// The label test (section 9): the 10 Simple lessons' words, as the card
// shows them, use no hex and no tracker term.
describe('the label test: the 10 Simple lessons\' words', () => {
  const t = App.ui.t;
  const TRACKER = /\b(hex|pattern|patterns|tracker|ornament|ornaments|sample|samples|instrument|instruments|envelope|register|effect|effects|order list|speed|tick|ticks)\b/i;
  const HEX = /(\b0x[0-9a-f]+\b|\$[0-9a-f]+\b|\b[0-9A-F]*\d[0-9A-F]*[A-F][0-9A-F]*\b|\b[0-9A-F]*[A-F][0-9A-F]*\d[0-9A-F]*\b)/;
  // A chord or note name with an octave (C5) is a note, not hex: none is in these words.
  it('every step, skill, name and done word of every Simple lesson', () => {
    const ids = App.presets.lessons.simple.map((l) => l.id);
    expect(ids.length).toBe(10); // was 21
    const texts = [];
    ids.forEach((id) => {
      const song = M.buildSong(id);
      const name = t(M.nameId(id));
      texts.push(['name ' + id, name]);
      texts.push(['song ' + id, t('lesson.song.name', { lesson: name })]);
      for (let n = 1; n <= M.total(id); n++) {
        const w = M.words(id, n);
        texts.push([id + ' ' + n + ' title', t(w.title)]);
        texts.push([id + ' ' + n + ' body', C.stepText(id, n, 'body', song)]);
        texts.push([id + ' ' + n + ' status', C.stepText(id, n, 'status', song)]);
      }
      texts.push(['done ' + id, t('lesson.done.skill', { skill: t(M.doneId(id)) })]);
      texts.push(['guide ' + id, t('lesson.done.guide', { page: C.guideName(id) })]);
      texts.push(['card ' + id, t('lesson.card', { lesson: name, n: 1, total: 8 })]);
      texts.push(['done title ' + id, t('lesson.done.title', { style: name })]);
    });
    ['lesson.done.body', 'lesson.resume', 'lesson.restart', 'lesson.restart.help', 'lesson.cannot', 'lessons.title', 'lessons.first', 'lessons.done', 'lessons.part-way',
      'lesson.count', 'lesson.cannot.notes', 'lesson.cannot.bar', 'lesson.cannot.block', 'lesson.cannot.room', 'lesson.step4.body.soft', 'lesson.safe',
      'simple.lesson.skip', 'simple.lesson.leave', 'lesson.spectrum.share', 'help.lessons', 'help.lessons.help', 'file.start', 'file.start.help'].forEach((id) => texts.push([id, t(id, { n: 2, total: 8, need: 4, what: 'x' })]));
    expect(texts.filter((x) => /^\[/.test(x[1]))).toEqual([]);
    expect(texts.filter((x) => TRACKER.test(x[1]))).toEqual([]);
    expect(texts.filter((x) => HEX.test(x[1]))).toEqual([]);
  });
  it('finds a tracker term or hex where there is one', () => {
    expect(TRACKER.test('Pick an instrument')).toBe(true);
    expect(HEX.test('type 7104 then 0F')).toBe(true);
    expect(HEX.test('Make bars 1 to 4 Am, F, C, G')).toBe(false);
  });
});
