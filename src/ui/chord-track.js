// SPDX-License-Identifier: GPL-3.0-or-later
// The chord track (Simple slice 4b, board desktop-19; docs/design/
// simple-mode.md 4.2; help text N.3): the chord row over the piano roll,
// one slot a bar lined up with the roll's bars, and the "Chord for this
// bar" card in the panel: pads with the chords that fit the key, Fill for
// me, and under Show more the chord sets and what Fill for me writes. When
// a chord changes where Fill for me wrote notes, they are written again at
// once, notes changed by hand kept (help text BD). Every change is one step of undo, and every click that can sound
// does (BGN-005). A bar can be split in two halves with their own chords
// (Split, Join; BGN-007, board desktop-31). The workings are in chord-model.js; the chord sets load
// on first use (NFR-008).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var HEAR_STEPS = 8;   // steps a pad or a set's chord sounds [A: two beats, about a second at the usual tempo]

  // doc: the page. store: the app's store.
  // options: { soundParts(parts, rows): plays parts' notes on their own, openCard(): shows the chord card (a phone) }
  // -> { row, card, sheet, update(state, changed), setWidth(px), scrollTo(x) }
  function createChordTrack(doc, store, options) {
    var h = ui.h, t = ui.t, model = ui.chordModel, rolls = ui.rollModel;
    var sound = (options && options.soundParts) || function () {};

    function song() { return store.state.song; }
    function pi() { return store.patternIndex(); }
    function pattern() { return store.pattern(); }
    function bars() { return rolls.bars(song(), pi()); }
    function barNow() { return Math.max(0, Math.min(bars() - 1, store.state.chordBar)); }
    // The half of the chosen bar the panel is for: 1 only where the bar is split.
    function halfNow() { return store.state.chordHalf === 1 && model.isSplit(pattern(), barNow()) ? 1 : 0; }
    function feelWord(c) { var f = model.feelOf(c, song().key); return f ? t('chord.feel.' + f) : ''; }
    function label(c) {
      var name = model.nameOf(c, song().key);
      var feel = feelWord(c);
      return feel ? t('simple.chord', { chord: name, feel: feel }) : name;
    }
    function face(c) {
      return [h(doc, 'span', { class: 'chord-name', text: model.nameOf(c, song().key) }), h(doc, 'span', { class: 'chord-feel', text: feelWord(c) })];
    }
    var key = function (c) { return c.root + ':' + c.quality; };

    // A chord heard with its bass root under it.
    function hear(list) {
      // Heard unless Settings says not (interaction.md 1.9).
      if (!ui.interact.hearing()) return;
      var parts = { chords: [], bass: [] };
      list.forEach(function (c, i) {
        var at = i * HEAR_STEPS;
        model.notesOf(c).forEach(function (n) { parts.chords.push({ row: at, length: HEAR_STEPS, note: n }); });
        parts.bass.push({ row: at, length: HEAR_STEPS, note: model.bassRoot(c) });
      });
      sound(parts, list.length * HEAR_STEPS);
    }

    // ---- the chord row over the roll
    var strip = h(doc, 'div', { class: 'chord-strip' });
    // The channel the planner plays the Chords on, beside the track's name (UIX-027, board desktop-66).
    var chordWord = h(doc, 'span', { class: 'chord-label-name', text: t('simple.chord-track') });
    var chordChannel = h(doc, 'b', { class: 'chord-label-channel', 'data-ch': '', 'data-help': 'channel.part' });
    var chordLabel = h(doc, 'span', { class: 'chord-label' }, [chordWord, ' ', chordChannel]);
    function drawChannel() {
      if (!ui.channelModel) return;
      var c = ui.channelModel.forBlock(song(), pi()).part('chords');
      var letter = ui.channelModel.letter(c);
      if (chordChannel.textContent !== letter) chordChannel.textContent = letter;
      chordChannel.setAttribute('title', ui.channelModel.hover(song(), c));
    }
    var row = h(doc, 'div', { class: 'chord-row', role: 'group', 'aria-label': t('simple.chord-track'), 'data-help': 'simple.chord-track' }, [
      chordLabel,
      h(doc, 'div', { class: 'chord-view' }, [strip])
    ]);
    // The playhead: a line at the place playing, as on the roll under it (UIX-015).
    var head = h(doc, 'div', { class: 'chord-playhead', 'aria-hidden': 'true', hidden: true });
    function playAt(fraction) {
      head.hidden = fraction === null;
      if (fraction !== null) head.style.left = (100 * fraction) + '%';
      if (head.parentNode !== strip) strip.appendChild(head);
    }
    function drawRow() {
      ui.clear(strip);
      var s = song();
      var size = rolls.stepsPerBar(s);
      var rows = pattern().rows;
      var chosen = barNow();
      var chosenHalf = halfNow();
      function slotButton(bar, half, c, split) {
        var pressed = bar === chosen && half === chosenHalf;
        var name = c ? label(c) : t('chord.empty-label', { n: bar + 1 });
        var attrs = {
          class: 'chord-slot' + (c ? '' : ' empty'), type: 'button', 'data-bar': bar, 'aria-pressed': String(pressed),
          'data-help': 'simple.chord', 'aria-label': name,
          on: { click: slotClick(bar, half) }
        };
        if (split) attrs['data-half'] = half;
        // Simple tells each chord's time in seconds, never a bar (EDT-027, board desktop-148).
        var time = store.state.view === 'simple' && ui.backingModel ? ui.backingModel.slotTimes(s, pi(), bar, half) : null;
        if (time && !c) attrs['aria-label'] = t('backing.empty', { time: time.text });
        var inside = c ? face(c) : [h(doc, 'span', { class: 'chord-none', text: t('chord.empty') })];
        if (time) inside.push(h(doc, 'span', { class: 'chord-time', text: time.text }));
        return h(doc, 'button', attrs, inside);
      }
      // The "Bar n" label above a slot shows on the phone's chords sheet only.
      function cell(bar, steps, children, noLabel) {
        if (!noLabel) children = [h(doc, 'span', { class: 'chord-bar-no', 'aria-hidden': 'true', text: t('chords.sheet.bar', { n: bar + 1 }) })].concat(children);
        return h(doc, 'div', { class: 'chord-cell' + (bar === chosen ? ' sel' : ''), style: 'flex-grow: ' + steps }, children);
      }
      function action(kind, bar, click) {
        return h(doc, 'button', { class: 'chord-act', type: 'button', 'data-bar': bar, 'data-help': 'chord.' + kind, text: t('chord.' + kind), on: { click: click } });
      }
      for (var bar = 0; bar < bars(); bar++) {
        var c = model.chordAt(pattern(), bar);
        var second = model.halfAt(pattern(), bar);
        var steps = Math.min(size, rows - bar * size);
        if (second) {
          var mid = Math.min(model.halfSteps(s), steps);
          strip.appendChild(cell(bar, mid, [slotButton(bar, 0, c, true), action('join', bar, joinClick(bar))]));
          strip.appendChild(cell(bar, steps - mid, [slotButton(bar, 1, second, true)], true));
        } else {
          strip.appendChild(cell(bar, steps, c ? [slotButton(bar, 0, c, false), action('split', bar, splitClick(bar))] : [slotButton(bar, 0, c, false)]));
        }
      }
      markChosen();
      fitSheet();
    }
    function slotClick(bar, half) {
      return function (e) {
        if (noClick) { noClick = false; return; }
        // Shift, Ctrl and the Choose switch change the choice only (interaction.md 1.1).
        if (e && (e.shiftKey || e.ctrlKey || e.metaKey || ia.chooseOn())) return;
        if (e && e.detail === 0) setChosen(hasChord(bar) ? [bar] : []);
        heard = null;
        if (store.state.chordBar !== bar || store.state.chordHalf !== half) store.set({ chordBar: bar, chordHalf: half });
        else drawCard();
        var c = model.chordOf(pattern(), bar, half);
        if (c) hear([c]);
      };
    }
    // Split: two chords, half a bar each; the second half starts as the first's
    // chord and is the one chosen. One undo step.
    function splitClick(bar) {
      return function () {
        heard = null;
        var changed = edit(function (s, index) { return model.split(s.patterns[index], bar); });
        if (changed) store.set({ chordBar: bar, chordHalf: 1 });
      };
    }
    // Join: one chord for the whole bar, the first half's. One undo step.
    function joinClick(bar) {
      return function () {
        heard = null;
        changeFilled(function (s, index) { return model.join(s.patterns[index], bar) ? [bar] : false; });
        store.set({ chordBar: bar, chordHalf: 0 });
      };
    }

    // The slots line up with the roll's bars: the strip is the roll grid's
    // width and moves with its sideways scroll.
    var width = 0, scroll = 0;
    function place() {
      if (width) row.style.setProperty('--grid-w', width + 'px');
      row.style.setProperty('--scroll', (-scroll) + 'px');
    }

    // ---- choosing chords (docs/design/interaction.md 1.1 to 1.4): the item is a bar with a
    // chord (a split bar's halves go together). A click chooses it (and shows its card, as
    // before), Shift+click a run, Ctrl+click (or the Choose switch) adds or takes out, a drag on
    // bars with no chord draws a box; a drag of a chosen chord moves every chosen one by whole
    // bars (Ctrl copies, Esc cancels, one undo step), the bars it lands on marked.
    var ia = ui.interact;
    var chosen = [];           // bars
    var anchorBar = null;
    var choseIn = null;        // the block the choice is in
    var press = null;
    var moving = null;         // { session, by }
    var noClick = false;       // a drag just ended: the click that follows is not a click
    var DRAG_PX = 4;           // [P: Windows' drag distance SM_CXDRAG, 4 px]; a finger has the touch allowance
    var boxEl = h(doc, 'div', { class: 'ia-box', 'aria-hidden': 'true', style: 'position: fixed' });
    function slotOf(target) { var el = target && target.closest ? target.closest('.chord-slot') : null; return el && strip.contains(el) ? el : null; }
    function barOfSlot(el) { return Number(el.getAttribute('data-bar')); }
    function halfOfSlot(el) { return el.getAttribute('data-half') === '1' ? 1 : 0; }
    function hasChord(bar) { return model.barEntries(pattern(), bar).length > 0; }
    function sortNum(list) { return list.slice().sort(function (a, b) { return a - b; }); }
    function markChosen() {
      if (choseIn !== pi()) { chosen = []; anchorBar = null; choseIn = pi(); }
      chosen = chosen.filter(function (b) { return b < bars() && hasChord(b); });
      Array.prototype.forEach.call(strip.querySelectorAll('.chord-slot'), function (el) {
        var b = barOfSlot(el);
        el.classList.toggle('ia-chosen', chosen.indexOf(b) !== -1);
        if (!el.classList.contains('empty') && !el.hasAttribute('data-half')) el.setAttribute('data-ia-item', 'bar' + b);
        else if (el.getAttribute('data-half') === '0') el.setAttribute('data-ia-item', 'bar' + b);
        else el.removeAttribute('data-ia-item');
      });
      drawSheet();
    }
    function setChosen(list, keepAnchor) {
      chosen = sortNum(list.filter(function (b, i) { return list.indexOf(b) === i; }));
      if (!keepAnchor) anchorBar = chosen.length ? chosen[chosen.length - 1] : null;
      markChosen();
    }
    function pickBar(bar, mode) {
      var r = ia.pick(model.chordBars(pattern()), chosen, anchorBar, bar, mode);
      setChosen(r.chosen, true);
      anchorBar = r.anchor;
    }
    // One bar's width on screen: the strip is the roll grid's width.
    function barPx() {
      var rows = pattern().rows;
      return rows ? strip.getBoundingClientRect().width * rolls.stepsPerBar(song()) / rows : 40;
    }
    // A change to the chosen bars' chords, as one undo step with Fill for me's rewrite of the
    // bars it changed. fn(pattern) -> the bars to choose after, or false. o: { keep: the choice stays }
    function changeBars(fn, o) {
      var landed = null;
      var ok = changeFilled(function (s, index) {
        var p = s.patterns[index];
        var before = model.chordBars(p);
        var r = fn(p);
        if (!r || !r.length) return false;
        landed = r;
        var touched = r.concat(before.filter(function (b) { return !hasChordIn(p, b); }));
        return touched.filter(function (b) { return hasChordIn(p, b); });
      });
      if (landed && !(o && o.keep)) setChosen(landed);
      return ok && !!landed;
    }
    function hasChordIn(p, b) { return model.barEntries(p, b).length > 0; }
    function lastChosen() { return chosen[chosen.length - 1]; }
    function clearDrop() { Array.prototype.forEach.call(strip.querySelectorAll('.chord-slot.ia-drop'), function (el) { el.classList.remove('ia-drop'); }); }
    function showDrop(by) {
      clearDrop();
      var out = false;
      chosen.forEach(function (b) {
        var to = b + by;
        if (to < 0 || to >= bars()) { out = true; return; }
        Array.prototype.forEach.call(strip.querySelectorAll('.chord-slot[data-bar="' + to + '"]'), function (el) { el.classList.add('ia-drop'); });
      });
      if (moving) moving.session.blocked(out);
      return !out;
    }
    function endMoving() { clearDrop(); if (moving) moving.session.end(); moving = null; }

    strip.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      if (e.target.closest && e.target.closest('.chord-act')) return;
      var el = slotOf(e.target);
      if (!el) return;
      var bar = barOfSlot(el);
      var mode = ia.how(e, ia.chooseOn());
      var isChord = hasChord(bar);
      var base = { bar: bar, x: e.clientX, y: e.clientY, pointer: e.pointerType, mode: mode, moved: false, helps: ui.helpPresses || 0 };
      if (isChord && mode !== 'range') {
        var was = chosen.indexOf(bar) !== -1;
        if (!was) pickBar(bar, mode);
        press = Object.assign(base, { kind: 'held', was: was });
        return;
      }
      // Shift: a click on a chord chooses the run from the last chosen; a drag draws a box that adds.
      press = Object.assign(base, { kind: 'box', add: e.shiftKey, before: chosen.slice(), isChord: isChord });
    });
    doc.addEventListener('pointermove', function (e) {
      var p = press;
      if (!p) return;
      if (!(e.buttons & 1)) { press = null; dropBox(); endMoving(); return; }
      var far = p.pointer === 'mouse' ? DRAG_PX : (ui.TOUCH_SLOP || 10);
      if (p.kind === 'box') {
        if (!p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) <= far) return;
        p.moved = true;
        var x0 = Math.min(p.x, e.clientX), x1 = Math.max(p.x, e.clientX), y0 = Math.min(p.y, e.clientY), y1 = Math.max(p.y, e.clientY);
        if (!boxEl.parentNode) row.appendChild(boxEl);
        boxEl.style.left = x0 + 'px'; boxEl.style.top = y0 + 'px';
        boxEl.style.width = (x1 - x0) + 'px'; boxEl.style.height = Math.max(4, y1 - y0) + 'px';
        var inside = [];
        Array.prototype.forEach.call(strip.querySelectorAll('.chord-slot'), function (el) {
          var b = barOfSlot(el), r = el.getBoundingClientRect();
          if (hasChord(b) && r.right >= x0 && r.left <= x1 && r.bottom >= y0 && r.top <= y1 && inside.indexOf(b) === -1) inside.push(b);
        });
        chosen = sortNum(ia.boxPick(p.before, inside, p.add));
        markChosen();
        return;
      }
      if (!moving) {
        if (Math.abs(e.clientX - p.x) <= far) return;
        if (chosen.indexOf(p.bar) === -1) { press = null; return; }   // a Ctrl press took it out: nothing to drag
        moving = { session: ia.beginDrag({ kind: 'move', copies: true, cancel: function () { clearDrop(); moving = null; press = null; noClick = true; } }), by: 0 };
      }
      moving.session.update(e);
      moving.by = Math.round((e.clientX - p.x) / barPx());
      showDrop(moving.by);
    });
    function dropBox() { if (boxEl.parentNode) boxEl.parentNode.removeChild(boxEl); }
    doc.addEventListener('pointerup', function () {
      var p = press;
      press = null;
      if (!p) return;
      dropBox();
      if ((ui.helpPresses || 0) !== p.helps) { endMoving(); return; }
      if (p.kind === 'box') {
        if (p.moved) { noClick = true; anchorBar = chosen.length ? chosen[chosen.length - 1] : null; return; }
        if (p.mode === 'range' && p.isChord) pickBar(p.bar, 'range');
        else if (p.mode === 'only') setChosen([]);
        return;
      }
      if (moving) {
        var by = moving.by, copy = moving.session.copy();
        var ok = showDrop(by);
        endMoving();
        noClick = true;
        if (ok && by) { var from = chosen.slice(); changeBars(function (pt) { return model.moveBars(pt, from, by, copy, bars()); }); }
        return;
      }
      if (!p.was) return;
      if (p.mode === 'toggle') pickBar(p.bar, 'toggle');
      else setChosen([p.bar]);
    });
    doc.addEventListener('pointercancel', function () { press = null; dropBox(); endMoving(); });

    // ---- the chords sheet on a phone held sideways (boards phone-42 to 44; docs/design/mockups
    // README "Phone chords: way B"). The chord row is not shown on a phone; this sheet from the foot
    // takes the row itself in (so every rule of interaction.md 1.1 to 1.14 is the row's own: tap,
    // Choose, long press menu, long press drag box, drag to move, double tap picker) and puts it back
    // when it closes. Title, count chosen, Choose, Copy, Paste, Menu and Close are on its top line.
    var sheetIsOpen = false;
    var home = null;                 // where the row was: { parent, next }
    var opener = null;               // the button that opened the sheet
    var openers = [];                // every button that opens it (the chips row's, the drum row's)
    var SLOTS_SHOWN = 4;             // [P: board phone-42 to 44 show four bars across]
    var SLOT_GAP = 8;                // [P: the board's gap between slots]
    function sbtn(cls, key, icon, run) {
      var label = t(key);
      return h(doc, 'button', { class: 'button sheet-act ' + cls, type: 'button', 'aria-label': label, title: label, 'data-help': 'simple.chord', on: { click: run } }, [ui.icon(doc, icon, 20)]);
    }
    var sheetTitle = h(doc, 'span', { class: 'sheet-title' });
    var sheetCount = h(doc, 'span', { class: 'sheet-count' });
    var chooseBtn = sbtn('sheet-choose', 'choose', 'choose', function () { store.set({ chooseAdds: !store.state.chooseAdds }); });
    var copyBtn = sbtn('sheet-copy', 'menu.item.edit.copy', 'copy', function () { ia.command('copy', 'chord-row'); });
    var pasteBtn = sbtn('sheet-paste', 'menu.item.edit.paste', 'paste', function () { ia.command('paste', 'chord-row'); });
    var menuBtn = sbtn('sheet-menu', 'menu.button', 'more', function () { openSheetMenu(); });
    var closeBtn = sbtn('sheet-close', 'chords.sheet.close', 'close', function () { closeSheet(true); });
    var sheetBody = h(doc, 'div', { class: 'chords-sheet-body' });
    var sheet = h(doc, 'section', { class: 'chords-sheet', role: 'group', 'aria-label': t('chords.sheet'), hidden: true, 'data-help': 'simple.chord' }, [
      h(doc, 'div', { class: 'sheet-top' }, [sheetTitle, sheetCount, h(doc, 'span', { class: 'grow' }), chooseBtn, copyBtn, pasteBtn, menuBtn, closeBtn]),
      sheetBody
    ]);
    store.subscribe(function (state, changed) { if (changed && changed.indexOf('chooseAdds') !== -1) drawSheet(); });
    // The button that opens the sheet: one in the chips row, one beside the kit's name on Drums.
    function sheetButton() {
      var label = t('chords.sheet');
      var b = h(doc, 'button', {
        class: 'button chords-sheet-button', type: 'button', 'aria-label': label, title: label, 'aria-haspopup': 'dialog', 'aria-expanded': String(sheetIsOpen),
        'aria-pressed': String(sheetIsOpen), 'data-help': 'simple.chord', on: { click: function () { if (sheetIsOpen) closeSheet(true); else openSheet(b); } }
      }, [ui.icon(doc, 'chord-sheet', 20)]);
      openers.push(b);
      return b;
    }
    function drawSheet() {
      if (!sheetIsOpen) return;
      var w = ui.simpleModel.where(song(), store.state.position, 0);
      sheetTitle.textContent = t('chords.sheet.title', { block: w.name || t('simple.block-default', { n: w.number }) });
      sheetCount.textContent = chosen.length ? (chosen.length === 1 ? t('chords.sheet.count.one') : t('chords.sheet.count', { n: chosen.length })) : '';
      chooseBtn.setAttribute('aria-pressed', String(!!store.state.chooseAdds));
      copyBtn.disabled = !chosen.length;
    }
    // The slots are as wide as four fit across the sheet; a longer block scrolls sideways.
    function fitSheet() {
      if (!sheetIsOpen) return;
      var view = row.querySelector('.chord-view');
      var avail = view ? view.clientWidth : 0;
      if (!avail) return;
      var slot = Math.max(44, Math.floor((avail - (SLOTS_SHOWN - 1) * SLOT_GAP) / SLOTS_SHOWN));
      var n = Math.max(1, bars());
      row.style.setProperty('--sheet-strip-w', (n * slot + (n - 1) * SLOT_GAP) + 'px');
    }
    function openSheet(by) {
      if (sheetIsOpen || store.state.layoutClass !== 'phone') return;
      sheetIsOpen = true;
      opener = by || openers[0] || null;
      home = { parent: row.parentNode, next: row.nextSibling };
      sheet.hidden = false;
      row.classList.add('in-sheet');
      sheetBody.appendChild(row);
      openers.forEach(function (b) { b.setAttribute('aria-expanded', 'true'); b.setAttribute('aria-pressed', 'true'); });
      drawSheet();
      fitSheet();
      place();
      // The bar showing is in view.
      var view = row.querySelector('.chord-view');
      var at = strip.querySelector('.chord-slot[data-bar="' + barNow() + '"]');
      if (view && at) {
        var v = view.getBoundingClientRect(), a = at.getBoundingClientRect();
        if (a.right > v.right) view.scrollLeft += a.right - v.right;
        if (a.left < v.left) view.scrollLeft -= v.left - a.left;
      }
      var first = strip.querySelector('.chord-slot.ia-chosen') || strip.querySelector('.chord-slot[aria-pressed="true"]') || strip.querySelector('.chord-slot');
      if (first) first.focus({ preventScroll: true });
    }
    function closeSheet(giveBack) {
      if (!sheetIsOpen) return;
      sheetIsOpen = false;
      ia.closeMenu();
      row.classList.remove('in-sheet');
      row.style.removeProperty('--sheet-strip-w');
      if (home && home.parent) home.parent.insertBefore(row, home.next && home.next.parentNode === home.parent ? home.next : null);
      home = null;
      sheet.hidden = true;
      openers.forEach(function (b) { b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-pressed', 'false'); });
      place();
      if (giveBack && opener && opener.isConnected && opener.offsetParent !== null) opener.focus();
      opener = null;
    }
    // The Menu button: the menu of the first chord chosen, else of the bar showing.
    function openSheetMenu() {
      var bar = chosen.length ? chosen[0] : barNow();
      var el = strip.querySelector('.chord-slot[data-bar="' + bar + '"]') || strip.querySelector('.chord-slot');
      var ctx = el ? slotCtx(el) : null;
      if (ctx) ia.openItemMenu(menuBtn, chordMenu(ctx, null));
    }
    // Escape closes the sheet (a menu or the choice has had it first).
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !e.defaultPrevented && sheetIsOpen && !ia.menuOpen()) { e.preventDefault(); closeSheet(true); }
    });
    // A tablet or desktop layout: no sheet.
    function syncSheet(state) { if (sheetIsOpen && state.layoutClass !== 'phone') closeSheet(false); }
    if (typeof (doc.defaultView || {}).ResizeObserver === 'function') {
      new (doc.defaultView).ResizeObserver(function () { fitSheet(); }).observe(sheetBody);
    }

    // The chord picker: the bar's card, its pads ready for the keyboard.
    function openPicker(bar, half) {
      heard = null;
      store.set({ chordBar: bar, chordHalf: half });
      // On a phone the card is in the Selected note sheet: this sheet gives way to it.
      if (sheetIsOpen) { closeSheet(false); if (options && options.openCard) options.openCard(); }
      var w = doc.defaultView || window;
      w.setTimeout(function () { var pad = pads.querySelector('.chord-pad.current') || pads.querySelector('.chord-pad'); if (pad) pad.focus(); }, 0);
    }
    function isPhone() { return store.state.layoutClass === 'phone'; }
    function hasChordAt(bar, half) { return !!model.chordOf(pattern(), bar, half); }
    // The full chord selector (EDT-028), made by the backing (backing.js).
    function openFull(bar, half) { if (options && options.openSelector) options.openSelector(bar, half); }
    function fillFrom(bar) {
      if (!(pattern().chords || []).length) { store.set({ notice: t('fill.no-chords') }); return; }
      if (model.ownBars(song(), pi()).some(function (b) { return b >= bar; })) { asking = pi(); askFrom = bar; ask.hidden = false; return; }
      runFill({ from: bar });
    }
    // Would a change do anything here? (Rows shown off when it would not.)
    function would(fn) { var copy = { chords: JSON.parse(JSON.stringify(pattern().chords || [])) }; return fn(copy) !== false; }

    ia.register('chord-row', {
      root: row, axis: 'x',
      // The chosen chords' bars, for Play the choice (1.6).
      span: function () {
        if (!chosen.length) return null;
        var per = rolls.stepsPerBar(song()), last = pattern().rows - 1;
        var lo = Math.min.apply(null, chosen), hi = Math.max.apply(null, chosen);
        return { fromPosition: store.state.position, fromRow: Math.min(last, lo * per), toPosition: store.state.position, toRow: Math.min(last, (hi + 1) * per - 1) };
      },
      probe: function () {
        return {
          axis: 'x', unit: 1, step: barPx(), chosen: chosen.map(function (b) { return 'bar' + b; }),
          items: model.chordBars(pattern()).map(function (b) { var e = model.barEntries(pattern(), b)[0]; return { id: 'bar' + b, t: b, p: e.root, len: 1 }; })
        };
      },
      selectAll: function () { setChosen(model.chordBars(pattern())); anchorBar = chosen[0] === undefined ? null : chosen[0]; },
      choose: function (ids) { setChosen(ids.map(function (id) { return Number(id.slice(3)); })); },
      clear: function () { if (!chosen.length) return false; setChosen([]); return true; },
      copy: function () { var c = model.copyBars(pattern(), chosen); return c.length ? { kind: 'chords', data: { bars: c } } : null; },
      // After the last chosen bar; with none chosen, at the bar whose card is shown.
      paste: function (c) {
        if (!c || c.kind !== 'chords' || !c.data || !c.data.bars || !c.data.bars.length) return false;
        var at = chosen.length ? lastChosen() + 1 : barNow();
        return changeBars(function (pt) { return model.putBars(pt, c.data.bars, at, bars()); });
      },
      remove: function () {
        if (!chosen.length) return false;
        var gone = chosen.slice();
        var did = changeBars(function (pt) { return model.removeBars(pt, gone); }, { keep: true });
        setChosen([]);
        return did;
      },
      duplicate: function () {
        if (!chosen.length) return false;
        var c = model.copyBars(pattern(), chosen);
        var at = lastChosen() + 1;
        return changeBars(function (pt) { return model.putBars(pt, c, at, bars()); });
      },
      nudge: function (by) { var from = chosen.slice(); return changeBars(function (pt) { return model.moveBars(pt, from, by, false, bars()); }); },
      // Up and Down: a semitone (a chord has no octave: Shift+Up and Down change nothing).
      pitch: function (by, unit) {
        if (!chosen.length || unit === 'octave') return false;
        var list = chosen.slice();
        changeBars(function (pt) { return model.transposeBars(pt, list, by); });
        var c = model.chordAt(pattern(), list[0]);
        if (c) hear([c]);
        return true;
      },
      // Shift+Right and Left: Longer and Shorter on the chosen chord.
      length: function (by) {
        if (chosen.length !== 1) return false;
        var b = chosen[0];
        return changeBars(function (pt) { return by > 0 ? model.longer(pt, b, 0, bars()) : model.shorter(pt, b, 0); }, { keep: true });
      },
      openMenu: function () {
        if (!chosen.length) return false;
        var el = strip.querySelector('.chord-slot[data-bar="' + chosen[0] + '"]');
        if (!el) return false;
        ia.openItemMenu(el, chordMenu(slotCtx(el), null));
        return true;
      }
    });

    // ---- a chord's own menu and its double click (interaction.md 1.5, section 2): Change chord,
    // Kind, Longer, Shorter, Remove, Fill for me from here; then Play from here, the Edit rows and
    // What is this? A double click opens the chord picker.
    function slotCtx(target) {
      var el = slotOf(target);
      if (!el) return null;
      var bar = barOfSlot(el), half = halfOfSlot(el);
      return { el: el, bar: bar, half: half, chord: model.chordOf(pattern(), bar, half) };
    }
    function chordMenu(c, e) {
      if (c.chord && chosen.indexOf(c.bar) === -1) setChosen([c.bar]);
      var total = bars();
      var keep = { keep: true };
      var act = function (fn) { return would(fn) ? function () { changeBars(fn, keep); } : null; };
      var kind = function (q) { return act(function (pt) { return model.setKind(pt, c.bar, c.half, q) ? [c.bar] : false; }); };
      var phone = store.state.layoutClass === 'phone';
      // On a phone the kind in force shows a tick and stays enabled-looking (board phone-44).
      var kindRow = function (q) {
        var r = { key: 'chord.kind.' + q, run: kind(q) };
        if (phone) { r.checked = !!c.chord && c.chord.quality === q; if (r.checked) r.run = function () {}; }
        return r;
      };
      var own = [{ key: 'chord.change', run: function () { openPicker(c.bar, c.half); } }];
      if (c.chord) {
        own = own.concat([
          { heading: 'chord.kind' },
          kindRow('major'),
          kindRow('minor'),
          { key: 'chord.longer', run: act(function (pt) { return model.longer(pt, c.bar, c.half, total); }) },
          { key: 'chord.shorter', run: act(function (pt) { return model.shorter(pt, c.bar, c.half); }) }
        ]);
        // On a phone the slots have no Split or Join button: they are rows here (board phone-43).
        if (phone) {
          own.push(model.isSplit(pattern(), c.bar)
            ? { key: 'chord.join', help: 'chord.join', cls: 'chord-menu-join', run: joinClick(c.bar) }
            : { key: 'chord.split', help: 'chord.split', cls: 'chord-menu-split', run: splitClick(c.bar) });
        }
        own = own.concat([
          { key: 'chord.remove', run: act(function (pt) { return model.removeChord(pt, c.bar, c.half); }) },
          { key: 'chord.fill-from', run: function () { fillFrom(c.bar); } }
        ]);
      }
      var at = c.bar * rolls.stepsPerBar(song()) + (c.half ? model.halfSteps(song()) : 0);
      return {
        label: c.el.getAttribute('aria-label'), at: e && e.clientX ? { x: e.clientX, y: e.clientY } : null, words: 'simple', view: 'chord-row',
        // Two columns on a phone, so every row is 44 px and the whole menu fits (board phone-44).
        columns: store.state.layoutClass === 'phone' ? 2 : 1,
        own: own,
        play: ia.playRows({ view: 'chord-row', here: { position: store.state.position, row: at } })
      };
    }
    ia.attachMenus(row, {
      view: 'chord-row', pressDouble: true,
      itemAt: slotCtx,
      menu: chordMenu,
      main: function (c) {
        // A chord opens the full chord selector (EDT-028); a phone keeps its sheet under it.
        if (hasChordAt(c.bar, c.half)) { if (!isPhone()) openPicker(c.bar, c.half); else store.set({ chordBar: c.bar, chordHalf: c.half }); openFull(c.bar, c.half); return true; }
        openPicker(c.bar, c.half);
        return true;
      },
      current: function () { return slotCtx(doc.activeElement) || (chosen.length ? slotCtx(strip.querySelector('.chord-slot[data-bar="' + chosen[0] + '"]')) : null); }
    });

    // ---- the card: pads, Fill for me, Show more
    var heard = null;   // the pad or set heard once, waiting for its second click
    var pads = h(doc, 'div', { class: 'chord-pads', role: 'group', 'aria-label': t('chord.pads'), 'data-help': 'simple.chord-pad' });
    var everyButton = h(doc, 'button', {
      class: 'button chord-every', type: 'button', 'data-help': 'backing.pick.title', text: t('backing.open-selector'),
      on: { click: function () { openFull(barNow(), halfNow()); } }
    });
    var fillButton = h(doc, 'button', { class: 'button fill-button', type: 'button', 'data-help': 'simple.fill', text: t('simple.fill'), on: { click: fillClick } });
    var cardTitle = h(doc, 'div', { class: 'note-card-title', text: t('chord.panel') });
    var more = h(doc, 'div', { class: 'chord-more' });
    var showMore = ui.createShowMore(doc, more);
    showMore.element.addEventListener('click', function () { if (showMore.isOpen()) loadSets().then(drawMore, function () {}); });
    var card = h(doc, 'div', { class: 'note-card chord-card', 'data-help': 'simple.chord' }, [
      cardTitle,
      pads,
      everyButton,
      fillButton,
      showMore.element,
      more
    ]);

    function drawCard() {
      ui.clear(pads);
      var half = halfNow();
      var now = model.chordOf(pattern(), barNow(), half);
      cardTitle.textContent = t(model.isSplit(pattern(), barNow()) ? 'chord.panel-half' : 'chord.panel');
      model.padsFor(song().key).forEach(function (c) {
        pads.appendChild(h(doc, 'button', {
          class: 'chord-pad' + (model.same(c, now) ? ' current' : ''), type: 'button', 'data-help': 'simple.chord-pad',
          'aria-pressed': String(heard === 'pad:' + key(c)), 'aria-label': label(c),
          on: {
            click: function () { padClick(c); },
            pointerenter: function (e) { if (e.pointerType === 'mouse') hear([c]); }
          }
        }, face(c)));
      });
    }

    // One undo step for a change to the current block; `change(song, index)`
    // returns false when nothing changed.
    function edit(change) {
      var index = pi();
      var out;
      store.edit(function (s) { out = change(s, index); return out !== false; }, { patterns: [index] });
      return out;
    }

    function padClick(c) {
      if (heard !== 'pad:' + key(c)) {
        heard = 'pad:' + key(c);
        drawCard();
        hear([c]);
        return;
      }
      heard = null;
      var bar = barNow();
      var half = halfNow();
      if (!changeFilled(function (s, index) { return model.setChord(s.patterns[index], bar, c, half) ? [bar] : false; })) drawCard();
    }

    // ---- what Fill for me wrote follows the chords (BGN-007, help text BD): once it has written a
    // bar, a chord picked for it or a chord set used rewrites the bar's Fill-written notes at once,
    // no question; notes changed by hand are kept. The change and the rewrite are one undo step.
    // change(song, index) -> the bars it changed, or false when nothing changed.
    function changeFilled(change) {
      var sets = App.presets && App.presets.chordSets;
      // The sets are loaded by the time anything is filled; a song opened with filled bars loads them first.
      if (!sets && model.filledBars(song(), pi(), allBars()).length) {
        loadSets().then(function () { changeFilled(change); }, tell);
        return true;
      }
      var r = null;
      var bars = edit(function (s, index) {
        var list = change(s, index);
        if (list === false) return false;
        var found = sets ? model.filledBars(s, index, list) : [];
        if (found.length) r = model.update(s, index, found, sets);
        return list;
      });
      if (r) store.set({ notice: t('chord.updated', { n: r.written }) });
      return bars !== false;
    }
    function allBars() { var out = []; for (var b = 0; b < bars(); b++) out.push(b); return out; }

    // ---- Fill for me
    function loadSets() { return App.load('chordSets').then(function () { return App.presets.chordSets; }); }
    function tell(e) { store.set({ notice: e && e.message ? e.message : String(e) }); }
    // Where bars with a chord hold the user's own Bass or Chords notes, Fill
    // for me asks first (simple-build-plan.md 9): Replace, or Keep mine to
    // fill only the other bars. Nothing is written until it is answered.
    var asking = null;   // the block index the question is about
    var askFrom = 0;     // Fill for me from here: the first bar it fills
    var ask = h(doc, 'div', { class: 'fill-ask', role: 'status', hidden: true, 'data-help': 'simple.fill' }, [
      h(doc, 'p', { text: t('fill.replace') }),
      h(doc, 'div', { class: 'chord-offer-buttons' }, [
        h(doc, 'button', { class: 'button primary', type: 'button', text: t('fill.replace-yes'), on: { click: function () { answer(false); } } }),
        h(doc, 'button', { class: 'button', type: 'button', text: t('fill.replace-no'), on: { click: function () { answer(true); } } })
      ])
    ]);
    card.insertBefore(ask, showMore.element);
    function closeAsk() { asking = null; ask.hidden = true; }
    function answer(keepMine) {
      var at = asking;
      closeAsk();
      if (at === null || at !== pi()) return;
      runFill({ keepMine: keepMine, from: askFrom });
    }
    function fillClick() {
      if (!(pattern().chords || []).length) { store.set({ notice: t('fill.no-chords') }); return; }
      if (model.ownBars(song(), pi()).length) { asking = pi(); askFrom = 0; ask.hidden = false; return; }
      runFill(null);
    }
    function runFill(opts) {
      loadSets().then(function (sets) {
        var r = edit(function (s, index) { return model.fill(s, index, sets, opts); });
        store.set({
          note: null,
          notice: r.leftOut ? t('fill.left-out', { n: r.written, m: r.leftOut }) : t('fill.done', { n: r.written })
        });
      }, tell);
    }

    // ---- Show more: the chord sets, and what Fill for me writes
    function drawMore(sets) {
      ui.clear(more);
      if (!showMore.isOpen()) return;
      var setButtons = sets.sets.map(function (set) {
        return h(doc, 'button', {
          class: 'chord-set', type: 'button', 'aria-pressed': String(heard === 'set:' + set.id), 'data-help': 'simple.chord-track', text: set.name,
          on: { click: function () { setClick(set, sets); } }
        });
      });
      more.appendChild(h(doc, 'div', { class: 'chord-sub', text: t('chord.sets') }));
      more.appendChild(h(doc, 'p', { class: 'chord-hint', text: t('chord.sets-hint') }));
      more.appendChild(h(doc, 'div', { class: 'chord-sets', 'data-help': 'simple.chord-track' }, setButtons));
      var want = song().fill || {};
      [['bass', 'fill.bass'], ['chords', 'fill.chords']].forEach(function (p) {
        var list = sets[p[0]];
        var chosen = list.some(function (x) { return x.id === want[p[0]]; }) ? want[p[0]] : list[0].id;
        more.appendChild(h(doc, 'div', { class: 'chord-sub', text: t(p[1]) }));
        more.appendChild(h(doc, 'div', { class: 'fill-choice fill-' + p[0], role: 'radiogroup', 'aria-label': t(p[1]), 'data-help': 'simple.fill' }, list.map(function (x) {
          var word = 'fill.' + p[0] + '.' + x.id;
          return h(doc, 'button', {
            class: 'fill-option', type: 'button', role: 'radio', 'aria-checked': String(x.id === chosen), 'data-help': 'simple.fill', text: t(word),
            on: {
              click: function () {
                if (x.id === chosen) return;
                styleClick(p[0], x.id, sets);
              }
            }
          });
        })));
      });
    }
    // A Bass line or Chord part chosen: the choice is the song's, so every bar Fill for me has
    // written, in every block, is written again in it at once (help text BD). One undo step for the
    // choice and the notes together.
    function styleClick(part, id, sets) {
      var r = { written: 0, leftOut: 0, any: false };
      store.edit(function (s) {
        var f = {};
        Object.keys(s.fill || {}).forEach(function (k) { f[k] = s.fill[k]; });
        f[part] = id;
        s.fill = f;
        s.patterns.forEach(function (p, index) {
          var found = model.filledBars(s, index, model.chordBars(p));
          if (!found.length) return;
          var one = model.update(s, index, found, sets);
          r.written += one.written;
          r.leftOut += one.leftOut;
          r.any = true;
        });
        return true;
      });
      if (r.any) store.set({ notice: r.leftOut ? t('fill.left-out', { n: r.written, m: r.leftOut }) : t('fill.done', { n: r.written }) });
    }
    function setClick(set, sets) {
      if (heard !== 'set:' + set.id) {
        heard = 'set:' + set.id;
        drawMore(sets);
        hear(model.chordsOf(set, song().key));
        return;
      }
      heard = null;
      if (!changeFilled(function (s, index) { var c = model.useSet(s, index, set); return c.length ? c : false; })) drawMore(sets);
    }

    // Puts `c` on the chord at bar `bar` (half 0 or 1) as the selector's Use this chord (EDT-028):
    // one undo step, what Fill for me wrote following it as when a pad is used.
    function useChord(bar, half, c) {
      heard = null;
      store.set({ chordBar: bar, chordHalf: half });
      var h1 = half === 1 && model.isSplit(pattern(), bar) ? 1 : 0;
      if (!changeFilled(function (s, index) { return model.setChord(s.patterns[index], bar, c, h1) ? [bar] : false; })) drawCard();
    }
    // Fill for me from the Backing line: where the block has no chords yet, the song's mood gives
    // them first (a chord set for a happy or a sad key), then the Bass and Chords are written.
    function fillBacking() {
      if ((pattern().chords || []).length) { fillClick(); return; }
      var minor = song().key && song().key.mode === 'minor';
      loadSets().then(function (sets) {
        var set = sets.sets.filter(function (x) { return x.id === (minor ? 'sadBallad' : 'pop'); })[0];
        var given = edit(function (s, index) { var c = model.useSet(s, index, set); return c.length ? c : false; });
        if (given !== false) fillClick();
      }, tell);
    }

    function update(state, changed) {
      if (changed && changed.indexOf('position') !== -1) { closeAsk(); heard = null; }
      drawRow();
      drawChannel();
      strip.appendChild(head);
      drawCard();
      if (showMore.isOpen() && App.presets && App.presets.chordSets) drawMore(App.presets.chordSets);
      place();
    }

    return {
      row: row,
      card: card,
      sheet: { element: sheet, button: sheetButton, open: openSheet, close: closeSheet, isOpen: function () { return sheetIsOpen; }, sync: syncSheet },
      update: update,
      useChord: useChord,
      hearChord: function (c) { hear([c]); },
      fillBacking: fillBacking,
      playAt: playAt,
      setWidth: function (px) { if (px !== width) { width = px; place(); } },
      scrollTo: function (x) { if (x !== scroll) { scroll = x; place(); } }
    };
  }

  ui.createChordTrack = createChordTrack;
})();
