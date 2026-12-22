// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-001, BGN-003, EDT-001, NFR-007, NFR-008. The Song stage's
// workings without a page (docs/design/simple-build-plan.md slice 6, board
// desktop-21, docs/design/simple-mode.md 2.3, help text N.5): the row of
// named blocks read from the song order, a block played several times in a
// row being one block that "plays twice"; moving a block, pulling its edge
// to play it more or fewer times, copying it, adding one, taking one out;
// which parts play in each block; where the song repeats from; and the
// summary line. Every change keeps the song valid and the place the song
// repeats from with its block.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/song-model.js');
const m = App.ui.songModel;
const { createSong, validateSong } = App.core;
const t = App.ui.t;

// A song of named blocks in the order given by `order` (letters naming
// patterns: A is pattern 0), repeating from position `loop`.
function songOf(order, loop) {
  const s = createSong({ rows: 16 });
  const names = ['Intro', 'Verse 1', 'Chorus', 'Verse 2', 'Outro'];
  const count = Math.max.apply(null, order.split('').map((c) => c.charCodeAt(0) - 65)) + 1;
  for (let i = 1; i < count; i++) s.patterns.push(JSON.parse(JSON.stringify(s.patterns[0])));
  s.patterns.forEach((p, i) => { p.name = names[i]; });
  s.positions = order.split('').map((c) => c.charCodeAt(0) - 65);
  s.loopPosition = loop || 0;
  return s;
}
const order = (s) => s.positions.map((p) => String.fromCharCode(65 + p)).join('');
const valid = (s) => expect(validateSong(s).errors).toEqual([]);

describe('the Song stage loads on first use', () => {
  it('its files are a group of their own, none of them a start-up file, style sheet last', () => {
    const group = App.files.onDemand.song;
    for (const f of ['src/ui/strings-song-en.js', 'src/ui/song-model.js', 'src/ui/song-stage.js', 'src/ui/song-stage.css']) {
      expect(group, f).toContain(f);
      expect(App.files.start, f).not.toContain(f);
    }
    expect(group.indexOf('src/ui/strings-song-en.js')).toBeLessThan(group.indexOf('src/ui/song-stage.js'));
    expect(group[group.length - 1]).toBe('src/ui/song-stage.css');
  });
});

describe('the row of blocks', () => {
  it('is the song order with a block played several times in a row read as one block', () => {
    const s = songOf('ABBCCDCCE', 1);
    const blocks = m.blocks(s);
    expect(blocks.map((b) => [b.pattern, b.start, b.count])).toEqual([[0, 0, 1], [1, 1, 2], [2, 3, 2], [3, 5, 1], [2, 6, 2], [4, 8, 1]]);
    expect(blocks.map((b) => b.name)).toEqual(['Intro', 'Verse 1', 'Chorus', 'Verse 2', 'Chorus', 'Outro']);
  });

  it('names a block with no name "Block n", counting patterns from 1 (simple-build-plan.md 5)', () => {
    const s = songOf('AB');
    delete s.patterns[1].name;
    expect(m.blocks(s)[1].name).toBe(null);
    expect(m.blockName(s, m.blocks(s)[1])).toBe('Block 2');
    expect(m.blockName(s, m.blocks(s)[0])).toBe('Intro');
  });

  it('says how many times a block plays in the words of help text N.5', () => {
    expect(m.playsWords(1)).toBe('plays once');
    expect(m.playsWords(2)).toBe('plays twice');
    expect(m.playsWords(5)).toBe('plays 5 times');
  });

  it('finds the block a position is in', () => {
    const s = songOf('ABBC');
    expect([0, 1, 2, 3].map((p) => m.blockAt(s, p))).toEqual([0, 1, 1, 2]);
  });
});

