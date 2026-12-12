// SPDX-License-Identifier: GPL-3.0-or-later
// The chips: one table, one row per chip (ENG-016). The engine, volume.js,
// the checks, the converters and the exporters ask a chip's row instead of
// testing for the two words AY and YM; a machine row's chips point at these
// rows by id (core/machines.js).
//
// The two live rows are the song's own two words, AY (the AY-3-8912) and YM
// (the YM2149), so every saved file reads as before. Their numbers are the
// ones the app used before the table: the engine's two level tables and
// volume.js's curve, moved here and not changed. The other rows are data
// only: not live, never offered and never played; each figure in them is
// tagged, and a field nobody has a figure for is left empty and tagged A.
//
// Each row:
//   id         the word a song's target.chipType holds (live rows) or the
//              part number (rows not live)
//   kind       which kind of chip: 'ay' for the AY-3-8910 family and the
//              Yamaha parts that copy it. The fields of a kind are grouped
//              under the kind's own name (row.ay), so a chip of another
//              kind (the SAA1099, for one) is added later as a row of its
//              own kind with its own group, not forced into the AY fields.
//              The engine plays the kind 'ay' only.
//   name, maker, family
//   live       played and offered now (only AY and YM)
//   reference  the chip the app's level thresholds were set on (one row)
//   channels   voices; outputs 'separate' (one pin each) or 'mixed'
//   clock      { min, max, divider }: the input clock limits in Hz, and a
//              divider (a /SEL pin, a prescaler) as { by, set }
//   otherVoices, timers  parts of the chip that are named, not played
//   strings    the string ids of the chip's name and its description (live
//              rows); vgmType the chip type byte a .vgm file names it by
//   figures    where each number came from, by its path in the row (a path
//              covers the numbers under it): M measured, P published, C
//              computed, A assumed (docs/figures-register.md)
//   notes
//
// The kind 'ay' (row.ay):
//   levels     { fixed, table, curve }: fixed levels (16); table, the 32
//              output levels the engine plays for the 32 internal steps,
//              full level 1; curve { top, dbPerStep }, the loudness curve
//              other scales are mapped onto (volume.js: MOD volumes, MIDI
//              velocities, sample amplitudes)
//   envelope   { steps }: steps in one ramp
//   periods    { tone, noise, envelope }: bits of each period
//   noise      { bits, taps }: the noise generator's shift register
//   periodZero what a period of 0 plays as
//   shapeWrite what writing the envelope shape does
//   registers  the register order ('standard': the AY-3-8910's map)
//   readBack   what unused register bits read as
//   ports      the I/O ports the chip has
//   busWriteNs the shortest write pulse
//   faults     known faults, named
//
// The level tables are ayumi's (Peter Sovietov, MIT; its licence is quoted
// at the top of src/engine/ayumi.js), moved here from the engine.
//
// Pure: no page. Loaded at start with the core, before machines.js.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};

  // The kinds the engine plays.
  var ENGINE_KINDS = ['ay'];
  var rows = [];

  function freezeDeep(v) {
    if (v && typeof v === 'object' && !Object.isFrozen(v)) {
      Object.keys(v).forEach(function (k) { freezeDeep(v[k]); });
      Object.freeze(v);
    }
    return v;
  }

  function chip(id) {
    for (var i = 0; i < rows.length; i++) if (rows[i].id === id) return rows[i];
    return null;
  }
  function need(id) {
    var r = chip(id);
    if (!r) throw new RangeError('no such chip: ' + id);
    return r;
  }
  // A chip by its id or, failing that, by its name ('AY-3-8912'): null for none.
  function find(word) {
    var r = chip(word);
    if (r) return r;
    for (var i = 0; i < rows.length; i++) if (rows[i].name === word) return rows[i];
    return null;
  }
  function live() { return rows.filter(function (r) { return r.live; }); }
  // A chip the engine plays and a song may hold.
  function playable(id) {
    var r = chip(id);
    return !!r && r.live && ENGINE_KINDS.indexOf(r.kind) !== -1;
  }
  function reference() {
    for (var i = 0; i < rows.length; i++) if (rows[i].reference) return rows[i];
    return live()[0] || null;
  }
  // The engine's level tables, one for each playable chip: plain values, so
  // they can be written into the code the audio thread runs.
  function levelTables() {
    var out = {};
    rows.forEach(function (r) { if (playable(r.id)) out[r.id] = Array.from(r.ay.levels.table); });
    return out;
  }
  // The loudness curve of a chip (the reference chip's when none is named).
  function curve(id) {
    var r = id === undefined ? reference() : need(id);
    return r.ay.levels.curve;
  }

  function add(row) {
    if (!row || typeof row.id !== 'string' || !row.id) throw new TypeError('a chip needs an id');
    if (typeof row.kind !== 'string' || !row.kind) throw new TypeError('a chip needs a kind: ' + row.id);
    if (chip(row.id)) throw new Error('a chip is listed once: ' + row.id);
    if (!row[row.kind] || typeof row[row.kind] !== 'object') throw new TypeError('a chip holds its kind\'s fields under the kind\'s name: ' + row.id);
    var r = Object.assign({ live: false, reference: false, otherVoices: [], timers: [], figures: {}, notes: '' }, row);
    rows.push(freezeDeep(r));
    return r;
  }
  // A test adds a chip and takes it out again.
  function remove(id) {
    var i = rows.findIndex(function (r) { return r.id === id; });
    if (i !== -1) rows.splice(i, 1);
  }

  // ---- the rows ----

  var GI_SHEET = 'General Instrument AY-3-8910/8912/8913 data sheet, catalogue pages 5-18 to 5-25';
  var YM_SHEET = 'Yamaha YM2149 data sheet, catalogue LSI-2121492, September 1992';
  var AYUMI = 'ayumi by Peter Sovietov (MIT), as of 24 November 2021; its tables state no origin';
  // Figures the two live rows share.
  var LIVE_FIGURES = {
    channels: 'P: ' + GI_SHEET + ' (three channels, one output pin each)',
    'ay.levels.fixed': 'P: ' + GI_SHEET + ' (a 4-bit level)',
    'ay.levels.curve': 'P: ' + YM_SHEET + ' (a fixed level is two envelope steps of 0.841, 3 dB; docs/03-hardware-reference.md); ' +
      'volume.js\'s one curve for both chips, as before the table',
    'ay.periods': 'P: ' + GI_SHEET + ' (12-bit tone, 5-bit noise, 16-bit envelope period)',
    'ay.noise': 'P: NESdev BBS, "AY-3-8910 / YM2149 emulation", March 2019 (a 17-bit shift register, taps at bits 16 and 13); the engine\'s, from ' + AYUMI,
    'ay.periodZero': 'P: comp.sys.sinclair and comp.sys.amstrad.8bit, "AY-3-819x PSG sound generation", 1996 (measured on a scope: 0 plays as 1)',
    'ay.busWriteNs': 'A: no figure found for this part'
  };
  function figures(more) { return Object.assign({}, LIVE_FIGURES, more); }

  add({ id: 'AY', kind: 'ay', name: 'AY-3-8912', maker: 'General Instrument', family: 'AY-3-8910', live: true, reference: true,
    channels: 3, outputs: 'separate', clock: { min: 1000000, max: 2000000, divider: 'none' },
    ay: {
      levels: {
        fixed: 16,
        table: [
          0.0, 0.0,
          0.00999465934234, 0.00999465934234,
          0.0144502937362, 0.0144502937362,
          0.0210574502174, 0.0210574502174,
          0.0307011520562, 0.0307011520562,
          0.0455481803616, 0.0455481803616,
          0.0644998855573, 0.0644998855573,
          0.107362478065, 0.107362478065,
          0.126588845655, 0.126588845655,
          0.20498970016, 0.20498970016,
          0.292210269322, 0.292210269322,
          0.372838941024, 0.372838941024,
          0.492530708782, 0.492530708782,
          0.635324635691, 0.635324635691,
          0.805584802014, 0.805584802014,
          1.0, 1.0
        ],
        curve: { top: 15, dbPerStep: 3 }
      },
      envelope: { steps: 16 },
      periods: { tone: 12, noise: 5, envelope: 16 },
      noise: { bits: 17, taps: [16, 13] },
      periodZero: 1, shapeWrite: 'restarts', registers: 'standard', readBack: 'zero', ports: ['A'], busWriteNs: null, faults: []
    },
    strings: { name: 'chip.AY', text: 'convert.chip.ay' }, vgmType: 0x00,
    notes: 'The chip of the Spectrum 128K, +2, +2A and +3; the song\'s word AY',
    figures: figures({
      clock: 'P: ' + GI_SHEET + ' (clock 1 to 2 MHz)',
      'ay.levels.table': 'P: ' + AYUMI + ' (each fixed level is two equal steps)',
      'ay.envelope.steps': 'P: ' + GI_SHEET + ' ("a 16-state per cycle envelope pattern")',
      vgmType: 'P: VGM file format 1.70 (0x00, AY8910: the type the app has always written for AY)'
    }) });

  add({ id: 'YM', kind: 'ay', name: 'YM2149', maker: 'Yamaha', family: 'AY-3-8910', live: true,
    channels: 3, outputs: 'separate', clock: { min: 1000000, max: 4000000, divider: { by: 2, set: 'the /SEL pin, low' } },
    ay: {
      levels: {
        fixed: 16,
        table: [
          0.0, 0.0,
          0.00465400167849, 0.00772106507973,
          0.0109559777218, 0.0139620050355,
          0.0169985503929, 0.0200198367285,
          0.024368657969, 0.029694056611,
          0.0350652323186, 0.0403906309606,
          0.0485389486534, 0.0583352407111,
          0.0680552376593, 0.0777752346075,
          0.0925154497597, 0.111085679408,
          0.129747463188, 0.148485542077,
          0.17666895552, 0.211551079576,
          0.246387426566, 0.281101701381,
          0.333730067903, 0.400427252613,
          0.467383840696, 0.53443198291,
          0.635172045472, 0.75800717174,
          0.879926756695, 1.0
        ],
        curve: { top: 15, dbPerStep: 3 }
      },
      envelope: { steps: 32 },
      periods: { tone: 12, noise: 5, envelope: 16 },
      noise: { bits: 17, taps: [16, 13] },
      periodZero: 1, shapeWrite: 'restarts', registers: 'standard', readBack: 'as written', ports: ['A', 'B'], busWriteNs: 300, faults: []
    },
    strings: { name: 'chip.YM', text: 'convert.chip.ym' }, vgmType: 0x10,
    notes: 'The chip of the Atari ST and of YM add-ons; the song\'s word YM. The /SEL divider is not used on any Spectrum board found',
    figures: figures({
      clock: 'P: ' + YM_SHEET + ', page 10 (input 1 to 4 MHz, at most 2 MHz with /SEL high; /SEL low halves the clock)',
      'ay.levels.table': 'P: ' + AYUMI,
      'ay.envelope.steps': 'P: ' + YM_SHEET + ' (a 5-bit envelope counter, 32 steps)',
      'ay.busWriteNs': 'P: ' + YM_SHEET + ', page 10 (write pulse 300 ns to 10,000 ns)',
      vgmType: 'P: VGM file format 1.70 (0x10, YM2149)'
    }) });

  // ---- rows as data only: not live, not offered, not played ----

  // An AY-kind group with every field empty, for the rows below to fill
  // where a figure is known.
  function unknownAy(more) {
    return Object.assign({ levels: { fixed: null, table: null, curve: null }, envelope: { steps: null },
      periods: { tone: null, noise: null, envelope: null }, noise: { bits: null, taps: null },
      periodZero: null, shapeWrite: null, registers: null, readBack: null, ports: null, busWriteNs: null, faults: [] }, more);
  }
  var NOT_KNOWN = 'A: no figure found; left empty';

  add({ id: 'AY-3-8910', kind: 'ay', name: 'AY-3-8910', maker: 'General Instrument', family: 'AY-3-8910',
    channels: 3, outputs: 'separate', clock: { min: 1000000, max: 2000000, divider: 'none' }, vgmType: null,
    ay: unknownAy({
      levels: { fixed: 16, table: null, curve: null }, envelope: { steps: 16 }, periods: { tone: 12, noise: 5, envelope: 16 },
      noise: { bits: 17, taps: [16, 13] }, periodZero: 1, registers: 'standard', readBack: 'zero', ports: ['A', 'B']
    }),
    notes: 'The 40-pin part: the 8912 in a larger package with a second I/O port. Said to sound the same as the 8912 (Ed Brindley, ' +
      '"AY/YM differences", 5 April 2018), not measured; its level table is left empty, not copied from the 8912',
    figures: {
      channels: 'P: ' + GI_SHEET, clock: 'P: ' + GI_SHEET + ' (clock 1 to 2 MHz)',
      'ay.levels.fixed': 'P: ' + GI_SHEET + ' (a 4-bit level)', 'ay.levels.table': NOT_KNOWN + ' (no measured table for this part)',
      'ay.levels.curve': NOT_KNOWN, 'ay.envelope.steps': 'P: ' + GI_SHEET + ' ("a 16-state per cycle envelope pattern")',
      'ay.periods': 'P: ' + GI_SHEET, 'ay.noise': 'P: NESdev BBS, "AY-3-8910 / YM2149 emulation", March 2019',
      'ay.periodZero': 'P: comp.sys.sinclair and comp.sys.amstrad.8bit, "AY-3-819x PSG sound generation", 1996',
      'ay.shapeWrite': NOT_KNOWN, 'ay.readBack': 'P: MAME ay8910.cpp comments (unused bits read back as 0, tested on hardware)',
      'ay.busWriteNs': NOT_KNOWN, vgmType: NOT_KNOWN + ' (no .vgm is written for a chip not live)'
    } });

  add({ id: 'AY-3-8913', kind: 'ay', name: 'AY-3-8913', maker: 'General Instrument', family: 'AY-3-8910',
    channels: 3, outputs: 'separate', clock: { min: 1000000, max: 2000000, divider: 'none' }, vgmType: null,
    ay: unknownAy({
      levels: { fixed: 16, table: null, curve: null }, envelope: { steps: 16 }, periods: { tone: 12, noise: 5, envelope: 16 },
      registers: 'standard', ports: [], faults: ['bass envelopes distorted', 'noise faults with /RESET tied high', 'a short leak at note start when muted']
    }),
    notes: 'The 24-pin part with a chip select and no I/O ports (the Apple II Mockingboard)',
    figures: {
      channels: 'P: ' + GI_SHEET, clock: 'P: ' + GI_SHEET + ' (clock 1 to 2 MHz)',
      'ay.levels.fixed': 'P: ' + GI_SHEET + ' (a 4-bit level)', 'ay.levels.table': NOT_KNOWN, 'ay.levels.curve': NOT_KNOWN,
      'ay.envelope.steps': 'P: ' + GI_SHEET, 'ay.periods': 'P: ' + GI_SHEET,
      'ay.noise': NOT_KNOWN, 'ay.periodZero': NOT_KNOWN, 'ay.shapeWrite': NOT_KNOWN, 'ay.readBack': NOT_KNOWN, 'ay.busWriteNs': NOT_KNOWN,
      vgmType: NOT_KNOWN + ' (no .vgm is written for a chip not live)'
    } });

  add({ id: 'AY8930', kind: 'ay', name: 'AY8930', maker: 'Microchip', family: 'AY-3-8910',
    channels: 3, outputs: 'separate', clock: { min: null, max: null, divider: null }, vgmType: null,
    ay: unknownAy({ registers: 'standard' }),
    notes: 'Mostly backward compatible; an expanded mode gives each channel its own envelope, wider periods and levels and a duty cycle ' +
      'of 3.125% to 96.875% (MAME ay8910.cpp comments; Wikipedia, "General Instrument AY-3-8910"). The widths are not recorded',
    figures: {
      channels: 'P: MAME ay8910.cpp comments (backward compatible: three channels)', 'clock.min': NOT_KNOWN, 'clock.max': NOT_KNOWN, 'clock.divider': NOT_KNOWN,
      'ay.levels.fixed': NOT_KNOWN + ' (wider in the expanded mode; not recorded)', 'ay.levels.table': NOT_KNOWN, 'ay.levels.curve': NOT_KNOWN,
      'ay.envelope.steps': NOT_KNOWN, 'ay.periods': NOT_KNOWN + ' (wider in the expanded mode; not recorded)', 'ay.noise': NOT_KNOWN,
      'ay.periodZero': NOT_KNOWN, 'ay.shapeWrite': NOT_KNOWN, 'ay.readBack': NOT_KNOWN, 'ay.ports': NOT_KNOWN, 'ay.busWriteNs': NOT_KNOWN,
      vgmType: NOT_KNOWN + ' (no .vgm is written for a chip not live)'
    } });

  var YM3439_SHEET = 'Yamaha YM3439 data sheet, catalogue LSI-2134392, June 1991';
  add({ id: 'YM3439', kind: 'ay', name: 'YM3439', maker: 'Yamaha', family: 'AY-3-8910',
    channels: 3, outputs: 'separate', clock: { min: 1000000, max: 4000000, divider: { by: 2, set: 'the /SEL pin, low' } }, vgmType: null,
    ay: unknownAy({
      levels: { fixed: 16, table: null, curve: null }, envelope: { steps: 32 }, periods: { tone: 12, noise: 5, envelope: 16 },
      registers: 'standard', ports: ['A', 'B']
    }),
    notes: 'The CMOS YM2149, register compatible with it, with the same 5-bit envelope and level converter; no measured level table',
    figures: {
      channels: 'P: ' + YM3439_SHEET, clock: 'P: ' + YM3439_SHEET + ' (the same clock limits and /SEL as the YM2149)',
      'ay.levels.fixed': 'P: ' + YM3439_SHEET + ' (register compatible with the YM2149)', 'ay.levels.table': NOT_KNOWN, 'ay.levels.curve': NOT_KNOWN,
      'ay.envelope.steps': 'P: ' + YM3439_SHEET + ' (a 32-count envelope)', 'ay.periods': 'P: ' + YM3439_SHEET + ' (register compatible with the YM2149)',
      'ay.noise': NOT_KNOWN, 'ay.periodZero': NOT_KNOWN, 'ay.shapeWrite': NOT_KNOWN, 'ay.readBack': NOT_KNOWN, 'ay.busWriteNs': NOT_KNOWN,
      vgmType: NOT_KNOWN + ' (no .vgm is written for a chip not live)'
    } });

  var YM2203_SHEET = 'Yamaha YM2203 data sheet, November 1989';
  add({ id: 'YM2203-SSG', kind: 'ay', name: 'YM2203 SSG', maker: 'Yamaha', family: 'AY-3-8910',
    channels: 3, outputs: null, clock: { min: null, max: null, divider: { by: [4, 2, 1], set: 'registers 0x2D to 0x2F; 4 at power-on' } }, vgmType: null,
    ay: unknownAy({ periods: { tone: 12, noise: 5, envelope: 16 }, registers: 'standard' }),
    otherVoices: [{ name: 'FM', count: null }], timers: null,
    notes: 'The sound part of the YM2203 (OPN) that copies the YM2149; the FM voices and the timers are named, not played',
    figures: {
      channels: 'P: ' + YM2203_SHEET + ' (the square wave part is compatible with the YM2149 and the AY-3-8910 and 8912)',
      outputs: NOT_KNOWN + ' (the YM2608 mixes it to one pin; the YM2203 not recorded)', 'clock.min': NOT_KNOWN, 'clock.max': NOT_KNOWN,
      'clock.divider': 'P: ' + YM2203_SHEET + '; YM2608 application manual (the prescaler: 1/4, 1/2 or 1/1, 1/4 at power-on)',
      'ay.levels.fixed': NOT_KNOWN, 'ay.levels.table': NOT_KNOWN, 'ay.levels.curve': NOT_KNOWN, 'ay.envelope.steps': NOT_KNOWN,
      'ay.periods': 'C: software compatible with the YM2149 [P: ' + YM2203_SHEET + '], so the YM2149\'s widths', 'ay.noise': NOT_KNOWN,
      'ay.periodZero': NOT_KNOWN, 'ay.shapeWrite': NOT_KNOWN, 'ay.readBack': NOT_KNOWN, 'ay.ports': NOT_KNOWN, 'ay.busWriteNs': NOT_KNOWN,
      'otherVoices.0.count': NOT_KNOWN + ' (the FM voices are not counted here)', timers: NOT_KNOWN + ' (it has timers; not recorded)',
      vgmType: NOT_KNOWN + ' (no .vgm is written for a chip not live)'
    } });

  core.chips = Object.freeze({ all: function () { return rows.slice(); }, chip: chip, need: need, find: find, live: live, playable: playable,
    reference: reference, levelTables: levelTables, curve: curve, add: add, remove: remove });
})();
