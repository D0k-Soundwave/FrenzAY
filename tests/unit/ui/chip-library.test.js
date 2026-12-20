// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-009, SND-012, SND-026, LIC-006, NFR-008. The chip library: the 210
// sounds chosen by ear from the scene shortlist (5 December 2026), in
// families by kind and groups by type, first in the library; the sounds
// there before stay after them, marked as the earlier group. Each new sound
// has the standard fade where its lines end without one, a name unique in
// its family, and is heard on every key the audition offers (the keyboard,
// the example, the hover), with the pure-buzz rule: a melodic buzz sound's
// tone-only version sounds wherever its buzz plays. Names are short (D0k,
// 6 December 2026): at most three words, the family's word last, no
// numbers; where two sounds of a family came out with the same short name
// and the re-voice measure could not tell them apart, only the louder as
// picked is kept (the near twins below), and everything that used the other
// moved to it.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');

const App = load('src/ui/my-sounds-model.js');
load('src/ui/sounds-model.js');
const core = App.core;
const lib = App.presets.library;
const mine = App.ui.mySoundsModel;
const sm = App.ui.soundsModel;

const KINDS = ['lead', 'bass', 'pad', 'kick', 'snare', 'hat', 'effect'];
const TYPES = ['plain', 'arp', 'buzz', 'toneHiss', 'hiss'];
const EARLIER = ['chip', 'band', 'orchestra', 'folk', 'keys', 'synth', 'scifi', 'kits'];
const DRUM = { kick: true, snare: true, hat: true };
// D0k's picks [M: his exported picks, 5 December 2026]: lead 40, bass 30, kick 30, snare 30, hat 30, effect 30, pad 20.
const PICKS = { lead: 40, bass: 30, pad: 20, kick: 30, snare: 30, hat: 30, effect: 30 };
// The near twins removed, each with the sound kept in its place [M: same
// short name, re-voice distance under 1.0, 6 December 2026].
const TWINS = { leadPlain2: 'leadPlain1', leadPlain10: 'leadPlain3', leadPlain4: 'leadPlain6', leadPlain5: 'leadPlain6', leadToneHiss7: 'leadToneHiss6',
  leadToneHiss5: 'leadToneHiss6', leadPlain8: 'leadToneHiss6', leadToneHiss9: 'leadToneHiss8', leadArp5: 'leadArp4', leadBuzz5: 'leadBuzz3', leadBuzz9: 'leadBuzz7',
  bassPlain2: 'bassPlain3', bassPlain4: 'bassToneHiss4', bassBuzz3: 'bassBuzz4', bassBuzz5: 'bassBuzz7', bassToneHiss6: 'bassToneHiss7',
  padPlain7: 'padPlain6', padBuzz2: 'padBuzz1', kickPlain7: 'kickPlain5', kickToneHiss5: 'kickArp6',
  hatHiss4: 'hatHiss3', hatHiss5: 'hatHiss3', hatHiss7: 'hatHiss6', effectToneHiss3: 'effectToneHiss2', effectHiss3: 'effectHiss4' };
// Taken out by D0k's marks on the style sounds page (8 December 2026): the
// Medium bright snare, which no shipped song used. The snares were 30.
const RULED_OUT = { snareToneHiss2: 'snare' };
const KEPT = { lead: 29, bass: 25, pad: 18, kick: 28, snare: 29, hat: 27, effect: 28 };
// A sound's name ends on its family's word; an effect is a "zap" (help text BL).
const NOUN = { lead: 'lead', bass: 'bass', pad: 'pad', kick: 'kick', snare: 'snare', hat: 'hat', effect: 'zap' };
// The standard fade: the shortlist page's default release, 2 frames a step [M: the commonest fade of the library before, 34 of 74, 3 December 2026].
const FADE = 2;
// The one drum left without the fade: a one-step hit of it would ring 24
// frames past its end [C: level 12 at the end of a 6-frame step x 2 frames a step].
const NO_FADE = ['snareArp8'];
// The buzz sounds whose standard fade was played on the tone after the buzz
// (a change of timbre in the tail, the strange ending D0k rejected): their
// release is cut, as every buzz sound's is (his ruling, 8 December 2026);
// their Lite keeps the standard fade [M: 8 December 2026, each held 1 s at
// the bottom of its range, tests/unit/presets/style-designs.test.js].
// The Round lead, the Round breathy lead and the Saw bass, whose release went
// on in the buzz after the note, are cut too (D0k's ruling, 9 December 2026:
// the 8 December rule for every buzz sound).
const BUZZ_CUT = ['leadBuzz8', 'bassBuzz1', 'bassBuzz2', 'bassBuzz6', 'padBuzz1', 'padBuzz4', 'effectBuzz2', 'effectBuzz6', 'effectBuzz7',
  'leadBuzz4', 'leadBuzz6', 'bassBuzz8'];

