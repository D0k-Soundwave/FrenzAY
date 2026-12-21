// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-032, FMT-033. An instrument in the one sound form
// (src/core/line-form.js): its lines held as lanes, the adds-up mark
// on each step (D0k, CH 812), the buzz switched per step with its shape and
// period from the cell; the sequencer plays every instrument from the form,
// its lanes moving once a frame played, a jump to a line moving every lane
// together. Every instrument of every song the guard holds (the shipped
// songs, the starters, the Start songs, the Pro lesson song, the real PT3
// files), of the six PT3 test songs and of the instrument chips is held
// exactly: the form passes its check, gives every line as the table or the
// lanes gave it over 400 frames, and goes back to the same table.
// The whole songs play frame for frame as recorded by the foundation guard
// (tests/golden/foundation-guard*.test.js).
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const fs = require('node:fs');
const path = require('node:path');
const { describe, it, expect, load } = require('../../helpers/harness.js');
const guard = require('../../helpers/plan-guard.js');

const App = guard.app();
load('src/core/sound-lanes.js');
load('src/presets/instrument-chips.js');
const core = App.core;
const IF = core.instrumentForm;
const ROOT = path.resolve(__dirname, '..', '..', '..');

// Every instrument: [where, instrument].
function instruments() {
  const out = [];
  // Each as the editors hold it (a song holds its instruments stored, FMT-032, layout 23).
  guard.songs().forEach(([id, song]) => song.samples.forEach((s, i) => out.push([id + ' #' + i, App.core.instrumentForm.editable(s)])));
  const dir = path.join(ROOT, 'docs', 'specs', 'test-songs', 'pt3');
  fs.readdirSync(dir).filter((f) => f.endsWith('.pt3')).sort().forEach((f) => {
    App.formats.importPT3(fs.readFileSync(path.join(dir, f))).song.samples.forEach((s, i) => out.push(['test song ' + f + ' #' + i, App.core.instrumentForm.editable(s)]));
  });
  const chips = App.presets.instrumentChips;
  chips.ids.forEach((id) => out.push(['chip ' + id, chips.make(id)]));
  return out;
}
const ALL = instruments();

// A line as the cell machine reads it: the offset it uses (the noise's on a
// line with noise on, the buzz's otherwise), and an adds-up mark only where
// something is added.
function asRead(l) {
  const off = l.noise ? l.noiseOffset || 0 : l.envOffset || 0;
  return {
    volume: l.volume, slide: l.volumeSlide || 0, tone: !!l.tone, noise: !!l.noise, env: !!l.env,
    pitch: l.pitch || 0, pitchKeep: !!(l.pitch && l.pitchAccumulates), off: off, offKeep: !!(off && l.offsetAccumulates)
  };
}
// Today's table walk: one position for every field.
function tableLines(smp, n) {
  const out = [];
  let p = 0;
  for (let k = 0; k < n; k++) {
    if (p >= smp.frames.length) p = smp.loop;
    out.push(asRead(smp.frames[p]));
    p += 1;
    if (p >= smp.frames.length) p = smp.loop;
  }
  return out;
}
function laneSoundLines(smp, n) {
  const pos = core.lanePositions();
  const out = [];
  for (let k = 0; k < n; k++) { const f = core.laneFrame(smp.lanes, pos); out.push([asRead(f.line), f.shape, f.restart]); }
  return out;
}
function formLines(form, n, withShape) {
  const pos = IF.positions();
  const out = [];
  for (let k = 0; k < n; k++) { const f = IF.frame(form, pos); out.push(withShape ? [asRead(f.line), f.shape, f.restart] : asRead(f.line)); }
  require('../../helpers/song-held.js').held(global.App.core, out);
  return out;
}

