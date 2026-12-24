// SPDX-License-Identifier: GPL-3.0-or-later
// Assembles the Z80 players in src/players/ with sjasmplus (a build tool
// only) and writes, for each, a script file holding its bytes and the
// addresses of its entry points, which the app loads on first use (no fetch
// of local files: the bytes live in a script). Also writes the players'
// manifest, src/players/players.json, which the tests read.
//
//   node scripts/build-players.js          assemble and write the files
//   node scripts/build-players.js --check  fail if a written file differs
//                                          from a fresh assembly
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { assemble, assemblerVersion } = require('../tests/helpers/z80-harness.js');

const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'src', 'players');

// Each player: its source, the script file it is written to, the name it
// takes under App.players, and any names defined before assembling.
const PLAYERS = [
  { name: 'stream-player', key: 'stream', source: 'stream.asm', out: 'stream-bin.js', spec: 'stream-player-spec.md',
    what: 'The stream player, program build (.tap export)' },
  { name: 'compact-player', key: 'compact', source: 'compact.asm', out: 'compact-bin.js', spec: 'compact-player-spec.md',
    what: 'The compact player, program build (.tap export)' },
  { name: 'compact-player-lite', key: 'compactLite', source: 'compact.asm', out: 'compact-lite-bin.js', spec: 'compact-player-spec.md',
    defines: ['NO_GLIDE', 'NO_LINE', 'NO_STEP', 'NO_ONOFF', 'NO_ENVSLIDE'],
    what: 'The lite compact player, program build (.tap export): the compact player without the five rarer effects #E1 to #E5' },
  { name: 'bank-loader', key: 'banks', source: 'banks.asm', out: 'banks-bin.js', spec: 'stream-player-spec.md',
    what: 'The bank loader of a .tap file whose stream fills memory banks' },
];

