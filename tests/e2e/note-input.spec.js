// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-042, EDT-007, EDT-024, NFR-011. One input path for notes: what a
// note does on each screen, from the computer keys, the on-screen keys and a
// MIDI keyboard, under each Keys choice. tests/fixtures/note-input/before.json
// is the table measured in the browser before the one path was built; every
// row still gives the same result, except the rows ruled to change (CHANGED
// below). A row is 'write' (the song changed), 'sound' (a note was heard and
// the song did not change), 'nothing', or 'absent' (no such keys on that
// screen). NOTE_TABLE_MEASURE=1 writes the measured table to test-results
// instead of comparing.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('../helpers/clean-page.js');
const { chooseKeys } = require('../helpers/keys-choice.js');

const BEFORE = path.join(__dirname, '..', 'fixtures', 'note-input', 'before.json');
const OUT = path.join(__dirname, '..', '..', 'capture-out', 'note-input');

// MIDI follows the Keys choice like the computer keys (UIX-042; decided
// 23 December 2026): on a screen with a cursor, Try out sounds the note and
// Write writes it; on Instrument Studio and the Chords stage it plays as their
// keys do. Before, MIDI reached only Record and the My sounds keys. Pro's
// roll takes no notes at all (no route to change).
const CHANGED = {
  'pro-studio midi try': 'sound', 'pro-studio midi write': 'sound',
  'pro-chords midi try': 'sound', 'pro-chords midi write': 'sound',
  'pro-tracker midi try': 'sound', 'pro-tracker midi write': 'write',
  'simple-roll midi try': 'sound', 'simple-roll midi write': 'write',
  'pro-notation midi try': 'sound', 'pro-notation midi write': 'write',
  // Record is in Pro's Keys box too (UIX-042, BGN-010; board desktop-193): before, Pro had no Record. Where there
  // is a cursor channel it records into it from the computer keys and a MIDI keyboard (Pro's roll draws its keys for
  // reading only, so a touch there does nothing); Instrument Studio, the Chords stage and My sounds only play
  // their keys, whatever the choice, from every input.
  'pro-tracker keys record': 'write', 'pro-tracker midi record': 'write',
  'pro-roll keys record': 'write', 'pro-roll midi record': 'write', 'pro-roll touch record': 'nothing',
  'pro-notation keys record': 'write', 'pro-notation midi record': 'write',
  'pro-studio keys record': 'sound', 'pro-studio touch record': 'sound', 'pro-studio midi record': 'sound',
  'pro-chords keys record': 'sound', 'pro-chords touch record': 'sound', 'pro-chords midi record': 'sound',
  'pro-mysounds keys record': 'sound', 'pro-mysounds touch record': 'sound', 'pro-mysounds midi record': 'sound'
};

const MY_SOUNDS = [{ id: 'mine-1', name: 'Glass lead', category: 'lead', added: 3, from: { how: 'made' }, range: [60, 84], sound: { volume: 'F|C' } }];

// Each screen: its view, how it is reached, what takes the keyboard, and its on-screen keys.
const SCREENS = {
  'pro-tracker': { view: 'pro', state: { displayMode: 'tracker' }, focus: '.tracker-grid, [role="grid"]', touch: '.touch-dock .key' },
  // Pro's roll (pro-roll.js) draws its key column for reading only and takes no note keys.
  'pro-roll': { view: 'pro', state: { displayMode: 'roll' }, focus: '.proroll', touch: '.proroll-key' },
  'simple-roll': { view: 'simple', state: { displayMode: 'roll' }, focus: '.roll-grid', touch: '.roll-key[data-note]:not(.drum-row)' },
  'pro-notation': { view: 'pro', state: { displayMode: 'notation' }, focus: '.score', touch: '.pad-keys .key' },
  'pro-studio': { view: 'pro', state: { stage: 'sound' }, focus: null, touch: '.key[data-note]' },
  'pro-chords': { view: 'pro', state: { stage: 'chords' }, focus: null, touch: '.arp-piano .key' },
  'pro-mysounds': { view: 'pro', state: {}, focus: null, touch: '.mine-keyboard .key', mine: true }
};
const INPUTS = ['keys', 'touch', 'midi'];
const CHOICES = ['try', 'write', 'record'];

