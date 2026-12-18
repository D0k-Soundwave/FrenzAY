// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: ENG-016, ENG-014. The frame hand-over (the foundation's frame model):
// what passes from a producer (the sequencer, the planner) to every
// consumer (the exporters, the WAV, the stems).
//   The base frame: for each chip, for each frame, 14 register values
//     applied together at the frame's start; 255 in register 13 means "do
//     not write the shape". One module owns that shape.
//   Extras: a list beside the frames for further writes inside a frame and
//     for timed voices. It is empty for every song today, and every
//     producer's result says so (extras: none).
//   Each exporter has one "can I hold this?" check. What it cannot write
//     (any extra, or more than one chip where it holds one) is refused with
//     a plain reason, never dropped silently. The two-chip .tap, stream
//     and game builds that used to keep chip 0 alone (audit row F01) are
//     now refused with that reason.
//   Nothing plays extras yet (ENG-014 is v2).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/core/song.js');
const { loadApp } = require('../../../scripts/app-loader.js');
const App = loadApp(['formats', 'export', 'optimise', 'fixes', 'musicxml']);
const core = App.core;
const F = App.formats;
const frame = core.frame;

const oneWrite = () => ({ kind: 'write', chip: 0, frame: 0, at: 10000, register: 8, value: 15 });
const oneVoice = () => ({ kind: 'voice', chip: 0, frame: 0, register: 8, rate: 15625, table: [0, 15] });

function songOf(chips) {
  const s = core.createSong({ target: { machine: 'ZX128', chips } });
  s.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
  if (chips > 1) s.patterns[0].channels['2A'][0] = { note: 67, sample: 0 };
  return s;
}
// A producer's result with one extra added, as a later sequencer might give.
function withExtras(heard, list) {
  const out = Object.assign({}, heard);
  out.extras = list || [oneWrite()];
  return out;
}

describe('the base frame: one module owns its shape', () => {
  it('14 registers, the shape in register 13, 255 for "do not write"', () => {
    expect(frame.REGISTERS).toBe(14);
    expect(frame.SHAPE).toBe(13);
    expect(frame.NO_WRITE).toBe(255);
  });
  it('a blank frame: every register 0 and the shape not written', () => {
    const b = frame.blank();
    expect(b.length).toBe(14);
    expect(Array.from(b.slice(0, 13))).toEqual(new Array(13).fill(0));
    expect(b[13]).toBe(255);
  });
  it('copy and compare', () => {
    const a = frame.blank();
    a[0] = 0x1c; a[8] = 15;
    const c = frame.copy(a);
    expect(c === a).toBe(false);
    expect(frame.same(a, c)).toBe(true);
    c[13] = 4;
    expect(frame.same(a, c)).toBe(false);
    expect(frame.isFrame(a)).toBe(true);
    expect(frame.isFrame([1, 2, 3])).toBe(false);
  });
  it('the sequencer makes frames of exactly that shape, one list for each chip', () => {
    const heard = core.sequenceSong(songOf(2));
    expect(heard.chips.length).toBe(2);
    heard.chips.forEach((list) => list.forEach((r) => expect(frame.isFrame(r)).toBe(true)));
  });
});

