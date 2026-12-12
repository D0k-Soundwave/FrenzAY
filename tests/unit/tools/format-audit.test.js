// SPDX-License-Identifier: GPL-3.0-or-later
// The format audit tool (scripts/format-audit.js): a development tool only,
// nothing of it ships. Proves on small files built here by hand, from the
// byte tables of docs/specs/pt3-spec.md and docs/specs/stc-spec.md, that
// the scanners count each byte form and parameter a file uses (line
// spacing carried from one pattern to the next, effects' parameters read
// last marker first, sample and ornament bits), that a damaged file is
// reported and not thrown, and that the feature table's verdicts follow
// the rule: written by one of our files, "we use it"; held by the song
// model, "we read it but never write it"; else "we cannot hold it".
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const A = require('../../../scripts/format-audit.js');
const stc = require('../../helpers/stc-file.js');

// A PT3 file from its parts: header (section 2), position list, pattern
// table, then each sample, ornament and channel stream, pointers filled in.
function pt3(o) {
  const out = new Array(0xc9).fill(0x20);
  const sig = 'ProTracker 3.' + o.version;
  for (let i = 0; i < sig.length; i++) out[i] = sig.charCodeAt(i);
  out[0x63] = o.table; out[0x64] = o.speed; out[0x65] = o.positions.length; out[0x66] = o.loop;
  const put = (at, v) => { out[at] = v & 0xff; out[at + 1] = (v >> 8) & 0xff; };
  for (let i = 0x69; i < 0xc9; i++) out[i] = 0;
  o.positions.forEach((n) => out.push(n * 3));
  out.push(0xff);
  const tableAt = out.length;
  put(0x67, tableAt);
  o.patterns.forEach(() => out.push(0, 0, 0, 0, 0, 0));
  Object.keys(o.samples).forEach((n) => {
    const s = o.samples[n];
    put(0x69 + n * 2, out.length);
    out.push(s.loop, s.lines.length);
    s.lines.forEach((l) => out.push(l[0], l[1], l[2] & 0xff, (l[2] >> 8) & 0xff));
  });
  Object.keys(o.ornaments).forEach((n) => {
    const orn = o.ornaments[n];
    put(0xa9 + n * 2, out.length);
    out.push(orn.loop, orn.steps.length);
    orn.steps.forEach((s) => out.push(s & 0xff));
  });
  o.patterns.forEach((channels, p) => channels.forEach((bytes, c) => {
    put(tableAt + 6 * p + 2 * c, out.length);
    out.push(...bytes);
  }));
  return new Uint8Array(out);
}

const PT3_FILE = pt3({
  version: '5', table: 2, speed: 3, loop: 1, positions: [0, 1, 0],
  samples: {
    1: { loop: 0, lines: [
      // volume slide up, offset +3, envelope masked | noise on, tone accumulates, tone on, volume 15 | tone offset 5
      [0xc0 | (3 << 1) | 0x01, 0x40 | 0x0f, 5],
      // envelope let through | noise off, offset accumulates, tone off, volume 10 | 0
      [0x00 | (2 << 1), 0x80 | 0x20 | 0x10 | 0x0a, 0]
    ] }
  },
  ornaments: { 0: { loop: 0, steps: [0] }, 1: { loop: 0, steps: [0, -12, 14] } },
  patterns: [
    [
      // spacing 2; ornament 1 + sample 1; markers 1 and 9; note; speed 5,
      // then the slide (delay 3, step +16); an empty line
      [0xb1, 2, 0xf1, 0x02, 0x01, 0x09, 0x60, 5, 3, 0x10, 0x00, 0xd0, 0x00],
      // spacing 1; sample 1; envelope shape 14 with period 0x0120 and sample 1; note; note off
      [0xb1, 1, 0xd1, 0x1e, 0x01, 0x20, 0x02, 0x55, 0xc0, 0x00],
      // spacing 1; noise 5; volume 7; envelope off; note; empty line
      [0xb1, 1, 0x25, 0xc7, 0xb0, 0x5a, 0xd0, 0x00]
    ],
    [
      // no spacing set: channel A carries 2 in; markers 5 and 2; note;
      // the portamento's five bytes (delay 20, step 5), then on/off 2 and 3
      [0x05, 0x02, 0x60, 20, 0, 0, 5, 0, 2, 3, 0x00],
      [0xd0, 0x00],
      [0xd0, 0x00]
    ]
  ]
});

