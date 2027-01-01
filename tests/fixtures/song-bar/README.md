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

Taken again on 31 December 2026 for the switch to the one complete player
(EXP-044): every game export plays it now (56 of 56 were the compact or
stream player before), so all 56 .asm texts and binaries and the 14 song
binaries apart moved. Nothing else in the test changed; the old values are
in the file's history.

Taken again on 1 January 2027 for the steady chip timing line (help text CA):
every .asm header says whether steady chip timing is on or off (off here),
one more line, so all 56 .asm hashes moved; every binary and song binary is
as before.
