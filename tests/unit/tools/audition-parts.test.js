// SPDX-License-Identifier: GPL-3.0-or-later
// The instrument audition page tool's shared parts (scripts/audition-parts.js):
// a measuring tool only, nothing of it is shipped. Proves the sound's own
// part is taken from the 8 bars where its sample plays most, on its channel,
// and played solo with the other channels' registers silent; the same bars
// in the song are the song's own frames, to the frame; the working names
// come from the traits through the word table; the status line names what
// plays; the range sweep, the note keys and the command keys do what the
// page's table says; and the Compare ranking finds the order in about
// n log n picks, keeps its place when stopped, and folds near copies.
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const fs = require('node:fs');
const path = require('node:path');
const { describe, it, expect, load } = require('../../helpers/harness.js');

const App = load('src/engine/render.js');
load('src/presets/part-sounds.js');
load('src/allocator/planner.js');
const P = require('../../../scripts/audition-parts.js');

const line = (volume, extra) => Object.assign({ tone: true, noise: false, env: false, volume: volume, pitch: 0, noiseOffset: 0, volumeSlide: 0 }, extra || {});
const held = (volume, extra) => ({ name: '', loop: 0, frames: [line(volume, extra)] });

// A song of `patterns` patterns of 64 rows (4 bars each) at speed 2: sample
// 1 (index 1) plays a note every 4 rows on channel B in the bars listed in
// `on`, sample 2 plays on channel A all through, sample 3 on channel C in
// bar 0, and on channel B every other row of bar 13 sample 4 takes over.
function sceneSong(patterns, on) {
  const song = App.core.createSong({ rows: 64, speed: 2 });
  song.samples = [held(0), held(15), held(13), held(11, { noise: true, tone: false }), held(9)];
  song.patterns = [];
  song.positions = [];
  for (let p = 0; p < patterns; p++) {
    const pat = JSON.parse(JSON.stringify(App.core.createSong({ rows: 64 }).patterns[0]));
    for (let r = 0; r < 64; r++) {
      const bar = p * 4 + Math.floor(r / 16);
      if (r % 8 === 0) pat.channels['1A'][r] = { note: 48 + (r % 16), sample: 2 };
      if (on.indexOf(bar) !== -1 && r % 4 === 0) pat.channels['1B'][r] = { note: 60 + bar, sample: 1 };
      if (bar === 0 && r === 0) pat.channels['1C'][r] = { note: 40, sample: 3 };
    }
    song.patterns.push(pat);
    song.positions.push(p);
  }
  require('../../helpers/song-held.js').held(global.App.core, song);
  return song;
}

const silentChannel = (f, k) => f[2 * k] === 0 && f[2 * k + 1] === 0 && f[8 + k] === 0 && (f[7] & (1 << k)) !== 0 && (f[7] & (1 << (k + 3))) !== 0;

