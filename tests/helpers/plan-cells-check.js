// SPDX-License-Identifier: GPL-3.0-or-later
// Edit-time planning, one block (J6a part 1): every block of the block fixture
// (tests/helpers/block-fixture.js) written as labelled cells by
// core.planCells.write, from the planner input of the first position it plays
// at, in a copy of the song with that block's parts taken off, on the 128K and
// the Pentagon. For each block: the song check's answer, what the cells cannot
// say yet (core.planCells.write's `unsaid`), whether the input rebuilt from the
// cells and labels (core.planCells.input) equals the recorded one, whether
// writing the rebuilt input again gives the same cells, whether the block's
// written intent (core.planCells.intent, what Pro's edits decide on) writes the
// same cells and gives the same input again, and, at every position
// the block plays at, whether the written song plays the recorded frames (every
// register of every chip, a silent channel's two mixer bits and tone period
// aside: the level-0 allowance; and the registers no channel reads: the tone
// period of a channel whose tone is off, the noise period where no channel's
// noise is on. A real chip keeps such a register as it was last sent: a block
// of cells played after another block carries it on, a block of parts starts
// from its plan's own, and neither is heard). For every chord the cells say
// (FMT-038: a chord played in turn is its cell's note and an ornament of its
// steps), whether its channel plays the recorded frames on every frame it is
// heard (tone period, level and its two mixer bits, with the same allowances).
//
// The counts of what the cells cannot say are kept in
// tests/golden/block-fixture/unsaid.json, so a change to them is seen. To
// re-record (only for a deliberate change to the writer or to the cell
// machine, in a commit of its own with the reason in its message):
//
//   node tests/helpers/plan-cells-check.js record
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const B = require('./block-fixture.js');
const W = require('./foundation-guard-wide.js');
const { held } = require('./song-held.js');

const UNSAID = path.join(path.dirname(B.FIXTURE), 'unsaid.json');
const clone = (x) => JSON.parse(JSON.stringify(x));
const hex = (r) => Array.from(r).map((b) => (b < 16 ? '0' : '') + b.toString(16)).join('');
const bytes = (h) => { const o = []; for (let i = 0; i < h.length; i += 2) o.push(parseInt(h.slice(i, i + 2), 16)); return o; };

// One chip's frame with the level-0 allowance (a silent channel's mixer bits
// and tone period cleared) and the registers no channel reads cleared (a
// tone period with its tone off; the noise period where no channel's noise is on).
function heardRegisters(x) {
  const y = x.slice();
  let noise = false;
  for (let c = 0; c < 3; c++) {
    if ((y[8 + c] & 0x1f) === 0) {
      y[7] &= ~(9 << c);
      y[2 * c] = 0;
      y[2 * c + 1] = 0;
      continue;
    }
    if ((y[7] >> c) & 1) { y[2 * c] = 0; y[2 * c + 1] = 0; }
    if (!((y[7] >> (c + 3)) & 1)) noise = true;
  }
  if (!noise) y[6] = 0;
  return y;
}
const heardOf = (x) => heardRegisters(x).join(',');
// One channel of a heard frame: its tone period, level and its two mixer bits.
const channelOf = (y, c) => [y[2 * c], y[2 * c + 1], y[8 + c], (y[7] >> c) & 1, (y[7] >> (c + 3)) & 1].join(',');
const frameHeard = (text) => text.split('/').map((chip) => heardOf(bytes(chip))).join('/');

// An input written out for comparison: a note's loudness equal to its part's
// is the part's (the planner reads n.loudness, else the part's: planner.js
// noteOf), so it is left out on both sides.
function canonInput(input) {
  const x = clone(input);
  Object.keys(x.parts).forEach((k) => {
    const p = x.parts[k];
    const pl = p.loudness === undefined ? 15 : p.loudness;
    (p.notes || p.chords || []).forEach((n) => { if (n.loudness === pl) delete n.loudness; });
  });
  return W.canon(x);
}

const NOT_HEARD = /^not heard/;

