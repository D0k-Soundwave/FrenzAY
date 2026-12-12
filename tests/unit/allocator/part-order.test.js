// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: VCH-007, VCH-009, VCH-010. The planner's part order, its ways per part, and mute and solo per
// part (docs/design/four-parts.md 4; planner-rules.md 1, 2 and 6). The first three parts in the order
// own a channel each; the fourth takes turns on the third's channel and gives way to it. Each way is
// allowed or not per part, over the song's own switches. Mute and solo act on a part's notes through
// the planner: by default the others play exactly as they would with it, and only "Give its room to
// others" lets them take its room.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/allocator/planner.js');
const tool = require('../../../scripts/make-four-parts-pieces.js');

const { plan } = App.allocator;
const core = App.core;
const M = tool.material;
const S = M.sounds;
const FRAMES = tool.FRAMES;

const hexLevels = (t) => t.split('').map((c) => parseInt(c, 16));
const ROCK = {
  kick: { role: 'kick', frames: hexLevels('FFDB852').map((level, age) => ({ level, hz: 180 * Math.pow(50 / 180, Math.min(age, 4) / 4), noise: age === 0 ? 12 : null })) },
  snare: { role: 'snare', frames: hexLevels('FEDB97531').map((level, age) => ({ level, hz: age === 0 ? 200 : age === 1 ? 150 : null, noise: 7 })) },
  hat: { role: 'hat', frames: hexLevels('C61').map((level) => ({ level, hz: null, noise: 1 })) },
};
const notesOf = (list) => list.map((n) => ({ note: n.midi, on: n.on, off: n.off }));
// The listening pieces' song: four parts, every drum. resting(): its chords
// held for the first half of each bar only, so the part after them has room.
function song(extra) {
  const hits = [];
  for (const k of ['kick', 'snare', 'hat']) for (const h of M.hits(k)) hits.push({ drum: h.drum, on: h.on });
  return Object.assign({
    machine: 'ZX128', length: FRAMES,
    parts: {
      tune: { sound: S.FLUTE, loudness: M.LOUD.tune, notes: notesOf(M.tuneNotes()) },
      chords: { sound: S.EPIANO, loudness: M.LOUD.chords, speed: 1, chords: M.chordNotes().map((c) => ({ notes: c.chord, on: c.on, off: c.off })) },
      bass: { sound: S.BASS, loudness: M.LOUD.bass, notes: notesOf(M.bassNotes()) },
      drums: { kit: ROCK, hits },
    },
  }, extra || {});
}
function resting(extra) {
  const s = song(extra);
  s.parts.chords.chords.forEach((c) => { c.off = c.on + (c.off - c.on) / 2; });
  return s;
}
const without = (input, part) => { const s = JSON.parse(JSON.stringify(input)); delete s.parts[part]; return s; };
const has = (lane, part) => !!lane && lane.split('+').indexOf(part) !== -1;
// The channel a part is heard on most.
function channelOf(r, part) {
  const n = [0, 0, 0];
  r.lanes.forEach((l) => l.forEach((x, c) => { if (has(x, part)) n[c]++; }));
  return n.indexOf(Math.max.apply(null, n));
}
const chordHeld = (input, f) => input.parts.chords.chords.some((c) => f >= c.on && f < c.off);
const bassHeld = (input, f) => input.parts.bass.notes.some((n) => f >= n.on && f < n.off);

