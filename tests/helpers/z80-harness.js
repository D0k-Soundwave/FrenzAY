// SPDX-License-Identifier: GPL-3.0-or-later
// A test-only Spectrum: the Z80 processor core in tests/vendor/z80.js (MIT,
// kept unchanged) with 128K memory banks, the sound chip's ports and frame
// interrupts. It runs the players we export and records every chip write,
// frame by frame, so the tests can compare them with the app's own register
// frames. Never part of the app (NFR-008): nothing under src may load it.
//
// What it models, and only that:
//   - memory: a ROM area (empty, with two stand-ins: the frame interrupt at
//     #0038 and the ROM tape loader at #0556), bank 5 at #4000, bank 2 at
//     #8000 and the bank chosen by port #7FFD at #C000;
//   - ports: #FFFD selects a chip register, #BFFD writes it, #7FFD pages
//     memory (bits 0 to 2 = bank, bit 5 locks), #FE reads the keyboard;
//   - the frame interrupt every 70,908 T-states on a 128K and 71,680 on a
//     Pentagon (docs/03-hardware-reference.md), in interrupt mode 1;
//   - a 48K (model '48k', mixed-player-spec.md 15 test 17): port #7FFD
//     reaches nothing, so bank 0 stays at #C000; its frame of 69,888
//     T-states [P: the 48K's ULA timing, 224 T a line x 312 lines, World
//     of Spectrum 48K reference]; and a 128K whose paging is already
//     locked (option locked, as 48 BASIC leaves it);
//   - for a .tap file: the BASIC statements our loaders use (BORDER, CLEAR,
//     LOAD "" SCREEN$, LOAD "" CODE, RANDOMIZE USR, and IF USR ... THEN
//     PRINT "text"), carried out by the harness itself (the border's colour
//     is kept, not drawn; the text PRINT prints is recorded, not drawn):
//     USR's value is BC when the code returns, and IF runs its THEN where
//     that is not 0; the screen is bank 5's first 6,912 bytes.
// The chip itself is not modelled beyond its 16 registers: the frames are
// the values written, which is what is compared.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');

// OUTI and OUTD put B on the address bus after decrementing it (Z80
// instruction set reference, World of Spectrum, read 3 December 2026); the
// vendored core writes to the port before it decrements B. Each routine is
// corrected here, on the text as loaded, by moving its decrement first; the
// file itself stays unchanged. A core that no longer has the expected text
// stops the tests rather than running uncorrected.
function correctOut(src, name) {
  const re = new RegExp('(let ' + name + ' = function\\(\\)\\r?\\n\\{\\r?\\n)' +
    '(   core\\.io_write\\(\\(b << 8\\) \\| c, core\\.mem_read\\(l \\| \\(h << 8\\)\\)\\);[\\s\\S]*?)' +
    '   b = do_dec\\(b\\);\\r?\\n');
  if (!re.test(src)) throw new Error('tests/vendor/z80.js: ' + name + ' is not as expected; the harness cannot correct it');
  return src.replace(re, '$1   b = do_dec(b);\n$2');
}

function loadCore() {
  let src = fs.readFileSync(path.join(ROOT, 'tests/vendor/z80.js'), 'utf8');
  src = correctOut(correctOut(src, 'do_outi'), 'do_outd');
  // The file declares one function, Z80, and nothing else. It was written for
  // a page and compares `this` with `window`; a stand-in is given here so the
  // file itself stays unchanged.
  return new Function('window', src + '\nreturn Z80;')({});
}
const Z80 = loadCore();

const FRAME_T = Object.freeze({ '128k': 70908, pentagon: 71680, '48k': 69888 });
const RETURN_TRAP = 0x3ffe;        // where a routine called by the harness returns to
const LD_BYTES = 0x0556;           // the ROM tape loader
const TRAP_PORT = 0xff;            // OUT (#FF),A in the ROM area marks a trap
const OUT_T = 11;                  // T-states of that OUT, not counted
const NO_WRITE = 0xff;

