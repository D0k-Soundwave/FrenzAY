// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-012, SND-015, BGN-003, BGN-005, VCH-010. The Sounds stage's
// workings (Simple slice 5, board desktop-20; docs/design/simple-mode.md
// 2.2; help text N.1 and N.4): a sound used for a part and kept in the song
// with what it sounds like, the badges, Shape it's six sliders read from a
// sound and written back into it, Make it a chord, the picture of the
// sound, Find a sound, what is heard on hover, and the parts that play a
// Lite version because another buzz sound has the buzz.
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/sounds-model.js');
const core = App.core;
const model = App.ui.soundsModel;
const lib = App.presets.library;
const S = (id) => lib.sounds[id];
// The Violin as its design writes it (a buzz, hiss and a soft start), on
// which the sliders' and the badges' workings are shown; the library's own
// Violin is tuned to the style palettes' rules (no hiss, the buzz to C#4).
const VIOLIN = Object.assign({}, S('violin'), { sound: S('violin').design });

describe('a sound used for a part (docs/02-architecture.md, "Parts in a block")', () => {
  it('is kept in the song with its name and what it sounds like, so the song plays without the library', () => {
    const song = core.createSong({ rows: 16 });
    expect(model.useSound(song, 'tune', VIOLIN)).toBe(true);
    // Held as its written lane form at the song's clock, its settings as labels (FMT-032).
    expect(core.partSoundsOf(song).tune).toEqual({ id: 'violin', name: 'Violin', sound: core.soundForm.store(VIOLIN.sound, song.target.clock) });
    expect(core.validateSong(heldSong(song)).errors).toEqual([]);
    expect(core.partSoundOf(song, 'tune')).toEqual({ id: 'violin', name: 'Violin', sound: VIOLIN.sound });
    // The same again changes nothing.
    expect(model.useSound(song, 'tune', VIOLIN)).toBe(false);
    // The part's default sound is kept as a copy too (a song holds what it uses, D0k 5 December 2026).
    const own = App.presets.partSounds.tune;
    expect(model.useSound(song, 'tune', S(own.id))).toBe(true);
    expect(core.partSoundsOf(song).tune).toEqual({ id: own.id, name: own.name, sound: core.soundForm.store(S(own.id).sound, song.target.clock) });
    expect(core.partSoundOf(song, 'tune').name).toBe(own.name);
  });

  it('a kit is the Drums\' one choice; a sound is for the Tune, the Chords or the Bass only', () => {
    const song = core.createSong({ rows: 16 });
    model.useKit(song, 'synthwaveKit');
    expect(core.partSoundsOf(song)).toEqual({ drums: core.kitCopy(App.presets.kits.synthwaveKit) });
    expect(() => model.useSound(song, 'drums', VIOLIN)).toThrow();
  });

  it('validateSong takes a chosen sound and refuses a bad one', () => {
    const song = core.createSong({ rows: 16 });
    const bad = (v) => { song.partSounds = { tune: v }; return core.validateSong(heldSong(song)).ok === false; };
    expect(bad({ id: 'violin', name: 'Violin', sound: { volume: 'Z' } })).toBe(true);
    expect(bad({ id: 'violin', sound: VIOLIN.sound })).toBe(true);
    expect(bad({ id: 'violin', name: 'Violin', sound: VIOLIN.sound, shape: { punch: 'a' } })).toBe(true);
    expect(bad({ id: 'violin', name: 'Violin', sound: VIOLIN.sound, shape: { punch: 1 }, chord: 'major', chordSpeed: 2 })).toBe(false);
    song.partSounds = { drums: { id: 'rock' } };
    expect(core.validateSong(heldSong(song)).ok).toBe(false);
  });

  it('the planner plays the part with the chosen sound', () => {
    const song = core.createSong({ rows: 16 });
    song.patterns[0].parts = { bass: [{ row: 0, length: 8, note: 36 }] };
    model.useSound(song, 'bass', S('sawBuzzBass'));
    const frames = core.planBlock(song, 0, song.speed);
    expect(frames[0][10]).toBe(0x10);
  });
});

describe('the badges (help text N.4)', () => {
  it('"uses buzz" for a buzz sound, else "uses hiss" for a sound with hiss, as the board shows one', () => {
    expect(model.badges(VIOLIN.sound)).toEqual(['buzz']);
    expect(model.badges(S('flute').design)).toEqual(['hiss']);   // as its design writes it, with a breath of hiss
    expect(model.badges(S('clarinet').sound)).toEqual([]);
    expect(model.uses(VIOLIN.sound)).toEqual({ buzz: true, hiss: true });
  });
});

