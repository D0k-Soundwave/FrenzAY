// SPDX-License-Identifier: GPL-3.0-or-later
// Turns a player source written for sjasmplus into plain Z80 assembler that
// common assemblers accept (docs/design/game-export.md section 4): standard
// mnemonics, labels ending in a colon, DEFB and DEFW, every number in
// decimal, no macros, no repeats, no local labels, no conditional assembly
// and no ORG. A build tool only: scripts/build-players.js runs it for the
// game build of each player and keeps the result in src/players/game-asm.js.
//
// Every label is written with the mark '@' in front, which the app's .asm
// writer replaces with the user's label prefix. A number that is an address
// in the block is written as a label plus an offset; one that depends on the
// working memory as '@work+n' (a 16-bit address) or '@work/256+n' (its page);
// so the text assembles at any address with any working memory. Comments are
// left out.
//
//   toPortable(sourceText, { defines: [...], rename: { old: new } })
//     -> array of lines
'use strict';

const REGISTERS = new Set(['a', 'b', 'c', 'd', 'e', 'h', 'l', 'i', 'r', 'af', 'bc', 'de', 'hl', 'sp', 'ix', 'iy', "af'",
  'ixh', 'ixl', 'iyh', 'iyl']);
const CONDITIONS = new Set(['nz', 'z', 'nc', 'c', 'po', 'pe', 'p', 'm']);
const BRANCHES = new Set(['jp', 'jr', 'call', 'ret']);

// ---------------------------------------------------------------- values

// A value is { k: 'const', v } | { k: 'code', label, v } (a label in the
// block plus v) | { k: 'work', v } (the working memory plus v) |
// { k: 'page', v } (the working memory's page plus v).
const constant = (v) => ({ k: 'const', v });

function add(a, b, sign) {
  if (b.k === 'const') return Object.assign({}, a, { v: a.v + sign * b.v });
  if (a.k === 'const' && sign === 1) return Object.assign({}, b, { v: b.v + a.v });
  if (a.k === 'work' && b.k === 'work' && sign === -1) return constant(a.v - b.v);
  if (a.k === 'page' && b.k === 'page' && sign === -1) return constant(a.v - b.v);
  throw new Error('an expression that does not move as one address: ' + a.k + (sign > 0 ? ' + ' : ' - ') + b.k);
}

function binary(op, a, b) {
  if (op === '+') return add(a, b, 1);
  if (op === '-') return add(a, b, -1);
  if (a.k === 'const' && b.k === 'const') {
    switch (op) {
      case '*': return constant(a.v * b.v);
      case '/': return constant(Math.trunc(a.v / b.v));
      case '>>': return constant(a.v >> b.v);
      case '<<': return constant(a.v << b.v);
      case '&': return constant(a.v & b.v);
      case '|': return constant(a.v | b.v);
    }
  }
  // The working memory starts at a multiple of 256: its low byte is 0.
  if (a.k === 'work' && b.k === 'const' && op === '>>' && b.v === 8 && a.v >= 0) return { k: 'page', v: a.v >> 8 };
  if (a.k === 'work' && b.k === 'const' && op === '&' && b.v === 0xff) return constant(a.v & 0xff);
  if (a.k === 'page' && b.k === 'const' && op === '*' && b.v === 256) return { k: 'work', v: a.v * 256 };
  throw new Error('an expression that cannot be written portably: ' + a.k + ' ' + op + ' ' + b.k);
}

function written(x) {
  const off = (n) => (n > 0 ? '+' + n : n < 0 ? String(n) : '');
  switch (x.k) {
    case 'const': return String(x.v);
    case 'code': return '@' + x.label + off(x.v);
    case 'work': return '@work' + off(x.v);
    case 'page': return '@work/256' + off(x.v);
  }
  throw new Error('no value');
}

// ---------------------------------------------------------------- expressions