function createMachine(options) {
  const o = options || {};
  const model = o.model || '128k';
  if (!FRAME_T[model]) throw new Error('unknown model: ' + model);
  const rom = new Uint8Array(16384);
  // The frame interrupt stand-in at #0038: EI; RET (the real ROM also scans
  // the keyboard and counts frames; our programs read the keyboard themselves).
  rom[0x38] = 0xfb;
  rom[0x39] = 0xc9;
  // A trap is OUT (#FF),A placed in the ROM area: the harness sees the write
  // to that port and acts for the address it came from. Our machine decodes
  // no real port there (bit 1 of the port is set).
  const placeTrap = (addr) => { rom[addr] = 0xd3; rom[addr + 1] = TRAP_PORT; };
  placeTrap(RETURN_TRAP);
  const banks = [];
  for (let i = 0; i < 8; i++) banks.push(new Uint8Array(16384));
  const ay = { selected: 0, regs: new Uint8Array(16) };
  const m = {
    model,
    frameT: FRAME_T[model],
    ay,
    port7ffd: 0,
    locked: !!o.locked,
    pages: model !== '48k',
    pagings: [],
    writes: [],          // every chip write since the log was last cleared
    traps: new Map(),    // address -> function(machine)
    keyboard: () => 0xff,
    t: 0,                // T-states since the machine started
    trapHit: false,
    returned: false,
  };
  let high = banks[0];

  const memRead = (addr) => {
    if (addr < 0x4000) return rom[addr];
    if (addr < 0x8000) return banks[5][addr - 0x4000];
    if (addr < 0xc000) return banks[2][addr - 0x8000];
    return high[addr - 0xc000];
  };
  const cpu = new Z80({
    mem_read: memRead,
    mem_write: (addr, v) => {
      if (addr < 0x4000) return;
      if (addr < 0x8000) banks[5][addr - 0x4000] = v;
      else if (addr < 0xc000) banks[2][addr - 0x8000] = v;
      else high[addr - 0xc000] = v;
    },
    io_read: (port) => {
      if ((port & 0xc002) === 0xc000) return ay.regs[ay.selected & 15];
      if ((port & 1) === 0) return m.keyboard(port, m) & 0xff;
      return 0xff;
    },
    io_write: (port, v) => {
      v &= 0xff;
      if ((port & 0xff) === TRAP_PORT) { m.trapHit = true; return; }
      if ((port & 0xc002) === 0xc000) { ay.selected = v; return; }
      if ((port & 0xc002) === 0x8000) {
        if (ay.selected < 16) {
          ay.regs[ay.selected] = v;
          m.writes.push({ reg: ay.selected, value: v });
        }
        return;
      }
      if ((port & 0x8002) === 0) {
        if (m.locked || !m.pages) return;
        m.port7ffd = v;
        high = banks[v & 7];
        m.pagings.push(v);
        if (v & 0x20) m.locked = true;
      }
    },
  });
  cpu.reset();
  m.cpu = cpu;

  m.peek = (addr) => memRead(addr & 0xffff);
  m.poke = (addr, v) => {
    addr &= 0xffff;
    if (addr < 0x4000) rom[addr] = v & 0xff;
    else if (addr < 0x8000) banks[5][addr - 0x4000] = v & 0xff;
    else if (addr < 0xc000) banks[2][addr - 0x8000] = v & 0xff;
    else high[addr - 0xc000] = v & 0xff;
  };
  m.setPaging = (v) => { m.port7ffd = v; high = banks[v & 7]; };
  m.setTrap = (addr, fn) => { placeTrap(addr); m.traps.set(addr, fn); };
  m.peekWord = (addr) => m.peek(addr) | (m.peek(addr + 1) << 8);
  m.load = (addr, bytes) => { for (let i = 0; i < bytes.length; i++) m.poke(addr + i, bytes[i]); };
  m.loadBank = (bank, offset, bytes) => { banks[bank].set(bytes, offset); };
  m.bank = (n) => banks[n];
  m.state = () => cpu.getState();
  m.setRegisters = (values) => { const s = cpu.getState(); Object.assign(s, values); cpu.setState(s); };

  // Runs one instruction, then a trap if the instruction was one, and the
  // frame interrupt when one is due. Gives the T-states used.
  m.step = (interrupts) => {
    let used = cpu.run_instruction();
    if (m.trapHit) {
      m.trapHit = false;
      used -= OUT_T;
      const s = cpu.getState();
      const from = (s.pc - 2) & 0xffff;
      if (from === RETURN_TRAP) m.returned = true;
      else {
        const fn = m.traps.get(from);
        if (!fn) throw new Error('a trap with no handler at ' + hex(from));
        fn(m);
      }
    }
    // A halted processor reports 1 T-state per step: wait for the next
    // interrupt in one go.
    if (interrupts && used === 1) {
      const next = (Math.floor(m.t / m.frameT) + 1) * m.frameT;
      used = Math.max(1, next - m.t);
    }
    const before = Math.floor(m.t / m.frameT);
    m.t += used;
    if (interrupts && Math.floor(m.t / m.frameT) !== before) {
      if (m.onFrame) m.onFrame(m);
      cpu.interrupt(false, 0xff);
    }
    return used;
  };

  // Calls a routine and runs it until it returns. No interrupts.
  // options: { maxT, registers, stack }. Gives { tstates, writes }.
  m.call = (addr, opts) => {
    const c = opts || {};
    const maxT = c.maxT || 10000000;
    const s = cpu.getState();
    // The stack sits below the players' load address, where a .tap program
    // has it, never in the banked memory at #C000.
    s.sp = ((c.stack === undefined ? 0x5f00 : c.stack) - 2) & 0xffff;
    s.halted = false;
    m.poke(s.sp, RETURN_TRAP & 0xff);
    m.poke(s.sp + 1, RETURN_TRAP >> 8);
    s.pc = addr;
    if (c.registers) Object.assign(s, c.registers);
    cpu.setState(s);
    m.writes = [];
    m.returned = false;
    let t = 0;
    while (!m.returned) {
      t += m.step(false);
      if (t > maxT) throw new Error('the routine at ' + hex(addr) + ' did not return within ' + maxT + ' T-states');
    }
    return { tstates: t, writes: m.writes };
  };

  // Runs a program from `addr` as BASIC would with USR: interrupts on in
  // mode 1 and a frame interrupt every frame, until it returns or `frames`
  // frames have passed. options: { stack, frames, keyAt, keys, onFrame,
  // lowestStack, countAt, press, snapAt }: onFrame(machine, n, count) is called at each
  // frame interrupt once n frames are recorded; lowestStack keeps the
  // lowest stack pointer reached (lowest in the result); countAt, an
  // address: count is how many times the program has reached it; snapAt, an
  // address: snap is the screen memory (6,912 bytes from 16,384) the first
  // time the program reaches it, null if it never does.
  // Gives { returned, frames, frameWrites, lowest, count, snap }: frames[k] is the chip as it
  // stood at the end of frame k + 1 (counted from the first interrupt after
  // the program started), R13 as written in that frame; a last entry holds
  // what was written after the last interrupt, if anything was.
  m.runProgram = (addr, opts) => {
    const c = opts || {};
    const s = cpu.getState();
    s.sp = ((c.stack === undefined ? 0xff00 : c.stack) - 2) & 0xffff;
    m.poke(s.sp, RETURN_TRAP & 0xff);
    m.poke(s.sp + 1, RETURN_TRAP >> 8);
    s.pc = addr;
    // USR enters the code with its address in BC (the one-block .tap's code
    // finds itself from it: mixed-player-spec.md 10.2 point 5).
    s.b = addr >> 8;
    s.c = addr & 0xff;
    s.imode = 1;
    s.iff1 = 1;
    s.iff2 = 1;
    s.halted = false;
    s.iy = 0x5c3a;
    cpu.setState(s);
    const frames = [];
    const frameWrites = [];
    let frameNo = 0;
    m.writes = [];
    m.returned = false;
    // A key is pressed at frame keyAt and let go KEY_AT_HELD frames later
    // (a tape returns to BASIC only once its end key is let go, EXP-015),
    // and held in each [from, to) of keys: bit 0 of every half-row (CAPS
    // SHIFT, A, Q, 1, 0, P, ENTER, SPACE).
    // press, [[from, to, name], ...]: the named key held in [from, to),
    // read on its own half-row only (KEYS below).
    const held = () => (c.keyAt !== undefined && frameNo >= c.keyAt && frameNo < c.keyAt + KEY_AT_HELD) || (c.keys || []).some((k) => frameNo >= k[0] && frameNo < k[1]);
    m.keyboard = (port) => {
      if (held()) return 0xfe;
      let v = 0xff;
      for (const [from, to, name] of c.press || []) {
        if (frameNo < from || frameNo >= to) continue;
        const k = KEYS[name];
        if (!k) throw new Error('no key ' + name);
        if (((port >> 8) & (1 << k.row)) === 0) v &= ~(1 << k.bit);
      }
      return v;
    };
    m.onFrame = () => {
      if (frameNo > 0) {
        frames.push(snapshot(m.ay.regs, m.writes));
        frameWrites.push(m.writes);
        if (c.onFrame) c.onFrame(m, frames.length, count);
      }
      m.writes = [];
      frameNo++;
    };
    const most = c.frames === undefined ? 1000 : c.frames;
    let lowest = s.sp;
    let count = 0;
    let snap = null;
    while (frameNo <= most && !m.returned) {
      if (c.countAt !== undefined && cpu.getState().pc === c.countAt) count++;
      if (c.snapAt !== undefined && c.snapAt !== null && snap === null && cpu.getState().pc === c.snapAt) snap = banks[5].slice(0, 6912);
      m.step(true);
      if (c.lowestStack) { const sp = cpu.getState().sp; if (sp < lowest) lowest = sp; }
    }
    const tail = m.writes;
    if (tail.length && frameNo > 0) { frames.push(snapshot(m.ay.regs, tail)); frameWrites.push(tail); }
    m.onFrame = null;
    return { returned: m.returned, frames, frameWrites, lowest, count, snap };
  };
  return m;
}

