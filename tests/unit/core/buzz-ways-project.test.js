// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-032, SND-033, EXP-008. The project file and the ways a song sound
// holds (docs/specs/one-shot-buzz-spec.md 5.7 and 8.2): a song holding one
// is written in layout 11, which an app reading up to layout 10 refuses as
// newer; every other song is written in the layout it was before; a
// layout 10 file's restartEvery other than true or false is read as false,
// and refused from layout 11.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/core/project.js');
const core = App.core;

const LITE = { volume: 'DCBA9|8' };
function songWith(sound, part) {
  const s = core.createSong({ rows: 16, target: { machine: 'ZX128' } });
  s.partSounds = { [part || 'tune']: { id: 'mine', name: 'Mine', sound } };
  const check = core.validateSong(s);
  if (!check.ok) throw new Error('not a song: ' + check.errors[0]);
  return s;
}
const layout = (s) => JSON.parse(core.writeProject(s).text).version;

describe('layout 11: a song holding one of the new ways', () => {
  it('each way, in a part\'s sound, its Lite version or a range, writes layout 11 and opens unchanged', () => {
    const ways = [
      { volume: 'F', buzz: { shape: 9, seconds: 0.3 }, lite: LITE },
      { volume: 'F', buzz: { shape: 13, seconds: 0.3, strikeAgain: false }, lite: LITE },
      { volume: 'F', buzz: { shape: 8, ratio: 2.2, free: true }, lite: LITE },
      { volume: 'F', buzz: { shape: 8, restarts: [{ at: 3 }] }, lite: LITE },
      { volume: 'F', buzz: { shape: 8, tone: true, toneOff: { frames: [0, 1] } }, lite: LITE },
      { volume: 'F8|0', levelOnly: { all: true } },
      { volume: 'F', buzz: { shape: 8 }, lite: { volume: 'F8|0', levelOnly: { frames: [0] } } },
      { volume: 'F', ranges: [{ from: 60, sound: { volume: 'F8|0', levelOnly: { all: true } } }] }
    ];
    ways.forEach((w, i) => {
      const s = songWith(w);
      expect(layout(s), 'way ' + i).toBe(11);
      const back = core.readProject(core.writeProject(s).text);
      expect(back.ok, 'way ' + i).toBe(true);
      expect(back.song.partSounds.tune.sound).toEqual(w);
    });
    expect(layout(songWith({ volume: 'F8|0', levelOnly: { all: true } }, 'counter')) >= 11).toBe(true);
  });
  it('a song with none of them is written as before: shapes 8, 10, 12, 13 and 14, restartEvery, seconds', () => {
    [8, 10, 12, 13, 14].forEach((shape) => expect(layout(songWith({ volume: 'F', buzz: { shape }, lite: LITE })), 'shape ' + shape).toBe(3));
    expect(layout(songWith({ volume: 'F', buzz: { shape: 8, restartEvery: true }, lite: LITE }))).toBe(3);
    expect(layout(songWith({ volume: 'F', buzz: { shape: 13, seconds: 2 }, lite: LITE }))).toBe(3);
    // 13 since a part note holds cells (UIX-026, 16 December 2026); it was 12.
    // 14 since a tracker cell may name a song sound (18 December 2026); it was 13.
    expect(core.PROJECT_VERSION).toBe(14);
  });
  it('a layout 11 file is refused by an app that reads up to layout 10 (the version check), and newer than 14 here (15; 14 until layout 14, 18 December 2026; 13 until layout 13)', () => {
    const file = JSON.parse(core.writeProject(songWith({ volume: 'F', buzz: { shape: 9, seconds: 0.3 }, lite: LITE })).text);
    file.version = 15;
    const r = core.readProject(JSON.stringify(file));
    expect(r.ok).toBe(false);
    expect(r.version).toBe(15);
  });
  it('restartEvery other than true or false: read as false from a layout 10 file, refused from layout 11', () => {
    const s = songWith({ volume: 'F', buzz: { shape: 8 }, lite: LITE });
    const file = JSON.parse(core.writeProject(s).text);
    file.song.partSounds.tune.sound.buzz.restartEvery = 1;
    file.version = 10;
    const old = core.readProject(JSON.stringify(file));
    expect(old.ok).toBe(true);
    expect(old.song.partSounds.tune.sound.buzz.restartEvery).toBe(false);
    file.version = 11;
    expect(core.readProject(JSON.stringify(file)).ok).toBe(false);
  });
});