describe('extras: a list beside the frames, empty today', () => {
  it('"none" is one empty list that cannot be changed', () => {
    expect(Array.isArray(frame.NONE)).toBe(true);
    expect(frame.NONE.length).toBe(0);
    expect(Object.isFrozen(frame.NONE)).toBe(true);
    expect(frame.extrasOf({})).toBe(frame.NONE);
    expect(frame.extrasOf(null)).toBe(frame.NONE);
    expect(frame.hasExtras({ extras: frame.NONE })).toBe(false);
    expect(frame.hasExtras({ extras: [oneWrite()] })).toBe(true);
    expect(frame.hasExtras({ extras: frame.NONE, outro: { extras: [oneWrite()] } })).toBe(true);
  });
  it('an entry is a further write or a timed voice, tied to a chip and a frame', () => {
    expect(frame.EXTRA_KINDS).toEqual(['write', 'voice']);
    expect(frame.isExtra(oneWrite())).toBe(true);
    expect(frame.isExtra(oneVoice())).toBe(true);
    // registers beyond 13 are allowed (port A data is register 14)
    expect(frame.isExtra(Object.assign(oneWrite(), { register: 14 }))).toBe(true);
    expect(frame.isExtra(Object.assign(oneWrite(), { register: 16 }))).toBe(false);
    expect(frame.isExtra(Object.assign(oneWrite(), { value: 256 }))).toBe(false);
    expect(frame.isExtra(Object.assign(oneWrite(), { at: -1 }))).toBe(false);
    expect(frame.isExtra(Object.assign(oneWrite(), { kind: 'other' }))).toBe(false);
    expect(frame.isExtra(Object.assign(oneVoice(), { table: [] }))).toBe(false);
    expect(frame.isExtra(Object.assign(oneVoice(), { rate: 0 }))).toBe(false);
  });
  it('every producer\'s result carries "extras: none"', () => {
    const heard = core.sequenceSong(songOf(1));
    expect(heard.extras).toBe(frame.NONE);
    expect(heard.outro.extras).toBe(frame.NONE);
    const twice = core.sequenceSong(songOf(2));
    expect(twice.extras).toBe(frame.NONE);
    const planned = App.allocator.plan({ machine: 'ZX128', length: 10, parts: {} });
    expect(planned.extras).toBe(frame.NONE);
  });
});

describe('the shared check: what a consumer can hold', () => {
  it('holds one chip and no extras: a one-chip song with none passes', () => {
    expect(frame.canHold({ chips: 1, extras: false }, { chips: [[]], extras: frame.NONE })).toEqual({ ok: true });
    expect(frame.canHold({ chips: 1, extras: false }, { chips: 1 })).toEqual({ ok: true });
  });
  it('refuses an extra with its reason, never drops it', () => {
    const r = frame.canHold({ chips: 1, extras: false }, { chips: 1, extras: [oneWrite()] });
    expect(r.ok).toBe(false);
    expect(r.what).toBe('extras');
    expect(r.id).toBe('export.reason.extras');
    expect(typeof r.error).toBe('string');
    expect(r.error.length > 0).toBe(true);
  });
  it('refuses a second chip with the worded reason "it uses more than one chip"', () => {
    const r = frame.canHold({ chips: 1, extras: false }, { chips: 2 });
    expect(r.ok).toBe(false);
    expect(r.what).toBe('chips');
    expect(r.id).toBe('export.reason.chips');
    expect(r.error).toBe('it uses more than one chip');
  });
  it('a consumer may name its own reason ids', () => {
    const r = frame.canHold({ chips: 1, extras: false, reasons: { chips: 'limit.chips' } }, { chips: 3 });
    expect(r.id).toBe('limit.chips');
    expect(r.values).toEqual({ n: 3 });
  });
});

describe('each exporter has one "can I hold this?" check', () => {
  const ONE_CHIP = ['psg', 'ym', 'vgm', 'spectrum', 'game', 'compact', 'pt3'];
  const ANY_CHIPS = ['wav', 'stems'];
  it('every exporter lists its check', () => {
    for (const id of ONE_CHIP.concat(ANY_CHIPS)) expect(typeof F.holds[id], id).toBe('function');
  });
  it('each refuses extras with its reason (nothing plays or writes them yet)', () => {
    for (const id of ONE_CHIP.concat(ANY_CHIPS)) {
      for (const extra of [oneWrite(), oneVoice()]) {
        const r = F.holds[id]({ chips: 1, extras: [extra] });
        expect(r.ok, id).toBe(false);
        expect(r.what, id).toBe('extras');
        expect(r.error.length > 0, id).toBe(true);
      }
    }
  });
  it('each passes a one-chip song with no extras', () => {
    const heard = core.sequenceSong(songOf(1));
    for (const id of ONE_CHIP.concat(ANY_CHIPS)) expect(F.holds[id](heard).ok, id).toBe(true);
  });
  it('those that write one chip refuse two, with the reason; the WAV and the stems hold both', () => {
    const heard = core.sequenceSong(songOf(2));
    for (const id of ONE_CHIP) {
      const r = F.holds[id](heard);
      expect(r.ok, id).toBe(false);
      expect(r.what, id).toBe('chips');
    }
    expect(F.holds.pt3(heard).id).toBe('limit.chips');
    // every refusal's words are in the string table (stand-ins until worded)
    expect(App.ui.hasString('export.reason.extras')).toBe(true);
    expect(App.ui.hasString('pt3.limit.extras')).toBe(true);
    expect(F.holds.psg(heard).id).toBe('export.reason.chips');
    for (const id of ANY_CHIPS) expect(F.holds[id](heard).ok, id).toBe(true);
  });
});

