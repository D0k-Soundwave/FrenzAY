// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-008. Playing while editing: which frames are handed to the
// player for each way of playing, and how play, stop, pause and the sound
// of a typed note move the screen. The player here is a stand-in that
// records what it is given; the real one is proved in the browser tests.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/frame.js');
load('src/ui/tracker-model.js');
const { transportModel: model, createStore, createTransport, tracker } = App.ui;
const { createSong, sequenceSong, validateSong, frameRate } = App.core;
// The song is a 128K one: it plays at that machine's real frame rate (ENG-011).
const RATE = frameRate('ZX128');

// Three positions: pattern 0, pattern 1, pattern 0 again; the song loops to
// position 1. 8 rows a pattern at speed 3: 24 frames a position, 72 in all.
function song() {
  const s = createSong({ rows: 8, speed: 3 });
  const empty = () => ({ rows: 8, channels: App.core.songChips.cellsFrom([new Array(8).fill(null), new Array(8).fill(null), new Array(8).fill(null)]) });
  s.patterns = [empty(), empty()];
  s.patterns[0].channels['1A'][0] = { note: 60, sample: 0, volume: 15 };
  s.patterns[0].channels['1A'][4] = { note: 64, sample: 0 };
  s.patterns[1].channels['1B'][0] = { note: 48, sample: 0, volume: 12 };
  s.patterns[1].channels['1B'][6] = { note: 'off' };
  s.positions = [0, 1, 0];
  s.loopPosition = 1;
  expect(validateSong(s).errors).toEqual([]);
  return s;
}
const same = (a, b) => expect(a.map((f) => Array.from(f))).toEqual(b.map((f) => Array.from(f)));

describe('finding a row in the played song', () => {
  const seq = sequenceSong(song());

  it('the song is 72 frames, looping to frame 24', () => {
    expect(seq.frames.length).toBe(72);            // [C: 3 positions x 8 rows x 3 frames]
    expect(seq.loopFrame).toBe(24);
  });

  it('frameOf and endOfRow give a row its frames', () => {
    expect(model.frameOf(seq, 0, 0)).toBe(0);
    expect(model.frameOf(seq, 1, 2)).toBe(30);     // [C: 24 + 2 x 3]
    expect(model.endOfRow(seq, 1, 2)).toBe(33);
    expect(model.endOfRow(seq, 2, 7)).toBe(72);    // the last row ends where the frames do
    expect(model.frameOf(seq, 5, 0)).toBe(-1);
    expect(model.endOfRow(seq, 0, 99)).toBe(-1);
  });

  it('rowAt says which row a frame belongs to', () => {
    expect(model.rowAt(seq, 0)).toEqual({ position: 0, row: 0 });
    expect(model.rowAt(seq, 2)).toEqual({ position: 0, row: 0 });
    expect(model.rowAt(seq, 3)).toEqual({ position: 0, row: 1 });
    expect(model.rowAt(seq, 30)).toEqual({ position: 1, row: 2 });
    expect(model.rowAt(seq, 71)).toEqual({ position: 2, row: 7 });
  });
});

