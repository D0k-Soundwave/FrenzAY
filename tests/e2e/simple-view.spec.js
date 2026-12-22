// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: BGN-001, BGN-005, NFR-007, UIX-010. The Simple view, slice 1 of
// docs/design/simple-build-plan.md: the View switch, remembered, from a
// folder and from a web address.
'use strict';
const { test, expect } = require('../helpers/clean-page.js');
const { PLATFORM } = require('../helpers/e2e-sets.js');
const identity = require('../helpers/identity.js');
const proWords = require('../helpers/pro-words.js');

test.beforeEach(async ({ page }, testInfo) => {
  testInfo.errors_ = [];
  page.on('pageerror', (e) => testInfo.errors_.push(e.message));
  await page.goto('index.html');
  await page.evaluate(() => window.App.ui.app.ready);
  // The first-run tips are off, so they never stand over what a test clicks.
  await page.evaluate(() => window.App.platform.ready().then((a) => a.setSetting('tips', { seen: {}, enabled: false })));
  // Simple view begins at the Start screen (slice 8): these tests begin on a stage.
  await page.evaluate(() => window.App.ui.app.store.set({ start: false }));
  // The demo song is open at first; these tests begin with a new empty song.
  await page.evaluate(() => { const st = window.App.ui.app.store; st.setSong(window.App.ui.newSong(st.state.view)); });
});
test.afterEach(async ({}, testInfo) => { expect(testInfo.errors_).toEqual([]); });

const app = (page) => page.getByRole('application', { name: identity.name });
const level = (page) => page.getByRole('radiogroup', { name: 'Interface level' });

test('Simple is the default for a new user (slice 3), and the View chosen is the one shown on the next visit', PLATFORM, async ({ page }) => {
  await expect(app(page)).toHaveAttribute('data-view', 'simple');
  await level(page).getByRole('radio', { name: 'Pro' }).click();
  await expect(app(page)).toHaveAttribute('data-view', 'pro');
  expect(await page.evaluate(() => window.App.ui.app.view.saved())).toBe(true);
  await page.reload();
  // Known at once, in the first picture of the screen, not a moment later.
  await expect(app(page)).toHaveAttribute('data-view', 'pro');
  expect(await page.evaluate(() => window.App.ui.app.store.state.view)).toBe('pro');
  await level(page).getByRole('radio', { name: 'Simple' }).click();
  expect(await page.evaluate(() => window.App.ui.app.view.saved())).toBe(true);
  await page.reload();
  await expect(app(page)).toHaveAttribute('data-view', 'simple');
});

const simple = async (page) => {
  await level(page).getByRole('radio', { name: 'Simple' }).click();
  await expect(app(page)).toHaveAttribute('data-view', 'simple');
};
const tabs = (page) => page.getByRole('navigation', { name: 'Workspace' }).getByRole('button');
const transportBar = (page) => page.getByRole('toolbar', { name: 'Transport' });

