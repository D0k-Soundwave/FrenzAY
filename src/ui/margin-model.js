// SPDX-License-Identifier: GPL-3.0-or-later
// The margin notes of the example songs (Simple view, simple-mode.md
// section 6): which notes each song has, what each linked word points at,
// and how a note's text is split into plain words and links. The notes
// themselves are in strings-margin-en.js under example.<song>.<n>.
//
// A note's text marks a link as [words](target). A target is a key of
// TARGETS, or sound:<id> for a card of the Sounds stage.
//
// Pure: no page.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // How many notes each song has, by the song's id (the demo is 'demo').
  var COUNTS = {
    'demo': 3, 'ode-to-joy': 2, 'irish-washerwoman': 2, 'wiegenlied': 2, 'toccata': 2, 'infernal-galop': 2,
    'envelope-dance': 2, 'neon-drive': 2, 'cold-city': 2, 'deep-space': 2, 'red-alert': 2, 'press-start': 2,
    'level-1': 2, 'boss-fight': 2
  };

  // What a link opens: the stage, the controls to light (the first one on
  // screen wins), and a control to press first when it is behind another.
  var TARGETS = {
    'stage-song': { stage: 'song', find: ['[data-help="simple.song-summary"]', '[data-help="simple.block"]'] },
    'stage-sounds': { stage: 'sounds', find: ['[data-help="simple.find-sound"]', '[data-help="simple.sound-card"]'] },
    'tempo-flag': { stage: 'write', find: ['[data-help="tempo.flag"]', '[data-help="simple.tempo"]'] },
    'room': { stage: 'write', find: ['[data-help="room.legend"]'] },
    'key-time': { stage: 'write', find: ['[data-help="simple.key"]'] },
    'chord-track': { stage: 'write', find: ['[data-help="simple.chord-track"]'] },
    'fill': { stage: 'write', find: ['[data-help="simple.fill"]'] },
    'beats': { stage: 'write', find: ['[data-help="simple.beats"]'] },
    'repeat': { stage: 'write', find: ['[data-help="simple.repeat"]'] },
    'tap-tempo': { stage: 'write', find: ['[data-help="tempo.tap"]'], open: '[data-help="simple.tempo"]' },
    'repeats-from': { stage: 'song', find: ['[data-help="simple.repeats-from"]'] },
    'kit': { stage: 'sounds', find: ['[data-help="simple.change-kit"]'] },
    'chord-for-bar': { stage: 'write', find: ['[data-help="simple.chord"]'] },
    'describe': { stage: 'sounds', find: ['[data-help="sounds.make.new"]'] },
    'envelope': { stage: 'sounds', find: ['[data-help="simple.badge.buzz"]', '[data-help="simple.find-sound"]'] },
    'move-up': { stage: 'write', find: ['[data-help="roll.movement"]', '[data-help="chips.pick"]'] }
  };

  function has(songId) { return Object.prototype.hasOwnProperty.call(COUNTS, songId); }

  // The string ids of a song's notes, in order; [] for a song with none.
  function noteIds(songId) {
    var ids = [];
    if (!has(songId)) return ids;
    for (var i = 1; i <= COUNTS[songId]; i++) ids.push('example.' + songId + '.' + i);
    return ids;
  }

  // What a link points at: { stage, find, open } or null.
  function target(key) {
    if (typeof key !== 'string') return null;
    if (key.indexOf('sound:') === 0) {
      // sound: the sound's id, so a card not on the family shown is found by opening its own family.
      var id = key.slice(6).replace(/[^A-Za-z0-9_-]/g, '');
      return { stage: 'sounds', sound: id, find: ['[data-sound="' + id + '"]', '[data-help="simple.find-sound"]'] };
    }
    return Object.prototype.hasOwnProperty.call(TARGETS, key) ? TARGETS[key] : null;
  }

  // 'Use [Saw](sound:saw) now' -> [{ text: 'Use ' }, { text: 'Saw', link: 'sound:saw' }, { text: ' now' }]
  function parse(text) {
    var out = [];
    var re = /\[([^\]]+)\]\(([^)]+)\)/g;
    var at = 0, m;
    while ((m = re.exec(text)) !== null) {
      if (m.index > at) out.push({ text: text.slice(at, m.index) });
      out.push({ text: m[1], link: m[2] });
      at = m.index + m[0].length;
    }
    if (at < text.length) out.push({ text: text.slice(at) });
    return out;
  }

  ui.marginModel = { COUNTS: COUNTS, TARGETS: TARGETS, noteIds: noteIds, target: target, parse: parse };
})();
