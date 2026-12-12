// SPDX-License-Identifier: GPL-3.0-or-later
// Copy a sound, the screens (Simple slice 5b, part 2; boards desktop-28,
// tablet-20, tablet-21, phone-26 to phone-28; help text W.2): open a
// recording or record, the strip with every note and hit marked, trimming
// its edges, Take from the recording, Listen to both, How close. The
// analysis is loaded on first use (App.load('analysis')); nothing leaves the
// page (NFR-006). The workings are in copy-model.js; the sound that comes
// out is handed to Make a sound, which finishes the job (Use it, Keep it).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var TAKES = ['everything', 'drums', 'tune', 'follow'];
  var METER_MS = 80;           // how often the microphone's level is read
  var TRIM_DELAY_MS = 150;     // a key press on an edge copies after this pause

  // api: {
  //   machine(), noteName(note), partName(), rate(), layout() -> 'desktop' | 'tablet' | 'phone',
  //   audio() -> Promise of an AudioContext (a user action has started it),
  //   copied(result or null), say(text)
  // }
  // -> { element, sources, reset(), result(), stop(), refresh() }
  // sources is the pair of buttons (Open a recording, Record) that the stage
  // puts in its header bar; element is everything else.
  function createCopy(doc, api) {
    var h = ui.h, t = ui.t, cm = ui.copyModel;
    var win = doc.defaultView || window;
    var state = { orig: null, shown: null, found: null, take: 'everything', sel: -1, part: null, result: null, name: '', mic: null };
    var playing = null;        // the sound being played: { source }

    // ---- the two ways in
    var fileInput = h(doc, 'input', { class: 'copy-file', type: 'file', accept: 'audio/*,.wav,.mp3,.ogg', hidden: true, 'aria-hidden': 'true', tabindex: '-1' });
    var openButton = h(doc, 'button', { class: 'button make-source copy-open', type: 'button', 'data-help': 'sounds.copy.open', on: { click: function () { fileInput.click(); } } },
      [ui.icon(doc, 'folder', 14), h(doc, 'span', { text: t('sounds.copy.open') })]);
    var recordLabel = h(doc, 'span', { text: t('sounds.copy.record') });
    var recordButton = h(doc, 'button', { class: 'button make-source copy-record', type: 'button', 'data-help': 'sounds.copy.record', on: { click: function () { toggleRecord(); } } },
      [ui.icon(doc, 'record', 14), recordLabel]);
    var meter = h(doc, 'span', { class: 'copy-meter', hidden: true, 'aria-hidden': 'true' }, [h(doc, 'span', { class: 'copy-meter-bar' })]);
    var buttons = h(doc, 'div', { class: 'make-copy-buttons' }, [openButton, recordButton, meter, fileInput]);
    var message = h(doc, 'p', { class: 'copy-message', role: 'status', hidden: true });

    // ---- step 1: the strip
    var outline = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    outline.setAttribute('class', 'copy-outline');
    outline.setAttribute('preserveAspectRatio', 'none');
    outline.setAttribute('aria-hidden', 'true');
    var outlinePath = doc.createElementNS('http://www.w3.org/2000/svg', 'path');
    outline.appendChild(outlinePath);
    var markLayer = h(doc, 'div', { class: 'copy-marks' });
    var partBox = h(doc, 'div', { class: 'copy-part', hidden: true });
    var startHandle = handle('start');
    var endHandle = handle('end');
    // The playhead: a line at the place heard while either sound plays (UIX-015).
    var head = h(doc, 'div', { class: 'copy-playhead', 'aria-hidden': 'true', hidden: true });
    var strip = h(doc, 'div', { class: 'copy-strip', 'data-help': 'sounds.copy.step1' }, [outline, markLayer, partBox, startHandle, endHandle, head]);

    function handle(edge) {
      var el = h(doc, 'div', {
        class: 'copy-handle', role: 'slider', tabindex: '0', 'data-edge': edge, 'data-help': 'sounds.copy.step1',
        'aria-label': t(edge === 'start' ? 'copy.trim.start' : 'copy.trim.end'), hidden: true
      });
      var dragging = false;
      var pause = null;
      function at(e) {
        var r = strip.getBoundingClientRect();
        return Math.max(0, Math.min(1, (e.clientX - r.left) / (r.width || 1))) * state.shown.seconds;
      }
      el.addEventListener('pointerdown', function (e) {
        if (!state.part) return;
        dragging = true;
        e.preventDefault();
        if (el.setPointerCapture) { try { el.setPointerCapture(e.pointerId); } catch { /* not capturable */ } }
      });
      el.addEventListener('pointermove', function (e) {
        if (!dragging) return;
        state.part = cm.trim(state.part, edge, at(e), state.shown.seconds);
        drawPart();
      });
      function drop() { if (!dragging) return; dragging = false; copyNow(false); }
      el.addEventListener('pointerup', drop);
      el.addEventListener('pointercancel', drop);
      el.addEventListener('keydown', function (e) {
        var by = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -cm.STEP : e.key === 'ArrowRight' || e.key === 'ArrowUp' ? cm.STEP : 0;
        if (!by || !state.part) return;
        e.preventDefault();
        e.stopPropagation();
        state.part = cm.trim(state.part, edge, state.part[edge === 'start' ? 'from' : 'to'] + by, state.shown.seconds);
        drawPart();
        if (pause) win.clearTimeout(pause);
        pause = win.setTimeout(function () { pause = null; copyNow(false); }, TRIM_DELAY_MS);
      });
      return el;
    }

    var takeButtons = {};
    var takeGroup = h(doc, 'div', { class: 'copy-take-row', role: 'group', 'aria-label': t('sounds.copy.take') });
    TAKES.forEach(function (id) {
      var b = h(doc, 'button', {
        class: 'button copy-take', type: 'button', 'data-take': id, 'aria-pressed': 'false', 'data-help': id === 'everything' ? 'sounds.copy.take' : 'sounds.copy.take.' + id,
        text: t(id === 'everything' ? 'copy.take.everything' : 'sounds.copy.take.' + id),
        on: { click: function () { take(id); } }
      });
      takeButtons[id] = b;
      takeGroup.appendChild(b);
    });
    var found = h(doc, 'p', { class: 'copy-found' });
    var step1Title = h(doc, 'span', { text: t('sounds.copy.step1') });
    var step1 = h(doc, 'div', { class: 'note-card copy-step', hidden: true }, [
      h(doc, 'div', { class: 'copy-step-title' }, [h(doc, 'span', { class: 'copy-number', 'aria-hidden': 'true', text: '1' }), step1Title]),
      strip,
      h(doc, 'div', { class: 'copy-take-line' }, [h(doc, 'div', { class: 'copy-take-label', text: t('sounds.copy.take'), 'data-help': 'sounds.copy.take' }), takeGroup, found])
    ]);

    // ---- step 2: listen to both, and how close
    function player(id, label, help) {
      var detail = h(doc, 'span', { class: 'copy-play-detail' });
      var b = h(doc, 'button', { class: 'copy-play', type: 'button', 'data-play': id, 'data-help': help, on: { click: function () { listen(id); } } },
        [h(doc, 'span', { class: 'copy-play-icon' }, [ui.icon(doc, 'play', 14)]),
          h(doc, 'span', { class: 'copy-play-text' }, [h(doc, 'span', { class: 'copy-play-name', text: label }), detail])]);
      return { button: b, detail: detail };
    }
    var recPlay = player('recording', t('sounds.copy.recording'), 'sounds.copy.recording');
    var oursPlay = player('ours', t('sounds.copy.ours'), 'sounds.copy.ours');
    var closeValue = h(doc, 'span', { class: 'copy-close-value' });
    var closeBar = h(doc, 'span', { class: 'copy-close-bar' });
    var close = h(doc, 'div', { class: 'copy-close', role: 'meter', 'aria-valuemin': '0', 'aria-valuemax': '100', 'data-help': 'sounds.copy.close' }, [
      h(doc, 'span', { class: 'copy-close-label', text: t('sounds.copy.close') }), closeValue,
      h(doc, 'span', { class: 'copy-close-track', 'aria-hidden': 'true' }, [closeBar])
    ]);
    // The copy's buzz past the tuning limit at its note: one line.
    var tuneLine = h(doc, 'p', { class: 'copy-tune', hidden: true });
    var step2 = h(doc, 'div', { class: 'note-card copy-step', hidden: true }, [
      h(doc, 'div', { class: 'copy-step-title' }, [h(doc, 'span', { class: 'copy-number', 'aria-hidden': 'true', text: '2' }), h(doc, 'span', { text: t('sounds.copy.step2'), 'data-help': 'sounds.copy.step2' })]),
      h(doc, 'div', { class: 'copy-listen' }, [recPlay.button, oursPlay.button, close]),
      tuneLine
    ]);
    var element = h(doc, 'div', { class: 'make-copy' }, [message, step1, step2]);

    // ---- what is shown
    // Step 1's words and help follow the way the screen is touched: clicked
    // on a desktop, tapped on a tablet and a phone.
    function refresh() {
      var layout = api.layout ? api.layout() : 'desktop';
      var id = layout === 'phone' ? 'sounds.copy.step1.phone' : layout === 'tablet' ? 'sounds.copy.step1.touch' : 'sounds.copy.step1';
      step1Title.textContent = t(id);
      step1Title.setAttribute('data-help', id);
      strip.setAttribute('data-help', id);
      Array.prototype.forEach.call(strip.querySelectorAll('.copy-handle, .copy-mark'), function (el) { el.setAttribute('data-help', id); });
    }
    function say(id) {
      message.hidden = !id;
      message.textContent = id ? t(id) : '';
    }
    function drawStrip() {
      var rec = state.shown;
      var peaks = state.found.strip.peaks;
      outline.setAttribute('viewBox', '0 0 ' + Math.max(1, peaks.length) + ' 100');
      outlinePath.setAttribute('d', cm.outline(peaks, 100));
      ui.clear(markLayer);
      state.found.marks.forEach(function (mk, i) {
        var b = cm.box(mk, rec.seconds);
        var label = mk.kind === 'note' ? api.noteName(mk.note) : t('copy.hit');
        var el = h(doc, 'button', {
          class: 'copy-mark', type: 'button', 'data-kind': mk.kind, 'data-help': strip.getAttribute('data-help'), 'aria-pressed': String(i === state.sel),
          'aria-label': t('copy.mark', { what: label, at: cm.seconds(mk.start) }),
          on: { click: function () { choose(i, true); } }
        }, [h(doc, 'span', { class: 'copy-mark-label', text: label })]);
        el.style.left = b.left + '%';
        el.style.width = b.width + '%';
        markLayer.appendChild(el);
      });
      found.textContent = t('copy.found', { file: state.name, seconds: cm.seconds(rec.seconds), n: state.found.marks.length });
      Object.keys(takeButtons).forEach(function (id) {
        takeButtons[id].setAttribute('aria-pressed', String(id === state.take));
        if (id === 'follow') takeButtons[id].disabled = !cm.canFollow(state.found.marks, state.sel) && state.take !== 'follow';
      });
      drawPart();
    }
    function drawPart() {
      var p = state.part;
      partBox.hidden = startHandle.hidden = endHandle.hidden = !p;
      if (!p) return;
      var b = cm.box({ start: p.from, end: p.to }, state.shown.seconds);
      partBox.style.left = b.left + '%';
      partBox.style.width = b.width + '%';
      startHandle.style.left = b.left + '%';
      endHandle.style.left = (b.left + b.width) + '%';
      startHandle.setAttribute('aria-valuenow', p.from.toFixed(2));
      endHandle.setAttribute('aria-valuenow', p.to.toFixed(2));
    }
    function drawResult() {
      var r = state.result;
      step2.hidden = !r;
      if (!r) return;
      var note = api.noteName(r.note);
      recPlay.detail.textContent = (r.pitched ? note + ' · ' : '') + t('sounds.seconds', { n: cm.seconds(r.to - r.from) });
      oursPlay.detail.textContent = t(cm.kindId(r.kind)) + (r.pitched ? ' · ' + t('copy.at', { note: note }) : '');
      var pc = cm.percent(r.closeness);
      closeValue.textContent = pc + '%';
      closeBar.style.width = pc + '%';
      close.setAttribute('aria-valuenow', String(pc));
      close.setAttribute('aria-valuetext', pc + '%');
      tuneLine.hidden = !r.liteForTune;
      tuneLine.textContent = r.liteForTune ? t('buzz.out-of-tune-lite') : '';
    }

    // ---- doing
    function copyNow(hear) {
      if (!state.shown || !state.part) return;
      var r;
      try {
        r = App.analysis.copySound(state.shown, { from: state.part.from, to: state.part.to, machine: api.machine() });
      } catch { r = { ok: false, reason: 'error' }; }
      stopPlaying();
      if (!r.ok) {
        state.result = null;
        say(App.analysis.COPY_WORDS[r.reason] || 'copy.mic-error');
        drawResult();
        api.copied(null);
        return;
      }
      say(null);
      state.result = r;
      drawResult();
      api.copied(r);
      if (hear) listen('ours');
    }
    function choose(i, hear) {
      var mk = state.found.marks[i];
      if (!mk) return;
      state.sel = i;
      state.part = { from: mk.start, to: mk.end };
      Array.prototype.forEach.call(markLayer.children, function (el, k) { el.setAttribute('aria-pressed', String(k === i)); });
      takeButtons.follow.disabled = !cm.canFollow(state.found.marks, i);
      drawPart();
      copyNow(hear);
    }
    function show(rec, takeId) {
      state.shown = rec;
      state.take = takeId;
      state.found = App.analysis.findNotes(rec);
      state.sel = -1;
      state.part = null;
      state.result = null;
      step1.hidden = false;
      drawStrip();
      drawResult();
      api.copied(null);
      var marks = state.found.marks;
      if (!marks.length) { say('copy.nothing'); return; }
      say(null);
      choose(0, false);
    }
    function take(id) {
      if (!state.orig || id === state.take) return;
      stopPlaying();
      var rec;
      var keep = state.sel;
      try {
        if (id === 'everything') rec = state.orig;
        else if (id === 'follow') {
          if (!cm.canFollow(state.found.marks, state.sel)) return;
          rec = App.analysis.followNote(state.orig, state.found.marks[state.sel]);
        } else rec = App.analysis.takeFromMix(state.orig, id);
      } catch { say('copy.mic-error'); return; }
      var at = keep >= 0 ? state.found.marks[keep].start : 0;
      show(rec, id);
      // Stay where the chosen note was, when the new strip has one there.
      var near = cm.nearest(state.found.marks, at);
      if (near >= 0) choose(near, false);
    }
    function load(read, name) {
      stopPlaying();
      var rec;
      try { rec = App.analysis.recording(read.channels, read.rate); } catch { say('copy.cannot-read'); return; }
      state.orig = rec;
      state.name = name;
      show(rec, 'everything');
    }
    function fail(e) { say(App.analysis.COPY_WORDS[e && e.reason] || 'copy.mic-error'); }

    fileInput.addEventListener('change', function () {
      var file = fileInput.files && fileInput.files[0];
      fileInput.value = '';
      if (!file) return;
      say(null);
      App.load('analysis').then(function () {
        return file.arrayBuffer();
      }).then(function (bytes) {
        return App.platform.decodeRecording(bytes);
      }).then(function (read) { load(read, file.name); }, fail);
    });

    // ---- the microphone
    var meterTimer = null;
    function drawRecord() {
      var on = !!state.mic;
      recordLabel.textContent = t(on ? 'copy.stop' : 'sounds.copy.record');
      recordButton.setAttribute('aria-pressed', String(on));
      recordButton.classList.toggle('recording', on);
      meter.hidden = !on;
    }
    function toggleRecord() {
      if (state.mic) {
        var m = state.mic;
        state.mic = null;
        if (meterTimer) { win.clearInterval(meterTimer); meterTimer = null; }
        drawRecord();
        m.stop().then(function (read) { load(read, t('copy.mic-name')); }, fail);
        return;
      }
      say(null);
      stopPlaying();
      App.load('analysis').then(function () { return App.platform.recordMicrophone(); }).then(function (m) {
        state.mic = m;
        drawRecord();
        var bar = meter.firstChild;
        meterTimer = win.setInterval(function () { bar.style.width = Math.round(Math.min(1, m.level() * 2) * 100) + '%'; }, METER_MS);
      }, fail);
    }

    // ---- hearing: the recording's own samples, or the chip's copy of them
    function stopPlaying() {
      if (!playing) return;
      try { playing.source.onended = null; playing.source.stop(); } catch { /* already stopped */ }
      playing = null;
      head.hidden = true;
      [recPlay, oursPlay].forEach(function (p) { p.button.classList.remove('playing'); });
    }
    // The line moves from the part's start to its end as it is heard: the
    // recording's own seconds, or the chip's copy spread over the same part.
    function moveHead() {
      var p = playing && playing.head;
      if (!p || !state.shown) { head.hidden = true; return; }
      var f = Math.max(0, Math.min(1, (p.ctx.currentTime - p.t0) / p.span));
      head.hidden = false;
      head.style.left = (100 * (p.a + (p.b - p.a) * f) / (state.shown.seconds || 1)) + '%';
      win.requestAnimationFrame(moveHead);
    }
    function listen(which) {
      if (!state.result) return;
      var r = state.result;
      var rec = which === 'ours' ? r.ours : state.shown;
      var from = which === 'ours' ? 0 : Math.max(0, Math.floor(r.from * rec.rate));
      var to = which === 'ours' ? rec.samples.length : Math.min(rec.samples.length, Math.ceil(r.to * rec.rate));
      var samples = rec.samples.subarray ? rec.samples.subarray(from, to) : rec.samples.slice(from, to);
      var button = which === 'ours' ? oursPlay.button : recPlay.button;
      if (!samples.length) return;
      stopPlaying();
      api.audio().then(function (ctx) {
        var buffer = ctx.createBuffer(1, samples.length, rec.rate);
        buffer.copyToChannel(new Float32Array(samples), 0);
        var source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        stopPlaying();
        playing = { source: source };
        button.classList.add('playing');
        source.onended = function () { if (playing && playing.source === source) stopPlaying(); };
        source.start();
        playing.head = which === 'ours'
          ? { ctx: ctx, t0: ctx.currentTime, span: samples.length / rec.rate, a: r.from, b: r.to }
          : { ctx: ctx, t0: ctx.currentTime, span: samples.length / rec.rate, a: from / rec.rate, b: to / rec.rate };
        moveHead();
      }, function () { /* no sound to make: the browser has none or refuses it */ });
    }

    function reset() {
      stopPlaying();
      if (state.mic) { var m = state.mic; state.mic = null; m.stop().then(null, function () { /* nothing recorded */ }); }
      if (meterTimer) { win.clearInterval(meterTimer); meterTimer = null; }
      state.orig = state.shown = state.found = state.part = state.result = null;
      state.sel = -1;
      step1.hidden = step2.hidden = true;
      say(null);
      drawRecord();
    }

    refresh();

    return { element: element, sources: buttons, reset: reset, result: function () { return state.result; }, stop: stopPlaying, refresh: refresh };
  }

  ui.createCopy = createCopy;
})();
