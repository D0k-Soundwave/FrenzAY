// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-006, VCH-011, UIX-001, UIX-023. The sound effects designer drawn on a stand-in page (no layout, so
// sizes are for the browser specs): the list, the kinds, the three lanes with a value a frame, the panel, the
// room, Simple and Pro, a kind or Randomise changing the chosen effect as one step of undo that also plays, the
// switches, drawing a lane and typing a value, and the item menu's commands.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { createDocument } = require('../../helpers/mini-dom.js');
const { fixture } = require('../../helpers/golden-songs.js');
load('src/core/effects.js');
load('src/core/effect-design.js');
load('src/core/effect-kinds.js');
load('src/allocator/effect-room.js');
load('src/ui/songs-model.js');
const App = load('src/ui/sfx.js');
const ui = App.ui;
const doc = createDocument();
const click = (el) => el.dispatchEvent({ type: 'click', bubbles: true, target: el, button: 0 });

function make(view) {
  const song = fixture('tones');
  song.effects = [];
  const store = ui.createStore({ song, view: view || 'simple' });
  ui.setView(view || 'simple');
  const heard = [];
  const screen = ui.createSfxScreen(doc, store, { transport: { soundFrames: (f) => { heard.push(f); return Promise.resolve(true); } } });
  doc.body.appendChild(screen.element);
  screen.update(store.state, null);
  return { store, screen, heard, el: screen.element, effects: () => store.state.song.effects };
}
const q = (el, sel) => el.querySelector(sel);
const qa = (el, sel) => el.querySelectorAll(sel);
const kindButton = (el, k) => q(el, '.sfx-kind[data-kind="' + k + '"]');

describe('the screen with no effect', () => {
  it('shows the six kinds, an empty list with its note, and Hear it waiting for an effect', () => {
    const { el } = make('simple');
    expect(qa(el, '.sfx-kind').map((b) => b.textContent)).toEqual(['Jump', 'Coin', 'Shot', 'Explosion', 'Power-up', 'Hit']);
    expect(qa(el, '.sfx-item').length).toBe(0);
    expect(q(el, '.sfx-list-title').textContent).toBe('Sound effects 0');
    expect(q(el, '.sfx-list-note').textContent).toBe('Every song in this project can use these.');
    expect(q(el, '.sfx-hear').disabled).toBe(true);
    expect(qa(el, '.sfx-lane').length).toBe(0);
  });

  it('a kind makes the first effect and plays it; Add an effect adds a new one', () => {
    const { el, effects, heard } = make('simple');
    click(kindButton(el, 'jump'));
    expect(effects().map((e) => e.name)).toEqual(['Jump']);
    expect(heard.length).toBe(1);
    expect(heard[0].length).toBe(12);
    click(q(el, '.sfx-add'));
    expect(effects().length).toBe(2);
    expect(qa(el, '.sfx-item').length).toBe(2);
    expect(heard.length).toBe(2);
  });
});

