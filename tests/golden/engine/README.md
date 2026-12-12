# Chip emulation reference

`scenarios.json` holds 19 short register scripts and, for each, the SHA-256 of the samples the **original ayumi C code** produced for it, plus its first and last eight values. `tests/golden/engine.golden.test.js` runs the same scripts through our JavaScript port and requires the same hash: the port must match the original to the last bit.

## Where the reference came from

Made on 13 November 2026:

1. `ayumi.c` and `ayumi.h` were taken unchanged from https://github.com/true-grue/ayumi (commit `07c08b4874c359169e4a028edf73f046d8b763e2`, 24 November 2021; MIT licence, Peter Sovietov).
2. They were compiled with a small C program that reads a script, sets the chip's registers and writes the samples as raw 64-bit numbers, left then right. Compiler: gcc 9.4.0 on x86-64, options `-O0 -ffp-contract=off -std=c99`.
3. Each scenario was run through that program and through our port. All 19 were identical, byte for byte: 306,800 values compared, largest difference zero.
4. The hash of the C program's output was recorded here.

The C sources and the output files are not kept in this repository; the hashes are enough to hold the port to them, and the steps above reproduce them.

## A scenario

```
{ name, what, type: 'AY'|'YM', clock, sampleRate, pan: [a, b, c], equalPower, removeDc,
  steps: [[count, [r0 .. r13]], ...],      apply the 14 registers, then make `count` samples
  reference: { samples, sha256, first, last, peak } }
```

Register 13 = 255 means "do not write the envelope shape". The panning values are 0 (left) to 1 (right).

## Rule

Never regenerate a hash from our own code to make a failing test pass. A failure means the port no longer matches the original: find the difference.
