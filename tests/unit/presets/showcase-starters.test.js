// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-028, EXP-012, BGN-007. The three showcase starters use the
// scene's features (D0k, 9 December 2026): Demo tune glides into its long
// notes (portamento) and its lead's fade is a volume slide; Game loop's
// lead flutters on and off and falls away on three phrase ends (a tone
// slide); Drum and bass's long Bass notes sink (a buzz slide). Notes,
// chords, tempo and form are as before; every frame of Demo tune's lead is
// as loud as before; PT3 plays every frame the same and the one complete
// player takes each, on the 128K and the Pentagon. A starter bar marks a note 'E4:2!name' with
// the tune's own mark (start-model.js).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
['src/ui/simple-model.js', 'src/ui/roll-model.js', 'src/ui/write-tools-model.js', 'src/ui/drum-model.js', 'src/ui/chord-model.js',
  'src/presets/part-sounds.js', 'src/presets/sound-library.js', 'src/ui/sounds-model.js', 'src/presets/beats.js', 'src/presets/chord-sets.js',
  'src/presets/styles.js', 'src/presets/songs.js', 'src/ui/start-model.js', 'src/presets/starter-tunes.js'].forEach((f) => load(f));
const { loadApp } = require('../../../scripts/app-loader.js');
const App = loadApp(['formats', 'export']);
const core = App.core;
const F = App.formats;
const S = App.ui.startModel;
const T = App.presets.starterTunes;
const MACHINES = ['ZX128', 'PENTAGON'];
const defs = ['list', 'awaiting', 'awaiting3', 'awaiting4'].flatMap((k) => T[k] || []);
const defOf = (id) => defs.find((d) => d.id === id);
const FEATURES = ['toneSlide', 'portamento', 'buzzSlide', 'onOff', 'baseNoise', 'soundFrom', 'patternFrom'];
const copy = (x) => JSON.parse(JSON.stringify(x));
// The tune as it was: its bars without the marks, without its own sounds.
function plainDef(def) {
  const d = Object.assign({}, def);
  delete d.marks; delete d.every; delete d.own;
  d.blocks = def.blocks.map((b) => Object.assign({}, b, { bars: b.bars.map((t) => t.replace(/!\w+/g, '')) }));
  return d;
}
// A song's notes with the features taken off.
function stripped(song) {
  const s = copy(song);
  s.patterns.forEach((p) => Object.keys(p.parts || {}).forEach((k) => (p.parts[k] || []).forEach((n) => FEATURES.forEach((f) => delete n[f]))));
  delete s.partSounds;
  // The parts' sounds are in the song's sounds list (FMT-033).
  delete s.palette;
  return s;
}
const notesWith = (song, part, field) => song.patterns.flatMap((p) => ((p.parts || {})[part] || []).filter((n) => n[field] !== undefined));
const channelOf = (seq, f, part) => [0, 1, 2].find((c) => seq.lanes[f] && seq.lanes[f][c] && seq.lanes[f][c].split('+').includes(part));

describe('a starter bar\'s note marks', () => {
  const def = { id: 'marks', key: 'C', tempo: 125, kit: 'chipKit', fill: { bass: 'octaves', chords: 'held' },
    sounds: { tune: 'leadPlain3', chords: 'padArp2', bass: 'bassBuzz8' }, order: ['A'], loop: 'A',
    marks: { fall: { toneSlide: { delay: 1, step: 2 } }, glide: { portamento: { delay: 1, step: 6 } } },
    blocks: [{ name: 'A', beat: 'game-1', chords: 'c:16', bars: ['C | C5:4 E5:4!fall G5:4!glide C6:4 ; bass=C2:16'] }] };
  it('a marked note takes its mark\'s fields; another note none', () => {
    const tune = S.buildStarterTune(def).patterns[0].parts.tune;
    expect(tune.map((n) => [n.note, n.toneSlide || null, n.portamento || null])).toEqual([
      [72, null, null], [76, { delay: 1, step: 2 }, null], [79, null, { delay: 1, step: 6 }], [84, null, null]]);
  });
  it('every: a part\'s notes without a mark of their own take it', () => {
    const tune = S.buildStarterTune(Object.assign({}, def, { every: { tune: 'glide' } })).patterns[0].parts.tune;
    expect(tune.map((n) => !!n.portamento)).toEqual([true, false, true, true]);
  });
  it('a mark the tune does not have, or on a rest, is a problem', () => {
    const bad = Object.assign({}, def, { blocks: [{ name: 'A', beat: 'game-1', chords: 'c:16', bars: ['C | C5:4!wobble E5:4 G5:4 C6:4 ; bass=C2:16'] }] });
    expect(S.tuneProblems(bad).join(' ')).toContain('there is no mark wobble');
    const rest = Object.assign({}, def, { blocks: [{ name: 'A', beat: 'game-1', chords: 'c:16', bars: ['C | -:4!fall E5:4 G5:4 C6:4 ; bass=C2:16'] }] });
    expect(S.tuneProblems(rest).join(' ')).toContain('only a note takes a mark');
  });
});

