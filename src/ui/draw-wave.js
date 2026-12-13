// SPDX-License-Identifier: GPL-3.0-or-later
// Draw a wave (SND-025, docs/design/draw-a-wave.md): one cycle drawn in a
// box with Freehand, Line (two ends) or Blocks (the chip's 16 volume levels
// high; 8, 16 or 32 across), or started from Square, Sawtooth or Triangle.
// When the stroke ends the drawing settles over a quarter of a second into
// the chip's closest copy (one cycle of what the engine plays at the note),
// which is what loops; the drawn stroke stays as a faint outline until the
// next stroke. How close, what the chip uses and what it costs, and the
// next two ways (a click makes one the chosen way). The workings are
// App.analysis.drawWave (src/analysis/draw-wave.js), loaded on first use.
// Used by Make a sound (Simple) and the Sound stage (Pro).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var POINTS = 256;              // the cycle as 256 heights, -1 to 1 [A: finer than any drawing hand]
  var HIGH = 16;                 // Blocks: the chip's 16 volume levels (SND-025)
  var ACROSS = [8, 16, 32];      // Blocks: 8, 16 or 32 across, 16 at first (SND-025)
  var NOTES = [36, 84];          // the notes offered, C2 to C6 [A: where the chip's buzz stays near in tune]
  var START_NOTE = 48;           // C3 [A: in the range where every way is in tune within 35 cents, draw-wave.js]
  var SETTLE_MS = 250;           // the line moves to the chip's copy over a quarter of a second (D0k, 30 November 2026)
  var STARTS = ['square', 'sawtooth', 'triangle'];
  var TOOLS = ['freehand', 'line', 'blocks'];
  var HISTORY = 50;              // strokes that can be taken back [A]

  // api: { machine(), noteName(n), audio() -> Promise of an AudioContext,
  //        busy() -> whether another part uses the buzz, changed(result) }
  // -> { element, reset(), result(), stop(), tool(), wave(), ... }
  function createDrawWave(doc, api) {
    var h = ui.h, t = ui.t;
    var A = function () { return App.analysis; };
    var win = doc.defaultView;
    var wave = null;               // the settled shape: POINTS heights, -1 to 1
    var shown = null;              // what the box shows now (moves to `wave` while settling)
    var outline = null;            // what was drawn, kept faint until the next stroke
    var blocks = null;             // Blocks: one level 0 to 15 a column
    var shownCols = null;          // Blocks: the height each column shows now, -1 to 1
    var across = 16;
    var tool = 'freehand';
    var note = START_NOTE;
    var result = null;
    var playing = null;            // { source }
    var working = false;
    var history = [];              // each stroke's starting point, so Undo takes a stroke and its settling together
    var anim = null;

    function machine() { return api.machine ? api.machine() : undefined; }
    // The chip's own volume curve as heights: level 0 is the bottom, 15 the top.
    function levels() { return A().chipLevels(machine() || App.core.machines.listed()[0].id).map(function (v) { return 2 * v - 1; }); }
    function nearestLevel(v) {
      var lv = levels();
      var best = 0;
      for (var l = 1; l < HIGH; l++) if (Math.abs(lv[l] - v) < Math.abs(lv[best] - v)) best = l;
      return best;
    }

    // ---- starts and tools, as the app's segmented buttons
    function segment(group, id, label, help, click) {
      return h(doc, 'button', { class: 'segment draw-' + group, type: 'button', role: 'radio', ['data-' + group]: id, 'aria-checked': 'false', 'data-help': help, text: label, on: { click: click } });
    }
    var startButtons = STARTS.map(function (s) { return segment('start', s, t('draw.start.' + s), 'draw.start.' + s, function () { start(s); }); });
    var startRow = h(doc, 'div', { class: 'draw-row draw-starts' }, [
      h(doc, 'span', { class: 'draw-row-label', text: t('draw.starts') }),
      h(doc, 'div', { class: 'segments', role: 'radiogroup', 'aria-label': t('draw.starts') }, startButtons)
    ]);
    var acrossButtons = ACROSS.map(function (n) {
      return h(doc, 'button', { class: 'segment draw-across', type: 'button', role: 'radio', 'data-across': String(n), 'aria-checked': String(n === across), 'data-help': 'draw.across',
        text: String(n), on: { click: function () { setAcross(n); } } });
    });
    var acrossPick = h(doc, 'div', { class: 'segments draw-across-group', role: 'radiogroup', 'aria-label': t('draw.across'), 'data-help': 'draw.across' }, acrossButtons);
    var toolButtons = TOOLS.map(function (k) { return segment('tool', k, t('draw.tool.' + k), 'draw.tool.' + k, function () { setTool(k); }); });
    var toolRow = h(doc, 'div', { class: 'draw-row draw-tools' }, [
      h(doc, 'span', { class: 'draw-row-label', text: t('draw.tools') }),
      h(doc, 'div', { class: 'segments', role: 'radiogroup', 'aria-label': t('draw.tools') }, toolButtons), acrossPick
    ]);
    function mark(buttons, attr, id) {
      buttons.forEach(function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-' + attr) === id)); });
    }

    // ---- the box
    var canvas = h(doc, 'canvas', { class: 'draw-box', width: '960', height: '400', role: 'img', 'aria-label': t('draw.box'), 'data-help': 'draw.box' });
    var lineFrom = null;
    var last = null;
    var stroking = false;
    function at(event) {
      var r = canvas.getBoundingClientRect();
      var x = Math.max(0, Math.min(0.999999, (event.clientX - r.left) / r.width));
      var y = Math.max(-1, Math.min(1, 1 - 2 * (event.clientY - r.top) / r.height));
      return { x: x, y: y };
    }
    function setRange(x0, y0, x1, y1) {
      if (x1 < x0) { var tx = x0; x0 = x1; x1 = tx; var ty = y0; y0 = y1; y1 = ty; }
      var i0 = Math.floor(x0 * POINTS);
      var i1 = Math.floor(x1 * POINTS);
      for (var i = i0; i <= i1; i++) wave[i] = i1 === i0 ? y1 : y0 + (y1 - y0) * (i - i0) / (i1 - i0);
    }
    function setBlock(p) {
      var col = Math.floor(p.x * across);
      blocks[col] = nearestLevel(p.y);
      wave = fromBlocks();
    }
    function snapshot() { return { wave: wave.slice(), blocks: blocks ? blocks.slice() : null, across: across, outline: outline ? outline.slice() : null }; }
    function remember() { history.push(snapshot()); if (history.length > HISTORY) history.shift(); }
    canvas.addEventListener('pointerdown', function (e) {
      if (!wave) start('square', true);
      e.preventDefault();
      var wasPlaying = !!playing;
      stop();
      stroking = true;
      stopAnim();
      remember();
      outline = null;
      shown = wave.slice();
      shownCols = null;
      canvas.wasPlaying = wasPlaying;
      try { canvas.setPointerCapture(e.pointerId); } catch { /* a pointer that cannot be held still draws */ }
      var p = at(e);
      if (tool === 'line') { lineFrom = p; return; }
      if (tool === 'blocks') setBlock(p);
      else { setRange(p.x, p.y, p.x, p.y); last = p; }
      shown = wave.slice();
      paint();
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!stroking || !(e.buttons & 1)) return;
      var p = at(e);
      if (tool === 'blocks') { setBlock(p); shown = wave.slice(); paint(); return; }
      if (tool === 'line') { if (lineFrom) paint(lineFrom, p); return; }
      if (last) setRange(last.x, last.y, p.x, p.y);
      last = p;
      shown = wave.slice();
      paint();
    });
    function finish(e) {
      if (!stroking) return;
      stroking = false;
      if (tool === 'line' && lineFrom) { var p = at(e); setRange(lineFrom.x, lineFrom.y, p.x, p.y); lineFrom = null; }
      last = null;
      outline = wave.slice();
      var again = canvas.wasPlaying;
      canvas.wasPlaying = false;
      drawn(true).then(function () { if (again && result) loop(); });
    }
    canvas.addEventListener('pointerup', finish);
    canvas.addEventListener('pointercancel', function () {
      if (!stroking) return;
      stroking = false;
      lineFrom = null; last = null;
      var back = history.pop();
      if (back) restore(back); else paint();
    });

    // Blocks: a level for each column, and back.
    function fromBlocks() {
      var lv = levels();
      var out = [];
      for (var i = 0; i < POINTS; i++) out.push(lv[blocks[Math.floor(i * across / POINTS)]]);
      return out;
    }
    function columnsOf(from) {
      var out = [];
      for (var c = 0; c < across; c++) {
        var sum = 0;
        var a = Math.floor(c * POINTS / across);
        var b = Math.floor((c + 1) * POINTS / across);
        for (var i = a; i < b; i++) sum += from[i];
        out.push(sum / (b - a));
      }
      return out;
    }
    function toBlocks(from) { return columnsOf(from).map(nearestLevel); }

    function css(name, fallback) {
      var v = win.getComputedStyle(canvas).getPropertyValue(name);
      return v && v.trim() ? v.trim() : fallback;
    }
    // The canvas keeps the pixels the page gives it, so lines stay sharp.
    function fit() {
      var r = canvas.getBoundingClientRect();
      var ratio = win.devicePixelRatio || 1;
      var w = Math.max(240, Math.round(r.width * ratio));
      var ht = Math.round(w * 5 / 12);
      if (r.width > 0 && (canvas.width !== w || canvas.height !== ht)) { canvas.width = w; canvas.height = ht; }
    }
    function paint(from, to) {
      var g = canvas.getContext && canvas.getContext('2d');
      if (!g) return;
      fit();
      var w = canvas.width;
      var ht = canvas.height;
      var y = function (v) { return (1 - v) / 2 * ht; };
      g.clearRect(0, 0, w, ht);
      g.strokeStyle = css('--draw-grid', '#3a3f4b');
      g.lineWidth = 1;
      g.globalAlpha = 0.6;
      g.beginPath();
      if (tool === 'blocks') {
        for (var c = 1; c < across; c++) { g.moveTo(Math.round(c * w / across) + 0.5, 0); g.lineTo(Math.round(c * w / across) + 0.5, ht); }
        levels().forEach(function (v) { g.moveTo(0, Math.round(y(v)) + 0.5); g.lineTo(w, Math.round(y(v)) + 0.5); });
      } else {
        for (var q = 1; q < 4; q++) { g.moveTo(Math.round(q * w / 4) + 0.5, 0); g.lineTo(Math.round(q * w / 4) + 0.5, ht); }
      }
      g.stroke();
      g.globalAlpha = 1;
      // The middle line.
      g.strokeStyle = css('--draw-grid', '#3a3f4b');
      g.beginPath(); g.moveTo(0, Math.round(ht / 2) + 0.5); g.lineTo(w, Math.round(ht / 2) + 0.5); g.stroke();
      if (!wave) return;
      var ink = css('--draw-ink', '#e8b84a');
      var scale = Math.max(1, w / 480);
      if (tool === 'blocks' && blocks) {
        // Filled blocks, each column from the middle line up or down to its height.
        var cols = shownCols || blocks.map(function (l) { return levels()[l]; });
        g.fillStyle = ink;
        for (var b = 0; b < across; b++) {
          var x0 = Math.round(b * w / across) + 1;
          var x1 = Math.round((b + 1) * w / across) - 1;
          var yTop = Math.min(y(cols[b]), ht / 2);
          var yBottom = Math.max(y(cols[b]), ht / 2);
          g.fillRect(x0, yTop, x1 - x0, Math.max(1, yBottom - yTop));
        }
      }
      // What was drawn, faint, until the next stroke.
      if (outline) {
        g.globalAlpha = 0.4;
        g.strokeStyle = css('--line-control', '#8a90a0');
        g.lineWidth = 2 * scale;
        trace(g, outline, w, y);
        g.globalAlpha = 1;
      }
      if (tool !== 'blocks') {
        g.strokeStyle = ink;
        g.lineWidth = 2 * scale;
        trace(g, shown || wave, w, y);
      }
      if (from && to) {
        g.setLineDash([6 * scale, 4 * scale]);
        g.strokeStyle = ink;
        g.lineWidth = 2 * scale;
        g.beginPath();
        g.moveTo(from.x * w, y(from.y));
        g.lineTo(to.x * w, y(to.y));
        g.stroke();
        g.setLineDash([]);
      }
    }
    function trace(g, points, w, y) {
      g.beginPath();
      for (var i = 0; i < points.length; i++) {
        var px = i * w / points.length;
        if (i === 0) g.moveTo(px, y(points[i])); else g.lineTo(px, y(points[i]));
      }
      g.lineTo(w, y(points[0]));
      g.stroke();
    }

    // The line, and each block's height, move from where they are to the chip's copy.
    function stopAnim() {
      if (anim) { if (win.cancelAnimationFrame) win.cancelAnimationFrame(anim.frame); anim = null; }
      element.removeAttribute('data-settling');
    }
    function settleTo(target, cols) {
      stopAnim();
      var from = (shown || wave).slice();
      var fromCols = shownCols ? shownCols.slice() : (blocks ? columnsOf(from) : null);
      wave = target.slice();
      if (!win.requestAnimationFrame) { shown = wave.slice(); shownCols = null; paint(); return; }
      element.setAttribute('data-settling', 'true');
      var began = null;
      var step = function (now) {
        if (began === null) began = now;
        var k = Math.min(1, (now - began) / SETTLE_MS);
        var e = k * k * (3 - 2 * k);
        shown = from.map(function (v, i) { return v + (wave[i] - v) * e; });
        if (cols && fromCols) shownCols = fromCols.map(function (v, i) { return v + (cols[i] - v) * e; });
        paint();
        if (k < 1) anim.frame = win.requestAnimationFrame(step);
        else { shown = wave.slice(); shownCols = null; anim = null; element.removeAttribute('data-settling'); paint(); }
      };
      anim = { frame: win.requestAnimationFrame(step) };
    }

    // ---- the note and the one loop
    var notePick = h(doc, 'select', { id: 'draw-note', class: 'field draw-note', 'aria-label': t('draw.note'), 'data-help': 'draw.note',
      on: { change: function () { note = Number(notePick.value); drawn(!!outline); } } });
    for (var n = NOTES[0]; n <= NOTES[1]; n++) notePick.appendChild(h(doc, 'option', { value: String(n), text: api.noteName ? api.noteName(n) : String(n) }));
    notePick.value = String(note);
    var hearChip = h(doc, 'button', { class: 'button draw-hear', type: 'button', 'data-hear': 'chip', 'data-help': 'draw.hear.chip', 'aria-pressed': 'false',
      on: { click: function () { loop(); } } }, [ui.icon ? ui.icon(doc, 'play', 14) : null, h(doc, 'span', { text: t('draw.hear.chip') })]);
    var undoButton = h(doc, 'button', { class: 'button draw-undo', type: 'button', 'data-help': 'draw.undo', disabled: true, text: t('draw.undo'),
      'aria-keyshortcuts': 'Control+Z', on: { click: function () { undo(); } } });
    var hearRow = h(doc, 'div', { class: 'draw-row draw-hear-row' }, [
      h(doc, 'label', { class: 'draw-row-label', for: 'draw-note', text: t('draw.note') }), notePick, hearChip, undoButton
    ]);

    // ---- what the chip makes of it
    var close = h(doc, 'div', { class: 'draw-close', 'data-help': 'draw.close' });
    var uses = h(doc, 'p', { class: 'draw-uses', 'data-help': 'draw.uses' });
    var others = h(doc, 'ul', { class: 'draw-others' });
    var warn = h(doc, 'p', { class: 'draw-warn' });
    var answer = h(doc, 'div', { class: 'draw-answer', 'aria-live': 'polite' }, [close, uses, others, warn]);

    var element = h(doc, 'div', { class: 'note-card draw-wave' }, [startRow, toolRow, canvas, hearRow, answer]);
    element.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); e.stopPropagation(); undo(); }
    });

    function wayWords(w) {
      var shape = w.shape === undefined ? '' : t('buzz.shape.' + w.shape);
      if (w.id === 'tone' || w.id === 'tone+hiss') return t('draw.way.' + w.id);
      if (w.id === 'octave' || w.id === 'fifth') return t('draw.way.' + w.id, { shape: shape });
      return t(/\+tone$/.test(w.id) ? 'draw.way.buzz-tone' : 'draw.way.buzz', { shape: shape });
    }
    function show() {
      ui.clear(others);
      warn.textContent = '';
      if (!result) { close.textContent = ''; uses.textContent = wave ? t('draw.flat') : ''; return; }
      var best = result.best;
      close.textContent = t('draw.close', { n: best.closeness });
      uses.textContent = t('draw.uses', { way: wayWords(best), cost: t('draw.cost.' + best.cost) });
      result.ways.filter(function (w) { return w.id !== best.id; }).slice(0, 2).forEach(function (w) {
        var label = t('draw.other', { way: wayWords(w), n: w.closeness });
        others.appendChild(h(doc, 'li', {}, [h(doc, 'button', { class: 'draw-other', type: 'button', 'data-way': w.id, 'data-help': 'draw.other', text: label,
          on: { click: function () { choose(w.id); } } })]));
      });
      var lines = [];
      if (result.standIn) lines.push(t('draw.stand-in'));
      // Past the buzz tuning limit a song plays the Lite: said in one line,
      // in place of how far out the buzz is.
      if (result.liteForTune) lines.push(t('buzz.out-of-tune-lite'));
      else if (result.outOfTune) lines.push(t('draw.out-of-tune', { cents: Math.abs(best.cents) }));
      warn.textContent = lines.join(' ');
    }

    // The drawing changed: find the chip's way again; when it came from a
    // stroke, settle the box into that way's shape. -> the result.
    function drawn(settle) {
      undoButton.disabled = !history.length;
      if (!wave) { paint(); return Promise.resolve(null); }
      working = true;
      element.setAttribute('data-working', 'true');
      return App.load('analysis').then(function () {
        var r = A().drawWave(wave, { note: note, machine: machine(), buzzBusy: api.busy ? api.busy() : false });
        result = r.ok ? r : null;
        working = false;
        element.removeAttribute('data-working');
        show();
        if (result && settle) settleInto(result.best); else { shown = wave.slice(); shownCols = null; paint(); }
        undoButton.disabled = !history.length;
        if (api.changed) api.changed(result);
        return result;
      });
    }
    // The chosen way's shape: the box and the columns move to it.
    function settleInto(way) {
      if (!way.cycle) { shown = wave.slice(); paint(); return; }
      var cols = null;
      if (blocks) { blocks = toBlocks(way.cycle); var lv = levels(); cols = blocks.map(function (l) { return lv[l]; }); }
      settleTo(way.cycle, cols);
    }
    function choose(id) {
      if (!result) return null;
      var next = A().chooseWay(result, id);
      if (!next) return null;
      result = next;
      show();
      settleInto(result.best);
      if (api.changed) api.changed(result);
      loop(true);
      return result;
    }

    function undo() {
      var back = history.pop();
      if (!back) return false;
      stop();
      restore(back);
      return true;
    }
    function restore(back) {
      stopAnim();
      wave = back.wave.slice();
      blocks = back.blocks ? back.blocks.slice() : null;
      across = back.across;
      markAcross();
      outline = back.outline;
      shown = wave.slice();
      shownCols = null;
      drawn(false);
    }

    function stop() {
      if (playing) { try { playing.source.stop(); } catch { /* already stopped */ } }
      playing = null;
      hearChip.setAttribute('aria-pressed', 'false');
    }
    // Plays the chip's copy on a loop; `again` plays it afresh instead of stopping it.
    function loop(again) {
      var was = !!playing;
      stop();
      if ((was && !again) || !result || !api.audio) return;
      var rec = result.ours;
      hearChip.setAttribute('aria-pressed', 'true');
      api.audio().then(function (ctx) {
        // The steady middle of the recording, looped on whole cycles of the note.
        var hz = App.core.noteToFrequency(note);
        var cycle = rec.rate / hz;
        var from = Math.round(Math.ceil(rec.samples.length * 0.2 / cycle) * cycle);
        var count = Math.max(1, Math.floor((rec.samples.length * 0.6) / cycle));
        var to = Math.round(from + count * cycle);
        var buffer = ctx.createBuffer(1, to - from, rec.rate);
        buffer.getChannelData(0).set(rec.samples.subarray(from, to));
        var source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.connect(ctx.destination);
        source.start();
        if (hearChip.getAttribute('aria-pressed') === 'true') playing = { source: source }; else source.stop();
      }, function () { hearChip.setAttribute('aria-pressed', 'false'); });
    }

    function start(kind, quiet) {
      if (wave) remember();
      stopAnim();
      wave = A().startWave(kind, POINTS, machine());
      outline = null;
      blocks = tool === 'blocks' ? toBlocks(wave) : (blocks || toBlocks(wave));
      if (tool === 'blocks') wave = fromBlocks();
      shown = wave.slice();
      shownCols = null;
      mark(startButtons, 'start', kind);
      if (!quiet) return drawn(false);
      paint();
      return Promise.resolve(null);
    }
    function setTool(k) {
      tool = k;
      mark(toolButtons, 'tool', k);
      acrossPick.hidden = k !== 'blocks';
      stopAnim();
      if (wave && k === 'blocks') { remember(); blocks = toBlocks(wave); wave = fromBlocks(); shown = wave.slice(); shownCols = null; return drawn(true); }
      shownCols = null;
      shown = wave ? wave.slice() : null;
      paint();
      return Promise.resolve(result);
    }
    function markAcross() { mark(acrossButtons, 'across', String(across)); }
    function setAcross(n) {
      across = n;
      markAcross();
      if (wave) { remember(); stopAnim(); blocks = toBlocks(wave); wave = fromBlocks(); shown = wave.slice(); shownCols = null; return drawn(true); }
      paint();
      return Promise.resolve(result);
    }
    acrossPick.hidden = true;
    mark(toolButtons, 'tool', tool);

    function reset() {
      stop();
      stopAnim();
      result = null;
      history = [];
      wave = null;
      outline = null;
      tool = 'freehand';
      across = 16;
      markAcross();
      mark(startButtons, 'start', '');
      setTool('freehand');
      return App.load('analysis').then(function () { return start('square'); });
    }

    var self = {
      element: element,
      reset: reset,
      start: start,
      setTool: setTool,
      setAcross: setAcross,
      choose: choose,
      undo: undo,
      result: function () { return result; },
      working: function () { return working; },
      stop: stop,
      tool: function () { return tool; },
      // The settled shape: what the chip plays, one cycle.
      wave: function () { return wave ? wave.slice() : null; },
      drawing: function () { return outline ? outline.slice() : null; },
      blocks: function () { return blocks ? blocks.slice() : null; },
      wayWords: wayWords
    };
    element.drawWave = self;
    return self;
  }

  ui.createDrawWave = createDrawWave;
})();
