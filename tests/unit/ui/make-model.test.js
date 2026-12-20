// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-017, SND-018, SND-019, BGN-005. Make a sound, without the
// recording (Simple slice 5b, part 1; board desktop-28; help text W.2): a
// plain tone to start from, the Describe it buttons, Blend two, Keep in My
// sounds and what Use it for the part writes into the song.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/make-model.js');
const core = App.core;
const sm = App.ui.soundsModel;
const model = App.ui.makeModel;
const lib = App.presets.library;
const S = (id) => lib.sounds[id].sound;
const json = (o) => JSON.stringify(o);

describe('New from scratch', () => {
  it('is a valid plain tone, each time its own copy', () => {
    const a = model.scratch();
    expect(core.soundErrors(a)).toEqual([]);
    expect(a.buzz).toBe(undefined);
    expect(a.noise).toBe(undefined);
    a.volume = '0';
    expect(model.scratch().volume).not.toBe('0');
  });
});

describe('New from scratch starts', () => {
  it('are the plain tone, Buzz bass, Kick, Snare, Hat, Tom and Clap, each a valid sound of its own', () => {
    expect(model.STARTS).toEqual(['plain', 'buzzBass', 'kick', 'snare', 'hat', 'tom', 'clap']);
    model.STARTS.forEach((id) => {
      const a = model.start(id);
      expect(core.soundErrors(a), id).toEqual([]);
      a.volume = '0';
      expect(model.start(id).volume, id).not.toBe('0');
    });
    expect(json(model.start('plain'))).toBe(json(model.scratch()));
  });
  it('Buzz bass buzzes and keeps a Lite version; the drums use hiss', () => {
    const b = model.start('buzzBass');
    expect(!!b.buzz).toBe(true);
    expect(!!b.lite).toBe(true);
    ['kick', 'snare', 'hat', 'tom', 'clap'].forEach((id) => expect(!!model.start(id).noise, id).toBe(true));
  });
  it('an unknown start is refused', () => {
    expect(() => model.start('zither')).toThrow();
  });
});

describe('Describe it', () => {
  it('has the seven words of the board, in order', () => {
    expect(model.WORDS).toEqual(['brighter', 'softer', 'shorter', 'longer', 'breath', 'buzz', 'wobblier']);
  });
  it('every word gives a valid sound or says there is no more to do', () => {
    for (const id of ['flute', 'violin', 'sawLead', 'sawBuzzBass', 'electricPiano', 'bassPicked']) {
      for (const w of model.WORDS) {
        let s = lib.sounds[id].sound;
        for (let i = 0; i < 12; i++) {
          const next = model.describe(s, w);
          if (next === null) break;
          expect(core.soundErrors(next), id + ' ' + w + ' ' + i).toEqual([]);
          expect(json(next)).not.toBe(json(s));
          s = next;
        }
      }
    }
  });
  it('never changes the sound it is given', () => {
    const s = model.scratch();
    const before = json(s);
    model.WORDS.forEach((w) => model.describe(s, w));
    expect(json(s)).toBe(before);
  });
  it('Brighter climbs Brightness one step and stops at the top', () => {
    let s = model.scratch();
    const seen = [];
    for (let i = 0; i < 6; i++) { const n = model.describe(s, 'brighter'); if (!n) break; s = n; seen.push(sm.shapeOf(s).brightness); }
    expect(seen).toEqual([1, 2, 3]);
    expect(model.describe(s, 'brighter')).toBe(null);
  });
  it('Softer lowers the hold; Wobblier adds a waver then quickens it', () => {
    const s = model.scratch();
    expect(sm.shapeOf(model.describe(s, 'softer')).hold).toBe(sm.shapeOf(s).hold - 1);
    const w1 = model.describe(s, 'wobblier');
    expect(!!(w1.vibrato)).toBe(true);
    expect(model.describe(w1, 'wobblier').vibrato.hz).toBeGreaterThan(w1.vibrato.hz);
  });
  it('Longer and Shorter move the tail', () => {
    const s = model.scratch();
    const longer = model.describe(s, 'longer');
    const shorter = model.describe(s, 'shorter');
    expect(sm.shapeOf(longer).tail).toBe(sm.shapeOf(s).tail + 1);
    expect(sm.shapeOf(shorter).tail).toBe(sm.shapeOf(s).tail - 1);
  });
  it('More breath adds hiss, then more of it, up to all the frames', () => {
    let s = model.describe(model.scratch(), 'breath');
    expect(!!(s.noise)).toBe(true);
    const first = s.noise.frames ? s.noise.frames.length : Infinity;
    s = model.describe(s, 'breath');
    expect(s.noise.all === true || s.noise.frames.length > first).toBe(true);
    for (let i = 0; i < 10; i++) { const n = model.describe(s, 'breath'); if (!n) break; s = n; }
    expect(s.noise.all).toBe(true);
    expect(model.describe(s, 'breath')).toBe(null);
  });
  it('More buzz turns a tone into a buzz sound with its Lite version, then brings the buzz in sooner', () => {
    const tone = model.scratch();
    const b = model.describe(tone, 'buzz');
    expect(!!(b.buzz)).toBe(true);
    expect(!!(b.lite)).toBe(true);
    expect(b.lite.volume).toBe(tone.volume);
    expect(core.soundErrors(b)).toEqual([]);
    const c = model.describe(b, 'buzz');
    expect(c.buzz.from).toBeLessThan(b.buzz.from);
  });
});

