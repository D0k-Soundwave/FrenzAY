// SPDX-License-Identifier: GPL-3.0-or-later
// A test tool, not part of the app. The bars of the Write screen measured as each bar's own check measures them
// (play-bar-fold, toolbar-fold, write-bar-fold and layout-fit's menu bar), and the controls left past the window
// (layout.md 3.1, 3.4, 8.2), and text cut off. One place for the Text size check and any later size check.
//
// Centres (layout.md 3.4, exact alignment): at Normal (the app root not zoomed) centres are compared to a hundredth
// of a pixel and must be equal. Under a zoom (a Text size other than Normal, or Automatic's growth) the browser lays
// the page out on its own grid of 1/64 px and places a zoomed box on half of it, so two exact centres can differ by
// 1/128 px (0.0078125) [M: Chromium, 22 December 2026]; the check then compares at the browser's grid: under 1/64 px
// is the same line (design ruling R1, 22 December 2026).
/* global document, window, getComputedStyle */
'use strict';

const GRID = 1 / 64;

const BARS = [
  // The play bar: its children, exact.
  { name: 'play-bar', row: '#app .transport', items: 'children', exact: true },
  // The Pro editor toolbar: its controls, under 0.05 px apart (toolbar-fold.spec.js).
  { name: 'pro-toolbar', row: '.editor-pro > .toolbar', items: 'button, select, input, .segments', exact: false },
  // The Simple Write bar: its controls and the block head, exact.
  { name: 'simple-write-bar', row: '.write-bar', items: 'button, select, input, .segments, .block-head', exact: true },
  // The menu bar: its controls (layout-fit.spec.js).
  { name: 'menu-bar', row: '#app .menubar', items: 'button, select, input', exact: true, noEdge: true },
];

// Each bar shown: how far it runs past its own edge, its items past the edge, its centres' spread and the scale the
// app is drawn at.
const measureBars = (page) => page.evaluate((bars) => {
  const scale = Number(document.getElementById('app').getAttribute('data-scale')) || 1;
  const out = [];
  for (const b of bars) {
    const row = document.querySelector(b.row);
    if (!row) continue;
    const contents = !row.getClientRects().length && getComputedStyle(row).display === 'contents';
    if (!row.getClientRects().length && !contents) continue;
    const rb = (contents ? row.closest('.menubar') || row.parentElement : row).getBoundingClientRect();
    let els;
    if (b.items === 'children') els = [...row.children].filter((e) => e.getClientRects().length && !e.matches('.grow, .gap') && e.getBoundingClientRect().width > 2);
    else {
      els = [...row.querySelectorAll(b.items)].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2; });
      els = els.filter((e) => !els.some((o) => o !== e && o.contains(e)));
    }
    const kids = [...row.children].filter((e) => e.getClientRects().length && e.getBoundingClientRect().width > 2);
    const outside = b.noEdge ? [] : kids.filter((e) => { const r = e.getBoundingClientRect(); return r.left < rb.left - 0.5 || r.right > rb.right + 0.5; })
      .map((e) => e.getAttribute('data-fold') || e.getAttribute('data-help') || e.className);
    const centres = els.map((e) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; });
    const rounded = centres.map((c) => Math.round(c * 100) / 100);
    const spread = centres.length ? Math.round((Math.max(...rounded) - Math.min(...rounded)) * 100) / 100 : 0;
    const raw = centres.length ? Math.max(...centres) - Math.min(...centres) : 0;
    out.push({ name: b.name, scale, over: contents || b.noEdge ? 0 : row.scrollWidth - row.clientWidth, outside, spread, raw, exact: b.exact, count: els.length,
      detail: els.map((e, i) => (e.getAttribute('data-fold') || e.getAttribute('data-help') || e.className) + ' c=' + rounded[i]).join(' | ') });
  }
  return out;
}, BARS);

// Whether a bar's centres are one line: exact at Normal, at the browser's grid under a zoom, under 0.05 px for the
// bars whose own check allows that.
function oneLine(m) {
  if (!m.exact) return m.raw < 0.05;
  if (m.scale === 1) return m.spread === 0;
  return m.raw < GRID;
}

// The faults of one measure, in words (empty when the bar is right).
function barFaults(m, tag) {
  const bad = [];
  if (m.over > 0.5) bad.push(tag + ' ' + m.name + ' runs ' + m.over + ' px past its edge');
  if (m.outside.length) bad.push(tag + ' ' + m.name + ' past the edge: ' + m.outside.join(', '));
  if (!oneLine(m)) bad.push(tag + ' ' + m.name + ' centres ' + m.spread + ' px apart (raw ' + m.raw + ', scale ' + m.scale + '): ' + m.detail);
  return bad;
}