describe('every instrument the tests hold, in the one sound form', () => {
  it('holds as many instruments as there are to check', () => {
    expect(ALL.length).toBeGreaterThan(150);
    // The six PT3 test songs hold 74 different samples, measured 20 December 2026; each is named here once or more.
    expect(ALL.filter(([w]) => w.startsWith('test song ')).length).toBeGreaterThan(73);
  });
  it('passes the form check', () => {
    const bad = ALL.map(([w, s]) => [w, IF.errors(IF.of(s))]).filter(([, e]) => e.length);
    expect(bad).toEqual([]);
  });
  it('gives every line as the table gave it, frame for frame over 400 frames', () => {
    const differ = ALL.filter(([, s]) => s.lanes === undefined)
      .filter(([, s]) => JSON.stringify(formLines(IF.of(s), 400)) !== JSON.stringify(tableLines(s, 400))).map(([w]) => w);
    expect(differ).toEqual([]);
  });
  it('a lane sound gives every line, shape and restart as its lanes gave them', () => {
    const lanes = { volume: { steps: [{ volume: 15 }, { volume: 12, slide: -1 }], loop: 1 },
      switches: { steps: [{ tone: true, buzz: true, restart: true }, { tone: true, noise: true }, { buzz: true }], loop: 0 },
      pitch: { steps: [4, -2, 1], hold: true, keep: true }, noise: { steps: [3, 0, -5, 2], loop: 2, keep: true },
      buzz: { steps: [7, -8], loop: 0 }, shape: { steps: [10, null, 14], loop: 1 } };
    const smp = { name: 'x', lanes: lanes };
    expect(core.laneErrors(lanes)).toEqual([]);
    expect(IF.errors(IF.of(smp))).toEqual([]);
    expect(formLines(IF.of(smp), 300, true)).toEqual(laneSoundLines(smp, 300));
  });
  it('goes back to the same table lines (as read), so a table instrument loses nothing', () => {
    const differ = ALL.filter(([, s]) => s.lanes === undefined).filter(([, s]) => {
      const t = IF.toTable(IF.of(s));
      return !t || JSON.stringify(tableLines(t, 400)) !== JSON.stringify(tableLines(s, 400));
    }).map(([w]) => w);
    expect(differ).toEqual([]);
  });
  // What the exports read of a line: every field, the adds-up marks too (a PT3 or compact line
  // writes its mark bits even where it adds nothing).
  const whole = (f) => ({ tone: !!f.tone, noise: !!f.noise, env: !!f.env, volume: f.volume, pitch: f.pitch || 0,
    noiseOffset: f.noiseOffset || 0, envOffset: f.envOffset || 0, volumeSlide: f.volumeSlide || 0,
    pitchKeep: !!f.pitchAccumulates, offsetKeep: !!f.offsetAccumulates });
  const wholeTable = (t) => t && { loop: t.loop, frames: t.frames.map(whole) };
  it('goes back to the same table field for field, the adds-up marks on lines that add nothing included', () => {
    const differ = ALL.filter(([, s]) => s.lanes === undefined)
      .filter(([, s]) => JSON.stringify(wholeTable(IF.toTable(IF.of(s)))) !== JSON.stringify(wholeTable(s))).map(([w]) => w);
    expect(differ).toEqual([]);
  });
  it('an adds-up mark on a step that adds nothing is held as { keep: true }, and plays as before', () => {
    const t = [{ tone: true, noise: false, env: false, volume: 9, pitch: 0, noiseOffset: 0, volumeSlide: 0, pitchAccumulates: true, offsetAccumulates: true },
      { tone: true, noise: true, env: false, volume: 8, pitch: 3, noiseOffset: 0, volumeSlide: 0, offsetAccumulates: true }];
    const form = IF.fromTable(t, 0);
    expect(form.lanes.pitch.steps[0]).toEqual({ keep: true });
    expect(form.lanes.buzz.steps[0]).toEqual({ keep: true });
    expect(form.lanes.noise.steps[1]).toEqual({ keep: true });
    expect(form.lanes.noise.steps[0]).toEqual({});
    expect(IF.errors(form)).toEqual([]);
    expect(formLines(form, 40)).toEqual(tableLines({ frames: t, loop: 0 }, 40));
    expect(wholeTable(IF.toTable(form))).toEqual(wholeTable({ frames: t, loop: 0 }));
  });
  it('linesOf reads an instrument\'s lines from its form: a table as it holds them, a lane sound as its lanes give them', () => {
    const differ = ALL.filter(([, s]) => s.lanes === undefined)
      .filter(([, s]) => JSON.stringify(wholeTable(IF.linesOf(s))) !== JSON.stringify(wholeTable(s))).map(([w]) => w);
    expect(differ).toEqual([]);
    const lanes = { volume: { steps: [{ volume: 15 }, { volume: 12, slide: -1 }], loop: 1 },
      switches: { steps: [{ tone: true }, { tone: true, noise: true }, { buzz: true }], loop: 0 },
      pitch: { steps: [4, -2, 0, 1], hold: true, keep: true }, noise: { steps: [3, 0, -5, 2], loop: 2, keep: true }, buzz: { steps: [7, -8], loop: 0 } };
    expect(wholeTable(IF.linesOf({ name: 'x', lanes: lanes }))).toEqual(wholeTable(core.lanesToTable(lanes)));
    const buzzy = { name: 'y', lanes: { volume: { steps: [{ volume: 15 }], loop: 0 }, shape: { steps: [10], loop: 0 } } };
    expect(core.lanesToTable(buzzy.lanes)).toBe(null);
    expect(IF.linesOf(buzzy)).toBe(null);
  });
  it('keeps the adds-up mark on each step: the samples that mix kept and unkept offsets in one lane are held', () => {
    const mixed = (lane) => {
      const marks = lane.steps.filter((x) => x.period || x.offset).map((x) => !!x.keep);
      return marks.some((m) => m) && marks.some((m) => !m);
    };
    const held = ALL.filter(([w]) => w.startsWith('test song ')).filter(([, s]) => {
      const l = IF.of(s).lanes;
      return mixed(l.pitch) || mixed(l.noise);
    });
    // 9 of the 74 test-song samples mix the marks in their pitch or noise (measured 20 December 2026).
    const names = new Set(held.map(([w]) => w));
    expect(names.size).toBeGreaterThan(8);
  });
});

