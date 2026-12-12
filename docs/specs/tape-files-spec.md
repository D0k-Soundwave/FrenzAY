# Tape files: .tzx (clean-room spec)

Version 1.1, 7 December 2026. Written by the spec writer from the published TZX format description, revision 1.20, as mirrored at k1.spdns.de (read 7 December 2026). No program that reads or writes these files was opened. Every figure below is [P] from that document unless tagged otherwise.

Purpose: the same tape the app already writes as a .tap file, written in one more container, so that it loads on machines and emulators that take that file. Nothing about the music, the player or the loader changes: the bytes that load are the bytes of the .tap.

## 1. What goes in

The input is the finished .tap image: a run of blocks, each a two-byte length (low byte first) followed by that many bytes (flag byte, data, checksum byte). The tape files below hold exactly those blocks, in the same order, whole.

## 2. .tzx

All numbers are stored low byte first.

### 2.1 Layout

| Part | Bytes | Value |
|---|---|---|
| Signature | 7 | the text ZXTape! |
| End of text marker | 1 | 1A hex |
| Major revision | 1 | 1 |
| Minor revision | 1 | 20 |
| Then, for each block of the .tap, in order | | one Standard Speed Data Block (2.2) |

### 2.2 Standard Speed Data Block (ID 10 hex)

| Part | Bytes | Value |
|---|---|---|
| Block ID | 1 | 10 hex |
| Pause after this block, in ms | 2 | 1000 |
| Length of the data | 2 | the .tap block's own length |
| Data | that many | the .tap block's bytes (flag, data, checksum), unchanged |

So each block costs three bytes more than in the .tap, and the file ten bytes more for its header [C].

### 2.3 Rules

- Only block ID 10 is written. No text, archive, turbo, pulse or direct-recording blocks: nothing goes into the file that is not the tape (load-and-play exports carry only our player and data).
- The pause is 1000 ms after every block, the last included.
- A file that the app writes and then reads back as blocks gives the .tap byte for byte. That is the test.
