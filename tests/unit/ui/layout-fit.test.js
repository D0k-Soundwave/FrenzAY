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
    const r = ui.fitPanels(on(1440, 560, 'desktop'));
    expect(r.panels.bottom).toBe('collapsed');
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
