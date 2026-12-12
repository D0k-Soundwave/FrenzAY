// SPDX-License-Identifier: GPL-3.0-or-later
// The size study: smaller players, smarter data, packing and RAM-saving
// methods, measured on the six real PT3 songs and the one-chip listening
// pieces. Nothing here changes a player or the export: the players are
// assembled as they are, the prototypes in scripts/size-study/ are
// assembled and run on their own in the test-only Z80 core, and the data
// changes are worked out on the bytes the exporter makes today.
//
//   node scripts/measure-size-study.js
//
// Writes capture-out/size-study.txt and capture-out/size-study.json (not
// committed). A measuring tool only; it needs sjasmplus (tools/sjasmplus/).
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const os = require('node:os');

const ROOT = path.resolve(__dirname, '..');
process.chdir(ROOT);
const { load } = require('../tests/helpers/harness.js');
const z80 = require('../tests/helpers/z80-harness.js');
const lz = require('./size-study/lz.js');
const pieces = require('./make-four-parts-pieces.js');

const App = load('src/formats/pt3.js');
load('src/formats/compact.js');
load('src/formats/stream.js');
load('src/formats/tap.js');
load('src/formats/spectrum.js');
load('src/players/index.js');
for (const f of ['stream-bin.js', 'compact-bin.js', 'compact-lite-bin.js', 'banks-bin.js', 'game-bin.js']) load('src/players/' + f);
load('src/presets/part-sounds.js');
load('src/presets/sound-library.js');
const F = App.formats;
const P = App.players;
const core = App.core;

const FRAME = z80.FRAME_T['128k'];
const LIMIT = Math.floor(0.15 * FRAME);   // NFR-005: 15% of a 128K frame
const OUT = path.join(ROOT, 'capture-out');
const SONG_NAMES = ['enchanted_woods', 'moonlight', 'proper_summer', 'summer', 'timeup', 'under_the_sun'];
const pct = (t) => (100 * t / FRAME).toFixed(2) + '%';

// ---------------------------------------------------------------- assembling

