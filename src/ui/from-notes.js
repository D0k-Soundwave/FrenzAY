// SPDX-License-Identifier: GPL-3.0-or-later
// Make a sound from these (SND-029; boards desktop-73, desktop-74, tablet-52, tablet-53, phone-50,
// phone-51; help text BW.1 and BW.2): the small box the notes' menus open. It shows the loudness and
// the pitch of the chosen notes a frame at a time, plays them round and round (Hear), asks how the
// new sound plays (Same on every note / Follows the note), its name and whether to keep it in My
// sounds, and Make joins it to the song as an instrument (one step of undo). The workings are in
// from-notes-model.js. Loaded with the soundTools group (NFR-008).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  ui.soundTools = ui.soundTools || {};

  var SVG = 'http://www.w3.org/2000/svg';
  var HEARD_TIMES = 4;

  function hex2(n) { var s = n.toString(16).toUpperCase(); return s.length < 2 ? '0' + s : s; }

  // The two lanes: loudness as bars, pitch as a stepped line, and the bracket over them that marks the
  // loop (the whole stretch of notes, as the sound plays it round and round).
  function picture(doc, built) {
    var frames = built.frames;
    var lo = Math.min.apply(null, built.pitch), hi = Math.max.apply(null, built.pitch);
    var span = Math.max(1, hi - lo);
    var el = function (name, attrs) {
      var e = doc.createElementNS(SVG, name);
      Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
      return e;
    };
    var loud = el('svg', { class: 'fromnotes-lane-loud', viewBox: '0 0 ' + frames + ' 15', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
    built.loud.forEach(function (v, i) {
      if (v > 0) loud.appendChild(el('rect', { x: i, y: 15 - v, width: 1, height: v, class: 'fromnotes-bar' }));
    });
    var line = '';
    built.pitch.forEach(function (p, i) {
      var y = 1 + (hi - p) * 13 / span;
      line += (i ? ' L' : 'M') + i + ' ' + y + ' L' + (i + 1) + ' ' + y;
    });
    var pitch = el('svg', { class: 'fromnotes-lane-pitch', viewBox: '0 0 ' + frames + ' 15', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
    pitch.appendChild(el('path', { d: line, class: 'fromnotes-line', fill: 'none', 'vector-effect': 'non-scaling-stroke' }));
    return { loud: loud, pitch: pitch };
  }

  // o: {
  //   doc, store, host ({ transport, keepSample(sample, ornament, note, name) -> Promise, root }),
  //   view: 'simple' | 'pro',
  //   items: the chosen notes [{ note, row, length, level, part (the part whose sound plays it) or
  //     instrument (the instrument's index) }],
  //   partName (the name it starts with is "{partName} run"), ch (Pro: the channel's letter)
  // }
  // -> { close } (null where there is nothing to make)
  function fromNotes(o) {
    var doc = o.doc, store = o.store, host = o.host || {};
    var h = ui.h, t = ui.t, model = ui.fromNotesModel;
    var view = o.view === 'pro' ? 'pro' : 'simple';
    var word = function (id, v) { return t(id, v || null, view); };
    var song = store.state.song;
    o.framesPerRow = o.framesPerRow || song.speed;
    o.notes = (o.items || []).map(function (n) {
      var env = n.part ? model.envelopeOfPart(song, n.part) : (n.instrument !== undefined ? model.envelopeOfInstrument(song, n.instrument) : null);
      return { note: n.note, row: n.row, length: n.length, level: n.level, envelope: env };
    });
    o.part = o.partName || '';
    var clock = song && song.target ? song.target.clock : undefined;
    var mode = 'follows';
    var name = o.name || model.startName(o.part || '');
    var keep = false;
    var playing = false, timer = null;
    var built = null;
    function rebuild() { built = model.build(o.notes, { framesPerRow: o.framesPerRow, mode: mode, name: name, clock: clock }); return built; }
    if (!rebuild().ok) {
      store.set({ notice: t(built.error === 'long' ? 'fromnotes.long' : 'fromnotes.none', { n: model.MOST_FRAMES }) });
      return null;
    }
    var root = host.root || doc.getElementById('app') || doc.body;
    var box = {};

    function stopHearing() {
      playing = false;
      if (timer) { doc.defaultView.clearTimeout(timer); timer = null; }
      if (box.round) box.round.hidden = true;
      if (box.hear) box.hear.setAttribute('aria-pressed', 'false');
    }
    function hear() {
      if (!host.transport || !host.transport.soundFrames) return;
      if (playing) { host.transport.stop(); stopHearing(); return; }
      if (!rebuild().ok) return;
      // heard() gives each chip's frames; the sound plays on the first chip's channel A.
      var frames = model.heard(store.state.song, built, { times: HEARD_TIMES })[0];
      var rate = App.core.rateOf(store.state.song);
      host.transport.soundFrames(frames).then(function (ok) {
        if (!ok) return;
        playing = true;
        box.round.hidden = false;
        box.hear.setAttribute('aria-pressed', 'true');
        timer = doc.defaultView.setTimeout(stopHearing, Math.ceil(frames.length / rate * 1000) + 50);
      });
    }

    // The words under the title: Simple counts bars, Pro rows and frames.
    function subText() {
      var n = o.items.length;
      if (view === 'pro') {
        var hx = function (r) { var x = r.toString(16).toUpperCase(); return x.length < 2 ? '0' + x : x; };
        return t('fromnotes.sub-pro', { n: n, ch: o.ch || '', from: hx(built.fromRow), to: hx(Math.max(built.fromRow, built.toRow - 1)), frames: built.frames }, 'pro');
      }
      var per = App.core.small.stepsPerBar(song);
      var a = Math.floor(built.fromRow / per) + 1, b = Math.floor((built.toRow - 1) / per) + 1;
      return a === b ? t('fromnotes.sub', { n: n, part: o.part, bar: a }, 'simple') : t('fromnotes.sub.many', { n: n, part: o.part, from: a, to: b }, 'simple');
    }

    function make(close) {
      var n = (name || '').trim() || model.startName(o.part || '');
      rebuild();
      built.name = n; built.sample.name = n;
      if (built.ornament) built.ornament.name = n;
      var result = null;
      var changed = store.edit(function (s) { result = model.addTo(s, built); return result.ok; });
      if (!changed) return;
      if (host.transport && host.transport.stop) host.transport.stop();
      stopHearing();
      if (keep && host.keepSample) host.keepSample(built.sample, built.ornament, built.first, n);
      store.set({ notice: t('fromnotes.made', { sound: n }) });
      close();
    }

    return ui.openDialog(root, {
      name: word('fromnotes.title'), cls: 'fromnotes ' + view,
      closeLabel: t('fromnotes.close'), closeHelp: 'fromnotes.title',
      escape: function (close) { stopHearing(); if (host.transport && host.transport.stop) host.transport.stop(); close(); },
      build: function (close) {
        var pic = null;
        var lanes = h(doc, 'div', { class: 'fromnotes-lanes', 'data-help': 'fromnotes.lane.loud' });
        var sub = h(doc, 'p', { class: 'dialog-sub fromnotes-sub', text: subText() });
        function drawLanes() {
          ui.clear(lanes);
          pic = picture(doc, built);
          lanes.appendChild(h(doc, 'div', { class: 'fromnotes-loop', 'aria-hidden': 'true' }));
          lanes.appendChild(h(doc, 'div', { class: 'fromnotes-lane' }, [h(doc, 'span', { class: 'fromnotes-lane-name', text: word('fromnotes.lane.loud') }), pic.loud]));
          lanes.appendChild(h(doc, 'div', { class: 'fromnotes-lane', 'data-help': 'fromnotes.lane.pitch' }, [h(doc, 'span', { class: 'fromnotes-lane-name', text: word('fromnotes.lane.pitch') }), pic.pitch]));
        }
        drawLanes();
        box.round = h(doc, 'span', { class: 'fromnotes-round', role: 'status', hidden: true, text: word('fromnotes.round') });
        box.hear = h(doc, 'button', { class: 'button hear-it', type: 'button', 'aria-pressed': 'false', 'data-help': 'fromnotes.hear', on: { click: hear } },
          [ui.icon(doc, 'play', 12), h(doc, 'span', { text: word('fromnotes.hear') })]);
        var firstName = App.ui.soundWavModel ? App.ui.soundWavModel.noteName(built.first, true) : String(built.first);
        var how = h(doc, 'p', { class: 'fromnotes-how-note', text: view === 'pro' ? word('fromnotes.follows-note-pro', { note: firstName }) : word('fromnotes.follows-note') });
        var segs = {};
        function choose(m) {
          if (m === mode) return;
          mode = m;
          rebuild();
          Object.keys(segs).forEach(function (k) { segs[k].setAttribute('aria-checked', String(k === mode)); });
          drawLanes();
          // Every press that can make a sound does (BGN-005).
          stopHearing();
          hear();
        }
        var group = h(doc, 'div', { class: 'segments fromnotes-how', role: 'radiogroup', 'aria-label': word('fromnotes.how') },
          ['same', 'follows'].map(function (m) {
            segs[m] = h(doc, 'button', { class: 'segment', type: 'button', role: 'radio', 'aria-checked': String(m === mode), 'data-help': 'fromnotes.' + m,
              text: word('fromnotes.' + m), on: { click: function () { choose(m); } } });
            return segs[m];
          }));
        var field = h(doc, 'input', { class: 'fromnotes-name', type: 'text', value: name, id: 'fromnotes-name', maxlength: 40, 'data-help': 'fromnotes.name',
          on: { input: function () { name = field.value; } } });
        var tick = h(doc, 'input', { type: 'checkbox', id: 'fromnotes-keep', 'data-help': 'fromnotes.keep', on: { change: function () { keep = tick.checked; } } });
        var nn = hex2(song.samples.length + 1);
        var why = model.room(song, built);
        var where = h(doc, 'p', { class: 'fromnotes-where', 'data-help': 'fromnotes.make',
          text: why === 'full-samples' ? t('project.instruments-full', { n: App.core.SONG_LIMITS.samples }) : (why === 'full-ornaments' ? t('fromnotes.full-ornaments', { n: App.core.SONG_LIMITS.ornaments - 1 }) : (view === 'pro' ? word('fromnotes.where-pro', { nn: nn }) : word('fromnotes.where'))) });
        var makeButton = h(doc, 'button', { class: 'button primary fromnotes-make', type: 'button', 'data-help': 'fromnotes.make', disabled: !!why,
          on: { click: function () { make(close); } } }, [ui.icon(doc, 'wand', 14), h(doc, 'span', { text: word('fromnotes.make') })]);
        var cancel = h(doc, 'button', { class: 'button fromnotes-cancel', type: 'button', text: word('fromnotes.cancel'),
          on: { click: function () { stopHearing(); if (host.transport && host.transport.stop) host.transport.stop(); close(); } } });
        field.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !makeButton.disabled) { e.preventDefault(); make(close); } });
        return [
          sub,
          h(doc, 'div', { class: 'fromnotes-grid' }, [
            h(doc, 'div', { class: 'fromnotes-left' }, [lanes, h(doc, 'div', { class: 'fromnotes-hearrow' }, [box.hear, box.round])]),
            h(doc, 'div', { class: 'fromnotes-right' }, [
              h(doc, 'div', { class: 'fromnotes-how-label', text: word('fromnotes.how') }), group, how,
              h(doc, 'label', { class: 'fromnotes-name-row', for: 'fromnotes-name' }, [h(doc, 'span', { text: word('fromnotes.name') }), field]),
              h(doc, 'div', { class: 'fromnotes-keep-row' }, [tick, h(doc, 'label', { for: 'fromnotes-keep', text: word('fromnotes.keep') })])
            ])
          ]),
          h(doc, 'div', { class: 'dialog-buttons fromnotes-buttons' }, [cancel, makeButton]),
          where
        ];
      }
    });
  }

  ui.soundTools.fromNotes = fromNotes;
})();
