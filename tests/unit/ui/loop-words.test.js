// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-014, NFR-007. Spec: docs/design/import-export.md section 11 point 1;
// help text BH. The line over the tablet's loop ruler names the loop's places:
// "bar b step s" in the block on screen, the start or end of another block by
// its name, and with two or more blocks of one name which one it is, counted by
// order in the song ("the end of the second Chorus"). The words are the final
// ones of section BH.
'use strict';
const fs = require('fs');
const path = require('path');
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/loop-places.js');
const lp = App.ui.loopPlaces;
const { createSong } = App.core;

// Blocks named in the order given, each of `rows` rows (pattern per distinct name).
function songOf(names, rows) {
  const s = createSong({ rows: rows || 32 });
  const distinct = [...new Set(names)];
  for (let i = 1; i < distinct.length; i++) s.patterns.push(JSON.parse(JSON.stringify(s.patterns[0])));
  distinct.forEach((n, i) => { s.patterns[i].name = n; });
  s.positions = names.map((n) => distinct.indexOf(n));
  s.loopPosition = 0;
  return s;
}

describe('help text BH: the final words', () => {
  const lines = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'docs', 'design', 'help-text.md'), 'utf8').split(/\r?\n/);
  const rows = {};
  let on = false;
  for (const l of lines) {
    if (/^## BH\./.test(l)) { on = true; continue; }
    if (!on) continue;
    if (/^## /.test(l)) break;
    const m = /^\| `([^`]+)` \| "([^"]*)"/.exec(l);
    if (m) rows[m[1]] = l;
  }
  it('every single-phrase id of BH carries its words', () => {
    for (const id of ['loop.button', 'loop.button.title', 'loop.done', 'loop.line', 'loop.place.step', 'loop.place.blockEnd', 'loop.place.blockEndNth',
      'loop.place.blockStart', 'loop.place.blockStartNth', 'loop.hint', 'loop.ruler.bar', 'loop.handle.endElsewhere', 'loop.handle.startElsewhere',
      'loop.handle.startElsewhere.right', 'loop.handle.endElsewhere.left', 'loop.place.stepIn', 'loop.place.stepInNth', 'loop.here.start', 'loop.here.end']) {
      expect(rows[id] !== undefined).toBe(true);
      expect(App.ui.t(id)).toBe(/^\| `[^`]+` \| "([^"]*)"/.exec(rows[id])[1]);
    }
  });
  it('the handles carry their word, their name for screen readers and their title', () => {
    expect(App.ui.t('loop.handle.start')).toBe('Start');
    expect(App.ui.t('loop.handle.start.name')).toBe('Loop starts');
    expect(App.ui.t('loop.handle.start.title')).toBe('Loop starts: drag along the steps');
    expect(App.ui.t('loop.handle.end')).toBe('End');
    expect(App.ui.t('loop.handle.end.name')).toBe('Loop ends');
    expect(App.ui.t('loop.handle.end.title')).toBe('Loop ends: drag along the steps');
  });
  it('the cursor-row items of the Pro bar\'s More carry their titles', () => {
    expect(App.ui.t('loop.here.start.title')).toBe('Set the loop to start at the cursor row');
    expect(App.ui.t('loop.here.end.title')).toBe('Set the loop to end after the cursor row');
  });
  it('the order words: first to tenth, then 11th, 12th, 13th, 21st, 22nd, 23rd', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(lp.nth)).toEqual(['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth']);
    expect([11, 12, 13, 21, 22, 23, 101, 111].map(lp.nth)).toEqual(['11th', '12th', '13th', '21st', '22nd', '23rd', '101st', '111th']);
  });
});

