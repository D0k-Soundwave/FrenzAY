// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-010, FMT-011, NOT-010, NOT-016, SND-026, NFR-008. Importers given
// damaged and hostile files: each refuses with a reason the app words, or
// comes in as a song that can be saved, and none holds the page for long.
// The cases are small hand-built copies of what a stress run of damaged
// files found: a tab whose names make a ukulele read as a bass, a MIDI file
// of 37 bytes that claims a song of years, a score with an octave of 10^15,
// a tune whose last note is a short hit just after a whole block, MIDI with
// a tempo of 0, one key struck tens of thousands of times and never ended,
// random bytes named as a MOD, a long MOD sample fitted as a drum, and a
// sound file with a volume line of millions of frames.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
global.DOMParser = require('../../helpers/xml.js').DOMParser;
load('src/analysis/index.js');
load('src/analysis/dsp.js');
load('src/analysis/notes.js');
load('src/analysis/copy-sound.js');
load('src/presets/part-sounds.js');
load('src/allocator/planner.js');
load('src/engine/render.js');
load('src/optimise/index.js');
load('src/optimise/range-tuning.js');
load('src/optimise/balance.js');
load('src/formats/mod.js');
load('src/formats/midi.js');
load('src/formats/zip.js');
load('src/conversion/index.js');
load('src/conversion/midi-song.js');
load('src/conversion/mod-song.js');
load('src/formats/musicxml.js');
load('src/notation/score.js');
load('src/notation/entry.js');
load('src/notation/text-tab.js');
load('src/ui/my-sounds-model.js');
load('src/ui/strings.js');
load('src/ui/strings-en.js');
load('src/ui/strings-midi-en.js');
load('src/ui/strings-mod-en.js');
load('src/ui/strings-musicxml-en.js');
load('src/ui/strings-notation-en.js');
const App = load('src/formats/import-steps.js');
const F = App.formats;
const core = App.core;
const n = App.notation;

// ---- MIDI by hand (the published Standard MIDI File layout)
function vlq(v) {
  const out = [v & 0x7f];
  while ((v = Math.floor(v / 128)) > 0) out.unshift((v & 0x7f) | 0x80);
  return out;
}
const long = (v) => [(v >>> 24) & 0xff, (v >> 16) & 0xff, (v >> 8) & 0xff, v & 0xff];
function midiOf(ppq, events) {
  const body = events.concat([0, 0xff, 0x2f, 0]);
  return Uint8Array.from([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, ppq >> 8, ppq & 255, 0x4d, 0x54, 0x72, 0x6b].concat(long(body.length), body));
}
// Quarter notes [delta, length] on channel 0 at 96 ticks a beat.
function line(notes) {
  const ev = [];
  notes.forEach(([delta, length, note]) => { ev.push(...vlq(delta), 0x90, note, 100, ...vlq(length), 0x80, note, 0); });
  return ev;
}

// ---- MusicXML by hand
const xmlOf = (notes, divisions) => new TextEncoder().encode('<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Flute</part-name></score-part></part-list>' +
  '<part id="P1"><measure number="1"><attributes><divisions>' + (divisions || 1) + '</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>' +
  notes + '</measure></part></score-partwise>');
const noteXml = (step, octave, duration, alter) => '<note><pitch><step>' + step + '</step>' + (alter !== undefined ? '<alter>' + alter + '</alter>' : '') + '<octave>' + octave + '</octave></pitch><duration>' + duration + '</duration></note>';

// ---- a MOD by hand (docs/04-file-formats.md, MOD)
function modOf(samples, options) {
  const o = options || {};
  const head = 20 + 31 * 30 + 2 + 128 + 4;
  const total = samples.reduce((s, x) => s + x.data.length, 0);
  const b = new Uint8Array(head + 1024 + total);
  const text = (at, s) => { for (let i = 0; i < s.length; i++) b[at + i] = s.charCodeAt(i); };
  text(0, 'hostile');
  samples.forEach((x, i) => {
    const at = 20 + i * 30;
    b[at + 22] = (x.data.length / 2) >> 8; b[at + 23] = (x.data.length / 2) & 255; b[at + 25] = 64;
    b[at + 28] = (x.loop ? x.data.length / 2 : 1) >> 8; b[at + 29] = (x.loop ? x.data.length / 2 : 1) & 255;
  });
  const ord = 20 + 31 * 30;
  b[ord] = 1; b[ord + 1] = 127;
  text(ord + 130, 'M.K.');
  (o.cells || []).forEach(([row, ch, smp, period]) => {
    const at = head + (row * 4 + ch) * 4;
    b[at] = (smp & 0xf0) | (period >> 8); b[at + 1] = period & 255; b[at + 2] = (smp & 15) << 4;
  });
  let at = head + 1024;
  samples.forEach((x) => { b.set(x.data, at); at += x.data.length; });
  return b;
}
// Seeded bytes: the same every run.
function noise(length, seed) {
  const b = new Uint8Array(length);
  let x = seed || 1;
  for (let i = 0; i < length; i++) { x = (x * 1103515245 + 12345) >>> 0; b[i] = x >>> 24; }
  return b;
}

