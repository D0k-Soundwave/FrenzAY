// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-001, SND-002, SND-003. The Pro Sound stage, the Instrument Studio
// (roadmap M4.2; board desktop-04): the instrument's name, the three views
// (Simple, Draw, Advanced) that edit the same lines of the same instrument,
// Start from, Test, the live waveform drawn from the chip's own output, the
// Volume, Pitch, Noise and Mix lanes with the loop, the settings, the
// hardware envelope shapes, where the instrument is used and the keyboard
// (BGN-005: every change sounds). Every change is one step of undo. Loaded on
// first use (NFR-008); the workings are in instrument-model.js.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var SVG = 'http://www.w3.org/2000/svg';

  // Lane sizes in drawing units; the pictures stretch to the width they have.
  var BAR_W = 32, GAP = 3;
  var LANE_H = { volume: 150, pitch: 88, noise: 70, mix: 60 };
  var WAVE = { w: 800, h: 76 };
  var NOTE_C3 = 48;
  var CHANNEL_LETTERS = 'ABCDEF';

  // doc: the page. store: the app's store.
  // options: { sound(cell, channel) plays a note as the song would, welcome(): the stage has been drawn }
  // -> { element, update(state, changed), stale(), hint(state), key(event) }
  function createInstrumentStudio(doc, store, options) {
    var h = ui.h, t = ui.t, model = ui.instrumentModel, core = App.core;
    var o = options || {};
    var element = h(doc, 'section', { class: 'studio', 'aria-label': t('studio.label') });
    var view = 'draw';        // simple, draw or advanced
    var tool = 'draw';        // draw, line or select
    var selection = null;     // { from, to }: bars chosen with Select
    var testNote = NOTE_C3;
    var stale = true;
    var drag = null;          // a drawing in progress

    function song() { return store.state.song; }
    function index() {
      // The place in the list of the instrument chosen (the store holds its id).
      var s = store.state.instrument;
      var at = typeof s === 'number' ? core.instrumentPlace(song(), s) : -1;
      if (at !== -1) return at;
      return song().samples.length ? 0 : -1;
    }
    var LM = ui.soundLanesModel;
    var forms = {};           // instrument number -> 'table' or 'lanes': the view chosen (sound-lanes.md 7.1)
    var every = 2;            // the move editor's listening setting: frames a step (never stored)
    var hearOn = 'note';      // the move editor's listening setting: note or buzz (never stored)
    // The instrument as the editors hold it (core.instrumentForm.editable), in either shape the song holds.
    function raw() { var i = index(); return i < 0 ? null : core.instrumentForm.editable(song().samples[i]); }
    // The view this sound is shown in: the one chosen where it can be shown, else lanes for a lane sound.
    function formOf(s, i) {
      var f = forms[i];
      if (f === 'table' && !LM.tableOff(s)) return 'table';
      if (f === 'lanes' && !LM.lanesOff(s)) return 'lanes';
      return core.isLaneSound(s) ? 'lanes' : 'table';
    }
    // The sound as the table views edit it: a lane sound in Table view is its table.
    function tableForm(r) {
      if (!core.isLaneSound(r)) return r;
      var out = copy(r), t = LM.asTable(r);
      delete out.lanes;
      out.frames = t.frames;
      out.loop = t.loop;
      return out;
    }
    function sample() {
      var r = raw(), i = index();
      return r && core.isLaneSound(r) && formOf(r, i) === 'table' ? tableForm(r) : r;
    }
    function selectedMove() {
      var st = store.state, m = st.move;
      return typeof m === 'number' && st.moveFor === st.instrument && (song().moves || [])[m] ? m : -1;
    }
    function copy(x) { return JSON.parse(JSON.stringify(x)); }
    function noteName(n) { return ui.tracker && ui.tracker.noteName ? ui.tracker.noteName(n) : String(n); }

    // ---- editing: each change is one step of undo, and is heard
    // fn(sample) changes a copy and says whether it did.
    function change(fn, step) {
      var i = index();
      if (i < 0) return false;
      var wasLanes = core.isLaneSound(song().samples[i]);
      var before = sample();
      var draft = copy(before);
      if (!fn(draft)) return false;
      model.keepEnvelope(draft, before);
      // An edit in Table view of a lane sound: the shortest lanes that give the same lines (sound-lanes.md 8.5).
      if (wasLanes) draft = LM.toTableSound(draft, { frames: draft.frames, loop: draft.loop });
      return put(draft, step);
    }
    // The sound changed or swapped in its slot keeps the slot's id, so every note that uses it plays the new
    // sound (FMT-033, sound-ids.md 2).
    function put(draft, step, vars) {
      var i = index();
      var done = store.edit(function (s) {
        var id = s.samples[i] ? s.samples[i].id : undefined;
        if (id !== undefined) draft.id = id; else delete draft.id;
        // Kept in the shape the song holds its instruments in.
        s.samples[i] = core.instrumentForm.shapedLike(s.samples[i], draft);
        return true;
      }, null,
        { id: step || 'studio.step.edit', vars: Object.assign({ nn: model.numberOf(i) }, vars || {}) });
      if (done && ui.interact.hearing()) hear();   // heard unless Settings says not (interaction.md 1.9)
      return done;
    }
    // Lanes view: fn changes a copy of the sound's lanes and gives them (or false); one step of undo.
    function editLanes(fn, name) {
      var r = raw();
      if (!r) return false;
      var lanes = copy(LM.asLanes(r));
      var out = fn(lanes);
      if (!out) return false;
      var next = LM.toLanesSound(r, out);
      if (JSON.stringify(next) === JSON.stringify(r)) return false;
      // The sound may now be stored as a table (smallest first); the view stays the one it is edited in.
      forms[index()] = 'lanes';
      return put(next, 'lanes.step.edit', { lane: t('lanes.' + name) });
    }
    // A move: fn gives the changed move (or false); one step of undo.
    function editMove(fn, step) {
      var mi = selectedMove();
      if (mi < 0) return false;
      var out = fn(copy(song().moves[mi]));
      if (!out || JSON.stringify(out) === JSON.stringify(song().moves[mi])) return false;
      var done = store.edit(function (sg) { sg.moves[mi] = out; return true; }, null, { id: step || 'moves.step.edit', vars: { nn: model.numberOf(mi) } });
      if (done && ui.interact.hearing()) hearMove();
      return done;
    }
    // Draw a wave (SND-025): the chip's closest way to a drawn cycle, given
    // to this instrument with Use it (one undo step).
    function machineOf() { var m = song().target && song().target.machine; return core.machines.chipClock(m) > 0 ? m : undefined; }
    function openDraw() {
      var root = doc.getElementById('app') || doc.body;
      var panel = null;
      ui.openDialog(root, {
        name: t('draw.title'), cls: 'menu-dialog draw-dialog',
        escape: function (close) { if (panel) panel.stop(); close(); },
        build: function (close) {
          var use = h(doc, 'button', { class: 'button primary draw-use', type: 'button', disabled: true, 'data-help': 'draw.use', text: t('draw.use'),
            on: { click: function () {
              var r = panel.result();
              if (!r) return;
              panel.stop();
              close();
              var way = model.holdableWay(r);
              // The whole drawing: the loudness, hiss, square and pitch strips as well as the tone's way.
              var drawn = panel.draft(), at = panel.note();
              var clock = core.machines.chipClock(machineOf() || core.machines.listed()[0].id);
              if (change(function (d) { return model.applyDrawn(d, drawn, at, clock); })) store.set({ notice: t(way === r.best ? 'draw.used' : 'draw.used.near', { way: panel.wayWords(way) }) });
            } } });
          panel = ui.createDrawWave(doc, {
            machine: machineOf,
            noteName: noteName, audio: o.audio, busy: function () { return false; },
            chip: function () { var c = song().target && song().target.chipType; return (c && c[0]) || 'AY'; },
            changed: function (r) { use.disabled = !r; }
          });
          panel.reset();
          return [panel.element, h(doc, 'div', { class: 'dialog-buttons' }, [use,
            h(doc, 'button', { class: 'button', type: 'button', text: t('tempo.cancel'), on: { click: function () { panel.stop(); close(); } } })])];
        }
      });
    }
    // The playhead runs over the strips while a test sounds: the frames the strips show, or the 64 a move is heard for.
    function runHead(frames) { if (ui.soundLanesPlay) ui.soundLanesPlay(doc, frames, o.audioLatency); }
    function hear() {
      if (selectedMove() >= 0) { hearMove(); return; }
      var s = raw();
      if (!s || !o.sound) return;
      runHead(formOf(s, index()) === 'lanes' ? 72 : 48);
      o.sound(model.testCell(song(), s, core.instrumentIdAt(song(), index()), testNote), 0);
    }
    // A move is heard on a note of the chosen sound (a sound that buzzes for the buzz): the effect is the same
    // one the grid's cell gives, at the Every setting.
    function hearMove() {
      var mi = selectedMove();
      if (mi < 0 || !o.sound) return;
      var at = index(), smp = raw();
      if (hearOn === 'buzz' && !(smp && core.soundUsesBuzz(smp))) {
        song().samples.some(function (c, k) { if (core.soundUsesBuzz(c)) { at = k; smp = core.instrumentForm.editable(c); return true; } return false; });
      }
      if (!smp) { store.set({ notice: t('moves.test.none') }); return; }
      runHead(64);
      var cell = model.testCell(song(), smp, core.instrumentIdAt(song(), at), testNote);
      cell.effects = [{ type: hearOn === 'buzz' ? 'buzzMove' : 'move', frames: every, move: mi + 1 }];
      o.sound(cell, 0);
    }

    // ---- the head: name, views, tools, Start from, Test
    var title = h(doc, 'div', { class: 'studio-title', 'data-help': 'sound.title' });
    var views = h(doc, 'div', { class: 'segments studio-views', role: 'radiogroup', 'aria-label': t('studio.view.label') },
      ['simple', 'draw', 'advanced'].map(function (v) {
        return h(doc, 'button', {
          class: 'segment', type: 'button', role: 'radio', 'data-view': v, 'data-help': 'sound.view.' + v, 'aria-checked': 'false',
          text: t('studio.view.' + v), on: { click: function () { view = v; selection = null; draw(); } }
        });
      }));
    var tools = h(doc, 'div', { class: 'segments studio-tools', role: 'radiogroup', 'aria-label': t('studio.tools.label') },
      ['draw', 'line', 'select'].map(function (name) {
        var b = h(doc, 'button', {
          class: 'icon-button studio-tool', type: 'button', role: 'radio', 'data-tool': name, 'data-help': 'sound.tool.' + name,
          'aria-label': t('sound.tool.' + name), 'aria-checked': 'false', on: { click: function () { tool = name; selection = null; draw(); } }
        });
        b.appendChild(ui.icon(doc, name === 'draw' ? 'pencil' : name, 16));
        return b;
      }));
    // The tool the strips draw with in the Lanes view and the move editor: the pencil or the line (Select is for the table's bars).
    function stripTool() { return tool === 'line' ? 'line' : 'draw'; }
    function syncTools(mode) {
      var plain = mode !== 'table';
      Array.prototype.forEach.call(tools.children, function (b) {
        var name = b.getAttribute('data-tool');
        b.hidden = plain && name === 'select';
        b.setAttribute('aria-checked', String(plain ? name === stripTool() : name === tool));
      });
      tools.hidden = plain ? false : view !== 'draw';
    }
    var chipRow = h(doc, 'div', { class: 'studio-chips', role: 'group', 'aria-label': t('studio.chips.label') });
    chipRow.appendChild(h(doc, 'span', { class: 'studio-chips-label', 'data-help': 'sound.start-from', text: t('sound.start-from') }));
    var CHIP_IDS = { pluck: 'pluck', buzzBass: 'buzz-bass', kick: 'kick', snare: 'snare', hat: 'hat', tom: 'tom', clap: 'clap', flute: 'flute', pad: 'pad' };
    // Hat, Tom and Clap have no help-text words yet: their names are stand-ins.
    function chipName(id) { return t('sound.preset.' + CHIP_IDS[id]); }
    var chipButtons = {};
    App.presets.instrumentChips.ids.forEach(function (id) {
      chipButtons[id] = h(doc, 'button', {
        class: 'chip', type: 'button', 'data-chip': id, 'data-help': 'sound.preset.' + CHIP_IDS[id], 'aria-pressed': 'false',
        text: chipName(id), on: { click: function () { startFrom(id); } }
      });
      chipRow.appendChild(ui.foldMark(chipButtons[id], 'chip-' + id));
    });
    // The row folds the chips it has no room for into More, the last first (UIX-039; src/ui/fold-orders.js 'pro-sound-chips').
    var chipMore = ui.foldMoreButton(doc);
    chipRow.appendChild(ui.foldMark(chipMore, 'more'));
    ui.foldMark(chipRow.firstChild, 'label');
    ui.foldRow(doc, chipRow, 'pro-sound-chips', { more: chipMore, tools: function () { return false; }, menu: 'write-folded' });
    var testButton = h(doc, 'button', { class: 'button primary studio-test', type: 'button', 'data-help': 'sound.test', on: { click: function () { hear(); } } });
    var drawOpen = h(doc, 'button', { class: 'button draw-open', type: 'button', 'data-help': 'sounds.make.draw', text: t('draw.title'), on: { click: function () { openDraw(); } } });
    // Table / Lanes: two views of the same sound (sound-lanes.md 7.1); one is shown disabled, with its reason, where the sound cannot be written that way.
    var formSwitch = h(doc, 'div', { class: 'segments studio-forms', role: 'radiogroup', 'aria-label': t('sound.view') },
      ['table', 'lanes'].map(function (f) {
        return h(doc, 'button', {
          class: 'segment', type: 'button', role: 'radio', 'data-form': f, 'data-help': 'sound.view.lanes', 'aria-checked': 'false', text: t('sound.view.' + f),
          on: { click: function () {
            if (this.getAttribute('aria-disabled') === 'true') return;
            forms[index()] = f;
            draw();
          } }
        });
      }));
    var summary = h(doc, 'span', { class: 'studio-summary', 'aria-live': 'polite' });
    // The move editor's listening settings (sound-lanes.md 8.2): Hear on, and Every n frames.
    var hearGroup = h(doc, 'div', { class: 'segments studio-hear', role: 'radiogroup', 'aria-label': t('moves.hearOn') },
      ['note', 'buzz'].map(function (k) {
        return h(doc, 'button', { class: 'segment', type: 'button', role: 'radio', 'data-hear': k, 'data-help': 'moves.list', 'aria-checked': 'false', text: t('moves.hearOn.' + k),
          on: { click: function () { hearOn = k; draw(); hearMove(); } } });
      }));
    var everyValue = h(doc, 'span', { class: 'studio-every-value' });
    var moveBar = h(doc, 'div', { class: 'studio-movebar' }, [
      h(doc, 'span', { class: 'studio-movebar-label', text: t('moves.hearOn') }), hearGroup,
      h(doc, 'span', { class: 'studio-movebar-label', text: t('moves.every') }),
      h(doc, 'button', { class: 'icon-button studio-every', type: 'button', 'data-every': 'less', 'data-help': 'moves.list', 'aria-label': t('moves.every.less'), text: '-', on: { click: function () { every = Math.max(1, every - 1); draw(); hearMove(); } } }),
      everyValue,
      h(doc, 'button', { class: 'icon-button studio-every', type: 'button', 'data-every': 'more', 'data-help': 'moves.list', 'aria-label': t('moves.every.more'), text: '+', on: { click: function () { every = Math.min(16, every + 1); draw(); hearMove(); } } })
    ]);
    // Zoom along the frames (interaction.md 1.7): the Draw view's lanes; the Lanes view's and the move editor's strips.
    // The Draw view's sit under its frame numbers (the head is full); the Lanes view's in the head.
    var zoomDraw = ui.interact.zoomTools(doc, 'sound-editors');
    var zoomDrawRow = h(doc, 'div', { class: 'studio-zoom-row' }, [zoomDraw]);
    var zoomStrips = ui.interact.zoomTools(doc, 'sound-lanes');
    var head = h(doc, 'div', { class: 'studio-head' }, [title, formSwitch, views, tools, zoomStrips, summary, moveBar, chipRow, h(doc, 'span', { class: 'grow' }), drawOpen, testButton]);

    // Start from a ready-made sound: the lanes are replaced, keeping the name; Undo brings them back.
    function startFrom(id) {
      var s = sample();
      if (!s) return;
      var made = App.presets.instrumentChips.make(id);
      made.name = s.name || made.name;
      if (JSON.stringify(made) === JSON.stringify(s)) { hear(); return; }
      put(made, 'studio.step.start-from', { preset: chipName(id) });
    }

    // ---- the body, drawn again for each change
    var panel = h(doc, 'aside', { class: 'studio-panel', role: 'document', 'aria-label': t('studio.settings') });
    var main = h(doc, 'div', { class: 'studio-main' });
    var workspace = h(doc, 'div', { class: 'studio-work' }, [main, panel]);
    // The keyboard is shown in the dock at the foot of the window (the frame puts it there).
    var dock = h(doc, 'div', { class: 'studio-keys' });
    element.appendChild(head);
    element.appendChild(workspace);
    // (the touch keyboard and its Show button are added where they are made, below)

    function svg(tag, attrs) {
      var e = doc.createElementNS(SVG, tag);
      Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, String(attrs[k])); });
      return e;
    }

    // ---- the waveform: what the chip makes, drawn from its own output
    var waveHost = h(doc, 'div', { class: 'studio-wave', 'data-help': 'sound.waveform' });
    function waveFrames(s) {
      var cell = model.testCell(song(), s, core.instrumentIdAt(song(), index()), testNote);
      var one = {};
      Object.keys(song()).forEach(function (key) { one[key] = song()[key]; });
      var channels = core.songChips.channelCount(song()), lists = [];
      for (var c = 0; c < channels; c++) lists.push([c === 0 ? cell : null]);
      one.patterns = [{ rows: 1, channels: App.core.songChips.cellsFrom(lists) }];
      one.positions = [0];
      one.loopPosition = 0;
      delete one.loopRow;
      delete one.loopEnd;
      one.speed = Math.max(25, Math.min(72, s.frames.length + 8));
      delete one.sections; delete one.chordTrack; delete one.subsongs;
      // The test note is on channel 0: chip 0's frames.
      return core.songChips.framesOf(core.sequenceSong(one), core.songChips.chipOf(0)).slice(0, one.speed);
    }
    function drawWave(s) {
      ui.clear(waveHost);
      var peaks = [];
      try {
        var frames = waveFrames(s);
        var machine = song().target;
        var r = App.engine.renderOffline(frames, { clock: machine.clock, rate: core.rateOf(song()), sampleRate: 44100, chipType: machine.chipType[0] || 'AY', stereo: 'MONO', machine: machine.machine });
        var per = Math.max(1, Math.floor(r.left.length / WAVE.w));
        for (var x = 0; x < WAVE.w; x++) {
          var lo = 0, hi = 0;
          for (var k = x * per; k < Math.min(r.left.length, (x + 1) * per); k++) { var v = r.left[k]; if (v < lo) lo = v; if (v > hi) hi = v; }
          peaks.push([lo, hi]);
        }
      } catch { peaks = []; }
      var peak = peaks.reduce(function (m, p) { return Math.max(m, -p[0], p[1]); }, 0.0001);
      var mid = WAVE.h / 2, path = '';
      peaks.forEach(function (p, x) { path += 'M' + x + ' ' + (mid - p[1] / peak * (mid - 4)).toFixed(1) + 'V' + (mid - p[0] / peak * (mid - 4)).toFixed(1); });
      var pic = svg('svg', { viewBox: '0 0 ' + WAVE.w + ' ' + WAVE.h, preserveAspectRatio: 'none', class: 'wave-svg', role: 'img', 'aria-label': t('sound.waveform') });
      pic.appendChild(svg('path', { d: path, class: 'wave-path' }));
      waveHost.appendChild(pic);
    }

    // ---- lanes
    var laneSvgs = {};
    function bars(s) { return model.barCount(s); }
    function barX(b) { return b * BAR_W; }
    function laneWidth(s) { return bars(s) * BAR_W; }
    function valueY(lane, y) {
      var H = LANE_H[lane], f = Math.max(0, Math.min(1, y / H));
      var r = model.RANGE[lane];
      if (lane === 'volume') return Math.round(r[1] - f * (r[1] - r[0]));
      return Math.round(r[1] - f * (r[1] - r[0]));
    }
    function lane(s, name) {
      var W = laneWidth(s), H = LANE_H[name], n = bars(s);
      var pic = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, preserveAspectRatio: 'none', class: 'lane-svg lane-' + name, 'data-lane': name });
      pic.appendChild(svg('rect', { x: 0, y: 0, width: W, height: H, class: 'lane-back' }));
      var loopBar = Math.floor(s.loop / model.stepOf(s));
      pic.appendChild(svg('rect', { x: barX(loopBar), y: 0, width: W - barX(loopBar), height: H, class: 'lane-loop' }));
      if (name === 'pitch') pic.appendChild(svg('line', { x1: 0, y1: H / 2, x2: W, y2: H / 2, class: 'lane-zero' }));
      for (var b = 0; b < n; b++) {
        var v = model.valueAt(s, name, b), x = barX(b) + GAP / 2, w = BAR_W - GAP;
        var inLoop = b >= loopBar;
        if (name === 'volume') {
          var hh = v / 15 * H;
          if (hh > 0) pic.appendChild(svg('rect', { x: x, y: H - hh, width: w, height: hh, class: 'bar bar-volume' + (inLoop ? ' in-loop' : '') }));
          else pic.appendChild(svg('rect', { x: x, y: H - 2, width: w, height: 2, class: 'bar bar-empty' }));
        } else if (name === 'pitch' || name === 'noise') {
          var r = model.RANGE[name], cell = H / (r[1] - r[0] + 1);
          var cy = name === 'pitch' ? H / 2 : H * r[1] / (r[1] - r[0]) ;
          var len = Math.max(cell, Math.abs(v) * cell);
          if (v === 0) pic.appendChild(svg('rect', { x: x, y: cy - 1, width: w, height: 2, class: 'bar bar-empty' }));
          else pic.appendChild(svg('rect', { x: x, y: v > 0 ? cy - v * cell : cy, width: w, height: len, class: 'bar bar-' + name + (inLoop ? ' in-loop' : '') }));
        } else {
          var m = v, rowH = (H - 8) / 3;
          model.MIX_ROWS.forEach(function (row, ri) {
            pic.appendChild(svg('rect', { x: x, y: 4 + ri * rowH, width: w, height: rowH - 3, class: 'cell cell-' + row + (m[row] ? ' on' : '') }));
          });
        }
      }
      if (selection) pic.appendChild(svg('rect', { x: barX(selection.from), y: 0, width: (selection.to - selection.from + 1) * BAR_W, height: H, class: 'lane-selection' }));
      // Where a moved run will land (interaction.md 1.2).
      if (selection && dropAt !== null) pic.appendChild(svg('rect', { x: barX(dropAt), y: 0, width: (selection.to - selection.from + 1) * BAR_W, height: H, class: 'lane-drop' }));
      // Both ends of the loop: where it starts, and the last frame, where it goes back.
      pic.appendChild(svg('line', { x1: barX(loopBar), y1: 0, x2: barX(loopBar), y2: H, class: 'loop-line' }));
      pic.appendChild(svg('line', { x1: W - 0.5, y1: 0, x2: W - 0.5, y2: H, class: 'loop-line' }));
      // Each bar as an item of the interaction standard, on top (its presses still reach the lane).
      for (var hb = 0; hb < n; hb++) pic.appendChild(svg('rect', { x: barX(hb), y: 0, width: BAR_W, height: H, class: 'bar-hit', 'data-ia-item': 's' + hb }));
      wireLane(pic, name);
      return pic;
    }

    // Pointer: a bar and a value from where it is.
    function place(pic, name, s, event) {
      var box = pic.getBoundingClientRect();
      var fx = (event.clientX - box.left) / Math.max(1, box.width), fy = (event.clientY - box.top) / Math.max(1, box.height);
      var bar = Math.max(0, Math.min(bars(s) - 1, Math.floor(fx * bars(s))));
      var y = fy * LANE_H[name];
      var out = { bar: bar, y: y };
      if (name === 'mix') {
        var rowH = (LANE_H.mix - 8) / 3;
        out.row = model.MIX_ROWS[Math.max(0, Math.min(2, Math.floor((y - 4) / rowH)))];
      } else out.value = valueY(name, y);
      return out;
    }
    // The drawing is followed by the window, not by the lane: the lanes are
    // drawn again as the bars change, and the one the pointer went down on
    // goes with them.
    function wireLane(pic, name) {
      pic.addEventListener('pointerdown', function (event) {
        if (event.button !== undefined && event.button !== 0) return;
        var cur = sample();
        // A second finger never draws: it ends the stroke of the first without a change (two fingers scroll).
        if (drag && event.pointerType === 'touch' && drag.type === 'touch' && event.pointerId !== drag.pid) { drag.cancel(); return; }
        if (!cur || drag) return;
        var p = place(pic, name, cur, event);
        if (event.altKey) { change(function (d) { return model.setLoop(d, p.bar * model.stepOf(d)); }); event.preventDefault(); return; }
        var win = doc.defaultView;
        if (tool === 'select') {
          // interaction.md 1.1 and 1.2: a press inside the chosen run moves it (with Ctrl, copies it); Shift, Ctrl or the
          // Choose switch widen the run to this bar; else this bar is chosen and a drag chooses on.
          var mode = ui.interact.how(event, ui.interact.chooseOn());
          if ((mode === 'only' || event.ctrlKey || event.metaKey) && selection && p.bar >= selection.from && p.bar <= selection.to) { startMove(name, p, event); event.preventDefault(); return; }
          if (mode !== 'only' && selection) {
            var a = selAnchor === null ? selection.from : selAnchor;
            selection = { from: Math.min(a, p.bar), to: Math.max(a, p.bar) };
            drawLanes();
            event.preventDefault();
            return;
          }
          selection = { from: p.bar, to: p.bar };
          selAnchor = p.bar;
          drag = { kind: 'select', name: name, anchor: p.bar };
        } else {
          var line = event.shiftKey || tool === 'line';
          drag = { kind: line ? 'line' : 'draw', name: name, base: copy(cur), draft: copy(cur), from: p, last: p, on: null };
          if (name === 'mix') drag.on = !model.valueAt(cur, 'mix', p.bar)[p.row];
          if (!line) applyDraw(p);
        }
        event.preventDefault();
        drag.pid = event.pointerId;
        drag.type = event.pointerType;
        var move = function (e) {
          if (!drag || e.pointerId !== drag.pid) return;
          var q = place(laneSvgs[name], name, drag.draft || sample(), e);
          if (drag.kind === 'select') { selection = { from: Math.min(drag.anchor, q.bar), to: Math.max(drag.anchor, q.bar) }; drawLanes(); return; }
          if (drag.kind === 'line') {
            drag.draft = copy(drag.base);
            if (name === 'mix') { for (var b = Math.min(drag.from.bar, q.bar); b <= Math.max(drag.from.bar, q.bar); b++) model.setBar(drag.draft, 'mix', b, { row: drag.from.row, on: drag.on === null ? true : drag.on }); }
            else model.setLine(drag.draft, name, drag.from.bar, drag.from.value, q.bar, q.value);
          } else applyDraw(q);
          drawLanes(drag.draft);
        };
        var up = function (e) {
          if (e && drag && e.pointerId !== undefined && e.pointerId !== drag.pid) return;
          win.removeEventListener('pointermove', move);
          win.removeEventListener('pointerup', up);
          win.removeEventListener('pointercancel', up);
          var d = drag; drag = null;
          if (!d) return;
          if (d.kind === 'select') { drawLanes(); return; }
          // A press the browser or a long press took over (pointercancel) draws nothing.
          if (e && e.type === 'pointercancel') { drawLanes(); return; }
          if (JSON.stringify(d.draft) !== JSON.stringify(d.base)) put(d.draft, 'studio.step.draw');
          else drawLanes();
        };
        drag.cancel = function () {
          win.removeEventListener('pointermove', move);
          win.removeEventListener('pointerup', up);
          win.removeEventListener('pointercancel', up);
          drag = null;
          drawLanes();
        };
        win.addEventListener('pointermove', move);
        win.addEventListener('pointerup', up);
        win.addEventListener('pointercancel', up);
        drawLanes(drag.draft);
      });
    }
    // ---- the bars as items (docs/design/interaction.md 1.1 to 1.5, section 2's Sound editors
    // row): the choice is one run of bars, as the tracker's block. Copy, Paste (after the run,
    // else at the end), Duplicate, Delete; Left and Right nudge the run; Up and Down make its
    // bars louder or softer by one; a drag inside the run moves it (Ctrl copies, Esc cancels).
    var selAnchor = null;     // the bar a Shift or Ctrl press widens from
    var dropAt = null;        // where a run being dragged will land
    function runOf(d, sel) {
      var step = model.stepOf(d);
      return { a: sel.from * step, b: Math.min(d.frames.length, (sel.to + 1) * step), step: step };
    }
    function chooseRun(from, to) {
      var s = sample();
      if (!s || to < from) { selection = null; drawLanes(); return; }
      var n = bars(s);
      selection = { from: Math.max(0, Math.min(n - 1, from)), to: Math.max(0, Math.min(n - 1, to)) };
      drawLanes();
      ui.interact.refreshZoomTools();   // Zoom to the choice is on while bars are chosen (1.7)
    }
    // Puts frames in at frame `at` (the loop stays on its frame); false when the sound would be too long.
    function insertFrames(d, at, frames) {
      if (!frames.length || d.frames.length + frames.length > model.maxFrames()) return false;
      Array.prototype.splice.apply(d.frames, [at, 0].concat(copy(frames)));
      if (d.loop >= at) d.loop += frames.length;
      if (d.meta) delete d.meta.simple;
      return true;
    }
    // Moves the chosen run `by` bars (or puts a copy there); the run then chosen where it landed.
    function moveRun(by, copying) {
      var sel = selection;
      if (!sel || !by) return false;
      var landed = null;
      var done = change(function (d) {
        var r = runOf(d, sel), len = sel.to - sel.from + 1, n = bars(d);
        var block = d.frames.slice(r.a, r.b);
        var to = Math.max(0, Math.min(copying ? n : n - len, sel.from + by));
        if (copying) {
          if (!insertFrames(d, Math.min(d.frames.length, to * r.step), block)) return false;
        } else {
          if (to === sel.from) return false;
          var loopFrame = d.loop;
          d.frames.splice(r.a, r.b - r.a);
          Array.prototype.splice.apply(d.frames, [to * r.step, 0].concat(block));
          d.loop = Math.min(d.frames.length - 1, loopFrame);
          if (d.meta) delete d.meta.simple;
        }
        landed = { from: to, to: to + len - 1 };
        return true;
      }, 'studio.step.edit');
      if (done && landed) chooseRun(landed.from, landed.to);
      return done;
    }
    function startMove(name, p, event) {
      var win = doc.defaultView, pid = event.pointerId, by = 0;
      var finish = function () {
        win.removeEventListener('pointermove', mv);
        win.removeEventListener('pointerup', up);
        win.removeEventListener('pointercancel', up);
        dropAt = null;
      };
      var s = ui.interact.beginDrag({ kind: 'move', copies: true, cancel: function () { finish(); drawLanes(); } });
      s.update(event);
      var mv = function (e) {
        if (e.pointerId !== pid || s.ended) return;
        s.update(e);
        var q = place(laneSvgs[name], name, sample(), e);
        by = q.bar - p.bar;
        var len = selection.to - selection.from + 1, n = bars(sample());
        dropAt = by ? Math.max(0, Math.min(s.copy() ? n : n - len, selection.from + by)) : null;
        drawLanes();
      };
      var up = function (e) {
        if (e.pointerId !== pid) return;
        finish();
        if (s.ended) return;
        var copying = s.copy();
        s.end();
        if (e.type === 'pointercancel' || !moveRun(by, copying)) drawLanes();
      };
      win.addEventListener('pointermove', mv);
      win.addEventListener('pointerup', up);
      win.addEventListener('pointercancel', up);
    }
    // Pastes frames after the chosen run, else at the end; the pasted run is then chosen. loudness: a run of the
    // Lanes view's loudness steps instead, made into frames where they go (instrument-model.js framesOfLoudness).
    function pasteFrames(frames, loudness) {
      var sel = selection, at = null, n = 0;
      var done = change(function (d) {
        var step = model.stepOf(d);
        at = sel ? Math.min(d.frames.length, (sel.to + 1) * step) : d.frames.length;
        var add = loudness ? model.framesOfLoudness(d, at, loudness) : frames;
        n = add.length;
        return insertFrames(d, at, add);
      }, 'studio.step.edit');
      if (done) { var st = model.stepOf(sample()); chooseRun(Math.floor(at / st), Math.floor(at / st) + Math.ceil(n / st) - 1); }
      return done;
    }
    function runFrames() { var s = sample(); if (!s || !selection) return []; var r = runOf(s, selection); return copy(s.frames.slice(r.a, r.b)); }
    // Registered once the lanes' host exists (below).
    function wireItems() {
    ui.interact.register('sound-editors', {
      root: lanesHost, axis: 'x',
      probe: function () {
        var s = sample(), n = s ? bars(s) : 0, items = [];
        for (var b = 0; b < n; b++) items.push({ id: 's' + b, t: b, p: model.valueAt(s, 'volume', b), len: 1 });
        var chosen = [];
        if (selection && view === 'draw') for (var c = selection.from; c <= Math.min(n - 1, selection.to); c++) chosen.push('s' + c);
        var hit = lanesHost.querySelector('.bar-hit');
        return { axis: 'x', unit: 1, step: hit ? hit.getBoundingClientRect().width : 0, chosen: chosen, items: items };
      },
      selectAll: function () { var s = sample(); if (s) { selAnchor = 0; chooseRun(0, bars(s) - 1); } },
      choose: function (ids) {
        var list = ids.map(function (id) { return Number(id.slice(1)); });
        if (!list.length) { selection = null; drawLanes(); return; }
        chooseRun(Math.min.apply(null, list), Math.max.apply(null, list));
      },
      clear: function () { if (!selection) return false; selection = null; drawLanes(); return true; },
      copy: function () { var f = runFrames(); return f.length ? { kind: 'steps', data: { frames: f } } : null; },
      // Frames copied here; or a run of the Lanes view's loudness lane, the one lane both views count the same.
      paste: function (c) {
        if (c && c.kind === 'lane-steps' && c.data && c.data.lane === 'volume' && Array.isArray(c.data.steps) && c.data.steps.length) return pasteFrames(null, c.data.steps);
        return !!(c && c.kind === 'steps' && c.data && c.data.frames && c.data.frames.length) && pasteFrames(c.data.frames);
      },
      duplicate: function () { var f = runFrames(); return f.length ? pasteFrames(f) : false; },
      remove: function () { if (!selection) return false; cut(); return true; },
      nudge: function (by) { return moveRun(by, false); },
      // Up and Down: louder or softer by one (a step has no pitch of its own to move).
      pitch: function (by, unit) {
        if (!selection || unit === 'octave') return undefined;
        var sel = selection;
        change(function (d) {
          var r = runOf(d, sel), did = false;
          for (var i = r.a; i < r.b; i++) {
            var v = Math.max(0, Math.min(15, d.frames[i].volume + by));
            if (v !== d.frames[i].volume) { d.frames[i].volume = v; did = true; }
          }
          if (did && d.meta) delete d.meta.simple;
          return did;
        }, 'studio.step.edit');
        drawLanes();
        return true;
      }
    });
    // The bar's own menu (1.5, section 2): Copy lane, Paste lane, Loop starts here, then the Edit rows; a
    // double click types its value (the Advanced view, its row's first box). The other rows of section 2
    // (Back to normal, Hold here, Draw a straight line to here) are not built.
    function barAt(target) {
      var el = target && target.closest ? target.closest('[data-ia-item]') : null;
      return el && lanesHost.contains(el) ? { el: el, bar: Number(el.getAttribute('data-ia-item').slice(1)) } : null;
    }
    function currentBar() {
      var bar = selection ? selection.from : 0;
      var el = lanesHost.querySelector('[data-ia-item="s' + bar + '"]');
      return el ? { el: el, bar: bar } : null;
    }
    // Whether Paste lane would change `lane` of the sound shown (tried on a copy).
    function canPasteLane(lane) {
      var c = ui.interact.latest(), s = sample();
      return !!(s && c && c.kind === 'lane' && model.pasteLane(copy(s), lane, c.data));
    }
    function barMenu(ctx) {
      // A long press on the pencil's lane: the stroke it began is not drawn.
      if (drag && drag.cancel) drag.cancel();
      // The lane pressed, for Copy lane and Paste lane (the loudness lane from the keyboard).
      var laneEl = ctx.el && ctx.el.closest ? ctx.el.closest('[data-lane]') : null;
      var laneName = laneEl && model.LANES.indexOf(laneEl.getAttribute('data-lane')) !== -1 ? laneEl.getAttribute('data-lane') : 'volume';
      if (!selection || ctx.bar < selection.from || ctx.bar > selection.to) { selAnchor = ctx.bar; chooseRun(ctx.bar, ctx.bar); }
      var el = lanesHost.querySelector('[data-ia-item="s' + ctx.bar + '"]') || ctx.el;
      ctx.el = el;   // the bars were drawn again: the menu opens at the new one
      return {
        anchor: el,
        view: 'sound-editors', label: t('studio.lane.volume') + ' ' + (ctx.bar + 1),
        help: lanesHost.querySelector('.lane-label[data-help="sound.lane.volume"]') || null,
        own: [
          // Copy lane and Paste lane (section 2): the lane's value on every frame, in place of the same lane of
          // this or another sound, one undo step (instrument-model.js laneClip, pasteLane).
          { key: 'lane.copy', cmd: 'lane.copy', run: sample() ? function () { ui.interact.put('lane', model.laneClip(sample(), laneName), 'sound-editors'); } : null },
          { key: 'lane.paste', cmd: 'lane.paste', run: canPasteLane(laneName) ? function () {
            var c = ui.interact.latest();
            change(function (d) { return model.pasteLane(d, laneName, c && c.data); }, 'studio.step.edit');
          } : null },
          { key: 'loop.start-position', cmd: 'loop', run: function () { change(function (d) { return model.setLoop(d, ctx.bar * model.stepOf(d)); }); } }
        ]
      };
    }
    // The Menu key and Shift+F10 when the keys are with this view (the bars take no focus).
    ui.interact.view('sound-editors').openMenu = function () {
      var ctx = currentBar();
      if (!ctx) return false;
      var m = barMenu(ctx);
      ui.interact.openItemMenu(m.anchor, m);
      return true;
    };
    ui.interact.attachMenus(lanesHost, {
      view: 'sound-editors',
      pressDouble: true,
      itemAt: barAt,
      current: currentBar,
      menu: function (ctx) { return barMenu(ctx); },
      main: function (ctx) {
        var s = sample();
        if (!s) return false;
        var frame = ctx.bar * model.stepOf(s);
        view = 'advanced';
        selection = null;
        draw();
        var box = main.querySelector('tr[data-frame="' + frame + '"] input.number-box');
        if (box) { box.focus(); if (box.select) box.select(); }
        return true;
      }
    });
    }

    // Draw: every bar between the last place and this one, so a fast drag leaves no gaps.
    function applyDraw(p) {
      var d = drag, name = d.name;
      if (name === 'mix') {
        var lo = Math.min(d.last.bar, p.bar), hi = Math.max(d.last.bar, p.bar);
        for (var b = lo; b <= hi; b++) model.setBar(d.draft, 'mix', b, { row: p.row || d.from.row, on: d.on });
      } else model.setLine(d.draft, name, d.last.bar, d.last.value === undefined ? p.value : d.last.value, p.bar, p.value);
      d.last = p;
    }

    // One Tab stop for the Draw view's bars (interaction.md 1.14): the keys and the Menu key act on the chosen bars.
    var lanesHost = h(doc, 'div', { class: 'studio-lanes', tabindex: '0', role: 'group', 'aria-label': t('studio.view.draw') });
    wireItems();
    // ---- zoom along the frames (interaction.md 1.7). The lanes stretch to the width they have (zoom 1, the whole
    // sound in view); a zoom makes them wider in a scroller, the lanes' names staying at its left.
    var laneZoom = { 'sound-editors': 1, 'sound-lanes': 1 };
    // lead: where the first lane shown starts, from the scroller's left (its name's width; 0 on a phone, whose
    // names stand over the lanes).
    function zoomBox(name, scroller, inners, picSel) {
      function labelW() {
        var pics = scroller.querySelectorAll(picSel), sr = scroller.getBoundingClientRect();
        for (var i = 0; i < pics.length; i++) {
          var r = pics[i].getBoundingClientRect();
          if (r.width) return Math.max(0, r.left - sr.left + scroller.scrollLeft);
        }
        return 0;
      }
      function apply() {
        var z = laneZoom[name], w = scroller.clientWidth, L = labelW();
        inners.forEach(function (el) { el.style.width = z === 1 || !w ? '' : Math.round(L + (w - L) * z) + 'px'; });
      }
      ui.interact.attachZoom(name, {
        scroller: scroller, axis: 'x', min: 1, max: 8, lead: labelW,
        get: function () { return laneZoom[name]; },
        set: function (z) { laneZoom[name] = z; apply(); },
        fitZoom: function () { return 1; }
      });
      apply();
    }
    var drawScroll = h(doc, 'div', { class: 'studio-lanes-scroll' });
    // The Lanes view's and the move editor's steps are items of the shared interaction layer (sound-lanes.js),
    // after the Draw view's, so a press in the Draw view's lanes stays the Draw view's.
    if (ui.soundLanesChoice) ui.soundLanesChoice(main);
    var rulerHost = h(doc, 'div', { class: 'studio-ruler' });
    // On a phone one lane shows at a time, chosen by the switch under it
    // (board phone-03); the style sheet shows the switch only there.
    var phoneLane = 'volume';
    function showPhoneLane() {
      [].forEach.call(lanesHost.querySelectorAll('.lane-row'), function (row) { row.classList.toggle('lane-chosen', row.getAttribute('data-lane-row') === phoneLane); });
      [].forEach.call(lanesHost.querySelectorAll('.lane-switch .segment'), function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-lane') === phoneLane)); });
    }
    function drawLanes(s) {
      s = s || sample();
      ui.clear(lanesHost);
      if (!s) return;
      var loopBar0 = Math.floor(s.loop / model.stepOf(s));
      var loopTag = function () { return h(doc, 'div', { class: 'loop-tag', 'data-help': 'sound.loop-handle', style: 'left: ' + (loopBar0 / bars(s) * 100) + '%', text: t('studio.loop') }); };
      model.LANES.forEach(function (name) {
        var pic = lane(s, name);
        laneSvgs[name] = pic;
        lanesHost.appendChild(h(doc, 'div', { class: 'lane-row', 'data-lane-row': name }, [
          h(doc, 'div', { class: 'lane-label', 'data-help': 'sound.lane.' + name }, [
            h(doc, 'div', { class: 'lane-name', text: t('studio.lane.' + name) }),
            name === 'volume'
              ? h(doc, 'div', { class: 'lane-sub' }, [h(doc, 'span', { class: 'sub-pointer', text: t('studio.lane.volume.sub') }), h(doc, 'span', { class: 'sub-touch', text: t('studio.lane.volume.sub.touch') })])
              : h(doc, 'div', { class: 'lane-sub', text: t('studio.lane.' + name + '.sub') })
          ]),
          h(doc, 'div', { class: 'lane-pic', style: 'height: ' + LANE_H[name] + 'px' }, [pic, name === 'volume' || name === 'pitch' ? loopTag() : null])
        ]));
      });
      if (model.LANES.indexOf(phoneLane) === -1) phoneLane = model.LANES[0];
      lanesHost.appendChild(h(doc, 'div', { class: 'segments lane-switch', role: 'radiogroup', 'aria-label': t('sound.lane-switch') }, model.LANES.map(function (name) {
        return h(doc, 'button', {
          class: 'segment', type: 'button', role: 'radio', 'data-lane': name, 'data-help': 'sound.lane.' + name, 'aria-checked': 'false', text: t('studio.lane.' + name),
          on: { click: function () { phoneLane = name; showPhoneLane(); } }
        });
      })));
      showPhoneLane();
      // The loop marker, and the frame numbers.
      var loopBar = Math.floor(s.loop / model.stepOf(s)), n = bars(s);
      ui.clear(rulerHost);
      var marks = h(doc, 'div', { class: 'ruler-marks' });
      // A tap on a frame number sets the loop there: the same as Alt-click, for a finger.
      for (var b = 0; b < n; b++) {
        marks.appendChild(h(doc, 'span', {
          class: 'ruler-mark' + (b === loopBar ? ' loop' : ''), text: String(b * model.stepOf(s)), style: 'width: ' + (100 / n) + '%', 'data-bar': b,
          on: { pointerdown: (function (bar) { return function (e) { if (e.button > 0) return; change(function (d) { return model.setLoop(d, bar * model.stepOf(d)); }); }; })(b) }
        }));
      }
      rulerHost.appendChild(h(doc, 'div', { class: 'lane-label' }));
      rulerHost.appendChild(h(doc, 'div', { class: 'lane-pic ruler-pic' }, [marks]));
    }

    // ---- the settings
    function field(label, help, valueNode) {
      return h(doc, 'div', { class: 'setting', 'data-help': help }, [h(doc, 'span', { class: 'setting-label', text: label }), valueNode]);
    }
    function numberBox(value, min, max, apply, name, normal) {
      var input = h(doc, 'input', { class: 'number-box', type: 'number', min: min, max: max, value: value, 'data-setting': name, 'aria-label': name });
      if (normal !== undefined) input.setAttribute('data-normal', String(normal));   // Back to normal (interaction.md 1.8)
      input.addEventListener('change', function () {
        var v = parseInt(input.value, 10);
        if (isNaN(v)) { input.value = value; return; }
        change(function (d) { return apply(d, v); });
      });
      return input;
    }
    // One box holding the value and its unit, as the board draws it ("24 frames").
    function valueBox(input, unit, name) {
      var kids = [input];
      if (unit) kids.push(h(doc, 'span', { class: 'value-unit', 'data-setting-unit': name, text: unit }));
      return h(doc, 'div', { class: 'value-box' }, kids);
    }
    // A number box for the Lanes view's settings: the sound's lanes are changed by fn(lanes, value).
    function lanesBox(value, min, max, fn, name, normal) {
      var input = h(doc, 'input', { class: 'number-box', type: 'number', min: min, max: max, value: value, 'data-setting': name, 'aria-label': name });
      if (normal !== undefined) input.setAttribute('data-normal', String(normal));   // Back to normal (interaction.md 1.8)
      input.addEventListener('change', function () {
        var v = parseInt(input.value, 10);
        if (isNaN(v)) { input.value = value; return; }
        editLanes(function (ls) { return fn(ls, v); }, 'volume');
      });
      return input;
    }
    // The Lanes card: what the lanes repeat after, and the form the sound is stored in (sound-lanes.md 4, 7, 8).
    function lanesCard(r, lanes) {
      var p = LM.period(lanes), stored = LM.storedForm(r);
      var why = stored === 'table' ? t('lanes.stored.table.why') : t('lanes.stored.why');
      return h(doc, 'div', { class: 'panel-card lanes-card' }, [
        h(doc, 'div', { class: 'card-title', text: t('lanes.card') }),
        field(t('lanes.first'), 'lanes.first', h(doc, 'div', { class: 'value-box' }, [h(doc, 'span', { class: 'value-text', 'data-setting': 'first', text: String(p.first) })])),
        field(t('lanes.period'), 'lanes.period', h(doc, 'div', { class: 'value-box' }, [h(doc, 'span', { class: 'value-text', 'data-setting': 'every', text: p.every === null ? t('lanes.repeats.never') : t('lanes.period.value', { n: p.every }) })])),
        field(t('lanes.stored'), 'lanes.stored', h(doc, 'div', { class: 'value-box' }, [h(doc, 'span', { class: 'value-text', 'data-setting': 'stored', text: t('lanes.stored.' + stored) })])),
        h(doc, 'p', { class: 'card-text', text: why })
      ]);
    }
    function drawPanel(s, mode) {
      ui.clear(panel);
      if (!s) return;
      var r = raw();
      var isLanes = core.isLaneSound(r);
      var lanes = mode === 'lanes' || isLanes ? LM.asLanes(r) : null;
      var step = model.stepOf(s);
      panel.appendChild(h(doc, 'div', { class: 'panel-head', text: t('lanes.panel') }));
      if (mode === 'lanes') {
        panel.appendChild(h(doc, 'div', { class: 'panel-card' }, [
          h(doc, 'div', { class: 'card-title', text: t('lanes.sound') }),
          field(t('studio.base-volume'), 'sound.base-volume', valueBox(lanesBox(LM.baseVolume(lanes), 1, 15, function (ls, v) { return LM.setBaseVolume(ls, v); }, 'base-volume', 15), '', 'base-volume'))
        ]));
        panel.appendChild(lanesCard(r, lanes));
      } else {
        panel.appendChild(h(doc, 'div', { class: 'panel-card' }, [
          h(doc, 'div', { class: 'card-title', text: t('studio.group.length') }),
          field(t('studio.length'), 'sound.length', valueBox(numberBox(s.frames.length, 1, model.maxFrames(), function (d, v) { return model.setLength(d, v); }, 'length'), t(s.frames.length === 1 ? 'studio.unit.frame' : 'studio.unit.frames'), 'length')),
          field(t('studio.loop.label'), 'sound.loop', valueBox(numberBox(s.loop, 0, s.frames.length - 1, function (d, v) { return model.setLoop(d, v); }, 'loop'), t('studio.unit.loop-to', { to: s.frames.length - 1 }), 'loop')),
          // Every lane plays one step a frame, so a lane sound has no Speed (sound-lanes.md 7.4).
          isLanes ? null : field(t('studio.speed'), 'studio.speed', valueBox(numberBox(step, 1, 8, function (d, v) { return model.setStep(d, v); }, 'speed'), t(step === 1 ? 'studio.unit.step.one' : 'studio.unit.step.many'), 'speed')),
          field(t('studio.base-volume'), 'sound.base-volume', valueBox(numberBox(model.baseVolume(s), 1, 15, function (d, v) { return model.setBaseVolume(d, v); }, 'base-volume', 15), '', 'base-volume'))
        ]));
        if (isLanes && lanes) panel.appendChild(lanesCard(r, lanes));
      }
      var shapes = h(doc, 'div', { class: 'shape-grid', role: 'radiogroup', 'aria-label': t('studio.group.env') });
      // The chosen shape, clicked again, removes the instrument's envelope.
      var chosen = model.chosenShape(s);
      model.SHAPES.forEach(function (n) {
        var b = h(doc, 'button', {
          class: 'shape-button', type: 'button', role: 'radio', 'data-shape': n,
          'data-help': chosen === n ? 'studio.env.off' : 'sound.env-shape', 'data-help-spec': 'n:' + n,
          'aria-checked': String(chosen === n), 'aria-label': t('studio.env.shape', { n: n }) + ': ' + t(model.shapeName(n)),
          title: t('studio.env.shape', { n: n }) + ': ' + t(model.shapeName(n)),
          on: { click: function () { change(function (d) { return model.setEnvShape(d, n); }); } }
        });
        b.appendChild(shapeThumb(n));
        shapes.appendChild(b);
      });
      var follows = h(doc, 'button', {
        class: 'toggle-box', type: 'button', role: 'switch', 'data-setting': 'follows-note', 'aria-checked': String(model.followsNote(s)),
        text: t(model.followsNote(s) ? 'studio.on' : 'studio.off'),
        on: { click: function () { change(function (d) { return model.setFollowsNote(d, !model.followsNote(d)); }); } }
      });
      panel.appendChild(h(doc, 'div', { class: 'panel-card buzz-card' }, [
        h(doc, 'div', { class: 'card-title', 'data-help': 'sound.hw-envelope', text: t('studio.group.env') }),
        shapes,
        // Only the chosen shape's name, on one line; each picture's own name shows when it is pointed at.
        h(doc, 'p', { class: 'shape-chosen', 'data-help': 'studio.env.chosen', text: chosen === null || chosen === undefined ? '' : t('studio.env.chosen', { name: t(model.shapeName(chosen)) }) }),
        field(t('studio.follows'), 'sound.follows-note', follows),
        // The buzz pitch: the envelope period, when it does not follow the note.
        model.followsNote(s) ? null : field(t('studio.env.period'), 'studio.env.period',
          valueBox(numberBox(model.envPeriod(s), 0, 65535, function (d, v) { return model.setEnvPeriod(d, v); }, 'env-period'), '', 'env-period')),
        h(doc, 'p', { class: 'card-text', text: t(model.usesEnvelope(s) ? 'studio.env.note' : 'studio.env.unused') })
      ]));
      var used = model.usedIn(song(), core.instrumentIdAt(song(), index()));
      var usedText = used.patterns.length
        ? t(used.channels.length === 1 ? 'studio.used-in.value' : 'studio.used-in.value.many', {
          patterns: used.patterns.map(function (p) { return (p < 16 ? '0' : '') + p.toString(16).toUpperCase(); }).join(', '),
          channels: used.channels.map(function (c) { return CHANNEL_LETTERS.charAt(c) || String(c + 1); }).join(', ')
        })
        : t('studio.used-in.none');
      panel.appendChild(h(doc, 'div', { class: 'panel-card' }, [
        h(doc, 'div', { class: 'card-title', 'data-help': 'sound.used-in', text: t('studio.used-in') }),
        h(doc, 'div', { class: 'used-list', text: usedText }),
        h(doc, 'div', { class: 'drag-hint', 'data-help': 'sound.drag-hint', text: t('sound.drag-hint') })
      ]));
    }
    function shapeThumb(n) {
      var pts = model.SHAPE_PATH[n], W = 40, H = 22, last = pts[pts.length - 1][0];
      var d = '';
      pts.forEach(function (p, i) { d += (i ? 'L' : 'M') + (2 + p[0] / last * (W - 4)).toFixed(1) + ' ' + (p[1] ? 3 : H - 3); });
      // Shapes that end level carry on flat to the right edge.
      var end = pts[pts.length - 1];
      if (n === 9 || n === 11 || n === 13 || n === 15) d += 'L' + (W - 2) + ' ' + (end[1] ? 3 : H - 3);
      var pic = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, 'aria-hidden': 'true', class: 'shape-thumb' });
      pic.appendChild(svg('path', { d: d, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linejoin': 'round' }));
      return pic;
    }

    // ---- the Simple view: a few sliders that make the lines
    function drawSimple(s) {
      ui.clear(main);
      var values = model.simpleOf(s);
      var box = h(doc, 'div', { class: 'simple-view' });
      Object.keys(model.SIMPLE_RANGE).forEach(function (key) {
        var r = model.SIMPLE_RANGE[key];
        var input = h(doc, 'input', { class: 'slider', type: 'range', min: r[0], max: r[1], value: values[key], 'data-simple': key, 'aria-label': t('studio.simple.' + key) });
        var shown = h(doc, 'span', { class: 'slider-value', text: String(values[key]) });
        input.addEventListener('input', function () { shown.textContent = input.value; });
        input.addEventListener('change', function () { change(function (d) { return model.setSimple(d, key, parseInt(input.value, 10)); }); });
        box.appendChild(h(doc, 'label', { class: 'slider-row' }, [h(doc, 'span', { class: 'slider-label', text: t('studio.simple.' + key) }), input, shown]));
      });
      if (!(s.meta && s.meta.simple)) box.appendChild(h(doc, 'p', { class: 'card-text', text: t('studio.simple.by-hand') }));
      main.appendChild(waveHost);
      main.appendChild(box);
      var small = h(doc, 'div', { class: 'simple-lanes' });
      small.appendChild(lanesHost);
      main.appendChild(small);
    }

    // ---- the Advanced view: every line and every field
    var COLUMNS = [
      ['tone', 'flag', 'studio.mix.tone'], ['noise', 'flag', 'studio.mix.noise'], ['env', 'flag', 'studio.mix.env'],
      ['volume', 'num', 'studio.adv.volume', 0, 15], ['volumeSlide', 'num', 'studio.adv.slide', -1, 1], ['pitch', 'num', 'studio.adv.pitch', -32768, 32767],
      ['pitchAccumulates', 'flag', 'studio.adv.pitch-adds'], ['noiseOffset', 'num', 'studio.adv.noise-offset', -16, 15],
      ['envOffset', 'num', 'studio.adv.env-offset', -16, 15], ['offsetAccumulates', 'flag', 'studio.adv.offset-adds']
    ];
    function drawAdvanced(s) {
      ui.clear(main);
      var table = h(doc, 'table', { class: 'adv-table' });
      table.appendChild(h(doc, 'thead', {}, [h(doc, 'tr', {}, [h(doc, 'th', { text: t('studio.adv.frame') })].concat(COLUMNS.map(function (c) { return h(doc, 'th', { text: t(c[2]) }); })))]));
      var tb = h(doc, 'tbody');
      s.frames.forEach(function (f, i) {
        var tr = h(doc, 'tr', { class: i === s.loop ? 'loop-row' : '', 'data-frame': i }, [h(doc, 'th', { text: String(i) + (i === s.loop ? ' *' : '') })]);
        COLUMNS.forEach(function (c) {
          var cell = h(doc, 'td');
          if (c[1] === 'flag') {
            var cb = h(doc, 'input', { type: 'checkbox', 'data-field': c[0], 'aria-label': t(c[2]) + ' ' + i });
            cb.checked = !!f[c[0]];
            cb.addEventListener('change', function () { change(function (d) { return model.setField(d, i, c[0], cb.checked); }); });
            cell.appendChild(cb);
          } else {
            var nb = h(doc, 'input', { class: 'number-box', type: 'number', min: c[3], max: c[4], value: f[c[0]] || 0, 'data-field': c[0], 'aria-label': t(c[2]) + ' ' + i });
            nb.addEventListener('change', function () { var v = parseInt(nb.value, 10); change(function (d) { return model.setField(d, i, c[0], v); }); });
            cell.appendChild(nb);
          }
          tr.appendChild(cell);
        });
        tb.appendChild(tr);
      });
      table.appendChild(tb);
      main.appendChild(waveHost);
      main.appendChild(h(doc, 'div', { class: 'adv-scroll' }, [table]));
    }

    function drawDraw() {
      ui.clear(main);
      main.appendChild(waveHost);
      drawScroll.appendChild(lanesHost);
      drawScroll.appendChild(rulerHost);
      main.appendChild(drawScroll);
      main.appendChild(zoomDrawRow);
      zoomBox('sound-editors', drawScroll, [lanesHost, rulerHost], '.lane-pic');
    }
    // The Lanes view's or the move editor's body, in a scroller that zooms along the frames.
    function stripsIn(body) {
      var sc = h(doc, 'div', { class: 'studio-lanes-scroll' }, [body]);
      main.appendChild(sc);
      zoomBox('sound-lanes', sc, [body], '.sl-strip');
    }

    // ---- the keyboard dock
    var keyHost = h(doc, 'div', { class: 'piano' });
    var LOWER = 'zsxdcvgbhnjm', UPPER = 'q2w3er5t6y7ui';
    var BLACK = { 1: 1, 3: 1, 6: 1, 8: 1, 10: 1 };
    // Two keyboards are drawn: the one in the dock at the foot of the window
    // (desktop), and the touch one at the foot of the stage (tablet), where
    // the octave buttons and Hide belong to it. The layout shows one.
    var touchPiano = h(doc, 'div', { class: 'piano' });
    var touchKeys = h(doc, 'div', { class: 'studio-touch-keys', role: 'region', 'aria-label': t('touch.keys-show') });
    var keysShow = h(doc, 'button', {
      class: 'button studio-keys-show', type: 'button', 'data-help': 'transport.octave', text: t('touch.keys-show'),
      on: { click: function () { element.setAttribute('data-keys', 'on'); } }
    });
    element.setAttribute('data-keys', 'on');
    element.appendChild(touchKeys);
    element.appendChild(keysShow);
    function octaveButton(by, id, icon) {
      return h(doc, 'button', {
        class: 'button touch-octave-button', type: 'button', 'aria-label': t(id), title: t(id), 'data-help': id,
        on: { click: function () { store.set({ octave: ui.tracker.octaveAfter(store.state.octave, by) }); } }
      }, [ui.icon(doc, icon, 16)]);
    }
    function fillPiano(host, base) {
      ui.clear(host);
      var whites = [];
      for (var k = 0; k <= 24; k++) if (!BLACK[k % 12]) whites.push(k);
      var wcount = whites.length;
      whites.forEach(function (k, wi) {
        host.appendChild(pianoKey(k, base, 'white', wi / wcount * 100, 100 / wcount));
      });
      for (var j = 0; j <= 24; j++) {
        if (!BLACK[j % 12]) continue;
        var wi = whites.indexOf(j - 1);
        host.appendChild(pianoKey(j, base, 'black', (wi + 1) / wcount * 100 - 100 / wcount * 0.3, 100 / wcount * 0.6));
      }
    }
    function drawKeyboard() {
      ui.clear(dock);
      var base = (store.state.octave + 1) * 12;
      dock.appendChild(h(doc, 'div', { class: 'piano-hint', 'data-help': 'sound.keyboard-hint', text: t('studio.keyboard.hint', { note: noteName(base) }) }));
      fillPiano(keyHost, base);
      dock.appendChild(keyHost);
      fillPiano(touchPiano, base);
      ui.clear(touchKeys);
      touchKeys.appendChild(h(doc, 'div', { class: 'touch-octave', 'data-help': 'transport.octave' }, [
        h(doc, 'span', { class: 'touch-label', text: t('studio.octave') }),
        h(doc, 'div', { class: 'touch-octave-row' }, [octaveButton(-1, 'touch.octave-down', 'left'), octaveButton(1, 'touch.octave-up', 'right')]),
        h(doc, 'span', { class: 'touch-octave-value', 'aria-live': 'polite', text: String(store.state.octave) })
      ]));
      touchKeys.appendChild(h(doc, 'div', { class: 'touch-main' }, [h(doc, 'span', { class: 'touch-hint', text: t('studio.keys.touch-hint') }), touchPiano]));
      touchKeys.appendChild(h(doc, 'div', { class: 'touch-side-col' }, [
        h(doc, 'button', {
          class: 'button touch-side', type: 'button', 'data-help': 'touch.hide', on: { click: function () { element.setAttribute('data-keys', 'off'); } }
        }, [ui.icon(doc, 'down', 16), h(doc, 'span', { text: t('touch.hide') })])
      ]));
    }
    function letterFor(k) { return (k < 12 ? LOWER.charAt(k) : UPPER.charAt(k - 12)).toUpperCase(); }
    function pianoKey(k, base, colour, left, width) {
      var note = base + k;
      var b = h(doc, 'button', {
        class: 'key key-' + colour + (note === testNote ? ' lit' : ''), type: 'button', 'data-note': note, tabindex: '-1',
        style: 'left: ' + left + '%; width: ' + width + '%', 'aria-label': noteName(note),
        on: { pointerdown: function (e) {
          e.preventDefault();
          // Off the Sound stage the key is its computer key, sent to the grid (EDT-024): it sounds, and writes in edit mode.
          if (o.enterKey && o.enterKey(letterFor(k).toLowerCase())) return;
          playKey(note);
        } }
      }, [h(doc, 'span', { class: 'key-letter', text: letterFor(k) })]);
      return b;
    }
    function playKey(note) {
      testNote = note;
      updateTestLabel();
      Array.prototype.forEach.call(element.querySelectorAll('.key'), function (el) { el.classList.toggle('lit', Number(el.getAttribute('data-note')) === note); });
      Array.prototype.forEach.call(keyHost.querySelectorAll('.key'), function (el) { el.classList.toggle('lit', Number(el.getAttribute('data-note')) === note); });
      hear();
    }
    function updateTestLabel() { testButton.textContent = t('sound.test', { note: noteName(testNote) }); testButton.prepend(ui.icon(doc, 'play', 12)); }

    // The computer keyboard plays the keys while the stage is shown and no box has the focus.
    function key(event) {
      var tag = event.target && event.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (event.target && event.target.isContentEditable)) return false;
      if (event.ctrlKey || event.metaKey || event.altKey) return false;
      if (event.key === 'Enter' && selection && view === 'draw') { var from = selection.from; change(function (d) { return model.setLoop(d, from * model.stepOf(d)); }); return true; }
      var n = ui.interact.noteOfKey(event, store.state.octave, { plain: false, shift: false });
      if (n === null || event.repeat) return false;
      playKey(n);
      return true;
    }
    // Select, then Delete: the chosen frames are taken out.
    function cut() {
      var sel = selection;
      selection = null;
      change(function (d) {
        var step = model.stepOf(d), a = sel.from * step, b = Math.min(d.frames.length, (sel.to + 1) * step);
        if (b - a >= d.frames.length) return false;
        d.frames.splice(a, b - a);
        if (d.loop >= a) d.loop = Math.max(0, Math.min(d.frames.length - 1, d.loop - (b - a)));
        if (d.meta) delete d.meta.simple;
        return true;
      }, 'studio.step.edit');
    }

    // ---- the whole stage
    function draw() {
      var s = sample(), i = index();
      var mv = selectedMove();
      var r = raw();
      var mode = mv >= 0 ? 'move' : r && formOf(r, i) === 'lanes' ? 'lanes' : 'table';
      element.setAttribute('data-form', mode);
      Array.prototype.forEach.call(formSwitch.children, function (b) {
        var f = b.getAttribute('data-form');
        var why = !r ? null : f === 'table' ? LM.tableOff(r) : LM.lanesOff(r);
        b.setAttribute('aria-checked', String(f === mode));
        b.setAttribute('aria-disabled', String(!!why));
        b.classList.toggle('off', !!why);
        if (why) ui.setTip(b, t(why)); else ui.setTip(b, null);
      });
      formSwitch.hidden = mode === 'move';
      moveBar.hidden = mode !== 'move';
      zoomStrips.hidden = mode === 'table';
      zoomDraw.hidden = mode !== 'table' || !s || view !== 'draw';
      lanesHost.style.width = ''; rulerHost.style.width = '';
      summary.hidden = true;
      if (mode === 'move') { drawMove(mv); return; }
      Array.prototype.forEach.call(views.children, function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-view') === view)); });
      syncTools(mode);
      element.setAttribute('data-view', view);
      if (!s) {
        ui.clear(main); ui.clear(panel); ui.clear(title);
        title.textContent = '';
        chipRow.hidden = true; testButton.hidden = true; views.hidden = true; tools.hidden = true;
        main.appendChild(h(doc, 'div', { class: 'studio-empty' }, [
          h(doc, 'p', { text: t('studio.none') }),
          h(doc, 'button', { class: 'button primary', type: 'button', 'data-studio-new': '', text: t('studio.new'), on: { click: makeOne } })
        ]));
        drawKeyboard();
        return;
      }
      chipRow.hidden = false; testButton.hidden = false; views.hidden = mode === 'lanes'; drawOpen.hidden = mode === 'lanes';
      chipRow.hidden = mode === 'lanes';
      drawTitle(s, i);
      updateTestLabel();
      var lanesOf = LM.asLanes(r);
      if (lanesOf && (mode === 'lanes' || core.isLaneSound(r))) {
        var p = LM.period(lanesOf), keeps = LM.keepsChanging(lanesOf);
        summary.hidden = false;
        summary.textContent = keeps ? t('lanes.keepsChanging', { n: (keeps.n > 0 ? '+' : '') + keeps.n, lane: t('lanes.' + keeps.lane) }) : t('lanes.repeats', { n: p.every, m: p.first });
      }
      if (mode === 'lanes') {
        ui.clear(main);
        stripsIn(ui.createLanesBody(doc, { lanes: LM.asLanes(r), edit: editLanes, tool: stripTool }).element);
        ui.restoreTyping(main);
      } else {
        drawLanes(s);
        drawWave(s);
        if (view === 'simple') drawSimple(s); else if (view === 'advanced') drawAdvanced(s); else drawDraw();
        if (core.isLaneSound(r) && lanesOf) main.appendChild(tableSummary(r, lanesOf, s));
      }
      drawPanel(s, mode);
      drawKeyboard();
    }
    // Under the rows of a lane sound shown as a table: the lanes it is made of, and the lines they make.
    function tableSummary(r, lanes, s) {
      var names = LM.NAMES.filter(function (n) { return lanes[n]; }).map(function (n) {
        var l = lanes[n];
        return t('lanes.' + n) + ' ' + t(l.hold ? 'lanes.steps.held' : 'lanes.steps', { n: l.steps.length, step: LM.loopNumber(l) });
      });
      return h(doc, 'p', { class: 'studio-table-summary', text: t('lanes.table.summary', { lanes: names.join(', '), n: s.frames.length, m: s.loop }) });
    }
    // The move chosen in the Moves list, edited in place of the sound (sound-lanes.md 8.1).
    function drawMove(mi) {
      var m = song().moves[mi];
      var nn = model.numberOf(mi);
      chipRow.hidden = true; views.hidden = true; drawOpen.hidden = true; testButton.hidden = false;
      syncTools('move');
      Array.prototype.forEach.call(hearGroup.children, function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-hear') === hearOn)); });
      everyValue.textContent = t('moves.every.value', { n: every });
      updateTestLabel();
      ui.clear(title);
      title.appendChild(h(doc, 'button', {
        class: 'studio-name', type: 'button', 'data-help': 'moves.list', title: t('moves.rename'),
        text: t('moves.title', { n: nn, name: m.name || t('moves.unnamed', { nn: nn }) }), on: { click: function () { renameMove(mi, m); } }
      }));
      ui.clear(main);
      stripsIn(ui.createMoveBody(doc, { move: m, every: every, tool: stripTool, edit: function (fn) { return editMove(fn); } }).element);
      ui.restoreTyping(main);
      ui.clear(panel);
      var range = LM.moveRange(m);
      var sgn = function (n) { return (n > 0 ? '+' : '') + n; };
      var plain = function (value, min, max, fn, name) {
        var input = h(doc, 'input', { class: 'number-box', type: 'number', min: min, max: max, value: value, 'data-setting': name, 'aria-label': name });
        input.addEventListener('change', function () {
          var v = parseInt(input.value, 10);
          if (isNaN(v)) { input.value = value; return; }
          editMove(function (d) { return fn(d, v); });
        });
        return input;
      };
      panel.appendChild(h(doc, 'div', { class: 'panel-head', text: t('moves.panel') }));
      panel.appendChild(h(doc, 'div', { class: 'panel-card' }, [
        h(doc, 'div', { class: 'card-title', text: t('moves.card') }),
        field(t('moves.number'), 'moves.list', h(doc, 'div', { class: 'value-box' }, [h(doc, 'span', { class: 'value-text', 'data-setting': 'number', text: nn })])),
        field(t('moves.length'), 'moves.list', valueBox(plain(m.steps.length, 1, LM.MOST, function (d, v) {
          var l = LM.setLength('move', { steps: d.steps, loop: d.loop, hold: d.hold }, v);
          d.steps = l.steps;
          if (l.hold) { d.hold = true; delete d.loop; } else { d.loop = l.loop; delete d.hold; }
          return d;
        }, 'length'), '', 'length')),
        // Counted from 1, as the boards print it: step 1 is the first step.
        m.hold ? null : field(t('moves.loop'), 'moves.list', valueBox(plain(m.loop + 1, 1, m.steps.length, function (d, v) { d.loop = Math.max(0, Math.min(d.steps.length - 1, v - 1)); return d; }, 'loop'), t('moves.loop.value', { n: '' }).trim(), 'loop')),
        field(t('moves.range'), 'moves.list', h(doc, 'div', { class: 'value-box' }, [h(doc, 'span', { class: 'value-text', 'data-setting': 'range', text: sgn(range.low) + ' to ' + sgn(range.high) })])),
        h(doc, 'div', { class: 'sl-move-actions' }, [
          h(doc, 'button', { class: 'button', type: 'button', 'data-move-action': 'duplicate', 'data-help': 'moves.list', text: t('moves.duplicate'), on: { click: function () { duplicateMove(mi); } } }),
          h(doc, 'button', { class: 'button', type: 'button', 'data-move-action': 'delete', 'data-help': 'moves.list', text: t('moves.delete'), on: { click: function () { deleteMove(mi); } } })
        ])
      ]));
      panel.appendChild(h(doc, 'div', { class: 'panel-card' }, [
        h(doc, 'div', { class: 'card-title', text: t('moves.play') }),
        h(doc, 'div', { class: 'setting move-code' }, [h(doc, 'code', { class: 'fx-move', text: 'Cx' + nn }), h(doc, 'span', { text: t('fx.C') })]),
        h(doc, 'div', { class: 'setting move-code' }, [h(doc, 'code', { class: 'fx-move', text: 'Dx' + nn }), h(doc, 'span', { text: t('fx.D') })]),
        h(doc, 'p', { class: 'card-text', text: t('moves.play.how') })
      ]));
      var used = LM.moveUsedIn(song(), mi + 1);
      var cellText = function (u) { return (u.effect.type === 'buzzMove' ? 'D' : 'C') + u.effect.frames.toString(16).toUpperCase() + model.numberOf(mi); };
      panel.appendChild(h(doc, 'div', { class: 'panel-card' }, [
        h(doc, 'div', { class: 'card-title', 'data-help': 'sound.used-in', text: t('studio.used-in') })
      ].concat(used.length ? used.slice(0, 12).map(function (u) {
        return h(doc, 'div', { class: 'used-list', text: t('moves.used', { p: (u.pattern < 16 ? '0' : '') + u.pattern.toString(16).toUpperCase(), r: (u.row < 16 ? '0' : '') + u.row.toString(16).toUpperCase(), c: CHANNEL_LETTERS.charAt(u.channel) || String(u.channel + 1), cell: cellText(u) }) });
      }) : [h(doc, 'div', { class: 'used-list', text: t('moves.used.none') })])));
      drawKeyboard();
    }
    // Duplicate puts the copy at the end, so no number changes; delete shifts the later numbers down and the cells that
    // used the move now stop it (.00). Each is one step of undo.
    function duplicateMove(mi) {
      var made = -1, m = song().moves[mi];
      var name = m.name ? t('moves.copy', { name: m.name }) : '';
      var done = store.edit(function (sg) { made = LM.duplicateMove(sg, mi, name); return made >= 0; }, null, { id: 'moves.step.duplicate', vars: { nn: model.numberOf(mi) } });
      if (done && made >= 0) store.set({ move: made, moveFor: store.state.instrument });
    }
    function deleteMove(mi) {
      var out = null;
      var done = store.edit(function (sg) { out = LM.deleteMove(sg, mi); return true; }, null, { id: 'moves.step.delete', vars: { nn: model.numberOf(mi) } });
      if (!done) return;
      store.set({ move: null, moveFor: null });
      if (out && out.stopped) store.set({ notice: t('moves.deleted.stopped', { n: out.stopped }) });
    }
    function renameMove(mi, m) {
      ui.clear(title);
      var input = h(doc, 'input', { class: 'studio-name-input', type: 'text', value: m.name || '', maxlength: '32', 'aria-label': t('moves.rename') });
      var done = false;
      function finish(keep) {
        if (done) return;
        done = true;
        var v = input.value.trim();
        if (keep && v !== (m.name || '')) editMove(function (d) { d.name = v; return d; }, 'moves.step.rename');
        else draw();
      }
      input.addEventListener('keydown', function (e) { if (e.key === 'Enter') finish(true); else if (e.key === 'Escape') finish(false); e.stopPropagation(); });
      input.addEventListener('blur', function () { finish(true); });
      title.appendChild(input);
      input.focus();
      input.select();
    }
    function drawTitle(s, i) {
      ui.clear(title);
      var name = h(doc, 'button', {
        class: 'studio-name', type: 'button', 'data-help': 'sound.title', title: t('studio.rename'),
        text: s.name ? t('sound.title', { nn: model.numberOf(i), name: s.name }) : t('unnamed-instrument', { nn: model.numberOf(i) }), on: { click: function () { rename(i, s); } }
      });
      title.appendChild(name);
    }
    function rename(i, s) {
      ui.clear(title);
      var input = h(doc, 'input', { class: 'studio-name-input', type: 'text', value: s.name || '', maxlength: '32', 'aria-label': t('studio.rename') });
      var done = false;
      function finish(keep) {
        if (done) return;
        done = true;
        var v = input.value.trim();
        if (keep && v !== (s.name || '')) change(function (d) { d.name = v; return true; }, 'studio.step.rename');
        else drawTitle(sample() || s, i);
      }
      input.addEventListener('keydown', function (e) { if (e.key === 'Enter') finish(true); else if (e.key === 'Escape') finish(false); e.stopPropagation(); });
      input.addEventListener('blur', function () { finish(true); });
      title.appendChild(input);
      input.focus();
      input.select();
    }
    function makeOne() {
      // The song holds up to core.SONG_LIMITS.samples instruments (FMT-040), as the instrument list's own New.
      if (store.state.song.samples.length >= core.SONG_LIMITS.samples) { store.set({ notice: ui.t('project.instruments-full', { n: core.SONG_LIMITS.samples }) }); return; }
      var made = App.presets.instrumentChips.make('pluck');
      made.name = '';
      // The new one takes the lowest free id (FMT-033) and is chosen by it.
      var id = null;
      store.edit(function (sg) { id = core.instrumentAdd(sg, made); return true; }, null, 'studio.step.new');
      if (id !== null) store.set({ instrument: id });
      hear();
    }

    // A note with no focus of its own (a MIDI keyboard) plays the sound while the stage is shown, as a key does.
    ui.interact.takeNotes({ screen: 'studio', element: element, on: function (n) { playKey(n); } });

    return {
      element: element,
      keyboard: dock,
      key: key,
      update: function (state, changed) {
        var moved = !changed || ['song', 'instrument', 'octave', 'move', 'moveFor'].some(function (k) { return changed.indexOf(k) !== -1; });
        if (stale || moved) { stale = false; draw(); }
      },
      stale: function () { stale = true; },
      // Only the keyboard, for the dock when the stage itself is not shown.
      drawKeys: drawKeyboard,
      hint: function () {
        if (selectedMove() >= 0) return t('moves.status');
        var r = raw();
        if (r && formOf(r, index()) === 'lanes') return t('lanes.status');
        if (r && core.isLaneSound(r)) return t('lanes.table.status');
        return t(view === 'advanced' ? 'studio.hint.advanced' : view === 'simple' ? 'studio.hint.simple' : tool === 'select' ? 'studio.hint.select' : 'studio.hint');
      }
    };
  }

  ui.createInstrumentStudio = createInstrumentStudio;
})();
