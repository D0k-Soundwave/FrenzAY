// SPDX-License-Identifier: GPL-3.0-or-later
// The Share stage of Simple view (docs/design/simple-build-plan.md slice 2,
// board desktop-26, docs/design/simple-mode.md 2.4): "Play on a Spectrum"
// with the .tap's size and "Hear the file", "Share" as a sound file (WAV
// until MP3 is built), the "Get it onto your Spectrum" steps for the
// machine chosen, "More formats" and "Your music is yours". The workings
// are in share-model.js; saving is the Export dialog's own.
//
// Loaded on first use, with the Export dialog's files.
'use strict';
(function () {
  var App = window.App = window.App || {};
  var ui = App.ui = App.ui || {};

  var made = 0;   // for ids that two stages on one page never share

  // doc: the page. store: the app's store. actions: {
  //   save(id):  saves one file, 'tap' or 'wav', of the song as it is now
  //   more():    opens the Export dialog
  //   hear():    plays the song from the start
  // }; an action left out switches its button off.
  // -> { element, update(state, changed), stale() }
  function createShareStage(doc, store, actions) {
    var h = ui.h, t = ui.t;
    var model = ui.shareModel;
    var a = actions || {};
    made += 1;
    var id = function (name) { return 'share-' + name + '-' + made; };
    var shown = null;   // the song the stage was last drawn for

    function button(cls, help, text, run, icon) {
      return h(doc, 'button', {
        class: 'button ' + cls, type: 'button', 'data-help': help, disabled: !run,
        on: run ? { click: run } : undefined
      }, (icon ? [ui.icon(doc, icon, 14)] : []).concat([h(doc, 'span', { class: 'label', text: text || '' })]));
    }
    function cardHead(icon, text, headId) {
      return h(doc, 'h2', { class: 'share-card-title', id: headId }, [ui.icon(doc, icon, 22), h(doc, 'span', { text: text })]);
    }

    // ---- the heading: the song's name and how long it plays
    var title = h(doc, 'h1', { class: 'share-title', id: id('title') });
    var length = h(doc, 'p', { class: 'share-length' });

    // ---- Play on a Spectrum
    var spectrumBody = h(doc, 'p', { class: 'share-card-body' });
    var bytes = h(doc, 'span', { class: 'share-bytes' });
    var fill = h(doc, 'span', { class: 'share-meter-fill' });
    var meter = h(doc, 'div', { class: 'share-meter', role: 'meter', 'aria-valuemin': '0', 'aria-valuemax': String(model.MEMORY), 'aria-label': t('share.size') }, [fill]);
    var memory = h(doc, 'span', { class: 'share-memory' });
    var hear = button('share-hear', 'simple.share.hear', t('simple.share.hear'), a.hear, 'play');
    var sizeBox = h(doc, 'div', { class: 'share-size' }, [
      h(doc, 'div', { class: 'share-size-row' }, [h(doc, 'span', { class: 'share-size-label', text: t('share.size') }), bytes]),
      meter,
      h(doc, 'div', { class: 'share-size-row' }, [memory, hear])
    ]);
    var refused = h(doc, 'p', { class: 'share-refused', role: 'status' });
    // ---- Keep working on it later (import-export.md 12.2 point 5, board
    // SimpleShare): the project file, first and the primary card.
    var saveProject = button('primary big share-save share-save-project', 'share.keep', '', a.save ? function () { a.save('project'); } : null);
    var keepCard = h(doc, 'div', { class: 'share-card share-keep', role: 'group', 'aria-labelledby': id('keep'), 'data-help': 'share.keep' }, [
      cardHead('folder', t('share.keep'), id('keep')),
      h(doc, 'p', { class: 'share-card-body', text: t('share.keep.sub') }),
      h(doc, 'span', { class: 'grow' }),
      saveProject
    ]);

    var saveTap = button('big share-save', 'simple.share.spectrum', '', a.save ? function () { a.save('tap'); } : null);
    var spectrum = h(doc, 'div', { class: 'share-card share-spectrum', role: 'group', 'aria-labelledby': id('spectrum'), 'data-help': 'simple.share.spectrum' }, [
      cardHead('chip', t('simple.share.spectrum'), id('spectrum')), spectrumBody, sizeBox, refused, saveTap
    ]);

    // ---- Share as a sound file: MP3 is shown, switched off until it is built.
    // The kinds of sound file: MP3 (switched off until it is built), WAV,
    // and a WAV for each part (stems, FMT-027). The one chosen is ticked
    // and is what Save makes.
    var audioKind = 'wav';
    var kinds = {};
    var kind = function (help, file) {
      var b = h(doc, 'button', {
        class: 'share-kind', type: 'button', role: 'radio', 'aria-checked': String(file === audioKind), disabled: !file,
        'data-help': help, on: file ? { click: function () { chooseKind(file); } } : undefined
      }, [h(doc, 'span', { text: t(help) })]);
      if (file) kinds[file] = b;
      return b;
    };
    function chooseKind(file) {
      audioKind = file;
      Object.keys(kinds).forEach(function (k) {
        var b = kinds[k];
        var tick = b.querySelector('.icon');
        if (tick) b.removeChild(tick);
        b.setAttribute('aria-checked', String(k === file));
        if (k === file) b.insertBefore(ui.icon(doc, 'tick', 12), b.firstChild);
      });
      if (shown) drawSave(shown);
    }
    // Times through the loop and Fade out at the end (EXP-014): kept in this
    // browser, and the first visit starts at once through with no fade.
    var SHARE_WAV = 'wavLoop';
    var loopFields = ui.wavLoopFields(doc, model.wavNow(), function (w) {
      var now = model.wavNow();
      model.useWav({ times: w.times === undefined ? now.times : w.times, fade: w.fade === undefined ? now.fade : w.fade });
      loopFields.set(model.wavNow());
      if (App.platform && App.platform.ready) {
        App.platform.ready().then(function (adapter) { return adapter.setSetting(SHARE_WAV, model.wavNow()); }).then(null, function () { /* kept for this visit only */ });
      }
    }, function (w) { return ui.exportModel.wavSeconds(store.state.song, w); });
    if (App.platform && App.platform.ready) {
      App.platform.ready().then(function (adapter) { return adapter.getSetting(SHARE_WAV); }).then(function (v) {
        if (v) { model.useWav(v); loopFields.set(model.wavNow()); }
      }, function () { /* nothing kept */ });
    }
    var saveWav = button('big share-save', 'simple.share.audio', '', a.save ? function () { a.save(audioKind); } : null);
    var audio = h(doc, 'div', { class: 'share-card share-audio', role: 'group', 'aria-labelledby': id('audio'), 'data-help': 'simple.share.audio' }, [
      // The beamed notes the Write stage also uses.
      cardHead('write', t('simple.share.audio'), id('audio')),
      h(doc, 'p', { class: 'share-card-body', text: t('share.audio.body') }),
      loopFields.element,
      h(doc, 'div', { class: 'share-kinds', role: 'radiogroup', 'aria-label': t('simple.share.audio') }, [
        kind('simple.share.mp3', null), kind('simple.share.wav', 'wav'), kind('share.stems', 'stems')
      ]),
      h(doc, 'span', { class: 'grow' }),
      saveWav
    ]);

    // ---- Get it onto your Spectrum (help text O.2)
    var lists = {};
    var way = function (name, icon) {
      lists[name] = h(doc, 'ol', { class: 'share-steps', 'aria-labelledby': id(name) });
      return h(doc, 'div', { class: 'share-way', 'data-help': 'share.onto.' + name }, [
        h(doc, 'h3', { class: 'share-way-title', id: id(name) }, [ui.icon(doc, icon, 16), h(doc, 'span', { text: t('share.onto.' + name) })]),
        lists[name]
      ]);
    };
    // On a phone this is a sheet from the foot (boards phone-16 and
    // phone-21): a button on the stage opens it, tabs choose the way upright,
    // both ways show side by side sideways, and Got it closes it.
    var openOnto = h(doc, 'button', { class: 'button share-onto-open', type: 'button', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'data-help': 'share.onto.title' }, [
      h(doc, 'span', { class: 'label', text: t('share.how-open') }), ui.icon(doc, 'right', 14)
    ]);
    var gotIt = h(doc, 'button', { class: 'button primary share-onto-close', type: 'button', 'data-help': 'share.onto.title', text: t('share.got-it') });
    var tabs = h(doc, 'div', { class: 'share-onto-tabs', role: 'tablist', 'aria-label': t('share.onto.title') });
    ['sd', 'emulator'].forEach(function (name) {
      tabs.appendChild(h(doc, 'button', {
        class: 'share-onto-tab', type: 'button', role: 'tab', 'data-way': name, 'aria-selected': String(name === 'sd'),
        text: t('share.tab-' + name), on: { click: function () { chooseWay(name); } }
      }));
    });
    var sdNote = h(doc, 'p', { class: 'share-onto-note', text: t('share.sd-note') });
    var onto = h(doc, 'div', { class: 'share-onto', role: 'group', 'aria-labelledby': id('onto'), 'data-help': 'share.onto.title', 'data-way': 'sd' }, [
      h(doc, 'div', { class: 'share-onto-grab', 'aria-hidden': 'true' }),
      h(doc, 'div', { class: 'share-onto-head' }, [h(doc, 'h2', { class: 'share-onto-title', id: id('onto'), text: t('share.onto.title') }), gotIt]),
      tabs,
      h(doc, 'div', { class: 'share-ways' }, [way('sd', 'folder'), way('emulator', 'chip')]),
      sdNote
    ]);
    function chooseWay(name) {
      onto.setAttribute('data-way', name);
      Array.prototype.forEach.call(tabs.children, function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-way') === name)); });
    }
    function setOnto(on) {
      onto.classList.toggle('open', on);
      openOnto.setAttribute('aria-expanded', String(on));
      if (on) gotIt.focus(); else if (doc.activeElement && onto.contains(doc.activeElement)) openOnto.focus();
    }
    openOnto.addEventListener('click', function () { setOnto(!onto.classList.contains('open')); });
    gotIt.addEventListener('click', function () { setOnto(false); });
    onto.addEventListener('keydown', function (e) { if (e.key === 'Escape' && onto.classList.contains('open')) { e.stopPropagation(); setOnto(false); } });

    // ---- More formats
    // A file this song cannot be (PT3, for a song it cannot play exactly,
    // help text AC) is shown switched off, and why is said under the row.
    // The check is the PT3 fit (EXP-012), which can take seconds: it is
    // never made while the stage draws; it runs in slices afterwards
    // (export-model.js pt3Prepare) and the row is drawn again once it is
    // kept, until the song changes.
    var formats = h(doc, 'span', { class: 'share-formats' });
    var formatsOff = h(doc, 'p', { class: 'share-formats-off', 'data-help': 'pt3.export.not-fit', hidden: true });
    var formatsSong = null;
    function drawFormats(song) {
      var em = ui.exportModel;
      formatsSong = song;
      ui.clear(formats);
      var said = [];
      em.whileDrawing(function () {
        model.MORE.forEach(function (f) {
          var off = em.offFor(f, song);
          if (off) em.offWords(f, song, null, 'simple').forEach(function (l) { if (said.indexOf(l.text) === -1) said.push(l.text); });
          formats.appendChild(h(doc, 'span', off
            ? { class: 'share-format off', 'aria-disabled': 'true', title: t(off), 'data-help': off, text: model.formatLabel(f) }
            : { class: 'share-format', text: model.formatLabel(f) }));
        });
      });
      formatsOff.hidden = !said.length;
      formatsOff.textContent = said.join(' ');
      if (em.pt3Pending(song)) {
        em.pt3Prepare(song).then(function () { if (formats.isConnected && formatsSong === song) drawFormats(song); });
      }
    }
    var more = h(doc, 'div', { class: 'share-more', role: 'group', 'aria-labelledby': id('more'), 'data-help': 'simple.share.more' }, [
      h(doc, 'span', { class: 'share-more-title', id: id('more'), text: t('simple.share.more') }),
      formats,
      h(doc, 'span', { class: 'grow' }),
      // Save as, the same choices as File, Save as (board SimpleShare).
      button('share-open', 'file.save-as', t('file.save-as'), a.more || null),
      formatsOff
    ]);

    // ---- Send it as a link (UIX-032, boards desktop-166, tablet-138): the song packed into the address,
    // never sent to a server. The link is made when the button is pressed.
    var linkSaid = h(doc, 'p', { class: 'share-link-said', role: 'status', 'aria-live': 'polite' });
    var linkShown = h(doc, 'code', { class: 'share-link-shown', 'data-help': 'share.link', hidden: true });
    var linkCopy = h(doc, 'button', { class: 'button primary big share-link-copy', type: 'button', 'data-help': 'share.link', on: { click: function () {
      linkSaid.textContent = t('share.link.making');
      ui.shareLinkUi.copyLink(doc, store.state.song).then(function (r) {
        if (!r.ok) { linkSaid.textContent = t('share.link.failed', { reason: r.error }); return; }
        linkShown.hidden = false;
        linkLong.hidden = false;
        linkShown.textContent = r.link.length > 70 ? r.link.slice(0, 70) + '...' : r.link;
        ui.setTip(linkShown, t('share.link.size', { n: r.link.length }));
        linkSaid.textContent = r.copied ? t('share.link.copied') : t('share.link.select');
      });
    } } }, [ui.icon(doc, 'link', 16), h(doc, 'span', { class: 'label', text: t('share.link.copy') })]);
    var linkOpen = h(doc, 'button', { class: 'button share-link-open', type: 'button', 'data-help': 'link.open', text: t('share.link.open'), on: { click: function () {
      var root = doc.querySelector('[role="application"]') || doc.body;
      if (a.openShared) ui.shareLinkUi.showOpenLink(root, { open: a.openShared, hear: a.hearShared, stop: a.stopHearing });
    } } });
    var linkLong = h(doc, 'p', { class: 'share-link-long', hidden: true, text: t('share.link.long') });
    var linkCard = h(doc, 'div', { class: 'share-card share-link', role: 'group', 'aria-labelledby': id('link'), 'data-help': 'share.link' }, [
      cardHead('link', t('share.link.title'), id('link')),
      h(doc, 'p', { class: 'share-card-body', text: t('share.link.body') }),
      h(doc, 'p', { class: 'share-link-private' }, [ui.icon(doc, 'tick', 14), h(doc, 'span', { text: t('share.link.private') })]),
      linkShown,
      h(doc, 'div', { class: 'share-link-actions' }, [linkCopy, linkOpen]),
      linkSaid,
      linkLong
    ]);

    // ---- Your music is yours
    var yours = h(doc, 'p', { class: 'share-yours', 'data-help': 'export.yours' }, [
      ui.icon(doc, 'tick', 16),
      h(doc, 'strong', { text: t('export.yours') }),
      h(doc, 'span', { text: t('export.yours.body') })
    ]);

    var element = h(doc, 'section', { class: 'share', 'aria-labelledby': id('title') }, [
      h(doc, 'div', { class: 'share-inner', role: 'document' }, [
        title, length,
        h(doc, 'div', { class: 'share-cards' }, [keepCard, spectrum, audio]),
        openOnto,
        h(doc, 'div', { class: 'share-lower' }, [onto, a.openShared ? linkCard : null]),
        more, yours
      ])
    ]);

    // The whole words stay on hover when a long title shortens them (share.css).
    function setLabel(b, text) { b.querySelector('.label').textContent = text; ui.setTip(b, text); }
    // The audio card's Save: the WAV's name, or the stems' words.
    function drawSave(song) {
      setLabel(saveWav, audioKind === 'stems' ? t('share.save-stems')
        : t('share.save', { file: ui.exportModel.fileName(song, 'wav', t('song')) }));
    }
    chooseKind('wav');

    // Drawn again when the song changes. An edit changes the song in
    // place, so a change while the stage is not on screen is marked by
    // stale(), and nothing is worked out until it is shown.
    // Hear the file shows that it plays, and a second press stops it.
    var hearWas = null;
    function showHear(playing) {
      if (hearWas === playing) return;
      hearWas = playing;
      hear.setAttribute('aria-pressed', String(playing));
      hear.classList.toggle('playing-on', playing);
      // The name stays (a toggle button); the hover words say what a press does now.
      if (playing) ui.setTip(hear, t('share.hear.stop')); else ui.setTip(hear, null);
      var icon = hear.querySelector('.icon');
      if (icon) hear.replaceChild(ui.icon(doc, playing ? 'stop' : 'play', 14), icon);
    }

    function update(state, changed) {
      showHear(!!state.playing);
      var song = state.song;
      if (song === shown && !(changed && changed.indexOf('song') !== -1)) return;
      shown = song;
      loopFields.set(model.wavNow());
      var untitled = t('song');
      var machine = model.machineOf(song);
      title.textContent = t('share.title', { song: song.title || untitled });
      length.textContent = ui.songLength(App.core.playingSeconds(song));
      spectrumBody.textContent = t('share.spectrum.body.' + machine);

      var tap = model.tapFacts(song, untitled);
      sizeBox.hidden = !tap.ok;
      refused.hidden = tap.ok;
      saveTap.disabled = !tap.ok || !a.save;
      setLabel(saveTap, t('share.save', { file: tap.name }));
      setLabel(saveProject, t('share.save', { file: ui.exportModel.fileName(song, 'project', untitled) }));
      if (tap.ok) {
        bytes.textContent = t('share.bytes', { n: tap.bytes });
        memory.textContent = model.memoryWords(tap.bytes, machine);
        meter.setAttribute('aria-valuenow', String(tap.bytes));
        meter.setAttribute('aria-valuetext', memory.textContent);
        fill.style.width = Math.min(100, tap.bytes * 100 / model.MEMORY) + '%';
      } else {
        ui.clear(refused);
        // A form that cannot play the song: the sentence is a button that
        // takes the nearest form that can.
        if (tap.offer) {
          refused.appendChild(h(doc, 'button', {
            class: 'share-offer', type: 'button', 'data-help': 'export.form', text: tap.text,
            on: { click: function () { model.useForm(song, tap.offer.form); shown = null; update(store.state, ['song']); } }
          }));
        } else refused.textContent = tap.text;
      }
      drawSave(song);

      var steps = model.steps(machine);
      ['sd', 'emulator'].forEach(function (name) {
        ui.clear(lists[name]);
        steps[name].forEach(function (text) { lists[name].appendChild(h(doc, 'li', { text: text })); });
      });
      drawFormats(song);
    }

    return { element: element, update: update, stale: function () { shown = null; } };
  }

  ui.createShareStage = createShareStage;
})();
