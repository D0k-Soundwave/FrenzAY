// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-001, UIX-002, UIX-010. Spec: docs/14-responsive-ui.md section 1.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { layoutFor, BREAKPOINTS, MIN_TARGET } = load('src/ui/layout.js').ui;

describe('breakpoints', () => {
  it('exports the documented breakpoints and target sizes', () => {
    expect(BREAKPOINTS).toEqual({ tablet: 768, desktop: 1280 });
    expect(MIN_TARGET).toEqual({ fine: 28, coarse: 44 });
  });
});

describe('the drum boxes as a tab (UIX-039, D0k 23 December 2026)', () => {
  // Below 600 CSS px tall the Simple drum boxes fold into a tab beside the roll, so the roll keeps its room; at 600
  // and over they sit under the roll.
  it.each([
    [960, 540, 'fine', true],
    [1280, 599, 'fine', true],
    [1280, 600, 'fine', false],
    [1280, 720, 'fine', false],
    [1024, 768, 'coarse', false],
    [1024, 540, 'coarse', true],
  ])('%ix%i (%s): tab %s', (width, height, pointer, tab) => {
    expect(layoutFor({ width, height, pointer }).drumsTab).toBe(tab);
  });
  it('the rule reads the sideways height', () => {
    expect(layoutFor({ width: 540, height: 960, pointer: 'fine' }).drumsTab).toBe(true);
  });
});

describe('two layouts: nothing is laid out as a phone (UIX-001, D0k 29 December 2026)', () => {
  // A computer window from 1280 wide and 600 tall is a desktop; every other window and every touch-only screen is a
  // tablet. A window under 600 tall that was a phone's before is the tablet's now.
  it.each([
    [960, 540, 'fine', 'tablet'],
    [1920, 599, 'fine', 'tablet'],
    [1280, 599, 'fine', 'tablet'],
    [1280, 600, 'fine', 'desktop'],
    [1024, 599, 'coarse', 'tablet'],
    [1024, 600, 'coarse', 'tablet'],
    [1279, 600, 'fine', 'tablet'],
    [844, 390, 'coarse', 'tablet'],
    [700, 400, 'fine', 'tablet'],
    [390, 844, 'coarse', 'tablet'],
  ])('%ix%i (%s) is %s', (width, height, pointer, cls) => {
    expect(layoutFor({ width, height, pointer }).cls).toBe(cls);
  });
  it('no size, pointer or screen gives the phone class', () => {
    for (const width of [320, 390, 480, 600, 720, 768, 844, 960, 1024, 1280, 1920]) {
      for (const height of [320, 390, 430, 480, 540, 600, 768, 1080]) {
        for (const env of [{ pointer: 'fine' }, { pointer: 'coarse' }, { pointer: 'coarse', anyFine: true }, { pointer: 'coarse', screenShort: 412 }]) {
          expect(layoutFor(Object.assign({ width, height }, env)).cls, width + 'x' + height + ' ' + JSON.stringify(env)).not.toBe('phone');
        }
      }
    }
  });
  it('a mouse window under 600 tall keeps the mouse target size', () => {
    expect(layoutFor({ width: 960, height: 540, pointer: 'fine' }).minTarget).toBe(28);
  });
});

