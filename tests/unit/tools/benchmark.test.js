// SPDX-License-Identifier: GPL-3.0-or-later
// The realism benchmark (scripts/benchmark.js): a measuring tool only,
// nothing of it is shipped. Proves that versions with the same recipe are
// merged under every name they came from, that the attack is scored on its
// own (rise, pitch at the start, colour at the start, hiss at the start),
// that every version of a sound is set to the same loudness, that the
// blind order is fixed for a sound and holds the reference and the anchor,
// that the mark files of every listening page are read, that the score
// fitted to marks finds the weights marks were made with and is judged on
// sounds it was not fitted to, and that the listening page is one
// self-contained file with 1 to 5 per version, saved in the browser and
// exported.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');

const App = load('src/analysis/copy-sound.js');
load('src/engine/render.js');
const B = require('../../../scripts/benchmark.js');
const A = App.analysis;

const RATE = 44100;
// A note: a sine at hz for `seconds`, rising over `rise` seconds, with
// `hiss` seconds of noise at the start and `blip` seconds a semitone up.
function note(o) {
  const n = Math.round(o.seconds * RATE);
  const x = new Float32Array(n);
  let seed = 12345;
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const hz = o.blip && t < o.blip ? o.hz * Math.pow(2, 1 / 12) : o.hz;
    ph += (2 * Math.PI * hz) / RATE;
    const g = o.rise ? Math.min(1, t / o.rise) : 1;
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const noise = o.hiss && t < o.hiss ? ((seed / 0x7fffffff) * 2 - 1) * 0.8 : 0;
    x[i] = 0.5 * g * Math.sin(ph) * (noise ? 0.2 : 1) + noise;
  }
  return x;
}
const heardOf = (x) => A.heard(A.recording([x], RATE));

describe('benchmark: versions', () => {
  it('merges versions with the same recipe, keeping every name in order', () => {
    const v = B.versionsOf([
      { version: 'library', sound: { volume: 'F' } },
      { version: 'fit 2', sound: { volume: 'FE', fade: 1 } },
      { version: 'fit 3', sound: { fade: 1, volume: 'FE' } },
      { version: 'range refit', sound: { volume: 'F' } },
      { version: 'missing', sound: null }
    ]);
    expect(v.length).toBe(2);
    expect(v[0].names).toEqual(['library', 'range refit']);
    expect(v[1].names).toEqual(['fit 2', 'fit 3']);
    expect(v[0].version).toBe('library');
  });
  it('the anchor is the plain chip sound, held at full level', () => {
    expect(B.ANCHOR).toEqual({ volume: 'F' });
  });
});

describe('benchmark: the attack on its own', () => {
  const real = heardOf(note({ hz: 440, seconds: 0.6, rise: 0.005 }));
  const on = [0];
  it('a copy scores 100 in every part of the attack', () => {
    const p = B.attackParts(A, real, real, on);
    expect(p.rise).toBeCloseTo(1, 2);
    expect(p.startPitch).toBeCloseTo(1, 2);
    expect(p.startColour).toBeCloseTo(1, 2);
    expect(p.hiss).toBeCloseTo(1, 2);
  });
  it('a slow rise loses on the rise', () => {
    const slow = B.attackParts(A, heardOf(note({ hz: 440, seconds: 0.6, rise: 0.15 })), real, on);
    expect(slow.rise).toBeLessThan(0.85);
  });
  it('hiss at the start loses on the hiss', () => {
    const hissy = B.attackParts(A, heardOf(note({ hz: 440, seconds: 0.6, rise: 0.005, hiss: 0.06 })), real, on);
    expect(hissy.hiss).toBeLessThan(0.8);
  });
  it('a pitch blip at the start loses on the pitch at the start', () => {
    const blip = B.attackParts(A, heardOf(note({ hz: 440, seconds: 0.6, rise: 0.005, blip: 0.08 })), real, on);
    expect(blip.startPitch).toBeLessThan(0.7);
  });
  it('the attack is scored only over its first 150 ms', () => {
    expect(B.ATTACK_S).toBe(0.15);
    // A difference after 200 ms does not touch the attack.
    const late = note({ hz: 440, seconds: 0.6, rise: 0.005 });
    for (let i = Math.round(0.25 * RATE); i < late.length; i++) late[i] *= 0.1;
    const p = B.attackParts(A, heardOf(late), real, on);
    expect(p.rise).toBeGreaterThan(0.95);
  });
  it('features carry the whole-phrase parts and the attack parts, 0 to 1', () => {
    const f = B.featuresOf(A, real, real, on);
    B.FEATURES.forEach((k) => { expect(f[k]).toBeGreaterThan(0.99); expect(f[k]).toBeLessThan(1.0001); });
    expect(B.oldScore(f, B.OLD_WEIGHT)).toBeCloseTo(100, 0);
  });
  it('finds the starts of hits in a recording as heard', () => {
    const x = new Float32Array(RATE);
    [0.1, 0.5].forEach((s) => { for (let i = 0; i < 2000; i++) x[Math.round(s * RATE) + i] = Math.sin(i / 5) * Math.exp(-i / 600); });
    const at = B.onsetsOf(heardOf(x));
    expect(at.length).toBe(2);
    expect(Math.abs(at[0] - 10)).toBeLessThan(3);
    expect(Math.abs(at[1] - 50)).toBeLessThan(3);
  });
});

