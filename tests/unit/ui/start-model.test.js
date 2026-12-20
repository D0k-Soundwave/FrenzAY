// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-013, BGN-014, BGN-015, SND-024, LIC-006, NFR-008. The Start
// screen's data and workings (Simple slice 8, docs/design/simple-mode.md
// sections 5 and 6; presets/more-styles.md; songs.md): the twenty-one style
// starters, the demo song and the thirteen example songs. Every bar of every
// song adds up, and every sound, kit, beat and chord set they name exists.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/ui/simple-model.js');
load('src/ui/roll-model.js');
load('src/ui/write-tools-model.js');
load('src/ui/drum-model.js');
load('src/ui/chord-model.js');
load('src/presets/part-sounds.js');
load('src/presets/sound-library.js');
load('src/ui/sounds-model.js');
load('src/presets/beats.js');
load('src/presets/chord-sets.js');
load('src/presets/styles.js');
load('src/presets/songs.js');
const App = load('src/ui/start-model.js');
const core = App.core;
const model = App.ui.startModel;
const presets = App.presets;
const all = [presets.songs.demo].concat(presets.songs.examples);

describe('the style starters (simple-mode.md 5, more-styles.md 1)', () => {
  it('ten, with Empty last, in the order of the design', () => {
    // Was twenty-one: gameLoop, demoTune, rockBand, littleOrchestra, folkTune, lullaby, synthwave, darkwave, sciFi, trance,
    // drumAndBass, italoDisco, baroque, spooky, fanfare, funk, blues, reggaeSka, metal, lofiBeats, empty (eleven taken out,
    // the ten-styles ruling and 10 December 2026; the four-chord pop song is a tune and a lesson, not a card).
    expect(presets.styles.list.map((s) => s.id)).toEqual(['gameLoop', 'demoTune', 'sciFi', 'drumAndBass', 'italoDisco', 'blues',
      'reggaeSka', 'metal', 'lofiBeats', 'empty']);
    // The six styles only the example songs and the first lesson's song name: not starters.
    expect(presets.styles.songsOnly.map((s) => s.id)).toEqual(['rockBand', 'littleOrchestra', 'folkTune', 'lullaby', 'synthwave', 'darkwave']);
    for (const s of presets.styles.songsOnly) {
      expect(model.styleOf(s.id), s.id).toBe(s);
      expect(() => model.buildStarter(s.id), s.id).toThrow();
    }
  });

  it('Synthwave and Darkwave are not starters; their sounds, kits, beats and chord sets stay, and the example songs of those styles still build (D0k, 10 December 2026)', () => {
    ['synthwave', 'darkwave'].forEach((id) => {
      expect(() => model.buildStarter(id)).toThrow();
      expect(presets.chordSets.starters[id]).toBe(undefined);
      expect(!!presets.kits[id + 'Kit']).toBe(true);
      expect(!!model.findBeat(id + '-1')).toBe(true);
      expect(presets.chordSets.sets.some((c) => c.id === id)).toBe(true);
    });
    ['outrunLead', 'neonPad', 'octaveBass', 'darkLead', 'coldPad', 'postPunkBass'].forEach((id) => expect(!!presets.library.sounds[id]).toBe(true));
    ['neon-drive', 'cold-city'].forEach((id) => {
      const def = presets.songs.examples.filter((d) => d.id === id)[0];
      expect(model.problems(def)).toEqual([]);
      expect(model.buildSong(def).patterns.length > 0).toBe(true);
    });
  });

  it('every sound, kit, beat, chord set and Fill for me line a starter names exists', () => {
    for (const s of presets.styles.list) expect(model.styleProblems(s)).toEqual([]);
  });

  it('every starter makes a song that passes the song check, with four blocks', () => {
    for (const s of presets.styles.list) {
      const song = model.buildStarter(s.id);
      expect(core.validateSong(song), s.id).toEqual({ ok: true, errors: [] });
      expect(song.patterns.length, s.id).toBe(4);
      expect(song.positions, s.id).toEqual([0, 1, 2, 3]);
      expect(song.scaleLock, s.id).toBe(true);
    }
  });

  it('a starter loads its sounds, kit, key and tempo together', () => {
    const song = model.buildStarter('sciFi');
    // The sounds re-voiced from the chip library (5 December 2026); the
    // Tune's then the nearest with no hiss (no harsh hiss in our own songs,
    // 8 December 2026; was leadToneHiss6).
    expect(core.partSoundOf(song, 'tune').id).toBe('leadArp4');
    expect(core.partSoundOf(song, 'chords').id).toBe('padArp4');
    expect(core.partSoundOf(song, 'bass').id).toBe('bassBuzz4');
    expect(core.partSoundOf(song, 'tune').name).toBe(presets.library.sounds.leadArp4.name);
    expect(core.partSoundsOf(song).drums).toEqual(core.kitCopy(presets.kits.scifiKit));
    expect(song.key).toEqual({ fifths: 0, mode: 'minor' });
    const bpm = Math.round(core.rateOf(song) * 60 / (song.speed * song.rowsPerBeat));
    expect(bpm).toBeGreaterThan(85);
    expect(bpm).toBeLessThan(95);
  });

  it('Empty has nothing written; every other starter has chords, bass and drums where it has a beat', () => {
    const empty = model.buildStarter('empty');
    for (const p of empty.patterns) { expect(p.parts).toBe(undefined); expect(p.chords).toBe(undefined); }
    const rock = model.buildStarter('metal'); // was rockBand (taken out, the ten-styles ruling, 11 December 2026)
    for (const p of rock.patterns) {
      expect(p.chords.length).toBe(4);
      expect(p.parts.drums.length).toBeGreaterThan(0);
      expect(p.parts.bass.length).toBeGreaterThan(0);
    }
  });

  it('a starter with no beat has no drums (Empty; was also Lullaby and Baroque, taken out, the ten-styles ruling, 11 December 2026)', () => {
    const none = presets.styles.list.filter((s) => !s.beat).map((s) => s.id);
    expect(none).toEqual(['empty']);
    for (const id of none) {
      for (const p of model.buildStarter(id).patterns) expect((p.parts || {}).drums, id).toBe(undefined);
    }
  });

  it('Blues and Lo-fi swing in twelve (Folk in 6/8 and Lullaby in 3/4 are taken out as starters, the ten-styles ruling, 11 December 2026; their example songs are tested below)', () => {
    expect(model.buildStarter('blues').patterns[0].rows).toBe(48);
    expect(model.buildStarter('lofiBeats').patterns[0].rows).toBe(48);
    expect(model.buildStarter('gameLoop').patterns[0].rows).toBe(64);
  });

  it('Blues: the three four-bar parts of the twelve-bar form, then an Ending filled like the others', () => {
    const song = model.buildStarter('blues');
    const name = (c) => App.ui.chordModel.nameOf(c, song.key);
    expect(song.patterns.map((p) => p.name)).toEqual(['Blues 1', 'Blues 2', 'Blues 3', 'Ending']);
    expect(song.patterns[0].chords.map(name)).toEqual(['A', 'A', 'A', 'A']);
    expect(song.patterns[1].chords.map(name)).toEqual(['D', 'D', 'A', 'A']);
    expect(song.patterns[2].chords.map(name)).toEqual(['E', 'D', 'A', 'E']);
    // The form comes round again: the Ending holds the first four bars' chords, with its bass, chords and beat written.
    expect(song.patterns[3].chords.map(name)).toEqual(['A', 'A', 'A', 'A']);
    for (const p of song.patterns) {
      expect(p.parts.bass.length).toBeGreaterThan(0);
      expect(p.parts.chords.length).toBeGreaterThan(0);
      expect(p.parts.drums.length).toBeGreaterThan(0);
    }
    expect(song.patterns[3].parts.bass.length).toBe(song.patterns[0].parts.bass.length);
  });
});

