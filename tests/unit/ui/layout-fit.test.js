// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-039, UIX-040. Spec: docs/design/layout.md sections 1, 2, 4, 5.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const ui = load('src/ui/layout.js').ui;

const on = (width, height, cls, extra) => Object.assign({
  width, height, cls, view: 'pro', panels: ui.layoutFor({ width, height, pointer: cls === 'desktop' ? 'fine' : 'coarse' }).panels
}, extra);

describe('autoScale (layout.md 1.6)', () => {
  it('is 100% up to 2200 x 1200 and 115% at 2560 x 1440', () => {
    expect(ui.autoScale(1920, 1080)).toBe(1);
    expect(ui.autoScale(2200, 1200)).toBe(1);
    expect(ui.autoScale(2560, 1440)).toBe(1.15);
    expect(ui.autoScale(3840, 2160)).toBe(1.15);
  });
  it('grows in steps and by the smaller of the two directions', () => {
    expect(ui.autoScale(2300, 1300)).toBe(1.05);
    expect(ui.autoScale(2400, 1440)).toBe(1.1);
    expect(ui.autoScale(2560, 1210)).toBe(1.05);
    expect(ui.autoScale(2560, 1100)).toBe(1);
  });
});

describe('clampPanelSize (layout.md section 4)', () => {
  const env = { width: 1920, height: 1000, view: 'pro' };
  it('keeps a size inside the range, snaps below the smallest to folded', () => {
    expect(ui.clampPanelSize('left', 300, env)).toBe(300);
    expect(ui.clampPanelSize('left', 900, env)).toBe(400);
    expect(ui.clampPanelSize('left', 100, env)).toBe('folded');
    expect(ui.clampPanelSize('right', 230, env)).toBe(240);
    expect(ui.clampPanelSize('bottom', 900, env)).toBe(450);
  });
  it('gives the automatic size for anything that is not a number', () => {
    expect(ui.clampPanelSize('left', 'wide', env)).toBe(236);
    expect(ui.clampPanelSize('right', NaN, env)).toBe(286);
    expect(ui.autoPanelSize('right', { width: 1920, view: 'simple' })).toBe(300);
    expect(ui.autoPanelSize('right', { width: 2560, view: 'pro' })).toBe(400);
  });
});

describe('fitPanels (layout.md section 2)', () => {
  it('leaves a roomy desktop as it is and gives the tracker its 12 rows', () => {
    const r = ui.fitPanels(on(1920, 1080, 'desktop'));
    expect(r.panels).toEqual({ left: 'docked', right: 'docked', bottom: 'dock' });
    expect(r.fits).toBe(true);
    expect(r.rows).toBeGreaterThanOrEqual(12);
  });
  it('folds the bottom dock first when the work area would be under 12 rows', () => {
    // 640 tall: a window under 600 is laid out as a phone (UIX-039; D0k, 23 December 2026), so the shortest
    // desktops are from 600 up. The dock starts open, so the fold is fitPanels' own.
    const r = ui.fitPanels(on(1440, 640, 'desktop', { panels: { left: 'docked', right: 'docked', bottom: 'dock' } }));
    expect(r.panels.bottom).toBe('collapsed');
    expect(r.rows).toBeGreaterThanOrEqual(12);
    expect(r.panels.left).toBe('docked');
  });
  it('folds the project panel next, then the inspector, when the width is short', () => {
    const base = { width: 1000, height: 900, cls: 'desktop', view: 'pro', panels: { left: 'docked', right: 'docked', bottom: 'dock' } };
    const r = ui.fitPanels(base);
    expect(r.panels.left).toBe('rail');
    expect(r.work.width).toBeGreaterThanOrEqual(640);
    const narrow = ui.fitPanels(Object.assign({}, base, { width: 700 }));
    expect(narrow.panels).toMatchObject({ left: 'rail', right: 'collapsed' });
  });
  it('keeps a panel the user opened on purpose open', () => {
    const r = ui.fitPanels({ width: 1000, height: 900, cls: 'desktop', view: 'pro',
      panels: { left: 'docked', right: 'docked', bottom: 'dock' }, pinned: { left: true, right: true } });
    expect(r.panels.left).toBe('docked');
    expect(r.fits).toBe(false);
  });
  it('folds a panel dragged below its smallest size', () => {
    const r = ui.fitPanels(on(1920, 1080, 'desktop', { sizes: { left: 100 } }));
    expect(r.panels.left).toBe('rail');
  });
  it('on a tablet with the touch keyboard open folds the mixer rather than go under 8 rows', () => {
    const short = ui.fitPanels(on(1024, 768, 'tablet', { touchKeys: true, panels: { left: 'drawer', right: 'drawer', bottom: 'dock' } }));
    expect(short.panels.bottom).toBe('collapsed');
    expect(short.rows).toBeGreaterThanOrEqual(8);
    const tall = ui.fitPanels(on(1366, 1024, 'tablet', { touchKeys: true, panels: { left: 'drawer', right: 'drawer', bottom: 'dock' } }));
    expect(tall.panels.bottom).toBe('dock');
  });
});