const family = (id) => lib.families.find((f) => f.id === id);
const chipSounds = () => KINDS.flatMap((k) => family(k).sounds.map((id) => lib.sounds[id]));

function levels(volume) {
  const [a, b] = volume.split('|');
  const lv = (a + (b || '')).split('').map((c) => parseInt(c, 16));
  return { levels: lv, loop: b === undefined ? -1 : a.length };
}
const heldLevel = (s) => { const v = levels(s.volume); return Math.max.apply(null, v.loop < 0 ? [v.levels[v.levels.length - 1]] : v.levels.slice(v.loop)); };

describe('the families', () => {
  it('the seven new families first, by kind, then the earlier ones, the drum kits last', () => {
    expect(lib.families.map((f) => f.id)).toEqual(KINDS.concat(EARLIER));
  });
  it('as many sounds as D0k picked of each kind, less the near twins removed and the one he ruled out: 184 of the 210', () => {
    const counts = {};
    KINDS.forEach((k) => { counts[k] = family(k).sounds.length; });
    expect(counts).toEqual(KEPT);
    const removed = {};
    Object.keys(TWINS).forEach((id) => { const k = /^[a-z]+/.exec(id)[0]; removed[k] = (removed[k] || 0) + 1; });
    Object.keys(RULED_OUT).forEach((id) => { const k = RULED_OUT[id]; removed[k] = (removed[k] || 0) + 1; expect(lib.sounds[id], id).toBe(undefined); });
    KINDS.forEach((k) => expect(KEPT[k] + (removed[k] || 0), k).toBe(PICKS[k]));
    expect(chipSounds().length).toBe(184);
  });
  it('a near twin removed is gone from the library; the sound kept in its place is there, of its family', () => {
    Object.keys(TWINS).forEach((id) => {
      expect(lib.sounds[id], id).toBe(undefined);
      const kept = lib.sounds[TWINS[id]];
      expect(!!kept, TWINS[id]).toBe(true);
      expect(kept.family, id).toBe(/^[a-z]+/.exec(id)[0]);
    });
  });
  it('each family in groups by type, in the order plain, arpeggio, buzz, tone and hiss, hiss', () => {
    KINDS.forEach((k) => {
      const f = family(k);
      const ids = f.groups.map((g) => g.id);
      expect(ids.every((g) => TYPES.includes(g)), k).toBe(true);
      expect(ids, k).toEqual(TYPES.filter((g) => ids.includes(g)));
      expect(f.groups.flatMap((g) => g.sounds), k).toEqual(f.sounds);
    });
    expect(family('lead').groups.map((g) => [g.id, g.sounds.length])).toEqual([['plain', 5], ['arp', 9], ['buzz', 8], ['toneHiss', 7]]);
  });
  it('the sounds there before are marked as the earlier group, the new ones are not', () => {
    EARLIER.forEach((id) => expect(family(id).earlier, id).toBe(true));
    KINDS.forEach((id) => expect(!!family(id).earlier, id).toBe(false));
  });
  it('every family and group has its words, the ids of help text BL', () => {
    const sm = App.ui.soundsModel;
    KINDS.forEach((k) => {
      expect(sm.familyKey(k), k).toBe('library.family.' + k);
      expect(App.ui.hasString(sm.familyKey(k)), k).toBe(true);
      family(k).groups.forEach((g) => expect(App.ui.hasString(sm.groupKey(g.id)), g.id).toBe(true));
    });
    expect(['plain', 'arp', 'buzz', 'toneHiss', 'hiss'].map(sm.groupKey)).toEqual(['library.group.plain', 'library.group.arpeggio', 'library.group.buzz', 'library.group.tone-hiss', 'library.group.hiss']);
    expect(App.ui.hasString('library.earlier')).toBe(true);
    // The earlier families keep their own ids.
    expect(sm.familyKey('chip')).toBe('sounds.family.chip');
  });
  it('is loaded on first use, before the rest of the library, with every group that loads the library', () => {
    expect(App.files.start.includes('src/presets/chip-library.js')).toBe(false);
    Object.keys(App.files.onDemand).forEach((g) => {
      const list = App.files.onDemand[g];
      const at = list.indexOf('src/presets/sound-library.js');
      if (at === -1) return;
      expect(list.indexOf('src/presets/chip-library.js'), g).toBe(at - 1);
    });
  });
});