// sjasmplus with a listing: { bytes, labels, addrOfLine(n) } (n = source line).
function assembleListed(source) {
  const tool = path.join(ROOT, 'tools', 'sjasmplus', process.platform === 'win32' ? 'sjasmplus.exe' : 'sjasmplus');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'study-'));
  try {
    fs.writeFileSync(path.join(dir, 'in.asm'), source);
    const r = spawnSync(fs.existsSync(tool) ? tool : 'sjasmplus',
      ['--nologo', '--msg=war', '--raw=out.bin', '--sym=out.sym', '--lst=out.lst', 'in.asm'], { cwd: dir, encoding: 'utf8' });
    if (r.status !== 0) throw new Error('sjasmplus failed:\n' + r.stdout + r.stderr);
    const bytes = new Uint8Array(fs.readFileSync(path.join(dir, 'out.bin')));
    const labels = {};
    for (const line of fs.readFileSync(path.join(dir, 'out.sym'), 'utf8').split(/\r?\n/)) {
      const m = line.match(/^(\S+):\s+EQU\s+0x([0-9A-Fa-f]+)/);
      if (m) labels[m[1]] = parseInt(m[2], 16);
    }
    const addr = new Map();
    for (const line of fs.readFileSync(path.join(dir, 'out.lst'), 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*(\d+)\+?\s+([0-9A-F]{4})\b/);
      if (m && !addr.has(Number(m[1]))) addr.set(Number(m[1]), parseInt(m[2], 16));
    }
    return { bytes, labels, addr };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// Source lines, for finding the code of each feature by its text.
const COMPACT_SRC = fs.readFileSync('src/players/compact.asm', 'utf8');
const STREAM_SRC = fs.readFileSync('src/players/stream.asm', 'utf8');
function finder(src) {
  const lines = src.split(/\r?\n/);
  // The first line at or after `from` (1-based) whose code matches re.
  return function find(re, from) {
    for (let i = (from || 1) - 1; i < lines.length; i++) {
      const code = lines[i].replace(/;.*$/, '');
      if (re.test(code)) return i + 1;
    }
    throw new Error('not found in the player source: ' + re);
  };
}

// The bytes of source lines a..b (inclusive) in an assembled listing. The
// defines are put at the top as one line each, which moves the line numbers.
function spanBytes(asm, shift, a, b) {
  const at = (n) => {
    for (let k = n + shift; k < n + shift + 50; k++) if (asm.addr.has(k)) return asm.addr.get(k);
    throw new Error('no address for line ' + n);
  };
  return at(b + 1) - at(a);
}

// ---------------------------------------------------------------- compact data

const SETTING_EXTRA = { 0xe0: 3, 0xe1: 3, 0xe2: 1, 0xe3: 1, 0xe4: 2, 0xe5: 3, 0xe6: 1, 0xe7: 1, 0xe8: 1 };
function readCompact(d) {
  const w = (o) => d[o] | (d[o + 1] << 8);
  const h = { speed: d[0], count: d[1], loop: d[2], lowest: (d[3] << 24) >> 24, notes: d[4],
    pattab: w(5), sndtab: w(7), orntab: w(9), notetab: w(11), volrows: w(13) };
  const positions = Array.from(d.slice(15, 15 + h.count));
  const nPat = (h.sndtab - h.pattab) / 6;
  const patterns = [];
  for (let i = 0; i < nPat; i++) patterns.push([0, 1, 2].map((k) => w(h.pattab + 6 * i + 2 * k)));
  const trackOffsets = [...new Set(patterns.flat())].sort((a, b) => a - b);
  const firstTrack = trackOffsets[0];
  const volRows = (firstTrack - h.volrows) / 16;
  const sounds = [];
  for (let o = h.sndtab; o < h.orntab; o += 2) sounds.push(w(o));
  const ornaments = [];
  for (let o = h.orntab; o < h.notetab; o += 2) ornaments.push(w(o));
  const notes = [];
  for (let i = 0; i < h.notes; i++) notes.push(w(h.notetab + 2 * i));
  const rows = [];
  for (let i = 0; i < volRows; i++) rows.push(Array.from(d.slice(h.volrows + 16 * i, h.volrows + 16 * i + 16)));
  // Tracks: their items, cut at item boundaries.
  const tracks = trackOffsets.map((at) => {
    const items = [];
    let o = at;
    for (;;) {
      const b = d[o];
      let len = 1;
      if (b >= 0xd1 && b <= 0xde) len = 3;
      else if (SETTING_EXTRA[b] !== undefined) len = 1 + SETTING_EXTRA[b];
      items.push(Array.from(d.slice(o, o + len)));
      o += len;
      if (b === 0xff) break;
    }
    return { at, items, bytes: items.flat() };
  });
  const soundData = sounds.map((at) => {
    const n = (d[at] & 0x3f) + 1;
    const size = [1, 2, 4][d[at] >> 6];
    const lines = [];
    for (let i = 0; i < n; i++) lines.push(Array.from(d.slice(at + 2 + i * size, at + 2 + (i + 1) * size)));
    return { at, size, loop: d[at + 1], lines, bytes: 2 + n * size };
  });
  const ornData = ornaments.map((at) => ({ at, steps: Array.from(d.slice(at + 2, at + 2 + d[at])).map((s) => (s << 24) >> 24), bytes: 2 + d[at] }));
  return { h, positions, patterns, tracks, sounds: soundData, ornaments: ornData, notes, rows };
}

// What a song's compact data uses, for trimming the player.
function usageOf(c) {
  const u = { env: false, noise: false, orn: c.ornaments.length > 0, line4: false, line2: false, volSlide: false,
    chVol: c.rows.length > 1, spacing: false, noteOff: false, effects: new Set(), events: false, runs: false,
    envOffset: false, noiseOffset: false, toneAcc: false };
  for (const t of c.tracks) {
    for (const it of t.items) {
      const b = it[0];
      if (b >= 0xd0 && b <= 0xde) u.env = true;
      if (b === 0xe7) u.noise = true;
      if (b >= 0xc0 && b <= 0xcf) u.spacing = true;
      if (b === 0x60) u.noteOff = true;
      if (b >= 0x62 && b <= 0x7f) u.runs = true;
      if (b >= 0xe0 && b <= 0xe6) u.effects.add(b);
      if (b === 0xe8) u.events = true;
    }
  }
  for (const s of c.sounds) {
    if (s.size === 4) u.line4 = true;
    if (s.size >= 2) u.line2 = true;
    for (const l of s.lines) {
      if (l[0] & 0x40) u.env = true;
      if (l[0] & 0x20) u.noise = true;
      if (l[0] & 0x80) u.toneAcc = true;
      if (l.length > 1) {
        if (l[1] & 0xc0) u.volSlide = true;
        if (l[1] & 0x1f) { if (l[0] & 0x20) u.noiseOffset = true; else u.envOffset = true; }
      }
    }
  }
  if (u.envOffset) u.env = true;   // an envelope offset moves R11 and R12
  return u;
}

// ---------------------------------------------------------------- part 1: trimmed players

const EFFECT_SWITCH = { 0xe0: 'NO_SLIDE', 0xe1: 'NO_GLIDE', 0xe2: 'NO_LINE', 0xe3: 'NO_STEP', 0xe4: 'NO_ONOFF', 0xe5: 'NO_ENVSLIDE' };

// The code each feature of the compact player takes that a song without it
// could leave out: [name, test(usage) -> true when the song does not need
// it, [[from, to] source line spans]]. Found by text, so a change to the
// player moves them with it; checked on the build each song would use.
function compactFeatureSpans() {
  const find = finder(COMPACT_SRC);
  const L = {};
  L.readRow = find(/^read_row:/);
  L.item = find(/^\.item:/, L.readRow);
  L.envOffJr = find(/jr\s+z,\.env_off/, L.item);
  L.spacing = find(/^\.spacing:/, L.item);
  L.volume = find(/^\.volume:/, L.item);
  L.sound = find(/^\.sound:/, L.item);
  L.ornament = find(/^\.ornament:/, L.item);
  L.eItem = find(/^\.e_item:/, L.item);
  L.noise = find(/^\.noise:/, L.eItem);
  L.anEffect = find(/ld\s+c,a/, L.eItem);
  L.rowL = find(/^\.row:/, L.eItem);
  L.off = find(/^\.off:/, L.rowL);
  L.spaced = find(/^\.spaced:/, L.rowL);
  L.effects = find(/^\.effects:/, L.rowL);
  L.fx = find(/^\.fx:/, L.effects);
  L.fxNoise = find(/^\.fx_noise:/, L.fx);
  L.done = find(/^\.done:/, L.fx);
  L.fxExtra = find(/^fx_extra:/, L.done);
  L.effect = find(/^effect:/, L.fxExtra);
  L.speed = find(/ld\s+a,\(de\)/, L.effect);
  L.notePeriod = find(/^note_period:/, L.effect);
  L.play = find(/^play:/);
  L.envtotal = find(/ld\s+\(envtotal\),a/, L.play);
  L.mix = find(/^\.mix:/, L.play);
  L.basenoise = find(/ld\s+a,\(basenoise\)/, L.mix);
  L.regs6 = find(/ld\s+\(regs\+6\),a/, L.mix);
  L.regs11 = find(/ld\s+\(regs\+11\),hl/, L.mix);
  L.shapeReset = find(/ld\s+a,NO_WRITE/, L.mix);
  L.writeRegs = find(/^write_regs:/);
  L.shapeTest = find(/ld\s+a,\(shape\)/, L.writeRegs);
  L.writeRet = find(/^\s+ret\s*$/, L.shapeTest + 2);
  L.startP = find(/^start_pattern:/);
  L.baseClr = find(/ld\s+\(basenoise\),a/, L.startP);
  L.start = find(/^start:/);
  L.ornAddr = find(/ld\s+hl,\(orntab\)/, L.start);
  L.rowsSet = find(/ld\s+hl,\(volrows\)/, L.ornAddr);
  L.rowsEnd = find(/djnz\s+\.rows/, L.rowsSet);
  L.pc = find(/^play_channel:/);
  L.shdr = find(/ld\s+a,\(shdr\)/, find(/^\.s_line:/, L.pc));
  L.size2 = find(/^\.size2:/, L.pc);
  L.size1 = find(/^\.size1:/, L.pc);
  L.cpline = find(/cp\s+#40/, L.shdr);
  L.tone = find(/^\.tone:/, L.pc);
  L.tOnce = find(/^\.t_once:/, L.tone);
  L.pushTone = find(/push\s+de/, L.tOnce);
  L.ornStart = find(/ld\s+l,C_ORN/, L.tOnce);
  L.noteLd = find(/ld\s+l,C_NOTE/, L.ornStart);
  L.popTone = find(/pop\s+de/, L.noteLd);
  L.vol = find(/^\.volume:/, L.pc);
  L.level = find(/^\.level:/, L.vol);
  L.inRange = find(/^\.in_range:/, L.level);
  L.envFlag = find(/ld\s+a,\(b0\)/, L.inRange);
  L.setEnv = find(/set\s+4,c/, L.envFlag);
  L.offsetSign = find(/ld\s+a,\(b1\)/, L.setEnv);
  L.offsetL = find(/^\.offset:/, L.setEnv);
  L.noiseTest = find(/ld\s+a,\(b0\)/, L.offsetL);
  L.envOffsetL = find(/^\.env_offset:/, L.offsetL);
  L.pcMix = find(/^\.mix:/, L.envOffsetL);
  L.ornNone = find(/^orn_none:/);
  const n = (u) => !u;
  return [
    ['envelope (#D0 to #DE, the envelope bit, envelope offsets)', (u) => n(u.env), [
      [L.envOffJr, L.spacing - 1], [L.envtotal, L.envtotal + 1], [L.mix + 1, L.regs11],
      [L.shapeTest, L.writeRet - 1], [L.shapeReset, L.shapeReset + 1], [L.envFlag, L.setEnv], [L.envOffsetL + 1, L.pcMix - 1]]],
    ['noise (#E7, the noise bit, noise offsets)', (u) => n(u.noise), [
      [L.basenoise, L.regs6], [L.eItem + 1, L.eItem + 2], [L.noise, L.noise + 4], [L.fx + 4, L.fx + 5],
      [L.fxNoise, L.fxNoise + 2], [L.noiseTest, L.envOffsetL - 1], [L.baseClr - 1, L.baseClr]]],
    ['noise and envelope offsets, when neither is used', (u) => n(u.noise) && n(u.env), [[L.offsetSign, L.offsetL]]],
    ['ornaments (#A1 to #AF; #A0 kept as a skip)', (u) => n(u.orn), [
      [L.ornament, L.eItem - 1, -2], [L.ornStart, L.noteLd - 1, -3], [L.ornAddr, L.ornAddr + 3], [L.ornNone, L.ornNone + 1]]],
    ['four-byte sound lines and the tone total', (u) => n(u.line4), [[L.cpline, L.size2 - 1], [L.tone + 1, L.pushTone], [L.popTone, L.popTone + 1]]],
    ['two-byte sound lines (only one-byte lines)', (u) => n(u.line2), [[L.shdr, L.cpline - 1], [L.size2, L.size1 - 1]]],
    ['volume slide in sound lines', (u) => n(u.volSlide), [[L.vol + 2, L.level - 1], [L.level, L.level], [L.level + 3, L.inRange - 1]]],
    ['channel volume items (one volume row)', (u) => n(u.chVol), [[L.volume, L.sound - 1], [L.rowsSet, L.rowsEnd]]],
    ['spacing items', (u) => n(u.spacing), [[L.spacing, L.volume - 1], [L.spaced + 1, L.spaced + 4]]],
    ['note off', (u) => n(u.noteOff), [[L.off, L.spaced - 1]]],
    ['speed changes (#E6)', (u) => u.effects.size > 0 && !u.effects.has(0xe6), [[L.speed, L.speed + 3]]],
    ['every effect (#E0 to #E6)', (u) => u.effects.size === 0, [[L.anEffect, L.noise - 1], [L.effects, L.fxExtra + 1], [L.effect, L.notePeriod - 1]]],
  ];
}

function streamFeatureSpans() {
  const find = finder(STREAM_SRC);
  const L = {};
  L.program = find(/^program:/);
  L.leave = find(/^\.leave:/, L.program);
  L.play = find(/^play:/);
  L.nextSeg = find(/^\.next_segment:/, L.play);
  L.repeat = find(/^\.repeat_item:/, L.play);
  L.waitItem = find(/^\.wait_item:/, L.repeat);
  L.replayCount = find(/^\.replay_count:/, L.waitItem);
  L.skipEvent = find(/^\.skip_event:/, L.replayCount);
  L.sel = find(/^select_segment:/);
  L.banked = find(/^\.banked:/, find(/^\s+else/, L.sel));
  L.cpFF = find(/cp\s+#FF/, find(/^\s+else/, L.sel));
  L.work = find(/^read_pos:\s+dw/);
  L.dispatchEvent = find(/cp\s+#FD/, L.play);
  return [
    ['Repeat items', (u) => u.repeats === 0, [[L.repeat, L.waitItem - 1], [L.replayCount, L.skipEvent - 3]]],
    ['memory banks (one segment)', (u) => !u.banked, [[L.nextSeg, L.repeat - 1], [L.cpFF, L.cpFF + 1], [L.banked, L.work - 4],
      [L.program, L.program + 1], [L.leave + 2, L.leave + 6]]],
    ['event markers skipped (.tap)', (u) => !u.events, [[L.dispatchEvent, L.dispatchEvent + 1], [L.skipEvent, L.skipEvent + 2]]],
  ];
}

function trimmedCompact(usage) {
  const switches = [];
  for (const [b, name] of Object.entries(EFFECT_SWITCH)) if (!usage.effects.has(Number(b))) switches.push(name);
  // NO_SLIDE only with NO_GLIDE (the player's rule).
  if (switches.includes('NO_SLIDE') && !switches.includes('NO_GLIDE')) switches.splice(switches.indexOf('NO_SLIDE'), 1);
  const asm = assembleListed(switches.map((s) => `        define  ${s}`).join('\n') + (switches.length ? '\n' : '') + COMPACT_SRC);
  const switched = asm.labels.song - asm.labels.program;
  const shift = switches.length;
  const left = [];
  let saved = 0;
  for (const [name, test, spans] of compactFeatureSpans()) {
    if (!test(usage)) continue;
    let b = 0;
    for (const [a, z, glue] of spans) b += spanBytes(asm, shift, a, z) + (glue || 0);
    if (b > 0) { left.push([name, b]); saved += b; }
  }
  return { switches, switched, left, trimmed: switched - saved };
}

function trimmedStream(use) {
  const asm = assembleListed(STREAM_SRC);
  const full = asm.labels.song - asm.labels.program;
  const left = [];
  let saved = 0;
  for (const [name, test, spans] of streamFeatureSpans()) {
    if (!test(use)) continue;
    let b = 0;
    for (const [a, z] of spans) b += spanBytes(asm, 0, a, z);
    left.push([name, b]);
    saved += b;
  }
  return { full, left, trimmed: full - saved };
}

// ---------------------------------------------------------------- part 2: smarter compact data

// Track b is track a moved by k semitones: the same items, notes shifted.
function shiftOf(a, b) {
  if (a.items.length !== b.items.length) return null;
  let k = null;
  for (let i = 0; i < a.items.length; i++) {
    const x = a.items[i];
    const y = b.items[i];
    if (x.length !== y.length) return null;
    const xn = x.length === 1 && x[0] < 0x60;
    const yn = y.length === 1 && y[0] < 0x60;
    if (xn !== yn) return null;
    if (xn) {
      const d = y[0] - x[0];
      if (k === null) k = d; else if (d !== k) return null;
    } else if (x.some((v, j) => v !== y[j])) return null;
  }
  return k === 0 ? null : k;
}

const JUMP_BYTES = 3;    // #E9 and a 2-byte offset
const SHIFT_BYTES = 4;   // #EA, the shift, a 2-byte offset

function smarterData(c) {
  // Transposed repeats: a track stored as "track X shifted by k" (4 bytes).
  const tracks = c.tracks.slice().sort((a, b) => b.bytes.length - a.bytes.length);
  const stored = [];
  let shiftSaved = 0;
  let shifted = 0;
  // A check on the search: tracks with the same items as an earlier one but
  // for their notes (any notes, not one shift).
  const shape = (t) => t.items.map((it) => (it.length === 1 && it[0] < 0x60 ? 'n' : it.join('.'))).join(',');
  const shapes = new Set();
  let sameShape = 0;
  for (const t of tracks) { const k = shape(t); if (shapes.has(k)) sameShape++; else shapes.add(k); }
  for (const t of tracks) {
    const base = stored.find((s) => shiftOf(s, t) !== null);
    if (base && t.bytes.length > SHIFT_BYTES) { shiftSaved += t.bytes.length - SHIFT_BYTES; shifted++; continue; }
    stored.push(t);
  }
  // Shared endings among what is stored: a track ends with a jump into the
  // same items at the end of a track kept whole.
  const whole = [];
  let endSaved = 0;
  let ended = 0;
  for (const t of stored) {
    let best = 0;
    for (const w of whole) {
      let m = 0;
      let bytes = 0;
      while (m < t.items.length && m < w.items.length) {
        const x = t.items[t.items.length - 1 - m];
        const y = w.items[w.items.length - 1 - m];
        if (x.length !== y.length || x.some((v, j) => v !== y[j])) break;
        bytes += x.length;
        m++;
      }
      if (m < t.items.length && bytes > best) best = bytes;   // never the whole track (that is a repeat)
    }
    if (best > JUMP_BYTES) { endSaved += best - JUMP_BYTES; ended++; } else whole.push(t);
  }
  const trackBytes = c.tracks.reduce((s, t) => s + t.bytes.length, 0);
  return { trackBytes, tracks: c.tracks.length, sameShape, shifted, shiftSaved, ended, endSaved };
}

// ---------------------------------------------------------------- Z80 prototypes

// The unpacker sits where the player's working memory will be (#BD00), so it costs nothing after.
const UNPACK = z80.assemble('        define  ORIGIN #BD00\n' + fs.readFileSync('scripts/size-study/unpack.asm', 'utf8'));
const UNPACK_SIZE = UNPACK.labels.unpack_end - UNPACK.labels.unpack;
const RINGSRC = fs.readFileSync('scripts/size-study/stream-unpack.asm', 'utf8');
const RING = z80.assemble(RINGSRC);
const RING_CODE = RING.labels.code_end - RING.labels.code_start;
const RING_WORK = RING.labels.work_end - RING.labels.src;
const STUB = z80.assemble(fs.readFileSync('scripts/size-study/bank-stub.asm', 'utf8'));
const STUB_SIZE = STUB.labels.stub_end - STUB.labels.stub_start;
const EXTRAS = z80.assemble(fs.readFileSync('scripts/size-study/compact-extras.asm', 'utf8'));
const X = EXTRAS.labels;

// Unpacks `packed` in the core with the output at `dst`; in place when
// `inPlace` (the packed bytes end the in-place margin above the output).
// Gives { ok, t, margin }.
function z80Unpack(packed, expect, dst, inPlace) {
  const m = z80.createMachine({ model: '128k' });
  const margin = lz.inPlaceMargin(packed);
  const src = inPlace ? dst + expect.length + margin - packed.length : 0xc000;
  const unpackAt = UNPACK.labels.entry;
  m.load(unpackAt, UNPACK.bytes);
  if (src + packed.length > unpackAt && src < unpackAt + UNPACK.bytes.length) throw new Error('overlaps the unpacker');
  m.load(src, packed);
  m.load(UNPACK.labels.args, [src & 0xff, src >> 8, dst & 0xff, dst >> 8]);
  const r = m.call(unpackAt, { maxT: 50000000 });
  let ok = true;
  for (let i = 0; i < expect.length; i++) if (m.peek(dst + i) !== expect[i]) { ok = false; break; }
  return { ok, t: r.tstates, margin };
}

// The ring unpacker given every byte of `blocks` in turn (each block packed
// on its own, as the loop needs); T-states of each get_byte call.
// The decoder at #6000, its ring at #6100, the packed bytes from #6200; a
// stream longer than the memory left is moved down as it is read (as a
// player would page in the next bank), which the decoder does not see.
const RING_AT = z80.assemble('        define  ORIGIN #6000\n        define  RING #6100\n' + RINGSRC);
function z80Ring(blocks) {
  const m = z80.createMachine({ model: '128k' });
  m.load(0x6000, RING_AT.bytes);
  const BASE = 0x6200;
  const TOP = 0xf000;
  const srcAt = RING_AT.labels.src;
  const times = [];
  let ok = true;
  for (const b of blocks) {
    let from = 0;                       // the packed byte now at BASE
    const place = () => { m.load(BASE, b.packed.slice(from, from + (0x10000 - BASE))); };
    place();
    m.load(RING_AT.labels.args, [BASE & 0xff, BASE >> 8]);
    m.call(RING_AT.labels.entry_restart);
    for (let i = 0; i < b.plain.length; i++) {
      const src = m.peekWord(srcAt);
      if (src >= TOP) {
        from += src - BASE;
        place();
        m.poke(srcAt, BASE & 0xff);
        m.poke(srcAt + 1, BASE >> 8);
      }
      const r = m.call(RING_AT.labels.entry_get);
      // Less entry_get's LD (nn),A and RET: what is left is the player's
      // CALL get_byte and the decoder itself.
      times.push(r.tstates - 13 - 10);
      if (m.peek(RING_AT.labels.result) !== b.plain[i]) ok = false;
    }
  }
  return { ok, times };
}

function stubTime() {
  const m = z80.createMachine({ model: '128k' });
  m.load(0x8000, STUB.bytes);
  m.loadBank(4, 3, [0xc9]);       // Play in bank 4: just RET
  m.poke(0x5b5c, 0x10);
  const r = m.call(STUB.labels.music_play);
  return { t: r.tstates - 10, pagedBack: m.port7ffd === 0x10 && m.peek(0x5b5c) === 0x10, pagings: m.pagings.length };
}

// ---------------------------------------------------------------- stream items, per frame

// Bytes read on each frame of a repeat-free stream segment (and where the
// loop point is): the data a decoder must give on that frame.
function bytesPerFrame(seg) {
  const per = [];
  let i = 0;
  let pending = 0;
  const pop = (v) => { let n = 0; for (let b = v; b; b >>= 1) n += b & 1; return n; };
  while (i < seg.length) {
    const c = seg[i];
    if (c === 0xfd) { pending += 2; i += 2; continue; }
    if (c === 0xfe || c === 0xff) { if (per.length) per[per.length - 1] += 1; break; }
    let len;
    let frames = 1;
    if (c < 0x40) { len = 1; frames = c + 1; } else if (c < 0x80) len = 1 + pop(c & 0x3f);
    else if (c < 0xc0) len = 2 + pop(c & 0x3f) + pop(seg[i + 1]);
    else throw new Error('a Repeat item in a repeat-free stream');
    per.push(len + pending);
    for (let k = 1; k < frames; k++) per.push(0);
    pending = 0;
    i += len;
  }
  return per;
}

// ---------------------------------------------------------------- the songs

function pt3Song(name) { return F.importPT3(fs.readFileSync(path.join('tests/golden/pt3', name + '.pt3'))).song; }

// The .tap as the exporter makes it, in the compact form.
function tapSize(song) {
  return F.exportTap(song, { target: 'ZX128', form: 'compact' }).bytes.length;
}

function packedTap(full, code, banks, basicLen) {
  // The same .tap with the code block packed (and each bank block packed),
  // the unpacker carried in the code block: one more header-and-block pair
  // is not needed, as the unpacker runs from the code block itself.
  const blockOverhead = 2;
  let size = 2 * (19 + 2) + basicLen + blockOverhead;
  size += lz.pack(code).length + UNPACK_SIZE + 12 + blockOverhead;  // +12: LD HL, LD DE, CALL the unpacker, JP to the program [C: 3 + 3 + 3 + 3]
  for (const b of banks) size += lz.pack(b).length + blockOverhead;
  return { full, packed: size };
}

function main() {
  const report = { date: new Date().toISOString().slice(0, 10), assembler: z80.assemblerVersion().split(/\r?\n/)[0], songs: [], pieces: [] };
  const lines = [];
  const say = (s) => lines.push(s === undefined ? '' : s);
  say('Size study, ' + report.date + ' (M: ' + report.assembler + '; test-only Z80 core; 128K; uncontended T-states; a 128K frame is ' + FRAME + ' T, 15% is ' + LIMIT + ' T)');
  say();
  say('Prototypes (scripts/size-study/, none in any export): one-shot unpacker ' + UNPACK_SIZE + ' bytes; ring unpacker ' + RING_CODE +
    ' bytes of code + ' + RING_WORK + ' bytes of state + a 256-byte ring; bank stub ' + STUB_SIZE + ' bytes.');
  const stub = stubTime();
  say('Bank stub: ' + stub.t + ' T per Play call on top of Play itself (bank paged in and back: ' + stub.pagedBack + ').');
  const extras = {
    jump: X.jump_end - X.jump_dispatch, shift: X.shift_end - X.shift_dispatch, more: X.more_end - X.more_dispatch,
    octave: X.octave_end - X.octave_note, volume: X.volume_end - X.volume_level,
  };
  say('Compact player additions (assembled alone): shared-ending jump ' + extras.jump + ' bytes; transposed tracks ' + extras.shift +
    ' more; 255 sounds and ornaments ' + extras.more + '; one-octave note table ' + extras.octave + ' + 24 for the octave; worked-out volume ' + extras.volume + '.');
  report.prototypes = { unpack: UNPACK_SIZE, ringCode: RING_CODE, ringWork: RING_WORK, stub: STUB_SIZE, stubT: stub.t, extras };
  // Times of the extra pieces in the core.
  {
    const m = z80.createMachine({ model: '128k' });
    m.load(0x8000, EXTRAS.bytes);
    let worstOct = 0;
    for (let n = 0; n < 96; n++) worstOct = Math.max(worstOct, m.call(X.octave_note, { registers: { a: n } }).tstates - 10);
    let worstVol = 0;
    for (let v = 0; v < 16; v++) for (let l = 0; l < 16; l++) worstVol = Math.max(worstVol, m.call(X.volume_level, { registers: { a: l, c: v } }).tstates);
    report.prototypes.octaveT = worstOct;
    report.prototypes.volumeT = worstVol;
    // A sound chosen above the old limit: item #EB n, looked up in the song's table.
    m.load(0xbd62, [0x00, 0x90]);
    m.load(0x9000 + 2 * 200, [0x10, 0x00]);
    m.load(0xa000, [200]);
    report.prototypes.soundNT = m.call(X.sound_n, { registers: { b: 0xbd, h: 0xbd, d: 0xa0, e: 0x00 } }).tstates;
    say('Sound item above the old limit (#EB n): ' + report.prototypes.soundNT + ' T each time one is met.');
    // The app's own tuning on a 128K: does one octave halved give the rest?
    const look = core.songPeriodLookup({ target: { machine: 'ZX128', clock: core.CLOCKS.ZX128 } });
    const all = [];
    for (let n = core.NOTE_MIN; n <= core.NOTE_MAX; n++) all.push(look(n));
    const differs = (round) => all.reduce((k, p, i) => {
      if (i < 12) return k;
      const sh = Math.floor(i / 12);
      const b = all[i % 12];
      return k + ((round ? (b + (1 << (sh - 1))) >> sh : b >> sh) !== p ? 1 : 0);
    }, 0);
    report.appTuning = { notes: all.length, differFloor: differs(false), differRound: differs(true) };
    say('The app\'s own tuning on a 128K (' + all.length + ' notes): one octave halved differs on ' +
      report.appTuning.differFloor + ' (floor) / ' + report.appTuning.differRound + ' (rounded).');
    say('Slowest one-octave note lookup ' + worstOct + ' T (one channel, note 95); slowest worked-out volume ' + worstVol + ' T (one channel).');
  }
  say();

  const songs = SONG_NAMES.map((n) => [n, pt3Song(n)]);
  for (const [name, song] of songs) {
    const row = { name };
    const sp = F.buildSpectrum(song, { target: 'ZX128', form: 'compact' });
    const ss = F.buildSpectrum(song, { target: 'ZX128', form: 'stream' });
    const comp = F.buildCompact(song, { target: 'ZX128' });
    if (!comp.ok) throw new Error(name + ': ' + comp.reason);
    const c = readCompact(comp.data);
    const u = usageOf(c);
    row.frames = sp.frames.length;
    row.compactData = comp.data.length;
    row.parts = comp.report.parts;
    row.compactPlayer = sp.player;
    row.compactPlayerSize = P[sp.playerKey].size;
    row.streamData = ss.bytes - P.stream.size;
    row.streamBanked = ss.banks.length > 0;
    row.chosen = F.buildSpectrum(song, { target: 'ZX128' }).form;

    // Part 1.
    const tc = trimmedCompact(u);
    row.trim = { switches: tc.switches, switched: tc.switched, left: tc.left, trimmed: tc.trimmed };
    const streamUse = { repeats: ss.report.repeats, banked: ss.banks.length > 0, events: false };
    const ts = trimmedStream(streamUse);
    row.trimStream = ts;

    // Part 2.
    row.smarter = smarterData(c);

    // Part 3: packed whole, unpacked once.
    const played = core.sequenceSong(song);
    const packedStream = F.packStream(played.frames, { loopFrame: played.loopFrame, measure: true });
    const streamAll = Uint8Array.from(packedStream.segments.flatMap((s) => Array.from(s)));
    const compactCode = sp.code;
    const lzCompact = lz.pack(comp.data);
    const lzCompactCode = lz.pack(compactCode);
    const lzStream = lz.pack(streamAll);
    const check = (p, x) => { const r = lz.unpack(p).bytes; if (r.length !== x.length || r.some((v, i) => v !== x[i])) throw new Error(name + ': the packer does not round-trip'); };
    check(lzCompact, comp.data); check(lzStream, streamAll); check(lzCompactCode, compactCode);
    const z = z80Unpack(lzCompactCode, compactCode, 0x6000, true);
    if (!z.ok) throw new Error(name + ': the Z80 unpacker gives different bytes');
    row.pack = {
      compact: lzCompact.length, compactCode: compactCode.length, compactCodePacked: lzCompactCode.length,
      stream: streamAll.length, streamPacked: lzStream.length,
      unpackT: z.t, margin: z.margin,
      tapCompact: tapSize(song), tapStream: F.exportTap(song, { target: 'ZX128', form: 'stream' }).bytes.length,
    };
    const basicLen = F.tapBasicLoader(0x5fff, 0x6000).length + 2;
    row.pack.tapCompactPacked = packedTap(row.pack.tapCompact, compactCode, [], basicLen).packed;
    row.pack.tapStreamPacked = packedTap(row.pack.tapStream, ss.code, ss.banks.map((b) => b.bytes), basicLen).packed;

    // Part 4a: the stream, repeat-free, packed in a 256-byte ring, unpacked as it plays.
    const flat = F.packStream(played.frames, { loopFrame: played.loopFrame, repeats: false, measure: true });
    const seg = Uint8Array.from(flat.segments.flatMap((s) => Array.from(s)));
    const loopAt = flat.loopOffset + flat.segments.slice(0, flat.loopSegment).reduce((s, x) => s + x.length, 0);
    const blocks = [seg.slice(0, loopAt), seg.slice(loopAt)].filter((b) => b.length).map((plain) => ({ plain, packed: lz.pack(plain, { mode: 'ring' }) }));
    blocks.forEach((b) => { const r = lz.unpack(b.packed, { mode: 'ring' }).bytes; if (r.length !== b.plain.length || r.some((v, i) => v !== b.plain[i])) throw new Error(name + ': ring round trip'); });
    const ringPacked = blocks.reduce((s, b) => s + b.packed.length, 0);
    const rz = z80Ring(blocks);
    if (!rz.ok) throw new Error(name + ': the Z80 ring unpacker gives different bytes');
    const per = bytesPerFrame(seg);
    let worstFrame = 0;
    let at = 0;
    for (const n of per) { let t = 0; for (let k = 0; k < n; k++) t += rz.times[at + k]; at += n; worstFrame = Math.max(worstFrame, t); }
    row.ring = {
      repeatFree: seg.length, withRepeats: streamAll.length, packed: ringPacked, mostBytesAFrame: Math.max(...per),
      slowestByte: Math.max(...rz.times), worstFrameT: worstFrame,
      // in main memory: the stream player (without Repeat and banks), the decoder, its ring and state, the packed stream
      ram: ts.trimmed + RING_CODE + RING_WORK + 256 + ringPacked,
    };
    // Window sizes beyond 256 (sizes only: the decoder would need 2-byte distances).
    row.ring.w1024 = [seg.slice(0, loopAt), seg.slice(loopAt)].filter((b) => b.length).reduce((s, b) => s + lz.pack(b, { window: 1024, end: false }).length, 0);

    // Part 4b: the compact form, each track packed on its own, unpacked at each pattern start.
    let packedTracks = 0;
    let worstPatternT = 0;
    let biggestPattern = 0;
    const packedOf = new Map();
    for (const t of c.tracks) {
      const p = lz.pack(t.bytes);
      packedOf.set(t.at, { p, plain: t.bytes });
      packedTracks += p.length;
    }
    for (const pat of c.patterns) {
      let t = 0;
      let plain = 0;
      for (const off of pat) {
        const e = packedOf.get(off);
        const r = z80Unpack(e.p, e.plain, 0xa000, false);
        if (!r.ok) throw new Error(name + ': track unpack');
        t += r.t;
        plain += e.plain.length;
      }
      worstPatternT = Math.max(worstPatternT, t);
      biggestPattern = Math.max(biggestPattern, plain);
    }
    // The slowest Play of the compact player on this song, measured.
    const machine = z80.createMachine({ model: '128k' });
    const player = P[sp.playerKey];
    machine.load(player.origin, P.bytesOf(player));
    machine.load(player.labels.song, comp.data);
    const run = z80.playFrames(machine, { start: player.labels.start, play: player.labels.play, frames: comp.frames.length });
    for (let i = 0; i < comp.frames.length; i++) {
      for (let k = 0; k < 14; k++) if (run.frames[i][k] !== comp.frames[i][k]) throw new Error(name + ': the player differs from the app at frame ' + i);
    }
    row.compactLongest = run.longest;
    const nonTrack = comp.data.length - row.smarter.trackBytes;
    // Unpacking the next pattern ahead, a little each frame, while this one
    // plays: the bytes needed a frame, from the shortest a pattern can last
    // (its rows at the song's lowest speed); each byte at the ring
    // decoder's slowest (a resumable unpacker is the same work).
    const speeds = [c.h.speed];
    for (const t of c.tracks) for (const it of t.items) if (it[0] === 0xe6) speeds.push(it[1]);
    const lowSpeed = Math.min(...speeds);
    let aheadBytes = 0;
    comp.report.positions && c.positions.forEach((p, i) => {
      const songPattern = song.patterns[song.positions[Math.min(i, song.positions.length - 1)]];
      const next = c.patterns[c.positions[(i + 1) % c.positions.length]];
      const bytes = next.reduce((n, off) => n + packedOf.get(off).plain.length, 0);
      aheadBytes = Math.max(aheadBytes, Math.ceil(bytes / (songPattern.rows * lowSpeed)));
    });
    row.perPattern = {
      aheadBytes, aheadT: aheadBytes * Math.max(...rz.times), lowSpeed,
      trackBytes: row.smarter.trackBytes, packedTracks, biggestPattern, worstPatternT,
      worstFrameT: run.longest + worstPatternT,
      ram: row.compactPlayerSize + nonTrack + packedTracks + biggestPattern + UNPACK_SIZE,
      ramNow: row.compactPlayerSize + comp.data.length,
    };

    // Part 5: higher limits.
    row.limits = { sounds: c.sounds.length, ornaments: c.ornaments.length, rows: c.rows.length, notes: c.notes.length };

    // Part 6.
    row.ram = ramMethods(c, song, row);
    report.songs.push(row);
  }

  // The listening pieces (one-chip only: release 1 plays one chip).
  for (const p of pieces.buildPieces()) {
    if (p.chips.length !== 1) { report.pieces.push({ id: p.id, name: p.name, skipped: 'two chips' }); continue; }
    const frames = p.chips[0].map((f) => Uint8Array.from(f));
    const st = F.packStream(frames, { loops: false, measure: true });
    const all = Uint8Array.from(st.segments.flatMap((s) => Array.from(s)));
    const flat = F.packStream(frames, { loops: false, repeats: false, measure: true });
    const seg = Uint8Array.from(flat.segments.flatMap((s) => Array.from(s)));
    const ring = lz.pack(seg, { mode: 'ring' });
    const rz = z80Ring([{ plain: seg, packed: ring }]);
    if (!rz.ok) throw new Error(p.id + ': ring');
    const per = bytesPerFrame(seg);
    let worst = 0;
    let at = 0;
    for (const n of per) { let t = 0; for (let k = 0; k < n; k++) t += rz.times[at + k]; at += n; worst = Math.max(worst, t); }
    const code = new Uint8Array(P.stream.size + 5 + 1 + all.length);
    code.set(P.bytesOf(P.stream), 0);
    code.set(F.streamBytes(st), P.stream.size);
    const realCode = code.slice(0, P.stream.size + F.streamBytes(st).length);
    const lzc = lz.pack(realCode);
    const z = z80Unpack(lzc, realCode, 0x6000, true);
    if (!z.ok) throw new Error(p.id + ': unpack');
    const ts = trimmedStream({ repeats: st.repeats, banked: false, events: false });
    report.pieces.push({
      id: p.id, name: p.name, frames: frames.length, stream: all.length, repeats: st.repeats, packed: lz.pack(all).length,
      code: realCode.length, codePacked: lzc.length, unpackT: z.t, repeatFree: seg.length, ring: ring.length,
      mostBytesAFrame: Math.max(...per), worstFrameT: worst, trimmedPlayer: ts.trimmed, trimmedLeft: ts.left,
    });
  }

  writeReport(report, say);
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'size-study.txt'), lines.join('\n') + '\n');
  fs.writeFileSync(path.join(OUT, 'size-study.json'), JSON.stringify(report, (k, v) => (v instanceof Set ? [...v] : v), 1));
  console.log(lines.join('\n'));
}

// ---------------------------------------------------------------- part 6

function ramMethods(c, song, row) {
  const out = {};
  // One-octave note table: periods of the lowest octave stored, the rest
  // halved per octave (floor, and rounded); how many notes then differ.
  const notes = c.notes;
  const derive = (round) => notes.map((p, i) => {
    if (i < 12) return p;
    const k = Math.floor(i / 12);
    const b = notes[i % 12];
    return round ? (b + (1 << (k - 1))) >> k : b >> k;
  });
  const differ = (d) => d.reduce((n, v, i) => n + (v !== notes[i] ? 1 : 0), 0);
  out.notes = { stored: notes.length, differFloor: differ(derive(false)), differRound: differ(derive(true)),
    saved: Math.max(0, 2 * (notes.length - 12)) };
  // The app's own tuning on a 128K, the 96 notes.
  // Volume rows: do they follow the rule round(v * l / 15)?
  let ruleRows = 0;
  for (const r of c.rows) {
    const v = r[15];
    if (r.every((x, l) => x === Math.round(v * l / 15))) ruleRows++;
  }
  out.volume = { rows: c.rows.length, followRule: ruleRows, bytes: 16 * c.rows.length };
  // Two 4-bit values per byte: volume rows (8 bytes a row) and ornaments
  // whose steps all fit -8 to +7.
  let ornSaved = 0;
  let ornFit = 0;
  for (const o of c.ornaments) {
    if (o.steps.every((s) => s >= -8 && s <= 7)) { ornFit++; ornSaved += o.steps.length - Math.ceil(o.steps.length / 2); }
  }
  out.nibbles = { volumeSaved: 8 * c.rows.length, ornaments: c.ornaments.length, ornFit, ornSaved };
  // Sounds: how many are a plain list of volumes (one-byte lines), so a
  // setting-based form could describe them.
  out.sounds = { count: c.sounds.length, bytes: c.sounds.reduce((s, x) => s + x.bytes, 0), oneByte: c.sounds.filter((s) => s.size === 1).length };
  // Paged bank: main memory used now (player + data + working memory) and with
  // everything in a bank but the stub.
  const work = 768;
  out.bank = { mainNow: row.compactPlayerSize + row.compactData + work, mainWithBank: STUB_SIZE };
  return out;
}

// The library's sounds: a list of frames against settings.
function librarySounds() {
  const lib = App.presets.library.sounds;
  const rows = [];
  for (const id of Object.keys(lib)) {
    const s = lib[id].sound;
    const vol = (s.volume || 'F').replace('|', '');
    const loopAt = (s.volume || '').indexOf('|');
    const loopLen = loopAt >= 0 ? vol.length - loopAt : 1;
    const period = s.vibrato ? Math.round(50 / s.vibrato.hz) : 1;
    const from = s.vibrato ? s.vibrato.from || 0 : 0;
    const gcd = (a, b) => (b ? gcd(b, a % b) : a);
    const lcm = (a, b) => (a * b) / gcd(a, b);
    const lines = Math.min(64, Math.max(vol.length, from + (s.vibrato ? lcm(loopLen, period) : 0)) + (s.slide ? s.slide.frames : 0));
    const size = s.vibrato || s.slide || s.hz ? 4 : s.noise ? 2 : 1;
    const listBytes = 2 + lines * size;
    const settings = Math.ceil(vol.length / 2) + 2 + (s.fade ? 1 : 0) + (s.vibrato ? 3 : 0) + (s.noise ? 2 : 0) + (s.slide ? 2 : 0) +
      (s.glide ? 1 : 0) + (s.buzz ? 2 : 0) + (s.hz ? 2 : 0);
    rows.push({ id, lines, size, listBytes, settings });
  }
  return rows;
}

function writeReport(r, say) {
  const pad = (s, n) => String(s).padEnd(n);
  const num = (s, n) => String(s).padStart(n);
  say('Six real PT3 songs, 128K target. Bytes unless said.');
  say();
  say('Part 1: trimmed players (program build, as in the .tap). Compact: ' + P.compact.size + ' full, ' + P.compactLite.size + ' lite. Stream: ' + P.stream.size + '.');
  for (const s of r.songs) {
    say('  ' + pad(s.name, 16) + 'uses ' + s.compactPlayer + ' (' + s.compactPlayerSize + '); switches it can take: ' + (s.trim.switches.join(' ') || 'none') +
      ' -> ' + s.trim.switched + ' [M]; then without ' + (s.trim.left.map(([n, b]) => n + ' ' + b).join('; ') || 'nothing') + ' -> ' + s.trim.trimmed + ' [C]');
    say('  ' + pad('', 16) + 'stream player without ' + (s.trimStream.left.map(([n, b]) => n + ' ' + b).join('; ') || 'nothing') + ' -> ' + s.trimStream.trimmed + ' [C]');
  }
  say();
  say('Part 2: smarter compact data (tracks only).');
  for (const s of r.songs) {
    const m = s.smarter;
    say('  ' + pad(s.name, 16) + num(m.trackBytes, 6) + ' in ' + m.tracks + ' tracks; ' + m.sameShape + ' have the same items as another but for their notes; ' + m.shifted + ' are another moved, saving ' + m.shiftSaved +
      '; then ' + m.ended + ' share an ending, saving ' + m.endSaved + '; of ' + s.compactData + ' data');
  }
  say();
  say('Part 3: packed, unpacked once. data | packed, code block (player + data) | packed, unpack T, in-place margin; .tap now -> packed');
  for (const s of r.songs) {
    const p = s.pack;
    say('  ' + pad(s.name, 16) + 'compact ' + s.compactData + ' -> ' + p.compact + '; block ' + p.compactCode + ' -> ' + p.compactCodePacked + ', ' + p.unpackT + ' T, margin ' + p.margin +
      '; stream ' + p.stream + ' -> ' + p.streamPacked + '; .tap compact ' + p.tapCompact + ' -> ' + p.tapCompactPacked + ', stream ' + p.tapStream + ' -> ' + p.tapStreamPacked);
  }
  say();
  say('Part 4a: stream unpacked as it plays (256-byte ring, no Repeat items).');
  for (const s of r.songs) {
    const g = s.ring;
    say('  ' + pad(s.name, 16) + 'with Repeats ' + g.withRepeats + ', without ' + g.repeatFree + ', ring-packed ' + g.packed + ' (1,024-byte window ' + g.w1024 + '); at most ' + g.mostBytesAFrame +
      ' bytes a frame, slowest byte ' + g.slowestByte + ' T, slowest frame of unpacking ' + g.worstFrameT + ' T (' + pct(g.worstFrameT) + '); main memory in all ' + g.ram);
  }
  say();
  say('Part 4b: compact, each track packed, unpacked at each pattern start.');
  for (const s of r.songs) {
    const g = s.perPattern;
    say('  ' + pad(s.name, 16) + 'tracks ' + g.trackBytes + ' -> ' + g.packedTracks + '; buffer ' + g.biggestPattern + '; unpack at a pattern start up to ' + g.worstPatternT +
      ' T; slowest Play ' + s.compactLongest + ' T, both ' + g.worstFrameT + ' T (' + pct(g.worstFrameT) + '); memory ' + g.ramNow + ' now, ' + g.ram + ' this way');
    say('  ' + pad('', 16) + 'or the next pattern unpacked ahead: at most ' + g.aheadBytes + ' bytes a frame (lowest speed ' + g.lowSpeed + '), about ' + g.aheadT +
      ' T a frame [C], with a second buffer of ' + g.biggestPattern + ' bytes');
  }
  say();
  const pc = P.compact.labels;
  say('Compact player Start: ' + (pc.stop - pc.start) + ' bytes of the ' + P.compact.size + ' (program build).');
  say('Part 5 and 6: limits and RAM methods.');
  for (const s of r.songs) {
    const m = s.ram;
    say('  ' + pad(s.name, 16) + 'sounds ' + s.limits.sounds + ', ornaments ' + s.limits.ornaments + ', volume rows ' + s.limits.rows + ', notes ' + s.limits.notes +
      '; one-octave notes differ ' + m.notes.differFloor + ' (floor) / ' + m.notes.differRound + ' (rounded) of ' + m.notes.stored + ', table bytes saved ' + m.notes.saved +
      '; volume rows on the rule ' + m.volume.followRule + ' of ' + m.volume.rows + '; nibbles save ' + m.nibbles.volumeSaved + ' (rows) + ' + m.nibbles.ornSaved +
      ' (ornaments, ' + m.nibbles.ornFit + ' of ' + m.nibbles.ornaments + ' fit); sounds ' + m.sounds.count + ' (' + m.sounds.oneByte + ' one-byte), ' + m.sounds.bytes + ' bytes; main memory ' + m.bank.mainNow + ' -> ' + m.bank.mainWithBank + ' with a bank');
  }
  say();
  const lib = librarySounds();
  r.library = lib;
  const sum = (k) => lib.reduce((n, x) => n + x[k], 0);
  say('Library sounds (' + lib.length + '): as a list of frames ' + sum('listBytes') + ' bytes in all [C], as settings ' + sum('settings') + ' [C]; largest list ' +
    Math.max(...lib.map((x) => x.listBytes)) + ', largest settings ' + Math.max(...lib.map((x) => x.settings)));
  say();
  say('Listening pieces (one chip; stream form only: they are register frames, not songs).');
  for (const p of r.pieces) {
    if (p.skipped) { say('  ' + pad(p.id, 4) + pad(p.name, 26) + 'skipped: ' + p.skipped); continue; }
    say('  ' + pad(p.id, 4) + pad(p.name, 26) + 'stream ' + num(p.stream, 5) + ' (' + p.repeats + ' Repeats) -> ' + num(p.packed, 5) + '; block ' + p.code + ' -> ' + p.codePacked +
      ' (' + p.unpackT + ' T); ring: ' + p.repeatFree + ' -> ' + p.ring + ', ' + p.mostBytesAFrame + ' bytes a frame at most, ' + p.worstFrameT + ' T; trimmed player ' + p.trimmedPlayer);
  }
}

main();
