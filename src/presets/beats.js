// SPDX-License-Identifier: CC0-1.0
// The drum grid's Beats menu (Simple slice 4; BGN-008: at least 24 beats):
// the 25 beats of docs/design/presets/beats.md, version 1, 23 November 2026.
// Drum rhythms in common styles, none copied from a recording. This beat
// data is CC0 1.0: it becomes part of users' songs (docs/09-licensing.md).
//
// One line per drum role, one character a step: X accent, x normal, o soft,
// . nothing. Roles: K kick, S snare, H closed hi-hat, O open hi-hat, P clap,
// R ride, T high tom, L low tom, C crash; each kit plays a role it lacks as
// its nearest drum (core.resolveDrum). `steps` is steps a bar (16, or 12 for
// 3/4, 6/8 and the swing beat); a 2-bar beat's lines run on into the
// second bar. Loaded the first time the Beats menu opens.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var presets = App.presets = App.presets || {};

  function beat(id, name, lines, steps, bars) {
    return { id: id, name: name, steps: steps || 16, bars: bars || 1, lines: lines };
  }

  presets.beats = {
    // The drum each role letter names.
    ROLES: { K: 'kick', S: 'snare', H: 'hat', O: 'openHat', P: 'clap', R: 'ride', T: 'highTom', L: 'lowTom', C: 'crash' },
    groups: [
      { id: 'rock', name: 'Rock', beats: [
        beat('rock-1', 'Rock 1', { K: 'X.......x.x.....', S: '....X.......X...', H: 'x.x.x.x.x.x.x.x.' }),
        beat('rock-2', 'Rock 2', { K: 'X..x..x.X..x....', S: '....X.......X...', H: 'xoxoxoxoxoxoxoxo' }),
        beat('rock-half', 'Rock half-time', { K: 'X.........x.....', S: '........X.......', H: 'x.x.x.x.x.x.x.x.' }),
        beat('metal-1', 'Metal 1', { K: 'XxXxXxXxXxXxXxXx', S: '....X.......X...', C: 'X...............' })
      ] },
      { id: 'disco', name: 'Disco and dance', beats: [
        beat('disco-1', 'Disco 1', { K: 'X...x...X...x...', S: '....X.......X...', H: 'x...x...x...x...', O: '..x...x...x...x.' }),
        beat('disco-2', 'Disco 2', { K: 'X...x...X...x...', P: '....X.......X...', H: 'xoxoxoxoxoxoxoxo', O: '..x...x...x...x.' }),
        beat('four-floor', 'Four on the floor', { K: 'X...X...X...X...', P: '....X.......X...', H: 'x.x.x.x.x.x.x.x.', O: '..x...x...x...x.' })
      ] },
      { id: 'break', name: 'Breakbeat and groove', beats: [
        beat('break-1', 'Breakbeat 1', { K: 'X......x..x.....', S: '....X..o.o..X..o', H: 'x.x.x.x.x.x.x.x.' }),
        beat('break-2', 'Breakbeat 2', { K: 'X.....x...X.....', S: '....X.......X.o.', H: 'xoxoxoxoxoxoxoxo' }),
        beat('swing', 'Swing', { K: 'X.....X.....', S: '...X.....X..', R: 'x.xx.xx.xx.x' }, 12),
        beat('one-drop', 'One drop', { K: '........X.......', S: '........X.......', H: 'x.x.x.x.x.x.x.x.' }),
        beat('dnb-1', 'Drum and bass 1', { K: 'X.........X.....', S: '....X.......X...', H: 'x.x.x.x.x.x.x.x.' }),
        beat('dnb-2', 'Drum and bass 2', {
          K: 'X.........X.....' + 'X.x.......X.....',
          S: '....X..o.o..X...' + '....X.......X.oo',
          H: 'x.x.x.x.x.x.x.x.' + 'x.x.x.x.x.x.x.x.'
        }, 16, 2),
        beat('funk-1', 'Funk 1', { K: 'X..x..x...x..x..', S: '....X..o.o..X..o', H: 'xxxxxxxxxxxxxxxx' }),
        beat('ska', 'Ska', { K: 'X.......X.......', S: '....X.......X...', H: '..x...x...x...x.' })
      ] },
      { id: 'game', name: 'Game loops', beats: [
        beat('game-1', 'Game loop 1', { K: 'X...X...X...X...', S: '....X.......X...', H: '.x.x.x.x.x.x.x.x' }),
        beat('game-2', 'Game loop 2', { K: 'X..x..X...x..x..', S: '....X.......X...', H: 'x.x.x.x.x.x.x.x.' })
      ] },
      { id: 'other', name: 'Other metres and gentle styles', beats: [
        beat('march', 'March', { K: 'X.......X.......', S: 'x.x.xxx.x.x.xxx.' }),
        beat('waltz', 'Waltz', { K: 'X...........', S: '....x...x...', H: 'x.x.x.x.x.x.' }, 12),
        beat('jig', 'Jig', { K: 'X.....X.....', S: '...o.....o..', H: 'x.x.x.x.x.x.' }, 12),
        beat('lullaby', 'Lullaby', { K: 'X...............', H: '....o.......o...' }),
        beat('spooky-walk', 'Spooky walk', { K: 'X.......x.......', L: '....x.......x...', O: '..............o.' }),
        beat('shuffle', 'Shuffle', { K: 'X.....X.....', S: '...X.....X..', H: 'x.xx.xx.xx.x' }, 12),
        beat('lofi-swing', 'Lo-fi swing', { K: 'X.....x.X...', S: '...X.....X..', H: 'x.ox.ox.ox.o' }, 12)
      ] },
      { id: 'synth', name: 'Synthwave and darkwave', beats: [
        beat('synthwave-1', 'Synthwave 1', { K: 'X...X...X...X...', S: '....X.......X...', H: 'xoxoxoxoxoxoxoxo' }),
        beat('synthwave-2', 'Synthwave 2', {
          K: 'X.......X.x.....' + 'X.......X.x.....',
          S: '........X.......' + '........X.......',
          H: 'x.x.x.x.x.x.x.x.' + 'x.x.x.x.x.x.x.x.',
          T: '................' + '..........x.x.xx'
        }, 16, 2),
        beat('darkwave-1', 'Darkwave 1', { K: 'X.......X.......', S: '....X.......X...', R: 'x.x.x.x.x.x.x.x.' }),
        beat('sci-fi-pulse', 'Sci-fi pulse', { K: 'X.......X.......', S: '....X.......X...', H: 'xxxxxxxxxxxxxxxx' }),
        beat('darkwave-2', 'Darkwave 2', { K: 'X...X...X...X...', S: '....X.......X...', H: 'x.x.x.x.x.x.x.x.', L: '..............x.' })
      ] },
      { id: 'fills', name: 'Fills', beats: [
        beat('snare-roll', 'Snare roll', { K: 'X...............', S: '....X...X.x.xxXX' }),
        beat('tom-run', 'Tom run', { K: 'X...............', T: '........xx..xx..', L: '..........xx..xx' }),
        beat('build-up', 'Build-up', { K: 'X.x.x.x.x.x.x.x.', S: '....x...x.x.xxXX' }),
        beat('crash-in', 'Crash in', { C: 'X...............', K: 'X.......x.......', S: '....X.......X...' }),
        beat('synth-tom-fill', 'Synth tom fill', { K: 'X...............', T: '........x.x.x.xx', L: '............x.xx' })
      ] }
    ]
  };
})();
