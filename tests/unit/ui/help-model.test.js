// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-016, UIX-017, UIX-018, UIX-020. Spec: docs/17-hover-help.md
// sections 2, 3, 5 and 6; help text A.1 for the card sentences.
// What a hover card says, worked out without a page.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/ui/strings-en.js');
load('src/ui/help/units.js');
load('src/ui/strings-help-en.js');
load('src/ui/help/registry-data.js');
load('src/ui/help/glossary-data.js');
const App = load('src/ui/help/help-model.js');
const help = App.ui.help;

describe('finding an entry', () => {
  it('gives the design words for a known id', () => {
    const e = help.entry('transport.play');
    expect(e.title).toBe('Play / Playing (Space)');
    expect(e.placeholder).toBe(false);
  });
  it('gives a stand-in, marked as one, for an id with no row', () => {
    const e = help.entry('no.such.id');
    expect(e.placeholder).toBe(true);
    expect(e.listed).toBe(false);
    expect(e.what.length > 0).toBe(true);
  });
  it('lists every stand-in by its placeholder id', () => {
    const ids = help.placeholderIds();
    expect(ids.every((id) => /^placeholder\.help\./.test(id))).toBe(true);
  });
});

describe('the Resume button card (help text AY)', () => {
  it('is a real card from the words of audio.resume, not a stand-in', () => {
    const e = help.entry('audio.resume');
    expect(e.placeholder).toBe(false);
    expect(e.title.length > 0).toBe(true);
    // The hover card has its own words in help text AY, apart from the button's own sentence.
    expect(e.what).toBe('Turns the sound back on after the browser paused it. Nothing in your song changes.');
  });
});

describe('an id the help text has no row for', () => {
  it('uses the title and help sentence the string table holds, when it has both', () => {
    load('src/ui/strings-export-en.js');
    const e = help.entry('export.rom-safe');
    expect(e.placeholder).toBe(false);
    expect(e.title).toBe('Player in read-only memory');
    expect(e.what).toBe('For a player kept in ROM, such as a cartridge, or a game that checks its own code. The player is a few bytes larger.');
  });
});

describe('real units (docs/17 section 3, help text A.1)', () => {
  it('frames: 4 frames on a 128K', () => {
    expect(help.valueLines('frames:4', '128k')).toEqual(['4 frames = 80 milliseconds (0.08 seconds), so 12.5 a second.']);
  });
  it('speed: each row lasts', () => {
    expect(help.valueLines('speed:6', '128k')).toEqual(["Each row lasts 6 frames = 120 milliseconds (0.12 seconds). That's 8.3 rows a second."]);
  });
  it('tempo: one beat every', () => {
    expect(help.valueLines('tempo:125', '128k')).toEqual(['125 beats a minute: one beat every 0.48 seconds.']);
  });
  it('tempo with its speeds: the Tempo readout and the Simple Tempo (help text transport.tempo, simple.tempo)', () => {
    const beat = help.valueLines('tempo:120', '128k')[0];
    // tempo-run: bpm, rows a beat, frame rate, then the speeds in turn.
    expect(help.valueLines('tempo-run:120,4,50.02,6,6,6,7', '128k')).toEqual([beat, 'Speeds 6, 6, 6, 7 at 50.02 Hz, 4 rows a beat.']);
    // tempo-pro: bpm, then the speeds in turn.
    expect(help.valueLines('tempo-pro:120,6,6,6,7', '128k')).toEqual([beat, 'In Pro view: speeds 6, 6, 6, 7.']);
    expect(help.valueLines('tempo-pro:125,6', '128k')).toEqual([help.valueLines('tempo:125', '128k')[0], 'In Pro view: speeds 6.']);
  });
  it('rate: how often the music is updated', () => {
    expect(help.valueLines('rate:50', '128k')).toEqual(['The music is updated 50 times a second, once every 20 milliseconds.']);
  });
  it('tone period: pitch and nearest note', () => {
    expect(help.valueLines('tone:4031', '128k')[0]).toBe('Period 4,031 plays 27.5 Hz, closest to A0, in tune.');
  });
  it('volume: level and a word', () => {
    expect(help.valueLines('volume:14', '128k')).toEqual(['Level 14 of 15: full.']);
    expect(help.valueLines('volume:0', '128k')).toEqual(['Level 0 of 15: silent.']);
    expect(help.valueLines('volume:7', '128k')).toEqual(['Level 7 of 15: medium.']);
  });
  it('noise period: a word for the sound', () => {
    expect(help.valueLines('noise:6', '128k')).toEqual(['Period 6: hiss.']);
    expect(help.valueLines('noise:2', '128k')).toEqual(['Period 2: high fizz.']);
    expect(help.valueLines('noise:30', '128k')).toEqual(['Period 30: low rumble.']);
  });
  it('size: a share of a 128K Spectrum memory', () => {
    expect(help.valueLines('size:6349', '128k')).toEqual(["6.2 KB (6,349 bytes), about 5% of a 128K Spectrum's memory."]);
  });
  it('says nothing for a value it does not know', () => {
    expect(help.valueLines('nonsense:1', '128k')).toEqual([]);
    expect(help.valueLines('', '128k')).toEqual([]);
  });
});