describe('the short form: a mouse window laid out as a tablet (UIX-039, layout.md 2)', () => {
  const tab = (width, height, extra) => Object.assign({ width, height, cls: 'tablet', view: 'pro', fine: true, touchKeys: true,
    panels: { left: 'drawer', right: 'drawer', bottom: 'collapsed' } }, extra);
  it('folds the touch keyboard with the dock while the work area is under its minimum', () => {
    for (const [w, h] of [[960, 540], [900, 700], [768, 600], [844, 390], [640, 360]]) {
      expect(ui.fitPanels(tab(w, h)).keysFolded, w + 'x' + h).toBe(true);
    }
  });
  it('leaves it open where the tracker keeps its 8 rows with it (1024 x 768), and where the user opened it', () => {
    expect(ui.fitPanels(tab(1024, 768)).keysFolded).toBe(false);
    expect(ui.fitPanels(tab(960, 540, { pinned: { keys: true } })).keysFolded).toBe(false);
  });
  it('is short, so the work column scrolls, where even then the work area is under its minimum', () => {
    for (const [w, h] of [[960, 540], [768, 600], [844, 390], [640, 360], [308, 220]]) expect(ui.fitPanels(tab(w, h)).short, w + 'x' + h).toBe(true);
    for (const [w, h] of [[900, 700], [1024, 768], [1279, 1000]]) expect(ui.fitPanels(tab(w, h)).short, w + 'x' + h).toBe(false);
  });
  it('the work area it reckons with is the tablet layout as drawn [M]', () => {
    expect(ui.MOUSE_TABLET.around + ui.MOUSE_TABLET.dockBar + ui.MOUSE_TABLET.work + 136).toBeLessThanOrEqual(768);
    expect(ui.MOUSE_TABLET.least.pro).toBeGreaterThanOrEqual(ui.MOUSE_TABLET.work);
  });
  it('a touch tablet keeps its keyboard (its way to write notes) and is short only under 600 tall', () => {
    const r = ui.fitPanels(tab(1024, 600, { fine: false }));
    expect(r.keysFolded).toBe(false);
    expect(r.short).toBe(false);
    const low = ui.fitPanels(tab(844, 390, { fine: false }));
    expect(low.keysFolded).toBe(false);
    expect(low.short).toBe(true);
    expect(ui.fitPanels(on(1024, 768, 'tablet', { touchKeys: true })).short).toBe(false);
  });
  it('a desktop never has it', () => {
    const r = ui.fitPanels(on(1280, 600, 'desktop', { fine: true }));
    expect(r.keysFolded).toBe(false);
    expect(r.short).toBe(false);
  });
});

describe('panel sizes setting (layout.md section 5)', () => {
  const memory = () => { const m = {}; return { get: (k) => Promise.resolve(m[k]), set: (k, v) => { m[k] = v; return Promise.resolve(true); }, m }; };
  it('is kept per layout class as { version, layouts } beside the folds, under its own key', async () => {
    const s = memory();
    const sizes = ui.createPanelSizes(s);
    await sizes.set('desktop', 'left', 300);
    await sizes.set('tablet', 'bottom', 200);
    expect(s.m.panelSizes).toEqual({ version: 1, layouts: { desktop: { left: 300 }, tablet: { bottom: 200 } } });
    expect(s.m.panels).toBe(undefined);
    expect(sizes.sizes('desktop')).toEqual({ left: 300 });
    expect(sizes.sizes('phone')).toEqual({});
  });
  it('goes back to automatic with null, and resets one class', async () => {
    const s = memory();
    const sizes = ui.createPanelSizes(s);
    await sizes.set('desktop', 'left', 300);
    await sizes.set('desktop', 'right', 320);
    await sizes.set('desktop', 'left', null);
    expect(sizes.sizes('desktop')).toEqual({ right: 320 });
    await sizes.set('tablet', 'right', 280);
    await sizes.reset('desktop');
    expect(s.m.panelSizes.layouts).toEqual({ tablet: { right: 280 } });
  });
  it('reads back what it kept and drops anything unsafe', async () => {
    const s = memory();
    s.m.panelSizes = { version: 1, layouts: { desktop: { left: 310, right: 'wide', bottom: -5 }, watch: { left: 1 } } };
    const sizes = ui.createPanelSizes(s);
    expect(await sizes.load()).toEqual({ desktop: { left: 310 } });
    expect(ui.cleanPanelSizes('x')).toEqual({});
  });
  it('never fails with no store', async () => {
    const sizes = ui.createPanelSizes(null);
    expect(await sizes.set('desktop', 'left', 250)).toBe(false);   // not kept, as for the folds; it lasts this visit
    expect(sizes.sizes('desktop')).toEqual({ left: 250 });
  });
});