describe('the form, step by step', () => {
  const lane = (steps, loop) => ({ steps: steps, loop: loop || 0 });
  it('adds a kept step to the running total and an unkept one only on its frame', () => {
    const form = { lanes: { volume: lane([15]), pitch: lane([{ period: 2, keep: true }, { period: 10 }]) } };
    const pos = IF.positions();
    const lines = [0, 1, 2, 3].map(() => IF.frame(form, pos).line);
    expect(lines.map((l) => [l.pitch, l.pitchAccumulates])).toEqual([[2, true], [10, false], [2, true], [10, false]]);
  });
  it('a held step played again adds nothing more to the total', () => {
    const kept = { lanes: { volume: lane([15]), pitch: { steps: [{ period: 3, keep: true }], hold: true } } };
    const pos = IF.positions();
    expect([0, 1, 2].map(() => IF.frame(kept, pos).line.pitch)).toEqual([3, 0, 0]);
    // An unkept held step is added again on every frame, to nothing that stays.
    const unkept = { lanes: { volume: lane([15]), pitch: { steps: [{ period: 3 }], hold: true } } };
    const at = IF.positions();
    expect([0, 1, 2].map(() => IF.frame(unkept, at).line.pitch)).toEqual([3, 3, 3]);
  });
  it('the buzz switch of a step takes the shape and period from the cell; the buzz offset counts on frames with noise off', () => {
    const form = { lanes: { volume: lane([15]), switches: lane([{ tone: true, buzz: true }, { noise: true }]), noise: lane([{}, { offset: 4, keep: true }]), buzz: lane([{ offset: -3 }, {}]) } };
    const pos = IF.positions();
    const a = IF.frame(form, pos).line;
    const b = IF.frame(form, pos).line;
    expect([a.env, a.envOffset, a.offsetAccumulates]).toEqual([true, -3, false]);
    expect([b.env, b.noise, b.noiseOffset, b.offsetAccumulates]).toEqual([false, true, 4, true]);
  });
  it('a jump to a line moves every lane together, each held at its own last step', () => {
    const form = { lanes: { volume: lane([15, 14, 13, 12, 11, 10]), pitch: lane([{ period: 1 }, { period: 2 }, { period: 3 }]) } };
    const pos = IF.positions();
    IF.jump(form, pos, 4);
    const l = IF.frame(form, pos).line;
    expect([l.volume, l.pitch]).toEqual([11, 3]);
  });
  it('refuses what an instrument cannot hold', () => {
    const why = (f) => IF.errors(f).map((e) => e.at);
    expect(why({ lanes: { volume: lane([16]) } })).toEqual(['.lanes.volume.steps[0]']);
    expect(why({ lanes: { volume: lane([{ level: 3, slide: 2 }]) } })).toEqual(['.lanes.volume.steps[0]']);
    expect(why({ lanes: { volume: lane([3]), pitch: lane([{ period: 0 }]) } })).toEqual(['.lanes.pitch.steps[0]']);
    expect(why({ lanes: { volume: lane([3]), noise: lane([{ offset: 16 }]) } })).toEqual(['.lanes.noise.steps[0]']);
    expect(why({ lanes: { volume: lane([3]), buzz: lane([{ offset: 2, keep: false }]) } })).toEqual(['.lanes.buzz.steps[0]']);
    expect(why({ lanes: { volume: lane([3]), switches: lane([{ hiss: true }]) } })).toEqual(['.lanes.switches.steps[0]']);
    expect(why({ lanes: { volume: lane([3]), shape: lane([16]) } })).toEqual(['.lanes.shape.steps[0]']);
    expect(why({ lanes: { pitch: lane([{}]) } })).toEqual(['.lanes.volume']);
    expect(why({ lanes: { volume: { steps: [1], loop: 1 } } })).toEqual(['.lanes.volume.loop']);
    expect(why({ lanes: { volume: lane([1]), echo: lane([1]) } })).toEqual(['.lanes.echo']);
    expect(why({ lanes: { volume: lane([1]) }, frames: [] })).toEqual(['.frames']);
  });
});

