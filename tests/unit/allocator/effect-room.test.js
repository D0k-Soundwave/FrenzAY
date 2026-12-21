// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: VCH-011, SND-006, EDT-013, EXP-006; roadmap M4.25. Sound effects
// placed by the planner, its side only: for each frame of each song in the
// project, the channel an effect may take with the least harm to the
// music, as data an export will carry. Harm is what the music on that
// channel would lose for the next few frames: how loud it is, and whose it
// is (the Tune most, then the Bass, then the Drums, then the Chords and
// the Echo). No player code here.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/presets/part-sounds.js');
load('src/presets/sound-library.js');
load('src/ui/sounds-model.js');
load('src/presets/beats.js');
load('src/presets/chord-sets.js');
load('src/presets/styles.js');
load('src/presets/songs.js');
load('src/ui/start-model.js');
const App = load('src/allocator/effect-room.js');
const core = App.core;
const room = App.allocator.effectRoom;

// A song of cells, 32 rows at speed 3: each channel given as [from row,
// to row, volume] it sounds over, silent elsewhere.
function cells(spec) {
  const song = core.createSong({ target: { machine: 'ZX128' }, rows: 32, speed: 3 });
  song.samples = [{ name: 'plain', loop: 0, frames: [{ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] }]; global.App.core.storeInstruments(song);
  const p = song.patterns[0];
  spec.forEach((runs, c) => {
    runs.forEach(([from, to, volume]) => {
      App.core.positionCells(p)[c][from] = { note: 60 + c * 4, sample: 0, volume };
      if (to < 32) App.core.positionCells(p)[c][to] = { note: 'off' };
    });
  });
  require('../../helpers/song-held.js').held(global.App.core, song);
  return song;
}

describe('the channel an effect may take, frame by frame (VCH-011)', () => {
  it('a silent channel is taken: C when only A and B play', () => {
    const song = cells([[[0, 32, 15]], [[0, 32, 15]], []]);
    expect(core.validateSong(song).errors).toEqual([]);
    const r = room(song);
    expect(r.songs.length).toBe(1);
    const s = r.songs[0];
    expect(s.frames).toBe(core.sequenceSong(song).frames.length);
    expect(Array.from(new Set(s.channels))).toEqual([2]);
    expect(s.runs).toEqual([{ from: 0, channel: 2 }]);
  });

  it('it moves to the channel that falls silent, ahead of time, and stays put while nothing better comes', () => {
    // A plays throughout; B the first half; C the second half.
    const song = cells([[[0, 32, 15]], [[0, 16, 15]], [[16, 32, 15]]]);
    const s = room(song).songs[0];
    const half = 16 * 3;
    // Early on C is free, late on B is.
    expect(s.channels[0]).toBe(2);
    expect(s.channels[s.frames - 1]).toBe(1);
    // The change comes before B falls silent: an effect started there would
    // otherwise run into the music on C.
    const change = s.runs[1].from;
    expect(change <= half && change >= half - App.allocator.EFFECT_ROOM.WINDOW).toBe(true);
    expect(s.runs.length).toBe(2);
    // Never A, the loudest throughout.
    expect(Array.from(s.channels).indexOf(0)).toBe(-1);
  });

  it('a buzz is heard with its tone and hiss shut: the channel playing it is not taken for a silent one', () => {
    // A buzz bass on C: the volume on the envelope, tone and hiss off, so
    // the chip plays the envelope itself. A and B play plain notes quieter
    // than a full channel.
    const song = cells([[[0, 32, 8]], [[0, 32, 8]], []]);
    song.samples.push({ name: 'buzz', loop: 0, frames: [{ tone: false, noise: false, env: true, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] }); global.App.core.storeInstruments(song);
    song.patterns[0].channels['1C'][0] = { note: 36, sample: 1, volume: 15, envelope: { shape: 8, period: 40 } };
    const played = core.sequenceSong(song).frames[0];
    expect(played[7] & 0x24).toBe(0x24);
    expect(played[10] & 0x10).toBe(0x10);
    expect(Array.from(new Set(room(song).songs[0].channels))).toEqual([1]);
  });

  it('a fading note counts at the level it started at, until it ends: a fading Tune is still the Tune', () => {
    // A: a note that fades from full to 2 and holds there; B a plain note
    // at 8; C a plain note at full. Heard frame by frame, A falls below B
    // within a few frames; held at its start, it never does.
    const song = cells([[[0, 32, 15]], [[0, 32, 8]], [[0, 32, 15]]]);
    const fade = [];
    for (let v = 15; v >= 2; v--) fade.push({ tone: true, noise: false, env: false, volume: v, pitch: 0, noiseOffset: 0, volumeSlide: 0 });
    song.samples.push({ name: 'fade', loop: fade.length - 1, frames: fade }); global.App.core.storeInstruments(song);
    song.patterns[0].channels['1A'][0].sample = 1;
    expect(core.validateSong(song).errors).toEqual([]);
    const played = core.sequenceSong(song).frames;
    expect(played[60][8] < played[60][9]).toBe(true);
    expect(Array.from(new Set(room(song).songs[0].channels))).toEqual([1]);
  });

  it('the held level ends with the note: a new, quieter note on the same channel counts at its own level', () => {
    // A as above for the first half, then a new plain note at 4.
    const song = cells([[[0, 16, 15], [16, 32, 4]], [[0, 32, 8]], [[0, 32, 15]]]);
    const fade = [];
    for (let v = 15; v >= 2; v--) fade.push({ tone: true, noise: false, env: false, volume: v, pitch: 0, noiseOffset: 0, volumeSlide: 0 });
    song.samples.push({ name: 'fade', loop: fade.length - 1, frames: fade }); global.App.core.storeInstruments(song);
    song.patterns[0].channels['1A'][0].sample = 1;
    const voices = core.sequenceSong(song).voices;
    expect([voices[0][0].age, voices[47][0].age, voices[48][0].age]).toEqual([0, 47, 0]);
    const s = room(song).songs[0];
    expect(s.channels[0]).toBe(1);
    // Well into the quiet note (the last frames look round to the loud
    // start).
    expect(s.channels[72]).toBe(0);
  });

  it('a voice doubling another channel weighs half: of two channels on the same note, one is taken before a quieter third', () => {
    // A and B both play C4 at full; C plays E4 at 12. Taking B leaves C4
    // playing on A.
    const song = cells([[[0, 32, 15]], [[0, 32, 15]], [[0, 32, 12]]]);
    song.patterns[0].channels['1B'][0].note = 60;
    expect(App.allocator.EFFECT_ROOM.DOUBLED).toBe(0.5);
    expect(Array.from(new Set(room(song).songs[0].channels))).toEqual([1]);
  });

  it("in a song of parts the voices show the Thicken layer: the Tune's note, on another channel", () => {
    const demo = App.ui.startModel.buildSong(App.presets.songs.demo);
    const seq = core.sequenceSong(demo);
    let layers = 0;
    seq.voices.forEach((V, f) => {
      (V || []).forEach((v, c) => {
        if (!v || !v.layer) return;
        layers++;
        const own = [0, 1, 2].filter((d) => d !== c && seq.lanes[f][d] === seq.lanes[f][c] && V[d] && !V[d].layer);
        expect(own.length, 'frame ' + f).toBe(1);
        expect(V[own[0]].note).toBe(v.note);
      });
    });
    expect(layers > 0).toBe(true);
  });

  it('a quieter channel is taken before a louder one', () => {
    const song = cells([[[0, 32, 15]], [[0, 32, 6]], [[0, 32, 15]]]);
    expect(Array.from(new Set(room(song).songs[0].channels))).toEqual([1]);
  });

  // A part on the taken channel is lost only where it plays on no other
  // channel that frame: Thicken's second voice is the Tune doubled, and
  // taking it leaves the Tune playing.
  it('in a song of parts the Tune keeps its own channel and the Bass is spared before the Chords: the demo song', () => {
    const demo = App.ui.startModel.buildSong(App.presets.songs.demo);
    expect(core.validateSong(demo).errors).toEqual([]);
    const r = room(demo);
    const s = r.songs[0];
    const lanes = core.sequenceSong(demo).lanes;
    const lost = { tune: 0, bass: 0 };
    let doubled = 0;
    for (let f = 0; f < s.frames; f++) {
      const L = lanes[f] || [];
      const part = L[s.channels[f]];
      if (!part) continue;
      if ([0, 1, 2].some((c) => c !== s.channels[f] && L[c] === part)) doubled++;
      else if (lost[part] !== undefined) lost[part]++;
    }
    const share = (n) => n / s.frames;
    console.log('NOTE: the demo song: ' + s.frames + ' frames, ' + s.runs.length + ' changes of channel; the Tune lost on ' + Math.round(share(lost.tune) * 100) +
      '% of frames, the Bass on ' + Math.round(share(lost.bass) * 100) + '%, a doubled part taken on ' + Math.round(share(doubled) * 100) + '%; data ' + r.bytes.runs + ' bytes as runs, ' + r.bytes.packed + ' bytes at 2 bits a frame');
    expect(share(lost.tune) < 0.1, 'Tune lost ' + share(lost.tune)).toBe(true);
    expect(share(lost.bass) < 0.1, 'Bass lost ' + share(lost.bass)).toBe(true);
  });

  it('the Lullaby: its fading Tune keeps its channel; which channel each song takes most', () => {
    const most = (s) => {
      const n = [0, 0, 0];
      s.channels.forEach((c) => n[c]++);
      const c = n.indexOf(Math.max(...n));
      return 'ABC'[c] + ' ' + Math.round(n[c] / s.frames * 100) + '%';
    };
    const lullaby = App.ui.startModel.buildSong(App.presets.songs.examples.find((x) => x.id === 'wiegenlied'));
    const s = room(lullaby).songs[0];
    const lanes = core.sequenceSong(lullaby).lanes;
    let lost = 0;
    for (let f = 0; f < s.frames; f++) {
      const L = lanes[f] || [];
      if (L[s.channels[f]] === 'tune' && ![0, 1, 2].some((c) => c !== s.channels[f] && L[c] === 'tune')) lost++;
    }
    const demo = room(App.ui.startModel.buildSong(App.presets.songs.demo)).songs[0];
    console.log('NOTE: the channel an effect takes most: the demo song ' + most(demo) + ', the Lullaby ' + most(s) + ' (' + s.runs.length + ' changes of channel); the Lullaby Tune lost on ' + Math.round(lost / s.frames * 100) + '% of frames');
    expect(lost / s.frames < 0.1, 'Tune lost ' + lost / s.frames).toBe(true);
  });

  it('the weights: the Tune, then the Bass, then a block of cells, the Drums, the Chords and the Echo', () => {
    const W = App.allocator.EFFECT_ROOM.WEIGHT;
    expect([W.tune, W.bass, App.allocator.EFFECT_ROOM.CELLS, W.drums, W.chords, W.echo]).toEqual([3, 2.5, 2, 1.5, 1, 1]);
    expect(App.allocator.EFFECT_ROOM.DOUBLED).toBe(0.5);
  });

  it('every song of the project has its own list; the data reads back to the same channels', () => {
    const song = cells([[[0, 32, 15]], [[0, 32, 15]], []]);
    core.addSubsong(song, { title: 'Level 1', rows: 16 });
    const level = core.subsongOf(song, 1);
    level.patterns[0].channels['1C'][0] = { note: 50, sample: 0, volume: 15 };
    core.setSubsong(song, 1, level);
    const r = room(song);
    expect(r.songs.length).toBe(2);
    expect(r.songs[1].frames).toBe(core.sequenceSong(core.subsongOf(song, 1)).frames.length);
    expect(r.songs[1].channels[0] === 2).toBe(false);
    r.songs.forEach((s) => {
      const bytes = App.allocator.effectRoomBytes(s);
      expect(bytes.length).toBe(2 * s.runs.length + 2);
      expect(Array.from(App.allocator.effectRoomFromBytes(bytes))).toEqual(Array.from(s.channels));
    });
    // The sizes: runs of two bytes and an end mark; or two bits a frame.
    expect(r.bytes.runs).toBe(r.songs.reduce((t, s) => t + 2 * s.runs.length + 2, 0));
    expect(r.bytes.packed).toBe(r.songs.reduce((t, s) => t + Math.ceil(s.frames / 4), 0));
  });

  it('a run longer than two bytes hold is split, and reads back', () => {
    const s = { frames: 40000, channels: new Uint8Array(40000).fill(1), runs: [{ from: 0, channel: 1 }] };
    const bytes = App.allocator.effectRoomBytes(s);
    expect(bytes.length).toBe(2 * 3 + 2);
    expect(App.allocator.effectRoomFromBytes(bytes).length).toBe(40000);
  });
});
