// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-009, SND-012. The style designs the style palettes name
// (docs/research/style-palettes.md 3), and the sounds made for its gaps
// (section 4), meet the no-distortion rules (D0k, 8 December 2026), each
// measured as the planner and the engine play it on the 128K
// (scripts/measure-library-sounds.js): a melodic sound is tone only; a buzz
// is heard only where it is within the buzz tuning limit of the pitch it
// plays, on every frame of a note held 1 s, with a tone-only Lite version
// covering it; no level jumps more than 6 steps from one frame to the next
// while a note is held or as it ends; and each is at its family's level,
// as the chip library's sounds are, or as near as a whole level step can
// take it. A tuned design keeps the design it was tuned from. Nothing is
// taken out of the library but the three D0k's marks took out.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/allocator/planner.js');
load('src/engine/render.js');
const App = load('src/presets/sound-library.js');
const M = require('../../../scripts/measure-library-sounds.js');
const lib = App.presets.library;

// Near enough: half of one level step at the top of the chip's range, as
// the chip library's levels are judged (library-loudness.test.js).
const NEAR_DB = (M.measure(App, { volume: '|F' }, 72).loudness - M.measure(App, { volume: '|E' }, 72).loudness) / 2;
const GAPS = ['palmChug', 'clavinet', 'organBubble', 'tunedTimpani', 'trillTone', 'cutGrace'];
// The Vinyl crackle, made for the gaps too, is the Lo-fi kit's drum (D0k's
// ruling, 8 December 2026): out of the Keys sounds, into the kit.
const MOVED = ['vinylCrackle'];
// [M: 8 December 2026, the library before this work: 185 chip library
// sounds and 111 earlier ones]
const BEFORE = 296;

// D0k's marks on the style sounds page (8 December 2026). Kept as tuned (his
// "yes": the tuned one is better or as good):
// Loud is good (D0k's ruling, 8 December 2026): the String section, the
// Cathedral organ, the Star pad and the Church organ, which the tuning only
// made quieter, play their design again (LEVEL_ONLY below).
const KEPT_TUNED = ['staccatoPluck', 'chordStab', 'tremoloOrgan', 'bassPicked', 'slapBass', 'mutedGuitar', 'overdrivenGuitar', 'rockOrgan',
  'saxophone', 'violin', 'cello', 'pizzicatoStrings', 'flute', 'oboe', 'trumpet', 'trombone', 'steelGuitar', 'fiddle',
  'tinWhistle', 'accordion', 'harmonica', 'uprightBass', 'piano', 'harpsichord', 'neonPad', 'octaveBass', 'outrunLead',
  'arpPluck', 'coldPad', 'darkLead', 'tranceLead', 'sweep', 'alarm', 'transmission'];
// Back to the design (his "no"), the eight whose tuned ending was strange
// among them. The designs are his choice over the rules: they are not held
// to them here. A design with hiss in a melodic sound (the Honky-tonk piano)
// stays in the library, marked, and out of our own songs.
const BACK_TO_DESIGN = ['squareLead', 'vibratoLead', 'slideLead', 'softLead', 'ghostWail', 'powerChord', 'leadGuitar', 'frenchHorn',
  'honkyTonk', 'softOrgan', 'vibraphone', 'lofiKeys',
  'sawBuzzBass', 'softBuzzBass', 'buzzChorus', 'bassFingered', 'bassoon', 'tuba', 'pulseBass', 'postPunkBass',
  // The Drone and the Space drone, fully back to their triangle design as
  // D0k heard and marked them, the release cut (his ruling, 8 December
  // 2026; on the saw, in tune with a Lite above, for a while that day).
  'drone', 'spaceDrone'];

describe('every style design the palettes name meets the no-distortion rules', () => {
  Object.keys(M.ROLES).forEach((role) => {
    it('the ' + role + ' sounds (those back to the design by D0k\'s marks as designed)', () => {
      M.ROLES[role].forEach((id) => {
        const e = lib.sounds[id];
        expect(!!e, id + ' is in the library').toBe(true);
        if (BACK_TO_DESIGN.indexOf(id) !== -1) return;
        expect(M.faults(App, e, role, NEAR_DB), id).toEqual([]);
      });
    });
  });
});

