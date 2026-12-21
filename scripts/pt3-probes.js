// SPDX-License-Identifier: GPL-3.0-or-later
// Probe songs for measuring a PT3 player's tables, and the readers that turn
// a recording of each back into a table. A PT3 file does not hold its tone
// periods or its volume scaling: it names a note table and a version, and
// the player supplies the numbers. So the only way to learn a player's
// tables without reading its code is to play it a song that asks for every
// entry in a known order and read the chip registers it writes.
//
// Note probe: all 96 notes, lowest first, on channel A, one a line, with a
// plain sample (tone on, full volume, no pitch offset), no ornament and no
// slide. Note n sounds on frames n x FRAMES_PER_NOTE onwards, so its tone
// period is the tone A registers on those frames.
//
// Volume probe: a sample of 16 lines whose volumes are 0, 1, ... 15, and 15
// lines, each a new note at the next channel volume, 16 frames a line. So on
// frame f channel A has channel volume 1 + floor(f / 16) and line volume
// f mod 16, and the volume A register is the table entry for that pair.
// Channel B plays the same with the channel volumes in the opposite order,
// as a check on the reading. A PT3 file cannot ask for channel volume 0
// (that byte means "note off"), so that row of the table cannot be probed.
//
//   noteProbe(formats, base, table, version)   -> the PT3 file's bytes
//   volumeProbe(formats, base, version)        -> the PT3 file's bytes
//   readNoteProbe(frames)    -> { periods: [96], problems: [text] }
//   readVolumeProbe(frames)  -> { table: [16 rows of 16; row 0 is null], problems: [text] }
//   PROBES: the files a capture session needs
//
// base is any song in PT3 note table 1 (a fixture): its target and tuning
// are used so the notes are written exactly as given. frames are register
// frames as importPSG gives them.
'use strict';

const NOTES = 96;
const FRAMES_PER_NOTE = 4;
const NOTE_ROWS = 48;                 // two patterns of 48 lines
const FIRST_NOTE = 24;                // the model's number for PT3 note 0
const VOLUME_STEPS = 16;              // lines in the volume probe's sample, and frames per line
const CHANNEL_VOLUMES = 15;           // 1 to 15

// The files for tests T1 (note tables) and T2 (volume tables) of the PT3
// specification: name, kind, table number, version digit. The first nine
// measure the tables; the last three find where they change: table 1 under
// an old header, table 0 at 3.4 and the volume table at 3.5.
const PROBES = [
  { name: 'notes-t0-old', kind: 'notes', table: 0, version: 3 },
  { name: 'notes-t2-old', kind: 'notes', table: 2, version: 3 },
  { name: 'notes-t3-old', kind: 'notes', table: 3, version: 3 },
  { name: 'notes-t0-new', kind: 'notes', table: 0, version: 6 },
  { name: 'notes-t1', kind: 'notes', table: 1, version: 6 },
  { name: 'notes-t2-new', kind: 'notes', table: 2, version: 6 },
  { name: 'notes-t3-new', kind: 'notes', table: 3, version: 6 },
  { name: 'volume-old', kind: 'volume', table: 1, version: 4 },
  { name: 'volume-new', kind: 'volume', table: 1, version: 6 },
  { name: 'notes-t1-old', kind: 'notes', table: 1, version: 3 },
  { name: 'notes-t0-v34', kind: 'notes', table: 0, version: 4 },
  { name: 'volume-v35', kind: 'volume', table: 1, version: 5 },
];

const PLAIN_LINE = { tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 };

function emptySong(base, title) {
  const song = JSON.parse(JSON.stringify(base));
  song.title = title;
  song.author = 'Test probe';
  song.loopPosition = 0;
  song.ornaments = [{ name: '', loop: 0, steps: [0] }];
  return song;
}

// The app writes version 6 and the table its tuning names. The table number
// and the version digit are single bytes in the header, set here.
function stamp(bytes, table, version) {
  const out = Uint8Array.from(bytes);
  out[0x0d] = 0x30 + version;
  out[0x63] = table;
  return out;
}

function noteProbe(formats, base, table, version) {
  const song = emptySong(base, `Probe: notes, table ${table}, 3.${version}`);
  song.speed = FRAMES_PER_NOTE;
  song.samples = [{ name: 'plain', loop: 0, frames: [PLAIN_LINE] }];
  song.positions = [0, 1];
  song.patterns = [0, 1].map((p) => ({
    rows: NOTE_ROWS,
    channels: global.App.core.songChips.cellsFrom([
      Array.from({ length: NOTE_ROWS }, (_, r) => {
        const cell = { note: FIRST_NOTE + p * NOTE_ROWS + r };
        if (p === 0 && r === 0) { cell.sample = 0; cell.volume = 15; }
        return cell;
      }),
      new Array(NOTE_ROWS).fill(null),
      new Array(NOTE_ROWS).fill(null),
    ]),
  }));
  global.App.core.storeInstruments(song);
  return stamp(formats.writePT3(song), table, version);
}

