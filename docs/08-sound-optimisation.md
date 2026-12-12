# 08 Sound optimisation spec

## Import optimisation (OPT-001..003)
- **Range fitting:** per part, choose an octave shift minimising the sum of `abs(tuningErrorCents)` over its notes, avoiding periods below 16 (poor resolution) and above 4095.
- **Tuning optimiser:** for the chosen clock, evaluate candidate tables (standard A4 = 440 and global detunes of -50..+50 cents in 5-cent steps); pick the one with the lowest RMS error over the song's notes.
- **Log volume mapping:** `modVolumeToLevel`, `velocityToLevel` (docs/02).
- **Loudness balancing:** RMS per part, normalised towards a target; soft-compress levels so quiet parts stay above level 4. On import the RMS is worked out from the chip's register frames, with no sound rendered (D0k, 3 December 2026): each channel of each frame as a steady level plus a moving part, the moving part weighed by what the engine's filters pass, plus what the steady-offset remover lets through when the steady level steps. Measured against the render on 121 songs (3 December 2026): every imported part gets the same steps; 2 of 84 parts of the shipped songs differ by 1 step. The render is kept as the fallback where the frames cannot be worked out, and for the sound check, which also checks the summed output for overload. A MOD import balances after its parts get the sounds fitted to its samples.
- **Automatic stereo:** bass centre (B in ABC), lead/harmony A/C; across chips on the Next.
- **Tempo:** pick speed (frames per row) closest to the source tempo; keep swing as alternating row lengths where the format allows.
- **Echo in gaps:** add a delayed (default 3 rows) copy at level - 4 only where the allocator finds a free channel.

## Sample -> instrument (OPT-005, SND-010)
- Resample to 44.1 kHz mono; analyse in 20 ms windows (one per frame):
  - RMS -> volume lane via `amplitudeToLevel`.
  - Pitch with pitchy (McLeod); clarity below threshold = unpitched.
  - Noisiness: spectral flatness from FFT; > threshold -> noise on; spectral centroid -> noise period.
  - Pitch drop over first 100 ms -> kick sweep.
- Classification: drum vs pitched (clarity + decay); drum type by centroid/decay (kick < snare < hat); pitched type by base pitch range and envelope (bass/lead/pad/pluck).
- Base pitch -> transpose so MOD notes land on correct pitches.
- Chord samples (2-3 strong peaks) -> ornament.
- Looped samples -> sustain loop; one-shots -> release.
- Generate up to 5 candidates; score by spectral distance between original and AY render; send the top 3 to the Conversion Lab.

## Artist techniques (presets)
Fast arpeggios; software envelopes; audio-rate envelope; envelope tuned to note; tone/envelope detune (sync buzzer); echo in gaps; detuned chorus; delayed vibrato, slides, one-frame pitch blip; kick sweeps, tone+noise snares, noise hats; bass+drum; staccato; accents/ghost notes/swing; stereo placement; octave bounce/doubling; digidrums (Next DAC / 4-bit AY); Next SID voice and timer sync buzzer (showcase, L).

## Sound quality check (OPT-004)
Rules, each with a one-click fix:
| Check | Fix |
|---|---|
| Note with tuning error > 15 cents | Octave shift or tuning optimiser |
| Two channels need different noise periods in a frame | Re-time or share noise period |
| Two channels need the envelope differently in a frame | Software envelope substitute |
| Summed level overload | Reduce part levels |
| Part much quieter than others | Rebalance |
| Arpeggio faster than 1 step per frame | Slow to 1 frame/step |
| Free gap after lead phrase | Offer echo |

## Export profiles (EXP-002)
- **Game-safe:** 50 Hz, no digidrums/SID/software mixing, CPU budget per NFR-005.
- **Showcase:** faster rates, digidrums, Next SID voice, etc.
- Fallbacks (EXP-003): unsupported feature -> nearest equivalent, listed in the export report.
