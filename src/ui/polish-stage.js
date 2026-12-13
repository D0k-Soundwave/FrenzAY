// SPDX-License-Identifier: GPL-3.0-or-later
// The Pro Polish stage, the sound check (board desktop-08-polish; help text J; OPT-004, NOT-009): the
// Pro grid stays on screen and the panel on its right, where the inspector stands, shows what the check
// (src/optimise/check.js) found: a score, a count of Fixes, Betters and Ideas, Apply safe fixes, and a
// card for each finding with where it is (click to jump there), Compare (the bar before and after the
// fix) and its one-click fix. Every fix is one step of undo. The check runs when the stage opens, when
// the song changes (a moment after the change) and from Re-check. Loaded on first use (NFR-008).
//
//   App.ui.createPolishStage(doc, store, { transport }) -> { element, update(state, changed), stale(), hint() }
//   App.ui.polishModel.score(counts), .location(song, finding), .channelOf(song, part), .barOf(song, finding)
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // The score: 100 less 12 for each Fix, 5 for each Better and 2 for each Idea, never under 0. A stand-in
  // for the board's figure [A: invented to put a number on the ring; nothing depends on it].
  var COST = { fix: 12, better: 5, idea: 2 };
  var DELAY = 350;    // ms after a change before the check runs again [A: long enough for a burst of edits]

  function hex2(n) { var s = n.toString(16).toUpperCase(); return s.length < 2 ? '0' + s : s; }

  var model = ui.polishModel = {
    score: function (counts) {
      var s = 100 - COST.fix * counts.fix - COST.better * counts.better - COST.idea * counts.idea;
      return Math.max(0, s);
    },
    // The channel (0 based) a finding's part names, or -1 for the parts and the whole block.
    channelOf: function (song, part) {
      var m = /^(?:chip(\d+)-)?([abc])$/.exec(part || '');
      if (!m) return -1;
      var chip = (m[1] ? Number(m[1]) : 1) - 1;
      if (chip < 0) return -1;
      var at = App.core.songChips.indexOf(chip, 'abc'.indexOf(m[2]));
      return at < song.patterns[0].channels.length ? at : -1;
    },
    barOf: function (song, f) { return Math.floor(f.row / App.core.small.stepsPerBar(song)) + 1; },
    // { pattern, row, ch } as the help text's "{pattern} · {row} · {ch}": hex numbers, the channel's letter or the part's name.
    location: function (song, f) {
      var c = model.channelOf(song, f.part);
      var ch = '';
      if (c >= 0) ch = ui.channelLetter ? ui.channelLetter(song, c) : String.fromCharCode(65 + App.core.songChips.placeOf(c));
      else if (f.part && ui.hasString('part.' + f.part)) ch = ui.t('part.' + f.part);
      return { pattern: hex2(f.pattern), row: hex2(f.row), ch: ch };
    }
  };

  function createPolishStage(doc, store, options) {
    var h = ui.h, t = ui.t;
    var o = options || {};
    var result = null;          // { findings, counts } of the song as it was checked
    var checkedSong = null;     // the song object that was checked
    var running = false;
    var timer = 0;
    var stale = true;
    var win = doc.defaultView;

    function song() { return store.state.song; }
    function partWord(part) {
      if (!part) return '';
      if (ui.hasString('part.' + part)) return t('part.' + part);
      var letter = part.slice(-1).toUpperCase();
      return t('check.channel', { letter: part.length > 1 ? part.slice(0, -2) + ' ' + letter : letter });
    }
    function sentence(f) {
      var v = { part: partWord(f.part) };
      Object.keys(f.values || {}).forEach(function (k) { v[k] = f.values[k]; });
      if (f.channels) v.other = partWord(f.channels[0] === f.part ? f.channels[1] : f.channels[0]);
      // A finding may name its own words (a placeholder id until the design side words it).
      var key = f.words || 'check.' + f.rule;
      return v.n === 1 && ui.hasString(key + '.one') ? t(key + '.one', v) : t(key, v);
    }

    var head = h(doc, 'div', { class: 'panel-head' });
    var recheck = h(doc, 'button', { type: 'button', class: 'button polish-recheck', 'data-help': 'check.recheck', text: t('check.recheck'),
      on: { click: function () { run(true); } } });
    head.appendChild(h(doc, 'span', { class: 'panel-title', text: t('check.title') }));
    head.appendChild(h(doc, 'span', { class: 'grow' }));
    head.appendChild(recheck);
    var body = h(doc, 'div', { class: 'panel-scroll padded polish-body' });
    var element = h(doc, 'div', { class: 'polish-panel', 'aria-label': t('check.title') }, [head, body]);

    // ---- the check

    function load() {
      // The tab rule needs the pure notation files; they load with the check.
      return App.load('optimise').then(function () { return App.load('tabcheck').then(null, function () { return null; }); });
    }
    function run(force) {
      var s = song();
      if (running) return;
      if (!force && s === checkedSong && result) return;   // an edit changes the song in place, so a change always forces
      running = true;
      draw();
      load().then(function () {
        running = false;
        var now = song();
        try { result = App.optimise.checkSong(now); } catch { result = { findings: [], counts: { fix: 0, better: 0, idea: 0 } }; }
        checkedSong = now;
        draw();
        // A change made while the check ran is checked next.
        if (store.state.song !== now) later();
      }, function (e) {
        running = false;
        store.set({ notice: e && e.message ? e.message : String(e) });
      });
    }
    function later() {
      if (timer) win.clearTimeout(timer);
      timer = win.setTimeout(function () { timer = 0; if (visible()) run(true); }, DELAY);
    }
    function visible() { return store.state.view === 'pro' && store.state.stage === 'polish'; }

    // ---- the fixes

    function replaceSong(next, step) {
      store.edit(function (s) {
        Object.keys(s).forEach(function (k) { delete s[k]; });
        var c = JSON.parse(JSON.stringify(next));
        Object.keys(c).forEach(function (k) { s[k] = c[k]; });
        return true;
      }, null, { id: step });
    }
    function applySafe() {
      var r;
      try { r = App.optimise.applySafeFixes(song()); } catch { return; }
      if (!r.applied.length) return;
      replaceSong(r.song, 'check.step.apply');
      store.set({ notice: t(r.applied.length === 1 ? 'check.applied.one' : 'check.applied', { n: r.applied.length }) });
      run(true);
    }
    function fix(f) {
      var next;
      try { next = App.optimise.applyCheckFix(song(), f); } catch { return; }
      replaceSong(next, 'check.step.fix');
      run(true);
    }
    // The finding's bar as played, to the end of its block.
    function barFrames(s, f) {
      var seq = App.core.sequenceSong(s);
      var per = App.core.small.stepsPerBar(s);
      var from = (model.barOf(s, f) - 1) * per;
      var to = from + per;
      var start = -1;
      var end = seq.frames.length;
      for (var i = 0; i < seq.rows.length; i++) {
        var r = seq.rows[i];
        if (start < 0) { if (r.pattern === f.pattern && r.row === from) start = r.frame; continue; }
        if (r.pattern !== f.pattern || r.row === to || r.row < from) { end = r.frame; break; }
      }
      return start < 0 ? [] : seq.frames.slice(start, end);
    }
    // Compare: the bar as it is, then with the fix.
    function compare(f) {
      if (!o.transport || !o.transport.soundFrames) return;
      var s = song();
      var next;
      try { next = App.optimise.applyCheckFix(s, f); } catch { return; }
      o.transport.soundFrames(barFrames(s, f).concat(barFrames(next, f)));
    }
    function jump(f) {
      var s = song();
      var patch = { position: Math.max(0, s.positions.indexOf(f.pattern)), row: f.row };
      var c = model.channelOf(s, f.part);
      if (c >= 0) patch.channel = c;
      store.set(patch);
    }

    // ---- the panel

    function ring(score) {
      var C = 2 * Math.PI * 26;
      var svg = 'http://www.w3.org/2000/svg';
      var el = doc.createElementNS(svg, 'svg');
      el.setAttribute('viewBox', '0 0 64 64');
      el.setAttribute('class', 'polish-ring');
      el.setAttribute('role', 'img');
      el.setAttribute('aria-label', t('check.score', { n: score }));
      var back = doc.createElementNS(svg, 'circle');
      back.setAttribute('cx', '32'); back.setAttribute('cy', '32'); back.setAttribute('r', '26'); back.setAttribute('class', 'polish-ring-back');
      var arc = doc.createElementNS(svg, 'circle');
      arc.setAttribute('cx', '32'); arc.setAttribute('cy', '32'); arc.setAttribute('r', '26'); arc.setAttribute('class', 'polish-ring-arc');
      arc.setAttribute('stroke-dasharray', String(C * score / 100) + ' ' + String(C));
      arc.setAttribute('transform', 'rotate(-90 32 32)');
      var text = doc.createElementNS(svg, 'text');
      text.setAttribute('x', '32'); text.setAttribute('y', '38'); text.setAttribute('text-anchor', 'middle'); text.setAttribute('class', 'polish-ring-score');
      text.textContent = String(score);
      [back, arc, text].forEach(function (n) { el.appendChild(n); });
      return el;
    }
    function card(f) {
      var s = song();
      var loc = model.location(s, f);
      var where = h(doc, 'button', { type: 'button', class: 'polish-where', 'data-help': 'check.location',
        text: t(loc.ch ? 'check.location' : 'check.location.block', loc), on: { click: function () { jump(f); } } });
      var kids = [
        h(doc, 'div', { class: 'polish-card-head' }, [
          h(doc, 'span', { class: 'polish-severity', text: t('check.severity.' + f.severity) }),
          h(doc, 'span', { class: 'grow' }), where]),
        h(doc, 'p', { class: 'polish-text', 'data-help': 'check.' + f.rule, text: sentence(f) })
      ];
      if (f.fix) {
        var fixHelp = ui.hasString('check.fix.' + f.fix) ? 'check.fix.' + f.fix : 'check.summary';
        kids.push(h(doc, 'div', { class: 'polish-actions' }, [
          h(doc, 'button', { type: 'button', class: 'button polish-compare', 'data-help': 'check.compare', text: t('check.compare'), on: { click: function () { compare(f); } } }),
          h(doc, 'button', { type: 'button', class: 'button primary polish-fix', 'data-help': fixHelp, text: t(ui.hasString('check.fix.' + f.fix) ? 'check.fix.' + f.fix : 'check.step.fix'),
            on: { click: function () { fix(f); } } })
        ]));
      }
      return h(doc, 'div', { class: 'polish-card', 'data-rule': f.rule, 'data-severity': f.severity }, kids);
    }
    function draw() {
      recheck.disabled = running;
      body.textContent = '';
      if (!result) { body.appendChild(h(doc, 'p', { class: 'card-text polish-empty', text: t('check.checking') })); return; }
      var c = result.counts;
      var score = model.score(c);
      body.appendChild(h(doc, 'div', { class: 'polish-score', 'data-help': 'check.summary' }, [
        ring(score),
        h(doc, 'div', { class: 'polish-score-text' }, [
          h(doc, 'div', { class: 'polish-headline', text: t(c.fix ? 'check.look' : 'check.good') }),
          h(doc, 'div', { class: 'polish-summary', text: t(c.idea === 1 ? 'check.summary.one' : 'check.summary', { fix: c.fix, better: c.better, idea: c.idea }) })])
      ]));
      var safe = result.findings.filter(function (f) { return f.safe && f.fix; }).length;
      if (safe) {
        body.appendChild(h(doc, 'button', { type: 'button', class: 'button primary polish-apply', 'data-help': 'check.apply-safe',
          text: t(safe === 1 ? 'check.apply.one' : 'check.apply', { n: safe }), on: { click: applySafe } }));
      }
      if (!result.findings.length) body.appendChild(h(doc, 'p', { class: 'card-text polish-empty', text: t('check.none') }));
      result.findings.forEach(function (f) { body.appendChild(card(f)); });
    }

    return {
      element: element,
      update: function (state, changed) {
        if (stale) { stale = false; run(true); return; }
        if (!changed || changed.indexOf('song') !== -1) later();
      },
      stale: function () { stale = true; if (timer) { win.clearTimeout(timer); timer = 0; } },
      hint: function () { return t('check.hint'); }
    };
  }

  ui.createPolishStage = createPolishStage;
})();
