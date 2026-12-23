// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-042, EDT-007, EDT-024, NFR-011. One input path for notes
// (src/ui/interact.js): one place decides what a note does, for the computer
// keys, the on-screen keys and a MIDI keyboard, by the Keys choice and the
// screen; only the screen with the focus takes a note; the one MIDI listener
// asks nothing while "Use a MIDI keyboard" is off. The browser table of every
// screen, input and choice is tests/e2e/note-input.spec.js.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/tracker-basics.js');
const ia = App.ui.interact;

const ROOT = path.join(__dirname, '..', '..', '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

const CURSOR = ['tracker', 'roll', 'notation', 'tab', 'split'];
const PLAY_ONLY = ['studio', 'sounds', 'mysounds', 'chords'];
const INPUTS = ['keys', 'touch', 'midi'];
const state = (keys, recording) => ({ keys, recording: recording === undefined ? null : recording });

describe('what a note does: one decision for every input', () => {
  it('a screen with a cursor follows the Keys choice: Try out sounds, Write writes, Record records', () => {
    for (const input of INPUTS) {
      for (const screen of CURSOR) {
        expect(ia.noteDoes(state('try'), screen), input + ' ' + screen).toBe('sound');
        expect(ia.noteDoes(state('write'), screen), input + ' ' + screen).toBe('write');
        expect(ia.noteDoes(state('try', 'on'), screen), input + ' ' + screen).toBe('record');
        expect(ia.noteDoes(state('write', 'on'), screen), input + ' ' + screen).toBe('record');
      }
    }
  });

  it('a screen with nowhere to write only plays the key, whatever the choice (Q3 ruling)', () => {
    for (const screen of PLAY_ONLY) {
      for (const keys of ['try', 'write']) {
        for (const recording of [null, 'count', 'on']) expect(ia.noteDoes(state(keys, recording), screen), screen + ' ' + keys + ' ' + recording).toBe('sound');
      }
    }
  });

  it('while Record asks Replace or Add, or counts in, a note does nothing', () => {
    for (const recording of ['asking', 'count']) {
      for (const screen of CURSOR.concat([null])) expect(ia.noteDoes(state('write', recording), screen)).toBe('none');
    }
  });

  it('with no screen named (a key the recorder hears on the page), Record records and the choice decides', () => {
    expect(ia.noteDoes(state('try', 'on'), null)).toBe('record');
    expect(ia.noteDoes(state('try'), null)).toBe('sound');
    expect(ia.noteDoes(state('write'), null)).toBe('write');
  });
});

describe('the note a key plays: the one key-to-note map', () => {
  const key = (k, o) => ({ key: k, code: o && o.code, shiftKey: !!(o && o.shift) });
  it('the two rows of piano keys at the octave chosen, Shift an octave up', () => {
    expect(ia.noteOfKey(key('z'), 4)).toBe(60);
    expect(ia.noteOfKey(key('Z', { shift: true, code: 'KeyZ' }), 4)).toBe(72);
    expect(ia.noteOfKey(key('q'), 4)).toBe(72);
    expect(ia.noteOfKey(key('1'), 4)).toBe(null);
    expect(ia.noteOfKey(key('Enter'), 4)).toBe(null);
    expect(ia.noteOfKey(key('z'), 4)).toBe(App.ui.tracker.keyToNote('z', 4, false));
  });
  it('read by its place: Shift+2 is still the key 2 (a black key)', () => {
    expect(ia.noteOfKey(key('@', { shift: true, code: 'Digit2' }), 4)).toBe(App.ui.tracker.keyToNote('2', 4, true));
  });
  it('the Chords stage and Instrument Studio read the key as it comes, Shift not counted', () => {
    expect(ia.noteOfKey(key('Z', { shift: true, code: 'KeyZ' }), 4, { plain: false, shift: false })).toBe(60);
    expect(ia.noteOfKey(key('@', { shift: true, code: 'Digit2' }), 4, { plain: false, shift: false })).toBe(null);
  });
});

// A stand-in for a screen's element on the page.
function fakeEl(name, o) {
  const el = {
    name, isConnected: true, shown: !(o && o.hidden), kids: [], handlers: {},
    getClientRects() { return this.shown ? [{}] : []; },
    contains(x) { return x === this || this.kids.indexOf(x) !== -1; },
    addEventListener(type, fn) { this.handlers[type] = fn; }
  };
  return el;
}

describe('only the screen with the focus takes a note with no focus of its own', () => {
  it('the focused screen, else the one focused last while shown, else the first shown; one that claims takes all', () => {
    const got = [];
    const a = fakeEl('a'), b = fakeEl('b'), small = fakeEl('small');
    let open = false;
    const lets = [
      ia.takeNotes({ screen: 'tracker', element: a, on: (n, does) => got.push(['tracker', n, does]) }),
      ia.takeNotes({ screen: 'roll', element: b, on: (n, does) => got.push(['roll', n, does]) }),
      ia.takeNotes({ screen: 'mysounds', element: small, claims: () => open, on: (n, does) => got.push(['mysounds', n, does]) })
    ];
    const store = { state: state('write') };
    const doc = { activeElement: null };
    expect(ia.noteOn(store, 60, doc)).toBe('write');
    expect(got.pop()).toEqual(['tracker', 60, 'write']);
    doc.activeElement = b;
    ia.noteOn(store, 61, doc);
    expect(got.pop()).toEqual(['roll', 61, 'write']);
    b.handlers.focusin();
    doc.activeElement = null;
    store.state = state('try');
    ia.noteOn(store, 62, doc);
    expect(got.pop()).toEqual(['roll', 62, 'sound']);
    b.shown = false;
    ia.noteOn(store, 63, doc);
    expect(got.pop()).toEqual(['tracker', 63, 'sound']);
    open = true;
    doc.activeElement = a;
    ia.noteOn(store, 64, doc);
    expect(got.pop()).toEqual(['mysounds', 64, 'sound']);
    expect(got).toEqual([]);
    lets.forEach((f) => f());
    expect(ia.noteOn(store, 65, doc)).toBe('none');
  });

  it('while Simple records, notes go to the recorder, note-offs too', () => {
    const rec = [];
    ia.takeRecording({ on: (n) => rec.push(['on', n]), off: (n) => rec.push(['off', n]) });
    const store = { state: state('try', 'on') };
    expect(ia.noteOn(store, 60, { activeElement: null })).toBe('record');
    ia.noteOff(store, 60);
    expect(rec).toEqual([['on', 60], ['off', 60]]);
    store.state = state('try', 'count');
    expect(ia.noteOn(store, 61, { activeElement: null })).toBe('none');
    expect(rec.length).toBe(2);
  });
});

describe('the one MIDI listener', () => {
  function fakeWin() {
    const input = { onmidimessage: null };
    const win = { asked: 0, input, document: { activeElement: null } };
    win.navigator = { requestMIDIAccess() { win.asked += 1; return Promise.resolve({ inputs: new Map([['a', input]]) }); } };
    return win;
  }
  function fakeStore(s) {
    const subs = [];
    return { state: s, subs, set(p) { Object.assign(this.state, p); subs.forEach((f) => f(this.state, Object.keys(p))); }, subscribe(f) { subs.push(f); } };
  }
  const wait = () => new Promise((r) => setTimeout(r, 5));

  it('asks nothing while the setting is off, listens once it is on, and lets go when it is off again', async () => {
    const win = fakeWin();
    const store = fakeStore(Object.assign(state('write'), { useMidi: false }));
    ia.listenMidi(store, win);
    await wait();
    expect(win.asked).toBe(0);
    expect(win.input.onmidimessage).toBe(null);
    store.set({ useMidi: true });
    await wait();
    expect(win.asked).toBe(1);
    expect(typeof win.input.onmidimessage).toBe('function');
    const got = [];
    const el = fakeEl('grid');
    const letGo = ia.takeNotes({ screen: 'tracker', element: el, on: (n, does) => got.push([n, does]) });
    win.input.onmidimessage({ data: [0x90, 67, 100] });
    win.input.onmidimessage({ data: [0x90, 69, 0] });   // a note-on with no loudness is a note-off
    expect(got).toEqual([[67, 'write']]);
    letGo();
    store.set({ useMidi: false });
    expect(win.input.onmidimessage).toBe(null);
  });
});

describe('no second copy of the note decision', () => {
  it('the screens ask the one path; none starts MIDI on its own, and the old wrapper is gone', () => {
    for (const f of ['src/ui/write-tools.js', 'src/ui/my-sounds.js']) expect(/startMidi\(/.test(read(f)), f).toBe(false);
    expect(/noteForKey/.test(read('src/ui/write-tools-model.js'))).toBe(false);
    for (const f of ['src/ui/roll.js', 'src/ui/write-tools.js', 'src/ui/chords-stage.js', 'src/ui/instrument-studio.js']) {
      expect(/keyToNote\(/.test(read(f)), f + ' reads keys through ui.interact.noteOfKey').toBe(false);
    }
    for (const f of ['src/ui/tracker.js', 'src/ui/roll.js', 'src/ui/notation-view.js', 'src/ui/write-tools.js']) {
      expect(/noteDoes\(/.test(read(f)), f + ' asks the one decision').toBe(true);
    }
    for (const f of ['src/ui/tracker.js', 'src/ui/roll.js', 'src/ui/notation-view.js', 'src/ui/chords-stage.js', 'src/ui/instrument-studio.js', 'src/ui/my-sounds.js']) {
      expect(/takeNotes\(/.test(read(f)), f + ' takes notes with no focus of their own').toBe(true);
    }
  });
});