describe('machine note (only when it matters, over 1%)', () => {
  it('frames on a 128K name the Pentagon', () => {
    expect(help.machineNote('frames:4', '128k')).toBe('On a Pentagon: 82 milliseconds (0.08 seconds).');
  });
  it('frames on a Pentagon name the 128K', () => {
    expect(help.machineNote('frames:4', 'pentagon')).toBe('On a 128K: 80 milliseconds (0.08 seconds).');
  });
  it('a value that is the same on both has no note', () => {
    expect(help.machineNote('volume:14', '128k')).toBe('');
    expect(help.machineNote('tempo:125', '128k')).toBe('');
  });
});

describe('the glossary terms a card lists', () => {
  it('finds a term in the text, by its name or an alias', () => {
    const found = help.termsFor({ title: 'Speed', what: 'How many frames each row lasts.', terms: [] }).map((x) => x.term.toLowerCase());
    expect(found.indexOf('frame') !== -1 || found.indexOf('frames') !== -1).toBe(true);
    expect(found.indexOf('row') !== -1).toBe(true);
  });
  it('never takes the article "a" or a capital A for a channel letter', () => {
    const found = help.termsFor({ title: 'Ask where to save', what: 'Ask for a folder once. A save box opens for each file.', terms: [] }).map((x) => x.term.toLowerCase());
    expect(found.indexOf('channel')).toBe(-1);
  });
  it('still lists Channel where the row names it', () => {
    const found = help.termsFor({ title: 'X', what: 'Plain words.', terms: ['A'] }).map((x) => x.term.toLowerCase());
    expect(found.indexOf('channel') !== -1).toBe(true);
  });
  it('adds the terms the row names even if the text lacks them', () => {
    const found = help.termsFor({ title: 'X', what: 'Plain words.', terms: ['arpeggio'] }).map((x) => x.term.toLowerCase());
    expect(found.indexOf('arpeggio')).not.toBe(-1);
  });
  it('does not match inside a longer word', () => {
    const found = help.termsFor({ title: 'Samples', what: 'Rowing along the barn.', terms: [] }).map((x) => x.term.toLowerCase());
    expect(found.indexOf('row')).toBe(-1);
    expect(found.indexOf('bar')).toBe(-1);
  });
  it('gives each term its plain words once', () => {
    const list = help.termsFor({ title: 'Speed', what: 'A frame is a frame is a frame.', terms: ['frame'] });
    expect(list.filter((x) => x.term.toLowerCase() === 'frame').length).toBe(1);
    expect(list[0].plain.length > 0).toBe(true);
  });
});

describe('the whole card', () => {
  it('puts the live value in the title and drops marks it cannot fill', () => {
    expect(help.card('transport.speed', { spec: 'speed:6', values: { n: 6 }, machine: '128k' }).title).toBe('Speed · 6');
    const t = help.card('transport.position', { machine: '128k' }).title;
    expect(t.indexOf('{')).toBe(-1);
  });
  it('has the sentence, the real units, the machine note and the terms', () => {
    const c = help.card('transport.speed', { spec: 'speed:6', values: { n: 6 }, machine: '128k' });
    expect(c.what.length > 0).toBe(true);
    expect(c.lines[0]).toBe("Each row lasts 6 frames = 120 milliseconds (0.12 seconds). That's 8.3 rows a second.");
    expect(c.note).toBe('On a Pentagon: 123 milliseconds (0.12 seconds).');
    expect(c.terms.length > 0).toBe(true);
  });
  it('the short detail leaves out the terms and the note', () => {
    const c = help.card('transport.speed', { spec: 'speed:6', values: { n: 6 }, machine: '128k', detail: 'short' });
    expect(c.terms).toEqual([]);
    expect(c.note).toBe('');
    expect(c.lines.length).toBe(1);
  });
  it('the one-line version for a focused item is the title and the first sentence', () => {
    const c = help.card('transport.play', { machine: '128k' });
    expect(help.oneLine(c)).toBe(c.title + ': ' + c.what.split(/(?<=[.!?])\s/)[0]);
  });
  it('says each term for the Pro word on a Simple card, as the design asks', () => {
    const c = help.card('simple.tempo', { machine: '128k' });
    expect(c.terms.some((x) => /speed/i.test(x.term))).toBe(true);
  });
});

describe('the Keys box card (UIX-042, board desktop-194)', () => {
  it('the box and each choice show one card: what each choice does and the keyboards it covers', () => {
    ['keys.box', 'keys.try', 'keys.write', 'keys.record'].forEach((id) => {
      const c = help.card(id, { machine: '128k' });
      expect(c.title).toBe('Keys: what your keys do');
      expect(c.rows.map((r) => r.name)).toEqual(['Try out', 'Write', 'Record']);
      expect(c.rows[0].text).toBe('keys only sound, nothing is written.');
      expect(c.note).toBe('Works for the computer keys, the touch keyboard and a MIDI keyboard.');
      // Not the stand-in sentence: the board's words.
      expect(c.what).toBe('');
      expect(help.oneLine(c)).toBe('Keys: what your keys do');
    });
  });
  it('stays listed as a stand-in until the help text has its rows', () => {
    const e = help.entry('keys.write');
    expect(e.placeholder).toBe(true);
    expect(e.listed).toBe(true);
  });
});
