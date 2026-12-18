// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: ENG-011, ENG-010. Exact sound: playing, the offline renderer and WAV
// run at the target machine's real frame rate, never a round 50, and all
// three take it from the same place, so they cannot drift apart.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/ui/frame.js');
const App = load('src/formats/wav.js');
const { createSong, sequenceSong, frameRate, rateOf, FRAME_TIMING } = App.core;
const { renderOffline } = App.engine;
const { exportWAV } = App.formats;
const { createStore, createTransport, tracker } = App.ui;

// The same short tune for any machine: 16 rows at speed 6, 96 frames.
function tune(machine) {
  const s = createSong({ rows: 16, speed: 6, target: { machine } });
  s.patterns[0].channels['1A'][0] = { note: 60, sample: 0, volume: 15 };
  s.patterns[0].channels['1A'][8] = { note: 64, sample: 0 };
  return s;
}

// Plays a song through the transport with a stand-in player and gives the
// settings the player was handed.
async function playedWith(song) {
  const plays = [];
  const player = {
    context: { currentTime: 0 }, on: () => {}, start: () => Promise.resolve({ started: true }),
    play: (frames, settings) => { plays.push(settings); }, stop: () => {}, close: () => {},
  };
  const win = { setTimeout: (fn) => { fn(); return 1; }, clearTimeout: () => {} };
  const transport = createTransport(createStore({ song }), win, { createPlayer: () => player });
  await transport.play();
  return plays[0];
}

describe('the real frame rate of each machine', () => {
  it('is the processor clock divided by the length of a frame', () => {
    // [P: docs/17-hover-help.md section 3; docs/figures-register.md]
    expect(FRAME_TIMING.ZX128).toEqual({ cpuClock: 3546900, tstates: 70908 });
    expect(FRAME_TIMING.PENTAGON).toEqual({ cpuClock: 3500000, tstates: 71680 });
    expect(frameRate('ZX128')).toBe(3546900 / 70908);        // [C: 50.021154...]
    expect(frameRate('PENTAGON')).toBe(3500000 / 71680);     // [C: 48.828125 exactly]
    expect(frameRate('ZX128')).toBeCloseTo(50.021154, 6);
    expect(frameRate('PENTAGON')).toBe(48.828125);
  });

  it('is never a round 50', () => {
    for (const machine of ['ZX128', 'PENTAGON', 'NEXT']) expect(frameRate(machine)).not.toBe(50);
  });

  it('refuses a machine it does not know', () => {
    expect(() => frameRate('C64')).toThrow(RangeError);
  });

  it('a song has the rate of its target machine', () => {
    expect(rateOf(tune('ZX128'))).toBe(frameRate('ZX128'));
    expect(rateOf(tune('PENTAGON'))).toBe(frameRate('PENTAGON'));
    expect(rateOf(createSong())).toBe(frameRate('ZX128'));   // the reference machine (ENG-010)
  });

  it('a player called twice a frame runs at twice the machine rate', () => {
    // target.rate is the class of player (50 = once a frame, 100 = twice).
    expect(rateOf(createSong({ target: { machine: 'PENTAGON', rate: 100 } }))).toBe(2 * 48.828125);
  });
});

describe('playing, rendering and WAV take the same rate from the song', () => {
  for (const machine of ['ZX128', 'PENTAGON']) {
    it(`${machine}: all three use the song's real rate`, async () => {
      const song = tune(machine);
      const rate = rateOf(song);
      const frames = sequenceSong(song).frames;
      expect(frames.length).toBe(96);                        // [C: 16 rows x 6 frames]
      const samples = Math.round(96 * 44100 / rate);

      const live = await playedWith(song);
      expect(live.rate).toBe(rate);

      const options = App.core.soundOf(song);
      expect(options.rate).toBe(rate);
      expect(options.clock).toBe(song.target.clock);
      expect(renderOffline(frames, { ...options, sampleRate: 44100 }).left.length).toBe(samples);
      expect(exportWAV(frames, options).samples).toBe(samples);
    });
  }

  it('a Pentagon song lasts 2.4% longer than the same song on a 128K', async () => {
    const zx = tune('ZX128');
    const pentagon = tune('PENTAGON');
    const frames = sequenceSong(zx).frames;
    expect(sequenceSong(pentagon).frames.length).toBe(frames.length);
    // [C: (3,546,900 / 70,908) / (3,500,000 / 71,680) = 1.024433]
    const longer = frameRate('ZX128') / frameRate('PENTAGON');
    expect(longer).toBeCloseTo(1.024433, 6);

    const rendered = (song) => renderOffline(sequenceSong(song).frames, { ...App.core.soundOf(song), sampleRate: 44100 }).left.length;
    const written = (song) => exportWAV(sequenceSong(song).frames, App.core.soundOf(song)).seconds;
    const live = async (song) => 1 / (await playedWith(song)).rate;
    // Lengths are whole samples, so the ratio is right to within a sample in 84,000.
    expect(rendered(pentagon) / rendered(zx)).toBeCloseTo(longer, 4);
    expect(written(pentagon) / written(zx)).toBeCloseTo(longer, 4);
    expect((await live(pentagon)) / (await live(zx))).toBeCloseTo(longer, 9);
  });

  it('the sound of a typed note is played at the real rate too', async () => {
    const song = tune('PENTAGON');
    const plays = [];
    const player = {
      context: { currentTime: 0 }, on: () => {}, start: () => Promise.resolve({ started: true }),
      play: (frames, settings) => { plays.push(settings); }, stop: () => {}, close: () => {},
    };
    const win = { setTimeout: (fn) => { fn(); return 1; }, clearTimeout: () => {} };
    const transport = createTransport(createStore({ song }), win, { createPlayer: () => player });
    await transport.sound({ note: 60, sample: 0 }, 0);
    expect(plays[0].rate).toBe(48.828125);
  });

  it('a WAV written with no rate given is at the 128K rate', () => {
    const frames = sequenceSong(tune('ZX128')).frames;
    expect(exportWAV(frames).samples).toBe(Math.round(96 * 44100 * 70908 / 3546900));   // [C: 84,636]
  });
});

