// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: QAL-091. No emoji anywhere (D0k, 29 December 2026: "Never use emojis in any reply, document, code or title.
// Plain text ticks, crosses and arrows are fine, but never the colored emoji versions"). This test fails if a
// committed text file under src/, shells/, scripts/, docs/ or tests/, or a top-level text file, holds a character a
// browser may draw as a coloured emoji: one shown as an emoji by default, or a plain symbol that can be (a tick, a
// cross, a warning sign, an arrow such as U+2194, a play sign) without the text presentation selector U+FE0E after
// it. Escapes in code count too (\u26A0, \u{1F3B5}, &#x26A0;, CSS "\26A0"). The plain forms (U+2713 check mark,
// U+2717 ballot x, U+2192 rightwards arrow, U+00B7) are not emoji and pass.
// Left alone, as the rule says: song and file data (tests/fixtures/, and a song title in a round-trip test), where
// the character is the user's own data, not words of the app.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const { spawnSync } = require('node:child_process');
const { readFileSync, existsSync } = require('node:fs');

const SCOPE = ['src/', 'shells/', 'scripts/', 'docs/', 'tests/'];
const TEXT = /\.(js|cjs|mjs|css|html|md|json|svg|txt|yml|yaml)$/;
// The copyright, registered and trade mark signs are emoji-capable but drawn as text by every browser.
const PLAIN = new Set(['\u00A9', '\u00AE', '\u2122']);
const DRAWN = /(\p{Emoji_Presentation}|\p{Extended_Pictographic})(?!\uFE0E)/gu;
// An escape of a pictographic code point, in JS (\uXXXX, \u{XXXXX}), HTML (&#xXXXX; or &#NNNN;) or CSS ("\XXXX").
const ESCAPE = /\\u\{([0-9a-fA-F]{4,6})\}|\\u([0-9a-fA-F]{4})|&#x([0-9a-fA-F]{4,6});|&#([0-9]{4,7});|\\([0-9a-fA-F]{4,6})(?![0-9a-fA-F])/g;
// The user's own data: song and file fixtures, and the one song title a round-trip test keeps whole.
const DATA_DIRS = ['tests/fixtures/'];
const DATA_LINES = [{ file: 'tests/unit/core/project.test.js', has: "title: 'Everything \u00e9\u00f1 \u2603'" }];

function listed() {
  const r = spawnSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('git ls-files failed: ' + r.stderr);
  return r.stdout.split('\0').filter(Boolean);
}

function faults(text) {
  const out = [];
  DRAWN.lastIndex = 0;
  for (const m of text.matchAll(DRAWN)) if (!PLAIN.has(m[1])) out.push('U+' + m[1].codePointAt(0).toString(16).toUpperCase());
  for (const m of text.matchAll(ESCAPE)) {
    const hex = m[1] || m[2] || m[3];
    const cp = hex ? parseInt(hex, 16) : m[4] ? parseInt(m[4], 10) : parseInt(m[5], 16);
    if (!(cp > 0x7f) || cp > 0x10ffff) continue;
    const ch = String.fromCodePoint(cp);
    if (PLAIN.has(ch)) continue;
    // An escape followed by an escaped U+FE0E asks for the text form.
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 8);
    if (/^(\\ufe0e|\\u\{fe0e\}|&#xfe0e;|\\fe0e)/i.test(after)) continue;
    if (/^(\p{Emoji_Presentation}|\p{Extended_Pictographic})$/u.test(ch)) out.push('escape ' + m[0]);
  }
  return out;
}

describe('no emoji in committed files (QAL-091)', () => {
  const files = listed().filter((f) => (SCOPE.some((d) => f.startsWith(d)) || !f.includes('/')) && TEXT.test(f) && existsSync(f))
    .filter((f) => !DATA_DIRS.some((d) => f.startsWith(d)))
    // This file holds the samples the check is proved on, as escapes.
    .filter((f) => f !== 'tests/unit/tools/no-emoji.test.js');

  it('finds the files to check', () => {
    expect(files.length).toBeGreaterThan(500);
    expect(files.includes('src/ui/strings-en.js')).toBe(true);
    expect(files.includes('docs/design/help-text.md')).toBe(true);
  });

  it('the check catches coloured emoji, emoji-capable symbols and their escapes, and lets the plain forms through', () => {
    expect(faults('a \u{1F3B5} note').length).toBe(1);
    expect(faults('\u26A0 careful').length).toBe(1);
    expect(faults('done \u2714').length).toBe(1);
    expect(faults('play \u25B6').length).toBe(1);
    expect(faults('both ways \u2194').length).toBe(1);
    expect(faults('text form \u26A0\uFE0E').length).toBe(0);
    expect(faults("'\\u26A0'").length).toBe(1);
    expect(faults("'\\u{1F3B5}'").length).toBe(1);
    expect(faults('&#x26A0;').length).toBe(1);
    expect(faults('&#9888;').length).toBe(1);
    expect(faults('content: "\\26A0";').length).toBe(1);
    expect(faults('\u2713 \u2717 \u2192 \u00B7 \u00A9 \u266F \u266D -> +/-').length).toBe(0);
    expect(faults("content: '\\00b7'; '\\u2019' '\\u2026'").length).toBe(0);
  });

  it('no file holds one', () => {
    const found = [];
    for (const f of files) {
      const buf = readFileSync(f);
      if (buf.includes(0)) continue;
      buf.toString('utf8').split('\n').forEach((line, i) => {
        if (DATA_LINES.some((d) => d.file === f && line.includes(d.has))) return;
        const bad = faults(line);
        if (bad.length) found.push(f + ':' + (i + 1) + ' ' + bad.join(' '));
      });
    }
    expect(found, found.slice(0, 20).join('\n')).toEqual([]);
  });
});