test('Simple shows four stage tabs, Write first, each a built stage; the muted line for a stage not built yet is never shown (Write: roll.spec.js; Sounds: sounds.spec.js; Song: song.spec.js; Share: share.spec.js)', async ({ page }) => {
  await simple(page);
  await expect(tabs(page)).toHaveText(['Write', 'Sounds', 'Song', 'Share']);
  await expect(tabs(page).first()).toHaveAttribute('aria-current', 'page');
  const soon = page.locator('.simple-soon');
  await expect(soon).toBeHidden();
  // The line keeps its wording and its muted colour, for a stage to come.
  await expect(soon).toHaveText('This stage is not built yet.');
  // Muted: the muted text colour, not the body text's.
  const colours = await page.evaluate(() => {
    const root = document.getElementById('app');
    const probe = document.createElement('span');
    probe.style.color = 'var(--text-muted)';
    root.appendChild(probe);
    const muted = getComputedStyle(probe).color;
    probe.style.color = 'var(--text)';
    const text = getComputedStyle(probe).color;
    probe.remove();
    return { soon: getComputedStyle(document.querySelector('.simple-soon')).color, muted, text };
  });
  expect(colours.soon).toBe(colours.muted);
  expect(colours.soon).not.toBe(colours.text);
  for (const [name, id] of [['Sounds', 'sounds'], ['Song', 'song'], ['Share', 'share'], ['Write', 'write']]) {
    const tab = tabs(page).filter({ hasText: name });
    await tab.click();
    await expect(tab).toHaveAttribute('aria-current', 'page');
    await expect(tab).toHaveAttribute('data-help', 'simple.stage.' + id);
    if (id === 'share') {
      // Built in slice 2: the stage in place of the line.
      await expect(soon).toBeHidden();
      await expect(page.locator('.share')).toBeVisible();
    } else if (id === 'sounds') {
      // Built in slice 5: the library in place of the line (sounds.spec.js).
      await expect(soon).toBeHidden();
      await expect(page.locator('section.sounds')).toBeVisible();
    } else if (id === 'write') {
      // Built in slice 3: the roll in place of the line.
      await expect(soon).toBeHidden();
      await expect(page.locator('.write')).toBeVisible();
    } else {
      // Built in slice 6: the row of blocks in place of the line (song.spec.js).
      await expect(soon).toBeHidden();
      await expect(page.locator('section.song-stage')).toBeVisible();
    }
  }
});

test('the Simple top bar: Find anything, Help and the View switch; Where, Tempo, Key, Metronome and Made for', async ({ page }) => {
  await simple(page);
  const menubar = page.locator('.menubar');
  await expect(page.getByRole('navigation', { name: 'Main menu' })).toBeHidden();
  await expect(menubar.getByRole('button', { name: 'Find anything' })).toBeVisible();
  await expect(menubar.getByRole('button', { name: 'Help', exact: true })).toBeVisible();
  await expect(menubar.getByRole('radiogroup', { name: 'Interface level' })).toBeVisible();
  await expect(page.locator('.stages .view-switch')).toBeHidden();
  const bar = transportBar(page);
  for (const name of ['Undo (Ctrl+Z)', 'Redo (Ctrl+Y)', 'Stop', 'Play (Space)', 'Repeat this block', 'Metronome']) {
    await expect(bar.getByRole('button', { name, exact: true })).toBeVisible();
  }
  // Simple's Record button is the Record choice of the Keys box (UIX-042).
  await expect(bar.getByRole('radio', { name: 'Record', exact: true })).toBeVisible();
  await expect(bar.getByRole('button', { name: 'Repeat this block' })).toHaveAttribute('data-help', 'simple.repeat');
  await expect(page.locator('.simple-where .readout-label')).toHaveText('Where');
  await expect(page.locator('.simple-where .readout-value')).toHaveText('Block 1 · bar 1');
  await expect(page.locator('.simple-tempo .readout-label')).toHaveText('Tempo');
  await expect(page.locator('.simple-tempo .readout-value')).toHaveText('125 bpm');
  await expect(page.locator('.simple-key .readout-label')).toHaveText('Key');
  await expect(page.locator('.simple-key .readout-value')).toHaveText('C major · Happy');
  await expect(page.locator('.simple-key').getByRole('img', { name: 'Scale lock' })).toBeVisible();
  await expect(page.locator('.simple-made-for .readout-label')).toHaveText('Made for');
  await expect(page.locator('.simple-made-for .readout-value')).toHaveText('Spectrum 128K');
  // Pro's own readouts are not shown.
  for (const cls of ['position', 'speed', 'tempo', 'octave', 'step']) await expect(page.locator('.readout.' + cls)).toBeHidden();
  await expect(page.locator('.chip-button')).toBeHidden();
  await expect(page.locator('.channels')).toBeHidden();
  // Each has its hover help id (help text N.2).
  for (const [cls, help] of [['simple-where', 'simple.where'], ['simple-tempo', 'simple.tempo'], ['simple-key', 'simple.key'], ['simple-made-for', 'simple.made-for']]) {
    await expect(page.locator('.' + cls)).toHaveAttribute('data-help', help);
  }
  // No grid and no panels of Pro's: the boards show none until a stage is built.
  await expect(page.getByRole('grid', { name: /pattern/i })).toBeHidden();
  await expect(page.locator('.editor-pro')).toBeHidden();
  for (const name of ['Project browser', 'Inspector']) await expect(page.getByRole('complementary', { name })).toBeHidden();
  await expect(page.getByRole('region', { name: 'Bottom panel' })).toBeHidden();
  // Not shown (simple-build-plan.md 1): a fifth part, never in release 1.
  // Check my song is shown from M6.3. The chord track and Echo are release
  // 1, simply not built yet, so this test does not hold them back.
  await expect(app(page).getByText('Add a part')).toHaveCount(0);
  await expect(app(page).getByRole('button', { name: 'Check my song' })).toBeVisible();
  expect(await app(page).innerText()).not.toMatch(/\[[a-z]+\.[a-z.-]+\]/);
});

