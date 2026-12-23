// SPDX-License-Identifier: GPL-3.0-or-later
// Sound effects in game builds (compact-player-spec.md 16): the game build
// run in the test-only Z80 core beside the app's frames, with each effect
// put over them by the rules of 16.5. They use the App object the test has
// loaded (src/formats/game.js and src/formats/effect-bank.js).
'use strict';
const { expect } = require('./harness.js');
const z80 = require('./z80-harness.js');

const MODEL = { ZX128: '128k', PENTAGON: 'pentagon' };
const core = () => global.App.core;
const F = () => global.App.formats;

// The app's frames: the song once and its loop again (the frame the player
// plays at each Play call, its count going back to the loop frame).
function appPlay(song) {
  const p = core().sequenceSong(song);
  const again = p.frames.slice(p.loopFrame);
  const frames = p.loop.settles ? p.frames.concat(again) : p.frames.slice();
  const index = frames.map((f, i) => (i < p.frames.length ? i : p.loopFrame + i - p.frames.length));
  const rows = [];
  p.rows.forEach((r) => { if (!rows.includes(r.frame)) rows.push(r.frame); });
  if (p.loop.settles) p.rows.forEach((r) => { if (r.frame >= p.loopFrame) rows.push(r.frame + p.frames.length - p.loopFrame); });
  return { frames, index, rows: rows.filter((f) => f < frames.length), loopFrame: p.loopFrame, length: p.frames.length };
}

function machineFor(r) {
  const m = z80.createMachine({ model: MODEL[r.target] });
  m.load(r.address, r.bin);
  return m;
}

// The player and the app side by side: before Play f, the calls at f are
// made (Effect with the number given). want: the app's frames with the
// effects put over them by 16.5. -> { got, want, channels: the channel the
// player gave at each call, chose: the channel the app's lists give }.
function run(r, song, calls, opts) {
  const o = opts || {};
  const app = appPlay(song);
  const bank = F().readEffectBank(r.data.subarray(r.data.length - o.bankLength));
  const lists = o.lists;
  const m = machineFor(r);
  m.call(r.entries.start);
  let now = 0;
  let item = 0;
  let ch = 0;
  const got = [];
  const want = [];
  const channels = [];
  const chose = [];
  const count = o.frames || app.frames.length;
  for (let f = 0; f < count; f++) {
    for (const c of calls[f] || []) {
      if (c === 'stop') { m.call(r.entries.stop); now = 0; continue; }
      m.call(r.entries.effect, { registers: { a: c } });
      now = 0;
      if (c > 0 && c <= bank.length) {
        now = c;
        item = 0;
        ch = lists ? F().effectListChannel(lists, app.index[f]) : o.channel;
        channels.push(m.peek(r.entries.effectChannel));
        chose.push(ch);
      }
      expect(m.peek(r.entries.effectNow), 'Effect now after the call at frame ' + f).toBe(now);
    }
    m.call(r.entries.play);
    got.push(Uint8Array.from(m.ay.regs.subarray(0, 13)));
    let w = Uint8Array.from(app.frames[f]);
    if (now) {
      w = F().mixEffectFrame(w, bank[now - 1][item], ch);
      item += 1;
      if (item === bank[now - 1].length) now = 0;
    }
    want.push(w.subarray(0, 13));
    if (o.afterPlay) o.afterPlay(m, f);
  }
  return { got, want, channels, chose, m };
}
function sameFrames(res, what) {
  for (let f = 0; f < res.want.length; f++) {
    for (let k = 0; k < 13; k++) {
      if (res.got[f][k] !== res.want[f][k]) throw new Error(`${what}: frame ${f} R${k} is ${res.got[f][k]}, the app's ${res.want[f][k]}`);
    }
  }
}
module.exports = { MODEL, appPlay, machineFor, run, sameFrames };
