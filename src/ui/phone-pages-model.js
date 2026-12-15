// SPDX-License-Identifier: GPL-3.0-or-later
// The phone's music page and its pages (UIX-021, UIX-034; boards phone-201 to phone-214, phone-266,
// phone-302, phone-305): the eight edge buttons down the right, the list page each one opens, the
// quick bar that takes the place of the part chips while something is chosen, the length steps, and
// the Flip between the last two versions heard. Plain words come from the string table; this file
// gives the facts.
//
// Pure: no page.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // The eight edge buttons, top to bottom (board phone-204). Share reads Export in Pro.
  var EDGES = Object.freeze(['sounds', 'chords', 'beats', 'movements', 'song', 'versions', 'share', 'settings']);

  // What each edge button's list page holds (boards phone-225, 244, 238, 251, 254, 264, 269, 280). An item
  // names where it goes for now: a stage, or an action the page's code knows. Until the full pages
  // arrive, an item opens the sheet or page the app already has for it.
  //   to: { stage }          the stage of that name (Pro's own stage in Pro)
  //   to: { act }            an action of the page's code
  //   to: { page }           a page of its own (the Settings pages)
  //   toPro: the same, where Pro goes somewhere else
  var LISTS = Object.freeze({
    sounds: Object.freeze([
      { id: 'palette', icon: 'sound', to: { act: 'palette' } },
      { id: 'choose', icon: 'write', to: { stage: 'sounds' } },
      { id: 'make', icon: 'wave', to: { act: 'make' } },
      { id: 'mine', icon: 'star', to: { act: 'mine' } },
      { id: 'effects', icon: 'mixer', to: { act: 'effects' } },
      { id: 'draw', icon: 'wave', to: { act: 'draw' } },
      { id: 'shape', icon: 'sliders', to: { stage: 'sounds' } },
      { id: 'more', icon: 'plus', to: { act: 'more' }, simple: true }
    ]),
    chords: Object.freeze([
      { id: 'backing', icon: 'mixer', to: { act: 'chords-backing' } },
      { id: 'pick', icon: 'grid', to: { act: 'chords-select' } },
      { id: 'channel', icon: 'swap', to: { act: 'chords-channel' } },
      { id: 'mood', icon: 'write', to: { act: 'chords-mood' } },
      { id: 'fill', icon: 'star', to: { act: 'fill' } },
      { id: 'menu', icon: 'more', to: { act: 'chords-menu' } }
    ]),
    beats: Object.freeze([
      { id: 'palette', icon: 'drum', to: { act: 'beats-palette' } },
      { id: 'styles', icon: 'grid', to: { act: 'beats-styles' } },
      { id: 'block', icon: 'sound', to: { act: 'beats-pick' } },
      { id: 'kit', icon: 'mixer', to: { act: 'beats-kit' } },
      { id: 'options', icon: 'sliders', to: { act: 'beats-options' } },
      { id: 'setups', icon: 'download', to: { act: 'beats-setups' } }
    ]),
    movements: Object.freeze([
      { id: 'part', icon: 'wave', to: { act: 'moves-part' } },
      { id: 'note', icon: 'wave', to: { act: 'moves-note' } },
      { id: 'more', icon: 'plus', to: { act: 'moves-more' } }
    ]),
    song: Object.freeze([
      { id: 'blocks', icon: 'arrange', to: { act: 'song-blocks' }, toPro: { stage: 'song' } },
      { id: 'songs', icon: 'folder', to: { act: 'song-songs' } },
      { id: 'check', icon: 'tick', to: { act: 'song-check' }, toPro: { stage: 'polish' } },
      { id: 'parts', icon: 'write', to: { act: 'song-parts' } },
      { id: 'fits', icon: 'chip', to: { act: 'fits' } },
      { id: 'convert', icon: 'swap', to: { stage: 'convert' }, pro: true },
      { id: 'madefor', icon: 'chip', to: { stage: 'song' } }
    ]),
    versions: Object.freeze([]),
    share: Object.freeze([
      { id: 'tap', icon: 'chip', to: { act: 'share-spectrum' } },
      { id: 'wav', icon: 'mixer', to: { act: 'share-wav' } },
      { id: 'link', icon: 'link', to: { act: 'share-link' }, isNew: true },
      { id: 'open-link', icon: 'download', to: { act: 'share-open' } },
      { id: 'spectrum', icon: 'help', to: { act: 'share-steps' } },
      { id: 'formats', icon: 'file', to: { act: 'share-formats' } },
      { id: 'save-as', icon: 'folder', to: { act: 'share-save' } },
      { id: 'earlier', icon: 'copy', to: { act: 'share-earlier' } },
      { id: 'export', icon: 'export', to: { act: 'share-export' }, pro: true }
    ]),
    settings: Object.freeze([
      { id: 'look', icon: 'eye', to: { page: 'set-look' } },
      { id: 'time', icon: 'clock', to: { page: 'set-look' } },
      { id: 'background', icon: 'eye', to: { page: 'set-background' } },
      { id: 'game', icon: 'chip', to: { page: 'set-background' } },
      { id: 'files', icon: 'file', to: { page: 'set-files' } },
      { id: 'sound', icon: 'mixer', to: { page: 'set-sound' } },
      { id: 'keys', icon: 'keyboard', to: { page: 'set-sound' } },
      { id: 'saving', icon: 'download', to: { page: 'set-sound' } },
      { id: 'about', icon: 'help', to: { page: 'set-about' } }
    ])
  });

  // The Pro sound tools (board phone-226): in Pro they are on the Sounds page; in Simple "Show more" opens them.
  var SOUNDS_PRO = Object.freeze([
    { id: 'studio', icon: 'grid', to: { stage: 'sounds' } },
    { id: 'ornaments', icon: 'file', to: { stage: 'sounds' } },
    { id: 'lanes', icon: 'wave', to: { stage: 'sounds' } },
    { id: 'playing', icon: 'eye', to: { stage: 'sounds' } },
    { id: 'arpeggio', icon: 'line', to: { stage: 'sounds' } }
  ]);

  function edges() { return EDGES.slice(); }

  // The edge button's own word: Share reads Export in Pro (board phone-204).
  function edgeWord(id, view) { return id === 'share' && view === 'pro' ? 'export' : id; }

  // The items of a list page. Simple lists the Simple items; Pro adds the ones marked pro (Convert, Export).
  // more: Simple's Show more is open, so the Pro sound tools are listed too.
  function listItems(id, view, more) {
    var out = (LISTS[id] || []).filter(function (item) { return (!item.pro || view === 'pro') && (!item.simple || view !== 'pro'); });
    if (id === 'sounds' && (view === 'pro' || more)) out = out.concat(SOUNDS_PRO);
    return out;
  }

  // ---- the quick bar (boards phone-205 to phone-212)
  //   the five of each kind, in order; More is always last and opens the note's page.
  var QUICK = Object.freeze({
    note: Object.freeze(['sound', 'length', 'delete', 'copy', 'more']),
    several: Object.freeze(['sound', 'move', 'copy', 'delete', 'more']),
    drum: Object.freeze(['sound', 'louder', 'copy', 'delete', 'more']),
    chord: Object.freeze(['change-chord', 'longer', 'copy', 'delete', 'more']),
    pro: Object.freeze(['sound', 'effect', 'copy', 'delete', 'more']),
    room: Object.freeze(['later', 'trick', 'why'])
  });

  // Which quick bar a choice asks for. c: { view, part, notes (how many notes are chosen), hits (how many
  // drum hits), cell (Pro: the tracker has a cell), room (a hatched place was tapped) }. null: none, the
  // part chips stay.
  function quickKind(c) {
    if (!c) return null;
    if (c.room) return 'room';
    if (c.view === 'pro') return c.cell ? 'pro' : null;
    if (c.hits > 0) return 'drum';
    if (c.notes > 1) return 'several';
    if (c.notes === 1) return c.part === 'chords' ? 'chord' : 'note';
    return null;
  }

  function quickActions(kind) { return QUICK[kind] ? QUICK[kind].slice() : []; }

  // The length line of the length steps (board phone-206): "0.4 s" and "3 steps".
  function lengthWords(steps, stepSeconds) {
    var sec = Math.round(steps * stepSeconds * 10) / 10;
    return { seconds: sec.toFixed(1) + ' s', steps: steps, stepsWord: steps === 1 ? '1 step' : steps + ' steps' };
  }

  // ---- Flip (UIX-034, boards phone-266 and phone-302): one tap swaps between the last two versions heard.
  // A version is named by a key: a number for a kept version, 'now' for the song as it stands.
  // heard: the keys last heard, newest last. Hearing a key puts it last (and takes it out of the middle).
  function heardAfter(heard, key) {
    var rest = (heard || []).filter(function (k) { return k !== key; });
    rest.push(key);
    return rest.slice(-2);
  }
  // The key a Flip goes to, or null when there is not another yet.
  function flipTarget(heard) {
    var list = heard || [];
    return list.length >= 2 ? list[list.length - 2] : null;
  }
  // Flip shows when the song has two or more versions (ruling of 14 December 2026): kept versions, or one
  // kept version and the song as it stands.
  function flipShows(kept) { return kept >= 2; }

  ui.phonePagesModel = {
    EDGES: EDGES, QUICK: QUICK, edges: edges, edgeWord: edgeWord, listItems: listItems,
    quickKind: quickKind, quickActions: quickActions, lengthWords: lengthWords,
    heardAfter: heardAfter, flipTarget: flipTarget, flipShows: flipShows
  };
})();