test('Where, Tempo, Key and Made for follow the song and the cursor', async ({ page }) => {
  await simple(page);
  await page.evaluate(() => {
    const song = window.App.core.createSong({ target: { machine: 'PENTAGON' } });
    song.key = { fifths: 0, mode: 'minor' };
    song.patterns[0].name = 'Verse 1';
    window.App.ui.app.store.setSong(song);
    window.App.ui.app.store.set({ row: 35 });
  });
  await expect(page.locator('.simple-where .readout-value')).toHaveText('Verse 1 · bar 3');
  await expect(page.locator('.simple-key .readout-value')).toHaveText('A minor · Sad');
  await expect(page.locator('.simple-made-for .readout-value')).toHaveText('Pentagon');
  // The same tempo Pro shows.
  await level(page).getByRole('radio', { name: 'Pro' }).click();
  const pro = await page.locator('.readout.tempo .readout-value').innerText();
  await simple(page);
  await expect(page.locator('.simple-tempo .readout-value')).toHaveText(pro);
});

test('Pro keeps its seven stages, its menus and its panels', async ({ page }) => {
  await simple(page);
  await level(page).getByRole('radio', { name: 'Pro' }).click();
  await expect(tabs(page)).toHaveCount(7);
  await expect(page.getByRole('navigation', { name: 'Main menu' }).getByRole('button')).toHaveText(['File', 'Edit', 'View', 'Song', 'Pattern', 'Instrument', 'Tools', 'Help']);
  await expect(page.getByRole('grid', { name: /pattern/i })).toBeVisible();
  await expect(transportBar(page).getByRole('button', { name: 'Loop pattern' })).toHaveAttribute('data-help', 'transport.loop');
  await expect(page.locator('.simple-soon')).toBeHidden();
  await expect(page.locator('.stages .view-switch')).toBeVisible();
  await expect(page.locator('.menubar .view-switch')).toBeHidden();
});

