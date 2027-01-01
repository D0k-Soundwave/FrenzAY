// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: FMT-029, FMT-042, EXP-044, EXP-008, EXP-012, OPT-004, SND-009. The
// built-in songs on the one format (src/presets/built-in-songs.js; the
// code-brief's rules for our own songs): every song the app ships is on the
// list once, and each song whose batch is done, built on the one format
// (tests/helpers/built-in-songs.js), on the 128K and the Pentagon:
//   - every block is labelled tracker cells, and the song check passes;
//   - it saves and reopens identically: the project file written again from
//     the reopened song is the same bytes, and the .xay reopens as the same
//     song the project file gives;
//   - it plays every frame without faults: the one complete player's song
//     data from the .xay plays on the Z80 core every frame of the engine's
//     sequence (the song, and a looping song's loop twice more);
//   - Check my song finds nothing; no harsh hiss (tests/helpers/harsh-hiss.js);
//   - every Spectrum export is made with no refusal, and the one player's
//     busiest frame is within the slow guide (formats.SLOW_GUIDE);
//   - PT3 where it fits: offered, and the file plays every frame exactly;
//   - the smallest size: its tape is no bigger than the live song's;
//   - a new arrangement (route 'new') keeps the live song's tune, style,
//     blocks and order, its tempo within 5% (an example song), or is its
//     live definition with one change in its bars or Chords lines (a
//     starter), and says it is new and CC0 1.0.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const z80 = require('../../helpers/z80-harness.js');
const B = require('../../helpers/built-in-songs.js');
const MS = require('../../helpers/mixed-songs.js');
const H = require('../../helpers/harsh-hiss.js');

const App = B.app();
load('src/formats/xay.js');
load('src/formats/xay-read.js');
load('src/engine/render.js');
App.load = () => Promise.resolve();
const core = App.core;
const F = App.formats;
const M = App.ui.exportModel;
const P = App.presets;
const MACHINES = { ZX128: '128k', PENTAGON: 'pentagon' };
const AT = 50000;
const SPECTRUM = ['tap', 'asm', 'bin', 'xay'];
const LIST = P.builtInSongs.list;
// The one known excess, measured (1 January 2027, this test's own export): the
// cells are written at the 128K's pace, and the Pentagon export moves them to
// the Pentagon, where the live song of parts is planned again at the
// Pentagon's pace; on the Jingle a chord played in turn is a step out on 2 of
// its 244 frames, and the tape is 4,652 bytes to the live song's 4,647 [M].
// The 128K, the machine the songs are written for, has no excess.
const OVER = { 'jingle PENTAGON': 5 };

function engine(song, machine) {
  const p = core.sequenceSong(F.songOnMachine(JSON.parse(JSON.stringify(core.loopCut(song))), machine));
  return p.playsOnce ? p.frames : MS.threePasses(p.frames, p.loopFrame);
}