describe('the speed is exact, however the sound is made', () => {
  // Live playback asks the frame mixer for sound a small block at a time
  // (128 samples on the audio thread; a frame's worth on the other route);
  // the renderer and WAV ask for it in long runs. The frames must fall on
  // the same samples either way, at each machine's real rate.
  for (const machine of ['ZX128', 'PENTAGON']) {
    for (const sampleRate of [44100, 48000]) {
      it(`${machine} at ${sampleRate} samples a second: block by block is the offline render, sample for sample`, () => {
        const song = tune(machine);
        const frames = sequenceSong(song).frames;
        const options = { ...App.core.soundOf(song), sampleRate };
        const offline = renderOffline(frames, options);
        expect(offline.left.length).toBe(Math.round(96 * sampleRate / rateOf(song)));
        const mixer = new App.engine.FrameMixer(App.engine.mixerOptions(options, 1));
        mixer.play([frames], options.rate, -1);
        const left = new Float32Array(offline.left.length);
        const right = new Float32Array(offline.left.length);
        for (let at = 0; at < left.length; at += 128) mixer.render(left, right, Math.min(128, left.length - at), at);
        let differ = 0;
        for (let i = 0; i < left.length; i++) if (left[i] !== offline.left[i] || right[i] !== offline.right[i]) differ += 1;
        expect(differ).toBe(0);
      });
    }

    it(`${machine}: every frame of a one-minute song starts within half a sample of its true time`, () => {
      // Watched from outside, one sample at a time: the n-th frame starts
      // at sample round(n x 44,100 / rate). Nothing is added up frame by
      // frame, so the last frame is as true as the first. (Adding up whole
      // samples a frame would be out by 0.37 of a sample every frame on a
      // 128K: over a thousand samples by the end of a minute.)
      const rate = frameRate(machine);
      const mixer = new App.engine.FrameMixer(App.engine.mixerOptions({ clock: 1773400, sampleRate: 44100 }, 1));
      const silent = Uint8Array.from([0, 0, 0, 0, 0, 0, 0, 0x3f, 0, 0, 0, 0, 0, 0xff]);
      const count = Math.round(60 * rate);
      mixer.play([Array.from({ length: count }, () => silent)], rate, -1);
      const out = new Float32Array(1);
      let worst = 0;
      let sample = 0;
      let seen = 0;
      const total = Math.round(count * 44100 / rate);
      while (sample < total) {
        const before = mixer.framesStarted;
        mixer.render(out, null, 1, 0);
        if (mixer.framesStarted !== before) {
          worst = Math.max(worst, Math.abs(sample - (mixer.framesStarted - 1) * 44100 / rate));
          seen += 1;
        }
        sample += 1;
      }
      expect(seen).toBe(count);
      expect(worst).toBeLessThanOrEqual(0.5);
    });
  }
});

describe('what the screen says', () => {
  it('the rate is shown to two places: 50.02 and 48.83', () => {
    expect(tracker.rateText(tune('ZX128'))).toBe('50.02');
    expect(tracker.rateText(tune('PENTAGON'))).toBe('48.83');
  });

  it('tempo is worked out from the real rate', () => {
    // [C: 48.828125 x 60 / (3 x 4) = 244.1; at a round 50 it would be 250]
    expect(tracker.tempo(createSong({ speed: 3, target: { machine: 'PENTAGON' } }))).toBe(244);
    expect(tracker.tempo(createSong())).toBe(125);           // [C: 50.0212 x 60 / (6 x 4) = 125.05]
  });
});