describe('every new sound', () => {
  const all = chipSounds();
  it('is one the planner plays, with a family, a name unique in it and a range', () => {
    const ids = {};
    all.forEach((s) => {
      expect(core.soundErrors(s.sound), s.id).toEqual([]);
      expect(KINDS.includes(s.family), s.id).toBe(true);
      // At most three words, no numbers, the family's word last.
      expect(/^[A-Z][a-z]+( [a-z]+){0,2}$/.test(s.name), s.id + ' ' + s.name).toBe(true);
      expect(s.name.split(' ').pop(), s.id + ' ' + s.name).toBe(NOUN[s.family]);
      expect(s.range[0] < s.range[1] && s.range[0] >= core.NOTE_MIN && s.range[1] <= core.NOTE_MAX, s.id).toBe(true);
      ids[s.id] = (ids[s.id] || 0) + 1;
    });
    KINDS.forEach((k) => {
      const names = family(k).sounds.map((id) => lib.sounds[id].name);
      expect(new Set(names).size, k).toBe(names.length);
    });
    expect(Object.values(ids).every((n) => n === 1)).toBe(true);
    // and the seven sounds made for the style palettes' gaps (style-palettes.md 4),
    // less the Vinyl crackle, the Lo-fi kit's drum since 8 December 2026 (111 + 185 + 7 before),
    // and less the three D0k's marks took out the same day: the Octave buzz bass and the Pan
    // pipes (earlier sounds) and the Medium bright snare (a chip library sound; 111 + 185 + 6 before)
    expect(Object.keys(lib.sounds).length).toBe(109 + 184 + 6);
  });
  it('has the standard fade where its lines end without one, except the drum it would make ring on and the buzz sounds it would play on the tone', () => {
    all.forEach((s) => {
      if (NO_FADE.includes(s.id)) { expect(s.sound.fade, s.id).toBe(undefined); expect(heldLevel(s.sound) > 0, s.id).toBe(true); return; }
      if (BUZZ_CUT.includes(s.id)) {
        expect(!!s.sound.buzz, s.id).toBe(true);
        expect(s.sound.fade, s.id).toBe(undefined);
        expect(s.sound.lite.fade, s.id).toBe(FADE);
        return;
      }
      if (heldLevel(s.sound) > 0) expect(s.sound.fade, s.id).toBe(FADE);
      else expect(s.sound.fade, s.id).toBe(undefined);
    });
  });
  it('is told by its family as its category', () => {
    all.forEach((s) => expect(mine.builtInCategory(s), s.id).toBe(s.family));
  });
  it('a melodic buzz sound has a tone-only version heard wherever its buzz plays', () => {
    all.filter((s) => s.sound.buzz && !DRUM[s.family]).forEach((s) => expect(core.liteCoversBuzz(s.sound), s.id).toBe(true));
  });
});