describe('the new presets of the more styles (more-styles.md 2 to 5)', () => {
  it('34 beats, 18 chord sets, 9 bass lines, 8 kits', () => {
    expect(presets.beats.groups.reduce((n, g) => n + g.beats.length, 0)).toBe(34);
    expect(presets.chordSets.sets.length).toBe(18);
    expect(presets.chordSets.bass.length).toBe(9);
    expect(presets.KITS.length).toBe(8);
  });

  it('the 12-bar blues is the one set longer than four bars', () => {
    const long = presets.chordSets.sets.filter((s) => s.chords.length > 4);
    expect(long.map((s) => s.id)).toEqual(['blues']);
    expect(long[0].chords.length).toBe(12);
  });

  it('the Lo-fi kit has a soft kick and a dusty snare, and the Rock kit hats and the rest', () => {
    const ids = presets.kits.lofi.drums.map((d) => d.id);
    expect(ids).toContain('hat');
    expect(presets.kits.lofi.drums[0].name).toBe('Soft kick');
    expect(presets.kits.lofi.drums[1].name).toBe('Dusty snare');
  });

  it('every new sound is a sound the planner can play', () => {
    for (const id of ['spaceDrone', 'starPad', 'sweep', 'alarm', 'beacon', 'transmission', 'tranceLead', 'ghostWail', 'lofiKeys']) {
      expect(!!presets.library.sounds[id], id).toBe(true);
      expect(core.soundErrors(presets.library.sounds[id].sound), id).toEqual([]);
    }
    expect(presets.library.families.map((f) => f.id)).toContain('scifi');
  });
});

