// SPDX-License-Identifier: GPL-3.0-or-later
// Copy a whole song (CNV-006, roadmap M4.28): a recording (a WAV or MP3
// file, decoded as Copy a sound opens it) analysed frame by frame into a
// song of four parts, Tune, Chords, Bass and Drums, kept in each block as
// Simple view writes them, so the whole-song planner fits them to the chip
// when the song plays and exports (VCH-007, VCH-010). It is a rough
// starting point to edit. Then range fitting, the loudness balance and auto
// stereo as MIDI import makes them, and a report of what was found,
// approximated and dropped. Our own code; pure; no trained model.
//
//   App.conversion.copySong(recording, { machine, title, bpm, repeats }) ->
//     { ok: true, song, report: { found, approximated, dropped, offers } }
//     or { ok: false, reason: 'silent' | 'short' }
//   App.conversion.copySongPaced(recording, { machine, title, bpm,
//     progress(stage), stop(), chunkMs }) -> a Promise of the same, or of
//     { ok: false, reason: 'stopped' }: the work in chunks of about 50 ms
//     (App.core.runPaced), the page repainting between them; progress hears
//     'tune', 'drums', 'bass' and 'close' in turn, stop() is asked between
//     chunks and stopping throws the work away.
//   found: { bpm, bpmGiven, speed, kit, seconds, ms, tuneFrom, fastNotes,
//     parts: { tune, chords, bass, drums }, keySignature, key, close,
//     blocks, patterns, repeats }
//     (blocks: places in the order; patterns: the patterns they play;
//     repeats: places playing a pattern played before. repeats: false keeps
//     every block as heard, one pattern each)
//     (keySignature: the key the notes fit best, { fifths, mode } as a
//     song's key, or null; key: its name in the page's words, or null
//     where they are not loaded; close: How close the song is to the
//     recording, 0 to 100; notes or hits in each part;
//     tuneFrom 'tune', or 'bass' where the Tune plays the Bass's line;
//     fastNotes: notes shorter than three frames kept on the grid;
//     grid: { origin, step }, seconds: where the song's first step lies in
//     the recording and how long a step is there, as found, so its notes
//     can be timed against the recording's)
//   approximated, dropped: [{ id, values }], one item for each kind, its
//     words copysong.<id> (src/ui/strings-copysong-en.js)
//   offers: [{ id, values, hits }], what the report offers to do, its
//     button copysong.<id>: 'drums-add' where the recording reads as having
//     no drums (most hits are notes starting) but some hits read one at a
//     time are drums; values { n }, hits [{ block, row, drum }] (block: the
//     place in the order, song.positions); 'repeats-keep' where near
//     repeats were made the same (approximated 'repeats-near' { n }):
//     values { n }, changes [{ position, part, notes }], the parts as heard
//   App.conversion.addDrumsAnyway(song, offer) -> a copy of the song with
//     the offer's hits in its Drums, one change for one undo step; a hit
//     already there is not doubled, a block past the song's end is added,
//     every other part is left as it is. The song given is not changed.
//   App.conversion.reuseRepeats(song) -> { song, blocks, patterns, repeats,
//     near, changes }: blocks whose parts come out the same, or differ by
//     NEAR_MOST notes or fewer, are one pattern played again in the order
//     (import-export.md 10.6); keepEveryRepeat(song, offer) puts the
//     changes back as heard, one change. Neither changes the song given.
//
// How (the analysis of Copy a sound and Pull it out of a mix, SND-010,
// SND-022):
// - The drums: the hits of the part of the sound spread across pitch at one
//   moment (App.analysis.takeFromMix 'drums'), found as Pick a note finds
//   its marks (App.analysis.findNotes). Each hit is a kick, a snare or a
//   hi-hat by where its sound lies, in how much each band grows from the
//   46 ms before it to the 46 ms after it starts (a chord or a bass note
//   held through it is not part of it), and how noisy what it adds is
//   between 400 Hz and 4 kHz: mostly under 400 Hz with a middle that is
//   not noise a kick, mostly over 4 kHz a hi-hat, else a snare (a snare's
//   body may lie as low as a kick's; its middle is noise). The Bass's
//   reading goes by where a hit's sound lies, not its kind: a hit mostly
//   under 400 Hz rings in the Bass's range. A hit with a clear pitch is a note
//   starting, not a drum: what it adds holds steady and keeps one pitch
//   over its first frames, where a drum's start is noisy or falls in
//   pitch. Where a fifth or more of the hits are notes, the recording has
//   no drums; the report says so and offers the hits that read as drums one
//   at a time (Add drums anyway). The tempo is found from every hit, the
//   notes' as well.
// - The tempo: the step (a sixteenth) that the hits fall on most evenly,
//   between 80 and 160 beats a minute, and where its grid lies; or the
//   tempo given.
// - The notes: frame by frame, the part of the sound that holds steady
//   through time (the same median split), and in it the note whose
//   harmonics add up loudest: first the Bass (E1 to G3). Then the notes
//   sounding, from the foot of the Bass's range up, each the loudest left
//   that has a first harmonic of its own, then its sound taken out (so the
//   harmonics of a bass, a left hand or a pad are not taken for the
//   tune's notes), and the Tune (C4 to C7) is the highest line among them
//   that holds: the highest note loud enough there, a note fading still
//   the tune's until something over it is struck. A note held three beats
//   or more under the others (a pad), or a bar or more over them (a
//   pedal), is not the Tune; a pedal goes to the Chords. A chord note
//   held two beats that the Tune plays (a melody note ringing on) is the
//   Tune's, unless struck with two others. Where the Tune then has next
//   to nothing and the Bass moves,
//   the Bass's line is the theme: the Chords take what the Tune had, the
//   Tune plays the theme, folded into one
//   octave of its range, and the Bass keeps it unless another line plays
//   under it. A note's own sound is the
//   smoothest fall of level over its harmonics that fits them; a harmonic
//   louder than that holds another note too, and the excess is left for
//   it (the fifth and the octave above the Bass are chord notes as often
//   as not). The Bass's notes are read from the sound under 250 Hz: the
//   lowest clear peak there, named by the note, of the one it reads and
//   those a semitone either side, whose harmonics lie best on the frame's
//   peaks. A short Bass note starting just after a drum hit is the
//   drum's own sound (a kick's tone is in the Bass's range) and joins the
//   note it touches. A note shorter than three frames is kept where it
//   starts on a mark on the grid (a sixteenth or a sixteenth triplet); one
//   frame alone is joined to the note before it. A note lasts while its
//   part keeps the same note (a Bass note: to the next note, or until its
//   own level falls under a share of its start); a mark
//   starting inside it starts the note again, and a note starts on the
//   mark nearest its first frame. A mark inside a note starts it again
//   where the part grows louder there.
// - The chord notes: in longer frames, fine enough in pitch for low notes
//   a semitone apart, with the Bass's own sound taken out, up to four
//   notes a frame, each the loudest left with a first harmonic of its own,
//   then taken out. A chord note holds for two beats or more, or for a
//   beat where two others start with it (three notes struck); where a chord note starts the chord changes, and a note held through
//   the change is played again there.
// - Notes and hits go to the nearest step; blocks are four bars of four
//   beats. Then range fitting, the balance and the stereo
//   (optimise.balanceImport).
//
// Figures ([P] published, [C] computed, [A] chosen; [M] measured on the
// test recordings of tests/helpers/recordings.js, 29 November 2026):
//   FRAME_S 0.093 [A]: 4,096 samples at 44,100 Hz, bins 10.8 Hz apart [C],
//     so bass notes a semitone apart (3.9 Hz at 65 Hz) are held apart by
//     their harmonics; the step is a quarter, 23 ms [C], about a chip frame.
//   BASS 28 to 55, TUNE 60 to 96, CHORD 48 to 84 [A]: where each part is
//     looked for (TUNE as Pull it out of a mix's tune).
//   HARMONICS 8, EACH 0.8 [A]: as Pull it out of a mix finds the tune.
//   QUIET 0.2 [A]: a frame whose Tune or Bass note is under this share of
//     that part's loudest is not that part (Pull it out of a mix's
//     TUNE_QUIET). CHORD_QUIET 0.15 [A]: a chord note under this share
//     of the Bass's loudest (in the same long frames) is not a chord note.
//   CHORD_FRAME_S 0.372 [A]: 16,384 samples, bins 2.7 Hz apart [C], so C3
//     and C#3 (7.8 Hz apart) are three bins apart; held chords lose little
//     to the length. A step is an eighth of it, 46 ms [C].
//   PARTIALS 16, STRONG 0.05, FIT_SHARE 0.25 [A]: a note's own sound is
//     fitted to its harmonics over 5% of its loudest, by the level a
//     quarter of the way up their spread (a median is pulled up where half
//     the harmonics hold another note, as an octave's do); powers 0 to 3.
//   OWN 0.3 [A]: a chord note's first harmonic is at least this share of
//     its loudest in the first four (else it is the sound of the notes
//     above it: C3 under C4 and G4).
//   CHORD_HELD 2 beats, GAP_S 0.3, DIP 0.15 [A]: a chord note holds two
//     beats or more, through gaps of 0.3 s; dipping under 0.15 of its
//     loudest for two frames and starting again at a mark, it is played
//     again.
//   BLIP 1.6 steps [A]: a Bass note shorter than this starting within a
//     step after a hit is the drum's sound (measured: a kick's tail read
//     as a Bass note 0.5 to 1.5 steps long [M, these recordings]).
//   RING_S 0.3 [A]: a kick's ring (the test kick sounds for 0.3 s, fading
//     by a factor of e every 0.12 s); a note under the note after it,
//     starting and ending in it (and a frame), is the kick's sound
//     (measured: up to 265 ms, 2.7 steps at 155 bpm [M, these recordings
//     with chords]).
//   MIN_FRAMES 3 [A]: a note shorter than three frames, 70 ms [C], is left
//     out (a sixteenth at 160 beats a minute is 94 ms [C: 60 / 160 / 4]),
//     unless it starts on a mark on the grid, within a frame (23 ms [C]) of
//     a sixteenth or a sixteenth triplet. GLITCH_FRAMES 2 [A]: one frame
//     alone (23 ms) is a glitch, joined to the note it touches before it.
//   RISE_S 0.046, STEADY_RISE 2, DRIFT_CENTS 100 [A]: a hit is a note
//     starting where, over the 46 ms before and after it, the steady part
//     grows at least twice as much as the part spread across pitch, and
//     the loudest bin it adds (93 ms frames, at 0, 23 and 46 ms, under
//     PEAK_HZ 4,000) stays within a semitone. NO_DRUMS 0.2 [A]: where a
//     fifth of the hits or more are notes, none are drums [M, 1 December
//     2026, on one recording a theme: 22% to 94% of the hits read as notes
//     in the four with no drums, 2% to 11% in the four with drums].
//   SOUNDING_MOST 6, SOUNDING_FLOOR 0.05 [A]: the notes read in a frame,
//     the quieter under 5% of the loudest left out; TUNE_MOST 4 [A]: then
//     the Tune's range alone to four notes there (low notes read from a
//     bass's sound can fill the first six). The first harmonic of its
//     own is judged in the frame as it was before any take-out: a C5 over
//     an A2 bass lost its first harmonic to the bass's fifth (C#5, 2.5
//     bins away) and read as C6 [M, 1 December 2026]; and a take-out only
//     touches the partials a note has (STRONG of its loudest), as round a
//     low note's weak high partials it emptied most of the spectrum above
//     (a held F#5 vanished under an F2 bass) [M, same day].
//   HIGH_SHARE 0.3, KEEP_SHARE 0.05 [A]: the Tune's notes are those at
//     least 0.3 of the frame's loudest; the note it had holds while it
//     is still 0.05 of it. LINE_COST [A]: what the Tune's line gains and
//     pays (tuneLine); chosen of four sets by the known-answer pieces'
//     Tune F [M, 2 December 2026: 0.46 to 0.48, the set kept the best,
//     with the Chords' figure unchanged]. LOCAL_S 2 [A]: a new note must be QUIET of the
//     loudest within 2 s either side [M, 1 December 2026: the Keys
//     recording's first note, C5, is 0.12 to 0.17 of the song's loudest
//     tune note].
//   PEDAL 3 beats, PEDAL_TOP 4 beats, UNDER_TOP 0.1, HELD_QUIET 0.05 [A]: a
//     note among the frame's notes (over 0.05 of the loudest, through gaps
//     of GAP_S) for three beats or more is held; one with a note above it
//     in no more than a tenth of its frames is over the others, held from
//     a bar [M, 1 December 2026: the Synthwave melody's long F5 lasts 3.5
//     beats; generated pads held 3.8 beats a chord].
//     THEME_SHARE 0.25 [A]: the Tune has under a
//     quarter of the Bass's notes: the theme is the Bass's. UNDER 3,
//     UNDER_SHARE 0.3 [A]: another line under the Bass is three semitones
//     or more under it and 0.3 of its loudness; OTHER_LINE 0.5 [A]: it is
//     another line where it has half as many notes as the theme or more,
//     most of them not the theme's note names [M, 1 December 2026: on the
//     Orchestra recording a line of 17 notes under a theme of 65 made the
//     song score 28 against 33 with the theme kept in the Bass]. FOLD 55 to 66 [A]: the
//     octaves the theme may be folded into.
//   CHORD_SHORT 0.6 beats, TOGETHER_S 0.19 [A]: a chord note held 0.6 of a
//     beat (a beat as the long frames blur it [M: a chord of 0.475 s read
//     0.38 to 0.42 s]) counts where STRUCK notes, itself among them, start
//     within half a long frame of it. STRUCK 3 [ruled 1 December 2026]:
//     two notes struck together still need two beats (on the Keys
//     recording a hand's notes ringing together for a beat took the
//     Tune's notes). STRUCK_SHORT 0.25 beats [A]: a note over the chord
//     loudness floor for a step (a sixteenth, the shortest the song can
//     write) counts among those struck, though under CHORD_SHORT it is not
//     kept [M, 1 December 2026, the generated chords struck for a beat:
//     the quietest note of a chord reads 0.24 to 0.3 of a beat; at 0.3
//     the chords found were 8 of 24, at 0.25 and 0.2 10 of 24, none extra].
//   SNAP_S 0.06 [A]: a mark within this of a note's first frame is its start.
//   LATE_S 0.15 [A]: a Tune or Bass note not on a mark starts on the latest
//     mark up to this before it (after the note before it started): a
//     piano's or a pizzicato's note ringing on hid the next note's start
//     for 0.1 to 0.15 s [M, 1 December 2026, the known-answer K. 545 and
//     Mountain King pieces of scripts/benchmark-copy-song.js].
//     Also: a Tune note on a mark that the next note, off every mark and
//     no octave from it, follows within this is the next note's start
//     misread (a clarinet's attack lets a held chord note under it be read
//     first, for 0.07 to 0.15 s [M, 2 December 2026, Mountain King]).
//     And: a Tune note's start goes back at most this to where its own
//     level begins to rise (riseStarts).
//   HELD_OVER 1.5, HELD_OCTAVE 0.7, HELD_ALONE 0.2 [A]: a held note (a
//     chord's, a pedal's) is free for the Tune in a frame where its level
//     is 1.5 of its median over the run or more, and 1.5 of the median
//     rise of the other held notes sounding (1 at least); where the note
//     an octave over it is under 0.7 of it; and where no other free note
//     0.2 as loud or more sounds, its own harmonics aside (the melody is
//     the held note). [M, 2 December 2026, the known-answer pieces: joy's
//     trumpet doubles the chords' D4, F#4 and A4, which were left out of
//     the Tune as held, so the line took their harmonics (E6, D6) or
//     rested. Tune F mean 0.587 -> 0.619 (joy 0.27 -> 0.44, Mountain 0.54
//     -> 0.55, K. 545 0.70 -> 0.71, band 0.90 -> 0.89, folk 0.53 -> 0.52).
//     Without the last condition HELD_OVER 1.2 gave 0.660 (joy 0.52), but
//     a melody over an Alberti left hand took 5 extra notes and one over
//     held pads a pad note (the tests' limits 3 and 0); without the
//     octave guard the band fell to 0.85 (a melody's E5 grew the held E4
//     under it).]
//   RISE_FROM 0.1, RISE_PEAK 3 frames [A]: a Tune note's rise starts at
//     the first frame of those back from its start whose level stays a
//     tenth or more of its most over its first 3 frames [M, 2 December
//     2026, the known-answer pieces: folk's violin, its marks 0.07 to 0.13
//     s late, Tune F 0.27 -> 0.52 (late starts 30 -> 4); RISE_FROM 0.05
//     0.44 and 0.2 0.46 there; RISE_PEAK 6 the same as 3]. A note on a
//     mark moves only where its rise is more than a frame before it [M,
//     the same day: moved by any amount, K. 545's piano runs lost a
//     sixteenth, 0.69 -> 0.67; by over 0.05 s, folk 0.46].
//   HARM_COUNT 6, HARM_FEWEST 3, HARM_SHARE 0.15, HARM_PART 0.6,
//     HARM_FROM_HZ 30, HARM_TOP_HZ 1,000 [A]: a low hit is a plucked note
//     where 3 of the first 6 harmonics on one fundamental (it among them)
//     are sharp peaks 0.15 of the loudest or more, holding 0.6 of what the
//     hit adds under 1 kHz, and the fundamental holds within a semitone
//     over RISE_S; a Bass note of that pitch starting on it is not taken
//     for a kick's ring (measured: the pizzicato Bass of the known-answer
//     Mountain King read every start as a kick and kept 1 note in 30).
//   RESTART 1.3 [A]: a mark inside a note starts it again only where the
//     part grows this much louder (a drum's mark leaves it as it is).
//   END_SHARE 0.3, END_LOOK 0.1 s [A]: a Bass note ends at the next note,
//     or where its own level falls under 0.3 of its loudest in its first
//     0.1 s; chosen of 0.2 to 0.5 by the known-answer pieces' Bass F with
//     offsets [M, 2 December 2026: 0.04 before; 0.14, 0.13, 0.12 and 0.10
//     at 0.2, 0.3, 0.4 and 0.5; 0.3 the best that lowered no piece's
//     chords]. The Tune's notes end where the next starts: the same rule
//     there lowered its F with offsets (0.37 to 0.35) [M, same day].
//   STRUCK_AGAIN 3, STRUCK_BEFORE 2 frames, STRUCK_AFTER 6 frames [A]: a
//     mark inside a Bass note splits it where the note's own level grows
//     three times over its least in the two frames before; chosen of 2 to
//     4 by the known-answer pieces' Bass F [M, 2 December 2026: mean 0.486
//     before; over three frames before, 0.49 at 2 (K. 545 0.68 to 0.65),
//     0.49 at 2.5, 0.50 at 3 and at 4; over two, 0.50 at 3.5 and 4, 0.504
//     at 3, the best; over one, 0.50 at 3]. Measured on those pieces: a Bass note struck again grew 3.2
//     to 6.0 times there, a drum's or a tune's mark inside a held note 1.0
//     to 1.2 [M, same day].
//   RESTART also judges a new low note at a start while the held one
//     still sounds (lowAtStart): it must grow by 1.3 over the frame
//     before [M, 2 December 2026: Bass F with offsets 0.14 to 0.16 mean,
//     Bass F unchanged or up on every piece]. The held note's octave taken
//     as the same note was tried and not kept (the band's Bass 0.43 to
//     0.38) [M, same day].
//   NAME_NEAR 0.5 semitones, NAME_FIRST 0.3 [A]: a low peak is named by
//     the note, of the one it reads and those a semitone either side,
//     whose first 8 harmonics lie best on the frame's peaks (harmonicFit):
//     a peak half a semitone or more off a harmonic counts nothing there,
//     and the first harmonic counts 0.3 of a full share (its bin is a
//     semitone wide down here and a note beside it pulls it). Measured
//     [M, 2 December 2026, the known-answer pieces]: the lowest peak read
//     alone named a slow string's G2 and D3 a semitone flat on 19 of the
//     folk piece's 21 starts, and Mountain's pizzicato F#3 as G3 (a chord
//     note's G3 lies on its first harmonic; its own second, fourth and
//     sixth lie on F#3's). Chosen by the Bass F (mountain, K. 545, joy,
//     band, folk): with the whole harmonic sum (`levels`) instead 0.50,
//     0.56, 0.57, 0.52, 0.51 (K. 545 lost B2s to C3 and A#2); NAME_FIRST
//     at NAME_NEAR 0.5: 1 gives 0.46, 0.69, 0.62, 0.51, 0.51; 0.5 gives
//     0.49, 0.69, 0.64; 0.3 gives 0.50, 0.68, 0.64; 0.15 gives 0.52, 0.65,
//     0.67; NAME_NEAR at 0.3: 0.7 gives 0.50, 0.68, 0.63; 0.35 gives 0.50,
//     0.68, 0.67, the best, but the band at 155 bpm under C, Am, F and G
//     then loses a Bass note (7 of 8, 1 extra; a test here); 0.25 gives
//     0.47, 0.65, 0.67 (band and folk 0.51 to 0.52 throughout). A missing first harmonic an octave down
//     (Mountain's B2, read B3) is not found this way: the octave below's
//     odd harmonics measured 0.04 to 0.31 of the note's fit there, and
//     0 to 2.9 under notes read right in the other pieces.
//   SUB_FIRST 0.1, SUB_THIRD 0.3, SUB_FIFTH 0.2 [A]: a Tune note is the
//     octave below's where that note's third and fifth harmonics stand
//     0.3 and 0.2 of the note read (that note's second) or more and its
//     first 0.1 or more; the twelfth below's where its second and fourth
//     stand 0.3, its fifth 0.2 and its first 0.1 of the note read (its
//     third). On the known-answer pieces [M, 2 December 2026, the frames
//     of each Tune note]: the third 0.3 and the fifth 0.2 or more under
//     91% of the frames read an octave up on joy, 99% on the band, 79% on
//     folk, 14% on Mountain, 8% on K. 545, and under 0 to 9% of those read
//     right (Mountain 9%, K. 545 1%, the rest 0).
//   OVERTONES 12, 19, 24, 28, 31, 34, 36 semitones [C: the 2nd to 8th
//     harmonics, 12 log2 of 2 to 8, rounded]: a Tune note on one of these
//     over a note in the frame twice as loud or more (OVERTONE_SHARE 0.5
//     [A]) is that note's sound, not the line: a violin's B6 over its B4
//     measured 0.3 to 0.44 of it [M, 2 December 2026, folk]; at no share
//     a melody an octave and a twelfth over an Alberti left hand was lost
//     (a test here).
//   KEY_NEAR 0.01 [A]: keys whose count is within 1% of the best are told
//     apart by the Bass (keyOf). On the known-answer pieces [M, 2 December
//     2026] Mountain's B minor and F# minor counted the same and the
//     band's A minor and C major within 0.5%; at 0.02 one BabySlakh song's
//     key was lost (Track00017), at 0.005 the band's was not found.
//   LOW_HZ 400, HIGH_HZ 4,000 [A]; KICK_LOW 0.6, HAT_HIGH 0.85 [A]: shares
//     of a hit's sound under and over them for a kick and a hi-hat.
//   MID_NOISY 0.12, HAT_SHARE 0.8, SNARE_NOISY 0.45 [A]: how noisy (the
//     spectral flatness of what the hit adds, NOISE_FLOOR 1e-4 of the
//     band's mean the least a bin counts) the middle may be for a kick; a hit 0.8 over 4 kHz is a hi-hat where
//     its middle is under 0.45 noisy. Measured [M, 2 December 2026]: in
//     recorded kits kicks 0.007 and 0.034, snares 0.059 to 0.48 (two with
//     0.69 and 0.76 of their sound under 400 Hz), a closed hi-hat 0.82
//     over 4 kHz with 0.30; the test kit's snare in a band 0.80 over with
//     0.55; MID_NOISY chosen of 0.08 to 0.15 by the known-answer pieces'
//     drums (kick 0.80 to 0.86, snare 0.45 to 0.81 at 0.12). The noise of
//     the band over 4 kHz did not tell hi-hats from kicks in a mix (0.08
//     to 0.26 against 0.21), so it is not used. KICK_ONLY 0.95 [A]: a hit
//     this much under 400 Hz is a kick whatever its middle (the synthesised
//     kicks of the BabySlakh songs: a third of them 0.12 noisy or more in
//     the middle, their sound 0.98 low; their snares 0.85 [M, same day];
//     chosen of 0.9 to 1 by those hits: kicks 184 of 196 and snares 47 of
//     75 read right, against 189 and 0 by where the sound lies alone).
//   HIT_FLOOR 0.05 [A]: a hit whose sound is under this share of the
//     loudest hit's is not a drum (a note's own start), unless HAT_HIGH of
//     it lies over HIGH_HZ and it is this share of the loudest hit's sound
//     there: a hi-hat is weighed against the hits' high sound, not the
//     kick's whole (the known-answer band's hi-hats were all dropped, F 0
//     against 0.34 after [M, 1 December 2026]).
//   BPM 80 to 160 [A]: one octave of tempo, so the step that fits is one
//     tempo (a grid twice as fine fits as well).
//   START_SHARE 0.01 [A]: the recording first sounds at its first sample
//     over this share of its peak (-40 dB, C).
//   ROWS 64 [A]: four bars of 4/4 a block, as MIDI import makes them.
//   OFF_GRID 0.25 [A]: a note or hit more than a quarter step from its
//     step is counted as moved to it.
//   The key: the home note counted 0.5 again and its fifth 0.25 [A], as
//     the converter tool (scripts/convert-recordings.js) reads it.
//   RENDER_PIECE 4,096 samples [A]: How close renders the song this much
//     at a time, 93 ms of sound at 44,100 a second [C], a step of the
//     paced work.
//   The paced work: chunks of about 50 ms [A] (App.core.PACED_CHUNK_MS); the longest
//     step between yields on a 3-minute recording 85 ms [M, 1 December
//     2026, Node on the build PC].
//   Repeats: a repeat that differs by NEAR_MOST 2 notes or fewer in a block
//     [A: import-export.md 10.6, ruled 1 December 2026] is played as the
//     pattern it repeats; a part counts as a near repeat only where it
//     shares SHARED_LEAST 4 notes or more with it [A: twice the most that
//     may differ, so a nearly empty block is never a repeat of an empty one].
'use strict';
(function () {
  var App = window.App = window.App || {};
  var conversion = App.conversion = App.conversion || {};
  var A = App.analysis;
  var core = App.core;

  var FRAME_S = 0.093;
  var LEAST_RATE = 44100;
  var BASS = [28, 55];
  var TUNE = [60, 96];
  var CHORD = [48, 84];
  var HARMONICS = 8;
  var EACH = 0.8;
  var QUIET = 0.2;
  var CHORD_QUIET = 0.15;
  var CHORD_MOST = 3;
  var CHORD_HELD = 2;
  var CHORD_SHORT = 0.6;
  var TOGETHER_S = 0.19;
  var STRUCK = 3;
  var STRUCK_SHORT = 0.25;
  var CHORD_FRAME_S = 0.372;
  var GAP_S = 0.3;
  var BLIP = 1.6;
  var RING_S = 0.3;
  var OWN = 0.3;
  var DIP = 0.15;
  var PARTIALS = 16;
  var STRONG = 0.05;
  var FIT_SHARE = 0.25;
  var NEAR = Math.pow(2, 1 / 24);
  var MIN_FRAMES = 3;
  var TUNE_MOST = 4;
  var HIGH_SHARE = 0.3;
  // The Tune's line (tuneLine): what a frame's own note gains (its
  // loudness against the frame's loudest, its height over the lowest
  // there by octaves) and what a change costs (any change, its leap by
  // octaves up to one, its change in loudness; to or from a rest).
  var LINE_COST = { loud: 1, high: 1, rest: 3, edge: 1, move: 1, leap: 2, steady: 0.5 };
  var SOUNDING_MOST = 6;
  var SOUNDING_FLOOR = 0.05;
  var KEEP_SHARE = 0.05;
  var PEDAL = 3;
  var PEDAL_TOP = 4;
  var UNDER_TOP = 0.1;
  var HELD_QUIET = 0.05;
  var LOCAL_S = 2;
  var THEME_SHARE = 0.25;
  var UNDER = 3;
  var OTHER_LINE = 0.5;
  var FOLD = [55, 66];
  var UNDER_SHARE = 0.3;
  var GLITCH_FRAMES = 2;
  var SNAP_S = 0.06;
  var LATE_S = 0.15;
  var RESTART = 1.3;
  var LOW_HZ = 400;
  var HIGH_HZ = 4000;
  var KICK_LOW = 0.6;
  var HAT_HIGH = 0.85;
  var HIT_FLOOR = 0.05;
  var NOISE_FLOOR = 1e-4;
  var MID_NOISY = 0.12;
  var HAT_SHARE = 0.8;
  var SNARE_NOISY = 0.45;
  var KICK_ONLY = 0.95;
  var RISE_S = 0.046;
  var STEADY_RISE = 2;
  var DRIFT_CENTS = 100;
  var PITCH_LOOK = [0, 0.023, 0.046];
  var PEAK_HZ = 4000;
  var NO_DRUMS = 0.2;
  var HARM_SHARE = 0.15;
  var HARM_FROM_HZ = 30;
  var HARM_COUNT = 6;
  var HARM_FEWEST = 3;
  var HARM_PART = 0.6;
  var HARM_TOP_HZ = 1000;
  var BPM = [80, 160];
  var ROWS = 64;
  var OFF_GRID = 0.25;
  var STEPS_A_BEAT = 4;
  var SILENT = 1e-4;
  var START_SHARE = 0.01;
  var SCALE_MAJOR = [0, 2, 4, 5, 7, 9, 11];
  var SCALE_MINOR = [0, 2, 3, 5, 7, 8, 10];
  var RENDER_PIECE = 4096;
  var SHORTEST_S = 1;
  var FEWEST_MARKS = 4;
  var LOW_FROM_HZ = 30;
  var LOW_TOP_HZ = 250;
  var LOW_PEAK = 0.25;
  var LOW_KEEP = 0.03;
  var LOW_H2 = 0.1;
  var LOW_QUIET = 0.1;
  var END_SHARE = 0.3;
  var END_LOOK = 0.1;
  var NAME_NEAR = 0.5;
  var NAME_FIRST = 0.3;
  var OVERTONES = [12, 19, 24, 28, 31, 34, 36];
  var OVERTONE_SHARE = 0.5;
  var KEY_NEAR = 0.01;
  var RISE_FROM = 0.1;
  var RISE_PEAK = 3;
  var HELD_OVER = 1.5;
  var HELD_OCTAVE = 0.7;
  var HELD_ALONE = 0.2;
  var SUB_FIRST = 0.1;
  var SUB_THIRD = 0.3;
  var SUB_FIFTH = 0.2;
  var STRUCK_AGAIN = 3;
  var STRUCK_BEFORE = 2;
  var STRUCK_AFTER = 6;
  var ATTACK_S = 0.07;
  var NEAR_MOST = 2;
  var SHARED_LEAST = 4;
  var PARTS = ['tune', 'chords', 'bass', 'drums'];

  var hzOf = function (m) { return 440 * Math.pow(2, (m - 69) / 12); };

  // ---- the drums --------------------------------------------------------

  // A hit's sound by band: how much each band (under LOW_HZ, between, from
  // HIGH_HZ) grows from the 46 ms just before it to the 46 ms after it
  // starts, so a sound held through the hit (a chord, a bass note) is not
  // taken for part of it. -> { energy, low, high, midNoise } (the growth,
  // how noisy it is between LOW_HZ and HIGH_HZ, and the
  // low and high bands' shares of it)
  function bandsOf(x, rate, from, size, w) {
    var re = new Float64Array(size);
    var im = new Float64Array(size);
    for (var i = 0; i < size; i++) re[i] = from + i >= 0 && from + i < x.length ? x[from + i] * w[i] : 0;
    A.fft(re, im);
    var b = [0, 0, 0];
    var bins = new Float64Array(size / 2 + 1);
    for (var k = 1; k <= size / 2; k++) {
      var hz = k * rate / size;
      bins[k] = re[k] * re[k] + im[k] * im[k];
      b[hz < LOW_HZ ? 0 : hz >= HIGH_HZ ? 2 : 1] += bins[k];
    }
    b.bins = bins;
    return b;
  }
  // How noisy a band of a power spectrum is: its spectral flatness (the
  // geometric mean over the arithmetic mean, 0 for one pure tone, 1 for
  // white noise), each bin floored at NOISE_FLOOR of the band's mean.
  function noisiness(p, rate, size, from, to) {
    var a = Math.max(1, Math.ceil(from * size / rate));
    var z = Math.min(p.length - 1, Math.floor(to * size / rate));
    var sum = 0;
    for (var k = a; k <= z; k++) sum += p[k];
    var mean = sum / Math.max(1, z - a + 1);
    if (!(mean > 0)) return 0;
    var logs = 0;
    for (k = a; k <= z; k++) logs += Math.log(Math.max(p[k], NOISE_FLOOR * mean));
    return Math.exp(logs / (z - a + 1)) / mean;
  }
  function bandsAt(x, rate, at) {
    var size = A.sizeFor(rate, 0.046);
    var w = A.hann(size);
    var from = Math.round(at * rate);
    var after = bandsOf(x, rate, from, size, w);
    var before = bandsOf(x, rate, from - size, size, w);
    var rise = after.map(function (v, i) { return Math.max(0, v - before[i]); });
    var all = rise[0] + rise[1] + rise[2];
    var grown = new Float64Array(after.bins.length);
    for (var k = 0; k < grown.length; k++) grown[k] = Math.max(0, after.bins[k] - before.bins[k]);
    return { energy: all, low: all > 0 ? rise[0] / all : 0, high: all > 0 ? rise[2] / all : 0,
      midNoise: noisiness(grown, rate, size, LOW_HZ, HIGH_HZ) };
  }

  // The loudest bin of what a sound adds at `at` (its spectrum less the
  // spectrum just before it), at the start and PITCH_LOOK later. -> [hz]
  function risingPeaks(x, rate, at) {
    var size = A.sizeFor(rate, FRAME_S);
    var w = A.hann(size);
    var from = Math.round(at * rate);
    var spectrum = function (start) {
      var re = new Float64Array(size);
      var im = new Float64Array(size);
      for (var i = 0; i < size; i++) re[i] = start + i >= 0 && start + i < x.length ? x[start + i] * w[i] : 0;
      A.fft(re, im);
      var m = new Float64Array(size / 2);
      for (var k = 0; k < size / 2; k++) m[k] = Math.sqrt(re[k] * re[k] + im[k] * im[k]);
      return m;
    };
    var before = spectrum(from - size);
    var binHz = rate / size;
    return PITCH_LOOK.map(function (s) {
      var after = spectrum(from + Math.round(s * rate));
      var top = 0;
      var at2 = -1;
      for (var k = 3; k < PEAK_HZ / binHz; k++) { var v = after[k] - before[k]; if (v > top) { top = v; at2 = k; } }
      return at2 > 0 ? at2 * binHz : null;
    });
  }

  // Whether a hit is a note's start: what it adds holds steady (the steady
  // part grows at least STEADY_RISE times as much as the part spread across
  // pitch) and its pitch stays within DRIFT_CENTS over its first frames. A
  // drum's start is noisy (the spread part grows most) or falls in pitch.
  function pitchedStart(x, steady, perc, rate, at) {
    var n = Math.round(RISE_S * rate);
    var a = Math.round(at * rate);
    var rise = function (y) { var b = A.rmsOf(y, a - n, a); var f = A.rmsOf(y, a, a + n); return Math.max(0, f * f - b * b); };
    var p = rise(perc);
    var s = rise(steady);
    if (!(s >= STEADY_RISE * p) || s <= 0) return false;
    var peaks = risingPeaks(x, rate, at);
    if (peaks.some(function (hz) { return hz === null; })) return false;
    return peaks.every(function (hz) { return Math.abs(1200 * Math.log(hz / peaks[0]) / Math.LN2) <= DRIFT_CENTS; });
  }

  // Whether a low hit is a note starting, and its fundamental: what it adds
  // has a harmonic series on a fundamental from HARM_FROM_HZ to LOW_HZ
  // (HARM_FEWEST of its first HARM_COUNT harmonics, the fundamental among
  // them, sharp peaks HARM_SHARE of the loudest or more) that holds
  // HARM_PART of what it adds under HARM_TOP_HZ; a kick's tone is a lone
  // falling partial. `later`: what it adds that many seconds on, against
  // the same sound before it. -> Hz, or 0
  function harmonicLow(x, rate, at, later) {
    var size = A.sizeFor(rate, FRAME_S);
    var w = A.hann(size);
    var from = Math.round(at * rate);
    var spectrum = function (start) {
      var re = new Float64Array(size);
      var im = new Float64Array(size);
      for (var i = 0; i < size; i++) re[i] = start + i >= 0 && start + i < x.length ? x[start + i] * w[i] : 0;
      A.fft(re, im);
      var m = new Float64Array(size / 2);
      for (var k = 0; k < size / 2; k++) m[k] = Math.sqrt(re[k] * re[k] + im[k] * im[k]);
      return m;
    };
    var before = spectrum(from - size);
    var after = spectrum(from + Math.round((later || 0) * rate));
    var binHz = rate / size;
    var add = function (k) { return k > 0 && k < after.length ? Math.max(0, after[k] - before[k]) : 0; };
    // A harmonic: the loudest rise within 2% of h times the fundamental,
    // a peak over the bins two either side of it.
    var harmonicAt = function (c) {
      var r = Math.max(1, Math.round(c * 0.02));
      var best = 0;
      var bk = -1;
      for (var d = -r; d <= r; d++) { var v = add(c + d); if (v > best) { best = v; bk = c + d; } }
      if (bk < 0) return 0;
      return best > add(bk - 2) && best > add(bk + 2) && best > add(bk - 1) && best >= add(bk + 1) ? best : 0;
    };
    for (var k = Math.max(2, Math.round(HARM_FROM_HZ / binHz)); k < LOW_HZ / binHz; k++) {
      var hs = [];
      var top = 0;
      for (var h = 1; h <= HARM_COUNT; h++) { var v = harmonicAt(Math.round(h * k * binHz / binHz)); hs.push(v); if (v > top) top = v; }
      if (!(top > 0)) continue;
      var count = hs.filter(function (v) { return v >= HARM_SHARE * top; }).length;
      if (count < HARM_FEWEST || hs[0] < HARM_SHARE * top) continue;
      // Most of what the hit adds under HARM_TOP_HZ lies on those harmonics.
      var on = 0;
      var all = 0;
      var near = {};
      for (h = 1; h <= HARM_COUNT; h++) for (var e = -2; e <= 2; e++) near[h * k + e] = true;
      for (var j = 1; j < HARM_TOP_HZ / binHz; j++) { var p = add(j) * add(j); all += p; if (near[j]) on += p; }
      if (all > 0 && on >= HARM_PART * all) return k * binHz;
    }
    return 0;
  }

  // A hit's kind by where its sound lies and how noisy its middle is: a
  // kick's sound lies low with a middle that is not noise (or lies
  // almost all low); a snare's
  // middle is noise, however much body it has under it; a hi-hat's sound
  // lies over HIGH_HZ, and where a little less of it does, its middle is
  // not a snare's noise. -> 'kick' | 'snare' | 'hat'
  function kindOf(h) {
    if (h.low >= KICK_LOW && (h.midNoise < MID_NOISY || h.low >= KICK_ONLY)) return 'kick';
    if (h.high >= HAT_HIGH || (h.high >= HAT_SHARE && h.midNoise < SNARE_NOISY)) return 'hat';
    return 'snare';
  }

  function drumHits(rec) { return A.run(drumHitsSteps(rec)); }
  function* drumHitsSteps(rec) {
    var perc = yield* A.takeFromMixSteps(rec, 'drums');
    var marks = (yield* A.findNotesSteps(perc)).marks;
    var hits = [];
    for (var j = 0; j < marks.length; j++) {
      var bd = bandsAt(perc.samples, perc.rate, marks[j].start);
      hits.push({ at: marks[j].start, energy: bd.energy, low: bd.low, high: bd.high, midNoise: bd.midNoise });
      if (j % 16 === 15) yield;
    }
    var loudest = 0;
    var loudestHigh = 0;
    hits.forEach(function (h) { if (h.energy > loudest) loudest = h.energy; if (h.energy * h.high > loudestHigh) loudestHigh = h.energy * h.high; });
    var kept = [];
    var other = 0;
    hits.forEach(function (h) {
      // A hi-hat is judged against the other hits' sound over HIGH_HZ (a
      // kick's is far louder in all).
      if (h.energy < HIT_FLOOR * loudest) {
        if (!(h.high >= HAT_HIGH && h.energy * h.high >= HIT_FLOOR * loudestHigh)) { other++; return; }
        // Kept as a hi-hat only: not counted for the tempo or in judging
        // whether the recording has drums (a bow's or a breath's noise is
        // as quiet and as high).
        h.quiet = true;
      }
      h.drum = kindOf(h);
      kept.push(h);
    });
    // A hit with a clear pitch is a note starting, not a drum. Where
    // NO_DRUMS or more of the hits are, the recording has no drums at all
    // (the rest are notes whose start reads less clearly).
    var steady = new Float32Array(rec.samples.length);
    for (var i = 0; i < steady.length; i++) steady[i] = rec.samples[i] - perc.samples[i];
    var notes = [];
    for (var q = 0; q < kept.length; q++) {
      kept[q].pitched = pitchedStart(rec.samples, steady, perc.samples, rec.rate, kept[q].at);
      // Its fundamental must hold a semitone over RISE_S (a kick's falls).
      var f0 = kept[q].low >= KICK_LOW ? harmonicLow(rec.samples, rec.rate, kept[q].at) : 0;
      var f1 = f0 > 0 ? harmonicLow(rec.samples, rec.rate, kept[q].at, RISE_S) : 0;
      kept[q].harmonic = f1 > 0 && Math.abs(12 * Math.log(f1 / f0) / Math.LN2) <= 1 ? f0 : 0;
      if (kept[q].pitched) notes.push(kept[q]);
      yield;
    }
    var loud = kept.filter(function (h) { return !h.quiet; });
    var none = loud.length > 0 && notes.length >= NO_DRUMS * loud.length;
    var each = kept.filter(function (h) { return !h.pitched; });
    var drums = none ? [] : each;
    return { hits: drums, other: other, pitched: notes.length, none: none, each: each.filter(function (h) { return !h.quiet; }), starts: loud.map(function (h) { return h.at; }), all: loud,
      notes: kept.filter(function (h) { return h.harmonic > 0; }).map(function (h) { return { at: h.at, hz: h.harmonic }; }) };
  }

  // ---- the tempo --------------------------------------------------------

  // The step the times fall on most evenly, its bpm between BPM[0] and
  // BPM[1], and where its grid lies: -> { bpm, step (seconds), origin }
  function tempoOf(times, weights, given, sounds) {
    var fit = function (bpm) {
      var step = 60 / bpm / STEPS_A_BEAT;
      var re = 0;
      var im = 0;
      var sum = 0;
      times.forEach(function (t, i) {
        var a = 2 * Math.PI * t / step;
        re += weights[i] * Math.cos(a);
        im += weights[i] * Math.sin(a);
        sum += weights[i];
      });
      return { bpm: bpm, step: step, score: Math.sqrt(re * re + im * im) / Math.max(1e-12, sum), phase: Math.atan2(im, re) };
    };
    var best = null;
    if (given) best = fit(given);
    else {
      for (var b = BPM[0]; b < BPM[1]; b += 0.1) { var f = fit(b); if (!best || f.score > best.score) best = f; }
      // A whole number of beats a minute where one is as good.
      var whole = fit(Math.round(best.bpm));
      if (whole.score >= best.score * 0.98) best = whole;
    }
    var origin = best.phase / (2 * Math.PI) * best.step;
    // The grid's first step on the step nearest where the recording first
    // sounds (a hit at the very start has no rise before it to be found by).
    var first = Math.min(sounds, Math.min.apply(null, times));
    origin += Math.round((first - origin) / best.step) * best.step;
    return { bpm: best.bpm, step: best.step, origin: origin };
  }

  // ---- the notes --------------------------------------------------------

  function salienceOf(mag, share, frame, bins, binHz, midi) {
    var hz = hzOf(midi);
    var sum = 0;
    var weight = 1;
    for (var h = 1; h <= HARMONICS; h++) {
      var c = Math.round(h * hz / binHz);
      if (c >= bins - 1) break;
      var best = 0;
      for (var d = -1; d <= 1; d++) {
        var v = mag[frame][c + d] * share[frame][c + d];
        if (v > best) best = v;
      }
      sum += weight * best;
      weight *= EACH;
    }
    return sum;
  }

  // A note's partials in one frame's row: [{ c (bin), p (peak) }], the first
  // up to PARTIALS below the top bin.
  function partialsOf(row, hz, bins, binHz) {
    var out = [];
    for (var h = 1; h <= PARTIALS; h++) {
      var e = h * hz / binHz;
      var c = Math.round(e);
      if (c >= bins - 1) break;
      out.push({ h: h, c: c, p: Math.max(row[Math.floor(e)], row[Math.ceil(e)]) });
    }
    return out;
  }

  // How loud each partial of one note is, by the smoothest fit to them all:
  // a level falling as one over the partial's number to a power, the level
  // and the power those that fit the strong partials best. A partial
  // louder than the fit holds another note's sound too; the excess is left.
  function modelOf(parts) {
    var top = 0;
    parts.forEach(function (x) { if (x.p > top) top = x.p; });
    var strong = parts.filter(function (x) { return x.p >= STRONG * top; });
    if (strong.length < 2) return parts.map(function (x) { return x.p; });
    var best = null;
    for (var s = 0; s <= 3; s += 0.25) {
      var r = strong.map(function (x) { return x.p * Math.pow(x.h, s); }).sort(function (a, b) { return a - b; });
      var level = r[Math.floor((r.length - 1) * FIT_SHARE)];
      if (!(level > 0)) continue;
      var cost = 0;
      r.forEach(function (v) { cost += Math.abs(Math.log(v / level)); });
      if (!best || cost < best.cost) best = { cost: cost, level: level, s: s };
    }
    if (!best) return parts.map(function (x) { return x.p; });
    return parts.map(function (x) { return Math.min(x.p, best.level * Math.pow(x.h, -best.s)); });
  }

  // Takes one note's sound out of a row, leaving the excess at each
  // partial that another note's sound shares.
  // With `own`, only the partials the note has (STRONG of its loudest or
  // more): where it has none, what lies there is another note's, and is
  // left (a low note's high partials lie a few bins apart, so taking out
  // round each took out the notes high above it).
  function takeOut(row, hz, bins, binHz, own) {
    var parts = partialsOf(row, hz, bins, binHz);
    var model = modelOf(parts);
    var top = 0;
    parts.forEach(function (x) { if (x.p > top) top = x.p; });
    parts.forEach(function (x, i) {
      if (own && x.p < STRONG * top) return;
      var keep = x.p > 0 ? Math.max(0, 1 - model[i] / x.p) : 0;
      var width = Math.max(1.5, x.c * (NEAR - 1));
      for (var k = Math.max(0, Math.floor(x.c - width - 1)); k <= Math.min(bins - 1, Math.ceil(x.c + width + 1)); k++) row[k] *= keep;
    });
  }

  // How loud a note is in a row: its harmonics added, each EACH as much
  // as the one before. With `own`, none where its first harmonic is under
  // OWN of its loudest in the first four (the sound of the notes an
  // octave or a fifth above it, not a note of its own).
  // `whole`: the row the first harmonic is judged in, where it is not the
  // row itself (the frame before any note's sound was taken out: a
  // note's first harmonic a semitone from a lower note's partial loses
  // much of it to that note's take-out).
  function salienceRow(row, bins, binHz, midi, own, whole) {
    var hz = hzOf(midi);
    var by = whole || row;
    var sum = 0;
    var weight = 1;
    var first = 0;
    var top = 0;
    for (var h = 1; h <= HARMONICS; h++) {
      var e = h * hz / binHz;
      if (Math.ceil(e) >= bins - 1) break;
      var p = Math.max(row[Math.floor(e)], row[Math.ceil(e)]);
      var q = Math.max(by[Math.floor(e)], by[Math.ceil(e)]);
      if (h === 1) first = q;
      if (h <= 4 && q > top) top = q;
      sum += weight * p;
      weight *= EACH;
    }
    return own && first < OWN * top ? 0 : sum;
  }

  // Where a peak at bin k lies between bins: a parabola through it and its
  // neighbours on a log scale.
  function between(row, k) {
    var a = Math.log(row[k - 1] + 1e-12);
    var b = Math.log(row[k] + 1e-12);
    var c = Math.log(row[k + 1] + 1e-12);
    var d = a - 2 * b + c;
    return k + (d < 0 ? Math.max(-0.5, Math.min(0.5, 0.5 * (a - c) / d)) : 0);
  }

  // A row's peaks up to bin `top`: [{ at (bin, read between bins), v }].
  function peaksOf(row, top) {
    var out = [];
    for (var k = 1; k < top; k++) if (row[k] > row[k - 1] && row[k] >= row[k + 1]) out.push({ at: between(row, k), v: row[k] });
    return out;
  }

  // How well a note's harmonics lie on a row's peaks: for each of its
  // first HARMONICS, the peak within NAME_NEAR semitones of it, counted
  // less the further it lies off (none at NAME_NEAR), each harmonic EACH
  // as much as the one before and the first NAME_FIRST as much (down here
  // its bin is a semitone wide and a note beside it pulls it; a low
  // string's first harmonic may be weak or lie off).
  function harmonicFit(peaks, hz, binHz) {
    var sum = 0;
    var weight = NAME_FIRST;
    for (var h = 1; h <= HARMONICS; h++) {
      var at = h * hz / binHz;
      var best = 0;
      peaks.forEach(function (p) {
        var off = Math.abs(12 * Math.log(p.at / at) / Math.LN2);
        if (off < NAME_NEAR) best = Math.max(best, p.v * (1 - off / NAME_NEAR));
      });
      sum += weight * best;
      weight = (h === 1 ? 1 : weight) * EACH;
    }
    return sum;
  }

  // The notes the sound under LOW_TOP_HZ holds in one frame: each peak
  // there LOW_KEEP of the loudest there or more whose second harmonic is
  // LOW_H2 of it or more (a kick's tone is one partial alone), its pitch
  // read between bins (a parabola through the peak and its neighbours on
  // a log scale), then named by its whole set of harmonics (harmonicFit).
  // -> [{ note, loud, share, third }], lowest first (third: its third
  // harmonic's level against its own)
  function lowPeaks(row, binHz) {
    var peaks = null;
    var from = Math.max(1, Math.round(LOW_FROM_HZ / binHz));
    var to = Math.round(LOW_TOP_HZ / binHz);
    var top = 0;
    var out = [];
    for (var k = from; k <= to; k++) if (row[k] > top) top = row[k];
    if (!(top > 0)) return out;
    for (k = from; k <= to; k++) {
      var v = row[k];
      if (v < LOW_KEEP * top || v < row[k - 1] || v < row[k + 1]) continue;
      var h2 = 0;
      var at2 = 0;
      for (var j = 2 * k - 1; j <= 2 * k + 1; j++) if (row[j] > h2) { h2 = row[j]; at2 = j; }
      if (h2 < LOW_H2 * v) continue;
      var h3 = 0;
      for (j = 3 * k - 1; j <= 3 * k + 1; j++) if (row[j] > h3) h3 = row[j];
      // Its second a peak of its own, not the slope of a louder note's
      // next to it, or else its third there as well.
      if ((row[at2 - 1] > h2 || row[at2 + 1] > h2) && h3 < LOW_H2 * v) continue;
      var note = Math.round(69 + 12 * Math.log(between(row, k) * binHz / 440) / Math.LN2);
      // Named by its whole set of harmonics (harmonicFit): of the note the
      // peak reads and the notes a semitone either side, the one whose
      // harmonics lie best on the frame's peaks, the note the peak reads
      // where none fits better (a low peak is a semitone wide in the bins
      // and pulled by a note beside it; its higher harmonics lie further
      // apart).
      // (The peaks up to twice the top harmonic looked at: room to spare.)
      if (!peaks) peaks = peaksOf(row, Math.min(row.length - 1, Math.ceil(2 * HARMONICS * LOW_TOP_HZ / binHz)));
      var named = note;
      var most = harmonicFit(peaks, hzOf(note), binHz);
      [note - 1, note + 1].forEach(function (m) { var f = harmonicFit(peaks, hzOf(m), binHz); if (f > most) { most = f; named = m; } });
      note = named;
      var same = out.filter(function (x) { return x.note === note; })[0];
      if (same) { if (v > same.loud) { same.loud = v; same.share = v / top; same.third = h3 / v; } continue; }
      if (note >= BASS[0]) out.push({ note: note, loud: v, share: v / top, third: h3 / v });
    }
    return out;
  }

  // Each frame's Bass and Tune notes, with how loud each is.
  function frameNotes(rec) { return A.run(frameNotesSteps(rec)); }
  function* frameNotesSteps(rec) {
    var size = A.sizeFor(rec.rate, FRAME_S);
    var hop = size / 4;
    var st = yield* A.stftSteps(rec.samples, size, hop);
    var share = yield* A.steadyShareSteps(st);
    var binHz = rec.rate / size;
    var out = [];
    for (var t = 0; t < st.count; t++) {
      var bass = { note: -1, loud: 0 };
      var m;
      var v;
      for (m = BASS[0]; m <= BASS[1]; m++) { v = salienceOf(st.mag, share, t, st.bins, binHz, m); if (v > bass.loud) bass = { note: m, loud: v }; }
      // The Bass's own sound taken out, for a second line under it.
      var row = new Float32Array(st.bins);
      for (var k = 0; k < st.bins; k++) row[k] = st.mag[t][k] * share[t][k];
      if (bass.note >= 0) takeOut(row, hzOf(bass.note), st.bins, binHz);
      // The notes sounding in the frame, from the foot of the Bass's range
      // up: up to SOUNDING_MOST, each the loudest left with a first
      // harmonic of its own, then its sound taken out, so the harmonics of
      // the notes under the tune (a bass, a left hand, a pad) are not
      // taken for the tune's notes. Those in the Tune's range are the
      // notes the Tune may follow.
      var whole = new Float32Array(st.bins);
      for (k = 0; k < st.bins; k++) whole[k] = st.mag[t][k] * share[t][k];
      var left = Float32Array.from(whole);
      var sounding = [];
      for (var c = 0; c < SOUNDING_MOST; c++) {
        var got = { note: -1, loud: 0 };
        for (m = BASS[0]; m <= TUNE[1]; m++) {
          if (sounding.some(function (x) { return x.note === m; })) continue;
          v = salienceRow(left, st.bins, binHz, m, true, whole);
          if (v > got.loud) got = { note: m, loud: v };
        }
        if (got.note < 0 || (sounding.length && got.loud < SOUNDING_FLOOR * sounding[0].loud)) break;
        sounding.push(got);
        takeOut(left, hzOf(got.note), st.bins, binHz, true);
      }
      var cands = sounding.filter(function (x) { return x.note >= TUNE[0]; });
      // Then the Tune's range alone, up to TUNE_MOST there (low notes
      // read from a bass's sound may have filled the first count, and a
      // fading tune note is still the tune's).
      while (cands.length < TUNE_MOST) {
        var more = { note: -1, loud: 0 };
        for (m = TUNE[0]; m <= TUNE[1]; m++) {
          if (sounding.some(function (x) { return x.note === m; })) continue;
          v = salienceRow(left, st.bins, binHz, m, true, whole);
          if (v > more.loud) more = { note: m, loud: v };
        }
        if (more.note < 0 || more.loud < SOUNDING_FLOOR * sounding[0].loud) break;
        sounding.push(more);
        cands.push(more);
        takeOut(left, hzOf(more.note), st.bins, binHz, true);
      }
      // A note read an octave over its own: a sound whose first harmonic
      // is weak (a trumpet's, a violin's) is read by its second, where the
      // octave below's third and fifth harmonics, which a note an octave up
      // does not have, stand SUB_THIRD and SUB_FIFTH of the note read or
      // more, its first SUB_FIRST or more; and the same a twelfth below
      // (a note read by its third). Not where the note below is read in
      // the frame in its own right (then the note read is its harmonic, or
      // a note of its own over it).
      var read = cands.map(function (x) { return x.note; });
      cands = cands.map(function (x) {
        var f0 = hzOf(x.note - 12);
        var at = function (h) { var e = h * f0 / binHz; return Math.ceil(e) >= st.bins ? 0 : Math.max(whole[Math.floor(e)], whole[Math.ceil(e)]); };
        var two = at(2);
        if (x.note - 12 >= TUNE[0] && read.indexOf(x.note - 12) < 0 && two > 0 && at(1) >= SUB_FIRST * two && at(3) >= SUB_THIRD * two && at(5) >= SUB_FIFTH * two) return { note: x.note - 12, loud: x.loud, octave: true };
        f0 = hzOf(x.note - 19);
        var three = at(3);
        if (x.note - 19 >= TUNE[0] && read.indexOf(x.note - 19) < 0 && three > 0 && at(1) >= SUB_FIRST * three && at(2) >= SUB_THIRD * three && at(4) >= SUB_THIRD * three && at(5) >= SUB_FIFTH * three) return { note: x.note - 19, loud: x.loud, octave: true };
        return x;
      }).filter(function (x, i, list) {
        return !list.some(function (y, j) { return j !== i && y.note === x.note && (y.loud > x.loud || (y.loud === x.loud && j < i)); });
      });
      // A second line under the Bass's note, with the Bass's sound out.
      var below = { note: -1, loud: 0 };
      if (bass.note >= 0) {
        for (m = BASS[0]; m <= bass.note - UNDER; m++) { v = salienceRow(row, st.bins, binHz, m, true); if (v > below.loud) below = { note: m, loud: v }; }
        if (below.loud < UNDER_SHARE * bass.loud) below = { note: -1, loud: 0 };
      }
      // How loud each note is in the frame (its harmonics added), from the
      // foot of the Bass's range to the top of the Tune's: a note's level
      // followed through time, to find where it ends (endsOf).
      var levels = [];
      for (m = BASS[0]; m <= TUNE[1]; m++) levels.push(salienceRow(whole, st.bins, binHz, m));
      out.push({ time: t * hop / rec.rate, bass: bass, lows: lowPeaks(whole, binHz), sounding: sounding, cands: cands, under: below, levels: levels });
      yield;
    }
    return out;
  }

  // Each long frame's chord notes: in frames of CHORD_FRAME_S, fine enough
  // in pitch to hold low notes a semitone apart, the steady sound with the
  // Bass's own sound taken out and the Tune left in (a Tune note is told
  // apart by how long it holds), then up to CHORD_MOST + 1 notes, each
  // the loudest left and then taken out. -> [{ time, ref, levels, chords }]
  function chordFrames(rec) { return A.run(chordFramesSteps(rec)); }
  function* chordFramesSteps(rec) {
    var size = A.sizeFor(rec.rate, CHORD_FRAME_S);
    var hop = size / 8;
    var st = yield* A.stftSteps(rec.samples, size, hop);
    var share = yield* A.steadyShareSteps(st);
    var binHz = rec.rate / size;
    var out = [];
    var loudest = function (row, range, skip) {
      var top = 0;
      var at = -1;
      for (var m = range[0]; m <= range[1]; m++) {
        if (skip && skip(m)) continue;
        var v = salienceRow(row, st.bins, binHz, m, true);
        if (v > top) { top = v; at = m; }
      }
      return { note: at, loud: top };
    };
    for (var t = 0; t < st.count; t++) {
      var row = new Float32Array(st.bins);
      for (var k = 0; k < st.bins; k++) row[k] = st.mag[t][k] * share[t][k];
      var bass = loudest(row, BASS);
      if (bass.note >= 0) takeOut(row, hzOf(bass.note), st.bins, binHz);
      var levels = [];
      for (var n = CHORD[0]; n <= CHORD[1]; n++) levels.push(salienceRow(row, st.bins, binHz, n));
      var chords = [];
      for (var c = 0; c < CHORD_MOST + 1; c++) {
        var got = loudest(row, CHORD, function (m) { return chords.some(function (x) { return x.note === m; }); });
        if (got.note < 0) break;
        chords.push(got);
        takeOut(row, hzOf(got.note), st.bins, binHz);
      }
      out.push({ time: t * hop / rec.rate, ref: bass.loud, levels: levels, chords: chords });
      yield;
    }
    return out;
  }

  // One part's notes, one at a time: runs of the same note in loud enough
  // frames, started again by a mark inside them. -> { notes: [{ from, to, note }], short }
  // The mark nearest time t, within SNAP_S; else t.
  function snapped(t, marks) {
    var best = null;
    marks.forEach(function (m) { if (Math.abs(m - t) <= SNAP_S && (best === null || Math.abs(m - t) < Math.abs(best - t))) best = m; });
    return best === null ? t : best;
  }

  // Whether time t lies on the song's grid at a fine step: a sixteenth, or
  // a sixteenth triplet (which holds the eighth triplets), within `near`.
  function onGrid(t, grid, near) {
    var off = function (unit) { var s = (t - grid.origin) / unit; return Math.abs(s - Math.round(s)) * unit; };
    return Math.min(off(grid.step), off(grid.step * STEPS_A_BEAT / 6)) <= near;
  }

  function lineOf(frames, key, marks, frameS, grid, quiet) {
    var loudest = 0;
    frames.forEach(function (f) { if (f[key].loud > loudest) loudest = f[key].loud; });
    var floor = (quiet === undefined ? QUIET : quiet) * loudest;
    var raw = frames.map(function (f) { return f[key].loud >= floor ? f[key].note : -1; });
    // A single frame out of line with its neighbours is put back in line.
    var notes = raw.map(function (n, i) {
      var near = [];
      for (var d = -2; d <= 2; d++) if (i + d >= 0 && i + d < raw.length) near.push(raw[i + d]);
      near.sort(function (a, b) { return a - b; });
      return n === -1 ? -1 : near[near.length >> 1] === -1 ? n : near[near.length >> 1];
    });
    var out = [];
    var short = 0;
    var fast = 0;
    var joined = 0;
    var start = -1;
    // A note shorter than MIN_FRAMES is kept where it starts on the grid
    // (a fast note); one shorter than GLITCH_FRAMES is a glitch, joined to
    // the note it touches before it; the rest are left out.
    var close = function (end) {
      if (start < 0) return;
      var from = frames[start].time;
      var to = frames[end - 1].time + frameS;
      var last = out[out.length - 1];
      if (end - start >= MIN_FRAMES) out.push({ from: from, to: to, note: notes[start] });
      else if (end - start >= GLITCH_FRAMES && grid && snapped(from, marks) !== from && onGrid(snapped(from, marks), grid, frameS)) { out.push({ from: from, to: to, note: notes[start] }); fast++; }
      else if (end - start < GLITCH_FRAMES && last && from - last.to <= frameS / 2) { last.to = to; joined++; }
      else short++;
      start = -1;
    };
    var markAt = 0;
    for (var i = 0; i <= notes.length; i++) {
      var n = i < notes.length ? notes[i] : -1;
      if (start >= 0 && n !== notes[start]) close(i);
      else if (start >= 0) {
        // A mark inside the note starts it again.
        while (markAt < marks.length && marks[markAt] < frames[start].time + SNAP_S) markAt++;
        if (markAt < marks.length && marks[markAt] <= frames[i].time) {
          // Only where the part itself grows louder: a drum's mark is not
          // the note played again.
          var was = frames[Math.max(start, i - 2)][key].loud;
          var now = Math.max(frames[i][key].loud, i + 1 < frames.length ? frames[i + 1][key].loud : 0);
          if (i - start >= MIN_FRAMES && now >= RESTART * was) close(i);
          markAt++;
        }
      }
      if (start < 0 && n !== -1) start = i;
    }
    // Each note starts on the mark nearest its first frame.
    out.forEach(function (x) { x.from = snapped(x.from, marks); });
    return { notes: out, short: short, fast: fast, joined: joined };
  }

  // The line the Tune follows: the line that moves least and keeps a
  // steady loudness, its higher notes favoured. A note held
  // among a frame's notes (a pad's, a pedal's; a melody's notes move) is
  // not the Tune where it is held: under other notes from PEDAL beats,
  // over them (with a note above it in no more than UNDER_TOP of its
  // frames) from PEDAL_TOP (a
  // melody's long note is the highest too, and shorter than a pedal). Of
  // the rest, those at least HIGH_SHARE of the frame's loudest and QUIET
  // of the loudest within LOCAL_S (a soft passage is not judged by a loud
  // one), the note the line had holding while it still sounds
  // (KEEP_SHARE) and no note over it qualifies. A held note is the
  // line's too where the melody plays it over the held sound (HELD_OVER).
  // Sets each frame's `line`. -> the held notes ({ from, to, note, top,
  // level: its median level over the run })
  function tuneLine(frames, beatS) {
    var levelOf = function (f, n) { return (f.levels && f.levels[n - BASS[0]]) || 0; };
    var frameS = frames.length > 1 ? frames[1].time - frames[0].time : 0;
    var loudest = 0;
    frames.forEach(function (f) { f.cands.forEach(function (x) { if (x.loud > loudest) loudest = x.loud; }); });
    var each = frames.map(function (f) { var top = 0; f.cands.forEach(function (x) { if (x.loud > top) top = x.loud; }); return top; });
    var reach = frameS > 0 ? Math.round(LOCAL_S / frameS) : 0;
    var floors = frames.map(function (f, i) {
      var near = 0;
      for (var j = Math.max(0, i - reach); j <= Math.min(frames.length - 1, i + reach); j++) if (each[j] > near) near = each[j];
      return QUIET * near;
    });
    // Runs of each note among the frame's notes, through gaps of GAP_S,
    // with how many frames a note over the floor lies above it.
    var open = {};
    var held = [];
    var close = function (n) {
      var x = open[n];
      var top = x.under <= UNDER_TOP * x.frames;
      var levels = x.levels.slice().sort(function (a, b) { return a - b; });
      if (x.to - x.from >= (top ? PEDAL_TOP : PEDAL) * beatS) held.push({ from: x.from, to: x.to, note: +n, top: top, level: levels[levels.length >> 1] });
      delete open[n];
    };
    frames.forEach(function (f, i) {
      var over = -1;
      f.cands.forEach(function (x) { if (x.loud >= floors[i] && x.note > over) over = x.note; });
      f.cands.forEach(function (x) {
        if (x.loud < HELD_QUIET * loudest) return;
        if (!open[x.note]) open[x.note] = { from: f.time, to: f.time, frames: 0, under: 0, levels: [] };
        var o = open[x.note];
        o.to = f.time + frameS;
        o.frames++;
        o.levels.push(levelOf(f, x.note));
        if (over > x.note) o.under++;
      });
      Object.keys(open).forEach(function (n) { if (f.time - open[n].to > GAP_S) close(n); });
    });
    Object.keys(open).forEach(close);
    // The line through the frames' free notes (those not held under it)
    // that moves least from note to note and keeps a steady loudness,
    // the higher notes favoured: the best path over every frame.
    var W = LINE_COST;
    var states = frames.map(function (f, i) {
      var now = held.filter(function (n) { return f.time >= n.from && f.time < n.to; });
      // A held note the Tune plays over (a melody doubling a chord note)
      // is free where its level stands HELD_OVER of its held level or
      // more, and HELD_OVER of the other held notes' rise (a chord struck
      // again grows them all); not where the note an octave over it sounds
      // HELD_OCTAVE of it or more (its level holds that note's harmonics,
      // so a melody an octave up grows it too), nor where another free
      // note HELD_ALONE as loud or more sounds (the melody is elsewhere).
      var lv = function (n) { return levelOf(f, n); };
      var rise = function (h) { return h.level > 0 ? lv(h.note) / h.level : 0; };
      var over = function (h) {
        var others = now.filter(function (q) { return q.note !== h.note; }).map(rise).sort(function (a, b) { return a - b; });
        var base = others.length ? Math.max(1, others[others.length >> 1]) : 1;
        return rise(h) >= HELD_OVER * base && lv(h.note + 12) < HELD_OCTAVE * lv(h.note);
      };
      var plain = f.cands.filter(function (x) { return !now.some(function (h) { return x.note === h.note; }); });
      var alone = function (x) {
        return !plain.some(function (y) { return y.loud >= HELD_ALONE * x.loud && OVERTONES.indexOf(y.note - x.note) < 0; });
      };
      var free = f.cands.filter(function (x) { return !now.some(function (h) { return x.note === h.note && !(over(h) && alone(x)); }); });
      var top = 0;
      free.forEach(function (x) { if (x.loud > top) top = x.loud; });
      // A note lying on a harmonic of a louder free note is that note's
      // sound (a bright sound's upper harmonics stand over the smooth
      // fall its take-out leaves), not a higher line.
      var overtone = function (x) {
        return free.some(function (y) { return x.loud < OVERTONE_SHARE * y.loud && OVERTONES.indexOf(x.note - y.note) >= 0; });
      };
      var ok = free.filter(function (x) { return x.loud >= floors[i] && x.loud >= HIGH_SHARE * top && !overtone(x); });
      var low = ok.reduce(function (a, x) { return Math.min(a, x.note); }, Infinity);
      var list = ok.map(function (x) { return { x: x, own: W.loud * Math.log(x.loud / top) + W.high * (x.note - low) / 12 }; });
      // A note fading under those (KEEP_SHARE of the loudest or more),
      // over every one of them, may only go on from itself: a note fading
      // is still the line's, where a note struck under it is not.
      var high = ok.reduce(function (a, x) { return Math.max(a, x.note); }, -1);
      free.forEach(function (x) {
        if (x.loud >= KEEP_SHARE * top && x.note > high) list.push({ x: x, own: ok.length ? W.high * (x.note - low) / 12 : 0, fading: true });
      });
      // Resting: the only way where nothing is loud enough.
      list.push({ x: { note: -1, loud: 0 }, own: ok.length ? -W.rest : 0 });
      return list;
    });
    var step = function (a, b) {
      if (a.x.note === b.x.note) return 0;
      if (b.fading) return -Infinity;
      if (a.x.note < 0 || b.x.note < 0) return -W.edge;
      return -W.move - W.leap * Math.min(Math.abs(a.x.note - b.x.note), 12) / 12 - W.steady * Math.abs(Math.log(a.x.loud / b.x.loud));
    };
    var best = [];
    states.forEach(function (list, i) {
      best.push(list.map(function (s) {
        if (i === 0) return { score: s.own, from: -1 };
        var b = { score: -Infinity, from: -1 };
        states[i - 1].forEach(function (p, k) {
          var v = best[i - 1][k].score + step(p, s);
          if (v > b.score) b = { score: v, from: k };
        });
        return { score: b.score + s.own, from: b.from };
      }));
    });
    var at = -1;
    if (frames.length) best[frames.length - 1].forEach(function (b, k) { if (at < 0 || b.score > best[frames.length - 1][at].score) at = k; });
    for (var i = frames.length - 1; i >= 0; i--) {
      frames[i].line = states[i][at].x;
      at = best[i][at].from;
    }
    return held;
  }


  // The chord notes: each note held while it stays among a frame's chord
  // notes, through gaps of up to GAP frames, kept where it holds for at
  // least CHORD_HELD beats (a Tune note held as long is taken as a chord
  // note too). Where the note dips under DIP of its loudest so far and a
  // mark then comes, it is the note played again.
  // Each note starts on the mark nearest its first frame. -> [{ from, to, note }]
  function chordNotes(frames, beatS, marks) {
    var frameS = frames.length > 1 ? frames[1].time - frames[0].time : 0;
    var refTop = 0;
    frames.forEach(function (f) { if (f.ref > refTop) refTop = f.ref; });
    var open = {};
    var out = [];
    var close = function (n) {
      var x = open[n];
      var held = frames[x.last].time + frameS - frames[x.first].time;
      // A note held under CHORD_SHORT is not a chord note, but is kept for
      // now: it counts among the notes struck together.
      if (held >= STRUCK_SHORT * beatS) out.push({ from: frames[x.first].time, to: frames[x.last].time + frameS, note: +n, long: held >= CHORD_HELD * beatS, short: held < CHORD_SHORT * beatS });
      delete open[n];
    };
    var markNear = function (t) { return marks.some(function (m) { return Math.abs(m - t) <= SNAP_S; }); };
    frames.forEach(function (f, i) {
      Object.keys(open).forEach(function (n) {
        var x = open[n];
        var level = f.levels[n - CHORD[0]];
        x.low = level < DIP * x.peak ? x.low + 1 : 0;
        if (x.low >= 2) x.dipped = true;
      });
      f.chords.forEach(function (c) {
        if (c.loud < CHORD_QUIET * refTop) return;
        var x = open[c.note];
        if (x && x.dipped && markNear(f.time)) { close(c.note); x = null; }
        if (x) { x.last = i; x.peak = Math.max(x.peak, c.loud); }
        else open[c.note] = { first: i, last: i, peak: c.loud, low: 0, dipped: false };
      });
      Object.keys(open).forEach(function (n) { if (f.time - frames[open[n].last].time > GAP_S) close(n); });
    });
    Object.keys(open).forEach(close);
    out.forEach(function (x) { x.from = snapped(x.from, marks); });
    // A note held CHORD_SHORT beats but not CHORD_HELD is a chord note only
    // where STRUCK notes, itself among them, start together (TOGETHER_S):
    // a chord struck. The quietest note of a chord struck for a beat may
    // reach the loudness floor for less than CHORD_SHORT; it still counts
    // as struck, though it is not kept.
    out = out.filter(function (x) {
      return !x.short && (x.long || out.filter(function (y) { return y !== x && Math.abs(y.from - x.from) <= TOGETHER_S; }).length >= STRUCK - 1);
    });
    out.forEach(function (x) { x.held = x.long; delete x.long; delete x.short; });
    // Where a chord note starts the chord changes: a note held through
    // the change is played again there (a note a beat or more either side).
    var changes = out.map(function (x) { return x.from; });
    var split = [];
    out.forEach(function (x) {
      var from = x.from;
      changes.filter(function (b) { return b >= from + beatS && b <= x.to - beatS; }).sort(function (a, b) { return a - b; }).forEach(function (b) {
        if (b - from < beatS) return;
        split.push({ from: from, to: b, note: x.note, held: x.held });
        from = b;
      });
      split.push({ from: from, to: x.to, note: x.note, held: x.held });
    });
    return split.sort(function (x, y) { return x.from - y.from || x.note - y.note; });
  }

  // Where each note ends: when the next note starts, or where its own level
  // (its harmonics in the frame, frames[].levels) falls under END_SHARE of
  // its loudest in its first END_LOOK seconds, whichever comes first; a
  // note found shorter than that is held on to it. Never under MIN_FRAMES.
  function endsOf(notes, frames, frameS) {
    var level = function (i, note) { var v = frames[i].levels[note - BASS[0]]; return v === undefined ? 0 : v; };
    var at = function (t) { return Math.max(0, Math.min(frames.length - 1, Math.round(t / frameS))); };
    var look = Math.max(1, Math.round(END_LOOK / frameS));
    notes.forEach(function (n, k) {
      var next = k + 1 < notes.length ? notes[k + 1].from : Infinity;
      var a = at(n.from);
      var peak = 0;
      for (var i = a; i < Math.min(frames.length, a + look); i++) peak = Math.max(peak, level(i, n.note));
      var end = a + MIN_FRAMES;
      while (end < frames.length && frames[end].time < next && level(end, n.note) >= END_SHARE * peak) end++;
      n.to = Math.min(next, end < frames.length ? frames[end].time + frameS : frames[frames.length - 1].time + frameS);
    });
    return notes;
  }

  // The Bass's note at a start: the lowest clear note (LOW_PEAK of the
  // loudest low sound or more), but, while the note held (prevNote)
  // still sounds, not one under it that has been dying away since the
  // frame before (a kick's tone), nor one more than a semitone from it
  // that does not grow there by RESTART over the frame before's sound
  // within a semitone of it (the held note fading, read a semitone off,
  // or another note's tail). With no such note the held one holds.
  // lows and before: lowPeaks of the frame and the frame before.
  function lowAtStart(lows, before, still, prevNote) {
    var grows = function (x) {
      var was = 0;
      before.forEach(function (y) { if (Math.abs(y.note - x.note) <= 1 && y.loud > was) was = y.loud; });
      return x.loud >= RESTART * was;
    };
    var pick = lows.filter(function (x) {
      if (x.share < LOW_PEAK) return false;
      if (!still) return true;
      if (x.note < still.note && before.some(function (y) { return y.note === x.note && y.loud >= x.loud; })) return false;
      return Math.abs(x.note - prevNote) <= 1 || grows(x);
    })[0];
    return pick || (still ? { note: prevNote, loud: still.loud } : null);
  }

  // A Bass note struck again: a mark inside it (MIN_FRAMES clear of its
  // start and end) splits it where the note's own level (frames[].levels)
  // over the frames from just before the mark to STRUCK_AFTER after it
  // reaches STRUCK_AGAIN times its least over the STRUCK_BEFORE frames
  // before. A drum's mark leaves the level as it was; a bowed note's
  // swell grows it less.
  function struckAgain(notes, frames, frameS, marks) {
    var level = function (i, note) { var v = frames[i] && frames[i].levels[note - BASS[0]]; return v === undefined ? 0 : v; };
    var out = [];
    notes.forEach(function (n) {
      var from = n.from;
      marks.forEach(function (m) {
        if (m < from + MIN_FRAMES * frameS || m > n.to - MIN_FRAMES * frameS) return;
        var i = Math.round(m / frameS);
        var was = Infinity;
        var now = 0;
        for (var k = i - STRUCK_BEFORE; k < i; k++) was = Math.min(was, level(k, n.note));
        for (k = i - 1; k <= i + STRUCK_AFTER; k++) now = Math.max(now, level(k, n.note));
        if (now >= STRUCK_AGAIN * was) { out.push({ from: from, to: m, note: n.note }); from = m; }
      });
      var last = {};
      Object.keys(n).forEach(function (k) { last[k] = n[k]; });
      last.from = from;
      out.push(last);
    });
    return out;
  }

  // A note ringing on hides the next one's start for a few frames: a note
  // not on a mark starts on the latest mark up to LATE_S before it, after
  // the note before it started, the note before ending there.
  function lateStarts(notes, marks) {
    notes.forEach(function (x, i) {
      if (marks.some(function (m) { return Math.abs(m - x.from) <= 1e-9; })) return;
      var prev = i > 0 ? notes[i - 1] : null;
      var late = null;
      marks.forEach(function (m) { if (m < x.from && m >= x.from - LATE_S && (!prev || m > prev.from + SNAP_S) && (late === null || m > late)) late = m; });
      if (late === null) return;
      x.from = late;
      if (prev && prev.to > late) prev.to = late;
    });
    return notes;
  }

  // A slow start: a Tune note starts where its own level (frames[].levels)
  // begins to rise, not where the line first took it or a mark fell (a
  // bowed note grows for 0.1 s or more before it is the loudest, and its
  // mark comes late): the first of the frames back from its start, up to
  // LATE_S and no earlier than MIN_FRAMES after the note before it
  // started, from which its level stays RISE_FROM of its most over its
  // first RISE_PEAK frames or more. Only where the frame before that is
  // under it (the level rose there); and a note on a mark only where its
  // rise starts more than a frame before the mark (a sudden note's sound
  // reaches into the frame before its mark, the window being four frames
  // long, so its mark is its start).
  function riseStarts(notes, frames, frameS, marks) {
    var level = function (i, note) { var v = frames[i] && frames[i].levels[note - BASS[0]]; return v === undefined ? 0 : v; };
    var onMark = function (t) { return marks.some(function (m) { return Math.abs(m - t) <= 1e-9; }); };
    notes.forEach(function (x, j) {
      var prev = j > 0 ? notes[j - 1] : null;
      var s = Math.round(x.from / frameS);
      var top = 0;
      for (var k = s; k < s + RISE_PEAK; k++) top = Math.max(top, level(k, x.note));
      var least = Math.max(0, s - Math.round(LATE_S / frameS), prev ? Math.round(prev.from / frameS) + MIN_FRAMES : 0);
      var i = s;
      while (i > least && level(i - 1, x.note) >= RISE_FROM * top) i--;
      if (i >= s || level(i - 1, x.note) >= RISE_FROM * top) return;
      var t = frames[i].time;
      if ((prev && t <= prev.from) || (onMark(x.from) && x.from - t <= frameS + 1e-9)) return;
      x.from = t;
      if (prev && prev.to > t) prev.to = t;
    });
    return notes;
  }

  // A note's attack read as another note: a note on a mark that the next
  // note, off every mark, follows within LATE_S of that mark is the next
  // note's own start misread (a slow attack lets the notes under it be
  // heard first), so it is left out and the next note starts on the mark.
  // Not where the two are an octave apart: there the later is the more
  // often the one misread, an octave off [M, 2 December 2026, the band of
  // scripts/benchmark-copy-song.js: C5 then C7, D5 then D6].
  function attackMisread(notes, marks, chords) {
    var onMark = function (t) { return marks.some(function (m) { return Math.abs(m - t) <= 1e-9; }); };
    var held = function (x) { return chords.some(function (c) { return c.note === x.note && c.from <= x.from + SNAP_S && c.to > x.to; }); };
    return notes.filter(function (x, i) {
      var next = notes[i + 1];
      if (!next || !onMark(x.from) || onMark(next.from) || next.from - x.from > LATE_S || (next.note - x.note) % 12 === 0 || !held(x)) return true;
      next.from = x.from;
      return false;
    });
  }

  // A kick's ring hides a Bass note struck with it: a note first heard
  // within RING_S after a kick, with the note before ended by the kick
  // (or none), starts on the kick.
  function kickStarts(notes, kicks) {
    notes.forEach(function (x, i) {
      var prev = i > 0 ? notes[i - 1] : null;
      var k = null;
      kicks.forEach(function (t) { if (t < x.from - SNAP_S && t >= x.from - RING_S && (!prev || prev.to <= t + SNAP_S) && (k === null || t < k)) k = t; });
      if (k === null) return;
      x.from = k;
      if (prev && prev.to > k) prev.to = k;
    });
    return notes;
  }

  // A drum's own sound lies in a part's range for a moment after it is
  // struck (a kick's tone is in the Bass's): a note shorter than BLIP
  // steps that starts within a step after a hit is that sound. So is a
  // note under the note after it, lying within a kick's ring (RING_S after
  // the kick, and a frame for the frame's length): at a fast tempo the
  // ring is longer than BLIP steps. It joins the note it touches, the one
  // before and after where they are the same note, else the one after,
  // else the one before; with none it is left out.
  // -> the notes, and how many were left out
  function withoutBlips(notes, hits, kicks, stepS, frameS, plucked) {
    var touch = stepS * 0.5;
    // A note starting on a low hit whose rise is its own harmonic series
    // (its fundamental within a semitone): a plucked note, not a ring.
    var own = function (n) {
      return (plucked || []).some(function (t) {
        if (Math.abs(n.from - t.at) > touch) return false;
        return Math.abs(n.note - (69 + 12 * Math.log(t.hz / 440) / Math.LN2)) <= 1;
      });
    };
    var list = notes.map(function (n) {
      var blip = !own(n) && n.to - n.from < BLIP * stepS && hits.some(function (h) { return n.from >= h - touch && n.from <= h + stepS; });
      return { from: n.from, to: n.to, note: n.note, blip: blip };
    });
    list.forEach(function (n, i) {
      var next = list[i + 1];
      // The next note may start a step after it (the ring's tail read as
      // nothing): the note still starts on the kick.
      if (n.blip || !next || next.from - n.to > stepS + touch || next.note === n.note) return;
      // Not a note starting on a low hit with its own harmonic series.
      // Under the note after it anywhere in the ring; struck with the kick
      // and over or under it, within its first two steps (the kick's fall
      // and the next note's start together).
      n.blip = !own(n) && (next.note > n.note && kicks.some(function (k) { return n.from >= k - touch && n.from <= k + RING_S && n.to <= k + RING_S + frameS; }) ||
        kicks.some(function (k) { return Math.abs(n.from - k) <= touch && n.to - n.from <= 2 * stepS + touch && n.to <= k + RING_S + frameS; }));
      if (n.blip) n.ring = true;
    });
    var gone = 0;
    for (var i = 0; i < list.length; i++) {
      if (!list[i].blip) continue;
      // Blips touching one another go together.
      var j = i;
      while (j + 1 < list.length && list[j + 1].blip && list[j + 1].from - list[j].to <= touch) j++;
      var before = i > 0 && list[i].from - list[i - 1].to <= touch ? list[i - 1] : null;
      var after = j + 1 < list.length && list[j + 1].from - list[j].to <= (list[j].ring ? stepS + touch : touch) ? list[j + 1] : null;
      if (before && after && before.note === after.note) {
        before.to = after.to;
        list.splice(i, j - i + 2);
      } else if (after) {
        after.from = list[i].from;
        list.splice(i, j - i + 1);
      } else if (before) {
        before.to = list[j].to;
        list.splice(i, j - i + 1);
      } else {
        gone += j - i + 1;
        list.splice(i, j - i + 1);
      }
      i--;
    }
    list.forEach(function (n) { delete n.blip; delete n.ring; });
    return { notes: list, gone: gone };
  }

  // ---- the key heard and How close --------------------------------------

  // The key the song's notes fit best (Tune, Chords and Bass, each note by
  // its length): the major or minor scale holding the most of them, its
  // home note counted half again and its fifth a quarter. -> { fifths, mode }
  // as the song's key (-7 to 7 sharps, 'major' or 'minor'), or null for a
  // song with no notes.
  function keyOf(song) {
    var weight = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    var all = 0;
    song.patterns.forEach(function (p) {
      ['tune', 'chords', 'bass'].forEach(function (k) {
        ((p.parts && p.parts[k]) || []).forEach(function (n) { var w = n.length || 1; weight[((n.note % 12) + 12) % 12] += w; all += w; });
      });
    });
    if (!(all > 0)) return null;
    var keys = [];
    for (var t = 0; t < 12; t++) {
      [['major', SCALE_MAJOR], ['minor', SCALE_MINOR]].forEach(function (m) {
        var v = m[1].reduce(function (sum, d) { return sum + weight[(t + d) % 12]; }, 0) + 0.5 * weight[t] + 0.25 * weight[(t + 7) % 12];
        keys.push({ v: v, home: t, mode: m[0] });
      });
    }
    var best = keys.reduce(function (a, k) { return k.v > a.v ? k : a; });
    // Keys as near as KEY_NEAR to the best are told apart by the Bass:
    // the one whose home note the Bass starts on (a piece starts at home,
    // and may spend as long in the key a fifth away); then, of a key and
    // its relative (the same notes), the one whose home note the Bass
    // holds the longer.
    var near = keys.filter(function (k) { return k.v >= (1 - KEY_NEAR) * best.v; });
    var first = null;
    var held = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    (song.positions || song.patterns.map(function (p, i) { return i; })).forEach(function (pi) {
      var bass = ((song.patterns[pi] || {}).parts || {}).bass || [];
      bass.forEach(function (n) { held[((n.note % 12) + 12) % 12] += n.length || 1; });
      if (!first && bass.length) first = bass.reduce(function (a, n) { return n.row < a.row || (n.row === a.row && n.note < a.note) ? n : a; });
    });
    if (first) best = near.filter(function (k) { return k.home === ((first.note % 12) + 12) % 12; })[0] || best;
    var relative = near.filter(function (k) { return k.mode !== best.mode && k.home === (best.home + (best.mode === 'major' ? 9 : 3)) % 12; })[0];
    if (relative && held[relative.home] > held[best.home]) best = relative;
    // The key's sharps (flats below 0) by the circle of fifths: those of
    // the major key on the same notes, from 5 flats to 6 sharps.
    var major = best.mode === 'minor' ? (best.home + 3) % 12 : best.home;
    var fifths = (major * 7) % 12;
    if (fifths > 6) fifths -= 12;
    return { fifths: fifths, mode: best.mode };
  }
  // The key in words, as the page names keys (ui.simpleModel.keyName and
  // its words); none where the page's words are not loaded.
  function keyWords(key) {
    var ui = App.ui;
    if (!key || !ui || !ui.simpleModel || !ui.t || !ui.hasString || !ui.hasString('simple.key.' + key.mode)) return null;
    return ui.t('simple.key.' + key.mode, { note: ui.simpleModel.keyName(key).note });
  }
  // How close the song is to the recording (0 to 100), Copy a sound's own
  // measure (closenessParts) as the converter tool takes it: the song
  // played through the chip, mono, against the whole recording, lined up
  // where the song's first step lies in it (the grid's origin). The song
  // is rendered RENDER_PIECE samples at a time, as live playback renders.
  function* closeSteps(rec, song, origin) {
    var machine = song.target.machine;
    var frames = [];
    var pace = core.songPace(song);
    for (var b = 0; b < song.positions.length; b++) {
      core.planBlock(song, song.positions[b], pace).forEach(function (f) { frames.push(Array.prototype.slice.call(f)); });
      pace = core.blockPace(song, song.positions[b], pace).end;
      yield;
    }
    var engine = App.engine;
    var o = { clock: song.target.clock || core.machines.chipClock(machine), rate: core.frameRate(machine), sampleRate: rec.rate, chipType: 'AY', stereo: 'MONO', machine: machine };
    var total = Math.round(frames.length * rec.rate / o.rate);
    var left = new Float32Array(total);
    var right = new Float32Array(total);
    var mixer = new engine.FrameMixer(engine.mixerOptions(o, 1));
    mixer.play([frames], o.rate, -1);
    for (var at = 0; at < total; at += RENDER_PIECE) {
      mixer.render(left, right, Math.min(RENDER_PIECE, total - at), at);
      yield;
    }
    var ours = new Float32Array(rec.samples.length);
    var shift = Math.round(origin * rec.rate);
    for (var i = Math.max(0, shift); i < ours.length && i - shift < total; i++) ours[i] = left[i - shift];
    var heardRec = yield* A.heardSteps(rec);
    var heardOurs = yield* A.heardSteps(A.recording([ours], rec.rate));
    return A.closenessParts(heardRec, heardOurs).closeness;
  }

  // ---- the song ---------------------------------------------------------

  function copySong(rec, options) {
    A.checkedRecording(rec);
    return A.run(copySongWork(rec, options));
  }
  // The same in chunks that hand control back to the page between them
  // (App.core.runPaced): options.progress(stage) hears each stage, 'tune',
  // 'drums', 'bass' and then 'close', and options.stop() is asked between
  // chunks; where it says stop, the work is thrown away.
  // -> a Promise of what copySong returns, or of { ok: false, reason: 'stopped' }
  function copySongPaced(rec, options) {
    return core.runPaced(copySongWork(rec, options), options).then(function (r) {
      return r === core.STOPPED ? { ok: false, reason: 'stopped' } : r;
    });
  }
  function* copySongWork(given, options) {
    // A slower recording (16 kHz) is moved to 44.1 kHz before anything
    // else: the frames, the bands and the chip's rendering for How close
    // are all sized for it.
    var rec = A.atLeastRate(A.checkedRecording(given), LEAST_RATE);
    var o = options || {};
    var began = Date.now();
    // The reference machine (ENG-010) where none is asked for.
    var machine = o.machine || core.machines.listed()[0].id;
    var rate = core.frameRate(machine);
    var peak = A.peakOf(rec.samples, 0, rec.samples.length);
    if (peak < SILENT) return { ok: false, reason: 'silent' };
    yield 'tune';
    var marks = (yield* A.findNotesSteps(rec)).marks.map(function (m) { return m.start; });
    if (rec.seconds < SHORTEST_S || marks.length < FEWEST_MARKS) return { ok: false, reason: 'short' };
    // The frames read for the notes and the chords first (the most of the
    // work), then the drums and the tempo, then the lines.
    var longFrames = yield* chordFramesSteps(rec);
    var frames = yield* frameNotesSteps(rec);

    yield 'drums';
    var approximated = [];
    var dropped = [];
    var drums = yield* drumHitsSteps(rec);
    // The tempo from every hit, the notes' starts among them, as before
    // notes were told from drums (the tempo is left as it was).
    var beat = drums.all;
    var times = beat.length >= FEWEST_MARKS ? beat.map(function (h) { return h.at; }) : marks;
    var weights = beat.length >= FEWEST_MARKS ? beat.map(function (h) { return Math.sqrt(h.energy); }) : marks.map(function () { return 1; });
    var sounds = 0;
    while (sounds < rec.samples.length && Math.abs(rec.samples[sounds]) < START_SHARE * peak) sounds++;
    var tempo = tempoOf(times, weights, o.bpm, sounds / rec.rate);
    var bpm = Math.round(tempo.bpm * 10) / 10;
    // The song plays at the tempo heard, at its true speeds on the machine
    // (EDT-020): speed is the first of them.
    var speed = core.speedPattern(Math.max(1, Math.min(255, rate * 60 / (bpm * STEPS_A_BEAT))))[0];

    var size = A.sizeFor(rec.rate, FRAME_S);
    var frameS = size / 4 / rec.rate;
    yield 'bass';
    // The chord notes first: those held long are taken out before the
    // Tune is picked.
    var chords = chordNotes(longFrames, tempo.step * STEPS_A_BEAT, marks);
    var grid = { origin: tempo.origin, step: tempo.step };
    var heldNotes = tuneLine(frames, tempo.step * STEPS_A_BEAT);
    // The line has had its own floor (tuneLine).
    var tune = lineOf(frames, 'line', marks, frameS, grid, 0);
    // The Bass from the sound under LOW_TOP_HZ, one note at a time: the
    // lowest note there LOW_PEAK of the loudest there or more. A note
    // holds while its own pitch still sounds (LOW_KEEP) until a new start
    // (a mark within SNAP_S); a frame in a drum's attack (its middle within
    // ATTACK_S after the hit) holds the note before it (a kick's tone lies
    // there).
    var attacks = drums.hits.map(function (h) { return h.at; });
    // A hit whose sound lies mostly low (a kick, and a snare struck with
    // a Bass note) rings in the Bass's range, whatever its kind.
    var lowHit = function (h) { return h.low >= KICK_LOW; };
    var rings = drums.hits.filter(lowHit).map(function (h) { return h.at; });
    var prevLow = null;
    // Where the note held now was first picked, and whether in a ring.
    var since = -1;
    var sinceRing = false;
    frames.forEach(function (f, i) {
      var mid = f.time + frameS * 2;
      var pick;
      // In a kick's ring a note needs its third harmonic too (a note's own
      // sound spills into the bin of the kick's second).
      var ring = rings.some(function (h) { return mid >= h && mid <= h + RING_S; });
      var lows = ring ? f.lows.filter(function (x) { return x.third >= LOW_H2; }) : f.lows;
      var attack = attacks.some(function (h) { return mid >= h && mid <= h + ATTACK_S; });
      // A note first picked in a kick's ring is named by its first frame
      // clear of the ring and of any hit's attack (the kick's tone pulls
      // its pitch a semitone there).
      if (sinceRing && !ring && !attack && prevLow) {
        var named = f.lows.filter(function (x) { return Math.abs(x.note - prevLow.note) === 1; })[0];
        if (named && !f.lows.some(function (x) { return x.note === prevLow.note; })) {
          for (var q = since; q < i; q++) if (frames[q].lowHeld.note === prevLow.note) frames[q].lowHeld = { note: named.note, loud: frames[q].lowHeld.loud };
          prevLow = { note: named.note, loud: named.loud };
        }
      }
      if (prevLow && attack) pick = prevLow;
      else {
        var started = marks.some(function (m) { return mid >= m && mid <= m + SNAP_S + frameS * 2; });
        var still = prevLow ? lows.filter(function (x) { return Math.abs(x.note - prevLow.note) <= 1; })[0] : null;
        // A note that still sounds holds, unless a louder one starts
        // lower (a kick's tone dying away under it is not the Bass).
        if (still && !started && (lows[0].note >= prevLow.note - 1 || lows[0].share < still.share)) {
          pick = { note: prevLow.note, loud: still.loud };
        } else {
          // At a start, the lowest clear note, but not one under the note
          // still sounding that has been dying away since the frame before
          // (a kick's tone): a new start grows. With no clear note (a
          // snare's sound) the note that still sounds holds.
          pick = lowAtStart(lows, i > 0 ? frames[i - 1].lows : [], still, prevLow ? prevLow.note : -1);
          if (pick && (!prevLow || pick.note !== prevLow.note)) { since = i; sinceRing = ring; }
        }
      }
      if (!ring && !attack) sinceRing = false;
      f.lowHeld = pick || { note: -1, loud: 0 };
      prevLow = pick;
    });
    // A snare's or a hi-hat's mark is not the Bass played again (its sound
    // reaches under LOW_TOP_HZ); the notes start on any mark after (lateStarts).
    var bassMarks = marks.filter(function (m) { return !drums.hits.some(function (h) { return !lowHit(h) && Math.abs(h.at - m) <= SNAP_S; }); });
    var bass = lineOf(frames, 'lowHeld', bassMarks, frameS, grid, LOW_QUIET);
    // A note the Tune left as held over it (a pedal) is a chord note,
    // where the Chords do not have it already.
    heldNotes.filter(function (n) { return n.top; }).forEach(function (n) {
      if (!chords.some(function (c) { return c.note === n.note && c.from < n.to && n.from < c.to; })) chords.push({ from: n.from, to: n.to, note: n.note });
    });
    // A chord note held two beats or more that the Tune plays for half its
    // length or more is the Tune's (a melody note ringing on reads as held
    // in the long frames), unless it is struck with others (STRUCK notes
    // starting together): then it is the chord's too.
    var struck = function (c) { return chords.filter(function (d) { return d !== c && Math.abs(d.from - c.from) <= TOGETHER_S; }).length >= STRUCK - 1; };
    chords = chords.filter(function (c) {
      if (!c.held || struck(c)) return true;
      var by = 0;
      tune.notes.forEach(function (n) { if (n.note === c.note) by += Math.max(0, Math.min(n.to, c.to) - Math.max(n.from, c.from)); });
      return by < 0.5 * (c.to - c.from);
    });
    // The moving line below: where the Tune finds next to nothing that
    // moves and the Bass does, the Bass's line is the theme. The Tune
    // follows it, up by whole octaves into its range; the Bass keeps it
    // only when nothing else plays under it.
    var themeBelow = false;
    var fastNotes = tune.fast + bass.fast;
    if (bass.notes.length >= FEWEST_MARKS && tune.notes.length < THEME_SHARE * bass.notes.length) {
      themeBelow = true;
      // What the Tune had is what sits over the theme (a pedal, a held
      // note struck again): the Chords play it, where it is long enough
      // for a chord note (CHORD_SHORT).
      tune.notes.forEach(function (n) {
        if (n.to - n.from < CHORD_SHORT * tempo.step * STEPS_A_BEAT) return;
        if (!chords.some(function (c) { return c.note === n.note && c.from < n.to && n.from < c.to; })) chords.push({ from: n.from, to: n.to, note: n.note });
      });
      // Not the notes an octave or more under a held chord note sounding
      // then: the held note's own sound, read in the Bass's range.
      var theme = bass.notes.filter(function (n) {
        return !chords.some(function (c) { return (c.note - n.note) % 12 === 0 && c.note > n.note && n.from >= c.from - SNAP_S && n.to <= c.to + SNAP_S; });
      });
      // Every note into one octave of the Tune's range (the Bass's line,
      // read an octave off here and there, is one line again): the octave
      // from the lowest note of FOLD that leaves the fewest leaps of more
      // than a fifth between notes.
      var best = null;
      for (var lo = FOLD[0]; lo <= FOLD[1]; lo++) {
        var folded = theme.map(function (n) { return lo + ((n.note - lo) % 12 + 12) % 12; });
        var leaps = 0;
        for (var q = 1; q < folded.length; q++) if (Math.abs(folded[q] - folded[q - 1]) > 7) leaps++;
        if (!best || leaps < best.leaps) best = { leaps: leaps, notes: folded };
      }
      tune = { notes: theme.map(function (n, q) { return { from: n.from, to: n.to, note: best.notes[q] }; }), short: 0, fast: 0, joined: 0 };
      var below = lineOf(frames, 'under', marks, frameS, grid);
      // Another line, not the theme an octave down (most of its notes the
      // theme's own note names, sounding with them).
      var doubled = below.notes.filter(function (n) {
        return bass.notes.some(function (b) { return (b.note - n.note) % 12 === 0 && b.from < n.to && n.from < b.to; });
      }).length;
      if (below.notes.length >= OTHER_LINE * bass.notes.length && doubled < 0.5 * below.notes.length) bass = below;
    }
    // Every hit's start, the notes' as well: a note's start also rings.
    var hitTimes = drums.starts;
    var kicks = drums.hits.filter(lowHit).map(function (h) { return h.at; });
    var clean = withoutBlips(bass.notes, hitTimes.concat([sounds / rec.rate]), kicks.length ? kicks.concat([sounds / rec.rate]) : kicks, tempo.step, frameS, drums.notes);
    bass.notes = lateStarts(kickStarts(clean.notes, kicks), marks);
    // The same note again, touching the one before, is the same note held
    // unless it starts on a kick or on a mark that is no drum's (a snare's
    // or a hi-hat's sound read as the Bass growing).
    bass.notes = bass.notes.filter(function (n, i, list) {
      var prev = i > 0 ? list[i - 1] : null;
      if (!prev || prev.gone || prev.note !== n.note || n.from - prev.to > frameS * 2) return true;
      var near = function (t) { return Math.abs(t - n.from) <= SNAP_S; };
      if (kicks.some(near) || bassMarks.some(near)) return true;
      prev.to = n.to;
      n.gone = true;
      return false;
    });
    // A note struck again inside one read as held (its level frozen
    // through the hit's attack, so lineOf saw no growth there).
    bass.notes = struckAgain(bass.notes, frames, frameS, marks);
    tune.notes = lateStarts(riseStarts(attackMisread(tune.notes, marks, chords), frames, frameS, marks), marks);
    // The Bass's notes end by their own level (endsOf); the Tune's end
    // where the next starts (its level rule measured no better there).
    bass.notes = endsOf(bass.notes, frames, frameS);
    bass.short += clean.gone;

    var offGrid = 0;
    var stepOf = function (t) {
      var s = (t - tempo.origin) / tempo.step;
      if (Math.abs(s - Math.round(s)) > OFF_GRID) offGrid++;
      return Math.max(0, Math.round(s));
    };
    var last = 0;
    var onSteps = function (list) {
      return list.map(function (n) {
        var a = stepOf(n.from);
        var b = Math.max(a + 1, Math.round((n.to - tempo.origin) / tempo.step));
        if (b > last) last = b;
        return { start: a, end: b, note: n.note };
      });
    };
    var parts = { tune: onSteps(tune.notes), bass: onSteps(bass.notes), chords: onSteps(chords) };
    var hits = drums.hits.map(function (h) { var s = stepOf(h.at); if (s + 1 > last) last = s + 1; return { start: s, drum: h.drum }; });
    // The hits read one at a time, where the whole recording reads as having
    // no drums: offered back (Add drums anyway), one a step for each drum.
    var anyway = [];
    if (drums.none) {
      var had = {};
      drums.each.forEach(function (h) {
        var s = Math.max(0, Math.round((h.at - tempo.origin) / tempo.step));
        if (had[s + ' ' + h.drum]) return;
        had[s + ' ' + h.drum] = true;
        anyway.push({ block: Math.floor(s / ROWS), row: s % ROWS, drum: h.drum });
      });
    }

    var blocks = Math.max(1, Math.ceil(last / ROWS));
    var song = core.createSong({ target: { machine: machine }, rows: ROWS, speed: speed, title: o.title || '' });
    song.bpm = bpm;
    song.timeSignature = { beats: 4, unit: 4 };
    song.scaleLock = false;
    song.patterns = [];
    song.positions = [];
    for (var b = 0; b < blocks; b++) {
      var block = { rows: ROWS, channels: {}, parts: { tune: [], chords: [], bass: [], drums: [] } };
      core.songChips.addresses(song).forEach(function (a) { var col = []; for (var r = 0; r < ROWS; r++) col.push(null); core.songChips.setCellsAt(block, a, col); });
      song.patterns.push(block);
      song.positions.push(b);
    }
    var cut = 0;
    var together = 0;
    var place = function (part, start, end, note) {
      var row = start % ROWS;
      var length = end - start;
      if (row + length > ROWS) { length = ROWS - row; cut++; }
      song.patterns[Math.floor(start / ROWS)].parts[part].push({ row: row, length: length, note: note });
    };
    // The Tune and the Bass one note at a time: two on one step keep the
    // first; a note ends where the next starts.
    ['tune', 'bass'].forEach(function (part) {
      var list = parts[part].sort(function (x, y) { return x.start - y.start; });
      list.forEach(function (n, i) {
        if (i > 0 && list[i - 1].start === n.start) { together++; return; }
        var next = list.slice(i + 1).filter(function (m) { return m.start > n.start; })[0];
        place(part, n.start, Math.min(n.end, next ? next.start : Infinity), n.note);
      });
    });
    // The Chords: no more than three notes sounding on any step.
    var chordOver = 0;
    var sounding = {};
    parts.chords.sort(function (x, y) { return x.start - y.start || x.note - y.note; }).forEach(function (n) {
      for (var s = n.start; s < n.end; s++) if ((sounding[s] || 0) >= CHORD_MOST) { chordOver++; return; }
      for (var u = n.start; u < n.end; u++) sounding[u] = (sounding[u] || 0) + 1;
      place('chords', n.start, n.end, n.note);
    });
    var seen = {};
    var drumCount = 0;
    hits.forEach(function (h) {
      var key = h.start + ' ' + h.drum;
      if (seen[key]) return;
      seen[key] = true;
      song.patterns[Math.floor(h.start / ROWS)].parts.drums.push({ row: h.start % ROWS, drum: h.drum });
      drumCount++;
    });
    song.patterns.forEach(function (p) {
      ['tune', 'chords', 'bass'].forEach(function (k) { p.parts[k].sort(function (x, y) { return x.row - y.row || x.note - y.note; }); });
      p.parts.drums.sort(function (x, y) { return x.row - y.row; });
    });

    var say = function (list, id, values) { list.push({ id: id, values: values || {} }); };
    // The time signature is not read: always 4/4 in blocks of four bars.
    say(approximated, 'four-four');
    if (offGrid) say(approximated, 'quantised', { n: offGrid });
    if (together) say(dropped, 'together', { n: together });
    if (chordOver) say(dropped, 'chord-notes', { n: chordOver });
    if (tune.short + bass.short) say(dropped, 'short', { n: tune.short + bass.short });
    if (cut) say(dropped, 'cut', { n: cut });
    if (drums.other) say(dropped, 'drums-other', { n: drums.other });
    // Where the recording reads as having no drums the report says so;
    // otherwise how many hits were taken as notes.
    if (drums.none) say(dropped, 'drums-pitched', { n: drums.all.length });
    else if (drums.pitched) say(dropped, 'drums-notes', { n: drums.pitched });
    var offers = [];
    if (anyway.length) offers.push({ id: 'drums-add', values: { n: anyway.length }, hits: anyway });

    // Range fitting, then the balance and the stereo, as an import makes them.
    var optimise = App.optimise;
    var fits = optimise.fitRange(song).filter(function (f) { return f.shift; });
    if (fits.length) {
      song = optimise.applyRange(song, fits);
      fits.forEach(function (f) { say(approximated, f.shift < 0 ? 'range-down' : 'range-up', { part: f.part, n: Math.abs(f.shift) }); });
    }
    var fitted = yield* optimise.balanceImportSteps(song);
    song = fitted.song;
    if (fitted.moved) say(approximated, 'balanced', { n: fitted.moved });
    // Repeats reused: one pattern played again in the order (10.6).
    var shared = { blocks: song.positions.length, patterns: song.patterns.length, repeats: 0, near: 0, changes: [] };
    if (o.repeats !== false) {
      yield;
      shared = reuseRepeats(song);
      song = shared.song;
      if (shared.near) say(approximated, 'repeats-near', { n: shared.near });
      if (shared.near) offers.push({ id: 'repeats-keep', values: { n: shared.near }, changes: shared.changes });
    }

    var check = core.validateSong(song);
    if (!check.ok) throw new Error('the copied song is not valid: ' + check.errors[0]);
    var count = function (part) { return song.patterns.reduce(function (s, p) { return s + p.parts[part].length; }, 0); };
    var kit = core.kitOf ? core.kitOf(song).id : 'rock';
    var keySignature = keyOf(song);
    yield 'close';
    var close = yield* closeSteps(rec, song, tempo.origin);
    return {
      ok: true, song: song,
      report: {
        found: {
          bpm: Math.round(bpm), bpmGiven: !!o.bpm, speed: speed, speeds: Array.from(core.tempoSpeeds(song, song.bpm)), kit: kit, seconds: rec.seconds, ms: Date.now() - began,
          tuneFrom: themeBelow ? 'bass' : 'tune', fastNotes: fastNotes,
          parts: { tune: count('tune'), chords: count('chords'), bass: count('bass'), drums: drumCount },
          keySignature: keySignature, key: keyWords(keySignature), close: close,
          blocks: shared.blocks, patterns: shared.patterns, repeats: shared.repeats,
          grid: { origin: tempo.origin, step: tempo.step }
        },
        approximated: approximated,
        dropped: dropped,
        offers: offers
      }
    };
  }

  // ---- repeats ----------------------------------------------------------

  // Text that is the same for the same value whatever order its keys were
  // written in.
  function sameKey(x) {
    if (Array.isArray(x)) return '[' + x.map(sameKey).join(',') + ']';
    if (x && typeof x === 'object') return '{' + Object.keys(x).sort().map(function (k) { return JSON.stringify(k) + ':' + sameKey(x[k]); }).join(',') + '}';
    return JSON.stringify(x === undefined ? null : x);
  }
  // How two lists of notes (or hits) differ: the notes of each not in the
  // other, counted as many times as they are there. -> { differ, shared }
  // (differ: the larger of the two counts, so a note heard wrong counts once).
  function differOf(a, b) {
    var left = {};
    a.forEach(function (n) { var k = sameKey(n); left[k] = (left[k] || 0) + 1; });
    var onlyB = 0;
    b.forEach(function (n) { var k = sameKey(n); if (left[k]) left[k]--; else onlyB++; });
    var onlyA = Object.keys(left).reduce(function (t, k) { return t + left[k]; }, 0);
    return { differ: Math.max(onlyA, onlyB), shared: a.length - onlyA };
  }
  // Patterns that are the same are one pattern; the order plays it each
  // time. A pattern no place in the order plays is kept unless it is a copy
  // of another. The song given is changed, and given back.
  function shareSame(song) {
    var first = {};
    var map = [];
    var kept = [];
    song.patterns.forEach(function (p, i) {
      var k = sameKey(p);
      if (first[k] === undefined) { first[k] = kept.length; kept.push(p); }
      map[i] = first[k];
    });
    song.patterns = kept;
    song.positions = song.positions.map(function (pi) { return map[pi]; });
    return song;
  }
  // Place b in the order given a pattern of its own, where other places
  // play it too. -> the pattern
  function ownPattern(song, b) {
    var pi = song.positions[b];
    var others = song.positions.some(function (x, i) { return i !== b && x === pi; });
    if (!others) return song.patterns[pi];
    song.patterns.push(JSON.parse(JSON.stringify(song.patterns[pi])));
    song.positions[b] = song.patterns.length - 1;
    return song.patterns[song.positions[b]];
  }

  // Repeats reused (import-export.md 10.6). For each part, the versions of
  // it the blocks hold, the one most often heard first (then the earliest);
  // a version within NEAR_MOST notes of one before it in that order, with
  // SHARED_LEAST notes or more in common, is a near repeat of the nearest.
  // A block takes the near repeats of its parts, the smallest differences
  // first, while they change NEAR_MOST notes or fewer in all; then blocks
  // that are the same are one pattern. The song given is not changed.
  // -> { song, blocks, patterns, repeats, near, changes: [{ position, part,
  //      notes }] } (patterns: the patterns the order plays; repeats: the
  //      places that play a pattern played before; near: the places changed;
  //      changes: each part changed, with its notes as heard)
  function reuseRepeats(song) {
    var out = JSON.parse(JSON.stringify(song));
    var blocks = out.positions.map(function (pi) { return JSON.parse(JSON.stringify(out.patterns[pi])); });
    var wanted = blocks.map(function () { return []; });
    PARTS.forEach(function (part) {
      var lists = blocks.map(function (p) { return (p.parts && p.parts[part]) || null; });
      var seen = {};
      var order = [];
      lists.forEach(function (list, b) {
        if (!list) return;
        var k = sameKey(list);
        if (!seen[k]) { seen[k] = { list: list, count: 0, first: b }; order.push(seen[k]); }
        seen[k].count++;
      });
      order.sort(function (x, y) { return y.count - x.count || x.first - y.first; });
      var reps = [];
      order.forEach(function (v) {
        var best = null;
        if (v.list.length) {
          reps.forEach(function (r) {
            var d = differOf(v.list, r.list);
            if (d.differ > NEAR_MOST || d.shared < SHARED_LEAST) return;
            if (!best || d.differ < best.differ) best = { list: r.list, differ: d.differ };
          });
        }
        if (best) v.to = best;
        else reps.push(v);
      });
      lists.forEach(function (list, b) {
        var v = list && seen[sameKey(list)];
        if (v && v.to) wanted[b].push({ part: part, differ: v.to.differ, list: v.to.list });
      });
    });
    var changes = [];
    var near = 0;
    blocks.forEach(function (p, b) {
      var left = NEAR_MOST;
      var changed = false;
      wanted[b].sort(function (x, y) { return x.differ - y.differ || PARTS.indexOf(x.part) - PARTS.indexOf(y.part); }).forEach(function (w) {
        if (w.differ > left || w.list.some(function (n) { return n.row >= p.rows; })) return;
        left -= w.differ;
        changes.push({ position: b, part: w.part, notes: p.parts[w.part] });
        p.parts[w.part] = JSON.parse(JSON.stringify(w.list));
        changed = true;
      });
      if (changed) near++;
    });
    out.patterns = blocks;
    out.positions = blocks.map(function (p, b) { return b; });
    shareSame(out);
    var patterns = new Set(out.positions).size;
    return { song: out, blocks: out.positions.length, patterns: patterns, repeats: out.positions.length - patterns, near: near, changes: changes };
  }

  // Keep every repeat as heard: the parts the reuse changed put back as
  // heard (offer.changes), as one change; repeats that are the same stay
  // one pattern. The song given is not changed.
  function keepEveryRepeat(song, offer) {
    var out = JSON.parse(JSON.stringify(song));
    if (!offer || !offer.changes) return out;
    offer.changes.forEach(function (c) {
      if (c.position >= out.positions.length) return;
      var p = ownPattern(out, c.position);
      if (p.parts) p.parts[c.part] = JSON.parse(JSON.stringify(c.notes));
    });
    return shareSame(out);
  }

  // Add drums anyway: the offer's hits put into a copy of the song's Drums
  // as one change (one undo step), every other part as it is. A hit's block
  // is its place in the order; where that place plays a pattern other
  // places play too, it is given its own first, and blocks that come out
  // the same are one pattern again after. A hit the block has already (same
  // row, same drum) is not doubled; a block past the song's end is added,
  // empty but for its hits, and played after the last; a block that is not
  // a block of parts is left as it is.
  function addDrumsAnyway(song, offer) {
    var out = JSON.parse(JSON.stringify(song));
    if (!offer || !offer.hits || !out.patterns.length) return out;
    var model = out.patterns[out.positions.length ? out.positions[0] : 0];
    offer.hits.forEach(function (h) {
      while (out.positions.length <= h.block) {
        var block = { rows: model.rows, channels: {}, parts: { tune: [], chords: [], bass: [], drums: [] } };
        core.songChips.cellAddresses(model).forEach(function (a) { var col = []; for (var r = 0; r < model.rows; r++) col.push(null); core.songChips.setCellsAt(block, a, col); });
        out.patterns.push(block);
        out.positions.push(out.patterns.length - 1);
      }
      var had = out.patterns[out.positions[h.block]];
      if (!had.parts || h.row >= had.rows) return;
      if ((had.parts.drums || []).some(function (d) { return d.row === h.row && d.drum === h.drum; })) return;
      var p = ownPattern(out, h.block);
      if (!p.parts.drums) p.parts.drums = [];
      p.parts.drums.push({ row: h.row, drum: h.drum });
    });
    out.patterns.forEach(function (p) { if (p.parts && p.parts.drums) p.parts.drums.sort(function (x, y) { return x.row - y.row; }); });
    return shareSame(out);
  }

  conversion.copySong = copySong;
  conversion.copySongPaced = copySongPaced;
  conversion.addDrumsAnyway = addDrumsAnyway;
  conversion.reuseRepeats = reuseRepeats;
  conversion.keepEveryRepeat = keepEveryRepeat;
  // The steps one at a time, for the tests and the measuring tools.
  conversion.copySongSteps = { drumHits: drumHits, tempoOf: tempoOf, frameNotes: frameNotes, chordFrames: chordFrames, lineOf: lineOf, chordNotes: chordNotes, withoutBlips: withoutBlips, tuneLine: tuneLine, keyOf: keyOf, lateStarts: lateStarts, harmonicLow: harmonicLow, kickStarts: kickStarts, endsOf: endsOf, kindOf: kindOf, struckAgain: struckAgain, lowAtStart: lowAtStart, riseStarts: riseStarts };
  conversion.COPY_SONG = Object.freeze({ FRAME_S: FRAME_S, BASS: BASS, TUNE: TUNE, CHORD: CHORD, QUIET: QUIET, CHORD_QUIET: CHORD_QUIET, BPM: BPM, ROWS: ROWS });
})();
