// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-006, VCH-011, UIX-001, UIX-023. The sound effects designer's
// workings without a page (boards desktop-71/72, tablet-50/51, phone-48/49;
// interaction.md sections 1, 2): the list read from the project, the line
// under each effect, the settings read from an effect and put back, drawing
// a lane, the six kinds, Randomise and Change a little, the room each song
// gives, the screen's own files loading on first use, and every word of it
// an sfx.* id of help-text.md section BV.
'use strict';
const fs = require('node:fs');
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/core/effects.js');
load('src/core/effect-design.js');
load('src/core/effect-kinds.js');
load('src/allocator/effect-room.js');
load('src/ui/songs-model.js');
load('src/ui/strings-sfx-en.js');
const App = load('src/ui/sfx-model.js');
const { fixture } = require('../../helpers/golden-songs.js');
const m = App.ui.sfxModel;
const core = App.core;
const E = core.effects;
const t = App.ui.t;

const song = () => { const s = fixture('tones'); s.effects = []; return s; };
const valid = (s) => expect(E.errors(s.effects)).toEqual([]);

describe('the screen loads on first use', () => {
  it('its files are a group of their own, none a start-up file, words first and the style sheet last', () => {
    const g = App.files.onDemand.sfx;
    for (const f of ['src/ui/strings-sfx-en.js', 'src/ui/sfx-model.js', 'src/ui/sfx.js', 'src/ui/sfx.css']) {
      expect(g, f).toContain(f);
      expect(App.files.start, f).not.toContain(f);
    }
    expect(g.indexOf('src/ui/strings-sfx-en.js')).toBeLessThan(g.indexOf('src/ui/sfx.js'));
    expect(g[g.length - 1]).toBe('src/ui/sfx.css');
  });
  it('the kinds and the room planner are in the effects group the screen asks for with it', () => {
    expect(App.files.onDemand.effects).toContain('src/core/effect-kinds.js');
    expect(fs.readFileSync('src/ui/frame.js', 'utf8')).toContain("App.load('sfx')");
  });
});

describe('the list', () => {
  it('has an entry for each effect, its length in seconds at the song\'s frame rate and what it makes', () => {
    const s = song();
    m.add(s, { kind: 'jump' }); m.add(s, { kind: 'explosion' }); m.add(s, { kind: 'shot' });
    const list = m.entries(s, 50);
    expect(list.map((e) => e.name)).toEqual(['Jump', 'Explosion', 'Shot']);
    expect(list.map((e) => e.frames)).toEqual([12, 30, 8]);
    expect(list.map((e) => e.what)).toEqual(['note', 'hiss', 'both']);
    expect(list[0].seconds).toBeCloseTo(0.24, 5);
  });

  it('says length and what for Simple, frames, length and what for Pro', () => {
    const s = song();
    m.add(s, { kind: 'shot' });
    const e = m.entries(s, 50)[0];
    expect(m.metaSimple(e)).toBe('0.16 s · a note with hiss');
    expect(m.metaPro(e)).toBe('8 frames · 0.16 s · tone and noise');
    expect(m.metaSimple(m.entries((() => { const q = song(); m.add(q, { kind: 'explosion' }); return q; })(), 50)[0])).toBe('0.6 s · hiss only');
  });

  it('names notes as the boards do and keeps note and period in step', () => {
    expect(m.noteName(79)).toBe('G5');
    expect(m.noteName(49)).toBe('C#3');
    expect(m.noteName(60)).toBe('C4');
    for (const n of [36, 55, 69, 84]) expect(Math.round(m.noteOfPeriod(m.periodOfNote(n, 1773400), 1773400))).toBe(n);
  });
});

