// SPDX-License-Identifier: GPL-3.0-or-later
// Simple view's Write stage, slice 3 (docs/design/simple-build-plan.md,
// boards desktop-19 and desktop-27): the piano roll for the current block,
// the parts by name and colour, Snap, the Selected note panel, the room map
// and the Key chooser with scale lock.
//
// Notes live in the block, part by part (docs/02-architecture.md, "Parts in
// a block"); every change is one step of undo. Every click that can make a
// sound does (BGN-005). Where the planner says a note of the part being
// edited would not be heard, Simple view places nothing and offers the
// planner's suggestions (docs/design/four-parts.md 3).
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var ROW_H = 24;          // px a note row [A: the board's rows are 24 to 25 px]
  var ROW_H_TOUCH = 44;    // px a note row under a finger (docs/14 section 3: 44 px targets)
  // px a row of an imported song held sideways, each its board's [P: boards ImportedWrite,
  // TabletImportedWrite, PhoneLandImportedWrite, ruling of 6 December 2026]: two octaves in view.
  var ROW_H_IMPORTED = { desktop: 24, tablet: 18, phone: 16 };
  var MIN_STEP_W = 14;     // px a step at the least; below it the roll scrolls sideways [A]
  var EDGE = 7;            // px at a note's end that lengthen it rather than move it [A]
  var PARTS = ['tune', 'chords', 'bass', 'drums'];
  var COLOUR = { tune: 'var(--part-1)', chords: 'var(--part-4)', bass: 'var(--part-2)', drums: 'var(--part-3)' };
  // The roll's row for an imported song's drum hits, at its foot (imported-songs.md 4.5).
  var DRUM_ROW = 'drum';

  function partName(part) { return ui.t('part.' + part); }
  // The part's sound in this song: the one chosen on the Sounds stage, or its own.
  function soundName(song, part) { return App.core.partSoundOf(song, part).name; }
  function steps(n) { return n === 1 ? ui.t('note.steps.one') : ui.t('note.steps', { n: n }); }
  var mod12 = function (n) { return ((n % 12) + 12) % 12; };

  // A chord's plain name from its notes: "Am", "C", or the notes themselves.
  function chordName(notes, key) {
    var pcs = notes.map(mod12);
    var model = ui.rollModel;
    for (var i = 0; i < notes.length; i++) {
      var root = pcs[i];
      var has = function (d) { return pcs.indexOf(mod12(root + d)) !== -1; };
      var name = model.noteName(root + 60, key).replace(/-?\d+$/, '');
      if (has(4) && has(7)) return name;
      if (has(3) && has(7)) return name + 'm';
    }
    return notes.map(function (n) { return model.noteName(n, key); }).join(' ');
  }
  function list(names, or) {
    if (names.length < 2) return names.join('');
    return names.slice(0, -1).join(', ') + ui.t(or ? 'imported.or' : 'fit.and') + names[names.length - 1];
  }

  function createWriteStage(doc, store, options) {
    // The roll's least height: 10 note rows of 24 px (layout.md section 2) [A: the design's figure].
    var ROLL_ROWS_MIN = 240;
    var h = ui.h, t = ui.t, model = ui.rollModel, core = App.core;
    var o = options || {};
    // A note placed, chosen or changed is heard unless Settings says not (interaction.md 1.9);
    // a piano key pressed is played, always.
    var playKey = o.sound || function () {};
    var sound = function () { if (ui.interact.hearing()) playKey.apply(null, arguments); };
    var element = h(doc, 'section', { class: 'write', role: 'document', 'aria-label': t('simple.stage.write') });
    var stale = true;

    function song() { return store.state.song; }
    function pi() { return store.patternIndex(); }
    function pattern() { return store.pattern(); }
    // ---- imported songs (docs/design/imported-songs.md): a song of channel
    // cells shows one part for each channel, edited in its cells, nothing
    // re-fitted. Drum hits sit in a row at the foot of the roll (D0k's
    // ruling, 6 December 2026): their note is DRUM_ROW, their pitch kept.
    var CP = App.core.channelParts;
    var cellInfo = null;
    function cells() {
      var s = song();
      if (!cellInfo || cellInfo.song !== s) cellInfo = { song: s, on: CP.isCellSong(s), list: null, notes: {} };
      if (!cellInfo.on) return null;
      if (!cellInfo.list) cellInfo.list = CP.partList(s);
      return cellInfo;
    }
    function melodic() { var c = cells(); return c ? c.list.map(function (p) { return p.key; }) : core.MELODIC_PARTS; }
    function colourOf(part) { return model.channelColour(part) || COLOUR[part]; }
    function nameOf(part) { var c = cells(); return c && CP.isChannelPart(part) ? model.channelPartName(c.list, part) : partName(part); }
    function cellView(parts) {
      Object.keys(parts).forEach(function (k) {
        parts[k].forEach(function (n) {
          n.pitch = n.note;
          n.loudness = n.volume === undefined ? 15 : n.volume;
          if (n.drum) n.note = DRUM_ROW;
        });
      });
      return parts;
    }
    // Simple's notes back as cells' notes: a drum hit keeps its pitch and its
    // row at the foot; a note let go on the drum row keeps its pitch; a hit
    // added there takes the drum before it on that part (or after it).
    function cellBack(parts) {
      Object.keys(parts).forEach(function (k) {
        var list = parts[k];
        var hits = list.filter(function (n) { return n.drum && n.from !== undefined; }).sort(function (a, b) { return a.from - b.from; });
        parts[k] = list.filter(function (n) {
          if (n.from === undefined && n.note === DRUM_ROW) {
            var before = hits.filter(function (x) { return x.from <= n.row; }).pop() || hits[0];
            if (!before) return false;
            n.note = before.pitch; n.sample = before.sample; n.ornament = before.ornament; n.pick = true;
          } else if (n.note === DRUM_ROW || n.drum) n.note = n.pitch;
          if (n.loudness !== undefined && n.from !== undefined) n.volume = Math.max(1, Math.min(15, n.loudness));
          return typeof n.note === 'number';
        });
      });
      return parts;
    }
    function partsNow() {
      var c = cells();
      if (!c) return pattern().parts || {};
      var at = pi();
      if (!c.notes[at]) c.notes[at] = cellView(CP.notesOf(song(), at));
      return c.notes[at];
    }
    // A second note tried on a taken step: the status line says so and names
    // every part free there (D0k's ruling, 6 December 2026).
    function oneNote(r) {
      var names = r.free.map(nameOf);
      store.set({ notice: names.length ? t('imported.one-note', { parts: list(names, 'or') }) : t('imported.one-note.none') });
      drawNotes();
    }
    function selected() {
      var n = store.state.note;
      return n ? (partsNow()[n.part] || [])[n.index] || null : null;
    }

    // One step of undo for each change to the block.
    function editBlock(change) {
      var index = pi();
      if (cells()) {
        var refused = null;
        var done = store.edit(function (s) {
          var parts = cellView(CP.notesOf(s, index));
          if (change(parts, s.patterns[index]) === false) return false;
          var r = CP.apply(s, index, cellBack(parts));
          if (!r.ok) { refused = r; return false; }
          return true;
        }, { patterns: [index] });
        cellInfo = null;
        if (refused) oneNote(refused);
        return done;
      }
      return store.edit(function (s) {
        var p = s.patterns[index];
        p.parts = p.parts || {};
        return change(p.parts, p) !== false;
      }, { patterns: [index] });
    }

    // ---- the bar above the roll
    var title = h(doc, 'button', { class: 'block-title', type: 'button', 'data-help': 'simple.block-title' });
    var barsText = h(doc, 'span', { class: 'block-bars' });
    var barOf = h(doc, 'span', { class: 'block-bar-of touch-only' });
    var timeText = h(doc, 'span', { class: 'block-time' });
    var titleBox = h(doc, 'div', { class: 'block-head', 'data-help': 'simple.block-title' }, [title, timeText, barsText, barOf]);
    function navButton(key, icon, by) {
      return h(doc, 'button', { class: 'bar-nav touch-only ' + (by < 0 ? 'bar-prev' : 'bar-next'), type: 'button', 'aria-label': t(key), title: t(key), 'data-help': 'simple.bar-nav', on: { click: function () { ui.pauseFollow(store); goBar(by); } } }, [ui.icon(doc, icon, 16)]);
    }
    var prevBar = navButton('write.bar-prev', 'left', -1);
    var nextBar = navButton('write.bar-next', 'right', 1);
    title.addEventListener('click', function () {
      var field = h(doc, 'input', { class: 'block-name', type: 'text', 'aria-label': t('write.block-name'), 'data-help': 'simple.block-title' });
      field.value = pattern().name || '';
      var done = false;
      function finish(keep) {
        if (done) return;
        done = true;
        var name = field.value.trim();
        if (field.parentNode) field.parentNode.replaceChild(title, field);
        if (keep && name !== (pattern().name || '')) {
          var index = pi();
          store.edit(function (s) {
            if (name) s.patterns[index].name = name; else delete s.patterns[index].name;
            return true;
          }, { patterns: [index] });
        }
      }
      field.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); finish(true); }
        else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
      });
      field.addEventListener('blur', function () { finish(true); });
      titleBox.replaceChild(field, title);
      field.focus();
      field.select();
    });

    var draw = h(doc, 'button', { class: 'segment tool', type: 'button', role: 'radio', 'aria-checked': 'true', 'aria-label': t('roll.draw'), title: t('roll.draw'), 'data-help': 'roll.draw' }, [ui.icon(doc, 'pencil', 14)]);
    var pick = h(doc, 'button', { class: 'segment tool', type: 'button', role: 'radio', 'aria-checked': 'false', 'aria-label': t('roll.select'), title: t('roll.select'), 'data-help': 'roll.select' }, [ui.icon(doc, 'select', 14)]);
    // The Rubber (interaction.md 1.11): a click or a drag across notes removes them.
    var rubber = h(doc, 'button', { class: 'segment tool', type: 'button', role: 'radio', 'aria-checked': 'false', 'data-tool': 'rubber', 'aria-label': t('tool.rubber'), title: t('tool.rubber.help'), 'data-help': 'roll.draw' }, [ui.icon(doc, 'rubber', 14)]);
    draw.addEventListener('click', function () { store.set({ tool: 'draw' }); });
    pick.addEventListener('click', function () { store.set({ tool: 'select' }); });
    rubber.addEventListener('click', function () { store.set({ tool: 'rubber' }); });

    // A part chip picks the part being written, in every layout (shown again
    // if it was hidden); its eye button beside it hides or shows the part,
    // which still plays (UIX-023). On a phone one part shows at a time, so
    // the eyes are not drawn there.
    var chips = {};
    var eyes = {};
    PARTS.forEach(function (part) {
      chips[part] = h(doc, 'button', {
        class: 'part-chip', type: 'button', 'data-part': part, 'data-help': 'chips.pick', style: '--part: ' + COLOUR[part],
        on: {
          // A part's chip opens the part's own page (UIX-031); on the page it moves to that part's page.
          click: function () { store.set(ui.partPageModel.open(store.state, part)); }
        }
      }, [h(doc, 'span', { class: 'chip-tick', 'aria-hidden': 'true' }, [ui.icon(doc, 'tick', 12)]), h(doc, 'span', { class: 'chip-dot', 'aria-hidden': 'true' }),
        h(doc, 'span', { class: 'chip-words' }, [h(doc, 'span', { class: 'chip-name', text: partName(part) }), h(doc, 'span', { class: 'chip-channel', 'data-ch': '', 'data-help': 'channel.part' })])]);
      eyes[part] = h(doc, 'button', {
        class: 'part-eye', type: 'button', 'data-part': part, 'data-help': 'chips.show',
        'aria-label': t('chips.eye', { part: partName(part) }), title: t('chips.eye', { part: partName(part) }),
        style: '--part: ' + COLOUR[part],
        on: {
          click: function () {
            var hidden = {};
            Object.keys(store.state.hiddenParts).forEach(function (k) { hidden[k] = store.state.hiddenParts[k]; });
            if (hidden[part]) delete hidden[part]; else hidden[part] = true;
            store.set({ hiddenParts: hidden });
          }
        }
      }, [ui.icon(doc, 'eye', 14)]);
    });
    function chipGroup(p) { return h(doc, 'span', { class: 'part-chip-group', 'data-part': p }, [chips[p], eyes[p]]); }
    var newBlock = h(doc, 'button', { class: 'button new-block', type: 'button', 'data-help': 'simple.new-block', on: { click: addBlock } },
      [ui.icon(doc, 'plus', 14), h(doc, 'span', { text: t('simple.new-block') })]);

    // On a touch layout the Selected note panel is a sheet from the foot: it
    // opens when a note or several are chosen, and from this button.
    var panelOpen = false;
    var sheetToggle = h(doc, 'button', { class: 'button sheet-toggle touch-only', type: 'button', 'aria-expanded': 'false', 'data-help': 'roll.selected', text: t('roll.selected'), on: { click: function () { setSheet(!panelOpen); } } });
    var sheetOpener = null;
    function setSheet(on) {
      var was = panelOpen;
      if (on && !was) { var a = doc.activeElement; sheetOpener = a && a !== doc.body && !(typeof panel !== 'undefined' && panel && panel.contains(a)) ? a : null; }
      panelOpen = on;
      sheetToggle.setAttribute('aria-expanded', String(on));
      if (typeof panel !== 'undefined' && panel) panel.classList.toggle('open', on);
      // Closed, focus goes back to what opened it (the chord control, the Write menu's button).
      if (was && !on && sheetOpener && sheetOpener.isConnected && (!doc.activeElement || doc.activeElement === doc.body || (typeof panel !== 'undefined' && panel && panel.contains(doc.activeElement)))) sheetOpener.focus();
    }
    // Escape shuts the sheet on a tablet or phone, as Close does.
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !e.defaultPrevented && panelOpen && store.state.layoutClass !== 'desktop') { e.preventDefault(); setSheet(false); }
    });
    // On a tablet or phone the tools, Snap, Selected note and New block sit in
    // this menu at the end of the bar, with the room map's key.
    var moreWrite = h(doc, 'button', { class: 'button write-more touch-only', type: 'button', 'aria-label': t('touch.write-more'), title: t('touch.write-more'), 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'data-help': 'touch.more' }, [ui.icon(doc, 'more', 18)]);
    // What the Write stage adds to a touch layout's menus: the tools, Snap,
    // New block and the room map's key, as { cls, text, run, role, on }.
    // On a tablet they are in the Write bar's own menu, with Selected note;
    // on a phone they are in the top bar's More menu.
    function writeEntries(anchor, withSheet) {
      var tool = store.state.tool, snap = store.state.snap;
      var list = [
        { cls: 'write-draw', text: t('roll.draw'), run: function () { store.set({ tool: 'draw' }); }, role: 'menuitemradio', on: tool !== 'select' && tool !== 'rubber' },
        { cls: 'write-select', text: t('roll.select'), run: function () { store.set({ tool: 'select' }); }, role: 'menuitemradio', on: tool === 'select' },
        { cls: 'write-rubber', text: t('tool.rubber'), run: function () { store.set({ tool: 'rubber' }); }, role: 'menuitemradio', on: tool === 'rubber' }
      ].concat(ui.interact.SNAPS.map(function (k) {
        // Snap, shared by every view (interaction.md 1.12).
        return { cls: 'write-snap-' + k, text: t('snap.label') + ': ' + t('snap.' + k), run: function () { store.set({ snap: k }); }, role: 'menuitemradio', on: (snap || 'step') === k };
      }));
      // An imported song has no chord control to open the sheet from on a
      // phone, so Selected note is in the menu there too; it has no room map.
      if (withSheet || cells()) list.push({ cls: 'write-selected', text: t('roll.selected'), run: function () { setSheet(true); } });
      list.push({ cls: 'write-new-block', text: t('simple.new-block'), run: function () { addBlock(); } });
      if (!cells()) list.push({ cls: 'write-room-key', text: t('touch.room-key'), run: function () { openRoomKey(anchor); } });
      return list;
    }
    // The same menu opens from the engine on a tablet: what the bar had no room for, then these entries.
    moreWrite.addEventListener('click', function () {
      barFold.openMenu(moreWrite, {
        label: t('touch.write-more'), cls: 'more-list write-folded',
        extra: function (close) {
          return writeEntries(moreWrite, true).map(function (e) {
            var attrs = { class: 'menu-item ' + e.cls, type: 'button', role: e.role || 'menuitem', on: { click: function () { close(false); e.run(); } } };
            if (e.on !== undefined) attrs['aria-checked'] = String(e.on);
            return h(doc, 'button', attrs, [h(doc, 'span', { class: 'menu-label', text: e.text })]);
          });
        }
      });
    });
    // The room map's key as a small card over the roll.
    var roomKey = null;
    function openRoomKey(anchor) {
      if (roomKey && roomKey.isOpen()) roomKey.close(true);
      roomKey = ui.popover(anchor, {
        role: 'dialog', label: t('touch.room-key'), align: 'right', cls: 'room-key-card',
        build: function () {
          return [
            h(doc, 'span', { class: 'room-key' }, [h(doc, 'span', { class: 'room-swatch room' }), t('room.room')]),
            h(doc, 'span', { class: 'room-key' }, [h(doc, 'span', { class: 'room-swatch trick' }), t('room.trick')]),
            thickOn() ? h(doc, 'span', { class: 'room-key' }, [h(doc, 'span', { class: 'room-swatch thick' }), t('thicken.room')]) : null,
            h(doc, 'span', { class: 'room-key' }, [h(doc, 'span', { class: 'room-swatch none' }), t('room.none')])
          ].filter(Boolean);
        }
      });
    }
    // On a phone the chord row is one control, the chord of the bar showing,
    // with the previous and next bar buttons at its right (boards phone-08
    // and phone-22). It opens the chord card in the sheet.
    var chordControlText = h(doc, 'span', { class: 'cc-text' });
    var chordControl = h(doc, 'button', {
      class: 'chord-control', type: 'button', 'aria-haspopup': 'dialog', 'data-help': 'simple.chord',
      on: { click: function () { setSheet(true); } }
    }, [chordControlText, ui.icon(doc, 'down', 12)]);
    function drawChordControl(state) {
      var s = state.song;
      var at = Math.max(0, Math.min(model.bars(s, pi()) - 1, state.chordBar));
      var c = ui.chordModel.chordAt(pattern(), at);
      var feel = c ? ui.chordModel.feelOf(c, s.key) : null;
      ui.clear(chordControlText);
      chordControlText.appendChild(h(doc, 'span', { class: 'cc-name', text: c ? ui.chordModel.nameOf(c, s.key) : t('chord.empty') }));
      chordControlText.appendChild(h(doc, 'span', { class: 'cc-feel', text: feel ? t('touch.chord-bar', { feel: t('chord.feel.' + feel), n: at + 1 }) : t('touch.chord-bar-plain', { n: at + 1 }) }));
    }

    // The desktop bar folds what it has no room for into More (UIX-039; src/ui/fold-orders.js 'simple-write-bar').
    // A touch layout keeps its own menu (moreWrite), so the fold's More is never shown there.
    var foldMore = h(doc, 'button', { class: 'button fold-more write-fold-more', type: 'button', 'aria-haspopup': 'menu', 'aria-label': t('fold.more'), title: t('fold.more'), 'data-help': 'fold.more' }, [ui.icon(doc, 'more', 18)]);
    var fold = ui.foldMark;
    var bar = h(doc, 'div', { class: 'write-bar' }, [
      fold(titleBox, 'block'),
      prevBar,
      nextBar,
      fold(h(doc, 'div', { class: 'segments tools', role: 'radiogroup', 'aria-label': t('write.tools') }, [draw, pick, rubber]), 'tools'),
      fold(ui.interact.chooseSwitch(doc, store), 'choose'),
      fold(ui.interact.snapTools(doc, store), 'snap'),
      sheetToggle,
      fold(ui.interact.zoomTools(doc, 'simple-roll'), 'zoom'),
      h(doc, 'span', { class: 'grow' }),
      fold(h(doc, 'div', { class: 'part-chips', role: 'group', 'aria-label': t('part.chips') }, PARTS.map(chipGroup)), 'chips'),
      fold(newBlock, 'new-block'),
      fold(foldMore, 'more'),
      fold(moreWrite, 'more')
    ]);
    // A desktop folds by the desktop order; a tablet by its own (layout.md 6 item 4), into the tablet's menu; a
    // phone's bar is its own (the top bar's More).
    var barFold = ui.foldRow(doc, bar, function () { return store.state.layoutClass === 'tablet' ? 'simple-write-bar-tablet' : 'simple-write-bar'; }, {
      id: 'simple-write-bar',
      more: function () { return store.state.layoutClass === 'tablet' ? moreWrite : store.state.layoutClass === 'desktop' ? foldMore : null; },
      tools: function () { return store.state.layoutClass === 'tablet'; },
      active: function () { return store.state.layoutClass !== 'phone'; }
    });
    foldMore.addEventListener('click', function () { barFold.openMenu(foldMore, { label: t('fold.more'), cls: 'write-folded' }); });

    function addBlock() {
      var at = store.state.position;
      var index = pi();
      store.edit(function (s) {
        var src = s.patterns[index];
        var channels = App.core.positionCells(src).map(function () { var l = []; for (var r = 0; r < src.rows; r++) l.push(null); return l; });
        s.patterns.push({ rows: src.rows, channels: App.core.songChips.cellsFrom(channels) });
        s.positions.splice(at + 1, 0, s.patterns.length - 1);
        App.core.shiftBlockStarts(s, at, 1);
        if (s.loopPosition > at) s.loopPosition += 1;
        if (s.loopEnd && s.loopEnd.position > at) s.loopEnd.position += 1;
        if (Array.isArray(s.sections)) {
          s.sections.forEach(function (sec) { if (sec.from > at) sec.from += 1; if (sec.to > at) sec.to += 1; });
        }
        return true;
      });
      store.set({ position: at + 1, row: 0, note: null });
    }

    // ---- the room map's key (board desktop-27)
    // While Drums is edited it reads only "Drums always have room"
    // (simple-build-plan.md 8).
    var roomFor = h(doc, 'span', { class: 'room-for' });
    // Thicken when there is room (SND-019): shown only while the part being
    // edited has its sound marked.
    var thickKey = h(doc, 'span', { class: 'room-key room-key-thick', style: 'display: none' }, [h(doc, 'span', { class: 'room-swatch thick' }), t('thicken.room')]);
    var roomKeys = [
      roomFor,
      h(doc, 'span', { class: 'room-key' }, [h(doc, 'span', { class: 'room-swatch room' }), t('room.room')]),
      h(doc, 'span', { class: 'room-key' }, [h(doc, 'span', { class: 'room-swatch trick' }), t('room.trick')]),
      thickKey,
      h(doc, 'span', { class: 'room-key' }, [h(doc, 'span', { class: 'room-swatch none' }), t('room.none')]),
      h(doc, 'span', { class: 'grow' })
    ];
    var roomAlways = h(doc, 'span', { class: 'room-always', text: t('room.always') });
    // On a tablet or phone "How it fits" is a button on the key's row (boards tablet-22, phone-29).
    var fitsButton = h(doc, 'button', {
      class: 'button how-it-fits-button touch-only', type: 'button', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'data-help': 'room.fits', text: t('fit.title'),
      on: { click: function () { openFits(); } }
    });
    var legend = h(doc, 'div', { class: 'room-legend', 'data-help': 'room.legend' }, roomKeys.concat([fitsButton, roomAlways]));

    // ---- the roll
    var keys = h(doc, 'div', { class: 'roll-keys' });
    var marks = h(doc, 'div', { class: 'roll-marks', 'aria-hidden': 'true' });
    var noteLayer = h(doc, 'div', { class: 'roll-notes' });
    var lanes = h(doc, 'div', { class: 'roll-lanes', 'aria-hidden': 'true' });
    var playhead = h(doc, 'div', { class: 'roll-playhead', 'aria-hidden': 'true', hidden: true });
    var grid = h(doc, 'div', { class: 'roll-grid', role: 'group', tabindex: '0', 'aria-label': t('write.roll'), 'data-help': 'roll.note' }, [lanes, marks, noteLayer, playhead]);
    // The keyboard's place in the roll while no note is focused, and what a screen reader is told.
    var kbCursor = h(doc, 'div', { class: 'roll-kbcursor', 'aria-hidden': 'true', hidden: true });
    var live = h(doc, 'div', { class: 'roll-live', role: 'status', 'aria-live': 'polite' });
    var kb = { row: 0, idx: null };
    var scroller = h(doc, 'div', { class: 'roll' }, [h(doc, 'div', { class: 'roll-inner' }, [keys, grid])]);
    // The ruler over the roll (EXP-014, import-export.md 11 point 1): one
    // button a step, the bar numbers on the bars' first steps, the loop's
    // start and end marked. A click sets the place the song plays from
    // (interaction.md 1.6); the loop's start and end are on its menu (a right
    // click, a long press, the Menu key) and the Loop button; a double click
    // loops that bar (section 2). It follows the roll's sideways scroll and width.
    var rulerIn = h(doc, 'div', { class: 'roll-ruler-in' });
    var ruler = h(doc, 'div', { class: 'roll-ruler', role: 'group', 'aria-label': t('loop.menu'), 'data-help': 'loop.menu' }, [rulerIn]);
    function placeRuler() {
      var keysW = keys.getBoundingClientRect().width || 0;
      rulerIn.style.marginLeft = keysW + 'px';
      rulerIn.style.width = (grid.getBoundingClientRect().width || 0) + 'px';
      rulerIn.style.transform = 'translateX(' + (-scroller.scrollLeft) + 'px)';
      // The phone's Choose switch sits in the corner the ruler leaves over the note names.
      if (cornerChoose) cornerChoose.style.top = ruler.offsetTop + 'px';
    }
    function drawRuler() {
      ui.clear(rulerIn);
      var s = song();
      var position = store.state.position;
      if (!ui.loopPlaces || s.positions[position] === undefined) return;
      var n = stepsNow();
      var perBar = model.stepsPerBar(s);
      var m = ui.loopPlaces.marks(s, position);
      for (var step = 0; step < n; step++) {
        (function (step) {
          var cls = 'roll-ruler-step' + (step % perBar === 0 ? ' bar' : '') + (m.start === step ? ' loop-start' : '') + (m.end === step ? ' loop-end' : '');
          var b = h(doc, 'button', {
            class: cls + (store.state.row === step ? ' at' : ''), type: 'button', 'data-step': String(step), 'data-help': 'loop.menu',
            'aria-label': t('loop.step', { step: step + 1 }), title: t('hint.place'),
            style: 'left: ' + (100 * step / n) + '%; width: ' + (100 / n) + '%',
            text: step % perBar === 0 ? String(step / perBar + 1) : '',
            on: { click: function () { ui.interact.setPlace(store.state.position, step); } }
          });
          rulerIn.appendChild(b);
        })(step);
      }
      placeRuler();
    }
    function rulerStep(target) { var b = target && target.closest ? target.closest('.roll-ruler-step') : null; return b && rulerIn.contains(b) ? { el: b, step: Number(b.getAttribute('data-step')) } : null; }
    ui.interact.attachMenus(ruler, {
      view: '',
      itemAt: rulerStep,
      current: function () { var b = rulerIn.querySelector('.roll-ruler-step.at') || rulerIn.querySelector('.roll-ruler-step'); return b ? rulerStep(b) : null; },
      menu: function (c) {
        var position = store.state.position;
        var lp = ui.loopPlaces;
        return {
          label: t('loop.menu'), edit: false, words: 'simple', help: ruler,
          own: [
            { key: 'loop.start-row', run: function () { lp.apply(store, function (sg) { return lp.startAt(sg, position, c.step); }); } },
            { key: 'loop.end-row', run: function () { lp.apply(store, function (sg) { return lp.endAfter(sg, position, c.step); }); } }
          ],
          play: ui.interact.playRows({ here: { position: position, row: c.step } })
        };
      },
      // A double click loops the bar (section 2: "Loop this bar").
      main: function (c) {
        var position = store.state.position, perBar = model.stepsPerBar(song());
        var first = c.step - c.step % perBar, last = Math.min(stepsNow() - 1, first + perBar - 1);
        var lp = ui.loopPlaces;
        lp.apply(store, function (sg) {
          // Whichever end is set first must not cross the other: the end first, else the start first.
          var a = lp.endAfter(sg, position, last);
          if (a.ok) return lp.startAt(sg, position, first);
          var b = lp.startAt(sg, position, first);
          return b.ok ? lp.endAfter(sg, position, last) : b;
        });
        return true;
      }
    });
    store.subscribe(function (state, changed) {
      if (changed.indexOf('row') === -1 && changed.indexOf('position') === -1) return;
      Array.prototype.forEach.call(rulerIn.querySelectorAll('.roll-ruler-step'), function (b) { b.classList.toggle('at', Number(b.getAttribute('data-step')) === state.row); });
    });
    scroller.addEventListener('scroll', function () { rulerIn.style.transform = 'translateX(' + (-scroller.scrollLeft) + 'px)'; loopIn.style.transform = 'translateX(' + (-scroller.scrollLeft) + 'px)'; });
    // ---- the loop on a tablet (EXP-014; boards tablet-41 to tablet-44, help
    // text BH). The Loop button after the bar arrows turns loop setting on:
    // the chord row gives way to a ruler of the bar on screen, its steps lined
    // up with the roll's columns, with a Start and an End handle; a line above
    // names the loop's places; Done turns it off (beside Loop sideways, in the
    // line row upright). A handle whose place is outside the bar on screen
    // waits at that edge with an arrow. Handles snap to whole steps, are
    // sliders (arrow keys one step) and drag; a tap on a step moves the
    // nearer handle there. The roll still writes notes.
    var HANDLE_W = 44;
    var loopButton = h(doc, 'button', {
      class: 'button loop-button touch-only', type: 'button', 'aria-pressed': 'false', title: t('loop.button.title'), 'data-help': 'loop.menu',
      on: { click: function () { store.set({ loopSetting: !store.state.loopSetting }); } }
    }, [ui.icon(doc, 'loop', 16), h(doc, 'span', { text: t('loop.button') })]);
    function doneButton(cls) {
      return h(doc, 'button', {
        class: 'button loop-done ' + cls, type: 'button', 'data-help': 'loop.menu',
        on: { click: function () { store.set({ loopSetting: false }); loopButton.focus(); } }
      }, [ui.icon(doc, 'tick', 16), h(doc, 'span', { text: t('loop.done') })]);
    }
    var doneBar = doneButton('loop-done-bar');
    var doneLine = doneButton('loop-done-line');
    var loopLineText = h(doc, 'span', { class: 'loop-line-text' });
    var loopLine = h(doc, 'div', { class: 'loop-line', 'data-help': 'loop.menu' }, [
      loopLineText, h(doc, 'span', { class: 'loop-hint', text: t('loop.hint') }), h(doc, 'span', { class: 'grow' }), doneLine
    ]);
    var loopBarLabel = h(doc, 'span', { class: 'loop-ruler-bar' });
    var loopSteps = h(doc, 'div', { class: 'loop-ruler-steps' });
    function handleEl(which) {
      return h(doc, 'div', {
        class: 'loop-handle ' + which, role: 'slider', tabindex: '0', 'aria-label': t('loop.handle.' + which + '.name'), 'aria-orientation': 'horizontal', 'data-help': 'loop.menu'
      });
    }
    var startH = handleEl('start');
    var endH = handleEl('end');
    // The playhead on the ruler: the step playing, as on the roll above it.
    var loopHead = h(doc, 'div', { class: 'loop-ruler-playhead', 'aria-hidden': 'true', hidden: true });
    var loopIn = h(doc, 'div', { class: 'loop-ruler-in' }, [loopSteps, startH, endH, loopHead]);
    var loopClip = h(doc, 'div', { class: 'loop-ruler-clip' }, [loopIn]);
    var loopRuler = h(doc, 'div', { class: 'loop-ruler', role: 'group', 'aria-label': t('loop.menu'), 'data-help': 'loop.menu' }, [loopBarLabel, loopClip]);
    var loopSpan = h(doc, 'div', { class: 'roll-loop-span', 'aria-hidden': 'true', hidden: true });
    grid.insertBefore(loopSpan, noteLayer);
    var loopDrag = null;
    function loopShown() {
      var st = store.state;
      return st.loopSetting && st.layoutClass === 'tablet' && st.view === 'simple';
    }
    // The bar on screen as rows of the block: [lo, hi), and the song's row before the block.
    function loopView() {
      var s = song();
      var perBar = model.stepsPerBar(s);
      var rowsN = stepsNow();
      var lo = Math.min(rowsN - 1, viewBar * perBar);
      var hi = Math.min(rowsN, lo + perBar);
      var gridW = grid.getBoundingClientRect().width || 0;
      return { s: s, perBar: perBar, lo: lo, hi: hi, rows: rowsN, stepW: rowsN ? gridW / rowsN : 0, base: ui.loopPlaces.rowsBefore(s, store.state.position) };
    }
    // The loop as song rows: gs the first row played, gl the last.
    function loopRows(s) {
      var L = App.core.loopOf(s);
      return { L: L, gs: ui.loopPlaces.rowsBefore(s, L.start.position) + L.start.row, gl: ui.loopPlaces.rowsBefore(s, L.end.position) + L.end.row - 1 };
    }
    function runLoop(change) {
      var why = null;
      store.edit(function (s) {
        var r = change(s);
        if (!r.ok) why = r.why;
        return r.ok;
      });
      if (why) store.set({ notice: ui.loopPlaces.reason(why) });
    }
    // Set a handle on a row of the song (the start on it, the end after it).
    function setHandle(which, index) {
      var place = ui.loopPlaces.placeAt(song(), index);
      if (!place) return;
      runLoop(function (s) { return which === 'start' ? ui.loopPlaces.startAt(s, place.position, place.row) : ui.loopPlaces.endAfter(s, place.position, place.row); });
    }
    function placeHandle(el, left) { el.style.left = left + 'px'; }
    function drawLoop() {
      if (!main) return;
      var on = loopShown();
      main.classList.toggle('loop-setting', !!on);
      loopButton.setAttribute('aria-pressed', String(!!store.state.loopSetting));
      if (!on) { loopSpan.hidden = true; return; }
      var v = loopView();
      var s = v.s;
      var lr = loopRows(s);
      var position = store.state.position;
      var perBeat = s.rowsPerBeat > 0 ? s.rowsPerBeat : 4;
      loopLineText.textContent = ui.loopPlaces.line(s, position, v.perBar);
      loopBarLabel.textContent = t('loop.ruler.bar', { bar: Math.floor(v.lo / v.perBar) + 1 });
      loopBarLabel.style.width = (keys.getBoundingClientRect().width || 0) + 'px';
      loopIn.style.width = (v.stepW * v.rows) + 'px';
      loopIn.style.transform = 'translateX(' + (-scroller.scrollLeft) + 'px)';
      ui.clear(loopSteps);
      for (var k = v.lo; k < v.hi; k++) {
        (function (k) {
          var g = v.base + k;
          var inLoop = g >= lr.gs && g <= lr.gl;
          loopSteps.appendChild(h(doc, 'button', {
            class: 'loop-ruler-step' + ((k - v.lo) % perBeat === 0 ? ' beat' : '') + (inLoop ? ' in-loop' : ''), type: 'button', 'data-step': String(k), 'data-help': 'loop.menu',
            'aria-label': t('loop.step', { step: k - v.lo + 1 }), text: String(k - v.lo + 1),
            style: 'left: ' + (k * v.stepW) + 'px; width: ' + v.stepW + 'px',
            on: {
              click: function () {
                var lr2 = loopRows(song());
                var at = v.base + k;
                var which = at < lr2.gs ? 'start' : at > lr2.gl ? 'end' : (at - lr2.gs <= lr2.gl - at ? 'start' : 'end');
                setHandle(which, at);
              }
            }
          }));
        })(k);
      }
      var lo = v.base + v.lo, hi = v.base + v.hi;
      var left = v.lo * v.stepW, right = v.hi * v.stepW - HANDLE_W;
      function drawHandle(el, which, g) {
        var inside = g >= lo && g < hi;
        var before = g < lo;
        var place = which === 'start' ? lr.L.start : lr.L.end;
        var x;
        if (inside) {
          var k = g - v.base;
          if (which === 'start') x = k * v.stepW;
          else x = lr.gs === lr.gl ? Math.min(right, (k + 1) * v.stepW) : (k + 1) * v.stepW - HANDLE_W;
        } else x = before ? left : right;
        el.classList.toggle('elsewhere', !inside);
        ui.clear(el);
        el.appendChild(ui.icon(doc, inside ? 'loop-' + which : (before ? 'arrow-left' : 'arrow-right'), 14));
        el.appendChild(h(doc, 'span', { text: t('loop.handle.' + which) }));
        ui.setTip(el, ui.loopPlaces.handleTitle(s, which, place, inside ? 'inside' : before ? 'left' : 'right'));
        el.setAttribute('aria-valuemin', '1');
        el.setAttribute('aria-valuemax', String(ui.loopPlaces.rowsBefore(s, s.positions.length)));
        el.setAttribute('aria-valuenow', String(g + 1));
        el.setAttribute('aria-valuetext', ui.loopPlaces.placeWords(s, which, place, position, v.perBar));
        if (!loopDrag || loopDrag.which !== which) placeHandle(el, x);
      }
      drawHandle(startH, 'start', lr.gs);
      drawHandle(endH, 'end', lr.gl);
      // The loop's span over the roll, its edges where it starts and ends in this block.
      var from = lr.gs - v.base, to = lr.gl + 1 - v.base;
      if (to <= 0 || from >= v.rows) { loopSpan.hidden = true; return; }
      loopSpan.hidden = false;
      loopSpan.classList.toggle('has-start', from >= 0);
      loopSpan.classList.toggle('has-end', to <= v.rows);
      from = Math.max(0, from);
      to = Math.min(v.rows, to);
      loopSpan.style.left = (100 * from / v.rows) + '%';
      loopSpan.style.width = (100 * (to - from) / v.rows) + '%';
    }
    function handleDrag(el, which) {
      el.addEventListener('pointerdown', function (e) {
        if (e.button !== undefined && e.button > 0) return;
        e.preventDefault();
        e.stopPropagation();
        if (el.setPointerCapture) { try { el.setPointerCapture(e.pointerId); } catch { /* capture refused: the drag still follows */ } }
        loopDrag = { which: which, x: e.clientX, moved: false, row: null, armed: true };
      });
      el.addEventListener('pointermove', function (e) {
        if (!loopDrag || loopDrag.which !== which) return;
        if (!loopDrag.moved && Math.abs(e.clientX - loopDrag.x) < ui.TOUCH_SLOP) return;
        loopDrag.moved = true;
        var clip = loopClip.getBoundingClientRect();
        // At the bar's edge the roll moves on a bar and the drag goes on there.
        if (e.clientX >= clip.right - 2 || e.clientX <= clip.left + 2) {
          if (loopDrag.armed) {
            loopDrag.armed = false;
            var bars = model.bars(song(), pi());
            if (e.clientX >= clip.right - 2 && viewBar < bars - 1) goBar(1);
            else if (e.clientX <= clip.left + 2 && viewBar > 0) goBar(-1);
          }
        } else loopDrag.armed = true;
        var v = loopView();
        var inRect = loopIn.getBoundingClientRect();
        var k = Math.max(v.lo, Math.min(v.hi - 1, Math.floor((e.clientX - inRect.left) / v.stepW)));
        loopDrag.row = k;
        placeHandle(el, which === 'start' ? k * v.stepW : (k + 1) * v.stepW - HANDLE_W);
      });
      function finish() {
        if (!loopDrag || loopDrag.which !== which) return;
        var d = loopDrag;
        loopDrag = null;
        if (d.moved && d.row !== null) setHandle(which, ui.loopPlaces.rowsBefore(song(), store.state.position) + d.row);
        drawLoop();
      }
      el.addEventListener('pointerup', finish);
      el.addEventListener('pointercancel', function () { loopDrag = null; drawLoop(); });
      el.addEventListener('keydown', function (e) {
        var by = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
        if (!by) return;
        e.preventDefault();
        e.stopPropagation();
        var lr = loopRows(song());
        setHandle(which, (which === 'start' ? lr.gs : lr.gl) + by);
      });
    }
    handleDrag(startH, 'start');
    handleDrag(endH, 'end');
    // On the Write bar after the bar arrows (Done beside Loop, shown sideways only).
    bar.insertBefore(doneBar, nextBar.nextSibling);
    bar.insertBefore(fold(loopButton, 'loop'), doneBar);
    var rows = [];             // the roll's rows, highest first
    var rowOf = {};            // note -> index in rows
    var map = null;            // the room map drawn
    var scrolledFor = null;    // the block the roll was last scrolled for
    var drawnSong = null;      // the song the roll was last drawn for (edits change it in place; another song is another object)

    // Under a finger the rows are 44 px, and on a tablet the roll shows one
    // bar at a time, moved by the bar buttons (boards tablet-06 and 13).
    // An imported song has its board's rows (sideways and desktop as ROW_H_IMPORTED), so two
    // octaves show (board PhoneImportedWrite: 18 px rows, C4 to C6; ruling of 6 December 2026).
    // Ctrl+Shift+wheel makes the rows taller or shorter (interaction.md 1.7): rowScale times their size.
    var rowScale = 1;
    function rowH() { return Math.round(baseRowH() * rowScale); }
    function baseRowH() {
      if (cells()) {
        return ROW_H_IMPORTED[store.state.layoutClass] || ROW_H;
      }
      return store.state.layoutClass !== 'desktop' || store.state.touch ? ROW_H_TOUCH : ROW_H;
    }
    function paged() { return store.state.layoutClass === 'tablet' || store.state.layoutClass === 'phone'; }
    var viewBar = 0;           // the bar showing, from 0, while the roll is paged
    var viewBlock = null;      // the block that bar belongs to
    // One finger draws; two fingers pinch (sideways zoom, 1 to ZOOM_MOST times the view) and scroll.
    var zoom = 1;
    var ZOOM_MOST = 4;
    function viewWidth() { return Math.max(1, scroller.clientWidth - (keys.getBoundingClientRect().width || 86)); }
    function barWidth() { return viewWidth() * zoom; }
    function applyWidth() {
      if (paged()) {
        grid.style.minWidth = '0';
        grid.style.flex = 'none';
        grid.style.width = (model.bars(song(), pi()) * barWidth()) + 'px';
      } else if (zoom === 1) {
        grid.style.flex = '';
        grid.style.width = '';
        grid.style.minWidth = (stepsNow() * MIN_STEP_W) + 'px';
      } else {
        // Zoomed (1.7): the width the block opens at, times the zoom.
        grid.style.flex = 'none';
        grid.style.minWidth = '0';
        grid.style.width = (Math.max(stepsNow() * MIN_STEP_W, viewWidth()) * zoom) + 'px';
      }
    }
    function showBar() {
      var bars = model.bars(song(), pi());
      if (viewBlock !== pi()) {
        viewBlock = pi();
        viewBar = 0;
        if (zoom !== 1) { zoom = 1; applyWidth(); }
        if (store.state.layoutClass === 'phone' && store.state.chordBar !== 0) store.set({ chordBar: 0 });
      }
      var on = paged();
      // Zoomed in, the bar showing is the one under the middle of the view, and the roll is not snapped back.
      if (on && zoom > 1) viewBar = Math.floor((scroller.scrollLeft + viewWidth() / 2) / barWidth());
      viewBar = Math.max(0, Math.min(bars - 1, viewBar));
      barOf.textContent = t('touch.bar-of', { n: viewBar + 1, total: bars });
      prevBar.disabled = !on || viewBar <= 0;
      nextBar.disabled = !on || viewBar >= bars - 1;
      if (on && zoom === 1) {
        var to = Math.round(viewBar * barWidth());
        if (Math.abs(scroller.scrollLeft - to) > 1) scroller.scrollLeft = to;
      }
      drawLoop();
    }
    // On a phone the chord control follows the bar showing.
    function goBar(by) {
      viewBar += by;
      if (zoom > 1) scroller.scrollLeft = Math.round(Math.max(0, viewBar) * barWidth());
      showBar();
      if (store.state.layoutClass === 'phone' && store.state.chordBar !== viewBar) store.set({ chordBar: viewBar });
    }

    function stepsNow() { return pattern().rows; }
    function stepAt(x) {
      var r = grid.getBoundingClientRect();
      return Math.max(0, Math.min(stepsNow() - 1, Math.floor((x - r.left) / r.width * stepsNow())));
    }
    function rowIndexAt(y) {
      var r = grid.getBoundingClientRect();
      var last = rows.length - 1;
      // The drum row held at the foot of the view is where it is drawn.
      if (drumPin < 0 && last >= 0) {
        var pinned = r.top + last * rowH() + drumPin;
        if (y >= pinned && y < pinned + rowH()) return last;
      }
      return Math.max(0, Math.min(last, Math.floor((y - r.top) / rowH())));
    }
    function place(el, row, length, note) {
      var n = stepsNow();
      el.style.left = (100 * row / n) + '%';
      el.style.width = (100 * length / n) + '%';
      el.style.top = (rowOf[note] * rowH()) + 'px';
      el.classList.toggle('pin-foot', note === DRUM_ROW);
    }
    // ---- an imported song's drum row stays at the foot of the roll in view,
    // whatever the roll's scroll (ruling of 6 December 2026): the row, its
    // name and its hits are moved up by --drum-pin while the foot is below the view.
    var drumPin = 0;
    function pinDrums() {
      var last = rows.length - 1;
      var pin = 0;
      if (last >= 0 && rows[last].drum) {
        var foot = scroller.scrollTop + scroller.clientHeight - rowH() - grid.offsetTop;
        pin = Math.min(0, Math.floor(foot - last * rowH()));
      }
      if (pin === drumPin) return;
      drumPin = pin;
      scroller.style.setProperty('--drum-pin', pin + 'px');
    }
    // A hit shows its drum's name where its step has room, the drum mark alone
    // where it has not (boards ImportedWrite and PhoneImportedWrite); never cut off.
    function fitDrumNames() {
      var hits = noteLayer.querySelectorAll('.roll-note.drum-hit');
      if (!hits.length) return;
      Array.prototype.forEach.call(hits, function (el) { el.classList.add('named'); });
      var tight = Array.prototype.filter.call(hits, function (el) { return el.scrollWidth > el.clientWidth + 1; });
      tight.forEach(function (el) { el.classList.remove('named'); });
    }

    var drawnRowH = 0;
    function drawRoll() {
      var s = song();
      var n = stepsNow();
      var anotherSong = drawnSong !== null && drawnSong !== s;
      drawnSong = s;
      // The place is kept when the song changes (D0k, 7 December 2026): the note at the top of the view stays at the top.
      var keptNote = null;
      var keptIdx = 0;
      // The row height the place was scrolled at (it changes when the layout settles on a phone or tablet).
      var wasH = drawnRowH || rowH();
      if (scrolledFor !== null && rows.length && wasH > 0) {
        keptIdx = Math.max(0, Math.min(rows.length - 1, Math.floor(scroller.scrollTop / wasH)));
        keptNote = rows[keptIdx].note;
      }
      rows = model.rowsFor(s, pi());
      var ci = cells();
      if (ci) {
        // Every note of the block is on the roll, those outside its range too;
        // the drum row is at the foot when the song has drum hits.
        var have = {};
        rows.forEach(function (r) { have[r.note] = true; });
        var pn = partsNow();
        Object.keys(pn).forEach(function (k) {
          pn[k].forEach(function (x) {
            if (x.note === DRUM_ROW || have[x.note]) return;
            have[x.note] = true;
            rows.push({ note: x.note, name: model.noteName(x.note, s.key), home: false, outside: false });
          });
        });
        rows.sort(function (a, b) { return b.note - a.note; });
        if (ci.list.some(function (p) { return p.counts.drums > 0; })) rows.push({ note: DRUM_ROW, name: t('imported.drum-row'), home: false, outside: false, drum: true });
      }
      rowOf = {};
      rows.forEach(function (r, i) { rowOf[r.note] = i; });
      grid.setAttribute('data-steps', String(n));
      var perBar = model.stepsPerBar(s);
      var perBeat = s.rowsPerBeat || 4;
      grid.style.setProperty('--steps', String(n));
      grid.style.setProperty('--beat', String(perBeat));
      grid.style.setProperty('--bar', String(perBar));
      scroller.style.setProperty('--row-h', rowH() + 'px');
      scroller.classList.toggle('rows-small', baseRowH() < ROW_H);
      applyWidth();
      grid.style.height = (rows.length * rowH()) + 'px';

      ui.clear(keys);
      ui.clear(lanes);
      rows.forEach(function (r, i) {
        keys.appendChild(h(doc, 'div', {
          class: 'roll-key' + (r.home ? ' home' : '') + (r.outside ? ' outside' : '') + (r.drum ? ' drum-row pin-foot' : ''), 'data-note': r.note, 'data-help': r.drum ? 'imported.drum-row' : 'simple.roll-row',
          text: r.name,
          on: {
            click: function () { if (!r.drum) playKey(store.state.part === 'drums' ? 'tune' : store.state.part, { note: r.note, length: model.snapSize(s, 'beat') }); },
            // While recording, the roll's keys are a touch keyboard.
            pointerdown: function () { if (o.recorder && ui.interact.noteDoes(store.state, 'roll') === 'record') o.recorder.noteOn(r.note); },
            pointerup: function () { if (o.recorder) o.recorder.noteOff(r.note); },
            pointerleave: function () { if (o.recorder) o.recorder.noteOff(r.note); }
          }
        }));
        lanes.appendChild(h(doc, 'div', { class: 'roll-lane' + (r.home ? ' home' : '') + (r.outside ? ' outside' : '') + (r.drum ? ' drum-row pin-foot' : ''), style: 'top: ' + (i * rowH()) + 'px' }));
      });
      // Lines: steps faint, beats stronger, bars strongest.
      for (var c = 1; c < n; c++) {
        var kind = c % perBar === 0 ? 'bar' : (c % perBeat === 0 ? 'beat' : 'step');
        lanes.appendChild(h(doc, 'div', { class: 'roll-line ' + kind, style: 'left: ' + (100 * c / n) + '%' }));
      }

      // The notes first: they are what a change is about; the room marks over them after.
      drawNotes();
      drawMarks();
      drawRuler();
      if (scrolledFor !== String(pi())) {
        // Another block (or the first drawing): the notes of the block into view.
        scrolledFor = String(pi());
        fitNotes();
      } else {
        if (keptNote !== null && rowOf[keptNote] !== undefined && (rowOf[keptNote] !== keptIdx || wasH !== rowH())) {
          scroller.scrollTop = rowOf[keptNote] * rowH() + (scroller.scrollTop - keptIdx * wasH) * rowH() / wasH;
        }
        // Another song put in (opened, new, imported), or the rows' height changed (the layout settled), and
        // the kept place would hide the block's notes: its notes into view.
        if ((anotherSong || wasH !== rowH()) && !notesInView()) fitNotes();
      }
      drawnRowH = rowH();
      pinDrums();
    }
    // The block's notes into view: the highest four rows down, or higher where
    // that would hide the lowest, but never so high that the highest leaves the
    // top (board tablet-42: G5 to A4 in view while the loop is set).
    // The block's highest and lowest notes both wholly inside the view (true when the block has none).
    function notesInView() {
      var low = lowestNote();
      if (low === null) return true;
      var high = low;
      fitPool().forEach(function (x) { if (x.note > high) high = x.note; });
      var view = scroller.getBoundingClientRect();
      return [high, low].every(function (note) {
        var key = scroller.querySelector('.roll-key[data-note="' + note + '"]');
        if (!key) return false;
        var k = key.getBoundingClientRect();
        return k.top >= view.top - 1 && k.bottom <= view.bottom + 1;
      });
    }
    function fitNotes() {
      // An empty block: the octave in use centred, where its row is on the roll (whole rows at the top).
      var mid = 12 * ((typeof store.state.octave === 'number' ? store.state.octave : 4) + 1) + 6;
      if (lowestNote() === null && rowOf[mid] !== undefined && scroller.clientHeight > 0) {
        scroller.scrollTop = Math.max(0, Math.round(rowOf[mid] + 0.5 - scroller.clientHeight / 2 / rowH()) * rowH());
        return;
      }
      var first = firstNote();
      if (rowOf[first] === undefined) { scroller.scrollTop = 0; return; }
      var top = Math.max(0, rowOf[first] * rowH() - 4 * rowH());
      var low = lowestNote();
      var view = scroller.clientHeight;
      if (low !== null && rowOf[low] !== undefined && view > 0) {
        var need = (rowOf[low] + 1) * rowH() - view;
        if (need > top) top = Math.max(0, Math.min(rowOf[first] * rowH(), need));
      }
      scroller.scrollTop = top;
    }
    // The notes the roll opens on: the block's notes; on a paged roll (tablet, phone) those of the bar on
    // screen where it has any, so a note the bar plays is in view across and down (every-view.md, job 5).
    function fitPool() {
      var p = partsNow();
      var all = [];
      melodic().forEach(function (name) { (p[name] || []).forEach(function (x) { if (x.note !== DRUM_ROW) all.push(x); }); });
      if (!paged() || zoom !== 1) return all;
      var perBar = model.stepsPerBar(song());
      var from = viewBar * perBar, to = from + perBar;
      var inBar = all.filter(function (x) { return x.row < to && x.row + Math.max(1, x.length || 1) > from; });
      return inBar.length ? inBar : all;
    }
    function lowestNote() {
      var low = null;
      fitPool().forEach(function (x) { if (low === null || x.note < low) low = x.note; });
      return low;
    }
    // The note to show near the top: the highest note in the block (the bar on screen when paged), or G5.
    function firstNote() {
      var high = -1;
      fitPool().forEach(function (x) { if (x.note > high) high = x.note; });
      if (high < 0) high = 79;
      var best = rows[0] ? rows[0].note : 79;
      rows.forEach(function (r) { if (r.note >= high) best = r.note; });
      return best;
    }

    function thickOn() {
      var v = App.core.partSoundsOf(song())[store.state.part];
      return store.state.part !== 'drums' && !!(v && typeof v === 'object' && v.thicken === true);
    }
    var MARK_TITLE = { none: 'room.none', trick: 'room.trick', thick: 'thicken.room' };
    function drawMarks() {
      ui.clear(marks);
      var s = song();
      var part = store.state.part;
      if (cells()) { map = null; thickKey.style.display = 'none'; return; }
      map = model.roomMap(s, pi(), part, store.state.noteLength);
      var thick = thickOn();
      thickKey.style.display = thick ? '' : 'none';
      if (part !== 'chords' && !thick) return;
      marks.style.setProperty('--part', COLOUR[part]);
      var n = stepsNow();
      // One mark for each run of rows in a step with the same state.
      for (var step = 0; step < n; step++) {
        var run = null;
        var close = function () {
          if (!run) return;
          var el = h(doc, 'div', {
            class: 'room-mark ' + run.state, 'data-row': step, 'data-note': rows[run.from].note,
            title: t(MARK_TITLE[run.state]),
            style: 'left: ' + (100 * step / n) + '%; width: ' + (100 / n) + '%; top: ' + (run.from * rowH()) + 'px; height: ' + ((run.to - run.from + 1) * rowH()) + 'px'
          });
          marks.appendChild(el);
          run = null;
        };
        for (var i = 0; i < rows.length; i++) {
          var at = map.at(step, rows[i].note);
          var st = at.state === 'room' && at.thick ? 'thick' : at.state;
          if (st === 'room') { close(); continue; }
          if (run && run.state === st) run.to = i;
          else { close(); run = { state: st, from: i, to: i }; }
        }
        close();
      }
    }

    // A note's start and length in time, from the block's real tempo (UIX-030): the seconds from the
    // block's start, and how long it plays. A drum hit is one step long.
    function noteTime(x, part) {
      var times = rollBar.work().times;
      var len = part === 'drums' || x.drum && !x.length ? 1 : Math.max(1, x.length || 1);
      var pos = store.state.position;
      return {
        start: core.formatTime(core.timeInBlock(times, pos, x.row), 1),
        length: core.formatLength(core.secondsOfRows(times, pos, x.row, Math.min(x.row + len, times.blocks[pos] ? times.blocks[pos].rows : x.row + len)))
      };
    }
    function noteHover(x, part, name) {
      var tm = noteTime(x, part);
      var sound = cells() ? model.cellSoundName(song(), x) : soundName(song(), part);
      return t('notetime.hover', { name: name, start: tm.start, length: tm.length, steps: steps(x.length || 1), part: nameOf(part), sound: sound });
    }
    // The dot and tag of a note that plays a sound of its own, and what hovering says (EDT-027).
    function markOwn(el, entry, part, name) {
      var usual = ui.soundPaletteModel.partSoundName(song(), part);
      el.classList.add('own-sound');
      el.style.setProperty('--sound', ui.soundPalette.colourOf(entry));
      el.setAttribute('data-sound', entry.id);
      el.setAttribute('data-help', 'spal.help.own-note');
      ui.setTip(el, name + '. ' + t('spal.note.hover', { sound: entry.name, what: t('spal.what.note'), part: nameOf(part), usual: usual }));
      el.setAttribute('aria-label', t('simple.note', { note: name, part: nameOf(part) }) + '. ' + t('spal.note.tag', { sound: entry.name }));
      el.appendChild(h(doc, 'span', { class: 'roll-note-own', 'aria-hidden': 'true' }));
      el.appendChild(h(doc, 'span', { class: 'roll-note-tag', 'aria-hidden': 'true', text: entry.name }));
    }
    function drawNotes() {
      var ae = doc.activeElement;
      var held = ae && ae.classList && ae.classList.contains('roll-note') && noteLayer.contains(ae)
        ? { part: ae.getAttribute('data-part'), index: ae.getAttribute('data-index') } : null;
      ui.clear(noteLayer);
      var p = partsNow();
      var picked = ui.writeTools.chosen(store.state);
      var key = song().key;
      var editing = store.state.part;
      var chan = cells() ? null : ui.channelModel.forBlock(song(), pi());
      melodic().forEach(function (part) {
        if (store.state.hiddenParts[part]) return;
        (p[part] || []).forEach(function (x, index) {
          var name = x.drum ? t('imported.drum.' + x.drum) : model.noteName(x.note, key);
          var el = h(doc, 'button', {
            // The part being edited stands out; the others are drawn at
            // about half strength (board desktop-27).
            class: 'roll-note part-' + part + (part === editing ? '' : ' other') + (picked.some(function (c) { return c.part === part && c.index === index; }) ? ' selected' : '') +
              (song().scaleLock && x.note !== DRUM_ROW && !core.inKey(x.note, key) ? ' outside' : '') + (x.drum ? ' drum-hit' : '') + (x.effect ? ' has-effect' : ''),
            type: 'button', tabindex: '-1', 'data-part': part, 'data-index': index, 'data-ia-item': part + ':' + index, 'data-help': 'simple.note',
            'aria-label': t('simple.note', { note: name, part: nameOf(part) }), style: '--part: ' + colourOf(part)
          }, [x.drum ? ui.icon(doc, 'drum', 10) : null, h(doc, 'span', { class: 'roll-note-name', text: name }),
            h(doc, 'span', { class: 'roll-note-len', 'aria-hidden': 'true', text: noteTime(x, part).length }),
            x.effect ? h(doc, 'span', { class: 'roll-note-move', 'aria-hidden': 'true', title: t('imported.effect.' + x.effect) }, [ui.icon(doc, 'wave', 10)]) : null,
            h(doc, 'span', { class: 'roll-note-end', 'aria-hidden': 'true' })].filter(Boolean));
          if (x.effect) el.setAttribute('data-effect', x.effect);
          ui.setTip(el, noteHover(x, part, name));
          el.setAttribute('data-start', noteTime(x, part).start);
          // A note with a sound of its own: the dot and the tag in the sound's colour, and its words (EDT-027).
          var ownSound = !cells() && x.sound !== undefined ? core.paletteEntry(song(), x.sound) : null;
          if (ownSound) markOwn(el, ownSound, part, name);
          // A note the planner plays on another channel than its part's carries that channel (UIX-027).
          var moved = chan ? chan.note(part, x.row, x.length) : -1;
          if (moved >= 0) {
            var small = x.length < 3;
            var mark = h(doc, 'span', { class: 'roll-note-channel', 'data-ch': '', 'data-channel': ui.channelModel.letter(moved), title: ui.channelModel.noteHover(song(), moved), text: ui.channelModel.noteText(song(), moved, small) });
            el.appendChild(mark);
            el.setAttribute('data-moved', ui.channelModel.letter(moved));
          }
          place(el, x.row, x.length, x.note);
          noteLayer.appendChild(el);
        });
      });
      noteLayer.appendChild(kbCursor);
      fitDrumNames();
      // A redraw must not drop the keyboard: the same note keeps focus, or the roll takes it when
      // the note is gone.
      if (held) {
        var again = noteLayer.querySelector('.roll-note[data-part="' + held.part + '"][data-index="' + held.index + '"]');
        if (again) again.focus(); else grid.focus();
      }
    }

    function drawPlayhead(state) {
      var on = state.playRow !== null && state.playPosition === state.position;
      playhead.hidden = !on;
      if (on) playhead.style.left = (100 * state.playRow / stepsNow()) + '%';
      // The drum grid, the chord row and the loop ruler show the same place (UIX-015).
      drums.playAt(on ? state.playRow : null);
      chords.playAt(on ? state.playRow / stepsNow() : null);
      var ruler = on && loopShown() ? loopView() : null;
      loopHead.hidden = !ruler;
      if (ruler) loopHead.style.left = (state.playRow * ruler.stepW) + 'px';
      // While it plays the roll keeps the step playing in sight (UIX-028).
      if (on && state.playing && ui.following(state)) followPlaying(state.playRow);
    }
    // Paged at zoom 1: the bar the music is in is the bar shown. Otherwise
    // a page at a time sideways, only when the step has left the view. The
    // sizes are the ones kept by measureGrid and the scroll listener, so a
    // frame of play reads no layout.
    function followPlaying(row) {
      var to = model.followRoll({ row: row, steps: stepsNow(), perBar: model.stepsPerBar(song()), paged: paged(), zoom: zoom, viewBar: viewBar, start: leftNow, view: viewNow, gridW: gridNow });
      if (!to) return;
      if (to.bar !== undefined) { viewBar = to.bar; showBar(); return; }
      scroller.scrollLeft = to.scroll;
      leftNow = to.scroll;
      if (paged()) showBar();
    }

    // ---- pointer gestures: draw, move, lengthen
    var gesture = null;
    var ghost = h(doc, 'div', { class: 'roll-ghost', 'aria-hidden': 'true' });
    var boxEl = h(doc, 'div', { class: 'roll-box', 'aria-hidden': 'true' });

    // ---- two fingers: pinch zooms sideways, moving them scrolls, and a second finger never writes a note.
    // These listeners come first on the grid and keep a second finger's events from the writing ones below.
    var fingers = {};
    var pinch = null;
    function fingerCount() { return Object.keys(fingers).length; }
    function dropGesture() {
      gesture = null;
      if (ghost.parentNode) ghost.parentNode.removeChild(ghost);
      if (boxEl.parentNode) boxEl.parentNode.removeChild(boxEl);
      drawNotes();
    }
    function pair() { var ids = Object.keys(fingers); return [fingers[ids[0]], fingers[ids[1]]]; }
    function midOf(p) { return { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2, d: Math.max(8, Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y)) }; }
    grid.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'touch') return;
      fingers[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (fingerCount() < 2) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      if (pinch || fingerCount() > 2) return;
      if (gesture && gesture.moved) return;   // a note already being dragged goes on with its own finger
      dropGesture();
      closeWhy();
      var m = midOf(pair());
      var rr = scroller.getBoundingClientRect();
      var keysW = keys.getBoundingClientRect().width || 0;
      var gridW = grid.getBoundingClientRect().width || 1;
      pinch = { d: m.d, zoom: zoom, top: scroller.scrollTop, y: m.y, frac: (scroller.scrollLeft + m.x - rr.left - keysW) / gridW, x: m.x };
    }, true);
    grid.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'touch' || !fingers[e.pointerId]) return;
      fingers[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (!pinch) return;
      e.stopImmediatePropagation();
      if (fingerCount() < 2) return;
      var m = midOf(pair());
      var next = Math.max(1, Math.min(ZOOM_MOST, pinch.zoom * m.d / pinch.d));
      scroller.scrollTop = pinch.top - (m.y - pinch.y);
      if (Math.abs(next - zoom) > 0.01) {
        zoom = next;
        applyWidth();
      }
      var rr = scroller.getBoundingClientRect();
      var keysW = keys.getBoundingClientRect().width || 0;
      scroller.scrollLeft = pinch.frac * grid.getBoundingClientRect().width - (m.x - rr.left - keysW);
      measureGrid();
    }, true);
    function liftFinger(e) {
      if (e.pointerType !== 'touch' || !fingers[e.pointerId]) return;
      delete fingers[e.pointerId];
      if (pinch) { e.stopImmediatePropagation(); if (fingerCount() < 2) { pinch = null; showBar(); } }
    }
    grid.addEventListener('pointerup', liftFinger, true);
    grid.addEventListener('pointercancel', liftFinger, true);

    grid.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      closeWhy();
      var s = song();
      var target = e.target.closest ? e.target.closest('.roll-note') : null;
      var step = stepAt(e.clientX);
      // The Rubber: what the press and the drag cross is taken out, in one step of undo, at the lift.
      if (store.state.tool === 'rubber') {
        gesture = { kind: 'rubber', gone: [] };
        rubAt(e);
        if (grid.setPointerCapture) { try { grid.setPointerCapture(e.pointerId); } catch { /* not captured */ } }
        e.preventDefault();
        return;
      }
      // Alt+click takes the note's sound for the notes to come (interaction.md 1.10): in Simple a
      // part is its sound, so the part is chosen. A drag with Alt held still moves freely (1.2).
      if (target && e.altKey) {
        var tp = target.getAttribute('data-part');
        gesture = { kind: 'pickup', part: tp, x: e.clientX, y: e.clientY };
        e.preventDefault();
        return;
      }
      if (target) {
        var part = target.getAttribute('data-part');
        var index = Number(target.getAttribute('data-index'));
        var x = (partsNow()[part] || [])[index];
        if (!x) return;
        // Measured before the selection redraws the notes.
        var r = target.getBoundingClientRect();
        var id = part + ':' + index;
        var mode = ia.how(e, ia.chooseOn());
        if (mode === 'range') {
          // Shift chooses everything from the last chosen note to this one.
          var ranged = ia.pick(orderIds(), chosenIds(), anchorId, id, 'range');
          setChosen(ranged.chosen);
          e.preventDefault();
          return;
        }
        // Several notes go together: the chosen ones when one of them is
        // pressed, or these and this one with Ctrl held (a Ctrl press let go
        // without moving adds this note to the choice or takes it out).
        var group = ui.writeTools.chosen(store.state);
        var inGroup = group.some(function (c) { return c.part === part && c.index === index; });
        if (mode === 'toggle' || (group.length > 1 && inGroup)) {
          var together = inGroup ? group : group.concat([{ part: part, index: index }]);
          if (mode !== 'toggle') sound(part, x);
          gesture = {
            kind: e.clientX >= r.right - EDGE ? 'groupResize' : 'group', toggle: mode === 'toggle' ? id : null,
            part: part, index: index, from: x, grab: step - x.row, startIdx: rowIndexAt(e.clientY),
            picks: together.map(function (c) { var n = (partsNow()[c.part] || [])[c.index]; return { part: c.part, index: c.index, row: n.row, length: n.length, note: n.note }; }),
            dRow: 0, dIdx: 0, dLen: 0, moved: false
          };
          startDrag(e, gesture.kind === 'groupResize' ? 'resize' : 'move');
          if (grid.setPointerCapture) { try { grid.setPointerCapture(e.pointerId); } catch { /* not captured */ } }
          e.preventDefault();
          return;
        }
        store.set({ note: { part: part, index: index }, part: part, selection: [], row: x.row });
        anchorId = id;
        sound(part, x);
        gesture = {
          kind: e.clientX >= r.right - EDGE ? 'resize' : 'move', helps: ui.helpPresses || 0, part: part, index: index, from: x,
          grab: step - x.row, row: x.row, length: x.length, note: x.note, moved: false
        };
        startDrag(e, gesture.kind === 'resize' ? 'resize' : 'move');
      } else {
        if (store.state.tool === 'select' || e.shiftKey) {
          var r0 = grid.getBoundingClientRect();
          // With the Select tool Shift adds to the choice; with the pencil Shift is what draws the box.
          gesture = { kind: 'box', x0: e.clientX, y0: e.clientY, step0: step, row0: rowIndexAt(e.clientY), endStep: step, endRow: rowIndexAt(e.clientY), moved: false, add: e.shiftKey && store.state.tool === 'select', x: e.clientX - r0.left, y: e.clientY - r0.top };
          boxEl.style.display = 'none';
          noteLayer.appendChild(boxEl);
          if (grid.setPointerCapture) { try { grid.setPointerCapture(e.pointerId); } catch { /* not captured */ } }
          e.preventDefault();
          return;
        }
        // While the Drums are written a click on the roll goes back to the
        // melodic part last written and writes there (UIX-023).
        if (store.state.part === 'drums') store.set({ part: store.state.lastPart || 'tune' });
        var rIndex = rowIndexAt(e.clientY);
        var note = rows[rIndex].note;
        var row = model.snapRow(s, step, store.state.snap);
        var part2 = store.state.part === 'drums' ? 'tune' : store.state.part;
        var length = Math.max(1, Math.min(store.state.noteLength, stepsNow() - row));
        if (map && map.at(row, note).state === 'none') { showWhy(part2, row, note, length); return; }
        gesture = { kind: 'draw', helps: ui.helpPresses || 0, part: part2, row: row, length: length, note: note, start: step, moved: false };
        store.set({ row: row });
        place(ghost, row, length, note);
        ghost.style.setProperty('--part', colourOf(part2));
        noteLayer.appendChild(ghost);
      }
      if (grid.setPointerCapture) { try { grid.setPointerCapture(e.pointerId); } catch { /* not captured: moves still arrive on the grid */ } }
      e.preventDefault();
    });

    // A place with no room (the planner's answer) is blocked: the pointer over it says so before
    // any click (UIX-023); a click there explains why and adds nothing.
    grid.addEventListener('pointermove', function (e) {
      if (!gesture) {
        var noRoom = false;
        if (map && rows.length && store.state.part !== 'drums' && !(e.target && e.target.closest && e.target.closest('.roll-note'))) {
          var at = rows[rowIndexAt(e.clientY)];
          if (at) noRoom = map.at(model.snapRow(song(), stepAt(e.clientX), store.state.snap), at.note).state === 'none';
        }
        grid.classList.toggle('no-room', noRoom);
        return;
      }
      var step = stepAt(e.clientX);
      var n = stepsNow();
      var g = gesture;
      if (drag) drag.update(e);
      if (g.kind === 'rubber') { rubAt(e); return; }
      // A group (or one note) carried over a sound in the palette: it stays where it is, and the notes
      // play once in that sound; let go there and they have it (board desktop-150, 158).
      if ((g.kind === 'group' || g.kind === 'move') && !cells()) {
        var onSound = ui.soundPalette.itemAt(doc, e.clientX, e.clientY);
        if (onSound) {
          var carried = g.kind === 'group' ? g.picks.map(function (c) { return { part: c.part, index: c.index }; }) : [{ part: g.part, index: g.index }];
          if (g.onSound !== onSound.id) {
            g.onSound = onSound.id;
            g.moved = true;
            ui.soundPalette.hot(doc, onSound.id);
            previewPicks(carried, onSound.id);
          }
          var entryOver = core.paletteEntry(song(), onSound.id);
          var fitN = SP.fitting(song(), pi(), carried, onSound.id).fits.length;
          if (entryOver) ui.soundPalette.showTip(doc, e.clientX - 250, e.clientY, t(fitN === 1 ? 'spal.drop.one' : 'spal.drop.many', { n: fitN, what: t(fitN === 1 ? 'spal.what.note' : 'spal.what.notes'), sound: entryOver.name }),
            t(fitN === 1 ? 'spal.preview.one' : 'spal.preview.many', { n: fitN, what: t(fitN === 1 ? 'spal.what.note' : 'spal.what.notes'), sound: entryOver.name }), t('spal.hearing', { sound: entryOver.name }));
          return;
        }
        if (g.onSound) { g.onSound = null; ui.soundPalette.hot(doc, null); ui.soundPalette.hideTip(doc); }
      }
      // Snap (shared, 1.12); Alt held: freely.
      var snapTo = drag && drag.free() ? 'off' : store.state.snap;
      if (g.kind === 'pickup') {
        if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > 4) gesture = null;
        return;
      }
      if (g.kind === 'groupResize') {
        // Every chosen note longer or shorter by the same amount, none past the block's end.
        var want = Math.max(1, step - g.from.row + 1) - g.from.length;
        var lo = -Infinity, hi = Infinity;
        g.picks.forEach(function (p) { lo = Math.max(lo, 1 - p.length); hi = Math.min(hi, n - p.row - p.length); });
        g.dLen = Math.max(lo, Math.min(hi, want));
        if (g.dLen !== 0) g.moved = true;
        g.picks.forEach(function (p) {
          var elp = noteLayer.querySelector('.roll-note[data-part="' + p.part + '"][data-index="' + p.index + '"]');
          if (elp) place(elp, p.row, p.length + g.dLen, p.note);
        });
        return;
      }
      if (g.kind === 'box') {
        var gr = grid.getBoundingClientRect();
        if (Math.abs(e.clientX - g.x0) + Math.abs(e.clientY - g.y0) > 3) g.moved = true;
        g.endStep = step;
        g.endRow = rowIndexAt(e.clientY);
        if (g.moved) {
          var x1 = e.clientX - gr.left, y1 = e.clientY - gr.top;
          boxEl.style.display = 'block';
          boxEl.style.left = Math.min(g.x, x1) + 'px';
          boxEl.style.top = Math.min(g.y, y1) + 'px';
          boxEl.style.width = Math.abs(x1 - g.x) + 'px';
          boxEl.style.height = Math.abs(y1 - g.y) + 'px';
        }
        return;
      }
      if (g.kind === 'draw') {
        if (step !== g.start) g.moved = true;
        if (g.moved) g.length = Math.max(1, Math.min(n - g.row, step - g.row + 1));
        place(ghost, g.row, g.length, g.note);
        return;
      }
      if (g.kind === 'group') {
        // How far the group moves is limited by its first and last note and
        // its highest and lowest, so none leaves the block or the roll.
        var minRow = Infinity, maxEnd = 0, minIdx = Infinity, maxIdx = -1;
        g.picks.forEach(function (p) {
          minRow = Math.min(minRow, p.row); maxEnd = Math.max(maxEnd, p.row + p.length);
          var ix = rowOf[p.note];
          if (ix !== undefined) { minIdx = Math.min(minIdx, ix); maxIdx = Math.max(maxIdx, ix); }
        });
        var wantRow = model.snapRow(song(), step - g.grab, snapTo) - g.from.row;
        g.dRow = Math.max(-minRow, Math.min(n - maxEnd, wantRow));
        var wantIdx = rowIndexAt(e.clientY) - g.startIdx;
        g.dIdx = maxIdx < 0 ? 0 : Math.max(-minIdx, Math.min(rows.length - 1 - maxIdx, wantIdx));
        if (g.dRow !== 0 || g.dIdx !== 0) g.moved = true;
        g.picks.forEach(function (p) {
          var elp = noteLayer.querySelector('.roll-note[data-part="' + p.part + '"][data-index="' + p.index + '"]');
          var ix = rowOf[p.note];
          if (elp) place(elp, p.row + g.dRow, p.length, ix === undefined ? p.note : rows[ix + g.dIdx].note);
        });
        return;
      }
      var el = noteLayer.querySelector('.roll-note[data-part="' + g.part + '"][data-index="' + g.index + '"]');
      if (g.kind === 'resize') {
        g.length = Math.max(1, Math.min(n - g.row, step - g.from.row + 1));
      } else {
        var row = Math.max(0, Math.min(n - g.from.length, model.snapRow(song(), step - g.grab, snapTo)));
        g.row = row;
        g.note = rows[rowIndexAt(e.clientY)].note;
      }
      if (g.row !== g.from.row || g.note !== g.from.note || g.length !== g.from.length) g.moved = true;
      if (el) place(el, g.row, g.length, g.note);
    });

    // The notes under the pointer, marked for the Rubber.
    function rubAt(e) {
      var g = gesture;
      var under = doc.elementFromPoint ? doc.elementFromPoint(e.clientX, e.clientY) : null;
      var el = under && under.closest ? under.closest('.roll-note') : null;
      if (!el || !grid.contains(el) || el.classList.contains('ia-rubbed')) return;
      el.classList.add('ia-rubbed');
      g.gone.push({ part: el.getAttribute('data-part'), index: Number(el.getAttribute('data-index')) });
    }
    function endGesture(e) {
      var g = gesture;
      if (g && g.kind === 'rubber') {
        gesture = null;
        if (g.gone.length) {
          var order = g.gone.slice().sort(function (a, b) { return b.index - a.index; });
          editBlock(function (parts) { order.forEach(function (x) { if (parts[x.part]) parts[x.part].splice(x.index, 1); }); });
          store.set({ note: null, selection: [] });
        }
        drawNotes();
        return;
      }
      if (g && g.kind === 'pickup') {
        gesture = null;
        if (g.part && g.part !== store.state.part) store.set({ part: g.part });
        return;
      }
      gesture = null;
      if (drag && e) drag.update(e);
      var copying = !!(drag && drag.copy());
      if (drag) { drag.end(); drag = null; }
      if (ghost.parentNode) ghost.parentNode.removeChild(ghost);
      if (!g) return;
      // A touch long press showed this note's help: the lift changes nothing.
      if (g.helps !== undefined && g.helps !== (ui.helpPresses || 0)) { drawNotes(); return; }
      if (g.onSound) {
        ui.soundPalette.hot(doc, null);
        ui.soundPalette.hideTip(doc);
        var given = g.kind === 'group' ? g.picks.map(function (c) { return { part: c.part, index: c.index }; }) : [{ part: g.part, index: g.index }];
        sayNotice(SP.give(store, pi(), given, g.onSound));
        drawNotes();
        return;
      }
      var s = song();
      if (g.kind === 'box') {
        if (boxEl.parentNode) boxEl.parentNode.removeChild(boxEl);
        var picks = [];
        if (g.moved) {
          picks = ui.writeTools.notesInBox(s, pi(), store.state.hiddenParts, {
            row0: g.step0, row1: g.endStep, note0: rows[g.row0].note, note1: rows[g.endRow].note
          });
        }
        if (g.add) {
          var kept = ui.writeTools.chosen(store.state);
          picks = kept.concat(picks.filter(function (c) {
            return !kept.some(function (d) { return d.part === c.part && d.index === c.index; });
          }));
        }
        if (!g.moved && g.add) return;
        var info = ui.writeTools.describeSelection(s, pi(), picks);
        var chosenNow = { selection: picks.length > 1 ? picks : [], note: picks.length === 1 ? picks[0] : null };
        if (info.part) chosenNow.part = info.part;
        store.set(chosenNow);
        return;
      }
      if (g.kind === 'draw') {
        var added = { row: g.row, length: g.length, note: g.note };
        var index = -1;
        var addedOk = editBlock(function (parts) {
          parts[g.part] = parts[g.part] || [];
          parts[g.part].push(added);
          index = parts[g.part].length - 1;
        });
        if (cells()) {
          if (!addedOk) return;
          index = (partsNow()[g.part] || []).map(function (x) { return x.row; }).indexOf(g.row);
          added = partsNow()[g.part][index];
        }
        var hidden = store.state.hiddenParts;
        var patch = { note: { part: g.part, index: index }, noteLength: g.moved ? g.length : store.state.noteLength };
        if (hidden[g.part]) { var copy = {}; Object.keys(hidden).forEach(function (k) { if (k !== g.part) copy[k] = true; }); patch.hiddenParts = copy; }
        store.set(patch);
        if (!g.moved) justAdded = { part: g.part, index: index, at: Date.now() };
        sound(g.part, added);
        return;
      }
      if (g.kind === 'groupResize') {
        if (!g.moved) { if (g.toggle) toggleChoice(g.toggle); else setChosen([g.part + ':' + g.index]); return; }
        editBlock(function (parts) { g.picks.forEach(function (p) { var x = parts[p.part][p.index]; x.length = p.length + g.dLen; delete x.fill; }); });
        return;
      }
      if (g.kind === 'group') {
        if (!g.moved) {
          if (g.toggle) { toggleChoice(g.toggle); return; }
          store.set({ note: { part: g.part, index: g.index }, part: g.part, selection: [], row: g.from.row });
          anchorId = g.part + ':' + g.index;
          return;
        }
        var landed = g.picks.map(function (p) {
          var ix = rowOf[p.note];
          return { part: p.part, index: p.index, row: p.row + g.dRow, length: p.length, note: ix === undefined ? p.note : rows[ix + g.dIdx].note };
        });
        // A Chords note that would land where there is no room goes back.
        var blocked = landed.filter(function (l) {
          if (l.part !== 'chords') return false;
          return model.roomMap(s, pi(), 'chords', l.length, { leave: { part: 'chords', index: l.index } }).at(l.row, l.note).state === 'none';
        })[0];
        if (blocked) {
          store.set({ notice: t('room.notice', { part: partName('chords'), note: model.noteName(blocked.note, s.key) }) });
          drawNotes();
          return;
        }
        if (copying) {
          // Ctrl held when let go: copies where they were dropped, the notes themselves stay (1.2).
          addNotes(landed.map(function (l) { return { part: l.part, row: l.row, length: l.length, note: l.note }; }));
          return;
        }
        editBlock(function (parts) {
          landed.forEach(function (l) { var x = parts[l.part][l.index]; x.row = l.row; x.note = l.note; delete x.fill; });
        });
        sound(g.part, partsNow()[g.part][g.index]);
        return;
      }
      if (!g.moved) return;
      // A Chords note moved or lengthened into a place with no room goes back.
      if (g.part === 'chords') {
        var m = model.roomMap(s, pi(), 'chords', g.length, { leave: { part: g.part, index: g.index } });
        if (m.at(g.row, g.note).state === 'none') {
          store.set({ notice: t('room.notice', { part: partName(g.part), note: model.noteName(g.note, s.key) }) });
          drawNotes();
          return;
        }
      }
      if (copying && g.kind === 'move') { addNotes([{ part: g.part, row: g.row, length: g.length, note: g.note }]); return; }
      editBlock(function (parts) {
        var x = parts[g.part][g.index];
        x.row = g.row; x.length = g.length; x.note = g.note; delete x.fill;
      });
      if (g.kind === 'resize') store.set({ noteLength: g.length });
      if (g.note !== g.from.note || g.row !== g.from.row) sound(g.part, selected());
    }
    grid.addEventListener('pointerup', endGesture);
    grid.addEventListener('pointercancel', function () {
      if (drag) { drag.end(); drag = null; }
      gesture = null;
      if (ghost.parentNode) ghost.parentNode.removeChild(ghost);
      if (boxEl.parentNode) boxEl.parentNode.removeChild(boxEl);
      drawNotes();
    });

    // ---- no room: why, and what would fit (four-parts.md 3)
    var why = null;
    var picked = null;     // the dashed ring round the place that was tapped (boards tablet-22, phone-29)
    function closeWhy() {
      if (why && why.parentNode) why.parentNode.removeChild(why);
      why = null;
      if (picked && picked.parentNode) picked.parentNode.removeChild(picked);
      picked = null;
    }
    // How it fits, as a card over the roll for the chord note chosen (a button on a tablet or phone).
    var fitsCard = null;
    function openFits(from) {
      if (fitsCard && fitsCard.isOpen()) { fitsCard.close(true); return; }
      // From the phone's More menu the card hangs from More (the key's row is not shown there).
      var anchor = from && from.nodeType === 1 ? from : fitsButton;
      fitsCard = ui.popover(anchor, {
        role: 'dialog', label: t('fit.title'), align: 'right', cls: 'room-key-card fits-card',
        build: function () {
          var sel = store.state.note;
          var title = h(doc, 'strong', { text: t('fit.title') });
          // On a phone the key row has no room for "Tune, Bass and Drums always have room": it is said here.
          var always = store.state.layoutClass === 'phone' ? [h(doc, 'p', { class: 'fits-always', text: t('room.always') })] : [];
          if (!sel || sel.part !== 'chords' || !partsNow().chords || !partsNow().chords[sel.index]) {
            return [title, h(doc, 'p', { text: t('map.fit-pick') })].concat(always);
          }
          var x = partsNow().chords[sel.index];
          drawFits(song(), x, sel.index);
          return [title].concat(Array.prototype.slice.call(fitsLines.childNodes).map(function (n) { return n.cloneNode(true); }), always);
        }
      });
    }
    function showWhy(part, row, note, length) {
      var s = song();
      var name = model.noteName(note, s.key);
      store.set({ notice: t('room.notice', { part: partName(part), note: name }) });
      var ideas = model.suggestions(s, pi(), part, row, note, length);
      // The click a touch sends after the tap can land on the sheet that has just opened under the finger.
      var openedAt = store.state.layoutClass === 'desktop' ? 0 : Date.now();
      var buttons = ideas.map(function (idea) {
        var label = idea.kind === 'later'
          ? (idea.steps === 1 ? t('room.later.one') : t('room.later', { n: idea.steps }))
          : (length - idea.length === 1 ? t('room.shorter.one') : t('room.shorter', { n: length - idea.length }));
        return h(doc, 'button', {
          class: 'button room-fix', type: 'button', 'data-help': 'room.fix', text: label,
          on: {
            click: function () {
              if (Date.now() - openedAt < 400) return;
              var at = idea.kind === 'later' ? idea.row : row;
              var added = { row: at, length: idea.length, note: note };
              var index = -1;
              editBlock(function (parts) { parts[part] = parts[part] || []; parts[part].push(added); index = parts[part].length - 1; });
              store.set({ note: { part: part, index: index }, notice: '' });
              sound(part, added);
              closeWhy();
            }
          }
        });
      });
      var titleText = t('room.title', { part: partName(part), note: name });
      why = h(doc, 'div', { class: 'room-why', role: 'dialog', 'aria-label': titleText, 'data-help': 'room.why' }, [
        h(doc, 'span', { class: 'room-why-handle touch-only', 'aria-hidden': 'true' }),
        h(doc, 'div', { class: 'room-why-title' }, [ui.icon(doc, 'warn', 13), h(doc, 'span', { text: titleText })]),
        h(doc, 'p', { text: ideas.length ? t('room.why', { parts: t('room.parts') }) : t('room.nothing-fits') })
      ].concat(buttons).concat([
        h(doc, 'button', { class: 'button room-why-close touch-only', type: 'button', 'data-help': 'touch.close', text: t('touch.close'), on: { click: function () { closeWhy(); } } })
      ]));
      picked = h(doc, 'div', {
        class: 'room-pick', 'aria-hidden': 'true',
        style: 'left: ' + (100 * row / stepsNow()) + '%; width: ' + (100 * length / stepsNow()) + '%; top: ' + (rowOf[note] * rowH()) + 'px; height: ' + rowH() + 'px'
      });
      marks.appendChild(picked);
      element.appendChild(why);
      var hostBox = element.getBoundingClientRect();
      if (store.state.layoutClass === 'phone') { why.style.left = ''; why.style.top = ''; }
      else {
        // Beside the place tapped (to its right, or its left at the screen edge), kept inside the stage.
        var ring = picked.getBoundingClientRect();
        var left = ring.right - hostBox.left + 10;
        if (left + why.offsetWidth > hostBox.width - 8) left = ring.left - hostBox.left - why.offsetWidth - 10;
        why.style.left = Math.max(8, left) + 'px';
        why.style.top = Math.max(8, Math.min(ring.top - hostBox.top - 8, hostBox.height - why.offsetHeight - 8)) + 'px';
      }
      if (buttons[0]) buttons[0].focus();
    }
    doc.addEventListener('pointerdown', function (e) { if (why && !why.contains(e.target) && !grid.contains(e.target)) closeWhy(); });

    // Esc closes the why box before anything else; Delete, Backspace and Esc
    // on the chosen notes are the shared layer's (interact.js; adapter below).
    doc.addEventListener('keydown', function (e) {
      var tag = e.target && e.target.tagName;
      if (e.key === 'Escape' && why && tag !== 'INPUT') { closeWhy(); e.preventDefault(); }
    });
    function deleteNote() {
      var picks = ui.writeTools.chosen(store.state);
      if (!picks.length) return;
      // Highest index first, so each removal leaves the others where they were.
      var order = picks.slice().sort(function (a, b) { return b.index - a.index; });
      editBlock(function (parts) { order.forEach(function (sel) { parts[sel.part].splice(sel.index, 1); }); });
      store.set({ note: null, selection: [] });
    }

    // ---- keyboard editing. The roll is one Tab stop. With it focused the arrows move a cursor;
    // Enter chooses the note under the cursor or adds one there. With a note focused the arrows
    // move it, Shift with Left or Right changes its length, Page Up and Page Down choose the
    // previous and next note, Enter plays it, Delete takes it out and Escape lets it go and goes back to the
    // roll. Every change is one step of undo, as with the pointer.
    function visibleNotes() {
      var list = [];
      var p = partsNow();
      melodic().forEach(function (part) {
        if (store.state.hiddenParts[part]) return;
        (p[part] || []).forEach(function (x, index) { list.push({ part: part, index: index, x: x }); });
      });
      list.sort(function (a, b) { return a.x.row - b.x.row || b.x.note - a.x.note; });
      return list;
    }
    function noteEl(part, index) { return noteLayer.querySelector('.roll-note[data-part="' + part + '"][data-index="' + index + '"]'); }
    function where(row, note, length) {
      var per = model.stepsPerBar(song());
      var text = t('note.starts', { bar: Math.floor(row / per) + 1, step: (row % per) + 1 });
      return model.noteName(note, song().key) + ' · ' + text + (length ? ' · ' + steps(length) : '');
    }
    function say(text) { live.textContent = ''; live.textContent = text; }
    function showCursor() {
      // A cursor that is not yet anywhere starts at the highest note; one pushed past the first or last row stays on it.
      if (kb.idx === null) { kb.idx = rowOf[firstNote()] || 0; }
      kb.row = Math.max(0, Math.min(stepsNow() - 1, kb.row));
      kb.idx = Math.max(0, Math.min(rows.length - 1, kb.idx));
      kbCursor.hidden = false;
      place(kbCursor, kb.row, 1, rows[kb.idx].note);
      if (kbCursor.scrollIntoView) kbCursor.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      // The whole row in view, not only the cursor inside it: the top and bottom rows of the range are reachable by the keys.
      var rowTop = grid.offsetTop + kb.idx * rowH();
      if (rowTop < scroller.scrollTop) scroller.scrollTop = rowTop;
      else if (rowTop + rowH() > scroller.scrollTop + scroller.clientHeight) scroller.scrollTop = rowTop + rowH() - scroller.clientHeight;
      say(where(kb.row, rows[kb.idx].note));
    }
    grid.addEventListener('focus', function () { if (doc.activeElement === grid) showCursor(); });
    grid.addEventListener('blur', function () { kbCursor.hidden = true; });
    grid.addEventListener('pointerleave', function () { grid.classList.remove('no-room'); });
    // Choosing a note by focus (a key, or a script) chooses it for the panel too.
    noteLayer.addEventListener('focusin', function (e) {
      var el = e.target && e.target.closest ? e.target.closest('.roll-note') : null;
      if (!el) return;
      kbCursor.hidden = true;
      var part = el.getAttribute('data-part');
      var index = Number(el.getAttribute('data-index'));
      var cur = store.state.note;
      var x = (partsNow()[part] || [])[index];
      if (!x) return;
      kb.row = x.row;
      kb.idx = rowOf[x.note] === undefined ? kb.idx : rowOf[x.note];
      // A note already in a choice of several (a right click focuses it) keeps the choice.
      var inChoice = store.state.selection.some(function (c) { return c.part === part && c.index === index; });
      if (!inChoice && (!cur || cur.part !== part || cur.index !== index || store.state.selection.length)) {
        store.set({ note: { part: part, index: index }, part: part, selection: [], row: x.row });
      }
      say(where(x.row, x.note, x.length));
    });
    grid.addEventListener('keydown', function (e) {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      var onNote = e.target && e.target.classList && e.target.classList.contains('roll-note') ? e.target : null;
      if (e.target !== grid && !onNote) return;
      var unit = model.snapSize(song(), store.state.snap);
      var key = e.key;
      var dx = key === 'ArrowRight' ? unit : (key === 'ArrowLeft' ? -unit : 0);
      var dy = key === 'ArrowDown' ? 1 : (key === 'ArrowUp' ? -1 : 0);
      if (onNote) {
        var part = onNote.getAttribute('data-part');
        var index = Number(onNote.getAttribute('data-index'));
        var x = (partsNow()[part] || [])[index];
        if (!x) return;
        // Arrows move the chosen notes, Shift changes length or octave: the shared layer's keys (1.4).
        // A note reached by Page Up or Page Down is chosen first.
        if (dx || dy) { if (chosenIds().indexOf(part + ':' + index) === -1) setChosen([part + ':' + index]); return; }
        if (e.shiftKey) return;
        if (key === 'PageUp' || key === 'PageDown') {
          e.preventDefault();
          var all = visibleNotes();
          var pos = -1;
          all.forEach(function (c, i) { if (c.part === part && c.index === index) pos = i; });
          var next = all[pos + (key === 'PageDown' ? 1 : -1)];
          if (next) { var el = noteEl(next.part, next.index); if (el) el.focus(); }
          return;
        }
        if (key === 'Enter') { e.preventDefault(); sound(part, x); return; }
        // Escape lets the choice go (1.1) and goes back to the roll at the note's place, so
        // the arrows move the cursor again instead of the note.
        if (key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          kb.row = x.row; kb.idx = rowOf[x.note];
          // Focus first: a redraw keeps focus on a focused note, and focusing a note chooses it.
          grid.focus();
          if (chosenIds().length) setChosen([]);
          return;
        }
        return;
      }
      // The roll itself. The note keys follow the Keys choice (UIX-042) through the one input path (interact.js);
      // while recording, the recorder takes them.
      var does = ui.interact.noteDoes(store.state, 'roll');
      if ((does === 'sound' || does === 'write') && !e.repeat) {
        var typedNote = ui.interact.noteOfKey(e, store.state.octave);
        if (typedNote !== null) { e.preventDefault(); keyNote(typedNote, does); return; }
      }
      // With notes chosen the arrows are theirs (the shared layer's, 1.4).
      if (e.shiftKey) return;
      if ((dx || dy) && ui.writeTools.chosen(store.state).length) return;
      if (dx || dy) {
        e.preventDefault();
        kb.row += dx; kb.idx = (kb.idx === null ? rowOf[firstNote()] || 0 : kb.idx) + dy;
        showCursor();
        return;
      }
      if (key === 'Home' || key === 'End') {
        e.preventDefault();
        kb.row = key === 'Home' ? 0 : stepsNow() - 1;
        showCursor();
        return;
      }
      if (key === 'PageUp' || key === 'PageDown') {
        e.preventDefault();
        var bar = model.stepsPerBar(song());
        kb.row = (Math.floor(kb.row / bar) + (key === 'PageDown' ? 1 : -1)) * bar;
        showCursor();
        return;
      }
      if (key !== 'Enter') return;
      e.preventDefault();
      if (kb.idx === null || !rows[kb.idx]) showCursor();
      var cell = rows[kb.idx].note;
      var hit = visibleNotes().filter(function (c) { return c.x.note === cell && c.x.row <= kb.row && kb.row < c.x.row + c.x.length; })[0];
      if (hit) { var found = noteEl(hit.part, hit.index); if (found) found.focus(); return; }
      addAtCursor(cell, true);
    });
    // Nothing there: add a note at the cursor, if the part being edited may have one at this place. Returns true when it did.
    function addAtCursor(cell, focusIt) {
      if (store.state.part === 'drums') store.set({ part: store.state.lastPart || 'tune' });
      var addPart = store.state.part;
      var len = Math.max(1, Math.min(store.state.noteLength, stepsNow() - kb.row));
      if (map && map.at(kb.row, cell) && map.at(kb.row, cell).state === 'none') {
        store.set({ notice: t('room.notice', { part: partName(addPart), note: model.noteName(cell, song().key) }) });
        return false;
      }
      var added = { row: kb.row, length: len, note: cell };
      var made = -1;
      editBlock(function (parts) {
        parts[addPart] = parts[addPart] || [];
        parts[addPart].push(added);
        made = parts[addPart].length - 1;
      });
      var patch = { note: { part: addPart, index: made } };
      var hidden = store.state.hiddenParts;
      if (hidden[addPart]) { var copy = {}; Object.keys(hidden).forEach(function (k) { if (k !== addPart) copy[k] = true; }); patch.hiddenParts = copy; }
      store.set(patch);
      sound(addPart, added);
      if (focusIt) { var fresh = noteEl(addPart, made); if (fresh) fresh.focus(); }
      return true;
    }
    // The Keys choice (UIX-042) for the computer's note keys with the roll focused: Try out plays the note, Write puts it
    // at the cursor (the same note as Enter adds there) and moves the cursor on by Step. Recording has its own keys.
    // A note given to the roll: does is the one input path's answer, 'sound' or 'write'.
    function keyNote(note, does) {
      if (kb.idx === null) kb.idx = rowOf[firstNote()] || 0;
      if (does !== 'write') { playKey(store.state.part === 'drums' ? (store.state.lastPart || 'tune') : store.state.part, { note: note, length: 1 }); return; }
      if (rowOf[note] === undefined) { store.set({ notice: t('room.notice', { part: partName(store.state.part === 'drums' ? (store.state.lastPart || 'tune') : store.state.part), note: model.noteName(note, song().key) }) }); return; }
      kb.idx = rowOf[note];
      var wrote = addAtCursor(note, false);
      if (wrote) kb.row = Math.min(stepsNow() - 1, kb.row + Math.max(1, store.state.step));
      showCursor();
    }

    // A note with no focus of its own (a MIDI keyboard) comes here while the roll has the focus or had it last.
    ui.interact.takeNotes({ screen: 'roll', element: scroller, on: keyNote });

    // ---- the interaction standard's shared layer (interact.js; interaction.md 1.1 to 1.4)
    var ia = ui.interact;
    var anchorId = null;   // where a Shift range starts
    var drag = null;       // the common part of the drag going on
    function startDrag(e, kind) {
      drag = ia.beginDrag({ kind: kind, copies: kind === 'move', cancel: function () {
        drag = null;
        gesture = null;
        if (ghost.parentNode) ghost.parentNode.removeChild(ghost);
        if (boxEl.parentNode) boxEl.parentNode.removeChild(boxEl);
        drawNotes();
      } });
      drag.update(e);
    }
    function idOf(c) { return c.part + ':' + c.index; }
    function fromId(id) { var i = id.lastIndexOf(':'); return { part: id.slice(0, i), index: Number(id.slice(i + 1)) }; }
    function orderIds() { return visibleNotes().map(idOf); }
    function chosenIds() { return ui.writeTools.chosen(store.state).map(idOf); }
    function setChosen(ids) {
      var picks = ids.map(fromId);
      var patch = { selection: picks.length > 1 ? picks : [], note: picks.length === 1 ? picks[0] : null };
      var info = ui.writeTools.describeSelection(song(), pi(), picks);
      if (info.part) patch.part = info.part;
      if (picks.length === 1) { var n1 = (partsNow()[picks[0].part] || [])[picks[0].index]; if (n1) patch.row = n1.row; }
      store.set(patch);
    }
    function toggleChoice(id) {
      var next = ia.pick(orderIds(), chosenIds(), anchorId, id, 'toggle');
      anchorId = next.anchor;
      setChosen(next.chosen);
    }
    // Adds notes ({ part, row, length, note }) as one undo step and chooses
    // them. A note past the block's end, on top of the same note, or a
    // Chords note where there is no room is left out.
    function addNotes(list) {
      var n = stepsNow(), s = song();
      var keep = list.filter(function (a) {
        if (a.row < 0 || a.length < 1 || a.row >= n) return false;
        a.length = Math.min(a.length, n - a.row);
        if ((partsNow()[a.part] || []).some(function (x) { return x.row === a.row && x.note === a.note; })) return false;
        return !(a.part === 'chords' && model.roomMap(s, pi(), 'chords', a.length).at(a.row, a.note).state === 'none');
      });
      if (!keep.length) return false;
      var made = [];
      editBlock(function (parts) {
        keep.forEach(function (a) {
          parts[a.part] = parts[a.part] || [];
          var made1 = { row: a.row, length: a.length, note: a.note };
          // A note copied with its own sound keeps it where the palette still holds it.
          if (a.sound !== undefined && core.paletteEntry(song(), a.sound) && core.paletteEntry(song(), a.sound).kind === 'tone' && a.part !== 'drums') made1.sound = a.sound;
          parts[a.part].push(made1);
          made.push({ part: a.part, index: parts[a.part].length - 1 });
        });
      });
      setChosen(made.map(idOf));
      sound(keep[0].part, keep[0]);
      return true;
    }
    function chosenNotes() {
      return ui.writeTools.chosen(store.state).map(function (c) { var x = (partsNow()[c.part] || [])[c.index]; return x ? { part: c.part, index: c.index, x: x } : null; }).filter(Boolean);
    }
    // Pasted notes go into the part the user has chosen, not the part they were copied from (EDT-026, 'Where a
    // paste lands'); with the drums chosen, the part last written in.
    function partFor() { return cells() ? store.state.part : (store.state.part === 'drums' ? (store.state.lastPart || 'tune') : store.state.part); }
    function pasteAt(notes, row) {
      return addNotes(notes.map(function (n) { var m = { part: partFor(), row: row + n.row, length: n.length, note: n.note }; if (n.sound !== undefined && n.part === m.part) m.sound = n.sound; return m; }));
    }
    // Moves the chosen notes by a change of row and of note, as one step;
    // nothing moves if any would leave the block.
    function shiftChosen(dRow, dLen) {
      var list = chosenNotes();
      if (!list.length) return false;
      var n = stepsNow();
      var ok = list.every(function (c) { var len = c.x.length + dLen; return c.x.row + dRow >= 0 && len >= 1 && c.x.row + dRow + len <= n; });
      if (!ok) return false;
      editBlock(function (parts) { list.forEach(function (c) { var x = parts[c.part][c.index]; x.row += dRow; x.length += dLen; delete x.fill; }); });
      if (list.length === 1) {
        if (dLen) { store.set({ noteLength: list[0].x.length + dLen }); say(steps(list[0].x.length + dLen)); }
        sound(list[0].part, partsNow()[list[0].part][list[0].index]);
      }
      return true;
    }
    // Zoom (1.7): the pair, Fit and Zoom to the choice in the tool row; Ctrl+wheel at the pointer;
    // Ctrl+Shift+wheel the rows; the roll keeps its own pinch.
    ia.attachZoom('simple-roll', {
      scroller: scroller, axis: 'x', min: 0.25, max: ZOOM_MOST * 2, ownPinch: true,
      get: function () { return zoom; },
      set: function (z) { zoom = z; applyWidth(); measureGrid(); placeRuler(); },
      // The whole block in view: one bar is the view's width while paged.
      fitZoom: function () { return paged() ? 1 / Math.max(1, model.bars(song(), pi())) : viewWidth() / Math.max(stepsNow() * MIN_STEP_W, viewWidth()); },
      lead: function () { return keys.getBoundingClientRect().width || 0; },
      across: function (f) {
        var next = Math.max(0.5, Math.min(2.5, rowScale * f));
        if (next === rowScale) return;
        var mid = (scroller.scrollTop + scroller.clientHeight / 2) / Math.max(1, rowH());
        rowScale = next;
        drawRoll();
        scroller.scrollTop = Math.max(0, mid * rowH() - scroller.clientHeight / 2);
      }
    });
    ia.register('simple-roll', {
      root: grid, axis: 'x', drawsOnClick: true,
      // The chosen notes' steps, for Play the choice (1.6).
      span: function () {
        var p = partsNow(), lo = Infinity, hi = -Infinity;
        ui.writeTools.chosen(store.state).forEach(function (c) { var x = (p[c.part] || [])[c.index]; if (x) { lo = Math.min(lo, x.row); hi = Math.max(hi, x.row + (x.length || 1) - 1); } });
        if (!(lo <= hi)) return null;
        var last = stepsNow() - 1;
        return { fromPosition: store.state.position, fromRow: lo, toPosition: store.state.position, toRow: Math.min(hi, last) };
      },
      probe: function () {
        return {
          axis: 'x', unit: model.snapSize(song(), store.state.snap), step: grid.getBoundingClientRect().width / Math.max(1, stepsNow()),
          items: visibleNotes().map(function (c) { return { id: idOf(c), t: c.x.row, p: c.x.note, len: c.x.length }; }),
          chosen: chosenIds()
        };
      },
      selectAll: function () { var all = orderIds(); anchorId = all[0] || null; setChosen(all); },
      choose: function (ids) { setChosen(ids); },
      clear: function () {
        if (!chosenIds().length || store.state.recording !== null) return false;
        store.set({ selection: [], note: null });
        return true;
      },
      copy: function () {
        var list = chosenNotes();
        if (!list.length) return null;
        var first = Math.min.apply(null, list.map(function (c) { return c.x.row; }));
        return { kind: 'notes', data: { notes: list.map(function (c) { var n = { part: c.part, row: c.x.row - first, length: c.x.length, note: c.x.note }; if (c.x.sound !== undefined) n.sound = c.x.sound; return n; }) } };
      },
      // At the keyboard cursor when it is shown; else straight after the
      // chosen notes; else at the step last clicked (1.3).
      paste: function (c) {
        var notes = ia.notesOf(c);
        if (!notes || !notes.length) return false;
        var list = chosenNotes();
        var at = !kbCursor.hidden && doc.activeElement === grid ? kb.row
          : (list.length ? Math.max.apply(null, list.map(function (x) { return x.x.row + x.x.length; })) : store.state.row || 0);
        return pasteAt(notes, at);
      },
      remove: function () { if (!chosenIds().length) return false; deleteNote(); return true; },
      duplicate: function () {
        var list = chosenNotes();
        if (!list.length) return false;
        var first = Math.min.apply(null, list.map(function (c) { return c.x.row; }));
        var end = Math.max.apply(null, list.map(function (c) { return c.x.row + c.x.length; }));
        return addNotes(list.map(function (c) { var n = { part: c.part, row: c.x.row + (end - first), length: c.x.length, note: c.x.note }; if (c.x.sound !== undefined) n.sound = c.x.sound; return n; }));
      },
      nudge: function (by) { return shiftChosen(by * model.snapSize(song(), store.state.snap), 0); },
      length: function (by) { return shiftChosen(0, by * model.snapSize(song(), store.state.snap)); },
      pitch: function (by, unit) { if (!chosenIds().length) return false; writeTools.move(by, unit); return true; },
      openMenu: function () {
        var list = chosenNotes();
        if (!list.length) return false;
        var el = noteEl(list[0].part, list[0].index);
        if (!el) return false;
        openNoteMenu({ el: el, part: list[0].part, index: list[0].index }, null);
        return true;
      }
    });

    // ---- each item's own menu and its double click (interaction.md 1.5, section 2): a note, an
    // empty step. Right click, long press, the Menu key; Simple's words.
    var justAdded = null;     // the note a click on an empty step just added: a double click there adds, not removes
    function noteAtPress(target, e) {
      var el = target && target.closest ? target.closest('.roll-note') : null;
      if (el && grid.contains(el)) return { el: el, part: el.getAttribute('data-part'), index: Number(el.getAttribute('data-index')) };
      if (!e || !e.clientX || !rows.length) return null;
      var row = stepAt(e.clientX), note = rows[rowIndexAt(e.clientY)].note;
      var hit = visibleNotes().filter(function (c) { return c.x.note === note && c.x.row <= row && row < c.x.row + c.x.length; })[0];
      if (hit) return { el: noteEl(hit.part, hit.index), part: hit.part, index: hit.index };
      return { el: grid, empty: true, row: model.snapRow(song(), row, store.state.snap) };
    }
    function chooseNote(c) {
      if (chosenIds().indexOf(c.part + ':' + c.index) !== -1) return;
      var x = (partsNow()[c.part] || [])[c.index];
      if (!x) return;
      anchorId = c.part + ':' + c.index;
      store.set({ note: { part: c.part, index: c.index }, part: c.part, selection: [], row: x.row });
    }
    // Make a sound from these (SND-029): the chosen notes, one after another, as one looping sound.
    function makeFromChosen() {
      var list = chosenNotes();
      if (!list.length) return;
      ia.soundTool('fromNotes', {
        doc: doc, store: store, view: 'simple', partName: nameOf(list[0].part),
        items: list.map(function (c) { return { note: c.x.note, row: c.x.row, length: c.x.length, level: c.x.loudness === undefined ? 15 : c.x.loudness, part: c.part }; })
      });
    }
    function openNoteMenu(c, at) {
      if (c.empty) {
        var clip = ia.latest();
        var notes = ia.notesOf(clip);
        ia.openItemMenu(grid, {
          view: 'simple-roll', edit: false, at: at, words: 'simple', help: grid,
          own: [
            { key: 'menu.item.edit.paste', cmd: 'paste-here', run: notes && notes.length ? function () { pasteAt(notes, c.row); } : null },
            { key: 'edit.select-all', run: visibleNotes().length ? function () { ia.command('selectAll', 'simple-roll'); } : null }
          ],
          play: ia.playRows({ view: 'simple-roll', here: { position: store.state.position, row: c.row } })
        });
        return;
      }
      chooseNote(c);
      var x = (partsNow()[c.part] || [])[c.index];
      if (!x) return;
      var el = noteEl(c.part, c.index) || c.el;
      var one = chosenIds().length === 1;
      ia.openItemMenu(el, {
        view: 'simple-roll', at: at, words: 'simple',
        own: [
          { key: 'note.loudness', run: one ? function () { setSheet(true); loud.focus(); } : null },
          { key: 'note.length.shorter', run: one && x.length > 1 ? function () { changeLength(-1); } : null },
          { key: 'note.length.longer', run: one ? function () { changeLength(1); } : null },
          // An imported song's note has no Movement buttons: its own effect, with Take it off, stands in.
          { key: 'roll.movement', run: !one ? null : cells() ? (x.effect ? function () { setSheet(true); takeOff.focus(); } : null)
            : moveButtons.length ? function () { setSheet(true); moveButtons[0].focus(); } : null },
          { key: 'spal.menu.sound', run: !cells() ? function () { ui.soundPalette.openSoundMenu(el, store, pi(), chosenPicks(), at, { hear: hearEntry, openSounds: openSoundsStage }); } : null },
          { key: 'fromnotes.menu', run: !cells() ? makeFromChosen : null },
          { key: 'pick.sound', run: store.state.part !== c.part ? function () { store.set({ part: c.part }); } : null }
        ],
        play: ia.playRows({ view: 'simple-roll', here: { position: store.state.position, row: x.row } })
      });
    }
    ia.attachMenus(grid, {
      view: 'simple-roll', pressDouble: true,
      itemAt: noteAtPress,
      menu: function (c, e) {
        openNoteMenu(c, e && e.clientX ? { x: e.clientX, y: e.clientY } : null);
        return null;
      },
      // A double click on a note takes it out; on an empty step it adds a note, as a click
      // (whose note the double click then finds under the pointer, and keeps).
      main: function (c) {
        if (c.empty) return false;
        if (justAdded && justAdded.part === c.part && justAdded.index === c.index && Date.now() - justAdded.at < 800) { justAdded = null; return false; }
        store.set({ note: { part: c.part, index: c.index }, part: c.part, selection: [] });
        deleteNote();
        return true;
      },
      current: function () {
        var list = chosenNotes();
        return list.length ? { el: noteEl(list[0].part, list[0].index), part: list[0].part, index: list[0].index } : null;
      }
    });

    // ---- the drum grid under the roll (slice 4), its steps lined up with the roll's
    var drums = ui.createDrumGrid(doc, store, {
      sound: o.soundDrums || function () {}, editBlock: editBlock, host: element
    });
    // ---- the chord row over the roll (slice 4b), its bars lined up with the roll's
    var backing = null;
    var chords = ui.createChordTrack(doc, store, {
      soundParts: o.soundParts || function () {},
      openSelector: function (bar, half) { if (backing) backing.openSelector(bar, half); }
    });
    backing = ui.createBacking(doc, store, { chords: chords, root: function () { return doc.getElementById('app') || doc.body; } });
    // In the tablet's Write bar the Backing button is an item of the row, the last to leave (fold-orders.js).
    ui.foldMark(backing.line, 'backing');
    // ---- the tempo changes of the block, flags above the roll (simple-mode.md 2.3)
    var flags = ui.createTempoFlags(doc, store);
    var leftNow = 0, viewNow = 0, gridNow = 0;   // the roll's scroll and sizes, kept for following
    // A hand move while the song plays pauses following (UIX-028): the wheel, the scroll bar, two fingers,
    // or a finger on the keys. One finger on the grid draws, which is an edit and does not pause it.
    ui.onHandScroll(scroller, function () { ui.pauseFollow(store); }, { touch: function (e) { return (e.touches && e.touches.length > 1) || keys.contains(e.target); } });
    scroller.addEventListener('scroll', function () { leftNow = scroller.scrollLeft; drums.scrollTo(scroller.scrollLeft); chords.scrollTo(scroller.scrollLeft); flags.scrollTo(scroller.scrollLeft); rollBar.place(); drumBar.place(); pinDrums(); });
    function measureGrid() { var w = grid.getBoundingClientRect().width; gridNow = w; viewNow = viewWidth(); leftNow = scroller.scrollLeft; if (w) { drums.setWidth(w); chords.setWidth(w); flags.setWidth(w); } }
    if (typeof window.ResizeObserver === 'function') {
      new window.ResizeObserver(function () { measureGrid(); drawLoop(); fitDrumNames(); rollBar.redraw(); drumBar.redraw(); }).observe(grid);
      new window.ResizeObserver(function () { if (paged()) { applyWidth(); showBar(); } viewNow = viewWidth(); placeRuler(); pinDrums(); }).observe(scroller);
    }

    // On a phone the selected note is a strip at the foot of Write, under a
    // hint line (board phone-08); the rest of the Selected note panel is the
    // sheet. Sideways the strip shows only while something is chosen.
    var phoneHint = h(doc, 'p', { class: 'phone-hint' });
    var stripTitle = h(doc, 'span', { class: 'strip-title', text: t('roll.selected') });
    var stripValue = h(doc, 'span', { class: 'strip-value' });
    var stripInfo = h(doc, 'span', { class: 'strip-info' }, [stripTitle, stripValue]);
    function stripButton(cls, label, text, run) {
      return h(doc, 'button', { class: 'button strip-button ' + cls, type: 'button', 'aria-label': label, title: label, 'data-help': 'simple.shorter', on: { click: run } },
        text ? [h(doc, 'span', { text: text })] : [ui.icon(doc, 'close', 16)]);
    }
    var stripShorter = stripButton('strip-shorter', t('note.shorter'), t('note.shorter'), function () { changeLength(-1); });
    var stripLonger = stripButton('strip-longer', t('note.longer'), t('note.longer'), function () { changeLength(1); });
    var stripClose = stripButton('strip-close', t('touch.close'), '', function () { store.set({ note: null, selection: [] }); });
    var phoneStrip = h(doc, 'div', { class: 'phone-strip', role: 'group', 'aria-label': t('roll.selected'), 'data-help': 'roll.selected' }, [stripInfo, stripShorter, stripLonger, stripClose]);
    var phoneNote = h(doc, 'div', { class: 'phone-note' }, [phoneHint, phoneStrip]);
    function drawStrip(state, x) {
      var s = state.song;
      var count = state.selection.length;
      phoneHint.textContent = t(s.scaleLock === true ? 'touch.hint-locked' : 'touch.hint');
      var ownHere = x && !cells() && x.sound !== undefined ? core.paletteEntry(s, x.sound) : null;
      stripValue.textContent = ownHere ? t('spal.strip', { note: model.noteName(x.note, s.key), sound: ownHere.name, part: nameOf(state.note.part), usual: ui.soundPaletteModel.partSoundName(s, state.note.part) }) : x ? t('touch.note-value', { note: model.noteName(x.note, s.key), length: t('notetime.length', { steps: steps(x.length), length: noteTime(x, state.note && state.note.part || state.part).length }) })
        : (count ? t('tools.selected', { n: count }) : t('touch.note-none'));
      phoneStrip.classList.toggle('empty', !x && !count);
      stripShorter.disabled = !x;
      stripLonger.disabled = !x;
      stripClose.disabled = !x && !count;
    }

    // ---- an imported song's part buttons and drum line (imported-songs.md 3.3 and 4.5)
    var cellChips = h(doc, 'div', { class: 'part-chips cell-chips', role: 'group', 'aria-label': t('part.chips') });
    var cellChipsFor = '';
    var partChipsEl = bar.querySelector('.part-chips');
    ui.foldMark(cellChips, 'chips');
    partChipsEl.parentNode.insertBefore(cellChips, partChipsEl.nextSibling);
    function drawCellChips(state) {
      var c = cells();
      var keys = c ? c.list.map(function (p) { return p.key + '=' + nameOf(p.key); }).join('|') : '';
      if (keys !== cellChipsFor) {
        cellChipsFor = keys;
        ui.clear(cellChips);
        (c ? c.list : []).forEach(function (p) {
          cellChips.appendChild(h(doc, 'button', {
            class: 'part-chip cell-chip', type: 'button', 'data-part': p.key, 'data-help': 'chips.pick', style: '--part: ' + colourOf(p.key),
            on: { click: function () { if (store.state.part !== p.key) store.set({ part: p.key, note: null, selection: [] }); } }
          }, [h(doc, 'span', { class: 'chip-tick', 'aria-hidden': 'true' }, [ui.icon(doc, 'tick', 12)]), h(doc, 'span', { class: 'chip-dot', 'aria-hidden': 'true' }),
            h(doc, 'span', { class: 'chip-words' }, [h(doc, 'span', { class: 'chip-name', text: nameOf(p.key) }), h(doc, 'span', { class: 'chip-channel', 'data-ch': '', 'data-help': 'channel.part' })])]));
        });
      }
      Array.prototype.forEach.call(cellChips.children, function (b) {
        var on = b.getAttribute('data-part') === state.part;
        b.setAttribute('aria-pressed', String(on));
        b.classList.toggle('editing', on);
        setChannel(b, CP.channelOf(b.getAttribute('data-part')), state.song);
        if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
      });
      cellChips.hidden = !c;
      partChipsEl.hidden = !!c;
    }
    // The part that holds most of the song's drum hits.
    function drumPart() {
      var c = cells();
      var best = null;
      (c ? c.list : []).forEach(function (p) { if (p.counts.drums && (!best || p.counts.drums > best.counts.drums)) best = p; });
      return best;
    }
    var drumLineText = h(doc, 'span', { class: 'imported-drums-text', text: t('imported.drums-inside') });
    var drumLineButton = h(doc, 'button', { class: 'button imported-drums-show', type: 'button', 'data-help': 'imported.show-part', on: { click: function () { var p = drumPart(); if (p) store.set({ part: p.key, note: null, selection: [] }); } } });
    var drumLine = h(doc, 'div', { class: 'imported-drums', role: 'group', 'aria-label': t('part.drums'), 'data-help': 'imported.drums-inside' }, [
      h(doc, 'span', { class: 'imported-drums-title', text: t('part.drums') }),
      h(doc, 'span', { class: 'imported-drums-mark', 'aria-hidden': 'true' }, [ui.icon(doc, 'drum', 14)]),
      drumLineText, h(doc, 'span', { class: 'grow' }), drumLineButton
    ]);
    function drawDrumLine(state) {
      var c = cells();
      element.classList.toggle('imported', !!c);
      drumLine.hidden = !c;
      if (!c) return;
      var p = drumPart();
      drumLineButton.hidden = !p;
      if (p) {
        // No clipped words (ruling of 6 December 2026): where the whole words
        // do not fit, the button says the part's name alone.
        var words = t('imported.show-part', { part: nameOf(p.key) });
        drumLineButton.setAttribute('aria-label', words);
        drumLineButton.textContent = words;
        if ((drumLine.offsetParent !== null && drumLine.scrollWidth > drumLine.clientWidth + 1)) drumLineButton.textContent = nameOf(p.key);
        drumLineButton.disabled = state.part === p.key;
      }
    }

    // On a phone Choose is a switch in the roll's top-left corner, over the note names (board phone-22,
    // the chips row keeping the parts, the chord and the bars).
    var cornerChoose = ui.interact.chooseSwitch(doc, store);
    cornerChoose.className = 'button ia-choose roll-corner-choose';
    cornerChoose.setAttribute('aria-label', t('tool.choose'));
    ui.setTip(cornerChoose, t('tool.choose'));
    ui.clear(cornerChoose);
    cornerChoose.appendChild(ui.icon(doc, 'choose', 18));
    // ---- the time bar over the roll and over the drum boxes (UIX-030), lined up with them step for step
    var timeKind = function () { return cells() ? 'channels' : 'parts'; };
    var rollBar = ui.createTimeBar(doc, store, {
      scope: 'block', kind: timeKind, label: 'timebar.label.block',
      align: function () { return { left: keys.getBoundingClientRect().width || 0, width: grid.getBoundingClientRect().width || 0, scroll: scroller.scrollLeft }; }
    });
    var drumBar = ui.createTimeBar(doc, store, {
      scope: 'block', kind: 'parts', label: 'timebar.label.block', head: 'timebar.time', lanes: false,
      align: function () {
        var nm = drums.element.querySelector('.drum-name');
        return { left: nm ? nm.getBoundingClientRect().width : 0, width: grid.getBoundingClientRect().width || 0, scroll: scroller.scrollLeft };
      }
    });
    drumBar.element.classList.add('timebar-drums');
    var drumRowsBox = drums.element.querySelector('.drum-rows');
    if (drumRowsBox) drums.element.insertBefore(drumBar.element, drumRowsBox);
    // ---- a page for each part (UIX-031, boards desktop-164 and 165, tablet-136 and 137, phone-138 and 139):
    // the Write stage with one part on its own. The page is a state of this stage, so everything that edits
    // the part works as on the Write page, each edit one Undo step; Back keeps the place, the choice and the playing.
    var PP = ui.partPageModel;
    function pagePart() { return store.state.partPage; }
    function goBack() { if (pagePart()) store.set(PP.leave(store.state)); }
    var pageBack = h(doc, 'button', {
      class: 'button part-page-back', type: 'button', 'data-help': 'partpage.back', on: { click: goBack }
    }, [ui.icon(doc, 'left', 14), h(doc, 'span', { text: t('partpage.back') })]);
    var pageName = h(doc, 'span', { class: 'part-page-name' });
    var pageChannel = h(doc, 'span', { class: 'part-page-channel' });
    var pageTitle = h(doc, 'div', { class: 'part-page-title', role: 'heading', 'aria-level': '2' }, [pageName, pageChannel]);
    // The part's name and channel, the block's name, time and bars under them (boards desktop-165, tablet-137).
    var pageHead = h(doc, 'div', { class: 'part-page-head' }, [pageTitle]);
    var pageBreak = h(doc, 'span', { class: 'part-page-break', 'aria-hidden': 'true' });
    var pageMute = h(doc, 'button', {
      class: 'button part-page-mute', type: 'button', 'aria-pressed': 'false', 'data-help': 'partpage.mute',
      on: { click: function () { var p = PP.setMuted(store.state, !store.state.otherMuted); if (p) store.set(p); } }
    });
    var pageAlone = h(doc, 'strong', { class: 'part-page-alone' });
    var pageCompany = h(doc, 'span', { class: 'part-page-company', text: t('partpage.company') });
    var pageNote = h(doc, 'div', { class: 'part-page-note', 'data-help': 'partpage.alone' }, [pageAlone, pageCompany, h(doc, 'span', { class: 'grow' }), pageMute]);

    // The part's sound and its movements, under the roll.
    var soundHead = h(doc, 'span', { class: 'part-page-card-title' });
    var soundChange = h(doc, 'button', {
      class: 'button part-page-change', type: 'button', 'data-help': 'partpage.sound', text: t('partpage.sound.change'),
      on: { click: function () { store.set({ view: 'simple', stage: 'sounds', start: false }); } }
    });
    var soundDot = h(doc, 'span', { class: 'spal-dot', 'aria-hidden': 'true' });
    var ppSound = h(doc, 'strong', { class: 'part-page-sound' });
    var soundPlays = h(doc, 'span', { class: 'part-page-plays' });
    var soundUsedList = h(doc, 'div', { class: 'part-page-used' });
    var soundSummary = h(doc, 'span', { class: 'part-page-summary' });
    var soundCard = h(doc, 'section', { class: 'part-page-card part-page-sound-card', 'data-help': 'partpage.sound' }, [
      h(doc, 'div', { class: 'part-page-card-head' }, [soundHead, soundChange]),
      h(doc, 'p', { class: 'part-page-line' }, [soundDot, ppSound, soundPlays, soundSummary]),
      h(doc, 'p', { class: 'part-page-used-title', text: t('partpage.sound.used') }),
      soundUsedList
    ]);
    var movesHead = h(doc, 'span', { class: 'part-page-card-title' });
    var movesAdd = h(doc, 'button', {
      class: 'button part-page-add', type: 'button', 'data-help': 'partpage.moves',
      on: { click: function () { store.set({ view: 'simple', stage: 'sounds', start: false }); } }
    }, [ui.icon(doc, 'plus', 12), h(doc, 'span', { class: 'long', text: t('partpage.moves.add') }), h(doc, 'span', { class: 'short', text: t('partpage.moves.add.short') })]);
    var moveButtons2 = PP.MOVES.map(function (mv) {
      var label = h(doc, 'span', { class: 'part-page-move-label' });
      var b = h(doc, 'button', {
        class: 'pill part-page-move', type: 'button', 'aria-pressed': 'false', 'data-move': mv.key, 'data-help': 'partpage.moves',
        on: { click: function () { applyMove(mv.key); } }
      }, [label]);
      return { key: mv.key, id: mv.id, el: b, label: label };
    });
    var movesCard = h(doc, 'section', { class: 'part-page-card part-page-moves-card', 'data-help': 'partpage.moves' }, [
      h(doc, 'div', { class: 'part-page-card-head' }, [movesHead, movesAdd]),
      h(doc, 'p', { class: 'part-page-hint', text: t('partpage.moves.hint') }),
      h(doc, 'div', { class: 'part-page-moves' }, moveButtons2.map(function (m) { return m.el; }))
    ]);
    // The beat on the Drums page: its name, another beat from the grid's own menu, and the grid cleared.
    var beatName = h(doc, 'strong', { class: 'part-page-beat-name' });
    var beatTempo = h(doc, 'span', { class: 'part-page-beat-tempo' });
    var beatPick = h(doc, 'button', {
      class: 'button part-page-beat-pick', type: 'button', 'data-help': 'partpage.beat',
      on: { click: function () {
        // With the palette in view (a desktop; a tablet's drawer) the beat is picked from its Beats tab (SND-034);
        // a phone keeps the grid's own list.
        if (store.state.layoutClass !== 'phone') { doc.dispatchEvent(new doc.defaultView.CustomEvent('palette-beats-open')); return; }
        if (ui.phoneNav) { ui.phoneNav.open('beats-pick'); return; }   // the phone's Pick a beat page (board phone-262)
        var b = drums.element.querySelector('.drum-beats'); if (b) b.click();
      } }
    }, [h(doc, 'span', { class: 'long', text: t('partpage.beat.pick') }), h(doc, 'span', { class: 'short', text: t('partpage.beat.pick.short') })]);
    var beatClear = h(doc, 'button', {
      class: 'button part-page-beat-clear', type: 'button', 'data-help': 'partpage.beat', text: t('partpage.beat.clear'),
      on: { click: function () {
        var n = 0;
        editBlock(function (parts) { n = (parts.drums || []).length; if (!n) return false; parts.drums = []; });
      } }
    });
    // The phone's Drums page also holds the kit: its name and Change kit (board phone-262); hidden on the other sizes.
    var kitWord = h(doc, 'span', { class: 'part-page-kit-label', text: t('phone.card.kit') });
    var kitNow = h(doc, 'strong', { class: 'part-page-kit-name' });
    var kitChange = h(doc, 'button', {
      class: 'button part-page-kit-change', type: 'button', 'data-help': 'simple.change-kit', text: t('simple.change-kit'),
      on: { click: function () { if (ui.phoneNav) ui.phoneNav.open('beats-kit'); } }
    });
    var kitBox = h(doc, 'span', { class: 'part-page-kit' }, [kitWord, kitNow, kitChange]);
    var beatCard = h(doc, 'section', { class: 'part-page-card part-page-beat-card', 'data-help': 'partpage.beat' }, [
      h(doc, 'div', { class: 'part-page-card-head' }, [
        h(doc, 'span', { class: 'part-page-card-title', text: t('partpage.beat.title') }), beatName, beatTempo, h(doc, 'span', { class: 'grow' }), beatPick, kitBox, beatClear
      ]),
      h(doc, 'p', { class: 'part-page-hint part-page-beat-words', text: t('partpage.beat.words') })
    ]);
    var pageCards = h(doc, 'div', { class: 'part-page-cards' }, [soundCard, movesCard, beatCard]);

    // The notes a movement applies to: those chosen in the part, else all of the part's notes in the block.
    function chosenInPart() {
      var part = pagePart();
      return chosenPicks().filter(function (c) { return c.part === part; }).map(function (c) { return c.index; });
    }
    function applyMove(key) {
      var part = pagePart();
      if (!part || part === 'drums') return;
      var sel = chosenInPart();
      editBlock(function (parts) {
        var notes = parts[part] || [];
        var r = PP.toggleMove(notes, PP.targets(notes, sel), key);
        if (!r.changed) return false;
        notes.forEach(function (n) { delete n.fill; });
      });
      sound(part, (partsNow()[part] || [])[0]);
    }

    var beatAsked = false;
    function drawPage(state) {
      var part = state.partPage;
      var on = !!part && !cells();
      element.classList.toggle('part-page', on);
      if (on) element.setAttribute('data-page', part); else element.removeAttribute('data-page');
      pageNote.hidden = !on;
      pageCards.hidden = !on;
      pageBack.hidden = !on;
      pageTitle.hidden = !on;
      pageHead.hidden = !on;
      pageBreak.hidden = !on;
      if (on && titleBox.parentNode !== pageHead) pageHead.appendChild(titleBox);
      else if (!on && titleBox.parentNode !== bar) bar.insertBefore(titleBox, pageHead.nextSibling);
      if (!on) {
        // The mute button waits in the note line while no page shows.
        if (pageMute.parentNode !== pageNote) pageNote.appendChild(pageMute);
        return;
      }
      var s = state.song;
      var name = partName(part);
      var phone = state.layoutClass === 'phone';
      pageName.textContent = name;
      var chan = ui.channelModel.forBlock(s, pi());
      pageChannel.textContent = ui.channelModel.text(s, chan.part(part));
      pageTitle.style.setProperty('--part', COLOUR[part]);
      pageTitle.setAttribute('aria-label', t('partpage.label', { part: name }));
      var muted = !!state.otherMuted;
      pageMute.setAttribute('aria-pressed', String(muted));
      pageMute.classList.toggle('on', muted);
      pageMute.textContent = t(phone ? (muted ? 'partpage.muted.short' : 'partpage.mute.short') : (muted ? 'partpage.muted' : 'partpage.mute'));
      ui.setTip(pageMute, t('partpage.mute.help'));
      // On a phone the mute button shares the chips row; elsewhere it ends the note line under it.
      var home = phone ? bar : pageNote;
      if (pageMute.parentNode !== home) { if (home === bar) bar.appendChild(pageMute); else pageNote.appendChild(pageMute); }
      pageAlone.textContent = t('partpage.alone.' + part);
      var drum = part === 'drums';
      soundCard.hidden = drum;
      movesCard.hidden = drum;
      beatCard.hidden = !drum;
      if (drum) {
        var beats = App.presets && App.presets.beats;
        var id = beats ? ui.drumModel.beatOf(s, pi(), beats) : null;
        var b = id ? ui.drumModel.findBeat(beats, id) : null;
        var label = b ? b.name : '';
        // A ready-made beat of the palette's library, or its version for the tempo (SND-034).
        if (!b && ui.beatModel) {
          var found = ui.beatModel.identify((partsNow().drums || []), pattern().rows);
          if (found) label = found.version === 'written' ? found.beat.name : t('beats.label.version', { beat: found.beat.name, version: t('beats.version.' + found.version) });
        } else if (!b && !beatAsked && ((partsNow().drums || []).length || core.paletteBeats(s).length)) {
          beatAsked = true;
          App.load('beatLibrary').then(function () { drawPage(store.state); }, function () { /* the name stays plain */ });
        }
        beatName.textContent = label || t('partpage.beat.none');
        var paceNow = core.songPace ? core.songPace(s) : null;
        beatTempo.textContent = t('partpage.beat.tempo', { bpm: s.bpm || Math.round(paceNow && core.paceBpm ? core.paceBpm(s, paceNow) : 0) });
        var kitHere = core.kitOf(s);
        kitNow.textContent = kitHere ? kitHere.name : '';
        return;
      }
      var usual = core.partSoundOf(s, part);
      soundHead.textContent = phone ? t('partpage.sound.short') : t('partpage.sound.title', { part: name });
      soundDot.style.setProperty('--sound', ui.soundPalette.colourOf(core.paletteEntry(s, usual.id) || { colour: 0 }));
      ppSound.textContent = usual.name;
      soundPlays.textContent = t('partpage.sound.plays', { part: name });
      var used = PP.soundsUsed(s, pattern(), part);
      ui.clear(soundUsedList);
      used.forEach(function (u) {
        var e = u.own ? core.paletteEntry(s, u.id) : null;
        var dot = h(doc, 'span', { class: 'spal-dot', 'aria-hidden': 'true' });
        if (e) dot.style.setProperty('--sound', ui.soundPalette.colourOf(e));
        soundUsedList.appendChild(h(doc, 'span', { class: 'part-page-used-chip', 'data-own': String(u.own) }, [dot, h(doc, 'span', { text: t(u.count === 1 ? 'partpage.sound.count.one' : 'partpage.sound.count', { name: u.name, n: u.count }) })]));
      });
      var extra = used.filter(function (u) { return u.own; })[0];
      soundSummary.textContent = extra ? t(extra.count === 1 ? 'partpage.sound.summary.one' : 'partpage.sound.summary', { sound: extra.name, n: extra.count }): '';
      movesHead.textContent = phone ? t('partpage.moves.short') : t('partpage.moves.title', { part: name });
      var notes = (partsNow()[part] || []);
      moveButtons2.forEach(function (m) {
        var n = PP.countOn(notes, m.key);
        var base = t(phone && m.key === 'slideIn' ? 'partpage.move.slide.short' : m.id);
        m.el.setAttribute('aria-pressed', String(n > 0));
        m.label.textContent = n && !phone ? t(n === 1 ? 'partpage.move.on.one' : 'partpage.move.on', { name: base, n: n }) : base;
        m.el.setAttribute('aria-label', n ? m.label.textContent : base);
        m.el.disabled = !notes.length;
      });
    }
    // Escape goes back when nothing else is open: a dialog, a menu, a drag, a field being typed in or a sheet.
    doc.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || e.defaultPrevented || !pagePart() || store.state.stage !== 'write' || element.getClientRects().length === 0) return;
      if (ui.soundPalette.dragging() || panelOpen || drawerOpen) return;
      if (doc.querySelector('[role="dialog"]:not([hidden]), [role="menu"], [role="alertdialog"], .key-chooser, .drum-menu')) return;
      var a = doc.activeElement;
      if (a && /^(input|textarea|select)$/i.test(a.tagName)) return;
      e.preventDefault();
      goBack();
    }, true);   // before the others, so a dialog or menu that closes on this same press is still seen open
    // A page for each part belongs to Simple's Write stage: leaving it (another stage or view) ends the page and its muting.
    store.subscribe(function (state) {
      if (state.partPage && (state.view !== 'simple' || state.stage !== 'write')) store.set(PP.leave(state));
    });
    bar.insertBefore(pageBack, bar.firstChild);
    bar.insertBefore(pageHead, titleBox);
    bar.insertBefore(pageBreak, newBlock);

    var main = h(doc, 'div', { class: 'write-main' }, [bar, pageNote, legend, flags.row, backing.line, backing.head, chords.row, loopLine, loopRuler, ruler, rollBar.element, scroller, cornerChoose, drums.element, drumLine, phoneNote, backing.report, pageCards]);

    // ---- the edge between the roll and its drum boxes (layout.md section 4): the drum boxes' height, kept with the
    // panel sizes; the roll keeps its 10 note rows and the boxes 3 lanes (section 2), more lanes scroll inside the
    // grid. Not where the boxes are a tab beside the roll (a phone, a window under 600 px tall), and not on the Drums
    // page, where the boxes are the page.
    if (ui.sizeEdge) {
      var drumsEdge = ui.sizeEdge(doc, doc.defaultView, store, {
        name: 'drums', label: t('panel.edge.drums'), automaticWithin: true,
        range: function () {
          var grid = drums.element, rows = grid.querySelector('.drum-rows');
          if (store.state.view !== 'simple' || store.state.drumsTab || !rows || !grid.offsetHeight || !scroller.offsetHeight) return null;
          if (element.classList.contains('part-page') && element.getAttribute('data-page') === 'drums') return null;
          var lane = rows.querySelector('.drum-row');
          var lower = grid.offsetHeight - rows.offsetHeight + 3 * (lane ? lane.offsetHeight : 26);
          return { min: lower, max: Math.max(lower, grid.offsetHeight + scroller.offsetHeight - ROLL_ROWS_MIN) };
        },
        now: function () { return drums.element.offsetHeight; },
        show: function (px) {
          drums.element.classList.toggle('sized', px !== null);
          drums.element.style.height = px === null ? '' : px + 'px';
        }
      });
      drums.element.appendChild(drumsEdge);
    }

    // ---- the Selected note panel
    var noteName = h(doc, 'span', { class: 'note-name' });
    var partSelect = h(doc, 'select', { class: 'note-part note-field', 'aria-label': t('note.part'), 'data-help': 'roll.selected.part' },
      core.MELODIC_PARTS.map(function (p) { return h(doc, 'option', { value: p, text: partName(p) }); }));
    partSelect.addEventListener('change', function () {
      var to = partSelect.value;
      var sel = store.state.note;
      if (!sel) { store.set({ part: to }); return; }
      if (sel.part === to) return;
      var index = -1;
      var moved = null;
      editBlock(function (parts) {
        var x = moved = parts[sel.part].splice(sel.index, 1)[0];
        delete x.fill;
        parts[to] = parts[to] || [];
        parts[to].push(x);
        index = parts[to].length - 1;
      });
      // With a note chosen the field moves that note to the part, and says so.
      store.set({ note: { part: to, index: index }, part: to, notice: moved ? t('selected.moved', { note: model.noteName(moved.note, song().key), part: partName(to) }) : '' });
      sound(to, moved);
    });
    var soundText = h(doc, 'span', { class: 'note-sound note-field' });
    var lengthText = h(doc, 'span', { class: 'note-length note-field' });
    var lengthSeconds = h(doc, 'span', { class: 'note-seconds' });
    function changeLength(by) {
      var x = selected();
      if (!x) return;
      var to = Math.max(1, Math.min(stepsNow() - x.row, x.length + by));
      if (to === x.length) return;
      var sel = store.state.note;
      editBlock(function (parts) { var y = parts[sel.part][sel.index]; y.length = to; delete y.fill; });
      store.set({ noteLength: to });
    }
    var shorter = h(doc, 'button', { class: 'icon-button', type: 'button', 'aria-label': t('note.shorter'), title: t('note.shorter'), 'data-help': 'simple.shorter', on: { click: function () { changeLength(-1); } } }, [ui.icon(doc, 'left', 12)]);
    var longer = h(doc, 'button', { class: 'icon-button', type: 'button', 'aria-label': t('note.longer'), title: t('note.longer'), 'data-help': 'simple.shorter', on: { click: function () { changeLength(1); } } }, [ui.icon(doc, 'right', 12)]);
    var loud = h(doc, 'input', { class: 'loudness', type: 'range', min: '0', max: '15', step: '1', 'data-normal': '15', 'aria-label': t('note.loudness'), 'data-help': 'simple.selected.loudness' });
    var loudText = h(doc, 'span', { class: 'loudness-value' });
    loud.addEventListener('input', function () { loudText.textContent = t('note.loudness-value', { n: Number(loud.value) }); });
    loud.addEventListener('change', function () {
      var sel = store.state.note;
      if (!selected()) return;
      var v = Number(loud.value);
      editBlock(function (parts) {
        var x = parts[sel.part][sel.index];
        if (v === 15) delete x.loudness; else x.loudness = v;
        delete x.fill;
      });
      sound(sel.part, selected());
    });
    var MOVES = [['vibrato', 'roll.movement.vibrato'], ['slideIn', 'roll.movement.slide-in'], ['fadeOut', 'roll.movement.fade-out'], ['echo', 'roll.movement.echo', 'simple.move.echo']];
    var moveButtons = MOVES.map(function (m) {
      return h(doc, 'button', {
        class: 'pill move', type: 'button', 'aria-pressed': 'false', 'data-help': m[2] || m[1],
        on: {
          click: function () {
            var sel = store.state.note;
            var x = selected();
            if (!x) return;
            var on = !(x.moves && x.moves[m[0]]);
            editBlock(function (parts) { model.setMovement(parts[sel.part][sel.index], m[0], on); });
            sound(sel.part, selected());
          }
        }
      }, [ui.icon(doc, 'tick', 12), h(doc, 'span', { text: t(m[1]) })]);
    });
    var startsText = h(doc, 'p', { class: 'note-more' });
    var moreLayer = h(doc, 'div', { class: 'note-more-layer' }, [startsText]);
    var showMore = ui.createShowMore(doc, moreLayer);
    var deleteButton = h(doc, 'button', { class: 'button delete-note', type: 'button', 'data-help': 'simple.delete-note', text: t('simple.delete-note'), on: { click: deleteNote } });
    var noneText = h(doc, 'p', { class: 'note-none' });

    function line(labelKey, help, value) {
      return h(doc, 'div', { class: 'note-line', 'data-help': help }, [h(doc, 'span', { class: 'note-label', text: t(labelKey) }), value]);
    }
    var startsValue = h(doc, 'span', { class: 'note-starts-value note-field' });
    var startsLine = line('notetime.starts', 'simple.selected.length', startsValue);
    startsLine.classList.add('note-starts-line');
    var lengthLine = line('note.length', 'simple.selected.length', h(doc, 'span', { class: 'note-stepper' }, [shorter, lengthText, longer, lengthSeconds]));
    var detail = h(doc, 'div', { class: 'note-detail' }, [
      h(doc, 'div', { class: 'note-card', 'data-help': 'simple.selected.loudness' }, [
        h(doc, 'div', { class: 'note-card-title', text: t('note.loudness') }),
        h(doc, 'div', { class: 'note-loud' }, [loud, loudText])
      ]),
      h(doc, 'div', { class: 'note-card', 'data-help': 'roll.movement' }, [
        h(doc, 'div', { class: 'note-card-title', text: t('roll.movement') }),
        h(doc, 'div', { class: 'note-moves' }, moveButtons),
        showMore.element,
        moreLayer
      ]),
      deleteButton
    ]);
    var fitsLines = h(doc, 'div', { class: 'fits-lines' });
    var fits = h(doc, 'div', { class: 'note-card how-it-fits', 'data-help': 'room.fits' }, [
      h(doc, 'div', { class: 'note-card-title', text: t('fit.title') }), fitsLines
    ]);
    var writeTools = ui.createWriteTools(doc, store, {
      transport: o.transport, sound: sound, editBlock: editBlock, click: o.click
    });
    var panelTitle = h(doc, 'span', { class: 'note-title', text: t('roll.selected') });
    var partText = h(doc, 'span', { class: 'note-part-name note-field' });
    var partLine = line('note.part', 'roll.selected.part', h(doc, 'span', {}, [partSelect, partText]));
    var effectWords = h(doc, 'span', { class: 'note-effect-words' });
    var takeOff = h(doc, 'button', { class: 'button take-off', type: 'button', 'data-help': 'imported.take-off', text: t('imported.take-off'), on: { click: function () {
      var sel = store.state.note;
      if (!sel || !cells()) return;
      var index = pi();
      store.edit(function (s) { return CP.takeOffEffect(s, index, sel.part, sel.index); }, { patterns: [index] });
      cellInfo = null;
    } } });
    var effectCard = h(doc, 'div', { class: 'note-card imported-effect', 'data-help': 'roll.movement' }, [
      h(doc, 'div', { class: 'note-card-title', text: t('roll.movement') }),
      h(doc, 'div', { class: 'note-effect' }, [ui.icon(doc, 'wave', 16), effectWords, takeOff])
    ]);
    var fillOff = h(doc, 'button', { class: 'button fill-button', type: 'button', disabled: '', 'data-help': 'simple.fill', text: t('simple.fill') });
    var fillCard = h(doc, 'div', { class: 'note-card imported-fill', 'data-help': 'simple.fill' }, [fillOff, h(doc, 'p', { class: 'note-more', text: t('imported.no-chords') })]);
    ui.setTip(fillOff, t('imported.no-chords'));
    var soundLine = line('note.sound', 'roll.selected.sound', soundText);
    // ---- the sound palette in the panel and what the Selected note panel says of a note's sound (EDT-027, SND-034)
    var SP = ui.soundPaletteModel;
    function chosenPicks() { return cells() ? [] : ui.writeTools.chosen(store.state).filter(function (c) { return !!(partsNow()[c.part] || [])[c.index]; }); }
    function openSoundsStage() { store.set({ view: 'simple', stage: 'sounds', start: false }); }
    // The note a sound is heard on: the part's, near the middle of the roll in the key's home.
    function hearEntry(entry) {
      var s = song();
      if (entry.kind === 'drum') { if (o.soundDrums) o.soundDrums([{ row: 0, drum: 'snare', sound: entry.id }], 4); return; }
      var home = core.homeOf(s.key || { fifths: 0, mode: 'major' });
      var note = home + 12 * Math.round((66 - home) / 12);
      if (o.soundParts) o.soundParts({ tune: [{ row: 0, length: 6, note: note, sound: entry.id }] }, 6);
    }
    var palette = ui.createSoundPalette(doc, store, {
      variant: 'write', words: 'notes', hear: hearEntry, openSounds: openSoundsStage,
      useBeat: function (b) { drums.applyBeat(b); },
      hearBeat: function (hits, rows, as) { if (o.soundDrums) o.soundDrums(hits, rows, as); },
      chosen: function () {
        var picks = chosenPicks();
        if (!picks.length && store.state.part === 'drums') picks = drums.chosenPicks();
        return picks.length ? { pi: pi(), picks: picks } : null;
      }
    });
    // The pieces the phone's pages (phone-pages.js) call: the chord track, the backing, the palette.
    ui.writeParts = {
      chords: chords, backing: backing, palette: palette, hear: hearEntry,
      useBeat: function (b) { drums.applyBeat(b); },
      hearBeat: function (hits, rows, as) { if (o.soundDrums) o.soundDrums(hits, rows, as); },
      // The movements of a part, for the phone's Movements pages: whole = every note of the part in the block,
      // else the notes chosen in it.
      moves: {
        notesOf: function (part, whole) {
          var all = partsNow()[part] || [];
          var sel = chosenPicks().filter(function (c) { return c.part === part; }).map(function (c) { return c.index; });
          return whole || !sel.length ? all : sel.map(function (i) { return all[i]; }).filter(Boolean);
        },
        chosen: function (part) { return chosenPicks().filter(function (c) { return c.part === part; }).length; },
        toggle: function (part, key, whole) {
          if (!part || part === 'drums') return false;
          var sel = whole ? [] : chosenPicks().filter(function (c) { return c.part === part; }).map(function (c) { return c.index; });
          var changed = false;
          editBlock(function (parts) {
            var notes = parts[part] || [];
            var r = PP.toggleMove(notes, PP.targets(notes, sel), key);
            if (!r.changed) return false;
            changed = true;
            notes.forEach(function (n) { delete n.fill; });
          });
          return changed;
        },
        hear: function (part) { sound(part, (partsNow()[part] || [])[0]); }
      }
    };
    var soundWords = h(doc, 'span', { class: 'note-sound-words' });
    var soundUse = h(doc, 'button', { class: 'note-sound-use', type: 'button', 'data-help': 'spal.help.own-note', on: { click: function () {
      var picks = chosenPicks();
      if (!picks.length) return;
      var r = SP.give(store, pi(), picks, null);
      if (r.notice) store.set({ notice: r.notice });
    } } });
    var soundDetail = h(doc, 'p', { class: 'note-sound-line note-sound-words' }, [soundWords, soundUse]);
    var multiName = h(doc, 'span', { class: 'note-multi-title' });
    var multiSound = h(doc, 'span', { class: 'note-multi-value note-field' });
    var multiPart = h(doc, 'span', { class: 'note-multi-value note-field' });
    var multiStarts = h(doc, 'span', { class: 'note-multi-value note-field' });
    var multiLength = h(doc, 'span', { class: 'note-multi-value note-field' });
    var multiTime = h(doc, 'div', { class: 'note-multi-time' }, [
      h(doc, 'div', { class: 'note-line', 'data-help': 'simple.selected.length' }, [h(doc, 'span', { class: 'note-label', text: t('notetime.starts') }), multiStarts]),
      h(doc, 'div', { class: 'note-line', 'data-help': 'simple.selected.length' }, [h(doc, 'span', { class: 'note-label', text: t('note.length') }), multiLength])
    ]);
    var multiWords = h(doc, 'p', { class: 'note-sound-words note-multi-words' });
    var multiHead = h(doc, 'div', { class: 'note-head', 'data-help': 'roll.selected' }, [multiName]);
    // The group card is compact (boards desktop-149 and 150): the chosen notes' heading, Part, Sound and
    // one line of words; the tools' heading stands in for its own, so the panel names the group once.
    var multiCard = h(doc, 'div', { class: 'note-card note-multi-sound', hidden: '' }, [
      multiHead,
      h(doc, 'div', { class: 'note-line', 'data-help': 'roll.selected.part' }, [h(doc, 'span', { class: 'note-label', text: t('note.part') }), multiPart]),
      h(doc, 'div', { class: 'note-line', 'data-help': 'roll.selected.sound' }, [h(doc, 'span', { class: 'note-label', text: t('note.sound') }), multiSound]),
      multiTime,
      multiWords]);
    // When the chosen notes start, and how long they play from the first start to the last end (UIX-030).
    function groupTime(picks) {
      var times = rollBar.work().times;
      var pos = store.state.position;
      var lo = Infinity, hi = -Infinity;
      picks.forEach(function (c) {
        var x = (partsNow()[c.part] || [])[c.index];
        if (!x) return;
        var len = c.part === 'drums' || x.drum && !x.length ? 1 : Math.max(1, x.length || 1);
        lo = Math.min(lo, x.row); hi = Math.max(hi, x.row + len);
      });
      if (lo === Infinity) return null;
      var rows = times.blocks[pos] ? times.blocks[pos].rows : hi;
      return { start: core.formatTime(core.timeInBlock(times, pos, lo), 1), length: core.formatLength(core.secondsOfRows(times, pos, lo, Math.min(hi, rows))) };
    }
    function placeGroupHead(multi) {
      var home = multi ? multiCard : writeTools.playCard;
      if (writeTools.head.parentNode === home) return;
      if (multi) multiCard.insertBefore(writeTools.head, multiHead); else home.insertBefore(writeTools.head, home.firstChild);
      multiHead.hidden = multi;
    }
    function soundValue(into, entry, name) {
      ui.clear(into);
      if (entry) into.appendChild(h(doc, 'span', { class: 'spal-dot', 'aria-hidden': 'true', style: '--sound: ' + ui.soundPalette.colourOf(entry) }));
      into.appendChild(h(doc, 'span', { text: name }));
    }
    // On a tablet the palette is a drawer from a tab at the right edge; on a phone a sheet from a button at
    // the foot (boards tablet-123, 125 and phone-126, 128): the card moves between the panel and the drawer.
    var drawerOpen = false;
    var dots = h(doc, 'span', { class: 'spal-dots', 'aria-hidden': 'true' });
    var tab = h(doc, 'button', { class: 'button spal-tab touch-only', type: 'button', 'aria-expanded': 'false', 'data-help': 'spal.help.palette', on: { click: function () { setDrawer(!drawerOpen); } } },
      [dots, h(doc, 'span', { class: 'spal-tab-label', text: t('spal.tab') }), h(doc, 'span', { class: 'spal-tab-up', 'aria-hidden': 'true' }, [ui.icon(doc, 'up', 12)])]);
    var drawerTitle = h(doc, 'span', { class: 'spal-drawer-title', text: t('spal.title') });
    var drawerCount = h(doc, 'span', { class: 'spal-drawer-count' });
    var drawerClose = h(doc, 'button', { class: 'button spal-drawer-close', type: 'button', 'data-help': 'touch.close', text: t('touch.close'), on: { click: function () { setDrawer(false); } } });
    var drawer = h(doc, 'aside', { class: 'spal-drawer', 'aria-label': t('spal.title'), hidden: '' }, [h(doc, 'div', { class: 'spal-drawer-head' }, [drawerTitle, drawerCount, drawerClose])]);
    var dock = h(doc, 'div', { class: 'spal-dock' }, [tab, drawer]);
    function setDrawer(on) {
      drawerOpen = on;
      drawer.hidden = !on;
      tab.setAttribute('aria-expanded', String(on));
      dock.classList.toggle('open', on);
    }
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !e.defaultPrevented && drawerOpen && !ui.soundPalette.dragging()) { e.preventDefault(); setDrawer(false); }
    });
    // Pick another beat (the Drums page) on a tablet or phone: the drawer opens on the Beats tab.
    doc.addEventListener('palette-beats-open', function () {
      if (store.state.layoutClass !== 'desktop' && !dock.hidden) { setDrawer(true); palette.showTab('beats').then(function () { palette.focusSearch(); }); }
    });
    function placePalette() {
      var touch = store.state.layoutClass !== 'desktop';
      var home = touch ? drawer : panel;
      if (palette.element.parentNode !== home) {
        if (touch) drawer.appendChild(palette.element); else panel.insertBefore(palette.element, multiCard.nextSibling);
      }
      // On a phone the button sits at the end of the bar, off the strip; on a tablet it is the edge tab.
      var tabHome = store.state.layoutClass === 'phone' ? bar : dock;
      if (tab.parentNode !== tabHome) { if (tabHome === bar) bar.appendChild(tab); else dock.insertBefore(tab, dock.firstChild); }
      dock.hidden = !touch || !!cells();
      if (!touch && drawerOpen) setDrawer(false);
      var all = core.paletteOf(song());
      ui.clear(dots);
      all.slice(0, 6).forEach(function (e) { dots.appendChild(h(doc, 'span', { class: 'spal-dot', style: '--sound: ' + ui.soundPalette.colourOf(e) })); });
      var setupName = song().palette && song().palette.name;
      drawerCount.textContent = (all.length === 1 ? t('spal.count.one') : t('spal.count', { n: all.length })) + (setupName ? ' · ' + t('spal.drawer.setup', { name: setupName }) : '');
    }
    function drawSound() {
      var s = song();
      var imported = !!cells();
      placePalette();
      palette.element.hidden = imported;
      palette.update();
      var picks = chosenPicks();
      var multi = picks.length >= 2;
      multiCard.hidden = !multi;
      placeGroupHead(multi && !imported);
      soundDetail.hidden = true;
      if (imported || !picks.length) return;
      var now = SP.soundOfPicks(s, pi(), picks);
      var part = picks[0].part;
      var entry = now.id ? core.paletteEntry(s, now.id) : null;
      var usual = SP.partSoundName(s, part);
      if (multi) {
        multiName.textContent = t('spal.chosen', { n: picks.length });
        soundValue(multiSound, entry, now.mixed ? '' : (entry ? entry.name : usual));
        var onePart = picks.every(function (c) { return c.part === part; });
        multiPart.textContent = onePart ? nameOf(part) : '';
        multiPart.parentNode.hidden = !onePart;
        multiWords.textContent = now.mixed ? t('spal.note.mixed', { n: picks.length }) : t('spal.note.group', { n: picks.length, sound: entry ? entry.name : usual });
        ui.setTip(multiWords, multiWords.textContent);
        var span = groupTime(picks);
        multiTime.hidden = !span;
        if (span) { multiStarts.textContent = span.start; multiLength.textContent = span.length; }
        return;
      }
      var x = (partsNow()[part] || [])[picks[0].index];
      var drum = part === 'drums';
      soundValue(soundText, entry, entry ? entry.name : usual);
      soundDetail.hidden = false;
      if (entry) {
        soundWords.textContent = t(drum ? 'spal.note.own.hit' : 'spal.note.own', { part: nameOf(part), usual: usual });
        soundUse.textContent = t('spal.note.own.use', { part: nameOf(part) });
        soundUse.hidden = false;
      } else {
        soundWords.textContent = t('spal.note.pick');
        soundUse.hidden = true;
      }
      void x;
    }
    // ---- the notes as what a palette sound is dropped on (board desktop-149 and 157): one note, or the
    // chosen group, held over; and a group let go on a sound in the card (board desktop-150 and 158).
    var groupBox = h(doc, 'div', { class: 'roll-sound-group', 'aria-hidden': 'true' });
    function gridShown() { return grid.getClientRects().length > 0; }
    function sayNotice(r) { if (r && r.notice) store.set({ notice: r.notice }); }
    function previewPicks(picks, id) {
      var p = SP.previewOf(song(), pi(), picks, id);
      if (!p) return;
      if (p.hits.length && o.soundDrums) o.soundDrums(p.hits, p.rows);
      if (Object.keys(p.parts).length && o.soundParts) o.soundParts(p.parts, p.rows);
    }
    function markDrop(picks) {
      Array.prototype.forEach.call(noteLayer.querySelectorAll('.sound-drop'), function (el) { el.classList.remove('sound-drop'); });
      if (groupBox.parentNode) groupBox.parentNode.removeChild(groupBox);
      if (!picks) return;
      var els = [];
      picks.forEach(function (c) { var el = noteEl(c.part, c.index); if (el) { el.classList.add('sound-drop'); els.push(el); } });
      if (picks.length >= 2 && els.length) {
        var box = unionOf(els);
        var at = noteLayer.getBoundingClientRect();
        groupBox.style.left = (box.left - at.left - 4) + 'px';
        groupBox.style.top = (box.top - at.top - 4) + 'px';
        groupBox.style.width = (box.right - box.left + 8) + 'px';
        groupBox.style.height = (box.bottom - box.top + 8) + 'px';
        noteLayer.appendChild(groupBox);
      }
    }
    function unionOf(els) {
      var box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
      els.forEach(function (el) {
        var r = el.getBoundingClientRect();
        box.left = Math.min(box.left, r.left); box.top = Math.min(box.top, r.top);
        box.right = Math.max(box.right, r.right); box.bottom = Math.max(box.bottom, r.bottom);
      });
      return box;
    }
    ui.soundPalette.addTarget({
      at: function (x, y) {
        if (!gridShown() || cells() || store.state.stage !== 'write') return null;
        var group = chosenPicks();
        var under = doc.elementFromPoint ? doc.elementFromPoint(x, y) : null;
        var el = under && under.closest ? under.closest('.roll-note') : null;
        if (el && noteLayer.contains(el)) {
          var c = { part: el.getAttribute('data-part'), index: Number(el.getAttribute('data-index')) };
          var inGroup = group.length >= 2 && group.some(function (g) { return g.part === c.part && g.index === c.index; });
          return { picks: inGroup ? group : [c] };
        }
        if (group.length >= 2) {
          var els = group.map(function (g) { return noteEl(g.part, g.index); }).filter(Boolean);
          if (els.length) {
            var b = unionOf(els);
            if (x >= b.left - 4 && x <= b.right + 4 && y >= b.top - 4 && y <= b.bottom + 4) return { picks: group };
          }
        }
        return null;
      },
      keyOf: function (hit) { return hit.picks.map(idOf).join(','); },
      mark: function (hit) { markDrop(hit ? hit.picks : null); },
      words: function (hit, entry) {
        var n = SP.fitting(song(), pi(), hit.picks, entry.id).fits.length;
        return { n: n, what: t(n === 1 ? 'spal.what.note' : 'spal.what.notes') };
      },
      preview: function (hit, entry) { previewPicks(hit.picks, entry.id); },
      drop: function (hit, entry) { sayNotice(SP.give(store, pi(), hit.picks, entry.id)); drawNotes(); }
    });
    // A press on a note while a palette sound is armed by the keyboard is not a thing: a sound is given by
    // dropping, by tapping a note and then the sound, or by the note's menu.
    var sheetClose = h(doc, 'button', { class: 'button sheet-close touch-only', type: 'button', 'data-help': 'touch.close', text: t('touch.close'), on: { click: function () { setSheet(false); } } });
    var panel = h(doc, 'aside', { class: 'note-panel', 'aria-label': t('roll.selected') }, [
      sheetClose,
      h(doc, 'div', { class: 'note-card' }, [
        h(doc, 'div', { class: 'note-head', 'data-help': 'roll.selected' }, [panelTitle, noteName]),
        partLine,
        soundLine,
        startsLine,
        soundDetail,
        lengthLine,
        noneText
      ]),
      multiCard,
      palette.element,
      fits,
      effectCard,
      detail,
      chords.card,
      fillCard,
      writeTools.element
    ]);

    var chosenBefore = false;
    function drawPanel() {
      var s = song();
      var sel = store.state.note;
      var x = selected();
      panel.classList.toggle('multi', store.state.selection.length >= 2);
      // The sheet opens when something is chosen and closes when nothing is.
      var chosenNow = !!x || store.state.selection.length >= 1;
      // On a phone the strip shows the chosen note instead, and the sheet
      // opens only from the chord control.
      // On a tablet the sheet is closed until asked for (Selected note in the Write menu): choosing a
      // note never opens it over the roll, and it shuts when nothing is chosen.
      if (chosenNow !== chosenBefore) {
        chosenBefore = chosenNow;
        var layoutNow = store.state.layoutClass;
        if (layoutNow !== 'phone' && layoutNow !== 'tablet') setSheet(chosenNow);
        else if (layoutNow === 'tablet' && !chosenNow) setSheet(false);
      }
      drawStrip(store.state, x);
      writeTools.update(store.state);
      // While Drums is edited the panel says so (simple-build-plan.md 8).
      var drumsNow = store.state.part === 'drums' && !x;
      panelTitle.textContent = drumsNow ? t('drums.editing.panel', { kit: core.kitOf(s).name }) : t('roll.selected');
      partLine.hidden = drumsNow;
      soundLine.hidden = drumsNow;
      if (drumsNow) {
        noteName.textContent = '';
        noneText.hidden = false;
        noneText.textContent = t('drums.editing.hint');
        detail.hidden = true;
        lengthLine.hidden = true;
        startsLine.hidden = true;
        fits.hidden = true;
        return;
      }
      var part = x ? sel.part : (store.state.part === 'drums' ? 'tune' : store.state.part);
      var imported = !!cells() && CP.isChannelPart(part);
      partSelect.style.display = imported ? 'none' : '';
      partText.style.display = imported ? '' : 'none';
      chords.card.hidden = imported;
      fillCard.hidden = !imported;
      effectCard.hidden = !(imported && x && x.effect);
      moveButtons.forEach(function (b) { b.parentNode.parentNode.hidden = imported; });
      if (imported) {
        partText.textContent = nameOf(part);
        soundText.textContent = x ? model.cellSoundName(song(), x) : '';
        if (x && x.effect) effectWords.textContent = t('imported.effect.' + x.effect);
      } else {
        partSelect.value = part;
        soundText.textContent = soundName(song(), part);
      }
      noteName.textContent = x ? (x.drum ? t('imported.drum.' + x.drum) : model.noteName(x.note, s.key)) : '';
      noteName.style.color = colourOf(part);
      // The slider fills in the part's colour, never amber (simple-build-plan.md 7).
      panel.style.setProperty('--part', colourOf(part));
      noneText.hidden = !!x;
      noneText.textContent = t('note.none', { part: nameOf(part) });
      detail.hidden = !x;
      lengthLine.hidden = !x;
      startsLine.hidden = !x;
      fits.hidden = !(x && part === 'chords');
      if (!x) return;
      lengthText.textContent = steps(x.length);
      lengthSeconds.textContent = noteTime(x, part).length;
      var startTime = noteTime(x, part).start;
      var startPlace = t('notetime.place', { bar: Math.floor(x.row / model.stepsPerBar(s)) + 1, step: (x.row % model.stepsPerBar(s)) + 1 });
      var startWords = ui.timeModel.leads(store.state) === 'bars' ? [startPlace, startTime] : [startTime, startPlace];
      startsValue.textContent = '';
      startsValue.appendChild(h(doc, 'span', { class: 'time-first', text: startWords[0] }));
      startsValue.appendChild(h(doc, 'span', { class: 'time-second', text: ' · ' + startWords[1] }));
      startsLine.hidden = false;
      var l = x.loudness === undefined ? 15 : x.loudness;
      loud.value = String(l);
      loudText.textContent = t('note.loudness-value', { n: l });
      MOVES.forEach(function (m, i) { moveButtons[i].setAttribute('aria-pressed', String(!!(x.moves && x.moves[m[0]]))); });
      var perBar = model.stepsPerBar(s);
      startsText.textContent = t('note.starts', { bar: Math.floor(x.row / perBar) + 1, step: (x.row % perBar) + 1 });
      if (part === 'chords') drawFits(s, x, sel.index);
    }
    function drawFits(s, x, index) {
      ui.clear(fitsLines);
      var fit = model.howItFits(s, pi(), 'chords', index);
      var add = function (text, cls) { fitsLines.appendChild(h(doc, 'p', { class: cls || '', text: text })); };
      if (fit.turns) add(fit.turns === 1 ? t('fit.turns.one') : t('fit.turns', { n: fit.turns }));
      if (fit.shared.length) {
        var p = partsNow();
        var chord = (p.chords || []).filter(function (c) { return c.row === x.row; }).map(function (c) { return c.note; });
        var withParts = [];
        ['tune', 'bass'].forEach(function (name) {
          if ((p[name] || []).some(function (y) { return fit.shared.some(function (m) { return mod12(m) === mod12(y.note); }); })) withParts.push(t('fit.with.' + name));
        });
        var left = chord.filter(function (m) { return !fit.shared.some(function (k) { return mod12(k) === mod12(m); }); });
        var values = {
          chord: chordName(chord, s.key),
          notes: list(fit.shared.map(function (m) { return model.noteName(m, s.key); })),
          parts: list(withParts),
          left: list(left.map(function (m) { return model.noteName(m, s.key); }))
        };
        add(left.length ? t('fit.shared', values) : t('fit.shared-all', values));
      }
      if (!fit.turns && !fit.shared.length) add(t('fit.own'));
      add(t('fit.heard'), 'fits-heard');
    }

    var barButtonsAt = 'bar';   // where the chord control and the bar buttons are: 'bar', 'row' or 'chips'
    // A part's channel, from the planner, on its chip and on the heads of its track (UIX-027).
    function setChannel(host, channel, s) {
      var el = host.querySelector('.chip-channel');
      if (!el) return;
      var words = ui.channelModel.text(s, channel);
      if (el.textContent !== words) {
        // The letter and the side apart: where a chip has no room for both (a touch screen's full bar), the side
        // wraps to a line the chip does not show and the letter stands alone; the hover keeps the side.
        var letter = ui.channelModel.letter(channel);
        ui.clear(el);
        el.appendChild(h(doc, 'span', { class: 'chip-channel-letter', text: words.slice(0, letter.length) }));
        el.appendChild(h(doc, 'span', { class: 'chip-channel-side', text: words.slice(letter.length) }));
      }
      var hover = ui.channelModel.hover(s, channel);
      ui.setTip(el, hover);
      host.setAttribute('data-channel', ui.channelModel.letter(channel));
    }
    function drawBar(state) {
      var s = state.song;
      var w = ui.simpleModel.where(s, state.position, 0);
      title.textContent = w.name || t('simple.block-default', { n: w.number });
      var b = model.bars(s, pi());
      // The block's length both ways, the one that leads first (UIX-030): the bars count as it was, the time beside it.
      var bt = rollBar.work().times.blocks[state.position];
      barsText.textContent = b === 1 ? t('write.bars.one') : t('write.bars', { n: b });
      barsText.setAttribute('data-bars', String(b));
      timeText.textContent = core.formatTime(bt ? bt.length : 0, 1);
      titleBox.setAttribute('data-leads', ui.timeModel.leads(state));
      draw.setAttribute('aria-checked', String(state.tool !== 'select' && state.tool !== 'rubber'));
      pick.setAttribute('aria-checked', String(state.tool === 'select'));
      rubber.setAttribute('aria-checked', String(state.tool === 'rubber'));
      grid.classList.toggle('selecting', state.tool === 'select');
      grid.classList.toggle('rubbing', state.tool === 'rubber');
      drawCellChips(state);
      drawDrumLine(state);
      var chan = ui.channelModel.forBlock(s, pi());
      PARTS.forEach(function (part) {
        var c = chips[part];
        var editing = state.part === part;
        c.setAttribute('aria-pressed', String(editing));
        c.classList.toggle('hidden-part', !!state.hiddenParts[part]);
        eyes[part].setAttribute('aria-pressed', String(!state.hiddenParts[part]));
        c.classList.toggle('editing', editing);
        setChannel(c, chan.part(part), s);
        if (editing) { c.setAttribute('aria-current', 'true'); c.setAttribute('data-editing', t('part.editing', { part: '' }).trim()); }
        else { c.removeAttribute('aria-current'); c.removeAttribute('data-editing'); }
      });
      var drumsNow = state.part === 'drums';
      // On a phone the bar buttons sit at the end of the chord row, beside the
      // chord of the bar showing, and Drums takes the place of the roll.
      // They share the line of the part chips and the row is not shown.
      var onPhone = state.layoutClass === 'phone';
      var where = onPhone ? 'chips' : 'bar';
      if (where !== barButtonsAt) {
        barButtonsAt = where;
        if (where === 'chips') {
          bar.insertBefore(chordControl, newBlock);
          bar.insertBefore(prevBar, newBlock);
          bar.insertBefore(nextBar, newBlock);
        } else {
          bar.insertBefore(prevBar, (titleBox.parentNode === bar ? titleBox : pageHead).nextSibling);
          bar.insertBefore(nextBar, prevBar.nextSibling);
          chords.row.appendChild(chordControl);
        }
      }
      drawChordControl(state);
      element.setAttribute('data-part-mode', drumsNow ? 'drums' : 'notes');
      if (drumsNow !== (legend.firstChild === roomAlways)) {
        ui.clear(legend);
        (drumsNow ? [] : roomKeys.concat([fitsButton])).concat([roomAlways]).forEach(function (el) { legend.appendChild(el); });
      }
      roomAlways.textContent = t(drumsNow ? 'drums.always' : 'room.always');
      var part = drumsNow ? 'tune' : state.part;
      roomFor.textContent = t('room.for', { part: nameOf(part) });
      roomFor.style.setProperty('--part', colourOf(part));
      legend.hidden = !!cells();
    }

    var DRAWN = ['layoutClass', 'orientation', 'touch', 'drumsTab', 'song', 'position', 'part', 'hiddenParts', 'note', 'noteLength', 'snap', 'view', 'stage', 'chordBar', 'chordHalf', 'backingOpen', 'tool', 'selection', 'keepTiming', 'loopSetting', 'timeFirst', 'timeDefault', 'partPage', 'otherMuted', 'backgroundLevel'];
    function update(state, changed) {
      rollBar.update(state, changed);
      drumBar.update(state, changed);
      if (changed && !stale && !changed.some(function (c) { return DRAWN.indexOf(c) !== -1; })) {
        if (changed.indexOf('playRow') !== -1 || changed.indexOf('playPosition') !== -1) drawPlayhead(state);
        return;
      }
      // A stage left stale (not drawn while hidden) draws everything again.
      if (stale) changed = null;
      stale = false;
      if (!changed || changed.indexOf('song') !== -1) cellInfo = null;
      // An imported song is written part by part, one for each channel; any
      // other song by Tune, Chords, Bass and Drums.
      var ci = cells();
      var want = ci ? (melodic().indexOf(state.part) === -1 ? melodic()[0] : null) : (CP.isChannelPart(state.part) ? 'tune' : null);
      if (want) { store.set({ part: want, note: null, selection: [] }); return; }
      // A page for each part belongs to Simple's Write stage: leaving it ends the page and its muting.
      if (state.partPage && (state.view !== 'simple' || state.stage !== 'write' || ci)) { store.set(ui.partPageModel.leave(state)); return; }
      drawBar(state);
      drawPage(state);
      var heavy = !changed || changed.some(function (c) { return ['layoutClass', 'touch', 'song', 'position', 'part', 'noteLength', 'view', 'stage'].indexOf(c) !== -1; });
      if (heavy) drawRoll(); else drawNotes();
      drawPanel();
      drawSound();
      drawPlayhead(state);
      if (!changed || changed.some(function (c) { return ['song', 'position', 'hiddenParts', 'view', 'stage', 'part', 'layoutClass', 'partPage'].indexOf(c) !== -1; })) drums.update(state, changed);
      if (!changed || changed.some(function (c) { return ['song', 'position', 'chordBar', 'chordHalf', 'view', 'stage'].indexOf(c) !== -1; })) chords.update(state, changed);
      var shownNow = backing.update(state);
      // On a tablet in Simple the Backing line has no line of its own: it is one 44 px button in the
      // part-chips row (D0k, 14 December 2026, board tablet-height), so the roll keeps its rows.
      var inBar = state.layoutClass === 'tablet' && state.view === 'simple';
      if (inBar !== (backing.line.parentNode === partChipsEl)) {
        // first in the row, as the board; the row scrolls sideways inside the bar, as the chips did
        if (inBar) partChipsEl.insertBefore(backing.line, partChipsEl.firstChild);
        else main.insertBefore(backing.line, backing.head);
        backing.setInBar(inBar);
      }
      chords.row.classList.toggle('backing-hidden', !shownNow.rowOpen && !shownNow.phone);
      showBar();
      measureGrid();
      // The loop setting turned on changes the roll's height: its notes back into view.
      if (changed && changed.indexOf('loopSetting') !== -1 && loopShown()) fitNotes();
      drums.scrollTo(scroller.scrollLeft);
      chords.scrollTo(scroller.scrollLeft);
      flags.update(state, changed);
      flags.scrollTo(scroller.scrollLeft);
    }

    element.appendChild(live);
    element.appendChild(main);
    element.appendChild(panel);
    element.appendChild(dock);
    return {
      element: element,
      update: update,
      stale: function () { stale = true; },
      // What a phone's More menu adds while Write is shown.
      // On a phone the chips row keeps the parts, the chord and the bars (board phone-22): zoom and How
      // it fits are here (zoom is also by pinch), after Write's own commands.
      menuEntries: function (anchor) {
        var list = writeEntries(anchor, false);
        var press = function (sel) { return function () { var b = bar.querySelector(sel); if (b) b.click(); }; };
        list.push({ cls: 'write-zoom-in', text: t('view.zoom-in'), run: press('.ia-zoom-in') });
        list.push({ cls: 'write-zoom-out', text: t('view.zoom-out'), run: press('.ia-zoom-out') });
        list.push({ cls: 'write-fit', text: t('view.fit'), run: press('.ia-fit') });
        if (!cells() && store.state.part !== 'drums') list.push({ cls: 'write-fits', text: t('fit.title'), run: function () { openFits(anchor); } });
        return list;
      },
      // The status bar's line for this stage (board desktop-19, desktop-27).
      hint: function (state) {
        if (state.recording === 'count') return t('record.count', { n: Math.max(1, state.countBeat) });
        if (state.recording === 'on') return t('record.on', { part: partName(state.part) });
        if (state.tool === 'select') return t('tools.select-hint');
        if (state.part === 'drums') return t('drums.status');
        if (state.part === 'chords') return t('write.hint-room', { part: partName('chords') });
        // The pencil in hand and no notes chosen: the board's line.
        if (state.tool === 'draw' && !state.note && !(state.selection && state.selection.length)) return t('tools.status');
        return t(state.song.scaleLock ? 'write.hint-locked' : 'write.hint');
      }
    };
  }

  // ---- the Key chooser (simple-mode.md 4.1): opened from Key in the top bar.
  // Twelve keys for Happy or Sad, the two moods, and the scale lock.
  function attachKeyChooser(readout, root, store) {
    var doc = root.ownerDocument;
    var h = ui.h, t = ui.t, model = ui.rollModel, core = App.core;
    var box = null;
    readout.setAttribute('tabindex', '0');
    readout.classList.add('opens');
    function close() {
      if (!box) return;
      if (box.parentNode) box.parentNode.removeChild(box);
      box = null;
      readout.setAttribute('aria-expanded', 'false');
    }
    function setKey(k) { store.edit(function (s) { s.key = { fifths: k.fifths, mode: k.mode }; delete s.keyUnknown; return true; }); }
    function draw() {
      var s = store.state.song;
      var key = s.key || { fifths: 0, mode: 'major' };
      // A key never read from the file: nothing shows as chosen, and choosing any key sets it.
      var unknown = s.keyUnknown === true;
      ui.clear(box);
      var mood = function (mode, word) {
        return h(doc, 'button', {
          class: 'segment', type: 'button', role: 'radio', 'aria-checked': String(!unknown && key.mode === mode), 'data-help': 'simple.key', text: t(word),
          on: { click: function () { if (unknown || key.mode !== mode) setKey(core.keyWithMode(key, mode)); } }
        });
      };
      var lock = h(doc, 'button', {
        class: 'pill key-lock', type: 'button', 'aria-pressed': String(s.scaleLock === true), 'data-help': 'simple.scale-lock',
        on: { click: function () { var on = store.state.song.scaleLock !== true; store.edit(function (x) { x.scaleLock = on; return true; }); } }
      }, [ui.icon(doc, 'lock', 13), h(doc, 'span', { text: t('simple.scale-lock') })]);
      box.appendChild(h(doc, 'div', { class: 'key-head' }, [
        h(doc, 'span', { class: 'key-title', text: t('simple.key') }),
        h(doc, 'div', { class: 'segments', role: 'radiogroup', 'aria-label': t('simple.key'), 'data-help': 'simple.key' }, [mood('major', 'simple.key.happy'), mood('minor', 'simple.key.sad')])
      ]));
      box.appendChild(h(doc, 'div', { class: 'key-grid', 'data-help': 'simple.key' }, model.keyChoices(key.mode).map(function (k) {
        var name = ui.simpleModel.keyName(k);
        var same = !unknown && core.homeOf(k) === core.homeOf(key);
        return h(doc, 'button', {
          class: 'key-choice', type: 'button', 'aria-pressed': String(same), 'data-help': 'simple.key',
          text: t('simple.key.' + name.mode, { note: name.note }),
          on: { click: function () { if (!same) setKey(k); } }
        });
      })));
      box.appendChild(lock);
      // Pro's Key and time box also holds the time signature and the rows in a beat (NOT-003).
      if (store.state.view === 'pro') box.appendChild(timeControls(s));
    }
    function timeControls(s) {
      var ts = s.timeSignature || { beats: 4, unit: 4 };
      var perBeat = s.rowsPerBeat > 0 ? s.rowsPerBeat : 4;
      function stepper(label, value, lo, hi, set, id) {
        var shown = h(doc, 'span', { class: 'time-value', role: 'status', 'data-field': id, text: String(value) });
        return h(doc, 'div', { class: 'time-row' }, [
          h(doc, 'span', { class: 'time-label', text: label }),
          h(doc, 'button', { class: 'icon-button sm', type: 'button', 'aria-label': t('timebox.less', { name: label }), disabled: value <= lo, 'data-help': 'simple.key', on: { click: function () { set(value - 1); } } }, [ui.icon(doc, 'minus', 12)]),
          shown,
          h(doc, 'button', { class: 'icon-button sm', type: 'button', 'aria-label': t('timebox.more', { name: label }), disabled: value >= hi, 'data-help': 'simple.key', on: { click: function () { set(value + 1); } } }, [ui.icon(doc, 'plus', 12)])
        ]);
      }
      var unit = h(doc, 'div', { class: 'segments', role: 'radiogroup', 'aria-label': t('timebox.unit'), 'data-help': 'simple.key' }, [2, 4, 8].map(function (u) {
        return h(doc, 'button', { class: 'segment', type: 'button', role: 'radio', 'aria-checked': String(ts.unit === u), text: String(u), 'data-help': 'simple.key',
          on: { click: function () { if (ts.unit !== u) store.edit(function (x) { x.timeSignature = { beats: ts.beats, unit: u }; return true; }); } } });
      }));
      return h(doc, 'div', { class: 'key-time' }, [
        stepper(t('timebox.beats'), ts.beats, 1, 32, function (v) { store.edit(function (x) { x.timeSignature = { beats: v, unit: ts.unit }; return true; }); }, 'beats'),
        h(doc, 'div', { class: 'time-row' }, [h(doc, 'span', { class: 'time-label', text: t('timebox.unit') }), unit]),
        stepper(t('timebox.rows-per-beat'), perBeat, 1, 64, function (v) { store.edit(function (x) { x.rowsPerBeat = v; return true; }); }, 'rows-per-beat')
      ]);
    }
    // from: the element the box hangs from; the readout unless a menu opens it.
    var anchor = readout;
    function open(from) {
      if (box) { close(); return; }
      anchor = from && from.getBoundingClientRect ? from : readout;
      box = h(doc, 'div', { class: 'key-chooser', role: 'dialog', 'aria-label': t('simple.key'), 'data-help': 'simple.key' });
      root.appendChild(box);
      var boxEl = box;
      // Placed as the Tempo box is: under its anchor, in the app's own pixels (the root's zoom, UIX-043), and kept
      // inside the window with 8 px of air at the right; a box past the edge would widen a touch screen's page.
      function place() {
        var z = ui.zoomOf ? ui.zoomOf(boxEl) : 1;
        var r = anchor.getBoundingClientRect();
        var rr = root.getBoundingClientRect();
        boxEl.style.left = Math.max(0, Math.min((r.left - rr.left) / z, rr.width / z - boxEl.offsetWidth - 8)) + 'px';
        boxEl.style.top = ((r.bottom - rr.top) / z + 6) + 'px';
      }
      readout.setAttribute('aria-expanded', 'true');
      draw();
      place();
      if (ui.keepOnScreen) ui.keepOnScreen(boxEl, place);
    }
    ui.keyChooser = { openAt: function (from) { close(); open(from); }, close: close };
    readout.addEventListener('click', function () { open(); });
    readout.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); open(); } });
    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape' && box) close(); });
    doc.addEventListener('pointerdown', function (e) { if (box && !box.contains(e.target) && !readout.contains(e.target) && !anchor.contains(e.target)) close(); });
    store.subscribe(function (state, changed) {
      if (box && (changed.indexOf('song') !== -1)) draw();
      if (box && changed.indexOf('view') !== -1 && state.view !== 'simple') close();
    });
  }

  ui.createWriteStage = createWriteStage;
  ui.attachKeyChooser = attachKeyChooser;
})();