const hex = (n) => '#' + n.toString(16).toUpperCase().padStart(4, '0');

// How many frames runProgram's keyAt key stays held: a short press.
const KEY_AT_HELD = 3;

// The keys runProgram's press option knows: the half-row (the address line
// A8 + row that selects it, 0 on that line) and the bit [P: the Spectrum
// keyboard matrix, ZX Spectrum 128 manual, port #FE].
const KEYS = Object.freeze({
  CAPS: { row: 0, bit: 0 }, A: { row: 1, bit: 0 }, Q: { row: 2, bit: 0 },
  ENTER: { row: 6, bit: 0 }, SPACE: { row: 7, bit: 0 }, SYMBOL: { row: 7, bit: 1 }
});

// One frame as the tests compare it: R0 to R12 as the chip holds them after
// the frame's writes, and R13 as the value written in that frame or NO_WRITE.
function snapshot(regs, writes) {
  const f = new Uint8Array(14);
  for (let r = 0; r < 13; r++) f[r] = regs[r];
  f[13] = NO_WRITE;
  for (const w of writes) if (w.reg === 13) f[13] = w.value;
  return f;
}

// Calls Start once, then Play `frames` times.
// options: { start, play, frames, onPlay(machine, index) }
// Gives { frames, longest, total, startWrites, calls: [{ tstates, writes }] }.
function playFrames(m, options) {
  const { start, play, frames } = options;
  const first = m.call(start);
  const out = [];
  let longest = 0;
  let total = 0;
  const calls = [];
  for (let i = 0; i < frames; i++) {
    const r = m.call(play);
    longest = Math.max(longest, r.tstates);
    total += r.tstates;
    calls.push(r);
    out.push(snapshot(m.ay.regs, r.writes));
    if (options.onPlay) options.onPlay(m, i, r);
  }
  return { frames: out, longest, total, startWrites: first.writes, calls };
}