describe('instrument audition tool: its own part', () => {
  it('takes the 8 bars where the sample plays most, on the channel it plays on', () => {
    // 6 patterns = 24 bars; sample 1 plays in bars 3 and 10 to 16 and 20.
    const song = sceneSong(6, [3, 10, 11, 12, 13, 14, 15, 16, 20]);
    const w = P.partWindow(song, 1);
    expect(w.channel).toBe(1);
    // Bars 9 to 16 and 10 to 17 both hold 7 bars of it: the window starts
    // on a bar it plays in.
    expect(w.fromBar).toBe(10);
    expect(w.toBar).toBe(18);
    expect(w.bars).toBe(24);
    expect(w.fromRow).toBe(10 * 16);
    expect(w.toRow).toBe(18 * 16);
    expect(w.notes).toBe(7 * 4);
  });

  it('starts on a pattern when two windows hold as many of its notes', () => {
    const song = sceneSong(6, [12, 13, 14, 15, 16, 17, 18, 19]);
    const w = P.partWindow(song, 1);
    expect([w.fromBar, w.toBar, w.notes]).toEqual([12, 20, 32]);
    const late = P.partWindow(sceneSong(6, [9, 10, 11, 12, 13, 14, 15]), 1);
    expect([late.fromBar, late.toBar]).toEqual([8, 16]);
  });

  it('takes the whole song when it is 8 bars or shorter', () => {
    const song = sceneSong(2, [1, 5]);
    const w = P.partWindow(song, 1);
    expect([w.channel, w.fromBar, w.toBar, w.fromRow, w.toRow, w.notes]).toEqual([1, 0, 8, 0, 128, 8]);
    expect(P.partWindow(song, 2).channel).toBe(0);
  });

  it('plays solo only its channel and only while its sample sounds; the others\' registers stay silent', () => {
    const song = sceneSong(6, [10, 11, 12, 13, 14, 15, 16]);
    const played = App.core.sequenceSong(heldSong(song));
    const w = P.partWindow(song, 1);
    const solo = P.partFrames(song, played, w, true);
    const whole = P.partFrames(song, played, w, false);
    // 8 bars of 16 rows at speed 2, to the frame.
    expect(solo.length).toBe(8 * 16 * 2);
    expect(whole.length).toBe(solo.length);
    const from = played.rows[w.fromRow].frame;
    whole.forEach((f, i) => expect(Array.from(f)).toEqual(Array.from(played.frames[from + i])));
    let heard = 0;
    solo.forEach((f, i) => {
      expect(silentChannel(f, 0)).toBe(true);
      expect(silentChannel(f, 2)).toBe(true);
      // No hiss in this sound: the noise pitch stays 0; it has no buzz: the
      // buzz registers stay unwritten.
      expect(f[6]).toBe(0);
      expect([f[11], f[12], f[13]]).toEqual([0, 0, 0xff]);
      const src = played.frames[from + i];
      if (f[9] > 0) { heard += 1; expect([f[2], f[3], f[9]]).toEqual([src[2], src[3], src[9]]); }
    });
    expect(heard).toBeGreaterThan(0);
  });

  it('keeps the noise pitch and the buzz when the solo sound uses them', () => {
    const song = sceneSong(1, []);
    song.patterns[0].channels['1C'][0] = { note: 40, sample: 3, envelope: { shape: 10, period: 300 } };
    song.samples[3] = held(11, { noise: true, tone: false, env: true, noiseOffset: 5 });
    const played = App.core.sequenceSong(heldSong(song));
    const w = P.partWindow(song, 3);
    expect(w.channel).toBe(2);
    const solo = P.partFrames(song, played, w, true);
    expect(solo[0][6]).toBe(played.frames[0][6]);
    expect(solo[0][6]).toBeGreaterThan(0);
    expect(solo[0][13]).toBe(10);
    expect(solo[1][11]).toBe(played.frames[1][11]);
    expect(silentChannel(solo[0], 0)).toBe(true);
    expect(silentChannel(solo[0], 1)).toBe(true);
  });

  it('cuts the solo channel where another sample plays on it', () => {
    const song = sceneSong(1, [0, 1, 2, 3]);
    song.patterns[0].channels['1B'][8] = { note: 70, sample: 4 };
    const played = App.core.sequenceSong(heldSong(song));
    const w = P.partWindow(song, 1);
    const solo = P.partFrames(song, played, w, true);
    // Row 8 is sample 4's (frames 16 to 23); row 12 is sample 1's again.
    for (let f = 16; f < 24; f++) expect(silentChannel(solo[f], 1)).toBe(true);
    expect(solo[24][9]).toBeGreaterThan(0);
  });

  it('names the bars in the status line as people count them', () => {
    const w = { channel: 1, fromBar: 8, toBar: 16 };
    expect(P.statusLine({ way: 'own', window: w, title: 'Song title' })).toBe('Its own part, on its own - channel B - bars 9 to 16 of Song title');
    expect(P.statusLine({ way: 'own-song', window: w, title: 'Song title' })).toBe('Its own part, in the song - its channel B - bars 9 to 16 of Song title');
  });
});

describe('instrument audition tool: what the status line says', () => {
  it('names each way of hearing in words', () => {
    expect(P.statusLine({ way: 'test', type: 'bass' })).toBe('Test bassline, on its own');
    expect(P.statusLine({ way: 'test-backing', type: 'bass' })).toBe('Test bassline with backing');
    expect(P.statusLine({ way: 'test', type: 'pad' })).toBe('Test held notes, on its own');
    expect(P.statusLine({ way: 'test-backing', type: 'snare' })).toBe('Test beat part with backing');
    expect(P.statusLine({ way: 'test', type: 'effect' })).toBe('Test hits, on its own');
    expect(P.statusLine({ way: 'test', type: 'lead' })).toBe('Test melody, on its own');
    expect(P.statusLine({ way: 'sweep', note: 48 })).toBe('Range sweep - note C3');
    expect(P.statusLine({ way: 'note', note: 48 })).toBe('Note C3');
    expect(P.statusLine({ way: 'note', note: 61, hold: true })).toBe('Note C#4, held');
    expect(P.statusLine(null)).toBe('');
  });
});

