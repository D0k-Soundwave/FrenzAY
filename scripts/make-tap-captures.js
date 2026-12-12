// SPDX-License-Identifier: GPL-3.0-or-later
// Writes the .tap files and the measurements for reviewing the Spectrum
// export (M5) into capture-out/, which is not committed:
//   node scripts/make-tap-captures.js
//
//   capture-out/*.tap                 five .tap files to load in an emulator
//   capture-out/tap-measurements.txt  for every test song, both machines and
//                                     both forms: the whole size, the data
//                                     size and the longest Play call, measured
//                                     in the test-only Z80 core
// Development tool only: it uses the test harness (tests/helpers).
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { load } = require('../tests/helpers/harness.js');
const z80 = require('../tests/helpers/z80-harness.js');
const { fixture, pt3 } = require('helpers/golden-songs.js');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'capture-out');

const App = load('src/formats/pt3.js');
for (const f of ['src/formats/stream.js', 'src/formats/compact.js', 'src/players/index.js', 'src/players/stream-bin.js',
  'src/players/compact-bin.js', 'src/players/compact-lite-bin.js', 'src/players/banks-bin.js', 'src/formats/spectrum.js', 'src/formats/tap.js']) load(f);
const { exportTap, buildSpectrum } = App.formats;

const FIXTURES = ['tones', 'noise-drums', 'envelope-bass', 'ornaments', 'effects'];
const PT3 = ['enchanted_woods', 'moonlight', 'proper_summer', 'summer', 'timeup', 'under_the_sun'];
const MODEL = { ZX128: '128k', PENTAGON: 'pentagon' };

// Runs a form's code in the Z80 core for the song and its loop twice more,
// and gives the longest Play call.
function longestPlay(sp) {
  const m = z80.createMachine({ model: MODEL[sp.target] });
  m.load(sp.origin, sp.code);
  sp.banks.forEach((b) => m.loadBank(b.bank, 0, b.bytes));
  m.setPaging(0x10);
  m.poke(0x5b5c, 0x10);
  const frames = sp.loop.settles ? sp.frames.length + 2 * (sp.frames.length - sp.loopFrame) : sp.frames.length;
  return z80.playFrames(m, { start: sp.entries.start, play: sp.entries.play, frames }).longest;
}

function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const lines = [
    'Spectrum export measurements, ' + new Date().toISOString().slice(0, 10) + ' (M: measured in the test-only Z80 core,',
    'uncontended T-states; a frame is 70,908 T-states on a 128K and 71,680 on a Pentagon).',
    'Whole size = player + song data (+ banks). Data = song data alone. Kept = the form the exporter keeps.',
    '',
    'song             machine   form     whole   data  longest Play (T)  % of frame  kept  (compact: the full or lite player)',
  ];
  for (const [name, song] of [...FIXTURES.map((n) => [n, fixture(n)]), ...PT3.map((n) => [n, pt3(n)])]) {
    for (const target of ['ZX128', 'PENTAGON']) {
      const kept = buildSpectrum(song, { target }).form;
      for (const form of ['compact', 'stream']) {
        const sp = buildSpectrum(song, { target, form });
        if (sp.form !== form) { lines.push(`${name.padEnd(16)} ${target.padEnd(9)} ${form.padEnd(8)} cannot: ${sp.compactReason}`); continue; }
        const t = longestPlay(sp);
        const player = App.players[sp.playerKey].size;
        const frame = z80.FRAME_T[MODEL[target]];
        lines.push(`${name.padEnd(16)} ${target.padEnd(9)} ${form.padEnd(8)} ${String(sp.bytes).padStart(5)} ${String(sp.bytes - player).padStart(6)}` +
          `  ${String(t).padStart(16)}  ${(100 * t / frame).toFixed(2).padStart(10)}  ${kept === form ? 'yes ' : '    '}  ${sp.player || ''}`);
      }
    }
  }
  lines.push('', `Players: compact ${App.players.compact.size} bytes of code, lite ${App.players.compactLite.size} (working memory: three pages at #BD00, not in the file); ` +
    `stream ${App.players.stream.size} bytes with its working block; bank loader ${App.players.banks.size} bytes.`);

  // Five .tap files: three PT3 songs in the compact form (one for the
  // Pentagon, whose loop does not settle), a short test song in the stream
  // form, and a PT3 song played twice over in the stream form, long enough
  // to fill memory banks.
  const twice = pt3('timeup');
  twice.positions = twice.positions.concat(twice.positions);
  const taps = [
    ['moonlight-128k.tap', pt3('moonlight'), 'ZX128', undefined],
    ['summer-128k.tap', pt3('summer'), 'ZX128', undefined],
    ['proper_summer-pentagon.tap', pt3('proper_summer'), 'PENTAGON', undefined],
    ['effects-128k-stream.tap', fixture('effects'), 'ZX128', undefined],
    ['timeup-twice-128k-banks.tap', twice, 'ZX128', 'stream'],
  ];
  lines.push('', 'The .tap files:');
  for (const [file, song, target, form] of taps) {
    const r = exportTap(song, { target, form, name: file.replace(/-.*$/, '') });
    if (!r.ok) throw new Error(file + ': ' + r.error);
    fs.writeFileSync(path.join(OUT, file), r.bytes);
    lines.push(`  ${file}: ${r.bytes.length} bytes, ${r.form} form${r.spectrum.player ? ' (' + r.spectrum.player + ' player)' : ''}${r.spectrum.banks.length ? ', ' + r.spectrum.banks.length + ' memory banks' : ''}, ` +
      `${target === 'ZX128' ? '128K' : 'Pentagon'} timing`);
  }
  fs.writeFileSync(path.join(OUT, 'tap-measurements.txt'), lines.join('\n') + '\n');
  console.log(lines.join('\n'));
}

main();