describe('Shape it: six sliders (help text N.1 and N.4)', () => {
  it('are read from the sound: the Violin starts soft, with no fade, a loud hold, a short tail, a sharp buzz and a wobble of 6 a second', () => {
    expect(model.shapeOf(VIOLIN.sound)).toEqual({ punch: 1, fade: 0, hold: 4, tail: 1, brightness: 3, wobble: 4 });
    expect(model.shapeOf(S('clarinet').sound)).toEqual({ punch: 2, fade: 0, hold: 4, tail: 2, brightness: 0, wobble: 0 });
    expect(model.SLIDERS.map((s) => s.id)).toEqual(['punch', 'fade', 'hold', 'tail', 'brightness', 'wobble']);
  });

  it('nothing moved: the sound as it was made', () => {
    for (const id of ['violin', 'clarinet', 'piano', 'sawBuzzBass', 'majorArpeggio']) expect(model.shaped(S(id).sound, {}), id).toEqual(S(id).sound);
  });

  it('Punch, Fade and Hold write the loudness: how fast it starts, how fast it falls and where it stays', () => {
    const c = S('clarinet').sound;
    expect(model.shaped(c, { punch: 4 })).toEqual({ volume: 'D|D', fade: 2 });
    expect(model.shaped(c, { punch: 0 }).volume).toBe('24679BD|D');
    expect(model.shaped(c, { fade: 3, hold: 2 }).volume).toBe('49DCBA9|8');
    // Fade "none" with Hold "none" would be silent: it fades at the middle speed instead.
    expect(model.shaped(c, { hold: 0 }).volume).toBe('49DCCBBAA998877665544332211|0');
  });

  it('a sound played another way above a note is shaped the same way there', () => {
    const s = { volume: 'A', fade: 1, buzz: { shape: 8 }, lite: { volume: 'BB|B', fade: 2 }, ranges: [{ from: 60, sound: { volume: 'BB|B', fade: 2 } }] };
    const out = model.shaped(s, { tail: 3, wobble: 2 }, 'major');
    expect(out.ranges[0].from).toBe(60);
    expect(out.ranges[0].sound).toEqual(model.shaped(s.ranges[0].sound, { tail: 3, wobble: 2 }, 'major'));
    expect(out.ranges[0].sound.arp.steps).toEqual([0, 4, 7]);
    expect(model.shaped(s, {})).toEqual(s);
  });

  it('Tail is the fade after the note, Wobble the waver\'s speed, Brightness the buzz\'s shape or a high start', () => {
    const c = S('clarinet').sound;
    expect(model.shaped(c, { tail: 0 }).fade).toBe(0);
    expect(model.shaped(c, { tail: 5 }).fade).toBe(6);
    expect(model.shaped(c, { wobble: 2 }).vibrato).toEqual({ cents: 15, hz: 4, from: 8 });
    expect(model.shaped(VIOLIN.sound, { wobble: 0 }).vibrato).toBe(undefined);
    expect(model.shaped(VIOLIN.sound, { wobble: 6 }).vibrato).toEqual({ cents: 20, hz: 8, from: 12 });
    expect(model.shaped(VIOLIN.sound, { brightness: 0 }).buzz.shape).toBe(10);
    expect(model.shaped(c, { brightness: 1 }).pitch).toEqual([12, 0]);
    expect(model.shaped(c, { brightness: 3 }).pitch).toEqual([24, 12, 0]);
    expect(model.shaped(S('glockenspiel').sound, { brightness: 0 }).pitch).toBe(undefined);
  });

  it('on a buzz sound, Punch is how long the tone plays before the buzz; Fade and Hold shape its Lite version', () => {
    const v = VIOLIN.sound;
    expect(model.shaped(v, { punch: 4 }).buzz.from).toBe(0);
    expect(model.shaped(v, { punch: 2 }).buzz.from).toBe(2);
    expect(model.shaped(v, { punch: 2 }).volume).toBe('47');
    expect(model.shaped(v, { punch: 2 }).lite.volume).toBe('49D|D');
    expect(model.shaped(v, { hold: 2 }).lite.volume).toBe(model.shaped(S('clarinet').sound, { hold: 2, punch: 1 }).volume);
    expect(core.soundErrors(model.shaped(v, { punch: 4, fade: 3, hold: 1, tail: 0, brightness: 1, wobble: 1 }))).toEqual([]);
  });

  it('the words and the tail in seconds', () => {
    expect(model.tailSeconds(VIOLIN.sound, 50)).toBe(0.2);
    expect(model.tailSeconds(model.shaped(VIOLIN.sound, { tail: 0 }), 50)).toBe(0);
    expect(model.SLIDERS.find((s) => s.id === 'wobble').values).toEqual([0, 3, 4, 5, 6, 7, 8]);
  });
});

