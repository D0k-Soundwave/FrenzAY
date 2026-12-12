# Songs handed to the import balance

`import-songs.json` holds every song the MIDI and MOD conversion tests hand to the import's loudness balance (`optimise.balanceImportSteps`), exactly as handed over: 29 from `tests/unit/conversion/midi-song.test.js` and 3 from `tests/unit/conversion/mod-song.test.js`, recorded on 3 December 2026 by running those two test files with a hook that kept each song the balance was given. The MOD songs carry the sounds fitted to their samples, since a MOD import balances after the parts get them. The music is made in code by those tests; it is our own and released CC0, as the other fixture songs are. Each song's `meta.createdWith` is left empty (the app's name is kept in one place).

`tests/unit/optimise/balance-frames.test.js` uses them as the comparison set: the balance worked out from the register frames must give every balanced part the steps the render gives it.

If the importers change what they hand to the balance, these songs stay valid as songs to balance; record them again only to cover something new.