test('Show more, the reusable control: it shows the next layer of a panel in place, and hides it again', async ({ page }) => {
  await simple(page);
  // Built as a Simple panel will build it: the extra controls, then the control.
  await page.evaluate(() => {
    const doc = document;
    const panel = doc.createElement('section');
    panel.setAttribute('aria-label', 'Test panel');
    const extra = doc.createElement('div');
    extra.textContent = 'More controls';
    // A layer laid out as a row of controls is still hidden while closed.
    extra.style.display = 'flex';
    const more = window.App.ui.createShowMore(doc, extra);
    panel.appendChild(more.element);
    panel.appendChild(extra);
    doc.querySelector('.editor').appendChild(panel);
    window.testMore = more;
  });
  const panel = page.getByRole('region', { name: 'Test panel' });
  // Found by its place, since its name changes while open.
  const button = panel.locator('button.show-more');
  await expect(panel.getByRole('button', { name: 'Show more' })).toBeVisible();
  await expect(button).toHaveAttribute('data-help', 'simple.show-more');
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await expect(panel.getByText('More controls')).toBeHidden();
  const controls = await button.getAttribute('aria-controls');
  expect(await page.evaluate((id) => document.getElementById(id).textContent, controls)).toBe('More controls');
  // Which way the chevron points: its drawing against the named icon's.
  const chevron = () => button.evaluate((b) => {
    const drawn = b.querySelector('.show-more-chevron svg').innerHTML;
    return ['up', 'down'].find((name) => window.App.ui.icon(document, name).innerHTML === drawn);
  });
  expect(await chevron()).toBe('down');
  await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await expect(panel.getByText('More controls')).toBeVisible();
  expect(await page.evaluate(() => window.testMore.isOpen())).toBe(true);
  // While open it reads "Show less", chevron up (simple-build-plan.md section 5, reading 4).
  await expect(button).toHaveText('Show less');
  await expect(button).toHaveAttribute('data-help', 'simple.show-more');
  expect(await chevron()).toBe('up');
  // By keyboard too.
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await expect(panel.getByText('More controls')).toBeHidden();
  await expect(button).toHaveText('Show more');
  expect(await chevron()).toBe('down');
  await page.evaluate(() => window.testMore.open(true));
  await expect(panel.getByText('More controls')).toBeVisible();
  // Two on one page do not share an id.
  const ids = await page.evaluate(() => {
    const a = window.App.ui.createShowMore(document, document.createElement('div'));
    const b = window.App.ui.createShowMore(document, document.createElement('div'));
    return [a.element.getAttribute('aria-controls'), b.element.getAttribute('aria-controls')];
  });
  expect(ids[0]).not.toBe(ids[1]);
});

