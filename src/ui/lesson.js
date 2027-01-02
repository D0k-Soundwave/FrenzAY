// SPDX-License-Identifier: GPL-3.0-or-later
// The lesson card, the first-run tips and the Help menu (BGN-015,
// docs/design/lessons.md sections 3, 5 and 6; board desktop-23). One card
// for every lesson: the steps come from the lesson's data
// (ui/lessons-model.js), each moving on by itself as soon as its check is
// met; counted steps show their count; a step that can no longer be done
// says so and offers Skip and Start again; the done card names the skill,
// its guide topic and the next lesson. A lesson opens its own song (the
// open song stays kept and in Recent); progress is kept in the settings,
// and reopening a lesson left part way offers Carry on from step n or Start
// again. The card is shown in Simple and Pro. Loaded on first use, with the
// Start screen and the lessons.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // ---- the card's pure workings
  // The words of a step's count, or '' for a step that shows none: the
  // tune notes changed (3), the drum hits added (4), else "n of need".
  function countText(lessonId, n, prog) {
    if (!prog || !(prog.need > 1)) return '';
    var M = ui.lessonsModel;
    var s = M.steps(lessonId)[n - 1];
    var kind = s && s.check ? s.check.kind : '';
    if (kind === 'changed' && prog.need === 3) return ui.t('lesson.changed', { n: prog.have });
    if ((kind === 'hits' || kind === 'move' || kind === 'ownNotes') && prog.need === 4) return ui.t('lesson.added', { n: prog.have });
    return ui.t('lesson.count', { n: prog.have, need: prog.need });
  }
  // The place in the song order where the skill step begins: the first
  // place of block A, where the lesson's changes are made, else where the person is.
  function skillPosition(song, position) {
    for (var i = 0; i < song.positions.length; i++) {
      var p = song.patterns[song.positions[i]];
      if (p && p.name === 'A') return i;
    }
    return position;
  }
  function guideName(lessonId) {
    var l = ui.lessonsModel.find(lessonId);
    return l && l.guide ? ui.t('guide.' + l.guide + '.title') : '';
  }
  // The done card's Read more line: a link to the guide's page, left out where the lesson has none (BGN-021).
  function readMore(doc, lessonId, opts) {
    var name = guideName(lessonId);
    if (!name) return null;
    var l = ui.lessonsModel.find(lessonId);
    var link = ui.h(doc, 'button', { class: 'lesson-guide-link', type: 'button', text: name, on: { click: function () { if (opts.guide) opts.guide(l.guide); } } });
    return ui.h(doc, 'p', { class: 'lesson-guide' }, [doc.createTextNode(ui.t('lesson.done.guide', { page: '' })), link]);
  }
  // A step's words as the card shows them: a skill's body and status line
  // with its chord and note names in the song's key (help text BS).
  function stepText(lessonId, n, which, song) {
    var M = ui.lessonsModel;
    var text = ui.t(M.words(lessonId, n)[which]);
    return M.steps(lessonId)[n - 1].skill ? M.inKey(lessonId, text, song) : text;
  }

  // Where the card stands on a phone held sideways (lessons.md section 9): below
  // the top bar and the chips row, at the right over the roll, never over the
  // controls a step asks for; its words scroll inside it.
  // -> { top, maxHeight } in px, or null when not on a phone.
  function phonePlace(root, win) {
    if (root.getAttribute('data-layout') !== 'phone') return null;
    var below = 0;
    ['.topbar', '.write-bar', '.mode-chips'].forEach(function (sel) {
      var e = root.querySelector(sel);
      if (!e || !e.getClientRects().length) return;
      var r = e.getBoundingClientRect();
      // Only what stands along the top of the window counts (not a bar at the foot).
      if (r.height > 0 && r.top < win.innerHeight / 2) below = Math.max(below, r.bottom);
    });
    var top = Math.round(below + 6);
    return { top: top, maxHeight: Math.max(120, win.innerHeight - top - 8) };
  }

  ui.lessonCard = { countText: countText, skillPosition: skillPosition, guideName: guideName, stepText: stepText, phonePlace: phonePlace };

  // ---- the lesson card
  // store: the app's store. host: where the card goes.
  // o: { startSong(song) -> promise (null when the person stayed),
  //      openSong(songId) -> promise of { ok }, songId() -> the open song's id,
  //      guide(topic) opens the guide's page (the done card's Read more),
  //      settings: { get(key), set(key, value) } or null }.
  // -> { open(id), leave(), skip(), hint(state), update(state, changed), ready }
  var SETTING = 'lessons';
  function createLesson(doc, store, host, o) {
    var h = ui.h, t = ui.t;
    var M = ui.lessonsModel;
    var opts = o || {};
    var card = null;
    var cur = null;      // { id, began, origin, flags, base }
    var record = M.progress.empty();
    var busy = false;    // a song is being opened

    var ready = opts.settings ? opts.settings.get(SETTING).then(function (v) { record = M.progress.clean(v); }, function () { /* nothing kept yet */ }) : Promise.resolve();
    function keep() { if (opts.settings) opts.settings.set(SETTING, record); }

    function lessonOf() { return store.state.lesson; }
    function step() { var l = lessonOf(); return l ? l.step : 0; }
    function total() { return cur ? M.total(cur.id) : 0; }
    function close() {
      if (card && card.parentNode) card.parentNode.removeChild(card);
      card = null;
    }
    function nameOf(id) { return t(M.nameId(id)); }

    // Step n begins: what it is checked against, taken now.
    function begin(n) {
      lastSig = '';
      var s = M.steps(cur.id)[n - 1];
      var patch = { lesson: { id: cur.id, step: n } };
      if (s.skill) {
        var at = skillPosition(store.state.song, store.state.position);
        if (at !== store.state.position) { patch.position = at; patch.row = 0; }
      }
      if (s.stage && store.state.view === 'simple') patch.stage = s.stage;
      var block = patch.position !== undefined ? store.state.song.positions[patch.position] : store.patternIndex();
      cur.began = M.begin(store.state.song, block);
      cur.flags = { played: false, stopped: false, saved: false };
      cur.base = M.signals.base(store.state);
      record = M.progress.reach(record, cur.id, n, opts.songId ? opts.songId() : null);
      keep();
      store.set(patch);
    }
    function finish() {
      lastSig = '';
      record = M.progress.finish(record, cur.id);
      keep();
      store.set({ lesson: { id: cur.id, step: total() + 1 } });
    }
    function next() { if (step() >= total()) finish(); else begin(step() + 1); }
    function leave() { close(); cur = null; store.set({ lesson: null }); }

    // The lesson's own song, named "{lesson} lesson" (help text BS).
    function songOf(id) {
      var song = M.buildSong(id);
      song.title = t('lesson.song.name', { lesson: nameOf(id) });
      return song;
    }
    // A Pro lesson (section 8): its song opens in its layout; its screens
    // are a later job, so the card names it and nothing more.
    function openPro(id) {
      if (busy) return Promise.resolve();
      busy = true;
      var go = opts.startSong ? opts.startSong(songOf(id)) : Promise.resolve(true);
      return go.then(function (r) {
        busy = false;
        if (r === null) return;
        cur = { id: id, pro: true };
        lastSig = '';
        store.set({ start: false, view: 'pro', proLayout: M.find(id).layout, position: 0, row: 0, lesson: { id: id, step: 0, pro: true } });
      }, function (e) { busy = false; throw e; });
    }
    // A fresh copy of the lesson's song, from step 1.
    function fresh(id) {
      if (busy) return Promise.resolve();
      busy = true;
      var song = songOf(id);
      var go = opts.startSong ? opts.startSong(song) : Promise.resolve(true);
      return go.then(function (r) {
        busy = false;
        if (r === null) return;
        record = M.progress.startAgain(record, id);
        // The screen first, then the lesson: the store's update clears the
        // lesson open while the state holds none yet.
        store.set({ start: false, view: 'simple', position: 0, row: 0 });
        cur = { id: id, origin: M.buildSong(id) };
        begin(1);
      }, function (e) { busy = false; throw e; });
    }
    // The song as it was left, at the step reached.
    function carryOn(id, n, songId) {
      if (busy) return Promise.resolve();
      busy = true;
      var go = opts.openSong ? opts.openSong(songId) : Promise.resolve({ ok: false });
      return go.then(function (r) {
        busy = false;
        if (r === null) return;
        if (!r || r.ok === false) return fresh(id);
        store.set({ start: false, view: 'simple' });
        cur = { id: id, origin: M.buildSong(id) };
        begin(n);
      }, function (e) { busy = false; throw e; });
    }
    // Opens a lesson: Carry on or Start again when it was left part way.
    function open(id) {
      return ready.then(function () {
        if (M.find(id).pro) return openPro(id);
        var again = M.progress.reopen(record, id);
        if (!again.carryOn) return fresh(id);
        cur = null;
        lastSig = '';
        store.set({ start: false, lesson: { id: id, step: 0, offer: again.step } });
      });
    }

    // On a phone the card stands below the top bar and the chips row.
    var win = doc.defaultView;
    function place() {
      if (!card) return;
      var at = phonePlace(host, win);
      card.style.top = at ? at.top + 'px' : '';
      card.style.maxHeight = at ? at.maxHeight + 'px' : '';
    }
    if (win) win.addEventListener('resize', function () { place(); });

    // ---- the list (section 7): every lesson, Start here first, ticks for
    // the finished ones and the step a lesson part way has reached; the Pro
    // lessons under their own heading, first in Pro. A lesson chosen opens
    // as Help's lesson does (Carry on or Start again when part way).
    function showList() {
      return ready.then(function () {
        var rows = M.rows(store.state.view, record);
        return ui.openDialog(host, {
          name: t('lessons.title'), cls: 'lessons-list', icon: null,
          closeLabel: t('common.close'), closeHelp: 'help.lessons',
          escape: function (close) { close(); },
          build: function (close) {
            var items = [];
            var proShown = false, simpleShown = false;
            rows.forEach(function (r) {
              if (r.pro && !proShown) { proShown = true; items.push(h(doc, 'h3', { class: 'lessons-heading', text: t('lessons.pro') })); }
              if (!r.pro && !simpleShown && proShown) { simpleShown = true; items.push(h(doc, 'h3', { class: 'lessons-heading', text: t('lessons.title') })); }
              var name = nameOf(r.id);
              var marks = [];
              if (r.first) marks.push(h(doc, 'span', { class: 'lessons-first', text: t('lessons.first') }));
              if (r.state === 'part-way') marks.push(h(doc, 'span', { class: 'lessons-step', text: t('lessons.part-way', { n: r.step, total: r.total }) }));
              if (r.done) marks.push(h(doc, 'span', { class: 'lessons-done' }, [ui.icon(doc, 'tick', 14), h(doc, 'span', { text: t('lessons.done') })]));
              var said = [name].concat(marks.map(function (m) { return m.textContent; })).join(', ');
              items.push(h(doc, 'button', {
                class: 'lessons-row' + (r.done ? ' done' : '') + (r.state === 'part-way' ? ' part-way' : ''), type: 'button',
                'data-lesson': r.id, 'data-help': 'help.lessons', 'aria-label': said,
                on: { click: function () { close(); open(r.id); } }
              }, [h(doc, 'span', { class: 'lessons-name', text: name }), h(doc, 'span', { class: 'lessons-marks' }, marks)]));
            });
            return [h(doc, 'div', { class: 'lessons-scroll menu-scroll', tabindex: '0', role: 'region', 'aria-label': t('lessons.title') }, items)];
          }
        });
      });
    }

    function button(cls, words, run, more) {
      var a = { class: 'button ' + cls, type: 'button', text: words, on: { click: run } };
      Object.keys(more || {}).forEach(function (k) { a[k] = more[k]; });
      return h(doc, 'button', a);
    }
    function dotsOf(n, all, done) {
      var dots = [];
      for (var i = 1; i <= all; i++) dots.push(h(doc, 'span', { class: 'lesson-dot' + (i < n || done ? ' done' : i === n ? ' now' : '') }));
      return h(doc, 'span', { class: 'lesson-dots', 'aria-hidden': 'true' }, dots);
    }

    function draw() {
      var state = store.state;
      var l = lessonOf();
      if (!l || state.start) { close(); return; }
      var id = l.id;
      var all = M.total(id);
      var n = l.step;
      var kids, label;
      if (l.pro) {
        // A Pro lesson: its name only, until its screens are built.
        label = nameOf(id);
        kids = [
          h(doc, 'h2', { class: 'lesson-title', text: nameOf(id) }),
          h(doc, 'div', { class: 'lesson-buttons' }, [button('lesson-leave', t('simple.lesson.leave'), leave, { 'data-help': 'simple.lesson.leave' })])
        ];
      } else if (!n) {
        // Carry on from step n, or Start again (help text BQ).
        label = t('lesson.card', { lesson: nameOf(id), n: l.offer, total: all });
        kids = [
          h(doc, 'div', { class: 'lesson-head' }, [h(doc, 'span', { class: 'lesson-step', text: label }), dotsOf(l.offer, all, false)]),
          h(doc, 'h2', { class: 'lesson-title', text: nameOf(id) }),
          h(doc, 'div', { class: 'lesson-buttons' }, [
            button('lesson-restart', t('lesson.restart'), function () { fresh(id); }, { 'data-help': 'lesson.restart', title: t('lesson.restart.help') }),
            button('primary lesson-resume', t('lesson.resume', { n: l.offer }), function () { carryOn(id, l.offer, M.progress.of(record, id).songId); }, { 'data-help': 'lesson.resume' })
          ])
        ];
      } else if (n > all) {
        // The done card: the skill learned, its guide topic, the next lesson.
        label = t('lesson.card.done', { lesson: nameOf(id) });
        var after = M.nextOf(id);
        kids = [
          h(doc, 'div', { class: 'lesson-head' }, [h(doc, 'span', { class: 'lesson-step', text: label }), dotsOf(n, all, true)]),
          h(doc, 'h2', { class: 'lesson-title', text: t('lesson.done.title', { style: nameOf(id) }) }),
          h(doc, 'p', { class: 'lesson-body', text: t('lesson.done.body') }),
          h(doc, 'p', { class: 'lesson-skill', text: t('lesson.done.skill', { skill: t(M.doneId(id)) }) }),
          readMore(doc, id, opts),
          h(doc, 'div', { class: 'lesson-buttons' }, [button('lesson-close', t('lesson.done.close'), leave)].concat(after ? [
            button('primary lesson-next', t('lesson.done.next', { lesson: nameOf(after) }), function () { open(after); })
          ] : []))
        ];
      } else {
        var w = M.words(id, n);
        var prog = cur && cur.began ? M.stepProgress(id, n, cur.began, state.song, cur.origin, cur.flags) : null;
        var can = cur && cur.began ? M.canDo(id, n, cur.began, state.song) : { ok: true };
        label = t('lesson.card', { lesson: nameOf(id), n: n, total: all });
        kids = [
          h(doc, 'div', { class: 'lesson-head' }, [h(doc, 'span', { class: 'lesson-step', text: label }), dotsOf(n, all, false)]),
          h(doc, 'h2', { class: 'lesson-title', text: t(w.title) }),
          h(doc, 'p', { class: 'lesson-body', text: stepText(id, n, 'body', state.song) })
        ];
        var count = countText(id, n, prog);
        if (count) {
          kids.push(h(doc, 'div', { class: 'lesson-progress' }, [
            h(doc, 'span', { class: 'lesson-count', text: count }),
            h(doc, 'span', { class: 'lesson-bar', 'aria-hidden': 'true' }, [h(doc, 'span', { class: 'lesson-fill', style: 'width: ' + Math.round(100 * prog.have / prog.need) + '%' })])
          ]));
        }
        if (!can.ok) kids.push(h(doc, 'p', { class: 'lesson-cannot', role: 'status', text: t('lesson.cannot', { what: t('lesson.cannot.' + can.what) }) }));
        kids.push(h(doc, 'p', { class: 'lesson-safe', text: t('lesson.safe') }));
        var last = M.steps(id)[n - 1].check.kind === 'saved';
        var lead = last ? [button('primary lesson-share', t('lesson.spectrum.share'), function () { store.set({ stage: 'share' }); })] : [];
        var restart = can.ok ? [] : [button('lesson-restart', t('lesson.restart'), function () { fresh(id); }, { 'data-help': 'lesson.restart', title: t('lesson.restart.help') })];
        kids.push(h(doc, 'div', { class: 'lesson-buttons' }, lead.concat(restart, [
          button('lesson-leave', t('simple.lesson.leave'), leave, { 'data-help': 'simple.lesson.leave' }),
          button('lesson-skip', t('simple.lesson.skip'), next, { 'data-help': 'simple.lesson.skip' })
        ])));
      }
      var fresh2 = h(doc, 'aside', { class: 'lesson-card', role: 'document', tabindex: '-1', 'aria-label': label, 'data-help': 'simple.lesson.card', 'data-lesson': id, 'data-step': String(n) }, kids);
      // Focus stays with the person: on the button they used (or on the card when the step moved
      // on, so its words are read), and a card that opens (the person asked for the lesson) takes the focus.
      var ae = doc.activeElement;
      var had = !!(card && ae && card.contains(ae));
      var hadClass = had && ae.className ? String(ae.className).split(/\s+/).filter(function (c) { return c !== 'button' && c !== 'primary'; })[0] : '';
      var moved = !!(card && (card.getAttribute('data-step') !== String(n) || card.getAttribute('data-lesson') !== id));
      var blank = !card;
      if (card && card.parentNode) card.parentNode.replaceChild(fresh2, card); else host.appendChild(fresh2);
      card = fresh2;
      place();
      if (blank || (had && moved)) fresh2.focus();
      else if (had) { var again = hadClass ? fresh2.querySelector('.' + hadClass) : null; if (again) again.focus(); else fresh2.focus(); }
    }

    // Playing and stopping, for step 1; the save signal, for the last step.
    var wasPlaying = false;
    var lastSig = '';
    function update(state, changed) {
      var l = lessonOf();
      if (!l) { close(); cur = null; return; }
      var n = l.step;
      if (changed && changed.indexOf('playing') !== -1 && cur) {
        if (state.playing) cur.flags.played = true;
        else if (wasPlaying && cur.flags.played) cur.flags.stopped = true;
      }
      if (changed && changed.indexOf('playing') !== -1) wasPlaying = state.playing;
      var p = null, can = true;
      if (cur && cur.began && n >= 1 && n <= M.total(l.id)) {
        cur.flags.saved = M.signals.spectrumSaved(state, cur.base);
        p = M.stepProgress(l.id, n, cur.began, state.song, cur.origin, cur.flags);
        if (p.done) { next(); return; }
        can = M.canDo(l.id, n, cur.began, state.song).ok;
      }
      // The card is drawn again only when the step, its count or what it can do moves.
      var sig = l.id + ':' + n + ':' + (l.offer || 0) + ':' + (p ? p.have : 0) + ':' + can + ':' + state.start;
      if (card && sig === lastSig) { place(); return; }
      lastSig = sig;
      draw();
    }

    return {
      ready: ready,
      // Opens a lesson by its id (Four-chord pop when none is given).
      open: function (id) { return open(id || M.list('simple')[0]); },
      leave: leave,
      skip: next,
      // Help > Lessons and the Start page's Lessons: the list.
      list: showList,
      // The lessons as rows with their kept progress, and a lesson's name: the phone's Lessons page draws them itself.
      rows: function () { return ready.then(function () { return M.rows(store.state.view, record); }); },
      nameOf: nameOf,
      // The kept record of every lesson's progress.
      record: function () { return record; },
      hint: function (state) {
        var l = state.lesson;
        if (!l || !l.step) return '';
        if (l.step > M.total(l.id)) return t('lesson.done.status');
        return stepText(l.id, l.step, 'status', state.song);
      },
      update: update
    };
  }

  // ---- the first-run tips: four short tips, one the first time each stage
  // is opened (UIX-008). Skipped or seen tips stay away until turned back on
  // from the Help menu.
  var TIPS = ['write', 'sounds', 'song', 'share'];

  // settings: { get(key) -> promise, set(key, value) } or null.
  function createTips(doc, store, host, settings) {
    var h = ui.h, t = ui.t;
    var seen = {};
    var enabled = true;
    var card = null;
    var loaded = false;

    function keep() { if (settings) settings.set('tips', { seen: seen, enabled: enabled }); }
    function close() { if (card && card.parentNode) card.parentNode.removeChild(card); card = null; }
    function show(stage) {
      close();
      var n = TIPS.indexOf(stage) + 1;
      // On a phone the tip is one line: its title, Next, and a menu with Skip tips.
      var skip = function () { enabled = false; close(); keep(); };
      var more = h(doc, 'button', { class: 'button tip-more', type: 'button', 'aria-label': t('touch.tip-more'), title: t('touch.tip-more'), 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'data-help': 'touch.more' }, [ui.icon(doc, 'more', 18)]);
      more.addEventListener('click', function () {
        ui.popover(more, {
          role: 'menu', label: t('touch.tip-more'), align: 'right', above: true, cls: 'menu-list more-list tip-menu',
          build: function (done) {
            return [h(doc, 'button', { class: 'menu-item', type: 'button', role: 'menuitem', on: { click: function () { done(false); skip(); } } }, [h(doc, 'span', { class: 'menu-label', text: t('hints.skip') })])];
          }
        });
      });
      card = h(doc, 'aside', { class: 'lesson-card tip-card', role: 'document', 'aria-label': t('hints.card', { n: n, title: t('tip.' + stage + '.title') }), 'data-help': 'hints.card', 'data-tip': stage }, [
        h(doc, 'div', { class: 'lesson-head' }, [h(doc, 'span', { class: 'lesson-step', text: t('hints.card', { n: n, title: t('tip.' + stage + '.title') }) })]),
        h(doc, 'p', { class: 'lesson-body', text: t('tip.' + stage + '.body') }),
        h(doc, 'div', { class: 'lesson-buttons' }, [
          h(doc, 'button', { class: 'button tip-skip', type: 'button', 'data-help': 'hints.skip', text: t('hints.skip'), on: { click: skip } }),
          h(doc, 'button', { class: 'button primary tip-next', type: 'button', 'data-help': 'hints.next', text: t('hints.next'), on: { click: function () { close(); } } })
        ]),
        more
      ]);
      seen[stage] = true;
      keep();
      host.appendChild(card);
    }
    function update(state) {
      if (!loaded) return;
      var stage = ui.simpleModel.stageFor(state.stage);
      if (card && card.getAttribute('data-tip') !== stage) close();
      if (!enabled || state.view !== 'simple' || state.start || state.lesson) { if (state.start || state.view !== 'simple' || state.lesson) close(); return; }
      if (TIPS.indexOf(stage) !== -1 && !seen[stage] && !card) show(stage);
    }
    var ready = settings ? settings.get('tips').then(function (v) {
      if (v) { seen = v.seen || {}; enabled = v.enabled !== false; }
    }, function () { /* no saved choice: tips start fresh */ }).then(function () { loaded = true; }) : Promise.resolve().then(function () { loaded = true; });
    return {
      ready: ready,
      update: update,
      // Help > Show tips while I work.
      turnOn: function () { seen = {}; enabled = true; keep(); close(); update(store.state, null); },
      isOn: function () { return enabled; }
    };
  }

  ui.createLesson = createLesson;
  ui.createTips = createTips;
})();
