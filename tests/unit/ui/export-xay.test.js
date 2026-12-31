// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: EXP-008, EXP-012, EXP-013, FMT-003, NFR-007. The Export dialog's
// workings for the .xay (help text AF, 26 November 2026; the 2.0 file of
// FMT-042 since 31 December 2026): the .xay tile in
// Pro view under the other formats, its file and what the ready check says
// of it; the PT3 refusal then naming .xay; the .tap tile's Address and Song
// address in Pro view (docs/design/game-export.md section 2, the fields of
// the .asm tile); and the ready-check lines of .tap and .asm in their final
// wording, with no stand-in left.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const fs = require('node:fs');
const z80 = require('../../helpers/z80-harness.js');
const simple = require('../../helpers/simple-songs.js');
const { pt3 } = require('../../helpers/golden-songs.js');

const App = load('src/ui/export-model.js');
load('src/presets/sound-library.js');
const model = App.ui.exportModel;
const F = App.formats;
const core = App.core;
const t = App.ui.t;
const app = App.identity.name;

function tune(title) {
  const s = core.createSong({ title: title === undefined ? 'Neon Harbour' : title, rows: 8, speed: 3 });
  s.samples = [{ name: '', loop: 0, frames: [{ tone: true, noise: false, env: false, volume: 15, pitch: 0, noiseOffset: 0, volumeSlide: 0 }] }]; global.App.core.storeInstruments(s);
  s.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
  s.patterns[0].channels['1B'][4] = { note: 67, sample: 0 };
  require('../../helpers/song-held.js').held(global.App.core, s);
  return s;
}
const choice = (files, extra) => model.cleanChoice(Object.assign({ target: 'ZX128', files, own: true }, extra || {}));
const texts = (lines) => lines.map((l) => l.text);

// Every Spectrum export plays the one complete player (EXP-044).
load('src/formats/mixed.js');