describe('the part order (four-parts.md 4)', () => {
  it('the default order is Tune, Bass, Drums, Chords; given, it makes the same frames as none', () => {
    expect(core.PART_ORDER).toEqual(['tune', 'bass', 'drums', 'chords']);
    const none = plan(song());
    expect(plan(song({ order: ['tune', 'bass', 'drums', 'chords'] }))).toEqual(none);
    // The first two may swap: they own a channel each either way, the same channels.
    const swapped = plan(song({ order: ['bass', 'tune', 'drums', 'chords'] }));
    for (const p of ['tune', 'bass', 'drums', 'chords']) expect(channelOf(swapped, p)).toBe(channelOf(none, p));
    // With nothing the two both want (no breath, no pick), the same frames too. Where both want the
    // hiss or the buzz, the earlier keeps it: see 'the one buzz and the one hiss follow the order'.
    const quiet = (extra) => {
      const s = song(extra);
      for (const p of ['tune', 'bass']) { s.parts[p].sound = Object.assign({}, s.parts[p].sound); delete s.parts[p].sound.noise; }
      return s;
    };
    expect(plan(quiet({ order: ['bass', 'tune', 'drums', 'chords'] })).frames).toEqual(plan(quiet()).frames);
  });

  it('an order that is not the four parts, each once, is refused', () => {
    for (const order of [['tune', 'bass', 'drums'], ['tune', 'bass', 'drums', 'drums'], ['tune', 'bass', 'drums', 'echo'], 'tune', 3]) {
      expect(() => plan(song({ order }))).toThrow(RangeError);
    }
  });

  it('Chords before Drums: a held chord is never interrupted; the drums play only where the chord is silent or faded', () => {
    const input = resting({ order: ['tune', 'bass', 'chords', 'drums'] });
    const r = plan(input);
    const b = channelOf(r, 'chords');
    expect(b).toBe(1);
    // Wherever the chord would sound with no drums at all, held, it sounds with them.
    const alone = plan(without(input, 'drums'));
    let drumFrames = 0;
    r.lanes.forEach((l, f) => {
      if (alone.lanes[f][b] === 'chords' && chordHeld(input, f)) expect(l[b]).toBe('chords');
      if (has(l[b], 'drums')) drumFrames++;
    });
    expect(drumFrames).toBeGreaterThan(0);
    // No chord takes turns with the drums, and every cut hit is listed with the reason.
    expect(r.report.decisions.filter((d) => d.what === 'turn').length).toBe(0);
    const cut = r.report.decisions.filter((d) => d.what === 'drum-cut');
    expect(cut.length).toBeGreaterThan(0);
    cut.forEach((d) => { expect(d.part).toBe('drums'); expect(d.why).toBe('part-order'); expect(d.by).toBe('chords'); });
    // A hit left out entirely is counted as asked for and not heard.
    const lost = cut.filter((d) => d.kept === 0);
    lost.forEach((d) => { expect(r.report.hits[d.hit].heard).toBe(0); expect(r.report.hits[d.hit].sounding).toBeGreaterThan(0); });
    // The Tune and the Bass are as before.
    const before = plan(resting());
    r.frames.forEach((x, f) => { expect(r.lanes[f][0]).toBe(before.lanes[f][0]); expect(r.lanes[f][2]).toBe(before.lanes[f][2]); });
  });

  it('Drums third, Bass fourth: the drums own a channel and are heard whole; the Bass gives way to the Chords', () => {
    const input = resting({ order: ['tune', 'drums', 'chords', 'bass'] });
    const r = plan(input);
    const d = channelOf(r, 'drums');
    const c = channelOf(r, 'chords');
    expect(channelOf(r, 'tune')).toBe(0);
    expect(d).not.toBe(c);
    expect(channelOf(r, 'bass')).toBe(c);
    // The drum channel carries the drums alone, each hit heard for every frame it sounds.
    r.lanes.forEach((l) => { if (l[d]) expect(l[d]).toBe('drums'); });
    r.report.hits.forEach((h) => expect(h.heard).toBe(h.sounding));
    expect(r.report.decisions.filter((x) => x.what === 'drum-cut').length).toBe(0);
    // Where the chord holds a sounding note, the Bass waits, and starts its note again after.
    const alone = plan(without(input, 'bass'));
    r.lanes.forEach((l, f) => { if (alone.lanes[f][c] === 'chords' && chordHeld(input, f)) expect(l[c]).toBe('chords'); });
    const turns = r.report.decisions.filter((x) => x.what === 'turn');
    expect(turns.length).toBeGreaterThan(0);
    turns.forEach((t) => { expect(t.part).toBe('bass'); expect(t.by).toBe('chords'); });
    // The Bass is heard somewhere: where the chords rest.
    expect(r.lanes.some((l, f) => has(l[c], 'bass') && bassHeld(input, f))).toBe(true);
  });

  it('the Bass on a channel of its own stays in the centre (C); the Tune on its own stays on A', () => {
    const r = plan(song({ order: ['bass', 'chords', 'tune', 'drums'] }));
    expect(channelOf(r, 'bass')).toBe(2);
    expect(channelOf(r, 'tune')).toBe(0);
    expect(channelOf(r, 'chords')).toBe(1);
  });

  it('a way that moves the parts between channels (section 4) is not applied with another order, and the report says so', () => {
    const r = plan(song({ order: ['tune', 'bass', 'chords', 'drums'], ways: { hissOnBass: true, buzzVoice: true } }));
    const na = r.report.decisions.filter((d) => d.what === 'not-applied' && d.why === 'part-order').map((d) => d.way);
    expect(na).toContain('hissOnBass');
    expect(na).toContain('buzzVoice');
    expect(r.lanes.some((l) => l.some((x) => x && x.indexOf('+') !== -1))).toBe(false);
  });
});

