// SPDX-License-Identifier: GPL-3.0-or-later
// The drum grid under the piano roll (Simple slice 4, board desktop-19;
// docs/design/simple-mode.md 4.3; help text N.3): one row a drum of the
// song's kit, one box a step lined up with the roll's steps; a click adds
// or takes away a hit, a drag up or down makes it strong, normal or soft;
// the Beats menu fills the block from the 25 beats of presets/beats.md
// (loaded on first use); Change kit swaps the sounds and keeps the rhythm.
// The hits are the block's Drums part; they take turns with the Chords
// through the planner (planner-rules.md), as everything the song plays.
// Every change is one step of undo, and every click that can sound does
// (BGN-005). Hits are chosen with the Select tool, Shift or the Choose
// switch, and then moved, copied and nudged as every view's items are
// (docs/design/interaction.md 1.1 to 1.4); a plain click with the pencil
// still adds or takes away a hit (section 5). The workings are in
// drum-model.js.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var DRAG = 6;          // px a pointer moves before a press is a drag [A]
  var TOUCH_MAIN = 3;    // main drums shown on a tablet or phone: Kick, Snare, Hi-hat (board tablet-06)
  var PER_LEVEL = 14;    // px of drag up or down for each level [A: about half a row]

  // doc: the page. store: the app's store.
  // options: {
  //   sound(hits, rows): plays drum hits on their own
  //   editBlock(change): one undo step changing the current block's parts
  //   host: the element the menus open in (positioned)
  // }
  // -> { element, update(state, changed), scrollTo(x), setWidth(px) }
  function createDrumGrid(doc, store, options) {
    var h = ui.h, t = ui.t, model = ui.drumModel, core = App.core;
    var o = options;
    var sound = o.sound || function () {};

    function song() { return store.state.song; }
    function pi() { return store.patternIndex(); }
    function kit() { return core.kitOf(song()); }
    function steps() { return store.pattern().rows; }

    // ---- the head: Drums, the kit, Show more, Beats and Change kit
    var hint = h(doc, 'span', { class: 'drum-hint' });
    var beatsLabel = h(doc, 'span', { class: 'label' });
    var beatsButton = h(doc, 'button', {
      class: 'button drum-beats', type: 'button', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'data-help': 'simple.beats',
      on: { click: function () { if (menu && menu.kind === 'beats') closeMenu(); else openBeats(); } }
    }, [beatsLabel, ui.icon(doc, 'down', 12)]);
    var kitButton = h(doc, 'button', {
      class: 'button drum-kit', type: 'button', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'data-help': 'simple.change-kit',
      text: t('simple.change-kit'),
      on: { click: function () { if (menu && menu.kind === 'kit') closeMenu(); else openKits(kitButton); } }
    });
    // The kit's other drums, under Show more.
    var more = h(doc, 'div', { class: 'drum-more' });
    var showMore = ui.createShowMore(doc, more);
    showMore.element.addEventListener('click', function () { drawRows(); });
    // On a touch layout the grid can be folded away to give the roll room
    // (board tablet-22).
    var folded = false;
    var foldButton = h(doc, 'button', { class: 'button drum-fold touch-only', type: 'button', 'aria-expanded': 'true', 'data-help': 'simple.drums', text: t('touch.drums-hide'),
      on: { click: function () { folded = !folded; drawFold(); } } });
    function drawFold() {
      element.classList.toggle('folded', folded);
      foldButton.setAttribute('aria-expanded', String(!folded));
      foldButton.textContent = t(folded ? 'touch.drums-show' : 'touch.drums-hide');
    }
    // On a tablet or phone Change kit and Hide drums are in this menu on the bar.
    var dots = h(doc, 'button', { class: 'button drum-more-button touch-only', type: 'button', 'aria-label': t('touch.drums-more'), title: t('touch.drums-more'), 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'data-help': 'touch.more' }, [ui.icon(doc, 'more', 18)]);
    var dotsMenu = null;
    dots.addEventListener('click', function () {
      if (dotsMenu && dotsMenu.isOpen()) { dotsMenu.close(true); return; }
      closeMenu();
      dotsMenu = ui.popover(dots, {
        role: 'menu', label: t('touch.drums-more'), align: 'right', above: true, cls: 'menu-list more-list',
        build: function (close) {
          function item(text, run, cls) {
            return h(doc, 'button', { class: 'menu-item ' + cls, type: 'button', role: 'menuitem', on: { click: function () { close(false); run(); } } }, [h(doc, 'span', { class: 'menu-label', text: text })]);
          }
          return [
            item(t('simple.change-kit'), function () { openKits(dots); }, 'drums-kit'),
            item(t(folded ? 'touch.drums-show' : 'touch.drums-hide'), function () { folded = !folded; drawFold(); }, 'drums-fold')
          ];
        }
      });
      var first = dotsMenu.el.querySelector('.menu-item');
      if (first) first.focus();
    });
    // On a phone the head is the kit's name over a short line, Change kit at
    // its right, as board phone-09.
    var kitName = h(doc, 'strong', { class: 'drum-kitname' });
    var kitSub = h(doc, 'span', { class: 'drum-kitsub', text: t('touch.drums-sub') });
    // The key to the marks on the boxes, shown while the grid has any.
    var drumKey = h(doc, 'span', { class: 'drum-key', hidden: true, 'data-help': 'room.legend' }, [
      h(doc, 'span', { class: 'room-key' }, [h(doc, 'span', { class: 'room-swatch trick' }), t('room.trick')]),
      h(doc, 'span', { class: 'room-key' }, [h(doc, 'span', { class: 'room-swatch none' }), t('room.none')])
    ]);
    // The channel the planner plays the Drums on in this block (UIX-027, board desktop-66).
    var drumChannel = h(doc, 'span', { class: 'drum-channel', 'data-ch': '', 'data-help': 'channel.part' });
    var head = h(doc, 'div', { class: 'drum-head', 'data-help': 'simple.drums' }, [
      h(doc, 'strong', { class: 'drum-title', text: t('part.drums') }),
      drumChannel,
      h(doc, 'span', { class: 'drum-kitinfo' }, [kitName, kitSub]),
      hint,
      drumKey,
      h(doc, 'span', { class: 'grow' }),
      showMore.element,
      beatsButton,
      kitButton,
      foldButton,
      dots
    ]);

    // ---- the rows
    var rowsBox = h(doc, 'div', { class: 'drum-rows', role: 'group', 'data-help': 'simple.drum-box' });
    // On a phone the beats are a list under the rows (board phone-09), not a menu.
    var inline = h(doc, 'div', { class: 'beat-inline', 'data-help': 'simple.beats' });
    // The beat card under the grid on the Drums page (board desktop-165): which ready-made beat the grid holds,
    // Pick another beat and Clear the grid. Its words are drawn once the beat library has loaded.
    var cardName = h(doc, 'strong', { class: 'drum-beat-name' });
    var cardMini = h(doc, 'span', { class: 'drum-beat-mini' });
    var cardNote = h(doc, 'span', { class: 'drum-beat-note' });
    var cardPick = h(doc, 'button', { class: 'button drum-beat-pick', type: 'button', 'data-help': 'beats.help.card',
      on: { click: function () { doc.dispatchEvent(new doc.defaultView.CustomEvent('palette-beats-open')); } } });
    var cardClear = h(doc, 'button', { class: 'button drum-beat-clear', type: 'button', 'data-help': 'beats.help.card',
      on: { click: function () { startEditing(); o.editBlock(function (parts) { parts.drums = []; }); store.set({ notice: t('beats.notice.cleared') }); } } });
    var cardLabel = h(doc, 'span', { class: 'drum-beat-label' });
    var cardText = h(doc, 'p', { class: 'drum-beat-text' });
    var cardOwn = h(doc, 'p', { class: 'drum-beat-text' });
    var beatCard = h(doc, 'section', { class: 'drum-beat-card', hidden: '', 'data-help': 'beats.help.card' }, [
      h(doc, 'div', { class: 'drum-beat-head' }, [cardLabel, cardName, cardMini, cardNote, h(doc, 'span', { class: 'grow' }), cardPick, cardClear]), cardText, cardOwn]);
    var element = h(doc, 'section', { class: 'drum-grid', 'aria-label': t('part.drums'), 'data-help': 'simple.drums' }, [head, rowsBox, inline, beatCard]);

    function levelWord(level) { return t('drums.level.' + level); }

    var roomMap = null;        // the room map drawn (four-parts.md 3)
    var ROOM_TITLE = { trick: 'room.trick', none: 'room.none' };
    // A box's words and mark from the room answer (null: not worked out yet, drawn plain).
    function markBox(box, label, level, room) {
      var state = room && room.state !== 'room' ? room.state : '';
      var title = level ? t('drums.box-level', { box: label, level: levelWord(level) }) : label;
      if (state) title += ' · ' + t(level && state === 'none' ? 'map.not-heard' : ROOM_TITLE[state]);
      box.title = title;
      box.classList.remove('room-trick', 'room-none');
      box.removeAttribute('data-room');
      if (state) { box.classList.add('room-' + state); box.setAttribute('data-room', state); }
    }
    // A hit with a drum of its own: the dot and its words (EDT-027).
    function ownMap() {
      var out = {};
      var parts = song().patterns[pi()].parts || {};
      var k = kit();
      (parts.drums || []).forEach(function (x) {
        if (x.sound === undefined) return;
        var e = core.paletteEntry(song(), x.sound);
        if (e && e.kind === 'drum') out[core.resolveDrum(k, x.drum) + ':' + x.row] = e;
      });
      return out;
    }
    function markOwn(box, entry, drumName) {
      var had = box.querySelector('.roll-note-own');
      if (had) box.removeChild(had);
      box.classList.toggle('own-sound', !!entry);
      if (!entry) { box.style.removeProperty('--sound'); return; }
      box.style.setProperty('--sound', ui.soundPalette.colourOf(entry));
      box.appendChild(h(doc, 'span', { class: 'roll-note-own', 'aria-hidden': 'true' }));
      box.title += ' · ' + t('spal.hit.hover', { sound: entry.name, kit: kit().name, drum: String(drumName).toLowerCase() });
    }
    function rowFor(r, cells, n, name) {
      var owns = ownMap();
      var strip = h(doc, 'div', { class: 'drum-strip' });
      for (var step = 0; step < n; step++) {
        var level = cells[r.id + ':' + step];
        var label = t('simple.drum-box', { drum: r.name, n: step + 1 });
        var box = h(doc, 'button', {
          class: 'drum-box' + (step % 4 === 0 ? ' beat' : ''), type: 'button', 'data-drum': r.id, 'data-step': step,
          'aria-pressed': String(!!level), 'data-level': level ? String(level) : '0', 'aria-label': label,
          title: label
        });
        if (level) box.setAttribute('data-ia-item', r.id + ':' + step);
        // Marks already worked out are drawn at once; the rest are filled in a moment later (fillMarks).
        markBox(box, label, level, roomMap ? roomMap.peek(r.id, step) : null);
        markOwn(box, level ? owns[r.id + ':' + step] : null, r.name);
        strip.appendChild(box);
      }
      return h(doc, 'div', { class: 'drum-row', 'data-drum': r.id }, [
        h(doc, 'span', { class: 'drum-name', text: name }),
        h(doc, 'div', { class: 'drum-view' }, [strip])
      ]);
    }

    // The room marks the planner has to work out, in pieces of about MARK_SLICE_MS between
    // pauses, so the boxes are on screen and the page answers while they come. A draw
    // made again drops the pieces still waiting and starts over with what is kept.
    var MARK_SLICE_MS = 8;   // [A: a piece a phone can do inside one frame at its slowest]
    var markRun = 0;
    var markTimer = 0;
    function nowMs() { var w = doc.defaultView; return w && w.performance ? w.performance.now() : Date.now(); }
    function fillMarks(cells) {
      markRun++;
      var run = markRun;
      var win = doc.defaultView || window;
      if (markTimer) { win.clearTimeout(markTimer); markTimer = 0; }
      var map = roomMap;
      var todo = allBoxes().filter(function (b) { return !map.peek(b.getAttribute('data-drum'), Number(b.getAttribute('data-step'))); });
      var at = 0;
      // data-marked says whether every box shows its room mark yet.
      rowsBox.setAttribute('data-marked', todo.length ? 'false' : 'true');
      function piece() {
        markTimer = 0;
        if (run !== markRun) return;
        var until = nowMs() + MARK_SLICE_MS;
        do {
          if (at >= todo.length) break;
          var b = todo[at++];
          var drum = b.getAttribute('data-drum');
          var step = Number(b.getAttribute('data-step'));
          markBox(b, b.getAttribute('aria-label'), cells[drum + ':' + step], map.at(drum, step));
        } while (nowMs() < until);
        drumKey.hidden = !rowsBox.querySelector('.drum-box[data-room]');
        if (at < todo.length) markTimer = win.setTimeout(piece, 0);
        else rowsBox.setAttribute('data-marked', 'true');
      }
      if (todo.length) markTimer = win.setTimeout(piece, 0);
    }

    function touchLayout() { var c = store.state.layoutClass; return c === 'tablet' || c === 'phone'; }
    // The boxes are one Tab stop: the one last used (or the first) is in the Tab order and the
    // arrows move inside the grid; the rest are reached by arrows only.
    var current = null;
    function allBoxes() { return Array.prototype.slice.call(rowsBox.querySelectorAll('.drum-box')); }
    function fixStops() {
      var boxes = allBoxes();
      var stop = null;
      boxes.forEach(function (b) {
        if (current && b.getAttribute('data-drum') === current.drum && b.getAttribute('data-step') === current.step) stop = b;
      });
      if (!stop) stop = boxes[0] || null;
      boxes.forEach(function (b) { b.setAttribute('tabindex', b === stop ? '0' : '-1'); });
    }
    rowsBox.addEventListener('focusin', function (e) {
      var b = boxOf(e.target);
      if (!b) return;
      current = { drum: b.getAttribute('data-drum'), step: b.getAttribute('data-step') };
      fixStops();
    });
    // The rows as drawn: which drums, under which names, over how many steps. While that stays
    // the same, a draw updates the boxes already on screen rather than making new ones, so a box
    // being pressed, focused or read is the same box after any change elsewhere in the app.
    var drawnKey = null;
    function rowsKey(shown, extra, n) {
      var ids = function (rows) { return rows.map(function (r) { return r.id + '=' + r.name; }).join(','); };
      return n + '|' + ids(shown) + '|' + (extra.length && showMore.isOpen() ? ids(extra) : '');
    }
    function refreshRows(cells) {
      var names = {};
      model.rowsFor(song(), pi(), true).forEach(function (r) { names[r.id] = r.name; });
      var owns = ownMap();
      allBoxes().forEach(function (b) {
        var drum = b.getAttribute('data-drum');
        var step = Number(b.getAttribute('data-step'));
        var level = cells[drum + ':' + step];
        var label = t('simple.drum-box', { drum: names[drum], n: step + 1 });
        b.setAttribute('aria-pressed', String(!!level));
        b.setAttribute('data-level', level ? String(level) : '0');
        if (level) b.setAttribute('data-ia-item', drum + ':' + step); else b.removeAttribute('data-ia-item');
        b.setAttribute('aria-label', label);
        if (!why) b.classList.remove('room-pick');
        markBox(b, label, level, roomMap.peek(drum, step));
        markOwn(b, level ? owns[drum + ':' + step] : null, names[drum]);
      });
    }
    function drawRows() {
      var held = doc.activeElement && boxOf(doc.activeElement) && rowsBox.contains(doc.activeElement) ? { drum: doc.activeElement.getAttribute('data-drum'), step: doc.activeElement.getAttribute('data-step') } : null;
      var s = song();
      var hidden = !!store.state.hiddenParts.drums;
      var all = model.rowsFor(s, pi(), true);
      // The Drums page is the grid alone: every row of the kit, no Show more (boards desktop-165, tablet-137).
      // A phone keeps its Write page's drum view there for now.
      var whole = store.state.partPage === 'drums' && store.state.layoutClass !== 'phone';
      var shown = whole ? all : model.rowsFor(s, pi(), false, touchLayout() ? TOUCH_MAIN : 0);
      var extra = all.filter(function (r) { return !shown.some(function (x) { return x.id === r.id; }); });
      showMore.element.hidden = hidden || !extra.length;
      var n = steps();
      var key = hidden ? null : rowsKey(shown, extra, n);
      if (key !== null && key === drawnKey && rowsBox.querySelector('.drum-box')) {
        var kept = model.cells(s, pi());
        roomMap = model.roomMap(s, pi());
        refreshRows(kept);
        drumKey.hidden = !rowsBox.querySelector('.drum-box[data-room]');
        fillMarks(kept);
        place();
        fixStops();
        markChosen();
        return;
      }
      drawnKey = key;
      ui.clear(rowsBox);
      ui.clear(more);
      if (hidden) { markRun++; markChosen(); return; }
      var cells = model.cells(s, pi());
      roomMap = model.roomMap(s, pi());
      shown.forEach(function (r) { rowsBox.appendChild(rowFor(r, cells, n, r.name)); });
      if (extra.length && showMore.isOpen()) {
        extra.forEach(function (r) { more.appendChild(rowFor(r, cells, n, r.name)); });
      }
      rowsBox.appendChild(more);
      drumKey.hidden = !rowsBox.querySelector('.drum-box[data-room]');
      fillMarks(cells);
      rowsBox.style.setProperty('--steps', String(n));
      place();
      fixStops();
      markChosen();
      if (held) { var again = rowsBox.querySelector('.drum-box[data-drum="' + held.drum + '"][data-step="' + held.step + '"]'); if (again) again.focus(); }
    }

    // The boxes line up with the roll's steps: the strip is the roll
    // grid's width and moves with its sideways scroll.
    var width = 0, scroll = 0;
    function place() {
      if (width) element.style.setProperty('--grid-w', width + 'px');
      element.style.setProperty('--scroll', (-scroll) + 'px');
    }

    function state0() { return store.state; }
    function drawHead() {
      var name = kit().name;
      if (ui.channelModel) {
        var dc = ui.channelModel.forBlock(song(), pi()).part('drums');
        drumChannel.textContent = ui.channelModel.text(song(), dc);
        drumChannel.setAttribute('title', ui.channelModel.hover(song(), dc));
      }
      kitName.textContent = name;
      hint.textContent = state0().touch ? t('touch.drums-tap', { kit: name }) : t('drums.hint', { kit: name });
      rowsBox.setAttribute('aria-label', t('simple.drums', { kit: name }));
      var beats = App.presets.beats;
      var id = beats ? model.beatOf(song(), pi(), beats) : null;
      var b = id ? model.findBeat(beats, id) : null;
      var why = '';
      var beatName = b ? b.name : '';
      // A ready-made beat of the palette's library, or one of its versions for the tempo (SND-034).
      if (!b && haveBeatLibrary()) {
        var found = ui.beatModel.identify(hitsNow(), steps());
        if (found) {
          beatName = found.version === 'written' ? found.beat.name : t('beats.label.version', { beat: found.beat.name, version: t('beats.version.' + found.version) });
          if (found.version !== 'written') why = t('beats.why.' + found.version, { beat: found.beat.name, bpm: bpmNow() });
        }
      }
      beatsLabel.textContent = beatName ? t('simple.beats', { name: beatName }) : t('drums.beats');
      if (why) beatsButton.setAttribute('title', why); else beatsButton.removeAttribute('title');
    }

    // ---- ready-made beats of the palette (SND-034): used by Use, by a drop on the grid, by the Drums page
    function hitsNow() { return (song().patterns[pi()].parts || {}).drums || []; }
    function bpmNow() { return Math.round(core.paceBpm(song(), core.songPace(song())) || 0); }
    var libraryAsked = false;
    // Whether the beat library is loaded; asks for it once where the song or the Drums page needs it.
    function haveBeatLibrary() {
      if (ui.beatModel) return true;
      var needs = core.paletteBeats(song()).length > 0 || store.state.partPage === 'drums';
      if (needs && !libraryAsked) {
        libraryAsked = true;
        App.load('beatLibrary').then(function () { drawHead(); drawBeatCard(); }, function () { /* the beat card stays empty */ });
      }
      return false;
    }
    function applyBeat(b) {
      if (!ui.beatModel) { App.load('beatLibrary').then(function () { applyBeat(b); }, function (e) { store.set({ notice: e && e.message ? e.message : String(e) }); }); return; }
      var c = ui.beatModel.choose(b, bpmNow(), core.paletteOption(song(), 'suit'));
      var n = steps();
      closeMenu();
      startEditing();
      o.editBlock(function (parts) { parts.drums = ui.beatModel.hits(c.beat, n); });
      store.set({ notice: c.version === 'written' ? t('beats.notice.used', { beat: b.name }) : t('beats.notice.used.version', { beat: b.name, version: t('beats.version.' + c.version) }) });
    }
    function drawBeatCard() {
      var shown = store.state.partPage === 'drums' && store.state.layoutClass !== 'phone';
      beatCard.hidden = !shown;
      if (!shown || !haveBeatLibrary()) return;
      var bm = ui.beatModel;
      var hits = hitsNow();
      var found = bm.identify(hits, steps());
      cardLabel.textContent = t('beats.card.label');
      ui.clear(cardMini);
      var bpm = bpmNow();
      if (found) {
        cardName.textContent = found.version === 'written' ? found.beat.name : t('beats.label.version', { beat: found.beat.name, version: t('beats.version.' + found.version) });
        bm.picture(found.beat).forEach(function (l) { cardMini.appendChild(h(doc, 'span', { class: 'beat-cell', 'data-l': String(l) })); });
        cardMini.style.setProperty('--cells', String(found.beat.steps));
        var inside = core.paletteBeats(song()).indexOf(found.beat.id) !== -1;
        cardNote.textContent = t(inside ? 'beats.card.in' : 'beats.card.out') + ' \u00b7 ' + t('beats.card.plays', { bpm: bpm });
      } else {
        cardName.textContent = t(hits.length ? 'beats.card.mine' : 'beats.card.none');
        cardNote.textContent = t('beats.card.plays', { bpm: bpm });
      }
      cardPick.textContent = t('beats.card.pick');
      cardClear.textContent = t('beats.card.clear');
      cardClear.disabled = !hits.length;
      cardText.textContent = t('beats.card.text', { state: t(core.paletteOption(song(), 'suit') ? 'beats.card.state.on' : 'beats.card.state.off') });
      cardOwn.textContent = t('beats.card.own');
    }

    // ---- a press on a box: with the pencil a click toggles and a drag up or down sets the
    // level; with the Select tool, Shift or the Choose switch a press chooses hits (1.1), and a
    // drag of a chosen hit moves every chosen one (1.2).
    var ia = ui.interact;
    var press = null;
    function boxOf(target) { return target && target.closest ? target.closest('.drum-box') : null; }
    function startEditing() {
      if (store.state.part !== 'drums') store.set({ part: 'drums', note: null });
    }
    function hit(drum, step, level) {
      var x = { row: 0, drum: drum };
      if (level && level !== model.NORMAL) x.level = level;
      // Heard unless Settings says not (interaction.md 1.9).
      if (ui.interact.hearing()) sound([x], 1);
    }

    // The choice: hits as 'drum:step', kept while the block shown stays the same.
    var chosen = [];
    var anchorId = null;
    var choseIn = null;
    var lastStep = 0;          // the step last pressed: where Paste goes when nothing is chosen
    function idOf(drum, step) { return drum + ':' + step; }
    function pickOf(id) { var i = id.lastIndexOf(':'); return { drum: id.slice(0, i), step: Number(id.slice(i + 1)) }; }
    function hitBoxes() { return allBoxes().filter(function (b) { return b.getAttribute('aria-pressed') === 'true'; }); }
    function idOfBox(b) { return idOf(b.getAttribute('data-drum'), b.getAttribute('data-step')); }
    function boxFor(id) { var p = pickOf(id); return rowsBox.querySelector('.drum-box[data-drum="' + p.drum + '"][data-step="' + p.step + '"]'); }
    // The hits shown, along the time axis (top row first at each step).
    function orderIds() {
      return hitBoxes().map(function (b, k) { return { id: idOfBox(b), step: Number(b.getAttribute('data-step')), k: k }; })
        .sort(function (a, b) { return a.step - b.step || a.k - b.k; }).map(function (x) { return x.id; });
    }
    function markChosen() {
      if (choseIn !== pi()) { chosen = []; anchorId = null; choseIn = pi(); }
      var shown = {};
      hitBoxes().forEach(function (b) { shown[idOfBox(b)] = true; });
      chosen = chosen.filter(function (id) { return shown[id]; });
      allBoxes().forEach(function (b) { b.classList.toggle('ia-chosen', chosen.indexOf(idOfBox(b)) !== -1); });
    }
    // Choosing hits lets the roll's notes go (the keys then act on the hits).
    function setChosen(ids, keepAnchor) {
      chosen = ids.slice();
      if (!keepAnchor) anchorId = chosen.length ? chosen[chosen.length - 1] : null;
      var st = store.state;
      if (chosen.length && (st.part !== 'drums' || st.note || (st.selection && st.selection.length))) store.set({ part: 'drums', note: null, selection: [] });
      markChosen();
    }
    function chosenPicks() { return chosen.map(pickOf); }
    function partsNow() { return song().patterns[pi()].parts || {}; }
    // One undo step on the chosen hits; `change(parts)` returns the picks to choose after, or null.
    function editChosen(change) {
      var after = null;
      startEditing();
      o.editBlock(function (parts) { after = change(parts); return after ? undefined : false; });
      if (!after) return false;
      setChosen(after.map(function (p) { return idOf(p.drum, p.step); }));
      var first = model.hitsAt(partsNow(), kit(), after)[0];
      if (first) hit(first.drum, first.step, first.level);
      return true;
    }
    function moveChosen(by, copy) {
      if (!chosen.length || !by) return false;
      var picks = chosenPicks();
      return editChosen(function (parts) { return model.moveHits(parts, kit(), picks, by, copy, steps()); });
    }
    function pasteHits(hits, at) {
      return editChosen(function (parts) { var placed = model.putHits(parts, kit(), hits, at, steps()); return placed.length ? placed : null; });
    }
    function lastChosenStep() { return Math.max.apply(null, chosenPicks().map(function (p) { return p.step; })); }

    // The distance from one box to the next: one grid step.
    function stepPx() {
      var strip = rowsBox.querySelector('.drum-strip');
      var bs = strip ? strip.children : [];
      return bs.length > 1 ? bs[1].getBoundingClientRect().left - bs[0].getBoundingClientRect().left : 20;
    }
    var boxEl = h(doc, 'div', { class: 'ia-box', 'aria-hidden': 'true', style: 'position: fixed' });
    function dropBox() { if (boxEl.parentNode) boxEl.parentNode.removeChild(boxEl); }
    var moving = null;         // { session, by }: the drag of the chosen hits going on
    function clearDrop() { Array.prototype.forEach.call(rowsBox.querySelectorAll('.drum-box.ia-drop'), function (b) { b.classList.remove('ia-drop'); }); }
    // The boxes the chosen hits will land on, marked; a drop past the block's ends is not allowed.
    function showDrop(by) {
      clearDrop();
      var n = steps();
      var out = false;
      chosenPicks().forEach(function (p) {
        var to = p.step + by;
        if (to < 0 || to >= n) { out = true; return; }
        var b = boxFor(idOf(p.drum, to));
        if (b) b.classList.add('ia-drop');
      });
      if (moving) moving.session.blocked(out);
      return !out;
    }
    function endMoving() { clearDrop(); if (moving) moving.session.end(); moving = null; }

    rowsBox.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      var b = boxOf(e.target);
      if (!b) return;
      var drum = b.getAttribute('data-drum');
      var step = Number(b.getAttribute('data-step'));
      var id = idOf(drum, step);
      var isHit = b.getAttribute('aria-pressed') === 'true';
      var level = Number(b.getAttribute('data-level'));
      var mode = ia.how(e, ia.chooseOn());
      var selecting = store.state.tool === 'select';
      lastStep = step;
      // The Rubber (interaction.md 1.11): the hits a press or a drag crosses are taken out, in one
      // step of undo, at the lift.
      if (store.state.tool === 'rubber') {
        press = { kind: 'rubber', gone: [] };
        if (rowsBox.setPointerCapture) { try { rowsBox.setPointerCapture(e.pointerId); } catch { /* moves still arrive on the rows */ } }
        e.preventDefault();
        rubAt(e);
        return;
      }
      // Alt+click a hit takes its loudness for the hits to come (interaction.md 1.10).
      if (e.altKey && isHit && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        store.set({ drumLevel: level || model.NORMAL });
        return;
      }
      var base = { helps: ui.helpPresses || 0, box: b, drum: drum, step: step, id: id, x: e.clientX, y: e.clientY, pointer: e.pointerType, mode: mode, moved: false };
      press = null;
      if (rowsBox.setPointerCapture) { try { rowsBox.setPointerCapture(e.pointerId); } catch { /* moves still arrive on the rows */ } }
      e.preventDefault();
      if (mode === 'range') {
        // Shift: a click chooses the hits from the last chosen to this one, a drag draws a box
        // (with the Select tool it adds to the choice; with the pencil Shift is what draws it).
        press = Object.assign(base, { kind: 'box', add: selecting, before: chosen.slice(), isHit: isHit });
        return;
      }
      if (isHit && (selecting || mode === 'toggle' || chosen.indexOf(id) !== -1)) {
        var was = chosen.indexOf(id) !== -1;
        if (!was) { var r = ia.pick(orderIds(), chosen, anchorId, id, mode); setChosen(r.chosen); anchorId = r.anchor; }
        press = Object.assign(base, { kind: 'held', was: was });
        return;
      }
      if (selecting) { press = Object.assign(base, { kind: 'box', add: false, before: [], clears: mode === 'only' }); return; }
      if (mode === 'toggle') return;      // Ctrl or the Choose switch on an empty box: the choice only
      // The pencil: the choice is let go; a click adds or takes away a hit, a drag up or down sets its level.
      if (chosen.length) setChosen([]);
      press = Object.assign(base, { kind: 'level', from: level || 0, level: level || model.NORMAL });
    });
    // The hit under the pointer, marked for the Rubber.
    function rubAt(e) {
      var under = doc.elementFromPoint ? doc.elementFromPoint(e.clientX, e.clientY) : null;
      var b = boxOf(under);
      if (!b || !rowsBox.contains(b) || b.getAttribute('aria-pressed') !== 'true' || b.classList.contains('ia-rubbed')) return;
      b.classList.add('ia-rubbed');
      press.gone.push({ drum: b.getAttribute('data-drum'), step: Number(b.getAttribute('data-step')) });
    }
    rowsBox.addEventListener('pointermove', function (e) {
      if (!press) return;
      var p = press;
      if (p.kind === 'rubber') { rubAt(e); return; }
      var far = p.pointer === 'mouse' ? DRAG : (ui.TOUCH_SLOP || 10);
      if (p.kind === 'box') {
        if (!p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) <= far) return;
        p.moved = true;
        var x0 = Math.min(p.x, e.clientX), x1 = Math.max(p.x, e.clientX), y0 = Math.min(p.y, e.clientY), y1 = Math.max(p.y, e.clientY);
        if (!boxEl.parentNode) rowsBox.appendChild(boxEl);
        boxEl.style.left = x0 + 'px'; boxEl.style.top = y0 + 'px';
        boxEl.style.width = (x1 - x0) + 'px'; boxEl.style.height = (y1 - y0) + 'px';
        var inside = hitBoxes().filter(function (b) { var r = b.getBoundingClientRect(); return r.right >= x0 && r.left <= x1 && r.bottom >= y0 && r.top <= y1; }).map(idOfBox);
        chosen = ia.boxPick(p.before, inside, p.add);
        markChosen();
        return;
      }
      if (p.kind === 'held') {
        if (!moving) {
          if (Math.abs(e.clientX - p.x) <= far) return;
          if (chosen.indexOf(p.id) === -1) { press = null; return; }   // a Ctrl press took it out: nothing to drag
          moving = { session: ia.beginDrag({ kind: 'move', copies: true, cancel: function () { clearDrop(); moving = null; press = null; } }), by: 0 };
        }
        moving.session.update(e);
        // Snap (interaction.md 1.12): by the shared grid; Alt held, freely.
        var grain = moving.session.free() ? 1 : ia.snapSize(song(), store.state.snap);
        moving.by = Math.round((e.clientX - p.x) / stepPx() / grain) * grain;
        showDrop(moving.by);
        return;
      }
      var dy = e.clientY - p.y;
      if (!p.moved && Math.abs(dy) < DRAG) return;
      p.moved = true;
      var start = p.from || model.NORMAL;
      var lv = Math.max(1, Math.min(3, start + Math.round(-dy / PER_LEVEL)));
      if (lv !== p.level || p.box.getAttribute('data-level') === '0') {
        p.level = lv;
        p.box.setAttribute('data-level', String(lv));
      }
    });
    function endPress() {
      var p = press;
      press = null;
      if (!p) return;
      if (p.kind === 'rubber') {
        if (p.gone.length) {
          startEditing();
          o.editBlock(function (parts) { model.removeHits(parts, kit(), p.gone); });
          setChosen([]);
        }
        drawRows();
        return;
      }
      dropBox();
      // A long press on a touch screen showed this box's help or menu: the lift changes nothing.
      if ((ui.helpPresses || 0) !== p.helps) { endMoving(); drawRows(); return; }
      if (p.kind === 'box') {
        if (p.moved) { setChosen(chosen); return; }
        if (p.mode === 'range' && p.isHit) { var r = ia.pick(orderIds(), chosen, anchorId, p.id, 'range'); setChosen(r.chosen, true); anchorId = r.anchor; }
        else if (p.clears) setChosen([]);
        return;
      }
      if (p.kind === 'held') {
        if (moving) {
          var by = moving.by, copy = moving.session.copy();
          var ok = showDrop(by);
          endMoving();
          if (ok && by) moveChosen(by, copy);
          return;
        }
        if (!p.was) return;
        if (p.mode === 'toggle') { var t2 = ia.pick(orderIds(), chosen, anchorId, p.id, 'toggle'); setChosen(t2.chosen); anchorId = t2.anchor; return; }
        if (store.state.tool === 'select') { setChosen([p.id]); return; }
        // The pencil: a click on a chosen hit takes it away, as on any hit.
        setChosen([]);
        startEditing();
        toggleBox(p.drum, p.step);
        return;
      }
      var k = kit();
      if (p.moved && blocked(p.drum, p.step)) { drawRows(); toggleBox(p.drum, p.step); return; }
      startEditing();
      if (p.moved) {
        o.editBlock(function (parts) { model.setLevel(parts, k, p.drum, p.step, p.level); });
        hit(p.drum, p.step, p.level);
        return;
      }
      toggleBox(p.drum, p.step);
    }
    // No room (four-parts.md 3): in Simple view nothing is placed on a hatched box; the reasons and the
    // smallest changes are offered instead. In Pro view the hit is placed and marked not heard.
    var why = null;
    function closeWhy() {
      if (why && why.parentNode) why.parentNode.removeChild(why);
      why = null;
      Array.prototype.forEach.call(rowsBox.querySelectorAll('.drum-box.room-pick'), function (b) { b.classList.remove('room-pick'); });
    }
    function drumName(id) {
      var d = kit().drums.filter(function (x) { return x.id === id; })[0];
      return (d ? d.name : id).toLowerCase();
    }
    function showWhy(drum, step) {
      closeWhy();
      var ideas = model.suggestions(song(), pi(), drum, step);
      var openedAt = store.state.layoutClass === 'desktop' ? 0 : Date.now();   // a touch's click can land on the sheet that opened under the finger
      var name = drumName(drum);
      var titleText = t('map.drum-title', { drum: name });
      var buttons = ideas.map(function (idea) {
        var label = idea.kind === 'later'
          ? (idea.steps === 1 ? t('room.later.one') : t('room.later', { n: idea.steps }))
          : (idea.steps === 1 ? t('map.earlier.one') : t('map.earlier', { n: idea.steps }));
        return h(doc, 'button', {
          class: 'button room-fix', type: 'button', 'data-help': 'room.fix', text: label,
          on: { click: function () { if (Date.now() - openedAt < 400) return; closeWhy(); startEditing(); o.editBlock(function (parts) { model.toggle(parts, kit(), drum, idea.step); }); hit(drum, idea.step, model.NORMAL); } }
        });
      });
      why = h(doc, 'div', { class: 'room-why drum-why', role: 'dialog', 'aria-label': titleText, 'data-help': 'room.why' }, [
        h(doc, 'span', { class: 'room-why-handle touch-only', 'aria-hidden': 'true' }),
        h(doc, 'div', { class: 'room-why-title' }, [ui.icon(doc, 'warn', 13), h(doc, 'span', { text: titleText })]),
        h(doc, 'p', { text: ideas.length ? t('room.why', { parts: t('room.parts') }) : t('room.nothing-fits') })
      ].concat(buttons).concat([
        h(doc, 'button', { class: 'button room-why-close touch-only', type: 'button', 'data-help': 'touch.close', text: t('touch.close'), on: { click: closeWhy } })
      ]));
      o.host.appendChild(why);
      var box = rowsBox.querySelector('.drum-box[data-drum="' + drum + '"][data-step="' + step + '"]');
      if (box && store.state.layoutClass !== 'phone') {
        box.classList.add('room-pick');
        var br = box.getBoundingClientRect();
        var hr = o.host.getBoundingClientRect();
        // Beside the box tapped, above it where the grid is at the foot, kept inside the stage.
        why.style.left = Math.max(8, Math.min(br.right - hr.left + 8, hr.width - why.offsetWidth - 8)) + 'px';
        why.style.top = Math.max(8, Math.min(br.top - hr.top - why.offsetHeight - 6, hr.height - why.offsetHeight - 8)) + 'px';
      }
      if (box) box.classList.add('room-pick');
      if (buttons[0]) buttons[0].focus();
    }
    doc.addEventListener('pointerdown', function (e) { if (why && !why.contains(e.target) && !rowsBox.contains(e.target)) closeWhy(); });
    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape' && why) closeWhy(); });
    function blocked(drum, step) {
      return store.state.view === 'simple' && !model.cells(song(), pi())[drum + ':' + step] && !!roomMap && roomMap.at(drum, step).state === 'none';
    }
    function toggleBox(drum, step) {
      closeWhy();
      var held = rowsBox.querySelector('.drum-box.room-pick');
      if (held) held.classList.remove('room-pick');
      if (blocked(drum, step)) {
        store.set({ notice: t('map.drum-title', { drum: drumName(drum) }) });
        showWhy(drum, step);
        return;
      }
      var done = '';
      // A hit added takes the loudness Alt+click took (interaction.md 1.10), else normal.
      var took = store.state.drumLevel || model.NORMAL;
      o.editBlock(function (parts) { done = model.toggle(parts, kit(), drum, step); if (done === 'added' && took !== model.NORMAL) model.setLevel(parts, kit(), drum, step, took); });
      if (done === 'added') hit(drum, step, took);
    }
    rowsBox.addEventListener('pointerup', endPress);
    rowsBox.addEventListener('pointercancel', function () { press = null; dropBox(); endMoving(); drawRows(); });
    // The keyboard: Enter or Space toggles; the arrow keys change the level.
    rowsBox.addEventListener('click', function (e) {
      var b = boxOf(e.target);
      if (!b || e.detail !== 0) return;
      startEditing();
      toggleBox(b.getAttribute('data-drum'), Number(b.getAttribute('data-step')));
      focusBox(b.getAttribute('data-drum'), b.getAttribute('data-step'));
    });
    rowsBox.addEventListener('keydown', function (e) {
      var b = boxOf(e.target);
      // With hits chosen the arrows act on them (1.4, through the shared layer): Left and Right
      // nudge, Up and Down make them louder or softer. Esc lets them go; then the arrows move again.
      if (chosen.length && /^Arrow/.test(e.key) && !e.altKey) return;
      if (b && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey) {
        // Left and Right step along the row, Home and End go to its ends, Page Up and Page Down
        // to the drum above and below; Up and Down change how hard the hit is (below).
        var row = b.closest('.drum-row');
        var inRow = row ? Array.prototype.slice.call(row.querySelectorAll('.drum-box')) : [];
        var at = inRow.indexOf(b);
        var go = null;
        if (e.key === 'ArrowRight') go = inRow[at + 1];
        else if (e.key === 'ArrowLeft') go = inRow[at - 1];
        else if (e.key === 'Home') go = inRow[0];
        else if (e.key === 'End') go = inRow[inRow.length - 1];
        else if (e.key === 'PageDown' || e.key === 'PageUp') {
          var rowsAll = Array.prototype.slice.call(rowsBox.querySelectorAll('.drum-row'));
          var other = rowsAll[rowsAll.indexOf(row) + (e.key === 'PageDown' ? 1 : -1)];
          if (other) go = other.querySelectorAll('.drum-box')[at];
        }
        if (go !== null) {
          e.preventDefault();
          e.stopPropagation();
          if (go) go.focus();
          return;
        }
      }
      if (!b || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
      e.preventDefault();
      e.stopPropagation();
      var drum = b.getAttribute('data-drum');
      var step = Number(b.getAttribute('data-step'));
      var level = Number(b.getAttribute('data-level')) || model.NORMAL;
      var to = Math.max(1, Math.min(3, level + (e.key === 'ArrowUp' ? 1 : -1)));
      if (blocked(drum, step)) { toggleBox(drum, step); return; }
      startEditing();
      o.editBlock(function (parts) { model.setLevel(parts, kit(), drum, step, to); });
      hit(drum, step, to);
      focusBox(drum, String(step));
    });
    function focusBox(drum, step) {
      var b = rowsBox.querySelector('.drum-box[data-drum="' + drum + '"][data-step="' + step + '"]');
      if (b) b.focus();
    }

    // ---- a box's own menu and its double click (interaction.md 1.5, section 2): Loudness (soft,
    // normal, accent) and Clear this row, then Play from here and What is this? A double click
    // ticks or unticks, as a click (its first press did; the second changes nothing more).
    function boxCtx(target) {
      var b = boxOf(target);
      return b ? { el: b, drum: b.getAttribute('data-drum'), step: Number(b.getAttribute('data-step')) } : null;
    }
    function boxMenu(c, e) {
      var id = idOf(c.drum, c.step);
      var isHit = c.el.getAttribute('aria-pressed') === 'true';
      // A right click on a hit not chosen chooses it alone first (the Edit rows act on it).
      if (isHit && chosen.indexOf(id) === -1) setChosen([id]);
      var group = isHit && chosen.length > 1 && chosen.indexOf(id) !== -1 ? chosenPicks() : null;
      var level = function (to) {
        return function () {
          if (group) { editChosen(function (parts) { group.forEach(function (p) { model.setLevel(parts, kit(), p.drum, p.step, to); }); return group; }); return; }
          if (blocked(c.drum, c.step)) { toggleBox(c.drum, c.step); return; }
          startEditing();
          o.editBlock(function (parts) { model.setLevel(parts, kit(), c.drum, c.step, to); });
          hit(c.drum, c.step, to);
        };
      };
      var rows = song().patterns[pi()].rows;
      var bar = model.barAt(song(), pi(), c.step);
      var clip = ia.latest();
      var beat = clip && clip.kind === 'drums' && clip.data && clip.data.beat ? clip.data.hits : null;
      var barHas = (partsNow().drums || []).some(function (x) { return x.row >= bar.from && x.row < bar.to; });
      return {
        label: c.el.getAttribute('aria-label'), at: e && e.clientX ? { x: e.clientX, y: e.clientY } : null, words: 'simple', view: 'drum-grid',
        own: [
          { heading: 'note.loudness' },
          { key: 'drum.loudness.soft', run: level(1) },
          { key: 'drum.loudness.normal', run: level(model.NORMAL) },
          { key: 'drum.loudness.accent', run: level(3) },
          { key: 'drum.clear-row', run: Object.keys(model.cells(song(), pi())).some(function (k) { return k.indexOf(c.drum + ':') === 0; }) ? function () {
            startEditing();
            o.editBlock(function (parts) {
              var gone = [];
              for (var st = 0; st < rows; st++) model.at(parts, kit(), c.drum, st).forEach(function (i) { gone.push(i); });
              parts.drums = (parts.drums || []).filter(function (x, i) { return gone.indexOf(i) === -1; });
            });
          } : null },
          // The bar's hits from its start, on the clipboard every view shares; Paste beat puts
          // them in place of another bar's hits.
          { key: 'drum.copy-beat', run: barHas ? function () { ia.put('drums', { hits: model.barBeat(partsNow(), kit(), bar), beat: true }, 'drum-grid'); } : null },
          { key: 'drum.paste-beat', run: beat ? function () {
            editChosen(function (parts) { var placed = model.pasteBeat(parts, kit(), bar, beat); return placed.length ? placed : null; });
          } : null }
        ],
        play: ia.playRows({ view: 'drum-grid', here: { position: store.state.position, row: c.step } })
      };
    }
    // The shared layer: keys and the Edit rows on the chosen hits (1.3, 1.4).
    ia.register('drum-grid', {
      root: rowsBox, axis: 'x', drawsOnClick: true,
      // The chosen hits' steps, for Play the choice (1.6).
      span: function () {
        if (!chosen.length) return null;
        var steps = chosenPicks().map(function (p) { return p.step; });
        return { fromPosition: store.state.position, fromRow: Math.min.apply(null, steps), toPosition: store.state.position, toRow: Math.max.apply(null, steps) };
      },
      probe: function () {
        var rowsOrder = Array.prototype.map.call(rowsBox.querySelectorAll('.drum-row'), function (r) { return r.getAttribute('data-drum'); });
        return {
          axis: 'x', unit: 1, step: stepPx(), chosen: chosen.slice(),
          items: orderIds().map(function (id) { var p = pickOf(id); return { id: id, t: p.step, p: rowsOrder.indexOf(p.drum), len: 1 }; })
        };
      },
      selectAll: function () { var all = orderIds(); setChosen(all); anchorId = all[0] || null; },
      choose: function (ids) { setChosen(ids); },
      clear: function () { if (!chosen.length) return false; setChosen([]); return true; },
      copy: function () {
        var hits = model.copyHits(partsNow(), kit(), chosenPicks());
        return hits.length ? { kind: 'drums', data: { hits: hits } } : null;
      },
      // After the last chosen hit; with none chosen, at the step last pressed (the grid has no cursor).
      paste: function (c) {
        var hits = c && c.kind === 'drums' && c.data ? c.data.hits : null;
        // Tracker cells that play drums are hits (EDT-026, 'Between kinds'): the drum sounds they use come with the copy.
        if (c && c.kind === 'cells' && c.data && c.data.block) {
          hits = model.hitsOfCells(kit(), c.data.block, (c.data.from && c.data.from.origin && c.data.from.origin.samples) || {});
        }
        if (!hits || !hits.length) return false;
        return pasteHits(hits, chosen.length ? lastChosenStep() + 1 : lastStep);
      },
      remove: function () {
        if (!chosen.length) return false;
        var picks = chosenPicks();
        startEditing();
        o.editBlock(function (parts) { model.removeHits(parts, kit(), picks); });
        setChosen([]);
        return true;
      },
      duplicate: function () {
        if (!chosen.length) return false;
        return pasteHits(model.copyHits(partsNow(), kit(), chosenPicks()), lastChosenStep() + 1);
      },
      nudge: function (by) { return moveChosen(by, false); },
      // A drum has no pitch: Up and Down make the chosen hits louder or softer (Shift: the loudest or softest).
      pitch: function (by, unit) {
        if (!chosen.length) return false;
        var picks = chosenPicks();
        var now = model.hitsAt(partsNow(), kit(), picks);
        editChosen(function (parts) {
          now.forEach(function (x) { model.setLevel(parts, kit(), x.drum, x.step, x.level + by * (unit === 'octave' ? 2 : 1)); });
          return picks;
        });
        return true;
      },
      openMenu: function () {
        if (!chosen.length) return false;
        var b = boxFor(chosen[0]);
        if (!b) return false;
        ia.openItemMenu(b, boxMenu(boxCtx(b), null));
        return true;
      }
    });
    ui.interact.attachMenus(rowsBox, {
      view: 'drum-grid', pressDouble: true,
      itemAt: boxCtx,
      menu: boxMenu,
      main: function () { return true; },
      current: function () { return boxCtx(doc.activeElement); }
    });

    // ---- the menus: Beats and Change kit
    var menu = null;
    function closeMenu() {
      if (!menu) return;
      if (menu.el.parentNode) menu.el.parentNode.removeChild(menu.el);
      menu.button.setAttribute('aria-expanded', 'false');
      menu = null;
    }
    function openMenu(kind, button, label, help, children) {
      closeMenu();
      var el = h(doc, 'div', { class: 'drum-menu ' + kind, role: 'dialog', 'aria-label': label, 'data-help': help }, children);
      o.host.appendChild(el);
      menu = { kind: kind, el: el, button: button };
      button.setAttribute('aria-expanded', 'true');
      // Above the button, its right edge on the button's, kept on screen.
      var r = button.getBoundingClientRect();
      var hr = o.host.getBoundingClientRect();
      el.style.left = Math.max(8, r.right - hr.left - el.offsetWidth) + 'px';
      el.style.top = Math.max(8, r.top - hr.top - el.offsetHeight - 6) + 'px';
      return el;
    }

    // The groups of beats as buttons: one tap hears a beat, a second uses it.
    function beatGroups(beats, onUse) {
      var heard = null;
      var current = model.beatOf(song(), pi(), beats);
      var buttons = [];
      return beats.groups.map(function (g) {
          return h(doc, 'div', { class: 'beat-group' }, [
            h(doc, 'div', { class: 'beat-group-name', text: g.name }),
            h(doc, 'div', { class: 'beat-list' }, g.beats.map(function (b) {
              var button = h(doc, 'button', {
                class: 'beat-choice' + (b.id === current ? ' current' : ''), type: 'button', 'aria-pressed': 'false', 'data-beat': b.id,
                'data-help': 'simple.beats', text: b.name,
                on: {
                  click: function () {
                    if (heard === b.id) { onUse(b); return; }
                    heard = b.id;
                    buttons.forEach(function (x) { x.setAttribute('aria-pressed', String(x === button)); });
                    sound(model.beatHits(b, b.steps * b.bars), b.steps * b.bars);
                  }
                }
              });
              buttons.push(button);
              return button;
            }))
          ]);
      });
    }
    function openBeats() {
      App.load('beats').then(function () {
        var beats = App.presets.beats;
        var groups = beatGroups(beats, useBeat);
        var el = openMenu('beats', beatsButton, t('drums.beats'), 'simple.beats',
          [h(doc, 'p', { class: 'drum-menu-hint', text: t('drums.beats-hint') })].concat(groups));
        var first = el.querySelector('.beat-choice.current') || el.querySelector('.beat-choice');
        if (first) first.focus();
      }, function (e) {
        store.set({ notice: e && e.message ? e.message : String(e) });
      });
    }
    var inlineFor = '';   // what the inline list was drawn for
    function drawInline() {
      var phone = store.state.layoutClass === 'phone';
      if (!phone || store.state.part !== 'drums') { inlineFor = ''; ui.clear(inline); return; }
      if (!(App.presets && App.presets.beats)) {
        App.load('beats').then(function () { drawInline(); }, function (e) { store.set({ notice: e && e.message ? e.message : String(e) }); });
        return;
      }
      var beats = App.presets.beats;
      var now = pi() + ':' + model.beatOf(song(), pi(), beats);
      if (inlineFor === now) return;
      inlineFor = now;
      ui.clear(inline);
      inline.appendChild(h(doc, 'p', { class: 'beat-inline-hint', text: t('touch.beats-hint') }));
      beatGroups(beats, function (b) { startEditing(); o.editBlock(function (parts) { parts.drums = model.beatHits(b, steps()); }); }).forEach(function (g) { inline.appendChild(g); });
    }
    function useBeat(b) {
      var n = steps();
      closeMenu();
      startEditing();
      o.editBlock(function (parts) { parts.drums = model.beatHits(b, n); });
    }

    function openKits(anchor) {
      var current = kit().id;
      var radios = App.presets.KITS.map(function (id) {
        var k = App.presets.kits[id];
        return h(doc, 'button', {
          class: 'kit-choice', type: 'button', role: 'radio', 'aria-checked': String(id === current), 'data-help': 'simple.change-kit', text: k.name,
          on: {
            click: function () {
              closeMenu();
              if (id === current) return;
              store.edit(function (s) { model.useKit(s, id); return true; });
              hit('kick', 0, model.NORMAL);
            }
          }
        });
      });
      var el = openMenu('kit', anchor, t('simple.change-kit'), 'simple.change-kit',
        [h(doc, 'div', { class: 'kit-list', role: 'radiogroup', 'aria-label': t('simple.change-kit') }, radios)]);
      var on = el.querySelector('[aria-checked="true"]');
      if (on) on.focus();
    }

    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape' && menu) { var b = menu.button; closeMenu(); b.focus(); } });
    doc.addEventListener('pointerdown', function (e) {
      if (menu && !menu.el.contains(e.target) && !menu.button.contains(e.target)) closeMenu();
    });

    function update(state, changed) {
      if (changed && changed.indexOf('view') !== -1 && state.view !== 'simple') closeMenu();
      // Notes chosen on the roll: the hits chosen are let go.
      if (changed && chosen.length && (state.note || (state.selection && state.selection.length)) && (changed.indexOf('note') !== -1 || changed.indexOf('selection') !== -1)) { chosen = []; anchorId = null; }
      drawHead();
      drawBeatCard();
      drawRows();
      drawInline();
      playAt(playing);
    }

    // The playhead: the boxes of the step playing (null: none), a line down the
    // grid at the same place as the roll's (UIX-015).
    var playing = null;
    function playAt(step) {
      var was = rowsBox.querySelectorAll('.drum-box.playing');
      for (var i = 0; i < was.length; i++) if (Number(was[i].getAttribute('data-step')) !== step) was[i].classList.remove('playing');
      playing = step;
      if (step === null) return;
      var now = rowsBox.querySelectorAll('.drum-box[data-step="' + step + '"]');
      for (var j = 0; j < now.length; j++) now[j].classList.add('playing');
    }

    // ---- a sound for a drum hit (EDT-027, SND-034): the chosen hits as { part, index } of the block's
    // drum list, and the hits as what a palette sound is dropped on.
    function picksOf(ids) {
      var parts = song().patterns[pi()].parts || {};
      var k = kit();
      var out = [];
      ids.forEach(function (id) {
        var p = pickOf(id);
        model.at(parts, k, p.drum, p.step).forEach(function (i) { out.push({ part: 'drums', index: i }); });
      });
      return out;
    }
    ui.soundPalette.addTarget({
      at: function (x, y) {
        if (!element.getClientRects().length || store.state.stage !== 'write') return null;
        var under = doc.elementFromPoint ? doc.elementFromPoint(x, y) : null;
        var b = boxOf(under);
        if (!b || !rowsBox.contains(b) || b.getAttribute('aria-pressed') !== 'true') return null;
        var id = idOfBox(b);
        var group = chosen.length >= 2 && chosen.indexOf(id) !== -1 ? chosen.slice() : [id];
        return { ids: group, picks: picksOf(group) };
      },
      keyOf: function (hit) { return hit.ids.join(','); },
      mark: function (hit) {
        allBoxes().forEach(function (b) { b.classList.remove('sound-drop'); });
        if (hit) hit.ids.forEach(function (id) { var b = boxFor(id); if (b) b.classList.add('sound-drop'); });
      },
      words: function (hit, entry) {
        var n = ui.soundPaletteModel.fitting(song(), pi(), hit.picks, entry.id).fits.length;
        return { n: n, what: t(n === 1 ? 'spal.what.hit' : 'spal.what.hits') };
      },
      preview: function (hit, entry) {
        var p = ui.soundPaletteModel.previewOf(song(), pi(), hit.picks, entry.id);
        if (p && p.hits.length) sound(p.hits, p.rows);
      },
      drop: function (hit, entry) {
        var r = ui.soundPaletteModel.give(store, pi(), hit.picks, entry.id);
        if (r.notice) store.set({ notice: r.notice });
      }
    });

    // A ready-made beat dragged from the palette's Beats tab onto the Drums box (board desktop-162).
    ui.soundPalette.addTarget({
      beats: true,
      at: function (x, y) {
        if (!element.getClientRects().length || store.state.stage !== 'write') return null;
        var r = element.getBoundingClientRect();
        return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom ? { grid: true } : null;
      },
      keyOf: function () { return 'grid'; },
      mark: function (hit) { rowsBox.classList.toggle('beat-drop', !!hit); },
      tip: function (hit, entry) {
        var now = ui.beatModel.identify(hitsNow(), steps());
        var bpm = bpmNow();
        var body = now ? t('beats.drop.body', { bpm: bpm, old: now.beat.name }) : t(hitsNow().length ? 'beats.drop.body.mine' : 'beats.drop.body.new', { bpm: bpm });
        return { title: t('beats.drop.title', { beat: entry.name }), body: body };
      },
      preview: function (hit, entry) {
        var b = ui.beatModel.find(entry.id);
        if (!b) return;
        var c = ui.beatModel.choose(b, bpmNow(), core.paletteOption(song(), 'suit')).beat;
        sound(ui.beatModel.hits(c, c.steps * c.bars), c.steps * c.bars);
      },
      drop: function (hit, entry) {
        var b = ui.beatModel.find(entry.id);
        if (b) applyBeat(b);
      }
    });

    return {
      element: element,
      update: update,
      applyBeat: applyBeat,
      playAt: playAt,
      chosenPicks: function () { return picksOf(chosen); },
      // The roll's grid width and sideways scroll, so the boxes line up.
      setWidth: function (px) { if (px !== width) { width = px; place(); } },
      scrollTo: function (x) { if (x !== scroll) { scroll = x; place(); } },
      close: closeMenu
    };
  }

  ui.createDrumGrid = createDrumGrid;
})();
