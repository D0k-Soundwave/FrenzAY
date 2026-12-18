// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: OPT-003, ENG-004. Loudness balancing and automatic stereo
// (docs/08-sound-optimisation.md, "Import optimisation").
//
// Loudness: each part is rendered alone by our own engine and measured as
// RMS over the frames it sounds; the parts are moved by whole chip levels
// towards their middle, a level being 3 dB [P: src/core/volume.js]; no
// note is taken below level 4 by it; the whole song's peak is checked for
// overload. Stereo: the Bass in the centre, the Tune and the Chords at the
// sides, with the spreads D0k chose (15 November 2026): ACB (A left, C
// centre, B right) or ABC (B centre).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/allocator/planner.js');
load('src/presets/part-sounds.js');
load('src/engine/render.js');
load('src/optimise/index.js');
const App = load('src/optimise/balance.js');
const core = App.core;
const O = App.optimise;
const copy = (v) => JSON.parse(JSON.stringify(v));

function partsSong(o) {
  const opts = o || {};
  const song = core.createSong({ target: { machine: 'ZX128', stereo: opts.stereo || 'ACB' }, rows: 32 });
  const loud = (l) => (l === 15 || l === undefined ? {} : { loudness: l });
  song.patterns[0].parts = {
    tune: [0, 8, 16, 24].map((row, i) => Object.assign({ row, length: 8, note: 64 + 2 * i }, loud(opts.tune))),
    chords: [0, 16].map((row) => Object.assign({ row, length: 16, note: 55 }, loud(opts.chords))),
    bass: [0, 8, 16, 24].map((row) => Object.assign({ row, length: 8, note: 36 }, loud(opts.bass)))
  };
  return song;
}
const byPart = (m) => Object.fromEntries(m.parts.map((p) => [p.part, p]));
const spread = (m, names) => {
  const dbs = m.parts.filter((p) => names.includes(p.part)).map((p) => p.db);
  return Math.max(...dbs) - Math.min(...dbs);
};

describe('how loud each part is', () => {
  it('each part alone, measured over the frames it sounds; a quieter written part measures quieter', () => {
    const m = O.partLoudness(partsSong({ tune: 6 }));
    const p = byPart(m);
    expect(Object.keys(p).sort()).toEqual(['bass', 'chords', 'tune']);
    for (const x of m.parts) expect(x.frames > 0 && Number.isFinite(x.db) && x.db < 0, x.part).toBe(true);
    const full = byPart(O.partLoudness(partsSong()));
    // Loudness 6 scales each level l of the sound to round(l x 6 / 15): 15
    // to 6 and 10 to 4, so 6 to 9 levels down, 18 to 27 dB [C: 3 dB a level].
    const fell = full.tune.db - p.tune.db;
    console.log('NOTE: the Tune at loudness 6 of 15 measures ' + fell.toFixed(1) + ' dB quieter (18 to 27 expected)');
    expect(fell >= 18 - 1.5 && fell <= 27 + 1.5).toBe(true);
    expect(p.bass.db).toBeCloseTo(full.bass.db, 1);
  });

  it('a song of cells is measured channel by channel', () => {
    const song = core.createSong({ target: { machine: 'ZX128' }, rows: 16 });
    const ch = App.core.positionCells(song.patterns[0]);
    ch[0][0] = { note: 60, sample: 0, volume: 15 };
    ch[1][0] = { note: 64, sample: 0, volume: 9 };
    const p = byPart(O.partLoudness(song));
    expect(Object.keys(p).sort()).toEqual(['A', 'B']);
    expect(p.A.db - p.B.db).toBeGreaterThan(12);
  });

  it('the whole song is never over full scale: the engine\'s headroom holds with every channel at full level', () => {
    const m = O.partLoudness(partsSong());
    console.log('NOTE: three parts at full level peak at ' + m.peak.toFixed(3) + ' of full scale');
    expect(m.peak > 0 && m.peak <= 1).toBe(true);
    expect(O.fitLoudness(partsSong()).overload).toBe(false);
  });
});

