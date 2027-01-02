// SPDX-License-Identifier: GPL-3.0-or-later
// The app frame (M4.1): menu bar, transport, project panel, stage tabs,
// the editor area, inspector, mixer dock and status bar, laid out as the
// approved boards show. The frame is the same on every stage.
//
// It is built once and then kept up to date from the store. Controls whose
// work is not built yet are drawn in their place and switched off, never
// left looking as if they did something.
//
// Simple view (docs/design/simple-build-plan.md slice 1, boards desktop-19
// and desktop-21) uses the same frame: what only one view shows is marked
// pro-only or simple-only, and the stylesheet leaves out the other view's.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var MENUS = ['file', 'edit', 'view', 'song', 'pattern', 'instrument', 'tools', 'help'];
  var STAGES = ['write', 'sound', 'chords', 'arrange', 'convert', 'polish', 'export'];
  // The Pro stages that are built so far: the others show, and wait.
  var PRO_BUILT = ['write', 'sound', 'chords', 'arrange', 'convert', 'polish', 'export'];
  var MODES = ['tracker', 'roll', 'notation', 'tab', 'split'];

  // root: the app's element. store: from createStore().
  // win: the window, for its size and for which kind of pointer it has.
  // transport: from createTransport(), for the play controls.
  // choices: from createPanelChoices(), to remember which panels are open;
  // may be left out.
  // commands: what the File menu and the save panel do (see file-menu.js);
  // without them both are switched off.
  // Check my song is on the page now the sound check (M6.3) is built:
  // simple-build-plan.md 1.
  var CHECK_SHOWN = true;

  // Switching the Pro layout (UIX-026) keeps the song, the cursor, the
  // chosen rows and the loop and never stops playing; Classic writes
  // numbers in hex; Timeline shows the virtual channel as a track.
  ui.chooseLayout = function (store, name) {
    var patch = { proLayout: name };
    if (name === 'classic') patch.radix = 'hex';
    var song = store.state.song;
    var shown = App.core.gridColumns ? App.core.gridColumns(song).length : 3;
    var keepsVirtual = name === 'classic' || name === 'timeline' || (App.core.hasVirtualNotes && App.core.hasVirtualNotes(song));
    if (!keepsVirtual && store.state.channel >= shown) { patch.channel = shown - 1; patch.anchor = null; }
    store.set(patch);
  };
  // The grid's order (UIX-025); Classic keeps chip order.
  ui.chooseOrder = function (store, name) {
    if (store.state.proLayout === 'classic' && name === 'heard') { store.set({ notice: ui.t('order.classic') }); return; }
    store.set({ gridOrder: name });
  };

  function createFrame(root, store, win, transport, choices, commands) {
    var doc = root.ownerDocument;
    var h = ui.h, t = ui.t, model = ui.tracker, hex = model.hex;
    var updates = [];     // run after every change of the store
    var edges = [];       // the resize edges of the panels (layout.md section 4)
    // The sizes of the parts that are not the three panels (keyboard dock, drum boxes, Split) are kept with theirs.
    if (choices && choices.sizes && ui.keepSizesIn) ui.keepSizesIn(choices.sizes);
    var proEl = null;     // the Pro Write area, once built
    var modeChips = null; // the phone's display-mode chips, once built
    // The item menus' Play rows and the Choose switch (interaction.md 1.5).
    if (ui.interact) { ui.interact.useStore(store); ui.interact.useTransport(transport); }
    // The one MIDI listener (UIX-042, EDT-007): while "Use a MIDI keyboard" is on, its notes go through the one
    // input path to the screen with the focus, or to Record; while it is off nothing asks the browser for MIDI.
    if (ui.interact && win) ui.interact.listenMidi(store, win);

    function iconButton(name, label, options) {
      var o = options || {};
      return h(doc, 'button', {
        class: 'icon-button' + (o.cls ? ' ' + o.cls : ''), type: 'button', 'aria-label': label, title: label,
        'aria-pressed': o.pressed === undefined ? false : String(o.pressed), disabled: o.disabled,
        'data-help': o.help, on: o.click ? { click: o.click } : undefined
      }, [ui.icon(doc, name, o.size || 14)]);
    }

    // A group where one is chosen, drawn as joined segments.
    function segments(label, items) {
      return h(doc, 'div', { class: 'segments', role: 'radiogroup', 'aria-label': label }, items);
    }
    function segment(text, checked, options) {
      var o = options || {};
      return h(doc, 'button', {
        class: 'segment', type: 'button', role: o.toggle ? undefined : 'radio',
        'aria-checked': o.toggle ? undefined : String(checked), 'aria-pressed': o.toggle ? String(checked) : undefined,
        disabled: o.disabled, 'data-help': o.help, text: text, on: o.click ? { click: o.click } : undefined
      });
    }

    // The display-mode bar of the desktop and tablet toolbar; a phone has
    // round chips instead (mode-chips.js).
    function notTimeline(el) { el.classList.add('not-timeline'); return el; }
    function modeSegments(label, items) {
      var g = segments(label, items);
      g.classList.add('mode-segments');
      return g;
    }

    // The Simple / Pro switch: in the stage bar in Pro, at the top right
    // in Simple, as the boards show it.
    function viewSwitch(cls) {
      var simple = segment(t('top.view.simple'), false, { click: function () { store.set({ view: 'simple' }); } });
      var pro = segment(t('top.view.pro'), true, { click: function () { store.set({ view: 'pro' }); } });
      updates.push(function (state) {
        simple.setAttribute('aria-checked', String(state.view === 'simple'));
        pro.setAttribute('aria-checked', String(state.view === 'pro'));
      });
      return h(doc, 'div', { class: 'view-switch ' + cls, 'data-help': 'top.simple-pro' }, [
        h(doc, 'button', { class: 'view-label view-button', type: 'button', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-label': t('time.view-button'), text: t('top.view'),
          on: { click: function (e) { ui.openViewMenu(doc, store, e.currentTarget); } } }),
        segments(t('top.view.label'), [simple, pro])
      ]);
    }

    // The Layout and Order switches go to More on a phone: the style sheet hides what carries this class.
    function withClass(el, cls) { el.classList.add(cls); return el; }
    // Marks a control as an item of a row that folds into More (src/ui/fold-orders.js).
    function foldItem(el, id) {
      return ui.foldMark(el, id);
    }

    function partColour(channel) { return 'var(--part-' + ui.PART_OF_CHANNEL[channel % 9] + ')'; }

    // ---- menu bar
    function menuBar() {
      var title = h(doc, 'span', { class: 'song-title', 'data-help': 'top.song-title' });
      // The name shortens with an ellipsis where the bar is short of room, and shows whole on hover (layout.md 3).
      updates.push(function (state) { title.textContent = state.song.title || t('song'); ui.setTip(title, title.textContent); });
      // Where the work is, as a line under the song's name in Pro on a phone
      // (board phone-02's pattern and row, phone-03's instrument); the style
      // sheet shows it only there.
      var where = h(doc, 'span', { class: 'song-where pro-only', 'aria-live': 'off' });
      updates.push(function (state) {
        var text = '';
        if (state.stage === 'write') {
          var playing = state.playRow !== null;
          var position = playing ? state.playPosition : state.position;
          text = t('top.where.write', { pattern: hex(state.song.positions[position], 2), row: hex(playing ? state.playRow : state.row, 2) });
        } else if (state.stage === 'sound') text = t('top.where.sound', { nn: hex(model.placeOf(state.song, state.instrument) + 1, 2) });
        if (where.textContent !== text) where.textContent = text;
        title.classList.toggle('alone', !text);
      });
      // The part a sound is being made for, as a line under the song's name on
      // a phone (board phone-26); the style sheet shows it only there, while a
      // sound is being made.
      var soundFor = h(doc, 'span', { class: 'sound-for simple-only' });
      updates.push(function (state) { soundFor.textContent = t('make.for', { part: t('part.' + (state.part || 'tune')) }); });
      // How the song is kept (docs/design/saving.md 4): a tick for saved
      // and kept, nothing while saving, a warning when it is not kept.
      var keeping = h(doc, 'button', { class: 'keeping', type: 'button', 'data-help': 'top.saved', disabled: !commands });
      if (commands) ui.attachSavePanel(keeping, store, commands);
      updates.push(function (state, changed) {
        if (changed && changed.indexOf('keeping') === -1 && changed.indexOf('view') === -1 && changed.indexOf('savedTypes') === -1) return;
        var s = state.keeping;
        keeping.setAttribute('data-state', s);
        ui.clear(keeping);
        if (s === 'saved' || s === 'kept') keeping.appendChild(ui.icon(doc, 'tick', 13));
        else if (s === 'not-kept' || s === 'partial') keeping.appendChild(ui.icon(doc, 'warn', 13));
        keeping.appendChild(h(doc, 'span', { class: 'keeping-text', text: ui.keepingWords(s, state.savedTypes, state.view) }));
        // Saved without a project file: amber, and its title says why (help text BJ).
        if (s === 'partial') ui.setTip(keeping, t('saved.partial.title'));
        else ui.setTip(keeping, null);
      });
      // The one button that holds the menus where the bar has no room, and in Simple view
      // (docs/design/menus.md, "Always reachable"); the style sheet shows it when the frame says so.
      var menuButton = h(doc, 'button', { class: 'top-button menu-button', type: 'button', 'aria-label': t('menu.button'), 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'data-help': 'menu.button' }, [
        ui.icon(doc, 'menu', 16),
        h(doc, 'span', { class: 'menu-button-text', text: t('menu.button') })
      ]);
      // The browser stopped sound after start (help text AY): a line and a button
      // in the header's message place, gone when sound runs again.
      var audioText = h(doc, 'span', { class: 'audio-text', role: 'status' });
      var audioLine = h(doc, 'span', { class: 'audio-line', hidden: true }, [
        audioText,
        h(doc, 'button', { class: 'top-button audio-resume', type: 'button', 'data-help': 'audio.resume',
          on: { click: function () { if (transport && transport.resumeSound) transport.resumeSound(); } } })
      ]);
      updates.push(function (state, changed) {
        if (changed && changed.indexOf('audioStopped') === -1 && changed.indexOf('view') === -1) return;
        audioLine.hidden = !state.audioStopped;
        audioText.textContent = t('audio.stopped');
        audioLine.lastChild.textContent = t('audio.resume');
        ui.setTip(audioLine.lastChild, t('audio.resume.help'));
      });
      // On a tablet the project panel is shut until asked for: this button, at the left of the bar, docks it at the side.
      var projectToggle = h(doc, 'button', { class: 'top-button project-toggle', type: 'button', 'aria-label': t('panel.project'), 'aria-expanded': 'false', 'data-help': 'project.panel',
        on: { click: function () { store.set({ panels: { left: store.state.panels.left === 'docked' ? 'drawer' : 'docked' } }); } } }, [ui.icon(doc, 'folder', 18)]);
      updates.push(function (state) { projectToggle.setAttribute('aria-expanded', String(state.panels.left === 'docked')); });
      return h(doc, 'header', { class: 'menubar' }, [
        projectToggle,
        menuButton,
        ui.logo(doc, 22),
        h(doc, 'span', { class: 'app-name', 'data-help': 'app.logo', text: App.identity.name }),
        h(doc, 'span', { class: 'title-rule simple-only' }),
        h(doc, 'nav', { class: 'menus pro-only', 'aria-label': t('menu.label') }, MENUS.map(function (name) {
          // The menus' code loads the first time one is used (wireMenus).
          return h(doc, 'button', { class: 'menu', type: 'button', 'data-menu': name, 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'data-help': 'menu.' + name, text: t('menu.' + name) });
        })),
        h(doc, 'span', { class: 'grow pro-only' }),
        h(doc, 'button', { class: 'search pro-only', type: 'button', disabled: !(commands && commands.palette), 'aria-label': t('top.search'), 'data-help': 'top.search',
          on: { click: function () { if (commands && commands.palette) commands.palette(); } } }, [
          ui.icon(doc, 'search', 13),
          h(doc, 'span', { class: 'search-text', text: t('top.search.field', null, 'pro') }),
          h(doc, 'span', { class: 'search-short', text: t('top.search.short') }),
          h(doc, 'kbd', { text: t('top.search.keys') })
        ]),
        h(doc, 'span', { class: 'grow pro-only' }),
        title,
        where,
        soundFor,
        audioLine,
        keeping,
        // Simple: command search and help are built later, so drawn and off.
        h(doc, 'span', { class: 'grow simple-only' }),
        h(doc, 'button', { class: 'top-button simple-only simple-find', type: 'button', disabled: !(commands && commands.palette), 'data-help': 'simple.find',
          on: { click: function () { if (commands && commands.palette) commands.palette(); } } }, [
          ui.icon(doc, 'search', 14), h(doc, 'span', { text: t('top.search.field', null, 'simple') })
        ]),
        h(doc, 'button', { class: 'top-button simple-only simple-help', type: 'button', 'data-help': 'simple.help', 'aria-haspopup': 'menu', text: t('simple.help') }),
        viewSwitch('simple-only'),
        // Tablet and phone: what the bar has no room for (help text L, touch.more).
        h(doc, 'button', { class: 'top-button more-button touch-only simple-only', type: 'button', 'aria-label': t('touch.more'), title: t('touch.more'), 'aria-haspopup': 'menu', 'data-help': 'touch.more' }, [ui.icon(doc, 'more', 18)]),
        // Pro on a phone (board phone-02): the rest of the transport, the
        // project panel and the grid's Layout and Order; the style sheet shows it only there.
        h(doc, 'button', { class: 'top-button pro-more pro-only', type: 'button', 'aria-label': t('touch.more'), title: t('touch.more'), 'aria-haspopup': 'menu', 'data-help': 'touch.more' }, [ui.icon(doc, 'more', 18)])
      ]);
    }

    // ---- transport
    // cls: the readout's own class; its help id's last part if left out.
    // spec: gives the number the help card puts into real units, as
    // "speed:6" (help-model.js).
    // The hover's figures for a tempo: the beat, and the speeds it takes in
    // turn on the song's machine (help text transport.tempo, simple.tempo).
    function tempoSpec(song, bpm, pro, pace) {
      var core = App.core;
      var speeds = !(bpm > 0) ? [] : pro ? (pace || core.songPace(song)).speeds : core.tempoSpeeds(song, bpm);
      if (!speeds.length) return 'tempo:' + bpm;
      if (!pro) return 'tempo-pro:' + [bpm].concat(speeds).join(',');
      var rate = Math.round(core.rateOf(song) * 100) / 100;
      return 'tempo-run:' + [bpm, song.rowsPerBeat > 0 ? song.rowsPerBeat : 4, rate].concat(speeds).join(',');
    }
    // The position readout's two ways (UIX-026): bar.beat, then position, pattern and row.
    var positionBar = h(doc, 'span', { class: 'readout-bar' });
    var positionSub = h(doc, 'span', { class: 'readout-sub' });
    var positionBoth = h(doc, 'span', { class: 'readout-both' }, [positionBar, positionSub]);
    // Where the tempo cannot be played exactly the box's hover help is transport.tempo-about (help text BO, 7 December 2026),
    // with the tempo asked for and the tempo played; otherwise its own help, as before.
    function tempoAboutHelp(box, paceOf) {
      var own = box.getAttribute('data-help');
      updates.push(function (state) {
        var about = model.tempoAbout(state.song, paceOf(state));
        if (about) {
          box.setAttribute('data-help', 'transport.tempo-about');
          box.setAttribute('data-help-values', JSON.stringify({ n: String(about.n), exact: String(about.exact) }));
        } else {
          box.setAttribute('data-help', own);
          box.removeAttribute('data-help-values');
        }
      });
      return box;
    }
    // The tempo box is live (D0k, 15 December 2026): while the song plays it shows the tempo in force at the
    // place playing, changing where the song changes tempo, as the position does; stopped, the tempo at the
    // cursor. Simple's box and Pro's.
    // Five readouts ask on every row played: one keeper works it out once (write-tools-model.js paceKeeper).
    var paceKept = ui.writeTools.paceKeeper();
    updates.push(function (state, changed) { paceKept.tell(changed); });
    function paceHere(state) { return paceKept.paceHere(state); }
    function tempoHere(state) { return paceKept.tempoHere(state); }

    var speedRate = h(doc, 'span', { class: 'speed-rate' });
    // A readout whose words end with dots where the bar is short (Where on a tablet): the bar folds other items into
    // its More rather than leave them cut (data-fold-clip; ruling of 22 December 2026).
    function clipFolds(box) { box.querySelector('.readout-value').setAttribute('data-fold-clip', ''); return box; }
    function readout(labelKey, help, value, cls, extra, spec) {
      var v = h(doc, 'span', { class: 'readout-value' });
      var box = h(doc, 'div', { class: 'readout ' + (cls || help.split('.')[1]), 'data-help': help }, [h(doc, 'span', { class: 'readout-label', text: t(labelKey) }), v]);
      var shownText = null;
      updates.push(function (state) {
        // Written only when it changed: the bar is updated on every row played (optimisation review A1).
        var text = value(state);
        if (text !== shownText || (extra && extra.parentNode !== v)) {
          v.textContent = text;
          if (extra) v.appendChild(extra);
          shownText = text;
        }
        if (extra === speedRate) {
          speedRate.textContent = t('transport.speed.rate', { rate: model.rateText(state.song) });
          box.setAttribute('data-help-values', JSON.stringify({ hz: model.rateText(state.song) }));
        }
        if (spec) box.setAttribute('data-help-spec', spec(state));
      });
      return box;
    }

    // Octave and Step in one small box for where the row has no room for the two (layout.md 3, the play bar:
    // "4 · 1", their names in its hover and its name, a click opens both). The row's fold level shows it and hides
    // the two (src/ui/fold-orders.js 'play-bar').
    function compactReadout() {
      var v = h(doc, 'span', { class: 'readout-value' });
      var box = h(doc, 'button', { class: 'readout compact pro-only', type: 'button', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'data-help': 'transport.octave-step' },
        [h(doc, 'span', { class: 'readout-label', text: t('transport.octave') }), v]);
      var open = null;
      function parts(state) { return [state.octave, state.step]; }
      updates.push(function (state) {
        v.textContent = parts(state).join(' \u00b7 ');
        box.setAttribute('aria-label', t('transport.octave-step', { octave: state.octave, step: state.step }));
        box.setAttribute('data-help-values', JSON.stringify({ octave: state.octave, step: state.step }));
      });
      box.addEventListener('click', function () {
        if (open && open.isOpen()) { open.close(false); return; }
        var state = store.state;
        open = ui.popover(box, {
          role: 'dialog', label: t('transport.compact.title'), cls: 'compact-pop',
          build: function () {
            return [['transport.octave', String(state.octave)], ['transport.step', String(state.step)]].map(function (r) {
              return h(doc, 'div', { class: 'compact-row', 'data-help': r[0] }, [h(doc, 'span', { class: 'readout-label', text: t(r[0]) }), h(doc, 'span', { class: 'readout-value', text: r[1] })]);
            });
          }
        });
      });
      return box;
    }

    // Simple's top bar (help text N.2): Where, Tempo, Key and Made for, in
    // plain words with numbers from 1 and no hex.
    function simpleWhere(state) {
      var playing = state.playRow !== null;
      var w = ui.simpleModel.where(state.song, playing ? state.playPosition : state.position, playing ? state.playRow : state.row);
      return t('simple.where.value', { block: w.name || t('simple.block-default', { n: w.number }), n: w.bar });
    }
    function simpleKey(state) {
      // A key the song's file never held is not made up (ruling of 6 December 2026).
      if (state.song.keyUnknown) return t('simple.key.not-set');
      var k = ui.simpleModel.keyName(state.song.key);
      return t('simple.key.value', {
        key: t('simple.key.' + k.mode, { note: k.note }),
        mood: t(k.mode === 'minor' ? 'simple.key.sad' : 'simple.key.happy')
      });
    }
    function simpleMachine(state) {
      var m = state.song.target.machine;
      return ui.hasString('simple.machine.' + m) ? t('simple.machine.' + m) : t('machine.' + m);
    }
    function lockIcon() {
      var lock = h(doc, 'span', { class: 'lock', role: 'img', 'aria-label': t('simple.scale-lock'), 'data-help': 'simple.scale-lock' }, [ui.icon(doc, 'lock', 12)]);
      // Lit while scale lock is on, faint while it is off.
      updates.push(function (state) { lock.classList.toggle('off', state.song.scaleLock !== true); });
      return lock;
    }

    // The Keys selector (UIX-042, layout.md 10): what the keys do, one labelled box after Play in Simple and Pro.
    // Try out and Write are the store's choice (keys; Write is what was called Edit mode); Record is the recorder's own
    // state, in Simple (into the chosen part) and Pro (into the channel at the cursor; BGN-010). The choice is app state:
    // never in a song, a project file or an export. A phone shows the current choice as one button that opens the choices.
    var KEYS = ['try', 'write', 'record'];
    function keysCurrent(state) { return state.recording !== null ? 'record' : state.keys; }
    function keysChoose(which) {
      if (which === 'record') { recorder.toggle(); return; }
      if (store.state.recording !== null) recorder.toggle();
      store.set({ keys: which });
    }
    function keysSelector() {
      var buttons = {};
      var group = h(doc, 'div', { class: 'segments keys-group', role: 'radiogroup', 'aria-label': t('keys.box') });
      KEYS.forEach(function (k) {
        var attrs = {
          class: 'segment keys-choice keys-' + k + (k === 'record' ? ' recording-anchor' : ''), type: 'button', role: 'radio', 'aria-checked': 'false',
          'data-keys': k, 'data-help': 'keys.' + k, on: { click: function () { keysChoose(k); } }
        };
        var kids = k === 'try' ? [] : [h(doc, 'span', { class: 'keys-dot', 'aria-hidden': 'true' })];
        kids.push(h(doc, 'span', { text: t('keys.' + k) }));
        buttons[k] = h(doc, 'button', attrs, kids);
        group.appendChild(buttons[k]);
      });
      var label = h(doc, 'span', { class: 'keys-label', text: t('keys.box') });
      var current = h(doc, 'button', { class: 'segment keys-current', type: 'button', 'aria-haspopup': 'menu', 'data-help': 'keys.box' });
      var pop = null;
      current.addEventListener('click', function () {
        if (pop && pop.isOpen()) { pop.close(true); return; }
        pop = ui.popover(current, {
          role: 'menu', label: t('keys.box'), cls: 'menu-list keys-menu', align: 'left',
          build: function (close) {
            return KEYS.map(function (k) {
              return h(doc, 'button', {
                class: 'menu-item keys-menu-' + k, type: 'button', role: 'menuitemradio', 'aria-checked': String(keysCurrent(store.state) === k), 'data-help': 'keys.' + k,
                on: { click: function () { close(false); keysChoose(k); } }
              }, [h(doc, 'span', { class: 'menu-label', text: t('keys.' + k) })]);
            });
          }
        });
      });
      updates.push(function (state) {
        var now = keysCurrent(state);
        KEYS.forEach(function (k) {
          buttons[k].setAttribute('aria-checked', String(now === k));
          buttons[k].classList.toggle('recording-on', k === 'record' && now === 'record');
          if (k === 'record') {
            // As the Record button did: while it is going its name is Stop recording.
            var rec = state.recording === 'on' || state.recording === 'count';
            if (rec) { buttons[k].setAttribute('aria-label', t('record.stop')); ui.setTip(buttons[k], t('record.stop')); } else { buttons[k].removeAttribute('aria-label'); buttons[k].removeAttribute('title'); }
          }
        });
        // On a screen with nowhere to write (Instrument Studio, Sounds) the keys only play, whatever the choice: the
        // box stays as it is and its hover help says so (the one input path's rule, interact.js noteDoes).
        var playsOnly = (state.view === 'pro' && state.stage === 'sound') || (state.view === 'simple' && state.stage === 'sounds');
        KEYS.forEach(function (k) { buttons[k].setAttribute('data-help', playsOnly ? 'keys.plays-only' : 'keys.' + k); });
        current.setAttribute('data-help', playsOnly ? 'keys.plays-only' : 'keys.box');
        current.textContent = t('keys.' + now);
        current.setAttribute('data-keys', now);
        current.setAttribute('aria-label', t('keys.box') + ': ' + t('keys.' + now));
      });
      // The keyboard button (board desktop-215b): shows the keyboard dock or hides it, as Alt+K does.
      keyboardButton = h(doc, 'button', {
        class: 'segment keys-keyboard', type: 'button', 'aria-pressed': 'false', 'aria-label': t('keyboard.button'), title: t('keyboard.button'),
        'data-help': 'keyboard.button', on: { click: function () { toggleKeys(); } }
      }, [ui.icon(doc, 'keyboard', 16)]);
      return h(doc, 'div', { class: 'keys-box', role: 'group', 'aria-label': t('keys.box') }, [label, group, current, keyboardButton]);
    }

    var playMore = null;          // the play bar's More (what the bar has no room for)
    var playFoldEngine = null;    // the play bar's fold engine (a tablet's own More lists what it folded)
    function transportBar() {
      var keysBox = keysSelector();
      // The play bar's More (layout.md 3): what the bar has no room for at the Text size chosen; shown only while
      // something is folded.
      playMore = ui.foldMark(ui.foldMoreButton(doc), 'more');
      playMore.classList.add('play-more', 'fold-idle');
      var countIn = h(doc, 'span', { class: 'count-in', role: 'status', hidden: true });
      var metronome = h(doc, 'button', {
        class: 'pill simple-only metronome', type: 'button', 'aria-pressed': 'false', 'data-help': 'simple.metronome', text: t('simple.metronome'),
        on: { click: function () { store.set({ metronome: !store.state.metronome }); if (store.state.metronome) click(true); } }
      });
      updates.push(function (state) {
        countIn.hidden = state.recording !== 'count';
        countIn.textContent = state.recording === 'count' ? t('record.count', { n: Math.max(1, state.countBeat) }) : '';
        metronome.setAttribute('aria-pressed', String(state.metronome));
        metronome.classList.toggle('on', state.metronome);
      });
      var chipValue = h(doc, 'span', { class: 'chip-value' });
      var channelsLabel = h(doc, 'span', { class: 'channels-label' });
      var channelsBars = h(doc, 'div', { class: 'channels-bars' });
      var level = h(doc, 'div', { class: 'level pro-only', role: 'img', 'aria-label': t('top.level') });
      updates.push(function (state) {
        var target = state.song.target;
        // The chip's type, the separator and the machine are each their own span: short of room the box shows the
        // machine's short name alone (layout.md 3, the play bar).
        var chipName = t('chip.' + target.chipType[0]), machineName = t('machine.' + target.machine);
        var chipFull = t('top.chip.value', { chip: chipName, machine: machineName });
        var at = chipFull.indexOf(chipName), mAt = chipFull.lastIndexOf(machineName);
        ui.clear(chipValue);
        if (at === 0 && mAt > chipName.length - 1) {
          chipValue.appendChild(h(doc, 'span', { class: 'chip-long', text: chipFull.slice(0, mAt) }));
          chipValue.appendChild(h(doc, 'span', { class: 'chip-machine', text: chipFull.slice(mAt) }));
        } else chipValue.textContent = chipFull;
        var real = App.core.songChips.channelCount(state.song);
        var extra = (state.song.parts || []).length;
        channelsLabel.textContent = extra ? t('transport.channels.virtual', { real: real, virtual: extra }) : t('transport.channels', { real: real });
        ui.clear(channelsBars);
        ui.clear(level);
        for (var c = 0; c < real; c++) {
          channelsBars.appendChild(h(doc, 'span', { style: 'background: ' + partColour(c) }));
          // The meters move when playing is built; until then they rest at nothing.
          level.appendChild(h(doc, 'span', { class: 'level-bar' }));
        }
      });
      var play = iconButton('play', '', { cls: 'lg', size: 16, help: 'transport.play', click: function () { transport.toggle(); } });
      var loop = iconButton('loop', t('transport.loop'), { cls: 'lg', size: 16, help: 'transport.loop', click: function () { store.set({ loop: !store.state.loop }); } });
      var follow = iconButton('follow', t('transport.follow'), { cls: 'lg pro-only', size: 16, help: 'transport.follow', click: function () { store.set({ follow: !store.state.follow, followPaused: false }); } });
      updates.push(function (state) {
        // The same control, worded for each view (simple-mode.md 3).
        var loopLabel = t('transport.loop');
        loop.setAttribute('aria-label', loopLabel);
        ui.setTip(loop, loopLabel);
        loop.setAttribute('data-help', state.view === 'simple' ? 'simple.repeat' : 'transport.loop');
        var label = t(state.playing ? 'transport.playing' : 'transport.play');
        play.setAttribute('aria-label', label);
        ui.setTip(play, label);
        play.setAttribute('aria-pressed', String(state.playing));
        play.classList.toggle('playing-on', state.playing);
        loop.setAttribute('aria-pressed', String(state.loop));
        loop.classList.toggle('on', state.loop);
        follow.setAttribute('aria-pressed', String(state.follow));
        follow.classList.toggle('on', state.follow);
      });
      // Undo and redo: lit only when there is a step to take back or put back.
      var undo = iconButton('undo', t('top.undo'), { cls: 'lg', size: 16, help: 'top.undo', click: function () { store.undo(); } });
      var redo = iconButton('redo', t('top.redo'), { cls: 'lg', size: 16, help: 'top.redo', click: function () { store.redo(); } });
      updates.push(function () {
        undo.disabled = !store.canUndo();
        redo.disabled = !store.canRedo();
      });
      // Stop does something while music plays, or when the cursor is away
      // from the start of the song (a second press goes back there); with
      // nothing to do it is shown disabled and says why (UIX-023).
      var stop = iconButton('stop', t('transport.stop'), { cls: 'lg', size: 16, help: 'transport.stop', click: function () { transport.stop(); } });
      updates.push(function (state) {
        var useful = ui.transportModel.stopUseful(state);
        stop.disabled = !useful;
        var label = useful ? t('transport.stop') : t('transport.stop.idle');
        ui.setTip(stop, label);
      });
      return h(doc, 'div', { class: 'transport', role: 'toolbar', 'aria-label': t('transport.label') }, [
        ui.foldMark(undo, 'undo'),
        ui.foldMark(redo, 'redo'),
        h(doc, 'span', { class: 'gap' }),
        stop,
        play,
        keysBox,
        ui.foldMark(loop, 'loop'),
        ui.foldMark(follow, 'follow'),
        h(doc, 'span', { class: 'gap' }),
        readout('transport.position', 'transport.position', function (state) {
          // Where the music is while it plays; otherwise where the cursor is.
          var playing = state.playRow !== null;
          var position = playing ? state.playPosition : state.position;
          var row = playing ? state.playRow : state.row;
          // Both ways, in every layout (UIX-026): bar.beat, then position,
          // pattern and row in the smaller type of the boards.
          positionBar.textContent = t('layout.timeline.bar', { where: App.core.small.barText(state.song, position, row) }) + '  ';
          positionSub.textContent = t('transport.position.value', { pos: hex(position, 2), pattern: hex(state.song.positions[position], 2), row: hex(row, 2) });
          return '';
        }, 'position pro-only', positionBoth),
        // The machine's real frame rate, as the status bar shows it (ENG-011), in its own span: short of room the
        // bar drops it (still in the hover help, which is made from the speed).
        readout('transport.speed', 'transport.speed', function (state) { return String(state.song.speed); }, 'speed pro-only', speedRate, function (state) { return 'speed:' + state.song.speed; }),
        tempoAboutHelp(readout('transport.tempo', 'transport.tempo', function (state) { return model.tempoText(state.song, paceHere(state), tempoHere(state)); }, 'tempo pro-only', null, function (state) { return tempoSpec(state.song, tempoHere(state), true, paceHere(state)); }),
          paceHere),
        readout('transport.octave', 'transport.octave', function (state) { return String(state.octave); }, 'octave pro-only', null, function (state) { return 'octave:' + state.octave; }),
        readout('transport.step', 'transport.step', function (state) { return String(state.step); }, 'step pro-only', null, function (state) { return 'step:' + state.step; }),
        compactReadout(),
        clipFolds(readout('simple.where', 'simple.where', simpleWhere, 'simple-where simple-only')),
        tempoAboutHelp(readout('simple.tempo', 'simple.tempo', function (state) { return model.tempoText(state.song, paceHere(state), tempoHere(state)); }, 'simple-tempo simple-only', null,
          function (state) { return tempoSpec(state.song, tempoHere(state), false); }),
          paceHere),
        readout('simple.key', 'simple.key', simpleKey, 'simple-key simple-only', lockIcon()),
        metronome,
        countIn,
        h(doc, 'span', { class: 'grow' }),
        h(doc, 'button', { class: 'chip-button pro-only', type: 'button', title: t('top.chip.choose'), 'data-help': 'top.chip' }, [
          ui.icon(doc, 'chip', 16),
          h(doc, 'span', { class: 'chip-text' }, [h(doc, 'span', { class: 'readout-label', text: t('top.chip') }), chipValue]),
          ui.icon(doc, 'down', 14)
        ]),
        h(doc, 'div', { class: 'channels pro-only', 'data-help': 'transport.channels' }, [channelsLabel, channelsBars]),
        level,
        readout('simple.made-for', 'simple.made-for', simpleMachine, 'simple-made-for simple-only'),
        playMore
      ]);
    }

    // A small picture of a move's curve, W by H drawing units.
    function moveCurve(m, W, H) {
      var n = m.steps.length, hi = Math.max.apply(null, m.steps.map(Math.abs).concat([1]));
      var svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      svg.setAttribute('class', 'move-curve');
      svg.setAttribute('aria-hidden', 'true');
      var d = '';
      m.steps.forEach(function (v, i) { d += (i ? 'L' : 'M') + (n === 1 ? 0 : i / (n - 1) * W).toFixed(1) + ' ' + (H / 2 - v / hi * (H / 2 - 1)).toFixed(1); });
      if (n === 1) d += 'L' + W + ' ' + (H / 2 - m.steps[0] / hi * (H / 2 - 1)).toFixed(1);
      var path = doc.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', d);
      svg.appendChild(path);
      return svg;
    }
    // A menu item run from a button of the page, so that the two cannot differ (B5).
    function runMenu(id) {
      if (!commands || !commands.menuBar) return;
      commands.menuBar().then(function (menus) {
        if (!menus.run(id) && id === 'pattern.new') store.set({ notice: t('menu.full') });
      });
    }
    // A new instrument at the end of the list, chosen, as the Sound stage's own New does.
    function addInstrument() {
      if (store.state.song.samples.length >= App.core.SONG_LIMITS.samples) { store.set({ notice: t('project.instruments-full', { n: App.core.SONG_LIMITS.samples }) }); return; }
      App.load('instrument').then(function () {
        var made = App.presets.instrumentChips.make('pluck');
        made.name = '';
        // The new one takes the lowest free id (FMT-033) and is chosen by it.
        var id = null;
        store.edit(function (sg) { id = App.core.instrumentAdd(sg, made); return true; }, null, 'studio.step.new');
        if (id !== null) store.set({ instrument: id });
      }, function (e) { store.set({ notice: e && e.message ? e.message : String(e) }); });
    }
    // ---- project panel (left)
    // On a tablet the sections fold (board tablet-33): each head shows its count and a chevron and opens or closes its list.
    var sectionOpen = { order: false, instruments: false, arpeggios: false, moves: true };
    var sectionParts = {};
    function sectionHead(key, help, add, id) {
      var count = h(doc, 'span', { class: 'section-count' });
      var head = h(doc, 'div', { class: 'section-head', 'data-section': id });
      var fold = function () { if (store.state.layoutClass !== 'tablet') return; sectionOpen[id] = !sectionOpen[id]; foldSections(); };
      var title = h(doc, 'span', { class: 'section-title section-fold', 'data-help': help, text: t(key),
        on: { click: fold, keydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fold(); } } } });
      head.appendChild(title);
      head.appendChild(count);
      head.appendChild(h(doc, 'span', { class: 'section-chevron', 'aria-hidden': 'true' }, [ui.icon(doc, 'right', 14)]));
      head.appendChild(iconButton('plus', t('project.add'), add ? { cls: 'sm', help: 'project.add', click: add } : { cls: 'sm', disabled: true, help: 'project.add' }));
      sectionParts[id] = { head: head, title: title, count: count, body: null };
      return head;
    }
    function foldSections() {
      Object.keys(sectionParts).forEach(function (id) {
        var p = sectionParts[id], open = !!sectionOpen[id];
        p.head.setAttribute('data-open', String(open));
        if (store.state.layoutClass === 'tablet') { p.title.setAttribute('role', 'button'); p.title.setAttribute('tabindex', '0'); p.title.setAttribute('aria-expanded', String(open)); }
        else { p.title.removeAttribute('role'); p.title.removeAttribute('tabindex'); p.title.removeAttribute('aria-expanded'); }
        if (p.body) p.body.setAttribute('data-open', String(open));
      });
    }
    function sectionBody(id, el) { el.setAttribute('data-section-body', id); sectionParts[id].body = el; return el; }

    function projectPanel() {
      var order = h(doc, 'div', { class: 'song-order' });
      var orderFollowed = -1;   // the position the list last brought into sight while playing
      // A hand move on the list while the song plays pauses following (UIX-028); a drag is an edit and does not.
      ui.onHandScroll(order, function () { ui.pauseFollow(store); }, { touch: function () { return !ui.interact.dragging(); } });
      var orderIa = null;
      // A double click on a position shows that pattern: the song goes there, the grid has the keyboard.
      order.addEventListener('dblclick', function (e) {
        var el = e.target.closest ? e.target.closest('.order-item') : null;
        var i = el ? Array.prototype.indexOf.call(order.children, el) : -1;
        if (i < 0) return;
        e.preventDefault();
        if (store.state.position !== i) store.set({ position: i, row: 0 });
        var g = root.querySelector('.tracker-grid, [role="grid"]');
        if (g && g.focus) g.focus();
      });
      var instruments = h(doc, 'div', { class: 'list' });
      var arpeggios = h(doc, 'div', { class: 'list' });
      var movesList = h(doc, 'div', { class: 'list moves-list' });
      // A project list's choice, clipboard, keys, drag and menu (docs/design/interaction.md 1.1 to
      // 1.5, section 2), for the instruments, arpeggios and moves lists: a plain click still shows
      // the item and chooses it alone; Shift+click, Ctrl+click and the list's Choose switch (on its
      // heading) change the choice only; Ctrl+A and Esc. Copy takes the chosen items; Paste puts
      // copies after the last chosen item (else after the item shown, else at the end) and
      // Duplicate straight after the chosen items, as far as the song's limit. Up and Down move the
      // chosen items one place (as Move up and Move down on the menu); a drag moves them (Ctrl
      // copies, Esc cancels); Delete and Cut remove them, asking first when notes use them (the
      // last instrument stays). Every note, cell and kit drum that uses a moved item is renumbered
      // in the same undo step (src/core/list-items.js), so the song plays exactly as before; the
      // choice, the item shown and the item picked up follow their items.
      // o: { view, root, prefix ('i', 'a', 'm'), kind (the list's and the clipboard's: instruments,
      //   arpeggios, moves) and field (the clipboard's), of(song) -> the song's array, first (the
      //   first index the list can show), limit, full() (the list is full), show(i) (a plain click),
      //   open(i) (a double click), renameKey, rename (the name button's selector once opened),
      //   dropOut(e, i) (an item let go outside the list: true where something took it) }
      function projectList(o) {
        var chosen = [];
        var anchor = null;
        var first = o.first || 0;
        var core = App.core;
        function built() { return typeof core.moveItems === 'function' && typeof core.insertItems === 'function'; }
        function count() { return (o.of(store.state.song) || []).length; }
        function valid(i) { return i >= first && i < count(); }
        // The items the list shows, in order (the Tab's chord shapes are left out of the arpeggios).
        function shown() {
          return Array.prototype.map.call(o.root.querySelectorAll('[data-ia-item]'), function (el) { return Number(el.getAttribute('data-ia-item').slice(o.prefix.length)); });
        }
        function paint() {
          Array.prototype.forEach.call(o.root.querySelectorAll('[data-ia-item]'), function (el) {
            el.classList.toggle('ia-chosen', chosen.indexOf(Number(el.getAttribute('data-ia-item').slice(o.prefix.length))) !== -1);
          });
        }
        function set(list) {
          chosen = list.filter(valid).sort(function (a, b) { return a - b; });
          paint();
        }
        function now() { return chosen.filter(valid); }
        var swallow = false;   // the click that ends a drag is not a press
        function press(i, e) {
          if (swallow) { swallow = false; return; }
          var ia = ui.interact;
          var mode = ia.how(e, ia.chooseOn());
          var next = ia.pick(shown(), now(), anchor, i, mode);
          anchor = next.anchor;
          set(next.chosen);
          if (mode === 'only') o.show(i);
        }
        // What the screen holds by an item's number follows it: the item shown or open, the
        // instrument a move was opened with, and what Alt+click picked up (interaction.md 1.10).
        // An instrument is held by its id, which a change keeps (FMT-033): only one deleted is
        // followed, to the one now at its place. held: what the screen held before the change.
        function follow(map, held) {
          var st = store.state;
          var to = function (i) { return typeof i === 'number' && i >= 0 && i < map.length ? map[i] : i; };
          var near = function (i, n) { return n > 0 ? Math.max(first, Math.min(i, n - 1)) : null; };
          var patch = {};
          var picked = held.picked ? JSON.parse(JSON.stringify(held.picked)) : null;
          if (o.kind === 'instruments') {
            var has = function (id) { return core.instrumentPlace(st.song, id) !== -1; };
            if (typeof held.instrument === 'number') patch.instrument = core.keptInstrument(held.list, st.song, held.instrument);
            if (typeof held.moveFor === 'number') patch.moveFor = has(held.moveFor) ? held.moveFor : null;
            if (picked && typeof picked.sample === 'number' && !has(picked.sample)) delete picked.sample;
          } else if (o.kind === 'arpeggios') {
            if (typeof st.arpeggio === 'number') patch.arpeggio = to(st.arpeggio) === -1 ? (near(st.arpeggio, st.song.ornaments.length) || 1) : to(st.arpeggio);
          } else {
            if (typeof st.move === 'number') patch.move = to(st.move) === -1 ? null : to(st.move);
            if (picked && Array.isArray(picked.effects)) picked.effects.forEach(function (fx) {
              if ((fx.type === 'move' || fx.type === 'buzzMove') && fx.move > 0 && fx.move <= map.length) fx.move = map[fx.move - 1] === -1 ? 0 : map[fx.move - 1] + 1;
            });
          }
          if (picked) patch.picked = picked;
          store.set(patch);
        }
        // One change to the list as one undo step; fn(song) -> { changed, map, unsure } from
        // list-items.js. The choice is `pick(map)` after it (default: the same items, followed).
        function change(fn, pick) {
          if (!built()) return false;
          var out = null;
          var before = now();
          var was = store.state;
          // The instruments' ids as they stand, for what the screen holds by an instrument's id.
          var list = { samples: (was.song.samples || []).map(function (x, i) { return { id: core.instrumentIdAt(was.song, i) }; }) };
          var held = { instrument: was.instrument, moveFor: was.moveFor, picked: was.picked ? JSON.parse(JSON.stringify(was.picked)) : null, list: list };
          var done = store.edit(function (sg) { out = fn(sg); return !!(out && out.changed); });
          if (!done || !out) return false;
          follow(out.map, held);
          set(pick ? pick(out) : core.mapIndices(out.map, before));
          if (out.unsure) {
            var said = t('list.unsure');
            store.set({ notice: said, noticeAction: { notice: said, label: t('top.undo'), run: function () { store.undo(); } } });
          }
          return true;
        }
        // Where Paste puts copies: after the last chosen item, else after the item shown, else at the end.
        function pastePlace() {
          var list = now();
          if (list.length) return list[list.length - 1] + 1;
          var c = o.current ? o.current() : null;
          return typeof c === 'number' && valid(c) ? c + 1 : count();
        }
        // Puts copies in at `at`, one undo step, the copies chosen; false when the list is full.
        function add(items, at) {
          var room = o.limit - count();
          if (room <= 0) { if (o.full) o.full(); return false; }
          var put = items.slice(0, room);
          if (!put.length) return false;
          return change(function (sg) { return core.insertItems(sg, o.kind, at, put); }, function (out) {
            var made = [];
            for (var k = 0; k < out.count; k++) made.push(out.at + k);
            return made;
          });
        }
        function copies() { var list = o.of(store.state.song) || []; return now().map(function (i) { return list[i]; }); }
        // Moves the chosen items to the gap before item `gap` of the list as it is.
        function moveTo(gap) {
          var moving = now();
          if (!moving.length) return false;
          var to = 0;
          for (var k = 0; k < count(); k++) if (k < gap && moving.indexOf(k) === -1) to += 1;
          return change(function (sg) { return core.moveItems(sg, o.kind, moving, to); });
        }
        function nudge(by) {
          var moving = now();
          if (!moving.length) return false;
          return change(function (sg) { return core.nudgeItems(sg, o.kind, moving, by < 0 ? -1 : 1); });
        }
        function canNudge(by) {
          var list = now();
          if (!list.length) return false;
          return by < 0 ? list[0] > first : list[list.length - 1] < count() - 1;
        }
        // The name of an item as the list shows it (the question names it so).
        function nameOf(i) {
          var el = o.root.querySelector('[data-ia-item="' + o.prefix + i + '"] .list-name');
          return el ? el.textContent : String(i);
        }
        function lastInstrument(list) { return o.kind === 'instruments' && list.length >= count(); }
        // Delete and Cut: removed at once when no note uses them, else after the question
        // (help text BM); the last instrument stays.
        function remove() {
          var list = now();
          if (!list.length || !built()) return false;
          if (lastInstrument(list)) { store.set({ notice: t('list.last') }); return true; }
          var go = function () { return change(function (sg) { return core.deleteItems(sg, o.kind, list); }, function () { return []; }); };
          var n = core.itemUseCount(store.state.song, o.kind, list);
          if (!n) return go();
          var body = o.kind === 'arpeggios' ? 'list.remove.ask.body.arpeggio' : (o.kind === 'moves' ? 'list.remove.ask.body.move' : (n === 1 ? 'list.remove.ask.body.one' : 'list.remove.ask.body'));
          // The question is the dialogs group's, loaded on first use.
          App.load('dialogs').then(function () {
            return ui.askRemove(root, { title: t('list.remove.ask.title', { name: list.map(nameOf).join(', ') }), body: t(body, { n: n }), cls: 'list-remove' });
          }).then(function (answer) { if (answer === 'remove') go(); }, function (e) { store.set({ notice: e && e.message ? e.message : String(e) }); });
          return true;
        }
        ui.interact.register(o.view, {
          root: o.root, axis: 'y',
          probe: function () {
            var els = o.root.querySelectorAll('[data-ia-item]');
            // A grid step is one item: from the top of one to the top of the next (the gap between them included).
            var step = els.length > 1 ? els[1].getBoundingClientRect().top - els[0].getBoundingClientRect().top : (els.length ? els[0].getBoundingClientRect().height : 0);
            return {
              axis: 'y', unit: 1, step: step,
              chosen: now().map(function (i) { return o.prefix + i; }),
              // t: the item's place; p: what it is (its name), so a move that only reorders the list shows.
              items: shown().map(function (i) { var x = (store.state.song[o.field] || [])[i]; return { id: o.prefix + i, t: i, p: x && typeof x.name === 'string' ? x.name : '', len: 1 }; })
            };
          },
          selectAll: function () { var all = shown(); anchor = all.length ? all[0] : null; set(all); },
          choose: function (ids) { set(ids.map(function (id) { return Number(id.slice(o.prefix.length)); })); },
          clear: function () { if (!now().length) return false; set([]); return true; },
          copy: function () {
            if (!now().length) return null;
            var data = {};
            data[o.field] = copies().map(function (x) { return JSON.parse(JSON.stringify(x)); });
            return { kind: o.kind, data: data };
          },
          paste: function (c) { return !!(c && c.kind === o.kind && c.data && c.data[o.field] && c.data[o.field].length) && add(c.data[o.field], pastePlace()); },
          duplicate: function () { var list = now(); return list.length ? add(copies(), list[list.length - 1] + 1) : false; },
          remove: remove,
          nudge: nudge,
          // The last instrument's Remove is shown unavailable (section 2).
          can: function (rule) { return !((rule === 'remove' || rule === 'cut') && lastInstrument(now())); }
        });
        // ---- the drag (1.2): a press on an item and a move past the drag distance moves the
        // chosen items (the item pressed chosen first, alone or, with Ctrl, added); the gap they
        // will land in is marked; Ctrl copies; Esc cancels. A touch press is the long press's (its
        // menu has Move up and Move down). Let go outside the list: o.dropOut (an instrument onto a
        // channel's head).
        var DRAG_PX = 4;   // [P: Windows' drag distance SM_CXDRAG, 4 px], as the order list
        var held = null;   // { i, x, y, ctrl }
        var drag = null;   // { session, gap }
        var dropMark = null;
        function markDrop(place) {
          if (dropMark) { dropMark.classList.remove('ia-drop-before', 'ia-drop-after'); dropMark = null; }
          if (!place) return;
          dropMark = place.el;
          dropMark.classList.add(place.after ? 'ia-drop-after' : 'ia-drop-before');
        }
        // The gap under the pointer: before or after the item it is over (by its middle).
        function placeUnder(e) {
          var el = doc.elementFromPoint ? doc.elementFromPoint(e.clientX, e.clientY) : null;
          var it = el && el.closest ? el.closest('[data-ia-item]') : null;
          if (!it || !o.root.contains(it)) return null;
          var b = it.getBoundingClientRect();
          var i = Number(it.getAttribute('data-ia-item').slice(o.prefix.length));
          var after = e.clientY > b.top + b.height / 2;
          return { el: it, after: after, gap: after ? i + 1 : i };
        }
        o.root.addEventListener('pointerdown', function (e) {
          held = null;
          if (e.button !== 0 || e.pointerType === 'touch') return;
          var it = itemAt(e.target);
          if (it) held = { i: it.i, x: e.clientX, y: e.clientY, ctrl: !!(e.ctrlKey || e.metaKey) };
        });
        doc.addEventListener('pointermove', function (e) {
          if (!held) return;
          if (!(e.buttons & 1)) { held = null; return; }
          if (!drag) {
            if (Math.hypot(e.clientX - held.x, e.clientY - held.y) <= DRAG_PX || !built()) return;
            if (now().indexOf(held.i) === -1) { anchor = held.i; set(held.ctrl ? now().concat([held.i]) : [held.i]); }
            drag = { session: ui.interact.beginDrag({ kind: 'move', copies: true, cancel: function () { markDrop(null); drag = null; held = null; } }), gap: null };
          }
          drag.session.update(e);
          var place = placeUnder(e);
          drag.gap = place ? place.gap : null;
          markDrop(place);
        });
        doc.addEventListener('pointerup', function (e) {
          var p = held;
          held = null;
          if (!drag || !p) return;
          var d = drag;
          drag = null;
          var copying = d.session.copy();
          d.session.end();
          markDrop(null);
          swallow = true;
          var win = doc.defaultView;
          if (win) win.setTimeout(function () { swallow = false; }, 0);
          if (d.gap === null) { if (o.dropOut) o.dropOut(e, p.i); return; }
          if (copying) add(copies(), d.gap); else moveTo(d.gap);
        });
        doc.addEventListener('pointercancel', function () { held = null; if (drag) drag.session.cancel(); });
        // Its own Choose switch on its heading, as the order list's (touch only).
        var headSwitch = ui.interact.chooseSwitch(doc, store);
        function itemAt(target) {
          var el = target && target.closest ? target.closest('[data-ia-item]') : null;
          return el && o.root.contains(el) ? { el: el, i: Number(el.getAttribute('data-ia-item').slice(o.prefix.length)) } : null;
        }
        // Clicks the editor's name button once the stage it is on has drawn (it may load first).
        function rename(i) {
          o.open(i);
          var tries = 0;
          var win = doc.defaultView;
          var go = function () {
            var b = doc.querySelector(o.rename);
            if (b) { b.click(); return; }
            tries += 1;
            if (tries < 120 && win && win.requestAnimationFrame) win.requestAnimationFrame(go);
          };
          if (win && win.requestAnimationFrame) win.requestAnimationFrame(go); else go();
        }
        ui.interact.attachMenus(o.root, {
          view: o.view,
          itemAt: itemAt,
          current: function () {
            var c = itemAt(doc.activeElement);
            if (c) return c;
            var list = now();
            var i = list.length ? list[0] : (o.current ? o.current() : null);
            var el = i === null || i === undefined ? null : o.root.querySelector('[data-ia-item="' + o.prefix + i + '"]');
            return el ? { el: el, i: i } : null;
          },
          menu: function (ctx) {
            // A right click on an item not chosen chooses it alone first (the Edit rows act on it).
            if (now().indexOf(ctx.i) === -1) { anchor = ctx.i; set([ctx.i]); }
            var moving = built();
            return {
              view: o.view, label: ctx.el.getAttribute('aria-label') || ctx.el.textContent,
              own: [{ key: o.renameKey, cmd: 'rename', run: function () { rename(ctx.i); } },
                { key: 'list.move.up', cmd: 'list.move.up', help: 'list.move.up', run: moving && canNudge(-1) ? function () { nudge(-1); } : null },
                { key: 'list.move.down', cmd: 'list.move.down', run: moving && canNudge(1) ? function () { nudge(1); } : null }
              ].concat(o.extra ? o.extra(ctx.i) : [])
            };
          },
          main: function (ctx) { o.open(ctx.i); return true; }
        });
        return { press: press, has: function (i) { return chosen.indexOf(i) !== -1; }, head: headSwitch };
      }
      // Instruments: a plain click shows the instrument; it opens in its editor on the Sound stage.
      var instIa = projectList({
        view: 'project-lists', root: instruments, prefix: 'i', kind: 'instruments', field: 'samples',
        of: function (sg) { return sg.samples; }, limit: App.core.SONG_LIMITS.samples,
        full: function () { store.set({ notice: t('project.instruments-full', { n: App.core.SONG_LIMITS.samples }) }); },
        // A sound picked in the list is heard (interaction.md 1.9), unless Settings says not.
        show: function (i) {
          var id = App.core.instrumentIdAt(store.state.song, i);
          store.set({ instrument: id === -1 ? i : id, move: null });
          if (ui.interact.hearing() && transport && transport.sound && store.state.song.samples[i]) transport.sound({ note: 48, sample: id, volume: 15 }, 0);
        },
        open: function (i) { store.set({ instrument: model.idAt(store.state.song, i), move: null, view: 'pro', stage: 'sound', library: false, start: false }); },
        current: function () { return model.placeOf(store.state.song, store.state.instrument); },
        renameKey: 'studio.rename', rename: '.studio-name',
        // An instrument let go on a channel's head: that channel uses it (tracker.js takes it).
        dropOut: function (e, i) {
          var el = doc.elementFromPoint ? doc.elementFromPoint(e.clientX, e.clientY) : null;
          var head = el && el.closest ? el.closest('.tracker-ch[data-channel]') : null;
          if (!head || !win.CustomEvent) return false;
          head.dispatchEvent(new win.CustomEvent('instrument-drop', { detail: { sample: model.idAt(store.state.song, i) } }));
          return true;
        },
        // Save this sound as a WAV (SND-030): the instrument on a note, from its row's menu.
        extra: function (i) {
          var sample = store.state.song.samples[i];
          var nn = (i + 1).toString(16).toUpperCase();
          if (nn.length < 2) nn = '0' + nn;
          return [{ key: 'soundwav.menu', cmd: 'wav', run: sample ? function () {
            var name = sample.name || t('unnamed-instrument', { nn: nn });
            ui.interact.soundTool('soundWav', { doc: doc, store: store, view: 'pro', source: { kind: 'sample', name: name, sample: sample }, subValues: { nn: nn, sound: name } });
          } : null }];
        }
      });
      // Arpeggios (ornament 0, "no ornament", is never shown): a plain click opens it on the Chords stage.
      var arpOpen = function (i) { store.set({ arpeggio: i, view: 'pro', stage: 'chords', start: false }); };
      var arpIa = projectList({
        view: 'project-arpeggios', root: arpeggios, prefix: 'a', kind: 'arpeggios', field: 'ornaments', first: 1,
        of: function (sg) { return sg.ornaments; }, limit: App.core.SONG_LIMITS.ornaments,
        full: function () { App.load('chords').then(function () { store.set({ notice: t('arp.full', { n: App.core.SONG_LIMITS.ornaments - 1 }) }); }, function () { /* no notice */ }); },
        show: arpOpen, open: arpOpen,
        current: function () { return store.state.arpeggio; },
        renameKey: 'song.menu.rename', rename: '.arp-title-button'
      });
      // Moves (as many as the Moves list's plus button allows): a plain click edits it on the Sound stage.
      var moveOpen = function (i) { store.set({ move: i, moveFor: store.state.instrument, view: 'pro', stage: 'sound', library: false, start: false }); };
      var moveIa = projectList({
        view: 'project-moves', root: movesList, prefix: 'm', kind: 'moves', field: 'moves',
        of: function (sg) { return sg.moves; }, limit: 255,
        show: moveOpen, open: moveOpen,
        current: function () { return store.state.move; },
        renameKey: 'song.menu.rename', rename: '.studio-name[data-help="moves.list"]'
      });
      // Ornament 0 is always "no ornament", so the list starts at 1. The chord
      // shapes the Tab makes are its own to manage and are left out (they are
      // found by their shape, which the notation files know; a song with a
      // tab opens them first).
      // A chord shape of the Tab: shaped like one and named by its offsets, as the Tab names them.
      function madeByTab(shapeOf, ornament) {
        var shape = shapeOf(ornament);
        return !!shape && ornament.name === shape.offsets.join(' ');
      }
      function fillArpeggios(song) {
        var shapeOf = App.notation && App.notation.chordShape;
        if (!shapeOf && song.tab && song.ornaments.length > 1) {
          App.load('notation').then(function () { if (store.state.song === song) fillArpeggios(song); }, function () { /* the list stays as it is */ });
        }
        var arpEls = [];
        var shown = 0;
        song.ornaments.forEach(function (ornament, i) {
          if (i === 0 || (shapeOf && song.tab && madeByTab(shapeOf, ornament))) return;
          shown += 1;
          var chosen = i === store.state.arpeggio;
          arpEls.push(h(doc, 'button', {
            class: 'list-item' + (chosen ? ' selected' : '') + (arpIa.has(i) ? ' ia-chosen' : ''), type: 'button', 'data-help': 'project.arpeggios', 'aria-pressed': String(chosen), 'data-ia-item': 'a' + i,
            on: { click: function (e) { arpIa.press(i, e); } }
          }, [
            h(doc, 'span', { class: 'list-num', text: 'A' + hex(i, 1) }),
            h(doc, 'span', { class: 'list-name', text: ornament.name || t('unnamed-arpeggio', { nn: hex(i, 1) }) })
          ]));
        });
        if (!shown) arpEls.push(h(doc, 'p', { class: 'list-empty', text: t('no-arpeggios') }));
        // Drawn again in place, so the item with the keyboard stays on the page (dom.js fillKeyed).
        ui.fillKeyed(arpeggios, arpEls, 'data-ia-item');
      }
      // The Moves list (EDT-021; board desktop-51): each move with a small picture of its curve; a click edits it on the Sound stage.
      function fillMoves(state) {
        var song = state.song;
        var moveEls = [];
        (song.moves || []).forEach(function (m, i) {
          var chosen = state.move === i && state.moveFor === state.instrument;
          moveEls.push(h(doc, 'button', {
            class: 'list-item' + (chosen ? ' selected' : '') + (moveIa.has(i) ? ' ia-chosen' : ''), type: 'button', 'data-help': 'moves.list', 'aria-pressed': String(chosen), 'data-move': String(i), 'data-ia-item': 'm' + i,
            on: { click: function (e) { moveIa.press(i, e); } }
          }, [
            h(doc, 'span', { class: 'list-num', text: hex(i + 1, 2) }),
            h(doc, 'span', { class: 'list-name', text: m.name || t('moves.unnamed', { nn: hex(i + 1, 2) }) }),
            moveCurve(m, 56, 16)
          ]));
        });
        if (!(song.moves || []).length) moveEls.push(h(doc, 'p', { class: 'list-empty', text: t('moves.none') }));
        ui.fillKeyed(movesList, moveEls, 'data-ia-item');
      }
      function addMove() {
        var st = store.state;
        var count = (st.song.moves || []).length;
        if (count >= 255) return;
        var done = store.edit(function (sg) { sg.moves = sg.moves || []; sg.moves.push({ name: '', steps: [0, 2, 4, 2, 0, -2, -4, -2], loop: 0 }); return true; }, null, { id: 'moves.step.new' });
        if (done) store.set({ move: count, moveFor: store.state.instrument, view: 'pro', stage: 'sound', library: false, start: false });
      }
      updates.push(function () { foldSections(); });
      updates.push(function (state, changed) {
        if (!proReady()) return;
        var song = state.song;
        var all = !changed || changed.indexOf('song') !== -1;
        if (all) {
          sectionParts.order.count.textContent = String(song.positions.length);
          sectionParts.instruments.count.textContent = String(song.samples.length);
          sectionParts.arpeggios.count.textContent = String(Math.max(0, song.ornaments.length - 1));
          sectionParts.moves.count.textContent = '';
        }
        if (all || ['move', 'moveFor', 'instrument'].some(function (k) { return changed.indexOf(k) !== -1; })) fillMoves(state);
        // A position's own menu (interaction.md 1.5, section 2): Loop starts here, Loop ends here,
        // then Play from here and What is this? (choosing positions, and so their Edit rows, not yet).
        // The positions' choice, drag and clipboard (order-list.js, with Pro) once loaded.
        if (!orderIa && ui.orderList) {
          orderIa = ui.orderList.attach(order, store, doc);
          // Its own Choose switch (touch only, interaction.md section 3): on a phone the project
          // panel lies over the grid's tool row, so that row's switch cannot be reached from here.
          var orderHead = sectionParts.order.head;
          orderHead.insertBefore(ui.interact.chooseSwitch(doc, store), orderHead.lastChild);
        }
        var orderMenu = function (el, i, at) {
          var lp = ui.loopPlaces;
          var run = function (change) { return lp ? function () { lp.apply(store, change); } : null; };
          if (orderIa) orderIa.chooseForMenu(i);
          ui.interact.openItemMenu(el, {
            label: el.getAttribute('aria-label'), at: at, view: orderIa ? orderIa.view : null, edit: orderIa ? undefined : false,
            editWords: { remove: 'order.remove' },
            own: [
              { key: 'order.separate-copy', run: orderIa ? function () { orderIa.separate(i); } : null },
              { key: 'loop.start-position', run: run(function (sg) { return lp.startAt(sg, i, 0); }) },
              { key: 'loop.end-position', run: run(function (sg) { return lp.endAfter(sg, i, null); }) }
            ],
            play: orderIa ? orderIa.playRows(i) : [{ key: 'play.from-here', run: function () { ui.interact.playFrom(i, 0); } }]
          });
        };
        if (all || changed.indexOf('position') !== -1) {
          ui.clear(order);
          // The loop's start and end marked; right-click (or the menu key)
          // sets them on a position (EXP-014).
          var loop = App.core.loopOf(song);
          song.positions.forEach(function (patternIndex, i) {
            var loopCls = (loop.start.position === i ? ' loop-start' : '') + (loop.end.position === i ? ' loop-end' : '');
            var orderItem = order.appendChild(h(doc, 'button', {
              class: 'order-item' + (i === state.position ? ' selected' : '') + loopCls, type: 'button', 'data-help': 'project.song-order.item',
              title: t('project.song-order.item', { pos: hex(i, 2) }) + (song.patterns[patternIndex].name ? ' \u00b7 ' + song.patterns[patternIndex].name : ''),
              'aria-label': t('project.song-order.item', { pos: hex(i, 2) }) + (song.patterns[patternIndex].name ? ' \u00b7 ' + song.patterns[patternIndex].name : ''),
              'aria-current': i === state.position ? 'true' : undefined,
              text: hex(patternIndex, 2), 'data-ia-item': 'p' + i, on: {
                // Shift and Ctrl change the choice only (interaction.md 1.1).
                click: function (e) { if (!e.shiftKey && !e.ctrlKey && !e.metaKey && !ui.interact.chooseOn()) store.set({ position: i, row: 0 }); },
                contextmenu: function (e) { e.preventDefault(); orderMenu(orderItem, i, e.isTrusted && (e.clientX || e.clientY) ? { x: e.clientX, y: e.clientY } : null); },
                keydown: function (e) {
                  if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) { e.preventDefault(); e.stopPropagation(); orderMenu(orderItem, i, null); }
                }
              }
            }));
          });
          if (orderIa) orderIa.show();
        }
        // The playhead in the order list: the position playing (UIX-015).
        if (all || ['position', 'playPosition', 'playing'].some(function (k) { return changed.indexOf(k) !== -1; })) {
          var playingAt = state.playing && state.playPosition !== null && state.playPosition !== undefined ? state.playPosition : -1;
          Array.prototype.forEach.call(order.children, function (item, i) { item.classList.toggle('playing', i === playingAt); });
          // While it plays the list keeps the position playing in sight (UIX-028), once a position.
          if (playingAt !== -1 && playingAt !== orderFollowed && ui.following(state) && order.children[playingAt]) ui.keepItemInView(order.children[playingAt]);
          orderFollowed = playingAt;
        }
        if (all || changed.indexOf('instrument') !== -1) {
          var uses = model.sampleChannels(song);
          var instEls = [];
          song.samples.forEach(function (sample, i) {
            var id = App.core.instrumentIdAt(song, i);
            var colour = uses[id] === undefined ? 'var(--grid-empty)' : partColour(uses[id]);
            instEls.push(h(doc, 'button', {
              class: 'list-item' + (id === state.instrument ? ' selected' : '') + (instIa.has(i) ? ' ia-chosen' : ''), type: 'button', 'data-help': 'project.instrument.item',
              'aria-pressed': String(id === state.instrument), 'data-ia-item': 'i' + i,
              // A drag moves it in the list, or onto a channel's head uses it there (projectList).
              on: { click: function (e) { instIa.press(i, e); } }
            }, [
              // Numbered from 01, as the grid shows them (the model counts from 0).
              h(doc, 'span', { class: 'list-num', text: hex(i + 1, 2) }),
              h(doc, 'span', { class: 'list-dot', style: 'background: ' + colour }),
              h(doc, 'span', { class: 'list-name', text: sample.name || t('unnamed-instrument', { nn: hex(i + 1, 2) }) }),
              h(doc, 'span', { class: 'list-type', text: t('instrument.type.' + model.instrumentType(sample)) })
            ]));
          });
          if (!song.samples.length) instEls.push(h(doc, 'p', { class: 'list-empty', text: t('no-instruments') }));
          // Drawn again in place, so the item with the keyboard stays on the page (dom.js fillKeyed).
          ui.fillKeyed(instruments, instEls, 'data-ia-item');
        }
        if (all || changed.indexOf('arpeggio') !== -1) fillArpeggios(song);
      });

      // Project and Library (board desktop-44): the Library tab shows the
      // sound families here and the library on the Sound stage.
      var projectTab = h(doc, 'button', { class: 'panel-tab selected', type: 'button', role: 'tab', 'aria-selected': 'true', 'data-help': 'project.panel', text: t('project.tab.project'),
        on: { click: function () { store.set({ library: false }); } } });
      var libraryTab = h(doc, 'button', { class: 'panel-tab', type: 'button', role: 'tab', 'aria-selected': 'false', 'data-help': 'project.library', text: t('project.tab.library'),
        on: { click: function () { store.set({ library: true, stage: 'sound', start: false }); } } });
      var projectFind = h(doc, 'label', { class: 'find' }, [
        ui.icon(doc, 'search', 14),
        h(doc, 'input', { type: 'search', placeholder: t('project.find.field'), 'aria-label': t('project.find.label'), 'data-help': 'project.find', on: { input: function () { applyFind(); } } })
      ]);
      // What is typed in Search hides the rows of the four lists that do not hold it.
      function applyFind() {
        var q = projectFind.querySelector('input').value.trim().toLowerCase();
        [order, instruments, arpeggios, movesList].forEach(function (list) {
          Array.prototype.forEach.call(list.children, function (row) {
            if (row.tagName === 'P') return;
            row.hidden = !!q && (row.textContent + ' ' + (row.title || '')).toLowerCase().indexOf(q) === -1;
          });
        });
      }
      updates.push(function () { applyFind(); });
      var projectScroll = h(doc, 'div', { class: 'panel-scroll' }, [
        sectionHead('project.song-order', 'project.song-order', function () { runMenu('pattern.new'); }, 'order'), sectionBody('order', order),
        sectionHead('project.instruments', 'project.instruments', addInstrument, 'instruments'), sectionBody('instruments', instruments),
        sectionHead('project.arpeggios', 'project.arpeggios', function () {
          App.load('chords').then(function () { ui.addArpeggio(store); store.set({ view: 'pro', stage: 'chords', start: false }); }, function (e) { store.set({ notice: e && e.message ? e.message : String(e) }); });
        }, 'arpeggios'), sectionBody('arpeggios', arpeggios),
        sectionHead('moves.list', 'moves.list', addMove, 'moves'), sectionBody('moves', movesList)
      ]);
      sectionParts.instruments.head.insertBefore(instIa.head, sectionParts.instruments.head.lastChild);
      sectionParts.arpeggios.head.insertBefore(arpIa.head, sectionParts.arpeggios.head.lastChild);
      sectionParts.moves.head.insertBefore(moveIa.head, sectionParts.moves.head.lastChild);
      foldSections();
      var full = h(doc, 'div', { class: 'project-full', role: 'document', 'aria-label': t('project.panel') }, [
        h(doc, 'div', { class: 'project-tablet-head' }, [
          h(doc, 'span', { class: 'panel-title', text: t('panel.project') }),
          h(doc, 'button', { class: 'project-close', type: 'button', 'aria-label': t('panel.close'), title: t('panel.close'), 'data-help': 'project.collapse',
            on: { click: function () { store.set({ panels: { left: 'drawer' } }); } } }, [ui.icon(doc, 'close', 16)])
        ]),
        h(doc, 'div', { class: 'panel-tabs', role: 'tablist' }, [
          projectTab, libraryTab,
          iconButton('left', t('project.collapse'), { help: 'project.collapse', click: function () { store.set({ panels: { left: 'rail' } }); } })
        ]),
        projectFind, projectScroll, libraryHost
      ]);
      updates.push(function (state) {
        var lib = onLibrary(state);
        projectTab.classList.toggle('selected', !lib);
        projectTab.setAttribute('aria-selected', String(!lib));
        libraryTab.classList.toggle('selected', lib);
        libraryTab.setAttribute('aria-selected', String(lib));
        projectFind.hidden = projectScroll.hidden = lib;
        libraryHost.hidden = !lib;
      });
      var rail = h(doc, 'div', { class: 'project-rail' }, [
        iconButton('right', t('project.expand'), { cls: 'rail', help: 'project.collapse', click: function () { store.set({ panels: { left: 'docked' } }); } }),
        iconButton('arrange', t('project.song-order'), { cls: 'rail', disabled: true, help: 'project.song-order' }),
        iconButton('sound', t('project.instruments'), { cls: 'rail', disabled: true, help: 'project.instruments' }),
        iconButton('chords', t('project.arpeggios'), { cls: 'rail', disabled: true, help: 'project.arpeggios' }),
        iconButton('folder', t('project.imported'), { cls: 'rail', disabled: true, help: 'project.imported' }),
        iconButton('search', t('project.find'), { cls: 'rail', help: 'project.find', click: function () {
          store.set({ panels: { left: 'docked' } });
          win.setTimeout(function () { var f = projectFind.querySelector('input'); if (f) f.focus(); }, 0);
        } })
      ]);
      var panel = h(doc, 'aside', { class: 'project', 'aria-label': t('project.panel') }, [full, rail, edgeFor('left')]);
      updates.push(function (state) { panel.classList.toggle('collapsed', state.panels.left !== 'docked'); });
      return panel;
    }

    // ---- stage tabs and the Simple / Pro switch
    // Pro keeps its seven stages; Simple shows four (simple-mode.md 2).
    var SIMPLE_ICONS = { write: 'write', sounds: 'sound', song: 'arrange', share: 'export' };
    function simpleTabs() {
      var buttons = ui.simpleModel.STAGES.map(function (name) {
        var b = h(doc, 'button', {
          class: 'stage-tab', type: 'button', 'data-help': 'simple.stage.' + name,
          on: { click: function () { store.set(ui.simpleModel.stagePress(store.state, name)); } }
        }, [ui.icon(doc, SIMPLE_ICONS[name], 16), h(doc, 'span', { text: t('simple.stage.' + name) })]);
        updates.push(function (state) {
          var current = ui.simpleModel.stageFor(state.stage) === name;
          b.classList.toggle('selected', current);
          if (current) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
        });
        return b;
      });
      return h(doc, 'nav', { class: 'stage-tabs simple-tabs simple-only', 'aria-label': t('stage.label') }, buttons);
    }

    function stageBar() {
      return h(doc, 'div', { class: 'stages' }, [
        simpleTabs(),
        // Check my song (slice 9, board desktop-19; M6.3) runs the sound
        // check and opens the clash fixes list with what it found
        // (simple-build-plan.md 1).
        CHECK_SHOWN ? fixes.check : null,
        h(doc, 'nav', { class: 'stage-tabs pro-only', 'aria-label': t('stage.label') }, STAGES.map(function (name, i) {
          var built = PRO_BUILT.indexOf(name) !== -1;
          var tab = h(doc, 'button', {
            class: 'stage-tab' + (name === 'write' ? ' selected' : ''), type: 'button', 'aria-current': name === 'write' ? 'page' : undefined,
            disabled: !built, 'data-help': 'stage.' + name, 'data-stage': name,
            on: built ? { click: function () { store.set({ stage: name, start: false }); } } : undefined
          // F1 opens help (D0k, 5 December 2026), so Write shows no key; F2 to F7 stay.
          }, [ui.icon(doc, name, 14), h(doc, 'span', { text: t('stage.' + name) })].concat(i ? [h(doc, 'span', { class: 'stage-key', text: 'F' + (i + 1) })] : []));
          if (built) updates.push(function (state) {
            var current = (state.stage === name) || (name === 'write' && PRO_BUILT.indexOf(state.stage) === -1);
            tab.classList.toggle('selected', current);
            if (current) tab.setAttribute('aria-current', 'page'); else tab.removeAttribute('aria-current');
          });
          return tab;
        })),
        proPhoneTabs(),
        viewSwitch('pro-only')
      ]);
    }

    // Pro on a phone (docs/14 section 1, board phone-02): five places along
    // the foot, or down a rail when the phone is on its side. Write, Sound,
    // Song (the Arrange stage) and Convert are stages; More opens a menu with
    // the other three. The style sheet shows this bar only on a phone.
    var PHONE_MORE = ['chords', 'polish', 'export'];
    function proPhoneTabs() {
      var tabs = ['write', 'sound', 'arrange', 'convert'].map(function (name) {
        var b = h(doc, 'button', {
          class: 'stage-tab', type: 'button', 'data-help': 'stage.' + name, 'data-phone-stage': name,
          on: { click: function () { store.set(ui.simpleModel.stagePress(store.state, name)); } }
        }, [ui.icon(doc, name, 18), h(doc, 'span', { text: t(name === 'arrange' ? 'stage.arrange.phone' : 'stage.' + name) })]);
        return { name: name, el: b };
      });
      var moreOpen = null;
      var more = h(doc, 'button', {
        class: 'stage-tab stage-more', type: 'button', 'data-help': 'touch.more', 'aria-haspopup': 'menu',
        on: { click: function () {
          if (moreOpen && moreOpen.isOpen()) { moreOpen.close(true); return; }
          moreOpen = ui.popover(more, {
            role: 'menu', label: t('touch.more'), cls: 'menu-list pro-phone-more',
            build: function (close) {
              return PHONE_MORE.map(function (name) {
                return h(doc, 'button', {
                  class: 'menu-item', type: 'button', role: 'menuitem', 'data-help': 'stage.' + name, 'data-phone-stage': name,
                  on: { click: function () { close(false); store.set({ stage: name, start: false }); } }
                }, [ui.icon(doc, name, 16), h(doc, 'span', { class: 'menu-label', text: t('stage.' + name) })]);
              });
            }
          });
          var first = moreOpen.el.querySelector('button');
          if (first) first.focus();
        } }
      }, [ui.icon(doc, 'more', 18), h(doc, 'span', { text: t('touch.more') })]);
      tabs.push({ name: 'more', el: more });
      updates.push(function (state) {
        var stage = PRO_BUILT.indexOf(state.stage) === -1 ? 'write' : state.stage;
        var here = PHONE_MORE.indexOf(stage) !== -1 ? 'more' : stage;
        tabs.forEach(function (x) {
          x.el.classList.toggle('selected', x.name === here);
          if (x.name === here) x.el.setAttribute('aria-current', 'page'); else x.el.removeAttribute('aria-current');
        });
      });
      return h(doc, 'nav', { class: 'stage-tabs pro-only pro-phone-tabs', 'aria-label': t('stage.label') }, tabs.map(function (x) { return x.el; }));
    }

    // ---- the editor area: pattern toolbar and grid
    function editor() {
      var title = foldItem(h(doc, 'span', { class: 'pattern-title', 'data-help': 'tracker.pattern' }), 'title');
      updates.push(function () { var name = store.pattern().name; title.textContent = t('write.pattern', { pattern: hex(store.patternIndex(), 2) }) + (name ? ' \u00b7 ' + name : ''); });
      // Three on/off buttons. Notes (the note and its instrument) are
      // always shown, so that one stays on and says it cannot be changed.
      var columnButtons = ['notes', 'volumes', 'effects'].map(function (name) {
        var fixed = name === 'notes';
        var b = segment(t('write.cols.' + name), true, {
          toggle: true, help: 'write.cols.' + name,
          click: function () { if (fixed) return; var patch = {}; patch[name] = !store.state.columns[name]; store.set({ columns: patch }); }
        });
        if (fixed) b.setAttribute('aria-disabled', 'true');
        updates.push(function (state) { b.setAttribute('aria-pressed', String(fixed || state.columns[name])); });
        return b;
      });
      // More pattern tools: the rest of the Pattern menu that works on the pattern as a whole.
      var proFold = null;
      // The pattern tools apply to the grid's layouts and displays that show a pattern as cells; in the Timeline
      // and in the score displays only what the row folded is in this menu.
      function patternToolsApply() {
        var st = store.state;
        return st.proLayout !== 'timeline' && ['notation', 'split', 'tab'].indexOf(st.displayMode) === -1;
      }
      var moreTools = iconButton('more', t('fold.more'), { cls: 'md', help: 'fold.more', click: function () {
        if (!commands || !commands.menuBar) return;
        commands.menuBar().then(function (menus) {
          var buildExtra = function (close) {
              var list = !patternToolsApply() ? [] : ['pattern.copy', 'pattern.rename', 'pattern.length', 'pattern.double', 'pattern.halve', 'edit.tidy'].map(function (id) {
                var on = menus.state(id).usable;
                return h(doc, 'button', { class: 'menu-item', type: 'button', role: 'menuitem', disabled: !on, text: t('menu.item.' + id),
                  on: { click: function () { close(false); menus.run(id); } } });
              });
              // On a tablet the loop is set at the cursor row here; the row
              // numbers are not loop targets on touch (EXP-014; docs/14 section 2).
              if (store.state.layoutClass === 'tablet' && ui.loopPlaces) {
                ['start', 'end'].forEach(function (which) {
                  list.push(h(doc, 'button', {
                    class: 'menu-item loop-here loop-here-' + which, type: 'button', role: 'menuitem', 'data-help': 'loop.menu',
                    title: t('loop.here.' + which + '.title'), text: t('loop.here.' + which),
                    on: { click: function () { close(false); ui.loopPlaces.atCursor(store, which); } }
                  }));
                });
              }
              return list;
          };
          proFold.openMenu(moreTools, { label: t('fold.more'), cls: 'pattern-tools', extra: buildExtra });
        });
      } });
      // The Pro layout and the grid's order (UIX-025, UIX-026; boards
      // desktop-56, 57 and 58).
      var layoutButtons = ['timeline', 'classic', 'standard'].map(function (name) {
        var b = segment(t('layout.' + name), name === store.state.proLayout, {
          help: 'layout.' + name, click: function () { ui.chooseLayout(store, name); }
        });
        b.setAttribute('data-layout', name);
        updates.push(function (state) { b.setAttribute('aria-checked', String(state.proLayout === name)); });
        return b;
      });
      var orderButtons = ['chip', 'heard'].map(function (name) {
        var b = segment(t('order.' + name), name === store.state.gridOrder, {
          help: 'order.' + name, click: function () { ui.chooseOrder(store, name); }
        });
        b.setAttribute('data-order', name);
        updates.push(function (state) {
          var classic = state.proLayout === 'classic';
          b.setAttribute('aria-checked', String((classic ? 'chip' : state.gridOrder) === name));
          if (classic && name === 'heard') { b.setAttribute('aria-disabled', 'true'); ui.setTip(b, t('order.classic')); } else if (name === 'heard') { b.removeAttribute('aria-disabled'); ui.setTip(b, null); }
        });
        return b;
      });
      var spread = h(doc, 'span', { class: 'spread-note', 'data-help': 'spread' });
      updates.push(function (state) { spread.textContent = t('spread.' + ((state.song.target && state.song.target.stereo) || 'ACB')); });
      var newButton = foldItem(h(doc, 'button', { class: 'button not-timeline', type: 'button', 'aria-label': t('write.pattern.new'), 'data-help': 'write.pattern.new', on: { click: function () { runMenu('pattern.new'); } } }, [ui.icon(doc, 'plus', 14), h(doc, 'span', { text: t('write.pattern.new') })]), 'new');
      var layoutLabel = foldItem(h(doc, 'span', { class: 'toolbar-label layout-switch', text: t('layout.label') }), 'layout');
      var layoutSwitch = foldItem(withClass(segments(t('layout.label'), layoutButtons), 'layout-switch'), 'layout');
      var orderLabel = foldItem(h(doc, 'span', { class: 'toolbar-label layout-switch', text: t('order.label') }), 'order');
      var orderSwitch = foldItem(withClass(segments(t('order.label'), orderButtons), 'layout-switch'), 'order');
      var displaySwitch = foldItem(notTimeline(modeSegments(t('write.mode.label'), MODES.map(function (name) {
        var b = segment(t('write.mode.' + name), name === 'tracker', {
          help: 'write.mode.' + name,
          click: function () { store.set({ displayMode: name }); }
        });
        updates.push(function (state) { b.setAttribute('aria-checked', String(state.displayMode === name)); });
        return b;
      }))), 'display');
      var columnsBox = foldItem(h(doc, 'div', { class: 'segments toggles not-timeline', role: 'group', 'aria-label': t('write.cols.label') }, columnButtons), 'columns');
      foldItem(spread, 'spread');
      foldItem(moreTools, 'more');
      moreTools.classList.add('fold-more');
      var toolbar = h(doc, 'div', { class: 'toolbar' }, [
        title,
        layoutLabel, layoutSwitch, orderLabel, orderSwitch,
        displaySwitch,
        h(doc, 'span', { class: 'grow' }),
        spread,
        columnsBox,
        newButton,
        moreTools
      ]);
      proFold = ui.foldRow(doc, toolbar, 'pro-toolbar', { more: moreTools, tools: patternToolsApply });
      // The grid and the touch pieces load when Pro is first opened or a Pro
      // song is restored (the pro group); Simple never needs them.
      var pro = h(doc, 'div', { class: 'editor-pro pro-only' }, [toolbar]);
      proEl = pro;
      // The Timeline layout (UIX-026): its files load the first time it is
      // chosen, after the grid's; it then sits beside the grid in the Write
      // area and the stylesheet shows the one for the layout chosen.
      ensureTimeline = function () {
        if (timelineLoading || !App.loaded('pro')) return;
        timelineLoading = App.load('timeline').then(function () {
          var tl = ui.createTimeline(doc, store, {
            onNote: function (cell, channel, place) { transport.sound(cell, channel, place); },
            playBlock: function (position) { store.set({ position: position }); transport.playPattern(); }
          });
          pro.appendChild(tl.element);
          if (tl.zoomTools) toolbar.insertBefore(foldItem(tl.zoomTools, 'zoom'), toolbar.querySelector('.grow'));
          var scroll = root.querySelector('.inspector .panel-scroll');
          if (scroll) scroll.insertBefore(tl.cards, scroll.firstChild);
          timeline = tl;
          placeKeys();
          updates.push(function (state, changed) { if (state.view === 'pro') tl.update(state, changed); });
          update(store.state, null);
        }, function (e) {
          timelineLoading = null;
          store.set({ notice: t('pro.load-failed', { reason: e && e.message ? e.message : String(e) }) });
        });
      };
      buildPro = function () {
        var trackerGrid = ui.createTracker(doc, store, {
          onNote: function (cell, channel, place) { transport.sound(cell, channel, place); },
          onPlayPattern: function () { transport.playPattern(); },
          onEditMove: function (n) { store.set({ move: n - 1, moveFor: store.state.instrument, view: 'pro', stage: 'sound', library: false, start: false }); },
          onStop: function () { transport.stop(); }
        });
        // On a tablet: the cell menu, the touch keyboard and the inspector's
        // drawer (boards tablet-01 and tablet-02). Only shown on a touch layout.
        var touch = ui.createProTouch(doc, store, trackerGrid, {
          openInspector: function () { store.set({ panels: { right: 'docked' } }); },
          toggleInspector: function () { store.set({ panels: { right: store.state.panels.right === 'docked' ? 'collapsed' : 'docked' } }); }
        });
        proTouch = touch;
        toolbar.insertBefore(foldItem(touch.inspectorButton, 'inspector'), toolbar.querySelector('.grow').nextSibling);
        // What is playing here (EDT-025): a tab beside the Inspector on a desktop; a sheet, opened by a button
        // of the toolbar, on a tablet and a phone.
        var here = ui.createPlayingHere(doc, store);
        playingHere = here;
        var inspectorFull = root.querySelector('.inspector-full');
        if (inspectorFull) { inspectorFull.insertBefore(here.tabs, inspectorFull.firstChild); inspectorFull.appendChild(here.panel); }
        root.appendChild(here.sheet);
        toolbar.insertBefore(foldItem(here.button, 'playing-here'), touch.inspectorButton.nextSibling);
        here.update(store.state, null);
        // The grid's zoom buttons (interaction.md 1.7), before the gap: the pair, Fit, Zoom to the choice.
        if (trackerGrid.zoomTools) {
          Object.keys(trackerGrid.zoomTools).forEach(function (n) { toolbar.insertBefore(foldItem(trackerGrid.zoomTools[n], 'zoom'), toolbar.querySelector('.grow')); });
          updates.push(function (state) { if (state.view === 'pro') trackerGrid.showZoom(state); });
          trackerGrid.showZoom(store.state);
        }
        // Snap (interaction.md 1.12), shared by every view: the grid's moves of a chosen block, the Pro roll's
        // and the Timeline roll's notes.
        toolbar.insertBefore(foldItem(ui.interact.snapTools(doc, store, { cls: 'pro-snap' }), 'snap'), toolbar.querySelector('.grow'));
        updates.push(function (state) { touch.inspectorButton.setAttribute('aria-expanded', String(state.panels.right === 'docked')); });
        // The display modes (M4.8): the grid, the piano roll, the score or two of them split.
        var modes = ui.createDisplayModes(doc, store, {
          tracker: trackerGrid,
          onNote: function (cell, channel, place) { transport.sound(cell, channel, place); },
          onFailed: function (e) { store.set({ notice: t('notation.load-failed', { reason: e && e.message ? e.message : String(e) }) }); }
        });
        toolbar.insertBefore(foldItem(modes.link, 'display-extras'), toolbar.querySelector('.grow').nextSibling);
        toolbar.insertBefore(foldItem(modes.follow, 'display-extras'), toolbar.querySelector('[data-help="write.pattern.new"]'));
        // The Piano roll's zoom buttons, before the gap as the grid's (interaction.md 1.7).
        if (modes.rollZoom) toolbar.insertBefore(foldItem(modes.rollZoom, 'zoom'), toolbar.querySelector('.grow'));
        // Notation and Split bring their own inspector cards (display-modes.css shows them).
        root.querySelector('.inspector .panel-scroll').appendChild(modes.cards);
        // The sound palette at the right of the grid (SND-034, EDT-027).
        var proPal = ui.createProPalette(doc, store, { transport: transport });
        root.querySelector('.inspector .panel-scroll').appendChild(proPal.element);
        updates.push(function (state, changed) { if (state.view === 'pro' && (!changed || changed.some(function (c) { return ['song', 'row', 'channel', 'anchor', 'view'].indexOf(c) !== -1; }))) proPal.update(); });
        updates.push(function (state, changed) { if (state.view === 'pro') modes.update(state, changed); });
        // The time bar across the top of every Pro layout and roll: the whole song, one lane a channel, then
        // noise and buzz; the playing line, the block on screen lit, a click moves there (UIX-030).
        // Folded to one slim 28 px line of its own, the full width, straight above the channel headings and
        // always in sight (D0k, 14 December 2026): the whole song, the block lit, where the cursor is and the
        // playing position; a click opens the lanes under it.
        var proBar = ui.createTimeBar(doc, store, { scope: 'song', kind: 'channels', label: 'timebar.label.song', head: 'timebar.time', blocks: true, fold: true });
        proBar.element.classList.add('timebar-pro');
        foldItem(proBar.slim, 'timebar');
        var slimLine = h(doc, 'div', { class: 'timebar-slim-line' }, [proBar.slim]);
        pro.insertBefore(slimLine, toolbar.nextSibling);
        pro.insertBefore(proBar.element, slimLine.nextSibling);
        // The line stands above the tracker's channel headings. The Pro roll, notation and Tab views have no
        // headings and a phone's toolbar scrolls sideways: there it stays in the toolbar, as before.
        function placeSlim(state) {
          var inToolbar = state.layoutClass === 'phone' || state.displayMode !== 'tracker';
          if (inToolbar && proBar.slim.parentNode !== toolbar) toolbar.insertBefore(proBar.slim, toolbar.querySelector('.grow'));
          else if (!inToolbar && proBar.slim.parentNode !== slimLine) slimLine.appendChild(proBar.slim);
          slimLine.hidden = inToolbar;
        }
        placeSlim(store.state);
        updates.push(function (state, changed) { if (!changed || changed.indexOf('layoutClass') !== -1 || changed.indexOf('displayMode') !== -1) placeSlim(state); });
        updates.push(function (state, changed) { if (state.view === 'pro') proBar.update(state, changed); });
        proBar.redraw();
        pro.appendChild(modes.element);
        // The keyboard dock's own height (layout.md 6.2): an edge along its top, on a tablet; dragged below its
        // smallest it folds the keyboard away, as Hide does. A new height re-fits the panels (the mixer may fold).
        var keysEdge = ui.sizeEdge(doc, win, store, {
          name: 'keys', label: t('panel.edge.keys'),
          range: function () {
            if (cls !== 'tablet' || !keysOpen()) return null;
            var r = ui.panelRange('keys', { width: win.innerWidth / scale, height: win.innerHeight / scale, cls: cls });
            return { min: r.min, max: r.max };
          },
          now: function () { return keyDock.element.offsetHeight; },
          show: function (px) { if (px === null) root.style.removeProperty('--h-keys'); else root.style.setProperty('--h-keys', px + 'px'); },
          changed: function () { measure(); },
          fold: function () { setKeysOn(false); }
        });
        keyDock.element.appendChild(keysEdge);
        keysEdge.show();
        placeKeys();
        // A phone's channel tabs (UIX-013); the style sheet shows them only there.
        pro.insertBefore(touch.channels, pro.firstChild);
      };
      // A Simple stage not built yet says so, in muted text (help text T).
      var simple = h(doc, 'p', { class: 'editor-note simple-soon', text: t('simple.stage.soon') });
      // The Share stage (slice 2) loads the first time it is opened, with
      // the Export dialog's files (simple-build-plan.md 4).
      var shareHost = h(doc, 'div', { class: 'share-host', hidden: true });
      // The Write stage (slice 3): the piano roll, its drums and chords and
      // the Write tools. A new user starts at Start, so these files load
      // once Start is drawn, and the stage is built when they have run.
      var writeHost = h(doc, 'div', { class: 'write-host', hidden: true });
      buildWrite = function () {
        writeStage = ui.createWriteStage(doc, store, {
          transport: transport, click: click, recorder: recorderReal,
          sound: function (part, n) { transport.soundPart(part, n, { position: store.state.position }); },
          soundDrums: function (hits, rows, song) { transport.soundDrums(hits, rows, song); },
          soundParts: function (parts, rows) { transport.soundParts(parts, rows); }
        });
        writeHost.appendChild(writeStage.element);
        if (modeChips) modeChips.update(store.state, null);
      };
      // The Sounds stage (slice 5) loads the first time it is opened, with
      // the sound library (simple-build-plan.md 4).
      var soundsHost = h(doc, 'div', { class: 'sounds-host', hidden: true });
      // The Song stage (slice 6) loads the first time it is opened.
      var songHost = h(doc, 'div', { class: 'song-host', hidden: true });
      // The Songs in this project screen (EDT-013): in the Song stage of Simple and the Arrange stage of Pro, loads on first use.
      var songsHost = h(doc, 'div', { class: 'songs-host', hidden: true });
      // The sound effects designer (SND-006): in the Sounds stage of Simple and the Sound stage of Pro, loads on first use.
      var sfxHost = h(doc, 'div', { class: 'sfx-host', hidden: true });
      // The Pro Sound stage (M4.2) loads the first time it is opened.
      var studioHost = h(doc, 'div', { class: 'studio-host', hidden: true });
      // The Pro Arrange stage, the lane view, loads the first time it is opened.
      var lanesHost = h(doc, 'div', { class: 'lanes-host', hidden: true });
      // The Pro Chords stage, the Arpeggio Builder, loads the first time it is opened.
      var chordsHost = h(doc, 'div', { class: 'chords-host', hidden: true });
      // The Pro Export stage: the Export dialog's contents as a stage, drawn each time it is entered.
      var exportHost = h(doc, 'div', { class: 'export-host', hidden: true });
      // The Pro Convert stage: the import report, the chip switch and the samples of a MOD import; loads on first use.
      var convertHost = h(doc, 'div', { class: 'convert-host', hidden: true });
      var main = h(doc, 'main', { class: 'editor' }, [pro, simple, writeHost, soundsHost, songHost, songsHost, sfxHost, shareHost, studioHost, lanesHost, chordsHost, convertHost, exportHost]);
      updates.push(function (state, changed) {
        var onShare = onShareStage(state);
        var onWrite = onWriteStage(state);
        var onSounds = onSoundsStage(state);
        var onSong = onSongStage(state);
        // The Songs screen shows in the Song stage (Simple) or the Arrange stage (Pro) while it is asked for;
        // a stage left puts it away.
        var songsUp = state.songsScreen === true && (onSong || onLanesStage(state));
        if (state.songsScreen === true && !songsUp) state.songsScreen = false;
        if (songsUp) openSongs();
        if (onShare) openShare();
        if (onSounds) openSounds();
        if (onSong) openSong();
        var onStudio = onStudioStage(state);
        // The designer takes the Sounds stage (Simple) or the Sound stage (Pro) while it is asked for; a stage left puts it away.
        var sfxUp = state.sfxScreen === true && ((state.view === 'simple' && onSounds) || onStudio);
        if (state.sfxScreen === true && !sfxUp) state.sfxScreen = false;
        if (sfxUp) openSfx();
        if (onStudio) openStudio();
        var onLanes = onLanesStage(state);
        if (onLanes) openLanes();
        var onChords = onChordsStage(state);
        if (onChords) openChords();
        var onConvert = onConvertStage(state);
        if (onConvert) openConvert();
        var onPolish = onPolishStage(state);
        if (onPolish) openPolish();
        if (onPolish && polish.stage) polish.stage.update(state, changed);
        else if (polish.stage) polish.stage.stale();
        var onExport = onExportStage(state);
        if (onExport && !exportStage.shown) openExportStage();
        if (!onExport) exportStage.shown = false;
        exportHost.hidden = !onExport || !exportStage.shown;
        if (onExport) root.setAttribute('data-pro-stage', 'export');
        pro.hidden = state.view !== 'pro' || onStudio || onLanes || onSounds || onChords || onConvert || onExport;
        songsHost.hidden = !songsUp || !songsScreen.stage;
        sfxHost.hidden = !sfxUp || !sfx.stage;
        if (sfxUp && sfx.stage) sfx.stage.update(state, changed);
        else if (sfx.stage) sfx.stage.stale();
        if (songsUp && songsScreen.stage) songsScreen.stage.update(state, changed);
        else if (songsScreen.stage) songsScreen.stage.stale();
        convertHost.hidden = !onConvert || !convert.stage;
        if (onConvert && convert.stage) convert.stage.update(state, changed);
        else if (convert.stage) convert.stage.stale();
        if (onConvert) root.setAttribute('data-pro-stage', 'convert');
        chordsHost.hidden = !onChords || !chords.stage;
        if (onChords && chords.stage) chords.stage.update(state, changed);
        else if (chords.stage) chords.stage.stale();
        if (onChords) root.setAttribute('data-pro-stage', 'chords');
        if (onPolish) root.setAttribute('data-pro-stage', 'polish');
        lanesHost.hidden = !onLanes || !lanes.stage || songsUp;
        if (onLanes && lanes.stage) lanes.stage.update(state, changed);
        else if (lanes.stage) lanes.stage.stale();
        if (onLanes) root.setAttribute('data-pro-stage', 'arrange');
        studioHost.hidden = !onStudio || !studio.stage || sfxUp;
        // The Sound stage has its own settings panel where the inspector stands.
        if (onStudio || onLibrary(state)) root.setAttribute('data-pro-stage', 'sound'); else if (!onLanes && !onChords && !onConvert && !onPolish && !onExport) root.removeAttribute('data-pro-stage');
        root.setAttribute('data-library', String(onLibrary(state)));
        if (onStudio && studio.stage) studio.stage.update(state, changed);
        else if (studio.stage) {
          studio.stage.stale();
          // The dock's keyboard follows the octave on every stage (EDT-024).
          if (!changed || changed.indexOf('octave') !== -1) studio.stage.drawKeys();
        }
        if (state.view === 'pro') loadPro().then(null, function () { /* the notice says why */ });
        simple.hidden = state.view === 'pro' || onShare || onWrite || onSounds || onSong;
        songHost.hidden = !onSong || !songStage.stage || songsUp;
        if (onSong && songStage.stage) songStage.stage.update(state, changed);
        else if (songStage.stage) songStage.stage.stale();
        soundsHost.hidden = !onSounds || !sounds.stage || sfxUp;
        placeFamilies(state);
        if (onSounds && sounds.stage) sounds.stage.update(state, changed);
        else if (sounds.stage) sounds.stage.stale();
        // The Write files load as soon as the Write stage is wanted with Start away.
        if (onWrite && !state.start) loadWrite();
        writeHost.hidden = !onWrite || !writeStage;
        // Behind the Start screen the Write stage is built but not drawn:
        // its room maps ask the planner for every box, the longest wait of
        // the first open. It is drawn whole when Start goes.
        if (onWrite && writeStage && !state.start) writeStage.update(state, changed); else if (writeStage) writeStage.stale();
        shareHost.hidden = !onShare || !share.stage;
        if (onShare && share.stage) share.stage.update(state, changed);
        else if (share.stage && changed && changed.indexOf('song') !== -1) share.stage.stale();
      });
      return main;
    }

    var writeStage = null;
    var buildWrite = null;
    // The Pro grid's files (the pro group): loaded when the view is Pro, so
    // at once for a restored Pro song and on the first switch otherwise. The
    // inspector, mixer and lists wait for them (proReady).
    var buildPro = null;
    var ensureTimeline = function () {};
    var timelineLoading = null;
    var timeline = null;
    // Every Pro file has run: the grid model alone (model.full) is not enough, as the page can
    // redraw between two of the group's files, before tracker.js has given ui.gridPattern.
    function proReady() { return model.full && App.loaded('pro'); }
    var fillEffectHelp = function () {};
    var proLoading = null;
    function loadPro() {
      if (proLoading) return proLoading;
      proLoading = App.load('pro').then(function () {
        if (buildPro) buildPro();
        fillEffectHelp();
        update(store.state, null);
      }, function (e) {
        proLoading = null;
        store.set({ notice: t('pro.load-failed', { reason: e && e.message ? e.message : String(e) }) });
        throw e;
      });
      return proLoading;
    }
    // Simple view's Write tools (slice 7): the metronome's click and the
    // recorder, used by the transport bar and the Write stage. Their code
    // comes with the Write files: until then these forward to it, and the
    // first use loads it.
    var write = { loading: null, ready: false };
    var clickReal = null, recorderReal = null;
    function click(accent) {
      if (clickReal) clickReal(accent); else loadWrite().then(function () { clickReal(accent); }, function () { /* the notice says why */ });
    }
    var recorder = { toggle: function () { loadWrite().then(function () { recorderReal.toggle(); }, function () { /* the notice says why */ }); } };
    function loadWrite() {
      if (write.loading) return write.loading;
      write.loading = App.load('write').then(function () {
        clickReal = ui.createClicker(transport);
        recorderReal = ui.createRecorder(doc, store, { transport: transport, click: click, win: win, host: root, anchor: root.querySelector('.recording-anchor') || root.querySelector('.transport') });
        // Key and Tempo in the top bar open their boxes; the metronome ticks.
        ui.attachKeyChooser(root.querySelector('.simple-key'), root, store);
        ui.attachTempoBox(root.querySelector('.simple-tempo'), root, store, { click: click, transport: transport });
        ui.attachMetronome(store, click);
        if (buildWrite) buildWrite();
        write.ready = true;
        update(store.state, null);
      }, function (e) {
        write.loading = null;
        store.set({ notice: t('touch.write-failed', { reason: e && e.message ? e.message : String(e) }) });
        throw e;
      });
      return write.loading;
    }
    // Key and Tempo are reachable before the Write files have loaded: the
    // first press loads them, then does what was asked.
    function openAfterWrite(readout) {
      if (!readout) return;
      readout.setAttribute('tabindex', '0');
      readout.classList.add('opens');
      function first(e) {
        if (write.ready) return;
        if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
        e.stopImmediatePropagation();
        e.preventDefault();
        loadWrite().then(function () { readout.click(); }, function () { /* the notice says why */ });
      }
      readout.addEventListener('click', first, true);
      readout.addEventListener('keydown', first, true);
    }
    // Start is drawn first; then the Write files, so Write opens at once.
    var afterStart = [];
    function whenStartDrawn() {
      if (store.state.start && store.state.view === 'simple' && !start.stage) return new Promise(function (resolve) { afterStart.push(resolve); });
      return Promise.resolve();
    }
    var loadFixes = function () {};
    function settleWrite() { return whenStartDrawn().then(function () { loadFixes(); return loadWrite(); }); }
    function onWriteStage(state) { return state.view === 'simple' && ui.simpleModel.stageFor(state.stage) === 'write'; }

    // ---- the Sounds stage
    var sounds = { stage: null, loading: false };
    // In Pro the Sounds stage is the Library (board desktop-44): the left
    // panel's Library tab on the Sound stage. Its families sit in the panel.
    function onLibrary(state) { return state.view === 'pro' && state.stage === 'sound' && !!state.library; }
    function onSoundsStage(state) { return (state.view === 'simple' && ui.simpleModel.stageFor(state.stage) === 'sounds') || onLibrary(state); }
    var libraryHost = h(doc, 'div', { class: 'library-host', hidden: true });
    function placeFamilies(state) {
      if (!sounds.stage) return;
      var nav = sounds.stage.families;
      if (onLibrary(state)) { if (nav.parentNode !== libraryHost) libraryHost.appendChild(nav); }
      else if (nav.parentNode !== sounds.stage.element) sounds.stage.element.insertBefore(nav, sounds.stage.element.firstChild);
    }
    // File > Import sounds: My sounds in the Library, then the file chooser.
    // A sounds file opened or dropped (import-export.md 12.1; the drop
    // rulings of 5 December 2026, 3) is handed over as it is: its sounds are shown to bring in.
    var soundsImportAsked = false;
    var soundsGiven = null;
    function openImportIfAsked() {
      if (!soundsImportAsked || !sounds.stage) return;
      soundsImportAsked = false;
      var given = soundsGiven;
      soundsGiven = null;
      sounds.stage.bringInSounds(given);
    }
    // files: [{ name, bytes }] given, or none to choose them.
    function bringInSounds(files) {
      soundsGiven = files && files.length ? files : null;
      soundsImportAsked = true;
      if (store.state.view === 'pro') store.set({ library: true, stage: 'sound', start: false });
      else store.set({ stage: 'sounds', start: false });
      openImportIfAsked();
    }
    // Pro's Instrument menu goes to the Sound stage, in Simple view, which is
    // where sounds are chosen and made; Make a sound opens its own panel too.
    var makeAsked = false;
    function openMakeIfAsked() {
      if (!makeAsked || !sounds.stage) return;
      var open = root.querySelector('.make-open');
      if (!open) return;
      makeAsked = false;
      open.click();
    }
    function goToSounds(make) {
      makeAsked = !!make;
      store.set({ view: 'simple', stage: 'sounds', start: false });
      openMakeIfAsked();
    }
    function openSounds() {
      if (sounds.stage) return Promise.resolve();
      if (sounds.loading) return sounds.ready;
      sounds.loading = true;
      sounds.ready = App.load('sounds').then(function () {
        sounds.loading = false;
        sounds.stage = ui.createSoundsStage(doc, store, {
          // My sounds is kept in the browser, with the other settings.
          settings: App.platform && App.platform.ready ? {
            get: function (key) { return App.platform.ready().then(function (a) { return a.getSetting(key); }); },
            set: function (key, value) { return App.platform.ready().then(function (a) { return a.setSetting(key, value); }); }
          } : null,
          // The status line asks the stage for its hint when the stage changes.
          changed: function () { update(store.state, null); },
          soundParts: function (parts, rows, song) { transport.soundParts(parts, rows, song); },
          soundDrums: function (hits, rows, song) { transport.soundDrums(hits, rows, song); },
          // An imported song's own sound, heard as one of its notes.
          soundPart: function (part, n) { transport.soundPart(part, n, { position: store.state.position }); },
          // Copy a sound plays a recording's own samples on the player's sound output.
          audio: function () { return transport.prepare().then(function (p) { return p.context; }); }
        });
        root.querySelector('.sounds-host').appendChild(sounds.stage.element);
        update(store.state, null);
        openMakeIfAsked();
        openImportIfAsked();
      }, function (e) {
        sounds.loading = false;
        store.set({ notice: e && e.message ? e.message : String(e) });
      });
      return sounds.ready;
    }
    // What the small boxes the item menus open need (Make a sound from these, Save this sound as a WAV):
    // the player, the files and a way into My sounds, which loads the Sounds stage's list on first use.
    ui.soundToolsHost = {
      root: root, transport: transport,
      keepSample: function (sample, ornament, note, name) {
        return openSounds().then(function () {
          if (!sounds.stage || !sounds.stage.keep) return null;
          return sounds.stage.keep(sample, ornament, note, name);
        });
      }
    };

    // ---- the Pro Arrange stage, the lane view
    var lanes = { stage: null, loading: false };
    function onLanesStage(state) { return state.view === 'pro' && state.stage === 'arrange'; }
    function openLanes() {
      if (lanes.stage || lanes.loading) return;
      lanes.loading = true;
      App.load('arrange').then(function () {
        lanes.loading = false;
        lanes.stage = ui.createLanes(doc, store);
        root.querySelector('.lanes-host').appendChild(lanes.stage.element);
        update(store.state, null);
      }, function (e) {
        lanes.loading = false;
        store.set({ notice: e && e.message ? e.message : String(e) });
      });
    }

    // ---- the Pro Chords stage, the Arpeggio Builder
    var chords = { stage: null, loading: false };
    function onChordsStage(state) { return state.view === 'pro' && state.stage === 'chords'; }
    function openChords() {
      if (chords.stage || chords.loading) return;
      chords.loading = true;
      App.load('chords').then(function () {
        chords.loading = false;
        chords.stage = ui.createChordsStage(doc, store, { sound: function (cell, channel) { return transport.sound(cell, channel); } });
        root.querySelector('.chords-host').appendChild(chords.stage.element);
        update(store.state, null);
      }, function (e) {
        chords.loading = false;
        store.set({ notice: e && e.message ? e.message : String(e) });
      });
    }

    // ---- the Pro Convert stage: the import report, the chip switch and the samples of a MOD import
    var convert = { stage: null, loading: false };
    function onConvertStage(state) { return state.view === 'pro' && state.stage === 'convert'; }
    function openConvert() {
      if (convert.stage || convert.loading) return;
      convert.loading = true;
      App.load('convert').then(function () {
        convert.loading = false;
        convert.stage = ui.createConvertStage(doc, store, {
          transport: transport,
          bringIn: function () { return commands && commands.open ? commands.open() : null; },
          // The My sounds this browser keeps (only when the user said yes in Settings): the Sounds stage's own list is private to it.
          mySounds: function () {
            return App.platform.ready().then(function (adapter) { return adapter.getSetting('my-sounds'); }).then(function (list) { return Array.isArray(list) ? list : []; });
          }
        });
        root.querySelector('.convert-host').appendChild(convert.stage.element);
        update(store.state, null);
      }, function (e) {
        convert.loading = false;
        store.set({ notice: e && e.message ? e.message : String(e) });
      });
    }

    // ---- the Pro Polish stage, the sound check (its panel stands where the inspector does)
    var polish = { stage: null, loading: false };
    function onPolishStage(state) { return state.view === 'pro' && state.stage === 'polish'; }
    function openPolish() {
      if (polish.stage || polish.loading) return;
      polish.loading = true;
      App.load('polish').then(function () {
        polish.loading = false;
        polish.stage = ui.createPolishStage(doc, store, { transport: transport });
        root.querySelector('.polish-slot').appendChild(polish.stage.element);
        update(store.state, null);
      }, function (e) {
        polish.loading = false;
        store.set({ notice: e && e.message ? e.message : String(e) });
      });
    }

    // ---- the Pro Export stage: the Export dialog's contents, built from the commands
    var exportStage = { shown: false, loading: false };
    function onExportStage(state) { return state.view === 'pro' && state.stage === 'export'; }
    function openExportStage() {
      if (exportStage.loading) return;
      if (!commands || !commands.exportInto) { store.set({ stage: 'write' }); return; }
      exportStage.loading = true;
      commands.exportInto(root.querySelector('.export-host')).then(function () {
        exportStage.loading = false;
        exportStage.shown = true;
        update(store.state, null);
      }, function (e) {
        exportStage.loading = false;
        store.set({ notice: e && e.message ? e.message : String(e) });
      });
    }

    // ---- the Instrument Studio and the Arpeggio Builder over Simple view (menus.md: Simple reaches everything)
    // A second copy of the stage, in a box that closes with its button or Escape, kept in step with the song while open.
    var over = false;
    function studioOptions() {
      return {
        sound: function (cell, channel) { return transport.sound(cell, channel); },
        audioLatency: function () { return transport.latency ? transport.latency() : 0; },
        lightKey: function (note) { if (keyDock) keyDock.light(note); },
        audio: function () { return transport.prepare().then(function (p) { return p.context; }); }
      };
    }
    function openOver(kind) {
      if (over) return;
      over = true;
      App.load(kind === 'studio' ? 'instrument' : 'chords').then(function () {
        var stage = kind === 'studio' ? ui.createInstrumentStudio(doc, store, studioOptions())
          : ui.createChordsStage(doc, store, { sound: function (cell, channel) { return transport.sound(cell, channel); } });
        var off = store.subscribe(function (state, changed) { stage.update(state, changed); });
        stage.update(store.state, null);
        ui.openDialog(root, {
          name: t(kind === 'studio' ? 'studio.label' : 'arp.label'), cls: 'pro-box', closeLabel: t('common.close'), closeText: true,
          escape: function (close) { off(); over = false; close(); },
          build: function () { return [stage.element]; }
        });
        // The stage draws after the box opens and may take the focus with it: Close is where it rests, so Escape reaches the box.
        doc.defaultView.setTimeout(function () {
          var close = root.querySelector('.dialog.pro-box .dialog-close');
          if (close && !root.querySelector('.dialog.pro-box').contains(doc.activeElement)) close.focus();
        }, 0);
      }, function (e) {
        over = false;
        store.set({ notice: e && e.message ? e.message : String(e) });
      });
    }

    // ---- the Pro Sound stage, the Instrument Studio
    var studio = { stage: null, loading: false };
    var proTouch = null;   // the Write stage's touch pieces, whose send() puts a key press to the grid (EDT-024)
    var playingHere = null;   // What is playing here (EDT-025): its sheet opens from More on a phone
    function onStudioStage(state) { return state.view === 'pro' && state.stage === 'sound' && !state.library; }
    function openStudio() {
      if (studio.stage || studio.loading) return;
      studio.loading = true;
      App.load('instrument').then(function () {
        studio.loading = false;
        studio.stage = ui.createInstrumentStudio(doc, store, studioOptions());
        root.querySelector('.studio-host').appendChild(studio.stage.element);
        update(store.state, null);
        placeKeys();
      }, function (e) {
        studio.loading = false;
        store.set({ notice: e && e.message ? e.message : String(e) });
      });
    }

    // ---- the Song stage
    var songStage = { stage: null, loading: false };
    function onSongStage(state) { return state.view === 'simple' && ui.simpleModel.stageFor(state.stage) === 'song'; }
    function openSong() {
      if (songStage.stage || songStage.loading) return;
      songStage.loading = true;
      App.load('song').then(function () {
        songStage.loading = false;
        songStage.stage = ui.createSongStage(doc, store, {
          soundParts: function (parts, rows) { transport.soundParts(parts, rows); }
        });
        root.querySelector('.song-host').appendChild(songStage.stage.element);
        update(store.state, null);
      }, function (e) {
        songStage.loading = false;
        store.set({ notice: e && e.message ? e.message : String(e) });
      });
    }

    // ---- the Songs in this project screen (the Song stage's Simple way in, the Song menu's Pro way in)
    var songsScreen = { stage: null, loading: false };
    function openSongs() {
      if (songsScreen.stage || songsScreen.loading) return;
      songsScreen.loading = true;
      App.load('songs').then(function () {
        songsScreen.loading = false;
        songsScreen.stage = ui.createSongsScreen(doc, store, { transport: transport });
        root.querySelector('.songs-host').appendChild(songsScreen.stage.element);
        update(store.state, null);
      }, function (e) {
        songsScreen.loading = false;
        store.set({ songsScreen: false, notice: e && e.message ? e.message : String(e) });
      });
    }

    // ---- the sound effects designer (the Sounds stage's Simple way in, Tools > Sound effects in Pro)
    var sfx = { stage: null, loading: false };
    function openSfx() {
      if (sfx.stage || sfx.loading) return;
      sfx.loading = true;
      // The song list's workings give the room its songs; the effects group its planner and kinds.
      App.load('songs').then(function () { return App.load('effects'); }).then(function () { return App.load('sfx'); }).then(function () {
        sfx.loading = false;
        sfx.stage = ui.createSfxScreen(doc, store, { transport: transport });
        root.querySelector('.sfx-host').appendChild(sfx.stage.element);
        update(store.state, null);
      }, function (e) {
        sfx.loading = false;
        store.set({ sfxScreen: false, notice: e && e.message ? e.message : String(e) });
      });
    }

    // ---- the Share stage
    var share = { stage: null, loading: false };
    function onShareStage(state) { return state.view === 'simple' && ui.simpleModel.stageFor(state.stage) === 'share'; }
    function openShare() {
      if (share.stage || share.loading) return;
      share.loading = true;
      App.load('share').then(function () {
        share.loading = false;
        var c = commands || {};
        share.stage = ui.createShareStage(doc, store, {
          save: c.share ? function (id) { c.share(id); } : null,
          openShared: c.openShared ? function (song) { return c.openShared(song); } : null,
          hearShared: c.hearShared ? function (song) { return c.hearShared(song); } : null,
          stopHearing: c.stopHearing ? function () { c.stopHearing(); } : null,
          more: c.saveAs ? function () { c.saveAs({ target: ui.shareModel.machineOf(store.state.song) }); } : null,
          // A second press stops it (UIX-023).
          hear: function () { if (store.state.playing) transport.stop(); else transport.playSong(); }
        });
        root.querySelector('.share-host').appendChild(share.stage.element);
        update(store.state, null);
      }, function (e) {
        share.loading = false;
        store.set({ notice: t('export.load-failed', { reason: e.message }) });
      });
    }

    // ---- the Start screen, the first lesson and the first-run tips (slice 8)
    // They load the first time they are needed (the style starters and the
    // songs come with them); the Help menu of Simple view reaches them too.
    var startHost = h(doc, 'div', { class: 'start-host', hidden: true });
    var start = { stage: null, loading: false, was: false };
    var lesson = { api: null, loading: false };
    var tips = null;
    var c0 = commands || {};
    function loadStart() {
      return App.load('start').then(null, function (e) {
        store.set({ notice: t('start.failed', { reason: e && e.message ? e.message : String(e) }) });
        throw e;
      });
    }
    // The lesson and the tips come after the Start screen's files, when first
    // needed; the lesson card brings the lessons with it.
    function loadLesson(withLessons) {
      return loadStart().then(function () {
        return Promise.all([App.load('lesson')].concat(withLessons ? [App.load('lessons')] : [])).then(null, function (e) {
          store.set({ notice: t('start.failed', { reason: e && e.message ? e.message : String(e) }) });
          throw e;
        });
      });
    }
    // The demo song is the open song, or is opened in place of an empty one.
    function demoOpen() {
      var demo = App.presets.songs.demo;
      if (store.state.song.title === demo.title) return Promise.resolve();
      return c0.loadDemo ? c0.loadDemo() : Promise.resolve();
    }
    function openStart() {
      if (start.stage || start.loading) return;
      start.loading = true;
      loadStart().then(function () {
        start.loading = false;
        start.stage = ui.createStartStage(doc, store, {
          playDemo: function () {
            demoOpen().then(function () {
              // Hearing the demo from Start brings its notes with it.
              if (!store.state.notes) store.set({ notes: { id: 'demo', title: store.state.song.title, hidden: false } });
              transport.toggle();
            });
          },
          // A card touched: its starter's tune, the first block once through. A second touch while it sounds stops it
          // (UIX-023); a card with no tune (Empty) stops whatever sample is sounding and plays nothing.
          sample: function (id) {
            var heard = ui.startModel.sampleOf(id);
            if (!heard) { if (store.state.sampling) transport.hush(); return; }
            if (store.state.sampling === id) { transport.hush(); return; }
            transport.stop();
            // Its tune may use moves or the scene's features: their code loads first.
            App.core.loadFeatureCode(heard.song).then(function () {
              transport.soundParts(heard.parts, heard.rows, heard.song, { sample: id });
            }, function (e) { store.set({ notice: e && e.message ? e.message : String(e) }); });
          },
          startStyle: function (id) { if (store.state.sampling) transport.hush(); if (c0.startStyle) c0.startStyle(id); },
          startEmpty: function (id) { if (store.state.sampling) transport.hush(); if (c0.startEmpty) c0.startEmpty(id); },
          startPurpose: function (id) { if (store.state.sampling) transport.hush(); if (c0.startPurpose) c0.startPurpose(id); },
          startTab: function () { if (c0.startTab) c0.startTab(); },
          // The way row at the top of Choices (UIX-046): the way in force, and a way chosen.
          way: function () { return ui.workWays.wayOf(store.state); },
          chooseWay: function (way) { ui.useWay(store, way); },
          openExample: function (id) { if (c0.openExample) c0.openExample(id); },
          lessons: function () { listLessons(); },
          open: function () { if (c0.open) c0.open(); },
          bringIn: function () { if (c0.open) c0.open(); },
          recent: function () { return c0.recent ? c0.recent().then(function (list) { return list.map(function (r) { return { songId: r.songId, title: r.title, when: ui.timeAgo ? ui.timeAgo(r.time, Date.now()) : '' }; }); }) : []; },
          openRecent: function (id) { if (c0.openRecent) c0.openRecent(id); },
          // Open a shared link (UIX-032): the box, from the Start screen on every size.
          openLink: function () {
            App.load('share').then(function () {
              ui.shareLinkUi.showOpenLink(root, { open: c0.openShared, hear: c0.hearShared, stop: c0.stopHearing });
            }, function (e) { store.set({ notice: t('export.load-failed', { reason: e.message }, store.state.view) }); });
          }
        });
        startHost.appendChild(start.stage.element);
        update(store.state, null);
        afterStart.splice(0).forEach(function (f) { f(); });
      }, function () { start.loading = false; afterStart.splice(0).forEach(function (f) { f(); }); });
    }
    function settingsStore() {
      return App.platform && App.platform.ready ? {
        get: function (key) { return App.platform.ready().then(function (a) { return a.getSetting(key); }); },
        set: function (key, value) { return App.platform.ready().then(function (a) { return a.setSetting(key, value); }); }
      } : null;
    }
    function openLesson() {
      if (lesson.api) return Promise.resolve(lesson.api);
      return loadLesson(true).then(function () {
        if (lesson.api) return lesson.api;
        lesson.api = ui.createLesson(doc, store, root, {
          startSong: function (song) { return c0.startLessonSong ? c0.startLessonSong(song) : Promise.resolve(null); },
          openSong: function (songId) { return c0.openLessonSong ? c0.openLessonSong(songId) : Promise.resolve({ ok: false }); },
          songId: function () { return c0.songId ? c0.songId() : null; },
          guide: function (topic) { if (c0.guide) c0.guide(topic); },
          settings: settingsStore()
        });
        return lesson.api;
      });
    }
    // Opens a lesson (lessons.md sections 2 and 6): Four-chord pop, the
    // first-run lesson, when none is named. The lesson opens its own song;
    // the song the person is working on stays kept and in Recent.
    function startLesson(id) {
      return openLesson().then(function (api) { return api.open(id); });
    }
    // The lessons list (lessons.md section 7), from Help > Lessons and the Start page.
    function listLessons() {
      return openLesson().then(function (api) { return api.list(); });
    }
    // File > Start page (UIX-046): always the front page; the song stays as it is.
    function startPage() {
      var app = ui.app;
      if (app && app.showFront) { app.showFront(); return; }
      store.set({ view: 'simple', start: true });
    }
    // The notes of an example song, beside the stage.
    var margin = null;
    function openMargin() {
      if (margin || !ui.createMargin) return;
      margin = ui.createMargin(doc, store, root);
    }
    // Made once: updates that come while the files load wait for the same
    // tips, and only the tips are updated when their saved choice is read,
    // not the whole screen.
    var tipsOpening = false;
    function openTips() {
      if (tips || tipsOpening) return;
      tipsOpening = true;
      loadLesson().then(function () {
        var made = ui.createTips(doc, store, root, settingsStore());
        tips = made;
        made.ready.then(function () { made.update(store.state, null); });
      }, function () { tipsOpening = false; /* no tips without the files */ });
    }
    updates.push(function (state, changed) {
      var on = state.view === 'simple' && state.start;
      root.setAttribute('data-start', on ? 'true' : 'false');
      startHost.hidden = !on;
      // Pro view has no Start screen: leaving Simple view lets it go.
      if (state.start && state.view !== 'simple') { store.set({ start: false }); return; }
      if (on) openStart();
      if (on && start.stage) {
        if (!start.was) { start.stage.shown(); loadWrite().then(null, function () { /* the notice says why */ }); }
        start.stage.update(state, changed);
      }
      start.was = on;
      if (state.lesson && !lesson.api) openLesson().then(function () { update(store.state, null); });
      if (lesson.api) lesson.api.update(state, changed);
      if (state.notes) openMargin();
      if (margin) margin.update(state, changed);
      // Tips wait until the first screen is settled, then come with each stage.
      if (state.view === 'simple' && !state.start && !tips) openTips();
      if (tips) tips.update(state, changed);
    });
    // ---- inspector (right)
    // The cell card (help text C.6) and the nine effects (C.7). The card
    // shows every effect of the cell with its full values, and is where a
    // second effect or a value too large for the grid is edited
    // (pro-grid.md sections 2 and 4).
    function inspector() {
      var where = h(doc, 'span', { class: 'card-title', 'data-help': 'inspector.cell' });
      var summary = h(doc, 'span', { class: 'card-summary' });
      var values = {};
      function line(name, mono, help) {
        values[name] = h(doc, 'span', { class: 'value' + (mono ? ' mono' : '') });
        return h(doc, 'div', { class: 'value-line', 'data-help': help || 'inspector.' + name }, [h(doc, 'span', { class: 'value-label', text: t('inspector.' + name) }), values[name]]);
      }
      // One block for each effect of the cell: its code and name, then a
      // field for each of its places, in hex, with the full value.
      var effectList = h(doc, 'div', { class: 'fx-list' });
      var effectCards = h(doc, 'div', { class: 'fx-cards' });
      // The card of a move effect (board desktop-52): what it plays, the curve, and where it is edited.
      function effectCard(effect, move, at) {
        var isMove = effect.type === 'move' || effect.type === 'buzzMove';
        var how = effect.type === 'buzzMove' ? t('inspector.effect.buzzMove.how') : isMove ? t('inspector.effect.noteMove.how') : t('inspector.effect.' + effect.type + '.how');
        var kids = [h(doc, 'div', { class: 'card-heading', text: t('inspector.effect.title', { name: t('fx.' + (effect.type === 'move' ? 'C' : effect.type === 'buzzMove' ? 'D' : effect.type === 'vibrato' ? '7' : '8')) }) })];
        if (isMove && !move) {
          kids.push(h(doc, 'p', { class: 'card-text', text: t('inspector.effect.nomove', { n: hex(effect.move, 2) }) }));
        } else {
          var curve = isMove ? move : App.core.vibratoCurve(effect.depth);
          if (isMove) {
            kids.push(h(doc, 'div', { class: 'value-line' }, [h(doc, 'span', { class: 'value-label', text: t('inspector.effect.every') }), h(doc, 'span', { class: 'value mono', text: String(effect.frames) })]));
            kids.push(h(doc, 'div', { class: 'value-line' }, [h(doc, 'span', { class: 'value-label', text: t('inspector.effect.move') }), h(doc, 'span', { class: 'value', text: hex(effect.move, 2) + ' ' + (move.name || '') })]));
          }
          if (curve) {
            var lo = Math.min.apply(null, curve.steps), hi = Math.max.apply(null, curve.steps);
            kids.push(h(doc, 'div', { class: 'fx-curve' }, [moveCurve(curve, 220, 56)]));
            kids.push(h(doc, 'div', { class: 'value-line' }, [
              h(doc, 'span', { class: 'value-label', text: t('inspector.effect.steps', { n: curve.steps.length, step: curve.hold ? t('moves.held') : curve.loop + 1 }) }),
              h(doc, 'span', { class: 'value mono', text: (lo > 0 ? '+' : '') + lo + ' to ' + (hi > 0 ? '+' : '') + hi })
            ]));
          }
        }
        kids.push(h(doc, 'p', { class: 'card-text', text: how }));
        var buttons = [h(doc, 'button', { class: 'button', type: 'button', 'data-help': 'moves.list', text: t('inspector.effect.hear'), on: { click: function () {
          var st = store.state, cell = ui.gridPattern(store).channels[at.channel][at.row] || {};
          var note = cell.note;
          for (var r = at.row; note === undefined && r >= 0; r--) { var c = ui.gridPattern(store).channels[at.channel][r]; if (c && typeof c.note === 'number') note = c.note; }
          transport.sound({ note: note === undefined ? 48 : note, sample: App.core.cellInstrument(st.song, cell) !== undefined ? App.core.cellInstrument(st.song, cell) : Math.max(0, st.instrument || 0), volume: 15, effects: [effect] }, 0);
        } } })];
        if (isMove && move) {
          buttons.push(h(doc, 'button', { class: 'button primary', type: 'button', 'data-help': 'moves.list', 'data-edit-move': '', text: t('inspector.effect.editMove'), on: { click: function () {
            store.set({ move: effect.move - 1, moveFor: store.state.instrument, view: 'pro', stage: 'sound', library: false, start: false });
          } } }));
        }
        kids.push(h(doc, 'div', { class: 'fx-card-buttons' }, buttons));
        return h(doc, 'div', { class: 'card fx-card', 'data-help': 'moves.list' }, kids);
      }
      var shownFor = null;
      function effectBlock(effect, i, where) {
        var parts = model.effectParts(effect);
        var name = t(parts.id);
        var fields = parts.places.map(function (p) {
          var label = t(p.label, { effect: name });
          var input = h(doc, 'input', {
            class: 'fx-input mono', type: 'text', spellcheck: 'false', autocomplete: 'off', maxlength: String(ui.tracker.width(p.digits)),
            'aria-label': label, title: label
          });
          input.value = hex(p.value, p.digits);
          input.readOnly = !store.state.editMode;
          input.addEventListener('change', function () {
            var text = input.value.trim();
            var value = ui.tracker.parseNumber(text, p.digits);
            var changedTo = isNaN(value) ? null : model.effectWith(effect, p.place, value, { moves: (store.state.song.moves || []).length });
            if (!changedTo || !store.state.editMode) { input.value = hex(p.value, p.digits); return; }
            store.edit(function (song) {
              return ui.gridEdit(song, where.pattern, function (view) {
                var cell = view.channels[where.channel][where.row];
                if (!cell || !cell.effects || !cell.effects[i]) return false;
                var list = cell.effects.slice();
                list[i] = changedTo;
                return model.editCell(view, where.channel, where.row, { effects: list });
              });
            }, ui.gridCellWhat(store.state.song, where));
          });
          return h(doc, 'label', { class: 'fx-place' }, [h(doc, 'span', { class: 'fx-place-name', 'aria-hidden': 'true', text: t('fx.letter.' + p.place) }), input]);
        });
        // A C or D effect: the move it plays, by its number and name
        // (pro-grid.md section 6; the curve comes with the Moves list).
        var move = model.moveOf(store.state.song, effect);
        var moveLine = move ? [h(doc, 'div', { class: 'fx-move value-line' }, [h(doc, 'span', { class: 'value', text: t('fx.move-name', { nn: hex(effect.move, 2), name: move.name }) })])] : [];
        return h(doc, 'div', { class: 'fx-edit' }, [
          h(doc, 'div', { class: 'fx-line', 'data-help': parts.id }, [h(doc, 'span', { class: 'fx-code', text: parts.code }), h(doc, 'span', { class: 'fx-name', text: name })]),
          h(doc, 'div', { class: 'fx-places' }, fields)
        ].concat(moveLine));
      }
      var cellCard = h(doc, 'div', { class: 'card' }, [
        h(doc, 'div', { class: 'card-head' }, [where, summary]),
        line('note', true), line('instrument', false),
        h(doc, 'div', { class: 'value-pair' }, [line('envelope', true), line('ornament', true)]),
        line('volume', true), line('effect', true), effectList
      ]);
      // On the virtual channel, where the note plays (pro-grid.md 8.4, board desktop-56).
      var landsValue = h(doc, 'span', { class: 'value' });
      var landsLine = h(doc, 'div', { class: 'value-line lands-line', 'data-help': 'inspector.room.title', hidden: '' }, [h(doc, 'span', { class: 'value-label', text: t('inspector.room.lands') }), landsValue]);
      updates.push(function (state) {
        if (!proReady()) return;
        var song = state.song;
        var cell = ui.gridPattern(store).channels[state.channel][state.row];
        var text = model.cellText(cell, song);
        where.textContent = t('inspector.cell', { row: hex(state.row, 2), ch: ui.gridName(song, state.channel) });
        summary.textContent = model.FIELDS.map(function (field) { return text[field] || model.EMPTY[field]; }).join(' ');
        summary.style.color = partColour(state.channel);
        values.note.textContent = text.note || model.EMPTY.note;
        var cellInst = cell ? App.core.cellInstrument(song, cell) : undefined;
        var sample = cellInst !== undefined ? App.core.instrumentOf(song, cellInst) : null;
        values.instrument.textContent = sample
          ? text.instrument + ' ' + (sample.name || t('unnamed-instrument', { nn: text.instrument }))
          : t('no-instrument');
        var env = cell ? cell.envelope : undefined;
        values.envelope.textContent = env === undefined ? model.EMPTY.envelope
          : (env === 'off' ? text.envelope : text.envelope + ' · ' + hex(env.period, 4));
        values.ornament.textContent = cell && cell.ornament !== undefined ? hex(cell.ornament, 1) : model.EMPTY.ornament;
        values.volume.textContent = cell && cell.volume !== undefined ? t('inspector.volume.value', { hex: text.volume, n: cell.volume }) : model.EMPTY.volume;
        var effects = (cell && cell.effects) || [];
        values.effect.textContent = effects.length ? effects.map(model.effectCode).join(' ') : t('inspector.effect.none');
        // The fields are made again only when the cell, its effects or edit
        // mode change, so one being typed in is not swept away.
        var at = { pattern: store.patternIndex(), channel: state.channel, row: state.row };
        var key = JSON.stringify([at, effects, state.editMode, song.moves || null]);
        if (key === shownFor) return;
        shownFor = key;
        ui.clear(effectList);
        effects.forEach(function (effect, i) { effectList.appendChild(effectBlock(effect, i, at)); });
        ui.clear(effectCards);
        effects.forEach(function (effect) {
          if (App.core.MOVE_EFFECTS[effect.type] !== undefined) effectCards.appendChild(effectCard(effect, model.moveOf(song, effect), at));
        });
      });
      // A cell cut by a column to its left (EDT-022, board desktop-54): who
      // cut it, the frames of its row and who sounded on each, the rule,
      // Hear it and Hear the channel alone.
      // The room card (pro-grid.md 8.4, boards desktop-56 and tablet-35): with the cursor on the virtual
      // channel, where its note lands and why, how many rows are open, the notes on A, B and C, the blocked
      // rows, and Hear it and Hear the channel alone.
      var roomCard = h(doc, 'div', { class: 'card room-card', 'data-help': 'inspector.room.title', hidden: '' });
      var roomFor = null;
      updates.push(function (state) {
        if (!proReady()) return;
        var grid = ui.gridPattern(store);
        var place = grid && grid.columns ? grid.columns[state.channel] : null;
        var room = place && place.virtual && model.WIDE.indexOf(state.field) === -1 ? ui.gridRoom(store) : null;
        var cell = room ? grid.channels[state.channel][state.row] : null;
        var key = room ? JSON.stringify([store.patternIndex(), state.row, store.revision ? store.revision() : null, state.song.target.stereo, room.open, cell]) : null;
        if (key === roomFor) return;
        roomFor = key;
        ui.clear(roomCard);
        var row = room ? room.rows[state.row] : null;
        landsLine.hidden = !(row && row.note && row.lands !== null && row.lands !== undefined);
        if (!room || !row) { roomCard.hidden = true; return; }
        roomCard.hidden = false;
        var song = state.song;
        var letter = function (c) { return ui.channelLetter(song, c); };
        var sides = App.core.channelSides ? App.core.channelSides(song) : [];
        if (!landsLine.hidden) landsValue.textContent = t('inspector.room.lands.value', { ch: letter(row.lands), side: sides[row.lands] ? t('grid.side.' + sides[row.lands]) : '' });
        var join = function (list) { return list.length < 2 ? list.join('') : list.slice(0, -1).join(', ') + t('inspector.room.and') + list[list.length - 1]; };
        var blockedRows = [];
        room.rows.forEach(function (rw, r) { if (!rw.open) blockedRows.push(r); });
        var shownRows = blockedRows.slice(0, 6).map(function (r) { return hex(r, 2); }).join(', ') + (blockedRows.length > 6 ? t('inspector.room.blocked.more', { n: blockedRows.length - 6 }) : '');
        // who sounds on the first blocked row names the blockers
        var firstBlocked = blockedRows.length ? room.rows[blockedRows[0]] : null;
        var blockers = [];
        if (firstBlocked) firstBlocked.sounding.forEach(function (on, c) { if (on) blockers.push(letter(c)); });
        var real = [0, 1, 2].filter(function (c) { return c < room.notes.length; });
        var aloneChannel = row.lands !== null && row.lands !== undefined ? row.lands : (row.free && row.free.length ? row.free[0] : null);
        var buttons = [h(doc, 'button', { class: 'button', type: 'button', 'data-help': 'inspector.room.hear', text: t('inspector.room.hear'), on: { click: function () {
          var c = store.state.song && ui.gridPattern(store).channels[store.state.channel][store.state.row];
          if (c && typeof c.note === 'number' && aloneChannel !== null) transport.sound(c, aloneChannel);
        } } })];
        if (aloneChannel !== null) buttons.push(h(doc, 'button', { class: 'button', type: 'button', 'data-help': 'inspector.room.hear-alone', text: t('inspector.room.hear-alone', { ch: letter(aloneChannel) }), on: { click: function () {
          var l = store.state.listening;
          if (!l.solo[aloneChannel]) store.set({ listening: mm.toggleListening(l, 'solo', aloneChannel) });
          store.set({ row: state.row });
          transport.playPattern();
        } } }));
        roomCard.appendChild(h(doc, 'div', { class: 'card-heading', text: t('inspector.room.title') }));
        roomCard.appendChild(landsLine);
        roomCard.appendChild(h(doc, 'p', { class: 'room-why', text: ui.gridVirtualWhy(store, state.row) }));
        roomCard.appendChild(h(doc, 'div', { class: 'value-line' }, [h(doc, 'span', { class: 'value-label', text: t('inspector.room.open') }), h(doc, 'span', { class: 'value mono room-open', text: t('inspector.room.open.value', { open: room.open, rows: room.rows.length }) })]));
        roomCard.appendChild(h(doc, 'div', { class: 'value-line' }, [h(doc, 'span', { class: 'value-label', text: t('inspector.room.notes', { list: real.map(letter).join(', ') }) }), h(doc, 'span', { class: 'value mono room-notes', text: real.map(function (c) { return room.notes[c]; }).join(', ') })]));
        roomCard.appendChild(h(doc, 'p', { class: 'room-blocked card-text', text: blockedRows.length ? t('inspector.room.blocked', { rows: shownRows, sounding: join(blockers) }) : t('inspector.room.none') }));
        roomCard.appendChild(h(doc, 'div', { class: 'cut-actions' }, buttons));
      });
      var cutCard = h(doc, 'div', { class: 'card cut-card', 'data-help': 'inspector.cut.title', hidden: '' });
      var cutFor = null;
      updates.push(function (state) {
        if (!proReady()) return;
        var song = state.song;
        var key = null;
        var cut = null;
        var place = null;
        if (App.core.hasExtraColumns(song) && model.WIDE.indexOf(state.field) === -1) {
          place = App.core.gridColumns(song)[state.channel];
          var cuts = place ? ui.gridCuts(store) : {};
          cut = place ? (cuts[App.core.columnKey(place.channel, place.column)] || {})[state.row] : null;
          if (cut) key = JSON.stringify([store.patternIndex(), state.channel, state.row, cut, store.revision ? store.revision() : null, ui.gridPattern(store).channels[state.channel][state.row]]);
        }
        if (key === cutFor) return;
        cutFor = key;
        ui.clear(cutCard);
        if (!cut) { cutCard.hidden = true; return; }
        cutCard.hidden = false;
        cutCard.style.setProperty('--cut-colour', 'var(--part-' + ui.PART_OF_CHANNEL[(place.channel + 3 * cut.by) % 9] + ')');
        var by = App.core.columnName(place.channel, cut.by);
        var letter = ui.channelLetter(song, place.channel);
        // The cell's row and the next row, frame by frame, each box in the colour of
        // the column that sounded on it, numbered; and a key of who sounds.
        var colour = function (column) { return 'var(--part-' + ui.PART_OF_CHANNEL[(place.channel + 3 * column) % 9] + ')'; };
        var grid = App.core.gridColumns(song);
        var soundOf = function (column, row) {
          var at = grid.findIndex(function (g) { return g.channel === place.channel && g.column === column; });
          var cells = at === -1 ? [] : ui.gridPattern(store).channels[at];
          for (var r = row; r >= 0; r--) {
            var c = cells[r];
            var cInst = c ? App.core.cellInstrument(song, c) : undefined;
            if (typeof cInst === 'number') var named = App.core.instrumentOf(song, cInst);
            return named && named.name ? named.name : t('unnamed-instrument', { nn: hex(model.placeOf(song, cInst) + 1, 2) });
          }
          return '';
        };
        var shown = App.core.columnStrip(song, store.patternIndex(), place.channel, state.row) || { rows: [{ row: state.row, frames: cut.frames }], frames: [] };
        var strip = h(doc, 'div', { class: 'cut-strip', role: 'img', 'aria-label': t('inspector.cut.strip', { lost: cut.lost, frames: cut.frames, col: by }) });
        var seen = {};
        var number = 0;
        shown.rows.forEach(function (rowInfo) {
          var boxes = h(doc, 'div', { class: 'cut-frames' });
          shown.frames.filter(function (fr) { return fr.row === rowInfo.row; }).forEach(function (fr) {
            var lostHere = fr.on[place.column] && fr.win !== place.column;
            if (fr.win !== -1) seen[fr.win] = true;
            boxes.appendChild(h(doc, 'span', { class: 'cut-frame' + (lostHere ? ' lost' : '') + (fr.win === -1 ? ' silent' : ''), style: '--cut-colour: ' + (fr.win === -1 ? 'transparent' : colour(fr.win)) }, [
              h(doc, 'span', { class: 'cut-box' }),
              h(doc, 'span', { class: 'cut-frame-no', text: String(number) })
            ]));
            number += 1;
          });
          strip.appendChild(h(doc, 'div', { class: 'cut-row' }, [h(doc, 'span', { class: 'cut-row-label', text: t('inspector.cut.row', { row: hex(rowInfo.row, 2) }) }), boxes]));
        });
        var order = Object.keys(seen).map(Number).sort(function (a, b) { return (a === cut.by ? -1 : b === cut.by ? 1 : a - b); });
        var keyEl = h(doc, 'div', { class: 'cut-key' }, order.map(function (column) {
          var sound = soundOf(column, state.row);
          return h(doc, 'span', { class: 'cut-key-item', style: '--cut-colour: ' + colour(column) }, [
            h(doc, 'span', { class: 'cut-swatch' }),
            h(doc, 'span', { text: App.core.columnName(place.channel, column) + (sound ? ' ' + sound : '') })
          ]);
        }));
        var cell = ui.gridPattern(store).channels[state.channel][state.row];
        cutCard.appendChild(h(doc, 'div', { class: 'card-heading', text: t('inspector.cut.title', { col: by }) }));
        cutCard.appendChild(h(doc, 'p', { class: 'cut-body', text: t('inspector.cut.body', { col: by, lost: cut.lost, frames: cut.frames, row: hex(state.row, 2) }) }));
        cutCard.appendChild(strip);
        cutCard.appendChild(keyEl);
        cutCard.appendChild(h(doc, 'p', { class: 'cut-rule', text: t('inspector.cut.rule') }));
        cutCard.appendChild(h(doc, 'div', { class: 'cut-actions' }, [
          h(doc, 'button', { class: 'button', type: 'button', 'data-help': 'inspector.cut.hear', text: t('inspector.cut.hear'), on: { click: function () { if (cell && typeof cell.note === 'number') transport.sound(cell, place.channel); } } }),
          h(doc, 'button', { class: 'button', type: 'button', 'data-help': 'inspector.cut.hear-alone', text: t('inspector.cut.hear-alone', { ch: letter }), on: { click: function () {
            var l = store.state.listening;
            if (!l.solo[place.channel]) store.set({ listening: mm.toggleListening(l, 'solo', place.channel) });
            store.set({ row: state.row });
            transport.playPattern();
          } } })
        ]));
      });
      // With the cursor on the row-wide columns: each channel that sets the
      // envelope or the noise on that row, when more than one does
      // (pro-grid.md section 5, inspector.row-shared).
      var sharedCards = h(doc, 'div', { class: 'row-shared-list' });
      var sharedFor = null;
      updates.push(function (state) {
        if (!proReady()) return;
        var lists = model.WIDE.indexOf(state.field) === -1 ? null : model.rowShared({ rows: store.pattern().rows, channels: App.core.positionCells(store.pattern()) }, state.row);
        var key = JSON.stringify(lists);
        if (key === sharedFor) return;
        sharedFor = key;
        ui.clear(sharedCards);
        if (!lists) return;
        [['envelope', lists.envelope], ['noise', lists.noise]].forEach(function (pair) {
          if (pair[1].length < 2) return;
          sharedCards.appendChild(h(doc, 'div', { class: 'card row-shared', 'data-help': 'inspector.row-shared' }, [
            h(doc, 'div', { class: 'card-heading', text: t('inspector.row-shared', { kind: t('inspector.row-shared.' + pair[0]) }) })
          ].concat(pair[1].map(function (item) {
            return h(doc, 'div', { class: 'value-line' }, [
              h(doc, 'span', { class: 'value-label', style: 'color: ' + partColour(item.channel), text: ui.channelLetter(state.song, item.channel) }),
              h(doc, 'span', { class: 'value mono', text: item.text })
            ]);
          }))));
        });
      });
      var help = h(doc, 'div', { class: 'card fx-help', 'data-help': 'inspector.effect-help' }, [
        h(doc, 'div', { class: 'card-heading', text: t('inspector.effect-help') })
      ]);
      // The nine effects' lines come with the Pro grid's rules.
      fillEffectHelp = function () {
        if (help.children.length > 1) return;
        model.EFFECT_HELP.forEach(function (fx) {
          help.appendChild(h(doc, 'div', { class: 'fx-line', 'data-help': fx.id }, [h(doc, 'span', { class: 'fx-code', text: fx.code }), h(doc, 'span', { class: 'fx-name', text: t(fx.id) })]));
        });
      };
      // In Tab the panel is titled Tab, as the board desktop-16-tab has it.
      var panelTitle = h(doc, 'span', { class: 'panel-title', 'data-help': 'inspector.panel', text: t('inspector.panel') });
      updates.push(function (state) {
        var tab = state.view === 'pro' && state.stage === 'write' && state.displayMode === 'tab';
        panelTitle.textContent = t(tab ? 'write.mode.tab' : 'inspector.panel');
      });
      var full = h(doc, 'div', { class: 'inspector-full', role: 'document', 'aria-label': t('inspector.panel') }, [
        h(doc, 'div', { class: 'panel-head' }, [
          panelTitle,
          iconButton('right', t('inspector.collapse'), { help: 'inspector.collapse', click: function () { store.set({ panels: { right: 'collapsed' } }); } })
        ]),
        h(doc, 'div', { class: 'panel-scroll padded' }, [cellCard, roomCard, cutCard, effectCards, sharedCards, help])
      ]);
      var rail = h(doc, 'div', { class: 'inspector-rail' }, [
        iconButton('left', t('inspector.expand'), { cls: 'rail', help: 'inspector.collapse', click: function () { store.set({ panels: { right: 'docked' } }); } })
      ]);
      // The History panel (UIX-007) takes the inspector's place while it is
      // asked for; its files load the first time (NFR-008).
      var historySlot = h(doc, 'div', { class: 'history-slot', role: 'document' });
      // The Polish stage's sound check stands in the same place.
      var polishSlot = h(doc, 'div', { class: 'polish-slot', role: 'document' });
      var panel = h(doc, 'aside', { class: 'inspector', 'aria-label': t('inspector.panel') }, [full, historySlot, polishSlot, rail, edgeFor('right')]);
      var historyMounted = false;
      updates.push(function (state) {
        panel.classList.toggle('collapsed', state.panels.right !== 'docked');
        panel.classList.toggle('show-history', !!state.history);
        panel.classList.toggle('show-polish', state.view === 'pro' && state.stage === 'polish' && !state.history);
        if (state.history && !historyMounted) {
          historyMounted = true;
          App.load('palette').then(function () {
            ui.mountHistory(historySlot, store, { close: iconButton('right', t('inspector.collapse'), { help: 'inspector.collapse', click: function () { store.set({ history: false }); } }) });
          }, function () { historyMounted = false; });
        }
      });
      return panel;
    }

    // ---- mixer dock (bottom): a strip for each channel, then Noise and
    // Envelope (EDT-004, help text C.8, the approved Pro write board). Mute
    // and solo are the store's `listening`, which only changes what is
    // heard. Meters and scopes show the frame being heard, drawn at most
    // once a screen refresh, and only while the dock is open.
    var mm = ui.mixerModel;
    var mixerCost = { draws: 0, totalMs: 0, maxMs: 0 };

    // The mute and solo buttons of the dock, kept in step with the setting.
    var listenButtons = [];
    function listenPressed(l, kind, which) {
      return !!(typeof which === 'number' ? l[kind][which] : l[kind + which.charAt(0).toUpperCase() + which.slice(1)]);
    }
    function listenButton(kind, which, label, help) {
      var b = iconButton(kind === 'mute' ? 'mute' : 'solo', label, {
        cls: 'sm listen-' + kind, help: help, pressed: listenPressed(store.state.listening, kind, which),
        click: function () { store.set({ listening: mm.toggleListening(store.state.listening, kind, which) }); }
      });
      listenButtons.push({ button: b, kind: kind, which: which });
      return b;
    }
    updates.push(function (state, changed) {
      if (changed && changed.indexOf('listening') === -1) return;
      listenButtons.forEach(function (x) { x.button.setAttribute('aria-pressed', String(listenPressed(state.listening, x.kind, x.which))); });
    });

    // which: a channel number, 'noise' or 'envelope'.
    function strip(which, letter, colour) {
      var channel = typeof which === 'number';
      var label = channel ? letter : t('mixer.' + which);
      var name = h(doc, 'span', { class: 'strip-name', text: label });
      var value = h(doc, 'span', { class: 'strip-value mono', 'data-help': channel ? 'mixer.level' : 'mixer.' + which });
      var scope = h(doc, 'canvas', { class: 'strip-scope', 'aria-hidden': 'true' });
      var fill = h(doc, 'span', { class: 'strip-level-fill', 'data-level': '0' });
      var lights = null;
      var foot = [];
      if (channel) {
        lights = {
          t: h(doc, 'span', { class: 'tne-t', text: t('mixer.tne.t') }),
          n: h(doc, 'span', { class: 'tne-n', text: t('mixer.tne.n') }),
          e: h(doc, 'span', { class: 'tne-e', text: t('mixer.tne.e') })
        };
        foot.push(h(doc, 'span', { class: 'tne', 'data-help': 'mixer.tne', title: t('mixer.tne') }, [lights.t, lights.n, lights.e]));
        foot.push(h(doc, 'span', { class: 'grow' }));
      } else {
        // Where the strip is narrow its words end with dots and show whole on hover (layout.md 3, as the song title).
        foot.push(ui.setTip(h(doc, 'span', { class: 'strip-note', text: t('mixer.shared') }), t('mixer.shared')));
      }
      foot.push(listenButton('mute', which, channel ? t('mixer.mute', { ch: label }) : t('mixer.mute-' + which), channel ? 'mixer.mute' : 'mixer.mute-' + which));
      foot.push(listenButton('solo', which, channel ? t('mixer.solo', { ch: label }) : t('mixer.solo-' + which), channel ? 'mixer.solo' : 'mixer.solo-' + which));
      // On a touch screen the level bar is drawn as a slider (help text C.8
      // and L): a reading of the level heard, not a control, for the song's
      // volumes are in its notes and mute and solo are the screen's own.
      var thumb = h(doc, 'span', { class: 'strip-thumb', 'aria-hidden': 'true' });
      var levelBar = h(doc, 'div', { class: 'strip-level' }, [fill, thumb]);
      if (channel) {
        levelBar.setAttribute('role', 'meter');
        levelBar.setAttribute('aria-label', t('touch.mixer.volume', { ch: label }));
        levelBar.setAttribute('aria-valuemin', '0');
        levelBar.setAttribute('aria-valuemax', '15');
        levelBar.setAttribute('aria-valuenow', '0');
        levelBar.setAttribute('data-help', 'touch.mixer.volume');
      }
      var el = h(doc, 'div', { class: 'strip', style: '--part: ' + colour, 'data-help': channel ? 'mixer.strip' : 'mixer.' + which }, [
        h(doc, 'div', { class: 'strip-head' }, [name, value]),
        scope,
        levelBar,
        h(doc, 'div', { class: 'strip-foot' }, foot)
      ]);
      var strip = { el: el, which: which, letter: letter, name: name, value: value, scope: scope, fill: fill, thumb: thumb, bar: levelBar, lights: lights, shown: {}, colour: null, size: null };
      // The scope's size is read again only when it changes (a panel dragged, the window, Text size), never on every
      // frame drawn (optimisation review A2): the observer is told after the browser's own layout.
      if (win.ResizeObserver) new win.ResizeObserver(function () { strip.size = null; }).observe(scope);
      return strip;
    }

    var dockTab = 'mixer';
    var showTab = function () {};
    var keysHost = null;

    // ---- the one keyboard dock (UIX-042, EDT-024, NFR-011; board desktop-215b): key-dock.js draws it; it is placed
    // here. A desktop shows it as the bottom dock's Keyboard tab; a tablet and a phone under the grid on the Write
    // stage and under the Instrument Studio on the Sound stage; Simple view under its work area. It is switched on
    // and off by the Keys box's keyboard button, Alt+K and its own Hide; one a screen, and nothing of it is stored.
    var keyDock = null;
    var keyboardButton = null;
    var simpleKeysHost = null;
    // Shown or not, for each place that is not the desktop's dock (whose Keyboard tab says it): a tablet and a phone
    // show it at first, the Timeline layout on a tablet keeps it waiting, Simple view keeps it waiting.
    var keysShown = { tablet: true, phone: true, 'tablet-timeline': false, 'phone-timeline': false, simple: false };
    // The fold engine folded the tablet's keyboard in a short mouse window (ui.fitPanels, keysFolded); the user
    // opened it on purpose in this layout class (it then stays open).
    var keysFolded = false;
    var keysPinned = false;
    function keysPlace(state) {
      if (state.view === 'simple') return 'simple';
      if (state.view !== 'pro') return null;
      if (state.layoutClass === 'desktop') return 'dock';
      if (state.stage === 'sound' && !state.library) return 'studio';
      return state.stage === 'write' ? 'grid' : null;
    }
    function keysFlag(state) { return state.view === 'simple' ? 'simple' : state.layoutClass + (state.proLayout === 'timeline' ? '-timeline' : ''); }
    function keysAreOn(state) {
      if (keysPlace(state) === 'dock') return dockTab === 'keyboard' && state.panels.bottom === 'dock';
      var f = keysFlag(state);
      // Folded by the short form (layout.md 2.1, UIX-039): the keyboard button and Alt+K bring it back.
      if (keysFolded && keysPlace(state) === 'grid') return false;
      return Object.prototype.hasOwnProperty.call(keysShown, f) ? keysShown[f] : true;
    }
    function setKeysOn(on) {
      var state = store.state;
      if (keysPlace(state) === 'dock') {
        dockTab = on ? 'keyboard' : 'mixer';
        if (on && state.panels.bottom !== 'dock') store.set({ panels: { bottom: 'dock' } });
        showTab();
        return;
      }
      keysShown[keysFlag(state)] = on;
      // Asked for: the short form leaves it open from now on, and the work column scrolls instead (layout.md 2).
      keysPinned = on;
      if (on) keysFolded = false;
      placeKeys();
      // On a tablet the keyboard and the mixer are never both open when that leaves the tracker under its 8 rows
      // (layout.md 6.1): opening the keyboard puts the mixer away.
      if (on && state.layoutClass === 'tablet' && state.panels.bottom === 'dock' && keysOpen() && !bothFit()) store.set({ panels: { bottom: 'collapsed' } });
      measure();
    }
    function toggleKeys() {
      if (!keyDock) return;
      setKeysOn(!(keyDock.element.parentNode && !keyDock.element.hidden && keysAreOn(store.state)));
    }
    // The dock into its place for the screen shown, shown or hidden.
    function placeKeys() {
      if (!keyDock) return;
      var state = store.state, where = keysPlace(state), host = null;
      if (where === 'dock') host = keysHost;
      else if (where === 'grid') host = proEl;
      else if (where === 'studio') host = studio.stage ? studio.stage.element : null;
      else if (where === 'simple') host = simpleKeysHost;
      var el = keyDock.element;
      // Under the grid it is the Write area's last piece (the display modes and the Timeline go in before it).
      if (host && (el.parentNode !== host || (where === 'grid' && host.lastElementChild !== el))) host.appendChild(el);
      var on = !!host && keysAreOn(state);
      if (el.hidden !== !on) el.hidden = !on;
      // The phone held sideways gives the grid the pad's place (phone.css).
      if (proEl) proEl.classList.toggle('keys-off', !(on && where === 'grid'));
      if (simpleKeysHost) simpleKeysHost.hidden = !(on && where === 'simple');
      if (where !== 'studio') keyDock.light(null);
      else if (studio.stage) studio.stage.drawKeys();
      var gridOn = !!(proTouch && state.view === 'pro' && state.stage === 'write');
      if (el.getAttribute('data-place') !== (where || 'none') || (el.getAttribute('data-grid') === 'on') !== gridOn) keyDock.placed(where || 'none');
      if (keyboardButton) keyboardButton.setAttribute('aria-pressed', String(on));
    }
    function makeKeyDock() {
      keyDock = ui.createKeyDock(doc, store, {
        grid: function () { return proTouch && store.state.view === 'pro' && store.state.stage === 'write' ? proTouch : null; },
        hide: function () { setKeysOn(false); },
        openInspector: function () { store.set({ panels: { right: 'docked' } }); },
        keysNow: keysCurrent,
        // Size (a desktop): the bottom dock's own height, as its edge sets it, so the keys have the height asked.
        size: {
          keys: function () { return (keyDock && keyDock.piano.element.offsetHeight / scale) || ui.keyDockSizes[0].keys; },
          set: function (px) {
            var section = keysHost && keysHost.closest ? keysHost.closest('.dock') : null;
            if (!section || !choices || !choices.sizes || store.state.layoutClass !== 'desktop') return;
            choices.sizes.set('desktop', 'bottom', Math.round((section.offsetHeight - keyDock.piano.element.offsetHeight) / scale + px));
            measure();
          }
        }
      });
      updates.push(function () { placeKeys(); });
    }
    function dock() {
      keysHost = h(doc, 'div', { class: 'dock-keys', hidden: true });
      var strips = h(doc, 'div', { class: 'strips' });
      var mini = h(doc, 'div', { class: 'dock-mini' });
      var made = [];
      var minis = [];             // the folded dock's meters, one per channel
      var madeFor = -1;           // the channel count the strips were made for
      var heard = null;           // the frame being heard: { frame, chips }, or null
      var drawPending = false;
      var shapes = [];            // per chip: { shape, frame } of the last envelope shape written
      var scratch = [];           // per chip: the frame as heard, written by listenFrame
      var reduce = win.matchMedia ? win.matchMedia('(prefers-reduced-motion: reduce)') : null;

      updates.push(function (state, changed) {
        var count = App.core.songChips.channelCount(state.song);
        if (count !== madeFor) {
          madeFor = count;
          ui.clear(strips);
          ui.clear(mini);
          listenButtons = [];
          made = [];
          minis = [];
          for (var c = 0; c < count; c++) {
            var letter = ui.channelLetter(state.song, c);
            made.push(strip(c, letter, partColour(c)));
            // Folded, each channel keeps a small level meter (the laptop board).
            var miniFill = h(doc, 'span', { class: 'mini-fill', 'data-level': '0' });
            minis.push({ fill: miniFill, shown: {} });
            mini.appendChild(h(doc, 'span', { class: 'mini', style: '--part: ' + partColour(c) }, [h(doc, 'span', { class: 'mini-bar' }, [miniFill]), h(doc, 'span', { text: letter })]));
          }
          made.push(strip('noise', null, 'var(--noise)'), strip('envelope', null, 'var(--text-2)'));
          made.forEach(function (m) { strips.appendChild(m.el); });
          soon();
        } else if (changed && changed.indexOf('song') === -1 && changed.indexOf('position') === -1 && changed.indexOf('playPosition') === -1) {
          return;
        }
        if (!proReady()) return;
        // Each channel strip names the instrument it plays: the one most
        // used in the pattern being played, or on screen, as the grid's
        // channel heads do.
        var song = state.song;
        var pattern = song.patterns[song.positions[state.playPosition === null ? state.position : state.playPosition]];
        made.forEach(function (m) {
          if (typeof m.which !== 'number') return;
          var shown = pattern ? { rows: pattern.rows, channels: App.core.positionCells(pattern) } : null;
          var most = shown && m.which < shown.channels.length ? model.mostUsedSample(shown, m.which, song) : null;
          var sample = most === null ? null : App.core.instrumentOf(song, most);
          var label = sample ? t('mixer.strip', { ch: m.letter, name: sample.name || t('unnamed-instrument', { nn: hex(model.placeOf(song, most) + 1, 2) }) }) : m.letter;
          if (m.name.textContent !== label) m.name.textContent = label;
        });
      });

      function setText(m, text) { if (m.shown.value !== text) { m.shown.value = text; m.value.textContent = text; } }
      function setLevel(m, level) {
        if (m.shown.level === level) return;
        m.shown.level = level;
        m.fill.style.transform = 'scaleX(' + level + ')';
        m.fill.setAttribute('data-level', String(level));
        if (m.thumb) m.thumb.style.left = (level * 100) + '%';
      }
      function setLight(el, on) { if (el.classList.contains('lit') !== on) el.classList.toggle('lit', on); }

      // Draws a trace (values 0 to 1) across the scope in the strip's colour,
      // or clears it.
      function scopeSize(m) {
        if (!m.size || !win.ResizeObserver) m.size = { w: m.scope.clientWidth, h: m.scope.clientHeight };
        return m.size;
      }
      function trace(m, values) {
        var c = m.scope;
        var ratio = win.devicePixelRatio || 1;
        var size = scopeSize(m);
        var w = Math.max(1, Math.round(size.w * ratio));
        var ht = Math.max(1, Math.round(size.h * ratio));
        if (c.width !== w || c.height !== ht) { c.width = w; c.height = ht; }
        var g = c.getContext && c.getContext('2d');
        if (!g) return;
        g.clearRect(0, 0, w, ht);
        if (!values) return;
        if (!m.colour) m.colour = win.getComputedStyle(c).color;
        var pad = 2 * ratio;
        g.strokeStyle = m.colour;
        g.lineWidth = 1.5 * ratio;
        g.lineJoin = 'round';
        g.beginPath();
        for (var i = 0; i < values.length; i++) {
          var x = i * (w - 1) / (values.length - 1);
          var y = ht - pad - values[i] * (ht - 2 * pad);
          if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke();
      }

      var REST = { volume: 0, level: 0, tone: false, noise: false, envelope: false };
      function draw() {
        drawPending = false;
        var where = store.state.panels.bottom;
        if ((where !== 'dock' && where !== 'collapsed' && where !== 'sheet') || !made.length) return;
        // The dock is Pro's: Simple never shows it, so nothing is drawn while Simple plays (optimisation review A2).
        if (store.state.view !== 'pro') return;
        var began = win.performance.now();
        var song = store.state.song;
        var clock = song.target.clock;
        var mask = mm.maskFor(store.state.listening);
        var still = !!(reduce && reduce.matches);
        var seed = still ? 1 : undefined;
        var rate = App.core.rateOf(song);
        var heardNow = [];        // per chip: { r, read }
        if (heard) {
          heard.chips.forEach(function (regs, chip) {
            var r = mask ? App.engine.listenFrame(regs, mask, chip, scratch[chip] || (scratch[chip] = new Array(14))) : regs;
            heardNow[chip] = { r: r, read: mm.readings(r) };
          });
        }
        if (where !== 'dock') {
          minis.forEach(function (m, c) {
            var now = heardNow[App.core.songChips.chipOf(c)];
            setLevel(m, now ? now.read.channels[App.core.songChips.placeOf(c)].level : 0);
          });
        } else made.forEach(function (m) {
          var points = Math.max(16, Math.min(160, Math.round(scopeSize(m).w / 2)));
          if (typeof m.which === 'number') {
            var chip = App.core.songChips.chipOf(m.which);
            var place = App.core.songChips.placeOf(m.which);
            var now = heardNow[chip];
            var mark = shapes[chip];
            var ch = now ? now.read.channels[place] : REST;
            setText(m, t('mixer.level', { n: ch.volume }));
            setLevel(m, ch.level);
            if (m.shown.volume !== ch.volume) { m.shown.volume = ch.volume; m.bar.setAttribute('aria-valuenow', String(ch.volume)); }
            setLight(m.lights.t, ch.tone);
            setLight(m.lights.n, ch.noise);
            setLight(m.lights.e, ch.envelope);
            trace(m, now && ch.level > 0 ? mm.scopeTrace(now.r, place, {
              clock: clock, points: points, seed: seed, shape: mark ? mark.shape : null,
              envelopeTime: mark && heard.frame >= mark.frame ? (heard.frame - mark.frame) / rate : 0
            }) : null);
            return;
          }
          var first = heardNow[0];
          if (m.which === 'noise') {
            var level = first ? first.read.noise.level : 0;
            setText(m, t('mixer.noise.period', { n: hex(first ? first.read.noise.period : 0, 2) }));
            setLevel(m, level);
            // The noise generator alone, at the loudest level that uses it.
            trace(m, level > 0 ? mm.scopeTrace([0, 0, 0, 0, 0, 0, first.r[6], 0x37, Math.round(level * 15), 0, 0, 0, 0, 0xff], 0, { clock: clock, points: points, seed: seed }) : null);
          } else {
            var shape = shapes[0] ? shapes[0].shape : null;
            var on = first ? first.read.envelope.level : 0;
            setText(m, shape === null ? '' : t('mixer.envelope.shape', { n: hex(shape, 1) }));
            setLevel(m, on);
            trace(m, on && shape !== null ? mm.envelopeTrace(shape, { points: points }) : null);
          }
        });
        var spent = win.performance.now() - began;
        mixerCost.draws += 1;
        mixerCost.totalMs += spent;
        if (spent > mixerCost.maxMs) mixerCost.maxMs = spent;
      }

      function soon() {
        if (drawPending) return;
        drawPending = true;
        if (win.requestAnimationFrame) win.requestAnimationFrame(draw); else win.setTimeout(draw, 16);
      }
      transport.onHeard(function (now) {
        heard = now;
        if (!now) shapes = [];
        // The shape is written only on the frame a sound starts it, which
        // may not be one that is drawn: kept from every frame heard.
        else now.chips.forEach(function (regs, chip) { if (regs[13] !== 0xff) shapes[chip] = { shape: regs[13] & 0x0f, frame: now.frame }; });
        soon();
      });
      updates.push(function (state, changed) {
        if (!changed) return;
        if (changed.indexOf('theme') !== -1) made.forEach(function (m) { m.colour = null; });
        if (['listening', 'panels', 'theme', 'view'].some(function (k) { return changed.indexOf(k) !== -1; })) soon();
      });

      var toggle = iconButton('down', t('mixer.collapse'), {
        help: 'mixer.collapse',
        click: function () { store.set({ panels: { bottom: store.state.panels.bottom === 'dock' ? 'collapsed' : 'dock' } }); }
      });
      // The Keyboard tab shows the Sound stage's keyboard (M4.2); it is
      // there once that stage has loaded, and is chosen when the stage opens.
      var mixerTab = h(doc, 'button', { class: 'dock-tab selected', type: 'button', role: 'tab', 'aria-selected': 'true', 'data-help': 'mixer.tab.mixer', on: { click: function () { dockTab = 'mixer'; showTab(); } } }, [ui.icon(doc, 'mixer', 13), h(doc, 'span', { text: t('mixer.tab.mixer') })]);
      var keysTab = h(doc, 'button', { class: 'dock-tab', type: 'button', role: 'tab', 'aria-selected': 'false', 'data-help': 'mixer.tab.keyboard', on: { click: function () { setKeysOn(true); } } }, [ui.icon(doc, 'keyboard', 13), h(doc, 'span', { text: t('mixer.tab.keyboard') })]);
      // Registers: the sixteen values the chip is given for the frame being heard (what the song writes to it).
      var registersTab = h(doc, 'button', { class: 'dock-tab', type: 'button', role: 'tab', 'aria-selected': 'false', 'data-help': 'mixer.tab.registers', on: { click: function () { dockTab = 'registers'; showTab(); drawRegisters(); } } }, [ui.icon(doc, 'chip', 13), h(doc, 'span', { text: t('mixer.tab.registers') })]);
      var registerCells = [];
      for (var r = 0; r < 16; r += 1) {
        registerCells.push(h(doc, 'span', { class: 'register-value', text: '--' }));
      }
      var registersHost = h(doc, 'div', { class: 'dock-registers', hidden: true, role: 'tabpanel', 'aria-label': t('mixer.tab.registers') }, registerCells.map(function (cell, i) {
        return h(doc, 'div', { class: 'register' }, [h(doc, 'span', { class: 'register-name', text: 'R' + i.toString(16).toUpperCase() }), cell]);
      }));
      function drawRegisters() {
        if (registersHost.hidden) return;
        var regs = heard && heard.chips ? heard.chips[0] : null;
        registerCells.forEach(function (cell, i) {
          var v = regs ? regs[i] : null;
          cell.textContent = v === null || v === undefined || v === 0xff && i === 13 ? '--' : hex(v, 2);
        });
      }
      transport.onHeard(function () { drawRegisters(); });
      var tabs = h(doc, 'div', { class: 'dock-tabs', role: 'tablist' }, [
        mixerTab,
        keysTab,
        registersTab
      ]);
      // On a tablet or phone the dock is a pull-up sheet (boards tablet-04 and
      // phone-04): a grabber over its bar that pulls it up and puts it away.
      var grabber = h(doc, 'div', { class: 'dock-grabber', 'aria-hidden': 'true', on: { click: function () { toggle.click(); } } }, [h(doc, 'span', { class: 'dock-grabber-bar' })]);
      var section = h(doc, 'section', { class: 'dock', 'aria-label': t('dock.label'), 'data-help': 'mixer.dock' }, [
        grabber,
        h(doc, 'div', { class: 'dock-bar' }, [tabs, mini, h(doc, 'span', { class: 'grow' }), toggle]),
        strips,
        keysHost,
        registersHost,
        edgeFor('bottom')
      ]);
      showTab = function () {
        var keys = dockTab === 'keyboard';
        var regs = dockTab === 'registers';
        strips.hidden = keys || regs;
        keysHost.hidden = !keys;
        registersHost.hidden = !regs;
        mixerTab.classList.toggle('selected', !keys && !regs);
        mixerTab.setAttribute('aria-selected', String(!keys && !regs));
        keysTab.classList.toggle('selected', keys);
        keysTab.setAttribute('aria-selected', String(keys));
        registersTab.classList.toggle('selected', regs);
        registersTab.setAttribute('aria-selected', String(regs));
        placeKeys();
      };
      // Escape puts the pull-up sheet away on a tablet or phone, as its Close does.
      doc.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape' || e.defaultPrevented || store.state.layoutClass === 'desktop' || store.state.panels.bottom !== 'dock') return;
        e.preventDefault();
        store.set({ panels: { bottom: 'collapsed' } });
      });
      var lastStage = null;
      updates.push(function (state) {
        var onSound = state.view === 'pro' && state.stage === 'sound';
        if (lastStage !== onSound) {
          lastStage = onSound;
          dockTab = onSound ? 'keyboard' : 'mixer';
          showTab();
        }
      });
      updates.push(function (state) {
        var open = state.panels.bottom === 'dock';
        section.classList.toggle('collapsed', !open);
        // The phone's sheet has a Close (help text L); the others a chevron.
        var closing = open && state.layoutClass === 'phone';
        var label = closing ? t('touch.close') : t(open ? 'mixer.collapse' : 'mixer.expand');
        toggle.setAttribute('aria-label', label);
        ui.setTip(toggle, label);
        toggle.setAttribute('data-help', closing ? 'touch.close' : 'mixer.collapse');
        ui.clear(toggle).appendChild(ui.icon(doc, closing ? 'close' : open ? 'down' : 'up', 14));
      });
      return section;
    }

    // ---- status bar
    function statusBar() {
      var keysSay = h(doc, 'span', { class: 'status-keys', 'data-help': 'status.keys' }, [h(doc, 'span', { class: 'status-dot' }), h(doc, 'span', { class: 'status-keys-text' })]);
      var theme = h(doc, 'button', {
        class: 'status-button', type: 'button', 'data-help': 'status.theme',
        on: { click: function () { store.set({ theme: ui.THEMES[(ui.THEMES.indexOf(store.state.theme) + 1) % ui.THEMES.length] }); } }
      });
      var clock = h(doc, 'span', { class: 'mono pro-only', 'data-help': 'status.clock' });
      // Player time and Song size (board desktop-29): what the song costs on the Spectrum, worked out
      // by the game export's own build once the song has stopped changing for a few seconds and is not playing (the writers
      // load the first time it is wanted, with no words or styles of the Export dialog). The build is paced
      // (formats.buildGamePaced: steps run by the paced runner, the page free between them), one at a time; a newer
      // edit or Play drops it, and what it had finished is kept for the next (UIX-023).
      // The waits [A]: 4,000 ms after the last change, and 1,500 ms between looks while the song plays.
      var playerTime = h(doc, 'span', { class: 'mono pro-only', 'data-help': 'status.player-time', hidden: true });
      var songSize = h(doc, 'span', { class: 'mono pro-only', 'data-help': 'status.song-size', hidden: true });
      var figuresTimer = null;
      function figures() {
        // Never while the song plays: the page's time is the music's then, so it waits for the stop.
        if (store.state.playing) { figuresTimer = win.setTimeout(figures, 1500); return; }
        var song = store.state.song;
        var hasNotes = song.patterns.some(function (p) { return App.core.positionCells(p).some(function (c) { return c.some(function (x) { return x && x.note !== undefined; }); }); });
        if (!hasNotes) { playerTime.hidden = songSize.hidden = true; return; }
        var stale = function () { return store.state.song !== song; };
        App.load('figures').then(function () {
          if (stale()) return null;
          return App.formats.buildGamePaced(song, { target: song.target.machine, address: 32768 }, { stop: function () { return stale() || store.state.playing; } });
        }).then(function (r) {
          if (stale()) return;
          // Dropped because the song began to play: asked again once it stops.
          if (r === null) { if (store.state.playing) { if (figuresTimer) win.clearTimeout(figuresTimer); figuresTimer = win.setTimeout(figures, 1500); } return; }
          if (!r || !r.ok) { playerTime.hidden = songSize.hidden = true; return; }
          playerTime.textContent = t('status.player-time', { n: Math.max(1, Math.round(r.slowest * 100)) });
          songSize.textContent = t('status.song-size', { kb: (r.data.length / 1024).toFixed(1) });
          playerTime.hidden = songSize.hidden = false;
        }).catch(function () { playerTime.hidden = songSize.hidden = true; });
      }
      updates.push(function (state, changed) {
        if (state.view !== 'pro') return;
        if (changed && changed.indexOf('song') === -1 && changed.indexOf('view') === -1) return;
        if (figuresTimer) win.clearTimeout(figuresTimer);
        figuresTimer = win.setTimeout(figures, 4000);
      });
      theme.classList.add('pro-only');
      updates.push(function (state) {
        var target = state.song.target;
        var kNow = keysCurrent(state);
        keysSay.setAttribute('data-keys', kNow);
        keysSay.lastChild.textContent = t('status.keys.' + kNow);
        theme.textContent = t('status.theme', { name: t('theme.' + state.theme) });
        clock.textContent = t('status.clock', { chip: target.chipType[0], clock: (target.clock / 1e6).toFixed(4), rate: model.rateText(state.song) });
      });
      // The cursor on a move effect (7, 8, C or D with a move) in the Pro grid: the status line says what it is and that Enter edits it.
      function moveEffectHint(state) {
        if (state.view !== 'pro' || state.start || state.library || (state.stage !== 'write' && PRO_BUILT.indexOf(state.stage) !== -1) || state.field !== 'effect' || state.displayMode !== 'tracker') return '';
        if (!proReady()) return '';
        var pattern = ui.gridPattern(store), list = pattern && pattern.channels[state.channel];
        var cell = list && list[state.row], fx = cell && cell.effects && cell.effects[0];
        if (!fx || (fx.type !== 'move' && fx.type !== 'buzzMove') || !(fx.move > 0)) return '';
        return t(fx.type === 'buzzMove' ? 'status.effect.move' : 'status.effect.noteMove', { cell: ui.tracker.effectCode ? ui.tracker.effectCode(fx) : '', n: hex(fx.move, 2), x: fx.frames });
      }
      // The Classic layout names itself in the status line, with the order (boards desktop-56 and 57).
      function classicHint(state) {
        if (state.view !== 'pro' || state.proLayout !== 'classic' || state.start || state.library || state.stage !== 'write' || state.displayMode !== 'tracker') return '';
        return t('status.hint.classic', { order: t('order.' + state.gridOrder) });
      }
      // The Timeline layout says what it is in the one status text, as the board (desktop-58).
      function timelineHint(state) {
        if (state.view !== 'pro' || state.proLayout !== 'timeline' || state.start || state.library || state.stage !== 'write') return '';
        return t('layout.timeline.status');
      }
      // What the user must be told takes the hint's place until the next play.
      var hint = h(doc, 'span', { class: 'status-hint', role: 'status' });
      // A button beside a notice that goes with it: Save a file (saving.md
      // 9 and 10), Open a copy (saving.md 11).
      var saveFile = h(doc, 'button', {
        class: 'status-button status-save', type: 'button', hidden: true,
        on: { click: function () { var a = store.state.noticeAction; if (a && a.run) a.run(); } }
      });
      updates.push(function (state) {
        // Simple's Write hint comes with the piano roll (slice 3); the
        // Share stage brings its own.
        var simpleHint = state.start && start.stage ? start.stage.hint(state)
          : state.lesson && lesson.api ? lesson.api.hint(state)
          : onShareStage(state) && share.stage ? t('share.hint')
          : onSoundsStage(state) && sounds.stage ? sounds.stage.hint(state)
            : onSongStage(state) && songStage.stage ? songStage.stage.hint(state)
            : (onWriteStage(state) && writeStage ? writeStage.hint(state) : '');
        if (onStudioStage(state) && studio.stage) simpleHint = studio.stage.hint(state);
        if (onChordsStage(state) && chords.stage) simpleHint = chords.stage.hint(state);
        if (onPolishStage(state) && polish.stage) simpleHint = polish.stage.hint(state);
        var ownHint = (onStudioStage(state) && studio.stage) || (onPolishStage(state) && polish.stage) || (onChordsStage(state) && chords.stage) || (onLibrary(state) && sounds.stage);
        var hintText = state.notice || moveEffectHint(state) || classicHint(state) || timelineHint(state) || (state.view === 'simple' || ownHint ? simpleHint : t(ui.statusHintId ? ui.statusHintId(state.displayMode) : 'status.hint.write-tracker'));
        // Where the bar is short its words end with dots and show whole on hover (layout.md 3, as the song title).
        if (hint.textContent !== hintText) { hint.textContent = hintText; ui.setTip(hint, hintText); }
        var action = state.noticeAction;
        var shown = !!(action && state.notice && state.notice === action.notice);
        saveFile.hidden = !shown;
        if (shown) { saveFile.textContent = t(action.label); saveFile.setAttribute('data-help', action.label); }
      });
      updates.push(function (state) { footer.setAttribute('data-notice', String(!!state.notice)); });
      // The pointer hint (interaction.md 1.13): what a click, a drag and a right click do to the thing
      // under the mouse, in the hint's place while there is no notice.
      var pointerHint = h(doc, 'span', { class: 'status-pointer', 'aria-hidden': 'true' });
      if (ui.interact && ui.interact.useHintLine) {
        ui.interact.useHintLine(function (text) {
          pointerHint.textContent = text;
          footer.setAttribute('data-pointer', String(!!text));
        });
      }
      var footer = h(doc, 'footer', { class: 'status' }, [
        hint,
        pointerHint,
        saveFile,
        h(doc, 'span', { class: 'grow' }),
        // The clash fixes line (slice 9), where board desktop-19 has it.
        fixes.line,
        keysSay, theme, clock, playerTime, songSize,
        h(doc, 'span', { class: 'status-help simple-only', text: t('simple.status-help') })
      ]);
      return footer;
    }

    // ---- put together
    // The clash fixes (slice 9): the status line and Check my song are part
    // of the frame; what the planner fixed and the list load once the first
    // screen is up, before the first edit can need them.
    var fixes = {
      line: h(doc, 'button', { class: 'status-button fixes-line', type: 'button', hidden: true }),
      check: h(doc, 'button', { class: 'button check-song simple-only', type: 'button', 'data-help': 'simple.check' },
        [ui.icon(doc, 'polish', 14), h(doc, 'span', { text: t('simple.check') })])
    };
    // They wait until the first screen is settled: the Start screen drawn when
    // it is the first screen (settleWrite), else the moment that is known.
    ui.fixesReady = new Promise(function (resolve) {
      loadFixes = function () {
        loadFixes = function () {};
        App.load('fixes').then(function () {
          ui.fixes = ui.createFixes(doc, store, { transport: transport, win: win, line: fixes.line, check: fixes.check });
          resolve(true);
        }, function () { resolve(false); });
      };
    });
    ui.clear(root);
    var topbar = h(doc, 'div', { class: 'topbar' }, [menuBar()]);
    root.appendChild(topbar);
    var bar = transportBar();
    topbar.appendChild(bar);
    modeChips = ui.createModeChips(doc, store, {
      topbar: topbar, before: bar, proHost: function () { return proEl; },
      writeEl: function () { return writeStage ? writeStage.element : null; },
      onNote: function (cell, channel, place) { transport.sound(cell, channel, place); }
    });
    updates.push(modeChips.update);
    makeKeyDock();
    simpleKeysHost = h(doc, 'div', { class: 'simple-keys simple-only', hidden: true });
    root.appendChild(h(doc, 'div', { class: 'body' }, [
      projectPanel(),
      h(doc, 'div', { class: 'work' }, [
        stageBar(),
        h(doc, 'div', { class: 'work-row' }, [editor(), inspector()]),
        simpleKeysHost,
        dock()
      ])
    ]));
    placeKeys();
    root.appendChild(startHost);
    root.appendChild(statusBar());
    // The turn screen (UIX-021; boards phone-41, tablet-47, desktop-65; help text BN). It is part of the page from
    // the start and shown by measure() while the screen is taller than it is wide; the app under it is not touched.
    var turnLine = h(doc, 'p', { class: 'turn-line' });
    var turnPicture = h(doc, 'div', { class: 'turn-picture', 'aria-hidden': 'true' });
    // Picture A, drawn as the boards (docs/design/canvas PhoneTurnA, TabletTurnA, WindowTurnA): the device upright in
    // grey with its home dot (a window with its three title-bar dots), an arrow with a clean head, the device turned
    // in the accent colour with its camera dot (the window with its dots); every screen or panel inset in its body.
    var TURN_PICTURES = {
      phone: '<svg viewBox="0 0 300 200" width="300" height="200">' +
        '<rect class="turn-from" x="35" y="48" width="54" height="104" rx="8.64"/><rect class="turn-from-screen" x="39.32" y="55.776" width="45.36" height="88.448" rx="3.024"/><circle class="turn-from-dot" cx="62" cy="148.112" r="2"/>' +
        '<path class="turn-arrow" d="M112 84 Q150 56 178 84" fill="none"/><path class="turn-arrow-head" d="M178 84 l-10 -6 M178 84 l-10 6" transform="rotate(45 178 84)" fill="none"/>' +
        '<g transform="rotate(90 238 106)"><rect class="turn-to" x="211" y="54" width="54" height="104" rx="8.64"/><rect class="turn-to-screen" x="215.32" y="61.776" width="45.36" height="88.448" rx="3.024"/><circle class="turn-to-dot" cx="238" cy="154.112" r="2"/></g></svg>',
      tablet: '<svg viewBox="0 0 420 280" width="420" height="280">' +
        '<rect class="turn-from" x="28" y="61.6" width="117.6" height="156.8" rx="9.408"/><rect class="turn-from-screen" x="36.232" y="76.4176" width="101.136" height="127.1648" rx="3.2928"/><circle class="turn-from-dot" cx="86.8" cy="210.9912" r="3.528"/>' +
        '<path class="turn-arrow" d="M156.8 117.6 Q210 78.4 249.2 117.6" fill="none"/><path class="turn-arrow-head" d="M249.2 117.6 l-14 -8.4 M249.2 117.6 l-14 8.4" transform="rotate(45 249.2 117.6)" fill="none"/>' +
        '<g transform="rotate(90 333.2 148.4)"><rect class="turn-to" x="274.4" y="70" width="117.6" height="156.8" rx="9.408"/><rect class="turn-to-screen" x="282.632" y="84.8176" width="101.136" height="127.1648" rx="3.2928"/><circle class="turn-to-dot" cx="333.2" cy="219.3912" r="3.528"/></g></svg>',
      window: '<svg viewBox="0 0 390 260" width="390" height="260">' +
        '<rect class="turn-from" x="23.4" y="44.2" width="109.2" height="171.6" rx="8"/><path class="turn-from-bar" d="M23.4 68.224 H132.6"/>' +
        '<circle class="turn-from-dot" cx="37.4" cy="56.212" r="3.2"/><circle class="turn-from-dot" cx="49.4" cy="56.212" r="3.2"/><circle class="turn-from-dot" cx="61.4" cy="56.212" r="3.2"/>' +
        '<rect class="turn-from-screen" x="33.4" y="78.224" width="89.2" height="127.576" rx="4"/>' +
        '<path class="turn-arrow" d="M150.8 130 H210.6" fill="none"/><path class="turn-arrow-head" d="M210.6 130 l-13 -7.8 M210.6 130 l-13 7.8" fill="none"/>' +
        '<rect class="turn-to" x="228.8" y="72.8" width="143" height="114.4" rx="8"/><path class="turn-to-bar" d="M228.8 88.816 H371.8"/>' +
        '<circle class="turn-to-dot" cx="242.8" cy="80.808" r="3.2"/><circle class="turn-to-dot" cx="254.8" cy="80.808" r="3.2"/><circle class="turn-to-dot" cx="266.8" cy="80.808" r="3.2"/>' +
        '<rect class="turn-to-screen" x="238.8" y="98.816" width="123" height="78.384" rx="4"/></svg>'
    };
    var turnScreen = h(doc, 'div', { class: 'turn-screen', hidden: true, role: 'status' }, [
      h(doc, 'div', { class: 'turn-brand' }, [ui.logo(doc, 44), h(doc, 'span', { class: 'turn-name', text: App.identity.name })]),
      turnPicture,
      turnLine
    ]);
    root.appendChild(turnScreen);
    // Key in Simple's top bar opens the Key chooser (slice 3); Tempo opens
    // the Tempo box with tap tempo (slice 7). Both come with the Write files.
    openAfterWrite(root.querySelector('.simple-key'));
    openAfterWrite(root.querySelector('.simple-tempo'));
    // The Pro menu bar: its code comes with the first click on a menu, or the
    // first Alt plus a menu's letter, and the menu then opens.
    var menuNav = root.querySelector('nav.menus');
    var menuButton = root.querySelector('.menu-button');
    var menus = null;
    // The Start page's example songs, from the Help menus (Simple's and the shared one).
    function showExamples() { store.set({ start: true }); win.setTimeout(function () { var b = root.querySelector('.start-examples'); if (b) b.click(); }, 0); }
    function shownOf(selector) { var e = root.querySelector(selector); return e && e.offsetParent !== null ? e : null; }
    function withMenus(then) {
      return App.load('menus').then(function () {
        if (!menus) {
          menus = ui.attachMenuBar(menuNav, {
            root: root, store: store, commands: commands, transport: transport,
            grid: function () { return root.querySelector('.tracker'); },
            lesson: function () { startLesson(); },
            lessons: function () { listLessons(); },
            startPage: function () { startPage(); },
            examples: showExamples,
            tips: function () { if (tips) tips.turnOn(); else openTips(); },
            // The Simple tools, opened from Pro: the boxes hang from the top bar's Tempo box (the key from
            // the key where it shows), and from the menu's own button only if neither is on screen.
            tempo: function (menuButton, tap) {
              var anchor = shownOf('.readout.tempo') || shownOf('.simple-tempo') || menuButton;
              loadWrite().then(function () {
                ui.tempoBox.openAt({ position: store.state.position, row: store.state.row, anchor: anchor, choose: true });
                var button = tap ? root.querySelector('.tempo-box .tap-button') : null;
                if (button) button.focus();
              }, function () { /* the notice says why */ });
            },
            key: function (menuButton) { var anchor = shownOf('.simple-key') || shownOf('.readout.tempo') || menuButton; loadWrite().then(function () { ui.keyChooser.openAt(anchor); }, function () { /* the notice says why */ }); },
            check: function () { loadFixes(); ui.fixesReady.then(function () { fixes.check.click(); }); },
            // Room map: Simple's Write stage with the Chords part chosen, where the map is drawn.
            // Simple opens the same panel Pro shows as a stage, over its own screen (UIX-036), and stays in Simple.
            studio: function () { if (store.state.view === 'simple') openOver('studio'); else store.set({ view: 'pro', stage: 'sound', library: false, start: false }); },
            ornaments: function () { if (store.state.view === 'simple') openOver('ornaments'); else store.set({ view: 'pro', stage: 'chords', library: false, start: false }); },
            roomMap: function () { store.set({ view: 'simple', stage: 'write', part: 'chords', start: false }); },
            // A Pro menu item never changes the view that is kept (BGN-001): the sound items open Pro's
            // Sound stage, and the room map, which only Simple draws, asks first.
            roomMapAsk: true,
            record: function () { recorder.toggle(); },
            sounds: function (make) { if (store.state.view === 'pro') store.set({ stage: 'sound', library: false, start: false }); else goToSounds(make); },
            bringInSounds: function () { bringInSounds(); },
            menuButton: menuButton
          });
        }
        if (then) then();
      }, function (e) { store.set({ notice: t('export.load-failed', { reason: e.message }, store.state.view) }); });
    }
    // Command search takes its commands from the menus' own table (UIX-006).
    if (commands) commands.menuBar = function () { return withMenus().then(function () { return menus; }); };
    // The phone's Lessons page draws the list itself and starts a lesson by its id.
    if (commands) commands.lessonApi = function () { return openLesson(); };
    // Hear it first (the Open a shared link box): a song read from a link plays as a trial, so the song the user has open
    // is not touched and nothing is opened.
    if (commands) {
      commands.hearShared = function (song) {
        if (store.state.playing) transport.stop();
        return App.core.loadFeatureCode(song).then(function () { return transport.playTrial(song); });
      };
      commands.stopHearing = function () { transport.stop(); };
      // The "How songs work" guide under Help (BGN-021), opened on a page by its topic (the lessons' Read more, command search).
      // Its examples sound through Hear it first and open through a lesson's own open path.
      commands.guide = function (page) {
        return App.load('start').then(function () { return App.load('guide'); }).then(function () {
          ui.guide.open(root, {
            page: page, store: store, hear: commands.hearShared, stop: commands.stopHearing,
            open: function (song) {
              if (!commands.startLessonSong) return Promise.resolve(null);
              return commands.startLessonSong(song).then(function (r) { if (r !== null) store.set({ start: false, stage: 'write' }); return r; });
            }
          });
        }, function (e) { store.set({ notice: t('start.failed', { reason: e && e.message ? e.message : String(e) }) }); });
      };
    }
    var chipButton = root.querySelector('.chip-button');
    // In Pro the Chip button opens the Convert stage's Chip view; Simple view has no Chip button.
    if (chipButton) chipButton.addEventListener('click', function () { store.set({ view: 'pro', stage: 'convert', convertTab: 'chip', start: false }); });
    // Room for the bar: the full bar shows in Pro view when its labels fit beside the other
    // controls; otherwise, and in Simple view, the Menu button does ("Always reachable" 2). Measured
    // from the space, so a narrow desktop window gets the button too.
    function menusFit() {
      var barEl = root.querySelector('.menubar');
      if (!menuNav || !barEl || store.state.view !== 'pro') return false;
      // With the bar showing and nothing allowed to shrink, whatever does not fit runs past the end.
      root.setAttribute('data-menus', 'bar');
      barEl.classList.add('measuring');
      var fits = barEl.scrollWidth <= barEl.clientWidth + 1;
      barEl.classList.remove('measuring');
      return fits;
    }
    function placeMenus() {
      if (!menuButton) return;
      var fits = menusFit();
      root.setAttribute('data-menus', fits ? 'bar' : 'button');
    }
    if (menuButton) {
      menuButton.addEventListener('click', function (e) {
        if (menus) return;
        e.stopImmediatePropagation();
        withMenus(function () { menuButton.click(); });
      }, true);
      // After the frame's own update has set the view on the page, and the size has set the layout.
      var later = function () { Promise.resolve().then(placeMenus); };
      store.subscribe(function (state, changed) { if (!changed || changed.indexOf('view') !== -1 || changed.indexOf('start') !== -1) later(); });
      win.addEventListener('resize', function () { win.requestAnimationFrame(placeMenus); });
      if (win.ResizeObserver) new win.ResizeObserver(function () { win.requestAnimationFrame(placeMenus); }).observe(root);
      placeMenus();
      // Fonts and the stage change the widths of what is beside the menus.
      if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(placeMenus);
    }
    // The play bar folds by its written order (UIX-039; src/ui/fold-orders.js 'play-bar'): the level meter hides,
    // Octave and Step share one box, the chip box shows its short name, the channels meter hides, the word "Keys"
    // in its box hides and the Speed readout drops its rate; then items leave into the bar's More, Play, Stop and
    // Keys staying longest. The row's state sets data-transport on the app (the search box shortens with it).
    (function () {
      var rowEl = root.querySelector('.transport');
      if (!rowEl) return;
      // Simple has its own order (board desktop-191): the word "Keys" hides and the gaps close up, then Made for and
      // the rest leave into the bar's More; no second line (layout.md 3). A tablet's Simple bar keeps Undo and Redo and
      // folds Where, Tempo and Key first (its own order). Lengths are the app's own pixels (Text size).
      var playName = function () {
        if (store.state.layoutClass === 'phone') return 'play-bar-phone';
        return store.state.view === 'pro' ? 'play-bar' : store.state.layoutClass === 'tablet' ? 'play-bar-simple-tablet' : 'play-bar-simple';
      };
      var playFold = ui.foldRow(doc, rowEl, playName, {
        id: 'play-bar',
        // A tablet's Simple top bar has one More, its own, which also lists what the play bar folded.
        more: function () { return store.state.layoutClass === 'tablet' && store.state.view === 'simple' ? root.querySelector('.more-button') : playMore; },
        tools: function () { return store.state.layoutClass === 'tablet' && store.state.view === 'simple'; },
        // On a tablet Simple's play bar is part of the top bar (tablet.css): it fits the top bar's width.
        // A phone held sideways has its play controls in its top bar too (phone.css): they fit that bar's width, and
        // where they cannot (Pro at a large Text size) the bar takes a second line.
        box: function () {
          if (store.state.layoutClass === 'tablet' && store.state.view === 'simple') return rowEl.closest('.topbar');
          if (store.state.layoutClass === 'phone' && store.state.orientation === 'landscape') return rowEl.closest('.topbar');
          return rowEl;
        },
        reserve: function () { return ui.reservedWidth(playName(), win.innerWidth / (scale || 1)); },
        onFit: function (st) {
          root.setAttribute('data-transport', store.state.view === 'pro' && st.level >= 2 ? 'tight' : 'full');
          // Everything that may fold has folded and the bar still cannot fit (a tablet at Largest): it takes a second
          // line rather than leave a control past the window (tablet.css).
          root.setAttribute('data-play-fits', String(st.fits));
        }
      });
      playFoldEngine = playFold;
      if (playMore) playMore.addEventListener('click', function () { playFold.openMenu(playMore, { label: t('fold.more'), cls: 'write-folded' }); });
    })();
    // Which menu control is on screen: the bar's first button, or the Menu button.
    function menuEntry() {
      var first = menuNav && menuNav.querySelector('button.menu');
      if (first && first.offsetParent !== null) return first;
      return menuButton && menuButton.offsetParent !== null ? menuButton : null;
    }
    // Opens a menu by its index from wherever the menus are: the bar's menu, or the Menu button's panel.
    function openMenuAt(index) {
      withMenus(function () {
        if (menuNav && menuNav.offsetParent !== null) menus.open(index, true);
        else menus.openPanel(index);
      });
    }
    if (menuNav) {
      menuNav.addEventListener('click', function (e) {
        var button = e.target.closest ? e.target.closest('button.menu') : null;
        if (menus || !button) return;
        e.stopImmediatePropagation();
        withMenus(function () { button.click(); });
      }, true);
      // On the bar's own buttons: Left and Right move along it, Down opens the menu.
      menuNav.addEventListener('keydown', function (event) {
        var buttons = Array.prototype.slice.call(menuNav.querySelectorAll('button.menu'));
        var at = buttons.indexOf(event.target);
        if (at === -1 || event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
          event.preventDefault();
          buttons[(at + (event.key === 'ArrowRight' ? 1 : buttons.length - 1)) % buttons.length].focus();
        } else if (event.key === 'ArrowDown') {
          event.preventDefault();
          openMenuAt(at);
        }
      });
    }
    // Keys that reach the menus (point 5): F10, or Alt pressed and let go on its own, focuses the
    // first menu or the Menu button; Alt plus a menu's first letter opens that menu.
    var altAlone = false;
    win.addEventListener('keydown', function (event) {
      if (event.key === 'Alt') { altAlone = !event.repeat || altAlone; return; }
      altAlone = false;
      if (root.querySelector('.dialog-backdrop')) return;
      if (event.key === 'F10' && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
        var entry = menuEntry();
        if (!entry) return;
        event.preventDefault();
        entry.focus();
        return;
      }
      if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      // The first letters of File, Edit, View, Song, Pattern, Instrument, Tools and Help.
      var index = ['KeyF', 'KeyE', 'KeyV', 'KeyS', 'KeyP', 'KeyI', 'KeyT', 'KeyH'].indexOf(event.code);
      if (index === -1 || !menuEntry()) return;
      event.preventDefault();
      openMenuAt(index);
    }, true);
    win.addEventListener('keyup', function (event) {
      if (event.key !== 'Alt') return;
      var alone = altAlone;
      altAlone = false;
      if (!alone || root.querySelector('.dialog-backdrop')) return;
      var entry = menuEntry();
      if (!entry) return;
      event.preventDefault();
      entry.focus();
    }, true);

    // One key changes what the keys do, Try out then Write then Try out (UIX-042; F9, user-settable in Pro's key list like the
    // rest). Record is chosen in the Keys box: a key press never starts a recording. It works in Simple too.
    win.addEventListener('keydown', function (event) {
      if (event.key !== 'F9' || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || root.querySelector('.dialog-backdrop')) return;
      if (event.target && /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) return;
      event.preventDefault();
      keysChoose(store.state.keys === 'write' ? 'try' : 'write');
    });
    // Alt+K shows the keyboard dock or hides it, as the Keys box's keyboard button does (board desktop-215b; user-settable
    // in Pro's key list like the rest). It works in Simple too. Read by the key's place, so a layout does not move it.
    win.addEventListener('keydown', function (event) {
      if (event.code !== 'KeyK' || !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || root.querySelector('.dialog-backdrop')) return;
      if (event.target && /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) return;
      event.preventDefault();
      toggleKeys();
    });
    // The stage keys F2 to F7 in Pro; on the
    // stage the computer keyboard plays the keys and Select's Delete and Enter work.
    win.addEventListener('keydown', function (event) {
      if (store.state.view !== 'pro' || root.querySelector('.dialog-backdrop')) return;
      var typing = event.target && /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName);
      // F2 to F7 switch to the stage whose tab shows that key (F1 stays the help key).
      var fkey = /^F([2-7])$/.exec(event.key);
      if (fkey && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && !typing) {
        event.preventDefault();
        store.set({ stage: STAGES[Number(fkey[1]) - 1], start: false });
        return;
      }
      if (store.state.stage === 'sound' && studio.stage && studio.stage.key(event)) event.preventDefault();
      if (store.state.stage === 'chords' && chords.stage && chords.stage.key(event)) event.preventDefault();
    });

    var helpButton = root.querySelector('.simple-help');
    if (helpButton) {
      helpButton.addEventListener('click', function (e) {
        // The menu's code comes with the Start files; the first click loads them.
        if (helpButton.getAttribute('data-ready') === 'true') return;
        e.stopImmediatePropagation();
        loadStart().then(function () {
          helpButton.setAttribute('data-ready', 'true');
          ui.attachHelpMenu(helpButton, {
            lesson: function () { startLesson(); },
            lessons: function () { listLessons(); },
            guide: function () { if (commands && commands.guide) commands.guide(); },
            examples: showExamples,
            tips: function () { if (tips) tips.turnOn(); else openTips(); },
            // The keys sheet of the view on screen (interaction.md 1.13), as Pro's Help, Keys.
            keys: function () { App.load('menus').then(function () { ui.menuDialogs.keys(root); }); },
            about: function () { if (commands && commands.about) commands.about(); }
          });
          helpButton.click();
        });
      }, true);
    }


    // The More menu of a touch layout: Find anything, Help, Repeat, the
    // metronome and how the song is kept.
    var moreButton = root.querySelector('.more-button');
    if (moreButton) {
      var moreOpen = null;
      moreButton.addEventListener('click', function () {
        if (moreOpen && moreOpen.isOpen()) { moreOpen.close(true); return; }
        moreOpen = ui.popover(moreButton, {
          role: 'menu', label: t('touch.more'), align: 'right', cls: 'menu-list more-list',
          build: function (close) {
            var item = function (cls, text, run, pressed) {
              var attrs = { class: 'menu-item ' + cls, type: 'button', role: pressed === undefined ? 'menuitem' : 'menuitemcheckbox', on: { click: function () { close(false); run(); } } };
              if (pressed !== undefined) attrs['aria-checked'] = String(pressed);
              return h(doc, 'button', attrs, [h(doc, 'span', { class: 'menu-label', text: text })]);
            };
            var find = root.querySelector('.simple-find');
            var list = [];
            // On a phone the top bar keeps only the song, undo and play: what
            // the tablet bar shows is here instead.
            if (store.state.layoutClass === 'phone') {
              var press = function (sel) { return function () { var b = root.querySelector(sel); if (b) b.click(); }; };
              // The display modes (Piano roll, Notation, Tab) are here on a phone's Write (board phone-22), at the top.
              if (onWriteStage(store.state) && writeStage) {
                var shownMode = ui.phoneModeShown ? ui.phoneModeShown('simple', store.state.displayMode) : 'roll';
                (ui.phoneModes ? ui.phoneModes('simple') : []).forEach(function (mode) {
                  var b = item('more-mode-' + mode, t('write.mode.' + mode), function () { store.set({ displayMode: mode }); }, mode === shownMode);
                  b.setAttribute('role', 'menuitemradio');
                  list.push(b);
                });
              }
              list.push(item('more-tempo', t('simple.tempo'), press('.simple-tempo')));
              list.push(item('more-key', t('simple.key'), press('.simple-key')));
              KEYS.forEach(function (k) {
                var b = item('more-keys-' + k, t('keys.box') + ': ' + t('keys.' + k), function () { keysChoose(k); }, keysCurrent(store.state) === k);
                b.setAttribute('role', 'menuitemradio');
                list.push(b);
              });
              list.push(item('more-redo', t('top.redo'), function () { store.redo(); }));
              list.push(item('more-stop', t('transport.stop'), press('.transport > [data-help="transport.stop"]')));
              list.push(item('more-pro', t('top.view.pro'), function () { store.set({ view: 'pro' }); }));
              // Write's own commands, and the machine the song is made for (its choice is in Share).
              if (onWriteStage(store.state) && writeStage) {
                writeStage.menuEntries(moreButton).forEach(function (e) {
                  var on = e.on;
                  var button = item('more-' + e.cls, e.text, e.run, on);
                  if (e.role === 'menuitemradio') button.setAttribute('role', 'menuitemradio');
                  list.push(button);
                });
              }
              list.push(item('more-check', t('simple.check'), function () { fixes.check.click(); }));
              list.push(item('more-made-for', t('simple.made-for') + ': ' + simpleMachine(store.state), function () { store.set({ stage: 'share' }); }));
            }
            // Time is shown as (UIX-030, boards tablet-128 and phone-131): the View menu's setting, here on a touch layout.
            list.push(h(doc, 'div', { class: 'menu-heading', role: 'presentation', text: t('time.setting.title') }));
            ['seconds', 'bars'].forEach(function (id) {
              var b = item('more-time-' + id, t('time.' + id + '-first'), function () { store.set({ timeFirst: id }); }, ui.timeModel.leads(store.state) === id);
              b.setAttribute('role', 'menuitemradio');
              list.push(b);
            });
            if (find) list.push(item('more-find', t('top.search.field', null, 'simple'), function () { find.click(); }));
            list.push(item('more-lesson', t('simple.start.lesson'), function () { startLesson(); }));
            list.push(item('more-lessons', t('help.lessons'), function () { listLessons(); }));
            if (commands && commands.guide) list.push(item('more-guide', t('help.guide'), function () { commands.guide(); }));
            list.push(item('more-examples', t('simple.start.examples'), showExamples));
            list.push(item('more-tips', t('start.tips'), function () { if (tips) tips.turnOn(); else openTips(); }));
            if (commands && commands.about) list.push(item('more-about', t('about.menu'), function () { commands.about(); }));
            list.push(item('more-repeat', t('transport.loop'), function () { store.set({ loop: !store.state.loop }); }, store.state.loop));
            list.push(item('more-metronome', t('simple.metronome'), function () { var b = root.querySelector('.metronome'); if (b) b.click(); }, store.state.metronome));
            var keepingButton = root.querySelector('.keeping');
            list.push(item('more-saved', ui.keepingWords(store.state.keeping, store.state.savedTypes, store.state.view), function () { if (keepingButton) keepingButton.click(); }));
            // On a tablet the play bar's folded items are here, first, in their groups (one More for the bar).
            // Those this menu has as items of its own (Repeat, Metronome, Made for) are not listed twice.
            if (store.state.layoutClass === 'tablet' && playFoldEngine) {
              var own = ['loop', 'metronome', 'made-for'];
              return playFoldEngine.sections().filter(function (sec) { return own.indexOf(sec.getAttribute('data-fold-section')) === -1; }).concat(list);
            }
            return list;
          }
        });
        var first = moreOpen.el.querySelector('.menu-item');
        if (first) first.focus();
      });
    }

    // Pro's More on a phone (board phone-02): the top bar keeps the Menu
    // button, the song, undo and Play; the project panel, the rest of the transport, the grid's
    // Layout and Order, and on Sound the stage's own switches are here. Each
    // item does what its control does and shows its state.
    var proMore = root.querySelector('.pro-more');
    if (proMore) {
      var proMoreOpen = null;
      proMore.addEventListener('click', function () {
        if (proMoreOpen && proMoreOpen.isOpen()) { proMoreOpen.close(true); return; }
        proMoreOpen = ui.popover(proMore, {
          role: 'menu', label: t('touch.more'), align: 'right', cls: 'menu-list more-list pro-more-list',
          build: function (close) {
            var state = store.state;
            var item = function (cls, text, run, checked, radio) {
              var attrs = { class: 'menu-item ' + cls, type: 'button', role: checked === undefined ? 'menuitem' : radio ? 'menuitemradio' : 'menuitemcheckbox', on: { click: function () { close(false); run(); } } };
              if (checked !== undefined) attrs['aria-checked'] = String(!!checked);
              return h(doc, 'button', attrs, [h(doc, 'span', { class: 'menu-label', text: text })]);
            };
            var heading = function (text) { return h(doc, 'div', { class: 'menu-heading', role: 'presentation', text: text }); };
            var control = function (help) { return root.querySelector('.transport > [data-help="' + help + '"]'); };
            var press = function (el) { return function () { if (el) el.click(); }; };
            var pressed = function (el) { return !!el && el.getAttribute('aria-pressed') === 'true'; };
            var list = [];
            list.push(item('more-project', t('panel.project'), function () { store.set({ panels: { left: store.state.panels.left === 'docked' ? 'drawer' : 'docked' } }); }));
            list.push(item('more-stop', t('transport.stop'), press(control('transport.stop'))));
            KEYS.forEach(function (k) {
              var b = item('more-keys-' + k, t('keys.box') + ': ' + t('keys.' + k), function () { keysChoose(k); }, keysCurrent(state) === k);
              b.setAttribute('role', 'menuitemradio');
              list.push(b);
            });
            var loopButton = control('transport.loop'), followButton = control('transport.follow');
            list.push(item('more-loop', t('transport.loop'), press(loopButton), pressed(loopButton)));
            list.push(item('more-follow', t('transport.follow'), press(followButton), pressed(followButton)));
            var position = root.querySelector('.transport .position .readout-value');
            list.push(h(doc, 'div', { class: 'menu-heading more-position', role: 'presentation', 'data-help': 'transport.position' }, [
              h(doc, 'span', { text: t('transport.position') }), ' ', h(doc, 'span', { class: 'more-position-value', text: position ? position.textContent : '' })
            ]));
            // The pattern toolbar's own controls (board phone-02 has no toolbar row): the Inspector, where
            // the channels are heard, the columns and a new pattern; the chip, the tempo and the speed.
            if (state.stage === 'write') {
              list.push(item('more-inspector', t('touch.inspector'), function () { store.set({ panels: { right: store.state.panels.right === 'docked' ? 'collapsed' : 'docked' } }); }, state.panels.right === 'docked'));
              // What is playing here (EDT-025): the toolbar's button, which the phone has no row for.
              if (playingHere) list.push(item('more-here', t('playinghere.title'), function () { playingHere.open(); }));
              var spreadEl = root.querySelector('.editor-pro .spread-note');
              if (spreadEl) list.push(h(doc, 'div', { class: 'menu-heading more-spread', role: 'presentation', 'data-help': 'spread', text: spreadEl.textContent }));
              ['volumes', 'effects'].forEach(function (name) {
                list.push(item('more-column', t('write.cols.' + name), function () { var patch = {}; patch[name] = !store.state.columns[name]; store.set({ columns: patch }); }, state.columns[name]));
              });
              list.push(item('more-new-pattern', t('more.new-pattern'), function () { runMenu('pattern.new'); }));
            }
            var chipEl = root.querySelector('.chip-button .chip-value');
            var chipItem = item('more-chip', t('more.chip', { value: chipEl ? chipEl.textContent : '' }), function () { store.set({ view: 'pro', stage: 'convert', convertTab: 'chip', start: false }); });
            chipItem.setAttribute('data-help', 'top.chip');
            list.push(chipItem);
            list.push(item('more-tempo', t('more.tempo', { bpm: model.tempo(state.song) }), function () { if (commands && commands.menuBar) commands.menuBar().then(function (menus) { menus.run('song.tempo'); }); }));
            list.push(h(doc, 'div', { class: 'menu-heading more-speed', role: 'presentation', 'data-help': 'transport.speed', 'data-help-values': JSON.stringify({ hz: model.rateText(state.song) }), 'data-help-spec': 'speed:' + state.song.speed, text: t('more.speed', { speed: state.song.speed, rate: model.rateText(state.song) }) }));
            list.push(heading(t('layout.label')));
            ['timeline', 'classic', 'standard'].forEach(function (name) {
              list.push(item('more-layout', t('layout.' + name), function () { ui.chooseLayout(store, name); }, state.proLayout === name, true));
            });
            list.push(heading(t('order.label')));
            ['chip', 'heard'].forEach(function (name) {
              var classic = state.proLayout === 'classic';
              var b = item('more-order', t('order.' + name), function () { ui.chooseOrder(store, name); }, (classic ? 'chip' : state.gridOrder) === name, true);
              if (classic && name === 'heard') { b.setAttribute('aria-disabled', 'true'); ui.setTip(b, t('order.classic')); }
              list.push(b);
            });
            // Sound (board phone-03): Draw a wave and the stage's view switches.
            if (state.stage === 'sound') {
              var studioEl = root.querySelector('section.studio');
              if (studioEl) {
                var draw = studioEl.querySelector('.draw-open');
                if (draw) list.push(item('more-draw', draw.textContent, press(draw)));
                [].forEach.call(studioEl.querySelectorAll('.studio-head .studio-forms .segment, .studio-head .studio-views .segment, .studio-head .studio-tools .studio-tool'), function (b) {
                  var on = b.getAttribute('aria-checked') || b.getAttribute('aria-pressed');
                  var mirror = item('more-studio', b.textContent.trim() || b.getAttribute('aria-label') || '', press(b), on === null ? undefined : on === 'true', b.getAttribute('role') === 'radio');
                  if (b.getAttribute('aria-disabled') === 'true' || b.disabled) mirror.setAttribute('aria-disabled', 'true');
                  list.push(mirror);
                });
              }
            }
            list.push(heading(t('time.setting.title')));
            ['seconds', 'bars'].forEach(function (id) {
              list.push(item('more-time-' + id, t('time.' + id + '-first'), function () { store.set({ timeFirst: id }); }, ui.timeModel.leads(state) === id, true));
            });
            list.push(item('more-simple', t('top.view.simple'), function () { store.set({ view: 'simple' }); }));
            return list;
          }
        });
        var first = proMoreOpen.el.querySelector('.menu-item');
        if (first) first.focus();
      });
    }

    function update(state, changed) {
      // The string table words every control for the view on screen.
      ui.setView(state.view);
      root.setAttribute('data-theme', state.theme);
      root.setAttribute('data-view', state.view);
      // Background items are drawn at the Settings level (UIX-030): faint guides and the time bar's other lanes.
      root.style.setProperty('--bg-items', String((typeof state.backgroundLevel === 'number' ? state.backgroundLevel : 40) / 100));
      root.setAttribute('data-display-mode', state.displayMode || 'tracker');
      root.setAttribute('data-pro-layout', state.proLayout || 'standard');
      if (state.view === 'pro' && state.proLayout === 'timeline' && !timeline) ensureTimeline();
      ui.callEach(updates, [state, changed]);
    }
    // A change of how numbers and notes are shown draws everything again.
    store.subscribe(function (state, changed) {
      update(state, changed.indexOf('radix') !== -1 || changed.indexOf('noteNames') !== -1 ? null : changed);
    });
    update(store.state, null);

    // The hover card: hover, focus, F1 and long press (docs/17 section 4).
    if (ui.installHelp) ui.installHelp(root, store, win);

    // The browser's own menu never shows over the app (UIX-003): an item the
    // design gives a menu opens its own on a right click; everything else has
    // none. A text box and a link keep the browser's (cut, copy and paste;
    // open the link).
    root.addEventListener('contextmenu', function (e) {
      var at = e.target;
      if (at && at.closest && at.closest('input, textarea, select, [contenteditable="true"], a[href]')) return;
      e.preventDefault();
    });

    // Space plays and pauses, Shift+Space plays from the cursor: anywhere
    // except on a button or in a field, where Space has its own job.
    function spaceKey(event) {
      if (event.key !== ' ' || event.ctrlKey || event.altKey || event.metaKey || event.defaultPrevented) return;
      var tag = event.target && event.target.tagName;
      if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      event.preventDefault();
      if (event.shiftKey) transport.playFromCursor(); else transport.toggle();
    }
    root.addEventListener('keydown', spaceKey);
    // When focus is on the page itself (at first load, or after a redraw dropped it) the key
    // never passes through the root: listen on the document for that case only.
    doc.addEventListener('keydown', function (event) {
      if ((event.target === doc.body || event.target === doc.documentElement) && !root.querySelector('.dialog-backdrop')) spaceKey(event);
    });

    // Ctrl+Z takes back the last change and Ctrl+Y puts it back (also
    // Alt+Backspace and Alt+Enter); Ctrl+B shows and hides the project
    // panel, Ctrl+J the mixer.
    function historyKey(event) {
      var tag = event.target && event.target.tagName;
      if (event.altKey && !event.ctrlKey && !event.shiftKey && !event.metaKey && (event.key === 'Backspace' || event.key === 'Enter')) {
        // In a field for typing these keys belong to the field.
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        if (event.key === 'Backspace') store.undo(); else store.redo();
        event.preventDefault();
        return;
      }
      if (!event.ctrlKey || event.altKey || event.shiftKey) return;
      var key = event.key.toLowerCase();
      var panels = store.state.panels;
      // In a field for typing, Ctrl+Z and Ctrl+Y belong to the field.
      if ((key === 'z' || key === 'y') && (tag === 'INPUT' || tag === 'TEXTAREA')) return;
      if (key === 'z') store.undo();
      else if (key === 'y') store.redo();
      else if (key === 'b') store.set({ panels: { left: panels.left === 'docked' ? 'rail' : 'docked' } });
      else if (key === 'j') store.set({ panels: { bottom: panels.bottom === 'dock' ? 'collapsed' : 'dock' } });
      else return;
      event.preventDefault();
    }
    root.addEventListener('keydown', historyKey);
    // When a removal takes the control that had the keyboard with it (a menu item, a list row),
    // focus is on the page itself and the key never passes through the root: undo and redo are
    // heard on the document for that case only, as Space is.
    doc.addEventListener('keydown', function (event) {
      if ((event.target === doc.body || event.target === doc.documentElement) && !root.querySelector('.dialog-backdrop')) historyKey(event);
    });

    // The layout class follows the window (UIX-001). A panel the user has
    // opened or closed stays as they left it while the class is the same.
    // What the user chose is kept per layout class and comes back on the
    // next visit (UIX-010): `choices` is from createPanelChoices().
    var cls = null;
    var scale = 1;             // the gentle growth of a large window (layout.md 1.6)
    var fit = null;            // what ui.fitPanels said last: the panels, their shown sizes and the work area
    var pinned = {};           // panels the user set in this layout class: the fit leaves them as set
    var PANEL_NAMES = ['left', 'right', 'bottom'];
    var FOLDED = { left: 'rail', right: 'collapsed', bottom: 'collapsed' };
    var OPEN = { left: 'docked', right: 'docked', bottom: 'dock' };
    function sizesKept() { return choices && choices.sizes && cls ? choices.sizes.sizes(cls) : {}; }
    // Whether the tablet's touch keyboard is on the screen now (layout.md 6.1): open, and in the Pro editor while
    // that is shown (on Arrange, Sounds and Chords the editor is hidden and the keyboard with it).
    function keysOpen() {
      var d = keyDock ? keyDock.element : null;
      return cls === 'tablet' && store.state.view === 'pro' && !!d && !d.hidden && !!proEl && d.parentNode === proEl && !proEl.hidden;
    }
    // Whether it would be on the screen but for the short form's fold: what the fold engine reckons with, so a fold
    // does not undo itself on the next measure.
    function keysWanted() {
      var d = keyDock ? keyDock.element : null;
      if (!keysFolded) return keysOpen();
      return cls === 'tablet' && store.state.view === 'pro' && !!d && !!proEl && d.parentNode === proEl && !proEl.hidden;
    }
    var sheetsFor = null;      // the layout whose style sheets have been asked for
    var phonePages = null;     // the phone's music page and its pages, once built
    var phonePagesLoading = false;
    var placing = false;      // the layout is setting the panels, not the user
    var shown = null;         // the panels as last seen, to tell which one changed
    function panelsNow() { var p = store.state.panels; return { left: p.left, right: p.right, bottom: p.bottom }; }

    // The sizes drawn: one custom property each, set only where a size is kept or the window is large, so the
    // style sheets' own sizes stay the first ones everywhere else (never the screen's size, layout.md 1.1).
    // A tablet's side panels are drawers over the work area, sized by their own properties (tablet.css).
    var SIZE_NAMES = { left: '--w-project', right: '--w-inspector', bottom: '--h-dock' };
    var DRAWER_NAMES = { left: '--w-drawer-left', right: '--w-drawer-right' };
    function setSize(panel, px) {
      [SIZE_NAMES[panel], DRAWER_NAMES[panel]].forEach(function (name) { if (name) root.style.removeProperty(name); });
      var name = cls === 'tablet' && DRAWER_NAMES[panel] ? DRAWER_NAMES[panel] : SIZE_NAMES[panel];
      if (px !== null) root.style.setProperty(name, px + 'px');
    }
    function showSizes() {
      if (!fit) return;
      var kept = sizesKept();
      PANEL_NAMES.forEach(function (p) {
        var big = p === 'right' && win.innerWidth / scale >= ui.SCALE.fromWidth && cls === 'desktop';
        var drawer = cls === 'tablet' && DRAWER_NAMES[p];
        if ((cls === 'desktop' || drawer) && (kept[p] !== undefined || big)) setSize(p, fit.sizes[p]); else setSize(p, null);
      });
      edges.forEach(function (e) { e.refresh(); });
    }
    // The edge of one panel (layout.md section 4), from the shared ui.panelEdge.
    function edgeFor(panel) {
      function env() { return { width: win.innerWidth / scale, height: win.innerHeight / scale, view: store.state.view, cls: cls }; }
      function range() { return ui.panelRange(panel, env()); }
      function size() { return fit && store.state.panels[panel] === OPEN[panel] ? fit.sizes[panel] : range().min; }
      // A tablet's project drawer is shut as 'drawer' (its Close button), the inspector as on a desktop.
      function folded() { return cls === 'tablet' && panel === 'left' ? 'drawer' : FOLDED[panel]; }
      function chosen(v) {
        if (v === 'folded') { store.set({ panels: (function (o) { o[panel] = folded(); return o; })({}) }); return; }
        if (store.state.panels[panel] !== OPEN[panel]) store.set({ panels: (function (o) { o[panel] = OPEN[panel]; return o; })({}) });
        if (choices && choices.sizes) choices.sizes.set(cls, panel, v);
        measure();
      }
      var el = ui.panelEdge(doc, win, {
        panel: panel, label: t('panel.edge.' + panel), scale: function () { return scale; },
        size: size,
        min: function () { return range().min; },
        max: function () { return range().max; },
        // While dragging only the panel moves; the choice is made when the pointer is let go.
        live: function (v) { setSize(panel, v === 'folded' ? (panel === 'bottom' ? 60 : (cls === 'tablet' ? range().min : 48)) : v); },
        commit: chosen,
        reset: function () { if (choices && choices.sizes) choices.sizes.set(cls, panel, null); measure(); },
        fold: function () {
          var o = {};
          o[panel] = store.state.panels[panel] === OPEN[panel] ? folded() : OPEN[panel];
          store.set({ panels: o });
        }
      });
      edges.push(el);
      return el;
    }

    // again: set the panels from the layout even if the class is the same,
    // for when the saved choices have arrived.
    function measure(again) {
      var coarse = win.matchMedia && win.matchMedia('(pointer: coarse)').matches;
      var layout = ui.layoutFor({
        width: win.innerWidth, height: win.innerHeight, pointer: coarse ? 'coarse' : 'fine',
        anyFine: !!(win.matchMedia && win.matchMedia('(any-pointer: fine)').matches),
        screenShort: win.screen ? Math.min(win.screen.width, win.screen.height) : undefined,
        overrides: choices ? choices.overrides() : undefined
      });
      root.setAttribute('data-layout', layout.cls);
      // The window's own size decides, never the screen's (layout.md 1.1). The app is drawn at the Text size chosen
      // (1.5, UIX-043); on Automatic a large window grows gently by itself (1.6). One route: the root's zoom, so text
      // and the buttons, rows and fields that hold it grow together; --app-zoom lets the style sheets give the
      // window's own lengths (tokens --win-w, --win-h) in the scaled page's pixels. Every size below is in those.
      root.setAttribute('data-text-size', store.state.textSize);
      // A window that became a tablet or a phone after the page opened fetches the sheets the page left out.
      if (layout.cls !== 'desktop' && App.load && layout.cls !== sheetsFor) {
        sheetsFor = layout.cls;
        // Its sheets change what every row holds: the rows are fitted again once they are in.
        App.load(layout.cls).then(function () { if (ui.refitRows) ui.refitRows(); }, function () { sheetsFor = null; });
        // The phone's music page, edge buttons and pages (UIX-021): built once, after the phone's own sheets.
        if (layout.cls === 'phone' && !phonePages && !phonePagesLoading) {
          phonePagesLoading = true;
          App.load('phone').then(function () { return App.load('phonePages'); }).then(function () {
            if (!phonePages && ui.createPhonePages) phonePages = ui.createPhonePages(doc, store, { root: root, win: win, transport: transport, commands: function () { return commands; } });
          }, function () { phonePagesLoading = false; });
        }
      }
      root.setAttribute('data-orientation', layout.orientation);
      root.setAttribute('data-upright', layout.upright ? 'true' : 'false');
      // A phone, a window under the floor or an upright screen: only the turn screen is shown (UIX-001, UIX-021).
      root.setAttribute('data-shut', layout.shut ? 'true' : 'false');
      // The drum boxes as a tab beside the roll: on a phone and in a window under 600 px tall (UIX-039).
      root.setAttribute('data-drums-tab', layout.drumsTab ? 'true' : 'false');
      if (layout.turn) {
        turnScreen.setAttribute('data-turn', layout.turn);
        turnLine.textContent = t('turn.' + layout.turn);
        if (turnPicture.getAttribute('data-for') !== layout.turn) {
          turnPicture.setAttribute('data-for', layout.turn);
          // A phone is shown the words alone: there is nothing it can turn to (no board draws a picture for it).
          // A window under the floor has the window's picture.
          var picture = TURN_PICTURES[layout.turn === 'small' ? 'window' : layout.turn];
          turnPicture.innerHTML = picture || '';
          turnPicture.hidden = !picture;
        }
      }
      turnScreen.hidden = !layout.shut;
      store.set({ layoutClass: layout.cls, orientation: layout.orientation, touch: !!coarse, drumsTab: layout.drumsTab });
      var classChanged = layout.cls !== cls;
      if (classChanged) { pinned = {}; keysPinned = false; }
      cls = layout.cls;
      // The Text size chosen is drawn as chosen, every size on every screen (UIX-043; ruling of 22 December 2026): the
      // rows then fold further by their written orders (layout.md 3), refitted here in the same task, so nothing is
      // drawn between the new size and the rows that fit it.
      placeAt(ui.appScale(store.state.textSize, win.innerWidth, win.innerHeight), layout, classChanged, again);
      if (ui.refitRows) ui.refitRows();
      return layout;
    }
    // The app drawn at scale `at`, its panels placed by the space priority and the sizes (layout.md sections 2
    // and 4). A panel the user set stays as set.
    function placeAt(at, layout, classChanged, again) {
      scale = at;
      if (scale === 1) root.style.removeProperty('zoom'); else root.style.zoom = String(scale);
      root.style.setProperty('--app-zoom', String(scale));
      root.setAttribute('data-scale', String(scale));
      var own = (choices && choices.overrides()[cls]) || {};
      var pin = { left: !!(own.left || pinned.left), right: !!(own.right || pinned.right), bottom: !!(own.bottom || pinned.bottom) };
      pin.keys = keysPinned;
      fit = ui.fitPanels({
        width: win.innerWidth / scale, height: win.innerHeight / scale, cls: cls, view: store.state.view, fine: !store.state.touch,
        touchKeys: keysWanted(), panels: layout.panels, sizes: sizesKept(), pinned: pin
      });
      // The short form (UIX-039, layout.md 2): the keyboard folded or back, the work column scrolling, the drum tab.
      if (fit.keysFolded !== keysFolded) { keysFolded = fit.keysFolded; placeKeys(); }
      root.setAttribute('data-short', fit.short ? 'true' : 'false');
      var tab = layout.drumsTab || fit.short;
      root.setAttribute('data-drums-tab', tab ? 'true' : 'false');
      if (store.state.drumsTab !== tab) store.set({ drumsTab: tab });
      var want = {};
      PANEL_NAMES.forEach(function (p) { want[p] = classChanged || again === true || !pin[p] ? fit.panels[p] : store.state.panels[p]; });
      var differs = PANEL_NAMES.some(function (p) { return want[p] !== store.state.panels[p]; });
      if (differs) {
        placing = true;
        try { store.set({ panels: want }); } finally { placing = false; }
      }
      shown = panelsNow();
      showSizes();
      if (ui.showSizeEdges) ui.showSizeEdges();
    }
    // A Text size chosen changes the whole app in the same frame (UIX-043): the scale, then the panels and the rows'
    // folds by their rules, before the browser draws again.
    store.subscribe(function (state, changed) {
      if (changed.indexOf('textSize') !== -1) measure();
    });
    // The hover text size (Settings > Help and Look, UIX-016): the card's type token, in the app's own pixels, so the
    // Text size's zoom grows it with everything else.
    function hoverSize() { root.style.setProperty('--fs-help', (store.state.hoverSize || 12) + 'px'); }
    hoverSize();
    store.subscribe(function (state, changed) { if (changed.indexOf('hoverSize') !== -1) hoverSize(); });
    // A change of the screen shown (stage, view, Start, the library) changes what every bar holds, in ways no row's
    // own size need show (a squeezed name whose words then no longer fit): every size edge is shown again and every
    // row fitted again before the next picture, once the screen's own drawing in this task is done.
    var refitSoon = false;
    store.subscribe(function (state, changed) {
      if (refitSoon || !['stage', 'view', 'start', 'library'].some(function (k) { return changed.indexOf(k) !== -1; })) return;
      refitSoon = true;
      win.requestAnimationFrame(function () { refitSoon = false; if (ui.showSizeEdges) ui.showSizeEdges(); if (ui.refitRows) ui.refitRows(); });
    });
    // Start-up ends in steps (the page's own load, the Write files): every row is fitted again after each, before the
    // next picture.
    // The size edges are shown again first: a screen drawn since the window was measured (the Write stage after
    // Start) gives its parts their minimum (layout.md 2) before the rows fit.
    function refitLater() { win.requestAnimationFrame(function () { if (ui.showSizeEdges) ui.showSizeEdges(); if (ui.refitRows) ui.refitRows(); }); }
    if (doc.readyState !== 'complete') win.addEventListener('load', refitLater, { once: true });
    settleWrite().then(refitLater, function () { /* nothing to fit again */ });
    store.subscribe(function (state, changed) {
      if (placing || changed.indexOf('panels') === -1) return;
      var before = shown;
      shown = panelsNow();
      PANEL_NAMES.forEach(function (p) { if (before && before[p] !== shown[p]) pinned[p] = true; });
      if (choices && before && cls) choices.choose(cls, before, shown);
      showSizes();
    });
    if (win.addEventListener) win.addEventListener('resize', function () { measure(); });
    // The short form (UIX-039) reckons with the keyboard under the Pro grid: a change of the screen shown on a tablet
    // fits the panels again, so the keyboard is folded or back for the screen now shown.
    store.subscribe(function (state, changed) {
      if (placing || cls !== 'tablet' || !['view', 'stage', 'proLayout', 'start', 'library'].some(function (k) { return changed.indexOf(k) !== -1; })) return;
      measure();
    });

    // On a tablet the touch keyboard and the mixer are never both open when that would leave the tracker under its
    // 8 rows (layout.md 6.1): opening one puts the other away, and the one put away shows on its bar.
    function bothFit() {
      var r = ui.fitPanels({ width: win.innerWidth / scale, height: win.innerHeight / scale, cls: 'tablet', view: 'pro', touchKeys: true,
        panels: { left: 'drawer', right: 'drawer', bottom: 'dock' }, sizes: { keys: sizesKept().keys }, pinned: {} });
      return r.panels.bottom === 'dock';
    }
    store.subscribe(function (state, changed) {
      if (changed.indexOf('panels') === -1 || cls !== 'tablet' || state.panels.bottom !== 'dock' || !keysOpen() || bothFit()) return;
      setKeysOn(false);
    });
    measure();
    // A desktop window can be made narrow at any time. So that the first picture of the tablet layout already has
    // its rules (UIX-039: no picture of a row too wide), the tablet sheet is linked once start-up is over and the
    // browser is idle: every rule in it is for [data-layout="tablet"] or "phone", so a desktop draws nothing from
    // it, and it is not part of the start-up (NFR-002, NFR-008: the first screen never waits for it).
    settleWrite().then(function () {
      var later = win.requestIdleCallback ? function (f) { win.requestIdleCallback(f, { timeout: 2000 }); } : function (f) { win.setTimeout(f, 200); };
      later(function () { if (App.load) App.load('tablet').catch(function () { /* asked again when the window becomes a tablet */ }); });
    }, function () { /* nothing to do: the sheet comes when the window becomes a tablet */ });

    return {
      measure: measure,
      // Settings > Reset panel sizes: every panel of this kind of screen back to its first size (layout.md section 5).
      resetSizes: function () {
        var done = choices && choices.sizes ? choices.sizes.reset(cls) : Promise.resolve(false);
        measure();
        return done;
      },
      // A sounds file opened or dropped goes to My sounds (import-export.md 12.1).
      // file: { name, bytes }.
      soundsGiven: function (file) { bringInSounds([file]); },
      // Whether a point of the window is over My sounds (the drop rulings of 5 December 2026, 3).
      overMySounds: function (x, y) {
        var el = doc.elementFromPoint ? doc.elementFromPoint(x, y) : null;
        return !!(el && el.closest && el.closest('[data-mine="true"]'));
      },
      // Done when the Write files have loaded (after Start is drawn).
      settle: settleWrite,
      // The cost of drawing the mixer dock since the last reset (EDT-004:
      // meters and scopes must not make playback stutter). reset: true
      // starts again from nothing.
      mixerStats: function (reset) {
        if (reset) { mixerCost.draws = 0; mixerCost.totalMs = 0; mixerCost.maxMs = 0; }
        return { draws: mixerCost.draws, meanMs: mixerCost.draws ? mixerCost.totalMs / mixerCost.draws : 0, maxMs: mixerCost.maxMs };
      }
    };
  }

  ui.createFrame = createFrame;
})();