describe('Blend two', () => {
  it('none of the second is the first, all of it is the second', () => {
    const a = S('flute'), b = S('sawBuzzBass');
    expect(json(model.blend(a, b, 0))).toBe(json(a));
    expect(json(model.blend(a, b, 100))).toBe(json(b));
  });
  it('mixes the loudness of two tones frame by frame', () => {
    const a = { volume: 'FFFFFF|F' }, b = { volume: '000000|0' };
    const m = model.blend(a, b, 50);
    expect(m.volume.replace('|', '').split('').every((c) => c === '7' || c === '8')).toBe(true);
    expect(core.soundErrors(m)).toEqual([]);
    const q = model.blend(a, b, 25);
    expect(parseInt(q.volume.charAt(0), 16)).toBeGreaterThan(parseInt(m.volume.charAt(0), 16));
  });
  it('every blend of two library sounds is a valid sound, a buzz one with its Lite version', () => {
    const ids = ['flute', 'sawBuzzBass', 'violin', 'electricPiano', 'sawLead', 'buzzPluckBass'];
    for (const x of ids) for (const y of ids) for (const w of [10, 40, 50, 60, 90]) {
      const m = model.blend(S(x), S(y), w);
      expect(core.soundErrors(m), x + ' ' + y + ' ' + w).toEqual([]);
    }
  });
  it('the percentages show as one number and its rest', () => {
    expect(model.blendWords(70)).toEqual([30, 70]);
  });
  it('does not change the sounds it mixes', () => {
    const a = S('flute'), b = S('sawBuzzBass');
    const ja = json(a), jb = json(b);
    model.blend(a, b, 33);
    expect(json(a)).toBe(ja);
    expect(json(b)).toBe(jb);
  });
});

describe('My sounds', () => {
  it('a kept sound gets the next number and a name from the wording', () => {
    let list = [];
    list = model.keep(list, model.scratch(), (n) => 'My sound ' + n);
    list = model.keep(list, S('flute'), (n) => 'My sound ' + n);
    expect(list.map((e) => e.name)).toEqual(['My sound 1', 'My sound 2']);
    expect(new Set(list.map((e) => e.id)).size).toBe(2);
    list = model.keep(list.slice(1), model.scratch(), (n) => 'My sound ' + n);
    expect(list.map((e) => e.name)).toEqual(['My sound 2', 'My sound 3']);
  });
  it('what is read back from storage keeps only sounds that are valid', () => {
    const good = { id: 'mine-1', name: 'A', sound: model.scratch() };
    const bad = { id: 'mine-2', name: 'B', sound: { volume: 'xyz' } };
    expect(model.cleaned([good, bad, null, 7])).toEqual([good]);
    expect(model.cleaned('nonsense')).toEqual([]);
  });
});

describe('Use it for the part', () => {
  it('writes the made sound whole into the song, with Thicken as the user left it', () => {
    const song = core.createSong({ rows: 16 });
    const entry = model.entry(model.scratch(), 'Made');
    expect(sm.useSound(song, 'tune', entry)).toBe(true);
    expect(core.validateSong(song).errors).toEqual([]);
    expect(core.partSoundOf(song, 'tune').sound).toEqual(model.scratch());
    expect(model.setThicken(song, 'tune', true)).toBe(true);
    expect(core.partSoundsOf(song).tune.thicken).toBe(true);
    expect(core.validateSong(song).errors).toEqual([]);
    expect(model.thickenOf(song, 'tune')).toBe(true);
    expect(model.setThicken(song, 'tune', true)).toBe(false);
    expect(model.setThicken(song, 'tune', false)).toBe(true);
    expect(model.thickenOf(song, 'tune')).toBe(false);
  });
  it('Thicken is refused where the part has no chosen sound, and a wrong value is refused by the song', () => {
    const song = core.createSong({ rows: 16 });
    expect(model.setThicken(song, 'bass', true)).toBe(false);
    sm.useSound(song, 'bass', model.entry(model.scratch(), 'Made'));
    core.partSoundEntry(song, 'bass').thicken = 'yes';
    expect(core.validateSong(song).errors.length).toBe(1);
  });
  it('Thicken stays on while the same sound is shaped, and goes with another sound', () => {
    const song = core.createSong({ rows: 16 });
    const entry = model.entry(model.scratch(), 'Made');
    sm.useSound(song, 'tune', entry);
    model.setThicken(song, 'tune', true);
    sm.useSound(song, 'tune', entry, { shape: { hold: 2 } });
    expect(model.thickenOf(song, 'tune')).toBe(true);
    sm.useSound(song, 'tune', lib.sounds.violin);
    expect(model.thickenOf(song, 'tune')).toBe(false);
  });
});