describe('instrument audition tool: names from traits', () => {
  const sound = (sample, extra) => Object.assign({ sample: sample, ornament: null, envelope: null, noteMost: 48 }, extra || {});
  const decay = (n, extra) => {
    const frames = [];
    for (let i = 0; i < n; i++) frames.push(line(Math.max(0, 15 - Math.floor(15 * i / n)), extra));
    frames.push(line(0));
    return { name: '', loop: frames.length - 1, frames: frames };
  };

  it('reads the traits in plain words', () => {
    const t = P.traitsOf(sound(decay(6, { env: true }), { envelope: { shape: 12, period: 70 } }));
    expect(t.colour).toEqual(['tone', 'buzz']);
    expect(t.length).toBe('very short');
    expect(t.ending).toBe('dies away');
    expect(t.pitch).toBe('steady');
    expect(t.arpeggio).toBe(null);
    const pad = P.traitsOf(sound(held(12, { noise: true })));
    expect(pad.colour).toEqual(['tone', 'hiss']);
    expect(pad.length).toBe('held');
    expect(pad.ending).toBe('loops');
  });

  it('hears a falling, a rising and a wobbling pitch, and names an arpeggio', () => {
    const shaped = (pitches) => ({ name: '', loop: pitches.length - 1, frames: pitches.map((p) => line(13, { pitch: p })) });
    expect(P.traitsOf(sound(shaped([0, 20, 40, 60, 80, 100]))).pitch).toBe('falls');
    expect(P.traitsOf(sound(shaped([0, -10, -20, -30, -40]))).pitch).toBe('rises');
    expect(P.traitsOf(sound(shaped([0, 3, 6, 3, 0, -3, -6, -3, 0]))).pitch).toBe('wobbles');
    const arp = P.traitsOf(sound(held(13), { ornament: { name: '', loop: 0, steps: [0, 3, 7] } }));
    expect(arp.arpeggio).toBe('minor chord');
    expect(P.traitsOf(sound(held(13), { ornament: { name: '', loop: 0, steps: [0, 12] } })).arpeggio).toBe('octave');
    expect(P.traitsOf(sound(held(13), { ornament: { name: '', loop: 0, steps: [0, 2, 9] } })).arpeggio).toBe('steps 0 2 9');
  });

  it('makes the working name from the word table', () => {
    expect(P.nameOf(P.traitsOf(sound(decay(6, { env: true }), { envelope: { shape: 12, period: 70 } })), 'bass')).toBe('Short plucked bass, buzz');
    expect(P.nameOf(P.traitsOf(sound(held(12, { noise: true }))), 'pad')).toBe('Long breathy pad');
    expect(P.nameOf(P.traitsOf(sound(decay(5, { tone: false, noise: true }))), 'hat')).toBe('Tight closed hat');
    expect(P.nameOf(P.traitsOf(sound(decay(40, { tone: false, noise: true }))), 'hat')).toBe('Ringing open hat');
    expect(P.nameOf(P.traitsOf(sound(held(13), { ornament: { name: '', loop: 0, steps: [0, 4, 7] } })), 'lead')).toBe('Long lead, arpeggio (major chord)');
    // Every category has its noun in the table.
    ['bass', 'lead', 'pad', 'kick', 'snare', 'hat', 'effect', 'unsorted'].forEach((k) => expect(typeof P.WORDS.noun[k]).toBe('string'));
    expect(P.nameOf(P.traitsOf(sound(decay(30))), 'kick')).toBe('Short kick');
  });
});

