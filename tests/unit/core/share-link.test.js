// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-032, UIX-034. A song as a link: packed after the # of the app's own address, compressed by the
// browser, read back offline; the versions kept in a project never travel in a link.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/platform/share-link.js');
const link = App.platform.shareLink;
const { createSong } = App.core;

describe('a song as a link', () => {
  it('is packed after # on the given address and reads back as the same song', async () => {
    const song = createSong({ title: 'Neon Harbour' });
    const made = await link.make(song, 'https://example.test/app/');
    expect(made.ok).toBe(true);
    expect(made.link.startsWith('https://example.test/app/#s=')).toBe(true);
    expect(made.link.indexOf('/#s=')).toBe(made.link.indexOf('#s=') - 1);
    const back = await link.read(made.link);
    expect(back.ok).toBe(true);
    expect(back.song.title).toBe('Neon Harbour');
    expect(JSON.stringify(back.song)).toBe(JSON.stringify(song));
  });
  it('reads from the hash alone and from a link with other words around it', async () => {
    const made = await link.make(createSong({ title: 'Hash' }), 'x:');
    const hash = made.link.slice(made.link.indexOf('#'));
    expect((await link.read(hash)).song.title).toBe('Hash');
    expect((await link.read('  ' + made.link + '  \n')).song.title).toBe('Hash');
  });
  it('never carries the versions kept in the project', async () => {
    const song = createSong({ title: 'Versions' });
    song.versions = [{ name: 'A', time: 1, song: createSong({ title: 'Old' }) }];
    const back = await link.read((await link.make(song, 'x:')).link);
    expect(back.ok).toBe(true);
    expect(back.song.versions).toBe(undefined);
    expect(song.versions.length).toBe(1);
  });
  it('says plainly when there is no song in the text or it is damaged', async () => {
    const none = await link.read('https://example.test/app/');
    expect(none.ok).toBe(false);
    expect(none.none).toBe(true);
    const bad = await link.read('https://example.test/app/#s=@@@@');
    expect(bad.ok).toBe(false);
    const torn = await link.read('https://example.test/app/#s=eJxLTEoGAAJNASc');
    expect(torn.ok).toBe(false);
  });
  it('finds the packed text of a hash', () => {
    expect(link.packedIn('#s=abc')).toBe('abc');
    expect(link.packedIn('https://a.b/#s=abc&x=1')).toBe('abc');
    expect(link.packedIn('https://a.b/#song=xyz')).toBe('xyz');
    expect(link.packedIn('https://a.b/#other')).toBe('');
  });
});
