# PT3 probe files and their reference recordings

Small PT3 files written by the app's own exporter to settle one reading each. The music is our own and released CC0; so are the recordings.

| File | Bytes | What it settles |
|---|---|---|
| `two-effects-probe.pt3` | 283 | A line with two effects that take parameters: which parameters belong to which marker |
| `two-effects-probe.ref.psg` | 54 | The reference player's recording of it, 96 frames |
| `two-effects-probe-2.pt3` | 282 | The same question, with effects that do not cancel each other, so every reading sounds different |
| `two-effects-probe-2.ref.psg` | 202 | The reference player's recording of it, 96 frames; recorded 29 November 2026 |

## How they were made

Each probe was written by the exporter as it stood on 26 and 27 November 2026, when it still wrote the markers in the order the effects take effect. The recording was made by opening the file in Ay_Emul 3.0 beta (settings as shipped) and saving it from its playlist with "Convert to", PSG, on 27 November 2026.

## What they show

In the first probe, row 0 holds the markers tone slide then on/off, followed by the bytes 1, 7, 0, 3, 2; row 16 holds on/off then tone slide, followed by 4, 1, 2, 251, 255. The recording matches, in all 96 frames, only the reading in which the last marker takes the first parameters and each effect takes effect as its parameters are read. The reading in marker order differs in 46 frames. `tests/unit/formats/pt3-two-effects.test.js` checks this, and checks that the exporter now writes the markers the other way round.

The second probe's recording agrees with the last-marker-first reading in all 64 frames the song plays once through (0 differ); the marker-order reading differs in 61 frames of tone A low, 51 of tone A high, 18 of the mixer and 18 of volume A. Do not remake these from the app's code: the files are fixed, and a recording belongs to one file.
