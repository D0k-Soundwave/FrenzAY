// SPDX-License-Identifier: GPL-3.0-or-later
// The machines: the one table every list of machines comes from (ENG-010,
// ENG-011, ENG-012, ENG-013, ENG-016; docs/design/machines.md). One row
// holds everything the app knows about a machine, and nothing about a
// machine is kept anywhere else: the chip clocks (core.CLOCKS) and the frame
// timing (core.FRAME_TIMING) are read-outs of the rows, made again whenever
// a row is added or taken out. The Export dialog's target picker, Settings'
// Made for and Files to export, the files each machine takes, the planner,
// the exporters and the converters all read it, so a machine is added by
// adding its row (and its player), with no screen changed.
//
// Each row:
//   id            the song's target.machine
//   name          the machine's own name (not shown: the screens show the
//                 string table's words)
//   release       '1', '1.1' or 'later'
//   live          offered in the lists now
//   as            a machine that plays exactly as another and is listed
//                 under it (its timing is the other row's)
//   pipeline      which export pipeline serves it: 'spectrum' for the
//                 release-1 rows; each other machine names its own, served
//                 by nothing yet
//   processor     'Z80' or '68000'; cpuClock its clock in Hz
//   chip          the built-in chip, as the machine's own word; chipClock
//                 its clock in Hz (null where not yet known); chips how many
//                 are built in; chipList the built-in chips, each
//                 { chip, clock, modes }: chip is a row of the chip table
//                 (core/chips.js) by its id, and modes the chips a machine
//                 can switch it between. A row added with no chipList gets
//                 one from its chip word, read as a chip's id or name; a
//                 chip the table does not hold is refused
//   chipsMost     chips with the add-ons of ENG-013; chipAddOns each
//                 { name, chips, select } (select: how a chip is picked)
//   chipAccess    how the processor reaches the chip: { by: 'ports',
//                 select, write, read }, { by: 'memory', ... } or
//                 { by: 'the 8255' }; null where not yet known
//   frame         its own frame timing: { by: 'screen' (the screen
//                 interrupt), cpuClock, tstates }; null for a row that plays
//                 as another or whose timing is not yet known
//   frameRate     frames a second; frameModes the rates a machine with two
//                 TV modes has; frameT one frame in processor T-states (the
//                 frame's own for the live rows, otherwise cpuClock /
//                 frameRate rounded [C]; null without both)
//   timers        timers a player may use (names)
//   dacPorts      sample playback ports (release 2, ENG-013; names)
//   stereo        'song' (the song chooses, ENG-004) or 'machine'
//   output        the output stage between the chip and the listener:
//                 { lowPassHz }, read by the engine for live playback, the
//                 offline render and WAV; null where not yet known
//   settingsRegisters  machine registers a player sets at Start
//   memory        { ram, banks, bankBytes, romTop } where known;
//                 contendedFrom the first T-state of a frame at which slow
//                 memory can be held up (null where none is)
//   containers    the tape or disk forms; files the files Settings offers
//                 to tick for it, in the board's order (none for a row not
//                 offered); formats and players the export formats and
//                 players that serve it
//   formatLetter  the letter before AY of its member of our AY format
//                 family (foundation.md 2.2, ADR-0038): one capital letter,
//                 written first in the file head and read back to choose
//                 the machine part (formats.ayFamily); X for the Spectrum
//                 rows; null for a machine whose member is not yet named
//   storage       storage add-ons it may have (data only: nothing is played
//                 or exported from them yet)
//   exportName    the string id of its name in the Export dialog;
//                 helpName the machine's key in the help cards' units
//                 (src/ui/help/units.js)
//   figures       where each number came from, by its path in the row (a
//                 path covers the numbers under it): M measured, P
//                 published, C computed, A assumed (docs/figures-register.md)
//   notes
//
// A row added with no files has none, and names no pipeline: nothing
// is taken from the Spectrum's.
//
// The output stage. The 128K's chip output is AC-coupled on its way out,
// and its sound reached the listener through the TV's FM sound channel
// (the MC1376 FM modulator, IC38 [P: ZX Spectrum 128 Service Manual]).
// The coupling is the steady offset the engine already removes (ayumi's
// own DC filter, a 1,024-sample running mean [P: ayumi.c, true-grue]).
// No measured response of the whole path is published; the one modelled
// treble limit found is Fuse's TV-speaker model, a first-order low-pass at
// 10,000 Hz, which its authors call "a mild, representative" response
// [P: Fuse emulator, sound/tv_filter.h and tv_filter.c, 2026]. That is
// used here for the 128K as a stand-in [A] (ruled 1 December 2026): an
// emulator's model, not a measurement of the machine, kept until one is. Its 100 Hz high-pass is a TV loudspeaker's, not
// the machine's, and is not taken: it would thin the bass of every note
// under it. The Pentagon's own audio output has no published figure; it
// takes the 128K's [A] until measured.
//
// Pure: no page. Loaded at start with the core, before tuning.js.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var core = App.core = App.core || {};

  // The .tzx is the .tap's tape in another container (FMT-028).
  var SPECTRUM_FILES = ['tap', 'tzx', 'pt3', 'asm', 'wav', 'xay'];
  var SPECTRUM_PORTS = { by: 'ports', select: 0xFFFD, write: 0xBFFD, read: 0xFFFD };
  var rows = [];

  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function machine(id) {
    for (var i = 0; i < rows.length; i++) if (rows[i].id === id) return rows[i];
    return null;
  }
  // The row whose timing a row plays at: its own, or the row it plays as.
  function timed(row) { return row.as ? machine(row.as) || row : row; }

  function frameT(row) {
    var t = timed(row);
    if (row.live && t.frame) return t.frame.tstates;
    return row.cpuClock > 0 && row.frameRate > 0 ? Math.round(row.cpuClock / row.frameRate) : null;
  }

  function freezeDeep(v) {
    if (v && typeof v === 'object' && !Object.isFrozen(v)) {
      Object.keys(v).forEach(function (k) { freezeDeep(v[k]); });
      Object.freeze(v);
    }
    return v;
  }

  // The read-outs: each row's chip clock (a row that plays as another is
  // listed under it) and each row's own frame timing, in the table's order.
  function readOuts() {
    var clocks = {};
    var timing = {};
    rows.forEach(function (r) {
      if (!r.as && r.chipClock > 0) clocks[r.id] = r.chipClock;
      if (r.frame) timing[r.id] = Object.freeze({ cpuClock: r.frame.cpuClock, tstates: r.frame.tstates });
    });
    core.CLOCKS = Object.freeze(clocks);
    core.FRAME_TIMING = Object.freeze(timing);
  }

  // A chip word read as a chip row's id or name: the row's id.
  function chipId(word, machineId) {
    var c = core.chips.find(word);
    if (!c) throw new RangeError('no such chip: ' + word + ' (' + machineId + ')');
    return c.id;
  }

  function add(row) {
    if (!row || typeof row.id !== 'string' || !row.id) throw new TypeError('a machine needs an id');
    if (rows.some(function (r) { return r.id === row.id; })) throw new Error('a machine is listed once: ' + row.id);
    var r = Object.assign({ live: false, as: null, pipeline: null, frame: null, output: null, contendedFrom: null, chips: 1, chipsMost: 1,
      chipAddOns: [], chipAccess: null, timers: [], dacPorts: [], stereo: null, settingsRegisters: [], memory: null,
      containers: [], files: [], formats: [], players: [], storage: [], formatLetter: null, figures: {}, notes: '' }, row);
    if (r.formatLetter !== null && !(typeof r.formatLetter === 'string' && /^[A-Z]$/.test(r.formatLetter))) {
      throw new RangeError('a format letter is one capital letter: ' + row.id);
    }
    if (!own(row, 'chipList')) r.chipList = r.chip !== undefined ? [{ chip: chipId(r.chip, row.id), clock: r.chipClock === undefined ? null : r.chipClock }] : [];
    r.chipList.forEach(function (c) {
      [c.chip].concat(c.modes || []).forEach(function (id) { if (!core.chips.chip(id)) throw new RangeError('no such chip: ' + id + ' (' + row.id + ')'); });
    });
    if (r.frameRate === undefined && r.frame && r.frame.tstates > 0) r.frameRate = r.frame.cpuClock / r.frame.tstates;
    if (row.frameT === undefined) r.frameT = frameT(r);
    rows.push(freezeDeep(r));
    readOuts();
    return r;
  }

  // The figures shared by the rows of the Spectrum family.
  var Z80_128K = 'P: World of Spectrum 128K reference; docs/03-hardware-reference.md';
  var SPECTRUM_FIGURES = {
    chipsMost: 'P: ENG-013, TurboSound adds a second chip',
    'chipAddOns.0.chips': 'P: ENG-013, TurboSound adds a second chip',
    'chipAddOns.0.select': 'A: the values written to #FFFD to pick a TurboSound chip, not yet checked against a source; data only',
    chipAccess: 'P: docs/03-hardware-reference.md, Spectrum 128K ports',
    output: 'A: Fuse\'s TV-speaker low-pass as a stand-in for the 128K\'s output (ruled 1 December 2026)'
  };
  function figures(more) { return Object.assign({}, SPECTRUM_FIGURES, more); }
  var TURBOSOUND = [{ name: 'TurboSound', chips: 2, select: { port: 0xFFFD, values: [0xFF, 0xFE] } }];
  var MEMORY_128K = { ram: 131072, banks: 8, bankBytes: 16384, romTop: 16384 };
  var SPECTRUM_EXPORT = { pipeline: 'spectrum', containers: ['tap', 'tzx'], files: SPECTRUM_FILES, formats: ['xay'], formatLetter: 'X', players: ['compact', 'stream'],
    storage: ['DivMMC', 'DivIDE'], chipAddOns: TURBOSOUND, chipAccess: SPECTRUM_PORTS, stereo: 'song', timers: [], settingsRegisters: [] };
  function spectrum(row) {
    var copy = JSON.parse(JSON.stringify(SPECTRUM_EXPORT));
    return Object.assign(copy, row);
  }

  // The 128K's output stage (see above), a stand-in [A]; the +2A/+3 and the Pentagon take it too.
  var OUTPUT_128K = { lowPassHz: 10000 };
  var FRAME_128K = { by: 'screen', cpuClock: 3546900, tstates: 70908 };
  add(spectrum({ id: 'ZX128', name: 'ZX Spectrum 128K, +2', release: '1', live: true, chip: 'AY-3-8912', chipClock: 1773400,
    processor: 'Z80', cpuClock: 3546900, frame: FRAME_128K, chips: 1, chipsMost: 2,
    dacPorts: ['SpecDrum', 'Covox', 'Soundrive'], contendedFrom: 14361, output: OUTPUT_128K, memory: MEMORY_128K,
    exportName: 'export.target.128k', helpName: '128k', notes: 'Banks 1, 3, 5, 7 slower to read; TurboSound adds a second chip',
    figures: figures({
      cpuClock: Z80_128K, frame: Z80_128K + ' (228 x 311 T-states a frame)',
      frameRate: 'C: frame.cpuClock / frame.tstates = 3,546,900 / 70,908', frameT: 'C: frame.tstates',
      chipClock: 'P: docs/figures-register.md, 128K chip clock (half the processor clock is 1,773,450 [C]; kept at 1,773,400)',
      'chipList.0.clock': 'P: as chipClock', chips: 'P: one AY-3-8912 built in, docs/03-hardware-reference.md',
      contendedFrom: 'P: World of Spectrum 128K reference',
      memory: 'P: World of Spectrum 128K reference: eight 16 KB banks above the 16 KB ROM; the Spectrum exporter\'s own figures'
    }) }));
  add(spectrum({ id: 'ZX2A', name: 'ZX Spectrum +2A, +3', release: '1', live: true, as: 'ZX128', chip: 'AY-3-8912', chipClock: 1773400,
    processor: 'Z80', cpuClock: 3546900, frameRate: 3546900 / 70908, chips: 1, chipsMost: 2,
    dacPorts: ['SpecDrum', 'Covox', 'Soundrive'], contendedFrom: 14361, output: OUTPUT_128K, memory: MEMORY_128K,
    exportName: 'export.target.128k', helpName: '128k', notes: 'Slower banks 4 to 7; plays as the 128K',
    figures: figures({
      cpuClock: Z80_128K, frameRate: 'C: the 128K\'s frame, 3,546,900 / 70,908 (plays as the 128K)', frameT: 'C: the 128K\'s frame.tstates',
      chipClock: 'P: docs/design/machines.md, as the 128K', 'chipList.0.clock': 'P: as chipClock', chips: 'P: docs/design/machines.md',
      contendedFrom: 'A: the 128K\'s, as the machine plays as the 128K', memory: 'P: World of Spectrum +2A/+3 reference: eight 16 KB banks'
    }) }));
  add(spectrum({ id: 'PENTAGON', name: 'Pentagon 128', release: '1', live: true, chip: 'AY-3-8910/8912', chipClock: 1750000, chipList: [{ chip: 'AY', clock: 1750000 }],
    processor: 'Z80', cpuClock: 3500000, frame: { by: 'screen', cpuClock: 3500000, tstates: 71680 }, chips: 1, chipsMost: 2,
    dacPorts: ['Covox', 'Soundrive'], output: OUTPUT_128K, memory: MEMORY_128K, exportName: 'export.target.pentagon', helpName: 'pentagon', notes: 'No slow memory',
    figures: figures({
      cpuClock: 'P: docs/17-hover-help.md, section 3', frame: 'P: docs/17-hover-help.md, section 3',
      frameRate: 'C: frame.cpuClock / frame.tstates = 3,500,000 / 71,680', frameT: 'C: frame.tstates',
      chipClock: 'P: docs/03-hardware-reference.md, Clocks', 'chipList.0.clock': 'P: as chipClock', chips: 'P: docs/design/machines.md',
      output: 'A: the 128K\'s stand-in; the Pentagon\'s audio output has no published figure',
      memory: 'A: as the 128K\'s, as the Spectrum exporter takes it for both'
    }) }));
  // Release 1.1 and later: in the table as data, not offered in the lists.
  add({ id: 'NEXT', name: 'ZX Spectrum Next', release: '1.1', pipeline: 'next', chip: 'AY or YM, three (TurboSound)', chipClock: null,
    chipList: [{ chip: 'AY', clock: null, modes: ['AY', 'YM'] }, { chip: 'AY', clock: null, modes: ['AY', 'YM'] },
      { chip: 'AY', clock: null, modes: ['AY', 'YM'] }],
    processor: 'Z80', cpuClock: 3500000, frame: { by: 'screen', cpuClock: 3546900, tstates: 70908 }, frameRate: null, frameModes: [50, 60],
    chips: 3, chipsMost: 3, chipAccess: SPECTRUM_PORTS, timers: ['CTC'], dacPorts: ['Next DAC', 'SpecDrum', 'Covox', 'Soundrive'],
    stereo: 'machine', settingsRegisters: [0x06, 0x08, 0x09], containers: ['nex', 'tap'],
    notes: 'Chip clock to be measured on the Next [A]; 50 or 60 Hz by its machine mode',
    figures: {
      cpuClock: 'P: docs/design/machines.md (Z80, 3.5 to 28 MHz)',
      frame: 'A: stands on the 128K\'s figures until measured on a Next', frameModes: 'P: docs/design/machines.md (50 or 60 Hz by its machine mode)',
      chips: 'P: docs/03-hardware-reference.md, TurboSound Next', chipsMost: 'P: docs/03-hardware-reference.md, TurboSound Next',
      chipAccess: 'A: the 128K\'s ports, taken for TurboSound Next; to be checked',
      settingsRegisters: 'P: docs/03-hardware-reference.md (SpecNext register list v2.00.27)'
    } });
  add({ id: 'CPC', name: 'Amstrad CPC 464, 664, 6128', release: 'later', pipeline: 'cpc', chip: 'AY-3-8912', chipClock: 1000000,
    processor: 'Z80', cpuClock: 4000000, frameRate: 50.08, chips: 1, chipsMost: 3, chipAddOns: [{ name: 'PlayCity', chips: 2 }],
    chipAccess: { by: 'the 8255' }, containers: ['cdt', 'dsk'],
    notes: 'Chip reached through the 8255; PlayCity adds two chips',
    figures: {
      cpuClock: 'P: CPC Wiki, CPC firmware guide (docs/design/machines.md)', chipClock: 'P: CPC Wiki, CPC firmware guide (docs/design/machines.md)',
      'chipList.0.clock': 'P: as chipClock', frameRate: 'P: CPC Wiki, CPC firmware guide (docs/design/machines.md)',
      frameT: 'C: cpuClock / frameRate = 4,000,000 / 50.08, rounded', chips: 'P: docs/design/machines.md',
      chipsMost: 'A: PlayCity adds two chips (the table\'s earlier note); not yet checked against a source',
      'chipAddOns.0.chips': 'A: PlayCity adds two chips (the table\'s earlier note); not yet checked against a source'
    } });
  add({ id: 'MSX', name: 'MSX 1, 2, 2+', release: 'later', pipeline: 'msx', chip: 'AY-3-8910 or YM2149 compatible', chipClock: 1789772.5,
    chipList: [{ chip: 'AY-3-8910', clock: 1789772.5, modes: ['AY-3-8910', 'YM'] }],
    processor: 'Z80', cpuClock: 3579545, frameRate: 59.94, frameModes: [59.94, 50], chips: 1, chipsMost: 1,
    chipAccess: { by: 'ports', select: 0xA0, write: 0xA1 }, containers: ['cas', 'rom', 'dsk'],
    notes: '59.94 Hz or 50 Hz by the TV system; 60 Hz machines are re-timed',
    figures: {
      cpuClock: 'P: MSX Red Book, MSX2 Technical Handbook (docs/design/machines.md)',
      chipClock: 'P: MSX Red Book, MSX2 Technical Handbook (docs/design/machines.md)', 'chipList.0.clock': 'P: as chipClock',
      frameRate: 'P: docs/design/machines.md', frameModes: 'P: docs/design/machines.md (59.94 or 50 by the TV system)',
      frameT: 'C: cpuClock / frameRate = 3,579,545 / 59.94, rounded', chips: 'P: docs/design/machines.md', chipsMost: 'P: docs/design/machines.md',
      chipAccess: 'A: named in the foundation study, not yet checked against a source'
    } });
  // The Atari ST (D0k, 12 December 2026): a row of data now; whether an ST
  // player is ever written is a later decision.
  add({ id: 'ATARI_ST', name: 'Atari ST', release: 'later', pipeline: 'atari-st', chip: 'YM2149', chipClock: 2000000,
    processor: '68000', cpuClock: 8000000, frameRate: 50, chips: 1, chipsMost: 1, timers: ['MFP 68901'],
    chipAccess: { by: 'memory', select: 0xFF8800, write: 0xFF8802, read: 0xFF8800 }, containers: ['st', 'msa'],
    notes: 'A 68000 machine: a player of its own would be needed',
    figures: {
      chipClock: 'P: docs/03-hardware-reference.md (YM files), docs/figures-register.md', 'chipList.0.clock': 'P: as chipClock',
      cpuClock: 'A: the 68000 at 8 MHz, as commonly given; not in the research folders',
      frameRate: 'P: docs/figures-register.md (YM2 to YM4 files at 50 frames a second)',
      frameT: 'C: cpuClock / frameRate = 8,000,000 / 50, from an A clock', chips: 'P: docs/03-hardware-reference.md (one YM2149)',
      chipsMost: 'P: docs/03-hardware-reference.md (one YM2149)',
      chipAccess: 'A: not in the research folders; to be looked up when an ST player is decided'
    } });

  // The machines offered in lists: live, each once (a machine that plays
  // as another is listed under it), in the table's order.
  function listed() { return rows.filter(function (r) { return r.live && !r.as; }); }
  // The export pipeline a machine names (null for none or no such row),
  // and the listed machines a pipeline serves.
  function pipelineOf(id) {
    var r = machine(id);
    return r ? r.pipeline : null;
  }
  function servedBy(pipeline) { return listed().filter(function (r) { return r.pipeline === pipeline; }); }
  // A machine's chip clock by its id (null for none or no such row).
  function chipClock(id) {
    var r = machine(id);
    return r ? r.chipClock : null;
  }
  // The chip clock a machine plays at: its own where its row knows it,
  // otherwise (a clock not yet known, or no machine named) the reference
  // machine's, the first listed (ENG-010; docs/03-hardware-reference.md).
  function clockOf(id) {
    var r = id === undefined || id === null ? null : machine(id);
    return r && r.chipClock > 0 ? r.chipClock : listed()[0].chipClock;
  }
  // A test adds a machine and takes it out again (machines.md section 4).
  function remove(id) {
    var i = rows.findIndex(function (r) { return r.id === id; });
    if (i !== -1) rows.splice(i, 1);
    readOuts();
  }

  core.machines = Object.freeze({ all: function () { return rows.slice(); }, listed: listed, machine: machine, timed: timed, add: add, remove: remove,
    pipelineOf: pipelineOf, servedBy: servedBy, chipClock: chipClock, clockOf: clockOf });
})();