// ---------------------------------------------------------------- .tap

// A .tap file's blocks: [{ flag, data }].
function readTap(bytes) {
  const blocks = [];
  let i = 0;
  while (i < bytes.length) {
    if (i + 2 > bytes.length) throw new Error('the .tap file ends inside a block length');
    const len = bytes[i] | (bytes[i + 1] << 8);
    if (len < 2 || i + 2 + len > bytes.length) throw new Error('a .tap block runs past the end of the file');
    const body = bytes.subarray(i + 2, i + 2 + len);
    let x = 0;
    for (const b of body) x ^= b;
    if (x !== 0) throw new Error('a .tap block has the wrong checksum');
    blocks.push({ flag: body[0], data: body.subarray(1, len - 1) });
    i += 2 + len;
  }
  return blocks;
}

// A header block's fields.
function readHeader(block) {
  const d = block.data;
  if (block.flag !== 0 || d.length !== 17) throw new Error('expected a header block');
  return {
    type: d[0],
    name: String.fromCharCode(...d.subarray(1, 11)),
    length: d[11] | (d[12] << 8),
    param1: d[13] | (d[14] << 8),
    param2: d[15] | (d[16] << 8),
  };
}

const TOKEN = { CLEAR: 0xfd, LOAD: 0xef, CODE: 0xaf, SCREEN: 0xaa, RANDOMIZE: 0xf9, USR: 0xc0, VAL: 0xb0, BORDER: 0xe7, IF: 0xfa, THEN: 0xcb, PRINT: 0xf5, REM: 0xea, PEEK: 0xbe };

