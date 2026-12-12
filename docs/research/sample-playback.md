# Sample playback on the AY: published facts (design side, 2 December 2026)

Input to the sample-based mode's spec (release 2, ENG-013 item 2, SND-014, VCH-008) beside the implementer's own experiments (`capture-out/sample-research/`). Published descriptions only; no code was read. Figures tagged [P] (published) with their source.

## What is established

1. **The volume register is the sample output.** With a channel's tone and noise off (or tone at its highest pitch), writing its 4-bit volume register outputs that level at once, so each AY channel is a 4-bit output, and the three channels are three independent outputs [P: Furnace manual, AY-3-8910 page: "all 3 channels can play 4-bit PCM samples (at the cost of a very high CPU usage)"; CPC wiki PSG page, D/A converter table].
2. **The levels are logarithmic, not linear:** each step is roughly a factor of the square root of 2 on paper, and measured chips differ from the paper values; a good sample converter uses measured levels [P: alive.atari.org "YM volume" (levels measured on an Atari Mega ST with an oscilloscope, for an 8-to-4-bit digidrum converter); the AY and YM tables in published emulators]. The YM2149 has 32 envelope steps against the AY's 16, but the same 16 register levels.
3. **More than three sounds by mixing in software** is done on the CPC by adding table-looked-up instrument bytes per output sample; a CPC example claims 12.8 kHz output with time left in each scan line, and "easily 10 digital channels" [P: cpcwiki forum, thread on digital players, message 253404]. The same post describes the other way: one small sample per note on three separate channels, no software mix [P: same].
4. **Spectrum precedent:** native trackers played samples on the AY and on add-on DACs: Chip Tracker came in AY, Soundrive and Covox versions [P: Spectrum Computing entry 21751]; Sample Tracker (1992, 128K) is entirely sample-based, three channels [P: Spectrum Computing entry 8649; Battle of the Bits ZXbeep page: "Sample Tracker - d3ch"].
5. **The Spectrum has no timer interrupt:** sample output must be timed by counted instructions between frame interrupts (the implementer measures contention and jitter).

## Questions the spec must settle (with the experiments)

- Three channels of 4-bit output each, against software mixing into one or two channels: quality, rate and CPU per approach.
- The 8-to-4-bit conversion table from measured AY levels (our engine's table is the reference for what is heard; the MiSTer and Next judge only timing, not tone).
- Rates for a music-only .tap (all CPU) and for game or demo use (time left each frame, the brief's rule).
- Memory: seconds per bank at each rate, compression that decodes inside the loop, paging cost.

## Sources

Furnace manual, AY-3-8910 page (mintlify.com/tildearrow/furnace/chips/square/ay8910); CPC wiki PSG page (cpcwiki.eu/index.php/PSG); alive.atari.org/alive9/ymvolum.php; cpcwiki.eu forum msg 253404; spectrumcomputing.co.uk entries 21751 and 8649; battleofthebits.com ZXbeep (format).
