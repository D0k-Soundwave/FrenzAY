# Buzz sounds and drums of the scene shortlist

`sounds.json` holds 119 of the 210 sounds of the scene sound shortlist (`scripts/shortlist-scene-instruments.js`): every sound with a buzz (32) and every drum (kick, snare, hat). Each has the inputs the sound import reads (`fromSample` in `src/ui/my-sounds-model.js`): the sample, cut to the line fields the import reads (false and 0 left out), the ornament it is played with most, its buzz shape and period, and the note it is played at most; its kind from the shortlist; and `sound`, the sound the import made of it before the pure-buzz rule, recorded on 3 December 2026 from the harvest of the scene songs (`scripts/harvest-scene-instruments.js`).

`tests/unit/allocator/pure-buzz.test.js` uses them: every drum must import byte for byte as `sound`, and every buzz sound must sound at every key.

Sounds taken from scene songs ship as CC0 with no source line (LIC-006), as the app's library does.