// VAL's text where it is a sum (the one-block .tap's start, 10.2 point 3):
// numbers, PEEK (a function, so it binds tighter than * and +), * and +,
// worked out on the machine's memory as the ROM's calculator would.
function evalSum(text, peek) {
  let j = 0;
  const factor = () => {
    if (text[j] === TOKEN.PEEK) { j++; return peek(factor() & 0xffff); }
    let d = '';
    while (text[j] >= 0x30 && text[j] <= 0x39) d += String.fromCharCode(text[j++]);
    if (!d) throw new Error('VAL text the harness does not understand at ' + j);
    return Number(d);
  };
  const term = () => { let v = factor(); while (text[j] === 0x2a) { j++; v *= factor(); } return v; };
  let v = term();
  while (text[j] === 0x2b) { j++; v += term(); }
  if (j !== text.length) throw new Error('VAL text the harness does not understand at ' + j);
  return v;
}

// The statements of a BASIC program, in the small form our loaders use:
// [{ op: 'BORDER', value } | { op: 'CLEAR', value } | { op: 'LOADSCREEN' } | { op: 'LOADCODE' } | { op: 'USR', value }
//  | { op: 'USR', value, print: text } (IF USR ... THEN PRINT "text")], each
// with its line's number (line). A REM line gives no statement: the rest
// of its line is skipped, as the ROM does, by the line's stored length. A
// number written as VAL "a sum" (PEEK, * and +) has value null and its
// text in sum, worked out when the line runs (runTap).
function readBasic(prog) {
  const out = [];
  let i = 0;
  while (i < prog.length) {
    if (i + 4 > prog.length) throw new Error('the BASIC program ends inside a line header');
    const len = prog[i + 2] | (prog[i + 3] << 8);
    const line = prog.subarray(i + 4, i + 4 + len);
    if (line[line.length - 1] !== 0x0d) throw new Error('a BASIC line does not end with ENTER');
    const lineNo = (prog[i] << 8) | prog[i + 1];
    let j = 0;
    let sum = null;
    const number = () => {
      // VAL "digits" or VAL "a sum", or digits followed by the hidden five-byte number.
      sum = null;
      if (line[j] === TOKEN.VAL) {
        j++;
        if (line[j] !== 0x22) throw new Error('VAL without a quoted number');
        j++;
        const from = j;
        let s = '';
        while (line[j] !== 0x22) s += String.fromCharCode(line[j++]);
        j++;
        if (/^\d+$/.test(s)) return Number(s);
        sum = Uint8Array.from(line.subarray(from, j - 1));
        evalSum(sum, () => 0);
        return null;
      }
      let s = '';
      while (line[j] >= 0x30 && line[j] <= 0x39) s += String.fromCharCode(line[j++]);
      if (line[j] !== 0x0e) throw new Error('a number without its hidden form');
      const v = line[j + 3] | (line[j + 4] << 8);
      j += 6;
      if (Number(s) !== v) throw new Error('a number whose hidden form differs from its text');
      return v;
    };
    const start = out.length;
    while (j < line.length - 1) {
      const t = line[j++];
      if (t === 0x3a || t === 0x20) continue;
      if (t === TOKEN.REM) break;
      if (t === TOKEN.CLEAR) out.push({ op: 'CLEAR', value: number() });
      else if (t === TOKEN.BORDER) out.push({ op: 'BORDER', value: number() });
      else if (t === TOKEN.LOAD) {
        if (line[j] !== 0x22 || line[j + 1] !== 0x22 || (line[j + 2] !== TOKEN.CODE && line[j + 2] !== TOKEN.SCREEN)) throw new Error('only LOAD "" CODE and LOAD "" SCREEN$ are understood');
        out.push({ op: line[j + 2] === TOKEN.SCREEN ? 'LOADSCREEN' : 'LOADCODE' });
        j += 3;
      } else if (t === TOKEN.RANDOMIZE) {
        if (line[j++] !== TOKEN.USR) throw new Error('only RANDOMIZE USR is understood');
        const value = number();
        out.push(sum ? { op: 'USR', value, sum } : { op: 'USR', value });
      } else if (t === TOKEN.IF) {
        if (line[j++] !== TOKEN.USR) throw new Error('only IF USR ... THEN PRINT "text" is understood');
        const value = number();
        const usrSum = sum;
        if (line[j++] !== TOKEN.THEN || line[j++] !== TOKEN.PRINT || line[j++] !== 0x22) throw new Error('only IF USR ... THEN PRINT "text" is understood');
        let text = '';
        while (j < line.length - 1 && line[j] !== 0x22) text += String.fromCharCode(line[j++]);
        if (line[j++] !== 0x22) throw new Error('PRINT\'s text has no closing quote');
        out.push(usrSum ? { op: 'USR', value, sum: usrSum, print: text } : { op: 'USR', value, print: text });
      } else throw new Error('a BASIC token the harness does not understand: ' + t);
    }
    for (let k = start; k < out.length; k++) Object.defineProperty(out[k], 'line', { value: lineNo, enumerable: false });
    i += 4 + len;
  }
  return out;
}