describe('ways per part (planner-rules.md 2 and 6)', () => {
  it('every way names the parts it acts on', () => {
    core.PLANNER_WAYS.forEach((w) => {
      expect(Array.isArray(w.parts) && w.parts.length > 0).toBe(true);
      w.parts.forEach((p) => expect(['tune', 'bass', 'drums', 'chords', 'echo']).toContain(p));
    });
    const of = (id) => core.PLANNER_WAYS.find((w) => w.id === id).parts;
    expect(of('drumsAttackOnly')).toEqual(['drums']);
    expect(of('sharedChordNotes')).toEqual(['chords']);
    expect(of('buzzVoice')).toEqual(['bass']);
  });

  it('a part\'s own switch does what the song-wide one does, and wins over it', () => {
    const songWide = plan(song({ ways: { drumsAttackOnly: false } }));
    expect(plan(song({ partWays: { drums: { drumsAttackOnly: false } } })).frames).toEqual(songWide.frames);
    expect(plan(song({ ways: { drumsAttackOnly: false }, partWays: { drums: { drumsAttackOnly: true } } })).frames).toEqual(plan(song()).frames);
    expect(plan(song({ partWays: { chords: { sharedChordNotes: false } } })).frames).toEqual(plan(song({ ways: { sharedChordNotes: false } })).frames);
  });

  it('the report gives each part\'s ways as the planner used them', () => {
    const r = plan(song({ ways: { sharedChordNotes: false }, partWays: { drums: { drumsAttackOnly: false } } }));
    expect(r.report.partWays.drums.drumsAttackOnly).toBe(false);
    expect(r.report.partWays.chords.sharedChordNotes).toBe(false);
    expect(r.report.partWays.chords.doubledNotes).toBe(true);
    // The counter line's way joined the Tune's on 10 December 2026 (it was { chordCarriesOn: false }).
    expect(r.report.partWays.tune).toEqual({ chordCarriesOn: false, counterInGaps: false });
    expect(Object.keys(r.report.partWays.drums).sort()).toEqual(['drumsAttackOnly', 'drumsOnBass', 'hissOnBass']);
  });

  it('a switch for a way that does not act on that part, or for no part, is refused', () => {
    expect(() => plan(song({ partWays: { tune: { drumsAttackOnly: false } } }))).toThrow(RangeError);
    expect(() => plan(song({ partWays: { piano: { drumsAttackOnly: false } } }))).toThrow(RangeError);
    expect(() => plan(song({ partWays: { drums: { drumsAttackOnly: 'no' } } }))).toThrow(RangeError);
  });
});