describe('add, duplicate, rename, reorder, take out', () => {
  it('adds an effect of a kind, named for it, then with a new name when it is taken', () => {
    const s = song();
    expect(m.add(s, { kind: 'coin' })).toEqual({ changed: true, index: 0 });
    m.add(s, { kind: 'coin' });
    expect(s.effects.map((e) => e.name)).toEqual(['Coin', 'Coin 2']);
    expect(new Set(s.effects.map((e) => e.id)).size).toBe(2);
    valid(s);
  });

  it('adds a new one from a seed when no kind is named, the same for the same seed', () => {
    const a = song(), b = song();
    m.add(a, { seed: 5 }); m.add(b, { seed: 5 });
    expect(a.effects[0].frames).toEqual(b.effects[0].frames);
    expect(a.effects[0].name).toBe('Effect 1');
    valid(a);
  });

  it('stops at the most the game\'s bank counts', () => {
    const s = song();
    for (let i = 0; i < m.MOST; i++) m.add(s, { kind: 'hit' });
    expect(m.add(s, { kind: 'hit' })).toEqual({ changed: false, full: true });
    expect(s.effects.length).toBe(m.MOST);
    valid(s);
  });

  it('duplicates beside the original, renames (blank refused), moves and takes out', () => {
    const s = song();
    m.add(s, { kind: 'jump' }); m.add(s, { kind: 'hit' });
    expect(m.duplicate(s, 0).index).toBe(1);
    expect(s.effects.map((e) => e.name)).toEqual(['Jump', 'Jump 2', 'Hit']);
    expect(m.rename(s, 2, '  Big   thud ').changed).toBe(true);
    expect(s.effects[2].name).toBe('Big thud');
    expect(m.rename(s, 2, '   ').changed).toBe(false);
    expect(m.nudge(s, 2, -1).index).toBe(1);
    expect(s.effects.map((e) => e.name)).toEqual(['Jump', 'Big thud', 'Jump 2']);
    expect(m.nudge(s, 0, -1).changed).toBe(false);
    expect(m.remove(s, 1).changed).toBe(true);
    expect(s.effects.map((e) => e.name)).toEqual(['Jump', 'Jump 2']);
    valid(s);
  });

  it('can take out the last one: the list may be empty', () => {
    const s = song();
    m.add(s, { kind: 'jump' });
    m.remove(s, 0);
    expect(s.effects).toEqual([]);
    valid(s);
  });
});

describe('the kinds, Randomise and Change a little', () => {
  it('a kind put on the chosen effect keeps its name and number', () => {
    const s = song();
    m.add(s, { kind: 'jump', name: 'Mine' });
    const id = s.effects[0].id;
    expect(m.setKind(s, 0, 'explosion').changed).toBe(true);
    expect(s.effects[0].frames.length).toBe(30);
    expect([s.effects[0].id, s.effects[0].name]).toEqual([id, 'Mine']);
    valid(s);
  });

  it('Randomise gives a new effect for each seed and the same for the same seed', () => {
    const s = song();
    m.add(s, { kind: 'jump' });
    m.randomise(s, 0, 11); const a = JSON.stringify(s.effects[0].frames);
    m.randomise(s, 0, 12); const b = JSON.stringify(s.effects[0].frames);
    m.randomise(s, 0, 11);
    expect(JSON.stringify(s.effects[0].frames)).toBe(a);
    expect(a).not.toBe(b);
    valid(s);
  });

  it('Change a little moves a near effect, keeps it valid, and keeps the settings the sliders show', () => {
    const s = song();
    m.add(s, { kind: 'coin' });
    const before = JSON.stringify(s.effects[0].frames);
    m.mutate(s, 0, 3);
    expect(JSON.stringify(s.effects[0].frames)).not.toBe(before);
    expect(!!s.effects[0].shape).toBe(true);
    expect(Math.abs(s.effects[0].frames.length - 10)).toBeLessThanOrEqual(8);
    valid(s);
  });

  it('Change a little on an effect drawn by hand still works (its settings are read from the frames)', () => {
    const s = song();
    m.add(s, { kind: 'coin' });
    m.paint(s, 0, 'loud', 0, 3, 7);
    expect(s.effects[0].shape === undefined).toBe(true);
    expect(m.mutate(s, 0, 9).changed).toBe(true);
    valid(s);
  });
});

