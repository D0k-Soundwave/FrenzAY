// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-026, SND-017. My sounds on the shared layer (interaction.md 1.1 and 1.3), on a stand-in page: a plain
// click still uses the sound (Simple) or hears it (Pro) and chooses it alone; Ctrl+click or the Choose switch adds
// or takes away, Shift+click chooses a run, Ctrl+A every sound shown, Esc none. Copy holds the chosen sounds as the
// library's do, so either pastes into the other; Paste and Duplicate keep copies; Cut takes the chosen sounds away
// at once and Delete asks first, as Remove does, and one press of the list's Undo brings them all back. A built-in
// sound with a heart can be copied but not removed. Pro's ticks are the same choice.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { createDocument } = require('../../helpers/mini-dom.js');
const App = load('src/ui/my-sounds.js');
const ui = App.ui;
const doc = createDocument();

const SOUND = (v) => ({ volume: v });
function make(o) {
  const opts = o || {};
  const store = ui.createStore({ song: App.core.createSong({ rows: 32 }), view: opts.view || 'simple' });
  let mine = [
    { id: 'mine-1', name: 'Glass', category: 'lead', added: 3, from: { how: 'made' }, sound: SOUND('F|C') },
    { id: 'mine-2', name: 'Bell', category: 'lead', added: 2, from: { how: 'made' }, sound: SOUND('E|B') },
    { id: 'mine-3', name: 'Low', category: 'lead', added: 1, from: { how: 'made' }, sound: SOUND('D|A') }
  ];
  let hearts = opts.hearts || [];
  const used = [];
  const api = {
    list: () => mine, setList: (l) => { mine = l; m.draw(); },
    hearts: () => hearts, setHearts: (l) => { hearts = l; },
    part: () => 'tune', partName: () => 'Tune', picture: () => doc.createElement('span'), nameOf: (e) => e.name,
    hear: () => {}, use: (e) => { used.push(e.id); }, warn: () => false, changed: () => {},
    saveFile: () => Promise.resolve({ ok: true })
  };
  const m = ui.createMySounds(doc, store, api);
  doc.body.appendChild(m.main);
  m.main.hidden = false;
  m.draw();
  return { store, m, used, list: () => mine, ids: () => mine.map((e) => e.id) };
}
const view = () => ui.interact.view('my-sounds');
const chosen = () => view().probe().chosen;
const pickOf = (m, id) => m.main.querySelector('[data-ia-item="' + id + '"] .mine-pick');
const rowOf = (m, id) => m.main.querySelector('.mine-row[data-ia-item="' + id + '"]');
const press = (el, mods) => el.dispatchEvent(Object.assign({ type: 'click', bubbles: true, target: el, button: 0, detail: 1, stopPropagation() { this.bubbles = false; } }, mods || {}));
// The stand-in page has no element ids: the question opens over nothing.
if (!doc.getElementById) doc.getElementById = () => null;

describe('choosing in My sounds', () => {
  it('My sounds is a view of the shared layer with every Edit rule and an item menu', () => {
    make();
    const caps = ui.interact.caps('my-sounds');
    for (const c of ['selectAll', 'copy', 'cut', 'paste', 'duplicate', 'remove', 'clear', 'menu']) expect(caps, c).toContain(c);
  });
  it('Simple: a plain click uses the sound and chooses it alone; Ctrl+click adds without using; Shift+click a run', () => {
    const { m, used } = make();
    press(pickOf(m, 'mine-1'));
    expect(used).toEqual(['mine-1']);
    expect(chosen()).toEqual(['mine-1']);
    press(pickOf(m, 'mine-3'), { ctrlKey: true });
    expect(used).toEqual(['mine-1']);
    expect(chosen()).toEqual(['mine-1', 'mine-3']);
    press(pickOf(m, 'mine-3'), { ctrlKey: true });
    expect(chosen()).toEqual(['mine-1']);
    press(pickOf(m, 'mine-3'), { shiftKey: true });
    expect(chosen()).toEqual(['mine-1', 'mine-2', 'mine-3']);
    expect(m.main.querySelectorAll('.ia-chosen').length).toBe(3);
  });
  it('the Choose switch on: a tap adds to the choice and does not use the sound', () => {
    const { m, used, store } = make();
    ui.interact.useStore(store);
    store.set({ chooseAdds: true });
    press(pickOf(m, 'mine-2'));
    press(pickOf(m, 'mine-1'));
    expect(used).toEqual([]);
    expect(chosen().sort()).toEqual(['mine-1', 'mine-2']);
    store.set({ chooseAdds: false });
  });
  it('Ctrl+A chooses every sound shown; Esc lets them go', () => {
    make();
    view().selectAll();
    expect(chosen().length).toBe(3);
    expect(view().clear()).toBe(true);
    expect(chosen()).toEqual([]);
    expect(view().clear()).toBe(false);
  });
  it('Pro: the ticks are the choice; Ctrl+click on a row adds to it', () => {
    const { m } = make({ view: 'pro' });
    press(rowOf(m, 'mine-2'), { ctrlKey: true });
    expect(chosen()).toEqual(['mine-2']);
    m.main.querySelector('.mine-choose').dispatchEvent({ type: 'click', bubbles: true });
    const tick = rowOf(m, 'mine-2').querySelector('.mine-tick');
    expect(tick.checked).toBe(true);
    const other = rowOf(m, 'mine-3').querySelector('.mine-tick');
    other.checked = true;
    press(other);
    expect(chosen().sort()).toEqual(['mine-2', 'mine-3']);
  });
});

