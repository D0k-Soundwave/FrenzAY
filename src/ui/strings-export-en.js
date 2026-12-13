// SPDX-License-Identifier: GPL-3.0-or-later
// English text for the Export dialog (help text K, Q, S and S.2), loaded
// with the dialog the first time Export is chosen, not at start-up
// (NFR-008, import-export.md 8). It joins the table in strings-en.js.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  ui.addStrings('en', {
    // The Export dialog: help text K for the names, S for the rest, the
    // approved board (desktop-09) for its title and group headings.
    // Save as (import-export.md 12.2, help text BJ): the dialog's title is
    // "Save as" and the song's name (mockups README, D0k, 5 December 2026).
    'save.title': 'Save as “{song}”',
    'save.button.one': 'Save',
    'save.button.many': 'Save {n} files',
    'save.cannot': "{type} can't hold this song any more: {reason}",
    'save.cannot.offer.project': 'Save a project file as well',
    'save.cannot.offer.type': 'Save as {type} instead',
    // Numbered in the order the dialog shows them (help text S.2).
    'export.where': '{n} · Where will it play?',
    'export.use': '{n} · How will it be used?',
    'export.target.128k': 'ZX Spectrum 128K',
    'export.target.128k.sub': '+2, +3, emulators',
    'export.target.pentagon': 'Pentagon',
    'export.target.pentagon.sub': 'Russian clones',
    'export.target.pc': 'PC',
    'export.target.pc.sub': 'Audio and music files',
    'export.files': '{n} · Files',
    'export.group.spectrum': 'Plays on the Spectrum',
    'export.group.other': 'Other tools',
    'export.group.listen': 'Listen and share',
    'export.fmt.tap': 'Load and play',
    'export.fmt.asm': 'For your game',
    // The same tape as the .tap in another container (FMT-028,
    // import-export.md 13): stand-ins, the .tap tile's own words, until
    // help text gives its own. The file's own size in the ready check.
    'export.fmt.tzx': 'Load and play',
    'export.tape-size': '{file} · {kb} KB',
    'export.fmt.pt3': { pro: 'Pro Tracker 3', simple: 'Spectrum music file' },
    // Help text AC: PT3 when the song fits it; the reasons when it does not.
    // The tile's line; the reasons are in the ready check. In Simple view
    // its last sentence ("Why?") is a link to them.
    'pt3.export.tile-off': { pro: "PT3 can't play this song exactly. The reasons are listed below.", simple: "Can't be saved as PT3. Why?" },
    // Help text P: the ready check's button that plays the PT3 file as written.
    'pt3.export.hear': 'Hear the PT3 version',
    // Help text P: while the PT3 fit runs past 2 s in the export dialog.
    'pt3.export.working': { pro: 'Working out the PT3 file...', simple: 'Getting your PT3 file ready...' },
    // Help text P: where PT3 cannot hold a frame exactly, the nearest is
    // written ({c} cents and {v} volume steps at most, as measured).
    'pt3.export.nearest': { pro: 'PT3 cannot hold every sound exactly; the nearest is written: up to {c} cents and {v} volume steps away. Hear the PT3 version to check.',
      simple: 'A few sounds in the PT3 file are very slightly different. Hear the PT3 version to check.' },
    'pt3.export.fits': { pro: 'This song fits PT3 exactly: every frame plays as in {app}.', simple: 'The PT3 file sounds exactly the same.' },
    // In place of pt3.export.fits when PT3's own tuning differs by more
    // than 0 cents ({c}, as the tuning line says it).
    'pt3.export.fits-tuned': {
      pro: "This song fits PT3: every note, sound and drum plays as in {app}, in PT3's own tuning (up to {c} cents from {app}'s, as every PT3 plays on this machine).",
      simple: 'The PT3 file plays the same notes and sounds, tuned the way PT3 files are.'
    },
    'pt3.export.not-fit': { pro: "PT3 can't play this song exactly, so .pt3 is off:", simple: "This song uses things a PT3 file can't play, so it can't be saved as PT3." },
    'pt3.export.not-fit-next': { pro: "Save it as .xay, or as a .tap or .asm, which carry {app}'s own player and play it exactly.", simple: 'Save it for the Spectrum instead. It plays exactly the same there.' },
    // EXP-012 (D0k, 10 December 2026): a song not written for PT3 is not saved as PT3.
    // Stand-in words, proposed in the report; the design side supplies the final ones.
    'pt3.export.not-written': { pro: "This song isn't written for PT3, so .pt3 is off:", simple: "This song isn't written for PT3, so it can't be saved as PT3." },
    'pt3.reason.written-parts': { pro: "It is written with Simple's parts (the Tune, Chords, Bass, drums and the rest), which PT3 does not have.", simple: 'It is built from parts, which PT3 files do not have.' },
    'pt3.reason.written-columns': { pro: 'It uses extra columns or the virtual channel, which PT3 does not have.', simple: 'It plays more than three notes at once on a channel, which PT3 files cannot do.' },
    'pt3.reason.written-moves': { pro: 'It uses vibrato or moves, which PT3 cannot hold.', simple: 'It uses movement in the sound, which PT3 files cannot hold.' },
    'pt3.reason.written-lanes': { pro: 'It uses lane sounds, which PT3 samples are not.', simple: "It uses sounds that PT3 files can't hold." },
    // The live PT3 check's marks (core.pt3Marks): stand-in words, one per finding id.
    'pt3.mark.parts': { pro: "Simple's parts are not in PT3.", simple: "Parts are not in PT3 files." },
    'pt3.mark.columns': { pro: "Extra columns are not in PT3.", simple: "This is more than PT3 files can play." },
    'pt3.mark.move': { pro: "PT3 cannot hold this move.", simple: "PT3 files cannot move the sound like this." },
    'pt3.mark.lane': { pro: "Lane sounds are not in PT3.", simple: "PT3 files can't hold this sound." },
    'pt3.mark.lane-unfit': { pro: "No PT3 sample plays this lane sound exactly.", simple: "PT3 files can't play this sound exactly." },
    'pt3.mark.sample-length': { pro: "This sound is {n} lines; PT3 holds {max}.", simple: "This sound is too long for PT3." },
    'pt3.mark.ornament-length': { pro: "This note pattern is {n} steps; PT3 holds {max}.", simple: "This note pattern is too long for PT3." },
    'pt3.mark.note-low': { pro: "This note is below C-1, the lowest PT3 holds.", simple: "This note is too low for PT3." },
    'pt3.mark.note-high': { pro: "This note is above B-8, the highest PT3 holds.", simple: "This note is too high for PT3." },
    'pt3.mark.effect-value': { pro: "This effect has a value PT3 cannot hold.", simple: "PT3 can't hold this setting." },
    'pt3.mark.pattern-rows': { pro: "This block is {n} rows; PT3 holds {max}.", simple: "This block is too long for PT3." },
    'pt3.mark.patterns': { pro: "The song has {n} patterns; PT3 holds {max}.", simple: "The song is too long for one PT3 file." },
    'pt3.mark.positions': { pro: "The song has {n} positions; PT3 holds {max}.", simple: "The song is too long for one PT3 file." },
    'pt3.mark.samples': { pro: "The song has {n} samples; PT3 holds {max}.", simple: "The song uses more sounds than PT3 holds." },
    'pt3.mark.ornaments': { pro: "The song has {n} ornaments; PT3 holds {max}.", simple: "The song uses more note patterns than PT3 holds." },
    'pt3.mark.chips': { pro: "PT3 holds one chip; this song uses {n}.", simple: "PT3 files are for one sound chip." },
    'pt3.mark.rate': { pro: "PT3 is always 50 a second; this song runs at {n}.", simple: "PT3 files cannot play at this speed of player." },
    'pt3.mark.virtual-parts': { pro: "PT3 has three channels and no virtual parts.", simple: "PT3 files have three channels only." },
    'pt3.mark.speed': { pro: "PT3 speed is 1 to 255.", simple: "This speed is not one PT3 holds." },
    'pt3.mark.invalid': { pro: "The song is not valid.", simple: "The song is not valid." },
    'pt3.reason.between-lines': { pro: "{n} changes fall between lines ({part}), which PT3 can't place.", simple: "Some {part} sounds change between steps, which PT3 can't do." },
    'pt3.reason.between-lines.one': { pro: "1 change falls between lines ({part}), which PT3 can't place.", simple: "Some {part} sounds change between steps, which PT3 can't do." },
    'pt3.reason.samples': { pro: 'It needs {n} samples; PT3 holds {max}.', simple: 'It uses more sounds than PT3 holds.' },
    'pt3.reason.ornaments': { pro: 'It needs {n} ornaments; PT3 holds {max}.', simple: 'It uses more note patterns than PT3 holds.' },
    'pt3.reason.sample-length': { pro: "{n} sounds are longer than PT3's {max} lines.", simple: 'Some sounds are too long for PT3.' },
    'pt3.reason.sample-length.one': { pro: "1 sound is longer than PT3's {max} lines.", simple: 'Some sounds are too long for PT3.' },
    'pt3.reason.notes': { pro: '{n} notes are outside C-1 to B-8.', simple: 'Some notes are too high or too low for PT3.' },
    'pt3.reason.notes.one': { pro: '1 note is outside C-1 to B-8.', simple: 'Some notes are too high or too low for PT3.' },
    'pt3.reason.length': { pro: 'It needs {n} patterns or positions; PT3 holds {max}.', simple: 'The song is too long for one PT3 file.' },
    'pt3.reason.showcase': { pro: '{what} needs more than one player call a frame.', simple: "{what} can't be played by PT3 players." },
    'pt3.limit.chips': { pro: 'PT3 holds one chip; this song uses {n}.', simple: 'PT3 files are for one sound chip. This song uses {n}.' },
    // Stand-in until the help text words it (core/frame.js: writes inside a
    // frame; no song has them yet).
    'pt3.limit.extras': 'PT3 holds one write to each register a frame; this song has more.',
    // The {what} of pt3.reason.showcase.
    'pt3.showcase.rate': 'the faster player rate',
    'pt3.showcase.beeper': 'the beeper part',
    'pt3.showcase.digital': 'the digital part',
    'pt3.showcase.envelope': 'the fast envelope effect',
    'export.fmt.psg': 'Register log',
    'export.fmt.ym': 'Atari ST',
    'export.fmt.vgm': 'Video game music',
    // Help text AF: the song data alone, for the app's player; Pro view only.
    'export.fmt.xay': 'XAY song file',
    'export.fmt.wav': 'Lossless',
    'export.fmt.mp3': 'Small audio',
    'export.fmt.midi': 'Any DAW',
    'export.fmt.musicxml': 'Sheet music',
    'export.coming': 'Coming later',
    'export.wav.bits': 'Bits',
    'export.wav.times': 'Times through the loop',
    'export.wav.fade': 'Fade out at the end',
    'export.wav.length': 'Length: {length}',
    'export.outro-left-out': 'The part after the loop end is not in this file: it plays only in a sound file.',
    'export.wav.too-big': 'As a sound file this would be {gb} GB, and a WAV cannot hold more than 4 GB. Choose fewer times through the loop.',
    'export.wav.loop': 'Loop',
    'export.wav.loop.once': 'Once',
    'export.wav.loop.fade': 'Loop once more and fade out',
    // Stems (FMT-027): wording to come; stand-in ids.
    // "Player only" (game-export.md 2): the player alone, no song.
    'export.fits-player': 'Fits \u00b7 {player} KB player',
    'export.range-player': 'Player at {from} to {to}; working memory at {wfrom} to {wto}.',
    'export.stems': { pro: 'Stems', simple: 'One file per part' },
    'export.fmt.stems': 'A file per part',
    'export.stems.by': { pro: 'Stems', simple: 'One file per part' },
    'export.stems.part': 'Per part',
    'export.stems.channel': 'Per channel (A, B, C)',
    'export.stems.no-parts': 'Stems per part need a song written in parts. Choose Per channel instead.',
    'export.stems.nothing': 'No part is heard, so there is no stem to make.',
    'export.ready': 'Ready check',
    'export.timing': 'Plays at {n} Hz on {machine} timing',
    'export.fits': 'Fits · {song} KB song + {player} KB player',
    // The .tap lines (help text S.3).
    'export.form.compact': 'Uses the compact player: {n} bytes smaller than the register stream.',
    'export.form.lite': 'Uses the lite compact player ({n} bytes), because the song needs none of its five rarer effects.',
    'export.form.stream': 'Uses the register-stream player: {n} bytes smaller than the compact one.',
    // Help text AF: the player trimmed to the song (EXP-011) and the packed .tap (15.5).
    'export.form.trimmed': 'The player carries only what this song uses: {n} bytes smaller than the whole player.',
    'export.packed': 'The file is packed and unpacks itself when it loads, once, before the music starts: {n} bytes smaller.',
    'export.form.stream-cannot': 'Uses the register-stream player, because the compact one cannot hold this song: {reason}.',
    'export.form.stream-big': 'Uses the register-stream player, because the compact form does not fit in memory.',
    'export.banks': 'Fills {n} memory banks, so load it from the 128K menu (Tape Loader), not from 48 BASIC.',
    'export.form.asked': 'Uses the {form} player, as asked.',
    'export.loop-unsettled': 'The loop does not settle; from the third time round it may sound slightly different from the app.',
    // Why the compact player cannot hold a song (help text S.4).
    'export.reason.parts': 'it has extra parts, which the compact player cannot hold',
    'export.reason.note-range': 'a note is outside C-1 to B-8',
    'export.reason.differs': 'part of it would not play exactly the same',
    'export.reason.chips': 'it uses more than one chip',
    // Stand-in until the help text words it (core/frame.js: writes inside a
    // frame or timed voices; no song has them yet).
    'export.reason.extras': 'it has writes inside a frame, which this file cannot hold',
    'export.reason.no-sounds': 'it has no instruments',
    'export.reason.positions': 'it has more than 255 positions',
    'export.reason.sound-long': 'instrument {nn} is longer than 64 lines',
    'export.reason.sound-offset': 'instrument {nn} moves the noise or envelope by more than 16 in one line',
    'export.reason.sound-tone': 'instrument {nn} moves the pitch further than the chip can',
    'export.reason.ornament-long': 'ornament {h} is longer than 255 steps',
    'export.reason.shape': 'an envelope shape is not one of 1 to E',
    'export.reason.noise': 'a noise value is outside 00 to 1F',
    'export.reason.effect': 'it uses an effect the compact player does not hold',
    'export.reason.sounds': 'it uses more than 256 instruments',
    'export.reason.ornaments': 'it uses more than 255 ornaments',
    'export.reason.volumes': 'it uses more than 16 channel volumes',
    'export.too-long': {
      pro: '{song} is too long for a 128K: it needs {n} bytes and {max} are free. Export PT3 or WAV instead, or shorten it.',
      simple: '{song} is too long to fit in a 128K. Shorten it, or save it as a sound file instead.'
    },
    // Game exports, the .asm tile's details row and the ready check (help
    // text S.5).
    'export.asm.binary': 'Also make a binary',
    'export.asm.address': 'Address',
    'export.asm.work': 'Working memory',
    'export.asm.prefix': 'Label prefix',
    'export.asm.player': 'Player · Smallest / Quickest',
    'export.game.entry': 'Call {start} once, then {play} once every frame. {stop} silences it.',
    'export.game.range': 'Player and song at {from} to {to}; working memory at {wfrom} to {wto}.',
    'export.game.overlap': 'The working memory overlaps the player or the song. Choose another address.',
    'export.game.past-end': 'The player and song would run past the end of memory. Choose a lower address.',
    'export.game.too-low': 'That address is below 24,576, where the screen and the system are. Choose a higher one.',
    'export.game-too-big': '{song} is too big for one block in a game: it needs {n} bytes and {max} are free. Save a .tap instead, or shorten it.',
    'export.game-slow': 'The player can take {p}% of a frame, more than the 15% a game usually allows. Choose "Quickest" if your game needs the time.',
    // The game export (help text S.5): the slowest frame in
    // the ready check (game-export.md 6), the details row's three typing
    // checks and the .asm file's header comment (section 4). The header holds no product
    // name, credit, licence text, date or link (EXP-004).
    'export.game.quickest-fallback': 'The quickest player does not fit, so the {form} player is used.',
    'export.game.time': 'The slowest frame takes {p}% of a frame.',
    // Game extras (help text U).
    'export.game.fade': 'Music volume and fade',
    'export.rom-safe': 'Player in read-only memory',
    'export.rom-safe-help': 'For a player kept in ROM, such as a cartridge, or a game that checks its own code. The player is a few bytes larger.',
    'export.game.fade-help': 'Lets the game turn the music down or fade it in and out. Adds a little to the size.',
    'export.game.events-in': 'Event markers: in. The game can read them at start + 10 and + 11.',
    'export.game.fade-in': 'Music volume and fade: in. The game writes start + 12 and + 13 and reads + 14.',
    'export.events.not-kept': 'This file cannot hold event markers. They are kept only in the .asm and binary.',
    'export.game.address-help': 'Type the address as a number, such as 32768 or #8000.',
    // Placement (help text S.5, 25 November 2026; compact-player-spec.md 15.10).
    'export.tap.too-low': "A .tap can't start below {addr}: BASIC and the loader need the memory under it.",
    'export.game.rom': 'That address is in the ROM, below 16,384. Choose 16,384 or higher.',
    'export.game.screen': 'Part of this is on the screen (16,384 to 23,295). Fine if your program does not show that part of the screen.',
    'export.game.system': 'Part of this is on the system variables (23,296 to 23,754). Fine if your program does not use BASIC or the ROM routines.',
    'export.game.slow-memory': 'Part of this is below 32,768, which is slower on the 128K. The slowest frame above allows for it.',
    'export.game.paged': 'Part of this is at 49,152 or above. Your program must have the right memory bank in when it calls {play}.',
    'export.game.song-apart': 'The song is saved as a second file, {file}. Load it at {address}; the player finds it there.',
    'export.asm.song-address': 'Song address',
    'export.game.song-address-help': 'Leave it empty to keep the song straight after the player, or type an address to keep it apart.',
    'export.asm.what': 'What to save · Player and song / Player only / Song data only',
    'export.asm.player-for': 'Player built for · These songs / Any song',
    'export.game.player-for-help': '"These songs" is the smallest player that plays the songs chosen. "Any song" plays every song {app} saves, and is bigger.',
    'export.game.player-only': 'The player alone, at {from} to {to}. Write the song\'s address at {start} + 15, then call {start}.',
    'export.game.scratch': 'Your program may use {from} to {to} between calls to {play}.',
    'export.game.data-only': 'The song data alone, {n} bytes. Load it anywhere and give the player its address.',
    // Help text AF: the needs line (in place of export.game.needs: the app
    // keeps no record of the last player exported), the savings the search
    // kept (15.7) and the names of a player's parts (game-export.md 2).
    'export.needs': 'This song needs a player with: {features}.',
    'export.xay-items': 'Made smaller with: {items}.',
    // Stand-in until worded: sounds started at a line in the .xay file.
    'export.buzz-moves-shared': 'Two channels move the buzz at once for {n} frames; the last of A, B and C is heard.',
    'export.xay.line-starts': '{n} notes start part-way through a longer sound, so their own sounds are not stored.',
    // Help text AV: what keeping the tempo exact costs (EDT-020).
    'export.tempo-cost': { pro: 'The exact tempo takes {n} bytes.', simple: 'Keeping the tempo exact takes {n} bytes.' },
    'export.item.rule': 'volume rows worked out at the start',
    'export.item.endings': 'shared endings',
    'export.item.shifted': 'shifted copies',
    'export.item.numbered': 'numbered tracks',
    'export.item.counts': 'a shorter header',
    'export.item.loopRegs': 'register writes in a loop',
    // Stand-in until worded: player state held in its own code (15.6).
    'export.item.selfState': "the player's state kept in its own code",
    // Stand-in until worded: repeated bars stored once (EXP-008).
    'export.item.bars': 'repeated bars stored once',
    'export.feature.noise': 'noise',
    'export.feature.envelope': 'the envelope',
    'export.feature.ornaments': 'ornaments',
    'export.feature.effects': 'effects',
    'export.feature.volume-slides': 'volume slides',
    'export.feature.channel-volumes': 'channel volumes',
    'export.feature.many-sounds': 'more than 32 instruments',
    'export.feature.many-ornaments': 'more than 15 ornaments',
    'export.feature.shared-endings': 'shared endings',
    'export.feature.shifted-copies': 'shifted copies',
    'export.feature.events': 'event markers',
    'export.feature.stream-player': 'the stream player',
    'export.feature.noise-order': 'a noise order',
    'export.feature.lanes': 'sound lanes',
    'export.feature.moves': 'moves',
    // The layout items a song's data may use (15.11): the words of the
    // export.item lines of help text AF, until the design side sets them.
    'export.feature.volume-rule': 'volume rows worked out at the start',
    'export.feature.numbered-tracks': 'numbered tracks',
    'export.feature.header-counts': 'a shorter header',
    // Help text AK: the other parts a player made for its songs can lack,
    // by their names in the .asm header, and the groups the sentence on
    // screen says them in.
    'export.feature.tone-slides': 'tone slides',
    'export.feature.glides': 'glides',
    'export.feature.sound-lines': 'sound lines',
    'export.feature.ornament-steps': 'ornament steps',
    'export.feature.on-off': 'sound on and off',
    'export.feature.note-offs': 'note offs',
    'export.feature.spacing': 'row spacing',
    'export.feature.speed-changes': 'speed changes',
    'export.feature.env-slides': 'buzz slides',
    'export.feature.base-noise': 'base hiss',
    'export.feature.period-offsets': 'pitch offsets',
    'export.feature.two-byte-lines': 'two-byte lines',
    'export.feature.four-byte-lines': 'four-byte lines',
    'export.feature.stored-volume-rows': 'stored volume rows',
    'export.feature.tracks-by-offset': 'tracks by offset',
    'export.feature.header-offsets': 'header offsets',
    'export.group.slides': 'slides',
    'export.group.sound-shapes': 'sound shapes',
    'export.group.timing': 'timing',
    'export.group.buzz-hiss': 'buzz and hiss',
    'export.group.fine-tuning': 'fine tuning',
    'export.group.layout': 'song layout',
    'export.group.events': 'events',
    'export.group.volume': 'volume and fade',
    'export.player-parts': 'This player plays: {groups}.',
    // Help text AG: choosing the form (import-export.md 3.1).
    'export.form': 'Form · Smallest / Compact (XAY) / Stream',
    'export.form-help': 'Smallest lets {app} pick whichever form makes the file smallest. Choose a form to always use that one.',
    'export.form-chosen': 'Saved in the {form} form, as you chose: {n} bytes larger than the smallest.',
    'export.form.memory': 'Saved in the {form} form: it takes {n} bytes less memory while it plays. The file is {file} bytes larger.',
    'export.form-cannot': 'The {form} form can\'t play this song exactly: {reason}. Use {nearest} instead?',
    // Why a form cannot hold a song when it does not fit in memory (a stand-in, worded after export.form.stream-big).
    'export.reason.too-big': 'it does not fit in memory',
    // What the compact form would play differently, and when (stand-ins).
    'export.reason.differs-at': 'the {what} at {time} would not play exactly the same',
    'export.reason.what.pitch': 'pitch',
    'export.reason.what.noise': 'hiss',
    'export.reason.what.switches': 'tone and hiss switches',
    'export.reason.what.volume': 'volume',
    'export.reason.what.buzz': 'buzz',
    // A .tap whose song address was typed, for a song only the stream
    // player holds, which keeps the song with it (help text AF).
    // Stand-in until worded: a chosen .tap address not used by a stream
    // long enough for the memory banks.
    'export.tap.address-dropped': 'This song is long enough to need the memory banks, so the player goes at {addr}, under them, not at the address you chose.',
    'export.tap.not-apart': 'The stream player can\'t keep the song apart, so the song stays straight after the player. Use the compact player to place it apart.',
    'export.game.work-help': 'Any address, such as 48384 or #BD00. A multiple of 256 makes the player a little smaller. Leave it empty and the smallest place is chosen.',
    'export.game.prefix-help': 'A label prefix is 1 to 8 letters, digits or _, starting with a letter.',
    'asm.song': 'Song: {song}',
    'asm.machine': 'Made for the {machine}: {rate} frames a second, sound chip at {clock} Hz.',
    'asm.start': '{label} (start + 0): call once before playing. Sets the song to the beginning and silences the chip.',
    'asm.play': '{label} (start + 3): call once every frame, from the interrupt routine or after HALT.',
    'asm.stop': '{label} (start + 6): silences the chip. Play can carry on afterwards.',
    'asm.finished': '{label} (start + 9, one byte): 0 while playing, not 0 after a song with no loop has ended.',
    // Game extras (help text U).
    'asm.event': '{label} (start + 10, one byte): the latest event marker, 0 until the first.',
    'asm.event-count': '{label} (start + 11, one byte): goes up by one at every event marker.',
    'asm.volume-target': '{label} (start + 12, one byte): write the music volume wanted, 0 to 15.',
    'asm.fade-speed': '{label} (start + 13, one byte): write the frames between volume steps; 0 jumps at once.',
    'asm.volume-now': '{label} (start + 14, one byte): the music volume in use, 0 to 15.',
    'asm.registers': 'Play changes AF, BC, DE and HL only, and uses at most {n} bytes of stack.',
    'asm.work': 'Working memory: {n} bytes from {label}, outside this block.',
    'asm.size': 'Size: {n} bytes, player and song.',
    'asm.slowest': 'Slowest frame: {p}% of a frame.',
    'asm.work-change': 'To move the working memory, change this to any address clear of the player and the song.',
    // The compact player's working memory is laid out for its address
    // (15.10.3): its .asm text holds at any address with the same low byte.
    'work-same-low-byte': 'To move the working memory, change this address by a multiple of 256. Keep it clear of the player and the song.',
    // The bank build (compact-player-spec.md 15.6, help text AO).
    'bank-which': 'The player can go in memory bank 4 or 6.',
    'bank-range': 'In a memory bank, the player, the song and the working memory go at 49,152 or higher.',
    'bank-stub-range': 'The part left in main memory must end below 49,152. Choose a lower address for it.',
    'export.bank': 'Memory bank',
    'export.bank.none': 'None',
    'export.bank.stub': 'Part in main memory at',
    'export.bank.frees': 'Frees {bytes} bytes of main memory.',
    'asm.bank-stack': 'Keep your stack below 49,152 while you call the player.',
    'asm.bank-back': 'bank_back: the paging value put back after each call. Start sets it from the 128K\'s own record; write your own here if your game pages differently.',
    // The bank build's two .asm parts: stand-ins until worded.
    'effects.ready': 'Sound effects: in, {n} of them. The game calls {effect} with the effect number in A. Effect bank {bank} bytes, channel lists {lists} bytes, effect code {code} bytes.',
    'effects.asm-effect': '{label} (start + 18): call it with an effect number in A to play that effect, or with 0 to stop the one playing.',
    'effects.asm-now': '{label} (start + 21, one byte): the effect playing, 0 when none.',
    'effects.asm-channel': '{label} (start + 22, one byte): the channel it plays on, 0 for A, 1 for B, 2 for C.',
    'export.effects.too-many': 'A game build holds at most {max} sound effects; this song has {n}.',
    'export.effects.too-long': 'Sound effect {n} is {frames} frames long; a game build holds at most {max}.',
    'export.effects.bank-build': 'Sound effects are not yet played by the build kept in a memory bank. Leave the bank empty to keep them.',
    'bank.part': 'The player, the song and the working memory are in memory bank {bank}, from {from} to {to}.',
    'bank.size': 'Size: {n} bytes in main memory.',
    'bank.player': 'Where the part in the bank starts.',
    'bank.load': 'Load this into memory bank {bank} at {address}. The game calls it only through the part in main memory.',
    'export.filename': 'File name',
    'export.go': 'Save {n} files',
    'export.yours': 'Your music is yours',
    'export.yours.body': {
      pro: 'Exported files contain only your music and {app}’s own player, which is free to use with no conditions. No credit needed.',
      simple: 'The files contain only your song and {app}’s own player. No credit needed, no conditions.'
    },
    'export.folder': 'Choose a folder for the {n} files',
    'export.done': { pro: 'Saved {n} files to {folder}.', simple: 'Your files are saved.' },
    'export.downloaded': { pro: '{n} files sent to your downloads.', simple: 'Your files were downloaded. Look in your Downloads folder.' },
    'export.failed': { pro: 'Couldn’t save {file}: {reason}. Nothing else was changed.', simple: 'That file couldn’t be made. {reason}' },
    // The {higher/lower} and {older/newer} words in help text Q.2 and Q.4.
    'export.word.higher': 'higher',
    'export.word.lower': 'lower',
    'export.word.older': 'older',
    'export.word.newer': 'newer',
    // Help text Q.2, Q.4 and Q.6: what a written file will not hold.
    'pt3.export.tuning': {
      pro: 'Notes are written {n} semitones {way} and the file names note table {t}, so that it sounds the same in other players. Largest difference in pitch: {c} cents.',
      simple: 'The notes are stored a little differently in the PT3 file so that it sounds the same in other programs. You don’t need to do anything.'
    },
    'pt3.export.tuning-far': 'Some notes will be out of tune in other PT3 players: {notes} (up to {c} cents). The PT3 file is still saved. For exact tuning, save as .xay or .tap.',
    'pt3.export.tuning-unmoved': {
      pro: 'The file names note table {t} and the notes are written as they are. PT3 players use that table’s tuning. Largest difference in pitch: {c} cents.',
      simple: 'The PT3 file may sound very slightly higher or lower in other programs. You don’t need to do anything.'
    },
    'pt3.export.volume-older': {
      pro: 'This song uses the older PT3 volume table, and the file is written as version 3.6, which uses the newer one. Quiet sounds may be one step louder or softer.',
      simple: 'Very quiet sounds may be slightly louder or softer in the PT3 file.'
    },
    'pt3.export.volume-own': {
      pro: 'This song uses {app}’s own volume rule, and a PT3 file of version {v} always uses the older PT3 table. Quiet sounds may be one step louder or softer.',
      simple: 'Very quiet sounds may be slightly louder or softer in the PT3 file.'
    },
    'pt3.export.volume-other': {
      pro: 'This song uses a volume table of its own, and a PT3 file of version {v} always uses the {set} PT3 table. Quiet sounds may be one step louder or softer.',
      simple: 'Very quiet sounds may be slightly louder or softer in the PT3 file.'
    },
    'vgm.export.text-character': 'A text held a character that a VGM file cannot hold. It is left out.',
    'wav.export.clipped': {
      pro: '{n} samples were louder than the file can hold and are held at full level.',
      simple: 'Some very loud moments in this recording are slightly flattened. Turn the song down a little and save again.'
    },
    'pt3.export.tuning.one': {
      pro: 'Notes are written 1 semitone {way} and the file names note table {t}, so that it sounds the same in other players. Largest difference in pitch: {c} cents.',
      simple: 'The notes are stored a little differently in the PT3 file so that it sounds the same in other programs. You don’t need to do anything.'
    },
    'wav.export.clipped.one': {
      pro: '1 sample was louder than the file can hold and is held at full level.',
      simple: 'Some very loud moments in this recording are slightly flattened. Turn the song down a little and save again.'
    },
    'pt3.export.title-long': { pro: 'The title is longer than {max} characters; PT3 keeps the first {max}.', simple: 'The song’s name is too long for this file, so it is cut short.' },
    'pt3.export.author-long': { pro: 'The author is longer than {max} characters; PT3 keeps the first {max}.', simple: 'Your name is too long for this file, so it is cut short.' },
    'pt3.export.plain-letters': { pro: 'PT3 holds plain English letters only; other characters in the title or author are written as “?”.', simple: 'Some letters in the name can’t go in this file and show as “?”.' },
    'ym.export.plain-letters': { pro: 'A YM file holds plain English letters only; other characters in the title or author are written as “?”.', simple: 'Some letters in the name can’t go in this file and show as “?”.' },
    'export.go.one': 'Save',
    'export.making': { pro: 'Making {file}…', simple: 'Making your file…' },
    // Several files each saved through the save dialog (Settings, Ask where to save: Every file); a stand-in after export.done.
    'export.saved': { pro: 'Exported {n} files.', simple: 'Your files are saved.' },
    'export.saved.one': { pro: 'Saved {file}.', simple: 'Your file is saved.' },
    'export.downloaded.one': { pro: 'Sent {file} to your downloads.', simple: 'Your file was downloaded. Look in your Downloads folder.' },
    'export.cannot': { pro: '{file} can’t be made: {reason}', simple: 'That file can’t be made. {reason}' }
  });
})();
