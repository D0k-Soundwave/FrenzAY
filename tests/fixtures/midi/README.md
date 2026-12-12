# MIDI test files

| File | Size | What it is |
|---|---|---|
| `paced-long.mid` | 100,453 bytes | 512 bars at 10 beats a minute, 4/4, five channels (tune, two chord voices, bass, drums on channel 10) |

## How it was made

`node tests/helpers/make-paced-midi.js` (512 bars, 10 beats a minute by default) on 4 December 2026. The notes come from fixed rules in that script, with no randomness, so running it again gives the same bytes. The music is our own and released CC0 1.0, as everything in a user's song is.

## What it is for

`tests/e2e/import-paced.spec.js`: a MIDI import paced in chunks. The import's time follows the song's length in frames more than its number of notes, so the file is long and slow: it took about 2.6 s to import in Chromium and 7 s in Firefox from the folder [M, 4 December 2026, one run each]. A file of 60 notes was read in about 44 ms [M], so its progress dialog could be gone before the test looked.