describe('the sequencer plays instruments from the form', () => {
  const line = (volume, more) => Object.assign({ tone: true, noise: false, env: false, volume: volume, pitch: 0, noiseOffset: 0, volumeSlide: 0 }, more || {});
  function songWith(samples, cells, rows) {
    const song = core.createSong({ rows: rows || 8, speed: 1 });
    song.samples = samples;
    cells.forEach(([ch, row, cell]) => { song.patterns[0].channels[ch][row] = cell; });
    require('../../helpers/song-held.js').held(global.App.core, song);
    return song;
  }
  it('an on/off effect\'s silent frames do not move the lanes: the sound goes on from where it stopped', () => {
    const frames = [15, 14, 13, 12, 11, 10, 9, 8].map((v) => line(v));
    const song = songWith([{ name: 'ramp', loop: 7, frames: frames }], [['1A', 0, { note: 60, sample: 0, effects: [{ type: 'onOff', on: 2, off: 2 }] }]]);
    const r = core.renderRegisterFrames(heldSong(song)).slice(0, 8).map((f) => f[8]);
    expect(r).toEqual([15, 14, 0, 0, 13, 12, 0, 0]);
  });
  it('a sound changed under a held note goes on from the same line in every lane', () => {
    const a = { name: 'a', loop: 0, frames: [15, 14, 13, 12, 11, 10].map((v) => line(v)) };
    const b = { name: 'b', loop: 0, frames: [9, 8, 7, 6, 5, 4].map((v) => line(v)) };
    const song = songWith([a, b], [['1A', 0, { note: 60, sample: 0 }], ['1A', 3, { sample: 1 }]]);
    expect(core.renderRegisterFrames(heldSong(song)).slice(0, 6).map((f) => f[8])).toEqual([15, 14, 13, 6, 5, 4]);
  });
  it('the buzz a channel would have takes the frame\'s whole buzz total, as the register does (pt3-spec 7 step 5)', () => {
    // Channel A: no buzz, a buzz offset of +8 on its line (noise off). Channel B: the buzz from its cell.
    const offset = { name: 'offset', loop: 0, frames: [line(15, { envOffset: 8 })] };
    const buzz = { name: 'buzz', loop: 0, frames: [line(15, { env: true })] };
    const song = songWith([offset, buzz], [['1A', 0, { note: 60, sample: 0 }], ['1B', 0, { note: 60, sample: 1, envelope: { shape: 8, period: 100 } }]], 2);
    const seq = core.sequenceSong(heldSong(song));
    const regs = seq.chips[0];
    const want = seq.wants[1][1].envelope;
    expect(regs[1][11] | (regs[1][12] << 8)).toBe(108);
    expect(want).toEqual({ period: 108, shape: 8 });
  });
});