describe('D0k\'s marks on the tuned designs', () => {
  it('the tuned ones he kept are the tuned designs; no other is', () => {
    const tuned = Object.keys(lib.sounds).filter((id) => lib.sounds[id].design);
    expect(tuned.slice().sort()).toEqual(KEPT_TUNED.slice().sort());
  });
  it('the ones he sent back play their design: no tuned version, the design as the library row writes it', () => {
    BACK_TO_DESIGN.forEach((id) => {
      const e = lib.sounds[id];
      expect(!!e, id).toBe(true);
      expect(e.design, id).toBe(undefined);
      expect(App.core.soundErrors(e.sound), id).toEqual([]);
    });
    // The Honky-tonk piano's design has hiss: marked, kept out of our songs.
    expect(!!lib.sounds.honkyTonk.sound.noise).toBe(true);
    expect(lib.harshHiss).toContain('honkyTonk');
  });
});

// The Tubular bell, bad in both versions (D0k's marks, 8 December 2026),
// remade as a tone-only bell by the no-distortion rules (and held to them
// above as a lead): a bright attack, a slow fall, a one-frame octave
// flicker at the start.
describe('the Tubular bell, remade', () => {
  it('tone only, from F on its first frame, an octave up on that frame alone, falling at most two steps a frame to a soft ring', () => {
    const e = lib.sounds.tubularBell;
    expect(e.design).toBe(undefined);
    expect(e.sound.buzz).toBe(undefined);
    expect(e.sound.lite).toBe(undefined);
    const m = M.measure(App, e.sound, 72);
    expect([m.hiss, m.buzz]).toEqual([0, 0]);
    expect(m.pitch.slice(0, 3)).toEqual([1200, 0, 0]);
    const lv = m.shape.slice(0, 50).split('').map((c) => parseInt(c, 16));
    expect(lv[0]).toBe(15);
    for (let f = 1; f < lv.length; f++) {
      expect(lv[f] <= lv[f - 1] && lv[f - 1] - lv[f] <= 2, 'frame ' + f).toBe(true);
    }
    // Slow: still heard half a second in, quieter than its attack by then.
    expect(lv[25] > 0 && lv[25] <= 8).toBe(true);
  });
});

describe('a tuned design keeps its design', () => {
  it('where the rules changed a design, the design it was tuned from is kept beside it', () => {
    const tuned = Object.keys(lib.sounds).filter((id) => lib.sounds[id].design);
    expect(tuned.length > 0).toBe(true);
    tuned.forEach((id) => {
      expect(M.roleOf(id) !== null, id + ' is a named design').toBe(true);
      expect(lib.sounds[id].sound, id).not.toEqual(lib.sounds[id].design);
      expect(App.core.soundErrors(lib.sounds[id].sound), id).toEqual([]);
    });
  });
});