describe('the audition: every new sound is heard on every key it offers', () => {
  const MACHINE = 'ZX128';
  const CLOCK = core.CLOCKS[MACHINE];
  // "Silence": a peak at or below -100 dBFS [M: the scene shortlist's key
  // check, silence -264 dBFS or lower and the quietest real note -70 dBFS, 3 December 2026].
  const SILENT = Math.pow(10, -100 / 20);
  // Held 20 frames, heard 25 [A: as tests/unit/allocator/pure-buzz.test.js].
  const HELD = 20;
  const LENGTH = 25;
  function peakOf(sound, note) {
    const frames = App.allocator.plan({ machine: MACHINE, length: LENGTH,
      parts: { tune: { sound: sound, loudness: 15, notes: [{ note: note, on: 0, off: HELD }] } } }).frames;
    const out = App.engine.renderOffline(frames.map((f) => Array.prototype.slice.call(f)),
      { rate: 50.02, sampleRate: 44100, clock: CLOCK, chipType: 'AY', stereo: 'MONO', machine: MACHINE });
    let peak = 0;
    for (let i = 0; i < out.left.length; i++) peak = Math.max(peak, Math.abs(out.left[i]));
    return peak;
  }
  // Every key of every song: twelve homes, major and minor.
  const KEYS = [];
  for (let f = -6; f <= 5; f++) ['major', 'minor'].forEach((mode) => KEYS.push({ fifths: f, mode: mode }));
  // The notes the audition can play of a sound: the small keyboard (two
  // octaves from the C at or below its root), its example and the hover.
  function offered(entry) {
    const notes = new Set();
    const cat = mine.builtInCategory(entry);
    KEYS.forEach((key) => {
      const root = mine.rootOf(key, entry.range);
      const low = 12 * Math.floor(root / 12);
      for (let k = 0; k <= 24; k++) notes.add(low + k);
      const ex = mine.example(cat, entry.sound, { root: root, minor: key.mode === 'minor' });
      Object.values(ex.parts || {}).forEach((list) => list.forEach((n) => notes.add(n.note)));
      const song = { key: key };
      ['tune', 'bass', 'chords'].forEach((p) => sm.previewParts(song, p, entry)[p].forEach((n) => notes.add(n.note)));
    });
    return Array.from(notes).sort((a, b) => a - b);
  }
  it('the keyboard opens on the sound\'s own octave', () => {
    chipSounds().forEach((s) => {
      const root = mine.rootOf({ fifths: 0, mode: 'major' }, s.range);
      expect(root >= s.range[0] && root <= s.range[1], s.id).toBe(true);
    });
  });
  it('no offered key is silent', () => {
    const silent = [];
    chipSounds().forEach((s) => {
      offered(s).forEach((n) => { if (!(peakOf(s.sound, n) > SILENT)) silent.push(s.id + ' at ' + n); });
    });
    expect(silent).toEqual([]);
  });
});

describe('a song holds only what it uses', () => {
  const idsIn = (text) => Object.keys(lib.sounds).filter((id) => text.indexOf('"' + id + '"') !== -1);
  it('choosing a library sound for a part copies that one sound into the song', () => {
    const song = core.createSong({ rows: 16 });
    const pick = lib.sounds[family('bass').sounds[3]];
    expect(sm.useSound(song, 'bass', pick)).toBe(true);
    expect(Object.keys(core.partSoundsOf(song))).toEqual(['bass']);
    // Held as its written lane form at the song's clock, its settings as labels (FMT-032).
    expect(core.partSoundsOf(song).bass).toEqual({ id: pick.id, name: pick.name, sound: core.soundForm.store(pick.sound, song.target.clock) });
    // A copy: a change to the song's sound leaves the library's alone.
    expect(core.partSoundsOf(song).bass.sound === pick.sound).toBe(false);
    expect(idsIn(JSON.stringify(song))).toEqual([pick.id]);
  });
  it('choosing another sound for the part replaces it, nothing else stays', () => {
    const song = core.createSong({ rows: 16 });
    sm.useSound(song, 'tune', lib.sounds[family('lead').sounds[0]]);
    const next = lib.sounds[family('lead').sounds[5]];
    sm.useSound(song, 'tune', next);
    expect(idsIn(JSON.stringify(song))).toEqual([next.id]);
  });
});
