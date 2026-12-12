// SPDX-License-Identifier: GPL-3.0-or-later
// What is playing here (EDT-025, Pro only), from the approved boards: a tab
// beside the Inspector on a desktop; a sheet with a column for each channel
// on a tablet; a sheet with the cursor's channel and the tabs A to D on a
// phone held sideways. For the row the cursor is on (the row playing, while
// the song plays): the whole chip's speed, buzz period and noise, then for
// each channel the note, sound and its line, ornament and its step, glide,
// buzz shape and volume, each with the row it was set on as a button that
// moves the cursor there. Values at their defaults are not shown.
//
//   App.ui.createPlayingHere(doc, store) ->
//     { tabs, panel, sheet, button, update(state, changed) }
//   tabs: the Inspector / Playing here tab strip for the inspector's head;
//   panel: the readout's place in the inspector; sheet: the sheet over the
//   workspace on a tablet and a phone; button: opens it (those layouts).
// Changes nothing in the song; the cursor moves only when a row button is used.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var WATCH = ['position', 'row', 'channel', 'song', 'playing', 'playPosition', 'playRow', 'layoutClass', 'view', 'stage'];

  function createPlayingHere(doc, store) {
    var h = ui.h, t = ui.t;
    var tab = 'inspector';      // desktop: which tab of the inspector shows
    var show = 'all';           // 'this' | 'all'
    var phoneChannel = null;    // the phone's tab, or null: the cursor's channel
    var sheetOpen = false;
    var lastSong = null;

    // ---- the one body, put where the layout wants it
    var body = h(doc, 'div', { class: 'here', 'data-here': '' });
    var panel = h(doc, 'div', { class: 'here-panel', hidden: '' }, []);
    var sheet = h(doc, 'section', { class: 'here-sheet', role: 'dialog', 'aria-label': t('playinghere.title'), hidden: '' }, []);

    var tabInspector = h(doc, 'button', { class: 'here-tab', type: 'button', role: 'tab', 'data-tab': 'inspector', 'data-help': 'inspector.panel', on: { click: function () { choose('inspector'); } } }, [h(doc, 'span', { text: t('inspector.panel') })]);
    var tabHere = h(doc, 'button', { class: 'here-tab', type: 'button', role: 'tab', 'data-tab': 'here', 'data-help': 'playinghere.tab', on: { click: function () { choose('here'); } } }, [h(doc, 'span', { text: t('playinghere.tab') })]);
    var tabs = h(doc, 'div', { class: 'here-tabs', role: 'tablist', 'aria-label': t('inspector.panel') }, [tabInspector, tabHere]);

    var button = h(doc, 'button', {
      class: 'button here-toggle', type: 'button', 'aria-label': t('playinghere.title'), title: t('playinghere.title'), 'aria-expanded': 'false',
      'data-help': 'playinghere.tab', on: { click: function () { sheetOpen = !sheetOpen; update(store.state, null); } }
    }, [h(doc, 'span', { text: t('playinghere.tab') })]);

    function choose(which) { tab = which; update(store.state, null); }

    function layout() { return store.state.layoutClass || 'desktop'; }

    // The place the readout is for: the row sounding while the song plays,
    // else the cursor's.
    function placeOf(state) {
      if (state.playing && state.playPosition !== null && state.playPosition !== undefined) return { position: state.playPosition, row: state.playRow };
      return { position: state.position, row: state.row };
    }

    function goTo(p) {
      store.set({ position: p.position, row: p.row, anchor: null });
    }

    // A row badge: the row a value was set on, a button that goes there.
    function badge(state, from) {
      if (!from) return h(doc, 'span', { class: 'here-badge none', 'aria-hidden': 'true' });
      var hexRow = ui.tracker.hex(from.row, 2);
      var other = from.position !== placeOf(state).position;
      var text = other ? t('playinghere.badge.other', { position: ui.tracker.hex(from.position, 2), row: hexRow }) : hexRow;
      return h(doc, 'button', {
        class: 'here-badge', type: 'button', 'data-help': 'playinghere.go', 'data-here-go': from.position + ':' + from.row,
        'aria-label': t('playinghere.go', { row: hexRow }), title: t('playinghere.go', { row: hexRow }),
        on: { click: function () { goTo(from); } }
      }, [h(doc, 'span', { class: 'mono', text: text })]);
    }

    function lineEl(state, ln) {
      return h(doc, 'div', { class: 'here-line', 'data-line': ln.kind }, [
        h(doc, 'span', { class: 'here-label', text: ln.label }),
        h(doc, 'span', { class: 'here-value' }, [
          h(doc, 'span', { class: 'here-main mono', text: ln.value }),
          ln.sub ? h(doc, 'span', { class: 'here-sub', text: ln.sub }) : null
        ]),
        badge(state, ln.from)
      ]);
    }

    function chipEl(state, read) {
      var items = [read.chip.speed, read.chip.buzz, read.chip.noise].filter(Boolean);
      return h(doc, 'div', { class: 'here-chip', 'data-help': 'playinghere.shared' }, [
        h(doc, 'span', { class: 'here-card-title', text: t('playinghere.shared') })
      ].concat(items.map(function (ln) {
        return h(doc, 'span', { class: 'here-chip-item', 'data-line': ln.kind }, [
          h(doc, 'span', { class: 'here-label', text: ln.label }),
          h(doc, 'span', { class: 'here-main mono', text: ln.value }),
          badge(state, ln.from)
        ]);
      })));
    }

    function channelEl(state, c) {
      var lines = c.lines.concat(c.extras);
      return h(doc, 'div', {
        class: 'here-channel' + (c.cursor ? ' cursor' : ''), 'data-channel': c.channel,
        style: '--part: var(--part-' + (ui.PART_OF_CHANNEL ? ui.PART_OF_CHANNEL[c.channel % 9] : 1) + ')'
      }, [
        h(doc, 'div', { class: 'here-channel-head' }, [
          h(doc, 'span', { class: 'here-card-title', text: c.name }),
          c.cursor ? h(doc, 'span', { class: 'here-cursor', text: t('playinghere.cursor') }) : null
        ])
      ].concat(lines.map(function (ln) { return lineEl(state, ln); })));
    }

    function switchEl() {
      function seg(which, id) {
        return h(doc, 'button', {
          class: 'here-seg', type: 'button', role: 'radio', 'aria-checked': String(show === which), 'data-show': which,
          'data-help': 'playinghere.which', text: t(id), on: { click: function () { show = which; if (which === 'this') phoneChannel = null; update(store.state, null); } }
        });
      }
      return h(doc, 'div', { class: 'here-switch', role: 'radiogroup', 'aria-label': t('playinghere.which') }, [seg('this', 'playinghere.this'), seg('all', 'playinghere.all')]);
    }

    function render(state) {
      var song = state.song;
      var at = placeOf(state);
      var cursorChannel = ui.gridRealChannel ? ui.gridRealChannel(song, state.channel) : state.channel;
      var read = ui.playingHereModel.read(song, { position: at.position, row: at.row, channel: cursorChannel });
      body.textContent = '';
      if (!read) return;
      var sheetOn = layout() !== 'desktop';
      var shownChannel = cursorChannel;
      if (layout() === 'phone' && show === 'all' && phoneChannel !== null && phoneChannel < read.channels.length) shownChannel = phoneChannel;
      var head = [];
      if (sheetOn) head.push(h(doc, 'span', { class: 'here-title', text: t('playinghere.title') }));
      head.push(h(doc, 'span', { class: 'here-where mono', text: t('playinghere.where', { row: ui.tracker.hex(read.where.row, 2), pattern: ui.tracker.hex(read.where.pattern, 2), position: ui.tracker.hex(read.where.position, 2) }) }));
      head.push(switchEl());
      if (sheetOn) {
        head.push(h(doc, 'button', {
          class: 'button here-close', type: 'button', 'aria-label': t('playinghere.close'), title: t('playinghere.close'),
          on: { click: function () { sheetOpen = false; update(store.state, null); } }
        }, [ui.icon ? ui.icon(doc, 'close', 16) : h(doc, 'span', { text: 'x' })]));
      }
      body.appendChild(h(doc, 'div', { class: 'here-head' }, head));
      body.appendChild(chipEl(state, read));
      // The phone's channel tabs.
      var tabsEl = h(doc, 'div', { class: 'here-channel-tabs', role: 'tablist', 'aria-label': t('playinghere.channel', { ch: '' }) }, read.channels.map(function (c) {
        return h(doc, 'button', {
          class: 'here-channel-tab', type: 'button', role: 'tab', 'aria-selected': String(c.channel === shownChannel), 'data-channel': c.channel,
          style: '--part: var(--part-' + (ui.PART_OF_CHANNEL ? ui.PART_OF_CHANNEL[c.channel % 9] : 1) + ')',
          on: { click: function () { phoneChannel = c.channel; show = 'all'; update(store.state, null); } }
        }, [h(doc, 'span', { text: c.name })]);
      }));
      body.appendChild(tabsEl);
      var list = h(doc, 'div', { class: 'here-channels' });
      read.channels.forEach(function (c) {
        var el = channelEl(state, c);
        var visible = layout() === 'phone' ? c.channel === shownChannel : (show === 'all' || c.cursor);
        if (!visible) el.setAttribute('hidden', '');
        list.appendChild(el);
      });
      body.appendChild(list);
      var shownNone = read.none;
      body.appendChild(h(doc, 'div', { class: 'here-foot' }, [
        shownNone ? h(doc, 'p', { class: 'here-note here-none', text: t('playinghere.none') }) : null,
        h(doc, 'p', { class: 'here-note here-carry', text: t('playinghere.carry') })
      ]));
    }

    // Puts the body where the layout wants it and shows what should show.
    function update(state, changed) {
      var proWrite = state.view === 'pro' && state.stage === 'write';
      var desktop = layout() === 'desktop';
      var panelOn = proWrite && desktop && tab === 'here';
      var sheetOn = proWrite && !desktop && sheetOpen;
      tabs.hidden = !(proWrite && desktop);
      tabHere.setAttribute('aria-selected', String(tab === 'here'));
      tabInspector.setAttribute('aria-selected', String(tab !== 'here'));
      button.hidden = !proWrite || desktop;
      button.setAttribute('aria-expanded', String(!!sheetOn));
      panel.hidden = !panelOn;
      sheet.hidden = !sheetOn;
      if (doc.body && doc.body.setAttribute) { /* the layout is on the app root */ }
      // The inspector's own body gives way while this tab shows (style sheet: [data-here-tab]).
      if (tabs.parentNode) tabs.parentNode.setAttribute('data-here-tab', panelOn ? 'here' : 'inspector');
      if (!panelOn && !sheetOn) return;
      // Only while it shows is the song read, which costs a pass over the song when it has changed.
      if (changed && !changed.some(function (k) { return WATCH.indexOf(k) !== -1; }) && body.firstChild && lastSong === state.song && body.parentNode === (panelOn ? panel : sheet)) return;
      var host = panelOn ? panel : sheet;
      if (body.parentNode !== host) host.appendChild(body);
      lastSong = state.song;
      render(state);
    }

    // Escape closes the sheet.
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && sheetOpen && layout() !== 'desktop') { sheetOpen = false; update(store.state, null); }
    });
    store.subscribe(function (state, changed) { update(state, changed); });

    // open(): the sheet, from Pro's More menu on a phone (board phone-02 has no toolbar row there).
    function open() { sheetOpen = true; update(store.state, null); }
    function isOpen() { return !sheet.hidden; }
    return { tabs: tabs, panel: panel, sheet: sheet, button: button, update: update, open: open, isOpen: isOpen };
  }

  ui.createPlayingHere = createPlayingHere;
})();