describe('moving a block (drag to reorder)', () => {
  it('moves the whole block, every time it plays, and is one change', () => {
    const s = songOf('ABBCD');
    expect(m.move(s, 1, 3)).toBe(true);
    expect(order(s)).toBe('ACDBB');
    expect(m.move(s, 3, 0)).toBe(true);
    expect(order(s)).toBe('BBACD');
    valid(s);
  });

  it('to where it already is changes nothing', () => {
    const s = songOf('ABC');
    expect(m.move(s, 1, 1)).toBe(false);
    expect(m.move(s, 1, 9)).toBe(false);
    expect(order(s)).toBe('ABC');
  });

  // A drag moves the block dragged and changes nothing else (D0k, 5 December 2026): two blocks of the
  // same pattern that end up side by side stay two blocks, each playing as often as it did. (Until then
  // they joined into one block that played twice, which read as the drag making new blocks.)
  it('keeps two blocks of the same pattern that end up side by side as two blocks', () => {
    const s = songOf('ABAC');
    m.move(s, 1, 3);
    expect(order(s)).toBe('AACB');
    expect(m.blocks(s).map((b) => [b.pattern, b.start, b.count])).toEqual([[0, 0, 1], [0, 1, 1], [2, 2, 1], [1, 3, 1]]);
    valid(s);
  });

  it('keeps the two blocks on either side of a block moved away as two blocks', () => {
    const s = songOf('ABAAC');      // Intro, Verse 1, Intro twice, Chorus
    m.move(s, 1, 3);
    expect(order(s)).toBe('AAACB');
    expect(m.blocks(s).map((b) => b.count)).toEqual([1, 2, 1, 1]);
    valid(s);
  });

  it('a block that met another of its pattern still moves alone, and moves back to where it was', () => {
    const s = songOf('ABAC');
    m.move(s, 1, 3);                // A A C B
    expect(m.move(s, 1, 2)).toBe(true);
    expect(order(s)).toBe('ACAB');
    expect(m.blocks(s).map((b) => b.count)).toEqual([1, 1, 1, 1]);
    m.move(s, 3, 1);                // A B C A
    m.move(s, 3, 2);                // A B A C
    expect(order(s)).toBe('ABAC');
    expect(s.blockStarts || []).toEqual([]);
    valid(s);
  });

  it('pulling the edge of one of two neighbours of one pattern plays that one more, not the other', () => {
    const s = songOf('ABAC');
    m.move(s, 1, 3);                // A | A | C | B
    m.setPlays(s, 1, 3);
    expect(order(s)).toBe('AAAACB');
    expect(m.blocks(s).map((b) => b.count)).toEqual([1, 3, 1, 1]);
    valid(s);
  });

  it('reads the blocks the same after a save and open (the song as text), and ignores a mark that no longer splits anything', () => {
    const s = songOf('ABAC');
    m.move(s, 1, 3);
    const back = JSON.parse(JSON.stringify(s));
    expect(m.blocks(back).map((b) => b.count)).toEqual([1, 1, 1, 1]);
    back.blockStarts = back.blockStarts.concat([2, 40]);   // C starts a block anyway; 40 is past the end
    expect(m.blocks(back).map((b) => b.count)).toEqual([1, 1, 1, 1]);
    valid(back);
    back.blockStarts = ['x'];
    expect(validateSong(back).errors.length).toBeGreaterThan(0);
  });

  it('the song repeats from the same block after it moves', () => {
    const s = songOf('ABBCD', 3);   // repeats from C
    m.move(s, 2, 0);
    expect(order(s)).toBe('CABBD');
    expect(s.loopPosition).toBe(0);
    m.move(s, 1, 3);                 // A moves to the end
    expect(order(s)).toBe('CBBDA');
    expect(s.loopPosition).toBe(0);
    m.move(s, 0, 3);                 // C, repeated from, moves to the end
    expect(order(s)).toBe('BBDAC');
    expect(s.loopPosition).toBe(4);
    valid(s);
  });
});

