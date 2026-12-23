// SPDX-License-Identifier: GPL-3.0-or-later
// A test tool, not part of the app. The window-size check of docs/design/layout.md section 8 for one screen: the
// main screens it walks, and three measures that bar-measure.js does not hold (rows found on any screen, text labels
// on top of each other, the work area's minimum). The bars of the Write screen, controls past the window and words
// cut off are measured by bar-measure.js, the one place for them.
/* global document, window, getComputedStyle */
'use strict';

// The main screens of layout.md 8.1, each as the store state that shows it. Pro's Write in Timeline, Classic and
// Standard, and each display of Classic and Standard (Timeline draws its own tracks, so it has no display choice).
const DISPLAYS = ['tracker', 'roll', 'notation', 'tab', 'split'];
const SCREENS = [
  ...['write', 'sounds', 'song', 'share'].map((stage) => ({ id: 'simple-' + stage, view: 'simple', state: { stage } })),
  { id: 'pro-write-timeline', view: 'pro', state: { stage: 'write', proLayout: 'timeline' } },
  ...['classic', 'standard'].flatMap((layout) => DISPLAYS.map((mode) => ({
    id: 'pro-write-' + layout + '-' + mode, view: 'pro', state: { stage: 'write', proLayout: layout, displayMode: mode },
  }))),
  ...['sound', 'chords', 'arrange', 'convert', 'polish', 'export'].map((stage) => ({ id: 'pro-' + stage, view: 'pro', state: { stage } })),
];

// Rows of controls anywhere on the screen (layout.md 3.4: every control in a row shares one centre line, in every bar
// of the app). A row is a box laid out as one line of items centred across it (flex, row, no wrap, align-items
// center) that holds two or more controls as its own items. Their centres must be equal: exact (to a hundredth of a
// pixel) where the app is not zoomed, under the browser's 1/64 px grid where it is (bar-measure.js, ruling R1).
const CONTROL = 'button, select, input:not([type="hidden"]), .segments, .readout, [role="slider"]';
const rowFaults = (page) => page.evaluate((control) => {
  const scale = Number(document.getElementById('app').getAttribute('data-scale')) || 1;
  const zoomed = scale !== 1 || window.devicePixelRatio % 1 !== 0;
  const out = [];
  let rows = 0;
  document.querySelectorAll('#app *').forEach((row) => {
    if (!row.children.length || !row.getClientRects().length) return;
    const cs = getComputedStyle(row);
    if (!/flex/.test(cs.display) || !/^row/.test(cs.flexDirection) || cs.flexWrap !== 'nowrap' || cs.alignItems !== 'center') return;
    if (cs.visibility === 'hidden') return;
    const items = [...row.children].filter((e) => {
      if (!e.matches(control) || !e.getClientRects().length) return false;
      const r = e.getBoundingClientRect();
      return r.width > 2 && r.height > 2 && getComputedStyle(e).visibility !== 'hidden';
    });
    if (items.length < 2) return;
    rows++;
    const centres = items.map((e) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; });
    const raw = Math.max(...centres) - Math.min(...centres);
    const spread = Math.round(raw * 100) / 100;
    if (zoomed ? raw >= 1 / 64 : spread !== 0) {
      const name = (e) => e.getAttribute('data-help') || e.getAttribute('aria-label') || String(e.className).split(' ')[0] || e.tagName.toLowerCase();
      out.push({ row: (row.getAttribute('data-help') || String(row.className).split(' ').slice(0, 2).join('.') || row.tagName.toLowerCase()), spread, raw, items: items.map((e, i) => name(e) + ' c=' + Math.round(centres[i] * 100) / 100).join(' | ') });
    }
  });
  return { rows, faults: out };
}, CONTROL);