describe('Make it a chord (help text N.4)', () => {
  it('Off, Major, Minor or High and low; read back from the sound', () => {
    const c = S('clarinet').sound;
    expect(model.shaped(c, {}, 'major').arp).toEqual({ steps: [0, 4, 7], speed: 1 });
    expect(model.shaped(c, {}, 'minor', 2).arp).toEqual({ steps: [0, 3, 7], speed: 2 });
    expect(model.shaped(c, {}, 'octave').arp).toEqual({ steps: [0, 12], speed: 1 });
    expect(model.shaped(S('majorArpeggio').sound, {}, 'off').arp).toBe(undefined);
    expect(model.chordOf(S('majorArpeggio').sound)).toBe('major');
    expect(model.chordOf(c)).toBe('off');
    expect(model.chordOf(S('seventhArpeggio').sound)).toBe(null);
  });

  it('kept on the part with the slider positions, and played', () => {
    const song = core.createSong({ rows: 16 });
    model.useSound(song, 'tune', S('clarinet'), { shape: { punch: 4 }, chord: 'major' });
    expect(core.partSoundsOf(song).tune).toEqual({ id: 'clarinet', name: 'Clarinet', shape: { punch: 4 }, chord: 'major', sound: core.soundForm.store({ volume: 'D|D', fade: 2, arp: { steps: [0, 4, 7], speed: 1 } }, song.target.clock) });
    expect(model.choiceOf(song, 'tune')).toEqual({ id: 'clarinet', shape: { punch: 4 }, chord: 'major', chordSpeed: 1 });
  });
});

describe('the picture, Find a sound and what is heard', () => {
  it('the picture is a path across the box, its height following the loudness', () => {
    const d = model.wavePath(S('pizzicatoStrings').sound, 120, 30);
    expect(d.startsWith('M')).toBe(true);
    const ys = d.match(/-?[\d.]+/g).map(Number).filter((_, i) => i % 2 === 1);
    expect(Math.min(...ys) >= 0 && Math.max(...ys) <= 30).toBe(true);
    expect(model.wavePath(VIOLIN.sound, 120, 30)).not.toBe(model.wavePath(S('clarinet').sound, 120, 30));
  });

  it('Find a sound: every family, by name, any case', () => {
    const found = model.find(lib, 'BASS');
    expect(found.includes('sawBuzzBass')).toBe(true);
    expect(found.includes('bassPicked')).toBe(true);
    expect(found.includes('violin')).toBe(false);
    expect(model.find(lib, '  ')).toEqual([]);
  });

  it('a sound is heard on its part at the key\'s home note nearest the middle of its range; the Chords hear the home chord', () => {
    const song = core.createSong({ rows: 16 });
    song.key = { fifths: 0, mode: 'minor' };
    expect(model.previewParts(song, 'tune', VIOLIN)).toEqual({ tune: [{ row: 0, length: 8, note: 81 }] });
    expect(model.previewParts(song, 'chords', S('clarinet'))).toEqual({ chords: [57, 60, 64].map((note) => ({ row: 0, length: 8, note })) });
    expect(model.previewKit()).toEqual([{ row: 0, drum: 'kick' }, { row: 2, drum: 'hat' }, { row: 4, drum: 'snare' }, { row: 6, drum: 'hat' }]);
  });

  it('counts the frames a part plays its Lite version because another part has the buzz', () => {
    const song = core.createSong({ rows: 16 });
    // A4 (69): C5 (72), where this test once played, is past the Violin's
    // buzz tuning limit, so its Lite plays there without a clash.
    song.patterns[0].parts = { tune: [{ row: 0, length: 16, note: 69 }], bass: [{ row: 0, length: 8, note: 36 }] };
    model.useSound(song, 'tune', VIOLIN);
    expect(model.liteFrames(song, 'tune')).toBe(0);
    model.useSound(song, 'bass', S('sawBuzzBass'));
    // From frame 4, where the Violin's buzz starts, to the Bass's end.
    expect(model.liteFrames(song, 'tune')).toBe(8 * song.speed - 4);
    expect(model.liteFrames(song, 'bass')).toBe(0);
  });
});