describe('pulling the edge (plays more or fewer times)', () => {
  it('sets how many times a block plays in a row, at least once', () => {
    const s = songOf('ABC');
    expect(m.setPlays(s, 1, 3)).toBe(true);
    expect(order(s)).toBe('ABBBC');
    expect(m.setPlays(s, 1, 1)).toBe(true);
    expect(order(s)).toBe('ABC');
    expect(m.setPlays(s, 1, 0)).toBe(false);
    expect(m.setPlays(s, 1, 1)).toBe(false);
    valid(s);
  });

  it('keeps the place the song repeats from in its block', () => {
    const s = songOf('ABBC', 3);    // repeats from C
    m.setPlays(s, 1, 4);
    expect(order(s)).toBe('ABBBBC');
    expect(s.loopPosition).toBe(5);
    const r = songOf('ABBBC', 3);   // repeats from B's third time
    m.setPlays(r, 1, 1);
    expect(order(r)).toBe('ABC');
    expect(s.positions[s.loopPosition]).toBe(2);
    expect(r.loopPosition).toBe(1);
  });

  it('stops at the most positions a song order holds (PT3: 255, pt3-spec.md section 10)', () => {
    const s = songOf('AB');
    expect(m.MOST_POSITIONS).toBe(App.core.PT3_LIMITS.positions);
    expect(m.mostPlays(s, 1)).toBe(254);
    m.setPlays(s, 1, 1000);
    expect(s.positions.length).toBe(255);
    valid(s);
  });
});

describe('Copy block and Add a block', () => {
  it('Copy block puts a copy that can be changed separately straight after the block, played once, and names it', () => {
    const s = songOf('ABBC');
    s.patterns[1].parts = { tune: [{ row: 0, length: 4, note: 60 }] };
    s.patterns[1].chords = [{ bar: 0, root: 9, quality: 'minor' }];
    const at = m.copy(s, 1, 'Verse 1 copy');
    expect(at).toBe(2);
    expect(order(s)).toBe('ABBDC');
    const copy = s.patterns[3];
    expect(copy.name).toBe('Verse 1 copy');
    expect(copy.parts).toEqual(s.patterns[1].parts);
    expect(copy.chords).toEqual(s.patterns[1].chords);
    copy.parts.tune[0].note = 62;
    expect(s.patterns[1].parts.tune[0].note).toBe(60);
    valid(s);
  });

  it('Add a block adds a new empty block at the end, as long as the last one, played once', () => {
    const s = songOf('ABC');
    s.patterns[2].rows = 32;
    s.patterns[2].channels = App.core.songChips.cellsFrom(App.core.positionCells(s.patterns[2]).map(() => new Array(32).fill(null)));
    s.patterns[2].parts = { bass: [{ row: 0, length: 2, note: 40 }] };
    const at = m.add(s);
    expect(at).toBe(3);
    expect(order(s)).toBe('ABCD');
    const p = s.patterns[3];
    expect(p.rows).toBe(32);
    expect(App.core.positionCells(p).length).toBe(App.core.positionCells(s.patterns[0]).length);
    expect(App.core.positionCells(p).every((ch) => ch.length === 32 && ch.every((c) => c === null))).toBe(true);
    expect(p.parts).toBe(undefined);
    expect(p.name).toBe(undefined);
    valid(s);
  });

  it('neither adds past the most positions', () => {
    const s = songOf('A');
    m.setPlays(s, 0, 255);
    expect(m.add(s)).toBe(-1);
    expect(m.copy(s, 0, 'x')).toBe(-1);
    expect(s.positions.length).toBe(255);
  });
});

