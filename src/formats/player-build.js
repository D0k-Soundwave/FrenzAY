// SPDX-License-Identifier: GPL-3.0-or-later
// Each export's player, made for its song (EXP-011, roadmap M5.9): the
// player's source assembled in the app (z80asm.js, from
// src/players/sources.js) with only the parts the song uses, at the address
// the export puts it. docs/specs/compact-player-spec.md 10.4 and 15.6,
// stream-player-spec.md, and the switches named at the top of compact.asm
// and stream.asm.
//
//   formats.compactSwitches(uses, options) -> the names to define: every
//     part of the compact player the song data does not use
//     uses     formats.compactUses(data)
//     options  { game: true for the game build, events: the game build has
//              the event marker part }
//   formats.streamSwitches(use) -> the same for the stream player
//     use      { repeats: Repeat items in the stream, banked, events: Event
//              items in the stream, game }
//   formats.buildPlayer(name, options) -> a build, as a prebuilt player is:
//     name     'compact' or 'stream'
//     options  { game, switches, events, volume (the game build's optional
//              parts), origin, work (where the block and the working memory
//              start; the source's own for the program build) }
//     build    { name, game, switches, parts, defines, origin, work, size,
//              hex, labels (relative to the block in a game build, as in
//              game-bin.js; addresses in a program build), workSize, stack,
//              player (the time model: 'compact', 'compactLite' or
//              'stream'), full (the size of the same build with nothing
//              left out) }
//   formats.playerAsmText(build) -> the .asm text of a game build: plain
//     assembler, '@' where the label prefix goes (game-export.md section 4)
//
// Pure: no page. Loaded on first use, with the players.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var formats = App.formats = App.formats || {};

  // The five rarer effects the lite player leaves out (10.4).
  var LITE = ['NO_GLIDE', 'NO_LINE', 'NO_STEP', 'NO_ONOFF', 'NO_ENVSLIDE'];
  // The most stack Start, Play and Stop use in each game build, return
  // address included [M: tests/players/game-build.test.js on every test
  // song]; a trimmed build only leaves code out, and uses no more
  // [M: tests/players/trimmed.test.js].
  var STACK = { stream: [6, 6, 10, 10], compact: [14, 14, 14, 14], compactLite: [12, 12, 12, 12] };
  // The .asm text's names for the entry points (scripts/build-players.js).
  var RENAME = { game_start: 'start', game_play: 'play', game_stop: 'stop', start: 'start_routine', play: 'play_routine', stop: 'stop_routine',
    game_effect: 'effect', effect_call: 'effect_routine' };

  function has(list, n) { return list.indexOf(n) !== -1; }

  function compactSwitches(uses, options) {
    var o = options || {};
    var fx = uses.effects || [];
    var no = function (b) { return !has(fx, b); };
    var s = [];
    if (no(0xe1)) s.push('NO_GLIDE');
    if (no(0xe2)) s.push('NO_LINE');
    if (no(0xe3)) s.push('NO_STEP');
    if (no(0xe4)) s.push('NO_ONOFF');
    if (no(0xe5)) s.push('NO_ENVSLIDE');
    if (no(0xe0) && no(0xe1)) s.push('NO_SLIDE');
    if (no(0xe6)) s.push('NO_SPEED');
    if (no(0xe2) && no(0xe3)) s.push('NO_LINESTEP');
    if (no(0xe4) && no(0xe5)) s.push('NO_ONOFFENV');
    if (!fx.length) s.push('NO_FX');
    if (!uses.noise) s.push('NO_NOISE');
    if (!uses.envelope && no(0xe5)) s.push('NO_ENV');
    if (!uses.offsets) s.push('NO_OFFSETS');
    if (!uses.ornaments && no(0xe3)) s.push('NO_ORN');
    if (!uses.line4) s.push('NO_LINE4');
    if (!uses.line2 && !uses.line4) s.push('NO_LINE2');
    if (!uses.volumeSlides) s.push('NO_VOLSLIDE');
    if (!uses.channelVolumes) s.push('NO_CHVOL');
    if (!uses.spacing) s.push('NO_SPACING');
    if (!uses.noteOff) s.push('NO_NOTEOFF');
    if (!o.game && !uses.events) s.push('NO_EVSKIP');
    // An event marker later in its row (#F8, 14.1) is read by the items
    // from #E0 up, in both builds.
    var eventItems = (o.game ? !!o.events : !!uses.events) || !!uses.lateEvents;
    var xayItems = uses.soundsN || uses.ornamentsN || uses.continues || uses.shifted || uses.moves;
    if (!fx.length && !uses.noiseItems && !eventItems && !xayItems && !uses.speedPattern) s.push('NO_EITEMS');
    return s;
  }

  // The parts XAY 1.5 adds (compact-player-spec.md 15), each only for data
  // that uses it: -> the names to define.
  function compactItems(uses) {
    var s = [];
    if (uses.soundsN) s.push('ITEM_SOUNDN');
    if (uses.ornamentsN) s.push('ITEM_ORNN');
    if (uses.continues) s.push('ITEM_CONT');
    if (uses.shifted) s.push('ITEM_SHIFT');
    if (uses.speedPattern) s.push('ITEM_SPEEDPAT');
    if (uses.lanes) s.push('ITEM_LANES');
    if (uses.moves) s.push('ITEM_MOVES');
    // The noise order (section 20, version 1.10).
    if (uses.noiseOrder) s.push('NOISEORD');
    // Events on any frame (section 14.1, version 1.16): #F8 and the countdown.
    if (uses.lateEvents) s.push('ITEM_LATEEV');
    if (uses.rule) s.push('VOLRULE');
    if (uses.numbered) s.push('NUMBERED');
    if (uses.counts) s.push('COUNTS');
    return s;
  }

  // A player for the data of several songs, or for one song and the parts
  // it may be given later (compact-player-spec.md 15.11): a part is left
  // out only where every one leaves it out, an item is in where any uses
  // it, and a player that must read more than one layout (tracks numbered
  // or not, the header with offsets or counts, rows stored or by rule)
  // holds LAYOUTS, which reads the layout each song's data is marked with.
  // list: formats.compactUses of each; options as compactSwitches'.
  function compactSwitchesFor(list, options) {
    var per = list.map(function (u) { return compactSwitches(u, options); });
    var s = per[0].filter(function (n) { return per.every(function (p) { return has(p, n); }); });
    list.forEach(function (u) { compactItems(u).forEach(function (n) { if (!has(s, n)) s.push(n); }); });
    var differs = function (k) { return list.some(function (u) { return !!u[k] !== !!list[0][k]; }); };
    // A noise order marks its song's header (section 20): with songs
    // marked and not, the player tells them apart as LAYOUTS does.
    if (differs('numbered') || differs('counts') || differs('rule') || differs('noiseOrder')) s.push('LAYOUTS');
    return s;
  }
  // The "Any song" build (game-export.md section 2): every part, every item
  // and every layout, so it plays every song data of the compact form
  // (15.11 point 2); the song is apart, its address at start + 15.
  var ANY_PARTS = ['SONG_ADDR', 'ITEM_SOUNDN', 'ITEM_ORNN', 'ITEM_CONT', 'ITEM_SHIFT', 'ITEM_SPEEDPAT', 'ITEM_LANES', 'ITEM_MOVES', 'NOISEORD', 'ITEM_LATEEV', 'VOLRULE', 'NUMBERED', 'COUNTS', 'LAYOUTS'];

  function streamSwitches(use) {
    var s = [];
    if (!use.repeats) s.push('NO_REPEAT');
    if (!use.banked) s.push('NO_BANKS');
    if (!use.game && !use.events) s.push('NO_EVSKIP');
    return s;
  }

  var hexOf = function (bytes) {
    var out = '';
    for (var i = 0; i < bytes.length; i++) out += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16);
    return out;
  };

  // The compact player's working memory at any byte (compact-player-spec.md
  // 15.10.3): the layout for a working memory starting at w, the one that
  // ends lowest. The channels keep their pages: three pages one after
  // another, each channel's state (42 bytes, 6 more with a lane sound's
  // six lane positions, 10 more with moves) at the same place in its page,
  // starting at most 214 into it. The rest is placed to fit around them:
  // the register buffer in channel A's page, and nothing running over
  // the end of a page. A build that works out volume rows at Start (15.4)
  // places its 16 rows of 16 bytes in what is left, in up to four runs of
  // rows one after another (the player's Start code holds four places); a
  // row may cross a page, since it is read by a 16-bit add.
  // The switches may include VOLUME (the music volume and fade part).
  // -> { defines (each WORK plus a number; the rows' run starts ROWS_K1 to
  // ROWS_K3 as row numbers, 255 for a run not used; G_PACKED and each
  // song-wide value's place), from (the first byte used), end (one past
  // the last), size (end - w), globals (the song-wide values' bytes) }
  var CHANNEL_PLAIN = 42;
  var CHANNEL_LANES = 6;
  var CHANNEL_MOVES = 10;
  // The song-wide values in the working memory (compact.asm), in order,
  // each [name, bytes, whether a game build with these switches keeps it
  // there]. The fixed layout of the program build holds all 63 bytes; a
  // game build's layout holds only the values its player keeps in the
  // working memory: with SELFSTATE (15.6) the values held in the code go,
  // and so do the parts of a build without the song address, tracks
  // numbered, layouts or the music volume (finished is a byte of the game
  // extras, start + 9, not of the working memory).
  var notSelf = function (sw) { return !has(sw, 'SELFSTATE'); };
  var isFx = function (sw) { return has(sw, 'EFFECTS'); };
  var isPat = function (sw) { return has(sw, 'ITEM_SPEEDPAT'); };
  var isLanes = function (sw) { return has(sw, 'ITEM_LANES'); };
  var isNoiseOrd = function (sw) { return has(sw, 'NOISEORD'); };
  var isLateEv = function (sw) { return has(sw, 'ITEM_LATEEV'); };
  var GLOBAL_FIELDS = [
    ['pattab', 2], ['sndtab', 2], ['orntab', 2], ['notetab', 2], ['volrows', 2],
    ['speed', 1, notSelf], ['rowcnt', 1], ['position', 1, notSelf],
    ['basenoise', 1, notSelf], ['framenoise', 1], ['envperiod', 2], ['envslideamt', 2], ['envslidecnt', 1],
    ['envslidedly', 1, notSelf], ['envslidestep', 2, notSelf], ['shape', 1, notSelf],
    // The scratch bytes lent to the game (15.9.4) are envtotal to b1, one run.
    ['envtotal', 2, notSelf], ['mixer', 1, notSelf], ['fxstart', 2, notSelf], ['shdr', 1, notSelf],
    ['sloop', 1, notSelf], ['oloop', 1, notSelf], ['b0', 1, notSelf],
    // b1 with SELFSTATE but no reader in the code (no volume slides nor
    // offsets): written, never read, so it keeps a byte.
    ['b1', 1, function (sw) { return notSelf(sw) || (has(sw, 'NO_VOLSLIDE') && has(sw, 'NO_OFFSETS')); }],
    ['lowest', 2, notSelf], ['lastnote', 1, notSelf],
    ['fade_count', 1, function (sw) { return has(sw, 'VOLUME'); }],
    ['patterns3', 2, function (sw) { return has(sw, 'NUMBERED') && notSelf(sw); }],
    ['songbase', 2, function (sw) { return has(sw, 'SONG_ADDR') && notSelf(sw); }],
    ['posbase', 2, function (sw) { return has(sw, 'SONG_ADDR'); }],
    ['hdr', 16, function (sw) { return has(sw, 'SONG_ADDR'); }],
    ['layoutnow', 1, function (sw) { return has(sw, 'SONG_ADDR') && has(sw, 'LAYOUTS'); }],
    // Sound effects (section 16): what Start reads from the song, the
    // frame count and the effect playing.
    ['eff_bank', 2, isFx], ['eff_flags', 1, isFx], ['eff_lists', 2, isFx], ['eff_frames', 2, isFx], ['eff_loop', 2, isFx],
    ['eff_tick', 1, isFx], ['eff_init', 1, isFx], ['eff_base', 2, isFx], ['eff_ptr', 2, isFx], ['eff_left', 1, isFx],
    ['eff_tone', 2, isFx], ['eff_hiss', 1, isFx], ['eff_save', 3, isFx], ['eff_regt', 1, isFx], ['eff_both', 1, isFx],
    // The speed pattern (section 17).
    ['spat_n', 1, isPat], ['spat_left', 1, isPat], ['spat_next', 2, isPat], ['spat_base', 2, isPat],
    // Lane sounds (section 18): the lanes present, the lane's first byte,
    // the line the lanes make (volume and slide, then the switches, side by
    // side), the keep marks, the offsets, the shape, the offset the line
    // moves the noise or buzz by, and the shape last written.
    ['lmask', 1, isLanes], ['lhdr', 1, isLanes], ['lvol', 1, isLanes], ['lsw', 1, isLanes], ['lpkeep', 1, isLanes],
    ['lnkeep', 1, isLanes], ['lbkeep', 1, isLanes], ['lnoise', 1, isLanes], ['lbuzz', 1, isLanes], ['lshape', 1, isLanes],
    ['lpitch', 2, isLanes], ['lanoff', 1, isLanes], ['lastshape', 1, isLanes],
    // The noise order (section 20): the highest rank that set the noise
    // this frame, then each channel's rank.
    ['noiserank', 1, isNoiseOrd], ['nranks', 3, isNoiseOrd],
    // Events on any frame (14.1.3): the wait, then the value, side by side.
    ['evwait', 1, isLateEv], ['evvalue', 1, isLateEv]
  ];
  // -> { size, at: { name: offset from the first } } of a game build's values.
  function globalsOf(sw) {
    var at = {};
    var n = 0;
    GLOBAL_FIELDS.forEach(function (f) {
      if (f[2] && !f[2](sw)) return;
      at[f[0]] = n;
      n += f[1];
    });
    return { size: n, at: at };
  }
  var ROW = 16;
  var RUNS = 4;
  function compactLayout(switches, w) {
    var sw = switches || [];
    var rule = has(sw, 'VOLRULE');
    var globals = globalsOf(sw);
    var CHANNEL = CHANNEL_PLAIN + (has(sw, 'ITEM_LANES') ? CHANNEL_LANES : 0) + (has(sw, 'ITEM_MOVES') ? CHANNEL_MOVES : 0);
    var at = function (parts) {
      var d = {};
      Object.keys(parts).forEach(function (k) { d[k] = 'WORK+' + (parts[k] - w); });
      return d;
    };
    var blocks = [['W_REGS', 13, 'pageA'], ['W_SNDS', 64, null], ['W_GLOB', globals.size, null]];
    if (rule || !has(sw, 'NO_CHVOL')) blocks.push(['W_ROWT', 32, null]);
    if (!has(sw, 'NO_ORN')) blocks.push(['W_ORNS', 30, null]);
    var best = null;
    for (var B = w; B < w + 256; B++) {
      if ((B & 0xff) > 256 - CHANNEL) continue;
      var free = [[w, B], [B + CHANNEL, B + 256], [B + 256 + CHANNEL, B + 512], [B + 512 + CHANNEL, 0x20000]];
      var parts = { W_CH: B };
      var end = B + 512 + CHANNEL;
      var ok = blocks.every(function (bk) {
        var spot = fit(free, bk[1], bk[2], B >> 8);
        if (spot === null) return false;
        parts[bk[0]] = spot;
        if (spot + bk[1] > end) end = spot + bk[1];
        return true;
      });
      if (!ok) continue;
      var runs = null;
      if (rule) {
        runs = rowRuns(free);
        var last = runs[runs.length - 1];
        if (last.at + ROW * last.rows > end) end = last.at + ROW * last.rows;
      }
      if (!best || end < best.end) best = { parts: parts, end: end, runs: runs };
    }
    var from = best.end;
    Object.keys(best.parts).forEach(function (k) { if (best.parts[k] < from) from = best.parts[k]; });
    if (best.runs && best.runs[0].at < from) from = best.runs[0].at;
    // Builds without ornaments or volume rows: their tables named where
    // the globals are, never read.
    if (best.parts.W_ORNS === undefined) best.parts.W_ORNS = best.parts.W_GLOB;
    if (best.parts.W_ROWT === undefined) best.parts.W_ROWT = best.parts.W_GLOB;
    var ks = {};
    if (best.runs) {
      var row = 0;
      for (var r = 0; r < RUNS; r++) {
        var run = best.runs[r];
        best.parts['W_RUN' + r] = run ? run.at : best.runs[0].at;
        if (r) ks['ROWS_K' + r] = run ? row : 255;
        if (run) row += run.rows;
      }
    }
    best.parts.W_END = best.end;
    // Each value the build keeps, at its place in the globals (G_PACKED:
    // compact.asm takes these instead of its fixed offsets).
    Object.keys(globals.at).forEach(function (k) { best.parts[k] = best.parts.W_GLOB + globals.at[k]; });
    var defines = at(best.parts);
    defines.G_PACKED = true;
    Object.keys(ks).forEach(function (k) { defines[k] = ks[k]; });
    return { defines: defines, from: from, end: best.end, size: best.end - w, globals: globals.size };
  }
  // Rows by rule: the 16 rows in the free ranges, lowest first, as many
  // whole rows as each range holds, the last run where all that are left
  // fit. -> [{ at, rows }], at most RUNS, sorted by address.
  function rowRuns(free) {
    var ranges = free.slice().sort(function (a, b) { return a[0] - b[0]; });
    var left = 16;
    var runs = [];
    for (var i = 0; i < ranges.length && left; i++) {
      var n = Math.floor((ranges[i][1] - ranges[i][0]) / ROW);
      if (!n) continue;
      if (runs.length === RUNS - 1 && n < left) continue;
      var take = Math.min(n, left);
      runs.push({ at: ranges[i][0], rows: take });
      left -= take;
    }
    return runs;
  }
  // The lowest place in the free ranges for n bytes not running over the
  // end of a page, in the page given ('pageA') where asked; the range used
  // is taken out of the free list.
  function fit(free, n, rule, page) {
    for (var i = 0; i < free.length; i++) {
      var a = free[i][0];
      var b = free[i][1];
      for (var s = a; s + n <= b; s++) {
        if ((s >> 8) !== ((s + n - 1) >> 8)) continue;
        if (rule === 'pageA' && s >> 8 !== page) { if (s >> 8 > page) break; continue; }
        free.splice(i, 1, [a, s], [s + n, b]);
        return s;
      }
    }
    return null;
  }

  // The build's names and values for the assembler.
  function definesOf(name, o) {
    var d = {};
    if (o.game) d.GAME = true;
    if (o.game && o.events) d.EVENTS = true;
    if (o.game && o.volume) d.VOLUME = true;
    if (o.game && o.effects) d.EFFECTS = true;
    (o.switches || []).forEach(function (n) { d[n] = true; });
    if (o.origin !== undefined && o.origin !== null) d.ORIGIN = o.origin;
    if (o.work !== undefined && o.work !== null) d.WORK = o.work;
    if (o.layout) Object.keys(o.layout).forEach(function (k) { d[k] = o.layout[k]; });
    return d;
  }

  function assembleOne(name, o) {
    var src = App.players && App.players.sources && App.players.sources[name];
    if (!src) throw new Error('the player source is not loaded: ' + name);
    return formats.z80asm.assemble(src, { defines: definesOf(name, o) });
  }

  function buildPlayer(name, options) {
    var o = options || {};
    if (name !== 'compact' && name !== 'stream') throw new Error('no such player: ' + name);
    var game = !!o.game;
    var switches = (o.switches || []).slice();
    // A player holding more than one layout reads the header through the
    // song address's copy (compact.asm): it has the song address too.
    if (name === 'compact' && has(switches, 'LAYOUTS') && !has(switches, 'SONG_ADDR')) switches.push('SONG_ADDR');
    // So does one with the noise order (section 20): its Start finds the
    // order's byte as it reads the header.
    if (name === 'compact' && has(switches, 'NOISEORD') && !has(switches, 'SONG_ADDR')) switches.push('SONG_ADDR');
    // Sound effects (section 16), game build only: the song address too.
    var effects = !!o.effects && !!o.game && name === 'compact';
    if (effects && !has(switches, 'SONG_ADDR')) switches.push('SONG_ADDR');
    // The countdown of events on any frame holds the #E8 code too (14.1.3).
    var events = !!o.events || (game && name === 'compact' && has(switches, 'ITEM_LATEEV'));
    // A game build is placed where it is asked for. The compact player's
    // working memory is a multiple of 256 (its channels are reached by
    // their page); the stream player's is at any byte, reached by whole
    // 16-bit addresses only (compact-player-spec.md 15.10.3).
    var origin = game ? (o.origin === undefined ? 32768 : o.origin) : o.origin;
    var work = game ? (o.work === undefined || o.work === null ? 0xc000 : o.work) : o.work;
    // The compact game build's working memory at any byte: its layout is
    // worked out for the address (15.10.3).
    var layoutParts = switches.concat(o.volume ? ['VOLUME'] : [], effects ? ['EFFECTS'] : []);
    var layout = game && name === 'compact' ? compactLayout(layoutParts, work) : null;
    var made = assembleOne(name, { game: game, events: events, volume: o.volume, effects: effects, switches: switches, origin: origin, work: work,
      layout: layout ? layout.defines : null });
    var L = made.labels;
    var start = game ? L.game_start : L.program;
    var size = L.song - start;
    var bytes = made.bytes.subarray(0, size);
    var labels = {};
    if (game) {
      ['start', 'play', 'stop', 'finished', 'event', 'song'].forEach(function (k) { labels[k] = (k === 'start' ? L.game_start : L[k]) - start; });
      labels.start = 0;
      labels.play = 3;
      labels.stop = 6;
      labels.eventCount = L.event_count - start;
      labels.volumeTarget = L.volume_target - start;
      labels.fadeSpeed = L.fade_speed - start;
      labels.volumeNow = L.volume_now - start;
      // The song address (15.10.2) and a set's song number (15.9.3), where the build has them.
      if (L.song_address !== undefined) labels.songAddress = L.song_address - start;
      if (L.song_number !== undefined) labels.songNumber = L.song_number - start;
      // Sound effects (16.2): the Effect entry and its two bytes.
      if (L.game_effect !== undefined) {
        labels.effect = L.game_effect - start;
        labels.effectNow = L.effect_now - start;
        labels.effectChannel = L.effect_channel - start;
      }
      // The scratch bytes lent to the game (15.9.4): addresses, in the working memory.
      if (L.scratch !== undefined) { labels.scratch = L.scratch; labels.scratchSize = L.scratch_size; }
    } else {
      ['program', 'start', 'play', 'stop', 'finished', 'song', 'work_area', 'song_address'].forEach(function (k) { if (L[k] !== undefined) labels[k] = L[k]; });
    }
    var lite = name === 'compact' && LITE.every(function (n) { return has(switches, n); });
    var player = name === 'stream' ? 'stream' : lite ? 'compactLite' : 'compact';
    var parts = [];
    if (game && events) parts.push('EVENTS');
    if (game && o.volume) parts.push('VOLUME');
    if (effects) parts.push('EFFECTS');
    var variant = (events ? 1 : 0) + (o.volume ? 2 : 0);
    var workSize = name === 'compact' ? L.work_size : (game ? L.work_end - work : 0);
    var full = switches.length ? null : size;
    return {
      name: name, game: game, switches: switches, parts: parts, origin: start, work: game ? work : (L.work_area !== undefined ? L.work_area : null),
      size: size, hex: hexOf(bytes), bytes: Uint8Array.from(bytes), labels: labels, workSize: workSize,
      stack: game ? STACK[player][variant] : null, player: player, full: full, layout: layout ? layout.defines : null
    };
  }

  // The compact form of a song with the XAY 1.5 items that make it smaller
  // (compact-player-spec.md 15, EXP-008: every saving counts), and its
  // player made for it. Each item is tried on its own and kept where the
  // player and the data together come out smaller; the kept ones are then
  // tried together, and the smallest of all is kept (never larger than the
  // plain 1.4 form). options { target, game, events, volume, origin, work }.
  // -> { ok, built (buildCompact's result), player (buildPlayer's), size,
  // items (the items used) } or buildCompact's refusal.
  var ITEMS = [['rule', { rule: true }], ['endings', { endings: true }], ['shifted', { shifted: true }],
    ['numbered', { form: { numbered: true } }], ['counts', { form: { counts: true } }]];
  // options also: songApart (the song kept apart from the player: SONG_ADDR,
  // 15.10.2), noLayouts (no layout item, for song data exported on its own,
  // which any player made for this version can read), loopRegs: false to
  // leave the register writes unrolled, selfState: false to keep all the
  // player's state in its working memory. Each result has size (player and
  // data, the file) and memory (with the working memory too); EXP-008:
  // the smallest memory first, then the smallest file.
  // store (optional): the song's kept builds (keptData below), so a try
  // that changes only the player reuses the data already built.
  // In steps (compactWithSteps, searchCompactSteps, bestCompactSteps,
  // exportXaySteps: generators, as the PT3 export's are): the page is given
  // back between the pieces of a build and after each try; the plain
  // functions run them straight through. o.played { song, result }: the
  // song as the sequencer plays it, where the caller has just played it:
  // handed to the build, so the song is played once for the whole search.
  function* compactWithSteps(song, o, opts, extra, store) {
    // Sound effects (section 16, game build): the bank and the lists go
    // with the song data, and the player holds the Effect entry.
    var effects = o.game && o.effects ? o.effects : null;
    var dataKey = store ? JSON.stringify([o.target, !!o.lineStarts, effects ? effectsKey(effects) : null, opts]) : null;
    var built = store && Object.prototype.hasOwnProperty.call(store.builds, dataKey) ? store.builds[dataKey] : null;
    if (!built) {
      // The song's first stage (fitted, its tempo written, played) is kept
      // beside its builds: every build of the search starts from it.
      built = yield* formats.buildCompactSteps(song, Object.assign({ target: o.target, lineStarts: !!o.lineStarts, effects: effects, played: o.played }, opts), store ? store.stages : null);
      if (store) store.builds[dataKey] = built;
      yield;
    }
    if (!built.ok) return built;
    var uses = formats.compactUses(built.data, built.report.form);
    var events = o.game ? (o.events !== undefined ? !!o.events : uses.events || uses.lateEvents) : false;
    var switches = compactSwitches(uses, { game: !!o.game, events: events }).concat(compactItems(uses), extra || []);
    if (effects && effects.lists) switches.push(effects.lists.bits ? 'EFF_BITS' : 'EFF_RUNS');
    if (o.songApart || effects) switches.push('SONG_ADDR');
    var player = buildPlayer('compact', { game: !!o.game, events: events, volume: !!o.volume, effects: !!effects, switches: switches, origin: o.origin, work: o.work });
    // The layout the player reads, for the app's model of it.
    player.form = built.report.form;
    var size = player.size + built.data.length;
    return { ok: true, built: built, player: player, size: size, memory: size + player.workSize, opts: opts };
  }
  function merge(list) {
    var out = {};
    list.forEach(function (x) {
      Object.keys(x).forEach(function (k) {
        if (k === 'form') { out.form = out.form || {}; Object.keys(x.form).forEach(function (f) { out.form[f] = x.form[f]; }); } else out[k] = x[k];
      });
    });
    return out;
  }
  // The combination search (15.7): every item that could help the song,
  // and every item that interacts with one that does, is tried in every
  // combination, each with the register writes unrolled and in a loop (the
  // loop only within the time limit); the smallest is kept by EXP-008's
  // order, memory while playing first, then the file (options.fileFirst:
  // the file first; options.fileOf(result): the file's size, such as the
  // packed .tap's, else player and data). Which items interact: the header
  // without offsets with tracks numbered (the header holds the track count).
  // Reading: shared endings and shifted copies keep every track (a track
  // that continues or is a copy still has its number), so in this version
  // they do not change what tracks numbered saves; tracks numbered is tried
  // where it pays alone. tests/players/search.test.js checks every
  // combination of all five items on eight songs.
  // result.search: { tried, items (the candidates) }.
  // A song's result is kept for the next export of the same song with the
  // same options (the last 8), since each search builds the song many times.
  var INTERACTS = { numbered: [], counts: ['numbered'] };
  var kept = [];
  function effectsKey(e) {
    return [Array.from(e.bank).join(','), e.channel, e.lists ? [Array.from(e.lists.bytes).join(','), e.lists.bits, e.lists.frames, e.lists.loop] : null];
  }
  // The song data does not depend on the player's address, its working
  // memory or its own switches, so each build is kept by the song (as
  // text), its target, the effects and the items asked for, and shared by
  // every try and every later search of the same song (the last 8 songs).
  // A kept build is read only: nothing changes its data or its report.
  var keptData = [];
  var KEEP_SONGS = 8;
  function dataFor(songText) {
    for (var i = 0; i < keptData.length; i++) {
      if (keptData[i].song === songText) {
        var found = keptData[i];
        if (i > 0) { keptData.splice(i, 1); keptData.unshift(found); }
        return found;
      }
    }
    var store = { song: songText, builds: {}, stages: {} };
    keptData.unshift(store);
    if (keptData.length > KEEP_SONGS) keptData.pop();
    return store;
  }
  // For measuring and tests: start again with nothing kept.
  function forgetCompactData() {
    keptData.length = 0;
    kept.length = 0;
    if (formats.forgetCompactFits) formats.forgetCompactFits();
  }
  function bestCompact(song, options) { return App.core.runSteps(bestCompactSteps(song, options)); }
  function* bestCompactSteps(song, options) {
    var o = options || {};
    var songText = JSON.stringify(song);
    var key = JSON.stringify([songText, o.target, !!o.game, o.events, !!o.volume, o.origin, o.work, !!o.songApart, !!o.noLayouts, o.loopRegs, o.selfState, !!o.fileFirst, !!o.fileOf, !!o.lineStarts, o.bars === false, o.effects ? effectsKey(o.effects) : null]);
    for (var k = 0; k < kept.length; k++) if (kept[k].key === key) return kept[k].result;
    var result = yield* searchCompactSteps(song, o, dataFor(songText));
    kept.unshift({ key: key, result: result });
    if (kept.length > 8) kept.pop();
    return result;
  }
  function* searchCompactSteps(song, o, store) {
    var plain = yield* compactWithSteps(song, o, {}, null, store);
    if (!plain.ok) return plain;
    var items = o.noLayouts ? ITEMS.filter(function (it) { return it[0] === 'endings' || it[0] === 'shifted'; }) : ITEMS.slice();
    // Bar sharing (EXP-008, D0k, 2 December 2026): plain song data, so
    // also for data exported on its own. Of its two ways (cut at every bar
    // line, or only beside bars played elsewhere) the one that comes out
    // smaller alone is the item the combinations try.
    var barWays = [];
    if (o.bars !== false) {
      for (var w = 0; w < 2; w++) {
        var bw = yield* compactWithSteps(song, o, { bars: ['repeats', 'all'][w] }, null, store);
        if (bw.ok && bw.built.report.bars) barWays.push(bw);
      }
    }
    if (barWays.length) {
      var barBest = barWays.reduce(function (a, b) { return (b.memory < a.memory || (b.memory === a.memory && b.size < a.size)) ? b : a; });
      items.push(['bars', { bars: barBest.built.report.bars }]);
    }
    var limit = LOOP_LIMIT * App.core.machines.machine(o.target || song.target.machine).frameT;
    var fileOf = function (r) { if (r.file === undefined) r.file = o.fileOf ? o.fileOf(r) : r.size; return r.file; };
    var better = function (x, y) {
      var a1 = o.fileFirst ? fileOf(x) : x.memory;
      var b1 = o.fileFirst ? fileOf(y) : y.memory;
      if (a1 !== b1) return a1 < b1;
      return (o.fileFirst ? x.memory : fileOf(x)) < (o.fileFirst ? y.memory : fileOf(y));
    };
    // The items that could help: each alone, kept where it changes the data.
    var alone = {};
    var cand = [];
    for (var n = 0; n < items.length; n++) {
      var it = items[n];
      var ra = yield* compactWithSteps(song, o, it[1], null, store);
      if (!ra.ok) continue;
      alone[it[0]] = ra;
      var used = it[0] === 'bars' ? !!ra.built.report.bars : it[0] === 'rule' ? ra.built.report.rule : it[0] === 'numbered' ? ra.built.report.form.numbered
        : it[0] === 'counts' ? ra.built.report.form.counts : (ra.built.report.shared[it[0] === 'endings' ? 'continued' : 'shifted'] > 0);
      if (used && (better(ra, plain) || it[0] === 'numbered' || it[0] === 'counts')) cand.push(it[0]);
    }
    // An interacting item is tried only beside one it interacts with.
    cand = cand.filter(function (n) {
      if (!INTERACTS[n]) return better(alone[n], plain);
      return better(alone[n], plain) || INTERACTS[n].some(function (m) { return cand.indexOf(m) !== -1 && better(alone[m], plain); });
    });
    var tried = 0;
    var best = plain;
    var loopOk = o.loopRegs !== false && !!formats.gameFrameTimes;
    for (var mask = 0; mask < (1 << cand.length); mask++) {
      var picked = cand.filter(function (n, i) { return mask & (1 << i); });
      var opts = merge(items.filter(function (it) { return picked.indexOf(it[0]) !== -1; }).map(function (it) { return it[1]; }));
      var r = mask === 0 ? plain : yield* compactWithSteps(song, o, opts, null, store);
      tried++;
      yield;
      if (!r.ok) continue;
      if (better(r, best)) best = r;
      if (loopOk) {
        var looped = yield* compactWithSteps(song, o, opts, ['LOOPREGS'], store);
        tried++;
        yield;
        if (looped.ok && better(looped, best) && (yield* slowestOfSteps(looped, o)) <= limit) best = looped;
      }
    }
    // Player state held in its own code (15.6): never larger and never
    // slower, it interacts with nothing the search chooses, so it is tried
    // on the combination kept, with the register writes as they are there
    // and, where they are unrolled, in a loop too (the time it saves may let
    // the loop in). It is kept only where the export comes out smaller.
    if (o.selfState !== false) {
      var looping = best.player.switches.indexOf('LOOPREGS') !== -1;
      var tries = [looping ? ['LOOPREGS', 'SELFSTATE'] : ['SELFSTATE']];
      if (!looping && loopOk) tries.push(['LOOPREGS', 'SELFSTATE']);
      var kept0 = best;
      for (var x = 0; x < tries.length; x++) {
        var ex = tries[x];
        var rs = yield* compactWithSteps(song, o, kept0.opts, ex, store);
        tried++;
        yield;
        if (rs.ok && better(rs, best) && (ex.indexOf('LOOPREGS') === -1 || (yield* slowestOfSteps(rs, o)) <= limit)) best = rs;
      }
    }
    best.items = items.filter(function (it) {
      var op = best.opts;
      return it[0] === 'bars' ? !!op.bars && !!best.built.report.bars : it[0] === 'numbered' ? best.built.report.form.numbered : it[0] === 'counts' ? best.built.report.form.counts
        : it[0] === 'rule' ? best.built.report.rule : !!op[it[0]] && best.built.report.shared[it[0] === 'endings' ? 'continued' : 'shifted'] > 0;
    }).map(function (it) { return it[0]; });
    if (best.player.switches.indexOf('LOOPREGS') !== -1) best.items.push('loopRegs');
    if (best.player.switches.indexOf('SELFSTATE') !== -1) best.items.push('selfState');
    best.slowestT = yield* slowestOfSteps(best, o);
    best.search = { tried: tried, items: cand };
    return best;
  }
  // The game-safe limit: 15% of a frame (NFR-005).
  var LOOP_LIMIT = 0.15;
  // The slowest frame by the time model, over the song played twice through,
  // with its margin (frame-time.js).
  function* slowestOfSteps(r, o) {
    if (!formats.gameFrameTimes) return 0;
    var b = Object.assign({}, r.player, { parts: r.player.parts.slice() });
    if (o.game === false || !o.game) b.parts = b.parts.filter(function (x) { return x !== 'VOLUME'; });
    var times = yield* formats.gameFrameTimesSteps(b, r.built.data, r.built.frames.length * 2);
    yield;
    var worst = 0;
    for (var i = 0; i < times.length; i++) if (times[i] > worst) worst = times[i];
    return worst + formats.GAME_MARGIN;
  }

  // The .xay file (compact-player-spec.md 15.1): 'X', 'A', 'Y', the version
  // (#15 for 1.5), one layout byte (bit 0 tracks numbered, bit 1 the
  // header without offsets, bit 2 a song set), then the song data exactly
  // as the player reads it, with the items that make it smallest.
  // exportXay(song, { target, bars }) -> { ok, bytes, notes, built } or a
  // refusal (bars: false, no bar sharing, for measuring);
  // readXay(bytes) -> { ok, version, layout: { numbered, counts, set }, data }.
  var XAY_MARK = [0x58, 0x41, 0x59];
  function exportXay(song, options) { return App.core.runSteps(exportXaySteps(song, options)); }
  function* exportXaySteps(song, options) {
    var o = options || {};
    var best = yield* bestCompactSteps(song, { target: o.target || song.target.machine, bars: o.bars });
    if (!best.ok) return { ok: false, id: 'export.reason.' + best.reasonId, values: best.reasonValues, error: best.reason };
    // Sounds started at a line (compact-player-spec.md 15.5's ruling for
    // .xay: every saving counts): kept where the memory while playing (the
    // data, with the player made for it and its working memory) comes out
    // smaller, or the same with a smaller file (EXP-008).
    var lined = o.lineStarts === false ? null : yield* bestCompactSteps(song, { target: o.target || song.target.machine, lineStarts: true, bars: o.bars });
    var lineStarts = 0;
    if (lined && lined.ok && lined.built.report.lineStarts &&
      (lined.memory < best.memory || (lined.memory === best.memory && lined.built.data.length < best.built.data.length))) {
      lineStarts = lined.built.report.lineStarts;
      best = lined;
    }
    var data = best.built.data;
    var bytes = new Uint8Array(5 + data.length);
    bytes.set(XAY_MARK, 0);
    // XAY 1.8 (sections 18 and 19): data holding a lane sound or a move is
    // marked #18, so a reader of 1.5 to 1.7 refuses it; data naming a noise
    // order (1.10, section 20) #1A, so a reader of 1.8 refuses that; every
    // other song stays #15.
    // Events on any frame (14.1, version 1.16): data holding #F8 is marked
    // #1B, the version byte read from release 1 on as one plain number
    // (14.1.10 point 7), so a reader of #1A refuses it.
    var late = formats.compactUses(data).lateEvents;
    bytes[3] = late ? 0x1b : best.built.report.noiseOrder ? 0x1a : best.built.report.lanes || best.built.report.moves ? 0x18 : 0x15;
    bytes[4] = best.built.report.layoutByte;
    bytes.set(data, 5);
    var notes = lineStarts ? [{ id: 'line-starts', values: { n: lineStarts } }] : [];
    // True tempo (EDT-020): one line with the bytes it costs, when it costs any.
    var tempoCost = best.built.report.tempoCost;
    if (tempoCost > 0) notes.push({ id: 'tempo-cost', values: { n: tempoCost } });
    // Two channels with a buzz move at once: the last of A, B and C wins (19.3).
    if (best.built.report.buzzMovesShared > 0) notes.push({ id: 'buzz-moves-shared', values: { n: best.built.report.buzzMovesShared } });
    return { ok: true, bytes: bytes, built: best.built, items: best.items, notes: notes, lineStarts: lineStarts, memory: best.memory };
  }
  function readXay(bytes) {
    var b = bytes;
    if (!b || b.length < 5 || b[0] !== 0x58 || b[1] !== 0x41 || b[2] !== 0x59) return { ok: false, error: 'not an .xay file' };
    if (b[3] !== 0x15 && b[3] !== 0x18 && b[3] !== 0x1a && b[3] !== 0x1b) return { ok: false, error: 'an .xay version this app does not read' };
    if (b[4] & 0xf8) return { ok: false, error: 'an .xay layout this app does not read' };
    return { ok: true, version: b[3], layout: { numbered: !!(b[4] & 1), counts: !!(b[4] & 2), set: !!(b[4] & 4) }, data: b.subarray(5) };
  }

  function playerAsmText(build) {
    if (!build.game) throw new Error('the .asm text is of a game build');
    var d = { GAME: true };
    build.parts.forEach(function (p) { d[p] = true; });
    build.switches.forEach(function (n) { d[n] = true; });
    if (build.layout) Object.keys(build.layout).forEach(function (k) { d[k] = build.layout[k]; });
    // A layout worked out for one address holds at any address with the
    // same low byte: the text is written for that low byte.
    return formats.z80asm.portable(App.players.sources[build.name], { defines: d, rename: RENAME, workLow: build.work & 0xff }).join('\n');
  }

  formats.PLAYER_LITE = LITE;
  formats.compactSwitches = compactSwitches;
  formats.compactLayout = compactLayout;
  formats.compactItems = compactItems;
  formats.compactSwitchesFor = compactSwitchesFor;
  formats.COMPACT_ANY_PARTS = ANY_PARTS;
  formats.bestCompact = bestCompact;
  formats.bestCompactSteps = bestCompactSteps;
  formats.exportXaySteps = exportXaySteps;
  formats.forgetCompactData = forgetCompactData;
  formats.exportXay = exportXay;
  formats.readXay = readXay;
  formats.streamSwitches = streamSwitches;
  formats.buildPlayer = buildPlayer;
  formats.playerAsmText = playerAsmText;
})();
