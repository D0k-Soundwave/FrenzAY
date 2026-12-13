// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-027, EDT-021. The Pro Sound stage's Lanes view and the move editor (boards desktop-50 to 53 and
// tablet-31 to 33; docs/design/sound-lanes.md sections 4, 7 to 9; pro-grid.md section 6): six rows, one per
// lane, each a strip of cells to scale (one cell a frame, what plays after the lane's end drawn faint), the
// loop flag and the length handle, the lane as text, Hold and Keep; and one such row for a move, with the
// move as heard. The workings are in sound-lanes-model.js; the stage (instrument-studio.js) keeps the sound
// and does each change as one step of undo. Loaded with the Sound stage (NFR-008).
//
//   ui.createLanesBody(doc, o) -> { element }       o: { lanes, edit(fn, name), tool() }
//     edit(fn, name): fn(lanes) gives the new lanes (or false); name is the lane changed
//   ui.createMoveBody(doc, o) -> { element }        o: { move, every, edit(fn), tool() }
//   ui.soundLanesPlay(doc, frames): the playhead runs over the strips for that many frames (a test is sounding)
//   ui.soundLanesChoice(root): the steps of the strips under root become the 'sound-lanes' view of the shared
//     interaction layer (interact.js), with their menu and double click
//     edit(fn): fn(move) gives the new move (or false)
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var SVG = 'http://www.w3.org/2000/svg';
  var CELL = 20;       // drawing units a frame
  var typing = null;   // { id, text, start, end }: the text box being typed in, kept over the redraw each change makes

  // The playhead: a line over each strip, and the ruler's current mark, while a test sounds. The stage starts it
  // (ui.soundLanesPlay) when Test is pressed; every strip drawn registers where its line goes at each frame.
  var RATE = 50.02;    // frames a second, the 128K's own rate (ENG-011)
  var heads = [];      // { el, at(frame) -> 0..1 of the strip's width, ruler? }
  var playing = null;  // { start, frames }
  function register(head) { heads.push(head); if (playing) place(head, frameNow()); }
  // The line runs on the audio clock's side of the wall clock: a sound started now is heard its output latency
  // later (about 50 ms in Chrome, 41 ms in Firefox, measured 13 December 2026: 2 to 2.5 frames), so the line starts
  // that much after the press and meets the sound it is drawn for (follow gap 8).
  function frameNow() { return Math.max(0, (playing.win.performance.now() - playing.start) / 1000 - playing.lag()) * RATE; }
  function place(head, f) {
    if (!head.el.isConnected) return;
    head.el.hidden = false;
    head.el.style.left = (head.at(f) * 100) + '%';
    if (head.marks) {
      Array.prototype.forEach.call(head.marks, function (m) { m.classList.toggle('now', Number(m.textContent) <= f % head.win && Number(m.textContent) + head.every > f % head.win); });
    }
  }
  function tick() {
    if (!playing) return;
    var f = frameNow();
    heads = heads.filter(function (hd) { return hd.el.isConnected; });
    if (f >= playing.frames) { stopPlay(); return; }
    heads.forEach(function (hd) { place(hd, f); });
    playing.win.requestAnimationFrame(tick);
  }
  function stopPlay() {
    playing = null;
    heads = heads.filter(function (hd) { return hd.el.isConnected; });
    heads.forEach(function (hd) {
      hd.el.hidden = true;
      if (hd.marks) Array.prototype.forEach.call(hd.marks, function (m) { m.classList.remove('now'); });
    });
  }
  // lag(): the seconds from starting a sound to hearing it (the audio output's latency), 0 where it is not known.
  function startPlay(doc, frames, lag) {
    var win = doc.defaultView;
    var again = !!playing;
    playing = { start: win.performance.now(), frames: frames, win: win, lag: function () { var x = lag ? Number(lag()) : 0; return x > 0 && x < 1 ? x : 0; } };
    if (!again) win.requestAnimationFrame(tick);
  }

  function svgEl(doc, tag, attrs, cls) {
    var e = doc.createElementNS(SVG, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, String(attrs[k])); });
    if (cls) e.setAttribute('class', cls);
    return e;
  }

  // Which step a lane plays at frame f.
  function stepAt(lane, f) {
    var n = lane.steps.length;
    if (f < n) return f;
    return lane.hold ? n - 1 : lane.loop + ((f - n) % (n - lane.loop));
  }

  // ---- one row's picture
  // o: { name, lane, win, height, scale, draw(i, y01) }. y01: 0 at the top of a cell, 1 at its foot.
  function paint(doc, o) {
    var h = o.height, win = o.win, lane = o.lane, name = o.name;
    var g = svgEl(doc, 'g');
    var mid = h / 2;
    var span = o.scale;
    for (var f = 0; f < win; f++) {
      var i = stepAt(lane, f);
      var s = lane.steps[i];
      var faint = f >= lane.steps.length;
      var x = f * CELL;
      var cls = 'sl-bar sl-lane-' + name + (faint ? ' faint' : '');
      g.appendChild(svgEl(doc, 'rect', { x: x, y: 0, width: CELL - 1, height: h }, 'sl-cell' + (faint ? ' faint' : '')));
      if (name === 'volume') {
        var bh = Math.max(1, Math.round(s.volume / 15 * (h - 2)));
        g.appendChild(svgEl(doc, 'rect', { x: x + 1, y: h - bh, width: CELL - 3, height: bh }, cls));
        if (s.slide) g.appendChild(svgEl(doc, 'path', { d: s.slide > 0 ? 'M' + (x + 4) + ' ' + (h - bh + 8) + 'l5 -6 5 6z' : 'M' + (x + 4) + ' ' + (h - bh + 2) + 'l5 6 5 -6z' }, 'sl-slide'));
      } else if (name === 'switches') {
        [['tone', 0], ['noise', 1], ['buzz', 2]].forEach(function (k) {
          g.appendChild(svgEl(doc, 'rect', { x: x + 1, y: 4 + k[1] * (h - 8) / 3, width: CELL - 3, height: (h - 8) / 3 - 3 }, 'sl-sw sl-sw-' + k[0] + (s[k[0]] ? ' on' : '') + (faint ? ' faint' : '')));
        });
        if (s.restart) g.appendChild(svgEl(doc, 'rect', { x: x + 1, y: 0, width: CELL - 3, height: 3 }, 'sl-restart'));
      } else if (name === 'shape') {
        if (s !== null) {
          g.appendChild(svgEl(doc, 'rect', { x: x + 1, y: 2, width: CELL - 3, height: h - 4 }, cls));
          var tx = svgEl(doc, 'text', { x: x + CELL / 2 - 0.5, y: h / 2 + 4, 'text-anchor': 'middle' }, 'sl-num');
          tx.textContent = String(s);
          g.appendChild(tx);
        }
      } else {
        var v = Math.max(-span, Math.min(span, s));
        var bh2 = Math.abs(v) / span * (mid - 2);
        if (bh2 > 0 || s !== 0) g.appendChild(svgEl(doc, 'rect', { x: x + 1, y: v >= 0 ? mid - bh2 : mid, width: CELL - 3, height: Math.max(1, bh2) }, cls));
        else g.appendChild(svgEl(doc, 'rect', { x: x + 1, y: mid - 0.5, width: CELL - 3, height: 1 }, 'sl-zero'));
      }
    }
    if (name === 'pitch' || name === 'noise' || name === 'buzz' || name === 'move') g.appendChild(svgEl(doc, 'line', { x1: 0, x2: win * CELL, y1: mid, y2: mid }, 'sl-axis'));
    // Keep on: what the lane adds up to over the repeats, as a dotted line over the cells (sound-lanes.md 7.5).
    if (lane.keep && !lane.hold && name !== 'volume' && name !== 'switches' && name !== 'shape') {
      var n = lane.steps.length, sum = 0, pts = [];
      for (var q = lane.loop; q < n; q++) sum += lane.steps[q];
      for (var k = 0; k < win; k++) {
        var loops = k < n ? 0 : Math.floor((k - n) / (n - lane.loop)) + 1;
        var val = Math.max(-span, Math.min(span, lane.steps[stepAt(lane, k)] + loops * sum));
        pts.push((k * CELL + CELL / 2) + ',' + (mid - val / span * (mid - 2)).toFixed(1));
      }
      g.appendChild(svgEl(doc, 'polyline', { points: pts.join(' ') }, 'sl-keep-line'));
    }
    if (!lane.hold) g.appendChild(svgEl(doc, 'line', { x1: lane.loop * CELL, x2: lane.loop * CELL, y1: 0, y2: h }, 'sl-loop-line'));
    return g;
  }

  // The picture, its loop flag and length handle, and drawing on it.
  // o: { doc, name, label, lane, win, height, scale, step(lane, i, y01, stroke) -> a new lane or null, commit(lane), loop(i), length(n),
  //      tool() -> 'draw' or 'line', at(frame) -> where the playhead is, 0..1 }
  // ---- choosing steps (docs/design/interaction.md 1.1 to 1.5, section 2): the steps of each lane and of a
  // move are items, id lane:frame. These views draw with a plain press (section 5) and their boards give no
  // Select tool, so Shift chooses (1.1: "the box is drawn with the Select tool or with Shift held"): Shift+click
  // chooses from the step last pressed to this one, a Shift+drag the run it crosses, Ctrl+click and the Choose
  // switch widen the run, as the Draw view's; Ctrl+A the whole lane; Esc. The choice is one run of steps of one
  // lane. A drag inside the run moves it along the lane (Ctrl copies, Esc cancels); Copy, Paste after the run
  // (into the same lane), Duplicate, Delete; Left and Right nudge it; Up and Down change its steps' values by
  // one. The menu: Loop starts here, then the Edit rows; a double click puts the keyboard in the lane's text.
  var strips = {};      // lane name -> { lane, commit, loop, host, hits: [rect] } of the body on screen
  var sel = null;       // { lane, from, to }
  var anchor = null;    // { lane, f }: the step last pressed
  var VALUE = { volume: 1, pitch: 1, noise: 1, buzz: 1, shape: 1, move: 1 };
  function live(name) { var s = strips[name]; return s && s.host.isConnected ? s : null; }
  function markAll() {
    Object.keys(strips).forEach(function (n) {
      strips[n].hits.forEach(function (r, f) { r.classList.toggle('ia-chosen', !!(sel && sel.lane === n && f >= sel.from && f <= sel.to)); });
    });
  }
  function chooseRun(name, a, b) {
    var s = live(name);
    if (!s) { sel = null; markAll(); return; }
    var n = s.lane.steps.length;
    a = Math.max(0, Math.min(n - 1, a)); b = Math.max(0, Math.min(n - 1, b));
    sel = { lane: name, from: Math.min(a, b), to: Math.max(a, b) };
    markAll();
    if (ui.interact && ui.interact.refreshZoomTools) ui.interact.refreshZoomTools();   // Zoom to the choice (1.7)
  }
  function valueOf(name, v) {
    if (name === 'volume') return v && typeof v.volume === 'number' ? v.volume : 0;
    if (name === 'switches') return v ? (v.tone ? 1 : 0) + (v.noise ? 2 : 0) + (v.buzz ? 4 : 0) : 0;
    return typeof v === 'number' ? v : -1;
  }
  // One change of the chosen run's lane: work(steps, from, to) -> { steps, from, to } or { steps, none: true }.
  function editRun(work) {
    var s = sel ? live(sel.lane) : null;
    if (!s) return false;
    var lane = JSON.parse(JSON.stringify(s.lane));
    var to = Math.min(sel.to, lane.steps.length - 1);
    var r = work(lane.steps.slice(), sel.from, to);
    if (!r || r.steps.length < 1 || r.steps.length > ui.soundLanesModel.MOST) return false;
    if (JSON.stringify(r.steps) === JSON.stringify(lane.steps)) return false;
    lane.steps = r.steps;
    if (!lane.hold && lane.loop >= lane.steps.length) lane.loop = lane.steps.length - 1;
    var name = sel.lane;
    sel = r.none ? null : { lane: name, from: r.from, to: r.to };
    if (r.none) anchor = null;
    s.commit(lane);
    markAll();
    return true;
  }
  function moveRun(by, copying) {
    return editRun(function (steps, from, to) {
      var block = steps.slice(from, to + 1), len = block.length;
      if (copying) {
        var at = Math.max(0, Math.min(steps.length, from + by));
        Array.prototype.splice.apply(steps, [at, 0].concat(block));
        return { steps: steps, from: at, to: at + len - 1 };
      }
      steps.splice(from, len);
      var where = Math.max(0, Math.min(steps.length, from + by));
      if (where === from) return null;
      Array.prototype.splice.apply(steps, [where, 0].concat(block));
      return { steps: steps, from: where, to: where + len - 1 };
    });
  }
  function changeValues(by) {
    var name = sel ? sel.lane : null;
    if (!name || !VALUE[name]) return false;
    var r = ui.soundLanesModel.RANGE[name];
    return editRun(function (steps, from, to) {
      for (var f = from; f <= to; f++) {
        var v = steps[f];
        if (name === 'volume' && v) steps[f] = Object.assign({}, v, { volume: Math.max(0, Math.min(15, (v.volume || 0) + by)) });
        else if (typeof v === 'number') steps[f] = Math.max(r[0], Math.min(r[1], v + by));
      }
      return { steps: steps, from: from, to: to };
    });
  }
  var adapter = {
    axis: 'x',
    probe: function () {
      var items = [], px = 0;
      ui.soundLanesModel.NAMES.concat(['move']).forEach(function (n) {
        var s = live(n);
        if (!s) return;
        if (!px && s.hits[0]) px = s.hits[0].getBoundingClientRect().width;
        s.lane.steps.forEach(function (v, f) { items.push({ id: n + ':' + f, t: f, p: valueOf(n, v), len: 1 }); });
      });
      var chosen = [];
      if (sel && live(sel.lane)) for (var f = sel.from; f <= sel.to; f++) chosen.push(sel.lane + ':' + f);
      return { axis: 'x', unit: 1, step: px, chosen: chosen, items: items };
    },
    selectAll: function () {
      var name = sel ? sel.lane : anchor ? anchor.lane : (live('volume') ? 'volume' : 'move');
      var s = live(name);
      if (s) chooseRun(name, 0, s.lane.steps.length - 1);
    },
    choose: function (ids) {
      if (!ids.length) { sel = null; markAll(); return; }
      // A box over more than one lane: the frames it crosses, in the lane it starts in.
      var name = ids[0].split(':')[0];
      var fs = ids.map(function (id) { return Number(id.split(':')[1]); });
      chooseRun(name, Math.min.apply(null, fs), Math.max.apply(null, fs));
    },
    clear: function () { if (!sel) return false; sel = null; markAll(); return true; },
    copy: function () {
      var s = sel ? live(sel.lane) : null;
      if (!s) return null;
      return { kind: 'lane-steps', data: { lane: sel.lane, steps: JSON.parse(JSON.stringify(s.lane.steps.slice(sel.from, sel.to + 1))) } };
    },
    // After the run, in the same lane (else at the end of the lane copied from, when it is on screen).
    // A run of the Draw view's frames goes into the loudness lane only, a step a frame: the one lane both views count
    // the same (sound-lanes-model.js stepsOfFrames).
    paste: function (c) {
      if (c && c.kind === 'steps' && c.data && Array.isArray(c.data.frames) && c.data.frames.length) {
        c = { kind: 'lane-steps', data: { lane: 'volume', steps: ui.soundLanesModel.stepsOfFrames(c.data.frames) } };
      }
      if (!c || c.kind !== 'lane-steps') return false;
      var name = c.data.lane;
      if (!sel || sel.lane !== name) {
        var s = live(name);
        if (!s) return false;
        chooseRun(name, s.lane.steps.length - 1, s.lane.steps.length - 1);
      }
      var add = JSON.parse(JSON.stringify(c.data.steps));
      return editRun(function (steps, from, to) {
        Array.prototype.splice.apply(steps, [to + 1, 0].concat(add));
        return { steps: steps, from: to + 1, to: to + add.length };
      });
    },
    duplicate: function () {
      return editRun(function (steps, from, to) {
        var block = steps.slice(from, to + 1);
        Array.prototype.splice.apply(steps, [to + 1, 0].concat(JSON.parse(JSON.stringify(block))));
        return { steps: steps, from: to + 1, to: to + block.length };
      });
    },
    remove: function () {
      if (!sel) return false;
      return editRun(function (steps, from, to) { steps.splice(from, to - from + 1); return { steps: steps, none: true }; });
    },
    nudge: function (by) { if (!sel) return undefined; moveRun(by, false); return true; },
    pitch: function (by) { if (!sel) return undefined; changeValues(by); return true; },
    openMenu: function () {
      var s = sel ? live(sel.lane) : null;
      if (!s) return false;
      openMenu({ name: sel.lane, f: sel.from, el: s.hits[sel.from] }, null);
      return true;
    }
  };
  // The lane the clipboard holds, as `name` would be after Paste lane, or null.
  function pastedLaneFor(name, lane) {
    var c = ui.interact.latest();
    if (!c || c.kind !== 'lane') return null;
    var next = ui.soundLanesModel.pastedLane(name, lane, c.data);
    return next && JSON.stringify(next) !== JSON.stringify(lane) ? next : null;
  }
  function openMenu(ctx, at) {
    var s = live(ctx.name);
    if (!s) return;
    if (!sel || sel.lane !== ctx.name || ctx.f < sel.from || ctx.f > sel.to) { anchor = { lane: ctx.name, f: ctx.f }; chooseRun(ctx.name, ctx.f, ctx.f); }
    var lane = s.lane;
    var from = sel.from;
    ui.interact.openItemMenu(ctx.el, {
      view: 'sound-lanes', at: at, help: s.host.closest('.sl-body, .sl-move') ? s.host.closest('.sl-body, .sl-move').querySelector('.sl-syntax') : null,
      own: [
        // Copy lane and Paste lane (section 2): the whole lane, in place of the same lane of this or another sound,
        // one undo step (sound-lanes-model.js laneClip, pastedLane).
        { key: 'lane.copy', cmd: 'lane.copy', run: function () { ui.interact.put('lane', ui.soundLanesModel.laneClip(ctx.name, lane), 'sound-lanes'); } },
        { key: 'lane.paste', cmd: 'lane.paste', run: pastedLaneFor(ctx.name, lane) ? function () {
          var next = pastedLaneFor(ctx.name, live(ctx.name) ? live(ctx.name).lane : lane);
          if (!next) return;
          sel = null; anchor = null;
          s.commit(next);
          markAll();
        } : null },
        { key: 'loop.start-position', cmd: 'loop.start', run: !lane.hold && lane.loop !== from ? function () { s.loop(from); } : null }
      ]
    });
  }
  // The Sound stage gives the element that holds the Lanes view and the move editor (once).
  function attachChoice(root) {
    if (!ui.interact) return;
    adapter.root = root;
    ui.interact.register('sound-lanes', adapter);
    ui.interact.attachMenus(root, {
      view: 'sound-lanes', pressDouble: true,
      itemAt: function (target) {
        var el = target && target.closest ? target.closest('.sl-strip [data-ia-item]') : null;
        if (!el || !root.contains(el)) return null;
        var id = el.getAttribute('data-ia-item').split(':');
        return { el: el, name: id[0], f: Number(id[1]) };
      },
      menu: function (ctx, e) { openMenu(ctx, e && (e.clientX || e.clientY) ? { x: e.clientX, y: e.clientY } : null); return null; },
      // Types its value: the keyboard in the lane's text.
      main: function (ctx) {
        var s = live(ctx.name);
        var box = s && s.host.closest('.sl-row, .sl-move') ? s.host.closest('.sl-row, .sl-move').querySelector('.sl-text') : null;
        if (!box) return false;
        box.focus();
        try { box.select(); } catch { /* not a text field */ }
        return true;
      },
      current: function () { var s = sel ? live(sel.lane) : null; return s ? { el: s.hits[sel.from], name: sel.lane, f: sel.from } : null; }
    });
  }

  function strip(doc, o) {
    var h = ui.h, t = ui.t;
    var width = o.win * CELL;
    // --sl-scale draws the strips smaller on a short screen (sound-lanes.css).
    var host = h(doc, 'div', { class: 'sl-strip', 'data-lane': o.name, style: 'height: calc(' + o.height + 'px * var(--sl-scale, 1))' });
    var svg = svgEl(doc, 'svg', { viewBox: '0 0 ' + width + ' ' + o.height, preserveAspectRatio: 'none', role: 'img', 'aria-label': o.label }, 'sl-svg');
    host.appendChild(svg);
    var local = o.lane;
    var entry = { lane: o.lane, commit: o.commit, loop: o.loop, host: host, hits: [] };
    strips[o.name] = entry;
    function redraw() {
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      svg.appendChild(paint(doc, { name: o.name, lane: local, win: o.win, height: o.height, scale: o.scale }));
      // Each step an item for the choice (clear, on top), marked when chosen.
      entry.hits = local.steps.map(function (v, f) {
        var r = svgEl(doc, 'rect', { x: f * CELL, y: 0, width: CELL, height: o.height, 'data-ia-item': o.name + ':' + f }, 'sl-hit');
        if (sel && sel.lane === o.name && f >= sel.from && f <= sel.to) r.classList.add('ia-chosen');
        svg.appendChild(r);
        return r;
      });
    }
    redraw();
    var loopTag = h(doc, 'div', { class: 'sl-tag', text: t(o.lane.hold ? 'lanes.mark.hold' : 'lanes.mark.loop') });
    var head = h(doc, 'div', { class: 'sl-playhead', hidden: true, 'aria-hidden': 'true' });
    register({ el: head, at: o.at || function (f) { return (f % o.win) / o.win; } });
    var loopHandle = h(doc, 'div', {
      class: 'sl-handle sl-handle-loop', role: 'slider', tabindex: '0', 'data-handle': 'loop', 'data-help': 'sound.loop-handle',
      'aria-label': t('lanes.handle.loop', { lane: o.laneName }), 'aria-valuemin': '1', 'aria-valuemax': String(o.lane.steps.length),
      'aria-valuenow': String(o.lane.hold ? o.lane.steps.length : o.lane.loop + 1)
    });
    var lenHandle = h(doc, 'div', {
      class: 'sl-handle sl-handle-length', role: 'slider', tabindex: '0', 'data-handle': 'length', 'data-help': 'sound.length',
      'aria-label': t('lanes.handle.length', { lane: o.laneName }), 'aria-valuemin': '1', 'aria-valuemax': String(ui.soundLanesModel.MOST), 'aria-valuenow': String(o.lane.steps.length)
    });
    var pc = function (frame) { return (frame / o.win * 100) + '%'; };
    lenHandle.style.left = pc(o.lane.steps.length);
    loopHandle.style.left = pc(o.lane.hold ? o.lane.steps.length - 1 : o.lane.loop);
    loopTag.style.left = loopHandle.style.left;
    host.appendChild(loopTag);
    host.appendChild(loopHandle);
    host.appendChild(lenHandle);
    host.appendChild(head);

    function frameOf(e) {
      var r = host.getBoundingClientRect();
      return Math.max(0, Math.min(o.win, (e.clientX - r.left) / r.width * o.win));
    }
    function drag(handle, apply) {
      handle.addEventListener('pointerdown', function (e) {
        if (e.button > 0) return;
        e.preventDefault();
        e.stopPropagation();
        try { handle.setPointerCapture(e.pointerId); } catch { /* no capture: the move still arrives */ }
        var last = null;
        var move = function (ev) { var v = apply(frameOf(ev)); if (v !== null && v !== last) last = v; };
        var up = function () {
          handle.removeEventListener('pointermove', move);
          handle.removeEventListener('pointerup', up);
          handle.removeEventListener('pointercancel', up);
          if (last !== null) apply(null, last);
        };
        handle.addEventListener('pointermove', move);
        handle.addEventListener('pointerup', up);
        handle.addEventListener('pointercancel', up);
      });
      handle.addEventListener('keydown', function (e) {
        var d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
        if (!d) return;
        e.preventDefault();
        e.stopPropagation();
        apply(null, null, d);
      });
    }
    drag(loopHandle, function (frame, commit, key) {
      var cur = o.lane.hold ? o.lane.steps.length - 1 : o.lane.loop;
      if (key) { o.loop(Math.max(0, Math.min(o.lane.steps.length - 1, cur + key))); return null; }
      if (commit !== undefined && commit !== null) { o.loop(commit); return null; }
      var v = Math.max(0, Math.min(o.lane.steps.length - 1, Math.floor(frame)));
      loopHandle.style.left = loopTag.style.left = pc(v);
      return v;
    });
    drag(lenHandle, function (frame, commit, key) {
      var cur = o.lane.steps.length;
      if (key) { o.length(cur + key); return null; }
      if (commit !== undefined && commit !== null) { o.length(commit); return null; }
      var v = Math.max(1, Math.min(ui.soundLanesModel.MOST, Math.round(frame)));
      lenHandle.style.left = pc(v);
      return v;
    });

    // Choosing (above): Shift, Ctrl or the Choose switch choose; a press inside the chosen run drags it.
    // A plain press elsewhere lets the choice go, draws, and is where a Shift+click starts. -> true if handled.
    function pressChoice(e, f0) {
      var mode = ui.interact ? ui.interact.how(e, ui.interact.chooseOn()) : 'only';
      var inside = sel && sel.lane === o.name && f0 >= sel.from && f0 <= sel.to;
      var win = doc.defaultView, pid = e.pointerId;
      if (inside && mode !== 'range') {
        e.preventDefault();
        var by = 0, session = null, x0 = e.clientX;
        var mv = function (ev) {
          if (ev.pointerId !== pid) return;
          if (!session) {
            if (Math.abs(ev.clientX - x0) <= (ev.pointerType === 'mouse' ? 4 : (ui.TOUCH_SLOP || 10))) return;
            session = ui.interact.beginDrag({ kind: 'move', copies: true, cancel: function () {} });
          }
          if (session.ended) return;
          session.update(ev);
          by = Math.floor(frameOf(ev)) - f0;
        };
        var up = function (ev) {
          if (ev.pointerId !== pid) return;
          win.removeEventListener('pointermove', mv);
          win.removeEventListener('pointerup', up);
          win.removeEventListener('pointercancel', up);
          if (!session) { if (mode === 'only') { sel = null; markAll(); } return; }
          if (session.ended) return;
          var copying = session.copy();
          session.end();
          if (ev.type !== 'pointercancel' && by) moveRun(by, copying);
        };
        win.addEventListener('pointermove', mv);
        win.addEventListener('pointerup', up);
        win.addEventListener('pointercancel', up);
        return true;
      }
      if (mode === 'only') { anchor = { lane: o.name, f: f0 }; if (sel) { sel = null; markAll(); } return false; }
      e.preventDefault();
      var start = mode === 'range' && anchor && anchor.lane === o.name ? anchor.f
        : (sel && sel.lane === o.name ? (f0 < sel.from ? sel.to : sel.from) : f0);
      if (!(mode === 'range' && anchor && anchor.lane === o.name)) anchor = { lane: o.name, f: start };
      chooseRun(o.name, start, f0);
      // A drag with the key held chooses the run it crosses.
      var widen = function (ev) { if (ev.pointerId === pid && ev.buttons) chooseRun(o.name, start, Math.floor(frameOf(ev))); };
      var stop = function (ev) { if (ev.pointerId !== pid) return; win.removeEventListener('pointermove', widen); win.removeEventListener('pointerup', stop); win.removeEventListener('pointercancel', stop); };
      win.addEventListener('pointermove', widen);
      win.addEventListener('pointerup', stop);
      win.addEventListener('pointercancel', stop);
      return true;
    }

    // Drawing: press on a step and drag across the steps; the whole stroke is one change.
    if (o.step) {
      var stroke = null;   // the finger or pen drawing now: { id, touch, cancel }
      svg.addEventListener('pointerdown', function (e) {
        if (e.button > 0) return;
        // A second finger never draws: it ends the first finger's stroke without a change (two fingers scroll).
        if (stroke) { if (e.pointerType === 'touch' && stroke.touch && e.pointerId !== stroke.id) stroke.cancel(); return; }
        var f0 = Math.floor(frameOf(e));
        if (f0 >= local.steps.length) return;
        if (pressChoice(e, f0)) return;
        e.preventDefault();
        try { svg.setPointerCapture(e.pointerId); } catch { /* no capture */ }
        var changed = false;
        var state = {};            // what the stroke carries from its first step to the rest (the switch it paints)
        var base = o.lane;
        var from = { f: f0, y: 0 };
        var heightAt = function (ev) { var r = host.getBoundingClientRect(); return Math.max(0, Math.min(1, (ev.clientY - r.top) / r.height)); };
        from.y = heightAt(e);
        var put = function (ev) {
          if (ev.pointerId !== e.pointerId) return;
          var f = Math.max(0, Math.min(local.steps.length - 1, Math.floor(frameOf(ev))));
          var y = heightAt(ev);
          if (o.tool && o.tool() === 'line') {
            // A straight run from where the press was to where the pointer is, redrawn from the lane as it was.
            var cur = base, lo = Math.min(from.f, f), hi = Math.max(from.f, f), to = { f: f, y: y };
            state = {};
            for (var k = lo; k <= hi; k++) { var made = o.step(cur, k, ui.soundLanesModel.lineAt(from, to, k), state); if (made) cur = made; }
            local = cur;
            changed = cur !== base;
            redraw();
            return;
          }
          var next = o.step(local, f, y, state);
          if (next) { local = next; changed = true; redraw(); }
        };
        put(e);
        var up = function (ev) {
          if (ev && ev.pointerId !== e.pointerId) return;
          svg.removeEventListener('pointermove', put);
          svg.removeEventListener('pointerup', up);
          stroke = null;
          if (changed) o.commit(local);
        };
        stroke = {
          id: e.pointerId, touch: e.pointerType === 'touch',
          cancel: function () {
            svg.removeEventListener('pointermove', put);
            svg.removeEventListener('pointerup', up);
            stroke = null;
            changed = false;
            local = o.lane;
            redraw();
          }
        };
        svg.addEventListener('pointermove', put);
        svg.addEventListener('pointerup', up);
        // A press the browser takes back (a long press then drag that chooses, a scroll) draws nothing.
        svg.addEventListener('pointercancel', function cancelled(ev) { if (ev.pointerId !== e.pointerId) return; svg.removeEventListener('pointercancel', cancelled); if (stroke) stroke.cancel(); });
      });
    }
    return host;
  }

  // A switch with its label at the right of the track (boards desktop-50, 51).
  function sw(doc, label, on, help, click) {
    var h = ui.h;
    return h(doc, 'button', { class: 'sl-switch', type: 'button', role: 'switch', 'aria-checked': String(!!on), 'data-help': help, on: { click: click } }, [
      h(doc, 'span', { class: 'sl-track', 'aria-hidden': 'true' }, [h(doc, 'span', { class: 'sl-knob' })]),
      h(doc, 'span', { class: 'sl-switch-label', text: label })
    ]);
  }

  // The lane as text, with its error look; the text box keeps its place and focus over the redraw.
  // o: { id, label, text, parse(text) -> { ok, ... }, apply(parsed), help }
  function textBox(doc, o) {
    var h = ui.h, t = ui.t;
    var input = h(doc, 'input', { class: 'sl-text', type: 'text', spellcheck: 'false', autocomplete: 'off', value: o.text, 'data-help': o.help || 'lanes.text', 'aria-label': o.label });
    var alert = h(doc, 'div', { class: 'sl-alert', role: 'alert', hidden: true });
    var wrap = h(doc, 'div', { class: 'sl-textwrap' }, [input, alert]);
    function judge() {
      var r = o.parse(input.value);
      if (r.ok) {
        alert.hidden = true;
        alert.textContent = '';
        input.removeAttribute('aria-invalid');
        input.classList.remove('bad');
        return r;
      }
      var words = t(r.id, r.vars);
      alert.textContent = r.id === 'lanes.text.error.range' ? words : words + ' · ' + t('lanes.text.error.last');
      alert.hidden = false;
      input.setAttribute('aria-invalid', 'true');
      input.classList.add('bad');
      return null;
    }
    input.addEventListener('input', function () {
      typing = { id: o.id, text: input.value, start: input.selectionStart, end: input.selectionEnd };
      var r = judge();
      if (r) o.apply(r);
    });
    // Left by the user (the box is still in the page afterwards), not taken out by the redraw a change makes.
    input.addEventListener('blur', function () {
      doc.defaultView.setTimeout(function () { if (input.isConnected && typing && typing.id === o.id) typing = null; }, 0);
    });
    input.setAttribute('data-typing-id', o.id);
    input.addEventListener('sl-recheck', judge);
    return wrap;
  }

  // ---- the Lanes view
  function createLanesBody(doc, o) {
    var h = ui.h, t = ui.t, M = ui.soundLanesModel;
    strips = {};
    var lanes = o.lanes;
    var longest = M.NAMES.reduce(function (m, n) { return Math.max(m, lanes[n] ? lanes[n].steps.length : 0); }, 1);
    var win = Math.min(72, Math.max(48, longest + 8));
    var heights = { volume: 58, switches: 36, pitch: 46, noise: 34, buzz: 46, shape: 30 };
    var rows = h(doc, 'div', { class: 'sl-rows', role: 'region', 'aria-label': t('lanes.region') });
    var changing = M.keepsChanging(lanes);

    M.NAMES.forEach(function (name) {
      var lane = M.laneOf(lanes, name);
      var laneName = t('lanes.' + name);
      var scale = name === 'noise' ? 16 : Math.max(16, lane.steps.reduce(function (m, v) { return typeof v === 'number' ? Math.max(m, Math.abs(v)) : m; }, 0));
      var apply = function (next) { o.edit(function (ls) { return M.setLane(ls, name, next); }, name); };
      var textId = 'lane:' + name;
      var drawStep = null;
      if (name === 'volume') {
        drawStep = function (cur, f, y) {
          var v = Math.max(0, Math.min(15, Math.round((1 - y) * 15)));
          if (cur.steps[f].volume === v) return null;
          var out = JSON.parse(JSON.stringify(cur));
          out.steps[f].volume = v;
          return out;
        };
      } else if (name === 'switches') {
        // One switch of a step: the row pressed (tone, noise, buzz from the top); the first step touched decides on or off for the stroke.
        drawStep = function (cur, f, y, stroke) {
          var key = M.switchAt(y);
          if (stroke.on === undefined) stroke.on = !cur.steps[f][key];
          return M.setSwitch(cur, f, key, stroke.on);
        };
      } else if (name === 'shape') {
        drawStep = function (cur, f, y) {
          var v = M.shapeAt(y);
          if (cur.steps[f] === v) return null;
          var out = JSON.parse(JSON.stringify(cur));
          out.steps[f] = v;
          return out;
        };
      } else if (name === 'pitch' || name === 'noise' || name === 'buzz') {
        drawStep = function (cur, f, y) {
          var r = M.RANGE[name];
          var v = Math.max(r[0], Math.min(r[1], Math.round((0.5 - y) * 2 * scale)));
          if (cur.steps[f] === v) return null;
          var out = JSON.parse(JSON.stringify(cur));
          out.steps[f] = v;
          return out;
        };
      }
      var pic = strip(doc, {
        name: name, laneName: laneName, label: t('lanes.strip', { lane: laneName, n: lane.steps.length }), lane: lane, win: win, height: heights[name], scale: scale,
        step: drawStep, commit: apply, tool: o.tool,
        loop: function (i) { apply(M.setLoop(lane, i)); },
        length: function (n) { apply(M.setLength(name, lane, n)); }
      });
      var text = textBox(doc, {
        id: textId, label: t('lanes.text', { lane: laneName }), text: M.laneText(name, lane),
        parse: function (s) { return M.parseLane(name, s); },
        apply: function (r) { var next = r.lane; if (lane.keep) next.keep = true; apply(next); }
      });
      var controls = h(doc, 'div', { class: 'sl-controls' }, [
        text,
        sw(doc, t('lanes.hold'), lane.hold, 'lanes.hold', function () { apply(M.setHold(lane, !lane.hold)); }),
        M.KEEPS[name] ? sw(doc, t('lanes.keep'), lane.keep, 'lanes.keep', function () { apply(M.setKeep(lane, !lane.keep)); }) : h(doc, 'span', { class: 'sl-nokeep' }),
        h(doc, 'span', { class: 'sl-count', text: t(lane.hold ? 'lanes.steps.held' : 'lanes.steps', { n: lane.steps.length, step: M.loopNumber(lane) }) })
      ]);
      rows.appendChild(h(doc, 'div', { class: 'sl-row', role: 'group', 'aria-label': t('lanes.lane', { lane: laneName }), 'data-lane': name }, [
        h(doc, 'div', { class: 'sl-label' }, [h(doc, 'strong', { text: laneName }), h(doc, 'span', { text: t('lanes.' + name + '.range') })]),
        pic, controls
      ]));
    });

    var ruler = h(doc, 'div', { class: 'sl-ruler', 'aria-hidden': 'true' });
    ruler.appendChild(h(doc, 'span', { class: 'sl-ruler-label', text: t('lanes.frame') }));
    var marks = h(doc, 'div', { class: 'sl-ruler-marks' });
    for (var f = 0; f < win; f += 2) marks.appendChild(h(doc, 'span', { style: 'left: ' + (f / win * 100) + '%', text: String(f) }));
    var rulerHead = h(doc, 'div', { class: 'sl-playhead sl-ruler-head', hidden: true });
    marks.appendChild(rulerHead);
    register({ el: rulerHead, at: function (fr) { return (fr % win) / win; }, marks: marks.querySelectorAll('span'), win: win, every: 2 });
    ruler.appendChild(marks);
    var syntax = h(doc, 'div', { class: 'sl-syntax', 'data-help': 'lanes.text' }, [h(doc, 'span', { text: t('lanes.syntax') }), h(doc, 'span', { text: t('lanes.syntax.letters') })]);
    var element = h(doc, 'div', { class: 'sl-body', 'data-keeps': changing ? 'changing' : 'steady' }, [rows, ruler, syntax]);
    return { element: element, keepsChanging: changing };
  }

  // ---- the move editor
  // Which step the move is on at frame f when each step lasts `every` frames (a fraction in between).
  function movePos(move, every, f) {
    var pos = 0, n = move.steps.length;
    for (var q = 0; q < f; q++) {
      if ((q + 1) % every === 0) { if (pos < n - 1) pos += 1; else if (!move.hold) pos = move.loop; }
    }
    return pos + (f % every) / every;
  }
  function createMoveBody(doc, o) {
    var h = ui.h, t = ui.t, M = ui.soundLanesModel;
    strips = {};
    var move = o.move;
    var lane = { steps: move.steps, loop: move.loop, hold: move.hold };
    if (!lane.hold) delete lane.hold; else delete lane.loop;
    var win = Math.min(72, Math.max(32, lane.steps.length + 8));
    var scale = lane.steps.reduce(function (m, v) { return Math.max(m, Math.abs(v)); }, 4);
    var keep = function (next) { return { steps: next.steps, loop: next.loop, hold: next.hold }; };
    var apply = function (next) { o.edit(function (m) { var out = Object.assign({}, m, { steps: next.steps }); delete out.loop; delete out.hold; if (next.hold) out.hold = true; else out.loop = next.loop; return out; }); };
    var pic = strip(doc, {
      name: 'move', laneName: t('moves.card'), label: t('moves.strip', { n: lane.steps.length }), lane: lane, win: win, height: 150, scale: scale,
      tool: o.tool,
      at: function (f) { return movePos(move, o.every, f % 64) / win; },
      step: function (cur, f, y) {
        var v = Math.round((0.5 - y) * 2 * scale);
        if (cur.steps[f] === v) return null;
        var out = JSON.parse(JSON.stringify(cur));
        out.steps[f] = v;
        return out;
      },
      commit: function (next) { apply(keep(next)); },
      loop: function (i) { apply(M.setLoop(lane, i)); },
      length: function (n) { apply(M.setLength('move', lane, n)); }
    });
    // The value axis at the left of the chart (+range, 0, -range) and each step's value under it.
    var sgn = function (n) { return n > 0 ? '+' + n : String(n); };
    var axis = h(doc, 'div', { class: 'sl-axis-labels', 'aria-hidden': 'true' }, [
      h(doc, 'span', { class: 'top', text: sgn(scale) }), h(doc, 'span', { class: 'mid', text: '0' }), h(doc, 'span', { class: 'low', text: sgn(-scale) })
    ]);
    var values = h(doc, 'div', { class: 'sl-step-values', 'aria-hidden': 'true' }, lane.steps.map(function (v, i) {
      return h(doc, 'span', { style: 'left: ' + ((i + 0.5) / win * 100) + '%', text: String(v) });
    }));
    var chart = h(doc, 'div', { class: 'sl-chart' }, [axis, pic, h(doc, 'span', { class: 'sl-chart-gap' }), values]);
    var text = textBox(doc, {
      id: 'move', label: t('moves.steps'), text: M.laneText('move', lane), help: 'lanes.text',
      parse: function (s) { return M.parseMove(s); },
      apply: function (r) { apply(r.lane); }
    });
    var controls = h(doc, 'div', { class: 'sl-controls sl-move-controls' }, [
      text,
      sw(doc, t('lanes.hold'), lane.hold, 'lanes.hold', function () { apply(M.setHold(lane, !lane.hold)); }),
      h(doc, 'span', { class: 'sl-count', text: t(lane.hold ? 'lanes.steps.held' : 'lanes.steps', { n: lane.steps.length, step: M.loopNumber(lane) }) })
    ]);
    // As heard: the move at the Every setting, for 64 frames, with its frame ruler and the playhead.
    var heard = M.moveHeard(move, o.every, 64);
    var hs = Math.max.apply(null, heard.map(Math.abs).concat([1]));
    var HW = 64 * 12, HH = 70;
    var hsvg = svgEl(doc, 'svg', { viewBox: '0 0 ' + HW + ' ' + HH, preserveAspectRatio: 'none', role: 'img', 'aria-label': t('moves.heard.strip', { n: o.every }) }, 'sl-svg sl-heard');
    var d = '';
    heard.forEach(function (v, i) {
      var y = HH / 2 - v / hs * (HH / 2 - 4);
      d += (i ? 'L' : 'M') + (i * 12) + ' ' + y.toFixed(1) + 'L' + ((i + 1) * 12) + ' ' + y.toFixed(1);
    });
    hsvg.appendChild(svgEl(doc, 'line', { x1: 0, x2: HW, y1: HH / 2, y2: HH / 2 }, 'sl-axis'));
    hsvg.appendChild(svgEl(doc, 'path', { d: d }, 'sl-heard-path'));
    var heardHead = h(doc, 'div', { class: 'sl-playhead', hidden: true, 'aria-hidden': 'true' });
    register({ el: heardHead, at: function (f) { return (f % 64) / 64; } });
    var hostHeard = h(doc, 'div', { class: 'sl-heard-host' }, [hsvg, heardHead]);
    var ruler = h(doc, 'div', { class: 'sl-heard-ruler', 'aria-hidden': 'true' });
    for (var f = 0; f < 64; f += 4) ruler.appendChild(h(doc, 'span', { style: 'left: ' + (f / 64 * 100) + '%', text: String(f) }));
    var rulerHead = h(doc, 'div', { class: 'sl-ruler-mark', hidden: true });
    ruler.appendChild(rulerHead);
    register({ el: rulerHead, at: function (fr) { return (fr % 64) / 64; }, marks: ruler.querySelectorAll('span'), win: 64, every: 4 });
    var element = h(doc, 'div', { class: 'sl-move', role: 'region', 'aria-label': t('moves.region') }, [
      h(doc, 'div', { class: 'sl-move-head' }, [h(doc, 'strong', { text: t('moves.steps') }), h(doc, 'span', { text: t('moves.steps.range') })]),
      chart, controls,
      h(doc, 'div', { class: 'sl-move-head sl-heard-head' }, [h(doc, 'strong', { text: t('moves.heard') }), h(doc, 'span', { text: t('moves.heard.every', { n: o.every }) })]),
      hostHeard, ruler,
      h(doc, 'div', { class: 'sl-syntax', 'data-help': 'lanes.text' }, [h(doc, 'span', { text: t('moves.syntax') })])
    ]);
    return { element: element };
  }

  // After the body is in the page: the text box being typed in is given back its text, focus and cursor
  // (each valid change draws the body again).
  function restoreTyping(root) {
    if (!typing) return;
    var input = null;
    Array.prototype.forEach.call(root.querySelectorAll('.sl-text'), function (e) { if (e.getAttribute('data-typing-id') === typing.id) input = e; });
    if (!input) { typing = null; return; }
    input.value = typing.text;
    input.focus();
    try { input.setSelectionRange(typing.start, typing.end); } catch { /* not a text field in this browser */ }
    input.dispatchEvent(new root.ownerDocument.defaultView.Event('sl-recheck'));
  }

  ui.restoreTyping = restoreTyping;
  ui.soundLanesChoice = attachChoice;
  ui.createLanesBody = createLanesBody;
  ui.createMoveBody = createMoveBody;
  ui.soundLanesPlay = startPlay;
})();
