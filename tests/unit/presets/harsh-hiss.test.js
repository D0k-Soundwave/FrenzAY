// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-009, SND-012, BGN-013. No harsh hiss in our own songs (D0k, 8
// December 2026; docs/research/style-palettes.md 1): no shipped song (the
// demo, the example songs, the starter tunes, the
// lessons) uses a drum or a sound whose hiss swells up (a frame with hiss
// louder than the frame with hiss before it), and no melodic part uses a
// sound with hiss at all: the hiss is the drums'. Loud is good (D0k, 8
// December 2026, 21:18): no cap on how loud or how long a falling hiss may
// be (the cap of level C on more than 6 frames is withdrawn). Each sound and drum is played alone
// by the planner and read from its register frames, on the 128K and the
// Pentagon (tests/helpers/harsh-hiss.js). The library's sounds that break
// the rule stay for users, marked, until the pruning ruling; the kits
// Change kit offers break it nowhere; the earlier kits, kept so songs saved
// before play as they did, are left as they are.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
['src/ui/simple-model.js', 'src/ui/roll-model.js', 'src/ui/write-tools-model.js', 'src/ui/drum-model.js', 'src/ui/chord-model.js',
  'src/presets/part-sounds.js', 'src/presets/sound-library.js', 'src/ui/sounds-model.js', 'src/presets/beats.js', 'src/presets/chord-sets.js',
  'src/presets/styles.js', 'src/presets/songs.js', 'src/ui/start-model.js', 'src/presets/starter-tunes.js',
  'src/presets/lessons.js', 'src/ui/lessons-model.js'].forEach((f) => load(f));
load('src/allocator/planner.js');
const App = load('src/engine/render.js');
const H = require('../../helpers/harsh-hiss.js');
const { appFrames } = require('../../helpers/golden-songs.js');
const P = App.presets;
const S = App.ui.startModel;
const T = P.starterTunes;
const lib = P.library;

const starters = ['list', 'awaiting', 'awaiting3', 'awaiting4'].filter((k) => T[k]).flatMap((k) => T[k]);
const songs = [['demo', S.buildSong(P.songs.demo)]]
  .concat(P.songs.examples.map((d) => [d.id, S.buildSong(d)]))
  .concat(starters.map((d) => ['starter ' + d.id, S.buildStarterTune(d)]));

const levelsOf = (d) => d.frames.map((x) => x.level.toString(16).toUpperCase()).join('');

describe('no harsh hiss in a shipped song, on the 128K and the Pentagon', () => {
  // Until 10 December 2026 the example tracks were checked too (one, taken
  // out of the app that day): the count was 1 + examples + starters +
  // example tracks, at least 36.
  it('the songs checked: the demo, the example songs and every starter tune', () => {
    expect(songs.length).toBe(1 + P.songs.examples.length + starters.length);
    // 24 since ten starter styles stay (the ten-styles ruling, 11 December
    // 2026); was 33 after the Synthwave and Darkwave starter tunes were
    // withdrawn, and 35 before, with the example track gone.
    expect(songs.length >= 24).toBe(true);
  });
  songs.forEach(([id, song]) => {
    it(id, () => {
      const u = H.usage(App, song);
      H.MACHINES.forEach((m) => {
        Object.keys(u.melodic).forEach((part) => {
          expect(H.melodicFaults(App, m, u.melodic[part]), id + ' ' + part + ' ' + song.partSounds[part].id + ' (' + m + ')').toEqual([]);
        });
        Object.keys(u.drums).forEach((d) => {
          const f = H.drumFaults(App, m, u.drums[d]);
          expect(f, id + ' drum ' + d + ' (' + u.kit + ', ' + m + ')').toEqual([]);
        });
      });
    });
  });
  it('every Simple lesson opens a starter checked here; the Pro lesson song has no hiss on any frame', () => {
    P.lessons.simple.forEach((l) => expect(starters.some((d) => d.id === l.starter), l.id).toBe(true));
    const pro = App.ui.lessonsModel.buildProSong();
    H.MACHINES.forEach((m) => {
      const frames = appFrames(pro, m);
      expect(frames.length > 0).toBe(true);
      expect(frames.filter((r) => [0, 1, 2].some((c) => H.read(r, c).hiss)).length, m).toBe(0);
    });
  });
});

// Loud is good (D0k, 8 December 2026, 21:18): a hiss may be as loud and as
// long as it likes while it falls; only a hiss that swells up breaks the rule.
describe('loud is good: only a hiss that swells up breaks the rule', () => {
  const drum = (id, role, levels) => ({ id: id, role: role,
    frames: levels.split('').map((c) => ({ level: parseInt(c, 16), hz: null, noise: 0 })) });
  const faults = (d) => H.MACHINES.map((m) => H.drumFaults(App, m, d));
  it('a hiss at full for many frames, held or falling, cut dead or not, breaks nothing', () => {
    expect(faults(drum('crash', 'cymbal', 'FFFFFFFFFFFFFFFF'))).toEqual([[], []]);
    expect(faults(drum('hat', 'hat', 'FFFFFFFEEEEDDDCCBA987'))).toEqual([[], []]);
    expect(faults(drum('clap', 'snare', 'FFFFFFF'))).toEqual([[], []]);
    expect(faults(drum('snare', 'snare', 'FEEEEEEEEEEEEEEE7'))).toEqual([[], []]);
  });
  it('a hiss that rises, however quiet, breaks it', () => {
    expect(faults(drum('hat', 'hat', '345'))).toEqual([['rises'], ['rises']]);
    expect(faults(drum('crash', 'cymbal', 'FEDCDCBA'))).toEqual([['rises'], ['rises']]);
  });
});

