// SPDX-License-Identifier: GPL-3.0-or-later
// What a hover card says (UIX-016..020, docs/17-hover-help.md sections 2, 3
// and 5), worked out without a page: the entry for a help id, the real
// units of its current value, the machine note and the glossary terms.
// The words are the design's (registry-data.js, glossary-data.js); the
// sentences of the units are help text A.1 (strings-help-en.js).
//
// A control says what its value is with a spec such as "frames:4",
// "speed:6", "tempo:125", "rate:50", "tone:4031", "volume:14", "noise:6",
// "size:6349" or "clock:1.7734". The card turns it into the sentence.
//
// Pure: no page, no sound.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};
  var help = ui.help = ui.help || {};

  // Items the help text has no row for yet: a stand-in each, reported as
  // placeholder.help.<id> by placeholderIds(). The design side supplies the
  // real row (the test of the help coverage fails on any item missing from
  // both). Their title is the item's own wording where the string table
  // has it, otherwise its label on screen.
  var STAND_INS = {};
  [
    'common.close', 'sound.preset.hat', 'sound.preset.tom', 'sound.preset.clap', 'menu.button', 'menu.pro-only', 'export.asm.address', 'export.asm.binary', 'export.asm.player', 'export.asm.player-for', 'export.asm.prefix',
    'export.asm.song-address', 'export.asm.what', 'export.asm.work', 'export.bank', 'export.bank.stub', 'export.fmt.xay',
    'export.wav.bits', 'export.wav.loop', 'export.wav.times', 'export.wav.fade', 'fixes.another-sound', 'import.report.title', 'pt3.export.not-fit', 'pt3.export.tile-off', 'lane.way.counterInGaps', 'save.leave-unkept',
    'settings.section.about', 'settings.hover-wait', 'settings.text-size', 'settings.section.help', 'settings.hover-mode', 'settings.hover-pause', 'settings.hover-card', 'settings.hover-size', 'simple.margin-notes', 'fx.7', 'fx.8', 'fx.C', 'fx.D',
    'share.stems', 'export.fmt.stems', 'export.stems.by', 'settings.section.files', 'settings.section.keys', 'settings.section.look', 'settings.section.saving',
    'settings.section.sound', 'sound.view.advanced', 'sound.view.draw', 'sound.view.simple', 'settings.title', 'sounds.copy.keep', 'sounds.copy.ours', 'sounds.copy.recording', 'sounds.copy.step1', 'sounds.copy.step2', 'sounds.copy.take', 'start.bring.choose', 'tempo.flag', 'tempo.remove', 'tempo.scope',
    'check.tab-reach', 'arp.capture', 'arp.chord.major', 'arp.chord.minor', 'arp.chord.minor7', 'arp.chord.major7', 'arp.chord.sus4', 'arp.chord.power', 'arp.chord.octave', 'arp.chord.diminished',
    'convert.report.in', 'convert.report.changed', 'convert.report.left-out', 'convert.chip.hear', 'convert.chip.clock',
    'convert.chip.changes', 'convert.chip.switch',
    'mysounds.choose', 'mysounds.save.chosen', 'mysounds.example.use', 'mysounds.more', 'settings.my-sounds-store',
    'backing.line', 'backing.change', 'backing.channel', 'backing.fill', 'backing.done', 'backing.open-label', 'backing.report.see', 'backing.report.undo', 'backing.pick.title', 'backing.pick.every', 'backing.pick.play', 'backing.pick.cancel', 'backing.pick.use',
    'chips.pick', 'chips.show',
    'phone.fits', 'phone.flip', 'phone.back', 'phone.edge', 'phone.item', 'phone.quick', 'phone.versions.keep', 'share.link', 'link.open', 'settings.game', 'phone.menu',
    'loop.menu', 'loop.ends-after', 'loop.song-loops', 'export.wav.length',
    'timebar', 'time.setting',
    'grid.column.head', 'grid.column.add', 'grid.column.remove', 'grid.column.mute', 'grid.column.solo',
    'inspector.cut.title', 'inspector.cut.hear', 'inspector.cut.hear-alone',
    'layout.timeline', 'layout.classic', 'layout.standard', 'order.chip', 'order.heard', 'spread', 'inspector.room.title',
    'save.tile.project', 'share.keep',
    'view.zoom-in', 'view.zoom-out', 'play.choice',
    'imported.drums-inside', 'imported.show-part', 'imported.take-off',
    'export.fmt.tzx', 'channel.part',
    'songs.screen', 'songs.back', 'songs.add', 'songs.copy', 'songs.item', 'songs.play', 'songs.open', 'songs.more', 'songs.shared', 'songs.set',
    'sfx.list', 'sfx.add', 'sfx.kinds', 'sfx.kind.jump', 'sfx.kind.coin', 'sfx.kind.shot', 'sfx.kind.explosion', 'sfx.kind.powerup', 'sfx.kind.hit', 'sfx.draw', 'sfx.type', 'sfx.hear', 'sfx.hear-on', 'sfx.lane.loudness', 'sfx.lane.pitch', 'sfx.lane.hiss', 'sfx.randomise', 'sfx.mutate', 'sfx.shape.note', 'sfx.shape.hiss-on', 'sfx.shape.length', 'sfx.shape.start', 'sfx.shape.slide', 'sfx.shape.wobble', 'sfx.shape.rise', 'sfx.shape.hiss', 'sfx.shape.loud', 'sfx.room-title', 'sfx.room-title-pro', 'sfx.room-bytes', 'sfx.room.changes', 'sfx.room.free-key',
    'fresh.save', 'fresh.confirm',
    'keys.box', 'keys.try', 'keys.write', 'keys.record', 'status.keys', 'keys.plays-only', 'keyboard.key'
  ].forEach(function (id) { STAND_INS[id] = { title: '' }; });
  // Stand-in cards with the words of an approved board (string ids, listed in the job's report) until the help text
  // gives the ids their rows. rows: [name id, words id], each drawn "name: words"; note: the line under them.
  // The Keys box (UIX-042, board desktop-194): one card for the box and each of its choices.
  var STAND_IN_CARDS = {
    keys: {
      title: 'keys.card.title',
      rows: [['keys.try', 'keys.card.try'], ['keys.write', 'keys.card.write'], ['keys.record', 'keys.card.record']],
      note: 'keys.card.devices'
    }
  };
  ['keys.box', 'keys.try', 'keys.write', 'keys.record'].forEach(function (id) { STAND_INS[id].card = 'keys'; });

  function appName() { return App.identity ? App.identity.name : '{app}'; }

  // ---- entries

  // The words for an id: the design's row; else a title and a "-help" or ".help"
  // sentence the string table already holds for it; else a stand-in, which
  // is "listed" when it is in STAND_INS (reported to the design side).
  function entry(id) {
    var row = Object.prototype.hasOwnProperty.call(help.ENTRIES, id) ? help.ENTRIES[id] : null;
    if (row) return { id: id, title: row.title, what: row.what, units: row.units, terms: row.terms, placeholder: false, listed: true };
    var helpId = ui.hasString(id + '-help') ? id + '-help' : (ui.hasString(id + '.help') ? id + '.help' : '');
    if (helpId) {
      // An item whose words are only a help sentence (no label of its own)
      // has a card with no title.
      return { id: id, title: ui.hasString(id) ? ui.t(id) : '', what: ui.t(helpId), units: '', terms: [], placeholder: false, listed: true };
    }
    var own = Object.prototype.hasOwnProperty.call(STAND_INS, id) ? STAND_INS[id] : null;
    // A stand-in card drawn on an approved board: the board's words, still listed until the help text has its rows.
    var drawn = own && own.card ? STAND_IN_CARDS[own.card] : null;
    if (drawn) {
      return {
        id: id, title: ui.t(drawn.title), what: '', units: '', terms: [], placeholder: true, listed: true,
        rows: drawn.rows.map(function (r) { return { name: ui.t(r[0]), text: ui.t(r[1]) }; }), note: drawn.note ? ui.t(drawn.note) : ''
      };
    }
    return {
      id: id, title: own && own.title ? own.title : (ui.hasString(id) ? ui.t(id) : ''), what: ui.t('help.what'), units: '',
      terms: own && own.terms ? own.terms : [], placeholder: true, listed: own !== null
    };
  }

  function placeholderIds() {
    return Object.keys(STAND_INS).map(function (id) { return 'placeholder.help.' + id; });
  }

  // ---- real units

  function machineName(machine) { return machine === 'pentagon' ? 'pentagon' : '128k'; }
  function otherMachine(machine) { return machineName(machine) === 'pentagon' ? '128k' : 'pentagon'; }

  function parse(spec) {
    if (typeof spec !== 'string') return null;
    var at = spec.indexOf(':');
    if (at < 1) return null;
    var args = spec.slice(at + 1).split(',').map(Number);
    if (!args.length || args.some(function (n) { return !isFinite(n); })) return null;
    return { kind: spec.slice(0, at), args: args };
  }

  function frameLine(kind, n, machine) {
    var e = help.explainFrames(n, machine);
    if (kind === 'frames') return ui.t('units.frames-line', { frames: e.value, long: e.long, rate: e.rate });
    // Speed is frames a row, so the second figure is rows a second.
    return ui.t('units.speed-line', { frames: e.value, long: e.long, rate: help.formatRate(help.perSecond(n, machine)) });
  }

  function volumeWord(n) {
    if (n <= 0) return ui.t('units.volume-0');
    if (n <= 4) return ui.t('units.volume-quiet');
    if (n <= 9) return ui.t('units.volume-medium');
    if (n <= 13) return ui.t('units.volume-loud');
    return ui.t('units.volume-full');
  }

  function noiseWord(n) {
    if (n <= 4) return ui.t('units.noise-fizz');
    if (n <= 12) return ui.t('units.noise-hiss');
    if (n <= 22) return ui.t('units.noise-rough');
    return ui.t('units.noise-rumble');
  }

  function toneLine(period, machine) {
    var hz = help.toneHz(period, help.AY_CLOCK[machineName(machine)]);
    var note = help.noteName(hz);
    var off = note.cents === 0 ? ui.t('units.tone-in-tune') : ui.t(note.cents > 0 ? 'units.tone-sharp' : 'units.tone-flat', { n: Math.abs(note.cents) });
    return ui.t('units.tone-line', { n: period, hz: String(Math.round(hz * 10) / 10), note: note.name, off: off });
  }

  // The sentences for a value: [] when the spec is empty or not known.
  function valueLines(spec, machine) {
    var p = parse(spec);
    if (!p) return [];
    var a = p.args;
    switch (p.kind) {
      case 'frames': case 'speed': return a[0] > 0 ? [frameLine(p.kind, a[0], machineName(machine))] : [];
      case 'tempo': return a[0] > 0 ? [ui.t('units.tempo-line', { n: a[0], time: help.formatSeconds(60000 / a[0]) })] : [];
      // The tempo and the speeds it takes in turn: tempo-run is bpm, rows a
      // beat, frame rate, then the speeds; tempo-pro is bpm, then the speeds.
      case 'tempo-run': return a[0] > 0 && a.length > 3 ? valueLines('tempo:' + a[0], machine).concat([ui.t('units.tempo-speeds', { speeds: a.slice(3).join(', '), rate: String(a[2]), rpb: a[1] })]) : [];
      case 'tempo-pro': return a[0] > 0 && a.length > 1 ? valueLines('tempo:' + a[0], machine).concat([ui.t('units.tempo-pro', { speeds: a.slice(1).join(', ') })]) : [];
      case 'rate': return a[0] > 0 ? [ui.t('units.rate-line', { n: a[0], ms: ui.t('units.milliseconds', { n: help.formatRate(1000 / a[0]) }) })] : [];
      case 'tone': return a[0] > 0 ? [toneLine(a[0], machine)] : [];
      case 'volume': return [ui.t('units.volume-line', { n: a[0], word: volumeWord(a[0]) })];
      case 'noise': return [ui.t('units.noise-line', { n: a[0], word: noiseWord(a[0]) })];
      case 'size': return [ui.t('units.size-line', { kb: String(Math.round(a[0] / 102.4) / 10), bytes: a[0], pct: Math.round(a[0] * 100 / 131072) })];
      case 'clock': return [ui.t('units.clock-line', { n: String(a[0]) })];
      default: return [];
    }
  }

  // "On a Pentagon: 82 milliseconds (0.08 seconds)." for a time that
  // differs by more than 1% on the other machine; '' when it does not.
  function machineNote(spec, machine) {
    var p = parse(spec);
    if (!p || (p.kind !== 'frames' && p.kind !== 'speed') || !(p.args[0] > 0)) return '';
    var mine = help.framesToMs(p.args[0], machineName(machine));
    var other = otherMachine(machine);
    var theirs = help.framesToMs(p.args[0], other);
    if (Math.abs(theirs - mine) / mine <= 0.01) return '';
    return ui.t('help.on-machine', { machine: ui.t('help.machine-' + other), value: help.formatLong(theirs) });
  }

  // ---- glossary terms

  var matchers = null;

  function escape(text) { return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  function buildMatchers() {
    matchers = help.TERMS.map(function (g) {
      var names = [g.term].concat(g.aka || []).filter(Boolean);
      // A single letter (the channel letters) is found only where a card
      // names it; in running words "a" is just the article.
      var parts = names.filter(function (n) { return n.length > 1; }).map(escape).join('|');
      return {
        glossary: g,
        names: names.map(function (n) { return n.toLowerCase(); }),
        re: new RegExp('(?<![A-Za-z0-9])(?:' + parts + ')(?:es|s)?(?![A-Za-z0-9])', 'i')
      };
    });
  }

  // The glossary entries for a card: those the row names, then those
  // found in its words, each once, as { term, plain, more }.
  function termsFor(card) {
    if (!matchers) buildMatchers();
    var text = [card.title, card.what, card.units].join(' ');
    var out = [];
    var seen = {};
    function add(m) {
      var key = m.glossary.term.toLowerCase();
      if (seen[key]) return;
      seen[key] = true;
      out.push({ term: m.glossary.term, plain: m.glossary.plain.replace(/\{app\}/g, appName()), more: m.glossary.more.replace(/\{app\}/g, appName()) });
    }
    (card.terms || []).forEach(function (name) {
      var lower = String(name).toLowerCase();
      matchers.forEach(function (m) { if (m.names.indexOf(lower) !== -1) add(m); });
    });
    matchers.forEach(function (m) { if (m.re.test(text)) add(m); });
    return out;
  }

  // ---- the card

  // A title with its marks filled from `values`; a mark with no value goes
  // with the separator before it, and a title left empty gives `fallback`.
  function fillTitle(title, values, fallback) {
    var v = values || {};
    var out = title.replace(/\{([A-Za-z0-9+\- ]+)\}/g, function (whole, name) {
      return Object.prototype.hasOwnProperty.call(v, name) ? String(v[name]) : whole;
    });
    out = out.replace(/\s*[·,:]\s*\{[^}]*\}/g, '').replace(/\{app\}/g, appName()).replace(/\{[^}]*\}/g, '').replace(/\s+/g, ' ').trim();
    return out || fallback || '';
  }

  // A sentence with the marks that `values` has filled; any other mark stays as it is.
  function fillWhat(what, values) {
    var v = values || {};
    return what.replace(/\{([A-Za-z0-9+-]+)\}/g, function (whole, name) {
      return Object.prototype.hasOwnProperty.call(v, name) && name !== 'app' ? String(v[name]) : whole;
    });
  }

  // One thing, three names (UIX-026; pro-grid.md section 9 point 4): the
  // cards of a block, pattern or clip and of a part, channel or track add
  // the line that names all three.
  var NAMES = {};
  ['tracker.pattern', 'project.song-order.item', 'simple.block', 'simple.block-title', 'arrange.block', 'write.pattern.new', 'simple.add-block', 'simple.copy-block', 'simple.new-block']
    .forEach(function (id) { NAMES[id] = 'names.block'; });
  ['tracker.channel-head', 'tracker.channel-head.virtual', 'simple.part-row', 'roll.selected.part', 'transport.channels']
    .forEach(function (id) { NAMES[id] = 'names.part'; });

  // options: { spec, values, machine, detail: 'full' | 'short', label, tip }.
  // tip: the item's own hover words (data-help-tip). An item with words and no help id has a card
  // of those words alone; an item with both shows its words under the card's title, unless they
  // only repeat the title or the item's name.
  function card(id, options) {
    var o = options || {};
    var tip = typeof o.tip === 'string' ? o.tip.trim() : '';
    if (!id) return { id: '', title: '', what: tip, tip: '', lines: [], rows: [], note: '', terms: [], placeholder: false };
    var e = entry(id);
    var full = o.detail !== 'short';
    var c = {
      id: id,
      title: fillTitle(e.title, o.values, o.label),
      what: fillWhat(e.what, o.values).replace(/\{app\}/g, appName()),
      lines: valueLines(o.spec, o.machine),
      note: full ? machineNote(o.spec, o.machine) : '',
      terms: [],
      tip: '',
      rows: e.rows || [],
      placeholder: e.placeholder
    };
    if (e.note && full) c.note = e.note;
    if (tip && tip !== c.title && tip !== String(o.label || '').trim() && tip !== c.what) c.tip = tip;
    if (full) c.terms = termsFor({ title: e.title, what: e.what, units: e.units, terms: e.terms });
    if (full && NAMES[id]) c.lines = c.lines.concat([ui.t(NAMES[id])]);
    return c;
  }

  // The short version a focused item shows: its title and first sentence.
  // An item's own words, where it has them, are its line; a card of words alone shows them whole.
  function oneLine(c) {
    if (!c.title) return c.what;
    if (!c.what && !c.tip) return c.title;
    return c.title + ': ' + (c.tip || c.what.split(/(?<=[.!?])\s/)[0]);
  }

  help.entry = entry;
  help.placeholderIds = placeholderIds;
  help.valueLines = valueLines;
  help.machineNote = machineNote;
  help.termsFor = termsFor;
  help.card = card;
  help.oneLine = oneLine;
  help.NAMES = NAMES;
  help.STAND_INS = STAND_INS;
})();