// The recorded input with the written things the planner never plays taken
// out (the cells hold only what is heard): `gone` the written keys
// ('tune:3', 'drums:7') core.planCells.write reports not heard. A roll's
// quick hits go with their hit, and the hits after it keep their roll's place.
function withoutUnheard(input, gone) {
  const x = clone(input);
  const drop = new Set(gone);
  ['tune', 'bass'].forEach((k) => {
    if (!x.parts[k]) return;
    x.parts[k].notes = x.parts[k].notes.filter((n, i) => !drop.has(k + ':' + i));
    if (!x.parts[k].notes.length) delete x.parts[k];
  });
  if (x.parts.drums) {
    const hits = x.parts.drums.hits;
    const keep = hits.map((h, i) => !drop.has('drums:' + (h.rollOf === undefined ? i : h.rollOf)));
    const place = [];
    let n = 0;
    hits.forEach((h, i) => { place[i] = keep[i] ? n++ : -1; });
    x.parts.drums.hits = hits.filter((h, i) => keep[i]).map((h) => (h.rollOf === undefined ? h : Object.assign({}, h, { rollOf: place[h.rollOf] })));
    if (!x.parts.drums.hits.length) delete x.parts.drums;
  }
  return x;
}

function check() {
  const A = W.app();
  const core = A.core;
  const fixture = B.read();
  const songs = new Map(B.songs());
  const out = [];
  Object.keys(fixture.songs).forEach((id) => {
    B.MACHINES.forEach((machine) => {
      const byPattern = new Map();
      fixture.songs[id][machine].forEach((p) => {
        if (!byPattern.has(p.pattern)) byPattern.set(p.pattern, []);
        byPattern.get(p.pattern).push(p);
      });
      byPattern.forEach((positions, pi) => {
        const p0 = positions[0];
        const on = held(core, A.ui.exportModel.songFor(songs.get(id), machine));
        const pace = JSON.parse(p0.pace);
        const before = JSON.parse(p0.before);
        const made = core.planCells.fromParts(on, pi, pace, before);
        made.starts = core.rowStarts(on, pi, pace);
        const song = clone(on);
        const res = core.planCells.write(song, pi, made);
        delete song.patterns[pi].parts;
        const reasons = {};
        res.unsaid.forEach((u) => { reasons[u.why] = (reasons[u.why] || 0) + 1; });
        const errors = core.validateSong(song).errors;
        const rebuilt = core.planCells.input(song, pi, pace, before);
        const gone = res.unsaid.filter((u) => NOT_HEARD.test(u.why)).map((u) => u.key);
        const inputSame = canonInput(rebuilt.input) === canonInput(withoutUnheard(JSON.parse(fixture.inputs[p0.input]), gone));
        // Planning the recorded input without them plays the recorded frames (they are never heard).
        const unheardInert = !gone.length || JSON.stringify(A.allocator.plan(withoutUnheard(JSON.parse(fixture.inputs[p0.input]), gone)).frames) === JSON.stringify(A.allocator.plan(JSON.parse(fixture.inputs[p0.input])).frames);
        const again = clone(song);
        rebuilt.starts = made.starts;
        core.planCells.write(again, pi, rebuilt);
        const idempotent = JSON.stringify(again.patterns[pi]) === JSON.stringify(song.patterns[pi]);
        // The written intent (core.planCells.intent: what Pro's edits decide on, core.planEdits)
        // written again at the same pace gives the same cells, labels and record ids, and the
        // same input as the one rebuilt from the cells.
        const given = core.planCells.intent(song, pi);
        const fromIntent = core.planCells.writtenAt(song, pi, { pace, before }, given);
        const shell = clone(song);
        shell.patterns[pi].parts = clone(given.parts);
        const intentSame = JSON.stringify(fromIntent) === JSON.stringify(song.patterns[pi]) && canonInput(core.planCells.fromParts(shell, pi, pace, before).input) === canonInput(rebuilt.input);
        const heard = core.sequenceSong(song);
        // Each chord the cells say: its channel's frames on every frame it is heard there,
        // at every position planned from the same input (the first chip: the parts' chip).
        const turnReasons = /chord in turn/;
        const notSaid = new Set(res.unsaid.filter((u) => !NOT_HEARD.test(u.why)).map((u) => u.key));
        const plan = A.allocator.plan(made.input);
        const pieces = core.partColumns.piecesOf(plan, made.input, made.written, made.starts).pieces.filter((x) => x.heard && x.source && x.source.part === 'chords' && x.role !== 'thicken' && x.role !== 'echo');
        const keys = Array.from(new Set(pieces.map((x) => x.key)));
        const chords = { said: 0, turned: 0, wrong: [], turnsUnsaid: res.unsaid.filter((u) => turnReasons.test(u.why)).length };
        keys.forEach((key) => {
          if (notSaid.has(key)) return;
          chords.said++;
          const mine = pieces.filter((x) => x.key === key);
          const notes = new Set();
          mine.forEach((x) => { for (let f = x.from; f < x.to; f++) { const v = plan.voices[f][x.channel]; if (v && typeof v.note === 'number') notes.add(v.note); } });
          if (notes.size > 1) chords.turned++;
          positions.filter((p) => p.input === p0.input).forEach((p) => {
            const want = B.unpack(fixture.frames[p.frames]);
            mine.forEach((x) => {
              for (let f = x.from; f < x.to && f < p.count; f++) {
                const got = channelOf(heardRegisters(bytes(hex(heard.chips[0][p.from + f]))), x.channel);
                const rec = channelOf(heardRegisters(bytes(want[f].split('/')[0])), x.channel);
                if (got !== rec) { chords.wrong.push({ key, position: p.position, channel: x.channel, frame: f, got, want: rec }); return; }
              }
            });
          });
        });
        const plays = positions.map((p) => {
          const want = B.unpack(fixture.frames[p.frames]);
          for (let i = 0; i < p.count; i++) {
            const got = heard.chips.map((chip) => hex(chip[p.from + i])).join('/');
            if (frameHeard(got) !== frameHeard(want[i])) return { position: p.position, sameInput: p.input === p0.input, firstWrong: i, got, want: want[i] };
          }
          return { position: p.position, sameInput: p.input === p0.input, firstWrong: -1 };
        });
        out.push({ id, machine, pattern: pi, reasons, unheard: gone.length, unheardInert, said: !res.unsaid.some((u) => !NOT_HEARD.test(u.why)) && unheardInert, errors, inputSame, idempotent, intentSame, plays,
          positions: positions.length, inputs: new Set(positions.map((p) => p.input)).size, chords, ornaments: song.ornaments, samples: song.samples.length, samplesBefore: on.samples.length, ornamentsBefore: on.ornaments.length });
      });
    });
  });
  return out;
}

// The counts kept: by song, machine and block, each reason's count.
function counts(results) {
  const o = {};
  results.forEach((r) => {
    const k = r.id + ' | ' + r.machine + ' | ' + r.pattern;
    o[k] = r.unheardInert ? r.reasons : Object.assign({ 'leaving out what is not heard changes the plan': 1 }, r.reasons);
  });
  return o;
}
function read() { return fs.existsSync(UNSAID) ? JSON.parse(fs.readFileSync(UNSAID, 'utf8')) : null; }
function record() {
  const results = check();
  const c = counts(results);
  const keys = Object.keys(c);
  const lines = ['{'];
  keys.forEach((k, i) => lines.push(JSON.stringify(k) + ':' + JSON.stringify(c[k]) + (i + 1 < keys.length ? ',' : '')));
  lines.push('}');
  fs.writeFileSync(UNSAID, lines.join('\n') + '\n');
  console.log('recorded ' + keys.length + ' blocks');
}

module.exports = { check, counts, read, record, UNSAID, canonInput, frameHeard, withoutUnheard };

if (require.main === module) {
  if (process.argv[2] === 'record') record();
  else console.log('usage: node tests/helpers/plan-cells-check.js record');
}