describe('the .xay tile (help text AF): Pro view, with the other formats', () => {
  it('is a ready tile after .pt3, for the 128K and the Pentagon, not PC; worded "XAY song file"', () => {
    const x = model.FILES.find((f) => f.id === 'xay');
    expect(x).toEqual({ id: 'xay', ext: '.xay', group: 'other', ready: true, pro: true });
    expect(model.FILES.map((f) => f.id).indexOf('xay')).toBe(model.FILES.map((f) => f.id).indexOf('pt3') + 1);
    expect(model.usable('xay', 'ZX128')).toBe(true);
    expect(model.usable('xay', 'PENTAGON')).toBe(true);
    expect(model.usable('xay', 'PC')).toBe(false);
    expect(t('export.fmt.xay')).toBe('XAY song file');
  });

  it('is shown in Pro view only: Simple view neither shows nor makes it', () => {
    expect(model.shown('xay', 'pro')).toBe(true);
    expect(model.shown('xay', 'simple')).toBe(false);
    // Every other built file shows in Simple; MP3 and MIDI are not built and are left out until v2.
    for (const f of model.FILES.filter((x) => x.id !== 'xay')) expect(model.shown(f.id, 'simple'), f.id).toBe(f.ready);
    const c = choice(['tap', 'xay']);
    expect(model.forView(c, 'simple').files).toEqual(['tap']);
    expect(model.forView(c, 'pro').files).toEqual(['tap', 'xay']);
    const made = model.makeFiles(tune(), model.forView(c, 'simple'), { untitled: 'Untitled song' });
    expect(made.files.map((f) => f.name)).toEqual(['Neon Harbour.tap']);
  });

  // The .xay is the 2.0 file (FMT-042, src/formats/xay.js): the one
  // player's song data, then the whole song.
  const savedOf = (x) => JSON.parse(core.writeProject(x).text).song;
  it('makes {name}.xay: X, A, Y, version #20, the layout byte, the machine byte, the one player\'s song data, then the song itself', () => {
    const song = pt3('moonlight.pt3');
    song.title = 'Moonlight';
    const made = model.makeFiles(song, choice(['xay']), { untitled: 'Untitled song' });
    expect(made.errors).toEqual([]);
    expect(made.files.map((f) => f.name)).toEqual(['Moonlight.xay']);
    const bytes = made.files[0].bytes;
    expect(Array.from(bytes.subarray(0, 6))).toEqual([0x58, 0x41, 0x59, 0x20, 0x08, 0]);
    // Made for the 128K (the export's first choice): the song there, its tempo kept.
    const on = model.songFor(song, 'ZX128');
    expect(Array.from(bytes)).toEqual(Array.from(F.writeXay(on, { target: 'ZX128' }).bytes));
    const back = F.readXaySong(bytes);
    expect(back.ok).toBe(true);
    expect(JSON.stringify(back.song)).toBe(JSON.stringify(savedOf(on)));
    expect(Array.from(back.data)).toEqual(Array.from(F.buildGame(core.loopCut(on), { target: 'ZX128', what: 'data' }).data));
  });

  it('a song with parts is made as .xay too, its parts kept, on the target chosen', () => {
    const song = simple.simpleSong(App, simple.SONGS['four parts']);
    for (const target of ['ZX128', 'PENTAGON']) {
      const made = model.makeFiles(song, choice(['xay'], { target }), { untitled: 'Untitled song' });
      expect(made.errors).toEqual([]);
      const back = F.readXaySong(made.files[0].bytes);
      expect(back.ok).toBe(true);
      expect(back.machine).toBe(target);
      const s = model.songFor(song, target);
      expect(back.song.patterns.some((p) => p.parts)).toBe(true);
      expect(JSON.stringify(back.song)).toBe(JSON.stringify(savedOf(s)));
    }
  });

  it('a note below C-1, which the compact form refused, is written and reopens as set (FMT-042)', () => {
    const s = tune();
    s.patterns[0].channels['1A'][0] = { note: 22, sample: 0 };      // below C-1
    const made = model.makeFiles(s, choice(['xay']), { untitled: 'Untitled song' });
    expect(made.errors).toEqual([]);
    const back = F.readXaySong(made.files[0].bytes);
    expect(back.ok).toBe(true);
    expect(back.song.patterns[0].channels['1A'][0].note).toBe(22);
  });

  it('with .xay offered, a song PT3 cannot play exactly is pointed to .xay, .tap and .asm (pt3.export.not-fit-next)', () => {
    const s = tune();
    s.patterns[0].parts = { tune: [{ row: 0, length: 2, note: 60 }] };
    s.target.rate = 100;
    const pro = texts(model.readyCheck(s, model.defaultChoice('ZX128'), 'pro'));
    expect(pro).toContain(`Save it as .xay, or as a .tap or .asm, which carry ${app}'s own player and play it exactly.`);
    expect(pro.some((l) => l.startsWith('Save it as a .tap or .asm'))).toBe(false);
    expect(texts(model.readyCheck(s, model.defaultChoice('ZX128'), 'simple'))).toContain('Save it for the Spectrum instead. It plays exactly the same there.');
  });
});