describe('the three showcase starters use the scene\'s features', () => {
  for (const id of ['demoTune', 'gameLoop', 'drumAndBass']) {
    it(`${id}: no problems; notes, chords, tempo, order and loop as before the features`, () => {
      expect(S.tuneProblems(defOf(id))).toEqual([]);
      const song = S.buildStarterTune(defOf(id));
      expect(core.validateSong(song).errors).toEqual([]);
      expect(stripped(song)).toEqual(stripped(S.buildStarterTune(plainDef(defOf(id)))));
    });
  }

  it('Demo tune: the lead glides into its long notes, from the note before', () => {
    const song = S.buildStarterTune(defOf('demoTune'));
    const glides = notesWith(song, 'tune', 'portamento');
    expect(glides.length).toBeGreaterThan(10);
    glides.forEach((n) => { expect(n.length).toBeGreaterThanOrEqual(8); expect(n.portamento).toEqual({ delay: 1, step: 6 }); });
  });

  it('Demo tune: the lead\'s fade is a volume slide, and every frame is the same as with the library\'s Slow fading lead (none quieter)', () => {
    const def = defOf('demoTune');
    const own = S.buildStarterTune(def);
    expect(core.partSoundsOf(own).tune.sound.volumeSlide.filter((v) => v === -1).length).toBe(6);
    const lib = S.buildStarterTune(Object.assign({}, def, { own: undefined }));
    for (const machine of MACHINES) {
      const target = (s) => Object.assign(copy(s), { target: Object.assign({}, s.target, { machine }) });
      expect(core.sequenceSong(target(own)).frames, machine).toEqual(core.sequenceSong(target(lib)).frames);
    }
  });

  it('Game loop: the first long note of the first three bars of B flutters (2 frames on, 1 off; five notes, with the bars played again), heard so on the chip', () => {
    const song = S.buildStarterTune(defOf('gameLoop'));
    const on = notesWith(song, 'tune', 'onOff');
    expect(on.length).toBe(5);
    const seq = core.sequenceSong(song);
    // B starts after A's 8 bars of 16 steps of 5 frames.
    const f0 = 8 * 16 * 5;
    const heard = [0, 1, 2, 3, 4, 5].map((i) => channelOf(seq, f0 + i, 'tune') !== undefined);
    expect(heard).toEqual([true, true, false, true, true, false]);
  });

  it('Game loop: three phrase ends fall away (four notes, with the bar played again): the Tune\'s tone period grows frame by frame (the pitch goes down)', () => {
    const song = S.buildStarterTune(defOf('gameLoop'));
    const falls = notesWith(song, 'tune', 'toneSlide');
    expect(falls.length).toBe(4);
    falls.forEach((n) => expect(n.toneSlide).toEqual({ delay: 1, step: 2 }));
    // The first, the end of bar 2 of A (G5, from step 28 for 4 steps of 5 frames).
    const seq = core.sequenceSong(song);
    const periods = [];
    for (let f = 28 * 5 + 1; f < 32 * 5 - 1; f++) {
      const c = channelOf(seq, f, 'tune');
      periods.push(seq.frames[f][2 * c] | (seq.frames[f][2 * c + 1] << 8));
    }
    for (let i = 1; i < periods.length; i++) expect(periods[i] - periods[i - 1], 'frame ' + i).toBe(2);
  });

  // As rewritten to its genre (genre-rewrites.md, 10 December 2026): the
  // second note of each pair of bars sinks, 11 notes (before, the 16-bar
  // tune's three, B's bar 2 a note of 64 frames, the period 29 up from its
  // frame 2 to its frame 60). The one measured: the Drop's bar 2, its C2 on
  // step 8 for 8 steps, found by the frames the sequencer gives each step
  // (a true tempo, 4 or 5 frames a step).
  it('Drum and bass: its long Bass notes sink: the buzz period grows as they hold, and the Bass keeps its buzz (no Lite version)', () => {
    const song = S.buildStarterTune(defOf('drumAndBass'));
    const sinks = notesWith(song, 'bass', 'buzzSlide');
    expect(sinks.length).toBe(11);
    sinks.forEach((n) => expect(n.buzzSlide).toEqual({ delay: 2, step: 1 }));
    const seq = core.sequenceSong(song);
    const drop = song.patterns.findIndex((p) => p.name === 'Drop');
    const at = (row) => seq.rows.find((r) => r.pattern === drop && r.row === row).frame;
    const from = at(24);
    const span = at(32) - from;
    expect(span >= 34 && span <= 36).toBe(true);
    const ep = (f) => seq.frames[f][11] | (seq.frames[f][12] << 8);
    expect(ep(from + 32) - ep(from + 2)).toBe(15);
    for (let f = from; f < from + span; f++) {
      const c = channelOf(seq, f, 'bass');
      expect(c !== undefined && (seq.frames[f][8 + c] & 0x10) !== 0, 'frame ' + f).toBe(true);
    }
  });

  for (const id of ['demoTune', 'gameLoop', 'drumAndBass']) {
    for (const machine of MACHINES) {
      it(`${id} on the ${machine === 'ZX128' ? '128K' : 'Pentagon'}: PT3 plays every frame the same and the one complete player takes it`, () => {
        const cut = core.loopCut(App.ui.exportModel.songFor(S.buildStarterTune(defOf(id)), machine));
        const r = F.exportPT3Any(cut);
        expect(r.ok).toBe(true);
        const back = F.importPT3(r.bytes);
        const want = core.sequenceSong(core.withInstrumentEnvelopes(cut)).chips[0];
        expect(F.comparePT3Frames(want, core.sequenceSong(back.song).frames, r.tuning ? r.tuning.largestCents : 0).exact).toBe(want.length);
        const g = F.buildGame(cut, { target: machine });
        expect(g.ok, g.id).toBe(true);
      });
    }
  }

  // Which features the PT3 file carries as PT3's own effects, read back
  // from it [M: 9 December 2026]: the glides as portamento on the Pentagon
  // (on the 128K the file's note table is not the app's, so they are
  // written frame by frame in samples, exactly); the falls as tone slides;
  // the sinks as envelope slides.
  const effectsOf = (id, machine) => {
    const r = F.exportPT3Any(core.loopCut(App.ui.exportModel.songFor(S.buildStarterTune(defOf(id)), machine)));
    const eff = {};
    JSON.stringify(F.importPT3(r.bytes).song.patterns, (k, v) => { if (k === 'effects' && Array.isArray(v)) v.forEach((x) => { eff[x.type] = (eff[x.type] || 0) + 1; }); return v; });
    return eff;
  };
  it('the PT3 files carry them as PT3\'s own effects where PT3 plays them the same', () => {
    expect(effectsOf('demoTune', 'PENTAGON').portamento > 0).toBe(true);
    MACHINES.forEach((m) => expect(effectsOf('gameLoop', m).slide > 0, m).toBe(true));
    MACHINES.forEach((m) => expect(effectsOf('drumAndBass', m).envelopeSlide > 0, m).toBe(true));
  });
});
