// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-008, BGN-002, BGN-005, SND-015, VCH-007, VCH-010. The drum grid's
// workings (Simple slice 4, board desktop-19; docs/design/simple-mode.md
// 4.3): rows from the kit, three loudness levels, the 25 beats of
// docs/design/presets/beats.md, Change kit keeping the rhythm, and the
// drums taking turns with the Chords through the planner
// (docs/design/planner-rules.md).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/drum-model.js');
load('src/presets/beats.js');
const core = App.core;
const drums = App.ui.drumModel;
const presets = App.presets;

function songWith(parts, o) {
  const opts = o || {};
  const s = core.createSong({ rows: opts.rows || 32 });
  s.speed = opts.speed || 6;
  s.patterns[0].parts = parts;
  if (opts.kit) s.partSounds = { drums: opts.kit };
  return s;
}
const allBeats = () => presets.beats.groups.reduce((all, g) => all.concat(g.beats), []);
const beat = (name) => allBeats().find((b) => b.name === name);
const sortHits = (list) => list.slice().sort((a, b) => a.row - b.row || (a.drum < b.drum ? -1 : a.drum > b.drum ? 1 : 0));

describe('the kits (presets/real-instruments.md, chip-classics.md, synthwave-darkwave.md)', () => {
  it('eight kits, the Rock kit first and the one a new song uses: the kits re-voiced with the chip library (6 December 2026)', () => {
    expect(presets.KITS).toEqual(['rockKit', 'chipKit', 'synthwaveKit', 'darkwaveKit', 'orchestraKit', 'handKit', 'scifiKit', 'lofiKit']);
    expect(presets.kits.rockKit.name).toBe('Rock kit');
    expect(core.kitOf(core.createSong()).id).toBe('rockKit');
  });
  it('the eight earlier kits are kept, out of Change kit, for the songs saved before that name them', () => {
    expect(presets.EARLIER_KITS).toEqual(['rock', 'chip', 'synthwave', 'darkwave', 'orchestra', 'hand', 'scifi', 'lofi']);
    presets.EARLIER_KITS.forEach((k) => expect(presets.KITS.indexOf(k), k).toBe(-1));
  });

  it('the Rock kit has all ten drums of real-instruments.md, with their frames as written', () => {
    const rock = presets.kits.rock;
    expect(rock.drums.map((d) => d.id)).toEqual(['kick', 'snare', 'hat', 'clap', 'crash', 'openHat', 'ride', 'highTom', 'lowTom', 'rim']);
    const levels = (id) => rock.drums.find((d) => d.id === id).frames.map((f) => f.level.toString(16).toUpperCase()).join('');
    expect(levels('kick')).toBe('FFDB852');
    expect(levels('snare')).toBe('FEDB97531');
    expect(levels('rim')).toBe('F8');
    expect(levels('hat')).toBe('C61');
    expect(levels('openHat')).toBe('CBA98765432');
    expect(levels('highTom')).toBe('FEDB9753');
    expect(levels('lowTom')).toBe('FEDCA8642');
    expect(levels('crash')).toBe('FEDDCCBBAA99887766554433221');
    expect(levels('ride')).toBe('D975432');
    expect(levels('clap')).toBe('F2F2E963');
    // The board's five rows are the ones shown before Show more.
    expect(rock.main).toEqual(['kick', 'snare', 'hat', 'clap', 'crash']);
  });

  it('every drum of every kit has a name, a planner role and frames the planner takes', () => {
    for (const id of presets.KITS) {
      const kit = presets.kits[id];
      expect(kit.drums.length > 0, id).toBe(true);
      for (const d of kit.drums) {
        expect(typeof d.name === 'string' && d.name.length > 0, id + '.' + d.id).toBe(true);
        expect(['kick', 'snare', 'hat', 'cymbal', 'tom'].includes(d.role), id + '.' + d.id + ' role').toBe(true);
        expect(core.PART_DRUMS.includes(d.id), id + '.' + d.id + ' is a drum a hit may name').toBe(true);
        for (const f of d.frames) expect(f.level >= 0 && f.level <= 15).toBe(true);
      }
      for (const m of kit.main) expect(kit.drums.some((d) => d.id === m), id + ' main ' + m).toBe(true);
    }
  });

  it('a drum the kit lacks plays as the nearest it has (beats.md 1): ride as hat, clap as snare, low tom as high tom', () => {
    const dark = presets.kits.darkwave;
    const rock = presets.kits.rock;
    expect(core.resolveDrum(rock, 'ride')).toBe('ride');
    expect(core.resolveDrum(dark, 'hat')).toBe('ride');
    expect(core.resolveDrum(presets.kits.synthwave, 'ride')).toBe('hat');
    expect(core.resolveDrum(dark, 'clap')).toBe('snare');
    expect(core.resolveDrum(presets.kits.synthwave, 'lowTom')).toBe('highTom');
    // Every drum a hit may name plays on every kit.
    for (const id of presets.KITS) for (const d of core.PART_DRUMS) expect(presets.kits[id].drums.some((x) => x.id === core.resolveDrum(presets.kits[id], d)), id + ' ' + d).toBe(true);
  });
});