// The label test (simple-mode.md section 8): nothing visible in Simple
// holds hex, a channel letter used as a label, or a Pro-only word from
// section 3. It reads every visible element's own text, its label and its
// tooltip. The Pro words are caught in every form (Export, exported,
// exporting: tests/helpers/pro-words.js). Returns what it found wrong.
async function labelProblems(page) {
  // The pointer left where a click put it can open a hover card at any moment, with the help
  // text's own words; the screen is read with the pointer away and no card up.
  await page.mouse.move(1, 1);
  await page.waitForFunction(() => { const c = document.getElementById('help-card'); return !c || c.hidden; });
  return page.evaluate((pro) => {
    const proWord = new RegExp(pro.source, pro.flags);
    // Hex: #8000, $A000, 0C, 1F, 07; never a note name such as D5 or C#4.
    const note = /^[A-G][♯♭]?-?\d$/;
    const hexToken = (w) => !note.test(w) && (/^[#$][0-9A-Fa-f]+$/.test(w) || /^0[0-9A-F]+$/.test(w) || (/^[0-9A-F]{2,}$/.test(w) && /\d/.test(w) && /[A-F]/.test(w)));
    const channelLetter = /^(channel\s+)?[ABCD]$/i;
    const root = document.getElementById('app');
    const found = [];
    const visible = (el) => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length) && getComputedStyle(el).visibility !== 'hidden';
    for (const el of root.querySelectorAll('*')) {
      if (!visible(el)) continue;
      const own = Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ').trim();
      const texts = [own, el.getAttribute('aria-label') || '', el.getAttribute('data-help-tip') || '', el.getAttribute('placeholder') || ''].filter(Boolean);
      for (const text of texts) {
        // The words that name a channel ("channel", "chip") are expected inside the channel marks (UIX-027, help text BR).
        const seen = el.closest('[data-ch]') ? text.replace(/(?:virtual channels?|channels?|chips?)(?:\u2019s|'s)?/gi, ' ') : text;
        if (proWord.test(seen)) found.push('Pro word: ' + text);
        // A chord's name ("C", "E" on a chord pad or slot, with its feel word
        // beside it, board desktop-19) is music, not a channel letter.
        // A channel letter is expected where it names a part's or a note's channel (UIX-027, simple-mode.md 2.1):
        // those marks carry data-ch; anywhere else a letter is still a tracker label.
        if (channelLetter.test(text.trim()) && !el.closest('.chord-name') && !el.closest('[data-ch]')) found.push('channel letter: ' + text);
        // A time as m:ss ("2:41", help text's `duration`, board desktop-21)
        // is read whole, digits only with seconds under 60, so its seconds
        // ("08" of "1:08") are not taken for hex; anything else is split.
        const words = text.replace(/(^|\s)\d+:[0-5]\d(?:\.\d+)?(?=$|[\s,])/g, ' ');
        for (const w of words.split(/[\s·,.:;()]+/)) if (w && hexToken(w)) found.push('hex: ' + text);
      }
    }
    return found;
  }, { source: proWords.SOURCE, flags: proWords.FLAGS });
}

test('the label test: nothing visible in Simple has hex, a channel letter as a label, or a Pro word (simple-mode.md 8)', async ({ page }) => {
  await simple(page);
  // A song with a name, a key and a block named, played from bar 3, as a user would have it.
  await page.evaluate(() => {
    const song = window.App.core.createSong({ title: 'Neon Harbour' });
    song.patterns[0].name = 'Verse 1';
    window.App.ui.app.store.setSong(song);
    window.App.ui.app.store.set({ row: 35 });
  });
  for (const name of ['Write', 'Sounds', 'Song', 'Share']) {
    await tabs(page).filter({ hasText: name }).click();
    // The Share stage loads on first use: read it once it is there.
    if (name === 'Share') await expect(page.locator('.share-bytes')).toHaveText(/ bytes$/);
    // So does the Sounds stage (slice 5): read its library once it is there.
    if (name === 'Sounds') await expect(page.locator('section.sounds .sound-card').first()).toBeVisible();
    // And the Song stage (slice 6): read its row of blocks once it is there.
    if (name === 'Song') await expect(page.locator('section.song-stage .song-block').first()).toBeVisible();
    expect(await labelProblems(page), name).toEqual([]);
  }
  // The Share stage for the other machine.
  await page.evaluate(() => window.App.ui.app.store.setSong(window.App.core.createSong({ title: 'Neon Harbour', target: { machine: 'PENTAGON' } })));
  await expect(page.locator('.share-memory')).toHaveText(/Pentagon/);
  expect(await labelProblems(page), 'Share, Pentagon').toEqual([]);
  // Save as as Simple view opens it (Share's "Save as…", help text BJ):
  // Save, not Export, and the .pt3 tile in Simple's words.
  await page.locator('.share').getByRole('button', { name: 'Save as…' }).click();
  const dialog = page.getByRole('dialog', { name: /^Save as/ });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.export-go .label')).toHaveText(/^Save( \d+ files)?$/);
  await expect(dialog.locator('.tile.file[data-help="export.fmt.pt3"] .tile-sub')).toHaveText('Spectrum music file');
  // No exception: "tracker" is banned everywhere in Simple, the .pt3 tile included.
  expect(await labelProblems(page), 'Export dialog, Simple').toEqual([]);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();
  await tabs(page).filter({ hasText: 'Write' }).click();
  // Every way the top bar can read: the other machine, a minor key, playing.
  await page.evaluate(() => {
    const song = window.App.core.createSong({ target: { machine: 'PENTAGON' } });
    song.key = { fifths: -3, mode: 'minor' };
    window.App.ui.app.store.setSong(song);
    window.App.ui.app.store.set({ playing: true, playPosition: 0, playRow: 63, notice: '' });
  });
  expect(await labelProblems(page)).toEqual([]);
  await page.evaluate(() => window.App.ui.app.store.set({ playing: false, playPosition: null, playRow: null }));
  // The Write stage with notes, a Chords note selected, the room map shown
  // for the Chords, Show more open and the Key chooser open (slice 3).
  await page.evaluate(() => {
    const song = window.App.core.createSong({ rows: 16 });
    song.patterns[0].parts = {
      tune: [{ row: 0, length: 4, note: 72 }], chords: [{ row: 0, length: 8, note: 60 }],
      bass: [{ row: 0, length: 16, note: 45 }], drums: [{ row: 2, drum: 'kick' }],
    };
    window.App.ui.app.store.setSong(song);
    window.App.ui.app.store.set({ part: 'chords', note: { part: 'chords', index: 0 } });
  });
  await expect(page.locator('.how-it-fits')).toBeVisible();
  await page.locator('.note-panel .note-detail').getByRole('button', { name: 'Show more' }).click();
  // The chord card's Show more too (slice 4b): the chord sets and Fill for me's choices.
  await page.locator('.note-panel .chord-card').getByRole('button', { name: 'Show more' }).click();
  await expect(page.locator('.chord-card .chord-set').first()).toBeVisible();
  expect(await labelProblems(page), 'Write, a note selected').toEqual([]);
  await page.locator('.simple-key').click();
  await expect(page.getByRole('dialog', { name: 'Key' })).toBeVisible();
  expect(await labelProblems(page), 'Key chooser').toEqual([]);
  await page.keyboard.press('Escape');
  // The Sounds stage with a buzz sound chosen, Shape it's Show more open,
  // each family shown and Find a sound open (slice 5).
  await tabs(page).filter({ hasText: 'Sounds' }).click();
  await page.locator('section.sounds .sound-card').first().click();
  await page.locator('section.sounds .shape').getByRole('button', { name: 'Show more' }).click();
  for (const f of await page.locator('section.sounds .sound-family').all()) {
    await f.click();
    expect(await labelProblems(page), 'Sounds, ' + (await f.innerText())).toEqual([]);
  }
  await page.locator('section.sounds').getByRole('button', { name: 'Find a sound' }).click();
  await page.locator('section.sounds').getByRole('searchbox').fill('bass');
  expect(await labelProblems(page), 'Find a sound').toEqual([]);
  await tabs(page).filter({ hasText: 'Write' }).click();

  // The test catches every form of a Pro word: a sentence saying
  // "Exported" fails it, as export.yours.body once did on the Share stage.
  await page.evaluate(() => {
    const p = document.createElement('p');
    p.className = 'label-test-probe';
    p.textContent = 'Exported files contain only your music.';
    document.querySelector('#app .editor').appendChild(p);
  });
  expect((await labelProblems(page)).join('\n')).toMatch(/Pro word: Exported files/);
  await page.evaluate(() => document.querySelector('.label-test-probe').remove());
  expect(await labelProblems(page)).toEqual([]);
  // A time is read whole, but hex beside a colon is still caught.
  for (const [words, caught] of [['2:41', false], ['1:08', false], ['0:0C', true], ['Speed:0F', true], ['1:0A', true], ['0:07', false], ['Volume:07', true]]) {
    await page.evaluate((text) => {
      const p = document.createElement('p');
      p.className = 'label-test-probe';
      p.textContent = text;
      document.querySelector('#app .editor').appendChild(p);
    }, words);
    expect((await labelProblems(page)).some((x) => x.startsWith('hex: ')), words).toBe(caught);
    await page.evaluate(() => document.querySelector('.label-test-probe').remove());
  }

  // The test itself catches each kind: Pro's own screen fails it.
  await level(page).getByRole('radio', { name: 'Pro' }).click();
  // The Pro grid loads when Pro is first chosen: read its screen once it is drawn.
  await expect(page.getByRole('grid', { name: /pattern/i })).toBeVisible();
  const pro = (await labelProblems(page)).join('\n');
  expect(pro).toMatch(/Pro word: .*Pattern/);
  expect(pro).toMatch(/channel letter: A/);
  expect(pro).toMatch(/hex: 0C/);
});

test('the Simple bands are as high as the boards (desktop-19 and desktop-21)', async ({ page }) => {
  await simple(page);
  const box = async (selector) => { const b = await page.locator(selector).first().boundingBox(); return [Math.round(b.y), Math.round(b.height)]; };
  expect(await box('.menubar')).toEqual([0, 45]);            // 44 and its line
  expect(await box('.transport')).toEqual([45, 61]);         // 60 and its line
  expect(await box('.stages')).toEqual([106, 47]);           // 46 and its line
  expect(Math.round((await tabs(page).first().boundingBox()).width)).toBe(156);
});