describe('the settings', () => {
  it('read back from frames: length, volumes, first note, slide and hiss ends', () => {
    const s = song();
    m.add(s, { kind: 'shot' });
    delete s.effects[0].shape;
    const sh = m.shapeOf(s.effects[0], 1773400);
    expect(sh.frames).toBe(8);
    expect([sh.tone, sh.hiss]).toEqual([true, true]);
    expect(sh.volume).toBe(15);
    expect(sh.end).toBe(0);
    expect(Math.abs(sh.pitch - 76)).toBeLessThanOrEqual(1);
    expect(sh.slide).toBeLessThan(-20);
    expect([sh.noise, sh.noiseEnd]).toEqual([2, 10]);
  });

  it('a setting changed makes the frames again, inside its range, and is a step only when it changes', () => {
    const s = song();
    m.add(s, { kind: 'jump' });
    expect(m.setShape(s, 0, 'frames', 20).changed).toBe(true);
    expect(s.effects[0].frames.length).toBe(20);
    expect(m.setShape(s, 0, 'frames', 20).changed).toBe(false);
    m.setShape(s, 0, 'frames', 9999);
    expect(s.effects[0].frames.length).toBe(250);
    m.setShape(s, 0, 'volume', 99);
    expect(s.effects[0].frames[0].volume).toBe(15);
    expect(m.setShape(s, 0, 'nothing', 1).changed).toBe(false);
    valid(s);
  });

  it('Note and Hiss switch, and never both off', () => {
    const s = song();
    m.add(s, { kind: 'jump' });
    expect(m.setShape(s, 0, 'tone', false)).toEqual({ changed: false, both: true });
    expect(m.setShape(s, 0, 'hiss', true).changed).toBe(true);
    expect(m.what(s.effects[0])).toBe('both');
    expect(m.setShape(s, 0, 'tone', false).changed).toBe(true);
    expect(m.what(s.effects[0])).toBe('hiss');
    valid(s);
  });

  it('a slider after a drawing reshapes the whole effect from the frames (the drawing is the starting point)', () => {
    const s = song();
    m.add(s, { kind: 'jump' });
    m.paint(s, 0, 'loud', 0, 11, 3);
    m.setShape(s, 0, 'frames', 6);
    expect(s.effects[0].frames.length).toBe(6);
    expect(s.effects[0].frames[0].volume).toBe(3);
    valid(s);
  });

  it('puts words under each Simple slider', () => {
    const sh = E.KINDS.shot;
    expect(m.valueText(sh, 'length')).toBe('0.16 s');
    expect(m.valueText(sh, 'start')).toBe('E5');
    expect(m.valueText(sh, 'slide')).toBe('down 24 notes');
    expect(m.valueText(Object.assign({}, sh, { slide: 1 }), 'slide')).toBe('up 1 note');
    expect(m.valueText(Object.assign({}, sh, { slide: 0 }), 'slide')).toBe('none');
    expect(m.valueText(sh, 'wobble')).toBe('none');
    expect(m.valueText(sh, 'hiss')).toBe('smooth');
    expect(m.valueText(Object.assign({}, sh, { noise: 2, noiseEnd: 28 }), 'hiss')).toBe('smooth to rough');
    expect(m.valueText(Object.assign({}, sh, { noise: 28, noiseEnd: 2 }), 'hiss')).toBe('rough to smooth');
    expect(m.valueText(sh, 'loud')).toBe('15, fades to 0');
    expect(m.valueText(Object.assign({}, sh, { end: 15 }), 'loud')).toBe('15, steady');
    expect(m.valueText(Object.assign({}, sh, { tone: true, hiss: false }), 'hiss')).toBe('none');
  });
});

describe('drawing a lane', () => {
  it('sets each frame dragged over, either way, inside the lane\'s range', () => {
    const s = song();
    m.add(s, { kind: 'jump' });
    expect(m.paint(s, 0, 'loud', 5, 2, 9).changed).toBe(true);
    expect(s.effects[0].frames.slice(2, 6).map((f) => f.volume)).toEqual([9, 9, 9, 9]);
    m.paint(s, 0, 'loud', 0, 0, 99);
    expect(s.effects[0].frames[0].volume).toBe(15);
    m.paint(s, 0, 'hiss', 0, 1, 40);
    expect(s.effects[0].frames[1].noise).toBe(31);
    valid(s);
  });

  it('draws a pitch by note or by period, and a straight line as a function of the frame', () => {
    const s = song();
    m.add(s, { kind: 'jump' });
    m.paint(s, 0, 'note', 0, 11, (n) => 60 + n);
    const notes = m.lanes(s.effects[0], 1773400).note.map(Math.round);
    expect(notes[0]).toBe(60);
    expect(notes[11]).toBe(71);
    m.paint(s, 0, 'tone', 3, 3, 500);
    expect(s.effects[0].frames[3].tone).toBe(500);
    valid(s);
  });

  it('does nothing and says so when nothing changes, and lets the settings go when something does', () => {
    const s = song();
    m.add(s, { kind: 'jump' });
    const v = s.effects[0].frames[2].volume;
    expect(m.paint(s, 0, 'loud', 2, 2, v).changed).toBe(false);
    expect(!!s.effects[0].shape).toBe(true);
    m.paint(s, 0, 'loud', 2, 2, v - 1);
    expect(s.effects[0].shape === undefined).toBe(true);
  });

  it('reads the three lanes of an effect a value a frame, null where there is none', () => {
    const s = song();
    m.add(s, { kind: 'explosion' });
    const l = m.lanes(s.effects[0], 1773400);
    expect(l.loud.length).toBe(30);
    expect(l.period.every((p) => p === null)).toBe(true);
    expect(l.hiss[0]).toBe(10);
    expect(l.hiss[29]).toBe(31);
  });
});

