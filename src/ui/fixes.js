// SPDX-License-Identifier: GPL-3.0-or-later
// Clash fixes on screen (Simple slice 9, docs/design/clash-fixes.md 3 and
// 4; board desktop-19's status bar; help text AD). The status line says how
// many notes the planner adjusted, after the change that caused them, and
// opens the list: one row per fix, Needs your choice first, then newest
// first by block, each with Hear it, Show me and Undo. Check my song opens
// the same list. In Simple view the fixes are played; in Pro view nothing
// is fixed: the same cases are listed as warnings, and a fix is made only
// as an ordinary edit.
//
// Check my song (M6.3, OPT-004; simple-mode.md 2.3, clash-fixes.md 3) runs
// the sound quality check (src/optimise/check.js, loaded on first use),
// makes every safe fix as one undo step, and opens the list with the
// result at the top: what it changed (Hear it, Undo) and what is left to
// look at, each with its one-click fix, then the planner's clash fixes.
//
//   App.ui.createFixes(doc, store, { transport, win, line, check }) ->
//     { line, check, open(), close(), isOpen(), result() }
// line, check: the frame's status-line button and Check my song button.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var core = App.core;

  var COLOUR = { tune: 'var(--part-1)', chords: 'var(--part-4)', bass: 'var(--part-2)', drums: 'var(--part-3)' };

  function t(key, values) { return ui.t(key, values); }
  function counted(key, n, values) {
    var v = { n: n };
    Object.keys(values || {}).forEach(function (k) { v[k] = values[k]; });
    return n === 1 && ui.hasString(key + '.one') ? t(key + '.one', v) : t(key, v);
  }
  function steps(n) { return n === 1 ? t('note.steps.one') : t('note.steps', { n: n }); }
  var stepsPerBar = App.core.small.stepsPerBar;

  function blockName(song, pattern) {
    var p = song.patterns[pattern];
    return p && p.name ? p.name : t('simple.block-default', { n: core.blockNumber(song, pattern) });
  }

  function drumName(song, id) {
    var kit = core.kitOf(song);
    var d = kit.drums.filter(function (x) { return x.id === id; })[0];
    return (d ? d.name : id).toLowerCase();
  }

  // What was done, in plain words (help text AD).
  function sentence(song, f) {
    var part = t('part.' + f.part);
    switch (f.kind) {
      case 'lite-row': return t('fixes.lite-row', { part: part, sound: f.sound });
      case 'lite': return t('fixes.lite', { part: part, sound: f.sound, time: steps(f.steps), which: t('fixes.' + f.which) });
      // A note played without its hiss, whole (D0k, 8 December 2026): the
      // Lite words with the hiss and the note's length stand in until the
      // help text gives this row its own.
      case 'no-hiss': return t('fixes.lite', { part: part, sound: f.sound, time: steps(f.length), which: t('fixes.hiss') });
      case 'moved': return t('fixes.moved', { part: part, direction: t('fixes.' + f.direction) });
      case 'shortened': return f.steps === 1 ? t('fixes.shortened.one', { part: part }) : t('fixes.shortened', { part: part, steps: f.steps });
      case 'silenced': return t('fixes.silenced', { part: part, drum: drumName(song, f.drum) });
      case 'hopped': return t('fixes.hopped', { part: part });
      case 'left-out': return t('fixes.left-out', { part: part });
      default: return t('fixes.no-other-way');
    }
  }

  function where(song, f) { return t('fixes.where', { block: blockName(song, f.pattern), bar: f.bar }); }

  // ---- the sound quality check's rows

  var FIX_WORDS = { 'octave-down': 'check.fix.octave-down', balance: 'check.fix.balance', 'slow-down': 'check.fix.slow-down', 'add-echo': 'check.fix.add-echo',
    rebalance: 'check.fix.rebalance', retime: 'check.fix.retime', 'soft-envelope': 'check.fix.soft-envelope' };
  var FIX_HELP = { 'octave-down': 'check.fix.octave-down', balance: 'check.fix.balance', 'slow-down': 'check.fix.slow-down', 'add-echo': 'check.fix.add-echo' };

  // A part's name, or a chip channel's ('a', 'chip2-b').
  function partWord(part) {
    if (ui.hasString('part.' + part)) return t('part.' + part);
    var letter = part.slice(-1).toUpperCase();
    return t('check.channel', { letter: part.length > 1 ? part.slice(0, -2) + ' ' + letter : letter });
  }
  function checkBar(song, f) { return Math.floor(f.row / stepsPerBar(song)) + 1; }
  function checkSentence(f) {
    var v = { part: f.part ? partWord(f.part) : '' };
    Object.keys(f.values || {}).forEach(function (k) { v[k] = f.values[k]; });
    if (f.channels) v.other = partWord(f.channels[0] === f.part ? f.channels[1] : f.channels[0]);
    var key = 'check.' + f.rule;
    return v.n === 1 && ui.hasString(key + '.one') ? t(key + '.one', v) : t(key, v);
  }

  function createFixes(doc, store, options) {
    var o = options || {};
    var h = ui.h;
    var win = o.win || doc.defaultView;
    var result = { fixes: [], count: 0, choices: 0, liteRows: [] };
    var shown = false;
    var lastSong = null;
    var lastTotal = 0;
    var seen = {};
    var seq = 0;
    var panel = null;
    var checking = false;
    // The last Check my song: the song before and after its safe fixes
    // (as text), what it changed, and what it found left.
    var checked = null;
    var simple = function () { return store.state.view === 'simple'; };
    var undone = function () { return store.state.fixesUndone || {}; };

    // ---- what the planner fixed

    function refresh(state) {
      // Simple plays the fixes; Pro plays the notes as written.
      core.planFixes = state.view === 'simple' ? { undone: undone() } : null;
      var song = state.song;
      try {
        result = App.allocator.clashFixes(song, { undone: undone() });
      } catch {
        // A song the planner cannot take (not well formed) has nothing listed.
        result = { fixes: [], count: 0, choices: 0, liteRows: [] };
      }
      result.liteRows = result.liteRows || [];
      result.fixes.forEach(function (f) { if (seen[f.key + ':' + f.kind] === undefined) seen[f.key + ':' + f.kind] = ++seq; });
      var total = result.count + result.choices;
      // The line appears after a change that causes fixes, not when a song
      // is opened, and stays while any fix is listed.
      if (song !== lastSong) { lastSong = song; shown = false; }
      else if (total > lastTotal) shown = true;
      if (total === 0) shown = false;
      lastTotal = total;
    }

    // Needs your choice first; then newest first, grouped by block.
    function ordered() {
      var age = function (f) { return seen[f.key + ':' + f.kind] || 0; };
      var newest = {};
      result.fixes.forEach(function (f) { newest[f.pattern] = Math.max(newest[f.pattern] || 0, age(f)); });
      var rows = result.fixes.filter(function (f) { return f.kind !== 'lite'; });
      return rows.sort(function (a, b) {
        var ca = a.kind === 'choice' ? 1 : 0;
        var cb = b.kind === 'choice' ? 1 : 0;
        if (ca !== cb) return cb - ca;
        if (a.pattern !== b.pattern) return newest[b.pattern] - newest[a.pattern];
        return age(b) - age(a);
      }).concat(result.liteRows);
    }

    // ---- the status line and Check my song

    var line = o.line;
    var check = o.check;
    line.addEventListener('click', function () { if (isOpen()) close(); else open(false); });
    check.addEventListener('click', function () { runCheck(); });

    function drawLine() {
      var choices = result.choices;
      line.hidden = !shown;
      line.classList.toggle('choice', choices > 0);
      var help;
      if (!simple()) {
        help = 'simple.adjusted';
        line.textContent = counted('fixes.pro-line', result.count + choices);
      } else if (choices > 0) {
        help = 'simple.adjusted-choice';
        line.textContent = choices === 1 ? t('simple.adjusted-choice.one') : t('simple.adjusted-choice', { n: choices });
      } else {
        help = 'simple.adjusted';
        line.textContent = result.count === 1 ? t('simple.adjusted.one') : t('simple.adjusted', { n: result.count });
      }
      line.setAttribute('data-help', help);
      line.setAttribute('aria-expanded', String(isOpen()));
    }

    // ---- Check my song

    function replaceSong(next) {
      store.edit(function (s) {
        Object.keys(s).forEach(function (k) { delete s[k]; });
        var c = JSON.parse(JSON.stringify(next));
        Object.keys(c).forEach(function (k) { s[k] = c[k]; });
        return true;
      });
    }
    function findingsOf(song) {
      try { return App.optimise.checkSong(song).findings; } catch { return []; }
    }
    // Where the keyboard was when the list was asked for, so that closing it gives it back (NFR-003).
    var opener = null;
    // The phone's Check my song page shows the result itself: embedded(), set by the page, is called where the
    // list would be drawn, and runCheck(true) shows nothing of its own.
    var embedded = null;
    function runCheck(quiet) {
      if (quiet !== true) opener = doc.activeElement;
      // The tab rule needs the pure notation files; they load with the check.
      return App.load('optimise').then(function () { return App.load('tabcheck').then(null, function () { return null; }); }).then(function () {
        var song = store.state.song;
        var before = JSON.stringify(song);
        var r;
        try { r = App.optimise.applySafeFixes(song); } catch { r = { song: song, applied: [], findings: [] }; }
        if (r.applied.length) replaceSong(r.song);
        checked = { before: before, after: JSON.stringify(store.state.song), applied: r.applied, findings: findingsOf(store.state.song) };
        if (quiet === true) { checking = true; if (embedded) embedded(); return; }
        open(true);
      });
    }
    // The frames of a finding's bar in a song, as played, to the end of
    // its block if that comes first.
    function barFrames(song, f) {
      var seq = core.sequenceSong(song);
      var from = (checkBar(song, f) - 1) * stepsPerBar(song);
      var to = from + stepsPerBar(song);
      var start = -1;
      var end = seq.frames.length;
      for (var i = 0; i < seq.rows.length; i++) {
        var r = seq.rows[i];
        if (start < 0) { if (r.pattern === f.pattern && r.row === from) start = r.frame; continue; }
        if (r.pattern !== f.pattern || r.row === to || r.row < from) { end = r.frame; break; }
      }
      return start < 0 ? [] : seq.frames.slice(start, end);
    }
    // Hear it: the bar as it was, then with the change.
    function hearChange(f) {
      var was = barFrames(JSON.parse(checked.before), f);
      var now = barFrames(store.state.song, f);
      return o.transport.soundFrames(was.concat(now));
    }
    var untouched = function () { return checked && JSON.stringify(store.state.song) === checked.after; };
    // Undo one change Check my song made: the song before it, with the
    // others made again.
    function undoChange(f) {
      var rest = checked.applied.filter(function (x) { return x !== f; });
      var song = JSON.parse(checked.before);
      rest.forEach(function (x) { song = App.optimise.applyCheckFix(song, x, { levelsOnly: true }); });
      replaceSong(song);
      checked.applied = rest;
      checked.after = JSON.stringify(store.state.song);
      checked.findings = findingsOf(store.state.song);
      drawPanel();
    }
    function makeFix(f) {
      // An ordinary edit: from now on the check's own changes are undone
      // with the editor's Undo, as any other.
      replaceSong(App.optimise.applyCheckFix(store.state.song, f));
      if (checked) checked.findings = findingsOf(store.state.song);
      drawPanel();
    }
    function showFinding(f) {
      var song = store.state.song;
      var position = song.positions.indexOf(f.pattern);
      var patch = { position: Math.max(0, position), row: f.row };
      if (simple()) {
        patch.stage = 'write';
        patch.start = false;
        patch.selection = [];
        patch.note = null;
        if (['tune', 'chords', 'bass'].indexOf(f.part) !== -1) patch.part = f.part;
      }
      close();
      store.set(patch);
    }
    function checkRow(f, done) {
      var song = store.state.song;
      var button = function (key, help, run, cls) {
        return h(doc, 'button', { class: 'button ' + (cls || ''), type: 'button', 'data-help': help, text: t(key), on: { click: run } });
      };
      var buttons = [];
      var place = where(song, { pattern: f.pattern, bar: checkBar(song, f) });
      var text;
      if (done) {
        text = t('simple.check.fixed', { what: t('check.done.' + f.fix, { part: f.part ? partWord(f.part) : '' }), why: checkSentence(f), where: place });
        buttons.push(button('fixes.hear', 'fixes.hear', function () { hearChange(f); }));
        if (untouched()) buttons.push(button('fixes.undo', 'fixes.undo', function () { undoChange(f); }));
      } else {
        text = checkSentence(f);
        buttons.push(button('fixes.show', 'fixes.show', function () { showFinding(f); }));
        if (f.fix) buttons.push(button(FIX_WORDS[f.fix], FIX_HELP[f.fix] || 'simple.check', function () { makeFix(f); }, 'primary'));
      }
      return h(doc, 'li', { class: 'fix-row check-row' + (done ? ' done' : ''), 'data-kind': 'check-' + f.rule, 'data-severity': f.severity, 'data-part': f.part }, [
        h(doc, 'span', { class: 'fix-swatch', style: '--part:' + (COLOUR[f.part] || 'var(--text-muted)') }),
        h(doc, 'div', { class: 'fix-body' }, [
          h(doc, 'div', { class: 'fix-text' }, [h(doc, 'span', { class: 'fix-what', text: text })]),
          done ? null : h(doc, 'div', { class: 'fix-where', text: place }),
          h(doc, 'div', { class: 'fix-buttons' }, buttons)
        ])
      ]);
    }
    // What Check my song found: its result line (every finding listed to
    // look at, ideas too, so a listed row never sits under "Sounds good"),
    // what it changed, and what is left.
    function checkBody() {
      if (!checking || !checked) return [];
      var left = checked.findings.length + result.choices;
      var said = left ? counted('simple.check.result', left) : t('simple.check.result.good');
      var out = [h(doc, 'p', { class: 'check-result', 'data-help': 'simple.check.result', text: said })];
      var rows = checked.applied.map(function (f) { return checkRow(f, true); })
        .concat(checked.findings.map(function (f) { return checkRow(f, false); }));
      if (rows.length) out.push(h(doc, 'ul', { class: 'fix-list check-list' }, rows));
      return out;
    }

    // ---- the list

    function hear(f) {
      var song = store.state.song;
      var from = (f.bar - 1) * stepsPerBar(song);
      var to = Math.min(song.patterns[f.pattern].rows, from + stepsPerBar(song));
      var starts = core.rowStarts(song, f.pattern, core.songPace(song));
      var cut = function (input) { return App.allocator.plan(input).frames.slice(starts[from], starts[to]); };
      var written = cut(core.blockPlan(song, f.pattern, core.songPace(song)));
      // A note that needs a choice has no fix to hear: it plays as written.
      if (f.kind === 'choice') return o.transport.soundFrames(written);
      var fixed = cut(App.allocator.fixedBlockPlan(song, f.pattern, core.songPace(song), { undone: undone() }));
      return o.transport.soundFrames(simple() ? fixed.concat(written) : written.concat(fixed));
    }

    function show(f) {
      var song = store.state.song;
      var position = song.positions.indexOf(f.pattern);
      var patch = { position: Math.max(0, position), row: f.row };
      if (simple()) {
        patch.stage = 'write';
        patch.start = false;
        patch.selection = [];
        if (f.part !== 'drums') { patch.part = f.part; patch.note = { part: f.part, index: f.index }; } else patch.note = null;
      }
      close();
      store.set(patch);
    }

    function undo(f) {
      var next = {};
      var was = undone();
      Object.keys(was).forEach(function (k) { next[k] = was[k]; });
      next[f.key] = (was[f.key] || []).concat([f.kind]);
      store.set({ fixesUndone: next });
    }

    // An ordinary edit to the song: a suggestion made, or (Pro) a fix made.
    function editWith(f, make) {
      store.edit(function (s) {
        var next = make(s);
        s.patterns[f.pattern].parts = next.patterns[f.pattern].parts;
        return true;
      }, { patterns: [f.pattern] });
      var was = undone();
      if (was[f.key]) {
        var rest = {};
        Object.keys(was).forEach(function (k) { if (k !== f.key) rest[k] = was[k]; });
        store.set({ fixesUndone: rest });
      }
    }

    // A lighter version all through: Use another sound opens the part's
    // sounds (Simple's Sounds stage, Pro's Sound stage).
    function anotherSound(f) {
      close();
      store.set(simple() ? { stage: 'sounds', start: false, part: f.part, note: null } : { stage: 'sound', part: f.part });
    }

    function liteRow(f) {
      return h(doc, 'li', { class: 'fix-row lite', 'data-kind': f.kind, 'data-part': f.part }, [
        h(doc, 'span', { class: 'fix-swatch', style: '--part:' + (COLOUR[f.part] || 'var(--text-muted)') }),
        h(doc, 'div', { class: 'fix-body' }, [
          h(doc, 'div', { class: 'fix-text' }, [h(doc, 'span', { class: 'fix-what', text: sentence(store.state.song, f) })]),
          h(doc, 'div', { class: 'fix-buttons' }, [
            h(doc, 'button', { class: 'button primary', type: 'button', 'data-help': 'fixes.another-sound', text: t('fixes.another-sound'), on: { click: function () { anotherSound(f); } } })
          ])
        ])
      ]);
    }

    function row(f) {
      if (f.kind === 'lite-row') return liteRow(f);
      var song = store.state.song;
      var button = function (key, run, cls) {
        return h(doc, 'button', { class: 'button ' + (cls || ''), type: 'button', 'data-help': key, text: t(key), on: { click: run } });
      };
      var buttons = [button('fixes.hear', function () { hear(f); }), button('fixes.show', function () { show(f); })];
      var text = [h(doc, 'span', { class: 'fix-what', text: f.kind === 'choice' ? t('part.' + f.part) + ': ' + sentence(song, f) : sentence(song, f) })];
      if (f.kind === 'choice') {
        (f.suggestions || []).forEach(function (s) {
          var key = s.kind === 'later' ? 'room.later' : 'room.shorter';
          var n = s.kind === 'later' ? s.steps : f.length - s.length;
          var b = h(doc, 'button', {
            class: 'button primary', type: 'button', 'data-help': 'room.fix', text: counted(key, n),
            on: { click: function () { editWith(f, function (x) { return App.allocator.applySuggestion(x, f, s); }); } }
          });
          buttons.push(b);
        });
      } else if (simple()) {
        buttons.push(button('fixes.undo', function () { undo(f); }));
      } else if (f.kind === 'moved' || f.kind === 'shortened' || f.kind === 'left-out') {
        buttons.push(button('fixes.apply', function () { editWith(f, function (x) { return App.allocator.applyFix(x, f); }); }, 'primary'));
      }
      return h(doc, 'li', { class: 'fix-row' + (f.kind === 'choice' ? ' choice' : ''), 'data-kind': f.kind, 'data-part': f.part }, [
        h(doc, 'span', { class: 'fix-swatch', style: '--part:' + (COLOUR[f.part] || 'var(--text-muted)') }),
        h(doc, 'div', { class: 'fix-body' }, [
          h(doc, 'div', { class: 'fix-text' }, text),
          h(doc, 'div', { class: 'fix-where', text: where(song, f) }),
          h(doc, 'div', { class: 'fix-buttons' }, buttons)
        ])
      ]);
    }

    function drawPanel() {
      if (!panel) { if (embedded && checked) embedded(); return; }
      var list = ordered();
      var choices = list.filter(function (f) { return f.kind === 'choice'; });
      var rest = list.filter(function (f) { return f.kind !== 'choice'; });
      var body = checkBody();
      var checkRows = body.length > 1;
      if (choices.length) {
        body.push(h(doc, 'h3', { class: 'fix-group choice', text: t('fixes.needs-choice') }));
        body.push(h(doc, 'ul', { class: 'fix-list' }, choices.map(row)));
      }
      if (rest.length) body.push(h(doc, 'ul', { class: 'fix-list' }, rest.map(row)));
      if (!list.length && !checkRows) body.push(h(doc, 'p', { class: 'fix-empty', text: t('fixes.empty') }));
      var focused = panel.contains(doc.activeElement);
      ui.clear(panel.querySelector('.fix-scroll'));
      body.forEach(function (el) { panel.querySelector('.fix-scroll').appendChild(el); });
      if (focused && !panel.contains(doc.activeElement)) panel.focus();
    }

    function open(fromCheck) {
      checking = !!fromCheck;
      if (panel) { drawPanel(); return; }
      var closeButton = h(doc, 'button', { class: 'button fix-close', type: 'button', 'data-help': 'common.close', text: t('common.close'), on: { click: function () { close(); } } });
      panel = h(doc, 'div', { class: 'fixes-panel', role: 'dialog', 'aria-label': t('fixes.title'), tabindex: '-1' }, [
        h(doc, 'div', { class: 'fix-head' }, [h(doc, 'h2', { class: 'fix-title', text: t('fixes.title') }), closeButton]),
        h(doc, 'div', { class: 'fix-scroll' })
      ]);
      // Esc closes; keys pressed here do not act on the editor behind.
      panel.addEventListener('keydown', function (e) {
        e.stopPropagation();
        if (e.key === 'Escape') { e.preventDefault(); close(); }
      });
      var root = line.closest('#app') || doc.body;
      if (!opener || opener === doc.body) opener = doc.activeElement;
      root.appendChild(panel);
      drawPanel();
      drawLine();
      panel.focus();
    }

    function close() {
      if (!panel) return;
      if (panel.parentNode) panel.parentNode.removeChild(panel);
      panel = null;
      checking = false;
      drawLine();
      // Back to where it came from; a menu that has closed since gives the menus' own entry.
      var back = opener;
      opener = null;
      var root = line.closest('#app') || doc.body;
      var shown = function (el) { return el && el !== doc.body && el.focus && doc.contains(el) && el.offsetParent !== null && !el.disabled; };
      var entry = root.querySelector('nav.menus button.menu') || root.querySelector('.menu-button');
      if (shown(back)) back.focus();
      else if (shown(entry)) entry.focus();
      else if (shown(line)) line.focus();
    }
    function isOpen() { return !!panel; }

    refresh(store.state);
    drawLine();
    store.subscribe(function (state, changed) {
      if (changed.indexOf('song') === -1 && changed.indexOf('fixesUndone') === -1 && changed.indexOf('view') === -1) return;
      refresh(state);
      // While its list is open, what Check my song found follows the song.
      if (panel && checking && checked && changed.indexOf('song') !== -1 && JSON.stringify(state.song) !== checked.after) checked.findings = findingsOf(state.song);
      drawLine();
      if (panel) drawPanel();
    });
    if (win && win.addEventListener) win.addEventListener('resize', function () { if (panel) drawPanel(); });

    return {
      line: line,
      check: check,
      open: open,
      close: close,
      isOpen: isOpen,
      checking: function () { return checking; },
      runCheck: runCheck,
      embed: function (fn) { embedded = fn; },
      // What the phone's Check my song page lists: the result in words and one row for each change and finding.
      pageRows: function () {
        if (!checked) return null;
        var song = store.state.song;
        var left = checked.findings.length + result.choices;
        var item = function (f, done) {
          var place = where(song, { pattern: f.pattern, bar: checkBar(song, f) });
          return {
            done: done,
            title: done ? t('check.done.' + f.fix, { part: f.part ? partWord(f.part) : '' }) : checkSentence(f),
            sub: done ? checkSentence(f) + ' ' + place : place,
            show: function () { showFinding(f); },
            hear: done ? function () { hearChange(f); } : null,
            fix: !done && f.fix ? { label: t(FIX_WORDS[f.fix]), run: function () { makeFix(f); } } : null
          };
        };
        return {
          good: left === 0, fixed: checked.applied.length, left: left,
          said: left ? counted('simple.check.result', left) : t('simple.check.result.good'),
          rows: checked.applied.map(function (f) { return item(f, true); }).concat(checked.findings.map(function (f) { return item(f, false); })),
          canUndo: checked.applied.length > 0 && untouched(),
          undoAll: function () {
            replaceSong(JSON.parse(checked.before));
            checked.applied = [];
            checked.after = JSON.stringify(store.state.song);
            checked.findings = findingsOf(store.state.song);
            if (embedded) embedded();
          }
        };
      },
      checked: function () { return checked; },
      result: function () { return result; }
    };
  }

  ui.fixSentence = sentence;
  ui.createFixes = createFixes;
})();