// Loud is good (D0k's ruling, 8 December 2026): every level step the
// tuning's family levelling took down on a tuned sound he kept is back at its
// design's level; every other change he approved (hiss out, the release, the
// ranges with the Lite above) stays. Each line as its design writes it, the
// Lite in both its places (`lite` and the range above the buzz); the
// Trombone's Lite alone is its design's Lite. The lines before [M: 9 December
// 2026, the library at the start of this work] and the loudness before [M:
// the loudest 0.4 s of a note held 1 s at its part's note, dBFS, the measuring
// helper; for a sound with a range, its Lite also at the range's first note].
const LEVELS_BACK = {
  flute: { before: { volume: '58AB|B' }, now: { volume: '69BC|C' }, db: -29.3 },
  tinWhistle: { before: { volume: '8AB|B' }, now: { volume: 'ACD|D' }, db: -29.3 },
  rockOrgan: { before: { volume: 'DBB|B' }, now: { volume: 'FDD|D' }, db: -28.7 },
  tremoloOrgan: { before: { volume: 'CACA|CA' }, now: { volume: 'ECEC|EC' }, db: -28.0 },
  trombone: { before: { volume: '9BCC|C' }, now: { volume: 'BDEE|E' }, db: -26.9 },
  bassPicked: { before: { volume: 'DCCBBAA9|9' }, now: { volume: 'FEEDDCCB|B' }, db: -30.4 },
  steelGuitar: { before: { volume: 'EDCBA988776655443' }, now: { volume: 'FEDCBA99887766554' }, db: -30.8 },
  slapBass: { before: { volume: 'EEB86|4' }, now: { volume: 'FFC97|5' }, db: -30.9 },
  alarm: { before: { volume: 'BBBB|B' }, now: { volume: 'DDDD|D' }, db: -29.3 },
  oboe: { before: { lite: '8BB|B' }, now: { lite: 'ADD|D' }, from: 62, db: -29.3, rangeDb: -29.2 },
  violin: { before: { lite: '3579AB|B' }, now: { lite: '579BCD|D' }, from: 62, db: -29.3, rangeDb: -29.1 },
  fiddle: { before: { lite: '7ABB|B' }, now: { lite: '9CDD|D' }, from: 62, db: -29.3, rangeDb: -29.0 },
  outrunLead: { before: { lite: 'DCBB|B' }, now: { lite: 'FEDD|D' }, from: 74, db: -28.6, rangeDb: -28.5 },
  darkLead: { before: { lite: 'DCBB|B' }, now: { lite: 'FEDD|D' }, from: 49, db: -28.5, rangeDb: -28.7 },
  tranceLead: { before: { lite: 'CBB|B' }, now: { lite: 'FEE|E' }, from: 62, db: -29.0, rangeDb: -28.8 },
  trumpet: { before: { lite: 'ACCB|B' }, now: { lite: 'DFFE|E' }, from: 62, db: -29.0, rangeDb: -28.8 },
  saxophone: { before: { lite: '58ABB|B' }, now: { lite: '8BDEE|E' }, from: 62, db: -29.3, rangeDb: -29.1 },
  harmonica: { before: { lite: '7AB|B' }, now: { lite: '9CD|D' }, from: 62, db: -29.3, rangeDb: -29.1 },
  overdrivenGuitar: { before: { lite: 'DDCCBB|B' }, now: { lite: 'FFEEDD|D' }, from: 41, db: -28.1, rangeDb: -28.1 },
  accordion: { before: { lite: 'ACC|C' }, now: { lite: 'BDD|D' }, from: 62, db: -26.8, rangeDb: -26.8 },
  cello: { before: { lite: '3579A|A' }, now: { lite: '68ACD|D' }, from: 53, db: -24.7, rangeDb: -31.4 }
};
// The four the tuning only made quieter: their design, as the row writes it.
const LEVEL_ONLY = {
  stringSection: { before: '2468ABC|C', db: -26.9, design: { volume: '3579BCD|D', fade: 4, vibrato: { cents: 12, hz: 5.5, from: 10 } } },
  cathedralOrgan: { before: 'ACCC|C', db: -26.8, design: { volume: 'CEEE|E', fade: 4, arp: { steps: [0, 12, 19], speed: 1 } } },
  starPad: { before: '12468AC|C', db: -26.8, design: { volume: '13579BD|D', fade: 10, arp: { steps: [0, 7, 14], speed: 3 }, vibrato: { cents: 6, hz: 2, from: 0 } } },
  churchOrgan: { before: 'ACC|C', db: -26.9, design: { volume: 'BDD|D', fade: 4, arp: { steps: [0, 12, 24], speed: 1 } } }
};
describe('loud is good: the levels the family levelling took down are back at the design\'s', () => {
  it('each tuned sound\'s lines as its design writes them, the Lite in both its places, and louder than before', () => {
    Object.keys(LEVELS_BACK).forEach((id) => {
      const e = lib.sounds[id];
      const x = LEVELS_BACK[id];
      expect(!!e.design, id + ' keeps its tuning').toBe(true);
      if (x.now.volume) {
        expect(e.sound.volume, id).toBe(x.now.volume);
        expect(x.now.volume, id + ' is the design\'s line').toBe(id === 'trombone' ? e.design.lite.volume : e.design.volume);
        expect(e.sound.volume, id).not.toBe(x.before.volume);
      } else {
        expect(e.sound.lite.volume, id).toBe(x.now.lite);
        expect(x.now.lite, id + ' is the design\'s Lite').toBe(e.design.lite.volume);
        expect(e.sound.ranges.map((r) => [r.from, r.sound.volume]), id).toEqual([[x.from, x.now.lite]]);
        expect(e.sound.ranges[0].sound, id + ': the range above is the Lite').toEqual(e.sound.lite);
      }
      const role = M.roleOf(id);
      const db = M.measure(App, e.sound, M.roleNote(e, role)).loudness;
      expect(db >= x.db - 0.05, id + ' ' + db.toFixed(1) + ' dB, ' + x.db + ' before').toBe(true);
      if (x.rangeDb !== undefined) {
        const r = M.measure(App, e.sound, x.from).loudness;
        expect(r > x.rangeDb, id + ' above the buzz ' + r.toFixed(1) + ' dB, ' + x.rangeDb + ' before').toBe(true);
      }
    });
  });
  it('the String section, the Cathedral organ, the Star pad and the Church organ play their design, louder than before', () => {
    Object.keys(LEVEL_ONLY).forEach((id) => {
      const e = lib.sounds[id];
      const x = LEVEL_ONLY[id];
      expect(e.design, id).toBe(undefined);
      expect(e.sound, id).toEqual(x.design);
      const db = M.measure(App, e.sound, M.roleNote(e, M.roleOf(id))).loudness;
      expect(db > x.db, id + ' ' + db.toFixed(1) + ' dB, ' + x.db + ' before').toBe(true);
    });
  });
  // The seven buzz leads' main line back at the design's F (D0k's ruling, 9
  // December 2026): the tuning's release work had left it at A [M: before, A
  // on each]; on the Trumpet its first frame, before the buzz, is heard.
  it('the seven buzz leads\' main line is their design\'s, F', () => {
    ['oboe', 'tranceLead', 'trumpet', 'saxophone', 'harmonica', 'overdrivenGuitar', 'accordion'].forEach((id) => {
      const e = lib.sounds[id];
      expect(!!e.design, id + ' keeps its tuning').toBe(true);
      expect(e.design.volume, id + ' design').toBe('F');
      expect(e.sound.volume, id).toBe('F');
      expect(!!e.sound.buzz, id + ' keeps its buzz').toBe(true);
    });
    const tr = lib.sounds.trumpet;
    const fr = M.framesOf(App, tr.sound, tr.range[0]);
    const first = M.read(fr[0], M.channelOf(fr));
    expect(first.buzz, 'the Trumpet\'s first frame is before its buzz').toBe(false);
    expect(first.level, 'the Trumpet\'s first frame at F').toBe(15);
  });
  it('no kept tuned sound has a line its design writes, moved down one to four level steps', () => {
    const down = (line, design) => [1, 2, 3, 4].some((k) => App.presets.shiftLevel({ volume: design }, -k).volume === line);
    Object.keys(lib.sounds).filter((id) => lib.sounds[id].design).forEach((id) => {
      const s = lib.sounds[id].sound;
      const d = lib.sounds[id].design;
      const designLines = [d.volume].concat(d.lite ? [d.lite.volume] : []);
      const nowLines = [s.volume].concat(s.lite ? [s.lite.volume] : []).concat((s.ranges || []).map((r) => r.sound.volume));
      nowLines.forEach((line) => designLines.forEach((dl) => expect(down(line, dl), id + ' ' + line + ' from ' + dl).toBe(false)));
    });
  });
});

