<div align="center">

# FrenzAY

**A music tool for the AY and YM sound chips that runs in your browser.**

![License: GPL v3](https://img.shields.io/badge/license-GPL%20v3-blue?style=for-the-badge)
![Status: In development](https://img.shields.io/badge/status-in%20development-orange?style=for-the-badge)
![Runs in](https://img.shields.io/badge/runs%20in-browser-brightgreen?style=for-the-badge)

</div>

![FrenzAY in Simple view with a song open](docs/screenshots/FrenzAY-simple.png)

FrenzAY is for writing music for the AY-3-8912 and YM2149, the three-voice
sound chips inside the ZX Spectrum 128K and the Pentagon, and in many other
machines of the time. It's built for the 128K and the Pentagon first, and laid
out from the ground up so that other machines with these chips can follow.

It runs in a web browser, from a folder on your own computer, so there's
nothing to install and it works offline. It's meant to be easy enough for
someone who has never written a note, and deep enough for someone who has used
trackers for thirty years.

## Why the chip is a puzzle

![The Pro grid with the channel letters and the buzz column](docs/screenshots/FrenzAY-pro.png)

The AY has three square-wave voices, one noise source shared between them, and
one hardware envelope, the "buzz", also shared. That's the whole orchestra.
Drums, bass, chords and melody all have to come out of three voices, and two of
the chip's best sounds can only be used by one voice at a time.

FrenzAY keeps track of that for you. It shows which channel each part plays on
and which side of the stereo it sits, it blocks out places where a note can't
fit, and its planner works out how to get four parts out of the three
channels by sharing them frame by frame. What you hear in the app is what the
Spectrum plays.

## What it does

This is a rough tour. The help inside the app goes into proper detail.

**Three ways in.** On first start you say whether you're new to music tools,
used to a DAW, or used to trackers. Simple view is a piano roll with chords,
drum boxes and parts, in plain words. Pro view has three layouts of the same
song, Standard, Classic and Timeline, with a tracker grid that follows Pro
Tracker 3 and Vortex conventions. You can switch at any time without losing
your place or stopping the music.

**Starters and lessons.** Ten starters, nine styles and an empty one, each style with its own tune and
instruments: Game loop, Demo tune, Sci-fi, Drum and bass, Italo disco, Blues,
Reggae and ska, Metal and Lo-fi beats. Lessons walk you through making a song
in Simple view, starting with a four-chord pop tune.

**Sounds.** A library of more than 180 chip sounds, and several ways to make your
own: describe it, blend two, copy a sound from a recording, thicken it, shape
it with sliders, or draw the wave and let FrenzAY find how the chip can play
it. A sound effect designer makes jumps, coins, shots, explosions, power-ups
and hits for games. You can keep your own sounds in the browser and import or
export them.

**Writing.** Notes, chords, drums, loops and moves (vibrato, slides and buzz
sweeps), extra Pro columns, sound lanes that loop on their own, select, cut,
copy and paste everywhere, and undo for everything. While the song plays, every
change is heard at once, and every view follows the music.

**Exact timing.** Every song plays at its true tempo and at each machine's real
frame rate (50.02 frames a second on the 128K, 48.83 on the Pentagon), in the
app, in WAV files and in every export.

### Bringing music in

FrenzAY opens PT3 and STC tracker files, MIDI, MOD, MusicXML and guitar tab.
An imported song becomes editable parts in Simple view as well as Pro, with all
its data kept, and a report says what was converted and how.

### Getting music out

| | Formats |
|---|---|
| For the Spectrum | `.tap` and `.tzx` tapes that play on their own, `.asm` and binary for your own programs, `.xay` |
| Tracker files | `.pt3`, for songs written within what PT3 can hold |
| Register streams | `.psg` `.ym` `.vgm` |
| Sound | `.wav`, with loop repeats and a fade-out, and stems |
| Notation | `.musicxml`, printed scores and guitar tab |

Spectrum exports come smallest first: the player is assembled for the one song,
holding only what that song uses, and the player and the song can each be
placed anywhere in memory. Players are written from scratch for FrenzAY.

There's also `.FrenzAY`, the project file. It keeps everything and works for
any machine. Use it while you're working, and export when you want to hand the
music on.

### Bits and pieces

- Autosave into the browser, with restore at the next start.
- Phones and tablets work, held sideways.
- Chrome, Edge and Firefox on computers, and Chrome on Android.

## Getting it

Try it straight away online:
[d0k-soundwave.github.io/FrenzAY](https://d0k-soundwave.github.io/FrenzAY/)

Or clone the repository and open `index.html`. It's the same thing. Either
way it runs on your own machine: nothing to install, and nothing you write
leaves your computer. There's no packaged release yet.

## Where it's at

FrenzAY is **in development**, heading for its first release. The first release
covers the ZX Spectrum 128K and the Pentagon. Not built yet: a guide to music and
song making under Help (the lessons are built), lessons for Pro view, sampled
drums on a switchable fourth track, a buzz that plays once, and a picture of the
whole sound on every screen where you shape one.

After that, the ZX Spectrum Next, and other machines with these chips.

## Why I made it

There are some great AY trackers, but most of them expect you to know
trackers already, and many are closed, so nobody else can extend or fix them.
I wanted something a beginner could pick up and make a proper Spectrum tune
with, that a scener would still want to use, and that runs on pretty much any
machine with no install.

It's written in plain HTML, CSS and JavaScript, with no build step. It's GPL
on purpose: if something's missing, add it. And if I ever stop working on it,
I'd hope someone else picks it up and carries on.

## Getting involved

- **Repository:** [github.com/D0k-Soundwave/FrenzAY](https://github.com/D0k-Soundwave/FrenzAY/)
- **Bugs and ideas:** open a [GitHub issue](https://github.com/D0k-Soundwave/FrenzAY/issues)
- **Forks, fixes and add-ons** are very welcome. That's what the licence is for.

FrenzAY is part of Soundwave.Team, from the Raww Arse demo group.

## Licence

- **The app:** GNU General Public License v3.0 or later. See [LICENSE](LICENSE.md).
- **The players, and anything inside an exported file:** 0BSD, so you can use
  them in your own games and demos with no conditions.
- **Presets, kits, starters and example songs:** CC0.
- **The music you make is yours.**