describe('the .tap tile\'s Address and Song address, in Pro view (game-export.md section 2)', () => {
  const blocksOf = (bytes) => z80.readTap(bytes).map((b) => (b.flag === 0 ? z80.readHeader(b) : null)).filter(Boolean);

  it('are empty at first, meaning the usual place, and the choice is otherwise as before', () => {
    expect(model.cleanTap(undefined)).toEqual({ address: '', songAddress: '' });
    expect(model.defaultChoice().tap).toBe(undefined);
    const c = model.setTap(choice(['tap']), { address: '#7000', songAddress: '40000' });
    expect(model.cleanChoice(c).tap).toEqual({ address: '#7000', songAddress: '40000' });
    expect(model.cleanChoice({ target: 'ZX128', files: ['tap'], tap: { address: 7, songAddress: null } }).tap).toBe(undefined);
    expect(model.setTap(c, { address: '', songAddress: '' }).tap).toBe(undefined);
  });

  it('the ready check gives the address the .tap loads the player at, for the empty field to show', () => {
    const seen = {};
    model.readyCheck(pt3('moonlight.pt3'), choice(['tap']), 'pro', { report: seen });
    expect(seen.tapAddress).toBe(F.exportTap(pt3('moonlight.pt3'), { target: 'ZX128', name: 'x' }).spectrum.origin);
    const none = {};
    model.readyCheck(pt3('moonlight.pt3'), choice(['wav']), 'pro', { report: none });
    expect(none.tapAddress).toBe(null);
  });

  it('an address typed: the player is loaded there (decimal or hex), and the start program clears below it', () => {
    const song = pt3('moonlight.pt3');
    for (const typed of ['28000', '#6D60']) {
      const made = model.makeFiles(song, model.setTap(choice(['tap']), { address: typed }), { untitled: 'Untitled song' });
      expect(made.errors).toEqual([]);
      const want = F.exportTap(song, { target: 'ZX128', name: 'Untitled song', tapAddress: 28000 });
      expect(want.spectrum.origin).toBe(28000);
      const blocks = z80.readTap(made.files[0].bytes);
      expect(z80.readBasic(blocks[1].data).find((s) => s.op === 'CLEAR')).toEqual({ op: 'CLEAR', value: 27999 });
    }
  });

  it('a song address typed: the song is a block of its own at that address', () => {
    const song = pt3('moonlight.pt3');
    const made = model.makeFiles(song, model.setTap(choice(['tap']), { songAddress: '40000' }), { untitled: 'Untitled song' });
    expect(made.errors).toEqual([]);
    const heads = blocksOf(made.files[0].bytes);
    // Since ADR-0025 the two blocks may be packed: the song's then loads
    // where it unpacks in place, to 40000 (tests/players/placement.test.js
    // runs it); unpacked, it loads at 40000 itself.
    // The player and the song come first; then the screen (EXP-015), last, to 16,384.
    const all = heads.filter((h) => h.type === 3);
    expect(all.length).toBe(3);
    expect([all[2].param1, all[2].length]).toEqual([16384, 6912]);
    const codes = all.slice(0, 2);
    const r = F.exportTap(song, { target: 'ZX128', name: 'x', songAddress: 40000 });
    expect(codes[1].param1).toBe(r.packed ? r.packed.songLoad : 40000);
    expect(codes[1].param1).toBeGreaterThan(39999);
  });

  // The export no longer picks a form (EXP-044): the lines that it picked the
  // stream form, then the compact one for the song apart, are retired; the
  // complete player keeps the song apart.
  it('a song with parts keeps its song apart when asked, on the complete player', () => {
    const song = simple.simpleSong(App, simple.SONGS['Tune and Bass']);
    const sp = F.buildSpectrum(song, { target: 'ZX128', songAddress: 40000 });
    expect(sp.form).toBe('mixed');
    expect(sp.songBlock.address).toBe(40000);
    const lines = model.readyCheck(song, model.setTap(choice(['tap']), { songAddress: '40000' }), 'pro');
    expect(lines.some((l) => l.text === t('export.tap.not-apart'))).toBe(false);
  });

  // A sound longer than the 64 lines the compact form holds (its late-buzz
  // song, used here before, is now held by the buzz slide).
  // Turned round (EXP-044): the fallback to the stream form, which had no song
  // apart, is retired; the complete player holds this song apart too.
  it('a song the compact form cannot hold keeps its song apart on the complete player', () => {
    const song = core.createSong({ title: 'Long sound', rows: 8, speed: 3 });
    const line = { tone: true, noise: false, env: false, volume: 12, pitch: 0, noiseOffset: 0, volumeSlide: 0 };
    song.samples = [{ name: '', loop: 64, frames: Array.from({ length: 65 }, () => Object.assign({}, line)) }]; global.App.core.storeInstruments(song);
    song.patterns[0].channels['1A'][0] = { note: 60, sample: 0 };
    expect(F.buildSpectrum(song, { target: 'ZX128', songAddress: 40000, form: 'compact' }).compactReasonId).toBe('sound-long');
    const sp = F.buildSpectrum(song, { target: 'ZX128', songAddress: 40000 });
    expect(sp.form).toBe('mixed');
    expect(sp.songBlock.address).toBe(40000);
    const lines = model.readyCheck(song, model.setTap(choice(['tap']), { songAddress: '40000' }), 'pro');
    expect(lines.some((l) => l.text === t('export.tap.not-apart'))).toBe(false);
  });

  it('an address that is not a number, in the ROM, or too high for a .tap holds the export back, in words', () => {
    const song = pt3('moonlight.pt3');
    const check = (changes) => model.readyCheck(song, model.setTap(choice(['tap']), changes), 'pro').filter((l) => l.blocking).map((l) => l.text);
    expect(check({ address: 'here' })).toEqual([t('export.game.address-help')]);
    expect(check({ address: '16000' })).toEqual([t('export.game.rom')]);
    expect(check({ address: '50000' })).toEqual([t('export.game.past-end')]);
    expect(check({ songAddress: 'x' })).toEqual([t('export.game.song-address-help')]);
    expect(check({ songAddress: '1000' })).toEqual([t('export.game.rom')]);
    expect(check({ address: '28000' })).toEqual([]);
  });

  it('Simple view has no such fields: the .tap is made the usual way', () => {
    const c = model.setTap(choice(['tap']), { address: '28000', songAddress: '40000' });
    expect(model.forView(c, 'simple').tap).toBe(undefined);
    const song = pt3('moonlight.pt3');
    const made = model.makeFiles(song, model.forView(c, 'simple'), { untitled: 'Untitled song' });
    const usual = model.makeFiles(song, choice(['tap']), { untitled: 'Untitled song' });
    expect(Array.from(made.files[0].bytes)).toEqual(Array.from(usual.files[0].bytes));
  });
});

