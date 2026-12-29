# Song bar fixtures

`game-before.json`: the SHA-256 of the .asm text and the binary of game
exports (seven test songs, the 128K and the Pentagon; the default build, the
music volume and fade, the song apart at 50,000 and the player at 40,000),
made with the players' sources as they were before the song bar was added to
the listening tape (EXP-015). tests/players/song-bar.test.js makes the same
exports now and holds them to these: the game exports are unchanged byte for
byte.

Taken again on 29 December 2026 for the machine mark (FMT-043): each .asm
gains its one `machine EQU` line (0 on the 128K, 1 on the Pentagon); every
binary and song binary is as before. Old and new were compared leaf by leaf.