const words = (id, values) => App.ui.t(id, values || {});

describe("tab: no note out of the song's range", () => {
  const tab = (names, fret) => names.map((nm, i) => nm + '|-' + (i === names.length - 1 ? fret : '-') + '--' + (i === 0 ? '0' : '-') + '---|').join('\n');
  const placed = (read) => {
    const s = core.createSong({ rows: 64, speed: 6 });
    const got = n.placeTextTab(s, 'A', 0, read, 4, 0);
    return { s, got };
  };
  it('an ukulele tab (names A E C G, read as a bass) is lifted by octaves so its lowest string is a note a song holds', () => {
    const r = n.readTextTab(tab(['A', 'E', 'C', 'G'], '0'));
    expect(r.ok).toBe(true);
    expect(Math.min(...r.strings)).toBeGreaterThanOrEqual(21);
    const { s, got } = placed(r);
    expect(got.notes).toBeGreaterThan(0);
    expect(core.validateSong(s).ok).toBe(true);
  });
  it('a group whose names repeat, and groups of 7 and 8 strings, leave a song that can be saved', () => {
    for (const names of [['E', 'E', 'E', 'E', 'E', 'E'], ['E', 'E', 'E', 'E', 'E', 'E', 'E', 'E'], ['e', 'B', 'G', 'D', 'A', 'E', 'B'], ['e', 'B', 'G', 'D', 'A', 'E', 'B', 'F#']]) {
      const r = n.readTextTab(tab(names, '0'));
      expect(r.ok, names.join(' ')).toBe(true);
      expect(r.strings.every((m) => m >= 21 && m <= 127), names.join(' ')).toBe(true);
      const { s } = placed(r);
      expect(core.validateSong(s).ok, names.join(' ')).toBe(true);
    }
  });
  it("a note still outside the song's notes is moved by octaves and counted, a chord as one", () => {
    const read = { strings: [64, 59, 55, 50, 45, 40], tuning: 'guitar', instrument: 'guitar', steps: 4, notes: [
      { step: 0, notes: [{ string: 6, fret: 0, midi: 10 }], slide: false },
      { step: 1, notes: [{ string: 1, fret: 0, midi: 64 }], slide: false },
      { step: 2, notes: [{ string: 1, fret: 0, midi: 124 }, { string: 2, fret: 0, midi: 128 }], slide: false }
    ], bars: [], guess: 1, skipped: [], techniques: 0 };
    const { s, got } = placed(read);
    expect(got.moved).toBe(2);
    expect(core.validateSong(s).ok).toBe(true);
    expect(s.patterns[0].channels['1A'][0].note).toBe(22);
    expect(App.ui.t('tabtext.moved', { n: 2 })).toContain('2');
  });
});

