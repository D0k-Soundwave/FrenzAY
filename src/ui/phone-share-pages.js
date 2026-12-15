// SPDX-License-Identifier: GPL-3.0-or-later
// The phone's Versions and Share pages (UIX-021, UIX-032, UIX-034; boards phone-265 and phone-270 to
// phone-279): Keep a version, Play on a Spectrum, A sound file, Send it as a link, Open a shared link, Get it
// onto your Spectrum, More formats, Save as, Earlier copies and Pro's Export. The hubs (boards phone-264 and
// phone-269) are the list pages. Every action is one the app already has (the Share stage's save and the
// Export dialog's contents, the earlier copies, the song's link); these pages are the phone's way to them.
// Built by phone-pages.js, which gives each page its header with the mini-player.
//
// Each page: ui.phoneBodies[name](ctx) -> { up, title(), sub(), enter(), draw(host) }
//   ctx: { doc, store, open(name), redraw(), up(), view(), toWrite(then), commands(), togglePlay(), keep(name),
//          keptCount(), share: { choice } }
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var bodies = ui.phoneBodies = ui.phoneBodies || {};

  function big(doc, cls, text, help, run, off, primary, icon) {
    return ui.h(doc, 'button', { class: 'pp-big ' + cls + (primary ? ' primary' : ''), type: 'button', 'data-help': help, disabled: off ? '' : null, on: { click: run } },
      [icon ? ui.icon(doc, icon, 16) : null, ui.h(doc, 'span', { text: text })].filter(Boolean));
  }
  function words(doc, title, text) {
    return ui.h(doc, 'div', { class: 'pp-info' }, [ui.h(doc, 'b', { text: title }), text ? ui.h(doc, 'span', { text: text }) : null].filter(Boolean));
  }
  function songName(store) { return store.state.song.title || ui.t('song'); }
  function untitled() { return ui.t('song'); }

  // ---- Keep a version (board phone-265): name it, then Keep
  var draft = '';
  bodies['versions-keep'] = function (ctx) {
    var doc = ctx.doc, h = ui.h, t = ui.t;
    return {
      up: 'edge',
      title: function () { return t('phone.keep.title'); },
      sub: function () { return t('phone.keep.sub'); },
      enter: function () { draft = t('phone.versions.kept', { n: ctx.keptCount() + 1 }); },
      draw: function (host) {
        var n = ctx.keptCount();
        var field = h(doc, 'input', { class: 'field pp-keep-field', type: 'text', maxlength: '60', 'aria-label': t('phone.keep.label'), 'data-help': 'phone.versions.keep', value: draft,
          on: { input: function () { draft = field.value; } } });
        var keep = function () { ctx.keep((field.value || '').trim() || t('phone.versions.kept', { n: n + 1 })); };
        field.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); keep(); } });
        host.appendChild(h(doc, 'div', { class: 'pp-keep-page' }, [
          h(doc, 'span', { class: 'pp-label', text: t('phone.keep.label') }),
          h(doc, 'div', { class: 'pp-keep-row' }, [
            h(doc, 'span', { class: 'pp-keep-key', text: String.fromCharCode(65 + n) }), field,
            big(doc, 'pp-keep-cancel', t('phone.keep.cancel'), 'phone.versions.keep', function () { ctx.up(); }),
            big(doc, 'pp-keep-do', t('phone.keep.do'), 'phone.versions.keep', keep, false, true)
          ]),
          h(doc, 'p', { class: 'pp-note', text: n ? t('phone.keep.note', { kept: n === 1 ? 'A' : 'A to ' + String.fromCharCode(64 + n) }) : t('phone.keep.note.none') })
        ]));
      }
    };
  };

  // ---- Play on a Spectrum (board phone-270): the .tap's size, Hear, Save
  var tapSeen = { rev: -1, facts: null };
  bodies['share-spectrum'] = function (ctx) {
    var doc = ctx.doc, store = ctx.store, h = ui.h, t = ui.t;
    function facts() {
      var rev = store.revision();
      if (tapSeen.rev !== rev || !tapSeen.facts) { tapSeen = { rev: rev, facts: ui.shareModel.tapFacts(store.state.song, untitled()) }; }
      return tapSeen.facts;
    }
    return {
      up: 'edge',
      title: function () { return t('simple.share.spectrum'); },
      sub: function () { return t('phone.share.spectrum.sub'); },
      draw: function (host) {
        var song = store.state.song;
        var tap = facts();
        var machine = ui.shareModel.machineOf(song);
        var size = tap.ok
          ? h(doc, 'div', { class: 'pp-size' }, [
            h(doc, 'div', { class: 'pp-size-row' }, [h(doc, 'span', { text: t('share.size') }), h(doc, 'b', { class: 'pp-size-bytes', text: t('share.bytes', { n: tap.bytes }) })]),
            h(doc, 'div', { class: 'pp-meter', role: 'meter', 'aria-label': t('share.size'), 'aria-valuemin': '0', 'aria-valuemax': String(ui.shareModel.MEMORY), 'aria-valuenow': String(tap.bytes) },
              [h(doc, 'span', { class: 'pp-meter-fill', style: 'width:' + Math.min(100, tap.bytes * 100 / ui.shareModel.MEMORY) + '%' })]),
            h(doc, 'span', { class: 'pp-size-sub', text: ui.shareModel.memoryWords(tap.bytes, machine) })
          ])
          : h(doc, 'p', { class: 'pp-note share-refused', role: 'status', text: tap.text });
        var save = big(doc, 'pp-save pp-save-tap', t('share.save', { file: tap.name }), 'simple.share.spectrum', function () { ctx.commands().share('tap'); }, !tap.ok, true);
        host.appendChild(h(doc, 'div', { class: 'pp-two' }, [
          h(doc, 'div', { class: 'pp-card-box' }, [size, big(doc, 'pp-hear', t('simple.share.hear'), 'simple.share.hear', function () { ctx.togglePlay(); }, false, false, 'play'), save]),
          h(doc, 'div', { class: 'pp-card-box pp-made' }, [words(doc, t('phone.share.made', { machine: (ui.hasString('simple.machine.' + machine) ? t('simple.machine.' + machine) : t('machine.' + machine)) }), t('phone.share.timing', { hz: String(Math.round(ui.exportModel.timing(machine).rate * 100) / 100) }))])
        ]));
        host.appendChild(h(doc, 'div', { class: 'pp-row' }, [
          big(doc, 'pp-how', t('share.how-open'), 'share.onto.title', function () { ctx.open('share-steps'); }),
          big(doc, 'pp-formats', t('phone.item.share.formats'), 'simple.share.more', function () { ctx.open('share-formats'); })
        ]));
        host.appendChild(h(doc, 'p', { class: 'pp-yours' }, [ui.icon(doc, 'tick', 16), h(doc, 'span', { text: t('phone.share.yours') })]));
      }
    };
  };

  // ---- A sound file (board phone-271): WAV, with MP3 shown off until it is built
  bodies['share-wav'] = function (ctx) {
    var doc = ctx.doc, store = ctx.store, h = ui.h, t = ui.t;
    return {
      up: 'edge',
      title: function () { return t('simple.share.audio.page'); },
      sub: function () { return t('phone.share.wav.sub'); },
      draw: function (host) {
        var file = ui.exportModel.fileName(store.state.song, 'wav', untitled());
        host.appendChild(h(doc, 'div', { class: 'pp-tabs', role: 'tablist' }, [
          h(doc, 'button', { class: 'pp-tab', type: 'button', role: 'tab', 'aria-selected': 'true', 'data-kind': 'wav', 'data-help': 'simple.share.wav', text: t('phone.share.wav.tab') }),
          h(doc, 'button', { class: 'pp-tab', type: 'button', role: 'tab', 'aria-selected': 'false', 'aria-disabled': 'true', disabled: '', 'data-kind': 'mp3', 'data-help': 'simple.share.mp3', text: t('phone.share.mp3.tab') })
        ]));
        host.appendChild(h(doc, 'div', { class: 'pp-card-box' }, [words(doc, t('phone.share.wav.what'), t('phone.share.wav.note'))]));
        host.appendChild(h(doc, 'div', { class: 'pp-row' }, [
          big(doc, 'pp-save pp-save-wav', t('share.save', { file: file }), 'simple.share.audio', function () { ctx.commands().share('wav'); }, false, true),
          big(doc, 'pp-hear', t('phone.share.hear-file'), 'simple.share.hear', function () { ctx.togglePlay(); }, false, false, 'play')
        ]));
      }
    };
  };

  // ---- Send it as a link (board phone-272): packed in the address, never sent to a server
  var linkNow = { rev: -1, state: 'idle', link: '', said: '' };
  bodies['share-link'] = function (ctx) {
    var doc = ctx.doc, store = ctx.store, h = ui.h, t = ui.t;
    function make() {
      var rev = store.revision();
      if (linkNow.rev === rev && linkNow.link) return;
      linkNow = { rev: rev, state: 'making', link: '', said: '' };
      ui.shareLinkUi.makeLink(store.state.song).then(function (r) {
        if (linkNow.rev !== rev) return;
        linkNow = r.ok ? { rev: rev, state: 'ready', link: r.link, said: '' } : { rev: rev, state: 'failed', link: '', said: t('share.link.failed', { reason: r.error }) };
        ctx.redraw();
      });
    }
    return {
      up: 'edge',
      title: function () { return t('share.link.title'); },
      sub: function () { return t('phone.share.link.sub'); },
      enter: function () { linkNow = { rev: -1, state: 'idle', link: '', said: '' }; },
      draw: function (host) {
        make();
        var field = h(doc, 'input', { class: 'field pp-link-field', type: 'text', readonly: '', spellcheck: 'false', 'aria-label': t('share.link.your'), 'data-help': 'share.link', value: linkNow.link || t('share.link.making') });
        var said = h(doc, 'span', { class: 'pp-link-said', role: 'status', 'aria-live': 'polite', text: linkNow.said });
        var copy = big(doc, 'pp-link-copy', t('share.link.copy'), 'share.link', function () {
          ui.shareLinkUi.toClipboard(doc, linkNow.link).then(function (ok) {
            if (!ok) field.select();
            linkNow.said = ok ? t('share.link.copied.phone') : t('share.link.select');
            said.textContent = linkNow.said;
          });
        }, linkNow.state !== 'ready', true, 'link');
        host.appendChild(h(doc, 'div', { class: 'pp-card-box pp-link-card' }, [
          h(doc, 'p', { class: 'pp-link-private', text: t('phone.share.link.private') }),
          field,
          h(doc, 'div', { class: 'pp-row' }, [copy, said])
        ]));
        host.appendChild(h(doc, 'p', { class: 'pp-note', text: t('phone.share.link.note') }));
      }
    };
  };

  // ---- Open a shared link (board phone-273): paste, read offline, open as a copy
  var pasted = { text: '', said: '', song: null };
  bodies['share-open'] = function (ctx) {
    var doc = ctx.doc, h = ui.h, t = ui.t;
    return {
      up: 'edge',
      title: function () { return t('link.open.title'); },
      sub: function () { return t('phone.share.open.sub'); },
      enter: function () { pasted = { text: '', said: '', song: null }; },
      draw: function (host) {
        var said = h(doc, 'p', { class: 'pp-link-said', role: 'status', 'aria-live': 'polite', text: pasted.said });
        var go = big(doc, 'pp-open-go', t('link.open.this'), 'link.open', function () {
          if (!pasted.song) return;
          var song = pasted.song;
          if (ctx.commands().stopHearing) ctx.commands().stopHearing();
          ctx.commands().openShared(song).then(function () { ctx.toWrite(); });
        }, !pasted.song, true);
        // Hear it first: the song from the link plays as a trial, nothing is opened; a second press stops it.
        var hearing = false;
        var hear = big(doc, 'pp-open-hear', t('link.open.hear'), 'link.open', function () {
          var c = ctx.commands();
          if (!pasted.song || !c || !c.hearShared) return;
          if (hearing) { hearing = false; c.stopHearing(); hear.querySelector('span').textContent = t('link.open.hear'); return; }
          hearing = true;
          hear.querySelector('span').textContent = t('link.open.hear.stop');
          c.hearShared(pasted.song);
        }, !pasted.song, false, 'play');
        var field = h(doc, 'input', { class: 'field pp-link-field', type: 'text', spellcheck: 'false', autocomplete: 'off', placeholder: t('link.open.placeholder'), 'aria-label': t('link.open.paste-here'), 'data-help': 'link.open', value: pasted.text });
        function read() {
          pasted.text = field.value;
          pasted.song = null;
          if (!field.value.trim()) { pasted.said = ''; said.textContent = ''; go.disabled = true; hear.disabled = true; return; }
          var mine = field.value;
          App.platform.shareLink.read(mine).then(function (r) {
            if (field.value !== mine) return;
            pasted.song = r.ok ? r.song : null;
            pasted.said = r.ok ? t('link.open.read', { name: r.song.title || untitled() }) : (r.none ? t('link.open.none') : r.error);
            said.textContent = pasted.said;
            go.disabled = !r.ok;
            hear.disabled = !r.ok;
          });
        }
        field.addEventListener('input', read);
        var paste = h(doc, 'button', { class: 'pp-big pp-paste', type: 'button', 'data-help': 'link.open', on: { click: function () {
          var nav = doc.defaultView.navigator;
          if (!nav.clipboard || !nav.clipboard.readText) { said.textContent = t('link.open.paste-failed'); field.focus(); return; }
          nav.clipboard.readText().then(function (text) { field.value = text; read(); }, function () { said.textContent = t('link.open.paste-failed'); field.focus(); });
        } } }, [ui.icon(doc, 'paste', 16), h(doc, 'span', { text: t('link.open.paste') })]);
        host.appendChild(h(doc, 'div', { class: 'pp-row pp-open-row' }, [field, paste]));
        host.appendChild(h(doc, 'div', { class: 'pp-big-row' }, [hear, go]));
        host.appendChild(said);
        host.appendChild(h(doc, 'div', { class: 'pp-card-box' }, [words(doc, t('phone.share.open.what'), t('link.open.offline'))]));
      }
    };
  };

  // ---- Get it onto your Spectrum (board phone-275): the steps, both ways side by side
  bodies['share-steps'] = function (ctx) {
    var doc = ctx.doc, store = ctx.store, h = ui.h, t = ui.t;
    return {
      up: 'edge',
      title: function () { return t('share.onto.title'); },
      sub: function () { return t('phone.share.steps.sub'); },
      draw: function (host) {
        var steps = ui.shareModel.steps(ui.shareModel.machineOf(store.state.song));
        function way(name, icon) {
          return h(doc, 'div', { class: 'pp-card-box pp-way', 'data-way': name, 'data-help': 'share.onto.' + name }, [
            h(doc, 'h3', { class: 'pp-way-title' }, [ui.icon(doc, icon, 16), h(doc, 'span', { text: t('share.onto.' + name) })]),
            h(doc, 'ol', { class: 'pp-steps' }, steps[name].map(function (s, i) { return h(doc, 'li', {}, [h(doc, 'span', { class: 'pp-step-n', text: String(i + 1) }), h(doc, 'span', { text: s })]); }))
          ]);
        }
        host.appendChild(h(doc, 'div', { class: 'pp-two' }, [way('sd', 'folder'), way('emulator', 'chip')]));
      }
    };
  };

  // ---- More formats (board phone-276): tick the files to make, then Save
  var ticks = null;
  bodies['share-formats'] = function (ctx) {
    var doc = ctx.doc, h = ui.h, t = ui.t;
    var ALL = [['project', 'save.tile.project', 'phone.share.fmt.project'], ['tap', null, 'phone.share.fmt.tap'], ['asm', null, 'phone.share.fmt.asm'], ['pt3', null, 'phone.share.fmt.pt3'],
      ['psg', null, 'phone.share.fmt.psg'], ['ym', null, 'phone.share.fmt.ym'], ['vgm', null, 'phone.share.fmt.vgm'], ['wav', 'phone.share.fmt.wav.name', 'phone.share.fmt.wav']];
    return {
      up: 'edge',
      title: function () { return t('simple.share.more'); },
      sub: function () { return t('phone.share.formats.sub'); },
      enter: function () { ticks = ['project', 'tap']; },
      draw: function (host) {
        if (!ticks) ticks = ['project', 'tap'];
        var pro = ctx.view() === 'pro';
        var rows = ALL.filter(function (r) { return pro || r[0] === 'project' || r[0] === 'tap' || r[0] === 'wav'; });
        var grid = h(doc, 'div', { class: 'pp-grid' }, rows.map(function (r) {
          var on = ticks.indexOf(r[0]) !== -1;
          var label = r[1] ? t(r[1]) : '.' + r[0];
          return h(doc, 'button', { class: 'pp-item pp-format', type: 'button', 'data-format': r[0], role: 'checkbox', 'aria-checked': String(on), 'aria-label': label, 'data-help': 'simple.share.more',
            on: { click: function () { ticks = on ? ticks.filter(function (x) { return x !== r[0]; }) : ticks.concat([r[0]]); ctx.redraw(); } } }, [
            h(doc, 'span', { class: 'pp-item-icon', 'aria-hidden': 'true' }, [ui.icon(doc, 'file', 18)]),
            h(doc, 'span', { class: 'pp-item-words' }, [h(doc, 'span', { class: 'pp-item-title', text: label }), h(doc, 'span', { class: 'pp-item-sub', text: t(r[2]) })]),
            on ? h(doc, 'span', { class: 'pp-tick', 'aria-hidden': 'true' }, [ui.icon(doc, 'tick', 16)]) : null
          ]);
        }).concat([h(doc, 'div', { class: 'pp-item pp-format later', 'aria-disabled': 'true' }, [
          h(doc, 'span', { class: 'pp-item-icon', 'aria-hidden': 'true' }, [ui.icon(doc, 'file', 18)]),
          h(doc, 'span', { class: 'pp-item-words' }, [h(doc, 'span', { class: 'pp-item-title', text: t('phone.share.fmt.later') }), h(doc, 'span', { class: 'pp-item-sub', text: t('phone.share.fmt.later.sub') })])
        ])]));
        host.appendChild(grid);
        host.appendChild(h(doc, 'p', { class: 'pp-note', text: t('phone.share.formats.note') }));
        host.appendChild(big(doc, 'pp-formats-save', t('phone.share.formats.save', { n: ticks.length }), 'file.save-as', function () {
          var song = ctx.store.state.song;
          ctx.share.choice = ui.exportModel.cleanChoice({ target: ui.shareModel.machineOf(song), files: ticks.slice(), own: true });
          ctx.open('share-save');
        }, !ticks.length, true, 'download'));
      }
    };
  };

  // ---- Save as (board phone-277) and Pro's Export (board phone-279): the Export dialog's own contents, in the page
  function exportBody(ctx, titleId, subId) {
    var doc = ctx.doc, h = ui.h, t = ui.t;
    var holder = null;
    return {
      up: 'edge',
      title: function () { return t(titleId); },
      sub: function () { return t(subId, { song: songName(ctx.store) }); },
      enter: function () {
        holder = h(doc, 'div', { class: 'pp-export-host' });
        var choice = ctx.share.choice;
        ctx.share.choice = null;
        ctx.commands().exportInto(holder, choice ? { choice: choice } : null).then(null, function () { /* the page stays empty */ });
      },
      draw: function (host) {
        if (!holder) this.enter();
        host.appendChild(holder);
      }
    };
  }
  bodies['share-save'] = function (ctx) { return exportBody(ctx, 'phone.share.save.title', 'phone.share.save.sub'); };
  bodies['share-export'] = function (ctx) { return exportBody(ctx, 'phone.edge.export', 'phone.share.export.sub'); };

  // ---- Earlier copies (board phone-278): the copies kept on this device, newest first
  var copies = { list: null, failed: false };
  bodies['share-earlier'] = function (ctx) {
    var doc = ctx.doc, h = ui.h, t = ui.t;
    return {
      up: 'edge',
      title: function () { return t('phone.item.share.earlier'); },
      sub: function () { return t('phone.item.share.earlier.sub'); },
      enter: function () {
        copies = { list: null, failed: false };
        ctx.commands().earlierCopies().then(function (list) { copies = { list: list || [], failed: false }; ctx.redraw(); }, function () { copies = { list: [], failed: true }; ctx.redraw(); });
      },
      draw: function (host) {
        if (!copies.list) { host.appendChild(h(doc, 'p', { class: 'pp-note', text: t('phone.share.earlier.loading') })); return; }
        if (!copies.list.length) host.appendChild(h(doc, 'p', { class: 'pp-note', text: t('restore.earlier.none') }));
        copies.list.forEach(function (copy, i) {
          host.appendChild(h(doc, 'div', { class: 'pp-copy' + (i === 0 ? ' first' : ''), 'data-copy': String(i) }, [
            h(doc, 'span', { class: 'pp-copy-words' }, [ui.icon(doc, 'sound', 18), h(doc, 'span', { class: 'pp-item-words' }, [
              h(doc, 'span', { class: 'pp-item-title', text: copy.title || untitled() }),
              h(doc, 'span', { class: 'pp-item-sub', text: t('phone.share.earlier.changed', { ago: ui.timeAgo(copy.time, Date.now()) }) })])]),
            big(doc, 'pp-copy-restore', t(i === 0 ? 'phone.share.earlier.this' : 'phone.share.earlier.restore'), 'file.earlier', function () {
              ctx.commands().chooseCopy(copy.songId, copy.seq).then(function () { ctx.toWrite(); });
            }, false, i === 0)
          ]));
        });
        host.appendChild(h(doc, 'p', { class: 'pp-note', text: t('restore.note') }));
        host.appendChild(big(doc, 'pp-copy-leave', t('phone.share.earlier.leave'), 'file.earlier', function () { ctx.up(); }));
      }
    };
  };
})();