describe('the room each song gives', () => {
  function project(n) {
    const s = fixture('tones');
    s.effects = [];
    for (let i = 1; i < n; i++) core.addSubsong(s, { title: 'S' + i });
    return s;
  }
  it('has a strip of bars, the channel shares and the changes for each song, and the data sizes', () => {
    const p = project(2);
    const r = m.room(p, 0);
    expect(r.songs.length).toBe(2);
    r.songs.forEach((x) => {
      expect(x.bars.length).toBeGreaterThan(0);
      x.bars.forEach((b) => expect([0, 1, 2]).toContain(b.channel));
      expect(x.share.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(99);
      expect(x.share.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(101);
      expect(x.changes).toBeGreaterThanOrEqual(0);
    });
    expect(r.bytes.runs).toBeGreaterThan(0);
    expect(r.bytes.packed).toBeGreaterThan(0);
  });

  it('says the part that makes room in the Simple line, the Pro line has the shares and changes', () => {
    const mk = (parts) => ({ bars: parts.map((p) => ({ channel: 0, part: p })), share: [10, 70, 20], changes: 4 });
    expect(m.roomLine(mk(['chords', 'chords']))).toBe('The Chords make room, every bar');
    expect(m.roomLine(mk(['tune', 'tune']))).toBe('The Tune makes room, every bar');
    expect(m.roomLine(mk(['drums', 'drums', 'free', 'drums']))).toBe('The Drums make room, 3 bars · free, 1 bar');
    expect(m.roomLine(mk(['bass', 'free']))).toBe('The Bass makes room, 1 bar · free, 1 bar');
    expect(m.roomLine(mk(['free', 'free']))).toBe('free, 2 bars');
    expect(m.roomShort(mk(['chords', 'chords']))).toBe('Chords, every bar');
    expect(m.roomShort(mk(['drums', 'free', 'drums']))).toBe('Drums, 2 of 3 bars');
    expect(m.roomPro(mk(['chords']))).toBe('B 70% · C 20% · A 10% · 4 changes');
    expect(m.roomPro(Object.assign(mk([]), { share: [100, 0, 0], changes: 1 }))).toBe('A 100% · 1 change');
  });
});

describe('every word is an sfx.* id of help-text.md BV, filled, and Simple has no tracker words', () => {
  const values = { n: 3, nn: '02', s: '0.3', frames: 8, len: '0.2 s', what: 'x', from: 'G5', to: 'C3', a: 'x', b: 'y', part: 'Chords', bars: '2 bars', all: 9, runs: 4, packed: 9, c: 'B' };
  it('has each id filled in both views', () => {
    const ids = App.ui.stringIds('en').filter((id) => /^sfx\./.test(id));
    expect(ids.length).toBeGreaterThan(80);
    ids.forEach((id) => ['simple', 'pro'].forEach((v) => expect(t(id, values, v), id + ' ' + v).not.toMatch(/^\[|\{/)));
  });
  it('the Simple words have no tracker terms (frames, period, hex, noise, tone, volume)', () => {
    App.ui.stringIds('en').filter((id) => /^sfx\./.test(id) && !/-pro$|^sfx\.mutate$|^sfx\.what-pro|^sfx\.settings-pro|^sfx\.room-(title|sub)-pro|^sfx\.room-bytes|^sfx\.room\.changes/.test(id)).forEach((id) => {
      expect(t(id, values, 'simple'), id).not.toMatch(/\bframes?\b|\bperiod\b|\bhex\b|\bnoise\b|\btone\b|\bvolume\b/i);
    });
  });
});

describe('the hiss level and a drawn list of frames', () => {
  it('the hiss slider moves both ends together, kept inside 0 to 31', () => {
    const s = song();
    m.add(s, { kind: 'shot' });
    m.setShape(s, 0, 'noiseBoth', 8);
    expect([s.effects[0].shape.noise, s.effects[0].shape.noiseEnd]).toEqual([8, 16]);
    m.setShape(s, 0, 'noiseBoth', 31);
    expect([s.effects[0].shape.noise, s.effects[0].shape.noiseEnd]).toEqual([31, 31]);
    valid(s);
  });

  it('a list of frames is put in whole, the settings let go, and the same list is no change', () => {
    const s = song();
    m.add(s, { kind: 'hit' });
    const drawn = JSON.parse(JSON.stringify(s.effects[0].frames));
    drawn[0].volume = 3;
    expect(m.setFrames(s, 0, s.effects[0].frames).changed).toBe(false);
    expect(m.setFrames(s, 0, drawn).changed).toBe(true);
    expect(s.effects[0].frames[0].volume).toBe(3);
    expect(s.effects[0].shape === undefined).toBe(true);
    valid(s);
  });
});

describe('a run of frames: copy, cut, paste, duplicate, delete (EDT-026)', () => {
  const vols = (s) => s.effects[0].frames.map((f) => f.volume);
  const made = () => {
    const s = song();
    m.add(s, { kind: 'jump' });
    s.effects[0].frames.forEach((f, i) => { f.volume = i % 16; });
    return s;
  };
  it('copies a run as its own frames, whichever way round it is given', () => {
    const s = made();
    const got = m.framesOf(s, 0, 4, 2);
    expect(got.map((f) => f.volume)).toEqual([2, 3, 4]);
    got[0].volume = 15;
    expect(s.effects[0].frames[2].volume).toBe(2);
    expect(m.framesOf(s, 5, 0, 1)).toEqual([]);
  });
  it('takes a run out, the settings let go, and keeps at least one frame', () => {
    const s = made();
    const n = s.effects[0].frames.length;
    expect(m.cutFrames(s, 0, 1, 3)).toEqual({ changed: true, index: 0, at: 1 });
    expect(vols(s).slice(0, 3)).toEqual([0, 4, 5]);
    expect(s.effects[0].frames.length).toBe(n - 3);
    expect(s.effects[0].shape === undefined).toBe(true);
    valid(s);
    expect(m.cutFrames(s, 0, 0, s.effects[0].frames.length - 1)).toEqual({ changed: false, last: true });
    expect(m.cutFrames(s, 3, 0, 0).changed).toBe(false);
  });
  it('puts frames in at a place and says which run they now are', () => {
    const s = made();
    const add = [{ volume: 9 }, { volume: 8 }];
    expect(m.insertFrames(s, 0, 2, add)).toEqual({ changed: true, index: 0, from: 2, to: 3 });
    expect(vols(s).slice(0, 5)).toEqual([0, 1, 9, 8, 2]);
    add[0].volume = 1;
    expect(s.effects[0].frames[2].volume).toBe(9);
    expect(m.insertFrames(s, 0, 999, [{ volume: 7 }]).from).toBe(s.effects[0].frames.length - 1);
    valid(s);
    expect(m.insertFrames(s, 0, 0, []).changed).toBe(false);
  });
  it('does not grow an effect past the most frames an effect can hold', () => {
    const s = made();
    const most = core.effects.LIMITS.frames;
    const big = [];
    for (let i = 0; i < most; i++) big.push({ volume: 1 });
    expect(m.insertFrames(s, 0, 0, big)).toEqual({ changed: false, full: true });
  });
  it('duplicates a run straight after itself', () => {
    const s = made();
    expect(m.duplicateFrames(s, 0, 1, 2)).toEqual({ changed: true, index: 0, from: 3, to: 4 });
    expect(vols(s).slice(0, 6)).toEqual([0, 1, 2, 1, 2, 3]);
    valid(s);
  });
});

describe('Copy lane and Paste lane on the frames of an effect (interaction.md section 2, sound editors)', () => {
  const made = (kind) => {
    const s = song();
    m.add(s, { kind: kind || 'jump' });
    s.effects[0].frames.forEach((f, i) => { f.volume = i % 16; });
    return s;
  };
  it('copies the whole loudness lane as the editors\' loudness, a value a frame', () => {
    const s = made();
    const c = m.laneClip(s, 0, 'loud');
    expect(c.lane).toBe('volume');
    expect(c.from).toBe('sfx');
    expect(c.values).toEqual(s.effects[0].frames.map((f) => f.volume));
  });
  it('pastes a loudness lane from another effect frame by frame; a shorter effect keeps what fits', () => {
    const a = made();
    const c = m.laneClip(a, 0, 'loud');
    const b = song();
    m.add(b, { kind: 'jump' });
    b.effects[0].frames = b.effects[0].frames.slice(0, 3).map((f) => Object.assign({}, f, { volume: 15 }));
    expect(m.pasteLane(b, 0, 'loud', c)).toEqual({ changed: true, index: 0 });
    expect(b.effects[0].frames.map((f) => f.volume)).toEqual(c.values.slice(0, 3));
    expect(b.effects[0].frames.length).toBe(3);
    valid(b);
  });
  it('a longer effect keeps the rest of its own loudness', () => {
    const s = made();
    const n = s.effects[0].frames.length;
    const was = s.effects[0].frames.map((f) => f.volume);
    expect(m.pasteLane(s, 0, 'loud', { lane: 'volume', from: 'sfx', values: [15, 14] }).changed).toBe(true);
    expect(s.effects[0].frames.map((f) => f.volume)).toEqual([15, 14].concat(was.slice(2)));
    expect(s.effects[0].frames.length).toBe(n);
  });
  it('takes the loudness of the Draw view and of the Lanes view, which count it 0 to 15 a frame too', () => {
    const s = made();
    expect(m.pasteLane(s, 0, 'loud', { lane: 'volume', from: 'draw', values: [3, 4, 5] }).changed).toBe(true);
    expect(s.effects[0].frames.slice(0, 3).map((f) => f.volume)).toEqual([3, 4, 5]);
    expect(m.pasteLane(s, 0, 'loud', { lane: 'volume', from: 'lanes', values: [6, 7] }).changed).toBe(true);
    expect(s.effects[0].frames.slice(0, 2).map((f) => f.volume)).toEqual([6, 7]);
  });
  it('the pitch and hiss lanes go only between effects, as they count them', () => {
    const s = made();
    s.effects[0].frames.forEach((f, i) => { f.tone = 100 + i; f.noise = i % 32; });
    const pitch = m.laneClip(s, 0, 'note');
    const hiss = m.laneClip(s, 0, 'hiss');
    expect(pitch.lane).toBe('sfx-tone');
    expect(hiss.lane).toBe('sfx-hiss');
    const b = made();
    expect(m.pasteLane(b, 0, 'note', pitch).changed).toBe(true);
    expect(m.pasteLane(b, 0, 'hiss', hiss).changed).toBe(true);
    const n = Math.min(b.effects[0].frames.length, pitch.values.length);
    expect(b.effects[0].frames.slice(0, n).map((f) => f.tone)).toEqual(pitch.values.slice(0, n));
    expect(b.effects[0].frames.slice(0, n).map((f) => f.noise)).toEqual(hiss.values.slice(0, n));
    valid(b);
    // The Draw view's pitch counts differently: it does not paste here.
    expect(m.pasteLane(b, 0, 'note', { lane: 'pitch', from: 'draw', values: [1, 2] }).changed).toBe(false);
    // Nor does a lane into another lane.
    expect(m.pasteLane(b, 0, 'hiss', pitch).changed).toBe(false);
  });
  it('a frame with no tone or no hiss is copied as none and pasted as none', () => {
    const s = made();
    s.effects[0].frames.forEach((f, i) => { if (i % 2) delete f.noise; else f.noise = 5; });
    const c = m.laneClip(s, 0, 'hiss');
    expect(c.values[1]).toBe(null);
    const b = made();
    b.effects[0].frames.forEach((f) => { f.noise = 9; });
    m.pasteLane(b, 0, 'hiss', c);
    expect('noise' in b.effects[0].frames[1]).toBe(false);
    expect(b.effects[0].frames[0].noise).toBe(5);
    valid(b);
  });
  it('pasting what is there already changes nothing; a clipboard of another kind is refused', () => {
    const s = made();
    expect(m.pasteLane(s, 0, 'loud', m.laneClip(s, 0, 'loud')).changed).toBe(false);
    expect(m.pasteLane(s, 0, 'loud', null).changed).toBe(false);
    expect(m.pasteLane(s, 0, 'loud', { lane: 'volume', from: 'draw' }).changed).toBe(false);
    expect(m.pasteLane(s, 5, 'loud', { lane: 'volume', from: 'draw', values: [1] }).changed).toBe(false);
  });
});
