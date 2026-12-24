// SPDX-License-Identifier: GPL-3.0-or-later
// Rebindable Pro keys (EDT-023). The list of actions whose key the user may
// change, with the key each has from the design (pro-grid.md 3, menus.md),
// what a new key may be, and what a pressed key means once some are changed.
// Kept as a map of the changed ones only, { action id: key text or null },
// so an empty map is "every key as designed" and Reset to default is
// emptying it. A key is written as text from the key's place on the
// keyboard: modifiers in the order Ctrl, Alt, Shift, then the code
// ("Ctrl+Alt+KeyV"), so a keyboard layout does not change what was chosen.
//
// How it reaches the page: a key the user has given an action is turned
// into that action's own key just before the page's handlers see it, and
// the old key of an action that has moved does nothing. The handlers
// themselves are not changed. It acts only on keys pressed in Pro view
// outside a dialog and a field for typing; keys sent by the app's own
// buttons and menus pass as they are. Simple view's keys are never changed.
//
// The pure part has no page; the installer (install) is the only part that
// touches one. Loaded on first use: with Settings, or at start-up when keys
// have been changed.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // id, the key it has now, and for an action with no key of its own, the
  // key code the tracker's code reads for it (never a real key).
  var ACTIONS = [
    { id: 'clear', key: 'Delete' },
    { id: 'clear-row', key: 'Ctrl+Delete' },
    { id: 'delete-row', key: 'Backspace' },
    { id: 'delete-row-all', key: 'Shift+Backspace' },
    { id: 'insert-row', key: 'Insert' },
    { id: 'insert-row-all', key: 'Shift+Insert' },
    { id: 'interpolate', key: 'Ctrl+KeyI' },
    { id: 'transpose-up', key: 'Alt+ArrowUp' },
    { id: 'transpose-down', key: 'Alt+ArrowDown' },
    { id: 'octave-transpose-up', key: 'Alt+Shift+ArrowUp' },
    { id: 'octave-transpose-down', key: 'Alt+Shift+ArrowDown' },
    { id: 'paste-merge', key: 'Ctrl+Alt+KeyV' },
    { id: 'select-all', key: 'Ctrl+KeyA' },
    { id: 'octave-up', key: 'Shift+PageUp' },
    { id: 'octave-down', key: 'Shift+PageDown' },
    { id: 'next-channel', key: 'Ctrl+ArrowRight' },
    { id: 'prev-channel', key: 'Ctrl+ArrowLeft' },
    { id: 'step-up', key: 'Ctrl+ArrowUp' },
    { id: 'step-down', key: 'Ctrl+ArrowDown' },
    { id: 'swap-left', key: 'Ctrl+Shift+ArrowLeft' },
    { id: 'swap-right', key: 'Ctrl+Shift+ArrowRight' },
    { id: 'fade-in', key: null, virtual: 'FadeIn' },
    { id: 'fade-out', key: null, virtual: 'FadeOut' },
    { id: 'play', key: 'Space' },
    { id: 'play-from-cursor', key: 'Shift+Space' },
    { id: 'play-pattern', key: 'Enter' },
    { id: 'stop', key: 'Escape' },
    { id: 'undo', key: 'Ctrl+KeyZ' },
    { id: 'redo', key: 'Ctrl+KeyY' },
    { id: 'keys-cycle', key: 'F9' },
    { id: 'keyboard-show', key: 'Alt+KeyK' },
    { id: 'project-panel', key: 'Ctrl+KeyB' },
    { id: 'mixer-panel', key: 'Ctrl+KeyJ' }
  ];
  ACTIONS.forEach(function (a) { a.name = 'keys.action.' + a.id; });

  function action(id) {
    for (var i = 0; i < ACTIONS.length; i++) if (ACTIONS[i].id === id) return ACTIONS[i];
    return null;
  }
  function has(map, id) { return Object.prototype.hasOwnProperty.call(map, id); }

  var MODIFIER_CODES = { ControlLeft: 1, ControlRight: 1, ShiftLeft: 1, ShiftRight: 1, AltLeft: 1, AltRight: 1, MetaLeft: 1, MetaRight: 1, OS: 1, AltGraph: 1, CapsLock: 1 };

  // ---- a key as text

  // The key as text, or null for a modifier on its own or no key.
  function comboOf(e) {
    var code = e.code || e.key;
    if (!code || MODIFIER_CODES[code] || /^(Control|Shift|Alt|Meta|AltGraph|OS)$/.test(e.key || '')) return null;
    return (e.ctrlKey ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + (e.shiftKey ? 'Shift+' : '') + code;
  }

  function parse(combo) {
    var parts = String(combo).split('+');
    var code = parts.pop();
    // The plus key itself ends in an empty part: "Ctrl++" is not a code here.
    return { ctrl: parts.indexOf('Ctrl') !== -1, alt: parts.indexOf('Alt') !== -1, shift: parts.indexOf('Shift') !== -1, code: code };
  }

  var NAMES = { ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', PageUp: 'Page Up', PageDown: 'Page Down', Comma: ',', Period: '.', Slash: '/',
    Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\', Backquote: '`', Minus: '-', Equal: '=', NumpadAdd: 'Numpad +', NumpadSubtract: 'Numpad -' };
  function codeName(code) {
    if (NAMES[code]) return NAMES[code];
    var m = /^Key([A-Z])$/.exec(code) || /^Digit(\d)$/.exec(code);
    return m ? m[1] : code;
  }
  // The key as people read it: "Ctrl+Alt+V".
  function format(combo) {
    if (!combo) return '';
    var p = parse(combo);
    return (p.ctrl ? 'Ctrl+' : '') + (p.alt ? 'Alt+' : '') + (p.shift ? 'Shift+' : '') + codeName(p.code);
  }

  // The key the page's handlers read for a code: letters in lower case,
  // Space as a space, the rest as their name.
  function keyFor(code) {
    var m = /^Key([A-Z])$/.exec(code);
    if (m) return m[1].toLowerCase();
    var d = /^Digit(\d)$/.exec(code);
    if (d) return d[1];
    return code === 'Space' ? ' ' : code;
  }
  function descriptor(combo) {
    var p = parse(combo);
    return { key: keyFor(p.code), code: p.code, ctrlKey: p.ctrl, altKey: p.alt, shiftKey: p.shift };
  }

  // ---- what a new key may be

  // Keys the app or the browser keeps: movement, choosing rows, Tab, the
  // clipboard, the file keys, the stage and menu keys, F1 and friends, and
  // the browser's own window and tab keys. A key an action has by design is
  // never in this list.
  var FIXED = {};
  ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End', 'Tab',
    'Shift+ArrowUp', 'Shift+ArrowDown', 'Shift+ArrowLeft', 'Shift+ArrowRight', 'Shift+PageUp', 'Shift+PageDown', 'Shift+Home', 'Shift+End', 'Shift+Tab',
    'Ctrl+Home', 'Ctrl+End', 'Ctrl+PageUp', 'Ctrl+PageDown', 'Ctrl+Tab', 'Ctrl+Shift+Tab', 'Ctrl+KeyC', 'Ctrl+KeyX', 'Ctrl+KeyV', 'Ctrl+Insert', 'Shift+Delete',
    'Ctrl+KeyO', 'Ctrl+KeyP', 'Ctrl+KeyS', 'Ctrl+Shift+KeyS', 'Ctrl+KeyK', 'Ctrl+Comma', 'Ctrl+Shift+KeyH',
    'F1', 'F2', 'F3', 'F5', 'F6', 'F10', 'F11', 'F12', 'Alt+F4', 'Alt+ArrowLeft', 'Alt+ArrowRight', 'Alt+Tab', 'Alt+Digit1', 'Alt+Digit2', 'Alt+Digit3', 'Alt+Digit4', 'Alt+Digit5',
    'Alt+KeyF', 'Alt+KeyE', 'Alt+KeyV', 'Alt+KeyS', 'Alt+KeyP', 'Alt+KeyI', 'Alt+KeyT', 'Alt+KeyH',
    'Ctrl+KeyW', 'Ctrl+KeyT', 'Ctrl+KeyN', 'Ctrl+KeyQ', 'Ctrl+KeyR', 'Ctrl+KeyL', 'Ctrl+KeyD', 'Ctrl+KeyF', 'Ctrl+KeyG', 'Ctrl+KeyU', 'Ctrl+KeyH', 
    'Ctrl+Digit1', 'Ctrl+Digit2', 'Ctrl+Digit3', 'Ctrl+Digit4', 'Ctrl+Digit5', 'Ctrl+Digit6', 'Ctrl+Digit7', 'Ctrl+Digit8', 'Ctrl+Digit9', 'Ctrl+Digit0',
    'Ctrl+Shift+KeyN', 'Ctrl+Shift+KeyT', 'Ctrl+Shift+KeyW', 'Ctrl+Shift+KeyI', 'Ctrl+Shift+KeyJ', 'Ctrl+Shift+KeyC', 'Ctrl+Shift+Delete'
  ].forEach(function (k) { FIXED[k] = true; });
  // Plain keys that type: the letters, digits, punctuation and the number pad's digits.
  var TYPES = /^(Key[A-Z]|Digit\d|Comma|Period|Slash|Semicolon|Quote|Bracket(Left|Right)|Backslash|Backquote|Minus|Equal|IntlBackslash|Numpad\d|NumpadDecimal)$/;

  function defaultsHave(combo) {
    for (var i = 0; i < ACTIONS.length; i++) if (ACTIONS[i].key === combo) return true;
    return false;
  }

  // Whether a key may be given to any action at all: null, or the reason
  // ('plain', 'fixed').
  function refusal(combo) {
    if (typeof combo !== 'string' || !combo) return 'fixed';
    var p = parse(combo);
    if (!p.code || MODIFIER_CODES[p.code]) return 'fixed';
    if (defaultsHave(combo)) return null;
    if (FIXED[combo]) return 'fixed';
    if (!p.ctrl && !p.alt && TYPES.test(p.code)) return 'plain';
    return null;
  }

  // The key each action has with a map of changes applied: the changed key
  // (or null for taken off), else the design's.
  function keyOf(map, id) {
    var a = action(id);
    if (!a) return null;
    return has(map, id) ? map[id] : a.key;
  }

  // Which action has a key now: its id, or null.
  function holder(map, combo, except) {
    for (var i = 0; i < ACTIONS.length; i++) {
      if (ACTIONS[i].id !== except && keyOf(map, ACTIONS[i].id) === combo) return ACTIONS[i].id;
    }
    return null;
  }

  // Whether `combo` may be given to action `id`: { ok: true } or
  // { ok: false, reason: 'plain' | 'fixed' | 'taken', by }.
  function check(map, id, combo) {
    if (combo === null) return { ok: true };
    var why = refusal(combo);
    if (why) return { ok: false, reason: why };
    var by = holder(map, combo, id);
    if (by) return { ok: false, reason: 'taken', by: by };
    return { ok: true };
  }

  function copy(map) { var o = {}; Object.keys(map).forEach(function (k) { o[k] = map[k]; }); return o; }

  // The map with one action given a key (or null, to take its key off).
  // -> { ok, map, reason?, by? }: a refused key leaves the map as it was; a
  // key that is the design's own is dropped from what is kept.
  function set(map, id, combo) {
    var a = action(id);
    var r = a ? check(map, id, combo) : { ok: false, reason: 'fixed' };
    if (!r.ok) return { ok: false, map: map, reason: r.reason, by: r.by };
    var next = copy(map);
    if (combo === a.key) delete next[id]; else next[id] = combo;
    return { ok: true, map: next };
  }

  // Reset to default: every action's key, or one action's.
  function reset(map, id) {
    if (id === undefined) return {};
    var next = copy(map);
    delete next[id];
    return next;
  }

  // What was kept, put right: only known actions, only keys that may be
  // given, and where two actions have one key the earlier in the list keeps it.
  function clean(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    var map = {};
    ACTIONS.forEach(function (a) {
      if (!has(raw, a.id)) return;
      var v = raw[a.id];
      if (v === null) { if (a.key !== null) map[a.id] = null; return; }
      if (typeof v !== 'string' || refusal(v)) return;
      if (v !== a.key) map[a.id] = v;
    });
    // Drop a changed key that another action also has, until none clash.
    for (var again = true; again;) {
      again = false;
      var seen = {};
      for (var i = 0; i < ACTIONS.length; i++) {
        var id = ACTIONS[i].id;
        var k = keyOf(map, id);
        if (k === null) continue;
        if (seen[k] !== undefined) {
          // The later one goes if it is a change; else the earlier change goes.
          var drop = has(map, id) ? id : seen[k];
          delete map[drop];
          again = true;
          break;
        }
        seen[k] = id;
      }
    }
    return map;
  }

  // ---- what a pressed key means

  // -> null (the key is as designed), { action, as: the key the page's
  // handlers should be given instead }, or { action, swallow: true } for
  // the old key of an action that has moved.
  function meaning(map, e) {
    var combo = comboOf(e);
    if (!combo) return null;
    var changed = Object.keys(map || {});
    if (!changed.length) return null;
    var i, a;
    for (i = 0; i < ACTIONS.length; i++) {
      a = ACTIONS[i];
      if (has(map, a.id) && map[a.id] === combo) {
        var as = a.key === null ? { key: a.virtual, code: a.virtual, ctrlKey: false, altKey: false, shiftKey: false } : descriptor(a.key);
        return { action: a.id, as: as };
      }
    }
    for (i = 0; i < ACTIONS.length; i++) {
      a = ACTIONS[i];
      if (has(map, a.id) && a.key === combo) return { action: a.id, swallow: true };
    }
    return null;
  }

  // ---- the page

  var current = {};
  var installed = false;
  var injecting = false;
  function use(map) { current = clean(map); }
  function now() { return copy(current); }

  // hooks: { isPro: function () -> whether Pro view is showing }. Safe to
  // call twice: the listener is put on the window once.
  function install(win, root, hooks) {
    if (installed) return;
    installed = true;
    win.addEventListener('keydown', function (e) {
      if (injecting || e.isTrusted === false) return;
      if (!Object.keys(current).length) return;
      if (hooks && hooks.isPro && !hooks.isPro()) return;
      if (root.querySelector('.dialog-backdrop')) return;
      var tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      var m = meaning(current, e);
      if (!m) return;
      e.preventDefault();
      e.stopPropagation();
      if (m.swallow) return;
      var init = { key: m.as.key, code: m.as.code, ctrlKey: m.as.ctrlKey, altKey: m.as.altKey, shiftKey: m.as.shiftKey, repeat: !!e.repeat, bubbles: true, cancelable: true };
      var again = new win.KeyboardEvent('keydown', init);
      injecting = true;
      try { (e.target || win.document).dispatchEvent(again); } finally { injecting = false; }
    }, true);
  }

  ui.keyBindings = {
    ACTIONS: ACTIONS, action: action, comboOf: comboOf, format: format, check: check, set: set, reset: reset, clean: clean,
    keyOf: keyOf, meaning: meaning, refusal: refusal, use: use, now: now, install: install
  };
})();
