// SPDX-License-Identifier: GPL-3.0-or-later
// The instrument audition page tool (scripts/audition-scene-instruments.js),
// a measuring tool only: nothing of it is shipped. The page is built from
// two of the golden test songs set out as a scene songs folder under
// test-results/ (which git ignores) and opened from the folder, with no
// server. Proves every key of the page's table does what it says, and that
// the own part played solo sounds only its channel.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { execFileSync } = require('node:child_process');
const { test, expect } = require('../helpers/clean-page.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');

const ROOT = path.join(__dirname, '..', '..');
const HERE = path.join(ROOT, 'test-results', 'audition-tool-e2e');
const SONGS = [['moonlight.pt3', '4.10'], ['timeup.pt3', '4.60']];

// Built afresh once in each worker, in a folder of its own.
let made = null;
function built() {
  if (made) return made;
  const mine = path.join(HERE, String(process.pid));
  fs.rmSync(mine, { recursive: true, force: true });
  const out = path.join(mine, 'audition');
  const dir = path.join(mine, 'songs');
  fs.mkdirSync(path.join(dir, 'golden'), { recursive: true });
  const rows = ['group\tzxart_id\trating\tauthor_ids\tformat\ttitle\tfile\tsource'];
  SONGS.forEach(([file, rating], i) => {
    fs.copyFileSync(path.join(ROOT, 'tests', 'golden', 'pt3', file), path.join(dir, 'golden', file));
    rows.push(['golden', String(i + 1), rating, '0', 'PT3', file.replace('.pt3', ''), file, 'test song ' + (i + 1)].join('\t'));
  });
  fs.writeFileSync(path.join(dir, 'provenance.tsv'), rows.join('\n') + '\n');
  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'audition-scene-instruments.js'), dir, out], { stdio: 'pipe' });
  made = out;
  return out;
}

const silentChannel = (f, k) => f[2 * k] === 0 && f[2 * k + 1] === 0 && f[8 + k] === 0 && (f[7] & (1 << k)) !== 0 && (f[7] & (1 << (k + 3))) !== 0;

