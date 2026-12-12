// SPDX-License-Identifier: GPL-3.0-or-later
// The Pro words Simple view never shows (docs/design/simple-mode.md section
// 3), and one pattern that finds them in every form a sentence can use:
// "export" also catches Export, exports, exported, exporting, exporter and
// exportable; "sample" also catches sampled and sampling. Used by the label
// test in the browser and by the unit tests of each stage's wording, so the
// two can never disagree.
//
// "Step" is Simple's own word for a row, and Mute is the same in both views.
'use strict';

const WORDS = ['speed', 'position', 'pattern', 'row', 'rows', 'instrument', 'sample', 'ornament', 'arpeggio', 'channel', 'channels',
  'virtual channel', 'hardware envelope', 'envelope', 'buzzer', 'noise', 'volume', 'effect', 'effects', 'solo', 'export',
  'polish', 'sound check', 'octave', 'tracker'];

// The endings English adds to these words. A word ending in "e" drops it
// before -ing, -er and -able (sampling, sampler); it keeps it before -s
// and -d (samples, sampled).
const ENDINGS = ['s', 'es', 'd', 'ed', 'ing', 'er', 'ers', 'able'];

function forms(word) {
  const any = '(?:' + ENDINGS.join('|') + ')?';
  const escaped = word.replace(/ /g, '\\s+');
  if (!/e$/.test(word)) return escaped + any;
  return '(?:' + escaped + any + '|' + escaped.slice(0, -1) + '(?:ing|er|ers|able))';
}

// The pattern as text, so a page can build it too (page.evaluate takes
// plain values, not a RegExp).
const SOURCE = '\\b(?:' + WORDS.map(forms).join('|') + ')\\b';
const FLAGS = 'i';

function pattern() { return new RegExp(SOURCE, FLAGS); }

// The Pro words in a text, as written there: -> [] when there are none.
function found(text) {
  return Array.from(String(text).matchAll(new RegExp(SOURCE, 'gi')), (m) => m[0]);
}

module.exports = { WORDS, SOURCE, FLAGS, pattern, found };