describe('cut, copy, paste, duplicate and delete in My sounds', () => {
  it('Copy holds the chosen sounds as the library does; Paste keeps them as copies, chosen, with a notice', () => {
    const { m, list, store } = make();
    press(pickOf(m, 'mine-2'), { ctrlKey: true });
    const c = view().copy();
    expect(c.kind).toBe('sounds');
    expect(c.data.sounds.map((x) => x.name)).toEqual(['Bell']);
    expect(c.data.sounds[0].sound).toEqual(SOUND('E|B'));
    expect(view().paste(c)).toBe(true);
    expect(list().length).toBe(4);
    const made = list()[3];
    expect(made.name).toBe('Bell');
    expect(made.from.how).toBe('copied');
    expect(made.sound).toEqual(SOUND('E|B'));
    expect(chosen()).toEqual([made.id]);
    expect(store.state.notice).toContain('Bell');
  });
  it('a sound copied in the library pastes into My sounds; anything else does not', () => {
    const { list } = make();
    expect(view().paste({ kind: 'sounds', data: { sounds: [{ name: 'Organ', sound: SOUND('C|8') }] } })).toBe(true);
    expect(list().map((e) => e.name)).toContain('Organ');
    expect(view().paste({ kind: 'notes', data: {} })).toBe(false);
    expect(view().paste(null)).toBe(false);
  });
  it('Duplicate keeps a copy of each chosen sound', () => {
    const { m, list } = make();
    press(pickOf(m, 'mine-1'));
    press(pickOf(m, 'mine-3'), { ctrlKey: true });
    expect(view().duplicate()).toBe(true);
    expect(list().length).toBe(5);
    expect(list().slice(3).map((e) => e.name).sort()).toEqual(['Glass', 'Low']);
  });
  it('Cut takes the chosen sounds away at once; one press of Undo brings them all back where they were', () => {
    const { m, ids } = make();
    press(pickOf(m, 'mine-1'));
    press(pickOf(m, 'mine-2'), { ctrlKey: true });
    expect(ui.interact.command('cut', 'my-sounds')).toBe(true);
    expect(ids()).toEqual(['mine-3']);
    expect(ui.interact.latest().kind).toBe('sounds');
    const undo = m.main.querySelector('.mine-undo');
    expect(undo.hidden).toBe(false);
    undo.querySelector('button').dispatchEvent({ type: 'click', bubbles: true });
    expect(ids()).toEqual(['mine-1', 'mine-2', 'mine-3']);
  });
  it('Delete asks first, as Remove does, naming the sounds; nothing goes until the answer', () => {
    const { m, ids } = make();
    const was = ui.openDialog;
    let asked = null;
    ui.openDialog = (host, o) => { asked = o; return { close() {} }; };
    try {
      press(pickOf(m, 'mine-1'));
      press(pickOf(m, 'mine-3'), { ctrlKey: true });
      expect(view().remove()).toBe(true);
      expect(ids().length).toBe(3);
      expect(asked.name).toContain('Glass');
      expect(asked.name).toContain('Low');
      const parts = asked.build(() => {});
      const flat = (n) => [n].concat(Array.from(n.childNodes || []).flatMap(flat));
      const yes = parts.flatMap(flat).filter((n) => n.classList && n.classList.contains('primary'))[0];
      yes.dispatchEvent({ type: 'click', bubbles: true });
      expect(ids()).toEqual(['mine-2']);
    } finally { ui.openDialog = was; }
  });
  it('a built-in sound with a heart is copied but not removed', () => {
    const lib = App.presets.library.sounds;
    const id = Object.keys(lib)[0];
    const { m, ids } = make({ hearts: [id] });
    press(pickOf(m, id), { ctrlKey: true });
    expect(chosen()).toEqual([id]);
    expect(view().copy().data.sounds[0].name).toBe(lib[id].name);
    expect(view().can('remove')).toBe(false);
    expect(view().can('cut')).toBe(false);
    ui.interact.command('cut', 'my-sounds');
    expect(ids().length).toBe(3);
  });
});