describe('mute and solo per part', () => {
  const vol = (r, c) => r[8 + c];
  it('a muted part is silent; the others play exactly as with it (its room is not given away)', () => {
    const all = plan(song());
    const r = plan(song({ listen: { mute: ['drums'] } }));
    r.frames.forEach((x, f) => {
      for (let c = 0; c < 3; c++) {
        if (has(all.lanes[f][c], 'drums') && all.lanes[f][c] === 'drums') {
          expect(vol(x, c)).toBe(0);
          expect(r.lanes[f][c]).toBe(null);
        } else {
          expect(vol(x, c)).toBe(vol(all.frames[f], c));
          expect(r.lanes[f][c]).toBe(all.lanes[f][c]);
        }
      }
      // Tone, noise and buzz registers are as they were: only the volumes change.
      for (const k of [0, 1, 2, 3, 4, 5, 6, 7, 11, 12, 13]) expect(x[k]).toBe(all.frames[f][k]);
    });
    // The chords still take turns with the muted drums.
    expect(r.report.decisions.filter((d) => d.what === 'turn').length).toBe(all.report.decisions.filter((d) => d.what === 'turn').length);
  });

  it('solo: only the soloed parts are heard; mute and solo together: solo first, then mute', () => {
    const r = plan(song({ listen: { solo: ['tune', 'bass'] } }));
    r.lanes.forEach((l) => l.forEach((x) => { if (x) expect(['tune', 'bass']).toContain(x); }));
    expect(r.lanes.some((l) => l[0] === 'tune')).toBe(true);
    const r2 = plan(song({ listen: { solo: ['tune', 'bass'], mute: ['bass'] } }));
    r2.lanes.forEach((l) => l.forEach((x) => { if (x) expect(x).toBe('tune'); }));
  });

  it('"Give its room to others": the muted part is left out of the plan, so the others take its room', () => {
    const given = plan(song({ listen: { mute: ['drums'], giveRoom: true } }));
    expect(given).toEqual(plan(without(song(), 'drums')));
    // With the Tune muted and its room given, the drums get its channel and no chord gives way.
    const input = song({ listen: { mute: ['tune'], giveRoom: true } });
    const r = plan(input);
    expect(r.report.decisions.filter((d) => d.what === 'turn').length).toBe(0);
    expect(r.lanes.some((l) => has(l[0], 'tune'))).toBe(false);
    r.report.hits.forEach((h) => expect(h.heard).toBe(h.sounding));
  });

  it('a mute or solo that names no part, or a listen that is not well formed, is refused', () => {
    expect(() => plan(song({ listen: { mute: ['piano'] } }))).toThrow(RangeError);
    expect(() => plan(song({ listen: { solo: 'tune' } }))).toThrow(RangeError);
    expect(() => plan(song({ listen: { giveRoom: 'yes' } }))).toThrow(RangeError);
    expect(() => plan(song({ listen: 3 }))).toThrow(RangeError);
  });
});

