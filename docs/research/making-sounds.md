# Making sounds: instruments, realistic sounds and samples

Status: **D0k decided on 23 November 2026: sections 5.1, 5.2, 5.3 and 5.5 (yes to the microphone) in release 1** (SND-010, SND-017 to SND-020). Section 6 levels 1 and 2 decided the same day for release 1 (SND-021, SND-022); level 3 not used. D0k asked how users create instruments and sounds, and whether recordings can become sounds the AY can play, in a simple, easily understood way. Builds on `docs/design/simple-mode.md` section 2.2, `docs/design/presets/real-instruments.md` and SND-001 to SND-016.

Figures are marked [M] measured, [P] published, [C] computed, [A] assumed.

## 1. What a sound is on this chip

A sound on the AY is a short table played one row per frame (50 a second on a 128K): loudness, pitch offset, tone on or off, hiss on or off and its pitch, buzz on or off and its shape. Everything a user makes, by any of the ways below, ends as that table, so it plays in the app, in every export and on the Spectrum alike.

## 2. Five ways to make a sound, simplest first

| Way | What the user does | What {app} does | Release now |
|---|---|---|---|
| **1. Pick** | Chooses from the library by family, hearing each on hover | The real-instrument sets and chip classics | 1 (SND-012, SND-015) |
| **2. Shape it** | Moves up to six sliders named by what you hear: Punch, Fade, Hold, Tail, Brightness, Wobble | Turns them into the table; the waveform stays on screen | 1 (simple-mode 2.2) |
| **3. Describe it** (new) | Presses plain buttons: "Brighter", "Softer", "Shorter", "Longer", "More breath", "More buzz", "Wobblier" | Each press nudges the sliders and the hiss and buzz settings one step, and plays the result | Proposed for 1 |
| **4. Blend two** (new) | Picks two sounds and slides between them ("70% Flute, 30% Organ") | Mixes their tables frame by frame | Proposed for 1 |
| **5. Copy a sound** | Drops in a recording (WAV or MP3) of one note, or of a drum hit | Measures the recording frame by frame (loudness, pitch, how noisy, how bright) and builds the nearest table; plays "the recording" and "ours" side by side with a closeness score; the result opens in Shape it for tweaking | Now release 2 (SND-010); proposed for 1 |

Pro view keeps the full Instrument Studio (SND-001) with the table drawn lane by lane.

## 3. How "Copy a sound" works

- **The method is proven for whole songs:** a public tool turns an MP3 into AY register data by analysing the recording frame by frame at 50 frames a second and re-synthesising it on the chip's three voices and noise [P: 8bitsound on GitHub]. A speech tool does the same for the similar SN76489 chip with several updates per frame and up to three channels [P: PSGTalk on GitHub]. {app} needs far less: one note or one drum hit becomes one sound.
- **Per frame it measures:** loudness (to the 16 volume steps, using the chip's own volume curve), pitch drift from the note (in cents), noisiness (how much hiss and at which hiss pitch), and brightness (whether a buzz with tone suits better than plain tone).
- **It then chooses** the table that sounds closest when played through the app's own engine, by comparing the two by ear-like measure (the spectrogram comparison already planned for sample analysis, `docs/08`). It tries plain tone, tone with hiss, buzz, and buzz with tone, and keeps the best.
- **Range:** it also finds where the sound stays convincing, for the range badge and the sound check.
- **Where the recording comes from:** a file the user drops in. Recording through the microphone would be simple to add, but D0k withdrew microphone note entry ("Sing it") on 12 November 2026; a microphone only for making sounds is a separate question for D0k.

## 4. More realism, using the four-parts planner

- **Thicken when there is room** (new): a sound can have a second layer (for example a detuned tone, or a buzz an octave down, `real-instruments.md` level 2). The planner adds the layer only where the room map shows a free voice, and drops it silently where there is none. On a plain 128K this makes strings, organs and brass fuller whenever the music leaves room. This brings SND-013's layering to the 128K in release 1, without ever costing a note.
- **Real samples on the chip** (4-bit recordings played through a channel's volume): Showcase only, music-only .tap, Pro view, later (VCH-008). Up to three channels can be combined for much finer sound [P: MSX Assembly Page]. Not for games.

## 5. Proposal

1. Release 1 makes sounds in five ways: Pick, Shape it, Describe it, Blend two, Copy a sound. All are in Simple view; Pro view adds the Instrument Studio.
2. "Copy a sound" (SND-010) and the analysis it needs (OPT-005's analysis, for single sounds) move to release 1.
3. "Thicken when there is room" in release 1, using the planner (VCH-010).
4. Real samples stay Showcase, Pro, later.
5. Microphone recording for "Copy a sound": D0k to decide.
6. Board: `desktop-28-simple-make-a-sound.png`, approved by D0k on 23 November 2026. Tablet and phone versions to follow.

## 6. Isolating a note from a recording (proposal, 23 November 2026)

Copying a sound for the chip needs only a few measures per frame (loudness, pitch drift, noisiness, brightness), not clean audio. So isolation can be rough and still give a good sound.

| Level | What the user does | How | Release |
|---|---|---|---|
| **1. Pick a note** | Drops in a recording; {app} shows it as a strip with every note and hit it found marked; the user clicks one to hear and use it, and can drag its edges | Onset detection and pitch tracking, in plain JavaScript | Proposed for 1 |
| **2. Pull it out of a mix** | On a recording with several instruments, chooses "the drums" or "the tune", or clicks a note and chooses "follow this note" | Drums or tune: harmonic/percussive separation by median filtering of the spectrogram, a fast, simple published method [P: FitzGerald, DAFx 2010]. Follow this note: keep only that note's harmonics for its length. Both in plain JavaScript | Proposed for 1 |
| **3. Neural separation** | Splits a full song into drums, bass, vocals and the rest, cleanly | A trained model (HTDemucs, MIT licence) running in the browser [P: Hugging Face model cards]. The models are about 84 MB to 316 MB, run on WebAssembly or WebGPU, and the app cannot fetch a model file from a folder | Not proposed: breaks the size, WebAssembly and folder rules; would need D0k's exception |

Levels 1 and 2 use the same analysis as Copy a sound, load on first use, and work from a folder.