// Every control on the page that is shown and lies past the window, not inside a scrolling area (layout.md 8.2). A
// scrolling area is the first ancestor that clips the control and holds more than it shows, whether the browser
// scrolls it or the view's own code does (the drum view, the time bar). A control inside a closed More or a folded
// row is not shown, so it is not counted.
const cutOff = (page) => page.evaluate(() => {
  const W = window.innerWidth, H = window.innerHeight;
  const scrolls = (e, r) => {
    for (let p = e.parentElement; p && p.id !== 'app'; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
      const q = p.getBoundingClientRect();
      if (r.left >= q.left - 0.5 && r.right <= q.right + 0.5 && r.top >= q.top - 0.5 && r.bottom <= q.bottom + 0.5) continue;
      return p.scrollWidth > p.clientWidth + 1 || p.scrollHeight > p.clientHeight + 1;
    }
    return false;
  };
  const out = [];
  document.querySelectorAll('#app button, #app input, #app select, #app [role="slider"], #app .readout').forEach((e) => {
    if (!e.getClientRects().length) return;
    const r = e.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    if (getComputedStyle(e).visibility === 'hidden') return;
    if (r.left >= -0.5 && r.top >= -0.5 && r.right <= W + 0.5 && r.bottom <= H + 0.5) return;
    if (scrolls(e, r)) return;
    out.push((e.getAttribute('data-help') || e.getAttribute('aria-label') || e.className) + ' at ' + Math.round(r.left) + ',' + Math.round(r.top) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
  });
  return out;
});

// Text that is cut off (ruling of 22 December 2026: clipped text counts as not fitting): an element shown in the app
// whose own words run past its box while the box clips them (overflow not visible), and no scroll area holds them.
// The one shortening the design asks for is left out: words that end with dots and show in full on hover (the song
// title, layout.md 3), which carry their whole text as their hover words (data-help-tip).
// within: a selector of the areas looked in (default: the whole app).
const clippedText = (page, within) => page.evaluate((sel) => {
  const out = [];
  const seen = new Set();
  document.querySelectorAll(sel ? sel.split(',').map((x) => x.trim() + ' *').join(', ') : '#app *').forEach((e) => {
    if (seen.has(e)) return;
    seen.add(e);
    if (!e.getClientRects().length) return;
    const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim());
    if (!own) return;
    const cs = getComputedStyle(e);
    if (cs.visibility === 'hidden') return;
    if (cs.overflowX === 'visible' && cs.overflowY === 'visible') return;
    if (/(auto|scroll)/.test(cs.overflowX + cs.overflowY)) return;
    const wide = cs.overflowX !== 'visible' && e.scrollWidth > e.clientWidth + 1;
    const tall = cs.overflowY !== 'visible' && e.scrollHeight > e.clientHeight + 1;
    if (!wide && !tall) return;
    const full = (e.textContent || '').trim();
    const tipOf = (x) => (x && (x.getAttribute('data-help-tip') || x.getAttribute('title'))) || '';
    const hover = tipOf(e) || tipOf(e.closest('[data-help-tip], [title]'));
    if (cs.textOverflow === 'ellipsis' && hover && hover.indexOf(full) !== -1) return;
    for (let p = e.parentElement; p && p.id !== 'app'; p = p.parentElement) {
      const ps = getComputedStyle(p);
      if (/(auto|scroll)/.test(ps.overflowX + ps.overflowY) && (p.scrollWidth > p.clientWidth + 1 || p.scrollHeight > p.clientHeight + 1)) return;
    }
    out.push((e.getAttribute('data-help') || e.className || e.tagName.toLowerCase()) + ' "' + full.slice(0, 30) + '" ' + e.scrollWidth + '>' + e.clientWidth + (tall ? ' tall ' + e.scrollHeight + '>' + e.clientHeight : ''));
  });
  return out;
}, within || null);
// The bars that fold (the play bar, the menu bar, the Pro toolbar, the drum header) and the status bar: where words
// cut off must fold (or end with dots and show whole on hover, as the song title does). The Simple Write bar's
// Backing line has its own way of giving room (src/ui/backing.js) and is measured apart.
const BAR_AREAS = '#app .transport, #app .menubar, .editor-pro > .toolbar, #app .drum-head, #app .status';

module.exports = { GRID, BARS, BAR_AREAS, measureBars, oneLine, barFaults, cutOff, clippedText };