// Text labels on top of each other (layout.md 3.3, 8.2): the boxes of the words of two different elements, neither
// inside the other, that cross by more than half a pixel each way where both can be seen (the topmost thing at the
// middle of the crossing is one of them). Words inside a scroll area are measured where they are drawn, clipped to it.
const overlaps = (page) => page.evaluate(() => {
  const W = window.innerWidth, H = window.innerHeight;
  const boxes = [];
  // Hit-testing finds a word only where it can be seen: every element takes the pointer for the measure (a ruler's
  // labels let it through), and the rule is taken off again before the page goes on.
  const force = document.createElement('style');
  force.textContent = '#app, #app * { pointer-events: auto !important; }';
  document.head.appendChild(force);
  const seenAt = (e, x, y) => { const top = document.elementFromPoint(x, y); return !!top && (e === top || e.contains(top) || top.contains(e)); };
  const walker = document.createTreeWalker(document.getElementById('app'), 4);
  const range = document.createRange();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.nodeValue.trim()) continue;
    const e = n.parentElement;
    if (!e || e.closest('svg, [hidden], [aria-hidden="true"]') || !e.getClientRects().length) continue;
    const cs = getComputedStyle(e);
    if (cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
    range.selectNodeContents(n);
    // The words' boxes, clipped by every box above them that clips (a scroll area, a row that hides its spill).
    let clip = { left: 0, top: 0, right: W, bottom: H };
    for (let p = e; p && p.id !== 'app'; p = p.parentElement) {
      const ps = getComputedStyle(p);
      if (ps.overflowX === 'visible' && ps.overflowY === 'visible') continue;
      const q = p.getBoundingClientRect();
      clip = { left: Math.max(clip.left, q.left), top: Math.max(clip.top, q.top), right: Math.min(clip.right, q.right), bottom: Math.min(clip.bottom, q.bottom) };
    }
    [...range.getClientRects()].forEach((r) => {
      // The glyphs' core: a text box is the font's whole height, taller than the line it sits on, so two lines one
      // under the other touch by a pixel. 15% off the top and the bottom leaves the letters themselves.
      const inset = r.height * 0.15;
      const b = { left: Math.max(r.left, clip.left), top: Math.max(r.top + inset, clip.top), right: Math.min(r.right, clip.right), bottom: Math.min(r.bottom - inset, clip.bottom) };
      // A word covered at its middle (by a dialog, a drawer or a menu over it) is not seen, so it overlaps nothing.
      if (b.right - b.left > 1 && b.bottom - b.top > 1 && seenAt(e, (b.left + b.right) / 2, (b.top + b.bottom) / 2)) boxes.push({ e, b, text: n.nodeValue.trim().slice(0, 24) });
    });
  }
  const out = [];
  const seen = new Set();
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], c = boxes[j];
      if (a.e === c.e || a.e.contains(c.e) || c.e.contains(a.e)) continue;
      const w = Math.min(a.b.right, c.b.right) - Math.max(a.b.left, c.b.left);
      const h = Math.min(a.b.bottom, c.b.bottom) - Math.max(a.b.top, c.b.top);
      if (w <= 0.5 || h <= 0.5) continue;
      const x = Math.max(a.b.left, c.b.left) + w / 2, y = Math.max(a.b.top, c.b.top) + h / 2;
      if (!seenAt(a.e, x, y) && !seenAt(c.e, x, y)) continue;
      const key = a.text + '|' + c.text;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push('"' + a.text + '" and "' + c.text + '" at ' + Math.round(x) + ',' + Math.round(y) + ' (' + Math.round(w * 10) / 10 + ' x ' + Math.round(h * 10) / 10 + ')');
    }
  }
  force.remove();
  return out;
});

// The work area and its minimum (layout.md 2): the rows of the Pro tracker in sight and the Simple roll's height
// and the work area's width, as drawn now. Which minimum applies is the spec's to say.
const workArea = (page) => page.evaluate(() => {
  const shown = (sel) => [...document.querySelectorAll(sel)].find((e) => e.getClientRects().length && e.getBoundingClientRect().height > 0);
  const out = {};
  const t = shown('.tracker');
  if (t) {
    const box = t.getBoundingClientRect();
    const head = t.querySelector('.tracker-head');
    const top = head ? head.getBoundingClientRect().bottom : box.top;
    out.trackerRows = [...t.querySelectorAll('.tracker-row')].filter((r) => { const q = r.getBoundingClientRect(); return q.top >= top - 0.5 && q.bottom <= box.bottom + 0.5; }).length;
  }
  const roll = shown('.roll');
  if (roll) out.rollHeight = Math.round(roll.getBoundingClientRect().height * 100) / 100;
  const ed = shown('.editor') || shown('.write-stage');
  if (ed) out.width = Math.round(ed.getBoundingClientRect().width * 100) / 100;
  return out;
});

module.exports = { SCREENS, DISPLAYS, rowFaults, overlaps, workArea };