describe('the loop line on a tablet', () => {
  it('a new song: from bar 1 step 1 of the block on screen to the end of the last block', () => {
    const s = songOf(['Verse 1', 'Chorus']);
    expect(lp.line(s, 0, 16)).toBe('Loop: bar 1 step 1 to the end of Chorus');
  });
  it('places in the block on screen are bar and step, the last step played for the end', () => {
    const s = songOf(['Verse 1', 'Chorus']);
    s.loopRow = 20;
    s.loopEnd = { position: 0, row: 28 };
    expect(lp.line(s, 0, 16)).toBe('Loop: bar 2 step 5 to bar 2 step 12');
  });
  it('the end of another block named; seen from the end block, the start is named', () => {
    const s = songOf(['Verse 1', 'Chorus', 'Bridge']);
    s.loopRow = 20;
    s.loopEnd = { position: 1, row: null };
    expect(lp.line(s, 0, 16)).toBe('Loop: bar 2 step 5 to the end of Chorus');
    s.loopRow = 0;
    expect(lp.line(s, 1, 16)).toBe('Loop: the start of Verse 1 to bar 2 step 16');
  });
  it('two blocks of one name: which one, by order in the song', () => {
    const s = songOf(['Verse 1', 'Chorus', 'Bridge', 'Chorus']);
    expect(lp.line(s, 0, 16)).toBe('Loop: bar 1 step 1 to the end of the second Chorus');
    s.loopEnd = { position: 1, row: null };
    expect(lp.line(s, 0, 16)).toBe('Loop: bar 1 step 1 to the end of the first Chorus');
    s.loopPosition = 3;
    delete s.loopEnd;
    expect(lp.line(s, 0, 16)).toBe('Loop: the start of the second Chorus to the end of the second Chorus');
  });
  it('a block played twice in a row is one block: its end is after the second time', () => {
    const s = songOf(['Verse 1', 'Chorus', 'Chorus']);
    expect(lp.blockOf(s, 2).count).toBe(2);
    expect(lp.line(s, 0, 16)).toBe('Loop: bar 1 step 1 to the end of Chorus');
  });
  it('a block with no name is "Block n"', () => {
    const s = songOf(['Verse 1', 'B']);
    delete s.patterns[1].name;
    expect(lp.line(s, 0, 16)).toBe('Loop: bar 1 step 1 to the end of Block 2');
  });
});

describe('a place inside another block, away from its edges', () => {
  it('names the block, counting bars in that block', () => {
    const s = songOf(['Verse 1', 'Chorus', 'Bridge']);
    s.loopPosition = 1;
    s.loopRow = 20;
    s.loopEnd = { position: 2, row: 12 };
    expect(lp.line(s, 0, 16)).toBe('Loop: bar 2 step 5 of Chorus to bar 1 step 12 of Bridge');
  });
  it('with two blocks of one name, says which', () => {
    const s = songOf(['Verse 1', 'Chorus', 'Bridge', 'Chorus']);
    s.loopPosition = 3;
    s.loopRow = 4;
    expect(lp.line(s, 0, 16)).toBe('Loop: bar 1 step 5 of the second Chorus to the end of the second Chorus');
  });
  it('a block played twice in a row counts its bars on from the first time', () => {
    const s = songOf(['Verse 1', 'Chorus', 'Chorus']);
    s.loopEnd = { position: 2, row: 8 };
    expect(lp.line(s, 0, 16)).toBe('Loop: bar 1 step 1 to bar 3 step 8 of Chorus');
  });
});

describe('the title of a handle whose place is in another block', () => {
  const s = songOf(['Verse 1', 'Chorus']);
  it('Start at the left edge says drag right; at the right edge, drag left', () => {
    expect(lp.handleTitle(s, 'start', { position: 1, row: 0 }, 'left')).toBe('Loop starts in Chorus: drag it right to start the loop in this bar');
    expect(lp.handleTitle(s, 'start', { position: 1, row: 0 }, 'right')).toBe('Loop starts in Chorus: drag it left to start the loop in this bar');
  });
  it('End at the right edge says drag left; at the left edge, drag right', () => {
    expect(lp.handleTitle(s, 'end', { position: 0, row: 32 }, 'right')).toBe('Loop ends in Verse 1: drag it left to end the loop in this bar');
    expect(lp.handleTitle(s, 'end', { position: 0, row: 32 }, 'left')).toBe('Loop ends in Verse 1: drag it right to end the loop in this bar');
  });
  it('inside the bar on screen: the plain title', () => {
    expect(lp.handleTitle(s, 'start', { position: 0, row: 0 }, 'inside')).toBe('Loop starts: drag along the steps');
    expect(lp.handleTitle(s, 'end', { position: 0, row: 32 }, 'inside')).toBe('Loop ends: drag along the steps');
  });
});

describe('rows across the song', () => {
  it('rowsBefore and placeAt agree', () => {
    const s = songOf(['A', 'B', 'C'], 16);
    expect(lp.rowsBefore(s, 2)).toBe(32);
    expect(lp.placeAt(s, 33)).toEqual({ position: 2, row: 1 });
    expect(lp.placeAt(s, 48)).toBe(null);
    expect(lp.placeAt(s, -1)).toBe(null);
  });
});
