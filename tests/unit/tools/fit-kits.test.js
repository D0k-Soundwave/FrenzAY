// SPDX-License-Identifier: GPL-3.0-or-later
// The fitting tool's drums, basses and synth sounds (scripts/fit-kits.js,
// run through scripts/fit-instrument.js): a measuring tool only, nothing
// of it is shipped. Proves the plain-synthesis references sound at their
// note and have a recipe for every synth and chip sound, that every drum
// of every kit has a reference (a recording under an unrestricted licence
// or a synthesis recipe), that a drum's search settings write back as a
// kit's drum the planner takes, that a drum of our own engine scores
// itself best, that the phrases and the kit beat use the right drums, and
// that the listening data has one table a family.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');

const App = load('src/analysis/copy-sound.js');
load('src/engine/render.js');
load('src/presets/sound-library.js');
load('src/presets/beats.js');
const K = require('../../../scripts/fit-kits.js');
const A = App.analysis;

const RATE = 44100;
// The pitch of a steady stretch by autocorrelation: the first lag
// whose match peaks within 10 per cent of the best, between 30 and 400 Hz;
// good to a few cents at these notes.
function pitchOf(x, from, to) {
  const a = Math.round(from * RATE);
  const n = Math.round((to - from) * RATE) - Math.round(RATE / 30);
  const scores = [];
  let top = 0;
  for (let L = Math.round(RATE / 400); L < Math.round(RATE / 30); L++) {
    let s = 0;
    let e = 0;
    for (let i = a; i < a + n; i++) { s += x[i] * x[i + L]; e += x[i + L] * x[i + L]; }
    const v = e > 0 ? s / Math.sqrt(e) : 0;
    scores.push({ L: L, v: v });
    if (v > top) top = v;
  }
  // The first peak near the best, read between lags by a parabola.
  let k = scores.findIndex((q) => q.v >= 0.9 * top);
  while (k + 1 < scores.length && scores[k + 1].v > scores[k].v) k++;
  const y0 = scores[k - 1].v;
  const y1 = scores[k].v;
  const y2 = scores[k + 1].v;
  return RATE / (scores[k].L + (0.5 * (y0 - y2)) / (y0 - 2 * y1 + y2));
}
const hzOf = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
const cents = (a, b) => 1200 * Math.log2(a / b);

describe('fit-kits: plain-synthesis references', () => {
  it('has a recipe for every synth, sci-fi and chip classics sound and each bass guitar, each described in words', () => {
    const lib = App.presets.library;
    const want = lib.families.filter((f) => ['chip', 'synth', 'scifi'].indexOf(f.id) >= 0).reduce((a, f) => a.concat(f.sounds), [])
      .concat(['bassFingered', 'bassPicked', 'slapBass']);
    want.forEach((id) => {
      expect(!!K.SYNTH_RECIPES[id]).toBe(true);
      expect(typeof K.recipeWords(K.SYNTH_RECIPES[id])).toBe('string');
      expect(K.recipeWords(K.SYNTH_RECIPES[id]).length > 10).toBe(true);
    });
  });
  it('plays a saw, a square, a pulse and a plucked string at the note asked, within 10 cents', () => {
    [{ osc: 'saw' }, { osc: 'square' }, { osc: 'pulse', width: 0.25 }, { osc: 'triangle' }, { osc: 'pluck', bright: 0.6 }].forEach((r) => {
      const x = K.synthNote(Object.assign({ env: { a: 0.005, d: 0.1, s: 0.8, r: 0.1 }, cutoff: 6 }, r), 45, 1.2, 1.0, RATE);
      expect(x.length).toBe(Math.round(1.2 * RATE));
      const f = pitchOf(x, 0.2, 0.9);
      expect(Math.abs(cents(f, hzOf(45))) < 10).toBe(true);
    });
  });
  it('rises from silence and dies away: no sound before the attack, none after the release', () => {
    const x = K.synthNote({ osc: 'saw', env: { a: 0.05, d: 0.1, s: 0.7, r: 0.1 } }, 57, 1.0, 0.5, RATE);
    const rms = (a, b) => { let s = 0; for (let i = Math.round(a * RATE); i < Math.round(b * RATE); i++) s += x[i] * x[i]; return Math.sqrt(s / ((b - a) * RATE)); };
    expect(rms(0, 0.005) < rms(0.2, 0.4) / 4).toBe(true);
    expect(rms(0.8, 1.0) < rms(0.2, 0.4) / 20).toBe(true);
  });
  it('a hard-synced saw keeps the master note as its pitch', () => {
    const x = K.synthNote({ osc: 'saw', sync: 2.5, env: { a: 0.005, d: 0, s: 1, r: 0.05 } }, 40, 1.0, 0.9, RATE);
    const f = pitchOf(x, 0.2, 0.8);
    expect(Math.abs(cents(f, hzOf(40))) < 15).toBe(true);
  });
  it('makes the same samples every time (no chance in a reference)', () => {
    const r = { osc: 'saw', detune: 8, noise: 0.1, env: { a: 0.01, d: 0.1, s: 0.8, r: 0.1 } };
    const a = K.synthNote(r, 60, 0.5, 0.3, RATE);
    const b = K.synthNote(r, 60, 0.5, 0.3, RATE);
    let same = true;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { same = false; break; }
    expect(same).toBe(true);
  });
});