function hexOf(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function build(p, version) {
  const src = (p.defines || []).map((n) => '        define  ' + n + '\n').join('') + fs.readFileSync(path.join(DIR, p.source), 'utf8');
  const { bytes, labels } = assemble(src, { includeDir: DIR });
  const keep = {};
  for (const [k, v] of Object.entries(labels)) if (!k.includes('.') && !/^[A-Z_]+$/.test(k)) keep[k] = v;
  const origin = labels.program;
  const lines = [];
  for (let i = 0; i < bytes.length; i += 96) lines.push("    '" + hexOf(bytes.subarray(i, i + 96)) + "'");
  const labelText = Object.keys(keep).sort().map((k) => `    ${k}: ${keep[k]}`).join(',\n');
  const text = `// SPDX-License-Identifier: 0BSD
// ${p.what}.
// Assembled from ${p.source}${p.defines ? ' with ' + p.defines.join(', ') + ' defined,' : ''} by scripts/build-players.js with ${version}.
// Made by that script: run npm run players after changing the source; never
// edit this file by hand.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var players = App.players = App.players || {};
  players.${p.key} = Object.freeze({
    source: '${p.source}',
    origin: ${origin},
    size: ${bytes.length},
    hex: (
${lines.join(' +\n')}
    ),
    labels: Object.freeze({
${labelText}
    })
  });
})();
`;
  return { text, size: bytes.length, origin };
}

// ---------------------------------------------------------------- game build

// The game build of each player (GAME defined), for the .asm and binary
// export (docs/design/game-export.md): assembled at GAME_ORIGIN with its
// working memory at GAME_WORK, plus where to add when the block is placed
// elsewhere. `code`: offsets of the 16-bit values that are addresses in the
// block (found by assembling 257 bytes higher); `page`: offsets of the bytes
// that hold the working memory's page (found by assembling with the working
// memory 256 bytes higher). Any other difference stops the build. A fourth
// assembly, somewhere else, must equal the block placed there.
// `stack`: the most stack Start, Play or Stop uses, return address
// included [M: tests/players/game-build.test.js measures it on the test
// songs and fails if it is ever more].
//
// Each player has four game builds (docs/design/game-extras.md section 4):
// without the optional parts, with event markers (EVENTS), with the music
// volume and fade (VOLUME), and with both. Their keys add Events and Volume
// to the player's, in that order: compact, compactEvents, compactVolume,
// compactEventsVolume. `variant` is the build's number, 0 to 3, in that order.
const GAME_ORIGIN = 32768;
const GAME_WORK = 0xc000;
const GAME_PLAYERS = [
  { key: 'stream', source: 'stream.asm', defines: [], stack: [6, 6, 10, 10] },
  { key: 'compact', source: 'compact.asm', defines: [], stack: [14, 14, 14, 14] },
  { key: 'compactLite', source: 'compact.asm', defines: PLAYERS[2].defines, stack: [12, 12, 12, 12] },
];
const PARTS = [[], ['EVENTS'], ['VOLUME'], ['EVENTS', 'VOLUME']];
const partKey = (parts) => parts.map((n) => (n === 'EVENTS' ? 'Events' : 'Volume')).join('');
const GAME = [];
for (const g of GAME_PLAYERS) {
  PARTS.forEach((parts, variant) => GAME.push({ key: g.key + partKey(parts), player: g.key, variant, parts, source: g.source,
    defines: g.defines.concat(parts), stack: g.stack[variant] }));
}

function assembleAt(g, origin, work) {
  const head = ['GAME'].concat(g.defines).map((n) => '        define  ' + n + '\n').join('') +
    `        define  ORIGIN ${origin}\n        define  WORK ${work}\n`;
  return assemble(head + fs.readFileSync(path.join(DIR, g.source), 'utf8'), { includeDir: DIR });
}

function relocations(g) {
  const base = assembleAt(g, GAME_ORIGIN, GAME_WORK);
  const size = base.labels.song - GAME_ORIGIN;
  const a = base.bytes.subarray(0, size);
  const moved = assembleAt(g, GAME_ORIGIN + 0x101, GAME_WORK).bytes.subarray(0, size);
  const paged = assembleAt(g, GAME_ORIGIN, GAME_WORK + 0x100).bytes.subarray(0, size);
  const code = [];
  for (let i = 0; i < size; i++) {
    if (a[i] === moved[i]) continue;
    const was = a[i] | (a[i + 1] << 8);
    const now = moved[i] | (moved[i + 1] << 8);
    if (i + 1 >= size || ((now - was) & 0xffff) !== 0x101) throw new Error(`${g.key}: a byte at +${i} moves with the block but is not a whole address`);
    code.push(i);
    i++;
  }
  const page = [];
  for (let i = 0; i < size; i++) {
    if (a[i] === paged[i]) continue;
    if (((paged[i] - a[i]) & 0xff) !== 1) throw new Error(`${g.key}: a byte at +${i} moves with the working memory but is not its page`);
    if (code.includes(i) || code.includes(i - 1)) throw new Error(`${g.key}: +${i} moves with both`);
    page.push(i);
  }
  return { base, size, bytes: a, code, page };
}

function place(bytes, code, page, origin, work) {
  const out = Uint8Array.from(bytes);
  const d = origin - GAME_ORIGIN;
  for (const i of code) {
    const v = (out[i] | (out[i + 1] << 8)) + d;
    out[i] = v & 0xff;
    out[i + 1] = (v >> 8) & 0xff;
  }
  const dp = (work - GAME_WORK) >> 8;
  for (const i of page) out[i] = (out[i] + dp) & 0xff;
  return out;
}

function buildGame(version) {
  const parts = [];
  const sizes = {};
  for (const g of GAME) {
    const r = relocations(g);
    const L = r.base.labels;
    // A fourth assembly, elsewhere, must be the block placed there.
    const o2 = 24576 + 1234;
    const w2 = 0xe100;
    const check = assembleAt(g, o2, w2).bytes.subarray(0, r.size);
    const placed = place(r.bytes, r.code, r.page, o2, w2);
    if (Buffer.compare(Buffer.from(check), Buffer.from(placed)) !== 0) throw new Error(g.key + ': the block placed elsewhere is not what the assembler makes there');
    const workSize = g.key === 'stream' ? L.work_end - GAME_WORK : L.work_size;
    const rel = (n) => L[n] - GAME_ORIGIN;
    const lines = [];
    for (let i = 0; i < r.size; i += 96) lines.push("      '" + hexOf(r.bytes.subarray(i, i + 96)) + "'");
    sizes[g.key] = r.size;
    parts.push(`  game.${g.key} = Object.freeze({
    source: '${g.source}',
    defines: ${JSON.stringify(['GAME'].concat(g.defines)).replace(/"/g, "'")},
    origin: ${GAME_ORIGIN},
    work: ${GAME_WORK},
    workSize: ${workSize},
    stack: ${g.stack},
    size: ${r.size},
    hex: (
${lines.join(' +\n')}
    ),
    player: '${g.player}',
    parts: ${JSON.stringify(g.parts).replace(/"/g, "'")},
    labels: Object.freeze({ start: ${rel('start')}, play: ${rel('play')}, stop: ${rel('stop')}, finished: ${rel('finished')}, event: ${rel('event')},
      eventCount: ${rel('event_count')}, volumeTarget: ${rel('volume_target')}, fadeSpeed: ${rel('fade_speed')}, volumeNow: ${rel('volume_now')},
      song: ${rel('song')} }),
    code: [${r.code.join(', ')}],
    page: [${r.page.join(', ')}]
  });`);
  }
  const text = `// SPDX-License-Identifier: 0BSD
// The game build of the players (the .asm and binary export,
// docs/design/game-export.md): three jumps to Start, Play and Stop, the
// finished flag and the five bytes of docs/design/game-extras.md at the
// start of the block, then the player; the song data follows at
// labels.song. Four builds of each player: without the optional parts, with
// event markers, with the music volume and fade, and with both (parts). Assembled from stream.asm and compact.asm with
// GAME defined, at origin with the working memory at work, by
// scripts/build-players.js with ${version}. code lists the offsets of the
// 16-bit addresses to move with the block, page the offsets of the bytes
// holding the working memory's page (App.players.placeGame).
// Made by that script: run npm run players after changing a source; never
// edit this file by hand.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var players = App.players = App.players || {};
  var game = players.game = players.game || {};
${parts.join('\n')}
})();
`;
  return { text, sizes };
}

// The .asm text of each game build (docs/design/game-export.md section 4),
// by scripts/portable-asm.js: '@' marks where the label prefix goes. The
// entry points take the names the user calls (start, play, stop and
// finished, at +0, +3, +6 and +9); the routines behind them are renamed.
// Checked here: the text, with a prefix, ORG and working memory put in front,
// must assemble to exactly the block placed at that address.
const RENAME = { game_start: 'start', game_play: 'play', game_stop: 'stop', start: 'start_routine', play: 'play_routine', stop: 'stop_routine' };

// Merges line lists into one, in order: each line with the set of lists
// (a bit each) that hold it. Taking the lines of one list's bit gives that
// list back exactly (checked below). A longest common run, by dynamic
// programming, joins each list in turn to the lines merged so far.
function mergeLines(lists) {
  let merged = lists[0].map((text) => ({ text, mask: 1 }));
  for (let k = 1; k < lists.length; k++) {
    const b = lists[k];
    const n = merged.length;
    const m = b.length;
    const w = m + 1;
    const len = new Uint16Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        len[i * w + j] = merged[i].text === b[j] ? len[(i + 1) * w + j + 1] + 1 : Math.max(len[(i + 1) * w + j], len[i * w + j + 1]);
      }
    }
    const out = [];
    let i = 0;
    let j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && merged[i].text === b[j]) { out.push({ text: b[j], mask: merged[i].mask | (1 << k) }); i++; j++; } else if (j < m && (i === n || len[i * w + j + 1] >= len[(i + 1) * w + j])) {
        out.push({ text: b[j], mask: 1 << k }); j++;
      } else { out.push(merged[i]); i++; }
    }
    merged = out;
  }
  lists.forEach((list, k) => {
    const back = merged.filter((x) => x.mask & (1 << k)).map((x) => x.text);
    if (back.join('\n') !== list.join('\n')) throw new Error('the merged .asm text does not give back build ' + k);
  });
  return merged;
}