describe('loudness balancing', () => {
  it('a part far quieter than the rest is brought up, a louder one down, in whole levels', () => {
    const song = partsSong({ tune: 5, chords: 15, bass: 15 });
    const fit = O.fitLoudness(song);
    const f = byPart(fit);
    expect(Number.isFinite(fit.target)).toBe(true);
    expect(f.tune.steps).toBeGreaterThan(0);
    for (const x of fit.parts) expect(Number.isInteger(x.steps), x.part).toBe(true);
    const after = O.applyLoudness(song, fit);
    expect(core.validateSong(after).errors).toEqual([]);
    const names = ['tune', 'chords', 'bass'];
    const before = spread(O.partLoudness(song), names);
    const now = spread(O.partLoudness(after), names);
    console.log('NOTE: the parts\' loudness spread from ' + before.toFixed(1) + ' dB to ' + now.toFixed(1) + ' dB');
    expect(now).toBeLessThan(before);
    // The song given is not changed.
    expect(song).toEqual(partsSong({ tune: 5, chords: 15, bass: 15 }));
  });

  it('a part within half a level of the middle is left as it is, and a balanced song is not moved again', () => {
    const song = O.applyLoudness(partsSong({ tune: 5 }), O.fitLoudness(partsSong({ tune: 5 })));
    const again = O.fitLoudness(song);
    for (const x of again.parts) {
      if (Math.abs(x.db - again.target) < 1.5) expect(x.steps, x.part).toBe(0);
      expect(Math.abs(x.steps) <= 1, x.part + ' ' + x.steps).toBe(true);
    }
  });

  it('no note is taken below level 4; a note already below it is left there', () => {
    const song = partsSong({ tune: 15, chords: 2, bass: 4 });
    const fit = { target: -60, parts: [{ part: 'tune', steps: -14 }, { part: 'chords', steps: -3 }, { part: 'bass', steps: -5 }] };
    const after = O.applyLoudness(song, fit);
    const ps = after.patterns[0].parts;
    ps.tune.forEach((n) => expect(n.loudness).toBe(4));
    ps.chords.forEach((n) => expect(n.loudness).toBe(2));
    ps.bass.forEach((n) => expect(n.loudness).toBe(4));
    // Raised, never past 15, and 15 is written as nothing.
    const up = O.applyLoudness(partsSong({ tune: 12 }), { target: 0, parts: [{ part: 'tune', steps: 5 }] });
    up.patterns[0].parts.tune.forEach((n) => expect(n.loudness).toBe(undefined));
  });

  it('the drums and the channels of a song of cells are measured and left as written', () => {
    const song = partsSong();
    song.patterns[0].parts.drums = [{ row: 0, drum: 'kick' }, { row: 8, drum: 'snare' }];
    const fit = O.fitLoudness(song);
    const d = byPart(fit).drums;
    expect(d && d.steps).toBe(0);
    expect(O.applyLoudness(song, fit).patterns[0].parts.drums).toEqual(song.patterns[0].parts.drums);
  });
});

