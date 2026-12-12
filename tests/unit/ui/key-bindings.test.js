// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-023. Rebindable Pro keys, apart from the page: the list of
// actions and their keys from the design (pro-grid.md 3, menus.md), a
// key as text, what a new key may be, what a pressed key means, and Reset
// to default. Simple view's keys are not in the list.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/key-bindings.js');
const kb = App.ui.keyBindings;

const ev = (code, mods, key) => ({ code, key: key === undefined ? code : key, ctrlKey: !!(mods && mods.ctrl), altKey: !!(mods && mods.alt), shiftKey: !!(mods && mods.shift), metaKey: false });

describe('the keys that can be changed', () => {
  it('each action has a key from the design as its default', () => {
    const d = Object.fromEntries(kb.ACTIONS.map((a) => [a.id, a.key]));
    expect(d['clear']).toBe('Delete');
    expect(d['clear-row']).toBe('Ctrl+Delete');
    expect(d['delete-row']).toBe('Backspace');
    expect(d['delete-row-all']).toBe('Shift+Backspace');
    expect(d['insert-row']).toBe('Insert');
    expect(d['insert-row-all']).toBe('Shift+Insert');
    expect(d.interpolate).toBe('Ctrl+KeyI');
    expect(d['octave-up']).toBe('Shift+PageUp');
    expect(d['octave-down']).toBe('Shift+PageDown');
    expect(d['next-channel']).toBe('Ctrl+ArrowRight');
    expect(d['prev-channel']).toBe('Ctrl+ArrowLeft');
    expect(d['step-up']).toBe('Ctrl+ArrowUp');
    expect(d['select-all']).toBe('Ctrl+KeyA');
    expect(d['transpose-up']).toBe('Alt+ArrowUp');
    expect(d['octave-transpose-up']).toBe('Alt+Shift+ArrowUp');
    expect(d['paste-merge']).toBe('Ctrl+Alt+KeyV');
    expect(d['play']).toBe('Space');
    expect(d['play-from-cursor']).toBe('Shift+Space');
    expect(d['play-pattern']).toBe('Enter');
    expect(d['stop']).toBe('Escape');
    expect(d['undo']).toBe('Ctrl+KeyZ');
    expect(d['redo']).toBe('Ctrl+KeyY');
    expect(d['project-panel']).toBe('Ctrl+KeyB');
    expect(d['mixer-panel']).toBe('Ctrl+KeyJ');
  });

  it('the new actions: swap channels has keys, the two fades have none until the user gives one', () => {
    const d = Object.fromEntries(kb.ACTIONS.map((a) => [a.id, a.key]));
    expect(d['swap-left']).toBe('Ctrl+Shift+ArrowLeft');
    expect(d['swap-right']).toBe('Ctrl+Shift+ArrowRight');
    expect(d['fade-in']).toBe(null);
    expect(d['fade-out']).toBe(null);
  });

  it('every action has an id, a name in the string table and no two share a default key', () => {
    const ids = kb.ACTIONS.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    const keys = kb.ACTIONS.map((a) => a.key).filter((k) => k);
    expect(new Set(keys).size).toBe(keys.length);
    for (const a of kb.ACTIONS) expect(typeof a.name).toBe('string');
  });

  it('the keys that type (the notes, the digits, A and K) are not in the list', () => {
    for (const a of kb.ACTIONS) expect(/^(Key[A-Z]|Digit|Comma)/.test(String(a.key)) && !/^(Ctrl|Alt)/.test(String(a.key))).toBe(false);
  });
});