describe('a phone sees only "{app} needs a tablet or a computer" (UIX-001; ruling of 29 December 2026)', () => {
  // A touch-only device whose screen, not page, has a short side under 480 CSS px.
  it.each([
    [844, 390, 412],
    [932, 430, 430],
    [390, 844, 412],
    [740, 360, 360],
  ])('a %ix%i page on a screen %i short', (width, height, screenShort) => {
    const l = layoutFor({ width, height, pointer: 'coarse', screenShort });
    expect(l.turn).toBe('device');
    expect(l.shut).toBe(true);
  });
  it('the screen decides, not the page: a 7-inch tablet whose page is under 480 tall is a tablet', () => {
    const l = layoutFor({ width: 1024, height: 470, pointer: 'coarse', screenShort: 600 });
    expect(l.cls).toBe('tablet');
    expect(l.turn).toBe(null);
    expect(l.shut).toBe(false);
    expect(layoutFor({ width: 1024, height: 600, pointer: 'coarse', screenShort: 480 }).turn).toBe(null);
    expect(layoutFor({ width: 1024, height: 600, pointer: 'coarse', screenShort: 479 }).turn).toBe('device');
  });
  it('with no screen given, the short side of the page stands for it', () => {
    expect(layoutFor({ width: 844, height: 390, pointer: 'coarse' }).turn).toBe('device');
    expect(layoutFor({ width: 1024, height: 600, pointer: 'coarse' }).turn).toBe(null);
  });
  it('a computer is never shown it: a small screen with a mouse or a touch laptop is a window', () => {
    expect(layoutFor({ width: 844, height: 390, pointer: 'fine', screenShort: 390 }).turn).not.toBe('device');
    expect(layoutFor({ width: 844, height: 390, pointer: 'coarse', anyFine: true, screenShort: 390 }).turn).not.toBe('device');
  });
});

describe('a mouse window under the floor is shown "make the window bigger" (UIX-001; ruling of 29 December 2026)', () => {
  const { FLOOR } = load('src/ui/layout.js').ui;
  it('the floor is the measured smallest size the tablet layout fits', () => {
    expect(FLOOR).toEqual({ width: 308, height: 220 });
  });
  it('under it either way the window words are shown over the hidden app; at it the app is shown', () => {
    for (const [width, height] of [[FLOOR.width - 1, FLOOR.height], [1440, FLOOR.height - 1], [FLOOR.width - 1, FLOOR.height - 1]]) {
      const l = layoutFor({ width, height, pointer: 'fine' });
      expect(l.turn, width + 'x' + height).toBe('small');
      expect(l.shut).toBe(true);
      expect(l.upright).toBe(false);
    }
    const at = layoutFor({ width: FLOOR.width, height: FLOOR.height, pointer: 'fine' });
    expect(at.turn).toBe(null);
    expect(at.shut).toBe(false);
    expect(at.cls).toBe('tablet');
  });
  it('a touch-only tablet is never sent to the window words, however small its page', () => {
    expect(layoutFor({ width: 700, height: 380, pointer: 'coarse', screenShort: 600 }).turn).toBe(null);
    expect(layoutFor({ width: 700, height: 380, pointer: 'coarse', screenShort: 600 }).cls).toBe('tablet');
  });
});

