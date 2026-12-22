// SPDX-License-Identifier: GPL-3.0-or-later
// The Song stage (Simple slice 6, board desktop-21; docs/design/
// simple-mode.md 2.3; help text N.5): the row of named blocks, each saying
// how many times it plays; drag a block to move it, pull its edge to play
// it more or fewer times, right-click or long-press (or the menu key) for
// more; Add a block and Copy block; under the row, one row per part with a
// bar in each block where the part plays, a bar opening that block in
// Write; and the This song panel with Length, Tempo, Key and Repeats from.
// Every change is one step of undo. "Add a part" (release 2) and "Check my
// song" (M6.3) are not shown (simple-build-plan.md 1). Loaded on first use
// (NFR-008); the workings are in song-model.js.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var PARTS = ['tune', 'chords', 'bass', 'drums'];
  var COLOUR = { tune: 'var(--part-1)', chords: 'var(--part-4)', bass: 'var(--part-2)', drums: 'var(--part-3)' };
  // A block's width on the board: 104 px playing once, 55 px more for each
  // time after [M: measured on desktop-21, 26 November 2026]. Narrower in
  // proportion when the row would not fit; never below half [A], past which
  // the row scrolls.
  var ONCE = 104, AGAIN = 55, GAP = 6, LEAST = 0.5;
  var EDGE = 8;           // px at a block's right that pull its edge [A]
  var DRAG = 5;           // px a mouse press moves before it is a drag [A]; a finger: ui.TOUCH_SLOP,
                          // so a finger that rests within it still gets its long press
  // Android's long-press time [P: ViewConfiguration.DEFAULT_LONG_PRESS_TIMEOUT, 500 ms].
  var LONG_PRESS = 500;

  var step = AGAIN;       // the width of one more play now, for the tests

  // doc: the page. store: the app's store.
  // options: { soundParts(parts, rows) }: hears the start of a block chosen.
  // -> { element, update(state, changed), stale(), hint() }
  function createSongStage(doc, store, options) {
    var h = ui.h, t = ui.t, model = ui.songModel;
    var o = options || {};
    var soundParts = o.soundParts || function () {};

    function song() { return store.state.song; }
    function chosen() { return model.blockAt(song(), store.state.position); }
    function edit(change) { return store.edit(change); }

    var element = h(doc, 'section', { class: 'song-stage', role: 'document', 'aria-label': t('simple.stage.song') });
    var stale = true;
    var list = [];        // the blocks drawn
    var scale = 1;
    var zoom = 1;     // 1.7: times the scale that fits the song in the room
    var fitRoom = 0;

    // ---- the heading
    var summary = h(doc, 'span', { class: 'song-summary', 'data-help': 'simple.song-summary' });
    var addButton = h(doc, 'button', { class: 'button', type: 'button', 'data-help': 'simple.add-block', on: { click: addBlock } },
      [ui.icon(doc, 'plus', 14), h(doc, 'span', { text: t('simple.add-block') })]);
    var copyButton = h(doc, 'button', { class: 'button', type: 'button', 'data-help': 'simple.copy-block', on: { click: function () { copyBlock(chosen()); } } },
      [h(doc, 'span', { text: t('simple.copy-block') })]);
    // The way in to the project's other songs (EDT-013; the Songs in this project screen, songs.js).
    var songsButton = h(doc, 'button', { class: 'button song-songs', type: 'button', 'data-help': 'songs.screen', on: { click: function () { store.set({ songsScreen: true }); } } },
      [h(doc, 'span', { text: t('songs.title') })]);
    // The heading folds what it has no room for into More, the last item first (UIX-039; src/ui/fold-orders.js
    // 'simple-song-head').
    var fold = ui.foldMark;
    var foldMore = ui.foldMoreButton(doc);
    var head = h(doc, 'div', { class: 'song-head' }, [
      fold(h(doc, 'h2', { class: 'song-heading', text: t('simple.stage.song') }), 'heading'),
      fold(summary, 'summary'),
      h(doc, 'span', { class: 'grow' }),
      fold(ui.interact.chooseSwitch(doc, store), 'choose'),
      fold(ui.interact.zoomTools(doc, 'song-blocks'), 'zoom'),
      fold(addButton, 'add'), fold(copyButton, 'copy'), fold(songsButton, 'songs'),
      fold(foldMore, 'more')
    ]);
    ui.foldRow(doc, head, 'simple-song-head', { more: foldMore, tools: function () { return false; }, menu: 'write-folded' });

    // ---- the row of blocks and the parts under it
    var blockTrack = h(doc, 'div', { class: 'song-track song-blocks', role: 'group', 'aria-label': t('song.blocks') });
    var blockRow = h(doc, 'div', { class: 'song-row' }, [
      h(doc, 'div', { class: 'song-label song-drag', text: t('song.drag') }),
      blockTrack
    ]);
    var partTracks = {};
    var partSounds = {};
    var partRows = PARTS.map(function (part) {
      partTracks[part] = h(doc, 'div', { class: 'song-track' });
      partSounds[part] = h(doc, 'span', { class: 'song-part-sound' });
      return h(doc, 'div', { class: 'song-row song-part', 'data-part': part, style: '--part: ' + COLOUR[part] }, [
        h(doc, 'div', { class: 'song-label song-part-label', 'data-help': 'simple.part-row' }, [
          h(doc, 'span', { class: 'chip-dot', 'aria-hidden': 'true' }),
          h(doc, 'span', { class: 'song-part-name', text: t('part.' + part) }),
          partSounds[part]
        ]),
        partTracks[part]
      ]);
    });
    // The playhead: a line down the blocks and the parts at the place playing (UIX-015).
    var playLine = h(doc, 'div', { class: 'song-playhead', 'aria-hidden': 'true', hidden: true });
    // An imported song's parts, one for each channel (docs/design/imported-songs.md 5.1), in place of the four.
    var cellRows = h(doc, 'div', { class: 'song-cell-parts' });
    var partsBox = h(doc, 'div', { class: 'song-parts', role: 'group', 'aria-label': t('song.parts') }, partRows.concat([cellRows]));
    var grid = h(doc, 'div', { class: 'song-grid' }, [blockRow, partsBox, playLine]);
    // The time bar over the blocks: the whole song in seconds and bars, one lane a part, lined up with the blocks' row (UIX-030).
    var timeBar = ui.createTimeBar(doc, store, {
      scope: 'song', kind: 'parts', label: 'timebar.label.song', head: 'timebar.whole-song', blocks: true,
      align: function () {
        // The strip spans the tiles' row exactly: from the first tile's left edge to the last one's right.
        var tiles = blockTrack.children;
        var g = grid.getBoundingClientRect();
        if (!tiles.length) return { left: 234, width: 0, scroll: 0 };
        var a = tiles[0].getBoundingClientRect(), z = tiles[tiles.length - 1].getBoundingClientRect();
        return { left: a.left - g.left + grid.scrollLeft, width: z.right - a.left, scroll: grid.scrollLeft };
      }
    });
    grid.addEventListener('scroll', function () { timeBar.place(); });
    var main = h(doc, 'div', { class: 'song-main' }, [head, timeBar.element, grid]);

    // ---- This song
    function fact(label, value, help) {
      return h(doc, 'div', { class: 'song-fact', 'data-help': help }, [h(doc, 'span', { class: 'song-fact-label', text: label }), value]);
    }
    var lengthOut = h(doc, 'output', { class: 'song-length song-value' });
    var lengthBars = h(doc, 'span', { class: 'song-length-second', 'data-help': 'simple.song-summary' });
    var tempoOut = h(doc, 'output', { class: 'song-tempo song-value' });
    var keyOut = h(doc, 'output', { class: 'song-key song-value' });
    var fromSelect = h(doc, 'select', { class: 'song-repeats note-field', 'aria-label': t('simple.repeats-from'), 'data-help': 'simple.repeats-from' });
    // The loop's start and end on the blocks' edges (EXP-014): a change
    // that would put the end before the start is refused, and why is said.
    function setLoop(kind, i) {
      var why = model.loopRefusal(song(), kind, i);
      if (why) {
        store.set({ notice: ui.loopPlaces.reason(why) });
        draw();
        return;
      }
      edit(function (s) { return kind === 'start' ? model.setRepeatsFrom(s, i) : model.setLoopEndsAfter(s, i); });
    }
    fromSelect.addEventListener('change', function () { setLoop('start', +fromSelect.value); });
    var endSelect = h(doc, 'select', { class: 'song-loop-end note-field', 'aria-label': t('loop.ends-after'), 'data-help': 'loop.ends-after' });
    endSelect.addEventListener('change', function () { setLoop('end', +endSelect.value); });
    // The loop tick (EXP-014): ticked, the song loops; unticked, it plays once and stops. One step either way.
    var loopTick = h(doc, 'input', { type: 'checkbox', class: 'song-loops-tick', 'aria-label': t('loop.song-loops'), 'data-help': 'loop.song-loops' });
    loopTick.addEventListener('change', function () {
      var on = loopTick.checked;
      edit(function (s) { App.core.setPlaysOnce(s, !on); });
    });
    var panel = h(doc, 'aside', { class: 'song-panel', 'aria-label': t('song.this-song') }, [
      h(doc, 'div', { class: 'song-card' }, [
        h(doc, 'div', { class: 'song-panel-title', text: t('song.this-song') }),
        fact(t('song.length'), h(doc, 'span', { class: 'song-length-both' }, [lengthOut, lengthBars]), 'simple.song-summary'),
        fact(t('simple.tempo'), tempoOut, 'simple.tempo'),
        fact(t('simple.key'), keyOut, 'simple.key'),
        fact(t('simple.repeats-from'), fromSelect, 'simple.repeats-from'),
        fact(t('loop.ends-after'), endSelect, 'loop.ends-after'),
        fact(t('loop.song-loops'), loopTick, 'loop.song-loops')
      ])
    ]);

    element.appendChild(main);
    element.appendChild(panel);

    // ---- the changes
    function choose(index) {
      var b = model.blocks(song())[index];
      if (b) store.set({ position: b.start, row: 0, note: null });
    }
    function addBlock() {
      var at = -1;
      edit(function (s) { at = model.add(s); return at >= 0; });
      if (at >= 0) choose(at);
    }
    function copyBlock(index) {
      var b = model.blocks(song())[index];
      if (!b) return;
      var name = t('song.copy-name', { block: model.blockName(song(), b) });
      var at = -1;
      edit(function (s) { at = model.copy(s, index, name); return at >= 0; });
      if (at >= 0) choose(at);
    }
    // The block chosen stays chosen wherever it goes: its first position in
    // the new order is worked out from the blocks moved the same way (two
    // blocks that meet join, but the positions are the same).
    function moveBlock(from, to) {
      var before = model.blocks(song());
      var picked = before[chosen()];
      var moved = edit(function (s) { return model.move(s, from, to); });
      if (!moved || !picked) return;
      var after = before.slice();
      after.splice(to, 0, after.splice(from, 1)[0]);
      var start = 0;
      for (var i = 0; i < after.length && after[i] !== picked; i++) start += after[i].count;
      store.set({ position: start, row: 0, note: null });
    }
    function setPlays(index, count) {
      edit(function (s) { return model.setPlays(s, index, count); });
    }
    function rename(index) {
      var tile = blockTrack.children[index];
      if (!tile) return;
      var b = list[index];
      var nameEl = tile.querySelector('.song-block-name');
      var field = h(doc, 'input', { class: 'song-block-rename', type: 'text', 'aria-label': t('write.block-name'), 'data-help': 'simple.block' });
      field.value = b.name || '';
      var done = false;
      function finish(keep) {
        if (done) return;
        done = true;
        var name = field.value.trim();
        if (field.parentNode) field.parentNode.replaceChild(nameEl, field);
        if (keep && name !== (b.name || '')) {
          edit(function (s) {
            if (name) s.patterns[b.pattern].name = name; else delete s.patterns[b.pattern].name;
            return true;
          });
        }
      }
      // Keys typed here are the field's, not the frame's.
      field.addEventListener('keydown', function (e) {
        e.stopPropagation();
        if (e.key === 'Enter') { e.preventDefault(); finish(true); }
        else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
      });
      field.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
      field.addEventListener('click', function (e) { e.stopPropagation(); });
      // The field keeps the browser's own menu (cut, copy and paste), not the block's.
      field.addEventListener('contextmenu', function (e) { e.stopPropagation(); });
      field.addEventListener('blur', function () { finish(true); });
      nameEl.parentNode.replaceChild(field, nameEl);
      field.focus();
      field.select();
    }

    // ---- right-click, long-press or the menu key: the block's own menu (interaction.md 1.5,
    // section 2): its own actions, Play from here, the Edit menu's five commands, What is this?
    function openMenu(index, at) {
      var tile = blockTrack.children[index];
      if (!tile) return;
      // A right click on a block not chosen chooses it, so the Edit rows act on it.
      if (!isPicked(index)) { picked = null; pickAnchor = index; choose(index); tile = blockTrack.children[index] || tile; }
      var b = list[index];
      var s = song();
      var last = list.length - 1;
      var full = s.positions.length >= model.MOST_POSITIONS;
      ui.interact.openItemMenu(tile, {
        view: 'song-blocks', label: t('song.menu', { block: model.blockName(s, b) }), at: at || null, words: 'simple',
        own: [
          { key: 'song.menu.rename', run: function () { rename(index); } },
          { key: 'song.menu.earlier', run: index > 0 ? function () { moveBlock(index, index - 1); } : null },
          { key: 'song.menu.later', run: index < last ? function () { moveBlock(index, index + 1); } : null },
          { key: 'song.menu.more', run: !full ? function () { setPlays(index, b.count + 1); } : null },
          { key: 'song.menu.fewer', run: b.count > 1 ? function () { setPlays(index, b.count - 1); } : null },
          { key: 'block.copy-new', run: !full ? function () { copyBlock(index); } : null },
          { key: 'loop.start-position', run: function () { setLoop('start', index); } },
          { key: 'loop.end-position', run: function () { setLoop('end', index); } },
          { key: 'song.menu.tempo', run: ui.tempoBox ? function () { ui.tempoBox.openAt({ position: b.start, row: 0, anchor: tile }); } : null },
          { key: 'fromnotes.menu', run: model.notesForSound(s, b.pattern) ? function () {
            var found = model.notesForSound(song(), b.pattern);
            if (!found) return;
            ui.interact.soundTool('fromNotes', { doc: doc, store: store, view: 'simple', partName: ui.t('part.' + found.part, null, 'simple'), items: found.items });
          } : null }
        ],
        play: ui.interact.playRows({ view: 'song-blocks', this: spanOf(index, index), here: { position: b.start, row: 0 } }),
        editWords: { remove: 'song.menu.remove' }
      });
    }
    // A double click opens the block in Write (section 2).
    function openInWrite(index) {
      var b = list[index];
      if (!b) return;
      store.set({ position: b.start, row: 0, note: null, stage: 'write' });
    }

    // ---- a block: click to choose, drag to move, pull the edge
    function hearStart(b) {
      var p = song().patterns[b.pattern];
      var parts = p && p.parts;
      if (!parts) return;
      var bar = ui.rollModel ? ui.rollModel.stepsPerBar(song()) : 16;
      var heard = {};
      var any = false;
      ['tune', 'chords', 'bass'].forEach(function (part) {
        var notes = (parts[part] || []).filter(function (n) { return n.row < bar; });
        if (notes.length) { heard[part] = notes; any = true; }
      });
      // Heard unless Settings says not (interaction.md 1.9).
      if (any && ui.interact.hearing()) soundParts(heard, bar);
    }

    function widthOf(count) { return Math.round((ONCE + AGAIN * (count - 1)) * scale); }

    function makeTile(b, index, current) {
      var name = h(doc, 'span', { class: 'song-block-name', text: model.blockName(song(), b) });
      var tm = App.core.songTimes(song()).blocks[b.start];
      var lw = ui.timeModel.lengthWords(song(), tm ? tm.length : 0, song().patterns[b.pattern].rows, ui.timeModel.leads(store.state));
      var length = h(doc, 'span', { class: 'song-block-time', text: lw.first });
      var second = h(doc, 'span', { class: 'song-block-second', text: lw.second });
      var plays = h(doc, 'span', { class: 'song-block-plays', text: model.playsWords(b.count) });
      // A block that changes the tempo at its start says so under its name.
      var changed = b.start > 0 && ui.writeTools.changesIn(song(), b.pattern).some(function (c) { return c.row === 0; });
      var tempo = changed ? h(doc, 'span', { class: 'song-block-tempo', text: t('song.tempo-from', { bpm: ui.writeTools.tempoAt(song(), b.start, 0) }) }) : null;
      var tile = h(doc, 'button', {
        class: 'song-block' + (isPicked(index) ? ' ia-chosen' : ''), type: 'button', 'data-help': 'simple.block', 'aria-current': current ? 'true' : 'false',
        'data-ia-item': 'b' + index,
        'aria-haspopup': 'menu', style: 'width: ' + widthOf(b.count) + 'px'
      }, [name, length, tempo, second, plays, h(doc, 'span', { class: 'song-block-edge', 'aria-hidden': 'true' })]);

      var press = null;
      var timer = null;
      tile.addEventListener('pointerdown', function (e) {
        if (e.button !== 0) return;
        var box = tile.getBoundingClientRect();
        press = { x: e.clientX, y: e.clientY, drag: e.pointerType === 'touch' ? ui.TOUCH_SLOP : DRAG, mode: e.clientX >= box.right - EDGE ? 'edge' : 'press', id: e.pointerId, width: box.width };
        if (tile.setPointerCapture) tile.setPointerCapture(e.pointerId);
        if (e.pointerType === 'touch') {
          timer = window.setTimeout(function () { timer = null; press = null; openMenu(index); }, LONG_PRESS);
        }
      });
      tile.addEventListener('pointermove', function (e) {
        if (!press || e.pointerId !== press.id) return;
        var dx = e.clientX - press.x;
        if (press.mode === 'press' && Math.abs(dx) >= press.drag) {
          press.mode = 'move';
          tile.classList.add('dragging');
          var mine = press;
          press.session = ui.interact.beginDrag({ kind: 'move', copies: true, cancel: function () {
            if (press === mine) press = null;
            tile.classList.remove('dragging');
            tile.style.transform = '';
            swallowing = true;
            draw();
          } });
        }
        if (press.session) press.session.update(e);
        if (timer && (press.mode === 'move' || Math.hypot(dx, e.clientY - press.y) > ui.TOUCH_SLOP)) { window.clearTimeout(timer); timer = null; }
        if (press.mode === 'move') {
          tile.style.transform = 'translateX(' + dx + 'px)';
        } else if (press.mode === 'edge') {
          var count = playsFor(b, dx);
          tile.style.width = widthOf(count) + 'px';
          plays.textContent = model.playsWords(count);
          press.count = count;
        }
      });
      function end(e, cancelled) {
        if (timer) { window.clearTimeout(timer); timer = null; }
        if (!press || e.pointerId !== press.id) return;
        var p = press;
        press = null;
        tile.classList.remove('dragging');
        tile.style.transform = '';
        var copying = false;
        if (p.session) { p.session.update(e); copying = p.session.copy(); p.session.end(); }
        if (cancelled) { draw(); return; }
        if (p.mode === 'move' && copying) {
          swallowClick();
          copyBlockTo(index, dropIndex(index, e.clientX));
        } else if (p.mode === 'move') {
          swallowClick();
          moveBlock(index, dropIndex(index, e.clientX));
        } else if (p.mode === 'edge' && p.count !== undefined && p.count !== b.count) {
          swallowClick();
          setPlays(index, p.count);
        } else if (p.mode === 'edge') {
          swallowClick();
          tile.style.width = widthOf(b.count) + 'px';
          plays.textContent = model.playsWords(b.count);
        }
      }
      tile.addEventListener('pointerup', function (e) { end(e, false); });
      tile.addEventListener('pointercancel', function (e) { end(e, true); });
      tile.addEventListener('click', function (e) {
        var how = ui.interact.how(e, ui.interact.chooseOn());
        if (how === 'only') {
          picked = null;
          pickAnchor = index;
          choose(index);
          hearStart(b);
          return;
        }
        var next = ui.interact.pick(allIds(), chosenIds(), 'b' + pickAnchor, 'b' + index, how);
        pickAnchor = Number(String(next.anchor || 'b' + index).slice(1));
        setPicked(next.chosen.map(function (id) { return Number(id.slice(1)); }));
      });
      tile.addEventListener('contextmenu', function (e) { e.preventDefault(); openMenu(index, e.isTrusted && (e.clientX || e.clientY) ? { x: e.clientX, y: e.clientY } : null); });
      tile.addEventListener('dblclick', function (e) { e.preventDefault(); openInWrite(index); });
      tile.addEventListener('keydown', function (e) {
        if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) {
          e.preventDefault(); e.stopPropagation(); openMenu(index);
        } else if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
          // Alt and an arrow move the block, as a drag does.
          e.preventDefault(); e.stopPropagation();
          var to = index + (e.key === 'ArrowLeft' ? -1 : 1);
          if (to >= 0 && to < list.length) { moveBlock(index, to); focusBlock(to); }
        }
      });
      return tile;
    }
    // ---- the interaction standard's shared layer (interact.js; interaction.md 1.1 to 1.4)
    var picked = null;      // the blocks chosen as a list, or null: the block where the song is
    var pickAnchor = 0;     // where a Shift range starts
    function isPicked(i) { return picked ? picked.indexOf(i) !== -1 : i === chosen(); }
    function allIds() { return list.map(function (b, i) { return 'b' + i; }); }
    function pickedList() { return picked ? picked.slice().sort(function (a, b) { return a - b; }) : (chosen() >= 0 && chosen() < list.length ? [chosen()] : []); }
    function chosenIds() { return pickedList().map(function (i) { return 'b' + i; }); }
    function setPicked(indices) { picked = indices.filter(function (i) { return i >= 0 && i < list.length; }); mark(); }
    function copyName(b) { return t('song.copy-name', { block: model.blockName(song(), b) }); }
    function copyBlockTo(from, to) {
      var name = copyName(list[from]);
      edit(function (s) { return model.copyBlockTo(s, from, to, name) >= 0; });
    }
    function clipOf(indices) { return { kind: 'blocks', data: model.clipOfBlocks(song(), indices, copyName) }; }
    // Blocks from the clipboard as new blocks straight after the last chosen
    // one (the Song row has no cursor, and its playhead is the chosen block's
    // start), chosen afterwards.
    function pasteBlocksAfter(c) {
      if (!c || c.kind !== 'blocks' || !c.data.blocks.length) return false;
      var chosenNow = pickedList();
      var at = chosenNow.length ? chosenNow[chosenNow.length - 1] + 1 : list.length;
      var where = -1;
      edit(function (s) { where = model.pasteBlocks(s, at, c.data.blocks); return where >= 0; });
      if (where < 0) return false;
      var made = [];
      for (var i = 0; i < c.data.blocks.length; i++) made.push(where + i);
      picked = made;
      mark();
      return true;
    }
    function removePicked() {
      var gone = pickedList();
      if (!gone.length || gone.length >= list.length) return false;
      edit(function (s) { return model.removeBlocks(s, gone); });
      picked = null;
      return true;
    }
    // Every chosen block one place earlier or later; none moves if one would leave the row.
    function nudgePicked(by) {
      var move = pickedList();
      if (!move.length) return false;
      if (by > 0 ? move[move.length - 1] + 1 >= list.length : move[0] - 1 < 0) return false;
      var keepPicked = picked !== null;
      edit(function (s) { return model.nudgeBlocks(s, move, by); });
      if (keepPicked || move.length > 1) { picked = move.map(function (i) { return i + by; }); mark(); }
      else { var b = model.blocks(song())[move[0] + by]; if (b) store.set({ position: b.start, row: 0, note: null }); }
      return true;
    }
    // A box drawn on the empty part of the row chooses the blocks it touches (1.1).
    var boxEl = h(doc, 'div', { class: 'ia-box', 'aria-hidden': 'true' });
    var boxing = null;
    blockTrack.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 || e.pointerType === 'touch' || e.target !== blockTrack) return;
      var r = blockTrack.getBoundingClientRect();
      boxing = { x0: e.clientX, y0: e.clientY, add: e.shiftKey, before: chosenIds(), left: r.left, top: r.top, scroll: blockTrack.scrollLeft };
      if (blockTrack.setPointerCapture) { try { blockTrack.setPointerCapture(e.pointerId); } catch { /* not captured */ } }
      e.preventDefault();
    });
    blockTrack.addEventListener('pointermove', function (e) {
      if (!boxing) return;
      var x0 = Math.min(boxing.x0, e.clientX), x1 = Math.max(boxing.x0, e.clientX);
      var y0 = Math.min(boxing.y0, e.clientY), y1 = Math.max(boxing.y0, e.clientY);
      if (!boxEl.parentNode) blockTrack.appendChild(boxEl);
      ui.placeBox(boxEl, boxing, x0, y0, x1, y1, { scrollLeft: boxing.scroll, minHeight: 4 });
      var inside = [];
      Array.prototype.forEach.call(blockTrack.querySelectorAll('.song-block'), function (tile, i) {
        var b = tile.getBoundingClientRect();
        if (b.right >= x0 && b.left <= x1) inside.push('b' + i);
      });
      boxing.ids = ui.interact.boxPick(boxing.before, inside, boxing.add);
    });
    function endBox() {
      if (!boxing) return;
      var ids = boxing.ids;
      boxing = null;
      if (boxEl.parentNode) boxEl.parentNode.removeChild(boxEl);
      if (ids) setPicked(ids.map(function (id) { return Number(id.slice(1)); }));
    }
    blockTrack.addEventListener('pointerup', endBox);
    blockTrack.addEventListener('pointercancel', function () { boxing = null; if (boxEl.parentNode) boxEl.parentNode.removeChild(boxEl); });

    ui.interact.register('song-blocks', {
      root: blockTrack, axis: 'x',
      span: function () { var l = pickedList(); return l.length ? spanOf(l[0], l[l.length - 1]) : null; },
      openMenu: function () { var l = pickedList(); if (!l.length) return false; openMenu(l[0]); return true; },
      probe: function () {
        var s = song();
        var tiles = blockTrack.querySelectorAll('.song-block');
        var step = tiles.length > 1 ? tiles[1].getBoundingClientRect().left - tiles[0].getBoundingClientRect().left : ONCE * scale;
        return {
          axis: 'x', unit: 1, step: step, chosen: chosenIds(),
          // p: what the block holds (its first note), so a copy shows as the same.
          items: list.map(function (b, i) {
            var first = null;
            (App.core.positionCells(s.patterns[b.pattern]) || []).forEach(function (ch) { ch.forEach(function (c) { if (first === null && c && typeof c.note === 'number') first = c.note; }); });
            return { id: 'b' + i, t: i, p: first, len: 1 };
          })
        };
      },
      selectAll: function () { setPicked(list.map(function (b, i) { return i; })); },
      choose: function (ids) { setPicked(ids.map(function (id) { return Number(id.slice(1)); })); },
      clear: function () { if (!pickedList().length) return false; setPicked([]); return true; },
      copy: function () { var l = pickedList(); return l.length ? clipOf(l) : null; },
      paste: pasteBlocksAfter,
      remove: removePicked,
      duplicate: function () { var l = pickedList(); return l.length ? pasteBlocksAfter(clipOf(l)) : false; },
      nudge: nudgePicked
    });

    // ---- part bars (EDT-026; interaction.md 1.1, 1.3): one part of one block is an item. A plain click opens it
    // in Write as before; Ctrl+click (or the Choose switch) and Shift+click choose bars, Ctrl+A every bar, a long
    // press then drag draws a box. Cut, Copy, Paste and Delete (Clear this part in this block) act on the bars
    // chosen, each one undo step; a paste goes into the part chosen (D0k, 11 December 2026). Four-part songs only:
    // an imported song's channel bars open in Write as before.
    var barPicks = [];
    var barAnchor = null;
    function barIsPicked(id) { return barPicks.indexOf(id) !== -1; }
    function barIds() {
      if (partRows[0].hidden) return [];
      var out = [];
      list.forEach(function (b, i) { PARTS.forEach(function (p) { out.push(p + ':' + i); }); });
      return out;
    }
    function pickOfBar(id) { var x = String(id).split(':'); return { part: x[0], block: Number(x[1]) }; }
    function markBars() {
      Array.prototype.forEach.call(partsBox.querySelectorAll('.song-bar[data-ia-item]'), function (el) { el.classList.toggle('ia-chosen', barIsPicked(el.getAttribute('data-ia-item'))); });
    }
    function setBars(ids) { var all = barIds(); barPicks = ids.filter(function (id) { return all.indexOf(id) !== -1; }); markBars(); }
    function pressBar(e, id, open) {
      var how = ui.interact.how(e, ui.interact.chooseOn());
      if (how === 'only') { barAnchor = id; if (barPicks.length) setBars([]); if (open) open(); return; }
      var next = ui.interact.pick(barIds(), barPicks, barAnchor, id, how);
      barAnchor = next.anchor || id;
      setBars(next.chosen);
    }
    function barsChange(fn) { return edit(function (s) { return fn(s); }); }
    ui.interact.register('song-parts', {
      root: partsBox, axis: 'x',
      probe: function () {
        var bar = partsBox.querySelector('.song-bar[data-ia-item]');
        return {
          axis: 'x', unit: 1, step: bar ? bar.getBoundingClientRect().width : 0, chosen: barPicks.slice(),
          items: barIds().map(function (id) { var k = pickOfBar(id); return { id: id, t: k.block, p: PARTS.indexOf(k.part), len: 1 }; })
        };
      },
      selectAll: function () { setBars(barIds()); },
      choose: function (ids) { setBars(ids); },
      clear: function () { if (!barPicks.length) return false; setBars([]); return true; },
      copy: function () { return barPicks.length ? { kind: 'part-bars', data: { bars: model.copyPartBars(song(), barPicks.map(pickOfBar)) } } : null; },
      paste: function (c) {
        if (!c || c.kind !== 'part-bars' || !c.data || !c.data.bars || !barPicks.length) return false;
        var targets = barPicks.map(pickOfBar);
        return barsChange(function (s) { return model.pastePartBars(s, targets, c.data.bars); });
      },
      remove: function () {
        if (!barPicks.length) return false;
        var picks = barPicks.map(pickOfBar);
        return barsChange(function (s) { return model.clearPartBars(s, picks); });
      },
      openMenu: function () {
        var el = barPicks.length ? partsBox.querySelector('.song-bar[data-ia-item="' + barPicks[0] + '"]') : null;
        if (!el) return false;
        return ui.interact.openItemMenu(el, barMenu(el)) || true;
      }
    });
    function barMenu(el) {
      var k = pickOfBar(el.getAttribute('data-ia-item'));
      var b = list[k.block];
      // Its own actions first (interaction.md section 2 and the approved board of 12 December 2026): Clear this part
      // in this block, Sound..., Mute, Solo; then the Edit rows. Sound... opens the Sounds stage for that part, as the
      // part's sound is changed elsewhere (the change made there is the undo step); Mute and Solo do what the Arrange
      // stage's buttons do, for every part with a bar chosen: a setting of the screen, heard at once, never the song.
      var clearHere = function () { ui.interact.command('remove', 'song-parts'); };
      var partsChosen = function () {
        var out = [];
        (barPicks.length ? barPicks : [el.getAttribute('data-ia-item')]).forEach(function (id) { var p = pickOfBar(id).part; if (out.indexOf(p) === -1) out.push(p); });
        return out;
      };
      var listen = function (kind) {
        return function () { store.set({ partListening: model.toggleParts(store.state.partListening, kind, partsChosen()) }); };
      };
      var sound = function () { store.set({ stage: 'sounds', start: false, part: k.part, note: null }); };
      return { view: 'song-parts', label: b ? t('part.' + k.part) + ' ' + model.blockName(song(), b) : '', own: [
        { key: 'part.clear-here', cmd: 'clear-here', run: clearHere },
        { key: 'part.sound', cmd: 'part.sound', run: sound },
        { key: 'part.mute', cmd: 'part.mute', run: listen('mute') },
        { key: 'part.solo', cmd: 'part.solo', run: listen('solo') }
      ] };
    }
    ui.interact.attachMenus(partsBox, {
      view: 'song-parts',
      itemAt: function (target) {
        var el = target && target.closest ? target.closest('.song-bar[data-ia-item]') : null;
        return el && partsBox.contains(el) ? { el: el, id: el.getAttribute('data-ia-item') } : null;
      },
      menu: function (ctx) {
        if (!barIsPicked(ctx.id)) { barAnchor = ctx.id; setBars([ctx.id]); }
        return barMenu(ctx.el);
      }
    });

    // The click that follows a drag or a pull is not a choice: the row may
    // have been drawn again under the pointer, so it is caught on the row.
    var swallowing = false;
    function swallowClick() {
      swallowing = true;
      window.setTimeout(function () { swallowing = false; }, 0);
    }
    blockTrack.addEventListener('click', function (e) {
      if (!swallowing) return;
      swallowing = false;
      e.stopPropagation();
      e.preventDefault();
    }, true);

    function focusBlock(index) {
      var tile = blockTrack.children[Math.min(index, blockTrack.children.length - 1)];
      if (tile) tile.focus();
    }
    // How many times a block plays with its edge pulled dx px.
    function playsFor(b, dx) {
      var count = Math.round(b.count + dx / (AGAIN * scale));
      return Math.max(1, Math.min(model.mostPlays(song(), list.indexOf(b)), count));
    }
    // Where a block dragged from `from` lands with the pointer at x: after
    // every other block whose middle is left of it.
    function dropIndex(from, x) {
      var to = 0;
      Array.prototype.forEach.call(blockTrack.children, function (tile, i) {
        if (i === from) return;
        var r = tile.getBoundingClientRect();
        if (r.left + r.width / 2 < x) to += 1;
      });
      return to;
    }

    // ---- drawing
    // The room the blocks have at the zoom that fits: the grid's width less the labels' column.
    function labelW() { var l = blockRow.firstChild; return l && l.getBoundingClientRect ? l.getBoundingClientRect().width : 0; }
    function fitScale() {
      // Zoomed, the track is as wide as its blocks: the room is the one it had at the zoom that fits.
      var room = zoom === 1 || !fitRoom ? blockTrack.clientWidth : fitRoom;
      if (zoom === 1) fitRoom = room;
      if (!room) return 1;
      var need = 0;
      list.forEach(function (b, i) { need += ONCE + AGAIN * (b.count - 1) + (i ? GAP : 0); });
      var gaps = GAP * Math.max(0, list.length - 1);
      var s = need > room ? (room - gaps) / (need - gaps) : 1;
      return Math.max(LEAST, Math.min(1, s));
    }

    function draw() {
      headTile = null;
      var s = song();
      list = model.blocks(s);
      if (barPicks.length) barPicks = barPicks.filter(function (id) { return pickOfBar(id).block < list.length; });
      scale = fitScale() * zoom;
      step = AGAIN * scale;
      var current = chosen();
      ui.clear(blockTrack);
      list.forEach(function (b, i) { blockTrack.appendChild(makeTile(b, i, i === current)); });
      var cp = App.core.channelParts;
      var cellList = cp && cp.isCellSong(s) ? cp.partList(s) : null;
      partRows.forEach(function (row) { row.hidden = !!cellList; });
      ui.clear(cellRows);
      (cellList || []).forEach(function (p) {
        var name = ui.rollModel.channelPartName(cellList, p.key);
        var track = h(doc, 'div', { class: 'song-track' });
        list.forEach(function (b) {
          var w = 'width: ' + widthOf(b.count) + 'px';
          var plays = (App.core.positionCells(s.patterns[b.pattern])[p.channel] || []).some(function (c) { return c && typeof c.note === 'number'; });
          if (!plays) { track.appendChild(h(doc, 'span', { class: 'song-bar', 'aria-hidden': 'true', style: w })); return; }
          track.appendChild(h(doc, 'button', {
            class: 'song-bar on', type: 'button', style: w, 'data-help': 'simple.part-row',
            'aria-label': t('song.bar', { part: name, block: model.blockName(s, b) }),
            on: { click: function () { store.set({ stage: 'write', position: b.start, row: 0, part: p.key, note: null }); } }
          }));
        });
        cellRows.appendChild(h(doc, 'div', { class: 'song-row song-part', 'data-part': p.key, style: '--part: ' + ui.rollModel.channelColour(p.key) }, [
          h(doc, 'div', { class: 'song-label song-part-label', 'data-help': 'simple.part-row' }, [
            h(doc, 'span', { class: 'chip-dot', 'aria-hidden': 'true' }),
            h(doc, 'span', { class: 'song-part-name', text: name }),
            h(doc, 'span', { class: 'song-part-sound', text: String.fromCharCode(65 + p.channel) })
          ]),
          track
        ]));
      });
      PARTS.forEach(function (part) {
        if (cellList) return;
        partSounds[part].textContent = model.partSound(s, part);
        var track = partTracks[part];
        ui.clear(track);
        list.forEach(function (b) {
          var w = 'width: ' + widthOf(b.count) + 'px';
          var id = part + ':' + list.indexOf(b), picked0 = barIsPicked(id) ? ' ia-chosen' : '';
          if (!model.partPlays(s, b.pattern, part)) {
            track.appendChild(h(doc, 'span', { class: 'song-bar' + picked0, 'aria-hidden': 'true', style: w, 'data-ia-item': id,
              on: { click: function (e) { pressBar(e, id, null); } } }));
            return;
          }
          track.appendChild(h(doc, 'button', {
            class: 'song-bar on' + picked0, type: 'button', style: w, 'data-help': 'simple.part-row', 'data-ia-item': id,
            'aria-label': t('song.bar', { part: t('part.' + part), block: model.blockName(s, b) }),
            on: { click: function (e) { pressBar(e, id, function () { store.set({ stage: 'write', position: b.start, row: 0, part: part, note: null }); }); } }
          }));
        });
      });
      var seconds = App.core.playingSeconds(s);
      summary.textContent = model.summary(s, seconds);
      // The song's length both ways (UIX-030): the one that leads first.
      var totalRows = s.positions.reduce(function (n, pi) { return n + s.patterns[pi].rows; }, 0);
      var lengthWords = ui.timeModel.lengthWords(s, seconds, totalRows, ui.timeModel.leads(store.state));
      lengthOut.textContent = ui.timeModel.leads(store.state) === 'bars' ? lengthWords.first : model.clock(seconds);
      lengthBars.textContent = ui.timeModel.leads(store.state) === 'bars' ? model.clock(seconds) : lengthWords.second;
      lengthOut.parentNode.setAttribute('data-leads', ui.timeModel.leads(store.state));
      timeBar.redraw();
      tempoOut.textContent = ui.tracker.tempoText(s, App.core.songPace(s), ui.tracker.tempo(s));
      var k = ui.simpleModel.keyName(s.key);
      keyOut.textContent = s.keyUnknown ? t('simple.key.not-set') : t('simple.key.' + k.mode, { note: k.note });
      ui.clear(fromSelect);
      list.forEach(function (b, i) { fromSelect.appendChild(h(doc, 'option', { value: String(i), text: model.blockName(s, b) })); });
      fromSelect.value = String(model.repeatsFrom(s));
      ui.clear(endSelect);
      list.forEach(function (b, i) { endSelect.appendChild(h(doc, 'option', { value: String(i), text: model.blockName(s, b) })); });
      endSelect.value = String(model.loopEndsAfter(s));
      loopTick.checked = !App.core.playsOnce(s);
      // The loop's edges marked on the blocks: where it starts and where it ends.
      var loopFrom = model.repeatsFrom(s), loopTo = model.loopEndsAfter(s);
      Array.prototype.forEach.call(blockTrack.children, function (tile, i) {
        tile.classList.toggle('loop-start', i === loopFrom);
        tile.classList.toggle('loop-end', i === loopTo);
      });
      var full = s.positions.length >= model.MOST_POSITIONS;
      addButton.disabled = full;
      copyButton.disabled = full;
    }

    // Only the marks move when another block is chosen.
    function mark() {
      var current = chosen();
      Array.prototype.forEach.call(blockTrack.querySelectorAll('.song-block'), function (tile, i) {
        tile.setAttribute('aria-current', i === current ? 'true' : 'false');
        tile.classList.toggle('ia-chosen', !!picked && picked.indexOf(i) !== -1);
      });
    }

    // The row fits the room it has: drawn again when the room changes.
    var room = 0;
    if (typeof window.ResizeObserver === 'function') {
      new window.ResizeObserver(function () {
        var now = grid.clientWidth;
        if (now && now !== room) { room = now; if (!stale && fitScale() * zoom !== scale) draw(); }
      }).observe(grid);
    }
    // Zoom (1.7): the blocks wider or narrower; the wheel scrolls along the song.
    ui.interact.attachZoom('song-blocks', {
      scroller: grid, axis: 'x', wheel: 'x', min: 1, max: 8,
      get: function () { return zoom; },
      set: function (z) { zoom = z; grid.classList.toggle('zoomed', z !== 1); draw(); },
      lead: labelW,
      fitZoom: function () { return 1; }
    });
    // The span of a block, or of the chosen blocks (1.6: Play this, Play the choice).
    function spanOf(first, last) {
      var s = song(), a = list[first], b = list[last];
      if (!a || !b) return null;
      var end = b.start + b.count - 1;
      return { fromPosition: a.start, fromRow: 0, toPosition: end, toRow: s.patterns[s.positions[end]].rows - 1 };
    }

    // A block plays its first time across its first ONCE px and each time
    // after across AGAIN px more, so the line is at the row playing within
    // the time through the block that is playing.
    // While it plays, the row keeps the line in sight (UIX-028). The tile's
    // place is measured once for each block played, not each frame.
    var follow = ui.follower(grid, true, window);
    var headTile = null;
    function drawHead(state) {
      var p = state.playRow === null ? null : state.playPosition;
      var at = -1;
      if (p !== null && p !== undefined) list.forEach(function (b, i) { if (p >= b.start && p < b.start + b.count) at = i; });
      var tile = at === -1 ? null : blockTrack.children[at];
      playLine.hidden = !tile;
      if (!tile) return;
      if (!headTile || headTile.tile !== tile) headTile = { tile: tile, left: tile.getBoundingClientRect().left - grid.getBoundingClientRect().left + grid.scrollLeft, width: tile.offsetWidth };
      var b = list[at];
      var rows = (song().patterns[b.pattern] || { rows: 64 }).rows || 64;
      var time = p - b.start;
      var into = (time === 0 ? ONCE * state.playRow / rows : ONCE + AGAIN * (time - 1 + state.playRow / rows)) * scale;
      var x = headTile.left + Math.min(into, headTile.width - 1);
      playLine.style.left = Math.round(x) + 'px';
      if (state.playing && ui.following(state)) follow.keep(x, x + 2);
    }
    // A hand move while the song plays pauses following (UIX-028): the wheel,
    // the scroll bar, a finger scrolling the row; a block being moved is an
    // edit and does not.
    ui.onHandScroll(grid, function () { ui.pauseFollow(store); }, { touch: function () { return !grid.querySelector('.dragging'); } });
    function update(state, changed) {
      timeBar.update(state, changed);
      if (stale || !changed || changed.indexOf('song') !== -1 || changed.indexOf('timeFirst') !== -1 || changed.indexOf('timeDefault') !== -1 || changed.indexOf('stage') !== -1 || changed.indexOf('view') !== -1) {
        stale = false;
        draw();
      } else if (changed.indexOf('position') !== -1) {
        picked = null;
        mark();
      }
      if (!changed || ['song', 'stage', 'view', 'playRow', 'playPosition', 'playing'].some(function (k) { return changed.indexOf(k) !== -1; })) drawHead(state);
    }

    return {
      element: element,
      update: update,
      stale: function () { stale = true; },
      hint: function () { return t('song.hint'); }
    };
  }

  ui.createSongStage = createSongStage;
  // The width one more play adds to a block now, in px (for the tests).
  ui.songStageStep = function () { return step; };
})();
