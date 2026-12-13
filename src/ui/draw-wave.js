// SPDX-License-Identifier: GPL-3.0-or-later
// Draw a wave (SND-025, SND-032, docs/design/draw-a-wave.md): 1 The tone,
// by Pick (the chip's real choices as cards), Blocks (a grid the columns
// settle on) or Line (straight lines that settle when the stroke ends); 2 How
// it changes, drawn in blocks the chip plays exactly (loudness, pitch, hiss,
// the square's steps, the buzz's pitch), with a straight-line helper, ready-
// made shapes and the markers that start the buzz again; and "You hear",
// the whole sound as the chip plays it. There is no freehand drawing. The
// model is draw-wave-model.js; the workings that match a drawn cycle to the
// chip's closest way are App.analysis.drawWave (loaded on first use).
// Used by Make a sound (Simple) and the Instrument Studio (Pro).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var POINTS = 256;              // the cycle as 256 heights, -1 to 1 [A: finer than any drawing hand]
  var HIGH = 16;                 // Blocks: the chip's 16 volume levels
  var ACROSS = [8, 16, 32];
  var NOTES = [['low', 36], ['middle', 60], ['high', 84]];   // Low C2, Middle C4, High C6
  var SETTLE_MS = 250;           // the line moves to the chip's copy over a quarter of a second (D0k, 30 November 2026)
  var HISTORY = 50;              // steps that can be taken back [A]
  var ROW_PX = { loud: 96, pitch: 26, hiss: 34, square: 24, buzz: 56 };   // strip heights [A: from the boards, 1440 wide]
  var ROW_WAITS = 44;            // the loudness strip while the buzz is its own loudness: nothing to draw, so it gives its room to the rest [A: from board desktop-99]
  var PRO_NOTE = { low: 'C-2', middle: 'C-4', high: 'C-6' };
  var RATE = 44100;              // the sample rate the sound is rendered and heard at [P: the CD rate, the one the analysis uses]
  var CLIP = { value: null };    // the drawn wave last copied, for this window
  // Help ids: the design side writes the text for the new ones.
  function hid(id) { return id; }    // the drawn wave last copied, for this window

  function createDrawWave(doc, api) {
    var h = ui.h, t = ui.t;
    var M = ui.drawWaveModel;
    var A = function () { return App.analysis; };
    var win = doc.defaultView;
    var core = App.core;

    var d = M.blank();
    var shapeName = 'pluck';       // the ready-made shape the sound started from: "My pluck"
    var before = M.copy(d);
    var history = [];
    var note = 60;
    var version = 'now';
    var result = null;             // the last answer of Blocks or Line: App.analysis.drawWave
    var wave = null, shown = null, outline = null, blocks = null, shownCols = null, across = 16;
    var stripTool = 'blocks';
    var traces = {};               // each strip's last stroke, kept faint until the next
    var selected = -1;             // the restart marker chosen
    var recs = { now: null, before: null };
    var playing = null;
    var working = false;
    var anim = null;
    var timer = null;
    var ready = Promise.resolve();

    function simple() { return ui.view ? ui.view() === 'simple' : false; }
    function chip() { return api.chip ? api.chip() : 'AY'; }
    function ym() { return M.stepsOf(chip()) === M.YM_STEPS; }
    function machine() { return api.machine ? api.machine() : undefined; }
    function fps() { return core.frameRate(machine() || core.machines.listed()[0].id); }
    function snap() { return M.copy(d); }
    function remember() { history.push(snap()); if (history.length > HISTORY) history.shift(); undo.disabled = false; }
    function levels() { return A().chipLevels(machine() || core.machines.listed()[0].id).map(function (v) { return 2 * v - 1; }); }
    function nearestLevel(v) {
      var lv = levels(), best = 0;
      for (var l = 1; l < HIGH; l++) if (Math.abs(lv[l] - v) < Math.abs(lv[best] - v)) best = l;
      return best;
    }
    function sec2(n) { return (Math.round(n * 100) / 100).toFixed(2); }

    // ---- small builders
    function segs(cls, label, items, current, pick, help) {
      var box = h(doc, 'div', { class: 'segments ' + cls + '-group', role: 'radiogroup', 'aria-label': label });
      items.forEach(function (it) {
        box.appendChild(h(doc, 'button', {
          class: 'segment ' + cls, type: 'button', role: 'radio', ['data-' + cls.replace(/^draw-/, '')]: it.id,
          'aria-checked': String(it.id === current), 'data-help': hid(help || ('draw.' + cls.replace(/^draw-/, ''))), text: it.label,
          on: { click: function () { pick(it.id); } }
        }));
      });
      return box;
    }
    function label(text, cls) { return h(doc, 'span', { class: 'draw-row-label' + (cls ? ' ' + cls : ''), text: text }); }
    function head(no, text, hint) {
      return h(doc, 'div', { class: 'draw-head-line' }, [
        h(doc, 'span', { class: 'draw-no', text: String(no) }), h(doc, 'span', { class: 'draw-head-title', text: text }),
        hint ? h(doc, 'span', { class: 'draw-head-hint', text: hint }) : null
      ]);
    }
    function wayName(id) { return t('draw.card.' + id); }
    function wayCost(id) { return t('draw.card.' + id + '.cost'); }

    // ---- the head
    var title = h(doc, 'span', { class: 'draw-title', text: t('draw.title') });
    var nameEl = h(doc, 'span', { class: 'draw-name' });
    var toast = h(doc, 'div', { class: 'draw-toast', role: 'status', hidden: true });
    var menuButton = h(doc, 'button', { class: 'icon-button draw-menu-button', type: 'button', 'aria-label': t('draw.menu'), 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'data-help': hid('draw.menu'), text: '...',
      on: { click: function () { toggleMenu(); } } });
    var menu = h(doc, 'div', { class: 'draw-menu', role: 'menu', hidden: true });
    var headRow = h(doc, 'div', { class: 'draw-title-row' }, [title, nameEl, menuButton]);
    // The window's size class: the boards lay Draw a wave out three ways (desktop, tablet, phone).
    function size() { var a = doc.getElementById('app'); return (a && a.getAttribute('data-layout')) || 'desktop'; }
    var tab = 'tone';              // the phone's tabs: The tone, then one strip at a time
    var backButton = h(doc, 'button', { class: 'icon-button draw-back', type: 'button', 'aria-label': t('draw.back'), 'data-help': hid('draw.back'),
      on: { click: function () { if (api.back) api.back(); } } }, [ui.icon ? ui.icon(doc, 'left', 16) : null]);
    function modeSegs() {
      return segs('draw-mode', t('draw.tone'), ['pick', 'blocks', 'line'].map(function (m) { return { id: m, label: t('draw.mode.' + m) }; }), d.mode, setMode, 'draw.mode');
    }
    function phoneTabs() {
      var list = ['tone'].concat(M.stripsOf(d));
      if (list.indexOf(tab) < 0) tab = 'tone';
      return segs('draw-tab', t('draw.tabs'), list.map(function (k) { return { id: k, label: k === 'tone' ? t('draw.tone') : t('draw.strip.' + k) }; }), tab,
        function (k) { tab = k; root.setAttribute('data-tab', k); renderHead(); paintStrips(); }, 'draw.tab');
    }
    // The head: desktop has the title and the name; a tablet adds Back, the mode and the buttons of the job; a phone has tabs.
    function renderHead() {
      var sz = size();
      ui.clear(headRow);
      if (sz !== 'desktop' && api.back) headRow.appendChild(backButton);
      if (sz === 'phone') {
        headRow.appendChild(phoneTabs());
        if (tab === 'tone') headRow.appendChild(modeSegs());
        headRow.appendChild(h(doc, 'span', { class: 'draw-grow' }));
        headRow.appendChild(menuButton);
      } else {
        headRow.appendChild(title); headRow.appendChild(nameEl); headRow.appendChild(menuButton);
        if (sz === 'tablet') { headRow.appendChild(modeSegs()); headRow.appendChild(h(doc, 'span', { class: 'draw-grow' })); headRow.appendChild(undo); headRow.appendChild(endSlot); }
      }
      root.setAttribute('data-size', sz);
      root.setAttribute('data-tab', sz === 'phone' ? tab : 'all');
    }
    function soundName() { return (api.name && api.name()) || t('draw.name', { shape: t('draw.shape.' + shapeName).toLowerCase() }); }
    function say(text) {
      toast.textContent = text;
      toast.hidden = false;
      win.clearTimeout(say.timer);
      say.timer = win.setTimeout(function () { toast.hidden = true; }, 4000);
    }
    function toggleMenu(open) {
      var show = open === undefined ? menu.hidden : open;
      menu.hidden = !show;
      menuButton.setAttribute('aria-expanded', String(show));
      if (!show) return;
      ui.clear(menu);
      var keep = size() === 'phone' ? endSlot.querySelector('.make-keep') : null;
      if (keep) menu.appendChild(h(doc, 'button', { class: 'draw-menu-item draw-keep-item', type: 'button', role: 'menuitem', disabled: keep.disabled, text: keep.textContent,
        on: { click: function () { toggleMenu(false); keep.click(); } } }));
      menu.appendChild(h(doc, 'button', { class: 'draw-menu-item draw-copy', type: 'button', role: 'menuitem', 'aria-keyshortcuts': 'Control+C', text: t('draw.copy'),
        on: { click: function () { toggleMenu(false); copyWave(); } } }));
      var clip = CLIP.value;
      menu.appendChild(h(doc, 'button', { class: 'draw-menu-item draw-paste', type: 'button', role: 'menuitem', 'aria-keyshortcuts': 'Control+V', disabled: !clip,
        text: clip ? t('draw.paste', { name: clip.name || t('draw.name.default') }) : t('draw.paste.none'),
        on: { click: function () { toggleMenu(false); pasteWave(); } } }));
    }
    function copyWave() {
      CLIP.value = M.exportDrawn(d, soundName());
      try { if (win.navigator.clipboard && win.navigator.clipboard.writeText) win.navigator.clipboard.writeText(JSON.stringify(CLIP.value)).catch(function () { /* the in-window copy still works */ }); } catch { /* the in-window copy still works */ }
      say(t('draw.copied', { name: soundName() }));
      return true;
    }
    function pasteWave() {
      var clip = CLIP.value;
      var got = clip ? M.importDrawn(JSON.parse(JSON.stringify(clip))) : null;
      if (!got) { say(t('draw.paste.refused')); return false; }
      remember();
      d = got;
      selected = -1; wave = null; result = null; blocks = null;
      renderAll();
      change(true);
      say(t('draw.pasted', { name: clip.name || t('draw.name.default') }));
      return true;
    }

    // ---- 1 The tone
    var toneBox = h(doc, 'section', { class: 'draw-section draw-tone', 'aria-label': t('draw.tone') });
    var changesBox = h(doc, 'section', { class: 'draw-section draw-changes', 'aria-label': t('draw.changes') });

    function thumb(id) {
      var w = M.way(id);
      var steps = ym() ? M.YM_STEPS : HIGH;
      var c = h(doc, 'canvas', { class: 'draw-thumb', width: '120', height: '56', 'aria-hidden': 'true' });
      var g = c.getContext && c.getContext('2d');
      if (!g) return c;
      var ink = css('--draw-ink', '#e8b84a');
      var green = css('--draw-buzz', '#52c7a0');
      var n = 24, bw = 120 / n;
      for (var i = 0; i < n; i++) {
        var x = i / n, v;
        if (w.level) v = [1, 0.85, 0.2, 0.1, 0.1, 0.6, 0.4, 0.1][i % 8];
        else if (w.once) v = id === 'once-rise-silent' ? Math.min(1, x * 1.6) * (x < 0.62 ? 1 : 0) : id === 'once-rise-hold' ? Math.min(1, x * 1.6) : id === 'once-fall-loud' ? (x < 0.62 ? 1 - x * 1.6 : 1) : (x < 0.62 ? 1 - x * 1.6 : 0);
        else if (w.slow) v = id === 'slow-triangle' ? 0.5 + 0.5 * Math.cos(x * Math.PI * 4) : (x * 3) % 1;
        else if (w.id === 'hiss') v = 0.4 + 0.6 * (((i * 7919) % 13) / 13);
        else if (w.shape === 8 || w.shape === 14 && false) v = 1 - x;
        else if (w.shape === 12) v = x;
        else if (w.shape === 10) v = x < 0.5 ? 1 - 2 * x : 2 * x - 1;
        else v = i % 2 ? 0 : 1;
        if (w.shape !== undefined && !w.slow && !w.once) v = Math.floor(v * (steps - 1)) / (steps - 1);
        g.fillStyle = w.hiss && w.shape === undefined ? '#9aa0ad' : (w.shape !== undefined || w.once || w.slow ? green : ink);
        if (w.id === 'square') { g.fillRect(i * bw, i % 2 ? 40 : 6, 3, i % 2 ? 10 : 44); continue; }
        var ht = Math.max(2, v * 48);
        g.fillRect(i * bw, 52 - ht, Math.max(2, bw - 1), ht);
        if (w.tone && w.shape !== undefined && i < 4) { g.fillStyle = ink; g.fillRect(i * bw, 4, Math.max(2, bw - 1), 6); }
      }
      return c;
    }
    function card(id) {
      var w = M.way(id);
      var on = d.way === id;
      return h(doc, 'button', { class: 'draw-card', type: 'button', role: 'radio', 'data-way': id, 'aria-checked': String(on), 'data-help': hid('draw.card'),
        on: { click: function () { pickWay(id); } } }, [
        thumb(id),
        h(doc, 'span', { class: 'draw-card-text' }, [h(doc, 'span', { class: 'draw-card-name', text: wayName(id) }), h(doc, 'span', { class: 'draw-card-cost' + (w.shape !== undefined || w.once ? ' buzz' : ''), text: wayCost(id) })])
      ]);
    }
    function renderTone() {
      ui.clear(toneBox);
      var top = h(doc, 'div', { class: 'draw-row draw-tone-head' }, [
        h(doc, 'span', { class: 'draw-no', text: '1' }), h(doc, 'span', { class: 'draw-head-title', text: t('draw.tone') }),
        size() === 'desktop' ? modeSegs() : null
      ]);
      toneBox.appendChild(top);
      if (d.mode === 'pick') {
        top.appendChild(segs('draw-page', t('draw.page'), [{ id: 'steady', label: t('draw.page.steady') }, { id: 'more', label: t('draw.page.more') }], d.page, function (p) { d.page = p; renderTone(); }, 'draw.page'));
        top.appendChild(h(doc, 'span', { class: 'draw-head-hint', text: t('draw.hint.' + d.page) }));
        var cards = h(doc, 'div', { class: 'draw-cards', role: 'radiogroup', 'aria-label': t('draw.tone') });
        M.GROUPS[d.page].forEach(function (g) {
          var ways = M.WAYS.filter(function (w) { return w.group === g; });
          cards.appendChild(h(doc, 'div', { class: 'draw-group draw-group-' + g, 'data-group': g, style: '--n:' + ways.length }, [
            h(doc, 'div', { class: 'draw-group-title', text: t('draw.group.' + g) }),
            h(doc, 'div', { class: 'draw-group-cards' }, ways.map(function (w) { return card(w.id); }))
          ]));
        });
        toneBox.appendChild(cards);
        var w = M.wayOf(d);
        if (M.repeating(w)) {
          var sits = M.sitsOf(d);
          toneBox.appendChild(h(doc, 'div', { class: 'draw-row draw-sits-row' }, [
            label(t('draw.sits')),
            segs('draw-sits', t('draw.sits'), ['note', 'octave', 'fifth', 'bell', 'metal'].map(function (k) { return { id: k, label: t('draw.sits.' + k) }; }), sits, function (k) { remember(); M.setSits(d, k); renderAll(); change(true); }, 'draw.sits'),
            label(t('draw.beat')),
            segs('draw-beat', t('draw.beat'), ['steady', 'slow', 'fast'].map(function (k) { return { id: k, label: t('draw.beat.' + k) }; }), d.beat, function (k) { remember(); M.setBeat(d, k); renderAll(); change(true); }, 'draw.beat'),
            simple() ? null : h(doc, 'label', { class: 'draw-ratio-label' }, [h(doc, 'span', { text: t('draw.ratio') }), h(doc, 'input', { class: 'field draw-ratio', type: 'number', min: '0.1', max: '8', step: '0.05', value: String(d.ratio), 'aria-label': t('draw.ratio'),
              on: { change: function (e) { var v = Number(e.target.value); if (v > 0) { remember(); d.ratio = v; d.free = [1, 2, 1.5].indexOf(v) === -1; renderAll(); change(true); } } } })]),
            h(doc, 'span', { class: 'draw-head-hint', text: t('draw.hint.sits') })
          ]));
          if (sits === 'bell' || sits === 'metal' || sits === 'free') toneBox.appendChild(h(doc, 'p', { class: 'draw-line-note draw-free-note', text: t('draw.free.note') }));
        }
        if (w.once) toneBox.appendChild(onceRow());
        if (w.slow) toneBox.appendChild(slowRow());
        if (ym() && d.page === 'steady') toneBox.appendChild(h(doc, 'p', { class: 'draw-line-note draw-ym-note', text: t('draw.ym.note') }));
        if (ym() && d.page === 'more') toneBox.appendChild(h(doc, 'p', { class: 'draw-line-note draw-ym-note', text: t('draw.ym.note') }));
        return;
      }
      // Blocks and Line: the box, and the chip's answer beside it.
      if (d.mode === 'blocks') {
        top.appendChild(label(t('draw.across')));
        top.appendChild(segs('draw-across', t('draw.across'), ACROSS.map(function (n) { return { id: String(n), label: String(n) }; }), String(across), function (n) { setAcross(Number(n)); }, 'draw.across'));
        top.appendChild(h(doc, 'span', { class: 'draw-head-hint', text: t('draw.hint.blocks') }));
      } else top.appendChild(h(doc, 'span', { class: 'draw-head-hint', text: t('draw.hint.line') }));
      toneBox.appendChild(h(doc, 'div', { class: 'draw-box-row' }, [boxWrap, answer]));
      if (d.mode === 'blocks' || d.mode === 'line') toneBox.appendChild(oncePlays());
      paintBox();
      showAnswer();
    }
    // The Plays once switch on Blocks and Line (SND-032): a drawn saw plays its shape once.
    function oncePlays() {
      var on = !!d.plays;
      return h(doc, 'label', { class: 'draw-plays', 'data-help': hid('draw.plays') }, [
        h(doc, 'input', { class: 'draw-plays-box', type: 'checkbox', checked: on, on: { change: function (e) { remember(); d.plays = !!e.target.checked; settleWay(); change(true); } } }),
        h(doc, 'span', { text: t('draw.plays') })
      ]);
    }
    function takesText() { return t('draw.takes', { n: sec2(d.seconds) }); }
    function onceRow() {
      return h(doc, 'div', { class: 'draw-row draw-once-row' }, [
        label(t('draw.takes.label')),
        h(doc, 'input', { class: 'field draw-takes-input', type: 'number', min: '0.01', max: '9', step: '0.01', value: sec2(d.seconds), 'aria-label': t('draw.takes.label'),
          on: { change: function (e) { var v = Number(e.target.value); if (v > 0) { remember(); d.seconds = Math.min(9, v); renderAll(); change(true); } } } }),
        h(doc, 'label', { class: 'draw-plays', 'data-help': hid('draw.strike') }, [
          h(doc, 'input', { class: 'draw-strike-box', type: 'checkbox', checked: !!d.strikeAgain, on: { change: function (e) { remember(); d.strikeAgain = !!e.target.checked; change(true); } } }),
          h(doc, 'span', { text: t('draw.strike') })])
      ]);
    }
    function slowRow() {
      var items = ['slow', 'medium', 'fast'].map(function (k) { return { id: k, label: t('draw.slow.' + k) }; });
      var cur = null;
      Object.keys(M.SLOW_SECONDS).forEach(function (k) { if (M.SLOW_SECONDS[k] === d.slow) cur = k; });
      return h(doc, 'div', { class: 'draw-row draw-slow-row' }, [
        label(t('draw.slow.label')),
        segs('draw-slow', t('draw.slow.label'), items, cur, function (k) { remember(); d.slow = M.SLOW_SECONDS[k]; renderAll(); change(true); }, 'draw.slow'),
        simple() ? null : h(doc, 'input', { class: 'field draw-slow-input', type: 'number', min: '0.05', max: '9', step: '0.05', value: String(d.slow), 'aria-label': t('draw.slow.seconds'),
          on: { change: function (e) { var v = Number(e.target.value); if (v > 0) { remember(); d.slow = Math.min(9, v); renderAll(); change(true); } } } })
      ]);
    }

    function pickWay(id) {
      remember();
      M.setWay(d, id);
      selected = -1;
      renderAll();
      change(true);
    }
    function setMode(m) {
      if (d.mode === m) return;
      d.mode = m;
      stopAnim();
      return App.load('analysis').then(function () {
        if (m !== 'pick' && !wave) startFromWay();
        renderAll();
        if (m !== 'pick') return settleWay(true);
        return null;
      });
    }
    // The box starts from the way the sound has now.
    function startFromWay() {
      var w = M.wayOf(d);
      var kind = w.shape === 8 ? 'sawtooth' : w.shape === 12 ? 'sawtooth' : w.shape === 10 ? 'triangle' : 'square';
      wave = A().startWave(kind, POINTS, machine());
      if (w.shape === 12) wave.reverse();
      blocks = toBlocks(wave);
      if (d.mode === 'blocks') wave = fromBlocks();
      shown = wave.slice(); shownCols = null; outline = null;
    }

    // ---- the box (Blocks and Line)
    var canvas = h(doc, 'canvas', { class: 'draw-box', width: '640', height: '267', role: 'img', 'aria-label': t('draw.box'), 'data-help': hid('draw.box') });
    var boxWrap = h(doc, 'div', { class: 'draw-box-wrap' }, [canvas]);
    var answer = h(doc, 'div', { class: 'draw-answer', 'aria-live': 'polite' });
    var lineFrom = null, stroking = false;
    function at(e) {
      var r = canvas.getBoundingClientRect();
      return { x: Math.max(0, Math.min(0.999999, (e.clientX - r.left) / r.width)), y: Math.max(-1, Math.min(1, 1 - 2 * (e.clientY - r.top) / r.height)) };
    }
    function setRange(x0, y0, x1, y1) {
      if (x1 < x0) { var tx = x0; x0 = x1; x1 = tx; var ty = y0; y0 = y1; y1 = ty; }
      var i0 = Math.floor(x0 * POINTS), i1 = Math.floor(x1 * POINTS);
      for (var i = i0; i <= i1; i++) wave[i] = i1 === i0 ? y1 : y0 + (y1 - y0) * (i - i0) / (i1 - i0);
    }
    function setBlock(p) { blocks[Math.floor(p.x * across)] = nearestLevel(p.y); wave = fromBlocks(); }
    function fromBlocks() {
      var lv = levels(), out = [];
      for (var i = 0; i < POINTS; i++) out.push(lv[blocks[Math.floor(i * across / POINTS)]]);
      return out;
    }
    function columnsOf(from) {
      var out = [];
      for (var c = 0; c < across; c++) {
        var sum = 0, a = Math.floor(c * POINTS / across), b = Math.floor((c + 1) * POINTS / across);
        for (var i = a; i < b; i++) sum += from[i];
        out.push(sum / (b - a));
      }
      return out;
    }
    function toBlocks(from) { return columnsOf(from).map(nearestLevel); }
    canvas.addEventListener('pointerdown', function (e) {
      if (d.mode === 'pick') return;
      if (!wave) startFromWay();
      e.preventDefault();
      stop(); stopAnim();
      stroking = true;
      remember();
      outline = null; shown = wave.slice(); shownCols = null;
      try { canvas.setPointerCapture(e.pointerId); } catch { /* a pointer that cannot be held still draws */ }
      var p = at(e);
      if (d.mode === 'line') { lineFrom = p; return; }
      setBlock(p);
      shown = wave.slice();
      paintBox();
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!stroking || !(e.buttons & 1)) return;
      var p = at(e);
      if (d.mode === 'blocks') { setBlock(p); shown = wave.slice(); paintBox(); return; }
      if (lineFrom) paintBox(lineFrom, p);
    });
    canvas.addEventListener('pointerup', function (e) {
      if (!stroking) return;
      stroking = false;
      if (d.mode === 'line' && lineFrom) { var p = at(e); setRange(lineFrom.x, lineFrom.y, p.x, p.y); lineFrom = null; }
      outline = wave.slice();
      settleWay(true);
    });
    canvas.addEventListener('pointercancel', function () {
      if (!stroking) return;
      stroking = false; lineFrom = null;
      var back = history.pop();
      if (back) { d = back; renderAll(); change(false); }
    });
    function css(name, fallback) {
      var v = win.getComputedStyle(canvas).getPropertyValue(name);
      return v && v.trim() ? v.trim() : fallback;
    }
    function fit(c, ratio) {
      var r = c.getBoundingClientRect();
      var dpr = win.devicePixelRatio || 1;
      var w = Math.max(240, Math.round(r.width * dpr));
      var ht = ratio ? Math.round(w * ratio) : Math.max(8, Math.round(r.height * dpr));
      if (r.width > 0 && (c.width !== w || c.height !== ht)) { c.width = w; c.height = ht; }
    }
    function paintBox(from, to) {
      var g = canvas.getContext && canvas.getContext('2d');
      if (!g || d.mode === 'pick') return;
      fit(canvas, 5 / 12);
      var w = canvas.width, ht = canvas.height;
      var y = function (v) { return (1 - v) / 2 * ht; };
      var ink = css('--draw-ink', '#e8b84a');
      var scale = Math.max(1, w / 480);
      g.clearRect(0, 0, w, ht);
      g.strokeStyle = css('--draw-grid', '#3a3f4b'); g.lineWidth = 1; g.globalAlpha = 0.6;
      g.beginPath();
      if (d.mode === 'blocks') {
        for (var c = 1; c < across; c++) { g.moveTo(Math.round(c * w / across) + 0.5, 0); g.lineTo(Math.round(c * w / across) + 0.5, ht); }
        levels().forEach(function (v) { g.moveTo(0, Math.round(y(v)) + 0.5); g.lineTo(w, Math.round(y(v)) + 0.5); });
      } else for (var q = 1; q < 4; q++) { g.moveTo(Math.round(q * w / 4) + 0.5, 0); g.lineTo(Math.round(q * w / 4) + 0.5, ht); }
      g.stroke(); g.globalAlpha = 1;
      g.beginPath(); g.moveTo(0, Math.round(ht / 2) + 0.5); g.lineTo(w, Math.round(ht / 2) + 0.5); g.stroke();
      if (!wave) return;
      if (d.mode === 'blocks' && blocks) {
        var lv = levels();
        var cols = shownCols || blocks.map(function (l) { return lv[l]; });
        var lost = result && result.best.cycle ? M.cannotFollow(blocks, toBlocks(result.best.cycle)) : [];
        for (var b = 0; b < across; b++) {
          var x0 = Math.round(b * w / across) + 1, x1 = Math.round((b + 1) * w / across) - 1;
          var yT = Math.min(y(cols[b]), ht / 2), yB = Math.max(y(cols[b]), ht / 2);
          g.fillStyle = lost.indexOf(b) >= 0 && !anim ? css('--draw-lost', '#6b6f78') : ink;
          g.fillRect(x0, yT, x1 - x0, Math.max(1, yB - yT));
        }
        if (!anim) {
          g.setLineDash([4 * scale, 3 * scale]); g.strokeStyle = css('--draw-cannot', '#e0556a'); g.lineWidth = 1.5 * scale;
          lost.forEach(function (b2) {
            var cx0 = Math.round(b2 * w / across) + 1, cx1 = Math.round((b2 + 1) * w / across) - 1;
            var drawnTop = y(lv[blocks[b2]]);
            g.strokeRect(cx0, Math.min(drawnTop, ht / 2), cx1 - cx0, Math.max(2, Math.abs(ht / 2 - drawnTop)));
          });
          g.setLineDash([]);
        }
      }
      if (outline && d.mode !== 'blocks') {
        g.globalAlpha = 0.4; g.strokeStyle = css('--line-control', '#8a90a0'); g.lineWidth = 2 * scale;
        trace(g, outline, w, y); g.globalAlpha = 1;
      }
      if (d.mode === 'line') { g.strokeStyle = ink; g.lineWidth = 2 * scale; trace(g, shown || wave, w, y); }
      if (from && to) {
        g.setLineDash([6 * scale, 4 * scale]); g.strokeStyle = ink; g.lineWidth = 2 * scale;
        g.beginPath(); g.moveTo(from.x * w, y(from.y)); g.lineTo(to.x * w, y(to.y)); g.stroke(); g.setLineDash([]);
      }
    }
    function trace(g, points, w, y) {
      g.beginPath();
      for (var i = 0; i < points.length; i++) { var px = i * w / points.length; if (i === 0) g.moveTo(px, y(points[i])); else g.lineTo(px, y(points[i])); }
      g.lineTo(w, y(points[0])); g.stroke();
    }
    function stopAnim() {
      if (anim) { if (win.cancelAnimationFrame) win.cancelAnimationFrame(anim.frame); anim = null; }
      root.removeAttribute('data-settling');
    }
    function settleTo(target, cols) {
      stopAnim();
      var from = (shown || wave).slice();
      var fromCols = shownCols ? shownCols.slice() : (blocks ? columnsOf(from) : null);
      wave = target.slice();
      if (!win.requestAnimationFrame) { shown = wave.slice(); shownCols = null; paintBox(); return; }
      root.setAttribute('data-settling', 'true');
      var began = null;
      var step = function (now) {
        if (began === null) began = now;
        var k = Math.min(1, (now - began) / SETTLE_MS), e = k * k * (3 - 2 * k);
        shown = from.map(function (v, i) { return v + (wave[i] - v) * e; });
        if (cols && fromCols) shownCols = fromCols.map(function (v, i) { return v + (cols[i] - v) * e; });
        paintBox();
        if (k < 1) anim.frame = win.requestAnimationFrame(step);
        else { shown = wave.slice(); shownCols = null; anim = null; root.removeAttribute('data-settling'); paintBox(); }
      };
      anim = { frame: win.requestAnimationFrame(step) };
    }

    // The chip's closest way to the drawn cycle (Blocks and Line): found,
    // made the way of the sound, and the box settles into its shape.
    function settleWay(settle) {
      if (!wave) return Promise.resolve(null);
      working = true;
      root.setAttribute('data-working', 'true');
      return App.load('analysis').then(function () {
        var r = A().drawWave(wave, { note: note, machine: machine(), buzzBusy: api.busy ? api.busy() : false });
        result = r.ok ? r : null;
        working = false;
        root.removeAttribute('data-working');
        if (result) {
          var id = M.wayFromAnalysis(result.best.id);
          if (id) { d.way = id; var w = M.way(id); if (w.ratio !== undefined) { d.ratio = w.ratio; d.free = false; } if (w.hiss) M.setWay(d, id); }
          if (d.plays) once();
          d.cycle = result.best.cycle;
          if (settle && result.best.cycle) {
            var cols = null;
            if (blocks && d.mode === 'blocks') { blocks = toBlocks(result.best.cycle); var lv = levels(); cols = blocks.map(function (l) { return lv[l]; }); }
            settleTo(result.best.cycle, cols);
          }
        } else if (wave) { shown = wave.slice(); }
        showAnswer();
        paintBox();
        change(false);
        return result;
      });
    }
    // Plays once: a drawn saw plays its shape once, falling or rising.
    function once() {
      var map = { 'saw-down': 'once-fall', 'saw-up': 'once-rise-silent', 'saw-down+tone': 'once-fall', 'saw-up+tone': 'once-rise-silent' };
      if (map[d.way]) d.way = map[d.way];
    }
    function setAcross(n) {
      across = n;
      if (wave) { remember(); stopAnim(); blocks = toBlocks(wave); wave = fromBlocks(); shown = wave.slice(); shownCols = null; renderTone(); return settleWay(true); }
      renderTone();
      return Promise.resolve(result);
    }
    function showAnswer() {
      ui.clear(answer);
      if (d.mode === 'pick') return;
      if (!result) { answer.appendChild(h(doc, 'p', { class: 'draw-uses', text: wave ? t('draw.flat') : '' })); return; }
      var best = result.best, far = M.isFar(best.closeness);
      var id = M.wayFromAnalysis(best.id) || d.way;
      answer.appendChild(h(doc, 'div', { class: 'draw-chip-plays', text: t('draw.chip.plays') }));
      answer.appendChild(h(doc, 'div', { class: 'draw-close' + (far ? ' far' : ''), 'data-help': hid('draw.close'), text: t('draw.close', { n: best.closeness }) }));
      answer.appendChild(h(doc, 'p', { class: 'draw-uses', 'data-help': hid('draw.uses') }, [h(doc, 'strong', { class: 'draw-way', text: wayName(id) }), h(doc, 'span', { class: 'draw-cost', text: ' ' + wayCost(id) })]));
      if (d.mode === 'blocks' && blocks) {
        answer.appendChild(h(doc, 'p', { class: 'draw-legend', text: t('draw.legend') }));
        var lost = result.best.cycle ? M.cannotFollow(blocks, toBlocks(result.best.cycle)) : [];
        if (lost.length) answer.appendChild(h(doc, 'p', { class: 'draw-cannot', text: t('draw.cannot', { n: lost.length }) }));
      }
      if (far) answer.appendChild(h(doc, 'p', { class: 'draw-far', text: t('draw.far', { n: best.closeness }) }));
      var list = result.ways.filter(function (w) { return !!M.wayFromAnalysis(w.id); });
      var shownWays = far ? list.slice(0, 3) : list.filter(function (w) { return w.id !== best.id; }).slice(0, 1);
      var row = h(doc, 'div', { class: 'draw-others' }, far ? [] : [h(doc, 'span', { class: 'draw-next', text: t('draw.next') })]);
      shownWays.forEach(function (w) {
        var wid = M.wayFromAnalysis(w.id);
        row.appendChild(h(doc, 'button', { class: 'draw-other' + (w.id === best.id ? ' chosen' : ''), type: 'button', 'data-way': wid, 'data-help': hid('draw.other'),
          text: t('draw.other', { way: wayName(wid), n: w.closeness }), on: { click: function () { choose(w.id); } } }));
      });
      answer.appendChild(row);
      var lines = [];
      if (result.standIn) lines.push(t('draw.stand-in'));
      if (result.liteForTune) lines.push(t('buzz.out-of-tune-lite'));
      else if (result.outOfTune) lines.push(t('draw.out-of-tune', { cents: Math.abs(best.cents) }));
      if (lines.length) answer.appendChild(h(doc, 'p', { class: 'draw-warn', text: lines.join(' ') }));
    }
    function choose(id) {
      if (!result) return null;
      var next = A().chooseWay(result, id);
      if (!next) return null;
      remember();
      result = next;
      var wid = M.wayFromAnalysis(id);
      if (wid) { M.setWay(d, wid); if (d.plays) once(); }
      if (result.best.cycle) {
        var cols = null;
        if (blocks && d.mode === 'blocks') { blocks = toBlocks(result.best.cycle); var lv = levels(); cols = blocks.map(function (l) { return lv[l]; }); }
        settleTo(result.best.cycle, cols);
      }
      showAnswer();
      change(true);
      return result;
    }

    // ---- 2 How it changes
    var strips = h(doc, 'div', { class: 'draw-strips' });
    var hearBox = h(doc, 'div', { class: 'draw-hearing' });
    var hint = h(doc, 'p', { class: 'draw-line-note draw-hint', hidden: true });
    var stripCanvas = {};
    function renderChanges() {
      ui.clear(changesBox);
      changesBox.appendChild(head(2, t('draw.changes'), t('draw.changes.hint')));
      var tools = segs('draw-strip-tool', t('draw.tools'), [{ id: 'blocks', label: t('draw.stool.blocks') }, { id: 'line', label: t('draw.stool.line') }], stripTool, function (k) { stripTool = k; renderChanges(); renderStrips(); }, 'draw.stool');
      var shapes = h(doc, 'div', { class: 'draw-shapes' }, [label(t('draw.shapes'))].concat(M.SHAPES.map(function (s) {
        return h(doc, 'button', { class: 'segment draw-shape', type: 'button', 'data-shape': s, 'data-help': hid('draw.shape'), text: t('draw.shape.' + s), on: { click: function () { remember(); M.preset(d, s); shapeName = s; nameEl.textContent = soundName(); selected = -1; renderHead(); renderStrips(); change(true); } } });
      })));
      var holds = segs('draw-hold', t('draw.hold.label'), [{ id: 'hold', label: t('draw.hold') }, { id: 'repeat', label: t('draw.repeat') }], d.hold ? 'hold' : 'repeat', function (k) { remember(); d.hold = k === 'hold'; renderChanges(); renderStrips(); change(true); }, 'draw.hold');
      changesBox.appendChild(h(doc, 'div', { class: 'draw-row draw-changes-bar' }, [tools, shapes, holds]));
      var w = M.wayOf(d);
      // The markers start the buzz again, so they belong to the buzz that plays once (boards desktop-109 and 106; the repeating buzz has none).
      if (w.once) {
        var row = h(doc, 'div', { class: 'draw-row draw-restart-row' }, [
          h(doc, 'button', { class: 'button draw-add-restart', type: 'button', 'data-help': hid('draw.restart'), text: t('draw.restart'), on: { click: function () { remember(); var a = M.addRestart(d); selected = a === null ? selected : indexOfRestart(a); renderChanges(); renderStrips(); change(true); } } }),
          h(doc, 'span', { class: 'draw-head-hint', text: t('draw.restart.hint') })
        ]);
        if (selected >= 0 && d.restarts[selected]) {
          var r = d.restarts[selected];
          var opts = [{ id: 'same', label: t('draw.rshape.same') }].concat([13, 11, 4].map(function (c) { return { id: String(c), label: t('draw.rshape.' + c) }; }));
          row.appendChild(label(t('draw.restart.at', { n: restartText(r.at) })));
          row.appendChild(segs('draw-rshape', t('draw.restart.shape'), opts, r.shape === undefined ? 'same' : String(r.shape), function (k) {
            remember();
            if (k === 'same') delete r.shape; else r.shape = Number(k);
            renderChanges(); renderStrips(); change(true);
          }, 'draw.rshape'));
        }
        changesBox.appendChild(row);
      }
      changesBox.appendChild(strips);
      changesBox.appendChild(hint);
      renderStrips();
    }
    function indexOfRestart(at) { for (var i = 0; i < d.restarts.length; i++) if (d.restarts[i].at === at) return i; return -1; }
    function restartText(at) { return simple() ? sec2(at / fps()) + ' s' : t('draw.frame', { n: at }); }
    function stripLabel(k) {
      var sub = k === 'loud' ? (simple() ? t('draw.strip.loud.sub') : t('draw.strip.loud.sub.pro')) : t('draw.strip.' + k + '.sub');
      return h(doc, 'div', { class: 'draw-strip-label' }, [
        h(doc, 'span', { class: 'draw-strip-name' }, [h(doc, 'span', { class: 'draw-dot ' + k }), t('draw.strip.' + k)]),
        sub ? h(doc, 'span', { class: 'draw-strip-sub', text: sub }) : null
      ]);
    }
    function xOf(frame) { return (frame / d.frames * 100) + '%'; }
    function renderStrips() {
      ui.clear(strips);
      stripCanvas = {};
      var f = fps();
      var total = d.frames / f;
      // The ruler: seconds in Simple, frames in Pro.
      var ruler = h(doc, 'div', { class: 'draw-ruler' }, [h(doc, 'div', { class: 'draw-strip-label' }), h(doc, 'div', { class: 'draw-ruler-body' })]);
      var body = ruler.lastChild;
      var stepSec = total > 1.2 ? 0.2 : 0.1;
      if (simple()) for (var s = 0; s < total; s += stepSec) body.appendChild(h(doc, 'span', { class: 'draw-tick', style: 'left:' + (s / total * 100) + '%', text: s === 0 ? '0' : (Math.round(s * 10) / 10) + ' s' }));
      else for (var fr = 0; fr < d.frames; fr += (d.frames > 60 ? 10 : 2)) body.appendChild(h(doc, 'span', { class: 'draw-tick', style: 'left:' + (fr / d.frames * 100) + '%', text: String(fr) }));
      strips.appendChild(ruler);
      var kind = M.loudKind(d);
      var list = M.stripsOf(d);
      list.forEach(function (k) {
        var c = h(doc, 'canvas', { class: 'draw-strip', 'data-strip': k, 'aria-label': t('draw.strip.' + k) + ' ' + t('draw.strip.' + k + '.sub'), role: 'img', 'data-help': hid('draw.strip.') + k });
        stripCanvas[k] = c;
        var bodyEl = h(doc, 'div', { class: 'draw-strip-body', style: 'height:' + (k === 'loud' && kind === 'waits' ? ROW_WAITS : ROW_PX[k]) + 'px' }, [c]);
        var row = h(doc, 'div', { class: 'draw-strip-row', 'data-strip-row': k }, [stripLabel(k), bodyEl]);
        strips.appendChild(row);
        wireStrip(c, k);
        if (k === 'loud') {
          if (kind === 'waits') bodyEl.appendChild(h(doc, 'div', { class: 'draw-hatch' }, [h(doc, 'span', { class: 'draw-strip-msg', text: t('draw.waits') }), ym() ? h(doc, 'span', { class: 'draw-strip-msg ym', text: t('draw.ym.quiet') }) : null]));
          if (kind === 'ramp') bodyEl.appendChild(h(doc, 'div', { class: 'draw-ramp-msg' }, [h(doc, 'span', { class: 'draw-strip-msg buzz', text: M.wayOf(d).once ? t('draw.once.msg') : t('draw.slow.msg') })]));
          if (kind === 'level') bodyEl.appendChild(h(doc, 'div', { class: 'draw-ramp-msg' }, [h(doc, 'span', { class: 'draw-strip-msg', text: t('draw.level.msg') })]));
          if (kind === 'volume' && ym()) bodyEl.appendChild(h(doc, 'div', { class: 'draw-ramp-msg bottom' }, [h(doc, 'span', { class: 'draw-strip-msg ym', text: t('draw.ym.quiet') })]));
          bodyEl.appendChild(lengthHandle());
          if (kind === 'ramp') bodyEl.appendChild(M.wayOf(d).once ? takesHandle() : fastHandle());
          d.restarts.forEach(function (r, i) { bodyEl.appendChild(markerEl(r, i)); });
        }
        if (k === 'square') bodyEl.appendChild(h(doc, 'div', { class: 'draw-strip-tag', text: t('draw.square.tag', { n: firstOff() }) }));
        if (k === 'hiss' && M.squareShown(d) && !M.wayOf(d).shape && d.hiss.some(function (v) { return v > 0; })) bodyEl.appendChild(h(doc, 'div', { class: 'draw-strip-tag hiss', text: t('draw.hiss.tag', { n: hissOn() }) }));
        if (k === 'buzz') { bodyEl.appendChild(sitsHandle()); bodyEl.appendChild(sweepHandle()); if (d.beat !== 'steady') bodyEl.appendChild(h(doc, 'div', { class: 'draw-strip-tag beat', text: t('draw.beat.tag', { b: t('draw.beat.' + d.beat) }) })); }
      });
      var playhead = h(doc, 'div', { class: 'draw-playhead', hidden: true });
      strips.appendChild(playhead);
      strips.playhead = playhead;
      // The whole sound.
      ui.clear(hearBox);
      var mini = h(doc, 'canvas', { class: 'draw-mini', width: '120', height: '48', 'aria-hidden': 'true' });
      hearCanvas = h(doc, 'canvas', { class: 'draw-hear-canvas', role: 'img', 'aria-label': t('draw.hear.pic'), 'data-help': hid('draw.hear.pic') });
      hearBox.appendChild(h(doc, 'div', { class: 'draw-hear-row' }, [
        h(doc, 'div', { class: 'draw-strip-label hear' }, [h(doc, 'span', { class: 'draw-hear-title', text: t('draw.hear') }), h(doc, 'span', { class: 'draw-strip-sub', text: t('draw.hear.sub') }), h(doc, 'span', { class: 'draw-strip-sub', text: t('draw.hear.sub2') }), mini]),
        h(doc, 'div', { class: 'draw-strip-body hear-body' }, [hearCanvas, h(doc, 'div', { class: 'draw-legend-line' }, legendItems()), standIn()])
      ]));
      paintMini(mini);
      paintStrips();
      paintHear();
      var tip = hintText();
      hint.hidden = !tip;
      hint.textContent = tip || '';
    }
    var hearCanvas = null;
    function firstOff() { var n = 0; while (n < d.frames && !d.square[n]) n++; return n; }
    function hissOn() { var n = 0; while (n < d.frames && d.hiss[n] > 0) n++; return n; }
    function hintText() {
      var w = M.wayOf(d);
      if (w.tone && w.shape === undefined && M.squareShown(d)) return t('draw.hint.drum');
      if (w.shape !== undefined && d.page === 'steady' && d.square.some(function (v) { return !v; })) return t('draw.hint.under');
      if (traces.loud) return t('draw.hint.drag');
      return '';
    }
    function standIn() {
      var buzz = M.wayOf(d).shape !== undefined;
      return h(doc, 'div', { class: 'draw-standin', hidden: !(buzz && api.busy && api.busy()), text: t('draw.stand-in.short') });
    }
    function legendItems() {
      var w = M.wayOf(d), out = [];
      var hiss = d.hiss.some(function (v) { return v > 0; });
      var names = [];
      if (w.shape !== undefined || w.once || w.slow) names.push(t('draw.leg.buzz'));
      if (w.tone && !(w.shape !== undefined && !w.slow && !w.once && false)) names.push(t('draw.leg.tone'));
      if (hiss) names.unshift(t('draw.leg.hiss'));
      if (w.level) names = [t('draw.leg.level')];
      names.forEach(function (n, i) { out.push(h(doc, 'span', { class: 'draw-leg i' + i, text: n })); });
      out.push(h(doc, 'span', { class: 'draw-leg loud', text: t('draw.leg.loud') }));
      return out;
    }

    // ---- the handles on the strips
    function dragger(el, onmove, ondone) {
      el.addEventListener('pointerdown', function (e) {
        e.preventDefault(); e.stopPropagation();
        remember();
        try { el.setPointerCapture(e.pointerId); } catch { /* fine */ }
        el.dragging = true;
        var move = function (ev) { if (el.dragging) onmove(ev); };
        var up = function (ev) {
          el.dragging = false;
          el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up);
          if (ondone) ondone(ev);
        };
        el.addEventListener('pointermove', move); el.addEventListener('pointerup', up);
      });
    }
    function bodyBox(el) { return el.parentNode.getBoundingClientRect(); }
    function frameAt(e, el) { var r = bodyBox(el); return Math.round((e.clientX - r.left) / r.width * d.frames); }
    function keys(el, less, more) {
      el.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); remember(); less(); }
        else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); remember(); more(); }
      });
    }
    function lengthHandle() {
      var el = h(doc, 'button', { class: 'draw-handle draw-length', type: 'button', role: 'slider', 'aria-label': t('draw.length.label'), 'aria-valuemin': String(M.LEAST_FRAMES), 'aria-valuemax': String(M.MOST_FRAMES), 'aria-valuenow': String(d.frames),
        'data-help': hid('draw.length'), text: simple() ? t('draw.length', { n: sec2(d.frames / fps()) }) : t('draw.length.pro', { n: d.frames }) });
      var dot = h(doc, 'span', { class: 'draw-length-dot' });
      var wrap = h(doc, 'div', { class: 'draw-length-wrap' }, [el, dot]);
      var apply = function (n) { M.setFrames(d, n); selected = Math.min(selected, d.restarts.length - 1); stopAnimRender(); };
      dragger(dot, function (ev) { var r = bodyBox(wrap); apply(Math.round((ev.clientX - r.left) / r.width * d.frames * 1.0 / 1) || d.frames); }, function () { renderAll(); change(true); });
      dragger(el, function (ev) { var r = bodyBox(wrap); apply(Math.round((ev.clientX - r.left) / r.width * d.frames)); }, function () { renderAll(); change(true); });
      keys(el, function () { apply(d.frames - 1); renderAll(); change(true); }, function () { apply(d.frames + 1); renderAll(); change(true); });
      return wrap;
    }
    function stopAnimRender() { paintStrips(); }
    function takesHandle() {
      var T = d.seconds, total = d.frames / fps();
      var left = Math.min(98, T / total * 100);
      var el = h(doc, 'button', { class: 'draw-handle draw-takes', type: 'button', role: 'slider', 'aria-label': t('draw.takes.label'), 'aria-valuenow': String(d.seconds), 'aria-valuemin': '0.01', 'aria-valuemax': '9',
        style: 'left:' + left + '%', 'data-help': hid('draw.takes'), text: takesText() });
      var set = function (s) { d.seconds = Math.max(0.01, Math.min(9, Math.round(s * 100) / 100)); };
      dragger(el, function (ev) { var r = bodyBox(el); set((ev.clientX - r.left) / r.width * d.frames / fps()); el.style.left = Math.min(98, d.seconds / (d.frames / fps()) * 100) + '%'; el.textContent = takesText(); paintStrips(); }, function () { renderAll(); change(true); });
      keys(el, function () { set(d.seconds - 0.01); renderAll(); change(true); }, function () { set(d.seconds + 0.01); renderAll(); change(true); });
      return el;
    }
    function fastHandle() {
      var el = h(doc, 'button', { class: 'draw-handle draw-takes draw-fast', type: 'button', role: 'slider', 'aria-label': t('draw.slow.label'), 'aria-valuenow': String(d.slow),
        style: 'left:' + Math.min(98, d.slow / (d.frames / fps()) * 100) + '%', 'data-help': hid('draw.slow'), text: t('draw.slow.tag', { n: sec2(d.slow) }) });
      var set = function (s) { d.slow = Math.max(0.05, Math.min(9, Math.round(s * 100) / 100)); };
      dragger(el, function (ev) { var r = bodyBox(el); set((ev.clientX - r.left) / r.width * d.frames / fps()); el.style.left = Math.min(98, d.slow / (d.frames / fps()) * 100) + '%'; el.textContent = t('draw.slow.tag', { n: sec2(d.slow) }); paintStrips(); }, function () { renderAll(); change(true); });
      keys(el, function () { set(d.slow - 0.05); renderAll(); change(true); }, function () { set(d.slow + 0.05); renderAll(); change(true); });
      return el;
    }
    function markerEl(r, i) {
      var el = h(doc, 'button', { class: 'draw-handle draw-marker' + (i === selected ? ' chosen' : ''), type: 'button', 'data-restart': String(i), 'data-at': String(r.at), style: 'left:' + xOf(r.at), 'aria-label': t('draw.marker', { n: restartText(r.at) }),
        'data-help': hid('draw.marker'), text: simple() ? t('draw.marker.tag', { n: sec2(r.at / fps()) }) : t('draw.marker.tag.pro', { n: r.at }) + (r.shape !== undefined ? ' · ' + t('draw.rshape.' + r.shape) : '') });
      var gone = false;
      dragger(el, function (ev) {
        var rect = bodyBox(el);
        gone = ev.clientY < rect.top - 20 || ev.clientY > rect.bottom + 20;
        el.classList.toggle('going', gone);
        M.moveRestart(d, i, frameAt(ev, el));
        el.style.left = xOf(d.restarts[i].at);
      }, function () {
        if (gone) { M.removeRestart(d, i); selected = -1; } else selected = i;
        renderChanges(); change(true);
      });
      el.addEventListener('click', function () { if (selected !== i) { selected = i; renderChanges(); } });
      keys(el, function () { M.moveRestart(d, i, d.restarts[i].at - 1); renderChanges(); change(true); }, function () { M.moveRestart(d, i, d.restarts[i].at + 1); renderChanges(); change(true); });
      return el;
    }
    // Buzz pitch: the line that says how far below the note the buzz sits, and the sweep.
    function sitsHandle() {
      var semis = M.semitonesBelow(d);
      var el = h(doc, 'button', { class: 'draw-handle draw-sits-handle', type: 'button', role: 'slider', 'aria-label': t('draw.sits.handle'), 'aria-valuenow': String(semis), 'aria-valuemin': '0', 'aria-valuemax': '24',
        style: 'left:25%;top:' + (semis / 24 * 80 + 6) + '%', 'data-help': hid('draw.sits.handle'), text: t('draw.sits.tag', { n: semis }) });
      dragger(el, function (ev) {
        var r = bodyBox(el);
        var v = Math.max(0, Math.min(24, (ev.clientY - r.top) / r.height * 24 / 0.9));
        M.setStrip(d, 'buzz', 0, v);
        el.style.top = (d.ratio === 1 ? 6 : M.semitonesBelow(d) / 24 * 80 + 6) + '%';
        el.textContent = t('draw.sits.tag', { n: M.semitonesBelow(d) });
        paintStrips();
      }, function () { renderAll(); change(true); });
      keys(el, function () { M.setStrip(d, 'buzz', 0, Math.max(0, M.semitonesBelow(d) - 1)); renderAll(); change(true); }, function () { M.setStrip(d, 'buzz', 0, Math.min(24, M.semitonesBelow(d) + 1)); renderAll(); change(true); });
      return el;
    }
    function sweepHandle() {
      var s = d.sweep;
      var el = h(doc, 'button', { class: 'draw-handle draw-sweep', type: 'button', role: 'slider', 'aria-label': t('draw.sweep.label'), 'aria-valuenow': String(s), 'aria-valuemin': '-12', 'aria-valuemax': '12',
        style: 'left:75%;top:' + (50 + s * 3) + '%', 'data-help': hid('draw.sweep'), text: sweepText() });
      var set = function (v) { d.sweep = Math.max(-12, Math.min(12, Math.round(v))); };
      dragger(el, function (ev) { var r = bodyBox(el); set(((ev.clientY - r.top) / r.height - 0.5) / 0.03); el.style.top = (50 + d.sweep * 3) + '%'; el.textContent = sweepText(); paintStrips(); }, function () { renderAll(); change(true); });
      keys(el, function () { set(d.sweep - 1); renderAll(); change(true); }, function () { set(d.sweep + 1); renderAll(); change(true); });
      return el;
    }
    function sweepText() { return d.sweep === 0 ? t('draw.sweep.none') : t(d.sweep > 0 ? 'draw.sweep.down' : 'draw.sweep.up', { n: Math.abs(d.sweep) }); }

    // ---- painting the strips
    function paintStrips() {
      Object.keys(stripCanvas).forEach(function (k) { paintStrip(k); });
    }
    function paintStrip(k) {
      var c = stripCanvas[k];
      var g = c && c.getContext && c.getContext('2d');
      if (!g) return;
      fit(c, 0);
      var W = c.width, H = c.height;
      g.clearRect(0, 0, W, H);
      var n = d.frames, cw = W / n;
      var grid = css('--draw-grid', '#3a3f4b');
      var amber = css('--draw-ink', '#e8b84a'), teal = css('--draw-buzz', '#52c7a0'), blue = css('--draw-pitch', '#4a90e2'), grey = css('--draw-hiss', '#9aa0ad');
      var kind = M.loudKind(d);
      var lo = M.stripRange(k)[0], rows = M.stripRows(k), rh = H / (k === 'buzz' ? 1 : rows);
      g.strokeStyle = grid; g.globalAlpha = 0.35; g.lineWidth = 1;
      g.beginPath();
      if (!d.hold && (k === 'loud')) { g.moveTo(d.loopFrom * cw + 0.5, 0); g.lineTo(d.loopFrom * cw + 0.5, H); }
      g.stroke(); g.globalAlpha = 1;
      if (k === 'loud') {
        var vals = d.loud, color = amber;
        if (kind === 'ramp') { var ramp = M.rampOf(d, fps(), M.stepsOf(chip())); vals = ramp.map(function (v) { return Math.round(v * (HIGH - 1)); }); color = teal; }
        if (kind === 'waits') return;
        for (var i = 0; i < n; i++) {
          var v = vals[i];
          g.fillStyle = color;
          for (var r = 0; r <= v; r++) g.fillRect(Math.round(i * cw) + 1, H - (r + 1) * rh + 1, Math.max(1, Math.round(cw) - 2), Math.max(1, rh - 1.5));
        }
      } else if (k === 'pitch') {
        g.strokeStyle = grid; g.globalAlpha = 0.5; g.beginPath(); var zy = H - (0 - lo + 0.5) * rh; g.moveTo(0, zy); g.lineTo(W, zy); g.stroke(); g.globalAlpha = 1;
        g.fillStyle = blue;
        for (var j = 0; j < n; j++) { var pv = d.pitch[j] - lo; g.fillRect(Math.round(j * cw) + 1, H - (pv + 1) * rh, Math.max(1, Math.round(cw) - 2), Math.max(2, rh)); }
      } else if (k === 'hiss') {
        g.fillStyle = grey;
        for (var q = 0; q < n; q++) { if (d.hiss[q] > 0) g.fillRect(Math.round(q * cw) + 1, H - d.hiss[q] * rh, Math.max(1, Math.round(cw) - 2), d.hiss[q] * rh); }
      } else if (k === 'square') {
        for (var s = 0; s < n; s++) {
          var x0 = Math.round(s * cw) + 1, w1 = Math.max(1, Math.round(cw) - 2);
          if (d.square[s]) { g.fillStyle = css('--draw-square', '#c9cfdb'); g.globalAlpha = 0.8; g.fillRect(x0, 3, w1, H - 6); g.globalAlpha = 1; }
          else { g.setLineDash([2, 2]); g.strokeStyle = grid; g.strokeRect(x0 + 0.5, 3.5, w1, H - 7); g.setLineDash([]); }
        }
      } else if (k === 'buzz') {
        var line = function (semis, dash) { var yy = 6 + semis / 24 * (H - 12) * 0.9; g.setLineDash(dash || []); g.beginPath(); g.moveTo(0, yy); g.lineTo(W, yy); g.stroke(); g.setLineDash([]); return yy; };
        g.strokeStyle = grid; g.globalAlpha = 0.7; line(0, [5, 4]); line(7, [3, 4]); line(12, [5, 4]); g.globalAlpha = 1;
        g.fillStyle = grid; g.font = Math.round(H / 5) + 'px sans-serif';
        g.fillText(t('draw.sits.line.note'), W - g.measureText(t('draw.sits.line.note')).width - 4, 6 + H / 9);
        g.fillText(t('draw.sits.line.fifth'), 4, 6 + 7 / 24 * (H - 12) * 0.9 - 2);
        g.fillText(t('draw.sits.line.octave'), 4, 6 + 12 / 24 * (H - 12) * 0.9 - 2);
        g.strokeStyle = teal; g.lineWidth = 3;
        var base = M.semitonesBelow(d);
        g.beginPath();
        for (var x = 0; x <= n; x++) {
          var half = n / 2, sw = d.sweep * (x < half ? x / half : (n - x) / half);
          var yy2 = 6 + Math.max(0, Math.min(24, base + sw)) / 24 * (H - 12) * 0.9;
          if (x === 0) g.moveTo(0, yy2); else g.lineTo(x * cw, yy2);
        }
        g.stroke();
      }
      var tr = traces[k];
      if (tr && tr.length > 1) {
        g.setLineDash([4, 3]); g.strokeStyle = css('--text', '#e6e8ee'); g.globalAlpha = 0.8; g.lineWidth = 1.5; g.beginPath();
        tr.forEach(function (p, i2) { var px = p.f * cw, py = H - (p.v - lo + 0.5) * rh; if (i2 === 0) g.moveTo(px, py); else g.lineTo(px, py); });
        g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
      }
      if (k === 'loud' && !d.hold) { g.setLineDash([3, 3]); g.strokeStyle = css('--text-muted', '#8a90a0'); g.beginPath(); g.moveTo(d.loopFrom * cw, 0); g.lineTo(d.loopFrom * cw, H); g.stroke(); g.setLineDash([]); }
    }
    function paintMini(mini) {
      var g = mini.getContext && mini.getContext('2d');
      if (!g) return;
      var w = M.wayOf(d), c = d.cycle && d.mode !== 'pick' ? d.cycle : null;
      g.strokeStyle = css('--draw-buzz', '#52c7a0'); g.lineWidth = 2; g.beginPath();
      for (var i = 0; i <= 60; i++) {
        var x = i / 60, v;
        if (c) v = c[Math.min(c.length - 1, Math.floor(x * c.length))];
        else if (w.shape === 8) v = 1 - 2 * x; else if (w.shape === 12) v = 2 * x - 1;
        else if (w.shape === 10) v = x < 0.5 ? 1 - 4 * x : 4 * x - 3;
        else v = x < 0.5 ? 1 : -1;
        if (i === 0) g.moveTo(0, 24 - v * 18); else g.lineTo(i * 2, 24 - v * 18);
      }
      g.stroke();
    }
    function paintHear() {
      var c = hearCanvas, g = c && c.getContext && c.getContext('2d');
      if (!g) return;
      fit(c, 0);
      var W = c.width, H = c.height, rec = recs.now;
      g.clearRect(0, 0, W, H);
      g.strokeStyle = css('--draw-grid', '#3a3f4b'); g.beginPath(); g.moveTo(0, H / 2); g.lineTo(W, H / 2); g.stroke();
      if (!rec) return;
      // The whole sound as the chip plays it, up close: each frame's slot shows one cycle of the note from the start of
      // that frame (the buzz and the square together, at the line), and the amber line round it is how loud the frame is.
      var n = rec.samples.length, frames = d.frames, slot = W / frames, spf = rec.rate / fps();
      var cycle = rec.rate / core.noteToFrequency(note), per = Math.max(1, cycle / Math.max(4, slot));
      var peaks = [], peak = 0.0001;
      for (var f = 0; f < frames; f++) {
        var a = Math.floor(f * spf), b = Math.min(n, Math.floor((f + 1) * spf)), m = 0;
        for (var k = a; k < b; k++) { var av = Math.abs(rec.samples[k]); if (av > m) m = av; }
        peaks.push(m); if (m > peak) peak = m;
      }
      var half = H / 2 - 6;
      var teal = css('--draw-buzz', '#52c7a0'), amber = css('--draw-ink', '#e8b84a');
      var wavePoint = function (x) {
        var fr = Math.min(frames - 1, Math.floor(x / slot));
        var idx = Math.min(n - 1, Math.floor(fr * spf + (x - fr * slot) * per));
        return H / 2 - rec.samples[idx] / peak * half;
      };
      g.beginPath(); g.moveTo(0, H / 2);
      for (var x = 0; x <= W; x++) g.lineTo(x, wavePoint(x));
      g.lineTo(W, H / 2); g.closePath();
      g.fillStyle = teal; g.globalAlpha = 0.3; g.fill(); g.globalAlpha = 1;
      g.strokeStyle = teal; g.lineWidth = 1.5; g.beginPath();
      for (var x2 = 0; x2 <= W; x2++) { if (x2 === 0) g.moveTo(0, wavePoint(0)); else g.lineTo(x2, wavePoint(x2)); }
      g.stroke();
      g.strokeStyle = amber; g.lineWidth = 1.5;
      [1, -1].forEach(function (sign) {
        g.beginPath();
        peaks.forEach(function (e, f2) { var yy = H / 2 - sign * (e / peak) * half; var px = (f2 + 0.5) * slot; if (f2 === 0) { g.moveTo(0, yy); g.lineTo(px, yy); } else g.lineTo(px, yy); if (f2 === frames - 1) g.lineTo(W, yy); });
        g.stroke();
      });
    }

    // ---- drawing on a strip: blocks, never freehand
    function rowAt(k, e, c) {
      var r = c.getBoundingClientRect(), range = M.stripRange(k), rows = M.stripRows(k);
      var yy = Math.max(0, Math.min(0.999999, (e.clientY - r.top) / r.height));
      return range[0] + Math.floor((1 - yy) * rows);
    }
    function wireStrip(c, k) {
      if (k === 'buzz') return;
      var live = null;
      c.addEventListener('pointerdown', function (e) {
        var kind = M.loudKind(d);
        if (k === 'loud' && (kind === 'waits' || kind === 'ramp')) return;
        e.preventDefault();
        try { c.setPointerCapture(e.pointerId); } catch { /* fine */ }
        var rect = c.getBoundingClientRect();
        var f0 = Math.max(0, Math.min(d.frames - 1, Math.floor((e.clientX - rect.left) / rect.width * d.frames)));
        var v0 = rowAt(k, e, c);
        remember();
        traces[k] = [{ f: f0 + 0.5, v: v0 }];
        live = { f: f0, v: v0, line: stripTool === 'line' || e.shiftKey, from: { f: f0, v: v0 }, paint: k === 'square' ? (d.square[f0] ? 0 : 1) : null };
        if (!live.line) apply(f0, v0);
        paintStrip(k);
      });
      function apply(f, v) {
        if (k === 'square') M.setStrip(d, 'square', f, live.paint);
        else if (live.f !== f && !live.line) M.line(d, k, live.f, live.v, f, v);
        else M.setStrip(d, k, f, v);
        live.f = f; live.v = v;
      }
      c.addEventListener('pointermove', function (e) {
        if (!live || !(e.buttons & 1)) return;
        var rect = c.getBoundingClientRect();
        var f = Math.max(0, Math.min(d.frames - 1, Math.floor((e.clientX - rect.left) / rect.width * d.frames)));
        var v = rowAt(k, e, c);
        traces[k].push({ f: (e.clientX - rect.left) / rect.width * d.frames, v: v });
        if (live.line) { live.to = { f: f, v: v }; paintStrip(k); return; }
        if (k === 'square') { for (var q = Math.min(live.f, f); q <= Math.max(live.f, f); q++) M.setStrip(d, 'square', q, live.paint); live.f = f; }
        else apply(f, v);
        paintStrip(k);
      });
      c.addEventListener('pointerup', function (e) {
        if (!live) return;
        var rect = c.getBoundingClientRect();
        var f = Math.max(0, Math.min(d.frames - 1, Math.floor((e.clientX - rect.left) / rect.width * d.frames)));
        var v = rowAt(k, e, c);
        if (live.line && k !== 'square') M.line(d, k, live.from.f, live.from.v, f, v);
        else if (live.line) M.setStrip(d, 'square', f, live.paint);
        live = null;
        if (k === 'square') traces[k] = null;
        paintStrip(k);
        hint.hidden = false; hint.textContent = traces[k] ? t('draw.hint.drag') : hint.textContent;
        change(true);
      });
      c.addEventListener('pointercancel', function () { live = null; var back = history.pop(); if (back) { d = back; renderAll(); change(false); } });
    }

    // ---- the answer: the sound, heard and offered
    function sound() { return M.compile(d); }
    function resultFor() {
      var s = sound();
      var w = M.wayOf(d);
      var best = { id: d.way, shape: w.shape, cost: w.hiss ? 'hiss' : (w.shape !== undefined || w.once ? 'buzz' : 'none'), closeness: result ? result.best.closeness : 100, sound: s };
      var alt = { id: w.tone || w.shape === undefined ? 'tone' : 'saw-down', shape: undefined, cost: 'none', closeness: 0, sound: s };
      return { ok: true, best: best, ways: [best, alt], sound: s, draft: d, standIn: false };
    }
    function change(commit, quiet) {
      if (undo) undo.disabled = !history.length;
      win.clearTimeout(timer);
      var step = function () {
        var s = sound();
        var errs = core.soundErrors(s);
        App.load('analysis').then(function () {
          var fresh = false;
          if (!errs.length) {
            try { recs.now = render(s); fresh = true; } catch { recs.now = null; }
            if (!recs.before) { try { recs.before = render(M.compile(before)); } catch { recs.before = null; } }
          }
          paintHear();
          root.setAttribute('data-heard', String(!!recs.now));
          if (api.changed) api.changed(errs.length ? null : resultFor());
          // Every change plays (the status line says so; UIX-024): at once, in place while the sound is playing.
          if (fresh && !quiet) heardChange();
        });
      };
      if (commit) { step(); } else timer = win.setTimeout(step, 30);
    }
    // The sound as the song plays it on the song's own chip (an AY or a YM), through the same planner and engine.
    function render(s) {
      var m = machine() || core.machines.listed()[0].id;
      var plan = App.allocator.plan({ machine: m, length: d.frames + 2, parts: { tune: { sound: s, notes: [{ note: note, on: 0, off: d.frames }] } } });
      var out = plan.frames.map(function (f) { return Array.prototype.slice.call(f); });
      var r = A().run(App.engine.renderOfflineSteps(out, { clock: core.machines.chipClock(m), rate: core.frameRate(m), sampleRate: RATE, chipType: chip(), stereo: 'MONO', machine: m, output: { lowPassHz: 0 } }));
      return A().recording([r.left, r.right], RATE);
    }

    // ---- Play, Test it at, Before and Now, Undo
    var play = h(doc, 'button', { class: 'button draw-play', type: 'button', 'aria-pressed': 'false', 'data-help': hid('draw.hear.chip'), on: { click: function () { toggle(); } } });
    function playLabel() {
      ui.clear(play);
      play.appendChild(ui.icon ? ui.icon(doc, playing ? 'tick' : 'play', 14) : doc.createTextNode(''));
      play.appendChild(h(doc, 'span', { text: playing ? t('draw.stop') : t('draw.hear.chip') }));
      play.setAttribute('aria-pressed', String(!!playing));
    }
    var undo = h(doc, 'button', { class: 'button draw-undo', type: 'button', 'data-help': hid('draw.undo'), disabled: true, 'aria-keyshortcuts': 'Control+Z', on: { click: function () { undoStep(); } } },
      [ui.icon ? ui.icon(doc, 'undo', 14) : null, h(doc, 'span', { text: t('draw.undo') })]);
    var actions = h(doc, 'div', { class: 'draw-actions' });
    // The host's own buttons (Use it, Keep in My sounds) sit at the right end of this bar.
    var endSlot = h(doc, 'div', { class: 'draw-bar-end' });
    function renderActions() {
      ui.clear(actions);
      var notes = NOTES.map(function (n) { return { id: String(n[1]), label: simple() ? t('draw.note.' + (size() === 'phone' ? 'short.' : '') + n[0]) : PRO_NOTE[n[0]] }; });
      actions.appendChild(play);
      actions.appendChild(label(t('draw.testat'), 'draw-testat'));
      actions.appendChild(segs('draw-note', t('draw.note'), notes, String(note), function (n) { note = Number(n); renderActions(); if (d.mode !== 'pick' && wave) settleWay(false); change(true); }, 'draw.note'));
      actions.appendChild(segs('draw-version', t('draw.version'), [{ id: 'before', label: t('draw.before') }, { id: 'now', label: t('draw.now') }], version, function (v) { version = v; renderActions(); heardChange(); }, 'draw.version'));
      if (size() !== 'tablet') { actions.appendChild(undo); actions.appendChild(endSlot); }
      playLabel();
    }
    function stop() {
      var st = playing;
      playing = null;
      if (st && st.source) { try { st.source.stop(); } catch { /* already stopped */ } }
      playLabel();
      if (strips.playhead) strips.playhead.hidden = true;
    }
    function toggle() { if (playing) { stop(); return; } hear(); }
    function recFor() { return version === 'before' ? recs.before : recs.now; }
    // Play: the sound again and again until Stop.
    function hear() { var rec = recFor(); if (rec && api.audio) begin(rec, true); }
    // A change was made: heard at once. Playing, the new sound takes over at the same place; stopped, it plays once.
    function heardChange() {
      var rec = recFor();
      if (!rec || !api.audio) return;
      if (playing) swapIn(rec); else begin(rec, false);
    }
    function begin(rec, loop) {
      var mine = { source: null, pending: true, loop: loop, rec: rec, ctx: null, t0: 0, dur: 0, head: false };
      playing = mine;
      playLabel();
      api.audio().then(function (ctx) {
        if (playing !== mine) return;
        sound1(ctx, mine, mine.rec, 0);
      }, function () { if (playing === mine) { playing = null; playLabel(); } });
    }
    function sound1(ctx, st, rec, offset) {
      var buffer = ctx.createBuffer(1, rec.samples.length, rec.rate);
      buffer.getChannelData(0).set(rec.samples);
      var source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = st.loop;
      source.connect(ctx.destination);
      source.onended = function () { if (playing === st && st.source === source) stop(); };
      var dur = rec.samples.length / rec.rate;
      source.start(0, dur > 0 ? offset % dur : 0);
      st.source = source; st.pending = false; st.ctx = ctx; st.rec = rec; st.dur = dur; st.t0 = ctx.currentTime - offset;
      runHead(st);
    }
    function swapIn(rec) {
      var st = playing;
      if (st.pending || !st.ctx) { st.rec = rec; return; }
      var pos = st.ctx.currentTime - st.t0;
      var old = st.source;
      st.source = null;
      try { old.stop(); } catch { /* already stopped */ }
      if (!st.loop && pos >= rec.samples.length / rec.rate) { stop(); return; }
      sound1(st.ctx, st, rec, pos);
    }
    function runHead(st) {
      if (st.head || !win.requestAnimationFrame) return;
      st.head = true;
      var span = function () { return d.frames / fps(); };
      var step = function () {
        var ph = strips.playhead;
        if (playing !== st) { if (ph) ph.hidden = true; return; }
        if (ph && st.ctx) {
          var e = st.ctx.currentTime - st.t0;
          if (st.loop && st.dur > 0) e = e % st.dur;
          ph.hidden = e > st.dur;
          ph.style.left = 'calc(var(--draw-label, 116px) + (100% - var(--draw-label, 116px)) * ' + Math.min(1, e / span()) + ')';
        }
        win.requestAnimationFrame(step);
      };
      win.requestAnimationFrame(step);
    }
    function undoStep() {
      var back = history.pop();
      if (!back) return false;
      stop(); stopAnim();
      d = back;
      selected = -1;
      renderAll();
      change(true);
      return true;
    }

    function renderAll() {
      nameEl.textContent = soundName();
      renderHead();
      renderTone();
      renderChanges();
      renderActions();
      root.setAttribute('data-mode', d.mode);
      root.setAttribute('data-way', d.way);
      root.setAttribute('data-chip', chip());
      undo.disabled = !history.length;
    }

    var drawBody = h(doc, 'div', { class: 'draw-body' }, [toneBox, changesBox]);
    var root = h(doc, 'div', { class: 'note-card draw-wave' }, [headRow, menu, toast, drawBody, hearBox, actions]);
    root.addEventListener('keydown', function (e) {
      var tag = e.target && e.target.tagName;
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); e.stopPropagation(); undoStep(); return; }
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if ((e.ctrlKey || e.metaKey) && (e.key === 'c' || e.key === 'C')) { e.preventDefault(); e.stopPropagation(); copyWave(); }
      else if ((e.ctrlKey || e.metaKey) && (e.key === 'v' || e.key === 'V')) { e.preventDefault(); e.stopPropagation(); pasteWave(); }
    });

    function reset() {
      stop(); stopAnim();
      d = M.preset(M.blank(), 'pluck');
      shapeName = 'pluck';
      before = M.copy(d);
      history = []; result = null; wave = null; shown = null; outline = null; blocks = null; across = 16; traces = {};
      selected = -1; version = 'now'; note = 60; recs = { now: null, before: null };
      toggleMenu(false);
      ready = App.load('analysis').then(function () { renderAll(); change(true, true); return resultFor(); });
      return ready;
    }
    // The wave the sound holds now, as the model keeps it (to copy, to test).
    var self = {
      element: root, endSlot: endSlot, reset: reset, stop: stop, undo: undoStep,
      setMode: setMode, pickWay: pickWay, setAcross: setAcross, choose: choose,
      copy: copyWave, paste: pasteWave,
      result: function () { return core.soundErrors(sound()).length ? null : resultFor(); },
      sound: sound,
      draft: function () { return M.copy(d); },
      load: function (draft) { var got = M.importDrawn(M.exportDrawn(draft, '')); if (!got) return false; d = got; renderAll(); change(true); return true; },
      working: function () { return working; },
      heard: function () { return recs.now; },
      note: function () { return note; },
      tool: function () { return d.mode; },
      wave: function () { return wave ? wave.slice() : null; },
      blocks: function () { return blocks ? blocks.slice() : null; },
      wayWords: function (w) { return wayName(M.wayFromAnalysis(w.id) || d.way); },
      ready: function () { return ready; }
    };
    root.drawWave = self;
    renderAll();
    return self;
  }

  ui.createDrawWave = createDrawWave;
})();
