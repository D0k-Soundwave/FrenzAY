// SPDX-License-Identifier: GPL-3.0-or-later
// A small Z80 assembler, in the app, for the players' own sources (EXP-011,
// EXP-013): each export assembles its player with only the parts its song
// uses (the switches each source names) and at the address the user chose,
// so no prebuilt copy is needed for every choice. It reads the dialect our
// sources are written in, which is a part of sjasmplus's: labels ending in a
// colon ('.name' is local to the label before it), EQU, IFDEF, IFNDEF, ELSE,
// ENDIF, DEFINE (with or without a value), MACRO and ENDM with or without
// arguments (each argument's text put in for its name where the name
// stands as a word, an underscore ending a word as in sjasmplus; no '.name'
// labels inside a macro), DUP and EDUP, ORG, DB, DW and DS, numbers in
// decimal, #hex, $hex, 0xhex and %binary, and every documented Z80
// instruction. The bytes it makes are checked against sjasmplus for every
// build the players have (scripts/build-players.js,
// tests/players/assembler.test.js).
//
//   z80asm.assemble(text, options) -> { bytes, origin, labels }
//     options  { defines: ['NAME', ...] or { NAME: value or true } }
//     bytes    from the lowest address written to the highest, as
//              sjasmplus's --raw writes them
//     labels   every label and EQU, locals as 'scope.name'
//   z80asm.portable(text, options) -> lines of plain assembler for the .asm
//     export (docs/design/game-export.md section 4): standard mnemonics,
//     every number in decimal, no macros, repeats, local labels,
//     conditional assembly or ORG; '@' marks where the label prefix goes; a
//     number that is an address in the block is written as a label plus an
//     offset, one that depends on the working memory as '@work+n' or, where
//     the working memory starts at a multiple of 256, '@work/256+n' (its
//     page). options { defines, rename: { old: new } }
//
// Pure: no page. Loaded on first use, with the players.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};

  // ---------------------------------------------------------------- source lines

  function stripComment(line) {
    var out = '';
    for (var i = 0; i < line.length; i++) {
      var c = line[i];
      if (c === ';') break;
      out += c;
    }
    return out.replace(/\s+$/, '');
  }

  function definesOf(o) {
    var d = {};
    var given = o && o.defines;
    if (Array.isArray(given)) given.forEach(function (n) { d[n] = true; });
    else if (given) Object.keys(given).forEach(function (n) { d[n] = given[n]; });
    return d;
  }

  // Conditional assembly, then macros, then repeats: the lines left, in order.
  function expandSource(text, defines) {
    var raw = String(text).split(/\r?\n/).map(stripComment);
    var kept = [];
    // Each level's own condition; a line is kept when every level is on.
    var stack = [];
    var on = function () { for (var i = 0; i < stack.length; i++) if (!stack[i]) return false; return true; };
    raw.forEach(function (line) {
      var w = line.trim().split(/\s+/);
      var d = (w[0] || '').toLowerCase();
      if (d === 'ifdef' || d === 'ifndef') { stack.push(Object.prototype.hasOwnProperty.call(defines, w[1]) === (d === 'ifdef')); return; }
      if (d === 'if') throw new Error('IF is not handled: ' + line);
      if (d === 'else') {
        if (!stack.length) throw new Error('an ELSE without IFDEF');
        stack.push(!stack.pop());
        return;
      }
      if (d === 'endif') { if (!stack.length) throw new Error('an ENDIF without IFDEF'); stack.pop(); return; }
      if (!on()) return;
      if (d === 'define') { defines[w[1]] = w.length > 2 ? w.slice(2).join(' ') : true; return; }
      kept.push(line);
    });
    if (stack.length) throw new Error('an IFDEF not closed');

    var macros = {};
    var body = [];
    for (var i = 0; i < kept.length; i++) {
      var w = kept[i].trim().split(/\s+/);
      if ((w[0] || '').toLowerCase() === 'macro') {
        var lines = [];
        var params = operands(kept[i].trim().slice(5).trim().slice(w[1].length));
        params.forEach(function (p) { if (!/^[A-Za-z][A-Za-z0-9]*$/.test(p)) throw new Error('a MACRO argument this assembler cannot name: ' + p); });
        for (i++; i < kept.length && kept[i].trim().toLowerCase() !== 'endm'; i++) {
          // sjasmplus keeps a '.name' label inside a macro to each use; this
          // assembler does not, so our sources name such labels from an argument.
          if (/^\s*\.[A-Za-z_]/.test(kept[i])) throw new Error('a local label inside a MACRO: ' + kept[i].trim());
          lines.push(kept[i]);
        }
        if (i >= kept.length) throw new Error('a MACRO not closed: ' + w[1]);
        macros[w[1]] = { params: params, lines: lines };
        continue;
      }
      body.push(kept[i]);
    }
    // A macro's lines with each argument's text in place of its name, where
    // the name stands as a word (sjasmplus's rule: a letter, a digit or a dot
    // next to it makes it part of another word; an underscore does not).
    function filled(m, line) {
      var given = operands(line.trim().slice(line.trim().split(/\s+/)[0].length));
      if (given.length !== m.params.length) throw new Error('a MACRO used with ' + given.length + ' arguments for ' + m.params.length + ': ' + line.trim());
      if (!m.params.length) return m.lines;
      return m.lines.map(function (l) {
        return l.replace(/[A-Za-z0-9_.]+/g, function (word) {
          return word.split(/(_)/).map(function (part) {
            var k = m.params.indexOf(part);
            return k < 0 ? part : given[k];
          }).join('');
        });
      });
    }
    function expand(list, depth) {
      if (depth > 16) throw new Error('macros nested too deeply');
      var out = [];
      for (var j = 0; j < list.length; j++) {
        var ww = list[j].trim().split(/\s+/);
        var dd = (ww[0] || '').toLowerCase();
        if (macros[ww[0]]) { Array.prototype.push.apply(out, expand(filled(macros[ww[0]], list[j]), depth + 1)); continue; }
        if (dd === 'dup') {
          var level = 1;
          var inner = [];
          for (j++; j < list.length; j++) {
            var e = list[j].trim().toLowerCase().split(/\s+/)[0];
            if (e === 'dup') level++;
            if (e === 'edup' && --level === 0) break;
            inner.push(list[j]);
          }
          if (j >= list.length) throw new Error('a DUP not closed');
          var times = numeric(ww.slice(1).join(' '), function (n) { throw new Error('DUP needs a number: ' + n); });
          for (var k = 0; k < times; k++) Array.prototype.push.apply(out, expand(inner, depth + 1));
          continue;
        }
        out.push(list[j]);
      }
      return out;
    }
    return expand(body, 0).filter(function (l) { return l.trim(); });
  }
  // ---------------------------------------------------------------- expressions

  function tokens(text) {
    var out = [];
    var re = /\s*(?:(#[0-9a-fA-F]+|\$[0-9a-fA-F]+|0x[0-9a-fA-F]+|%[01]+|\d+)|([A-Za-z_.][A-Za-z0-9_.]*)|(>>|<<|[-+*/%&|^~()]))/y;
    var at = 0;
    while (at < text.length) {
      if (/^\s*$/.test(text.slice(at))) break;
      re.lastIndex = at;
      var m = re.exec(text);
      if (!m) throw new Error('cannot read the expression: ' + text);
      at = re.lastIndex;
      if (m[1] !== undefined) {
        var t = m[1];
        var v = t[0] === '#' || t[0] === '$' ? parseInt(t.slice(1), 16) : t.indexOf('0x') === 0 ? parseInt(t.slice(2), 16) : t[0] === '%' ? parseInt(t.slice(1), 2) : parseInt(t, 10);
        out.push({ num: v });
      } else if (m[2] !== undefined) out.push({ name: m[2] });
      else out.push({ op: m[3] });
    }
    return out;
  }

  // C's order: | then ^ then & then shifts then + - then * / %.
  var LEVELS = [['|'], ['^'], ['&'], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];

  // Parses an expression and works it out with the given arithmetic:
  // ops.num(v), ops.name(n), ops.unary(op, a), ops.binary(op, a, b).
  function evaluate(text, ops) {
    var t = tokens(text);
    var i = 0;
    function level(n) {
      if (n === LEVELS.length) return unary();
      var a = level(n + 1);
      while (i < t.length && t[i].op && LEVELS[n].indexOf(t[i].op) !== -1) {
        var op = t[i++].op;
        a = ops.binary(op, a, level(n + 1));
      }
      return a;
    }
    function unary() {
      var x = t[i++];
      if (!x) throw new Error('the expression ends early: ' + text);
      if (x.op === '-' || x.op === '~') return ops.unary(x.op, unary());
      if (x.op === '+') return unary();
      if (x.op === '(') {
        var v = level(0);
        if (!t[i] || t[i].op !== ')') throw new Error('a bracket not closed: ' + text);
        i++;
        return v;
      }
      if (x.num !== undefined) return ops.num(x.num);
      if (x.name !== undefined) return ops.name(x.name);
      throw new Error('cannot read the expression: ' + text);
    }
    var v = level(0);
    if (i !== t.length) throw new Error('cannot read the expression: ' + text);
    return v;
  }

  var NUMERIC = {
    num: function (v) { return v; },
    unary: function (op, a) { return op === '-' ? -a : ~a; },
    binary: function (op, a, b) {
      switch (op) {
        case '+': return a + b;
        case '-': return a - b;
        case '*': return a * b;
        case '/': if (b === 0) throw new Error('division by 0'); return Math.trunc(a / b);
        case '%': if (b === 0) throw new Error('division by 0'); return a % b;
        case '<<': return a << b;
        case '>>': return a >> b;
        case '&': return a & b;
        case '|': return a | b;
        case '^': return a ^ b;
      }
      throw new Error('an unknown operator: ' + op);
    }
  };

  function numeric(text, name) {
    return evaluate(text, { num: NUMERIC.num, unary: NUMERIC.unary, binary: NUMERIC.binary, name: name });
  }

  // ---------------------------------------------------------------- operands

  function operands(text) {
    var out = [];
    var depth = 0;
    var cur = '';
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (c === '(') depth++;
      if (c === ')') depth--;
      if (c === ',' && depth === 0) { out.push(cur.trim()); cur = ''; continue; }
      cur += c;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }

  // Whether the whole of s is inside one pair of brackets.
  function wrapped(s) {
    if (s[0] !== '(' || s[s.length - 1] !== ')') return false;
    var depth = 0;
    for (var i = 0; i < s.length; i++) {
      if (s[i] === '(') depth++;
      if (s[i] === ')') depth--;
      if (depth === 0 && i < s.length - 1) return false;
    }
    return true;
  }

  var R8 = { b: 0, c: 1, d: 2, e: 3, h: 4, l: 5, a: 7 };
  var RP = { bc: 0, de: 1, hl: 2, sp: 3 };
  var RP2 = { bc: 0, de: 1, hl: 2, af: 3 };
  var CC = { nz: 0, z: 1, nc: 2, c: 3, po: 4, pe: 5, p: 6, m: 7 };
  var HALVES = { ixh: [0xdd, 4], ixl: [0xdd, 5], iyh: [0xfd, 4], iyl: [0xfd, 5] };
  var INDEX = { ix: 0xdd, iy: 0xfd };

  // An operand, classified: { k: 'r', r } a register of 8 bits (6 for
  // (hl)), with p and d for (ix+d) and the halves of ix and iy; 'rp'
  // { name }; 'ind' { name } for (bc), (de), (sp), (c); 'mem' { e } for
  // (nn); 'imm' { e }; 'i', 'r' (the registers I and R); 'af2' for AF'.
  function classify(text) {
    var s = text.trim();
    var low = s.toLowerCase();
    if (R8[low] !== undefined) return { k: 'r', r: R8[low] };
    if (HALVES[low]) return { k: 'r', r: HALVES[low][1], p: HALVES[low][0], half: true };
    if (low === 'i') return { k: 'ri', name: 'i' };
    if (low === 'r') return { k: 'ri', name: 'r' };
    if (low === "af'") return { k: 'af2' };
    if (RP[low] !== undefined || low === 'af' || INDEX[low]) return { k: 'rp', name: low };
    if (wrapped(s)) {
      var inner = s.slice(1, -1).trim();
      var il = inner.toLowerCase();
      if (il === 'hl') return { k: 'r', r: 6 };
      if (il === 'bc' || il === 'de' || il === 'sp' || il === 'c') return { k: 'ind', name: il };
      if (INDEX[il]) return { k: 'ind', name: il };
      var ix = inner.match(/^(ix|iy)\s*([+-].*)$/i);
      if (ix) return { k: 'r', r: 6, p: INDEX[ix[1].toLowerCase()], d: ix[2] };
      return { k: 'mem', e: inner };
    }
    return { k: 'imm', e: s };
  }

  // ---------------------------------------------------------------- encoding

  var SIMPLE = {
    nop: [0x00], halt: [0x76], di: [0xf3], ei: [0xfb], exx: [0xd9], ccf: [0x3f], scf: [0x37], cpl: [0x2f], daa: [0x27],
    rla: [0x17], rra: [0x1f], rlca: [0x07], rrca: [0x0f], neg: [0xed, 0x44], reti: [0xed, 0x4d], retn: [0xed, 0x45],
    ldi: [0xed, 0xa0], ldir: [0xed, 0xb0], ldd: [0xed, 0xa8], lddr: [0xed, 0xb8], cpi: [0xed, 0xa1], cpir: [0xed, 0xb1],
    cpd: [0xed, 0xa9], cpdr: [0xed, 0xb9], ini: [0xed, 0xa2], inir: [0xed, 0xb2], ind: [0xed, 0xaa], indr: [0xed, 0xba],
    outi: [0xed, 0xa3], otir: [0xed, 0xb3], outd: [0xed, 0xab], otdr: [0xed, 0xbb], rld: [0xed, 0x6f], rrd: [0xed, 0x67]
  };
  var ALU = { add: 0, adc: 1, sub: 2, sbc: 3, and: 4, xor: 5, or: 6, cp: 7 };
  var SHIFT = { rlc: 0, rrc: 1, rl: 2, rr: 3, sla: 4, sra: 5, sll: 6, srl: 7 };
  var BITS = { bit: 0x40, res: 0x80, set: 0xc0 };

  // Encodes one instruction. value(expr) works an expression out (in the
  // first pass it may give 0 for a name not known yet); pc is the address
  // of the instruction; strict asks for range checks (the second pass).
  function encode(op, args, value, pc, strict) {
    var a = args.map(classify);
    var bad = function () { throw new Error('not an instruction this assembler knows: ' + op + ' ' + args.join(',')); };
    var byte = function (e) {
      var v = value(e);
      if (strict && (v < -128 || v > 255)) throw new Error('a value that does not fit in a byte: ' + e + ' = ' + v);
      return v & 0xff;
    };
    var word = function (e) { var v = value(e); if (strict && (v < -32768 || v > 65535)) throw new Error('a value that does not fit in 16 bits: ' + e); return [v & 0xff, (v >> 8) & 0xff]; };
    var disp = function (x) {
      if (x.d === undefined) return [];
      var v = value(x.d);
      if (strict && (v < -128 || v > 127)) throw new Error('an index offset out of range: ' + x.d);
      return [v & 0xff];
    };
    var rel = function (e, size) {
      var target = value(e);
      var d = target - (pc + size);
      if (strict && (d < -128 || d > 127)) throw new Error('a relative jump out of range: ' + op + ' ' + e + ' (' + d + ')');
      return d & 0xff;
    };
    // The prefix of an 8-bit register operand, if it has one; two different
    // index registers in one instruction cannot be.
    var prefixOf = function (list) {
      var p = 0;
      list.forEach(function (x) { if (x && x.p) { if (p && p !== x.p) bad(); p = x.p; } });
      return p;
    };
    var withPrefix = function (p, bytes) { return p ? [p].concat(bytes) : bytes; };
    var n = a.length;

    if (SIMPLE[op] && n === 0) return SIMPLE[op].slice();

    switch (op) {
      case 'ld': {
        if (n !== 2) bad();
        var x = a[0];
        var y = a[1];
        if (x.k === 'r' && y.k === 'r') {
          if (x.r === 6 && y.r === 6) bad();
          var indexed = x.d !== undefined ? x : y.d !== undefined ? y : null;
          var other = indexed === x ? y : x;
          // With (ix+d) the other is a plain register: H and L are the real ones.
          if (indexed && (other.half || other.r === 6)) bad();
          // With a half of IX or IY, H and L would be halves too.
          var plainHL = function (q) { return !q.half && (q.r === 4 || q.r === 5 || q.r === 6); };
          if (!indexed && (x.half || y.half) && (plainHL(x) || plainHL(y))) bad();
          var p = prefixOf([x, y]);
          return withPrefix(p, [0x40 + 8 * x.r + y.r].concat(disp(indexed || {})));
        }
        if (x.k === 'r' && y.k === 'imm') return withPrefix(x.p, [0x06 + 8 * x.r].concat(disp(x), [byte(y.e)]));
        if (x.k === 'r' && x.r === 7 && y.k === 'ind' && y.name === 'bc') return [0x0a];
        if (x.k === 'r' && x.r === 7 && y.k === 'ind' && y.name === 'de') return [0x1a];
        if (x.k === 'ind' && x.name === 'bc' && y.k === 'r' && y.r === 7 && !y.p) return [0x02];
        if (x.k === 'ind' && x.name === 'de' && y.k === 'r' && y.r === 7 && !y.p) return [0x12];
        if (x.k === 'r' && x.r === 7 && !x.p && y.k === 'mem') return [0x3a].concat(word(y.e));
        if (x.k === 'mem' && y.k === 'r' && y.r === 7 && !y.p) return [0x32].concat(word(x.e));
        if (x.k === 'r' && x.r === 7 && y.k === 'ri') return [0xed, y.name === 'i' ? 0x57 : 0x5f];
        if (x.k === 'ri' && y.k === 'r' && y.r === 7 && !y.p) return [0xed, x.name === 'i' ? 0x47 : 0x4f];
        if (x.k === 'rp' && y.k === 'imm') {
          if (INDEX[x.name]) return [INDEX[x.name], 0x21].concat(word(y.e));
          if (RP[x.name] === undefined) bad();
          return [0x01 + 16 * RP[x.name]].concat(word(y.e));
        }
        if (x.k === 'rp' && y.k === 'mem') {
          if (x.name === 'hl') return [0x2a].concat(word(y.e));
          if (INDEX[x.name]) return [INDEX[x.name], 0x2a].concat(word(y.e));
          if (RP[x.name] === undefined) bad();
          return [0xed, 0x4b + 16 * RP[x.name]].concat(word(y.e));
        }
        if (x.k === 'mem' && y.k === 'rp') {
          if (y.name === 'hl') return [0x22].concat(word(x.e));
          if (INDEX[y.name]) return [INDEX[y.name], 0x22].concat(word(x.e));
          if (RP[y.name] === undefined) bad();
          return [0xed, 0x43 + 16 * RP[y.name]].concat(word(x.e));
        }
        if (x.k === 'rp' && x.name === 'sp' && y.k === 'rp') {
          if (y.name === 'hl') return [0xf9];
          if (INDEX[y.name]) return [INDEX[y.name], 0xf9];
        }
        bad();
        break;
      }
      case 'push': case 'pop': {
        if (n !== 1 || a[0].k !== 'rp') bad();
        var base = op === 'push' ? 0xc5 : 0xc1;
        if (INDEX[a[0].name]) return [INDEX[a[0].name], base + 0x20];
        if (RP2[a[0].name] === undefined) bad();
        return [base + 16 * RP2[a[0].name]];
      }
      case 'ex': {
        var e0 = args.map(function (s) { return s.toLowerCase().replace(/\s+/g, ''); }).join(',');
        if (e0 === 'de,hl') return [0xeb];
        if (e0 === "af,af'") return [0x08];
        if (e0 === '(sp),hl') return [0xe3];
        if (e0 === '(sp),ix') return [0xdd, 0xe3];
        if (e0 === '(sp),iy') return [0xfd, 0xe3];
        bad();
        break;
      }
      case 'add': case 'adc': case 'sub': case 'sbc': case 'and': case 'xor': case 'or': case 'cp': {
        var list = a;
        // add hl,rp / adc hl,rp / sbc hl,rp / add ix,rp
        if (n === 2 && list[0].k === 'rp') {
          var dst = list[0].name;
          var src = list[1];
          if (src.k !== 'rp') bad();
          if (INDEX[dst]) {
            if (op !== 'add') bad();
            var code = src.name === dst ? 2 : RP[src.name];
            if (code === undefined || src.name === 'hl') bad();
            return [INDEX[dst], 0x09 + 16 * code];
          }
          if (dst !== 'hl' || RP[src.name] === undefined) bad();
          if (op === 'add') return [0x09 + 16 * RP[src.name]];
          if (op === 'adc') return [0xed, 0x4a + 16 * RP[src.name]];
          if (op === 'sbc') return [0xed, 0x42 + 16 * RP[src.name]];
          bad();
        }
        // "add a,x"; "sub x" (and "sub a,x")
        if (n === 2) {
          if (list[0].k !== 'r' || list[0].r !== 7 || list[0].p) bad();
          list = [list[1]];
        }
        if (list.length !== 1) bad();
        var s = list[0];
        if (s.k === 'r') return withPrefix(s.p, [0x80 + 8 * ALU[op] + s.r].concat(disp(s)));
        if (s.k === 'imm') return [0xc6 + 8 * ALU[op], byte(s.e)];
        bad();
        break;
      }
      case 'inc': case 'dec': {
        if (n !== 1) bad();
        var t0 = a[0];
        if (t0.k === 'r') return withPrefix(t0.p, [(op === 'inc' ? 0x04 : 0x05) + 8 * t0.r].concat(disp(t0)));
        if (t0.k === 'rp') {
          if (INDEX[t0.name]) return [INDEX[t0.name], op === 'inc' ? 0x23 : 0x2b];
          if (RP[t0.name] === undefined) bad();
          return [(op === 'inc' ? 0x03 : 0x0b) + 16 * RP[t0.name]];
        }
        bad();
        break;
      }
      case 'jp': {
        if (n === 1 && a[0].k === 'r' && a[0].r === 6 && a[0].d === undefined) return withPrefix(a[0].p, [0xe9]);
        if (n === 1 && a[0].k === 'ind' && INDEX[a[0].name]) return [INDEX[a[0].name], 0xe9];
        if (n === 1) return [0xc3].concat(word(args[0]));
        if (n === 2 && CC[args[0].toLowerCase()] !== undefined) return [0xc2 + 8 * CC[args[0].toLowerCase()]].concat(word(args[1]));
        bad();
        break;
      }
      case 'jr': {
        if (n === 1) return [0x18, rel(args[0], 2)];
        var c = args[0].toLowerCase();
        if (n === 2 && CC[c] !== undefined && CC[c] < 4) return [0x20 + 8 * CC[c], rel(args[1], 2)];
        bad();
        break;
      }
      case 'djnz': if (n !== 1) bad(); return [0x10, rel(args[0], 2)];
      case 'call': {
        if (n === 1) return [0xcd].concat(word(args[0]));
        if (n === 2 && CC[args[0].toLowerCase()] !== undefined) return [0xc4 + 8 * CC[args[0].toLowerCase()]].concat(word(args[1]));
        bad();
        break;
      }
      case 'ret': {
        if (n === 0) return [0xc9];
        if (n === 1 && CC[args[0].toLowerCase()] !== undefined) return [0xc0 + 8 * CC[args[0].toLowerCase()]];
        bad();
        break;
      }
      case 'rst': {
        if (n !== 1) bad();
        var v = value(args[0]);
        if (strict && (v & ~0x38) !== 0) throw new Error('not a restart address: ' + args[0]);
        return [0xc7 + (v & 0x38)];
      }
      case 'im': {
        if (n !== 1) bad();
        var m = value(args[0]);
        return [0xed, [0x46, 0x56, 0x5e][m] || bad()];
      }
      case 'in': {
        if (n === 2 && a[0].k === 'r' && a[0].r === 7 && !a[0].p && a[1].k === 'mem') return [0xdb, byte(a[1].e)];
        if (n === 2 && a[0].k === 'r' && a[0].r !== 6 && !a[0].p && a[1].k === 'ind' && a[1].name === 'c') return [0xed, 0x40 + 8 * a[0].r];
        if (n === 1 && a[0].k === 'ind' && a[0].name === 'c') return [0xed, 0x70];
        bad();
        break;
      }
      case 'out': {
        if (n === 2 && a[0].k === 'mem' && a[1].k === 'r' && a[1].r === 7 && !a[1].p) return [0xd3, byte(a[0].e)];
        if (n === 2 && a[0].k === 'ind' && a[0].name === 'c' && a[1].k === 'r' && a[1].r !== 6 && !a[1].p) return [0xed, 0x41 + 8 * a[1].r];
        if (n === 2 && a[0].k === 'ind' && a[0].name === 'c' && a[1].k === 'imm' && value(a[1].e) === 0) return [0xed, 0x71];
        bad();
        break;
      }
      case 'rlc': case 'rrc': case 'rl': case 'rr': case 'sla': case 'sra': case 'sll': case 'srl': {
        if (n !== 1 || a[0].k !== 'r' || a[0].half) bad();
        var r0 = a[0];
        if (r0.p) return [r0.p, 0xcb].concat(disp(r0), [8 * SHIFT[op] + 6]);
        return [0xcb, 8 * SHIFT[op] + r0.r];
      }
      case 'bit': case 'res': case 'set': {
        if (n !== 2 || a[1].k !== 'r' || a[1].half) bad();
        var b = value(args[0]);
        if (strict && (b < 0 || b > 7)) throw new Error('a bit number outside 0 to 7: ' + args[0]);
        var r1 = a[1];
        if (r1.p) return [r1.p, 0xcb].concat(disp(r1), [BITS[op] + 8 * (b & 7) + 6]);
        return [0xcb, BITS[op] + 8 * (b & 7) + r1.r];
      }
    }
    return bad();
  }

  // ---------------------------------------------------------------- statements

  // The lines as statements: { label, op, args, line }, with local labels
  // given their full names and EQUs marked.
  function statements(lines) {
    var out = [];
    var scope = '';
    lines.forEach(function (line) {
      var rest = line;
      var label = null;
      var eq = line.match(/^\s*([A-Za-z_][A-Za-z0-9_.]*)\s+equ\s+(.+)$/i);
      if (eq) { out.push({ equ: eq[1], e: eq[2], line: line }); return; }
      var l = line.match(/^\s*(\.?[A-Za-z_][A-Za-z0-9_]*):\s*(.*)$/);
      if (l) {
        if (l[1][0] === '.') label = scope + l[1];
        else { scope = l[1]; label = l[1]; }
        rest = l[2];
      }
      rest = rest.trim();
      var m = rest.match(/^(\S+)\s*(.*)$/);
      out.push({ label: label, scope: scope, op: m ? m[1].toLowerCase() : null, args: m ? operands(m[2]) : [], line: line });
    });
    return out;
  }

  // ---------------------------------------------------------------- assemble

  function assemble(text, options) {
    var defines = definesOf(options);
    var list = statements(expandSource(text, defines));
    var labels = {};
    var equs = {};
    list.forEach(function (s) {
      if (s.equ) {
        if (equs[s.equ] !== undefined) throw new Error('a name given twice: ' + s.equ);
        equs[s.equ] = s.e;
      }
    });

    var resolving = {};
    // A name's value: a DEFINE with a value, an EQU, or a label ('.x' is
    // looked for in the scope given).
    function lookup(name, scope, lenient) {
      if (Object.prototype.hasOwnProperty.call(defines, name) && defines[name] !== true) {
        if (resolving['d:' + name]) throw new Error('a DEFINE that refers to itself: ' + name);
        resolving['d:' + name] = true;
        try { return numeric(String(defines[name]), function (n) { return lookup(n, scope, lenient); }); } finally { delete resolving['d:' + name]; }
      }
      if (equs[name] !== undefined) {
        if (resolving[name]) throw new Error('an EQU that refers to itself: ' + name);
        resolving[name] = true;
        try { return numeric(equs[name], function (n) { return lookup(n, '', lenient); }); } finally { delete resolving[name]; }
      }
      var full = name[0] === '.' ? scope + name : name;
      if (labels[full] !== undefined) return labels[full];
      if (lenient) return 0;
      throw new Error('an unknown name: ' + name);
    }

    function run(strict) {
      var pc = 0;
      var started = false;
      var low = Infinity;
      var high = -Infinity;
      var memory = {};
      var emit = function (bytes) {
        for (var i = 0; i < bytes.length; i++) {
          var at = pc + i;
          if (at > 0xffff) throw new Error('past the end of memory');
          memory[at] = bytes[i];
          if (at < low) low = at;
          if (at > high) high = at;
        }
        pc += bytes.length;
      };
      list.forEach(function (s) {
        if (s.equ) return;
        var value = function (e) { return numeric(e, function (n) { return lookup(n, s.scope, !strict); }); };
        if (s.label) {
          if (!strict) {
            if (labels[s.label] !== undefined) throw new Error('a label given twice: ' + s.label);
            labels[s.label] = pc;
          } else if (labels[s.label] !== pc) throw new Error('a label moved between passes: ' + s.label);
        }
        if (!s.op) return;
        if (s.op === 'org') { pc = value(s.args[0]); started = true; return; }
        if (!started) { started = true; }
        if (s.op === 'db' || s.op === 'defb' || s.op === 'byte') {
          emit(s.args.map(function (e) { var v = value(e); if (strict && (v < -128 || v > 255)) throw new Error('a value that does not fit in a byte: ' + e); return v & 0xff; }));
          return;
        }
        if (s.op === 'dw' || s.op === 'defw' || s.op === 'word') {
          var w = [];
          s.args.forEach(function (e) { var v = value(e); w.push(v & 0xff, (v >> 8) & 0xff); });
          emit(w);
          return;
        }
        if (s.op === 'ds' || s.op === 'defs' || s.op === 'block') {
          var count = numeric(s.args[0], function (n) { return lookup(n, s.scope, false); });
          var fill = s.args.length > 1 ? value(s.args[1]) & 0xff : 0;
          var bytes = [];
          for (var k = 0; k < count; k++) bytes.push(fill);
          emit(bytes);
          return;
        }
        emit(encode(s.op, s.args, value, pc, strict));
      });
      return { memory: memory, low: low, high: high };
    }
    run(false);
    var made = run(true);
    var size = made.high >= made.low ? made.high - made.low + 1 : 0;
    var bytes = new Uint8Array(size);
    for (var i = 0; i < size; i++) bytes[i] = made.memory[made.low + i] || 0;
    var all = {};
    Object.keys(labels).forEach(function (k) { all[k] = labels[k]; });
    Object.keys(equs).forEach(function (k) { all[k] = lookup(k, '', false); });
    return { bytes: bytes, origin: size ? made.low : 0, labels: all };
  }

  // ---------------------------------------------------------------- portable text

  // Values for the portable text: { k: 'const', v } | { k: 'code', label, v }
  // (a label in the block plus v) | { k: 'work', v } (the working memory
  // plus v) | { k: 'page', v } (the working memory's page plus v) |
  // { k: 'low', at, v } and { k: 'high', at, v } (the low and high byte of
  // the working memory plus at, plus v; only in a text for any address).
  var constant = function (v) { return { k: 'const', v: v }; };
  function addValues(a, b, sign) {
    if (b.k === 'const') return Object.assign({}, a, { v: a.v + sign * b.v });
    if (a.k === 'const' && sign === 1 && (b.k === 'low' || b.k === 'high')) return Object.assign({}, b, { v: b.v + a.v });
    if (a.k === 'const' && sign === 1) return Object.assign({}, b, { v: b.v + a.v });
    if (a.k === 'work' && b.k === 'work' && sign === -1) return constant(a.v - b.v);
    if (a.k === 'page' && b.k === 'page' && sign === -1) return constant(a.v - b.v);
    if (a.k === 'code' && b.k === 'code' && sign === -1) return { k: 'diff', a: a, b: b };
    throw new Error('an expression that does not move as one address: ' + a.k + (sign > 0 ? ' + ' : ' - ') + b.k);
  }
  // The working memory's low byte (0 at a multiple of 256): what a page
  // and a low byte of a working-memory address come to (compact-player-spec.md
  // 15.10.3). The text holds at any address with the same low byte.
  // anyWork (the mixed player, mixed-player-spec.md 6.6 point 6): the text
  // holds at any address, so a byte of a working-memory address is written
  // from the label itself, never as a number (game-export.md section 4).
  var workLow = 0;
  var anyWork = false;
  var SYMBOLIC = {
    num: constant,
    unary: function (op, a) {
      if (a.k !== 'const') throw new Error('minus an address');
      return constant(op === '-' ? -a.v : ~a.v);
    },
    binary: function (op, a, b) {
      if (op === '+') return addValues(a, b, 1);
      if (op === '-') return addValues(a, b, -1);
      if (a.k === 'const' && b.k === 'const') return constant(NUMERIC.binary(op, a.v, b.v));
      if (anyWork && a.k === 'work' && b.k === 'const' && op === '>>' && b.v === 8) return a.v === 0 ? { k: 'page', v: 0 } : { k: 'high', at: a.v, v: 0 };
      if (anyWork && a.k === 'work' && b.k === 'const' && op === '&' && b.v === 0xff) return { k: 'low', at: a.v, v: 0 };
      if (anyWork && a.k === 'page') throw new Error('a page times 256 in a text for any address');
      // @work/256 is the working memory's page; its low byte is workLow.
      if (a.k === 'work' && b.k === 'const' && op === '>>' && b.v === 8 && workLow + a.v >= 0) return { k: 'page', v: (workLow + a.v) >> 8 };
      if (a.k === 'work' && b.k === 'const' && op === '&' && b.v === 0xff) return constant((workLow + a.v) & 0xff);
      if (a.k === 'page' && b.k === 'const' && op === '*' && b.v === 256) return { k: 'work', v: a.v * 256 - workLow };
      throw new Error('an expression that cannot be written portably: ' + a.k + ' ' + op + ' ' + b.k);
    }
  };
  function written(x) {
    var off = function (n) { return n > 0 ? '+' + n : n < 0 ? String(n) : ''; };
    switch (x.k) {
      case 'const': return String(x.v);
      case 'code': return '@' + x.label + off(x.v);
      case 'work': return '@work' + off(x.v);
      case 'page': return '@work/256' + off(x.v);
      // Plain arithmetic, as every assembler reads it: no & (a hex mark in
      // some), and no bracket first (a memory operand in some).
      case 'low': return '@work' + off(x.at) + '-(@work' + off(x.at) + ')/256*256' + off(x.v);
      case 'high': return '0+(@work' + off(x.at) + ')/256' + off(x.v);
      case 'diff': return '@' + x.a.label + off(x.a.v) + '-@' + x.b.label + (x.b.v ? (x.b.v > 0 ? '-' + x.b.v : '+' + -x.b.v) : '');
    }
    throw new Error('no value');
  }

  var REGISTERS = { a: 1, b: 1, c: 1, d: 1, e: 1, h: 1, l: 1, i: 1, r: 1, af: 1, bc: 1, de: 1, hl: 1, sp: 1, ix: 1, iy: 1, "af'": 1,
    ixh: 1, ixl: 1, iyh: 1, iyl: 1 };
  var BRANCHES = { jp: 1, jr: 1, call: 1, ret: 1 };

  function portable(text, options) {
    var o = options || {};
    var defines = definesOf(o);
    var rename = o.rename || {};
    workLow = o.workLow || 0;
    anyWork = !!o.anyWork;
    var lines = expandSource(text, defines);
    var equs = {};
    var labels = {};
    var scope = '';
    var nameOf = function (n) { return rename[n] || n; };
    var full = function (n, sc) {
      if (n[0] === '.') return nameOf(sc) + '_' + n.slice(1);
      if (n.indexOf('.') !== -1) { var p = n.split('.'); return nameOf(p[0]) + '_' + p[1]; }
      return nameOf(n);
    };
    lines.forEach(function (line) {
      var m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s+equ\s+(.+)$/i);
      if (m) { equs[m[1]] = m[2]; return; }
      var l = line.match(/^\s*(\.?[A-Za-z_][A-Za-z0-9_]*):/);
      if (l) {
        if (l[1][0] !== '.') scope = l[1];
        labels[full(l[1], scope)] = true;
      }
    });
    var resolving = {};
    var here = '';
    function symbol(name) {
      if (name === 'WORK') return { k: 'work', v: 0 };
      // A name for an address outside the text, written as a label the
      // .asm defines with an EQU (the bank stub's player).
      if (o.external && Object.prototype.hasOwnProperty.call(o.external, name)) return { k: 'code', label: o.external[name], v: 0 };
      if (Object.prototype.hasOwnProperty.call(defines, name) && defines[name] !== true) {
        return evaluate(String(defines[name]), Object.assign({}, SYMBOLIC, { name: symbol }));
      }
      if (equs[name] !== undefined) {
        if (resolving[name]) throw new Error('an EQU that refers to itself: ' + name);
        resolving[name] = true;
        try { return evaluate(equs[name], Object.assign({}, SYMBOLIC, { name: symbol })); } finally { delete resolving[name]; }
      }
      var f = full(name, here);
      if (!labels[f]) throw new Error('an unknown name: ' + name);
      return { k: 'code', label: f, v: 0 };
    }
    var ev = function (e) { return evaluate(e, Object.assign({}, SYMBOLIC, { name: symbol })); };
    var out = [];
    scope = '';
    lines.forEach(function (line) {
      if (/^\s*([A-Za-z_][A-Za-z0-9_]*)\s+equ\s+/i.test(line)) return;
      var rest = line;
      var l = line.match(/^\s*(\.?[A-Za-z_][A-Za-z0-9_]*):\s*(.*)$/);
      if (l) {
        if (l[1][0] !== '.') scope = l[1];
        out.push('@' + full(l[1], scope) + ':');
        rest = l[2];
      }
      here = scope;
      rest = rest.trim();
      if (!rest) return;
      var m = rest.match(/^(\S+)\s*(.*)$/);
      var op = m[1].toLowerCase();
      var args = operands(m[2]);
      if (op === 'org') return;
      if (op === 'db' || op === 'dw') {
        out.push('        ' + (op === 'db' ? 'DEFB' : 'DEFW') + ' ' + args.map(function (x) { return written(ev(x)); }).join(', '));
        return;
      }
      var parts = args.map(function (x, n) {
        var low = x.toLowerCase();
        if (REGISTERS[low]) return low;
        if (n === 0 && BRANCHES[op] && CC[low] !== undefined && args.length > (op === 'ret' ? 0 : 1)) return low;
        if (op === 'ret' && CC[low] !== undefined) return low;
        if (wrapped(x)) {
          var inner = x.slice(1, -1).trim();
          var il = inner.toLowerCase();
          if (REGISTERS[il]) return '(' + il + ')';
          var ix = inner.match(/^(ix|iy)\s*([+-])\s*(.+)$/i);
          if (ix) {
            var v = ev(ix[3]);
            if (v.k !== 'const') throw new Error('an index offset that is not a number: ' + x);
            var n2 = ix[2] === '-' ? -v.v : v.v;
            return '(' + ix[1].toLowerCase() + (n2 < 0 ? '-' + -n2 : '+' + n2) + ')';
          }
          return '(' + written(ev(inner)) + ')';
        }
        return written(ev(x));
      });
      out.push('        ' + op + (parts.length ? ' ' + parts.join(',') : ''));
    });
    return out;
  }

  formats.z80asm = Object.freeze({ assemble: assemble, portable: portable, expandSource: function (t, o) { return expandSource(t, definesOf(o)); } });
})();