describe('benchmark: same loudness, blind order', () => {
  it('sets every version to the same loudness, with no peak over the limit', () => {
    const quiet = note({ hz: 220, seconds: 0.5 }).map((v) => v * 0.05);
    const loud = note({ hz: 330, seconds: 0.5 });
    const g = B.gainsFor([quiet, loud]);
    const lq = B.loudnessOf(quiet) * g[0];
    const ll = B.loudnessOf(loud) * g[1];
    expect(Math.abs(20 * Math.log10(lq / ll))).toBeLessThan(0.1);
    [quiet, loud].forEach((x, i) => { let top = 0; x.forEach((v) => { top = Math.max(top, Math.abs(v * g[i])); }); expect(top).toBeLessThan(B.PEAK_MOST + 1e-9); });
  });
  it('the blind order is the same each time for a sound, and differs between sounds', () => {
    const a = B.blindOrder('violin', 6);
    expect(B.blindOrder('violin', 6)).toEqual(a);
    expect(a.slice().sort()).toEqual([0, 1, 2, 3, 4, 5]);
    const others = ['cello', 'viola', 'flute', 'oboe'].map((s) => B.blindOrder(s, 6).join());
    expect(others.some((o) => o !== a.join())).toBe(true);
  });
});

describe('benchmark: the marks', () => {
  it('reads the range page, the sample page and the benchmark page exports', () => {
    const range = B.parseMarks('sound\tversion\tscore\nbassoon\tbefore\t2\nbassoon\tnew\t4\nbassoon\tnote\tsounds reedy\n', 'range-scores.tsv');
    expect(range).toEqual([
      { page: 'range', sound: 'bassoon', version: 'before', mark: 2 },
      { page: 'range', sound: 'bassoon', version: 'new', mark: 4 }
    ]);
    const lab = B.parseMarks('sound\tversion\tscore\nflute\t2-current\t3\n', 'sample-lab-choices.tsv');
    expect(lab[0]).toEqual({ page: 'sample-lab', sound: 'flute', version: '2-current', mark: 3 });
    const bench = B.parseMarks('sound\tversion\tmark\tfile\treference\nviolin\tfit 3\t5\tviolin-2.wav\tviolin-0.wav\nviolin\tnote\t\tharsh\t\n', 'benchmark-marks.tsv');
    expect(bench).toEqual([{ page: 'benchmark', sound: 'violin', version: 'fit 3', mark: 5, file: 'violin-2.wav', reference: 'violin-0.wav' }]);
    // Keep or improve is not a mark.
    expect(B.parseMarks('sound\tchoice\tnote\nCello\tkeep\t\n', 'sound-choices-2.tsv')).toEqual([]);
  });
  it('finds the marked file and its real recording on a page', () => {
    const html = '<tr><th>Flute</th><td><span>Real</span><audio src="flute-real.wav"></audio></td>' +
      '<td><span>Now</span><audio src="flute-2.wav"></audio><label><input type="radio" name="flute|2-current" value="1">1</label></td></tr>' +
      '<tr><th>Oboe</th><td><span>Now</span><audio src="oboe-2.wav"></audio><input type="radio" name="oboe|2-current" value="1"></td></tr>';
    const links = B.pageLinks(html);
    expect(links['flute|2-current']).toEqual({ file: 'flute-2.wav', reference: 'flute-real.wav' });
    expect(links['oboe|2-current']).toEqual({ file: 'oboe-2.wav', reference: null });
  });
  it('finds the weights the marks were made with, judged on sounds left out', () => {
    // Marks made from the attack and colour alone; the old score weighs
    // loudness and pitch, which these marks ignore.
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const rows = [];
    for (let s = 0; s < 12; s++) {
      for (let v = 0; v < 5; v++) {
        const f = {};
        B.FEATURES.forEach((k) => { f[k] = rnd(); });
        const mark = 1 + 4 * (0.6 * f.rise + 0.4 * f.colour);
        rows.push({ sound: 's' + s, mark: mark, features: f });
      }
    }
    const fit = B.fitMarks(rows);
    expect(fit.enough).toBe(true);
    expect(fit.weights.rise).toBeCloseTo(0.6, 1);
    expect(fit.weights.colour).toBeCloseTo(0.4, 1);
    expect(fit.weights.loudness).toBeLessThan(0.05);
    Object.keys(fit.weights).forEach((k) => expect(fit.weights[k]).toBeGreaterThan(-1e-12));
    expect(fit.cv.fitted.r).toBeGreaterThan(0.95);
    expect(fit.cv.fitted.r).toBeGreaterThan(fit.cv.old.r);
    expect(fit.cv.fitted.rmse).toBeLessThan(fit.cv.old.rmse);
    expect(B.scoreOf(rows[0].features, fit.weights)).toBeGreaterThan(0);
  });
  it('looks for the file names every page exports to, second copies too', () => {
    ['range-scores.tsv', 'range-scores (2).tsv', 'sample-lab-choices.tsv', 'benchmark-marks.tsv', 'benchmark-marks (1).tsv'].forEach((f) => expect(B.MARK_FILE.test(f)).toBe(true));
    ['sound-choices-2.tsv', 'benchmark.json', 'marks.txt'].forEach((f) => expect(B.MARK_FILE.test(f)).toBe(false));
  });
  it('says when there are too few marks to fit', () => {
    const fit = B.fitMarks([{ sound: 'a', mark: 3, features: { loudness: 1 } }]);
    expect(fit.enough).toBe(false);
    expect(fit.needs).toMatch(/marks/);
  });
});