describe('layoutFor', () => {
  it.each([
    [1440, 900, 'fine', 'desktop'],
    [1366, 768, 'fine', 'desktop'],
    [1280, 720, 'fine', 'desktop'],
    [1279, 800, 'fine', 'tablet'],
    [1024, 768, 'coarse', 'tablet'],
    [1366, 1024, 'coarse', 'tablet'],
    [1920, 1080, 'coarse', 'tablet'],
    [768, 1024, 'coarse', 'tablet'],
    [767, 1024, 'coarse', 'tablet'],
  ])('%ix%i (%s) is %s', (width, height, pointer, cls) => {
    expect(layoutFor({ width, height, pointer }).cls).toBe(cls);
  });

  it('desktop docks both side panels and shows the mixer dock', () => {
    const l = layoutFor({ width: 1440, height: 900, pointer: 'fine' });
    expect(l.panels).toEqual({ left: 'docked', right: 'docked', bottom: 'dock' });
    expect(l.nav).toBe('tabs-top');
    expect(l.noteEntry).toBe('computer');
    // Simple view is the default on every device (BGN-001).
    expect(l.defaultView).toBe('simple');
    expect(l.minTarget).toBe(28);
  });

  it('a narrower desktop starts with the project panel folded to its rail, as the 1366 board shows', () => {
    expect(layoutFor({ width: 1366, height: 768, pointer: 'fine' }).panels).toEqual({ left: 'rail', right: 'docked', bottom: 'collapsed' });
    expect(layoutFor({ width: 1439, height: 900, pointer: 'fine' }).panels.left).toBe('rail');
    expect(layoutFor({ width: 1440, height: 900, pointer: 'fine' }).panels.left).toBe('docked');
    expect(layoutFor({ width: 1920, height: 1080, pointer: 'fine' }).panels.left).toBe('docked');
  });

  it('desktop collapses the mixer by default on short screens', () => {
    expect(layoutFor({ width: 1366, height: 768, pointer: 'fine' }).panels.bottom).toBe('collapsed');
    expect(layoutFor({ width: 1366, height: 800, pointer: 'fine' }).panels.bottom).toBe('dock');
  });

  it('tablet uses drawers, a mixer sheet and the touch keyboard', () => {
    const l = layoutFor({ width: 1024, height: 768, pointer: 'coarse' });
    expect(l.panels).toEqual({ left: 'drawer', right: 'drawer', bottom: 'sheet' });
    expect(l.nav).toBe('tabs-top');
    expect(l.noteEntry).toBe('touch-keyboard');
    expect(l.defaultView).toBe('simple');
    expect(l.minTarget).toBe(44);
  });

  it('sideways only: a screen taller than wide gets the turn screen and the layout it has when turned (UIX-021, BN)', () => {
    const up = layoutFor({ width: 768, height: 1024, pointer: 'coarse' });
    const side = layoutFor({ width: 1024, height: 768, pointer: 'coarse' });
    expect(up.upright).toBe(true);
    expect(up.turn).toBe('tablet');
    expect(up.shut).toBe(true);
    expect(side.upright).toBe(false);
    expect(side.turn).toBe(null);
    expect(side.shut).toBe(false);
    // Turning back changes nothing under the screen: the same layout either way.
    for (const k of ['cls', 'nav', 'noteEntry', 'orientation']) expect(up[k], k).toBe(side[k]);
    expect(up.panels).toEqual(side.panels);
    expect(layoutFor({ width: 768, height: 1024, pointer: 'coarse' }).turn).toBe('tablet');
    expect(layoutFor({ width: 820, height: 1180, pointer: 'coarse' }).turn).toBe('tablet');
    expect(layoutFor({ width: 700, height: 1000, pointer: 'fine' }).turn).toBe('window');
    expect(layoutFor({ width: 1000, height: 1000, pointer: 'fine' }).turn).toBe('window');
    // A square window counts as upright; under the floor (308 x 220) a window is asked to be bigger, not turned.
    expect(layoutFor({ width: 900, height: 900, pointer: 'fine' }).turn).toBe('window');
    expect(layoutFor({ width: 300, height: 300, pointer: 'fine' }).turn).toBe('small');
    expect(layoutFor({ width: 1440, height: 900, pointer: 'fine' }).turn).toBe(null);
    // Every layout reads as sideways.
    expect(layoutFor({ width: 1000, height: 1300, pointer: 'fine' }).orientation).toBe('landscape');
  });

  it('a touch laptop (a fine pointer too) at desktop width keeps the desktop, with 44 px targets', () => {
    const l = layoutFor({ width: 1440, height: 900, pointer: 'coarse', anyFine: true });
    expect(l.cls).toBe('desktop');
    expect(l.minTarget).toBe(44);
  });

  it('shows every channel outside the phone layout', () => {
    expect(layoutFor({ width: 1024, height: 768, pointer: 'coarse' }).channelsVisible).toBe('all');
    expect(layoutFor({ width: 1440, height: 900, pointer: 'fine' }).channelsVisible).toBe('all');
  });

  it('applies saved user overrides for the current class only', () => {
    const overrides = { desktop: { left: 'rail' }, phone: { bottom: 'hidden' } };
    expect(layoutFor({ width: 1440, height: 900, pointer: 'fine', overrides }).panels.left).toBe('rail');
    expect(layoutFor({ width: 1024, height: 768, pointer: 'coarse', overrides }).panels.left).toBe('drawer');
  });

  it('treats a missing pointer as fine and rejects bad sizes', () => {
    expect(layoutFor({ width: 1440, height: 900 }).minTarget).toBe(28);
    expect(() => layoutFor({ width: 0, height: 900 })).toThrow(RangeError);
    expect(() => layoutFor({ width: 1440, height: -1 })).toThrow(RangeError);
  });
});

