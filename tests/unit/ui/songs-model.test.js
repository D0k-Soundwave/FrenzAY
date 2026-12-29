// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-013, EXP-006, UIX-001, UIX-023. The Songs in this project screen's
// workings without a page (boards desktop-69/70, tablet-48/49, phone-46/47;
// interaction.md sections 1 and 2): the list read from the project, which
// song is open, add, duplicate, rename, reorder, take out, paste, the song
// set's check, the screen's own files loading on first use, and every word
// of it a songs.* id.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/songs-model.js');
const { fixture } = require('../../helpers/golden-songs.js');
const m = App.ui.songsModel;
const core = App.core;
const t = App.ui.t;

// A project of n songs titled A, B, C ... each with a different speed so they can be told apart.
function project(n) {
  const song = fixture('tones');
  song.title = 'A';
  for (let i = 1; i < n; i++) {
    core.addSubsong(song, { title: String.fromCharCode(65 + i) });
    const one = core.subsongOf(song, i);
    one.speed = 3 + i;
    core.setSubsong(song, i, one);
  }
  const first = core.subsongOf(song, 0);
  first.speed = 3;
  core.setSubsong(song, 0, first);
  return song;
}
const titles = (song, open) => m.entries(song, open).map((e) => e.name);
const speeds = (song, open) => m.entries(song, open).map((e) => e.speed);
const valid = (song) => expect(core.validateSong(song).errors).toEqual([]);

describe('the Songs screen loads on first use', () => {
  it('its files are a group of their own, none of them a start-up file, style sheet last', () => {
    const group = App.files.onDemand.songs;
    for (const f of ['src/ui/strings-songs-en.js', 'src/ui/song-model.js', 'src/ui/songs-model.js', 'src/ui/songs.js', 'src/ui/songs.css']) {
      expect(group, f).toContain(f);
      expect(App.files.start, f).not.toContain(f);
    }
    expect(group.indexOf('src/ui/strings-songs-en.js')).toBeLessThan(group.indexOf('src/ui/songs.js'));
    expect(group[group.length - 1]).toBe('src/ui/songs.css');
  });
});

describe('the list', () => {
  it('has every song in its number, the first marked, the open one marked', () => {
    const s = project(3);
    const list = m.entries(s, 0);
    expect(list.map((e) => e.name)).toEqual(['A', 'B', 'C']);
    expect(list.map((e) => e.first)).toEqual([true, false, false]);
    expect(list.map((e) => e.open)).toEqual([true, false, false]);
    expect(m.entries(s, 2).map((e) => e.open)).toEqual([false, false, true]);
  });

  it('names a song with no title "Song n" from 1', () => {
    const s = project(2);
    s.title = '';
    expect(titles(s, 0)).toEqual(['Song 1', 'B']);
  });

  it('says bars, length, tempo and time for Simple, positions, speed and loop for Pro', () => {
    const s = project(2);
    const e = m.entries(s, 0)[1];
    expect(e.bars).toBeGreaterThan(0);
    expect(m.metaSimple(e)).toMatch(/^\d+ bars? · \d+:\d\d · \d+ bpm · 4\/4$/);
    expect(m.metaPro(e)).toMatch(/^1 position · speed 4 · \d+ bpm · 4\/4 · \d+:\d\d · loops to 00$/);
    expect(m.metaSimple(Object.assign({}, e, { bars: 1 }))).toMatch(/^1 bar · /);
  });

  it('says what every song shares: the four parts\' sounds, the effects, the machine', () => {
    const rows = m.shared(project(2));
    expect(rows.slice(0, 4).map((r) => r.label)).toEqual(['Tune', 'Chords', 'Bass', 'Drums']);
    expect(rows[4].label).toBe(t('songs.shared-effects'));
    expect(rows.some((r) => r.simple && r.label === t('simple.made-for'))).toBe(true);
    expect(rows.some((r) => r.pro && r.label === t('top.chip'))).toBe(true);
  });
});

describe('the open song', () => {
  it('opening a song makes it the project\'s own and keeps every number', () => {
    const s = project(3);
    expect(m.open(s, 0, 2)).toBe(2);
    expect(s.title).toBe('C');
    expect(s.speed).toBe(5);
    expect(titles(s, 2)).toEqual(['A', 'B', 'C']);
    expect(speeds(s, 2)).toEqual([3, 4, 5]);
    valid(s);
    expect(m.open(s, 2, 1)).toBe(1);
    expect(s.title).toBe('B');
    expect(titles(s, 1)).toEqual(['A', 'B', 'C']);
  });

  it('the project in its numbers is the same however the songs are traded, and does not change the project given', () => {
    const s = project(3);
    const before = JSON.stringify(s);
    m.open(s, 0, 2);
    const whole = m.canonical(s, 2);
    expect(whole.title).toBe('A');
    expect(whole.subsongs.map((x) => x.title)).toEqual(['B', 'C']);
    expect(JSON.stringify(whole)).toBe(before);
    expect(s.title).toBe('C');
  });

  it('refuses a song that is not there', () => {
    expect(() => m.open(project(2), 0, 5)).toThrow(RangeError);
  });
});

