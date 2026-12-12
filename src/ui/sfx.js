// SPDX-License-Identifier: GPL-3.0-or-later
// The sound effects designer (SND-006, VCH-011, roadmap M4.25; boards
// desktop-71/72, tablet-50/51, phone-48/49; docs/design/interaction.md
// sections 1, 2 and 6; menus.md tools.sfx): the project's effects as a list,
// the six kinds to start from, the three lanes (loudness, pitch, hiss in
// Simple; volume, tone, noise in Pro) drawn by dragging or typed, Randomise
// and Change a little (Mutate), the settings, Hear it, and the room each
// song gives an effect. Simple and Pro show the same effects in their own
// words. Every change is one step of undo and plays. Loaded on first use
// (NFR-008); the workings are in sfx-model.js and the engine's
// (core.effects).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var MIN_FW = 6;     // px a frame at the least when the whole effect is fitted [A]
  var MAX_FW = 64;    // px a frame at the most [A]
  var ZOOM_STEP = 1.25;   // as the other views' zoom (interact.js STEP) [A]
  var PART_COLOUR = { tune: 'var(--part-1)', chords: 'var(--part-4)', bass: 'var(--part-2)', drums: 'var(--part-3)' };
  var SVG = 'http://www.w3.org/2000/svg';

  // doc: the page. store: the app's store. options: { transport: soundFrames(frames) hears an effect }
  // -> { element, update(state, changed), stale() }
  function createSfxScreen(doc, store, options) {
    var h = ui.h, t = ui.t, model = ui.sfxModel, ia = ui.interact;
    var o = options || {};
    var E = App.core.effects;

    function song() { return store.state.song; }
    function isPro() { return store.state.view === 'pro'; }
    function list() { return song().effects || []; }
    function clock() { return model.clockOf(song()); }
    function rate() { return model.rateOf(song()); }

    var cur = 0;               // the effect open
    var chosen = [];           // the effects chosen in the list
    var anchor = null;
    var mode = 'draw';         // 'draw' or 'type'
    var zoom = 1;
    var cursor = 0;            // the frame the Pro cursor is on
    var channel = 1;           // the chip channel Hear it plays on (0 A, 1 B, 2 C)
    var renaming = null;
    var seedCounter = 0;
    var seedBase = (Date.now() & 0xffffff) | 1;
    var draft = null;          // frames being drawn: { frames, lane }
    var run = null;            // the frames chosen in the lanes: { id: the effect's id, from, to }
    var runAnchor = null;      // the frame a Shift+click or Shift+arrow widens the run from
    var roomCache = null;      // { revision, result }
    var roomTimer = 0;
    var stale = true;
    var shown = [];

    function nextSeed() { seedCounter += 1; return (seedBase * 2654435761 + seedCounter * 40503) >>> 0 || 1; }
    function clampCur() { var n = list().length; if (cur >= n) cur = Math.max(0, n - 1); }

    // ---- the heading of the list, the list, the note
    var back = h(doc, 'button', { class: 'button sfx-back', type: 'button', 'data-help': 'sfx.list', 'aria-label': t('sfx.back'), title: t('sfx.back'), on: { click: function () { store.set({ sfxScreen: false }); } } }, [ui.icon(doc, 'left', 16)]);
    var listTitle = h(doc, 'h2', { class: 'sfx-list-title', 'data-help': 'sfx.list' });
    var listEl = h(doc, 'div', { class: 'sfx-list', role: 'list', 'aria-label': t('sfx.list') });
    var addButton = h(doc, 'button', { class: 'button sfx-add', type: 'button', 'data-help': 'sfx.add', on: { click: function () { addEffect(null); } } },
      [ui.icon(doc, 'plus', 14), h(doc, 'span', { text: t('sfx.add') })]);
    var listNote = h(doc, 'p', { class: 'sfx-list-note' });
    // The heading (approved boards of 12 December 2026): Back and the title on one line, the Choose switch (touch
    // sizes only) on a line of its own under them, as the list is too narrow for the three side by side.
    var side = h(doc, 'aside', { class: 'sfx-side', 'aria-label': t('sfx.list') }, [h(doc, 'div', { class: 'sfx-side-head' }, [back, listTitle]),
      h(doc, 'div', { class: 'sfx-side-choose' }, [ia.chooseSwitch(doc, store)]), listEl, addButton, h(doc, 'span', { class: 'grow' }), listNote]);

    // ---- the kinds
    var kindsRow = h(doc, 'div', { class: 'sfx-kinds', role: 'group', 'aria-label': t('sfx.kinds'), 'data-help': 'sfx.kinds' }, [h(doc, 'span', { class: 'sfx-kinds-label', text: t('sfx.kinds') })]);
    E.KIND_ORDER.forEach(function (k) {
      var made = E.fromKind(k);
      kindsRow.appendChild(h(doc, 'button', { class: 'button sfx-kind', type: 'button', 'data-kind': k, 'data-help': 'sfx.kind.' + k, on: { click: function () { useKind(k); } } },
        [thumb(made.frames, 40, 14), h(doc, 'span', { text: t('sfx.kind.' + k, null, 'simple') })]));
    });

    // ---- the title row: name and line, Draw / Type, zoom, Hear it and its channel
    var nameEl = h(doc, 'h3', { class: 'sfx-name' });
    var metaEl = h(doc, 'span', { class: 'sfx-meta' });
    var drawBtn = h(doc, 'button', { class: 'segment sfx-draw', type: 'button', 'data-help': 'sfx.draw', 'aria-pressed': 'true', on: { click: function () { setMode('draw'); } } },
      [ui.icon(doc, 'pencil', 14), h(doc, 'span', { text: t('sfx.draw') })]);
    var typeBtn = h(doc, 'button', { class: 'segment sfx-type', type: 'button', 'data-help': 'sfx.type', 'aria-pressed': 'false', on: { click: function () { setMode('type'); } } },
      [ui.icon(doc, 'keyboard', 14), h(doc, 'span', { text: t('sfx.type') })]);
    var modeSwitch = h(doc, 'div', { class: 'sfx-mode', role: 'group', 'aria-label': t('sfx.draw-type') }, [drawBtn, typeBtn]);
    function zoomBtn(cls, id, run, label) {
      return h(doc, 'button', { class: 'button ia-zoom ' + cls, type: 'button', 'data-help': id, 'aria-label': t(id), title: t(id), on: { click: run } }, [label]);
    }
    var zoomBox = h(doc, 'div', { class: 'sfx-zoom', role: 'group', 'aria-label': t('view.zoom-in') }, [
      zoomBtn('sfx-zoom-out', 'view.zoom-out', function () { zoomBy(1 / ZOOM_STEP); }, ui.icon(doc, 'minus', 14)),
      zoomBtn('sfx-zoom-in', 'view.zoom-in', function () { zoomBy(ZOOM_STEP); }, ui.icon(doc, 'plus', 14)),
      zoomBtn('sfx-zoom-fit', 'view.fit', function () { zoom = 1; redrawLanes(); }, ui.icon(doc, 'select', 14))
    ]);
    var hearBtn = h(doc, 'button', { class: 'button primary sfx-hear', type: 'button', 'data-help': 'sfx.hear', on: { click: function () { hear(); } } },
      [ui.icon(doc, 'play', 14), h(doc, 'span', { text: t('sfx.hear') })]);
    var onLabel = h(doc, 'span', { class: 'sfx-on', 'data-help': 'sfx.hear-on', text: t('sfx.hear-on') });
    var channelBox = h(doc, 'div', { class: 'sfx-channels', role: 'radiogroup', 'aria-label': t('sfx.hear-on'), 'data-help': 'sfx.hear-on' }, [0, 1, 2].map(function (c) {
      return h(doc, 'button', { class: 'segment sfx-channel', type: 'button', role: 'radio', 'data-channel': 'ABC'[c], 'aria-checked': String(c === channel), 'aria-label': t('sfx.channel', { c: 'ABC'[c] }), text: 'ABC'[c],
        on: { click: function () { channel = c; paintChannels(); } } });
    }));
    var titleRow = h(doc, 'div', { class: 'sfx-title-row' }, [nameEl, metaEl, h(doc, 'span', { class: 'grow' }), modeSwitch, zoomBox, hearBtn, onLabel, channelBox]);

    // ---- the lanes
    var lanesEl = h(doc, 'div', { class: 'sfx-lanes', tabindex: '0', role: 'group' });
    var laneScroll = h(doc, 'div', { class: 'sfx-lane-scroll' }, [lanesEl]);
    var empty = h(doc, 'p', { class: 'sfx-empty' });

    // ---- where it can play, room for effects
    var roomTitle = h(doc, 'div', { class: 'sfx-room-title', 'data-help': 'sfx.room-title' });
    var roomSub = h(doc, 'span', { class: 'sfx-room-sub' });
    var roomBytes = h(doc, 'span', { class: 'sfx-room-bytes', 'data-help': 'sfx.room-bytes' });
    var roomKey = h(doc, 'span', { class: 'sfx-room-key', 'data-help': 'sfx.room.free-key' });
    var roomRows = h(doc, 'div', { class: 'sfx-room-rows' });
    var room = h(doc, 'section', { class: 'sfx-room', 'aria-label': t('sfx.room-title') }, [
      h(doc, 'div', { class: 'sfx-room-head' }, [roomTitle, roomSub, h(doc, 'span', { class: 'grow' }), roomKey, roomBytes]), roomRows]);

    var status = h(doc, 'p', { class: 'sfx-status', role: 'status' });
    var main = h(doc, 'div', { class: 'sfx-main' }, [kindsRow, titleRow, empty, laneScroll, room, status]);

    // ---- the panel: Randomise, Change a little, the switches, the settings
    var panelTitle = h(doc, 'h2', { class: 'sfx-panel-title' });
    var randomBtn = h(doc, 'button', { class: 'button sfx-randomise', type: 'button', 'data-help': 'sfx.randomise', on: { click: function () { randomise(); } } },
      [ui.icon(doc, 'choose', 14), h(doc, 'span', { text: t('sfx.randomise') })]);
    var mutateBtn = h(doc, 'button', { class: 'button sfx-mutate', type: 'button', 'data-help': 'sfx.mutate', on: { click: function () { mutate(); } } },
      [ui.icon(doc, 'wave', 14), h(doc, 'span', {})]);
    var panelNote = h(doc, 'p', { class: 'sfx-panel-note' });
    var toneSwitch = switchButton('tone', 'sfx.shape.note');
    var hissSwitch = switchButton('hiss', 'sfx.shape.hiss-on');
    var rows = h(doc, 'div', { class: 'sfx-rows' });
    var moreRows = h(doc, 'div', { class: 'sfx-rows sfx-rows-more' });
    var more = ui.createShowMore ? ui.createShowMore(doc, moreRows, { open: false }) : null;
    var panel = h(doc, 'aside', { class: 'sfx-panel', 'aria-label': t('sfx.shape-title') }, [
      panelTitle, h(doc, 'div', { class: 'sfx-panel-buttons' }, [randomBtn, mutateBtn]), panelNote,
      h(doc, 'div', { class: 'sfx-switches' }, [toneSwitch, hissSwitch]), rows, moreRows, more ? more.element : null]);

    // The phone's column on the right: the controls the other sizes keep in the title row and the panel.
    var phoneHear = h(doc, 'button', { class: 'button primary sfx-ph-hear', type: 'button', 'data-help': 'sfx.hear', on: { click: function () { hear(); } } }, [ui.icon(doc, 'play', 14), h(doc, 'span', { text: t('sfx.hear') })]);
    var phoneChannels = h(doc, 'div', { class: 'sfx-ph-channels', role: 'radiogroup', 'aria-label': t('sfx.hear-on'), 'data-help': 'sfx.hear-on' }, [0, 1, 2].map(function (c) {
      return h(doc, 'button', { class: 'segment sfx-ph-channel', type: 'button', role: 'radio', 'data-channel': 'ABC'[c], 'aria-checked': String(c === channel), 'aria-label': t('sfx.channel', { c: 'ABC'[c] }), text: 'ABC'[c],
        on: { click: function () { channel = c; paintChannels(); } } });
    }));
    var phoneShape = h(doc, 'button', { class: 'button sfx-ph-shape', type: 'button', 'data-help': 'sfx.shape.length', 'aria-expanded': 'false', on: { click: function () { var on = panel.classList.toggle('sfx-panel-open'); phoneShape.setAttribute('aria-expanded', String(on)); } } }, [h(doc, 'span', {})]);
    var phoneMode = h(doc, 'div', { class: 'sfx-ph-mode', role: 'group', 'aria-label': t('sfx.draw-type') }, [
      h(doc, 'button', { class: 'segment sfx-ph-draw', type: 'button', 'data-help': 'sfx.draw', 'aria-pressed': 'true', text: t('sfx.draw'), on: { click: function () { setMode('draw'); } } }),
      h(doc, 'button', { class: 'segment sfx-ph-type', type: 'button', 'data-help': 'sfx.type', 'aria-pressed': 'false', text: t('sfx.type'), on: { click: function () { setMode('type'); } } })]);
    var phoneCol = h(doc, 'div', { class: 'sfx-ph-col' }, [phoneHear, phoneChannels, phoneShape, phoneMode]);
    var panelButtons = panel.querySelector('.sfx-panel-buttons');
    // Randomise and Change a little are one button each: in the column on the right on the phone (board
    // phone-48), in the panel at the other sizes. Placed again whenever the screen is drawn or the layout changes.
    var placedFor = null;
    var watching = null;
    function placeButtons() {
      var root = element.closest ? element.closest('[data-layout]') : null;
      var phone = !!root && root.getAttribute('data-layout') === 'phone';
      if (root && !watching && typeof window.MutationObserver === 'function') {
        watching = new window.MutationObserver(function () { placeButtons(); });
        watching.observe(root, { attributes: true, attributeFilter: ['data-layout'] });
      }
      if (placedFor === phone) return;
      placedFor = phone;
      randomBtn.classList.toggle('sfx-ph-randomise', phone);
      mutateBtn.classList.toggle('sfx-ph-mutate', phone);
      if (phone) [phoneHear, phoneChannels, randomBtn, mutateBtn, phoneShape, phoneMode].forEach(function (b) { phoneCol.appendChild(b); });
      else { panelButtons.appendChild(randomBtn); panelButtons.appendChild(mutateBtn); }
    }

    var element = h(doc, 'section', { class: 'sfx-stage', role: 'document', 'aria-label': t('sfx.list') }, [side, main, panel, phoneCol]);

    function switchButton(key, word) {
      return h(doc, 'button', { class: 'button sfx-switch', type: 'button', 'data-switch': key, 'data-help': word, 'aria-pressed': 'true', on: { click: function () { toggle(key); } } },
        [h(doc, 'span', { class: 'sfx-tick' }, [ui.icon(doc, 'tick', 14)]), h(doc, 'span', { class: 'sfx-switch-text' })]);
    }

    // ---- small drawings
    function svgEl(name, attrs) {
      var el = doc.createElementNS(SVG, name);
      Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); });
      return el;
    }
    // The loudness of an effect as a few bars: the picture on a kind's button and on a list item.
    function thumb(frames, w, hh) {
      var svg = svgEl('svg', { viewBox: '0 0 ' + w + ' ' + hh, width: w, height: hh, 'aria-hidden': 'true', class: 'sfx-thumb' });
      var n = Math.min(frames.length, 20), bw = w / n;
      for (var i = 0; i < n; i++) {
        var f = frames[Math.min(frames.length - 1, Math.floor(i * frames.length / n))];
        var bh = Math.max(1, Math.round(hh * f.volume / 15));
        svg.appendChild(svgEl('rect', { x: (i * bw).toFixed(2), y: hh - bh, width: Math.max(1, bw - 0.8).toFixed(2), height: bh }));
      }
      return svg;
    }

    // ---- changes: each one step of undo, each one heard
    function commit(make, then) {
      var result = null;
      var did = store.edit(function (s) { result = make(s); return !!(result && result.changed); });
      if (!did) return result;
      roomCache = roomCache ? { revision: store.revision(), result: roomCache.result } : null;
      stale = true;
      if (result.index !== undefined && then !== 'keep') cur = result.index;
      draw();
      if (then === 'hear') hear();
      return result;
    }
    function addEffect(kind) {
      var r = commit(function (s) { return model.add(s, kind ? { kind: kind } : { seed: nextSeed() }); }, 'hear');
      if (r && r.changed) { chosen = [r.index]; anchor = r.index; scrollTo(r.index); }
      return r;
    }
    function useKind(k) {
      if (!list().length) return addEffect(k);
      return commit(function (s) { return model.setKind(s, cur, k); }, 'hear');
    }
    function randomise() {
      if (!list().length) return addEffect(null);
      return commit(function (s) { return model.randomise(s, cur, nextSeed()); }, 'hear');
    }
    function mutate() {
      if (!list().length) return null;
      return commit(function (s) { return model.mutate(s, cur, nextSeed()); }, 'hear');
    }
    function toggle(key) {
      var e = list()[cur];
      if (!e) return;
      var s = model.shapeOf(e, clock());
      commit(function (sg) { return model.setShape(sg, cur, key, !s[key]); }, 'hear');
    }
    function setShape(key, value) { return commit(function (s) { return model.setShape(s, cur, key, value); }, 'hear'); }
    // Duplicate, Delete and the moves act on every effect chosen as one step of undo (interaction.md 1.3).
    function duplicateChosen() {
      var pick = (chosen.length ? chosen.slice() : [cur]).sort(function (a, b) { return a - b; });
      var r = commit(function (s) {
        var made = [];
        // From the last up, so each copy goes straight after its effect; then the copies' places counted from the top.
        pick.slice().reverse().forEach(function (i) { var d = model.duplicate(s, i); if (d.changed) made.push(i); });
        if (!made.length) return { changed: false };
        var places = made.slice().sort(function (a, b) { return a - b; }).map(function (i, k) { return i + k + 1; });
        return { changed: true, places: places };
      }, 'keep');
      if (!r || !r.changed) return false;
      chosen = r.places; cur = r.places[r.places.length - 1]; anchor = r.places[0]; draw();
      return true;
    }
    function removeChosen() {
      var pick = chosen.length ? chosen.slice().sort(function (a, b) { return b - a; }) : [];
      if (!pick.length) return false;
      var r = commit(function (s) {
        var did = false;
        pick.forEach(function (i) { if (model.remove(s, i).changed) did = true; });
        return { changed: did };
      }, 'keep');
      chosen = []; clampCur(); draw();
      return !!(r && r.changed);
    }
    function nudgeChosen(by) {
      if (!chosen.length) return false;
      var inList = !!(doc.activeElement && listEl.contains(doc.activeElement));
      var pick = chosen.slice().sort(function (a, b) { return by < 0 ? a - b : b - a; });
      var focusAt = inList && doc.activeElement.getAttribute('data-ia-item') ? Number(doc.activeElement.getAttribute('data-ia-item').slice(1)) : null;
      var r = commit(function (s) {
        var n = (s.effects || []).length;
        // Every chosen effect moves one place, or none does (one at the end stops the rest).
        if (pick.some(function (i) { return i + by < 0 || i + by >= n; })) return { changed: false };
        pick.forEach(function (i) { model.nudge(s, i, by); });
        return { changed: true, index: chosen.indexOf(cur) !== -1 ? cur + by : pick[0] + by };
      }, 'keep');
      if (r && r.changed) {
        chosen = chosen.map(function (i) { return i + by; }).sort(function (a, b) { return a - b; });
        anchor = anchor === null || anchor === undefined ? null : anchor + by;
        if (focusAt !== null && chosen.indexOf(focusAt + by) !== -1) r.index = focusAt + by;
        cur = r.index; draw(); scrollTo(r.index);
        // the focus goes with the effect that moved, so the keys pressed again move the same one
        var el = inList ? listEl.querySelector('[data-ia-item="f' + r.index + '"]') : null;
        if (el) el.focus();
      }
      return !!(r && r.changed);
    }
    function renameTo(i, text) {
      renaming = null;
      var r = commit(function (s) { return model.rename(s, i, text); }, 'keep');
      if (!r || !r.changed) draw();
      var el = listEl.querySelector('[data-ia-item="f' + i + '"]');
      if (el) el.focus();
    }
    function setMode(m) { mode = m; paintMode(); redrawLanes(); }
    function zoomBy(f) { zoom = Math.max(0.25, Math.min(16, zoom * f)); redrawLanes(); }

    function hear() {
      var e = list()[cur];
      if (!e || !o.transport || !o.transport.soundFrames) return Promise.resolve(false);
      return o.transport.soundFrames(E.registers(e, channel));
    }
    function heardOnChange() { return ia.hearing ? ia.hearing() : true; }

    // ---- the list
    function ids() { return shown.map(function (e) { return e.index; }); }
    function paintList() {
      Array.prototype.forEach.call(listEl.querySelectorAll('.sfx-item'), function (el) {
        var i = Number(el.getAttribute('data-ia-item').slice(1));
        el.classList.toggle('ia-chosen', chosen.indexOf(i) !== -1);
        el.setAttribute('aria-current', i === cur ? 'true' : 'false');
      });
    }
    function setChosen(l) {
      chosen = l.filter(function (i) { return i >= 0 && i < list().length; }).sort(function (a, b) { return a - b; });
      paintList();
    }
    function openEffect(i) {
      if (i < 0 || i >= list().length) return;
      cur = i; chosen = [i]; anchor = i;
      draw();
      hear();
    }
    function press(i, e) {
      var how = ia.how(e, ia.chooseOn());
      var next = ia.pick(ids(), chosen, anchor, i, how);
      anchor = next.anchor;
      cur = i;
      setChosen(next.chosen.length ? next.chosen : [i]);
      draw();
    }
    function scrollTo(i) {
      var el = listEl.querySelector('[data-ia-item="f' + i + '"]');
      if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
    }
    function hex2(n) { return (n < 16 ? '0' : '') + n.toString(16).toUpperCase(); }

    function makeItem(e) {
      var pro = isPro();
      var eff = list()[e.index];
      var number = hex2(e.index);
      var nameNode;
      if (renaming === e.index) {
        nameNode = h(doc, 'input', { class: 'sfx-rename', type: 'text', value: e.name, 'aria-label': t('sfx.rename-label', { n: number }), maxlength: '64' });
        var done = false;
        var finish = function (commitIt) { if (done) return; done = true; if (commitIt) renameTo(e.index, nameNode.value); else { renaming = null; draw(); } };
        nameNode.addEventListener('keydown', function (ev) {
          if (ev.key === 'Enter') { ev.preventDefault(); ev.stopPropagation(); finish(true); }
          else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); finish(false); }
          else ev.stopPropagation();
        });
        nameNode.addEventListener('blur', function () { finish(true); });
        window.setTimeout(function () { if (nameNode.isConnected) { nameNode.focus(); nameNode.select(); } }, 0);
      } else {
        nameNode = h(doc, 'span', { class: 'sfx-item-name', text: e.name });
      }
      var small = pro ? t('sfx.list-frames', { n: e.frames }) : t('sfx.seconds', { s: model.secondsText(e.seconds) });
      return h(doc, 'div', {
        class: 'sfx-item' + (chosen.indexOf(e.index) !== -1 ? ' ia-chosen' : ''), role: 'listitem', tabindex: '0', 'data-ia-item': 'f' + e.index, 'data-help': 'sfx.list',
        'aria-current': e.index === cur ? 'true' : 'false', 'aria-label': e.name
      }, [
        pro ? h(doc, 'span', { class: 'sfx-item-number', text: number }) : null,
        thumb(eff.frames, 24, 14), nameNode, h(doc, 'span', { class: 'sfx-item-small', text: small })
      ]);
    }

    function drawList() {
      var pro = isPro();
      shown = model.entries(song(), rate());
      listTitle.textContent = t('sfx.list') + ' ';
      listTitle.appendChild(h(doc, 'span', { class: 'sfx-count', text: String(shown.length) }));
      listNote.textContent = t(pro ? 'sfx.list-note-pro' : 'sfx.list-note');
      addButton.disabled = shown.length >= model.MOST;
      var keep = doc.activeElement && listEl.contains(doc.activeElement) ? doc.activeElement.getAttribute('data-ia-item') : null;
      ui.clear(listEl);
      shown.forEach(function (e) { listEl.appendChild(makeItem(e)); });
      if (keep) { var again = listEl.querySelector('[data-ia-item="' + keep + '"]'); if (again) again.focus(); }
    }

    // ---- the lanes
    function framesNow() { var e = list()[cur]; return draft ? draft.frames : (e ? e.frames : []); }
    function frameWidth(n) {
      var avail = laneScroll.clientWidth ? laneScroll.clientWidth - labelWidth() - 2 : 640;
      var fit = Math.max(MIN_FW, avail / Math.max(1, n));
      return Math.max(4, Math.min(MAX_FW, fit * zoom));
    }
    function labelWidth() { var l = lanesEl.querySelector('.sfx-label'); return l && l.offsetWidth ? l.offsetWidth : 108; }

    var LANES = [
      { id: 'loud', key: 'sfx.lane.loudness', sub: 'sfx.lane.loudness-sub', max: 15 },
      { id: 'note', key: 'sfx.lane.pitch', sub: 'sfx.lane.pitch-sub', max: 31 },
      { id: 'hiss', key: 'sfx.lane.hiss', sub: 'sfx.lane.hiss-sub', max: 31 }
    ];

    function valueLabel(lane, f) {
      var pro = isPro();
      if (lane.id === 'loud') return pro ? f.volume.toString(16).toUpperCase() : String(f.volume);
      if (lane.id === 'note') {
        if (f.tone === undefined) return '';
        if (pro) { var p = f.tone.toString(16).toUpperCase(); while (p.length < 3) p = '0' + p; return p; }
        return model.noteName(model.noteOfPeriod(f.tone, clock()));
      }
      if (f.noise === undefined) return '';
      return pro ? hex2(f.noise) : String(f.noise);
    }

    function drawLanes() {
      var e = list()[cur];
      ui.clear(lanesEl);
      if (run && (!e || run.id !== e.id)) { run = null; runAnchor = null; }
      if (run) { run.to = Math.min(run.to, e.frames.length - 1); run.from = Math.min(run.from, run.to); }
      if (!e) return;
      var frames = framesNow();
      var n = frames.length;
      var fw = frameWidth(n);
      var pro = isPro();
      lanesEl.style.setProperty('--fw', fw.toFixed(2) + 'px');
      lanesEl.style.setProperty('--n', String(n));
      lanesEl.setAttribute('data-mode', mode);
      var lane = model.lanes({ frames: frames }, clock());
      // the ruler: a tick every tenth of a second (Simple) or the frame numbers in hex (Pro)
      var ruler = h(doc, 'div', { class: 'sfx-ruler' }, [h(doc, 'div', { class: 'sfx-label sfx-ruler-corner' })]);
      var strip = h(doc, 'div', { class: 'sfx-strip' });
      if (pro) {
        for (var i = 0; i < n; i++) strip.appendChild(h(doc, 'span', { class: 'sfx-index' + (i === cursor ? ' sfx-index-on' : ''), text: hex2(i) }));
      } else {
        var step = Math.max(1, Math.round(rate() / 10));
        for (var f = 0; f < n; f += step) {
          strip.appendChild(h(doc, 'span', { class: 'sfx-tickmark', style: 'left: ' + (f * fw).toFixed(1) + 'px', text: f === 0 ? '0' : t('sfx.seconds', { s: model.secondsText(f / rate()) }) }));
        }
      }
      ruler.appendChild(strip);
      lanesEl.appendChild(ruler);
      LANES.forEach(function (ln) {
        var sub = t(ln.sub, { from: lane.note.length ? model.noteName(firstNote(lane.note)) : '', to: lane.note.length ? model.noteName(lastNote(lane.note)) : '' });
        var label = h(doc, 'div', { class: 'sfx-label', 'data-help': 'sfx.lane.' + (ln.id === 'loud' ? 'loudness' : ln.id === 'note' ? 'pitch' : 'hiss') }, [
          h(doc, 'span', { class: 'sfx-label-name', text: t(ln.key) }), h(doc, 'span', { class: 'sfx-label-sub', text: sub })]);
        var track = h(doc, 'div', { class: 'sfx-track', 'data-lane': ln.id, role: 'group', 'aria-label': t(ln.key) });
        frames.forEach(function (fr, i) {
          var cell = h(doc, 'div', { class: 'sfx-cell' + (i === cursor && pro ? ' sfx-cell-on' : '') + runClass(i), 'data-frame': String(i), 'data-ia-item': 'r' + i });
          if (ln.id === 'loud') cell.appendChild(h(doc, 'span', { class: 'sfx-bar sfx-bar-loud', style: 'height: ' + Math.max(2, fr.volume / 15 * 100).toFixed(1) + '%' }));
          else if (ln.id === 'hiss') { if (fr.noise !== undefined) cell.appendChild(h(doc, 'span', { class: 'sfx-bar sfx-bar-hiss', style: 'height: ' + Math.max(3, fr.noise / 31 * 100).toFixed(1) + '%' })); }
          else if (lane.note[i] !== null) cell.appendChild(h(doc, 'span', { class: 'sfx-dot', style: 'bottom: ' + pitchPercent(lane.note[i]).toFixed(1) + '%' }));
          if (mode === 'type') cell.appendChild(h(doc, 'button', { class: 'sfx-val', type: 'button', 'data-frame': String(i), 'data-lane': ln.id, tabindex: '-1', text: valueLabel(ln, fr) }));
          track.appendChild(cell);
        });
        if (ln.id === 'note') {
          var pts = [];
          lane.note.forEach(function (v, i) { if (v !== null) pts.push(((i + 0.5)).toFixed(2) + ',' + (100 - pitchPercent(v)).toFixed(1)); });
          var svg = svgEl('svg', { class: 'sfx-line', viewBox: '0 0 ' + n + ' 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
          svg.appendChild(svgEl('polyline', { points: pts.join(' '), fill: 'none', 'vector-effect': 'non-scaling-stroke' }));
          track.appendChild(svg);
        }
        lanesEl.appendChild(h(doc, 'div', { class: 'sfx-lane', 'data-lane': ln.id }, [label, track]));
      });
    }
    function firstNote(a) { for (var i = 0; i < a.length; i++) if (a[i] !== null) return a[i]; return 60; }
    function lastNote(a) { for (var i = a.length - 1; i >= 0; i--) if (a[i] !== null) return a[i]; return 60; }
    function pitchPercent(note) { var lo = model.LANE_NOTES[0], hi = model.LANE_NOTES[1]; return Math.max(2, Math.min(98, (note - lo) / (hi - lo) * 100)); }
    function redrawLanes() { drawLanes(); }

    // ---- drawing (interaction.md 1.11): a drag sets the values it crosses, Shift+drag a straight line
    var press0 = null;
    var moved = false;
    var suppress = false;
    function trackOf(laneId) { return lanesEl.querySelector('.sfx-track[data-lane="' + laneId + '"]'); }
    function frameAt(laneId, x) {
      var track = trackOf(laneId);
      var r = track ? track.getBoundingClientRect() : { left: 0 };
      var fw = parseFloat(lanesEl.style.getPropertyValue('--fw')) || 10;
      var n = framesNow().length;
      return Math.max(0, Math.min(n - 1, Math.floor((x - r.left) / fw)));
    }
    function valueAt(laneId, y) {
      var track = trackOf(laneId);
      var r = track ? track.getBoundingClientRect() : { top: 0, height: 0 };
      var ratio = r.height > 0 ? 1 - (y - r.top) / r.height : 0;
      ratio = Math.max(0, Math.min(1, ratio));
      if (laneId === 'loud') return Math.round(ratio * 15);
      if (laneId === 'hiss') return Math.round(ratio * 31);
      return model.LANE_NOTES[0] + ratio * (model.LANE_NOTES[1] - model.LANE_NOTES[0]);
    }
    var clone = function (v) { return JSON.parse(JSON.stringify(v)); };
    lanesEl.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 || !list()[cur]) return;
      var track = e.target.closest ? e.target.closest('.sfx-track') : null;
      if (!track || !lanesEl.contains(track)) return;
      var laneId = track.getAttribute('data-lane');
      var f0 = frameAt(laneId, e.clientX);
      if (choosePress(e, laneId, f0)) return;
      press0 = { lane: laneId, base: clone(list()[cur].frames), f0: f0, v0: valueAt(laneId, e.clientY), last: f0, vLast: null, x: e.clientX, y: e.clientY,
        touch: e.pointerType === 'touch', onVal: !!(e.target.closest && e.target.closest('.sfx-val')), shift: !!e.shiftKey };
      moved = false;
      draft = null;
      doc.addEventListener('pointermove', onMove, true);
      doc.addEventListener('pointerup', onUp, true);
      doc.addEventListener('pointercancel', onCancel, true);
      doc.addEventListener('keydown', onKey, true);
    });
    function paintDraft(from, to, value) {
      ui.sfxModel.paintFrames(draft.frames, clock(), press0.lane, from, to, value);
    }
    function onMove(e) {
      if (!press0) return;
      if (!moved) {
        if (Math.hypot(e.clientX - press0.x, e.clientY - press0.y) < (press0.touch ? (ui.TOUCH_SLOP || 10) : 3)) return;
        moved = true;
        draft = { frames: clone(press0.base) };
        paintDraft(press0.f0, press0.f0, press0.v0);
        press0.vLast = press0.v0;
      }
      var f1 = frameAt(press0.lane, e.clientX), v1 = valueAt(press0.lane, e.clientY);
      if (e.shiftKey) {
        draft.frames = clone(press0.base);
        var a = press0.f0, z = f1, va = press0.v0;
        paintDraft(Math.min(a, z), Math.max(a, z), function (n) { return z === a ? v1 : va + (v1 - va) * (n - a) / (z - a); });
      } else {
        // every frame between the last one and this, so a fast drag leaves no gaps
        var from = press0.last, span = f1 - from, vl = press0.vLast;
        paintDraft(Math.min(from, f1), Math.max(from, f1), function (n) { return span === 0 ? v1 : vl + (v1 - vl) * (n - from) / span; });
        press0.vLast = v1;
      }
      press0.last = f1;
      cursor = f1;
      drawLanes();
      e.preventDefault();
    }
    function end(commitIt) {
      if (!press0) return;
      var p = press0, d = draft;
      press0 = null; draft = null;
      doc.removeEventListener('pointermove', onMove, true);
      doc.removeEventListener('pointerup', onUp, true);
      doc.removeEventListener('pointercancel', onCancel, true);
      doc.removeEventListener('keydown', onKey, true);
      suppress = moved;
      // A press and release on a value in Type changes nothing: the lanes are left as they are, so the
      // click that follows lands on the same button and opens its box.
      if (!moved && p.onVal) return;
      // A Shift+click (no drag) widens the run from the frame last pressed; a Shift+drag still draws a line (1.11).
      if (commitIt && !moved && p.shift && runAnchor !== null) { chooseRun(runAnchor, p.f0); cursor = p.f0; drawLanes(); return; }
      if (!p.shift) runAnchor = p.f0;
      if (run) run = null;
      if (commitIt && !moved && !p.onVal) {
        // a click on a lane sets the one frame
        d = { frames: clone(p.base) };
        ui.sfxModel.paintFrames(d.frames, clock(), p.lane, p.f0, p.f0, p.v0);
        cursor = p.f0;
      }
      if (commitIt && d) {
        var r = commit(function (s) { return model.setFrames(s, cur, d.frames); }, 'keep');
        if (r && r.changed && heardOnChange()) hear();
        else drawLanes();
      } else drawLanes();
    }
    function onUp() { end(true); }
    function onCancel() { end(false); }
    function onKey(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(false); } }

    // ---- a run of frames (interaction.md 1.1 and 1.3, EDT-026): a plain press draws, so a run is chosen with Ctrl
    // (or the Choose switch on a touch screen) pressed and dragged, Shift+click or Shift+arrows from the frame last
    // pressed, Ctrl+A, a long press then drag (the shared layer's box), or the frame's menu. Cut, Copy, Paste,
    // Duplicate and Delete act on whole frames, every lane of them, each one step of undo.
    function inRun(i) { return !!run && i >= run.from && i <= run.to; }
    // The run is drawn as one box in each lane (the approved boards): its first and last frames carry the box's ends.
    function runClass(i) { return inRun(i) ? ' ia-chosen' + (i === run.from ? ' ia-run-from' : '') + (i === run.to ? ' ia-run-to' : '') : ''; }
    function markRun() {
      Array.prototype.forEach.call(lanesEl.querySelectorAll('.sfx-cell'), function (c) {
        var i = Number(c.getAttribute('data-frame'));
        c.classList.toggle('ia-chosen', inRun(i));
        c.classList.toggle('ia-run-from', inRun(i) && i === run.from);
        c.classList.toggle('ia-run-to', inRun(i) && i === run.to);
      });
    }
    function chooseRun(a, b) {
      var e = list()[cur];
      if (!e) { run = null; return; }
      var n = e.frames.length;
      a = Math.max(0, Math.min(n - 1, a)); b = Math.max(0, Math.min(n - 1, b));
      run = { id: e.id, from: Math.min(a, b), to: Math.max(a, b) };
      markRun();
    }
    function choosePress(e, laneId, f0) {
      var mode = ia.how(e, ia.chooseOn());
      if (mode !== 'toggle') return false;
      e.preventDefault();
      // The press is taken from the browser, so the keyboard is moved here by hand: Ctrl+V after a click in
      // the effects list then pastes into these lanes, not into the list.
      if (doc.activeElement !== lanesEl) lanesEl.focus({ preventScroll: true });
      runAnchor = f0; cursor = f0;
      chooseRun(f0, f0);
      var pid = e.pointerId;
      var widen = function (ev) { if (ev.pointerId === pid) chooseRun(runAnchor, frameAt(laneId, ev.clientX)); };
      var stop = function (ev) {
        if (ev.pointerId !== pid) return;
        doc.removeEventListener('pointermove', widen, true); doc.removeEventListener('pointerup', stop, true); doc.removeEventListener('pointercancel', stop, true);
      };
      doc.addEventListener('pointermove', widen, true);
      doc.addEventListener('pointerup', stop, true);
      doc.addEventListener('pointercancel', stop, true);
      return true;
    }
    function runChange(make) {
      var r = commit(make, 'keep');
      if (!r || !r.changed) return false;
      if (r.from !== undefined) { runAnchor = r.from; chooseRun(r.from, r.to); }
      else { run = null; cursor = Math.min(r.at, framesNow().length - 1); runAnchor = null; drawLanes(); }
      if (heardOnChange()) hear();
      return true;
    }
    function everyFrame() { var e = list()[cur]; return !!(run && e && run.from === 0 && run.to >= e.frames.length - 1); }
    ia.register('sfx-lanes', {
      root: lanesEl, axis: 'x', drawsOnClick: true,
      probe: function () {
        var e = list()[cur], cell = lanesEl.querySelector('.sfx-cell'), items = [], chosenIds = [];
        if (e) e.frames.forEach(function (f, i) { items.push({ id: 'r' + i, t: i, p: f.volume, len: 1 }); });
        if (run) for (var i = run.from; i <= run.to; i++) chosenIds.push('r' + i);
        return { axis: 'x', unit: 1, step: cell ? cell.getBoundingClientRect().width : 0, chosen: chosenIds, items: items };
      },
      selectAll: function () { var e = list()[cur]; if (e) { runAnchor = 0; chooseRun(0, e.frames.length - 1); } },
      choose: function (l) {
        if (!l.length) { run = null; markRun(); return; }
        var fs = l.map(function (id) { return Number(String(id).slice(1)); });
        chooseRun(Math.min.apply(null, fs), Math.max.apply(null, fs));
        runAnchor = run ? run.from : null;
      },
      clear: function () { if (!run) return false; run = null; markRun(); return true; },
      copy: function () { return run ? { kind: 'effect-frames', data: { frames: model.framesOf(song(), cur, run.from, run.to) } } : null; },
      // After the run, else after the cursor frame, in the effect open (any effect: frames are frames).
      paste: function (c) {
        if (!c || c.kind !== 'effect-frames' || !c.data || !c.data.frames || !c.data.frames.length || !list()[cur]) return false;
        var at = run ? run.to + 1 : Math.min(cursor, framesNow().length - 1) + 1;
        return runChange(function (s) { return model.insertFrames(s, cur, at, c.data.frames); });
      },
      duplicate: function () {
        if (!run) return false;
        var a = run.from, z = run.to;
        return runChange(function (s) { return model.duplicateFrames(s, cur, a, z); });
      },
      remove: function () {
        if (!run || everyFrame()) return false;
        var a = run.from, z = run.to;
        return runChange(function (s) { return model.cutFrames(s, cur, a, z); });
      },
      can: function (rule) { return !((rule === 'remove' || rule === 'cut') && everyFrame()); },
      openMenu: function () {
        if (!run) return false;
        var el = lanesEl.querySelector('.sfx-cell[data-frame="' + run.from + '"]');
        if (!el) return false;
        return ia.openItemMenu(el, { view: 'sfx-lanes', label: t('sfx.lane.loudness'), own: laneRows('loud') }) || true;
      }
    });
    // Copy lane and Paste lane (interaction.md section 2, the sound editors' row), before the Edit rows: the whole
    // lane pressed (the loudness from the keyboard), in place of the same lane of this or another effect, one undo
    // step (sfx-model.js laneClip, pasteLane). An effect plays once, so it has no loop or hold rows.
    function laneRows(laneId) {
      var e = list()[cur];
      var c = ia.latest();
      var can = !!(e && c && c.kind === 'lane' && model.pasteLane(JSON.parse(JSON.stringify(song())), cur, laneId, c.data).changed);
      return [
        { key: 'lane.copy', cmd: 'lane.copy', run: e ? function () { ia.put('lane', model.laneClip(song(), cur, laneId), 'sfx-lanes'); } : null },
        { key: 'lane.paste', cmd: 'lane.paste', run: can ? function () {
          var got = ia.latest(), at = cur;
          if (!got || got.kind !== 'lane') return;
          var r = commit(function (s) { return model.pasteLane(s, at, laneId, got.data); }, 'keep');
          if (r && r.changed && heardOnChange()) hear();
        } : null }
      ];
    }
    // A long press or right click: the frame's menu (its own rows, then the Edit rows), the frame chosen first when it is not.
    lanesEl.addEventListener('contextmenu', function () { if (press0) end(false); }, true);
    ia.attachMenus(lanesEl, {
      view: 'sfx-lanes',
      itemAt: function (target) {
        var el = target && target.closest ? target.closest('.sfx-cell') : null;
        if (!el || !lanesEl.contains(el)) return null;
        return { el: el, f: Number(el.getAttribute('data-frame')) };
      },
      current: function () {
        var el = lanesEl.querySelector('.sfx-cell[data-frame="' + (run ? run.from : cursor) + '"]');
        return el ? { el: el, f: Number(el.getAttribute('data-frame')) } : null;
      },
      menu: function (ctx) {
        if (!inRun(ctx.f)) { runAnchor = ctx.f; cursor = ctx.f; chooseRun(ctx.f, ctx.f); }
        var track = ctx.el.closest ? ctx.el.closest('.sfx-track') : null;
        return { view: 'sfx-lanes', label: track ? track.getAttribute('aria-label') : '', own: laneRows(track ? track.getAttribute('data-lane') : 'loud') };
      }
    });

    // ---- typing a value in a cell (Type)
    lanesEl.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.sfx-val') : null;
      if (suppress) { suppress = false; return; }
      if (!b) return;
      startTyping(b);
    });
    function parseValue(laneId, text) {
      var pro = isPro(), s = String(text).trim();
      if (!s) return null;
      if (laneId === 'loud') { var v = pro ? parseInt(s, 16) : parseInt(s, 10); return isNaN(v) ? null : Math.max(0, Math.min(15, v)); }
      if (laneId === 'hiss') { var w = pro ? parseInt(s, 16) : parseInt(s, 10); return isNaN(w) ? null : Math.max(0, Math.min(31, w)); }
      if (pro) { var p = parseInt(s, 16); return isNaN(p) ? null : { tone: Math.max(1, Math.min(4095, p)) }; }
      var m = /^([A-Ga-g])(#?)(-?\d)$/.exec(s);
      if (m) {
        var base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1].toUpperCase()] + (m[2] ? 1 : 0);
        return { note: (Number(m[3]) + 1) * 12 + base };
      }
      var q = parseInt(s, 10);
      return isNaN(q) ? null : { note: q };
    }
    function startTyping(btn) {
      var i = Number(btn.getAttribute('data-frame')), laneId = btn.getAttribute('data-lane');
      var input = h(doc, 'input', { class: 'sfx-val-input', type: 'text', value: btn.textContent, 'aria-label': t(laneId === 'loud' ? 'sfx.lane.loudness' : laneId === 'hiss' ? 'sfx.lane.hiss' : 'sfx.lane.pitch') + ' ' + (isPro() ? hex2(i) : i + 1), 'data-frame': String(i), 'data-lane': laneId });
      var done = false;
      var finish = function (yes) {
        if (done) return; done = true;
        var v = yes ? parseValue(laneId, input.value) : null;
        if (v === null || v === undefined) { drawLanes(); return; }
        var lane = laneId, val = v;
        if (typeof v === 'object') { lane = v.tone !== undefined ? 'tone' : 'note'; val = v.tone !== undefined ? v.tone : v.note; }
        cursor = i;
        var r = commit(function (s) { return model.paint(s, cur, lane, i, i, val); }, 'keep');
        if (r && r.changed && heardOnChange()) hear();
      };
      input.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') { ev.preventDefault(); ev.stopPropagation(); finish(true); }
        else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); finish(false); }
        else ev.stopPropagation();
      });
      input.addEventListener('blur', function () { finish(true); });
      btn.replaceWith(input);
      input.focus(); input.select();
    }

    lanesEl.addEventListener('keydown', function (e) {
      if (ia.typing(e.target) || e.defaultPrevented) return;
      var n = framesNow().length;
      if (e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault();
        if (!run || runAnchor === null) runAnchor = cursor;
        cursor = Math.max(0, Math.min(n - 1, cursor + (e.key === 'ArrowLeft' ? -1 : 1)));
        chooseRun(runAnchor, cursor);
        return;
      }
      if (e.key === 'ArrowLeft' && cursor > 0) { cursor -= 1; e.preventDefault(); drawLanes(); }
      else if (e.key === 'ArrowRight' && cursor < n - 1) { cursor += 1; e.preventDefault(); drawLanes(); }
    });
    laneScroll.addEventListener('wheel', function (e) {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      zoomBy(e.deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP);
    }, { passive: false });

    // ---- the panel
    function proValue(s, key) {
      var hex1 = function (n) { return n.toString(16).toUpperCase(); };
      switch (key) {
        case 'length': return String(s.frames);
        case 'start': return model.noteName(s.pitch);
        case 'slide': return String(s.slide);
        case 'wobble': return String(s.wobble);
        case 'rise': return String(s.attack);
        case 'hiss': return hex2(s.noise) + ' to ' + hex2(s.noiseEnd);
        case 'loud': return hex1(s.volume) + ' to ' + hex1(s.end);
        default: return '';
      }
    }
    var SETTINGS = [
      { key: 'length', shape: 'frames', id: 'sfx.shape.length', min: function () { return 1; }, max: function () { return 250; } },
      { key: 'start', shape: 'pitch', id: 'sfx.shape.start', min: function () { return 24; }, max: function () { return 108; } },
      { key: 'slide', shape: 'slide', id: 'sfx.shape.slide', min: function () { return -48; }, max: function () { return 48; } },
      { key: 'wobble', shape: 'wobble', id: 'sfx.shape.wobble', min: function () { return 0; }, max: function () { return 12; }, more: true },
      { key: 'rise', shape: 'attack', id: 'sfx.shape.rise', min: function () { return 0; }, max: function (s) { return s.frames; }, more: true },
      { key: 'hiss', shape: 'noiseBoth', read: 'noise', id: 'sfx.shape.hiss', min: function () { return 0; }, max: function () { return 31; }, more: true },
      { key: 'loud', shape: 'volume', id: 'sfx.shape.loud', min: function () { return 1; }, max: function () { return 15; } }
    ];
    function drawPanel() {
      var pro = isPro();
      var e = list()[cur];
      panelTitle.textContent = t(pro ? 'sfx.shape-title-pro' : 'sfx.shape-title');
      mutateBtn.lastChild.textContent = t(pro ? 'sfx.mutate' : 'sfx.mutate-simple');
      phoneShape.lastChild.textContent = t(pro ? 'sfx.settings-pro' : 'sfx.shape-open');
      panelNote.textContent = t(pro ? 'sfx.shape-note-pro' : 'sfx.shape-note');
      var s = e ? model.shapeOf(e, clock()) : null;
      [toneSwitch, hissSwitch].forEach(function (b, k) {
        var key = k === 0 ? 'tone' : 'hiss';
        b.querySelector('.sfx-switch-text').textContent = t(k === 0 ? 'sfx.shape.note' : 'sfx.shape.hiss-on');
        var on = !!(s && s[key]);
        b.setAttribute('aria-pressed', String(on));
        b.classList.toggle('sfx-switch-off', !on);
        var onlyOne = s && on && !s[key === 'tone' ? 'hiss' : 'tone'];
        b.disabled = !e;
        b.setAttribute('aria-disabled', String(!e || !!onlyOne));
      });
      ui.clear(rows); ui.clear(moreRows);
      if (more) { more.element.hidden = pro; moreRows.hidden = pro || !more.isOpen(); }
      if (!s) return;
      SETTINGS.forEach(function (st) {
        var cell = h(doc, 'label', { class: 'sfx-row', 'data-setting': st.key, 'data-help': st.id }, []);
        var val = h(doc, 'span', { class: 'sfx-row-value', text: pro ? proValue(s, st.key) : model.valueText(s, st.key) });
        var value = s[st.read || st.shape];
        var input = h(doc, 'input', {
          class: 'sfx-range', type: 'range', min: String(st.min(s)), max: String(st.max(s)), step: '1', value: String(value), 'data-setting': st.key,
          'aria-label': t(st.id), 'data-normal': String(value)
        });
        input.addEventListener('input', function () {
          var copy = JSON.parse(JSON.stringify(s));
          if (st.shape === 'noiseBoth') { var d = Number(input.value) - s.noise; copy.noise = Number(input.value); copy.noiseEnd = Math.max(0, Math.min(31, s.noiseEnd + d)); }
          else copy[st.shape] = Number(input.value);
          val.textContent = pro ? proValue(copy, st.key) : model.valueText(copy, st.key);
        });
        input.addEventListener('change', function () { setShape(st.shape, Number(input.value)); });
        cell.appendChild(h(doc, 'span', { class: 'sfx-row-head' }, [h(doc, 'span', { class: 'sfx-row-label', text: t(st.id) }), val]));
        cell.appendChild(input);
        (st.more && !pro ? moreRows : rows).appendChild(cell);
      });
    }

    // ---- where it can play, room for effects
    function drawRoom() {
      var pro = isPro();
      roomTitle.textContent = t(pro ? 'sfx.room-title-pro' : 'sfx.room-title');
      roomSub.textContent = t(pro ? 'sfx.room-sub-pro' : 'sfx.room-sub');
      roomTitle.setAttribute('data-help', pro ? 'sfx.room-title-pro' : 'sfx.room-title');
      var result = roomCache && roomCache.result;
      ui.clear(roomRows); ui.clear(roomKey);
      if (!result) { roomBytes.textContent = ''; return; }
      roomBytes.textContent = pro ? t('sfx.room-bytes', { runs: result.bytes.runs, packed: result.bytes.packed }) : '';
      var seen = {};
      result.songs.forEach(function (r) {
        var strip = h(doc, 'span', { class: 'sfx-strip-bars', 'aria-hidden': 'true' }, r.bars.map(function (b) {
          return h(doc, 'span', { class: 'sfx-bar-cell' + (b.part === 'free' ? ' sfx-bar-free' : ''), style: b.part === 'free' ? '' : 'background: ' + (PART_COLOUR[b.part] || 'var(--part-1)'), text: pro ? 'ABC'[b.channel] : '' });
        }));
        r.bars.forEach(function (b) { seen[b.part] = true; });
        roomRows.appendChild(h(doc, 'div', { class: 'sfx-room-row' }, [
          h(doc, 'span', { class: 'sfx-room-name', text: r.name }), strip,
          h(doc, 'span', { class: 'sfx-room-line', text: pro ? model.roomPro(r) : model.roomLine(r) }),
          h(doc, 'span', { class: 'sfx-room-short', text: pro ? model.roomPro(r) : model.roomShort(r) })
        ]));
      });
      if (!pro) {
        ['tune', 'chords', 'bass', 'drums'].forEach(function (p) {
          if (seen[p]) roomKey.appendChild(h(doc, 'span', { class: 'sfx-key' }, [h(doc, 'span', { class: 'sfx-key-dot', style: 'background: ' + PART_COLOUR[p] }), h(doc, 'span', { text: t('part.' + p) })]));
        });
        if (seen.free) roomKey.appendChild(h(doc, 'span', { class: 'sfx-key' }, [h(doc, 'span', { class: 'sfx-key-dot sfx-bar-free' }), h(doc, 'span', { text: t('sfx.room.free-key') })]));
      }
    }
    // The room is worked out a moment after the screen shows, once for each version of the project.
    function wantRoom() {
      if (roomTimer || !App.allocator || !App.allocator.effectRoom) return;
      var rev = store.revision();
      if (roomCache && roomCache.revision === rev) return;
      roomTimer = window.setTimeout(function () {
        roomTimer = 0;
        if (!element.isConnected) return;
        try {
          roomCache = { revision: store.revision(), result: model.room(song(), store.state.songOpen | 0) };
        } catch (err) { roomCache = { revision: store.revision(), result: null, error: String(err) }; }
        drawRoom();
      }, 0);
    }

    // ---- drawing everything
    function paintMode() {
      drawBtn.setAttribute('aria-pressed', String(mode === 'draw'));
      typeBtn.setAttribute('aria-pressed', String(mode === 'type'));
      phoneMode.firstChild.setAttribute('aria-pressed', String(mode === 'draw'));
      phoneMode.lastChild.setAttribute('aria-pressed', String(mode === 'type'));
    }
    function paintChannels() {
      [channelBox, phoneChannels].forEach(function (box) {
        Array.prototype.forEach.call(box.children, function (b, c) { b.setAttribute('aria-checked', String(c === channel)); b.classList.toggle('on', c === channel); });
      });
    }

    function draw() {
      placeButtons();
      clampCur();
      var pro = isPro();
      var e = list()[cur];
      element.setAttribute('data-mode', pro ? 'pro' : 'simple');
      drawList();
      kindsRow.hidden = false;
      if (e) {
        nameEl.textContent = e.name;
        var entry = shown[cur];
        metaEl.textContent = pro ? model.metaPro(entry) : model.metaSimple(entry);
      } else { nameEl.textContent = ''; metaEl.textContent = ''; }
      empty.hidden = !!e;
      empty.textContent = e ? '' : t('sfx.add');
      [hearBtn, randomBtn, mutateBtn, phoneHear, drawBtn, typeBtn].forEach(function (b) { b.disabled = !e; });
      onLabel.hidden = !pro; channelBox.hidden = !pro; phoneChannels.hidden = !pro;
      status.textContent = t(pro ? 'sfx.status-pro' : 'sfx.status');
      paintMode(); paintChannels();
      drawLanes();
      drawPanel();
      drawRoom();
      wantRoom();
      stale = false;
    }

    // ---- the item's menu and the choice (interaction.md sections 1 and 2)
    function itemOf(target) {
      var el = target && target.closest ? target.closest('[data-ia-item]') : null;
      return el && listEl.contains(el) ? { el: el, i: Number(el.getAttribute('data-ia-item').slice(1)) } : null;
    }
    function menuOptions(i) {
      if (chosen.indexOf(i) === -1) { anchor = i; setChosen([i]); }
      var n = list().length;
      var first = chosen.length ? chosen[0] : i, last = chosen.length ? chosen[chosen.length - 1] : i;
      return {
        view: 'sfx-list', label: list()[i] ? list()[i].name : '', at: null,
        own: [
          { key: 'sfx.menu.rename', cmd: 'rename', run: function () { renaming = i; draw(); } },
          { key: 'sfx.menu.up', cmd: 'up', run: first > 0 && chosen.length === 1 ? function () { nudgeChosen(-1); } : null },
          { key: 'sfx.menu.down', cmd: 'down', run: last < n - 1 && chosen.length === 1 ? function () { nudgeChosen(1); } : null }
        ],
        play: [{ key: 'sfx.hear', cmd: 'play', run: function () { cur = i; draw(); hear(); } }]
      };
    }
    ia.attachMenus(listEl, {
      view: 'sfx-list', itemAt: itemOf,
      current: function () {
        var c = itemOf(doc.activeElement);
        if (c) return c;
        var el = listEl.querySelector('[data-ia-item="f' + cur + '"]');
        return el ? { el: el, i: cur } : null;
      },
      menu: function (ctx) { return menuOptions(ctx.i); },
      main: function (ctx) { openEffect(ctx.i); return true; }
    });
    ia.register('sfx-list', {
      root: listEl, axis: 'y',
      // The pointer hint over an effect says what the list does today: it cannot be dragged yet.
      itemHint: ['sfx.list-hint'],
      probe: function () {
        var els = listEl.querySelectorAll('[data-ia-item]');
        // A step is one item: from the top of one to the top of the next (the gap between them included).
        var step = els.length > 1 ? els[1].getBoundingClientRect().top - els[0].getBoundingClientRect().top : (els.length ? els[0].getBoundingClientRect().height : 0);
        return { axis: 'y', unit: 1, step: step, chosen: chosen.map(function (i) { return 'f' + i; }),
          // p: the effect's name, so a move that only reorders the list shows.
          items: shown.map(function (x) { var e = list()[x.index]; return { id: 'f' + x.index, t: x.index, p: e ? e.name : '', len: 1 }; }) };
      },
      selectAll: function () { anchor = 0; setChosen(ids()); },
      choose: function (l) { setChosen(l.map(function (id) { return Number(id.slice(1)); })); },
      clear: function () { if (!chosen.length) return false; setChosen([]); return true; },
      copy: function () { return chosen.length ? { kind: 'effects', data: { effects: chosen.map(function (i) { return JSON.parse(JSON.stringify(list()[i])); }) } } : null; },
      paste: function (c) {
        if (!c || c.kind !== 'effects' || !c.data || !c.data.effects || !c.data.effects.length) return false;
        var r = commit(function (s) {
          var did = false, at = null;
          c.data.effects.forEach(function (x) {
            if ((s.effects || []).length >= model.MOST) return;
            s.effects = s.effects || [];
            var copy = JSON.parse(JSON.stringify(x));
            var used = {}; s.effects.forEach(function (y) { used[y.id] = true; });
            var k = s.effects.length + 1; while (used['fx' + k]) k += 1;
            copy.id = 'fx' + k;
            s.effects.push(copy); did = true; at = s.effects.length - 1;
          });
          return { changed: did, index: at };
        }, 'keep');
        if (r && r.changed) { cur = r.index; chosen = [r.index]; draw(); }
        return !!(r && r.changed);
      },
      remove: function () { return removeChosen(); },
      duplicate: function () { return duplicateChosen(); },
      nudge: function (by) { return nudgeChosen(by); },
      openMenu: function () {
        var el = listEl.querySelector('[data-ia-item="f' + cur + '"]');
        if (!el) return false;
        return ia.openItemMenu(el, menuOptions(cur)) || true;
      }
    });
    listEl.addEventListener('keydown', function (e) {
      if (ia.typing(e.target) || e.defaultPrevented) return;
      var ctx = itemOf(e.target);
      var i = ctx ? ctx.i : cur;
      if (e.key === 'Enter' && ctx && e.target === ctx.el) { e.preventDefault(); openEffect(i); }
      else if (e.key === 'F2' && ctx) { e.preventDefault(); e.stopPropagation(); renaming = i; draw(); }
      else if (e.key === ' ' && e.shiftKey && ctx) { e.preventDefault(); cur = i; draw(); hear(); }
      else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); e.stopPropagation(); if (ctx && chosen.indexOf(i) === -1) setChosen([i]); nudgeChosen(e.key === 'ArrowUp' ? -1 : 1); }
      else if (e.key === ' ' && ctx && e.target === ctx.el) { e.preventDefault(); press(i, e); }
    });
    listEl.addEventListener('click', function (e) {
      var ctx = itemOf(e.target);
      if (!ctx || (e.target.closest && e.target.closest('input'))) return;
      press(ctx.i, e);
      hear();
    });
    listEl.addEventListener('dblclick', function (e) {
      var ctx = itemOf(e.target);
      if (!ctx || (e.target.closest && e.target.closest('input'))) return;
      renaming = ctx.i; draw();
    });

    // ---- the screen follows the store
    function update(state, changed) {
      if (!changed || stale || changed.indexOf('song') !== -1 || changed.indexOf('view') !== -1) {
        if (press0) return;
        draw();
      }
    }

    return {
      element: element, update: update, stale: function () { stale = true; },
      // For the tests and the menu: the screen's own commands.
      add: addEffect, kind: useKind, randomise: randomise, mutate: mutate, hear: hear, open: openEffect,
      current: function () { return cur; }, mode: function () { return mode; }
    };
  }

  ui.createSfxScreen = createSfxScreen;
})();
