// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: CNV-006, FMT-010. Which files File, Import takes as a recording to
// copy as a song (import-export.md section 10 point 1).
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/song-files.js');
const is = App.ui.isRecordingFile;

const bytes = (...a) => Uint8Array.from(a);
const ascii = (s) => Array.from(s).map((c) => c.charCodeAt(0));

describe('which files are recordings', () => {
  it('by the ending', () => {
    ['a.wav', 'B.MP3', 'c.ogg', 'd.flac', 'e.m4a'].forEach((name) => expect(is({ name, bytes: bytes(0, 0, 0, 0) })).toBe(true));
    ['a.pt3', 'b.mid', 'c.txt', 'd.psg', 'e.xml'].forEach((name) => expect(is({ name, bytes: bytes(0, 0, 0, 0) })).toBe(false));
  });
  it('by how the file starts, where the name does not say', () => {
    const riff = bytes(...ascii('RIFF'), 0, 0, 0, 0, ...ascii('WAVE'));
    expect(is({ name: 'song', bytes: riff })).toBe(true);
    expect(is({ name: 'song', bytes: bytes(...ascii('ID3'), 3, 0) })).toBe(true);
    expect(is({ name: 'song', bytes: bytes(...ascii('OggS'), 0) })).toBe(true);
    expect(is({ name: 'song', bytes: bytes(...ascii('fLaC'), 0) })).toBe(true);
    expect(is({ name: 'song', bytes: bytes(0, 0, 0, 0x20, ...ascii('ftypM4A ')) })).toBe(true);
    expect(is({ name: 'song', bytes: bytes(...ascii('MThd'), 0, 0) })).toBe(false);
    expect(is({ name: 'song', bytes: bytes(0xff, 0xfb, 0x90, 0x00) })).toBe(false);
  });
  it('offers every ending the import picker accepts', () => {
    expect(App.ui.RECORDING_EXTENSIONS).toEqual(['.wav', '.mp3', '.ogg', '.flac', '.m4a']);
  });
});

