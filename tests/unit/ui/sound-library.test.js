// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-012, SND-015, SND-023, LIC-006, NFR-008. The sound library of the
// Sounds stage (Simple slice 5, board desktop-20): the four real-instrument
// sets of docs/design/presets/real-instruments.md, the chip classics of
// chip-classics.md and the synthwave and darkwave sounds of
// synthwave-darkwave.md, each as the planner plays it, with its range; the
// drum kits as one choice each. Loaded on first use.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/presets/sound-library.js');
const core = App.core;
const lib = App.presets.library;

const family = (id) => lib.families.find((f) => f.id === id);
const names = (id) => family(id).sounds.map((s) => lib.sounds[s].name);

describe('the families (simple-mode.md 5, real-instruments.md 6)', () => {
  it('in the order of the board, with the drum kits last, after the chip library (tests/unit/ui/chip-library.test.js)', () => {
    expect(lib.families.filter((f) => f.earlier).map((f) => f.id)).toEqual(['chip', 'band', 'orchestra', 'folk', 'keys', 'synth', 'scifi', 'kits']);
    expect(lib.families.slice(-8).every((f) => f.earlier)).toBe(true);
  });

  it('as many sounds as the design files write, and the sounds made for the gaps of the style palettes', () => {
    const counts = {};
    for (const f of lib.families.filter((x) => x.earlier)) counts[f.id] = f.sounds.length;
    // The gaps (docs/research/style-palettes.md 4), each last in its family:
    // the Palm-muted chug (band); the Tuned timpani and the Trill (orchestra);
    // the Grace note (folk); the Clavinet and the Organ bubble (keys). The
    // Vinyl crackle is the Lo-fi kit's drum (D0k, 8 December 2026; keys 14 + 3 before).
    // D0k's marks the same day took out the Octave buzz bass (chip, 33 before)
    // and the Pan pipes (folk, 14 + 1 before).
    expect(counts).toEqual({ chip: 32, band: 11 + 1, orchestra: 19 + 2, folk: 13 + 1, keys: 14 + 2, synth: 14, scifi: 6, kits: 8 });
  });

  it('the Orchestra in the order of real-instruments.md 4.2', () => {
    expect(names('orchestra')).toEqual(['Violin', 'Viola', 'Cello', 'Double bass (bowed)', 'Pizzicato strings', 'String section',
      'Flute', 'Piccolo', 'Clarinet', 'Oboe', 'Bassoon', 'Trumpet', 'Trombone', 'French horn', 'Tuba', 'Harp', 'Glockenspiel',
      'Tubular bell', 'Choir "aah"',
      // then the style palettes' gaps
      'Tuned timpani', 'Trill']);
  });

  it('the chip classics in their six groups (chip-classics.md 9), less the Octave buzz bass (D0k marks, 8 December 2026)', () => {
    expect(lib.sounds.octaveBuzzBass).toBe(undefined);
    expect(family('chip').groups.map((g) => [g.id, g.sounds.length])).toEqual([
      ['buzzBass', 6], ['buzzLead', 4], ['squareLead', 8], ['chordPad', 6], ['gated', 4], ['moving', 4]]);
    expect(family('chip').groups.flatMap((g) => g.sounds)).toEqual(family('chip').sounds);
  });

  it('the drum kits are the eight kits the drum grid plays, as one choice each', () => {
    expect(family('kits').sounds).toEqual(App.presets.KITS);
    expect(family('kits').kits).toBe(true);
  });
});

describe('withdrawn sounds (25 November 2026, pending D0k)', () => {
  it('Acid bass and Detuned lead are not in the library', () => {
    expect(lib.sounds.acidBass).toBe(undefined);
    expect(lib.sounds.detunedLead).toBe(undefined);
    expect(Object.values(lib.sounds).some((s) => s.name === 'Acid bass' || s.name === 'Detuned lead')).toBe(false);
  });
});

describe('every sound there before the chip library', () => {
  const all = Object.values(lib.sounds).filter((s) => lib.families.some((f) => f.earlier && f.id === s.family));

  it('is one the planner plays, with an id, a name, a family and a range low to high', () => {
    // The Vinyl crackle is the Lo-fi kit's drum (8 December 2026; 111 + 7 before);
    // the Octave buzz bass and the Pan pipes out by D0k's marks (the same day; 111 + 6 before).
    expect(all.length).toBe(109 + 6);
    for (const s of all) {
      expect(core.soundErrors(s.sound), s.id).toEqual([]);
      expect(typeof s.name === 'string' && s.name.length > 0, s.id).toBe(true);
      expect(lib.families.some((f) => f.id === s.family && f.sounds.includes(s.id)), s.id).toBe(true);
      if (s.range !== null) expect(s.range[0] < s.range[1] && s.range[0] >= 12 && s.range[1] <= 108, s.id).toBe(true);
    }
    // A plan of one note at the middle of its range runs.
    for (const s of all) {
      const mid = s.range ? Math.round((s.range[0] + s.range[1]) / 2) : 60;
      const r = App.allocator.plan({ machine: 'ZX128', length: 40, parts: { tune: { sound: s.sound, notes: [{ note: mid, on: 0, off: 30 }] } } });
      expect(r.frames.length, s.id).toBe(40);
    }
  });

  it('a buzz sound has its Lite version (real-instruments.md 1)', () => {
    const buzz = all.filter((s) => s.sound.buzz);
    expect(buzz.length > 30).toBe(true);
    for (const s of buzz) expect(!!s.sound.lite && !s.sound.lite.buzz, s.id).toBe(true);
  });

  // A design the style palettes' rules tuned keeps the design as `design`
  // (tests/unit/presets/style-designs.test.js holds the tuned sound to them).
  it('as the design writes it: the Violin, the Saw buzz bass, the Clarinet, the Church organ', () => {
    expect(lib.sounds.violin.design).toEqual({
      volume: '579B', fade: 1, buzz: { shape: 12, tone: true, from: 4 }, vibrato: { cents: 20, hz: 6, from: 12 }, noise: { period: 2, frames: [0] },
      lite: { volume: '579BCD|D', fade: 2, vibrato: { cents: 20, hz: 6, from: 12 } },
    });
    expect(lib.sounds.violin.range).toEqual([55, 100]);         // G3 to E7
    expect(lib.sounds.sawBuzzBass.sound).toEqual({ volume: 'F', buzz: { shape: 8 }, lite: { volume: 'FEDDCC|C', fade: 2 } });   // back to its design by D0k's marks, 8 December 2026
    expect(lib.sounds.clarinet.sound).toEqual({ volume: '8BD|D', fade: 2 });
    expect(lib.sounds.churchOrgan.sound).toEqual({ volume: 'BDD|D', fade: 4, arp: { steps: [0, 12, 24], speed: 1 } });   // its design, back at its level (loud is good, D0k, 8 December 2026)
  });

  it('the parts\' first sounds are the library\'s Flute, Electric piano and Bass guitar (picked), as they sound', () => {
    for (const part of ['tune', 'chords', 'bass']) {
      const own = App.presets.partSounds[part];
      expect(lib.sounds[own.id].sound, part).toEqual(own.sound);
      expect(lib.sounds[own.id].name.startsWith(own.name), part).toBe(true);
    }
  });

  it('is loaded on first use, with the Sounds stage', () => {
    expect(App.files.start.includes('src/presets/sound-library.js')).toBe(false);
    // The shared dialogs come first (they load on first use too), then the chip library and the library.
    expect(App.files.onDemand.sounds.slice(0, 3)).toEqual(['src/ui/dialogs.js', 'src/presets/chip-library.js', 'src/presets/sound-library.js']);
  });
});