function tokens(text) {
  const out = [];
  const re = /\s*(?:(#[0-9a-fA-F]+|\$[0-9a-fA-F]+|0x[0-9a-fA-F]+|%[01]+|\d+)|([A-Za-z_.][A-Za-z0-9_.]*)|(>>|<<|[-+*/&|()]))/y;
  let at = 0;
  while (at < text.length) {
    if (/^\s*$/.test(text.slice(at))) break;
    re.lastIndex = at;
    const m = re.exec(text);
    if (!m) throw new Error('cannot read the expression: ' + text);
    at = re.lastIndex;
    if (m[1] !== undefined) {
      const t = m[1];
      const v = t[0] === '#' || t[0] === '$' ? parseInt(t.slice(1), 16) : t.startsWith('0x') ? parseInt(t.slice(2), 16) : t[0] === '%' ? parseInt(t.slice(1), 2) : parseInt(t, 10);
      out.push({ num: v });
    } else if (m[2] !== undefined) out.push({ name: m[2] });
    else out.push({ op: m[3] });
  }
  return out;
}

const LEVELS = [['|'], ['&'], ['<<', '>>'], ['+', '-'], ['*', '/']];

function evaluate(text, symbol) {
  const t = tokens(text);
  let i = 0;
  function level(n) {
    if (n === LEVELS.length) return unary();
    let a = level(n + 1);
    while (i < t.length && t[i].op && LEVELS[n].includes(t[i].op)) {
      const op = t[i++].op;
      a = binary(op, a, level(n + 1));
    }
    return a;
  }
  function unary() {
    const x = t[i++];
    if (!x) throw new Error('the expression ends early: ' + text);
    if (x.op === '-') { const v = unary(); if (v.k !== 'const') throw new Error('minus an address: ' + text); return constant(-v.v); }
    if (x.op === '+') return unary();
    if (x.op === '(') { const v = level(0); if (!t[i] || t[i].op !== ')') throw new Error('a bracket not closed: ' + text); i++; return v; }
    if (x.num !== undefined) return constant(x.num);
    if (x.name !== undefined) return symbol(x.name);
    throw new Error('cannot read the expression: ' + text);
  }
  const v = level(0);
  if (i !== t.length) throw new Error('cannot read the expression: ' + text);
  return v;
}

// ---------------------------------------------------------------- source

function stripComment(line) {
  let out = '';
  let quote = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === "'" && !/af$/i.test(out)) quote = !quote;
    if (c === ';' && !quote) break;
    out += c;
  }
  return out.replace(/\s+$/, '');
}

// Splits operands at the commas outside brackets.
function operands(text) {
  const out = [];
  let depth = 0;
  let cur = '';
  for (const c of text) {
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
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '(') depth++;
    if (s[i] === ')') depth--;
    if (depth === 0 && i < s.length - 1) return false;
  }
  return true;
}

