# 00 Overview

> **Superseded in part (17 December 2026):** XAY is not only an export format: it belongs to our extended AY family, which the app saves and loads back; .FrenzAY is the save of record; the engine supports every chip variation now (foundation.md 2 and 3).

## Vision

Make writing music for the AY-3-8912 / YM2149 chip as approachable as using a modern synth or DAW, while producing files that play natively on real ZX Spectrum hardware and open in the established trackers.

## Problem

- Existing AY trackers (Vortex Tracker II, Arkos Tracker, Furnace, WYZTracker) are powerful but are widely seen as hard and programmer-centric: hex tables, register numbers, envelope maths.
- The de facto standard (Vortex Tracker) is Windows-only.
- Converting music from other sources (MIDI, Amiga MOD, YM) onto three AY channels is manual and expert-only.

## Target users

| User | Needs |
|---|---|
| Newcomer musician | Make a good-sounding Spectrum tune quickly with presets and visual tools |
| Experienced chip musician | Full control, PT3 compatibility, fast keyboard workflow |
| Game developer | Low-CPU "game-safe" exports, assembler/binary output, SFX banks |
| Demoscener | Showcase exports: faster player rates, digidrums, Next features |
| Converter / archivist | Import MOD/MIDI/YM and compare conversion methods by ear |

## Targets

- **Hardware:** the ZX Spectrum 128K is the reference machine, as the first Spectrum with the AY chip built in (ENG-010). Release 1: ZX Spectrum 128K/+2/+3 (AY @ 1.7734 MHz) and Pentagon (1.75 MHz). v2: ZX Spectrum Next (3 chips / 9 channels, AY or YM mode; DACs via DMA later).
- **Later:** Russian clone sound hardware (Covox/Specdrum, SounDrive, General Sound, TurboSound FM, SAA1099).
- **Two kinds of drum sample, not to be confused:** *sampled drums* play real drum samples through the AY chip's level register, at a rate per drum chosen by ear; they are in v2, with DAC playback (ENG-017). *Beeper drums* are 1-bit sounds through the Spectrum's speaker (the beeper); they are also in release 1 (ENG-015).
- **Out of scope:** music for machines with only the beeper (the 48K). The beeper as a sound source beside the AY is supported in release 1: its drums and voices, with levels.
- **A foundation for any machine that uses these chips** (D0k, 12 December 2026, ENG-016): the tool is a foundation for any machine with an AY or YM family chip. Release 1 directly addresses the ZX Spectrum 128K and the Pentagon; the engine, the song model and the project file are designed for more chips, other clocks and other machines from the start, and the boards, editing and players of later machines are v2. The project file is universal; XAY is the Spectrum and Pentagon export format, and each later machine gets its own format on a common base, holding only what one song on that machine needs. Possible later machines are listed in `docs/research/possible-later-machines.md`; the Atari ST is one of them again. Which machines and when is D0k's decision; until then every machine list is data, so a machine is added without redesign.
- **Platforms:** the web browser only, on computers, tablets and phones, as a static site that can be installed as an offline web app. No desktop wrapper (ADR-0012). Tested in Chrome, Edge and Firefox on Windows and Chrome on Android; Apple devices are not test targets (PLT-002).

## Principles

1. Friendly first, powerful underneath: every friendly view compiles to standard per-frame instruments and ornaments.
2. What you hear is what exports.
3. Load-and-play: exports run on the target machine with zero extra work.
4. Free and open: GPL-3.0-or-later app, 0BSD players, users own their music outright.
5. Honest limits: the UI explains hardware limits rather than hiding them.
6. HTML, JS and CSS only (D0k, absolute): the app is a folder of plain files that runs by opening `index.html`, from a folder or from a web page, with no server. Every feature works from a folder; where nothing exists to make that possible, we build it.
7. Beginners first: Simple view is the default; nothing is removed for experts.

## Headline features

- Pattern editor + piano roll; Instrument Studio (Simple / Draw / Advanced) with live waveform; Arpeggio Builder.
- Virtual channels: more parts than hardware channels, mapped by an allocator.
- Conversion Lab: import MOD/MIDI/YM, render every conversion method, compare by ear, mix per section.
- Sound optimisation: tuning optimiser, log volume mapping, sample-to-instrument analysis, quality check.
- Exports: PT3, .tap, .nex, .psg, .ym, .vgm, Vortex text, .aks, .fur, WAV, MP3, MIDI, asm/binary.

## Glossary

| Term | Meaning |
|---|---|
| AY / PSG | AY-3-8912 programmable sound generator |
| YM | Yamaha YM2149, AY-compatible with 32-step envelope |
| Frame | One screen refresh of the target machine, when the player updates the chip: 50.02 a second on a 128K, 48.83 on a Pentagon (ENG-011) |
| Sample (PT3 sense) | Per-frame instrument table (tone/noise/envelope/volume/pitch) |
| Ornament | Per-frame semitone offset table (arpeggio) |
| Register stream | The 14 AY register values per frame |
| Virtual part | A logical musical part, mapped onto real channels by the allocator |
| Player | Z80 code embedded in exports that plays song data |
