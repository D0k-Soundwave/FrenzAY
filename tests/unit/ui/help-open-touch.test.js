// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-019, UIX-003. A finger's press ends a help card the mouse asked for and is still to come: the
// help files load on first use, so a card asked for by the mouse resting on a button can arrive after a
// finger has pressed something else, and would open over that press's menu (interaction.md section 3:
// a long press opens the item's menu, and no help sheet).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { createDocument } = require('../../helpers/mini-dom.js');
const App = load('src/ui/help-open.js');
const ui = App.ui;

function page() {
  const doc = createDocument();
  const timers = [];
  const win = {
    document: doc,
    setTimeout: (f, ms) => { timers.push({ f, ms }); return timers.length; },
    clearTimeout: (id) => { if (id && timers[id - 1]) timers[id - 1].f = null; },
    MouseEvent: function (type, o) { return Object.assign({ type }, o); }
  };
  const run = () => { timers.splice(0).forEach((t) => { if (t.f) t.f(); }); };
  const shown = [];
  let loaded = null;
  App.load = (name) => (name === 'help' ? new Promise((res) => { loaded = res; }) : Promise.resolve());
  ui.help = {
    createHelpCard: () => ({ element: doc.createElement('div'), show: (item) => { shown.push(item); }, hide: () => {}, isOpen: () => shown.length > 0, target: () => shown[shown.length - 1] }),
    card: () => ({})
  };
  ui.installHelp(doc.body, { state: { touch: true } }, win);
  const fire = (type, target, extra) => (doc.listeners[type] || []).forEach((f) => f(Object.assign({ type, target, clientX: 10, clientY: 10, button: 0, preventDefault() {}, stopPropagation() {} }, extra)));
  return { doc, run, shown, fire, finish: () => loaded && loaded() };
}

describe('a finger press and a card the mouse asked for', () => {
  it('the card still to come does not open after a finger presses', async () => {
    const p = page();
    const button = p.doc.createElement('button');
    button.setAttribute('data-help', 'songs.shared');
    p.doc.body.appendChild(button);
    const row = p.doc.createElement('div');
    row.setAttribute('data-help', 'songs.item');
    p.doc.body.appendChild(row);
    // The mouse rests on the button: its card is asked for, and the help files start loading.
    p.fire('pointerover', button, { pointerType: 'mouse' });
    p.run();
    // A finger presses the row before they arrive.
    p.fire('pointerdown', row, { pointerType: 'touch' });
    p.finish();
    await new Promise((res) => setTimeout(res, 0));
    expect(p.shown).toEqual([]);
  });
  it('without a finger press the card the mouse asked for opens when the help files arrive', async () => {
    const p = page();
    const button = p.doc.createElement('button');
    button.setAttribute('data-help', 'songs.shared');
    p.doc.body.appendChild(button);
    p.fire('pointerover', button, { pointerType: 'mouse' });
    p.run();
    p.finish();
    await new Promise((res) => setTimeout(res, 0));
    expect(p.shown).toEqual([button]);
  });
});
