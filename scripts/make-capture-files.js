// SPDX-License-Identifier: GPL-3.0-or-later
// Writes the files a capture session needs, into the folder capture-out/
// (which is not kept in the repository: it is made from the app's code and
// would go stale).
//
//   node scripts/make-capture-files.js
//
// For each fixture song:
//   <name>.pt3        the song exported to PT3: play this in the reference player
//   <name>.ours.psg   what the app plays for that PT3 file, as a register stream
//   <name>.ours.ym    the same as a YM file, as the app writes it: to check that a
//                     reference player can open what the app saves
//   <name>.ours.vgm   the same as a VGM file, for a player that reads VGM
//   <name>.ours.wav   the same as sound, to listen to
// For each real PT3 test song:
//   <name>.ours.psg   what the app plays for it
// One probe file, for a question a recording can settle:
//   spacing-carry-probe.pt3          see spacingCarryProbe below
//   spacing-carry-probe.ours.psg     what the app plays for it (spacing carries over)
//   spacing-carry-probe.if-reset.psg what it would play if spacing went back to 1
// Twelve probe files that measure a player's tables (scripts/pt3-probes.js):
//   notes-t<n>-old.pt3, notes-t<n>-new.pt3, notes-t1.pt3   all 96 notes of a note table
//   volume-old.pt3, volume-new.pt3                         every volume pair
//   notes-t1-old.pt3, notes-t0-v34.pt3, volume-v35.pt3     the same, at the versions where the tables may change
//   each with <name>.ours.psg, what the app plays for it
// When they are recorded, node scripts/read-pt3-probes.js prints the tables.
// And capture-list.txt: for each file, how many frames to record.
//
// Recordings (<name>.ref.psg) and anything else in the folder are left alone.
//
// Then: record the reference player's register stream for each .pt3 as
// <name>.reference.psg and compare with
//   node scripts/compare-psg.js capture-out/<name>.ours.psg capture-out/<name>.reference.psg
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { loadApp, ROOT } = require('./app-loader.js');
const { PROBES, noteProbe, volumeProbe, FRAMES_PER_NOTE, VOLUME_STEPS } = require('./pt3-probes.js');

const OUT = path.join(ROOT, 'capture-out');
const FIXTURES = path.join(ROOT, 'tests', 'golden', 'fixtures');
const REAL = path.join(ROOT, 'tests', 'golden', 'pt3');

// Does a channel keep its line spacing from one pattern to the next (PT3
// specification section 17.1, reading 15)? Two patterns of 8 lines. Channel A
// plays one long note in each, so the pattern change can be seen. Channel C:
//   pattern 0: sets a spacing of 2, then four notes (lines 0, 2, 4, 6)
//   pattern 1: eight notes and NO spacing command
// If the spacing carries over, pattern 1 plays its first four notes on lines
// 0, 2, 4, 6. If it goes back to 1, it plays all eight, one a line. If it is
// forgotten altogether, it plays the first and then nothing.
// The app's writer always sets the spacing, so the file is written whole and
// the two bytes are then taken out of pattern 1, channel C.
function spacingCarryProbe(formats, base) {
  const song = JSON.parse(JSON.stringify(base));
  song.title = 'Probe: spacing carry';
  const line = (cells) => { const out = new Array(8).fill(null); for (const [r, c] of cells) out[r] = c; return out; };
  song.positions = [0, 1];
  song.loopPosition = 0;
  song.patterns = [
    { rows: 8, channels: [
      line([[0, { note: 48, sample: 0, volume: 12 }]]),
      line([]),
      line([[0, { note: 60, sample: 1, volume: 15 }], [2, { note: 62 }], [4, { note: 64 }], [6, { note: 65 }]]),
    ] },
    { rows: 8, channels: [
      line([[0, { note: 50 }]]),
      line([]),
      [72, 74, 76, 77, 79, 81, 83, 84].map((note) => ({ note })),
    ] },
  ];
  const whole = formats.writePT3(song);
  const word = (b, at) => b[at] | (b[at + 1] << 8);
  const table = word(whole, 0x67);
  const where = word(whole, table + 6 + 4);                  // pattern 1, channel C
  if (whole[where] !== 0xb1 || whole[where + 1] !== 1) throw new Error('the probe is not laid out as expected');
  const bytes = Uint8Array.from([...whole.slice(0, where), ...whole.slice(where + 2)]);
  const move = (at) => { const v = word(bytes, at); if (v > where) { bytes[at] = (v - 2) & 0xff; bytes[at + 1] = (v - 2) >> 8; } };
  for (let i = 0; i < 6; i++) move(table + i * 2);
  for (let i = 0; i < 32; i++) move(0x69 + i * 2);
  for (let i = 0; i < 16; i++) move(0xa9 + i * 2);
  return { bytes, whole };
}