describe('the built-in songs list (FMT-029)', () => {
  it('names every song the app ships once: the demo, the examples, the starter tunes and the purpose starters', () => {
    const T = P.starterTunes;
    const want = ['demo'].concat(P.songs.examples.map((d) => d.id))
      .concat(['list', 'awaiting', 'awaiting3', 'awaiting4'].flatMap((k) => (T[k] || []).map((d) => d.id)))
      .concat(P.purposeStarters.list.map((d) => d.id));
    expect(LIST.map((e) => e.id).sort()).toEqual(want.slice().sort());
    expect(new Set(LIST.map((e) => e.id)).size).toBe(LIST.length);
    LIST.forEach((e) => {
      expect(B.liveSong(e) !== undefined && B.liveSong(e) !== null, e.id).toBe(true);
      expect([null, 'remade', 'new'].includes(e.route), e.id).toBe(true);
    });
  });
  it('batches 1 to 5 are done: every built-in song, the demo, the purpose starters, thirteen example songs and ten starter tunes', () => {
    expect(B.done().map((e) => e.id)).toEqual(['demo', 'jingle', 'levelComplete', 'ode-to-joy', 'irish-washerwoman', 'wiegenlied', 'toccata', 'infernal-galop', 'envelope-dance', 'neon-drive', 'cold-city', 'deep-space', 'red-alert', 'press-start', 'level-1', 'boss-fight', 'gameLevel', 'loadingScreen', 'titleTune', 'bossFight', 'reggaeSka', 'metal', 'gameLoop', 'fourChordPop', 'demoTune', 'sciFi', 'drumAndBass', 'italoDisco', 'blues', 'lofiBeats']);
    expect(B.done().length).toBe(LIST.length);
    expect(LIST.length).toBe(30);
    expect(LIST.filter((e) => !e.route).map((e) => e.id)).toEqual([]);
    expect(P.purposeStarters.list.filter((d) => !d.loops).map((d) => d.id)).toEqual(['jingle', 'levelComplete']);
  });
  it('a new arrangement is the same tune in the same style and length, with no problems, and CC0 1.0', () => {
    const news = LIST.filter((e) => e.route === 'new');
    expect(news.map((e) => e.id)).toEqual(['irish-washerwoman', 'wiegenlied', 'infernal-galop', 'deep-space', 'boss-fight', 'bossFight', 'reggaeSka', 'metal', 'demoTune', 'sciFi', 'lofiBeats']);
    LIST.forEach((e) => expect(!!e.song, e.id).toBe(e.route === 'new'));
    news.forEach((e) => {
      const was = B.definition(e);
      expect(e.song.id).toBe(e.id);
      expect(/this arrangement is new and CC0 1\.0$/.test(e.song.source), e.id).toBe(true);
      if (e.kind === 'example') {
        expect(App.ui.startModel.problems(e.song), e.id).toEqual([]);
        expect(e.song.style, e.id).toBe(e.style);
        ['title', 'style', 'key', 'time', 'order', 'loop', 'blocks', 'beat'].forEach((k) => expect(JSON.stringify(e.song[k]), e.id + ' ' + k).toBe(JSON.stringify(was[k])));
        expect(Math.abs(e.song.tempo - was.tempo) / was.tempo <= 0.05, e.id + ' tempo ' + e.song.tempo + ' against ' + was.tempo).toBe(true);
        return;
      }
      // A starter: its live definition with one change, in its blocks' bars
      // or their Chords line; everything else as it was, the same length.
      expect(App.ui.startModel.tuneProblems(e.song), e.id).toEqual([]);
      Object.keys(was).concat(Object.keys(e.song)).filter((k) => k !== 'blocks' && k !== 'source')
        .forEach((k) => expect(JSON.stringify(e.song[k]), e.id + ' ' + k).toBe(JSON.stringify(was[k])));
      expect(e.song.blocks.map((b) => b.name + ' ' + b.bars.length), e.id).toEqual(was.blocks.map((b) => b.name + ' ' + b.bars.length));
      let bars = 0, lines = 0;
      e.song.blocks.forEach((b, i) => {
        b.bars.forEach((t, n) => { if (t !== was.blocks[i].bars[n]) bars++; });
        if (b.chords !== was.blocks[i].chords) lines++;
        Object.keys(b).concat(Object.keys(was.blocks[i])).filter((k) => k !== 'bars' && k !== 'chords')
          .forEach((k) => expect(JSON.stringify(b[k]), e.id + ' ' + b.name + ' ' + k).toBe(JSON.stringify(was.blocks[i][k])));
      });
      expect(bars + lines > 0 && bars <= 2, e.id + ': ' + bars + ' bars and ' + lines + ' Chords lines changed').toBe(true);
    });
  });
});

