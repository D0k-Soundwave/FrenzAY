// SPDX-License-Identifier: GPL-3.0-or-later
// The Sounds stage (Simple slice 5, board desktop-20; docs/design/
// simple-mode.md 2.2; help text N.1 and N.4): the families on the left,
// the library of the family chosen with Use for and Find a sound over it,
// and on the right the part's sound with Hear it, its picture, Shape it's
// six sliders and Make it a chord, and the line on the one buzz. A mouse
// over a sound hears it on the part chosen with Use for; a click gives the
// part the sound, one step of undo, and says so. Drum kits are one choice
// each. Every change that can sound does (BGN-005). Loaded on first use
// (NFR-008); the workings are in sounds-model.js.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var MELODIC = ['tune', 'chords', 'bass'];
  var SVG = 'http://www.w3.org/2000/svg';
  var CARD_WAVE = [120, 30];    // the cards' pictures, as the board draws them
  var PANEL_WAVE = [240, 56];   // the panel's picture

  // doc: the page. store: the app's store.
  // options: { soundParts(parts, rows, song), soundDrums(hits, rows, song),
  //            settings: { get(key), set(key, value) } for My sounds }
  // -> { element, update(state, changed), stale(), hint(state) }
  function createSoundsStage(doc, store, options) {
    var h = ui.h, t = ui.t, model = ui.soundsModel, core = App.core;
    var o = options || {};
    var lib = App.presets.library;
    var soundParts = o.soundParts || function () {};
    var soundDrums = o.soundDrums || function () {};

    function song() { return store.state.song; }
    function part() { return MELODIC.indexOf(store.state.part) !== -1 ? store.state.part : 'tune'; }
    function choice() { return model.choiceOf(song(), part()); }
    // ---- My sounds: kept in the browser, one more family after the kits
    var MINE = 'mine';
    var mine = [];
    var hearts = [];          // built-in sounds with a heart
    // Whether My sounds is kept in this browser (my-sounds.md 2): 'yes',
    // 'no' (only for now), or null until the user is asked.
    var storeChoice = null;
    var warnNow = false;      // the once-only warning shows this session
    var askOpen = false;
    function mineEntry(e) { return { id: e.id, name: e.name, family: MINE, range: e.range || null, sound: e.sound }; }
    function soundById(id) {
      if (lib.sounds[id]) return lib.sounds[id];
      for (var i = 0; i < mine.length; i++) if (mine[i].id === id) return mineEntry(mine[i]);
      var chosen = App.core.partSoundsOf(song())[part()];
      if (chosen && typeof chosen === 'object' && chosen.id === id) return { id: id, name: chosen.name, family: MINE, range: null, sound: App.core.soundForm.settingsOf(chosen.sound) };
      return null;
    }
    // My sounds is the first family (my-sounds.md 3), counting hearted built-in sounds.
    function allFamilies() {
      return [{ id: MINE, sounds: mine.map(function (e) { return e.id; }).concat(hearts) }].concat(lib.families);
    }
    function entryOf(id) { return soundById(id) || lib.sounds[App.presets.partSounds[part()].id]; }
    function kitNow() { return core.kitOf(song()).id; }
    function nameOf(entry) {
      var simple = 'sound-name.' + entry.id;
      return ui.hasString(simple) ? t(simple) : entry.name;
    }
    function partName(p) { return t('part.' + p); }
    function noteText(n, flats) { return ui.rollModel.noteName(n, { fifths: flats ? -1 : 0 }); }
    function rangeOf(entry) {
      return entry.range ? { low: noteText(entry.range[0], entry.flats), high: noteText(entry.range[1], entry.flats) } : null;
    }

    var element = h(doc, 'section', { class: 'sounds', role: 'document', 'aria-label': t('simple.stage.sounds') });
    var stale = true;
    var familyId = null;     // the family shown
    var finding = false;     // Find a sound is open
    var lastPart = null;

    // ---- the families
    var familyList = h(doc, 'div', { class: 'family-list' });
    // Make a sound: the three ways, under the families on a desktop and
    // beside them on a tablet or a phone.
    var makeList = h(doc, 'div', { class: 'make-list' });
    var WAYS = ['new', 'copy', 'blend', 'draw'];
    // Draw a wave's name is a stand-in until the help text settles it.
    var wayId = function (m) { return m === 'draw' ? 'sounds.make.draw' : 'sounds.make.' + m; };
    WAYS.forEach(function (m) {
      makeList.appendChild(h(doc, 'button', {
        class: 'make-way', type: 'button', 'data-mode': m, 'data-help': wayId(m), 'aria-pressed': 'false',
        on: { click: function () {
          // On a touch screen the library's families are not beside the ways,
          // so the way that is open is also the way back to the library.
          if (makeMode() === m && store.state.layoutClass !== 'desktop') { leaveMake(); draw(); if (o.changed) o.changed(); return; }
          startMake(m);
        } }
      }, [h(doc, 'span', { class: 'family-name', text: t(wayId(m)) })]));
    });
    var makeNav = h(doc, 'div', { class: 'make-nav' }, [
      h(doc, 'div', { class: 'make-title', text: t('sounds.make') }), makeList
    ]);
    // On a tablet or a phone the three ways are one chip in front of the
    // families until a sound is being made.
    var makeOpen = h(doc, 'button', { class: 'make-open', type: 'button', 'data-help': 'sounds.make.new', text: t('sounds.make'), on: { click: function () { startMake('new'); } } });
    // The touch Choose switch at the right end of the families row while My sounds is shown (a phone held
    // sideways: the approved board from phone-37 has no My sounds heading row; the style sheets show it there only).
    var familiesChoose = ui.interact ? ui.interact.chooseSwitch(doc, store) : null;
    if (familiesChoose) { familiesChoose.classList.add('families-choose'); familiesChoose.hidden = true; }
    var families = h(doc, 'nav', { class: 'sound-families', 'aria-label': t('sounds.families') }, [
      makeOpen,
      h(doc, 'div', { class: 'families-title', text: t('sounds.families') }),
      familyList, makeNav,
      // Draw a wave takes the whole stage (boards desktop-97 and the rest); the note about the sound's being the same everywhere sits at the foot of the list
      // (desktop only, where the Choose switch below is never shown; the switch stays the row's last child for the phone's row end).
      h(doc, 'p', { class: 'make-foot', text: t('sounds.copy.same') }),
      familiesChoose
    ]);
    // ---- an imported song's own sounds (docs/design/imported-songs.md 5.2):
    // "This song", the first family, its sounds under their categories.
    var THIS = 'this-song';
    function ownSounds() {
      var cp = App.core.channelParts;
      return cp && cp.isCellSong(song()) ? cp.soundsOf(song()) : null;
    }
    function drawOwn(list) {
      var parts = App.core.channelParts.partList(song());
      title.textContent = t('imported.this-song');
      count.textContent = t('sounds.count', { n: list.length });
      useForBox.hidden = true;
      ['drums', 'bass', 'chords', 'lead'].forEach(function (cat) {
        var here = list.filter(function (x) { return x.category === cat; });
        if (!here.length) return;
        grid.appendChild(h(doc, 'div', { class: 'sound-group-title', text: t('imported.part.' + cat) }));
        here.forEach(function (x) {
          var kind = x.drum ? t('imported.drum.' + x.drum) : t('imported.part.' + x.category);
          var name = t('imported.sound-name', { kind: kind, n: x.number });
          var partName = ui.rollModel.channelPartName(parts, x.part);
          grid.appendChild(h(doc, 'button', {
            class: 'sound-card own-sound', type: 'button', 'data-help': 'simple.sound-card', 'data-sample': x.sample, 'data-ornament': x.ornament,
            style: '--part: ' + ui.rollModel.channelColour(x.part),
            on: { click: function () { if (o.soundPart) o.soundPart(x.part, { note: x.drum ? 60 : 72, length: 4, sample: x.sample, ornament: x.ornament }); } }
          }, [h(doc, 'span', { class: 'sound-card-name' }, [h(doc, 'span', { class: 'chip-dot', 'aria-hidden': 'true' }), name]),
            h(doc, 'span', { class: 'sound-card-use', text: t('imported.sound-use', { part: partName, n: x.count }) })]));
        });
      });
    }
    function drawFamilies() {
      ui.clear(familyList);
      var own = ownSounds();
      if (own) {
        familyList.appendChild(h(doc, 'button', {
          class: 'sound-family', type: 'button', 'aria-pressed': String(!finding && !makeMode() && familyId === THIS), 'data-help': 'simple.family', 'data-family': THIS,
          'aria-label': t('simple.family', { family: t('imported.this-song'), n: own.length }),
          on: { click: function () { closeFind(); leaveMake(); familyId = THIS; draw(); if (o.changed) o.changed(); } }
        }, [h(doc, 'span', { class: 'family-name', text: t('imported.this-song') }), h(doc, 'span', { class: 'family-count', text: String(own.length) })]));
      }
      var earlierShown = false;
      allFamilies().forEach(function (f) {
        // The sounds there before the chip library: a group of their own, after it.
        if (f.earlier && !earlierShown) {
          earlierShown = true;
          familyList.appendChild(h(doc, 'div', { class: 'families-earlier', text: t('library.earlier') }));
        }
        var name = f.id === MINE ? t('mysounds.title') : t(ui.soundsModel.familyKey(f.id));
        familyList.appendChild(h(doc, 'button', {
          class: 'sound-family', type: 'button', 'aria-pressed': String(!finding && !makeMode() && f.id === familyId), 'data-help': 'simple.family', 'data-family': f.id,
          'aria-label': t('simple.family', { family: name, n: f.sounds.length }),
          on: { click: function () { closeFind(); leaveMake(); familyId = f.id; draw(); if (o.changed) o.changed(); } }
        }, [h(doc, 'span', { class: 'family-name', text: name }), h(doc, 'span', { class: 'family-count', text: String(f.sounds.length) })]));
      });
    }

    // ---- the head: the family's name, Use for, Find a sound
    var title = h(doc, 'span', { class: 'sounds-title' });
    var count = h(doc, 'span', { class: 'sounds-count' });
    var useFor = h(doc, 'div', { class: 'segments use-for', role: 'radiogroup', 'aria-label': t('sounds.use-for'), 'data-help': 'simple.use-for' });
    var useForBox = h(doc, 'div', { class: 'use-for-box', 'data-help': 'simple.use-for' }, [
      h(doc, 'span', { class: 'use-for-label', text: t('sounds.use-for') }), useFor
    ]);
    MELODIC.forEach(function (p) {
      useFor.appendChild(h(doc, 'button', {
        class: 'segment', type: 'button', role: 'radio', 'data-part': p, 'data-help': 'simple.use-for', text: partName(p),
        on: { click: function () { if (store.state.part !== p) { familyId = null; store.set({ part: p, note: null }); } } }
      }));
    });
    var findButton = h(doc, 'button', { class: 'button find-sound', type: 'button', 'data-help': 'simple.find-sound', on: { click: openFind } },
      [ui.icon(doc, 'search', 14), h(doc, 'span', { text: t('simple.find-sound') })]);
    var findField = h(doc, 'input', {
      class: 'sound-find', type: 'search', 'aria-label': t('simple.find-sound'), placeholder: t('simple.find-sound'), 'data-help': 'simple.find-sound', hidden: true,
      on: { input: function () { drawGrid(); }, keydown: function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeFind(); draw(); } } }
    });
    var head = h(doc, 'div', { class: 'sounds-head' }, [title, count, h(doc, 'span', { class: 'grow' }), useForBox, findButton, findField, ui.interact.chooseSwitch(doc, store)]);
    function openFind() {
      finding = true;
      findButton.hidden = true;
      findField.hidden = false;
      findField.value = '';
      draw();
      findField.focus();
    }
    function closeFind() {
      if (!finding) return;
      finding = false;
      findField.value = '';
      findField.hidden = true;
      findButton.hidden = false;
    }

    // ---- the library
    var grid = h(doc, 'div', { class: 'sound-grid' });
    var none = h(doc, 'p', { class: 'sounds-none', hidden: true, text: t('sounds.none') });
    var scroll = h(doc, 'div', { class: 'sound-scroll' }, [grid, none]);
    var main = h(doc, 'div', { class: 'sound-main' }, [head, scroll]);

    function picture(sound, size, cls) {
      var svg = doc.createElementNS(SVG, 'svg');
      svg.setAttribute('class', 'sound-wave' + (cls ? ' ' + cls : ''));
      svg.setAttribute('viewBox', '0 0 ' + size[0] + ' ' + size[1]);
      svg.setAttribute('aria-hidden', 'true');
      var path = doc.createElementNS(SVG, 'path');
      path.setAttribute('d', model.wavePath(sound, size[0], size[1]));
      svg.appendChild(path);
      return svg;
    }

    var playing = { id: null, timer: null, marks: {} };
    function showPlaying(id, seconds) {
      if (playing.timer) window.clearTimeout(playing.timer);
      playing.id = id;
      Object.keys(playing.marks).forEach(function (k) { playing.marks[k].hidden = k !== id; });
      playing.timer = window.setTimeout(function () {
        playing.id = null;
        playing.timer = null;
        Object.keys(playing.marks).forEach(function (k) { playing.marks[k].hidden = true; });
      }, Math.max(300, seconds * 1000));
    }
    function heardFor() { var s = song(); return model.HEAR_STEPS * s.speed / core.rateOf(s) + 0.3; }

    function soundCard(entry, current) {
      var mark = h(doc, 'span', { class: 'sound-playing', text: t('sounds.playing'), hidden: playing.id !== entry.id });
      playing.marks[entry.id] = mark;
      var r = rangeOf(entry);
      var badges = model.badges(entry.sound).map(function (b) {
        return h(doc, 'span', { class: 'badge', 'data-help': 'simple.badge.' + b, text: t('simple.badge.' + b) });
      });
      var cardEl = h(doc, 'button', {
        class: 'sound-card' + (current ? ' current' : '') + (chosenIds.indexOf(entry.id) !== -1 ? ' ia-chosen' : ''), type: 'button', 'data-sound': entry.id, 'data-help': 'simple.sound-card',
        'data-ia-item': entry.id, 'aria-label': t('simple.use-sound', { sound: nameOf(entry), part: partName(part()) }),
        on: {
          click: function (e) { pressCard(entry, e); },
          pointerenter: function (e) { if (e.pointerType === 'mouse' && ui.interact.hearing()) hear(entry); }
        }
      }, [
        h(doc, 'span', { class: 'sound-card-top' }, [h(doc, 'span', { class: 'sound-name', text: nameOf(entry) }), mark]),
        picture(entry.sound, CARD_WAVE),
        h(doc, 'span', { class: 'sound-card-foot' }, [r ? h(doc, 'span', { class: 'sound-range', text: t('sounds.range', r) }) : null].concat(badges))
      ]);
      if (!lib.sounds[entry.id]) return cardEl;
      // A heart on a built-in sound lists it under Favourites in My sounds, without a copy.
      var on = hearts.indexOf(entry.id) !== -1;
      var inNow = inPalette(entry.id);
      cardEl.classList.toggle('spal-in-card', inNow);
      var addBtn = h(doc, 'button', {
        class: 'spal-card-button' + (inNow ? ' in' : ''), type: 'button', 'data-help': 'spal.help.card', 'data-spal': inNow ? 'in' : 'add',
        'aria-label': t(inNow ? 'spal.card.in.label' : 'spal.card.add.label', { sound: nameOf(entry) }), title: t(inNow ? 'spal.card.in.help' : 'spal.card.add.help'),
        text: t(inNow ? 'spal.card.in' : 'spal.card.add'),
        on: { click: function () { togglePalette(entry); } }
      });
      return h(doc, 'div', { class: 'sound-card-wrap' }, [cardEl, addBtn, h(doc, 'button', {
        class: 'mine-heart', type: 'button', 'aria-pressed': String(on), 'aria-label': t('mysounds.favourite') + ' · ' + nameOf(entry), 'data-help': 'mysounds.favourite',
        on: { click: function () { mineHistory.setHearts(on ? hearts.filter(function (x) { return x !== entry.id; }) : hearts.concat([entry.id]), { name: nameOf(entry) }); draw(); } }
      }, [heartIcon(on)])]);
    }
    function heartIcon(on) {
      var svg = doc.createElementNS(SVG, 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('width', '16');
      svg.setAttribute('height', '16');
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('class', 'heart-icon' + (on ? ' on' : ''));
      var p = doc.createElementNS(SVG, 'path');
      p.setAttribute('d', 'M12 21s-7.5-4.6-9.6-9.1C.9 8.6 3 5 6.4 5c2 0 3.6 1.2 4.4 2.6h2.4C14 6.2 15.6 5 17.6 5 21 5 23.1 8.6 21.6 11.9 19.5 16.4 12 21 12 21z');
      svg.appendChild(p);
      return svg;
    }
    function kitCard(id, current) {
      var kit = App.presets.kits[id];
      var mark = h(doc, 'span', { class: 'sound-playing', text: t('sounds.playing'), hidden: playing.id !== id });
      playing.marks[id] = mark;
      return h(doc, 'button', {
        class: 'sound-card kit-card' + (current ? ' current' : ''), type: 'button', 'data-sound': id, 'data-help': 'simple.change-kit',
        'aria-label': kit.name,
        on: {
          click: function () { useKit(id); },
          pointerenter: function (e) { if (e.pointerType === 'mouse' && ui.interact.hearing()) hearKit(id); }
        }
      }, [
        h(doc, 'span', { class: 'sound-card-top' }, [h(doc, 'span', { class: 'sound-name', text: kit.name }), mark]),
        h(doc, 'span', { class: 'sound-card-foot' }, [
          h(doc, 'span', { class: 'sound-range', text: t('sounds.drums', { n: kit.drums.length }) }),
          h(doc, 'span', { class: 'badge', 'data-help': 'simple.badge.hiss', text: t('simple.badge.hiss') })
        ])
      ]);
    }

    function familyOf(id) {
      var all = lib.families.concat(allFamilies()[0]);
      for (var i = 0; i < all.length; i++) if (all[i].sounds.indexOf(id) !== -1) return all[i].id;
      return lib.families[0].id;
    }
    function drawGrid() {
      ui.clear(grid);
      playing.marks = {};
      var current = choice().id;
      if (finding) {
        var found = model.find(lib, findField.value);
        title.textContent = t('simple.find-sound');
        count.textContent = findField.value.trim() ? t('sounds.found', { n: found.length }) : '';
        none.textContent = t('sounds.none');
      none.hidden = !findField.value.trim() || found.length > 0;
        found.forEach(function (id) { grid.appendChild(soundCard(lib.sounds[id], id === current)); });
        useForBox.hidden = false;
        drawFamilies();
        return;
      }
      none.hidden = true;
      if (makeMode()) return;
      var own = familyId === THIS ? ownSounds() : null;
      if (own) { drawOwn(own); return; }
      var f = allFamilies().filter(function (x) { return x.id === familyId; })[0] || lib.families[0];
      title.textContent = t(ui.soundsModel.familyKey(f.id));
      count.textContent = t(f.kits ? 'sounds.count.kits' : 'sounds.count', { n: f.sounds.length });
      useForBox.hidden = !!f.kits;
      if (f.id === MINE) {
        mySounds().draw();
      } else if (f.kits) {
        var kit = kitNow();
        f.sounds.forEach(function (id) { grid.appendChild(kitCard(id, id === kit)); });
      } else if (f.groups) {
        f.groups.forEach(function (g) {
          grid.appendChild(h(doc, 'div', { class: 'sound-group-title', text: t(ui.soundsModel.groupKey(g.id)) }));
          g.sounds.forEach(function (id) { grid.appendChild(soundCard(lib.sounds[id], id === current)); });
        });
      } else {
        f.sounds.forEach(function (id) { grid.appendChild(soundCard(lib.sounds[id], id === current)); });
      }
    }

    // ---- choosing sounds and each sound's own menu (docs/design/interaction.md 1.1, 1.3, 1.5,
    // section 2). A plain click still gives the part the sound (sound first) and chooses that card
    // alone; Shift+click, Ctrl+click and the Choose switch change the choice only; a drag on the
    // empty space draws a box; Ctrl+A and Esc. Copy takes the chosen sounds; Paste keeps them in My
    // sounds (the library itself is fixed: nothing in it moves, is duplicated or deleted). The
    // menu: Hear an example, Keep in My sounds, Favourite, then the Edit rows; a double click uses
    // the sound for the part chosen. The cards of My sounds have their own menu (my-sounds.js).
    var chosenIds = [];
    var anchorId = null;
    function shownIds() { return Array.prototype.map.call(grid.querySelectorAll('.sound-card[data-ia-item]'), function (el) { return el.getAttribute('data-ia-item'); }); }
    function chosenShown() { var on = shownIds(); return chosenIds.filter(function (id) { return on.indexOf(id) !== -1; }); }
    function setChosen(ids) {
      chosenIds = ids.slice();
      Array.prototype.forEach.call(grid.querySelectorAll('.sound-card[data-ia-item]'), function (el) {
        el.classList.toggle('ia-chosen', chosenIds.indexOf(el.getAttribute('data-ia-item')) !== -1);
      });
    }
    function pressCard(entry, e) {
      var ia = ui.interact;
      var mode = ia.how(e, ia.chooseOn());
      var next = ia.pick(shownIds(), chosenShown(), anchorId, entry.id, mode);
      anchorId = next.anchor;
      setChosen(next.chosen);
      if (mode === 'only') useSound(entry);
      else if (next.chosen.indexOf(entry.id) !== -1 && ui.interact.hearing()) hear(entry);
    }
    function chosenEntries() { return chosenShown().map(function (id) { return lib.sounds[id]; }).filter(Boolean); }
    // Keep in My sounds for every chosen sound, as copies.
    function keepChosen() {
      var last = null;
      chosenEntries().forEach(function (entry) { last = keepSound(JSON.parse(JSON.stringify(entry.sound)), nameOf(entry), 'copied'); });
      if (last) store.set({ notice: t('mysounds.kept', { sound: last.name }) });
      return !!last;
    }
    // Favourite: a heart on every chosen sound, or, when all have one, off on all.
    function favouriteChosen() {
      var ids = chosenShown().filter(function (id) { return !!lib.sounds[id]; });
      if (!ids.length) return;
      var all = ids.every(function (id) { return hearts.indexOf(id) !== -1; });
      mineHistory.setHearts(all ? hearts.filter(function (x) { return ids.indexOf(x) === -1; }) : hearts.concat(ids.filter(function (x) { return hearts.indexOf(x) === -1; })), { name: '' });
      draw();
    }
    // A drag on the empty space between and around the cards draws a box (1.1).
    var boxEl = h(doc, 'div', { class: 'ia-box', 'aria-hidden': 'true' });
    var box = null;
    scroll.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 || e.pointerType !== 'mouse') return;
      if (e.target.closest && e.target.closest('.sound-card, .sound-card-wrap, button, input')) return;
      box = { x0: e.clientX, y0: e.clientY, before: chosenShown(), add: e.shiftKey };
      e.preventDefault();
    });
    doc.addEventListener('pointermove', function (e) {
      if (!box) return;
      if (!(e.buttons & 1)) { box = null; if (boxEl.parentNode) boxEl.parentNode.removeChild(boxEl); return; }
      var x0 = Math.min(box.x0, e.clientX), x1 = Math.max(box.x0, e.clientX);
      var y0 = Math.min(box.y0, e.clientY), y1 = Math.max(box.y0, e.clientY);
      var sb = scroll.getBoundingClientRect();
      if (!boxEl.parentNode) scroll.appendChild(boxEl);
      boxEl.style.left = (x0 - sb.left + scroll.scrollLeft) + 'px';
      boxEl.style.top = (y0 - sb.top + scroll.scrollTop) + 'px';
      boxEl.style.width = (x1 - x0) + 'px';
      boxEl.style.height = (y1 - y0) + 'px';
      var inside = [];
      Array.prototype.forEach.call(grid.querySelectorAll('.sound-card[data-ia-item]'), function (el) {
        var b = el.getBoundingClientRect();
        if (b.right >= x0 && b.left <= x1 && b.bottom >= y0 && b.top <= y1) inside.push(el.getAttribute('data-ia-item'));
      });
      var next = ui.interact.boxPick(box.before, inside, box.add);
      anchorId = next.length ? next[next.length - 1] : null;
      setChosen(next);
    });
    doc.addEventListener('pointerup', function () { if (!box) return; box = null; if (boxEl.parentNode) boxEl.parentNode.removeChild(boxEl); });
    ui.interact.register('sounds', {
      root: scroll, axis: 'x',
      probe: function () {
        var cards = grid.querySelectorAll('.sound-card[data-ia-item]');
        var step = cards.length ? cards[0].getBoundingClientRect().width : 0;
        return {
          axis: 'x', unit: 1, step: step, chosen: chosenShown(),
          items: shownIds().map(function (id, i) { return { id: id, t: i, p: 0, len: 1 }; })
        };
      },
      selectAll: function () { var all = shownIds(); anchorId = all[0] || null; setChosen(all); },
      choose: function (ids) { setChosen(ids); },
      clear: function () { if (!chosenShown().length) return false; setChosen([]); return true; },
      copy: function () {
        var list = chosenEntries();
        if (!list.length) return null;
        return { kind: 'sounds', data: { sounds: list.map(function (entry) { return { name: nameOf(entry), sound: JSON.parse(JSON.stringify(entry.sound)) }; }) } };
      },
      paste: function (c) {
        if (!c || c.kind !== 'sounds' || !c.data || !c.data.sounds || !c.data.sounds.length) return false;
        var last = null;
        c.data.sounds.forEach(function (x) { last = keepSound(JSON.parse(JSON.stringify(x.sound)), x.name, 'copied'); });
        store.set({ notice: t('mysounds.kept', { sound: last.name }) });
        return true;
      }
    });
    ui.interact.attachMenus(scroll, {
      view: 'sounds',
      itemAt: function (target) {
        var card = target && target.closest ? target.closest('.sound-card[data-ia-item]') : null;
        return card && scroll.contains(card) ? { el: card, id: card.getAttribute('data-ia-item') } : null;
      },
      current: function () {
        var a = doc.activeElement;
        var card = a && a.closest ? a.closest('.sound-card[data-ia-item]') : null;
        if (!card || !scroll.contains(card)) { var c = chosenShown()[0]; card = c ? grid.querySelector('.sound-card[data-ia-item="' + c + '"]') : null; }
        return card ? { el: card, id: card.getAttribute('data-ia-item') } : null;
      },
      menu: function (ctx) {
        var entry = lib.sounds[ctx.id];
        if (!entry) return null;
        // A right click on a sound not chosen chooses it alone first (the rows act on the choice).
        if (chosenShown().indexOf(ctx.id) === -1) { anchorId = ctx.id; setChosen([ctx.id]); }
        return {
          view: 'sounds', label: nameOf(entry),
          own: [
            { key: 'mysounds.example', cmd: 'example', run: function () { hear(entry); } },
            { key: 'mysounds.keep-song', cmd: 'keep', run: keepChosen },
            { key: 'mysounds.favourite', cmd: 'favourite', run: favouriteChosen, help: 'mysounds.favourite' },
            // Save this sound as a WAV (SND-030).
            { key: 'soundwav.menu', cmd: 'wav', run: function () { saveWav(entry); } }
          ]
        };
      },
      // The main action: use the sound for the part chosen (the first click of the two already did).
      main: function (ctx) {
        var entry = lib.sounds[ctx.id];
        if (!entry) return false;
        if (choice().id !== entry.id) useSound(entry);
        // A double click puts the sound in the palette, or takes it out when it is there (SND-034).
        togglePalette(entry);
        return true;
      }
    });

    // ---- the panel: the part's sound, Shape it, Make it a chord
    var panelName = h(doc, 'span', { class: 'sound-panel-name' });
    var hearButton = h(doc, 'button', { class: 'button hear-it', type: 'button', 'data-help': 'simple.hear-it', on: { click: function () { hearNow(); } } },
      [ui.icon(doc, 'play', 12), h(doc, 'span', { text: t('simple.hear-it') })]);
    var bigWave = h(doc, 'div', { class: 'sound-picture' });
    var about = h(doc, 'p', { class: 'sound-about' });
    // Keep in My sounds: the part's sound, wherever it came from (my-sounds.md 4).
    var keepPartButton = h(doc, 'button', { class: 'button keep-part', type: 'button', 'data-help': 'sounds.copy.keep', text: t('sounds.copy.keep'), on: { click: function () { keepPart(); } } });
    // Hear an example, Play it and Put this example, for a library sound (my-sounds.md 3.2).
    var libSlot = h(doc, 'div', { class: 'lib-slot' });
    var soundCardEl = h(doc, 'div', { class: 'note-card sound-now', 'data-help': 'simple.sound-card' }, [
      h(doc, 'div', { class: 'sound-now-head' }, [panelName, hearButton]), bigWave, about, libSlot, keepPartButton
    ]);

    var SLIDER_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'];
    var sliders = {};
    var shapeRows = model.SLIDERS.map(function (s) {
      var input = h(doc, 'input', {
        class: 'shape-slider', type: 'range', min: 0, max: s.values.length - 1, step: 1, 'aria-label': t('sounds.slider.' + s.id),
        on: { change: function () { moveSlider(s.id, Number(input.value)); }, input: function () { sliders[s.id].word.textContent = wordFor(s.id, Number(input.value), null); } }
      });
      // A key that moves the slider is heard as a drag is (the change). A
      // key that cannot move it, at the end of its range, hears the sound as
      // it is: every key that can sound does (BGN-005).
      var keyFrom = null;
      input.addEventListener('keydown', function (e) { if (SLIDER_KEYS.indexOf(e.key) !== -1) keyFrom = input.value; });
      input.addEventListener('keyup', function (e) {
        var from = keyFrom;
        keyFrom = null;
        if (from !== null && SLIDER_KEYS.indexOf(e.key) !== -1 && input.value === from && ui.interact.hearing()) hear(entryOf(choice().id));
      });
      var word = h(doc, 'span', { class: 'shape-word' });
      sliders[s.id] = { input: input, word: word };
      return h(doc, 'div', { class: 'shape-row', 'data-help': 'simple.shape.' + s.id }, [
        h(doc, 'span', { class: 'shape-label', text: t('sounds.slider.' + s.id) }), input, word
      ]);
    });
    var speedGroup = h(doc, 'div', { class: 'segments chord-speed', role: 'radiogroup', 'aria-label': t('sounds.chord-speed'), 'data-help': 'simple.make-chord' });
    [1, 2, 3].forEach(function (n) {
      speedGroup.appendChild(h(doc, 'button', {
        class: 'segment', type: 'button', role: 'radio', 'data-speed': n, 'data-help': 'simple.make-chord', text: t('sounds.chord-speed.' + n),
        on: { click: function () { setChordSpeed(n); } }
      }));
    });
    var shapeMore = h(doc, 'div', { class: 'shape-more' }, [
      h(doc, 'div', { class: 'chord-sub', text: t('sounds.chord-speed') }), speedGroup,
      h(doc, 'button', { class: 'button reset-sound', type: 'button', 'data-help': 'simple.use-sound', text: t('sounds.reset'), on: { click: resetSound } })
    ]);
    var showMore = ui.createShowMore(doc, shapeMore);
    var shapeCard = h(doc, 'div', { class: 'note-card shape' }, [
      h(doc, 'div', { class: 'shape-title', text: t('sounds.shape') })
    ].concat(shapeRows, [showMore.element, shapeMore]));

    var CHORD_IDS = ['off', 'major', 'minor', 'octave'];
    var chordGroup = h(doc, 'div', { class: 'make-chord-options', role: 'radiogroup', 'aria-label': t('sounds.chord'), 'data-help': 'simple.make-chord' });
    CHORD_IDS.forEach(function (id) {
      chordGroup.appendChild(h(doc, 'button', {
        class: 'chord-option', type: 'button', role: 'radio', 'data-chord': id, 'data-help': 'simple.make-chord', text: t('sounds.chord.' + id),
        on: { click: function () { setChord(id); } }
      }));
    });
    var chordCard = h(doc, 'div', { class: 'note-card make-chord', 'data-help': 'simple.make-chord' }, [
      h(doc, 'div', { class: 'shape-title', text: t('sounds.chord') }), chordGroup
    ]);
    var buzzNote = h(doc, 'p', { class: 'buzz-note', 'data-help': 'simple.badge.buzz', text: t('sounds.one-buzz') });
    // ---- the palette (SND-034): the song's sounds at the right of every edit view, built here
    var SP = ui.soundPaletteModel;
    function hearPalette(entry) {
      var s = song();
      if (entry.kind === 'drum') { soundDrums([{ row: 0, drum: 'snare', sound: entry.id }], 4, s); return; }
      var home = core.homeOf(s.key || { fifths: 0, mode: 'major' });
      var note = home + 12 * Math.round((66 - home) / 12);
      soundParts({ tune: [{ row: 0, length: model.HEAR_STEPS, note: note, sound: entry.id }] }, model.HEAR_STEPS, s);
    }
    var spal = ui.createSoundPalette(doc, store, {
      variant: 'sounds', hear: hearPalette, chosen: function () { return null; },
      hearBeat: function (hits, rows) { soundDrums(hits, rows, song()); },
      openSounds: function () { /* already here */ }
    });
    function inPalette(id) { return SP.inPalette(song(), id); }
    // Puts a library sound in the palette, or takes it out (+ Add, In palette, a double click).
    function togglePalette(entry) {
      var was = inPalette(entry.id);
      var note = '';
      store.edit(function (s) {
        if (was) { var r = core.paletteRemove(s, entry.id); if (r === 'kept') note = t('spal.notice.kept', { sound: nameOf(entry) }); return r !== 'none'; }
        core.paletteAdd(s, SP.fromLibrary(entry));
        note = t('spal.notice.in', { sound: nameOf(entry) });
        return true;
      }, null, 'history.step.palette');
      if (note) store.set({ notice: note });
    }
    var doubleLine = h(doc, 'p', { class: 'sounds-double-line', 'data-help': 'spal.help.card' }, [h(doc, 'strong', { text: t('spal.double.title') }), h(doc, 'span', { text: t('spal.double.line') })]);
    var panel = h(doc, 'aside', { class: 'sound-panel', 'aria-label': t('simple.stage.sounds') }, [soundCardEl, shapeCard, chordCard, buzzNote, spal.element]);

    function kitShown() { return !finding && familyId === 'kits'; }
    function wordFor(id, i, sound) {
      if (id === 'tail') {
        var c = choice();
        var sh = {};
        Object.keys(c.shape).forEach(function (k) { sh[k] = c.shape[k]; });
        sh.tail = i;
        var s = sound || model.shaped(entryOf(c.id).sound, sh, c.chord === null ? undefined : c.chord, c.chordSpeed);
        return t('sounds.seconds', { n: model.tailSeconds(s, core.rateOf(song())) });
      }
      if (id === 'wobble') {
        var hz = model.SLIDERS[5].values[i];
        return hz ? t('sounds.wobble.speed', { n: hz }) : t('sounds.wobble.none');
      }
      return t('sounds.' + id + '.' + i);
    }
    function drawPanel() {
      var making = !!makeMode();
      soundCardEl.hidden = shapeCard.hidden = chordCard.hidden = buzzNote.hidden = making;
      if (making) { if (mine$) mine$.library(null); return; }
      var kits = kitShown();
      shapeCard.hidden = kits;
      chordCard.hidden = kits;
      ui.clear(bigWave);
      keepPartButton.hidden = kits;
      if (kits) {
        var kit = App.presets.kits[kitNow()];
        panelName.textContent = kit.name;
        about.textContent = t('sounds.about.kit');
        if (mine$) mine$.library(null);
        return;
      }
      var c = choice();
      var entry = entryOf(c.id);
      var sound = core.partSoundOf(song(), part()).sound;
      panelName.textContent = nameOf(entry);
      bigWave.appendChild(picture(sound, PANEL_WAVE, 'big'));
      var r = rangeOf(entry);
      about.textContent = !r ? t('sounds.about.any') : t(entry.sound.buzz ? 'sounds.about.buzz' : 'sounds.about.tone', r);
      // Hear an example and Play it, on the library sound as shaped here.
      var libEntry = lib.sounds[c.id];
      mySounds().library(libEntry ? { id: c.id, builtIn: c.id, name: nameOf(entry), sound: sound, range: libEntry.range, category: ui.mySoundsModel.builtInCategory(libEntry) } : null);
      var at = model.shapeOf(entry.sound);
      Object.keys(c.shape).forEach(function (k) { at[k] = c.shape[k]; });
      model.SLIDERS.forEach(function (s) {
        var x = sliders[s.id];
        if (doc.activeElement !== x.input || x.input.value !== String(at[s.id])) x.input.value = String(at[s.id]);
        x.word.textContent = wordFor(s.id, at[s.id], s.id === 'tail' ? sound : null);
      });
      Array.prototype.forEach.call(chordGroup.children, function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-chord') === c.chord)); });
      Array.prototype.forEach.call(speedGroup.children, function (b) { b.setAttribute('aria-checked', String(Number(b.getAttribute('data-speed')) === c.chordSpeed)); });
    }

    function saveWav(entry) {
      ui.interact.soundTool('soundWav', { doc: doc, store: store, view: store.state.view === 'pro' ? 'pro' : 'simple', source: { kind: 'sound', name: nameOf(entry), sound: entry.sound }, subValues: { sound: nameOf(entry), part: partName(part()) } });
    }

    // ---- hearing
    // A copy of the song with `change(copy)` made, to be heard and not kept.
    function trial(change) {
      var s = song();
      var copy = {};
      Object.keys(s).forEach(function (k) { copy[k] = s[k]; });
      copy.partSounds = s.partSounds ? JSON.parse(JSON.stringify(s.partSounds)) : undefined;
      if (!copy.partSounds) delete copy.partSounds;
      // The parts' sounds and the kit's drums are in the sounds list, the kit in song.kits (FMT-033).
      if (s.palette) copy.palette = JSON.parse(JSON.stringify(s.palette));
      if (s.kits) copy.kits = JSON.parse(JSON.stringify(s.kits));
      change(copy);
      return copy;
    }
    function hear(entry) {
      var p = part();
      var c = choice();
      // The part's own sound is heard as it is now; another as it was made.
      var copy = trial(function (x) { if (entry.id !== c.id) model.useSound(x, p, entry); });
      soundParts(model.previewParts(copy, p, entry), model.HEAR_STEPS, copy);
      showPlaying(entry.id, heardFor());
    }
    function hearKit(id) {
      var copy = trial(function (x) { model.useKit(x, id); });
      soundDrums(model.previewKit(), model.HEAR_STEPS, copy);
      showPlaying(id, heardFor());
    }
    function hearNow() { if (kitShown()) hearKit(kitNow()); else hear(entryOf(choice().id)); }

    // ---- changing the song: one undo step each
    function edit(change) {
      var out = false;
      store.edit(function (s) { out = change(s); return out; });
      return out;
    }
    // Says which part, if any, plays its Lite version now.
    function liteNotice() {
      var s = song();
      for (var i = 0; i < s.patterns.length; i++) {
        if (!core.hasPartNotes(s.patterns[i])) continue;
        var r = App.allocator.plan(core.blockPlan(s, i, core.songPace(s)));
        var d = r.report.decisions.filter(function (x) { return x.what === 'lite'; })[0];
        if (d) return t('sounds.lite', { part: partName(d.part), other: partName(d.to) });
      }
      return '';
    }
    function useSound(entry) {
      var p = part();
      var changed = edit(function (s) { return model.useSound(s, p, entry); });
      if (changed) store.set({ notice: liteNotice() || t('sounds.used', { sound: nameOf(entry), part: partName(p) }) });
      if (ui.interact.hearing()) hear(entry);   // unless Settings says not (interaction.md 1.9)
    }
    function useKit(id) {
      var changed = edit(function (s) { var before = core.kitOf(s).id; model.useKit(s, id); return before !== id; });
      if (changed) store.set({ notice: t('sounds.kit-used', { kit: App.presets.kits[id].name }) });
      if (ui.interact.hearing()) hearKit(id);
    }
    function reshape(change) {
      var p = part();
      var c = choice();
      var entry = entryOf(c.id);
      change(c, entry);
      var changed = edit(function (s) { return model.useSound(s, p, entry, { shape: c.shape, chord: c.chord === null ? undefined : c.chord, chordSpeed: c.chordSpeed }); });
      if (changed) {
        var lite = liteNotice();
        if (lite) store.set({ notice: lite });
      }
      if (ui.interact.hearing()) hear(entry);
    }
    function moveSlider(id, i) {
      reshape(function (c, entry) {
        if (model.shapeOf(entry.sound)[id] === i) delete c.shape[id]; else c.shape[id] = i;
      });
    }
    function setChord(id) { reshape(function (c) { c.chord = id; }); }
    function setChordSpeed(n) { reshape(function (c) { c.chordSpeed = n; if (c.chord === 'off' || c.chord === null) c.chord = 'major'; }); }
    function resetSound() {
      var p = part();
      var entry = entryOf(choice().id);
      edit(function (s) { return model.useSound(s, p, entry); });
      if (ui.interact.hearing()) hear(entry);
    }

    // ---- Make a sound (slice 5b): the middle and the side come from
    // make-sound.js; this file gives it the song, the sound and My sounds.
    var makeModel = ui.makeModel;
    function hearMade(sound) {
      var p = part();
      var entry = makeModel.entry(sound, t('make.name'));
      var copy = trial(function (x) { model.useSound(x, p, entry); });
      soundParts(model.previewParts(copy, p, entry), model.HEAR_STEPS, copy);
      showPlaying(entry.id, heardFor());
    }
    function useMade(entry, thicken) {
      var p = part();
      var changed = edit(function (s) {
        var before = JSON.stringify(App.core.partSoundsOf(s));
        model.useSound(s, p, entry);
        makeModel.setThicken(s, p, thicken);
        return JSON.stringify(App.core.partSoundsOf(s)) !== before;
      });
      store.set({ notice: (changed ? liteNotice() : '') || t('sounds.used', { sound: entry.name, part: partName(p) }) });
      hearMade(entry.sound);
    }
    // ---- My sounds, kept in the browser only after the user's yes
    // (my-sounds.md 2): the list, the hearts on built-in sounds, the choice
    // and whether the once-only warning has been shown.
    var kept = o.settings || null;
    var KEYS = { list: 'my-sounds', hearts: 'my-sounds-hearts', choice: 'my-sounds-store', warned: 'my-sounds-warned' };
    function saveMine() {
      if (!kept || storeChoice !== 'yes') return;
      kept.set(KEYS.list, mine);
      kept.set(KEYS.hearts, hearts);
    }
    // Asks once, the first time a sound is kept.
    function askToKeep() {
      if (storeChoice !== null || askOpen || !kept) return;
      askOpen = true;
      ui.openDialog(doc.getElementById('app') || doc.body, {
        name: t('mysounds.store.ask'), cls: 'question mine-store',
        escape: function (close) { close(); answer('no'); },
        build: function (close) {
          var b = function (key, choice, primary) {
            return h(doc, 'button', { class: 'button' + (primary ? ' primary' : ''), type: 'button', text: t(key), on: { click: function () { close(); answer(choice); } } });
          };
          return [h(doc, 'div', { class: 'dialog-buttons' }, [b('mysounds.store.yes', 'yes', true), b('mysounds.store.no', 'no')])];
        }
      });
    }
    function answer(choice) {
      askOpen = false;
      storeChoice = choice;
      if (kept) kept.set(KEYS.choice, choice);
      if (choice === 'yes') {
        saveMine();
        // The warning is said once, the first time sounds are kept here.
        if (kept) kept.get(KEYS.warned).then(function (v) { if (v !== true) { warnNow = true; kept.set(KEYS.warned, true); draw(); } }, function () {});
      }
      draw();
    }
    // Settings, Saving: the keep choice changed. Yes keeps the list here
    // now; No clears what the browser kept, and the list stays for this visit.
    ui.mySoundsKeep = function (choice) {
      if (choice !== 'yes' && choice !== 'no') return;
      storeChoice = choice;
      if (!kept) return;
      kept.set(KEYS.choice, choice);
      if (choice === 'yes') saveMine();
      else { kept.set(KEYS.list, []); kept.set(KEYS.hearts, []); }
      draw();
    };
    function setMine(list) {
      mine = list;
      if (storeChoice === null && (mine.length || hearts.length)) askToKeep();
      saveMine();
      if (make) make.sounds();
    }
    function setHearts(ids) {
      hearts = ids;
      if (storeChoice === null && hearts.length) askToKeep();
      saveMine();
    }
    // One history for My sounds and the hearts, wherever they are changed (UIX-029): the list's Undo line and
    // Ctrl+Z in My sounds take back one change (my-sounds-model.js createHistory).
    var mineHistory = ui.mySoundsModel.createHistory({
      list: function () { return mine; }, setList: setMine,
      hearts: function () { return hearts; }, setHearts: setHearts
    });
    // A sound kept from Make a sound, Copy a sound, Draw a wave, or a part of the song.
    function keepSound(sound, name, how) {
      var cat = ui.mySoundsModel.categorise(sound, { part: part() });
      var list = ui.mySoundsModel.add(mine, [{ name: name || 'x', sound: sound, category: cat, from: { how: how } }], Date.now());
      var e = list[list.length - 1];
      if (!name) e.name = t('make.my-sound', { n: Number(e.id.slice(5)) });
      mineHistory.set(list, { name: e.name });
      draw();
      return e;
    }
    function keepMade(sound) {
      return keepSound(sound, null, makeMode() === 'copy' ? 'copied' : 'made');
    }
    // Keep in My sounds for the part's own sound (my-sounds.md 4).
    function keepPart() {
      var c = choice();
      var entry = entryOf(c.id);
      var e = keepSound(core.partSoundOf(song(), part()).sound, nameOf(entry), 'made');
      store.set({ notice: t('mysounds.kept', { sound: e.name }) });
    }
    var mine$ = null;
    function mySounds() {
      if (mine$) return mine$;
      mine$ = ui.createMySounds(doc, store, {
        list: function () { return mine; },
        setList: function (list) { setMine(list); draw(); },
        history: mineHistory,
        hearts: function () { return hearts; },
        setHearts: function (ids) { setHearts(ids); draw(); },
        part: part, partName: partName, picture: picture, nameOf: nameOf,
        hear: function (entry) { hear(entry); },
        use: function (entry) { useSound(entry); },
        soundParts: soundParts, soundDrums: soundDrums, trial: trial,
        keysHost: function () { return main; },
        warn: function () { return warnNow; },
        saveFile: function (name, bytes) {
          if (!App.platform || !App.platform.ready) return Promise.resolve({ ok: false });
          return App.platform.ready().then(function (a) {
            return a.saveFile(name, bytes, { accept: [App.identity.soundFileExtension], description: t('mysounds.title'), kind: 'sounds' });
          });
        },
        // Put this example in the part (Pro): the sound and the notes, at
        // the block shown, as one step of undo.
        putExample: function (p, notes, entry, steps) {
          var at = store.state.song.positions[store.state.position];
          var changed = edit(function (s) {
            var pat = s.patterns[at === undefined ? 0 : at];
            if (!pat) return false;
            model.useSound(s, p, entry);
            pat.parts = pat.parts || {};
            var end = Math.min(steps, pat.rows);
            var kept = (pat.parts[p] || []).filter(function (n) { return n.row >= end; });
            pat.parts[p] = notes.filter(function (n) { return n.row < pat.rows; })
              .map(function (n) { return { row: n.row, length: Math.max(1, Math.min(n.length, pat.rows - n.row)), note: n.note }; })
              .concat(kept).sort(function (a, b) { return a.row - b.row; });
            return true;
          });
          if (changed) store.set({ notice: t('sounds.used', { sound: entry.name, part: partName(p) }) });
        },
        changed: function () { if (o.changed) o.changed(); }
      });
      libSlot.appendChild(mine$.libraryBox);
      return mine$;
    }
    function makeSounds() {
      var out = mine.map(function (e) { return { id: e.id, name: e.name, sound: e.sound }; });
      lib.families.forEach(function (f) {
        if (f.kits) return;
        f.sounds.forEach(function (id) { out.push({ id: id, name: nameOf(lib.sounds[id]), sound: lib.sounds[id].sound }); });
      });
      return out;
    }
    // The middle and the side are built the first time a way is chosen.
    var make = null;
    function makeMode() { return make ? make.mode() : null; }
    var makeApi = {
      part: part, partName: partName, rate: function () { return core.rateOf(song()); },
      machine: function () { var m = song().target && song().target.machine; return core.machines.chipClock(m) > 0 ? m : undefined; },
      noteName: function (n) { return noteText(n, false); },
      chip: function () { var c = song().target && song().target.chipType; return (c && c[0]) || 'AY'; },
      audio: function () { return o.audio ? o.audio() : Promise.reject(new Error('no sound output')); },
      picture: picture, hear: hearMade, use: useMade, keep: keepMade, sounds: makeSounds,
      layout: function () { return store.state.layoutClass || 'desktop'; },
      // Another part of the song plays a sound that uses the buzz.
      busy: function () {
        var p = part();
        return ['tune', 'chords', 'bass'].some(function (q) { var s = q !== p && core.partSoundOf(song(), q); return !!(s && s.sound && s.sound.buzz); });
      },
      changed: function () { if (o.changed) o.changed(); },
      // Back from Draw a wave to the library (a touch screen has no list of ways beside it).
      back: function () { leaveMake(); draw(); if (o.changed) o.changed(); },
      current: function () { var c = choice(); return { id: c.id, name: nameOf(entryOf(c.id)), sound: core.partSoundOf(song(), part()).sound }; },
      say: function (text) { store.set({ notice: text }); }
    };
    function startMake(m) {
      closeFind();
      if (!make) {
        make = ui.createMake(doc, store, makeApi);
        // Open a recording and Record sit in the header bar, at the right of the title.
        head.insertBefore(make.sources, useForBox);
        main.appendChild(make.center);
        panel.appendChild(make.side);
      }
      make.open(m);
      draw();
      if (o.changed) o.changed();
    }
    function leaveMake() {
      if (!makeMode()) return;
      make.leave();
    }
    // Kept once what the browser kept has been read: a sound kept from outside the stage
    // (Make a sound from these) waits for it, so the list read does not replace it.
    var mineRead = Promise.resolve();
    if (kept) {
      mineRead = Promise.all([kept.get(KEYS.list), kept.get(KEYS.hearts), kept.get(KEYS.choice)]).then(function (v) {
        var shown = JSON.stringify([mine, hearts]);
        mine = ui.mySoundsModel.cleaned(v[0]);
        hearts = Array.isArray(v[1]) ? v[1].filter(function (id) { return typeof id === 'string' && lib.sounds[id]; }) : [];
        storeChoice = v[2] === 'yes' || v[2] === 'no' ? v[2] : null;
        // Sounds kept before the question was asked were kept here.
        if (storeChoice === null && mine.length) storeChoice = 'yes';
        // Settings said Only for now while the stage was closed: the list
        // stays for this visit and leaves the browser.
        if (storeChoice === 'no' && (mine.length || hearts.length)) { kept.set(KEYS.list, []); kept.set(KEYS.hearts, []); }
        // Drawn again only when what was kept changes what is shown, so the cards already on
        // screen stay the same cards when the browser kept nothing.
        if (JSON.stringify([mine, hearts]) !== shown) draw();
      }, function () { /* nothing kept, or the browser keeps nothing */ });
    }
    main.appendChild(doubleLine);
    element.appendChild(families);
    element.appendChild(main);
    element.appendChild(panel);

    // What the head and the nav show while a sound is being made.
    function drawMaking() {
      var m = makeMode();
      element.setAttribute('data-make', m || '');
      scroll.hidden = !!m;
      doubleLine.hidden = !!m;
      Array.prototype.forEach.call(makeList.children, function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-mode') === m)); });
      if (m) {
        title.textContent = t(wayId(m));
        count.textContent = t('make.' + m + '.sub');
        // The part is the one Sounds is showing; there is no chooser while making.
        useForBox.hidden = true;
        findButton.hidden = true;
        findField.hidden = true;
      } else {
        findButton.hidden = finding;
        findField.hidden = !finding;
      }
      if (make) { make.sources.hidden = m !== 'copy'; make.refresh(); }
    }

    function mineShown() { return !finding && !makeMode() && familyId === MINE; }
    function drawMine() {
      var on = mineShown();
      if (familiesChoose) familiesChoose.hidden = !on || store.state.view === 'pro';
      // Draw a wave's own panel carries its title; the library's header line is not shown over it.
      head.hidden = on || makeMode() === 'draw';
      scroll.hidden = on || !!makeMode();
      if (on) {
        soundCardEl.hidden = shapeCard.hidden = chordCard.hidden = buzzNote.hidden = true;
      }
      // My sounds' middle and side are in the page only while it is shown.
      if (mine$) {
        mine$.main.hidden = !on;
        if (on) {
          if (!mine$.main.parentNode) main.appendChild(mine$.main);
          if (!mine$.side.parentNode) panel.appendChild(mine$.side);
        } else {
          mine$.side.hidden = true;
          mine$.hide();
          if (mine$.main.parentNode) main.removeChild(mine$.main);
          if (mine$.side.parentNode) panel.removeChild(mine$.side);
        }
      }
      element.setAttribute('data-mine', String(on));
    }
    function draw() {
      if (familyId === null) familyId = ownSounds() ? THIS : familyOf(choice().id);
      Array.prototype.forEach.call(useFor.children, function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-part') === part())); });
      drawFamilies();
      drawGrid();
      drawPanel();
      drawMaking();
      drawMine();
      spal.update();
    }

    function update(state, changed) {
      if (lastPart !== part()) { lastPart = part(); familyId = null; }
      if (stale || !changed || changed.indexOf('song') !== -1 || changed.indexOf('part') !== -1 || changed.indexOf('layoutClass') !== -1 || changed.indexOf('stage') !== -1 || changed.indexOf('view') !== -1 || changed.indexOf('library') !== -1) {
        stale = false;
        draw();
      }
    }

    // A sounds file opened or dropped: My sounds, then its sounds to bring
    // in; with none given, the file chooser. given: [{ name, bytes }].
    function bringInSounds(given) {
      closeFind();
      leaveMake();
      familyId = MINE;
      draw();
      mySounds().draw();
      if (given && given.length) mySounds().bringInFiles(given.map(function (f) {
        return { name: f.name, arrayBuffer: function () { return Promise.resolve(f.bytes.buffer.slice(f.bytes.byteOffset, f.bytes.byteOffset + f.bytes.byteLength)); } };
      }));
      else mySounds().pickFiles();
      if (o.changed) o.changed();
    }

    // Keeps a sound made from notes in My sounds (SND-029): the instrument's own table as the song would play it.
    function keepFromNotes(sample, ornament, note, name) {
      var sound = ui.mySoundsModel.fromSample(sample, ornament, null, note, null);
      if (!sound) return null;
      return mineRead.then(function () { return keepSound(sound, name, 'made'); });
    }

    return {
      element: element,
      keep: keepFromNotes,
      families: families,
      bringInSounds: bringInSounds,
      update: update,
      stale: function () { stale = true; },
      hint: function () {
        // Pro's My sounds: a click hears an example, a double-click uses the sound.
        if (!makeMode()) return t(mineShown() && store.state.view === 'pro' ? 'mysounds.status' : 'sounds.status');
        // Until a note or hit is picked, Copy a sound says how to pick one.
        if (makeMode() === 'draw') return t('draw.status');
        return makeMode() === 'copy' && !make.picked() ? t(store.state.layoutClass && store.state.layoutClass !== 'desktop' ? 'copy.status.touch' : 'copy.status') : t('make.status');
      }
    };
  }

  ui.createSoundsStage = createSoundsStage;
})();
