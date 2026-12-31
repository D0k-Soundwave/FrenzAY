// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-014. A song that plays once is a song with no loop point (loopPosition left out; core.playsOnce): live
// playback, the WAV and the Spectrum exports play it from its first frame to its last and stop (the players end in
// silence, no loop back). There is no separate play-once setting: the song check refuses one, and a project file
// saved while a song could say `loops` reads as the same song, with its loop point or with none, playing as it did.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
['src/ui/simple-model.js', 'src/ui/roll-model.js', 'src/ui/write-tools-model.js', 'src/ui/drum-model.js', 'src/ui/chord-model.js',
  'src/presets/part-sounds.js', 'src/presets/sound-library.js', 'src/ui/sounds-model.js', 'src/presets/beats.js', 'src/presets/chord-sets.js',
  'src/presets/styles.js', 'src/presets/songs.js', 'src/ui/start-model.js', 'src/presets/starter-tunes.js', 'src/presets/purpose-starters.js',
  'src/ui/transport-model.js', 'src/ui/song-model.js'].forEach((f) => load(f));
const { loadApp } = require('../../../scripts/app-loader.js');
const App = loadApp(['formats', 'export', 'optimise', 'fixes']);
const z80 = require('../../helpers/z80-harness.js');
const S = App.ui.startModel;
const core = App.core;
const F = App.formats;
const model = App.ui.exportModel;

// The Jingle starter: it plays once. The same song given a loop point loops.
function once() { return S.buildPurposeSong('jingle'); }
function looping() { const s = S.buildPurposeSong('jingle'); core.setPlaysOnce(s, false); return s; }

// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');

describe('a song that plays once: the sequence and live playback', () => {
  it('the Jingle has no loop point and its sequence says it plays once', () => {
    const s = once();
    expect(core.playsOnce(s)).toBe(true);
    expect('loopPosition' in s || 'loopRow' in s || 'loopEnd' in s || 'loops' in s).toBe(false);
    const heard = core.sequenceSong(s);
    expect(heard.playsOnce).toBe(true);
    expect(heard.outro.frames.length).toBe(0);
  });
  it('a song with a loop point has no such mark, and its first time through is the song played once', () => {
    const a = core.sequenceSong(looping());
    const b = core.sequenceSong(once());
    expect(a.playsOnce).toBe(undefined);
    expect(JSON.stringify(a.chips.map((c) => c.slice(0, b.frames.length)))).toBe(JSON.stringify(b.chips));
  });
  it('live playback plans no loop back for a song that plays once, and one for a song that loops', () => {
    const plan = (s) => App.ui.transportModel.plan(core.sequenceSong(s), { what: 'song', position: 0, row: 0 });
    const p = plan(once());
    expect(p.loopFrom).toBe(null);
    expect(p.chips[0].length).toBe(core.sequenceSong(once()).frames.length);
    expect(typeof plan(looping()).loopFrom).toBe('number');
  });
});

describe('a song that plays once: the WAV', () => {
  const wav = (s, times) => {
    const made = model.makeFiles(s, model.cleanChoice({ target: 'ZX128', files: ['wav'], own: true, wav: { bits: 16, times, fade: false } }), { untitled: 'Song' });
    expect(made.errors).toEqual([]);
    return made.files[0].bytes.length;
  };
  it('is the same length however many times through the loop is asked', () => {
    expect(wav(once(), 3)).toBe(wav(once(), 1));
  });
  it('a looping song is longer with more times through the loop', () => {
    expect(wav(looping(), 3)).toBeGreaterThan(wav(looping(), 1));
  });
});

// The registers of the three volume registers, for "silence".
const silent = (r) => r[8] === 0 && r[9] === 0 && r[10] === 0;

