// SPDX-License-Identifier: GPL-3.0-or-later
// The Beats tab of the sound palette (SND-034; boards desktop-162 and tablet-134): a hint with the song's
// tempo, a search ("Find a beat, a style or a feel"), "In your palette" (the beats the song's palette
// holds) and "All beats by style" with every group. A beat is played with Play, put in or taken out of
// the palette with + Add (or its tick), by a double-click as sounds are, dragged onto the Drums box, or
// chosen and used with Use. The workings are ui.beatModel and core.paletteBeats.
//
// Loaded with the beat library on first use of the Beats tab (the beatLibrary group).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var core = App.core;

  var SHOWN = 5;          // beats a style shows before "and n more"
  var DRUM_COLOUR = 5;    // the palette colour of the Drums part

  function bpmOf(song) {
    var pace = core.songPace ? core.songPace(song) : null;
    var bpm = pace && core.paceBpm ? core.paceBpm(song, pace) : 0;
    return Math.round(bpm || 0);
  }

  // o: { variant: 'write' | 'sounds', useBeat(beat) | null, hear(hits, rows) | null }
  function createBeatsPanel(doc, store, o) {
    var h = ui.h, t = ui.t, bm = ui.beatModel;
    var open = { rock: true };       // the styles drawn open
    var wide = {};                   // the styles that show every beat
    var query = '';
    var picked = null;
    function song() { return store.state.song; }
    function inPalette(id) { return core.paletteBeats(song()).indexOf(id) !== -1; }

    var hint = h(doc, 'p', { class: 'spal-hint beats-hint' });
    var find = h(doc, 'input', {
      class: 'beats-find', type: 'search', placeholder: t('beats.find'), 'aria-label': t('beats.find'), 'data-help': 'beats.help.find',
      on: { input: function () { query = find.value; draw(); } }
    });
    var inTitle = h(doc, 'div', { class: 'beats-section' });
    var inList = h(doc, 'ul', { class: 'beats-list beats-in', role: 'list' });
    var inEmpty = h(doc, 'p', { class: 'spal-empty beats-empty', text: t('beats.in-empty') });
    var allTitle = h(doc, 'div', { class: 'beats-section' });
    var groupsBox = h(doc, 'div', { class: 'beats-groups' });
    var none = h(doc, 'p', { class: 'spal-empty beats-none', text: t('beats.none') });
    var element = h(doc, 'div', { class: 'beats-panel', 'data-help': 'beats.help.panel' }, [hint, find, inTitle, inList, inEmpty, allTitle, groupsBox, none]);

    function say(text) { store.set({ notice: text }); }
    function version(beat) { return bm.choose(beat, bpmOf(song()), core.paletteOption(song(), 'suit')); }

    // Puts a beat in the palette or takes it out; one Undo step.
    function toggle(beat) {
      var had = inPalette(beat.id);
      store.edit(function (s) { return had ? core.paletteBeatRemove(s, beat.id) : core.paletteBeatAdd(s, beat.id); }, null, 'history.step.palette');
      say(t(had ? 'beats.notice.out' : 'beats.notice.in', { beat: beat.name }));
    }
    function play(beat) {
      if (!o.hear) return;
      var v = version(beat).beat;
      o.hear(bm.hits(v, v.steps * v.bars), v.steps * v.bars);
    }
    function use(beat) {
      if (o.useBeat) o.useBeat(beat);
    }
    function markPicked() {
      Array.prototype.forEach.call(element.querySelectorAll('.beat-item'), function (li) {
        var on = li.getAttribute('data-beat') === picked;
        li.classList.toggle('picked', on);
        var useButton = li.querySelector('.beat-use');
        if (useButton) useButton.hidden = !on;
        var pick = li.querySelector('.beat-pick');
        if (pick) pick.setAttribute('aria-pressed', String(on));
      });
    }

    function picture(beat) {
      var cells = bm.picture(beat).map(function (l) { return h(doc, 'span', { class: 'beat-cell', 'data-l': String(l) }); });
      return h(doc, 'span', { class: 'beat-mini', 'aria-hidden': 'true', style: '--cells: ' + cells.length }, cells);
    }
    function rowFor(beat) {
      var flag = { suppress: false };
      var inside = inPalette(beat.id);
      var pick = h(doc, 'button', {
        class: 'beat-pick', type: 'button', 'data-help': 'beats.help.item', 'aria-pressed': 'false', 'aria-label': beat.name, style: 'touch-action: none',
        on: {
          click: function () { if (flag.suppress) { flag.suppress = false; return; } picked = beat.id; markPicked(); },
          dblclick: function () { toggle(beat); },
          pointerdown: function (e) { ui.soundPalette.dragPress(doc, store, { id: beat.id, name: beat.name, kind: 'beat', colour: DRUM_COLOUR }, e, flag); }
        }
      }, [h(doc, 'span', { class: 'beat-name', text: beat.name }), picture(beat)]);
      var playButton = h(doc, 'button', {
        class: 'beat-play', type: 'button', 'data-help': 'beats.help.play', 'aria-label': t('beats.play.label', { beat: beat.name }),
        on: { click: function (e) { e.stopPropagation(); play(beat); } }
      }, [ui.icon(doc, 'play', 11), h(doc, 'span', { text: t('beats.play') })]);
      var useButton = h(doc, 'button', {
        class: 'beat-use', type: 'button', hidden: '', 'data-help': 'beats.help.use', 'aria-label': t('beats.use.label', { beat: beat.name }), text: t('beats.use'),
        on: { click: function (e) { e.stopPropagation(); use(beat); } }
      });
      var toggler = h(doc, 'button', {
        class: 'beat-toggle' + (inside ? ' in' : ''), type: 'button', 'data-help': 'beats.help.add',
        'aria-label': t(inside ? 'beats.in.label' : 'beats.add.label', { beat: beat.name }), 'aria-pressed': String(inside),
        on: { click: function (e) { e.stopPropagation(); toggle(beat); } }
      }, inside ? [ui.icon(doc, 'tick', 14)] : [h(doc, 'span', { text: t('beats.add') })]);
      var children = [pick, playButton];
      if (o.useBeat) children.push(useButton);
      children.push(toggler);
      return h(doc, 'li', { class: 'beat-item' + (inside ? ' in-palette' : ''), 'data-beat': beat.id }, children);
    }

    function countWords(n) { return n === 1 ? t('beats.count.one') : t('beats.count', { n: n }); }
    function groupBlock(g, beats, forced) {
      var isOpen = forced || !!open[g.id];
      var every = !!wide[g.id] || forced;
      var shown = isOpen ? (every ? beats : beats.slice(0, SHOWN)) : [];
      var head = h(doc, 'button', {
        class: 'beats-group-head', type: 'button', 'aria-expanded': String(isOpen), 'data-group': g.id, 'data-help': 'beats.help.group',
        on: { click: function () { open[g.id] = !open[g.id]; if (!open[g.id]) delete wide[g.id]; draw(); } }
      }, [ui.icon(doc, isOpen ? 'down' : 'right', 12), h(doc, 'span', { class: 'beats-group-name', text: g.name }), h(doc, 'span', { class: 'beats-group-count', text: String(beats.length) })]);
      var kids = [head];
      if (isOpen) {
        kids.push(h(doc, 'ul', { class: 'beats-list', role: 'list' }, shown.map(rowFor)));
        if (beats.length > shown.length) {
          kids.push(h(doc, 'button', {
            class: 'beats-more', type: 'button', 'data-help': 'beats.help.group', text: t('beats.more', { n: beats.length - shown.length, style: g.name }),
            on: { click: function () { wide[g.id] = true; draw(); } }
          }));
        }
      }
      return h(doc, 'div', { class: 'beats-group' + (isOpen ? ' open' : ''), 'data-group': g.id }, kids);
    }

    // The list is drawn again only when what it shows has changed, so a double-click is not cut
    // in two by the playhead moving.
    var drawnKey = null;
    function keyNow() {
      var s = song();
      return JSON.stringify([core.paletteBeats(s), bpmOf(s), core.paletteOption(s, 'suit'), !!o.useBeat, query]);
    }
    function refresh() { if (keyNow() !== drawnKey) draw(); }
    function draw() {
      var s = song();
      var bpm = bpmOf(s);
      drawnKey = keyNow();
      hint.textContent = t(o.useBeat ? 'beats.hint' : 'beats.hint.sounds', { bpm: bpm });
      var mine = core.paletteBeats(s).map(bm.find).filter(Boolean);
      var searching = query.replace(/\s+/g, '') !== '';
      ui.clear(inList);
      mine.forEach(function (b) { inList.appendChild(rowFor(b)); });
      inTitle.textContent = t('beats.in') + ' ' + countWords(mine.length).toUpperCase();
      inEmpty.hidden = mine.length > 0;
      inList.hidden = mine.length === 0;
      ui.clear(groupsBox);
      var found = bm.search(query);
      var total = 0;
      bm.groups().forEach(function (g) {
        var beats = searching ? found.filter(function (e) { return e.group === g; }).map(function (e) { return e.beat; }) : g.beats;
        if (!beats.length) return;
        total += beats.length;
        groupsBox.appendChild(groupBlock(g, beats, searching));
      });
      allTitle.textContent = t('beats.all') + ' ' + (searching ? total : bm.count());
      none.hidden = total > 0;
      markPicked();
    }
    draw();
    return {
      element: element,
      update: refresh,
      focusSearch: function () { find.focus(); },
      pickedBeat: function () { return picked; }
    };
  }

  // The question before the palette is emptied (palette options): resolves true for Empty it.
  function askEmptyPalette(doc) {
    var h = ui.h, t = ui.t;
    var root = doc.getElementById('app') || doc.body;
    return new Promise(function (resolve) {
      ui.openDialog(root, {
        name: t('beats.empty.title'), cls: 'question',
        escape: function (close) { close(); resolve(false); },
        build: function (close) {
          return [
            h(doc, 'p', { class: 'dialog-text', text: t('beats.empty.body') }),
            h(doc, 'div', { class: 'dialog-buttons' }, [
              h(doc, 'button', { class: 'button primary', type: 'button', 'data-answer': 'empty', text: t('beats.empty.yes'), on: { click: function () { close(); resolve(true); } } }),
              h(doc, 'button', { class: 'button', type: 'button', 'data-answer': 'keep', text: t('beats.empty.no'), on: { click: function () { close(); resolve(false); } } })
            ])
          ];
        }
      });
    });
  }

  ui.createBeatsPanel = createBeatsPanel;
  ui.askEmptyPalette = askEmptyPalette;
})();
