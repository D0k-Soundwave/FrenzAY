// SPDX-License-Identifier: GPL-3.0-or-later
// The phone's sound palette pages (UIX-021, SND-034; boards phone-227 to phone-230): the palette with a Play
// beside each sound, Add sounds (the library by family, a double tap adds or takes out), Set-ups (save the
// palette as a file, load one) and Palette options. Every action is the palette card's own (sound-palette.js,
// ui.writeParts.palette); these pages are the phone's way to them. Built by phone-pages.js, which gives each
// page its header with the mini-player.
//
// Each page: ui.phoneBodies[name](ctx) -> { title(), sub(), up, draw(host) }
//   ctx: { doc, store, open(name), edge, redraw() }
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var bodies = ui.phoneBodies = ui.phoneBodies || {};

  var DOUBLE_MS = 450;   // two taps this close are a double tap [A: the usual touch double-tap window]

  function parts() { return ui.writeParts || {}; }
  function paletteCard() { return parts().palette || null; }

  // ---- the palette (board phone-227)
  bodies.palette = function (ctx) {
    var doc = ctx.doc, store = ctx.store, h = ui.h, t = ui.t, core = App.core, SP = ui.soundPaletteModel;
    var picked = null;
    var last = { id: null, at: 0 };
    function song() { return store.state.song; }
    function picks() {
      var p = store.pattern ? store.pattern() : null;
      var notes = (p && p.parts) || {};
      return ui.writeTools.chosen(store.state).filter(function (c) { return !!(notes[c.part] || [])[c.index]; });
    }
    function say(text) { if (text) store.set({ notice: text }); }
    function hear(entry) { if (parts().hear) parts().hear(entry); }
    function tap(entry) {
      var now = Date.now();
      var again = last.id === entry.id && now - last.at < DOUBLE_MS;
      last = again ? { id: null, at: 0 } : { id: entry.id, at: now };
      var card = paletteCard();
      if (again) {
        if (card) card.removeId(entry.id);
        picked = null;
        ctx.redraw();
        return;
      }
      var chosen = picks();
      if (chosen.length) {
        var r = SP.give(store, store.patternIndex(), chosen, entry.id);
        say(r.notice);
        if (r.changed) hear(entry);
        return;
      }
      picked = picked === entry.id ? null : entry.id;
      hear(entry);
      ctx.redraw();
    }
    function subOf(entry) {
      var usual = SP.usualFor(song(), entry);
      if (usual) return t('spal.usual', { part: t('part.' + usual) });
      var badge = SP.badgeOf(entry);
      return badge ? t('phone.pal.uses', { what: t('spal.badge.' + badge) }) : '';
    }
    return {
      up: 'edge',
      title: function () { return t('spal.title'); },
      sub: function () { var n = core.paletteOf(song()).length; return t('phone.pal.sub', { n: n === 1 ? t('spal.count.one') : t('spal.count', { n: n }) }); },
      draw: function (host) {
        var all = core.paletteOf(song());
        if (picked && !all.some(function (e) { return e.id === picked; })) picked = null;
        var list = h(doc, 'ul', { class: 'pp-pal-list', role: 'list' });
        all.forEach(function (e) {
          var sub = subOf(e);
          list.appendChild(h(doc, 'li', { class: 'pp-pal-item' + (picked === e.id ? ' picked' : ''), 'data-sound': e.id, style: '--sound: ' + ui.soundPalette.colourOf(e) }, [
            h(doc, 'button', { class: 'pp-pal-pick', type: 'button', 'data-help': 'spal.help.item', 'aria-pressed': String(picked === e.id), 'aria-label': e.name, on: { click: function () { tap(e); } } }, [
              h(doc, 'span', { class: 'pp-pal-dot', 'aria-hidden': 'true' }),
              h(doc, 'span', { class: 'pp-item-words' }, [h(doc, 'span', { class: 'pp-item-title', text: e.name }), sub ? h(doc, 'span', { class: 'pp-item-sub', text: sub }) : null].filter(Boolean))
            ]),
            h(doc, 'button', { class: 'pp-pal-play', type: 'button', 'data-help': 'spal.help.play', 'aria-label': t('spal.play.label', { sound: e.name }), on: { click: function () { hear(e); } } },
              [ui.icon(doc, 'play', 14), h(doc, 'span', { text: t('spal.play') })])
          ]));
        });
        function big(cls, text, help, run, off) {
          return h(doc, 'button', { class: 'pp-big ' + cls, type: 'button', 'data-help': help, disabled: off ? '' : null, on: { click: run } }, [h(doc, 'span', { text: text })]);
        }
        host.appendChild(list);
        if (!all.length) host.appendChild(h(doc, 'p', { class: 'pp-note', text: t('spal.empty') }));
        host.appendChild(h(doc, 'p', { class: 'pp-note', text: t('phone.pal.how') }));
        host.appendChild(h(doc, 'div', { class: 'pp-big-row' }, [
          big('pp-pal-add', t('spal.add'), 'spal.help.add', function () { ctx.open('add'); }),
          big('pp-pal-remove', t('spal.remove'), 'spal.help.remove', function () { var card = paletteCard(); if (card && picked) { card.removeId(picked); picked = null; ctx.redraw(); } }, !picked),
          big('pp-pal-save', t('spal.save'), 'spal.help.save', function () { ctx.open('setups'); }),
          big('pp-pal-load', t('spal.load'), 'spal.help.load', function () { ctx.open('setups'); }),
          big('pp-pal-options', t('spal.options'), 'beats.help.options', function () { ctx.open('options'); })
        ]));
        host.appendChild(h(doc, 'p', { class: 'pp-note', text: t('phone.pal.beats') }));
      }
    };
  };

  // ---- Add sounds (board phone-228): the library by family; Play hears it, a double tap puts it in or takes it out
  bodies.add = function (ctx) {
    var doc = ctx.doc, store = ctx.store, h = ui.h, t = ui.t, core = App.core, SP = ui.soundPaletteModel;
    var family = null;
    var last = { id: null, at: 0 };
    var loading = false;
    function song() { return store.state.song; }
    function lib() { return App.presets && App.presets.library; }
    function say(text) { if (text) store.set({ notice: text }); }
    function entriesOf(id) {
      if (id === 'kits') return SP.kitDrums(song()).map(function (d) { return { entry: d, range: '' }; });
      var l = lib();
      var f = l.families.filter(function (x) { return x.id === id; })[0];
      return (f ? f.sounds : []).map(function (sid) {
        var e = l.sounds[sid];
        return e ? { entry: SP.fromLibrary(e), range: e.range ? ui.rollModel.noteName(e.range[0], { fifths: e.flats ? -1 : 0 }) + '-' + ui.rollModel.noteName(e.range[1], { fifths: e.flats ? -1 : 0 }) : '' } : null;
      }).filter(Boolean);
    }
    function toggle(entry) {
      var card = paletteCard();
      if (SP.inPalette(song(), entry.id)) { if (card) card.removeId(entry.id); }
      else if (card) card.put(entry);
      else { store.edit(function (s) { core.paletteAdd(s, entry); return true; }, null, 'history.step.palette'); say(t('spal.notice.in', { sound: entry.name })); }
      ctx.redraw();
    }
    function tap(entry) {
      var now = Date.now();
      var again = last.id === entry.id && now - last.at < DOUBLE_MS;
      last = again ? { id: null, at: 0 } : { id: entry.id, at: now };
      if (again) toggle(entry); else if (parts().hear) parts().hear(entry);
    }
    return {
      up: 'palette',
      title: function () { return t('phone.add.title'); },
      sub: function () { return t('phone.add.sub'); },
      draw: function (host) {
        if (!lib()) {
          if (!loading) { loading = true; App.load('sounds').then(function () { loading = false; ctx.redraw(); }, function () { loading = false; }); }
          return;
        }
        var l = lib();
        var ids = l.families.map(function (f) { return f.id; });
        if (ids.indexOf('kits') === -1) ids.push('kits');
        if (!family || ids.indexOf(family) === -1) family = ids[0];
        host.appendChild(h(doc, 'div', { class: 'pp-chips', role: 'tablist' }, ids.map(function (id) {
          return h(doc, 'button', { class: 'pp-chip', type: 'button', role: 'tab', 'data-family': id, 'aria-selected': String(id === family), 'data-help': 'simple.family',
            text: t(id === 'kits' ? 'phone.add.kits' : ui.soundsModel.familyKey(id)), on: { click: function () { family = id; ctx.redraw(); } } });
        })));
        var grid = h(doc, 'ul', { class: 'pp-add-list', role: 'list' });
        entriesOf(family).forEach(function (x) {
          var inside = SP.inPalette(song(), x.entry.id);
          grid.appendChild(h(doc, 'li', { class: 'pp-add-item' + (inside ? ' in' : ''), 'data-sound': x.entry.id }, [
            h(doc, 'button', { class: 'pp-add-play', type: 'button', 'data-help': 'spal.help.play', 'aria-label': t('spal.play.label', { sound: x.entry.name }), on: { click: function () { if (parts().hear) parts().hear(x.entry); } } }, [ui.icon(doc, 'play', 16)]),
            h(doc, 'button', { class: 'pp-add-pick', type: 'button', 'data-help': 'spal.help.card', 'aria-pressed': String(inside), on: { click: function () { tap(x.entry); } } }, [
              h(doc, 'span', { class: 'pp-item-words' }, [h(doc, 'span', { class: 'pp-item-title', text: x.entry.name }), x.range ? h(doc, 'span', { class: 'pp-item-sub', text: x.range }) : null].filter(Boolean)),
              h(doc, 'span', { class: 'pp-add-state', text: inside ? t('phone.add.in') : t('phone.add.add') })
            ])
          ]));
        });
        host.appendChild(grid);
        host.appendChild(h(doc, 'p', { class: 'pp-callout' }, [h(doc, 'b', { text: t('phone.add.double.title') }), h(doc, 'span', { text: ' ' + t('phone.add.double') })]));
        var all = core.paletteOf(song());
        host.appendChild(h(doc, 'div', { class: 'pp-yours' }, [h(doc, 'b', { text: t('phone.add.yours', { n: all.length }) })].concat(all.map(function (e) {
          return h(doc, 'span', { class: 'pp-your', style: '--sound: ' + ui.soundPalette.colourOf(e) }, [h(doc, 'span', { class: 'pp-pal-dot', 'aria-hidden': 'true' }), h(doc, 'span', { text: e.name })]);
        }))));
      }
    };
  };

  // ---- Set-ups (board phone-229): Save this palette (a name, Keep beats, Save set-up) and Load a set-up
  bodies.setups = function (ctx) {
    var doc = ctx.doc, store = ctx.store, h = ui.h, t = ui.t, core = App.core;
    var field = null;
    function song() { return store.state.song; }
    function nameNow() { var s = song(); return (s.palette && s.palette.name) || (s.title ? s.title + ' palette' : t('phone.setups.name.none')); }
    return {
      up: 'palette',
      title: function () { return t('phone.setups.title'); },
      sub: function () { return t('phone.setups.sub'); },
      draw: function (host) {
        if (field && doc.activeElement === field && field.isConnected) return;
        var s = song();
        var sounds = core.paletteOf(s).length;
        var beats = core.paletteBeats ? core.paletteBeats(s).length : 0;
        var value = field ? field.value : nameNow();
        field = h(doc, 'input', { class: 'pp-field', type: 'text', value: value, 'aria-label': t('phone.setups.name'), 'data-help': 'spal.help.save', maxlength: '60' });
        field.value = value;
        var keep = h(doc, 'input', { type: 'checkbox', class: 'pp-switch', 'data-option': 'keep', id: 'pp-opt-keep-setups', 'aria-label': t('beats.options.keep') });
        keep.checked = core.paletteOption(s, 'keep');
        keep.addEventListener('change', function () { store.edit(function (x) { core.setPaletteOption(x, 'keep', keep.checked); return true; }, null, 'history.step.palette'); });
        var save = h(doc, 'button', { class: 'pp-big primary pp-setup-save', type: 'button', 'data-help': 'spal.help.save', on: { click: function () {
          var card = paletteCard();
          if (card) card.save(field.value);
        } } }, [h(doc, 'span', { text: t('spal.save') })]);
        var load = h(doc, 'button', { class: 'pp-big pp-setup-load', type: 'button', 'data-help': 'spal.help.load', on: { click: function () { var card = paletteCard(); if (card) card.load(); } } }, [h(doc, 'span', { text: t('phone.setups.choose') })]);
        host.appendChild(h(doc, 'div', { class: 'pp-two' }, [
          h(doc, 'section', { class: 'pp-card-box' }, [
            h(doc, 'h2', { class: 'pp-box-title', text: t('phone.setups.save') }),
            h(doc, 'p', { class: 'pp-item-sub', text: t('phone.setups.counts', { sounds: sounds === 1 ? t('spal.count.one') : t('spal.count', { n: sounds }), beats: beats }) }),
            field,
            h(doc, 'label', { class: 'pp-option', for: keep.id }, [keep, h(doc, 'span', { class: 'pp-item-words' }, [h(doc, 'b', { text: t('beats.options.keep') }), h(doc, 'span', { class: 'pp-item-sub', text: t('phone.setups.keep.sub') })])]),
            save
          ]),
          h(doc, 'section', { class: 'pp-card-box' }, [
            h(doc, 'h2', { class: 'pp-box-title', text: t('phone.setups.load') }),
            h(doc, 'p', { class: 'pp-item-sub', text: t('phone.setups.load.sub') }),
            load,
            h(doc, 'p', { class: 'pp-note', text: t('phone.setups.undo') })
          ])
        ]));
      }
    };
  };

  // ---- Palette options (board phone-230)
  bodies.options = function (ctx) {
    var doc = ctx.doc, store = ctx.store, h = ui.h, t = ui.t, core = App.core;
    function song() { return store.state.song; }
    function row(name, key, textKey) {
      var box = h(doc, 'input', { type: 'checkbox', class: 'pp-switch', 'data-option': name, id: 'pp-opt-' + name, 'aria-label': t(key) });
      box.checked = core.paletteOption(song(), name);
      box.addEventListener('change', function () { store.edit(function (x) { core.setPaletteOption(x, name, box.checked); return true; }, null, 'history.step.palette'); });
      return h(doc, 'label', { class: 'pp-option pp-option-card', for: box.id }, [
        h(doc, 'span', { class: 'pp-item-words' }, [h(doc, 'b', { text: t(key) }), h(doc, 'span', { class: 'pp-item-sub pp-wrap', text: t(textKey) })]), box]);
    }
    return {
      up: 'palette',
      title: function () { return t('beats.options.title'); },
      sub: function () { return t('phone.options.sub'); },
      draw: function (host) {
        if (!ui.askEmptyPalette) { App.load('beatLibrary').then(function () { ctx.redraw(); }, function () {}); }
        host.appendChild(row('suit', 'beats.options.suit', 'beats.options.suit.text'));
        host.appendChild(row('keep', 'beats.options.keep', 'beats.options.keep.text'));
        host.appendChild(h(doc, 'div', { class: 'pp-empty-row' }, [
          h(doc, 'button', { class: 'pp-big danger pp-empty-palette', type: 'button', 'data-help': 'beats.help.options', on: { click: function () {
            ui.askEmptyPalette(doc).then(function (yes) {
              if (!yes) return;
              store.edit(function (x) { core.paletteEmpty(x); return true; }, null, 'history.step.palette');
              ctx.redraw();
            });
          } } }, [h(doc, 'span', { text: t('beats.options.empty') })]),
          h(doc, 'span', { class: 'pp-item-sub', text: t('phone.options.empty.sub') })
        ]));
      }
    };
  };
})();