// Runs a .tap file from the start, as a 128K in 128 BASIC would with LOAD "":
// the first program is read and its statements carried out; its code runs
// with frame interrupts on, a key pressed at frame options.keyAt and let
// go 3 frames later (if given), until it returns to BASIC or options.frames frames have passed;
// options.onFrame, options.lowestStack, options.countAt and options.snapAt as for runProgram.
// options.model ('128k', 'pentagon' or '48k') and options.locked (a 128K
// whose paging is locked) choose the machine. options.prog: where the
// program lands (PROG, 23,755 unless given, as a system that adds its own
// variables below it moves it: 23,867 with TR-DOS); the program is put
// there with PROG (23,635) set, its lines run from the header's autostart
// line on, and the CLEAR check counts from there.
// Gives { returned, frames, writes, machine, usr, clear, loads, startBank,
// lowest, border, value, printed, count, snap, prog, endsAfterUsr }: endsAfterUsr,
// no statement follows the one that runs the code, so the program ends
// cleanly after it; count as for runProgram's
// countAt; value, BC as the code returned it (USR's
// value), null if it never returned; printed, the text an IF USR ... THEN
// PRINT line printed ([] where it printed nothing).
// frames[k] is the chip as it stood at the end of frame k + 1 (counted from
// the first interrupt after the program started), R13 as written in it.
function runTap(bytes, options) {
  const o = options || {};
  const blocks = readTap(bytes);
  let next = 0;
  const take = () => {
    if (next >= blocks.length) throw new Error('the program asked for more blocks than the .tap file holds');
    return blocks[next++];
  };
  const progHeader = readHeader(take());
  if (progHeader.type !== 0) throw new Error('the .tap file does not start with a BASIC program');
  const prog = take();
  if (prog.flag !== 0xff || prog.data.length !== progHeader.length) throw new Error('the BASIC program block does not match its header');
  const autostart = progHeader.param1;
  const statements = readBasic(prog.data).filter((st) => autostart >= 32768 || st.line >= autostart);
  const at = o.prog === undefined ? 23755 : o.prog;

  const m = createMachine({ model: o.model || '128k', locked: o.locked });
  m.load(at, prog.data);
  m.poke(23635, at & 0xff);
  m.poke(23636, at >> 8);
  // 128 BASIC runs a program's machine code with the 48K ROM paged in (bit 4),
  // and keeps its record of port #7FFD in the system variable at #5B5C.
  const startBank = o.startBank === undefined ? 0x10 : o.startBank;
  m.setPaging(startBank);
  m.poke(0x5b5c, startBank);
  const loads = [];
  // The ROM tape loader: IX = address, DE = length, A = flag, carry set to load.
  m.setTrap(LD_BYTES, (mm) => {
    const s = mm.cpu.getState();
    const block = take();
    const want = s.d * 256 + s.e;
    const ok = block.flag === s.a && block.data.length === want;
    if (ok) mm.load(s.ix, block.data);
    loads.push({ address: s.ix, length: want, bank: mm.port7ffd & 7, ok });
    s.flags.C = ok ? 1 : 0;
    s.ix = (s.ix + want) & 0xffff;
    s.iff1 = 1;
    s.iff2 = 1;
    const lo = mm.peek(s.sp);
    const hi = mm.peek(s.sp + 1);
    s.sp = (s.sp + 2) & 0xffff;
    s.pc = lo | (hi << 8);
    mm.cpu.setState(s);
  });

  let clear = null;
  let usr = null;
  let print = null;
  let border = null;
  // The ROM's CLEAR refuses an address at or below the end of the work
  // space plus 50 (report M, "RAMTOP no good": CLEAR at #1EC6 to #1ED0).
  // While the loader runs, the work space ends after the program (from
  // PROG, 23755), the variables' end mark and the edit line holding the
  // LOAD "" that loaded it (LOAD, two quotes, ENTER, end mark).
  const stkend = at + prog.data.length + 1 + 5;
  for (const st of statements) {
    if (st.op === 'CLEAR') {
      if (st.value <= stkend + 50) throw new Error('RAMTOP no good: CLEAR ' + st.value + ' is at or below ' + (stkend + 50));
      clear = st.value;
    }
    else if (st.op === 'LOADSCREEN') {
      // LOAD "" SCREEN$ is LOAD "" CODE 16384,6912: a CODE header of that length.
      const h = readHeader(take());
      if (h.type !== 3 || h.length !== 6912) throw new Error('LOAD "" SCREEN$ found a header that is not a 6,912-byte CODE block');
      const d = take();
      if (d.flag !== 0xff || d.data.length !== 6912) throw new Error('the screen block does not match its header');
      m.load(16384, d.data);
      loads.push({ address: 16384, length: 6912, bank: null, ok: true, screen: true });
    } else if (st.op === 'LOADCODE') {
      const h = readHeader(take());
      if (h.type !== 3) throw new Error('LOAD "" CODE found a header that is not CODE');
      const d = take();
      if (d.flag !== 0xff || d.data.length !== h.length) throw new Error('a CODE block does not match its header');
      if (clear !== null && h.param1 <= clear) throw new Error('code loaded at or below the CLEAR address');
      if (h.param1 < at + prog.data.length) throw new Error('code loaded over the BASIC program');
      m.load(h.param1, d.data);
      loads.push({ address: h.param1, length: h.length, bank: null, ok: true });
    } else if (st.op === 'BORDER') border = st.value;
    else if (st.op === 'USR') {
      if (usr !== null) throw new Error('the BASIC program runs code twice');
      usr = st.sum ? evalSum(st.sum, (a) => m.peek(a)) : st.value;
      print = st.print === undefined ? null : st.print;
    }
  }
  if (usr === null) throw new Error('the BASIC program never runs any code');
  const endsAfterUsr = statements[statements.length - 1].op === 'USR';

  const { returned, frames, frameWrites, lowest, count, snap } = m.runProgram(usr, { stack: clear !== null ? clear : 0xff00, frames: o.frames, keyAt: o.keyAt, keys: o.keys, press: o.press,
    onFrame: o.onFrame, lowestStack: o.lowestStack, countAt: o.countAt, snapAt: o.snapAt });
  // USR's value: BC as the code left it; IF USR ... THEN PRINT prints where it is not 0.
  const st = m.cpu.getState();
  const value = returned ? (st.b << 8) | st.c : null;
  const printed = returned && print !== null && value !== 0 ? [print] : [];
  return { returned, frames, frameWrites, machine: m, usr, clear, loads, startBank, statements, lowest, border, value, printed, count, snap, prog: at, endsAfterUsr };
}