describe('benchmark: the attack tools', () => {
  const FI = require('../../../scripts/fit-instrument.js');
  const machine = App.core.machines.listed()[0].id;
  it('offers hiss at the start, a pitch blip and buzz for a few frames, one change each', () => {
    const plain = { volume: 'ACEF|E', fade: 2 };
    const tools = B.attackTools(plain);
    const kinds = new Set(tools.map((t) => t.tool.kind));
    expect([...kinds].sort()).toEqual(['blip', 'buzz', 'hiss']);
    tools.forEach((t) => {
      const changed = Object.keys(t.sound).filter((k) => JSON.stringify(t.sound[k]) !== JSON.stringify(plain[k]));
      expect(changed.length).toBeGreaterThan(0);
      if (t.tool.kind === 'hiss') expect(t.sound.noise.frames[0]).toBe(0);
      if (t.tool.kind === 'blip') expect(t.sound.slide.frames).toBeLessThan(4);
      if (t.tool.kind === 'buzz') { expect(t.sound.buzz.until).toBeLessThan(4); expect(!!t.sound.lite).toBe(true); expect(FI.breaksR1(t.sound)).toBe(false); }
    });
    expect(plain).toEqual({ volume: 'ACEF|E', fade: 2 });
  });
  it('adds no buzz start to a sound that holds a buzz, and changes every range alike', () => {
    const held = { volume: 'F', buzz: { shape: 8, tone: true }, lite: { volume: 'F' }, ranges: [{ from: 60, sound: { volume: 'E' } }] };
    const tools = B.attackTools(held);
    expect(tools.some((t) => t.tool.kind === 'buzz')).toBe(false);
    tools.filter((t) => t.tool.kind === 'hiss').forEach((t) => expect(t.sound.ranges[0].sound.noise).toEqual(t.sound.noise));
  });
  it('finds the pitch blip a reference starts with', () => {
    const notes = FI.phraseNotes(57).slice(0, 3);
    const base = { volume: 'F', fade: 1 };
    const target = { volume: 'F', fade: 1, slide: { cents: -50, frames: 2 } };
    const real = FI.phraseOurs(App, target, notes, machine);
    const r = B.attackFit({ App: App, FI: FI, machine: machine }, base, notes, real, { tools: B.attackTools(base).filter((t) => t.tool.kind === 'blip') });
    expect(r.improved).toBe(true);
    expect(r.sound.slide).toEqual({ cents: -50, frames: 2 });
    expect(r.after).toBeGreaterThan(r.before);
  });
});