describe('the one buzz and the one hiss follow the order (planner-rules.md 2, four-parts.md 4)', () => {
  // Two parts that want the buzz at once: each a saw in tune at its note, with a softer Lite.
  const SAW = { volume: 'F', buzz: { shape: 8 }, lite: { volume: 'D' } };
  const ENV = 0x10;
  const C2 = 36;
  const C3 = 48;
  const E3 = 52;
  function buzzSong(order, extra) {
    const s = {
      machine: 'ZX128', length: 20,
      parts: {
        tune: { sound: SAW, notes: [{ note: C3, on: 0, off: 20 }] },
        bass: { sound: SAW, notes: [{ note: C2, on: 0, off: 20 }] },
        chords: { sound: SAW, speed: 1, chords: [{ notes: [E3], on: 0, off: 20 }] },
      },
    };
    if (order) s.order = order;
    return Object.assign(s, extra || {});
  }
  const holder = (r, f) => r.lanes[f].find((x, c) => r.frames[f][8 + c] === ENV);
  const liteOf = (r) => r.report.decisions.filter((d) => d.what === 'lite').map((d) => [d.part, d.to]).sort();
  const two = (keep) => { const s = buzzSong(); delete s.parts[keep]; return s; };

  it('the default order keeps the ranks of today, frame for frame: the Bass, then the Chords, then the Tune', () => {
    const none = plan(buzzSong());
    expect(holder(none, 5)).toBe('bass');
    expect(liteOf(none)).toEqual([['chords', 'bass'], ['tune', 'bass']]);
    expect(plan(buzzSong(core.PART_ORDER.slice()))).toEqual(none);
    // The Chords before the Tune, with the Bass away.
    expect(holder(plan(two('bass')), 5)).toBe('chords');
  });

  it('under another order the earlier part keeps the buzz; the later plays its Lite version', () => {
    // Tune before Bass (Chords before Drums: another order).
    let r = plan(buzzSong(['tune', 'bass', 'chords', 'drums']));
    expect(holder(r, 5)).toBe('tune');
    expect(liteOf(r)).toEqual([['bass', 'tune'], ['chords', 'tune']]);
    // The Lite version on the Bass's channel, at its own level (D).
    expect(r.frames[5][10]).toBe(13);
    // Chords first.
    r = plan(buzzSong(['chords', 'tune', 'bass', 'drums']));
    expect(holder(r, 5)).toBe('chords');
    expect(liteOf(r)).toEqual([['bass', 'chords'], ['tune', 'chords']]);
    // The Tune before the Chords, where today's ranks put the Chords first.
    const tc = plan(Object.assign(two('bass'), { order: ['tune', 'chords', 'drums', 'bass'] }));
    expect(holder(tc, 5)).toBe('tune');
    // The Bass first, under an order that is not the default: the Bass keeps it.
    expect(holder(plan(buzzSong(['bass', 'tune', 'drums', 'chords'])), 5)).toBe('bass');
  });

  it('the hiss: under the default order the click of the Kick wins frame 0 over the pick of the Bass and the breath of the Flute', () => {
    const r = plan(song());
    expect(r.frames[0][6]).toBe(12);
    expect(plan(song({ order: core.PART_ORDER.slice() })).frames).toEqual(r.frames);
  });

  it('the hiss under another order: the earlier part keeps it; the losers play without it, and the report says so', () => {
    // A melodic loser's note is named as played without its hiss (whole-note hiss, D0k, 8 December 2026).
    const lostAt0 = (r) => r.report.decisions.filter((d) => (d.what === 'lost-noise' || d.what === 'no-hiss') && d.frames[0] === 0).map((d) => [d.part, d.to]).sort();
    // The Bass first: its pick (6) over the Kick's click and the Flute's breath.
    let r = plan(song({ order: ['bass', 'tune', 'drums', 'chords'] }));
    expect(r.frames[0][6]).toBe(6);
    expect(lostAt0(r)).toEqual([['drums', 'bass'], ['tune', 'bass']]);
    // The Tune first: its breath (1). (The Drums fourth: the Kick waits for the held chord.)
    r = plan(song({ order: ['tune', 'bass', 'chords', 'drums'] }));
    expect(r.frames[0][6]).toBe(1);
    expect(lostAt0(r)).toEqual([['bass', 'tune']]);
    // The Drums first: the Kick's click, as today; within the Drums, the Snare still comes before a hi-hat.
    r = plan(song({ order: ['drums', 'tune', 'bass', 'chords'] }));
    expect(r.frames[0][6]).toBe(12);
    expect(lostAt0(r)).toEqual([['bass', 'drums'], ['tune', 'drums']]);
  });

  // Until 10 December 2026 the Echo kept the buzz where no part of the four
  // wanted it; the last line read: expect(alone.lanes.some((l, f) =>
  // l.some((x, c) => x === 'echo' && alone.frames[f][8 + c] === ENV))).toBe(true).
  // Since then (D0k, 10 December 2026) the Echo of a buzz sound plays its
  // Lite version on every frame (tests/unit/allocator/echo-lite.test.js).
  it('the Echo is never in the order: never the buzz (a buzz sound\'s Echo plays its Lite version, even alone), and the hiss only when no part of the four wants it', () => {
    const s = buzzSong(['tune', 'bass', 'chords', 'drums']);
    s.parts = { tune: s.parts.tune, echo: { sound: SAW, notes: [{ note: C3, on: 0, off: 20 }] } };
    s.ways = { echoInTuneRests: false };
    const r = plan(s);
    expect(holder(r, 5)).toBe('tune');
    const alone = plan({ machine: 'ZX128', length: 20, order: ['tune', 'bass', 'chords', 'drums'], parts: { echo: { sound: SAW, notes: [{ note: C3, on: 0, off: 20 }] } } });
    const heard = [];
    alone.lanes.forEach((l, f) => l.forEach((x, c) => { if (x === 'echo') heard.push(alone.frames[f][8 + c]); }));
    expect(heard.length).toBe(20);
    // The Lite version's level D on every frame, never the buzz.
    expect(heard.every((v) => v === 13)).toBe(true);
  });
});
