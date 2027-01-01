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
  { name: 'bank-loader', key: 'banks', source: 'banks.asm', out: 'banks-bin.js', spec: 'mixed-player-spec.md',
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

// The players' sources, for the app's own assembler (src/formats/z80asm.js),
// which assembles each export's player with only what its song uses
// (EXP-011) at the address chosen (EXP-013). Comments and blank lines are
// left out; what is left assembles exactly as the source does (checked
// here against sjasmplus for the standard builds and every switch on its
// own, and in tests/players/assembler.test.js for many more).
const SOURCES = [{ key: 'banks', file: 'banks.asm' },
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
// The players' sources (mixed.asm, banks.asm and the rest, without their
// comments), for the app's own assembler: each export assembles its player
// at the address chosen (docs/specs/mixed-player-spec.md). Written by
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
  cases.push(['unpack.asm', { ORIGIN: 40000, PACKED: 39000, DEST: 24576, GO: 24576 }]);
  // With the loading screen packed (EXP-015): alone, and with the song apart.
  cases.push(['unpack.asm', { ORIGIN: 40000, PACKED: 39000, DEST: 24576, GO: 24576, SCREEN: 40100 }],
    ['unpack.asm', { ORIGIN: 40000, PACKED: 39000, DEST: 24576, GO: 24576, PACKED2: 45000, DEST2: 50000, SCREEN: 40100 }],
    ['unpack.asm', { ORIGIN: 40000, PACKED: 40100, DEST: 16384, GO: 24576, HIDE: true }]);
  // Line 1 of a one-block .tap (mixed-player-spec.md 10.2): addressed from BC, packed or copied, with and without the song apart.
  cases.push(['unpack.asm', { ORIGIN: 23760, FROM_BC: true, DEST: 32768, GO: 32768 }],
    ['unpack.asm', { ORIGIN: 23760, FROM_BC: true, DEST: 32768, GO: 32768, PACKED2: 1234, DEST2: 50000 }],
    ['unpack.asm', { ORIGIN: 23760, FROM_BC: true, DEST: 32768, GO: 32768, SCREEN: 2345 }],
    ['unpack.asm', { ORIGIN: 23760, FROM_BC: true, DEST: 32768, GO: 32768, PACKED2: 1234, DEST2: 50000, SCREEN: 2345 }],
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
    ['bar.asm', { ORIGIN: 41234, FRAMES: 1234, COL_ADD: 174, SEC_ADD: 64, SEC_CMP: 3125, TOTAL_SECS: 20 }]);
  // The one complete player (EXP-044): the game build and the program build, with the song bar and the song apart, at two places.
  for (const d of [{}, { PROG: true }, { PROG: true, BAR: 41234 }, { PROG: true, SONG_AT: 50000, BAR: 41234 }, { SONG_AT: 50000 }]) {
    cases.push(['mixed.asm', d], ['mixed.asm', Object.assign({ ORIGIN: 33333, WORK: 0xd0e7 }, d)], ['mixed.asm', Object.assign({ ORIGIN: 0x6000, WORK: 0xbd00 }, d)]);
  }
  cases.push(['banks.asm', { CHECK128: true }], ['banks.asm', { CHECK128: true, PACKED: true, ORIGIN: 24000, PLAYER: 24576 }]);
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
module.exports = { PLAYERS, build, buildSources, sourceText };
