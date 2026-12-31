// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-024, EDT-008. Heard as you change it: while the song plays, every
// kind of change to it (notes on the roll, drum hits, a beat, a note typed in
// the Pro grid, tempo from a step on and for the whole song, undo and redo, a
// part's sound, Copy block, Repeats from, the chip's spread, AY to YM, a
// part's Mute) is handed to the player at the frame now sounding: within one
// frame the frames playing are the song's, the place is kept to the frame and
// the count of frames heard never goes back. Nothing stops; a new player is
// made only when the clock, the chip or the spread changes, and it starts at
// the same place.
//
// The player here is a stand-in around the engine's own FrameMixer, the code
// the audio thread runs, stepped frame by frame; the real browsers are
// covered by tests/e2e/heard-while-playing.spec.js.
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/ui/frame.js');
load('src/ui/simple-model.js');
load('src/ui/roll-model.js');
load('src/ui/write-tools-model.js');
load('src/ui/drum-model.js');
load('src/ui/chord-model.js');
load('src/presets/part-sounds.js');
load('src/presets/sound-library.js');
load('src/ui/sounds-model.js');
load('src/presets/beats.js');
load('src/presets/chord-sets.js');
load('src/presets/styles.js');
load('src/presets/songs.js');
load('src/ui/start-model.js');
const App = load('src/ui/song-model.js');
const { transportModel: model, createStore, createTransport, startModel, writeTools, songModel, soundsModel } = App.ui;
const { createSong, sequenceSong, validateSong } = App.core;
const engine = App.engine;

// A stand-in player: the engine's FrameMixer, given the same messages the
// audio thread is given, and reporting each frame as it begins as the audio
// thread does ({ frame, at, gen, count }).
// Low, to keep the test quick (the timing code is the same at any rate), and
// above the least the chip code takes [C: 1,773,400 / 64 = 27,709].
const SAMPLE_RATE = 32000;
function mixerPlayer(o, log) {
  const mixer = new engine.FrameMixer(engine.mixerOptions({
    clock: o.clock, sampleRate: SAMPLE_RATE, chipType: o.chipType, stereo: o.stereo, stereoWidth: o.stereoWidth, machine: o.machine
  }, o.chips));
  const handlers = { position: [], ended: [], state: [] };
  let gen = 0;
  let reported = -1;
  const emit = (name, data) => handlers[name].forEach((fn) => fn(data));
  const scratch = new Float32Array(16);
  const p = {
    options: o, mixer, closed: false, stopped: 0,
    context: { currentTime: 0 },
    on: (name, fn) => { handlers[name].push(fn); },
    start: () => Promise.resolve({ started: true }),
    play: (frames, settings) => {
      gen += 1;
      log.push({ type: 'play', player: p, settings });
      const list = typeof frames[0][0] === 'number' ? [frames] : frames;
      mixer.command({ type: 'play', chipFrames: list, rate: settings.rate, loopFrom: settings.loopFrom === undefined || settings.loopFrom === null ? -1 : settings.loopFrom, startAt: settings.startAt, gen });
      reported = -1;
      return gen;
    },
    replace: (frames, settings) => {
      gen += 1;
      log.push({ type: 'replace', player: p, settings });
      const list = typeof frames[0][0] === 'number' ? [frames] : frames;
      mixer.command({ type: 'replace', chipFrames: list, loopFrom: settings.loopFrom === undefined || settings.loopFrom === null ? -1 : settings.loopFrom, map: settings.map, gen });
      return gen;
    },
    listen: (mask) => { mixer.command({ type: 'listen', mask }); },
    stop: () => { p.stopped += 1; log.push({ type: 'stop', player: p }); mixer.command({ type: 'stop' }); },
    close: () => { p.closed = true; log.push({ type: 'close', player: p }); },
    // Runs the mixer until `n` more frames have begun, reporting each.
    advance: (n) => {
      const goal = mixer.framesStarted + n;
      let guard = 0;
      while (mixer.playing && mixer.framesStarted < goal && guard++ < 100000) {
        mixer.render(scratch, scratch, scratch.length, 0);
        if (mixer.playing && mixer.framesStarted !== reported) {
          reported = mixer.framesStarted;
          emit('position', { frame: mixer.frameIndex - 1, at: 0, gen: mixer.generation, count: mixer.framesStarted });
        }
        if (mixer.ended) { mixer.ended = false; emit('ended', { at: 0 }); }
      }
    },
  };
  return p;
}

const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

