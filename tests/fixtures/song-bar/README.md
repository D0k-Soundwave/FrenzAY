# Song bar fixtures

`game-before.json`: the SHA-256 of the .asm text and the binary of game
exports (seven test songs, the 128K and the Pentagon; the default build, the
music volume and fade, the song apart at 50,000 and the player at 40,000),
made with the players' sources as they were before the song bar was added to
the listening tape (EXP-015). tests/players/song-bar.test.js makes the same
exports now and holds them to these: the game exports are unchanged byte for
byte.
