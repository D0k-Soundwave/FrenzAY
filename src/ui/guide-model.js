// SPDX-License-Identifier: GPL-3.0-or-later
// The "How songs work" guide without the page (BGN-021): each page's title and words,
// the text command search matches, and each example made into a song. An example is a
// short pattern written as a starter tune, or bars cut out of a built-in song; both
// are made by the Start screen's own song-from-a-tune (ui/start-model.js), so what is
// heard here is what the editor opens.
// Loaded with the guide and with command search (NFR-008); the songs are made on use,
// after the start files have loaded.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  function data() { return ui.guideData; }
  function pages() { return data().pages.slice(); }
  function page(topic) { return data().pages.filter(function (p) { return p.topic === topic; })[0] || null; }
  function titleOf(topic) { return ui.t('guide.' + topic + '.title'); }
  function wordsOf(topic, id) { return ui.t('guide.' + topic + '.' + id); }
  function example(id) { return data().examples.filter(function (e) { return e.id === id; })[0] || null; }

  // A line's words with **term** marks taken out: [{ text, bold }].
  function runs(text) {
    var out = [];
    String(text).split('**').forEach(function (part, i) { if (part) out.push({ text: part, bold: i % 2 === 1 }); });
    return out;
  }
  function plain(text) { return String(text).split('**').join(''); }

  // Everything a page says, lower case, for the search: its words and its examples' captions.
  function searchText(topic) {
    var out = [];
    page(topic).blocks.forEach(function (b) {
      if (b.p) out.push(wordsOf(topic, b.p));
      if (b.l) b.l.forEach(function (id) { out.push(wordsOf(topic, id)); });
      if (b.ex) b.ex.forEach(function (id) { out.push(ui.t(example(id).caption)); });
    });
    return plain(out.join(' ')).toLowerCase();
  }

  // An example's short name: its caption up to the first full stop or colon.
  function nameOf(e) { return ui.t(e.caption).split(/[.:]/)[0]; }

  // ---- making a song

  function rowsPerBar(song) { return song.rowsPerBeat * song.timeSignature.beats; }

  // Bars cut out of a built-in song: each seg becomes a block of the bars named, the parts in `drop` (and
  // the bars of `dropBars`) emptied; the order gives the segs' places in the song.
  function cut(spec) {
    var M = ui.startModel;
    var src = M.starterTuneOf(spec.from);
    if (!src) throw new Error('there is no song ' + spec.from);
    var song = M.buildStarterTune(src);
    var steps = rowsPerBar(song);
    var byName = {};
    song.patterns.forEach(function (p) { byName[p.name] = p; });
    var made = spec.segs.map(function (s) {
      var from = byName[s.block];
      if (!from) throw new Error('there is no block ' + s.block);
      var first = (s.bars[0] - 1) * steps, last = s.bars[1] * steps, rows = last - first;
      var p = JSON.parse(JSON.stringify(from));
      p.name = s.name || s.block;
      p.rows = rows;
      p.channels = App.core.songChips.cellsFrom(App.core.positionCells(from).map(function () { var l = []; for (var r = 0; r < rows; r++) l.push(null); return l; }));
      p.chords = (from.chords || []).filter(function (c) { return c.bar >= s.bars[0] - 1 && c.bar < s.bars[1]; })
        .map(function (c) { return { bar: c.bar - (s.bars[0] - 1), root: c.root, quality: c.quality }; });
      var kept = {};
      Object.keys(from.parts || {}).forEach(function (part) {
        if ((s.drop || []).indexOf(part) !== -1) return;
        var list = [];
        from.parts[part].forEach(function (n) {
          if (n.row < first || n.row >= last) return;
          var row = n.row - first;
          if (s.dropBars && s.dropBars.parts.indexOf(part) !== -1 && row >= (s.dropBars.bars[0] - 1) * steps && row < s.dropBars.bars[1] * steps) return;
          var copy = JSON.parse(JSON.stringify(n));
          copy.row = row;
          if (copy.length !== undefined) copy.length = Math.min(copy.length, rows - row);
          list.push(copy);
        });
        if (list.length) kept[part] = list;
      });
      p.parts = kept;
      return p;
    });
    song.patterns = made;
    song.positions = spec.order.slice();
    song.loopPosition = 0;
    return song;
  }

  // An example's song, titled by its short name. Needs the start files (App.load('start')).
  function build(id) {
    var e = example(id);
    if (!e) throw new Error('there is no example ' + id);
    var song = e.cut ? cut(e.cut) : ui.startModel.buildStarterTune(e.tune);
    song.title = nameOf(e);
    return song;
  }

  ui.guideModel = { pages: pages, page: page, titleOf: titleOf, wordsOf: wordsOf, example: example, runs: runs, plain: plain, searchText: searchText, nameOf: nameOf, build: build };
})();
