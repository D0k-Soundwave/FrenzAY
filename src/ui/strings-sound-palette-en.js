// SPDX-License-Identifier: GPL-3.0-or-later
// The wording of the sound palette and of a sound for every note, in English (SND-034, EDT-027): the
// palette card at the right of every edit view and on the Sounds page, giving notes a sound by drag, by
// tap and by menu, the preview, and how a note's own sound is named. The words are the boards'. Every
// id with a ".help" twin is the hover card's title and sentence.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  ui.addStrings('en', {
    // ---- the card
    'spal.title': 'Sound palette',
    'spal.title.sounds': 'Your palette',
    'spal.count': '{n} sounds',
    'spal.count.one': '1 sound',
    'spal.hint': 'Drag a sound onto notes, or tap a note, then a sound.',
    'spal.hint.hit': 'Drag a sound onto a hit or a chosen group, or tap a hit, then a sound.',
    'spal.hint.sounds': 'The song\'s sounds. They show at the right of every edit view.',
    'spal.hint.pro': 'Drag a sound onto a cell or a chosen block, or choose cells, then click a sound.',
    'spal.hint.pro-own': 'A cell with its own sound shows the number in the sound\'s colour and a dot.',
    'spal.empty': 'No sounds in the palette yet. Add one on the Sounds page.',
    'spal.play': 'Play',
    'spal.play.label': 'Play {sound}',
    'spal.add': 'Add a sound',
    'spal.remove': 'Remove',
    'spal.save': 'Save set-up',
    'spal.load': 'Load set-up',
    'spal.usual': 'usual for {part}',
    'spal.setup': 'Set-up: {name}. Saved inside your song, so the song always has every sound it plays.',
    'spal.setup.none': 'Saved inside your song, so the song always has every sound it plays.',
    'spal.badge.buzz': 'buzz',
    'spal.badge.hiss': 'hiss',
    'spal.add.sounds': 'More sounds on the Sounds page',
    'spal.add.drums': 'Drums of the kit',
    'spal.tab.sounds': 'Sounds',
    'spal.tab.beats': 'Beats',
    'spal.options': 'Options',
    'beats.help.tab': 'Beats tab',
    'beats.help.tab.help': 'The palette\'s ready-made drum beats, with the beats you have chosen for this song.',
    'beats.help.options': 'Palette options',
    'beats.help.options.help': 'Suit the beat to the tempo, keep beats in set-ups, or empty the palette.',
    'spal.buzz-note': 'Only one buzz sound can play at a time. If two overlap, {app} plays the quieter one with its Lite version and tells you.',

    // ---- the Sounds page
    'spal.card.add': '+ Add',
    'spal.card.in': 'In palette',
    'spal.card.in.help': 'In palette: tap to take it out',
    'spal.card.add.help': 'Add puts a sound in',
    'spal.card.add.label': 'Add {sound} to the palette',
    'spal.card.in.label': '{sound} is in the palette; take it out',
    'spal.double.title': 'Double-click',
    'spal.double.line': 'a sound to put it in your palette. Double-click one that is already in it to take it out. One click still uses it for the selected part, and + Add and In palette work as before.',
    'spal.double.out': 'Double-click again: takes {sound} out of the palette. Notes already using it keep it.',
    'spal.double.in': 'Double-click: put {sound} in the palette.',

    // ---- giving notes a sound
    'spal.drop.one': 'Drop to give this {what} the {sound} sound',
    'spal.drop.many': 'Drop to give these {n} {what} the {sound} sound',
    'spal.drop.body': 'Only their sound changes. Their notes, times and lengths stay. Esc cancels; Undo puts it back.',
    'spal.drop.body.one': 'Only its sound changes. Its note, time and length stay. Esc cancels; Undo puts it back.',
    'spal.preview.one': 'You are hearing the {what} once in {sound}. Let go on it to keep it; let go anywhere else and nothing changes. Esc cancels; Undo puts it back.',
    'spal.preview.many': 'You are hearing the {n} {what} once in {sound}. Let go on them to keep it; let go anywhere else and nothing changes. Esc cancels; Undo puts it back.',
    'spal.hearing': 'Hearing: {sound}',
    'spal.what.note': 'note',
    'spal.what.notes': 'notes',
    'spal.what.hit': 'hit',
    'spal.what.hits': 'hits',
    'spal.what.cell': 'cell',
    'spal.what.cells': 'cells',
    'spal.onto.one': 'Drop to give the {n} chosen {what} the {sound} sound',
    'spal.menu.sound': 'Sound',
    'spal.menu.usual': 'Use {part}\'s sound',
    'spal.menu.other': 'Choose another sound...',
    'spal.menu.other.hint': 'Sounds',
    'spal.menu.sound.help': 'Gives the chosen notes a sound of their own from the palette. The part keeps its usual sound.',

    // ---- the Selected note panel
    'spal.note.sound': 'Sound',
    'spal.note.own': 'Only this note. {part} plays {usual}. ',
    'spal.note.own.hit': 'Only this hit. {part} plays {usual}. ',
    'spal.note.own.use': 'Use {part}\'s sound',
    'spal.note.pick': 'Pick a sound from the palette to change it.',
    'spal.note.group': 'All {n} play {sound}. Drop a sound on them to change it.',
    'spal.note.mixed': 'The {n} play different sounds. Drop a sound on them to change it.',
    'spal.tab': 'Palette',
    'spal.drawer.setup': '{name}, saved inside your song',
    'spal.strip': '{note} on {sound} ({part} plays {usual})',
    'spal.chosen': '{n} notes chosen',
    'spal.note.shown': 'Sound shown',
    'spal.note.tag': 'Own sound: {sound}',
    'spal.note.hover': 'Sound: {sound} (this {what} only; {part} plays {usual})',
    'spal.hit.hover': 'Sound: {sound} (this hit only; the {kit} plays its own {drum})',
    'spal.note.hover.usual': 'Sound: {sound} ({part}\'s usual)',

    // ---- what is said
    'spal.notice.given': '{n} {what} now play {sound}.',
    'spal.notice.given.one': 'The {what} now plays {sound}.',
    'spal.notice.cleared': '{n} {what} play {part}\'s sound again.',
    'spal.notice.cleared.one': 'The {what} plays {part}\'s sound again.',
    'spal.notice.wrong.tone': 'That sound is for the Tune, the Chords and the Bass, not for drums.',
    'spal.notice.wrong.drum': 'That sound is for drum hits, not for notes.',
    'spal.notice.kept': '{sound} is out of the palette. Notes already using it keep it.',
    'spal.notice.in': '{sound} is in the palette.',
    'spal.notice.saved': 'Set-up saved: {name}.',
    'spal.notice.loaded': 'Set-up loaded: {name}.',
    'spal.notice.bad': 'That file is not a sound set-up.',
    'spal.notice.choose': 'Choose a note or a group first, then a sound.',
    'spal.notice.sounds': 'Pick a sound on the Sounds page and press + Add; it will be in the palette.',
    'spal.help.palette': 'Sound palette',
    'spal.help.palette.help': 'The sounds this song plays. Drag one onto a note, a drum hit or a chosen group to give it that sound; or choose notes, then click a sound. The part keeps its usual sound.',
    'spal.help.item': 'Palette sound',
    'spal.help.item.help': 'A sound in the song\'s palette. Drag it onto notes to give them this sound; click it with notes chosen to do the same; Play to hear it.',
    'spal.help.play': 'Play a palette sound',
    'spal.help.play.help': 'Hears the sound once.',
    'spal.help.add': 'Add a sound',
    'spal.help.add.help': 'Puts another sound in the palette: a drum of the kit, or one from the Sounds page.',
    'spal.help.remove': 'Remove',
    'spal.help.remove.help': 'Takes the chosen sound out of the palette. Notes already using it keep it.',
    'spal.help.save': 'Save set-up',
    'spal.help.save.help': 'Saves the palette as a file that loads into any song.',
    'spal.help.load': 'Load set-up',
    'spal.help.load.help': 'Loads a saved palette into this song.',
    'spal.help.own-note': 'Note with its own sound',
    'spal.help.own-note.help': 'This note plays a sound of its own; its part keeps its usual sound.',
    'spal.help.card': 'Palette button',
    'spal.help.card.help': 'Puts the sound in the song\'s palette, or takes it out. Notes already using it keep it.',
    'history.step.note-sound': 'Change sound of notes',
    'history.step.palette': 'Change sound palette',

    // ---- ready-made beats (SND-034; boards desktop-162, 163, 165, tablet-134, 135). Ids marked stand-in have no board wording yet.
    // ---- the Beats tab
    'beats.hint': 'Ready-made drum beats. They play at your song\'s tempo, {bpm} bpm. Drag one onto the Drums box, or choose Use.',
    'beats.hint.sounds': 'Ready-made drum beats. They play at your song\'s tempo, {bpm} bpm. Add the ones you want to your palette.',   // stand-in
    'beats.find': 'Find a beat, a style or a feel',
    'beats.in': 'In your palette',
    'beats.all': 'All beats by style',
    'beats.count': '{n} beats',
    'beats.count.one': '1 beat',
    'beats.more': 'and {n} more in {style}',
    'beats.in-empty': 'No beats in your palette yet. Add one from the styles below.',   // stand-in
    'beats.none': 'No beat matches that. Try a style such as Rock, or a feel such as fast.',   // stand-in
    'beats.play': 'Play',
    'beats.play.label': 'Play {beat}',
    'beats.use': 'Use',
    'beats.use.label': 'Use {beat} in the Drums box',   // stand-in
    'beats.add': '+ Add',
    'beats.add.label': 'Add {beat} to the palette',
    'beats.in.label': '{beat} is in the palette; take it out',
    'beats.notice.in': '{beat} is in your palette.',   // stand-in
    'beats.notice.out': '{beat} is out of your palette.',   // stand-in
    'beats.notice.used': '{beat} is in the Drums box.',   // stand-in
    'beats.notice.used.version': '{beat}, {version}, is in the Drums box.',   // stand-in
    'beats.notice.cleared': 'The Drums box is empty. Undo puts the hits back.',   // stand-in

    // ---- the options (board desktop-163)
    'beats.options.title': 'Palette options',
    'beats.options.suit': 'Suit the beat to the tempo',
    'beats.options.suit.text': 'Off by default. When on, a beat picks the version that fits your tempo: a half-time feel when the song is very fast, a busier one when it is very slow. Your own edits are never changed.',
    'beats.options.keep': 'Keep beats in set-ups',
    'beats.options.keep.text': 'Save set-up and Load set-up include the chosen beats along with the sounds.',
    'beats.options.empty': 'Empty the palette...',
    'beats.empty.title': 'Empty the palette?',   // stand-in
    'beats.empty.body': 'This takes every sound and every beat out of the palette. Sounds that notes play stay in the song. Undo puts it back.',   // stand-in
    'beats.empty.yes': 'Empty it',   // stand-in
    'beats.empty.no': 'Keep it',   // stand-in

    // ---- the version a beat plays at the song's tempo
    'beats.version.half': 'half-time',
    'beats.version.busy': 'busier',
    'beats.label.version': '{beat}, {version}',
    'beats.why.half': '{beat}, half-time: the tempo is very fast ({bpm} bpm), so the beat plays at half the speed. Your own edits are never changed. Switch Suit the beat to the tempo off and the beat plays as written.',   // stand-in
    'beats.why.busy': '{beat}, busier: the tempo is very slow ({bpm} bpm), so the beat fills in more. Your own edits are never changed. Switch Suit the beat to the tempo off and the beat plays as written.',   // stand-in

    // ---- dragging a beat onto the Drums box (board desktop-162)
    'beats.drop.title': 'Drop to use {beat} in the Drums box',
    'beats.drop.body': 'It plays at the tempo of your song, {bpm} bpm, and replaces {old} in this block. Undo puts it back.',
    'beats.drop.body.new': 'It plays at the tempo of your song, {bpm} bpm, and fills this block. Undo puts it back.',   // stand-in
    'beats.drop.body.mine': 'It plays at the tempo of your song, {bpm} bpm, and replaces the hits in this block. Undo puts it back.',   // stand-in

    // ---- the beat card on the Drums page (board desktop-165)
    'beats.card.label': 'Beat',
    'beats.card.mine': 'Your own hits',   // stand-in
    'beats.card.none': 'No beat yet',   // stand-in
    'beats.card.in': 'in your palette',
    'beats.card.out': 'not in your palette',   // stand-in
    'beats.card.plays': 'plays at {bpm} bpm',
    'beats.card.pick': 'Pick another beat',
    'beats.card.clear': 'Clear the grid',
    'beats.card.text': 'Drag a beat from the palette\'s Beats tab onto this grid, or choose Pick another beat. A beat fills the grid; you can change any box afterwards, and those changes stay. Suit the beat to the tempo is {state} (it is in the palette\'s Options).',
    'beats.card.state.off': 'off',
    'beats.card.state.on': 'on',   // stand-in
    'beats.card.own': 'A hit with a dot has its own sound. Drag a sound from the palette onto a hit, or onto a chosen group of hits.',   // stand-in

    // ---- hover help
    'beats.help.panel': 'Beats',
    'beats.help.panel.help': 'Ready-made drum patterns by style. Drag one onto the Drums box, or choose it and press Use. A beat fills the grid; the boxes can be changed afterwards.',
    'beats.help.find': 'Find a beat',
    'beats.help.find.help': 'Type a beat\'s name, a style or a feel such as fast or gentle.',
    'beats.help.item': 'Beat',
    'beats.help.item.help': 'A ready-made drum beat. Drag it onto the Drums box, or choose it and press Use. Double-click puts it in the palette or takes it out.',
    'beats.help.play': 'Play a beat',
    'beats.help.play.help': 'Hears the beat once at your song\'s tempo.',
    'beats.help.use': 'Use this beat',
    'beats.help.use.help': 'Fills the Drums box of this block with the beat. Undo puts the old hits back.',
    'beats.help.add': 'Palette button',
    'beats.help.add.help': 'Puts the beat in the song\'s palette, or takes it out.',
    'beats.help.group': 'Style',
    'beats.help.group.help': 'Opens or closes this style\'s beats.',
    'beats.help.card': 'The beat in this block',
    'beats.help.card.help': 'The ready-made beat the Drums box holds, and the way to pick another or clear the grid.'
  });
})();