describe('format audit: scanning a PT3 file', () => {
  const r = A.scanPT3(PT3_FILE);

  it('reads the header: version, note table, start speed, loop, positions and patterns', () => {
    expect(r.error).toBe(undefined);
    expect(r.vortex).toBe(false);
    expect(r.version).toBe(5);
    expect(r.noteTable).toBe(2);
    expect(r.speed).toBe(3);
    expect(r.loopPosition).toBe(1);
    expect(r.positions).toBe(3);
    expect(r.patterns).toBe(2);
    expect(r.size).toBe(PT3_FILE.length);
  });

  it('counts pattern rows with the line spacing carried from one pattern to the next', () => {
    expect(r.patternRows).toEqual([4, 2]);
    expect(r.commands.spacingValues).toEqual([2, 1, 1]);
    expect(r.commands.reliesUnset).toBe(false);
  });

  it('reads effects last marker first, with their parameters', () => {
    expect(r.effects.speed).toEqual([{ value: 5 }]);
    expect(r.effects.slideUp).toEqual([{ delay: 3, step: 16 }]);
    expect(r.effects.slideDown).toEqual([]);
    expect(r.effects.portamento).toEqual([{ delay: 20, step: 5 }]);
    expect(r.effects.onOff).toEqual([{ on: 2, off: 3 }]);
    expect(r.commands.multiEffectLines).toBe(2);
  });

  it('tells apart the byte forms of envelope, sample, ornament, noise and volume', () => {
    const c = r.commands;
    expect([c.envSample, c.envOnly, c.envOff, c.envOffSample]).toEqual([1, 0, 1, 0]);
    expect(c.shapes).toEqual({ 14: 1 });
    expect(c.envPeriods).toEqual([0x0120]);
    expect([c.ornamentSample, c.ornament, c.sample]).toEqual([1, 0, 1]);
    expect(c.noiseValues).toEqual([5]);
    expect(c.volumeValues).toEqual([7]);
    expect([c.notes, c.noteOff, c.endLine]).toEqual([4, 1, 4]);
    expect([c.noteMin, c.noteMax]).toEqual([5, 16]);
  });

  it('reads the sample and ornament bits the patterns use', () => {
    expect(r.samples.length).toBe(1);
    const s = r.samples[0];
    expect([s.length, s.loop]).toEqual([2, 0]);
    expect(s.lines).toEqual({ tone: 1, toneOff: 1, noise: 1, env: 1, toneOffset: 1, noiseOffset: 1, envOffset: 1, accTone: 1, accOffset: 1, volUp: 1, volDown: 0, silent: 0 });
    expect(r.ornaments).toEqual([{ length: 3, loop: 0, steps: [0, -12, 14] }]);
    expect(r.ornamentZeroNotEmpty).toBe(false);
  });

  it('reports a damaged or foreign file instead of throwing', () => {
    expect(A.scanPT3(PT3_FILE.slice(0, 0xd0)).error).toBe('ends before its data');
    expect(A.scanPT3(new Uint8Array(300)).error).toBe('not a PT3 file');
  });
});