// ---------------------------------------------------------------- test files

// Small .tap builders for the harness's own tests. The app has its own
// writer (src/formats/tap.js); these are deliberately separate.
function block(flag, data) {
  const out = new Uint8Array(data.length + 4);
  out[0] = (data.length + 2) & 0xff;
  out[1] = (data.length + 2) >> 8;
  out[2] = flag;
  out.set(data, 3);
  let x = flag;
  for (const b of data) x ^= b;
  out[out.length - 1] = x;
  return out;
}
function header(type, name, length, p1, p2) {
  const h = new Uint8Array(17);
  h[0] = type;
  for (let i = 0; i < 10; i++) h[1 + i] = i < name.length ? name.charCodeAt(i) : 0x20;
  h[11] = length & 0xff; h[12] = length >> 8;
  h[13] = p1 & 0xff; h[14] = p1 >> 8;
  h[15] = p2 & 0xff; h[16] = p2 >> 8;
  return h;
}
const asciiBytes = (s) => Array.from(s, (c) => c.charCodeAt(0));
function basicLoader(clear, usr) {
  const text = [TOKEN.CLEAR, TOKEN.VAL, 0x22, ...asciiBytes(String(clear)), 0x22, 0x3a,
    TOKEN.LOAD, 0x22, 0x22, TOKEN.CODE, 0x3a,
    TOKEN.RANDOMIZE, TOKEN.USR, TOKEN.VAL, 0x22, ...asciiBytes(String(usr)), 0x22, 0x0d];
  return [0, 10, text.length & 0xff, text.length >> 8, ...text];
}
function dataBlock(bytes) { return block(0xff, Uint8Array.from(bytes)); }
function tapFile(basic, codeAddress, code, extra) {
  const parts = [
    block(0, header(0, 'loader', basic.length, 10, basic.length)), block(0xff, Uint8Array.from(basic)),
    block(0, header(3, 'code', code.length, codeAddress, 32768)), block(0xff, Uint8Array.from(code)),
    ...(extra || []),
  ];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of parts) { out.set(p, i); i += p.length; }
  return out;
}

// ---------------------------------------------------------------- assembler