describe('what is handed to the player', () => {
  const seq = sequenceSong(song());

  it('the song from the start: every frame, looping where the song loops', () => {
    const p = model.plan(seq, { what: 'song', position: 0, row: 0 });
    same(p.chips[0], seq.frames);
    expect(p.loopFrom).toBe(24);
    expect(p.source(40)).toBe(40);
  });

  it('the song from a row before the loop point: the rest of the song, loop point moved to match', () => {
    const p = model.plan(seq, { what: 'song', position: 0, row: 5 });
    same(p.chips[0], seq.frames.slice(15));
    expect(p.loopFrom).toBe(9);                    // [C: 24 - 15]
    expect(p.source(0)).toBe(15);
  });

  it('the song from the loop point itself loops to its own start', () => {
    const p = model.plan(seq, { what: 'song', position: 1, row: 0 });
    same(p.chips[0], seq.frames.slice(24));
    expect(p.loopFrom).toBe(0);
  });

  it('the song from after the loop point goes round in the song\'s own order', () => {
    const p = model.plan(seq, { what: 'song', position: 2, row: 2 });     // frame 54
    same(p.chips[0], seq.frames.slice(54).concat(seq.frames.slice(24, 54)));
    expect(p.chips[0].length).toBe(48);            // one whole trip round the loop [C: 72 - 24]
    expect(p.loopFrom).toBe(0);
    expect([0, 17, 18, 47].map(p.source)).toEqual([54, 71, 24, 53]);
    expect(model.rowAt(seq, p.source(18))).toEqual({ position: 1, row: 0 });
  });

  it('a pattern round and round: its frames only, looping to its top', () => {
    const p = model.plan(seq, { what: 'block', position: 1, fromRow: 0, toRow: 7, loop: true });
    same(p.chips[0], seq.frames.slice(24, 48));
    expect(p.loopFrom).toBe(0);
    expect(p.source(3)).toBe(27);
  });

  it('a block of rows, once: no loop', () => {
    const p = model.plan(seq, { what: 'block', position: 0, fromRow: 2, toRow: 4, loop: false });
    same(p.chips[0], seq.frames.slice(6, 15));
    expect(p.loopFrom).toBe(null);
  });

  it('one row is the frames of that row', () => {
    const p = model.plan(seq, { what: 'block', position: 2, fromRow: 7, toRow: 7, loop: false });
    same(p.chips[0], seq.frames.slice(69, 72));
  });

  // Play this and Play the choice (interaction.md 1.6): a run of positions, or of rows across
  // positions, round and round until Stop.
  it('a span across positions: from one row to another, round and round', () => {
    const p = model.plan(seq, { what: 'span', fromPosition: 0, fromRow: 4, toPosition: 1, toRow: 3, loop: true });
    same(p.chips[0], seq.frames.slice(12, 36));    // [C: row 4 of position 0 is frame 12; after row 3 of position 1 is frame 24 + 12]
    expect(p.loopFrom).toBe(0);
    expect(p.source(0)).toBe(12);
  });

  it('a span of whole positions, and a span given backwards or out of the song: nothing', () => {
    const p = model.plan(seq, { what: 'span', fromPosition: 1, fromRow: 0, toPosition: 2, toRow: 7, loop: true });
    same(p.chips[0], seq.frames.slice(24, 72));
    expect(model.plan(seq, { what: 'span', fromPosition: 2, fromRow: 0, toPosition: 1, toRow: 7, loop: true })).toBe(null);
    expect(model.plan(seq, { what: 'span', fromPosition: 0, fromRow: 0, toPosition: 5, toRow: 7, loop: true })).toBe(null);
  });

  it('a place the song never reaches gives nothing', () => {
    expect(model.plan(seq, { what: 'song', position: 9, row: 0 })).toBe(null);
    expect(model.plan(seq, { what: 'block', position: 0, fromRow: 0, toRow: 50, loop: true })).toBe(null);
  });
});

describe('the sound of one note', () => {
  it('is 25 frames of that note on that channel, as the sequencer plays it, the others silent', () => {
    const s = song();
    const chips = model.noteFrames(s, { note: 69, sample: 0, volume: 15 }, 1, sequenceSong);
    expect(chips.length).toBe(1);
    expect(chips[0].length).toBe(25);
    const f = chips[0][0];
    const period = f[2] | (f[3] << 8);
    // A4 on a 128K: 1773400 / (16 x 440) = 251.9 [C]
    expect(period).toBe(252);
    expect(f[9]).toBe(15);                         // channel B at full volume
    expect(f[8]).toBe(0);
    expect(f[10]).toBe(0);
    expect((f[7] >> 1) & 1).toBe(0);               // B's tone is on
    // The song is left as it was.
    expect(s.positions).toEqual([0, 1, 0]);
    expect(s.patterns.length).toBe(2);
    expect(s.speed).toBe(3);
  });
});