describe('the writers refuse what they cannot hold, and write the rest as before', () => {
  const heard = core.sequenceSong(songOf(1));
  const two = core.sequenceSong(songOf(2));
  it('PSG, YM and VGM given the whole result: the same bytes as from the frames', () => {
    const same = (a, b) => expect(Array.from(a.bytes)).toEqual(Array.from(b.bytes));
    same(F.exportPSG(heard), F.exportPSG(heard.frames));
    same(F.exportYM(heard, { loopFrame: heard.loopFrame }), F.exportYM(heard.frames, { loopFrame: heard.loopFrame }));
    same(F.exportVGM(heard, { loopFrame: heard.loopFrame }), F.exportVGM(heard.frames, { loopFrame: heard.loopFrame }));
  });
  it('PSG, YM and VGM refuse extras and a second chip', () => {
    for (const write of [F.exportPSG, F.exportYM, F.exportVGM]) {
      const r = write(withExtras(heard));
      expect(r.ok).toBe(false);
      expect(r.what).toBe('extras');
      const c = write(two);
      expect(c.ok).toBe(false);
      expect(c.what).toBe('chips');
      expect(c.error).toBe('it uses more than one chip');
    }
  });
  it('the WAV and the stems refuse extras', () => {
    const w = F.exportWAVChips(withExtras(heard), { sampleRate: 44100, rate: 50, clock: 1773400 });
    expect(w.ok).toBe(false);
    expect(w.what).toBe('extras');
    const s = F.exportStems(withExtras(heard), {});
    expect(s.ok).toBe(false);
    expect(s.what).toBe('extras');
  });
});

describe('audit row F01: a two-chip song is refused with the reason, not cut to chip 0', () => {
  const two = songOf(2);
  it('the Spectrum build (.tap, .tzx, the stream form)', () => {
    const sp = F.buildSpectrum(two, {});
    expect(sp.ok).toBe(false);
    expect(sp.id).toBe('export.reason.chips');
    expect(sp.error).toBe('it uses more than one chip');
    const tap = F.exportTap(two, { name: 'two' });
    expect(tap.ok).toBe(false);
    expect(tap.error).toBe('it uses more than one chip');
  });
  it('the game build (.asm and .bin)', () => {
    const g = F.buildGame(two, { target: 'ZX128', address: 32768 });
    expect(g.ok).toBe(false);
    expect(g.id).toBe('export.reason.chips');
  });
  it('the .xay still refuses it, as before', () => {
    const x = F.exportXay(two, {});
    expect(x.ok).toBe(false);
    expect(x.id).toBe('export.reason.chips');
  });
  it('the export dialog says why', () => {
    const model = App.ui.exportModel;
    const out = model.makeFiles(two, model.cleanChoice({ target: 'ZX128', files: ['tap', 'psg', 'ym', 'vgm'], own: true }), {});
    expect(out.files.length).toBe(0);
    for (const id of ['tap', 'psg', 'ym', 'vgm']) {
      const e = out.errors.find((x) => x.id === id);
      expect(!!e, id).toBe(true);
      expect(e.error, id).toMatch(/more than one chip/);
    }
  });
});