const STC_FILE = stc.build({
  delay: 4,
  samples: [{ number: 1, repeat: 1, length: 4, lines: [stc.line(15, 0x123, true, 7, false, false), stc.line(10, 0, false, 0, true, true)] }],
  ornaments: [{ number: 0, steps: [] }, { number: 1, steps: [0, -5, 7] }],
  positions: [[1, 0], [1, 2]],
  patterns: [{ number: 1, channels: [
    // skip 1; sample 1; ornament 1; note; envelope shape 3, period 0x40; note
    [0xa2, 0x61, 0x71, 0x30, 0x83, 0x40, 0x31, 0xff],
    [0x81, 0x81, 0x81, 0x81, 0xff],
    // envelope off; rest; three empty rows
    [0x82, 0x80, 0x81, 0x81, 0x81, 0xff]
  ] }]
});

describe('format audit: scanning an STC file', () => {
  const r = A.scanSTC(STC_FILE);

  it('reads the delay, positions, transpositions and pattern rows with the skip', () => {
    expect(r.error).toBe(undefined);
    expect(r.speed).toBe(4);
    expect(r.positions).toBe(2);
    expect(r.transpositions).toEqual([2]);
    expect(r.patterns).toBe(1);
    expect(r.patternRows).toEqual([4]);
    expect(r.commands.skipValues).toEqual([1]);
  });

  it('counts the channel bytes by kind', () => {
    const c = r.commands;
    expect([c.notes, c.rest, c.empty, c.sample, c.ornament, c.envOff]).toEqual([2, 1, 7, 1, 1, 1]);
    expect(c.shapes).toEqual({ 3: 1 });
    expect(c.envPeriods).toEqual([0x40]);
    expect(c.sampleZero).toBe(false);
  });

  it('reads the sample lines and the ornament the patterns choose', () => {
    expect(r.samples.length).toBe(1);
    const s = r.samples[0];
    expect([s.repeat, s.length]).toEqual([1, 4]);
    expect(s.lines.noise).toBe(1);
    expect(s.lines.noisePeriod).toBe(1);
    expect(s.lines.shiftAdd).toBe(1);
    expect(s.lines.shiftSub).toBe(0);
    // the 30 lines the builder leaves empty are tone off and silent too
    expect(s.lines.toneOff).toBe(31);
    expect(r.ornaments.length).toBe(1);
    expect(r.ornaments[0].steps.slice(0, 3)).toEqual([0, -5, 7]);
  });

  it('reports a damaged file instead of throwing', () => {
    expect(A.scanSTC(STC_FILE.slice(0, 50)).error).toBe('too short for an STC file');
  });
});