describe('benchmark: marks matched to versions', () => {
  const bench = { tables: [{ name: 'Orchestra', sounds: [
    { id: 'bassoon', name: 'Bassoon', items: [
      { version: 'real', names: ['real'], file: 'bassoon-1.wav', features: null },
      { version: 'library', names: ['library'], file: 'bassoon-2.wav', features: { loudness: 0.5, pitch: 0.5, colour: 0.5, rise: 0.5, startPitch: 0.5, startColour: 0.5, hiss: 0.5 } },
      { version: 'fit 3 (1 Dec)', names: ['fit 3 (1 Dec)', 'range refit (1 Dec)'], file: 'bassoon-3.wav', features: { loudness: 0.7, pitch: 0.7, colour: 0.7, rise: 0.7, startPitch: 0.7, startColour: 0.7, hiss: 0.7 } }
    ] }
  ] }] };
  it('matches benchmark marks by version and range marks by the name of the fit', () => {
    const marks = [
      { page: 'benchmark', sound: 'bassoon', version: 'library', mark: 2 },
      { page: 'range', sound: 'bassoon', version: 'before', mark: 1 },
      { page: 'range', sound: 'bassoon', version: 'new', mark: 4 },
      { page: 'range', sound: 'cello', version: 'new', mark: 4 },
      { page: 'benchmark', sound: 'bassoon', version: 'real', mark: 5 }
    ];
    const r = B.matchMarks(marks, bench);
    expect(r.rows.map((x) => [x.page, x.version, x.mark])).toEqual([['benchmark', 'library', 2], ['range', 'library', 1], ['range', 'fit 3 (1 Dec)', 4]]);
    expect(r.rows[2].features.rise).toBe(0.7);
    expect(r.unmatched.length).toBe(1);
    expect(r.real).toEqual([5]);
  });
  it('re-ranks every version by the fitted score', () => {
    const copy = JSON.parse(JSON.stringify(bench));
    B.rerank(copy, { rise: 1 });
    const items = copy.tables[0].sounds[0].items;
    expect(items[2].scores.fitted).toBeCloseTo(70, 5);
    expect(items[2].rank).toBe(1);
    expect(items[1].rank).toBe(2);
  });
});

