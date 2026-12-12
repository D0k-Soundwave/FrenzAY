# 03 Hardware reference

Facts gathered during research (Nov 2026), checked on 12 December 2026 against the General Instrument AY-3-8910/8912 data sheet, the Yamaha YM2149 data sheet and published measurements; the source of each correction is named beside it. Register numbers here are decimal; the GI data sheet numbers them in octal (R10 to R17 for R8 to R15), Yamaha's in hexadecimal.

## AY-3-8912 / YM2149 registers

| Reg | Function | Notes |
|---|---|---|
| R0/R1 | Channel A tone period | 12 bits (fine 8 + coarse 4); a period of 0 plays as 1 (measured on a YM2149-family chip, the Sunsoft 5B; the engine does the same) |
| R2/R3 | Channel B tone period | |
| R4/R5 | Channel C tone period | |
| R6 | Noise period | 5 bits; 0 plays as 1 (as R0/R1) |
| R7 | Mixer | bits 0-2 tone A/B/C, bits 3-5 noise A/B/C; **0 = enabled**; bits 6 and 7 set I/O ports A and B as outputs (1) or inputs (0), with no effect on sound (GI and Yamaha data sheets) |
| R8/R9/R10 | Volume A/B/C | 4-bit level; bit 4 = use envelope |
| R11/R12 | Envelope period | 16 bits |
| R13 | Envelope shape | 4 bits; **writing restarts the envelope**, even with the same value (not in either data sheet; measured by Collier, comp.sys.sinclair, 1996, and on the Sunsoft 5B; reported for the YM on the Atari ST). Writing R11/R12 does **not** restart it (Collier, 1996) |
| R14/R15 | I/O ports | not sound; the AY-3-8912 has port A only (GI data sheet). On the 128K port A drives the RS232/MIDI and keypad sockets (Sinclair Wiki) |

