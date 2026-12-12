// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NOT-010. Drum rolls inside a step in MusicXML: a roll's quick hits
// are written as notes inside the step (2 and 4 as the next two smaller
// values, 3 as a triplet of them), on divisions fine enough to hold
// them, so the score plays each hit where the app plays it. A song with no
// roll is written as before.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
global.DOMParser = require('../../helpers/xml.js').DOMParser;
load('src/allocator/planner.js');
load('src/optimise/index.js');
load('src/optimise/range-tuning.js');
load('src/engine/render.js');
load('src/optimise/balance.js');
load('src/conversion/index.js');
load('src/conversion/midi-song.js');
load('src/ui/strings.js');
load('src/ui/strings-write-en.js');
load('src/ui/strings-midi-en.js');
load('src/ui/strings-musicxml-en.js');
load('src/formats/zip.js');
load('src/presets/part-sounds.js');
const App = load('src/formats/musicxml.js');
const F = App.formats;
const core = App.core;

function song(drums) {
  const s = core.createSong({ target: { machine: 'ZX128' }, rows: 16, speed: 6, title: 'Rolls' });
  s.patterns[0].parts = { drums };
  return s;
}
const notesOf = (text) => text.split('\n').filter((l) => l.includes('<note') && !l.includes('<rest'));
const duration = (l) => Number(l.match(/<duration>(\d+)<\/duration>/)[1]);

describe('MusicXML: a drum roll is written as its quick hits', () => {
  it('a song without a roll keeps its divisions (4 to the quarter at 4 steps a beat)', () => {
    const text = F.writeMusicXML(song([{ row: 0, drum: 'snare' }])).text;
    expect(text).toContain('<divisions>4</divisions>');
  });

  it('rolls of 2, 3 and 4: divisions to hold them all, each roll\'s notes filling its one step', () => {
    const text = F.writeMusicXML(song([
      { row: 0, drum: 'snare', roll: 2 }, { row: 4, drum: 'snare', roll: 3 }, { row: 8, drum: 'snare', roll: 4 },
    ])).text;
    // 4 to the quarter, 12 times finer: a step is 12.
    expect(text).toContain('<divisions>48</divisions>');
    const notes = notesOf(text);
    expect(notes.length).toBe(2 + 3 + 4);
    expect(notes.map(duration)).toEqual([6, 6, 4, 4, 4, 3, 3, 3, 3]);
    expect(notes.slice(0, 2).every((l) => l.includes('<type>32nd</type>') && !l.includes('time-modification'))).toBe(true);
    expect(notes.slice(2, 5).every((l) => l.includes('<type>32nd</type>') && l.includes('<actual-notes>3</actual-notes><normal-notes>2</normal-notes>'))).toBe(true);
    expect(notes.slice(5, 9).every((l) => l.includes('<type>64th</type>') && !l.includes('time-modification'))).toBe(true);
    expect(text).not.toContain('<actual-notes>6</actual-notes>');
    // The bar adds up: every voice's notes and rests fill 16 steps of 12.
    const bar = text.split('<measure number="1">')[1].split('</measure>')[0];
    const first = bar.split('<backup>')[0];
    const sum = first.split('\n').filter((l) => l.includes('<note')).reduce((n, l) => n + duration(l), 0);
    expect(sum).toBe(16 * 12);
  });

  it('a roll keeps its level, and two drums rolled together are one chord at each quick hit', () => {
    const text = F.writeMusicXML(song([{ row: 0, drum: 'snare', roll: 2, level: 3 }, { row: 0, drum: 'kick', roll: 2 }])).text;
    const notes = notesOf(text);
    expect(notes.length).toBe(4);
    expect(notes.filter((l) => l.includes('<chord/>')).length).toBe(2);
    expect(notes.filter((l) => l.includes('dynamics=')).length).toBe(2);
  });

  it('the score reads back with each roll as written', () => {
    const drums = [{ row: 0, drum: 'kick' }, { row: 2, drum: 'hat', roll: 2 }, { row: 4, drum: 'snare', roll: 3 }, { row: 8, drum: 'kick', roll: 4 },
      { row: 12, drum: 'snare', roll: 2 }, { row: 14, drum: 'hat' }];
    const r = F.importMusicXML(F.exportMusicXML(song(drums)).bytes);
    expect(r.ok).toBe(true);
    const back = r.song.patterns[0].parts.drums.map((h) => h.row + ' ' + h.drum + (h.roll ? ' x' + h.roll : ''));
    expect(back).toEqual(['0 kick', '2 hat x2', '4 snare x3', '8 kick x4', '12 snare x2', '14 hat']);
    expect(core.validateSong(r.song).ok).toBe(true);
  });

});
