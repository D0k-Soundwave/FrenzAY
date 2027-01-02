// SPDX-License-Identifier: GPL-3.0-or-later
// The Start screen of Simple view (Simple slice 8, docs/design/simple-mode.md
// sections 5 and 6; boards desktop-78 and 79, tablet-57 and 58, phone-55 and 56
// for the ten starters): the demo song with one big Play button, the lessons, the
// ten style starters all at once, the songs to carry on with, bringing music in, and
// the example songs. A card touched or clicked is chosen and plays its tune (sound
// first); under the cards come Stop, the style's two lines, Start empty and Start with
// the style (Empty has Start empty only). Loaded on first use.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  // The colour along the top of each style card: the six part colours in
  // turn, and grey for Empty.
  var COLOURS = ['var(--part-1)', 'var(--part-4)', 'var(--part-5)', 'var(--part-2)', 'var(--part-6)', 'var(--part-3)'];

  // o: {
  //   playDemo(): plays the demo song (opening it first when it is not the open song)
  //   sample(id): plays the style's tune once; a second call while it sounds stops it
  //   startStyle(id): opens the style with its tune; startEmpty(id): the same sounds, beat and tempo, no tune
  //   openExample(id), lessons() (the list), startTab()
  //   open(), bringIn(), recent() -> promise of [{ songId, title, time }], openRecent(songId)
  // }
  // -> { element, update(state, changed), stale(), hint(state) }
  function createStartStage(doc, store, o) {
    var h = ui.h, t = ui.t;
    var purposePicked = 'gameLevel'; // the starter by purpose chosen (UIX-033); the first is chosen when the screen opens
    var picked = null;          // the style chosen (it has played its tune), waiting for Start empty or Start with
    var EMPTY = 'empty';        // the one card with no tune: Start empty only
    var examples = false;       // the example songs are shown instead
    var recents = [];
    var element = h(doc, 'section', { class: 'start-stage', role: 'document', 'aria-label': t('start.title') });

    function songs() { return App.presets.songs; }
    function styles() { return App.presets.styles.list; }

    // The big Play says what it does now: press Play, or that it is playing.
    function demoWords(playing) { return t(playing ? 'start.demo.playing' : 'simple.start.demo'); }

    function demoCard() {
      var demo = songs().demo;
      var play = h(doc, 'button', {
        class: 'start-play', type: 'button', 'data-help': 'simple.start.demo', 'aria-label': demoWords(store.state.playing),
        on: { click: function () { o.playDemo(); } }
      }, [ui.icon(doc, store.state.playing ? 'stop' : 'play', 28)]);
      return h(doc, 'div', { class: 'start-demo', 'data-help': 'simple.start.demo' }, [
        play,
        h(doc, 'div', { class: 'start-demo-text' }, [
          h(doc, 'h2', { class: 'start-demo-title', text: demoWords(store.state.playing) }),
          h(doc, 'p', { text: t('start.demo.sub', { song: demo.title }) })
        ]),
        // One lesson button, Lessons, opening the list (lessons.md section 7, help text BP; D0k, 8 December
        // 2026): Four-chord pop is its first row. The first-run offer still starts that lesson directly.
        h(doc, 'div', { class: 'start-lesson-buttons' }, [
          h(doc, 'button', { class: 'button primary start-lessons', type: 'button', 'data-help': 'help.lessons', text: t('help.lessons'), on: { click: function () { if (o.lessons) o.lessons(); } } })
        ])
      ]);
    }

    // The card's mark at its right: a play triangle, or a green stop mark while its tune sounds.
    // It is not a button of its own: the whole card is the one button (touch or click: choose and play).
    function showSample(mark, on) {
      ui.clear(mark);
      mark.classList.toggle('playing-on', on);
      mark.appendChild(ui.icon(doc, on ? 'stop' : 'play', on ? 12 : 14));
    }

    // A card says what a touch does now: hear its tune, or stop it. Empty has no tune, so it says its name.
    function cardWords(id, on) {
      var name = t('start.style.' + id);
      if (id === EMPTY) return name;
      return t(on ? 'start.sample.stop' : 'start.sample', { style: name });
    }

    function styleCard(style, index) {
      var id = style.id;
      var on = store.state.sampling === id;
      var mark = h(doc, 'span', { class: 'style-sample', 'aria-hidden': 'true', 'data-sample': id });
      showSample(mark, on);
      return h(doc, 'button', {
        class: 'style-card' + (picked === id ? ' selected' : ''), type: 'button', 'data-style': id, 'aria-pressed': String(picked === id),
        'aria-label': cardWords(id, on), 'data-help': 'simple.start.style', style: '--card: ' + (id === EMPTY ? 'var(--text-muted)' : COLOURS[index % COLOURS.length]),
        on: { click: function () { touch(id); } }
      }, [
        h(doc, 'span', { class: 'style-name', text: t('start.style.' + id) }),
        h(doc, 'span', { class: 'style-sounds', text: t('start.style.' + id + '.sounds') }),
        h(doc, 'span', { class: 'style-feel', text: t('start.style.' + id + '.feel') }),
        mark
      ]);
    }

    // A card touched or clicked: its tune plays first (a second touch while it sounds stops it), then it is chosen.
    function touch(id) {
      o.sample(id);
      choose(id);
    }

    // Choosing a style marks its card and draws the bar under the cards, without
    // drawing the cards again.
    function choose(id) {
      picked = id;
      if (purposePicked) {
        purposePicked = null;
        Array.prototype.forEach.call(element.querySelectorAll('.purpose-card'), function (c) { c.classList.remove('selected'); c.setAttribute('aria-pressed', 'false'); });
        drawPurposeBar();
      }
      Array.prototype.forEach.call(element.querySelectorAll('.style-card'), function (c) {
        var on = c.getAttribute('data-style') === id;
        c.classList.toggle('selected', on);
        c.setAttribute('aria-pressed', String(on));
      });
      drawBar();
    }

    // The row under the cards. Nothing chosen: a Start with button waiting, and what it loads. A style chosen: Stop (or
    // Play again once its tune has ended), its name and two lines, Start empty and Start with it. Empty: Start empty only.
    function drawBar() {
      var bar = element.querySelector('.start-with');
      if (!bar) return;
      ui.clear(bar);
      if (!picked) {
        bar.classList.remove('chosen');
        bar.appendChild(h(doc, 'button', { class: 'button primary start-with-button', type: 'button', disabled: true, 'data-help': 'simple.start.style', text: t('start.with', { style: '...' }) }));
        bar.appendChild(h(doc, 'span', { class: 'start-loads', text: t('start.loads') }));
        return;
      }
      bar.classList.add('chosen');
      var id = picked;
      var name = t('start.style.' + id);
      var kids = [];
      if (id !== EMPTY) kids.push(h(doc, 'button', { class: 'start-stop', type: 'button', 'data-help': 'simple.start.style', on: { click: function () { o.sample(id); } } }));
      kids.push(h(doc, 'div', { class: 'start-chosen-text' }, [
        h(doc, 'span', { class: 'start-chosen-name', text: name }),
        h(doc, 'span', { class: 'start-chosen-lines', text: t('start.chosen.lines', { sounds: t('start.style.' + id + '.sounds'), feel: t('start.style.' + id + '.feel') }) })
      ]));
      kids.push(h(doc, 'button', { class: 'button start-empty-button', type: 'button', 'data-help': 'starter.empty', text: t('starter.empty'), on: { click: function () { o.startEmpty(id); } } }));
      if (id !== EMPTY) kids.push(h(doc, 'button', { class: 'button primary start-with-button', type: 'button', 'data-help': 'simple.start.style', text: t('start.with', { style: name }), on: { click: function () { o.startStyle(id); } } }));
      kids.forEach(function (k) { bar.appendChild(k); });
      showStop();
    }

    // The bar's first button is Stop while the chosen tune sounds, and Play (to hear it again) once it has ended.
    function showStop() {
      var b = element.querySelector('.start-stop');
      if (!b || !picked) return;
      var on = store.state.sampling === picked;
      var name = t('start.style.' + picked);
      var words = t(on ? 'start.sample.stop' : 'start.sample', { style: name });
      b.setAttribute('aria-label', words);
      ui.setTip(b, words);
      b.classList.toggle('playing-on', on);
      ui.clear(b);
      b.appendChild(ui.icon(doc, on ? 'stop' : 'play', 18));
    }

    // ---- starters by purpose (UIX-033; boards desktop-169, tablet-141, phone-286)
    function purposes() { return (App.presets.purposeStarters && App.presets.purposeStarters.list) || []; }
    function purposeName(id) { return t('start.purpose.' + id); }
    function purposeWords(id, on) { return t(on ? 'start.purpose.hear.stop' : 'start.purpose.hear', { name: purposeName(id) }); }

    function purposeCard(def) {
      var id = def.id;
      return h(doc, 'button', {
        class: 'purpose-card' + (purposePicked === id ? ' selected' : ''), type: 'button', 'data-purpose': id, 'data-loops': String(def.loops), 'data-profile': def.profile,
        'aria-pressed': String(purposePicked === id), 'aria-label': purposeWords(id, store.state.sampling === id), 'data-help': 'simple.start.style',
        on: { click: function () { touchPurpose(id); } }
      }, [
        h(doc, 'span', { class: 'purpose-top' }, [
          h(doc, 'span', { class: 'purpose-name', text: purposeName(id) }),
          h(doc, 'span', { class: 'purpose-length', text: t('start.purpose.length', { n: def.seconds }) })
        ]),
        h(doc, 'span', { class: 'purpose-about', text: t('start.purpose.' + id + '.about') }),
        h(doc, 'span', { class: 'purpose-tags' }, [
          h(doc, 'span', { class: 'purpose-tag ' + (def.loops ? 'tag-loops' : 'tag-once'), text: t(def.loops ? 'start.purpose.loops' : 'start.purpose.once') }),
          h(doc, 'span', { class: 'purpose-tag ' + (def.profile === 'game' ? 'tag-game' : 'tag-alone'), text: t(def.profile === 'game' ? 'start.purpose.game' : 'start.purpose.alone') })
        ])
      ]);
    }

    // A purpose card touched or clicked: its tune plays, it is chosen, and any style card is let go.
    function touchPurpose(id) {
      o.sample(id);
      purposePicked = id;
      picked = null;
      Array.prototype.forEach.call(element.querySelectorAll('.purpose-card'), function (c) {
        var on = c.getAttribute('data-purpose') === id;
        c.classList.toggle('selected', on);
        c.setAttribute('aria-pressed', String(on));
      });
      Array.prototype.forEach.call(element.querySelectorAll('.style-card'), function (c) { c.classList.remove('selected'); c.setAttribute('aria-pressed', 'false'); });
      drawPurposeBar();
      drawBar();
    }

    // The bar under the purpose cards: what the chosen one sets, and Start this song.
    function drawPurposeBar() {
      var bar = element.querySelector('.start-purpose-bar');
      if (!bar) return;
      ui.clear(bar);
      var def = purposes().filter(function (d) { return d.id === purposePicked; })[0];
      bar.hidden = !def;
      if (!def) return;
      var id = def.id;
      bar.appendChild(h(doc, 'span', { class: 'start-purpose-says' }, [
        h(doc, 'b', { text: t('start.purpose.sets', { name: purposeName(id) }) }),
        h(doc, 'span', { text: ' ' }),
        h(doc, 'b', { class: 'says-about', text: t('start.purpose.about', { n: def.seconds }) }),
        h(doc, 'span', { text: ', ' }),
        h(doc, 'b', { class: 'says-loops', text: t(def.loops ? 'start.purpose.loops.say' : 'start.purpose.once.say') }),
        h(doc, 'span', { text: ', ' + t('start.purpose.' + id + '.pace') + ', ' + t('start.purpose.tail.' + def.profile) })
      ]));
      bar.appendChild(h(doc, 'button', { class: 'button primary start-purpose-go', type: 'button', 'data-help': 'simple.start.style', text: t('start.purpose.go'), on: { click: function () { o.startPurpose(id); } } }));
    }

    function purposesBlock() {
      var list = purposes();
      if (!list.length) return null;
      return h(doc, 'div', { class: 'start-purposes' }, [
        h(doc, 'div', { class: 'start-purpose-head' }, [
          h(doc, 'h3', { text: t('start.purpose.title') }),
          h(doc, 'span', { class: 'start-purpose-sub', text: t('start.purpose.sub') }),
          h(doc, 'span', { class: 'start-purpose-swipe', text: t('start.purpose.swipe', { n: list.length }) }),
          h(doc, 'span', { class: 'start-purpose-new', text: t('start.purpose.new') })
        ]),
        h(doc, 'div', { class: 'purpose-grid', role: 'group', 'aria-label': t('start.purpose.group') }, list.map(purposeCard)),
        h(doc, 'div', { class: 'start-purpose-bar' })
      ]);
    }

    function stylesBlock() {
      var cards = styles().map(styleCard);
      return h(doc, 'div', { class: 'start-styles' }, [
        purposesBlock(),
        h(doc, 'div', { class: 'start-style-head' }, [h(doc, 'h3', { text: t('start.pick.style') }), h(doc, 'span', { class: 'start-style-sub', text: t('start.pick.style.sub') })]),
        h(doc, 'div', { class: 'style-grid', role: 'group', 'aria-label': t('start.styles') }, cards),
        h(doc, 'div', { class: 'start-with' })
      ]);
    }

    // The four ways in at the right. On a phone each is one row of the board: its icon, its label and its action.
    function cardIcon(name) { return h(doc, 'span', { class: 'start-card-icon', 'aria-hidden': 'true' }, [ui.icon(doc, name, 18)]); }

    // On a phone the two Carry on buttons are cells of the row of ways in, each with its icon (board phone-286).
    function btnIcon(name) { return h(doc, 'span', { class: 'start-btn-icon', 'aria-hidden': 'true' }, [ui.icon(doc, name, 18)]); }

    function side() {
      var list = recents.slice(0, 3).map(function (r) {
        return h(doc, 'button', { class: 'carry-item', type: 'button', 'data-song': r.songId, on: { click: function () { o.openRecent(r.songId); } } }, [
          h(doc, 'span', { class: 'carry-title', text: r.title || t('song') }),
          h(doc, 'span', { class: 'carry-when', text: r.when || '' })
        ]);
      });
      return h(doc, 'aside', { class: 'start-side' }, [
        h(doc, 'div', { class: 'start-card carry', 'aria-label': t('start.carry') }, [
          cardIcon('folder'),
          h(doc, 'h3', { text: t('start.carry') }),
          h(doc, 'div', { class: 'carry-list', 'aria-label': t('start.recent') }, list),
          h(doc, 'button', { class: 'button wide start-open', type: 'button', 'data-help': 'start.open', on: { click: function () { o.open(); } } }, [btnIcon('folder'), doc.createTextNode(t('start.open'))]),
          // Open a shared link (UIX-032): the paste box, with Hear it first, on every size.
          h(doc, 'button', { class: 'button wide start-open-link', type: 'button', 'data-help': 'link.open', on: { click: function () { if (o.openLink) o.openLink(); } } }, [btnIcon('link'), doc.createTextNode(t('start.link.go'))])
        ]),
        h(doc, 'div', { class: 'start-card' }, [
          cardIcon('export'),
          h(doc, 'h3', { text: t('start.bring') }),
          h(doc, 'p', { text: t('start.bring.text') }),
          h(doc, 'button', { class: 'button wide start-bring', type: 'button', 'data-help': 'start.bring.choose', text: t('start.bring.choose'), on: { click: function () { o.bringIn(); } } })
        ]),
        h(doc, 'div', { class: 'start-card' }, [
          cardIcon('info'),
          h(doc, 'h3', { text: t('start.learn') }),
          h(doc, 'p', { text: t('start.learn.text') }),
          h(doc, 'button', {
            class: 'button wide start-examples', type: 'button', 'data-help': 'simple.start.examples', text: t('simple.start.examples'),
            on: { click: function () { examples = true; draw(); } }
          })
        ]),
        h(doc, 'div', { class: 'start-card start-tab' }, [
          cardIcon('menu'),
          h(doc, 'h3', { text: t('start.tab.title') }),
          h(doc, 'p', { text: t('start.tab.body') }),
          h(doc, 'button', {
            class: 'button wide start-tab-go', type: 'button', 'data-help': 'start.tab.go', text: t('start.tab.go'),
            on: { click: function () { if (o.startTab) o.startTab(); } }
          })
        ])
      ]);
    }

    // The top row of Choices (UIX-046): how you like to work, the first-visit question, folded in (three ways; the one in
    // force is marked). New to music tools stays here in Simple view; the other two open Pro in their layout.
    function waysRow() {
      var now = o.way ? o.way() : null;
      var cards = ui.workWays.WAYS.map(function (way) {
        var base = 'start-choice.' + way;
        return h(doc, 'button', {
          class: 'start-way' + (now === way ? ' selected' : ''), type: 'button', 'data-way': way, 'aria-pressed': String(now === way),
          on: { click: function () { if (o.chooseWay) o.chooseWay(way); draw(); } }
        }, [
          h(doc, 'span', { class: 'start-way-title', text: t(base) }),
          h(doc, 'span', { class: 'start-way-sub', text: t(base + '.sub') })
        ]);
      });
      return h(doc, 'div', { class: 'start-ways', role: 'group', 'data-help': 'help.ways', 'aria-label': t('start-choice.title') }, [
        h(doc, 'h3', { text: t('start-choice.title') }),
        h(doc, 'div', { class: 'start-ways-cards' }, cards)
      ]);
    }

    function exampleList() {
      var cards = songs().examples.map(function (s) {
        var style = t('start.style.' + s.style);
        return h(doc, 'div', { class: 'example-card', 'data-example': s.id }, [
          h(doc, 'div', { class: 'example-text' }, [
            h(doc, 'span', { class: 'example-title', text: s.title }),
            h(doc, 'span', { class: 'example-style', text: t('start.example.made', { style: style }) })
          ]),
          h(doc, 'button', { class: 'button primary example-open', type: 'button', 'aria-label': t('start.example.open') + ' ' + s.title, text: t('start.example.open'), on: { click: function () { o.openExample(s.id); } } })
        ]);
      });
      return h(doc, 'div', { class: 'start-examples-list' }, [
        h(doc, 'button', { class: 'button start-back', type: 'button', text: t('start.back'), on: { click: function () { examples = false; draw(); } } }),
        h(doc, 'h2', { text: t('start.examples.title') }),
        h(doc, 'div', { class: 'example-grid' }, cards)
      ]);
    }

    function draw() {
      ui.clear(element);
      if (examples) { element.appendChild(h(doc, 'div', { class: 'start-inner' }, [exampleList()])); return; }
      element.appendChild(h(doc, 'div', { class: 'start-inner' }, [
        waysRow(),
        h(doc, 'div', { class: 'start-head' }, [
          h(doc, 'h1', { class: 'start-title', text: t('start.title') }),
          h(doc, 'p', { class: 'start-sub', text: t('start.sub') })
        ]),
        demoCard(),
        h(doc, 'div', { class: 'start-columns' }, [stylesBlock(), side()])
      ]));
      drawPurposeBar();
      drawBar();
    }

    var lastPlaying = null;
    var lastSampling = null;
    function loadRecents() {
      return Promise.resolve(o.recent ? o.recent() : []).then(function (list) {
        recents = list || [];
        draw();
      }, function () { recents = []; });
    }

    draw();
    return {
      element: element,
      // Called each time the screen is shown, so the songs listed are current.
      shown: function () { examples = false; picked = null; purposePicked = 'gameLevel'; draw(); loadRecents(); },
      update: function (state) {
        if (state.playing !== lastPlaying) {
          lastPlaying = state.playing;
          var play = element.querySelector('.start-play');
          if (play) {
            ui.clear(play);
            play.appendChild(ui.icon(doc, state.playing ? 'stop' : 'play', 28));
            play.setAttribute('aria-label', demoWords(state.playing));
            var title = element.querySelector('.start-demo-title');
            if (title) title.textContent = demoWords(state.playing);
          }
        }
        if (state.sampling !== lastSampling) {
          lastSampling = state.sampling;
          Array.prototype.forEach.call(element.querySelectorAll('.style-sample'), function (m) {
            var id = m.getAttribute('data-sample');
            var on = id === state.sampling;
            showSample(m, on);
            var card = m.parentNode;
            if (card && card.setAttribute) card.setAttribute('aria-label', cardWords(id, on));
          });
          Array.prototype.forEach.call(element.querySelectorAll('.purpose-card'), function (c) {
            var id = c.getAttribute('data-purpose');
            c.setAttribute('aria-label', purposeWords(id, id === state.sampling));
          });
          showStop();
        }
      },
      stale: function () {},
      hint: function () { return t('start.hint'); }
    };
  }

  // ---- the Help menu of Simple view: the lesson, the examples, the tips
  // button: the top bar's Help. a: { lesson(), lessons() (the list), examples(), tips() }
  function attachHelpMenu(button, a) {
    var open = null;
    button.addEventListener('click', function () {
      if (open && open.isOpen()) { open.close(true); return; }
      var doc = button.ownerDocument;
      open = ui.popover(button, {
        role: 'menu', label: ui.t('simple.help'), align: 'right', cls: 'menu-list',
        build: function (close) {
          var item = function (cls, key, run) {
            return ui.h(doc, 'button', {
              class: 'menu-item ' + cls, type: 'button', role: 'menuitem',
              on: { click: function () { close(false); run(); } }
            }, [ui.h(doc, 'span', { class: 'menu-label', text: ui.t(key) })]);
          };
          return [
            item('help-lesson', 'simple.start.lesson', a.lesson),
            item('help-lessons', 'help.lessons', a.lessons),
            a.guide ? item('help-guide', 'help.guide', a.guide) : null,
            item('help-examples', 'simple.start.examples', a.examples),
            item('help-tips', 'start.tips', a.tips),
            a.keys ? item('help-keys', 'help.keys', a.keys) : null,
            item('help-about', 'about.menu', a.about)
          ];
        }
      });
      var first = open.el.querySelector('.menu-item');
      if (first) first.focus();
    });
  }

  ui.createStartStage = createStartStage;
  ui.attachHelpMenu = attachHelpMenu;
})();
