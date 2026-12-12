// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EDT-026, SND-007. The Arpeggio Builder's steps (Pro Chords stage) chosen and cut, copied, pasted, duplicated
// and deleted through the shared layer (interaction.md 1.1 and 1.3), on a stand-in page: a plain click still sets a
// note, Ctrl+click or the Choose switch chooses a step, Shift+click widens the run, Ctrl+A takes every step; each
// change is one step of undo and a run copied from one arpeggio pastes into another.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { createDocument } = require('../../helpers/mini-dom.js');
const { fixture } = require('../../helpers/golden-songs.js');
load('src/ui/arp-model.js');
const App = load('src/ui/chords-stage.js');
const ui = App.ui;
const doc = createDocument();

function make() {
  const song = fixture('tones');
  const m = ui.arpModel;
  song.ornaments = [{ name: '', loop: 0, steps: [0] }, Object.assign({ name: 'Run' }, m.build({ steps: [0, 4, 7, 12, 7, 4], speed: 2, loop: 0 })),
    Object.assign({ name: 'Two' }, m.build({ steps: [0, 3], speed: 1, loop: 0 }))];
  const store = ui.createStore({ song, view: 'pro', arpeggio: 1 });
  const stage = ui.createChordsStage(doc, store, { sound: () => {} });
  doc.body.appendChild(stage.element);
  stage.update(store.state, null);
  store.subscribe((state, changed) => stage.update(state, changed));
  const steps = (i) => m.read(store.state.song.ornaments[i === undefined ? 1 : i]).steps;
  return { store, stage, el: stage.element, steps };
}
const view = () => ui.interact.view('arp-steps');
const cellOf = (el, step, semis) => el.querySelector('.arp-cell[data-step="' + step + '"][data-semitones="' + semis + '"]');
const press = (cell, mods) => cell.dispatchEvent(Object.assign({ type: 'click', bubbles: true, target: cell, button: 0 }, mods || {}));

describe('choosing steps', () => {
  it('the steps are a view of the shared layer with every Edit rule and an item menu', () => {
    make();
    const caps = ui.interact.caps('arp-steps');
    for (const c of ['selectAll', 'copy', 'cut', 'paste', 'duplicate', 'remove', 'clear', 'menu']) expect(caps, c).toContain(c);
  });
  it('Ctrl+click chooses a step and sets no note; Shift+click widens; a plain click still sets the note', () => {
    const { el, steps, store } = make();
    const rev = store.revision();
    press(cellOf(el, 1, 0), { ctrlKey: true });
    expect(view().probe().chosen).toEqual(['s1']);
    press(cellOf(el, 3, 0), { shiftKey: true });
    expect(view().probe().chosen).toEqual(['s1', 's2', 's3']);
    expect(store.revision()).toBe(rev);
    expect(el.querySelectorAll('.arp-cell.ia-chosen').length).toBeGreaterThan(0);
    press(cellOf(el, 0, 7));
    expect(steps()[0]).toBe(7);
    expect(view().probe().chosen).toEqual([]);
  });
  it('Choose all takes every step; Esc lets them go', () => {
    const { steps } = make();
    view().selectAll();
    expect(view().probe().chosen.length).toBe(steps().length);
    expect(view().clear()).toBe(true);
    expect(view().probe().chosen).toEqual([]);
  });
});

describe('cut, copy, paste, duplicate, delete: one step of undo each', () => {
  it('copy then paste puts the run after the chosen steps, chosen', () => {
    const { steps, store } = make();
    view().choose(['s1', 's2']);
    expect(ui.interact.command('copy', 'arp-steps')).toBe(true);
    expect(ui.interact.latest().kind).toBe('arp-steps');
    view().choose(['s3']);
    expect(ui.interact.command('paste', 'arp-steps')).toBe(true);
    expect(steps()).toEqual([0, 4, 7, 12, 4, 7, 7, 4]);
    expect(view().probe().chosen).toEqual(['s4', 's5']);
    store.undo();
    expect(steps()).toEqual([0, 4, 7, 12, 7, 4]);
  });
  it('cut takes the run out and undo puts it back', () => {
    const { steps, store } = make();
    view().choose(['s0', 's1']);
    expect(ui.interact.command('cut', 'arp-steps')).toBe(true);
    expect(steps()).toEqual([7, 12, 7, 4]);
    store.undo();
    expect(steps()).toEqual([0, 4, 7, 12, 7, 4]);
  });
  it('Delete takes the run out; every step chosen is not taken out, as an arpeggio keeps one step', () => {
    const { steps } = make();
    view().choose(['s5']);
    expect(ui.interact.command('remove', 'arp-steps')).toBe(true);
    expect(steps()).toEqual([0, 4, 7, 12, 7]);
    view().selectAll();
    expect(view().can('remove')).toBe(false);
    expect(ui.interact.command('remove', 'arp-steps')).toBe(false);
    expect(steps().length).toBe(5);
  });
  it('Duplicate puts a copy straight after the run', () => {
    const { steps, store } = make();
    view().choose(['s2', 's3']);
    expect(ui.interact.command('duplicate', 'arp-steps')).toBe(true);
    expect(steps()).toEqual([0, 4, 7, 12, 7, 12, 7, 4]);
    store.undo();
    expect(steps()).toEqual([0, 4, 7, 12, 7, 4]);
  });
  it('a run copied in one arpeggio pastes into another, at its end when nothing is chosen', () => {
    const { steps, store } = make();
    view().choose(['s2', 's3']);
    ui.interact.command('copy', 'arp-steps');
    store.set({ arpeggio: 2 });
    expect(view().probe().chosen).toEqual([]);
    expect(ui.interact.command('paste', 'arp-steps')).toBe(true);
    expect(steps(2)).toEqual([0, 3, 7, 12]);
  });
  it('takes only arpeggio steps', () => {
    const { steps } = make();
    ui.interact.put('effect-frames', { frames: [{ volume: 1 }] });
    expect(view().paste(ui.interact.latest())).toBe(false);
    expect(steps().length).toBe(6);
  });
});

describe('by keys', () => {
  it('Shift+Right and Shift+Left widen the run from the step last pressed', () => {
    const { el } = make();
    const grid = el.querySelector('.arp-grid');
    const key = (k) => grid.dispatchEvent({ type: 'keydown', bubbles: true, target: grid, key: k, shiftKey: true, preventDefault() {} });
    press(cellOf(el, 2, 0), { ctrlKey: true });
    key('ArrowRight');
    key('ArrowRight');
    expect(view().probe().chosen).toEqual(['s2', 's3', 's4']);
    key('ArrowLeft');
    expect(view().probe().chosen).toEqual(['s2', 's3']);
  });
});