- One noise generator and one envelope generator are **shared** by all three channels.
- Volume DAC is roughly logarithmic: about 3 dB a step on average, but uneven, with smaller steps near the top on the AY (about 2 dB) and larger near the bottom (about 3.3 dB), an average of 2.86 dB (the GI data sheet gives the curve's shape; the steps from Couriersud's measurements of 2014). Level 0 = silent (measured: 0 V). Real levels depend on the machine's output load, so no one table is exact for every 128K.
- **Tone and noise both off** (R7 bits set for both): the channel puts out its level as a steady value, not silence. The Yamaha data sheet says "nothing is output"; three independent measurements (Collier, 1996; Couriersud; the Sunsoft 5B) show the level itself. A steady level is silent once the output is AC-coupled; every change of it is heard as a click. This is the base of every level click and every sample played through the volume register.
- YM2149: envelope has 32 steps (AY: 16) in the same time per ramp, so the same envelope period gives the same buzz pitch on both chips; each envelope step is about 1.5 dB (Yamaha data sheet). Fixed volumes still 4-bit: fixed level n equals envelope level 2n + 1 (Yamaha data sheet, figure 1). Different level curve: the YM is quieter in the middle (level 8 about 23 dB below full on an Atari ST, measured by gwEm in 2004, against about 18 dB for the AY's table); which YM table the engine should play is not settled. "Cleaner output" is a listener's opinion, not a chip fact: the measurable part is that the YM's finer steps move the buzz's stair edges an octave higher and make them about half as tall.
- YM2149 differences that matter on a Spectrum: it is a 40-pin part only, so a 128K (28-pin AY-3-8912) needs an adapter; its /SEL pin, when held low, halves the clock and so drops every pitch an octave (no Spectrum board was found that does this); its outputs sit on about 2 V DC (removed by any coupling capacitor); unused register bits read back as written, where the AY reads them as 0 (the usual test for which chip is fitted). Tone, noise, the mixer, the shape codes and the tuning formulas are the same (Yamaha data sheet).

## Formulas

- Tone frequency = clock / (16 x period)
- Noise frequency = clock / (16 x noisePeriod)
- One envelope ramp lasts 256 x envelopePeriod / clock seconds. A sawtooth (shapes 8, 12) repeats at clock / (256 x envelopePeriod); a triangle (10, 14) takes two ramps a cycle, so it repeats at clock / (512 x envelopePeriod) (GI data sheet, figure 2; Collier, 1996). The one-shot shapes do not repeat.
- In-tune buzzer: envelope period ~ tone period / 16 for a sawtooth, tone period / 32 for a triangle (from the two formulas above; the engine already halves the period for triangles)

## Clocks

| Machine | AY clock |
|---|---|
| ZX Spectrum 128K/+2/+3 | 1773450 Hz, half of the 3.54690 MHz CPU clock (World of Spectrum 128K reference; the Sinclair Wiki gives 1.7734 MHz). The engine holds 1773400 Hz (`src/core/tuning.js`), 0.05 cents flat, far below hearing; whether to change it is a product decision, since it can move an exported period by one step |
| Pentagon | 1750000 Hz |
| ZX Spectrum Next | not settled: one developer's account gives 1.75 MHz (Pentagon pitch, which would play 128K songs 23 cents flat), another page gives a selectable clock with 1.7734 MHz by default and contradicts itself. To be measured on a real Next before the Next work |
| Atari ST (YM files) | 2000000 Hz |
| Amstrad CPC | 1000000 Hz |
| MSX | 1789773 Hz |

## Spectrum 128K ports

- Register select: write register number to port `#FFFD` (65533)
- Data: write value to port `#BFFD` (49149)
- Reading `#FFFD` reads the selected register. Reading `#BFFD` returns the floating bus on the 128K and +2, and the same as `#FFFD` on the +2A and +3 (Sinclair Wiki; World of Spectrum 128K reference)
- A register number of 16 or more written to `#FFFD` deselects the chip: the writes that follow are lost until a number 0 to 15 is selected (GI and Yamaha data sheets, address masking)
- A reset sets every register to 0: everything mixed on, every level 0 (silent), the ports inputs, the envelope shape 0 (GI and Yamaha data sheets)
- One interrupt per frame (50.02 Hz on 128K: 3546900 / 70908 = 50.021; 70908 T-states/frame, 228 x 311, World of Spectrum 128K reference, which itself prints 50.01). Faster player rates need timed code within a frame.

## Slow (contended) memory and storage add-ons

Checked on 12 December 2026 by web search; every line [P] unless marked.

- **Contended banks.** 128K and +2: banks 1, 3, 5 and 7 are slow, because of a fault in a PAL chip; the design intended banks 4 to 7 (World of Spectrum 128K reference, https://worldofspectrum.org/faq/reference/128kreference.htm; a compatibility write-up on Spectrum for Everyone). +2A and +3: banks 4 to 7 (the same reference). Pentagon: no contention (one emulation guide's timing table; single source). **The sources disagree:** one Spectrum FAQ page says banks 4 to 7 without separating the 128K from the +2A and +3, which contradicts the other sources for the 128K; it is weighted lower here. Which banks are slow is machine data (ENG-016); nothing depends on these lines until they are checked against the real machine.
- **DivMMC and DivIDE** are the commonest Spectrum storage add-ons (SD card and IDE or CF interfaces). The ZX Spectrum Next has a DivMMC built in, and many emulators and FPGA cores support them (FUSE, ZEsarUX, the MiSTer Spectrum and Next cores). Streaming from them is a main export target, with the interface held as machine-profile data (the roadmap, M7F). Measured read costs are kept with the proof, not repeated here.

## ZX Spectrum Next

- TurboSound Next: 3 AY-compatible chips (9 channels), AY or YM mode (NextReg 0x06 bits 1-0: 00 YM, 01 AY; one setting for all three chips), configured via NextRegs (port `#243B` select, `#253B` data). Stereo is **one** ABC or ACB setting for all chips (NextReg 0x08 bit 5); each chip has only a mono switch (NextReg 0x09 bits 7-5) (SpecNext register list v2.00.27). Which mode a Next starts in is not settled (one emulator's documentation says YM); check it before hand checks on a Next.
- 8-bit DAC ports (Specdrum/Covox/SounDrive-compatible; ports 0x0F, 0x1F, 0x4F, 0x5F and others, 0xDF Specdrum; SpecNext register list); DMA can stream samples to a DAC paced by a CTC timer with near-zero CPU (not checked against a source).
- Executable format: `.nex` (header "Next" + version string, bank list, entry point).

## Envelope shapes (R13)

| Value | Shape |
|---|---|
| 0-3, 9 | Decay to 0, hold |
| 4-7, 15 | Attack to max, then drop to 0, hold |
| 8 | Sawtooth down (repeat) |
| 10 | Triangle, starting down |
| 11 | Decay then hold max |
| 12 | Sawtooth up (repeat) |
| 13 | Attack then hold max |
| 14 | Triangle, starting up |

## Russian clone sound hardware (later)

Covox (8-bit DAC on a port), Specdrum (port `#DF`), SounDrive (four 8-bit DACs), General Sound (4-channel 8-bit sample card with its own Z80), TurboSound (2 x AY), TurboSound FM (2 x YM2203), SAA1099 cards. Checked on 12 December 2026: Specdrum at `#DF` (SpecNext register list); TurboSound as two chips (one low-reliability page); TurboSound FM selects its chip and mode by one value written to the register-select port (the maker's description). The rest are not checked. A YM2203's sound part runs at a quarter of its clock by default (Yamaha's YM2608 manual), so a TurboSound FM's pitch depends on its crystal, which was not found.