describe('add, duplicate and paste', () => {
  it('adds an empty song at the end and chooses it; the open song stays open', () => {
    const s = project(2);
    m.open(s, 0, 1);
    const r = m.add(s, 1);
    expect(r.changed).toBe(true);
    expect(r.chosen).toEqual([2]);
    expect(r.open).toBe(1);
    expect(titles(s, 1)).toEqual(['A', 'B', 'Song 3']);
    expect(s.title).toBe('B');
    valid(s);
  });

  it('refuses a 128th song and says so', () => {
    const s = project(1);
    for (let i = 1; i < m.MOST; i++) expect(m.add(s, 0).changed).toBe(true);
    expect(m.count(s)).toBe(m.MOST);
    const r = m.add(s, 0);
    expect(r.changed).toBe(false);
    expect(r.full).toBe(true);
  });

  it('duplicates the songs chosen after the last of them, with "copy" in the title, and chooses the copies', () => {
    const s = project(3);
    const r = m.duplicate(s, 0, [0, 1]);
    expect(titles(s, 0)).toEqual(['A', 'B', 'A copy', 'B copy', 'C']);
    expect(speeds(s, 0)).toEqual([3, 4, 3, 4, 5]);
    expect(r.chosen).toEqual([2, 3]);
    valid(s);
  });

  it('duplicating keeps the open song open (it moves with its number)', () => {
    const s = project(3);
    m.open(s, 0, 2);
    const r = m.duplicate(s, 2, [0]);
    expect(r.open).toBe(3);
    expect(titles(s, 3)).toEqual(['A', 'A copy', 'B', 'C']);
    expect(s.title).toBe('C');
  });

  it('Copy then paste puts the songs after the chosen one; the copy is a copy, not the same songs', () => {
    const s = project(3);
    const clip = m.clipOf(s, 0, [2, 0]);
    expect(clip.map((x) => x.title)).toEqual(['A', 'C']);
    const r = m.paste(s, 0, clip, 1);
    expect(titles(s, 0)).toEqual(['A', 'B', 'A', 'C', 'C']);
    expect(r.chosen).toEqual([2, 3]);
    clip[0].title = 'changed';
    expect(titles(s, 0)[2]).toBe('A');
  });

  it('pastes at the end where nothing is chosen, and says so where only some fit', () => {
    const s = project(2);
    expect(m.paste(s, 0, m.clipOf(s, 0, [0]), undefined).chosen).toEqual([2]);
    const full = project(1);
    for (let i = 1; i < m.MOST - 1; i++) m.add(full, 0);
    const r = m.paste(full, 0, m.clipOf(full, 0, [0, 1, 2]), undefined);
    expect(r.full).toBe(true);
    expect(m.count(full)).toBe(m.MOST);
  });
});

describe('rename', () => {
  it('sets a song\'s title (the first song\'s too), spaces tidied, and a blank gives "Song n" back', () => {
    const s = project(3);
    expect(m.rename(s, 0, 1, '  Level   one ').changed).toBe(true);
    expect(titles(s, 0)[1]).toBe('Level one');
    expect(m.rename(s, 0, 0, 'Title tune').changed).toBe(true);
    expect(s.title).toBe('Title tune');
    m.rename(s, 0, 2, '');
    expect(titles(s, 0)[2]).toBe('Song 3');
    expect(m.rename(s, 0, 1, 'Level one').changed).toBe(false);
    valid(s);
  });

  it('renames the open song, wherever the songs are kept', () => {
    const s = project(3);
    m.open(s, 0, 2);
    m.rename(s, 2, 2, 'Last');
    expect(s.title).toBe('Last');
    m.rename(s, 2, 0, 'First');
    expect(titles(s, 2)).toEqual(['First', 'B', 'Last']);
  });
});

describe('reorder', () => {
  it('Move up and Move down trade a song with its neighbour; at the end nothing moves', () => {
    const s = project(3);
    let r = m.nudge(s, 0, [1], -1);
    expect(titles(s, r.open)).toEqual(['B', 'A', 'C']);
    expect(r.chosen).toEqual([0]);
    expect(r.open).toBe(1);
    expect(m.nudge(s, 1, [0], -1).changed).toBe(false);
    r = m.nudge(s, 1, [2], 1);
    expect(r.changed).toBe(false);
    r = m.nudge(s, 1, [0], 1);
    expect(titles(s, r.open)).toEqual(['A', 'B', 'C']);
    valid(s);
  });

  it('several chosen move together and keep their order', () => {
    const s = project(5);
    const r = m.nudge(s, 0, [1, 3], 1);
    expect(titles(s, r.open)).toEqual(['A', 'C', 'B', 'E', 'D']);
    expect(r.chosen).toEqual([2, 4]);
  });

  it('a drag puts the chosen at a place among the others', () => {
    const s = project(4);
    const r = m.moveTo(s, 0, [3], 1);
    expect(titles(s, r.open)).toEqual(['A', 'D', 'B', 'C']);
    expect(r.chosen).toEqual([1]);
    expect(m.moveTo(s, r.open, [1], 1).changed).toBe(false);
  });

  it('the open song stays the open song when the order changes', () => {
    const s = project(3);
    m.open(s, 0, 2);
    const r = m.moveTo(s, 2, [2], 0);
    expect(titles(s, r.open)).toEqual(['C', 'A', 'B']);
    expect(r.open).toBe(0);
    expect(s.title).toBe('C');
    expect(speeds(s, r.open)).toEqual([5, 3, 4]);
  });

  it('the first place is the one a game starts as song 00: moving a song there makes it first', () => {
    const s = project(3);
    const r = m.moveTo(s, 0, [2], 0);
    expect(m.entries(s, r.open)[0].name).toBe('C');
    expect(m.entries(s, r.open)[0].first).toBe(true);
  });
});

