// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-014. A song that plays once (song.loops false): live playback, the WAV and the Spectrum exports play it from
// its first frame to its last and stop (the players end in silence, no loop back). A song without the flag, or with
// loops true, is exactly as before: the same files byte for byte (the foundation guard holds the shipped songs).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
['src/ui/simple-model.js', 'src/ui/roll-model.js', 'src/ui/write-tools-model.js', 'src/ui/drum-model.js', 'src/ui/chord-model.js',
  'src/presets/part-sounds.js', 'src/presets/sound-library.js', 'src/ui/sounds-model.js', 'src/presets/beats.js', 'src/presets/chord-sets.js',
  'src/presets/styles.js', 'src/presets/songs.js', 'src/ui/start-model.js', 'src/presets/starter-tunes.js', 'src/presets/purpose-starters.js',
  'src/ui/transport-model.js'].forEach((f) => load(f));
const { loadApp } = require('../../../scripts/app-loader.js');
const App = loadApp(['formats', 'export', 'optimise', 'fixes']);
const z80 = require('../../helpers/z80-harness.js');
const S = App.ui.startModel;
const core = App.core;
const F = App.formats;
const model = App.ui.exportModel;

// The Jingle starter: it plays once. The same song with the flag removed loops.
function once() { return S.buildPurposeSong('jingle'); }
function looping() { const s = S.buildPurposeSong('jingle'); delete s.loops; return s; }

describe('a song that plays once: the sequence and live playback', () => {
  it('the Jingle is set to play once and its sequence says so', () => {
    const s = once();
    expect(s.loops).toBe(false);
    const heard = core.sequenceSong(s);
    expect(heard.playsOnce).toBe(true);
    expect(heard.outro.frames.length).toBe(0);
  });
  it('a song without the flag has no such mark and its frames are the same as with loops true', () => {
    const a = core.sequenceSong(looping());
    const t = looping(); t.loops = true;
    const b = core.sequenceSong(t);
    expect(a.playsOnce).toBe(undefined);
    expect(b.playsOnce).toBe(undefined);
    expect(a.frames.length).toBe(b.frames.length);
    expect(a.loopFrame).toBe(b.loopFrame);
    expect(JSON.stringify(a.chips)).toBe(JSON.stringify(b.chips));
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
  it('the flag absent and loops true give the same files byte for byte', () => {
    const a = looping();
    const b = looping(); b.loops = true;
    expect(bytesOf(a)).toEqual(bytesOf(b));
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
