// SPDX-License-Identifier: GPL-3.0-or-later
// Make a sound (Simple slice 5b, parts 1 and 2; boards
// desktop-28, tablet-20, tablet-21, phone-26 to phone-28; help text W.2):
// New from scratch, Blend two and Copy a sound (its screens are in
// copy-sound.js). Describe it, Shape it and Thicken when there is room sit
// beside them; Use it for the part and Keep in My sounds finish the job.
// Every press that can make a sound does (BGN-005). Loaded with the Sounds
// stage (NFR-008); the workings are in make-model.js.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var PICTURE = [240, 56];
  var MODES = ['new', 'copy', 'blend', 'draw'];

  // api: {
  //   part(), partName(part), rate(), picture(sound, size, cls),
  //   hear(sound), use(entry, thicken), keep(sound) -> entry,
  //   sounds() -> [{ id, name, sound }], current() -> { id, name, sound },
  //   say(text)
  // }
  // -> { center, side, open(mode), leave(), mode(), title(), sub(), refresh() }
  function createMake(doc, store, api) {
    var h = ui.h, t = ui.t, model = ui.makeModel, sm = ui.soundsModel;
    var mode = null;
    var draft = null;            // the sound being made
    var thicken = false;
    var blend = { a: null, b: null, percent: 50 };

    // ---- the middle: what is being made, and what to do with it
    var picture = h(doc, 'div', { class: 'sound-picture make-picture' });
    var hearButton = h(doc, 'button', { class: 'button hear-it', type: 'button', 'data-help': 'simple.hear-it', on: { click: function () { if (draft) api.hear(draft); } } },
      [ui.icon(doc, 'play', 12), h(doc, 'span', { text: t('simple.hear-it') })]);
    var hint = h(doc, 'p', { class: 'make-hint', text: t('make.hint') });
    // New from scratch: the plain tone, a Buzz bass and the drum sounds to start from.
    // Each start's name and its hover card share one id (help text BB).
    var START_NAME = { plain: 'make.start.plain', buzzBass: 'make.start.buzz-bass', kick: 'make.start.kick', snare: 'make.start.snare',
      hat: 'make.start.hat', tom: 'make.start.tom', clap: 'make.start.clap' };
    var startButtons = {};
    var startRow = h(doc, 'div', { class: 'make-starts', role: 'group', 'aria-label': t('make.start'), 'data-help': 'make.start' },
      [h(doc, 'span', { class: 'make-starts-label', text: t('make.start') })].concat(model.STARTS.map(function (id) {
        startButtons[id] = h(doc, 'button', {
          class: 'chip make-start', type: 'button', 'data-start': id, 'data-help': START_NAME[id], 'aria-pressed': String(id === 'plain'),
          text: t(START_NAME[id]), on: { click: function () { startFrom(id); } }
        });
        return startButtons[id];
      })));
    var madeCard = h(doc, 'div', { class: 'note-card make-card' }, [
      h(doc, 'div', { class: 'make-card-head' }, [h(doc, 'span', { class: 'shape-title', text: t('make.heard') }), hearButton]),
      startRow, picture, hint
    ]);
    function startFrom(id) {
      draft = model.start(id);
      Object.keys(startButtons).forEach(function (k) { startButtons[k].setAttribute('aria-pressed', String(k === id)); });
      refresh();
      api.hear(draft);
    }

    // Blend two: the two sounds and the slider between them.
    function pick(which) {
      var select = h(doc, 'select', {
        class: 'make-pick', 'aria-label': t(which === 'a' ? 'make.blend.first' : 'make.blend.second'), 'data-help': 'sounds.make.blend',
        on: { change: function () { blend[which] = select.value; mix(true); } }
      });
      return select;
    }
    var pickA = pick('a');
    var pickB = pick('b');
    var mixSlider = h(doc, 'input', {
      class: 'make-mix', type: 'range', min: 0, max: 100, step: 5, 'aria-label': t('sounds.make.blend'), 'data-help': 'sounds.make.blend',
      on: {
        input: function () { blend.percent = Number(mixSlider.value); showMix(); },
        change: function () { blend.percent = Number(mixSlider.value); mix(true); }
      }
    });
    var mixWords = h(doc, 'span', { class: 'make-mix-words', 'aria-live': 'polite' });
    var blendCard = h(doc, 'div', { class: 'note-card make-blend' }, [
      h(doc, 'div', { class: 'make-blend-picks' }, [pickA, h(doc, 'span', { class: 'make-blend-arrow', 'aria-hidden': 'true', text: '→' }), pickB]),
      mixSlider, mixWords
    ]);
    function showMix() {
      var w = model.blendWords(blend.percent);
      mixWords.textContent = t('make.blend.mix', { a: w[0], b: w[1] });
    }
    function byId(id) {
      var list = api.sounds();
      for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
      return list[0];
    }
    function fillPicks() {
      var list = api.sounds();
      [[pickA, 'a'], [pickB, 'b']].forEach(function (p) {
        ui.clear(p[0]);
        list.forEach(function (s) { p[0].appendChild(h(doc, 'option', { value: s.id, text: s.name })); });
        p[0].value = blend[p[1]];
      });
    }
    function startBlend() {
      var list = api.sounds();
      var cur = api.current();
      blend.a = cur.id && byId(cur.id).id === cur.id ? cur.id : list[0].id;
      blend.b = list.filter(function (s) { return s.id !== blend.a; })[0].id;
      blend.percent = 50;
      mixSlider.value = '50';
      fillPicks();
      showMix();
      draft = model.blend(byId(blend.a).sound, byId(blend.b).sound, blend.percent);
    }
    function mix(sound) {
      draft = model.blend(byId(blend.a).sound, byId(blend.b).sound, blend.percent);
      showMix();
      refresh();
      if (sound) api.hear(draft);
    }

    // Copy a sound: the recording, the strip and the copy (copy-sound.js).
    // What it copies becomes the sound being made, so Describe it, Shape it,
    // Use it and Keep it work on it as on any other.
    var copyPanel = ui.createCopy(doc, {
      machine: api.machine, noteName: api.noteName, audio: api.audio, rate: api.rate, layout: api.layout,
      copied: function (r) { draft = r ? r.sound : null; sideLast = null; refresh(); if (api.changed) api.changed(); },
      say: api.say
    });
    var copyCard = copyPanel.element;

    // Draw a wave (SND-025): the chip's closest way to the drawing becomes
    // the sound being made.
    var drawPanel = ui.createDrawWave(doc, {
      machine: api.machine, noteName: api.noteName, audio: api.audio, busy: api.busy, chip: api.chip, back: api.back,
      changed: function (r) { draft = r ? r.best.sound : null; sideLast = null; refresh(); if (api.changed) api.changed(); }
    });
    var drawCard = drawPanel.element;

    var useButton = h(doc, 'button', { class: 'button primary make-use', type: 'button', on: { click: function () { if (draft) api.use(model.entry(draft, t('make.name')), thicken); } } });
    var keepButton = h(doc, 'button', { class: 'button make-keep', type: 'button', 'data-help': 'sounds.copy.keep', text: t('sounds.copy.keep'),
      on: { click: function () { if (!draft) return; var e = api.keep(draft); if (e) api.say(t('make.kept', { sound: e.name })); } } });
    var changeButton = h(doc, 'button', { class: 'button make-change', type: 'button', 'data-help': 'sounds.make.describe', text: t('make.change'), on: { click: function () { sheet(true); } } });
    var same = h(doc, 'p', { class: 'make-same', text: t('sounds.copy.same') });
    var buttonsBox = h(doc, 'div', { class: 'make-buttons' }, [changeButton, useButton, keepButton]);
    var actions = h(doc, 'div', { class: 'make-actions' }, [buttonsBox, same]);
    var center = h(doc, 'div', { class: 'make-main', hidden: true }, [madeCard, blendCard, copyCard, drawCard, actions]);

    // ---- the side: Describe it, Shape it, Thicken when there is room
    var words = h(doc, 'div', { class: 'describe-words', 'data-help': 'sounds.make.describe' });
    model.WORDS.forEach(function (w) {
      words.appendChild(h(doc, 'button', {
        class: 'describe-word', type: 'button', 'data-word': w, 'data-help': 'sounds.make.describe', text: t('make.word.' + w),
        on: { click: function () { say(w); } }
      }));
    });
    function say(word) {
      var next = draft ? model.describe(draft, word) : null;
      if (!next) { api.say(t('make.nothing-more')); if (draft) api.hear(draft); return; }
      draft = next;
      refresh();
      api.hear(draft);
    }
    var describeCard = h(doc, 'div', { class: 'note-card make-describe' }, [
      h(doc, 'div', { class: 'shape-title', text: t('sounds.make.describe') }), words,
      h(doc, 'p', { class: 'describe-hint', text: t('sounds.describe.hint') })
    ]);

    var sliders = {};
    function wordFor(id, i, sound) {
      if (id === 'tail') return t('sounds.seconds', { n: sm.tailSeconds(sm.shaped(sound, { tail: i }), api.rate()) });
      if (id === 'wobble') { var hz = sm.SLIDERS[5].values[i]; return hz ? t('sounds.wobble.speed', { n: hz }) : t('sounds.wobble.none'); }
      return t('sounds.' + id + '.' + i);
    }
    function shapeRow(s) {
      var input = h(doc, 'input', {
        class: 'shape-slider', type: 'range', min: 0, max: s.values.length - 1, step: 1, 'aria-label': t('sounds.slider.' + s.id),
        on: {
          input: function () { sliders[s.id].word.textContent = wordFor(s.id, Number(input.value), draft); },
          change: function () {
            if (!draft) return;
            var shape = {};
            shape[s.id] = Number(input.value);
            draft = sm.shaped(draft, shape);
            refresh();
            api.hear(draft);
          }
        }
      });
      var word = h(doc, 'span', { class: 'shape-word' });
      sliders[s.id] = { input: input, word: word };
      return h(doc, 'div', { class: 'shape-row', 'data-help': 'simple.shape.' + s.id }, [h(doc, 'span', { class: 'shape-label', text: t('sounds.slider.' + s.id) }), input, word]);
    }
    var firstRows = sm.SLIDERS.slice(0, 4).map(shapeRow);
    var moreRows = h(doc, 'div', { class: 'shape-more' }, sm.SLIDERS.slice(4).map(shapeRow));
    var more = ui.createShowMore(doc, moreRows);
    var shapeCard = h(doc, 'div', { class: 'note-card shape make-shape' }, [h(doc, 'div', { class: 'shape-title', text: t('sounds.shape') })].concat(firstRows, [more.element, moreRows]));

    var thickenButton = h(doc, 'button', {
      class: 'button thicken-toggle', type: 'button', 'aria-pressed': 'false', 'data-help': 'sounds.thicken',
      on: { click: function () { thicken = !thicken; refresh(); } }
    });
    var thickenCard = h(doc, 'div', { class: 'note-card make-thicken', 'data-help': 'sounds.thicken' }, [
      h(doc, 'div', { class: 'make-thicken-head' }, [h(doc, 'span', { class: 'make-thicken-title', text: t('sounds.thicken') }), thickenButton]),
      h(doc, 'p', { class: 'make-thicken-about', text: t('make.thicken.about') })
    ]);
    // Blend two on a desktop is a panel of its own beside Describe it and
    // Shape it (board desktop-28): the sound being made, another sound, and
    // how much of each. Touch screens keep the row that opens the way.
    var sideBlend = { other: null, base: null };
    var sidePick = h(doc, 'select', { class: 'make-pick', 'aria-label': t('make.blend.second'), 'data-help': 'sounds.make.blend', on: { change: function () { sideBlend.other = sidePick.value; sideMix(true); } } });
    var sideSlider = h(doc, 'input', {
      class: 'make-mix make-side-mix', type: 'range', min: 0, max: 100, step: 5, value: '0', 'aria-label': t('sounds.make.blend'), 'data-help': 'sounds.make.blend',
      on: { input: function () { sideWords.textContent = t('make.blend.mix', { a: 100 - Number(sideSlider.value), b: Number(sideSlider.value) }); }, change: function () { sideMix(true); } }
    });
    var sideWords = h(doc, 'span', { class: 'make-mix-words', 'aria-live': 'polite', text: t('make.blend.mix', { a: 100, b: 0 }) });
    var sideLast = null;       // the sound the panel last made
    var blendPanel = h(doc, 'div', { class: 'note-card make-blend-panel', 'data-help': 'sounds.make.blend' }, [
      h(doc, 'div', { class: 'shape-title', text: t('sounds.make.blend') }),
      h(doc, 'div', { class: 'make-blend-names' }, [h(doc, 'span', { class: 'make-blend-mine', text: t('make.blend.mine') }), sidePick]),
      sideSlider, sideWords
    ]);
    function sideMix(hear) {
      if (!draft) return;
      var percent = Number(sideSlider.value);
      if (draft !== sideLast) sideBlend.base = draft;
      var other = byId(sideBlend.other);
      draft = percent === 0 ? sideBlend.base : model.blend(sideBlend.base, other.sound, percent);
      sideLast = draft;
      sideWords.textContent = t('make.blend.mix', { a: 100 - percent, b: percent });
      refresh();
      if (hear) api.hear(draft);
    }
    function fillSidePick() {
      var list = api.sounds();
      var keep = sideBlend.other;
      ui.clear(sidePick);
      list.forEach(function (s) { sidePick.appendChild(h(doc, 'option', { value: s.id, text: s.name })); });
      sideBlend.other = list.some(function (s) { return s.id === keep; }) ? keep : list[0].id;
      sidePick.value = sideBlend.other;
    }
    var blendLink = h(doc, 'button', { class: 'button make-blend-link', type: 'button', 'data-help': 'sounds.make.blend', on: { click: function () { open('blend'); } } },
      [h(doc, 'span', { text: t('sounds.make.blend') }), ui.icon(doc, 'right', 14)]);
    var done = h(doc, 'button', { class: 'button make-done', type: 'button', text: t('make.done'), on: { click: function () { sheet(false); } } });
    var sideHead = h(doc, 'div', { class: 'make-side-head' }, [h(doc, 'span', { class: 'make-side-title', text: t('make.change') }), done]);
    var side = h(doc, 'div', { class: 'make-side', hidden: true }, [sideHead, describeCard, shapeCard, thickenCard, blendPanel, blendLink]);
    function sheet(on) {
      var was = side.classList.contains('open');
      side.classList.toggle('open', !!on);
      center.classList.toggle('sheet-open', !!on);
      // Closed from the keyboard or a button, focus goes back to the button that opened it.
      if (was && !on && typeof changeButton !== 'undefined' && changeButton && !changeButton.hidden && (!doc.activeElement || doc.activeElement === doc.body || side.contains(doc.activeElement))) changeButton.focus();
    }
    // Escape shuts the sheet, as Done does.
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !e.defaultPrevented && side.classList.contains('open')) { e.preventDefault(); sheet(false); }
    });

    // ---- showing it
    function refresh() {
      if (!mode) return;
      var kind = mode === 'copy' || mode === 'draw' ? null : draft;
      var made = !!draft;
      madeCard.hidden = !kind;
      startRow.hidden = mode !== 'new';
      blendCard.hidden = mode !== 'blend';
      copyCard.hidden = mode !== 'copy';
      drawCard.hidden = mode !== 'draw';
      // Draw a wave carries Use it and Keep in its own bottom bar (the boards); every other way keeps them here.
      var inBar = mode === 'draw';
      actions.hidden = !made || inBar;
      if (inBar && useButton.parentNode !== drawPanel.endSlot) { drawPanel.endSlot.appendChild(useButton); drawPanel.endSlot.appendChild(keepButton); }
      else if (!inBar && useButton.parentNode !== buttonsBox) { buttonsBox.appendChild(useButton); buttonsBox.appendChild(keepButton); }
      useButton.disabled = keepButton.disabled = inBar && !draft;
      side.querySelector('.make-blend-link').hidden = mode === 'blend';
      blendPanel.hidden = mode === 'blend' || !made || inBar;
      copyPanel.refresh();
      if (draft !== sideLast && sideSlider.value !== '0') { sideSlider.value = '0'; sideWords.textContent = t('make.blend.mix', { a: 100, b: 0 }); }
      describeCard.hidden = shapeCard.hidden = thickenCard.hidden = !made || inBar;
      sideHead.hidden = !made || inBar;
      changeButton.hidden = !made || inBar;
      useButton.textContent = inBar ? t('draw.use.sound') : t('sounds.copy.use', { part: api.partName(api.part()) });
      useButton.setAttribute('data-help', 'sounds.copy.use');
      thickenButton.setAttribute('aria-pressed', String(thicken));
      thickenButton.textContent = t(thicken ? 'make.on' : 'make.off');
      if (!draft) return;
      if (kind) ui.clear(picture).appendChild(api.picture(draft, PICTURE, 'big'));
      var now = sm.shapeOf(draft);
      sm.SLIDERS.forEach(function (s) {
        var x = sliders[s.id];
        if (doc.activeElement !== x.input || x.input.value !== String(now[s.id])) x.input.value = String(now[s.id]);
        x.word.textContent = wordFor(s.id, now[s.id], draft);
      });
    }

    function open(next) {
      if (MODES.indexOf(next) === -1) throw new Error('there is no such way to make a sound: ' + next);
      var was = mode;
      mode = next;
      center.hidden = false;
      side.hidden = false;
      sheet(false);
      if (was === 'copy' && next !== 'copy') copyPanel.reset();
      if (was === 'draw' && next !== 'draw') drawPanel.stop();
      if (next === 'copy') { if (was !== 'copy') { copyPanel.reset(); draft = null; thicken = false; } }
      else if (next === 'new') { draft = model.scratch(); thicken = false; Object.keys(startButtons).forEach(function (k) { startButtons[k].setAttribute('aria-pressed', String(k === 'plain')); }); }
      else if (next === 'draw') { if (was !== 'draw') { draft = null; thicken = false; drawPanel.reset(); } }
      else if (next === 'blend') { if (was !== 'blend') { startBlend(); thicken = false; } else fillPicks(); }
      fillSidePick();
      refresh();
      // A sound to hear as soon as the way opens (BGN-005).
      if (draft && next !== 'copy' && next !== 'draw') api.hear(draft);
    }
    function leave() {
      copyPanel.reset();
      drawPanel.stop();
      mode = null;
      center.hidden = true;
      side.hidden = true;
      sheet(false);
    }

    return {
      center: center,
      side: side,
      open: open,
      leave: leave,
      mode: function () { return mode; },
      refresh: refresh,
      // Called when My sounds changes while Blend two is open.
      sounds: function () { fillPicks(); fillSidePick(); },
      sources: copyPanel.sources,
      draw: drawPanel,
      // True once a sound has been copied from the recording.
      picked: function () { return !!copyPanel.result(); }
    };
  }

  ui.createMake = createMake;
})();
