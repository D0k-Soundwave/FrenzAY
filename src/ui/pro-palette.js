// SPDX-License-Identifier: GPL-3.0-or-later
// The sound palette in the Pro grid (SND-034, EDT-027; board desktop-153): the palette card in the inspector,
// holding instruments of the song by number. A sound of it is dragged onto a cell or onto the chosen block
// of cells, or the cells are chosen and a sound clicked: the notes in them take that instrument (a cell's
// own instrument is what plays it, so the sound is played and exported as heard). A cell on an instrument
// of the palette shows its number in the sound's colour with a dot (tracker.js asks entryFor).
//
// Loaded with the Pro grid.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var core = App.core;

  // An instrument's number as the grid shows it: from 1, in hex, two places.
  function pad(n) { var s = (n + 1).toString(16).toUpperCase(); return s.length < 2 ? '0' + s : s; }
  // The palette sound standing for instrument number `n`, or null.
  function entryFor(song, n) {
    var all = core.paletteOf(song);
    for (var i = 0; i < all.length; i++) if (all[i].kind === 'instrument' && all[i].sample === n) return all[i];
    return null;
  }

  // The instruments of the song as palette entries, in the list's order: each shows its place
  // (01, 02 ...) and names its id.
  function instrumentEntries(song) {
    return (song.samples || []).map(function (s, i) { return { id: 'sample:' + i, name: pad(i) + ' ' + (s.name || ''), kind: 'instrument', sample: core.instrumentIdAt(song, i) }; });
  }

  function createProPalette(doc, store, o) {
    var t = ui.t;
    function song() { return store.state.song; }
    function pi() { return store.patternIndex(); }

    // The cells chosen: the block from the anchor to the cursor, or the cursor's cell.
    function chosenCells() {
      var st = store.state;
      var a = st.anchor || { row: st.row, channel: st.channel };
      var rows = [Math.min(a.row, st.row), Math.max(a.row, st.row)];
      var chs = [Math.min(a.channel, st.channel), Math.max(a.channel, st.channel)];
      var out = [];
      for (var r = rows[0]; r <= rows[1]; r++) for (var c = chs[0]; c <= chs[1]; c++) out.push({ row: r, channel: c });
      return out;
    }
    function noteCells(list) {
      var p = song().patterns[pi()];
      return list.filter(function (c) { var x = p && App.core.positionCells(p)[c.channel] && App.core.positionCells(p)[c.channel][c.row]; return !!x && typeof x.note === 'number'; });
    }
    function apply(entry, list) {
      if (!entry || entry.kind !== 'instrument') return { changed: 0, notice: t('spal.notice.wrong.tone') };
      var cells = noteCells(list);
      if (!cells.length) return { changed: 0, notice: t('spal.notice.choose') };
      var changed = 0;
      store.edit(function (s) {
        var p = s.patterns[pi()];
        cells.forEach(function (c) { var x = App.core.positionCells(p)[c.channel][c.row]; if (App.core.cellInstrument(s, x) !== entry.sample) { App.core.setCellInstrument(s, x, entry.sample); changed++; } });
        return changed > 0;
      }, { patterns: [pi()] }, 'history.step.note-sound');
      var many = cells.length !== 1;
      return { changed: changed, notice: changed ? t(many ? 'spal.notice.given' : 'spal.notice.given.one', { n: cells.length, what: t(many ? 'spal.what.cells' : 'spal.what.cell'), sound: entry.name }) : '' };
    }
    function hearEntry(entry) {
      if (entry.kind === 'instrument' && o.transport && o.transport.sound) o.transport.sound({ note: 60, sample: entry.sample }, 0, { position: store.state.position });
    }
    var palette = ui.createSoundPalette(doc, store, {
      variant: 'pro', words: 'cells', hear: hearEntry,
      apply: function (entry) {
        var r = apply(entry, chosenCells());
        if (r.notice) store.set({ notice: r.notice });
        return true;
      },
      addList: function () {
        return instrumentEntries(song());
      },
      chosen: function () { return null; }
    });

    // ---- the cells as what a sound is dropped on
    function cellAt(x, y) {
      var under = doc.elementFromPoint ? doc.elementFromPoint(x, y) : null;
      var el = under && under.closest ? under.closest('.tracker-cell') : null;
      return el ? { row: Number(el.getAttribute('data-row')), channel: Number(el.getAttribute('data-channel')), el: el } : null;
    }
    ui.soundPalette.addTarget({
      at: function (x, y) {
        if (store.state.view !== 'pro' || !palette.element.getClientRects().length) return null;
        var c = cellAt(x, y);
        if (!c || isNaN(c.row)) return null;
        var block = chosenCells();
        var inBlock = block.length >= 2 && block.some(function (b) { return b.row === c.row && b.channel === c.channel; });
        return { cells: inBlock ? block : [{ row: c.row, channel: c.channel }] };
      },
      keyOf: function (hit) { return hit.cells.map(function (c) { return c.row + '-' + c.channel; }).join(','); },
      mark: function (hit) {
        Array.prototype.forEach.call(doc.querySelectorAll('.tracker-cell.sound-drop'), function (el) { el.classList.remove('sound-drop'); });
        if (hit) hit.cells.forEach(function (c) { var el = doc.getElementById('cell-' + c.row + '-' + c.channel); if (el) el.classList.add('sound-drop'); });
      },
      words: function (hit) { var n = noteCells(hit.cells).length; return { n: n, what: t(n === 1 ? 'spal.what.cell' : 'spal.what.cells') }; },
      preview: function (hit, entry) { hearEntry(entry); },
      drop: function (hit, entry) { var r = apply(entry, hit.cells); if (r.notice) store.set({ notice: r.notice }); }
    });

    return { element: palette.element, update: function () { palette.update(); }, apply: apply };
  }

  ui.proPalette = { entryFor: entryFor, instrumentEntries: instrumentEntries };
  ui.createProPalette = createProPalette;
})();