describe('taking a block out', () => {
  it('takes out every time it plays; a pattern no longer used goes, the rest renumbered', () => {
    const s = songOf('ABBCD', 4);   // repeats from D
    expect(m.remove(s, 1)).toBe(true);
    expect(s.patterns.map((p) => p.name)).toEqual(['Intro', 'Chorus', 'Verse 2']);
    expect(order(s)).toBe('ABC');
    expect(s.loopPosition).toBe(2);
    valid(s);
  });

  it('an unnamed block keeps the name it showed when another block is taken out (the number does not move)', () => {
    const s = songOf('ABC');
    s.patterns[2].name = '';
    const shown = m.blocks(s).map((b) => m.blockName(s, b));
    expect(shown[2]).toBe(t('simple.block-default', { n: 3 }));
    m.remove(s, 1);
    expect(m.blocks(s).map((b) => m.blockName(s, b))).toEqual([shown[0], shown[2]]);
    // A copy made after still reads as its own name, and the block keeps its.
    const c = m.copy(s, 1, t('song.copy-name', { block: m.blockName(s, m.blocks(s)[1]) }));
    expect(c).toBe(2);
    expect(m.blockName(s, m.blocks(s)[1])).toBe(shown[2]);
    valid(s);
  });

  it('keeps the two blocks either side of the one taken out as two blocks', () => {
    const s = songOf('ABAC');
    expect(m.remove(s, 1)).toBe(true);
    expect(order(s)).toBe('AAB');
    expect(m.blocks(s).map((b) => b.count)).toEqual([1, 1, 1]);
    valid(s);
  });

  it('keeps a pattern still used by another block', () => {
    const s = songOf('ABAC');
    m.remove(s, 2);
    expect(order(s)).toBe('ABC');
    expect(s.patterns.length).toBe(3);
  });

  it('the song repeats from the start when its block is taken out; the last block stays', () => {
    const s = songOf('ABC', 1);
    m.remove(s, 1);
    expect(s.loopPosition).toBe(0);
    const one = songOf('AA');
    expect(m.remove(one, 0)).toBe(false);
    expect(order(one)).toBe('AA');
  });
});

describe('taking a block out: one core rule (core.dropBlock, NFR-011)', () => {
  // A block the planner copied for the positions it plays differently names the
  // block it copies (labels.copyOf, FMT-034); taking blocks out keeps the marks right.
  const marked = (order, copies) => {
    const s = songOf(order);
    Object.keys(copies).forEach((c) => { s.patterns[c].labels = { cells: {}, notes: {}, copyOf: copies[c] }; });
    return s;
  };
  const marks = (s) => s.patterns.map((p) => (p.labels && p.labels.copyOf !== undefined ? p.labels.copyOf : null));
  it('the Song stage takes a pattern out through the core rule, so a copy after it still names its block', () => {
    const s = marked('ABCD', { 3: 0 });
    expect(m.remove(s, 1)).toBe(true);
    expect(order(s)).toBe('ABC');
    expect(marks(s)).toEqual([null, null, 0]);
    valid(s);
  });
  it('a copy before the block taken out keeps its mark, and a copy of a later block moves down with it', () => {
    const s = marked('ABCD', { 1: 0, 3: 2 });
    m.remove(s, 0);
    // Pattern 0 is gone: its copy becomes a block of its own; pattern 2's copy now names pattern 1.
    expect(marks(s)).toEqual([null, null, 1]);
    valid(s);
  });
  it('when the copied block goes, its first copy takes its place and the other copies name that one', () => {
    const s = marked('ABCD', { 2: 0, 3: 0 });
    m.remove(s, 0);
    expect(marks(s)).toEqual([null, null, 1]);
    valid(s);
  });
  it('the core rule alone: the order and the marks after the block move down one', () => {
    const s = marked('ABCD', { 3: 1 });
    s.positions = [0, 1, 3, 3];
    App.core.dropBlock(s, 2);
    expect(s.positions).toEqual([0, 1, 2, 2]);
    expect(marks(s)).toEqual([null, null, 1]);
  });
});

describe('Repeats from', () => {
  it('is the block the song goes back to, set to the start of a block', () => {
    const s = songOf('ABBC', 2);
    expect(m.repeatsFrom(s)).toBe(1);
    expect(m.setRepeatsFrom(s, 2)).toBe(true);
    expect(s.loopPosition).toBe(3);
    expect(m.setRepeatsFrom(s, 2)).toBe(false);
    expect(m.setRepeatsFrom(s, 0)).toBe(true);
    expect(s.loopPosition).toBe(0);
  });
});