function main() {
  const { core, formats } = loadApp(['formats']);
  fs.mkdirSync(OUT, { recursive: true });
  const list = ['file\tframes to record\tloop\tnotes'];

  const sequenceToPsg = (song, name, note) => {
    const played = core.sequenceSong(song);
    fs.writeFileSync(path.join(OUT, name + '.ours.psg'), formats.writePSG(played.frames));
    const loop = played.loop.carried ? (played.loop.settles ? 'carries over, settles' : 'carries over, does NOT settle') : 'clean';
    list.push(`${name}.pt3\t${played.frames.length}\t${loop}\t${note}`);
    return played;
  };

  for (const f of fs.readdirSync(FIXTURES).filter((x) => x.endsWith('.song.json')).sort()) {
    const name = f.replace('.song.json', '');
    const song = JSON.parse(fs.readFileSync(path.join(FIXTURES, f), 'utf8'));
    const out = formats.exportPT3(song);
    if (!out.ok) { console.error(`${name}: ${out.error}`); process.exitCode = 1; continue; }
    fs.writeFileSync(path.join(OUT, name + '.pt3'), out.bytes);
    // What the app plays for the PT3 file itself. The fixtures are in PT3
    // tuning, so this is also what it plays for the fixture's own JSON.
    const asPt3 = formats.parsePT3(out.bytes);
    const note = out.tuning ? `fixture; table ${out.tuning.table}, notes ${out.tuning.shift >= 0 ? '+' : ''}${out.tuning.shift} semitones` : 'fixture; note table 1, notes as written';
    const played = sequenceToPsg(asPt3, name, note);
    const pass = played.loop.carried ? played.frames.slice(0, played.loopFrame) : played.frames;
    fs.writeFileSync(path.join(OUT, name + '.ours.ym'), formats.writeYM(pass, {
      clock: asPt3.target.clock, rate: asPt3.target.rate, title: asPt3.title, author: asPt3.author,
    }));
    // Exact sound (ENG-011): the .vgm and the .wav are at the machine's real
    // frame rate. A .vgm's waits carry it; its header, like the .ym's above,
    // has room only for a whole number.
    fs.writeFileSync(path.join(OUT, name + '.ours.vgm'), formats.writeVGM(pass, {
      clock: asPt3.target.clock, rate: core.rateOf(asPt3), title: asPt3.title, author: asPt3.author,
    }));
    fs.writeFileSync(path.join(OUT, name + '.ours.wav'), formats.writeWAV(pass, core.soundOf(asPt3)));
    console.log(`${name}: ${out.bytes.length} bytes of PT3`);
  }

  {
    const name = 'spacing-carry-probe';
    const base = JSON.parse(fs.readFileSync(path.join(FIXTURES, 'tones.song.json'), 'utf8'));
    const probe = spacingCarryProbe(formats, base);
    fs.writeFileSync(path.join(OUT, name + '.pt3'), probe.bytes);
    sequenceToPsg(formats.parsePT3(probe.bytes), name,
      'probe, reading 15. Channel C in the second half (frames 48 to 95): ' +
      'matches .ours.psg = spacing carries over (4 notes, one every 12 frames); ' +
      'matches .if-reset.psg = spacing goes back to 1 (8 notes, one every 6 frames); ' +
      'one note at frame 48 then nothing = spacing forgotten');
    fs.writeFileSync(path.join(OUT, name + '.if-reset.psg'), formats.writePSG(core.sequenceSong(formats.parsePT3(probe.whole)).frames));
    console.log(`${name}: ${probe.bytes.length} bytes of PT3`);
  }

  {
    const base = JSON.parse(fs.readFileSync(path.join(FIXTURES, 'tones.song.json'), 'utf8'));
    for (const probe of PROBES) {
      const bytes = probe.kind === 'notes' ? noteProbe(formats, base, probe.table, probe.version) : volumeProbe(formats, base, probe.version);
      fs.writeFileSync(path.join(OUT, probe.name + '.pt3'), bytes);
      const note = probe.kind === 'notes'
        ? `probe: note table ${probe.table}, header version 3.${probe.version}. All 96 notes, lowest first, on channel A, ` +
          `${FRAMES_PER_NOTE} frames each: note n is tone A on frames ${FRAMES_PER_NOTE}n to ${FRAMES_PER_NOTE}n+${FRAMES_PER_NOTE - 1}. ` +
          'Read with scripts/read-pt3-probes.js'
        : `probe: volume table, header version 3.${probe.version}. On frame f channel A has channel volume 1 + f div ${VOLUME_STEPS} ` +
          `and line volume f mod ${VOLUME_STEPS}; volume A is the table entry. Channel B has channel volume 15 - f div ${VOLUME_STEPS}. ` +
          'Read with scripts/read-pt3-probes.js';
      sequenceToPsg(formats.parsePT3(bytes), probe.name, note);
      console.log(`${probe.name}: ${bytes.length} bytes of PT3`);
    }
  }

  for (const f of fs.readdirSync(REAL).filter((x) => x.endsWith('.pt3')).sort()) {
    const name = f.replace('.pt3', '');
    const read = formats.importPT3(fs.readFileSync(path.join(REAL, f)));
    if (!read.ok) { console.error(`${name}: ${read.error}`); process.exitCode = 1; continue; }
    fs.copyFileSync(path.join(REAL, f), path.join(OUT, f));
    const set = read.report.noteTableSet === 'both' ? '' : `, ${read.report.noteTableSet === 'old' ? 'older' : 'newer'} set`;
    const note = `real song; version 3.${read.report.version}, note table ${read.report.noteTable}${set}`;
    sequenceToPsg(read.song, name, note);
    console.log(`${name}: copied`);
  }

  fs.writeFileSync(path.join(OUT, 'capture-list.txt'), list.join('\n') + '\n');
  console.log(`\nWrote ${fs.readdirSync(OUT).length} files to ${OUT}`);
}

main();
