// SPDX-License-Identifier: GPL-3.0-or-later
// The phone's extra pages (UIX-021; boards phone-287 to phone-301): Repeat inside a block, Key and time, Made for,
// Print score, New and open, Keep a backup file, Undo history, Show note names as, Rename and Pattern length, and the
// Help pages (Lessons, Glossary, Keys). Each is the way the phone reaches something the app already does; the work is
// the app's own (loop-places.js, the song's key and time, the Made for box, print.js, the history, pattern-ops.js,
// the help terms and the keys sheet).
//
// Each page: ui.phoneBodies[name](ctx) -> { up, title(), sub(), enter(), draw(host) }
//   ctx: { doc, store, redraw(), view(), menus(), page(name), toWrite(then), commands(), playFrom(row), isOpen(name) }
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var bodies = ui.phoneBodies = ui.phoneBodies || {};

  function big(doc, cls, text, help, run, off, primary, icon) {
    return ui.h(doc, 'button', { class: 'pp-big ' + cls + (primary ? ' primary' : ''), type: 'button', 'data-help': help, disabled: off ? '' : null, on: { click: run } },
      [icon ? ui.icon(doc, icon, 16) : null, ui.h(doc, 'span', { text: text })].filter(Boolean));
  }
  function seg(doc, label, list, now, pick, help) {
    var h = ui.h;
    return h(doc, 'div', { class: 'pp-segs', role: 'radiogroup', 'aria-label': label, 'data-help': help }, list.map(function (c) {
      return h(doc, 'button', { class: 'pp-seg' + (c.id === now ? ' chosen' : ''), type: 'button', role: 'radio', 'aria-checked': String(c.id === now), 'data-value': String(c.id), text: c.name, 'data-help': help,
        on: { click: function () { if (c.id !== now) pick(c.id); } } });
    }));
  }
  // A stepper: label above, minus, the value, plus.
  function stepper(doc, label, value, lo, hi, set, field, help) {
    var h = ui.h, t = ui.t;
    return h(doc, 'div', { class: 'pp-stepper', 'data-field': field }, [
      h(doc, 'span', { class: 'pp-stepper-label', text: label }),
      h(doc, 'span', { class: 'pp-stepper-row' }, [
        h(doc, 'button', { class: 'pp-big pp-step', type: 'button', 'aria-label': t('timebox.less', { name: label }), disabled: value <= lo ? '' : null, 'data-help': help, on: { click: function () { set(value - 1); } } }, [ui.icon(doc, 'minus', 18)]),
        h(doc, 'span', { class: 'pp-stepper-value', role: 'status', text: String(value) }),
        h(doc, 'button', { class: 'pp-big pp-step', type: 'button', 'aria-label': t('timebox.more', { name: label }), disabled: value >= hi ? '' : null, 'data-help': help, on: { click: function () { set(value + 1); } } }, [ui.icon(doc, 'plus', 18)])
      ])
    ]);
  }
  function card(doc, kids) { return ui.h(doc, 'section', { class: 'pp-card-box' }, kids); }

  // ---- Repeat inside a block (board phone-287): loop this block, some bars, or the chosen notes
  var loopScope = 'bars';
  bodies['loop-block'] = function (ctx) {
    var doc = ctx.doc, store = ctx.store, h = ui.h, t = ui.t, lp = ui.loopPlaces, m = ui.phoneMenuModel;
    function perBar() { var s = store.state.song; return (s.rowsPerBeat > 0 ? s.rowsPerBeat : 4) * (s.timeSignature ? s.timeSignature.beats : 4); }
    function rowsOfBlock() { var p = store.pattern(); return p ? p.rows : 0; }
    function bars() { return Math.max(1, Math.ceil(rowsOfBlock() / perBar())); }
    function chosenSpan() {
      var p = store.pattern(), parts = (p && p.parts) || {};
      var picks = ui.writeTools.chosen(store.state).map(function (c) { return (parts[c.part] || [])[c.index]; }).filter(Boolean);
      if (!picks.length) return null;
      return { from: Math.min.apply(null, picks.map(function (n) { return n.row; })), to: Math.max.apply(null, picks.map(function (n) { return n.row + n.length; })) - 1 };
    }
    // The loop between two rows of this block, as one undo step; either order of the two edges, as the loop allows.
    function loopRows(from, to) {
      var at = store.state.position;
      lp.apply(store, function (s) {
        var r = lp.startAt(s, at, from);
        if (r.ok) return lp.endAfter(s, at, to);
        var r2 = lp.endAfter(s, at, to);
        return r2.ok ? lp.startAt(s, at, from) : r;
      });
      ctx.redraw();
    }
    function loopBlock() {
      var b = lp.blockOf(store.state.song, store.state.position);
      if (!b) return;
      lp.apply(store, function (s) {
        var r = lp.startAt(s, b.start, 0);
        return r.ok ? lp.endAfter(s, b.start + b.count - 1, null) : r;
      });
      ctx.redraw();
    }
    return {
      up: 'from',
      title: function () { return t('menu.item.play.loop'); },
      sub: function () { return t('phone.loop.sub'); },
      draw: function (host) {
        var s = store.state, song = s.song;
        var per = perBar(), n = bars();
        var mk = lp.marks(song, s.position);
        var a = mk.start === null ? 1 : Math.min(n, m.barOf(mk.start, per));
        var z = mk.end === null ? n : Math.max(a, Math.min(n, m.barOf(mk.end, per)));
        var span = chosenSpan();
        var scopes = [{ id: 'block', name: t('phone.loop.block') }, { id: 'bars', name: t('phone.loop.bars') }, { id: 'notes', name: t('phone.loop.notes') }];
        host.appendChild(h(doc, 'h2', { class: 'pp-label', text: t('phone.loop.what') }));
        host.appendChild(seg(doc, t('phone.loop.what'), scopes, loopScope, function (id) {
          loopScope = id;
          if (id === 'block') loopBlock();
          else if (id === 'notes' && span) loopRows(span.from, span.to);
          else ctx.redraw();
        }, 'play.loop'));
        // The strip of the block's bars, with the loop shaded.
        var strip = h(doc, 'div', { class: 'pp-loop-strip', role: 'img', 'aria-label': lp.line(song, s.position, per) });
        for (var i = 1; i <= n; i++) strip.appendChild(h(doc, 'span', { class: 'pp-loop-bar' + (i >= a && i <= z ? ' in' : ''), text: t('phone.loop.bar', { n: i }) }));
        host.appendChild(strip);
        host.appendChild(h(doc, 'div', { class: 'pp-two' }, [
          stepper(doc, t('phone.loop.start'), a, 1, n, function (v) { loopRows(m.barRows(v, per), m.barRows(Math.max(v, z) + 1, per) - 1); }, 'start', 'play.loop'),
          stepper(doc, t('phone.loop.end'), z, 1, n, function (v) { loopRows(m.barRows(Math.min(a, v), per), m.barRows(v + 1, per) - 1); }, 'end', 'play.loop')
        ]));
        host.appendChild(h(doc, 'div', { class: 'pp-big-row' }, [
          big(doc, 'pp-loop-play', t('phone.loop.play'), 'play.loop', function () {
            store.set({ loop: true });
            var st = lp.marks(store.state.song, store.state.position).start;
            ctx.playFrom(st === null ? 0 : st);
          }, false, true, 'play'),
          h(doc, 'span', { class: 'pp-note pp-loop-on', 'data-on': String(!!s.loop), text: t(s.loop ? 'phone.loop.on' : 'phone.loop.off') })
        ]));
        host.appendChild(h(doc, 'p', { class: 'pp-note', text: lp.line(song, s.position, per) }));
        host.appendChild(h(doc, 'p', { class: 'pp-note', text: t('phone.loop.note') }));
      }
    };
  };

  // ---- Key and time (board phone-288): the mood chooser of The mood page, and in Pro the time card
  bodies['key-time'] = function (ctx) {
    var doc = ctx.doc, store = ctx.store, t = ui.t, h = ui.h;
    var mood = ui.phoneBodies['chords-mood'] ? ui.phoneBodies['chords-mood'](ctx) : null;
    return {
      up: 'from',
      title: function () { return t('menu.item.song.key').replace(/…$/, ''); },
      sub: function () { return t('phone.keytime.sub'); },
      draw: function (host) {
        if (mood) mood.draw(host);
        if (ctx.view() !== 'pro') { host.appendChild(h(doc, 'p', { class: 'pp-note', text: t('phone.keytime.note') })); return; }
        var s = store.state.song;
        var ts = s.timeSignature || { beats: 4, unit: 4 };
        var per = s.rowsPerBeat > 0 ? s.rowsPerBeat : 4;
        host.appendChild(card(doc, [
          h(doc, 'h2', { class: 'pp-label', text: t('phone.keytime.time') }),
          stepper(doc, t('timebox.beats'), ts.beats, 1, 32, function (v) { store.edit(function (x) { x.timeSignature = { beats: v, unit: ts.unit }; return true; }); }, 'beats', 'simple.key'),
          h(doc, 'span', { class: 'pp-stepper-label', text: t('timebox.unit') }),
          seg(doc, t('timebox.unit'), [2, 4, 8].map(function (u) { return { id: u, name: String(u) }; }), ts.unit, function (u) { store.edit(function (x) { x.timeSignature = { beats: ts.beats, unit: u }; return true; }); }, 'simple.key'),
          stepper(doc, t('timebox.rows-per-beat'), per, 1, 64, function (v) { store.edit(function (x) { x.rowsPerBeat = v; return true; }); }, 'rows-per-beat', 'simple.key')
        ]));
      }
    };
  };

  // ---- Made for (board phone-289): the Made for box, in the page
  bodies['made-for'] = function (ctx) {
    var doc = ctx.doc, store = ctx.store, t = ui.t;
    return {
      up: 'from',
      title: function () { return t('song.machine'); },
      sub: function () { return t('phone.madefor.sub'); },
      enter: function () { App.load('menus'); },
      draw: function (host) {
        if (!ui.menuDialogs || !ui.menuDialogs.madeForBox) { App.load('menus').then(function () { ctx.redraw(); }); return; }
        host.appendChild(ui.menuDialogs.madeForBox(doc, store));
        host.appendChild(ui.h(doc, 'p', { class: 'pp-note', text: t('phone.madefor.note') }));
      }
    };
  };

  // ---- Print score (board phone-290)
  bodies['print-score'] = function (ctx) {
    var doc = ctx.doc, store = ctx.store, h = ui.h, t = ui.t;
    return {
      up: 'from',
      title: function () { return t('menu.item.file.print').replace(/…$/, '...'); },
      sub: function () { return t('phone.print.sub'); },
      enter: function () { App.load('notation').then(function () { ctx.redraw(); }, function () { /* the page says there is nothing to print */ }); },
      draw: function (host) {
        var ready = !!ui.printModel;
        var any = ready ? ui.printModel.songHasNotes(store.state.song) : false;
        host.appendChild(card(doc, [
          h(doc, 'p', { class: 'pp-print-state', role: 'status', 'data-ready': String(ready && any),
            text: !ready ? t('phone.print.loading') : any ? t('phone.print.ready', { name: store.state.song.title || t('song') }) : t('phone.print.nothing') }),
          h(doc, 'p', { class: 'pp-note', text: t('phone.print.note') })
        ]));
        host.appendChild(h(doc, 'div', { class: 'pp-big-row' }, [
          big(doc, 'pp-print-go', t('phone.print.go'), 'file.print', function () { var c = ctx.commands(); ctx.toWrite(function () { if (c && c.print) c.print(); }); }, !(ready && any), true, 'file'),
          big(doc, 'pp-print-cancel', t('phone.cancel'), 'file.print', function () { ctx.up(); })
        ]));
      }
    };
  };

  // ---- New song, Open and Open recent (board phone-291)
  var recentSongs = null, recentFiles = null;
  bodies['file-open'] = function (ctx) {
    var doc = ctx.doc, h = ui.h, t = ui.t;
    function load() {
      var c = ctx.commands();
      if (!c) return;
      Promise.all([c.recentFiles ? Promise.resolve(c.recentFiles()).then(null, function () { return []; }) : [], c.recent ? Promise.resolve(c.recent()).then(null, function () { return []; }) : []]).then(function (got) {
        recentFiles = got[0] || []; recentSongs = got[1] || [];
        if (ctx.isOpen('file-open')) ctx.redraw();
      });
    }
    return {
      up: 'from',
      title: function () { return t('phone.fileopen.title'); },
      sub: function () { return t('phone.fileopen.sub'); },
      enter: function () { recentSongs = null; recentFiles = null; load(); },
      draw: function (host) {
        var c = ctx.commands();
        var left = h(doc, 'div', { class: 'pp-card-box' }, [
          big(doc, 'pp-new', t('menu.item.file.new'), 'file.new', function () { ctx.toWrite(function () { if (c && c.newSong) c.newSong(); }); }, false, false, 'plus'),
          big(doc, 'pp-open', t('menu.item.file.open').replace(/…$/, '...'), 'file.open', function () { ctx.toWrite(function () { if (c && c.open) c.open(); }); }, false, false, 'folder'),
          h(doc, 'p', { class: 'pp-note', text: t('phone.fileopen.note') })
        ]);
        var list = h(doc, 'div', { class: 'pp-menu-grid pp-recent' });
        if (recentSongs && !recentSongs.length && !(recentFiles && recentFiles.length)) list.appendChild(h(doc, 'p', { class: 'pp-note', text: t('recent.none') }));
        (recentFiles || []).forEach(function (f) {
          list.appendChild(ui.phoneMenuRow(doc, { id: 'recent-file', icon: 'file', title: f.name, sub: ui.fileTypeName(f.name) + ' · ' + ui.timeAgo(f.time, Date.now()), help: 'file.recent',
            run: function () { ctx.toWrite(function () { c.openRecentFile(f.id); }); } }));
        });
        (recentSongs || []).forEach(function (song) {
          list.appendChild(ui.phoneMenuRow(doc, { id: 'recent-song', icon: 'clock', title: song.title || t('song'), sub: ui.timeAgo(song.time, Date.now()), help: 'file.recent',
            run: function () { ctx.toWrite(function () { c.openRecent(song.songId); }); } }));
        });
        host.appendChild(h(doc, 'div', { class: 'pp-two pp-fileopen' }, [left, h(doc, 'section', { class: 'pp-card-box' }, [h(doc, 'h2', { class: 'pp-label', text: t('phone.fileopen.recent') }), list])]));
      }
    };
  };

  // ---- Keep a backup file (board phone-292)
  bodies['file-backup'] = function (ctx) {
    var doc = ctx.doc, store = ctx.store, h = ui.h, t = ui.t;
    return {
      up: 'from',
      title: function () { return t('menu.item.file.backup').replace(/…$/, '...'); },
      sub: function () { return t('phone.backup.sub'); },
      draw: function (host) {
        var c = ctx.commands();
        var can = !!(c && c.backup) && store.state.keeping === 'not-kept';
        host.appendChild(h(doc, 'div', { class: 'pp-two' }, [
          h(doc, 'section', { class: 'pp-card-box' }, [
            h(doc, 'h2', { class: 'pp-label', text: t('phone.backup.head') }),
            h(doc, 'p', { class: 'pp-note', text: t('phone.backup.body') }),
            big(doc, 'pp-backup-go', t('phone.backup.go'), 'file.backup', function () { ctx.toWrite(function () { c.backup(); }); }, !can, true, 'download')
          ]),
          h(doc, 'section', { class: 'pp-card-box' }, [
            h(doc, 'h2', { class: 'pp-label', text: t('phone.backup.also') }),
            h(doc, 'p', { class: 'pp-note', text: t('phone.backup.earlier.note') }),
            big(doc, 'pp-backup-earlier', t('menu.item.file.earlier').replace(/…$/, '...'), 'file.earlier', function () { ctx.page('share-earlier'); }, false, false, 'copy')
          ])
        ]));
        if (!can) host.appendChild(h(doc, 'p', { class: 'pp-note', text: t('phone.backup.kept') }));
      }
    };
  };

  // ---- Undo history (board phone-293): every step, tap one to go back
  var mountedHistory = null;
  bodies['undo-history'] = function (ctx) {
    var doc = ctx.doc, store = ctx.store, h = ui.h, t = ui.t;
    return {
      up: 'from',
      title: function () { return t('history.panel'); },
      sub: function () { return t('phone.history.sub'); },
      enter: function () { App.load('palette').then(function () { ctx.redraw(); }); },
      draw: function (host) {
        if (mountedHistory) { mountedHistory.stop(); mountedHistory = null; }
        if (!ui.mountHistory) return;
        var inner = h(doc, 'div', { class: 'pp-history history-dialog' });
        host.appendChild(inner);
        mountedHistory = ui.mountHistory(inner, store);
        // The panel's own head (title and a clear button) is the page's header here.
        var head = inner.querySelector('.panel-head');
        if (head) head.hidden = true;
        host.appendChild(big(doc, 'pp-history-clear danger', t('history.clear'), 'history.options', function () { store.clearHistory(); }, false, false, 'trash'));
      }
    };
  };

  // ---- Show note names as, and Numbers in (board phone-299)
  bodies['note-names'] = function (ctx) {
    var doc = ctx.doc, store = ctx.store, h = ui.h, t = ui.t, model = ui.menuModel;
    function group(id, key, set) {
      var now = store.state[key];
      return h(doc, 'section', { class: 'pp-card-box' }, [
        h(doc, 'h2', { class: 'pp-label', text: t('menu.item.' + id) }),
        seg(doc, t('menu.item.' + id), model.CHOICES[id].map(function (c) { return { id: c[0], name: t(c[1]) }; }), now, function (v) { set(v); }, 'menu.view')
      ]);
    }
    return {
      up: 'from',
      title: function () { return t('menu.item.view.note-names'); },
      sub: function () { return t('phone.notenames.sub'); },
      draw: function (host) {
        host.appendChild(h(doc, 'div', { class: 'pp-two' }, [
          group('view.note-names', 'noteNames', function (v) { store.set({ noteNames: v }); }),
          group('view.radix', 'radix', function (v) { store.set({ radix: v }); })
        ]));
        host.appendChild(h(doc, 'p', { class: 'pp-note', text: t('phone.notenames.note') }));
      }
    };
  };

  // ---- Rename the pattern and its length (boards phone-300 and phone-301)
  bodies['pattern-rename'] = function (ctx) {
    var doc = ctx.doc, store = ctx.store, h = ui.h, t = ui.t;
    return {
      up: 'from',
      title: function () { return t('menu.item.pattern.rename').replace(/…$/, '...'); },
      sub: function () { return t('phone.patname.sub'); },
      draw: function (host) {
        var p = store.pattern();
        var field = h(doc, 'input', { class: 'field pp-name-field', type: 'text', maxlength: '40', 'aria-label': t('menu.item.pattern.rename'), 'data-help': 'pattern.rename' });
        field.value = (p && p.name) || '';
        function save() {
          var name = field.value;
          store.edit(function (s) { return ui.patternOps.rename(s, store.state.position, name); }, { patterns: [store.patternIndex()] });
          ctx.up();
        }
        field.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); save(); } });
        host.appendChild(card(doc, [h(doc, 'span', { class: 'pp-stepper-label', text: t('phone.patname.label') }), field,
          h(doc, 'div', { class: 'pp-big-row' }, [big(doc, 'pp-name-save', t('phone.patname.save'), 'pattern.rename', save, false, true, 'tick'), big(doc, 'pp-name-cancel', t('phone.cancel'), 'pattern.rename', function () { ctx.up(); })])]));
        host.appendChild(h(doc, 'p', { class: 'pp-note', text: t('phone.patname.note') }));
      }
    };
  };
  bodies['pattern-length'] = function (ctx) {
    var doc = ctx.doc, store = ctx.store, h = ui.h, t = ui.t, ops = ui.patternOps;
    return {
      up: 'from',
      title: function () { return t('menu.item.pattern.length').replace(/…$/, '...'); },
      sub: function () { return t('phone.patlen.sub'); },
      draw: function (host) {
        var p = store.pattern();
        var ok = !!p && ops.resizable(p);
        function setLen(n) {
          if (!(n >= 1 && n <= ops.MOST_ROWS)) { store.set({ notice: t('menu.too-long', { n: ops.MOST_ROWS }) }); return; }
          store.edit(function (s) { return ops.setLength(s, store.state.position, n); }, { patterns: [store.patternIndex()] });
        }
        var rows = p ? p.rows : 0;
        host.appendChild(card(doc, [
          stepper(doc, t('phone.patlen.label'), rows, 1, ops.MOST_ROWS, function (v) { if (ok) setLen(v); }, 'rows', 'pattern.length'),
          h(doc, 'div', { class: 'pp-big-row' }, [
            big(doc, 'pp-len-double', t('menu.item.pattern.double'), 'pattern.double', function () { store.edit(function (s) { return ops.double(s, store.state.position); }, { patterns: [store.patternIndex()] }); }, !ok || rows * 2 > ops.MOST_ROWS, false, 'plus'),
            big(doc, 'pp-len-halve', t('menu.item.pattern.halve'), 'pattern.halve', function () { var run = ctx.menus(); if (run) run.run('pattern.halve'); }, !ok || rows < 2, false, 'minus')
          ])
        ]));
        host.appendChild(h(doc, 'p', { class: 'pp-note', text: t(ok ? 'phone.patlen.note' : 'menu.not-for-parts', { n: ops.MOST_ROWS }) }));
      }
    };
  };

  // ---- Help: Lessons, Glossary and Keys (boards phone-296 to phone-298)
  var lessonRows = null;
  bodies['help-lessons'] = function (ctx) {
    var doc = ctx.doc, h = ui.h, t = ui.t;
    function load() {
      var c = ctx.commands();
      if (!c || !c.lessonApi) return;
      c.lessonApi().then(function (api) { return api.rows().then(function (rows) { lessonRows = { api: api, rows: rows }; if (ctx.isOpen('help-lessons')) ctx.redraw(); }); }, function () { /* empty */ });
    }
    return {
      up: 'from',
      title: function () { return t('lessons.title'); },
      sub: function () { return t('phone.lessons.sub'); },
      enter: function () { lessonRows = null; load(); },
      draw: function (host) {
        var menus = ctx.menus();
        var grid = h(doc, 'div', { class: 'pp-menu-grid pp-lessons' });
        if (!lessonRows) grid.appendChild(h(doc, 'p', { class: 'pp-note', text: t('phone.find.loading') }));
        else lessonRows.rows.forEach(function (r) {
          var marks = [];
          if (r.first) marks.push(t('lessons.first'));
          if (r.state === 'part-way') marks.push(t('lessons.part-way', { n: r.step, total: r.total }));
          if (r.done) marks.push(t('lessons.done'));
          grid.appendChild(ui.phoneMenuRow(doc, { id: r.id, icon: r.done ? 'tick' : 'help', title: lessonRows.api.nameOf(r.id), sub: marks.join(' · '), help: 'help.lessons', on: r.first,
            run: function () { var api = lessonRows.api; ctx.toWrite(function () { api.open(r.id); }); } }));
        });
        var more = h(doc, 'div', { class: 'pp-menu-grid pp-lessons-more' }, [
          ['help.tips', 'star', function () { ctx.toWrite(function () { if (menus) menus.run('help.tips'); }); }],
          ['help.lesson', 'eye', function () { ctx.page('set-look'); }, 'phone.lessons.way'],
          ['help.keys', 'keyboard', function () { ctx.page('help-keys'); }],
          ['help.glossary', 'help', function () { ctx.page('help-glossary'); }]
        ].map(function (x) {
          return ui.phoneMenuRow(doc, { id: x[0], icon: x[1], title: x[3] ? t(x[3]) : t('menu.item.' + x[0]), sub: ui.hasString('phone.menu.sub.' + x[0]) ? t('phone.menu.sub.' + x[0]) : '', help: 'help.lessons', run: x[2] });
        }));
        host.appendChild(h(doc, 'div', { class: 'pp-two pp-lessons-page' }, [grid, more]));
      }
    };
  };
  bodies['help-glossary'] = function (ctx) {
    var doc = ctx.doc, h = ui.h, t = ui.t;
    var name = App.identity ? App.identity.name : '{app}';
    function words(s) { return String(s || '').split('{app}').join(name); }
    return {
      up: 'from',
      title: function () { return t('menu.item.help.glossary'); },
      sub: function () { return t('phone.glossary.sub'); },
      enter: function () { App.load('help').then(function () { ctx.redraw(); }); },
      draw: function (host) {
        var terms = (ui.help && ui.help.TERMS) || [];
        if (!terms.length) { host.appendChild(h(doc, 'p', { class: 'pp-note', text: t('phone.find.loading') })); return; }
        terms.forEach(function (g) {
          host.appendChild(h(doc, 'section', { class: 'pp-card-box pp-term' }, [h(doc, 'h2', { class: 'pp-label', text: g.term }), h(doc, 'p', { class: 'pp-note', text: words(g.plain) + (g.more ? ' ' + words(g.more) : '') })]));
        });
      }
    };
  };
  var everyKey = false;
  bodies['help-keys'] = function (ctx) {
    var doc = ctx.doc, h = ui.h, t = ui.t;
    return {
      up: 'from',
      title: function () { return t('menu.item.help.keys'); },
      sub: function () { return t('phone.keys.sub'); },
      enter: function () { App.load('menus').then(function () { ctx.redraw(); }); },
      draw: function (host) {
        var sheet = ui.keysSheet;
        if (!sheet) return;
        var here = sheet.onScreen(doc);
        // The page covers the views, so none is on screen: the view the keys go to is the part's own (the roll, or the grid in Pro).
        if (!here.length) here = [ctx.view() === 'pro' ? 'tracker' : (ctx.store.state.part === 'drums' ? 'drum-grid' : 'simple-roll')];
        var names = here.concat(everyKey ? sheet.ORDER.filter(function (n) { return here.indexOf(n) === -1; }) : []);
        sheet.sections(doc, names).forEach(function (el) { host.appendChild(el); });
        host.appendChild(h(doc, 'div', { class: 'pp-big-row pp-big-row-left' }, [h(doc, 'button', { class: 'pp-big keys-every', type: 'button', 'aria-pressed': String(everyKey), text: t('help.keys.every'),
          on: { click: function () { everyKey = !everyKey; ctx.redraw(); } } })]));
      }
    };
  };
})();