async function open(page, name) {
  const s = SCREENS[name];
  await page.addInitScript(() => {
    window.__input = { onmidimessage: null };
    navigator.requestMIDIAccess = () => Promise.resolve({ inputs: new Map([['a', window.__input]]), onstatechange: null });
  });
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  if (s.mine) {
    await page.evaluate((l) => window.App.platform.ready().then((a) => Promise.all([
      a.setSetting('my-sounds', l), a.setSetting('my-sounds-hearts', []), a.setSetting('my-sounds-store', 'yes'), a.setSetting('my-sounds-warned', true)
    ])), MY_SOUNDS);
    await page.reload();
    await page.evaluate(() => window.App.ui.app.ready);
  }
  if (await page.locator('.dialog.restore').count()) await page.keyboard.press('Escape');
  await page.evaluate((st) => {
    const app = window.App.ui.app;
    const song = window.App.core.createSong({ rows: 16 });
    song.speed = 6;
    song.patterns[0].parts = { tune: [] };
    app.store.set({ start: false, view: st.view, useMidi: true, panels: { left: 'docked' } });
    // The Chords stage hears a key through the arpeggio chosen: the song has one.
    if (st.state.stage === 'chords') song.ornaments.push({ ...JSON.parse(JSON.stringify(song.ornaments[0])), steps: [0, 4, 7] });
    app.store.setSong(song);
    app.store.set(st.state);
  }, s);
  if (s.mine) {
    await page.locator('aside.project').getByRole('tab', { name: 'Library' }).click();
    await page.locator('aside.project .sound-family', { hasText: 'My sounds' }).click();
    await page.locator('section.sounds .mine-row', { hasText: 'Glass lead' }).locator('.mine-row-name').click();
    await page.locator('section.sounds .mine-play').first().click();
    await expect(page.locator('section.sounds .mine-keys')).toBeVisible();
  }
  await page.waitForTimeout(300);
}

// Every way a note is heard, counted; the song as text.
async function watch(page) {
  await page.evaluate(() => {
    window.__heard = 0;
    const t = window.App.ui.app.transport;
    ['sound', 'soundPart', 'soundDrums', 'soundParts', 'soundFrames', 'soundLive', 'playTrial'].forEach((k) => {
      const was = t[k];
      if (typeof was !== 'function' || was.__watched) return;
      t[k] = function () { window.__heard += 1; return was.apply(this, arguments); };
      t[k].__watched = true;
    });
  });
}
const songText = (page) => page.evaluate(() => JSON.stringify(window.App.ui.app.store.state.song.patterns));
const heard = (page) => page.evaluate(() => window.__heard);

// A note is held for 400 ms: long enough for Record to keep it on the grid at 6 frames a step.
const HOLD = 400;
async function give(page, name, input) {
  const s = SCREENS[name];
  if (input === 'keys') {
    if (s.focus) await page.locator(s.focus).filter({ visible: true }).first().focus();
    else await page.evaluate(() => { if (document.activeElement) document.activeElement.blur(); });
    await page.keyboard.down('z');
    await page.waitForTimeout(HOLD);
    await page.keyboard.up('z');
    return true;
  }
  if (input === 'touch') {
    const key = page.locator(s.touch).filter({ visible: true }).first();
    if (!(await key.count())) return false;
    await key.scrollIntoViewIfNeeded();
    const box = await key.boundingBox();
    if (!box) return false;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.8);
    await page.mouse.down();
    await page.waitForTimeout(HOLD);
    await page.mouse.up();
    return true;
  }
  await expect.poll(() => page.evaluate(() => typeof window.__input.onmidimessage), { timeout: 5000 }).toBe('function').catch(() => {});
  const listening = await page.evaluate(() => typeof window.__input.onmidimessage === 'function');
  if (!listening) return true;   // nothing listens: the note goes nowhere
  await page.evaluate(() => window.__input.onmidimessage({ data: new Uint8Array([0x90, 60, 100]) }));
  await page.waitForTimeout(HOLD);
  await page.evaluate(() => window.__input.onmidimessage({ data: new Uint8Array([0x80, 60, 0]) }));
  return true;
}