describe('format audit: the feature table and its verdicts', () => {
  const scene = [A.scanPT3(PT3_FILE), A.scanPT3(PT3_FILE)];
  scene[1].commands.sampleZero = true;
  // Ours: the same file with no effects but the speed change.
  const mine = A.scanPT3(PT3_FILE);
  Object.keys(mine.effects).forEach((k) => { if (k !== 'speed') mine.effects[k] = []; });
  const rows = A.featureTable('PT3', scene, [mine], true);
  const row = (id) => rows.find((x) => x.id === id);

  it('counts the scene songs using each feature and their share', () => {
    expect(row('pt3.fx-portamento').sceneSongs).toBe(2);
    expect(row('pt3.fx-portamento').sceneShare).toBe('100.0');
    expect(row('pt3.sample-zero').sceneSongs).toBe(1);
    expect(row('pt3.sample-zero').sceneShare).toBe('50.0');
  });

  it('gives each verdict by its rule', () => {
    expect(row('pt3.fx-speed').verdict).toBe('we use it');
    expect(row('pt3.fx-speed').ours).toBe('writes');
    expect(row('pt3.fx-portamento').verdict).toBe('we read it but never write it');
    expect(row('pt3.fx-portamento').ours).toBe('reads');
    expect(row('pt3.sample-zero').verdict).toBe('we cannot hold it');
    expect(row('pt3.fx-marker-6-7').verdict).toBe('no effect: nothing to hold');
  });

  it('summarises effect parameters, and flags values beyond the Pro grid\'s places', () => {
    expect(row('pt3.fx-portamento').sceneDetail).toBe('delay 20 to 20, median 20; step 5 to 5, median 5');
    expect(row('pt3.fx-beyond-pro').sceneSongs).toBe(2);
  });

  it('adds one row for each value of version, note table, start speed and shape', () => {
    expect(row('pt3.version.5').sceneSongs).toBe(2);
    expect(row('pt3.note-table.2').sceneSongs).toBe(2);
    expect(row('pt3.speed.3').verdict).toBe('we use it');
    expect(row('pt3.shape.14').sceneSongs).toBe(2);
  });

  it('lists the features the scene uses most that we never write, most used first', () => {
    const never = A.neverWritten(rows, 50);
    expect(never.every((r) => r.verdict !== 'we use it' && r.sceneSongs > 0)).toBe(true);
    expect(never.some((r) => r.id === 'pt3.fx-marker-6-7')).toBe(false);
    for (let i = 1; i < never.length; i++) expect(never[i - 1].sceneSongs >= never[i].sceneSongs).toBe(true);
    expect(never[never.length - 1].id).toBe('pt3.sample-zero');
  });

  it('keeps sound features, byte forms and header values apart', () => {
    expect(row('pt3.fx-portamento').kind).toBe('sound');
    expect(row('pt3.ornament-sample').kind).toBe('form');
    expect(row('pt3.version.5').kind).toBe('value');
    const sound = A.neverWritten(rows, 50, 'sound');
    expect(sound.length > 0 && sound.every((r) => r.kind === 'sound')).toBe(true);
    expect(sound.some((r) => r.id === 'pt3.fx-portamento')).toBe(true);
    expect(A.neverWritten(rows, 50, 'form').every((r) => r.kind === 'form')).toBe(true);
    expect(A.neverWritten(rows, 2, 'sound').length).toBe(2);
  });

  it('summarises the numbers each song has, scene against ours', () => {
    const n = A.numberTable('PT3', scene, [mine]);
    const m = (id) => n.find((x) => x.id === id);
    expect(m('rows').scene).toBe('2 to 4, median 4');
    expect(m('positions').scene).toBe('3 to 3, median 3');
    expect(m('speed-values').ours).toBe('5 to 5, median 5');
    expect(m('ornament-step').scene).toBe('-12 to 14, median 0');
    expect(A.numberTable('STC', [A.scanSTC(STC_FILE)], []).find((x) => x.id === 'rows')).toEqual({ format: 'STC', id: 'rows', measure: 'Rows, per pattern', scene: '4 to 4, median 4', ours: '' });
  });

  it('marks every STC feature read and never written, as the app writes no STC', () => {
    const s = A.featureTable('STC', [A.scanSTC(STC_FILE)], [], false);
    expect(s.every((x) => x.verdict !== 'we use it')).toBe(true);
    expect(s.find((x) => x.id === 'stc.transposition').verdict).toBe('we read it but never write it');
    expect(s.find((x) => x.id === 'stc.sample-zero').verdict).toBe('we cannot hold it');
  });

  it('writes a TSV with one header line and one line per row, tabs and new lines taken out of values', () => {
    const t = A.tsvOf([{ a: 'x\ty', b: 1 }, { a: 'z\nw' }], ['a', 'b']);
    expect(t).toBe('a\tb\nx y\t1\nz w\t\n');
  });
});

