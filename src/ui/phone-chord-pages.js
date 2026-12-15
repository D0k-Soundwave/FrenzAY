// SPDX-License-Identifier: GPL-3.0-or-later
// The phone's chord pages (UIX-021, EDT-027, EDT-028; boards phone-245 to phone-250): Backing chords (the
// block's chords as big tiles, with the choice's buttons), a chord's menu, Choose a chord (the full
// selector), Chords play on (the channel) and The mood. Every action is the chord track's, the backing's or
// the song's own (chord-track.js, backing.js, ui.writeParts); these pages are the phone's way to them.
// Built by phone-pages.js, which gives each page its header with the mini-player.
//
// Each page: ui.phoneBodies[name](ctx) -> { up, title(), sub(), enter(), draw(host) }
//   ctx: { doc, store, open(name), back(), redraw(), playFrom(row) }
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var bodies = ui.phoneBodies = ui.phoneBodies || {};

  function parts() { return ui.writeParts || {}; }
  function track() { return parts().chords ? parts().chords.phone : null; }

  // The block's facts the pages share.
  function facts(store) {
    var s = store.state.song;
    var pi = store.patternIndex();
    var p = store.pattern();
    var cm = ui.chordModel, bm = ui.backingModel;
    return {
      song: s, pi: pi, pattern: p, cm: cm, bm: bm,
      bars: ui.rollModel.bars(s, pi),
      per: ui.rollModel.stepsPerBar(s),
      block: function () { var w = ui.simpleModel.where(s, store.state.position, 0); return w.name || ui.t('simple.block-default', { n: w.number }); },
      face: function (c) { var f = cm.feelOf(c, s.key); return { name: cm.nameOf(c, s.key), feel: f ? ui.t('chord.feel.' + f) : '' }; }
    };
  }

  // ---- Backing chords (boards phone-245 and phone-246)
  bodies['chords-backing'] = function (ctx) {
    var doc = ctx.doc, store = ctx.store, h = ui.h, t = ui.t, ia = ui.interact;
    function barNow(f) { return Math.max(0, Math.min(f.bars - 1, store.state.chordBar || 0)); }
    function cmd(rule) { ia.command(rule, 'chord-row'); ctx.redraw(); }
    function big(cls, icon, text, help, run, off, primary) {
      return h(doc, 'button', { class: 'pp-big ' + cls + (primary ? ' primary' : ''), type: 'button', 'data-help': help, disabled: off ? '' : null, on: { click: run } },
        [icon ? ui.icon(doc, icon, 16) : null, h(doc, 'span', { text: text })].filter(Boolean));
    }
    function tap(f, bar, half) {
      var tr = track();
      if (!tr) return;
      var c = f.cm.chordOf(f.pattern, bar, half);
      var chosen = tr.chosen();
      var several = !!store.state.chooseAdds;
      if (several) {
        var at = chosen.indexOf(bar);
        tr.choose(at === -1 ? chosen.concat([bar]) : chosen.filter(function (b) { return b !== bar; }));
        ctx.redraw();
        return;
      }
      if (!c) { tr.choose([]); store.set({ chordBar: bar, chordHalf: half }); ctx.open('chords-select'); return; }
      if (chosen.length === 1 && chosen[0] === bar && store.state.chordBar === bar && (store.state.chordHalf || 0) === half) { ctx.open('chords-menu'); return; }
      tr.choose([bar]);
      store.set({ chordBar: bar, chordHalf: half });
      tr.hear(c);
      ctx.redraw();
    }
    return {
      up: 'edge',
      title: function () { return t('phone.item.chords.backing'); },
      sub: function () {
        var tr = track();
        var n = tr ? tr.chosen().length : 0;
        var f = facts(store);
        return n > 1 ? t('chords.sheet.count', { n: n }) : t('phone.chords.backing.sub', { block: f.block(), mood: f.bm.moodText(f.song) });
      },
      draw: function (host) {
        var tr = track();
        if (!tr) { host.appendChild(h(doc, 'p', { class: 'pp-note', text: t('phone.chords.none') })); return; }
        var f = facts(store);
        var chosen = tr.chosen();
        var wk = App.core.songTimes(f.song).blocks[store.state.position];
        var endsAt = wk ? f.bm.secondsText(wk.length) : '';
        var tiles = h(doc, 'div', { class: 'pp-tiles' });
        for (var bar = 0; bar < f.bars; bar++) {
          var halves = f.cm.isSplit(f.pattern, bar) ? [0, 1] : [0];
          halves.forEach(function (half) {
            var c = f.cm.chordOf(f.pattern, bar, half);
            var face = c ? f.face(c) : null;
            var time = f.bm.slotTimes(f.song, f.pi, bar, half);
            var b = bar;
            tiles.appendChild(h(doc, 'button', {
              class: 'pp-tile' + (chosen.indexOf(b) !== -1 ? ' chosen' : '') + (c ? '' : ' empty'), type: 'button', 'data-bar': String(b), 'data-half': String(half), 'data-help': 'simple.chord',
              'aria-pressed': String(chosen.indexOf(b) !== -1), 'aria-label': c ? face.name + (face.feel ? ' ' + face.feel : '') : t('backing.empty', { time: time.text }),
              on: { click: function () { tap(f, b, half); } }
            }, [
              h(doc, 'span', { class: 'pp-tile-chord' }, c ? [h(doc, 'b', { text: face.name }), h(doc, 'span', { text: ' ' + face.feel })] : [h(doc, 'span', { text: t('chord.empty') })]),
              h(doc, 'span', { class: 'pp-tile-time', text: time.text.split(' - ')[0] }),
              h(doc, 'span', { class: 'pp-tile-bar', text: t('chords.sheet.bar', { n: b + 1 }) })
            ]));
          });
        }
        host.appendChild(h(doc, 'div', { class: 'pp-tiles-wrap' }, [tiles, h(doc, 'span', { class: 'pp-block-ends', text: t('phone.chords.ends', { time: endsAt }) })]));
        var many = chosen.length > 1;
        var bar0 = chosen.length ? chosen[0] : barNow(f);
        var buttons;
        if (many) {
          buttons = [
            h(doc, 'div', { class: 'pp-big-row' }, [
              big('pp-ch-copy', 'copy', t('menu.item.edit.copy'), 'simple.chord', function () { cmd('copy'); }),
              big('pp-ch-cut', 'copy', t('menu.item.edit.cut'), 'simple.chord', function () { cmd('cut'); }),
              big('pp-ch-paste', 'paste', t('menu.item.edit.paste'), 'simple.chord', function () { cmd('paste'); }),
              big('pp-ch-duplicate', 'copy', t('phone.note.duplicate'), 'simple.chord', function () { cmd('duplicate'); }),
              big('pp-ch-remove danger', 'trash', t('chord.remove'), 'simple.chord', function () { cmd('remove'); })
            ]),
            h(doc, 'div', { class: 'pp-big-row pp-big-row-left' }, [
              big('pp-ch-play', 'sound', t('phone.chords.play-from'), 'simple.chord', function () { ctx.playFrom(chosen[0] * f.per); }),
              big('pp-ch-fill-from', 'star', t('chord.fill-from'), 'simple.fill', function () { tr.fillFrom(chosen[0]); ctx.redraw(); }),
              big('pp-ch-none', null, t('phone.chords.none-chosen'), 'simple.chord', function () { tr.choose([]); store.set({ chooseAdds: false }); ctx.redraw(); })
            ])
          ];
        } else {
          buttons = [h(doc, 'div', { class: 'pp-big-row' }, [
            h(doc, 'button', { class: 'pp-big pp-ch-several', type: 'button', 'data-help': 'tool.choose', 'aria-pressed': String(!!store.state.chooseAdds), on: { click: function () { store.set({ chooseAdds: !store.state.chooseAdds }); ctx.redraw(); } } }, [ui.icon(doc, 'choose', 16), h(doc, 'span', { text: t('phone.chords.several') })]),
            big('pp-ch-copy', 'copy', t('menu.item.edit.copy'), 'simple.chord', function () { cmd('copy'); }, !chosen.length),
            big('pp-ch-paste', 'paste', t('menu.item.edit.paste'), 'simple.chord', function () { cmd('paste'); }),
            big('pp-ch-menu', 'more', t('phone.chords.menu.button'), 'simple.chord', function () { if (!chosen.length) { tr.choose([bar0]); store.set({ chordBar: bar0 }); } ctx.open('chords-menu'); }),
            big('pp-ch-fill', 'star', t('backing.fill'), 'simple.fill', function () { tr.fill(); ctx.redraw(); }, false, true)
          ])];
        }
        buttons.forEach(function (b) { host.appendChild(b); });
        if (tr.asking()) {
          host.appendChild(h(doc, 'div', { class: 'pp-callout pp-fill-ask', role: 'status' }, [
            h(doc, 'span', { text: t('fill.replace') }),
            h(doc, 'button', { class: 'pp-big primary', type: 'button', text: t('fill.replace-yes'), on: { click: function () { tr.answer(false); ctx.redraw(); } } }),
            h(doc, 'button', { class: 'pp-big', type: 'button', text: t('fill.replace-no'), on: { click: function () { tr.answer(true); ctx.redraw(); } } })
          ]));
        }
        host.appendChild(h(doc, 'p', { class: 'pp-note', text: t(many ? 'phone.chords.many.how' : 'phone.chords.how') }));
        host.appendChild(h(doc, 'p', { class: 'pp-note', text: t('phone.chords.how2') }));
      }
    };
  };

  // ---- a chord's menu (board phone-247)
  bodies['chords-menu'] = function (ctx) {
    var doc = ctx.doc, store = ctx.store, h = ui.h, t = ui.t, ia = ui.interact;
    function which() { var tr = track(); var ch = tr ? tr.chosen() : []; return { bar: ch.length ? ch[0] : (store.state.chordBar || 0), half: store.state.chordHalf || 0 }; }
    function item(cls, icon, title, sub, run, go, checked, help) {
      return h(doc, 'button', { class: 'pp-item pp-menu-item ' + cls + (checked ? ' chosen' : ''), type: 'button', 'data-help': help || 'simple.chord', disabled: run ? null : '', 'aria-pressed': checked ? 'true' : null, on: { click: function () { if (run) run(); } } }, [
        h(doc, 'span', { class: 'pp-item-icon', 'aria-hidden': 'true' }, [ui.icon(doc, icon, 18)]),
        h(doc, 'span', { class: 'pp-item-words' }, [h(doc, 'span', { class: 'pp-item-title', text: title }), sub ? h(doc, 'span', { class: 'pp-item-sub', text: sub }) : null].filter(Boolean)),
        go ? h(doc, 'span', { class: 'pp-item-go', 'aria-hidden': 'true' }, [ui.icon(doc, 'right', 14)]) : null
      ].filter(Boolean));
    }
    return {
      up: 'edge',
      title: function () {
        var f = facts(store), w = which(), c = f.cm.chordOf(f.pattern, w.bar, w.half);
        return c ? t('phone.chords.menu.title', { chord: (function () { var x = f.face(c); return x.name + (x.feel ? ' ' + x.feel : ''); })(), n: w.bar + 1 }) : t('phone.chords.menu.title.empty', { n: w.bar + 1 });
      },
      sub: function () { return t('phone.chords.menu.sub'); },
      draw: function (host) {
        var tr = track();
        if (!tr) return;
        var f = facts(store), w = which();
        var c = f.cm.chordOf(f.pattern, w.bar, w.half);
        var rows = tr.menuRows(w.bar, w.half);
        function row(key) { return rows.filter(function (r) { return r.key === key; })[0] || null; }
        function done(run) { return run ? function () { run(); ctx.redraw(); } : null; }
        var list = h(doc, 'div', { class: 'pp-menu-grid' });
        list.appendChild(item('pp-m-change', 'grid', t('chord.change'), t('phone.chords.menu.selector'), function () { store.set({ chordBar: w.bar, chordHalf: w.half }); ctx.open('chords-select'); }, true));
        if (c) {
          ['major', 'minor'].forEach(function (q) {
            var r = row('chord.kind.' + q);
            var notes = f.bm.notesLine ? f.bm.notesLine(f.song, { root: c.root, quality: q }) : '';
            list.appendChild(item('pp-m-kind-' + q, 'chords', t('phone.chords.menu.kind', { kind: t('chord.kind.' + q) }), notes.replace(/^\S+ notes /, '').replace(/,/g, ''), r ? done(r.run) : null, false, !!(r && r.checked)));
          });
          [['chord.longer', 'plus', 'phone.chords.menu.longer'], ['chord.shorter', 'minus', 'phone.chords.menu.shorter'], ['chord.remove', 'trash', 'phone.chords.menu.remove']].forEach(function (x) {
            var r = row(x[0]);
            list.appendChild(item('pp-m-' + x[0].slice(6), x[1], t(x[0]), t(x[2]), r ? done(r.run) : null));
          });
          var split = row('chord.split') || row('chord.join');
          if (split) list.appendChild(item('pp-m-split', 'swap', t(split.key), '', done(split.run)));
          var from = row('chord.fill-from');
          list.appendChild(item('pp-m-fill-from', 'star', t('chord.fill-from'), t('phone.chords.menu.fill'), from ? function () { from.run(); ctx.redraw(); } : null));
        }
        list.appendChild(item('pp-m-play', 'sound', t('phone.chords.play-from'), '', function () { ctx.playFrom(w.bar * f.per); }));
        [['cut', 'menu.item.edit.cut', 'copy'], ['copy', 'menu.item.edit.copy', 'copy'], ['paste', 'menu.item.edit.paste', 'paste'], ['duplicate', 'phone.note.duplicate', 'copy'], ['remove', 'phone.note.delete', 'trash']].forEach(function (x) {
          list.appendChild(item('pp-m-' + x[0], x[2], t(x[1]), '', function () { ia.command(x[0], 'chord-row'); ctx.redraw(); }));
        });
        list.appendChild(item('pp-m-what', 'help', t('menu.what'), t('phone.chords.menu.what'), function () { var el = tr.slotEl(w.bar); if (el && ui.showHelp) ui.showHelp(el); }, true));
        host.appendChild(list);
      }
    };
  };

  // ---- Choose a chord: the full selector (board phone-248)
  bodies['chords-select'] = function (ctx) {
    var doc = ctx.doc, store = ctx.store, h = ui.h, t = ui.t;
    var picked = null;
    var at = null;
    function spot() { return { bar: store.state.chordBar || 0, half: store.state.chordHalf || 0 }; }
    return {
      up: 'edge',
      enter: function () { picked = null; at = null; },
      title: function () { return t('backing.pick.title'); },
      sub: function () { var f = facts(store), w = spot(); return t('backing.pick.for', { time: f.bm.slotTimes(f.song, f.pi, w.bar, w.half).text }); },
      draw: function (host) {
        var f = facts(store), w = spot(), tr = track();
        var core = App.core;
        var key = w.bar + ':' + w.half;
        if (picked === null || at !== key) {
          at = key;
          var now = f.cm.chordOf(f.pattern, w.bar, w.half);
          picked = now ? { root: now.root, quality: now.quality } : { root: core.homeOf(f.song.key || { fifths: 0, mode: 'major' }), quality: 'major' };
        }
        var sel = f.bm.selector(f.song, picked);
        function pick(c) { picked = { root: c.root, quality: c.quality }; if (tr) tr.hear(picked); ctx.redraw(); }
        function chordButton(c, cls, sub) {
          var on = f.cm.same(c, picked);
          return h(doc, 'button', { class: 'pp-chordbtn ' + cls + (on ? ' chosen' : ''), type: 'button', 'aria-pressed': String(on), 'aria-label': c.name + (sub ? ', ' + sub : ''), 'data-help': 'backing.pick.title', on: { click: function () { pick(c); } } }, [
            h(doc, 'span', { class: 'pp-chordbtn-name' }, [h(doc, 'b', { text: c.name }), cls === 'mood' && sub ? h(doc, 'span', { text: ' ' + sub }) : null].filter(Boolean)),
            cls === 'kind' ? h(doc, 'span', { class: 'pp-item-sub', text: sub }) : ui.icon(doc, 'play', 14)
          ]);
        }
        host.appendChild(h(doc, 'h3', { class: 'pp-section', text: t('phone.select.mood', { mood: f.bm.moodText(f.song) }) }));
        host.appendChild(h(doc, 'div', { class: 'pp-mood-row', role: 'group', 'aria-label': t('backing.pick.mood') }, sel.mood.map(function (c) { return chordButton(c, 'mood', c.feel ? t('chord.feel.' + c.feel) : ''); })));
        host.appendChild(h(doc, 'h3', { class: 'pp-section', text: t('phone.select.every') }));
        host.appendChild(h(doc, 'div', { class: 'pp-roots', role: 'group', 'aria-label': t('backing.pick.every') }, sel.roots.map(function (r) {
          return h(doc, 'button', { class: 'pp-root' + (r.root === picked.root ? ' chosen' : ''), type: 'button', 'data-root': r.root, 'aria-pressed': String(r.root === picked.root), 'data-help': 'backing.pick.every', text: r.name, on: { click: function () { pick({ root: r.root, quality: picked.quality }); } } });
        })));
        host.appendChild(h(doc, 'div', { class: 'pp-kinds', role: 'group', 'aria-label': t('backing.pick.every') }, sel.kinds.map(function (k) { return chordButton({ root: k.root, quality: k.quality, name: k.name }, 'kind', k.words); })));
        var chan = ui.channelModel.forBlock(f.song, f.pi).part('chords');
        host.appendChild(h(doc, 'p', { class: 'pp-note pp-select-notes' }, [h(doc, 'b', { text: f.bm.notesLine(f.song, picked) }), ' ' + t('backing.pick.plays-on', { text: f.bm.where(f.song, chan) })]));
        host.appendChild(h(doc, 'div', { class: 'pp-big-row pp-select-foot' }, [
          h(doc, 'button', { class: 'pp-big pp-select-channel', type: 'button', 'data-help': 'backing.channel', on: { click: function () { ctx.open('chords-channel'); } } }, [h(doc, 'span', { text: t('backing.pick.change-channel') })]),
          h(doc, 'span', { class: 'grow' }),
          h(doc, 'button', { class: 'pp-big pp-select-play', type: 'button', 'data-help': 'backing.pick.play', on: { click: function () { if (tr) tr.hear(picked); } } }, [ui.icon(doc, 'play', 14), h(doc, 'span', { text: t('backing.pick.play') })]),
          h(doc, 'button', { class: 'pp-big pp-select-cancel', type: 'button', 'data-help': 'backing.pick.cancel', on: { click: function () { ctx.up(); } }, text: t('backing.pick.cancel') }),
          h(doc, 'button', { class: 'pp-big primary pp-select-use', type: 'button', 'data-help': 'backing.pick.use', on: { click: function () { var c = picked; parts().chords.useChord(w.bar, w.half, c); picked = null; ctx.up(); } } }, [h(doc, 'span', { text: t('phone.select.use') })])
        ]));
      }
    };
  };

  // ---- Chords play on (board phone-249)
  bodies['chords-channel'] = function (ctx) {
    var doc = ctx.doc, store = ctx.store, h = ui.h, t = ui.t;
    return {
      up: 'edge',
      title: function () { return t('backing.channel.title'); },
      sub: function () { return t('phone.channel.sub'); },
      draw: function (host) {
        var f = facts(store), b = parts().backing;
        var list = h(doc, 'div', { class: 'pp-channels' });
        f.bm.channelChoices(f.song, f.pi).forEach(function (c) {
          list.appendChild(h(doc, 'button', { class: 'pp-channel' + (c.here ? ' here' : ''), type: 'button', 'data-channel': c.letter, 'aria-pressed': String(c.here), 'data-help': 'backing.channel', on: { click: function () { if (b) b.chooseChannel(c.channel); ctx.redraw(); } } }, [
            h(doc, 'span', { class: 'pp-channel-letter', 'data-ch': c.letter, text: c.letter }),
            h(doc, 'span', { class: 'pp-item-words' }, [h(doc, 'span', { class: 'pp-item-title', text: c.text + (c.here ? ' ' + t('phone.channel.now') : '') }), h(doc, 'span', { class: 'pp-item-sub pp-wrap', text: c.words })])
          ]));
        });
        host.appendChild(list);
        host.appendChild(h(doc, 'p', { class: 'pp-note', text: t('backing.channel.footer') }));
        var said = b ? b.reportNow() : '';
        if (said) {
          host.appendChild(h(doc, 'div', { class: 'pp-callout pp-report', role: 'status' }, [
            h(doc, 'b', { class: 'pp-report-text', text: said }),
            h(doc, 'button', { class: 'pp-big pp-report-undo', type: 'button', 'data-help': 'backing.report.undo', on: { click: function () { b.undoMove(); ctx.redraw(); } } }, [ui.icon(doc, 'undo', 14), h(doc, 'span', { text: t('backing.report.undo') })])
          ]));
        }
      }
    };
  };

  // ---- The mood (board phone-250): the app's two moods, Happy and Sad, twelve keys each, Scale lock
  bodies['chords-mood'] = function (ctx) {
    var doc = ctx.doc, store = ctx.store, h = ui.h, t = ui.t, core = App.core;
    function setKey(k) { store.edit(function (s) { s.key = { fifths: k.fifths, mode: k.mode }; delete s.keyUnknown; return true; }); }
    return {
      up: 'edge',
      title: function () { return t('phone.item.chords.mood'); },
      sub: function () { return t('phone.mood.sub'); },
      draw: function (host) {
        var s = store.state.song, f = facts(store);
        var key = s.key || { fifths: 0, mode: 'major' };
        var unknown = s.keyUnknown === true;
        function mood(mode, word) {
          return h(doc, 'button', { class: 'pp-seg' + (!unknown && key.mode === mode ? ' chosen' : ''), type: 'button', role: 'radio', 'data-mode': mode, 'aria-checked': String(!unknown && key.mode === mode), 'data-help': 'simple.key', text: t(word),
            on: { click: function () { if (unknown || key.mode !== mode) setKey(core.keyWithMode(key, mode)); } } });
        }
        var grid = h(doc, 'div', { class: 'pp-keys', 'data-help': 'simple.key' }, ui.rollModel.keyChoices(key.mode).map(function (k) {
          var name = ui.simpleModel.keyName(k);
          var same = !unknown && core.homeOf(k) === core.homeOf(key);
          return h(doc, 'button', { class: 'pp-key' + (same ? ' chosen' : ''), type: 'button', 'aria-pressed': String(same), 'data-help': 'simple.key', text: t('simple.key.' + name.mode, { note: name.note }), on: { click: function () { if (!same) setKey(k); } } });
        }));
        var lock = h(doc, 'button', { class: 'pp-big pp-lock', type: 'button', 'aria-pressed': String(s.scaleLock === true), 'data-help': 'simple.scale-lock',
          on: { click: function () { var on = store.state.song.scaleLock !== true; store.edit(function (x) { x.scaleLock = on; return true; }); } } }, [ui.icon(doc, 'lock', 16), h(doc, 'span', { text: t('simple.scale-lock') })]);
        var tr = track();
        var fill = h(doc, 'button', { class: 'pp-big primary pp-mood-fill', type: 'button', 'data-help': 'simple.fill', on: { click: function () { if (tr) { tr.fill(); ctx.redraw(); } } } }, [ui.icon(doc, 'star', 16), h(doc, 'span', { text: t('backing.fill') })]);
        var fits = f.bm.moodChords(s).map(function (c) {
          var face = f.face(c);
          return h(doc, 'p', { class: 'pp-fit' }, [h(doc, 'b', { text: face.name }), ' ' + face.feel]);
        });
        host.appendChild(h(doc, 'div', { class: 'pp-two pp-mood' }, [
          h(doc, 'div', { class: 'pp-mood-main' }, [
            h(doc, 'div', { class: 'pp-mood-head' }, [
              h(doc, 'div', { class: 'pp-segs', role: 'radiogroup', 'aria-label': t('simple.key'), 'data-help': 'simple.key' }, [mood('major', 'simple.key.happy'), mood('minor', 'simple.key.sad')]),
              h(doc, 'b', { class: 'pp-mood-now', text: f.bm.moodText(s) })
            ]),
            grid, lock,
            h(doc, 'div', { class: 'pp-mood-fillrow' }, [fill, h(doc, 'span', { class: 'pp-item-sub pp-wrap', text: t('phone.mood.fill') })])
          ]),
          h(doc, 'section', { class: 'pp-card-box pp-mood-fits' }, [h(doc, 'h2', { class: 'pp-box-title', text: t('phone.mood.fits') })].concat(fits).concat([h(doc, 'p', { class: 'pp-item-sub', text: t('phone.mood.fits.note') })]))
        ]));
      }
    };
  };
})();