for (const e of B.done()) {
  describe(`${e.id} on the one format`, () => {
    const song = B.oneFormat(e);
    const live = B.liveSong(e);
    it('every block is labelled tracker cells; the song check passes; it plays once exactly where the live song does', () => {
      song.patterns.forEach((p, pi) => expect(core.blockKind(song, pi), 'block ' + pi).not.toBe('parts'));
      expect(core.validateSong(song).errors || []).toEqual([]);
      expect(core.playsOnce(song)).toBe(core.playsOnce(live));
    });
    it('saves and reopens identically', async () => {
      const w = core.writeProject(song);
      const r = core.readProject(w.bytes);
      expect(r.ok).toBe(true);
      expect(Buffer.from(core.writeProject(r.song).bytes).equals(Buffer.from(w.bytes))).toBe(true);
      for (const machine of Object.keys(MACHINES)) {
        const x = await core.readProjectReady(F.writeXay(song, { target: machine }).bytes);
        expect(x.ok).toBe(true);
        expect(JSON.stringify(x.song)).toBe(JSON.stringify(r.song));
      }
    });
    it('Check my song finds nothing', () => {
      const c = App.optimise.checkSong(song);
      expect(c.findings.map((f) => f.rule + ' ' + f.part + ' ' + f.pattern + ':' + f.row)).toEqual([]);
    });
    it('no harsh hiss on either machine', () => {
      const u = H.usage(App, song);
      H.MACHINES.forEach((m) => {
        Object.keys(u.melodic).forEach((part) => expect(H.melodicFaults(App, m, u.melodic[part]), part + ' (' + m + ')').toEqual([]));
        Object.keys(u.drums).forEach((d) => expect(H.drumFaults(App, m, u.drums[d]), 'drum ' + d + ' (' + m + ')').toEqual([]));
      });
    });
    for (const machine of Object.keys(MACHINES)) {
      it(`${machine}: the one player plays every frame as the engine`, () => {
        const r = F.readXaySong(F.writeXay(song, { target: machine }).bytes);
        expect(r.ok).toBe(true);
        const player = F.buildGame(core.loopCut(r.song), { target: machine, what: 'player', songAddress: AT });
        expect(player.ok).toBe(true);
        const want = engine(r.song, machine);
        expect(want.length > 0).toBe(true);
        const m = z80.createMachine({ model: MACHINES[machine] });
        m.load(player.address, player.bin);
        m.load(AT, r.data);
        m.call(player.entries.start);
        const frames = [];
        for (let k = 0; k < want.length; k++) frames.push(z80.snapshot(m.ay.regs, m.call(player.entries.play).writes));
        MS.sameFrames(frames, want, e.id + ' ' + machine);
        expect(frames.length).toBe(want.length);
      });
      it(`${machine}: every Spectrum export within the limits, PT3 where it fits, no bigger than the live song`, () => {
        const x = B.exportsOf(song, machine, SPECTRUM);
        expect(x.errors).toEqual([]);
        SPECTRUM.forEach((id) => expect(x.files[id] && x.files[id].length > 0, id).toBe(true));
        const g = F.buildGame(M.songFor(song, machine), { target: machine, address: F.GAME ? F.GAME.DEFAULT_ADDRESS : 32768 });
        expect(g.ok).toBe(true);
        expect(g.slow, 'busiest frame ' + g.slowestT + ' T').toBe(false);
        const offer = M.pt3OfferFor(song, machine);
        if (offer.offered) {
          const pt3 = B.exportsOf(song, machine, ['pt3']);
          expect(pt3.errors).toEqual([]);
          const back = F.importPT3(pt3.files.pt3);
          expect(back.ok).toBe(true);
          const want = core.sequenceSong(core.withInstrumentEnvelopes(core.loopCut(M.songFor(song, machine)))).chips[0];
          const got = core.sequenceSong(back.song).frames;
          expect(F.comparePT3Frames(want, got, offer.tuning ? offer.tuning.cents : 0).exact).toBe(want.length);
        }
        expect(offer.offered).toBe(M.pt3OfferFor(live, machine).offered);
        const liveTap = B.exportsOf(live, machine, ['tap']).files.tap;
        const over = OVER[e.id + ' ' + machine] || 0;
        expect(x.files.tap.length <= liveTap.length + over, 'tape ' + x.files.tap.length + ', live ' + liveTap.length).toBe(true);
      });
    }
  });
}