describe('a song that plays once: the Spectrum players stop at the end', () => {
  ['compact', 'stream'].forEach((form) => {
    it(form + ' form: every frame as the app, then silence for ever', () => {
      const s = once();
      const heard = core.sequenceSong(s);
      const g = F.buildGame(core.loopCut(s), { target: 'ZX128', address: 32768, form });
      if (!g.ok) throw new Error(JSON.stringify(g.reasons || g.error || g.id || g).slice(0, 600));
      const m = z80.createMachine({ model: '128k' });
      m.load(g.address, g.bin);
      const extra = 150;
      const run = z80.playFrames(m, { start: g.address, play: g.address + 3, frames: heard.frames.length + extra });
      for (let i = 0; i < heard.frames.length; i++) {
        for (let r = 0; r < 13; r++) {
          if (run.frames[i][r] !== heard.frames[i][r]) throw new Error(form + ' frame ' + i + ' register ' + r + ' differs');
        }
      }
      for (let i = heard.frames.length + 2; i < run.frames.length; i++) expect(silent(run.frames[i])).toBe(true);
      // Not looped: the frame after the end does not start the song again.
      expect(silent(run.frames[run.frames.length - 1])).toBe(true);
      expect(run.frames[heard.frames.length + 5].slice(0, 7)).toEqual(run.frames[run.frames.length - 1].slice(0, 7));
    });
    it(form + ' form: the .tap and .asm are made', () => {
      const made = model.makeFiles(once(), model.cleanChoice({ target: 'ZX128', files: ['tap', 'asm'], own: true, form }), { untitled: 'Song' });
      expect(made.errors).toEqual([]);
      const ids = made.files.map((f) => f.id);
      expect(ids.indexOf('tap') !== -1 && ids.indexOf('asm') !== -1).toBe(true);
    });
  });
});

describe('a song that loops is unchanged by the play once code (the guard)', () => {
  const bytesOf = (s) => {
    const out = {};
    ['smallest', 'compact', 'stream'].forEach((form) => {
      const made = model.makeFiles(s, model.cleanChoice({ target: 'ZX128', files: ['tap', 'asm', 'xay'], own: true, form }), { untitled: 'Song' });
      made.files.forEach((f) => { out[form + ' ' + f.id] = Buffer.from(f.bytes).toString('latin1'); });
    });
    return out;
  };
  it('a layout 23 file saying loops true reads as the song with its loop point: the same files byte for byte', () => {
    const a = looping();
    const text = JSON.parse(core.writeProject(a).text);
    text.song.loops = true;
    const read = core.readProject(JSON.stringify(text));
    expect(read.ok).toBe(true);
    expect('loops' in read.song).toBe(false);
    expect(bytesOf(read.song)).toEqual(bytesOf(a));
  });
  it('play once adds nothing to the player: the same player size in both forms, and no more data', () => {
    ['compact', 'stream'].forEach((form) => {
      const l = F.buildGame(core.loopCut(looping()), { target: 'ZX128', address: 32768, form });
      const o = F.buildGame(core.loopCut(once()), { target: 'ZX128', address: 32768, form });
      expect(l.ok && o.ok).toBe(true);
      expect(o.playerBuild.size).toBe(l.playerBuild.size);
      expect(o.data.length).toBeLessThanOrEqual(l.data.length);
    });
  });
});