describe('benchmark: the listening page', () => {
  const html = B.pageHtml({
    made: '2026-12-02',
    tables: [{ name: 'Orchestra', sounds: [{
      id: 'violin', name: 'Violin', reference: 'recording',
      items: [
        { version: 'real', label: 'A', file: 'violin-0.wav', scores: {} },
        { version: 'library', label: 'B', file: 'violin-1.wav', scores: { old: 60, attack: 55, fitted: null } },
        { version: 'anchor', label: 'C', file: 'violin-2.wav', scores: { old: 30, attack: 20, fitted: null } }
      ]
    }] }]
  });
  it('is one file: no outside scripts, styles or addresses', () => {
    expect(/<script[^>]+src=/.test(html)).toBe(false);
    expect(/<link[^>]+href=/.test(html)).toBe(false);
    expect(/https?:\/\//.test(html)).toBe(false);
  });
  it('has 1 to 5 for every version, hidden names, a store in the browser and an export', () => {
    [1, 2, 3, 4, 5].forEach((m) => expect(html).toContain('name="violin|library" value="' + m + '"'));
    expect(html).toContain('name="violin|real"');
    expect(html).toContain('name="violin|anchor"');
    expect(html).toContain('localStorage');
    expect(html).toContain('benchmark-marks.tsv');
    expect(html).toContain('src="violin-1.wav"');
  });
  it('gives each sound an open reference to compare with, as well as the hidden one, with no marks of its own', () => {
    const open = html.match(/<div class="ref"><b>([^<]*)<\/b>\s*<audio[^>]*src="([^"]+)"/);
    expect(open).not.toBe(null);
    expect(open[1]).toBe('Real');
    expect(open[2]).toBe('violin-0.wav');
    expect(html.indexOf('class="ref"')).toBeLessThan(html.indexOf('class="row"'));
    expect(html.match(/name="violin\|real"/g).length).toBe(5);
    expect(html).toContain('data-ref="violin-0.wav"');
  });
  it('calls a synthesis reference "Reference", not "Real"', () => {
    const synth = B.pageHtml({
      made: '2026-12-02',
      tables: [{ name: 'Synthwave', sounds: [{
        id: 'pad', name: 'Pad', reference: 'synthesis',
        items: [
          { version: 'library', label: 'A', file: 'pad-1.wav', scores: { old: 60, attack: 55, fitted: null } },
          { version: 'real', label: 'B', file: 'pad-2.wav', scores: {} }
        ]
      }] }]
    });
    const open = synth.match(/<div class="ref"><b>([^<]*)<\/b>\s*<audio[^>]*src="([^"]+)"/);
    expect(open[1]).toBe('Reference');
    expect(open[2]).toBe('pad-2.wav');
  });
});

describe('benchmark: soft, medium and loud', () => {
  const FI = require('../../../scripts/fit-instrument.js');
  it('reads the Iowa runs at pp and mf (the 2012 pages the fit uses hold ff alone)', () => {
    const pp = FI.sourcesAtLoudness('pp');
    expect(pp.violin[0].match.test('Violin.arco.pp.sulG.G3B3.aiff')).toBe(true);
    expect(pp.violin[0].match.test('Violin.arco.ff.sulG.G3B3.aiff')).toBe(false);
    expect(pp.violin[0].run).toBe(true);
    expect(pp.violin[0].site).toBe('iowaOld');
    expect(FI.sourcesAtLoudness('mf').bassoon[0].match.test('Bassoon.mf.C3B3.aiff')).toBe(true);
    // Sounds with no such run are left out.
    expect(pp.saxophone).toBe(undefined);
    expect(FI.sourcesAtLoudness('ff')).toBe(FI.SOURCES);
  });
  it('reads the links of the older pages, which end .aiff', () => {
    const html = '<a href="x/Violin.arco.pp.sulG.G3B3.aiff">a</a> <a href="y/Flute.vib.ff.C4.stereo.aif">b</a> <a href="z.wav">c</a>';
    expect(FI.soundLinksOf(html)).toEqual(['x/Violin.arco.pp.sulG.G3B3.aiff', 'y/Flute.vib.ff.C4.stereo.aif']);
  });
  it('switches the fitted sounds by the note\'s loudness', () => {
    const s = B.byLoudness({ soft: { volume: '8' }, medium: { volume: 'B' }, loud: { volume: 'F' } });
    expect(s.loudness.map((x) => x.upTo)).toEqual([5, 10, 15]);
    expect(B.atLoudness(s, 3).volume).toBe('8');
    expect(B.atLoudness(s, 8).volume).toBe('B');
    expect(B.atLoudness(s, 15).volume).toBe('F');
    // A level missing takes the nearest louder one, then the nearest softer.
    const two = B.byLoudness({ soft: null, medium: { volume: 'B' }, loud: { volume: 'F' } });
    expect(B.atLoudness(two, 1).volume).toBe('B');
  });
});

describe('benchmark: the soft folders', () => {
  it('reads the loudness from the folder name', () => {
    expect(B.levelOf('capture-out/instrument-refs-pp')[1]).toBe('pp');
    expect(B.levelOf('capture-out/instrument-refs-mf')[1]).toBe('mf');
    expect(B.levelOf('capture-out/instrument-refs')).toBe(null);
  });
});

