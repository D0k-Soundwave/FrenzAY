// SPDX-License-Identifier: GPL-3.0-or-later
// The glossary: every term once, in plain words (docs/17 section 5). Made from the help text by scripts/make-help-data.js:
// change the words there, never only here.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var help = ui.help = ui.help || {};
  help.TERMS = [
   {
    "term": "128K",
    "aka": [
     "Spectrum 128",
     "+2",
     "+3",
     "+2A"
    ],
    "plain": "The ZX Spectrum models with the AY sound chip built in. {app}'s main target machine.",
    "more": "Its sound chip runs at 1.7734 MHz and it updates music 50 times a second."
   },
   {
    "term": "7th",
    "aka": [
     "seventh",
     "maj7",
     "m7",
     "Minor 7th",
     "Major 7th"
    ],
    "plain": "A chord with a fourth note added on top, 10 or 11 semitones above the root. It sounds richer or jazzier than a plain chord.",
    "more": "m7 adds the note 10 semitones up; maj7 adds 11."
   },
   {
    "term": ".asm",
    "aka": [
     "assembler source"
    ],
    "plain": "A text file of machine-code instructions that a game programmer can put straight into their game.",
    "more": "Includes {app}'s own player, free to use with no conditions."
   },
   {
    "term": ".mod",
    "aka": [
     "MOD",
     "Amiga module"
    ],
    "plain": "A music file from the Amiga computer, usually with 4 parts playing at once and recorded sounds for instruments.",
    "more": "{app} fits it onto the AY's 3 channels in the Conversion Lab."
   },
   {
    "term": ".nex",
    "aka": [
     "Next file"
    ],
    "plain": "A program file the Spectrum Next runs straight from its memory card. {app} puts the song and a player in it.",
    "more": ""
   },
   {
    "term": ".psg",
    "aka": [
     "register log"
    ],
    "plain": "A file that records exactly what was sent to the sound chip, frame by frame. It plays exactly but can't be edited as a song.",
    "more": ""
   },
   {
    "term": ".pt3",
    "aka": [
     "PT3",
     "Pro Tracker 3"
    ],
    "plain": "The most widely used Spectrum music file. Other music programs such as Vortex Tracker can open and edit it.",
    "more": "It holds 3 channels; anything extra is folded in when exporting."
   },
   {
    "term": ".tap",
    "aka": [
     "tape file"
    ],
    "plain": "A copy of a Spectrum cassette tape as a file. Load it on a Spectrum or emulator and the music plays by itself.",
    "more": ""
   },
   {
    "term": ".vgm",
    "aka": [
     "Video Game Music"
    ],
    "plain": "A common file for recordings of game-console and computer sound chips, frame by frame.",
    "more": ""
   },
   {
    "term": ".ym",
    "aka": [
     "YM file"
    ],
    "plain": "A recording of what was sent to the sound chip, frame by frame, as used for Atari ST music. It is compressed to keep it small.",
    "more": ""
   },
   {
    "term": "Amiga",
    "aka": [],
    "plain": "A 1980s home computer whose music files (MODs) used 4 parts and recorded sounds.",
    "more": ""
   },
   {
    "term": "Arpeggio",
    "aka": [
     "arp",
     "arpeggio chord"
    ],
    "plain": "Playing the notes of a chord one after another very fast, so one channel sounds like a chord.",
    "more": "Spectrum music uses this all the time because there are only 3 channels."
   },
   {
    "term": "Attack",
    "aka": [],
    "plain": "How quickly a sound reaches full loudness when the note starts. Short attack = a sharp click; long attack = it swells in.",
    "more": ""
   },
   {
    "term": "AY",
    "aka": [
     "AY-3-8912",
     "AY chip",
     "PSG"
    ],
    "plain": "The sound chip in the Spectrum 128K and later models. It has 3 channels, one noise maker and one envelope shared between them.",
    "more": "Made by General Instrument."
   },
   {
    "term": "Bar",
    "aka": [
     "measure"
    ],
    "plain": "A group of beats, usually 4. Music is counted in bars, like lines in a poem.",
    "more": ""
   },
   {
    "term": "Bass",
    "aka": [
     "bass part",
     "bass clef"
    ],
    "plain": "The low notes that give music its weight. As a staff, the bass clef is used for low notes.",
    "more": ""
   },
   {
    "term": "Beat",
    "aka": [],
    "plain": "The steady pulse you tap your foot to.",
    "more": ""
   },
   {
    "term": "bpm",
    "aka": [
     "beats per minute"
    ],
    "plain": "How many beats there are in one minute. Higher bpm = faster music.",
    "more": ""
   },
   {
    "term": "Buzzer",
    "aka": [
     "buzz",
     "buzz bass",
     "buzzer bass"
    ],
    "plain": "Using the chip's envelope so fast that it becomes a note itself. It makes the classic growly Spectrum bass.",
    "more": "Only one channel at a time can use it, because there is one envelope."
   },
   {
    "term": "Byte",
    "aka": [
     "bytes"
    ],
    "plain": "The smallest amount of memory a computer works with, enough for one letter or a number from 0 to 255.",
    "more": ""
   },
   {
    "term": "Capo",
    "aka": [],
    "plain": "A clamp on a guitar's neck that raises every string by the same amount, so the same finger shapes play higher.",
    "more": ""
   },
   {
    "term": "Cents",
    "aka": [
     "cent"
    ],
    "plain": "Hundredths of a semitone, used to say how far out of tune a note is. Under 5 cents most people can't hear it.",
    "more": ""
   },
   {
    "term": "Channel",
    "aka": [
     "voice",
     "A",
     "B",
     "C"
    ],
    "plain": "One of the chip's sound outputs. Each channel plays one note at a time; the AY has 3 (A, B, C).",
    "more": "The Next has 3 chips, so 9 channels."
   },
   {
    "term": "Chip",
    "aka": [
     "sound chip"
    ],
    "plain": "The part inside the computer that makes the sound.",
    "more": ""
   },
   {
    "term": "Chord",
    "aka": [],
    "plain": "Several notes played together.",
    "more": ""
   },
   {
    "term": "Clock",
    "aka": [
     "chip clock"
    ],
    "plain": "How fast the sound chip ticks. The same settings play at a slightly different pitch on a faster or slower clock.",
    "more": "128K 1.7734 MHz, Pentagon 1.75 MHz, Atari ST 2 MHz."
   },
   {
    "term": "Command search",
    "aka": [
     "Ctrl+K"
    ],
    "plain": "A box where you type what you want to do and {app} finds the command.",
    "more": ""
   },
   {
    "term": "Conversion Lab",
    "aka": [
     "Convert"
    ],
    "plain": "The screen where an imported song is fitted onto the chip in several ways, so you can listen and pick the one you like.",
    "more": ""
   },
   {
    "term": "DAW",
    "aka": [],
    "plain": "A music program on a computer, such as the ones used in studios. MIDI files open in almost all of them.",
    "more": "Short for \"digital audio workstation\"."
   },
   {
    "term": "Decay",
    "aka": [],
    "plain": "How quickly a sound fades after it starts.",
    "more": ""
   },
   {
    "term": "Delay",
    "aka": [
     "delay note"
    ],
    "plain": "Starting a note a little late, by a few frames.",
    "more": ""
   },
   {
    "term": "Diminished",
    "aka": [
     "dim"
    ],
    "plain": "A tense, uneasy chord made of notes 3 semitones apart.",
    "more": ""
   },
   {
    "term": "Dot",
    "aka": [
     "dotted note"
    ],
    "plain": "A dot after a note makes it half as long again.",
    "more": ""
   },
   {
    "term": "Drum",
    "aka": [
     "kick",
     "snare",
     "hi-hat",
     "kit"
    ],
    "plain": "Short sounds that keep the beat. A kick is the low thud, a snare the sharp crack, a hi-hat the light tick.",
    "more": "On the AY, drums are mostly made from noise."
   },
   {
    "term": "Echo",
    "aka": [],
    "plain": "A softer copy of a part, played a little later.",
    "more": ""
   },
   {
    "term": "Effect",
    "aka": [
     "effect code",
     "FX"
    ],
    "plain": "An instruction on a note that changes how it plays, such as a slide or a wobble.",
    "more": "In Pro view, effects are written as short codes like 1xx."
   },
   {
    "term": "Emulator",
    "aka": [],
    "plain": "A program that copies how an old computer works, so its software runs on a modern PC or phone.",
    "more": ""
   },
   {
    "term": "Envelope",
    "aka": [
     "volume envelope"
    ],
    "plain": "How a sound's loudness changes over time: how it starts, holds and fades.",
    "more": ""
   },
   {
    "term": "Export",
    "aka": [],
    "plain": "Saving your song as a file another machine or program can use.",
    "more": ""
   },
   {
    "term": "Fade out",
    "aka": [],
    "plain": "The note gets quieter until it stops.",
    "more": ""
   },
   {
    "term": "Flat",
    "aka": [
     "♭"
    ],
    "plain": "A note one semitone lower.",
    "more": ""
   },
   {
    "term": "Follow",
    "aka": [
     "follow playback"
    ],
    "plain": "The view scrolls by itself to keep the playing note in sight.",
    "more": ""
   },
   {
    "term": "Frame",
    "aka": [
     "frames"
    ],
    "plain": "One \"tick\" of the music. The Spectrum updates its music 50 times a second, so one frame is 20 milliseconds (0.02 seconds).",
    "more": "Exactly 19.99 ms on a 128K and 20.48 ms on a Pentagon."
   },
   {
    "term": "Fret",
    "aka": [],
    "plain": "A position on a guitar's neck. Fret 0 is the open string; each fret up is one semitone higher.",
    "more": ""
   },
   {
    "term": "Game-safe",
    "aka": [],
    "plain": "An export setting for games: a small, quick player that keeps one channel free for sound effects.",
    "more": ""
   },
   {
    "term": "Glide",
    "aka": [
     "3xyz",
     "glide to note",
     "portamento"
    ],
    "plain": "The pitch slides smoothly from the last note to the new one.",
    "more": ""
   },
   {
    "term": "Hardware envelope",
    "aka": [
     "envelope (chip)",
     "shape"
    ],
    "plain": "A pattern of loudness the chip makes by itself, repeating or once. There is only one, shared by all 3 channels.",
    "more": "Played very fast, it becomes the buzzer bass sound."
   },
   {
    "term": "Hex",
    "aka": [
     "hexadecimal",
     "0A",
     "0C",
     "0F"
    ],
    "plain": "Counting in sixteens, using 0–9 then A–F. Trackers use it to keep numbers short: 0A is 10, 0F is 15, 10 is 16.",
    "more": ""
   },
   {
    "term": "Hi-hat",
    "aka": [],
    "plain": "A light, ticking drum sound. On the AY it is a very short burst of noise.",
    "more": ""
   },
   {
    "term": "Hz",
    "aka": [
     "hertz"
    ],
    "plain": "How many times something happens each second.",
    "more": ""
   },
   {
    "term": "Inspector",
    "aka": [],
    "plain": "The panel on the right that shows the settings of whatever you have selected.",
    "more": ""
   },
   {
    "term": "Instrument",
    "aka": [
     "sound"
    ],
    "plain": "The sound a note plays with, like choosing piano or guitar. In {app} you design how its loudness, pitch and noise change over time.",
    "more": "Some Spectrum tools call these \"samples\"."
   },
   {
    "term": "Interval",
    "aka": [],
    "plain": "The distance between two notes, counted in semitones.",
    "more": ""
   },
   {
    "term": "KB",
    "aka": [
     "kilobyte"
    ],
    "plain": "1,024 bytes. A 128K Spectrum has 128 KB of memory.",
    "more": ""
   },
   {
    "term": "Key",
    "aka": [],
    "plain": "The set of notes a song mostly uses, named after its home note, such as A minor.",
    "more": ""
   },
   {
    "term": "Lead",
    "aka": [],
    "plain": "The main tune you'd hum along to.",
    "more": ""
   },
   {
    "term": "Loop",
    "aka": [],
    "plain": "Going back and repeating. A song loop repeats from a chosen point; a sound loop repeats part of an instrument while the note is held.",
    "more": ""
   },
   {
    "term": "Lossless",
    "aka": [],
    "plain": "Saved without losing any detail. Lossless audio files are large.",
    "more": ""
   },
   {
    "term": "Major",
    "aka": [
     "M3",
     "major chord"
    ],
    "plain": "A bright, happy-sounding chord. A major third is a gap of 4 semitones.",
    "more": ""
   },
   {
    "term": "MHz",
    "aka": [
     "megahertz"
    ],
    "plain": "A million ticks a second.",
    "more": ""
   },
   {
    "term": "MIDI",
    "aka": [],
    "plain": "A standard way of storing notes (not sound) that almost every music program can open.",
    "more": ""
   },
   {
    "term": "Minor",
    "aka": [
     "m",
     "m3",
     "minor chord"
    ],
    "plain": "A darker, sadder-sounding chord. A minor third is a gap of 3 semitones.",
    "more": ""
   },
   {
    "term": "Mixer",
    "aka": [
     "mixer dock"
    ],
    "plain": "The part of the screen where you set each channel's loudness and switch it on or off. On the chip, the mixer also chooses tone, noise or both for each channel.",
    "more": ""
   },
   {
    "term": "ms",
    "aka": [
     "millisecond",
     "milliseconds"
    ],
    "plain": "One thousandth of a second. 1000 ms = 1 second.",
    "more": ""
   },
   {
    "term": "MP3",
    "aka": [],
    "plain": "A small sound file, good for sharing. It loses a little detail to save space.",
    "more": ""
   },
   {
    "term": "MusicXML",
    "aka": [],
    "plain": "A standard file for written music that notation programs open.",
    "more": ""
   },
   {
    "term": "Mute",
    "aka": [],
    "plain": "Silence a channel while you work, without deleting anything.",
    "more": ""
   },
   {
    "term": "Natural",
    "aka": [
     "♮"
    ],
    "plain": "Cancels a sharp or flat, back to the plain note.",
    "more": ""
   },
   {
    "term": "Next",
    "aka": [
     "Spectrum Next",
     "ZX Spectrum Next"
    ],
    "plain": "A modern Spectrum-compatible computer with 3 AY chips, so up to 9 channels.",
    "more": ""
   },
   {
    "term": "Noise",
    "aka": [],
    "plain": "A hissing sound with no pitch, used for drums and effects. The chip has one noise maker shared by all 3 channels.",
    "more": ""
   },
   {
    "term": "Notation",
    "aka": [
     "sheet music",
     "score",
     "staff"
    ],
    "plain": "Music written as dots on five lines, as musicians read it.",
    "more": ""
   },
   {
    "term": "Note",
    "aka": [
     "C-4",
     "A-3",
     "note name"
    ],
    "plain": "A single musical sound with a pitch. {app} writes notes as letter, sharp sign and octave: C-4 is middle C, C#4 is the next note up.",
    "more": ""
   },
   {
    "term": "Nudge",
    "aka": [],
    "plain": "Moving a note a row or two earlier or later to make room.",
    "more": ""
   },
   {
    "term": "Octave",
    "aka": [],
    "plain": "The jump from one note to the same note higher or lower, such as C-3 to C-4. It is 12 semitones. Notes an octave apart sound alike.",
    "more": ""
   },
   {
    "term": "Ornament",
    "aka": [],
    "plain": "Spectrum trackers' name for an arpeggio pattern that can be attached to any note.",
    "more": ""
   },
   {
    "term": "Pad",
    "aka": [],
    "plain": "A soft, long sound that fills in the background.",
    "more": ""
   },
   {
    "term": "Pattern",
    "aka": [
     "P07"
    ],
    "plain": "A block of rows of music, usually 64, for all channels. Songs are built by playing patterns in order.",
    "more": ""
   },
   {
    "term": "Pentagon",
    "aka": [],
    "plain": "A Russian-made Spectrum clone. Its sound chip and timing are slightly slower, so songs play about 2.4% slower and slightly lower.",
    "more": "Chip at 1.75 MHz, one frame every 20.48 ms."
   },
   {
    "term": "Percussion",
    "aka": [],
    "plain": "Drums and other untuned sounds. As a staff, the percussion clef shows drums.",
    "more": ""
   },
   {
    "term": "Period",
    "aka": [
     "tone period",
     "noise period",
     "envelope period"
    ],
    "plain": "The number the chip uses to set a pitch or rate. A bigger period means a lower, slower sound.",
    "more": "Pitch in Hz = clock ÷ (16 × period)."
   },
   {
    "term": "Piano roll",
    "aka": [
     "roll"
    ],
    "plain": "A view where notes are bars on a grid: higher up is higher pitch, longer bar is longer note.",
    "more": ""
   },
   {
    "term": "Player",
    "aka": [
     "player routine"
    ],
    "plain": "The small program, saved with your song, that plays it on the Spectrum.",
    "more": "{app}'s players are its own and free to use with no conditions."
   },
   {
    "term": "Player time",
    "aka": [
     "CPU"
    ],
    "plain": "How much of the Spectrum's time each frame the music player uses. The rest is left for the game.",
    "more": ""
   },
   {
    "term": "Pluck",
    "aka": [],
    "plain": "A sound that starts sharp and fades fast, like a plucked string.",
    "more": ""
   },
   {
    "term": "Position",
    "aka": [
     "song order",
     "order list"
    ],
    "plain": "The list of patterns in the order the song plays them. \"Position 03\" is the 4th entry (counting from 00).",
    "more": ""
   },
   {
    "term": "Power chord",
    "aka": [
     "power"
    ],
    "plain": "A chord of just the root and the note 7 semitones up. Strong and plain, as used in rock.",
    "more": ""
   },
   {
    "term": "Pro view",
    "aka": [
     "Pro"
    ],
    "plain": "The view for experienced users: the tracker grid with effect codes.",
    "more": ""
   },
   {
    "term": "Register",
    "aka": [],
    "plain": "One of the chip's 16 small settings, each holding a number. Changing registers is how a program makes the chip play.",
    "more": ""
   },
   {
    "term": "Release",
    "aka": [],
    "plain": "How long a sound takes to fade after the note ends.",
    "more": ""
   },
   {
    "term": "Rest",
    "aka": [],
    "plain": "A silence of a set length.",
    "more": ""
   },
   {
    "term": "Root",
    "aka": [],
    "plain": "The note a chord is built on and named after.",
    "more": ""
   },
   {
    "term": "Row",
    "aka": [
     "step"
    ],
    "plain": "One line of a pattern. Each row lasts the number of frames set by Speed.",
    "more": ""
   },
   {
    "term": "Sample",
    "aka": [],
    "plain": "A short recording of a real sound. In older Spectrum tools, \"sample\" also means an instrument's settings table.",
    "more": ""
   },
   {
    "term": "Second",
    "aka": [
     "s"
    ],
    "plain": "A normal second of time.",
    "more": ""
   },
   {
    "term": "Section",
    "aka": [],
    "plain": "A named part of the song, such as Intro, Verse or Chorus.",
    "more": ""
   },
   {
    "term": "Semitone",
    "aka": [],
    "plain": "The smallest step between notes on a piano: from one key to the very next, black or white.",
    "more": ""
   },
   {
    "term": "Sharp",
    "aka": [
     "#",
     "♯"
    ],
    "plain": "A note one semitone higher.",
    "more": ""
   },
   {
    "term": "Showcase",
    "aka": [],
    "plain": "An export setting that uses every trick for the best sound, for music-only releases. It needs more of the Spectrum's time.",
    "more": ""
   },
   {
    "term": "Simple view",
    "aka": [
     "Simple"
    ],
    "plain": "The view for beginners: piano roll and plain-language settings, no effect codes.",
    "more": ""
   },
   {
    "term": "Slide",
    "aka": [
     "1xyz",
     "2xyz",
     "slide up",
     "slide down",
     "slide in"
    ],
    "plain": "The pitch moves smoothly up or down while the note plays.",
    "more": ""
   },
   {
    "term": "Snap",
    "aka": [],
    "plain": "Notes you place line up with the nearest row or beat.",
    "more": ""
   },
   {
    "term": "Solo",
    "aka": [],
    "plain": "Hear only this channel, so you can check it on its own.",
    "more": ""
   },
   {
    "term": "Speed",
    "aka": [],
    "plain": "How many frames each row lasts. A smaller speed plays faster.",
    "more": "Speed 6 is the usual default."
   },
   {
    "term": "Split",
    "aka": [
     "split view"
    ],
    "plain": "Two views side by side or above each other, showing the same music.",
    "more": ""
   },
   {
    "term": "Staff",
    "aka": [
     "stave",
     "staves"
    ],
    "plain": "The five lines that written notes sit on.",
    "more": ""
   },
   {
    "term": "Sus",
    "aka": [
     "sus2",
     "sus4",
     "Sus 4"
    ],
    "plain": "A chord with the middle note swapped for one 2 or 5 semitones above the root. It sounds open and unfinished.",
    "more": ""
   },
   {
    "term": "Sustain",
    "aka": [],
    "plain": "How loud a sound stays while the note is held.",
    "more": ""
   },
   {
    "term": "Tab",
    "aka": [
     "tablature"
    ],
    "plain": "Guitar or bass music written as numbers on lines: each line is a string and each number a fret.",
    "more": ""
   },
   {
    "term": "Tempo",
    "aka": [],
    "plain": "How fast the music goes, counted in beats per minute (bpm).",
    "more": ""
   },
   {
    "term": "Tie",
    "aka": [],
    "plain": "Joins two notes of the same pitch into one longer note.",
    "more": ""
   },
   {
    "term": "Time signature",
    "aka": [
     "4/4"
    ],
    "plain": "How beats are grouped: 4/4 means 4 beats in each bar.",
    "more": ""
   },
   {
    "term": "Tone",
    "aka": [],
    "plain": "The chip's plain, buzzy musical note on a channel (a square wave).",
    "more": ""
   },
   {
    "term": "Tracker",
    "aka": [],
    "plain": "A music editor where the song is a grid of rows read from top to bottom, one column per channel.",
    "more": "The classic way of writing Spectrum music."
   },
   {
    "term": "Transpose",
    "aka": [
     "move up",
     "move down"
    ],
    "plain": "Move notes up or down by the same amount, so the tune plays higher or lower.",
    "more": ""
   },
   {
    "term": "Treble",
    "aka": [
     "treble clef"
    ],
    "plain": "The staff used for higher notes, such as a tune.",
    "more": ""
   },
   {
    "term": "T-state",
    "aka": [
     "T-states"
    ],
    "plain": "The smallest step of the Spectrum's processor. A 128K does about 3.5 million a second; one frame is 70,908.",
    "more": ""
   },
   {
    "term": "Tuning",
    "aka": [],
    "plain": "Which note each guitar string plays when not pressed. Standard guitar tuning is E A D G B E.",
    "more": ""
   },
   {
    "term": "Vibrato",
    "aka": [
     "wobble"
    ],
    "plain": "A quick, gentle wobble in pitch that makes a note sound more alive.",
    "more": "Drawn in the instrument's pitch lane."
   },
   {
    "term": "Virtual channel",
    "aka": [
     "D",
     "channel D",
     "4th channel"
    ],
    "plain": "An extra part that borrows unused moments on the 3 real channels, so you can have 4 or more parts.",
    "more": "Some notes may be dropped when there is no room; {app} shows them."
   },
   {
    "term": "Volume",
    "aka": [
     "loudness",
     "vol"
    ],
    "plain": "How loud a channel is, from 0 (silent) to 15 (full).",
    "more": "Each step is about 3 decibels (the unit sound engineers use for loudness), so going up one level sounds like a similar change anywhere on the scale."
   },
   {
    "term": "Volume slide",
    "aka": [
     "Axy"
    ],
    "plain": "The volume rises or falls smoothly while the note plays.",
    "more": ""
   },
   {
    "term": "WAV",
    "aka": [],
    "plain": "A full-quality sound file. Large, but plays anywhere.",
    "more": ""
   },
   {
    "term": "YM",
    "aka": [
     "YM2149"
    ],
    "plain": "A close relative of the AY chip, used in the Atari ST. Its volume steps and envelope are smoother.",
    "more": ""
   },
   {
    "term": "Block",
    "aka": [],
    "plain": "A named piece of the song, such as Verse 1. The song plays its blocks in order.",
    "more": "In Pro view a block is a pattern."
   },
   {
    "term": "Step",
    "aka": [
     "steps"
    ],
    "plain": "One box of time on the grid. Notes start on steps.",
    "more": "In Pro view a step is a row."
   },
   {
    "term": "Part",
    "aka": [
     "Tune",
     "Chords",
     "Bass",
     "Drums"
    ],
    "plain": "One line of the music with its own sound, such as the tune or the bass.",
    "more": "The chip can play three parts at once."
   },
   {
    "term": "Extra part",
    "aka": [],
    "plain": "A fourth or fifth part. The chip only plays three things at once, so {app} fits an extra part into quiet moments of the others.",
    "more": "In Pro view this is a virtual channel."
   },
   {
    "term": "Sound",
    "aka": [
     "sounds"
    ],
    "plain": "What a part sounds like: flute, bass guitar, drum kit.",
    "more": "In Pro view a sound is an instrument."
   },
   {
    "term": "Chord pattern",
    "aka": [],
    "plain": "The notes of a chord played one after another very fast, so one part sounds like a chord.",
    "more": "In Pro view this is an arpeggio or ornament."
   },
   {
    "term": "Buzz",
    "aka": [
     "uses buzz"
    ],
    "plain": "A bright, rough tone the chip can make, used for strings, brass and bass. The chip has only one, so one buzz sound plays at a time.",
    "more": "In Pro view this is the hardware envelope."
   },
   {
    "term": "Hiss",
    "aka": [
     "uses hiss"
    ],
    "plain": "A breathy, pitchless sound used for drums and breath. The chip has only one.",
    "more": "In Pro view this is noise."
   },
   {
    "term": "Lite",
    "aka": [
     "Lite version"
    ],
    "plain": "A stand-in for a buzz sound that uses a plain tone, used when two buzz sounds would overlap.",
    "more": ""
   },
   {
    "term": "Scale lock",
    "aka": [
     "padlock"
    ],
    "plain": "Keeps every note you enter inside the song's key, so nothing sounds wrong.",
    "more": ""
   },
   {
    "term": "Kit",
    "aka": [
     "drum kit"
    ],
    "plain": "A set of drum sounds chosen together.",
    "more": ""
   },
   {
    "term": "Beat (pattern)",
    "aka": [
     "Beats"
    ],
    "plain": "A ready-made drum rhythm you can drop into the drum grid.",
    "more": ""
   },
   {
    "term": "Metronome",
    "aka": [],
    "plain": "A click on every beat to help you keep time while recording. It is never saved in the song.",
    "more": ""
   },
   {
    "term": "Count-in",
    "aka": [],
    "plain": "One bar of clicks before recording starts, so you can come in on time.",
    "more": ""
   },
   {
    "term": "Style",
    "aka": [
     "style starter"
    ],
    "plain": "A ready-made starting point: sounds, a kit, a beat, chords and a tempo.",
    "more": ""
   },
   {
    "term": "Punch",
    "aka": [],
    "plain": "How sharply a sound starts.",
    "more": "In Pro view: attack."
   },
   {
    "term": "Fade",
    "aka": [],
    "plain": "How quickly a sound gets quieter after it starts.",
    "more": "In Pro view: decay."
   },
   {
    "term": "Hold",
    "aka": [],
    "plain": "How loud a sound stays while the note is held.",
    "more": "In Pro view: sustain."
   },
   {
    "term": "Tail",
    "aka": [],
    "plain": "How long a sound takes to die away after the note ends.",
    "more": "In Pro view: release."
   },
   {
    "term": "Brightness",
    "aka": [],
    "plain": "How sharp or soft the sound's tone is.",
    "more": ""
   },
   {
    "term": "Wobble",
    "aka": [],
    "plain": "A gentle, regular waver in pitch.",
    "more": "In Pro view: vibrato."
   },
   {
    "term": "Tidy timing",
    "aka": [
     "quantise"
    ],
    "plain": "Moving notes so they start exactly on the beat or a part of it.",
    "more": "beginner word"
   },
   {
    "term": "Tap tempo",
    "aka": [],
    "plain": "Setting the speed of the song by tapping in time.",
    "more": ""
   },
   {
    "term": "SD card",
    "aka": [
     "memory card"
    ],
    "plain": "A small card that holds files. Modern Spectrum add-ons load programs from one.",
    "more": ""
   },
   {
    "term": "DivMMC",
    "aka": [],
    "plain": "An add-on for the Spectrum that loads files from an SD card.",
    "more": ""
   },
   {
    "term": "Event marker",
    "aka": [
     "event",
     "Ev"
    ],
    "plain": "A value 01 to FF put on a row (Pro, the Ev column) that your program reads while the music plays, to know which frame something happens on: a beat, a drop, the end of a part.",
    "more": "Saved only in the .asm and binary. The machine guide, section 5, shows the bytes and a short example."
   },
   {
    "term": "Steady chip timing",
    "aka": [
     "steady writes"
    ],
    "plain": "An export setting, off by default, that makes the player write the sound chip at the same moment in every frame. For effects timed inside a frame; the music comes one frame later.",
    "more": "The machine guide, section 7a. Events say which frame; steady timing says when in the frame."
   }
  ];
})();
