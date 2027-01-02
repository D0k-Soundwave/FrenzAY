// SPDX-License-Identifier: GPL-3.0-or-later
// The help entry for every help id (UIX-016..020). Made from the help text by scripts/make-help-data.js:
// change the words there, never only here.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var help = ui.help = ui.help || {};
  help.ENTRIES = {
   "app.logo": {
    "title": "{app}",
    "what": "{app}, AY music for the ZX Spectrum, from Soundwave.Team. Click for About: version, licence and credits.",
    "units": "",
    "terms": []
   },
   "menu.file": {
    "title": "File",
    "what": "New, open, save, import and export songs.",
    "units": "",
    "terms": [
     "export"
    ]
   },
   "menu.edit": {
    "title": "Edit",
    "what": "Undo, redo, cut, copy, paste and select.",
    "units": "",
    "terms": []
   },
   "menu.view": {
    "title": "View",
    "what": "Show or hide panels, switch display mode, choose a theme and zoom.",
    "units": "",
    "terms": []
   },
   "menu.song": {
    "title": "Song",
    "what": "Song-wide settings: target machine, chip, speed, timing, key and sections.",
    "units": "",
    "terms": [
     "speed",
     "chip"
    ]
   },
   "menu.pattern": {
    "title": "Pattern",
    "what": "Work on the current pattern: new, copy, transpose, clear, double or halve its length.",
    "units": "",
    "terms": [
     "pattern",
     "transpose"
    ]
   },
   "menu.instrument": {
    "title": "Instrument",
    "what": "Create, copy, load and save instruments and arpeggios.",
    "units": "",
    "terms": [
     "instrument",
     "arpeggio"
    ]
   },
   "menu.tools": {
    "title": "Tools",
    "what": "Helpers: sound check, Conversion Lab, buzzer bass wizard, drum designer.",
    "units": "",
    "terms": [
     "buzzer",
     "Conversion Lab"
    ]
   },
   "menu.help": {
    "title": "Help",
    "what": "The help pages, glossary, keyboard shortcuts, first-run tips and About.",
    "units": "",
    "terms": []
   },
   "top.search": {
    "title": "Search commands",
    "what": "Type what you want to do and pick it from the list. Faster than hunting through menus. Shortcut Ctrl+K.",
    "units": "",
    "terms": [
     "command search"
    ]
   },
   "top.song-title": {
    "title": "{name}",
    "what": "The song's name. Click to rename. It is also the default file name when you export.",
    "units": "",
    "terms": []
   },
   "top.saved": {
    "title": "Saved",
    "what": "Your changes are saved. It changes to \"Saving…\" while saving and \"Not saved\" if something went wrong (click for why).",
    "units": "",
    "terms": []
   },
   "top.chip": {
    "title": "Chip · {chip} · {machine}",
    "what": "Which sound chip and machine the song is written for. Changing it retunes the song so it still sounds right.",
    "units": "`clock`: \"{clock} million ticks a second.\"",
    "terms": [
     "chip",
     "AY",
     "YM",
     "128K",
     "Pentagon",
     "Next",
     "clock"
    ]
   },
   "top.simple-pro": {
    "title": "Simple / Pro",
    "what": "Simple shows the piano roll and plain settings. Pro shows the tracker grid and effect codes. Both edit the same song; switch any time.",
    "units": "",
    "terms": [
     "Simple view",
     "Pro view",
     "piano roll",
     "tracker",
     "effect"
    ]
   },
   "top.undo": {
    "title": "Undo (Ctrl+Z)",
    "what": "Takes back your last change. Press again to go further back.",
    "units": "",
    "terms": []
   },
   "top.redo": {
    "title": "Redo (Ctrl+Y)",
    "what": "Puts back a change you undid.",
    "units": "",
    "terms": []
   },
   "transport.play": {
    "title": "Play / Playing (Space)",
    "what": "Starts and pauses the music. Green means it is playing. Space does the same.",
    "units": "",
    "terms": []
   },
   "transport.stop": {
    "title": "Stop",
    "what": "Stops the music and goes back to where you started playing. Press twice to go to the start of the song.",
    "units": "",
    "terms": []
   },
   "transport.loop": {
    "title": "Loop pattern",
    "what": "When on, the current pattern repeats instead of carrying on through the song. Handy while you work on one part.",
    "units": "",
    "terms": [
     "loop",
     "pattern"
    ]
   },
   "transport.position": {
    "title": "Position · {pos} · {pattern} · {row}",
    "what": "Where the music is now: entry {pos} of the song order, pattern {pattern}, row {row}. Numbers are in hex.",
    "units": "`rows`: time from the song start, \"{m}:{ss}.{t} into the song.\"",
    "terms": [
     "position",
     "pattern",
     "row",
     "hex"
    ]
   },
   "transport.speed": {
    "title": "Speed · {n}",
    "what": "Speed: frames per row. The song plays {hz} frames a second.",
    "units": "`speed`; scale 1–12 with `speed` per option; machine note.",
    "terms": [
     "speed",
     "frame",
     "row",
     "ms"
    ]
   },
   "transport.rate": {
    "title": "{n}Hz",
    "what": "How many times a second the music is updated (the player rate). 50 Hz is standard on the Spectrum; faster rates allow smoother effects but use more of the Spectrum's time.",
    "units": "`rate`; scale 50, 100, 150, 200 Hz.",
    "terms": [
     "Hz",
     "player",
     "frame"
    ]
   },
   "transport.tempo": {
    "title": "Tempo · {n} bpm",
    "what": "How fast the music feels, in beats a minute. Any tempo plays true: where it needs it, rows take two neighbouring speeds in turn so the beat stays exact.",
    "units": "`tempo`, plus \"Speeds {speeds} at {rate} Hz, {rpb} rows a beat.\"",
    "terms": [
     "tempo",
     "bpm",
     "beat",
     "speed"
    ]
   },
   "transport.octave": {
    "title": "Octave · {n}",
    "what": "Which octave the computer keyboard plays. Z plays C-{n}. Higher = higher notes.",
    "units": "\"Z = C-{n}, Q = C-{n+1}.\"",
    "terms": [
     "octave",
     "note"
    ]
   },
   "transport.octave-step": {
    "title": "Octave and step",
    "what": "The octave new notes go in, and how many rows the cursor moves after each note.",
    "units": "",
    "terms": [
     "octave",
     "note",
     "row"
    ]
   },
   "transport.step": {
    "title": "Step · {n}",
    "what": "How many rows the cursor jumps down after you type a note. 0 = it stays put.",
    "units": "`rows`: \"{n} rows = {time} at the current speed.\"",
    "terms": [
     "row",
     "speed"
    ]
   },
   "transport.edit-mode": {
    "title": "Edit mode (on/off)",
    "what": "When on, typing on the keyboard writes notes into the song. When off, the keyboard only plays notes so you can try ideas safely.",
    "units": "",
    "terms": []
   },
   "transport.follow": {
    "title": "Follow playback",
    "what": "When on, the view scrolls to keep up with the playing music.",
    "units": "",
    "terms": [
     "follow"
    ]
   },
   "transport.channels": {
    "title": "Channels · {real} + {virtual} virtual",
    "what": "How many channels the song uses: {real} real ones on the chip and {virtual} virtual channels that borrow spare space.",
    "units": "",
    "terms": [
     "channel",
     "virtual channel"
    ]
   },
   "stage.write": {
    "title": "Write (F1 on the tab bar)",
    "what": "Write and edit the notes: tracker, piano roll, notation or tab.",
    "units": "",
    "terms": [
     "tracker",
     "piano roll",
     "notation",
     "tab"
    ]
   },
   "stage.sound": {
    "title": "Sound (F2)",
    "what": "Design instruments: how each sound's loudness, pitch and noise change over time.",
    "units": "",
    "terms": [
     "instrument",
     "noise"
    ]
   },
   "stage.chords": {
    "title": "Chords (F3)",
    "what": "Build arpeggios that make one channel sound like a chord.",
    "units": "",
    "terms": [
     "arpeggio",
     "chord",
     "channel"
    ]
   },
   "stage.arrange": {
    "title": "Arrange (F4)",
    "what": "Put patterns in order, name sections and fit extra parts onto the chip.",
    "units": "",
    "terms": [
     "pattern",
     "section",
     "virtual channel"
    ]
   },
   "stage.convert": {
    "title": "Convert (F5)",
    "what": "Bring in MOD, MIDI and other songs and compare different ways of fitting them onto the chip.",
    "units": "",
    "terms": [
     ".mod",
     "MIDI",
     "Conversion Lab"
    ]
   },
   "stage.polish": {
    "title": "Polish (F6)",
    "what": "Check the sound for problems and fix them with one click.",
    "units": "",
    "terms": []
   },
   "stage.export": {
    "title": "Export (F7)",
    "what": "Save the song as files: the same choices as File, Save as.",
    "units": "",
    "terms": [
     "export"
    ]
   },
   "project.panel": {
    "title": "Project",
    "what": "Everything in your song: song order, instruments, arpeggios and imported files.",
    "units": "",
    "terms": []
   },
   "project.collapse": {
    "title": "Collapse panel / Expand project panel",
    "what": "Hides the panel to a thin strip to give the editor more room, and shows it again. {app} remembers your choice.",
    "units": "",
    "terms": []
   },
   "project.song-order": {
    "title": "Song order",
    "what": "The patterns in the order they play. Drag to reorder; click to jump there.",
    "units": "",
    "terms": [
     "position",
     "pattern"
    ]
   },
   "project.song-order.item": {
    "title": "{pos} · {pattern}",
    "what": "Entry {pos} plays pattern {pattern}. Several entries can play the same pattern.",
    "units": "`rows`: \"Starts {m}:{ss} into the song, lasts {time}.\"",
    "terms": [
     "position",
     "pattern"
    ]
   },
   "project.instruments": {
    "title": "Instruments",
    "what": "Your song's sounds. Drag one onto a channel to use it; double-click to edit it in Sound.",
    "units": "",
    "terms": [
     "instrument"
    ]
   },
   "project.instrument.item": {
    "title": "{nn} {name} · {type}",
    "what": "Instrument {nn}. Its type says what it's built from: Tone (a plain note), Tone + env (buzzer), Noise, Drum (noise and a pitch drop) or Arp (has an arpeggio).",
    "units": "",
    "terms": [
     "tone",
     "buzzer",
     "noise",
     "drum",
     "arpeggio",
     "hex"
    ]
   },
   "project.arpeggios": {
    "title": "Arpeggios",
    "what": "Your song's arpeggio patterns. Attach one to an instrument or a note.",
    "units": "",
    "terms": [
     "arpeggio",
     "ornament"
    ]
   },
   "project.imported": {
    "title": "Imported files",
    "what": "Files you brought in, kept so you can reopen them in the Conversion Lab.",
    "units": "",
    "terms": [
     "Conversion Lab"
    ]
   },
   "project.find": {
    "title": "Find",
    "what": "Search the song for a note, instrument or effect.",
    "units": "",
    "terms": []
   },
   "project.add": {
    "title": "Add",
    "what": "Add a new pattern, instrument or arpeggio to this list.",
    "units": "",
    "terms": []
   },
   "project.library": {
    "title": "Library",
    "what": "Ready-made instruments and arpeggios you can copy into the song.",
    "units": "",
    "terms": []
   },
   "write.mode.tracker": {
    "title": "Tracker (Alt+1)",
    "what": "Shows the song as a grid of rows, one column per channel. Best for exact control.",
    "units": "",
    "terms": [
     "tracker",
     "row",
     "channel"
    ]
   },
   "write.mode.roll": {
    "title": "Piano roll (Alt+2)",
    "what": "Shows notes as bars on a grid. Best for drawing tunes with the mouse or a finger.",
    "units": "",
    "terms": [
     "piano roll"
    ]
   },
   "write.mode.notation": {
    "title": "Notation (Alt+3)",
    "what": "Shows the song as written music on staves, for people who read music or want to print it.",
    "units": "",
    "terms": [
     "notation",
     "staff"
    ]
   },
   "write.mode.tab": {
    "title": "Tab (Alt+5)",
    "what": "Shows the song as guitar or bass tab.",
    "units": "",
    "terms": [
     "tab"
    ]
   },
   "write.mode.split": {
    "title": "Split (Alt+4)",
    "what": "Shows two views at once, linked. Ctrl+\\ swaps them.",
    "units": "",
    "terms": [
     "split"
    ]
   },
   "write.cols.notes": {
    "title": "Notes",
    "what": "Show or hide the note column.",
    "units": "",
    "terms": [
     "note"
    ]
   },
   "write.cols.volumes": {
    "title": "Volumes",
    "what": "Show or hide the volume column.",
    "units": "",
    "terms": [
     "volume"
    ]
   },
   "write.cols.effects": {
    "title": "Effects",
    "what": "Show or hide the effect column.",
    "units": "",
    "terms": [
     "effect"
    ]
   },
   "write.pattern.new": {
    "title": "New",
    "what": "Adds a new, empty pattern after this one in the song order.",
    "units": "",
    "terms": [
     "pattern",
     "position"
    ]
   },
   "fold.more": {
    "title": "More",
    "what": "Tools that do not fit here, and the pattern tools.",
    "units": "",
    "terms": [
     "transpose",
     "pattern"
    ]
   },
   "inspector.panel": {
    "title": "Inspector",
    "what": "Settings for whatever you've selected. Select a note, instrument or section to see it here.",
    "units": "",
    "terms": [
     "inspector"
    ]
   },
   "inspector.collapse": {
    "title": "Collapse panel",
    "what": "Hides the inspector to give the editor more room.",
    "units": "",
    "terms": []
   },
   "inspector.cell": {
    "title": "Row {row} · channel {ch}",
    "what": "The note you've selected: row {row} in channel {ch}.",
    "units": "`rows`: \"{time} into this pattern.\"",
    "terms": [
     "row",
     "channel",
     "hex"
    ]
   },
   "inspector.note": {
    "title": "Note · {note}",
    "what": "The pitch, as letter, sharp sign (#) or dash, and octave. C-4 is middle C.",
    "units": "`tonePeriod`: \"{hz} Hz on this chip.\"",
    "terms": [
     "note",
     "octave",
     "sharp"
    ]
   },
   "inspector.instrument": {
    "title": "Instrument · {nn} {name}",
    "what": "The sound this note plays with.",
    "units": "",
    "terms": [
     "instrument"
    ]
   },
   "inspector.volume": {
    "title": "Volume · {hex} ({n})",
    "what": "How loud this note is, 0 to 15 (0 to F in hex). Blank means \"use the instrument's own volume\".",
    "units": "`volume`",
    "terms": [
     "volume",
     "hex"
    ]
   },
   "inspector.envelope": {
    "title": "Envelope · {shape} · {period}",
    "what": "Switches the chip's hardware envelope on for this channel, with its shape and how fast it repeats. A dot means unchanged.",
    "units": "`envPeriod`: \"{hz} Hz.\" Shape pictures: section C.9",
    "terms": [
     "hardware envelope",
     "period"
    ]
   },
   "inspector.ornament": {
    "title": "Ornament · {n}",
    "what": "The short list of pitch steps this note uses, for a quick chord or a trill. 0 means none; a dot means unchanged.",
    "units": "",
    "terms": [
     "ornament",
     "arpeggio"
    ]
   },
   "inspector.row-shared": {
    "title": "On this row · {kind}",
    "what": "More than one channel sets the {kind} on this row. The chip has only one, so the last channel listed (A, B, C order) is the one you hear.",
    "units": "",
    "terms": [
     "hardware envelope",
     "noise",
     "channel"
    ]
   },
   "inspector.effect": {
    "title": "Effect · {code}",
    "what": "An extra instruction on this note, such as a slide or wobble. \"none\" means it plays plainly.",
    "units": "Depends on the effect (section C.7).",
    "terms": [
     "effect"
    ]
   },
   "inspector.fix": {
    "title": "Fix · {problem}",
    "what": "{app} found a problem here. Click to see why and a one-click fix.",
    "units": "",
    "terms": []
   },
   "inspector.effect-help": {
    "title": "Effect help",
    "what": "The effect codes you can type in Pro view, and what each does. Hover a code for details.",
    "units": "",
    "terms": [
     "effect",
     "Pro view"
    ]
   },
   "fx.1": {
    "title": "1xyz · Slide up",
    "what": "The pitch rises while the note plays. x is how many frames pass between steps (1 = every frame); yz is the size of each step.",
    "units": "`frames` for x: \"{n} frames = {ms}.\"",
    "terms": [
     "slide",
     "frame",
     "hex"
    ]
   },
   "fx.2": {
    "title": "2xyz · Slide down",
    "what": "The pitch falls while the note plays. x is how many frames pass between steps; yz is the size of each step.",
    "units": "`frames` for x",
    "terms": [
     "slide",
     "frame",
     "hex"
    ]
   },
   "fx.3": {
    "title": "3xyz · Glide to note",
    "what": "The pitch slides from the previous note to this one instead of jumping. x is how many frames pass between steps; yz is the size of each step.",
    "units": "`frames` for x",
    "terms": [
     "glide",
     "frame"
    ]
   },
   "fx.4": {
    "title": "4.yz · Sample position",
    "what": "Starts the instrument from line yz of its sound instead of the beginning.",
    "units": "",
    "terms": [
     "instrument",
     "hex"
    ]
   },
   "fx.5": {
    "title": "5.yz · Ornament position",
    "what": "Starts the ornament from step yz instead of the beginning.",
    "units": "",
    "terms": [
     "ornament",
     "hex"
    ]
   },
   "fx.6": {
    "title": "6.yz · On/off",
    "what": "Switches the note on and off over and over: on for y frames, off for z frames. Makes a stutter or tremolo.",
    "units": "`frames` for y and z",
    "terms": [
     "frame"
    ]
   },
   "fx.9": {
    "title": "9xyz · Envelope slide up",
    "what": "Raises the hardware envelope's period step by step, so a buzzer bass falls in pitch. x is how many frames pass between steps; yz is the size of each step.",
    "units": "`frames` for x; `envPeriod`",
    "terms": [
     "hardware envelope",
     "buzzer",
     "frame"
    ]
   },
   "fx.A": {
    "title": "Axyz · Envelope slide down",
    "what": "Lowers the hardware envelope's period step by step, so a buzzer bass rises in pitch. x is how many frames pass between steps; yz is the size of each step.",
    "units": "`frames` for x; `envPeriod`",
    "terms": [
     "hardware envelope",
     "buzzer",
     "frame"
    ]
   },
   "fx.B": {
    "title": "B.yz · Speed",
    "what": "Changes the song's speed from this row on: yz frames for each row (01 to FF). Smaller is faster.",
    "units": "`frames`: \"{n} frames a row = {bpm}.\"",
    "terms": [
     "speed",
     "frame",
     "tempo"
    ]
   },
   "mixer.dock": {
    "title": "Mixer",
    "what": "One strip per channel: a live picture of its sound, its level and mute/solo.",
    "units": "",
    "terms": [
     "mixer",
     "channel"
    ]
   },
   "dock.label": {
    "title": "Bottom panel",
    "what": "The name a screen reader gives the whole bottom area, which holds the Mixer, Keyboard and Registers tabs. The hover title stays `mixer.dock`.",
    "units": "",
    "terms": []
   },
   "mixer.collapse": {
    "title": "Collapse dock / Expand dock",
    "what": "Hides the mixer to give the editor more room, and shows it again.",
    "units": "",
    "terms": []
   },
   "mixer.strip": {
    "title": "{ch} · {name}",
    "what": "Channel {ch}, playing {name}. The trace shows the sound's shape as it plays.",
    "units": "",
    "terms": [
     "channel"
    ]
   },
   "mixer.strip.virtual": {
    "title": "D · {name} (virtual) · Borrows free space",
    "what": "A virtual channel. It has no chip channel of its own; it plays in gaps on A, B and C.",
    "units": "",
    "terms": [
     "virtual channel"
    ]
   },
   "mixer.mute": {
    "title": "Mute {ch}",
    "what": "Silences this channel while you work. Nothing is deleted, and the export is not affected.",
    "units": "",
    "terms": [
     "mute"
    ]
   },
   "mixer.solo": {
    "title": "Solo {ch}",
    "what": "Plays only this channel (and any others on solo).",
    "units": "",
    "terms": [
     "solo"
    ]
   },
   "mixer.level": {
    "title": "vol {n}",
    "what": "This channel's current volume.",
    "units": "`volume`",
    "terms": [
     "volume"
    ]
   },
   "mixer.tne": {
    "title": "T · N · E",
    "what": "Lit while this channel is playing tone (T), noise (N) or the hardware envelope (E). They show what is sounding; they are not switches.",
    "units": "",
    "terms": [
     "tone",
     "noise",
     "hardware envelope"
    ]
   },
   "mixer.noise": {
    "title": "Noise · period {n} · Shared by all channels",
    "what": "The chip's one noise maker. Every channel that uses noise gets the same hiss, so two drums at once can clash.",
    "units": "`noisePeriod`",
    "terms": [
     "noise",
     "period",
     "channel"
    ]
   },
   "mixer.envelope": {
    "title": "Envelope · shape {n}",
    "what": "The chip's one hardware envelope and the pattern it's making now. Only one sound at a time can really use it.",
    "units": "Shape list (section C.9); `envPeriod` when playing.",
    "terms": [
     "hardware envelope"
    ]
   },
   "mixer.mute-noise": {
    "title": "Mute Noise",
    "what": "Silences the noise maker on every channel, so you can hear the notes without the drums.",
    "units": "",
    "terms": [
     "noise",
     "mute"
    ]
   },
   "mixer.solo-noise": {
    "title": "Solo Noise",
    "what": "Plays only the noise maker.",
    "units": "",
    "terms": [
     "noise",
     "solo"
    ]
   },
   "mixer.mute-envelope": {
    "title": "Mute Envelope",
    "what": "Silences every sound using the hardware envelope.",
    "units": "",
    "terms": [
     "hardware envelope",
     "mute"
    ]
   },
   "mixer.solo-envelope": {
    "title": "Solo Envelope",
    "what": "Plays only sounds using the hardware envelope.",
    "units": "",
    "terms": [
     "hardware envelope",
     "solo"
    ]
   },
   "mixer.tab.mixer": {
    "title": "Mixer",
    "what": "Shows the channel strips.",
    "units": "",
    "terms": []
   },
   "mixer.tab.registers": {
    "title": "Registers",
    "what": "Shows the chip's 16 settings as they change each frame, for experts.",
    "units": "",
    "terms": [
     "register",
     "frame"
    ]
   },
   "mixer.tab.keyboard": {
    "title": "Keyboard",
    "what": "Shows an on-screen piano you can click to play notes.",
    "units": "",
    "terms": []
   },
   "status.theme": {
    "title": "Theme: {name}",
    "what": "The colour scheme. Click to switch between Dark, Light, High contrast and Retro.",
    "units": "",
    "terms": []
   },
   "status.clock": {
    "title": "{chip} {clock} MHz · {rate} Hz",
    "what": "The chip's speed and how often the music is updated.",
    "units": "`clock`; `rate`",
    "terms": [
     "clock",
     "MHz",
     "Hz",
     "AY",
     "YM"
    ]
   },
   "status.player-time": {
    "title": "Player time {n}%",
    "what": "How much of the Spectrum's time the music player needs each frame. Lower leaves more for a game.",
    "units": "`playerTime`",
    "terms": [
     "player time",
     "frame",
     "T-state"
    ]
   },
   "status.song-size": {
    "title": "Song {n} KB",
    "what": "How much memory the song takes on the Spectrum, not counting the player.",
    "units": "`size`",
    "terms": [
     "KB",
     "byte",
     "player"
    ]
   },
   "status.edit-mode": {
    "title": "Edit mode",
    "what": "Shown while typing writes notes into the song.",
    "units": "",
    "terms": []
   },
   "tracker.pattern": {
    "title": "Pattern {nn}",
    "what": "The pattern you're editing. Rows play from top to bottom; each column is one channel.",
    "units": "`rows`: \"{rows} rows = {time} at speed {speed}.\"",
    "terms": [
     "pattern",
     "row",
     "channel",
     "speed"
    ]
   },
   "tracker.row-number": {
    "title": "Row {hex}",
    "what": "Row number, counted in hex from 00. Brighter rows mark each beat; the brightest mark each bar.",
    "units": "`rows`: \"{time} into the pattern; beat {b} of bar {bar}.\"",
    "terms": [
     "row",
     "hex",
     "beat",
     "bar"
    ]
   },
   "tracker.channel-head": {
    "title": "{ch} · {part} · {instrument}",
    "what": "Channel {ch}, used for the {part} part, mostly with {instrument}. Click to select the whole column.",
    "units": "",
    "terms": [
     "channel",
     "instrument"
    ]
   },
   "tracker.channel-head.virtual": {
    "title": "D · {part} · virtual",
    "what": "A virtual channel. Its notes are fitted into gaps on A, B and C when the song plays. Notes that can't fit are marked.",
    "units": "",
    "terms": [
     "virtual channel"
    ]
   },
   "tracker.cell.note": {
    "title": "{note}",
    "what": "A note: letter, sharp (#) or dash, then octave. `---` is empty; `R--` or `===` stops the sound.",
    "units": "`tonePeriod`: \"{hz} Hz, period {p} on this chip.\"",
    "terms": [
     "note",
     "octave",
     "sharp",
     "period"
    ]
   },
   "tracker.cell.instrument": {
    "title": "Instrument {nn}",
    "what": "Which instrument plays this note (number in hex). Blank = same as the last one.",
    "units": "",
    "terms": [
     "instrument",
     "hex"
    ]
   },
   "tracker.cell.volume": {
    "title": "Volume {h}",
    "what": "Volume for this note, 1–F in hex (F = 15 = full). Blank = the instrument's own volume.",
    "units": "`volume`",
    "terms": [
     "volume",
     "hex"
    ]
   },
   "tracker.cell.effect": {
    "title": "Effect {code}",
    "what": "An effect on this note. Hover for what it does (section C.7).",
    "units": "",
    "terms": [
     "effect"
    ]
   },
   "tracker.cell.envelope": {
    "title": "Envelope {h}",
    "what": "Switches the chip's hardware envelope on for this channel with shape {h} (1 to E). F switches it off. A dot leaves it as it was.",
    "units": "Shape pictures: section C.9",
    "terms": [
     "hardware envelope",
     "buzzer"
    ]
   },
   "tracker.cell.ornament": {
    "title": "Ornament {h}",
    "what": "Which ornament this note uses: a short list of pitch steps that turns one note into a quick chord or a trill. 0 = none. A dot leaves it as it was.",
    "units": "",
    "terms": [
     "ornament",
     "arpeggio"
    ]
   },
   "tracker.row.env-period": {
    "title": "Envelope period {hhhh}",
    "what": "How fast the hardware envelope repeats on this row. One value for the whole row, because the chip has only one envelope. Smaller = higher buzz.",
    "units": "`envPeriod`: \"{hz} Hz.\"",
    "terms": [
     "hardware envelope",
     "period",
     "hex"
    ]
   },
   "tracker.row.noise": {
    "title": "Noise {hh}",
    "what": "The pitch of the chip's noise on this row, 00 to 1F. One value for the whole row, because the chip has only one noise maker. Smaller = brighter hiss.",
    "units": "`noisePeriod`",
    "terms": [
     "noise",
     "hex"
    ]
   },
   "tracker.cursor": {
    "title": "Cursor",
    "what": "Where typing goes. Arrow keys move it; Tab jumps to the next channel.",
    "units": "",
    "terms": []
   },
   "tracker.playhead": {
    "title": "Playhead",
    "what": "The row playing now (amber line).",
    "units": "",
    "terms": []
   },
   "tracker.clash": {
    "title": "Fix · {problem}",
    "what": "Two channels want the shared noise maker or envelope at the same moment, so one cuts the other off. Click for a fix.",
    "units": "",
    "terms": [
     "noise",
     "hardware envelope",
     "channel"
    ]
   },
   "tracker.hear-it": {
    "title": "Hear it",
    "what": "Plays a short loop around this problem so you can hear it, before and after the fix.",
    "units": "",
    "terms": []
   },
   "tracker.fix.move-hihat": {
    "title": "Move hi-hat",
    "what": "Moves the hi-hat to the next free row so the snare plays in full. You can undo it.",
    "units": "`rows`: \"Moves it {n} rows ({time}) later.\"",
    "terms": [
     "hi-hat",
     "snare",
     "row"
    ]
   },
   "roll.draw": {
    "title": "Draw notes",
    "what": "Click or drag on the grid to add notes. Drag a note's end to make it longer.",
    "units": "",
    "terms": []
   },
   "roll.select": {
    "title": "Select",
    "what": "Click or drag a box to pick notes, then move, copy or delete them.",
    "units": "",
    "terms": []
   },
   "roll.snap": {
    "title": "Snap · {value}",
    "what": "New and moved notes line up with this grid. \"1 row\" is finest; \"Beat\" lines up with each beat.",
    "units": "`rows`: \"1 row = {time}; 1 beat = {time}.\"",
    "terms": [
     "snap",
     "row",
     "beat"
    ]
   },
   "roll.show": {
    "title": "Show · {part}",
    "what": "Which parts are shown. Hidden parts still play.",
    "units": "",
    "terms": []
   },
   "roll.part": {
    "title": "{part}",
    "what": "Show or hide this part's notes. Colours match the channels.",
    "units": "",
    "terms": [
     "channel"
    ]
   },
   "roll.keys": {
    "title": "{note} (piano keys)",
    "what": "Click a key to hear that note.",
    "units": "`tonePeriod`",
    "terms": [
     "note"
    ]
   },
   "roll.drum-lane": {
    "title": "{drum}",
    "what": "The drum lane: each mark is one hit of this drum.",
    "units": "",
    "terms": [
     "drum",
     "kick",
     "snare",
     "hi-hat"
    ]
   },
   "roll.note": {
    "title": "{note} · {length}",
    "what": "One note. Higher on the grid = higher pitch; longer = held longer.",
    "units": "`rows`: \"{n} rows = {time}.\"",
    "terms": [
     "note",
     "row"
    ]
   },
   "roll.selected": {
    "title": "Selected note",
    "what": "Settings for the note you've picked.",
    "units": "",
    "terms": []
   },
   "roll.selected.part": {
    "title": "Part · {part} ({ch})",
    "what": "Which part and channel this note belongs to.",
    "units": "",
    "terms": [
     "channel"
    ]
   },
   "roll.selected.sound": {
    "title": "Sound · {name}",
    "what": "The instrument this note plays with.",
    "units": "",
    "terms": [
     "instrument"
    ]
   },
   "roll.selected.length": {
    "title": "Length · {n} rows",
    "what": "How long the note lasts.",
    "units": "`rows`",
    "terms": [
     "row"
    ]
   },
   "roll.selected.loudness": {
    "title": "Loudness · {n}",
    "what": "How loud this note is.",
    "units": "`volume`",
    "terms": [
     "volume"
    ]
   },
   "roll.movement": {
    "title": "Add movement",
    "what": "Makes the note move as it plays. These turn into effect codes in Pro view.",
    "units": "",
    "terms": [
     "effect",
     "Pro view"
    ]
   },
   "roll.movement.vibrato": {
    "title": "Vibrato",
    "what": "A gentle wobble in pitch.",
    "units": "",
    "terms": [
     "vibrato"
    ]
   },
   "roll.movement.slide-in": {
    "title": "Slide in",
    "what": "The note slides up into its pitch from slightly below.",
    "units": "",
    "terms": [
     "slide"
    ]
   },
   "roll.movement.fade-out": {
    "title": "Fade out",
    "what": "The note gets quieter until it stops.",
    "units": "",
    "terms": [
     "fade out"
    ]
   },
   "notation.timing": {
    "title": "{rpb} rows = 1 beat · {ts} · {key}",
    "what": "How rows are shown as written notes, the time signature and the key. Change them in Score settings.",
    "units": "`tempo`",
    "terms": [
     "row",
     "beat",
     "time signature",
     "key"
    ]
   },
   "notation.paper": {
    "title": "Paper",
    "what": "Shows the score in black on white, as it would print.",
    "units": "",
    "terms": []
   },
   "notation.dur.whole": {
    "title": "Whole note (1)",
    "what": "Next note lasts 4 beats in 4/4.",
    "units": "`rows`: \"{rows} rows = {time}.\"",
    "terms": [
     "beat"
    ]
   },
   "notation.dur.half": {
    "title": "Half note (2)",
    "what": "Next note lasts 2 beats in 4/4.",
    "units": "`rows`",
    "terms": [
     "beat"
    ]
   },
   "notation.dur.quarter": {
    "title": "Quarter note (3)",
    "what": "Next note lasts 1 beat.",
    "units": "`rows`",
    "terms": [
     "beat"
    ]
   },
   "notation.dur.eighth": {
    "title": "Eighth note (4)",
    "what": "Next note lasts half a beat.",
    "units": "`rows`",
    "terms": [
     "beat"
    ]
   },
   "notation.dur.sixteenth": {
    "title": "Sixteenth note (5)",
    "what": "Next note lasts a quarter of a beat: one row at 4 rows a beat.",
    "units": "`rows`",
    "terms": [
     "beat",
     "row"
    ]
   },
   "notation.dot": {
    "title": "Dot (.)",
    "what": "Makes the note half as long again.",
    "units": "`rows`",
    "terms": [
     "dot"
    ]
   },
   "notation.sharp": {
    "title": "Sharp (+)",
    "what": "Raises the note a semitone.",
    "units": "",
    "terms": [
     "sharp",
     "semitone"
    ]
   },
   "notation.flat": {
    "title": "Flat (-)",
    "what": "Lowers the note a semitone.",
    "units": "",
    "terms": [
     "flat",
     "semitone"
    ]
   },
   "notation.natural": {
    "title": "Natural",
    "what": "Cancels a sharp or flat.",
    "units": "",
    "terms": [
     "natural"
    ]
   },
   "notation.rest": {
    "title": "Rest (0)",
    "what": "Adds a silence of the chosen length.",
    "units": "`rows`",
    "terms": [
     "rest"
    ]
   },
   "notation.tie": {
    "title": "Tie (T)",
    "what": "Joins this note to the next one of the same pitch.",
    "units": "",
    "terms": [
     "tie"
    ]
   },
   "notation.follow": {
    "title": "Follow",
    "what": "Scrolls the score to keep the playing note in view.",
    "units": "",
    "terms": [
     "follow"
    ]
   },
   "notation.staff": {
    "title": "{ch} · {part} · {clef}",
    "what": "Channel {ch}'s staff. The clef suits its notes: treble for high, bass for low, percussion for drums.",
    "units": "",
    "terms": [
     "staff",
     "treble",
     "bass",
     "percussion",
     "channel"
    ]
   },
   "notation.chord-symbol": {
    "title": "{chord}",
    "what": "The chord {app} hears here, written as a name such as Am7.",
    "units": "",
    "terms": [
     "chord",
     "minor",
     "7th"
    ]
   },
   "notation.selected": {
    "title": "Selected note · {note} · {duration}",
    "what": "The note you've picked, as pitch and written length.",
    "units": "`rows`",
    "terms": [
     "note"
    ]
   },
   "notation.bar-beat": {
    "title": "Bar · beat · {bar} · {beat}",
    "what": "Where the note is: bar number and beat in the bar.",
    "units": "`duration`",
    "terms": [
     "bar",
     "beat"
    ]
   },
   "notation.tracker-ref": {
    "title": "Tracker · row {row} · {ch}",
    "what": "The same note in the tracker grid. Click to jump there.",
    "units": "",
    "terms": [
     "tracker",
     "row"
    ]
   },
   "notation.time-signature": {
    "title": "Time signature · {ts}",
    "what": "How beats are grouped into bars. Only changes how the music is written, not how it sounds.",
    "units": "",
    "terms": [
     "time signature",
     "bar",
     "beat"
    ]
   },
   "notation.rows-per-beat": {
    "title": "Rows per beat · {n}",
    "what": "How many tracker rows count as one beat. Only changes how notes are written, never how they sound.",
    "units": "`rows`: \"One beat = {time}.\"",
    "terms": [
     "row",
     "beat"
    ]
   },
   "notation.key": {
    "title": "Key · {key}",
    "what": "Which sharps or flats the score uses. Found automatically; change it if it looks wrong.",
    "units": "",
    "terms": [
     "key",
     "sharp",
     "flat"
    ]
   },
   "notation.ornaments": {
    "title": "Show effects as ornaments",
    "what": "Shows slides, wobbles and arpeggios as music symbols.",
    "units": "",
    "terms": [
     "effect",
     "slide",
     "vibrato",
     "arpeggio"
    ]
   },
   "notation.colour": {
    "title": "Colour notes by channel",
    "what": "Colours each note to match its channel.",
    "units": "",
    "terms": [
     "channel"
    ]
   },
   "notation.staves": {
    "title": "Staves · {list}",
    "what": "Choose which channels get a staff and which clef each uses.",
    "units": "",
    "terms": [
     "staff"
    ]
   },
   "notation.print": {
    "title": "Print / PDF",
    "what": "Prints the score, or saves it as a PDF.",
    "units": "",
    "terms": []
   },
   "notation.musicxml": {
    "title": "MusicXML",
    "what": "Saves the score as MusicXML for other notation programs.",
    "units": "",
    "terms": [
     "MusicXML"
    ]
   },
   "tab.show": {
    "title": "Notation + tab / Tab only",
    "what": "Show written notes above the tab, or tab on its own.",
    "units": "",
    "terms": [
     "notation",
     "tab"
    ]
   },
   "tab.type-hint": {
    "title": "Type 0–24 fret · ↑↓ string",
    "what": "Type a number to set the fret; use the up and down arrows to change string.",
    "units": "",
    "terms": [
     "fret"
    ]
   },
   "tab.number": {
    "title": "String {s} ({name}) fret {f}",
    "what": "Play this note on string {s} at fret {f}. {app} picks frets close together so it's easy to play.",
    "units": "\"{note}, {hz} Hz.\"",
    "terms": [
     "fret",
     "tab"
    ]
   },
   "tab.play-it-on": {
    "title": "Play it on · {instrument}",
    "what": "Which instrument this part's tab is written for. Doesn't change the sound.",
    "units": "",
    "terms": [
     "tab"
    ]
   },
   "tab.tuning": {
    "title": "Tuning · {name}",
    "what": "The notes the strings play when open.",
    "units": "",
    "terms": [
     "tuning"
    ]
   },
   "tab.capo": {
    "title": "Capo · {n}",
    "what": "Fret where a capo sits. Tab numbers count from it.",
    "units": "`semitones`: \"Raises every string {n} semitones.\"",
    "terms": [
     "capo",
     "semitone"
    ]
   },
   "tab.range": {
    "title": "Better · {n} notes out of guitar range",
    "what": "These notes are too high or low for this instrument. Tab shows them an octave nearer; the song isn't changed.",
    "units": "",
    "terms": [
     "octave"
    ]
   },
   "tab.show-me": {
    "title": "Show me",
    "what": "Jumps to the first out-of-range note.",
    "units": "",
    "terms": []
   },
   "tab.fretboard": {
    "title": "String {name}, fret {f}",
    "what": "Tap to put this note at the cursor.",
    "units": "\"{note}.\"",
    "terms": [
     "fret"
    ]
   },
   "split.top": {
    "title": "Top pane · {mode}",
    "what": "What the top half shows.",
    "units": "",
    "terms": [
     "split"
    ]
   },
   "split.bottom": {
    "title": "Bottom pane · {mode}",
    "what": "What the bottom half shows.",
    "units": "",
    "terms": [
     "split"
    ]
   },
   "split.link": {
    "title": "Link selection",
    "what": "When on, picking a note in one pane picks it in the other too.",
    "units": "",
    "terms": []
   },
   "split.ref": {
    "title": "{mode} · {where}",
    "what": "Where the selected note is in each view.",
    "units": "",
    "terms": []
   },
   "touch.octave-down": {
    "title": "Octave down",
    "what": "The keys play one octave lower.",
    "units": "",
    "terms": [
     "octave"
    ]
   },
   "touch.octave-up": {
    "title": "Octave up",
    "what": "The keys play one octave higher.",
    "units": "",
    "terms": [
     "octave"
    ]
   },
   "touch.key": {
    "title": "{note}",
    "what": "Tap to enter this note at the cursor.",
    "units": "`tonePeriod`",
    "terms": [
     "note"
    ]
   },
   "touch.rest": {
    "title": "Rest",
    "what": "Enters a silence at the cursor.",
    "units": "",
    "terms": [
     "rest"
    ]
   },
   "touch.delete": {
    "title": "Delete",
    "what": "Removes the note at the cursor.",
    "units": "",
    "terms": []
   },
   "touch.step": {
    "title": "Step {n}",
    "what": "How far the cursor moves after each note.",
    "units": "`rows`",
    "terms": [
     "row"
    ]
   },
   "touch.hide": {
    "title": "Hide",
    "what": "Hides the keyboard to see more of the music.",
    "units": "",
    "terms": []
   },
   "touch.instrument": {
    "title": "{nn} {name}",
    "what": "The instrument new notes use. Tap to change.",
    "units": "",
    "terms": [
     "instrument"
    ]
   },
   "touch.channel": {
    "title": "{ch} {part}",
    "what": "Shows and edits this channel. Swipe to switch.",
    "units": "",
    "terms": [
     "channel"
    ]
   },
   "touch.roll": {
    "title": "Roll",
    "what": "Switches to the piano roll.",
    "units": "",
    "terms": [
     "piano roll"
    ]
   },
   "touch.next": {
    "title": "Next",
    "what": "Moves the cursor to the next note.",
    "units": "",
    "terms": []
   },
   "touch.dur": {
    "title": "Half / Quarter / Eighth / Sixteenth",
    "what": "Length of the next note you enter.",
    "units": "`rows`",
    "terms": [
     "beat"
    ]
   },
   "touch.new-pattern": {
    "title": "New pattern",
    "what": "Adds an empty pattern after this one.",
    "units": "",
    "terms": [
     "pattern"
    ]
   },
   "start.template.empty": {
    "title": "AY · 128K · Empty song",
    "what": "A blank song with 3 channels for the Spectrum 128K.",
    "units": "",
    "terms": [
     "AY",
     "128K",
     "channel"
    ]
   },
   "start.template.game": {
    "title": "Game-safe · Game music",
    "what": "A small, quick setup that keeps one channel free for game sound effects.",
    "units": "",
    "terms": [
     "Game-safe",
     "channel"
    ]
   },
   "start.template.next": {
    "title": "Next · 3×AY · Spectrum Next",
    "what": "Three AY chips, up to 9 channels.",
    "units": "",
    "terms": [
     "Next",
     "AY",
     "channel"
    ]
   },
   "start.template.ym": {
    "title": "YM2149 · Atari ST / YM",
    "what": "The YM chip at 2 MHz, ready to export as .ym.",
    "units": "`clock`",
    "terms": [
     "YM",
     "MHz",
     ".ym"
    ]
   },
   "start.recent": {
    "title": "{name} · {when}",
    "what": "A song you worked on recently. Click to open.",
    "units": "",
    "terms": []
   },
   "start.open": {
    "title": "Open…",
    "what": "Open a song file from your computer.",
    "units": "",
    "terms": []
   },
   "start.drop": {
    "title": "Drop a file here · {formats}",
    "what": "Drag in a song file to bring it in. MOD and MIDI open in the Conversion Lab.",
    "units": "",
    "terms": [
     ".pt3",
     ".mod",
     "MIDI",
     ".ym",
     ".psg",
     ".vgm"
    ]
   },
   "start.start-in": {
    "title": "Start in · Simple / Pro",
    "what": "Which view you start in. Switch any time.",
    "units": "",
    "terms": [
     "Simple view",
     "Pro view"
    ]
   },
   "start.change-chip": {
    "title": "You can change the chip any time",
    "what": "Picking a template isn't final; the song can be moved to another chip later.",
    "units": "",
    "terms": [
     "chip"
    ]
   },
   "start.tips": {
    "title": "Show tips while I work",
    "what": "Shows four short tips the first time you use each area.",
    "units": "",
    "terms": []
   },
   "start.tour": {
    "title": "Take the 2-minute tour",
    "what": "A quick guided look round the main screen.",
    "units": "",
    "terms": []
   },
   "start.create": {
    "title": "Create song",
    "what": "Starts a new song with the chosen template.",
    "units": "",
    "terms": []
   },
   "start.tap-to-start": {
    "title": "Tap to start sound",
    "what": "Phones and tablets only play sound after you tap. Tap once to switch sound on.",
    "units": "",
    "terms": []
   },
   "start.import": {
    "title": "Import file",
    "what": "Bring in a song from another program.",
    "units": "",
    "terms": []
   },
   "hints.card": {
    "title": "Tip {n} of 4 · {title}",
    "what": "A quick tip about this part of the screen. Tips show once; turn them back on from Help.",
    "units": "",
    "terms": []
   },
   "hints.next": {
    "title": "Next",
    "what": "Shows the next tip.",
    "units": "",
    "terms": []
   },
   "hints.skip": {
    "title": "Skip tips",
    "what": "Hides the tips. Turn them back on from Help › Show tips.",
    "units": "",
    "terms": []
   },
   "palette.box": {
    "title": "Search commands",
    "what": "Type a few letters of what you want; Enter runs the best match, arrows pick another, Tab shows options, Esc closes.",
    "units": "",
    "terms": [
     "command search"
    ]
   },
   "palette.item": {
    "title": "{command} · {stage} · {shortcut}",
    "what": "A command, the stage it's in and its keyboard shortcut.",
    "units": "",
    "terms": []
   },
   "history.panel": {
    "title": "History",
    "what": "Every change you've made, newest at the bottom. Click a step to go back to how the song was then. Ctrl+Z and Ctrl+Y step through it.",
    "units": "",
    "terms": []
   },
   "history.item": {
    "title": "{change} · {time}",
    "what": "One change and when you made it. Click to return to this point; later changes stay in the list until you make a new one.",
    "units": "",
    "terms": []
   },
   "history.options": {
    "title": "History options",
    "what": "Clear the history or choose how many steps to keep.",
    "units": "",
    "terms": []
   },
   "history.snapshot": {
    "title": "Save a snapshot",
    "what": "Keeps a named copy of the song as it is now, to come back to later.",
    "units": "",
    "terms": []
   },
   "sound.title": {
    "title": "{nn} · {name}",
    "what": "The instrument you're editing. Click the name to rename it.",
    "units": "",
    "terms": [
     "instrument"
    ]
   },
   "sound.start-from": {
    "title": "Start from · {preset}",
    "what": "Load a ready-made sound to change. Your current settings are replaced; Undo brings them back.",
    "units": "",
    "terms": [
     "instrument"
    ]
   },
   "sound.preset.pluck": {
    "title": "Pluck",
    "what": "Sharp start, quick fade, like a plucked string.",
    "units": "",
    "terms": [
     "pluck"
    ]
   },
   "sound.preset.buzz-bass": {
    "title": "Buzz bass",
    "what": "The growly Spectrum bass made with the hardware envelope.",
    "units": "",
    "terms": [
     "buzzer",
     "hardware envelope"
    ]
   },
   "sound.preset.kick": {
    "title": "Kick",
    "what": "A low thud: a fast drop in pitch with a burst of noise.",
    "units": "",
    "terms": [
     "kick",
     "noise"
    ]
   },
   "sound.preset.snare": {
    "title": "Snare",
    "what": "A sharp crack made from noise and a short tone.",
    "units": "",
    "terms": [
     "snare",
     "noise",
     "tone"
    ]
   },
   "sound.preset.flute": {
    "title": "Flute",
    "what": "A soft note with a gentle wobble.",
    "units": "",
    "terms": [
     "vibrato"
    ]
   },
   "sound.preset.pad": {
    "title": "Pad",
    "what": "A soft, slow sound to fill the background.",
    "units": "",
    "terms": [
     "pad"
    ]
   },
   "sound.tool.draw": {
    "title": "Draw",
    "what": "Draw values on a lane with the mouse, finger or pen.",
    "units": "",
    "terms": []
   },
   "sound.tool.line": {
    "title": "Line",
    "what": "Drag to draw a straight line, for smooth fades and slides.",
    "units": "",
    "terms": []
   },
   "sound.tool.select": {
    "title": "Select",
    "what": "Pick a range of frames to copy, move or loop.",
    "units": "",
    "terms": [
     "frame"
    ]
   },
   "sound.lane.volume": {
    "title": "Volume · 0–15",
    "what": "How loud the sound is on each frame. Taller bars = louder.",
    "units": "`volume` per bar; `frames` for the bar's time.",
    "terms": [
     "volume",
     "frame"
    ]
   },
   "sound.lane.pitch": {
    "title": "Pitch · vibrato · bends",
    "what": "How far the pitch moves from the note on each frame. Draw a wave for vibrato or a slope for a bend.",
    "units": "`semitones` / `cents` per bar.",
    "terms": [
     "vibrato",
     "semitone",
     "cents"
    ]
   },
   "sound.lane.noise": {
    "title": "Noise · adds hiss / attack",
    "what": "How much hiss is mixed in on each frame. A little at the start gives a sharper attack.",
    "units": "`noisePeriod` per bar.",
    "terms": [
     "noise",
     "attack"
    ]
   },
   "sound.lane.mix": {
    "title": "Mix · tone · noise · env",
    "what": "Which parts sound on each frame: the note (tone), the hiss (noise) and the envelope.",
    "units": "",
    "terms": [
     "tone",
     "noise",
     "hardware envelope"
    ]
   },
   "sound.loop-handle": {
    "title": "LOOP",
    "what": "While a note is held, the frames between these handles repeat. Drag to change.",
    "units": "`frames`: \"Loops {from}→{to}: {n} frames = {time}.\"",
    "terms": [
     "loop",
     "frame"
    ]
   },
   "sound.length": {
    "title": "Length · {n} frames",
    "what": "How long the sound's settings run before it holds or loops.",
    "units": "`frames`",
    "terms": [
     "frame"
    ]
   },
   "sound.loop": {
    "title": "Loop · {from} → {to}",
    "what": "Which frames repeat while the note is held.",
    "units": "`frames`",
    "terms": [
     "loop",
     "frame"
    ]
   },
   "sound.step": {
    "title": "{n} frame / step",
    "what": "How long each bar on the lanes lasts.",
    "units": "`frames`",
    "terms": [
     "frame"
    ]
   },
   "sound.base-volume": {
    "title": "Base volume · {n}",
    "what": "Overall loudness of this instrument. The lanes go up and down from here.",
    "units": "`volume`",
    "terms": [
     "volume"
    ]
   },
   "sound.hw-envelope": {
    "title": "Hardware envelope · the \"buzz\"",
    "what": "Uses the chip's envelope for this sound, which gives the buzzy bass. Only one channel can use it at a time.",
    "units": "`envPeriod`",
    "terms": [
     "hardware envelope",
     "buzzer",
     "channel"
    ]
   },
   "sound.follows-note": {
    "title": "Follows note · {on/off}",
    "what": "When on, the envelope's speed is tuned to each note, so buzz bass stays in tune.",
    "units": "",
    "terms": [
     "hardware envelope"
    ]
   },
   "sound.used-in": {
    "title": "Used in · {list}",
    "what": "Where this instrument is used. Click to jump there.",
    "units": "",
    "terms": [
     "pattern",
     "channel"
    ]
   },
   "sound.waveform": {
    "title": "Waveform",
    "what": "A live picture of the sound. Layers show the tone, noise and envelope, and how they add up.",
    "units": "",
    "terms": [
     "tone",
     "noise",
     "hardware envelope"
    ]
   },
   "sound.env-shape": {
    "title": "Envelope shape {n}",
    "what": "Pick the envelope's pattern (section C.9).",
    "units": "`envPeriod`",
    "terms": [
     "hardware envelope"
    ]
   },
   "sound.test": {
    "title": "Test {note}",
    "what": "Plays the sound on {note}. Change the note with the keyboard.",
    "units": "`tonePeriod`",
    "terms": [
     "note"
    ]
   },
   "sound.keyboard-hint": {
    "title": "Play with your computer keyboard · Z is C-4",
    "what": "The bottom letter row plays white keys, the row above plays black keys.",
    "units": "",
    "terms": [
     "note"
    ]
   },
   "sound.drag-hint": {
    "title": "Drag from the list onto a channel to use it",
    "what": "Drag this instrument from the Instruments list onto a channel in Write.",
    "units": "",
    "terms": [
     "channel"
    ]
   },
   "sound.lane-switch": {
    "title": "Lane shown",
    "what": "Phone only: which lane is shown.",
    "units": "",
    "terms": []
   },
   "arp.title": {
    "title": "{id} · {name}",
    "what": "The arpeggio you're editing.",
    "units": "",
    "terms": [
     "arpeggio"
    ]
   },
   "arp.hear-on": {
    "title": "Hear on {note}",
    "what": "Plays the arpeggio starting from {note}.",
    "units": "",
    "terms": [
     "note"
    ]
   },
   "arp.row": {
    "title": "{+n} · {interval}",
    "what": "Notes on this line play {n} semitones above the root.",
    "units": "`semitones`",
    "terms": [
     "semitone",
     "interval",
     "root"
    ]
   },
   "arp.step": {
    "title": "Step {s}, {+n}",
    "what": "Click to switch this step on or off at {+n} semitones.",
    "units": "`frames`: \"Step {s} starts {time} after the note.\"",
    "terms": [
     "semitone"
    ]
   },
   "arp.speed": {
    "title": "How fast the notes change · {n} frames",
    "what": "The chord moves to its next note every {n} frames. Fewer frames = faster and buzzier; more = slower and clearer.",
    "units": "`frames`; scale 1–4 (docs/17 example); machine note.",
    "terms": [
     "frame",
     "ms",
     "arpeggio"
    ]
   },
   "arp.plays-as": {
    "title": "Plays as · {notes}",
    "what": "The notes you'll hear, starting from {root}. One channel sounds like a full chord.",
    "units": "",
    "terms": [
     "note",
     "channel",
     "chord"
    ]
   },
   "arp.steps": {
    "title": "Steps · {n}",
    "what": "How many steps before it repeats.",
    "units": "`frames`: \"{n} steps × {speed} frames = {time} per cycle.\"",
    "terms": [
     "frame"
    ]
   },
   "arp.loop": {
    "title": "Loop · {whole/from n}",
    "what": "Which steps repeat while the note is held.",
    "units": "",
    "terms": [
     "loop"
    ]
   },
   "arp.direction": {
    "title": "Direction · {up/down/up-down/random}",
    "what": "The order the chord notes play in.",
    "units": "",
    "terms": []
   },
   "arp.attach": {
    "title": "Attach to {nn}",
    "what": "Adds this arpeggio to instrument {nn}, so every note it plays becomes this chord.",
    "units": "",
    "terms": [
     "instrument"
    ]
   },
   "arp.insert": {
    "title": "Insert in pattern",
    "what": "Puts this arpeggio on the selected note in Write.",
    "units": "",
    "terms": [
     "pattern"
    ]
   },
   "arp.use-hint": {
    "title": "Use it",
    "what": "Attach to an instrument, or put it on a note in a pattern as an ornament, for a quick chord.",
    "units": "",
    "terms": [
     "ornament"
    ]
   },
   "arrange.song": {
    "title": "Song · {n} positions · {length} · loops to {pos}",
    "what": "The whole song: how many entries, how long it plays and where it goes back to when it repeats.",
    "units": "`duration`",
    "terms": [
     "position",
     "loop"
    ]
   },
   "arrange.sections": {
    "title": "Sections",
    "what": "Named parts of the song. Drag their edges to change where they start and end.",
    "units": "",
    "terms": [
     "section"
    ]
   },
   "arrange.section": {
    "title": "{name}",
    "what": "One section. Click to select its patterns; drag to move it.",
    "units": "`duration`",
    "terms": [
     "section"
    ]
   },
   "arrange.snap": {
    "title": "Snap to position",
    "what": "Section edges line up with song entries.",
    "units": "",
    "terms": [
     "snap",
     "position"
    ]
   },
   "arrange.add-section": {
    "title": "Add section",
    "what": "Name a new section from the selected entries.",
    "units": "",
    "terms": [
     "section"
    ]
   },
   "arrange.duplicate": {
    "title": "Duplicate (Ctrl+D)",
    "what": "Copies the selected entries. The copies play the same patterns.",
    "units": "",
    "terms": [
     "pattern"
    ]
   },
   "arrange.block": {
    "title": "{pattern}",
    "what": "One entry in the song. Right-click (or long-press) for options.",
    "units": "`rows`: \"{time} long.\"",
    "terms": [
     "pattern",
     "position"
    ]
   },
   "arrange.free-space": {
    "title": "Free space for D",
    "what": "Moments where a real channel is silent, so the virtual channel can play there.",
    "units": "",
    "terms": [
     "virtual channel"
    ]
   },
   "arrange.menu.open": {
    "title": "Open in editor (Enter)",
    "what": "Opens this pattern in Write.",
    "units": "",
    "terms": []
   },
   "arrange.menu.unique": {
    "title": "Make unique copy",
    "what": "Turns this entry into its own pattern, so changing it doesn't change the others.",
    "units": "",
    "terms": [
     "pattern"
    ]
   },
   "arrange.menu.transpose": {
    "title": "Transpose… (Ctrl+T)",
    "what": "Plays this entry higher or lower.",
    "units": "`semitones`",
    "terms": [
     "transpose"
    ]
   },
   "arrange.menu.move": {
    "title": "Move to channel",
    "what": "Moves this part to another channel.",
    "units": "",
    "terms": [
     "channel"
    ]
   },
   "arrange.menu.borrow": {
    "title": "Let D borrow this space",
    "what": "Lets the virtual channel play in this block's quiet moments.",
    "units": "",
    "terms": [
     "virtual channel"
    ]
   },
   "arrange.menu.delete": {
    "title": "Delete (Del)",
    "what": "Removes this entry from the song. The pattern stays in the list.",
    "units": "",
    "terms": []
   },
   "vc.summary": {
    "title": "Channel D · {name} · {pct}% placed",
    "what": "How much of the virtual channel fits. The rest is dropped.",
    "units": "",
    "terms": [
     "virtual channel"
    ]
   },
   "vc.dropped": {
    "title": "{n} of {total} notes dropped · {where}",
    "what": "Notes that couldn't find room.",
    "units": "",
    "terms": []
   },
   "vc.show-dropped": {
    "title": "Show dropped notes",
    "what": "Marks the notes that won't play.",
    "units": "",
    "terms": []
   },
   "vc.way.gaps": {
    "title": "Fill gaps and rests",
    "what": "Plays the extra part where a channel is silent or a note has faded. Costs nothing on the Spectrum.",
    "units": "",
    "terms": []
   },
   "vc.way.nudge": {
    "title": "Nudge notes ±1 row",
    "what": "Moves a note slightly earlier or later to find room.",
    "units": "`rows`: \"1 row = {time}.\"",
    "terms": [
     "nudge",
     "row"
    ]
   },
   "vc.way.drums": {
    "title": "Drums play over parts",
    "what": "Short drum hits briefly take over another channel.",
    "units": "",
    "terms": [
     "drum"
    ]
   },
   "vc.way.merge": {
    "title": "Merge doubled notes",
    "what": "When two parts play the same note, one channel plays it for both.",
    "units": "",
    "terms": []
   },
   "vc.way.loudest": {
    "title": "Keep the loudest parts",
    "what": "When there's no room, the quietest note gives way.",
    "units": "",
    "terms": []
   },
   "vc.way.time-share": {
    "title": "Share by time (fast switching)",
    "what": "Two parts take turns on one channel very fast. Sounds a bit like an arpeggio.",
    "units": "",
    "terms": [
     "arpeggio"
    ]
   },
   "vc.way.envelope": {
    "title": "Use envelope as a voice",
    "what": "The hardware envelope plays a note as an extra voice.",
    "units": "",
    "terms": [
     "hardware envelope"
    ]
   },
   "vc.way.faster": {
    "title": "Faster player ({n} Hz)",
    "what": "Updates the music more often for smoother sharing. Uses more of the Spectrum's time; not for every game.",
    "units": "`rate`; `playerTime` change.",
    "terms": [
     "Hz",
     "player time"
    ]
   },
   "vc.priority": {
    "title": "When space runs out, keep · {order}",
    "what": "Which parts win when there isn't room. Drag to reorder.",
    "units": "",
    "terms": []
   },
   "lab.source": {
    "title": "{file} · {n} channels → AY 3",
    "what": "The imported song and how many parts it has, being fitted onto the AY's 3 channels.",
    "units": "",
    "terms": [
     ".mod",
     "channel",
     "AY"
    ]
   },
   "lab.compare": {
    "title": "Original / A / B / C",
    "what": "Switch what you hear while playing, at the same point in the song.",
    "units": "",
    "terms": []
   },
   "lab.source-part": {
    "title": "{n} · {part}",
    "what": "One part of the original song.",
    "units": "",
    "terms": []
   },
   "lab.col.slot": {
    "title": "Slot",
    "what": "Which switcher button plays this version.",
    "units": "",
    "terms": []
   },
   "lab.col.method": {
    "title": "Method",
    "what": "How the parts are fitted onto 3 channels.",
    "units": "",
    "terms": [
     "channel"
    ]
   },
   "lab.col.hear": {
    "title": "What you'll hear",
    "what": "The main difference from the original.",
    "units": "",
    "terms": []
   },
   "lab.col.match": {
    "title": "Match · {n}%",
    "what": "How close this version sounds to the original, measured by {app}. Trust your ears too.",
    "units": "",
    "terms": []
   },
   "lab.col.used-in": {
    "title": "Used in · {sections}",
    "what": "Sections that use this method.",
    "units": "",
    "terms": [
     "section"
    ]
   },
   "lab.method.virtual": {
    "title": "Virtual channels",
    "what": "Keeps all parts; the extra one plays in gaps.",
    "units": "",
    "terms": [
     "virtual channel"
    ]
   },
   "lab.method.merge-drums": {
    "title": "Merge drums into bass",
    "what": "Drums share the bass channel; hits briefly cut the bass.",
    "units": "",
    "terms": [
     "drum"
    ]
   },
   "lab.method.priority": {
    "title": "Priority per row",
    "what": "When every part plays, the quietest note gives way.",
    "units": "",
    "terms": [
     "row"
    ]
   },
   "lab.method.fold": {
    "title": "Fold harmony",
    "what": "Backing chords become a fast arpeggio on one channel.",
    "units": "",
    "terms": [
     "arpeggio",
     "chord"
    ]
   },
   "lab.method.drop": {
    "title": "Drop a channel",
    "what": "Removes one part.",
    "units": "",
    "terms": []
   },
   "lab.play": {
    "title": "Play {method}",
    "what": "Plays this version.",
    "units": "",
    "terms": []
   },
   "lab.favourite": {
    "title": "Favourite",
    "what": "Marks this version to find it again.",
    "units": "",
    "terms": []
   },
   "lab.per-section": {
    "title": "Per section · drag a method onto a section",
    "what": "Use a different method for each section.",
    "units": "",
    "terms": [
     "section"
    ]
   },
   "lab.use": {
    "title": "Use this conversion",
    "what": "Opens this version as a normal song you can edit. The original file is kept.",
    "units": "",
    "terms": []
   },
   "lab.samples": {
    "title": "Samples → instruments",
    "what": "The original's recorded sounds and the AY instruments chosen to replace them.",
    "units": "",
    "terms": [
     "sample",
     "instrument"
    ]
   },
   "lab.sample": {
    "title": "{nn} {name} → {instrument}",
    "what": "Drag an instrument here to change which AY sound replaces this sample.",
    "units": "",
    "terms": [
     "sample",
     "instrument"
    ]
   },
   "lab.detected": {
    "title": "Detected · {type}",
    "what": "What {app} thinks this sample is.",
    "units": "",
    "terms": [
     "sample"
    ]
   },
   "lab.root": {
    "title": "Root note · {note}",
    "what": "The note the sample plays at its normal speed.",
    "units": "",
    "terms": [
     "root",
     "note"
    ]
   },
   "lab.closest": {
    "title": "Closest AY sounds · {name} {n}%",
    "what": "Instruments that sound most like the sample, best first. Click to try one.",
    "units": "",
    "terms": [
     "instrument"
    ]
   },
   "check.summary": {
    "title": "{n} to fix · {n} better · {n} idea",
    "what": "What the sound check found. Fix = sounds wrong; Better = could sound nicer; Idea = optional.",
    "units": "",
    "terms": []
   },
   "check.recheck": {
    "title": "Re-check",
    "what": "Runs the check again.",
    "units": "",
    "terms": []
   },
   "check.apply-safe": {
    "title": "Apply {n} safe fixes",
    "what": "Applies every fix that can't change your tune. You can undo them.",
    "units": "",
    "terms": []
   },
   "check.location": {
    "title": "{pattern} · {row} · {ch}",
    "what": "Where the problem is. Click to jump there.",
    "units": "`rows`",
    "terms": [
     "pattern",
     "row",
     "channel"
    ]
   },
   "check.compare": {
    "title": "Compare",
    "what": "Hear before and after the fix.",
    "units": "",
    "terms": []
   },
   "check.noise-clash": {
    "title": "Hi-hat cuts the snare",
    "what": "They share one noise maker, so the second cuts off the first.",
    "units": "",
    "terms": [
     "noise",
     "hi-hat",
     "snare"
    ]
   },
   "check.out-of-tune": {
    "title": "Out of tune · {n} cents",
    "what": "High notes can't be tuned exactly on the chip.",
    "units": "`cents`",
    "terms": [
     "cents"
    ]
   },
   "check.fix.octave-down": {
    "title": "Octave down",
    "what": "Moves the note an octave lower, where it's in tune.",
    "units": "",
    "terms": [
     "octave"
    ]
   },
   "check.too-loud": {
    "title": "Too loud",
    "what": "All channels at full volume sound harsh.",
    "units": "",
    "terms": [
     "volume"
    ]
   },
   "check.fix.balance": {
    "title": "Balance",
    "what": "Turns parts down a little so they sit together.",
    "units": "",
    "terms": []
   },
   "check.fast-arp": {
    "title": "Fast arpeggio · {n} frames",
    "what": "Changing every frame can buzz.",
    "units": "`frames`",
    "terms": [
     "arpeggio",
     "frame"
    ]
   },
   "check.fix.slow-down": {
    "title": "Slow down",
    "what": "Sets the arpeggio speed to 2 frames.",
    "units": "`frames`",
    "terms": []
   },
   "check.echo-room": {
    "title": "Room for an echo",
    "what": "A channel is silent here; a soft echo would fill it.",
    "units": "",
    "terms": [
     "echo"
    ]
   },
   "check.fix.add-echo": {
    "title": "Add echo",
    "what": "Adds a soft, delayed copy of the lead here.",
    "units": "",
    "terms": [
     "echo"
    ]
   },
   "export.where": {
    "title": "{n} · Where will it play?",
    "what": "The machine or program the files are for.",
    "units": "",
    "terms": []
   },
   "export.target.128k": {
    "title": "ZX Spectrum 128K · +2, +3, emulators",
    "what": "Files that play on a real 128K or an emulator.",
    "units": "`clock`, `rate`",
    "terms": [
     "128K",
     "emulator"
    ]
   },
   "export.target.pentagon": {
    "title": "Pentagon · Russian clones",
    "what": "Tuned and timed for the Pentagon.",
    "units": "",
    "terms": [
     "Pentagon"
    ]
   },
   "export.target.next": {
    "title": "Spectrum Next · Up to 3 AY chips",
    "what": "Uses the Next's 9 channels.",
    "units": "",
    "terms": [
     "Next"
    ]
   },
   "export.target.pc": {
    "title": "PC · Audio and music files",
    "what": "Files for other music programs, or to listen to.",
    "units": "",
    "terms": []
   },
   "export.use": {
    "title": "{n} · How will it be used?",
    "what": "Choose a player for a game or for the best sound.",
    "units": "",
    "terms": [
     "player"
    ]
   },
   "export.profile.game": {
    "title": "Game-safe",
    "what": "Small, quick player that keeps a channel free for sound effects. (v2. In release 1 the .asm file is always game-safe, and this choice is not shown.)",
    "units": "`playerTime`",
    "terms": [
     "Game-safe"
    ]
   },
   "export.profile.showcase": {
    "title": "Showcase",
    "what": "Every trick on, for music-only releases. Game sound effects will interrupt it. (v2. In release 1 a .tap is always showcase, and this choice is not shown.)",
    "units": "`playerTime`",
    "terms": [
     "Showcase"
    ]
   },
   "export.files": {
    "title": "{n} · Files",
    "what": "Tick every file you want.",
    "units": "",
    "terms": []
   },
   "export.fmt.tap": {
    "title": ".tap · Load and play",
    "what": "Loads on a Spectrum and plays by itself.",
    "units": "`size`",
    "terms": [
     ".tap"
    ]
   },
   "export.fmt.nex": {
    "title": ".nex · For the Next",
    "what": "Runs on the Next from its memory card.",
    "units": "`size`",
    "terms": [
     ".nex"
    ]
   },
   "export.fmt.asm": {
    "title": ".asm · For your game",
    "what": "Source and player to put in your own game.",
    "units": "`size`",
    "terms": [
     ".asm",
     "player"
    ]
   },
   "export.fmt.pt3": {
    "title": ".pt3 · Pro Tracker 3",
    "what": "Opens in Vortex Tracker and other trackers.",
    "units": "",
    "terms": [
     ".pt3"
    ]
   },
   "export.fmt.psg": {
    "title": ".psg · Register log",
    "what": "An exact frame-by-frame recording.",
    "units": "",
    "terms": [
     ".psg",
     "register"
    ]
   },
   "export.fmt.ym": {
    "title": ".ym · Atari ST",
    "what": "For Atari ST players and YM tools.",
    "units": "",
    "terms": [
     ".ym"
    ]
   },
   "export.fmt.vgm": {
    "title": ".vgm · Video game music",
    "what": "For VGM players and many emulators.",
    "units": "",
    "terms": [
     ".vgm"
    ]
   },
   "export.fmt.wav": {
    "title": "WAV · Lossless",
    "what": "Full-quality audio.",
    "units": "",
    "terms": [
     "WAV",
     "lossless"
    ]
   },
   "export.fmt.mp3": {
    "title": "MP3 · Small audio",
    "what": "Smaller audio for sharing.",
    "units": "",
    "terms": [
     "MP3"
    ]
   },
   "export.fmt.midi": {
    "title": "MIDI · Any DAW",
    "what": "Notes to open in other music programs. Sounds are not included.",
    "units": "",
    "terms": [
     "MIDI",
     "DAW"
    ]
   },
   "export.fmt.musicxml": {
    "title": ".musicxml · Sheet music",
    "what": "The notes as a score, to open in notation programs such as MuseScore. Sounds are not included.",
    "units": "",
    "terms": [
     "MusicXML",
     "score",
     "notation"
    ]
   },
   "export.ready": {
    "title": "Ready check",
    "what": "Checks before export. Each line says what will happen.",
    "units": "",
    "terms": []
   },
   "export.fits": {
    "title": "Fits · {song} KB song + {player} KB player",
    "what": "How much memory the music needs on the Spectrum.",
    "units": "`size`",
    "terms": [
     "KB",
     "player"
    ]
   },
   "export.timing": {
    "title": "Plays at {n} Hz on {machine} timing",
    "what": "How often the player runs.",
    "units": "`rate`",
    "terms": [
     "Hz"
    ]
   },
   "export.warn": {
    "title": "{warning}",
    "what": "Something won't come out exactly as you hear it now, and what {app} will do instead.",
    "units": "",
    "terms": []
   },
   "export.filename": {
    "title": "File name",
    "what": "Name for the exported files. Each file gets its own ending.",
    "units": "",
    "terms": []
   },
   "export.yours": {
    "title": "Your music is yours",
    "what": "Exported files contain only your music and {app}'s own player, which is free to use with no conditions. No credit needed.",
    "units": "",
    "terms": [
     "player"
    ]
   },
   "export.go": {
    "title": "Export {n} files",
    "what": "Saves the ticked files. Ctrl+E repeats with the same settings.",
    "units": "",
    "terms": []
   },
   "touch.project": {
    "title": "Project browser",
    "what": "Opens your song's patterns, instruments and arpeggios.",
    "units": "",
    "terms": []
   },
   "touch.more": {
    "title": "More (⋯)",
    "what": "Other commands, settings and About.",
    "units": "",
    "terms": []
   },
   "touch.inspector": {
    "title": "Inspector",
    "what": "Opens the selected item's settings.",
    "units": "",
    "terms": [
     "inspector"
    ]
   },
   "touch.close": {
    "title": "Close drawer / Close mixer / Close",
    "what": "Hides this panel.",
    "units": "",
    "terms": []
   },
   "touch.open-sound": {
    "title": "Open sound",
    "what": "Opens this note's instrument in Sound.",
    "units": "",
    "terms": [
     "instrument"
    ]
   },
   "touch.tab.write": {
    "title": "Write",
    "what": "Notes, one channel at a time.",
    "units": "",
    "terms": [
     "channel"
    ]
   },
   "touch.tab.sound": {
    "title": "Sound",
    "what": "Design instruments.",
    "units": "",
    "terms": [
     "instrument"
    ]
   },
   "touch.tab.convert": {
    "title": "Convert",
    "what": "Bring songs in and compare versions.",
    "units": "",
    "terms": []
   },
   "touch.cols": {
    "title": "Roll / Notes / Vol / FX",
    "what": "Switch view or show columns: piano roll, notes, volumes, effects.",
    "units": "",
    "terms": [
     "piano roll",
     "volume",
     "effect"
    ]
   },
   "touch.mixer.volume": {
    "title": "{ch} volume",
    "what": "Channel loudness.",
    "units": "`volume`",
    "terms": [
     "volume"
    ]
   },
   "simple.find": {
    "title": "Find anything",
    "what": "Type what you want to do and pick it from the list.",
    "units": "",
    "terms": [
     "command search"
    ]
   },
   "simple.help": {
    "title": "Help",
    "what": "Lessons, example songs, the word list and keyboard shortcuts.",
    "units": "",
    "terms": []
   },
   "simple.record": {
    "title": "Record",
    "what": "Counts you in for one bar, then writes down the notes you play on the keyboard into the selected part.",
    "units": "`tempo`: \"Count-in: {beats} beats = {time}.\"",
    "terms": [
     "count-in",
     "part",
     "bar"
    ]
   },
   "simple.repeat": {
    "title": "Repeat this block",
    "what": "When on, the block you're working on plays round and round.",
    "units": "`rows`: \"This block lasts {time}.\"",
    "terms": [
     "block",
     "loop"
    ]
   },
   "simple.where": {
    "title": "Where · {block} · bar {n}",
    "what": "Which block and bar is playing or selected. Click to jump somewhere else.",
    "units": "`duration`: \"{m}:{ss} into the song.\"",
    "terms": [
     "block",
     "bar",
     "position"
    ]
   },
   "simple.tempo": {
    "title": "Tempo · {n} bpm",
    "what": "How fast the music goes. Higher is faster.",
    "units": "`tempo`; \"In Pro view: speeds {speeds}.\"",
    "terms": [
     "tempo",
     "bpm",
     "beat",
     "speed",
     "frame"
    ]
   },
   "simple.key": {
    "title": "Key · {key} · {Happy/Sad}",
    "what": "The set of notes the song uses. Major keys sound happier, minor keys sadder. The padlock shows scale lock is on.",
    "units": "\"Notes in this key: {list}.\"",
    "terms": [
     "key",
     "major",
     "minor",
     "scale lock"
    ]
   },
   "simple.scale-lock": {
    "title": "Scale lock (padlock)",
    "what": "When locked, every note you add fits the key, so nothing sounds wrong. Unlock to use any note.",
    "units": "",
    "terms": [
     "scale lock",
     "key"
    ]
   },
   "simple.metronome": {
    "title": "Metronome",
    "what": "Clicks on every beat while playing or recording. Never saved in the song.",
    "units": "`tempo`: \"One click every {time}.\"",
    "terms": [
     "metronome",
     "beat"
    ]
   },
   "simple.made-for": {
    "title": "Made for · {machine}",
    "what": "The computer this song is written for. It decides how many parts can play and how fast.",
    "units": "`clock`, `rate`",
    "terms": [
     "chip",
     "128K",
     "Next",
     "clock"
    ]
   },
   "simple.stage.write": {
    "title": "Write",
    "what": "Put notes, chords and drums into the song.",
    "units": "",
    "terms": []
   },
   "simple.stage.sounds": {
    "title": "Sounds",
    "what": "Choose and shape the sound of each part.",
    "units": "",
    "terms": [
     "sound"
    ]
   },
   "simple.stage.song": {
    "title": "Song",
    "what": "Put the blocks in order and add parts.",
    "units": "",
    "terms": [
     "block",
     "part"
    ]
   },
   "simple.stage.share": {
    "title": "Share",
    "what": "Save the song for a Spectrum or as a sound file.",
    "units": "",
    "terms": []
   },
   "simple.check": {
    "title": "Check my song",
    "what": "Listens for problems, fixes the safe ones and tells you what it did.",
    "units": "",
    "terms": []
   },
   "simple.show-more": {
    "title": "Show more",
    "what": "Shows more controls for this panel, without leaving Simple view.",
    "units": "",
    "terms": []
   },
   "simple.adjusted": {
    "title": "{app} adjusted {n} notes so they don't clash",
    "what": "Two parts wanted the chip's one hiss or buzz at the same moment, so {app} moved or changed a note. Click to see each change and undo any of them.",
    "units": "",
    "terms": [
     "hiss",
     "buzz"
    ]
   },
   "simple.block-title": {
    "title": "{block} · {n} bars",
    "what": "The block you're editing. Click the name to rename it.",
    "units": "`rows`: \"{time} long.\"",
    "terms": [
     "block",
     "bar"
    ]
   },
   "simple.bar-nav": {
    "title": "Previous bar / Next bar",
    "what": "Tablet and phone show one bar (or half a bar) at a time. These move along the block.",
    "units": "",
    "terms": [
     "bar"
    ]
   },
   "simple.snap": {
    "title": "Snap · Step / Beat",
    "what": "New notes line up with every step, or only with each beat.",
    "units": "`rows`: \"1 step = {time}; 1 beat = {time}.\"",
    "terms": [
     "step",
     "beat",
     "snap"
    ]
   },
   "simple.part-chip": {
    "title": "{part}",
    "what": "Show or hide this part. On a phone, choose which part you're editing. Hidden parts still play.",
    "units": "",
    "terms": [
     "part"
    ]
   },
   "simple.new-block": {
    "title": "New block",
    "what": "Adds an empty block after this one.",
    "units": "",
    "terms": [
     "block"
    ]
   },
   "simple.chord-track": {
    "title": "Chords",
    "what": "The chord for each bar. Click one to change it. Chords guide the bass and the chord part.",
    "units": "",
    "terms": [
     "chord"
    ]
   },
   "simple.chord": {
    "title": "{chord} · {feel}",
    "what": "The chord for this bar. The small word says how it feels in this key: home is restful, tension wants to move on, lift brightens, sad darkens, pull leads back home.",
    "units": "\"Notes: {list}.\"",
    "terms": [
     "chord",
     "root",
     "key"
    ]
   },
   "simple.chord-pad": {
    "title": "{chord} · {feel}",
    "what": "Tap to hear this chord; tap again to use it for the selected bar. Only chords that fit the key are shown.",
    "units": "\"Notes: {list}.\"",
    "terms": [
     "chord"
    ]
   },
   "simple.fill": {
    "title": "Fill for me: bass and chords",
    "what": "Writes a bass line and a chord part from the chord track. They are ordinary notes you can change.",
    "units": "",
    "terms": [
     "chord",
     "part"
    ]
   },
   "simple.roll-row": {
    "title": "{note}",
    "what": "A note in the song's key. With scale lock on, only notes that fit are shown. The home note is brighter.",
    "units": "`tonePeriod`",
    "terms": [
     "note",
     "key",
     "scale lock"
    ]
   },
   "simple.note": {
    "title": "{note} · {part}",
    "what": "One note. Drag it up or down to change the note, drag its end to change the length.",
    "units": "`rows`: \"{n} steps = {time}.\"",
    "terms": [
     "note",
     "step"
    ]
   },
   "simple.selected.length": {
    "title": "Length · {n} steps",
    "what": "How long the note lasts.",
    "units": "`rows`",
    "terms": [
     "step"
    ]
   },
   "simple.selected.loudness": {
    "title": "Loudness · {n} of 15",
    "what": "How loud this note is.",
    "units": "`volume`",
    "terms": [
     "volume"
    ]
   },
   "simple.move.echo": {
    "title": "Echo",
    "what": "Adds a quieter copy of the note a little later. Uses a spare moment on another part.",
    "units": "`rows` for the delay",
    "terms": [
     "echo"
    ]
   },
   "simple.shorter": {
    "title": "Shorter / Longer",
    "what": "Makes the selected note one step shorter or longer.",
    "units": "`rows`: \"1 step = {time}.\"",
    "terms": [
     "step"
    ]
   },
   "simple.delete-note": {
    "title": "Delete note",
    "what": "Removes the selected note.",
    "units": "",
    "terms": []
   },
   "simple.drums": {
    "title": "Drums · {kit}",
    "what": "The drum grid. Each row is one drum; each box is one step.",
    "units": "",
    "terms": [
     "kit",
     "step",
     "drum"
    ]
   },
   "simple.drum-box": {
    "title": "{drum}, step {n}",
    "what": "Tap to add or remove a hit. Drag up or down for soft, normal or strong.",
    "units": "`rows`: \"Step {n} is {time} into the bar.\"",
    "terms": [
     "step"
    ]
   },
   "simple.beats": {
    "title": "Beats: {name}",
    "what": "Fill the drum grid with a ready-made rhythm. Tap one to hear it; tap again to use it.",
    "units": "",
    "terms": [
     "beat (pattern)"
    ]
   },
   "simple.change-kit": {
    "title": "Change kit",
    "what": "Swap the whole set of drum sounds. Your rhythm stays the same.",
    "units": "",
    "terms": [
     "kit"
    ]
   },
   "simple.family": {
    "title": "{family} · {n}",
    "what": "A group of sounds. Chip classics are the traditional Spectrum sounds; the others imitate real instruments as closely as the chip allows.",
    "units": "",
    "terms": [
     "sound"
    ]
   },
   "simple.sound-card": {
    "title": "{sound}",
    "what": "Hover or tap to hear it. Click to use it for the selected part. The picture shows the shape of the sound.",
    "units": "\"Sounds best from {low} to {high}.\"",
    "terms": [
     "sound"
    ]
   },
   "simple.badge.buzz": {
    "title": "uses buzz",
    "what": "This sound uses the chip's one buzz. If two buzz sounds overlap, {app} plays the quieter one with its Lite version and tells you.",
    "units": "",
    "terms": [
     "buzz",
     "Lite"
    ]
   },
   "simple.badge.hiss": {
    "title": "uses hiss",
    "what": "This sound uses the chip's one hiss. Two hiss sounds at the same moment share it.",
    "units": "",
    "terms": [
     "hiss"
    ]
   },
   "simple.use-for": {
    "title": "Use for · {part}",
    "what": "Which part gets the sound you pick.",
    "units": "",
    "terms": [
     "part"
    ]
   },
   "simple.find-sound": {
    "title": "Find a sound",
    "what": "Search every family by name.",
    "units": "",
    "terms": []
   },
   "simple.hear-it": {
    "title": "Hear it",
    "what": "Plays the sound.",
    "units": "",
    "terms": []
   },
   "simple.shape.punch": {
    "title": "Punch · {word}",
    "what": "How sharply the sound starts. More = a harder hit.",
    "units": "`frames`: \"Reaches full loudness in {time}.\"",
    "terms": [
     "punch",
     "frame"
    ]
   },
   "simple.shape.fade": {
    "title": "Fade · {word}",
    "what": "How quickly it gets quieter after the start. More = a shorter, plucked sound.",
    "units": "`frames`",
    "terms": [
     "fade"
    ]
   },
   "simple.shape.hold": {
    "title": "Hold · {word}",
    "what": "How loud it stays while the note is held.",
    "units": "`volume`",
    "terms": [
     "hold",
     "volume"
    ]
   },
   "simple.shape.tail": {
    "title": "Tail · {time}",
    "what": "How long it takes to die away after the note ends.",
    "units": "`frames`",
    "terms": [
     "tail"
    ]
   },
   "simple.shape.brightness": {
    "title": "Brightness · {word}",
    "what": "Sharper and buzzier, or softer and rounder.",
    "units": "",
    "terms": [
     "brightness"
    ]
   },
   "simple.shape.wobble": {
    "title": "Wobble · {n} a second",
    "what": "A gentle waver in pitch. More = wider; the number is how fast.",
    "units": "`cents` for the width; \"{n} a second.\"",
    "terms": [
     "wobble",
     "cents"
    ]
   },
   "simple.make-chord": {
    "title": "Make it a chord · {chord}",
    "what": "Makes every note of this sound play as a fast chord pattern.",
    "units": "`frames` for the speed",
    "terms": [
     "chord pattern",
     "chord"
    ]
   },
   "simple.use-sound": {
    "title": "Use {sound} for {part}",
    "what": "Gives this sound to the part.",
    "units": "",
    "terms": []
   },
   "simple.song-summary": {
    "title": "{n} blocks · {length} · repeats from {block}",
    "what": "How many blocks, how long the song plays, and where it goes back to when it reaches the end.",
    "units": "`duration`",
    "terms": [
     "block",
     "loop"
    ]
   },
   "simple.block": {
    "title": "{block} · plays {once/twice/n times}",
    "what": "One block. Drag to move it; pull its edge to play it more times; right-click or long-press for more.",
    "units": "`rows`: \"{time} each time.\"",
    "terms": [
     "block"
    ]
   },
   "simple.part-row": {
    "title": "{part} · {sound}",
    "what": "One part across the whole song. A coloured bar means the part plays in that block. Tap a bar to open it in Write.",
    "units": "",
    "terms": [
     "part",
     "sound"
    ]
   },
   "simple.extra-badge": {
    "title": "extra part",
    "what": "This part is fitted into quiet moments of the other three. Some of its notes may not fit.",
    "units": "",
    "terms": [
     "extra part"
    ]
   },
   "simple.add-block": {
    "title": "Add a block",
    "what": "Adds a new empty block at the end.",
    "units": "",
    "terms": [
     "block"
    ]
   },
   "simple.copy-block": {
    "title": "Copy block",
    "what": "Makes a copy of the selected block that you can change separately.",
    "units": "",
    "terms": [
     "block"
    ]
   },
   "simple.add-part": {
    "title": "Add a part",
    "what": "Adds another line of music. Past three parts, {app} fits the new one into quiet moments.",
    "units": "",
    "terms": [
     "part",
     "extra part"
    ]
   },
   "simple.dropped": {
    "title": "{n} of {total} notes couldn't fit · See them",
    "what": "Notes of an extra part that had no free moment to play in. \"See them\" shows where.",
    "units": "",
    "terms": [
     "extra part"
    ]
   },
   "simple.check.result": {
    "title": "Sounds good / {n} to look at",
    "what": "The result of Check my song.",
    "units": "",
    "terms": []
   },
   "simple.check.fixed": {
    "title": "{what} · {why} · {where}",
    "what": "A change {app} made for you. Click to hear before and after, or undo it.",
    "units": "",
    "terms": []
   },
   "simple.repeats-from": {
    "title": "Repeats from · {block}",
    "what": "Where the song goes back to after the last block.",
    "units": "",
    "terms": [
     "loop",
     "block"
    ]
   },
   "simple.share.spectrum": {
    "title": "Play on a Spectrum",
    "what": "Saves one file that loads and plays by itself on a 128K, +2, +3 or an emulator.",
    "units": "`size`",
    "terms": [
     ".tap",
     "128K",
     "emulator"
    ]
   },
   "simple.share.hear": {
    "title": "Hear the file",
    "what": "Plays the song as the saved file will play it. {app} uses the same sound engine for playing and saving, so what you hear is what the Spectrum plays.",
    "units": "",
    "terms": []
   },
   "simple.share.audio": {
    "title": "Share",
    "what": "Saves a sound file anyone can play.",
    "units": "",
    "terms": [
     "MP3",
     "WAV"
    ]
   },
   "simple.share.mp3": {
    "title": "MP3 · small",
    "what": "A small file, good for sending and posting.",
    "units": "",
    "terms": [
     "MP3"
    ]
   },
   "simple.share.wav": {
    "title": "WAV · best quality",
    "what": "A large file with nothing lost.",
    "units": "",
    "terms": [
     "WAV",
     "lossless"
    ]
   },
   "simple.share.more": {
    "title": "More formats",
    "what": "Every other kind of file {app} can save.",
    "units": "",
    "terms": [
     "export"
    ]
   },
   "simple.start.demo": {
    "title": "Press Play to hear what {app} can do",
    "what": "Plays the demo song. You can then change it and make it your own.",
    "units": "",
    "terms": []
   },
   "simple.start.lesson": {
    "title": "Your first tune in 5 minutes",
    "what": "A short lesson where you do each step yourself.",
    "units": "",
    "terms": []
   },
   "simple.start.style": {
    "title": "{style}",
    "what": "Starts a new song with sounds, a kit, a beat, chords and a tempo already chosen. The small arrow plays a sample.",
    "units": "`tempo`",
    "terms": [
     "style"
    ]
   },
   "simple.start.examples": {
    "title": "See the examples",
    "what": "Short songs with notes explaining how they're made.",
    "units": "",
    "terms": []
   },
   "simple.lesson.card": {
    "title": "{lesson} · step {n} of {total}",
    "what": "What to do next. The step moves on when you've done it.",
    "units": "",
    "terms": []
   },
   "simple.lesson.skip": {
    "title": "Skip this step",
    "what": "Moves to the next step without doing this one.",
    "units": "",
    "terms": []
   },
   "simple.lesson.leave": {
    "title": "Leave the lesson",
    "what": "Closes the lesson. Restart it from Help.",
    "units": "",
    "terms": []
   },
   "play.from-here": {
    "title": "Play from here",
    "what": "Plays from the selected bar or row instead of the start.",
    "units": "`duration`: \"Starts {m}:{ss} into the song.\"",
    "terms": [
     "bar",
     "row"
    ]
   },
   "play.selection": {
    "title": "Play selection",
    "what": "Plays only what you've selected, then stops.",
    "units": "`rows`: \"The selection lasts {time}.\"",
    "terms": [
     "selection"
    ]
   },
   "play.loop": {
    "title": "Repeat",
    "what": "When on, the block or selection plays round and round until you stop it.",
    "units": "`rows`: \"Each pass lasts {time}.\"",
    "terms": [
     "block",
     "loop"
    ]
   },
   "tempo.tap": {
    "title": "Tap tempo",
    "what": "Tap here in time with the speed you want. After four taps {app} sets the tempo you tapped.",
    "units": "`tempo`: \"You tapped {n} bpm.\"",
    "terms": [
     "tap tempo",
     "tempo",
     "bpm",
     "speed",
     "frame"
    ]
   },
   "edit.transpose.up": {
    "title": "Move up",
    "what": "Moves the selected notes one note higher. Hold Shift for an octave. With scale lock on, notes stay in the key.",
    "units": "\"Highest note the chip can play here: {note}.\"",
    "terms": [
     "transpose",
     "octave",
     "scale lock"
    ]
   },
   "edit.transpose.down": {
    "title": "Move down",
    "what": "Moves the selected notes one note lower. Hold Shift for an octave.",
    "units": "\"Lowest note the chip can play here: {note}.\"",
    "terms": [
     "transpose",
     "octave"
    ]
   },
   "edit.transpose.report": {
    "title": "{n} notes out of range",
    "what": "These notes went higher or lower than the chip can play and were left where they were. Click to see them.",
    "units": "",
    "terms": [
     "range"
    ]
   },
   "edit.tidy": {
    "title": "Tidy timing",
    "what": "Moves the selected notes onto the grid so they sound in time.",
    "units": "`rows`: \"Grid: every {time}.\"",
    "terms": [
     "tidy timing",
     "grid",
     "beat"
    ]
   },
   "edit.tidy.amount": {
    "title": "How much · {Fully/Half-way}",
    "what": "Fully puts every note exactly on the grid. Half-way keeps some of your own feel.",
    "units": "",
    "terms": [
     "tidy timing"
    ]
   },
   "edit.tidy.grid": {
    "title": "Grid · {Beat/Half beat/Quarter beat}",
    "what": "The spacing notes are moved to.",
    "units": "`rows`: \"{name} = {time}.\"",
    "terms": [
     "beat",
     "grid"
    ]
   },
   "simple.record.keep-timing": {
    "title": "Keep my timing",
    "what": "When off, recorded notes are tidied onto the grid for you. Switch on to keep them exactly as played.",
    "units": "",
    "terms": [
     "tidy timing"
    ]
   },
   "restore.offer": {
    "title": "Restore your work",
    "what": "{app} closed before this song was saved. Restore it to carry on where you left off.",
    "units": "\"{song}, last changed {time ago}.\"",
    "terms": [
     "autosave"
    ]
   },
   "restore.older": {
    "title": "Older copies",
    "what": "Earlier automatic copies of this song, newest first.",
    "units": "",
    "terms": [
     "autosave"
    ]
   },
   "restore.discard": {
    "title": "Don't restore",
    "what": "Opens {app} without the unsaved song. The copy is kept until a newer one replaces it.",
    "units": "",
    "terms": []
   },
   "share.onto.title": {
    "title": "Get it onto your Spectrum",
    "what": "Steps for getting the saved file from this computer to the machine you chose.",
    "units": "",
    "terms": []
   },
   "share.onto.sd": {
    "title": "With an SD card",
    "what": "1. Save the file. 2. Copy it to the SD card. 3. Put the card in the Spectrum's SD add-on and switch on. 4. Choose the file from the list on screen. It loads and plays by itself.",
    "units": "",
    "terms": [
     "SD card",
     "DivMMC",
     ".tap"
    ]
   },
   "share.onto.emulator": {
    "title": "In an emulator",
    "what": "1. Save the file. 2. Open your Spectrum emulator and set it to a 128K machine. 3. Open the file from the emulator's File menu. It loads and plays by itself.",
    "units": "",
    "terms": [
     "emulator",
     "128K",
     ".tap"
    ]
   },
   "share.onto.next": {
    "title": "On a Spectrum Next (from v2)",
    "what": "1. Save the file. 2. Copy it to the Next's SD card. 3. Choose it in the Next's file browser.",
    "units": "",
    "terms": [
     "Next",
     "SD card",
     ".nex"
    ]
   },
   "file.new": {
    "title": "New song",
    "what": "Start a new song. The one you're working on stays under \"Carry on\".",
    "units": "",
    "terms": []
   },
   "file.open": {
    "title": "Open…",
    "what": "Open a song: a project, a tracker or MIDI file, a score or a recording.",
    "units": "",
    "terms": []
   },
   "file.recent": {
    "title": "Open recent",
    "what": "Songs kept on this computer, newest first.",
    "units": "",
    "terms": []
   },
   "file.save": {
    "title": "Save",
    "what": "Save again, to the same files as last time.",
    "units": "",
    "terms": []
   },
   "file.save-as": {
    "title": "Save as…",
    "what": "Choose what to save: a project file that keeps everything, files for a Spectrum, or a sound file.",
    "units": "",
    "terms": []
   },
   "file.earlier": {
    "title": "Earlier copies…",
    "what": "Automatic copies of this song from earlier, newest first. Open one to go back to it.",
    "units": "",
    "terms": []
   },
   "file.backup": {
    "title": "Keep a backup file…",
    "what": "Choose a file that {app} rewrites as you work, for browsers that keep nothing themselves.",
    "units": "",
    "terms": []
   },
   "file.import": {
    "title": "Import…",
    "what": "Bring in a song from another program or format.",
    "units": "",
    "terms": []
   },
   "file.export": {
    "title": "Export…",
    "what": "Make a file for a Spectrum, a player or sharing.",
    "units": "",
    "terms": []
   },
   "grid.event": {
    "title": "Event marker · {value}",
    "what": "A value your game or demo can read on the frame this row plays (start + 10, with a count at start + 11), to start pictures and effects in time with the music. Two hex digits, 01 to FF. How to read it: the machine guide, section 5.",
    "units": "",
    "terms": []
   },
   "tracker.head.row-wide": {
    "title": "Envelope period, noise and event marker for the whole row",
    "what": "(screen-reader name of the row-wide head, 25 November 2026)",
    "units": "",
    "terms": []
   },
   "room.key.room": {
    "title": "Room",
    "what": "A note placed here is heard on the Spectrum as written.",
    "units": "",
    "terms": []
   },
   "room.key.trick": {
    "title": "Room by a trick",
    "what": "A note placed here is heard, by sharing a voice: in a quiet tail, in a gap, or taking turns with the drums. \"How it fits\" names the trick.",
    "units": "",
    "terms": []
   },
   "room.key.none": {
    "title": "No room",
    "what": "Three parts already use every voice here. Hover to see why and what would fit.",
    "units": "",
    "terms": []
   },
   "room.always": {
    "title": "Tune, Bass and Drums always have room",
    "what": "The Tune and the Bass each keep a voice; the drums take short turns with the chords.",
    "units": "",
    "terms": []
   },
   "room.fix.later": {
    "title": "Start {n} steps later",
    "what": "Moves the note to the nearest place with room.",
    "units": "",
    "terms": []
   },
   "room.fix.shorter": {
    "title": "Make it {n} steps shorter",
    "what": "Ends the note before the voices fill up.",
    "units": "",
    "terms": []
   },
   "room.fix.octave": {
    "title": "Use {note} · rides on the bass",
    "what": "Plays the note where it shares a voice with the bass.",
    "units": "",
    "terms": []
   },
   "room.echo.out": {
    "title": "{n} echo notes left out: no room while the drums share the chords.",
    "what": "The echo only uses room the four parts leave free.",
    "units": "",
    "terms": []
   },
   "sounds.make.new": {
    "title": "New from scratch",
    "what": "Start from a plain tone and shape it.",
    "units": "",
    "terms": []
   },
   "sounds.make.copy": {
    "title": "Copy a sound",
    "what": "Copy a note or a drum hit from a recording or the microphone.",
    "units": "",
    "terms": []
   },
   "sounds.make.describe": {
    "title": "Describe it",
    "what": "Change the sound with words: brighter, softer, longer and so on. Each press plays it.",
    "units": "",
    "terms": []
   },
   "sounds.make.blend": {
    "title": "Blend two",
    "what": "Mix two sounds you already have, from one to the other.",
    "units": "",
    "terms": []
   },
   "sounds.copy.open": {
    "title": "Open a recording",
    "what": "A sound file on your computer: WAV, MP3 or OGG.",
    "units": "",
    "terms": []
   },
   "sounds.copy.record": {
    "title": "Record",
    "what": "Records from your microphone.",
    "units": "",
    "terms": []
   },
   "sounds.copy.take": {
    "title": "Take from the recording",
    "what": "Choose what to copy: everything, only the drums, only the tune, or the note you picked as it goes on.",
    "units": "",
    "terms": []
   },
   "sounds.copy.take.tune": {
    "title": "The tune",
    "what": "Follows the loudest tune in a mix.",
    "units": "",
    "terms": []
   },
   "sounds.copy.take.drums": {
    "title": "The drums",
    "what": "Picks out the drum hits in a mix.",
    "units": "",
    "terms": []
   },
   "sounds.copy.take.follow": {
    "title": "Follow this note",
    "what": "Follows the note you clicked through the recording.",
    "units": "",
    "terms": []
   },
   "sounds.copy.step1": {
    "title": "Click a note or hit to copy · drag its edges to trim",
    "what": "Pick the note or hit you want, then drag either edge to keep just the part you want.",
    "units": "",
    "terms": []
   },
   "sounds.copy.step1.touch": {
    "title": "Tap a note or hit to copy · drag its edges to trim",
    "what": "Pick the note or hit you want, then drag either edge to keep just the part you want.",
    "units": "",
    "terms": []
   },
   "sounds.copy.step1.phone": {
    "title": "Tap a note or hit · drag the edges",
    "what": "Pick the note or hit you want, then drag either edge to keep just the part you want.",
    "units": "",
    "terms": []
   },
   "sounds.copy.step2": {
    "title": "Listen to both",
    "what": "Play the recording, then the chip's copy, to hear how close they are.",
    "units": "",
    "terms": []
   },
   "sounds.copy.recording": {
    "title": "The recording",
    "what": "Plays the part of the recording you picked.",
    "units": "",
    "terms": []
   },
   "sounds.copy.ours": {
    "title": "Ours, on the chip",
    "what": "Plays the chip's copy, exactly as it will sound in the app, in your files and on the Spectrum.",
    "units": "",
    "terms": []
   },
   "sounds.copy.close": {
    "title": "How close",
    "what": "How near the chip's copy sounds to the recording, by ear-weighted comparison.",
    "units": "",
    "terms": []
   },
   "sounds.thicken": {
    "title": "Thicken when there is room",
    "what": "Adds a second, slightly detuned layer wherever the song leaves a voice free. Never costs a note.",
    "units": "",
    "terms": []
   },
   "tab.fretboard.delete": {
    "title": "Delete",
    "what": "Takes out the note at the cursor.",
    "units": "",
    "terms": []
   },
   "tab.fretboard.next": {
    "title": "Next",
    "what": "Moves the cursor on by the chosen length.",
    "units": "",
    "terms": []
   },
   "tab.fretboard.hide": {
    "title": "Hide",
    "what": "Hides the fretboard. The Fretboard button brings it back.",
    "units": "",
    "terms": []
   },
   "tab.fretboard.show": {
    "title": "Fretboard",
    "what": "Shows the fretboard, to enter notes by tapping a string and fret.",
    "units": "",
    "terms": []
   },
   "room.legend": {
    "title": "Where this part has room",
    "what": "Plain places are free. Dotted places fit by sharing a voice. Hatched places have no room: the other parts use all three voices there.",
    "units": "",
    "terms": []
   },
   "room.why": {
    "title": "Why there is no room",
    "what": "Names the parts using the three voices at that moment, and offers the changes that would make room.",
    "units": "",
    "terms": []
   },
   "room.fix": {
    "title": "Make room",
    "what": "Moves or shortens the note you are placing so it fits. One undo puts it back.",
    "units": "",
    "terms": []
   },
   "room.fits": {
    "title": "How it fits",
    "what": "Says which trick lets this note be heard, and which chord notes another part is already playing.",
    "units": "",
    "terms": []
   },
   "drums.row.swap": {
    "title": "{drum}",
    "what": "Choose another drum for this row, from any kit. The rhythm stays.",
    "units": "",
    "terms": []
   },
   "drums.row.other": {
    "title": "Another drum…",
    "what": "Any drum from any kit, not only this kind.",
    "units": "",
    "terms": []
   },
   "drums.custom": {
    "title": "Custom kit",
    "what": "Your own mix of drums.",
    "units": "",
    "terms": []
   },
   "drums.keep-kit": {
    "title": "Keep this kit",
    "what": "Saves this mix in My sounds, so Change kit offers it.",
    "units": "",
    "terms": []
   },
   "simple.adjusted-choice": {
    "title": "{n} notes need your choice so they can be heard",
    "what": "Something you changed took the room these notes need, and no safe fix was left. Click to choose one.",
    "units": "",
    "terms": []
   },
   "fixes.hear": {
    "title": "Hear it",
    "what": "Plays this bar with the change, then as you wrote it.",
    "units": "",
    "terms": []
   },
   "fixes.show": {
    "title": "Show me",
    "what": "Shows this note on the piano roll.",
    "units": "",
    "terms": []
   },
   "fixes.undo": {
    "title": "Undo",
    "what": "Puts your note back as you wrote it, and tries another way to fit it.",
    "units": "",
    "terms": []
   },
   "chord.split": {
    "title": "Split",
    "what": "Split this bar: two chords, half a bar each.",
    "units": "",
    "terms": []
   },
   "chord.join": {
    "title": "Join",
    "what": "Join: one chord for the whole bar. Keeps the first half's chord.",
    "units": "",
    "terms": []
   },
   "settings.default-files": {
    "title": "Files to export",
    "what": "The files ticked when you open the Export dialog, for each machine.",
    "units": "",
    "terms": []
   },
   "settings.made-for": {
    "title": "Made for · Spectrum 128K / Pentagon",
    "what": "The machine new songs are made for. Each song keeps its own.",
    "units": "",
    "terms": []
   },
   "settings.ask-where": {
    "title": "Ask where to save · Once per export / Every file",
    "what": "Once per export: choose a folder once and every file goes there, where the browser allows it. Every file: a save box opens for each file, so you can name and place each one.",
    "units": "",
    "terms": []
   },
   "machine.keep-frames": {
    "title": "Keep the frames",
    "what": "Plays the same frames as in {app}, so the song runs {p}% {faster/slower} on this machine.",
    "units": "",
    "terms": []
   },
   "edit.undo": {
    "title": "Undo",
    "what": "Takes back your last change. Press again to go further back.",
    "units": "",
    "terms": []
   },
   "edit.redo": {
    "title": "Redo",
    "what": "Puts back a change you took back.",
    "units": "",
    "terms": []
   },
   "edit.cut": {
    "title": "Cut",
    "what": "Copies what is chosen and clears it.",
    "units": "",
    "terms": []
   },
   "edit.copy": {
    "title": "Copy",
    "what": "Copies what is chosen, ready to paste.",
    "units": "",
    "terms": []
   },
   "edit.paste": {
    "title": "Paste",
    "what": "Puts what you copied at the cursor, over what is there.",
    "units": "",
    "terms": []
   },
   "edit.paste-merge": {
    "title": "Paste and merge",
    "what": "Puts what you copied at the cursor, filling only the empty cells.",
    "units": "",
    "terms": []
   },
   "edit.select-all": {
    "title": "Choose all",
    "what": "Chooses everything in the pattern on screen.",
    "units": "",
    "terms": []
   },
   "edit.clear": {
    "title": "{label}",
    "what": "Empties what is chosen.",
    "units": "",
    "terms": []
   },
   "file.settings": {
    "title": "Settings…",
    "what": "Exports, saving, look and keys.",
    "units": "",
    "terms": []
   },
   "view.simple": {
    "title": "Simple view",
    "what": "The beginner's view: four stages and plain words. Same song.",
    "units": "",
    "terms": []
   },
   "view.pro": {
    "title": "Pro view",
    "what": "The full editor: tracker, effects and every setting. Same song.",
    "units": "",
    "terms": []
   },
   "view.display": {
    "title": "Tracker, Piano roll, Notation, Split or Tab",
    "what": "How the song is shown: as a tracker grid, a piano roll, written music, or two at once.",
    "units": "",
    "terms": []
   },
   "view.project": {
    "title": "Project panel",
    "what": "Shows or hides the list of the song order, sounds and arpeggios on the left.",
    "units": "",
    "terms": []
   },
   "view.mixer": {
    "title": "Mixer",
    "what": "Shows or hides the channel strips at the bottom.",
    "units": "",
    "terms": []
   },
   "view.theme": {
    "title": "Theme",
    "what": "The app's colours.",
    "units": "",
    "terms": []
   },
   "view.note-names": {
    "title": "Show note names as",
    "what": "C-4 is the tracker way of writing a note, C4 the usual music way.",
    "units": "",
    "terms": []
   },
   "view.radix": {
    "title": "Numbers in",
    "what": "Rows and values in hex (00 to FF) or in ordinary numbers.",
    "units": "",
    "terms": []
   },
   "play.play": {
    "title": "Play",
    "what": "Plays the song from the start of the pattern on screen.",
    "units": "",
    "terms": []
   },
   "play.stop": {
    "title": "Stop",
    "what": "Stops playing. The cursor stays where it is.",
    "units": "",
    "terms": []
   },
   "pattern.new": {
    "title": "{label}",
    "what": "Adds an empty pattern after this one in the song order.",
    "units": "",
    "terms": []
   },
   "pattern.copy": {
    "title": "{label}",
    "what": "Adds a copy of this pattern after it, to change without touching the first.",
    "units": "",
    "terms": []
   },
   "pattern.rename": {
    "title": "Rename…",
    "what": "Gives the pattern a name to find it by.",
    "units": "",
    "terms": []
   },
   "pattern.insert-row": {
    "title": "Insert a row",
    "what": "Adds an empty row at the cursor and pushes the rows below down.",
    "units": "",
    "terms": []
   },
   "pattern.delete-row": {
    "title": "Delete a row",
    "what": "Removes the row above the cursor and pulls the rows below up.",
    "units": "",
    "terms": []
   },
   "pattern.length": {
    "title": "Pattern length…",
    "what": "How many rows the pattern has.",
    "units": "",
    "terms": []
   },
   "pattern.double": {
    "title": "Double the pattern",
    "what": "Makes the pattern twice as long: an empty row after every row, so it plays at half the pace. Halve the speed to keep the old pace.",
    "units": "",
    "terms": []
   },
   "pattern.halve": {
    "title": "Halve the pattern",
    "what": "Makes the pattern half as long, keeping every other row. Notes on the rows dropped are listed first.",
    "units": "",
    "terms": []
   },
   "pattern.next": {
    "title": "{label}",
    "what": "Goes to the next pattern in the song order.",
    "units": "",
    "terms": []
   },
   "pattern.prev": {
    "title": "{label}",
    "what": "Goes to the previous pattern in the song order.",
    "units": "",
    "terms": []
   },
   "octave.up": {
    "title": "Octave up",
    "what": "Notes you type go one octave higher.",
    "units": "",
    "terms": []
   },
   "octave.down": {
    "title": "Octave down",
    "what": "Notes you type go one octave lower.",
    "units": "",
    "terms": []
   },
   "help.lesson": {
    "title": "Your first tune",
    "what": "The short first lesson: a tune in five minutes.",
    "units": "",
    "terms": []
   },
   "help.tips": {
    "title": "Tips again",
    "what": "Shows the first-run tips again.",
    "units": "",
    "terms": []
   },
   "help.keys": {
    "title": "Keys",
    "what": "Every key the app uses, on one page.",
    "units": "",
    "terms": []
   },
   "help.glossary": {
    "title": "Glossary",
    "what": "What the words in the app mean.",
    "units": "",
    "terms": []
   },
   "tools.room-map": {
    "title": "Room map",
    "what": "Shows which notes the chip has room for, bar by bar, on the Chords part in Simple's Write stage.",
    "units": "",
    "terms": []
   },
   "tab.chords.play-as": {
    "title": "Chords play as",
    "what": "How this part's chords sound on the chip: strummed through their notes, or as a power chord of root and fifth.",
    "units": "",
    "terms": []
   },
   "tab.chords.count": {
    "title": "{n} of {max} chord shapes",
    "what": "Each different chord uses one shape, and a song can hold {max}. The same chord again costs nothing.",
    "units": "",
    "terms": []
   },
   "tab.chords.as-power": {
    "title": "Play the chords of this part as power chords",
    "what": "Power chords share one shape, so they make room for more chords.",
    "units": "",
    "terms": []
   },
   "tab.chords.strum-speed": {
    "title": "Strum speed · {n} frames a note",
    "what": "How fast a strum runs through its notes.",
    "units": "",
    "terms": []
   },
   "sound.view.simple": {
    "title": "Simple",
    "what": "Six sliders shape the sound for you: loudness, soft start, fade, hiss, wobble and length.",
    "units": "",
    "terms": []
   },
   "sound.view.draw": {
    "title": "Draw",
    "what": "Draw the sound frame by frame on its lanes: volume, pitch, hiss and mix.",
    "units": "",
    "terms": []
   },
   "sound.view.advanced": {
    "title": "Advanced",
    "what": "Every line of the sound as a table, with every value.",
    "units": "",
    "terms": []
   },
   "studio.speed": {
    "title": "Speed",
    "what": "How many frames each step of the lanes covers on screen. It changes the view, not the sound.",
    "units": "",
    "terms": []
   },
   "studio.env.off": {
    "title": "{label}",
    "what": "Click the chosen shape again to turn the buzz off for this instrument.",
    "units": "",
    "terms": []
   },
   "studio.env.period": {
    "title": "Buzz pitch",
    "what": "How fast the buzz runs when it does not follow the note. Lower is higher.",
    "units": "",
    "terms": []
   },
   "start.tab.go": {
    "title": "Start a tab song",
    "what": "A new song with guitar tab, bass tab and a drum kit, open in Tab.",
    "units": "",
    "terms": []
   },
   "tab.dur.whole": {
    "title": "{label}",
    "what": "The length of the next note you type, and how far the cursor moves.",
    "units": "",
    "terms": []
   },
   "tab.dur.half": {
    "title": "{label}",
    "what": "The length of the next note you type, and how far the cursor moves.",
    "units": "",
    "terms": []
   },
   "tab.dur.quarter": {
    "title": "{label}",
    "what": "The length of the next note you type, and how far the cursor moves.",
    "units": "",
    "terms": []
   },
   "tab.dur.eighth": {
    "title": "{label}",
    "what": "The length of the next note you type, and how far the cursor moves.",
    "units": "",
    "terms": []
   },
   "tab.dur.sixteenth": {
    "title": "{label}",
    "what": "The length of the next note you type, and how far the cursor moves.",
    "units": "",
    "terms": []
   },
   "tab.sound": {
    "title": "Sound",
    "what": "The guitar or bass sound this part plays.",
    "units": "",
    "terms": []
   },
   "tab.text.columns": {
    "title": "How many columns make one beat?",
    "what": "Text tab has no note lengths: tell {app} how many dash columns make one beat. The guess comes from the bar lines.",
    "units": "",
    "terms": []
   },
   "tab.text.copy": {
    "title": "Copy as text tab",
    "what": "Puts this staff on the clipboard as plain text tab, to paste into a forum or a message.",
    "units": "",
    "terms": []
   },
   "sounds.make.draw": {
    "title": "Draw a wave",
    "what": "Draw the shape of a sound and hear the chip's closest copy of it.",
    "units": "",
    "terms": []
   },
   "draw.start.square": {
    "title": "Square",
    "what": "Start from a square wave: the chip's plain tone.",
    "units": "",
    "terms": []
   },
   "draw.start.sawtooth": {
    "title": "Sawtooth",
    "what": "Start from a sawtooth, drawn the way the chip's buzz plays it: a curved, stepped ramp.",
    "units": "",
    "terms": []
   },
   "draw.start.triangle": {
    "title": "Triangle",
    "what": "Start from a triangle, drawn the way the chip's buzz plays it: curved and stepped.",
    "units": "",
    "terms": []
   },
   "draw.tool.freehand": {
    "title": "Freehand",
    "what": "Drag to draw the wave as you go.",
    "units": "",
    "terms": []
   },
   "draw.tool.line": {
    "title": "Line",
    "what": "Drag from one point to another to draw a straight line.",
    "units": "",
    "terms": []
   },
   "draw.tool.blocks": {
    "title": "Blocks",
    "what": "Fill in blocks on a grid of the chip's 16 volume levels. Click a column to set its height.",
    "units": "",
    "terms": []
   },
   "draw.across": {
    "title": "Blocks across",
    "what": "How many blocks make one cycle. More blocks, finer detail.",
    "units": "",
    "terms": []
   },
   "draw.box": {
    "title": "One cycle of the wave. Draw in it.",
    "what": "Draw, then let go: the wave settles into the nearest shape the chip can play, and that is what you hear. The faint line is what you drew.",
    "units": "",
    "terms": []
   },
   "draw.note": {
    "title": "Note",
    "what": "The note both sounds play at. Low notes copy the buzz most closely.",
    "units": "",
    "terms": []
   },
   "draw.hear.chip": {
    "title": "Play",
    "what": "Plays the wave on a loop, as the 128K plays it.",
    "units": "",
    "terms": []
   },
   "draw.undo": {
    "title": "Undo",
    "what": "Takes back your last stroke.",
    "units": "",
    "terms": []
   },
   "draw.close": {
    "title": "How close: {n}%",
    "what": "How near the chip got to what you drew.",
    "units": "",
    "terms": []
   },
   "draw.uses": {
    "title": "{way} · {cost}",
    "what": "The way the chip plays it, and what that takes from the rest of the song.",
    "units": "",
    "terms": []
   },
   "draw.other": {
    "title": "{way} · {n}%",
    "what": "Another way the chip could play it. Click to hear it and use it instead.",
    "units": "",
    "terms": []
   },
   "draw.use": {
    "title": "Use it for this instrument",
    "what": "Makes this instrument play the chip's way shown.",
    "units": "",
    "terms": []
   },
   "draw.keep": {
    "title": "Keep in My sounds",
    "what": "Saves the chip's copy to My sounds, ready to use in any part.",
    "units": "",
    "terms": []
   },
   "tab.text.bring": {
    "title": "Bring it in",
    "what": "Puts the tab into the song at the cursor. One undo takes it out again.",
    "units": "",
    "terms": []
   },
   "studio.env.chosen": {
    "title": "{name}",
    "what": "The name of the chosen buzz shape. Each picture's name shows when you point at it.",
    "units": "",
    "terms": []
   },
   "transport.compact": {
    "title": "Speed {speed}, Octave {octave}, Step {step}",
    "what": "Speed, octave and step, folded together to fit. Click to change any of them.",
    "units": "",
    "terms": []
   },
   "buzz.out-of-tune-lite": {
    "title": "Notes this high play without the buzz, so they stay in tune.",
    "what": "The buzz can only be tuned in whole steps, so high buzz notes would sound out of tune; those notes use the sound's plain version.",
    "units": "",
    "terms": []
   },
   "copysong.drums-add": {
    "title": "Add drums anyway",
    "what": "Brings back the drum hits that were kept as notes.",
    "units": "",
    "terms": []
   },
   "lane.mute": {
    "title": "M",
    "what": "Mute this part while you listen. Exports always play every part.",
    "units": "",
    "terms": []
   },
   "lane.solo": {
    "title": "S",
    "what": "Hear only this part (and any others on solo). Exports always play every part.",
    "units": "",
    "terms": []
   },
   "lane.give-room": {
    "title": "Give its room to others",
    "what": "While a part is muted, let the other parts use its room. Off: everything else sounds exactly as it will export.",
    "units": "",
    "terms": []
   },
   "lane.name": {
    "title": "{part}",
    "what": "Choose this part: its ways to make room show on the right, and Write edits it.",
    "units": "",
    "terms": []
   },
   "start.copysong.go": {
    "title": "Choose a recording...",
    "what": "Pick a recording on this computer. Nothing is uploaded.",
    "units": "",
    "terms": []
   },
   "copysong.dialog.strip": {
    "title": "{label}",
    "what": "The whole recording is chosen at first. Drag the handles to copy only part of it.",
    "units": "",
    "terms": []
   },
   "copysong.dialog.play": {
    "title": "Play",
    "what": "Hear the part you have chosen.",
    "units": "",
    "terms": []
   },
   "copysong.dialog.part": {
    "title": "{part}",
    "what": "Turn a part off to leave it empty in the song.",
    "units": "",
    "terms": []
   },
   "copysong.dialog.made-for": {
    "title": "Made for",
    "what": "The machine the song is made to play on. You can change it later.",
    "units": "",
    "terms": []
   },
   "copysong.dialog.make": {
    "title": "Make the song",
    "what": "Listens to the part you chose and writes it as a new song. The song you were on stays under Carry on.",
    "units": "",
    "terms": []
   },
   "copysong.dialog.cancel": {
    "title": "Cancel",
    "what": "Close without making a song.",
    "units": "",
    "terms": []
   },
   "copysong.dialog.stop": {
    "title": "Stop",
    "what": "Stop copying. Your song is as it was.",
    "units": "",
    "terms": []
   },
   "copysong.dialog.report": {
    "title": "{label}",
    "what": "What {app} heard, and what it changed so the song fits the chip.",
    "units": "",
    "terms": []
   },
   "copysong.dialog.listen-both": {
    "title": "Listen to both",
    "what": "Plays up to 20 seconds of the recording, then the same part of the song, to hear how close they are.",
    "units": "",
    "terms": []
   },
   "copysong.dialog.undo": {
    "title": "Undo",
    "what": "Go back to the song you had before. The copied song is dropped.",
    "units": "",
    "terms": []
   },
   "copysong.dialog.ok": {
    "title": "OK",
    "what": "Keep the copied song. Save it to keep it for next time.",
    "units": "",
    "terms": []
   },
   "copysong.dialog.figures.close": {
    "title": "How close: {percent}%",
    "what": "How alike the recording and the song sound, from 0 to 100.",
    "units": "",
    "terms": []
   },
   "file.print": {
    "title": "Print score... (Ctrl+P)",
    "what": "Prints the song as written music, or saves it as a PDF from the print window.",
    "units": "",
    "terms": [
     "notation",
     "staff"
    ]
   },
   "file.print.off": {
    "title": "(reason when switched off)",
    "what": "Nothing to print yet: add some notes first.",
    "units": "",
    "terms": []
   },
   "print.status.preparing": {
    "title": "(status line)",
    "what": "Getting the score ready to print...",
    "units": "",
    "terms": []
   },
   "print.header.untitled": {
    "title": "(first page header)",
    "what": "Untitled song",
    "units": "",
    "terms": []
   },
   "print.header.by": {
    "title": "(first page header)",
    "what": "by {author}",
    "units": "",
    "terms": []
   },
   "mysounds.favourite": {
    "title": "Favourite",
    "what": "Puts this sound at the top of My sounds. Works on built-in sounds too.",
    "units": "",
    "terms": []
   },
   "mysounds.import": {
    "title": "Import sounds…",
    "what": "Opens songs (PT3, STC, MOD or a {app} project) or sound files, and lists every sound in them to keep.",
    "units": "",
    "terms": []
   },
   "mysounds.save.all": {
    "title": "Save a copy of all my sounds…",
    "what": "Saves every sound in My sounds as one file. Keep it somewhere safe: it is your backup.",
    "units": "",
    "terms": []
   },
   "mysounds.save.vortex": {
    "title": "Save as Vortex Tracker text…",
    "what": "Saves the sound as a sample and an ornament in Vortex Tracker's text form.",
    "units": "",
    "terms": []
   },
   "mysounds.rename": {
    "title": "Rename",
    "what": "Gives this sound a new name. Only the name changes.",
    "units": "",
    "terms": []
   },
   "mysounds.remove": {
    "title": "Remove",
    "what": "Takes this sound out of My sounds. Songs that use it keep their own copy.",
    "units": "",
    "terms": []
   },
   "mysounds.save.one": {
    "title": "Save this sound…",
    "what": "Saves this sound as a file you can keep or share.",
    "units": "",
    "terms": []
   },
   "mysounds.category.change": {
    "title": "Change category",
    "what": "Moves this sound to another kind. Yours stays as you set it.",
    "units": "",
    "terms": []
   },
   "mysounds.example": {
    "title": "Hear an example",
    "what": "Plays a short tune written for this kind of sound, so you hear it doing its job.",
    "units": "",
    "terms": []
   },
   "mysounds.play": {
    "title": "Play it",
    "what": "Opens a small keyboard with this sound on it. Nothing goes into your song.",
    "units": "",
    "terms": []
   },
   "audio.resume": {
    "title": "audio.resume",
    "what": "Turns the sound back on after the browser paused it. Nothing in your song changes.",
    "units": "",
    "terms": []
   },
   "make.start": {
    "title": "Start from",
    "what": "Pick a sound to begin with. You hear it straight away, and nothing reaches your song until you press Use it.",
    "units": "",
    "terms": []
   },
   "make.start.plain": {
    "title": "Plain tone",
    "what": "A steady, clean note. A blank page to shape any way you like.",
    "units": "",
    "terms": []
   },
   "make.start.buzz-bass": {
    "title": "Buzz bass",
    "what": "The growly Spectrum bass made with the hardware envelope.",
    "units": "",
    "terms": []
   },
   "make.start.kick": {
    "title": "Kick",
    "what": "A low thud: a fast drop in pitch with a burst of noise.",
    "units": "",
    "terms": []
   },
   "make.start.snare": {
    "title": "Snare",
    "what": "A sharp crack made from noise and a short tone.",
    "units": "",
    "terms": []
   },
   "make.start.hat": {
    "title": "Hat",
    "what": "A short, bright tick of noise, like a closed hi-hat.",
    "units": "",
    "terms": []
   },
   "make.start.tom": {
    "title": "Tom",
    "what": "A round drum hit: a tone that falls in pitch, with a little noise.",
    "units": "",
    "terms": []
   },
   "make.start.clap": {
    "title": "Clap",
    "what": "A few fast bursts of noise, like a hand clap.",
    "units": "",
    "terms": []
   },
   "sound.preset.hat": {
    "title": "Hat",
    "what": "A short, bright tick of noise, like a closed hi-hat.",
    "units": "",
    "terms": [
     "hat",
     "noise"
    ]
   },
   "sound.preset.tom": {
    "title": "Tom",
    "what": "A round drum hit: a tone that falls in pitch, with a little noise.",
    "units": "",
    "terms": [
     "tom",
     "tone",
     "noise"
    ]
   },
   "sound.preset.clap": {
    "title": "Clap",
    "what": "A few fast bursts of noise, like a hand clap.",
    "units": "",
    "terms": [
     "clap",
     "noise"
    ]
   },
   "convert.tab.report": {
    "title": "Import report",
    "what": "What the import kept, changed and left out of the file you brought in.",
    "units": "",
    "terms": []
   },
   "convert.tab.chip": {
    "title": "Chip",
    "what": "Hear the song on the AY or the YM chip, and at the 128K's or the Pentagon's clock, before you switch.",
    "units": "",
    "terms": []
   },
   "convert.tab.samples": {
    "title": "Samples",
    "what": "Each Amiga sample in the file beside the chip sound it became. Swap any of them for a library sound or one of yours.",
    "units": "",
    "terms": []
   },
   "convert.chip.retune": {
    "title": "Keep the notes in tune",
    "what": "On: the notes are moved so the song keeps its pitch on the new clock. Off: everything plays higher or lower by the same amount.",
    "units": "",
    "terms": []
   },
   "convert.samples.closest": {
    "title": "Closest",
    "what": "Library sounds of the same kind as this sample: pitched sounds for a pitched sample, kit drums for a drum hit.",
    "units": "",
    "terms": []
   },
   "sound.view.lanes": {
    "title": "Lanes",
    "what": "Build the sound from six lanes, each with its own length and loop. Short lanes of different lengths make a long, changing sound.",
    "units": "",
    "terms": []
   },
   "moves.list": {
    "title": "Moves",
    "what": "Curves to bend a note or the buzz over time. Use one with the C or D effect in the grid.",
    "units": "",
    "terms": []
   },
   "lanes.text": {
    "title": "{lane} as text",
    "what": "Type the steps with spaces between them. Put / before the step the lane loops back to; leave it out and the lane holds its last step.",
    "units": "",
    "terms": []
   },
   "songs.title": {
    "title": "Songs in this project",
    "what": "Every song in this project, in order. They all play with the same sounds, so a change to one sound is heard in each of them.",
    "units": "",
    "terms": []
   },
   "songs.back": {
    "title": "Back to the song",
    "what": "Goes back to the song you were working on, where you left it.",
    "units": "",
    "terms": []
   },
   "songs.add": {
    "title": "Add a song",
    "what": "Adds a new empty song at the end of the list. It uses the same sounds as the others.",
    "units": "",
    "terms": []
   },
   "songs.copy-open": {
    "title": "Copy this song",
    "what": "Adds a copy of the open song under it, with the same notes, tempo and key, to change into something new.",
    "units": "",
    "terms": []
   },
   "songs.open-now": {
    "title": "Open now",
    "what": "This is the song you are working on.",
    "units": "",
    "terms": []
   },
   "songs.first": {
    "title": "Plays first",
    "what": "This song is first in the list. Drag another song to the top to put it first.",
    "units": "",
    "terms": []
   },
   "songs.meta": {
    "title": "{name}",
    "what": "How long the song is and how it is set: {len} at {bpm} beats a minute. Pro: speed {speed}, and the position it loops back to.",
    "units": "`duration`; `tempo`; Pro also `speed`",
    "terms": [
     "tempo",
     "speed",
     "position",
     "loop"
    ]
   },
   "songs.play": {
    "title": "Play from here",
    "what": "Plays this song from its start without opening it. Press Stop to end it.",
    "units": "",
    "terms": []
   },
   "songs.open": {
    "title": "Open",
    "what": "Opens this song to work on it. The song you had open is kept as it is.",
    "units": "",
    "terms": []
   },
   "songs.more": {
    "title": "More for this song",
    "what": "Opens this song's menu: rename it, move it, copy it or delete it.",
    "units": "",
    "terms": []
   },
   "songs.menu.up": {
    "title": "Move up",
    "what": "Moves the song one place up the list. Its notes and sounds stay the same.",
    "units": "",
    "terms": []
   },
   "songs.menu.down": {
    "title": "Move down",
    "what": "Moves the song one place down the list. Its notes and sounds stay the same.",
    "units": "",
    "terms": []
   },
   "songs.shared-title": {
    "title": "Shared by every song",
    "what": "The sounds every song in this project plays with. Change one here or in any song and every song hears it. Pro: also the chip, clock, tuning, ornaments, kits and the planner's switches.",
    "units": "",
    "terms": [
     "instrument",
     "ornament",
     "clock"
    ]
   },
   "songs.shared-open": {
    "title": "What every song shares",
    "what": "Shows the sounds and settings every song in this project shares, and what each song keeps for itself.",
    "units": "",
    "terms": []
   },
   "songs.set-title": {
    "title": "For a game",
    "what": "Makes one file a game can load: every song in this project and one player to play them. The game picks which song plays.",
    "units": "",
    "terms": [
     "player"
    ]
   },
   "songs.set-title-pro": {
    "title": "Song set",
    "what": "One player and every song in one file. The game starts a song by its number, 00 to {last}, and each song plays with its own tempo and loop.",
    "units": "",
    "terms": [
     "player",
     "song set"
    ]
   },
   "songs.set-button": {
    "title": "Share all the songs...",
    "what": "Opens Share with every song of this project in one file for a game.",
    "units": "`size`",
    "terms": []
   },
   "songs.set-button-pro": {
    "title": "Export song set...",
    "what": "Opens Export with every song in one file and one player.",
    "units": "`size`; `playerTime`",
    "terms": [
     "player time"
    ]
   },
   "sfx.list": {
    "title": "Sound effects",
    "what": "Short sounds a game plays over the music: jumps, coins, shots. Every song in this project can use them. Pro: the game starts one by its number.",
    "units": "",
    "terms": [
     "sound effect"
    ]
   },
   "sfx.add": {
    "title": "Add an effect",
    "what": "Adds a new sound effect to the list and plays it.",
    "units": "",
    "terms": []
   },
   "sfx.kinds": {
    "title": "Start from a kind",
    "what": "Each button makes a new effect of that kind in the chosen effect and plays it. Undo takes you back.",
    "units": "",
    "terms": []
   },
   "sfx.kind.jump": {
    "title": "Jump",
    "what": "A short note that slides up.",
    "units": "",
    "terms": []
   },
   "sfx.kind.coin": {
    "title": "Coin",
    "what": "Two quick bright notes, the second higher.",
    "units": "",
    "terms": []
   },
   "sfx.kind.shot": {
    "title": "Shot",
    "what": "A note with hiss that drops fast and fades.",
    "units": "",
    "terms": [
     "noise"
    ]
   },
   "sfx.kind.explosion": {
    "title": "Explosion",
    "what": "A long, rough hiss that rumbles away.",
    "units": "",
    "terms": [
     "noise"
    ]
   },
   "sfx.kind.powerup": {
    "title": "Power-up",
    "what": "Notes that climb quickly, for picking up something good.",
    "units": "",
    "terms": []
   },
   "sfx.kind.hit": {
    "title": "Hit",
    "what": "A short thump with a little hiss.",
    "units": "",
    "terms": [
     "noise"
    ]
   },
   "sfx.draw": {
    "title": "Draw",
    "what": "Drag across a lane to draw it. Shift+drag draws a straight line. Every change plays.",
    "units": "",
    "terms": []
   },
   "sfx.type": {
    "title": "Type",
    "what": "Shows each step's value to type. Simple: the loudness, the note and the hiss. Pro: volume 0 to F, tone period and noise period in hex.",
    "units": "",
    "terms": [
     "period"
    ]
   },
   "sfx.hear": {
    "title": "Hear it",
    "what": "Plays the effect once. Pro: on the channel chosen beside it.",
    "units": "`frames`",
    "terms": []
   },
   "sfx.hear-on": {
    "title": "Hear it on",
    "what": "The chip channel the effect is played on when you press Hear it.",
    "units": "",
    "terms": [
     "channel"
    ]
   },
   "sfx.lane.loudness": {
    "title": "Loudness",
    "what": "How loud each step is. Taller is louder. Pro: Volume, 0 to F.",
    "units": "`volume`",
    "terms": [
     "volume"
    ]
   },
   "sfx.lane.pitch": {
    "title": "Pitch",
    "what": "The note each step plays, from {from} to {to}. Pro: Tone, the period of each step.",
    "units": "`tonePeriod`",
    "terms": [
     "tone period"
    ]
   },
   "sfx.lane.hiss": {
    "title": "Hiss",
    "what": "How rough the hiss is at each step. Taller is rougher and lower. Pro: Noise, period 00 to 1F.",
    "units": "`noisePeriod`",
    "terms": [
     "noise"
    ]
   },
   "sfx.randomise": {
    "title": "Randomise",
    "what": "Makes a new effect of the same kind and plays it. Undo takes you back.",
    "units": "",
    "terms": []
   },
   "sfx.mutate": {
    "title": "Change a little",
    "what": "Changes the effect a little and plays it, to try a near version. Undo takes you back. Pro: Mutate.",
    "units": "",
    "terms": []
   },
   "sfx.shape.note": {
    "title": "Note",
    "what": "Turns the effect's note on or off. Off leaves only the hiss. Pro: Tone.",
    "units": "",
    "terms": [
     "tone"
    ]
   },
   "sfx.shape.hiss-on": {
    "title": "Hiss",
    "what": "Turns the effect's hiss on or off. Off leaves only the note. Pro: Noise.",
    "units": "",
    "terms": [
     "noise"
    ]
   },
   "sfx.shape.length": {
    "title": "Length",
    "what": "How long the effect lasts.",
    "units": "`frames`",
    "terms": [
     "frame"
    ]
   },
   "sfx.shape.start": {
    "title": "Starts on",
    "what": "The note the effect starts on.",
    "units": "`tonePeriod`",
    "terms": []
   },
   "sfx.shape.slide": {
    "title": "Slide",
    "what": "How far the note slides by the end, up or down.",
    "units": "`semitones`",
    "terms": [
     "slide"
    ]
   },
   "sfx.shape.wobble": {
    "title": "Wobble",
    "what": "How far the note wobbles up and down while it plays.",
    "units": "`semitones`",
    "terms": [
     "vibrato"
    ]
   },
   "sfx.shape.rise": {
    "title": "Fade in",
    "what": "How long the effect takes to reach full loudness. 0 starts at full. Pro: Attack.",
    "units": "`frames`",
    "terms": [
     "attack"
    ]
   },
   "sfx.shape.hiss": {
    "title": "Hiss, start to end",
    "what": "How rough the hiss is at the start and at the end. Pro: Noise from, to.",
    "units": "`noisePeriod`",
    "terms": [
     "noise"
    ]
   },
   "sfx.shape.loud": {
    "title": "Loudness",
    "what": "How loud the effect starts, and how loud it fades to by the end. Pro: Volume from, to.",
    "units": "`volume`",
    "terms": [
     "volume"
    ]
   },
   "sfx.room-title": {
    "title": "Where it can play",
    "what": "In a game, the effect needs one of the chip's three voices while it plays. This shows, song by song, which part goes quiet for it.",
    "units": "",
    "terms": []
   },
   "sfx.room-title-pro": {
    "title": "Room for effects",
    "what": "For each song, the channel the effect takes in each bar, picked to harm the music least, and how often it changes. The game reads this to know which channel to use.",
    "units": "",
    "terms": [
     "channel"
    ]
   },
   "sfx.room-bytes": {
    "title": "Room data",
    "what": "The size of the room map the game needs, stored as runs or at two bits a frame.",
    "units": "`size`",
    "terms": []
   },
   "sfx.room.changes": {
    "title": "{n} changes",
    "what": "How many times in the song the effect's channel changes from one to another.",
    "units": "",
    "terms": []
   },
   "sfx.room.free-key": {
    "title": "free",
    "what": "A bar where the effect's voice is already silent, so no part has to go quiet.",
    "units": "",
    "terms": []
   },
   "fromnotes.title": {
    "title": "Make a sound from these",
    "what": "Turns the chosen notes into one new sound that plays them as a little tune, round and round. Your notes stay as they are.",
    "units": "",
    "terms": []
   },
   "fromnotes.lane.loud": {
    "title": "Loudness",
    "what": "How loud the new sound is at each moment, taken from the chosen notes. Pro: Volume.",
    "units": "`volume`",
    "terms": [
     "volume"
    ]
   },
   "fromnotes.lane.pitch": {
    "title": "Pitch",
    "what": "The pitch of the new sound at each moment, taken from the chosen notes. The line above marks where it loops.",
    "units": "`semitones`",
    "terms": [
     "loop"
    ]
   },
   "fromnotes.hear": {
    "title": "Hear",
    "what": "Plays the new sound round and round, as it will play in a song. Press again to stop.",
    "units": "`frames`",
    "terms": []
   },
   "fromnotes.same": {
    "title": "Same on every note",
    "what": "The sound plays these exact pitches whatever note you write. Suits drums and effects. Pro: the periods are kept as they are.",
    "units": "",
    "terms": [
     "period"
    ]
   },
   "fromnotes.follows": {
    "title": "Follows the note",
    "what": "The sound plays this little tune starting from whatever note you write, higher or lower. Pro: pitch kept as steps from the first note.",
    "units": "`semitones`",
    "terms": []
   },
   "fromnotes.name": {
    "title": "Name",
    "what": "The new sound's name, as the sounds list shows it.",
    "units": "",
    "terms": []
   },
   "fromnotes.keep": {
    "title": "Keep in My sounds",
    "what": "Also keeps the new sound in My sounds, to use in other projects.",
    "units": "",
    "terms": [
     "my sounds"
    ]
   },
   "fromnotes.make": {
    "title": "Make",
    "what": "Makes the sound and adds it to this project's sounds. Pro: as instrument {nn}. Undo takes it away.",
    "units": "",
    "terms": [
     "instrument"
    ]
   },
   "soundwav.title": {
    "title": "Save this sound as a WAV",
    "what": "Saves this sound playing one note, or a range of notes in Pro, as a sound file any music program can open.",
    "units": "",
    "terms": [
     "WAV"
    ]
   },
   "soundwav.note": {
    "title": "Note",
    "what": "The note the sound plays in the file. Every change plays it.",
    "units": "`tonePeriod`",
    "terms": []
   },
   "soundwav.one": {
    "title": "One note",
    "what": "Saves one file, the sound playing one note.",
    "units": "",
    "terms": []
   },
   "soundwav.range": {
    "title": "A range of notes",
    "what": "Saves one file for each note from the first to the last, for a sampler.",
    "units": "",
    "terms": []
   },
   "soundwav.length": {
    "title": "Length",
    "what": "How long each file is. A sound that ends sooner is cut here.",
    "units": "`frames`",
    "terms": []
   },
   "soundwav.loop-min": {
    "title": "Looping sounds, at least",
    "what": "A sound that loops never ends by itself, so its file is at least this long.",
    "units": "`frames`",
    "terms": [
     "loop"
    ]
   },
   "soundwav.machine": {
    "title": "Machine",
    "what": "The machine the sound is played on. A Pentagon's chip runs at a slightly different speed, so the same note is a little lower.",
    "units": "`clock`",
    "terms": [
     "clock"
    ]
   },
   "soundwav.hear": {
    "title": "Hear",
    "what": "Plays the sound as it will be saved: the note, the length and the machine.",
    "units": "",
    "terms": []
   },
   "soundwav.save": {
    "title": "Save",
    "what": "Saves the file, or one file for each note.",
    "units": "`size`",
    "terms": []
   },
   "playinghere.tab": {
    "title": "What is playing here",
    "what": "Everything in force at the cursor: the sound, ornament, volume, glide and buzz on each channel, and the speed, buzz and noise the whole chip shares. Play from here starts with all of it.",
    "units": "",
    "terms": []
   },
   "playinghere.which": {
    "title": "Show",
    "what": "This channel shows only the cursor's channel; Every channel shows all of them.",
    "units": "",
    "terms": []
   },
   "playinghere.shared": {
    "title": "Whole chip",
    "what": "Settings all channels share at this row: the speed, the buzz period and the noise period.",
    "units": "`speed`; `envPeriod`; `noisePeriod`",
    "terms": [
     "buzz",
     "noise"
    ]
   },
   "playinghere.go": {
    "title": "Go to row {row}",
    "what": "Moves the cursor to the row where this value was set.",
    "units": "",
    "terms": []
   },
   "pt3.export.tile-off": {
    "title": "PT3",
    "what": "This song can't be saved as a PT3 file; the list below says why. Every Spectrum file plays it exactly. Pro: PT3 is offered for songs written in the tracker with only what PT3 holds, and for imported songs that fit it exactly.",
    "units": "",
    "terms": [
     "PT3"
    ]
   },
   "pt3.export.not-fit": {
    "title": "No PT3 for this song",
    "what": "Why this song can't be saved as a PT3 file. Save it for the Spectrum instead: it plays exactly the same there.",
    "units": "",
    "terms": [
     "PT3"
    ]
   },
   "lane.way.counterInGaps": {
    "title": "Counter line in gaps",
    "what": "Plays the counter line only where a voice is free for a note's whole length, in its own sound without hiss or buzz, so no other part is made quieter. A note with no free voice is left out. Off: the counter line is not heard.",
    "units": "",
    "terms": []
   },
   "starter.empty.blank": {
    "title": "Start empty",
    "what": "Starts a new song with nothing written, ready for your own notes.",
    "units": "",
    "terms": []
   },
   "keyboard.button": {
    "title": "Keyboard",
    "what": "Shows the keys on screen, under the work area. Click them or use the computer keys: they do what Keys says.",
    "units": "",
    "terms": []
   },
   "keyboard.size": {
    "title": "Size",
    "what": "How tall the keys are.",
    "units": "",
    "terms": []
   },
   "export.game.steady": {
    "title": "Steady chip timing",
    "what": "The chip is written at the same point in every frame, whatever the music is doing. Use it only when your own code changes the screen at an exact moment inside a frame. To know WHICH frame a beat or a change happens on, use event markers instead: they work with this off. Costs 13 T-states a frame and no bytes.",
    "units": "",
    "terms": []
   },
   "edit.duplicate": {
    "title": "Duplicate",
    "what": "Makes a copy straight after what is chosen. Ctrl+Shift+D.",
    "units": "",
    "terms": []
   },
   "edit.interpolate": {
    "title": "{label}",
    "what": "Fills the cells between the first and last chosen with evenly spaced values.",
    "units": "",
    "terms": []
   },
   "view.fit": {
    "title": "Fit",
    "what": "Shows the whole block. Press again for the whole song. Ctrl+0.",
    "units": "",
    "terms": []
   },
   "view.zoom-choice": {
    "title": "Zoom to the choice",
    "what": "Fits the chosen items in the view.",
    "units": "",
    "terms": []
   },
   "play.this": {
    "title": "Play this",
    "what": "Plays only this, round and round, until Stop.",
    "units": "",
    "terms": []
   },
   "tool.rubber": {
    "title": "Rubber",
    "what": "Click or drag across things to remove them.",
    "units": "",
    "terms": []
   },
   "tool.choose": {
    "title": "Choose",
    "what": "On: every tap adds to what is chosen.",
    "units": "",
    "terms": []
   },
   "transport.tempo-about": {
    "title": "{label}",
    "what": "This machine cannot play {n} bpm exactly. It plays at {exact} bpm, the closest it can.",
    "units": "",
    "terms": []
   },
   "file.start": {
    "title": "Start page",
    "what": "Back to the first page: starters, example songs and lessons. Your song stays as it is.",
    "units": "",
    "terms": []
   },
   "help.ways": {
    "title": "How do you like to work?",
    "what": "Picks how {app} looks when you write: Simple, a timeline like a DAW, or a tracker. Change it here at any time.",
    "units": "",
    "terms": []
   },
   "help.lessons": {
    "title": "Lessons",
    "what": "Every lesson, with the ones you have finished ticked.",
    "units": "",
    "terms": []
   },
   "lesson.restart": {
    "title": "Start again",
    "what": "Starts this lesson from step 1 with a fresh copy of its song. Your other songs are not changed.",
    "units": "",
    "terms": []
   },
   "chord.kind.seventh": {
    "title": "Seventh (7)",
    "what": "Adds a fourth note, the seventh, to a major chord: a bluesy pull towards the next chord. Written G7.",
    "units": "",
    "terms": []
   },
   "chord.kind.majorSeventh": {
    "title": "Major seventh (maj7)",
    "what": "Adds a soft, dreamy seventh to a major chord. Written Cmaj7.",
    "units": "",
    "terms": []
   },
   "chord.kind.minorSeventh": {
    "title": "Minor seventh (m7)",
    "what": "Adds a seventh to a minor chord: mellow, used a lot in lo-fi and soul. Written Am7.",
    "units": "",
    "terms": []
   },
   "drum.roll": {
    "title": "Roll",
    "what": "Plays quick repeated hits inside this one box, for snare rolls and fills.",
    "units": "",
    "terms": []
   },
   "list.move.up": {
    "title": "Move up",
    "what": "Moves it one place up the list. Every note that uses it keeps sounding the same.",
    "units": "",
    "terms": []
   },
   "channel.virtual": {
    "title": "{label}",
    "what": "A virtual channel: its notes are played on free moments of the real channels, marked on each note.",
    "units": "",
    "terms": []
   },
   "starter.empty": {
    "title": "Start empty",
    "what": "The same sounds, drums, chords and tempo, with no tune: write your own.",
    "units": "",
    "terms": []
   },
   "imported.drums-inside": {
    "title": "This song's drums are inside its parts.",
    "what": "This song came from a tracker, so its drum hits sit inside the parts that play them. The drum boxes show and change them where they are.",
    "units": "",
    "terms": []
   },
   "imported.show-part": {
    "title": "{label}",
    "what": "Opens the part that holds most of this song's drum hits.",
    "units": "",
    "terms": []
   },
   "imported.everywhere": {
    "title": "everywhere in this part",
    "what": "Changes the sound on every note of this sound in the part.",
    "units": "",
    "terms": []
   },
   "imported.chosen-notes": {
    "title": "the notes chosen",
    "what": "Changes the sound only on the notes you chose.",
    "units": "",
    "terms": []
   },
   "imported.take-off": {
    "title": "Take it off",
    "what": "Takes this movement off the note. The note keeps its pitch, length and sound. Pro view can change the movement instead.",
    "units": "",
    "terms": []
   },
   "imported.drum-row": {
    "title": "Drums",
    "what": "The drum hits of this song, on their own row at the foot of the roll. Each hit shows its drum's name.",
    "units": "",
    "terms": []
   },
   "imported.this-song": {
    "title": "This song",
    "what": "The sounds this song came with, each under its kind. Change any of them for a library sound, or keep one in My sounds.",
    "units": "",
    "terms": []
   },
   "note.ends": {
    "title": "Ends",
    "what": "How the note ends: at once, or fading out.",
    "units": "",
    "terms": []
   },
   "note.ends.stop": {
    "title": "Stops at once",
    "what": "The note goes silent the moment it ends. New notes start this way.",
    "units": "",
    "terms": []
   },
   "note.ends.fade-sound": {
    "title": "Fades out with the sound's fade",
    "what": "When the note ends, it fades to silence over its sound's own fade.",
    "units": "",
    "terms": []
   },
   "note.ends.fade-own": {
    "title": "Fades out with the note's own fade",
    "what": "The note fades at its own pace, set in Pro view, instead of its sound's fade. Drag the handle on its tail to fade it over an exact length instead.",
    "units": "",
    "terms": []
   },
   "note.fade": {
    "title": "{label}",
    "what": "The fade: the note falls silent at the tip. Drag the handle to set where the fade starts.",
    "units": "",
    "terms": []
   },
   "note.fade.menu": {
    "title": "Fade out...",
    "what": "Fades out the notes still sounding at a point you choose.",
    "units": "",
    "terms": []
   },
   "tracker.note.off": {
    "title": "R--",
    "what": "Off: the note goes silent at once. Key A.",
    "units": "",
    "terms": []
   },
   "tracker.note.release": {
    "title": "R~~",
    "what": "Release: the note fades out with its sound's fade. Key Shift+A.",
    "units": "",
    "terms": []
   },
   "tracker.note.release-own": {
    "title": "{label}",
    "what": "Release with this note's own fade: one step down every {n} frames, as a sound's fade does. Keys 1 to F set it; 0 goes back to the sound's fade.",
    "units": "",
    "terms": []
   },
   "tracker.note.release-exact": {
    "title": "R~L",
    "what": "Release with a fade drawn on the note: silent exactly {n} frames after the release. The inspector shows and changes the frames. Keys 1 to F turn it into a rate fade; 0 goes back to the sound's fade.",
    "units": "",
    "terms": []
   },
   "inspector.fade.exact": {
    "title": "This note's drawn fade",
    "what": "The note falls silent exactly this many frames after its release. Change the number to change it.",
    "units": "",
    "terms": []
   },
   "inspector.fade.use-sound": {
    "title": "Use the sound's fade",
    "what": "Drops this note's own fade, so it fades with its sound again. Key 0.",
    "units": "",
    "terms": []
   },
   "over.typed": {
    "title": "When a note lands on a longer one",
    "what": "What a note you type does to a note already sounding on that channel. Kept on this device, not in your songs.",
    "units": "",
    "terms": []
   },
   "over.typed.replace": {
    "title": "Replace",
    "what": "The new note cuts the old one short.",
    "units": "",
    "terms": []
   },
   "over.typed.over": {
    "title": "Play over",
    "what": "The new note is heard on top for its full length. The old note runs on silently underneath and comes back in time where the new one ends.",
    "units": "",
    "terms": []
   },
   "over.menu.over": {
    "title": "Play over",
    "what": "Moves this note into a spare column of its channel, so it plays over the note under it for its full length.",
    "units": "",
    "terms": []
   },
   "over.menu.replace": {
    "title": "Replace",
    "what": "Puts this note back in the channel's own line. It cuts the note under it short.",
    "units": "",
    "terms": []
   },
   "repeat.ownCopy": {
    "title": "Make this repeat its own copy",
    "what": "Copies the block for this one place, so you can change it without changing the other repeats.",
    "units": "",
    "terms": []
   },
   "menu.pattern.reverse": {
    "title": "Reverse",
    "what": "Plays the chosen notes backwards, in one of two ways. One undo step.",
    "units": "",
    "terms": []
   },
   "menu.pattern.reverse.notes": {
    "title": "Notes backwards",
    "what": "Each note keeps its length. Plays the tune backwards.",
    "units": "",
    "terms": []
   },
   "menu.pattern.paste-reversed": {
    "title": "Paste reversed",
    "what": "Pastes what you copied backwards, in one of the same two ways.",
    "units": "",
    "terms": []
   },
   "settings.undo-steps": {
    "title": "Undo steps",
    "what": "The most changes you can take back, from 10 to 600. A very large song may keep fewer, to save memory. Kept on this device, not in your songs.",
    "units": "",
    "terms": []
   }
  };
})();