test.describe('instrument audition page, opened from the folder', () => {
  test.beforeEach(({}, info) => {
    test.skip(!/^folder-(chromium|firefox)$/.test(info.project.name), 'a dev tool: checked from the folder in Chromium and Firefox');
  });

  test('every key does what the table says', PLATFORM, async ({ page }) => {
    const out = built();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(pathToFileURL(path.join(out, 'index.html')).href);
    await page.evaluate(() => window.localStorage.clear());
    await page.reload();
    const st = () => page.evaluate(() => window.auditionState());
    // The lead category has the most sounds in these two songs.
    await page.locator('[data-cat="lead"]').click();
    let s = await st();
    expect(s.live).toBe(true);
    expect(s.cat).toBe('lead');
    // Choosing a category plays its first sound, its own part, solo.
    expect(s.way).toBe('own');
    const first = s.id;

    // 1: its own part, solo: only its channel, the others' registers silent.
    await page.keyboard.press('1');
    s = await st();
    expect(s.way).toBe('own');
    expect(s.status).toMatch(/^Its own part, on its own - channel [ABC] - bars \d+ to \d+ of /);
    expect(s.status).toContain('channel ' + 'ABC'[s.channel]);
    const frames = await page.evaluate(() => window.auditionFrames());
    expect(frames.length).toBe(s.frames);
    frames.forEach((f) => [0, 1, 2].filter((k) => k !== s.channel).forEach((k) => expect(silentChannel(f, k)).toBe(true)));
    await expect(page.locator('#status')).toHaveText(s.status);
    // It plays through the engine: the place in the part moves on.
    await expect.poll(async () => (await st()).frameIndex, { timeout: 5000 }).toBeGreaterThan(10);
    // 2 to 5: the song, the test part solo and with backing, the sweep.
    await page.keyboard.press('2');
    s = await st();
    expect([s.way, s.status.indexOf('Its own part, in the song - its channel ')]).toEqual(['own-song', 0]);
    await page.keyboard.press('3');
    expect((await st()).status).toBe('Test melody, on its own');
    await page.keyboard.press('4');
    expect((await st()).status).toBe('Test melody with backing');
    await page.keyboard.press('5');
    s = await st();
    expect(s.way).toBe('sweep');
    expect(s.status).toBe('Range sweep - note C1');
    expect(s.lit).toBe(24);
    await expect(page.locator('[data-way="sweep"]')).toHaveClass(/on/);
    // Space stops, and plays the last way again.
    await page.keyboard.press('Space');
    s = await st();
    expect([s.way, s.playing, s.status]).toEqual([null, null, '']);
    await page.keyboard.press('Space');
    expect((await st()).way).toBe('sweep');

    // Down and Up: next and back, each playing its own part.
    await page.keyboard.press('ArrowDown');
    s = await st();
    expect(s.at).toBe(1);
    expect(s.id === first).toBe(false);
    expect(s.way).toBe('own');
    await page.keyboard.press('ArrowUp');
    expect((await st()).id).toBe(first);

    // U: not sure, and stays; K: keep, and moves on; D: drop, and moves on.
    await page.keyboard.press('u');
    s = await st();
    expect([s.id, s.pick.choice]).toEqual([first, 'unsure']);
    await page.keyboard.press('k');
    s = await st();
    expect(s.at).toBe(1);
    expect(s.way).toBe('own');
    const second = s.id;
    await page.keyboard.press('k');
    await page.keyboard.press('d');
    s = await st();
    expect(s.at).toBe(3);
    await page.keyboard.press('ArrowUp');
    s = await st();
    expect(s.pick.choice).toBe('drop');
    // F1 to F5: stars.
    await page.keyboard.press('F4');
    expect((await st()).pick.stars).toBe(4);
    await page.keyboard.press('F2');
    expect((await st()).pick.stars).toBe(2);
    await expect(page.locator('[data-cat="lead"] small')).toContainText('2 kept');

    // - and =: the keyboard's octaves.
    const base = (await st()).base;
    await page.keyboard.press('Minus');
    expect((await st()).base).toBe(base - 12);
    await page.keyboard.press('Equal');
    s = await st();
    expect(s.base).toBe(base);
    await expect(page.locator('#octave')).toHaveText(/^C\d to C\d$/);

    // P: the computer keys play notes; D is then D#, held while pressed.
    await page.keyboard.press('p');
    expect((await st()).noteKeys).toBe(true);
    await page.keyboard.down('d');
    s = await st();
    expect(s.lit).toBe(base + 3);
    expect(s.status.indexOf('Note ')).toBe(0);
    await page.keyboard.up('d');
    s = await st();
    expect([s.playing, s.pick.choice]).toEqual([null, 'drop']);
    // [ and ]: good from and to, from the last note played.
    await page.keyboard.press('q');
    await page.keyboard.press('BracketLeft');
    expect((await st()).good.from).toBe(base + 12);
    await page.keyboard.press('2');
    await page.keyboard.press('BracketRight');
    expect((await st()).good.to).toBe(base + 13);
    // Hold note keeps it after the key is let go.
    await page.getByRole('button', { name: /^Hold note/ }).click();
    await page.keyboard.down('z');
    await page.keyboard.up('z');
    s = await st();
    expect([s.hold, s.lit, s.status.indexOf(', held') > 0]).toEqual([true, base, true]);
    await page.keyboard.press('z');
    expect((await st()).playing).toBe(null);
    await page.getByRole('button', { name: /^Hold note/ }).click();
    // Escape: the keys are commands again; 1 plays its own part.
    await page.keyboard.press('Escape');
    expect((await st()).noteKeys).toBe(false);
    await page.keyboard.press('1');
    expect((await st()).way).toBe('own');
    // H toggles Hold note.
    await page.keyboard.press('h');
    expect((await st()).hold).toBe(true);
    await page.keyboard.press('h');

    // C: Compare the kept leads (two): A, B, Same, Left and Right, N, Escape.
    await page.keyboard.press('c');
    s = await st();
    expect(s.compare.pair.a === s.compare.pair.b).toBe(false);
    expect([s.compare.pair.a, s.compare.pair.b].sort()).toEqual([first, second].sort());
    await page.keyboard.press('ArrowLeft');
    s = await st();
    expect(s.playing).toBe(s.compare.pair.a);
    expect(s.status).toMatch(/^A: .+ - Test melody, on its own$/);
    await page.keyboard.press('ArrowRight');
    s = await st();
    expect(s.playing).toBe(s.compare.pair.b);
    expect(s.status.indexOf('B: ')).toBe(0);
    await page.keyboard.press('n');
    expect((await st()).compare.what).toBe('note');
    await page.keyboard.press('ArrowLeft');
    expect((await st()).status).toMatch(/^A: .+ - Note C4$/);
    await page.keyboard.press('b');
    s = await st();
    expect(s.compare.picks).toBe(1);
    expect(s.compare.pair).toBe(null);
    expect(s.compare.order[0]).toBe(second);
    await page.keyboard.press('Escape');
    expect((await st()).compare).toBe(null);

    // Save my picks: the table, ranks included.
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
    const text = fs.readFileSync(await download.path(), 'utf8').split('\n');
    expect(text[0].split('\t')).toEqual(['group id', 'of group', 'type', 'name', 'choice', 'stars', 'good from', 'good to', 'traits', 'provenance', 'similar sources', 'rank', 'same as']);
    expect(text.filter((l) => l.split('\t')[4] === 'keep').length).toBe(2);
    // Picks are kept for the next visit.
    await page.reload();
    await page.locator('[data-cat="lead"]').click();
    await expect(page.locator('[data-cat="lead"] small')).toContainText('2 kept');
    expect(errors).toEqual([]);
  });

  test('Same keeps the higher-ranked of two near copies', PLATFORM, async ({ page }) => {
    const out = built();
    await page.goto(pathToFileURL(path.join(out, 'index.html')).href);
    await page.evaluate(() => window.localStorage.clear());
    await page.reload();
    await page.locator('[data-cat="lead"]').click();
    const st = () => page.evaluate(() => window.auditionState());
    const first = (await st()).id;
    await page.keyboard.press('k');
    const second = (await st()).id;
    await page.keyboard.press('k');
    await page.keyboard.press('c');
    await page.keyboard.press('s');
    const s = await st();
    expect(s.compare.order).toEqual([first]);
    expect(s.compare.same).toEqual({ [second]: first });
  });
});
