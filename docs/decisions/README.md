# Architecture Decision Records

Format: `ADR-NNNN-title.md` with Status, Context, Decision, Consequences. Each record states the rule in force. Add a new ADR for any significant decision.

| ADR | Title | Status |
|---|---|---|
| 0002 | GPL-3.0-or-later app, 0BSD players, user owns music | Accepted |
| 0003 | The chip engine is AY and YM; the beeper is a source beside the chip | Accepted |
| 0004 | Register stream as the common currency | Accepted |
| 0005 | Clean-room players | Accepted |
| 0006 | Targets: 128K and Pentagon in v1; the engine ready for every machine | Accepted |
| 0007 | Load-and-play exports with Game-safe and Showcase profiles | Accepted |
| 0009 | One responsive UI for desktop, tablet and phone | Accepted |
| 0010 | Notation and tab views using VexFlow | Accepted |
| 0011 | Product name is FrenzAY | Accepted |
| 0012 | Web only, no desktop wrapper | Accepted |
| 0013 | How sound starts when the app is opened from a folder | Accepted |
| 0014 | How the whole-song planner plans | Superseded in part (17 December 2026, foundation.md) |
| 0015 | Smaller Spectrum exports: a packed .tap and three changes for XAY 1.5 | Accepted: every saving counts |
| 0016 | PT3 for every song that fits it cleanly, and how the fitter decides | Superseded in part (17 December 2026, foundation.md) |
| 0017 | Each export's player is assembled in the app, with only what its song uses | Accepted |
| 0018 | How XAY 1.5's data items are built, and the readings the spec left open | Accepted |
| 0019 | How the packed .tap is laid out and run | Accepted |
| 0020 | Player variants and placement, and what waits | Accepted |
| 0021 | Song sets, scratch bytes and song data in bank 7 | Accepted |
| 0022 | The combination search | Accepted |
| 0023 | Songs with parts in the compact form | Superseded in part (17 December 2026, foundation.md) |
| 0024 | Larger players always play smaller players' data; the data says its layout | Accepted |
| 0025 | The deferred XAY items, first part: sharing in sets, contended memory, the packed song apart, and three measures | Accepted |
| 0026 | The compact player's working memory at any byte, laid out for each address | Accepted |
| 0027 | Volume rows by rule laid out for each address | Accepted |
| 0028 | The bank build | Accepted |
| 0029 | Packed bank blocks | Accepted |
| 0030 | Player state held in its own code | Accepted |
| 0031 | The effect player in the compact player's game build | Accepted |
| 0032 | One shared interaction layer for every view | Accepted |
| 0033 | The PT3 fitter writes the scene's PT3 features where they give the same frames | Accepted |
| 0034 | PT3 keeps the closest sound, then the most scene features, then size | Accepted |
| 0035 | PT3 judges the scene's way per note; what saves as PT3 and what does not | Accepted |
| 0036 | Versions live inside the song; a shared link packs the song after the # | Accepted |
| 0037 | An imported PT3 is saved back from the file it came from | Accepted |
| 0038 | Our AY format family: one shared base and a part for each machine | Proposed |