// sjasmplus, the assembler for the players (a build tool only, never needed
// to run the app or its main tests). Looked for in tools/sjasmplus/, then
// in the folder named by SJASMPLUS, then on the path.
function assemblerPath() {
  const candidates = [];
  if (process.env.SJASMPLUS) candidates.push(process.env.SJASMPLUS);
  candidates.push(path.join(ROOT, 'tools', 'sjasmplus', process.platform === 'win32' ? 'sjasmplus.exe' : 'sjasmplus'));
  for (const c of candidates) if (fs.existsSync(c)) return c;
  const probe = spawnSync('sjasmplus', ['--version'], { encoding: 'utf8' });
  return probe.status === 0 ? 'sjasmplus' : null;
}
// True if the assembler is there. If not, prints one NOTE line (once per
// test file) saying what is skipped, so a missing tool never fails a run
// and never passes without a trace. `what` names the test or group.
const noted = new Set();
function haveAssembler(what) {
  if (assemblerPath()) return true;
  if (!noted.has(what)) { noted.add(what); console.log('NOTE: ' + what + ' skipped: needs sjasmplus, which is not installed'); }
  return false;
}
function assemblerVersion() {
  const tool = assemblerPath();
  if (!tool) return null;
  const r = spawnSync(tool, ['--version'], { encoding: 'utf8' });
  return (r.stdout + r.stderr).trim();
}
// Assembles source text. Gives { bytes, origin, labels }: the bytes from the
// lowest to the highest address written, and every label's value.
function assemble(source, opts) {
  const tool = assemblerPath();
  if (!tool) throw new Error('sjasmplus is not installed');
  const os = require('node:os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'asm-'));
  try {
    const src = path.join(dir, 'in.asm');
    fs.writeFileSync(src, source);
    const args = ['--nologo', '--msg=war', '--raw=' + path.join(dir, 'out.bin'), '--sym=' + path.join(dir, 'out.sym'), src];
    if (opts && opts.includeDir) args.unshift('--inc=' + opts.includeDir);
    const r = spawnSync(tool, args, { encoding: 'utf8', cwd: dir });
    if (r.status !== 0) throw new Error('sjasmplus failed:\n' + r.stdout + r.stderr);
    const bytes = new Uint8Array(fs.readFileSync(path.join(dir, 'out.bin')));
    const labels = {};
    for (const line of fs.readFileSync(path.join(dir, 'out.sym'), 'utf8').split(/\r?\n/)) {
      const mm = line.match(/^(\S+):\s+EQU\s+0x([0-9A-Fa-f]+)/);
      if (mm) labels[mm[1]] = parseInt(mm[2], 16);
    }
    return { bytes, labels, output: r.stdout };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// pasmo, a second common assembler, for proving the .asm export
// (docs/design/game-export.md section 4; a build tool only, never needed to
// run the app). Looked for in tools/pasmo/ (any folder below it), then in
// the PASMO variable, then on the path.
function pasmoPath() {
  if (process.env.PASMO && fs.existsSync(process.env.PASMO)) return process.env.PASMO;
  const exe = process.platform === 'win32' ? 'pasmo.exe' : 'pasmo';
  const dir = path.join(ROOT, 'tools', 'pasmo');
  if (fs.existsSync(dir)) {
    for (const sub of ['', ...fs.readdirSync(dir)]) {
      const c = path.join(dir, sub, exe);
      if (fs.existsSync(c)) return c;
    }
  }
  const probe = spawnSync('pasmo', ['--help'], { encoding: 'utf8' });
  return probe.error ? null : 'pasmo';
}
// Assembles source text with pasmo: the bytes from the first ORG on.
function assemblePasmo(source) {
  const tool = pasmoPath();
  if (!tool) throw new Error('pasmo is not installed');
  const os = require('node:os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pasmo-'));
  try {
    fs.writeFileSync(path.join(dir, 'in.asm'), source);
    const r = spawnSync(tool, ['in.asm', 'out.bin'], { encoding: 'utf8', cwd: dir });
    if (r.status !== 0) throw new Error('pasmo failed:\n' + r.stdout + r.stderr);
    return new Uint8Array(fs.readFileSync(path.join(dir, 'out.bin')));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

module.exports = {
  FRAME_T, NO_WRITE, createMachine, playFrames, snapshot, readTap, readHeader, readBasic, runTap,
  assemblerPath, haveAssembler, assemblerVersion, assemble, pasmoPath, assemblePasmo,
  testTap: { tapFile, basicLoader, dataBlock, block, header },
};