describe('sections follow the blocks', () => {
  it('a section still in one piece is kept with its new positions; one broken apart is let go', () => {
    const s = songOf('ABCD');
    s.sections = [{ name: 'first', from: 0, to: 1 }, { name: 'last', from: 2, to: 3 }];
    m.move(s, 3, 0);                // D A B C
    expect(s.sections).toEqual([{ name: 'first', from: 1, to: 2 }]);
    valid(s);
    const r = songOf('ABC');
    r.sections = [{ name: 'all', from: 0, to: 2 }];
    m.setPlays(r, 1, 3);            // A B B B C
    expect(r.sections).toEqual([{ name: 'all', from: 0, to: 4 }]);
  });
});

describe('the parts across the song', () => {
  it('a part plays in a block when the block has a note or a hit of it', () => {
    const s = songOf('AB');
    s.patterns[0].parts = { tune: [{ row: 0, length: 2, note: 60 }], drums: [], bass: [{ row: 4, length: 2, note: 40 }] };
    s.patterns[1].parts = { drums: [{ row: 0, drum: 'kick' }] };
    expect(['tune', 'chords', 'bass', 'drums'].map((p) => m.partPlays(s, 0, p))).toEqual([true, false, true, false]);
    expect(['tune', 'chords', 'bass', 'drums'].map((p) => m.partPlays(s, 1, p))).toEqual([false, false, false, true]);
  });

  it('names each part with its sound: the one chosen, the part\'s own, or the kit', () => {
    const s = songOf('A');
    expect(m.partSound(s, 'tune')).toBe(App.core.partSoundOf(s, 'tune').name);
    expect(m.partSound(s, 'drums')).toBe(App.core.kitOf(s).name);
  });
});

describe('the summary line (help text N.5, simple.song-summary)', () => {
  it('counts the blocks, gives how long the song plays and where it repeats from', () => {
    const s = songOf('ABBCDCCE', 1);
    const line = m.summary(s);
    const seconds = App.core.playingSeconds(s);
    expect(line).toBe(t('simple.song-summary', { n: 6, length: App.ui.songLength(seconds), block: 'Verse 1' }));
    expect(line).toMatch(/^6 blocks · .+ · repeats from Verse 1$/);
  });

  it('says "1 block" for a song of one block', () => {
    expect(m.summary(songOf('AA'))).toMatch(/^1 block · .+ · repeats from Intro$/);
  });

  it('gives the length as minutes and seconds for the This song panel', () => {
    expect(m.clock(161)).toBe('2:41');
    expect(m.clock(5.4)).toBe('0:05');
    expect(m.clock(59.6)).toBe('1:00');
  });
});

// An imported song's blocks are numbered in the order they are first played (Block 1 is the
// first heard), not from the pattern number, so the Timeline's roll header and its tracks agree
// with where the song is. A song made in the app keeps "Block n" from the pattern.
describe('an imported song names its blocks in the order they are first played', () => {
  function imported(orderText) {
    const s = songOf(orderText);
    s.patterns.forEach((p) => { delete p.name; });
    s.importReport = { file: 'tune.pt3', format: 'PT3', lines: [] };
    return s;
  }

  it('Block 1 is the block heard first, whatever its pattern number', () => {
    const s = imported('DADBA');   // patterns 3, 0, 3, 1, 0; pattern 2 never plays
    expect(App.core.blockNumber(s, 3)).toBe(1);
    expect(App.core.blockNumber(s, 0)).toBe(2);
    expect(App.core.blockNumber(s, 1)).toBe(3);
    expect(App.core.blockNumber(s, 2)).toBe(4);   // not played: after the played ones
    expect(m.blocks(s).map((b) => m.blockName(s, b))).toEqual(['Block 1', 'Block 2', 'Block 1', 'Block 3', 'Block 2']);
    expect(App.ui.simpleModel.where(s, 0, 0).number).toBe(1);
    expect(App.ui.simpleModel.where(s, 3, 0).number).toBe(3);
  });

  it('a block with its own name keeps it', () => {
    const s = imported('BA');
    s.patterns[1].name = 'Theme';
    expect(m.blockName(s, m.blocks(s)[0])).toBe('Theme');
    expect(m.blockName(s, m.blocks(s)[1])).toBe('Block 2');
  });

  it('a song made in the app keeps the pattern number', () => {
    const s = songOf('BA');
    s.patterns.forEach((p) => { delete p.name; });
    expect(App.core.blockNumber(s, 1)).toBe(2);
    expect(m.blocks(s).map((b) => m.blockName(s, b))).toEqual(['Block 2', 'Block 1']);
    expect(App.ui.simpleModel.where(s, 0, 0).number).toBe(2);
  });
});