function toPortable(source, options) {
  const o = options || {};
  const defines = new Set(o.defines || []);
  const rename = o.rename || {};
  const raw = source.split(/\r?\n/).map(stripComment);

  // Conditional assembly, then macros, then repeats.
  const kept = [];
  const stack = [];
  const on = () => stack.every((s) => s);
  for (const line of raw) {
    const w = line.trim().split(/\s+/);
    const d = (w[0] || '').toLowerCase();
    if (d === 'ifdef' || d === 'ifndef') { stack.push(defines.has(w[1]) === (d === 'ifdef')); continue; }
    if (d === 'if') throw new Error('IF is not handled: ' + line);
    if (d === 'else') { stack.push(!stack.pop()); continue; }
    if (d === 'endif') { stack.pop(); continue; }
    if (!on()) continue;
    if (d === 'define') { defines.add(w[1]); continue; }
    kept.push(line);
  }
  if (stack.length) throw new Error('an IFDEF not closed');

  const macros = {};
  const body = [];
  for (let i = 0; i < kept.length; i++) {
    const w = kept[i].trim().split(/\s+/);
    if ((w[0] || '').toLowerCase() === 'macro') {
      const lines = [];
      for (i++; i < kept.length && kept[i].trim().toLowerCase() !== 'endm'; i++) lines.push(kept[i]);
      macros[w[1]] = lines;
      continue;
    }
    body.push(kept[i]);
  }
  function expand(lines) {
    const out = [];
    for (let i = 0; i < lines.length; i++) {
      const w = lines[i].trim().split(/\s+/);
      const d = (w[0] || '').toLowerCase();
      if (macros[w[0]]) { out.push(...expand(macros[w[0]])); continue; }
      if (d === 'dup') {
        let depth = 1;
        const inner = [];
        for (i++; i < lines.length; i++) {
          const e = lines[i].trim().toLowerCase().split(/\s+/)[0];
          if (e === 'dup') depth++;
          if (e === 'edup' && --depth === 0) break;
          inner.push(lines[i]);
        }
        const times = Number(w[1]);
        for (let k = 0; k < times; k++) out.push(...expand(inner));
        continue;
      }
      out.push(lines[i]);
    }
    return out;
  }
  const lines = expand(body).filter((l) => l.trim());

  // Names: EQU values, and the labels of the block.
  const equs = {};
  const labels = new Set();
  let scope = '';
  const nameOf = (n) => rename[n] || n;
  const full = (n) => {
    if (n.startsWith('.')) return nameOf(scope) + '_' + n.slice(1);
    if (n.includes('.')) { const [s, l] = n.split('.'); return nameOf(s) + '_' + l; }
    return nameOf(n);
  };
  for (const line of lines) {
    const m = line.match(/^([A-Za-z_][A-Za-z0-9_]*)\s+equ\s+(.+)$/i);
    if (m) { equs[m[1]] = m[2]; continue; }
    const l = line.match(/^(\.?[A-Za-z_][A-Za-z0-9_]*):/);
    if (l) {
      if (!l[1].startsWith('.')) scope = l[1];
      labels.add(full(l[1]));
    }
  }

  const resolving = new Set();
  let here = '';
  function symbol(name) {
    if (name === 'WORK') return { k: 'work', v: 0 };
    if (equs[name] !== undefined) {
      if (resolving.has(name)) throw new Error('an EQU that refers to itself: ' + name);
      resolving.add(name);
      try { return evaluate(equs[name], symbol); } finally { resolving.delete(name); }
    }
    const saved = scope;
    scope = here;
    const f = full(name);
    scope = saved;
    if (!labels.has(f)) throw new Error('an unknown name: ' + name);
    return { k: 'code', label: f, v: 0 };
  }

  const out = [];
  scope = '';
  for (const line of lines) {
    if (/^([A-Za-z_][A-Za-z0-9_]*)\s+equ\s+/i.test(line)) continue;
    let rest = line;
    const l = line.match(/^(\.?[A-Za-z_][A-Za-z0-9_]*):\s*(.*)$/);
    if (l) {
      if (!l[1].startsWith('.')) scope = l[1];
      out.push('@' + full(l[1]) + ':');
      rest = l[2];
    }
    here = scope;
    rest = rest.trim();
    if (!rest) continue;
    const m = rest.match(/^(\S+)\s*(.*)$/);
    const op = m[1].toLowerCase();
    const args = operands(m[2]);
    if (op === 'org') continue;
    if (op === 'db' || op === 'dw') {
      out.push('        ' + (op === 'db' ? 'DEFB' : 'DEFW') + ' ' + args.map((a) => written(evaluate(a, symbol))).join(', '));
      continue;
    }
    const parts = args.map((a, n) => {
      const low = a.toLowerCase();
      if (REGISTERS.has(low)) return low;
      if (n === 0 && BRANCHES.has(op) && CONDITIONS.has(low) && args.length > (op === 'ret' ? 0 : 1)) return low;
      if (op === 'ret' && CONDITIONS.has(low)) return low;
      if (wrapped(a)) {
        const inner = a.slice(1, -1).trim();
        const il = inner.toLowerCase();
        if (REGISTERS.has(il)) return '(' + il + ')';
        const ix = inner.match(/^(ix|iy)\s*([+-])\s*(.+)$/i);
        if (ix) {
          const v = evaluate(ix[3], symbol);
          if (v.k !== 'const') throw new Error('an index offset that is not a number: ' + a);
          const n2 = ix[2] === '-' ? -v.v : v.v;
          return '(' + ix[1].toLowerCase() + (n2 < 0 ? '-' + -n2 : '+' + n2) + ')';
        }
        return '(' + written(evaluate(inner, symbol)) + ')';
      }
      return written(evaluate(a, symbol));
    });
    out.push('        ' + op + (parts.length ? ' ' + parts.join(',') : ''));
  }
  return out;
}

module.exports = { toPortable, evaluate };
