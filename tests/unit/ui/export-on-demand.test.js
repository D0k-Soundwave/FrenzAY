// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NFR-002, NFR-008, NFR-007. The Export dialog's styles and wording
// load with it on first use, not at start-up (import-export.md 8): the
// start-up files hold none of them, and the export group brings them.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const { readFileSync } = require('node:fs');

const App = load('src/app.js');

// The keys the start-up text table defines.
function keysOf(file) {
  return Array.from(readFileSync(file, 'utf8').matchAll(/^\s+'([a-z0-9.-]+)':/gm), (m) => m[1]);
}

describe('the Export dialog loads its own styles and wording', () => {
  it('the start-up text table holds only what is needed before Export is opened', () => {
    const exportKeys = keysOf('src/ui/strings-en.js').filter((k) => /^export\.|\.export\./.test(k));
    // The menu command, and the sentence for when the export files cannot load.
    expect(exportKeys).toEqual(['export.load-failed']);
  });

  it('the start-up style sheets hold no Export dialog rules', () => {
    for (const file of ['src/ui/base.css', 'src/ui/frame.css']) {
      expect(readFileSync(file, 'utf8').match(/\.(export|tile|ready)-?[a-z]*/g), file).toBe(null);
    }
  });

  it('the export group brings them: its wording before the dialog, its style sheet with it', () => {
    const group = App.files.onDemand.export;
    expect(group).toContain('src/ui/strings-export-en.js');
    expect(group).toContain('src/ui/export.css');
    expect(group.indexOf('src/ui/strings-export-en.js')).toBeLessThan(group.indexOf('src/ui/export-dialog.js'));
  });

  it('the one player loads with the Export dialog, never at start-up (EXP-044)', () => {
    for (const group of [App.files.onDemand.export, App.files.onDemand.players]) expect(group).toContain('src/players/index.js');
    expect(App.files.onDemand.export).toContain('src/formats/mixed.js');
    expect(App.files.start).not.toContain('src/formats/mixed.js');
    expect(App.files.start.filter((f) => f.startsWith('src/players/'))).toEqual([]);
  });

  it('the wording loaded later joins the table: what was there stays', () => {
    const ui = load('src/ui/strings-en.js').ui;
    expect(ui.t('file.save-as')).toBe('Save as…');
    load('src/ui/strings-export-en.js');
    expect(ui.t('export.go', { n: 2 })).toBe('Save 2 files');
    expect(ui.t('file.save-as')).toBe('Save as…');
  });
});
