# Golden fixtures

Each fixture is a pair:
- `<name>.song.json`: a song in our data model (docs/02), original work released CC0.
- `<name>.psg`: the expected register stream.

## How expected streams are produced
1. For PT3-compatible fixtures: export the song to PT3, play it with a reference player (e.g. Vortex Tracker / Ay_Emul) and record the register stream to .psg. Review by ear.
2. Commit the .psg. Never regenerate it from our own code to make a failing test pass; investigate the difference instead.

## The fixtures (made in M0.4)

Five small songs, each one pattern of 16 rows for one chip on a 128K, in PT3 tuning (note table 1, as measured from a reference player: PT3 specification section 18), written for this project and released CC0 (each file says so in `meta.licence`). The fields are set out in `docs/02-architecture.md`, "Fields in detail". The files are laid out one row per line so they can be read and compared by eye.

| Name | Covers |
|---|---|
| `tones` | Simple tones on A/B/C, channel volumes, rests |
| `noise-drums` | Noise period changes, tone and noise mixed, noise offsets inside a sample |
| `envelope-bass` | Hardware envelope shapes 8/10/12/14, a restart of the same shape, a new note with no restart, envelope off |
| `ornaments` | Arpeggio ornaments, ornament and sample loop points, an ornament changed during a note |
| `effects` | Tone slides both ways, portamento, on/off, sample and ornament position, envelope slide both ways, speed changes |

`tests/golden/fixtures.test.js` checks that each file has the documented shape and really contains what the table says. It does not use the app's code.

## The recordings (made 15 November 2026)

Each `<name>.psg` is the register stream of a reference player, Ay_Emul 3.0 beta (64-bit, settings as shipped), playing the PT3 file the app exports for that fixture: the file was opened in the program and saved from its playlist with "Convert to", PSG. The files are exactly as the program wrote them. They mark the start of each frame, not the end, and hold one pass of the song: 84 frames for `effects`, 48 for `noise-drums`, 96 for the other three.

`tests/golden/sequencer.golden.test.js` compares each with what the app plays for the fixture, played once: every register of every frame, including the frames on which the envelope shape is written. Because a recording stops at the end of the song, what carries over the loop point is not covered here.

To record again after a fixture changes: `node scripts/make-capture-files.js` writes each fixture as a PT3 file, and what the app plays for it, into `capture-out/`; convert the PT3 in the reference player; `node scripts/compare-psg.js` compares the two. A recording that differs is a finding to look into, not a file to replace.

The fixtures are in PT3 tuning: each names PT3 note table 1 in its `tuning` field, marked as a PT3 table, so the exported PT3 file carries the notes exactly as written. They exist to be compared with a PT3 reference player, so the fixture and the PT3 file made from it must mean the same thing: what the app plays for the fixture's own JSON is, frame for frame, what it plays for the PT3 file (a test checks this). Songs in the app's own tuning, whose notes are moved on export, are covered by the PT3 export tests instead.

Only original or CC0 material may be committed here.