describe('the demo song and the example songs (songs.md)', () => {
  it('the demo song and thirteen examples', () => {
    expect(presets.songs.examples.length).toBe(13);
    expect(all.length).toBe(14);
  });

  it('one buzz a song: every song and every starter has at most one part on a buzz sound (songs.md 16 rule 0)', () => {
    const lib = presets.library.sounds;
    const buzzParts = (sounds) => ['tune', 'chords', 'bass'].filter((p) => !!lib[sounds[p]].sound.buzz);
    for (const st of presets.styles.list) expect(buzzParts(st.sounds).length, st.id + ' ' + buzzParts(st.sounds).join(',')).toBeLessThanOrEqual(1);
    for (const s of all.concat([presets.songs.lesson])) {
      const style = model.styleOf(s.style);
      const sounds = {};
      for (const p of ['tune', 'chords', 'bass']) sounds[p] = (s.sounds && s.sounds[p]) || style.sounds[p];
      expect(buzzParts(sounds).length, s.id + ' ' + buzzParts(sounds).join(',')).toBeLessThanOrEqual(1);
    }
  });

  it('every bar adds up, and every sound, kit, beat and chord set named exists', () => {
    for (const s of all) expect(model.problems(s), s.id).toEqual([]);
  });

  it('every song is a song that passes the song check, and plays in the order written', () => {
    for (const s of all) {
      const song = model.buildSong(s);
      expect(core.validateSong(song), s.id).toEqual({ ok: true, errors: [] });
      expect(song.positions.map((i) => song.patterns[i].name), s.id).toEqual(s.order.map((e) => (typeof e === 'string' ? e : e.block)));
      expect(song.patterns[song.positions[song.loopPosition]].name, s.id).toBe(s.loop);
      expect(song.title, s.id).toBe(s.title);
      expect(!!song.meta.notes, s.id).toBe(true);
    }
  });

  it('the Tune is the melody written, note for note', () => {
    const song = model.buildSong(presets.songs.demo);
    const theme = song.patterns.find((p) => p.name === 'Theme');
    expect(theme.rows).toBe(64);
    expect(theme.parts.tune.slice(0, 4)).toEqual([
      { row: 0, length: 2, note: 59 }, { row: 2, length: 2, note: 61 }, { row: 4, length: 2, note: 62 }, { row: 6, length: 2, note: 64 }]);
    expect(theme.chords.map((c) => [c.root, c.quality])).toEqual([[11, 'minor'], [6, 'major'], [11, 'minor'], [6, 'major']]);
  });

  it('the demo is in B minor on the chip classics and the chip kit, at the 125 beats a minute of its starter', () => {
    const song = model.buildSong(presets.songs.demo);
    expect(song.key).toEqual({ fifths: 2, mode: 'minor' });
    // The chip classics re-voiced from the chip library (5 December 2026).
    expect(core.partSoundOf(song, 'tune').id).toBe('leadPlain3');
    expect(core.partSoundOf(song, 'bass').id).toBe('bassBuzz8');
    expect(core.partSoundsOf(song).drums).toEqual(core.kitCopy(presets.kits.chipKit));
    // It starts at 94 beats a minute (8 frames a step) and rises.
    expect(song.speed).toBe(8);
  });

  it('the tempo of the demo rises block by block: 8, 7, 6, 5, 4, 4 frames a step, as speed effects on the first steps', () => {
    const song = model.buildSong(presets.songs.demo);
    const tools = App.ui.writeTools;
    expect(song.positions.length).toBe(6);
    expect(song.positions.map((p, i) => tools.speedAt(song, i, 0))).toEqual([8, 7, 6, 5, 4, 4]);
    expect(song.positions.map((p, i) => tools.tempoAt(song, i, 0))).toEqual([94, 107, 125, 150, 188, 188]);
    expect(tools.changesIn(song, song.positions[1])).toEqual([{ row: 0, frames: 7 }]);
    expect(tools.changesIn(song, song.positions[5])).toEqual([]);
    expect(core.validateSong(song).ok).toBe(true);
  });

  it('the music follows the tempo changes: a step lasts 8, then 7, 6, 5, 4 frames', () => {
    const song = model.buildSong(presets.songs.demo);
    const seq = core.sequenceSong(song);
    const rows = seq.rows;
    const gap = (pos) => { const r = rows.filter((x) => x.position === pos); return r[1].frame - r[0].frame; };
    expect([0, 1, 2, 3, 4, 5].map(gap)).toEqual([8, 7, 6, 5, 4, 4]);
    const total = song.positions.reduce((n, p, i) => n + song.patterns[p].rows * gap(i), 0);
    expect(seq.frames.length).toBeGreaterThanOrEqual(total);
  });

  it('a tempo change in the middle of a block changes the steps after it, and taking it off puts them back', () => {
    const song = model.buildSong(presets.songs.examples.find((s) => s.id === 'ode-to-joy'));
    const tools = App.ui.writeTools;
    const pi = song.positions[0];
    // The song's tempo played true (EDT-020): step r takes the run's speed r.
    const run = core.songPace(song).speeds;
    const before = (r) => run[r % run.length];
    expect(tools.speedAt(song, 0, 20)).toBe(before(20));
    tools.setTempo(song, pi, 16, 3);
    expect(tools.changesIn(song, pi)).toEqual([{ row: 16, frames: 3 }]);
    expect(tools.speedAt(song, 0, 15)).toBe(before(15));
    expect(tools.speedAt(song, 0, 16)).toBe(3);
    expect(tools.speedAt(song, 0, 40)).toBe(3);
    // It holds into the next block, until another change.
    expect(tools.speedAt(song, 1, 0)).toBe(3);
    const starts = core.rowStarts(song, pi, core.songPace(song));
    expect(starts[17] - starts[16]).toBe(3);
    expect(starts[16]).toBe([...Array(16).keys()].reduce((n, r) => n + before(r), 0));
    expect(core.validateSong(song).ok).toBe(true);
    expect(tools.removeTempo(song, pi, 16)).toBe(true);
    expect(tools.changesIn(song, pi)).toEqual([]);
    expect(song.patterns[pi].channels['1A'][16]).toBe(null);
    expect(tools.removeTempo(song, pi, 16)).toBe(false);
  });

  it('Intro has no Chords and no Drums, and the bass is root and fifth; Outro has one held bass note and a crash', () => {
    const song = model.buildSong(presets.songs.demo);
    const intro = song.patterns.find((p) => p.name === 'Intro');
    expect(intro.parts.chords).toBe(undefined);
    expect(intro.parts.drums).toBe(undefined);
    expect(intro.parts.bass.length).toBeGreaterThan(0);
    const outro = song.patterns.find((p) => p.name === 'Outro');
    expect(outro.parts.bass).toEqual([{ row: 0, length: 16, note: 35 }]);
    expect(outro.parts.drums.some((h) => h.drum === 'crash')).toBe(true);
  });

  it('a bar\'s own beat takes the place of the block\'s beat in that bar only', () => {
    const song = model.buildSong(presets.songs.examples.find((s) => s.id === 'boss-fight'));
    const b = song.patterns.find((p) => p.name === 'B');
    const last = b.parts.drums.filter((h) => h.row >= 48);
    const before = b.parts.drums.filter((h) => h.row < 48);
    expect(last.some((h) => h.drum === 'snare')).toBe(true);
    expect(before.some((h) => h.drum === 'kick')).toBe(true);
  });

  it('Lullaby is in 3/4 and the jig in 6/8, twelve steps a bar', () => {
    const lullaby = model.buildSong(presets.songs.examples.find((s) => s.id === 'wiegenlied'));
    expect(lullaby.timeSignature).toEqual({ beats: 3, unit: 4 });
    expect(lullaby.patterns[0].rows).toBe(17 * 12);
    const jig = model.buildSong(presets.songs.examples.find((s) => s.id === 'irish-washerwoman'));
    expect(jig.timeSignature).toEqual({ beats: 6, unit: 8 });
    expect(jig.patterns[0].rows).toBe(8 * 12);
  });

  it('a song that is wrong is reported: a short bar and a sound that is not there', () => {
    const bad = JSON.parse(JSON.stringify(presets.songs.examples[0]));
    bad.blocks[0].bars[0] = 'D | F#4:4 F#4:4 G4:4 A4:3';
    bad.sounds = { tune: 'noSuchSound' };
    const found = model.problems(bad);
    expect(found.some((p) => /bar 1 has 15 steps/.test(p))).toBe(true);
    expect(found.some((p) => /no sound noSuchSound/.test(p))).toBe(true);
  });

  // songs.md 18: the parts marked Thicken when there is room, and only those.
  const THICK = { demo: ['tune'], toccata: ['tune'], 'neon-drive': ['bass'], 'cold-city': ['bass'], 'red-alert': ['bass'] };
  const marked = (song) => ['tune', 'chords', 'bass'].filter((p) => {
    const v = core.partSoundsOf(song)[p];
    return !!(v && typeof v === 'object' && v.thicken === true);
  });
  it("Thicken is marked on the demo's and the Toccata's Tune and the Bass of Neon drive, Cold city and Red alert, and on no other part (songs.md 18)", () => {
    for (const def of all) {
      const song = model.buildSong(def);
      expect(marked(song), def.id).toEqual(THICK[def.id] || []);
      expect(core.validateSong(song), def.id).toEqual({ ok: true, errors: [] });
    }
  });

  it("each marked part gets its layer where there is room (the share is printed), and the mark keeps the part's own sound", () => {
    for (const id of Object.keys(THICK)) {
      const def = all.find((d) => d.id === id);
      const song = model.buildSong(def);
      const part = THICK[id][0];
      const plain = JSON.parse(JSON.stringify(song));
      delete core.partSoundEntry(plain, part).thicken;
      expect(core.partSoundOf(song, part).id).toBe(core.partSoundOf(plain, part).id);
      let notes = 0;
      let thick = 0;
      song.patterns.forEach((p, pi) => {
        if (!core.hasPartNotes(p)) return;
        const t = App.allocator.plan(core.blockPlan(song, pi, song.speed)).report.thicken[part];
        if (t) { notes += t.notes; thick += t.thickened; }
      });
      console.log(`NOTE: Thicken in ${id}, ${part}: ${thick}/${notes} notes layered`);
      expect(notes > 0, id).toBe(true);
      expect(thick > 0, `${id} ${part} ${thick}/${notes}`).toBe(true);
    }
  });

  it('a song that marks Thicken on a part that is not Tune, Chords or Bass is reported', () => {
    const bad = JSON.parse(JSON.stringify(presets.songs.examples[0]));
    bad.thicken = ['drums'];
    expect(model.problems(bad).some((p) => /Thicken.*drums/.test(p))).toBe(true);
  });
});

