// SPDX-License-Identifier: GPL-3.0-or-later
// The time bar (UIX-030): a strip running left to right in seconds (and bars)
// that shows where every sound plays, in every view that shows the song. One
// lane for each part in Simple view; one for each channel, then noise and
// buzz, in Pro. The playing line moves across it, the part on screen is lit
// and a click moves there. Its scope is the block on screen (over a roll or a
// drum box, lined up with it step for step) or the whole song (the Song page,
// the top of the Pro tracker, Classic, Timeline). Every time comes from
// core.songTimes: the song's real tempo and the machine's real frame rate.
//
//   App.ui.createTimeBar(doc, store, options) -> { element, slim, setOpen(on), isOpen(), update(state, changed), redraw() }
//   options: {
//     scope:  'block' (the block on screen, step for step) or 'song'
//     kind:   'parts' (a lane a part) or 'channels' (a lane a channel, noise, buzz)
//     label:  string id naming the strip for screen readers
//     align:  optional function () -> { left, width, scroll } in px: where the
//             strip sits over a roll (the note names' width, the grid's width,
//             its sideways scroll), so it lines up with it
//     head:   the words in the label column's first line (string id), or none
//     blocks: true to draw the block names along the top (the whole song)
//     fold:   true to start folded to one slim line (`slim`, a button the caller places); a click on it
//             opens the full lanes and another closes them
//   }
// Loaded at start-up; the styles are in time-bar.css.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var LANE_H = { parts: 11, channels: 11 };
  // A short screen keeps the roll's room: thinner lanes over the roll.
  var SHORT_PX = 800;
  var SHORT_LANE = 7;
  var MIN_TICK_PX = 46;

  function createTimeBar(doc, store, o) {
    var h = ui.h, t = ui.t, core = App.core, model = ui.timeModel;
    var scope = o.scope || 'block';
    var kind = typeof o.kind === 'function' ? 'parts' : (o.kind || 'parts');
    var cache = { rev: -1, song: null, times: null, lanes: null, position: -1 };

    var headText = o.head ? h(doc, 'span', { class: 'timebar-title', text: t(o.head) }) : null;
    var laneNames = h(doc, 'div', { class: 'timebar-names', 'aria-hidden': 'true' });
    var head = h(doc, 'div', { class: 'timebar-head' }, [headText, laneNames].filter(Boolean));
    var rulerTop = h(doc, 'div', { class: 'timebar-ruler timebar-ruler-first' });
    var rulerSecond = h(doc, 'div', { class: 'timebar-ruler timebar-ruler-second' });
    var blocksRow = o.blocks ? h(doc, 'div', { class: 'timebar-blocks' }) : null;
    var canvas = h(doc, 'canvas', { class: 'timebar-canvas', 'aria-hidden': 'true' });
    var loopSpan = h(doc, 'div', { class: 'timebar-loop', 'aria-hidden': 'true', hidden: true });
    var litSpan = h(doc, 'div', { class: 'timebar-lit', 'aria-hidden': 'true' });
    var endText = h(doc, 'span', { class: 'timebar-end' });
    var playLine = h(doc, 'div', { class: 'timebar-play', 'aria-hidden': 'true', hidden: true });
    var playPill = h(doc, 'span', { class: 'timebar-pill' });
    playLine.appendChild(playPill);
    var inner = h(doc, 'div', { class: 'timebar-in', 'data-help': 'timebar' },
      [litSpan, rulerTop, rulerSecond, blocksRow, canvas, loopSpan, endText, playLine].filter(Boolean));
    var clip = h(doc, 'div', { class: 'timebar-clip' }, [inner]);
    var element = h(doc, 'div', {
      class: 'timebar', role: 'group', 'aria-label': t(o.label || 'timebar.label'),
      'data-scope': scope, 'data-kind': kind, 'data-help': 'timebar', 'data-lanes': o.lanes === false ? 'none' : 'all', 'data-blocks': o.blocks ? 'yes' : 'no'
    }, [head, clip]);

    // Folded (the Pro tracker, D0k 14 December 2026): one slim line, put where the caller places it, with
    // the whole song, the block on screen lit, where the cursor is and the playing position; a click opens
    // the full lanes and another closes them.
    var slim = null, slimLit = null, slimCursor = null, slimPlay = null, lanesOpen = !o.fold;
    if (o.fold) {
      slimLit = h(doc, 'span', { class: 'timebar-slim-lit' });
      slimCursor = h(doc, 'span', { class: 'timebar-slim-cursor' });
      slimPlay = h(doc, 'span', { class: 'timebar-slim-play', hidden: true });
      slim = h(doc, 'button', {
        class: 'button timebar-slim', type: 'button', 'aria-expanded': 'false', 'aria-label': t(o.label || 'timebar.label'), 'data-help': 'timebar',
        on: { click: function () { setOpen(!lanesOpen); } }
      }, [h(doc, 'span', { class: 'timebar-slim-track', 'aria-hidden': 'true' }, [slimLit, slimCursor, slimPlay])]);
      element.classList.add('timebar-folded');
    }
    function setOpen(on) {
      lanesOpen = !!on;
      element.classList.toggle('timebar-folded', !lanesOpen);
      if (slim) slim.setAttribute('aria-expanded', String(lanesOpen));
      if (lanesOpen) redraw();
    }

    function state() { return store.state; }
    function laneCount() { return kind === 'parts' ? 4 : 5; }

    // The times of the song and the lanes drawn, kept until the song changes.
    function work() {
      var s = state();
      var rev = store.revision ? store.revision() : 0;
      var pos = scope === 'block' ? s.position : -1;
      var want = typeof o.kind === 'function' ? o.kind(s) : kind;
      if (want !== kind) { kind = want; element.setAttribute('data-kind', kind); cache.times = null; }
      if (cache.song === s.song && cache.rev === rev && cache.position === pos && cache.times) return cache;
      var times = core.songTimes(s.song);
      var lanes = scope === 'song' ? model.songLanes(s.song, times, kind) : model.blockLanes(s.song, times, s.position, kind);
      cache = { rev: rev, song: s.song, times: times, lanes: lanes, position: pos };
      return cache;
    }

    // Where a time falls across the strip, 0 to 1: by time over the whole
    // song; step for step in a block, so it lines up with the roll over it.
    function span(w) {
      var s = state();
      if (scope === 'song') return { from: 0, to: w.times.seconds || 1 };
      var b = w.times.blocks[s.position];
      return b ? { from: b.start, to: b.end } : { from: 0, to: 1 };
    }
    function fraction(w, seconds) {
      var s = state();
      if (scope === 'song') return w.times.seconds > 0 ? seconds / w.times.seconds : 0;
      var b = w.times.blocks[s.position];
      if (!b || !b.rows) return 0;
      var at = core.rowOfTime(w.times, seconds);
      return at.position === s.position ? at.row / b.rows : (seconds < b.start ? 0 : 1);
    }
    function rowFraction(w, row) {
      var b = w.times.blocks[state().position];
      return b && b.rows ? row / b.rows : 0;
    }

    var width = 0;
    function place() {
      var a = o.align ? o.align() : null;
      if (a) {
        head.style.width = Math.max(0, a.left) + 'px';
        head.style.flex = 'none';
        inner.style.width = Math.max(0, a.width) + 'px';
        inner.style.transform = 'translateX(' + (-(a.scroll || 0)) + 'px)';
        width = a.width;
      } else {
        inner.style.width = '';
        inner.style.transform = '';
        width = inner.getBoundingClientRect().width || clip.getBoundingClientRect().width || 0;
      }
    }

    function css(name, fallback) {
      var v;
      try { v = (doc.defaultView || window).getComputedStyle(element).getPropertyValue(name); } catch { v = ''; }
      return v && v.trim() ? v.trim() : fallback;
    }
    function colourOf(variable) {
      var m = /^var\((--[a-z0-9-]+)\)$/.exec(variable);
      return m ? css(m[1], '#888') : variable;
    }

    function laneColour(lane) {
      if (kind === 'parts') return model.PART_COLOUR[lane.key];
      if (lane.key === 'noise') return 'var(--part-5, #E26D5A)';
      if (lane.key === 'buzz') return 'var(--text-muted)';
      return 'var(--part-' + (ui.PART_OF_CHANNEL ? ui.PART_OF_CHANNEL[lane.channel % 9] : (lane.channel + 1)) + ')';
    }
    function laneName(lane) {
      if (kind === 'parts') return t('part.' + lane.key);
      if (lane.key === 'noise') return t('timebar.lane.noise');
      if (lane.key === 'buzz') return t('timebar.lane.buzz');
      return ui.channelModel ? ui.channelModel.text(state().song, lane.channel) : String.fromCharCode(65 + lane.channel);
    }

    function laneHeight() {
      var view = doc.defaultView;
      // a short screen keeps its room: thin lanes over a roll, and where the style sheet asks (a phone's Song page)
      var short = view && view.innerHeight <= SHORT_PX && (scope === 'block' || css('--timebar-short', '') === '1');
      return short ? SHORT_LANE : LANE_H[kind];
    }

    function drawNames(w) {
      ui.clear(laneNames);
      if (o.lanes === false) return;
      w.lanes.forEach(function (lane) {
        laneNames.appendChild(h(doc, 'span', {
          class: 'timebar-name', 'data-lane': lane.key, text: laneName(lane),
          style: 'color: ' + laneColour(lane) + '; height: ' + laneHeight() + 'px; line-height: ' + laneHeight() + 'px'
        }));
      });
    }

    // Whether two labels' drawn boxes meet (a gap of 4 px kept between them); a label with no words meets nothing.
    function collides(a, b) {
      if (!b.textContent || !a.getClientRects().length || !b.getClientRects().length) return false;
      var p = a.getBoundingClientRect(), q = b.getBoundingClientRect();
      return p.right + 4 > q.left && p.left < q.right + 4 && p.bottom > q.top && p.top < q.bottom;
    }

    // The ruler: two rows. The unit that leads is the top row, bigger; the other is the small row under it.
    function drawRuler(w) {
      ui.clear(rulerTop);
      ui.clear(rulerSecond);
      var s = state();
      var sp = span(w);
      var secondsFirst = model.leads(s) === 'seconds';
      // Folded (a short desktop screen, a tablet in Simple): the roll's bar-number ruler lies over this strip's
      // top line; a seconds label steps aside from a bar number (where bars lead, the ruler's numbers are unseen).
      var folded = scope === 'block' && css('--timebar-fold', '') === '1';
      rulerTop.classList.add('lead');
      rulerSecond.classList.remove('lead');
      var secRow = secondsFirst ? rulerTop : rulerSecond;
      var barRow = secondsFirst ? rulerSecond : rulerTop;
      var beats = s.song.timeSignature ? s.song.timeSignature.beats : 4;
      var perBar = (s.song.rowsPerBeat || 4) * beats;
      var foldBlock = folded ? w.times.blocks[s.position] : null;
      // px from a bar number's left edge: a label starting this far before it would run into it; one
      // starting less than this far after it is moved along past it
      var BEFORE = 36, AFTER = 16;
      function besideBar(px) {
        if (!foldBlock || !width) return 0;
        for (var r0 = 0; r0 < foldBlock.rows; r0 += perBar) {
          var bx = width * r0 / foldBlock.rows;
          if (px > bx - BEFORE && px < bx) return -1;
          if (px >= bx && px < bx + AFTER) return bx + AFTER - px;
        }
        return 0;
      }
      var every = model.tickGap(sp.to - sp.from, width, MIN_TICK_PX);
      model.ticks(sp.from, sp.to, every).forEach(function (k) {
        var at = fraction(w, k.second);
        // the end label sits at the right: no mark under it
        if (width && (1 - at) * width < 78 && k.second > sp.from) return;
        var aside = besideBar(at * width);
        if (aside < 0) return;
        var tick = h(doc, 'span', { class: 'timebar-tick', 'data-second': String(k.second), style: 'left: ' + (100 * at) + '%', text: core.formatTime(k.second, 0) });
        if (aside > 0) tick.style.paddingLeft = (3 + aside) + 'px';
        secRow.appendChild(tick);
        // The end label wins over a time label that would meet it (layout.md 3.3): measured as drawn, since the end
        // label's words ("Block ends 0:10.2") are wider than the room kept above at some sizes and Text sizes.
        if (collides(tick, endText)) secRow.removeChild(tick);
      });
      // bars: the number on each bar's first row, as far apart as the labels need
      var barLabel = function (n) { return scope === 'block' ? t('timebar.bar', { n: n }) : String(n); };
      if (scope === 'block') {
        var b = w.times.blocks[s.position];
        if (b) {
          var gap = Math.max(1, Math.ceil(MIN_TICK_PX / Math.max(1, width * perBar / b.rows)));
          for (var r = 0, n = 1; r < b.rows; r += perBar, n++) {
            if ((n - 1) % gap) continue;
            barRow.appendChild(h(doc, 'span', { class: 'timebar-tick bar', 'data-bar': String(n), style: 'left: ' + (100 * r / b.rows) + '%', text: barLabel(n) }));
          }
        }
      } else {
        var total = 0;
        w.times.blocks.forEach(function (b2) { total += b2.rows / perBar; });
        var gap2 = Math.max(1, Math.ceil(MIN_TICK_PX / Math.max(1, width * (1 / Math.max(1, total)))));
        var bar = 0;
        w.times.blocks.forEach(function (b2) {
          for (var r2 = 0; r2 < b2.rows; r2 += perBar) {
            if (bar % gap2 === 0) {
              barRow.appendChild(h(doc, 'span', { class: 'timebar-tick bar', 'data-bar': String(bar + 1), style: 'left: ' + (100 * fraction(w, b2.start + core.timeInBlock(w.times, b2.position, r2))) + '%', text: barLabel(bar + 1) }));
            }
            bar++;
          }
        });
      }
    }

    function drawBlocks(w) {
      if (!blocksRow) return;
      ui.clear(blocksRow);
      var s = state();
      w.times.blocks.forEach(function (b) {
        var pattern = s.song.patterns[b.pattern];
        var name = pattern && pattern.name ? pattern.name : t('timebar.block.n', { n: core.blockNumber ? core.blockNumber(s.song, b.pattern) : b.position + 1 });
        var from = (100 * b.start / (w.times.seconds || 1));
        var to = (100 * b.end / (w.times.seconds || 1));
        blocksRow.appendChild(h(doc, 'button', {
          class: 'timebar-block' + (b.position === s.position ? ' on' : ''), type: 'button', tabindex: '-1',
          'data-position': String(b.position), 'data-from': core.formatTime(b.start, 1), 'data-length': core.formatTime(b.length, 1),
          style: 'left: ' + from + '%; width: ' + (to - from) + '%',
          title: t('timebar.block.hover', { name: name, from: core.formatTime(b.start, 1), to: core.formatTime(b.end, 1) }),
          text: name,
          on: { click: function (e) { e.stopPropagation(); store.set({ position: b.position, row: 0 }); } }
        }));
      });
    }

    function drawLanes(w) {
      if (o.lanes === false) { canvas.width = 0; canvas.height = 0; canvas.style.width = '0'; canvas.style.height = '0'; return; }
      var laneH = laneHeight();
      var count = w.lanes.length || laneCount();
      var cssW = Math.max(1, Math.round(width));
      var cssH = count * laneH;
      var ratio = Math.max(1, Math.min(2, (doc.defaultView && doc.defaultView.devicePixelRatio) || 1));
      canvas.width = Math.round(cssW * ratio);
      canvas.height = Math.round(cssH * ratio);
      canvas.style.width = cssW + 'px';
      canvas.style.height = cssH + 'px';
      var ctx = canvas.getContext && canvas.getContext('2d');
      var s = state();
      var level = (typeof s.backgroundLevel === 'number' ? s.backgroundLevel : model.LEVEL_DEFAULT) / 100;
      var total = 0;
      if (!ctx) { canvas.setAttribute('data-boxes', String(w.lanes.reduce(function (n, l) { return n + l.boxes.length; }, 0))); return; }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);
      var sp = span(w);
      w.lanes.forEach(function (lane, i) {
        // the lane of the part on screen is lit; the others are background items
        var lit = kind !== 'parts' || scope !== 'block' || lane.key === s.part || (s.part === 'drums' && lane.key === 'drums');
        ctx.globalAlpha = lit ? 1 : level;
        ctx.fillStyle = colourOf(laneColour(lane));
        var y = i * laneH + 2;
        lane.boxes.forEach(function (box) {
          var a, z;
          if (scope === 'block') { a = rowFraction(w, box.row); z = rowFraction(w, box.row + box.length); } else { a = box.a / (sp.to - sp.from || 1); z = box.b / (sp.to - sp.from || 1); }
          var x = a * cssW;
          var bw = Math.max(1.5, (z - a) * cssW - (scope === 'block' ? 1 : 0.5));
          ctx.fillRect(x, y, bw, laneH - 4);
          total++;
        });
      });
      ctx.globalAlpha = 1;
      canvas.setAttribute('data-boxes', String(total));
    }

    function drawLoop(w) {
      var s = state();
      var lp = w.times.loop;
      var whole = lp.start <= 1e-9 && Math.abs(lp.end - w.times.seconds) < 1e-9;
      if (whole || scope !== 'song') { loopSpan.hidden = true; return; }
      loopSpan.hidden = false;
      var a = fraction(w, lp.start), z = fraction(w, lp.end);
      loopSpan.style.left = (100 * a) + '%';
      loopSpan.style.width = (100 * (z - a)) + '%';
      void s;
    }

    function drawEnd(w) {
      var s = state();
      var b = w.times.blocks[s.position];
      var text = scope === 'song' ? t('timebar.ends', { time: core.formatTime(w.times.seconds, scope === 'song' ? 0 : 1) }) : (b ? t('timebar.block-ends', { time: core.formatTime(b.length, 1) }) : '');
      endText.textContent = text;
    }

    function drawLit(w) {
      var s = state();
      if (scope === 'block') { litSpan.style.left = '0'; litSpan.style.width = '100%'; return; }
      var b = w.times.blocks[s.position];
      if (!b || !w.times.seconds) { litSpan.style.width = '0'; return; }
      litSpan.style.left = (100 * b.start / w.times.seconds) + '%';
      litSpan.style.width = (100 * b.length / w.times.seconds) + '%';
    }

    // The slim line: the block on screen, the cursor and the playing position across the whole song.
    function drawSlim(s, w) {
      if (!slim) return;
      var total = w.times.seconds || 0;
      var b = w.times.blocks[s.position];
      var pct = function (sec) { return total > 0 ? (100 * Math.max(0, Math.min(1, sec / total))) + '%' : '0'; };
      slimLit.style.left = b ? pct(b.start) : '0';
      slimLit.style.width = b && total > 0 ? (100 * b.length / total) + '%' : '0';
      var cursorAt = b ? core.timeOfRow(w.times, s.position, s.row || 0) : 0;
      slimCursor.style.left = pct(cursorAt);
      var playing = s.playRow !== null && s.playPosition !== null && !!w.times.blocks[s.playPosition];
      slimPlay.hidden = !playing;
      if (playing) slimPlay.style.left = pct(core.timeOfRow(w.times, s.playPosition, s.playRow));
      slim.setAttribute('data-cursor', core.formatTime(cursorAt, 1));
    }

    // The playing line, or where the cursor is while stopped.
    function drawPlay(s) {
      var w = work();
      drawSlim(s, w);
      var playing = s.playRow !== null && s.playPosition !== null;
      var position = playing ? s.playPosition : s.position;
      var row = playing ? s.playRow : s.row;
      if (scope === 'block' && position !== s.position) { playLine.hidden = true; return; }
      var seconds = w.times.blocks[position] ? core.timeOfRow(w.times, position, row) : 0;
      playLine.hidden = false;
      playLine.classList.toggle('idle', !playing);
      var at = scope === 'song' ? fraction(w, seconds) : rowFraction(w, row);
      playLine.style.left = (100 * Math.max(0, Math.min(1, at))) + '%';
      playLine.classList.toggle('late', at > 0.85);
      var shown = scope === 'block' && w.times.blocks[position] ? seconds - w.times.blocks[position].start : seconds;
      playPill.textContent = core.formatTime(shown, 1);
      playLine.setAttribute('data-time', core.formatTime(shown, 1));
      playLine.setAttribute('data-playing', String(playing));
    }

    function redraw() {
      var w = work();
      var s = state();
      element.setAttribute('data-leads', model.leads(s));
      // folded: the slim line alone is drawn; the lanes are drawn when they open
      if (!lanesOpen) { drawSlim(s, w); return; }
      place();
      var rows = w.lanes.length || laneCount();
      element.style.setProperty('--timebar-lane', laneHeight() + 'px');
      element.style.setProperty('--timebar-lanes', String(o.lanes === false ? 0 : rows));
      drawNames(w);
      // The end label first: the ruler leaves out a time label that would meet it.
      drawEnd(w);
      drawRuler(w);
      drawBlocks(w);
      drawLanes(w);
      drawLoop(w);
      drawLit(w);
      drawPlay(s);
    }

    // A click moves there: to the row of the block (step for step), or to
    // the place of the song that second falls in.
    function seek(e) {
      var w = work();
      var box = inner.getBoundingClientRect();
      if (!box.width) return;
      var f = Math.max(0, Math.min(1, (e.clientX - box.left) / box.width));
      var s = state();
      if (scope === 'block') {
        var b = w.times.blocks[s.position];
        if (!b) return;
        store.set({ row: Math.min(b.rows - 1, Math.floor(f * b.rows)) });
        return;
      }
      var at = core.rowOfTime(w.times, f * w.times.seconds);
      var blk = w.times.blocks[at.position];
      store.set({ position: at.position, row: blk ? Math.min(blk.rows - 1, Math.floor(at.row)) : 0 });
    }
    inner.addEventListener('click', seek);
    inner.addEventListener('pointermove', function (e) {
      var w = work();
      var box = inner.getBoundingClientRect();
      if (!box.width) return;
      var f = Math.max(0, Math.min(1, (e.clientX - box.left) / box.width));
      var sp = span(w);
      var secs = scope === 'song' ? f * w.times.seconds : (function () { var b = w.times.blocks[state().position]; return b ? f * b.length : 0; })();
      ui.setTip(inner, t('timebar.hover', { time: core.formatTime(secs, 1) }));
      void sp;
    });

    var DRAWN = ['song', 'position', 'part', 'theme', 'view', 'timeFirst', 'timeDefault', 'backgroundLevel', 'layoutClass', 'stage', 'proLayout'];
    function update(s, changed) {
      if (!changed || changed.some(function (c) { return DRAWN.indexOf(c) !== -1; })) { redraw(); return; }
      if (changed.indexOf('playRow') !== -1 || changed.indexOf('playPosition') !== -1 || changed.indexOf('row') !== -1) drawPlay(s);
    }

    if (typeof (doc.defaultView || {}).ResizeObserver === 'function') {
      var ro = new doc.defaultView.ResizeObserver(function () { if (element.isConnected) redraw(); });
      ro.observe(clip);
    }

    return { element: element, slim: slim, setOpen: setOpen, isOpen: function () { return lanesOpen; }, update: update, redraw: redraw, place: place, work: work };
  }

  ui.createTimeBar = createTimeBar;
})();
