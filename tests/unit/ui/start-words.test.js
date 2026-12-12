// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NFR-007, SND-011. The sound starts' words (help text BB, settled
// 3 December 2026): Simple's Start from row and its seven starts have their
// own make.start ids, each with its hover card; Pro's Hat, Tom and Clap
// chips use sound.preset ids. No stand-in id is left for them.
'use strict';
const fs = require('fs');
const path = require('path');
const { describe, it, expect, load } = require('../../helpers/harness.js');
load('src/ui/strings-sounds-en.js');
const App = load('src/ui/strings-instrument-en.js');
const { t } = App.ui;
const ROOT = path.join(__dirname, '..', '..', '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

const SIMPLE = {
  'make.start': 'Start from',
  'make.start.plain': 'Plain tone',
  'make.start.buzz-bass': 'Buzz bass',
  'make.start.kick': 'Kick',
  'make.start.snare': 'Snare',
  'make.start.hat': 'Hat',
  'make.start.tom': 'Tom',
  'make.start.clap': 'Clap',
};
const HELP = {
  'make.start': 'Pick a sound to begin with. You hear it straight away, and nothing reaches your song until you press Use it.',
  'make.start.plain': 'A steady, clean note. A blank page to shape any way you like.',
  'make.start.buzz-bass': 'The growly Spectrum bass made with the hardware envelope.',
  'make.start.kick': 'A low thud: a fast drop in pitch with a burst of noise.',
  'make.start.snare': 'A sharp crack made from noise and a short tone.',
  'make.start.hat': 'A short, bright tick of noise, like a closed hi-hat.',
  'make.start.tom': 'A round drum hit: a tone that falls in pitch, with a little noise.',
  'make.start.clap': 'A few fast bursts of noise, like a hand clap.',
  'sound.preset.hat': 'A short, bright tick of noise, like a closed hi-hat.',
  'sound.preset.tom': 'A round drum hit: a tone that falls in pitch, with a little noise.',
  'sound.preset.clap': 'A few fast bursts of noise, like a hand clap.',
};

describe('help text BB: the stand-ins are gone', () => {
  it('no placeholder.make.start or placeholder.sound.preset id is in the string table', () => {
    expect(App.ui.stringIds('en').filter((id) => /^placeholder\.(make\.start|sound\.preset\.)/.test(id))).toEqual([]);
  });
  it('no source file asks for one', () => {
    ['src/ui/make-sound.js', 'src/ui/instrument-studio.js', 'src/ui/strings-sounds-en.js', 'src/ui/strings-instrument-en.js'].forEach((f) => {
      expect(/placeholder\.(make\.start|sound\.preset\.)/.test(read(f)), f).toBe(false);
    });
  });
});

describe('help text BB: the words', () => {
  it('Simple\'s Start from row and its seven starts', () => {
    Object.keys(SIMPLE).forEach((id) => expect(t(id), id).toBe(SIMPLE[id]));
  });
  it('Pro\'s Hat, Tom and Clap chips', () => {
    expect([t('sound.preset.hat'), t('sound.preset.tom'), t('sound.preset.clap')]).toEqual(['Hat', 'Tom', 'Clap']);
  });
  it('each start button and the row carry their own hover card', () => {
    const src = read('src/ui/make-sound.js');
    expect(/'data-help': 'make\.start'/.test(src)).toBe(true);
    ['plain', 'buzz-bass', 'kick', 'snare', 'hat', 'tom', 'clap'].forEach((id) => {
      expect(src.indexOf("'make.start." + id + "'") !== -1, id).toBe(true);
    });
  });
  it('every id has its hover card in the help data, in the design\'s words', () => {
    const reg = load('src/ui/help/registry-data.js').ui.help.ENTRIES;
    Object.keys(HELP).forEach((id) => {
      expect(!!reg[id], id).toBe(true);
      expect(reg[id].what, id).toBe(HELP[id]);
    });
    expect(reg['make.start.buzz-bass'].title).toBe('Buzz bass');
  });
});
