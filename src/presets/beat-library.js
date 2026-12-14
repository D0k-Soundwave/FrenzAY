// SPDX-License-Identifier: CC0-1.0
// The ready-made beats of the sound palette's Beats tab (SND-034): the widest set of drum patterns
// the app holds, by style. Each is written for the song's drum kit as drum-box hits, in the same
// line form as the Beats menu of the drum grid (presets/beats.js): one line per drum role, one
// character a step: X accent, x normal, o soft, . nothing. Roles: K kick, S snare, H closed hat,
// O open hat, P clap, R ride, T high tom, L low tom, C crash, M rim click; a kit plays a role it
// lacks as its nearest drum (core.resolveDrum). `steps` is the steps in a bar (16, or 12 for the
// triplet feels and 3/4); a 2-bar beat's lines run on into the second bar.
//
// The versions that suit a tempo (half-time, busier) are not written out here: ui.beatModel makes
// them from each beat (beats flagged `fixed`, fills and endings, play as written).
//
// Every pattern is rhythm in common styles, written fresh: none is copied from a recording. This
// data is CC0 1.0: it becomes part of users' songs (docs/09-licensing.md).
// Loaded the first time the Beats tab opens.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var presets = App.presets = App.presets || {};

  function slug(name) { return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  // B(name, 'K X...', 'S ..X.', ..., { steps: 12, bars: 2, tags: 'words', fixed: true })
  function B(name) {
    var lines = {};
    var opts = {};
    for (var i = 1; i < arguments.length; i++) {
      var a = arguments[i];
      if (typeof a === 'string') lines[a.charAt(0)] = a.slice(2); else opts = a;
    }
    return { id: slug(name), name: name, steps: opts.steps || 16, bars: opts.bars || 1, lines: lines, tags: opts.tags || '', fixed: !!opts.fixed };
  }
  var T12 = { steps: 12 };
  function two(tags) { return { bars: 2, tags: tags || '' }; }
  function t12(tags) { return { steps: 12, tags: tags || '' }; }

  var groups = [
    { id: 'rock', name: 'Rock', feel: 'straight backbeat guitar band', beats: [
      B('Rock 1', 'K X.......x.x.....', 'S ....X.......X...', 'H x.x.x.x.x.x.x.x.', { tags: 'basic simple' }),
      B('Rock 2', 'K X..x..x.X..x....', 'S ....X.......X...', 'H xoxoxoxoxoxoxoxo', { tags: 'busy' }),
      B('Half-time rock', 'K X.........x.....', 'S ........X.......', 'H x.x.x.x.x.x.x.x.', { tags: 'slow heavy laid back' }),
      B('Driving eighths', 'K X.x.X.x.X.x.X.x.', 'S ....X.......X...', 'H x.x.x.x.x.x.x.x.', { tags: 'driving energetic' }),
      B('Punk gallop', 'K X.xxX.xxX.xxX.xx', 'S ....X.......X...', 'H x.x.x.x.x.x.x.x.', { tags: 'fast aggressive' }),
      B('Classic backbeat', 'K X.....x.X.......', 'S ....X.......X...', 'H x.x.x.x.x.x.x.x.', { tags: 'steady' }),
      B('Stadium stomp', 'K X.X.....X.X.....', 'P ....X.......X...', { tags: 'crowd clap anthem' }),
      B('Rock ride', 'K X.......X.x.....', 'S ....X.......X...', 'R x.x.x.x.x.x.x.x.', { tags: 'big chorus' }),
      B('Open hat rock', 'K X..x..x.X..x....', 'S ....X.......X...', 'H x.x.x.x.x.x.x.x.', 'O ......o.......o.', { tags: 'loose' }),
      B('Pop rock', 'K X.......X.x.....', 'S ....X.......X..o', 'H x.x.x.x.x.x.x.x.', 'C X...............', { tags: 'bright radio' }),
      B('Rock shuffle', 'K X.....x.X...', 'S ...X.....X..', 'R x.xx.xx.xx.x', t12('swing triplet blues')),
      B('Garage rock', 'K X.x...x.X.....x.', 'S ....X.......X...', 'H xxxxxxxxxxxxxxxx', { tags: 'raw loud' }),
      B('Rock ballad', 'K X.......X..x....', 'S ....X.......X...', 'R x...x...x...x...', { tags: 'gentle slow' }),
      B('Rock with a fill', 'K X.......X.x.....' + 'X.....x.X.......', 'S ....X.......X...' + '....X.......XXXX', 'H x.x.x.x.x.x.x.x.' + 'x.x.x.x.x.x.....', 'C ................' + '............X...', two('two bars fill'))
    ] },
    { id: 'pop', name: 'Pop and dance', feel: 'bright club radio', beats: [
      B('Disco 1', 'K X...x...X...x...', 'S ....X.......X...', 'H x...x...x...x...', 'O ..x...x...x...x.', { tags: 'glitter' }),
      B('Disco 2', 'K X...x...X...x...', 'P ....X.......X...', 'H xoxoxoxoxoxoxoxo', 'O ..x...x...x...x.', { tags: 'glitter' }),
      B('Four on the floor', 'K X...X...X...X...', 'P ....X.......X...', 'H x.x.x.x.x.x.x.x.', 'O ..x...x...x...x.', { tags: 'club steady' }),
      B('Pop backbeat', 'K X.......X.x.....', 'S ....X.......X...', 'H x.x.x.x.x.x.x.x.', 'P ....o.......o...', { tags: 'radio' }),
      B('Dance clap', 'K X...X...X...X...', 'P ....X.......X...', 'H x.x.x.x.x.x.x.x.', { tags: 'simple floor' }),
      B('Euro pop', 'K X...X...X...X...', 'S ....X.......X...', 'H xoxoxoxoxoxoxoxo', 'C X...............', { tags: 'bright' }),
      B('Eurodance', 'K X...X...X...X...', 'S ....X.......X.x.', 'H x.x.x.x.x.x.x.x.', 'O ..x...x...x...x.', { tags: 'fast 90s' }),
      B('Hi-NRG', 'K X.x.X.x.X.x.X.x.', 'P ....X.......X...', 'O ..x...x...x...x.', { tags: 'fast driving' }),
      B('Boogie', 'K X.....x.X.....x.', 'S ....X.......X...', 'H xoxoxoxoxoxoxoxo', { tags: 'groove 80s' }),
      B('Offbeat house', 'K X...X...X...X...', 'P ....x.......x...', 'O ..X...X...X...X.', { tags: 'club' }),
      B('Pop ballad', 'K X.....x.......x.', 'S ........X.......', 'H x...x...x...x...', { tags: 'gentle slow' }),
      B('Synth pop', 'K X.......X.X.....', 'P ....X.......X...', 'H x.x.x.x.x.x.x.x.', { tags: '80s' })
    ] },
    { id: 'funk', name: 'Funk and soul', feel: 'groove sixteenths ghost notes', beats: [
      B('Funk 1', 'K X..x..x...x..x..', 'S ....X..o.o..X..o', 'H xxxxxxxxxxxxxxxx'),
      B('Funk 2', 'K X.....x...X...x.', 'S ....X..o.o..X..o', 'H xxxxxxxxxxxxxxxx'),
      B('Funk sixteenths', 'K X..x.x....x..x..', 'S ....X..o.o..X.o.', 'H xoxoxoxoxoxoxoxo', { tags: 'busy' }),
      B('Soul backbeat', 'K X.......X.....x.', 'S ....X.......X...', 'H x.x.x.x.x.x.x.x.', { tags: 'warm' }),
      B('Motown stomp', 'K X.x.X.x.X.x.X.x.', 'S ....X.......X...', 'H xxxxxxxxxxxxxxxx', { tags: 'tambourine 60s' }),
      B('Go-go', 'K X.....x...x...x.', 'S ....X.......X.o.', 'L ..x...x...x...x.', { tags: 'percussion bounce' }),
      B('Slow soul', 'K X.....x.....', 'S ...X.....X..', 'R x..x..x..x..', t12('twelve eight slow')),
      B('Ghost-note funk', 'K X.....x..x......', 'S ....X..o.o..X..o', 'H x.x.x.x.x.x.x.x.', 'O ..............o.', { tags: 'tight' }),
      B('Two-bar funk', 'K X..x..x...x..x..' + 'X.....x..x...x..', 'S ....X..o.o..X..o' + '....X..o...oX.oo', 'H xxxxxxxxxxxxxxxx' + 'xxxxxxxxxxxxxxxx', two('long groove'))
    ] },
    { id: 'hiphop', name: 'Hip-hop', feel: 'head-nodding loops', beats: [
      B('Boom bap', 'K X.....x...X..x..', 'S ....X.......X..o', 'H x.x.x.x.xxx.x.x.', { tags: 'classic 90s' }),
      B('Hip-hop 1', 'K X..x......x.....', 'S ....X.......X...', 'H x.x.x.x.x.x.x.x.', { tags: 'basic' }),
      B('Trap', 'K X.........x.....', 'S ........X.......', 'H xxxxxxxxxxxxxxxx', { tags: 'modern hats half-time' }),
      B('Trap rolls', 'K X.....x...x.....', 'S ........X.......', 'H x.x.x.x.xxxxxxxx', { tags: 'modern hats' }),
      B('Lo-fi hip-hop', 'K X.....x...x.....', 'S ....X.......X...', 'H x.o.x.o.x.o.x.o.', { tags: 'chill study' }),
      B('Old school', 'K X.x.....X.x.....', 'S ....X.......X...', 'H x.x.x.x.x.x.x.x.', 'P ....o.......o...', { tags: '80s' }),
      B('Crunk', 'K X...X...X...X...', 'P ....X.......X...', 'S ....x.......x...', 'H x.x.x.x.x.x.x.x.', { tags: 'club heavy' }),
      B('Bounce', 'K X.....x.X..x....', 'S ....X.......X...', 'O ..x...x...x...x.', { tags: 'swagger' }),
      B('Chill hop', 'K X.......X.x.....', 'S ........X.......', 'R x.x.x.x.x.x.x.x.', { tags: 'relaxed' }),
      B('West coast', 'K X.x.....X.....x.', 'S ....X.......X...', 'H x.x.x.x.x.x.x.x.', { tags: 'laid back' })
    ] },
    { id: 'break', name: 'Breakbeat and jungle', feel: 'chopped fast breaks', beats: [
      B('Breakbeat 1', 'K X......x..x.....', 'S ....X..o.o..X..o', 'H x.x.x.x.x.x.x.x.'),
      B('Breakbeat 2', 'K X.....x...X.....', 'S ....X.......X.o.', 'H xoxoxoxoxoxoxoxo'),
      B('Breakbeat 3', 'K X.x.......x.....', 'S ....X..o.o..X..o', 'H x.x.x.x.x.x.x.x.', { tags: 'shuffled' }),
      B('Big beat', 'K X..x..x.X..x..x.', 'S ....X.......X...', 'H xxxxxxxxxxxxxxxx', 'C X...............', { tags: 'loud 90s' }),
      B('Drum and bass 1', 'K X.........X.....', 'S ....X.......X...', 'H x.x.x.x.x.x.x.x.', { tags: 'fast' }),
      B('Drum and bass 2', 'K X.........X.....' + 'X.x.......X.....', 'S ....X..o.o..X...' + '....X.......X.oo', 'H x.x.x.x.x.x.x.x.' + 'x.x.x.x.x.x.x.x.', two('fast')),
      B('Liquid drum and bass', 'K X.........x....x', 'S ....X.......X..o', 'R x.x.x.x.x.x.x.x.', { tags: 'smooth fast' }),
      B('Jungle', 'K X.........X.....' + '..X.......X.....', 'S ....X..o.o..X.o.' + '....X.o...o.X...', 'H x.x.x.x.x.x.x.x.' + 'x.x.x.x.x.x.x.x.', two('fast chopped')),
      B('Chopped break', 'K X.x.......x.....' + 'X.........x.x...', 'S ....X..o.o..X..o' + '....X.......X.o.', 'H x.x.x.x.x.x.x.x.' + 'xoxoxoxoxoxoxoxo', two('fast')),
      B('Two-step garage', 'K X.........X...x.', 'S ....X.......X...', 'O ..x...x...x...x.', 'H x...x...x...x...', { tags: 'uk shuffle' }),
      B('Half-time drum and bass', 'K X.........x.....', 'S ........X.......', 'H x.x.x.x.x.x.x.x.', { tags: 'heavy' })
    ] },
    { id: 'electronic', name: 'Electronic', feel: 'machine club synth', beats: [
      B('Techno', 'K X...X...X...X...', 'O ..x...x...x...x.', 'H x.x.x.x.x.x.x.x.', 'P ....x.......x...', { tags: 'hard steady' }),
      B('Minimal techno', 'K X...X...X...X...', 'H .x.x.x.x.x.x.x.x', 'P ........x.......', { tags: 'sparse' }),
      B('House', 'K X...X...X...X...', 'P ....x.......x...', 'O ..X...X...X...X.', 'H x.xxx.xxx.xxx.xx', { tags: 'club' }),
      B('Deep house', 'K X...X...X...X...', 'P ....o.......o...', 'O ..o...o...o...o.', 'R x.x.x.x.x.x.x.x.', { tags: 'smooth' }),
      B('Electro', 'K X..x......x.....', 'S ....X.......X...', 'P ....x.......x...', 'H x.x.x.x.x.x.x.x.', { tags: 'robot' }),
      B('Acid', 'K X...X...X...X...', 'P ....X.......X...', 'O ..x...x...x...x.', 'H xxxxxxxxxxxxxxxx', { tags: 'squelch' }),
      B('Trance', 'K X...X...X...X...', 'O ..X...X...X...X.', 'P ....x.......x...', 'H x.x.x.x.x.x.x.x.', 'C X...............', { tags: 'uplifting' }),
      B('Industrial', 'K X.x.X.x.X.x.X.x.', 'S ....X.......X...', 'L ..............x.', { tags: 'hard heavy' }),
      B('Synthwave 1', 'K X...X...X...X...', 'S ....X.......X...', 'H xoxoxoxoxoxoxoxo', { tags: 'retro 80s' }),
      B('Synthwave 2', 'K X.......X.x.....' + 'X.......X.x.....', 'S ........X.......' + '........X.......', 'H x.x.x.x.x.x.x.x.' + 'x.x.x.x.x.x.x.x.', 'T ................' + '..........x.x.xx', two('retro 80s')),
      B('Darkwave 1', 'K X.......X.......', 'S ....X.......X...', 'R x.x.x.x.x.x.x.x.', { tags: 'moody' }),
      B('Darkwave 2', 'K X...X...X...X...', 'S ....X.......X...', 'H x.x.x.x.x.x.x.x.', 'L ..............x.', { tags: 'moody' }),
      B('Sci-fi pulse', 'K X.......X.......', 'S ....X.......X...', 'H xxxxxxxxxxxxxxxx', { tags: 'space' })
    ] },
    { id: 'latin', name: 'Latin', feel: 'clave and percussion', beats: [
      B('Bossa nova', 'K X.....x.X.....x.', 'M x..x..x...x..x..', 'H x.x.x.x.x.x.x.x.', { tags: 'brazil gentle' }),
      B('Samba', 'K x..xX..xx..xX..x', 'S x.xx.xx.x.xx.xx.', { tags: 'brazil carnival' }),
      B('Son clave', 'K X.......X.......', 'M X..X..X...X.X...', 'H x.x.x.x.x.x.x.x.', { tags: 'cuba 3-2' }),
      B('Rumba clave', 'K X.......X.......', 'M X..X...X..X.X...', 'H x.x.x.x.x.x.x.x.', { tags: 'cuba' }),
      B('Cha-cha', 'K X...X...X...X...', 'M x...x...x.x.x...', 'H x.x.x.x.x.x.x.x.', { tags: 'cuba' }),
      B('Reggaeton', 'K X...X...X...X...', 'S ...X..X....X..X.', { tags: 'dembow' }),
      B('Mambo bell', 'K X.......X.......', 'R x.x.x.xx.x.x.x..', 'L ..x...x...x...x.', { tags: 'cuba' }),
      B('Cumbia', 'K X.......X.......', 'S ..x.x.x...x.x.x.', { tags: 'colombia' })
    ] },
    { id: 'jazz', name: 'Jazz and swing', feel: 'triplet feel brushes ride', beats: [
      B('Swing', 'K X.....X.....', 'S ...X.....X..', 'R x.xx.xx.xx.x', T12),
      B('Jazz ride', 'K o..o..o..o..', 'R x..x.xx..x.x', 'H ...x.....x..', t12('ding ding-a-ding')),
      B('Bebop comping', 'K o..o..o..o..', 'R x..x.xx..x.x', 'S ..........o.', t12('fast')),
      B('Jazz waltz', 'K X...........', 'R x...x.x.x.x.', 'H ....x...x...', { steps: 12, tags: 'three four waltz' }),
      B('Slow blues', 'K X.....x.....', 'S ...X.....X..', 'H x.xx.xx.xx.x', t12('twelve eight')),
      B('Brush ballad', 'K X...........', 'S o.o.o.o.o.o.', { steps: 12, tags: 'gentle soft' }),
      B('Blues shuffle', 'K X..x..X..x..', 'S ...X.....X..', 'R x..x..x..x..', t12('twelve eight'))
    ] },
    { id: 'reggae', name: 'Reggae and dub', feel: 'off-beat island', beats: [
      B('One drop', 'K ........X.......', 'S ........X.......', 'H x.x.x.x.x.x.x.x.', { tags: 'classic' }),
      B('Ska', 'K X.......X.......', 'S ....X.......X...', 'H ..x...x...x...x.', { tags: 'upbeat fast' }),
      B('Rockers', 'K X...X...X...X...', 'M ........X.......', 'H x.x.x.x.x.x.x.x.', { tags: 'steady' }),
      B('Steppers', 'K X...X...X...X...', 'S ........X.......', 'O ..x...x...x...x.', { tags: 'driving' }),
      B('Dub', 'K ........X.......', 'M ..........o.....', 'H x...x...x...x...', 'L ..............o.', { tags: 'spacious echo' }),
      B('Dancehall', 'K X..x..X.X..x..X.', 'S ...X..x....X..x.', { tags: 'jamaica bounce' }),
      B('Rocksteady', 'K ..X...X.........', 'S ........X.......', 'H x.x.x.x.x.x.x.x.', { tags: 'slow 60s' })
    ] },
    { id: 'metal', name: 'Metal', feel: 'heavy fast kicks', beats: [
      B('Metal 1', 'K XxXxXxXxXxXxXxXx', 'S ....X.......X...', 'C X...............'),
      B('Double kick', 'K XxXxXxXxXxXxXxXx', 'S ....X.......X...', 'R x...x...x...x...', { tags: 'fast' }),
      B('Blast beat', 'K x.x.x.x.x.x.x.x.', 'S .x.x.x.x.x.x.x.x', 'H xxxxxxxxxxxxxxxx', { tags: 'extreme' }),
      B('Thrash gallop', 'K X.x.XxX.X.x.XxX.', 'S ....X.......X...', 'H x.x.x.x.x.x.x.x.', { tags: 'fast' }),
      B('Doom crawl', 'K X.......x.......', 'S ........X.......', 'R x.......x.......', { tags: 'slow heavy' }),
      B('Half-time metal', 'K X.x.......x.x...', 'S ........X.......', 'H xxxxxxxxxxxxxxxx', 'C X...............', { tags: 'breakdown' }),
      B('Groove metal', 'K X..xX..xX..xX.x.', 'S ....X.......X...', 'H x.x.x.x.x.x.x.x.', { tags: 'chug' })
    ] },
    { id: 'chip', name: 'Chiptune and demoscene', feel: 'game music 8-bit', beats: [
      B('Game loop 1', 'K X...X...X...X...', 'S ....X.......X...', 'H .x.x.x.x.x.x.x.x', { tags: 'level' }),
      B('Game loop 2', 'K X..x..X...x..x..', 'S ....X.......X...', 'H x.x.x.x.x.x.x.x.', { tags: 'level' }),
      B('Arcade bounce', 'K X.x.X.x.X.x.X.x.', 'S ....X..o....X...', 'H x.x.x.x.x.x.x.x.', { tags: 'upbeat' }),
      B('Boss fight', 'K X.xxX.xxX.xxX.xx', 'S ....X.......X...', 'C X...............', { tags: 'fast tense' }),
      B('Chip waltz', 'K X...........', 'S ....x...x...', 'H x.x.x.x.x.x.', { steps: 12, tags: 'three four' }),
      B('Tracker break', 'K X.x.......x.....' + 'X.........x.x...', 'S ....X.......X...' + '....X.....X.X.XX', 'H x.x.x.x.x.x.x.x.' + 'x.x.x.x.x.x.x.x.', two('demoscene')),
      B('Title screen', 'K X.......X.......', 'H x...x...x...x...', 'C X...............', { tags: 'intro' }),
      B('Level select', 'K X...x...X...x...', 'P ....X.......X...', 'H .x.x.x.x.x.x.x.x', { tags: 'menu light' }),
      B('Speed run', 'K X.x.X.x.X.x.X.x.', 'S ..x.X.x...x.X.x.', 'H xxxxxxxxxxxxxxxx', { tags: 'fast' }),
      B('Menu tick', 'K X...............', 'H x...x...x...x...', { tags: 'minimal quiet' })
    ] },
    { id: 'gentle', name: 'Gentle and other metres', feel: 'march waltz jig lullaby', beats: [
      B('March', 'K X.......X.......', 'S x.x.xxx.x.x.xxx.', { tags: 'parade' }),
      B('Waltz', 'K X...........', 'S ....x...x...', 'H x.x.x.x.x.x.', { steps: 12, tags: 'three four' }),
      B('Jig', 'K X.....X.....', 'S ...o.....o..', 'H x.x.x.x.x.x.', { steps: 12, tags: 'six eight dance folk' }),
      B('Lullaby', 'K X...............', 'H ....o.......o...', { tags: 'soft sleep' }),
      B('Spooky walk', 'K X.......x.......', 'L ....x.......x...', 'O ..............o.', { tags: 'dark' }),
      B('Shuffle', 'K X.....X.....', 'S ...X.....X..', 'H x.xx.xx.xx.x', { steps: 12, tags: 'swing triplet' }),
      B('Lo-fi swing', 'K X.....x.X...', 'S ...X.....X..', 'H x.ox.ox.ox.o', { steps: 12, tags: 'chill triplet' }),
      B('Music box', 'K X...............', 'H x...x...x...x...', 'M ..o...o...o...o.', { tags: 'soft sweet' })
    ] },
    { id: 'fills', name: 'Fills and endings', feel: 'transitions stops', beats: [
      B('Snare roll', 'K X...............', 'S ....X...X.x.xxXX', { fixed: true, tags: 'build' }),
      B('Tom run', 'K X...............', 'T ........xx..xx..', 'L ..........xx..xx', { fixed: true, tags: 'drop down' }),
      B('Build-up', 'K X.x.x.x.x.x.x.x.', 'S ....x...x.x.xxXX', { fixed: true, tags: 'rise' }),
      B('Crash in', 'C X...............', 'K X.......x.......', 'S ....X.......X...', { fixed: true, tags: 'start' }),
      B('Synth tom fill', 'K X...............', 'T ........x.x.x.xx', 'L ............x.xx', { fixed: true, tags: 'electronic' }),
      B('Tom cascade', 'K X...............', 'T ........xxxx....', 'L ............xxxx', { fixed: true, tags: 'drop down' }),
      B('Snare build', 'K X.......X.......' + 'X.......X.......', 'S ................' + '....x.x.xxxxXXXX', { bars: 2, fixed: true, tags: 'two bars rise' }),
      B('Half-bar fill', 'K X.......X.......', 'S ....X.......X...', 'T ..........x.x.x.', { fixed: true, tags: 'short' }),
      B('Rim shots', 'K X...............', 'M ....x.x.x.x.xxxx', { fixed: true, tags: 'tight' }),
      B('Full stop', 'C X...............', 'K X...............', { fixed: true, tags: 'ending last' }),
      B('Final hit', 'C X...............', 'K X...............', 'S X...............', { fixed: true, tags: 'ending last' }),
      B('Slowing end', 'K X.......X...X...', 'S ........X...X...', 'C ............X...', { fixed: true, tags: 'ending slow down' })
    ] }
  ];

  presets.beatLibrary = {
    // The drum each role letter names (presets/beats.js plus M, the rim click).
    ROLES: { K: 'kick', S: 'snare', H: 'hat', O: 'openHat', P: 'clap', R: 'ride', T: 'highTom', L: 'lowTom', C: 'crash', M: 'rim' },
    groups: groups
  };
})();