function buildGameAsm(version, gameText) {
  const { toPortable } = require('./portable-asm.js');
  const sandbox = { window: {} };
  new Function('window', gameText)(sandbox.window);
  const players = sandbox.window.App.players;
  new Function('window', fs.readFileSync(path.join(DIR, 'index.js'), 'utf8'))(sandbox.window);
  const parts = [];
  for (const base of GAME_PLAYERS) {
    const lists = [];
    for (const g of GAME.filter((x) => x.player === base.key)) {
      const lines = toPortable(fs.readFileSync(path.join(DIR, g.source), 'utf8'), { defines: ['GAME'].concat(g.defines), rename: RENAME });
      for (const [o, w] of [[33333, 0xd000], [24576, 0x6000 + 0x2000]]) {
        const text = `        ORG ${o}\nm_work EQU ${w}\n` + lines.join('\n').replace(/@/g, 'm_') + '\n';
        const made = assemble(text).bytes;
        const want = players.placeGame(players.game[g.key], o, w);
        if (Buffer.compare(Buffer.from(made), Buffer.from(want)) !== 0) throw new Error(g.key + ': the .asm text does not assemble to the block');
      }
      // Each line as a quoted string: the lines hold no backslash and no
      // double quote, only the one quote mark of EX AF,AF'; none starts
      // with the mark of the builds a line is in.
      if (lines.some((l) => /["\\]/.test(l) || l.startsWith('{'))) throw new Error(g.key + ': a line the writer cannot quote');
      lists.push(lines);
    }
    const merged = mergeLines(lists);
    // A line in every build is written as it is; any other starts with the
    // builds it is in, as {n}, n having bit 0 for the build without the
    // optional parts, 1 with events, 2 with the volume, 3 with both.
    const quoted = merged.map((x) => '    "' + (x.mask === 15 ? '' : '{' + x.mask + '}') + x.text + '"');
    parts.push(`  asm.${base.key} = [\n${quoted.join(',\n')}\n  ].join('\\n');`);
  }
  return `// SPDX-License-Identifier: 0BSD
// The game build of the players as assembler text (the .asm export,
// docs/design/game-export.md section 4): plain Z80 assembler with every
// number in decimal, no macros, no local labels, no conditional assembly and
// no ORG. '@' marks where the label prefix goes; @work is the working memory.
// The four builds of each player share one list of lines: a line found in
// only some starts with {n}, the builds it is in as bits (bit 0 without the
// optional parts, 1 with events, 2 with the volume, 3 with both); see
// App.players.gameAsmText.
// Written from stream.asm and compact.asm with GAME defined by
// scripts/portable-asm.js, and checked by scripts/build-players.js with
// ${version} to assemble to exactly the bytes of game-bin.js. Made by that
// script: run npm run players after changing a source; never edit this file
// by hand.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var players = App.players = App.players || {};
  var asm = players.gameAsm = players.gameAsm || {};
${parts.join('\n')}
})();
`;
}

// The players' sources, for the app's own assembler (src/formats/z80asm.js),
// which assembles each export's player with only what its song uses
// (EXP-011) at the address chosen (EXP-013). Comments and blank lines are
// left out; what is left assembles exactly as the source does (checked
// here against sjasmplus for the standard builds and every switch on its
// own, and in tests/players/assembler.test.js for many more).
const SOURCES = [{ key: 'compact', file: 'compact.asm' }, { key: 'stream', file: 'stream.asm' }, { key: 'banks', file: 'banks.asm' },
  { key: 'mixed', file: 'mixed.asm' },
  { key: 'unpack', file: 'unpack.asm' }, { key: 'bankStub', file: 'bank-stub.asm' }, { key: 'bar', file: 'bar.asm' }];

function sourceText(file) {
  return fs.readFileSync(path.join(DIR, file), 'utf8').split(/\r?\n/)
    .map((l) => l.replace(/;.*$/, '').replace(/\s+$/, '').replace(/\s+/g, ' '))
    .filter((l) => l.length).join('\n');
}

function buildSources(version) {
  const parts = SOURCES.map((s) => {
    const text = sourceText(s.file);
    if (/['\\]/.test(text.replace(/af'/gi, ''))) throw new Error(s.file + ': a character the writer cannot quote');
    const lines = text.split('\n').map((l) => "      '" + l.replace(/'/g, "\\'") + "'");
    return `    ${s.key}: [\n${lines.join(',\n')}\n    ].join('\\n')`;
  });
  return `// SPDX-License-Identifier: 0BSD
// The players' sources (compact.asm, stream.asm and banks.asm, without their
// comments), for the app's own assembler: each export assembles its player
// with only the parts its song uses and at the address chosen
// (docs/specs/compact-player-spec.md 15.6 and 15.10). Written by
// scripts/build-players.js and checked with ${version}; never edit this
// file by hand.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var players = App.players = App.players || {};
  players.sources = Object.freeze({
${parts.join(',\n')}
  });
})();
`;
}

// The app's assembler must give sjasmplus's bytes for the comment-free
// sources: every standard build, and each switch on its own.
function checkAppAssembler(sourcesText) {
  const sandbox = {};
  new Function('window', fs.readFileSync(path.join(ROOT, 'src', 'formats', 'z80asm.js'), 'utf8'))(sandbox);
  new Function('window', sourcesText)(sandbox);
  const z = sandbox.App.formats.z80asm;
  const src = sandbox.App.players.sources;
  const head = (d) => Object.keys(d).map((k) => '        define  ' + k + (d[k] === true ? '' : ' ' + d[k]) + '\n').join('');
  const cases = [];
  for (const p of PLAYERS) {
    const d = {};
    (p.defines || []).forEach((n) => { d[n] = true; });
    cases.push([p.source, d]);
  }
  for (const g of GAME) {
    const d = { GAME: true, ORIGIN: GAME_ORIGIN, WORK: GAME_WORK };
    g.defines.forEach((n) => { d[n] = true; });
    cases.push([g.source, d]);
  }
  for (const n of COMPACT_SWITCHES) cases.push(['compact.asm', { [n]: true }], ['compact.asm', { GAME: true, ORIGIN: 33333, WORK: 0xd000, [n]: true }]);
  for (const n of COMPACT_ITEMS) cases.push(['compact.asm', { [n]: true }], ['compact.asm', { GAME: true, ORIGIN: 33333, WORK: 0xd000, [n]: true }]);
  cases.push(['compact.asm', Object.fromEntries(COMPACT_ITEMS.map((n) => [n, true]))]);
  for (const n of STREAM_SWITCHES) cases.push(['stream.asm', { [n]: true }], ['stream.asm', { GAME: true, ORIGIN: 33333, WORK: 0xd000, [n]: true }]);
  cases.push(['compact.asm', { GAME: true, ORIGIN: 33333, WORK: 0xd000, SONG_ADDR: true, SONG_SET: true, EVENTS: true }]);
  // Sound effects (compact-player-spec.md 16): each way of choosing the channel, alone and with the other parts.
  for (const d of [{}, { EFF_RUNS: true }, { EFF_BITS: true }, { EFF_RUNS: true, EFF_BITS: true }, { LAYOUTS: true, NUMBERED: true, COUNTS: true, VOLRULE: true },
    { SONG_SET: true, EVENTS: true, VOLUME: true, EFF_RUNS: true }, { SELFSTATE: true, LOOPREGS: true, EFF_BITS: true }]) {
    cases.push(['compact.asm', Object.assign({ GAME: true, ORIGIN: 33333, WORK: 0xd000, EFFECTS: true }, d)]);
  }
  cases.push(['unpack.asm', { ORIGIN: 40000, PACKED: 39000, DEST: 24576, GO: 24576 }]);
  // Line 1 of a one-block .tap (mixed-player-spec.md 10.2): addressed from BC, packed or copied, with and without the song apart.
  cases.push(['unpack.asm', { ORIGIN: 23760, FROM_BC: true, DEST: 32768, GO: 32768 }],
    ['unpack.asm', { ORIGIN: 23760, FROM_BC: true, DEST: 32768, GO: 32768, PACKED2: 1234, DEST2: 50000 }],
    ['unpack.asm', { ORIGIN: 23760, FROM_BC: true, DEST: 32768, GO: 32768, COPY: 4321 }],
    ['unpack.asm', { ORIGIN: 23760, FROM_BC: true, DEST: 32768, GO: 32768, COPY: 4321, DEST2: 50000, COPY2: 999 }]);
  // The song bar of the listening tape (EXP-015): on its own, and called from each program loop.
  cases.push(['bar.asm', {}], ['bar.asm', { ORIGIN: 41234, FRAMES: 1234, COL_ADD: 174, SEC_ADD: 64, SEC_CMP: 3125, TOTAL_SECS: 25, DIGITS2: true }],
    // played once, under 10 seconds: one digit, no loop's part
    ['bar.asm', { ORIGIN: 41234, FRAMES: 300, COL_ADD: 174, SEC_ADD: 47, SEC_CMP: 2351, TOTAL_SECS: 6 }],
    // looping to a point after the start (a column that is odd, and one that starts a screen byte)
    ['bar.asm', { ORIGIN: 41234, FRAMES: 2299, COL_ADD: 174, SEC_ADD: 47, SEC_CMP: 2351, SEC_START: 1175, LOOP_COL: 23, LOOP_CCLOCK: 1500, TOTAL_SECS: 46, LOOP_SECS: 40, LOOP_SCLOCK: 900, LOOPS: true, DIGITS2: true }],
    ['bar.asm', { ORIGIN: 41234, FRAMES: 30001, COL_ADD: 174, SEC_ADD: 64, SEC_CMP: 3125, SEC_START: 1562, LOOP_COL: 167, LOOP_CCLOCK: 7, TOTAL_SECS: 614, LOOP_SECS: 2, LOOP_SCLOCK: 3000, LOOPS: true, DIGITS2: true, DIGITS3: true, DIGITS4: true }],
    ['bar.asm', { ORIGIN: 41234, FRAMES: 2299, COL_ADD: 174, SEC_ADD: 47, SEC_CMP: 2351, SEC_START: 1175, LOOP_COL: 31, LOOP_CCLOCK: 1500, TOTAL_SECS: 46, LOOP_SECS: 40, LOOP_SCLOCK: 900, LOOPS: true, CLEAR_WHOLE: true, DIGITS2: true }],
    ['bar.asm', { ORIGIN: 41234, FRAMES: 4334, COL_ADD: 174, SEC_ADD: 47, SEC_CMP: 2351, SEC_START: 1175, TOTAL_SECS: 87, LOOPS: true, CLEAR_WHOLE: true, DIGITS2: true, DIGITS3: true }],
    ['compact.asm', { BAR: 41234 }], ['stream.asm', { BAR: 41234 }], ['stream.asm', { BAR: 41234, NO_BANKS: true }]);
  // The mixed player (mixed-player-spec.md 6 and 13): each set of parts, Small and Quick, at two depths and two places.
  for (const d of [{}, { LOOPS: true }, { NOTES: true }, { LOOPS: true, NOTES: true }, { NOTES: true, TABLE12: true }, { LOOPS: true, NOTES: true, TABLE12: true },
    { LOOPS: true, NOTES: true, FORM6: true }, { NOTES: true, TABLE12: true, FORM6: true, VOLITEM: true }, { VOLITEM: true }, { LOOPS: true, PROG: true },
    { LOOPS: true, NOTES: true, FORM6: true, VOLITEM: true, PROG: true, BAR: 41234 }, { NOTES: true, TABLE12: true, PROG: true, SONG_AT: 50000, BAR: 41234 },
    // the game build's parts (spec 6.1, 7 and 8): events, the music volume and fade, the song address
    { EVENTS: true }, { VOLUME: true, VOLITEM: true }, { LOOPS: true, NOTES: true, SONG_ADDR: true }, { LOOPS: true, NOTES: true, TABLE12: true, SONG_ADDR: true },
    { LOOPS: true, NOTES: true, TABLE12: true, FORM6: true, VOLITEM: true, EVENTS: true, VOLUME: true, SONG_ADDR: true }, { SONG_ADDR: true }, { LOOPS: true, SONG_ADDR: true, EVENTS: true }]
    .flatMap((x) => [x, Object.assign({ QUICK: true }, x)])) {
    cases.push(['mixed.asm', Object.assign({ DEPTHA: 1, DEPTHB: 0, DEPTHC: 3, DEPTHS: 1 }, d)], ['mixed.asm', Object.assign({ ORIGIN: 33333, WORK: 0xd0e7, DEPTHA: 8, DEPTHB: 8, DEPTHC: 8, DEPTHS: 8 }, d)]);
  }
  // The mixed player's banked songs (mixed-player-spec.md 9), the program build, Small only: looping or not, with the
  // note part and form 6, with the song bar; and the bank loader with the 128K check (9.9), plain and packed.
  for (const d of [{ BANKS: 3 }, { LOOPS: true, BANKS: 5 }, { LOOPS: true, NOTES: true, TABLE12: true, FORM6: true, VOLITEM: true, BANKS: 2 },
    { NOTES: true, BANKS: 1, BAR: 41234 }]) {
    const x = Object.assign({ PROG: true }, d);
    cases.push(['mixed.asm', Object.assign({ DEPTHA: 1, DEPTHB: 0, DEPTHC: 3, DEPTHS: 1 }, x)], ['mixed.asm', Object.assign({ ORIGIN: 33333, WORK: 0xd0e7, DEPTHA: 8, DEPTHB: 8, DEPTHC: 8, DEPTHS: 8 }, x)]);
  }
  cases.push(['banks.asm', { CHECK128: true }], ['banks.asm', { CHECK128: true, PACKED: true, ORIGIN: 24000, PLAYER: 24576 }]);
  // The mixed player's effect build (mixed-player-spec.md 12), Small only: the lists as runs, as two bits a frame, or one
  // channel; with and without hiss; with the other parts.
  for (const d of [{ LISTLEN: 10, LISTLOOP: 4 }, { LOOPS: true, HISS: true, DEPTHH: 1, LISTLEN: 10, LISTLOOP: 0 },
    { LISTBITS: true, LISTLEN: 7, LISTLOOP: 9, LISTFRAMES: 25, HISS: true, DEPTHH: 0 }, { LISTLEN: 0, EFFCH: 2, LOOPS: true },
    { LOOPS: true, NOTES: true, TABLE12: true, FORM6: true, VOLITEM: true, EVENTS: true, VOLUME: true, SONG_ADDR: true, HISS: true, DEPTHH: 2, LISTLEN: 10, LISTLOOP: 2 },
    { NOTES: true, VOLUME: true, VOLITEM: true, LISTBITS: true, LISTLEN: 3, LISTLOOP: 0, LISTFRAMES: 12 },
    // note forms in the bank (12.1), with form 6 and with an effect of changeable pitch
    { LOOPS: true, NOTES: true, EFFNOTES: true, LISTLEN: 10, LISTLOOP: 4 }, { NOTES: true, TABLE12: true, FORM6: true, EFFNOTES: true, HISS: true, DEPTHH: 1, LISTLEN: 0, EFFCH: 1 },
    { LOOPS: true, NOTES: true, TABLE12: true, EFFNOTES: true, EFFPITCH: true, LISTLEN: 10, LISTLOOP: 2 },
    { LOOPS: true, NOTES: true, FORM6: true, VOLITEM: true, EVENTS: true, VOLUME: true, SONG_ADDR: true, EFFNOTES: true, EFFPITCH: true, HISS: true, DEPTHH: 0, LISTBITS: true, LISTLEN: 7, LISTLOOP: 9, LISTFRAMES: 25 }]) {
    const fx = Object.assign({ EFFECTS: true, EFFN: 3, BANKLEN: 40, DEPTHE: 1 }, d);
    cases.push(['mixed.asm', Object.assign({ DEPTHA: 1, DEPTHB: 0, DEPTHC: 3, DEPTHS: 1 }, fx)], ['mixed.asm', Object.assign({ ORIGIN: 33333, WORK: 0xd0e7, DEPTHA: 8, DEPTHB: 8, DEPTHC: 8, DEPTHS: 8 }, fx, { DEPTHE: 2 })]);
  }
  // The bank build's stub (15.6), with each part the player may have, sound effects included.
  for (const d of [{}, { EVENTS: true, VOLUME: true, SONG_ADDR: true, SONG: 50000 }, { SONG_ADDR: true, SONG_SET: true },
    { SONG_ADDR: true, EFFECTS: true }, { EVENTS: true, VOLUME: true, SONG_ADDR: true, SONG_SET: true, EFFECTS: true }]) {
    cases.push(['bank-stub.asm', Object.assign({ ORIGIN: 32768, PLAYER: 49152, BANK: 4, BACK: 16 }, d)]);
  }
  const keyOf = (file) => SOURCES.find((s) => s.file === file).key;
  for (const [file, d] of cases) {
    const want = assemble(head(d) + fs.readFileSync(path.join(DIR, file), 'utf8'), { includeDir: DIR }).bytes;
    const got = z.assemble(src[keyOf(file)], { defines: d }).bytes;
    if (Buffer.compare(Buffer.from(want), Buffer.from(got)) !== 0) throw new Error(file + ' ' + JSON.stringify(d) + ': the app assembler differs from sjasmplus');
  }
  return cases.length;
}
// Every switch each source names (the player trimmed to the song, M5.9).
const COMPACT_SWITCHES = ['NO_GLIDE', 'NO_LINE', 'NO_STEP', 'NO_ONOFF', 'NO_ENVSLIDE', 'NO_SLIDE', 'NO_SPEED', 'NO_LINESTEP', 'NO_ONOFFENV', 'NO_FX',
  'NO_NOISE', 'NO_ENV', 'NO_OFFSETS', 'NO_ORN', 'NO_LINE4', 'NO_LINE2', 'NO_VOLSLIDE', 'NO_CHVOL', 'NO_SPACING', 'NO_NOTEOFF', 'NO_EVSKIP', 'NO_EITEMS'];
const STREAM_SWITCHES = ['NO_REPEAT', 'NO_BANKS', 'NO_EVSKIP', 'SONG_ADDR'];
// The parts XAY 1.5 adds, each only for a song that uses it (compact-player-spec.md 15).
const COMPACT_ITEMS = ['ITEM_SOUNDN', 'ITEM_ORNN', 'ITEM_CONT', 'ITEM_SHIFT', 'ITEM_LANES', 'ITEM_MOVES', 'NOISEORD', 'VOLRULE', 'NUMBERED', 'COUNTS', 'LOOPREGS', 'SELFSTATE', 'SONG_ADDR'];

function main() {
  const check = process.argv.includes('--check');
  const found = (assemblerVersion() || '').match(/SjASMPlus[^\n]*?v(\d+\.\d+\.\d+)/i);
  const version = found ? 'sjasmplus ' + found[1] : '';
  if (!version) {
    console.error('sjasmplus is not installed: put it in tools/sjasmplus/, name it in SJASMPLUS, or put it on the path.');
    process.exit(1);
  }
  const manifest = { players: [] };
  let differs = 0;
  for (const p of PLAYERS) {
    if (!fs.existsSync(path.join(DIR, p.source))) continue;
    const { text, size, origin } = build(p, version);
    const file = path.join(DIR, p.out);
    if (check) {
      const old = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n') : '';
      if (old !== text) { console.error(p.out + ' differs from a fresh assembly of ' + p.source); differs++; }
    } else {
      fs.writeFileSync(file, text);
      console.log(`${p.out}: ${size} bytes at ${origin}`);
    }
    manifest.players.push({ name: p.name, licence: '0BSD', sources: [p.source], binary: p.out, spec: p.spec, origin, size });
  }
  {
    const { text, sizes } = buildGame(version);
    const file = path.join(DIR, 'game-bin.js');
    if (check) {
      const old = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n') : '';
      if (old !== text) { console.error('game-bin.js differs from a fresh assembly'); differs++; }
    } else {
      fs.writeFileSync(file, text);
      console.log('game-bin.js: ' + Object.entries(sizes).map(([k, v]) => k + ' ' + v + ' bytes').join(', '));
    }
    const asmText = buildGameAsm(version, text);
    const asmFile = path.join(DIR, 'game-asm.js');
    if (check) {
      const old = fs.existsSync(asmFile) ? fs.readFileSync(asmFile, 'utf8').replace(/\r\n/g, '\n') : '';
      if (old !== asmText) { console.error('game-asm.js differs from a fresh conversion'); differs++; }
    } else {
      fs.writeFileSync(asmFile, asmText);
      console.log('game-asm.js: the .asm text of each, assembled and checked');
    }
    for (const g of GAME) {
      manifest.players.push({ name: g.key.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()) + '-game', licence: '0BSD', sources: [g.source],
        binary: 'game-bin.js', spec: g.source === 'stream.asm' ? 'stream-player-spec.md' : 'compact-player-spec.md', origin: GAME_ORIGIN, size: sizes[g.key] });
    }
  }
  {
    const text = buildSources(version);
    const n = checkAppAssembler(text);
    const file = path.join(DIR, 'sources.js');
    if (check) {
      const old = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n') : '';
      if (old !== text) { console.error('sources.js differs from the sources'); differs++; }
    } else {
      fs.writeFileSync(file, text);
      console.log('sources.js: the players\' sources for the app assembler, which gives sjasmplus\'s bytes on ' + n + ' builds');
    }
  }
  const manifestText = JSON.stringify(manifest, null, 2) + '\n';
  const mfile = path.join(DIR, 'players.json');
  if (check) {
    const old = fs.existsSync(mfile) ? fs.readFileSync(mfile, 'utf8').replace(/\r\n/g, '\n') : '';
    if (old !== manifestText) { console.error('players.json differs'); differs++; }
    if (differs) process.exit(1);
    console.log('players match their sources');
  } else fs.writeFileSync(mfile, manifestText);
}

if (require.main === module) main();
module.exports = { PLAYERS, build, GAME, GAME_PLAYERS, PARTS, buildGame, buildGameAsm, mergeLines, place, RENAME, buildSources,
  COMPACT_SWITCHES, STREAM_SWITCHES, COMPACT_ITEMS, sourceText };