function rig(song) {
  const log = [];
  const made = [];
  // Idle time comes between frames: what waits for it runs before the player plays on (advance).
  const idle = [];
  const win = {
    setTimeout: (fn) => { fn(); return 1; }, clearTimeout: () => {},
    requestIdleCallback: (fn) => { idle.push(fn); return idle.length; }, cancelIdleCallback: (id) => { idle[id - 1] = null; }
  };
  const runIdle = () => { while (idle.some(Boolean)) { const i = idle.findIndex(Boolean); const fn = idle[i]; idle[i] = null; fn(); } };
  const store = createStore({ song });
  const transport = createTransport(store, win, { createPlayer: (o) => { const p = mixerPlayer(o, log); made.push(p); return p; } });
  const heard = [];
  transport.onHeard((h) => heard.push(h));
  const live = () => made[made.length - 1];
  return { store, transport, log, made, heard, live, runIdle, advance: (n) => { runIdle(); live().advance(n); } };
}

// Where the music is: the frame of the song heard last, by its block's
// pattern, its row and its frame within the row, and the count heard.
function place(r, request) {
  const s = r.store.state;
  const seq = sequenceSong(heldSong(JSON.parse(JSON.stringify(s.song))), { listen: s.partListening });
  const plan = model.plan(seq, request);
  const last = r.heard.filter(Boolean).pop();
  const at = plan.source(last.frame);
  const where = model.rowAt(seq, at);
  const rowStart = model.frameOf(seq, where.position, where.row);
  return { count: last.count, frame: at, position: where.position, pattern: s.song.positions[where.position], row: where.row, offset: at - rowStart };
}

// The frames the player holds are the song's own, planned for the request:
// those handed over first (the song made from the playing place first) are
// the start of the song's, frame for frame; once idle time has come, all of them.
function expectFramesAreTheSong(r, request) {
  const s = r.store.state;
  const want = model.plan(sequenceSong(heldSong(JSON.parse(JSON.stringify(s.song))), { listen: s.partListening }), request);
  const first = r.live().mixer;
  expect(first.chipFrames.length).toBe(want.chips.length);
  first.chipFrames.forEach((frames, c) => {
    expect(frames.length).toBeLessThanOrEqual(want.chips[c].length);
    for (let i = 0; i < frames.length; i++) {
      if (Array.from(frames[i]).join() !== Array.from(want.chips[c][i]).join()) throw new Error('frame ' + i + ' of chip ' + c + ' handed first is not the song\'s');
    }
  });
  r.runIdle();
  const mixer = r.live().mixer;
  expect(mixer.chipFrames.length).toBe(want.chips.length);
  mixer.chipFrames.forEach((frames, c) => {
    expect(frames.length).toBe(want.chips[c].length);
    for (let i = 0; i < frames.length; i++) {
      if (Array.from(frames[i]).join() !== Array.from(want.chips[c][i]).join()) throw new Error('frame ' + i + ' of chip ' + c + ' is not the song\'s');
    }
  });
  expect(mixer.loopFrom).toBe(want.loopFrom === null ? -1 : want.loopFrom);
}

const SONG = { what: 'song', position: 0, row: 0 };

// The Game loop starter, playing from the top; `frames` into the song.
async function playingStarter(frames) {
  const song = startModel.buildStarter(App.presets.styles.list[0].id);
  expect(validateSong(heldSong(song)).errors).toEqual([]);
  const r = rig(song);
  expect(await r.transport.play()).toBe(true);
  r.advance(frames);
  return r;
}

// The change is made; within one frame the frames playing are the song's.
async function changeWhilePlaying(r, change, asked) {
  const request = asked || SONG;
  const before = place(r, request);
  const stops = r.log.filter((e) => e.type === 'stop').length;
  change(r);
  await settle();
  r.advance(1);
  expect(r.store.state.playing).toBe(true);
  expect(r.log.filter((e) => e.type === 'stop').length).toBe(stops);
  expectFramesAreTheSong(r, request);
  const after = place(r, request);
  // The count of frames heard goes on by one: never back, never a restart.
  expect(after.count).toBe(before.count + 1);
  for (let i = 1; i < r.heard.length; i++) {
    if (r.heard[i] && r.heard[i - 1]) expect(r.heard[i].count).toBeGreaterThan(r.heard[i - 1].count);
  }
  return { before, after };
}

