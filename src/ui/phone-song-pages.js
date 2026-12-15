// SPDX-License-Identifier: GPL-3.0-or-later
// The phone's Movements and Song pages (UIX-021; boards phone-252, phone-253 and phone-255 to phone-258):
// Add movement, the Pro tools' way in, Blocks and parts, Songs in this project, Check my song and A page for
// each part. The hubs (boards phone-251 and phone-254) are the list pages. Every action is one the app already
// has (the part's movements in roll.js, ui.songModel, ui.songsModel, ui.fixes, ui.partPageModel); these pages
// are the phone's way to them. Built by phone-pages.js, which gives each page its header with the mini-player.
//
// Each page: ui.phoneBodies[name](ctx) -> { up, title(), sub(), enter(), draw(host) }
//   ctx: { doc, store, open(name), redraw(), stage(name), toWrite(then), partPage(part), transport, isOpen(name) }
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var bodies = ui.phoneBodies = ui.phoneBodies || {};

  function core() { return App.core; }
  function parts() { return ui.writeParts || {}; }
  function big(doc, cls, text, help, run, off, primary, icon) {
    return ui.h(doc, 'button', { class: 'pp-big ' + cls + (primary ? ' primary' : ''), type: 'button', 'data-help': help, disabled: off ? '' : null, on: { click: run } },
      [icon ? ui.icon(doc, icon, 16) : null, ui.h(doc, 'span', { text: text })].filter(Boolean));
  }

  // ---- Movements: the part's, or the chosen note's, in words (the list page's lines)
  var ORDER = Object.freeze(['vibrato', 'slideIn', 'fadeOut', 'echo']);
  var NAME = { vibrato: 'phone.moves.vibrato', slideIn: 'phone.moves.slide', fadeOut: 'phone.moves.fade', echo: 'phone.moves.echo' };
  function moveWords(store, whole) {
    var mv = parts().moves;
    var part = store.state.part;
    if (!mv || part === 'drums') return [];
    var notes = mv.notesOf(part, whole);
    return ORDER.filter(function (k) { return notes.length && ui.partPageModel.countOn(notes, k) > 0; }).map(function (k) { return ui.t(NAME[k]); });
  }
  ui.phoneMoves = {
    next: null,
    partLine: function (store) {
      var words = moveWords(store, true);
      return ui.t('phone.item.movements.part.sub', { part: ui.t('part.' + store.state.part), moves: words.length ? words.join(', ') : ui.t('phone.moves.none') });
    },
    noteLine: function (store) {
      var mv = parts().moves;
      var part = store.state.part;
      if (!mv || !mv.chosen(part)) return ui.t('phone.item.movements.note.sub');
      var notes = mv.notesOf(part, false);
      var words = moveWords(store, false);
      return ui.t('phone.item.movements.note.sub.chosen', { note: ui.rollModel.noteName(notes[0].note, store.state.song.key), moves: words.length ? words.join(', ') : ui.t('phone.moves.none') });
    }
  };

  // ---- Add movement (board phone-252): the whole part or the chosen note; Hear it, then keep it
  var scope = 'part';
  bodies['moves-add'] = function (ctx) {
    var doc = ctx.doc, store = ctx.store, h = ui.h, t = ui.t;
    var DESC = { vibrato: 'phone.moves.vibrato.sub', slideIn: 'phone.moves.slide.sub', fadeOut: 'phone.moves.fade.sub', echo: 'phone.moves.echo.sub' };
    return {
      up: 'edge',
      title: function () { return t('phone.moves.add.title'); },
      sub: function () { return t('phone.moves.add.sub'); },
      enter: function () { scope = ui.phoneMoves.next || 'part'; ui.phoneMoves.next = null; },
      draw: function (host) {
        var mv = parts().moves;
        var part = store.state.part;
        var partName = t('part.' + part);
        if (!mv || part === 'drums') { host.appendChild(h(doc, 'p', { class: 'pp-note', text: t('phone.moves.drums') })); return; }
        var anyChosen = mv.chosen(part) > 0;
        if (scope === 'note' && !anyChosen) scope = 'part';
        var whole = scope === 'part';
        var note = anyChosen ? ui.rollModel.noteName(mv.notesOf(part, false)[0].note, store.state.song.key) : '';
        host.appendChild(h(doc, 'div', { class: 'pp-scope', role: 'tablist' }, [
          h(doc, 'button', { class: 'pp-scope-tab', type: 'button', role: 'tab', 'data-scope': 'part', 'aria-selected': String(whole), 'data-help': 'partpage.moves',
            text: t('phone.moves.scope.part', { part: partName }), on: { click: function () { scope = 'part'; ctx.redraw(); } } }),
          h(doc, 'button', { class: 'pp-scope-tab', type: 'button', role: 'tab', 'data-scope': 'note', 'aria-selected': String(!whole), 'aria-disabled': String(!anyChosen), 'data-help': 'partpage.moves',
            text: anyChosen ? t('phone.moves.scope.note', { note: note }) : t('phone.moves.scope.none'), on: { click: function () { if (anyChosen) { scope = 'note'; ctx.redraw(); } } } })
        ]));
        var notes = mv.notesOf(part, whole);
        var grid = h(doc, 'div', { class: 'pp-moves' });
        ORDER.forEach(function (key) {
          var on = notes.length > 0 && ui.partPageModel.countOn(notes, key) > 0;
          grid.appendChild(h(doc, 'div', { class: 'pp-move' + (on ? ' on' : ''), 'data-move': key }, [
            h(doc, 'span', { class: 'pp-item-words' }, [h(doc, 'span', { class: 'pp-item-title', text: t(NAME[key]) }), h(doc, 'span', { class: 'pp-item-sub', text: t(DESC[key]) })]),
            h(doc, 'button', { class: 'pp-beat-hear pp-move-hear', type: 'button', 'data-help': 'partpage.moves', 'aria-label': t('phone.moves.hear.label', { move: t(NAME[key]) }), disabled: notes.length ? null : '',
              on: { click: function () { mv.hear(part); } } }, [ui.icon(doc, 'play', 14), h(doc, 'span', { text: t('phone.beats.hear') })]),
            h(doc, 'button', { class: 'pp-move-switch', type: 'button', 'data-help': 'partpage.moves', 'aria-pressed': String(on), disabled: notes.length ? null : '',
              'aria-label': t(on ? 'phone.moves.on.label' : 'phone.moves.off.label', { move: t(NAME[key]) }),
              on: { click: function () { mv.toggle(part, key, whole); ctx.redraw(); } } }, [h(doc, 'span', { text: t(on ? 'phone.moves.on' : 'phone.moves.off') })])
          ]));
        });
        host.appendChild(grid);
        var names = moveWords(store, true);
        host.appendChild(h(doc, 'p', { class: 'pp-note', text: names.length ? t('phone.moves.are-on', { moves: names.join(', '), part: partName }) : t('phone.moves.how') }));
        if (!notes.length) host.appendChild(h(doc, 'p', { class: 'pp-note', text: t('phone.moves.no-notes', { part: partName }) }));
      }
    };
  };

  // ---- Movements for Pro (board phone-253): each tool opens its own page
  bodies['moves-more'] = function (ctx) {
    var doc = ctx.doc, h = ui.h, t = ui.t;
    var ITEMS = [
      ['lanes', 'wave', function () { ctx.stage('sounds'); }],
      ['editor', 'wave', function () { ctx.stage('sounds'); }],
      ['arpeggio', 'line', function () { ctx.stage(ui.phoneNav && ctx.view() === 'pro' ? 'chords' : 'sounds'); }],
      ['ornaments', 'file', function () { ctx.stage('sounds'); }],
      ['codes', 'grid', function () { ctx.toWrite(); }],
      ['vibrato', 'wave', function () { ctx.open('moves-add'); }]
    ];
    return {
      up: 'edge',
      title: function () { return t('phone.edge.movements'); },
      sub: function () { return t('phone.moves.more.sub'); },
      draw: function (host) {
        var grid = h(doc, 'div', { class: 'pp-style-grid' });
        ITEMS.forEach(function (it) {
          grid.appendChild(h(doc, 'button', { class: 'pp-item', type: 'button', 'data-item': it[0], 'data-help': 'phone.item', on: { click: it[2] } }, [
            h(doc, 'span', { class: 'pp-item-icon', 'aria-hidden': 'true' }, [ui.icon(doc, it[1], 18)]),
            h(doc, 'span', { class: 'pp-item-words' }, [h(doc, 'span', { class: 'pp-item-title', text: t('phone.moves.more.' + it[0]) }), h(doc, 'span', { class: 'pp-item-sub', text: t('phone.moves.more.' + it[0] + '.sub') })]),
            h(doc, 'span', { class: 'pp-item-go', 'aria-hidden': 'true' }, [ui.icon(doc, 'right', 14)])
          ]));
        });
        host.appendChild(grid);
      }
    };
  };

  // ---- Blocks and parts (board phone-255): the whole song in seconds
  var PARTS = ['tune', 'chords', 'bass', 'drums'];
  var PART_CLASS = { tune: 'var(--part-tune, #4a9eff)', chords: 'var(--part-chords, #7fd4bd)', bass: 'var(--part-bass, #f5a742)', drums: 'var(--part-drums, #c58af9)' };
  function plays(song, b, part) {
    var p = song.patterns[b.pattern];
    if (part === 'chords') return !!(p && p.chords && p.chords.some(function (c) { return !!c; })) || ui.songModel.partPlays(song, b.pattern, 'chords');
    return ui.songModel.partPlays(song, b.pattern, part);
  }
  bodies['song-blocks'] = function (ctx) {
    var doc = ctx.doc, store = ctx.store, h = ui.h, t = ui.t, sm = ui.songModel;
    var drag = null;
    function song() { return store.state.song; }
    function choose(index) { var b = sm.blocks(song())[index]; if (b) store.set({ position: b.start, row: 0, note: null }); }
    function addBlock() {
      var at = -1;
      store.edit(function (s) { at = sm.add(s); return at >= 0; });
      if (at >= 0) choose(at);
      else store.set({ notice: t('phone.blocks.full') });
    }
    function moveBlock(from, to) {
      var before = sm.blocks(song());
      var picked = before[sm.blockAt(song(), store.state.position)];
      var moved = store.edit(function (s) { return sm.move(s, from, to); });
      if (!moved || !picked) return;
      var after = before.slice();
      after.splice(to, 0, after.splice(from, 1)[0]);
      var start = 0;
      for (var i = 0; i < after.length && after[i] !== picked; i++) start += after[i].count;
      store.set({ position: start, row: 0, note: null });
    }
    return {
      up: 'edge',
      title: function () { return t('phone.item.song.blocks'); },
      sub: function () {
        var s = song();
        var list = sm.blocks(s);
        var bars = 0;
        list.forEach(function (b) { bars += ui.rollModel.bars(s, b.pattern) * b.count; });
        return t('phone.blocks.sub', { n: list.length, time: sm.clock(core().songTimes(s).seconds || 0), bars: bars });
      },
      draw: function (host) {
        var s = song();
        var list = sm.blocks(s);
        var w = core().songTimes(s);
        var here = sm.blockAt(s, store.state.position);
        var grid = h(doc, 'div', { class: 'pp-blocks', style: '--blocks: ' + list.length });
        grid.appendChild(h(doc, 'span', { class: 'pp-blocks-label', text: t('phone.blocks.tap') }));
        list.forEach(function (b, i) {
          var secs = w.blocks[b.start] ? w.blocks[b.start].length : 0;
          grid.appendChild(h(doc, 'button', { class: 'pp-block-head' + (i === here ? ' chosen' : ''), type: 'button', 'data-block': String(i), 'data-help': 'simple.block', 'aria-pressed': String(i === here),
            on: {
              click: function () { choose(i); },
              pointerdown: function () { drag = i; },
              pointerup: function (e) {
                var from = drag; drag = null;
                if (from === null || !doc.elementFromPoint) return;
                var el = doc.elementFromPoint(e.clientX, e.clientY);
                var head = el && el.closest ? el.closest('.pp-block-head') : null;
                var to = head ? Number(head.getAttribute('data-block')) : from;
                if (to !== from) { e.preventDefault(); moveBlock(from, to); }
              },
              pointercancel: function () { drag = null; }
            } }, [
            h(doc, 'b', { text: sm.blockName(s, b) }),
            h(doc, 'span', { text: sm.playsWords(b.count).toLowerCase() + ' · ' + sm.clock(secs) })
          ]));
        });
        PARTS.forEach(function (part) {
          grid.appendChild(h(doc, 'span', { class: 'pp-blocks-label pp-part-label', style: 'color: ' + PART_CLASS[part], text: t('part.' + part) }));
          list.forEach(function (b, i) {
            grid.appendChild(h(doc, 'span', { class: 'pp-block-cell' + (plays(s, b, part) ? ' on' : ''), 'data-part': part, 'data-block': String(i), style: '--part: ' + PART_CLASS[part] }));
          });
        });
        host.appendChild(h(doc, 'div', { class: 'pp-blocks-scroll' }, [grid]));
        host.appendChild(h(doc, 'div', { class: 'pp-big-row' }, [
          big(doc, 'pp-block-add-part', t('phone.blocks.part'), 'simple.block', function () { ctx.open('song-parts'); }, false, false, 'plus'),
          big(doc, 'pp-block-add', t('phone.blocks.block'), 'simple.add-block', addBlock, false, true, 'plus'),
          big(doc, 'pp-block-check', t('phone.item.song.check'), 'simple.check', function () { ctx.open('song-check'); }, false, false, 'tick'),
          h(doc, 'span', { class: 'pp-item-sub', text: t('phone.blocks.drag') })
        ]));
      }
    };
  };

  // ---- Songs in this project (board phone-256)
  bodies['song-songs'] = function (ctx) {
    var doc = ctx.doc, store = ctx.store, h = ui.h, t = ui.t, model = ui.songsModel;
    var chosen = [];
    var several = false;
    var menu = null;
    function song() { return store.state.song; }
    function openIx() { var n = store.state.songOpen | 0; return n >= 0 && n < model.count(song()) ? n : 0; }
    function apply(make) {
      var result = null;
      var before = openIx();
      var did = store.edit(function (s) {
        result = make(s, before);
        if (result && result.changed) store.state.songOpen = result.open;
        return !!(result && result.changed);
      });
      if (!did) { if (result && result.full) store.set({ notice: t('songs.full', { n: model.MOST }) }); else if (result && result.last) store.set({ notice: t('songs.last') }); return result; }
      if (result.chosen) chosen = result.chosen.slice();
      ctx.redraw();
      return result;
    }
    function openSong(i) {
      if (i < 0 || i >= model.count(song())) return;
      var now = openIx();
      if (i !== now) {
        if (store.state.playing && ctx.transport && ctx.transport.stop) ctx.transport.stop();
        store.edit(function (s) { model.open(s, now, i); store.state.songOpen = i; return true; });
        store.set({ position: 0, row: 0, note: null, selection: [], anchor: null });
      }
      chosen = [i];
      ctx.redraw();
    }
    function playFrom(i) {
      if (!ctx.transport || !ctx.transport.playTrial) return;
      ctx.transport.playTrial(core().subsongOf(model.canonical(song(), openIx()), i));
    }
    function shareAll() {
      var check = model.setCheck(song());
      if (!check.ok) { store.set({ notice: t(check.id) }); return; }
      var whole = model.canonical(song(), openIx());
      var n = model.count(whole);
      store.set({ notice: t('songs.set-busy') });
      App.load('export').then(function () {
        var r = App.formats.buildProjectSet(whole, { target: whole.target.machine });
        if (!r.ok) { store.set({ notice: t('songs.set-failed', { reason: r.id && ui.hasString(r.id) ? t(r.id, r.values || null) : (r.error || r.id || '') }) }); return null; }
        var base = String(whole.title || '').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'songs';
        var name = base + '-songs.bin';
        return App.platform.ready().then(function (adapter) {
          return adapter.saveFile(name, r.bin, { kind: 'export', description: t('songs.set-title') });
        }).then(function (saved) {
          if (saved && saved.ok) store.set({ notice: t('songs.set-saved', { file: saved.name || name, n: n }) });
          else if (saved && !saved.cancelled) store.set({ notice: t('songs.set-failed', { reason: saved.error || '' }) });
          else store.set({ notice: '' });
        });
      }).then(null, function (e) { store.set({ notice: t('songs.set-failed', { reason: e && e.message ? e.message : String(e) }) }); });
    }
    return {
      up: 'edge',
      title: function () { return t('phone.item.song.songs'); },
      sub: function () { return t('phone.songs.sub'); },
      draw: function (host) {
        var s = song();
        var pro = store.state.view === 'pro';
        var list = h(doc, 'ul', { class: 'pp-songs', role: 'list' });
        model.entries(s, openIx()).forEach(function (e) {
          var picked = chosen.indexOf(e.index) !== -1;
          var items = [
            h(doc, 'button', { class: 'pp-song-open', type: 'button', 'data-help': 'songs.screen', 'aria-pressed': String(picked), on: { click: function () {
              if (several) { chosen = picked ? chosen.filter(function (c) { return c !== e.index; }) : chosen.concat([e.index]); ctx.redraw(); } else openSong(e.index);
            } } }, [
              h(doc, 'span', { class: 'pp-song-number', text: String(e.index + 1) }),
              h(doc, 'span', { class: 'pp-item-words' }, [h(doc, 'span', { class: 'pp-item-title', text: e.name }), h(doc, 'span', { class: 'pp-item-sub', text: pro ? model.metaPro(e) : model.metaSimple(e) })]),
              e.open ? h(doc, 'span', { class: 'pp-open-now', text: t('phone.songs.open-now') }) : null
            ].filter(Boolean)),
            h(doc, 'button', { class: 'pp-song-play', type: 'button', 'data-help': 'songs.screen', 'aria-label': t('phone.songs.play', { song: e.name }), on: { click: function () { playFrom(e.index); } } }, [ui.icon(doc, 'play', 16)]),
            h(doc, 'button', { class: 'pp-song-more', type: 'button', 'data-help': 'songs.screen', 'aria-label': t('phone.songs.more', { song: e.name }), 'aria-expanded': String(menu === e.index),
              on: { click: function () { menu = menu === e.index ? null : e.index; ctx.redraw(); } } }, [h(doc, 'span', { text: '...' })])
          ];
          var row = h(doc, 'li', { class: 'pp-song' + (picked ? ' picked' : '') + (e.open ? ' open' : ''), 'data-song': String(e.index) }, items);
          list.appendChild(row);
          if (menu === e.index) {
            list.appendChild(h(doc, 'li', { class: 'pp-song-menu', 'data-song-menu': String(e.index) }, [
              big(doc, 'pp-song-do-open', t('songs.menu.open'), 'songs.screen', function () { menu = null; openSong(e.index); }),
              big(doc, 'pp-song-do-up', t('songs.menu.up'), 'songs.screen', function () { menu = null; chosen = [e.index]; apply(function (x, open) { return model.nudge(x, open, [e.index], -1); }); }, e.first),
              big(doc, 'pp-song-do-down', t('songs.menu.down'), 'songs.screen', function () { menu = null; chosen = [e.index]; apply(function (x, open) { return model.nudge(x, open, [e.index], 1); }); }, e.index >= model.count(s) - 1),
              big(doc, 'pp-song-do-remove danger', t('phone.songs.remove'), 'songs.screen', function () { menu = null; apply(function (x, open) { return model.remove(x, open, [e.index]); }); })
            ]));
          }
        });
        host.appendChild(list);
        host.appendChild(h(doc, 'div', { class: 'pp-big-row pp-songs-foot' }, [
          big(doc, 'pp-songs-add', t('songs.add'), 'songs.screen', function () { apply(function (x, open) { return model.add(x, open); }); }, false, false, 'plus'),
          big(doc, 'pp-songs-copy', t('phone.songs.copy'), 'songs.screen', function () {
            if (!chosen.length) chosen = [openIx()];
            apply(function (x, open) { return model.duplicate(x, open, chosen); });
          }),
          big(doc, 'pp-songs-choose', t('phone.songs.choose'), 'tool.choose', function () { several = !several; if (!several) chosen = []; ctx.redraw(); }),
          h(doc, 'span', { class: 'grow' }),
          big(doc, 'pp-songs-share', t('phone.songs.share'), 'songs.screen', shareAll, false, true, 'export')
        ]));
      }
    };
  };

  // ---- Check my song (board phone-257): what was fixed, and why
  bodies['song-check'] = function (ctx) {
    var doc = ctx.doc, h = ui.h, t = ui.t;
    var again = false;
    function run() {
      again = true;
      var f = ui.fixes;
      if (!f || !f.runCheck) return;
      f.embed(function () { if (ctx.isOpen('song-check')) ctx.redraw(); });
      f.runCheck(true).then(function () { again = false; if (ctx.isOpen('song-check')) ctx.redraw(); }, function () { again = false; });
    }
    function rows() { return ui.fixes && ui.fixes.pageRows ? ui.fixes.pageRows() : null; }
    return {
      up: 'edge',
      title: function () { return t('phone.item.song.check'); },
      sub: function () { var r = rows(); return r ? (r.good ? t('simple.check.result.good') : r.said) : t('phone.check.running'); },
      enter: function () { run(); },
      draw: function (host) {
        var r = rows();
        if (!r) { host.appendChild(h(doc, 'p', { class: 'pp-note', text: t('phone.check.running') })); return; }
        host.appendChild(h(doc, 'div', { class: 'pp-check-result' + (r.good ? ' good' : ''), role: 'status', 'data-help': 'simple.check.result' }, [
          ui.icon(doc, 'tick', 18),
          h(doc, 'b', { text: r.good ? (r.fixed ? t('phone.check.good.fixed', { n: r.fixed }) : t('phone.check.good')) : r.said })
        ]));
        var list = h(doc, 'ul', { class: 'pp-check-list', role: 'list' });
        r.rows.forEach(function (row) {
          list.appendChild(h(doc, 'li', { class: 'pp-check-row' + (row.done ? ' done' : ''), 'data-kind': row.done ? 'fixed' : 'found' }, [
            h(doc, 'span', { class: 'pp-item-words' }, [h(doc, 'span', { class: 'pp-item-title', text: row.title }), h(doc, 'span', { class: 'pp-item-sub pp-wrap', text: row.sub })]),
            row.fix ? h(doc, 'button', { class: 'pp-big primary pp-check-fix', type: 'button', 'data-help': 'simple.check', on: { click: function () { row.fix.run(); } } }, [h(doc, 'span', { text: row.fix.label })]) : null,
            h(doc, 'button', { class: 'pp-big pp-check-see', type: 'button', 'data-help': 'fixes.show', on: { click: function () { row.show(); ctx.toWrite(); } } }, [ui.icon(doc, 'eye', 16), h(doc, 'span', { text: t('phone.check.see') })])
          ].filter(Boolean)));
        });
        host.appendChild(list);
        host.appendChild(h(doc, 'div', { class: 'pp-big-row' }, [
          big(doc, 'pp-check-undo', t('phone.check.undo'), 'fixes.undo', function () { r.undoAll(); }, !r.canUndo, false, 'undo'),
          big(doc, 'pp-check-again', t('phone.check.again'), 'simple.check', function () { run(); }, again),
          h(doc, 'span', { class: 'pp-item-sub', text: t('phone.check.lost') })
        ]));
      }
    };
  };

  // ---- A page for each part (board phone-258)
  bodies['song-parts'] = function (ctx) {
    var doc = ctx.doc, store = ctx.store, h = ui.h, t = ui.t;
    function line(part) {
      var s = store.state.song;
      var pi = store.patternIndex();
      var p = s.patterns[pi] || {};
      var where = ui.backingModel.where(s, ui.channelModel.forBlock(s, pi).part(part));
      var n = ((p.parts && p.parts[part]) || []).length;
      if (part === 'chords') return t('phone.parts.chords', { where: where, n: ((p.chords || []).filter(Boolean)).length });
      if (part === 'drums') {
        var kit = core().kitOf(s);
        var found = ui.beatModel ? ui.beatModel.identify((p.parts && p.parts.drums) || [], p.rows) : null;
        return t('phone.parts.drums', { where: where, rows: kit ? kit.drums.length : 0, beat: found ? found.beat.name : t('partpage.beat.none') });
      }
      return t('phone.parts.notes', { where: where, n: n });
    }
    return {
      up: 'edge',
      title: function () { return t('phone.item.song.parts'); },
      sub: function () { return t('phone.parts.sub'); },
      draw: function (host) {
        var grid = h(doc, 'div', { class: 'pp-style-grid pp-parts' });
        PARTS.forEach(function (part) {
          grid.appendChild(h(doc, 'button', { class: 'pp-item pp-part-item', type: 'button', 'data-part': part, 'data-help': 'phone.item', on: { click: function () { ctx.partPage(part); } } }, [
            h(doc, 'span', { class: 'pp-item-icon pp-part-icon', 'aria-hidden': 'true', style: 'background: ' + PART_CLASS[part] }, [ui.icon(doc, part === 'tune' ? 'write' : part === 'drums' ? 'drum' : 'chords', 18)]),
            h(doc, 'span', { class: 'pp-item-words' }, [h(doc, 'span', { class: 'pp-item-title', text: t('part.' + part) }), h(doc, 'span', { class: 'pp-item-sub', text: line(part) })]),
            h(doc, 'span', { class: 'pp-item-go', 'aria-hidden': 'true' }, [ui.icon(doc, 'right', 14)])
          ]));
        });
        grid.appendChild(h(doc, 'button', { class: 'pp-item pp-part-add', type: 'button', 'data-item': 'add-part', 'data-help': 'partpage.moves', on: { click: function () { ctx.open('moves-add'); } } }, [
          h(doc, 'span', { class: 'pp-item-icon', 'aria-hidden': 'true' }, [ui.icon(doc, 'plus', 18)]),
          h(doc, 'span', { class: 'pp-item-words' }, [h(doc, 'span', { class: 'pp-item-title', text: t('phone.parts.add') }), h(doc, 'span', { class: 'pp-item-sub', text: t('phone.parts.add.sub') })]),
          h(doc, 'span', { class: 'pp-item-go', 'aria-hidden': 'true' }, [ui.icon(doc, 'right', 14)])
        ]));
        host.appendChild(grid);
        host.appendChild(h(doc, 'p', { class: 'pp-note', text: t('phone.parts.same') }));
      }
    };
  };
})();