describe('block starts follow positions put in elsewhere', () => {
  it('a position put in before a marked start moves the mark with it; a mark at the front goes', () => {
    const s = songOf('ABAC');
    m.move(s, 1, 3);                // A | A C B, the second A marked at 1
    expect(s.blockStarts).toEqual([1]);
    App.core.shiftBlockStarts(s, 0, 1);
    expect(s.blockStarts).toEqual([2]);
    App.core.shiftBlockStarts(s, 0, -2);
    expect(s.blockStarts).toBe(undefined);
  });
});

// The order list's positions (docs/design/interaction.md 1.2 to 1.4): each
// position on its own; the loop, its end and the sections kept.
describe('the order list moves, copies, pastes and takes out positions', () => {
  it('moves chosen positions together to a place in the order, the loop staying on its position', () => {
    const s = songOf('ABCD', 2);
    expect(m.movePositions(s, [0, 1], 4)).toEqual([2, 3]);
    expect(order(s)).toBe('CDAB');
    expect(s.loopPosition).toBe(0);
    valid(s);
    expect(m.movePositions(s, [3], 3)).toBe(null);   // dropped where it is: nothing changed
  });
  it('with copying puts new positions of the same patterns there, the originals staying', () => {
    const s = songOf('ABC');
    expect(m.movePositions(s, [0], 2, true)).toEqual([2]);
    expect(order(s)).toBe('ABAC');
    expect(s.patterns.length).toBe(3);
    valid(s);
  });
  it('inserts positions of given patterns, and pastes blocks as new patterns played their count of times', () => {
    const s = songOf('AB');
    expect(m.insertPositions(s, 1, [1])).toEqual([1]);
    expect(order(s)).toBe('ABB');
    const made = m.pastePositions(s, 3, [{ pattern: s.patterns[0], count: 2, name: 'Copy' }]);
    expect(made).toEqual([3, 4]);
    expect(s.positions.slice(3)).toEqual([2, 2]);
    expect(s.patterns[2].name).toBe('Copy');
    valid(s);
  });
  it('takes positions out but never the last one, the loop end following its position', () => {
    const s = songOf('ABCD');
    s.loopEnd = { position: 2, row: null };
    expect(m.removePositions(s, [0])).toBe(true);
    expect(order(s)).toBe('BCD');
    expect(s.loopEnd.position).toBe(1);
    expect(m.removePositions(s, [0, 1, 2])).toBe(false);
    valid(s);
  });
  it('a separate copy plays its own pattern at that position', () => {
    const s = songOf('ABA');
    expect(m.separatePosition(s, 2, 'Intro copy')).toBe(true);
    expect(s.positions).toEqual([0, 1, 2]);
    expect(s.patterns[2].name).toBe('Intro copy');
    valid(s);
  });
  it('a block start of the same pattern stays marked where it still meets itself', () => {
    const s = songOf('AAB');
    s.blockStarts = [1];
    expect(m.movePositions(s, [2], 0)).toEqual([0]);
    expect(order(s)).toBe('BAA');
    expect(s.blockStarts).toEqual([2]);
    expect(m.blocks(s).length).toBe(3);
  });
});

