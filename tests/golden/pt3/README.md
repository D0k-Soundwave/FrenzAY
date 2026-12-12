# Real PT3 songs for testing

Six PT3 songs by **Shiru (shiru8bit)**, used under **CC BY 3.0** (https://creativecommons.org/licenses/by/3.0/). They are unchanged copies of the files in `docs/specs/test-songs/pt3/`; `SOURCES.md` there gives each song's source page, download date and SHA-256, which the tests check.

| File | Title in the file | Saved by | Note table |
|---|---|---|---|
| `moonlight.pt3` | MOONLIGHT | Pro Tracker 3.5 | 1 |
| `summer.pt3` | SUMMER | Pro Tracker 3.5 | 1 |
| `timeup.pt3` | TIME UP | Pro Tracker 3.5 | 1 |
| `under_the_sun.pt3` | Under the Sun | Vortex Tracker II | 2 |
| `enchanted_woods.pt3` | Enchanted Woods | Vortex Tracker II | 2 |
| `proper_summer.pt3` | Proper Summer | Vortex Tracker II | 2 |

They are test data only. They are not part of the app and are never included in exported music.

What the tests do with them (`tests/unit/formats/pt3-edges.test.js`): each must load with the right title, speed, positions and note table; every channel of every pattern must end exactly on its pattern's last line (which holds only if every command was read with the right number of bytes); each must play; and each, written out again and read back, must play identically.

What the tests cannot do yet: compare the notes and timing with a reference player. That needs register captures, which are not made yet. Note table 2 is also not yet known to the app, so the three songs that use it play in equal temperament and say so.