// Every buzz sound's release ends the way its design does, cut or with the
// buzz kept to the end, never a change of timbre in the tail (D0k's ruling,
// 8 December 2026). The strange endings were a faded release on a buzz
// sound: the buzz cannot fade, so the fade was played on the tone alone, a
// square wave falling a step a frame after the buzz [M: the tuned Saw buzz
// bass at C2, held 1 s: BBBB then EDCBA987654321 on the tone; without its
// fade, BBBB then silence]. Each buzz sound of the earlier families is held
// 1 s at the bottom of its range, where its buzz is heard, and at its
// part's note: where the last held frame has the buzz, nothing after it is
// heard without the buzz.
function tailChange(sound, note) {
  const fr = M.framesOf(App, sound, note);
  const c = M.channelOf(fr);
  const rows = fr.map((r) => M.read(r, c));
  const held = 50;
  if (!rows[held - 1].buzz) return null;
  const tail = rows.slice(held).filter((x) => x.level > 0);
  return tail.some((x) => !x.buzz) ? tail.map((x) => (x.buzz ? 'B' : x.level.toString(16).toUpperCase())).join('') : null;
}
describe('a buzz sound ends without a change of timbre', () => {
  const earlier = lib.families.filter((f) => f.earlier && !f.kits).flatMap((f) => f.sounds);
  it('every buzz sound of the earlier families: cut, or the buzz to the end', () => {
    const buzz = earlier.filter((id) => lib.sounds[id].sound.buzz);
    expect(buzz.length >= 30).toBe(true);
    buzz.forEach((id) => {
      const e = lib.sounds[id];
      [e.range[0], M.roleNote(e, M.roleOf(id))].forEach((n) => expect(tailChange(e.sound, n), id + ' at ' + n).toBe(null));
    });
  });
  it('the eight D0k heard end strangely, and the Bass guitar (fingered), end cut', () => {
    ['sawBuzzBass', 'softBuzzBass', 'buzzChorus', 'bassFingered', 'bassoon', 'tuba', 'pulseBass', 'postPunkBass'].forEach((id) => {
      const m = M.measure(App, lib.sounds[id].sound, 36);
      expect(m.shape.slice(46, 50), id).toBe('BBBB');
      expect(/^0+$/.test(m.shape.slice(50)), id + ' ' + m.shape.slice(50, 64)).toBe(true);
    });
  });
  // The chip library's buzz sounds: none plays its release on the tone after
  // the buzz (D0k's ruling, 8 December 2026: the nine whose standard fade
  // did, leadBuzz8, bassBuzz1, bassBuzz2, bassBuzz6, padBuzz1, padBuzz4,
  // effectBuzz2, effectBuzz6 and effectBuzz7 [M], now end cut).
  it('no buzz sound of the chip library changes timbre in the tail', () => {
    const chip = lib.families.filter((f) => !f.earlier).flatMap((f) => f.sounds).filter((id) => lib.sounds[id].sound.buzz);
    expect(chip.length >= 20).toBe(true);
    const found = chip.filter((id) => tailChange(lib.sounds[id].sound, lib.sounds[id].range[0]) !== null);
    expect(found).toEqual([]);
  });
  // Their release went on in the buzz after the note (the standard fade);
  // cut as every buzz sound's is (D0k's ruling, 9 December 2026): where the
  // note ends in the buzz nothing is heard after it; the Lite, played where
  // the buzz is out of tune, keeps its fade, as the 8 December rule has it.
  it('the Round lead, the Round breathy lead and the Saw bass: nothing heard after a note that ends in the buzz', () => {
    ['leadBuzz6', 'leadBuzz4', 'bassBuzz8'].forEach((id) => {
      const e = lib.sounds[id];
      expect(e.sound.fade, id).toBe(undefined);
      let buzzed = 0;
      for (let n = e.range[0]; n <= e.range[1]; n++) {
        const fr = M.framesOf(App, e.sound, n);
        const c = M.channelOf(fr);
        const rows = fr.map((r) => M.read(r, c));
        if (!rows[49].buzz) continue;
        buzzed++;
        expect(rows.slice(50).map((x) => x.level).join(''), id + ' at ' + n).toBe('0'.repeat(rows.length - 50));
      }
      expect(buzzed > 0, id).toBe(true);
    });
  });
});