describe('the library sounds that break the rule are marked, and stay', () => {
  it('the marked list is the measured one, on either machine [M]', () => {
    const DRUMS = ['kick', 'snare', 'hat', 'effect'];
    const found = Object.keys(lib.sounds).filter((id) => {
      const e = lib.sounds[id];
      const asDrum = DRUMS.indexOf(e.family) !== -1 || !e.range;
      return H.MACHINES.some((m) => (asDrum ? H.soundDrumFaults(App, m, e.sound, e.range ? e.range[0] + 12 : H.NOTE) : H.melodicFaults(App, m, e.sound)).length > 0);
    });
    expect(found.slice().sort()).toEqual(lib.harshHiss.slice().sort());
    lib.harshHiss.forEach((id) => expect(!!lib.sounds[id], id + ' is still in the library').toBe(true));
  });
});

describe('the kits', () => {
  it('every drum of every kit Change kit offers falls away: no hiss swells up', () => {
    P.KITS.forEach((k) => P.kits[k].drums.forEach((d) => H.MACHINES.forEach((m) => {
      expect(H.drumFaults(App, m, d), k + ' ' + d.id + ' (' + m + ')').toEqual([]);
    })));
  });
  it('the earlier kits are left as they are (songs saved before play as they did): the ones that break the rule [M]', () => {
    const found = [];
    P.EARLIER_KITS.forEach((k) => P.kits[k].drums.forEach((d) => {
      if (H.drumFaults(App, 'ZX128', d).length) found.push(k + ' ' + d.id + ' ' + levelsOf(d));
    }));
    // Before the gated snare's ruling (8 December 2026) the list also held
    // 'synthwave snare FEEEEEEEEEE' and 'darkwave snare FDDDDDDD'; before
    // loud is good (the same day) 'orchestra crash
    // FFEEDDCCBBAA9988776655443322', loud and falling.
    expect(found).toEqual(['rock clap F2F2E963', 'chip clap F3F3E964', 'synthwave clap F3FEEEEEEE',
      'synthwave riser 1234566789ABCDEF', 'orchestra snare FDB9B97531', 'orchestra hat E5C4',
      'orchestra metal 8ACDEEDDCCBBAA998877665544332211', 'hand hat 58B4',
      'hand ride E5C4', 'scifi crash 3579BCDDCB97531', 'lofi clap F2F2E963']);
  });
  // The Synthwave kit's Open hat (D0k's marks, 8 December 2026): the design's falling shape
  // (synthwave-darkwave.md, C B A 9 8 7), its peak at C [A], under the kit's snare.
  it('the Synthwave kit\'s Open hat falls a step a frame from C, and is quieter than the kit\'s snare', () => {
    const kit = P.kits.synthwaveKit;
    const hat = kit.drums.find((d) => d.id === 'openHat');
    expect(levelsOf(hat)).toBe('CBA987');
    expect(hat.frames.every((x) => x.noise !== null && x.hz === null)).toBe(true);
    const loud = (d) => {
      const frames = App.allocator.plan({ machine: 'ZX128', length: 30, parts: { drums: { kit: { d: { role: d.role, frames: d.frames } }, loudness: 15, hits: [{ drum: 'd', on: 0 }] } } }).frames;
      const r = App.engine.renderOffline(frames, { rate: App.core.frameRate('ZX128'), sampleRate: 44100, clock: App.core.CLOCKS.ZX128, chipType: 'AY', stereo: 'MONO', machine: 'ZX128' });
      let e = 0;
      for (let i = 0; i < r.left.length; i++) e += r.left[i] * r.left[i];
      return 10 * Math.log10(e);
    };
    expect(loud(hat) < loud(kit.drums.find((d) => d.id === 'snare'))).toBe(true);
  });
});

// The Orchestra kit's Gong (loud is good): back to the library's effectHiss2,
// changed only for the withdrawn cap (its hiss at C or above on 10 frames,
// falling); the long falling effectArp5 was in its place.
describe('the Orchestra kit\'s Gong, as first chosen', () => {
  it('is the library\'s effectHiss2: hiss only, falling from E', () => {
    const gong = P.kits.orchestraKit.drums.find((d) => d.id === 'metal');
    expect(gong.name).toBe('Gong');
    expect(levelsOf(gong)).toBe('EEEEEEDDCCBBAA998877665544332211');
    expect(gong.frames.every((x) => x.hz === null && x.noise !== null)).toBe(true);
    H.MACHINES.forEach((m) => expect(H.drumFaults(App, m, gong), m).toEqual([]));
  });
});
