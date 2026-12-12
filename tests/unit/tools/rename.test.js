// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: NFR-009. The rename tool's text handling, tested with made-up names.
'use strict';
const { describe, it, expect } = require('../../helpers/harness.js');
const { readFileSync } = require('node:fs');
const { parseArgs, nextIdentity, replacementPairs, renameText, renameIdentitySource } = require('../../../scripts/rename.js');

const OLD = {
  name: 'OldTune', shortName: 'OldTune', packageName: 'oldtune',
  fileExtension: '.OldTune', webAddress: 'OldTune.example.org', oldFileExtensions: [],
};

describe('rename tool', () => {
  it('reads its options', () => {
    expect(parseArgs(['--name', 'NewTune', '--docs', '--dry-run'])).toEqual({ name: 'NewTune', docs: true, dryRun: true });
    expect(() => parseArgs(['--name'])).toThrow();
    expect(() => parseArgs(['--colour', 'red'])).toThrow();
  });

  it('derives the other fields from the new name', () => {
    expect(nextIdentity(OLD, { name: 'NewTune' })).toEqual({
      name: 'NewTune', shortName: 'NewTune', packageName: 'newtune',
      fileExtension: '.NewTune', webAddress: 'NewTune.example.org',
    });
  });

  it('lets each field be set on its own', () => {
    const n = nextIdentity(OLD, { name: 'New Tune', short: 'NT', package: 'new-tune', ext: 'ntune', web: 'nt.example.org' });
    expect(n).toEqual({ name: 'New Tune', shortName: 'NT', packageName: 'new-tune', fileExtension: '.ntune', webAddress: 'nt.example.org' });
  });

  it('rejects a missing or unusable name', () => {
    expect(() => nextIdentity(OLD, {})).toThrow();
    expect(() => nextIdentity(OLD, { name: '9lives' })).toThrow();
    expect(() => nextIdentity(OLD, { name: 'New', package: 'Has Capitals' })).toThrow();
  });

  it('replaces every old value, the longest first, in one pass', () => {
    const pairs = replacementPairs(OLD, nextIdentity(OLD, { name: 'NewTune' }));
    const text = '# OldTune\nOpen song.OldTune at https://OldTune.example.org\n"name": "oldtune"';
    expect(renameText(text, pairs)).toBe('# NewTune\nOpen song.NewTune at https://NewTune.example.org\n"name": "newtune"');
  });

  it('does not replace a new value a second time', () => {
    // The new name contains the old one: a second pass would double it.
    const pairs = replacementPairs(OLD, nextIdentity(OLD, { name: 'OldTuneTwo' }));
    expect(renameText('OldTune', pairs)).toBe('OldTuneTwo');
  });

  it('keeps unchanged values intact when only the shown name changes', () => {
    const old = { ...OLD, name: 'OldTune', shortName: 'OldTune' };
    const next = nextIdentity(old, { name: 'Old-Tune', ext: '.OldTune', web: 'OldTune.example.org', package: 'oldtune' });
    const pairs = replacementPairs({ ...old, sourceAddress: 'https://example.org/x/OldTune' }, next);
    const text = 'OldTune opens song.OldTune from OldTune.example.org and https://example.org/x/OldTune';
    expect(renameText(text, pairs)).toBe('Old-Tune opens song.OldTune from OldTune.example.org and https://example.org/x/OldTune');
  });

  it('leaves text alone when nothing changes', () => {
    expect(replacementPairs(OLD, { ...OLD })).toEqual([]);
    expect(renameText('OldTune', [])).toBe('OldTune');
  });

  it('rewrites the identity file and remembers the old extension', () => {
    const src = [
      "name: 'OldTune',", "shortName: 'OldTune',", "packageName: 'oldtune',",
      "fileExtension: '.OldTune',", "webAddress: 'OldTune.example.org',",
      'oldFileExtensions: Object.freeze([]),',
    ].join('\n');
    const out = renameIdentitySource(src, OLD, nextIdentity(OLD, { name: 'NewTune' }));
    expect(out).toContain("name: 'NewTune',");
    expect(out).toContain("packageName: 'newtune',");
    expect(out).toContain("fileExtension: '.NewTune',");
    expect(out).toContain("webAddress: 'NewTune.example.org',");
    expect(out).toContain("oldFileExtensions: Object.freeze(['.OldTune']),");
    expect(out).not.toContain('OldTune.example.org');
  });

  it('the real identity file can be rewritten (nothing is saved)', () => {
    const identity = require('../../helpers/identity.js');
    const src = readFileSync('src/identity.js', 'utf8');
    const out = renameIdentitySource(src, identity, nextIdentity(identity, { name: 'NewTune' }));
    expect(out).toContain("name: 'NewTune',");
    expect(out).toContain(`oldFileExtensions: Object.freeze(['${identity.fileExtension}'])`);
    // The sound file's extension follows the project file's.
    expect(out).toContain("soundFileExtension: '.NewTunesounds',");
    expect(out).toContain("soundFileMark: '" + identity.soundFileMark + "',");
  });
});