describe('help text AF: the .tap and .asm ready-check lines in their final words, no stand-in left', () => {
  it('each line is worded as AF gives it', () => {
    const say = (file, id, values) => model.sentence(file, { id, values }, 'pro').text;
    expect(say('tap', 'trimmed', { n: 51 })).toBe('The player carries only what this song uses: 51 bytes smaller than the whole player.');
    expect(say('asm', 'trimmed', { n: 51 })).toBe('The player carries only what this song uses: 51 bytes smaller than the whole player.');
    expect(say('tap', 'packed', { n: 489 })).toBe('The file is packed and unpacks itself when it loads, once, before the music starts: 489 bytes smaller.');
    expect(say('asm', 'needs', { features: ['noise', 'envelope'] })).toBe('This song needs a player with: buzz and hiss.');
    // The compact reference's savings are no longer said, in any file or view
    // (FMT-042, EXP-044: no ready check has a "Made smaller with" line).
    for (const file of ['tap', 'asm', 'xay']) {
      for (const view of ['pro', 'simple']) {
        expect(model.sentence(file, { id: 'xay-items', values: { items: ['rule', 'endings', 'selfState'] } }, view), file + ' ' + view).toBe(null);
      }
    }
    // Every part is said by its group (help text AK), the older parts too;
    // the hover list and the .asm header keep each part's own name.
    const FEATURES = {
      noise: ['noise', 'buzz and hiss'], envelope: ['the envelope', 'buzz and hiss'], ornaments: ['ornaments', 'sound shapes'],
      effects: ['effects', 'slides'], 'volume-slides': ['volume slides', 'volume and fade'], 'channel-volumes': ['channel volumes', 'volume and fade'],
      'many-sounds': ['more than 32 instruments', 'song layout'], 'many-ornaments': ['more than 15 ornaments', 'song layout'],
      'shared-endings': ['shared endings', 'song layout'], 'shifted-copies': ['shifted copies', 'song layout'],
      'volume-rule': ['volume rows worked out at the start', 'song layout'], 'numbered-tracks': ['numbered tracks', 'song layout'],
      'header-counts': ['a shorter header', 'song layout'], events: ['event markers', 'events'],
    };
    for (const [id, [words, group]] of Object.entries(FEATURES)) {
      const line = model.sentence('asm', { id: 'needs', values: { features: [id] } }, 'pro');
      expect(line.text, id).toBe(`This song needs a player with: ${group}.`);
      expect(line.parts, id).toBe(words);
    }
    // The stream player is a whole player, not a part of one: said by its name.
    expect(say('asm', 'needs', { features: ['stream-player'] })).toBe('This song needs a player with: the stream player.');
    expect(t('export.tap.not-apart')).toBe('The stream player can\'t keep the song apart, so the song stays straight after the player. Use the compact player to place it apart.');
  });

  it('help text AK: each finer part has its .asm header name, the sentence on screen says its group once, and the hover list names every part', () => {
    const say = (file, id, values) => model.sentence(file, { id, values }, 'pro');
    const AK = {
      'tone-slides': ['tone slides', 'slides'], glides: ['glides', 'slides'], 'sound-lines': ['sound lines', 'sound shapes'],
      'ornament-steps': ['ornament steps', 'sound shapes'], 'on-off': ['sound on and off', 'sound shapes'], 'note-offs': ['note offs', 'sound shapes'],
      spacing: ['row spacing', 'timing'], 'speed-changes': ['speed changes', 'timing'], 'env-slides': ['buzz slides', 'buzz and hiss'],
      'base-noise': ['base hiss', 'buzz and hiss'], 'period-offsets': ['pitch offsets', 'fine tuning'], 'two-byte-lines': ['two-byte lines', 'song layout'],
      'four-byte-lines': ['four-byte lines', 'song layout'], 'stored-volume-rows': ['stored volume rows', 'song layout'],
      'tracks-by-offset': ['tracks by offset', 'song layout'], 'header-offsets': ['header offsets', 'song layout'],
    };
    for (const [n, [header, group]] of Object.entries(AK)) {
      expect(t('export.feature.' + n), n).toBe(header);
      expect(App.ui.hasString('placeholder.export.feature.' + n), n).toBe(false);
      expect(say('asm', 'needs', { features: ['noise', n] }).text).toBe('This song needs a player with: buzz and hiss' + (group === 'buzz and hiss' ? '' : ', ' + group) + '.');
    }
    const all = Object.keys(AK);
    const line = say('asm', 'needs', { features: all });
    expect(line.text).toBe('This song needs a player with: slides, sound shapes, timing, buzz and hiss, fine tuning, song layout.');
    expect(line.parts).toBe(all.map((n) => AK[n][0]).join(', '));
    const player = say('asm', 'player-parts', { features: ['noise', 'tone-slides', 'glides', 'events', 'fade'] });
    expect(player.text).toBe('This player plays: buzz and hiss, slides, events, volume and fade.');
    expect(player.parts).toBe('noise, tone slides, glides, event markers, volume and fade');
    expect(t('export.tap.too-low', { addr: '24,064' })).toBe("A .tap can't start below 24,064: BASIC and the loader need the memory under it.");
  });

  it('the compact form\'s limits are said as 256 instruments and 255 ornaments', () => {
    expect(t('export.reason.sounds')).toBe('it uses more than 256 instruments');
    expect(t('export.reason.ornaments')).toBe('it uses more than 255 ornaments');
  });

  it('the needs line names the noise order, sound lanes and moves with their own words (help text export.feature.noise-order, .lanes, .moves)', () => {
    const say = (file, id, values) => model.sentence(file, { id, values }, 'pro');
    const WORDS = { 'noise-order': 'a noise order', lanes: 'sound lanes', moves: 'moves' };
    for (const [n, words] of Object.entries(WORDS)) {
      expect(t('export.feature.' + n), n).toBe(words);
      expect(App.ui.hasString('placeholder.export.feature.' + n), n).toBe(false);
      const line = say('asm', 'needs', { features: [n] });
      expect(line.text, n).toBe('This song needs a player with: ' + words + '.');
      expect(line.parts, n).toBe(words);
    }
    // A player trimmed to a song that uses them needs each by name; one without, none of them.
    const base = { form: 'compact', events: false, data: null };
    const without = F.gameNeeds(Object.assign({ playerBuild: { name: 'compact', switches: [] } }, base));
    const withThem = F.gameNeeds(Object.assign({ playerBuild: { name: 'compact', switches: ['NOISEORD', 'ITEM_LANES', 'ITEM_MOVES'] } }, base));
    expect(withThem.filter((x) => without.indexOf(x) === -1).sort()).toEqual(['lanes', 'moves', 'noise-order']);
    for (const n of Object.keys(WORDS)) expect(without.indexOf(n), n).toBe(-1);
  });

  it('no stand-in id of these lines is left in the text table or the code', () => {
    const ids = ['export.form.trimmed', 'export.packed', 'export.needs', 'export.tap.not-apart'];
    // The savings line and its words are taken out (FMT-042), not left as stand-ins.
    for (const id of ['export.xay-items'].concat(['rule', 'endings', 'shifted', 'numbered', 'counts', 'loopRegs', 'selfState', 'bars'].map((x) => 'export.item.' + x))) {
      expect(App.ui.hasString(id), id).toBe(false);
      expect(App.ui.hasString('placeholder.' + id), 'placeholder.' + id).toBe(false);
    }
    for (const x of ['noise', 'envelope', 'ornaments', 'effects', 'volume-slides', 'channel-volumes', 'many-sounds', 'many-ornaments',
      'shared-endings', 'shifted-copies', 'events', 'stream-player']) ids.push('export.feature.' + x);
    for (const id of ids) {
      expect(App.ui.hasString(id), id).toBe(true);
      expect(App.ui.hasString('placeholder.' + id), 'placeholder.' + id).toBe(false);
    }
    for (const file of ['src/ui/export-model.js', 'src/ui/strings-export-en.js']) {
      const src = fs.readFileSync(file, 'utf8');
      for (const id of ids) expect(src.includes("'placeholder." + id), file + ' ' + id).toBe(false);
    }
    expect(App.ui.hasString('pt3.export.not-fit-next-tap')).toBe(false);
  });

  // The trimmed player and its savings are the compact reference's (EXP-044):
  // asked for by name; the packing line is every .tap's.
  it('a .tap of a real song says it in those words', () => {
    const whole = texts(model.readyCheck(pt3('moonlight.pt3'), choice(['tap']), 'pro'));
    expect(whole.some((l) => /^The file is packed and unpacks itself when it loads, once, before the music starts: [\d,]+ bytes smaller\.$/.test(l))).toBe(true);
    const lines = texts(model.readyCheck(pt3('moonlight.pt3'), choice(['tap'], { form: 'compact' }), 'pro'));
    expect(lines.some((l) => /^The player carries only what this song uses: [\d,]+ bytes smaller than the whole player\.$/.test(l))).toBe(true);
    expect(lines.some((l) => /^The file is packed and unpacks itself when it loads, once, before the music starts: [\d,]+ bytes smaller\.$/.test(l))).toBe(true);
    expect(lines.some((l) => l.startsWith('Made smaller with: '))).toBe(false);
  });
});