// A player that records what it is told, and a window whose timers run at once.
function rig(extra) {
  const calls = [];
  const handlers = {};
  let release = null;
  const player = {
    context: { currentTime: 0 },
    on: (name, fn) => { handlers[name] = fn; },
    start: () => {
      calls.push(['start']);
      const starts = calls.filter((c) => c[0] === 'start').length;
      // refuse: every start fails. refuseOnce: only the first.
      const refused = extra && (extra.refuse || (extra.refuseOnce && starts === 1));
      // hold: the sound takes its time to start; release() lets it.
      if (extra && extra.hold) return new Promise((resolve) => { release = () => resolve({ started: true }); });
      return refused ? Promise.reject(new Error('this browser has no sound output')) : Promise.resolve({ started: true });
    },
    // gens: each list of frames given is numbered, as the real player does.
    play: (frames, settings) => { calls.push(['play', frames, settings]); return extra && extra.gens ? calls.filter((c) => c[0] === 'play').length : undefined; },
    listen: (mask) => { calls.push(['listen', mask]); },
    stop: () => { calls.push(['stop']); },
    close: () => { calls.push(['close']); },
  };
  const made = [];
  const win = { setTimeout: (fn) => { fn(); return 1; }, clearTimeout: () => {} };
  const store = createStore({ song: song() });
  const transport = createTransport(store, win, { createPlayer: (o) => { made.push(o); return player; } });
  return { store, transport, calls, handlers, made, release: () => release(), plays: () => calls.filter((c) => c[0] === 'play') };
}