describe('the tablet drawers and the keyboard dock (layout.md 4 and 6.2)', () => {
  const tablet = { width: 1024, height: 768, cls: 'tablet', view: 'pro' };
  it('a tablet drawer is 280 px (the project drawer 264, its first width) up to 60% of the width, and starts at its size of today', () => {
    expect(ui.clampPanelSize('left', 270, tablet)).toBe(270);
    expect(ui.clampPanelSize('left', 250, tablet)).toBe(264);
    expect(ui.clampPanelSize('right', 270, tablet)).toBe(280);
    expect(ui.clampPanelSize('right', 900, tablet)).toBe(614);          // 60% of 1024, rounded down
    expect(ui.clampPanelSize('left', 100, tablet)).toBe('folded');
    expect(ui.autoPanelSize('left', tablet)).toBe(264);
    expect(ui.autoPanelSize('right', tablet)).toBe(320);
    // A desktop's side panels keep their own range.
    expect(ui.clampPanelSize('left', 900, { width: 1024, height: 768, cls: 'desktop' })).toBe(400);
  });
  it('the keyboard dock is 136 px at first, 120 px up to 45% of the height, and folds below its smallest', () => {
    expect(ui.autoPanelSize('keys', tablet)).toBe(136);
    expect(ui.clampPanelSize('keys', 300, tablet)).toBe(300);
    expect(ui.clampPanelSize('keys', 500, tablet)).toBe(345);            // 45% of 768, rounded down
    expect(ui.clampPanelSize('keys', 110, tablet)).toBe(120);
    expect(ui.clampPanelSize('keys', 90, tablet)).toBe('folded');
  });
  it('a taller keyboard leaves the tracker fewer rows, and the mixer folds for it sooner', () => {
    const base = Object.assign({}, tablet, { touchKeys: true, panels: { left: 'drawer', right: 'drawer', bottom: 'sheet' } });
    const usual = ui.fitPanels(base);
    const tall = ui.fitPanels(Object.assign({}, base, { sizes: { keys: 220 } }));
    expect(usual.work.height - tall.work.height).toBe(84);
  });
  it('the keyboard height, the drawers and the two splits are kept per screen type with the other sizes', async () => {
    const m = {};
    const sizes = ui.createPanelSizes({ get: (k) => Promise.resolve(m[k]), set: (k, v) => { m[k] = v; return Promise.resolve(true); } });
    await sizes.set('tablet', 'keys', 180);
    await sizes.set('tablet', 'left', 320);
    await sizes.set('desktop', 'drums', 210);
    await sizes.set('desktop', 'split', 300);
    expect(m.panelSizes).toEqual({ version: 1, layouts: { tablet: { keys: 180, left: 320 }, desktop: { drums: 210, split: 300 } } });
    expect(ui.cleanPanelSizes({ tablet: { keys: 180, other: 5 } })).toEqual({ tablet: { keys: 180 } });
  });
});

describe('splitSize: the edge between two parts of the work area (layout.md section 4)', () => {
  it('keeps each part its smallest, folds nothing, and gives null (the automatic size) for no number', () => {
    expect(ui.splitSize(300, { total: 600, minLower: 120, minUpper: 240 })).toBe(300);
    expect(ui.splitSize(500, { total: 600, minLower: 120, minUpper: 240 })).toBe(360);
    expect(ui.splitSize(50, { total: 600, minLower: 120, minUpper: 240 })).toBe(120);
    expect(ui.splitSize(undefined, { total: 600, minLower: 120, minUpper: 240 })).toBe(null);
    // Too little room for both: the upper part keeps its smallest first, the lower one gives way.
    expect(ui.splitSize(200, { total: 300, minLower: 120, minUpper: 240 })).toBe(60);
  });
});

describe('panelRange (what an edge offers)', () => {
  it('names the smallest, largest and first size for the screen type', () => {
    expect(ui.panelRange('left', { width: 1920, height: 1080, cls: 'desktop', view: 'pro' })).toEqual({ min: 180, max: 400, auto: 236 });
    expect(ui.panelRange('left', { width: 1180, height: 820, cls: 'tablet', view: 'pro' })).toEqual({ min: 264, max: 708, auto: 264 });
    expect(ui.panelRange('right', { width: 1180, height: 820, cls: 'tablet', view: 'pro' })).toEqual({ min: 280, max: 708, auto: 320 });
    expect(ui.panelRange('keys', { width: 1024, height: 768, cls: 'tablet', view: 'pro' })).toEqual({ min: 120, max: 345, auto: 136 });
    expect(ui.panelRange('drums', { width: 1024, height: 768 })).toBe(null);
  });
});
