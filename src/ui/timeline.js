// SPDX-License-Identifier: GPL-3.0-or-later
// The Timeline layout of the Pro Write stage (UIX-026; docs/design/pro-grid.md
// section 9; boards desktop-58, tablet-37, tablet-38): the song left to right
// under a bar ruler with the loop as a bar over it (its ends drag); the
// chip's channels and the virtual channel as tracks with mute and solo; the
// song's blocks as clips that drag along the song and repeat when their edge
// is pulled; below, the chosen block as a piano roll in bars and beats (the
// virtual channel's notes dashed, each naming the channel it lands on) and
// the "3 at once" room strip. The same song, cursor, selection and loop as
// the grid: it reads and changes only the store. On a tablet the roll shows
// one bar, the other a swipe away, and the keyboard waits behind a button.
// Loaded the first time Timeline is chosen (the timeline group).
//
//   App.ui.createTimeline(doc, store, { onNote(cell, gridChannel),
//     playBlock(position), touchDock }) -> { element, cards, keysButton,
//     update(state, changed) }
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // A bar's width on the lanes: the boards' 43 px (desktop-58) and 52 px
  // (tablet-37) [M: measured on the boards, 5 December 2026].
  var BAR_PX = { desktop: 43, tablet: 52, phone: 52 };
  var PART_OF_CHANNEL = [1, 2, 3, 5, 1, 2, 3, 5, 1];
  // The mini notes drawn in a clip: at most this many a clip, so a long
  // block costs no more to draw than a short one [A].
  var MOST_MARKS = 48;
  // The least height of a pitch row in the roll: the key names are 11 px
  // text (--fs-xs), so a row under about 14 px clips them [C: 11 px x 1.2
  // line height = 13.2, rounded up]. A block wider than the roll's height
  // allows scrolls up and down instead of squeezing the rows.
  var LANE_PX = 14;

  function createTimeline(doc, store, options) {
    var o = options || {};
    var h = ui.h, t = ui.t, m = ui.timelineModel;
    var hex = function (n, w) { return ui.tracker.hex(n, w); };

    var ruler = h(doc, 'div', { class: 'timeline-ruler' });
    var loopBar = h(doc, 'div', { class: 'timeline-loop', 'data-help': 'layout.timeline.loop' });
    var lanes = h(doc, 'div', { class: 'timeline-lanes' });
    var playhead = h(doc, 'div', { class: 'timeline-playhead' });
    var heads = h(doc, 'div', { class: 'timeline-heads' });
    var where = h(doc, 'div', { class: 'timeline-where' });
    var scroller = h(doc, 'div', { class: 'timeline-scroll' }, [h(doc, 'div', { class: 'timeline-inner' }, [loopBar, ruler, lanes, playhead])]);
    // The heads stay put on the left; the ruler, loop and lanes scroll
    // sideways together. Each head is as tall as its lane (timeline.css).
    var song = h(doc, 'div', { class: 'timeline-song' }, [
      h(doc, 'div', { class: 'timeline-side' }, [h(doc, 'div', { class: 'timeline-corner' }, [h(doc, 'span', { text: t('layout.timeline.bars') }), ui.interact.chooseSwitch(doc, store)]), heads]),
      scroller
    ]);
    var rollTitle = h(doc, 'div', { class: 'timeline-roll-title' });
    // The beats over the roll are its ruler: a step each, a click sets the place (interaction.md 1.6). They
    // move with the roll when it is zoomed wider than its view (1.7).
    var rollBeatsIn = h(doc, 'div', { class: 'timeline-roll-beats-in', title: t('hint.place') });
    var rollBeats = h(doc, 'div', { class: 'timeline-roll-beats' }, [rollBeatsIn]);
    var rollKeys = h(doc, 'div', { class: 'timeline-roll-keys' });
    var rollGrid = h(doc, 'div', { class: 'timeline-roll-grid', tabindex: '0', 'data-help': 'layout.timeline.roll' });
    var rollHead = h(doc, 'div', { class: 'timeline-roll-head' }, [rollTitle, rollBeats]);
    var rollBody = h(doc, 'div', { class: 'timeline-roll-body' }, [rollKeys, rollGrid]);
    // Notes past the rows in view are marked at that edge with a count; a
    // press scrolls to them. A block with no notes on the track says so.
    var moreAbove = h(doc, 'button', { class: 'timeline-roll-more above', type: 'button', hidden: true, on: { click: function () { toHidden('above'); } } });
    var moreBelow = h(doc, 'button', { class: 'timeline-roll-more below', type: 'button', hidden: true, on: { click: function () { toHidden('below'); } } });
    var rollEmpty = h(doc, 'div', { class: 'timeline-roll-empty', hidden: true });
    var roll = h(doc, 'div', { class: 'timeline-roll', role: 'region', 'aria-label': t('layout.timeline.roll', { name: '', ch: '', sound: '' }) }, [
      rollHead, h(doc, 'div', { class: 'timeline-roll-frame' }, [rollBody, moreAbove, moreBelow, rollEmpty])
    ]);
    var roomMarks = h(doc, 'div', { class: 'timeline-room-marks' });
    var room = h(doc, 'div', { class: 'timeline-room', 'data-help': 'layout.timeline.room' }, [
      h(doc, 'span', { class: 'timeline-room-label', text: t('layout.timeline.room') }),
      h(doc, 'span', { class: 'timeline-room-short', text: t('layout.timeline.room.short') }),
      h(doc, 'div', { class: 'timeline-room-clip' }, [roomMarks])
    ]);
    var roomNote = h(doc, 'div', { class: 'timeline-room-note', text: t('layout.timeline.room.note') });
    var hover = h(doc, 'div', { class: 'timeline-hover', role: 'tooltip', hidden: true });
    var element = h(doc, 'div', { class: 'timeline', role: 'region', 'aria-label': t('layout.timeline.label') }, [where, song, roll, room, roomNote, hover]);

    // ---- the roll's note editing, shared with the Pro roll (roll-edit.js): one track's column (the track
    // chosen, or the virtual channel's), its notes and the virtual channel's in the rows folded as drawn.
    function rollStepPx() { return rollGrid.getBoundingClientRect().width / Math.max(1, view.rollRows); }
    function rollNotePx() { var span = view.range ? view.range.high - view.range.low + 1 : 1; return rollGrid.getBoundingClientRect().height / Math.max(1, span); }
    function notePlace(from, note, length) {
      var span = view.range.high - view.range.low + 1;
      return 'left:' + ((from - view.rollFrom) / view.rollRows * 100) + '%;width:calc(' + (length / view.rollRows * 100) + '% - 3px);top:' + ((view.range.high - note) / span * 100) + '%;height:calc(' + (100 / span) + '% - 2px)';
    }
    function rollColumn() { var real = trackOfState(store.state); return real < 0 ? 'virtual' : real; }
    var ed = ui.rollEdit(doc, store, {
      view: 'timeline-roll', menuView: 'timeline-roll',
      root: roll, focus: rollGrid, field: rollGrid, grid: rollGrid,
      columns: function () { var c = rollColumn(); return c === 'virtual' ? ['virtual'] : [c, 'virtual']; },
      target: rollColumn,
      at: function (e, loose) {
        if (!view.range || !view.rollRows) return null;
        var b = rollGrid.getBoundingClientRect();
        var x = e.clientX - b.left, y = e.clientY - b.top;
        if (!loose && (x < 0 || x >= b.width || y < 0 || y >= b.height)) return null;
        var step = rollStepPx(), lp = rollNotePx();
        return {
          row: Math.max(view.rollFrom, Math.min(view.rollFrom + view.rollRows - 1, view.rollFrom + Math.floor(x / step))),
          exact: view.rollFrom + x / step,
          note: Math.max(App.core.NOTE_MIN, Math.min(App.core.NOTE_MAX, view.range.high - Math.floor(y / lp)))
        };
      },
      px: function () { return { step: rollStepPx(), note: rollNotePx() }; },
      place: function (el, row, note, length) { el.setAttribute('style', notePlace(row, note, length)); },
      ghost: function (col, row, note, length) { return h(doc, 'div', { class: 'timeline-roll-note' + (col === 'virtual' ? ' virtual' : ''), style: notePlace(row, note, length) }); },
      ghostClass: 'timeline-roll-ghost', endClass: 'timeline-roll-end',
      redraw: function () { redraw(); },
      // The cursor goes to the note's row; the roll keeps its track.
      cursor: function (x) { store.set({ row: x.n.row }); },
      hear: function (cell, col, place) { if (o.onNote) o.onNote(cell, ed.gridIndex(col), col === 'virtual' ? undefined : place); },
      // A virtual note where the chip's channels are all sounding has no room: the roll says which sound.
      refuse: function (add) {
        if (add.col !== 'virtual' || !view.room || !view.room.rows[add.row] || !view.room.rows[add.row].blocked) return false;
        var sounding = [];
        view.room.rows[add.row].sounding.forEach(function (on, c) { if (on) sounding.push('ABCDEFGHI'.charAt(c)); });
        store.set({ row: add.row, notice: t('layout.timeline.roll.blocked', { sounding: sounding.join(', ') }) });
        return true;
      },
      // On a tablet the roll shows one bar: a sideways drag on empty space shows the next.
      swipes: function () { return store.state.layoutClass !== 'desktop'; },
      swipe: function (dx) { view.rollBar += dx < 0 ? 1 : -1; drawn.key = null; redraw(); }
    });
    ed.rulerMenus(rollBeatsIn, '.timeline-roll-step');

    var keysOn = false;
    var keysButton = h(doc, 'button', {
      class: 'button timeline-keys', type: 'button', 'aria-pressed': 'false', 'data-help': 'layout.timeline.keys',
      on: { click: function () { setKeys(!keysOn); } }
    }, [h(doc, 'span', { text: t('layout.timeline.keys') })]);
    function setKeys(on) {
      keysOn = on;
      keysButton.setAttribute('aria-pressed', String(on));
      var root = element.closest('#app');
      if (root) root.classList.toggle('timeline-keys-on', on);
      if (on && o.touchDock) o.touchDock.hidden = false;
    }

    // ---- the inspector's cards (board desktop-58)
    function cardRow(label) {
      var value = h(doc, 'span', { class: 'timeline-card-value' });
      return { el: h(doc, 'div', { class: 'timeline-card-row' }, [h(doc, 'span', { class: 'timeline-card-label', text: label }), value]), value: value };
    }
    var cardBlockTitle = h(doc, 'h3', { class: 'timeline-card-title' });
    var cTrack = cardRow(t('layout.timeline.card.track'));
    var cStarts = cardRow(t('layout.timeline.card.starts'));
    var cLength = cardRow(t('layout.timeline.card.length'));
    var cPlays = cardRow(t('layout.timeline.card.plays'));
    var cBar = cardRow(t('layout.timeline.card.bar-beat'));
    var cPos = cardRow(t('layout.timeline.card.position'));
    var cTempo = cardRow(t('layout.timeline.card.tempo'));
    var cSpeed = cardRow(t('layout.timeline.card.speed'));
    var cRoom = h(doc, 'p', { class: 'timeline-card-text' });
    var cards = h(doc, 'div', { class: 'timeline-cards' }, [
      h(doc, 'section', { class: 'card timeline-card' }, [cardBlockTitle, cTrack.el, cStarts.el, cLength.el, cPlays.el]),
      h(doc, 'section', { class: 'card timeline-card' }, [h(doc, 'h3', { class: 'timeline-card-head', text: t('layout.timeline.card.where') }), cBar.el, cPos.el, cTempo.el, cSpeed.el,
        h(doc, 'p', { class: 'timeline-card-text', text: t('layout.timeline.card.both') })]),
      h(doc, 'section', { class: 'card timeline-card timeline-card-room' }, [h(doc, 'h3', { class: 'timeline-card-head', text: t('layout.timeline.card.room') }), cRoom])
    ]);

    // ---- what is drawn
    var drawn = { key: null };
    var view = { rowPx: 1, tracks: [], clips: [], room: null, notes: [], range: null, rollFrom: 0, rollRows: 0, rollBar: 0, lanePx: LANE_PX };
    var clipEls = [];

    function sizeClass(state) { return state.layoutClass === 'desktop' ? 'desktop' : (state.layoutClass || 'desktop'); }
    function trackOfState(state) {
      var song = state.song;
      var real = m.trackOfGrid(song, state.channel);
      return real;
    }
    function sideOf(song, c) {
      var sides = App.core.channelSides ? App.core.channelSides(song) : [];
      return sides[c] ? t('grid.side.' + sides[c]) : '';
    }
    // The instrument a channel plays most, over the whole song.
    function soundOf(song, c) {
      var count = {};
      var best = null;
      song.positions.forEach(function (pi) {
        var p = song.patterns[pi];
        var list = c >= 0 ? App.core.positionCells(p)[c] : App.core.songChips.cellsAt(p, App.core.songChips.VIRTUAL);
        (list || []).forEach(function (cell) {
          var named = cell ? App.core.cellInstrument(song, cell) : undefined;
          if (typeof named !== 'number') return;
          count[named] = (count[named] || 0) + 1;
          if (best === null || count[named] > count[best]) best = named;
        });
      });
      var s = best === null ? null : App.core.instrumentOf(song, best);
      return s ? (s.name || '') : '';
    }

    function drawSong(state) {
      var song = state.song;
      var perBar = m.perBar(song);
      var rowPx = BAR_PX[sizeClass(state)] / perBar * zoom;
      view.rowPx = rowPx;
      var total = m.totalRows(song);
      var bars = Math.ceil(total / perBar);
      var width = Math.max(1, total * rowPx);
      scroller.firstChild.style.width = width + 'px';
      // the ruler
      ui.clear(ruler);
      for (var b = 0; b < bars; b++) {
        ruler.appendChild(h(doc, 'span', { class: 'timeline-bar-number', style: 'left:' + (b * perBar * rowPx) + 'px', text: String(b + 1) }));
      }
      // tracks and clips
      var order = state.proLayout === 'classic' ? 'chip' : state.gridOrder;
      view.tracks = m.tracks(song, order);
      view.clips = m.clips(song);
      // A track whose clip had the focus gets it back on its stop once redrawn (a key's edit redraws).
      var had = focusedClip();
      refocus = had ? had.track.letter : null;
      ui.clear(lanes);
      ui.clear(heads);
      clipEls = [];
      view.tracks.forEach(function (tr, ti) {
        var lane = h(doc, 'div', { class: 'timeline-lane', 'data-track': tr.letter });
        view.clips.forEach(function (clip) {
          var has = tr.virtual ? clip.virtual : clip.notes[tr.channel];
          if (!has) return;
          var el = clipEl(song, tr, clip, rowPx);
          // The first track's clips stand for their blocks in the rule-by-view table.
          if (ti === 0) el.setAttribute('data-ia-item', 'b' + clip.block);
          lane.appendChild(el);
          clipEls.push({ el: el, track: tr, clip: clip });
        });
        lanes.appendChild(lane);
        heads.appendChild(trackHead(song, tr, state));
      });
      drawLoop(song);
      rove();
    }

    // ---- the roving Tab stops (interaction.md 1.14): one a track, the clip of the chosen block
    // (or of the block where the song is) where the track has it, else its first clip. Page Up and
    // Page Down go to the track's previous and next clip, as the Simple roll's notes; the arrows
    // stay the shared layer's (1.4: they move what is chosen).
    var refocus = null;   // the track letter whose stop takes the focus after a redraw
    function focusedClip() {
      var act = doc.activeElement;
      if (!act || !act.classList || !act.classList.contains('timeline-clip')) return null;
      var found = null;
      clipEls.forEach(function (c) { if (c.el === act) found = c; });
      return found;
    }
    function trackClips(letter) { return clipEls.filter(function (c) { return c.track.letter === letter; }); }
    function rove() {
      var blocks = pickedBlocks();
      var focused = focusedClip();
      var want = refocus;
      refocus = null;
      view.tracks.forEach(function (tr) {
        var list = trackClips(tr.letter);
        if (!list.length) return;
        var here = focused && focused.track.letter === tr.letter ? focused : null;
        var stop = here && blocks.indexOf(here.clip.block) !== -1 ? here : null;
        list.forEach(function (c) { if (!stop && blocks.indexOf(c.clip.block) !== -1) stop = c; });
        if (!stop) stop = here || list[0];
        list.forEach(function (c) { c.el.setAttribute('tabindex', c === stop ? '0' : '-1'); });
        if ((here && here !== stop) || (!focused && want === tr.letter)) stop.el.focus();
      });
    }
    lanes.addEventListener('keydown', function (e) {
      if (e.key !== 'PageUp' && e.key !== 'PageDown') return;
      if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
      var at = focusedClip();
      if (!at) return;
      e.preventDefault();
      e.stopPropagation();
      var list = trackClips(at.track.letter);
      var to = list[list.indexOf(at) + (e.key === 'PageDown' ? 1 : -1)];
      if (!to) return;
      // The clip reached is chosen alone, as a click chooses it.
      picked = null;
      to.el.focus();
      choose(to.clip, to.track, 'key', to.el);
      drawChosen(store.state);
    });

    function clipEl(song, tr, clip, rowPx) {
      var p = song.patterns[clip.pattern];
      var list = tr.virtual ? App.core.songChips.cellsAt(p, App.core.songChips.VIRTUAL) : App.core.positionCells(p)[tr.channel];
      var marks = h(doc, 'span', { class: 'timeline-clip-marks' });
      var notes = [];
      (list || []).forEach(function (cell, r) { if (cell && typeof cell.note === 'number') notes.push({ r: r, n: cell.note }); });
      var low = 127, high = 0;
      notes.forEach(function (x) { low = Math.min(low, x.n); high = Math.max(high, x.n); });
      var step = Math.max(1, Math.ceil(notes.length / MOST_MARKS));
      var blockRows = p.rows;
      for (var rep = 0; rep < clip.count; rep++) {
        for (var i = 0; i < notes.length; i += step) {
          var x = notes[i];
          var height = high > low ? 30 + 70 * (x.n - low) / (high - low) : 60;
          marks.appendChild(h(doc, 'i', { style: 'left:' + ((rep * blockRows + x.r) / clip.rows * 100) + '%;height:' + height.toFixed(0) + '%' }));
        }
      }
      var name = clip.name;
      var el = h(doc, 'div', {
        // Each track's clips are one roving Tab stop (interaction.md 1.14; rove() below).
        class: 'timeline-clip' + (tr.virtual ? ' virtual' : ''), role: 'button', tabindex: '-1', 'aria-haspopup': 'menu',
        'data-block': String(clip.block), 'data-track': tr.letter,
        'aria-label': t('layout.timeline.clip', { name: name, ch: tr.letter }),
        style: 'left:' + (clip.from * rowPx) + 'px;width:' + Math.max(4, clip.rows * rowPx - 3) + 'px;--part:var(--part-' + (tr.virtual ? 4 : PART_OF_CHANNEL[tr.channel % 9]) + ')'
      }, [
        h(doc, 'span', { class: 'timeline-clip-name', text: name + (clip.count > 1 ? ' ' + t('layout.timeline.clip.plays', { n: clip.count }) : '') }),
        marks,
        h(doc, 'span', { class: 'timeline-clip-edge', 'aria-label': t('layout.timeline.clip.edge', { name: name }), title: t('layout.timeline.clip.edge', { name: name }) })
      ]);
      // Repeats after the first are marked where each starts.
      for (var k = 1; k < clip.count; k++) el.appendChild(h(doc, 'span', { class: 'timeline-clip-repeat', style: 'left:' + (k / clip.count * 100) + '%' }));
      return el;
    }

    function listenButton(kind, tr, state) {
      var pressed;
      if (tr.virtual) pressed = state.virtualListening === kind;
      else pressed = !!(state.listening && state.listening[kind] && state.listening[kind][tr.channel]);
      var label = t('layout.timeline.' + kind, { ch: tr.letter });
      return h(doc, 'button', {
        class: 'icon-button timeline-listen', type: 'button', 'data-act': kind, 'aria-pressed': String(pressed), 'aria-label': label, title: label,
        'data-help': 'layout.timeline.' + kind,
        on: { click: function (e) { e.stopPropagation(); toggleListen(kind, tr); } }
      }, [ui.icon(doc, kind, 14)]);
    }
    function toggleListen(kind, tr) {
      var s = store.state;
      if (tr.virtual) { store.set({ virtualListening: s.virtualListening === kind ? 'none' : kind }); return; }
      store.set({ listening: ui.mixerModel.toggleListening(s.listening, kind, tr.channel) });
    }
    function trackHead(song, tr, state) {
      var name = tr.virtual ? t('layout.timeline.track', { ch: tr.letter, side: t('layout.timeline.track.virtual') })
        : t('layout.timeline.track', { ch: tr.letter, side: sideOf(song, tr.channel) });
      return h(doc, 'div', {
        class: 'timeline-track' + (tr.virtual ? ' virtual' : ''), 'data-track': tr.letter,
        // A track is a channel of the chip: the channel head's card, with its three names.
        'data-help': tr.virtual ? 'tracker.channel-head.virtual' : 'tracker.channel-head',
        style: '--part:var(--part-' + (tr.virtual ? 4 : PART_OF_CHANNEL[tr.channel % 9]) + ')'
      }, [
        h(doc, 'div', { class: 'timeline-track-text' }, [
          h(doc, 'span', { class: 'timeline-track-name', 'data-ch': '', title: tr.virtual ? t('channel.virtual.hover') : ui.channelModel.hover(song, tr.channel) }, [h(doc, 'span', { class: 'timeline-track-letter', text: tr.letter }), h(doc, 'span', { text: name.slice(tr.letter.length) })]),
          h(doc, 'span', { class: 'timeline-track-sound', text: soundOf(song, tr.virtual ? -1 : tr.channel) })
        ]),
        listenButton('mute', tr, state),
        listenButton('solo', tr, state)
      ]);
    }

    function drawLoop(song) {
      var span = m.loopSpan(song);
      var perBar = m.perBar(song);
      var from = Math.floor(span.from / perBar) + 1;
      var to = Math.max(from, Math.ceil(span.to / perBar));
      ui.clear(loopBar);
      loopBar.style.left = (span.from * view.rowPx) + 'px';
      loopBar.style.width = Math.max(6, (span.to - span.from) * view.rowPx) + 'px';
      loopBar.appendChild(h(doc, 'span', { class: 'timeline-loop-start', title: t('layout.timeline.loop.start'), 'aria-label': t('layout.timeline.loop.start') }));
      loopBar.appendChild(h(doc, 'span', { class: 'timeline-loop-text', text: t('layout.timeline.loop', { from: from, to: to }) }));
      loopBar.appendChild(h(doc, 'span', { class: 'timeline-loop-end', title: t('layout.timeline.loop.end'), 'aria-label': t('layout.timeline.loop.end') }));
    }

    // ---- the piano roll and the room strip
    function drawRoll(state) {
      var song = state.song;
      var pi = song.positions[state.position];
      var p = song.patterns[pi];
      var real = trackOfState(state);
      var tr = null;
      view.tracks.forEach(function (x) { if (real < 0 ? x.virtual : x.channel === real) tr = x; });
      view.room = App.core.virtualRoom ? App.core.virtualRoom(song, pi) : null;
      var shownNotes = ed.read(song, p, pi + '|' + state.position + '|' + real);
      view.notes = shownNotes.all.map(function (x) {
        var lands = null;
        if (x.col === 'virtual') { var rr0 = view.room && view.room.rows[x.n.row]; lands = rr0 && rr0.lands !== null && rr0.lands !== undefined ? 'ABCDEFGHI'.charAt(rr0.lands) : null; }
        return { x: x, row: x.n.row, length: x.n.length, note: x.n.note, virtual: x.col === 'virtual', lands: lands };
      });
      view.range = m.pitchRange(view.notes);
      var perBar = m.perBar(song);
      var oneBar = state.layoutClass !== 'desktop';
      var barsIn = Math.max(1, Math.ceil(p.rows / perBar));
      view.rollBar = Math.max(0, Math.min(barsIn - 1, view.rollBar));
      view.rollFrom = oneBar ? view.rollBar * perBar : 0;
      view.rollRows = oneBar ? Math.min(perBar, p.rows - view.rollFrom) : p.rows;
      var firstBar = m.barBeat(song, state.position, 0).bar;
      rollTitle.textContent = t('layout.timeline.roll', { name: (p.name || ui.songModel.blockName(song, { pattern: pi, start: state.position, count: 1 })) + ' · ' + t('write.pattern', { pattern: hex(pi, 2) }), ch: tr ? tr.letter : '', sound: tr ? soundOf(song, tr.virtual ? -1 : tr.channel) : '' });
      if (oneBar) rollTitle.appendChild(h(doc, 'span', { class: 'timeline-roll-which', text: t('layout.timeline.roll.bar', { bar: firstBar + view.rollBar, last: firstBar + barsIn - 1 }) }));
      // beats
      ui.clear(rollBeatsIn);
      var rpb = m.rowsPerBeat(song);
      for (var sr = 0; sr < view.rollRows; sr++) {
        rollBeatsIn.appendChild(h(doc, 'span', { class: 'timeline-roll-step', 'data-row': String(view.rollFrom + sr), style: 'left:' + (sr / view.rollRows * 100) + '%;width:' + (100 / view.rollRows) + '%' }));
      }
      for (var r = view.rollFrom; r < view.rollFrom + view.rollRows; r += rpb) {
        rollBeatsIn.appendChild(h(doc, 'span', { class: 'timeline-roll-beat', style: 'left:' + ((r - view.rollFrom) / view.rollRows * 100) + '%', text: m.barText(song, state.position, r) }));
      }
      // pitch names and rows
      ui.clear(rollKeys);
      ui.clear(rollGrid);
      var span = view.range.high - view.range.low + 1;
      // Rows at least LANE_PX tall: taller than the roll, it scrolls.
      var boxH = rollBody.clientHeight;
      // Not measured yet (the roll not shown): drawn tall, so its first measure changes nothing drawn.
      var tall = !(boxH > 0 && span * LANE_PX <= boxH);
      view.tall = tall;
      view.lanePx = tall ? LANE_PX : boxH / span;
      rollKeys.style.height = rollGrid.style.height = tall ? (span * LANE_PX) + 'px' : '';
      rollBody.classList.toggle('tall', tall);
      widenRoll();
      var empty = !view.notes.length;
      rollEmpty.hidden = !empty;
      rollEmpty.textContent = empty ? t('timeline.roll.empty', { track: tr ? trackName(song, tr) : '' }) : '';
      for (var n = view.range.high; n >= view.range.low; n--) {
        var black = [1, 3, 6, 8, 10].indexOf(n % 12) !== -1;
        rollKeys.appendChild(h(doc, 'span', { class: 'timeline-roll-key' + (black ? ' black' : ''), text: black ? '' : ui.tracker.noteName(n) }));
        rollGrid.appendChild(h(doc, 'div', { class: 'timeline-roll-lane' + (black ? ' black' : ''), style: 'top:' + ((view.range.high - n) / span * 100) + '%;height:' + (100 / span) + '%' }));
      }
      for (var br = 0; br < view.rollRows; br += rpb) {
        var lineRow = view.rollFrom + br;
        rollGrid.appendChild(h(doc, 'div', { class: 'timeline-roll-line' + (lineRow % perBar === 0 ? ' bar' : ''), style: 'left:' + (br / view.rollRows * 100) + '%' }));
      }
      view.notes.forEach(function (x) {
        var end = x.row + x.length;
        if (end <= view.rollFrom || x.row >= view.rollFrom + view.rollRows) return;
        var from = Math.max(x.row, view.rollFrom), to = Math.min(end, view.rollFrom + view.rollRows);
        var landed = x.virtual && x.lands ? (x.lands.charCodeAt(0) - 65) : -1;
        var title = x.virtual ? (x.lands ? ui.channelModel.noteHover(song, landed) : t('layout.timeline.roll.no-room')) : ui.tracker.noteName(x.note);
        var noteEl = h(doc, 'div', {
          class: 'timeline-roll-note' + (x.virtual ? ' virtual' : '') + (x.virtual && !x.lands ? ' no-room' : ''),
          'data-row': String(x.row), 'data-note': String(x.note), 'data-lands': x.lands || undefined, title: title,
          style: notePlace(from, x.note, to - from)
        }, x.virtual && x.lands ? [h(doc, 'span', { 'data-ch': '', text: x.lands })] : []);
        rollGrid.appendChild(noteEl);
        ed.drawn(x.x, noteEl, (to - from) * rollStepPx() - 3);
      });
      rollGrid.appendChild(rollHeadLine);
      // the room strip, under the same rows
      ui.clear(roomMarks);
      var strip = view.room ? m.roomStrip(song, view.room) : [];
      var full = 0;
      strip.forEach(function (s) { if (s.full) full++; });
      for (var rr = view.rollFrom; rr < view.rollFrom + view.rollRows; rr++) {
        var s = strip[rr] || { used: 0, full: false };
        var mark = h(doc, 'span', { class: 'timeline-room-mark' + (s.full ? ' full' : ''), 'data-used': String(s.used), title: t('layout.timeline.room.mark', { row: hex(rr, 2), used: s.used }) });
        for (var k = 0; k < 3; k++) mark.appendChild(h(doc, 'i', { class: k < s.used ? 'on' : '' }));
        roomMarks.appendChild(mark);
      }
      cRoom.textContent = t('layout.timeline.card.room.body', { full: full, rows: p.rows });
      markHidden();
    }

    // The pitches in view now { top, bottom }, as whole rows shown.
    function pitchesInView() {
      var st = rollBody.scrollTop, ch = rollBody.clientHeight, lp = view.lanePx, high = view.range.high;
      return { top: Math.ceil(high + 1 - (st + 2) / lp) - 1, bottom: Math.floor(high - (st + ch - 2) / lp) + 1 };
    }
    // Opens on the block's notes (rollView), then marks what is past the edges.
    function openOnNotes() {
      if (!view.range) return;
      var lanes = Math.max(1, Math.floor(rollBody.clientHeight / view.lanePx));
      var top = m.rollView(inSteps(), view.range, lanes, octaveMid()).top;
      rollBody.scrollTop = Math.round((view.range.high - top) * view.lanePx);
      markHidden();
    }
    // A block with no notes opens on the octave in use (the middle of its twelve rows).
    function octaveMid() { var o = store.state.octave; return 12 * ((typeof o === 'number' ? o : 4) + 1) + 6; }
    function inSteps() {
      return view.notes.filter(function (x) { return x.row + x.length > view.rollFrom && x.row < view.rollFrom + view.rollRows; });
    }
    function markHidden() {
      if (!view.range) return;
      var hidden = view.notes.length && rollBody.clientHeight > 0 ? m.outOfView(view.notes, pitchesInView(), view.rollFrom, view.rollRows) : { above: 0, below: 0 };
      [[moreAbove, 'above', hidden.above], [moreBelow, 'below', hidden.below]].forEach(function (x) {
        x[0].hidden = !x[2];
        x[0].setAttribute('data-count', String(x[2]));
        if (!x[2]) return;
        x[0].textContent = t('timeline.roll.' + x[1], { n: x[2] });
        ui.setTip(x[0], t('timeline.roll.' + x[1] + '.title', { n: x[2] }));
        x[0].setAttribute('aria-label', ui.tipOf(x[0]));
      });
    }
    // Scrolls to the nearest notes past that edge.
    function toHidden(which) {
      var shown = pitchesInView();
      var lp = view.lanePx, high = view.range.high;
      var past = inSteps().filter(function (x) { return which === 'above' ? x.note > shown.top : x.note < shown.bottom; });
      if (!past.length) return;
      var lanes = Math.max(1, Math.floor(rollBody.clientHeight / lp));
      var top;
      if (which === 'above') {
        var highest = Math.max.apply(null, past.map(function (x) { return x.note; }));
        top = highest + 1;
      } else {
        var lowest = Math.min.apply(null, past.map(function (x) { return x.note; }));
        top = lowest + lanes - 2;
      }
      top = Math.max(view.range.low + lanes - 1, Math.min(high, top));
      rollBody.scrollTop = Math.round((high - top) * lp);
      markHidden();
    }
    rollBody.addEventListener('scroll', function () { markHidden(); placeAlong(); }, { passive: true });

    // ---- the roll's zoom along its block (interaction.md 1.7): the grid widens past the view and
    // scrolls sideways, the pitch names staying at the left; the beats and the room strip go with it.
    var rollZoom = 1;
    function rollAvail() { return Math.max(1, rollBody.clientWidth - rollKeys.offsetWidth); }
    function widenRoll() {
      var wide = rollZoom !== 1;
      var w = wide ? Math.round(rollAvail() * rollZoom) + 'px' : '';
      [rollGrid, rollBeatsIn, roomMarks].forEach(function (el) { el.style.width = w; el.style.flex = wide ? 'none' : ''; });
      if (!wide) rollBody.scrollLeft = 0;
      placeAlong();
    }
    function placeAlong() {
      var x = rollBody.scrollLeft ? 'translateX(' + (-rollBody.scrollLeft) + 'px)' : '';
      rollBeatsIn.style.transform = x;
      roomMarks.style.transform = x;
    }
    rollBeatsIn.addEventListener('click', function (e) {
      if (e.button) return;
      var el = e.target && e.target.closest ? e.target.closest('.timeline-roll-step') : null;
      if (el) ui.interact.setPlace(store.state.position, Number(el.getAttribute('data-row')));
    });
    ui.interact.attachZoom('timeline-roll', {
      scroller: rollBody, axis: 'x', min: 1, max: 8,
      get: function () { return rollZoom; },
      set: function (z) { rollZoom = Math.abs(z - 1) < 1e-3 ? 1 : z; widenRoll(); },
      // The pitch names do not widen.
      lead: function () { return rollKeys.offsetWidth; },
      // The whole block (one bar at a time on a tablet) is the roll at 1.
      fitZoom: function () { return 1; }
    });
    // On a desktop in the roll's
    // head; on a tablet in the row of where the song is, which has the room.
    var rollZoomTools = ui.interact.zoomTools(doc, 'timeline-roll', { cls: 'timeline-roll-zoom' });
    rollHead.appendChild(rollZoomTools);
    // The roll's height decides its rows: drawn again when it changes.
    var bodyH = 0;
    var Observer = doc.defaultView && doc.defaultView.ResizeObserver;
    if (Observer) {
      new Observer(function () {
        var now = rollBody.clientHeight;
        if (!now || Math.abs(now - bodyH) < 1) return;
        var first = !bodyH;
        bodyH = now;
        var st = store.state;
        if (st.view !== 'pro' || st.proLayout !== 'timeline' || !view.range) return;
        // The rows are drawn again only when their height changes with the roll's (a roll taller than every
        // row): otherwise the notes stay the same elements, so a tap or a test holding one is not cut off.
        var span = view.range.high - view.range.low + 1;
        if (!(view.tall && span * LANE_PX > now)) { drawRoll(st); drawWhere(st); }
        if (first) openOnNotes(); else markHidden();
      }).observe(rollBody);
    }
    function trackName(song, tr) {
      return tr.virtual ? t('layout.timeline.track', { ch: tr.letter, side: t('layout.timeline.track.virtual') }) : t('layout.timeline.track', { ch: tr.letter, side: sideOf(song, tr.channel) });
    }
    var rollHeadLine = h(doc, 'div', { class: 'timeline-roll-playhead' });

    function drawChosen(state) {
      var song = state.song;
      var block = ui.songModel.blockAt(song, state.position);
      var real = trackOfState(state);
      clipEls.forEach(function (c) {
        var on = c.clip.block === block && (real < 0 ? c.track.virtual : c.track.channel === real);
        c.el.classList.toggle('chosen', on);
        c.el.classList.toggle('ia-chosen', !!picked && picked.indexOf(c.clip.block) !== -1);
      });
      rove();
      var clip = view.clips[block];
      if (!clip) return;
      var perBar = m.perBar(song);
      var tr = null;
      view.tracks.forEach(function (x) { if (real < 0 ? x.virtual : x.channel === real) tr = x; });
      cardBlockTitle.textContent = t('layout.timeline.card.block', { name: clip.name });
      cTrack.value.textContent = tr ? (tr.virtual ? t('layout.timeline.track', { ch: tr.letter, side: t('layout.timeline.track.virtual') }) : t('layout.timeline.track', { ch: tr.letter, side: sideOf(song, tr.channel) })) : '';
      cStarts.value.textContent = t('layout.timeline.card.starts.value', { bar: Math.floor(m.rowsBefore(song, state.position) / perBar) + 1 });
      var rows = song.patterns[clip.pattern].rows;
      cLength.value.textContent = t('layout.timeline.card.length.value', { bars: +(rows / perBar).toFixed(2), rows: rows });
      var plays = song.positions.filter(function (x) { return x === clip.pattern; }).length;
      cPlays.value.textContent = t('layout.timeline.card.plays.value', { n: plays });
    }

    function drawWhere(state) {
      var song = state.song;
      var playing = state.playRow !== null;
      var position = playing ? state.playPosition : state.position;
      var row = playing ? state.playRow : state.row;
      var bar = m.barText(song, position, row);
      var pos = t('transport.position.value', { pos: hex(position, 2), pattern: hex(song.positions[position], 2), row: hex(row, 2) });
      var bpm = ui.tracker.tempoText(song, App.core.songPace(song), ui.tracker.tempo(song));
      ui.clear(where);
      where.appendChild(h(doc, 'span', { class: 'timeline-where-label', text: t('layout.timeline.bars').replace(/s$/, '') }));
      where.appendChild(h(doc, 'span', { class: 'timeline-where-bar', text: bar }));
      where.appendChild(h(doc, 'span', { class: 'timeline-where-pos', text: pos }));
      where.appendChild(h(doc, 'span', { class: 'timeline-where-bpm', text: bpm }));
      where.appendChild(h(doc, 'span', { class: 'timeline-where-speed', text: t('layout.timeline.speed', { speed: song.speed }) }));
      where.appendChild(h(doc, 'span', { class: 'grow' }));
      if (state.layoutClass === 'desktop') { if (rollZoomTools.parentNode !== rollHead) rollHead.appendChild(rollZoomTools); } else where.appendChild(rollZoomTools);
      where.appendChild(h(doc, 'span', { class: 'timeline-where-spread', 'data-help': 'spread', text: ui.channelModel.spreadText(song) }));
      cBar.value.textContent = bar;
      cPos.value.textContent = pos;
      cTempo.value.textContent = bpm;
      cSpeed.value.textContent = t('layout.timeline.card.speed.value', { speed: song.speed });
      // the playheads
      var songRow = m.rowsBefore(song, position) + row;
      playhead.style.left = (songRow * view.rowPx) + 'px';
      playhead.setAttribute('data-song-row', String(songRow));
      playhead.classList.toggle('playing', playing);
      var inBlock = position === state.position;
      rollHeadLine.hidden = !inBlock || row < view.rollFrom || row >= view.rollFrom + view.rollRows;
      rollHeadLine.setAttribute('data-song-row', String(m.rowsBefore(song, state.position) + row));
      if (view.rollRows) rollHeadLine.style.left = ((row - view.rollFrom) / view.rollRows * 100) + '%';
      // With Follow on, the tracks keep the playhead in view (UIX-015).
      if (playing && state.follow) ui.keepInView(scroller, songRow * view.rowPx, songRow * view.rowPx + 2, true);
    }
    // A hand scroll while the song plays pauses Follow (UIX-015).
    ui.onHandScroll(scroller, function () { ui.pauseFollow(store); });
    ui.onHandScroll(rollBody, function () { ui.pauseFollow(store); });

    // ---- pointer work: clips, their edges, the loop's ends, the roll
    var drag = null;
    lanes.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      var el = e.target.closest ? e.target.closest('.timeline-clip') : null;
      if (!el) return;
      var found = null;
      clipEls.forEach(function (c) { if (c.el === el) found = c; });
      if (!found) return;
      var edge = !!e.target.closest('.timeline-clip-edge');
      drag = { kind: edge ? 'edge' : 'clip', clip: found.clip, track: found.track, x: e.clientX, y: e.clientY, moved: false, el: el, pointer: e.pointerType };
      // A finger resting on a clip for Android's long-press time [P: ViewConfiguration.DEFAULT_LONG_PRESS_TIMEOUT,
      // 500 ms] opens the clip's menu; moving past the allowance (ui.TOUCH_SLOP) drags instead.
      if (e.pointerType === 'touch' && !edge) {
        var held = drag;
        held.timer = window.setTimeout(function () {
          held.timer = null;
          if (drag !== held || held.moved || !el.isConnected) return;
          drag = null;
          hideHover();
          openClipMenu(held.clip, el);
        }, 500);
      }
      try { el.setPointerCapture(e.pointerId); } catch { /* not captured: moves still arrive on the lanes */ }
      e.preventDefault();
    });
    function pointerMove(e) {
      if (!drag) return;
      var dx = e.clientX - drag.x;
      if (!drag.moved && Math.hypot(dx, e.clientY - drag.y) <= ui.TOUCH_SLOP) return;
      drag.moved = true;
      if (drag.timer) { window.clearTimeout(drag.timer); drag.timer = null; }
      hideHover();
      if (drag.kind === 'clip' && !drag.session) {
        var mine = drag;
        drag.session = ui.interact.beginDrag({ kind: 'move', copies: true, cancel: function () {
          if (mine.el) { mine.el.classList.remove('dragging'); mine.el.style.transform = ''; }
          if (drag === mine) drag = null;
          redraw();
        } });
      }
      if (drag.session) drag.session.update(e);
      if (drag.kind === 'clip') { drag.el.classList.add('dragging'); drag.el.style.transform = 'translateX(' + dx + 'px)'; }
      else if (drag.kind === 'edge') drag.el.style.width = Math.max(8, drag.clip.rows * view.rowPx - 3 + dx) + 'px';
      else if (drag.kind === 'loop-start' || drag.kind === 'loop-end') {
        var span = m.loopSpan(store.state.song);
        var at = m.snapToBar(store.state.song, (drag.kind === 'loop-start' ? span.from : span.to) + dx / view.rowPx);
        if (drag.kind === 'loop-start') { loopBar.style.left = (at * view.rowPx) + 'px'; loopBar.style.width = Math.max(6, (span.to - at) * view.rowPx) + 'px'; }
        else loopBar.style.width = Math.max(6, (at - span.from) * view.rowPx) + 'px';
      }
    }
    function pointerUp(e) {
      if (!drag) return;
      var d = drag;
      drag = null;
      if (d.timer) { window.clearTimeout(d.timer); d.timer = null; }
      var dx = e.clientX - d.x;
      if (d.el) { d.el.classList.remove('dragging'); d.el.style.transform = ''; }
      var song = store.state.song;
      var copying = false;
      if (d.session) { d.session.update(e); copying = d.session.copy(); d.session.end(); }
      if (d.kind === 'clip') {
        if (!d.moved) {
          // A plain press chooses this clip; Ctrl adds its block or takes it out, Shift a range (1.1).
          var how = ui.interact.how(e, ui.interact.chooseOn());
          if (how === 'only') { picked = null; pickAnchor = d.clip.block; choose(d.clip, d.track, d.pointer, d.el); return; }
          var next = ui.interact.pick(blockIds(), chosenBlockIds(), 'b' + pickAnchor, 'b' + d.clip.block, how);
          pickAnchor = Number(String(next.anchor || 'b' + d.clip.block).slice(1));
          setPicked(next.chosen.map(function (id) { return Number(id.slice(1)); }));
          return;
        }
        var centre = d.clip.from + d.clip.rows / 2 + dx / view.rowPx;
        var to = m.clipAtRow(song, Math.max(0, centre));
        if (copying) {
          var cname = copyName(ui.songModel.blocks(song)[d.clip.block]);
          store.edit(function (s) { return ui.songModel.copyBlockTo(s, d.clip.block, to, cname) >= 0; }, null);
          return;
        }
        if (to !== d.clip.block) {
          var ok = store.edit(function (s) { return m.moveClip(s, d.clip.block, to); }, null);
          if (ok !== false) store.set({ position: ui.songModel.blocks(store.state.song)[to].start });
        } else redraw();
      } else if (d.kind === 'edge') {
        var one = d.clip.rows / d.clip.count;
        var count = Math.max(1, d.clip.count + Math.round(dx / (one * view.rowPx)));
        if (count !== d.clip.count) store.edit(function (s) { return m.repeatClip(s, d.clip.block, count); }, null);
        else redraw();
      } else if (d.kind === 'loop-start' || d.kind === 'loop-end') {
        var span = m.loopSpan(song);
        var target = (d.kind === 'loop-start' ? span.from : span.to) + dx / view.rowPx;
        var answer = null;
        store.edit(function (s) {
          answer = d.kind === 'loop-start' ? m.setLoopFrom(s, target) : m.setLoopTo(s, target);
          return answer.ok;
        }, null);
        if (answer && !answer.ok) store.set({ notice: ui.loopPlaces ? ui.loopPlaces.reason(answer.why) : answer.why });
        redraw();
      }
    }
    doc.addEventListener('pointermove', pointerMove);
    doc.addEventListener('pointerup', pointerUp);
    doc.addEventListener('pointercancel', function () { if (drag && drag.el) { drag.el.style.transform = ''; } drag = null; redraw(); });
    loopBar.addEventListener('pointerdown', function (e) {
      var start = e.target.closest('.timeline-loop-start');
      var end = e.target.closest('.timeline-loop-end');
      if (!start && !end) return;
      drag = { kind: start ? 'loop-start' : 'loop-end', x: e.clientX, y: e.clientY, moved: false, el: null };
      e.preventDefault();
    });
    // A right click or a long press on a clip: the block's menu, as the Song
    // stage gives it (a clip is a block; simple-mode.md 2.3, pro-grid.md 9).
    lanes.addEventListener('contextmenu', function (e) {
      var el = e.target.closest ? e.target.closest('.timeline-clip') : null;
      if (!el) return;
      e.preventDefault();
      var found = null;
      clipEls.forEach(function (c) { if (c.el === el) found = c; });
      if (!found) return;
      if (drag && drag.el) { drag.el.classList.remove('dragging'); drag.el.style.transform = ''; }
      if (drag && drag.timer) window.clearTimeout(drag.timer);
      drag = null;
      hideHover();
      if (clipMenu && clipMenu.isOpen()) return;   // a finger's long press has opened it already
      openClipMenu(found.clip, el, e.isTrusted && (e.clientX || e.clientY) ? { x: e.clientX, y: e.clientY } : null);
    });
    var clipMenu = null;
    // The clip's own menu is the block's (a clip is a block; interaction.md section 2): its own
    // actions, Play from here, the Edit menu's five commands, What is this?
    function openClipMenu(clip, el, at) {
      var sm = ui.songModel;
      if (!sm) return;
      var song = store.state.song;
      var list = sm.blocks(song);
      var index = clip.block;
      var b = list[index];
      if (!b) return;
      // A right click on a clip not chosen chooses it, so the Edit rows act on it.
      if (pickedBlocks().indexOf(index) === -1) { picked = null; pickAnchor = index; store.set({ position: b.start }); drawChosen(store.state); }
      function edit(fn) { return store.edit(fn, null); }
      function goTo(i) { var now = sm.blocks(store.state.song)[i]; if (now) store.set({ position: now.start, row: 0 }); }
      function setLoop(kind) {
        var why = sm.loopRefusal(store.state.song, kind, index);
        if (why) { store.set({ notice: ui.loopPlaces ? ui.loopPlaces.reason(why) : why }); return; }
        edit(function (s) { return kind === 'start' ? sm.setRepeatsFrom(s, index) : sm.setLoopEndsAfter(s, index); });
      }
      var last = list.length - 1;
      var full = song.positions.length >= sm.MOST_POSITIONS;
      clipMenu = ui.interact.openItemMenu(el.isConnected ? el : (lanes.querySelector('[data-ia-item="b' + index + '"]') || el), {
        view: 'timeline-tracks', label: t('song.menu', { block: sm.blockName(song, b) }), at: at || null,
        own: [
          { key: 'song.menu.rename', run: function () { var now = lanes.querySelector('[data-ia-item="b' + index + '"]'); renameClip(now || el, index); } },
          { key: 'song.menu.earlier', run: index > 0 ? function () { if (edit(function (s) { return sm.move(s, index, index - 1); }) !== false) goTo(index - 1); } : null },
          { key: 'song.menu.later', run: index < last ? function () { if (edit(function (s) { return sm.move(s, index, index + 1); }) !== false) goTo(index + 1); } : null },
          { key: 'song.menu.more', run: !full ? function () { edit(function (s) { return sm.setPlays(s, index, b.count + 1); }); } : null },
          { key: 'song.menu.fewer', run: b.count > 1 ? function () { edit(function (s) { return sm.setPlays(s, index, b.count - 1); }); } : null },
          { key: 'block.copy-new', run: !full ? function () {
            var made = -1;
            var name = t('song.copy-name', { block: sm.blockName(store.state.song, b) });
            edit(function (s) { made = sm.copy(s, index, name); return made >= 0; });
            if (made >= 0) goTo(made);
          } : null },
          { key: 'loop.start-position', run: function () { setLoop('start'); } },
          { key: 'loop.end-position', run: function () { setLoop('end'); } },
          { key: 'song.menu.tempo', run: ui.tempoBox ? function () { ui.tempoBox.openAt({ position: b.start, row: 0, anchor: el }); } : null },
          { key: 'fromnotes.menu', run: sm.notesForSound(song, b.pattern) ? function () {
            var found = sm.notesForSound(store.state.song, b.pattern);
            if (!found) return;
            ui.interact.soundTool('fromNotes', { doc: doc, store: store, view: 'pro', partName: ui.t('part.' + found.part, null, 'simple'), ch: '', items: found.items });
          } : null }
        ],
        play: ui.interact.playRows({ view: 'timeline-tracks', this: blockSpan(index, index), here: { position: b.start, row: 0 } }),
        editWords: { remove: 'song.menu.remove' }
      });
    }
    // Rename from the clip's menu: a field over the clip's name; Enter or
    // leaving keeps it, Escape does not; one undo step.
    function renameClip(el, index) {
      var sm = ui.songModel;
      var b = sm.blocks(store.state.song)[index];
      var nameEl = el.querySelector('.timeline-clip-name');
      if (!b || !nameEl) return;
      var field = h(doc, 'input', { class: 'timeline-clip-rename', type: 'text', 'aria-label': t('write.block-name'), 'data-help': 'simple.block' });
      field.value = store.state.song.patterns[b.pattern].name || '';
      var done = false;
      function finish(keep) {
        if (done) return;
        done = true;
        var name = field.value.trim();
        if (field.parentNode) field.parentNode.replaceChild(nameEl, field);
        if (keep && name !== (store.state.song.patterns[b.pattern].name || '')) {
          store.edit(function (s) {
            if (name) s.patterns[b.pattern].name = name; else delete s.patterns[b.pattern].name;
            return true;
          }, null);
        }
      }
      field.addEventListener('keydown', function (e) {
        e.stopPropagation();
        if (e.key === 'Enter') { e.preventDefault(); finish(true); }
        else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
      });
      field.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
      field.addEventListener('contextmenu', function (e) { e.stopPropagation(); });
      field.addEventListener('blur', function () { finish(true); });
      nameEl.parentNode.replaceChild(field, nameEl);
      field.focus();
      field.select();
    }
    // The Menu key or Shift+F10: the menu of the chosen clip (1.5).
    lanes.addEventListener('keydown', function (e) {
      if (!(e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey))) return;
      if (menuOfChosen()) { e.preventDefault(); e.stopPropagation(); }
    });
    // A double click opens the clip in the roll below (section 2): the song goes to its block.
    lanes.addEventListener('dblclick', function (e) {
      var el = e.target.closest ? e.target.closest('.timeline-clip') : null;
      if (!el) return;
      var hit = null;
      clipEls.forEach(function (c) { if (c.el === el) hit = c; });
      if (hit && store.state.position !== hit.clip.start) store.set({ position: hit.clip.start });
      roll.scrollIntoView({ block: 'nearest' });
      rollGrid.focus && rollGrid.setAttribute('tabindex', '-1');
      rollGrid.focus();
    });
    lanes.addEventListener('pointerover', function (e) {
      var el = e.target.closest ? e.target.closest('.timeline-clip') : null;
      if (!el || drag || e.pointerType === 'touch') return;
      var found = null;
      clipEls.forEach(function (c) { if (c.el === el) found = c; });
      if (found) showHover(found.clip, el, false);
    });
    lanes.addEventListener('pointerout', function (e) {
      if (e.pointerType === 'touch' || hover.classList.contains('touch')) return;
      var to = e.relatedTarget;
      if (to && to.closest && to.closest('.timeline-clip')) return;
      hideHover();
    });

    // ---- the interaction standard's shared layer (interact.js; interaction.md 1.1 to 1.4):
    // the clips stand for their blocks, as on the Song stage, with the same block rules.
    var picked = null;      // the blocks chosen as a list, or null: the block where the song is
    var pickAnchor = 0;
    var sm = function () { return ui.songModel; };
    function blockList() { return sm().blocks(store.state.song); }
    function blockIds() { return blockList().map(function (b, i) { return 'b' + i; }); }
    function pickedBlocks() {
      if (picked) return picked.slice().sort(function (a, b) { return a - b; });
      var at = sm().blockAt(store.state.song, store.state.position);
      return at >= 0 ? [at] : [];
    }
    function chosenBlockIds() { return pickedBlocks().map(function (i) { return 'b' + i; }); }
    function setPicked(list) { var n = blockList().length; picked = list.filter(function (i) { return i >= 0 && i < n; }); drawChosen(store.state); }
    function copyName(b) { return t('song.copy-name', { block: sm().blockName(store.state.song, b) }); }
    function pasteAfter(c) {
      if (!c || c.kind !== 'blocks' || !c.data.blocks.length) return false;
      var now = pickedBlocks();
      var at = now.length ? now[now.length - 1] + 1 : blockList().length;
      var where = -1;
      store.edit(function (s) { where = sm().pasteBlocks(s, at, c.data.blocks); return where >= 0; }, null);
      if (where < 0) return false;
      var made = [];
      for (var i = 0; i < c.data.blocks.length; i++) made.push(where + i);
      setPicked(made);
      return true;
    }
    function clipOfPicked() { var l = pickedBlocks(); return l.length ? { kind: 'blocks', data: sm().clipOfBlocks(store.state.song, l, copyName) } : null; }
    // A box drawn on the empty part of the lanes chooses the blocks it touches (1.1).
    var boxEl = h(doc, 'div', { class: 'ia-box', 'aria-hidden': 'true' });
    var boxing = null;
    lanes.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 || e.pointerType === 'touch' || (e.target.closest && e.target.closest('.timeline-clip'))) return;
      var r = lanes.getBoundingClientRect();
      boxing = { x0: e.clientX, y0: e.clientY, add: e.shiftKey, before: chosenBlockIds(), left: r.left, top: r.top };
      if (lanes.setPointerCapture) { try { lanes.setPointerCapture(e.pointerId); } catch { /* not captured */ } }
      e.preventDefault();
    });
    lanes.addEventListener('pointermove', function (e) {
      if (!boxing) return;
      var x0 = Math.min(boxing.x0, e.clientX), x1 = Math.max(boxing.x0, e.clientX);
      var y0 = Math.min(boxing.y0, e.clientY), y1 = Math.max(boxing.y0, e.clientY);
      if (!boxEl.parentNode) lanes.appendChild(boxEl);
      boxEl.style.left = (x0 - boxing.left) + 'px';
      boxEl.style.top = (y0 - boxing.top) + 'px';
      boxEl.style.width = (x1 - x0) + 'px';
      boxEl.style.height = Math.max(4, y1 - y0) + 'px';
      var inside = [];
      clipEls.forEach(function (c) {
        var b = c.el.getBoundingClientRect();
        if (b.right >= x0 && b.left <= x1 && b.bottom >= y0 && b.top <= y1 && inside.indexOf('b' + c.clip.block) === -1) inside.push('b' + c.clip.block);
      });
      boxing.ids = ui.interact.boxPick(boxing.before, inside, boxing.add);
    });
    function endBox() {
      if (!boxing) return;
      var ids = boxing.ids;
      boxing = null;
      if (boxEl.parentNode) boxEl.parentNode.removeChild(boxEl);
      if (ids) setPicked(ids.map(function (id) { return Number(id.slice(1)); }));
    }
    lanes.addEventListener('pointerup', endBox);
    lanes.addEventListener('pointercancel', function () { boxing = null; if (boxEl.parentNode) boxEl.parentNode.removeChild(boxEl); });
    store.subscribe(function (state, changed) { if (changed.indexOf('position') !== -1 && picked) { picked = null; } });
    function menuOfChosen() {
      var now = pickedBlocks();
      var found = null;
      clipEls.forEach(function (c) { if (!found && now.length && c.clip.block === now[0]) found = c; });
      if (!found) return false;
      openClipMenu(found.clip, found.el, null);
      return true;
    }
    ui.interact.register('timeline-tracks', {
      root: lanes, axis: 'x', openMenu: menuOfChosen,
      // The chosen clips' blocks, first to last, for Play the choice (1.6).
      span: function () { var l = picked && picked.length ? picked.slice().sort(function (x, y) { return x - y; }) : []; return l.length ? blockSpan(l[0], l[l.length - 1]) : null; },
      probe: function () {
        var s = store.state.song;
        var els = lanes.querySelectorAll('[data-ia-item]');
        var step = els.length > 1 ? els[1].getBoundingClientRect().left - els[0].getBoundingClientRect().left : 40;
        return {
          axis: 'x', unit: 1, step: step, chosen: chosenBlockIds(),
          items: blockList().map(function (b, i) {
            var first = null;
            (App.core.positionCells(s.patterns[b.pattern]) || []).forEach(function (ch) { ch.forEach(function (c) { if (first === null && c && typeof c.note === 'number') first = c.note; }); });
            return { id: 'b' + i, t: i, p: first, len: 1 };
          })
        };
      },
      selectAll: function () { setPicked(blockList().map(function (b, i) { return i; })); },
      choose: function (ids) { setPicked(ids.map(function (id) { return Number(id.slice(1)); })); },
      clear: function () { if (!pickedBlocks().length) return false; setPicked([]); return true; },
      copy: clipOfPicked,
      paste: pasteAfter,
      remove: function () {
        var gone = pickedBlocks();
        if (!gone.length || gone.length >= blockList().length) return false;
        store.edit(function (s) { return sm().removeBlocks(s, gone); }, null);
        picked = null;
        return true;
      },
      duplicate: function () { var c = clipOfPicked(); return c ? pasteAfter(c) : false; },
      nudge: function (by) {
        var l = pickedBlocks();
        if (!l.length) return false;
        var ok = store.edit(function (s) { return sm().nudgeBlocks(s, l, by); }, null);
        if (ok === false) return false;
        setPicked(l.map(function (i) { return i + by; }));
        return true;
      }
    });

    function choose(clip, tr, pointer, el) {
      // A block chosen by hand is shown: following the song pauses.
      ui.pauseFollow(store);
      store.set({ position: clip.start, channel: tr.grid });
      if (pointer === 'touch') showHover(clip, el, true);
    }

    function showHover(clip, el, touch) {
      var perBar = m.perBar(store.state.song);
      var bars = +((clip.rows / clip.count) / perBar).toFixed(2);
      ui.clear(hover);
      hover.classList.toggle('touch', touch);
      hover.appendChild(h(doc, 'div', { class: 'timeline-hover-title', text: t('layout.timeline.hover.title', { name: clip.name }) }));
      hover.appendChild(h(doc, 'div', { class: 'timeline-hover-body', text: t(touch ? 'layout.timeline.hover.body.touch' : 'layout.timeline.hover.body', { bars: bars }) }));
      hover.appendChild(h(doc, 'div', { class: 'timeline-hover-names', text: t('layout.timeline.hover.names') }));
      if (touch) {
        hover.appendChild(h(doc, 'div', { class: 'timeline-hover-actions' }, [
          h(doc, 'button', { class: 'button', type: 'button', text: t('layout.timeline.hover.edit'), on: { click: function () { hideHover(); roll.scrollIntoView({ block: 'nearest' }); } } }),
          h(doc, 'button', { class: 'button', type: 'button', on: { click: function () { hideHover(); if (o.playBlock) o.playBlock(clip.start); } } }, [ui.icon(doc, 'play', 14), h(doc, 'span', { text: t('layout.timeline.hover.hear') })])
        ]));
      }
      hover.hidden = false;
      var box = el.getBoundingClientRect();
      var host = element.getBoundingClientRect();
      var left = Math.min(box.left - host.left + box.width * 0.6, Math.max(0, host.width - 300));
      hover.style.left = Math.max(0, left) + 'px';
      hover.style.top = (box.bottom - host.top + 6) + 'px';
    }
    function hideHover() { hover.hidden = true; hover.classList.remove('touch'); }
    doc.addEventListener('pointerdown', function (e) {
      if (!hover.hidden && hover.classList.contains('touch') && !hover.contains(e.target) && !(e.target.closest && e.target.closest('.timeline-clip'))) hideHover();
    });

    // ---- where the song plays from and zoom (interaction.md 1.6, 1.7)
    // A click on the ruler sets the place: the song row under the pointer.
    ui.setTip(ruler, t('hint.place'));
    ruler.addEventListener('click', function (e) {
      if (e.button) return;
      var song = store.state.song;
      var at = Math.floor((e.clientX - ruler.getBoundingClientRect().left) / Math.max(1e-6, view.rowPx));
      var place = m.placeAt(song, Math.max(0, Math.min(m.totalRows(song) - 1, at)));
      if (place) ui.interact.setPlace(place.position, place.row);
    });
    // A block's span of the song: its first position to the last time it plays.
    function blockSpan(first, last) {
      var list = blockList(), a = list[first], b = list[last];
      if (!a || !b) return null;
      var song = store.state.song, end = b.start + Math.max(1, b.count) - 1;
      var pat = song.patterns[song.positions[end]];
      return { fromPosition: a.start, fromRow: 0, toPosition: end, toRow: Math.max(0, (pat ? pat.rows : 64) - 1) };
    }
    var zoom = 1;
    function baseRowPx() { var st = store.state; return BAR_PX[sizeClass(st)] / m.perBar(st.song); }
    ui.interact.attachZoom('timeline-tracks', {
      scroller: scroller, axis: 'x', wheel: 'x', min: 0.25, max: 8,
      get: function () { return zoom; },
      set: function (z) { zoom = z; redraw(); },
      // The whole song in view (a song that fits at its opening scale stays there).
      fitZoom: function () { return Math.min(1, (scroller.clientWidth - 2) / Math.max(1, m.totalRows(store.state.song) * baseRowPx())); },
      // Where a position starts, from the ruler's left (px).
      placeX: function (position) { return m.rowsBefore(store.state.song, position) * view.rowPx; }
    });
    var zoomTools = ui.interact.zoomTools(doc, 'timeline-tracks', { cls: 'timeline-zoom' });

    // ---- drawing on change
    function redraw() { drawn.key = null; update(store.state, null); }
    function update(state) {
      element.classList.toggle('one-bar', state.layoutClass !== 'desktop');
      if (state.view !== 'pro' || state.proLayout !== 'timeline') return;
      var key = [store.revision ? store.revision() : 0, state.gridOrder, state.layoutClass, state.virtualListening, state.proLayout].join('|');
      var heavy = key !== drawn.key || state.song !== drawn.song || state.listening !== drawn.listening;
      if (heavy) { drawSong(state); drawn.key = key; drawn.song = state.song; drawn.listening = state.listening; drawn.roll = null; }
      // A new block or track starts at its first bar on a tablet, unless the cursor is in another.
      var place = state.position + ':' + state.channel;
      var opened = drawn.rollPlace !== place;
      if (opened) {
        view.rollBar = Math.floor(state.row / m.perBar(state.song));
        drawn.rollPlace = place;
      }
      // With Follow on, the roll shows the bar playing (one bar at a time on a tablet).
      if (state.follow && state.playRow !== null && state.playPosition === state.position) view.rollBar = Math.floor(state.playRow / m.perBar(state.song));
      var rollKey = [drawn.key, state.position, state.channel, view.rollBar].join('|');
      if (rollKey !== drawn.roll) {
        var barMoved = !opened && drawn.roll && drawn.rollBarAt !== view.rollBar;
        drawRoll(state);
        drawChosen(state);
        drawn.roll = rollKey;
        drawn.rollBarAt = view.rollBar;
        if (opened || barMoved) openOnNotes();
      }
      drawWhere(state);
    }

    return { element: element, cards: cards, keysButton: keysButton, zoomTools: zoomTools, update: update, setKeys: setKeys };
  }

  ui.createTimeline = createTimeline;
})();