describe('fit-kits: drum references', () => {
  it('names a reference for every drum of every kit: a recording or a recipe, never both missing', () => {
    App.presets.EARLIER_KITS.forEach((kitId) => {
      App.presets.kits[kitId].drums.forEach((d) => {
        const ref = K.drumRef(kitId, d.id);
        expect(!!ref).toBe(true);
        expect(!!(ref.file || ref.synth || ref.none)).toBe(true);
        if (ref.none) expect(typeof ref.none).toBe('string');
      });
    });
  });
  it('takes recordings only from VCSL, VSCO 2 CE and Iowa MIS, each with its licence', () => {
    K.drumSources().forEach((s) => {
      expect(['vcsl', 'vsco', 'iowa'].indexOf(s.site) >= 0).toBe(true);
      expect(/CC0 1\.0|without restrictions/.test(K.SITE_LICENCE[s.site])).toBe(true);
      expect(/^https:\/\//.test(s.url)).toBe(true);
    });
  });
  it('a synthesised drum is a short sound that starts loud and dies away', () => {
    const x = K.synthDrum({ tone: { from: 160, to: 50, time: 0.06, decay: 0.3 }, noise: { level: 0.3, decay: 0.02 } }, 0.6, RATE);
    expect(x.length).toBe(Math.round(0.6 * RATE));
    let early = 0;
    let late = 0;
    for (let i = 0; i < 0.05 * RATE; i++) early += x[i] * x[i];
    for (let i = Math.round(0.5 * RATE); i < 0.55 * RATE; i++) late += x[i] * x[i];
    expect(late < early / 100).toBe(true);
  });
});

describe('fit-kits: the drum search', () => {
  const rock = App.presets.kits.rock;
  const kick = rock.drums.filter((d) => d.id === 'kick')[0];
  it('reads a kit drum as search settings and writes them back as the same frames', () => {
    rock.drums.forEach((d) => {
      const back = K.drumOfGenome(K.genomeOfDrum(d), d);
      expect(back.frames.length).toBe(d.frames.length);
      back.frames.forEach((f, i) => {
        expect(f.level).toBe(d.frames[i].level);
        expect(f.noise).toBe(d.frames[i].noise);
        if (d.frames[i].hz === null) expect(f.hz).toBe(null);
        else expect(Math.abs(cents(f.hz, d.frames[i].hz)) < 2).toBe(true);
      });
    });
  });
  it('every move is a drum the planner takes: levels 0 to 15, hiss 0 to 31, the first frame sounding', () => {
    const g = K.genomeOfDrum(kick);
    const moves = K.drumMoves(g);
    expect(moves.length > 10).toBe(true);
    moves.forEach((m) => {
      const d = K.drumOfGenome(m, kick);
      expect(d.frames[0].level >= 1).toBe(true);
      d.frames.forEach((f) => {
        expect(f.level >= 0 && f.level <= 15).toBe(true);
        expect(f.noise === null || (f.noise >= 0 && f.noise <= 31)).toBe(true);
        expect(f.hz === null || (f.hz > 10 && f.hz < 20000)).toBe(true);
      });
      App.allocator.plan({ machine: 'ZX128', length: d.frames.length + 2, parts: { drums: { kit: { hit: { role: d.role, frames: d.frames } }, hits: [{ drum: 'hit', on: 0 }] } } });
    });
  });
  it('weighs loudness over time and the hiss colour above pitch', () => {
    expect(K.DRUM_WEIGHT.loudness > K.DRUM_WEIGHT.pitch).toBe(true);
    expect(K.DRUM_WEIGHT.colour > K.DRUM_WEIGHT.pitch).toBe(true);
  });
  it('a drum of our own engine scores itself higher than a changed one', () => {
    const ref = A.playDrum(kick, kick.frames.length + 4, { sampleRate: RATE });
    const want = A.heard(ref);
    const self = K.scoreDrum(App, kick, want, kick.frames.length + 4);
    const other = K.scoreDrum(App, rock.drums.filter((d) => d.id === 'hat')[0], want, kick.frames.length + 4);
    expect(self.fit > other.fit).toBe(true);
    expect(self.fit >= 95).toBe(true);
  });
  it('the search keeps the start where nothing is closer, and never scores under it', () => {
    const ref = A.playDrum(kick, kick.frames.length + 4, { sampleRate: RATE });
    const r = K.searchDrum(App, kick, A.heard(ref), kick.frames.length + 4, [kick], 30);
    expect(r.score.fit >= K.scoreDrum(App, kick, A.heard(ref), kick.frames.length + 4).fit).toBe(true);
  });
});

describe('fit-kits: proposed drums capped', () => {
  const long = (n) => ({ id: 'crash', name: 'Crash', role: 'cymbal', frames: Array.from({ length: n }, (_, i) => ({ level: Math.max(1, 14 - Math.floor(i / 8)), hz: null, noise: 2 })) });
  it('caps crash, ride, gong and concert bass drum at 50 frames, every other drum at 27', () => {
    expect(K.DRUM_CAP_LONG).toBe(50);
    expect(K.DRUM_CAP_SHORT).toBe(27);
    expect(K.DRUM_FADE).toBe(4);
    const drum = (kitId, id) => App.presets.kits[kitId].drums.filter((d) => d.id === id)[0];
    expect(K.drumCap('rock', drum('rock', 'crash'))).toBe(50);
    expect(K.drumCap('rock', drum('rock', 'ride'))).toBe(50);
    expect(K.drumCap('darkwave', drum('darkwave', 'ride'))).toBe(50);
    expect(K.drumCap('orchestra', drum('orchestra', 'metal'))).toBe(50);
    expect(drum('orchestra', 'metal').name).toBe('Gong');
    expect(K.drumCap('orchestra', drum('orchestra', 'kick'))).toBe(50);
    expect(drum('orchestra', 'kick').name).toBe('Concert bass drum');
    expect(K.drumCap('rock', drum('rock', 'kick'))).toBe(27);
    expect(K.drumCap('lofi', drum('lofi', 'kick'))).toBe(27);
    expect(K.drumCap('darkwave', drum('darkwave', 'metal'))).toBe(27);
    expect(K.drumCap('rock', drum('rock', 'openHat'))).toBe(27);
  });
  it('a capped drum keeps its frames up to the cut and fades over the last 4 to silence; a drum within the cap is unchanged', () => {
    const d = long(80);
    const c = K.capDrum(d, 27);
    expect(c.frames.length).toBe(27);
    for (let i = 0; i < 23; i++) expect(c.frames[i]).toEqual(d.frames[i]);
    const tail = c.frames.slice(23).map((f) => f.level);
    for (let j = 0; j < 4; j++) {
      expect(tail[j] < d.frames[23 + j].level).toBe(true);
      expect(c.frames[23 + j].noise).toBe(d.frames[23 + j].noise);
      if (j) expect(tail[j] < tail[j - 1]).toBe(true);
    }
    expect(tail[3] <= 3).toBe(true);
    const short = long(20);
    expect(K.capDrum(short, 27)).toEqual(short);
    // The planner takes it.
    App.allocator.plan({ machine: 'ZX128', length: 30, parts: { drums: { kit: { hit: { role: c.role, frames: c.frames } }, hits: [{ drum: 'hit', on: 0 }] } } });
  });
  it('the faded cut has no click the reference cut the same way lacks (the waveform checks)', () => {
    const d = long(80);
    const fps = App.core.frameRate('ZX128');
    const uncut = A.playDrum(d, 84, { sampleRate: RATE }).samples;
    const r = K.endClicks(App, K.capDrum(d, 27), uncut, 27, 'ZX128');
    expect(r.fails).toEqual([]);
    expect(r.at).toBe(Math.round((27 / fps) * RATE));
    // A hard cut at the same frame, with no fade, is heard as a click.
    const hard = Object.assign({}, d, { frames: d.frames.slice(0, 27) });
    expect(K.endClicks(App, hard, uncut, 27, 'ZX128').fails.length > 0).toBe(true);
  });
  it('the cut reference is the recording up to the cut frame, faded over the same 4 frames, silent after, as long as the recording', () => {
    const fps = App.core.frameRate('ZX128');
    const ref = new Float32Array(RATE * 2).fill(0.5);
    const cut = K.cutReference(App, ref, 27, 'ZX128');
    const at = Math.round((27 / fps) * RATE);
    const fadeFrom = at - Math.round((4 / fps) * RATE);
    expect(cut.length).toBe(ref.length);
    expect(cut[0]).toBe(0.5);
    expect(cut[fadeFrom - 1]).toBe(0.5);
    expect(cut[fadeFrom + 10] < 0.5).toBe(true);
    expect(Math.abs(cut[at - 1]) < 0.01).toBe(true);
    for (let i = at; i < cut.length; i += 997) expect(cut[i]).toBe(0);
    // The recording itself is left as it was.
    expect(ref[at + 5]).toBe(0.5);
  });
  it('a capped drum is scored against the cut reference, the whole-recording score kept beside it', () => {
    const d = long(80);
    const machine = 'ZX128';
    const total = 84;
    const uncut = A.playDrum(d, total, { sampleRate: RATE }).samples;
    const capped = K.capDrum(d, 27);
    const s = K.scoreCapped(App, capped, uncut, 27, total, machine);
    expect(typeof s.fit).toBe('number');
    expect(typeof s.whole).toBe('number');
    expect(typeof s.wholeParts).toBe('object');
    // Against the whole ringing drum the cap is what is measured; against
    // the same drum cut the same way, the capped drum is near a copy.
    expect(s.fit > s.whole).toBe(true);
    expect(s.fit > 95).toBe(true);
    expect(s.whole).toBe(K.scoreDrum(App, capped, A.heard(A.recording([uncut], RATE)), total, machine).fit);
  });
});

describe('fit-kits: phrases and kit beats', () => {
  it('a drum phrase is one bar of 16 steps, 6 frames a step, the hits where the drum plays', () => {
    const p = K.drumPhrase('snare');
    expect(p.frames).toBe(96);
    expect(p.hits.map((h) => h.on)).toEqual([24, 72]);
    expect(K.drumPhrase('kick').hits[0].on).toBe(0);
    expect(K.drumPhrase('crash').hits.length).toBe(1);
  });
  it("a kit's beat is two bars: its style beat, then a fill that plays every drum of the kit", () => {
    App.presets.EARLIER_KITS.forEach((kitId) => {
      const kit = App.presets.kits[kitId];
      const b = K.kitBeat(App, kitId);
      expect(b.frames).toBe(192);
      const used = {};
      b.hits.forEach((h) => { used[h.drum] = true; expect(kit.drums.some((d) => d.id === h.drum)).toBe(true); });
      kit.drums.forEach((d) => expect(used[d.id]).toBe(true));
    });
  });
});

describe('fit-kits: the listening data', () => {
  it('marks a proposal scoring under the current sound "lower score: judge by ear", and keeps the long file of a capped drum beside its new one', () => {
    const fits = [
      { id: 'alarm', family: 'scifi', name: 'Alarm', reference: 'synthesis', old: 96, new: 70, proposed: true, files: { real: 'r.wav', old: 'o.wav', new: 'n.wav' } },
      { id: 'sawLead', family: 'chip', name: 'Saw lead', reference: 'synthesis', old: 60, new: 70, proposed: true, files: { real: 'r.wav', old: 'o.wav', new: 'n.wav' } },
      { kit: 'rock', id: 'crash', name: 'Crash', reference: 'recording', old: 40, new: 66, proposed: true, files: { real: 'c-real.wav', old: 'c-old.wav', new: 'c-new.wav', long: 'c-long.wav' } }
    ];
    const d = K.listeningData(App, fits, []);
    const row = (id) => d.tables.reduce((a, t) => a.concat(t.rows), []).filter((r) => r.id === id)[0];
    expect(row('alarm').note).toBe('lower score: judge by ear');
    expect(row('sawLead').note).toBe(null);
    expect(row('crash').files.long).toBe('c-long.wav');
  });
  it('makes one table a family and one a kit, every row with its files', () => {
    const fits = [
      { id: 'pulseBass', family: 'synth', name: 'Pulse bass', reference: 'synthesis', old: 60, new: 70, files: { real: 'a-real.wav', old: 'a-old.wav', new: 'a-new.wav' } },
      { id: 'sawLead', family: 'chip', name: 'Saw lead', reference: 'synthesis', old: 50, new: 50, files: { real: 'b-real.wav', old: 'b-old.wav', new: null } },
      { kit: 'rock', id: 'kick', name: 'Kick', reference: 'recording', old: 40, new: 66, files: { real: 'k-real.wav', old: 'k-old.wav', new: 'k-new.wav' } }
    ];
    const d = K.listeningData(App, fits, [{ kit: 'rock', files: { real: null, old: 'rock-old.wav', new: 'rock-new.wav' } }]);
    expect(d.tables.map((t) => t.id)).toEqual(['chip', 'synth', 'kit-rock']);
    d.tables.forEach((t) => t.rows.forEach((r) => expect(typeof r.files.old).toBe('string')));
    expect(d.tables[2].beat.files.new).toBe('rock-new.wav');
  });
  it('a proposal that scores under the current sound (it passes the waveform checks the current one fails) is still listed as proposed', () => {
    const fits = [{ id: 'alarm', family: 'scifi', name: 'Alarm', reference: 'synthesis', old: 96, new: 70, proposed: true, files: { real: 'r.wav', old: 'o.wav', new: 'n.wav' } }];
    const row = K.listeningData(App, fits, []).tables[0].rows[0];
    expect(row.proposed).toBe(true);
    expect(row.files.new).toBe('n.wav');
    expect(K.listeningData(App, [Object.assign({}, fits[0], { proposed: undefined, new: 97 })], []).tables[0].rows[0].proposed).toBe(true);
  });
});
