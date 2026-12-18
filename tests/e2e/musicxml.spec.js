// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NOT-010, PLT-019; roadmap M4.10. MusicXML in a real browser: the
// group loads on first use, the browser's own DOMParser reads the test
// score as the unit tests' XML reader does, a song written and read back
// keeps its notes, and XML that is not well formed is refused (the browser
// marks it its own way).
'use strict';
const fs = require('fs');
const path = require('path');
const { test, expect, expectMessage } = require('../helpers/clean-page.js');

const score = fs.readFileSync(path.join(__dirname, '..', 'golden', 'musicxml', 'voice-piano-drums.musicxml'), 'utf8');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

test('MusicXML loads on first use and reads, writes and refuses with the browser\'s own XML reader', async ({ page }) => {
  expectMessage({ browser: 'firefox', kind: 'console error', optional: true, pattern: /XML Parsing Error: mismatched tag/, why: 'the test hands the reader damaged XML to see it refused, and Firefox writes its own parse error on some machines (the GitHub runner\'s does not)' });
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  expect(await page.evaluate(() => !!(window.App.formats && window.App.formats.importMusicXML))).toBe(false);
  await page.evaluate(() => window.App.load('musicxml'));
  const got = await page.evaluate((text) => {
    const F = window.App.formats;
    const bytes = (s) => new TextEncoder().encode(s);
    const line = (song) => {
      const out = [];
      let at = 0;
      song.positions.forEach((pi) => {
        const p = song.patterns[pi];
        ['tune', 'chords', 'bass'].forEach((k) => (p.parts[k] || []).forEach((n) => out.push(k + ' ' + (at + n.row) + ':' + n.length + ':' + n.note)));
        (p.parts.drums || []).forEach((h) => out.push('drums ' + (at + h.row) + ':' + h.drum));
        at += p.rows;
      });
      return out.sort();
    };
    const r = F.importMusicXML(bytes(text));
    const back = F.importMusicXML(F.exportMusicXML(r.song).bytes);
    const packed = F.importMusicXML(F.exportMusicXML(r.song, { packed: true }).bytes);
    return {
      ok: r.ok,
      parts: r.report.parts,
      tune: line(r.song).filter((x) => x.startsWith('tune')),
      same: JSON.stringify(line(back.song)) === JSON.stringify(line(r.song)),
      packed: JSON.stringify(line(packed.song)) === JSON.stringify(line(r.song)),
      broken: F.importMusicXML(bytes('<?xml version="1.0"?><score-partwise><part-list></score-partwise>')).id
    };
  }, score);
  expect(got.ok).toBe(true);
  expect(got.parts.chords).toEqual([{ name: 'Piano', staff: 1 }]);
  expect(got.tune).toEqual(['tune 0:4:74', 'tune 16:4:66', 'tune 4:2:71', 'tune 6:2:69', 'tune 8:8:67']);
  expect(got.same).toBe(true);
  expect(got.packed).toBe(true);
  expect(got.broken).toBe('musicxml.refuse.broken');
});