// The drones (D0k's ruling, 8 December 2026): fully back to their triangle
// design, as he heard and marked them, with only the release cut: the buzz
// heard to the note's end, then nothing (no tail on the tone); where the
// planner plays its Lite (its buzz out of tune there), the Lite is cut too.
// For a while that day each was on the saw, in tune to G2 and G1, with a
// Lite above.
describe('the drones, back to their triangle design', () => {
  ['drone', 'spaceDrone'].forEach((id) => {
    it(id + ': the drifting buzz on the triangle, as designed, the release cut', () => {
      const e = lib.sounds[id];
      const s = e.sound;
      expect(e.design).toBe(undefined);
      expect(s.buzz.shape).toBe(10);
      expect(!!s.buzz.drift).toBe(true);
      expect(s.ranges).toBe(undefined);
      expect(s.fade).toBe(undefined);
      expect(M.measure(App, s, e.range[0]).shape.slice(46, 50)).toBe('BBBB');
      [e.range[0], 36, 48, e.range[1]].forEach((n) => {
        const m = M.measure(App, s, n);
        expect(/^0+$/.test(m.shape.slice(50)), id + ' at ' + n + ' ' + m.shape.slice(50, 64)).toBe(true);
      });
    });
  });
});

describe('the sounds made for the gaps (style-palettes.md 4)', () => {
  const S = (id) => lib.sounds[id].sound;
  it('are in the library, with their names (the Trill and the Grace note as D0k named them), in the earlier families', () => {
    expect(GAPS.map((id) => lib.sounds[id] && lib.sounds[id].name)).toEqual(
      ['Palm-muted chug', 'Clavinet', 'Organ bubble', 'Tuned timpani', 'Trill', 'Grace note']);
    GAPS.forEach((id) => expect(lib.families.some((f) => f.earlier && f.sounds.indexOf(id) !== -1), id).toBe(true));
  });
  it('the palm-muted chug: a saw buzz for three frames, then gone within two more; its Lite a tone', () => {
    const m = M.measure(App, S('palmChug'), 40);
    expect(m.shape.slice(0, 6)).toBe('BBB940');
    expect(S('palmChug').lite.buzz).toBe(undefined);
  });
  it('the clavinet: bright and short, an octave blip on its first frame', () => {
    const m = M.measure(App, S('clavinet'), 60);
    expect(m.pitch.slice(0, 2)).toEqual([1200, 0]);
    expect(m.shape.indexOf('0') <= 6).toBe(true);
  });
  it('the organ bubble: very short', () => {
    expect(M.measure(App, S('organBubble'), 60).shape.indexOf('0') <= 4).toBe(true);
  });
  // Made audible by D0k's marks (8 December 2026: "cant actually hear
  // anything"; it was one frame of hiss at level 3): a few frames of hiss at
  // level 6 to 8 [A], falling, within the no-harsh-hiss rule.
  it('the vinyl crackle is the Lo-fi kit\'s drum, no longer a Keys sound: a few frames of hiss falling from 8 to 6, no tone, no harsh hiss', () => {
    expect(lib.sounds.vinylCrackle).toBe(undefined);
    expect(lib.families.some((f) => (f.sounds || []).indexOf('vinylCrackle') !== -1)).toBe(false);
    const kit = App.presets.kits.lofiKit;
    const d = kit.drums.find((x) => x.id === 'crackle');
    expect(!!d).toBe(true);
    expect(d.name).toBe('Vinyl crackle');
    expect(App.core.PART_DRUMS).toContain('crackle');
    const frames = App.allocator.plan({ machine: 'ZX128', length: 8,
      parts: { drums: { kit: { d: { role: d.role, frames: d.frames } }, loudness: 15, hits: [{ drum: 'd', on: 0 }] } } }).frames;
    const c = M.channelOf(frames);
    const rows = frames.map((r) => M.read(r, c));
    const heard = rows.filter((x) => x.level > 0);
    expect(heard.length >= 2 && heard.length <= 4).toBe(true);
    expect(heard.every((x) => x.hiss && !x.tone)).toBe(true);
    expect(heard.every((x) => x.level >= 6 && x.level <= 8)).toBe(true);
    expect(heard[0].level).toBe(8);
    for (let f = 1; f < heard.length; f++) expect(heard[f].level < heard[f - 1].level, 'frame ' + f).toBe(true);
    const H = require('../../helpers/harsh-hiss.js');
    H.MACHINES.forEach((m) => expect(H.drumFaults(App, m, d), m).toEqual([]));
    // A kit without it plays its hat (core.resolveDrum).
    expect(App.core.resolveDrum(App.presets.kits.rockKit, 'crackle')).toBe('hat');
  });
  it('the tuned timpani: starts two semitones high, at the note by its fourth frame; tone only', () => {
    const m = M.measure(App, S('tunedTimpani'), 43);
    expect(m.pitch[0] >= 150).toBe(true);
    expect(m.pitch[3]).toBe(0);
    expect(m.hiss).toBe(0);
  });
  it('the trill: the note and a whole tone above, two frames each; tone only', () => {
    // In semitones: the periods' rounding leaves a cent or so.
    expect(M.measure(App, S('trillTone'), 72).pitch.slice(0, 8).map((c) => Math.round(c / 100))).toEqual([0, 0, 2, 2, 0, 0, 2, 2]);
  });
  it('the cut: a whole tone above on the first frame, then the note', () => {
    expect(M.measure(App, S('cutGrace'), 72).pitch.slice(0, 3).map((c) => Math.round(c / 100))).toEqual([2, 0, 0]);
  });
});

// Taken out by D0k's marks on the style sounds page (8 December 2026): the
// Octave buzz bass ("terrible in both versions"), the Pan pipes ("starts
// with a harsh sound") and the Medium bright snare; no shipped song used
// one (tests/unit/presets/harsh-hiss.test.js).
const RULED_OUT = ['octaveBuzzBass', 'panPipes', 'snareToneHiss2'];

describe('nothing else is taken out', () => {
  it('the library holds every sound it held before, and the new ones, less the one moved into a kit and the three ruled out', () => {
    expect(Object.keys(lib.sounds).length).toBe(BEFORE + GAPS.length - RULED_OUT.length);
    MOVED.concat(RULED_OUT).forEach((id) => expect(lib.sounds[id], id).toBe(undefined));
    RULED_OUT.forEach((id) => expect(lib.families.some((f) => (f.sounds || []).indexOf(id) !== -1), id).toBe(false));
  });
});