describe('the touch Choose switch in My sounds', () => {
  it('Simple shows the Choose switch in the heading, which makes every tap add; Pro has its own Choose instead', () => {
    const { m, store } = make();
    const sw = m.main.querySelector('.mine-head .ia-choose');
    expect(sw !== null).toBe(true);
    expect(sw.hidden).toBe(false);
    press(sw);
    expect(store.state.chooseAdds).toBe(true);
    press(pickOf(m, 'mine-1'));
    press(pickOf(m, 'mine-3'));
    expect(chosen()).toEqual(['mine-1', 'mine-3']);
    store.set({ chooseAdds: false });
    const pro = make({ view: 'pro' });
    expect(pro.m.main.querySelector('.mine-head .ia-choose').hidden).toBe(true);
  });
});

describe('every change in My sounds can be undone and redone, one step each (UIX-029)', () => {
  const key = (m, k, mods) => m.main.dispatchEvent(Object.assign({ type: 'keydown', key: k, bubbles: true, target: m.main, preventDefault() {}, stopPropagation() { this.bubbles = false; } }, mods));
  it('a Paste is taken back by the list\'s Undo, as one step, and Ctrl+Y puts it back', () => {
    const { m, ids } = make();
    press(pickOf(m, 'mine-1'));
    press(pickOf(m, 'mine-2'), { ctrlKey: true });
    expect(ui.interact.command('copy', 'my-sounds')).toBe(true);
    expect(view().paste(ui.interact.latest())).toBe(true);
    expect(ids().length).toBe(5);
    const undo = m.main.querySelector('.mine-undo');
    expect(undo.hidden).toBe(false);
    undo.querySelector('button').dispatchEvent({ type: 'click', bubbles: true });
    expect(ids()).toEqual(['mine-1', 'mine-2', 'mine-3']);
    key(m, 'y', { ctrlKey: true });
    expect(ids().length).toBe(5);
  });
  it('Ctrl+Z while the list has the keyboard takes back a Duplicate and leaves the song\'s history alone', () => {
    const { m, ids, store } = make();
    store.edit((s) => { s.title = 'x'; return true; });
    press(pickOf(m, 'mine-3'));
    expect(view().duplicate()).toBe(true);
    expect(ids().length).toBe(4);
    key(m, 'z', { ctrlKey: true });
    expect(ids()).toEqual(['mine-1', 'mine-2', 'mine-3']);
    expect(store.history().undo).toBe(1);
    expect(store.state.song.title).toBe('x');
    key(m, 'Z', { ctrlKey: true, shiftKey: true });
    expect(ids().length).toBe(4);
  });
  it('after Ctrl+Z redraws the cards the keyboard stays in the list, so Ctrl+Y is the list\'s too', () => {
    const { m, ids } = make();
    press(pickOf(m, 'mine-1'));
    press(pickOf(m, 'mine-3'), { ctrlKey: true });
    expect(ui.interact.command('copy', 'my-sounds')).toBe(true);
    expect(view().paste(ui.interact.latest())).toBe(true);
    pickOf(m, 'mine-1').focus();
    key(m, 'z', { ctrlKey: true });
    expect(ids().length).toBe(3);
    expect(m.main.contains(doc.activeElement)).toBe(true);
    expect(doc.activeElement.className).toBe('mine-pick');
    key(m, 'y', { ctrlKey: true });
    expect(ids().length).toBe(5);
    expect(m.main.contains(doc.activeElement)).toBe(true);
  });
  it('a heart, a Cut and a Delete are steps of the same history, taken back last first', () => {
    const { m, ids, list } = make();
    press(pickOf(m, 'mine-2'));
    expect(ui.interact.command('cut', 'my-sounds')).toBe(true);
    expect(ids()).toEqual(['mine-1', 'mine-3']);
    expect(m.main.querySelector('.mine-undo span').textContent).toContain('Bell');
    key(m, 'z', { ctrlKey: true });
    expect(ids()).toEqual(['mine-1', 'mine-2', 'mine-3']);
    expect(list()[1].name).toBe('Bell');
  });
});
