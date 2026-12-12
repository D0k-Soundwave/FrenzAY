// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-026. One thing, three names (docs/design/pro-grid.md section 9 point 4): block = pattern
// = clip and part = channel = track. The hover card of a block, a pattern or a clip names all
// three, as does the card of a part, a channel or a track; command search finds each command by
// every name.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/ui/strings-en.js');
load('src/ui/help/units.js');
load('src/ui/strings-help-en.js');
load('src/ui/help/registry-data.js');
load('src/ui/help/glossary-data.js');
const App = load('src/ui/help/help-model.js');
load('src/ui/menu-model.js');
load('src/ui/strings-palette-en.js');
load('src/ui/palette-model.js');
load('src/ui/palette.js');
const help = App.ui.help;
const t = App.ui.t;

const BLOCKS = ['tracker.pattern', 'project.song-order.item', 'simple.block', 'simple.block-title', 'arrange.block', 'write.pattern.new', 'simple.add-block', 'simple.copy-block', 'simple.new-block'];
const PARTS = ['tracker.channel-head', 'tracker.channel-head.virtual', 'simple.part-row', 'roll.selected.part', 'transport.channels'];

describe('hover help names the other names', () => {
  it('every block, pattern and clip card carries the three names', () => {
    const line = t('names.block');
    for (const name of ['block', 'pattern', 'clip']) expect(line.toLowerCase().includes(name), name).toBe(true);
    for (const id of BLOCKS) expect(help.card(id, {}).lines, id).toContain(line);
  });
  it('every part, channel and track card carries the three names', () => {
    const line = t('names.part');
    for (const name of ['part', 'channel', 'track']) expect(line.toLowerCase().includes(name), name).toBe(true);
    for (const id of PARTS) expect(help.card(id, {}).lines, id).toContain(line);
  });
  it('other cards do not', () => {
    for (const id of ['transport.play', 'file.save', 'tracker.row-number']) {
      expect(help.card(id, {}).lines.includes(t('names.block')), id).toBe(false);
      expect(help.card(id, {}).lines.includes(t('names.part')), id).toBe(false);
    }
  });
  it('the short card (focus) is unchanged: title and first sentence', () => {
    const c = help.card('tracker.pattern', { detail: 'short' });
    expect(help.oneLine(c).includes(t('names.block'))).toBe(false);
  });
});

describe('command search finds every name', () => {
  const menus = { state: () => ({ usable: true }), run: () => {}, choose: () => {} };
  const store = { state: { view: 'pro', panels: {} }, undo() {}, redo() {}, set() {} };
  const list = App.ui.paletteEntries(store, {}, {}, menus);
  const found = (q) => App.ui.paletteModel.search(list, q, []).filter((r) => r.score > 0).map((r) => r.entry.id);

  it('block, pattern and clip all find the block commands', () => {
    for (const q of ['block', 'pattern', 'clip']) {
      const ids = found(q);
      expect(ids.includes('pattern.new'), q).toBe(true);
      expect(ids.includes('pattern.length'), q).toBe(true);
    }
  });
  it('part, channel and track all find the channel commands', () => {
    for (const q of ['part', 'channel', 'track']) {
      const ids = found(q);
      expect(ids.includes('pattern.swap-left'), q).toBe(true);
      expect(ids.includes('view.mixer'), q).toBe(true);
    }
  });
  it('the same in Simple view\'s Find', () => {
    const simple = App.ui.paletteEntries({ state: { view: 'simple', panels: {} }, undo() {}, redo() {}, set() {} }, {}, {}, menus);
    const ids = App.ui.paletteModel.search(simple, 'clip', []).filter((r) => r.score > 0).map((r) => r.entry.id);
    expect(ids.includes('pattern.new')).toBe(true);
  });
});
