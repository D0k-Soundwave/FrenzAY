// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-028. "Keep the slide" (scene-features spec 0.2, section 2): a
// note field for cells, on or off. A note with it on starts without
// clearing the slide amount built up so far, as SQ-Tracker's player does
// when a note is changed without its sample; set by the SQT import only.
// The cell field is `keepSlide: true` (left out when off), on a note
// number only. The sequencer keeps the amount; the slide itself goes on
// only where the cell names it again. The compact form and the PT3 cells
// path hold it as copies of the note's sound carrying the kept amount
// (core.keptSlidesAsSounds), only where every frame plays the same; a
// project file with it is written in layout 8. A song without it plays as
// before.
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const { describe, it, expect, load, gridOf } = require('../../helpers/harness.js');
const App = load('src/formats/pt3.js');
for (const f of ['src/formats/pt3-fit.js', 'src/formats/stream.js', 'src/players/index.js', 'src/players/stream-bin.js', 'src/players/compact-bin.js',
  'src/players/compact-lite-bin.js', 'src/formats/compact.js', 'src/formats/spectrum.js']) load(f);
const core = App.core;
const formats = App.formats;

const tone = (f) => f[0] | ((f[1] & 15) << 8);
const slide = { type: 'slide', delay: 1, step: 3 };

// Channel A: a note sliding down, a note changed with the slide kept and
// sliding on, a note starting afresh and sliding, and a note keeping that
// slide without sliding on. Speed 2: four rows are 8 frames.
function song(keep, extra) {
  const s = core.createSong({ rows: 16 });
  s.speed = 2;
  s.samples = [{ name: '', loop: 0, frames: [{ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] }];
  const a = s.patterns[0].channels['1A'];
  a[0] = { note: 48, sample: 0, effects: [slide] };
  a[4] = Object.assign({ note: 52, effects: [slide] }, keep ? { keepSlide: true } : {});
  a[8] = { note: 55, effects: [slide] };
  a[12] = Object.assign({ note: 50 }, keep ? { keepSlide: true } : {});
  if (extra) extra(s);
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}

describe('keep the slide: the cell field', () => {
  it('is true on a note number, and refused off a note, on a note off, or as anything but true', () => {
    expect(core.validateSong(song(true), { firstNotes: false }).ok).toBe(true);
    const bad = (cell) => core.validateSong(song(false, (s) => { s.patterns[0].channels["1B"][0] = cell; }), { firstNotes: false }).ok;
    expect(bad({ note: 48, keepSlide: true })).toBe(true);
    expect(bad({ note: 48, keepSlide: false })).toBe(false);
    expect(bad({ note: 48, keepSlide: 1 })).toBe(false);
    expect(bad({ sample: 0, keepSlide: true })).toBe(false);
    expect(bad({ note: 'off', keepSlide: true })).toBe(false);
  });

  it('a project file keeps it, in layout 8; a song without it is written as before', () => {
    const s = song(true);
    const text = core.writeProject(s).text;
    expect(JSON.parse(text).version).toBe(core.PROJECT_VERSION);
    const back = core.readProject(text);
    expect(back.ok).toBe(true);
    expect(back.song.patterns[0].channels['1A'][4].keepSlide).toBe(true);
    expect(JSON.parse(core.writeProject(song(false)).text).version).toBe(core.PROJECT_VERSION);
    expect(core.hasKeptSlides(s)).toBe(true);
    expect(core.hasKeptSlides(song(false))).toBe(false);
  });
});

describe('keep the slide: editing a cell that holds it', () => {
  it('the Pro grid takes it away with the note, or with a note off typed over it, and keeps it on a new note', () => {
    load('src/ui/tracker-model.js');
    const t = App.ui.tracker;
    const s = song(true);
    t.editCell(gridOf(s.patterns[0]), 0, 4, { note: null });
    expect(s.patterns[0].channels['1A'][4].keepSlide).toBe(undefined);
    expect(core.validateSong(heldSong(s), { firstNotes: false }).ok).toBe(true);
    const s2 = song(true);
    t.editCell(gridOf(s2.patterns[0]), 0, 4, { note: 'off' });
    expect(s2.patterns[0].channels['1A'][4].keepSlide).toBe(undefined);
    expect(core.validateSong(heldSong(s2), { firstNotes: false }).ok).toBe(true);
    const s3 = song(true);
    t.editCell(gridOf(s3.patterns[0]), 0, 4, { note: 53 });
    expect(s3.patterns[0].channels['1A'][4].keepSlide).toBe(true);
  });
});

describe('keep the slide: the sequencer', () => {
  const kept = core.sequenceSong(song(true)).frames;
  const plain = core.sequenceSong(song(false)).frames;
  it('a note with it starts on the slide built up so far, and slides on where the cell names the slide', () => {
    // 8 frames of 3 periods each: 24 built up when the second note starts.
    for (let i = 8; i < 16; i++) expect(tone(kept[i]) - tone(plain[i]), 'frame ' + i).toBe(24);
    expect(tone(kept[9]) - tone(kept[8])).toBe(3);
  });
  it('a note without it starts afresh, as before', () => {
    for (let i = 0; i < 8; i++) expect(tone(kept[i])).toBe(tone(plain[i]));
    for (let i = 16; i < 24; i++) expect(tone(kept[i])).toBe(tone(plain[i]));
  });
  it('a note keeping a slide its cell does not name holds the amount and slides no further', () => {
    for (let i = 24; i < 32; i++) expect(tone(kept[i]) - tone(plain[i]), 'frame ' + i).toBe(24);
    expect(tone(kept[31])).toBe(tone(kept[24]));
  });
  it('on a song without it, every frame is as before (the cell without the field)', () => {
    const s = song(true);
    s.patterns[0].channels['1A'].forEach((c) => { if (c) delete c.keepSlide; });
    expect(core.sequenceSong(heldSong(s)).frames).toEqual(plain);
  });
});

describe('keep the slide: held as copies of the sound', () => {
  it('core.keptSlidesAsSounds gives the song with no kept slide, each such note on a copy of its sound carrying the amount, every frame the same', () => {
    const s = song(true);
    const before = JSON.stringify(s);
    const held = core.keptSlidesAsSounds(s);
    expect(JSON.stringify(s)).toBe(before);
    expect(held).not.toBe(null);
    expect(core.hasKeptSlides(held)).toBe(false);
    expect(held.samples.length).toBe(2);
    expect(core.instrumentForm.editable(held.samples[1]).frames[0].pitch).toBe(24);
    const a = held.patterns[held.positions[0]].channels['1A'];
    expect(a[4].sample).toBe(1);
    expect(a[8].sample).toBe(0);
    expect(a[12].sample).toBe(1);
    expect(core.sequenceSong(heldSong(held)).frames).toEqual(core.sequenceSong(heldSong(s)).frames);
  });
  it('a song without one is given back as it is', () => {
    const s = song(false);
    expect(core.keptSlidesAsSounds(s)).toBe(s);
  });
  it('a block played in two places with different amounts gets a copy for each', () => {
    const s = song(true, (x) => {
      x.patterns.push(JSON.parse(JSON.stringify(x.patterns[0])));
      // The second block slides twice as fast before its kept note.
      x.patterns[1].channels['1A'][0].effects = [{ type: 'slide', delay: 1, step: 6 }];
      x.positions = [0, 1, 0];
    });
    const held = core.keptSlidesAsSounds(s);
    expect(held).not.toBe(null);
    expect(core.hasKeptSlides(held)).toBe(false);
    expect(core.sequenceSong(heldSong(held)).frames).toEqual(core.sequenceSong(heldSong(s)).frames);
  });
  it('where a copy cannot play the same, null (a sound whose pitch accumulates)', () => {
    const s = song(true, (x) => { x.samples[0].frames = [{ tone: true, noise: false, env: false, volume: 15, pitch: 1, noiseOffset: 0, volumeSlide: 0, pitchAccumulates: true }]; });
    expect(core.keptSlidesAsSounds(s)).toBe(null);
  });
});

describe('keep the slide: the exports', () => {
  it('the compact form holds it, every frame as the app', () => {
    const s = song(true);
    const built = formats.buildCompact(s, { target: 'ZX128' });
    expect(built.ok).toBe(true);
  });
  it('the compact form refuses one it cannot hold, saying so, rather than play it wrong', () => {
    const s = song(true, (x) => { x.samples[0].frames = [{ tone: true, noise: false, env: false, volume: 15, pitch: 1, noiseOffset: 0, volumeSlide: 0, pitchAccumulates: true }]; });
    const built = formats.buildCompact(s, { target: 'ZX128' });
    expect(built.ok).toBe(false);
    expect(built.reasonId).toBe('differs');
  });
  it('PT3 holds it as copies of the sound, read back playing every frame as the app (apart from PT3 note table tuning, the same as the song without it)', () => {
    const s = song(true);
    const out = formats.exportPT3(s);
    expect(out.ok).toBe(true);
    expect(out.report.path).toBe('cells');
    const back = formats.importPT3(out.bytes).song;
    expect(core.hasKeptSlides(back)).toBe(false);
    const plainOut = formats.exportPT3(song(false));
    const got = core.sequenceSong(heldSong(back)).frames;
    const plain = core.sequenceSong(formats.importPT3(plainOut.bytes).song).frames;
    const want = core.sequenceSong(heldSong(s)).frames;
    const was = core.sequenceSong(song(false)).frames;
    for (let i = 0; i < 32; i++) expect(tone(got[i]) - tone(plain[i]), 'frame ' + i).toBe(tone(want[i]) - tone(was[i]));
    for (let i = 0; i < 32; i++) expect(Array.from(got[i]).slice(6), 'frame ' + i).toEqual(Array.from(want[i]).slice(6));
  });
  it('a song without it exports byte for byte as before (the cells path, no copies)', () => {
    const s = song(false);
    const out = formats.exportPT3(s);
    expect(out.ok).toBe(true);
    expect(out.report.path).toBe('cells');
    expect(formats.importPT3(out.bytes).song.samples.length).toBe(1);
  });
});
