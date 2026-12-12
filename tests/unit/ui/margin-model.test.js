// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-013, LIC-006. The margin notes of the example songs (songs.md
// section 17): every example song and the demo have two or three notes,
// each note's words exist, and every link points at something real.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/ui/strings.js');
load('src/ui/strings-margin-en.js');
load('src/presets/part-sounds.js');
load('src/presets/sound-library.js');
load('src/presets/songs.js');
const App = load('src/ui/margin-model.js');
const ui = App.ui;
const model = ui.marginModel;
const all = [App.presets.songs.demo].concat(App.presets.songs.examples);

describe('the margin notes (songs.md 17)', () => {
  it('the demo and every example song have two or three notes', () => {
    for (const s of all) {
      const id = s === App.presets.songs.demo ? 'demo' : s.id;
      const n = model.noteIds(id).length;
      expect(n >= 2 && n <= 3).toBe(true);
    }
  });
  it('a song with no notes gets none', () => {
    expect(model.noteIds('no-such-song')).toEqual([]);
  });
  it('every note has its words, and every link has a target', () => {
    const bad = [];
    for (const id of Object.keys(model.COUNTS)) {
      for (const noteId of model.noteIds(id)) {
        if (!ui.hasString(noteId)) { bad.push(noteId + ': no words'); continue; }
        for (const seg of model.parse(ui.t(noteId))) {
          if (seg.link && !model.target(seg.link)) bad.push(noteId + ': ' + seg.link);
        }
      }
    }
    expect(bad).toEqual([]);
  });
  it('every sound a note links to is in the sound library', () => {
    const bad = [];
    for (const id of Object.keys(model.COUNTS)) {
      for (const noteId of model.noteIds(id)) {
        for (const seg of model.parse(ui.t(noteId))) {
          if (seg.link && seg.link.indexOf('sound:') === 0) {
            const sid = seg.link.slice(6);
            const found = App.presets.library && App.presets.library.sounds ? App.presets.library.sounds[sid] : null;
            if (!found) bad.push(sid);
          }
        }
      }
    }
    expect(bad).toEqual([]);
  });
  it('a sound link names its sound, so the strip can open the family that holds it when the stage shows another', () => {
    const tg = model.target('sound:clarinet');
    expect(tg.stage).toBe('sounds');
    expect(tg.sound).toBe('clarinet');
    expect(tg.find[0]).toBe('[data-sound="clarinet"]');
    expect('sound' in model.target('room')).toBe(false);
  });
  it('parse splits plain words from links', () => {
    expect(model.parse('Use [Saw](sound:a) now')).toEqual([{ text: 'Use ' }, { text: 'Saw', link: 'sound:a' }, { text: ' now' }]);
    expect(model.parse('plain')).toEqual([{ text: 'plain' }]);
  });
  it('the notes carry no stray bracket', () => {
    for (const id of Object.keys(model.COUNTS)) {
      for (const noteId of model.noteIds(id)) {
        const plain = model.parse(ui.t(noteId)).map((s) => s.text).join('');
        expect(/[[\]]/.test(plain)).toBe(false);
      }
    }
  });
});