function volumeProbe(formats, base, version) {
  const song = emptySong(base, `Probe: volume, 3.${version}`);
  song.speed = VOLUME_STEPS;
  song.samples = [{
    name: 'steps', loop: VOLUME_STEPS - 1,
    frames: Array.from({ length: VOLUME_STEPS }, (_, v) => ({ ...PLAIN_LINE, volume: v })),
  }];
  song.positions = [0];
  const line = (note, volumeAt) => Array.from({ length: CHANNEL_VOLUMES }, (_, r) => {
    const cell = { note, volume: volumeAt(r) };
    if (r === 0) cell.sample = 0;
    return cell;
  });
  song.patterns = [{
    rows: CHANNEL_VOLUMES,
    channels: global.App.core.songChips.cellsFrom([
      line(FIRST_NOTE + 36, (r) => r + 1),                    // channel volume 1, 2, ... 15
      line(FIRST_NOTE + 48, (r) => CHANNEL_VOLUMES - r),      // 15, 14, ... 1
      new Array(CHANNEL_VOLUMES).fill(null),
    ]),
  }];
  global.App.core.storeInstruments(song);
  return stamp(formats.writePT3(song), 1, version);
}

const toneA = (frame) => frame[0] | (frame[1] << 8);

function readNoteProbe(frames) {
  const problems = [];
  const periods = [];
  const wanted = NOTES * FRAMES_PER_NOTE;
  if (frames.length < wanted) problems.push(`The recording has ${frames.length} frames; ${wanted} are needed.`);
  for (let n = 0; n < NOTES; n++) {
    const from = n * FRAMES_PER_NOTE;
    if (from >= frames.length) { periods.push(null); continue; }
    const value = toneA(frames[from]);
    periods.push(value);
    for (let i = from; i < from + FRAMES_PER_NOTE && i < frames.length; i++) {
      if (toneA(frames[i]) !== value) {
        problems.push(`Note ${n}: the tone period is not steady (frame ${from} has ${value}, frame ${i} has ${toneA(frames[i])}).`);
        break;
      }
      if (frames[i][8] !== 15) {
        problems.push(`Note ${n}: channel A's volume is ${frames[i][8]} on frame ${i}, not 15. The recording may not be of a note probe.`);
        break;
      }
    }
  }
  for (let n = 1; n < NOTES; n++) {
    if (periods[n] !== null && periods[n - 1] !== null && periods[n] > periods[n - 1]) {
      problems.push(`Note ${n} has a longer period (${periods[n]}) than note ${n - 1} (${periods[n - 1]}): a table should fall all the way.`);
    }
  }
  return { periods, problems };
}

function readVolumeProbe(frames) {
  const problems = [];
  const table = [null];
  const second = [null];
  for (let v = 1; v <= CHANNEL_VOLUMES; v++) {
    table.push(new Array(VOLUME_STEPS).fill(null));
    second.push(new Array(VOLUME_STEPS).fill(null));
  }
  const wanted = CHANNEL_VOLUMES * VOLUME_STEPS;
  if (frames.length < wanted) problems.push(`The recording has ${frames.length} frames; ${wanted} are needed.`);
  for (let f = 0; f < wanted && f < frames.length; f++) {
    const line = f % VOLUME_STEPS;
    const row = Math.floor(f / VOLUME_STEPS);
    const a = frames[f][8];                 // channel volume row + 1
    const b = frames[f][9];                 // channel volume 15 - row
    if (a > 15 || b > 15) problems.push(`Frame ${f}: a volume register has its "use envelope" bit set.`);
    table[row + 1][line] = a;
    second[CHANNEL_VOLUMES - row][line] = b;
  }
  // Channel B gives every cell a second time, from the other end of the song.
  for (let v = 1; v <= CHANNEL_VOLUMES; v++) {
    for (let line = 0; line < VOLUME_STEPS; line++) {
      const a = table[v][line];
      const b = second[v][line];
      if (a !== null && b !== null && a !== b) {
        problems.push(`Channel volume ${v}, line volume ${line}: channel A gives ${a}, channel B gives ${b}.`);
      }
    }
  }
  return { table, problems };
}

module.exports = { PROBES, NOTES, FRAMES_PER_NOTE, VOLUME_STEPS, CHANNEL_VOLUMES, noteProbe, volumeProbe, readNoteProbe, readVolumeProbe };