describe('play, stop and pause', () => {
  it('Play plays the song from the top of the pattern on screen', async () => {
    const r = rig();
    r.store.set({ position: 1, row: 5 });
    expect(await r.transport.play()).toBe(true);
    expect(r.store.state.playing).toBe(true);
    const [, frames, settings] = r.plays()[0];
    expect(frames.length).toBe(48);
    expect(settings).toEqual({ rate: RATE, loopFrom: 0 });
    expect(r.made[0]).toMatchObject({ clock: 1773400, chips: 1, chipType: ['AY'], stereo: 'ACB', stereoWidth: 1 });
  });

  it('the playhead follows the frames the player reports', async () => {
    const r = rig();
    r.store.set({ follow: false });   // Follow is on at first start; off here, then on
    await r.transport.play();
    r.handlers.position({ frame: 0, at: 0 });
    expect(r.store.state).toMatchObject({ playPosition: 0, playRow: 0 });
    r.handlers.position({ frame: 31, at: 0 });
    expect(r.store.state).toMatchObject({ playPosition: 1, playRow: 2, position: 0 });   // the screen stays put
    r.store.set({ follow: true });
    r.handlers.position({ frame: 49, at: 0 });
    expect(r.store.state).toMatchObject({ playPosition: 2, playRow: 0, position: 2 });   // now it keeps up
  });

  it('Play from the cursor starts at the cursor\'s row', async () => {
    const r = rig();
    r.store.set({ position: 0, row: 5 });
    await r.transport.playFromCursor();
    expect(r.plays()[0][1].length).toBe(57);       // [C: 72 - 15]
    expect(r.plays()[0][2].loopFrom).toBe(9);
  });

  it('with Loop on, Play goes round the pattern on screen', async () => {
    const r = rig();
    r.store.set({ position: 1, loop: true });
    await r.transport.play();
    expect(r.plays()[0][1].length).toBe(24);
    expect(r.plays()[0][2]).toEqual({ rate: RATE, loopFrom: 0 });
  });

  it('with rows chosen, Play plays those rows: once, or round and round with Loop on', async () => {
    const r = rig();
    r.store.set({ anchor: { row: 2, channel: 0 }, row: 4 });
    expect(r.transport.block()).toEqual({ fromRow: 2, toRow: 4 });
    await r.transport.play();
    expect(r.plays()[0][1].length).toBe(9);
    expect(r.plays()[0][2]).toEqual({ rate: RATE, loopFrom: undefined });
    r.store.set({ loop: true });
    await r.transport.play();
    expect(r.plays()[1][2]).toEqual({ rate: RATE, loopFrom: 0 });
  });

  // A short sound (a drum hit clicked) ends on the audio thread as Play
  // from here begins: its end crosses the play's start, and must not stop
  // it. Seen in the browser test of the drum grid's Play from here (1 in 30
  // runs in Firefox, 7 December 2026).
  it('the end of a sound given before Play began does not stop the play; the play\'s own end does', async () => {
    const r = rig({ gens: true });
    await r.transport.soundDrums([{ row: 0, drum: 'kick' }], 1);
    await r.transport.play();
    expect(r.store.state.playing).toBe(true);
    // The drum hit's list was number 1, the song's number 2.
    r.handlers.ended({ at: 0, gen: 1 });
    expect(r.store.state.playing).toBe(true);
    expect(r.transport.request()).toMatchObject({ what: 'song' });
    r.handlers.ended({ at: 0, gen: 2 });
    expect(r.store.state.playing).toBe(false);
    expect(r.transport.request()).toBe(null);
  });

  it('Enter\'s job: one row, once; and when it ends nothing is playing', async () => {
    const r = rig();
    r.store.set({ row: 4 });
    await r.transport.playRow();
    expect(r.plays()[0][1].length).toBe(3);
    r.handlers.ended({ at: 0 });
    expect(r.store.state).toMatchObject({ playing: false, playRow: null, playPosition: null });
  });

  it('Stop goes back to where play began; pressed again, to the start of the song', async () => {
    const r = rig();
    r.store.set({ position: 1, row: 3, follow: true });
    await r.transport.play();
    r.handlers.position({ frame: 30, at: 0 });
    expect(r.store.state.position).toBe(2);
    r.transport.stop();
    expect(r.store.state).toMatchObject({ playing: false, position: 1, row: 3, playRow: null });
    r.transport.stop();
    expect(r.store.state).toMatchObject({ position: 0, row: 0 });
    expect(r.calls.filter((c) => c[0] === 'stop').length).toBe(2);
  });

  it('pressing Play while it plays pauses: the cursor is left on the row that was sounding', async () => {
    const r = rig();
    await r.transport.toggle();
    r.handlers.position({ frame: 33, at: 0 });
    await r.transport.toggle();
    expect(r.store.state).toMatchObject({ playing: false, position: 1, row: 3 });
  });

  it('news from a play that has been stopped is dropped', async () => {
    const r = rig();
    await r.transport.play();
    r.transport.stop();
    r.handlers.position({ frame: 30, at: 0 });
    expect(r.store.state.playRow).toBe(null);
  });

  it('sound that would not start the first time is tried again on the next Play, and on the next typed note', async () => {
    const r = rig({ refuseOnce: true });
    expect(await r.transport.play()).toBe(false);
    expect(r.store.state.playing).toBe(false);
    expect(r.store.state.notice).toMatch(/no sound output/);
    // The second try makes a new start, and this time it plays.
    expect(await r.transport.play()).toBe(true);
    expect(r.store.state.playing).toBe(true);
    expect(r.calls.filter((c) => c[0] === 'start').length).toBe(2);
    expect(r.plays().length).toBe(1);
    expect(r.store.state.notice).toBe('');

    const again = rig({ refuseOnce: true });
    expect(await again.transport.sound({ note: 60, sample: 0 }, 0)).toBe(false);
    expect(await again.transport.sound({ note: 60, sample: 0 }, 0)).toBe(true);
    expect(again.plays().length).toBe(1);
  });

  it('a browser that refuses sound: nothing plays and the user is told why', async () => {
    const r = rig({ refuse: true });
    expect(await r.transport.play()).toBe(false);
    expect(r.store.state.playing).toBe(false);
    expect(r.store.state.notice).toBe('this browser has no sound output');
  });

  it('opening another song stops the music', async () => {
    const r = rig();
    await r.transport.play();
    r.store.setSong(createSong());
    expect(r.store.state.playing).toBe(false);
  });
});

