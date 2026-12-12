# ADR-0018: How XAY 1.5's data items are built, and the readings the spec left open

**Status:** Accepted (25 November 2026). Built with roadmap M5.11, step 2.

**Requirements:** EXP-008, EXP-011, EXP-012, FMT-003. `docs/specs/compact-player-spec.md` 15.1 to 15.4, 15.9.1, 15.9.2.

## Decision

1. **Each item is a part of the player assembled only for data that uses it** (ADR-0017): `ITEM_SOUNDN` (#E9), `ITEM_ORNN` (#EA), `ITEM_CONT` (#EB), `ITEM_SHIFT` (#EC), `VOLRULE`, `NUMBERED`, `COUNTS`. The exporter (`formats.bestCompact`) builds the song plain, with each item alone, and with every item that paid alone together, and keeps the smallest player and data together; it is never larger than the plain form. The full search over every combination, with the later savings, is step 6 (15.7).
2. **Sounds and ornaments past the one-byte items.** Up to 32 sounds the numbering is as in 1.4 (first use, sound 0 first), so such songs are byte for byte unchanged. Past 32, the sounds most often chosen take the numbers 0 to 31. Ornaments keep first-use order. The player keeps its address tables for the first 32 sounds and 15 ornaments and reads the song's table for the rest.
3. **Shared endings.** A track's rows from a row start on are replaced by `#EB` and an offset when another track ends with exactly the same bytes from a row start where the same spacing is in force. Greedy, largest saving first; a track continued into never continues itself. Shifted copies are found first; a shifted copy never points at another.
4. **Rows by rule.** Used when every channel volume the song needs has a row equal to (v x l + 7) div 15 (the app's own rule). Reading: the channel-volume item then names the channel volume itself (#B0 + v), and a channel starts on the row of channel volume 15, since row 0 under the rule is silence. The rows are built at Start into the second and third working-memory pages, at #30 to #7F and #C0 to #EF, which nothing else uses.
5. **Tracks numbered.** Reading: the header's first offset points at the track table, and the pattern table of track numbers lies straight after the positions, where the plain pattern table lies; so the layout needs no extra header byte. Used only up to 256 tracks.
6. **Header without offsets.** Counts in the order speed, positions, loop, lowest note, notes, patterns, (tracks, when numbered), sounds, ornaments, volume rows; 9 or 10 bytes. A volume row count of 0 means rows by rule. Used only while every count is 255 or less. On a single song it never pays (36 bytes of code against 6 of header [M]); it is there for song sets (15.9.3).
7. **The .xay file** (`formats.exportXay`, `formats.readXay`) is written as 15.1 says. It has no tile in the Export dialog yet: there is no approved board or wording for one, so the PT3 refusal still names .tap and .asm only.
8. **Sounds made from settings (15.3) are not built.** Measured on the 102 library sounds [M, 25 November 2026]: at most 11 have a volume shape 15.3's fields can describe (a straight attack, then one step down at a time to a hold, with no arpeggio, slide, buzz or glide); 30 sound noise on chosen frames and 31 have a vibrato set in cents, which 15.3's fields cannot hold exactly; and the compact form holds no song made of library sounds (those songs are played by the planner and go to the stream form). So under 15's own rule the item would never be used. The spec needs a decision before it is built: either its fields follow the app's own sound settings, or the compact form first learns to carry planner songs.

## Consequences

- On the six PT3 test songs the chosen items save 93 to 279 bytes of player and data together beyond the trimmed player [M]; rows by rule pay on 10 of the 11 test songs, shared endings on all six PT3 songs.
- The time model adds each item's T-states, worked out from its code [C], and is checked against measured frames.
