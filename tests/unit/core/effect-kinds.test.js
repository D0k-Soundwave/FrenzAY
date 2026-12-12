// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: SND-006, EDT-013; roadmap M4.25. The sound effects designer's six
// starting kinds as settings data: each one a valid set of the designer's
// settings that makes a valid effect, a copy each time, in the order of the
// boards.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/core/effects.js');
load('src/core/effect-design.js');
const App = load('src/core/effect-kinds.js');
const E = App.core.effects;

describe('the six kinds', () => {
  it('are jump, coin, shot, explosion, power-up and hit, in that order', () => {
    expect(E.KIND_ORDER).toEqual(['jump', 'coin', 'shot', 'explosion', 'powerup', 'hit']);
    expect(Object.keys(E.KINDS).sort()).toEqual([...E.KIND_ORDER].sort());
  });

  it('each stays inside every range of the designer and keeps tone or hiss', () => {
    E.KIND_ORDER.forEach((k) => {
      const s = E.KINDS[k];
      Object.keys(E.SHAPE).forEach((key) => {
        expect(s[key], k + '.' + key).toBeGreaterThanOrEqual(E.SHAPE[key][0]);
        expect(s[key], k + '.' + key).toBeLessThanOrEqual(E.SHAPE[key][1]);
      });
      expect(s.tone || s.hiss, k).toBe(true);
      expect(s.attack, k).toBeLessThanOrEqual(s.frames);
    });
  });

  it('make effects the song check accepts, of the lengths the boards show', () => {
    const lengths = { jump: 12, coin: 10, shot: 8, explosion: 30, powerup: 24, hit: 6 };
    E.KIND_ORDER.forEach((k) => {
      const made = E.fromKind(k);
      expect(made.frames.length, k).toBe(lengths[k]);
      expect(E.errors([{ id: 'a', name: k, frames: made.frames, shape: made.shape }]), k).toEqual([]);
    });
  });

  it('say what each is: the shot and the hit have hiss, the jump and the coin none, the explosion no note', () => {
    expect(E.KINDS.shot.hiss && E.KINDS.shot.tone).toBe(true);
    expect(E.KINDS.hit.hiss && E.KINDS.hit.tone).toBe(true);
    expect(E.KINDS.jump.hiss || E.KINDS.coin.hiss).toBe(false);
    expect(E.KINDS.explosion.tone).toBe(false);
    expect(E.KINDS.jump.slide).toBeGreaterThan(0);
    expect(E.KINDS.shot.slide).toBeLessThan(0);
  });

  it('are copied: changing a made effect leaves the kind as it was, and a wrong name is refused', () => {
    const made = E.fromKind('coin');
    made.shape.frames = 99;
    expect(E.KINDS.coin.frames).toBe(10);
    expect(E.fromKind('coin').shape.frames).toBe(10);
    expect(() => E.fromKind('nothing')).toThrow(RangeError);
  });
});
