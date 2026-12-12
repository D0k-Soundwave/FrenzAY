// SPDX-License-Identifier: GPL-3.0-or-later
// Writes the tape files' hand-check pack (FMT-028, tape-files-spec.md 2):
// one short tune, the first starter tune, made for the 128K, saved as .tap
// and .tzx, with a one-page list of what to try on each machine.
//   node scripts/make-tape-check.js <folder>
// The folder is made if it is missing; nothing is committed.
// Development tool only: it uses the test harness (tests/helpers).
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { load } = require('../tests/helpers/harness.js');

['src/ui/simple-model.js', 'src/ui/roll-model.js', 'src/ui/write-tools-model.js', 'src/ui/drum-model.js', 'src/ui/chord-model.js',
  'src/presets/part-sounds.js', 'src/presets/sound-library.js', 'src/ui/sounds-model.js', 'src/presets/beats.js', 'src/presets/chord-sets.js',
  'src/presets/styles.js', 'src/presets/songs.js', 'src/ui/start-model.js', 'src/presets/starter-tunes.js'].forEach((f) => load(f));
const { loadApp } = require('./app-loader.js');
const App = loadApp(['formats', 'export']);
const F = App.formats;

// How long the tape plays at standard speed, in seconds: the published
// standard-speed timing of a TZX block ID 10 (in T-states of the
// 3,500,000 Hz clock): pilot pulses of 2168 (8063 before a header, 3223
// before data), syncs of 667 and 735, two pulses a bit of 855 (0) or 1710
// (1), then the pause after the block. For the list only.
function tapeSeconds(blocks) {
  let t = 0;
  for (const b of blocks) {
    t += (b[0] < 128 ? 8063 : 3223) * 2168 + 667 + 735;
    for (const v of b) for (let bit = 7; bit >= 0; bit--) t += 2 * ((v >> bit) & 1 ? 1710 : 855);
    t += 3500000 * F.TAPE.PAUSE_MS / 1000;
  }
  return t / 3500000;
}

function main() {
  const out = process.argv[2];
  if (!out) throw new Error('Give the folder to write to.');
  fs.mkdirSync(out, { recursive: true });
  const def = App.presets.starterTunes.list[0];
  const song = App.ui.startModel.buildStarterTune(def);
  const base = 'tape-check';
  const r = F.exportTap(song, { target: 'ZX128', name: base });
  if (!r.ok) throw new Error(r.error);
  const tap = r.bytes;
  const files = [
    [base + '.tap', tap],
    [base + '.tzx', F.tzxFromTap(tap)]
  ];
  for (const [name, bytes] of files) fs.writeFileSync(path.join(out, name), bytes);
  const blocks = F.tapeBlocks(tap);
  const sizes = files.map(([name, bytes]) => '  ' + name.padEnd(16) + String(bytes.length).padStart(9) + ' bytes').join('\r\n');
  const text = [
    'Tape files hand check (FMT-028), made ' + new Date().toISOString().slice(0, 10),
    '',
    'The tune: the first starter tune (' + def.id + ', ' + def.key + ', ' + def.tempo + ' bpm), for the ZX Spectrum 128K.',
    'Both files are the same tape: ' + blocks.length + ' blocks of ' + blocks.map((b) => b.length).join(', ') + ' bytes (flag, data, checksum);',
    'about ' + Math.round(tapeSeconds(blocks)) + ' seconds of tape at standard speed. Loaded, it starts by itself and plays the tune.',
    '',
    'Files:',
    sizes,
    '',
    '  .tap    the tape as the app has always saved it (the reference)',
    '  .tzx    the same blocks as standard-speed blocks, 1 second after each',
    '',
    'For each machine, load each file in turn and note: loads (yes / no), plays (yes / no),',
    'how long it takes, and anything the machine says about the file.',
    '',
    'ZX Spectrum Next (the machine)',
    '  1. Copy both files to the memory card.',
    '  2. Open the .tap from the Browser in 128K mode and let it load: the reference.',
    '  3. Open the .tzx from the Browser. The Next plays a .tzx through its Pi Zero',
    '     accelerator, as a real tape signal, so it loads at tape speed. Note whether it',
    '     offers to open it at all, and whether it loads and plays.',
    '',
    'MiSTer, ZX Spectrum Next core',
    '  1. Copy both files to the core\'s folder on the card.',
    '  2. Load each as on the Next above, 128K mode. Note which load and play.',
    '',
    'MiSTer, ZX Spectrum core',
    '  1. Copy both files to the core\'s folder on the card.',
    '  2. Load each through the core\'s tape menu, 128K model; start the tape if the',
    '     core asks. Note which load and play, and how long each takes.',
    '',
    'Emulator (Spectaculator)',
    '  1. Set the 128K model. Open each file as a tape (File, Open, or drop it).',
    '  2. Try once with fast loading on and once with it off (real speed), and note',
    '     which load and play each way.',
    '',
    'What it settles: whether the .tzx loads and plays wherever the .tap does.',
    ''
  ].join('\r\n');
  fs.writeFileSync(path.join(out, 'what-to-try.txt'), text);
  console.log(sizes);
}

try { main(); } catch (e) { console.error(e.message); process.exit(1); }
