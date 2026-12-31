// SPDX-License-Identifier: GPL-3.0-or-later
// The Export dialog's workings (docs/design/import-export.md 3; board
// desktop-09 with the differences in that section): the targets and files
// offered, the remembered choice, file names, the ready check worded from
// help text K and Q, and the files themselves. Every file comes from the
// song as it is now, through the same sequencer and frame mixer as playing
// (what you hear is what exports), at the target machine's own frame rate
// and chip clock (ENG-011).
//
// Pure: no page. Loaded on first use with the readers and writers.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var core = App.core;

  // The machines offered, from the one table (docs/design/machines.md,
  // core.machines): ZX Spectrum 128K first, the default (ENG-010); the
  // Next and later machines stay out until their release. Then "PC", which
  // uses 128K timing.
  function targets() {
    return core.machines.listed().map(function (m) { return { id: m.id, machine: m.id, help: m.exportName }; })
      .concat([{ id: 'PC', machine: reference(), help: 'export.target.pc' }]);
  }
  // The reference machine (ENG-010): the machine table's first listed row.
  function reference() { return core.machines.listed()[0].id; }

  // ready: false is a file not built yet: its tile is left out until v2
  // (UIX-037); the tile code and export.coming are kept for then.
  var FILES = [
    // The project file (import-export.md 12.2): first, in a group of its
    // own, on every target. Its ending is the identity file's.
    { id: 'project', get ext() { return App.identity.fileExtension; }, group: 'project', ready: true },
    { id: 'tap', ext: '.tap', group: 'spectrum', ready: true },
    // The same tape in another container (FMT-028, import-export.md 13).
    { id: 'tzx', ext: '.tzx', group: 'spectrum', ready: true },
    { id: 'asm', ext: '.asm', group: 'spectrum', ready: true },
    { id: 'pt3', ext: '.pt3', group: 'other', ready: true },
    // The song data alone, for the app's player (help text AF): Pro view only.
    { id: 'xay', ext: '.xay', group: 'other', ready: true, pro: true },
    { id: 'psg', ext: '.psg', group: 'other', ready: true },
    { id: 'ym', ext: '.ym', group: 'other', ready: true },
    { id: 'vgm', ext: '.vgm', group: 'other', ready: true },
    { id: 'wav', ext: '.wav', group: 'listen', ready: true },
    // Stems (FMT-027): a WAV of each part, or of each chip channel.
    { id: 'stems', ext: '.wav', group: 'listen', ready: true },
    // The notes as a score (NOT-010): uncompressed MusicXML, for every target.
    { id: 'musicxml', ext: '.musicxml', group: 'listen', ready: true },
    { id: 'mp3', ext: '.mp3', group: 'listen', ready: false },
    { id: 'midi', ext: '.mid', group: 'listen', ready: false }
  ];
  // The files PC leaves available: everything but what plays on the Spectrum.
  var PC_FILES = ['project', 'pt3', 'psg', 'ym', 'vgm', 'wav', 'stems', 'musicxml'];

  // "Fade out at the end": the end fades to silence over the last
  // FADE_SECONDS of the file, or over the whole of it if it is shorter.
  // [A: 10 s, a common length for a fade at the end of a recorded song; not
  // from the design.]
  var FADE_SECONDS = 10;
  // Times through the loop: 1 is the song once, to its end; each more plays
  // the part from the loop start again. 1 to 99, the user's own number (D0k,
  // 4 December 2026); what a WAV cannot hold is refused by the ready check,
  // not by this range.
  var TIMES_MAX = 99;

  function fileOf(id) {
    for (var i = 0; i < FILES.length; i++) if (FILES[i].id === id) return FILES[i];
    return null;
  }
  function targetOf(id) {
    var list = targets();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  // Whether a file's tile is shown in a view: .xay in Pro view only; a
  // file not built yet in neither.
  function shown(id, view) {
    var f = fileOf(id);
    return !!f && f.ready && !(f.pro && view === 'simple');
  }

  // Whether a file can be ticked for a target. A file a machine's own
  // export branch makes (.tap, .tzx, .asm, .xay) is asked of the pipeline
  // list (formats.PIPELINES): usable where the target's pipeline makes it.
  function usable(id, target) {
    var f = fileOf(id);
    if (!f || !f.ready) return false;
    if (target === 'PC') return PC_FILES.indexOf(id) !== -1;
    return !branchFile(id) || App.formats.makes(target, id);
  }
  function branchFile(id) {
    var list = App.formats.PIPELINES;
    return Object.keys(list).some(function (k) { return list[k].files.indexOf(id) !== -1; });
  }

  // PT3 for every song that fits it cleanly (EXP-012, help text AC): the
  // PT3 exporter writes a file only when it plays every frame exactly as
  // the app does, and otherwise says why. That check is made once for a
  // song and a target, and kept until either changes (the last one only:
  // the dialog and the Share stage ask about the song on screen).
  // The fit is kept by the song to its loop end as the file is written
  // from it, so the ready check, Save and "Hear the PT3 version" share one
  // fit (it can take seconds: the closest sound, then the most of the
  // scene's features, ADR-0034).
  //
  // The fit is out of the dialog's drawing (D0k, 9 December 2026): while
  // the dialog draws (whileDrawing), a fit not yet kept is not made; the
  // file is left out of the drawing as waiting (pt3Pending), and the
  // dialog then runs it in slices (pt3Prepare), the page painted between
  // them, and draws again when it is kept. While it runs past
  // PT3_WORKING_MS the ready check says so (pt3.export.checking). Save
  // while the slices run finishes that same fit.
  var PT3_WORKING_MS = 2000;
  var SLICE_MS = 40;   // [A] a slice of work between paints: short enough for the page to answer
  // The fits kept, one per song state (song, machine and loop cut), the
  // latest first: the dialog asks about the song and about it with the
  // name typed, and an edit undone finds its fit again [A: 8 states].
  var PT3_KEPT = 8;
  var pt3Kept = [];
  var pt3Works = {};
  var drawing = 0;
  var pendingSeen = false;
  var PENDING = { ok: false, pending: true, notes: [] };
  // A song's own machine where the Export dialog lists it, else the reference machine.
  function machineTarget(song) {
    var m = song && song.target && song.target.machine;
    return m && m !== 'PC' && targetOf(m) ? m : reference();
  }
  function keptFor(key) {
    for (var i = 0; i < pt3Kept.length; i++) if (pt3Kept[i].key === key) return pt3Kept[i].result;
    return null;
  }
  function keep(key, r) {
    pt3Kept = [{ key: key, result: r }].concat(pt3Kept.filter(function (k) { return k.key !== key; })).slice(0, PT3_KEPT);
  }
  function pt3Of(cut) {
    var key = JSON.stringify(cut);
    var r = keptFor(key);
    if (r) return r;
    if (pt3Works[key]) return finishWork(pt3Works[key]);
    if (drawing) { pendingSeen = true; return PENDING; }
    try { r = App.formats.exportPT3(cut); } catch (e) { r = { ok: false, error: e.message }; }
    keep(key, r);
    return r;
  }
  function cutFor(song, target) {
    var tg = targetOf(target) ? target : machineTarget(song);
    return core.loopCut(songFor(song, tg));
  }
  function pt3For(song, target) { return pt3Of(cutFor(song, target)); }
  // Whether Save as PT3 is offered for this song on this target (EXP-012):
  // the fit's answer (core.pt3Offer), the same fit the tile and Save use;
  // offered null while the dialog draws and the fit is still to be made.
  function pt3OfferFor(song, target) { return core.pt3Offer(pt3For(song, target)); }
  // Calls fn while the dialog draws: no PT3 fit is made in it.
  function whileDrawing(fn) {
    drawing++;
    try { return fn(); } finally { drawing--; }
  }
  // Whether the PT3 fit of this song on this target is still to be made.
  function pt3Pending(song, target) {
    if (!song || !Array.isArray(song.patterns)) return false;
    return !keptFor(JSON.stringify(cutFor(song, target)));
  }
  // The fit run in slices of SLICE_MS, the page free between them.
  // -> a promise of the result, once kept.
  function pt3Prepare(song, target) {
    var cut = cutFor(song, target);
    var key = JSON.stringify(cut);
    var r = keptFor(key);
    if (r) return Promise.resolve(r);
    if (pt3Works[key]) return pt3Works[key].promise;
    var work = { key: key, steps: null, done: false };
    work.promise = new Promise(function (resolve) { work.resolve = resolve; });
    try { work.steps = App.formats.exportPT3Steps(cut); } catch (e) { settle(work, { ok: false, error: e.message }); return work.promise; }
    pt3Works[key] = work;
    var slice = function () {
      if (work.done) return;
      var until = Date.now() + SLICE_MS;
      try {
        do {
          var step = work.steps.next();
          if (step.done) { settle(work, step.value); return; }
        } while (Date.now() < until);
      } catch (e) { settle(work, { ok: false, error: e.message }); return; }
      window.setTimeout(slice, 0);
    };
    window.setTimeout(slice, 0);
    return work.promise;
  }
  function settle(work, r) {
    work.done = true;
    keep(work.key, r);
    if (pt3Works[work.key] === work) delete pt3Works[work.key];
    work.resolve(r);
  }
  // Save (or anything outside the drawing) while the slices run: the rest
  // of the same fit at once.
  function finishWork(work) {
    try {
      var step = work.steps.next();
      while (!step.done) step = work.steps.next();
      settle(work, step.value);
    } catch (e) { settle(work, { ok: false, error: e.message }); }
    return keptFor(work.key);
  }

  // "Hear the PT3 version" (D0k, 8 December 2026; help text P,
  // pt3.export.hear): the PT3 file as written, read back by our PT3 reader,
  // as a song to play from the top on the export's machine (the song's own
  // stereo spread: PT3 holds none). null where no PT3 is written.
  function pt3Version(song, target) {
    if (!song || !Array.isArray(song.patterns) || !App.formats || !App.formats.importPT3) return null;
    var tg = targetOf(target) ? target : machineTarget(song);
    var r = pt3For(song, tg);
    if (!r || !r.ok) return null;
    var back = App.formats.importPT3(r.bytes);
    if (!back.ok) return null;
    var heard = back.song;
    var own = songFor(song, tg).target;
    heard.target.machine = own.machine;
    heard.target.clock = own.clock;
    if (own.stereo !== undefined) heard.target.stereo = own.stereo;
    if (own.stereoWidth !== undefined) heard.target.stereoWidth = own.stereoWidth;
    return heard;
  }

  // Why a file cannot be made of this song on this target, as a string id,
  // or null: PT3, for a song it cannot play exactly. Nothing is lost
  // silently: the reasons are said (offWords).
  function offFor(id, song, target) {
    if (id !== 'pt3' || !song || !Array.isArray(song.patterns)) return null;
    var r = pt3For(song, target);
    return !r.ok && r.reasons ? 'pt3.export.tile-off' : null;
  }

  // The reasons a file is off, as ready-check lines in the view's words:
  // pt3.export.not-fit, each reason, pt3.export.not-fit-next. -> [{ text, amber }]
  function offWords(id, song, target, view) {
    if (!offFor(id, song, target)) return [];
    var out = [];
    pt3For(song, target).notes.forEach(function (n) {
      var line = sentence('pt3', n, view);
      if (line) out.push(line);
    });
    return out;
  }

  // The choice less the files this song cannot be made as; the choice is
  // otherwise as it was (still following the target, or the user's own).
  function forSong(c, song) {
    var files = c.files.filter(function (id) { return !offFor(id, song, c.target); });
    if (files.length === c.files.length) return c;
    var out = {};
    for (var k in c) if (Object.prototype.hasOwnProperty.call(c, k)) out[k] = c[k];
    out.files = files;
    return out;
  }

  // On first use only the Project file is ticked, on every target (D0k,
  // 5 December 2026: import-export.md 12.2, mockups README); WAV in 16
  // bits, once through. `own` is false until the user ticks or unticks a
  // file: until then the files follow the target (forTarget), which is the
  // Settings, Files row for that machine where one is set.
  function builtInFiles() {
    return ['project'];
  }
  function defaultFiles(target) {
    var id = targetOf(target) ? target : reference();
    return filesSetting ? filesSetting.files[id].slice() : builtInFiles(id);
  }

  // The form of the Spectrum song data (import-export.md 3.1, help text
  // AG): Smallest lets the exporter keep whichever is smaller; Compact (XAY)
  // and Stream are used even when larger.
  var FORMS = ['smallest', 'compact', 'stream'];
  // Settings > Files (import-export.md 3.1): the song form and the files
  // ticked for each machine, for all work, kept on this device and handed
  // in by the page (useFilesSetting). null: nothing set, the built-in
  // defaults.
  var filesSetting = null;
  function cleanFilesSetting(x) {
    var a = x && typeof x === 'object' ? x : {};
    var given = a.files && typeof a.files === 'object' ? a.files : {};
    var files = {};
    targets().forEach(function (tg) {
      var list = Array.isArray(given[tg.id]) ? given[tg.id] : builtInFiles(tg.id);
      files[tg.id] = FILES.map(function (f) { return f.id; }).filter(function (id) { return list.indexOf(id) !== -1 && usable(id, tg.id); });
    });
    return { songForm: FORMS.indexOf(a.songForm) !== -1 ? a.songForm : 'smallest', files: files, askWhere: a.askWhere === 'each' ? 'each' : 'once' };
  }
  function useFilesSetting(x) { filesSetting = x ? cleanFilesSetting(x) : null; }
  // The form an export uses: the one chosen in the dialog, else the setting's.
  function formOf(c) {
    if (c && FORMS.indexOf(c.form) !== -1) return c.form;
    return filesSetting ? filesSetting.songForm : 'smallest';
  }
  // A form's name as the Form row gives it ("Compact (XAY)").
  function formWord(form) {
    var names = (ui.t('export.form').split(' · ')[1] || '').split(' / ');
    return names[FORMS.indexOf(form)] || form;
  }
  // The .asm tile's details row (docs/design/game-export.md section 2):
  // also a binary; the address and working memory as typed (decimal or
  // hex; an empty working memory means the first multiple of 256 after the
  // block); the label prefix; the player, smallest or quickest; and the
  // music volume and fade, off unless ticked (game-extras.md section 4);
  // the memory bank, None, 4 or 6, and the address of the part left in
  // main memory (the bank build, help text AO); and the player for
  // read-only memory, off unless ticked (help text export.rom-safe).
  var BANK_CHOICES = ['none', '4', '6'];
  var BANK_ADDRESS = '49152';
  function defaultAddress() { return String(App.formats && App.formats.GAME ? App.formats.GAME.DEFAULT_ADDRESS : 32768); }
  function defaultAsm() {
    return { binary: true, address: defaultAddress(), work: '', prefix: 'music_', player: 'smallest',
      fade: false, songAddress: '', what: 'both', playerFor: 'song', bank: 'none', stubAddress: defaultAddress(), romSafe: false };
  }
  function cleanAsm(a) {
    var d = defaultAsm();
    if (!a || typeof a !== 'object') return d;
    var text = function (v, most, dflt) { return typeof v === 'string' ? v.slice(0, most) : dflt; };
    return {
      binary: a.binary !== false,
      address: text(a.address, 12, d.address),
      work: text(a.work, 12, d.work),
      prefix: text(a.prefix, 12, d.prefix),
      player: a.player === 'quickest' ? 'quickest' : 'smallest',
      fade: a.fade === true,
      // Placement (compact-player-spec.md 15.10, game-export.md section 2).
      songAddress: text(a.songAddress, 12, d.songAddress),
      what: a.what === 'player' || a.what === 'data' ? a.what : 'both',
      playerFor: a.playerFor === 'any' ? 'any' : 'song',
      bank: BANK_CHOICES.indexOf(a.bank) !== -1 ? a.bank : 'none',
      stubAddress: text(a.stubAddress, 12, d.stubAddress),
      romSafe: a.romSafe === true
    };
  }
  // The bank build is used for the player (with or without its song);
  // song data only has no player to put in a bank.
  function bankOf(a) { return a.bank !== 'none' && a.what !== 'data' ? Number(a.bank) : null; }

  // The .tap tile's details row in Pro view (game-export.md section 2, the
  // .asm tile's Address and Song address; compact-player-spec.md 15.10.4):
  // empty for the usual place. A choice holds it only when something is
  // typed, so the choice is otherwise as before.
  function cleanTap(x) {
    var text = function (v) { return typeof v === 'string' ? v.slice(0, 12) : ''; };
    var a = x && typeof x === 'object' ? x : {};
    return { address: text(a.address), songAddress: text(a.songAddress) };
  }
  function tapOrNone(x) {
    var tp = cleanTap(x);
    return tp.address || tp.songAddress ? tp : undefined;
  }

  function defaultChoice(target) {
    var id = targetOf(target) ? target : reference();
    return { target: id, files: defaultFiles(id), wav: { bits: 16, times: 1, fade: false }, asm: defaultAsm(), own: false, form: undefined };
  }

  // WAV's details: the bits, the times through the loop (1 to TIMES_MAX) and
  // whether the end fades out. A choice remembered with the old "Loop"
  // setting is read as before: "fade" was one more time through and a fade.
  function cleanWav(w) {
    var a = w && typeof w === 'object' ? w : {};
    var times = a.times, fade = a.fade;
    if (times === undefined && fade === undefined && a.loop === 'fade') { times = 2; fade = true; }
    var n = Math.floor(Number(times));
    return {
      bits: a.bits === 24 ? 24 : 16,
      times: n >= 1 && n <= TIMES_MAX ? n : (n > TIMES_MAX ? TIMES_MAX : 1),
      fade: fade === true
    };
  }

  // A remembered choice, with anything unknown or unusable put right.
  function cleanChoice(c) {
    var d = defaultChoice();
    if (!c || typeof c !== 'object') return d;
    var target = targetOf(c.target) ? c.target : d.target;
    var files = Array.isArray(c.files) ? FILES.map(function (f) { return f.id; }).filter(function (id) {
      return c.files.indexOf(id) !== -1 && usable(id, target);
    }) : d.files;
    var wav = c.wav && typeof c.wav === 'object' ? c.wav : {};
    return {
      target: target,
      files: files,
      wav: cleanWav(wav),
      // Stems per chip channel, or (left out) per part.
      stems: c.stems === 'channel' ? 'channel' : undefined,
      asm: cleanAsm(c.asm),
      tap: tapOrNone(c.tap),
      // A choice remembered from an export is the user's own.
      own: c.own !== false,
      // The form chosen in the dialog, or undefined to follow the setting.
      form: FORMS.indexOf(c.form) !== -1 ? c.form : undefined
    };
  }

  // The choice on another target: the target's own files while the user
  // has not chosen any, else theirs, less those the target cannot make.
  function forTarget(c, target) {
    var files = c.own === false ? defaultFiles(targetOf(target) ? target : reference()) : c.files;
    return cleanChoice({ target: target, files: files, wav: c.wav, stems: c.stems, asm: c.asm, tap: c.tap, own: c.own, form: c.form });
  }

  // The choice with one file ticked or unticked: from then on the user's own.
  function toggleFile(c, id, on) {
    var files = c.files.filter(function (x) { return x !== id; });
    if (on) files.push(id);
    return cleanChoice({ target: c.target, files: files, wav: c.wav, stems: c.stems, asm: c.asm, tap: c.tap, own: true, form: c.form });
  }

  // The choice with the .asm details changed.
  function setAsm(c, changes) {
    var a = cleanAsm(c.asm);
    var was = a.bank;
    for (var k in changes) if (Object.prototype.hasOwnProperty.call(changes, k)) a[k] = changes[k];
    // An Address left at its usual place follows the bank: 49,152 in a
    // bank, 32,768 out of one; an address typed stays as typed.
    if (changes.bank !== undefined && (was === 'none') !== (a.bank === 'none')) {
      if (a.bank !== 'none' && a.address === defaultAddress()) a.address = BANK_ADDRESS;
      else if (a.bank === 'none' && a.address === BANK_ADDRESS) a.address = defaultAddress();
    }
    return cleanChoice({ target: c.target, files: c.files, wav: c.wav, stems: c.stems, asm: a, tap: c.tap, own: c.own, form: c.form });
  }

  // The choice with the .tap details changed.
  function setTap(c, changes) {
    var tp = cleanTap(c.tap);
    for (var k in changes) if (Object.prototype.hasOwnProperty.call(changes, k)) tp[k] = changes[k];
    return cleanChoice({ target: c.target, files: c.files, wav: c.wav, stems: c.stems, asm: c.asm, tap: tp, own: c.own, form: c.form });
  }

  // The choice with WAV's bits or loop changed.
  function setWav(c, changes) {
    var w = { bits: c.wav.bits, times: c.wav.times, fade: c.wav.fade };
    for (var k in changes) if (Object.prototype.hasOwnProperty.call(changes, k)) w[k] = changes[k];
    return cleanChoice({ target: c.target, files: c.files, wav: w, stems: c.stems, asm: c.asm, tap: c.tap, own: c.own, form: c.form });
  }

  // The choice with stems per part or per channel (FMT-027).
  function setStems(c, by) {
    return cleanChoice({ target: c.target, files: c.files, wav: c.wav, stems: by, asm: c.asm, tap: c.tap, own: c.own, form: c.form });
  }

  // The choice with the form chosen (the Form row, or the nearest form offered).
  function setForm(c, form) {
    return cleanChoice({ target: c.target, files: c.files, wav: c.wav, stems: c.stems, asm: c.asm, tap: c.tap, own: c.own, form: form });
  }

  // How the song splits into stems (FMT-027): formats.stemFrames's answer
  // for the song on the choice's target, or null before the exporters load.
  function stemSplit(song, c) {
    if (!App.formats || !App.formats.stemFrames) return null;
    return App.formats.stemFrames(sequenced(song, c.target).heard, c.stems === 'channel' ? 'channel' : 'part');
  }

  // How many files an export writes: the .asm brings its binary with it;
  // the bank build writes two parts, each .asm with its binary. Stems are
  // as many as will be written: three a chip by channel, one for each part
  // heard by part, none when the song cannot be split; without the song
  // (or before the exporters load), the most they can be.
  function fileCount(c, song) {
    var n = c.files.length;
    if (c.files.indexOf('stems') !== -1) {
      var split = song ? stemSplit(song, c) : null;
      n += (split ? (split.ok ? split.stems.length : 0) : c.stems === 'channel' ? 3 : 4) - 1;
    }
    if (c.files.indexOf('asm') !== -1) {
      var a = cleanAsm(c.asm);
      var parts = bankOf(a) === null ? 1 : 2;
      n += (parts - 1) + (a.binary ? parts : 0);
    }
    return n;
  }

  // The machine, frame rate and chip clock a target means.
  function timing(target) {
    var machine = (targetOf(target) || targets()[0]).machine;
    return { machine: machine, rate: core.frameRate(machine), clock: core.machines.chipClock(machine) };
  }

  // A copy of the song on the target's machine. The app's own tuning is
  // worked out from the clock, so it stays in tune there.
  function songFor(song, target) {
    var copy = JSON.parse(JSON.stringify(song));
    var tm = timing(target);
    copy.target.machine = tm.machine;
    copy.target.clock = tm.clock;
    // Its stored sounds written at the new clock (FMT-032).
    core.soundForm.songAtClock(copy);
    // Every song keeps its tempo on every machine (EDT-020).
    return core.keepTempo(copy, song.target.machine);
  }

  function fileName(song, id, untitled) {
    var base = core.projectFileName(song, untitled);
    base = base.slice(0, base.length - App.identity.fileExtension.length);
    return base + (id === 'bin' ? '.bin' : fileOf(id).ext);
  }

  // ---- the wording of what the writers say (help text Q.2, Q.4, Q.6)

  // Sentences that mean something will not sound the same are amber.
  var SOUND = { tuning: true, 'tuning-unmoved': true, 'volume-older': true, 'volume-own': true, 'volume-other': true, clipped: true,
    'loop-unsettled': true };
  var WORDS = {
    'pt3:tuning': 'pt3.export.tuning',
    'pt3:tuning-unmoved': 'pt3.export.tuning-unmoved',
    // Notes held 2 frames or more still more than 50 cents out (D0k, 8 December 2026).
    'pt3:tuning-far': 'pt3.export.tuning-far',
    'pt3:volume-older': 'pt3.export.volume-older',
    'pt3:volume-own': 'pt3.export.volume-own',
    'pt3:volume-other': 'pt3.export.volume-other',
    'vgm:text-character': 'vgm.export.text-character',
    'wav:clipped': 'wav.export.clipped',
    'musicxml:cells-as-rests': 'musicxml.export.cells-as-rests',
    'stems:clipped': 'wav.export.clipped',
    // The .tap file: its size (help text K), then the form kept and why,
    // the memory banks and a loop that does not settle (help text S.3).
    'tap:fits': 'export.fits',
    'tap:form-compact': 'export.form.compact',
    'tap:form-lite': 'export.form.lite',
    // The player trimmed to the song (EXP-011, roadmap M5.9).
    'tap:trimmed': 'export.form.trimmed',
    // The packed .tap (compact-player-spec.md 15.5).
    'tap:packed': 'export.packed',
    'tap:form-stream': 'export.form.stream',
    'tap:form-stream-cannot': 'export.form.stream-cannot',
    'tap:form-stream-big': 'export.form.stream-big',
    'tap:banks': 'export.banks',
    'tap:loop-unsettled': 'export.loop-unsettled',
    'tap:form-asked': 'export.form.asked',
    // The one complete player (EXP-044, help text CB).
    'tap:form-one': 'export.form.one', 'asm:form-one': 'export.form.one',
    // A form the user chose, larger than the smallest (help text AG).
    'tap:form-chosen': 'export.form-chosen', 'asm:form-chosen': 'export.form-chosen',
    // The form that takes less memory while playing though its file is larger (EXP-008; a stand-in until worded).
    'tap:form-memory': 'export.form.memory', 'asm:form-memory': 'export.form.memory',
    // The .asm and its binary (help text S.3 and S.5).
    'asm:fits': 'export.fits',
    'asm:range': 'export.game.range',
    // "Player only": the player alone (stand-ins until worded).
    'asm:fits-player': 'export.fits-player',
    'asm:range-player': 'export.range-player',
    'asm:entry': 'export.game.entry',
    'asm:form-compact': 'export.form.compact',
    'asm:form-lite': 'export.form.lite',
    'asm:trimmed': 'export.form.trimmed',
    'asm:form-stream': 'export.form.stream',
    'asm:form-stream-cannot': 'export.form.stream-cannot',
    'asm:form-stream-big': 'export.form.stream-big',
    'asm:form-asked': 'export.form.asked',
    'asm:time': 'export.game.time',
    // Which optional parts are in (help text U).
    'asm:events-in': 'export.game.events-in',
    'asm:fade-in': 'export.game.fade-in',
    // Sound effects in (compact-player-spec.md 16.6; a stand-in until worded).
    'asm:effects-in': 'effects.ready',
    'asm:slow': 'export.game-slow',
    'asm:quickest-fallback': 'export.game.quickest-fallback',
    // Placement (help text S.5, 15.10, game-export.md section 2).
    'asm:song-apart': 'export.game.song-apart', 'asm:player-only': 'export.game.player-only', 'asm:data-only': 'export.game.data-only',
    'asm:needs': 'export.needs', 'asm:player-parts': 'export.player-parts', 'asm:screen': 'export.game.screen', 'asm:system': 'export.game.system',
    'asm:slow-memory': 'export.game.slow-memory', 'asm:paged': 'export.game.paged',
    'asm:scratch': 'export.game.scratch',
    'asm:bank-frees': 'export.bank.frees',
    // The XAY 1.5 savings used (15.7).
    'tap:xay-items': 'export.xay-items', 'asm:xay-items': 'export.xay-items', 'xay:xay-items': 'export.xay-items', 'xay:line-starts': 'export.xay.line-starts', 'xay:tempo-cost': 'export.tempo-cost', 'tap:tempo-cost': 'export.tempo-cost', 'asm:tempo-cost': 'export.tempo-cost',
    // Two channels with a buzz move at once (compact-player-spec.md 19.3): a stand-in.
    'xay:buzz-moves-shared': 'export.buzz-moves-shared', 'tap:buzz-moves-shared': 'export.buzz-moves-shared', 'asm:buzz-moves-shared': 'export.buzz-moves-shared',
    // A song address typed for a song only the stream player holds (a stand-in).
    'tap:not-apart': 'export.tap.not-apart', 'tap:address-dropped': 'export.tap.address-dropped',
    // Each tape file's own size (import-export.md 13).
    'tzx:size': 'export.tape-size'
  };
  // The help shown for a line, where it is not the general one.
  var HELP = { 'tap:fits': 'export.fits', 'asm:fits': 'export.fits', 'asm:fits-player': 'export.fits' };
  // Amber for these too: the player may take more time than a game allows.
  var AMBER = { 'pt3:tuning-far': true, 'tap:not-apart': true, 'tap:address-dropped': true, 'asm:slow': true, 'asm:screen': true, 'asm:system': true, 'asm:slow-memory': true, 'asm:paged': true };
  // A size in KB (1,024 bytes), to one place.
  var kb = function (bytes) { return (bytes / 1024).toFixed(1); };
  // Where the design has one sentence for a count, the stand-in singular.
  var ONE = { 'musicxml:cells-as-rests': true, 'pt3:tuning': true, 'wav:clipped': true, 'stems:clipped': true };

  // Not said in Simple view (help text Q.6, S.3).
  var PRO_ONLY = {
    'vgm:text-character': true, 'tap:form-compact': true, 'tap:form-lite': true, 'tap:form-stream': true, 'tap:form-stream-cannot': true,
    'tap:form-stream-big': true, 'tap:form-asked': true, 'tap:form-chosen': true, 'asm:form-chosen': true, 'tap:form-memory': true, 'asm:form-memory': true, 'tap:banks': true, 'tap:loop-unsettled': true,
    'asm:form-compact': true, 'asm:form-lite': true, 'asm:form-stream': true, 'asm:form-stream-cannot': true,
    'asm:form-stream-big': true, 'asm:form-asked': true, 'tap:form-one': true, 'asm:form-one': true, 'asm:fade-in': true, 'tap:trimmed': true, 'asm:trimmed': true, 'tap:packed': true, 'asm:scratch': true, 'tap:xay-items': true, 'asm:xay-items': true, 'xay:xay-items': true, 'xay:line-starts': true
  };

  // Why the compact player cannot hold a song, by the id the exporter gave
  // (help text S.4). The exporter names an instrument or ornament by its
  // place in the song (n, from 0); the sentence names it as the Pro grid
  // shows it: an instrument from 01 in hex ({nn}), an ornament by its grid
  // digit ({h}, 0 being "none").
  var upperHex = function (n, digits) { var x = n.toString(16).toUpperCase(); while (x.length < digits) x = '0' + x; return x; };
  // A time in the song as minutes, seconds and hundredths: 1:05.30.
  function clockTime(seconds) {
    var cs = Math.round(seconds * 100);
    var m = Math.floor(cs / 6000), rest = cs - m * 6000;
    var s = Math.floor(rest / 100), h = rest % 100;
    return m + ':' + (s < 10 ? '0' : '') + s + '.' + (h < 10 ? '0' : '') + h;
  }
  function reasonWords(id, detail, view) {
    var values = {};
    var n = detail && detail.n;
    if (typeof n === 'number') { values.nn = upperHex(n + 1, 2); values.h = upperHex(n, 1); }
    // What the compact form would play differently, and when (stand-ins
    // until worded).
    if (id === 'differs-at' && detail && typeof detail.frame === 'number') {
      return ui.t('export.reason.differs-at', {
        what: ui.t('export.reason.what.' + detail.what, {}, view), time: clockTime(detail.frame / (detail.rate || 50))
      }, view);
    }
    if (id === 'differs-at') id = 'differs';
    return ui.t('export.reason.' + id, values, view);
  }

  // The group each part of a player is said in (help text AK): the finer
  // parts by AK's table, and the older parts too: noise and the envelope
  // under buzz and hiss, the effects under slides, ornaments under sound
  // shapes, volume slides and channel volumes under volume and fade, the
  // data items under song layout, event markers under events. The stream
  // player is a whole player, not a part of one, and keeps its own words.
  var PART_GROUP = {
    noise: 'buzz-hiss', envelope: 'buzz-hiss', effects: 'slides', ornaments: 'sound-shapes', 'volume-slides': 'volume',
    'channel-volumes': 'volume', 'many-sounds': 'layout', 'many-ornaments': 'layout', 'shared-endings': 'layout',
    'shifted-copies': 'layout', 'volume-rule': 'layout', 'numbered-tracks': 'layout', 'header-counts': 'layout', events: 'events',
    'tone-slides': 'slides', glides: 'slides', 'sound-lines': 'sound-shapes', 'ornament-steps': 'sound-shapes', 'on-off': 'sound-shapes',
    'note-offs': 'sound-shapes', spacing: 'timing', 'speed-changes': 'timing', 'env-slides': 'buzz-hiss', 'base-noise': 'buzz-hiss',
    'period-offsets': 'fine-tuning', 'two-byte-lines': 'layout', 'four-byte-lines': 'layout', 'stored-volume-rows': 'layout',
    'tracks-by-offset': 'layout', 'header-offsets': 'layout', fade: 'volume', 'speed-pattern': 'timing',
    // Events on any frame (14.1): said under events until it has words of its own.
    'late-events': 'events'
  };

  // One sentence a writer gave ({ id, values }), in the words of the view:
  // -> { text, amber }, or null where the view does not say it.
  function sentence(file, note, view) {
    if (view === 'simple' && PRO_ONLY[file + ':' + note.id]) return null;
    var values = {};
    var v = note.values || {};
    for (var k in v) if (Object.prototype.hasOwnProperty.call(v, k)) values[k] = v[k];
    // Words inside a sentence ("higher", "older") come from the table too.
    if (values.way) values.way = ui.t('export.word.' + values.way);
    if (values.set) values.set = ui.t('export.word.' + values.set);
    if (typeof values.addr === 'number') values.addr = String(values.addr).replace(/\B(?=(\d{3})+$)/g, ',');
    // The savings kept and the parts a player needs, in words (help text AF).
    if (Array.isArray(values.items)) values.items = values.items.map(function (x) {
      return ui.t('export.item.' + x);
    }).join(', ');
    // A player's parts on screen (help text AK): the finer parts by their
    // group, each group once; the hover card lists every part by its name.
    if (Array.isArray(values.features)) {
      var parts = values.features;
      var said = [];
      parts.forEach(function (x) {
        var w = PART_GROUP[x] ? ui.t('export.group.' + PART_GROUP[x]) : ui.t('export.feature.' + x);
        if (said.indexOf(w) === -1) said.push(w);
      });
      values.features = said.join(', ');
      values.groups = values.features;
      var partNames = parts.map(function (x) { return PART_GROUP[x] && !ui.hasString('export.feature.' + x) ? ui.t('export.group.' + PART_GROUP[x]) : ui.t('export.feature.' + x); }).join(', ');
    }
    var name = file + ':' + note.id;
    // The notes PT3 cannot bring within 50 cents, by name, lowest first.
    if (name === 'pt3:tuning-far' && Array.isArray(values.notes)) values.notes = values.notes.map(noteWord).join(', ');
    if (name === 'tap:fits' || name === 'asm:fits') { values.song = kb(values.song); values.player = kb(values.player); }
    if (name === 'asm:fits-player') values.player = kb(values.player);
    if (name === 'tzx:size') values.kb = kb(values.kb);
    if (name === 'asm:bank-frees') values.bytes = String(values.bytes).replace(/\B(?=(\d{3})+$)/g, ',');
    if (name === 'tap:form-chosen' || name === 'asm:form-chosen' || name === 'tap:form-memory' || name === 'asm:form-memory') values.form = formWord(values.form);
    if (name === 'tap:form-stream-cannot' || name === 'asm:form-stream-cannot') { values.reason = reasonWords(values.reason, values.detail, view); delete values.detail; }
    var key = WORDS[name] || (note.id === 'events-not-kept' ? 'export.events.not-kept' : note.id === 'outro-left-out' ? 'export.outro-left-out' : file + '.export.' + note.id);
    if (ONE[name] && (values.n === 1)) key = (name === 'musicxml:cells-as-rests' ? WORDS[name] : file + '.export.' + note.id) + '.one';
    // Why PT3 cannot play a song exactly (help text AC): pt3.reason.* and
    // pt3.limit.*, with the part and the Showcase way in words.
    var reason = file === 'pt3' && /^(reason|limit)\./.test(note.id);
    if (reason) {
      key = 'pt3.' + note.id;
      if (values.n === 1 && ui.hasString(key + '.one')) key += '.one';
      if (values.part !== undefined) values.part = values.part ? ui.t('part.' + values.part, null, view) : '';
      if (values.what !== undefined) values.what = ui.t('pt3.showcase.' + values.what, null, view);
    }
    var text = ui.t(key, values, view);
    // A sentence that starts with {what} starts with a capital letter.
    if (reason && values.what !== undefined) text = text.charAt(0).toUpperCase() + text.slice(1);
    // PT3 is written only for a song that fits it, and its own tuning is
    // part of fitting, not a warning (help text AC): plain, not amber.
    var fitted = file === 'pt3' && (note.id === 'tuning' || note.id === 'tuning-unmoved');
    var line = { text: text, amber: (!!SOUND[note.id] && !fitted) || !!AMBER[name] || reason || name === 'pt3:not-fit' };
    if (HELP[name]) line.help = HELP[name];
    if (partNames !== undefined) line.parts = partNames;
    // A reason PT3 is off: Simple view's "Why?" moves focus to the first.
    if (reason) line.reason = true;
    return line;
  }

  // What the PT3 writer said, with "fits exactly" made "fits in PT3's own
  // tuning" when the tuning line it gave reports a difference above 0
  // cents ({c}, the same figure; help text AC, pt3.export.fits-tuned).
  // A song written on the cells path fits by definition, and says so in
  // the same words as a fitted one, so that every written PT3 says the
  // same thing; the writer's own notes stay one id for each sentence.
  function pt3Notes(r) {
    var notes = r.notes || [];
    if (r.report && r.report.path === 'cells' && !notes.some(function (n) { return n.id === 'fits'; })) notes = notes.concat([{ id: 'fits', values: {} }]);
    var cents = 0;
    notes.forEach(function (n) {
      if ((n.id === 'tuning' || n.id === 'tuning-unmoved') && n.values && n.values.c > cents) cents = n.values.c;
    });
    if (!cents) return notes;
    return notes.map(function (n) { return n.id === 'fits' ? { id: 'fits-tuned', values: { c: cents } } : n; });
  }

  // A note's name and octave, as C#4 (MIDI 61).
  var NOTE_WORDS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  function noteWord(n) { return NOTE_WORDS[n % 12] + (Math.floor(n / 12) - 1); }

  // The files that cannot hold event markers (game-extras.md section 3).
  // The .tap ignores them, and the .asm and binary keep them.
  var CANNOT_HOLD_EVENTS = { pt3: true, psg: true, ym: true, vgm: true, wav: true, stems: true, musicxml: true };

  // ---- making the files

  // listen (optional): mute and solo per part, for the WAV and the stems
  // only; every other file is made from the song as written.
  // as: { listen, virtual, mask } for the song as heard (the WAV and the
  // stems), or left out for the song as written.
  function sequenced(song, target, as) {
    var s = songFor(song, target);
    var a = as || {};
    var how = {};
    if (a.listen) how.listen = a.listen;
    if (a.virtual === false || a.virtual === 'only') how.virtual = a.virtual;
    var heard = Object.keys(how).length ? core.sequenceSong(s, how) : core.sequenceSong(s);
    if (a.mask) heard = masked(heard, a.mask);
    // cut: the song to the loop end, for the files that loop for ever
    // (import-export.md 11 point 4); the same frames as heard, less the outro.
    return { song: s, cut: core.loopCut(s), heard: heard, sound: core.soundOf(s) };
  }
  // The Pro mixer's mute and solo (mixer-model.js maskFor) put on every
  // frame, the outro's too, as the player puts them on while playing
  // (ayumi.js listenFrame): a copy, the song's frames untouched.
  function masked(heard, mask) {
    var each = function (chips) {
      return chips.map(function (frames, c) {
        return frames.map(function (r) { return App.engine.listenFrame(r, mask, c, new r.constructor(14)); });
      });
    };
    var out = {};
    for (var k in heard) if (Object.prototype.hasOwnProperty.call(heard, k)) out[k] = heard[k];
    out.chips = each(heard.chips);
    out.frames = App.core.songChips.framesOf(out, App.core.songChips.PARTS_CHIP);
    if (heard.outro && heard.outro.chips) {
      var o = {};
      for (var j in heard.outro) if (Object.prototype.hasOwnProperty.call(heard.outro, j)) o[j] = heard.outro[j];
      o.chips = each(heard.outro.chips);
      if (o.frames) o.frames = App.core.songChips.framesOf(o, App.core.songChips.PARTS_CHIP);
      out.outro = o;
    }
    return out;
  }
  // What the WAV and the stems hear besides the song: the parts' mute and
  // solo (core.listenOf), the virtual channel's track (false: muted, 'only':
  // on solo) and the mixer's mask; null when nothing changes what is heard.
  function heardAs(o) {
    var listen = core.listenOf(o.listen);
    var virtual = o.virtual === false || o.virtual === 'only' ? o.virtual : undefined;
    var mask = o.mask && ui.mixerModel && !ui.mixerModel.anyListening(o.mask) ? null : (o.mask || null);
    if (!listen && virtual === undefined && !mask) return null;
    return { listen: listen, virtual: virtual, mask: mask };
  }
  // The files that loop for ever, made to the loop end: where the song has
  // an outro, the ready check says once that it is not in them (point 4).
  var LOOPS_FOREVER = { pt3: true, xay: true, tap: true, tzx: true, asm: true, psg: true, ym: true, vgm: true };
  // The .tzx: the .tap in another container (FMT-028, import-export.md 13),
  // with the .tap tile's details, ready check and reasons.
  var TAPE_WRAP = {
    tzx: function (tap) { return App.formats.tzxFromTap(tap); }
  };
  function hasOutro(heard) { return !!(heard.outro && heard.outro.frames && heard.outro.frames.length); }
  // The files that play mute and solo per part as they are heard.
  var HEARD_AS_PLAYED = { wav: true, stems: true };

  // The form to ask the writers for: none for Smallest.
  function askedForm(choice) {
    var form = formOf(choice);
    return form === 'smallest' ? undefined : form;
  }

  // The WAV and the stems (FMT-007, FMT-027; import-export.md 11 point 3).
  // One time through plays the song from its start to the loop end, never
  // the looped part again (the length Restore your work states,
  // core.playingSeconds); each further time adds the loop once; then the
  // outro, what lies after the loop end; then the fade, over the end of
  // all that. Where what sounds at the loop carries over it (loop.carried),
  // the frames already hold the song once and then the loop's second time
  // through: once stops at loopFrame, and the loop is the frames from there.
  function carried(heard) { return !!(heard.loop && heard.loop.carried); }
  // -> { once, loop, outro }: the frame counts of each stretch.
  function wavStretches(heard) {
    // A song set to play once is its frames once through: no loop to repeat and no outro.
    if (heard.playsOnce) return { once: heard.frames.length, loop: 0, outro: 0 };
    var hasLoop = typeof heard.loopFrame === 'number' && heard.loopFrame >= 0 && heard.loopFrame < heard.frames.length;
    var held = hasLoop && carried(heard);
    return {
      once: held ? heard.loopFrame : heard.frames.length,
      loop: hasLoop ? heard.frames.length - heard.loopFrame : 0,
      outro: hasOutro(heard) ? heard.outro.frames.length : 0
    };
  }
  function wavFrameCount(heard, times) {
    var st = wavStretches(heard);
    return st.once + (times - 1) * st.loop + st.outro;
  }
  function wavOptions(made, choice) {
    var heard = made.heard, sound = made.sound;
    var w = cleanWav(choice.wav);
    var seconds = wavFrameCount(heard, w.times) / sound.rate;
    // The frames are laid out in full (wavHeard): the writer loops nothing.
    return {
      clock: sound.clock, chipClocks: sound.chipClocks, rate: sound.rate, chipType: sound.chipType, stereo: sound.stereo, chipStereo: sound.chipStereo, stereoWidth: sound.stereoWidth,
      bits: w.bits, loopFrame: null, loops: 0,
      fadeSeconds: w.fade ? Math.min(FADE_SECONDS, seconds) : 0,
      // The title and the author go into the file (EDT-023).
      tags: { title: made.song.title || '', author: made.song.author || '' }
    };
  }
  // The frames the WAV and the stems are made from, in full: the song to
  // the loop end, the loop again for each further time, then the outro.
  // The frames themselves are shared, not copied.
  function wavHeard(made, choice) {
    var heard = made.heard;
    var times = cleanWav(choice.wav).times;
    var st = wavStretches(heard);
    var from = heard.frames.length - st.loop;
    var lay = function (list, tail) {
      var out = list.slice(0, st.once);
      for (var k = 1; k < times; k++) for (var i = from; i < list.length; i++) out.push(list[i]);
      return tail ? out.concat(tail) : out;
    };
    var o = heard.outro || {};
    var cut = {};
    for (var k in heard) if (Object.prototype.hasOwnProperty.call(heard, k)) cut[k] = heard[k];
    cut.chips = heard.chips.map(function (frames, c) { return lay(frames, o.chips ? o.chips[c] : null); });
    cut.frames = App.core.songChips.framesOf(cut, App.core.songChips.PARTS_CHIP);
    if (Array.isArray(heard.lanes)) cut.lanes = lay(heard.lanes, o.lanes || []);
    if (Array.isArray(heard.voices)) cut.voices = lay(heard.voices, o.voices || []);
    cut.loopFrame = null;
    return cut;
  }
  // How long the WAV will be, in seconds, for the length shown beside the
  // times field [C: start to loop end, plus (times - 1) x loop length,
  // plus the outro]. target: the export's target (the song's machine when
  // left out).
  // The song as heard is kept for the last song and target asked about.
  // (the song is changed in place, so it is known by what it holds).
  var lengthKept = { key: null, heard: null, rate: 0 };
  function wavSeconds(song, wav, target) {
    var tg = target || machineTarget(song);
    var key = tg + '|' + JSON.stringify(song);
    if (lengthKept.key !== key) {
      var made = sequenced(song, tg);
      lengthKept = { key: key, heard: made.heard, rate: made.sound.rate };
    }
    return wavFrameCount(lengthKept.heard, cleanWav(wav).times) / lengthKept.rate;
  }
  function stemOptions(made, choice) {
    var o = wavOptions(made, choice);
    o.by = choice.stems === 'channel' ? 'channel' : 'part';
    return o;
  }

  // A file's "can I hold this?" refusal (core/frame.js: a second chip, or
  // writes inside a frame) in the string table's words.
  var HELD_IDS = { 'export.reason.chips': true, 'export.reason.extras': true };
  function heldWords(r) {
    if (!r || r.ok || !HELD_IDS[r.id]) return r;
    return { ok: false, error: ui.t(r.id, r.values) };
  }

  // Makes one file: -> { ok: true, bytes, notes } or { ok: false, error }.
  // ready: the WAV writer's answer for the WAV or the stems, already made
  // in render threads (makeFilesAsync), or nothing.
  function makeOne(id, made, choice, name, ready) {
    var f = App.formats;
    var song = made.song, heard = made.heard, sound = made.sound;
    // The files that loop for ever hold the song to the loop end (point 4).
    var looped = made.cut || song;
    var texts = { title: song.title || '', author: song.author || '' };
    switch (id) {
      case 'pt3': return pt3Of(looped);
      // The tape's name is the file's, without its ending. In Pro view the
      // player's address and the song's, as typed (empty: the usual place).
      case 'tap': {
        var tp = cleanTap(choice.tap);
        var tapAt = tp.address.trim() === '' ? null : f.parseAddress(tp.address);
        if (tapAt === null && tp.address.trim() !== '') return { ok: false, id: 'export.game.address-help', values: {} };
        var songApart = tp.songAddress.trim() === '' ? null : f.parseAddress(tp.songAddress);
        if (songApart === null && tp.songAddress.trim() !== '') return { ok: false, id: 'export.game.song-address-help', values: {} };
        var tr = heldWords(f.exportFor('tap', looped, { target: song.target.machine, name: name.replace(/\.tap$/, ''), tapAddress: tapAt, songAddress: songApart, form: askedForm(choice) }));
        // A song only the stream player holds keeps its song with the player.
        if (tr.ok && songApart !== null && !tr.spectrum.songBlock) tr.notes = tr.notes.concat([{ id: 'not-apart', values: {} }]);
        return tr;
      }
      // The song data alone, as the compact player reads it (help text AF).
      case 'xay': {
        var x = f.exportFor('xay', looped, { target: song.target.machine });
        if (!x.ok) return { ok: false, error: reasonWords(x.id.replace(/^export\.reason\./, ''), x.values, null) };
        x.notes = (x.items && x.items.length ? [{ id: 'xay-items', values: { items: x.items } }] : []).concat(x.notes || []);
        return x;
      }
      case 'asm': {
        // The details row as typed: a number in decimal or hex, an empty
        // working memory for the first multiple of 256 after the block.
        var a = cleanAsm(choice.asm);
        var address = f.parseAddress(a.address);
        if (address === null) return { ok: false, id: 'export.game.address-help', values: {} };
        var work = a.work.trim() === '' ? null : f.parseAddress(a.work);
        if (work === null && a.work.trim() !== '') return { ok: false, id: 'export.game.work-help', values: {} };
        if (!f.isPrefix(a.prefix)) return { ok: false, id: 'export.game.prefix-help', values: {} };
        var songAt = a.songAddress.trim() === '' ? null : f.parseAddress(a.songAddress);
        if (songAt === null && a.songAddress.trim() !== '') return { ok: false, id: 'export.game.song-address-help', values: {} };
        var base = name.replace(/\.asm$/, '');
        // The bank build (help text AO): the bank, and where the part left
        // in main memory goes.
        var bank = bankOf(a);
        var stubAt = bank === null ? null : f.parseAddress(a.stubAddress);
        if (bank !== null && stubAt === null) return { ok: false, id: 'export.game.address-help', values: {} };
        var g = f.exportFor('asm', looped, { target: song.target.machine, address: address, work: work, player: a.player, fade: a.fade, prefix: a.prefix,
          binary: a.binary, title: song.title || base, t: ui.t, songAddress: songAt, what: a.what, playerFor: a.playerFor, name: base, form: askedForm(choice),
          bank: bank, stubAddress: stubAt, romSafe: a.romSafe });
        if (!g.ok) return heldWords(g);
        // Each binary's name ends with the machine it is for (FMT-043), as
        // its .asm says inside: {name}-128k.bin, {name}-pentagon.bin.
        var mk = f.machineMark(song.target.machine);
        var ms = '-' + mk.file;
        // Two parts: {song}-main for main memory and {song}-bank{n} for the bank.
        if (g.bank) {
          var bt = a.what === 'player' ? '-player' : '';
          var parts = [];
          if (g.bin) parts.push({ id: 'bin', name: base + bt + '-main' + ms + '.bin', bytes: g.bin });
          parts.push({ id: 'asm', name: base + bt + '-bank' + g.bank.n + '.asm', bytes: g.bank.asm });
          if (g.bank.bin) parts.push({ id: 'bin', name: base + bt + '-bank' + g.bank.n + ms + '.bin', bytes: g.bank.bin });
          if (g.song) parts.push({ id: 'bin', name: base + '-song' + ms + '.bin', bytes: g.song });
          return { ok: true, name: base + bt + '-main.asm', bytes: g.asm, also: parts, notes: g.notes, game: g.game };
        }
        // The files (game-export.md section 2): {name}.asm and .bin, with
        // {name}-song.bin for the song apart; {name}-player.asm and .bin for
        // the player only; {name}-song.asm and .bin for the song data only;
        // each .bin name ending with the machine (-128k, -pentagon).
        var tag = a.what === 'player' ? '-player' : a.what === 'data' ? '-song' : '';
        var also = [];
        if (g.bin) also.push({ id: 'bin', name: base + tag + ms + '.bin', bytes: g.bin });
        if (g.song) also.push({ id: 'bin', name: base + '-song' + ms + '.bin', bytes: g.song });
        return { ok: true, name: base + tag + '.asm', bytes: g.asm, also: also, notes: g.notes, game: g.game };
      }
      // The notes as a score: the writer loads with the musicxml group (run).
      case 'musicxml': {
        var score = f.exportMusicXML(song, { packed: false });
        return { ok: true, bytes: score.bytes, notes: score.notes || [] };
      }
      // The PC files are given the whole result, so each can refuse what
      // it cannot hold (core/frame.js) before writing the first chip.
      case 'psg': return heldWords(f.exportPSG(heard));
      case 'ym':
        // A YM file holds the rate as a whole number of frames a second:
        // the nearest is written (50 for a 128K's 50.02, 49 for a
        // Pentagon's 48.83).
        return heldWords(f.exportYM(heard, {
          clock: sound.clock, rate: Math.round(sound.rate), loopFrame: heard.playsOnce ? undefined : heard.loopFrame,
          title: texts.title, author: texts.author, filename: name
        }));
      case 'vgm':
        return heldWords(f.exportVGM(heard, {
          clock: sound.clock, rate: sound.rate, loopFrame: heard.loopFrame, chipType: sound.chipType[0],
          title: texts.title || undefined, author: texts.author || undefined
        }));
      case 'wav': {
        var wavHeld = f.holds.wav(made.heard);
        if (!wavHeld.ok) return heldWords(wavHeld);
        var r = ready || f.exportWAVChips(wavHeard(made, choice).chips, wavOptions(made, choice));
        if (r.ok) r.notes = r.clipped ? [{ id: 'clipped', values: { n: r.clipped } }] : [];
        return r;
      }
      // Stems (FMT-027): {song}-tune.wav ... or {song}-a.wav ..., the first
      // as the file and the rest with it, each written as the WAV is.
      case 'stems': {
        var stemsHeld = f.holds.stems(made.heard);
        if (!stemsHeld.ok) return heldWords(stemsHeld);
        var st = ready || f.exportStems(wavHeard(made, choice), stemOptions(made, choice));
        if (!st.ok && st.id) return { ok: false, id: 'export.' + st.id, values: {} };
        if (!st.ok) return st;
        var stemBase = name.replace(/\.wav$/, '');
        var stemFiles = st.stems.map(function (x) { return { id: 'stems', name: stemBase + '-' + x.id + '.wav', bytes: x.bytes }; });
        var clipped = st.stems.reduce(function (most, x) { return Math.max(most, x.clipped); }, 0);
        return { ok: true, name: stemFiles[0].name, bytes: stemFiles[0].bytes, also: stemFiles.slice(1),
          notes: clipped ? [{ id: 'clipped', values: { n: clipped } }] : [] };
      }
    }
    return { ok: false, error: 'unknown file' };
  }

  // Refusals the design words as a whole sentence of their own, naming the
  // song ({song}: the file name without its ending).
  var REFUSALS = {
    'export.too-long': true,
    // The game export's address checks (help text S.5): nothing is
    // exported until the addresses fit.
    'export.game.too-low': true, 'export.game.past-end': true, 'export.game.overlap': true, 'export.game-too-big': true,
    'export.game.address-help': true, 'export.game.work-help': true, 'export.game.prefix-help': true,
    'export.game.rom': true, 'export.game.song-address-help': true,
    'export.tap.too-low': true,
    // The bank build's (help text AO).
    'bank-which': true, 'bank-range': true, 'bank-stub-range': true,
    // Stems (FMT-027): no parts to split, or none heard.
    'export.stems.no-parts': true, 'export.stems.nothing': true
  };
  var BLOCKING = {
    'export.game.rom': true, 'export.game.song-address-help': true,
    'export.game.too-low': true, 'export.game.past-end': true, 'export.game.overlap': true, 'export.game-too-big': true,
    'export.game.address-help': true, 'export.game.work-help': true, 'export.game.prefix-help': true,
    'export.tap.too-low': true,
    'bank-which': true, 'bank-range': true, 'bank-stub-range': true
  };

  // The choice as a view uses it: Simple view has no .asm or .tap details
  // row, so those are made with the defaults (game-export.md section 9), and
  // no file shown in Pro view only (.xay, help text AF).
  function forView(choice, view) {
    if (view !== 'simple') return choice;
    var c = cleanChoice(choice);
    var files = c.files.filter(function (id) { return shown(id, view); });
    // Stems are made per part in Simple view (no details row).
    return cleanChoice({ target: c.target, files: files, wav: c.wav, asm: defaultAsm(), own: c.own, form: c.form });
  }

  // The ticked files: -> { files: [{ id, name, bytes }], notes: [{ id,
  // name, note }], errors: [{ id, name, error, whole }] }. A file that
  // cannot be made does not stop the others; `whole` marks an error that
  // is a sentence of its own; game: the .asm's buildGame result, when made.
  // options: { untitled, listen, mask, virtual, and from makeFilesAsync: made, played (the
  // song sequenced), ready (the WAV and the stems already made) }; listen: mute and solo per part
  // (core.listenOf), mask: the Pro mixer's (mixer-model.js maskFor), virtual: the virtual
  // channel's track (false or 'only'). The WAV and the stems obey all three and no other file.
  function makeFiles(song, choice, options) {
    // A song-wide edit still written in slices is finished first: the file holds the song planned whole.
    if (ui.finishPending) ui.finishPending(song);
    var o = options || {};
    var c = forSong(cleanChoice(choice), song);
    var made = o.made || sequenced(song, c.target);
    var listen = heardAs(o);
    var played = o.played || null;
    var ready = o.ready || {};
    var out = { files: [], notes: [], errors: [] };
    var saidEvents = false;
    var saidOutro = false;
    // The tape, made once for the .tap and .tzx; what it says (its notes,
    // or why it cannot be made) is said once, by the first of them.
    var tape = null;
    var tapeSaid = false;
    c.files.forEach(function (id) {
      var name = fileName(song, id, o.untitled);
      var r;
      var wrap = TAPE_WRAP[id];
      // The project file is the song itself, as the project writer writes it.
      if (id === 'project') {
        var written = core.writeProject(song);
        if (written.ok) out.files.push({ id: id, name: name, bytes: written.bytes });
        else out.errors.push({ id: id, name: name, error: written.error });
        return;
      }
      try {
        if (id === 'tap' || wrap) {
          if (!tape) tape = makeOne('tap', made, c, fileName(song, 'tap', o.untitled), null);
          r = tape;
          if (r.ok && wrap) r = { ok: true, bytes: wrap(tape.bytes), notes: [], spectrum: tape.spectrum };
        } else {
          if (listen && HEARD_AS_PLAYED[id] && !played) played = sequenced(song, c.target, listen);
          r = makeOne(id, listen && HEARD_AS_PLAYED[id] ? played : made, c, name, ready[id]);
        }
      } catch (e) { r = { ok: false, error: e.message }; }
      // A PT3 fit left out of the dialog's drawing: nothing said yet.
      if (r && r.pending) return;
      var tapeFile = id === 'tap' || !!wrap;
      if (tapeFile && tapeSaid && !r.ok) return;
      if (tapeFile && !r.ok) tapeSaid = true;
      // A form chosen that cannot hold the song (import-export.md 3.1): why,
      // and the nearest form that can, offered for one click.
      if (!r.ok && r.id === 'export.form-cannot') {
        var why = r.values.reason === 'too-big' ? ui.t('export.reason.too-big') : reasonWords(r.values.reason, r.values.detail, null);
        out.errors.push({ id: id, name: name, whole: true, offer: { form: r.values.nearest },
          error: ui.t('export.form-cannot', { form: formWord(r.values.form), reason: why, nearest: formWord(r.values.nearest) }) });
        return;
      }
      if (!r.ok && REFUSALS[r.id]) {
        var values = { song: name.slice(0, name.length - fileOf(id).ext.length) };
        for (var k in r.values) if (Object.prototype.hasOwnProperty.call(r.values, k)) values[k] = r.values[k];
        // An address reads with its thousands marked, as the wording's own do.
        if (typeof values.addr === 'number') values.addr = String(values.addr).replace(/\B(?=(\d{3})+$)/g, ',');
        // Stems a song cannot be split into are said in the ready check
        // beside the Export button, not again in the status bar (help text S.5).
        out.errors.push({ id: id, name: name, error: ui.t(r.id, values), whole: true, blocking: !!BLOCKING[r.id], known: id === 'stems' });
        return;
      }
      if (!r.ok) { out.errors.push({ id: id, name: name, error: r.error }); return; }
      if (r.name) name = r.name;
      out.files.push({ id: id, name: name, bytes: r.bytes });
      if (r.game) out.game = r.game;
      // Where the .tap loads the player, for the empty Address field to show.
      if (tapeFile && r.spectrum) out.tapAddress = r.spectrum.origin;
      (r.also || []).forEach(function (x) { out.files.push({ id: x.id, name: x.name || fileName(song, x.id, o.untitled), bytes: x.bytes }); });
      if (tapeFile && !tapeSaid) tape.notes.forEach(function (note) { out.notes.push({ id: 'tap', name: name, note: note }); });
      if (tapeFile) tapeSaid = true;
      if (wrap) out.notes.push({ id: id, name: name, note: { id: 'size', values: { file: name, kb: r.bytes.length } } });
      if (!tapeFile) (id === 'pt3' ? pt3Notes(r) : r.notes || []).forEach(function (note) { out.notes.push({ id: id, name: name, note: note }); });
      // A song with event markers: the first file made that cannot hold
      // them says so, once for the export (game-extras.md section 3).
      if (CANNOT_HOLD_EVENTS[id] && made.heard.events.length && !saidEvents) {
        saidEvents = true;
        out.notes.push({ id: id, name: name, note: { id: 'events-not-kept', values: {} } });
      }
      if (LOOPS_FOREVER[id] && hasOutro(made.heard) && !saidOutro) {
        saidOutro = true;
        out.notes.push({ id: id, name: name, note: { id: 'outro-left-out', values: {} } });
      }
    });
    return out;
  }

  // makeFiles with the WAV and the stems made first in render threads
  // (src/engine/threads.js): the page is not held while they are made, and
  // the stems are made side by side. The same files as makeFiles makes; in
  // the page where no thread will start. -> a Promise of makeFiles's answer.
  // options: makeFiles's, with window (where the threads start; for tests).
  function makeFilesAsync(song, choice, options) {
    // A song-wide edit still written in slices is finished first: the file holds the song planned whole.
    if (ui.finishPending) ui.finishPending(song);
    var o = options || {};
    var f = App.formats;
    var c;
    var made;
    var played = null;
    var listen;
    try {
      c = forSong(cleanChoice(choice), song);
      listen = heardAs(o);
      made = sequenced(song, c.target);
      if (listen && (c.files.indexOf('wav') !== -1 || c.files.indexOf('stems') !== -1)) played = sequenced(song, c.target, listen);
    } catch {
      return Promise.resolve(makeFiles(song, choice, o));
    }
    var heardBy = played || made;
    var run = { window: o.window };
    var ready = {};
    var chain = Promise.resolve();
    if (c.files.indexOf('wav') !== -1 && f.exportWAVChipsInThreads) {
      chain = chain.then(function () { return f.exportWAVChipsInThreads(wavHeard(heardBy, c).chips, wavOptions(heardBy, c), run); })
        .then(function (r) { ready.wav = r; });
    }
    if (c.files.indexOf('stems') !== -1 && f.exportStemsInThreads) {
      chain = chain.then(function () { return f.exportStemsInThreads(wavHeard(heardBy, c), stemOptions(heardBy, c), run); })
        .then(function (r) { ready.stems = r; });
    }
    return chain.then(function () {
      var mine = {};
      for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) mine[k] = o[k];
      mine.made = made;
      mine.played = played;
      mine.ready = ready;
      return makeFiles(song, choice, mine);
    });
  }

  // Whether any block the song plays has a buzz note past the tuning
  // limit, played as its sound's Lite version (the planner lists it as
  // 'out-of-tune').
  function buzzOutOfTune(song) {
    if (!App.allocator || !App.allocator.plan || !core.blockPlan) return false;
    var seen = {};
    return song.positions.some(function (i) {
      if (seen[i]) return false;
      seen[i] = true;
      var p = song.patterns[i];
      if (!p || !core.hasPartNotes(p)) return false;
      return App.allocator.plan(core.blockPlan(song, i, core.songPace(song))).report.decisions.some(function (d) { return d.what === 'out-of-tune'; });
    });
  }

  // The ready check: the timing line, then every sentence the chosen
  // files will give, and any file that cannot be made, with the reason.
  // -> [{ text, amber }]. WAV is left out here: it is the one file that
  // takes long to make, so its sentence (clipping) is said when it is made.
  // options: { untitled, report }: report, an object, is given asmWork:
  // the working memory's address the .asm will use (null if it cannot be
  // made), for the empty field to show (game-export.md section 9).
  function readyCheck(song, choice, view, options) {
    var o = options || {};
    if (o.report) { o.report.asmWork = null; o.report.tapAddress = null; o.report.loading = null; o.report.pt3Working = false; }
    pendingSeen = false;
    var lines = readyLines(song, choice, view, o);
    // A PT3 fit left out of the drawing (whileDrawing): the dialog runs it
    // and checks again (pt3Prepare).
    if (o.report) o.report.pt3Working = pendingSeen;
    return lines;
  }
  function readyLines(song, choice, view, o) {
    var c = forSong(cleanChoice(forView(choice, view)), song);
    var tm = timing(c.target);
    var lines = [{ text: ui.t('export.timing', { n: tm.rate.toFixed(2), machine: ui.t('machine.' + tm.machine) }, view), amber: false }];
    // A song PT3 cannot play exactly: why, whether or not .pt3 was ticked
    // (help text AC).
    offWords('pt3', song, c.target, view).forEach(function (l) { lines.push(l); });
    // Buzz notes past the tuning limit play their sound's Lite version, in
    // every file: said once, not amber.
    if (buzzOutOfTune(song)) lines.push({ text: ui.t('buzz.out-of-tune-lite', {}, view), amber: false });
    // A WAV (or each stem) that would pass the format's 4 GB limit is said
    // now, and the export waits; nothing shorter is refused (D0k, 4 December
    // 2026). The size is worked out from the frames, before any is mixed.
    if ((c.files.indexOf('wav') !== -1 || c.files.indexOf('stems') !== -1) && App.formats && App.formats.wavFits) {
      var big = null;
      try {
        var sizing = sequenced(song, c.target);
        var fit = App.formats.wavFits(wavFrameCount(sizing.heard, cleanWav(c.wav).times), wavOptions(sizing, c));
        if (!fit.fits) big = fit;
      } catch { /* the song that cannot be heard says so when the file is made */ }
      if (big) lines.push({ text: ui.t('export.wav.too-big', { gb: (big.bytes / 1073741824).toFixed(1) }, view), amber: true, blocking: true });
    }
    // Stems that cannot be split say why now; the WAVs are made on Export.
    if (c.files.indexOf('stems') !== -1) {
      var split = stemSplit(song, c);
      if (split && !split.ok) lines.push({ text: ui.t('export.' + split.id, {}, view), amber: true });
    }
    var quick = { target: c.target, files: c.files.filter(function (id) { return id !== 'wav' && id !== 'stems'; }), wav: c.wav, stems: c.stems, asm: c.asm, tap: c.tap, form: c.form };
    // The score's writer loads the first time .musicxml is ticked: until it
    // has, the score is left out of the check and report.loading names the
    // group, for the dialog to load and check again (help text, no code words).
    if (quick.files.indexOf('musicxml') !== -1 && !(App.formats && App.formats.exportMusicXML)) {
      quick.files = quick.files.filter(function (id) { return id !== 'musicxml'; });
      if (o.report) o.report.loading = 'musicxml';
    }
    if (!quick.files.length) return lines;
    var made;
    try { made = makeFiles(song, quick, { untitled: o.untitled }); } catch (e) {
      lines.push({ text: ui.t('export.cannot', { file: '', reason: e.message }, view), amber: true });
      return lines;
    }
    if (o.report && made.game) o.report.asmWork = made.game.work;
    if (o.report && made.tapAddress !== undefined) o.report.tapAddress = made.tapAddress;
    made.notes.forEach(function (n) {
      var line = sentence(n.id, n.note, view);
      if (line) lines.push(line);
    });
    made.errors.forEach(function (e) {
      var line = { text: e.whole ? e.error : ui.t('export.cannot', { file: e.name, reason: e.error }, view), amber: true };
      // The export waits until this is put right (game-export.md 5).
      if (e.blocking) line.blocking = true;
      // The nearest form that plays the song, one click away (3.1).
      if (e.offer) line.offer = e.offer;
      lines.push(line);
    });
    // A PT3 that is written can be heard as written before saving (D0k,
    // 8 December 2026): the line is the button (pt3Version).
    if (quick.files.indexOf('pt3') !== -1 && made.files.some(function (x) { return x.id === 'pt3'; })) {
      lines.push({ text: ui.t('pt3.export.hear', {}, view), amber: false, hear: 'pt3', help: 'export.ready' });
    }
    return lines;
  }

  // A writer's reason, fitted to the sentence it goes in: after a colon in
  // Pro (its first letter made small unless it starts a name such as
  // "PT3", its full stop dropped), as a sentence of its own in Simple.
  function reasonFor(text, view) {
    var s = String(text || '');
    if (view === 'simple') return s;
    if (/^[A-Z][a-z]/.test(s)) s = s.charAt(0).toLowerCase() + s.slice(1);
    return s.replace(/\.$/, '');
  }

  // Downloads one after another are started this far apart, in ms.
  // Measured 4 December 2026 [M], Playwright's Chromium 158 from a folder:
  // 14 downloads with no gap, 10 arrived (2 of 2 runs); 30 at about 78 ms
  // apart, 24 arrived; 30 at about 107 ms and at 200 ms, all arrived (2 of
  // 2 each). Firefox 159 kept 30 of 30 with no gap. So Chromium keeps about
  // ten a second; 200 ms is five a second, half of that [C: 1000 / 200].
  // Thirteen files take 2.4 s more [C: 12 x 200 ms].
  var DOWNLOAD_GAP = 200;
  var wait = function (ms) { return new Promise(function (resolve) { window.setTimeout(resolve, ms); }); };

  // Saves what makeFiles made, through the platform adapter
  // (import-export.md 3): one file through the save dialog where there is
  // one, else a download; several, into the folder given, else one
  // download each. Resolves
  // { ok, text } with the status-bar sentence: a file that could not be
  // made first, then where the files went, then what the WAV writer said;
  // { ok: false, cancelled: true, text: '' } when the save dialog was closed.
  // folder: { handle, name } from adapter.chooseFolder(), for several files.
  // each: Settings' "Ask where to save: Every file": every file through
  // the save dialog, one after another, in place of one folder.
  function saveFiles(adapter, made, view, folder, each) {
    var t = ui.t;
    var said = [];
    var told = made.errors.filter(function (x) { return !x.known; });
    if (told.length) {
      var e = told[0];
      said.push(e.whole ? e.error : t('export.failed', { file: e.name, reason: reasonFor(e.error, view) }, view));
    }
    var files = made.files;
    var saving;
    if (files.length === 1) {
      var f = files[0];
      saving = adapter.saveFile(f.name, f.bytes, { accept: [f.id === 'bin' ? '.bin' : fileOf(f.id).ext] }).then(function (r) {
        if (r.cancelled) return r;
        if (!r.ok) { said.push(t('export.failed', { file: f.name, reason: reasonFor(r.error, view) }, view)); return r; }
        said.push(t(r.how === 'download' ? 'export.downloaded.one' : 'export.saved.one', { file: r.name || f.name }, view));
        return r;
      });
    } else if (files.length > 1 && folder) {
      // Into the folder chosen, one after another. If one cannot be
      // written, every file goes as a download instead, so none is lost.
      saving = files.reduce(function (chain, f) {
        return chain.then(function (ok) {
          return ok ? adapter.saveInFolder(folder.handle, f.name, f.bytes).then(function (r) { return r.ok; }) : false;
        });
      }, Promise.resolve(true)).then(function (ok) {
        if (ok) { said.push(t('export.done', { n: files.length, folder: folder.name }, view)); return { ok: true }; }
        return downloadAll();
      });
    } else if (files.length > 1 && each) {
      saving = files.reduce(function (chain, f) {
        return chain.then(function (last) {
          if (last && last.cancelled) return last;
          return adapter.saveFile(f.name, f.bytes, { accept: [f.id === 'bin' ? '.bin' : fileOf(f.id).ext] }).then(function (r) {
            if (!r.ok && !r.cancelled) said.push(t('export.failed', { file: f.name, reason: reasonFor(r.error, view) }, view));
            return r;
          });
        });
      }, Promise.resolve(null)).then(function (r) {
        if (r && r.ok) said.push(t('export.saved', { n: files.length }, view));
        return r || { ok: false };
      });
    } else if (files.length > 1) {
      saving = downloadAll();
    } else {
      saving = Promise.resolve({ ok: false });
    }
    // One after another, DOWNLOAD_GAP apart: Chromium drops downloads that
    // come faster than about ten a second, without a word (see
    // DOWNLOAD_GAP). The status bar counts the downloads started; a file
    // the browser refused is said by name and not counted.
    function downloadAll() {
      var started = 0;
      var last = '';
      var failed = false;
      return files.reduce(function (chain, f, i) {
        return chain.then(function () {
          return i ? wait(DOWNLOAD_GAP) : null;
        }).then(function () {
          return adapter.saveFile(f.name, f.bytes, { forceDownload: true }).then(function (r) {
            if (r.ok) { started += 1; last = r.name || f.name; return; }
            if (!failed) said.push(t('export.failed', { file: f.name, reason: reasonFor(r.error, view) }, view));
            failed = true;
          });
        });
      }, Promise.resolve()).then(function () {
        if (started === 1 && failed) said.push(t('export.downloaded.one', { file: last }, view));
        else if (started) said.push(t('export.downloaded', { n: started }, view));
        return { ok: !failed };
      });
    }
    return saving.then(function (r) {
      if (r && r.cancelled && !made.errors.length) return { ok: false, cancelled: true, text: '' };
      made.notes.forEach(function (n) {
        if (n.id !== 'wav' && n.id !== 'stems') return;
        var line = sentence(n.id, n.note, view);
        if (line) said.push(line.text);
      });
      return { ok: !!(r && r.ok) && !made.errors.length, text: said.join(' ') };
    });
  }

  // An export from start to end: makes the ticked files, saves them, and
  // says what happened. Making a WAV holds the page for a while (about 2 s
  // for a 2.5-minute song [M]), so when a WAV is ticked the status bar first
  // says export.making, and the page is given a moment to show it before
  // the work starts. options: { untitled, view, adapter, tell(text),
  // pause() -> promise kept once the page has shown what was said, listen
  // (mute and solo per part, for the WAV and the stems) }.
  // Resolves what saveFiles gives.
  function run(song, choice, options) {
    var o = options;
    var c = forSong(cleanChoice(forView(choice, o.view)), song);
    var waitFirst = c.files.indexOf('wav') !== -1 || c.files.indexOf('stems') !== -1;
    // Several files: the folder is asked for first, while the click that
    // asked for the export still counts (browsers allow the dialog only
    // then), and before anything is made. No folder dialog, or one the
    // browser refuses: downloads. Closed: the export is cancelled.
    var each = !!(filesSetting && filesSetting.askWhere === 'each');
    var several = fileCount(c, song) > 1 && o.adapter.appInfo().folders && !each;
    var asking = several ? o.adapter.chooseFolder() : Promise.resolve(null);
    return asking.then(function (chosen) {
      if (chosen && chosen.cancelled) return { ok: false, cancelled: true, text: '' };
      var folder = chosen && chosen.ok ? chosen : null;
      if (waitFirst) o.tell(ui.t('export.making', { file: fileName(song, c.files.indexOf('wav') !== -1 ? 'wav' : 'stems', o.untitled) }, o.view));
      // The score's writer loads the first time a score is ticked.
      var scoreFirst = c.files.indexOf('musicxml') !== -1 ? App.load('musicxml') : Promise.resolve();
      return scoreFirst.then(function () { return waitFirst ? o.pause() : null; }).then(function () {
        return makeFilesAsync(song, c, { untitled: o.untitled, listen: o.listen, mask: o.mask, virtual: o.virtual }).then(function (made) {
          return saveFiles(o.adapter, made, o.view, folder, each);
        });
      }).then(function (r) {
        if (r.text || waitFirst) o.tell(r.text);
        return r;
      });
    });
  }

  // The ticked types that cannot hold the song now (import-export.md 12.2
  // point 4, board SaveCannot): PT3 for a song it cannot play exactly. Each
  // says why (save.cannot) and offers the project file or the nearest type
  // that plays the song exactly: .xay in Pro view, the .tap in Simple view
  // (which has no .xay), as pt3.export.not-fit-next says.
  // -> [{ id, text, offers: [{ id, untick, text }] }]
  function cannotHold(choice, song, view) {
    var c = cleanChoice(choice);
    return c.files.filter(function (id) { return !!offFor(id, song, c.target); }).map(function (id) {
      var reasons = offWords(id, song, c.target, view).filter(function (line) { return line.reason; });
      // After the colon the reason runs on, as the Pro sentences do.
      var why = reasons.length ? reasons[0].text : '';
      if (/^[A-Z][a-z]/.test(why)) why = why.charAt(0).toLowerCase() + why.slice(1);
      var nearest = view === 'simple' || !usable('xay', c.target) ? 'tap' : 'xay';
      return {
        id: id,
        text: ui.t('save.cannot', { type: id.toUpperCase(), reason: why }, view),
        offers: [
          { id: 'project', untick: id, text: ui.t('save.cannot.offer.project', null, view) },
          { id: nearest, untick: id, text: ui.t('save.cannot.offer.type', { type: fileOf(nearest).ext }, view) }
        ]
      };
    });
  }
  // The choice with an offer taken: the type that cannot hold the song
  // unticked, the offered one ticked in the same place.
  function takeOffer(choice, offer) {
    var c = cleanChoice(choice);
    var files = c.files.slice();
    var at = files.indexOf(offer.untick);
    if (at !== -1) files.splice(at, 1);
    if (files.indexOf(offer.id) === -1) files.splice(at === -1 ? files.length : at, 0, offer.id);
    if (offer.id === 'project') files = ['project'].concat(files.filter(function (x) { return x !== 'project'; }));
    return cleanChoice({ target: c.target, files: files, wav: c.wav, stems: c.stems, asm: c.asm, tap: c.tap, own: true, form: c.form });
  }

  // The dialog's sections, numbered in the order shown (help text S.2).
  // "How will it be used?" (export.use) comes with the Spectrum players.
  var SHOWN = ['where', 'files'];
  function sections() {
    return SHOWN.map(function (id, i) { return { id: id, title: ui.t('export.' + id, { n: i + 1 }) }; });
  }

  ui.exportModel = {
    get TARGETS() { return targets(); },
    run: run,
    wavSeconds: wavSeconds,
    sections: sections,
    saveFiles: saveFiles,
    reasonFor: reasonFor,
    reasonWords: reasonWords,
    FILES: FILES,
    usable: usable,
    shown: shown,
    offFor: offFor,
    pt3OfferFor: pt3OfferFor,
    offWords: offWords,
    forSong: forSong,
    cannotHold: cannotHold,
    takeOffer: takeOffer,
    defaultChoice: defaultChoice,
    FORMS: FORMS,
    formOf: formOf,
    formWord: formWord,
    setForm: setForm,
    cleanFilesSetting: cleanFilesSetting,
    useFilesSetting: useFilesSetting,
    forView: forView,
    forTarget: forTarget,
    toggleFile: toggleFile,
    setAsm: setAsm,
    setTap: setTap,
    setWav: setWav,
    setStems: setStems,
    cleanTap: cleanTap,
    fileCount: fileCount,
    defaultAsm: defaultAsm,
    cleanChoice: cleanChoice,
    cleanWav: cleanWav,
    TIMES_MAX: TIMES_MAX,
    FADE_SECONDS: FADE_SECONDS,
    timing: timing,
    songFor: songFor,
    fileName: fileName,
    sentence: sentence,
    makeFiles: makeFiles,
    makeFilesAsync: makeFilesAsync,
    readyCheck: readyCheck,
    pt3Version: pt3Version,
    whileDrawing: whileDrawing,
    pt3Pending: pt3Pending,
    pt3Prepare: pt3Prepare,
    PT3_WORKING_MS: PT3_WORKING_MS
  };
})();