describe('benchmark: capped drums scored fairly', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const FI = require('../../../scripts/fit-instrument.js');
  // A ringing hit: hiss dying over `decay` seconds, from 0.1 s.
  function hit(seconds, decay, cutAt) {
    const x = new Float32Array(Math.round(seconds * RATE));
    let seed = 99;
    for (let i = Math.round(0.1 * RATE); i < x.length; i++) {
      const t = i / RATE - 0.1;
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      const fade = cutAt ? Math.max(0, Math.min(1, (cutAt - t) / 0.08)) : 1;
      x[i] = 0.6 * ((seed / 0x7fffffff) * 2 - 1) * Math.exp(-t / decay) * fade;
    }
    return x;
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bench-drum-'));
  const whole = hit(2, 0.6);
  const cut = hit(2, 0.6, 0.54);
  const files = { real: 'k-crash-real.wav', realCut: 'k-crash-real-cut.wav', old: 'k-crash-old.wav', new: 'k-crash-new.wav', long: 'k-crash-long.wav' };
  fs.writeFileSync(path.join(dir, files.real), FI.wavOf(whole, RATE));
  fs.writeFileSync(path.join(dir, files.realCut), FI.wavOf(cut, RATE));
  fs.writeFileSync(path.join(dir, files.old), FI.wavOf(hit(2, 0.05), RATE));
  fs.writeFileSync(path.join(dir, files.long), FI.wavOf(whole, RATE));
  fs.writeFileSync(path.join(dir, files.new), FI.wavOf(cut, RATE));
  fs.writeFileSync(path.join(dir, 'k-crash-fit.json'), JSON.stringify({ kit: 'k', id: 'crash', name: 'Crash', reference: 'recording', cap: { frames: 27, fade: 4 }, files: files }));
  const s = B.drumSound({ App: App, FI: FI, machine: 'ZX128' }, path.join(dir, 'k-crash-fit.json'));
  const capped = s.items.filter((i) => i.version === 'drum fit, capped (2 Dec)')[0];
  const long = s.items.filter((i) => i.version === 'drum fit, uncapped (2 Dec)')[0];
  it('scores the capped drum against the recording cut the same way, the whole-recording score beside it', () => {
    expect(capped.cut).toBe(true);
    const sc = B.scoresOf(capped, s.weight);
    expect(sc.old > 95).toBe(true);
    expect(typeof sc.whole).toBe('number');
    expect(sc.whole < sc.old).toBe(true);
    // The uncapped drum and the library are scored against the whole recording only.
    expect(B.scoresOf(long, s.weight).whole).toBe(null);
    expect(B.scoresOf(long, s.weight).old > 95).toBe(true);
  });
  it('shows both scores on the page and in versions.tsv', () => {
    const page = path.join(dir, 'page');
    B.writePage(page, [{ name: 'Kit', sounds: [s] }], '2026-12-02', null);
    const tsv = fs.readFileSync(path.join(page, 'versions.tsv'), 'utf8').split('\n');
    const head = tsv[0].split('\t');
    const at = head.indexOf('whole');
    expect(at > 0).toBe(true);
    const row = tsv.filter((l) => l.indexOf('drum fit, capped') >= 0)[0].split('\t');
    expect(Number(row[at]) < Number(row[head.indexOf('old')])).toBe(true);
    const html = fs.readFileSync(path.join(page, 'index.html'), 'utf8');
    expect(html).toContain('against the whole recording');
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

describe('benchmark: top scores by version', () => {
  it('counts, for each version, the sounds where it scores highest, by the score asked, the real recording and the anchor left out', () => {
    const bench = { tables: [{ name: 'T', sounds: [
      { id: 'a', items: [{ version: 'real', scores: {} }, { version: 'library', scores: { old: 50, attack: 70 } }, { version: 'fit 2', scores: { old: 60, attack: 40 } }, { version: 'anchor', scores: { old: 90, attack: 90 } }] },
      { id: 'b', items: [{ version: 'library', names: ['library', 'fit 1'], scores: { old: 70, attack: 30 } }, { version: 'fit 2', scores: { old: 65, attack: 35 } }] }
    ] }] };
    expect(B.topsByVersion(bench, 'old')).toEqual([{ version: 'fit 2', sounds: 1 }, { version: 'library', sounds: 1 }]);
    expect(B.topsByVersion(bench, 'attack')).toEqual([{ version: 'library', sounds: 1 }, { version: 'fit 2', sounds: 1 }]);
  });
});