// The place is kept to the frame: the next frame of the same row, or the
// first of the next row.
function expectNextFrame(before, after, rowFrames) {
  expect(after.pattern).toBe(before.pattern);
  if (before.offset + 1 < rowFrames) {
    expect({ row: after.row, offset: after.offset }).toEqual({ row: before.row, offset: before.offset + 1 });
  } else {
    expect({ row: after.row, offset: after.offset }).toEqual({ row: before.row + 1, offset: 0 });
  }
}
// Not back: a later row of the same block, or the same row further on.
function expectNotBack(before, after) {
  expect(after.pattern).toBe(before.pattern);
  expect(after.row * 1000 + after.offset).toBeGreaterThan(before.row * 1000 + before.offset);
}

function rowFramesAt(r, p) {
  const seq = sequenceSong(r.store.state.song, { listen: r.store.state.partListening });
  return model.endOfRow(seq, p.position, p.row) - model.frameOf(seq, p.position, p.row);
}

const tuneOf = (p) => { p.parts = p.parts || {}; p.parts.tune = p.parts.tune || []; return p.parts.tune; };

// The pattern sounding now, and a row of it still to come.
function ahead(r) {
  const p = place(r, SONG);
  const pattern = r.store.state.song.patterns[p.pattern];
  return { index: p.pattern, pattern, row: Math.min(pattern.rows - 1, p.row + 2) };
}