describe('part bars: one part of a block copied, pasted and cleared (EDT-026)', () => {
  // Blocks A, B, C (patterns 0, 1, 2); A's tune has two notes, its drums one hit.
  const made = () => {
    const s = songOf('ABC');
    s.patterns.forEach((p) => { p.parts = {}; });
    s.patterns[0].parts.tune = [{ row: 0, length: 4, note: 60 }, { row: 12, length: 4, note: 64 }];
    s.patterns[0].parts.drums = [{ row: 0, drum: 'kick' }];
    return s;
  };
  it('copies the bars chosen, each with its part and its block\'s place among them', () => {
    const s = made();
    const c = m.copyPartBars(s, [{ part: 'tune', block: 0 }, { part: 'drums', block: 0 }]);
    expect(c.map((b) => [b.part, b.at, b.entries.length])).toEqual([['tune', 0, 2], ['drums', 0, 1]]);
    c[0].entries[0].note = 1;
    expect(s.patterns[0].parts.tune[0].note).toBe(60);
  });
  it('pastes one part into the part chosen, which may be another part of the same kind', () => {
    const s = made();
    const c = m.copyPartBars(s, [{ part: 'tune', block: 0 }]);
    expect(m.pastePartBars(s, [{ part: 'bass', block: 1 }], c)).toBe(true);
    expect(s.patterns[1].parts.bass.map((n) => n.note)).toEqual([60, 64]);
    expect(s.patterns[1].parts.tune || []).toEqual([]);
    valid(s);
  });
  it('one bar copied fills every bar chosen; notes past a shorter block are left out or cut short', () => {
    const s = made();
    s.patterns[2].rows = 8;
    const c = m.copyPartBars(s, [{ part: 'tune', block: 0 }]);
    expect(m.pastePartBars(s, [{ part: 'tune', block: 1 }, { part: 'tune', block: 2 }], c)).toBe(true);
    expect(s.patterns[1].parts.tune.length).toBe(2);
    expect(s.patterns[2].parts.tune).toEqual([{ row: 0, length: 4, note: 60 }]);
  });
  it('drum hits go only into a drums bar, notes only into a tune, chords or bass bar', () => {
    const s = made();
    expect(m.pastePartBars(s, [{ part: 'tune', block: 1 }], m.copyPartBars(s, [{ part: 'drums', block: 0 }]))).toBe(false);
    expect(m.pastePartBars(s, [{ part: 'drums', block: 1 }], m.copyPartBars(s, [{ part: 'tune', block: 0 }]))).toBe(false);
    expect(m.pastePartBars(s, [{ part: 'drums', block: 1 }], m.copyPartBars(s, [{ part: 'drums', block: 0 }]))).toBe(true);
    expect(s.patterns[1].parts.drums.length).toBe(1);
  });
  it('several parts copied keep their own parts and places, from the first block chosen', () => {
    const s = made();
    s.patterns[1].parts.bass = [{ row: 2, length: 2, note: 40 }];
    const c = m.copyPartBars(s, [{ part: 'tune', block: 0 }, { part: 'bass', block: 1 }]);
    expect(m.pastePartBars(s, [{ part: 'drums', block: 1 }], c)).toBe(true);
    expect(s.patterns[1].parts.tune.length).toBe(2);
    expect(s.patterns[2].parts.bass).toEqual([{ row: 2, length: 2, note: 40 }]);
  });
  it('clears the bars chosen; nothing to clear changes nothing', () => {
    const s = made();
    expect(m.clearPartBars(s, [{ part: 'tune', block: 0 }])).toBe(true);
    expect(s.patterns[0].parts.tune).toEqual([]);
    expect(s.patterns[0].parts.drums.length).toBe(1);
    expect(m.clearPartBars(s, [{ part: 'tune', block: 1 }])).toBe(false);
  });
});