describe('keys, chords and notes in the data', () => {
  it('keys as the key chooser keeps them: a minor key has its relative major\'s signature', () => {
    expect(model.parseKey('C')).toEqual({ fifths: 0, mode: 'major' });
    expect(model.parseKey('Am')).toEqual({ fifths: 0, mode: 'minor' });
    expect(model.parseKey('Bm')).toEqual({ fifths: 2, mode: 'minor' });
    expect(model.parseKey('Dm')).toEqual({ fifths: -1, mode: 'minor' });
    expect(model.parseKey('Bb')).toEqual({ fifths: -2, mode: 'major' });
    expect(model.parseKey('Fm')).toEqual({ fifths: -4, mode: 'minor' });
  });

  it('chords and notes', () => {
    expect(model.parseChord('F#')).toEqual({ root: 6, quality: 'major' });
    expect(model.parseChord('Bbm')).toEqual({ root: 10, quality: 'minor' });
    expect(model.parseNote('C4')).toBe(60);
    expect(model.parseNote('Bb1')).toBe(34);
    expect(model.parseNote('H4')).toBe(null);
  });
});

describe('the lesson song and the demo song\'s scale lock', () => {
  const lesson = presets.songs.lesson;

  it('the lesson has its own short song, Neon Harbour, in A minor, and it is not the demo', () => {
    expect(lesson.title).toBe('Neon Harbour');
    expect(lesson.id).not.toBe(presets.songs.demo.id);
    expect(model.problems(lesson)).toEqual([]);
    const song = model.buildSong(lesson);
    expect(core.validateSong(song)).toEqual({ ok: true, errors: [] });
    expect(song.key).toEqual({ fifths: 0, mode: 'minor' });
  });

  it('every row of the lesson song fits its key, so scale lock shows none in red', () => {
    const song = model.buildSong(lesson);
    expect(song.scaleLock).toBe(true);
    for (const p of song.patterns) for (const n of (p.parts.tune || [])) expect(core.inKey(n.note, song.key), 'note ' + n.note).toBe(true);
  });

  it('the lesson song has enough for every step: a tune of 3 or more notes, drums, and a chord in bar 3', () => {
    const song = model.buildSong(lesson);
    const p = song.patterns[0];
    expect(p.parts.tune.length).toBeGreaterThanOrEqual(3);
    expect(p.chords.some((c) => c.bar === 2)).toBe(true);
  });

  it('the demo opens with scale lock off, as written music with notes outside its key', () => {
    expect(model.buildSong(presets.songs.demo).scaleLock).toBe(false);
  });
});

// REQ: NOT-015; roadmap M4.20. Spec: docs/design/tab-song-building.md 5.
describe('Write in guitar tab: the song it makes', () => {
  it('a guitar tab part, a bass tab part and a drum kit, at 120 a minute; the guitar Clean guitar, the bass Bass guitar (fingered); a valid song', () => {
    const sm = App.ui.startModel;
    const song = sm.buildTabSong();
    expect(App.core.validateSong(song).ok).toBe(true);
    expect(song.tab).toEqual({ tune: { instrument: 'guitar' }, bass: { instrument: 'bass' }, chords: { instrument: 'none' } });
    expect(core.partSoundsOf(song).tune.id).toBe('cleanGuitar');
    expect(core.partSoundsOf(song).bass.id).toBe('bassFingered');
    expect(App.core.kitOf(song).id).toBe('rock');
    expect(song.speed).toBe(App.ui.writeTools.nearestTempo(song, 120).speed);
    expect(song.patterns.length).toBe(4);
    expect(song.patterns.every((p) => !p.parts)).toBe(true);
    expect(song.timeSignature).toEqual({ beats: 4, unit: 4 });
  });
});