describe('MIDI and MusicXML: a song longer than the app holds is refused before it is built', () => {
  it('a 37-byte MIDI file of one note after 0x0FFFFFFF ticks is refused with the minutes it claims, at once', () => {
    const bytes = midiOf(1, [...vlq(0x0fffffff), 0x90, 60, 100, 1, 0x80, 60, 0]);
    expect(bytes.length).toBeLessThan(40);
    const t0 = Date.now();
    const r = F.importMIDI(bytes, { title: 'x' });
    expect(Date.now() - t0).toBeLessThan(2000);
    expect(r.ok).toBe(false);
    expect(r.id).toBe('song.refuse.too-long');
    expect(r.values.minutes).toBeGreaterThan(60);
    expect(r.values.most).toBe(core.PT3_LIMITS.positions);
    expect(words(r.id, r.values)).not.toContain('{');
  });
  it("a song of the order's 255 blocks comes in; one block more is refused", () => {
    // 4/4, 64 steps a block, 16 beats a block at 96 ticks a beat.
    const at = (blocks) => F.importMIDI(midiOf(96, line([[blocks * 16 * 96 - 96, 96, 60]])), { title: 'x' });
    const fits = at(255);
    expect(fits.ok).toBe(true);
    expect(fits.song.positions.length).toBe(255);
    expect(at(256).id).toBe('song.refuse.too-long');
  });
  it('a score note of duration 10^9 or a forward of 10^9 is refused the same way', () => {
    expect(F.importMusicXML(xmlOf(noteXml('C', 4, 1e9))).id).toBe('song.refuse.too-long');
    expect(F.importMusicXML(xmlOf(noteXml('C', 4, 1) + '<forward><duration>1000000000</duration></forward>' + noteXml('D', 4, 1))).id).toBe('song.refuse.too-long');
  });
});

describe('MusicXML: numbers no score can hold are damage', () => {
  it('an octave or an alter of 10^15 is refused as damaged at once, not brought into range a turn at a time', () => {
    for (const x of [noteXml('C', 1e15, 1), noteXml('C', 4, 1, 1e15), noteXml('C', 4, 1, '99999999999999999999')]) {
      const t0 = Date.now();
      const r = F.importMusicXML(xmlOf(x));
      expect(Date.now() - t0).toBeLessThan(2000);
      expect(r.id).toBe('musicxml.refuse.damaged');
      expect(words(r.id)).not.toContain('{');
    }
  });
  it('a negative duration and a backup to before the start are damage; an ordinary score still comes in', () => {
    expect(F.importMusicXML(xmlOf(noteXml('C', 4, -4))).id).toBe('musicxml.refuse.damaged');
    expect(F.importMusicXML(xmlOf(noteXml('C', 4, 1) + '<backup><duration>8</duration></backup>' + noteXml('D', 4, 1))).id).toBe('musicxml.refuse.damaged');
    expect(F.importMusicXML(xmlOf(noteXml('C', 4, 1) + noteXml('D', 4, 1, -1))).ok).toBe(true);
  });
  it("a note far outside the chip's notes from a reader is moved by octaves by arithmetic", () => {
    const read = { ppq: 4, notes: [{ tick: 0, length: 4, note: 1e9, velocity: 100, channel: 0 }, { tick: 4, length: 4, note: -1e9, velocity: 100, channel: 0 }], tempos: [], meters: [], programs: [], names: [''] };
    const t0 = Date.now();
    const made = App.conversion.songFromNotes(read, {});
    expect(Date.now() - t0).toBeLessThan(5000);
    expect(core.validateSong(made.song).ok).toBe(true);
  });
  it('a score is read in steps with progress words, as MIDI is', async () => {
    const steps = F.importMusicXmlSteps(xmlOf(noteXml('C', 4, 1) + noteXml('E', 4, 1)), { title: 'x' });
    const said = [];
    let r = steps.next();
    while (!r.done) { if (typeof r.value === 'string') said.push(r.value); r = steps.next(); }
    expect(r.value.ok).toBe(true);
    expect(said[0]).toBe('0');
    expect(said).toContain('30');
    expect(said.length).toBeGreaterThan(3);
    const paced = await F.importPaced('musicxml', xmlOf(noteXml('C', 4, 1)), { title: 'x' }, {});
    expect(paced.ok).toBe(true);
  });
});

