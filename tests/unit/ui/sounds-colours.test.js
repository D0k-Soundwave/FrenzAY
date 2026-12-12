// SPDX-License-Identifier: GPL-3.0-or-later
// Slice 5 fixes: Shape it's sliders fill in --text-2, and toggles
// that are on (Make it a chord, Use for) use --bg-on with a tick, never amber.
// REQ: BGN-010.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const { readFileSync } = require('node:fs');

const css = readFileSync('src/ui/sounds.css', 'utf8');
const rule = (selector) => {
  const at = css.indexOf(selector + ' {');
  if (at < 0) return '';
  return css.slice(at, css.indexOf('}', at));
};

describe('the Sounds stage keeps amber for what is playing, not for what is on', () => {
  it('the sliders fill in --text-2', () => {
    const r = rule('#app .shape-slider');
    expect(r).toContain('accent-color: var(--text-2)');
    expect(r).not.toContain('--accent');
  });
  for (const sel of ['#app .chord-option[aria-checked="true"]', '#app .use-for .segment[aria-checked="true"]', '#app .chord-speed .segment[aria-checked="true"]']) {
    it(sel + ' uses --bg-on and no amber', () => {
      const r = rule(sel);
      expect(r).toContain('var(--bg-on)');
      expect(r.includes('--accent')).toBe(false);
    });
  }
  for (const sel of ['#app .chord-option[aria-checked="true"]::before', '#app .use-for .segment[aria-checked="true"]::before']) {
    it(sel + ' draws a tick', () => {
      expect(rule(sel)).toContain('content');
    });
  }
});
