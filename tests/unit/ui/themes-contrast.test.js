// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-009, UIX-012, NFR-004. The four themes (dark, light, high
// contrast, retro) as the style sheet defines them: the text colours on
// every surface reach WCAG AA (4.5 to 1), high contrast reaches AAA (7 to
// 1) for text, and the lines of controls reach 3 to 1. Worked from
// tokens.css itself, so a changed colour is checked.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const fs = require('node:fs');
const path = require('node:path');

const css = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'src', 'ui', 'tokens.css'), 'utf8');

// The tokens of a theme: the dark ones, then the theme's own on top.
function tokens(theme) {
  const out = {};
  const blocks = [];
  const re = /(#app(?:\[data-theme="(\w+)"\])?)\s*\{([^}]*)\}/g;
  let m;
  while ((m = re.exec(css))) blocks.push({ theme: m[2] || null, body: m[3] });
  blocks.filter((b) => b.theme === null || b.theme === theme).forEach((b) => {
    const r = /--([\w-]+):\s*(#[0-9A-Fa-f]{6})\b/g;
    let x;
    while ((x = r.exec(b.body))) out[x[1]] = x[2];
  });
  return out;
}
function lum(hex) {
  const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}
function ratio(a, b) {
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const SURFACES = ['bg-app', 'bg-chrome', 'bg-panel', 'bg-bar', 'bg-card', 'bg-control'];
const TEXTS = ['text', 'text-2', 'text-muted'];

['dark', 'light', 'contrast', 'retro'].forEach((theme) => {
  describe('the ' + theme + ' theme', () => {
    const tk = tokens(theme);
    it('has the tokens it needs', () => {
      SURFACES.concat(TEXTS, ['accent', 'text-on-accent', 'line-control', 'playing', 'warn', 'danger']).forEach((n) => expect(!!tk[n]).toBe(true));
    });
    it('reads at AA (4.5 to 1) for text on every surface', () => {
      SURFACES.forEach((s) => TEXTS.forEach((x) => {
        expect(ratio(tk[x], tk[s]) >= 4.5).toBe(true);
      }));
    });
    it('reads at AA for the amber, green and warning colours on the app surface, and for text on amber', () => {
      ['accent', 'playing', 'warn', 'danger'].forEach((n) => expect(ratio(tk[n], tk['bg-app']) >= 4.5).toBe(true));
      expect(ratio(tk['text-on-accent'], tk.accent) >= 4.5).toBe(true);
    });
    it('draws the outline of a control at 3 to 1 against the surface it sits on', () => {
      SURFACES.forEach((s) => expect(ratio(tk['line-control'], tk[s]) >= 3).toBe(true));
    });
  });
});

describe('the high contrast theme', () => {
  const tk = tokens('contrast');
  it('reaches AAA (7 to 1) for text on every surface', () => {
    SURFACES.forEach((s) => TEXTS.concat(['text-dim']).forEach((x) => {
      expect(ratio(tk[x], tk[s]) >= 7).toBe(true);
    }));
  });
  it('reaches AAA for the accent colours and for text on amber', () => {
    ['accent', 'playing', 'warn', 'danger'].forEach((n) => expect(ratio(tk[n], tk['bg-app']) >= 7).toBe(true));
    expect(ratio(tk['text-on-accent'], tk.accent) >= 7).toBe(true);
  });
});

describe('the selection colours', () => {
  it('every theme defines them, in the style sheet', () => {
    ['dark', 'light', 'contrast', 'retro'].forEach((theme) => {
      const body = css.split('#app[data-theme="' + theme + '"]')[1] || css;
      ['select-bg', 'select-text', 'select-line', 'select-cell-bg', 'select-cell-text', 'select-cell-line'].forEach((n) => {
        expect(body.indexOf('--' + n + ':') !== -1).toBe(true);
      });
    });
  });
  it('Retro: white on blue for a selected segment and black on yellow for the selected order cell, both at AA, with an outline at 3 to 1', () => {
    const tk = tokens('retro');
    expect(tk['select-bg']).toBe('#0000D7');
    expect(ratio(tk['select-text'], tk['select-bg']) >= 4.5).toBe(true);
    expect(ratio(tk['select-cell-text'], tk['select-cell-bg']) >= 4.5).toBe(true);
    expect(ratio(tk['select-line'], tk['bg-app']) >= 3).toBe(true);
  });
});
