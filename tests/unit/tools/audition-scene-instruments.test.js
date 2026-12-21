// SPDX-License-Identifier: GPL-3.0-or-later
// The instrument audition page tool (scripts/audition-scene-instruments.js):
// a measuring tool only, nothing of it is shipped. Built here from two of
// the golden test songs set out as a scene songs folder (under
// test-results/, which git ignores). Proves the sounds come in order of the
// songs using them, then the song's rating; that each carries its own part's
// window, a working name and its song's own bytes; that the own part played
// solo from those bytes sounds only its channel; and that the page loads
// every file it names by a relative path that exists, from the folder.
'use strict';
const heldSong = (s) => require('../../helpers/song-held.js').held(global.App.core, s);
const fs = require('node:fs');
const path = require('node:path');
const { describe, it, expect, load } = require('../../helpers/harness.js');

const App = load('src/formats/stc.js');
load('src/analysis/copy-sound.js');
load('src/presets/part-sounds.js');
load('src/allocator/planner.js');
const A = require('../../../scripts/audition-scene-instruments.js');
const P = require('../../../scripts/audition-parts.js');

const ROOT = path.join(__dirname, '..', '..', '..');
const HERE = path.join(ROOT, 'test-results', 'audition-tool-unit');
const SONGS = [['moonlight.pt3', '4.10'], ['timeup.pt3', '4.60']];

function fixture() {
  const dir = path.join(HERE, 'songs');
  fs.mkdirSync(path.join(dir, 'golden'), { recursive: true });
  const rows = ['group\tzxart_id\trating\tauthor_ids\tformat\ttitle\tfile\tsource'];
  SONGS.forEach(([file, rating], i) => {
    fs.copyFileSync(path.join(ROOT, 'tests', 'golden', 'pt3', file), path.join(dir, 'golden', file));
    rows.push(['golden', String(i + 1), rating, '0', 'PT3', file.replace('.pt3', ''), file, 'test song ' + (i + 1)].join('\t'));
  });
  fs.writeFileSync(path.join(dir, 'provenance.tsv'), rows.join('\n') + '\n');
  return dir;
}

const silentChannel = (f, k) => f[2 * k] === 0 && f[2 * k + 1] === 0 && f[8 + k] === 0 && (f[7] & (1 << k)) !== 0 && (f[7] & (1 << (k + 3))) !== 0;

describe('instrument audition tool: the page data', () => {
  const songsDir = fixture();
  const made = A.build(App, songsDir, {});
  const firsts = made.sounds.filter((s) => !s.of);

  it('orders each category by the songs using it, then the song\'s rating', () => {
    expect(firsts.length).toBeGreaterThan(3);
    const byType = {};
    firsts.forEach((s) => { (byType[s.type] = byType[s.type] || []).push(s); });
    Object.keys(byType).forEach((type) => {
      const list = byType[type];
      for (let i = 1; i < list.length; i++) {
        const a = list[i - 1];
        const b = list[i];
        expect(a.groupSongs > b.groupSongs || (a.groupSongs === b.groupSongs && Number(a.rating) >= Number(b.rating))).toBe(true);
      }
    });
  });

  it('gives every sound a name, traits, its own part\'s window and its song\'s own bytes', () => {
    made.sounds.forEach((s) => {
      expect(s.name.length).toBeGreaterThan(0);
      expect(s.window.toBar - s.window.fromBar).toBe(Math.min(P.PART_BARS, s.window.bars));
      expect(s.range.low).toBeLessThanOrEqual(s.range.high);
      const song = made.songs[s.play.song];
      expect(!!song).toBe(true);
      expect(Buffer.from(song.bytes, 'base64').equals(fs.readFileSync(path.join(songsDir, s.play.song)))).toBe(true);
    });
    const similar = made.sounds.filter((s) => s.of);
    similar.forEach((s) => expect(firsts.some((f) => f.id === s.of && f.similar.some((m) => m.id === s.id))).toBe(true));
  });

  it('plays each own part solo from the carried bytes on its channel alone', () => {
    const read = {};
    firsts.forEach((s) => {
      if (!read[s.play.song]) {
        const song = App.formats.importPT3(Buffer.from(made.songs[s.play.song].bytes, 'base64')).song;
        read[s.play.song] = { song: song, played: App.core.sequenceSong(heldSong(song)) };
      }
      const r = read[s.play.song];
      const frames = P.partFrames(r.song, r.played, s.window, true);
      expect(frames.length).toBeGreaterThan(0);
      let heard = 0;
      frames.forEach((f) => {
        [0, 1, 2].filter((k) => k !== s.window.channel).forEach((k) => expect(silentChannel(f, k)).toBe(true));
        if ((f[8 + s.window.channel] & 0x1f) > 0) heard += 1;
      });
      expect(heard).toBeGreaterThan(0);
    });
  });

  it('writes a page whose every script loads by a relative path that exists', () => {
    const out = path.join(HERE, 'audition');
    A.write(App, songsDir, out);
    const html = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
    const srcs = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);
    expect(srcs.length).toBeGreaterThan(10);
    expect(srcs.indexOf('data.js')).toBe(srcs.length - 1);
    srcs.forEach((src) => {
      expect(/^(file:|https?:|\/)/.test(src)).toBe(false);
      expect(fs.existsSync(path.join(out, src))).toBe(true);
    });
    expect(srcs.some((src) => src.endsWith('scripts/audition-parts.js'))).toBe(true);
    expect(srcs.some((src) => src.endsWith('src/formats/pt3.js'))).toBe(true);
  });
});
