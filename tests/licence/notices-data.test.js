// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: LIC-003, LIC-004. The About screen's "Built with" list and its licence
// texts (docs/design/about.md section 2, roadmap M7.4) come from a data file
// that scripts/make-notices-data.js makes from THIRD_PARTY_NOTICES.md: one
// entry for each component with status "In use", with the licence texts kept
// beside its files. The data must be current, every file in vendor/ must
// belong to a row with a licence text, and every row's files must exist.
'use strict';
const { describe, it, expect, load } = require('../helpers/harness.js');
const { readFileSync, readdirSync, statSync, existsSync } = require('node:fs');
const path = require('node:path');
const make = require('../../scripts/make-notices-data.js');

const built = make.build(readFileSync(make.SOURCE, 'utf8'));
const components = built.data.components;
const byName = (start) => components.find((c) => c.name.startsWith(start));
const walk = (dir, out = []) => {
  readdirSync(dir).forEach((name) => {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p.split(path.sep).join('/'));
  });
  return out;
};

describe('the notices data', () => {
  it('is what THIRD_PARTY_NOTICES.md makes now', () => {
    expect(readFileSync(make.OUT, 'utf8')).toBe(built.text);
  });
  it('has one entry for each row with status "In use", and no other', () => {
    const rows = make.rows(readFileSync(make.SOURCE, 'utf8'));
    const inUse = rows.filter((r) => r.status === 'In use').map((r) => r.name);
    expect(inUse.length >= 6).toBe(true);
    expect(components.map((c) => c.name)).toEqual(inUse);
    expect(rows.some((r) => r.status !== 'In use')).toBe(true);
    for (const r of rows.filter((x) => x.status !== 'In use')) expect(components.some((c) => c.name === r.name), r.name).toBe(false);
  });
  it('gives each a name, an author, a licence, its files and at least one licence text', () => {
    for (const c of components) {
      expect(c.name.length > 0, c.name).toBe(true);
      expect(c.author.length > 0, c.name).toBe(true);
      expect(c.licence.length > 0, c.name).toBe(true);
      expect(c.files.length > 0, c.name).toBe(true);
      expect(c.texts.length > 0, c.name).toBe(true);
      for (const t of c.texts) expect(t.text.length > 200, c.name + ' ' + t.file).toBe(true);
      expect(/https?:/.test(c.author), c.author).toBe(false);
      expect(/`/.test(c.name + c.author + c.licence), c.name).toBe(false);
    }
  });
  it('every file of every row exists', () => {
    const missing = [];
    for (const c of components) for (const f of c.files) if (!existsSync(f)) missing.push(c.name + ': ' + f);
    expect(missing).toEqual([]);
  });
  it('every file in vendor/ has a row, and that row has a licence text', () => {
    const orphans = walk('vendor').filter((f) => !components.some((c) => c.files.includes(f) && c.texts.length > 0));
    expect(orphans).toEqual([]);
  });
  it('the licence texts are the files beside the components, word for word', () => {
    for (const c of components) {
      for (const t of c.texts) {
        if (t.file.startsWith('vendor/')) expect(t.text, t.file).toBe(readFileSync(t.file, 'utf8').replace(/\r\n/g, '\n'));
      }
    }
  });
  it('each component gets the licences that are its own', () => {
    const files = (c) => c.texts.map((t) => t.file);
    // structured-clone, bundled inside the drawing library, has its own row
    // with its ISC text, so the About screen lists it (about.md 2.6).
    expect(files(byName('VexFlow'))).toEqual(['vendor/vexflow/LICENSE.txt']);
    expect(files(byName('@ungap/structured-clone'))).toEqual(['vendor/vexflow/ISC-structured-clone.md']);
    expect(byName('@ungap/structured-clone').licence).toBe('ISC');
    expect(files(byName('Bravura')).sort()).toEqual(['vendor/vexflow/OFL-Academico.txt', 'vendor/vexflow/OFL-Bravura.txt']);
    expect(files(byName('Inter'))).toEqual(['vendor/fonts/inter/OFL.txt']);
    expect(files(byName('JetBrains'))).toEqual(['vendor/fonts/jetbrains-mono/OFL.txt']);
    expect(files(byName('Space Grotesk'))).toEqual(['vendor/fonts/space-grotesk/OFL.txt']);
  });
  it('ayumi, ported into our own source, gives the licence its file quotes', () => {
    const ayumi = byName('ayumi');
    expect(ayumi.files).toEqual(['src/engine/ayumi.js']);
    expect(ayumi.texts.length).toBe(1);
    const text = ayumi.texts[0].text;
    expect(text.startsWith('Copyright (c) Peter Sovietov')).toBe(true);
    expect(text).toContain('Permission is hereby granted, free of charge');
    expect(text.trimEnd().endsWith('USE OR OTHER DEALINGS IN THE SOFTWARE.')).toBe(true);
    expect(/^\/\//m.test(text)).toBe(false);
  });
  it('carries the courtesy credits as plain text', () => {
    expect(built.data.thanks.length >= 2).toBe(true);
    expect(built.data.thanks[0]).toContain('Vortex Tracker II');
    for (const line of built.data.thanks) expect(/[*`]|^- /.test(line), line).toBe(false);
  });
  it('is loaded with the About screen, never at start-up', () => {
    const App = load('src/app.js');
    expect(App.files.start.includes(make.OUT_REL)).toBe(false);
    // The About screen's own files come with it; none is in the start-up list.
    expect(App.files.onDemand.about.includes(make.OUT_REL)).toBe(true);
    App.files.onDemand.about.forEach((f) => expect(App.files.start.includes(f), f).toBe(false));
  });
  it('attaches to App.ui.notices', () => {
    const App = load(make.OUT_REL);
    expect(App.ui.notices.components.length).toBe(components.length);
    expect(App.ui.notices.thanks).toEqual(built.data.thanks);
  });
});