// How an instrument is stored (FMT-032, the next project layout): its form's
// lanes and one label naming the editor it belongs to (D0k, 20 December
// 2026: a table or a lane sound), nothing else added; read back, it is the
// instrument the editors and the song check know, playing every frame the
// same and every export line the same.
describe('an instrument as stored: its lanes and the editor label', () => {
  const line = (volume) => ({ tone: true, noise: false, env: false, volume: volume, pitch: 0, noiseOffset: 0, volumeSlide: 0 });
  // Every field of a line, the adds-up marks too, as the exports read them.
  const whole = (f) => ({ tone: !!f.tone, noise: !!f.noise, env: !!f.env, volume: f.volume, pitch: f.pitch || 0,
    noiseOffset: f.noiseOffset || 0, envOffset: f.envOffset || 0, volumeSlide: f.volumeSlide || 0,
    pitchKeep: !!f.pitchAccumulates, offsetKeep: !!f.offsetAccumulates });
  const wholeTable = (t) => t && { loop: t.loop, frames: t.frames.map(whole) };
  const lanesKept = (s) => JSON.stringify(Object.keys(s.lanes).sort().map((k) => {
    const l = s.lanes[k];
    const steps = l.steps.map((x) => {
      if (k === 'volume') return { volume: x.volume, slide: x.slide || 0 };
      if (k === 'switches') return { tone: !!x.tone, noise: !!x.noise, buzz: !!x.buzz, restart: !!x.restart };
      return x;
    });
    return [k, steps, l.hold ? 'hold' : l.loop, !!l.keep];
  }));
  it('every instrument is stored as its form and the label, and passes the stored check', () => {
    const bad = [];
    ALL.forEach(([w, s]) => {
      const st = IF.toStored(s);
      expect(st.frames, w).toBe(undefined);
      expect(st.loop, w).toBe(undefined);
      expect(st.labels, w).toEqual({ editor: s.lanes === undefined ? 'table' : 'lanes' });
      if (IF.storedErrors(st).length) bad.push(w + ': ' + JSON.stringify(IF.storedErrors(st)[0]));
    });
    expect(bad).toEqual([]);
  });
  it('reads back as the same instrument: a table field for field, a lane sound lane for lane, and the same form to play', () => {
    const differ = [];
    ALL.forEach(([w, s]) => {
      const back = IF.fromStored(JSON.parse(JSON.stringify(IF.toStored(s))));
      const same = s.lanes === undefined
        ? JSON.stringify(wholeTable(back)) === JSON.stringify(wholeTable(s)) && back.lanes === undefined
        : back.frames === undefined && lanesKept(back) === lanesKept(s);
      const rest = Object.keys(s).filter((k) => !['frames', 'loop', 'lanes'].includes(k));
      const restSame = JSON.stringify(rest.map((k) => back[k])) === JSON.stringify(rest.map((k) => s[k])) && !('labels' in back);
      if (!same || !restSame || JSON.stringify(IF.of(back)) !== JSON.stringify(IF.of(s))) differ.push(w);
    });
    expect(differ).toEqual([]);
  });
  it('stores the same again: stored, read back and stored once more gives the same text', () => {
    const differ = ALL.filter(([, s]) => {
      const once = JSON.stringify(IF.toStored(s));
      return JSON.stringify(IF.toStored(IF.fromStored(JSON.parse(once)))) !== once;
    }).map(([w]) => w);
    expect(differ).toEqual([]);
  });
  it('a lane sound\'s adds-up mark on a lane of steps that add nothing is kept', () => {
    const s = { name: 'kept', lanes: { volume: { steps: [{ volume: 15 }], loop: 0 }, pitch: { steps: [0, 0], loop: 0, keep: true } } };
    expect(IF.fromStored(IF.toStored(s)).lanes.pitch).toEqual({ steps: [0, 0], loop: 0, keep: true });
  });
  it('refuses a stored instrument without its label, with an unknown editor, with lines left in, or with a table\'s lanes of differing lengths', () => {
    const t = IF.toStored({ name: 't', loop: 0, frames: [line(15), line(12)] });
    expect(IF.storedErrors(t)).toEqual([]);
    const without = Object.assign({}, t);
    delete without.labels;
    expect(IF.storedErrors(without).map((e) => e.at)).toContain('.labels');
    expect(IF.storedErrors(Object.assign({}, t, { labels: { editor: 'piano' } })).map((e) => e.at)).toContain('.labels.editor');
    expect(IF.storedErrors(Object.assign({}, t, { labels: { editor: 'table', more: 1 } })).map((e) => e.at)).toContain('.labels');
    expect(IF.storedErrors(Object.assign({}, t, { frames: [] })).map((e) => e.at)).toContain('.frames');
    const uneven = JSON.parse(JSON.stringify(t));
    uneven.lanes.volume.steps.push(3);
    expect(IF.storedErrors(uneven).map((e) => e.at)).toContain('.lanes');
    const shaped = JSON.parse(JSON.stringify(t));
    shaped.lanes.shape = { steps: [null, null], loop: 0 };
    expect(IF.storedErrors(shaped).map((e) => e.at)).toContain('.lanes.shape');
    expect(IF.storedErrors(IF.toStored({ name: 'l', lanes: { volume: { steps: [{ volume: 9 }], hold: true } } }))).toEqual([]);
  });
});

