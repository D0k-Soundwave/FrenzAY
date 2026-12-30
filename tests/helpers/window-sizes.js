// SPDX-License-Identifier: GPL-3.0-or-later
// A test tool, not part of the app. The window sizes of docs/design/layout.md section 8.1 (12 of its 14), as the page sees
// them (CSS pixels). The three browser-zoom cases are 1920 x 1080 at 125%, 150% and 200%: the window then has
// 1536 x 864, 1280 x 720 and 960 x 540 CSS pixels at a device pixel ratio of 1.25, 1.5 and 2 [C: 1920 / 1.25 =
// 1536, 1080 / 1.25 = 864; 1920 / 1.5 = 1280, 1080 / 1.5 = 720; 1920 / 2 = 960, 1080 / 2 = 540]. A touch size is
// a tablet or a phone held sideways (UIX-001); the others are a desktop with a mouse.
/* global document */
'use strict';

const SIZES = [
  { id: 'desktop-1280x720', width: 1280, height: 720 },
  { id: 'desktop-1366x768', width: 1366, height: 768 },
  { id: 'desktop-1440x900', width: 1440, height: 900 },
  { id: 'desktop-1536x864', width: 1536, height: 864 },
  { id: 'desktop-1920x1080', width: 1920, height: 1080 },
  { id: 'desktop-2560x1440', width: 2560, height: 1440 },
  { id: 'zoom125-1920x1080', width: 1536, height: 864, scale: 1.25 },
  { id: 'zoom150-1920x1080', width: 1280, height: 720, scale: 1.5 },
  { id: 'zoom200-1920x1080', width: 960, height: 540, scale: 2 },
  // The two phone sizes (844 x 390, 932 x 430) are gone: phones are not supported and see only the "needs a tablet or
  // a computer" screen (UIX-001; D0k, 29 December 2026), tested in turn-screen-responsive.spec.js.
  { id: 'tablet-1024x768', width: 1024, height: 768, touch: true },
  { id: 'tablet-1180x820', width: 1180, height: 820, touch: true },
  { id: 'tablet-1366x1024', width: 1366, height: 1024, touch: true },
];

// The options for test.use() at one size.
function useFor(size) {
  return {
    viewport: { width: size.width, height: size.height },
    deviceScaleFactor: size.scale || 1,
    hasTouch: !!size.touch,
    isMobile: !!size.touch,
  };
}

// The screen type the app chose for the page now ('desktop' or 'tablet'; nothing is laid out as a phone, UIX-001). A
// window under 600 px tall is a tablet whatever its pointer, so 1920 x 1080 at 200% is one.
function layoutOf(page) {
  return page.evaluate(() => document.getElementById('app').getAttribute('data-layout'));
}
// Settings are a window except where the page is laid out as a phone, which shows them as pages of its own
// (menu-settings-pages-phone.spec.js).
async function skipSettingsPages(test, page) {
  test.skip(await layoutOf(page) === 'phone', 'laid out as a phone: Settings are its pages (menu-settings-pages-phone.spec.js)');
}

module.exports = { SIZES, useFor, layoutOf, skipSettingsPages };
