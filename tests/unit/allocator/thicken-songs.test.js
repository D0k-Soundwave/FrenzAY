// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-019, VCH-010. Thicken when there is room, measured on the demo
// song and the thirteen example songs (songs.md): each melodic part marked in
// turn, every block planned. The layer only ever adds (a channel that sounds
// without it sounds the same, and the noise and the buzz are untouched), and
// how much of each part gets its layer is printed as a NOTE line.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/ui/simple-model.js');
load('src/ui/roll-model.js');
load('src/ui/write-tools-model.js');
load('src/ui/drum-model.js');
load('src/ui/chord-model.js');
load('src/presets/part-sounds.js');
load('src/presets/sound-library.js');
load('src/ui/sounds-model.js');
load('src/presets/beats.js');
load('src/presets/chord-sets.js');
load('src/presets/styles.js');
load('src/presets/songs.js');
const App = load('src/ui/start-model.js');
const core = App.core;
const all = [App.presets.songs.demo].concat(App.presets.songs.examples);

const ENV = 0x10;
const toneOn = (r, c) => (r[7] & (1 << c)) === 0;
const noiseOn = (r, c) => (r[7] & (8 << c)) === 0;
const sounding = (r, c) => (r[8 + c] & ENV) !== 0 || (r[8 + c] > 0 && (toneOn(r, c) || noiseOn(r, c)));
const period = (r, c) => r[2 * c] | (r[2 * c + 1] << 8);

function mark(song, part) {
  const own = core.partSoundOf(song, part);
  const v = song.partSounds && typeof song.partSounds[part] === 'object' ? song.partSounds[part] : { id: own.id, name: own.name, sound: own.sound };
  song.partSounds = Object.assign({}, song.partSounds, { [part]: Object.assign({}, v, { thicken: true }) });
}

describe('Thicken on the example songs (songs.md)', () => {
  it('each melodic part marked in turn: the layer only adds, and the share thickened is printed', () => {
    const lines = [];
    let ms = 0;
    for (const def of all) {
      // Measured from the song with no part marked (the songs' own marks,
      // songs.md 18, are taken off), so each part is measured on its own.
      const base = App.ui.startModel.buildSong(def);
      for (const k of Object.keys(base.partSounds || {})) if (base.partSounds[k] && base.partSounds[k].thicken) delete base.partSounds[k].thicken;
      const out = [];
      for (const part of ['tune', 'chords', 'bass']) {
        const song = JSON.parse(JSON.stringify(base));
        mark(song, part);
        let notes = 0;
        let thick = 0;
        song.patterns.forEach((p, pi) => {
          if (!core.hasPartNotes(p)) return;
          const plain = App.allocator.plan(core.blockPlan(base, pi, base.speed));
          const t0 = Date.now();
          const r = App.allocator.plan(core.blockPlan(song, pi, song.speed));
          ms += Date.now() - t0;
          const tally = r.report.thicken[part];
          if (tally) { notes += tally.notes; thick += tally.thickened; }
          r.frames.forEach((b, f) => {
            const a = plain.frames[f];
            for (const reg of [6, 11, 12, 13]) expect(b[reg], `${def.id} ${part} block ${pi} register ${reg} at ${f}`).toBe(a[reg]);
            for (let c = 0; c < 3; c++) {
              if (!sounding(a, c)) continue;
              expect(b[8 + c], `${def.id} ${part} block ${pi} level ${c} at ${f}`).toBe(a[8 + c]);
              if (toneOn(a, c)) expect(period(b, c)).toBe(period(a, c));
            }
          });
        });
        out.push(`${part} ${thick}/${notes}`);
      }
      lines.push(`${def.id}: ${out.join(', ')}`);
    }
    console.log('NOTE: Thicken, notes given their layer when the part is marked (thickened/notes):');
    for (const l of lines) console.log('NOTE:   ' + l);
    console.log(`NOTE: Thicken, planner time with one part marked, all songs and blocks: ${ms} ms`);
    expect(lines.length).toBe(14);
  });
});
