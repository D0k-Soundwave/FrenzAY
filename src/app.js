// SPDX-License-Identifier: GPL-3.0-or-later
// The shared App object and the list of the app's script files.
//
// index.html loads the start-up files below, in this order, as classic
// deferred scripts. Everything else is loaded on first use (NFR-008). The
// lists live here so that the tests can check index.html against them.
'use strict';
(function () {
  var App = window.App = window.App || {};

  // The version is set in the identity file (loaded first) and read here.
  App.version = App.identity.version;

  App.files = Object.freeze({
    // What a page needs beyond the scripts: the page, its style sheets, the
    // fonts they name and the tab icons.
    shell: Object.freeze([
      'index.html',
      'src/ui/fonts.css', 'src/ui/tokens.css', 'src/ui/base.css', 'src/ui/frame.css', 'src/ui/time-bar.css',
      'vendor/fonts/inter/inter-latin-400-normal.woff2',
      'vendor/fonts/inter/inter-latin-500-normal.woff2',
      'vendor/fonts/inter/inter-latin-600-normal.woff2',
      'vendor/fonts/inter/inter-latin-700-normal.woff2',
      'vendor/fonts/jetbrains-mono/jetbrains-mono-latin-400-normal.woff2',
      'vendor/fonts/jetbrains-mono/jetbrains-mono-latin-600-normal.woff2',
      'vendor/fonts/space-grotesk/space-grotesk-latin-600-normal.woff2',
      'vendor/fonts/space-grotesk/space-grotesk-latin-700-normal.woff2',
      'shells/web/icon-16.png', 'shells/web/icon-32.png', 'shells/web/icon-48.png', 'shells/web/icon-192.png'
    ]),
    // Loaded by index.html when the page opens. Keep this short.
    start: Object.freeze([
      'src/identity.js',
      'src/app.js',
      'src/core/index.js',
      'src/core/small.js',
      'src/core/chips.js',
      'src/core/frame.js',
      'src/core/song-chips.js',
      'src/core/labels.js',
      'src/core/machines.js',
      'src/core/tuning.js',
      'src/core/volume.js',
      'src/core/features.js',
      'src/core/line-form.js',
      'src/core/song.js',
      'src/core/tempo.js',
      'src/core/parts.js',
      'src/core/channel-parts.js',
      'src/core/part-columns.js',
      'src/core/part-cells.js',
      'src/core/song-walk.js',
      'src/core/plan-cells.js',
      'src/core/plan-edits.js',
      'src/core/note-sounds.js',
      'src/core/transpose.js',
      'src/core/loop.js',
      'src/core/song-time.js',
      'src/core/sound-form.js',
      'src/core/sequencer.js',
      'src/core/project.js',
      'src/core/subsongs.js',
      'src/core/effects.js',
      // The parts' sounds and the planner load at start-up from Simple
      // slice 3 on: the piano roll is a new user's first screen, its first
      // click plays a part's sound and its room map asks the planner
      // (docs/design/simple-build-plan.md 4). The sound library itself
      // loads on first use with the Sounds stage.
      'src/presets/index.js',
      'src/presets/part-sounds.js',
      'src/allocator/index.js',
      'src/allocator/planner.js',
      'src/engine/index.js',
      'src/engine/ayumi.js',
      'src/engine/render.js',
      'src/engine/player.js',
      'src/platform/index.js',
      'src/platform/storage.js',
      'src/platform/recovery.js',
      'src/platform/recent-files.js',
      'src/platform/files.js',
      'src/platform/web.js',
      'src/platform/project-io.js',
      'src/platform/share-link.js',
      'src/ui/index.js',
      'src/ui/layout.js',
      'src/ui/strings.js',
      'src/ui/strings-en.js',
      'src/ui/strings-write-en.js',
      'src/ui/strings-time-en.js',
      'src/ui/icons.js',
      'src/ui/dom.js',
      'src/ui/menu-part.js',
      'src/ui/interact.js',
      'src/ui/panel-edges.js',
      'src/ui/show-more.js',
      'src/ui/fold-orders.js',
      'src/ui/fold-row.js',
      'src/ui/mixer-model.js',
      'src/ui/store.js',
      'src/ui/slices.js',
      'src/ui/tracker-basics.js',
      'src/ui/keyboard.js',
      'src/ui/key-dock.js',
      'src/ui/simple-model.js',
      'src/ui/roll-model.js',
      'src/ui/channel-model.js',
      'src/ui/write-tools-model.js',
      'src/ui/drum-model.js',
      'src/ui/chord-model.js',
      'src/ui/time-model.js',
      'src/ui/part-page-model.js',
      'src/ui/time-bar.js',
      'src/ui/time-setting.js',
      'src/ui/transport-model.js',
      'src/ui/transport.js',
      'src/ui/keeper.js',
      'src/ui/song-files.js',
      'src/ui/help-open.js',
      'src/ui/file-menu.js',
      'src/ui/mode-chips.js',
      'src/ui/loop-places.js',
      'src/ui/frame.js',
      'src/start.js'
    ]),
    // The groups whose screens or writers make or read the song features
    // (sound lanes, moves, extra columns, the virtual channel, the scene's
    // features): App.load loads the features group with each of them.
    withFeatures: Object.freeze(['pro', 'timeline', 'menus', 'instrument', 'sounds', 'lessons', 'formats', 'figures', 'export', 'share']),
    // Loaded the first time the feature is used, by adding a script tag.
    onDemand: Object.freeze({
      // The tablet and phone layouts' style sheets: index.html links them before the first picture where the
      // screen needs them (a small script in its head), and the frame loads them if a window later changes
      // to one of those layouts. A desktop screen never reads them (NFR-008).
      tablet: Object.freeze(['src/ui/tablet.css']),
      phone: Object.freeze(['src/ui/tablet.css', 'src/ui/phone.css']),
      // The phone's music page and its pages (UIX-021): the edge buttons, the list pages with the mini-player, the quick bar.
      phonePages: Object.freeze(['src/ui/phone-pages-model.js', 'src/ui/strings-phone-en.js', 'src/ui/phone-sound-pages.js', 'src/ui/phone-chord-pages.js', 'src/ui/phone-beat-pages.js', 'src/ui/phone-song-pages.js', 'src/ui/phone-share-pages.js', 'src/ui/phone-menu-model.js', 'src/ui/strings-phone-menu-en.js', 'src/ui/phone-menu-pages.js', 'src/ui/phone-extra-pages.js', 'src/ui/phone-settings-pages.js', 'src/ui/phone-pages.js']),
      // The state in force at a row (EDT-025): a note typed or clicked mid-song asks for it, and so does the Pro
      // readout "What is playing here".
      stateHere: Object.freeze(['src/core/state-here.js']),
      // The Pro grid (M4.1): its rules, the grid and the touch pieces. Loaded when
      // Pro is first opened or a Pro song is restored; Simple never needs it.
      // The order list's choice and moves use the Song stage's position changes (song-model.js).
      pro: Object.freeze(['src/core/state-here.js', 'src/ui/strings-here-en.js', 'src/ui/playing-here-model.js', 'src/ui/playing-here.js', 'src/ui/playing-here.css', 'src/ui/tracker-model.js', 'src/ui/strings-sound-palette-en.js', 'src/ui/sound-palette-model.js', 'src/ui/sound-palette.js', 'src/ui/sound-palette.css', 'src/ui/pro-palette.js', 'src/ui/tracker.js', 'src/ui/pro-touch.js', 'src/ui/strings-notation-en.js', 'src/ui/roll-edit.js', 'src/ui/pro-roll.js', 'src/ui/display-modes.js', 'src/ui/strings-song-en.js', 'src/ui/song-model.js', 'src/ui/order-list.js', 'src/core/list-items.js', 'src/ui/roll.css', 'src/ui/display-modes.css']),
      // The Timeline layout of the Pro Write stage (UIX-026): the song as
      // tracks and clips, the piano roll of a block and the room strip.
      // Loaded the first time Timeline is chosen; it uses the Song stage's
      // block changes (song-model.js) for its clips.
      // The first-start choice "How do you like to work?" (UIX-026): asked
      // once, so it never weighs on a start-up after the first.
      startChoice: Object.freeze(['src/ui/dialogs.js', 'src/presets/lessons.js', 'src/ui/work-ways.js', 'src/ui/start-choice.js', 'src/ui/start-choice.css']),
      timeline: Object.freeze(['src/ui/strings-song-en.js', 'src/ui/song-model.js', 'src/ui/timeline-model.js', 'src/ui/timeline.js', 'src/ui/timeline.css']),
      // The Write stage (Simple slices 3, 4, 4b and 7): the piano roll, the
      // drum grid under it (its beats load on first use), the chord row (its
      // chord sets load on first use) and the Write tools with the Key and
      // Tempo boxes. A new user begins at Start, so these load once Start is
      // drawn, or when Write is opened; the models they use stay at start-up.
      write: Object.freeze(['src/ui/strings-backing-en.js', 'src/ui/backing-model.js', 'src/ui/strings-sound-palette-en.js', 'src/ui/sound-palette-model.js', 'src/ui/sound-palette.js', 'src/ui/sound-palette.css', 'src/ui/drum-grid.js', 'src/ui/chord-track.js', 'src/ui/backing.js', 'src/ui/backing.css', 'src/ui/write-tools.js', 'src/ui/roll.js', 'src/ui/roll.css']),
      formats: Object.freeze(['src/formats/index.js', 'src/formats/bars.js', 'src/formats/pt3-tables.js', 'src/formats/pt3.js', 'src/formats/pt3-fit.js', 'src/formats/psg.js', 'src/formats/lha.js', 'src/formats/ym.js', 'src/formats/vgm.js', 'src/engine/threads.js', 'src/formats/wav.js', 'src/formats/stems.js', 'src/formats/stc.js', 'src/formats/zx-import.js', 'src/formats/zxtune/sqt.js', 'src/formats/sqt.js', 'src/formats/zxtune/stp.js', 'src/formats/stp.js']),
      // MOD import (FMT-011): the reader and renderer of Amiga modules, Copy
      // a sound to fit each sample, the four-part song as MIDI import makes
      // it (with its report's wording), range fitting and balance.
      mod: Object.freeze(['src/ui/dialogs.js', 'src/formats/mod.js', 'src/analysis/index.js', 'src/analysis/dsp.js', 'src/analysis/notes.js', 'src/analysis/copy-sound.js',
        'src/optimise/index.js', 'src/optimise/range-tuning.js', 'src/engine/threads.js', 'src/optimise/balance.js', 'src/conversion/index.js', 'src/conversion/midi-song.js', 'src/conversion/mod-song.js', 'src/formats/import-steps.js',
        'src/ui/strings-midi-en.js', 'src/ui/strings-mod-en.js']),
      // MIDI import (FMT-010): the reader and the four-part song, with the
      // report's wording, and range fitting; the planner that fits the parts
      // is at start-up.
      midi: Object.freeze(['src/ui/dialogs.js', 'src/formats/midi.js', 'src/analysis/index.js', 'src/analysis/dsp.js', 'src/optimise/index.js', 'src/optimise/range-tuning.js', 'src/engine/threads.js', 'src/optimise/balance.js', 'src/conversion/index.js', 'src/conversion/midi-song.js', 'src/formats/import-steps.js', 'src/ui/strings-midi-en.js']),
      // MusicXML import and export (NOT-010): our own zip reader for .mxl,
      // the reader and writer, the four-part song as MIDI import makes it,
      // with range fitting and balance, paced as MIDI import is, and the
      // report's wording.
      musicxml: Object.freeze(['src/ui/dialogs.js', 'src/formats/zip.js', 'src/formats/musicxml.js', 'src/analysis/index.js', 'src/analysis/dsp.js', 'src/optimise/index.js', 'src/optimise/range-tuning.js', 'src/engine/threads.js', 'src/optimise/balance.js', 'src/conversion/index.js', 'src/conversion/midi-song.js', 'src/formats/import-steps.js', 'src/ui/strings-musicxml-en.js']),
      // The status bar's Player time and Song size: the writers of the Export dialog without its words and styles.
      figures: Object.freeze(['src/analysis/index.js', 'src/analysis/dsp.js', 'src/formats/index.js', 'src/formats/bars.js', 'src/formats/pt3-tables.js', 'src/formats/pt3.js', 'src/formats/pt3-fit.js', 'src/formats/psg.js', 'src/formats/lha.js', 'src/formats/ym.js', 'src/formats/vgm.js', 'src/engine/threads.js', 'src/formats/wav.js', 'src/formats/stems.js', 'src/formats/stream.js', 'src/formats/compact.js', 'src/formats/compact-fit.js', 'src/players/index.js', 'src/players/stream-bin.js', 'src/players/compact-bin.js', 'src/players/compact-lite-bin.js', 'src/players/banks-bin.js', 'src/formats/z80asm.js', 'src/players/sources.js', 'src/formats/ay-family.js', 'src/formats/player-build.js', 'src/formats/xay-read.js', 'src/formats/pack.js', 'src/formats/spectrum.js', 'src/core/song-shape.js', 'src/presets/tape-screen.js', 'src/formats/tap.js', 'src/formats/frame-time.js', 'src/players/game-bin.js', 'src/players/game-asm.js', 'src/allocator/effect-room.js', 'src/formats/effect-bank.js', 'src/formats/mixed.js', 'src/formats/game.js', 'src/formats/xay-reference.js', 'src/formats/xay.js']),
      // The Export dialog, with the writers it needs, its wording and its styles.
      // The players are assembled for each song in the app (z80asm.js, the
      // sources and player-build.js): only what the song uses (EXP-011).
      export: Object.freeze(['src/ui/dialogs.js', 'src/formats/index.js', 'src/formats/bars.js', 'src/formats/pt3-tables.js', 'src/formats/pt3.js', 'src/formats/pt3-fit.js', 'src/formats/psg.js', 'src/formats/lha.js', 'src/formats/ym.js', 'src/formats/vgm.js', 'src/engine/threads.js', 'src/formats/wav.js', 'src/formats/stems.js',
        'src/formats/stream.js', 'src/formats/compact.js', 'src/formats/compact-fit.js', 'src/players/index.js', 'src/players/stream-bin.js', 'src/players/compact-bin.js', 'src/players/compact-lite-bin.js', 'src/players/banks-bin.js',
        'src/formats/z80asm.js', 'src/players/sources.js', 'src/formats/ay-family.js', 'src/formats/player-build.js', 'src/formats/xay-read.js', 'src/formats/pack.js', 'src/formats/spectrum.js', 'src/core/song-shape.js', 'src/presets/tape-screen.js', 'src/formats/tap.js', 'src/formats/tape.js', 'src/formats/frame-time.js',
        'src/players/game-bin.js', 'src/players/game-asm.js', 'src/allocator/effect-room.js', 'src/formats/effect-bank.js', 'src/formats/mixed.js', 'src/formats/game.js', 'src/formats/xay-reference.js', 'src/formats/xay.js',
        'src/ui/strings-export-en.js', 'src/ui/export-model.js', 'src/ui/export-dialog.js', 'src/ui/export.css']),
      // The Simple view's Share stage: the Export dialog's files but the game
      // build's (the game players, the effect room and bank, the .asm
      // writer), which its two Save buttons never use and More formats
      // loads with the dialog; then its own; style sheets last.
      share: Object.freeze(['src/ui/dialogs.js', 'src/formats/index.js', 'src/formats/bars.js', 'src/formats/pt3-tables.js', 'src/formats/pt3.js', 'src/formats/pt3-fit.js', 'src/formats/psg.js', 'src/formats/lha.js', 'src/formats/ym.js', 'src/formats/vgm.js', 'src/engine/threads.js', 'src/formats/wav.js', 'src/formats/stems.js',
        'src/formats/stream.js', 'src/formats/compact.js', 'src/formats/compact-fit.js', 'src/players/index.js', 'src/players/stream-bin.js', 'src/players/compact-bin.js', 'src/players/compact-lite-bin.js', 'src/players/banks-bin.js',
        'src/formats/z80asm.js', 'src/players/sources.js', 'src/formats/ay-family.js', 'src/formats/player-build.js', 'src/formats/xay-read.js', 'src/formats/pack.js', 'src/formats/spectrum.js', 'src/core/song-shape.js', 'src/presets/tape-screen.js', 'src/formats/tap.js', 'src/formats/tape.js', 'src/formats/frame-time.js', 'src/formats/effect-bank.js', 'src/formats/mixed.js',
        'src/ui/strings-export-en.js', 'src/ui/export-model.js', 'src/ui/export-dialog.js',
        'src/ui/strings-share-en.js', 'src/ui/share-model.js', 'src/ui/share-link-ui.js', 'src/ui/share.js', 'src/ui/export.css', 'src/ui/share.css']),
      // A page opened from a shared link (UIX-032, boards desktop-167, tablet-139, phone-274).
      sharedPage: Object.freeze(['src/ui/shared-page.js', 'src/ui/shared-page.css']),
      // The Pro Sound stage, the Instrument Studio (M4.2, board desktop-04):
      // its six starting sounds, wording, workings and the stage, style sheet last.
      instrument: Object.freeze(['src/ui/dialogs.js', 'src/presets/instrument-chips.js', 'src/ui/strings-instrument-en.js', 'src/ui/instrument-model.js', 'src/ui/strings-draw-en.js', 'src/ui/draw-wave-model.js', 'src/ui/draw-wave.js', 'src/ui/draw-wave.css', 'src/ui/strings-sound-lanes-en.js', 'src/ui/sound-lanes-model.js', 'src/ui/sound-lanes.js', 'src/ui/instrument-studio.js', 'src/ui/instrument.css', 'src/ui/sound-lanes.css']),
      // The About screen's notices (docs/design/about.md, M7.4): each component
      // shipped, with its licence texts, made from THIRD_PARTY_NOTICES.md.
      about: Object.freeze(['src/ui/dialogs.js', 'src/ui/strings-about-en.js', 'src/ui/about-model.js', 'src/ui/notices-data.js', 'src/ui/gpl-data.js', 'src/ui/about.js', 'src/ui/about.css']),
      // Settings (board desktop-32): its wording, workings, dialog and styles.
      settings: Object.freeze(['src/ui/dialogs.js', 'src/ui/strings-settings-en.js', 'src/ui/strings-keys-settings-en.js', 'src/ui/settings-model.js', 'src/ui/work-ways.js', 'src/ui/key-bindings.js', 'src/ui/settings.js', 'src/ui/settings.css']),
      // The changed Pro keys (EDT-023): loaded at start-up only when the user has changed any.
      keybindings: Object.freeze(['src/ui/key-bindings.js']),
      // The Pro menu bar (docs/design/menus.md): its wording, contents and code.
      menus: Object.freeze(['src/ui/dialogs.js', 'src/ui/strings-menus-en.js', 'src/ui/strings-keys-en.js', 'src/ui/keys-sheet.js', 'src/ui/menu-model.js', 'src/ui/print-model.js', 'src/ui/pattern-ops.js', 'src/ui/menu-dialogs.js', 'src/ui/menu-bar.js']),
      // Command search and the History panel (UIX-006, UIX-007).
      palette: Object.freeze(['src/ui/dialogs.js', 'src/ui/strings-palette-en.js', 'src/ui/palette-model.js', 'src/ui/palette.js', 'src/ui/palette.css']),
      // Make a sound from these (SND-029) and Save this sound as a WAV (SND-030): the two small dialogs
      // the item menus open, loaded the first time either is chosen.
      soundTools: Object.freeze(['src/ui/dialogs.js', 'src/ui/strings-sound-tools-en.js', 'src/ui/from-notes-model.js', 'src/formats/index.js', 'src/engine/threads.js', 'src/formats/wav.js', 'src/ui/sound-wav-model.js', 'src/ui/from-notes.js', 'src/ui/sound-wav.js', 'src/ui/sound-tools.css']),
      // The drum grid's Beats menu (Simple slice 4, simple-build-plan.md 4).
      beats: Object.freeze(['src/presets/beats.js']),
      // The sound palette's ready-made beats (SND-034): the library, its wording, workings and the Beats tab,
      // loaded the first time the tab or the palette's options are opened (or a song holding beats is drawn).
      beatLibrary: Object.freeze(['src/ui/dialogs.js', 'src/presets/beat-library.js', 'src/ui/beat-model.js', 'src/ui/beats-panel.js', 'src/ui/beats-panel.css']),
      // The chord sets and what Fill for me writes (Simple slice 4b).
      chordSets: Object.freeze(['src/presets/chord-sets.js']),
      // The Sounds stage (Simple slice 5): the sound library, its wording,
      // its workings and the stage itself, style sheet last.
      sounds: Object.freeze(['src/ui/dialogs.js', 'src/presets/chip-library.js', 'src/presets/sound-library.js', 'src/presets/sound-examples.js', 'src/ui/strings-sounds-en.js', 'src/ui/strings-mysounds-en.js', 'src/ui/sounds-model.js', 'src/ui/make-model.js', 'src/ui/my-sounds-model.js', 'src/ui/copy-model.js', 'src/ui/copy-sound.js', 'src/ui/strings-draw-en.js', 'src/ui/draw-wave-model.js', 'src/ui/draw-wave.js', 'src/ui/draw-wave.css', 'src/ui/make-sound.js', 'src/ui/my-sounds.js', 'src/ui/strings-sound-palette-en.js', 'src/ui/sound-palette-model.js', 'src/ui/sound-palette.js', 'src/ui/sound-palette.css', 'src/ui/sounds.js', 'src/ui/roll.css', 'src/ui/sounds.css', 'src/ui/my-sounds.css']),
      // The Start screen, the first lesson and the first-run tips (Simple
      // slice 8), with the style starters, the demo and example songs and
      // what they are made of.
      start: Object.freeze(['src/presets/chip-library.js', 'src/presets/sound-library.js', 'src/presets/beats.js', 'src/presets/chord-sets.js', 'src/presets/styles.js', 'src/presets/songs.js',
        'src/ui/strings-sounds-en.js', 'src/ui/sounds-model.js', 'src/ui/start-model.js', 'src/ui/strings-start-en.js', 'src/presets/starter-tunes.js', 'src/presets/purpose-starters.js', 'src/ui/strings-margin-en.js', 'src/ui/margin-model.js', 'src/ui/margin-notes.js', 'src/ui/start.js', 'src/ui/start.css']),
      // The Pro Chords stage, the Arpeggio Builder: wording, workings, stage, style sheet last. The dialogs
      // first: Simple opens the Builder in a box over the page (frame.js), as it does the Instrument Studio.
      chords: Object.freeze(['src/ui/dialogs.js', 'src/ui/strings-arp-en.js', 'src/ui/arp-model.js', 'src/ui/chords-stage.js', 'src/ui/chords-stage.css']),
      // The pure files of the notation group that the sound check's tab rule needs (a file shared by two groups is added once).
      tabcheck: Object.freeze(['src/notation/index.js', 'src/notation/drum-sound.js', 'src/notation/rhythm.js', 'src/notation/pitch.js', 'src/notation/frets.js', 'src/notation/tab.js', 'src/notation/tab-chords.js', 'src/notation/tab-entry.js', 'src/notation/score.js', 'src/notation/draw-model.js']),
      // The Pro Polish stage, the sound check: wording, stage, style sheet last (the check itself is the optimise group).
      polish: Object.freeze(['src/ui/strings-polish-en.js', 'src/ui/polish-stage.js', 'src/ui/polish-stage.css']),
      // The Pro Convert stage: the chip switch, the sound library and its workings, wording, workings, stage, style sheet last.
      convert: Object.freeze(['src/conversion/index.js', 'src/conversion/chip-switch.js', 'src/presets/chip-library.js', 'src/presets/sound-library.js', 'src/ui/strings-sounds-en.js', 'src/ui/sounds-model.js', 'src/ui/strings-mysounds-en.js', 'src/ui/my-sounds-model.js',
        'src/ui/strings-convert-en.js', 'src/ui/convert-model.js', 'src/ui/convert-stage.js', 'src/ui/convert-stage.css']),
      // The Pro lane view (the Arrange stage): wording, workings, view, style sheet last.
      arrange: Object.freeze(['src/ui/strings-lanes-en.js', 'src/ui/strings-song-en.js', 'src/ui/song-model.js', 'src/ui/order-list.js', 'src/ui/lane-model.js', 'src/ui/lanes.js', 'src/ui/lanes.css']),
      // The Song stage (Simple slice 6): its wording, its workings and the
      // stage itself, style sheet last.
      song: Object.freeze(['src/ui/strings-song-en.js', 'src/ui/strings-songs-en.js', 'src/ui/song-model.js', 'src/ui/song-stage.js', 'src/ui/roll.css', 'src/ui/song-stage.css']),
      // The Songs in this project screen (EDT-013, M4.25): wording, the Song stage's block workings (the clock),
      // the screen's workings, the screen, style sheet last.
      songs: Object.freeze(['src/ui/strings-songs-en.js', 'src/ui/song-model.js', 'src/ui/songs-model.js', 'src/ui/songs.js', 'src/ui/songs.css']),
      // The sound effects designer (SND-006, M4.25): wording, workings, the screen, style sheet last. Opened with the songs
      // and effects groups (its room reads the songs, its kinds and planner are the effects group's).
      sfx: Object.freeze(['src/ui/strings-sfx-en.js', 'src/ui/sfx-model.js', 'src/ui/sfx.js', 'src/ui/sfx.css']),
      // The first lesson and the first-run tips: after the Start screen's
      // files, when the lesson is started or the first stage after Start opens.
      lesson: Object.freeze(['src/ui/dialogs.js', 'src/ui/lesson.js']),
      // The lessons (docs/design/lessons.md): each lesson's song from its
      // starter tune, the lessons' data and wording, the checks and the
      // workings, with what the starter tunes are made of. No screen yet.
      lessons: Object.freeze(['src/presets/chip-library.js', 'src/presets/sound-library.js', 'src/presets/beats.js', 'src/presets/chord-sets.js', 'src/presets/styles.js', 'src/presets/songs.js',
        'src/ui/strings-sounds-en.js', 'src/ui/sounds-model.js', 'src/ui/start-model.js', 'src/ui/strings-start-en.js', 'src/presets/starter-tunes.js',
        'src/presets/lessons.js', 'src/ui/strings-lessons-en.js', 'src/ui/lesson-checks.js', 'src/ui/lessons-model.js']),
      // The dialogs (Find, the import report, Restore your work, Earlier
      // copies, the leave-unkept question and the shared dialog frame). Every
      // group whose files open one lists this file first; the start-up files
      // load it before they ask.
      dialogs: Object.freeze(['src/ui/dialogs.js']),
      // The backing chords' selector and See what moved, on their first use (Write starts without the dialogs).
      backingPick: Object.freeze(['src/ui/dialogs.js', 'src/ui/backing-pick.js']),
      // The clash fixes (Simple slice 9): what the planner fixed, and the
      // list. Loaded once the first screen is up, before the first edit.
      fixes: Object.freeze(['src/allocator/fixes.js', 'src/ui/fixes.js']),
      // The hover card (M4.11): the units, its wording, the design's help
      // entries and glossary, what a card says, then the card itself.
      help: Object.freeze(['src/ui/help/units.js', 'src/ui/strings-help-en.js', 'src/ui/help/registry-data.js', 'src/ui/help/glossary-data.js',
        'src/ui/help/help-model.js', 'src/ui/help/help-card.js', 'src/ui/help/help.css']),
      // Copy a sound (SND-010, SND-021, SND-022): reading a recording, the
      // notes and hits in it, a part taken out of a mix, and the chip's copy.
      analysis: Object.freeze(['src/analysis/index.js', 'src/analysis/dsp.js', 'src/analysis/notes.js', 'src/analysis/separate.js', 'src/analysis/copy-sound.js', 'src/analysis/draw-wave.js', 'src/platform/recording.js']),
      // The conversions: the AY and YM chip switch with its retune (CNV-001).
      conversion: Object.freeze(['src/conversion/index.js', 'src/conversion/chip-switch.js']),
      // Range fitting, the tuning optimiser, the sound quality check and
      // loudness balancing with automatic stereo
      // (Check my song loads it the first time it is pressed).
      optimise: Object.freeze(['src/optimise/index.js', 'src/optimise/range-tuning.js', 'src/optimise/check.js', 'src/engine/threads.js', 'src/optimise/balance.js']),
      // Sound effects (SND-006, VCH-011): the designer's workings, the
      // planner's room for an effect in each frame of each song, and the
      // effect bank and channel lists a game build carries.
      effects: Object.freeze(['src/core/effect-design.js', 'src/core/effect-kinds.js', 'src/core/effect-notes.js', 'src/allocator/effect-room.js', 'src/formats/effect-bank.js']),
      // Notation (M4.9): note values, spelling, tab frets and the score
      // model, then the drawing library (VexFlow, its font inside; the one
      // third-party file, vendor/vexflow/README.md) and our drawing of the
      // score with it.
      notation: Object.freeze(['src/ui/dialogs.js', 'src/notation/index.js', 'src/notation/drum-sound.js', 'src/notation/rhythm.js', 'src/notation/pitch.js', 'src/notation/frets.js', 'src/notation/tab.js', 'src/notation/tab-chords.js', 'src/notation/tab-entry.js', 'src/notation/score.js', 'src/notation/harmony.js',
        'src/notation/draw-model.js', 'src/notation/entry.js', 'src/notation/text-tab.js', 'vendor/vexflow/vexflow-bravura.js', 'src/notation/render.js', 'src/ui/strings-notation-en.js', 'src/ui/text-tab-flow.js', 'src/ui/print-model.js', 'src/ui/print.js', 'src/ui/score-choice.js', 'src/ui/notation-view.js', 'src/presets/chip-library.js', 'src/presets/sound-library.js', 'src/ui/tab-view.js', 'src/ui/print.css']),
      // The song features whose code loads on first use (ruled 9 December
      // 2026): sound lanes, moves, extra columns, the virtual channel and
      // the scene's features (SND-028);
      // start-up keeps only features.js. Loaded before the first plan of a
      // song that uses them (core.loadFeatureCode, core.readProjectReady)
      // and with every group whose screens or writers make or read them
      // (App.files.withFeatures: App.load loads it beside them).
      features: Object.freeze(['src/core/sound-lanes.js', 'src/core/moves.js', 'src/core/columns.js', 'src/core/virtual.js', 'src/core/scene.js', 'src/allocator/scene-plan.js']),
      players: Object.freeze(['src/players/index.js', 'src/players/stream-bin.js', 'src/players/compact-bin.js', 'src/players/compact-lite-bin.js', 'src/players/banks-bin.js'])
    })
  });

  // The loader for the onDemand lists (NFR-008, M4.17). A group's files are
  // added as ordinary script tags (a .css file as a stylesheet link), all at
  // once in the list's order, so the browser reads them side by side; a
  // script tag added with async = false runs in the order it was added. They
  // run from a folder as from a web address (no import(), no fetch).
  // load(group) gives a promise kept when every file of the group has run.
  // A group is loaded once; a file shared by two groups is added once, and
  // a group that needs a file another group is still loading waits for it.
  // If a file fails, its tag is taken away and the promise is broken, naming
  // the file; the files after it still run. Asking again tries what did not run.
  var LAYOUT_SHEET = /(^|\/)src\/ui\/(tablet|phone)\.css$/;
  var LAYOUT_LINKS = 'link[rel="stylesheet"][href$="src/ui/tablet.css"], link[rel="stylesheet"][href$="src/ui/phone.css"]';
  App.createLoader = function (doc, groups) {
    var adding = {};    // file -> its promise while loading or once run
    var pending = {};   // group -> its promise while loading or once done
    var done = {};      // group -> true once every file has run

    function addScript(src) {
      if (adding[src]) return adding[src];
      adding[src] = new Promise(function (resolve, reject) {
        // A style sheet is added as a link; anything else as a script.
        var sheet = /.css$/.test(src);
        // A sheet the page already links (the head script of index.html wrote it) has loaded: the parser waits for it.
        if (sheet && doc.querySelector && doc.querySelector('link[rel="stylesheet"][href="' + src + '"]')) { resolve(); return; }
        var el = doc.createElement(sheet ? 'link' : 'script');
        if (sheet) el.rel = 'stylesheet'; else el.async = false;
        el.addEventListener('load', function () { resolve(); });
        el.addEventListener('error', function () {
          if (el.parentNode) el.parentNode.removeChild(el);
          delete adding[src];
          reject(new Error('could not load ' + src));
        });
        if (sheet) el.href = src; else el.src = src;
        // The tablet and phone sheets come after every other sheet (their rules override the rest at
        // the same weight): a sheet loaded on first use goes in before them; they themselves go last.
        var layoutSheet = sheet && !LAYOUT_SHEET.test(src) && doc.querySelector ? doc.querySelector(LAYOUT_LINKS) : null;
        var into = layoutSheet ? layoutSheet.parentNode || doc.head : null;
        if (into && into.insertBefore) into.insertBefore(el, layoutSheet);
        else doc.head.appendChild(el);
      });
      return adding[src];
    }

    function load(group) {
      if (pending[group]) return pending[group];
      var list = groups[group];
      if (!list) return Promise.reject(new Error('no such group of files: ' + group));
      pending[group] = Promise.all(list.map(addScript)).then(function () { done[group] = true; }, function (e) {
        delete pending[group];
        throw e;
      });
      return pending[group];
    }

    return { load: load, loaded: function (group) { return !!done[group]; } };
  };

  var appLoader = null;
  function appLoaderNow() {
    if (!appLoader) appLoader = App.createLoader(window.document, App.files.onDemand);
    return appLoader;
  }
  // A group in App.files.withFeatures comes with the features group, its
  // tags added first (they run in the order added).
  App.load = function (group) {
    var loader = appLoaderNow();
    if (App.files.withFeatures.indexOf(group) === -1) return loader.load(group);
    return Promise.all([loader.load('features'), loader.load(group)]).then(function () {});
  };
  App.loaded = function (group) { return appLoader ? appLoader.loaded(group) : false; };

  // The style sheets the first screen needs beyond the frame's own: the group for the layout this window
  // starts in ('' on a desktop screen). The same rule as layoutFor in src/ui/layout.js (a test checks the two
  // agree). This file runs first of the deferred scripts, so the sheets are linked in the head before the
  // interface is built, and the browser holds the first picture until they have loaded.
  App.touchGroupFor = function (w, h, coarse, anyFine) {
    // Sideways only: a screen taller than wide is measured as it is when turned (layoutFor).
    var width = w > h ? w : h;
    var height = w > h ? h : w;
    // Two layouts, as layoutFor: a computer window from 1280 x 600 is a desktop, every other screen a tablet; nothing
    // is laid out as a phone (UIX-001; D0k, 29 December 2026).
    return width < 1280 || height < 600 || (coarse && !anyFine) ? 'tablet' : '';
  };
  (function () {
    var w = window;
    if (!w.document || !w.document.head || !(w.innerWidth > 0)) return;
    // Only the app's own page has these sheets beside it (their paths are from index.html); a page that only borrows
    // this file (a test's proof page) has no #app and links none (QAL-001: no load that cannot succeed).
    if (!w.document.getElementById || !w.document.getElementById('app')) return;
    var coarse = !!(w.matchMedia && w.matchMedia('(pointer: coarse)').matches);
    var anyFine = !!(w.matchMedia && w.matchMedia('(any-pointer: fine)').matches);
    var group = App.touchGroupFor(w.innerWidth, w.innerHeight, coarse, anyFine);
    if (group) App.load(group).catch(function () { /* the frame asks again when it measures */ });
  })();

  // 'folder' when index.html was opened from a folder (file://), 'site' when
  // it came from a web address. Features work the same in both; this is for
  // the few things that only exist on a site, such as installing as an app.
  App.runningFrom = function (protocol) {
    var p = protocol || (window.location && window.location.protocol) || 'file:';
    return p === 'http:' || p === 'https:' ? 'site' : 'folder';
  };
})();