describe('the 34 beats (presets/beats.md, more-styles.md 3)', () => {
  it('at least 24 beats (BGN-008): 34, in the seven groups of beats.md', () => {
    expect(allBeats().length).toBe(34);
    expect(presets.beats.groups.map((g) => g.name)).toEqual(['Rock', 'Disco and dance', 'Breakbeat and groove', 'Game loops', 'Other metres and gentle styles', 'Synthwave and darkwave', 'Fills']);
    const ids = allBeats().map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('every line uses the roles K S H O P R T L C and the levels X x o, one character a step', () => {
    for (const b of allBeats()) {
      expect([12, 16].includes(b.steps), b.name).toBe(true);
      expect([1, 2].includes(b.bars), b.name).toBe(true);
      for (const [role, line] of Object.entries(b.lines)) {
        expect('KSHOPRTLC'.includes(role) && role.length === 1, b.name + ' ' + role).toBe(true);
        expect(line.length, b.name + ' ' + role).toBe(b.steps * b.bars);
        expect(/^[Xxo.]+$/.test(line), b.name + ' ' + role).toBe(true);
      }
    }
  });

  it('Rock 1 and Synthwave 2 read as beats.md writes them', () => {
    expect(beat('Rock 1').lines).toEqual({ K: 'X.......x.x.....', S: '....X.......X...', H: 'x.x.x.x.x.x.x.x.' });
    const s2 = beat('Synthwave 2 (2 bars)') || beat('Synthwave 2');
    expect(s2.bars).toBe(2);
    expect(s2.lines.T).toBe('................' + '..........x.x.xx');
    expect(beat('Waltz').steps).toBe(12);
  });

  it('a beat fills the block: repeated to its end, X strong (3), x normal (no level), o soft (1)', () => {
    const hits = drums.beatHits(beat('Rock 2'), 32);
    const at = (row, drum) => hits.find((h) => h.row === row && h.drum === drum);
    expect(at(0, 'kick')).toEqual({ row: 0, drum: 'kick', level: 3 });
    expect(at(3, 'kick')).toEqual({ row: 3, drum: 'kick' });
    expect(at(1, 'hat')).toEqual({ row: 1, drum: 'hat', level: 1 });
    expect(at(16, 'kick')).toEqual({ row: 16, drum: 'kick', level: 3 });
    expect(hits.every((h) => h.row < 32)).toBe(true);
    // A 12-step beat runs on in its own length; a 2-bar beat plays both bars.
    const w = drums.beatHits(beat('Waltz'), 32).filter((h) => h.drum === 'kick').map((h) => h.row);
    expect(w).toEqual([0, 12, 24]);
    const two = drums.beatHits(beat('Synthwave 2 (2 bars)') || beat('Synthwave 2'), 32).filter((h) => h.drum === 'highTom').map((h) => h.row);
    expect(two).toEqual([26, 28, 30, 31]);
    // Each hit is one the song accepts.
    const s = songWith({ drums: drums.beatHits(beat('Tom run'), 32) });
    expect(core.validateSong(s)).toEqual({ ok: true, errors: [] });
  });

  it('the name of the beat a block holds, or null once it is changed', () => {
    const s = songWith({ drums: drums.beatHits(beat('Disco 2'), 32) });
    expect(drums.beatOf(s, 0, presets.beats)).toBe(beat('Disco 2').id);
    s.patterns[0].parts.drums.pop();
    expect(drums.beatOf(s, 0, presets.beats)).toBe(null);
    expect(drums.beatOf(songWith({}), 0, presets.beats)).toBe(null);
  });
});

describe('the grid', () => {
  it('rows from the kit: its main drums, any drum the block uses, or all of them with Show more', () => {
    const s = songWith({ drums: [{ row: 0, drum: 'kick' }, { row: 4, drum: 'lowTom' }] });
    expect(drums.rowsFor(s, 0, false).map((r) => r.id)).toEqual(['kick', 'snare', 'hat', 'clap', 'crash', 'lowTom']);
    expect(drums.rowsFor(s, 0, false).map((r) => r.name)).toEqual(['Kick', 'Snare', 'Hi-hat', 'Clap', 'Crash', 'Low tom']);
    expect(drums.rowsFor(s, 0, true).length).toBe(10);
  });

  it('a box is on where a hit plays that drum at that step, with its level (absent: normal, 2)', () => {
    const s = songWith({ drums: [{ row: 0, drum: 'kick', level: 3 }, { row: 2, drum: 'hat' }, { row: 4, drum: 'ride', level: 1 }] }, { kit: 'darkwave' });
    const cells = drums.cells(s, 0);
    expect(cells['kick:0']).toBe(3);
    // Darkwave has no hi-hat: the hit shows (and plays) on the Ride row.
    expect(cells['ride:2']).toBe(2);
    expect(cells['ride:4']).toBe(1);
    expect(cells['snare:0']).toBe(undefined);
  });

  it('toggle adds a normal hit, or takes away every hit at that box; setLevel keeps 1 to 3, normal written as no level', () => {
    const parts = {};
    const kit = presets.kits.rock;
    expect(drums.toggle(parts, kit, 'snare', 4)).toBe('added');
    expect(parts.drums).toEqual([{ row: 4, drum: 'snare' }]);
    drums.setLevel(parts, kit, 'snare', 4, 3);
    expect(parts.drums).toEqual([{ row: 4, drum: 'snare', level: 3 }]);
    drums.setLevel(parts, kit, 'snare', 4, 2);
    expect(parts.drums).toEqual([{ row: 4, drum: 'snare' }]);
    drums.setLevel(parts, kit, 'snare', 4, 9);
    expect(parts.drums).toEqual([{ row: 4, drum: 'snare', level: 3 }]);
    expect(drums.toggle(parts, kit, 'snare', 4)).toBe('removed');
    expect(parts.drums).toEqual([]);
    // setLevel on an empty box adds the hit at that level (a drag on it).
    drums.setLevel(parts, kit, 'hat', 1, 1);
    expect(parts.drums).toEqual([{ row: 1, drum: 'hat', level: 1 }]);
  });

  it('Change kit keeps the rhythm: the hits are the same, only the sounds change', () => {
    const hits = drums.beatHits(beat('Rock 1'), 32);
    const s = songWith({ drums: hits });
    const before = core.planBlock(s, 0, s.speed);
    const t = JSON.parse(JSON.stringify(s));
    drums.useKit(t, 'chipKit');
    // The song keeps its own copy of the kit (a song holds what it uses).
    expect(core.partSoundsOf(t)).toEqual({ drums: core.kitCopy(presets.kits.chipKit) });
    expect(sortHits(t.patterns[0].parts.drums)).toEqual(sortHits(hits));
    expect(core.validateSong(t)).toEqual({ ok: true, errors: [] });
    expect(core.planBlock(t, 0, t.speed)).not.toEqual(before);
    // The default kit is kept as a copy too, and plays as the song did with no kit chosen.
    drums.useKit(t, 'rockKit');
    expect(core.partSoundsOf(t)).toEqual({ drums: core.kitCopy(presets.kits.rockKit) });
    expect(core.planBlock(t, 0, t.speed)).toEqual(before);
  });
});

describe('drums in the planner (planner-rules.md)', () => {
  it('a hit plays its kit\'s drum, softer for a soft hit and full for a strong one', () => {
    // On the earlier Rock kit, whose snare real-instruments.md writes from level 15.
    const level = (hit) => {
      const s = songWith({ drums: [hit] }, { rows: 4, kit: 'rock' });
      const input = core.blockPlan(s, 0, 6);
      return Math.max(...App.allocator.plan(input).frames.slice(0, 2).map((f) => f[9]));
    };
    const strong = level({ row: 0, drum: 'snare', level: 3 });
    const normal = level({ row: 0, drum: 'snare' });
    const soft = level({ row: 0, drum: 'snare', level: 1 });
    expect(strong).toBe(15);
    expect(normal < strong).toBe(true);
    expect(soft < normal).toBe(true);
    expect(soft > 0).toBe(true);
  });

  it('the input names the chosen kit\'s drums, and a hit on a drum the kit lacks plays its nearest', () => {
    const s = songWith({ drums: [{ row: 0, drum: 'hat' }, { row: 4, drum: 'clap', level: 1 }] }, { kit: 'darkwave' });
    const input = core.blockPlan(s, 0, 6);
    expect(input.parts.drums.hits).toEqual([{ drum: 'ride', on: 0, loudness: core.HIT_LOUDNESS[2] }, { drum: 'snare', on: 24, loudness: core.HIT_LOUDNESS[1] }]);
    expect(Object.keys(input.parts.drums.kit).sort()).toEqual(presets.kits.darkwave.drums.map((d) => d.id).sort());
  });

  it('a beat takes turns with the Chords: the chord pauses for each drum, keeping each drum to 2 frames while it holds a note', () => {
    const s = songWith({
      chords: [{ row: 0, length: 16, note: 57 }, { row: 0, length: 16, note: 60 }, { row: 0, length: 16, note: 64 }],
      drums: drums.beatHits(beat('Rock 1'), 16),
    }, { rows: 16 });
    const r = App.allocator.plan(core.blockPlan(s, 0, 6));
    const turns = r.report.decisions.filter((d) => d.part === 'chords' && d.what === 'turn');
    // One turn for each step with a hit (two drums on one step are one turn).
    expect(turns.length).toBe(new Set(drums.beatHits(beat('Rock 1'), 16).map((h) => h.row)).size);
    // Each turn lasts the drum's first 2 frames (ATTACK) while the chord holds.
    expect(turns.every((d) => d.frames[1] - d.frames[0] + 1 === 2)).toBe(true);
    // The block plays through the sequencer as the planner made it (rule 6).
    expect(core.sequenceSong(s).frames.map((f) => Array.from(f))).toEqual(r.frames.map((f) => Array.from(f)));
  });
});

describe('help text N.3: the drum grid', () => {
  it('its titles, and nothing under a placeholder id but the grid\'s own lines', () => {
    expect(App.ui.t('simple.drums', { kit: 'Rock kit' })).toBe('Drums · Rock kit');
    expect(App.ui.t('simple.drum-box', { drum: 'Kick', n: 5 })).toBe('Kick, step 5');
    expect(App.ui.t('simple.beats', { name: 'Rock 2' })).toBe('Beats: Rock 2');
    expect(App.ui.t('simple.change-kit')).toBe('Change kit');
    expect(App.ui.hasString('simple.drums')).toBe(true);
  });
});

describe('the room map on the drum grid (four-parts.md 3; planner-rules.md 1 and 2)', () => {
  const band = () => songWith({
    tune: [{ row: 0, length: 32, note: 76 }],
    bass: [{ row: 0, length: 32, note: 45 }],
    chords: [{ row: 8, length: 8, note: 60 }, { row: 8, length: 8, note: 64 }],
  }, { speed: 6 });

  it('a drum with no chord held under it has room; with a chord held it takes turns, room by a trick', () => {
    const map = drums.roomMap(band(), 0);
    expect(map.at('kick', 2).state).toBe('room');
    expect(map.at('kick', 9).state).toBe('trick');
    expect(map.at('kick', 9).ways).toContain('turns');
  });

  it('peek gives a kept answer and asks the planner nothing for the others', () => {
    const song = band();
    song.speed = 7;   // a block no other test has asked about, so nothing is kept yet
    const map = drums.roomMap(song, 0);
    expect(map.peek('kick', 9)).toBe(null);
    const worked = map.at('kick', 9);
    expect(map.peek('kick', 9)).toBe(worked);
    expect(map.peek('kick', 2)).toBe(null);
    expect(drums.roomMap(song, 0).peek('kick', 9)).toBe(worked);
  });

  it('a hit that would not be heard at all is no room: with hiss on the Bass switched on (Pro), a toneless drum the step after a snare that holds the hiss', () => {
    // On the earlier Rock kit, whose snare (real-instruments.md) holds the hiss into the next step.
    const s = songWith({ bass: [{ row: 0, length: 16, note: 33 }], drums: [{ row: 4, drum: 'snare' }] }, { rows: 16, kit: 'rock' });
    s.planner = { ways: { hissOnBass: true } };
    const map = drums.roomMap(s, 0);
    expect(map.at('hat', 5).state).toBe('none');
    expect(map.at('hat', 12).state).not.toBe('none');
  });

  it('with the ways as they are in Simple view the planner finds the Drums room wherever the Chords can give way; only a step whose snare keeps the channel is no room', () => {
    const s = band();
    s.patterns[0].parts.drums = [{ row: 20, drum: 'snare' }];
    const map = drums.roomMap(s, 0);
    for (let step = 0; step < 32; step++) expect(map.at('hat', step).state === 'none', 'hat step ' + step).toBe(step === 20);
  });

  it('a hit on a step where another hit keeps the channel from its first frame is never heard, so it is no room (UIX-023): a kick under a snare', () => {
    const s = band();
    s.patterns[0].parts.drums = [{ row: 4, drum: 'snare' }];
    const map = drums.roomMap(s, 0);
    const at = map.at('kick', 4);
    expect(at.state).toBe('none');
    expect(at.heard).toBe(0);
    expect(at.sounding).toBe(0);
    // ... and no frame of the block changes when it is added.
    const plan = (song) => App.allocator.plan(core.blockPlan(song, 0, core.songPace(song))).frames.map((f) => Array.from(f).join());
    const before = plan(s);
    const copy = JSON.parse(JSON.stringify(s));
    copy.patterns[0].parts.drums.push({ row: 4, drum: 'kick' });
    expect(plan(copy)).toEqual(before);
  });

  it('equals the planner\'s own answer at every box of a test song', () => {
    const s = band();
    s.patterns[0].parts.drums = [{ row: 4, drum: 'snare' }, { row: 12, drum: 'kick' }, { row: 20, drum: 'snare' }];
    const map = drums.roomMap(s, 0);
    for (const drum of ['kick', 'snare', 'hat']) {
      for (let step = 0; step < 32; step++) {
        const copy = JSON.parse(JSON.stringify(s));
        const list = copy.patterns[0].parts.drums.filter((h) => !(h.row === step && h.drum === drum));
        list.push({ row: step, drum });
        copy.patterns[0].parts.drums = list;
        const input = core.blockPlan(copy, 0, copy.speed);
        const r = App.allocator.plan(input);
        const me = r.report.hits[list.length - 1];
        const turned = r.report.decisions.some((d) => (d.what === 'turn' || d.what === 'drum-cut') && d.hit === list.length - 1);
        const want = me.heard === 0 ? 'none' : (turned || me.heard < me.sounding ? 'trick' : 'room');
        expect(map.at(drum, step).state, `${drum} step ${step}`).toBe(want);
      }
    }
  });

  it('the smallest changes for a hatched box: the same drum a step or more later or earlier where it is heard', () => {
    // On the earlier Rock kit, whose snare (real-instruments.md) holds the hiss into the next step.
    const s = songWith({ bass: [{ row: 0, length: 16, note: 33 }], drums: [{ row: 4, drum: 'snare' }] }, { rows: 16, kit: 'rock' });
    s.planner = { ways: { hissOnBass: true } };
    const ideas = drums.suggestions(s, 0, 'hat', 5);
    expect(ideas.length).toBeGreaterThan(0);
    const map = drums.roomMap(s, 0);
    for (const i of ideas) expect(map.at('hat', i.step).state).not.toBe('none');
  });

  it('a hit already written is judged with itself taken out, so it is not counted against itself', () => {
    const s = band();
    s.patterns[0].parts.drums = [{ row: 9, drum: 'kick' }];
    expect(drums.roomMap(s, 0).at('kick', 9).state).toBe('trick');
  });
});

describe('the drum room map kept between draws, probed from the one block (speed review, finding 1)', () => {
  const band = () => songWith({
    tune: [{ row: 0, length: 32, note: 76 }],
    bass: [{ row: 0, length: 32, note: 45 }],
    chords: [{ row: 8, length: 8, note: 60 }, { row: 8, length: 8, note: 64 }],
    drums: [{ row: 4, drum: 'snare' }, { row: 9, drum: 'kick', level: 3 }],
  }, { speed: 6 });
  // Counts the planner's runs while fn runs.
  function counted(fn) {
    const real = App.allocator.plan;
    let runs = 0;
    App.allocator.plan = (input) => { runs++; return real(input); };
    try { fn(); } finally { App.allocator.plan = real; }
    return runs;
  }
  const every = (s, p) => {
    const map = drums.roomMap(s, p);
    const out = {};
    for (const drum of ['kick', 'snare', 'hat']) for (let step = 0; step < s.patterns[p].rows; step++) out[drum + ':' + step] = map.at(drum, step);
    return out;
  };
  // The planner's own answer for a box, worked out here from a whole copy
  // of the song: the box's hits taken out, one put back at their loudest
  // level (normal in an empty box).
  const levelOf = (h) => (h.level === undefined ? 2 : h.level);
  function planned(s, p, drum, step) {
    const copy = JSON.parse(JSON.stringify(s));
    const kit = core.kitOf(copy);
    const parts = copy.patterns[p].parts;
    const mine = (parts.drums || []).filter((h) => h.row === step && core.resolveDrum(kit, h.drum) === drum);
    const level = mine.length ? Math.max(...mine.map(levelOf)) : 2;
    parts.drums = (parts.drums || []).filter((h) => mine.indexOf(h) === -1);
    parts.drums.push(level === 2 ? { row: step, drum } : { row: step, drum, level });
    const index = parts.drums.length - 1;
    const r = App.allocator.plan(core.blockPlan(copy, p, copy.speed));
    const me = r.report.hits[index];
    const ways = [];
    r.report.decisions.forEach((d) => {
      if (d.hit !== index) return;
      if (d.what === 'turn' && ways.indexOf('turns') === -1) ways.push('turns');
      if (d.what === 'drum-cut' && ways.indexOf('cut') === -1) ways.push('cut');
    });
    if (me.sounding > 0 && me.heard < me.sounding && !ways.length) ways.push('hiss');
    const state = me.heard === 0 ? 'none' : (ways.length ? 'trick' : 'room');
    return { state, ways, heard: me.heard, sounding: me.sounding };
  }
  const fresh = (s, p) => {
    const out = {};
    for (const drum of ['kick', 'snare', 'hat']) for (let step = 0; step < s.patterns[p].rows; step++) out[drum + ':' + step] = planned(s, p, drum, step);
    return out;
  };
  const plain = (o) => JSON.parse(JSON.stringify(o));

  it('a second draw of an unchanged block asks the planner nothing, and gives the same answers', () => {
    const s = band();
    let first;
    expect(counted(() => { first = every(s, 0); })).toBe(96);
    let second;
    expect(counted(() => { second = every(s, 0); })).toBe(0);
    expect(plain(second)).toEqual(plain(first));
  });

  it('the same block in a copy of the song (a reload, an undo back) is the same answers, kept', () => {
    const s = band();
    const first = every(s, 0);
    let again;
    expect(counted(() => { again = every(JSON.parse(JSON.stringify(s)), 0); })).toBe(0);
    expect(plain(again)).toEqual(plain(first));
  });

  it('a change to the block, its sounds, its kit, its speed or the planner\'s ways is worked out again, and equals the planner\'s answer', () => {
    const changes = [
      (s) => { s.patterns[0].parts.tune[0].note = 74; },
      (s) => { s.patterns[0].parts.drums.push({ row: 20, drum: 'hat' }); },
      (s) => { s.patterns[0].parts.drums[1].level = 1; },
      (s) => { s.patterns[0].parts.chords[0].length = 12; },
      (s) => { s.partSounds = { drums: 'chip' }; },
      (s) => { s.partSounds = { bass: { id: 'made', name: 'Made', sound: JSON.parse(JSON.stringify(core.partSoundOf(s, 'tune').sound)) } }; },
      (s) => { s.speed = 3; },
      (s) => { s.planner = { ways: { hissOnBass: true } }; },
      (s) => { s.patterns[0].channels['1A'][16] = { effects: [{ type: 'speed', frames: 2 }] }; },
    ];
    changes.forEach((change, i) => {
      const s = band();
      every(s, 0);
      change(s);
      const want = plain(fresh(s, 0));
      let got;
      expect(counted(() => { got = every(s, 0); }), 'change ' + i).toBeGreaterThan(0);
      expect(plain(got), 'change ' + i).toEqual(want);
    });
  });

  it('a change in another block leaves this block\'s answers kept', () => {
    const s = band();
    s.patterns.push(JSON.parse(JSON.stringify(s.patterns[0])));
    s.positions = [0, 1];
    const first = every(s, 0);
    s.patterns[1].parts.tune[0].note = 60;
    s.patterns[1].parts.drums = [];
    let again;
    expect(counted(() => { again = every(s, 0); })).toBe(0);
    expect(plain(again)).toEqual(plain(first));
  });

  it('a box\'s answer is the planner\'s own with a song of many blocks, and another block\'s parts are never read', () => {
    const s = band();
    for (let i = 0; i < 3; i++) s.patterns.push(JSON.parse(JSON.stringify(s.patterns[0])));
    s.positions = [0, 1, 2, 3];
    const want = plain(fresh(s, 0));
    for (let i = 1; i < 4; i++) {
      Object.defineProperty(s.patterns[i], 'parts', { get() { throw new Error('block ' + i + ' read'); }, enumerable: true, configurable: true });
    }
    expect(plain(every(s, 0))).toEqual(want);
  });

  it('the song asked about is left exactly as it was', () => {
    const s = band();
    const before = JSON.stringify(s);
    every(s, 0);
    drums.suggestions(s, 0, 'hat', 5);
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('the room map and extra columns (EDT-022, pro-grid.md section 7)', () => {
  it('a channel whose extra columns hold notes in the block is taken: a drum the planner can only put there is no room', () => {
    const s = songWith({ drums: [] }, { rows: 16 });
    const before = drums.roomMap(s, 0).at('kick', 4).state;
    expect(before).not.toBe('none');
    for (let c = 0; c < 3; c++) {
      core.addColumn(s, c);
      core.ensureColumnList(s, s.patterns[0], c, 1)[0] = { note: 40, sample: 0 };
    }
    expect(drums.roomMap(s, 0).at('kick', 4).state).toBe('none');
  });
});


describe('chosen hits (interaction.md 1.1 to 1.4; section 2: Copy this bar\'s beat, Paste beat)', () => {
  const kit = () => core.kitOf(core.createSong());
  const parts = () => ({ drums: [{ row: 0, drum: 'kick' }, { row: 4, drum: 'snare', level: 3 }, { row: 8, drum: 'kick', level: 1 }] });
  const rows = (p) => sortHits(p.drums).map((h) => [h.row, h.drum, h.level || 2].join('/'));
  it('reads the hits chosen with their levels, in step order', () => {
    expect(drums.hitsAt(parts(), kit(), [{ drum: 'kick', step: 8 }, { drum: 'snare', step: 4 }, { drum: 'kick', step: 2 }]))
      .toEqual([{ drum: 'snare', step: 4, level: 3 }, { drum: 'kick', step: 8, level: 1 }]);
  });
  it('moves the chosen hits together, keeping their levels; nothing moves if one would leave the block', () => {
    const p = parts();
    expect(drums.moveHits(p, kit(), [{ drum: 'kick', step: 0 }, { drum: 'snare', step: 4 }], 2, false, 16)).toEqual([{ drum: 'kick', step: 2 }, { drum: 'snare', step: 6 }]);
    expect(rows(p)).toEqual(['2/kick/2', '6/snare/3', '8/kick/1']);
    const q = parts();
    expect(drums.moveHits(q, kit(), [{ drum: 'kick', step: 8 }], 8, false, 16)).toBe(null);
    expect(rows(q)).toEqual(rows(parts()));
  });
  it('a copy leaves the originals; a hit landing on one of the same drum takes its place', () => {
    const p = parts();
    expect(drums.moveHits(p, kit(), [{ drum: 'kick', step: 0 }], 8, true, 16)).toEqual([{ drum: 'kick', step: 8 }]);
    expect(rows(p)).toEqual(['0/kick/2', '4/snare/3', '8/kick/2']);
  });
  it('copies from the first chosen step and pastes at a step, past the block left out', () => {
    const p = parts();
    const c = drums.copyHits(p, kit(), [{ drum: 'snare', step: 4 }, { drum: 'kick', step: 8 }]);
    expect(c).toEqual([{ drum: 'snare', step: 0, level: 3 }, { drum: 'kick', step: 4, level: 1 }]);
    expect(drums.putHits(p, kit(), c, 12, 16)).toEqual([{ drum: 'snare', step: 12 }]);
    expect(rows(p)).toEqual(['0/kick/2', '4/snare/3', '8/kick/1', '12/snare/3']);
    expect(drums.removeHits(p, kit(), [{ drum: 'snare', step: 12 }, { drum: 'kick', step: 0 }])).toBe(2);
    expect(rows(p)).toEqual(['4/snare/3', '8/kick/1']);
  });
  it('Copy this bar\'s beat and Paste beat: the bar\'s hits from its start; pasting replaces the other bar\'s hits', () => {
    const s = songWith({ drums: [{ row: 0, drum: 'kick' }, { row: 4, drum: 'snare', level: 3 }, { row: 16, drum: 'hat' }, { row: 20, drum: 'kick' }] });
    const p = s.patterns[0].parts;
    const per = core.small.stepsPerBar(s);
    expect(per).toBe(16);
    const first = drums.barAt(s, 0, 5);
    expect(first).toEqual({ from: 0, to: 16, per: 16 });
    const beat = drums.barBeat(p, kit(), first);
    expect(beat).toEqual([{ drum: 'kick', step: 0, level: 2 }, { drum: 'snare', step: 4, level: 3 }]);
    drums.pasteBeat(p, kit(), drums.barAt(s, 0, 31), beat);
    expect(rows(p)).toEqual(['0/kick/2', '4/snare/3', '16/kick/2', '20/snare/3']);
  });
});