// ---- panels remembered between visits (M4.5, UIX-010)
const { createPanelChoices, cleanPanelChoices } = load('src/ui/layout.js').ui;

// Settings as the platform layer gives them: get and set by key, both promises.
function fakeSettings(start, options) {
  const o = options || {};
  const held = new Map(Object.entries(start || {}));
  return {
    held,
    writes: 0,
    get(key) { return o.refuseRead ? Promise.reject(new Error('refused')) : Promise.resolve(held.has(key) ? held.get(key) : null); },
    set(key, value) {
      this.writes += 1;
      if (o.refuseWrite) return Promise.resolve(false);
      held.set(key, JSON.parse(JSON.stringify(value)));
      return Promise.resolve(true);
    },
  };
}
const docked = { left: 'docked', right: 'docked', bottom: 'dock' };

describe('cleanPanelChoices: whatever storage held, made safe', () => {
  it('keeps choices for the three layouts and the three panels', () => {
    const good = { desktop: { left: 'rail', bottom: 'collapsed' }, tablet: { right: 'drawer' }, phone: { bottom: 'sheet' } };
    expect(cleanPanelChoices(good)).toEqual(good);
  });
  it('drops everything else and never throws', () => {
    expect(cleanPanelChoices(null)).toEqual({});
    expect(cleanPanelChoices('rail')).toEqual({});
    expect(cleanPanelChoices([1, 2])).toEqual({});
    expect(cleanPanelChoices({ watch: { left: 'rail' }, desktop: 'rail', tablet: null })).toEqual({});
    expect(cleanPanelChoices({ desktop: { left: 7, top: 'rail', right: '', bottom: '<b>', middle: {} } })).toEqual({});
    expect(cleanPanelChoices({ desktop: { left: 'rail', right: 'x'.repeat(40) } })).toEqual({ desktop: { left: 'rail' } });
  });
  it('gives a copy', () => {
    const held = { desktop: { left: 'rail' } };
    const clean = cleanPanelChoices(held);
    clean.desktop.left = 'docked';
    expect(held.desktop.left).toBe('rail');
  });
});