describe('automatic stereo', () => {
  it('a song of parts: the planner keeps the Bass on C, so the spread is ACB, the Bass in the centre', () => {
    for (const stereo of ['ABC', 'ACB']) {
      const song = partsSong({ stereo });
      const fit = O.fitStereo(song);
      expect(fit).toEqual({ stereo: 'ACB', swap: null, bass: 2 });
      const after = O.applyStereo(song, fit);
      expect(after.target.stereo).toBe('ACB');
      expect(after.patterns).toEqual(song.patterns);
    }
  });

  it('a song of parts with no Bass keeps its spread, and its cells (a tempo change on A) never move', () => {
    const song = partsSong({ stereo: 'ABC' });
    delete song.patterns[0].parts.bass;
    song.patterns[0].channels['1A'][4] = { effects: [{ type: 'speed', frames: 5 }] };
    const fit = O.fitStereo(song);
    expect(fit).toEqual({ stereo: 'ABC', swap: null, bass: null });
    expect(O.applyStereo(song, fit).patterns).toEqual(song.patterns);
  });

  it('a song of cells with the Bass on B is given ABC; on C, ACB; nothing in the song moves', () => {
    for (const [bass, stereo] of [[1, 'ABC'], [2, 'ACB']]) {
      const song = core.createSong({ target: { machine: 'ZX128', stereo: bass === 1 ? 'ACB' : 'ABC' }, rows: 16 });
      const ch = App.core.positionCells(song.patterns[0]);
      [0, 1, 2].forEach((c) => { ch[c][0] = { note: c === bass ? 33 : 60 + 4 * c, sample: 0 }; ch[c][8] = { note: c === bass ? 36 : 62 + 4 * c, sample: 0 }; });
      const fit = O.fitStereo(song);
      expect(fit).toEqual({ stereo, swap: null, bass });
      const after = O.applyStereo(song, fit);
      expect(after.target.stereo).toBe(stereo);
      expect(after.patterns).toEqual(song.patterns);
    }
  });

  it('a song of cells with the Bass on A: A and the centre channel trade places in every block, and it sounds the same in mono', () => {
    const song = core.createSong({ target: { machine: 'ZX128', stereo: 'ACB' }, rows: 16 });
    core.addSubsong(song, { title: 'two', rows: 16 });
    for (const pat of [song.patterns[0], song.subsongs[0].patterns[0]]) {
      const ch = App.core.positionCells(pat);
      ch[0][0] = { note: 31, sample: 0, envelope: { shape: 10, period: 40 } };
      ch[1][0] = { note: 67, sample: 0 };
      ch[2][0] = { note: 72, sample: 0, volume: 12 };
    }
    const fit = O.fitStereo(song);
    expect(fit).toEqual({ stereo: 'ACB', swap: [0, 2], bass: 0 });
    const after = O.applyStereo(song, fit);
    expect(after.patterns[0].channels['1C'][0]).toEqual(song.patterns[0].channels['1A'][0]);
    expect(after.patterns[0].channels['1A'][0]).toEqual(song.patterns[0].channels['1C'][0]);
    expect(after.subsongs[0].patterns[0].channels['1C'][0]).toEqual(song.subsongs[0].patterns[0].channels['1A'][0]);
    expect(core.validateSong(after).errors).toEqual([]);
    const mono = (s) => { const m = copy(s); m.target.stereo = 'MONO'; return O.render(m).left; };
    const a = mono(song);
    const b = mono(after);
    let most = 0;
    for (let i = 0; i < a.length; i++) most = Math.max(most, Math.abs(a[i] - b[i]));
    expect(most < 1e-6, String(most)).toBe(true);
  });

  it('a mono song stays mono', () => {
    const song = partsSong({ stereo: 'MONO' });
    expect(O.fitStereo(song)).toEqual({ stereo: 'MONO', swap: null, bass: 2 });
    expect(O.applyStereo(song, O.fitStereo(song))).toEqual(song);
  });
});

