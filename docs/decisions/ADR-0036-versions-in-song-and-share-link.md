# ADR-0036: Versions live inside the song; a shared link packs the song after the #

Status: Accepted (D0k, 13 and 14 December 2026; UIX-032, UIX-034, UIX-035)

## Context

Named versions of a song (UIX-034) must be saved in the project and survive a reload, going back to one must be one Undo step, and they must never leave the project unless asked. A song must also be shareable as a link that needs no server (UIX-032), working from a folder or a web page.

## Decision

- Versions are `song.versions`, a list of `{ name, time, song }` where `song` is the song as kept, without versions of its own. They are saved, autosaved and recovered with the project file as any other field of the song, with no change to the layout version: an older app that keeps unknown fields keeps them, one that does not simply drops them.
- An edit does not touch the versions: the store captures and puts back the song without `versions`, so Undo takes a Go back away and never takes a kept version away.
- A link is the project text of the song (without versions), compressed by the browser's own `CompressionStream('deflate')`, written in base 64 (URL safe) after `#s=` on the app's own address. It is read back by `DecompressionStream`, offline. `#song=` is read as well. No request is made.
- The game size for the Fits in my game meter is a Settings value, `gameKb`, 1 to 48 KB, 6 by default, and only a guide: the meter never blocks an export.

## Consequences

- A project with versions is as big as the song times its versions. A song with many versions is slow to autosave; the Versions page says nothing about size yet.
- A long song makes a long link; some chat and mail apps cut long links, so the page says to send the file instead.
- Browsers without the compression streams cannot make or read a link; the app says so.