describe('createPanelChoices: what the user chose for each panel, kept between visits', () => {
  it('starts with no choices, so every panel is as the layout gives it', () => {
    const choices = createPanelChoices(fakeSettings());
    expect(choices.overrides()).toEqual({});
    expect(layoutFor({ width: 1440, height: 900, overrides: choices.overrides() }).panels).toEqual(docked);
  });

  it('records only the panels that changed, for the layout they changed in, and saves them', async () => {
    const settings = fakeSettings();
    const choices = createPanelChoices(settings);
    expect(await choices.choose('desktop', docked, { left: 'rail', right: 'docked', bottom: 'dock' })).toBe(true);
    expect(choices.overrides()).toEqual({ desktop: { left: 'rail' } });
    expect(settings.held.get('panels')).toEqual({ version: 1, layouts: { desktop: { left: 'rail' } } });
    // A narrower desktop still starts with its mixer folded: only the project panel was chosen.
    expect(layoutFor({ width: 1366, height: 768, overrides: choices.overrides() }).panels).toEqual({ left: 'rail', right: 'docked', bottom: 'collapsed' });
    expect(layoutFor({ width: 1024, height: 768, pointer: 'coarse', overrides: choices.overrides() }).panels.left).toBe('drawer');
  });

  it('a later choice for the same panel replaces the earlier one; other panels and layouts are kept', async () => {
    const settings = fakeSettings();
    const choices = createPanelChoices(settings);
    await choices.choose('desktop', docked, { left: 'rail', right: 'docked', bottom: 'dock' });
    await choices.choose('desktop', { left: 'rail', right: 'docked', bottom: 'dock' }, { left: 'rail', right: 'docked', bottom: 'collapsed' });
    await choices.choose('tablet', { left: 'drawer', right: 'drawer', bottom: 'sheet' }, { left: 'drawer', right: 'drawer', bottom: 'hidden' });
    await choices.choose('desktop', { left: 'rail', right: 'docked', bottom: 'collapsed' }, { left: 'docked', right: 'docked', bottom: 'collapsed' });
    expect(choices.overrides()).toEqual({ desktop: { left: 'docked', bottom: 'collapsed' }, tablet: { bottom: 'hidden' } });
    expect(settings.held.get('panels').layouts).toEqual(choices.overrides());
  });

  it('a change that changes nothing is not saved', async () => {
    const settings = fakeSettings();
    const choices = createPanelChoices(settings);
    expect(await choices.choose('desktop', docked, docked)).toBe(true);
    expect(settings.writes).toBe(0);
  });

  it('the next visit finds the choices', async () => {
    const settings = fakeSettings();
    await createPanelChoices(settings).choose('desktop', docked, { left: 'rail', right: 'collapsed', bottom: 'dock' });
    const next = createPanelChoices(settings);
    expect(next.overrides()).toEqual({});
    expect(await next.load()).toEqual({ desktop: { left: 'rail', right: 'collapsed' } });
    expect(layoutFor({ width: 1440, height: 900, overrides: next.overrides() }).panels).toEqual({ left: 'rail', right: 'collapsed', bottom: 'dock' });
  });

  it('a choice made before the saved ones arrive wins over them, and the rest are kept', async () => {
    const settings = fakeSettings({ panels: { version: 1, layouts: { desktop: { left: 'rail', bottom: 'collapsed' } } } });
    const choices = createPanelChoices(settings);
    const loading = choices.load();
    choices.choose('desktop', { left: 'rail', right: 'docked', bottom: 'dock' }, { left: 'docked', right: 'collapsed', bottom: 'dock' });
    expect(await loading).toEqual({ desktop: { left: 'docked', bottom: 'collapsed', right: 'collapsed' } });
    await choices.saved();
    expect(settings.held.get('panels').layouts).toEqual({ desktop: { left: 'docked', bottom: 'collapsed', right: 'collapsed' } });
  });

  it('when the browser keeps nothing, choices last for this visit and nothing fails', async () => {
    const settings = fakeSettings(null, { refuseRead: true, refuseWrite: true });
    const choices = createPanelChoices(settings);
    expect(await choices.load()).toEqual({});
    expect(await choices.choose('desktop', docked, { left: 'rail', right: 'docked', bottom: 'dock' })).toBe(false);
    expect(choices.overrides()).toEqual({ desktop: { left: 'rail' } });
  });

  it('a write that throws is reported as not kept, never thrown', async () => {
    const choices = createPanelChoices({ get: () => Promise.resolve(null), set: () => Promise.reject(new Error('full')) });
    expect(await choices.choose('desktop', docked, { left: 'rail', right: 'docked', bottom: 'dock' })).toBe(false);
    const broken = createPanelChoices({ get: () => { throw new Error('gone'); }, set: () => { throw new Error('gone'); } });
    expect(await broken.load()).toEqual({});
    expect(await broken.choose('desktop', docked, { left: 'rail', right: 'docked', bottom: 'dock' })).toBe(false);
  });

  it('reads nothing it cannot trust: an unknown version or a damaged entry is as if nothing was saved', async () => {
    expect(await createPanelChoices(fakeSettings({ panels: { version: 2, layouts: { desktop: { left: 'rail' } } } })).load()).toEqual({});
    expect(await createPanelChoices(fakeSettings({ panels: 'rail' })).load()).toEqual({});
    expect(await createPanelChoices(fakeSettings({ panels: { version: 1, layouts: { desktop: { left: 9, right: 'collapsed' } } } })).load()).toEqual({ desktop: { right: 'collapsed' } });
  });

  // A store that answers at once, as the platform layer's quick settings do.
  function fakeQuick(start, options) {
    const o = options || {};
    const held = new Map(Object.entries(start || {}));
    return {
      held,
      get(key) { if (o.throws) throw new Error('refused'); return held.has(key) ? held.get(key) : null; },
      set(key, value) { if (o.throws) throw new Error('refused'); if (o.refuse) return false; held.set(key, JSON.parse(JSON.stringify(value))); return true; },
    };
  }

  it('with a quick copy, the last visit\'s choices are known from the start, before anything is loaded', async () => {
    const settings = fakeSettings();
    const quick = fakeQuick();
    await createPanelChoices(settings, quick).choose('desktop', docked, { left: 'rail', right: 'docked', bottom: 'dock' });
    expect(quick.held.get('panels')).toEqual({ version: 1, layouts: { desktop: { left: 'rail' } } });
    expect(quick.held.get('panels')).toEqual(settings.held.get('panels'));
    const next = createPanelChoices(settings, quick);
    expect(next.overrides()).toEqual({ desktop: { left: 'rail' } });
    expect(await next.load()).toEqual({ desktop: { left: 'rail' } });
  });

  it('the settings proper are the record: where they differ from the quick copy they win, and the copy is put right', async () => {
    const settings = fakeSettings({ panels: { version: 1, layouts: { desktop: { left: 'docked', bottom: 'collapsed' } } } });
    const quick = fakeQuick({ panels: { version: 1, layouts: { desktop: { left: 'rail' } } } });
    const choices = createPanelChoices(settings, quick);
    expect(choices.overrides()).toEqual({ desktop: { left: 'rail' } });
    expect(await choices.load()).toEqual({ desktop: { left: 'docked', bottom: 'collapsed' } });
    expect(quick.held.get('panels').layouts).toEqual({ desktop: { left: 'docked', bottom: 'collapsed' } });
  });

  it('if the settings proper hold nothing, the quick copy stands', async () => {
    const quick = fakeQuick({ panels: { version: 1, layouts: { desktop: { right: 'collapsed' } } } });
    const choices = createPanelChoices(fakeSettings(), quick);
    expect(await choices.load()).toEqual({ desktop: { right: 'collapsed' } });
    const refused = createPanelChoices(fakeSettings(null, { refuseRead: true }), quick);
    expect(await refused.load()).toEqual({ desktop: { right: 'collapsed' } });
  });

  it('a choice counts as kept if either store kept it', async () => {
    const onlyQuick = createPanelChoices(fakeSettings(null, { refuseWrite: true }), fakeQuick());
    expect(await onlyQuick.choose('desktop', docked, { left: 'rail', right: 'docked', bottom: 'dock' })).toBe(true);
    const onlyRecord = createPanelChoices(fakeSettings(), fakeQuick(null, { refuse: true }));
    expect(await onlyRecord.choose('desktop', docked, { left: 'rail', right: 'docked', bottom: 'dock' })).toBe(true);
    const neither = createPanelChoices(fakeSettings(null, { refuseWrite: true }), fakeQuick(null, { refuse: true }));
    expect(await neither.choose('desktop', docked, { left: 'rail', right: 'docked', bottom: 'dock' })).toBe(false);
  });

  it('a quick copy that throws or holds rubbish is as if there were none', async () => {
    const settings = fakeSettings({ panels: { version: 1, layouts: { desktop: { left: 'rail' } } } });
    const throwing = createPanelChoices(settings, fakeQuick(null, { throws: true }));
    expect(throwing.overrides()).toEqual({});
    expect(await throwing.load()).toEqual({ desktop: { left: 'rail' } });
    expect(await throwing.choose('desktop', docked, { left: 'docked', right: 'collapsed', bottom: 'dock' })).toBe(true);
    expect(createPanelChoices(null, fakeQuick({ panels: 'rail' })).overrides()).toEqual({});
    expect(createPanelChoices(null, fakeQuick({ panels: { version: 9, layouts: { desktop: { left: 'rail' } } } })).overrides()).toEqual({});
  });

  it('works with no settings at all', async () => {
    const choices = createPanelChoices();
    expect(await choices.load()).toEqual({});
    expect(await choices.choose('desktop', docked, { left: 'rail', right: 'docked', bottom: 'dock' })).toBe(false);
    expect(choices.overrides()).toEqual({ desktop: { left: 'rail' } });
  });
});
