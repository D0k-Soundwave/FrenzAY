// SPDX-License-Identifier: GPL-3.0-or-later
// The Piano roll display mode in Pro view (NOT-001, NOT-002; board
// desktop-17-split's pane choices; the look of board desktop-67): the pattern on
// screen as notes on a pitch grid, one colour a channel, with the shared cursor
// and playhead. At the default zoom the block fills the pane's width; a column of
// pitch names stays at the left; each note shows its name where it fits. Loaded
// with the Pro grid (the pro group). Simple view has its own piano roll for the
// parts (roll.js).
//
// Notes are written here by the interaction standard through the editing shared
// with the Timeline roll (roll-edit.js): a click on empty space adds a note in the
// cursor's channel (the Channels strip's chip chosen, the virtual channel's
// always there); the rest is the helper's.
//
//   App.ui.proRollNotes(pattern, channels) -> [{ channel, row, length,
//     note }]: each channel's notes, held to the channel's next note or
//     note off, or to the pattern's end
//   App.ui.proRollName(note) -> "C4", "D#4": a pitch's name on the roll
//   App.ui.createProRoll(doc, store, { linked(), zoom: name, onNote(cell,
//     channel) }) -> { element, update(state, changed), stale() }: with a
//     zoom name the roll hands its zoom along the block to the shared layer
//     (interaction.md 1.7), registers its notes with it under that name and
//     its ruler of steps sets the place (1.6)
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var STEP_PX = 14;   // a row's width before the pane is measured [A: the grid's row height]
  var KEYS_W = 72;    // the pitch names' column [P: board desktop-67, the names run from 0 to 72 px]
  var NOTE_PX = 18;   // a semitone's height [P: board desktop-67's rows, 18 px]
  var NOTE_H = 16;    // a note's height inside its row [P: board desktop-67's notes]
  var LOW = 36, HIGH = 84;   // the pitches always shown, C2 to C6 [P: board desktop-67's rows run C6 down past F#2]
  var PART_OF_CHANNEL = [1, 2, 3, 5];
  var NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

  function proRollName(note) { return NAMES[((note % 12) + 12) % 12] + (Math.floor(note / 12) - 1); }

  function proRollNotes(pattern, channels) {
    var out = [];
    (App.core.positionCells(pattern) || []).forEach(function (col, c) {
      if (c >= channels) return;
      var held = null;
      var close = function (at) { if (held && at > held.row) out.push({ channel: c, row: held.row, length: at - held.row, note: held.note }); held = null; };
      for (var r = 0; r < pattern.rows; r++) {
        var cell = col[r];
        if (!cell || cell.note === undefined) continue;
        close(r);
        if (typeof cell.note === 'number') held = { row: r, note: cell.note };
      }
      close(pattern.rows);
    });
    return out;
  }

  // Text measured at its own font, padding included (a mark or a note's name).
  // The font and padding are read once a draw for each kind of label (its
  // class: every note's name, every mark has the same font and padding), and
  // each text measured once a draw: a style read after each note added made
  // the browser work out the whole grid's style again, note by note.
  var measurer = null;
  var measured = {};
  function newMeasures() { measured = {}; }
  function textWidth(el, text) {
    var kind = measured[el.className];
    if (!kind) {
      var cs = el.ownerDocument.defaultView.getComputedStyle(el);
      kind = measured[el.className] = {
        pad: (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0) + (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0),
        font: cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily,
        widths: {}
      };
    }
    if (measurer === null) {
      var canvas = el.ownerDocument.createElement('canvas');
      try { measurer = (canvas.getContext && canvas.getContext('2d')) || false; } catch { measurer = false; }
    }
    if (measurer) {
      if (!Object.prototype.hasOwnProperty.call(kind.widths, text)) {
        measurer.font = kind.font;
        kind.widths[text] = Math.ceil(measurer.measureText(text).width + kind.pad);
      }
      return kind.widths[text];
    }
    el.textContent = text;
    return Math.ceil(el.getBoundingClientRect().width);
  }
  // A virtual note's mark (UIX-027; D0k, 8 December 2026): letter and side when that fits inside the note
  // with 4 px to spare, else the letter alone (the side stays in the note's hover), else no mark; it never draws
  // outside its note. Returns the width it takes.
  function fitMark(el, w, song, channel) {
    var doc = el.ownerDocument;
    var mark = doc.createElement('span');
    mark.className = 'proroll-channel';
    mark.setAttribute('data-ch', '');
    el.appendChild(mark);
    var choices = [ui.channelModel.noteText(song, channel, false), ui.channelModel.noteText(song, channel, true)];
    for (var i = 0; i < choices.length; i++) {
      var mw = textWidth(mark, choices[i]);
      if (mw + 4 <= w) { mark.textContent = choices[i]; return mw; }
    }
    el.removeChild(mark);
    return 0;
  }
  // The note's name at its left where it fits beside the mark (board desktop-67).
  function fitName(el, w, note, taken) {
    var name = el.ownerDocument.createElement('span');
    name.className = 'proroll-name';
    el.insertBefore(name, el.firstChild);
    var text = proRollName(note);
    if (textWidth(name, text) + 4 + (taken ? taken + 4 : 0) <= w) { name.textContent = text; return; }
    el.removeChild(name);
  }

  // The instrument a channel plays most in the pattern on screen, by name (the Channels strip's second word).
  function soundOf(song, pattern, c) {
    var count = {}, best = null;
    var list = c >= 0 ? App.core.positionCells(pattern)[c] : (App.core.virtualList ? App.core.virtualList(pattern) : null);
    (list || []).forEach(function (cell) {
      var named = cell ? App.core.cellInstrument(song, cell) : undefined;
      if (typeof named !== 'number') return;
      count[named] = (count[named] || 0) + 1;
      if (best === null || count[named] > count[best]) best = named;
    });
    var smp = best === null ? null : App.core.instrumentOf(song, best);
    return smp ? (smp.name || '') : '';
  }

  // The columns of a block (a channel's number, or 'virtual').
  function columnsOf(pattern) {
    var out = [];
    for (var c = 0; c < Math.min(4, App.core.positionCells(pattern).length); c++) out.push(c);
    if (App.core.virtualList && App.core.virtualList(pattern)) out.push('virtual');
    return out;
  }

  function createProRoll(doc, store, options) {
    var o = options || {};
    var h = ui.h, t = ui.t;
    var ia = ui.interact;
    var linked = o.linked || function () { return true; };
    var zoom = 1;
    var fitPx = STEP_PX;    // a row's width with the block filling the pane (zoom 1)
    var stepPx = function () { return fitPx * zoom; };
    var grid = h(doc, 'div', { class: 'proroll-grid' });
    var playhead = h(doc, 'div', { class: 'proroll-playhead', hidden: true });
    // The ruler of steps over the roll: a click sets the place (interaction.md 1.6).
    var ruler = h(doc, 'div', { class: 'proroll-ruler', title: t('hint.place') });
    var field = h(doc, 'div', { class: 'proroll-field' }, [grid, playhead]);
    var keys = h(doc, 'div', { class: 'proroll-keys', 'aria-hidden': 'true' });
    var keysCol = h(doc, 'div', { class: 'proroll-keys-col' }, [h(doc, 'div', { class: 'proroll-corner' }), keys]);
    // The drum strip of a block of parts (every-view.md 2.2): one mark per hit, under the roll.
    var drumsEl = h(doc, 'div', { class: 'proroll-drums', hidden: '', 'data-help': 'write.mode.roll' });
    var main = h(doc, 'div', { class: 'proroll-main' }, [ruler, field, drumsEl]);
    var inner = h(doc, 'div', { class: 'proroll-inner' }, [keysCol, main]);
    // The Channels strip (UIX-027, board desktop-67): each channel's letter and side with its sound, the virtual
    // channel always (D0k, 8 December 2026: a first virtual note can be written there), and the song's spread.
    var strip = h(doc, 'div', { class: 'proroll-channels', role: 'group', 'aria-label': t('channel.strip') });
    var element = h(doc, 'div', { class: 'proroll', role: 'region', 'aria-label': t('write.mode.roll'), tabindex: '0', 'data-help': 'write.mode.roll' }, [strip, inner]);
    var made = { pattern: -1, revision: -1, song: null, zoom: 1 };
    // A hand scroll while the song plays pauses Follow (UIX-015).
    ui.onHandScroll(element, function () { ui.pauseFollow(store); });
    var range = { low: LOW, high: HIGH };
    var selectedEl = null;
    // The virtual channel chosen on the strip while the grid has no column for it yet (no virtual notes).
    var virtualPick = false;

    function song() { return store.state.song; }
    function pi() { return store.patternIndex(); }

    // The block across the pane at zoom 1 (Fit, D0k 8 December 2026).
    function measure() {
      var w = element.clientWidth;
      var rows = store.pattern().rows;
      if (w > KEYS_W + 40) fitPx = Math.max(1, (w - KEYS_W - 1) / Math.max(1, rows));
    }

    var ed = ui.rollEdit(doc, store, {
      view: o.zoom || null, menuView: 'pro-roll',
      root: element, focus: element, field: field, grid: grid,
      linked: linked,
      columns: columnsOf,
      target: cursorColumn,
      at: function (e, loose) {
        var b = field.getBoundingClientRect();
        var px = stepPx();
        var rows = store.pattern().rows;
        var x = e.clientX - b.left;
        if (!loose && (x < 0 || x > rows * px || e.clientY < b.top)) return null;
        return {
          row: Math.max(0, Math.min(rows - 1, Math.floor(x / px))),
          exact: x / px,
          note: Math.max(App.core.NOTE_MIN, Math.min(App.core.NOTE_MAX, range.high - Math.floor((e.clientY - b.top) / NOTE_PX)))
        };
      },
      px: function () { return { step: stepPx(), note: NOTE_PX }; },
      place: function (el, row, note, length) {
        var px = stepPx();
        el.style.left = row * px + 'px';
        el.style.top = top(note) + 'px';
        el.style.width = Math.max(2, length * px - 2) + 'px';
      },
      ghost: function (col, row, note, length) {
        var px = stepPx();
        return h(doc, 'div', { class: col === 'virtual' ? 'proroll-virtual' : 'proroll-note', style: 'left:' + row * px + 'px;top:' + top(note) + 'px;width:' + Math.max(2, length * px - 2) + 'px;height:' + NOTE_H + 'px;--part:var(--part-' + (col === 'virtual' ? 4 : PART_OF_CHANNEL[col]) + ')' });
      },
      ghostClass: 'proroll-ghost', endClass: 'proroll-end',
      redraw: function () { update(store.state); },
      hear: function (cell, col, place) { if (o.onNote) o.onNote(cell, col === 'virtual' ? 0 : col, col === 'virtual' ? undefined : place); }
    });
    function top(note) { return (range.high - note) * NOTE_PX + (NOTE_PX - NOTE_H) / 2; }

    function draw(state) {
      var p0 = pi();
      var rev = store.revision();
      measure();
      var px = stepPx();
      if (made.pattern === p0 && made.revision === rev && made.song === state.song && made.px === px && made.position === state.position) return;
      made = { pattern: p0, revision: rev, song: state.song, px: px, position: state.position };
      newMeasures();
      var p = store.pattern();
      var shown = ed.read(state.song, p, p0 + '|' + state.position);
      var room = App.core.virtualRoom && App.core.virtualList && App.core.virtualList(p) ? App.core.virtualRoom(state.song, pi()) : null;
      drawStrip(state.song, p);
      var low = LOW, high = HIGH;
      shown.all.forEach(function (x) { low = Math.min(low, x.n.note - 2); high = Math.max(high, x.n.note + 2); });
      range = { low: low, high: high };
      var span = range.high - range.low + 1;
      grid.textContent = '';
      ruler.textContent = '';
      keys.textContent = '';
      selectedEl = null;
      main.style.width = p.rows * px + 'px';
      field.style.height = span * NOTE_PX + 'px';
      // The pitch names (C4, D#4 ...), each C stronger; a line at every C, a darker row for every sharp, and
      // one line at every beat.
      for (var n = range.high; n >= range.low; n--) {
        var pc = ((n % 12) + 12) % 12;
        keys.appendChild(h(doc, 'div', { class: 'proroll-key' + (pc === 0 ? ' c' : ''), 'data-note': String(n), text: proRollName(n) }));
        if ([1, 3, 6, 8, 10].indexOf(pc) !== -1) grid.appendChild(h(doc, 'div', { class: 'proroll-sharp', style: 'top:' + (range.high - n) * NOTE_PX + 'px;height:' + NOTE_PX + 'px' }));
        if (pc === 0) grid.appendChild(h(doc, 'div', { class: 'proroll-c', style: 'top:' + (range.high - n + 1) * NOTE_PX + 'px' }));
      }
      var rpb = state.song.rowsPerBeat || 4;
      var perBar = App.core.small.stepsPerBar(state.song);
      for (var r = 0; r < p.rows; r += rpb) grid.appendChild(h(doc, 'div', { class: 'proroll-beat' + (r % perBar === 0 ? ' bar' : ''), style: 'left:' + r * px + 'px' }));
      // The ruler: a step each, its bar.beat at each beat.
      for (var step = 0; step < p.rows; step++) {
        ruler.appendChild(h(doc, 'div', {
          class: 'proroll-step' + (step % perBar === 0 ? ' bar' : (step % rpb === 0 ? ' beat' : '')), 'data-row': String(step),
          style: 'left:' + step * px + 'px;width:' + px + 'px',
          text: step % rpb === 0 ? App.core.small.barText(state.song, state.position, step) : ''
        }));
      }
      shown.all.forEach(function (x) {
        var w = Math.max(2, x.n.length * px - 2);
        var el, taken = 0;
        if (x.col === 'virtual') {
          // The virtual channel's notes: dashed, each marked with the channel it lands on (the Timeline's own answer).
          var at = room && room.rows[x.n.row] ? room.rows[x.n.row].lands : null;
          var lands = at === null || at === undefined ? null : ui.channelModel.letter(at);
          el = h(doc, 'div', {
            class: 'proroll-virtual' + (lands ? '' : ' no-room'), 'data-row': String(x.n.row), 'data-note': String(x.n.note), 'data-lands': lands || undefined,
            'data-help': 'tracker.channel-head.virtual',
            title: lands ? ui.channelModel.noteHover(state.song, at) : t('layout.timeline.roll.no-room'),
            style: 'left:' + x.n.row * px + 'px;top:' + top(x.n.note) + 'px;width:' + w + 'px;height:' + NOTE_H + 'px'
          });
          grid.appendChild(el);
          if (lands) taken = fitMark(el, w, state.song, at);
        } else {
          // A block of parts (every-view.md 2.2): each heard piece, named by its part and role; a rest
          // piece, an echo, a counter note, a Thicken layer and a chord's notes drawn as such.
          var pc = x.n.piece;
          el = h(doc, 'div', {
            class: 'proroll-note' + (pc ? ' proroll-piece proroll-' + pc.role + (pc.chord ? ' proroll-chord' : '') : ''), 'data-channel': String(x.col), 'data-row': String(x.n.row), 'data-note': String(x.n.note), 'data-help': 'write.mode.roll',
            'data-part': pc && pc.part ? pc.part : undefined, 'data-role': pc ? pc.role : undefined,
            title: pc ? t('every-view.piece', { part: pc.part, note: proRollName(x.n.note), steps: x.n.length }) : undefined,
            style: 'left:' + x.n.row * px + 'px;top:' + top(x.n.note) + 'px;width:' + w + 'px;height:' + NOTE_H + 'px;--part:var(--part-' + PART_OF_CHANNEL[x.col] + ')'
          });
          grid.appendChild(el);
        }
        fitName(el, w, x.n.note, taken);
        ed.drawn(x, el, w);
      });
      drawTies(shown, px);
      drawDrums(state.song, p, px);
    }

    // A block of parts (every-view.md 2.2): a thin tie line from each rest piece back to the piece of the same
    // written note it continues, across channels where the note hopped.
    function drawTies(shown, px) {
      var list = shown.all.filter(function (x) { return x.n.piece && x.n.piece.key; });
      list.forEach(function (x) {
        if (x.n.piece.role !== 'rest') return;
        var from = null;
        list.forEach(function (y) {
          if (y === x || y.n.piece.key !== x.n.piece.key || y.n.note !== x.n.note || y.n.row + y.n.length > x.n.row) return;
          if (!from || y.n.row + y.n.length > from.n.row + from.n.length) from = y;
        });
        if (!from) return;
        var x1 = (from.n.row + from.n.length) * px - 2, y1 = top(from.n.note) + NOTE_H / 2;
        var x2 = x.n.row * px, y2 = top(x.n.note) + NOTE_H / 2;
        var len = Math.max(1, Math.sqrt((x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1)));
        grid.appendChild(h(doc, 'div', { class: 'proroll-tie', 'aria-hidden': 'true', 'data-row': String(x.n.row), 'data-from': String(from.col), 'data-to': String(x.col),
          style: 'left:' + x1 + 'px;top:' + y1 + 'px;width:' + len + 'px;transform:rotate(' + Math.atan2(y2 - y1, x2 - x1) + 'rad)' }));
      });
    }
    // The drum strip: a mark for each drum hit the plan hears, on the step it starts, each drum named on hover.
    function drawDrums(sg, pattern, px) {
      drumsEl.textContent = '';
      var at = sg.patterns.indexOf(pattern);
      var parts = App.core.blockKind && App.core.partColumns && at >= 0 && App.core.blockKind(sg, at) === 'parts' ? App.core.partColumns.heard(sg, at).pieces : null;
      drumsEl.hidden = !parts;
      if (!parts) return;
      drumsEl.style.width = pattern.rows * px + 'px';
      var hits = pattern.parts && pattern.parts.drums || [];
      parts.forEach(function (q) {
        if (q.role !== 'drum') return;
        var hit = q.source && typeof q.source.index === 'number' ? hits[q.source.index] : null;
        var name = hit && hit.drum ? hit.drum : '';
        drumsEl.appendChild(h(doc, 'div', { class: 'proroll-drum', 'data-row': String(q.row), 'data-drum': name, 'data-channel': String(q.channel), title: t('every-view.drum', { drum: name, channel: ui.channelModel.letter(q.channel) }),
          style: 'left:' + q.row * px + 'px;width:' + Math.max(3, (q.rowEnd - q.row) * px - 2) + 'px' }));
      });
    }

    function drawStrip(sg, pattern) {
      ui.clear(strip);
      strip.appendChild(h(doc, 'span', { class: 'proroll-channels-label', text: t('channel.strip') }));
      var count = Math.min(3, App.core.positionCells(pattern).length);
      for (var c = 0; c < count; c++) {
        strip.appendChild(chipFor(sg, pattern, c, ui.channelModel.text(sg, c), ui.channelModel.hover(sg, c), false));
      }
      strip.appendChild(chipFor(sg, pattern, -1, t('channel.virtual', { letter: ui.channelModel.letter(count) }), t('channel.virtual.hover'), true));
      strip.appendChild(h(doc, 'span', { class: 'grow' }));
      strip.appendChild(h(doc, 'span', { class: 'proroll-spread', 'data-help': 'spread', text: ui.channelModel.spreadText(sg) }));
      markColumn();
    }
    function chipFor(sg, pattern, c, words, hover, virtual) {
      var sound = soundOf(sg, pattern, c);
      return h(doc, 'span', { class: 'proroll-channel-chip' + (virtual ? ' virtual' : ''), 'data-ch': '', 'data-channel': virtual ? 'virtual' : String(c), title: hover, 'data-help': virtual ? 'tracker.channel-head.virtual' : 'tracker.channel-head' }, [
        h(doc, 'span', { class: 'proroll-swatch', 'aria-hidden': 'true', style: '--part:var(--part-' + (virtual ? 4 : PART_OF_CHANNEL[c % 4]) + ')' }),
        h(doc, 'b', { text: words }),
        sound ? h(doc, 'span', { class: 'proroll-channel-sound', text: sound }) : null
      ]);
    }

    // ---- the cursor's column: where a click adds a note. The store's channel is a column of the grid.
    var pickedAt = -1;
    function cursorColumn() {
      var cols = App.core.gridColumns(song());
      var c = store.state.channel;
      if (c >= cols.length) return 'virtual';
      if (virtualPick && c === pickedAt) return 'virtual';
      var ch = cols[c] ? cols[c].channel : 0;
      return ch < Math.min(4, App.core.positionCells(store.pattern()).length) ? ch : 0;
    }
    function markColumn() {
      var col = cursorColumn();
      Array.prototype.forEach.call(strip.querySelectorAll('.proroll-channel-chip'), function (chip) {
        chip.classList.toggle('current', chip.getAttribute('data-channel') === String(col));
      });
    }
    // A click on a channel's chip: new notes go there. Where the grid has no virtual column yet, the roll
    // keeps the choice itself until the cursor moves to another channel.
    strip.addEventListener('click', function (e) {
      var chip = e.target && e.target.closest ? e.target.closest('.proroll-channel-chip') : null;
      if (!chip) return;
      var k = chip.getAttribute('data-channel');
      var col = k === 'virtual' ? 'virtual' : Number(k);
      store.set({ channel: ed.gridIndex(col) });
      virtualPick = col === 'virtual' && cursorColumn() !== 'virtual';
      pickedAt = store.state.channel;
      markColumn();
    });

    function place(state) {
      var hit = null;
      var cols = App.core.gridColumns(state.song);
      var at = cols[state.channel];
      if (virtualPick && state.channel !== pickedAt) virtualPick = false;
      var col = state.channel >= cols.length ? 'virtual' : (at && at.column === 0 ? at.channel : null);
      ed.bars().forEach(function (b) {
        var x = b.x;
        if (x.col === col && x.n.row <= state.row && state.row < x.n.row + x.n.length) hit = b;
      });
      var el = hit ? hit.element : null;
      if (el !== selectedEl) {
        if (selectedEl) selectedEl.classList.remove('selected');
        if (el) el.classList.add('selected');
        selectedEl = el;
      }
      markColumn();
      var playing = state.playRow !== null && state.playPosition === state.position;
      var row = playing ? state.playRow : state.row;
      var px = stepPx();
      playhead.hidden = false;
      playhead.classList.toggle('playing', playing);
      playhead.style.left = row * px + 'px';
      // With Follow on the roll keeps the playing row in view (UIX-015).
      if (playing && state.follow) ui.keepInView(element, KEYS_W + row * px, KEYS_W + (row + 1) * px, true);
    }

    ruler.addEventListener('click', function (event) {
      if (event.button) return;
      var el = event.target && event.target.closest ? event.target.closest('.proroll-step') : null;
      if (el) ia.setPlace(store.state.position, Number(el.getAttribute('data-row')));
    });
    ed.rulerMenus(ruler, '.proroll-step');

    // The roll opens on the block's sounding notes, centred (core.small.rollView), or on the octave in use
    // in an empty block: when the block changes, when another song comes in whose notes the kept place
    // would hide, and the first time it is seen. The strip and the ruler stay over the pitches.
    var openedFor = null, openedSong = null;
    function notesInView() {
      var shown = ed.bars();
      if (!shown.length) return true;
      var lanes = pitchLanes();
      var topNote = range.high - Math.floor(element.scrollTop / NOTE_PX);
      return shown.some(function (b) { return b.x.n.note <= topNote && b.x.n.note > topNote - lanes; });
    }
    function pitchLanes() { return Math.max(1, Math.floor((element.clientHeight - field.offsetTop) / NOTE_PX)); }
    function openOnNotes(state) {
      if (!element.clientHeight) return;
      var key = String(pi());
      var another = openedSong !== null && openedSong !== state.song;
      if (openedFor === key && !(another && !notesInView())) { openedSong = state.song; return; }
      openedFor = key;
      openedSong = state.song;
      var heard = ed.bars().filter(function (b) { var r = b.x.n.piece && b.x.n.piece.role; return r !== 'unheard' && r !== 'shared'; });
      var notes = heard.map(function (b) { return { row: b.x.n.row, note: b.x.n.note }; });
      var oct = typeof state.octave === 'number' ? state.octave : 4;
      var top = App.core.small.rollView(notes, range, pitchLanes(), 12 * (oct + 1) + 6).top;
      element.scrollTop = (range.high - top) * NOTE_PX;
    }

    function update(state) {
      if (!element.isConnected || element.closest('[hidden]')) return;
      draw(state);
      openOnNotes(state);
      place(state);
    }
    // The pane's width decides the steps' width: drawn again when it changes.
    var Observer = doc.defaultView && doc.defaultView.ResizeObserver;
    if (Observer) {
      var seenW = 0;
      new Observer(function () {
        var w = element.clientWidth;
        if (w && openedFor === null) update(store.state);
        if (!w || Math.abs(w - seenW) < 1) return;
        seenW = w;
        update(store.state);
      }).observe(element);
    }

    // Zoom along the block (interaction.md 1.7): the steps widen; the pitch rows stay. Fit is zoom 1.
    if (o.zoom && ia) {
      ia.attachZoom(o.zoom, {
        scroller: element, axis: 'x', min: 0.25, max: 8,
        get: function () { return zoom; },
        set: function (z) { zoom = z; update(store.state); },
        lead: function () { return KEYS_W; },
        fitZoom: function () { return 1; }
      });
    }

    return { element: element, update: update, stale: function () { made.revision = -1; } };
  }

  ui.proRollNotes = proRollNotes;
  ui.proRollName = proRollName;
  ui.createProRoll = createProRoll;
})();