describe('the sound of a typed note', () => {
  it('plays 25 frames of the cell as it stands, without a loop', async () => {
    const r = rig();
    expect(await r.transport.sound({ note: 60, sample: 0 }, 2)).toBe(true);
    const [, frames, settings] = r.plays()[0];
    expect(frames.length).toBe(25);
    expect(settings).toEqual({ rate: RATE });
    expect(frames[0][10]).toBeGreaterThan(0);      // channel C sounds
    expect(r.store.state.playing).toBe(false);     // it is not "the music playing"
  });

  it('a note stop or an empty cell makes no sound, and nothing sounds over the music', async () => {
    const r = rig();
    expect(await r.transport.sound({ note: 'off' }, 0)).toBe(false);
    await r.transport.play();
    expect(await r.transport.sound({ note: 60, sample: 0 }, 0)).toBe(false);
    expect(r.plays().length).toBe(1);
  });

  it('every note key gives a cell that can be sounded', async () => {
    const r = rig();
    const s = r.store.state.song;
    for (const k of 'zmqu') {
      const patch = tracker.keyToPatch('note', k, { octave: 4, cell: null, samples: 1 });
      expect(model.noteFrames(s, { note: patch.note, sample: 0 }, 0, sequenceSong)[0].length, k).toBe(25);
    }
  });
});

// EDT-004: mute and solo change only what is heard (help text C.8).
describe('mute and solo, and the frame being heard', () => {
  const mixer = App.ui.mixerModel;
  const listens = (r) => r.calls.filter((c) => c[0] === 'listen').map((c) => c[1]);

  it('nothing is muted at first: the player is told so when it is made', async () => {
    const r = rig();
    expect(r.store.state.listening).toBe(mixer.NO_LISTENING);
    await r.transport.play();
    expect(listens(r)).toEqual([null]);
  });

  it('a change of mute or solo is sent to the player at once, while it plays, and the song is not touched', async () => {
    const r = rig();
    await r.transport.play();
    const before = JSON.stringify(r.store.state.song);
    const revision = r.store.revision();
    r.store.set({ listening: mixer.toggleListening(r.store.state.listening, 'mute', 1) });
    const last = listens(r).pop();
    expect(last.mute.slice(0, 3)).toEqual([false, true, false]);
    expect(JSON.stringify(r.store.state.song)).toBe(before);
    expect(r.store.revision()).toBe(revision);
    expect(r.store.canUndo()).toBe(false);
    // Turned off again: no mask at all.
    r.store.set({ listening: mixer.toggleListening(r.store.state.listening, 'mute', 1) });
    expect(listens(r).pop()).toBe(null);
  });

  it('a mute chosen before any sound is used by the player when it is made', async () => {
    const r = rig();
    r.store.set({ listening: mixer.toggleListening(r.store.state.listening, 'solo', 'noise') });
    await r.transport.play();
    expect(listens(r)[0].soloNoise).toBe(true);
  });

  it('the frame being heard is passed on as it sounds, and null when the music stops', async () => {
    const r = rig();
    const heard = [];
    r.transport.onHeard((h) => heard.push(h));
    await r.transport.play();
    const frames = r.plays()[0][1];
    r.handlers.position({ frame: 0, at: 0 });
    r.handlers.position({ frame: 5, at: 0 });
    expect(heard.length).toBe(2);
    expect(heard[1].chips.length).toBe(1);
    expect(Array.from(heard[1].chips[0])).toEqual(Array.from(frames[5]));
    expect(heard[1].frame).toBe(5);
    r.transport.stop();
    expect(heard[heard.length - 1]).toBe(null);
  });
});