describe('Simple', () => {
  function withShot() { const s = make('simple'); click(kindButton(s.el, 'shot')); return s; }

  it('lists each effect with its length, names the open one with its line, shows three lanes of values', () => {
    const { el } = withShot();
    expect(q(el, '.sfx-item-small').textContent).toBe('0.16 s');
    expect(q(el, '.sfx-name').textContent).toBe('Shot');
    expect(q(el, '.sfx-meta').textContent).toBe('0.16 s · a note with hiss');
    expect(qa(el, '.sfx-lane').map((l) => l.getAttribute('data-lane'))).toEqual(['loud', 'note', 'hiss']);
    expect(qa(el, '.sfx-label-name').map((x) => x.textContent)).toEqual(['Loudness', 'Pitch', 'Hiss']);
    expect(qa(el, '.sfx-track[data-lane="loud"] .sfx-cell').length).toBe(8);
    expect(q(el, '.sfx-status').textContent).toMatch(/^Drag across a lane to draw it/);
    expect(q(el, '.sfx-panel-title').textContent).toBe('Shape it');
    expect(q(el, '.sfx-mutate').textContent).toBe('Change a little');
  });

  it('puts words on the sliders, hides the channel buttons, shows Where it can play', () => {
    const { el } = withShot();
    const row = (k) => q(el, '.sfx-row[data-setting="' + k + '"] .sfx-row-value').textContent;
    expect(row('length')).toBe('0.16 s');
    expect(row('slide')).toBe('down 24 notes');
    expect(row('loud')).toBe('15, fades to 0');
    expect(q(el, '.sfx-channels').hidden).toBe(true);
    expect(q(el, '.sfx-room-title').textContent).toBe('Where it can play');
  });

  it('a lane value shows only in Type, as a number, a note name and a number', () => {
    const { el } = withShot();
    expect(qa(el, '.sfx-val').length).toBe(0);
    click(q(el, '.sfx-type'));
    expect(qa(el, '.sfx-val').length).toBe(24);
    expect(q(el, '.sfx-val[data-lane="loud"]').textContent).toBe('15');
    expect(q(el, '.sfx-val[data-lane="note"]').textContent).toMatch(/^[A-G]#?\d$/);
    click(q(el, '.sfx-draw'));
    expect(qa(el, '.sfx-val').length).toBe(0);
  });
});

describe('Pro', () => {
  function withShot() { const s = make('pro'); click(kindButton(s.el, 'shot')); return s; }

  it('uses the app\'s words: Volume, Tone, Noise, Effect settings, Mutate, frames in the line, hex in the cells', () => {
    const { el } = withShot();
    expect(qa(el, '.sfx-label-name').map((x) => x.textContent)).toEqual(['Volume', 'Tone', 'Noise']);
    expect(q(el, '.sfx-panel-title').textContent).toBe('Effect settings');
    expect(q(el, '.sfx-mutate').textContent).toBe('Mutate');
    expect(q(el, '.sfx-meta').textContent).toBe('8 frames · 0.16 s · tone and noise');
    expect(q(el, '.sfx-item-number').textContent).toBe('00');
    expect(q(el, '.sfx-item-small').textContent).toBe('8 fr');
    expect(qa(el, '.sfx-index').map((x) => x.textContent).join(' ')).toBe('00 01 02 03 04 05 06 07');
    expect(q(el, '.sfx-channels').hidden).toBe(false);
    expect(q(el, '.sfx-row[data-setting="loud"] .sfx-row-value').textContent).toBe('F to 0');
    expect(q(el, '.sfx-row[data-setting="hiss"] .sfx-row-value').textContent).toBe('02 to 0A');
    expect(q(el, '.sfx-row[data-setting="wobble"]') !== null).toBe(true);
    expect(q(el, '.sfx-status').textContent).toMatch(/^Type a value in a cell/);
  });

  it('Hear it plays on the channel chosen beside it', () => {
    const { el, heard } = withShot();
    click(qa(el, '.sfx-channel')[2]);
    heard.length = 0;
    click(q(el, '.sfx-hear'));
    expect(heard.length).toBe(1);
    expect(heard[0][0][4]).toBeGreaterThan(0);
    expect(heard[0][0][10] > 0).toBe(true);
    expect(heard[0][0][9]).toBe(0);
  });
});

describe('changes are steps of undo that play', () => {
  it('Randomise, Change a little and a kind each make one step, and undo brings the last back exactly', () => {
    const { el, store, effects, heard } = make('simple');
    click(kindButton(el, 'coin'));
    const before = JSON.stringify(effects()[0].frames);
    click(q(el, '.sfx-randomise'));
    const random = JSON.stringify(effects()[0].frames);
    expect(random).not.toBe(before);
    click(q(el, '.sfx-mutate'));
    const near = JSON.stringify(effects()[0].frames);
    expect(near).not.toBe(random);
    expect(heard.length).toBe(3);
    store.undo();
    expect(JSON.stringify(effects()[0].frames)).toBe(random);
    store.undo();
    expect(JSON.stringify(effects()[0].frames)).toBe(before);
  });

  it('Note and Hiss switch, and the last one on stays on', () => {
    const { el, effects } = make('simple');
    click(kindButton(el, 'jump'));
    const note = q(el, '.sfx-switch[data-switch="tone"]'), hiss = q(el, '.sfx-switch[data-switch="hiss"]');
    expect(note.getAttribute('aria-pressed')).toBe('true');
    expect(hiss.getAttribute('aria-pressed')).toBe('false');
    click(note);
    expect(effects()[0].shape.tone).toBe(true);
    click(hiss);
    expect(q(el, '.sfx-switch[data-switch="hiss"]').getAttribute('aria-pressed')).toBe('true');
    click(q(el, '.sfx-switch[data-switch="tone"]'));
    expect(effects()[0].frames.every((f) => f.tone === undefined)).toBe(true);
    click(q(el, '.sfx-switch[data-switch="hiss"]'));
    expect(effects()[0].frames.every((f) => f.noise !== undefined)).toBe(true);
  });

  it('a slider changed makes one step and the line under it follows', () => {
    const { el, effects } = make('simple');
    click(kindButton(el, 'jump'));
    const range = q(el, '.sfx-row[data-setting="length"] input');
    range.value = '25';
    range.dispatchEvent({ type: 'change', bubbles: true, target: range });
    expect(effects()[0].frames.length).toBe(25);
    expect(q(el, '.sfx-row[data-setting="length"] .sfx-row-value').textContent).toBe('0.5 s');
  });
});

describe('the list', () => {
  it('opens the one clicked, renames, takes out and moves with the Edit commands', () => {
    const { el, store, effects } = make('simple');
    click(kindButton(el, 'jump'));
    click(q(el, '.sfx-add'));
    click(q(el, '.sfx-add'));
    expect(qa(el, '.sfx-item').length).toBe(3);
    click(qa(el, '.sfx-item')[0]);
    expect(q(el, '.sfx-name').textContent).toBe('Jump');
    expect(qa(el, '.sfx-item')[0].getAttribute('aria-current')).toBe('true');
    const list = ui.interact.view('sfx-list');
    list.duplicate();
    expect(effects().length).toBe(4);
    list.choose(['f1']);
    list.remove();
    expect(effects().length).toBe(3);
    list.choose(['f0']);
    list.nudge(1);
    expect(effects()[1].name).toBe('Jump');
    store.undo();
    expect(effects()[0].name).toBe('Jump');
  });

  it('Back puts the screen away', () => {
    const { el, store } = make('simple');
    store.set({ sfxScreen: true });
    click(q(el, '.sfx-back'));
    expect(store.state.sfxScreen).toBe(false);
  });
});

describe('drawing and typing', () => {
  it('a click on the loudness lane sets that frame; with sizes zero the frame is the first, and the step plays', () => {
    const { el, effects, heard } = make('simple');
    click(kindButton(el, 'jump'));
    heard.length = 0;
    const track = q(el, '.sfx-track[data-lane="loud"]');
    track.dispatchEvent({ type: 'pointerdown', bubbles: true, target: track, button: 0, clientX: 0, clientY: 0, pointerType: 'mouse' });
    doc.listeners.pointerup.forEach((f) => f({ type: 'pointerup', target: track }));
    expect(effects()[0].frames[0].volume).toBe(0);
    expect(effects()[0].shape === undefined).toBe(true);
    expect(heard.length).toBe(1);
  });

  it('a value typed in a cell is taken on Enter: Simple a number, a note name', () => {
    const { el, effects } = make('simple');
    click(kindButton(el, 'jump'));
    click(q(el, '.sfx-type'));
    click(q(el, '.sfx-val[data-lane="loud"][data-frame="2"]'));
    const input = q(el, '.sfx-val-input');
    input.value = '9';
    input.dispatchEvent({ type: 'keydown', key: 'Enter', bubbles: true, target: input, preventDefault() {}, stopPropagation() {} });
    expect(effects()[0].frames[2].volume).toBe(9);
    click(q(el, '.sfx-val[data-lane="note"][data-frame="3"]'));
    const note = q(el, '.sfx-val-input');
    note.value = 'C5';
    note.dispatchEvent({ type: 'keydown', key: 'Enter', bubbles: true, target: note, preventDefault() {}, stopPropagation() {} });
    expect(Math.round(ui.sfxModel.noteOfPeriod(effects()[0].frames[3].tone, 1773400))).toBe(72);
  });

  it('a press and release on a value in Type leaves its button in place, so the click that follows opens the box', () => {
    const { el } = make('simple');
    click(kindButton(el, 'jump'));
    click(q(el, '.sfx-type'));
    const btn = q(el, '.sfx-val[data-lane="loud"][data-frame="2"]');
    btn.dispatchEvent({ type: 'pointerdown', bubbles: true, target: btn, button: 0, clientX: 0, clientY: 0, pointerType: 'mouse' });
    doc.listeners.pointerup.forEach((f) => f({ type: 'pointerup', target: btn }));
    expect(q(el, '.sfx-val[data-lane="loud"][data-frame="2"]') === btn).toBe(true);
    click(btn);
    expect(q(el, '.sfx-val-input') !== null).toBe(true);
  });

  it('in Pro a value is typed in hex', () => {
    const { el, effects } = make('pro');
    click(kindButton(el, 'jump'));
    click(q(el, '.sfx-type'));
    click(q(el, '.sfx-val[data-lane="loud"][data-frame="1"]'));
    const input = q(el, '.sfx-val-input');
    input.value = 'C';
    input.dispatchEvent({ type: 'keydown', key: 'Enter', bubbles: true, target: input, preventDefault() {}, stopPropagation() {} });
    expect(effects()[0].frames[1].volume).toBe(12);
    click(q(el, '.sfx-val[data-lane="note"][data-frame="1"]'));
    const tone = q(el, '.sfx-val-input');
    tone.value = '1F4';
    tone.dispatchEvent({ type: 'keydown', key: 'Enter', bubbles: true, target: tone, preventDefault() {}, stopPropagation() {} });
    expect(effects()[0].frames[1].tone).toBe(500);
  });
});

describe('the phone held sideways (board phone-48)', () => {
  it('Randomise and Change a little are one button each, in the column on the right on the phone and in the panel elsewhere', () => {
    const app = doc.createElement('div');
    app.setAttribute('data-layout', 'phone');
    doc.body.appendChild(app);
    const song = fixture('tones');
    song.effects = [];
    const store = ui.createStore({ song, view: 'simple' });
    ui.setView('simple');
    const screen = ui.createSfxScreen(doc, store, { transport: { soundFrames: () => Promise.resolve(true) } });
    app.appendChild(screen.element);
    screen.update(store.state, null);
    const el = screen.element;
    click(kindButton(el, 'jump'));
    expect(qa(el, '.sfx-randomise').length).toBe(1);
    expect(qa(el, '.sfx-mutate').length).toBe(1);
    expect(q(el, '.sfx-ph-col .sfx-randomise.sfx-ph-randomise') !== null).toBe(true);
    expect(q(el, '.sfx-ph-col .sfx-mutate.sfx-ph-mutate') !== null).toBe(true);
    const before = JSON.stringify(store.state.song.effects);
    click(q(el, '.sfx-randomise'));
    expect(JSON.stringify(store.state.song.effects)).not.toBe(before);
    app.setAttribute('data-layout', 'desktop');
    screen.update(store.state, null);
    expect(q(el, '.sfx-panel .sfx-randomise') !== null).toBe(true);
    expect(q(el, '.sfx-panel .sfx-mutate') !== null).toBe(true);
    expect(qa(el, '.sfx-randomise').length).toBe(1);
  });
});

describe('moving in the list', () => {
  it('Alt+Up then Alt+Down moves the same effect up and back: the focus goes with it', () => {
    const { el, effects } = make('simple');
    ['jump', 'coin', 'shot'].forEach((k) => { click(q(el, '.sfx-add')); click(kindButton(el, k)); });
    const names = () => effects().map((e) => e.name);
    const start = names();
    const second = q(el, '[data-ia-item="f1"]');
    click(second);
    q(el, '[data-ia-item="f1"]').focus();
    const alt = (key) => doc.activeElement.dispatchEvent({ type: 'keydown', key, altKey: true, bubbles: true, target: doc.activeElement, preventDefault() {}, stopPropagation() {} });
    alt('ArrowUp');
    expect(names()).toEqual([start[1], start[0], start[2]]);
    alt('ArrowDown');
    expect(names()).toEqual(start);
  });

  it('F2 on an effect renames it and goes no further, so the Pro stage key F2 does not take the screen away', () => {
    const { el } = make('pro');
    click(kindButton(el, 'jump'));
    const r = q(el, '[data-ia-item="f0"]');
    let stopped = false;
    r.dispatchEvent({ type: 'keydown', key: 'F2', bubbles: true, target: r, preventDefault() {}, stopPropagation() { stopped = true; } });
    expect(stopped).toBe(true);
    expect(q(el, '.sfx-rename') !== null).toBe(true);
  });
});

describe('a run of frames in the lanes: choose, cut, copy, paste, duplicate, delete (EDT-026)', () => {
  const lanes = () => ui.interact.view('sfx-lanes');
  const chosenFrames = (el) => [...new Set(qa(el, '.sfx-cell.ia-chosen').map((c) => Number(c.getAttribute('data-frame'))))];
  const ready = () => {
    const r = make('simple');
    click(kindButton(r.el, 'jump'));
    r.effects()[0].frames.forEach((f, i) => { f.volume = i % 16; });
    r.vols = () => r.effects()[0].frames.map((f) => f.volume);
    return r;
  };
  it('the lanes are a view of the shared layer with every Edit rule and an item menu', () => {
    ready();
    const caps = ui.interact.caps('sfx-lanes');
    for (const c of ['selectAll', 'copy', 'cut', 'paste', 'duplicate', 'remove', 'clear', 'menu']) expect(caps, c).toContain(c);
  });
  it('a box of frames is chosen in every lane, and the chosen frames show', () => {
    const { el } = ready();
    lanes().choose(['r3', 'r1']);
    expect(lanes().probe().chosen).toEqual(['r1', 'r2', 'r3']);
    expect(chosenFrames(el)).toEqual([1, 2, 3]);
    expect(qa(el, '.sfx-cell.ia-chosen').length).toBe(9);
    expect(lanes().clear()).toBe(true);
    expect(chosenFrames(el)).toEqual([]);
    expect(lanes().clear()).toBe(false);
  });
  it('Choose all takes every frame of the effect open', () => {
    const { effects } = ready();
    lanes().selectAll();
    expect(lanes().probe().chosen.length).toBe(effects()[0].frames.length);
  });
  it('Ctrl+press chooses the frame and draws nothing; a plain press lets the choice go and draws', () => {
    const { el, effects, store } = ready();
    const before = store.revision();
    const track = q(el, '.sfx-track[data-lane="loud"]');
    const vol0 = effects()[0].frames[0].volume;
    track.dispatchEvent({ type: 'pointerdown', bubbles: true, target: track, button: 0, clientX: 0, clientY: 0, pointerType: 'mouse', ctrlKey: true, preventDefault() {} });
    doc.listeners.pointerup.forEach((f) => f({ type: 'pointerup', target: track }));
    expect(lanes().probe().chosen).toEqual(['r0']);
    expect(effects()[0].frames[0].volume).toBe(vol0);
    expect(store.revision()).toBe(before);
    track.dispatchEvent({ type: 'pointerdown', bubbles: true, target: track, button: 0, clientX: 0, clientY: 0, pointerType: 'mouse' });
    doc.listeners.pointerup.forEach((f) => f({ type: 'pointerup', target: track }));
    expect(lanes().probe().chosen).toEqual([]);
  });
  it('a Ctrl+press on a frame gives the lanes the keyboard, so Ctrl+V after choosing in another effect pastes here, not into the list', () => {
    const { el } = ready();
    q(el, '.sfx-item').focus();
    const track = q(el, '.sfx-track[data-lane="loud"]');
    track.dispatchEvent({ type: 'pointerdown', bubbles: true, target: track, button: 0, clientX: 0, clientY: 0, pointerType: 'mouse', ctrlKey: true, preventDefault() {} });
    doc.listeners.pointerup.forEach((f) => f({ type: 'pointerup', target: track }));
    expect(doc.activeElement).toBe(q(el, '.sfx-lanes'));
  });
  it('copy then paste puts the run after the chosen frames as one step of undo, the pasted run chosen', () => {
    const { store, vols } = ready();
    const n = vols().length;
    lanes().choose(['r1', 'r2']);
    expect(ui.interact.command('copy', 'sfx-lanes')).toBe(true);
    expect(ui.interact.latest().kind).toBe('effect-frames');
    lanes().choose(['r4']);
    expect(ui.interact.command('paste', 'sfx-lanes')).toBe(true);
    expect(vols().slice(0, 8)).toEqual([0, 1, 2, 3, 4, 1, 2, 5]);
    expect(lanes().probe().chosen).toEqual(['r5', 'r6']);
    store.undo();
    expect(vols().length).toBe(n);
    expect(vols().slice(0, 6)).toEqual([0, 1, 2, 3, 4, 5]);
  });
  it('cut takes the run out as one step of undo and undo puts every frame back', () => {
    const { store, vols, effects } = ready();
    const was = JSON.stringify(effects()[0].frames);
    lanes().choose(['r0', 'r1', 'r2']);
    expect(ui.interact.command('cut', 'sfx-lanes')).toBe(true);
    expect(vols().slice(0, 2)).toEqual([3, 4]);
    expect(ui.interact.latest().data.frames.map((f) => f.volume)).toEqual([0, 1, 2]);
    store.undo();
    expect(JSON.stringify(effects()[0].frames)).toBe(was);
  });
  it('Delete takes the run out; every frame chosen is not taken out, as an effect keeps one frame', () => {
    const { vols } = ready();
    const n = vols().length;
    lanes().choose(['r2']);
    expect(ui.interact.command('remove', 'sfx-lanes')).toBe(true);
    expect(vols().length).toBe(n - 1);
    lanes().selectAll();
    expect(lanes().can('remove')).toBe(false);
    expect(lanes().can('cut')).toBe(false);
    expect(ui.interact.command('remove', 'sfx-lanes')).toBe(false);
    expect(vols().length).toBe(n - 1);
  });
  it('Duplicate puts a copy straight after the run, one step of undo', () => {
    const { store, vols } = ready();
    lanes().choose(['r0', 'r1']);
    expect(ui.interact.command('duplicate', 'sfx-lanes')).toBe(true);
    expect(vols().slice(0, 5)).toEqual([0, 1, 0, 1, 2]);
    expect(lanes().probe().chosen).toEqual(['r2', 'r3']);
    store.undo();
    expect(vols().slice(0, 3)).toEqual([0, 1, 2]);
  });
  it('a run copied from one effect pastes into another; with nothing chosen it goes after the cursor frame', () => {
    const { el, effects } = ready();
    lanes().choose(['r0', 'r1', 'r2']);
    ui.interact.command('copy', 'sfx-lanes');
    click(kindButton(el, 'coin'));
    click(q(el, '.sfx-add'));
    const n = effects()[1].frames.length;
    lanes().clear();
    expect(ui.interact.command('paste', 'sfx-lanes')).toBe(true);
    expect(effects()[1].frames.length).toBe(n + 3);
    expect(effects()[1].frames.slice(1, 4).map((f) => f.volume)).toEqual([0, 1, 2]);
  });
  it('takes only frames: a list of effects on the clipboard pastes nothing here', () => {
    const { vols } = ready();
    const n = vols().length;
    ui.interact.put('effects', { effects: [] });
    expect(lanes().paste(ui.interact.latest())).toBe(false);
    expect(vols().length).toBe(n);
  });
  it('Shift+Right and Shift+Left widen the run from the cursor frame', () => {
    const { el } = ready();
    const lanesEl = q(el, '.sfx-lanes');
    const key = (k, shift) => lanesEl.dispatchEvent({ type: 'keydown', bubbles: true, target: lanesEl, key: k, shiftKey: !!shift, preventDefault() { this.defaultPrevented = true; }, stopPropagation() {} });
    key('ArrowRight');
    key('ArrowRight', true);
    key('ArrowRight', true);
    expect(lanes().probe().chosen).toEqual(['r1', 'r2', 'r3']);
    key('ArrowLeft', true);
    expect(lanes().probe().chosen).toEqual(['r1', 'r2']);
  });
});

describe('the list as a view of the shared layer (several effects at once)', () => {
  function three() {
    const s = make('simple');
    ['jump', 'coin', 'shot'].forEach((k) => { click(q(s.el, '.sfx-add')); click(kindButton(s.el, k)); });
    s.store.clearHistory();
    return s;
  }
  const names = (s) => s.effects().map((e) => e.name);
  it('Delete takes out every effect chosen as one step of undo', () => {
    const s = three();
    const start = names(s);
    const list = ui.interact.view('sfx-list');
    list.choose(['f0', 'f2']);
    expect(list.remove()).toBe(true);
    expect(names(s)).toEqual([start[1]]);
    expect(s.store.history().undo).toBe(1);
    s.store.undo();
    expect(names(s)).toEqual(start);
  });
  it('Duplicate copies every effect chosen as one step of undo, each copy after its effect', () => {
    const s = three();
    const list = ui.interact.view('sfx-list');
    list.choose(['f0', 'f2']);
    expect(list.duplicate()).toBe(true);
    expect(s.effects().length).toBe(5);
    expect(s.store.history().undo).toBe(1);
    expect(list.probe().chosen).toEqual(['f1', 'f4']);
  });
  it('the arrows move every effect chosen one place, as one step, and the choice goes with them', () => {
    const s = three();
    const start = names(s);
    const list = ui.interact.view('sfx-list');
    list.choose(['f0', 'f1']);
    expect(list.nudge(1)).toBe(true);
    expect(names(s)).toEqual([start[2], start[0], start[1]]);
    expect(list.probe().chosen).toEqual(['f1', 'f2']);
    expect(list.nudge(1)).toBe(false);
    expect(s.store.history().undo).toBe(1);
  });
  it('the probe names each effect, so a move that only reorders the list shows', () => {
    const s = three();
    expect(ui.interact.view('sfx-list').probe().items.map((i) => i.p)).toEqual(names(s));
  });
  it('the probe step is one effect from top to top, the gap between them included', () => {
    const s = three();
    s.el.querySelectorAll('.sfx-list [data-ia-item]').forEach((r, i) => { r.getBoundingClientRect = () => ({ top: 10 + i * 42, bottom: 50 + i * 42, height: 40, left: 0, right: 0, width: 0 }); });
    expect(ui.interact.view('sfx-list').probe().step).toBe(42);
  });
  it('the lanes show where the keyboard is when they take it (interaction.md 1.13)', () => {
    const css = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', '..', '..', 'src', 'ui', 'sfx.css'), 'utf8');
    expect(/#app \.sfx-lanes:focus-visible\s*\{[^}]*outline:\s*2px solid/.test(css)).toBe(true);
  });
});

describe('a frame\'s menu starts with the lane actions (interaction.md section 2, the sound editors\' row)', () => {
  const lanes = () => ui.interact.view('sfx-lanes');
  const menuOf = () => {
    const open = ui.interact.openItemMenu;
    let given = null;
    ui.interact.openItemMenu = (anchor, o) => { given = o; return true; };
    try { lanes().openMenu(); } finally { ui.interact.openItemMenu = open; }
    return given;
  };
  it('Copy lane then Paste lane into another effect puts the loudness in place, one step of undo', () => {
    const r = make('simple');
    click(kindButton(r.el, 'jump'));
    r.effects()[0].frames.forEach((f, i) => { f.volume = i % 16; });
    lanes().choose(['r0']);
    let m = menuOf();
    expect(m.own.map((x) => x.key)).toEqual(['lane.copy', 'lane.paste']);
    m.own[0].run();
    expect(ui.interact.latest().kind).toBe('lane');
    const copied = r.effects()[0].frames.map((f) => f.volume);
    // a second effect, then its loudness replaced by the first's
    click(kindButton(r.el, 'coin'));
    const second = r.store.state.song.effects.length - 1;
    const was = JSON.stringify(r.effects()[second].frames);
    lanes().choose(['r0']);
    m = menuOf();
    expect(typeof m.own[1].run).toBe('function');
    const before = r.store.history().undo;
    m.own[1].run();
    const n = Math.min(copied.length, r.effects()[second].frames.length);
    expect(r.effects()[second].frames.slice(0, n).map((f) => f.volume)).toEqual(copied.slice(0, n));
    expect(r.store.history().undo).toBe(before + 1);
    r.store.undo();
    expect(JSON.stringify(r.effects()[second].frames)).toBe(was);
  });
});

describe('the list as the approved boards draw it (12 December 2026)', () => {
  it('the pointer hint over an effect: Click to choose, Ctrl+click to add, Alt+Up or Alt+Down to move, right click for more', () => {
    const r = make('simple');
    click(kindButton(r.el, 'jump'));
    const item = q(r.el, '.sfx-item');
    const ids = ui.interact.hintFor(item);
    expect(ids).toEqual(['sfx.list-hint']);
    expect(ui.t('sfx.list-hint')).toBe('Click to choose · Ctrl+click to add · Alt+Up or Alt+Down to move · right click for more');
  });
  it('never says Drag to move or Ctrl+drag to copy while the list cannot be dragged', () => {
    const r = make('simple');
    click(kindButton(r.el, 'jump'));
    const ids = ui.interact.hintFor(q(r.el, '.sfx-item'));
    expect(ids).not.toContain('hint.move');
    expect(ids).not.toContain('hint.copy');
  });
  it('the heading: Back and the title on one line, the Choose switch on a line of its own under them', () => {
    const { el } = make('simple');
    const head = q(el, '.sfx-side-head');
    expect(!!q(head, '.sfx-back')).toBe(true);
    expect(!!q(head, '.sfx-list-title')).toBe(true);
    expect(q(head, '.ia-choose')).toBe(null);
    const line = q(el, '.sfx-side-choose');
    expect(!!line).toBe(true);
    expect(!!q(line, '.ia-choose')).toBe(true);
    const kids = Array.from(line.parentNode.children);
    expect(kids.indexOf(line)).toBe(kids.indexOf(head) + 1);
  });
});

describe('a run of frames looks as the approved boards draw it: one outlined box over the run, in each lane', () => {
  const lanes = () => ui.interact.view('sfx-lanes');
  it('the first frame of the run and the last are marked, so the box has its ends; the marks follow the run', () => {
    const r = make('simple');
    click(kindButton(r.el, 'jump'));
    lanes().choose(['r5', 'r9']);
    const ends = (cls) => [...new Set(qa(r.el, '.sfx-cell.' + cls).map((c) => Number(c.getAttribute('data-frame'))))];
    expect(ends('ia-run-from')).toEqual([5]);
    expect(ends('ia-run-to')).toEqual([9]);
    expect(qa(r.el, '.sfx-cell.ia-run-from').length).toBe(3);
    lanes().choose(['r2']);
    expect(ends('ia-run-from')).toEqual([2]);
    expect(ends('ia-run-to')).toEqual([2]);
    lanes().clear();
    expect(ends('ia-run-from')).toEqual([]);
    expect(ends('ia-run-to')).toEqual([]);
  });
  it('a run drawn again (a change of the effect) keeps its ends', () => {
    const r = make('simple');
    click(kindButton(r.el, 'jump'));
    lanes().choose(['r1', 'r3']);
    r.screen.update(r.store.state, ['song']);
    expect([...new Set(qa(r.el, '.sfx-cell.ia-run-to').map((c) => Number(c.getAttribute('data-frame'))))]).toEqual([3]);
  });
});