describe('no loop point: the stored form (EXP-014)', () => {
  const blocks = () => S.buildPurposeSong('gameLevel');   // three blocks, looping from the first
  it('the accessor and the setter: taking the loop point away leaves no loop row or end; giving one loops the whole song', () => {
    const s = blocks();
    expect(core.playsOnce(s)).toBe(false);
    s.loopPosition = 1; s.loopRow = 2; s.loopEnd = { position: 2, row: 4 };
    core.setPlaysOnce(s, true);
    expect(core.playsOnce(s)).toBe(true);
    expect('loopPosition' in s || 'loopRow' in s || 'loopEnd' in s).toBe(false);
    expect(core.validateSong(s).ok).toBe(true);
    core.setPlaysOnce(s, false);
    expect(s.loopPosition).toBe(0);
    expect(core.loopOf(s).atSongEnd).toBe(true);
    // A song that already loops keeps its own loop point.
    s.loopPosition = 2;
    core.setPlaysOnce(s, false);
    expect(s.loopPosition).toBe(2);
  });
  it('the song check: a loop row or end needs a loop point, and there is no separate play-once setting', () => {
    const s = blocks();
    core.setPlaysOnce(s, true);
    const row = JSON.parse(JSON.stringify(s)); row.loopRow = 1;
    expect(core.validateSong(row).errors.join()).toContain('loopRow');
    const end = JSON.parse(JSON.stringify(s)); end.loopEnd = { position: 1, row: null };
    expect(core.validateSong(end).errors.join()).toContain('loopEnd');
    for (const v of [true, false]) {
      const flag = blocks(); flag.loops = v;
      expect(core.validateSong(flag).errors.join()).toContain('loops');
    }
    const bad = blocks(); bad.loopPosition = 3;
    expect(core.validateSong(bad).ok).toBe(false);
  });
  it('setting a loop start or end gives a song with no loop point one', () => {
    const a = blocks(); core.setPlaysOnce(a, true);
    expect(core.setLoopStart(a, 1, 0).ok).toBe(true);
    expect(a.loopPosition).toBe(1);
    const b = blocks(); core.setPlaysOnce(b, true);
    expect(core.setLoopEnd(b, 1, null).ok).toBe(true);
    expect(b.loopPosition).toBe(0);
    expect(core.loopOf(b).end.position).toBe(1);
    expect(core.validateSong(b).ok).toBe(true);
  });
  it('the project file holds no loop point for it and reads it back the same', () => {
    const s = once();
    const w = core.writeProject(s);
    expect(w.ok).toBe(true);
    const saved = JSON.parse(w.text);
    expect('loopPosition' in saved.song || 'loops' in saved.song).toBe(false);
    const read = core.readProject(w.text);
    expect(read.ok).toBe(true);
    expect(core.playsOnce(read.song)).toBe(true);
    expect(JSON.stringify(core.sequenceSong(read.song).chips)).toBe(JSON.stringify(core.sequenceSong(s).chips));
  });
  it('a layout 23 file saying loops false reads as the song with no loop point, playing as it did, every song of the project', () => {
    const s = blocks();
    core.addSubsong(s, { title: 'Two', rows: 16 });
    const text = JSON.parse(core.writeProject(s).text);
    text.song.loops = false;
    text.song.loopPosition = 1;
    text.song.loopRow = 2;
    expect(typeof text.song.subsongs[0].loopPosition).toBe('number');
    const read = core.readProject(JSON.stringify(text));
    expect(read.ok).toBe(true);
    expect('loops' in read.song || 'loopPosition' in read.song || 'loopRow' in read.song).toBe(false);
    expect(core.playsOnce(read.song)).toBe(true);
    expect(core.playsOnce(core.subsongOf(read.song, 1))).toBe(true);
    const was = blocks(); core.setPlaysOnce(was, true);
    expect(JSON.stringify(core.sequenceSong(core.subsongOf(read.song, 0)).chips)).toBe(JSON.stringify(core.sequenceSong(was).chips));
    // Any other value is still refused.
    text.song.loops = 'no';
    expect(core.readProject(JSON.stringify(text)).ok).toBe(false);
  });
  it('a song rebuilt for an export or by a block edit keeps no loop point: bar sharing and moving a block', () => {
    // Two bars the same in one block of cells: bar sharing splits it.
    const s = core.createSong({ rows: 32 });
    const a = core.songChips.cellsAt(s.patterns[0], core.songChips.addressOf(0));
    a[0] = { note: 48, sample: core.instrumentIdAt(s, 0) }; a[16] = { note: 48, sample: core.instrumentIdAt(s, 0) };
    core.setPlaysOnce(s, true);
    expect(core.validateSong(s).ok).toBe(true);
    const split = F.splitBars(s, 'all', {});
    expect(split === null).toBe(false);
    expect(core.playsOnce(split)).toBe(true);
    expect(JSON.stringify(core.sequenceSong(split).chips)).toBe(JSON.stringify(core.sequenceSong(s).chips));
    const t = blocks(); core.setPlaysOnce(t, true);
    expect(App.ui.songModel.move(t, 0, 2)).toBe(true);
    expect(core.playsOnce(t)).toBe(true);
    expect(core.validateSong(t).ok).toBe(true);
  });
  it('PT3, which always loops, loops a song with no loop point to its first position, as one looping there', () => {
    const a = F.exportPT3(once());
    const b = F.exportPT3(looping());
    expect(a.ok && b.ok).toBe(true);
    expect(a.bytes[0x66]).toBe(0);
    expect(Buffer.from(a.bytes).equals(Buffer.from(b.bytes))).toBe(true);
  });
});