describe('the frame handed over is the frame at the same place (transport-model follow)', () => {
  const plain = () => {
    const s = createSong({ rows: 8, speed: 3 });
    const empty = () => ({ rows: 8, channels: App.core.songChips.cellsFrom([new Array(8).fill(null), new Array(8).fill(null), new Array(8).fill(null)]) });
    s.patterns = [empty(), empty()];
    s.patterns[0].channels['1A'][0] = { note: 60, sample: 0, volume: 15 };
    s.positions = [0, 1, 0];
    s.loopPosition = 1;
    require('../../helpers/song-held.js').held(global.App.core, s);
    return s;
  };
  const view = (song, request) => {
    const sequence = sequenceSong(heldSong(song));
    return { sequence, plan: model.plan(sequence, request), positions: song.positions };
  };

  it('the same song: every frame maps to itself, and the end to the end', () => {
    const a = view(plain(), SONG);
    const map = model.follow(a, view(plain(), SONG));
    expect(map.length).toBe(73);
    for (let i = 0; i <= 72; i++) expect(map[i]).toBe(i);
  });

  it('a slower tempo: the same row, the same frame of the row', () => {
    const slow = plain();
    slow.speed = 6;
    const map = model.follow(view(plain(), SONG), view(slow, SONG));
    expect(map[0]).toBe(0);
    expect(map[4]).toBe(7);        // row 1, its second frame [C: 1 x 6 + 1]
    expect(map[30]).toBe(48 + 12); // position 1, row 2 [C: 8 x 6 + 2 x 6]
  });

  it('a faster tempo: a frame past the row\'s new end goes on to the next row, never back', () => {
    const fast = plain();
    fast.speed = 2;
    const map = model.follow(view(plain(), SONG), view(fast, SONG));
    expect(map[5]).toBe(4);        // row 1's third frame: row 2 begins [C: 2 x 2]
    for (let i = 1; i <= 72; i++) expect(map[i]).toBeGreaterThanOrEqual(map[i - 1]);
  });

  it('a block put in before the one playing: the music stays in its block', () => {
    const more = plain();
    more.patterns.push(JSON.parse(JSON.stringify(more.patterns[0])));
    more.positions = [0, 2, 1, 0];
    more.loopPosition = 2;
    const map = model.follow(view(plain(), SONG), view(more, SONG));
    expect(map[24 + 5]).toBe(48 + 5);   // position 1 (pattern 1) is now position 2
    expect(map[48 + 5]).toBe(72 + 5);
  });

  it('a song that plays its rows twice before it settles: each visit of a row goes to the same visit', () => {
    const s = createSong({ rows: 16, speed: 6 });
    s.samples = [{ name: 'Lead', loop: 0, frames: [{ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] }]; global.App.core.storeInstruments(s);
    const lists = [0, 1, 2].map(() => new Array(16).fill(null));
    lists[0][0] = { note: 69, sample: 0, volume: 13 };
    lists[1][8] = { note: 72, sample: 0, volume: 15 };
    s.patterns = [{ rows: 16, channels: App.core.songChips.cellsFrom(lists) }];
    s.positions = [0];
    const a = view(s, SONG);
    expect(a.sequence.rows.length).toBe(32);       // each of the 16 rows twice [M: sequenceSong, 3 December 2026]
    const map = model.follow(a, view(JSON.parse(JSON.stringify(s)), SONG));
    for (let i = 0; i <= a.plan.chips[0].length; i++) expect(map[i]).toBe(i);
  });

  it('a pattern round and round, then the song round its loop: each frame where it belongs', () => {
    const loop = { what: 'block', position: 1, fromRow: 0, toRow: 7, loop: true };
    const map = model.follow(view(plain(), loop), view(plain(), loop));
    for (let i = 0; i <= 24; i++) expect(map[i]).toBe(i);
  });
});

describe('every kind of change while playing is heard within one frame, at the same place (UIX-024)', () => {
  it('a note added on the roll', async () => {
    const r = await playingStarter(40);
    const a = ahead(r);
    const { before, after } = await changeWhilePlaying(r, () => {
      r.store.edit((s) => { tuneOf(s.patterns[a.index]).push({ row: a.row, length: 1, note: 79 }); return true; }, { patterns: [a.index] });
    });
    expectNextFrame(before, after, rowFramesAt(r, before));
    expect(r.made.length).toBe(1);
  });

  it('a drum hit added, and a beat chosen', async () => {
    const r = await playingStarter(40);
    let a = ahead(r);
    const hit = (a.pattern.parts.drums || [])[0];
    const { before, after } = await changeWhilePlaying(r, () => {
      r.store.edit((s) => { const p = s.patterns[a.index].parts; p.drums = (p.drums || []).concat([{ row: a.row, drum: hit ? hit.drum : 'kick' }]); return true; }, { patterns: [a.index] });
    });
    expectNextFrame(before, after, rowFramesAt(r, before));
    r.advance(7);
    a = ahead(r);
    const second = await changeWhilePlaying(r, () => {
      r.store.edit((s) => { const p = s.patterns[a.index].parts; p.drums = (p.drums || []).map((x) => ({ row: (x.row + 1) % s.patterns[a.index].rows, drum: x.drum })); return true; }, { patterns: [a.index] });
    });
    expectNextFrame(second.before, second.after, rowFramesAt(r, second.before));
  });

  it('a note typed in the Pro grid, with the pattern going round (Loop on)', async () => {
    const s = createSong({ rows: 16, speed: 6 });
    const line = () => ({ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 });
    s.samples = [{ name: 'Lead', loop: 0, frames: [line()] }]; global.App.core.storeInstruments(s);
    const lists = [0, 1, 2].map(() => new Array(16).fill(null));
    lists[0][0] = { note: 69, sample: 0, volume: 13 };
    s.patterns = [{ rows: 16, channels: App.core.songChips.cellsFrom(lists) }];
    s.positions = [0];
    const r = rig(s);
    r.store.set({ loop: true });
    await r.transport.play();
    const loop = { what: 'block', position: 0, fromRow: 0, toRow: 15, loop: true };
    r.advance(20);
    const { before, after } = await changeWhilePlaying(r, () => {
      r.store.edit((x) => { x.patterns[0].channels['1B'][8] = { note: 72, sample: 0, volume: 15 }; return true; }, { pattern: 0, channel: 1, row: 8 });
    }, loop);
    expect({ row: after.row, offset: after.offset }).toEqual(before.offset + 1 < 6 ? { row: before.row, offset: before.offset + 1 } : { row: before.row + 1, offset: 0 });
  });

  it('tempo from a step on', async () => {
    const r = await playingStarter(40);
    const a = ahead(r);
    const { before, after } = await changeWhilePlaying(r, () => {
      r.store.edit((s) => { writeTools.setTrueTempo(s, a.index, a.row, 170); return true; }, { patterns: [a.index] });
    });
    expectNextFrame(before, after, rowFramesAt(r, before));
  });

  it('undo and redo', async () => {
    const r = await playingStarter(30);
    const a = ahead(r);
    r.store.edit((s) => { tuneOf(s.patterns[a.index]).push({ row: a.row, length: 2, note: 81 }); return true; }, { patterns: [a.index] });
    await settle();
    r.advance(3);
    const undo = await changeWhilePlaying(r, () => { r.store.undo(); });
    expectNextFrame(undo.before, undo.after, rowFramesAt(r, undo.before));
    r.advance(2);
    const redo = await changeWhilePlaying(r, () => { r.store.redo(); });
    expectNextFrame(redo.before, redo.after, rowFramesAt(r, redo.before));
  });

  it('a part\'s sound', async () => {
    const r = await playingStarter(40);
    const { before, after } = await changeWhilePlaying(r, () => {
      r.store.edit((s) => soundsModel.useSound(s, 'bass', { id: 'test-sound', name: 'Test', sound: App.core.partSoundOf(s, 'tune').sound }));
    });
    expectNextFrame(before, after, rowFramesAt(r, before));
    expect(r.made.length).toBe(1);
  });

  it('Copy block, of a block before the one playing', async () => {
    const r = await playingStarter(0);
    const first = sequenceSong(r.store.state.song);
    // Into the second block.
    r.advance(model.frameOf(first, 1, 0) + 5);
    const { before, after } = await changeWhilePlaying(r, () => {
      r.store.edit((s) => songModel.copy(s, 0, 'Copy') >= 0);
    });
    expectNextFrame(before, after, rowFramesAt(r, before));
    expect(after.position).toBe(before.position + 1);   // the copy went in before it
  });

  it('Repeats from', async () => {
    const r = await playingStarter(40);
    const { before, after } = await changeWhilePlaying(r, () => {
      r.store.edit((s) => songModel.setRepeatsFrom(s, 1));
    });
    expectNextFrame(before, after, rowFramesAt(r, before));
  });

  it('the whole song\'s tempo', async () => {
    const r = await playingStarter(40);
    const { before, after } = await changeWhilePlaying(r, () => {
      r.store.edit((s) => writeTools.setSongTempo(s, 110));
    });
    expectNotBack(before, after);
    expect(after.row - before.row).toBeLessThan(2);
  });

  it('the chip\'s spread: a new player, at the same place', async () => {
    const r = await playingStarter(40);
    const { before, after } = await changeWhilePlaying(r, () => {
      r.store.edit((s) => { s.target.stereo = 'ABC'; return true; });
    });
    expect(r.made.length).toBe(2);
    expect(r.made[0].closed).toBe(true);
    expect(r.made[1].options.stereo).toBe('ABC');
    expectNextFrame(before, after, rowFramesAt(r, before));
  });

  it('the chip\'s spread when this play\'s list is not the player\'s first (after a Start card\'s sample): the new player\'s frames are heard', async () => {
    const song = startModel.buildStarter(App.presets.styles.list[0].id);
    const r = rig(song);
    // Something played first on the same player (in the app, a Start card's sample), so Play's list is its second.
    expect(await r.transport.play()).toBe(true);
    r.advance(4);
    r.transport.stop();
    expect(await r.transport.play()).toBe(true);
    r.advance(40);
    r.store.edit((s) => { s.target.stereo = 'ABC'; return true; });
    await settle();
    expect(r.made.length).toBe(2);
    const heard = r.heard.length;
    r.advance(10);
    // Each frame the new player begins is heard (its lists are numbered from its own first).
    expect(r.heard.length).toBe(heard + 10);
    expect(r.heard[r.heard.length - 1].count).toBeGreaterThan(40);
  });

  it('AY to YM: a new player, at the same place', async () => {
    const r = await playingStarter(40);
    const { before, after } = await changeWhilePlaying(r, () => {
      r.store.edit((s) => { s.target.chipType = ['YM']; return true; });
    });
    expect(r.made.length).toBe(2);
    expect(r.made[1].options.chipType).toEqual(['YM']);
    expectNextFrame(before, after, rowFramesAt(r, before));
  });

  it('a part\'s Mute keeps the place to the frame, not the step', async () => {
    const r = await playingStarter(41);
    const { before, after } = await changeWhilePlaying(r, () => {
      r.store.set({ partListening: { mute: ['drums'], solo: [], giveRoom: false } });
    });
    expectNextFrame(before, after, rowFramesAt(r, before));
    expect(r.made.length).toBe(1);
    expect(r.log.filter((e) => e.type === 'play').length).toBe(1);   // handed over, not played again
  });

  it('the first change in a moment is handed over at once; the rest of that moment together, once', async () => {
    const r = await playingStarter(40);
    const a = ahead(r);
    const replaces = () => r.log.filter((e) => e.type === 'replace').length;
    const was = replaces();
    r.store.edit((s) => { tuneOf(s.patterns[a.index]).push({ row: a.row, length: 1, note: 79 }); return true; }, { patterns: [a.index] });
    expect(replaces()).toBe(was + 1);
    for (const note of [77, 76, 74]) {
      r.store.edit((s) => { tuneOf(s.patterns[a.index]).push({ row: a.row, length: 1, note }); return true; }, { patterns: [a.index] });
    }
    expect(replaces()).toBe(was + 1);
    await settle();
    expect(replaces()).toBe(was + 2);
    r.advance(1);
    expectFramesAreTheSong(r, SONG);
  });

  it('another song opened still stops the music', async () => {
    const r = await playingStarter(10);
    r.store.setSong(createSong());
    await settle();
    expect(r.store.state.playing).toBe(false);
  });
});