describe('take out', () => {
  it('takes the chosen songs out, closes the gap, and chooses the song now in the place', () => {
    const s = project(4);
    const r = m.remove(s, 0, [1, 2]);
    expect(titles(s, r.open)).toEqual(['A', 'D']);
    expect(r.chosen).toEqual([1]);
    valid(s);
  });

  it('the last song of a project cannot be taken out', () => {
    const s = project(2);
    const r = m.remove(s, 0, [0, 1]);
    expect(r.changed).toBe(false);
    expect(r.last).toBe(true);
    expect(m.count(s)).toBe(2);
    expect(m.remove(project(1), 0, [0]).last).toBe(true);
  });

  it('taking out the open song opens the one that takes its place', () => {
    const s = project(3);
    m.open(s, 0, 1);
    const r = m.remove(s, 1, [1]);
    expect(r.open).toBe(1);
    expect(titles(s, 1)).toEqual(['A', 'C']);
    expect(s.title).toBe('C');
    const t2 = project(3);
    m.open(t2, 0, 2);
    const r2 = m.remove(t2, 2, [2]);
    expect(r2.open).toBe(1);
    expect(t2.title).toBe('B');
  });

  it('taking out a song before the open one keeps the open one open', () => {
    const s = project(3);
    m.open(s, 0, 2);
    const r = m.remove(s, 2, [0]);
    expect(r.open).toBe(1);
    expect(titles(s, 1)).toEqual(['B', 'C']);
    expect(s.title).toBe('C');
    valid(s);
  });

  it('taking out the first song makes the next the one that plays first', () => {
    const s = project(3);
    const r = m.remove(s, 0, [0]);
    expect(titles(s, r.open)).toEqual(['B', 'C']);
    expect(s.title).toBe('B');
  });
});

describe('the song set', () => {
  it('needs two songs at least, and says why when there is one', () => {
    expect(m.setCheck(project(1))).toEqual({ ok: false, id: 'songs.set-one' });
    expect(t('songs.set-one')).not.toMatch(/^\[/);
    expect(m.setCheck(project(2)).ok).toBe(true);
  });
});

describe('every word is a songs.* id in the table (a stand-in until the help text gives its words), and none a hex or tracker word', () => {
  it('has each id the screen asks for, filled', () => {
    const ids = App.ui.stringIds('en').filter((id) => /^songs\./.test(id));
    expect(ids.length).toBeGreaterThan(50);
    ids.forEach((id) => expect(t(id, { n: 3, last: '02', most: 127, name: 'x', file: 'f', len: '0:08', bars: 4, bpm: 125, time: '4/4', positions: 2, speed: 6, loop: '00', reason: 'r' }), id).not.toMatch(/^\[|\{/));
  });

  it('the Simple words have no tracker terms', () => {
    const simple = ['songs.sub', 'songs.meta', 'songs.set', 'songs.shared', 'songs.hint', 'songs.status'];
    simple.forEach((id) => expect(t(id, { n: 4, bars: 4, len: '0:08', bpm: 100, time: '4/4' }), id).not.toMatch(/position|pattern|hex|speed|\bP\d\d\b/i));
  });
});

describe('the screen file', () => {
  it('loads and gives the frame its constructor; the Song stage, the Song menu and the frame lead to it', () => {
    const fs = require('node:fs');
    const App2 = load('src/ui/songs.js');
    expect(typeof App2.ui.createSongsScreen).toBe('function');
    const frame = fs.readFileSync('src/ui/frame.js', 'utf8');
    expect(frame).toContain("App.load('songs')");
    expect(fs.readFileSync('src/ui/song-stage.js', 'utf8')).toContain('songsScreen: true');
    expect(fs.readFileSync('src/ui/menu-bar.js', 'utf8')).toContain("'song.list'");
  });

  it('the Song menu has Songs in this project last, after Made for and Check my song (board desktop-211)', () => {
    const song = load('src/ui/menu-model.js').ui.menuModel.MENUS.find((x) => x.id === 'song').items.filter((x) => x !== 'sep').map((x) => x.id);
    expect(song.indexOf('check.run')).toBe(song.indexOf('song.machine') + 1);
    expect(song.indexOf('song.list')).toBe(song.indexOf('check.run') + 1);
  });
});