describe('a key as text', () => {
  it('names the modifiers in a fixed order, then the key by its place', () => {
    expect(kb.comboOf(ev('KeyV', { ctrl: true, alt: true }, 'v'))).toBe('Ctrl+Alt+KeyV');
    expect(kb.comboOf(ev('ArrowUp', { alt: true, shift: true }))).toBe('Alt+Shift+ArrowUp');
    expect(kb.comboOf(ev('Delete'))).toBe('Delete');
    expect(kb.comboOf(ev('Space', null, ' '))).toBe('Space');
  });

  it('shows it for people', () => {
    expect(kb.format('Ctrl+Alt+KeyV')).toBe('Ctrl+Alt+V');
    expect(kb.format('Shift+PageUp')).toBe('Shift+Page Up');
    expect(kb.format('Ctrl+ArrowRight')).toBe('Ctrl+Right');
    expect(kb.format('Ctrl+Digit4')).toBe('Ctrl+4');
    expect(kb.format('Space')).toBe('Space');
    expect(kb.format(null)).toBe('');
  });

  it('a modifier alone is not a key', () => {
    expect(kb.comboOf(ev('ControlLeft', { ctrl: true }, 'Control'))).toBe(null);
    expect(kb.comboOf(ev('ShiftLeft', { shift: true }, 'Shift'))).toBe(null);
  });
});

describe('what a new key may be', () => {
  it('a key with Ctrl or Alt, or one of the keys that type nothing, is allowed', () => {
    expect(kb.check({}, 'clear', 'Ctrl+KeyM').ok).toBe(true);
    expect(kb.check({}, 'clear', 'Alt+Digit7').ok).toBe(true);
    expect(kb.check({}, 'clear', 'Ctrl+Shift+KeyK').ok).toBe(true);
    expect(kb.check({}, 'clear', 'F8').ok).toBe(true);
    expect(kb.check({}, 'play', 'Shift+Space').ok).toBe(false);
  });

  it('a plain letter, digit or comma is refused: they type notes and numbers', () => {
    for (const k of ['KeyZ', 'KeyA', 'Digit5', 'Comma', 'Shift+KeyQ']) expect(kb.check({}, 'clear', k)).toEqual({ ok: false, reason: 'plain' });
  });

  it('the keys that move, choose rows, copy, paste or belong to the browser or the app are refused as fixed', () => {
    for (const k of ['ArrowUp', 'Shift+ArrowDown', 'PageUp', 'Home', 'Tab', 'Shift+Tab', 'Ctrl+KeyC', 'Ctrl+KeyX', 'Ctrl+KeyV', 'Ctrl+Insert', 'Shift+Delete',
      'Ctrl+KeyS', 'Ctrl+KeyO', 'Ctrl+KeyP', 'Ctrl+KeyK', 'Ctrl+Comma', 'F1', 'F2', 'F5', 'Ctrl+KeyW', 'Ctrl+KeyT', 'Ctrl+KeyN']) {
      expect(kb.check({}, 'clear', k)).toEqual({ ok: false, reason: 'fixed' });
    }
  });

  // One Open, one Save, 5 December 2026, item 2: Export again is gone, so Ctrl+E is free for any action.
  it('Ctrl+E is no longer kept: it is offered for any action', () => {
    expect(kb.check({}, 'clear', 'Ctrl+KeyE')).toEqual({ ok: true });
  });

  it('a key another action has now is refused, and says which', () => {
    expect(kb.check({}, 'clear', 'Ctrl+Delete')).toEqual({ ok: false, reason: 'taken', by: 'clear-row' });
    const map = kb.set({}, 'clear-row', 'Ctrl+KeyM').map;
    // Its old key is free again, and its new one is taken.
    expect(kb.check(map, 'clear', 'Ctrl+Delete').ok).toBe(true);
    expect(kb.check(map, 'clear', 'Ctrl+KeyM')).toEqual({ ok: false, reason: 'taken', by: 'clear-row' });
  });

  it('an action may be given the key it already has', () => {
    expect(kb.check({}, 'clear', 'Delete').ok).toBe(true);
  });
});