describe('instrument audition tool: range sweep and keys', () => {
  const s = { sample: held(13), ornament: null, envelope: null, buzzRatio: null, noteMost: 60 };

  it('sweeps one note a beat from C1 to C7, drums from C2 to C6', () => {
    const notes = P.sweepNotes('lead');
    expect(notes[0]).toBe(24);
    expect(notes[notes.length - 1]).toBe(96);
    expect(notes.length).toBe(73);
    expect(P.sweepNotes('kick')[0]).toBe(36);
    expect(P.sweepNotes('hat').slice(-1)[0]).toBe(84);
    const frames = P.sweepFrames(App, s, 'kick');
    expect(frames.length).toBe(49 * P.BEAT_FRAMES);
    expect(P.sweepNoteAt('kick', 0)).toBe(36);
    expect(P.sweepNoteAt('kick', P.BEAT_FRAMES * 3 + 5)).toBe(39);
  });

  it('plays the two rows of computer keys as two octaves', () => {
    expect(P.keyNote('z', 36)).toBe(36);
    expect(P.keyNote('S', 36)).toBe(37);
    expect(P.keyNote('m', 36)).toBe(47);
    expect(P.keyNote('q', 36)).toBe(48);
    expect(P.keyNote('2', 36)).toBe(49);
    expect(P.keyNote('u', 36)).toBe(59);
    expect(P.keyNote('k', 36)).toBe(null);
    expect(P.keyboardLabel(36)).toBe('C2 to C4');
  });

  it('reads the command keys as the table says, and the note keys only while they play notes', () => {
    const c = (key, mode, extra) => P.commandOf(Object.assign({ key: key }, extra || {}), mode || {});
    expect(['1', '2', '3', '4', '5'].map((k) => c(k).way)).toEqual(['own', 'own-song', 'test', 'test-backing', 'sweep']);
    expect(c(' ').cmd).toBe('toggle');
    expect(c('ArrowDown').cmd).toBe('next');
    expect(c('ArrowUp').cmd).toBe('back');
    expect(c('k').choice).toBe('keep');
    expect(c('D').choice).toBe('drop');
    expect(c('u').choice).toBe('unsure');
    expect(['F1', 'F2', 'F3', 'F4', 'F5'].map((k) => c(k).stars)).toEqual([1, 2, 3, 4, 5]);
    expect(c('[').cmd).toBe('good-from');
    expect(c(']').cmd).toBe('good-to');
    expect(c('-').cmd).toBe('octave-down');
    expect(c('=').cmd).toBe('octave-up');
    expect(c('p').cmd).toBe('note-keys');
    expect(c('z')).toBe(null);
    // While the keys play notes, D, U and 2, 3, 5 are notes; K, the arrows,
    // Space, the stars and P still do their own job.
    const notes = { noteKeys: true, base: 48 };
    expect(c('d', notes).note).toBe(51);
    expect(c('u', notes).note).toBe(71);
    expect(c('2', notes).note).toBe(61);
    expect(c('k', notes).choice).toBe('keep');
    expect(c('1', notes).way).toBe('own');
    expect(c('p', notes).cmd).toBe('note-keys');
    expect(c('Escape', notes).cmd).toBe('note-keys-off');
    // Compare: A and B pick, S is Same, Left and Right hear A and B.
    const cmp = { compare: true };
    expect(c('a', cmp).pick).toBe('a');
    expect(c('b', cmp).pick).toBe('b');
    expect(c('s', cmp).pick).toBe('same');
    expect(c('ArrowLeft', cmp).hear).toBe('a');
    expect(c('ArrowRight', cmp).hear).toBe('b');
    expect(c('n', cmp).cmd).toBe('compare-what');
    expect(c('Escape', cmp).cmd).toBe('compare-off');
    // A key held down repeats; a repeat is never a new command.
    expect(c('k', {}, { repeat: true })).toBe(null);
  });
});

describe('instrument audition tool: Compare', () => {
  const run = (ids, better, stopAfter) => {
    let r = P.createRanking(ids);
    let picks = 0;
    for (let pair = r.pair(); pair; pair = r.pair()) {
      r.pick(better(pair.a, pair.b));
      picks += 1;
      if (stopAfter && picks === stopAfter) r = P.createRanking(ids, JSON.parse(JSON.stringify(r.state())));
    }
    return { r: r, picks: picks };
  };

  it('ranks 40 sounds in about n log n picks, and keeps its place when stopped and taken up again', () => {
    const ids = [];
    for (let i = 0; i < 40; i++) ids.push('s' + ((i * 17) % 40));
    const score = (id) => Number(id.slice(1));
    const better = (a, b) => (score(a) > score(b) ? 'a' : 'b');
    const once = run(ids, better);
    expect(once.r.done()).toBe(true);
    expect(once.r.order()).toEqual(ids.slice().sort((a, b) => score(b) - score(a)));
    console.log('    picks to rank 40: ' + once.picks + ' (40 x log2 40 = ' + Math.round(40 * Math.log2(40)) + ')');
    expect(once.picks).toBeLessThanOrEqual(Math.ceil(40 * Math.log2(40)));
    const resumed = run(ids, better, 37);
    expect(resumed.r.order()).toEqual(once.r.order());
    expect(resumed.picks).toBe(once.picks);
  });

  it('gives a ranking so far at any time, with every sound in it', () => {
    const r = P.createRanking(['a', 'b', 'c', 'd', 'e']);
    r.pick('b');
    expect(r.order().slice().sort()).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(r.order().indexOf('b')).toBeLessThan(r.order().indexOf('a'));
  });

  it('folds near copies: Same keeps the higher-ranked one', () => {
    const r = P.createRanking(['a', 'b', 'c']);
    const pair = r.pair();
    expect([pair.a, pair.b]).toEqual(['a', 'b']);
    r.pick('same');
    while (r.pair()) r.pick('a');
    expect(r.order().indexOf('b')).toBe(-1);
    expect(r.same()).toEqual({ b: 'a' });
  });
});

describe('instrument audition tool: runs in the page as in Node', () => {
  it('runs as a classic script in a page', () => {
    const page = {};
    const text = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'scripts', 'audition-parts.js'), 'utf8');
    new Function('window', 'globalThis', 'module', text)(page, page, undefined);
    expect(typeof page.AuditionParts.partFrames).toBe('function');
    expect(page.AuditionParts.nameOf({ colour: ['tone'], length: 'held', ending: 'loops', pitch: 'steady', arpeggio: null, slowStart: false }, 'pad')).toBe('Long pad');
  });
});