// ---- the measuring in render threads (src/engine/threads.js) ----
// The measuring is the same text in the page and in a thread, and gives the
// figures today's route gave (each part rendered whole, then measured).
describe('measuring in render threads', () => {
  const { threadAlone } = require('../../helpers/fake-threads.js');
  const engine = App.engine;

  // Runs the steps, answering each ask for threads by running its work's
  // text alone, as a thread does. -> { value, asks }
  async function inThreads(steps) {
    let send;
    let asks = 0;
    for (;;) {
      const r = steps.next(send);
      send = undefined;
      if (r.done) return { value: r.value, asks };
      if (r.value && r.value.threads) {
        asks++;
        const job = threadAlone(engine.threadText(r.value.threads.work));
        send = [];
        for (const j of r.value.threads.jobs) send.push(await job(j));
      }
    }
  }

  // Today's route, kept here as the reference: each part alone and the whole
  // song, each rendered whole at 44,100 Hz, then measured.
  function measuredWhole(song) {
    const r = core.sequenceSong(song);
    const rate = core.rateOf(song);
    const s = core.stereoOf(song);
    const o = (stereo) => ({ clock: song.target.clock, rate, sampleRate: 44100, chipType: song.target.chipType, stereo: stereo || s.stereo, stereoWidth: s.stereoWidth, machine: song.target.machine });
    const levelOf = (f, c) => { const v = f[8 + c]; return v & 0x10 ? 15 : v & 15; };
    const parts = [];
    r.chips.forEach((frames, k) => {
      let who = frames.map((f, i) => [0, 1, 2].map((c) => {
        const lane = k === 0 ? r.lanes[i] : null;
        if (lane) return lane[c] ? lane[c].split('+') : [];
        return levelOf(f, c) > 0 ? [['A', 'B', 'C'][c]] : [];
      }));
      if (k > 0) who = who.map((chs) => chs.map((list) => list.map((x) => 'chip' + (k + 1) + '-' + x)));
      const names = [];
      who.forEach((chs) => chs.forEach((list) => list.forEach((n) => { if (!names.includes(n)) names.push(n); })));
      for (const name of names) {
        const sounding = [];
        const alone = frames.map((f, i) => {
          const g = Array.from(f);
          let any = false;
          for (let c = 0; c < 3; c++) { if (!who[i][c].includes(name)) g[8 + c] = 0; else if (levelOf(f, c) > 0) any = true; }
          sounding.push(any);
          return g;
        });
        const out = engine.renderOfflineChips([alone], o('MONO')).left;
        let sum = 0, count = 0, heard = 0;
        sounding.forEach((on, i) => {
          if (!on) return;
          heard++;
          const a = Math.round(i * 44100 / rate);
          const b = Math.min(out.length, Math.round((i + 1) * 44100 / rate));
          for (let x = a; x < b; x++) { sum += out[x] * out[x]; count++; }
        });
        const rms = count ? Math.sqrt(sum / count) : 0;
        parts.push({ part: name, db: rms > 0 ? 20 * Math.log(rms) / Math.LN10 : -Infinity, frames: heard });
      }
    });
    const whole = engine.renderOfflineChips(r.chips, o());
    let peak = 0;
    [whole.left, whole.right].forEach((side) => { for (let i = 0; i < side.length; i++) if (Math.abs(side[i]) > peak) peak = Math.abs(side[i]); });
    return { parts, peak };
  }

  function cellsSong() {
    const song = core.createSong({ target: { machine: 'ZX128' }, rows: 16 });
    const ch = App.core.positionCells(song.patterns[0]);
    ch[0][0] = { note: 60, sample: 0, volume: 15 };
    ch[1][4] = { note: 64, sample: 0, volume: 9 };
    ch[2][8] = { note: 40, sample: 0, volume: 12 };
    return song;
  }

  it('the page gives the figures today\'s route gave, exactly', () => {
    for (const song of [partsSong({ tune: 6 }), partsSong({ stereo: 'ABC', bass: 9 }), cellsSong()]) {
      expect(O.partLoudness(song)).toEqual(measuredWhole(song));
    }
  });

  it('every part and the whole song are asked for at once, and a thread gives the page\'s figures exactly', async () => {
    for (const song of [partsSong({ tune: 6 }), cellsSong()]) {
      const page = O.partLoudness(song);
      const threaded = await inThreads(O.partLoudnessSteps(song));
      expect(threaded.asks).toBe(1);
      expect(threaded.value).toEqual(page);
    }
  });

  it('the import balance is the same in threads as in the page', async () => {
    // Worked out from the register frames (D0k, 3 December 2026), it asks
    // no thread at all; where it falls back to the render it asks once.
    const song = partsSong({ tune: 5, bass: 12 });
    const threaded = await inThreads(O.balanceImportSteps(song));
    expect(threaded.asks).toBe(0);
    expect(threaded.value).toEqual(O.balanceImport(song));
    const taps = engine.FILTER_TAPS;
    delete engine.FILTER_TAPS;
    try {
      const fallback = await inThreads(O.balanceImportSteps(song));
      expect(fallback.asks).toBe(1);
      expect(fallback.value).toEqual(O.balanceImport(song));
    } finally {
      engine.FILTER_TAPS = taps;
    }
  });

  it('where no thread answers, the steps measure in the page, paced', () => {
    const song = partsSong();
    const steps = O.partLoudnessSteps(song);
    let r = steps.next();
    let yields = 0;
    let asked = false;
    while (!r.done) { if (r.value && r.value.threads) asked = true; yields++; r = steps.next(null); }
    expect(asked).toBe(true);
    expect(yields > 3).toBe(true);
    expect(r.value).toEqual(O.partLoudness(song));
  });
});
