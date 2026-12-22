// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NFR-008, UIX-001, UIX-021. The tablet and phone style sheets are not in the page: a desktop screen never
// reads them (start-up review, win 2). app.js asks for the group of the layout the window starts in, before the
// interface is built; the frame loads it if the window later becomes a tablet or a phone. The two must agree
// with layoutFor on which layout needs which sheet.
'use strict';
const { readFileSync } = require('node:fs');
const { describe, it, expect, load } = require('../../helpers/harness.js');

load('src/app.js');
const App = load('src/ui/layout.js');
const page = readFileSync('index.html', 'utf8');

describe('the group of sheets the first screen asks for', () => {
  const sizes = [];
  for (const width of [320, 390, 599, 600, 767, 768, 820, 1024, 1100, 1279, 1280, 1366, 1440, 1920]) {
    for (const height of [360, 430, 499, 500, 600, 800, 900]) {
      for (const coarse of [false, true]) for (const anyFine of [false, true]) sizes.push({ width, height, coarse, anyFine });
    }
  }

  it('is the layout\'s own group for every window size', () => {
    for (const s of sizes) {
      const cls = App.ui.layoutFor({ width: s.width, height: s.height, pointer: s.coarse ? 'coarse' : 'fine', anyFine: s.anyFine }).cls;
      expect(App.touchGroupFor(s.width, s.height, s.coarse, s.anyFine), JSON.stringify(s)).toBe(cls === 'desktop' ? '' : cls);
    }
  });

  it('names no sheet on a desktop screen, the tablet sheet on a tablet and both on a phone', () => {
    expect(App.touchGroupFor(1440, 900, false)).toBe('');
    expect(App.touchGroupFor(1440, 900, true, true)).toBe('');
    expect(App.touchGroupFor(1366, 1024, true, false)).toBe('tablet');
    expect(App.ui.touchSheets('desktop')).toEqual([]);
    expect(App.ui.touchSheets('tablet')).toEqual(['src/ui/tablet.css']);
    expect(App.ui.touchSheets('phone')).toEqual(['src/ui/tablet.css', 'src/ui/phone.css']);
  });
});

describe('the sheets are on-demand files', () => {
  it('are in groups the loader knows, and in neither the page nor the offline shell list', () => {
    expect(App.files.onDemand.tablet).toEqual(['src/ui/tablet.css']);
    expect(App.files.onDemand.phone).toEqual(['src/ui/tablet.css', 'src/ui/phone.css']);
    expect(page.replace(/<script>[\s\S]*?<\/script>/g, '')).not.toMatch(/(tablet|phone)\.css/);
    expect(App.files.shell).not.toContain('src/ui/tablet.css');
    expect(App.files.shell).not.toContain('src/ui/phone.css');
  });

  it('leave the three touch-only rules in the frame\'s sheet, where a desktop needs them', () => {
    const frame = readFileSync('src/ui/frame.css', 'utf8');
    const touch = readFileSync('src/ui/tablet.css', 'utf8');
    for (const rule of ['#app .touch-only { display: none; }', '#app[data-layout="tablet"] .touch-only, #app[data-layout="phone"] .touch-only { display: inline-flex; }', '#app[data-view="pro"] .touch-only { display: none; }']) {
      expect(frame, rule).toContain(rule);
      expect(touch, rule).not.toContain(rule);
    }
  });
});
