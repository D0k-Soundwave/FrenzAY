// SPDX-License-Identifier: GPL-3.0-or-later
// The phone's Beats pages (UIX-021, SND-034; boards phone-239 to phone-243): the beats in the palette, the
// styles, one style's beats, Pick a beat for this block and The drum kit. The hub (board phone-238) is the
// Beats list page. Every action is the one the palette's Beats tab and the Drums box already have
// (core.paletteBeatAdd and paletteBeatRemove, ui.writeParts.useBeat and hearBeat, ui.drumModel.useKit);
// these pages are the phone's way to them. Built by phone-pages.js, which gives each page its header with
// the mini-player.
//
// Each page: ui.phoneBodies[name](ctx) -> { up, title(), sub(), draw(host) }
//   ctx: { doc, store, open(name), redraw() }
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var bodies = ui.phoneBodies = ui.phoneBodies || {};

  var shared = { style: null, picked: null, kit: null, heard: null };

  function core() { return App.core; }
  function bpmOf(song) {
    var pace = core().songPace ? core().songPace(song) : null;
    var bpm = pace && core().paceBpm ? core().paceBpm(song, pace) : 0;
    return Math.round(bpm || 0);
  }
  function parts() { return ui.writeParts || {}; }

  // The beat library loads with the first Beats page; a page asks for it and is drawn again when it is there.
  function ready(ctx) {
    if (ui.beatModel && App.presets && App.presets.beatLibrary) return true;
    App.load('beatLibrary').then(function () { ctx.redraw(); }, function () {});
    return false;
  }

  // The beat the Drums box plays now, as the library names it (or null).
  function nowPlaying(store) {
    var p = store.pattern ? store.pattern() : null;
    if (!p || !ui.beatModel) return null;
    var found = ui.beatModel.identify((p.parts && p.parts.drums) || [], p.rows);
    return found ? found.beat : null;
  }

  function hear(store, beat) {
    var bm = ui.beatModel;
    var v = bm.choose(beat, bpmOf(store.state.song), core().paletteOption(store.state.song, 'suit')).beat;
    if (parts().hearBeat) parts().hearBeat(bm.hits(v, v.steps * v.bars), v.steps * v.bars);
  }

  function picture(doc, beat) {
    var cells = ui.beatModel.picture(beat).map(function (l) { return ui.h(doc, 'span', { class: 'beat-cell', 'data-l': String(l) }); });
    return ui.h(doc, 'span', { class: 'beat-mini', 'aria-hidden': 'true', style: '--cells: ' + cells.length }, cells);
  }

  function countWords(n) { return n === 1 ? ui.t('beats.count.one') : ui.t('beats.count', { n: n }); }

  function inPalette(store, id) { return core().paletteBeats(store.state.song).indexOf(id) !== -1; }
  function toggle(store, beat) {
    var had = inPalette(store, beat.id);
    store.edit(function (s) { return had ? core().paletteBeatRemove(s, beat.id) : core().paletteBeatAdd(s, beat.id); }, null, 'history.step.palette');
    store.set({ notice: ui.t(had ? 'beats.notice.out' : 'beats.notice.in', { beat: beat.name }) });
  }

  function big(doc, cls, text, help, run, off, primary) {
    return ui.h(doc, 'button', { class: 'pp-big ' + cls + (primary ? ' primary' : ''), type: 'button', 'data-help': help, disabled: off ? '' : null, on: { click: run } }, [ui.h(doc, 'span', { text: text })]);
  }

  // ---- Beats in your palette (board phone-239)
  bodies['beats-palette'] = function (ctx) {
    var doc = ctx.doc, store = ctx.store, h = ui.h, t = ui.t;
    return {
      up: 'edge',
      title: function () { return t('phone.beats.palette.title'); },
      sub: function () { return t('phone.beats.palette.sub', { n: core().paletteBeats(store.state.song).length }); },
      draw: function (host) {
        if (!ready(ctx)) return;
        var bm = ui.beatModel;
        var ids = core().paletteBeats(store.state.song);
        var mine = ids.map(bm.find).filter(Boolean);
        if (shared.picked && ids.indexOf(shared.picked) === -1) shared.picked = null;
        var now = nowPlaying(store);
        var list = h(doc, 'ul', { class: 'pp-beat-list', role: 'list' });
        mine.forEach(function (b) {
          var on = now && now.id === b.id;
          list.appendChild(h(doc, 'li', { class: 'pp-beat-item' + (on ? ' now' : '') + (shared.picked === b.id ? ' picked' : ''), 'data-beat': b.id }, [
            h(doc, 'button', { class: 'pp-beat-pick', type: 'button', 'data-help': 'beats.help.item', 'aria-pressed': String(shared.picked === b.id), 'aria-label': b.name,
              on: { click: function () { shared.picked = shared.picked === b.id ? null : b.id; ctx.redraw(); } } }, [
              h(doc, 'span', { class: 'pp-item-words' }, [h(doc, 'span', { class: 'pp-item-title', text: b.name }), h(doc, 'span', { class: 'pp-item-sub', text: t(on ? 'phone.beats.on-drums' : 'phone.beats.in-palette') })]),
              picture(doc, b)
            ]),
            h(doc, 'button', { class: 'pp-beat-hear', type: 'button', 'data-help': 'beats.help.play', 'aria-label': t('beats.play.label', { beat: b.name }), on: { click: function () { hear(store, b); } } },
              [ui.icon(doc, 'play', 14), h(doc, 'span', { text: t('phone.beats.hear') })])
          ]));
        });
        var side = h(doc, 'div', { class: 'pp-beat-side' }, [
          big(doc, 'pp-beat-add', t('phone.beats.add.a'), 'beats.help.add', function () { ctx.open('beats-styles'); }),
          big(doc, 'pp-beat-remove', t('phone.beats.remove'), 'beats.help.add', function () {
            var b = shared.picked && bm.find(shared.picked);
            if (b) { toggle(store, b); shared.picked = null; ctx.redraw(); }
          }, !shared.picked),
          big(doc, 'pp-beat-save', t('spal.save'), 'spal.help.save', function () { ctx.open('setups'); }),
          big(doc, 'pp-beat-load', t('spal.load'), 'spal.help.load', function () { ctx.open('setups'); })
        ]);
        host.appendChild(h(doc, 'div', { class: 'pp-beat-cols' }, [mine.length ? list : h(doc, 'p', { class: 'pp-note', text: t('beats.in-empty') }), side]));
        host.appendChild(h(doc, 'p', { class: 'pp-note', text: t('phone.beats.tempo', { bpm: bpmOf(store.state.song) }) }));
      }
    };
  };

  // ---- All beats by style (board phone-240)
  bodies['beats-styles'] = function (ctx) {
    var doc = ctx.doc, store = ctx.store, h = ui.h, t = ui.t;
    return {
      up: 'edge',
      title: function () { return t('beats.all'); },
      sub: function () { return ui.beatModel ? t('phone.beats.styles.sub', { n: ui.beatModel.count() }) : ''; },
      draw: function (host) {
        if (!ready(ctx)) return;
        var bm = ui.beatModel;
        var now = nowPlaying(store);
        var nowGroup = now ? bm.groupOf(now.id) : null;
        var grid = h(doc, 'div', { class: 'pp-style-grid' });
        bm.groups().forEach(function (g) {
          grid.appendChild(h(doc, 'button', { class: 'pp-item pp-style' + (nowGroup && nowGroup.id === g.id ? ' now' : ''), type: 'button', 'data-style': g.id, 'data-help': 'beats.help.group',
            on: { click: function () { shared.style = g.id; ctx.open('beats-style'); } } }, [
            h(doc, 'span', { class: 'pp-item-icon', 'aria-hidden': 'true' }, [ui.icon(doc, 'grid', 18)]),
            h(doc, 'span', { class: 'pp-item-words' }, [h(doc, 'span', { class: 'pp-item-title', text: g.name }), h(doc, 'span', { class: 'pp-item-sub', text: countWords(g.beats.length) })]),
            h(doc, 'span', { class: 'pp-item-go', 'aria-hidden': 'true' }, [ui.icon(doc, 'right', 14)])
          ]));
        });
        host.appendChild(grid);
        host.appendChild(h(doc, 'p', { class: 'pp-note', text: t('phone.beats.styles.how') }));
      }
    };
  };

  // ---- One style's beats (board phone-241)
  bodies['beats-style'] = function (ctx) {
    var doc = ctx.doc, store = ctx.store, h = ui.h, t = ui.t;
    function group() {
      var gs = ui.beatModel ? ui.beatModel.groups() : [];
      return gs.filter(function (g) { return g.id === shared.style; })[0] || gs[0] || null;
    }
    return {
      up: 'beats-styles',
      title: function () { var g = group(); return g ? g.name : t('beats.all'); },
      sub: function () { var g = group(); return g ? countWords(g.beats.length) : ''; },
      draw: function (host) {
        if (!ready(ctx)) return;
        var g = group();
        var now = nowPlaying(store);
        var list = h(doc, 'ul', { class: 'pp-beat-grid', role: 'list' });
        g.beats.forEach(function (b) {
          var inside = inPalette(store, b.id);
          list.appendChild(h(doc, 'li', { class: 'pp-beat-cell-item' + (now && now.id === b.id ? ' now' : ''), 'data-beat': b.id }, [
            h(doc, 'span', { class: 'pp-beat-name' }, [h(doc, 'b', { text: b.name }), picture(doc, b)]),
            h(doc, 'button', { class: 'pp-beat-hear', type: 'button', 'data-help': 'beats.help.play', 'aria-label': t('beats.play.label', { beat: b.name }), on: { click: function () { hear(store, b); } } },
              [ui.icon(doc, 'play', 14), h(doc, 'span', { text: t('phone.beats.hear') })]),
            h(doc, 'button', { class: 'pp-beat-toggle' + (inside ? ' in' : ''), type: 'button', 'data-help': 'beats.help.add', 'aria-pressed': String(inside),
              'aria-label': t(inside ? 'beats.in.label' : 'beats.add.label', { beat: b.name }), on: { click: function () { toggle(store, b); ctx.redraw(); } } },
              [h(doc, 'span', { text: inside ? t('phone.beats.in') : t('phone.beats.add') })])
          ]));
        });
        host.appendChild(list);
        host.appendChild(h(doc, 'p', { class: 'pp-note', text: t('phone.beats.style.how', { bpm: bpmOf(store.state.song) }) }));
      }
    };
  };

  // ---- Pick a beat for this block (board phone-242): tap to hear, tap again to use
  bodies['beats-pick'] = function (ctx) {
    var doc = ctx.doc, store = ctx.store, h = ui.h, t = ui.t;
    return {
      up: 'edge',
      title: function () { return t('phone.beats.pick.title'); },
      sub: function () { return t('phone.beats.pick.sub'); },
      draw: function (host) {
        if (!ready(ctx)) return;
        var bm = ui.beatModel;
        var song = store.state.song;
        var mine = core().paletteBeats(song).map(bm.find).filter(Boolean);
        var now = nowPlaying(store);
        host.appendChild(h(doc, 'p', { class: 'pp-caption', text: t('phone.beats.pick.caption') }));
        var chips = h(doc, 'div', { class: 'pp-beat-chips' });
        mine.forEach(function (b) {
          chips.appendChild(h(doc, 'button', { class: 'pp-beat-chip' + (now && now.id === b.id ? ' now' : '') + (shared.heard === b.id ? ' heard' : ''), type: 'button', 'data-beat': b.id, 'data-help': 'beats.help.item',
            on: { click: function () {
              if (shared.heard === b.id) { if (parts().useBeat) parts().useBeat(b); shared.heard = null; ctx.redraw(); return; }
              shared.heard = b.id;
              hear(store, b);
              ctx.redraw();
            } } }, [h(doc, 'span', { text: b.name }), ui.icon(doc, 'play', 14)]));
        });
        host.appendChild(mine.length ? chips : h(doc, 'p', { class: 'pp-note', text: t('beats.in-empty') }));
        var chosen = now ? bm.choose(now, bpmOf(song), core().paletteOption(song, 'suit')) : null;
        var suit = core().paletteOption(song, 'suit');
        host.appendChild(h(doc, 'div', { class: 'pp-callout pp-beat-info' }, [
          h(doc, 'b', { text: now ? t('phone.beats.plays', { beat: now.name, bpm: bpmOf(song), how: chosen && chosen.version !== 'written' ? t('beats.version.' + chosen.version) : t('phone.beats.as-written') }) : t('phone.beats.none') }),
          h(doc, 'span', { text: t(suit ? 'phone.beats.suit.on' : 'phone.beats.suit.off') })
        ]));
        host.appendChild(h(doc, 'div', { class: 'pp-big-row pp-big-row-left' }, [
          big(doc, 'pp-beat-options', t('phone.item.beats.options'), 'beats.help.options', function () { ctx.open('options'); }),
          big(doc, 'pp-beat-styles', t('beats.all'), 'beats.help.group', function () { ctx.open('beats-styles'); })
        ]));
      }
    };
  };

  // ---- The drum kit (board phone-243)
  bodies['beats-kit'] = function (ctx) {
    var doc = ctx.doc, store = ctx.store, h = ui.h, t = ui.t;
    function kits() { return (App.presets && App.presets.KITS) || []; }
    function current() { var k = core().kitOf(store.state.song); return k ? k.id : null; }
    function hearKit(id) {
      var kit = App.presets.kits[id];
      var copy = JSON.parse(JSON.stringify(store.state.song));
      ui.drumModel.useKit(copy, id);
      var ids = kit.drums.map(function (d) { return d.id; });
      var order = ['kick', 'hat', 'snare', 'hat'].filter(function (d) { return ids.indexOf(d) !== -1; });
      if (!order.length) order = ids.slice(0, 3);
      var hits = order.map(function (d, i) { return { row: i * 3, drum: d }; });
      if (parts().hearBeat) parts().hearBeat(hits, 12, copy);
    }
    return {
      up: 'edge',
      title: function () { return t('phone.beats.kit.title'); },
      sub: function () { var k = core().kitOf(store.state.song); return t('phone.beats.kit.sub', { kit: k ? k.name : '' }); },
      draw: function (host) {
        if (!(App.presets && App.presets.kits)) { App.load('beats').then(function () { ctx.redraw(); }, function () {}); return; }
        var now = current();
        if (!shared.kit || kits().indexOf(shared.kit) === -1) shared.kit = now;
        var grid = h(doc, 'div', { class: 'pp-kit-grid' });
        kits().forEach(function (id) {
          var k = App.presets.kits[id];
          if (!k) return;
          grid.appendChild(h(doc, 'div', { class: 'pp-kit' + (shared.kit === id ? ' picked' : '') + (now === id ? ' now' : ''), 'data-kit': id }, [
            h(doc, 'button', { class: 'pp-kit-pick', type: 'button', 'aria-pressed': String(shared.kit === id), 'data-help': 'simple.change-kit', on: { click: function () { shared.kit = id; ctx.redraw(); } } }, [
              h(doc, 'span', { class: 'pp-item-words' }, [h(doc, 'span', { class: 'pp-item-title', text: k.name }), h(doc, 'span', { class: 'pp-item-sub', text: k.drums.map(function (d) { return d.name; }).slice(0, 5).join(', ') })])
            ]),
            h(doc, 'button', { class: 'pp-beat-hear', type: 'button', 'data-help': 'simple.change-kit', 'aria-label': t('phone.beats.kit.hear', { kit: k.name }), on: { click: function () { hearKit(id); } } },
              [ui.icon(doc, 'play', 14), h(doc, 'span', { text: t('phone.beats.hear') })])
          ]));
        });
        host.appendChild(grid);
        var kit = core().kitOf(store.state.song);
        host.appendChild(h(doc, 'section', { class: 'pp-card-box' }, [
          h(doc, 'h2', { class: 'pp-box-title', text: t('phone.beats.kit.rows', { n: kit ? kit.drums.length : 0 }) }),
          h(doc, 'p', { class: 'pp-item-sub pp-wrap', text: t('phone.beats.kit.rows.text', { drums: kit ? kit.drums.map(function (d) { return d.name; }).join(', ') : '' }) })
        ]));
        host.appendChild(h(doc, 'div', { class: 'pp-big-row' }, [
          big(doc, 'pp-kit-change', t('simple.change-kit'), 'simple.change-kit', function () {
            if (!shared.kit || shared.kit === now) return;
            store.edit(function (s) { ui.drumModel.useKit(s, shared.kit); return true; });
            ctx.redraw();
          }, !shared.kit || shared.kit === now, true),
          h(doc, 'span', { class: 'pp-item-sub', text: t('phone.beats.kit.keeps') })
        ]));
      }
    };
  };
})();
