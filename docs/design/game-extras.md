# Game extras: event markers, music volume and fade

Status: **design-side specification, 23 November 2026, approved by D0k the same day** (EXP-009, EXP-010; roadmap M5.8). Builds on `docs/design/game-export.md`. Player changes are in `compact-player-spec.md` version 1.4 and `stream-player-spec.md` version 1.6.

Figures are marked [M] measured, [P] published, [C] computed, [A] assumed.

## 1. What a game or demo gets

The block keeps its first ten bytes exactly as now (three jumps, then the finished flag), so a game written against an earlier export still works. Five bytes follow:

| Address | Size | Name | Read or write | Meaning |
|---|---|---|---|---|
| start + 0, + 3, + 6 | 3 each | Start, Play, Stop | call | Unchanged (`game-export.md` section 3) |
| start + 9 | 1 | Finished | read | Unchanged |
| start + 10 | 1 | Event | read | The value of the most recent event marker, 1 to 255; 0 until the first one. Start sets it to 0 |
| start + 11 | 1 | Event count | read | Goes up by one each time an event marker plays (from 255 back to 0), so the game sees a repeat of the same value. Start sets it to 0 |
| start + 12 | 1 | Volume target | write | The music volume wanted, 0 (silent) to 15 (full). Start sets it to 15 |
| start + 13 | 1 | Fade speed | write | Frames between steps while the volume moves to the target. 0 = jump to the target at once. Start sets it to 0 |
| start + 14 | 1 | Volume now | read | The music volume being used, 0 to 15. Start sets it to 15 |
| start + 15 | 2 | Song address | write | Where the song (or song set) is. The export sets it to the first byte after the player; the game may write another address before calling Start, to keep the song elsewhere or switch songs (25 November 2026, `compact-player-spec.md` 15.10.2) |
| start + 17 | 1 | Song number | write | Only in an export of several songs (a song set, `compact-player-spec.md` 15.9.3): which song Start plays, 0 for the first. Not present for a single song |

Examples: fade out over about a second, write 0 to Volume target and 3 to Fade speed (15 steps of 3 frames, 45 frames [C]). Duck under a sound effect, write 10 to Volume target with Fade speed 0. Fade back in, write 15 with any speed.

## 2. What the volume does

- Every frame, after the song has worked out the three channel volumes and before they are written to the chip, each is lowered by (15 minus Volume now), never below 0.
- A channel playing the hardware envelope (the buzz) cannot be made quieter by steps. It plays as written while Volume now is above 0, and is silenced when Volume now reaches 0.
- Volume now moves one step towards Volume target every Fade speed frames, or at once when Fade speed is 0.
- The finished flag, events and the song's position are not affected by the volume.

## 3. Event markers in the song

- Pro view: a row-wide column **Ev** beside the envelope period and noise columns (`pro-grid.md`), holding two hex digits, 01 to FF, or empty. Board drawn 25 November 2026 (`mockups/desktop-29-pro-grid-events.png`, `desktop-30-pro-grid-events-1366.png`), approved by D0k on 25 November 2026.
- Simple view: not shown. Events are for game and demo authors.
- An event fires on the frame its row starts, the same frame the row's notes start.
- Exports: kept in the .asm and binary. The .tap ignores them. PT3, PSG, YM, VGM and WAV cannot hold them; the export report says so once (help text section U).

## 4. Size (EXP-008, EXP-011)

- The five bytes and the song address are always present, so the layout never moves. The song number byte is present only in a song set, after every fixed byte.
- The code that sets the event bytes is included only when the song has at least one event marker.
- The code for volume and fade is included only when "Music volume and fade" is ticked in the .asm details row (Pro view; off by default, so Simple view never includes it).
- When a part is left out, its bytes stay but do nothing: Event stays 0, and the volume bytes have no effect. The ready check says which parts are in.
- Cost of each part: to be measured by the implementer and recorded in the figures register.

## 5. Tests

- Player against app: for every test song with event markers, the Event and Event count bytes after each Play call equal what the app's sequence says, on both machines.
- Volume: for each Volume now from 0 to 15, the volumes written to the chip equal the rule of section 2, on every frame of every test song.
- Fade: from 15 to 0 and back at speeds 0, 1 and 3, Volume now follows the rule frame by frame.
- Layout: start + 0 to + 14 hold the same things in every game export, with and without the optional parts.
- Every new byte and code path is shown to fail when broken on purpose.