describe('every reader takes an instrument in either shape', () => {
  const line = (volume) => ({ tone: true, noise: false, env: false, volume: volume, pitch: 0, noiseOffset: 0, volumeSlide: 0 });
  const pairs = ALL.map(([w, s]) => [w, s, IF.toStored(s)]);
  it('isStored and editorOf: the shape and the editor, either way', () => {
    const wrong = pairs.filter(([, s, st]) => IF.isStored(s) || !IF.isStored(st) ||
      IF.editorOf(s) !== (s.lanes !== undefined ? 'lanes' : 'table') || IF.editorOf(st) !== IF.editorOf(s) ||
      core.isLaneSound(st) !== core.isLaneSound(s) || core.soundUsesBuzz(st) !== core.soundUsesBuzz(s)).map(([w]) => w);
    expect(wrong).toEqual([]);
  });
  it('linesOf, tableLines and soundLanes give the same from either shape', () => {
    const wrong = pairs.filter(([, s, st]) =>
      JSON.stringify(IF.linesOf(st)) !== JSON.stringify(IF.linesOf(s)) ||
      JSON.stringify(IF.tableLines(st)) !== JSON.stringify(IF.tableLines(s)) ||
      JSON.stringify(IF.soundLanes(st)) !== JSON.stringify(IF.soundLanes(s)) ||
      (s.lanes === undefined ? JSON.stringify(IF.tableLines(s)) !== JSON.stringify({ frames: s.frames, loop: s.loop }) || IF.soundLanes(s) !== null
        : IF.soundLanes(s) !== s.lanes || IF.tableLines(s) !== null)).map(([w]) => w);
    expect(wrong).toEqual([]);
  });
  it('the form played from either shape gives every line the same over 400 frames', () => {
    const wrong = pairs.filter(([, s, st]) => JSON.stringify(formLines(IF.of(st), 400, true)) !== JSON.stringify(formLines(IF.of(s), 400, true))).map(([w]) => w);
    expect(wrong).toEqual([]);
  });
  it('editable gives the editors\' shape; shapedLike and withLines keep the shape of the one replaced', () => {
    const wrong = pairs.filter(([, s, st]) => {
      if (IF.editable(s) !== s) return true;
      if (JSON.stringify(IF.editable(st)) !== JSON.stringify(IF.fromStored(st))) return true;
      if (JSON.stringify(IF.shapedLike(st, IF.editable(st))) !== JSON.stringify(st)) return true;
      if (IF.shapedLike(s, s) !== s) return true;
      const t = IF.linesOf(s);
      if (!t) return false;
      const a = IF.withLines(s, t.frames, t.loop);
      const b = IF.withLines(st, t.frames, t.loop);
      return IF.isStored(a) || !IF.isStored(b) || JSON.stringify(IF.toStored(a)) !== JSON.stringify(b) || IF.editorOf(b) !== 'table';
    }).map(([w]) => w);
    expect(wrong).toEqual([]);
  });
  it('withLines keeps the other fields in their order, the lines last where they were not there before', () => {
    const lane = { name: 'l', id: 4, lanes: { volume: { steps: [{ volume: 9 }], hold: true } }, envelope: { shape: 8 } };
    expect(Object.keys(IF.withLines(lane, [line(9)], 0))).toEqual(['name', 'id', 'envelope', 'frames', 'loop']);
    const table = { id: 2, name: 't', loop: 0, frames: [line(15)] };
    expect(Object.keys(IF.withLines(table, [line(3)], 0))).toEqual(['id', 'name', 'loop', 'frames']);
    const back = IF.withSoundLanes(IF.toStored(table), lane.lanes);
    expect(IF.isStored(back)).toBe(true);
    expect(IF.soundLanes(back)).toEqual(lane.lanes);
  });
});