describe('choosing rows', () => {
  it('the block runs from where the choice began to the cursor, either way up', () => {
    const r = rig();
    expect(r.transport.block()).toBe(null);
    r.store.set({ row: 6, anchor: { row: 6, channel: 0 } });
    expect(r.transport.block()).toBe(null);          // one row is not a block
    r.store.set({ row: 1 });
    expect(r.transport.block()).toEqual({ fromRow: 1, toRow: 6 });
  });
});

describe('Play shows at once (UIX-023: the new state in the same frame)', () => {
  it('Play, Play from here and Hear the file read as playing in the call itself, before the sound has started', async () => {
    for (const how of ['play', 'playFromCursor', 'playSong']) {
      const r = rig({ hold: true });
      const done = r.transport[how]();
      expect(r.store.state.playing, how).toBe(true);
      expect(r.plays().length, how).toBe(0);
      await Promise.resolve();
      r.release();
      expect(await done, how).toBe(true);
      expect(r.store.state.playing, how).toBe(true);
      expect(r.plays().length, how).toBe(1);
    }
  });

  it('pressed again before the sound has started, it stops and nothing plays', async () => {
    const r = rig({ hold: true });
    const done = r.transport.toggle();
    expect(r.store.state.playing).toBe(true);
    r.transport.toggle();
    expect(r.store.state.playing).toBe(false);
    r.release();
    expect(await done).toBe(false);
    expect(r.plays().length).toBe(0);
    expect(r.store.state.playing).toBe(false);
  });

  it('a start that fails puts it back, with the reason', async () => {
    const r = rig({ refuse: true });
    const done = r.transport.play();
    expect(r.store.state.playing).toBe(true);
    expect(await done).toBe(false);
    expect(r.store.state.playing).toBe(false);
    expect(r.store.state.notice).toMatch(/no sound output/);
  });
});

describe('a short sample shows while it sounds, and a second press stops it (UIX-023)', () => {
  const parts = { tune: [{ row: 0, length: 2, note: 60 }] };

  it('sampling is set in the call, cleared when the sample ends', async () => {
    const r = rig({ hold: true });
    const done = r.transport.soundParts(parts, 4, null, { sample: 'rockBand' });
    expect(r.store.state.sampling).toBe('rockBand');
    r.release();
    expect(await done).toBe(true);
    expect(r.store.state.sampling).toBe('rockBand');
    r.handlers.ended({ at: 0 });
    expect(r.store.state.sampling).toBe(null);
  });

  it('hush stops the sample and clears it; a second sample takes over; Play clears it', async () => {
    const r = rig();
    await r.transport.soundParts(parts, 4, null, { sample: 'a' });
    r.transport.hush();
    expect(r.store.state.sampling).toBe(null);
    expect(r.calls.filter((c) => c[0] === 'stop').length).toBe(1);
    await r.transport.soundParts(parts, 4, null, { sample: 'a' });
    await r.transport.soundParts(parts, 4, null, { sample: 'b' });
    expect(r.store.state.sampling).toBe('b');
    await r.transport.play();
    expect(r.store.state.sampling).toBe(null);
  });

  it('a sample that cannot sound is not left showing', async () => {
    const r = rig({ refuse: true });
    expect(await r.transport.soundParts(parts, 4, null, { sample: 'a' })).toBe(false);
    expect(r.store.state.sampling).toBe(null);
  });
});

describe('Stop is available only when it does something (UIX-023)', () => {
  it('playing, or the cursor away from the start of the song; not otherwise', () => {
    const r = rig();
    expect(model.stopUseful(r.store.state)).toBe(false);
    r.store.set({ row: 2 });
    expect(model.stopUseful(r.store.state)).toBe(true);
    r.store.set({ row: 0, position: 1 });
    expect(model.stopUseful(r.store.state)).toBe(true);
    r.store.set({ position: 0, anchor: { row: 0, channel: 0 } });
    expect(model.stopUseful(r.store.state)).toBe(true);
    r.store.set({ anchor: null, playing: true });
    expect(model.stopUseful(r.store.state)).toBe(true);
  });
});
