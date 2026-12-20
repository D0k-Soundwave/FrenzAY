// SPDX-License-Identifier: GPL-3.0-or-later
// The Pro Convert stage's workings (UIX-022; boards desktop-47 to 49, tablet-28 to 30). Pure: a song in, text and
// changes out; the song given to a function that changes it is changed in place (the store's edit hands it a
// copy). Three views:
//   Import report: the lines the last import kept in the song (song.importReport), in their three groups.
//   Chip: the chip and clock choice, and what choosing it would change (conversion.switchChip's report).
//   Samples: each sample of a MOD import beside the chip sound it became, and the swap of one sound for another.
// Loaded with the stage, on first use (NFR-008).
//
//   ui.convertModel.groups(report)            -> [{ id, title, lines: [text] }] for in, changed and left-out
//   ui.convertModel.fromLine(report)          -> { file, kind } for "From {file} - {kind}"
//   ui.convertModel.clocks()                  -> [{ machine, hz, mhz }] the release 1 machines' chip clocks
//   ui.convertModel.chipPlan(song, choice, result) -> { items: [{ kind, id, values }], pitch } what a choice changes
//   ui.convertModel.chipResult(song, choice)  -> { song, report } the switch tried on a copy (conversion loaded)
//   ui.convertModel.sampleRows(song)          -> [{ n, name, part, drum, soundName, from, note, closeness, pcm }]
//   ui.convertModel.entryOf(song, row)        -> { id, name, sound, range } the chip sound a row plays (not a drum)
//   ui.convertModel.candidates(song, row, tab, query, mine) -> [{ key, id, name, from, entry?, drum?, now }]
//   ui.convertModel.swap(song, row, candidate) -> true if the song changed
//   ui.convertModel.pcmBytes(row)             -> Int8Array of the sample's preview, or null
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var GROUPS = ['in', 'changed', 'left-out'];
  var MELODIC = ['tune', 'chords', 'bass'];
  var PCM_RATE = 8000; // [A: the rate the importer keeps a sample's preview at; see conversion/mod-song.js]

  function words(id, values) { return ui.t(id, values || {}, 'pro'); }

  // ---- the import report
  function groups(report) {
    var lines = report && Array.isArray(report.lines) ? report.lines : [];
    return GROUPS.map(function (id) {
      return {
        id: id,
        title: ui.t('convert.report.' + id),
        lines: lines.filter(function (ln) { return ln.group === id; })
          .map(function (ln) { return ui.hasString(ln.id) ? words(ln.id, ln.values) : ''; }).filter(Boolean)
      };
    });
  }

  function fromLine(report) {
    if (!report) return null;
    var kind = report.channels
      ? ui.t(report.channels === 1 ? 'convert.kind.one' : 'convert.kind', { format: report.format, n: report.channels })
      : report.format;
    return { file: report.file, kind: kind };
  }

  // ---- the chip and the clock
  function mhz(hz) { return (hz / 1e6).toFixed(4).replace(/0+$/, '').replace(/\.$/, '') + ' MHz'; }

  // The machines of release 1 (ENG-012), each with its chip clock.
  function clocks() {
    return App.core.machines.listed().map(function (m) { return { machine: m.id, hz: m.chipClock, mhz: mhz(m.chipClock) }; });
  }

  // choice: { chip: a live chip's id, machine, retune }. The switch run on a copy; the machine is the one the clock
  // belongs to, as the Song menu's Made for sets it.
  function chipResult(song, choice) {
    var result = App.conversion.switchChip(song, { chipType: choice.chip, clock: App.core.machines.chipClock(choice.machine), retune: choice.retune });
    result.song.target.machine = choice.machine;
    // The song keeps its tempo there (EDT-020).
    App.core.keepTempo(result.song, song.target.machine);
    return result;
  }

  function chipPlan(song, choice, result) {
    var items = [];
    var target = song.target;
    var fromChip = target.chipType[0];
    var report = result.report;
    var clock = report.changed.filter(function (c) { return c.what === 'clock'; })[0];
    if (choice.chip !== fromChip) items.push({ kind: 'change', id: 'convert.chip.change.chip', values: { from: ui.t('chip.' + fromChip), to: ui.t('chip.' + choice.chip) } });
    if (clock) {
      items.push({ kind: 'change', id: 'convert.chip.change.clock', values: { from: mhz(clock.from), to: mhz(clock.to) } });
      if (choice.retune) items.push({ kind: 'change', id: 'convert.chip.change.retuned', values: {} });
    }
    var held = report.approximated.filter(function (a) { return a.what === 'held'; }).length;
    if (held) items.push({ kind: 'held', id: held === 1 ? 'convert.chip.change.held.one' : 'convert.chip.change.held', values: { n: held } });
    if (!items.length) items.push({ kind: 'none', id: 'convert.chip.change.nothing', values: {} });
    var pitch = report.changed.filter(function (c) { return c.what === 'pitch'; })[0];
    return { items: items, pitch: pitch ? pitch.cents : 0, changes: items[0].kind !== 'none' };
  }

  // ---- the samples
  function partSoundName(song, part) {
    var chosen = App.core.partSoundsOf(song)[part];
    return chosen && typeof chosen === 'object' && chosen.name ? { id: chosen.id, name: chosen.name } : null;
  }
  function drumName(song, id) {
    var kit = App.core.kitOf(song);
    var d = kit.drums.filter(function (x) { return x.id === App.core.resolveDrum(kit, id); })[0];
    return d ? d.name : id;
  }

  function sampleRows(song) {
    var report = song && song.importReport;
    var list = report && report.samples ? report.samples : [];
    return list.map(function (sm) {
      var row = { n: sm.n, name: sm.name, part: sm.part, drum: sm.drum, note: sm.note, closeness: sm.closeness, pcm: sm.pcm || '', from: 'file', soundName: '' };
      if (sm.part === 'drums') {
        row.soundName = drumName(song, sm.drum || 'snare');
        row.from = 'library';
      } else {
        var chosen = partSoundName(song, sm.part);
        if (!chosen) { row.soundName = App.core.partSoundOf(song, sm.part).name; row.from = 'library'; }
        else if (chosen.id !== 'made') { row.soundName = chosen.name; row.from = /^mine/.test(chosen.id) ? 'mine' : 'library'; }
        else row.soundName = ui.t('convert.samples.fitted', { name: chosen.name || sm.name || String(sm.n) });
      }
      return row;
    });
  }

  // The chip sound a melodic row plays, as an entry the sound code takes.
  function entryOf(song, row) {
    var p = App.core.partSoundOf(song, row.part);
    return { id: p.id, name: p.name, sound: p.sound, range: null };
  }

  function categoryOf(entry, part) { return ui.mySoundsModel.categorise(entry.sound, { part: part }); }

  function matches(name, query) {
    var q = String(query || '').trim().toLowerCase();
    return !q || String(name).toLowerCase().indexOf(q) !== -1;
  }

  // The sounds a sample may be swapped for. A drum sample: the kit's drums, then the drums of the other kits
  // (the Library tab); My sounds holds no drum hits. A melodic sample: Closest (the library sounds of its kind,
  // the one it plays now first), Library (every sound) and My sounds. No score is shown: the app has no
  // per-sound score for a sample [M: see the report].
  function candidates(song, row, tab, query, mine) {
    var out = [];
    if (row.part === 'drums') {
      var kit = App.core.kitOf(song);
      var now = App.core.resolveDrum(kit, row.drum || 'snare');
      if (tab === 'mine') return out;
      var seen = {};
      kit.drums.forEach(function (d) { seen[d.id] = true; });
      var list = tab === 'library' ? [] : kit.drums.slice().sort(function (a, b) { return (a.id === now ? 0 : 1) - (b.id === now ? 0 : 1); });
      if (tab === 'library') {
        Object.keys(App.presets.kits).forEach(function (k) {
          App.presets.kits[k].drums.forEach(function (d) { if (!seen[d.id]) { seen[d.id] = true; list.push(d); } });
        });
        list = kit.drums.concat(list);
      }
      list.forEach(function (d) {
        if (matches(d.name, query)) out.push({ key: 'drum:' + d.id, id: d.id, name: d.name, from: 'library', drum: d.id, now: d.id === now });
      });
      return out;
    }
    var chosen = entryOf(song, row);
    function add(entry, from) {
      if (!matches(entry.name, query)) return;
      out.push({ key: from + ':' + entry.id, id: entry.id, name: entry.name, from: from, entry: entry, now: entry.id === chosen.id });
    }
    if (tab === 'mine') { (mine || []).forEach(function (e) { add({ id: e.id, name: e.name, sound: e.sound, range: e.range || null }, 'mine'); }); return out; }
    var lib = App.presets.library;
    var kind = categoryOf(chosen, row.part);
    var all = [];
    lib.families.forEach(function (f) {
      if (f.kits) return;
      f.sounds.forEach(function (id) { all.push(lib.sounds[id]); });
    });
    if (tab === 'closest') {
      all = all.filter(function (e) { return ui.mySoundsModel.builtInCategory(e) === kind || e.id === chosen.id; });
    }
    all.forEach(function (e) { add(e, 'library'); });
    out.sort(function (a, b) { return (a.now ? 0 : 1) - (b.now ? 0 : 1); });
    // The sound fitted from the file is not in the library: it is listed first, marked as the one now.
    if (tab === 'closest' && !out.some(function (c) { return c.now; }) && matches(row.soundName, query)) {
      out.unshift({ key: 'file:' + chosen.id, id: chosen.id, name: row.soundName, from: 'file', entry: chosen, now: true });
    }
    return out;
  }

  // Every note the sample played changes. A melodic part has one sound, so the part's sound is changed; a drum
  // sample's hits take the chosen drum. -> true if the song changed.
  function swap(song, row, cand) {
    var before = JSON.stringify([App.core.partSoundsOf(song), song.patterns, song.importReport]);
    if (row.part === 'drums') {
      var old = row.drum || 'snare';
      song.patterns.forEach(function (p) {
        if (!p.parts || !Array.isArray(p.parts.drums)) return;
        p.parts.drums.forEach(function (h) { if (h.drum === old) h.drum = cand.drum; });
      });
      song.importReport.samples.forEach(function (sm) { if (sm.part === 'drums' && (sm.drum || 'snare') === old) sm.drum = cand.drum; });
    } else {
      ui.soundsModel.useSound(song, row.part, cand.entry);
    }
    return JSON.stringify([App.core.partSoundsOf(song), song.patterns, song.importReport]) !== before;
  }

  function pcmBytes(row) {
    if (!row || !row.pcm) return null;
    var bin = window.atob(row.pcm);
    var out = new Int8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = (bin.charCodeAt(i) << 24) >> 24;
    return out;
  }

  // The preview drawn as peaks: `n` pairs of lowest and highest, each -1 to 1.
  function peaks(row, n) {
    var b = pcmBytes(row);
    if (!b || !b.length) return [];
    var out = [];
    for (var i = 0; i < n; i++) {
      var from = Math.floor(i * b.length / n), to = Math.max(from + 1, Math.floor((i + 1) * b.length / n));
      var lo = 127, hi = -127;
      for (var k = from; k < to && k < b.length; k++) { if (b[k] < lo) lo = b[k]; if (b[k] > hi) hi = b[k]; }
      out.push([lo / 127, hi / 127]);
    }
    return out;
  }

  ui.convertModel = {
    GROUPS: GROUPS, MELODIC: MELODIC, PCM_RATE: PCM_RATE, groups: groups, fromLine: fromLine, mhz: mhz, clocks: clocks,
    chipResult: chipResult, chipPlan: chipPlan, sampleRows: sampleRows, entryOf: entryOf, candidates: candidates,
    swap: swap, pcmBytes: pcmBytes, peaks: peaks
  };
})();