// SQT and STP: read through the ported ZXTune decoders, imported by the
// app's readers, their features set beside the PT3 feature of the same idea.
const sqt = require('../../helpers/sqt-file.js');
const stp = require('../../helpers/stp-file.js');
const SQT_FILE = sqt.build({
  samples: [{ loop: 32, loopSize: 0, lines: Array.from({ length: 32 }, (_, i) => sqt.sline(i ? 12 : 0, 3, true, i < 4, i % 2)) }],
  ornaments: [{ loop: 32, loopSize: 0, steps: [0, 12].concat(Array(30).fill(0)) }],
  patterns: [[16, 24, 0xc2, 0x1a, 0x20, 0xa1, 28, 0x80, 0xac], [16, 0xaf]],
  positions: [{ tempo: 4, a: sqt.chan(1, 2, 3), b: sqt.chan(2), c: sqt.chan(2) }],
  loop: 0
});
const STP_FILE = stp.build({
  tempo: 3, title: 'AUDIT',
  samples: [{ loop: -1, lines: [stp.pline(15, false, true, 0, true, 2), stp.pline(9, true, false, 4, false, 0)] }],
  ornaments: [{ loop: 0, steps: [0] }, { loop: -1, steps: [0, -5] }],
  patterns: [[[0x71, 0xc8, 0x10, 0xf0, 2, 0xf1 + 3, 25, 0x80 + 7, 0xe0, 0], [0x80 + 15, 0xe0], [0x80 + 15, 0xe0]]],
  positions: [[0, 0], [0, 4]],
  loop: 1
});

describe('format audit: SQT and STP', () => {
  it('reads an SQT file through the ported decoder: ornament, envelope, a note changed without its sample, the position\'s transposition and attenuation', () => {
    const r = A.scanSQT(SQT_FILE);
    expect(r.error).toBe(undefined);
    expect(r.imported).toBe(true);
    expect(r.commands.legato).toBe(1);
    expect(r.commands.envPeriods).toEqual([0x20]);
    expect(r.transpositions).toEqual([2]);
    expect(r.positionAttenuations).toEqual([3]);
    expect(r.ornaments[0].ownLoop).toBe(false);
  });
  it('reads an STP file: title, envelope, glissando, volume, ornament with no loop, a transposed position, the loop', () => {
    const r = A.scanSTP(STP_FILE);
    expect(r.error).toBe(undefined);
    expect(r.title).toBe('AUDIT');
    expect(r.commands.gliss).toEqual([2]);
    expect(r.commands.volume).toEqual([3]);
    expect(r.commands.envPeriods).toEqual([0x10]);
    expect(r.transpositions).toEqual([4]);
    expect(r.loopPosition).toBe(1);
    expect(r.framesSame).toBe(r.frames);
  });
  it('reports a file it cannot read instead of throwing', () => {
    expect(typeof A.scanSQT(new Uint8Array(50)).error).toBe('string');
    expect(typeof A.scanSTP(new Uint8Array(50)).error).toBe('string');
  });
  it('marks each feature read and never written, and says whether our PT3 files write the same idea', () => {
    const pt3Rows = [{ id: 'pt3.env-alone', verdict: 'we use it' }, { id: 'pt3.fx-slide-down', verdict: 'we read it but never write it' }];
    const s = A.zxFeatureTable('STP', [A.scanSTP(STP_FILE)], pt3Rows);
    expect(s.every((x) => x.verdict !== 'we use it')).toBe(true);
    expect(s.find((x) => x.id === 'stp.envelope').pt3Ours).toBe('our PT3 files write it');
    expect(s.find((x) => x.id === 'stp.gliss').pt3Ours).toBe('our PT3 files never write it');
    expect(s.find((x) => x.id === 'stp.title').pt3Ours).toBe('no PT3 feature');
    const never = A.zxNeverWritten(s, 20).map((x) => x.id);
    expect(never.includes('stp.gliss')).toBe(true);
    expect(never.includes('stp.envelope')).toBe(false);
    expect(never.includes('stp.title')).toBe(false);
  });
  it('sums each format\'s import over its files', () => {
    const z = A.zxSummary([A.scanSQT(SQT_FILE), A.scanSTP(STP_FILE)]);
    expect(z.map((x) => [x.format, x.files, x.imported])).toEqual([['SQT', 1, 1], ['STP', 1, 1]]);
  });
});