describe('keeping and resetting', () => {
  it('a changed key is kept; a key put back to the default is dropped from what is kept', () => {
    let map = kb.set({}, 'clear', 'Ctrl+KeyM').map;
    expect(map).toEqual({ clear: 'Ctrl+KeyM' });
    expect(kb.keyOf(map, 'clear')).toBe('Ctrl+KeyM');
    expect(kb.keyOf(map, 'stop')).toBe('Escape');
    map = kb.set(map, 'clear', 'Delete').map;
    expect(map).toEqual({});
  });

  it('a refused key changes nothing', () => {
    const r = kb.set({ clear: 'Ctrl+KeyM' }, 'clear', 'KeyZ');
    expect(r.ok).toBe(false);
    expect(r.map).toEqual({ clear: 'Ctrl+KeyM' });
  });

  it('a key can be taken off an action and given back', () => {
    const map = kb.set({}, 'clear', null).map;
    expect(kb.keyOf(map, 'clear')).toBe(null);
    expect(kb.reset(map, 'clear')).toEqual({});
  });

  it('Reset to default empties it; one action can be reset on its own', () => {
    const map = kb.set(kb.set({}, 'clear', 'Ctrl+KeyM').map, 'stop', 'Ctrl+Alt+KeyL').map;
    expect(kb.reset(map)).toEqual({});
    expect(kb.reset(map, 'clear')).toEqual({ stop: 'Ctrl+Alt+KeyL' });
  });

  it('what is read back from the browser is put right: unknown actions, bad keys and clashes are dropped', () => {
    expect(kb.clean({ clear: 'Ctrl+KeyM', nonsense: 'Ctrl+Alt+KeyL', stop: 'KeyZ', play: 7 })).toEqual({ clear: 'Ctrl+KeyM' });
    expect(kb.clean(null)).toEqual({});
    expect(kb.clean('x')).toEqual({});
    // Two actions given one key: the first in the list keeps it.
    const two = kb.clean({ clear: 'Ctrl+KeyM', 'clear-row': 'Ctrl+KeyM' });
    expect(Object.keys(two).length).toBe(1);
    // A key given to an action may be the default of another that has moved away.
    expect(kb.clean({ 'clear-row': 'Ctrl+Alt+KeyL', clear: 'Ctrl+Delete' })).toEqual({ 'clear-row': 'Ctrl+Alt+KeyL', clear: 'Ctrl+Delete' });
  });
});

describe('what a pressed key means', () => {
  it('with nothing changed, nothing is done: the keys work as they always did', () => {
    expect(kb.meaning({}, ev('Delete'))).toBe(null);
    expect(kb.meaning({}, ev('KeyV', { ctrl: true, alt: true }, 'v'))).toBe(null);
  });

  it('a key an action was given acts as that action\'s own key', () => {
    const map = { clear: 'Ctrl+KeyM' };
    const m = kb.meaning(map, ev('KeyM', { ctrl: true }, 'm'));
    expect(m).toEqual({ action: 'clear', as: { key: 'Delete', code: 'Delete', ctrlKey: false, altKey: false, shiftKey: false } });
  });

  it('the old key of an action that has moved does nothing', () => {
    expect(kb.meaning({ clear: 'Ctrl+KeyM' }, ev('Delete'))).toEqual({ action: 'clear', swallow: true });
  });

  it('the old key of an action that has moved works again when another action is given it', () => {
    const map = { clear: 'Ctrl+KeyM', 'clear-row': 'Delete' };
    expect(kb.meaning(map, ev('Delete'))).toEqual({ action: 'clear-row', as: { key: 'Delete', code: 'Delete', ctrlKey: true, altKey: false, shiftKey: false } });
  });

  it('the descriptor carries the letters by their place and Space as a space', () => {
    const m = kb.meaning({ 'insert-row-all': 'Ctrl+Alt+KeyL', play: 'F8' }, ev('F8'));
    expect(m.as).toEqual({ key: ' ', code: 'Space', ctrlKey: false, altKey: false, shiftKey: false });
    const n = kb.meaning({ undo: 'F9' }, ev('F9'));
    expect(n.as).toEqual({ key: 'z', code: 'KeyZ', ctrlKey: true, altKey: false, shiftKey: false });
  });

  it('an action with no key of its own is run by the app\'s own code, which the tracker reads', () => {
    const m = kb.meaning({ 'fade-in': 'Ctrl+Alt+KeyI' }, ev('KeyI', { ctrl: true, alt: true }, 'i'));
    expect(m.action).toBe('fade-in');
    expect(m.as.code).toBe('FadeIn');
    expect(kb.meaning({ 'fade-out': 'F7' }, ev('F7')).as.code).toBe('FadeOut');
  });

  it('modifier keys alone mean nothing', () => {
    expect(kb.meaning({ clear: 'Ctrl+KeyM' }, ev('ControlLeft', { ctrl: true }, 'Control'))).toBe(null);
  });
});
