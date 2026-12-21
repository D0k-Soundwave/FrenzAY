// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-007, QAL-001. The one shared MIDI start (ui.interact.startMidi): while
// the setting "Use a MIDI keyboard" is off the app never touches
// navigator.requestMIDIAccess; while it is on, the keys, Record and the
// small keyboard of My sounds all start MIDI through this one function.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/interact.js');
const ia = App.ui.interact;

const ROOT = path.join(__dirname, '..', '..', '..');

function fakeWin() {
  const input = { onmidimessage: null };
  const win = { asked: 0, input };
  win.navigator = { requestMIDIAccess() { win.asked += 1; return Promise.resolve({ inputs: new Map([['a', input]]) }); } };
  return win;
}
const wait = () => new Promise((r) => setTimeout(r, 5));

describe('the shared MIDI start', () => {
  it('is one function of the interaction layer', () => {
    expect(typeof ia.startMidi).toBe('function');
    expect(typeof ia.askMidi).toBe('function');
  });

  it('never asks the browser for MIDI while the setting is off (the default)', async () => {
    const win = fakeWin();
    const store = { state: {} };
    const stop = ia.startMidi(store, win, () => {});
    await wait();
    expect(win.asked).toBe(0);
    expect(typeof stop).toBe('function');
    stop();
    const off = ia.startMidi({ state: { useMidi: false } }, win, () => {});
    await wait();
    expect(win.asked).toBe(0);
    off();
  });

  it('hands every message to the listener while on, and lets go on stop', async () => {
    const win = fakeWin();
    const got = [];
    const stop = ia.startMidi({ state: { useMidi: true } }, win, (d) => got.push(d[1]));
    await wait();
    expect(win.asked).toBe(1);
    win.input.onmidimessage({ data: [0x90, 60, 100] });
    expect(got).toEqual([60]);
    stop();
    expect(win.input.onmidimessage).toBe(null);
  });

  it('a stop before the browser answers leaves nothing listening', async () => {
    const win = fakeWin();
    const stop = ia.startMidi({ state: { useMidi: true } }, win, () => {});
    stop();
    await wait();
    expect(win.input.onmidimessage).toBe(null);
  });

  it('a browser with no MIDI, or one that refuses, is no error', async () => {
    const stop = ia.startMidi({ state: { useMidi: true } }, { navigator: {} }, () => {});
    stop();
    const refusing = { navigator: { requestMIDIAccess: () => Promise.reject(new Error('no')) } };
    ia.startMidi({ state: { useMidi: true } }, refusing, () => {})();
    await wait();
  });

  it('turning the setting on asks once for the page; nothing asks while it is off', async () => {
    const win = fakeWin();
    ia.askMidi({ state: { useMidi: false } }, win);
    await wait();
    expect(win.asked).toBe(0);
    ia.askMidi({ state: { useMidi: true } }, win);
    ia.askMidi({ state: { useMidi: true } }, win);
    await wait();
    expect(win.asked).toBe(1);
  });
});

describe('no screen asks for MIDI on its own', () => {
  it('requestMIDIAccess is named in the interaction layer only', () => {
    const dir = path.join(ROOT, 'src');
    const hits = [];
    (function walk(d) {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) walk(p);
        else if (e.name.endsWith('.js') && /requestMIDIAccess/.test(fs.readFileSync(p, 'utf8'))) hits.push(path.relative(ROOT, p).replace(/\\/g, '/'));
      }
    })(dir);
    expect(hits).toEqual(['src/ui/interact.js']);
  });
});