async function measure(page, name, input, choice) {
  const s = SCREENS[name];
  await open(page, name);
  const recordShown = await page.locator('.keys-box .keys-record').isVisible();
  if (choice === 'record' && s.view === 'pro' && !recordShown) return 'absent';
  if (choice === 'record') {
    await chooseKeys(page, 'record');
    await page.waitForFunction(() => window.App.ui.app.store.state.recording === 'on', null, { timeout: 15000 });
    await page.waitForTimeout(HOLD);
  } else {
    await chooseKeys(page, choice);
  }
  await watch(page);
  const before = await songText(page);
  const there = await give(page, name, input);
  if (!there) return 'absent';
  await page.waitForTimeout(250);
  const wasHeard = (await heard(page)) > 0;
  if (choice === 'record') {
    await chooseKeys(page, 'record');
    await page.waitForFunction(() => window.App.ui.app.store.state.recording === null, null, { timeout: 15000 });
  }
  if ((await songText(page)) !== before) return 'write';
  return wasHeard ? 'sound' : 'nothing';
}

const measured = {};
const before = fs.existsSync(BEFORE) ? JSON.parse(fs.readFileSync(BEFORE, 'utf8')) : {};
const MEASURE = process.env.NOTE_TABLE_MEASURE === '1';

for (const name of Object.keys(SCREENS)) {
  for (const input of INPUTS) {
    for (const choice of CHOICES) {
      const row = name + ' ' + input + ' ' + choice;
      test('note input: ' + row, async ({ page }, testInfo) => {
        test.skip(testInfo.project.name !== 'folder-chromium', 'measured on the desktop folder Chromium run');
        const got = await measure(page, name, input, choice);
        measured[row] = got;
        if (MEASURE) {
          fs.mkdirSync(OUT, { recursive: true });
          fs.writeFileSync(path.join(OUT, row.replace(/ /g, '_') + '.json'), JSON.stringify({ row, got }));
          return;
        }
        expect(before[row], 'the row is in the table measured before').toBeDefined();
        expect(got).toBe(CHANGED[row] || before[row]);
      });
    }
  }
}

// Q4 ruling (23 December 2026): on a screen with nowhere to write the Keys box stays as it is and its hover help
// says the screen only plays (a placeholder row until the design side gives the words).
test('the Keys box says a screen with nowhere to write only plays', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'folder-chromium', 'measured on the desktop folder Chromium run');
  await open(page, 'pro-tracker');
  // The choices and the current one; the keyboard button (board desktop-215b) keeps its own help everywhere.
  const helps = () => page.evaluate(() => [...document.querySelectorAll('.keys-box [data-help]:not(.keys-keyboard)')].map((b) => b.getAttribute('data-help')));
  await expect(page.locator('.keys-box .keys-keyboard')).toHaveAttribute('data-help', 'keyboard.button');
  expect(await helps()).toEqual(['keys.try', 'keys.write', 'keys.record', 'keys.box']);
  await page.evaluate(() => window.App.ui.app.store.set({ stage: 'sound' }));
  expect(await helps()).toEqual(['keys.plays-only', 'keys.plays-only', 'keys.plays-only', 'keys.plays-only']);
  await expect(page.locator('.keys-box .keys-try')).toBeVisible();
  await page.evaluate(() => window.App.ui.app.store.set({ stage: 'write' }));
  expect(await helps()).toEqual(['keys.try', 'keys.write', 'keys.record', 'keys.box']);
});
