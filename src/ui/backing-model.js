// SPDX-License-Identifier: GPL-3.0-or-later
// The backing chords' workings in Simple view (EDT-027's chord row hidden by
// default, EDT-028; boards desktop-147, 148, 159, 160 and their tablet and
// phone versions): the words of the Backing line, the chord row's times in
// seconds, the full chord selector's data (the chords that fit the song's
// mood first, then every root and every kind the engine can play, each with
// its plain description), and which channel the chords play on, with the
// move that choosing another channel makes and the report of it.
//
// The chords' channel is the song's `planner.channels` (core/song.js): which
// channel each of the planner's A, B and C is played on. Moving the chords to
// another channel swaps the two channels, so the part that was on the
// channel the chords wanted goes to the one they left; every note, chord and
// sound stays as written (nothing is lost, no note changes).
//
// Pure: no page.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var core = App.core;

  var model = function () { return ui.chordModel; };

  // The kinds in the order the selector shows them (board desktop-159), each
  // with its name's ending and the id of its words in the string table.
  var KINDS = Object.freeze([
    'major', 'minor', 'seventh', 'majorSeventh', 'minorSeventh',
    'suspendedSecond', 'suspendedFourth', 'diminished', 'augmented', 'sixth',
    'minorSixth', 'ninth', 'addNinth', 'power', 'minorNinth'
  ]);

  // How the selector spells notes: with sharps, or with flats in a key that has flats.
  function spell(semitone, key) {
    var k = key || { fifths: 0, mode: 'major' };
    return ui.rollModel.noteName(60 + semitone, { fifths: k.fifths < 0 ? -1 : 0 }).replace(/-?\d+$/, '');
  }
  // The note letters of a chord.
  function noteLetters(chord, key) {
    return model().shapeOf(chord).map(function (i) { return spell(chord.root + i, key); });
  }
  // A chord's name as the selector spells it: 'F', 'Fsus2', 'G♯m'.
  function nameIn(chord, key) { return spell(chord.root, key) + (ui.chordModel.suffixOf(chord.quality)); }

  // The words for a kind: 'Major, bright, open'.
  function kindWords(quality) { return ui.t('backing.kind.' + quality); }

  // The song's mood as Simple says it: 'Sad, A minor'.
  function moodText(song) {
    var k = ui.simpleModel.keyName(song.key);
    return ui.t('backing.mood', { mood: ui.t(k.mode === 'minor' ? 'simple.key.sad' : 'simple.key.happy'), key: ui.t('simple.key.' + k.mode, { note: k.note }) });
  }

  // ---- the full chord selector (board desktop-159)

  // The order the mood chords show in: the home chord first, then the others
  // by how well they fit, as semitones up from the key's home note. A minor
  // key's is board desktop-159's (Am, Dm, F, G, C, E: i, iv, bVI, bVII, bIII,
  // V); a major key's is the same idea, the main chords first (C, F, G, Am,
  // Dm, Em: I, IV, V, vi, ii, iii) [A: no board draws a major key].
  var FIT_ORDER = { minor: [0, 5, 8, 10, 3, 7], major: [0, 5, 7, 9, 2, 4] };

  // The chords that fit the song's mood, as pads with their feel words, home first.
  function moodChords(song) {
    var k = song.key || { fifths: 0, mode: 'major' };
    var home = core.homeOf(k);
    var order = FIT_ORDER[k.mode === 'minor' ? 'minor' : 'major'];
    var rank = function (c) { var i = order.indexOf(((c.root - home) % 12 + 12) % 12); return i === -1 ? order.length : i; };
    return model().padsFor(song.key).slice().sort(function (a, b) { return rank(a) - rank(b); }).map(function (c) {
      return { root: c.root, quality: c.quality, name: model().nameOf(c, song.key), feel: model().feelOf(c, song.key) };
    });
  }
  // Whether every note of a chord sits in the song's key (the selector's dot).
  function allInKey(song, chord) {
    var k = song.key || { fifths: 0, mode: 'major' };
    return model().shapeOf(chord).every(function (i) { return core.inKey(chord.root + i, k); });
  }
  function fitsMood(song, chord) {
    return model().padsFor(song.key).some(function (c) { return model().same(c, chord); });
  }
  // The twelve roots, from C up, as the key spells them; `inKey` for a root the key holds.
  function roots(song) {
    var out = [];
    for (var r = 0; r < 12; r++) {
      out.push({ root: r, name: spell(r, song.key), inKey: core.inKey(r, song.key || { fifths: 0, mode: 'major' }) });
    }
    return out;
  }
  // Every kind on one root: the chord, its name, its words, its notes, and
  // whether it fits the mood: every one of its notes is in the song's key.
  function kindsOn(song, root) {
    return KINDS.map(function (q) {
      var c = { root: root, quality: q };
      return {
        root: root, quality: q, name: nameIn(c, song.key), words: kindWords(q),
        notes: noteLetters(c, song.key), fits: allInKey(song, c)
      };
    });
  }
  // What the selector shows for the chord at hand (or the key's home chord).
  function selector(song, current) {
    var home = current || { root: core.homeOf(song.key || { fifths: 0, mode: 'major' }), quality: 'major' };
    return { mood: moodChords(song), roots: roots(song), kinds: kindsOn(song, home.root), chord: { root: home.root, quality: home.quality } };
  }
  // The line under the selector for a chord: 'F notes F, A, C'.
  function notesLine(song, chord) {
    return ui.t('backing.notes', { chord: nameIn(chord, song.key), notes: noteLetters(chord, song.key).join(', ') });
  }

  // ---- the row in seconds (board desktop-148)

  function secondsText(s) {
    var tenths = Math.round(s * 10);
    return Math.floor(tenths / 600) + ':' + ('0' + Math.floor((tenths % 600) / 10)).slice(-2) + '.' + (tenths % 10);
  }
  // The time a chord's slot lasts, in seconds: { from, to, length, text, long }.
  // `half` is 0 or 1 where the bar is split. Rows are counted as the song
  // plays them, so a changed tempo is in it.
  function slotTimes(song, patternIndex, bar, half) {
    var cm = model();
    var pace = core.songPace ? core.songPace(song) : song.speed;
    var starts = core.rowStarts(song, patternIndex, pace);
    var rate = core.frameRate(song.target.machine);
    var size = ui.rollModel.stepsPerBar(song);
    var rows = song.patterns[patternIndex].rows;
    var from = bar * size;
    var end = Math.min(rows, (bar + 1) * size);
    var mid = Math.min(cm.halfSteps(song), end - from);
    var a = half === 1 ? from + mid : from;
    var b = half === 1 || !cm.isSplit(song.patterns[patternIndex], bar) ? end : from + mid;
    var at = function (row) { return starts[Math.min(row, starts.length - 1)] / rate; };
    var s0 = at(a), s1 = at(b);
    var len = Math.round((s1 - s0) * 10) / 10;
    return { from: s0, to: s1, length: len, text: ui.t('backing.times', { from: secondsText(s0), to: secondsText(s1), length: len.toFixed(1) }) };
  }

  // ---- the chords' channel (board desktop-160)

  // The parts heard on each channel in the block, [[part, ...], ...] for A, B, C.
  function partsOn(song, patternIndex) {
    var made = ui.channelModel.lanesOf(song, patternIndex);
    var out = [[], [], []];
    if (!made) return out;
    made.lanes.forEach(function (lane) {
      for (var c = 0; c < 3; c++) {
        String((lane || [])[c] || '').split('+').forEach(function (p) { if (p && out[c].indexOf(p) === -1) out[c].push(p); });
      }
    });
    var order = ['tune', 'chords', 'bass', 'drums', 'echo', 'counter'];
    return out.map(function (list) { return list.sort(function (a, b) { return order.indexOf(a) - order.indexOf(b); }); });
  }
  // 'B, Right': a channel's letter and side as the chooser says them.
  function where(song, c) { return ui.channelModel.letter(c) + ', ' + ui.t('channel.side.' + ui.channelModel.sideOf(song, c)); }
  function partName(p) { return ui.hasString('part.' + p) ? ui.t('part.' + p) : p.charAt(0).toUpperCase() + p.slice(1); }
  function listWords(list) {
    var names = list.map(partName);
    return names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' ' + ui.t('backing.and') + ' ' + names[names.length - 1];
  }
  function chordsAt(song, patternIndex) { return ui.channelModel.forBlock(song, patternIndex).part('chords'); }

  // The choices the chooser lists: for A, B and C, { channel, text, here,
  // others, moves, words } where `words` says what would move.
  function channelChoices(song, patternIndex) {
    var on = partsOn(song, patternIndex);
    var now = chordsAt(song, patternIndex);
    var cm = ui.channelModel;
    return [0, 1, 2].map(function (c) {
      var others = on[c].filter(function (p) { return p !== 'chords'; });
      var out = { channel: c, letter: cm.letter(c), text: where(song, c), here: c === now, others: others, words: '' };
      if (c === now) {
        out.words = others.length ? ui.t(others.length === 1 ? 'backing.here-with-one' : 'backing.here-with-many', { parts: listWords(others) }) : ui.t('backing.here-alone');
        return out;
      }
      var leaving = on[now].filter(function (p) { return p !== 'chords'; });
      if (!others.length) out.words = ui.t('backing.free', { text: where(song, c) });
      else out.words = ui.t(others.length === 1 ? 'backing.move-one' : 'backing.move-many', { parts: listWords(others), text: where(song, now) });
      if (leaving.length) out.words += ' ' + ui.t('backing.go-along', { parts: listWords(leaving), text: where(song, c) });
      return out;
    });
  }

  // Swaps the channels `p` and `q` in the song's channel order. -> true if the song changed.
  function swapChannels(song, p, q) {
    if (p === q) return false;
    // Held by address (FMT-030): ['1A', '1C', '1B']; p and q are places on the parts' chip.
    var S = App.core.songChips;
    var at = function (place) { return S.addressOf(S.indexOf(S.PARTS_CHIP, place)); };
    var plainOrder = [0, 1, 2].map(at);
    var cur = (song.planner && song.planner.channels ? song.planner.channels : plainOrder).slice();
    var ap = at(p), aq = at(q);
    var next = cur.map(function (x) { return x === ap ? aq : x === aq ? ap : x; });
    var plain = next.every(function (x, i) { return x === plainOrder[i]; });
    if (plain) {
      if (song.planner) {
        delete song.planner.channels;
        if (!Object.keys(song.planner).length) delete song.planner;
      }
      return true;
    }
    song.planner = song.planner || {};
    song.planner.channels = next;
    return true;
  }

  // Puts the Chords on `channel` (0 to 2) in block `patternIndex`'s plan, the
  // part that was there taking the channel they leave. Changes `song`.
  // -> { from, to, moved: [{ part, from, to }] } or null where nothing changes.
  function moveChords(song, patternIndex, channel) {
    var now = chordsAt(song, patternIndex);
    if (now === channel) return null;
    var on = partsOn(song, patternIndex);
    var moved = [];
    on[channel].filter(function (p) { return p !== 'chords'; }).forEach(function (p) { moved.push({ part: p, from: channel, to: now }); });
    on[now].filter(function (p) { return p !== 'chords'; }).forEach(function (p) { moved.push({ part: p, from: now, to: channel }); });
    swapChannels(song, now, channel);
    return { from: now, to: channel, moved: moved };
  }

  // The report after a move: 'Chords now play on A, Left. Tune moved to B,
  // Right to make room. Nothing was lost, and no note changed.'
  function reportText(song, r) {
    var out = [ui.t('backing.report.chords', { text: where(song, r.to) })];
    var rooms = r.moved.filter(function (m) { return m.to === r.from; });
    var along = r.moved.filter(function (m) { return m.to === r.to; });
    if (rooms.length) out.push(ui.t('backing.report.moved', { parts: listWords(rooms.map(function (m) { return m.part; })), text: where(song, r.from) }));
    if (along.length) out.push(ui.t('backing.report.along', { parts: listWords(along.map(function (m) { return m.part; })), text: where(song, r.to) }));
    out.push(ui.t('backing.report.kept'));
    return out.join(' ');
  }

  ui.backingModel = {
    KINDS: KINDS, kindWords: kindWords, moodText: moodText, moodChords: moodChords, fitsMood: fitsMood, allInKey: allInKey, roots: roots,
    kindsOn: kindsOn, selector: selector, notesLine: notesLine, secondsText: secondsText, slotTimes: slotTimes,
    partsOn: partsOn, where: where, channelChoices: channelChoices, moveChords: moveChords, swapChannels: swapChannels, reportText: reportText
  };
})();