describe('MIDI: the damage found in ordinary and damaged files', () => {
  it('a tune whose last note is a short hit just after a whole block comes in', () => {
    // Four bars of quarter notes, then a note of 0, 5 or 11 ticks (a sixteenth is 24).
    for (const len of [0, 5, 11, 12]) {
      const notes = [];
      for (let i = 0; i < 16; i++) notes.push([i ? 0 : 0, 96, 60 + (i % 5)]);
      notes.push([0, len, 72]);
      const r = F.importMIDI(midiOf(96, line(notes)), { title: 'x' });
      expect(r.ok, 'last note ' + len + ' ticks').toBe(true);
      expect(core.validateSong(r.song).ok).toBe(true);
    }
  });
  it('a tempo of 0 is left out and said; the song plays at the tempo it would have had', () => {
    const r = F.importMIDI(midiOf(96, [0, 0xff, 0x51, 3, 0, 0, 0].concat(line([[0, 96, 60], [0, 96, 62]]))), { title: 'x' });
    expect(r.ok).toBe(true);
    expect(r.report.notes.map((x) => x.id)).toContain('tempo-left-out');
    expect(r.song.bpm).toBe(120);
    expect(words('midi.import.tempo-left-out.one', { n: 1 })).not.toContain('{');
  });
  it('60,000 notes struck on one key and never ended are read in well under a second', () => {
    const ev = [];
    for (let i = 0; i < 60000; i++) ev.push(0, 0x90, 60, 100);
    const t0 = Date.now();
    const r = F.readMIDI(midiOf(96, ev));
    expect(Date.now() - t0).toBeLessThan(1000);
    expect(r.notes.length).toBe(60000);
  });
  it('the progress words move through the loudness balance, not held at 30', () => {
    const notes = [];
    for (let i = 0; i < 200; i++) notes.push([0, 48, 40 + (i * 7) % 40]);
    const steps = App.conversion.importMidiSteps(midiOf(96, line(notes)), { title: 'x' });
    const said = [];
    let r = steps.next();
    while (!r.done) { if (typeof r.value === 'string') said.push(Number(r.value)); r = steps.next(); }
    expect(r.value.ok).toBe(true);
    expect(said.filter((p) => p > 30 && p < 100).length).toBeGreaterThan(5);
    expect(said.every((p, i) => !i || p >= said[i - 1])).toBe(true);
  });
});

describe('MOD: checked before it is read, and fitted in steps', () => {
  it('random bytes, with or without a good tag, are refused with words', () => {
    const tagged = noise(70000, 7);
    'M.K.'.split('').forEach((c, i) => { tagged[1080 + i] = c.charCodeAt(0); });
    for (const b of [noise(70000, 3), noise(8000, 5), tagged]) {
      const r = F.readMOD(b);
      expect(r.ok).toBe(false);
      expect(r.id).toBe('mod.refuse.not-mod');
    }
    expect(words('mod.refuse.not-mod')).not.toContain('{');
  });
  it("a module within the layout's limits is still read", () => {
    const smp = { data: Uint8Array.from({ length: 64 }, (_, i) => (i % 32 < 16 ? 100 : -100) & 255) };
    const r = F.readMOD(modOf([smp], { cells: [[0, 0, 1, 428]] }));
    expect(r.ok).toBe(true);
  });
  it('a long looped sample fitted as a drum hands the page back at least every half second', () => {
    // A looped tone of 131,070 bytes, as the stress run's slowest module had.
    const data = Uint8Array.from({ length: 131070 }, (_, k) => Math.round(100 * Math.sin(k * 0.029)) & 255);
    const mod = F.readMOD(modOf([{ data, loop: true }]));
    const A = App.analysis;
    const rec = A.recording([F.renderModSample(mod.samples[0], 428, { seconds: 0.5, rate: 44100 })], 44100);
    const steps = A.copySoundSteps(rec, { machine: 'ZX128', part: 'drums' });
    let worst = 0;
    let r;
    do {
      const t0 = Date.now();
      r = steps.next();
      worst = Math.max(worst, Date.now() - t0);
    } while (!r.done);
    expect(r.value.ok).toBe(true);
    // Stop answers within half a second (the ruling for this fix).
    expect(worst).toBeLessThan(500);
  });
});

describe('the sound file: its numbers bounded', () => {
  const file = (sounds) => JSON.stringify({ mark: App.identity.soundFileMark, version: 1, sounds });
  it('a volume line longer than the longest note a song can play is left out and counted; a long name is cut', () => {
    const model = App.ui.mySoundsModel;
    const r = model.readSoundFile(file([
      { name: 'huge', sound: { volume: 'F'.repeat(5000000) } },
      { name: 'N'.repeat(5000), sound: { volume: 'FC' } },
      { name: 'ok', sound: { volume: 'F'.repeat(65280) } }
    ]));
    expect(r.ok).toBe(true);
    expect(r.sounds.map((s) => s.name.length)).toEqual([80, 2]);
    expect(r.left).toBe(1);
  });
});
